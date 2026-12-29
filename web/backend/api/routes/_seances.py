"""Les séances : quel marché cote en ce moment, actif par actif.

Le scanner lisait les cours en direct de tout l'univers avant d'analyser
quoi que ce soit : une dizaine de secondes pendant lesquelles l'écran
affichait « 0 / 423 », un vendredi soir où aucune action américaine ne
cote. Quand la séance d'un actif est fermée, sa dernière clôture EST son
cours : la lecture en direct ne change rien, elle coûte seulement l'attente.

UNE SEULE TABLE D'HEURES. Le serveur en avait trois, recopiées l'une sur
l'autre : ici, pour « quand revenir » (_revoir.py) et pour l'assistant
(services/market_hours.py). Toutes fermaient l'or et les devises une heure
trop tôt le vendredi, et aucune ne connaissait la pause du soir. L'écran a la
même dans lib/seances.ts ; un essai compare les deux, ligne à ligne.

CHAQUE HEURE EST CELLE DE LA PLACE, jamais celle de Paris. L'or s'arrête à
17 h à New York : 23 h à Paris presque toute l'année, 22 h les quelques
semaines où les deux villes n'ont pas encore changé d'heure ensemble.

Vérifié sur les bougies de dix mois de cours, de février à décembre 2026.

LES JOURS FÉRIÉS ET LES DEMI-JOURNÉES sont dans _feries.py : une séance de ces
jours-là n'est jamais lue ici directement, toujours par `_jours_de_bourse`.

SIMPLIFICATION ASSUMÉE. Le sucre, le café et le cacao ouvrent
à l'heure de Londres et ferment à celle de New York : les quelques semaines où
les deux villes n'ont pas changé d'heure ensemble, ils ouvrent une heure plus
tard que ce que dit la table (avis d'ICE Futures U.S. du 25 septembre 2026).
"""
from __future__ import annotations

from dataclasses import dataclass, replace
from datetime import date, datetime, timedelta, timezone
from functools import lru_cache
from zoneinfo import ZoneInfo

from ._feries import Jour, calendrier_connu, h, jour_special, veille
from ._fr import JOURS, jour_fr
from ._universe import classify

# `h(9, 30)` : une heure du jour de Bourse, en minutes depuis minuit. `veille(18)` :
# la même, la veille au soir (la séance de lundi de l'or s'ouvre dimanche à 18 h).


@dataclass(frozen=True)
class Horaire:
    """Les heures d'une place, dans son fuseau, pour chaque jour de Bourse du lundi au vendredi."""

    fuseau: str
    seances: tuple[tuple[int, int], ...]
    # Le retard des cours, en minutes : celui que Yahoo annonce pour la place,
    # donc un maximum (l'or annoncé à 30 est souvent servi avec 10). Source :
    # help.yahoo.com/kb/finance-app-for-ios/exchanges-data-delays-sln2310.html
    retard: int = 0
    # Son nom dans la table : c'est lui qui dit quels jours sont fériés.
    place: str = ""


_JOURNEE = ((h(9), h(17, 30)),)

HORAIRES: dict[str, Horaire] = {
    "NEWYORK": Horaire("America/New_York", ((h(9, 30), h(16)),), 0),
    "PARIS": Horaire("Europe/Paris", _JOURNEE, 15),
    "FRANCFORT": Horaire("Europe/Berlin", _JOURNEE, 15),
    "AMSTERDAM": Horaire("Europe/Amsterdam", _JOURNEE, 15),
    "BRUXELLES": Horaire("Europe/Brussels", _JOURNEE, 15),
    "MILAN": Horaire("Europe/Rome", _JOURNEE, 20),
    "MADRID": Horaire("Europe/Madrid", _JOURNEE, 15),
    "ZURICH": Horaire("Europe/Zurich", _JOURNEE, 30),
    "VIENNE": Horaire("Europe/Vienna", _JOURNEE, 15),
    "STOCKHOLM": Horaire("Europe/Stockholm", _JOURNEE, 0),
    "COPENHAGUE": Horaire("Europe/Copenhagen", ((h(9), h(17)),), 0),
    "OSLO": Horaire("Europe/Oslo", ((h(9), h(16, 20)),), 15),
    "HELSINKI": Horaire("Europe/Helsinki", ((h(10), h(18, 30)),), 0),
    "LISBONNE": Horaire("Europe/Lisbon", ((h(8), h(16, 30)),), 15),
    "LONDRES": Horaire("Europe/London", ((h(8), h(16, 30)),), 20),
    "DUBLIN": Horaire("Europe/Dublin", ((h(8), h(16, 30)),), 15),
    # Un indice pan-européen suit la séance de Paris et de Francfort.
    "EUROPE": Horaire("Europe/Paris", _JOURNEE, 15),
    # Tokyo, Hong Kong, Shanghai et Singapour s'arrêtent pour déjeuner.
    "TOKYO": Horaire("Asia/Tokyo", ((h(9), h(11, 30)), (h(12, 30), h(15, 30))), 20),
    "HONGKONG": Horaire("Asia/Hong_Kong", ((h(9, 30), h(12)), (h(13), h(16))), 15),
    "SEOUL": Horaire("Asia/Seoul", ((h(9), h(15, 30)),), 20),
    "SHANGHAI": Horaire("Asia/Shanghai", ((h(9, 30), h(11, 30)), (h(13), h(15))), 30),
    "MUMBAI": Horaire("Asia/Kolkata", ((h(9, 15), h(15, 30)),), 15),
    "TAIPEI": Horaire("Asia/Taipei", ((h(9), h(13, 30)),), 20),
    "SINGAPOUR": Horaire("Asia/Singapore", ((h(9), h(12)), (h(13), h(17))), 20),
    "SYDNEY": Horaire("Australia/Sydney", ((h(10), h(16)),), 20),
    # Les devises s'échangent sans pause, du dimanche au vendredi.
    "DEVISES": Horaire("America/New_York", ((veille(17), h(17)),), 0),
    # Or, argent, cuivre, pétrole, gaz : une heure de pause chaque soir.
    "METAUX_ENERGIE": Horaire("America/New_York", ((veille(18), h(17)),), 30),
    "CEREALES": Horaire("America/New_York", ((veille(20), h(8, 45)), (h(9, 30), h(14, 20))), 10),
    "BETAIL": Horaire("America/New_York", ((h(9, 30), h(14, 5)),), 10),
    "CAFE": Horaire("America/New_York", ((h(4, 15), h(13, 30)),), 30),
    "CACAO": Horaire("America/New_York", ((h(4, 45), h(13, 30)),), 30),
    "SUCRE": Horaire("America/New_York", ((h(3, 30), h(13)),), 30),
    "COTON": Horaire("America/New_York", ((veille(21), h(14, 20)),), 30),
    "JUS_ORANGE": Horaire("America/New_York", ((h(8), h(14)),), 30),
}
HORAIRES = {place: replace(x, place=place) for place, x in HORAIRES.items()}

# Les contrats à terme qui ne suivent pas les heures de l'or et du pétrole.
CONTRATS: dict[str, str] = {
    "ZC=F": "CEREALES", "ZW=F": "CEREALES", "ZS=F": "CEREALES",
    "LE=F": "BETAIL", "GF=F": "BETAIL", "HE=F": "BETAIL",
    "KC=F": "CAFE", "CC=F": "CACAO", "SB=F": "SUCRE", "CT=F": "COTON", "OJ=F": "JUS_ORANGE",
}

# Les places que la recherche accepte et que le scanner ne propose pas.
SUFFIXES: dict[str, str] = {
    ".VI": "VIENNE", ".ST": "STOCKHOLM", ".CO": "COPENHAGUE", ".OL": "OSLO", ".HE": "HELSINKI",
    ".TW": "TAIPEI", ".SI": "SINGAPOUR", ".AX": "SYDNEY",
}

# Des indices servis avec plus de retard que les actions de leur place.
RETARDS_A_PART: dict[str, int] = {"^VIX": 15, "^RUT": 15, "^NYA": 15, "^N225": 30}


def horaire_de(symbol: str) -> Horaire | None:
    """Les heures d'un actif. None : il cote toujours (crypto)."""
    s = (symbol or "").upper()
    if s.endswith("=X"):
        return HORAIRES["DEVISES"]
    if s.endswith("=F"):
        return HORAIRES[CONTRATS.get(s, "METAUX_ENERGIE")]
    if s.endswith("-EUR"):
        return None
    classe, place = classify(s)
    if classe == "CRYPTO":
        return None
    if not s.startswith("^"):
        place = SUFFIXES.get(s[s.rfind("."):], place) if "." in s else place
    return HORAIRES.get(place, HORAIRES["NEWYORK"])


def retard_annonce(symbol: str) -> int:
    """Le retard des cours de cet actif, en minutes, au plus."""
    s = (symbol or "").upper()
    if s in RETARDS_A_PART:
        return RETARDS_A_PART[s]
    horaire = horaire_de(s)
    return horaire.retard if horaire else 0


def cadran_du_jour(symbol: str) -> tuple[str, int]:
    """Comment Yahoo date la bougie du jour : un fuseau, et des minutes d'avance.

    Mesuré sur ses cours du 18 au 24 décembre 2026, en refaisant chaque bougie
    du jour avec celles de cinq minutes. L'or qui s'échange dimanche à 18 h à New
    York compte dans la bougie de lundi : même plus haut, même plus bas, au
    dixième près ; coupée à minuit, elle ne retrouve ni l'un ni l'autre. Les
    devises changent de jour à minuit à Londres, la crypto à minuit UTC."""
    s = (symbol or "").upper()
    horaire = horaire_de(s)
    if horaire is None:
        return "UTC", 0
    if s.endswith("=X"):
        return "Europe/London", 0
    return horaire.fuseau, max(0, -horaire.seances[0][0])


def jour_de_seance(symbol: str, t: datetime) -> date:
    """La date de la dernière séance commencée à cet instant : celle de la bougie en cours.

    Le samedi, ou le matin avant l'ouverture, c'est encore la séance d'avant."""
    fuseau, avance = cadran_du_jour(symbol)
    horaire = horaire_de(symbol)
    la = t.astimezone(ZoneInfo(fuseau)).replace(tzinfo=None) + timedelta(minutes=avance)
    if horaire is None:
        return la.date()
    if not symbol.upper().endswith("=X") and la.hour * 60 + la.minute < horaire.seances[0][0] + avance:
        la -= timedelta(days=1)
    # Un jour férié n'a pas de bougie : celle de la veille reste la dernière.
    while la.weekday() > 4 or ((j := jour_special(horaire.place, la.date())) and not j.seances):
        la -= timedelta(days=1)
    return la.date()


def jour_du_cours(symbol: str, cours: dict | None, t: datetime) -> date:
    """La séance à laquelle appartient un prix que l'on vient de lire.

    La source dit à quel instant il a été coté (`cote_le`, _prices.py). Sans cela, on retire
    le retard annoncé de sa place : à 9 h 05, le prix d'une action de Paris est encore celui
    de la veille, et sa variation aussi."""
    cote = (cours or {}).get("cote_le")
    return jour_de_seance(symbol, datetime.fromisoformat(cote) if cote else t - timedelta(minutes=retard_annonce(symbol)))


def jour_dit(j: date, aujourdhui: date) -> str:
    """« aujourd'hui », « hier », « jeudi », ou « mardi 16 février » au-delà d'une semaine."""
    ecart = (aujourdhui - j).days
    return "aujourd'hui" if ecart <= 0 else "hier" if ecart == 1 else JOURS[j.weekday()] if ecart < 7 else jour_fr(j)


@lru_cache(maxsize=4000)
def _seances_du(horaire: Horaire, jour: date) -> tuple[tuple[datetime, datetime], ...]:
    """Les séances d'un jour de Bourse, en instants. Aucune : un jour férié."""
    special = jour_special(horaire.place, jour)
    minuit = datetime(jour.year, jour.month, jour.day, tzinfo=ZoneInfo(horaire.fuseau))
    return tuple((minuit + timedelta(minutes=o), minuit + timedelta(minutes=f))
                 for o, f in (special.seances if special else horaire.seances))


def _jours_de_bourse(horaire: Horaire, t: datetime, avant: int, apres: int):
    """Les séances autour d'un instant : (ouverture, fermeture), dans l'ordre. Un férié n'y est pas."""
    ici = t.astimezone(ZoneInfo(horaire.fuseau)).date()
    for ecart in range(-avant, apres + 1):
        jour = ici + timedelta(days=ecart)
        if jour.weekday() < 5 and (seances := _seances_du(horaire, jour)):
            yield list(seances)


def places_ouvertes(jour: date, places: tuple[str, ...] = ("PARIS", "NEWYORK")) -> list[str]:
    """Lesquelles de ces places cotent ce jour-là. Aucune : un week-end, ou Noël."""
    return [p for p in places if jour.weekday() < 5 and _seances_du(HORAIRES[p], jour)]


# Le plus long arrêt connu : onze jours, au Nouvel An lunaire.
_LOIN = 20


def _jour_de_bourse(horaire: Horaire, t: datetime) -> date:
    """La date du jour de Bourse en cours : le soir, la séance de demain de l'or a déjà commencé."""
    avance = max(0, -horaire.seances[0][0])
    return (t.astimezone(ZoneInfo(horaire.fuseau)).replace(tzinfo=None) + timedelta(minutes=avance)).date()


def jour_ferme(horaire: Horaire | None, t: datetime) -> Jour | None:
    """La fête qui ferme cette place toute la journée. None : un jour ordinaire, raccourci, ou un week-end."""
    j = jour_special(horaire.place, _jour_de_bourse(horaire, t)) if horaire else None
    return j if j and not j.seances else None


def jour_raccourci(horaire: Horaire | None, t: datetime) -> Jour | None:
    """La veille de fête qui change les heures de cette place aujourd'hui."""
    j = jour_special(horaire.place, _jour_de_bourse(horaire, t)) if horaire else None
    return j if j and j.seances else None


def feries_connus(horaire: Horaire | None, t: datetime) -> bool:
    """Faux au-delà de la liste publiée par la place : on ne sait pas si elle sera fermée ce jour-là."""
    return horaire is None or calendrier_connu(horaire.place, _jour_de_bourse(horaire, t))


def ouvert(horaire: Horaire | None, t: datetime) -> bool:
    if horaire is None:
        return True
    # Demain aussi : la séance de lundi de l'or a commencé dimanche soir.
    return any(o <= t < f for seances in _jours_de_bourse(horaire, t, 0, 1) for o, f in seances)


def prochaine_ouverture(horaire: Horaire, t: datetime) -> datetime:
    return next(o for seances in _jours_de_bourse(horaire, t, 0, _LOIN) for o, _ in seances if o > t)


def fermeture(horaire: Horaire, t: datetime) -> datetime | None:
    """L'instant où la cotation en cours s'arrête vraiment. None si elle est déjà arrêtée.

    Les devises enchaînent un jour sur l'autre : leur semaine s'arrête le vendredi.
    """
    fin = None
    for seances in _jours_de_bourse(horaire, t, 0, 8):
        for o, f in seances:
            if fin is None:
                fin = f if o <= t < f else None
            elif o <= fin:
                fin = f
            else:
                return fin
    return fin


def fin_du_jour(horaire: Horaire | None, t: datetime) -> datetime:
    """La fin du jour de Bourse en cours, ou du prochain : l'instant où sa bougie se ferme."""
    if horaire is None:  # crypto : la bougie du jour se ferme à minuit UTC
        return (t.astimezone(timezone.utc) + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return next(seances[-1][1] for seances in _jours_de_bourse(horaire, t, 0, _LOIN) if seances[-1][1] > t)


def seance_ouverte(symbol: str, maintenant: datetime | None = None) -> bool:
    """La séance de cet actif est-elle en cours ?"""
    return ouvert(horaire_de(symbol), maintenant or datetime.now(timezone.utc))


# Après la fermeture, l'enchère de clôture s'ajoute au volume du jour : elle en fait parfois le quart.
CLOTURE = 15


def en_cours(symbol: str, dernier: int, ici: datetime | None = None) -> bool:
    """La dernière bougie d'un jour (`dernier`, en ms) se forme-t-elle encore, volume compris ?

    Sa séance n'est pas finie, ou l'enchère de clôture n'est pas encore arrivée, avec le retard
    de la place : juste après 17 h 30, le tableau disait une journée deux fois plus calme qu'elle
    ne l'était. Même règle à l'écran : jourComplet, dans seances.ts."""
    ici, jour = ici or datetime.now(timezone.utc), datetime.fromtimestamp(dernier / 1000, tz=timezone.utc).date()
    horaire = horaire_de(symbol)
    if horaire is None or symbol.upper().endswith("=X"):
        return ici < datetime(jour.year, jour.month, jour.day, tzinfo=ZoneInfo(cadran_du_jour(symbol)[0])) + timedelta(days=1)
    seances = _seances_du(horaire, jour)
    return bool(seances) and ici < seances[-1][1] + timedelta(minutes=retard_annonce(symbol) + CLOTURE)


def minutes_de_cotation(symbol: str, debut: datetime, fin: datetime) -> float:
    """Combien de temps cet actif a coté entre deux instants : ni la nuit, ni le week-end, ni Noël ne comptent."""
    horaire = horaire_de(symbol)
    if horaire is None:
        return max(0.0, (fin - debut).total_seconds() / 60)
    jours = min(max(0, (fin - debut).days) + 2, 800)
    return sum(max(0.0, (min(f, fin) - max(o, debut)).total_seconds() / 60)
               for seances in _jours_de_bourse(horaire, debut, 1, jours) for o, f in seances)


def bougie_perimee(symbol: str, derniere: datetime, pas: int, maintenant: datetime | None = None) -> bool:
    """La dernière bougie est-elle plus vieille que la marche normale de sa place ? `pas` : sa durée, en minutes.

    Le 25 décembre, l'analyse en bougies d'une heure disait ses cours périmés et
    retirait vingt-cinq points de confiance, alors qu'aucun cours n'avait pu naître
    depuis la veille. Un vrai trou, marché ouvert, se dit toujours."""
    t = maintenant or datetime.now(timezone.utc)
    horaire = horaire_de(symbol)
    seance = sum(f - o for o, f in horaire.seances) if horaire else 1440
    if pas < 1440:
        return minutes_de_cotation(symbol, derniere, t) > (min(8 * pas, seance + pas) if horaire else 8 * pas)
    # En bougies d'un jour et plus : cinq bougies d'âge, et deux séances entières manquées. Au Nouvel An lunaire,
    # Hong Kong ferme assez longtemps pour passer la première règle sans qu'il lui manque rien.
    return (t - derniere).total_seconds() / 60 > 5 * pas and minutes_de_cotation(symbol, derniere + timedelta(days=1), t) >= 2 * seance


def cours_en_direct_utiles(symbols, maintenant: datetime | None = None) -> bool:
    """Vrai dès qu'un actif de la liste a sa séance ouverte."""
    return any(seance_ouverte(s, maintenant) for s in symbols or [])
