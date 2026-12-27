"""La taxe d'achat, les vrais titres, et la vente d'une partie : l'argent se conserve au centime."""
import asyncio
import time
from datetime import datetime, timedelta, timezone

import pytest

from api.database import execute_write
from api.routes import _frais as F
from api.routes import wallet as W
from tests.test_espace_argent import acheter, base, client, cle, compte, cours, ecrire, pf, sorties, vendre  # noqa: F401
from tests.test_frais import reglages

HIER = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()


@pytest.fixture
def marche(cours):
    cours.update({"MC.PA": (400.0, 0.0), "AIR.PA": (150.0, 0.0), "GC=F": (2000.0, 0.0), "^FCHI": (8000.0, 0.0),
                  "ZW=F": (550.0, 0.0), "EURUSD=X": (1.1, 0.0)})
    return cours


def positions(uid, statut="open"):
    return base("SELECT * FROM positions WHERE user_id = ? AND status = ? ORDER BY id", f"web_{uid}", statut)


def vieillir(uid):
    """La position et sa ligne au journal portent la même heure : c'est elle qui les relie à la vente."""
    ecrire("UPDATE positions SET created_at = ? WHERE user_id = ?", HIER, f"web_{uid}")
    ecrire("UPDATE trading_journal SET entry_time = ? WHERE user_id = ?", HIER, f"web_{uid}")


def fermer(h, pid, attendu=200, **k):
    r = client.post("/api/wallet/positions/close", headers=h, json={"position_id": pid, **k})
    assert r.status_code == attendu, r.text
    return r.json()


# ── La taxe ──────────────────────────────────────────────────────────────────

def test_qui_paie_la_taxe():
    assert F.taxe_sur("MC.PA", 1000) == 4.0 and F.taxe_sur("mc.pa", 12.5) == 0.05
    for symbole in ("AIR.PA", "ERF.PA", "STMPA.PA", "SAP.DE", "AAPL", "BTC-USD", "^FCHI"):
        assert F.taxe_sur(symbole, 1000) == 0
    assert F.taxe_sur("MC.PA", 1000, "SHORT") == F.taxe_sur("MC.PA", 1000, levier=5) == F.taxe_sur("MC.PA", 1000, instrument="turbo") == 0


def test_la_taxe_se_paie_a_l_achat_et_reste_due(marche):
    h, uid = compte()
    r = acheter(h, symbol="MC.PA")
    assert (r["frais"], r["taxe"]) == (1.0, 4.0)
    p, x = r["portefeuille"], r["ligne"]
    assert p["especes"] == 8995.0 and p["total"] == 9995.0
    assert (x["gain"], x["frais"], x["taxe"], x["frais_vente"], x["frais_fixe"], x["taxe_rendue"]) == (-5.0, 5.0, 4.0, 1.0, 0, 4.0)
    vieillir(uid)
    x = pf(h)["lignes"][0]
    assert (x["gain"], x["taxe"], x["taxe_rendue"]) == (-5.0, 4.0, 0)
    v = vendre(h, symbol="MC.PA")
    assert (v["recu"], v["gain"], v["frais"], v["taxe_rendue"]) == (999.0, -6.0, 1.0, 0.0)
    assert v["portefeuille"]["especes"] == 9994.0
    q, = positions(uid, "closed")
    assert q["frais_payes"] == 6.0 and q["realized_pnl"] == -6.0
    note = base("SELECT pre_trade_notes, post_trade_notes FROM trading_journal WHERE user_id = ?", f"web_{uid}")[0]
    assert "taxe à l'achat comprise (4,00 €)" in note["pre_trade_notes"]
    assert "les frais et la taxe à l'achat, 6,00 €" in note["post_trade_notes"]


@pytest.mark.parametrize("route", ["bouton", "ancienne page", "stop"])
def test_revendu_le_jour_meme_la_taxe_est_rendue(marche, route):
    h, uid = compte()
    acheter(h, symbol="MC.PA", stop=390)
    if route == "bouton":
        v = vendre(h, symbol="MC.PA")
        assert (v["recu"], v["gain"], v["taxe_rendue"]) == (1003.0, -2.0, 4.0)
    elif route == "ancienne page":
        v = fermer(h, positions(uid)[0]["id"])
        assert (v["realized_pnl"], v["frais"], v["taxe_rendue"]) == (-2.0, 2.0, 4.0)
        assert "taxe" not in v["review"]["pre_trade_notes"]
    else:
        marche["MC.PA"] = (380.0, -5.0)
        assert pf(h)["fermees"][0]["gain"] == pytest.approx(-27.0)      # 25 € de baisse, 2 € de frais
    q, = positions(uid, "closed")
    assert q["frais_payes"] == pytest.approx(2.0)
    assert pf(h)["especes"] == pytest.approx(10_000 + q["realized_pnl"])


def test_la_taxe_compte_dans_ce_qu_il_faut_avoir(marche):
    h, _ = compte()
    r = client.post("/api/espace/acheter", headers=h, json={"symbol": "MC.PA", "montant": 9960, "cle": cle()})
    assert r.status_code == 400 and "dont 49,80 € de frais et de taxe" in r.json()["detail"]
    assert acheter(h, symbol="MC.PA", montant=9950)["portefeuille"]["especes"] == pytest.approx(10_000 - 9950 - 9.95 - 39.8)
    h, _ = compte()
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "MC.PA", "direction": "LONG", "amount": 1000,
                                                                   "leverage": 1, "instrument": "cfd"}).json()
    assert (r["frais"], r["taxe"], r["new_balance"]) == (1.0, 4.0, 8995.0)
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "MC.PA", "direction": "LONG", "amount": 1000,
                                                                   "leverage": 2, "instrument": "cfd"}).json()
    assert (r["frais"], r["taxe"]) == (2.0, 0.0)


def test_la_courbe_et_le_jour_comptent_la_taxe(marche):
    h, uid = compte()
    acheter(h, symbol="MC.PA")
    p = pf(h)
    assert p["matin"] == 10_000.0 and p["total"] == 9995.0
    vendre(h, symbol="MC.PA")
    p = pf(h)
    assert p["matin"] == 10_000.0 and p["total"] == 9998.0 and p["realise"] == -2.0


def test_l_annulation_de_l_administrateur_rend_aussi_la_taxe(marche):
    h, uid = compte()
    acheter(h, symbol="MC.PA")
    p, = positions(uid)
    from api.routes import admin

    async def annuler():
        await admin.force_close_position(p["id"], {"id": uid, "is_admin": True})
    asyncio.run(annuler())
    assert pf(h)["especes"] == 10_000.0


# ── Les vrais titres ─────────────────────────────────────────────────────────

@pytest.mark.parametrize("symbole, attendu", [
    ("AAPL", 1000 * 1.1 / 200),      # des dollars
    ("MC.PA", 1000 / 400),           # des euros
    ("GC=F", 1000 * 1.1 / 2000),     # des onces
    ("ZW=F", 1000 * 1.1 / 5.5),      # des boisseaux, cotés en cents
    ("BTC-USD", 1000 * 1.1 / 100),
])
def test_le_vrai_nombre_de_titres(marche, symbole, attendu):
    h, uid = compte()
    x = acheter(h, symbol=symbole)["ligne"]
    assert x["quantite"] == pytest.approx(attendu)
    d = client.get("/api/wallet/positions?status=open", headers=h).json()["positions"][0]
    assert d["titres"] == pytest.approx(attendu)
    # Le gain, lui, ne dépend pas du change : +10 % sur 1 000 €.
    prix = marche[symbole][0]
    marche[symbole] = (prix * 1.1, 10.0)
    assert pf(h)["lignes"][0]["gain"] == pytest.approx(100 - x["frais"], abs=.01)


@pytest.mark.parametrize("symbole", ["AAPL", "MC.PA", "ZW=F", "AZN.L"])
def test_le_ticket_annonce_les_titres_qu_on_aura(marche, symbole):
    """`par_euro`, rendu avec le cours, donne avant l'achat le nombre que la position portera après."""
    marche["AZN.L"] = (12_000.0, 0.0)                                    # coté en pence
    h, uid = compte()
    d = client.get(f"/api/market/quote/{symbole}", headers=h).json()
    prevu = 1000 * d["par_euro"] / d["price"]
    acheter(h, symbol=symbole)
    p = client.get("/api/wallet/positions?status=open", headers=h).json()["positions"][0]
    assert p["titres"] == pytest.approx(prevu)


def test_la_page_des_positions_sait_si_la_taxe_est_rendue(marche):
    h, uid = compte()
    acheter(h, symbol="MC.PA")
    lire = lambda: client.get("/api/wallet/positions?status=open", headers=h).json()["positions"][0]["taxe_rendue"]
    assert lire() == 4.0
    vieillir(uid)
    assert lire() == 0


def test_une_position_d_avant_prend_le_taux_du_moment(marche, monkeypatch):
    h, uid = compte()
    acheter(h, symbol="AAPL")
    ecrire("UPDATE positions SET taux_change = NULL WHERE user_id = ?", f"web_{uid}")
    assert pf(h)["lignes"][0]["quantite"] == pytest.approx(5.5)
    from api.routes import market
    monkeypatch.setattr(market, "_TAUX", {"taux": {}, "source": "live", "maj": None, "lu": time.monotonic()})
    assert pf(h)["lignes"][0]["quantite"] is None                       # inconnu : jamais un nombre inventé


# ── Vendre une partie ────────────────────────────────────────────────────────

@pytest.mark.parametrize("part", [.25, .5, .75, 1 / 3])
def test_vendre_une_part_puis_le_reste_revient_au_meme(marche, part):
    """Le même prix du début à la fin : en deux fois ou d'un coup, il reste la même somme."""
    fins = []
    for parts in ([part, None], [None]):
        h, uid = compte()
        acheter(h, symbol="MC.PA", montant=1234.56, stop=300)
        vieillir(uid)
        marche["MC.PA"] = (460.0, 0.0)
        gains = []
        for k in parts:
            v = vendre(h, symbol="MC.PA", **({"part": k} if k else {}))
            gains.append(v["gain"])
            assert v["partielle"] is bool(k)
        fins.append((v["portefeuille"]["especes"], sum(gains)))
        assert v["portefeuille"]["lignes"] == []
        marche["MC.PA"] = (400.0, 0.0)
    assert fins[0][0] == pytest.approx(fins[1][0], abs=.02) and fins[0][1] == pytest.approx(fins[1][1], abs=.02)


def test_ce_qui_reste_garde_son_prix_et_ses_sorties(marche):
    h, uid = compte()
    acheter(h, stop=80, objectif=150)
    marche["BTC-USD"] = (120.0, 20.0)
    acheter(h, montant=600, stop=90, objectif=160)
    avant = pf(h)["lignes"][0]
    v = vendre(h, part=.5)
    x, = v["portefeuille"]["lignes"]
    assert (x["stop"], x["objectif"], x["ids"]) == (90, 160, avant["ids"])
    assert x["px"] == pytest.approx(avant["px"], rel=1e-4) and x["mise"] == 800
    assert x["quantite"] == pytest.approx(avant["quantite"] / 2, rel=1e-4)
    assert x["frais"] == pytest.approx(avant["frais"] / 2, abs=.01)
    # Une part sur chaque achat : deux lignes fermées, une seule vente pour Nord.
    assert len(positions(uid, "closed")) == 2
    assert client.get("/api/nord/bilan", headers=h).json()["ventes"] == 1
    assert v["gain"] == pytest.approx(100 - 1.6 / 2 - .8, abs=.02)       # 500 € à +20 %, 300 € à 0, frais des deux ordres
    assert v["portefeuille"]["total"] == pytest.approx(10_000 + 200 - 1.6 - .8, abs=.02)


def test_les_deux_morceaux_font_la_position_d_avant(marche):
    h, uid = compte()
    acheter(h, symbol="MC.PA", montant=777.77)
    a, = positions(uid)
    vendre(h, symbol="MC.PA", part=.3)
    (r,), (v,) = positions(uid), positions(uid, "closed")
    assert r["id"] == a["id"] and v["created_at"] == a["created_at"] and v["entry_price"] == a["entry_price"]
    for k in ("amount", "quantity", "taxe", "frais_entree", "frais_ordre"):
        assert r[k] + v[k] == pytest.approx(a[k], abs=1e-4), k
    assert r["taux_change"] == v["taux_change"] == 1.0


def test_une_vente_partielle_a_sa_ligne_au_journal(marche):
    h, uid = compte()
    acheter(h)
    vendre(h, part=.5)
    j = base("SELECT setup, exit_time, quantity FROM trading_journal WHERE user_id = ? ORDER BY id", f"web_{uid}")
    assert [(x["setup"], x["exit_time"] is None) for x in j] == [("ouverture", True), ("manuel", False)]
    vendre(h)
    j = base("SELECT setup, exit_time, quantity FROM trading_journal WHERE user_id = ? ORDER BY id", f"web_{uid}")
    assert [(x["setup"], x["exit_time"] is None) for x in j] == [("manuel", False)] * 2
    assert j[0]["quantity"] == pytest.approx(5) and j[1]["quantity"] == pytest.approx(5)


@pytest.mark.parametrize("part", [0, -1, 1.5, "la moitié", True, []])
def test_une_part_qui_n_existe_pas(marche, part):
    h, uid = compte()
    acheter(h)
    assert vendre(h, 400, part=part)["code"] == "part"
    assert pf(h)["lignes"][0]["mise"] == 1000


def test_une_ligne_trop_petite_ne_se_partage_pas(marche):
    h, uid = compte()
    acheter(h, montant=10)
    assert vendre(h, 400, part=.0001)["code"] == "part"
    assert pf(h)["lignes"][0]["mise"] == 10 and len(positions(uid, "closed")) == 0
    vendre(h)


def test_la_meme_cle_ne_vend_qu_une_part(marche):
    h, uid = compte()
    acheter(h)
    k = cle()
    a, b = vendre(h, part=.5, cle=k), vendre(h, part=.5, cle=k)
    assert a["recu"] == b["recu"] and pf(h)["lignes"][0]["mise"] == 500


def test_depuis_l_ancienne_page_levier_et_turbo(marche):
    h, uid = compte()
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "AAPL", "direction": "SHORT", "amount": 1000,
                                                                   "leverage": 5, "instrument": "cfd"})
    assert r.status_code == 200, r.text
    marche["AAPL"] = (190.0, -5.0)                                        # −5 % : +250 € sur 5 000 € exposés
    p, = positions(uid)
    f = fermer(h, p["id"], part=.4)
    assert f["partielle"] and f["realized_pnl"] == pytest.approx(100 - 4) and f["frais"] == pytest.approx(4)
    assert positions(uid)[0]["amount"] == 600
    f = fermer(h, p["id"])
    assert not f["partielle"] and f["realized_pnl"] == pytest.approx(150 - 6)
    assert f["new_balance"] == pytest.approx(10_000 + 250 - 10)
    # Un turbo ne se coupe pas : on en vend un nombre entier.
    marche["AAPL"] = (200.0, 0.0)
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "AAPL", "direction": "LONG", "unites": 7,
                                                                   "leverage": 5, "instrument": "turbo"})
    assert r.status_code == 200, r.text
    p, = positions(uid)
    fermer(h, p["id"], part=.5)
    (q,), v = positions(uid), positions(uid, "closed")[-1]
    assert (q["unites"], v["unites"]) == (3, 4) and q["amount"] + v["amount"] == pytest.approx(p["amount"])
    assert q["quantity"] + v["quantity"] == pytest.approx(p["quantity"])


def test_une_position_liquidee_ne_se_vend_pas_a_moitie(marche):
    h, uid = compte()
    client.post("/api/wallet/positions/open", headers=h, json={"symbol": "AAPL", "direction": "LONG", "amount": 1000,
                                                               "leverage": 10, "instrument": "cfd"})
    marche["AAPL"] = (150.0, -25.0)
    f = fermer(h, positions(uid)[0]["id"], part=.5)
    assert f["liquidated"] and not f["partielle"] and positions(uid) == []


def test_le_montant_fixe_d_un_courtier_se_paie_une_fois_par_ordre(marche):
    h, uid = compte()
    reglages(h, broker="trade_republic", order_fee="1")
    for _ in range(3):
        acheter(h, montant=500)
    x = pf(h)["lignes"][0]
    assert (x["frais"], x["frais_vente"], x["frais_fixe"]) == (3.0, 1.0, 1.0)
    assert vendre(h, part=.5)["frais"] == 1.0                             # un ordre
    assert pf(h)["lignes"][0]["frais_vente"] == 1.0
    assert vendre(h)["frais"] == 1.0                                      # un autre ordre
    # Le stop aussi : une seule vente pour toute la ligne.
    for _ in range(2):
        acheter(h, montant=500, stop=90)
    marche["BTC-USD"] = (80.0, -20.0)
    pf(h)
    assert sorted(p["frais_payes"] for p in positions(uid, "closed")[-2:]) == [1.0, 2.0]


def test_l_espace_connait_le_courtier(marche):
    h, _ = compte()
    lim = client.get("/api/espace", headers=h).json()["limites"]
    assert (lim["courtier"], lim["tarif"]) == ("none", "0")
    reglages(h, broker="boursorama", order_fee="1.99")
    lim = client.get("/api/espace", headers=h).json()["limites"]
    assert (lim["courtier"], lim["tarif"]) == ("boursorama", "1.99")


def test_vendre_a_deux_en_meme_temps_n_invente_pas_d_argent(marche):
    """Une moitié vendue pendant qu'un autre écran vend tout : le second ne rend que ce qu'il reste."""
    h, uid = compte()
    acheter(h)
    p, = positions(uid)
    lue = {**p, "current_price": 100.0}

    async def essai():
        quand = datetime.now(timezone.utc).isoformat()
        async with W.transaction() as tx:
            await tx.verrouiller(f"web_{uid}")
            await W.vendre_position(tx, f"web_{uid}", lue, 100.0, quand, .5)
        async with W.transaction() as tx:
            await tx.verrouiller(f"web_{uid}")
            return await W.vendre_position(tx, f"web_{uid}", lue, 100.0, quand)
    v = asyncio.run(essai())
    assert v["amount"] == 500 and pf(h)["especes"] == pytest.approx(9998.0)


def test_un_stop_ne_ferme_pas_la_mise_d_avant(marche, monkeypatch):
    """Le stop a lu 1 000 € ; la moitié s'est vendue entre-temps : il ne crédite pas 1 000 €."""
    h, uid = compte()
    acheter(h, stop=90)
    p, = positions(uid)
    lue = {**p, "current_price": 80.0, "price_available": True}
    vendre(h, part=.5)
    asyncio.run(W._execute_levels(f"web_{uid}", [lue], None))
    assert positions(uid)[0]["amount"] == 500                             # rien d'écrit : la prochaine lecture le fera
    marche["BTC-USD"] = (80.0, -20.0)
    assert pf(h)["especes"] == pytest.approx(10_000 - 50 - 2)
