"""Les douze signes d'un actif, et de quel côté chacun penche : c'est le score de Nord.

Un signe se lit dans les bougies d'un jour et vaut +1 (plutôt la hausse), -1
(plutôt la baisse) ou 0 (rien de net). Quatre familles de trois : le prix et ses
moyennes, la tendance, l'élan, le contexte. Chacun compte autant que les autres.
Le score part de 50 et va de 0 (tous vers la baisse) à 100 (tous vers la hausse).

CE QU'IL NE FAIT PAS. Il décrit, il ne prévoit pas. Mesuré sur 60 actifs, de
janvier 2020 à décembre 2026 (scripts/mesurer_signes.py) : un mois plus tard,
le prix avait monté à peu près aussi souvent après un score haut qu'après un
score bas. Le site le dit à côté du chiffre, et ces douze signes ne se règlent
pas pour faire mieux sur le passé.

LE MÊME CHIFFRE PARTOUT. Un signe ne regarde jamais plus de treize mois : la
fiche, qui lit dix ans, et le tableau, qui en lit treize mois, rendent donc le
même. La façade refait ce calcul pour la visite (facade/espace/signes.js) ;
tests/test_signes.py compare les deux. Changer l'un, c'est changer l'autre.
"""
from __future__ import annotations

import math

import numpy as np
import pandas as pd

from ..routes._figures import pivots
from ..routes._indicators import atr_wilder, rsi_wilder
from .depuis import rang

JOUR = 86_400_000
# Dans l'ordre où ils s'écrivent : un caractère chacun, « + », « - », « 0 », et « . » quand on ne sait pas.
CLES = ("m20", "m50", "m200", "croise", "semaines", "sommets", "rsi", "macd", "mois", "volume", "force", "annee")
MINI = 8             # en dessous, on ne sait pas assez de choses pour donner un score
PROCHE = .25         # en ATR : plus près d'une moyenne que ça, le prix est dessus
SURPLACE = 1.1       # en jours ordinaires, sur un mois : la règle de dossier_actif.PLAT
RETOURNEMENT = 5     # un sommet domine cinq bougies de chaque côté
FORCE = 3.0          # points d'écart avec son repère, sur trois mois
_MARQUE = {1: "+", -1: "-", 0: "0", None: "."}


def _cote(x, seuil) -> int:
    return 0 if abs(x) < seuil else 1 if x > 0 else -1


def _contre(t: list, c: np.ndarray, autre: dict | None) -> float | None:
    """Ce qu'il a fait de plus ou de moins que son repère sur trois mois, en points."""
    k = rang(t, "trois_mois")
    if not autre or len(autre["t"]) < 30 or k is None or t[-1] - autre["t"][-1] > 6 * JOUR:
        return None
    ta, ca = np.asarray(autre["t"], dtype="int64"), autre["c"]
    i, j = (int(np.searchsorted(ta, x, side="right")) - 1 for x in (t[k], t[-1]))
    if i < 0 or not (c[k] > 0 and ca[i] > 0):
        return None
    return (c[-1] / c[k] - ca[j] / ca[i]) * 100


def lire(b: dict, monde: str, classe: str, autre: dict | None = None, finies: int | None = None) -> dict | None:
    """Les signes d'un actif : {"signes": "+++0-.…", "valeurs": {clé: nombre}}.

    `b` : ses bougies d'un jour, comme les rend market.bougies. `autre` : celles de ce à quoi on le compare.
    `finies` : combien sont finies, quand la dernière se forme encore. None s'il y a trop peu de bougies."""
    t, c, n = b["t"], np.asarray(b["c"], dtype=float), len(b["c"])
    h, l = np.asarray(b["h"], dtype=float), np.asarray(b["l"], dtype=float)
    finies, p, crypto = finies or n, c[-1] if n else 0, monde == "crypto"
    if n < 60 or not p > 0:
        return None
    S = pd.Series(c)
    a = float(atr_wilder(pd.Series(h), pd.Series(l), S).iloc[-1])
    if not a > 0:
        return None
    v: dict[str, int | None] = dict.fromkeys(CLES)
    x: dict[str, float] = {}
    moy = {k: c[-k:].mean() if n >= k else None for k in (20, 50, 200)}
    for k, m in moy.items():
        if m:
            x[f"m{k}"], v[f"m{k}"] = (p / m - 1) * 100, _cote(p - m, PROCHE * a)
    if moy[200]:
        x["croise"], v["croise"] = (moy[50] / moy[200] - 1) * 100, _cote(moy[50] - moy[200], PROCHE * a)
    # la tendance des semaines : la dernière clôture de chacune, celle en cours comprise
    s = (np.asarray(t, dtype="int64") // JOUR + 3) // 7
    s = c[np.append(np.flatnonzero(np.diff(s)), n - 1)]
    if len(s) >= 50:
        s20, s50 = s[-20:].mean(), s[-50:].mean()
        x["semaines"], v["semaines"] = (p / s20 - 1) * 100, 1 if p > s20 > s50 else -1 if p < s20 < s50 else 0
    # ses deux derniers sommets et ses deux derniers creux, sur six mois
    de = max(0, finies - (182 if crypto else 126))
    q = pivots(h[de:finies], l[de:finies], RETOURNEMENT)[-4:]
    if len(q) == 4:
        monte = [q[2].prix > q[0].prix, q[3].prix > q[1].prix]
        v["sommets"] = 1 if all(monte) else -1 if not any(monte) else 0
    else:
        v["sommets"] = 0
    x["rsi"] = r = float(rsi_wilder(S).iloc[-1])
    v["rsi"] = 1 if r > 55 else -1 if r < 45 else 0
    macd = S.ewm(span=12, adjust=False).mean() - S.ewm(span=26, adjust=False).mean()
    d = float((macd - macd.ewm(span=9, adjust=False).mean()).iloc[-1])
    x["macd"], v["macd"] = d / a, _cote(d, .05 * a)
    k = rang(t, "mois")
    if k is not None and c[k] > 0:
        x["mois"] = (p / c[k] - 1) * 100
        v["mois"] = _cote(x["mois"], SURPLACE * a / p * 100)
    if classe not in ("indice", "devise") and b.get("v") and finies >= 21:
        vol, sens = np.asarray(b["v"][finies - 20:finies], dtype=float), np.sign(np.diff(c[finies - 21:finies]))
        haut, bas = vol[sens > 0].sum(), vol[sens < 0].sum()
        if haut + bas > 0 and (vol > 0).sum() >= 15:
            x["volume"] = haut / (haut + bas) * 100
            v["volume"] = 1 if x["volume"] >= 55 else -1 if x["volume"] <= 45 else 0
    if (e := _contre(t, c, autre)) is not None:
        x["force"], v["force"] = e, 1 if e > FORCE else -1 if e < -FORCE else 0
    k = rang(t, "an")
    k = 0 if k is None else k + 1
    haut, bas = h[k:].max(), l[k:].min()
    if haut > bas > 0:
        x["annee"] = (p - bas) / (haut - bas) * 100
        v["annee"] = 1 if x["annee"] >= 200 / 3 else -1 if x["annee"] <= 100 / 3 else 0
    return {"signes": "".join(_MARQUE[v[k]] for k in CLES),
            "valeurs": {k: round(float(z), 4) for k, z in x.items() if math.isfinite(z)}}


def score(signes: str | None) -> int | None:
    """De 0 à 100. None quand trop de signes manquent. Le même écart vers la hausse et vers la baisse donne deux scores symétriques."""
    connus = [s for s in signes or "" if s != "."]
    if len(connus) < MINI:
        return None
    d = connus.count("+") - connus.count("-")
    m = math.floor(50 * abs(d) / len(connus) + .5)
    return 50 + m if d > 0 else 50 - m
