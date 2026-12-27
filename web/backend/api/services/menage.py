"""Le ménage promis par la politique de confidentialité.

Elle annonce des durées : 90 jours pour les conversations avec l'assistant
(« purge automatique ») et pour les avis de la cloche, 24 heures pour le lien de
confirmation. Rien ne les appliquait. Une fois par jour (main.py), ce qui a
dépassé sa durée s'efface, et rien d'autre : ni compte, ni position, ni note, ni
message à l'équipe. tests/test_menage.py compare ces durées au texte.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from ..database import execute_query, execute_write

logger = logging.getLogger(__name__)
GARDE = timedelta(days=90)


async def passer(maintenant: datetime | None = None) -> dict[str, int]:
    """Efface ce qui a dépassé sa durée, et rend le nombre de lignes, table par
    table. Une table qui résiste n'empêche pas les autres. Ne lève jamais."""
    t = (maintenant or datetime.now(timezone.utc)).astimezone(timezone.utc)
    # Au jour près : les anciennes dates s'écrivent sans fuseau, ou avec une
    # espace, mais elles commencent toutes par le jour.
    avant = (t - GARDE).date().isoformat()
    fait: dict[str, int] = {}
    for table, colonne, limite in (
        ("web_ai_chat", "created_at", avant),
        ("user_notifications", "created_at", avant),
        ("email_verification_tokens", "expires_at", t.isoformat()),
        # Gardés un jour de plus : ils servent à compter les demandes répétées.
        ("password_reset_tokens", "expires_at", (t - timedelta(days=1)).isoformat()),
    ):
        try:
            r = await execute_query(f"SELECT COUNT(*) AS n FROM {table} WHERE {colonne} < ?", (limite,))
            fait[table] = int(r[0]["n"]) if r else 0
            if fait[table]:
                await execute_write(f"DELETE FROM {table} WHERE {colonne} < ?", (limite,))
        except Exception as e:
            logger.warning("ménage de %s impossible : %s", table, type(e).__name__)
    return fait
