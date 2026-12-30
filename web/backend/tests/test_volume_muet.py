"""Une devise, un indice : personne ne publie leur volume. Le site ne l'invente pas."""
import asyncio

import pytest

from api.routes import _scoring
from api.routes import analysis as A
from .test_tableau import cadre, serie


def test_le_calcul_dit_quand_aucun_volume_n_est_publie():
    devise, action = serie(300, 3, prix=1.1), serie(300, 4)
    devise["v"] = None
    for b, publie in ((devise, False), (action, True)):
        d = cadre(b)
        S = _scoring.compute_score(d["High"], d["Low"], d["Close"], d["Volume"])
        assert S["has_volume"] is publie and (S["volume_ratio"] == 1 or publie)


@pytest.mark.parametrize("flux", (False, True))
def test_le_scanner_a_criteres_ne_montre_pas_un_volume_qui_n_existe_pas(monkeypatch, flux):
    devise = serie(400, 3, prix=1.1)
    devise["v"] = None
    lus = {"EURUSD=X": cadre(devise), "AAPL": cadre(serie(400, 4))}

    async def lire(symboles, **_):
        return {s: lus[s] for s in symboles if s in lus}

    async def rien(*_a, **_k):
        return {}

    async def quota(_u):
        return {"can_scan": True, "scans_today": 0, "daily_limit": 1, "remaining": 1, "is_premium": False}

    async def avis(**_k):
        return {"nimbo": {"propose": False}}

    monkeypatch.setattr(A, "resolve_universe", lambda **_: list(lus))
    monkeypatch.setattr(A, "prewarm_ohlcv", lire)
    monkeypatch.setattr(A, "fetch_prices", rien)
    monkeypatch.setattr(A, "_check_scan_limit", quota)
    monkeypatch.setattr(A, "_record_scan", rien)
    monkeypatch.setattr(A.analyze_asset, "__wrapped__", avis)

    async def lancer():
        r = await A.scan_market.__wrapped__(
            request=None, market_key="ALL", min_score=0, limit=20, opportunity_type="all", timeframe="1d",
            direction="both", zones="", places="", classes="", stream=flux, current_user={"id": 0})
        if not flux:
            return r["results"]
        lignes = [A._json.loads(x) async for x in r.body_iterator]
        assert lignes[-1]["type"] == "done"
        return lignes[-1]["results"]

    v = {x["symbol"]: x["volume_ratio"] for x in asyncio.run(lancer())}
    assert set(v) == set(lus) and v["EURUSD=X"] is None and v["AAPL"] > 0
