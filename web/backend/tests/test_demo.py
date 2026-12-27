"""La démo de l'accueil : la vraie analyse, traduite, gardée, et jamais un écran vide."""

import re
import time

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import demo
from api.services import tableau

client = TestClient(app)

ANALYSE = {
    "price": {"current": 343.18, "change": -1.27},
    "score": {"total": 41.0, "trend": 79, "momentum": 50, "volume": 58},
    "volatility_context": {"percentile": 16.0},
    "factor_directions": {"trend": 0.58, "momentum": 0.0, "flow": 0.16},
    "indicators": {"rsi": {"value": 56.7}},
    "market_context": {"regime": "NEUTRAL"},
    "levels": {"support": 325.81, "resistance": 351.73},
    "nimbo": {"propose": False},
}


def test_traduction():
    d = demo.traduire("apple", ANALYSE, [300.0, 320.0, 343.18])
    assert d["price"] == "343,18 $" and d["direction"] == "Neutre" and d["score"] == 41
    assert d["reasons"][0] == "La tendance de fond est orientée à la hausse."
    assert "pas assez net" in d["reasons"][-1]
    assert d["risk"] == "Faible"
    assert {"label": "Plan proposé", "value": "Aucun aujourd'hui"} in d["advanced"]
    assert not any("—" in r for r in d["reasons"])


def test_route_et_cache(monkeypatch):
    appels = []

    async def fausse_analyse(**k):
        appels.append(k["symbol"])
        assert k["current_user"] is None and k["request"].headers.get("x-nimbo-scanner")
        return ANALYSE

    async def faux_cours(symbole, period, interval):
        return pd.DataFrame({"Close": [1.0, 2.0, 3.0]})

    async def faux_signes(symboles):
        return {"signes": {s: "+++++0+-++.+" for s in symboles}, "maj": None}

    monkeypatch.setattr(demo.analysis.analyze_asset, "__wrapped__", fausse_analyse)
    monkeypatch.setattr(demo, "fetch_ohlcv", faux_cours)
    monkeypatch.setattr(tableau, "des_signes", faux_signes)
    monkeypatch.setattr(tableau, "_LIGNES", {})
    demo._cache.pop("tesla", None)
    r1 = client.get("/api/demo/tesla").json()
    r2 = client.get("/api/demo/tesla").json()
    # Le dernier point de la courbe est le prix affiché en haut de la page.
    assert r1["name"] == "Tesla" and r1["series"] == [1.0, 2.0, 343.18] and r1["analyse_a"]
    assert r2 == r1 and appels == ["TSLA"]
    assert client.get("/api/demo/inconnu").status_code == 404
    # Le score de Nord : ses douze signes, son marché, et ce à quoi il se compare.
    assert (r1["signes"], r1["monde"], r1["repere"]) == ("+++++0+-++.+", "usa", "S&P 500")
    # L'analyse se garde ; le score suit celui que montrent les autres pages.
    monkeypatch.setattr(tableau, "_LIGNES", {"TSLA": {"prix": 343.0, "jour": 0.1, "seance": 1798070400000, "lu": time.time(), "vif": False, "signes": "-----0-+--.-"}})
    assert client.get("/api/demo/tesla").json() == {**r1, "signes": "-----0-+--.-"} and appels == ["TSLA"]


def test_sans_signes_la_page_reste_servie(monkeypatch):
    async def analyse(**k):
        return ANALYSE

    async def cours(symbole, period, interval):
        return pd.DataFrame({"Close": [1.0, 2.0]})

    async def panne(symboles):
        raise RuntimeError("source muette")

    monkeypatch.setattr(demo.analysis.analyze_asset, "__wrapped__", analyse)
    monkeypatch.setattr(demo, "fetch_ohlcv", cours)
    monkeypatch.setattr(tableau, "des_signes", panne)
    monkeypatch.setattr(tableau, "_LIGNES", {})
    demo._cache.pop("eur-usd", None)
    r = client.get("/api/demo/eur-usd")
    demo._cache.pop("eur-usd", None)
    assert r.status_code == 200 and r.json()["signes"] is None and r.json()["repere"] is None and r.json()["reasons"]


def test_la_liste_des_pages_publiques():
    r = client.get("/api/demo").json()
    ids = [a["id"] for a in r]
    assert ids[:5] == ["or", "apple", "bitcoin", "tesla", "sp500"] and all(a["demo"] for a in r[:5])
    assert {"lvmh", "cac40", "eur-usd"} <= set(ids) and len(ids) == len(set(ids))


def test_la_liste_donne_le_prix_la_seance_et_le_score(monkeypatch):
    monkeypatch.setattr(tableau, "_LIGNES", {
        "NVDA": {"prix": 141.83, "jour": 0.72, "seance": 1798070400000, "lu": time.time(), "vif": False, "signes": "++++++0+++-+"},
        "EURUSD=X": {"prix": 1.07158, "jour": None, "seance": 1798156800000, "lu": time.time(), "vif": True},
        "TSLA": {"prix": 400.0, "jour": 1.0, "seance": 1798070400000, "lu": time.time() - 7 * 86400, "vif": False}})
    r = {a["id"]: a for a in client.get("/api/demo").json()}
    assert r["nvidia"] == {"id": "nvidia", "nom": "Nvidia", "symbole": "NVDA", "categorie": "Actions américaines", "demo": False,
                           "prix": "141,83 $", "jour": 0.72, "seance": "2026-12-24", "signes": "++++++0+++-+"}
    assert r["eur-usd"]["prix"] == "1,0716" and r["eur-usd"]["jour"] is None and "signes" not in r["eur-usd"]
    # Jamais lu, ou lu il y a trop longtemps : le nom seul, plutôt qu'un prix d'une autre semaine.
    assert "prix" not in r["apple"] and "prix" not in r["tesla"]
    assert {"usa", "devises"} <= set(tableau._VUS)


def test_chaque_actif_se_dit_dans_une_phrase():
    for ident in demo.ACTIFS:
        d = demo.traduire(ident, ANALYSE, [1.0, 2.0], ["2026-12-23", "2026-12-24"])
        phrase = f"{d['dit']} est {d['presentation']}."
        assert re.search(r" est (l'|le |la |un |une )", phrase), phrase
        assert "(" not in d["dit"] and d["question"].startswith(("acheter ", "investir sur ")), ident
        assert d["jours"] == ["2026-12-23", "2026-12-24"]
    assert demo.traduire("or", ANALYSE, [1.0])["question"] == "acheter de l'or"
    assert demo.traduire("nvidia", ANALYSE, [1.0])["dit"] == "Nvidia"


@pytest.mark.parametrize("note,raison", [(80, "l'historique"), (62, "l'historique"), (50, "pas assez net"), (33, "penche vers la baisse"), (12, "penche vers la baisse")])
def test_le_plan_se_lit_en_francais(note, raison):
    d = demo.traduire("apple", {**ANALYSE, "score": {"total": float(note)}}, [1.0])
    assert raison in d["reasons"][-1]
    assert d["tendance"] == "hausse" and d["reasons"][0].endswith("à la hausse.")


def test_les_analyses_que_personne_n_ouvre_sont_refaites(monkeypatch):
    monkeypatch.setattr(demo, "_cache", {"apple": (time.time() - 4 * 3600, {}), "tesla": (time.time() - 60, {})})
    monkeypatch.setattr(demo, "seance_ouverte", lambda s: True)
    assert demo._a_refaire("apple") and demo._a_refaire("lvmh") and not demo._a_refaire("tesla")
    monkeypatch.setattr(demo, "seance_ouverte", lambda s: False)
    assert not demo._a_refaire("apple")


def test_un_cours_de_change_garde_quatre_decimales():
    d = demo.traduire("eur-usd", {**ANALYSE, "price": {"current": 1.08421, "change": 0.1}}, [1.08, 1.0842])
    assert d["price"] == "1,0842" and d["categorie"] == "Devises"


def test_la_direction_suit_le_plan_de_nimbo_et_pas_le_score_seul():
    rebond = {**ANALYSE, "score": {**ANALYSE["score"], "total": 62.0}, "nimbo": {"propose": False}}
    assert demo.traduire("lvmh", rebond, [1.0, 2.0])["direction"] == "Neutre"
    achat = {**rebond, "nimbo": {"propose": True, "sens": "long"}}
    assert demo.traduire("lvmh", achat, [1.0, 2.0])["direction"] == "Haussier"
