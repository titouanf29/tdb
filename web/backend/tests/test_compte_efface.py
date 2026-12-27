"""Le compte effacé ne laisse rien, et l'export rend tout ce qui a été gardé."""

import asyncio
import inspect
import re
import secrets
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.database import USE_POSTGRES, execute_query, execute_write
from api.routes import users
from main import app

MDP = "Bonjour2026"
API = Path(users.__file__).resolve().parents[1]
LE = "2026-12-24T10:00:00+00:00"


def _ip():
    return {"X-Forwarded-For": "10." + ".".join(str(secrets.randbelow(250)) for _ in range(3))}


def _compte(**corps):
    c = TestClient(app)
    email = f"efface_{secrets.token_hex(8)}@example.com"
    r = c.post("/api/auth/register", headers=_ip(),
               json={"email": email, "password": MDP, "first_name": "Zoé", **corps})
    assert r.status_code == 201, r.text
    return c, r.json()["user"]["id"], email, {"Authorization": f"Bearer {r.json()['access_token']}"}


def _effacer(c, h, mdp=MDP):
    return c.request("DELETE", "/api/users/me", headers={**h, **_ip()}, json={"password": mdp, "confirm": "SUPPRIMER"})


async def _tables_neuves():
    """Celles qui ne naissent qu'à la première visite, dans leur vraie forme."""
    from api.routes import community, espace, strategies
    from api.services import defi, evenements, notifications
    from api.routes import _lectures
    await evenements.init()
    await notifications.init()
    await community.init_communaute()
    await defi.init()
    await _lectures.init()
    await strategies._table()
    await espace.init()


async def _remplir(uid, autre):
    """Une ligne dans chaque table du contrat, pour `uid`, et ses pendants chez `autre`."""
    e = execute_write
    for u in (uid, autre):
        await e("INSERT INTO notif_preferences (user_id, reglages, maj) VALUES (?, '{\"calme\": {\"actif\": true}}', ?)", (u, LE))
        await e("INSERT INTO evenements (user_id, type, jour, cree_le) VALUES (?, 'visite', '2020-01-01', ?)", (u, LE))
        await e("INSERT INTO defi_participants (user_id, semaine, rejoint_le) VALUES (?, '2020-S01', ?)", (u, LE))
        await e("INSERT INTO analyses_lues (user_id, symbol, timeframe, lu_le) VALUES (?, 'AAPL', 'swing', ?)", (u, LE))
        await e("INSERT INTO espace_reglages (user_id, reglages, maj) VALUES (?, '{\"taille\": 115}', ?)", (u, LE))
        await e("INSERT INTO espace_notes (user_id, sujet, texte, cree_le) VALUES (?, 'Or', 'à relire', ?)", (u, LE))
        await e("INSERT INTO espace_ordres (user_id, cle, reponse, cree_le) VALUES (?, 'cle-essai-1', '{}', ?)", (u, LE))
        await e("INSERT INTO user_profile (user_id, goal, markets, updated_at) VALUES (?, 'tester', '[\"europe\"]', ?)", (u, LE))
        await e("INSERT INTO user_lessons (user_id, lesson_key, quiz_score, completed_at) VALUES (?, 'serie/lecon-28', 100, ?)", (u, LE))
        await e("INSERT INTO strategies (user_id, nom, regles, active, created_at, updated_at) VALUES (?, 'Mienne', '{\"sens\": \"achat\"}', 0, ?, ?)", (u, LE, LE))
        await e("INSERT INTO community_messages (user_id, content, created_at) VALUES (?, 'bonjour', ?)", (u, LE))
        await e("INSERT INTO premium_requests (user_id, message, created_at) VALUES (?, 'svp', ?)", (u, LE))
        await e("INSERT INTO admin_tickets (user_id, subject, created_at, updated_at) VALUES (?, 'aide', ?, ?)", (u, LE, LE))
        ids = {t: (await execute_query(f"SELECT id FROM {t} WHERE user_id = ?", (u,)))[0]["id"]
               for t in ("community_messages", "premium_requests", "admin_tickets")}
        lui = autre if u == uid else uid
        await e("INSERT INTO community_signalements (message_id, user_id, motif, cree_le) VALUES (?, ?, 'x', ?)", (ids["community_messages"], lui, LE))
        for auteur, genre in ((u, "user"), (0, "admin")):
            await e("INSERT INTO premium_request_messages (request_id, sender_id, sender_type, message, created_at) VALUES (?, ?, ?, 'm', ?)",
                    (ids["premium_requests"], auteur, genre, LE))
            await e("INSERT INTO admin_ticket_messages (ticket_id, user_id, message, is_admin, created_at) VALUES (?, ?, 'm', ?, ?)",
                    (ids["admin_tickets"], auteur, int(genre == "admin"), LE))
        if u == uid:
            siens = ids
    return siens


async def _restes(uid):
    """Les tables où le numéro du compte apparaît encore."""
    if USE_POSTGRES:
        cols = await execute_query("SELECT table_name AS t, column_name AS c, data_type AS d FROM information_schema.columns "
                                   "WHERE table_schema = 'public' AND column_name IN ('user_id', 'sender_id')")
    else:
        cols = []
        for t in await execute_query("SELECT name FROM sqlite_master WHERE type = 'table'"):
            cols += [{"t": t["name"], "c": x["name"], "d": x["type"]}
                     for x in await execute_query(f"PRAGMA table_info({t['name']})") if x["name"] in ("user_id", "sender_id")]
    trouve = []
    for x in cols:
        valeurs = (str(uid), f"web_{uid}") if x["d"].lower() == "text" else (uid, uid)
        if await execute_query(f"SELECT {x['c']} FROM {x['t']} WHERE {x['c']} IN (?, ?)", valeurs):
            trouve.append(x["t"])
    return trouve


def test_rien_ne_reste_et_l_autre_compte_est_intact():
    c, uid, email, h = _compte()
    _, autre, email_autre, h_autre = _compte()
    asyncio.run(_tables_neuves())
    siens = asyncio.run(_remplir(uid, autre))
    avant = set(asyncio.run(_restes(autre)))
    assert {"notif_preferences", "espace_ordres", "premium_request_messages", "wallet"} <= set(asyncio.run(_restes(uid)))

    r = _effacer(c, h, "Faux2026")
    assert r.status_code == 401 and r.json()["code"] == "identifiants"
    r = _effacer(c, h)
    assert r.status_code == 200, r.text
    assert 'tdb_sess=""' in r.headers["set-cookie"]

    assert asyncio.run(_restes(uid)) == []
    q = lambda sql, p: asyncio.run(execute_query(sql, p))
    assert q("SELECT id FROM web_users WHERE id = ?", (uid,)) == []
    # Les réponses de l'équipe dans ses conversations, et ce qui portait son adresse.
    assert q("SELECT id FROM premium_request_messages WHERE request_id = ?", (siens["premium_requests"],)) == []
    assert q("SELECT id FROM admin_ticket_messages WHERE ticket_id = ?", (siens["admin_tickets"],)) == []
    assert q("SELECT id FROM admin_notifications WHERE message LIKE ?", (f"%{email}%",)) == []

    # L'autre garde tout, sauf le signalement qu'il avait posé sur un message effacé.
    assert avant - set(asyncio.run(_restes(autre))) <= {"community_signalements"}
    assert q("SELECT id FROM admin_notifications WHERE message LIKE ?", (f"%{email_autre}%",))
    assert c.get("/api/auth/me", headers=h_autre).status_code == 200


def test_les_annonces_recues_par_l_equipe_partent_aussi():
    """Le prénom, le pseudo et le sujet d'un message vivent aussi dans la cloche des autres."""
    c, uid, _, h = _compte(first_name="Marqueur")
    _, admin, _, h_admin = _compte()
    pseudo = asyncio.run(execute_query("SELECT username FROM web_users WHERE id = ?", (uid,)))[0]["username"]
    asyncio.run(_tables_neuves())
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (admin,)))
    try:
        r = c.post("/api/community/messages-equipe", headers={**h, **_ip()}, json={"sujet": "Mon souci", "texte": "Bonjour"})
        assert r.status_code == 200, r.text
        r = c.post("/api/community/messages", headers={**h, **_ip()}, json={"content": "Un texte à moi"})
        mid = r.json()["message"]["id"]
        r = c.post(f"/api/community/messages/{mid}/signaler", headers={**h_admin, **_ip()}, json={"motif": "essai"})
        assert r.status_code == 200, r.text
        # Un voisin de numéro et de pseudo : rien de lui ne part.
        for sql, p in (
            ("INSERT INTO admin_notifications (type, title, message, link, is_read, created_at) VALUES ('premium_request', 'x', ?, '/admin?tab=premium', 0, ?)",
             (f"{pseudo} souhaite passer Premium", LE)),
            ("INSERT INTO admin_notifications (type, title, message, link, is_read, created_at) VALUES ('premium_request', 'x', ?, '/admin?tab=premium', 0, ?)",
             (f"{pseudo}9 souhaite passer Premium", LE)),
            ("INSERT INTO admin_notifications (type, title, message, link, is_read, created_at) VALUES ('new_ticket', 'x', 'voisin', ?, 0, ?)",
             (f"/admin?section=support&compte=9{uid}", LE)),
        ):
            asyncio.run(execute_write(sql, p))
        q = lambda sql, *p: asyncio.run(execute_query(sql, p))
        cloche = "SELECT type FROM user_notifications WHERE user_id = ? AND (title LIKE '%Marqueur%' OR message LIKE '%Un texte à moi%')"
        assert {x["type"] for x in q(cloche, admin)} == {"admin_message", "admin_signalement"}

        assert _effacer(c, h).status_code == 200
        assert q(cloche, admin) == []
        assert q("SELECT id FROM admin_notifications WHERE message LIKE '%Mon souci%' AND link = ?",
                 f"/admin?section=support&compte={uid}") == []
        assert q("SELECT id FROM admin_notifications WHERE message = ?", f"{pseudo} souhaite passer Premium") == []
        assert q("SELECT id FROM admin_notifications WHERE message = ?", f"{pseudo}9 souhaite passer Premium")
        assert q("SELECT id FROM admin_notifications WHERE link = ?", f"/admin?section=support&compte=9{uid}")
    finally:
        asyncio.run(execute_write("UPDATE web_users SET is_admin = 0 WHERE id = ?", (admin,)))


def test_les_vieilles_lignes_du_journal_perdent_l_adresse():
    c, uid, email, h = _compte()
    _, _, voisin, _ = _compte()
    asyncio.run(_tables_neuves())
    for adresse in (email, voisin):
        asyncio.run(execute_write("INSERT INTO admin_audit_log (admin_id, action, details, created_at) VALUES (1, 'essai', ?, ?)",
                                  (f"Compte suspendu : {adresse}, motif", LE)))
    assert _effacer(c, h).status_code == 200
    lire = lambda t: [x["details"] for x in asyncio.run(execute_query("SELECT details FROM admin_audit_log WHERE details LIKE ?", (t,)))]
    assert lire(f"%{email}%") == []
    assert lire(f"%compte {uid},%") == [f"Compte suspendu : compte {uid}, motif"]
    assert lire(f"%{voisin}%") == [f"Compte suspendu : {voisin}, motif"]


def test_ce_qui_s_ecrit_pendant_la_suppression_part_aussi(monkeypatch):
    """Une page restée ouverte achète derrière le premier passage."""
    _, uid, _, _ = _compte()
    asyncio.run(_tables_neuves())
    vrai = users.execute_write

    async def une_page_ouverte(sql, params=()):
        if sql.startswith("DELETE FROM web_users"):
            await vrai("INSERT INTO espace_ordres (user_id, cle, reponse, cree_le) VALUES (?, 'cle-tardive', '{}', ?)", (uid, LE))
            await vrai("INSERT INTO trading_journal (user_id, symbol, direction, created_at, updated_at) VALUES (?, 'AAPL', 'LONG', ?, ?)",
                       (f"web_{uid}", LE, LE))
        await vrai(sql, params)
    monkeypatch.setattr(users, "execute_write", une_page_ouverte)
    asyncio.run(users.effacer_compte(uid))
    assert asyncio.run(_restes(uid)) == []


def test_une_table_absente_ne_fait_pas_echouer(monkeypatch):
    c, uid, _, h = _compte()
    monkeypatch.setattr(users, "_TABLES_ENTIER", ("table_qui_n_existe_pas", *users._TABLES_ENTIER))
    assert _effacer(c, h).status_code == 200
    assert asyncio.run(execute_query("SELECT id FROM web_users WHERE id = ?", (uid,))) == []


def test_une_vraie_panne_garde_le_compte(monkeypatch):
    """Annoncer « supprimé » en laissant des données serait pire que l'échec."""
    _, uid, _, _ = _compte()
    vrai = users.execute_write

    async def en_panne(sql, params=()):
        if "web_favorites" in sql:
            raise RuntimeError("base occupée")
        await vrai(sql, params)
    monkeypatch.setattr(users, "execute_write", en_panne)
    with pytest.raises(RuntimeError):
        asyncio.run(users.effacer_compte(uid))
    monkeypatch.undo()
    assert asyncio.run(execute_query("SELECT id FROM web_users WHERE id = ?", (uid,)))
    asyncio.run(users.effacer_compte(uid))  # et l'on peut recommencer
    assert asyncio.run(_restes(uid)) == []


def test_aucune_table_du_site_n_est_oubliee():
    """Une table neuve qui porte un user_id doit entrer dans l'une des deux listes."""
    connues = {*users._TABLES_TEXTE, *users._TABLES_ENTIER}
    oubliees = set()
    for f in API.rglob("*.py"):
        for m in re.finditer(r"CREATE TABLE IF NOT EXISTS (\w+)\s*\((.*?)(?:\"\"\"|\n\s*\)\"|$)", f.read_text(), re.S):
            if re.search(r"\buser_id\s+(INTEGER|TEXT|BIGINT)", m.group(2)[:600]) and m.group(1) not in connues:
                oubliees.add(m.group(1))
    assert not oubliees, f"à ajouter dans users._TABLES_ENTIER ou _TABLES_TEXTE : {sorted(oubliees)}"


def test_export_complet():
    c, uid, email, h = _compte(majeur=True, cgu_version="2026-12-01")
    _, autre, _, _ = _compte()
    asyncio.run(_tables_neuves())
    asyncio.run(_remplir(uid, autre))
    r = c.get("/api/users/export", headers={**h, **_ip()})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["profile"]["goal"] == "tester" and d["profile"]["markets"] == ["europe"]
    assert [s["regles"] for s in d["strategies"]] == [{"sens": "achat"}]
    assert [x["lesson_key"] for x in d["lessons"]] == ["serie/lecon-28"]
    assert "progress" in d
    assert d["notification_preferences"]["reglages"]["calme"]["actif"] is True
    assert d["espace_reglages"]["reglages"] == {"taille": 115}
    assert [n["texte"] for n in d["espace_notes"]] == ["à relire"]
    # Ce que la personne a écrit aux autres, et la réponse de l'équipe.
    assert [m["content"] for m in d["community_messages"]] == ["bonjour"]
    assert [(m["subject"], m["message"], m["is_admin"]) for m in d["team_messages"]] == [("aide", "m", 0), ("aide", "m", 1)]
    # Ce que l'administration compte, et ce que le compte a fait, sans le numéro de personne.
    assert {"jour": "2020-01-01", "type": "visite", "nb": 1} in d["visites"]
    assert [(a["symbol"], a["timeframe"]) for a in d["analyses"]] == [("AAPL", "swing")]
    assert [x["semaine"] for x in d["defis"]] == ["2020-S01"]
    assert [x["message"] for x in d["demandes_premium"]] == ["svp"]
    assert not any("user_id" in x or "processed_by" in x for k in ("visites", "analyses", "defis", "demandes_premium") for x in d[k])
    assert d["accords"]["cgu_version"] == "2026-12-01"
    assert d["accords"]["cgu_acceptees_le"] and d["accords"]["majeur_declare_le"]
    assert d["account"]["email"] == email
    assert "password_hash" not in r.text and "$2b$" not in r.text


# Absentes du fichier à dessein : jetons, clés d'envoi, compteurs et copies du service. Les réglages (web_user_settings) y sont, lus à part.
HORS_EXPORT = {"user_changelog_reads", "web_scan_usage", "email_verification_tokens", "password_reset_tokens",
               "push_abonnements", "macro_notifie", "espace_ordres", "nord_questions", "community_message_likes",
               "community_signalements", "dashboard_snapshots", "web_user_settings"}


def test_l_export_n_oublie_aucune_table():
    """Une table neuve entre dans le fichier « Mes données », ou dans la liste ci-dessus avec sa raison."""
    source = inspect.getsource(users.export_user_data)
    absentes = {t for t in (*users._TABLES_TEXTE, *users._TABLES_ENTIER) if not re.search(rf"\b{t}\b", source)}
    assert absentes == HORS_EXPORT


def test_export_d_un_compte_neuf():
    c, _, _, h = _compte()
    d = c.get("/api/users/export", headers={**h, **_ip()}).json()
    assert d["profile"] is None and d["strategies"] == [] and d["espace_notes"] == []
    assert d["accords"] == {"cgu_acceptees_le": None, "cgu_version": None, "majeur_declare_le": None}
