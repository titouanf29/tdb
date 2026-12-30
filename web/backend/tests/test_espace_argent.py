"""L'argent fictif : acheter, vendre, protéger, et la valeur jour par jour.

Sans réseau : cours et clôtures sont fixés par l'essai. Les ordres « en même
temps » partent de plusieurs fils, chacun avec sa connexion à la base."""
import asyncio
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.database import execute_query, execute_write
from api.routes import _prices, market, premium, wallet
from api.routes import espace as E
from api.temps import aujourdhui_paris
from main import app

client = TestClient(app)
_numero = iter(range(10_000))


@pytest.fixture
def cours(monkeypatch):
    """{symbole: (prix, variation du jour)}. Un symbole absent n'a pas de cours."""
    c = {"BTC-USD": (100.0, 0.0), "ETH-USD": (50.0, 0.0), "AAPL": (200.0, 0.0)}

    async def devis(symbol, *a, **k):
        return {"price": c[symbol][0], "change": c[symbol][1]} if symbol in c else None

    async def prix(symbols, *a, **k):
        return {s: {"price": c[s][0], "change": c[s][1], "volume": 1} for s in symbols if s in c}

    monkeypatch.setattr(market, "_fetch_quote_data", devis)
    monkeypatch.setattr(_prices, "fetch_prices", prix)
    return c


def compte():
    n, qui = int(time.time() * 1000) + next(_numero), secrets.token_hex(6)  # deux suites lancées ensemble ne prennent pas la même adresse
    ip = {"X-Forwarded-For": f"10.92.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"argent.{qui}@example.com", "password": "Bonjour2026", "username": f"argent{qui}"})
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['access_token']}", **ip}
    return h, client.get("/api/auth/me", headers=h).json()["id"]


def cle():
    return f"essai-{time.time_ns()}-{next(_numero)}"


def acheter(h, attendu=200, **k):
    r = client.post("/api/espace/acheter", headers=h, json={"symbol": "BTC-USD", "montant": 1000, "cle": cle(), **k})
    assert r.status_code == attendu, r.text
    return r.json()


def vendre(h, attendu=200, **k):
    r = client.post("/api/espace/vendre", headers=h, json={"symbol": "BTC-USD", "cle": cle(), **k})
    assert r.status_code == attendu, r.text
    return r.json()


def sorties(h, attendu=200, **k):
    r = client.patch("/api/espace/sorties", headers=h, json={"symbol": "BTC-USD", **k})
    assert r.status_code == attendu, r.text
    return r.json()


def pf(h):
    e = client.get("/api/espace", headers=h).json()
    assert e["manque"] == []
    return e["portefeuille"]


def base(sql, *p):
    return asyncio.run(execute_query(sql, p))


def ecrire(sql, *p):
    asyncio.run(execute_write(sql, p))


# ── Acheter ──────────────────────────────────────────────────────────────────

def test_un_achat(cours):
    h, uid = compte()
    r = acheter(h, stop=90, objectif=120)
    assert r["ok"] and r["prix"] == 100 and r["frais"] == 1.0
    x = r["ligne"]
    assert (x["symbol"], x["mise"], x["px"], x["stop"], x["objectif"], x["simple"], x["levier"], x["sens"], x["produit"]) == \
        ("BTC-USD", 1000, 100, 90, 120, True, 1, "LONG", "cfd")
    assert r["portefeuille"]["especes"] == 8999.0 and r["portefeuille"]["achats"] == 1
    assert r["portefeuille"]["lignes"] == [x] == pf(h)["lignes"]
    # Le journal reçoit l'ouverture, comme depuis l'ancienne page.
    assert base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")[0]["id"] == x["ids"][0]


def test_le_premier_achat_fictif_coche_sa_mission_une_seule_fois(cours):
    h, uid = compte()
    acheter(h, montant=100)
    faite = base("SELECT status FROM user_missions WHERE user_id = ? AND mission_id = 'first_wallet_position'", uid)
    assert [r["status"] for r in faite] == ["completed"]
    points = base("SELECT xp FROM user_progress WHERE user_id = ?", uid)[0]["xp"]
    acheter(h, montant=100)
    assert base("SELECT xp FROM user_progress WHERE user_id = ?", uid)[0]["xp"] == points


def test_les_achats_se_regroupent_et_la_derniere_sortie_vaut_pour_tous(cours):
    h, uid = compte()
    acheter(h, stop=90, objectif=150)
    cours["BTC-USD"] = (200.0, 0.0)
    ecrire("UPDATE positions SET take_profit = 500 WHERE user_id = ?", f"web_{uid}")
    x = acheter(h, montant=1000, stop=180, objectif=260)["ligne"]
    assert x["mise"] == 2000 and len(x["ids"]) == 2
    # La ligne garde la date de son premier achat, et dit à part ce qu'était le dernier.
    assert (x["dernier"]["mise"], x["dernier"]["px"], x["dernier"]["frais"]) == (1000, 200, 1.0) and x["dernier"]["le"] > x["depuis"]
    assert x["px"] == pytest.approx(2000 / (10 + 5))        # Σ mise ÷ Σ (mise ÷ entrée)
    assert {(p["stop_loss"], p["take_profit"]) for p in base("SELECT * FROM positions WHERE user_id = ?", f"web_{uid}")} == {(180, 260)}
    # Sans sortie envoyée, celles de la ligne restent ; null les enlève.
    x = acheter(h, montant=100)["ligne"]
    assert (x["stop"], x["objectif"]) == (180, 260)
    x = acheter(h, montant=100, stop=None)["ligne"]
    assert (x["stop"], x["objectif"]) == (None, 260)


def test_ce_qui_n_est_pas_un_achat_simple_garde_sa_ligne(cours):
    h, _ = compte()
    acheter(h, montant=500)
    for k in ({"direction": "SHORT", "leverage": 1}, {"direction": "LONG", "leverage": 5}):
        r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "BTC-USD", "amount": 100, "instrument": "cfd", **k})
        assert r.status_code == 200, r.text
    lignes = pf(h)["lignes"]
    assert len(lignes) == 3 and sorted(x["simple"] for x in lignes) == [False, False, True]
    assert all(len(x["ids"]) == 1 for x in lignes)
    # Vendre ne ferme que la ligne simple.
    assert vendre(h)["portefeuille"]["lignes"] == [x for x in pf(h)["lignes"]] and len(pf(h)["lignes"]) == 2


@pytest.mark.parametrize("corps, statut, code", [
    ({"montant": 9.99}, 400, "montant"), ({"montant": "cent"}, 400, "montant"), ({"montant": None}, 400, "montant"),
    ({"montant": True}, 400, "montant"), ({"montant": 50_000}, 400, "solde"), ({"stop": 100}, 400, "niveau"),
    ({"stop": -5}, 400, "niveau"), ({"stop": "90"}, 400, "niveau"), ({"objectif": 99}, 400, "niveau"),
    ({"symbol": "PASUN"}, 400, "symbole"), ({"symbol": "../x"}, 400, "symbole"), ({"symbol": 5}, 400, "symbole"),
    ({"symbol": "MSFT"}, 400, "prix"), ({"cle": "court"}, 400, "cle"), ({"cle": "x" * 65}, 400, "cle"), ({"cle": None}, 400, "cle")])
def test_les_refus(cours, corps, statut, code):
    h, uid = compte()
    r = acheter(h, statut, **corps)
    assert r["code"] == code and isinstance(r["detail"], str) and "—" not in r["detail"]
    assert pf(h)["especes"] == 10000 and base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}") == []


def test_un_nombre_infini_est_refuse(cours):
    h, _ = compte()
    r = client.post("/api/espace/acheter", headers={**h, "Content-Type": "application/json"},
                    content='{"symbol":"BTC-USD","montant":NaN,"cle":"12345678"}')
    assert r.status_code == 400 and r.json()["code"] == "montant"


def test_un_nombre_demesure_est_refuse_pas_en_panne(cours):
    """Un entier de 400 chiffres est du JSON valable, mais aucun nombre à virgule ne le contient."""
    h, _ = compte()
    acheter(h)
    h = {**h, "Content-Type": "application/json"}
    enorme = "1" + "0" * 400
    r = client.post("/api/espace/acheter", headers=h, content=f'{{"symbol":"BTC-USD","montant":{enorme},"cle":"12345678"}}')
    assert r.status_code == 400 and r.json()["code"] == "montant"
    r = client.patch("/api/espace/sorties", headers=h, content=f'{{"symbol":"BTC-USD","stop":{enorme}}}')
    assert r.status_code == 400 and r.json()["code"] == "niveau"


def test_un_stop_nan_n_entre_pas_par_l_ancienne_route(cours):
    """Gardé en base, il faisait répondre 500 au portefeuille et à l'espace entiers."""
    h, _ = compte()
    pid = acheter(h, stop=90)["ligne"]["ids"][0]
    r = client.patch(f"/api/wallet/positions/{pid}", headers={**h, "Content-Type": "application/json"},
                     content='{"stop_loss": NaN}')
    assert r.status_code == 422, r.text
    assert pf(h)["lignes"][0]["stop"] == 90
    assert client.get("/api/wallet/positions", headers=h).status_code == 200


def test_la_limite_dit_combien(cours, monkeypatch):
    async def deux(user):
        return {"max_positions": 2, "max_favorites": 5}
    monkeypatch.setattr(E, "get_user_limits", deux)
    h, _ = compte()
    acheter(h), acheter(h)
    r = acheter(h, 403)
    assert r["code"] == "limite"
    assert r["detail"] == "Vous avez déjà 2 achats en cours, c'est le maximum. Il faut fermer une ligne avant d'en ouvrir une autre."


def test_le_premium_n_est_propose_que_s_il_s_achete(monkeypatch):
    """Une limite atteinte dit quoi faire. Elle ne parle du Premium que le jour où il est ouvert, et à qui n'en a pas les limites."""
    dit = "Vous avez déjà 5 positions ouvertes, c'est le maximum. Fermez-en une pour en ouvrir une autre."
    monkeypatch.setattr(premium, "offre_payante_ouverte", lambda: False)
    assert wallet.refus_limite(5).detail == dit and premium.premium_en_permet_plus("scanner_scans_per_day", 1) == ""
    monkeypatch.setattr(premium, "offre_payante_ouverte", lambda: True)
    assert wallet.refus_limite(5).detail == dit + " Le Premium en permet plus."
    assert wallet.refus_limite(50).detail.endswith("une autre.") and premium.premium_en_permet_plus("scanner_scans_per_day", 1)


def test_tant_que_l_offre_est_fermee_chacun_a_les_limites_du_premium(monkeypatch):
    """L'article 7 des CGU le dit. Une limite gratuite restée en base ne compte qu'une fois l'offre ouverte."""
    cles = ("max_positions_free", "max_favorites_free", "max_scanner_scans_free")
    effacer = lambda: [ecrire("DELETE FROM admin_settings WHERE key = ?", c) for c in cles]
    effacer()
    try:
        for c in cles:
            ecrire("INSERT INTO admin_settings (key, value, created_at, updated_at) VALUES (?, '3', 'x', 'x')", c)
        monkeypatch.setattr(premium, "offre_payante_ouverte", lambda: False)
        limites = asyncio.run(premium.effective_limits())
        assert limites["free"] == limites["premium"] and limites["free"]["max_positions"] == 50
        assert asyncio.run(premium.effective_limits(a_l_ouverture=True))["free"]["max_positions"] == 3
        monkeypatch.setattr(premium, "offre_payante_ouverte", lambda: True)
        assert asyncio.run(premium.effective_limits())["free"]["max_positions"] == 3
    finally:
        effacer()


def test_la_limite_des_actifs_suivis(monkeypatch):
    async def un(user):
        return {"max_favorites": 1}
    from api.routes import favorites
    monkeypatch.setattr(favorites, "get_user_limits", un)
    h, _ = compte()
    assert client.post("/api/favorites", headers=h, json={"symbol": "BTC-USD"}).status_code == 200
    r = client.post("/api/favorites", headers=h, json={"symbol": "AAPL"})
    assert r.status_code == 403
    assert r.json()["detail"] == "Vous suivez déjà 1 actif, c'est le maximum. Retirez-en un pour en ajouter un autre."


# ── La clé ───────────────────────────────────────────────────────────────────

def test_la_meme_cle_n_achete_qu_une_fois(cours):
    h, _ = compte()
    k = cle()
    un = acheter(h, cle=k)
    cours["BTC-USD"] = (300.0, 0.0)
    assert acheter(h, cle=k) == un
    assert pf(h)["achats"] == 1
    assert acheter(h, 409, cle=k, symbol="ETH-USD")["code"] == "cle"
    assert vendre(h, 409, cle=k)["code"] == "cle"
    # Une clé n'est qu'à son compte.
    autre, _ = compte()
    assert acheter(autre, cle=k)["prix"] == 300


def test_une_cle_refusee_peut_resservir(cours):
    h, _ = compte()
    k = cle()
    acheter(h, 400, cle=k, montant=99_999)
    assert acheter(h, cle=k)["ok"]


def test_la_meme_vente_partie_deux_fois(cours, monkeypatch):
    """Le premier envoi vend juste après que le second a cherché sa clé : le
    second rend la même réponse, pas « vous n'avez rien à vendre »."""
    h, _ = compte()
    acheter(h)
    k = cle()
    un, vrai, vues = vendre(h, cle=k), E._deja_passe, []

    async def trop_tot(*a):
        vues.append(a)
        return None if len(vues) == 1 else await vrai(*a)
    monkeypatch.setattr(E, "_deja_passe", trop_tot)
    assert vendre(h, cle=k) == un


def test_la_meme_cle_envoyee_six_fois_ensemble(cours):
    h, uid = compte()
    k = cle()
    with ThreadPoolExecutor(6) as x:
        rs = list(x.map(lambda _: acheter(h, cle=k), range(6)))
    assert all(r["ok"] and r["prix"] == 100 and len(r["ligne"]["ids"]) == 1 for r in rs)
    assert len(base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")) == 1
    assert pf(h)["especes"] == 8999.0


def test_l_ordre_passe_meme_si_le_portefeuille_ne_se_lit_plus(cours, monkeypatch):
    h, _ = compte()
    k, vrai = cle(), E._portefeuille

    async def panne(user):
        raise RuntimeError
    monkeypatch.setattr(E, "_portefeuille", panne)
    r = acheter(h, cle=k)
    assert r["ok"] and r["portefeuille"] is None
    monkeypatch.setattr(E, "_portefeuille", vrai)
    r = acheter(h, cle=k)
    assert r["portefeuille"]["achats"] == 1 and r["ligne"]["mise"] == 1000


# ── Deux ordres en même temps ────────────────────────────────────────────────

def test_les_achats_simultanes_ne_depassent_pas_le_solde(cours):
    h, uid = compte()

    def un(i):
        if i % 2:
            return client.post("/api/espace/acheter", headers=h, json={"symbol": "BTC-USD", "montant": 3000, "cle": cle()}).status_code
        return client.post("/api/wallet/positions/open", headers=h, json={
            "symbol": "ETH-USD", "direction": "LONG", "amount": 3000, "leverage": 1, "instrument": "cfd"}).status_code
    with ThreadPoolExecutor(8) as x:
        codes = list(x.map(un, range(8)))
    assert sorted(codes) == [200] * 3 + [400] * 5
    assert len(base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")) == 3
    assert base("SELECT balance FROM wallet WHERE user_id = ?", f"web_{uid}")[0]["balance"] == pytest.approx(10000 - 3 * 3003)


def test_les_ventes_simultanees_ne_creditent_qu_une_fois(cours):
    h, uid = compte()
    pid = acheter(h)["ligne"]["ids"][0]

    def un(i):
        if i % 2:
            return client.post("/api/espace/vendre", headers=h, json={"symbol": "BTC-USD", "cle": cle()}).status_code
        return client.post("/api/wallet/positions/close", headers=h, json={"position_id": pid}).status_code
    with ThreadPoolExecutor(8) as x:
        codes = list(x.map(un, range(8)))
    assert sorted(codes) == [200] + [404] * 7
    assert base("SELECT balance FROM wallet WHERE user_id = ?", f"web_{uid}")[0]["balance"] == pytest.approx(9998)


def test_un_stop_lu_six_fois_ensemble_ne_credite_qu_une_fois(cours):
    h, uid = compte()
    acheter(h, stop=90)
    cours["BTC-USD"] = (80.0, 0.0)
    with ThreadPoolExecutor(6) as x:
        list(x.map(lambda _: pf(h), range(6)))
    # Vendu à 90 : 900, moins 1 € de frais, le même qu'à l'achat.
    assert base("SELECT balance FROM wallet WHERE user_id = ?", f"web_{uid}")[0]["balance"] == pytest.approx(8999 + 899)
    assert len(base("SELECT id FROM user_notifications WHERE user_id = ?", uid)) == 1


# ── Vendre ───────────────────────────────────────────────────────────────────

def test_vendre_toute_la_ligne(cours):
    h, _ = compte()
    acheter(h), acheter(h)
    cours["BTC-USD"] = (110.0, 0.0)
    k = cle()
    r = vendre(h, cle=k)
    assert (r["recu"], r["gain"], r["frais"]) == (2198.0, 196.0, 2.0)
    assert r["portefeuille"]["especes"] == pytest.approx(10196) and r["portefeuille"]["lignes"] == []
    assert [f["raison"] for f in r["portefeuille"]["fermees"]] == ["vous", "vous"]
    assert vendre(h, cle=k) == r
    assert vendre(h, 404)["code"] == "ligne"


def test_une_vente_en_plusieurs_morceaux_s_additionne_sans_erreur_d_arrondi(cours):
    """La page dit « Bitcoin, +0,37 € » pour une ligne achetée en trois fois : elle additionne les résultats exacts."""
    h, _ = compte()
    for _i in range(3):
        acheter(h, montant=33.33)
    cours["BTC-USD"] = (101.337, 0.0)
    r = vendre(h)
    F = r["portefeuille"]["fermees"]
    assert len(F) == 3 and all(abs(f["exact"] - f["gain"]) <= .005 for f in F)
    assert round(sum(f["exact"] for f in F), 2) == r["gain"]


def test_le_realise_compte_toutes_les_ventes(cours, monkeypatch):
    """Le « Réalisé » de l'accueil est la somme de l'historique, pas celle des dernières lignes montrées."""
    monkeypatch.setattr(E, "FERMEES_MONTREES", 1)
    h, _ = compte()
    acheter(h)
    cours["BTC-USD"] = (110.0, 0.0)
    assert pf(h)["realise"] == 0                     # rien n'est vendu : le gain n'est que latent
    un = vendre(h)["gain"]
    acheter(h)
    cours["BTC-USD"] = (90.0, 0.0)
    deux = vendre(h)["gain"]
    p = pf(h)
    assert un > 0 > deux and len(p["fermees"]) == 1  # une seule vente montrée, les deux comptées
    assert p["realise"] == pytest.approx(un + deux)
    assert p["realise"] == client.get("/api/wallet/stats", headers=h).json()["total_pnl"]
    assert p["total"] == pytest.approx(p["depart"] + p["realise"])
    # Un compte recommencé repart de zéro, comme son historique.
    assert client.post("/api/espace/recommencer", headers=h).json()["portefeuille"]["realise"] == 0


def test_sans_cours_rien_ne_se_vend(cours):
    h, _ = compte()
    pid = acheter(h)["ligne"]["ids"][0]
    del cours["BTC-USD"]
    x = pf(h)["lignes"][0]
    assert (x["prix"], x["jour"], x["gain"], x["valeur"]) == (None, None, None, 1000)
    assert vendre(h, 400)["code"] == "prix"
    assert sorties(h, 400, stop=80)["code"] == "prix"
    # L'ancienne route aussi : elle fermait au prix d'achat.
    r = client.post("/api/wallet/positions/close", headers=h, json={"position_id": pid})
    assert r.status_code == 409 and r.json()["code"] == "prix" and "reste ouverte" in r.json()["detail"]
    assert pf(h)["especes"] == 8999 and len(pf(h)["lignes"]) == 1
    assert sorties(h, stop=None, objectif=None)["ok"]  # retirer ne demande aucun cours


def test_vendre_quand_le_stop_vient_de_passer(cours):
    h, _ = compte()
    acheter(h, stop=90)
    cours["BTC-USD"] = (80.0, 0.0)
    r = vendre(h)
    assert r["raison"] == "stop" and r["recu"] == 899.0 and r["gain"] == -102.0
    assert [(f["raison"], f["gain"]) for f in r["portefeuille"]["fermees"]] == [("stop", -102.0)]


# ── Les sorties ──────────────────────────────────────────────────────────────

def test_un_stop_peut_proteger_un_gain(cours):
    h, uid = compte()
    acheter(h, stop=90, objectif=200), acheter(h)
    cours["BTC-USD"] = (150.0, 0.0)
    x = sorties(h, stop=130)["ligne"]  # au-dessus du prix d'achat ; l'objectif, absent, reste
    assert (x["stop"], x["objectif"], x["px"]) == (130, 200, 100)
    assert sorties(h, 400, stop=151)["code"] == "niveau"
    assert sorties(h, 400, objectif=149)["code"] == "niveau"
    # L'ancienne route ne bute pas sur ce stop quand on ne change que l'objectif.
    r = client.patch(f"/api/wallet/positions/{x['ids'][0]}", headers=h, json={"stop_loss": 130, "take_profit": 220})
    assert r.status_code == 200, r.text
    cours["BTC-USD"] = (120.0, 0.0)
    f = pf(h)["fermees"]
    assert [x["raison"] for x in f] == ["stop", "stop"] and all(x["gain"] > 290 and x["neuve"] for x in f)
    assert not any(x["neuve"] for x in pf(h)["fermees"])
    assert sorties(h, 404, stop=50)["code"] == "ligne"


def test_les_raisons(cours):
    h, uid = compte()
    acheter(h, objectif=120)
    cours["BTC-USD"] = (125.0, 0.0)
    assert pf(h)["fermees"][0]["raison"] == "objectif"
    client.post("/api/wallet/positions/open", headers=h, json={
        "symbol": "ETH-USD", "direction": "LONG", "amount": 100, "leverage": 10, "instrument": "cfd"})
    cours["ETH-USD"] = (20.0, 0.0)
    assert pf(h)["fermees"][0]["raison"] == "liquidation"


# ── Ce matin ─────────────────────────────────────────────────────────────────

def test_la_valeur_de_ce_matin(cours, monkeypatch):
    # En pleine journée : entre minuit et une heure à Paris, un bitcoin finit encore celle d'hier.
    monkeypatch.setattr(E, "_cote_aujourdhui", lambda *a, **k: True)
    h, uid = compte()
    acheter(h)
    assert pf(h)["matin"] == 10000.0          # achetée aujourd'hui : elle compte pour sa mise
    hier = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()
    ecrire("UPDATE positions SET created_at = ? WHERE user_id = ?", hier, f"web_{uid}")
    cours["BTC-USD"] = (110.0, 10.0)          # 100 hier soir
    p = pf(h)
    assert p["total"] == 10099.0 and p["matin"] == 9999.0 and p["lignes"][0]["jour"] == 10.0
    # Vendue dans la journée : ce matin ne change pas, seuls les frais de sortie s'ajoutent.
    p = vendre(h)["portefeuille"]
    assert p["matin"] == 9999.0 and p["total"] == pytest.approx(10098)


def test_la_variation_d_une_place_fermee_n_est_pas_celle_d_aujourd_hui():
    samedi, lundi = datetime(2026, 9, 12, 12, tzinfo=timezone.utc), datetime(2026, 9, 14, 12, tzinfo=timezone.utc)
    assert not E._cote_aujourdhui("AI.PA", samedi) and E._cote_aujourdhui("AI.PA", lundi)
    assert not E._cote_aujourdhui("AI.PA", datetime(2026, 9, 14, 5, tzinfo=timezone.utc))  # avant l'ouverture
    assert E._cote_aujourdhui("BTC-USD", samedi)


@pytest.mark.parametrize("symbole, quand, oui", [
    ("AI.PA", (2026, 9, 14, 7, 5), False),      # 9 h 05 à Paris : le prix reçu est encore celui de vendredi
    ("AI.PA", (2026, 9, 14, 7, 16), True),      # le retard est passé, les premiers prix du jour sont là
    ("BTC-USD", (2026, 9, 12, 22, 30), False),  # 0 h 30 le dimanche à Paris : la journée du bitcoin est encore samedi
    ("BTC-USD", (2026, 9, 13, 0, 5), True),
    ("EURUSD=X", (2026, 9, 13, 21, 30), False), # 23 h 30 le dimanche : rouvert, mais sa variation est celle de vendredi
    ("GC=F", (2026, 9, 13, 22, 40), True),      # 0 h 40 le lundi : la séance de lundi de l'or a commencé à minuit
    ("AAPL", (2026, 9, 14, 21, 0), True),       # 23 h à Paris, après la clôture de New York
    ("AAPL", (2026, 9, 14, 22, 30), False),     # 0 h 30 : c'était hier
])
def test_la_variation_du_jour_heure_par_heure(symbole, quand, oui):
    assert E._cote_aujourdhui(symbole, datetime(*quand, tzinfo=timezone.utc)) is oui


def test_l_instant_du_prix_passe_avant_l_horloge():
    """Un titre qui n'a rien échangé depuis hier : sa variation est celle d'hier, même si sa place est ouverte."""
    midi = datetime(2026, 9, 15, 10, tzinfo=timezone.utc)
    assert E._cote_aujourdhui("AI.PA", midi) and E._cote_aujourdhui("AI.PA", midi, {"cote_le": "2026-09-15T09:40:00+00:00"})
    assert not E._cote_aujourdhui("AI.PA", midi, {"cote_le": "2026-09-14T15:35:00+00:00"})


# ── Jour par jour ────────────────────────────────────────────────────────────

@pytest.fixture
def clotures(monkeypatch):
    """Des clôtures quotidiennes : {symbole: {jours avant aujourd'hui: cours}}."""
    c, appels = {}, []

    async def lues(symbols, period="3mo", interval="1d"):
        appels.append((tuple(symbols), period, interval))
        out = {}
        for s in symbols:
            if s in c:
                jours = sorted(c[s], reverse=True)
                out[s] = pd.DataFrame({"Close": [c[s][j] for j in jours]}, index=pd.DatetimeIndex(
                    [pd.Timestamp(aujourdhui_paris() - timedelta(days=j)) for j in jours]))
        return out
    monkeypatch.setattr(_prices, "prewarm_ohlcv", lues)
    E._PASSE.clear()
    return c, appels


def valeur(h, periode="tout"):
    r = client.get(f"/api/espace/valeur?periode={periode}", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def il_y_a(n):
    midi = datetime.combine(aujourdhui_paris() - timedelta(days=n), datetime.min.time(), timezone.utc)
    return (midi + timedelta(hours=12)).isoformat()


def j(n):
    return (aujourdhui_paris() - timedelta(days=n)).isoformat()


def vieillir(uid, n):
    ecrire("UPDATE wallet SET created_at = ? WHERE user_id = ?", il_y_a(n), f"web_{uid}")


def test_sans_achat_une_droite(cours, clotures):
    h, uid = compte()
    vieillir(uid, 10)
    v = valeur(h)
    assert v["points"] == [{"j": j(10), "v": 10000.0}, {"j": j(0), "v": 10000.0}]
    assert v["depart"] == 10000 and v["depuis"] == j(10) and clotures[1] == []
    assert valeur(h, "s")["points"][0]["j"] == j(7)


def test_la_valeur_a_rebours(cours, clotures):
    c, appels = clotures
    h, uid = compte()
    vieillir(uid, 30)
    acheter(h)                       # 10 parts à 100, 1 € de frais
    ecrire("UPDATE positions SET created_at = ? WHERE user_id = ?", il_y_a(5), f"web_{uid}")
    acheter(h, symbol="ETH-USD", montant=500)
    vendre(h, symbol="ETH-USD")      # 0,50 à l'aller, 0,50 au retour
    ecrire("UPDATE positions SET created_at = ?, closed_at = ? WHERE user_id = ? AND symbol = 'ETH-USD'",
           il_y_a(4), il_y_a(2), f"web_{uid}")
    c["BTC-USD"] = {6: 90, 5: 101, 4: 102, 2: 110, 1: 120}   # J-3 manque : fermé, le cours de J-4 tient
    c["ETH-USD"] = {4: 55, 3: 60, 2: 10}
    cours["BTC-USD"] = (130.0, 0.0)
    v = valeur(h)
    assert v["depuis"] == j(6) and v["sans_cours"] == []
    assert v["points"] == [
        {"j": j(6), "v": 10000.0},
        {"j": j(5), "v": 10009.0},           # 8 999 + 10 × 101
        {"j": j(4), "v": 10068.5},           # 8 498,50 + 1 020 + 550
        {"j": j(3), "v": 10118.5},           # … + 600
        {"j": j(2), "v": 10098.0},           # vendue ce jour-là : 8 998 + 1 100
        {"j": j(1), "v": 10198.0},
        {"j": j(0), "v": 10298.0}]
    # Gardé quelques minutes ; un nouvel ordre l'efface.
    n = len(appels)
    valeur(h)
    assert len(appels) == n
    acheter(h, montant=100)
    assert valeur(h)["points"][0] == {"j": j(6), "v": 10000.0} and len(appels) == n + 1
    assert [p["j"] for p in valeur(h, "s")["points"]][0] == j(6)


def test_une_cloture_inconnue_ne_s_invente_pas(cours, clotures):
    h, uid = compte()
    vieillir(uid, 30)
    acheter(h)
    ecrire("UPDATE positions SET created_at = ? WHERE user_id = ?", il_y_a(3), f"web_{uid}")
    v = valeur(h)
    assert v["sans_cours"] == ["BTC-USD"]
    assert v["points"] == [{"j": j(4), "v": 10000.0}, {"j": j(0), "v": 9999.0}]


def test_un_compte_d_aujourd_hui_a_deux_points(cours, clotures):
    h, _ = compte()
    acheter(h)
    assert valeur(h, "s")["points"] == [{"j": j(0), "v": 10000.0}, {"j": j(0), "v": 9999.0}]
    assert client.get("/api/espace/valeur?periode=x", headers=h).status_code == 422


# ── Pendant qu'on lit les cours ──────────────────────────────────────────────
#
# La lecture des cours prend une seconde : un autre écran a le temps d'agir.

def pendant(monkeypatch, module, nom, *ecritures):
    """La prochaine lecture de cours laisse passer ces écritures."""
    vrai, reste = getattr(module, nom), list(ecritures)

    async def lent(*a, **k):
        while reste:
            await execute_write(*reste.pop(0))
        return await vrai(*a, **k)
    monkeypatch.setattr(module, nom, lent)


def test_racheter_garde_le_stop_pose_au_meme_instant(cours, monkeypatch):
    h, uid = compte()
    acheter(h)
    pendant(monkeypatch, market, "_fetch_quote_data",
            ("UPDATE positions SET stop_loss = 90, take_profit = 130 WHERE user_id = ?", (f"web_{uid}",)))
    ligne = acheter(h)["ligne"]
    assert (ligne["stop"], ligne["objectif"], len(ligne["ids"])) == (90, 130, 2)


def test_un_stop_et_un_objectif_poses_ensemble_restent_tous_les_deux(cours, monkeypatch):
    h, uid = compte()
    acheter(h)
    pendant(monkeypatch, _prices, "fetch_prices",
            ("UPDATE positions SET take_profit = 130 WHERE user_id = ?", (f"web_{uid}",)))
    ligne = sorties(h, stop=90)["ligne"]
    assert (ligne["stop"], ligne["objectif"]) == (90, 130)


def test_un_achat_pendant_la_lecture_ne_fausse_pas_le_total(cours, monkeypatch):
    h, uid = compte()
    acheter(h)
    w = f"web_{uid}"
    pendant(monkeypatch, _prices, "fetch_prices",
            ("UPDATE wallet SET balance = balance - 1000 WHERE user_id = ?", (w,)),
            ("INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, created_at) "
             "VALUES (?, 'BTC-USD', 'LONG', 100, 10, 1000, 1, 'open', ?)", (w, datetime.now(timezone.utc).isoformat())))
    p = pf(h)
    assert (p["especes"], p["total"], p["lignes"][0]["mise"]) == (7999, 9999, 2000)


def test_un_compte_efface_ne_retrouve_pas_de_portefeuille(cours):
    from api.routes import wallet as W
    h, uid = compte()
    w = f"web_{uid}"
    ecrire("DELETE FROM wallet WHERE user_id = ?", w)
    assert pf(h)["especes"] == 10000  # le compte existe : il en reçoit un
    ecrire("DELETE FROM wallet WHERE user_id = ?", w)
    ecrire("DELETE FROM web_users WHERE id = ?", uid)
    asyncio.run(W.creer_portefeuille(w))
    assert base("SELECT user_id FROM wallet WHERE user_id = ?", w) == []


# ── Recommencer ──────────────────────────────────────────────────────────────

def test_recommencer_ne_touche_qu_a_l_argent(cours):
    h, uid = compte()
    client.put("/api/espace", headers=h, json={"reglages": {"taille": 130}})
    client.post("/api/espace/notes", headers=h, json={"q": "", "t": "à garder"})
    acheter(h)
    r = client.post("/api/espace/recommencer", headers=h)
    assert r.status_code == 200 and r.json()["ok"]
    p = r.json()["portefeuille"]
    assert (p["especes"], p["total"], p["matin"], p["lignes"], p["fermees"], p["achats"]) == (10000, 10000, 10000, [], [], 1)
    e = client.get("/api/espace", headers=h).json()
    assert e["reglages"]["taille"] == 130 and len(e["notes"]) == 1
    # Une position archivée ne rend plus d'argent.
    pid = base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")[0]["id"]
    assert client.post("/api/wallet/positions/close", headers=h, json={"position_id": pid}).status_code == 404
    assert pf(h)["especes"] == 10000


def test_un_compte_ne_touche_pas_a_l_autre(cours):
    a, _ = compte()
    b, _ = compte()
    acheter(a)
    assert vendre(b, 404)["code"] == "ligne" and sorties(b, 404, stop=50)["code"] == "ligne"
    client.post("/api/espace/recommencer", headers=b)
    assert len(pf(a)["lignes"]) == 1 and pf(b)["lignes"] == []
