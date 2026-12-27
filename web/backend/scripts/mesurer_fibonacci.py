"""Un niveau de Fibonacci arrête-t-il un prix ? La mesure que Nord cite à côté de l'outil.

    python scripts/mesurer_fibonacci.py [cours.pkl]

Soixante actifs de toutes les familles, dix ans de cours d'un jour. À une date
sur cinq, on pose l'outil comme le site le pose (espace/fibo.js) : sur les 120
dernières bougies, du plus bas au plus haut, dans l'ordre où ils sont venus.
Chaque mouvement ne compte qu'une fois. Puis on regarde la suite, que l'outil ne
connaissait pas : quand le prix touche un niveau, repart-il d'une journée
ordinaire (1 ATR) dans le sens du mouvement avant de le traverser d'autant ?

La question est posée à tous les pourcentages, de 20 à 90 : si 38,2, 50 ou
61,8 % avaient quelque chose de particulier, ils sortiraient du lot.
"""
from __future__ import annotations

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
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-fibonacci.db")

VUES, SUITE, MINI = 120, 60, 4.0       # la fenêtre du site, ce que l'on regarde après, l'ampleur du mouvement en ATR
PARTS = np.round(np.arange(.20, .901, .01), 2)
NIVEAUX = {"23,6 %": .236, "38,2 %": .382, "50 %": .5, "61,8 %": .618, "78,6 %": .786}
TOUTES = np.unique(np.concatenate([PARTS, list(NIVEAUX.values())]).round(3))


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
    s, b = arg
    h, l, c = (np.asarray(b[k], float) for k in "hlc")
    n, atr, vus, out = len(c), _atr(h, l, c), set(), []
    for t in range(VUES + 20, n - 5, 5):
        de = t + 1 - VUES
        ih, il = de + int(np.argmax(h[de:t + 1])), de + int(np.argmin(l[de:t + 1]))
        if ih == il or (ih, il) in vus:
            continue
        monte, fin = il < ih, max(ih, il)
        haut, bas = h[ih], l[il]
        if not np.isfinite(atr[fin]) or haut - bas < MINI * atr[fin]:
            continue
        # tout se lit comme une montée : une descente est retournée
        H, L, C, sommet, creux = (h, l, c, haut, bas) if monte else (-l, -h, -c, -bas, -haut)
        deja = (sommet - L[fin + 1:t + 1].min()) / (sommet - creux) if t > fin else 0.0
        vus.add((ih, il))
        for part in TOUTES:
            if part <= deja + .005:
                continue
            niveau = sommet - part * (sommet - creux)
            touche = None
            for k in range(t + 1, min(n, t + 1 + SUITE)):
                if H[k] > sommet:          # le mouvement a repris : ce n'est plus le même
                    break
                if L[k] <= niveau:
                    touche = k
                    break
            if touche is None:
                continue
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
                out.append((part, r, b["t"][touche]))
    return s, len(vus), out


def principal(fichier: Path) -> None:
    from api.routes.market import bougies
    from scripts.mesurer_signes import ACTIFS
    cours = pickle.loads(fichier.read_bytes())
    lus = {s: bougies(cours[s], s, "1d") for s in ACTIFS if s in cours}
    with Pool(3) as p:
        L = list(p.imap_unordered(_un, [(s, b) for s, b in lus.items() if b]))
    X = np.array([x for _, _, l in L for x in l])
    print(f"{sum(n for _, n, _ in L)} mouvements, {len(L)} actifs, touches du "
          f"{np.datetime64(int(X[:, 2].min()), 'ms').astype('datetime64[D]')} au {np.datetime64(int(X[:, 2].max()), 'ms').astype('datetime64[D]')}")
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
