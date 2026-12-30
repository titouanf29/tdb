"""Les règles de chaque porte : une connexion continue suit celles du compte,
un refus porte son code, une visite laisse sa trace, les journaux ne gardent
qu'un code d'erreur, un symbole finit où il finit."""

import asyncio
import secrets

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from api.database import execute_query, execute_write
from api.routes import _llm, _prices, ai_assistant, analysis, price_alerts
from main import app

MDP = "Bonjour2026"


def _ip():
    return {"X-Forwarded-For": "10." + ".".join(str(secrets.randbelow(250)) for _ in range(3))}


def _compte(c):
    r = c.post("/api/auth/register", headers=_ip(), json={
        "email": f"porte_{secrets.token_hex(8)}@example.com", "password": MDP, "first_name": "Zoé"})
    assert r.status_code == 201, r.text
    return r.json()["user"]["id"], r.json()["access_token"]


@pytest.fixture
def faux_cours(monkeypatch):
    async def cours(symboles):
        return {s: {"price": 100.0, "change": 1.0} for s in symboles}
    monkeypatch.setattr(_prices, "fetch_prices", cours)


def _ecoute(c, jeton, chemin="/ws/prices/AAPL"):
    """Ce que reçoit cette connexion, ou None si la porte est fermée."""
    try:
        with c.websocket_connect(f"{chemin}?token={jeton}") as ws:
            return ws.receive_json()
    except WebSocketDisconnect as e:
        assert e.code == 4401
        return None


def test_un_compte_ouvert_ecoute_les_cours(faux_cours):
    with TestClient(app) as c:
        uid, jeton = _compte(c)
        assert _ecoute(c, jeton)["data"]["AAPL"]["price"] == 100.0
        assert _ecoute(c, jeton, f"/ws/portfolio/{uid}")["type"] == "portfolio"


def test_un_compte_suspendu_n_entend_plus_rien(faux_cours):
    with TestClient(app) as c:
        uid, jeton = _compte(c)
        c.portal.call(execute_write,
                      "UPDATE web_users SET is_active = 0, suspendu_le = ?, suspendu_motif = ? WHERE id = ?",
                      ("2026-12-24T10:00:00+00:00", "Essai", uid))
        assert _ecoute(c, jeton) is None
        assert _ecoute(c, jeton, f"/ws/portfolio/{uid}") is None
        assert _ecoute(c, jeton, f"/ws/alerts/{uid}") is None


def test_un_jeton_d_avant_le_mot_de_passe_n_entend_plus_rien(faux_cours):
    with TestClient(app) as c:
        uid, jeton = _compte(c)
        c.portal.call(execute_write, "UPDATE web_users SET password_changed_at = ? WHERE id = ?",
                      ("2026-12-24T10:00:00+00:00", uid))
        assert _ecoute(c, jeton) is None


def test_un_faux_jeton_reste_dehors(faux_cours):
    with TestClient(app) as c:
        for faux in ("", "a.b.c", "x" * 40):
            assert _ecoute(c, faux) is None


def test_le_refus_d_un_compte_suspendu_porte_son_code():
    with TestClient(app) as c:
        uid, jeton = _compte(c)
        c.portal.call(execute_write,
                      "UPDATE web_users SET is_active = 0, suspendu_le = ?, suspendu_motif = ? WHERE id = ?",
                      ("2026-12-24T10:00:00+00:00", "Essai", uid))
        r = c.get("/api/wallet/balance", headers={"Authorization": f"Bearer {jeton}", **_ip()})
        assert r.status_code == 403
        assert r.json()["code"] == "suspendu" and r.headers["X-Code"] == "suspendu"
        assert "Essai" in r.json()["detail"]


def test_ouvrir_le_site_laisse_la_trace_du_jour():
    # Sans elle, « revenu le lendemain » s'effaçait à la visite d'après.
    with TestClient(app) as c:
        uid, jeton = _compte(c)
        c.portal.call(execute_write, "UPDATE web_users SET last_active = NULL WHERE id = ?", (uid,))
        for _ in range(3):
            assert c.get("/api/auth/me", headers={"Authorization": f"Bearer {jeton}", **_ip()}).status_code == 200
        n = c.portal.call(execute_query, "SELECT type FROM evenements WHERE user_id = ? AND type = 'visite'", (uid,))
        assert len(n) == 1


def test_les_journaux_ne_repetent_pas_ce_que_dit_l_ia(monkeypatch, capsys):
    secret = "Vous me dites avoir perdu votre salaire au casino"

    class Refus:
        status_code = 400
        text = '{"error":{"code":"json_validate_failed","message":"non","failed_generation":"%s"}}' % secret

    class Client:
        def __init__(self, **k): pass
        async def __aenter__(self): return self
        async def __aexit__(self, *a): return False
        async def post(self, *a, **k): return Refus()

    async def modele(_): return "un-modele"
    monkeypatch.setattr(_llm.httpx, "AsyncClient", Client)
    monkeypatch.setattr(_llm, "resolve_model", modele)
    monkeypatch.setattr(_llm, "api_key", lambda _: "clé")
    monkeypatch.setattr(_llm, "configured_providers", lambda: list(_llm.PROVIDERS))
    with pytest.raises(_llm.LLMUnavailable) as e:
        asyncio.run(_llm.llm_chat([{"role": "user", "content": "bonjour"}]))
    sortie = capsys.readouterr().out
    assert secret not in sortie and secret not in str(e.value)
    assert "json_validate_failed" in sortie


@pytest.mark.parametrize("corps, code", [
    ('{"error":{"code":"rate_limit_exceeded"}}', "rate_limit_exceeded"),
    ('{"error":{"type":"invalid_request_error"}}', "invalid_request_error"),
    ('{"error":{"code":"une phrase entière"}}', ""), ('{"error":"texte"}', ""), ("<html>", ""), ("[1]", ""), ("", "")])
def test_le_code_d_une_erreur(corps, code):
    assert _llm.code_d_erreur(corps) == code


@pytest.mark.parametrize("module", [ai_assistant, analysis, price_alerts])
def test_un_symbole_finit_ou_il_finit(module):
    assert module._SYMBOL_RE.match("AAPL")
    assert not module._SYMBOL_RE.match("AAPL\n")
