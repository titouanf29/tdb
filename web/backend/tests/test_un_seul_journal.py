"""Un seul journal : la phrase écrite dans l'espace se lit avec l'achat dont elle parle."""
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
