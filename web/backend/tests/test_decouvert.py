"""La vente à découvert depuis l'espace : elle gagne quand le prix baisse, et ne perd jamais plus que sa mise."""
import pytest

from api.routes import wallet as W
from tests.test_espace_argent import acheter, base, client, cle, compte, cours, pf, sorties, vendre  # noqa: F401
from tests.test_frais import reglages


def decouvrir(h, attendu=200, **k):
    r = client.post("/api/espace/decouvert", headers=h, json={"symbol": "BTC-USD", "montant": 1000, "cle": cle(), **k})
    assert r.status_code == attendu, r.text
    return r.json()


def racheter(h, attendu=200, **k):
    r = client.post("/api/espace/racheter", headers=h, json={"symbol": "BTC-USD", "cle": cle(), **k})
    assert r.status_code == attendu, r.text
    return r.json()


def la(lignes, sens="SHORT"):
    return next(x for x in lignes if x["sens"] == sens)


# ── Ouvrir ───────────────────────────────────────────────────────────────────

def test_une_vente_a_decouvert_gagne_quand_le_prix_baisse(cours):
    h, uid = compte()
    r = decouvrir(h, stop=110, objectif=80)
    x = r["ligne"]
    assert r["ok"] and r["prix"] == 100 and r["frais"] == 1.0 and r["portefeuille"]["especes"] == 8999.0
    assert (x["mise"], x["px"], x["stop"], x["objectif"], x["sens"], x["levier"], x["simple"], x["decouvert"], x["liquidation"]) == \
        (1000, 100, 110, 80, "SHORT", 1, False, True, 200)
    assert x["quantite"] is None or x["quantite"] > 0
    cours["BTC-USD"] = (90.0, -10.0)
    x = pf(h)["lignes"][0]
    assert (x["valeur"], x["gain"]) == (1100.0, 99.0)          # 100 € de gagnés, 1 € de frais payé
    cours["BTC-USD"] = (105.0, 5.0)
    assert pf(h)["lignes"][0]["gain"] == -51.0
    # Le journal garde le sens de ce qui a été ouvert.
    assert base("SELECT direction FROM trading_journal WHERE user_id = ?", f"web_{uid}")[0]["direction"] == "SHORT"


def test_pas_de_taxe_d_achat_a_la_vente(cours):
    cours["MC.PA"] = (400.0, 0.0)
    h, _ = compte()
    assert acheter(h, symbol="MC.PA")["taxe"] == 4.0
    r = decouvrir(h, symbol="MC.PA")
    assert r["taxe"] == 0 and r["ligne"]["taxe"] == 0 and r["ligne"]["taxe_rendue"] == 0


@pytest.mark.parametrize("corps, code, dit", [
    ({"stop": 100}, "niveau", "au-dessus"), ({"stop": 90}, "niveau", "au-dessus"), ({"stop": 200}, "niveau", "trop loin"),
    ({"objectif": 100}, "niveau", "sous"), ({"objectif": 120}, "niveau", "sous"), ({"montant": 9}, "montant", "vente à découvert"),
    ({"montant": 50_000}, "solde", ""), ({"symbol": "MSFT"}, "prix", ""), ({"cle": "court"}, "cle", "")])
def test_les_refus(cours, corps, code, dit):
    h, uid = compte()
    r = decouvrir(h, 400, **corps)
    assert r["code"] == code and dit in r["detail"] and "—" not in r["detail"]
    assert pf(h)["especes"] == 10000 and base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}") == []


def test_deux_ventes_se_regroupent(cours):
    h, uid = compte()
    decouvrir(h, stop=110)
    cours["BTC-USD"] = (80.0, 0.0)
    x = decouvrir(h, montant=400)["ligne"]
    assert x["mise"] == 1400 and len(x["ids"]) == 2 and x["px"] == pytest.approx(1400 / (10 + 5))
    assert x["stop"] == 110 and x["liquidation"] == 160       # la première ligne à tout perdre
    # La façade recompte la valeur avec le prix moyen : mise × (1 − (prix ÷ px − 1)).
    assert x["valeur"] == pytest.approx(1400 * (1 - (80 / x["px"] - 1)), abs=.01)
    assert {p["stop_loss"] for p in base("SELECT * FROM positions WHERE user_id = ?", f"web_{uid}")} == {110}


def test_un_achat_et_une_vente_sur_le_meme_actif_ne_se_melangent_pas(cours):
    h, _ = compte()
    acheter(h, stop=90, objectif=150)
    decouvrir(h, montant=500, stop=120)
    l = pf(h)["lignes"]
    assert len(l) == 2 and (la(l, "LONG")["stop"], la(l)["stop"]) == (90, 120)
    # Chaque geste ne touche que sa ligne.
    r = sorties(h, sens="SHORT", stop=130, objectif=70)
    assert (r["ligne"]["sens"], r["ligne"]["stop"], r["ligne"]["objectif"]) == ("SHORT", 130, 70)
    assert (la(pf(h)["lignes"], "LONG")["stop"], la(pf(h)["lignes"], "LONG")["objectif"]) == (90, 150)
    assert [x["sens"] for x in vendre(h)["portefeuille"]["lignes"]] == ["SHORT"]
    vendre(h, 404)
    assert racheter(h)["portefeuille"]["lignes"] == []
    assert "vente à découvert" in racheter(h, 404)["detail"]


def test_le_stop_d_une_vente_se_regle_de_l_autre_cote(cours):
    h, _ = compte()
    decouvrir(h, stop=110)
    cours["BTC-USD"] = (60.0, 0.0)
    assert sorties(h, sens="SHORT", stop=80)["ligne"]["stop"] == 80      # sous le prix de vente : il protège un gain
    assert sorties(h, 400, sens="SHORT", stop=55)["code"] == "niveau"
    assert sorties(h, 400, sens="SHORT", stop=200)["code"] == "niveau"   # à 200, tout serait perdu
    assert sorties(h, sens="SHORT", stop=150)["ligne"]["stop"] == 150
    assert sorties(h, 400, sens="SHORT", objectif=70)["code"] == "niveau"
    assert sorties(h, sens="SHORT", stop=None)["ligne"]["stop"] is None
    assert sorties(h, 404, stop=50)["code"] == "ligne"                   # pas d'achat
    assert sorties(h, 400, sens="BAS", stop=80)["code"] == "sens"


# ── Fermer ───────────────────────────────────────────────────────────────────

def test_racheter_tout_ou_une_partie(cours):
    h, uid = compte()
    decouvrir(h, stop=110, objectif=50)
    cours["BTC-USD"] = (80.0, 0.0)
    r = racheter(h, part=.5)
    assert r["partielle"] and r["gain"] == pytest.approx(100 - .5 - .5) and r["recu"] == pytest.approx(600 - .5)
    x = la(r["portefeuille"]["lignes"])
    assert (x["mise"], x["px"], x["stop"], x["objectif"]) == (500, 100, 110, 50)
    r = racheter(h)
    p = r["portefeuille"]
    assert not r["partielle"] and p["lignes"] == [] and p["especes"] == p["total"] == pytest.approx(10000 + 200 - 2)
    assert [f["sens"] for f in p["fermees"]] == ["SHORT", "SHORT"]


def test_le_stop_et_l_objectif_ferment_a_leur_niveau(cours):
    h, uid = compte()
    decouvrir(h, stop=110)
    cours["BTC-USD"] = (130.0, 30.0)
    f = pf(h)["fermees"][0]
    assert (f["raison"], f["sens"], f["gain"]) == ("stop", "SHORT", pytest.approx(-102))
    cours["BTC-USD"] = (100.0, 0.0)
    decouvrir(h, objectif=75)
    cours["BTC-USD"] = (70.0, 0.0)
    f = pf(h)["fermees"][0]
    assert (f["raison"], f["gain"]) == ("objectif", pytest.approx(248))


def test_quand_le_prix_a_double_la_ligne_se_ferme_et_ne_perd_que_sa_mise(cours):
    h, uid = compte()
    decouvrir(h)
    cours["BTC-USD"] = (350.0, 250.0)
    p = pf(h)
    f = p["fermees"][0]
    assert p["lignes"] == [] and (f["raison"], f["gain"]) == ("liquidation", -1001.0) and p["especes"] == 8999.0
    dit = [n for n in client.get("/api/community/notifications", headers=h).json()["notifications"] if n["type"] == "position_closed"][0]
    assert dit["title"] == "Bitcoin : position liquidée" and "a doublé" in dit["message"] and "levier" not in dit["message"].lower()
    # Le prix revient : une ligne fermée ne reprend pas de valeur.
    cours["BTC-USD"] = (100.0, 0.0)
    assert pf(h)["total"] == 8999.0
    assert W.prix_de_liquidation(100, "LONG", 1) is None and W.prix_de_liquidation(100, "SHORT", 1) == 200


# ── Une seule fois ───────────────────────────────────────────────────────────

def test_la_meme_cle_n_ouvre_et_ne_ferme_qu_une_fois(cours):
    h, uid = compte()
    k = cle()
    a, b = decouvrir(h, cle=k), decouvrir(h, cle=k)
    assert a == b and len(base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")) == 1
    acheter(h, 409, cle=k)                                      # la clé d'une vente ne sert pas à un achat
    k = cle()
    a, b = racheter(h, cle=k), racheter(h, cle=k)
    assert a == b and pf(h)["especes"] == 9998.0
    vendre(h, 409, cle=k)


def test_le_montant_fixe_d_un_courtier_se_paie_une_fois_par_rachat(cours):
    h, _ = compte()
    reglages(h, broker="trade_republic", order_fee="1")
    for _ in range(3):
        decouvrir(h, montant=500)
    x = la(pf(h)["lignes"])
    assert (x["frais"], x["frais_vente"], x["frais_fixe"]) == (3.0, 1.0, 1.0)
    # Un achat du même actif, lui, est un autre ordre.
    acheter(h, montant=500)
    assert racheter(h)["frais"] == 1.0 and vendre(h)["frais"] == 1.0


def test_un_levier_reste_un_ordre_avance(cours):
    h, _ = compte()
    r = client.post("/api/wallet/positions/open", headers=h, json={
        "symbol": "BTC-USD", "amount": 100, "instrument": "cfd", "direction": "SHORT", "leverage": 5})
    assert r.status_code == 200, r.text
    x, = pf(h)["lignes"]
    assert (x["simple"], x["decouvert"], x["liquidation"]) == (False, False, pytest.approx(120))
    racheter(h, 404)
