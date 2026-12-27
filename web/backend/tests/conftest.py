"""Les tests tournent aussi sur PostgreSQL : DATABASE_URL=postgresql://… pytest.

Le site n'a qu'une boucle asyncio, et donc un seul groupe de connexions. Les
tests en ouvrent plusieurs (le client de test, et asyncio.run pour préparer
des données) : sous PostgreSQL, une connexion ouverte dans une boucle ne sert
pas dans une autre. Ici seulement, chaque requête ouvre sa connexion et la
referme.
"""
import time
from contextlib import asynccontextmanager

import pytest

from api import database
from api.routes import _contrats, market

if database.USE_POSTGRES:
    class _UneConnexionParRequete:
        @asynccontextmanager
        async def acquire(self):
            import asyncpg
            conn = await asyncpg.connect(database.DATABASE_URL)
            try:
                yield conn
            finally:
                await conn.close()

    async def _sans_groupe():
        return _UneConnexionParRequete()

    database._get_pool = _sans_groupe


@pytest.fixture(autouse=True)
def _echeances_sans_reseau(monkeypatch):
    """Les contrats à terme demandent leur échéance à la source : pas pendant les essais."""
    async def rien(_symbols):
        return {}
    monkeypatch.setattr(_contrats, "_telecharger", rien)


@pytest.fixture(autouse=True)
def _taux_sans_reseau(monkeypatch):
    """Un achat demande le taux de change du moment : ici, un euro vaut 1,10 $."""
    monkeypatch.setattr(market, "_TAUX", {"taux": {"USD": 1.1, "GBP": .85}, "source": "live", "maj": None, "lu": time.monotonic()})
