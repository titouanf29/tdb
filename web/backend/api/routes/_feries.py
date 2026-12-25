"""Les jours fériés et les journées raccourcies, place par place.

LA MÊME CHOSE QUE L'ÉCRAN (frontend/src/lib/feries.ts) : un essai compare les
deux, séance par séance, de 2026 à 2028. Changer une règle ici, c'est la changer
là-bas.

DEUX SORTES DE PLACES. Celles dont les fêtes suivent des règles (Pâques, énième
lundi, report quand un férié tombe un week-end) se calculent, pour toujours.
Celles qui suivent la lune, ou une décision annuelle, ont une liste datée : au
delà de `CONNU_JUSQU_A`, on n'affirme rien, leurs jours redeviennent ordinaires.

VÉRIFIÉ le 24 décembre 2026, sur les bougies de 2022 à 2026 (jours sans
cotation, heure de la dernière bougie) et sur les calendriers officiels :
  Euronext   live.euronext.com/en/resources/trading-hours-holidays (2026, 2027)
  Francfort  cashmarket.deutsche-boerse.com/cash-en/trading/trading-calendar-and-trading-hours
  Londres    londonstockexchange.com/equities-trading/business-days (2026 à 2028)
  Madrid     bolsasymercados.es/ing/Media/Calendar (2026, 2027)
  Nordiques  nasdaq.com/european-market-activity/trading-hours (2026, 2027)
  Vienne     wienerborse.at/en/trading/trading-information/trading-calendar
  New York   ir.theice.com, « NYSE Group Announces 2026, 2027 and 2028 Holiday
             and Early Closings Calendar »
  Sucre, café, cacao, coton, jus d'orange   ice.com/futures-us/notices
  Or, énergie, céréales, bétail   cmegroup.com/trading-hours.html : la page donne
             les jours ; les heures viennent des bougies de 2025 et 2026
  Sydney     asx.com.au, « Trading calendar » (2026, 2027)
Zurich n'a pas pu être lu à la source : seules les bougies le confirment.

CE QUE LE CALCUL NE SAIT PAS : un deuil national, une panne, un typhon. L'écran
s'en aperçoit autrement, quand aucun prix du jour n'arrive.
"""
from __future__ import annotations

from datetime import date, timedelta
from functools import lru_cache
from typing import NamedTuple

Seances = tuple[tuple[int, int], ...]


class Jour(NamedTuple):
    """Un jour pas comme les autres. Sans séance : fermé."""
    nom: str
    seances: Seances


def h(heures: int, minutes: int = 0) -> int:
    return heures * 60 + minutes


def veille(heures: int, minutes: int = 0) -> int:
    return h(heures, minutes) - 24 * 60


# ── Les dates ─────────────────────────────────────────────────────────────

SAMEDI, DIMANCHE = 5, 6


def plus(d: date, jours: int) -> date:
    return d + timedelta(days=jours)


def paques(annee: int) -> date:
    """Le dimanche de Pâques (calendrier grégorien)."""
    a, b, c = annee % 19, annee // 100, annee % 100
    e = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    f = (32 + 2 * (b % 4) + 2 * (c // 4) - e - c % 4) % 7
    g = e + f - 7 * ((a + 11 * e + 22 * f) // 451) + 114
    return date(annee, g // 31, g % 31 + 1)


def nieme(annee: int, mois: int, jour: int, n: int) -> date:
    """Le énième lundi (0), jeudi (3)… d'un mois. n = 0 : le dernier."""
    if n == 0:
        d = date(annee + mois // 12, mois % 12 + 1, 1)
        return plus(d, -((d.weekday() - jour - 1) % 7 + 1))
    d = date(annee, mois, 1)
    return plus(d, (jour - d.weekday()) % 7 + 7 * (n - 1))


def au_lundi(d: date) -> date:
    """Un férié du week-end reporté au lundi."""
    return plus(d, {SAMEDI: 2, DIMANCHE: 1}.get(d.weekday(), 0))


def au_plus_pres(d: date) -> date:
    """Le report américain : le samedi au vendredi, le dimanche au lundi."""
    return plus(d, {SAMEDI: -1, DIMANCHE: 1}.get(d.weekday(), 0))


def avant_le_weekend(d: date) -> date:
    return plus(d, -max(0, d.weekday() - 4))


# ── Les fêtes américaines ─────────────────────────────────────────────────


def fetes_us(annee: int) -> dict[date, str]:
    """Les jours où New York ferme. Le jour de l'an d'un samedi ne se reporte pas."""
    an = date(annee, 1, 1)
    merci = nieme(annee, 11, 3, 4)
    f = {
        nieme(annee, 1, 0, 3): "Martin Luther King Day",
        nieme(annee, 2, 0, 3): "Presidents’ Day",
        plus(paques(annee), -2): "Vendredi saint",
        nieme(annee, 5, 0, 0): "Memorial Day",
        au_plus_pres(date(annee, 6, 19)): "Juneteenth",
        au_plus_pres(date(annee, 7, 4)): "fête nationale américaine",
        nieme(annee, 9, 0, 1): "Labor Day",
        merci: "Thanksgiving",
        au_plus_pres(date(annee, 12, 25)): "Noël",
    }
    if an.weekday() != SAMEDI:
        f[au_plus_pres(an)] = "jour de l’an"
    return f


def fetes_uk(annee: int) -> dict[date, str]:
    """Les jours où Londres ferme."""
    p, noel = paques(annee), date(annee, 12, 25)
    premier = au_lundi(noel)
    second = au_lundi(date(annee, 12, 26))
    if second == premier:
        second = plus(premier, 1)
    if noel.weekday() == DIMANCHE:  # le lendemain est un lundi férié, Noël passe au mardi
        premier, second = plus(noel, 2), plus(noel, 1)
    return {
        au_lundi(date(annee, 1, 1)): "jour de l’an",
        plus(p, -2): "Vendredi saint",
        plus(p, 1): "lundi de Pâques",
        nieme(annee, 5, 0, 1): "férié de mai",
        nieme(annee, 5, 0, 0): "férié de printemps",
        nieme(annee, 8, 0, 0): "férié d’été",
        premier: "Noël",
        second: "lendemain de Noël",
    }


# ── Les places à règles ───────────────────────────────────────────────────

CONTINENT = ("PARIS", "EUROPE", "AMSTERDAM", "BRUXELLES", "LISBONNE", "MILAN", "MADRID", "FRANCFORT", "VIENNE",
             "ZURICH", "STOCKHOLM", "COPENHAGUE", "OSLO", "HELSINKI")
NORD = ("STOCKHOLM", "COPENHAGUE", "OSLO", "HELSINKI")
# L'heure de fermeture des 24 et 31 décembre, là où ce sont des demi-journées.
MATINS = {"PARIS": h(14), "EUROPE": h(14), "AMSTERDAM": h(14), "BRUXELLES": h(14), "MADRID": h(14),
          "LISBONNE": h(13), "MILAN": h(14)}
OUVRE = {"LISBONNE": h(8), "HELSINKI": h(10)}


def _europe(place: str, a: int) -> dict[date, Jour]:
    f: dict[date, Jour] = {}
    p = paques(a)

    def ferme(d: date, nom: str) -> None:
        f[d] = Jour(nom, ())

    def court(d: date, nom: str, fin: int) -> None:
        if d not in f:
            f[d] = Jour(nom, ((OUVRE.get(place, h(9)), fin),))

    ferme(date(a, 1, 1), "jour de l’an")
    ferme(plus(p, -2), "Vendredi saint")
    ferme(plus(p, 1), "lundi de Pâques")
    ferme(date(a, 12, 25), "Noël")
    ferme(date(a, 12, 26), "lendemain de Noël")
    if place != "COPENHAGUE":
        ferme(date(a, 5, 1), "fête du Travail")
    if place in NORD or place == "ZURICH":
        ferme(plus(p, 39), "Ascension")
    if place in ("ZURICH", "COPENHAGUE", "OSLO"):
        ferme(plus(p, 50), "lundi de Pentecôte")
    if place in ("COPENHAGUE", "OSLO"):
        ferme(plus(p, -3), "Jeudi saint")
    # Milan passe aux demi-journées de Paris en 2027.
    if place in MATINS and not (place == "MILAN" and a < 2027):
        court(date(a, 12, 24), "veille de Noël", MATINS[place])
        court(date(a, 12, 31), "Saint-Sylvestre", MATINS[place])
    else:
        ferme(date(a, 12, 24), "veille de Noël")
        ferme(date(a, 12, 31), "Saint-Sylvestre")
    if place == "MILAN":
        ferme(date(a, 8, 15), "Assomption")
    if place == "ZURICH":
        ferme(date(a, 1, 2), "Saint-Berchtold")
        ferme(date(a, 8, 1), "fête nationale suisse")
    if place == "VIENNE":
        ferme(date(a, 10, 26), "fête nationale autrichienne")
    if place in ("FRANCFORT", "VIENNE"):
        court(avant_le_weekend(date(a, 12, 30)), "dernière séance de l’année", h(14))
    if place == "COPENHAGUE":
        ferme(plus(p, 40), "lendemain de l’Ascension")
        ferme(date(a, 6, 5), "fête nationale danoise")
    if place == "OSLO":
        ferme(date(a, 5, 17), "fête nationale norvégienne")
        court(plus(p, -4), "veille du Jeudi saint", h(13))
    if place in ("STOCKHOLM", "HELSINKI"):
        ferme(date(a, 1, 6), "Épiphanie")
        # La veille de la Saint-Jean : le vendredi entre le 19 et le 25 juin.
        ferme(plus(date(a, 6, 19), (4 - date(a, 6, 19).weekday()) % 7), "veille de la Saint-Jean")
    if place == "HELSINKI":
        ferme(date(a, 12, 6), "fête nationale finlandaise")
    if place == "STOCKHOLM":
        ferme(date(a, 6, 6), "fête nationale suédoise")
        court(date(a, 1, 5), "veille de l’Épiphanie", h(13))
        court(plus(p, -3), "Jeudi saint", h(13))
        court(date(a, 4, 30), "veille du 1er mai", h(13))
        court(plus(p, 38), "veille de l’Ascension", h(13))
        court(plus(date(a, 10, 30), (4 - date(a, 10, 30).weekday()) % 7), "veille de la Toussaint", h(13))
    return f


def _londres(place: str, a: int) -> dict[date, Jour]:
    f = {d: Jour(nom, ()) for d, nom in fetes_uk(a).items()}
    if place == "DUBLIN":
        # Dublin garde le 1er mai et le premier lundi de mai, pas les deux autres lundis.
        f = {d: j for d, j in f.items() if j.nom not in ("férié de printemps", "férié d’été")}
        f[date(a, 5, 1)] = Jour("fête du Travail", ())
    # La demi-journée d'un samedi ou d'un dimanche passe au vendredi : à Londres seulement.
    for d, nom in ((date(a, 12, 24), "veille de Noël"), (date(a, 12, 31), "Saint-Sylvestre")):
        f.setdefault(d if place == "DUBLIN" else avant_le_weekend(d), Jour(nom, ((h(8), h(12, 30)),)))
    return f


def _sydney(a: int) -> dict[date, Jour]:
    p = paques(a)
    uk = {nom: d for d, nom in fetes_uk(a).items()}
    f = {
        au_lundi(date(a, 1, 1)): "jour de l’an",
        au_lundi(date(a, 1, 26)): "fête nationale australienne",
        plus(p, -2): "Vendredi saint",
        plus(p, 1): "lundi de Pâques",
        date(a, 4, 25): "Anzac Day",
        nieme(a, 6, 0, 2): "anniversaire du roi",
        uk["Noël"]: "Noël",
        uk["lendemain de Noël"]: "lendemain de Noël",
    }
    jours = {d: Jour(nom, ()) for d, nom in f.items()}
    for d, nom in ((date(a, 12, 24), "veille de Noël"), (date(a, 12, 31), "Saint-Sylvestre")):
        jours.setdefault(avant_le_weekend(d), Jour(nom, ((h(10), h(14, 10)),)))
    return jours


def _amerique(place: str, a: int) -> dict[date, Jour]:
    us = fetes_us(a)
    dates = {nom: d for d, nom in us.items()}
    merci, noel = dates["Thanksgiving"], dates["Noël"]
    lendemain, reveillon = plus(merci, 1), date(a, 12, 24)
    f: dict[date, Jour] = {d: Jour(nom, ()) for d, nom in us.items()}

    def court(d: date, nom: str, *seances: tuple[int, int]) -> None:
        if d.weekday() < 5 and d not in f:
            f[d] = Jour(nom, seances)

    def apres_fete(*seances: tuple[int, int]) -> None:
        court(plus(noel, 1), "lendemain de Noël", *seances)
        if "jour de l’an" in dates:
            court(plus(dates["jour de l’an"], 1), "lendemain du jour de l’an", *seances)

    if place == "NEWYORK":
        matin = (h(9, 30), h(13))
        court(lendemain, "lendemain de Thanksgiving", matin)
        court(reveillon, "veille de Noël", matin)
        if 1 <= date(a, 7, 4).weekday() <= 4:
            court(date(a, 7, 3), "veille de la fête nationale", matin)
    elif place == "METAUX_ENERGIE":
        # New York ferme, l'or s'arrête seulement plus tôt. Un vendredi, plus tôt encore.
        for d, nom in us.items():
            if nom not in ("jour de l’an", "Vendredi saint", "Noël"):
                f[d] = Jour(nom, ((veille(18), h(13) if d.weekday() == 4 else h(14, 30)),))
        court(lendemain, "lendemain de Thanksgiving", (veille(18), h(14, 45)))
        court(reveillon, "veille de Noël", (veille(18), h(13, 45)))
    elif place == "CEREALES":
        # Pas de séance de nuit au soir de Thanksgiving, de Noël et du jour de l'an.
        court(lendemain, "lendemain de Thanksgiving", (h(9, 30), h(13, 5)))
        court(reveillon, "veille de Noël", (veille(20), h(8, 45)), (h(9, 30), h(13, 5)))
        apres_fete((h(9, 30), h(14, 20)))
    elif place == "BETAIL":
        court(lendemain, "lendemain de Thanksgiving", (h(9, 30), h(13, 5)))
        court(reveillon, "veille de Noël", (h(9, 30), h(13, 5)))
    elif place == "COTON":
        court(lendemain, "lendemain de Thanksgiving", (h(8), h(13, 30)))
        court(reveillon, "veille de Noël", (veille(21), h(13, 5)))
        court(plus(noel, 1), "lendemain de Noël", (h(7, 30), h(14, 20)))
    elif place == "JUS_ORANGE":
        court(lendemain, "lendemain de Thanksgiving", (h(8), h(13, 30)))
        court(reveillon, "veille de Noël", (h(8), h(13, 5)))
    else:  # CAFE, CACAO, SUCRE : ils ouvrent avec Londres, donc plus tard quand Londres ferme
        fin = h(13) if place == "SUCRE" else h(13, 30)
        if place != "SUCRE":
            court(reveillon, "veille de Noël", (h(4, 15) if place == "CAFE" else h(4, 45), h(13, 5)))
        for d, nom in fetes_uk(a).items():
            court(d, f"{nom} à Londres", (h(7, 30), fin))
    return f


# ── Les places à liste ────────────────────────────────────────────────────
#
# « AAAAMMJJ nom ». Les jours de week-end n'y sont pas. Sources :
#   Tokyo      jpx.co.jp/english/corporate/about-jpx/calendar (2026, 2027)
#   Hong Kong  hkex.com.hk, circulaire CT/077/26 du 1er juin 2026 (2027)
#   Shanghai   sse.com.cn, avis 上证函〔2026〕4229号 du 23 décembre 2026 (2027)
#   Bombay     nsearchives.nseindia.com, circulaire NSE/CMTR/78111 (2027)
#   Taipei     twse.com.tw/en, « Holiday Schedule » (2027)
#   Singapour  egazette.gov.sg, avis 3467 du 18 juin 2026 : les fériés du pays (2027)
#   Séoul      global.krx.co.kr : les fériés de 2027 ne sont pas encore publiés ;
#              l'ouverture du 4 janvier 2027 à 10 h est annoncée
# 2026 vient des bougies : les jours où la place n'a pas coté.

CONNU_JUSQU_A: dict[str, date] = {
    "TOKYO": date(2027, 12, 31), "HONGKONG": date(2027, 12, 31), "SHANGHAI": date(2027, 12, 31),
    "MUMBAI": date(2027, 12, 31), "TAIPEI": date(2027, 12, 31), "SINGAPOUR": date(2027, 12, 31),
    "SEOUL": date(2027, 1, 4),
}

FERMES: dict[str, str] = {
    "TOKYO": "20260101 jour de l’an, 20260102 Nouvel An, 20260112 fête de la majorité, 20260211 fondation du pays, 20260223 anniversaire de l’empereur, 20260320 équinoxe de printemps, 20260429 jour de Showa, 20260504 jour de la nature, 20260505 jour des enfants, 20260506 fête de la Constitution, 20260720 jour de la mer, 20260811 jour de la montagne, 20260921 respect des aînés, 20260922 jour férié, 20260923 équinoxe d’automne, 20261012 fête du sport, 20261103 jour de la culture, 20261123 fête du travail, 20261231 Saint-Sylvestre, 20270101 jour de l’an, 20270111 fête de la majorité, 20270211 fondation du pays, 20270223 anniversaire de l’empereur, 20270322 équinoxe de printemps, 20270429 jour de Showa, 20270503 fête de la Constitution, 20270504 jour de la nature, 20270505 jour des enfants, 20270719 jour de la mer, 20270811 jour de la montagne, 20270920 respect des aînés, 20270923 équinoxe d’automne, 20271011 fête du sport, 20271103 jour de la culture, 20271123 fête du travail, 20271231 Saint-Sylvestre",
    "HONGKONG": "20260101 jour de l’an, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260403 Vendredi saint, 20260406 fête des morts, 20260407 lundi de Pâques, 20260501 fête du Travail, 20260525 anniversaire de Bouddha, 20260619 fête des bateaux-dragons, 20260701 fête de Hong Kong, 20261001 fête nationale chinoise, 20261019 double neuf, 20261225 Noël, 20270101 jour de l’an, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270326 Vendredi saint, 20270329 lundi de Pâques, 20270405 fête des morts, 20270513 anniversaire de Bouddha, 20270609 fête des bateaux-dragons, 20270701 fête de Hong Kong, 20270916 lendemain de la mi-automne, 20271001 fête nationale chinoise, 20271008 double neuf, 20271227 Noël",
    "SHANGHAI": "20260101 jour de l’an, 20260102 jour de l’an, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260220 Nouvel An lunaire, 20260223 Nouvel An lunaire, 20260406 fête des morts, 20260501 fête du Travail, 20260504 fête du Travail, 20260505 fête du Travail, 20260619 fête des bateaux-dragons, 20260925 fête de la mi-automne, 20261001 fête nationale chinoise, 20261002 fête nationale chinoise, 20261005 fête nationale chinoise, 20261006 fête nationale chinoise, 20261007 fête nationale chinoise, 20270101 jour de l’an, 20270205 Nouvel An lunaire, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270210 Nouvel An lunaire, 20270211 Nouvel An lunaire, 20270212 Nouvel An lunaire, 20270405 fête des morts, 20270503 fête du Travail, 20270504 fête du Travail, 20270505 fête du Travail, 20270609 fête des bateaux-dragons, 20270915 fête de la mi-automne, 20271001 fête nationale chinoise, 20271004 fête nationale chinoise, 20271005 fête nationale chinoise, 20271006 fête nationale chinoise, 20271007 fête nationale chinoise",
    "SEOUL": "20260101 jour de l’an, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260302 mouvement du 1er mars, 20260501 fête du Travail, 20260505 jour des enfants, 20260525 anniversaire de Bouddha, 20260603 élections, 20260717 fête de la Constitution, 20260817 fête de la Libération, 20260924 fête des moissons, 20260925 fête des moissons, 20261005 fondation du pays, 20261009 fête du hangeul, 20261225 Noël, 20261231 Saint-Sylvestre, 20270101 jour de l’an",
    "MUMBAI": "20260115 élections, 20260126 jour de la République, 20260303 Holi, 20260326 Ram Navami, 20260331 Mahavir Jayanti, 20260403 Vendredi saint, 20260414 fête d’Ambedkar, 20260501 fête du Maharashtra, 20260528 Aïd al-Adha, 20260626 Achoura, 20260914 Ganesh Chaturthi, 20261002 anniversaire de Gandhi, 20261020 Dussehra, 20261110 Diwali, 20261124 anniversaire de Guru Nanak, 20261225 Noël, 20270126 jour de la République, 20270310 Aïd al-Fitr, 20270322 Holi, 20270326 Vendredi saint, 20270414 fête d’Ambedkar, 20270415 Ram Navami, 20270419 Mahavir Jayanti, 20270517 Aïd al-Adha, 20270616 Achoura, 20271029 Diwali",
    "TAIPEI": "20260101 jour de l’an, 20260212 Nouvel An lunaire, 20260213 Nouvel An lunaire, 20260216 Nouvel An lunaire, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260219 Nouvel An lunaire, 20260220 Nouvel An lunaire, 20260227 journée de la paix, 20260403 jour des enfants, 20260406 fête des morts, 20260501 fête du Travail, 20260619 fête des bateaux-dragons, 20260710 typhon, 20260925 fête de la mi-automne, 20260928 anniversaire de Confucius, 20261009 fête nationale, 20261026 fête de Taïwan, 20261225 jour de la Constitution, 20270101 jour de l’an, 20270202 Nouvel An lunaire, 20270203 Nouvel An lunaire, 20270204 Nouvel An lunaire, 20270205 Nouvel An lunaire, 20270208 Nouvel An lunaire, 20270209 Nouvel An lunaire, 20270210 Nouvel An lunaire, 20270301 journée de la paix, 20270405 fête des morts, 20270406 jour des enfants, 20270430 fête du Travail, 20270609 fête des bateaux-dragons, 20270915 fête de la mi-automne, 20270928 anniversaire de Confucius, 20271011 fête nationale, 20271025 fête de Taïwan, 20271224 jour de la Constitution, 20271231 jour de l’an",
    "SINGAPOUR": "20260101 jour de l’an, 20260217 Nouvel An lunaire, 20260218 Nouvel An lunaire, 20260403 Vendredi saint, 20260501 fête du Travail, 20260527 Aïd al-Adha, 20260601 Vesak, 20260810 fête nationale, 20261109 Deepavali, 20261225 Noël, 20270101 jour de l’an, 20270208 Nouvel An lunaire, 20270310 Aïd al-Fitr, 20270326 Vendredi saint, 20270517 Aïd al-Adha, 20270520 Vesak, 20270809 fête nationale, 20271028 Deepavali",
}

# Les journées aux heures changées : les mêmes séances pour chaque date d'une ligne.
RACCOURCIS: dict[str, tuple[tuple[Seances, str], ...]] = {
    "HONGKONG": ((((h(9, 30), h(12)),), "20260216 veille du Nouvel An lunaire, 20261224 veille de Noël, 20261231 Saint-Sylvestre, 20270205 veille du Nouvel An lunaire, 20271224 veille de Noël, 20271231 Saint-Sylvestre"),),
    "SINGAPOUR": ((((h(9), h(12)),), "20260216 veille du Nouvel An lunaire, 20261224 veille de Noël, 20261231 Saint-Sylvestre, 20270205 veille du Nouvel An lunaire, 20271224 veille de Noël, 20271231 Saint-Sylvestre"),),
    "SEOUL": (
        (((h(10), h(15, 30)),), "20260102 première séance de l’année, 20270104 première séance de l’année"),
        (((h(10), h(16, 30)),), "20261119 jour du baccalauréat"),
    ),
}


def _liste(texte: str) -> dict[date, str]:
    return {date(int(x[:4]), int(x[4:6]), int(x[6:8])): x[9:] for x in texte.split(", ")}


def _asie(place: str, a: int) -> dict[date, Jour]:
    f = {d: Jour(nom, ()) for d, nom in _liste(FERMES[place]).items()}
    for seances, texte in RACCOURCIS.get(place, ()):
        f.update({d: Jour(nom, seances) for d, nom in _liste(texte).items()})
    return {d: j for d, j in f.items() if d.year == a}


# ── Ce que lit la table des séances ───────────────────────────────────────


@lru_cache(maxsize=400)
def jours_speciaux(place: str, annee: int) -> dict[date, Jour]:
    if place in CONTINENT:
        return _europe(place, annee)
    if place in ("LONDRES", "DUBLIN"):
        return _londres(place, annee)
    if place == "SYDNEY":
        return _sydney(annee)
    if place in FERMES:
        return _asie(place, annee)
    if place == "DEVISES":
        return {date(annee, 1, 1): Jour("jour de l’an", ()), date(annee, 12, 25): Jour("Noël", ())}
    return _amerique(place, annee)


def jour_special(place: str, d: date) -> Jour | None:
    """Ce qu'a ce jour de particulier dans cette place. None : un jour ordinaire, ou un week-end."""
    return jours_speciaux(place, d.year).get(d) if d.weekday() < 5 else None


def calendrier_connu(place: str, d: date) -> bool:
    """Les fêtes de cette place sont-elles connues à cette date ? Faux : ne rien affirmer."""
    return d <= CONNU_JUSQU_A.get(place, date.max)
