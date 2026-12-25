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
"""
from __future__ import annotations

import asyncio
import logging
import time
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache

import httpx

from ._feries import jour_special, nieme, plus
from ._seances import jour_de_seance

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
_GARDE = 600.0
# symbole -> (séance, a changé de contrat, variation juste)
_COTES: dict[str, tuple[date, bool, float]] = {}
_lu = -1e12
_verrou: asyncio.Lock | None = None


def lire_cotes(d: dict, t: datetime) -> dict[str, tuple[date, bool, float]]:
    out = {}
    for s, x in d.items():
        c = [v for v in (x or {}).get("close") or [] if v]
        jour = jour_de_seance(s, t)
        # Juste après l'ouverture, la source mêle encore la séance finie et la nouvelle.
        if len(c) < 2 or x.get("fulldayChangePercent") is None or jour != jour_de_seance(s, t - timedelta(minutes=45)):
            continue
        out[s] = (jour, change(c[-1], c[-2], x.get("fulldayPrice"), x["fulldayChangePercent"]),
                  round(float(x["fulldayChangePercent"]), 2))
    return out


async def _telecharger(symbols: list[str]) -> dict:
    d = {}
    async with httpx.AsyncClient(timeout=8, headers={"User-Agent": "Mozilla/5.0"}) as client:
        for k in range(0, len(symbols), 20):  # la source en refuse davantage à la fois
            r = await client.get(_YAHOO, params={"symbols": ",".join(symbols[k:k + 20]), "range": "5d", "interval": "1d"})
            r.raise_for_status()
            d.update(r.json())
    return d


async def cotes() -> dict[str, tuple[date, bool, float]]:
    """Où en est chaque contrat du catalogue. Deux requêtes toutes les dix minutes au plus ; ne lève jamais."""
    global _COTES, _lu, _verrou
    if time.monotonic() - _lu < _GARDE:
        return _COTES
    _verrou = _verrou or asyncio.Lock()
    async with _verrou:
        if time.monotonic() - _lu < _GARDE:
            return _COTES
        neuves = {}
        try:
            neuves = lire_cotes(await _telecharger(list(_REGLES)), datetime.now(timezone.utc))
        except Exception as e:
            logger.info("contrats : échéances en direct indisponibles (%s)", type(e).__name__)
        # Une panne vide la réponse : une ancienne ferait passer hier pour aujourd'hui.
        _COTES, _lu = neuves, time.monotonic()
    return _COTES


def du_jour(symbol: str, jour: date, lues: dict) -> tuple[bool, float | None]:
    """(la bougie de ce jour vient-elle d'un nouveau contrat, sa variation juste ou None)."""
    x = lues.get(symbol)
    if x and x[0] == jour:
        return x[1], x[2] if x[1] else None
    return premier_jour(symbol, jour), None


def rangs(symbol: str, jours: list[date], lues: dict) -> list[int]:
    """Les bougies du jour qui ne se comparent pas à la précédente : /api/market/series, « contrats »."""
    l = releves(symbol, jours)
    if len(jours) > 1 and symbol in _REGLES and len(jours) - 1 not in l and du_jour(symbol, jours[-1], lues)[0]:
        l.append(len(jours) - 1)
    return l
