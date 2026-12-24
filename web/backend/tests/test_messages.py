"""Une personne et l'équipe s'écrivent, même quand le compte est suspendu."""

import asyncio
import random
import time

from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.services import messages_equipe

client = TestClient(app)
MOI = "/api/community/messages-equipe"


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(80, 199)}.{random.randint(0, 250)}.{random.randint(1, 250)}"}


def _compte(prefixe="parle"):
    n = f"{int(time.time() * 1000)}{random.randint(10, 99)}"
    ip = _ip()
    email = f"{prefixe}.{n}@example.com"
    r = client.post("/api/auth/register", headers=ip, json={
        "email": email, "password": "Bonjour2026", "username": f"{prefixe}{n[-9:]}", "first_name": "Camille"})
    assert r.status_code == 201, r.text
    d = r.json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}", **ip}, email


def _admin():
    uid, h, _ = _compte("chefm")
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (uid,)))
    return uid, h


def _notes(h, type_):
    return [n for n in client.get("/api/community/notifications", headers=h).json()["notifications"] if n["type"] == type_]


def test_l_aller_retour_complet():
    _, ah = _admin()
    uid, h, _ = _compte()
    assert client.get(MOI, headers=h).json() == {"conversations": []}

    r = client.post(MOI, headers=h, json={"texte": "  Bonjour, la page reste blanche.  ", "sujet": "Un bug"})
    assert r.status_code == 200, r.text
    tid = r.json()["id"]
    # Un deuxième message sans rien préciser continue la même conversation.
    assert client.post(MOI, headers=h, json={"texte": "Depuis ce matin."}).json()["id"] == tid

    boite = client.get("/api/admin/messages?filtre=sans_reponse", headers=ah).json()
    ligne = next(c for c in boite["conversations"] if c["user_id"] == uid)
    assert ligne["attend"] and ligne["prenom"] == "Camille" and ligne["dernier"]["texte"] == "Depuis ce matin."
    assert boite["sans_reponse"] >= 1
    # Deux messages d'affilée, une seule notification pour l'équipe, qui mène à la conversation.
    notes = [n for n in _notes(ah, "admin_message") if f"compte={uid}" in n["link"]]
    assert len(notes) == 1

    r = client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": "Merci, c'est corrigé."})
    assert r.status_code == 200 and r.json()["id"] == tid
    assert [m["de"] for m in r.json()["conversation"]["messages"]] == ["personne", "personne", "equipe"]
    c = client.get(MOI, headers=h).json()["conversations"]
    assert len(c) == 1 and c[0]["sujet"] == "Un bug" and c[0]["etat"] == "ouverte" and c[0]["non_lus"] == 1
    assert [m["de"] for m in c[0]["messages"]] == ["moi", "moi", "equipe"]
    assert c[0]["messages"][0]["texte"] == "Bonjour, la page reste blanche." and c[0]["maj"] == c[0]["messages"][-1]["le"]
    note = _notes(h, "ticket_reply")[0]
    assert note["link"] == f"/support?ticket={tid}" and not note["is_read"]
    assert not any(x["user_id"] == uid for x in
                   client.get("/api/admin/messages?filtre=sans_reponse", headers=ah).json()["conversations"])

    assert client.post(f"{MOI}/{tid}/lu", headers=h).json() == {"ok": True, "non_lus": 0}
    assert client.get(MOI, headers=h).json()["conversations"][0]["non_lus"] == 0
    assert _notes(h, "ticket_reply")[0]["is_read"]

    # « C'est réglé », puis la personne réécrit : la conversation se rouvre.
    assert client.post(f"/api/admin/messages/{uid}/regler", headers=ah).status_code == 200
    assert client.get(MOI, headers=h).json()["conversations"][0]["etat"] == "fermee"
    r = client.post(MOI, headers=h, json={"texte": "Cela recommence.", "id": tid}).json()
    assert r["id"] == tid and r["conversation"]["etat"] == "ouverte"

    fil = client.get(f"/api/admin/messages/{uid}", headers=ah).json()
    assert fil["personne"]["prenom"] == "Camille"
    assert [m["de"] for m in fil["conversations"][0]["messages"]] == ["personne", "personne", "equipe", "personne"]


def test_l_equipe_ouvre_la_conversation():
    _, ah = _admin()
    uid, h, _ = _compte()
    assert client.get(f"/api/admin/messages/{uid}", headers=ah).json()["conversations"] == []
    r = client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": "Bonjour Camille.", "sujet": "Votre compte"})
    assert r.status_code == 200, r.text
    c = client.get(MOI, headers=h).json()["conversations"]
    assert c[0]["sujet"] == "Votre compte" and c[0]["non_lus"] == 1
    assert client.post("/api/admin/messages", headers=ah, json={"user_id": 99999999, "texte": "Bonjour"}).status_code == 404
    # Le journal retient le geste, jamais le texte.
    logs = client.get("/api/admin/audit-log", headers=ah).json()["logs"]
    assert any(l["action"] == "message" for l in logs) and not any("Bonjour Camille" in (l["details"] or "") for l in logs)


def test_chacun_chez_soi_et_les_valeurs_fausses():
    uid, h, _ = _compte()
    _, h2, _ = _compte("autre")
    tid = client.post(MOI, headers=h, json={"texte": "Bonjour"}).json()["id"]
    assert client.get(MOI, headers=h2).json()["conversations"] == []
    assert client.post(MOI, headers=h2, json={"texte": "Coucou", "id": tid}).status_code == 404
    assert client.post(f"{MOI}/{tid}/lu", headers=h2).status_code == 404
    for corps, code in (({"texte": "   "}, 400), ({"texte": "\x00"}, 400), ({}, 422), ({"texte": "a" * 5001}, 400),
                        ({"texte": "a", "id": 0}, 422), ({"texte": "a", "id": 10**12}, 422)):
        r = client.post(MOI, headers={**h, **_ip()}, json=corps)
        assert r.status_code == code, (corps, r.text)
    assert client.post(f"{MOI}/{10**12}/lu", headers=h).status_code == 422
    assert client.get(MOI).status_code == 401


def test_deux_envois_en_meme_temps_n_ouvrent_qu_une_conversation():
    uid, h, _ = _compte()

    async def ensemble():
        await asyncio.gather(*(messages_equipe.ecrire_a_l_equipe({"id": uid, "username": "x"}, t)
                               for t in ("Bonjour", "Bonjour", "Une question", "Bonjour")))
    asyncio.run(ensemble())
    c = client.get(MOI, headers=h).json()["conversations"]
    assert len(c) == 1
    # Le double appui n'est gardé qu'une fois quand rien ne s'est écrit entre les deux.
    assert len(c[0]["messages"]) <= 3


def test_une_reponse_arrivee_pendant_la_lecture_reste_non_lue():
    aid, ah = _admin()
    uid, h, _ = _compte()
    tid = client.post(MOI, headers=h, json={"texte": "Bonjour"}).json()["id"]
    client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": "Premier"})
    vu = client.get(MOI, headers=h).json()["conversations"][0]["messages"][-1]["id"]
    client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": "Second"})
    assert client.post(f"{MOI}/{tid}/lu", headers=h, json={"jusqu_a": vu}).json()["non_lus"] == 1
    client.post(f"{MOI}/{tid}/lu", headers=h)
    # Un autre onglet, en retard, ne remet rien en non lu.
    assert client.post(f"{MOI}/{tid}/lu", headers=h, json={"jusqu_a": 1}).json()["non_lus"] == 0


def test_un_compte_suspendu_ecrit_encore_et_rien_d_autre():
    _, ah = _admin()
    uid, h, email = _compte("puni")
    assert client.post(f"{MOI}/acces", headers=_ip(), json={"email": email, "password": "Bonjour2026"}).status_code == 409
    client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "Insultes répétées", "duree": "sans_fin"})

    tid = client.post(MOI, headers=h, json={"texte": "Je voudrais comprendre."}).json()["id"]
    client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": "Voici pourquoi."})
    assert client.get(MOI, headers=h).json()["conversations"][0]["messages"][-1]["texte"] == "Voici pourquoi."
    assert client.post(f"{MOI}/{tid}/lu", headers=h).status_code == 200
    for adresse in ("/api/auth/me", "/api/community/messages", "/api/community/my-tickets", f"/api/community/tickets/{tid}",
                    "/api/community/notifications", "/api/wallet/balance", "/api/users/settings"):
        r = client.get(adresse, headers=h)
        assert r.status_code == 403 and "Insultes répétées" in r.json()["detail"], adresse
    for adresse in ("/api/evenements", "/api/community/contact-admin"):
        assert client.post(adresse, headers=h, json={"type": "jeu", "subject": "a", "message": "b"}).status_code == 403

    # Déconnecté, il ne peut plus entrer, mais il peut encore écrire.
    r = client.post(f"{MOI}/acces", headers=_ip(), json={"email": email, "password": "Bonjour2026"})
    assert r.status_code == 200 and r.json()["motif"] == "Insultes répétées" and r.json()["jusqu_au"] is None
    porte = {"Authorization": f"Bearer {r.json()['access_token']}"}
    assert client.get(MOI, headers=porte).status_code == 200
    assert client.get("/api/auth/me", headers=porte).status_code == 403
    assert client.post("/api/auth/refresh", headers=porte).status_code == 403
    for faux in ({"email": email, "password": "Mauvais2026"}, {"email": "personne@example.com", "password": "Bonjour2026"}):
        assert client.post(f"{MOI}/acces", headers=_ip(), json=faux).status_code == 401


def test_les_anciennes_adresses_marchent_encore():
    _, ah = _admin()
    uid, h, _ = _compte("ancien")
    r = client.post("/api/community/contact-admin", headers=h, json={"subject": "Une idée", "message": "Un mode nuit."}).json()
    tid = r["ticket_id"]
    assert r["success"] and tid
    assert client.post("/api/community/contact-admin", headers=h,
                       json={"subject": "Encore", "message": "Et un mode jour."}).json()["ticket_id"] == tid
    assert client.post(f"/api/admin/tickets/{tid}/reply", headers=ah, json={"message": "Merci."}).status_code == 200
    d = client.get(f"/api/community/tickets/{tid}", headers=h).json()
    assert d["ticket"]["subject"] == "Une idée"
    assert [bool(m["is_admin"]) for m in d["messages"]] == [False, False, True]
    assert client.post(f"/api/community/tickets/{tid}/reply", headers=h, json={"content": "Parfait."}).status_code == 200
    t = client.get("/api/community/my-tickets", headers=h).json()["tickets"][0]
    assert t["id"] == tid and t["message_count"] == 4 and not t["last_from_admin"]
    # La nouvelle porte voit la même conversation.
    assert client.get(MOI, headers=h).json()["conversations"][0]["id"] == tid


def test_chercher_dans_la_boite():
    _, ah = _admin()
    uid, h, email = _compte("cherche")
    client.post(MOI, headers=h, json={"texte": "Le graphique du Zébulon_42 ne s'ouvre pas."})

    def trouve(q):
        r = client.get("/api/admin/messages", params={"q": q}, headers=ah)
        return uid in [c["user_id"] for c in r.json()["conversations"]]

    assert trouve("bulon_42") and trouve("GRAPHIQUE") and trouve(email[:20])
    assert not trouve("introuvable-xyz")


def test_les_messages_d_avant_ne_reviennent_pas_en_non_lus():
    """La colonne `lu_personne` naît sur une base qui a déjà des réponses."""
    uid, h, _ = _compte("vieux")
    client.get(MOI, headers=h)
    asyncio.run(execute_write("ALTER TABLE admin_tickets DROP COLUMN lu_personne"))
    asyncio.run(execute_write("INSERT INTO admin_tickets (user_id, subject, status, created_at, updated_at) "
                              "VALUES (?, 'Avant', 'open', '2026-01-01T00:00:00+00:00', '2026-01-01T00:00:00+00:00')", (uid,)))
    tid = asyncio.run(execute_query("SELECT id FROM admin_tickets WHERE user_id = ?", (uid,)))[0]["id"]
    asyncio.run(execute_write("INSERT INTO admin_ticket_messages (ticket_id, user_id, message, is_admin, created_at) "
                              "VALUES (?, 1, 'Réponse', 1, '2026-01-02T00:00:00+00:00')", (tid,)))
    messages_equipe._pret = False
    c = client.get(MOI, headers=h).json()["conversations"][0]
    assert c["id"] == tid and c["non_lus"] == 0
