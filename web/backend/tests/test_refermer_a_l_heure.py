"""« Refermer à 19 h » : la position se ferme toute seule à l'heure que la personne a choisie.

L'heure passe après le stop et l'objectif, ferme au dernier cours lu, et reste à l'achat qui l'a reçue : ce que l'on
tenait déjà sur le même actif ne bouge pas."""
import asyncio
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest

from api.routes import _trade_review, moi
from api.routes import wallet as W
from api.services import mots_du_journal, veille_notifs
from api.temps import PARIS, instant_lu
from tests.test_decouvert import decouvrir, racheter
from tests.test_espace_argent import acheter, base, client, cle, compte, cours, ecrire, pf, sorties, vendre  # noqa: F401


def dans(**k) -> str:
    return (datetime.now(timezone.utc) + timedelta(**k)).isoformat(timespec="seconds")


def l_heure_passe(uid, quand=None, symbole="BTC-USD"):
    """Ramène dans le passé l'heure choisie : c'est comme si elle venait de sonner."""
    ecrire("UPDATE positions SET fin = ? WHERE user_id = ? AND symbol = ? AND fin IS NOT NULL AND status = 'open'",
           quand or dans(seconds=-5), f"web_{uid}", symbole)


# ── Choisir une heure ────────────────────────────────────────────────────────

def test_l_heure_se_garde_et_se_lit(cours):
    h, uid = compte()
    fin = datetime.now(timezone.utc) + timedelta(hours=3)
    x = acheter(h, stop=90, objectif=120, fin=fin.strftime("%Y-%m-%dT%H:%M:%S.000Z"))["ligne"]  # comme l'écrit un navigateur
    assert instant_lu(x["fin"]) == fin.replace(microsecond=0) and x["mise_fin"] == 1000
    assert pf(h)["lignes"][0]["fin"] == x["fin"]
    # Sans heure, rien ne change : la ligne n'en parle pas.
    h, _ = compte()
    assert "fin" not in acheter(h)["ligne"] and "mise_fin" not in pf(h)["lignes"][0]


def test_l_heure_d_ete_et_l_heure_d_hiver_disent_le_meme_instant(cours):
    h, _ = compte()
    paris = (datetime.now(timezone.utc) + timedelta(hours=5)).astimezone(PARIS).replace(microsecond=0)
    assert instant_lu(acheter(h, fin=paris.isoformat())["ligne"]["fin"]) == paris


@pytest.mark.parametrize("fin", ["19 h", "", "2026-12-28", "0001-01-01T00:00:00+23:59", "9999-12-31T23:59:59-23:59", 1900000000, True,
                                 ["2027-01-01T18:00:00Z"], {"h": 19}, "2027-13-45T18:00:00Z", "x" * 5000])
def test_une_heure_illisible_se_refuse(cours, fin):
    h, uid = compte()
    r = acheter(h, 400, fin=fin)
    assert r["code"] == "heure" and "—" not in r["detail"]
    assert pf(h)["especes"] == 10000 and base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}") == []


def test_une_heure_passee_ou_trop_lointaine_se_refuse(cours):
    h, _ = compte()
    assert "déjà passée" in acheter(h, 400, fin=dans(minutes=-1))["detail"]
    assert "trop loin" in acheter(h, 400, fin=dans(days=20))["detail"]
    acheter(h)
    assert sorties(h, 400, fin=dans(minutes=-1))["code"] == "heure"
    assert decouvrir(h, 400, fin=dans(minutes=-1))["code"] == "heure"


def test_le_meme_ordre_renvoye_ne_passe_qu_une_fois(cours):
    h, uid = compte()
    corps = {"symbol": "BTC-USD", "montant": 500, "fin": dans(hours=2), "cle": cle()}
    premier, second = (client.post("/api/espace/acheter", headers=h, json=corps).json() for _ in range(2))
    assert premier["ligne"] == second["ligne"] and len(base("SELECT id FROM positions WHERE user_id = ?", f"web_{uid}")) == 1


# ── Elle sonne ───────────────────────────────────────────────────────────────

def test_a_l_heure_dite_elle_se_ferme_au_prix_du_moment(cours):
    h, uid = compte()
    acheter(h, stop=90, objectif=120, fin=dans(hours=1))
    cours["BTC-USD"] = (103.0, 3.0)
    assert len(pf(h)["lignes"]) == 1  # avant l'heure, rien
    l_heure_passe(uid)
    p = pf(h)
    f = p["fermees"][0]
    # 1 000 € à 100, vendus à 103 : 1 030 € moins 1 € de frais. À l'entrée, 1 € aussi.
    assert p["lignes"] == [] and p["especes"] == 10028.0
    assert (f["raison"], f["gain"], f["neuve"]) == ("heure", 28.0, True) and f["fin"]
    assert not pf(h)["fermees"][0]["neuve"]
    assert base("SELECT exit_price FROM positions WHERE user_id = ?", f"web_{uid}")[0]["exit_price"] == 103


def test_le_stop_et_l_objectif_passent_avant_l_heure(cours):
    for prix, raison, sortie in ((85.0, "stop", 90), (130.0, "objectif", 120)):
        cours["BTC-USD"] = (100.0, 0.0)
        h, uid = compte()
        acheter(h, stop=90, objectif=120, fin=dans(hours=1))
        cours["BTC-USD"] = (prix, 0.0)
        l_heure_passe(uid)
        assert pf(h)["fermees"][0]["raison"] == raison
        assert base("SELECT exit_price FROM positions WHERE user_id = ?", f"web_{uid}")[0]["exit_price"] == sortie


def test_une_vente_a_decouvert_se_rachete_a_l_heure_et_la_liquidation_passe_avant(cours):
    h, uid = compte()
    x = decouvrir(h, fin=dans(hours=1))["ligne"]
    assert x["fin"] and x["mise_fin"] == 1000
    cours["BTC-USD"] = (90.0, 0.0)
    l_heure_passe(uid)
    f = pf(h)["fermees"][0]
    assert (f["raison"], f["sens"], f["gain"]) == ("heure", "SHORT", 98.0)
    cours["BTC-USD"] = (100.0, 0.0)
    h, uid = compte()
    decouvrir(h, fin=dans(hours=1))
    cours["BTC-USD"] = (250.0, 0.0)
    l_heure_passe(uid)
    assert pf(h)["fermees"][0]["raison"] == "liquidation" and pf(h)["especes"] >= 0


def test_sans_cours_elle_attend(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    l_heure_passe(uid)
    del cours["BTC-USD"]
    assert len(pf(h)["lignes"]) == 1  # un prix inventé n'est pas un prix
    cours["BTC-USD"] = (101.0, 0.0)
    assert pf(h)["fermees"][0]["raison"] == "heure"


def test_six_lectures_ensemble_ne_creditent_qu_une_fois(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    l_heure_passe(uid)
    with ThreadPoolExecutor(6) as f:
        assert all(r.status_code == 200 for r in f.map(lambda _: client.get("/api/espace", headers=h), range(6)))
    assert pf(h)["especes"] == 9998.0


def test_la_veille_la_ferme_site_ferme_et_previent_une_fois(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    cours["BTC-USD"] = (104.0, 0.0)
    l_heure_passe(uid, "2026-01-12T18:00:00+00:00")
    asyncio.run(veille_notifs.verifier_positions())
    asyncio.run(veille_notifs.verifier_positions())
    avis = [n for n in client.get("/api/community/notifications", headers=h).json()["notifications"] if n["type"] == "position_closed"]
    assert [n["title"] for n in avis] == ["Bitcoin : position refermée à 19 h"]  # dix-neuf heures à Paris, en hiver
    assert "$ : +" in avis[0]["message"].replace("\u00a0", " ")  # le prix dit sa monnaie
    assert "que vous aviez choisie" in avis[0]["message"] and "+38,00" in avis[0]["message"] and "stop" not in avis[0]["message"]
    f = pf(h)["fermees"][0]
    assert f["raison"] == "heure" and not f["neuve"]


# ── Chaque achat garde la sienne ─────────────────────────────────────────────

def test_ce_que_l_on_tenait_deja_ne_bouge_pas(cours):
    h, uid = compte()
    acheter(h, montant=2000)
    x = acheter(h, montant=300, fin=dans(hours=1))["ligne"]
    assert (x["mise"], x["mise_fin"]) == (2300, 300)
    # Un achat de plus, sans heure, n'en prend pas.
    x = acheter(h, montant=100)["ligne"]
    assert (x["mise"], x["mise_fin"]) == (2400, 300)
    l_heure_passe(uid)
    p = pf(h)
    assert p["lignes"][0]["mise"] == 2100 and "fin" not in p["lignes"][0]
    assert [(f["raison"], f["mise"]) for f in p["fermees"]] == [("heure", 300)]


def test_deux_heures_sur_la_meme_ligne_la_prochaine_se_lit(cours):
    h, uid = compte()
    tard, tot = dans(hours=6), dans(hours=2)
    acheter(h, montant=400, fin=tard)
    x = acheter(h, montant=150, fin=tot)["ligne"]
    assert (instant_lu(x["fin"]), x["mise_fin"]) == (instant_lu(tot), 150)


def test_vendre_avant_l_heure_reste_une_vente_a_la_main(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    r = vendre(h, part=.5)
    assert r["raison"] == "vous" and r["portefeuille"]["fermees"][0]["raison"] == "vous"
    x = r["portefeuille"]["lignes"][0]
    assert (x["mise"], x["mise_fin"]) == (500, 500)  # le reste garde son heure
    assert vendre(h)["portefeuille"]["fermees"][0]["raison"] == "vous"
    assert base("SELECT setup FROM trading_journal WHERE user_id = ? AND exit_time IS NOT NULL ORDER BY id", f"web_{uid}")[-1]["setup"] == "manuel"


def test_vendre_quand_l_heure_vient_de_sonner(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    l_heure_passe(uid)
    r = vendre(h)
    assert r["raison"] == "heure" and r["recu"] == 999.0 and pf(h)["especes"] == 9998.0
    decouvrir(h, fin=dans(hours=1))
    l_heure_passe(uid)
    assert racheter(h)["raison"] == "heure"


# ── La changer, l'enlever ────────────────────────────────────────────────────

def test_l_heure_s_enleve_et_se_remet_sans_toucher_aux_sorties(cours):
    h, uid = compte()
    acheter(h, stop=90, objectif=120, fin=dans(hours=1))
    x = sorties(h, fin=None)["ligne"]
    assert "fin" not in x and (x["stop"], x["objectif"]) == (90, 120)
    neuve = dans(hours=4)
    x = sorties(h, fin=neuve)["ligne"]
    assert instant_lu(x["fin"]) == instant_lu(neuve) and x["mise_fin"] == 1000 and (x["stop"], x["objectif"]) == (90, 120)
    # Changer le stop laisse l'heure en place, et les deux ensemble passent d'un coup.
    assert sorties(h, stop=95)["ligne"]["fin"] == x["fin"]
    x = sorties(h, stop=80, fin=None)["ligne"]
    assert (x["stop"], x["objectif"], "fin" in x) == (80, 120, False)
    cours["BTC-USD"] = (101.0, 0.0)
    assert len(pf(h)["lignes"]) == 1


def test_l_enlever_ne_demande_aucun_cours(cours):
    h, _ = compte()
    acheter(h, stop=90, fin=dans(hours=1))
    del cours["BTC-USD"]
    assert "fin" not in sorties(h, fin=None)["ligne"]
    assert sorties(h, 404, symbol="ETH-USD", fin=None)["code"] == "ligne"


def test_elle_est_enlevee_pendant_que_l_on_lisait_les_cours(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    l_heure_passe(uid)
    lues = base("SELECT * FROM positions WHERE user_id = ?", f"web_{uid}")
    ecrire("UPDATE positions SET fin = NULL WHERE user_id = ?", f"web_{uid}")

    async def fermer():
        await W._price_positions(lues)
        return await W._execute_levels(f"web_{uid}", lues, uid)
    assert asyncio.run(fermer()) == [] and len(pf(h)["lignes"]) == 1


# ── Le journal et les constats ───────────────────────────────────────────────

def test_le_journal_raconte_l_heure_et_la_reconnait(cours):
    h, uid = compte()
    acheter(h, stop=90, objectif=140, fin=dans(hours=1))
    cours["BTC-USD"] = (104.0, 0.0)
    l_heure_passe(uid, "2026-07-13T15:30:00+00:00")
    pf(h)
    e = base("SELECT * FROM trading_journal WHERE user_id = ?", f"web_{uid}")
    assert len(e) == 1 and e[0]["setup"] == "heure"
    assert "Clôture automatique à l'heure choisie, 17 h 30." in e[0]["pre_trade_notes"]
    assert "Vous aviez choisi de finir à 17 h 30" in e[0]["post_trade_notes"]
    # Sortir à l'heure prévue n'est pas « couper un gain », et le site ne prend pas ses propres phrases pour les vôtres.
    assert "Couper tôt" not in e[0]["post_trade_notes"] and mots_du_journal.mots(e[0]) == []
    # Une perte sans stop n'a pas été arrêtée par la personne.
    pos = {"entry_price": 100, "direction": "LONG", "fin": "2026-12-28T18:00:00+00:00", "created_at": dans(hours=-2)}
    dit = " ".join(_trade_review.build_advice(pos, 95.0, -52.0, "day", 120, "heure", 2.0))
    assert "l'heure est venue" in dit and "vous avez clôturé" not in dit


def test_la_courbe_et_le_profil_comptent_l_heure_a_part(cours):
    h, uid = compte()
    acheter(h, fin=dans(hours=1))
    l_heure_passe(uid)
    pf(h)
    acheter(h), vendre(h)
    c = client.get("/api/wallet/courbe", headers=h).json()
    assert c["issues"] == {"objectif": 0, "stop": 0, "heure": 1, "manuelle": 1} and [p["issue"] for p in c["points"]] == ["heure", "manuelle"]
    lignes = base("SELECT * FROM positions WHERE user_id = ? ORDER BY id", f"web_{uid}")
    assert moi.observer(lignes, {}, {}, 10000)["mesures"]["sorties"] == {"objectif": 0, "stop": 0, "heure": 1, "manuelle": 1}


def test_l_ancienne_page_ouvre_et_ferme_comme_avant(cours):
    h, uid = compte()
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "ETH-USD", "direction": "LONG", "amount": 100, "leverage": 1, "instrument": "cfd"})
    assert r.status_code == 200, r.text
    p = base("SELECT id, fin FROM positions WHERE user_id = ?", f"web_{uid}")[0]
    assert p["fin"] is None
    assert client.post("/api/wallet/positions/close", headers=h, json={"position_id": p["id"]}).status_code == 200
    assert pf(h)["fermees"][0]["raison"] == "vous"
