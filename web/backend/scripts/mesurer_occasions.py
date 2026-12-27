"""Ce que vaut la recherche d'occasions : les chiffres que le site cite à côté de la liste.

    python scripts/mesurer_occasions.py [cours.pkl]

Les soixante actifs de mesurer_signes.py, dix ans de cours. À chaque séance
depuis janvier 2020, on refait le tableau du site avec l'historique TRONQUÉ à
ce jour (services/tableau.py), puis la règle de la façade
(facade/espace/occasions-tri.js, lue par Node telle qu'elle est) choisit ses
trois premiers actifs. On regarde ensuite ce que le prix a fait : le lendemain,
une semaine et un mois après, en face de tous les actifs du même jour.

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

import numpy as np

warnings.filterwarnings("ignore")
ICI = Path(__file__).resolve().parent
sys.path.insert(0, str(ICI.parent))
sys.path.insert(0, str(ICI))
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-occasions.db")

DEBUT = 1577836800000  # 1er janvier 2020
CHAMPS = ("prix", "jour", "p5", "p21", "rsi", "atr", "vol", "haut", "bas", "signes")


def _un(arg) -> list[dict]:
    """Toutes les lignes d'un actif, jour après jour, et la suite du prix."""
    from mesurer_signes import FENETRE

    from api.services import tableau
    s, fiche, b, r = arg
    c, n, out = b["c"], len(b["c"]), []
    apres = (1, 7, 30) if fiche["monde"] == "crypto" else (1, 5, 21)
    debut = next((i for i, t in enumerate(b["t"]) if t >= DEBUT), n)
    for i in range(max(280, debut), n - 1):
        if fiche["monde"] == "crypto" and np.datetime64(int(b["t"][i]), "ms").astype("datetime64[D]").astype(int) % 7 in (2, 3):
            continue  # samedi et dimanche : les autres marchés sont fermés
        de = max(0, i + 1 - FENETRE)
        w = {k: (b[k][de:i + 1] if b.get(k) else None) for k in "tohlcv"}
        k = np.searchsorted(r["t"], b["t"][i], side="right") if r else 0
        x = tableau.ligne(w, fiche["classe"], fiche["monde"], True, autre={q: r[q][max(0, k - FENETRE):k] for q in "tc"} if r else None)
        if x:
            suite = [round((c[i + h] / c[i] - 1) * 100, 3) if i + h < n else None for h in apres]
            out.append({"j": int(b["t"][i] // 864e5), "a": {"id": s, "monde": fiche["monde"]}, "l": {q: x.get(q) for q in CHAMPS}, "r": suite})
    return out


NODE = r"""
import { readFileSync } from 'node:fs';
const { chercher, faitsDe, utile } = await import(process.argv[2]);
const jours = new Map();
for (const l of readFileSync(process.argv[3], 'utf8').split('\n')) if (l) { const x = JSON.parse(l); if (!jours.has(x.j)) jours.set(x.j, []); jours.get(x.j).push(x); }
const S = [];
for (const [j, L] of jours) {
  if (L.length < 20) continue;
  for (const [h, duree] of ['jour', 'semaine', 'mois'].entries()) {
    const T = L.filter((x) => x.r[h] !== null); if (T.length < 20) continue;
    S.push({ j, duree, sens: 9, r: T.map((x) => x.r[h]), atr: T.map((x) => x.l.atr) });
    for (const sens of [1, -1]) { const l = chercher(T, { duree, sens, n: 3 }).slice(0, 3); S.push({ j, duree, sens, r: l.map((r) => r.x.r[h]), atr: l.map((r) => r.x.l.atr) }); }
    // fait par fait : que devient le prix ensuite, quand ce fait est là ?
    for (const x of T) if (utile(x, duree)) for (const f of faitsDe(x, duree)) if (f.points && (f.cle !== 'bouge' || f.fois >= 1)) S.push({ j, duree, sens: 0, f: f.cle + (f.cle === 'bouge' ? (f.sens > 0 ? '+' : '-') : f.cle === 'score' ? (f.sens > 0 ? '+' : '-') : ''), r: [x.r[h]] });
  }
}
process.stdout.write(S.map((x) => JSON.stringify(x)).join('\n'));
"""


def principal(fichier: Path) -> None:
    from mesurer_signes import ACTIFS, _charger

    from api.routes.fiche_analyse import repere_de
    from api.routes.market import bougies, fiche_catalogue
    cours = pickle.loads(fichier.read_bytes()) if fichier.exists() else {}
    fiches = {s: fiche_catalogue(s) for s in ACTIFS}
    reperes = {s: repere_de(f) for s, f in fiches.items()}
    if manque := [s for s in dict.fromkeys([*ACTIFS, *filter(None, reperes.values())]) if s not in cours]:
        cours.update(asyncio.run(_charger(manque)))
        fichier.write_bytes(pickle.dumps(cours))
    lus = {s: bougies(df, s, "1d") for s, df in cours.items()}
    with tempfile.TemporaryDirectory() as d:
        lignes, script = Path(d) / "lignes.jsonl", Path(d) / "mesure.mjs"
        with Pool(3) as p, lignes.open("w") as f:
            n = 0
            for l in p.imap_unordered(_un, [(s, fiches[s], lus[s], lus.get(reperes[s])) for s in ACTIFS if lus.get(s)]):
                n += len(l)
                f.writelines(json.dumps(x, separators=(",", ":")) + "\n" for x in l)
        if garder := os.getenv("GARDER"):
            Path(garder).write_bytes(lignes.read_bytes())
        script.write_text(NODE, encoding="utf-8")
        tri = ICI.parents[1] / "frontend" / "src" / "facade" / "espace" / "occasions-tri.js"
        sortie = subprocess.run(["node", "--no-warnings", str(script), str(tri), str(lignes)], capture_output=True, text=True, check=True).stdout
    dire(n, [json.loads(x) for x in sortie.split("\n") if x])


def dire(n: int, S: list[dict]) -> None:
    jours = sorted({x["j"] for x in S})
    print(f"{n} lignes, {len(jours)} jours, du {np.datetime64(jours[0], 'D')} au {np.datetime64(jours[-1], 'D')}")
    for duree, pas in (("jour", 1), ("semaine", 5), ("mois", 21)):
        tous = {x["j"]: np.array(x["r"]) for x in S if x["duree"] == duree and x["sens"] == 9}
        v = np.concatenate(list(tous.values()))
        bouge = lambda l: np.median([abs(r) / a for x in l for r, a in zip(x["r"], x["atr"]) if a])  # noqa: E731
        large = bouge([x for x in S if x["duree"] == duree and x["sens"] == 9])
        print(f"\n{duree} : tous les actifs, en hausse {100 * np.mean(v > 0):.1f} %, moyenne {v.mean():+.3f} %, milieu {np.median(v):+.3f} %, mouvement ordinaire {large:.2f} ATR")
        for sens in (1, -1):
            lot = [x for x in S if x["duree"] == duree and x["sens"] == sens and x["r"]]
            r = np.concatenate([x["r"] for x in lot]) * sens
            # ce que l'on gagne en plus de tous les actifs du même jour, dans ce sens ; la marge compte des jours séparés
            e = np.array([np.mean(x["r"]) * sens - tous[x["j"]].mean() * sens for x in lot])
            marge = 1.96 * e.std() / np.sqrt(max(1, len(e) / pas))
            print(f"  vers la {'hausse' if sens > 0 else 'baisse'} : {len(r)} choix sur {len(lot)} jours, bon sens {100 * np.mean(r > 0):.1f} %"
                  f" (tous les actifs, dans ce sens : {100 * np.mean(v * sens > 0):.1f} %), moyenne {r.mean():+.3f} %, écart avec les autres du même jour {e.mean():+.3f} (marge {marge:.3f}), mouvement {bouge(lot):.2f} ATR")
        for f in sorted({x["f"] for x in S if x["sens"] == 0 and x["duree"] == duree}):
            q = np.array([x["r"][0] for x in S if x["sens"] == 0 and x["duree"] == duree and x["f"] == f])
            print(f"    {f:8s} {len(q):6d} fois : en hausse ensuite {100 * np.mean(q > 0):.1f} %, moyenne {q.mean():+.3f} %")


if __name__ == "__main__":
    principal(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / "mesure-signes.pkl")
