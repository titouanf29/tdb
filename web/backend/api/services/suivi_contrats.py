"""Le contrat à terme que le site suit : le vérifier, le garder, et ce qui se passe quand il change.

`routes/_contrats.py` sait reconnaître le contrat et raccorder ses bougies. Ici, le reste :
la tâche de fond (toutes les dix minutes, personne ne l'attend), les deux tables, et
l'argent fictif. Quand le site passe de janvier à février, le prix du gaz fait un bond qui n'est
le gain de personne : chaque position ouverte passe donc au nouveau contrat au rapport des
deux prix lus au même moment. Prix d'achat, stop, objectif sont multipliés par ce rapport, la
quantité divisée : la mise et le gain ne bougent pas. Une alerte, pareil.

L'ORDRE COMPTE. 1. le changement et son rapport s'écrivent en base ; 2. les lignes changent
une à une, chacune sous condition qu'elle soit encore sur l'ancien contrat ; 3. le prix du nouveau
commence à être servi. Arrêté au milieu, le passage suivant finit le travail avec le même
rapport. Et entre-temps `prix_pour` compare chaque ligne au prix de SON contrat.
"""
from __future__ import annotations

import asyncio
import json
import logging
from datetime import date, datetime, timedelta, timezone

from ..database import USE_POSTGRES, execute_query, execute_write
from ..routes import _contrats as K
from ..routes._seances import jour_de_seance, seance_ouverte

logger = logging.getLogger(__name__)

PAUSE = 600.0
MOIS = ("janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre")
# Deux contrats qui se suivent ne valent jamais du simple au triple : au-delà, c'est une lecture fausse.
_RAPPORT_MAX = 3.0

_pret: set[str] = set()
_verrou: asyncio.Lock | None = None
# symbole -> contrat vu une première fois en tête : il faut deux lectures de suite pour changer.
_VU: dict[str, str] = {}


# ── La base ──────────────────────────────────────────────────────────────────

async def init() -> None:
    from .. import database
    ou = "pg" if USE_POSTGRES else str(database.DATABASE_PATH)
    if ou in _pret:
        return
    await execute_write("""CREATE TABLE IF NOT EXISTS contrats_suivis (
        symbol TEXT PRIMARY KEY, contrat TEXT NOT NULL, depuis TEXT NOT NULL)""")
    # `clotures` : celles de l'ancien contrat pendant qu'on le suivait. Une fois échu, la source ne le
    # connaît plus, et la courbe de valeur d'un compte en a besoin.
    await execute_write("""CREATE TABLE IF NOT EXISTS contrats_passages (
        symbol TEXT NOT NULL, ancien TEXT NOT NULL, nouveau TEXT NOT NULL, rapport DOUBLE PRECISION,
        le TEXT NOT NULL, depuis TEXT, clotures TEXT, PRIMARY KEY (symbol, ancien))""")
    _pret.add(ou)


async def charger() -> int:
    """Relit ce que l'on suivait. Rend le nombre de contrats connus."""
    await init()
    suivis = await execute_query("SELECT symbol, contrat, depuis FROM contrats_suivis") or []
    passages = await execute_query("SELECT * FROM contrats_passages ORDER BY le") or []
    _poser_passages(passages)
    suivis = [r for r in suivis if r["symbol"] in K._REGLES]
    K._DEPUIS.update({r["symbol"]: r["depuis"] for r in suivis})
    K._SUIVIS.update({r["symbol"]: r["contrat"] for r in suivis})
    return len(K._SUIVIS)


def _poser_passages(rows: list[dict]) -> None:
    par: dict[str, list[dict]] = {}
    for r in rows:
        par.setdefault(r["symbol"], []).append({**r, "clotures": json.loads(r["clotures"] or "{}")})
    K._PASSAGES.clear()
    K._PASSAGES.update(par)


# ── La tâche de fond ─────────────────────────────────────────────────────────

def _a_verifier(symbol: str, t: datetime) -> bool:
    """Marché fermé depuis une heure, contrat connu et pas échu : rien n'a pu changer."""
    c = K.suivi(symbol)
    return (not c or symbol not in K._COTES or symbol in _VU or seance_ouverte(symbol, t) or seance_ouverte(symbol, t - timedelta(hours=1))
            or K.fin_de(symbol, c) < jour_de_seance(symbol, t))


async def tour(t: datetime | None = None) -> int:
    """Un passage. Rend le nombre de contrats changés ou découverts. Ne lève jamais."""
    global _verrou
    t, n = t or datetime.now(timezone.utc), 0
    _verrou = _verrou or asyncio.Lock()
    async with _verrou:
        try:
            await charger()
            voulus = [s for s in K._REGLES if _a_verifier(s, t)]
            demande = {s: K.candidats(s, jour_de_seance(s, t)) for s in voulus}
            lus = await K._telecharger([x for s, l in demande.items() for x in (s, *l)]) if voulus else {}
        except Exception as e:
            logger.warning("contrats : vérification à refaire (%s)", type(e).__name__)
            return 0
        for s in voulus:
            try:
                n += await _verifier(s, demande[s], lus, t)
            except Exception as e:
                logger.warning("contrats : %s à refaire (%s)", s, type(e).__name__)
        try:
            await accorder()  # ce qu'un arrêt aurait laissé en plan, et les lignes ouvertes pendant un changement
        except Exception as e:
            logger.warning("contrats : lignes à accorder plus tard (%s)", type(e).__name__)
        try:
            neuves = K.lire_cotes(lus, t)
        except Exception as e:  # une réponse d'une autre forme ne doit pas arrêter la boucle pour toujours
            neuves = {}
            logger.warning("contrats : cotes illisibles (%s)", type(e).__name__)
        # Ce qui n'a pas répondu s'oublie : hier ne doit pas passer pour aujourd'hui.
        K._COTES = {**{s: x for s, x in K._COTES.items() if s not in voulus}, **neuves}
    return n


async def boucle() -> None:
    while True:
        if await tour():
            await asyncio.sleep(30)  # les ordres partis avec le prix d'avant se sont écrits depuis : on les accorde aussi
            try:
                await accorder()
            except Exception as e:
                logger.warning("contrats : lignes à accorder plus tard (%s)", type(e).__name__)
        # Un premier contrat ne se découvre qu'une fois ; ensuite, un changement se confirme au tour d'après.
        await asyncio.sleep(PAUSE)


async def _verifier(s: str, l: list[str], lus: dict, t: datetime) -> int:
    ancien, jour = K.suivi(s), jour_de_seance(s, t)
    neuf = K.reconnaitre(s, lus, ancien, jour)
    echu = bool(ancien) and K.fin_de(s, ancien) < jour
    if echu and (not neuf or neuf == ancien):
        neuf = l[0]  # plus rien à garder : le contrat du calendrier, celui de l'historique
    if not neuf or neuf == ancien:
        _VU.pop(s, None)
        return 0
    if ancien and not echu and _VU.get(s) != neuf:
        _VU[s] = neuf  # deux fois de suite, à dix minutes d'écart : pas une coïncidence de prix
        return 0
    if not await changer(s, ancien, neuf, lus, t):
        return 0
    _VU.pop(s, None)
    return 1


# ── Changer ──────────────────────────────────────────────────────────────────

async def changer(s: str, ancien: str | None, neuf: str, lus: dict, t: datetime) -> bool:
    """Le site passe de `ancien` à `neuf`. False : le rapport n'a pas pu être lu, à refaire."""
    from ..routes.wallet import transaction
    le = t.isoformat(timespec="seconds")
    if not ancien:
        await execute_write("INSERT INTO contrats_suivis (symbol, contrat, depuis) VALUES (?, ?, ?) ON CONFLICT (symbol) DO NOTHING",
                            (s, neuf, le[:10]))
        K._SUIVIS[s], K._DEPUIS[s] = neuf, le[:10]
        logger.info("contrats : %s se suit sur %s", s, neuf)
        return True
    a, b = K._cote(lus.get(ancien)), K._cote(lus.get(neuf))
    rapport, su = (b[0] / a[0], True) if a and b else await _par_les_clotures(s, ancien, neuf)
    if rapport and not 1 / _RAPPORT_MAX < rapport < _RAPPORT_MAX:
        logger.warning("contrats : %s, rapport invraisemblable entre %s et %s, à relire", s, ancien, neuf)
        return False
    if not rapport and not su:
        logger.warning("contrats : %s, rien pour comparer %s et %s, à refaire", s, ancien, neuf)
        return False
    if not rapport:
        logger.warning("contrats : %s passe de %s à %s SANS conversion, aucun jour où les deux se lisent", s, ancien, neuf)
    r = await execute_query("SELECT depuis FROM contrats_suivis WHERE symbol = ?", (s,))
    depuis = r[0]["depuis"] if r else le[:10]
    clotures = await _clotures_de(s, ancien, depuis)
    async with transaction() as tx:
        # Le suivi d'abord, sous condition : deux serveurs qui passent ensemble n'écrivent qu'un changement.
        if await tx.ecrire("UPDATE contrats_suivis SET contrat = ?, depuis = ? WHERE symbol = ? AND contrat = ?", (neuf, le[:10], s, ancien)):
            await tx.ecrire("INSERT INTO contrats_passages (symbol, ancien, nouveau, rapport, le, depuis, clotures) VALUES (?, ?, ?, ?, ?, ?, ?) "
                            "ON CONFLICT (symbol, ancien) DO NOTHING", (s, ancien, neuf, rapport, le, depuis, json.dumps(clotures)))
    r = await execute_query("SELECT contrat FROM contrats_suivis WHERE symbol = ?", (s,))
    neuf = r[0]["contrat"]
    _poser_passages(await execute_query("SELECT * FROM contrats_passages ORDER BY le") or [])
    await accorder(s, neuf)
    K._SUIVIS[s], K._DEPUIS[s] = neuf, le[:10]  # le prix du nouveau contrat ne sert qu'à partir d'ici
    logger.info("contrats : %s passe de %s à %s, rapport %s", s, ancien, neuf, rapport)
    return True


async def _jours_lus(symbole: str) -> dict[date, float] | None:
    """Les clôtures d'un an, telles que la source les donne. None : elle n'a pas répondu."""
    from ..routes import _prices
    df = await asyncio.get_running_loop().run_in_executor(None, _prices._download_ohlcv_sync, symbole, "1y", "1d")
    if df is None or df.empty:
        return None
    return {i.date(): float(c) for i, c in df["Close"].items() if c == c and c > 0}


async def _ancien_lu(s: str, ancien: str) -> dict[date, float] | None:
    """Les clôtures de l'ancien contrat : les siennes, ou, s'il n'existe plus, ses derniers jours dans l'historique."""
    siennes = await _jours_lus(ancien)
    if siennes:
        return siennes
    serie, fin = await _jours_lus(s), K.fin_de(s, ancien)
    return None if serie is None else {j: c for j, c in serie.items() if K.derniere_echeance(s, fin) < j <= fin}


async def _par_les_clotures(s: str, ancien: str, neuf: str) -> tuple[float | None, bool]:
    """(rapport, la source a répondu) : les deux clôtures du dernier jour où l'on a les deux."""
    a, b = await _ancien_lu(s, ancien), await _jours_lus(neuf)
    communs = [j for j in a or () if j in (b or {})]
    if communs:
        return b[max(communs)] / a[max(communs)], True
    return None, a is not None and b is not None


async def _clotures_de(s: str, ancien: str, depuis: str) -> dict[str, float]:
    """Sans elles, le changement se fait quand même : la courbe prend les clôtures du nouveau contrat."""
    try:
        return {j.isoformat(): c for j, c in (await _ancien_lu(s, ancien) or {}).items() if j.isoformat() >= depuis}
    except Exception as e:
        logger.info("contrats : clôtures de %s non gardées (%s)", ancien, type(e).__name__)
        return {}


# ── Les lignes ouvertes ──────────────────────────────────────────────────────

_OUVERTES = "status = 'open' AND (archived IS NULL OR archived = 0)"


async def accorder(s: str | None = None, vers: str | None = None) -> int:
    """Met chaque position, alerte et proposition ouverte sur le contrat suivi. Rend le nombre de lignes converties."""
    if not s:
        return sum([await accorder(x, c) for x, c in list(K._SUIVIS.items())])
    from ..routes import nimbo_suivi, price_alerts
    await price_alerts._ensure_table()
    # Les comptes du site : les positions du robot Telegram ont leur propre suivi.
    positions = [p for p in await execute_query(f"SELECT id, user_id, contrat, direction, stop_loss, take_profit FROM positions WHERE symbol = ? AND {_OUVERTES} "
                                                "AND (contrat IS NULL OR contrat <> ?)", (s, vers)) or []
                 if str(p["user_id"]).startswith("web_") and not K.recule(s, p["contrat"], vers)]
    alertes = [a for a in await execute_query("SELECT id, user_id, contrat, target FROM price_alerts WHERE symbol = ? AND status = 'active' "
                                              "AND (contrat IS NULL OR contrat <> ?)", (s, vers)) or [] if not K.recule(s, a["contrat"], vers)]
    n = 0
    for uid in dict.fromkeys([str(p["user_id"]) for p in positions] + [f"web_{a['user_id']}" for a in alertes]):
        try:
            n += await _accorder_un(s, vers, uid, [p for p in positions if p["user_id"] == uid],
                                    [a for a in alertes if f"web_{a['user_id']}" == uid])
        except Exception as e:
            logger.warning("contrats : un compte à accorder plus tard (%s)", type(e).__name__)
    try:
        await nimbo_suivi.init()
        await execute_write("UPDATE nimbo_propositions SET contrat = ? WHERE symbol = ? AND statut = 'en_cours' AND contrat IS NULL", (vers, s))
        for r in await execute_query("SELECT DISTINCT contrat FROM nimbo_propositions WHERE symbol = ? AND statut = 'en_cours' AND contrat <> ?", (s, vers)) or []:
            if K.recule(s, r["contrat"], vers):
                continue
            f = K.facteur(s, r["contrat"], vers) or 1.0
            await execute_write("UPDATE nimbo_propositions SET contrat = ?, entree = entree * ?, stop = stop * ?, objectif = objectif * ? "
                                "WHERE symbol = ? AND statut = 'en_cours' AND contrat = ?", (vers, f, f, f, s, r["contrat"]))
    except Exception as e:  # l'argent est fait : les propositions attendront le tour suivant
        logger.warning("contrats : propositions à accorder plus tard (%s)", type(e).__name__)
    return n


async def _accorder_un(s: str, vers: str, uid: str, positions: list[dict], alertes: list[dict]) -> int:
    """Tout un compte d'un bloc : une ligne de l'espace regroupe plusieurs achats."""
    from ..routes.wallet import transaction
    changees, sans, seuils = [], False, []
    async with transaction() as tx:
        await tx.verrouiller(uid)
        for p in positions:
            if not p["contrat"]:  # prise avant que l'on sache : elle suit celui du jour, sans conversion
                await tx.ecrire("UPDATE positions SET contrat = ? WHERE id = ? AND contrat IS NULL", (vers, p["id"]))
                continue
            f = K.facteur(s, p["contrat"], vers)
            touche = await tx.ecrire(
                f"""UPDATE positions SET contrat = ?, entry_price = entry_price * ?, stop_loss = stop_loss * ?, take_profit = take_profit * ?,
                    barriere = barriere * ?, quantity = quantity / ?, parite = parite / ? WHERE id = ? AND contrat = ? AND {_OUVERTES}""",
                (vers, *[f or 1.0] * 6, p["id"], p["contrat"]))
            changees, sans = changees + [p] * touche, sans or bool(touche and not f)
        for a in alertes:
            if not a["contrat"]:
                await tx.ecrire("UPDATE price_alerts SET contrat = ? WHERE id = ? AND contrat IS NULL", (vers, a["id"]))
                continue
            f = K.facteur(s, a["contrat"], vers)
            sans = sans or not f
            if await tx.ecrire("UPDATE price_alerts SET contrat = ?, target = ? WHERE id = ? AND contrat = ? AND status = 'active'",
                               (vers, round(float(a["target"]) * (f or 1.0), 6), a["id"], a["contrat"])):
                seuils.append((float(a["target"]), float(a["target"]) * (f or 1.0)))
    # Seul celui dont l'écriture a porté prévient ; la clé évite le reste.
    if changees or seuils:
        await _prevenir(s, vers, uid, changees, sans, seuils)
    return len(changees) + len(seuils)


def _prix(v: float, s: str) -> str:
    from ..routes.market import fiche_catalogue
    v /= fiche_catalogue(s).get("echelle", 1)
    return f"{v:,.{2 if v >= 10 else 3}f}".replace(",", "\u202f").replace(".", ",") + "\u202f$"


def _recalcules(l: list[dict]) -> str:
    """Seulement ce que la personne a posé : on ne parle pas d'un stop à qui n'en a pas."""
    dits = ["prix d’entrée" if any(p["direction"] == "SHORT" for p in l) else "prix d’achat",
            *(["stop"] if any(p["stop_loss"] for p in l) else []), *(["objectif"] if any(p["take_profit"] for p in l) else [])]
    if len(dits) == 1:
        return f"votre {dits[0]} a été recalculé"
    return f"{', '.join(dits[:-1])} et {dits[-1]} ont été recalculés"


async def _prevenir(s: str, vers: str, uid: str, positions: list[dict], sans: bool, seuils: list[tuple[float, float]]) -> None:
    from ..routes.market import SYMBOL_NAMES
    from .notifications import notifier
    def de(contrat: str) -> str:
        m = MOIS[int(K.mois_de(contrat)[5:]) - 1]
        return f"d’{m}" if m[0] in "ao" else f"de {m}"
    dits = []
    if positions:
        dits.append("L’ancien contrat s’est arrêté avant que l’on puisse comparer les deux prix : votre gain affiché peut changer." if sans else
                    f"Les matières premières s’échangent par contrats datés, et celui {de(positions[0]['contrat'])} arrive à son terme. "
                    f"Le prix affiché change, votre gain non : {_recalcules(positions)}.")
    if seuils and sans:
        dits.append("Le prix de votre alerte n’a pas été recalculé : regardez s’il vous convient encore." if len(seuils) == 1 else
                    "Les prix de vos alertes n’ont pas été recalculés : regardez s’ils vous conviennent encore.")
    elif len(seuils) == 1:
        dits.append(f"Votre alerte à {_prix(seuils[0][0], s)} passe à {_prix(seuils[0][1], s)}, à la même distance du prix.")
    elif seuils:
        dits.append("Vos alertes ont été recalculées, à la même distance du prix.")
    quoi = "votre position suit maintenant" if positions else "votre alerte suit maintenant" if len(seuils) == 1 else "vos alertes suivent maintenant"
    await notifier(int(uid.removeprefix("web_")), "contrat", f"{SYMBOL_NAMES.get(s, s)} : {quoi} le contrat {de(vers)}", " ".join(dits),
                   f"/analysis?symbol={s}", cle=f"contrat:{s}:{vers}")
