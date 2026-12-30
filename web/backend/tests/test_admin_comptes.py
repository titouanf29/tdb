"""L'administration voit vraiment les comptes, et apprend chaque inscription."""

import asyncio
import re
import time
from datetime import datetime, timezone
from pathlib import Path

from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.services import journal_admin

client = TestClient(app)


def _compte(prefixe="admintest"):
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.55.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"{prefixe}.{n}@example.com", "password": "Bonjour2026", "username": f"{prefixe}{n % 10**7}"})
    assert r.status_code == 201, r.text
    d = r.json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}


def _admin():
    uid, h = _compte("chef")
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (uid,)))
    return uid, h


def test_l_equipe_est_prevenue_de_chaque_inscription():
    aid, ah = _admin()
    uid, _ = _compte("nouveau")
    notes = client.get("/api/community/notifications", headers=ah).json()["notifications"]
    n = next((x for x in notes if x["type"] == "admin_inscription"), None)
    assert n and n["title"].startswith("Nouvelle inscription") and f"compte={uid}" in n["link"]
    # La catégorie n'apparaît que pour l'équipe.
    cats = [c["id"] for c in client.get("/api/notifications/preferences", headers=ah).json()["categories"]]
    assert "admin" in cats


def test_la_fiche_montre_des_totaux_jamais_le_detail():
    aid, ah = _admin()
    uid, h = _compte("suivi")
    maintenant = datetime.now(timezone.utc).isoformat()
    # Le wallet est créé à l'inscription ; on lui donne un solde reconnaissable.
    client.get("/api/wallet/balance", headers=h)
    asyncio.run(execute_write("UPDATE wallet SET balance = 9500 WHERE user_id = ?", (f"web_{uid}",)))
    asyncio.run(execute_write(
        "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, created_at) "
        "VALUES (?, 'AAPL', 'LONG', 100, 5, 500, 1, 'open', ?)", (f"web_{uid}", maintenant)))
    client.post("/api/learn/progress/action", headers=h, json={"action": "analysis_open"})
    asyncio.run(execute_write(
        "INSERT INTO web_ai_chat (user_id, role, content, created_at) VALUES (?, 'user', 'Ma question secrète', ?)",
        (uid, maintenant)))
    client.put("/api/users/profile-preferences", headers=h, json={"goal": "tester", "markets": ["crypto", "matieres"]})

    liste = client.get(f"/api/admin/users?search=suivi", headers=ah).json()["users"]
    ligne = next(u for u in liste if u["id"] == uid)
    assert ligne["balance"] == 9500 and ligne["open_positions"] == 1

    r = client.get(f"/api/admin/users/{uid}", headers=ah)
    fiche = r.json()
    assert fiche["wallet"]["balance"] == 9500
    assert fiche["totaux"]["achats"] == 1 and fiche["totaux"]["positions_ouvertes"] == 1
    assert fiche["totaux"]["questions"] == 1
    assert fiche["profil"]["but"] == "tester" and fiche["profil"]["marches"] == ["crypto", "matieres"]
    assert fiche["user"]["suspendu"] is False and fiche["user"]["vu_le"]

    r2 = client.get(f"/api/admin/users/{uid}/activite", headers=ah)
    act = r2.json()
    fois = {x["cle"]: x["fois"] for x in act["usages"]}
    assert fois["analyse"] == 1 and fois["achat"] == 1 and fois["nord"] == 1 and act["jours_venus"] == 1
    # Ni l'actif acheté, ni la question posée, ni l'empreinte du mot de passe.
    for secret in ("AAPL", "secrète", "password_hash", "chat_history"):
        assert secret not in r.text and secret not in r2.text

    r = client.post(f"/api/admin/users/{uid}/adjust-wallet", headers=ah, json={"amount": 250, "reason": "test"})
    assert r.status_code == 200, r.text
    w = asyncio.run(execute_query("SELECT balance FROM wallet WHERE user_id = ?", (f"web_{uid}",)))
    assert w[0]["balance"] == 9750

    # Un compte ordinaire n'y a pas accès.
    assert client.get(f"/api/admin/users/{uid}/activite", headers=h).status_code in (401, 403)


# ── Suspendre, rouvrir ───────────────────────────────────────────────────────

def test_suspendre_ferme_toutes_les_sessions_et_dit_pourquoi():
    aid, ah = _admin()
    uid, h = _compte("ferme")
    # Le motif est obligatoire : la personne le lira.
    assert client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "  ", "duree": "7j"}).status_code == 400
    assert client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"duree": "7j"}).status_code == 422
    assert client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "x", "duree": "3 ans"}).status_code == 422

    r = client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "Insultes répétées", "duree": "7j"})
    assert r.status_code == 200, r.text
    s = r.json()["user"]
    assert s["suspendu"] and s["suspension"]["motif"] == "Insultes répétées"
    jours = (datetime.fromisoformat(s["suspension"]["jusqu_au"]) - datetime.now(timezone.utc)).total_seconds() / 86400
    assert 6.9 < jours <= 7

    # Le jeton d'avant ne passe plus, tout de suite.
    r = client.get("/api/auth/me", headers=h)
    assert r.status_code == 403 and "Insultes répétées" in r.json()["detail"]
    # Et la liste des suspendus la retrouve.
    liste = client.get("/api/admin/users?suspendus=true&tri=venue&limit=200", headers=ah).json()["users"]
    assert uid in [u["id"] for u in liste] and all(u["suspendu"] for u in liste if u["id"] == uid)

    assert client.post(f"/api/admin/users/{uid}/rouvrir", headers=ah).json()["user"]["suspendu"] is False
    assert client.get("/api/auth/me", headers=h).status_code == 200

    journal = [(l["action"], l["details"]) for l in client.get("/api/admin/audit-log", headers=ah).json()["logs"]
               if l["admin_id"] == aid]
    assert [a for a, _ in journal] == ["unban_user", "ban_user"]
    assert f"Compte {uid} suspendu" in journal[1][1] and "Insultes répétées" in journal[1][1]


def test_une_suspension_echue_se_leve_toute_seule():
    _, ah = _admin()
    uid, h = _compte("echue")
    client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "Un essai", "duree": "30j"})
    assert client.get("/api/auth/me", headers=h).status_code == 403
    asyncio.run(execute_write("UPDATE web_users SET suspendu_jusqu_au = ? WHERE id = ?",
                              ("2020-01-01T00:00:00+00:00", uid)))
    # Terminée, elle quitte la liste avant même que la personne revienne.
    liste = client.get("/api/admin/users?suspendus=true&limit=200", headers=ah).json()["users"]
    assert uid not in [u["id"] for u in liste]
    assert client.get("/api/auth/me", headers=h).status_code == 200
    assert client.get(f"/api/admin/users/{uid}", headers=ah).json()["user"]["suspendu"] is False


def test_ni_soi_meme_ni_un_autre_administrateur():
    aid, ah = _admin()
    autre, oh = _admin()
    for cible in (aid, autre):
        r = client.post(f"/api/admin/users/{cible}/suspendre", headers=ah, json={"motif": "Un essai", "duree": "sans_fin"})
        assert r.status_code == 400
        # Les anciens gestes ne contournent pas la règle.
        for geste in ("ban", "delete"):
            r = client.post("/api/admin/users/action", headers=ah, json={"user_id": cible, "action": geste, "reason": "essai"})
            assert r.status_code == 400, r.text
    assert client.get("/api/admin/check", headers=oh).json()["is_admin"] is True
    assert client.post("/api/admin/promote", headers=ah, json={"user_id": aid, "promote": False}).status_code == 400
    # Un compte qui n'existe pas, ou un numéro trop grand pour la base.
    for n in (999999999, 99999999999999):
        assert client.post(f"/api/admin/users/{n}/suspendre", headers=ah,
                           json={"motif": "Un essai", "duree": "7j"}).status_code == 404


def test_un_compte_ordinaire_n_administre_rien():
    uid, h = _compte("curieux")
    essais = [("get", "/api/admin/aujourdhui"), ("get", "/api/admin/usages"), ("get", "/api/admin/retention"),
              ("get", "/api/admin/users"), ("get", f"/api/admin/users/{uid}"), ("get", "/api/admin/messages"),
              ("get", f"/api/admin/messages/{uid}"), ("get", "/api/weekly-prep"), ("post", "/api/weekly-prep/refresh")]
    for methode, adresse in essais:
        assert getattr(client, methode)(adresse, headers=h).status_code == 403, adresse
        assert getattr(client, methode)(adresse).status_code == 401, adresse
    for adresse, corps in ((f"/api/admin/users/{uid}/suspendre", {"motif": "Un essai", "duree": "7j"}),
                           (f"/api/admin/users/{uid}/rouvrir", {}), ("/api/admin/messages", {"user_id": uid, "texte": "a"}),
                           (f"/api/admin/messages/{uid}/regler", {})):
        assert client.post(adresse, headers=h, json=corps).status_code == 403, adresse


def test_chercher_et_trier_les_comptes():
    _, ah = _admin()
    n = int(time.time() * 1000) % 10**7
    a, _ = _compte("Zarbi_a")
    b, _ = _compte("zarbi_b")
    asyncio.run(execute_write("UPDATE web_users SET first_name = ?, last_active = '2020-01-01T00:00:00+00:00', "
                              "last_login = NULL WHERE id = ?", (f"Gontran{n}", b)))
    asyncio.run(execute_write("UPDATE web_users SET last_active = '2021-01-01T00:00:00+00:00' WHERE id = ?", (a,)))

    def ids(q):
        return [u["id"] for u in client.get(f"/api/admin/users?limit=200&{q}", headers=ah).json()["users"]]

    # Sans tenir compte des majuscules (PostgreSQL les distingue), et par prénom.
    assert ids(f"search=gontran{n}") == [b] and ids(f"search=GONTRAN{n}") == [b]
    # « _ » est une lettre cherchée, pas un joker.
    assert {a, b} <= set(ids("search=zarbi_")) and ids("search=zarbi%25") == []
    def venus():
        return [i for i in ids("search=zarbi_&tri=venue") if i in (a, b)]
    assert venus() == [a, b]
    # La liste se range par ce qu'elle montre : une connexion plus récente que la dernière page vue compte aussi.
    asyncio.run(execute_write("UPDATE web_users SET last_login = NULL WHERE id = ?", (a,)))
    asyncio.run(execute_write("UPDATE web_users SET last_login = '2022-01-01T00:00:00+00:00' WHERE id = ?", (b,)))
    assert venus() == [b, a]


def test_une_position_fermee_de_force_ne_rend_l_argent_qu_une_fois():
    _, ah = _admin()
    uid, h = _compte("force")
    client.get("/api/wallet/balance", headers=h)
    asyncio.run(execute_write("UPDATE wallet SET balance = 9000 WHERE user_id = ?", (f"web_{uid}",)))
    asyncio.run(execute_write(
        "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, created_at) "
        "VALUES (?, 'AAPL', 'LONG', 100, 5, 500, 1, 'open', ?)", (f"web_{uid}", datetime.now(timezone.utc).isoformat())))
    pid = asyncio.run(execute_query("SELECT id FROM positions WHERE user_id = ?", (f"web_{uid}",)))[0]["id"]

    from api.routes import admin as A

    async def deux():
        return await asyncio.gather(*(A.force_close_position(pid, {"id": 0}) for _ in range(2)), return_exceptions=True)
    rendus = asyncio.run(deux())
    assert sum(1 for x in rendus if isinstance(x, dict)) == 1
    solde = asyncio.run(execute_query("SELECT balance FROM wallet WHERE user_id = ?", (f"web_{uid}",)))[0]["balance"]
    assert solde == 9500


# ── Le premier écran et les usages ───────────────────────────────────────────

def test_aujourd_hui_et_les_usages_comptent_les_gens_sans_l_equipe():
    _, ah = _admin()
    avant = client.get("/api/admin/aujourdhui", headers=ah).json()
    u_avant = {u["cle"]: u for u in client.get("/api/admin/usages", headers=ah).json()["usages"]}
    uid, h = _compte("venu")
    _admin()  # un membre de l'équipe de plus ne change aucun nombre
    for t in ("jeu", "jeu", "presse", "strategie", "nord", "lecon", "analyse"):
        assert client.post("/api/evenements", headers=h, json={"type": t}).json() == {"ok": True}

    apres = client.get("/api/admin/aujourdhui", headers=ah).json()
    for quand in ("aujourdhui", "jours_7", "jours_30"):
        assert apres["venus"][quand]["n"] == avant["venus"][quand]["n"] + 1
        assert apres["nouveaux"][quand]["n"] == avant["nouveaux"][quand]["n"] + 1
    assert len(apres["courbe"]) == 30 and apres["courbe"][-1]["venus"] == apres["venus"]["aujourdhui"]["n"]
    assert set(apres["site"]) == {"maintenance", "inscriptions_ouvertes", "erreurs_24h", "derniere_erreur",
                                  "pannes_24h", "derniere_panne"}

    u_apres = {u["cle"]: u for u in client.get("/api/admin/usages", headers=ah).json()["usages"]}
    assert set(u_apres) == {"lecon", "achat", "jeu", "strategie", "presse", "nord", "alerte", "analyse"}
    # Deux « jeu » coup sur coup n'en font qu'un.
    for cle in ("jeu", "presse", "strategie", "nord", "lecon", "analyse"):
        for p in ("jours_7", "jours_30"):
            assert u_apres[cle][p]["personnes"] == u_avant[cle][p]["personnes"] + 1
            assert u_apres[cle][p]["fois"] == u_avant[cle][p]["fois"] + 1
    assert u_apres["achat"] == u_avant["achat"]


def test_les_achats_fictifs_ne_disent_pas_a_qui_ils_sont():
    _, ah = _admin()
    uid, h = _compte("discret")
    asyncio.run(execute_write(
        "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, created_at) "
        "VALUES (?, 'AIR.PA', 'LONG', 100, 5, 500, 1, 'open', '2099-01-01T00:00:00+00:00')", (f"web_{uid}",)))
    for statut in ("open", "all"):
        r = client.get(f"/api/admin/positions?status={statut}&limit=5", headers=ah)
        p = r.json()["positions"][0]
        assert p["symbol"] == "AIR.PA" and p["amount"] == 500 and p["id"] and r.json()["total"] >= 1
        assert not {"user_id", "email", "username"} & set(p) and "discret" not in r.text and f"web_{uid}" not in r.text
    assert client.post(f"/api/admin/positions/{p['id']}/close", headers=ah).status_code == 200


# ── Le journal des actions ───────────────────────────────────────────────────

def _journal(h, qui):
    """Ce qu'on a noté de cette personne, du plus récent au plus ancien."""
    return [l for l in client.get("/api/admin/audit-log?limit=200", headers=h).json()["logs"] if l["admin_id"] == qui]


def test_le_journal_dit_de_qui_l_on_parle():
    aid, ah = _admin()
    uid, h = _compte("nommee")
    asyncio.run(execute_write("UPDATE web_users SET first_name = 'Camille' WHERE id = ?", (uid,)))
    email = client.get("/api/auth/me", headers=h).json()["email"]
    for texte in ("Bonjour.", "Vous me lisez ?", "À bientôt."):
        assert client.post("/api/admin/messages", headers=ah, json={"user_id": uid, "texte": texte}).status_code == 200
    client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "Insultes, voir compte 12", "duree": "7j"})
    client.get("/api/wallet/balance", headers=ah)
    fil = client.get(f"/api/admin/messages/{uid}", headers=ah).json()["conversations"][0]["id"]
    client.post(f"/api/admin/tickets/{fil}/close", headers=ah)

    regle, suspendue, messages = _journal(ah, aid)
    camille = {"id": uid, "nom": "Camille", "email": email}
    # La même ligne n'est pas écrite trois fois, et une conversation mène à la personne.
    assert messages["phrase"] == "3 messages envoyés" and messages["fois"] == 3
    assert regle["phrase"] == "Conversation réglée"
    assert messages["personne"] == suspendue["personne"] == regle["personne"] == camille
    assert suspendue["phrase"].startswith("Compte suspendu jusqu'au ") and suspendue["phrase"].endswith("voir compte 12")
    assert not any(str(uid) in l["phrase"] for l in (regle, suspendue, messages))
    # En base, toujours des numéros : effacer le compte n'y laisse ni nom ni adresse.
    assert client.post("/api/admin/users/action", headers=ah, json={"user_id": uid, "action": "delete"}).status_code == 200
    lignes = _journal(ah, aid)
    assert [l["phrase"] for l in lignes[:2]] == ["Compte supprimé avec toutes ses données", "Conversation réglée"]
    assert lignes[0]["personne"] == lignes[2]["personne"] == {"id": uid, "nom": None, "email": None}
    assert email not in str(lignes) and "Camille" not in str(lignes)


def test_le_journal_se_lit_en_francais_meme_les_vieilles_lignes():
    # Chaque geste que le serveur note a sa phrase (« asset_request_{status} » : au moins une par début de nom).
    notes = "".join(f.read_text(encoding="utf-8") for f in (Path(__file__).parents[1] / "api" / "routes").glob("*.py"))
    codes = {c for appel in re.findall(r'log_admin_action\(\s*admin\["id"\],([^,]*),', notes) for c in re.findall(r'"([a-z_]+)[{"]', appel)}
    assert {"ban_user", "message", "reglage", "promote_admin", "demote_admin", "grant_premium", "asset_request_"} <= codes
    assert [c for c in codes if not any(g == c or (c.endswith("_") and g.startswith(c)) for g in journal_admin.GESTES)] == []
    dit = journal_admin.phrase
    assert dit("ban_user", "Banned user 12: spam") == "Compte suspendu"
    assert dit("adjust_wallet", "Adjusted wallet for user 12 by 500.0: cadeau") == "Argent fictif modifié"
    assert dit("adjust_wallet", "Argent fictif du compte 12 : +1 500,00 €. Depuis la fiche") == "Argent fictif : +1 500,00 €"
    assert dit("broadcast", "Sent broadcast: Pause ce soir") == "Annonce envoyée à tous : « Pause ce soir »"
    assert dit("asset_request_added", "Asset request 3: SOI.PA added") == "Actif demandé, ajouté au site : SOI.PA"
    assert dit("grant_premium", "Granted premium to user 12 for 30 days") == "Premium offert pour 30 jours"
    assert dit("un_geste_a_venir", "Something 12") == "Autre geste"
    # À qui mène chaque ligne ; un texte libre ne désigne personne.
    vise = journal_admin.visee
    assert vise("ban_user", "Banned user 12: spam") == (None, 12) and vise("ticket_reply", "Replied to ticket 4") == ("admin_tickets", 4)
    assert vise("asset_request_accepted", "Asset request 3 (SOI.PA): accepted") == ("asset_requests", 3)
    assert vise("broadcast", "Sent broadcast: Le compte 12 a gagné") is None


def test_un_signalement_mene_a_son_bloc_et_la_decision_se_retrouve_au_journal():
    aid, ah = _admin()
    uid, h = _compte("auteur")
    _, h2 = _compte("temoin")
    m = client.post("/api/community/messages", headers=h, json={"content": "Un message qui sera signalé"}).json()["message"]["id"]
    assert client.post(f"/api/community/messages/{m}/signaler", headers=h2, json={"motif": "hors sujet"}).status_code == 200
    notes = client.get("/api/community/notifications", headers=ah).json()["notifications"]
    assert next(n["link"] for n in notes if n["type"] == "admin_signalement") == "/admin?section=support&voir=signalements"
    assert client.post(f"/api/community/admin/signalements/{m}", headers=ah, json={"action": "supprimer"}).status_code == 200
    ligne = _journal(ah, aid)[0]
    assert ligne["phrase"] == "Message signalé, supprimé de la Communauté" and ligne["personne"]["id"] == uid
    assert "sera signalé" not in str(ligne)


def test_une_demande_d_actif_acceptee_reste_a_faire():
    aid, ah = _admin()
    uid, h = _compte("demandeur")
    asyncio.run(execute_write("UPDATE web_users SET first_name = 'Lucie' WHERE id = ?", (uid,)))

    def a_faire():
        return client.get("/api/admin/aujourdhui", headers=ah).json()["actifs_demandes"]
    avant = a_faire()
    assert client.post("/api/market/request-asset", headers=h, json={"symbol": f"ZZ{uid}.PA", "reason": "Je le suis"}).status_code == 200
    d = next(x for x in client.get("/api/admin/asset-requests", headers=ah).json()["requests"] if x["user_id"] == uid)
    assert d["first_name"] == "Lucie" and a_faire() == avant + 1
    # Acceptée, elle n'est pas encore sur le site : elle ne disparaît pas de la liste des choses à faire.
    assert client.post("/api/admin/asset-requests/action", headers=ah, json={"request_id": d["id"], "action": "approve"}).status_code == 200
    assert a_faire() == avant + 1
    # Une question posée : c'est à la personne de répondre.
    assert client.post(f"/api/admin/asset-requests/{d['id']}/question", headers=ah, json={"message": "Laquelle ?"}).status_code == 200
    assert a_faire() == avant
    assert client.post("/api/admin/asset-requests/action", headers=ah, json={"request_id": d["id"], "action": "reject"}).status_code == 200


def test_fermer_les_inscriptions_laisse_une_trace():
    aid, ah = _admin()

    def regler(cle, valeur):
        assert client.post("/api/admin/settings", headers=ah, json={"key": cle, "value": valeur}).status_code == 200
    try:
        for valeur in ("false", "false", "true"):
            regler("registration_enabled", valeur)
    finally:
        regler("registration_enabled", "true")
    regler("essai_secret", "ma-valeur-cachee")
    lignes = _journal(ah, aid)
    # Le même réglage reposé n'est pas un geste, et une valeur inconnue ne s'écrit pas.
    assert [l["phrase"] for l in lignes] == ["Réglage changé : essai_secret", "Inscriptions rouvertes", "Inscriptions fermées"]
    assert all(l["personne"] is None for l in lignes) and "cachee" not in str(lignes)
    asyncio.run(execute_write("DELETE FROM admin_settings WHERE key = 'essai_secret'"))


# ── Les annonces ─────────────────────────────────────────────────────────────

def test_une_annonce_dit_a_combien_de_gens_et_se_retire_partout():
    _, ah = _admin()
    avant = client.get("/api/admin/broadcasts", headers=ah).json()["destinataires"]
    uid, h = _compte("lectrice")
    puni, _ = _compte("puni")
    _admin()  # l'équipe ne compte pas
    client.post(f"/api/admin/users/{puni}/suspendre", headers=ah, json={"motif": "Un essai", "duree": "7j"})
    apres = client.get("/api/admin/broadcasts", headers=ah).json()["destinataires"]
    assert apres == {"personnes": avant["personnes"] + 1, "suspendus": avant["suspendus"] + 1}

    def recues():
        cloche = [b["title"] for b in client.get("/api/admin/broadcasts/public", headers=h).json()["broadcasts"]]
        fil = [m["content"] for m in client.get("/api/community/messages?limit=100", headers=h).json()["messages"]]
        return cloche, fil

    n = str(time.time())
    for titre in (f"Garder {n}", f"Retirer {n}"):
        client.post("/api/admin/broadcast", headers=ah, json={"title": titre, "message": f"Mot {n}", "type": "info"})
    cloche, fil = recues()
    assert cloche[:2] == [f"Retirer {n}", f"Garder {n}"] and fil.count(f"Mot {n}") == 2
    ligne = next(b for b in client.get("/api/admin/broadcasts", headers=ah).json()["broadcasts"] if b["title"] == f"Retirer {n}")
    assert client.delete(f"/api/admin/broadcast/{ligne['id']}", headers=ah).status_code == 200
    cloche, fil = recues()
    assert f"Retirer {n}" not in cloche and f"Garder {n}" in cloche and fil.count(f"Mot {n}") == 1
    assert client.delete(f"/api/admin/broadcast/{ligne['id']}", headers=ah).status_code == 404


def test_un_compte_abonne_se_voit_meme_suspendu():
    """Suspendre n'arrête pas un abonnement : l'équipe doit le savoir avant."""
    from api.routes import premium
    asyncio.run(premium._init_abonnement())
    aid, ah = _admin()
    uid, _ = _compte("abonne")
    lire = lambda: client.get(f"/api/admin/users/{uid}", headers=ah).json()["user"]
    assert lire()["abonne"] is False
    poser = lambda statut: asyncio.run(execute_write(
        "UPDATE web_users SET stripe_subscription_id = 'sub_essai', premium_statut = ? WHERE id = ?", (statut, uid)))
    for statut, attendu in (("active", True), ("annulation_programmee", True), ("impaye", True), ("termine", False), ("retracte", False)):
        poser(statut)
        assert lire()["abonne"] is attendu, statut
    poser("active")
    r = client.post(f"/api/admin/users/{uid}/suspendre", headers=ah, json={"motif": "Insultes répétées", "duree": "7j"})
    assert r.json()["user"]["abonne"] is True and "sub_essai" not in r.text


def test_pourquoi_l_ia_se_tait():
    from api.routes.admin import _panne_ia

    def panne(*details):
        return _panne_ia([{"key": d is not None, "ok": d == "ok", "detail": d} for d in details])
    assert panne("ok", None) is None
    assert panne(None, None) == "sans_cle"
    assert panne("essai a répondu 401 invalid_api_key", None) == "cle_refusee"
    assert panne("essai a répondu 429 rate_limit_exceeded") == "limite"
    assert panne("ConnectTimeout") == "muette" and panne("essai a répondu 503") == "muette"
