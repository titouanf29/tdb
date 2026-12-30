"""
Le dossier d'un actif : des faits, calculés sur ses bougies.

Des nombres et des codes, jamais de phrase : la façade parle autrement à chaque
profil. Ce qui ne se sait pas vaut None. Rien ici ne lit le réseau : tout part
des listes de `market.bougies`, les mêmes que celles du navigateur, donc les
deux donnent les mêmes chiffres.

Les règles qui se retrouvent dans la façade (espace/reperes.js) sont écrites
pareil, pour que la fiche ne se contredise pas : « depuis un mois » part de la
même date un mois plus tôt (depuis.py), « du surplace » veut dire moins de
1,1 jour ordinaire en un mois.
"""
from __future__ import annotations

from datetime import datetime, timezone

import numpy as np
import pandas as pd

from ..routes._figures import pivots
from ..routes._indicators import adx_wilder, atr_wilder, percentile_rank, rsi_wilder
from . import signes
from .depuis import RECULS, rang, rangs

JOUR = 86_400_000
PLAT_AN = 10.0        # en % : au-delà, sur un an, personne ne dit que le prix n'a pas bougé, même le gaz
PLAT = 1.1            # en jours ordinaires, sur un mois (même seuil que `description`)
MINI_CAS = 30         # en dessous, un pourcentage ne veut rien dire
SAUTS_MAX = 5         # au-delà, la courbe d'un contrat raconte ses échéances autant que son prix


def _n(v, d=4):
    """Un nombre qui passe en JSON, ou None. Quatre décimales : la page arrondit, et arrondir deux fois ferait
    dire +3,0 % ici et +2,9 % juste au-dessus pour la même variation."""
    try:
        v = float(v)
    except (TypeError, ValueError):
        return None
    return round(v, d) if np.isfinite(v) else None


def _jour(t) -> str:
    return datetime.fromtimestamp(t / 1000, tz=timezone.utc).date().isoformat()


def rythme(monde: str) -> dict:
    """Combien de bougies d'un jour font une semaine, un mois, un an : pour les seuils et les fenêtres.
    « Depuis un mois » se compte, lui, au calendrier."""
    return ({"semaine": 7, "mois": 30, "trois_mois": 90, "six_mois": 182, "an": 365} if monde == "crypto"
            else {"semaine": 5, "mois": 22, "trois_mois": 64, "six_mois": 126, "an": 252})


def _entre(c: np.ndarray, de: int | None, a: int = -1):
    """La variation en %, d'une bougie à une autre. None si le prix a touché zéro : un pourcentage n'y a plus de sens."""
    a = len(c) + a if a < 0 else a
    if de is None or not 0 <= de < a or not (c[de] > 0 and c[a] > 0):
        return None
    return float(c[a] / c[de] - 1) * 100


def _serie(b: dict) -> pd.DataFrame:
    d = pd.DataFrame({k: np.asarray(b[k], dtype=float) for k in ("o", "h", "l", "c")})
    d["v"] = np.asarray(b["v"], dtype=float) if b.get("v") else np.nan
    d["t"] = np.asarray(b["t"], dtype="int64")
    return d


def avec_prix(b: dict, prix, jour, seance: dict | None = None) -> tuple[dict, bool]:
    """Les bougies, et le prix du moment par-dessus, comme `jours()` dans facade/espace/moteur.js : le chiffre en haut
    de la page et le dossier parlent du même instant. `seance` : ce que la source dit de cette séance avec le prix
    (_prices.py). Rend aussi : la dernière n'est-elle qu'un point ?"""
    if not prix or not jour or prix <= 0:
        return b, False
    x = {k: list(b[k]) if b.get(k) else None for k in ("t", "o", "h", "l", "c", "v")}
    point = jour > x["t"][-1]
    if point:
        for k in ("o", "h", "l", "c"):
            x[k].append(seance[k] if seance and k != "c" else prix)
        x["t"].append(jour)
        if x["v"]:
            x["v"].append(seance["v"] if seance else 0)
    elif jour == x["t"][-1]:
        haut, bas = (max(prix, seance["h"]), min(prix, seance["l"])) if seance else (prix, prix)
        x["c"][-1], x["h"][-1], x["l"][-1] = prix, max(x["h"][-1], haut), min(x["l"][-1], bas)
        if seance and x["v"]:
            x["v"][-1] = max(x["v"][-1], seance["v"])
    return x, point and not seance


def grouper(d: pd.DataFrame, unite: str) -> pd.DataFrame:
    """Des semaines (du lundi) ou des mois, faits avec les jours, comme dans le navigateur."""
    j = d.t // JOUR
    cle = (j + 3) // 7 if unite == "semaine" else pd.to_datetime(d.t, unit="ms").dt.strftime("%Y%m").astype(int)
    return d.groupby(cle.to_numpy()).agg(o=("o", "first"), h=("h", "max"), l=("l", "min"), c=("c", "last"),
                                         v=("v", "sum"), t=("t", "first")).reset_index(drop=True)


def ordinaires(d: pd.DataFrame) -> np.ndarray:
    """Ce que le prix parcourt un jour ordinaire, en % : l'ATR de 14 jours, à chaque date."""
    return (atr_wilder(d.h, d.l, d.c) / d.c.where(d.c > 0) * 100).to_numpy()


def lecture(d: pd.DataFrame, unite: str) -> dict | None:
    """RSI, MACD, ADX, ATR et moyennes dans une unité de temps."""
    if len(d) < 30:
        return None
    c = d.c
    e = lambda x, n: x.ewm(span=n, adjust=False).mean()   # noqa: E731
    macd = e(c, 12) - e(c, 26)
    signal = e(macd, 9)
    adx, plus, moins = adx_wilder(d.h, d.l, c)
    atr, prix = atr_wilder(d.h, d.l, c).iloc[-1], c.iloc[-1]
    moyennes = {}
    for n in (20, 50, 200):
        m = c.tail(n).mean() if len(c) >= n else None
        moyennes[str(n)] = None if m is None or m <= 0 else {"prix": _n(m, 6), "ecart": _n((prix / m - 1) * 100, 4)}
    assez = len(d) >= 35    # le MACD et son signal : 26 bougies puis 9
    return {"unite": unite, "bougies": len(d), "rsi": _n(rsi_wilder(c).iloc[-1], 1),
            "macd": _n(macd.iloc[-1], 6) if assez else None, "signal": _n(signal.iloc[-1], 6) if assez else None,
            "adx": _n(adx, 1) if adx else None, "plus": _n(plus, 1) if adx else None, "moins": _n(moins, 1) if adx else None,
            "atr": _n(atr, 6), "atr_pct": _n(atr / prix * 100, 4) if prix > 0 else None, "moyennes": moyennes}


def sens_de(v, n: int, mois: int, ordinaire) -> str | None:
    """hausse, baisse ou plat : la variation comparée à ce que fait le hasard d'un marché ordinaire sur `n` bougies."""
    if v is None or not ordinaire:
        return None
    seuil = PLAT * ordinaire * (n / mois) ** .5
    return "plat" if abs(v) < seuil else "hausse" if v > 0 else "baisse"


def horizons(c: np.ndarray, t: np.ndarray, r: dict, ordinaire) -> dict:
    out = {}
    for nom, n, moy in (("semaine", r["semaine"], 20), ("mois", r["mois"], 50), ("an", r["an"], 200)):
        v = _entre(c, rang(t, nom))
        m = c[-moy:].mean() if len(c) >= moy else None
        out[nom] = None if v is None else {
            "variation": _n(v, 4),
            "sens": sens_de(v, n, r["mois"], ordinaire) if nom != "an" or abs(v) < PLAT_AN else "hausse" if v > 0 else "baisse",
            "jours_ordinaires": _n(abs(v) / ordinaire, 1) if ordinaire else None,
            "moyenne": moy, "ecart_moyenne": _n((c[-1] / m - 1) * 100, 4) if m and m > 0 else None}
    return out


def niveaux(d: pd.DataFrame, r: dict, ordinaire, finies: int) -> list[dict]:
    """Les prix où la courbe s'est retournée au moins deux fois depuis un an.

    Un retournement : un sommet ou un creux qui domine ses trois voisines de
    chaque côté. Deux retournements à moins d'un demi-jour ordinaire du même
    prix comptent pour le même niveau. `hauts` : combien étaient des sommets. Au-dessus du prix, un
    niveau peut n'avoir que des creux : on ne dit pas alors que la hausse y a calé."""
    if not ordinaire or finies < 40:
        return []
    an = d.iloc[max(0, finies - r["an"]):finies]
    prix = float(d.c.iloc[-1])
    if prix <= 0:
        return []
    marge = prix * ordinaire / 100 / 2
    p = [(x.prix, x.i, x.genre) for x in pivots(an.h.to_numpy(), an.l.to_numpy(), 3)]
    out = []
    while p:
        centre = max(p, key=lambda x: (sum(abs(y[0] - x[0]) <= marge for y in p), x[1]))[0]
        groupe = [y for y in p if abs(y[0] - centre) <= marge]
        if len(groupe) < 2:
            break
        p = [y for y in p if y not in groupe]
        niveau = float(np.median([y[0] for y in groupe]))
        ecart = (niveau / prix - 1) * 100
        out.append({"prix": _n(niveau, 6), "touches": len(groupe), "hauts": sum(y[2] == "haut" for y in groupe), "ecart": _n(ecart, 4),
                    "jours": _n(abs(ecart) / ordinaire, 1),
                    "cote": "dessus" if ecart > 0 else "dessous",
                    "dernier": _jour(int(an.t.iloc[max(y[1] for y in groupe)]))})
    choix = []
    for cote in ("dessus", "dessous"):
        ici = [x for x in out if x["cote"] == cote and x["jours"] <= 15]
        choix += sorted(ici, key=lambda x: (-x["touches"], x["jours"]))[:3]
    return sorted(choix, key=lambda x: -x["prix"])


def agitation(d: pd.DataFrame, ord_: np.ndarray, r: dict) -> dict | None:
    """Ce que le prix parcourt un jour ordinaire, et si c'est beaucoup POUR LUI."""
    if len(d) < 15 or not np.isfinite(ord_[-1]):
        return None
    rang = percentile_rank(pd.Series(ord_[-r["an"]:]))
    x, veille = d.iloc[-1], d.c.iloc[-2]
    # Un seul prix, ni plus haut ni plus bas : la séance vient d'ouvrir, on ne sait pas encore ce qu'elle a parcouru.
    jour = (max(x.h, veille) - min(x.l, veille)) / veille * 100 if veille > 0 and x.h > x.l else None
    return {"ordinaire": _n(ord_[-1], 4), "rang": rang,
            "etat": None if rang is None else "calme" if rang <= 25 else "agite" if rang >= 75 else "habituel",
            "aujourdhui": _n(jour, 4)}


def annee(d: pd.DataFrame) -> dict | None:
    if len(d) < 60:
        return None
    k = rang(d.t.to_numpy(), "an")
    a = d.iloc[0 if k is None else k + 1:]
    ih, il, prix = a.h.idxmax(), a.l.idxmin(), float(d.c.iloc[-1])
    haut, bas = float(a.h[ih]), float(a.l[il])
    if haut <= bas or bas <= 0:
        return None
    return {"haut": _n(haut, 6), "haut_le": _jour(int(a.t[ih])), "bas": _n(bas, 6), "bas_le": _jour(int(a.t[il])),
            "place": _n((prix - bas) / (haut - bas) * 100, 0), "sous_haut": _n((prix / haut - 1) * 100, 4),
            "sur_bas": _n((prix / bas - 1) * 100, 4), "entiere": k is not None}


def volume(d: pd.DataFrame, r: dict, finies: int, matiere: bool = False) -> dict | None:
    """La dernière séance finie contre les vingt d'avant. Une séance en cours n'a pas dit son dernier mot.

    `matiere` : en fin de contrat, presque plus rien ne s'échange, et ces jours-là ne se comparent pas aux
    autres. Le rang sur un an les laisse de côté. Il se tait quand ils font plus de la moitié de l'année."""
    v = d.v.to_numpy()[:finies]
    if len(v) < 21 or not np.isfinite(v[-21:]).all() or v[-1] <= 0:
        return None
    moy = v[-21:-1].mean()
    if moy <= 0:
        return None
    an = v[-r["an"]:]
    if matiere:
        vifs = an[an >= moy / 20]
        an = vifs if 2 * len(vifs) >= len(an) else vifs[:0]
    return {"fois": _n(v[-1] / moy, 4), "dernier": _n(v[-1], 0), "moyenne": _n(moy, 0), "le": _jour(int(d.t.iloc[finies - 1])),
            "rang": percentile_rank(pd.Series(an), v[-1]), "sens": 1 if d.c.iloc[finies - 1] >= d.c.iloc[finies - 2] else -1}


def performances(d: pd.DataFrame) -> dict:
    c, t = d.c.to_numpy(), d.t.to_numpy()
    jan = np.datetime64(f"{datetime.fromtimestamp(t[-1] / 1000, tz=timezone.utc).year}-01-01").astype("datetime64[ms]").astype("int64")
    avant = int(np.searchsorted(t, jan))
    out = {k: _n(_entre(c, rang(t, k)), 4) for k in RECULS}
    out["janvier"] = _n(_entre(c, avant - 1), 4)
    out["depuis_le"] = _jour(int(t[0]))
    out["depuis"] = _n(_entre(c, 0), 4)
    return out


def force(d: pd.DataFrame, autre: dict | None, r: dict) -> dict | None:
    """Lui, et ce à quoi on le compare, entre les mêmes dates."""
    if not autre or len(autre["t"]) < 30:
        return None
    t, c = d.t.to_numpy(), d.c.to_numpy()
    ta, ca = np.asarray(autre["t"], dtype="int64"), np.asarray(autre["c"], dtype=float)
    k = np.searchsorted(ta, t, side="right") - 1          # la dernière clôture connue ce jour-là
    a = np.where(k >= 0, ca[np.maximum(k, 0)], np.nan)
    if t[-1] - ta[-1] > 6 * JOUR:                         # une série arrêtée ne se compare pas
        return None
    out = {}
    for nom in ("semaine", "mois", "trois_mois", "an"):
        k = rang(t, nom)
        lui, eux = _entre(c, k), _entre(a, k)
        out[nom] = None if lui is None or eux is None else {"lui": _n(lui, 4), "autre": _n(eux, 4), "ecart": _n(lui - eux, 4)}
    # Bougent-ils ensemble ? Sur des semaines : d'un jour à l'autre, deux places
    # qui n'ouvrent pas aux mêmes heures auraient l'air de s'ignorer.
    s = pd.DataFrame({"x": c, "y": a}).where(lambda z: z > 0).iloc[::-r["semaine"]].iloc[:53].pct_change(fill_method=None).dropna()
    out["ensemble"] = _n(s.x.corr(s.y), 4) if len(s) >= 26 else None
    return out


def sauts(d: pd.DataFrame, ord_: np.ndarray, r: dict) -> int:
    """Les ouvertures à plus d'un jour ordinaire de la veille, depuis un an."""
    veille = d.c.shift(1)
    g = (d.o / veille.where(veille > 0) - 1).abs() * 100
    return int((g > pd.Series(ord_).shift(1)).tail(r["an"]).sum())


def _situations(c: np.ndarray, t: np.ndarray, ord_: np.ndarray, r: dict) -> list:
    """À chaque date : au-dessus ou en dessous de sa moyenne de 200 jours, et le sens du dernier mois."""
    m = pd.Series(c).rolling(200).mean().to_numpy()
    n, out, de = r["mois"], [None] * len(c), rangs(t, "mois")
    for i in range(200, len(c)):
        s = sens_de(_entre(c, int(de[i]), i), n, n, ord_[i] if np.isfinite(ord_[i]) else None)
        if s and m[i] > 0:
            out[i] = ("dessus" if c[i] >= m[i] else "dessous", s)
    return out


def passe(d: pd.DataFrame, ord_: np.ndarray, r: dict, finies: int) -> dict:
    """Les autres fois où il était dans la même situation, et ce qu'il a fait un mois plus tard.

    Deux cas sont séparés d'un mois au moins : des jours voisins racontent le
    même mois, les compter tous gonflerait le nombre de cas. L'ordinaire, c'est
    la part des mois finis en hausse quel que soit le jour de départ."""
    n, c = r["mois"], d.c.to_numpy()[:finies]
    if len(c) < 200 + r["an"]:
        return {"raison": "court"}
    s = _situations(c, d.t.to_numpy()[:finies], ord_, r)
    if s[-1] is None:
        return {"raison": "court"}
    suite = np.array([v if (v := _entre(c, i, i + n)) is not None else np.nan for i in range(len(c) - n)])
    ordi = suite[200:][np.isfinite(suite[200:])]
    cas, dernier = [], -n
    for i in range(200, len(c) - n):
        if s[i] == s[-1] and i - dernier >= n and np.isfinite(suite[i]):
            cas.append(suite[i])
            dernier = i
    k, base = len(cas), float((ordi > 0).mean() * 100)
    out = {"raison": None, "moyenne": s[-1][0], "mois": s[-1][1], "bougies": n, "cas": k, "assez": k >= MINI_CAS,
           "depuis": _jour(int(d.t.iloc[200])), "ordinaire": _n(base, 0), "ordinaire_milieu": _n(np.median(ordi), 1)}
    if k >= MINI_CAS:
        p = float(np.mean(np.array(cas) > 0))
        marge = 196 * (p * (1 - p) / k) ** .5
        out.update(hausse=_n(p * 100, 0), marge=_n(marge, 0), milieu=_n(np.median(cas), 1),
                   quart_bas=_n(np.percentile(cas, 25), 1), quart_haut=_n(np.percentile(cas, 75), 1),
                   differe=bool(abs(p * 100 - base) > marge))
    return out


def trous(d: pd.DataFrame, monde: str, r: dict) -> int:
    """Les silences anormaux depuis un an : plus de cinq jours de suite sans bougie (deux en crypto)."""
    e = np.diff(d.t.to_numpy()[-r["an"]:]) / JOUR
    return int((e > (1.5 if monde == "crypto" else 5.5)).sum())


def calculer(b: dict, fiche: dict, autre: dict | None = None, en_cours: bool = False) -> dict:
    """Tout ce qui se lit dans les bougies. `en_cours` : la dernière se forme encore."""
    d, monde = _serie(b), fiche["monde"]
    r, n = rythme(monde), len(d)
    finies = n - 1 if en_cours and n > 1 else n
    ord_ = ordinaires(d)
    # Le jour ordinaire se lit sur la dernière bougie, même en cours : c'est ce que fait la page (`ordinaire`, moteur.js),
    # et deux chiffres pour la même chose sur le même écran en feraient un faux.
    o = float(ord_[-1]) if n >= 15 and np.isfinite(ord_[-1]) else None
    c = d.c.to_numpy()
    contrat = None
    if fiche["classe"] == "matiere":
        k = sauts(d, ord_, r)
        contrat = {"sauts": k, "genant": k >= SAUTS_MAX}
    return {
        "prix": _n(c[-1], 6), "jour": _jour(int(d.t.iloc[-1])), "en_cours": en_cours,
        "bougies": n, "depuis": _jour(int(d.t.iloc[0])), "trous": trous(d, monde, r),
        "horizons": horizons(c, d.t.to_numpy(), r, o),
        "temps": [x for x in (lecture(d, "jour"), lecture(grouper(d, "semaine"), "semaine"),
                              lecture(grouper(d, "mois"), "mois")) if x],
        "agitation": agitation(d, ord_, r), "annee": annee(d), "niveaux": niveaux(d, r, o, finies),
        "volume": volume(d, r, finies, fiche["classe"] == "matiere") if fiche["classe"] not in ("indice", "devise") else None,
        "performances": performances(d), "force": force(d, autre, r), "contrat": contrat,
        "passe": {"raison": "echeances"} if contrat and contrat["genant"] else passe(d, ord_, r, finies),
        "score": signes.lire(b, monde, fiche["classe"], autre, finies),
    }
