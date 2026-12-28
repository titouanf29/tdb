"""La stratégie active prévient quand elle se déclenche, une seule fois."""

import asyncio
import json
import time
from datetime import datetime, timezone

import pandas as pd
from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.routes import _prices, _strategie
from api.services import veille_strategies

client = TestClient(app)


def _compte():
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.44.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"strat.{n}@example.com", "password": "Bonjour2026", "username": f"strat{n % 10**7}"})
    d = r.json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}


def _historique(n=120):
    jours = pd.date_range("2026-01-01", periods=n, freq="D")
    prix = [100 + i * 0.1 for i in range(n)]
    return pd.DataFrame({"Open": prix, "High": [p + 1 for p in prix], "Low": [p - 1 for p in prix],
                         "Close": prix, "Volume": [1000] * n}, index=jours)


def _creer_strategie(uid):
    regles = json.dumps({"nom": "Rebond test", "actifs": ["AAPL"], "unite": "1d", "sens": "achat"})
    now = datetime.now(timezone.utc).isoformat()
    asyncio.run(execute_write("INSERT INTO strategies (user_id, nom, regles, active, created_at, updated_at) "
                              "VALUES (?, 'Rebond test', ?, 1, ?, ?)", (uid, regles, now, now)))
    return asyncio.run(execute_query("SELECT * FROM strategies WHERE user_id = ?", (uid,)))[0]


def _notes(h):
    return [n for n in client.get("/api/community/notifications", headers=h).json()["notifications"]
            if n["type"] == "strategie"]


def test_prevenu_le_jour_ou_les_conditions_se_reunissent(monkeypatch):
    uid, h = _compte()
    asyncio.run(veille_strategies.tour())  # crée la table au besoin
    st = _creer_strategie(uid)
    hist = _historique()

    async def faux(symbol, period="1mo", interval="1d"):
        return hist
    monkeypatch.setattr(_prices, "fetch_ohlcv", faux)

    # Réunies sur la dernière bougie seulement.
    def signal(h_, s, prix=None):
        reunies = len(h_) == len(hist)
        return {"possible": True, "reunies": reunies, "conditions": [], "manquantes": 0 if reunies else 1,
                "plan": {"direction": "LONG", "entree": 111.9, "stop": 108.0, "objectif": 119.7, "rr": 2}}
    monkeypatch.setattr(_strategie, "signal_du_jour", signal)

    asyncio.run(veille_strategies.verifier_une(st))
    asyncio.run(veille_strategies.verifier_une(st))   # deuxième passage : rien de plus
    n = _notes(h)
    assert len(n) == 1
    assert "Rebond test" in n[0]["title"] and "stop 108,00 $, objectif 119,70 $" in n[0]["message"].replace("\u00a0", " ")


def test_rien_si_les_conditions_l_etaient_deja(monkeypatch):
    uid, h = _compte()
    asyncio.run(veille_strategies.tour())
    st = _creer_strategie(uid)
    hist = _historique()

    async def faux(symbol, period="1mo", interval="1d"):
        return hist
    monkeypatch.setattr(_prices, "fetch_ohlcv", faux)
    monkeypatch.setattr(_strategie, "signal_du_jour",
                        lambda h_, s, prix=None: {"possible": True, "reunies": True, "conditions": [], "plan": None})
    asyncio.run(veille_strategies.verifier_une(st))
    assert _notes(h) == []


def _garder(h, **plus):
    """Une stratégie de l'atelier, surveillée."""
    o = {"sens": "achat", "lien": "toutes", "bougie": "j", "stop": 2, "suit": False, "but": 2, "duree": 40,
         "sortie": None, "risque": 1, "versions": 1, "monde": "usa", "actifs": ["aapl"], "nom": "Mon guet",
         "conditions": [{"k": "tendance", "sens": "sur", "n": 20}, {"k": "volume", "x": 5}],
         "veille": True, **plus}
    return client.post("/api/strategies", headers=h, json={"origine": o}).json()["strategie"]


def _passage(monkeypatch, sid, hist):
    vus = []

    async def faux(symbol, period="1mo", interval="1d"):
        vus.append((symbol, interval))
        return hist
    monkeypatch.setattr(_prices, "fetch_ohlcv", faux)
    asyncio.run(veille_strategies.verifier_une(
        asyncio.run(execute_query("SELECT * FROM strategies WHERE id = ?", (sid,)))[0]))
    return vus


def _repasse_au_dessus():
    """Une longue baisse, puis un bond le dernier jour : le prix repasse
    au-dessus de sa moyenne simple de vingt jours."""
    h = _historique()
    prix = [200 - i * 0.5 for i in range(len(h) - 1)] + [152.0]
    h["Open"] = h["Close"] = prix
    h["High"], h["Low"] = [p + 1 for p in prix], [p - 1 for p in prix]
    return h


def test_une_seule_condition_suffit_a_prevenir(monkeypatch):
    hist = _repasse_au_dessus()
    _, h = _compte()
    _passage(monkeypatch, _garder(h)["id"], hist)
    assert _notes(h) == []            # il en faut deux, une seule est vraie
    _, h = _compte()
    s = _garder(h, lien="une")
    for _ in range(2):
        assert _passage(monkeypatch, s["id"], hist) == [("AAPL", "1d")]
    n = _notes(h)
    assert len(n) == 1 and n[0]["message"].startswith("Une de vos conditions est vraie") and "objectif" in n[0]["message"]


def test_la_veille_lit_la_moyenne_de_l_atelier(monkeypatch):
    """Un jour où la moyenne simple et l'exponentielle ne disent pas pareil."""
    hist = _repasse_au_dessus()
    prix = float(hist["Close"].iloc[-1])
    # entre les deux moyennes : seule la simple est encore au-dessus du prix
    expo = float(hist["Close"].ewm(span=20, adjust=False).mean().iloc[-1])
    simple = float(hist["Close"].tail(20).mean())
    assert expo < prix and simple < prix
    milieu = (float(hist["Close"].iloc[:-1].ewm(span=20, adjust=False).mean().iloc[-1])
              + float(hist["Close"].iloc[-20:-1].mean())) / 2
    for col, ecart in (("Open", 0), ("Close", 0), ("High", 1), ("Low", -1)):
        hist.loc[hist.index[-1], col] = milieu + ecart
    atelier = {"type": "tendance_ma", "periode": 20, "position": "dessus", "moyenne": "simple"}
    avant = {k: v for k, v in atelier.items() if k != "moyenne"}
    dits = [_strategie.signal_du_jour(hist, _strategie.normaliser({"conditions": [c], "actifs": ["AAPL"]}))["reunies"]
            for c in (atelier, avant)]
    assert dits[0] != dits[1]
    _, h = _compte()
    _passage(monkeypatch, _garder(h, conditions=[{"k": "tendance", "sens": "sur", "n": 20}])["id"], hist)
    assert bool(_notes(h)) is dits[0]


def test_sans_objectif_et_rythme_rapide(monkeypatch):
    hist = _repasse_au_dessus()
    _, h = _compte()
    s = _garder(h, lien="une", but=20, suit=True)
    _passage(monkeypatch, s["id"], hist)
    n = _notes(h)
    assert len(n) == 1 and "stop" in n[0]["message"] and "objectif" not in n[0]["message"]
    # une ligne rapide laissée active par erreur ne demande même pas un cours
    _, h = _compte()
    s = _garder(h, lien="une", bougie="m", duree=20)
    asyncio.run(execute_write("UPDATE strategies SET active = 1 WHERE id = ?", (s["id"],)))
    assert s["active"] is False and _passage(monkeypatch, s["id"], hist) == [] and _notes(h) == []


def test_une_semaine_deja_declenchee_ne_previent_pas_faute_d_histoire(monkeypatch):
    """Soixante semaines tout juste : celle d'avant ne se lit pas, on ne sait pas si le signal est neuf."""
    h_ = _historique(60 * 7)
    h_.index = pd.date_range("2025-01-06", periods=len(h_), freq="D")   # un lundi
    _, h = _compte()
    s = _garder(h, bougie="s", conditions=[{"k": "tendance", "sens": "sur", "n": 20}])
    assert _passage(monkeypatch, s["id"], h_) == [("AAPL", "1d")] and _notes(h) == []
