"""Le score des douze signes prédit-il quelque chose ? La mesure que le site cite à côté du chiffre.

    python scripts/mesurer_signes.py [cours.pkl]

Soixante actifs de toutes les familles, dix ans de cours. À une date sur six,
depuis janvier 2020, on relit les signes avec l'historique TRONQUÉ à cette date
et la fonction du site (services/signes.py), puis on regarde ce que le prix a
fait ensuite. Les cours sont gardés dans le fichier donné, ou dans le dossier
temporaire ; la mesure prend une minute.
"""
from __future__ import annotations

import asyncio
import os
import pickle
import sys
import tempfile
import warnings
from multiprocessing import Pool
from pathlib import Path

import numpy as np

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-signes.db")

ACTIFS = ("BTC-USD ETH-USD SOL-USD XRP-USD BNB-USD ADA-USD AI.PA MC.PA AIR.PA OR.PA SAP.DE ASML.AS TTE.PA BNP.PA SAN.PA "
          "SIE.DE NESN.SW HSBA.L ^FCHI ^GDAXI AAPL NVDA MSFT TSLA AMZN GOOGL META JPM XOM KO JNJ DIS AMD NFLX WMT BA "
          "^GSPC ^IXIC SPY QQQ GC=F SI=F CL=F NG=F HG=F ZW=F KC=F EURUSD=X GBPUSD=X JPY=X EURGBP=X EURCHF=X "
          "7203.T 6758.T 9984.T 0700.HK 9988.HK 005930.KS ^N225 ^HSI").split()
HORIZONS = {"une semaine": 5, "un mois": 21, "trois mois": 63}
FENETRE = 420          # assez pour treize mois, même en crypto


async def _charger(symbols: list[str]) -> dict:
    from api.routes._prices import _download_ohlcv_batch
    out = {}
    for i in range(0, len(symbols), 20):
        out.update(await _download_ohlcv_batch(symbols[i:i + 20], "10y", "1d") or {})
        await asyncio.sleep(1)
    return out


def _un(arg) -> list[tuple]:
    from api.services import signes
    s, fiche, b, r = arg
    c, n, out = np.asarray(b["c"]), len(b["c"]), []
    debut = next((i for i, t in enumerate(b["t"]) if t >= 1577836800000), n)
    for i in range(max(280, debut), n - 1, 6):
        de = max(0, i + 1 - FENETRE)
        w = {k: (b[k][de:i + 1] if b.get(k) else None) for k in "tohlcv"}
        k = np.searchsorted(r["t"], b["t"][i], side="right") if r else 0
        x = signes.lire(w, fiche["monde"], fiche["classe"], {q: r[q][max(0, k - FENETRE):k] for q in "tc"} if r else None)
        v = signes.score(x and x["signes"])
        if v is not None:
            out.append((s, b["t"][i], v, x["signes"], *[c[i + h] / c[i] - 1 if i + h < n else np.nan for h in HORIZONS.values()]))
    return out


def principal(fichier: Path) -> None:
    from api.routes.fiche_analyse import repere_de
    from api.routes.market import bougies, fiche_catalogue
    from api.services.signes import CLES
    cours = pickle.loads(fichier.read_bytes()) if fichier.exists() else {}
    fiches = {s: fiche_catalogue(s) for s in ACTIFS}
    reperes = {s: repere_de(f) for s, f in fiches.items()}
    if manque := [s for s in dict.fromkeys([*ACTIFS, *filter(None, reperes.values())]) if s not in cours]:
        cours.update(asyncio.run(_charger(manque)))
        fichier.write_bytes(pickle.dumps(cours))
    lus = {s: bougies(df, s, "1d") for s, df in cours.items()}
    with Pool(3) as p:
        L = [x for l in p.imap_unordered(_un, [(s, fiches[s], lus[s], lus.get(reperes[s])) for s in ACTIFS if lus.get(s)]) for x in l]
    N, T, S = np.array([x[2] for x in L]), np.array([x[1] for x in L]), np.array([x[0] for x in L])
    F = {h: np.array([x[4 + i] for x in L]) for i, h in enumerate(HORIZONS)}
    print(f"{len(L)} lectures, {len(set(S))} actifs, du {np.datetime64(int(T.min()), 'ms').astype('datetime64[D]')} au {np.datetime64(int(T.max()), 'ms').astype('datetime64[D]')}")
    print("répartition :", {q: int(np.percentile(N, q)) for q in (5, 10, 25, 50, 75, 90, 95)})

    def ligne(nom, m):
        r = [f"{h} : en hausse {100 * np.mean(v > 0):.1f} %, milieu {100 * np.median(v):+.2f} %, moyenne {100 * np.mean(v):+.2f} %"
             for h in F for v in [F[h][m & np.isfinite(F[h])]]]
        print(f"  {nom:22s} {100 * m.mean():4.0f} % des lectures | " + " | ".join(r))

    milieu = np.sort(T)[len(T) // 2]
    for titre, quand in (("toute la période", T > 0), ("première moitié", T < milieu), ("seconde moitié", T >= milieu)):
        print(titre)
        for nom, m in (("tous", N >= 0), ("80 et plus", N >= 80), ("60 à 79", (N >= 60) & (N < 80)), ("41 à 59", (N > 40) & (N < 60)),
                       ("21 à 40", (N > 20) & (N <= 40)), ("20 et moins", N <= 20)):
            ligne(nom, m & quand)
    print("signe par signe, part des hausses un mois après : quand il dit hausse, rien, baisse")
    v = F["un mois"]
    for i, k in enumerate(CLES):
        q = np.array([x[3][i] for x in L])
        print(f"  {k:9s}", "  ".join(f"{100 * np.mean(v[(q == z) & np.isfinite(v)] > 0):.1f} % ({100 * np.mean(q == z):.0f} %)" for z in "+0-"))
    meilleurs = [(np.nanmean(v[(S == s) & (N >= 60)]) > np.nanmean(v[S == s]), np.nanmean(v[(S == s) & (N <= 40)]) < np.nanmean(v[S == s])) for s in set(S)]
    print(f"actifs où un score de 60 et plus a fait mieux que d'ordinaire : {sum(a for a, _ in meilleurs)} sur {len(meilleurs)} ; "
          f"où 40 et moins a fait moins bien : {sum(b for _, b in meilleurs)}")


if __name__ == "__main__":
    principal(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / "mesure-signes.pkl")
