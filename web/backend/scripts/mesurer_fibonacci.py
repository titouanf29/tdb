"""Un niveau de Fibonacci arrête-t-il un prix ? La mesure que Nord cite à côté de l'outil.

    python scripts/mesurer_fibonacci.py [cours.pkl]

Soixante actifs de toutes les familles, dix ans de cours d'un jour. À une date
sur cinq, Node pose l'outil avec le code du site, lu tel qu'il est
(facade/espace/fibo.js), dans ses deux façons : le grand mouvement des 120
dernières bougies, et le dernier mouvement. Chaque mouvement ne compte qu'une
fois. Puis on regarde la suite, que l'outil ne connaissait pas : quand le prix
touche un niveau, repart-il d'une journée ordinaire (1 ATR) dans le sens du
mouvement avant de le traverser d'autant ?

La question est posée à tous les pourcentages, de 20 à 90 : si 38,2, 50 ou
61,8 % avaient quelque chose de particulier, ils sortiraient du lot.
"""
from __future__ import annotations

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
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-fibonacci.db")

VUES, SUITE, MINI = 120, 60, 3.0       # la fenêtre du site, ce que l'on regarde après, et l'ampleur en ATR sous laquelle Nord dit que le mouvement est trop petit
PARTS = np.round(np.arange(.20, .901, .01), 2)
NIVEAUX = {"23,6 %": .236, "38,2 %": .382, "50 %": .5, "61,8 %": .618, "78,6 %": .786}
TOUTES = np.unique(np.concatenate([PARTS, list(NIVEAUX.values())]).round(3))
FACONS = {"plage": "la plage affichée", "moment": "le dernier mouvement"}
# le code du site pose l'outil à chaque date, sans rien voir de la suite ; les deux premières bougies de la plage sont laissées, comme à l'écran
NODE = r"""
import { readFileSync } from 'node:fs';
const { mouvement, dernier } = await import(process.argv[2]), VUES = +process.argv[4], S = [];
for (const x of readFileSync(process.argv[3], 'utf8').split('\n')) if (x) {
  const { s, h, l, c } = JSON.parse(x), t = c.map((_, i) => i);
  for (let i = VUES + 20; i < c.length - 5; i += 5) { const B = { n: i + 1, t, h, l, c }; for (const [f, m] of [['plage', mouvement(B, i + 1 - VUES + 2, i + 1)], ['moment', dernier(B)]]) if (m) S.push([s, f, i, m.A.i, m.B.i, m.B.v > m.A.v]); }
}
process.stdout.write(JSON.stringify(S));
"""


def _atr(h, l, c, n=14):
    tr = np.maximum(h[1:], c[:-1]) - np.minimum(l[1:], c[:-1])
    r = np.full(len(c), np.nan)
    s = tr[:n].mean()
    r[n] = s
    for i in range(n, len(tr)):
        s = (s * (n - 1) + tr[i]) / n
        r[i + 1] = s
    return r


def _un(arg):
    """Les touches de chaque niveau, pour les mouvements d'un actif."""
    s, b, poses = arg
    h, l, c = (np.asarray(b[k], float) for k in "hlc")
    n, atr, vus, out = len(c), _atr(h, l, c), set(), []
    for facon, t, ia, ib, monte in poses:
        if (facon, ia, ib) in vus:
            continue
        # tout se lit comme une montée : une descente est retournée
        H, L, C = (h, l, c) if monte else (-l, -h, -c)
        sommet, creux = H[ib], L[ia]
        if not np.isfinite(atr[ib]) or sommet - creux < MINI * atr[ib]:
            continue
        deja = (sommet - L[ib + 1:t + 1].min()) / (sommet - creux) if t > ib else 0.0
        vus.add((facon, ia, ib))
        fin = min(n, t + 1 + SUITE)
        if (repris := np.flatnonzero(H[t + 1:fin] > sommet)).size:   # le mouvement a repris : ce n'est plus le même
            fin = t + 1 + int(repris[0])
        fond = np.minimum.accumulate(L[t + 1:fin])
        for part in TOUTES:
            if part <= deja + .005:
                continue
            niveau = sommet - part * (sommet - creux)
            if not (ici := np.flatnonzero(fond <= niveau)).size:
                break
            touche = t + 1 + int(ici[0])
            d, r = atr[touche - 1], np.nan
            if L[touche] <= niveau - d:
                r = 0.0
            elif C[touche] >= niveau + d:
                r = 1.0
            else:
                for k in range(touche + 1, min(n, touche + 1 + SUITE)):
                    bas_, haut_ = L[k] <= niveau - d, H[k] >= niveau + d
                    if bas_ or haut_:
                        r = .5 if bas_ and haut_ else float(haut_)
                        break
            if np.isfinite(r):
                out.append((part, r, b["t"][touche], facon == "moment"))
    return s, sum(f == "plage" for f, _, _ in vus), sum(f == "moment" for f, _, _ in vus), out


def principal(fichier: Path) -> None:
    from api.routes.market import bougies
    from scripts.mesurer_signes import ACTIFS
    cours = pickle.loads(fichier.read_bytes())
    lus = {s: bougies(cours[s], s, "1d") for s in ACTIFS if s in cours}
    with tempfile.TemporaryDirectory() as d:
        series, script = Path(d) / "series.jsonl", Path(d) / "poser.mjs"
        series.write_text("".join(json.dumps({"s": s, **{k: [float(v) for v in b[k]] for k in "hlc"}}) + "\n" for s, b in lus.items() if b), encoding="utf-8")
        script.write_text(NODE, encoding="utf-8")
        fibo = ICI.parents[1] / "frontend" / "src" / "facade" / "espace" / "fibo.js"
        poses: dict[str, list] = {}
        for s, *x in json.loads(subprocess.run(["node", "--no-warnings", str(script), str(fibo), str(series), str(VUES)], capture_output=True, text=True, check=True).stdout):
            poses.setdefault(s, []).append(x)
    with Pool(3) as p:
        L = list(p.imap_unordered(_un, [(s, b, poses.get(s, [])) for s, b in lus.items() if b]))
    tout = np.array([x for *_, l in L for x in l])
    print(f"{len(L)} actifs, touches du {np.datetime64(int(tout[:, 2].min()), 'ms').astype('datetime64[D]')} au {np.datetime64(int(tout[:, 2].max()), 'ms').astype('datetime64[D]')}")
    for k, nom in enumerate(FACONS.values()):
        print(f"\n{nom} : {sum(x[1 + k] for x in L)} mouvements")
        dire(tout[tout[:, 3] == k])


def dire(X: np.ndarray) -> None:
    taux = lambda m: (100 * X[m, 1].mean(), int(m.sum()))
    est = lambda v: np.abs(X[:, 0] - v) < 1e-9
    voisins = lambda v: np.any([est(p) for p in PARTS if .03 <= abs(p - v) <= .10 and all(abs(p - q) > .015 for q in NIVEAUX.values())], axis=0)
    print("niveau : part des touches où le prix repart, puis la même chose aux pourcentages d'à côté")
    for nom, v in NIVEAUX.items():
        (a, n), (b, m) = taux(est(v)), taux(voisins(v))
        print(f"  {nom:7s} {a:5.1f} % sur {n:5d}   voisins {b:5.1f} % sur {m:6d}   écart {a - b:+.1f}   (marge ± {196 * np.sqrt(.25 / n):.1f})")
    fibo = np.any([est(v) for v in NIVEAUX.values()], axis=0)
    autres = np.any([est(p) for p in PARTS if all(abs(p - q) > .015 for q in NIVEAUX.values())], axis=0)
    print("tous les niveaux : {:.1f} % sur {}, les autres pourcentages : {:.1f} % sur {}".format(*taux(fibo), *taux(autres)))
    print("de 5 en 5 :", "  ".join(f"{int(round(100 * p))}: {taux(est(p))[0]:.1f}" for p in PARTS[::5]))


if __name__ == "__main__":
    principal(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / "mesure-signes.pkl")
