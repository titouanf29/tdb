"""Être prévenu quand le site casse.

Une erreur serveur ne se voyait que si un utilisateur prenait la peine
d'écrire : les alertes de prix sont restées cassées sous PostgreSQL sans que
personne le sache. Ici, chaque erreur non gérée est notée (en mémoire, les
cinquante dernières) ; dès que SEUIL erreurs tombent en FENETRE secondes,
l'équipe est prévenue, une fois par heure au plus, avec la route la plus
touchée et le type d'erreur. « Le site », dans l'administration, montre les
dernières erreurs.

Les pages aussi peuvent casser, dans le navigateur de quelqu'un, sans que le
serveur n'en voie rien : elles le signalent (noter_page), et l'administration
les montre à côté. On garde l'endroit, l'erreur et la famille du navigateur ;
jamais qui, ni ce qu'il faisait.

Rien ne part chez un tiers, et rien ici ne peut faire échouer une requête.
"""
from __future__ import annotations

import asyncio
import logging
import re
import time
from collections import Counter, deque
from datetime import datetime, timezone

logger = logging.getLogger(__name__)

SEUIL = 5            # erreurs…
FENETRE = 600        # … en dix minutes
_recentes: deque = deque(maxlen=50)
_derniere_alerte = 0.0
# Les alertes en cours d'envoi. Une tâche asyncio que rien ne retient peut
# être ramassée par le ramasse-miettes avant d'avoir fini.
_envois: set[asyncio.Task] = set()


def dernieres() -> list[dict]:
    return list(reversed(_recentes))


def noter(methode: str, route: str, erreur: BaseException) -> None:
    """Note une erreur non gérée ; prévient l'équipe si elles s'enchaînent."""
    global _derniere_alerte
    try:
        maintenant = time.time()
        _recentes.append({
            "a": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "t": maintenant,
            "route": f"{methode} {route}",
            "erreur": type(erreur).__name__,
            "detail": str(erreur)[:200],
        })
        fenetre = [e for e in _recentes if maintenant - e["t"] <= FENETRE]
        if len(fenetre) >= SEUIL and maintenant - _derniere_alerte > 3600:
            _derniere_alerte = maintenant
            tache = asyncio.get_running_loop().create_task(_prevenir(fenetre))
            _envois.add(tache)
            tache.add_done_callback(_envois.discard)
    except Exception as e:  # la surveillance ne doit jamais casser une réponse
        logger.warning("erreur non notée : %s", e)


# ── Les pages qui cassent chez les visiteurs ─────────────────────────────────
PAGES_GARDEES = 50   # une ligne par panne, pas par visiteur
_pages: dict[tuple[str, str], dict] = {}
_FAMILLES = (("BytedanceWebview", "TikTok"), ("musical_ly", "TikTok"), ("Instagram", "Instagram"), ("FBAN", "Facebook"),
             ("Edg", "Edge"), ("OPR", "Opera"), ("SamsungBrowser", "Samsung Internet"), ("FxiOS", "Firefox"),
             ("Firefox", "Firefox"), ("CriOS", "Chrome"), ("Chrome", "Chrome"), ("Safari", "Safari"))


def navigateur(agent: str) -> str:
    """La famille du navigateur et le genre d'appareil : de quoi refaire la panne, pas de quoi reconnaître quelqu'un."""
    nom = next((n for m, n in _FAMILLES if m in agent), "un autre navigateur")
    return f"{nom} sur " + next((n for m, n in (("iPhone", "iPhone"), ("iPad", "iPad"), ("Android", "Android")) if m in agent), "ordinateur")


def noter_page(ou: str, quoi: str, agent: str = "") -> None:
    """Une page a cassé dans un navigateur. Les grands nombres d'une adresse (un compte, une conversation) sont effacés."""
    ou = re.sub(r"\d{3,}", "N", re.split(r"[?#]", ou)[0])[:120] or "/"
    quoi = re.sub(r"https?://\S+", "…", quoi).strip()[:240]
    if not quoi:
        return
    p = _pages.pop((ou, quoi), None) or {"ou": ou, "quoi": quoi, "fois": 0, "sur": []}
    p["a"], p["fois"] = datetime.now(timezone.utc).isoformat(timespec="seconds"), p["fois"] + 1
    sur = navigateur(agent)
    if sur not in p["sur"]:
        p["sur"] = [*p["sur"], sur][-4:]
    _pages[(ou, quoi)] = p  # la plus récente à la fin
    while len(_pages) > PAGES_GARDEES:
        _pages.pop(next(iter(_pages)))


def pages() -> list[dict]:
    return list(reversed(_pages.values()))


async def _prevenir(fenetre: list[dict]) -> None:
    try:
        from ..database import create_admin_notification, execute_query
        from .notifications import notifier
        route, n_route = Counter(e["route"] for e in fenetre).most_common(1)[0]
        erreur = Counter(e["erreur"] for e in fenetre if e["route"] == route).most_common(1)[0][0]
        titre = "Le site renvoie des erreurs"
        message = (f"{len(fenetre)} erreurs en {FENETRE // 60} minutes. À confier à la personne qui gère le serveur, "
                   f"avec ce détail : {n_route} sur {route} ({erreur}). La liste est dans l'administration, « Le site ».")
        lien = "/admin?section=operations&voir=erreurs"
        cle = f"erreurs:{datetime.now(timezone.utc).strftime('%Y-%m-%dT%H')}"
        for a in await execute_query("SELECT id FROM web_users WHERE is_admin = 1") or []:
            await notifier(a["id"], "admin_erreurs", titre, message, lien, cle=cle)
        await create_admin_notification("errors", titre, message, lien)
    except Exception as e:
        logger.warning("équipe non prévenue des erreurs : %s", e)
