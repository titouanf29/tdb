"""Ce que vaut chaque indicateur, un mois après : les chiffres que cite « Expliquer ».

    python scripts/mesurer_indicateurs.py [cours.pkl]

Les soixante actifs de mesurer_signes.py, dix ans de cours. À chaque jour, on
range l'indicateur dans une de ses zones (RSI sous 30, prix au-dessus de la
MM200...), puis on regarde si le prix était plus haut 21 séances après. En
face, la part ordinaire : la même question, posée à tous les jours des mêmes
actifs. La marge compte des épisodes séparés d'un mois, pas des jours qui se
recouvrent. Les nombres imprimés sont recopiés dans facade/espace/expliquer.js.
"""
from __future__ import annotations

import asyncio
import os
import pickle
import sys
import tempfile
import warnings
from pathlib import Path

import numpy as np
import pandas as pd

warnings.filterwarnings("ignore")
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("DATABASE_URL", f"sqlite:///{tempfile.gettempdir()}/mesure-indicateurs.db")

MOIS = 21


def _wilder(x: np.ndarray, n: int = 14) -> np.ndarray:
    r = np.full(len(x), np.nan)
    if len(x) <= n:
        return r
    e = r[n] = np.nanmean(x[1:n + 1])
    for i in range(n + 1, len(x)):
        e += (x[i] - e) / n
        r[i] = e
    return r


def zones(df: pd.DataFrame, volume: bool) -> tuple[dict[str, np.ndarray], np.ndarray, np.ndarray]:
    """{nom de la zone: un booléen par jour}, les clôtures, et l'amplitude d'un jour en % du prix."""
    c, h, l = (df[k].to_numpy(float) for k in ("Close", "High", "Low"))
    C, avant = pd.Series(c), np.r_[c[0], c[:-1]]
    d = np.diff(c, prepend=c[0])
    haut, bas = _wilder(np.maximum(d, 0)), _wilder(np.maximum(-d, 0))
    rsi = 100 * haut / np.where(haut + bas == 0, np.nan, haut + bas)
    tr = np.maximum(h, avant) - np.minimum(l, avant)
    atr = _wilder(tr)
    dm_h, dm_b = np.diff(h, prepend=h[0]), -np.diff(l, prepend=l[0])
    plus = 100 * _wilder(np.where((dm_h > dm_b) & (dm_h > 0), dm_h, 0)) / atr
    moins = 100 * _wilder(np.where((dm_b > dm_h) & (dm_b > 0), dm_b, 0)) / atr
    dx = 100 * np.abs(plus - moins) / np.where(plus + moins == 0, np.nan, plus + moins)
    adx = np.r_[np.full(13, np.nan), _wilder(dx[13:])]
    m = {n: C.rolling(n).mean().to_numpy() for n in (20, 50, 200)}
    macd = C.ewm(span=12, adjust=False).mean() - C.ewm(span=26, adjust=False).mean()
    hist = (macd - macd.ewm(span=9, adjust=False).mean()).to_numpy()
    ec = C.rolling(20).std(ddof=0).to_numpy()
    b_h, b_b = m[20] + 2 * ec, m[20] - 2 * ec
    bh, bb = pd.Series(h).rolling(14).max().to_numpy(), pd.Series(l).rolling(14).min().to_numpy()
    sto = pd.Series(100 * (c - bb) / np.where(bh - bb == 0, np.nan, bh - bb)).rolling(3).mean().to_numpy()
    an_h, an_b = pd.Series(h).rolling(252).max().to_numpy(), pd.Series(l).rolling(252).min().to_numpy()
    r = {
        "RSI sous 30": rsi < 30, "RSI de 30 à 45": (rsi >= 30) & (rsi < 45), "RSI de 45 à 55": (rsi >= 45) & (rsi <= 55), "RSI de 55 à 70": (rsi > 55) & (rsi <= 70), "RSI au-dessus de 70": rsi > 70,
        "stochastique sous 20": sto < 20, "stochastique de 20 à 80": (sto >= 20) & (sto <= 80), "stochastique au-dessus de 80": sto > 80,
        "MACD au-dessus de son signal": hist > 0, "MACD sous son signal": hist < 0,
        "au-dessus de la MM20": c > m[20], "sous la MM20": c < m[20], "au-dessus de la MM50": c > m[50], "sous la MM50": c < m[50], "au-dessus de la MM200": c > m[200], "sous la MM200": c < m[200],
        "MM50 au-dessus de la MM200": m[50] > m[200], "MM50 sous la MM200": m[50] < m[200],
        "au-dessus de la bande haute": c > b_h, "entre les bandes": (c >= b_b) & (c <= b_h), "sous la bande basse": c < b_b,
        "ADX sous 20": adx < 20, "ADX de 20 à 25": (adx >= 20) & (adx <= 25), "ADX au-dessus de 25, DI+ devant": (adx > 25) & (plus > moins), "ADX au-dessus de 25, DI− devant": (adx > 25) & (plus < moins),
        "à moins de 2 % du plus haut d'un an": c > .98 * an_h, "à moins de 5 % du plus bas d'un an": c < 1.05 * an_b,
        "haut de l'année": (c - an_b) / (an_h - an_b) > 2 / 3, "milieu de l'année": np.abs((c - an_b) / (an_h - an_b) - .5) <= 1 / 6, "bas de l'année": (c - an_b) / (an_h - an_b) < 1 / 3,
    }
    # un mois plus fort qu'à l'ordinaire, dans un sens ou dans l'autre : mesuré en jours ordinaires, sans rien savoir de la suite
    elan = (c / C.shift(MOIS).to_numpy() - 1) / (atr / c * np.sqrt(MOIS))
    r |= {"un mois de forte hausse": elan > 1, "un mois ordinaire": np.abs(elan) <= 1, "un mois de forte baisse": elan < -1}
    if volume:
        v = df["Volume"].fillna(0).to_numpy(float)
        x = v / np.where(pd.Series(v).rolling(20).mean().shift(1).to_numpy() > 0, pd.Series(v).rolling(20).mean().shift(1).to_numpy(), np.nan)
        r |= {"volume double, jour de hausse": (x > 2) & (d > 0), "volume double, jour de baisse": (x > 2) & (d < 0), "volume sous la moitié": x < .5, "volume ordinaire": (x >= .5) & (x <= 2)}
        part = pd.Series(np.where(d > 0, v, 0)).rolling(20).sum() / pd.Series(np.where(d != 0, v, 0)).rolling(20).sum()
        r |= {"plus de 55 % du volume en hausse": part.to_numpy() >= .55, "de 45 à 55 %": np.abs(part.to_numpy() - .5) < .05, "moins de 45 % du volume en hausse": part.to_numpy() <= .45}
    return r, c, 100 * atr / c


def _episodes(ou: np.ndarray) -> int:
    n, dernier = 0, -MOIS
    for i in np.flatnonzero(ou):
        if i - dernier >= MOIS:
            n, dernier = n + 1, i
    return n


def principal(fichier: Path) -> None:
    from scripts.mesurer_signes import ACTIFS, _charger
    cours = pickle.loads(fichier.read_bytes()) if fichier.exists() else {}
    if manque := [s for s in ACTIFS if s not in cours]:
        cours.update(asyncio.run(_charger(manque)))
        fichier.write_bytes(pickle.dumps(cours))
    total: dict[str, list] = {}
    base: list = []
    calme: list = []
    stops: list = []
    de, a = None, None
    for s in ACTIFS:
        df = cours.get(s)
        if df is None or len(df) < 400:
            continue
        df = df.dropna(subset=["High", "Low", "Close"])
        z, c, atr = zones(df, not (s.startswith("^") or s.endswith("=X")))
        n = len(c) - MOIS
        suite = c[MOIS:] / c[:-MOIS] - 1
        vu = np.arange(n) >= 252
        base.append((s, suite[vu]))
        # l'amplitude, elle, se prolonge-t-elle ? celle du mois qui suit, contre celle d'aujourd'hui
        apres = pd.Series(np.maximum(df["High"], df["Close"].shift(1)) - np.minimum(df["Low"], df["Close"].shift(1))).rolling(MOIS).mean().to_numpy()[MOIS:] / c[:-MOIS] * 100
        calme.append((apres / atr[:n])[vu])
        # un stop à une, deux ou trois amplitudes sous le prix : combien de fois est-il touché, en une semaine puis en un mois ?
        bas = df["Low"].to_numpy(float)
        for q, k in ((5, 1), (5, 2), (5, 3), (MOIS, 1), (MOIS, 2), (MOIS, 3)):
            creux = pd.Series(bas[::-1]).rolling(q).min().to_numpy()[::-1][1:n + 1]
            stops.append((q, k, (creux <= c[:n] * (1 - k * atr[:n] / 100))[vu]))
        for nom, ou in z.items():
            m = np.asarray(ou[:n], bool) & vu
            total.setdefault(nom, []).append((s, suite[m], _episodes(m), np.mean(suite[vu] > 0)))
        de, a = min(filter(None, (de, df.index[252]))), max(filter(None, (a, df.index[-1])))
    b = np.concatenate([x for _, x in base])
    print(f"{len(b)} jours, {len(base)} actifs, de {de:%Y-%m} à {a:%Y-%m}")
    print(f"tous les jours : plus haut un mois après {100 * np.mean(b > 0):.1f} % ; milieu {100 * np.median(b):+.2f} %")
    for nom, l in total.items():
        v, e = np.concatenate([x for _, x, _, _ in l]), sum(x[2] for x in l)
        if not len(v):
            continue
        # la part ordinaire des mêmes actifs, au même poids : une zone fréquente sur les cryptos ne se compare pas aux devises
        ord_ = sum(len(x) * o for _, x, _, o in l) / len(v)
        p = np.mean(v > 0)
        print(f"  {nom:38s} {100 * p:5.1f} % contre {100 * ord_:4.1f} % | marge {196 * np.sqrt(p * (1 - p) / e):3.1f} | {len(v):6d} jours, {e:5d} épisodes | milieu {100 * np.median(v):+.2f} %")
    r = np.concatenate(calme)
    r = r[np.isfinite(r)]
    print(f"l'ATR 14, un mois après : entre les trois quarts et les quatre tiers de celui du jour dans {100 * np.mean((r > .75) & (r < 4 / 3)):.0f} % des cas ; plus du double {100 * np.mean(r > 2):.1f} %")
    for q in (5, MOIS):
        print(f"un stop sous le prix, touché dans les {q} séances : " + ", ".join(f"à {k} ATR {100 * np.mean(np.concatenate([x for a, b, x in stops if (a, b) == (q, k)])):.0f} %" for k in (1, 2, 3)))


if __name__ == "__main__":
    principal(Path(sys.argv[1]) if len(sys.argv) > 1 else Path(tempfile.gettempdir()) / "mesure-signes.pkl")
