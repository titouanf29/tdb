"""Un seul journal : la phrase écrite dans l'espace se lit avec l'achat dont elle parle."""
import asyncio
import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

from api.routes.semaine import _ma_semaine
from api.services import defi, mots_du_journal
from tests.test_espace_argent import acheter, base, client, compte, cours, ecrire, pf, vendre  # noqa: F401


def noter(h, t, s="", q="", attendu=200):
    r = client.post("/api/espace/notes", headers=h, json={"t": t, "q": q, "s": s})
    assert r.status_code == attendu, r.text
    return r.json()


def journal(h, **filtres):
    r = client.get("/api/journal", headers=h, params=filtres)
    assert r.status_code == 200, r.text
    return r.json()


def textes(e):
    return [n["t"] for n in e["raisons"]]


def test_la_raison_d_un_achat_se_lit_avec_lui(cours):
    h, _ = compte()
    acheter(h)
    noter(h, "Il a beaucoup baissé, je tente.", "BTC-USD", "Bitcoin")
    noter(h, "J'ai eu peur aujourd'hui.")
    j = journal(h)
    e, = j["entries"]
    assert textes(e) == ["Il a beaucoup baissé, je tente."] and e["exit_time"] is None
    assert [n["t"] for n in j["notes"]] == ["J'ai eu peur aujourd'hui."]
    vendre(h)
    j = journal(h)
    e, = j["entries"]
    assert e["exit_time"] and textes(e) == ["Il a beaucoup baissé, je tente."]
    # Juste après la vente, on parle encore d'elle.
    noter(h, "Vendu trop tôt.", "BTC-USD", "Bitcoin")
    assert textes(journal(h)["entries"][0]) == ["Vendu trop tôt.", "Il a beaucoup baissé, je tente."]


def test_une_vente_partielle_garde_la_raison_sur_les_deux_lignes(cours):
    h, _ = compte()
    acheter(h)
    noter(h, "Pour essayer.", "BTC-USD", "Bitcoin")
    vendre(h, part=.5)
    j = journal(h)
    assert len(j["entries"]) == 2 and all(textes(e) == ["Pour essayer."] for e in j["entries"]) and j["notes"] == []


def test_une_note_rejoint_le_dernier_achat_seulement(cours):
    h, uid = compte()
    acheter(h)
    vendre(h)
    ecrire("UPDATE trading_journal SET entry_time = ?, exit_time = ? WHERE user_id = ?",
           "2026-01-05T10:00:00+00:00", "2026-01-06T10:00:00+00:00", f"web_{uid}")
    noter(h, "Rien acheté, je regarde.", "BTC-USD", "Bitcoin")              # l'achat d'avant est loin
    noter(h, "Et l'autre ?", "ETH-USD", "Ethereum")                         # jamais acheté
    j = journal(h)
    assert textes(j["entries"][0]) == [] and [n["t"] for n in j["notes"]] == ["Et l'autre ?", "Rien acheté, je regarde."]
    acheter(h)
    noter(h, "Cette fois, oui.", "BTC-USD", "Bitcoin")
    j = journal(h)
    assert [textes(e) for e in j["entries"]] == [["Cette fois, oui.", "Rien acheté, je regarde."], []]


def test_les_filtres_ne_font_pas_passer_une_raison_pour_une_phrase_libre(cours):
    h, _ = compte()
    acheter(h)
    noter(h, "Pour essayer.", "BTC-USD", "Bitcoin")
    vendre(h)
    assert "notes" not in journal(h, result="win") and "notes" not in journal(h, symbol="BTC-USD")
    assert textes(journal(h, symbol="BTC-USD")["entries"][0]) == ["Pour essayer."]


def test_effacer_la_ligne_rend_la_phrase_et_chacun_a_les_siennes(cours):
    h, _ = compte()
    autre, _ = compte()
    acheter(h)
    noter(h, "Pour essayer.", "BTC-USD", "Bitcoin")
    acheter(autre)
    assert textes(journal(autre)["entries"][0]) == [] and journal(autre)["notes"] == []
    e, = journal(h)["entries"]
    assert client.delete(f"/api/journal/{e['id']}", headers=h).status_code == 204
    j = journal(h)
    assert j["entries"] == [] and [n["t"] for n in j["notes"]] == ["Pour essayer."]


def test_un_compte_neuf_et_un_actif_illisible(cours):
    h, _ = compte()
    assert journal(h) == {"entries": [], "notes": []}
    noter(h, "Bonjour", "pas un actif !", attendu=400)
    assert noter(h, "Bonjour")["note"]["s"] == ""


def test_la_cloche_dit_le_nom_de_l_actif_et_un_vrai_signe_moins(cours):
    h, _ = compte()
    acheter(h, stop=90.0, objectif=120.0)
    cours["BTC-USD"] = (88.0, 0.0)
    pf(h)                                                                    # lire le compte exécute les stops touchés
    l = client.get("/api/community/notifications", headers=h).json()["notifications"]
    n, = [x for x in l if x["type"] == "position_closed"]
    assert n["title"] == "Bitcoin : stop touché" and n["link"] == "/journal"
    assert "s'est fermée toute seule" in n["message"] and "−" in n["message"] and "·" not in n["message"], n["message"]
    e, = journal(h)["entries"]
    assert e["setup"] == "stop" and "Achat." in e["pre_trade_notes"] and "·" not in e["pre_trade_notes"] and "Résultat : −" in e["pre_trade_notes"]


# ── Ce que la personne écrit, et ce que le site écrit seul ───────────────────

def test_les_mots_de_la_personne_se_lisent_comme_a_l_ecran():
    """Les mêmes exemples que la page (essais/journal.mjs) : les faits, le constat et les questions sans réponse n'en sont pas."""
    for x in json.loads((Path(__file__).parents[2] / "frontend/essais/journal.json").read_text(encoding="utf-8")):
        assert mots_du_journal.mots({"pre_trade_notes": x["avant"], "post_trade_notes": x["apres"]}) == x["mots"], x["dit"]


def test_deux_achats_du_meme_actif_gardent_chacun_leur_resultat(cours):
    h, _ = compte()
    acheter(h, montant=1000)
    cours["BTC-USD"] = (125.0, 0.0)
    acheter(h, montant=200)
    cours["BTC-USD"] = (110.0, 0.0)
    vendre(h)
    petit, grand = sorted(journal(h)["entries"], key=lambda e: e["entry_price"], reverse=True)
    assert (grand["entry_price"], petit["entry_price"]) == (100, 125) and grand["pnl"] > 90 and petit["pnl"] < -20
    assert "Achat de 1 000,00 €" in grand["pre_trade_notes"].replace("\u202f", " ") and "sur 1 000,00 € engagés" in grand["pre_trade_notes"].replace("\u202f", " ")
    assert "Achat de 200,00 €" in petit["pre_trade_notes"] and "sur 200,00 € engagés" in petit["pre_trade_notes"]


def test_une_ligne_retiree_n_en_prend_pas_une_autre(cours):
    """La ligne du premier achat est effacée : à sa vente, elle ne remplit pas celle du second."""
    h, uid = compte()
    acheter(h, montant=1000)
    premiere, = journal(h)["entries"]
    client.delete(f"/api/journal/{premiere['id']}", headers=h)
    cours["BTC-USD"] = (125.0, 0.0)
    acheter(h, montant=200)
    vendre(h)
    assert sorted((e["entry_price"], e["quantity"]) for e in journal(h)["entries"]) == [(100, 10), (125, 1.6)]


def test_les_mots_ecrits_pendant_que_l_achat_court_survivent_a_la_vente(cours):
    h, _ = compte()
    acheter(h, stop=90)
    e, = journal(h)["entries"]
    client.put(f"/api/journal/{e['id']}", headers=h, json={
        "pre_trade_notes": f"{e['pre_trade_notes']}\nJe tente un rebond.", "post_trade_notes": "À relire dimanche."})
    vendre(h)
    e, = journal(h)["entries"]
    assert mots_du_journal.mots(e) == ["Je tente un rebond.", "À relire dimanche."] and "Résultat" in e["pre_trade_notes"]


def _semaine_de(uid):
    maintenant = datetime.now(timezone.utc)
    return asyncio.run(_ma_semaine({"id": uid, "user_type": "email"}, maintenant - timedelta(days=2), maintenant + timedelta(days=1)))


def test_la_semaine_compte_les_trades_ou_la_personne_a_mis_un_mot(cours):
    h, uid = compte()
    for s in ("BTC-USD", "ETH-USD", "AAPL"):
        acheter(h, symbol=s)
        vendre(h, symbol=s)
    assert (_semaine_de(uid)["trades"], _semaine_de(uid)["journal"]) == (3, 0)          # le site a rempli trois lignes, elle aucune
    noter(h, "Pour essayer.", "BTC-USD", "Bitcoin")
    assert _semaine_de(uid)["journal"] == 1
    ligne = next(e for e in journal(h)["entries"] if e["symbol"] == "ETH-USD")
    client.put(f"/api/journal/{ligne['id']}", headers=h, json={"post_trade_notes": "Sorti trop tôt."})
    client.post("/api/journal", headers=h, json={"symbol": "AAPL", "direction": "LONG", "post_trade_notes": "Je la connais bien."})
    client.post("/api/journal", headers=h, json={"symbol": "AAPL", "direction": "LONG", "post_trade_notes": "Et je l'aime."})
    assert _semaine_de(uid)["journal"] == 3                                             # jamais plus de notes que de trades


def test_le_defi_compte_les_notes_ecrites_pas_les_achats(cours):
    h, uid = compte()
    du_journal, lundi = next(d for d in defi.DEFIS if d["id"] == "journal"), defi.lundi_de()
    n = lambda: asyncio.run(defi.progression(uid, du_journal, lundi))                   # noqa: E731
    acheter(h)
    vendre(h)
    assert n() == 0
    noter(h, "Pour essayer.", "BTC-USD", "Bitcoin")
    noter(h, "Journée calme.")
    client.post("/api/journal", headers=h, json={"symbol": "AAPL", "direction": "LONG", "pre_trade_notes": "Je la connais bien."})
    assert n() == 3
