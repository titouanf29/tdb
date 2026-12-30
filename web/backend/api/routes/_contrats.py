"""Les contrats à terme changent d'échéance : le prix saute, et personne n'a rien gagné ni perdu.

« NG=F » n'est pas un actif, c'est une file de contrats : janvier, puis février…
Le 24 décembre 2026, Yahoo a mis février à la place de janvier, et le gaz s'est
affiché à −12 %. Ceux qui tenaient le contrat de février avaient perdu 2 %.

UNE SEULE RÈGLE POUR TOUT LE SERVEUR, en deux temps, parce que Yahoo change de
contrat à deux moments différents :

  1. DANS L'HISTORIQUE, le lendemain du dernier jour du contrat. Cette date est
     écrite dans le règlement de chaque Bourse : `echeance` la calcule.
  2. EN DIRECT, dès que le contrat suivant est le plus échangé, donc des jours
     ou des semaines plus tôt. Rien ne l'annonce, mais Yahoo dit, avec le prix,
     la variation DU CONTRAT coté : la clôture qu'elle suppose n'est alors pas
     celle de la série. C'est une égalité à vérifier, pas un saut à deviner.

MESURÉ le 25 décembre 2026 contre les contrats datés que Yahoo garde encore
(NGG27.NYM…), de septembre 2025 à décembre 2026 : 38 vrais changements, dont 11
en direct le 24 décembre, et 614 jours sans changement.
  1. Le calendrier : 27 changements d'historique sur 27, au jour près, aucun à
     tort. Il a été calé en regardant ces mêmes changements (un ou deux par
     contrat) : la preuve à part, ce sont quatre ans d'ouvertures, dont le saut
     est à ces dates-là de 2 à 29 fois l'ordinaire (rien de visible sur SI, HG,
     PL, PA et ALI, dont les échéances se suivent de près).
     Sans contrat daté pour comparer : CL et LBR (les ouvertures seules), et CC
     (le règlement seul, sa série n'avait qu'une bougie ce jour-là).
  2. En direct : 8 changements sur 11, les 3 autres faussant la variation de
     moins de 0,3 point. Une seule journée a pu être rejouée.
Chercher les sauts, comme avant, trouvait 16 changements sur 38 et en inventait 11.

UN SEUL CONTRAT À LA FOIS. Ces deux moments donnaient deux prix au gaz le même jour :
3,44 $ (janvier) à côté du graphique, 3,12 $ (février) dedans. Le site suit donc UN
contrat daté, le plus échangé, celui que montre `NG=F` en séance (`reconnaitre`) ;
`suivi` dit lequel, et tout en vient : le prix du moment, les bougies, l'argent fictif.
Il avance, jamais il ne recule. Tant qu'on ne sait pas, tout marche avec `NG=F`, comme
avant, et le point 2 ci-dessus sert encore. Qui le vérifie, qui le garde, et ce que
deviennent les positions quand il change : services/suivi_contrats.py.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

import httpx
import numpy as np

from ._feries import jour_special, nieme, plus
from ._seances import cadran_du_jour, jour_de_seance

logger = logging.getLogger(__name__)

# Les mois de livraison, et la règle du dernier jour. `fin -3` : le troisième
# jour ouvré en partant de la fin du mois de livraison. `avant -1` : le dernier
# jour ouvré du mois qui précède la livraison.
_TOUS = tuple(range(1, 13))
_REGLES: dict[str, tuple[tuple[int, ...], str, int]] = {
    "GC=F": ((2, 4, 6, 8, 12), "avant", -2),
    "SI=F": (_TOUS, "fin", -3), "HG=F": (_TOUS, "fin", -3), "PL=F": (_TOUS, "fin", -3),
    "PA=F": (_TOUS, "fin", -3), "ALI=F": (_TOUS, "fin", -3),
    "CL=F": (_TOUS, "brut", 0), "BZ=F": (_TOUS, "avant", -1),
    "NG=F": (_TOUS, "avant", -3), "RB=F": (_TOUS, "avant", -1), "HO=F": (_TOUS, "avant", -1),
    "ZC=F": ((3, 5, 7, 9, 12), "veille", 15), "ZW=F": ((3, 5, 7, 9, 12), "veille", 15),
    "ZS=F": ((1, 3, 5, 7, 8, 9, 11), "veille", 15), "LBR=F": ((1, 3, 5, 7, 9, 11), "veille", 16),
    "LE=F": ((2, 4, 6, 8, 10, 12), "fin", -1), "HE=F": ((2, 4, 5, 6, 7, 8, 10, 12), "fin", 10),
    "GF=F": ((1, 3, 4, 5, 8, 9, 10, 11), "jeudi", 0),
    "KC=F": ((3, 5, 7, 9, 12), "fin", -9), "CC=F": ((3, 5, 7, 9, 12), "fin", -12),
    "SB=F": ((3, 5, 7, 10), "avant", -1), "CT=F": ((3, 5, 7, 10, 12), "fin", -17),
    "OJ=F": ((1, 3, 5, 7, 9, 11), "fin", -15),
}


def _ouvre(d: date) -> bool:
    """Un jour ouvré, au sens des règlements : New York n'est pas fermée."""
    j = jour_special("NEWYORK", d) if d.weekday() < 5 else None
    return d.weekday() < 5 and not (j and not j.seances)


def _ouvres(annee: int, mois: int) -> list[date]:
    return [d for k in range(1, 32) if (d := _jour(annee, mois, k)) and _ouvre(d)]


def _jour(annee: int, mois: int, quantieme: int) -> date | None:
    try:
        return date(annee, mois, quantieme)
    except ValueError:
        return None


def _veille_ouvree(d: date) -> date:
    d = plus(d, -1)
    while not _ouvre(d):
        d = plus(d, -1)
    return d


def echeance(symbol: str, annee: int, mois: int) -> date:
    """Le dernier jour où ce contrat est celui de l'historique."""
    _, genre, n = _REGLES[symbol]
    if genre == "fin":
        l = _ouvres(annee, mois)
        return l[n - 1] if n > 0 else l[n]
    if genre == "veille":  # la veille ouvrée du quinze, ou du seize pour le bois
        return _veille_ouvree(date(annee, mois, n))
    if genre == "jeudi":  # le dernier jeudi ; en novembre, celui d'avant Thanksgiving
        d = nieme(annee, mois, 3, 0)
        return plus(nieme(annee, 11, 3, 4), -7) if mois == 11 else d if _ouvre(d) else _veille_ouvree(d)
    a, m = (annee, mois - 1) if mois > 1 else (annee - 1, 12)
    if genre == "avant":
        # L'or : jusqu'au printemps 2026, Yahoo gardait l'ancien contrat un jour de plus.
        return _ouvres(a, m)[-1 if symbol == "GC=F" and (a, m) < (2026, 5) else n]
    # Le pétrole : trois jours ouvrés avant le 25, quatre si le 25 est fermé.
    d = date(a, m, 25)
    for _ in range(3 if _ouvre(d) else 4):
        d = _veille_ouvree(d)
    return d


@lru_cache(maxsize=600)
def _echeances(symbol: str, annee: int) -> tuple[date, ...]:
    return tuple(echeance(symbol, annee, m) for m in _REGLES[symbol][0])


def releves(symbol: str, jours: list[date]) -> list[int]:
    """Les rangs des bougies du jour qui viennent d'un autre contrat que la précédente."""
    if symbol not in _REGLES or len(jours) < 2:
        return []
    fins = sorted(e for a in range(jours[0].year, jours[-1].year + 2) for e in _echeances(symbol, a))
    out, k = [], 0
    for i in range(1, len(jours)):
        while k < len(fins) and fins[k] < jours[i - 1]:
            k += 1
        if k < len(fins) and fins[k] < jours[i]:
            out.append(i)
    return out


# ── Le contrat suivi ─────────────────────────────────────────────────────────

# Le nom d'un contrat daté : NG, la lettre du mois, l'année, la place. NGG27.NYM : le gaz de février 2027.
_LETTRES = "FGHJKMNQUVXZ"
_PLACES = {**dict.fromkeys(("CL", "BZ", "NG", "RB", "HO", "PL", "PA"), "NYM"), **dict.fromkeys(("GC", "SI", "HG", "ALI"), "CMX"),
           **dict.fromkeys(("ZC", "ZW", "ZS"), "CBT"), **dict.fromkeys(("LBR", "LE", "HE", "GF"), "CME"),
           **dict.fromkeys(("KC", "CC", "SB", "CT", "OJ"), "NYB")}
# Le Brent s'arrête deux mois avant sa livraison : celui du 31 décembre est celui de février.
_DECALE = {"BZ=F": 1}
CANDIDATS = 4

# symbole -> contrat suivi, et les changements passés, du plus ancien au plus récent :
# {"ancien", "nouveau", "rapport", "le", "depuis", "clotures"}. Remplis par services/suivi_contrats.py.
_SUIVIS: dict[str, str] = {}
_PASSAGES: dict[str, list[dict]] = {}
_DEPUIS: dict[str, str] = {}  # le jour où l'on a commencé à suivre celui d'aujourd'hui


def nom_date(symbol: str, annee: int, mois: int) -> str:
    n = annee * 12 + mois - 1 + _DECALE.get(symbol, 0)
    return f"{symbol[:-2]}{_LETTRES[n % 12]}{n // 12 % 100:02d}.{_PLACES[symbol[:-2]]}"


def mois_de(contrat: str) -> str:
    """« NGG27.NYM » : « 2027-02 »."""
    c = contrat.split(".")[0]
    return f"20{c[-2:]}-{_LETTRES.index(c[-3]) + 1:02d}"


def fin_de(symbol: str, contrat: str) -> date:
    """Le dernier jour de ce contrat, au calendrier."""
    annee, mois = map(int, mois_de(contrat).split("-"))
    n = annee * 12 + mois - 1 - _DECALE.get(symbol, 0)
    return echeance(symbol, n // 12, n % 12 + 1)


def candidats(symbol: str, jour: date, combien: int = CANDIDATS) -> list[str]:
    """Les prochains contrats à échoir, celui du calendrier en premier."""
    l = sorted((e, a, m) for a in (jour.year, jour.year + 1, jour.year + 2) for m, e in zip(_REGLES[symbol][0], _echeances(symbol, a)) if e >= jour)
    return [nom_date(symbol, a, m) for _, a, m in l[:combien]]


def derniere_echeance(symbol: str, jour: date) -> date:
    """La dernière échéance déjà passée ce jour-là."""
    return max(e for a in (jour.year - 1, jour.year, jour.year + 1) for e in _echeances(symbol, a) if e < jour)


def suivi(symbol: str) -> str | None:
    """Le contrat daté dont tout le site parle. None : on ne sait pas, ou ce n'est pas un contrat à terme."""
    return _SUIVIS.get(symbol.upper())


def _cote(x) -> tuple[float, float] | None:
    try:
        p, v = float(x["fulldayPrice"]), float(x["fulldayChangePercent"])
        return (p, v) if p > 0 and np.isfinite(p) and np.isfinite(v) else None
    except (TypeError, ValueError, KeyError):
        return None


def reconnaitre(symbol: str, lus: dict, ancien: str | None, jour: date) -> str | None:
    """Le contrat daté que montre `symbol`, lu au même moment que lui. None : on ne peut pas le dire.

    Son nom ment (« Jan 27 » au prix de février) : on compare le prix ET la variation.
    Deux contrats peuvent coter à trois millièmes l'un de l'autre (le fioul), et même à
    quatre dix-millièmes (le platine) : l'égalité exacte passe donc avant l'à-peu-près, et dans
    le doute on garde celui que l'on suit. Jamais un contrat plus ancien."""
    ici = _cote(lus.get(symbol))
    if not ici:
        return None
    l = {c: q for c in candidats(symbol, jour) if (q := _cote(lus.get(c)))
         and not (ancien and fin_de(symbol, c) < fin_de(symbol, ancien))}
    proches = [c for c, q in l.items() if pareil(q[0], ici[0]) and abs(q[1] - ici[1]) <= .05]
    exacts = [c for c in proches if abs(l[c][0] / ici[0] - 1) < 1e-6 and abs(l[c][1] - ici[1]) <= .002]
    # Celui que l'on suit n'a pas répondu : son voisin n'est proche que faute de comparaison.
    muet = bool(ancien) and ancien not in l and fin_de(symbol, ancien) >= jour
    for groupe in (exacts,) if muet else (exacts, proches):
        if ancien in groupe:
            return ancien
        if groupe:
            return groupe[0] if len(groupe) == 1 else None
    return None


# ── Passer d'un contrat à l'autre ────────────────────────────────────────────

def facteur(symbol: str, de: str | None, vers: str | None = None, perdu: float | None = None) -> float | None:
    """Par combien multiplier un prix de l'ancien contrat pour le dire dans le nouveau.

    `de` à None : depuis le tout premier contrat suivi. `vers` à None : jusqu'à celui d'aujourd'hui.
    None : aucun chemin connu, ou un changement dont le rapport n'a pas pu être lu. `perdu` : le
    rapport à compter pour celui-là (1 pour la courbe d'un compte, comme `clotures_suivies`)."""
    l = _PASSAGES.get(symbol.upper(), [])
    fin = vers or suivi(symbol)
    ici, f = de or (l[0]["ancien"] if l else fin), 1.0
    for p in l:
        if ici == fin:
            break
        if p["ancien"] == ici:
            if not (r := p["rapport"] or perdu):
                return None
            f, ici = f * r, p["nouveau"]
    return f if ici == fin else None


def recule(symbol: str, de: str | None, vers: str) -> bool:
    """`vers` s'arrête avant `de` : ce serveur-ci est en retard sur un autre, on ne touche à rien."""
    return bool(de) and fin_de(symbol, vers) < fin_de(symbol, de)


def contrat_cote(symbol: str, cours: dict | None) -> str | None:
    """Le contrat daté dont vient ce cours : une position ou une alerte le retient."""
    s, mois = symbol.upper(), (cours or {}).get("echeance")
    tous = [suivi(s), *(c for p in _PASSAGES.get(s, []) for c in (p["nouveau"], p["ancien"]))]
    return next((c for c in tous if c and mois_de(c) == mois), None) if mois else None


def prix_pour(ligne: dict, cours: dict | None) -> float | None:
    """Le cours à comparer aux niveaux de cette ligne (une position, une alerte), dans SON contrat.

    Pendant un changement, l'une peut avoir déjà changé et l'autre pas encore : le
    rapport connu les réconcilie. Sans lui, pas de prix : mieux vaut attendre
    un passage que fermer une position sur le prix d'un autre contrat."""
    p, sien = (cours or {}).get("price"), ligne.get("contrat")
    if not p or not sien:
        return p
    mois = cours.get("echeance")
    if not mois:
        return None
    if mois == mois_de(sien):
        return p
    s = ligne["symbol"].upper()
    autre = contrat_cote(s, cours)
    if not autre:
        return None
    if f := facteur(s, sien, autre):
        return p / f
    return p * f if (f := facteur(s, autre, sien)) else None


def saut_au_bout(df, symbol: str, semaine: bool = False) -> bool:
    """La dernière bougie (du jour, ou de la semaine) vient-elle d'un autre contrat que la précédente ?

    Son écart avec celle d'avant n'est alors un mouvement pour personne : la veille des stratégies se tait."""
    if symbol not in _REGLES or len(df) < 2:
        return False
    j = _jours_des_bougies(df, symbol, True)
    fin, veille = j[-1].item(), j[-2].item()
    if semaine:
        lundi = plus(fin, -fin.weekday())
        fin, veille = min(plus(lundi, 7), jour_de_seance(symbol, datetime.now(timezone.utc))), _veille_ouvree(lundi)
    raccord = df.attrs.get("raccord")
    return derniere_echeance(symbol, fin) >= veille or (raccord is not None and raccord // 86_400_000 > (veille - date(1970, 1, 1)).days)


def _coupe(symbol: str) -> date:
    return derniere_echeance(symbol, jour_de_seance(symbol, datetime.now(timezone.utc)))


def a_lire_seul(symbol: str) -> str | None:
    """Le contrat suivi, quand la série servie ne le montre pas depuis le premier jour où on l'a suivi.

    En avance sur le calendrier, il laisse encore quelques jours de l'autre contrat dans `XX=F`."""
    s = symbol.upper()
    return suivi(s) if s in _REGLES and _DEPUIS.get(s) and _DEPUIS[s] <= _coupe(s).isoformat() else None


def clotures_suivies(symbol: str, jours: list[date], cours: list[float], siennes: dict[date, float] | None = None
                     ) -> tuple[list[date], list[float]]:
    """Les clôtures passées du contrat QUE L'ON SUIVAIT chaque jour, dites dans celui d'aujourd'hui.

    Les bougies servies sont celles du contrat du moment : une position prise en décembre sur
    janvier y aurait changé de valeur chaque soir déjà passé. `jours`, `cours` : la série servie ;
    `siennes` : les clôtures propres au contrat du moment (voir `a_lire_seul`)."""
    symbol = symbol.upper()
    l = _PASSAGES.get(symbol, [])
    if not jours or not (l or siennes):
        return jours, cours
    coupe = _coupe(symbol)
    tout = 1.0
    for p in l:
        tout *= p["rapport"] or 1.0
    # Avant le premier contrat suivi, la série est celle de la source, contrat par contrat.
    out = {j: c * (tout if j <= coupe else 1.0) for j, c in zip(jours, cours)}
    out.update({j: c for j, c in (siennes or {}).items() if j.isoformat() >= _DEPUIS.get(symbol, "9")})
    f = 1.0
    for p in reversed(l):
        f *= p["rapport"] or 1.0
        for j, c in (p.get("clotures") or {}).items():
            if (p.get("depuis") or "") <= j < p["le"][:10]:
                out[date.fromisoformat(j)] = c * f
    return sorted(out), [out[j] for j in sorted(out)]


# ── Les bougies du contrat suivi ─────────────────────────────────────────────

# Large exprès : demander `XX=F` pour rien coûte une requête, l'oublier laisserait un trou.
_JOURS = {"1d": 4, "5d": 9, "1mo": 33, "60d": 90, "3mo": 95, "6mo": 187, "1y": 368, "13mo": 403, "2y": 733, "5y": 1830, "10y": 3660}
# Le contrat suivi sert seul s'il s'échangeait déjà avant d'être en tête. Mesuré le 25 décembre
# 2026 : ses bougies par jour avant la dernière échéance, rapportées à celles de ses dix derniers
# jours. En 5 et 15 minutes, 17 matières sont au-dessus de 0,75, et cinq (PA, ALI, BZ, LBR, OJ)
# sous 0,62 ; en 1 heure, seules ALI et LBR restent sous 0,35.
_ASSEZ = 2 / 3


def _jours_des_bougies(df, symbol: str, par_jour: bool) -> np.ndarray:
    """La séance de chaque bougie, en jours."""
    import pandas as pd
    i = pd.DatetimeIndex(df.index)
    if not par_jour and i.tz is not None:
        fuseau, avance = cadran_du_jour(symbol)
        i = i.tz_convert(fuseau).tz_localize(None) + pd.Timedelta(minutes=avance)
    return (i.tz_localize(None) if i.tz is not None else i).normalize().values.astype("datetime64[D]")


def assez_echange(df, symbol: str, fin: date) -> bool:
    j, fin = _jours_des_bougies(df, symbol, False), np.datetime64(fin)
    avant, recents = j[j <= fin], j[j > j[-1] - 10]
    if not len(avant):
        return False
    par_jour = lambda l, a: len(l) / max(1, np.busday_count(l[0], a + 1))  # noqa: E731
    return par_jour(avant, fin) >= _ASSEZ * par_jour(recents, j[-1])


def raccorder(source, contrat, symbol: str, fin: date, par_jour: bool):
    """`XX=F` jusqu'à la dernière échéance, puis les bougies du contrat suivi, telles quelles.

    `attrs["raccord"]` : l'instant (ms, comme le `t` d'une bougie) de la première du contrat suivi.

    LE VOLUME D'UN JOUR est celui du plus échangé des deux. En fin de contrat, `XX=F` montre un mois
    que presque plus personne n'échange : 42 contrats d'argent le 24 décembre 2026, quand celui de mars en
    faisait 26 000. Le premier jour du suivant passait alors pour un volume énorme. Sur 26 séances, chacune
    contre les vingt d'avant : jusqu'à 738 fois l'ordinaire pour le platine, 42 pour le cuivre. Avec
    le plus échangé des deux : 2,6 et 3,1.
    `attrs["echange"]` : ce que la série disait sans cela d'un jour ordinaire. Ses bougies de ces jours-là
    restent presque plates : le tableau continue de les laisser de côté (tableau.trop_mince)."""
    import pandas as pd
    jc = _jours_des_bougies(contrat, symbol, par_jour)
    # Le lendemain d'une échéance, avant sa première bougie : la dernière affichée est quand même la sienne.
    fin = min(np.datetime64(fin), jc[-1] - 1)
    suite = contrat[jc > fin]
    debut = jc[jc > fin][0]
    avant = source[_jours_des_bougies(source, symbol, par_jour) < debut] if source is not None and len(source) else source
    if avant is None or not len(avant):
        return suite.copy()
    if avant.index.tz != suite.index.tz:
        if avant.index.tz is None or suite.index.tz is None:
            avant, suite = (x.tz_localize(None) if x.index.tz is not None else x for x in (avant, suite))
        else:
            suite = suite.tz_convert(avant.index.tz)
    out = pd.concat([avant, suite])
    out.attrs["raccord"] = (int(debut.astype("datetime64[ms]").astype("int64")) if par_jour
                            else int(pd.Timestamp(suite.index[0]).timestamp() * 1000))
    if par_jour:
        dit, n = out["Volume"].to_numpy(dtype=float), len(avant)
        sien = pd.Series(contrat["Volume"].to_numpy(dtype=float), index=jc)
        sien = sien[~sien.index.duplicated(keep="last")].reindex(_jours_des_bougies(avant, symbol, True)).to_numpy()
        out.attrs["echange"] = float(np.median(np.nan_to_num(dit[-21:-1])))
        out["Volume"] = np.concatenate([np.fmax(dit[:n], sien), dit[n:]])
    return out


def par_periode(df, symbol: str, interval: str):
    """Les bougies d'une semaine ou d'un mois, tirées de celles du jour.

    Celles de la source mêlent deux contrats : l'ouverture de l'un, la clôture de l'autre.
    La semaine d'un changement ne compte ici que les jours du dernier contrat."""
    import pandas as pd
    df = df[np.isfinite(df[["Open", "High", "Low", "Close"]].to_numpy(dtype=float)).all(axis=1)]
    j = _jours_des_bougies(df, symbol, True)
    jours = [d.item() for d in j]
    change = np.zeros(len(j), dtype=int)
    for r in {*releves(symbol, jours), *_rang_du_raccord(j, df.attrs.get("raccord"))}:
        change[r] = 1
    contrat = np.cumsum(change)
    debut = (j - ((j.astype("int64") + 3) % 7) if interval == "1wk" else j.astype("datetime64[M]").astype("datetime64[D]"))
    x = df.assign(_c=contrat, _d=debut)
    x = x[x["_c"] == x.groupby("_d")["_c"].transform("max")]
    out = x.groupby("_d").agg(Open=("Open", "first"), High=("High", "max"), Low=("Low", "min"), Close=("Close", "last"), Volume=("Volume", "sum"))
    out.index = pd.DatetimeIndex(out.index)
    out.index.name = None
    if (r := df.attrs.get("raccord")) is not None:
        # La semaine du raccord, si une autre la précède.
        k = int(np.searchsorted(out.index.values.astype("datetime64[ms]").astype("int64"), r, side="right")) - 1
        if k > 0:
            out.attrs["raccord"] = int(out.index[k].timestamp() * 1000)
    return out


def _rang_du_raccord(j: np.ndarray, raccord: int | None) -> list[int]:
    if raccord is None or not len(j):
        return []
    r = int(np.searchsorted(j.astype("datetime64[ms]").astype("int64"), raccord))
    return [r] if 0 < r < len(j) else []


async def bougies_suivies(suivis: dict[str, str], period: str, interval: str, lire) -> dict:
    """{« NG=F » : ses bougies, finissant au prix du contrat suivi}. `lire(symboles, période, découpage)` : la source.

    `XX=F` ne se demande que si la période remonte avant la dernière échéance. Ce qui
    manque est absent : finir sur l'autre contrat, ce serait afficher un autre prix."""
    if interval in ("1wk", "1mo"):
        jours = await bougies_suivies(suivis, period, "1d", lire)
        out = {}
        for s, df in jours.items():
            out[s] = par_periode(df, s, interval)
            out[s].attrs["suivi"] = suivis[s]
        return out
    t, par_jour, duree = datetime.now(timezone.utc), interval == "1d", _JOURS.get(period, 10 ** 5)
    fins = {s: derniere_echeance(s, jour_de_seance(s, t)) for s in suivis}
    avant = {s for s in suivis if fins[s] >= plus(t.date(), -min(duree, 40000))}
    seul = not par_jour and duree <= _JOURS["3mo"]
    lus = await lire([*suivis.values(), *([] if seul else avant)], period, interval)
    if seul:
        maigres = [s for s in avant if (df := lus.get(suivis[s])) is not None and len(df) and not assez_echange(df, s, fins[s])]
        if maigres:
            lus = {**lus, **await lire(maigres, period, interval)}
    out = {}
    for s, c in suivis.items():
        df = lus.get(c)
        if df is None or not len(df):
            continue
        if s in lus:
            try:
                df = raccorder(lus[s], df, s, fins[s], par_jour)
            except Exception as e:  # des bougies d'une autre forme : ce contrat manque, pas ses voisins
                logger.warning("contrats : %s non raccordé (%s)", s, type(e).__name__)
                continue
        elif s in avant and not seul:
            continue  # l'historique manque : une série tronquée se ferait passer pour entière
        df.attrs["suivi"] = c
        out[s] = df
    return out


# ── En direct ────────────────────────────────────────────────────────────────

# Le prix coté se reconnaît au millième. Une clôture de la veille, à trois
# millièmes : pour un même contrat, la source en donne parfois deux (dernier
# échange, compensation), et l'écart mesuré va jusqu'à 0,23 % (le cacao, le 24
# décembre). Un changement plus petit que cela ne se voit pas à l'écran.
_PAREIL, _MEME_VEILLE = .001, .003


def pareil(a, b, a_peu_pres: float = _PAREIL) -> bool:
    return bool(a and b) and b > 0 and abs(a / b - 1) <= a_peu_pres


def change(prix, veille, direct, variation) -> bool:
    """Ce prix vient-il d'un autre contrat que la clôture de la veille ?

    `prix`, `veille` : les deux dernières clôtures de la série. `direct`,
    `variation` : le prix du contrat coté et sa variation, tels que la source les
    dit. Une fois la séance finie, la série revient à l'ancien contrat jusqu'à son
    échéance : `prix` n'est alors plus `direct`, et tout est cohérent."""
    try:
        return (pareil(float(prix), float(direct))
                and not pareil(float(veille), float(direct) / (1 + float(variation) / 100), _MEME_VEILLE))
    except (TypeError, ValueError, ZeroDivisionError):
        return False


def premier_jour(symbol: str, jour: date) -> bool:
    """Cette séance est-elle la première après une échéance ?"""
    veille = _veille_ouvree(jour)
    return symbol in _REGLES and bool(releves(symbol, [veille, jour]))


_YAHOO = "https://query1.finance.yahoo.com/v8/finance/spark"
# symbole -> (séance, a changé de contrat, variation juste). Rempli par services/suivi_contrats.py,
# toutes les dix minutes : personne n'attend cette lecture.
_COTES: dict[str, tuple[date, bool, float]] = {}


def lire_cotes(d: dict, t: datetime) -> dict[str, tuple[date, bool, float]]:
    out = {}
    for s in _REGLES:
        # Un contrat suivi porte sa propre variation, toujours juste.
        x = d.get(suivi(s) or s)
        if not _cote(x):
            continue  # rien, ou une réponse illisible
        c = [v for v in x.get("close") or [] if v]
        jour = jour_de_seance(s, t)
        # Juste après l'ouverture, la source mêle encore la séance finie et la nouvelle.
        if (len(c) < 2 and not suivi(s)) or x.get("fulldayChangePercent") is None or jour != jour_de_seance(s, t - timedelta(minutes=45)):
            continue
        out[s] = (jour, not suivi(s) and change(c[-1], c[-2], x.get("fulldayPrice"), x["fulldayChangePercent"]),
                  round(float(x["fulldayChangePercent"]), 2))
    return out


async def _telecharger(symbols: list[str]) -> dict:
    """Vingt à la fois, la source en refuse davantage : un contrat et ses candidats voyagent ensemble, donc lus au même instant."""
    d = {}
    async with httpx.AsyncClient(timeout=8, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for k in range(0, len(symbols), 20):
            try:
                r = await client.get(_YAHOO, params={"symbols": ",".join(symbols[k:k + 20]), "range": "5d", "interval": "1d"})
                r.raise_for_status()
                d.update(r.json())
            except Exception as e:
                logger.info("contrats : un paquet n'est pas arrivé (%s)", type(e).__name__)
    return d


def cotes() -> dict[str, tuple[date, bool, float]]:
    """Où en est chaque contrat du catalogue, à la dernière lecture."""
    return _COTES


def du_jour(symbol: str, jour: date, lues: dict, raccord: int | None = None) -> tuple[bool, float | None]:
    """(la bougie de ce jour vient-elle d'un autre contrat que la veille, sa variation juste ou None)."""
    x = lues.get(symbol)
    if suivi(symbol):
        coupe = premier_jour(symbol, jour) or (raccord is not None and raccord == (jour - date(1970, 1, 1)).days * 86_400_000)
        return coupe, x[2] if coupe and x and x[0] == jour else None
    if x and x[0] == jour:
        return x[1], x[2] if x[1] else None
    return premier_jour(symbol, jour), None


def rangs(symbol: str, jours: list[date], lues: dict, raccord: int | None = None) -> list[int]:
    """Les bougies du jour qui ne se comparent pas à la précédente : /api/market/series, « contrats »."""
    l = releves(symbol, jours)
    if raccord is not None:
        l = sorted({*l, *_rang_du_raccord(np.array(jours, dtype="datetime64[D]"), raccord)})
    if len(jours) > 1 and symbol in _REGLES and len(jours) - 1 not in l and du_jour(symbol, jours[-1], lues, raccord)[0]:
        l.append(len(jours) - 1)
    return l
