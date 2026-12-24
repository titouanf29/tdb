"""Le journal des gestes, pour savoir qui revient.

Le site ne mesurait rien : pas d'outil de statistiques, pas de journal. Les
« actifs » de l'administration se lisaient sur la dernière connexion par mot
de passe, si bien que quelqu'un qui reste connecté et vient chaque jour
n'était pas compté. Impossible de savoir où les gens décrochent, ni de
vérifier qu'une amélioration marche.

Ici, une ligne par personne, par sorte de geste et par jour : inscription,
visite, analyse, position, leçon, scan, question à l'assistant, alerte, jeu,
presse, stratégie, question à Nord. Une seule par jour suffit à mesurer les
retours, et garde la table petite ; un compteur (`nb`) dit combien de fois, à
dix minutes d'écart au moins, pour que cent touches d'affilée restent un
usage. Jamais le contenu : ni l'actif regardé, ni la question posée. Les
gestes viennent des signaux que le site envoie déjà (les missions, et
`POST /api/evenements`), pas d'un traceur, et rien ne part chez un tiers.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from ..database import USE_POSTGRES, execute_query, execute_write
from ..temps import aujourdhui_paris

logger = logging.getLogger(__name__)
TYPES = {"inscription", "visite", "analyse", "position", "lecon", "scan", "assistant", "alerte",
         "nord", "jeu", "presse", "strategie"}
# Deux gestes du même type à moins de dix minutes n'en font qu'un.
ECART = timedelta(minutes=10)

# Les signaux des missions, traduits en gestes.
PAR_ACTION = {
    "daily_login": "visite",
    "analysis_open": "analyse",
    "position_open": "position",
    "lesson_complete": "lecon",
    "scanner_run": "scan",
    "ai_chat": "assistant",
}

_pret = False


async def init() -> None:
    global _pret
    if _pret:
        return
    cle = "SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    await execute_write(f"""
        CREATE TABLE IF NOT EXISTS evenements (
            id {cle},
            user_id INTEGER NOT NULL,
            type TEXT NOT NULL,
            jour TEXT NOT NULL,
            cree_le TEXT NOT NULL,
            nb INTEGER DEFAULT 1,
            dernier_le TEXT
        )
    """)
    # Les bases d'avant le compteur : la table existe déjà, sans ces colonnes.
    for col, typ in (("nb", "INTEGER DEFAULT 1"), ("dernier_le", "TEXT")):
        try:
            si = "IF NOT EXISTS " if USE_POSTGRES else ""
            await execute_write(f"ALTER TABLE evenements ADD COLUMN {si}{col} {typ}")
        except Exception:
            pass  # la colonne existe déjà
    try:
        await execute_write("CREATE UNIQUE INDEX IF NOT EXISTS idx_evenements_jour ON evenements (user_id, type, jour)")
    except Exception:
        pass
    _pret = True


async def noter(user_id, type_: str) -> None:
    """Un geste : une ligne par jour, et son compteur, au plus une fois toutes
    les dix minutes. Tout tient dans une seule requête : deux envois en même
    temps ne comptent pas double. Ne lève jamais."""
    if type_ not in TYPES:
        return
    try:
        uid = int(user_id)
        await init()
        maintenant = datetime.now(timezone.utc)
        await execute_write(
            "INSERT INTO evenements (user_id, type, jour, cree_le, nb, dernier_le) VALUES (?, ?, ?, ?, 1, ?) "
            "ON CONFLICT (user_id, type, jour) DO UPDATE SET "
            "nb = COALESCE(evenements.nb, 1) + 1, dernier_le = EXCLUDED.dernier_le "
            "WHERE COALESCE(evenements.dernier_le, evenements.cree_le) <= ?",
            (uid, type_, aujourdhui_paris().isoformat(), maintenant.isoformat(), maintenant.isoformat(),
             (maintenant - ECART).isoformat()))
    except Exception as e:
        logger.info("geste %s non noté pour %s : %s", type_, user_id, e)


async def lignes(depuis: str) -> list[dict]:
    await init()
    return await execute_query(
        "SELECT user_id, type, jour, cree_le, COALESCE(nb, 1) AS nb FROM evenements WHERE cree_le >= ?", (depuis,)) or []


async def debut_mesure() -> str | None:
    await init()
    r = await execute_query("SELECT MIN(cree_le) AS d FROM evenements")
    return r[0]["d"] if r and r[0]["d"] else None
