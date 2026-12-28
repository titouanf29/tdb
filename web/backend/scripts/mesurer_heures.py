"""Entre deux heures de la même journée : de combien un prix bouge d'ordinaire, et ce que vaut le scanner.

    python scripts/mesurer_heures.py [heures.pkl] [cours.pkl]

Les soixante actifs de mesurer_signes.py : 730 séances de bougies d'une heure
(la source n'en garde pas plus : deux ans pour une crypto, trois pour une action)
et dix ans de bougies d'un jour.

1. L'amplitude. Chaque heure a sa part de mouvement, et les parts s'ajoutent
   sous une racine : entre deux heures, le prix bouge une fois sur deux de moins
   que ATR x racine(somme des parts). Les parts imprimées sont celles qui
   retrouvent le mieux toutes les plages possibles ; l'écart est dit à côté. Ce
   qui cote jour et nuit se compte à l'heure de Paris, une action depuis
   l'ouverture de sa Bourse.
2. Le tri. À l'heure où commence la plage, on refait le tableau du site avec ce
   que l'on savait alors (services/tableau.py), la règle de la façade
   (facade/espace/occasions-tri.js, lue par Node telle qu'elle est) choisit ses
   trois premiers actifs, et l'on regarde où en est le prix quand la plage finit.

La presse n'est pas rejouée : aucun journal du passé n'est gardé.
"""
from __future__ import annotations

import asyncio
import json
import os
import pickle
import subprocess
import sys
import tempfile
import warnings
from multiprocessing import Pool
from pathlib import Path
from zoneinfo import ZoneInfo

import numpy as np

warnings.filterwarnings("ignore")
ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI.parent))
sys.path.insert(0, str(ICI))
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-heures.db")

PLAGES = ((8, 19), (8, 12), (10, 17), (14, 19), (16, 22))
SANS_ARRET = ("crypto", "or", "devises")
CHAMPS = ("prix", "jour", "p5", "p21", "rsi", "atr", "vol", "haut", "bas", "signes")
HEURE, JOUR = 3_600_000, 86_400_000


async def _charger(symbols: list[str]) -> dict:
    from api.routes._prices import _download_ohlcv_batch
    out = {}
    for i in range(0, len(symbols), 12):
        out.update(await _download_ohlcv_batch(symbols[i:i + 12], "730d", "1h") or {})
        await asyncio.sleep(1)
    return out


def _local(t: np.ndarray, fuseau: str):
    import pandas as pd
    return pd.DatetimeIndex(pd.to_datetime(t, unit="ms", utc=True)).tz_convert(ZoneInfo(fuseau))


def _jour_de_bourse(t: np.ndarray, fiche: dict, fuseau: str) -> np.ndarray:
    """Le jour qui porte chaque heure : celui de la place, à minuit UTC en ms, comme une bougie du jour."""
    import pandas as pd
    m = fiche["monde"]
    if m == "crypto":
        q = _local(t, "UTC")
    elif m == "devises":
        q = _local(t, "Europe/London")
    elif m == "or":
        q = _local(t, "America/New_York") + pd.Timedelta(hours=6)  # la séance commence à 18 h, la veille
    else:
        q = _local(t, fuseau)
    return q.tz_localize(None).normalize().as_unit("ms").asi8


def _un(arg) -> tuple[str, dict, list[dict]]:
    """Pour un actif : les prix de chaque heure, comptés en ATR de la veille, et ses lignes de tableau à l'heure où commencent les plages."""
    from mesurer_signes import FENETRE

    from api.services import tableau
    s, fiche, fuseau, b, x, r = arg
    t, o, h, l, c = (np.asarray(x[k], dtype=float) for k in "tohlc")
    t = t.astype("int64")
    sans, jb = fiche["monde"] in SANS_ARRET, _jour_de_bourse(t, fiche, fuseau)
    paris = _local(t, "Europe/Paris")
    pj, ph = paris.tz_localize(None).normalize().as_unit("ms").asi8, np.asarray(paris.hour) + np.asarray(paris.minute) / 60
    rang, bt = {d: i for i, d in enumerate(b["t"])}, b["t"]

    def veille(jour: int) -> int | None:
        """Le rang de la dernière bougie du jour finie avant ce jour-là."""
        i = int(np.searchsorted(bt, jour)) - 1
        return i if i >= 280 and jour - bt[i] <= 6 * JOUR else None

    atr = {}
    for d in np.unique(np.concatenate([jb, pj])):
        i = veille(int(d))
        a = tableau._amplitude(b["h"][i - 60:i + 1], b["l"][i - 60:i + 1], b["c"][i - 60:i + 1]) if i else None
        if a:
            atr[int(d)] = a / b["c"][i] * 100

    # 1. les prix d'heure en heure : par jour de Paris pour ce qui ne ferme pas, depuis l'ouverture pour le reste
    prix = {}
    cle = pj if sans else jb
    for d in np.unique(cle):
        if int(d) not in atr:
            continue
        k = np.flatnonzero(cle == d)
        ligne = np.full(25, np.nan)
        if sans:
            for i in k:
                q = int(ph[i])
                ligne[q], ligne[q + 1] = o[i] if np.isnan(ligne[q]) else ligne[q], c[i]
        else:
            debut = t[k[0]]
            for i in k:
                q = int((t[i] - debut) // HEURE)
                if q < 12:
                    ligne[q], ligne[q + 1] = o[i] if np.isnan(ligne[q]) else ligne[q], c[i]
        prix[int(d)] = (ligne, atr[int(d)])

    # 2. le tableau du site, à l'heure où commence chaque plage, et ce que le prix a fait ensuite
    lignes = []
    for d in np.unique(pj):
        if np.datetime64(int(d), "ms").astype("datetime64[D]").astype(int) % 7 in (2, 3):
            continue  # samedi et dimanche : les autres marchés sont fermés
        du_jour = pj == d
        for a in sorted({p[0] for p in PLAGES}):
            dans = np.flatnonzero(du_jour & (ph >= a))
            if not len(dans):
                continue
            avant = np.flatnonzero(t < t[dans[0]]) if ph[dans[0]] == a or sans else np.flatnonzero(t < d - 2 * HEURE + a * HEURE)
            if not len(avant):
                continue
            jour = int(jb[avant[-1]])
            i, k = veille(jour), avant[jb[avant] == jour]
            if i is None or len(avant) < 30:
                continue
            if not sans and jour != int(jb[dans[0]]):  # sa Bourse n'a pas encore ouvert : la dernière bougie est celle d'hier, finie
                if jour not in rang:
                    continue
                i, k, fini = rang[jour], k[:0], True
            else:
                fini = False
            de = max(0, i + 1 - FENETRE)
            w = {q: (list(b[q][de:i + 1]) if b.get(q) else None) for q in "tohlcv"}
            if not fini:
                if abs(o[k[0]] / b["c"][i] - 1) > .35:
                    continue  # une division d'action que les deux sources ne datent pas pareil
                for q, v in zip("tohlcv", (jour, o[k[0]], h[k].max(), l[k].min(), c[k[-1]], 0)):
                    if w[q] is not None:
                        w[q].append(float(v) if q != "t" else v)
            q = int(np.searchsorted(r["t"], jour)) if r else 0
            y = tableau.ligne(w, fiche["classe"], fiche["monde"], fini, autre={z: r[z][max(0, q - FENETRE):q] for z in "tc"} if r else None)
            if not y:
                continue
            suite = {}
            for p, (deb, fin) in enumerate(PLAGES):
                if deb != a:
                    continue
                z = np.flatnonzero(du_jour & (ph >= deb) & (t + (HEURE if sans else HEURE / 2) <= d + (t[dans[0]] - d) + (fin - ph[dans[0]]) * HEURE))
                if len(z) and (t[z[-1]] - t[z[0]]) >= HEURE:
                    suite[p] = round((c[z[-1]] / o[z[0]] - 1) * 100, 3)
            if suite:
                lignes.append({"j": int(d // JOUR), "h": a, "a": {"id": s, "monde": fiche["monde"]}, "l": {q: y.get(q) for q in CHAMPS}, "r": suite})
    return fiche["monde"], prix, lignes


def parts(P: list[tuple[np.ndarray, float]]) -> tuple[np.ndarray, list]:
    """Les parts de chaque heure qui retrouvent le mieux le mouvement du milieu de toutes les plages."""
    M, A = np.array([p for p, _ in P]), np.array([a for _, a in P])
    n = 25 if np.isfinite(M[:, 24]).mean() > .2 else int(max(k for k in range(1, 25) if np.isfinite(M[:, k]).mean() > .25)) + 1
    vus = []
    for a in range(n - 1):
        for b in range(a + 1, n):
            v = np.abs(M[:, b] / M[:, a] - 1) * 100 / A
            v = v[np.isfinite(v)]
            if len(v) > 200:
                vus.append((a, b, float(np.median(v))))
    X, y = np.array([[a <= k < b for k in range(n - 1)] for a, b, _ in vus], dtype=float), np.array([m * m for *_, m in vus])
    X, cible, w = X / y[:, None], np.ones(len(y)), np.full(n - 1, y.max() / (n - 1))
    XX, Xy = X.T @ X, X.T @ cible
    for _ in range(20000):  # moindres carrés sans part négative
        w = w * Xy / (XX @ w + 1e-12)
    return w, [(a, b, m, float(np.sqrt(w[a:b].sum()))) for a, b, m in vus]


NODE = r"""
import { readFileSync } from 'node:fs';
const { chercher, faitsDe, utile } = await import(process.argv[2]), S = [], lots = new Map();
for (const l of readFileSync(process.argv[3], 'utf8').split('\n')) if (l) { const x = JSON.parse(l), k = x.j + ' ' + x.h; if (!lots.has(k)) lots.set(k, []); lots.get(k).push(x); }
for (const L of lots.values()) for (const p of new Set(L.flatMap((x) => Object.keys(x.r)))) {
  const T = L.filter((x) => p in x.r && utile(x, 'jour')), j = L[0].j; if (T.length < 8) continue;
  S.push({ j, p, sens: 9, r: T.map((x) => x.r[p]) });
  for (const sens of [1, -1]) S.push({ j, p, sens, r: chercher(T, { duree: 'jour', sens, n: 3 }).slice(0, 3).map((r) => r.x.r[p]) });
  for (const x of T) for (const f of faitsDe(x, 'jour')) if (f.cle === 'bouge' && f.fois >= 1) S.push({ j, p, sens: 0, f: f.sens, r: [x.r[p]] });
}
process.stdout.write(S.map((x) => JSON.stringify(x)).join('\n'));
"""


def principal(fichier: Path, jours: Path) -> None:
    import mesurer_signes

    from api.routes._seances import horaire_de
    from api.routes.fiche_analyse import repere_de
    from api.routes.market import bougies, fiche_catalogue
    ACTIFS = mesurer_signes.ACTIFS
    H = pickle.loads(fichier.read_bytes()) if fichier.exists() else {}
    if manque := [s for s in ACTIFS if s not in H]:
        H.update(asyncio.run(_charger(manque)))
        fichier.write_bytes(pickle.dumps(H))
    J = pickle.loads(jours.read_bytes()) if jours.exists() else {}
    fiches = {s: fiche_catalogue(s) for s in ACTIFS}
    reperes = {s: repere_de(f) for s, f in fiches.items()}
    if manque := [s for s in dict.fromkeys([*ACTIFS, *filter(None, reperes.values())]) if s not in J]:
        J.update(asyncio.run(mesurer_signes._charger(manque)))
        jours.write_bytes(pickle.dumps(J))
    lus, heures = {s: bougies(d, s, "1d") for s, d in J.items()}, {s: bougies(d, s, "1h") for s, d in H.items()}
    args = [(s, fiches[s], (horaire_de(s).fuseau if horaire_de(s) else "UTC"), lus[s], heures[s], lus.get(reperes[s])) for s in ACTIFS if lus.get(s) and heures.get(s)]
    marches, L = {}, []
    with Pool(3) as p:
        for m, prix, lignes in p.imap_unordered(_un, args):
            marches.setdefault(m, []).extend(prix.values())
            L += lignes
    t = np.concatenate([x["t"] for x in heures.values() if x])
    print(f"{len(args)} actifs, du {np.datetime64(int(t.min()), 'ms').astype('datetime64[D]')} au {np.datetime64(int(t.max()), 'ms').astype('datetime64[D]')}")
    for m, P in marches.items():
        w, vus = parts(P)
        ecart = np.array([abs(c / v - 1) for _, _, v, c in vus]) * 100
        print(f"\n{m} : {len(P)} journées. Parts par heure, en millièmes d'ATR au carré :\n  {[round(float(x) * 1000, 1) for x in w]}\n  écart avec ce qui a été mesuré : milieu {np.median(ecart):.0f} %, neuf plages sur dix sous {np.percentile(ecart, 90):.0f} %")
        for a, b in (PLAGES if m in SANS_ARRET else ((0, 2), (0, 4), (2, 6), (0, len(w)))):
            print(f"  de {a} à {b} : " + ", ".join(f"mesuré {v:.2f} ATR, calculé {c:.2f}" for x, y, v, c in vus if (x, y) == (a, b)))
    with tempfile.TemporaryDirectory() as d:
        lignes, script = Path(d) / "lignes.jsonl", Path(d) / "mesure.mjs"
        lignes.write_text("".join(json.dumps(x, separators=(",", ":")) + "\n" for x in L))
        script.write_text(NODE, encoding="utf-8")
        tri = ICI.parents[1] / "frontend" / "src" / "facade" / "espace" / "occasions-tri.js"
        S = [json.loads(x) for x in subprocess.run(["node", "--no-warnings", str(script), str(tri), str(lignes)], capture_output=True, text=True, check=True).stdout.split("\n") if x]
    print(f"\nLe tri, à l'heure où commence la plage : {len(L)} lignes")
    tout = {1: [], -1: []}
    for p, (a, b) in enumerate(PLAGES):
        T = {x["j"]: np.array(x["r"]) for x in S if x["p"] == str(p) and x["sens"] == 9}
        if not T:
            continue
        v = np.concatenate(list(T.values()))
        print(f"de {a} h à {b} h, {len(T)} jours : tous les actifs, en hausse {100 * np.mean(v > 0):.1f} %, mouvement du milieu {np.median(np.abs(v)):.2f} %")
        for sens in (1, -1):
            r = np.array([z * sens for x in S if x["p"] == str(p) and x["sens"] == sens for z in x["r"]])
            tout[sens].append(r)
            g = np.array([z * sens for x in S if x["p"] == str(p) and x["sens"] == 0 and x["f"] == sens for z in x["r"]])
            print(f"  vers la {'hausse' if sens > 0 else 'baisse'} : {len(r)} choix, bon sens {100 * np.mean(r > 0):.1f} %, moyenne {r.mean():+.3f} %, milieu {np.median(r):+.3f} % ; après un grand mouvement ({len(g)}), il continue {100 * np.mean(g > 0):.1f} %")
    r = np.concatenate(tout[1] + tout[-1])
    print(f"toutes les plages, les deux sens : {len(r)} choix, bon sens {100 * np.mean(r > 0):.1f} %, moyenne {r.mean():+.3f} % avant frais")


if __name__ == "__main__":
    dossier = Path(tempfile.gettempdir())
    principal(Path(sys.argv[1]) if len(sys.argv) > 1 else dossier / "mesure-heures.pkl", Path(sys.argv[2]) if len(sys.argv) > 2 else dossier / "mesure-signes.pkl")
