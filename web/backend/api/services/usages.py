"""Qui vient, et pour quoi faire, en gros.

L'administration répond à deux questions : combien de gens viennent, et à quoi
leur sert le site. Jamais davantage : ici on compte, on ne lit rien. Pas de
symbole, pas de montant, pas de question posée.

UNE VENUE se reconnaît à n'importe quelle trace datée d'une personne : un
geste noté (services/evenements.py), son inscription, sa dernière connexion,
sa dernière requête, une leçon, un ordre fictif, une question, un message. Le
journal des gestes seul en manquait : il ne reçoit que ce que les écrans
pensent à signaler.

UN USAGE se compte par personne et par jour. Quand le même usage laisse deux
traces (le geste signalé et la ligne en base), on garde la plus grande des
deux : les additionner compterait chaque leçon deux fois.

L'équipe n'est pas comptée : celle qui regarde ces chiffres vient tous les
jours, et fausserait tout tant que le site est petit.
"""
from __future__ import annotations

import logging
from collections import defaultdict
from datetime import date, datetime, timedelta, timezone

from ..database import execute_query
from ..temps import aujourdhui_paris, jour_paris
from . import evenements

logger = logging.getLogger(__name__)

# (clé, nom à l'écran, sources). Une source : le geste signalé, et la requête
# qui rend les mêmes faits depuis la base (qui, quand), s'il y en a une.
_LECONS = "SELECT user_id AS qui, completed_at AS quand FROM user_lessons WHERE completed_at >= ?"
_ACHATS = "SELECT user_id AS qui, created_at AS quand FROM positions WHERE user_id LIKE 'web_%' AND created_at >= ?"
_QUESTIONS = "SELECT user_id AS qui, created_at AS quand FROM web_ai_chat WHERE role = 'user' AND created_at >= ?"
_ALERTES = "SELECT user_id AS qui, created_at AS quand FROM price_alerts WHERE created_at >= ?"
_STRATEGIES = "SELECT user_id AS qui, created_at AS quand FROM strategies WHERE created_at >= ?"
_MESSAGES = ("SELECT user_id AS qui, created_at AS quand FROM admin_ticket_messages "
             "WHERE is_admin = 0 AND created_at >= ?")

USAGES: list[tuple[str, str, list[tuple[str, str | None]]]] = [
    ("lecon", "Leçons", [("lecon", _LECONS)]),
    ("achat", "Achats fictifs", [("position", _ACHATS)]),
    ("jeu", "Jeu", [("jeu", None)]),
    ("strategie", "Stratégies", [("strategie", _STRATEGIES)]),
    ("presse", "Presse", [("presse", None)]),
    # L'ancien assistant et Nord répondent au même besoin.
    ("nord", "Questions à Nord", [("nord", None), ("assistant", _QUESTIONS)]),
    ("alerte", "Alertes de prix", [("alerte", _ALERTES)]),
    ("analyse", "Analyses d'un actif", [("analyse", None)]),
]


def _uid(qui) -> int | None:
    """« 12 », 12 ou « web_12 » : le même compte, selon la table."""
    try:
        return int(str(qui).removeprefix("web_"))
    except (TypeError, ValueError):
        return None


def debut_de(jour: date) -> str:
    """De quoi borner une requête : la veille du jour, à minuit UTC. Le jour
    exact, à Paris, est vérifié ensuite sur chaque ligne."""
    return datetime.combine(jour - timedelta(days=1), datetime.min.time(), timezone.utc).isoformat()


async def _faits(requete: str, depuis: str, uid: int | None = None) -> list[tuple[int, date]]:
    """Les (personne, jour de Paris) d'une requête. Une table qui n'existe pas
    encore (personne n'a posé d'alerte) vaut zéro, pas une erreur."""
    params: tuple = (depuis,)
    if uid is not None:
        # Selon la table, l'identifiant est un nombre, « 12 » ou « web_12 » ;
        # comparé en texte, il se lit de la même façon sous les deux bases.
        requete += " AND CAST(user_id AS TEXT) IN (?, ?)"
        params = (depuis, str(uid), f"web_{uid}")
    try:
        lignes = await execute_query(requete, params) or []
    except Exception as e:
        logger.info("usage non lu : %s", type(e).__name__)
        return []
    faits = []
    for r in lignes:
        qui, jour = _uid(r["qui"]), jour_paris(r["quand"])
        if qui is not None and jour:
            faits.append((qui, jour))
    return faits


async def _gestes(depuis: str, uid: int | None = None) -> list[dict]:
    await evenements.init()
    sql = "SELECT user_id, type, jour, COALESCE(nb, 1) AS nb FROM evenements WHERE jour >= ?"
    params: tuple = (depuis[:10],)
    if uid is not None:
        sql, params = sql + " AND user_id = ?", (*params, uid)
    propres = []
    for g in await execute_query(sql, params) or []:
        try:
            propres.append({"uid": int(g["user_id"]), "type": g["type"],
                            "jour": date.fromisoformat(g["jour"]), "nb": int(g["nb"] or 1)})
        except (TypeError, ValueError):
            continue
    return propres


async def comptes() -> list[dict]:
    """Les comptes du site, l'équipe à part."""
    return await execute_query(
        "SELECT id, created_at, last_login, last_active, email_verified FROM web_users "
        "WHERE COALESCE(is_admin, 0) = 0") or []


async def jours_de_venue(depuis: date, gens: list[dict], uid: int | None = None) -> dict[int, set[date]]:
    """Pour chaque compte de `gens`, les jours où il est venu depuis `depuis`.
    `uid` : ne lire que les traces de cette personne."""
    borne = debut_de(depuis)
    venues: dict[int, set[date]] = {int(u["id"]): set() for u in gens}

    def noter(qui: int, jour: date | None) -> None:
        if jour and jour >= depuis and qui in venues:
            venues[qui].add(jour)

    for u in gens:
        for champ in ("created_at", "last_login", "last_active"):
            noter(int(u["id"]), jour_paris(u.get(champ)))
    for g in await _gestes(borne, uid):
        noter(g["uid"], g["jour"])
    for requete in (_LECONS, _ACHATS, _QUESTIONS, _ALERTES, _STRATEGIES, _MESSAGES):
        for qui, jour in await _faits(requete, borne, uid):
            noter(qui, jour)
    return venues


async def _compter(depuis: date, uid: int | None = None) -> dict[str, dict[tuple[int, date], int]]:
    """Par usage : combien de fois, pour chaque personne et chaque jour."""
    borne = debut_de(depuis)
    par_type: dict[str, dict[tuple[int, date], int]] = defaultdict(lambda: defaultdict(int))
    for g in await _gestes(borne, uid):
        par_type[g["type"]][(g["uid"], g["jour"])] += g["nb"]
    total: dict[str, dict[tuple[int, date], int]] = {}
    for cle, _nom, sources in USAGES:
        somme: dict[tuple[int, date], int] = defaultdict(int)
        for geste, requete in sources:
            en_base: dict[tuple[int, date], int] = defaultdict(int)
            if requete:
                for fait in await _faits(requete, borne, uid):
                    en_base[fait] += 1
            signales = par_type.get(geste, {})
            for k in set(en_base) | set(signales):
                if k[1] >= depuis:
                    somme[k] += max(en_base.get(k, 0), signales.get(k, 0))
        total[cle] = somme
    return total


async def usages(aujourdhui: date | None = None) -> list[dict]:
    """Par usage, combien de personnes et combien de fois, sur 7 et 30 jours."""
    aujourdhui = aujourdhui or aujourdhui_paris()
    compte = await _compter(aujourdhui - timedelta(days=29))
    connus = {int(u["id"]) for u in await comptes()}

    def sur(faits: dict[tuple[int, date], int], jours: int) -> dict:
        debut = aujourdhui - timedelta(days=jours - 1)
        gardes = {k: n for k, n in faits.items() if k[1] >= debut and k[0] in connus}
        return {"personnes": len({uid for uid, _ in gardes}), "fois": sum(gardes.values())}

    return [{"cle": cle, "libelle": nom, "jours_7": sur(compte[cle], 7), "jours_30": sur(compte[cle], 30)}
            for cle, nom, _ in USAGES]


async def premiers_pas(depuis: date) -> dict[str, set[int]]:
    """Qui a déjà suivi une leçon, et qui a déjà fait un achat fictif."""
    compte = await _compter(depuis)
    return {cle: {uid for uid, _ in compte[cle]} for cle in ("lecon", "achat")}


async def usages_de(uid: int) -> list[dict]:
    """Les mêmes usages pour une seule personne, sur 30 jours et depuis toujours."""
    recent = aujourdhui_paris() - timedelta(days=29)
    compte = await _compter(date(2000, 1, 2), uid)
    return [{"cle": cle, "libelle": nom, "fois": sum(compte[cle].values()),
             "fois_30j": sum(n for (_, j), n in compte[cle].items() if j >= recent)}
            for cle, nom, _ in USAGES]


async def frequentation(aujourdhui: date | None = None) -> dict:
    """Qui est venu et qui s'est inscrit : aujourd'hui, 7 et 30 jours, chacun
    avec la période d'avant, et la courbe des 30 derniers jours."""
    aujourdhui = aujourdhui or aujourdhui_paris()
    gens = await comptes()
    venues = await jours_de_venue(aujourdhui - timedelta(days=59), gens)
    inscrits = [j for u in gens if (j := jour_paris(u["created_at"]))]
    # Avant le premier geste noté, on ne savait pas qui venait : comparer avec
    # cette période-là annoncerait une hausse qui n'existe pas.
    mesure = jour_paris(await evenements.debut_mesure())

    def periode(jours: int, recul: int) -> tuple[date, date]:
        fin = aujourdhui - timedelta(days=recul)
        return fin - timedelta(days=jours - 1), fin

    def fenetre(jours: int) -> dict:
        d0, d1 = periode(jours, 0)
        a0, a1 = periode(jours, jours)
        return {
            "venus": {"n": sum(1 for js in venues.values() if any(d0 <= j <= d1 for j in js)),
                      "avant": sum(1 for js in venues.values() if any(a0 <= j <= a1 for j in js))
                      if mesure and mesure <= a0 else None},
            "nouveaux": {"n": sum(1 for j in inscrits if d0 <= j <= d1),
                         "avant": sum(1 for j in inscrits if a0 <= j <= a1)},
        }

    par_jour: dict[date, int] = defaultdict(int)
    for js in venues.values():
        for j in js:
            par_jour[j] += 1
    courbe = []
    for k in range(29, -1, -1):
        j = aujourdhui - timedelta(days=k)
        courbe.append({"jour": j.isoformat(), "venus": par_jour.get(j, 0),
                       "nouveaux": sum(1 for i in inscrits if i == j)})
    f = {"aujourdhui": fenetre(1), "jours_7": fenetre(7), "jours_30": fenetre(30)}
    return {"venus": {k: v["venus"] for k, v in f.items()}, "nouveaux": {k: v["nouveaux"] for k, v in f.items()},
            "comptes": len(gens), "courbe": courbe, "mesure_depuis": mesure.isoformat() if mesure else None}
