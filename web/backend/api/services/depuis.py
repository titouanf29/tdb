"""« Depuis une semaine », « depuis un mois », « depuis un an » : un seul point de départ sur tout le site.

On part de la dernière clôture connue à la même date, une semaine, un mois ou un
an plus tôt, comme les sites de cours. Compter des séances (cinq, vingt-deux,
deux cent cinquante-deux) tombait à côté dès qu'un jour férié passait par là :
le 24 décembre 2026, Nvidia affichait -8,7 % sur un mois dans la liste et
-14,1 % sur sa page.

La façade refait ce calcul (`depuis`, web/frontend/src/facade/espace/moteur.js) :
tests/test_tableau.py compare les deux. Changer l'un, c'est changer l'autre.
"""
from __future__ import annotations

from bisect import bisect_right

import numpy as np
import pandas as pd

RECULS = {"semaine": pd.DateOffset(days=7), "mois": pd.DateOffset(months=1), "trois_mois": pd.DateOffset(months=3),
          "six_mois": pd.DateOffset(months=6), "an": pd.DateOffset(months=12), "trois_ans": pd.DateOffset(months=36),
          "cinq_ans": pd.DateOffset(months=60)}

# Ce qu'il faut demander à la source pour qu'il reste une clôture d'il y a un an : une année juste commence le lendemain.
UN_AN_ET_PLUS = "13mo"


def rang(t: list[int], quoi: str) -> int | None:
    """Le rang de la clôture d'où l'on part. `t` : le jour de chaque bougie, en millisecondes, dans l'ordre.
    None quand la série commence après : on ne sait pas."""
    if not len(t):
        return None
    k = bisect_right(t, (pd.Timestamp(int(t[-1]), unit="ms") - RECULS[quoi]).value // 10 ** 6) - 1
    return k if k >= 0 else None


def rangs(t: np.ndarray, quoi: str) -> np.ndarray:
    """La même chose vue de chaque bougie ; -1 quand la série commence après."""
    avant = pd.DatetimeIndex(np.asarray(t, dtype="datetime64[ms]")) - RECULS[quoi]
    return np.searchsorted(np.asarray(t, dtype="int64"), avant.as_unit("ms").asi8, side="right") - 1


def variation(close: pd.Series, quoi: str, prix: float | None = None) -> float | None:
    """En %, sur des clôtures datées. `prix` : celui du moment, s'il est plus frais que la dernière clôture.
    `janvier` part de la dernière clôture de l'année d'avant."""
    c = close.dropna()
    if c.empty:
        return None
    jour = c.index[-1]
    avant = c[c.index.year < jour.year] if quoi == "janvier" else c[c.index <= jour - RECULS[quoi]]
    if avant.empty or not avant.iloc[-1]:
        return None
    return (float(prix or c.iloc[-1]) / float(avant.iloc[-1]) - 1) * 100
