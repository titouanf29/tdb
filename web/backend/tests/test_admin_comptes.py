"""L'administration voit vraiment les comptes, et apprend chaque inscription."""

import asyncio
import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write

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
              ("get", f"/api/admin/messages/{uid}")]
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
    venus = [i for i in ids("search=zarbi_&tri=venue") if i in (a, b)]
    assert venus == [a, b]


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
    assert set(apres["site"]) == {"maintenance", "inscriptions_ouvertes", "erreurs_24h", "derniere_erreur"}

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
