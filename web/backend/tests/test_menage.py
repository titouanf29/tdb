"""Le ménage : ce que la politique de confidentialité annonce s'efface à la date dite, et rien d'autre."""

import asyncio
import secrets
from datetime import datetime, timezone
from pathlib import Path

from api.database import execute_query, execute_write
from api.routes import daily_intent, espace
from api.services import menage

# Une époque lointaine : les lignes des autres essais, plus récentes, ne risquent rien.
JOUR = datetime(2001, 6, 1, 12, 0, tzinfo=timezone.utc)  # 90 jours avant : le 3 mars
TEXTE = Path(__file__).resolve().parents[2] / "frontend/src/app/politique-de-confidentialite/page.tsx"


def _un(sql, p=()):
    return asyncio.run(execute_query(sql, p))


def _poser(uid):
    e = lambda sql, p: asyncio.run(execute_write(sql, p))
    for quand, mot in (("2001-03-02T23:59:00+00:00", "vieux"), ("2001-02-10 08:00:00", "vieux aussi"),
                       ("2001-03-03T00:00:00+00:00", "juste"), ("2001-05-31T10:00:00+00:00", "récent")):
        e("INSERT INTO web_ai_chat (user_id, role, content, created_at) VALUES (?, 'user', ?, ?)", (uid, mot, quand))
        e("INSERT INTO user_notifications (user_id, type, title, message, created_at) VALUES (?, 'x', ?, 'm', ?)", (uid, mot, quand))


def test_les_durees_sont_celles_du_texte():
    texte = TEXTE.read_text(encoding="utf-8")
    assert f'["Historique des conversations IA", "Exécution du contrat (§1.b)", "{menage.GARDE.days} jours glissants (purge automatique)"]' in texte
    assert f'"{menage.GARDE.days} jours, lus ou non. Vous pouvez les effacer avant."' in texte


def test_ce_qui_depasse_s_efface_et_rien_d_autre():
    uid = 900_000_000 + secrets.randbelow(90_000_000)
    _poser(uid)
    asyncio.run(espace.init())
    asyncio.run(execute_write("INSERT INTO espace_notes (user_id, sujet, texte, cree_le) VALUES (?, 'Or', 'à relire', '2001-01-01T00:00:00+00:00')", (uid,)))
    fait = asyncio.run(menage.passer(JOUR))
    assert fait["web_ai_chat"] >= 2 and fait["user_notifications"] >= 2
    assert [r["content"] for r in _un("SELECT content FROM web_ai_chat WHERE user_id = ? ORDER BY id", (uid,))] == ["juste", "récent"]
    assert [r["title"] for r in _un("SELECT title FROM user_notifications WHERE user_id = ? ORDER BY id", (uid,))] == ["juste", "récent"]
    assert len(_un("SELECT id FROM espace_notes WHERE user_id = ?", (uid,))) == 1  # une note n'a pas de durée
    # Un second passage n'a plus rien à faire.
    assert asyncio.run(menage.passer(JOUR))["web_ai_chat"] == 0


def test_les_liens_expires_s_effacent():
    uid = asyncio.run(_compte())
    for jeton, fin in ((f"vieux{uid}", "2001-06-01T11:00:00+00:00"), (f"bon{uid}", "2001-06-02T11:00:00+00:00")):
        asyncio.run(execute_write("INSERT INTO email_verification_tokens (user_id, token, expires_at, created_at) VALUES (?, ?, ?, '2001-05-31T11:00:00+00:00')", (uid, jeton, fin)))
    for jeton, fin in ((f"vieux{uid}", "2001-05-30T11:00:00+00:00"), (f"hier{uid}", "2001-06-01T10:00:00+00:00")):
        asyncio.run(execute_write("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, '2001-05-30T10:00:00+00:00')", (uid, jeton, fin)))
    asyncio.run(menage.passer(JOUR))
    assert [r["token"] for r in _un("SELECT token FROM email_verification_tokens WHERE user_id = ?", (uid,))] == [f"bon{uid}"]
    assert [r["token_hash"] for r in _un("SELECT token_hash FROM password_reset_tokens WHERE user_id = ?", (uid,))] == [f"hier{uid}"]


async def _compte():
    nom = f"menage_{secrets.token_hex(6)}"
    await execute_write("INSERT INTO web_users (email, username, password_hash, created_at) VALUES (?, ?, 'x', '2001-05-30T10:00:00+00:00')",
                        (f"{nom}@example.com", nom))
    return (await execute_query("SELECT id FROM web_users WHERE username = ?", (nom,)))[0]["id"]


def test_l_ancienne_question_du_jour_a_la_meme_duree():
    uid = 900_000_000 + secrets.randbelow(90_000_000)
    asyncio.run(daily_intent._ensure_table())
    for quand, mot in (("2001-03-02T23:59:00+00:00", "vieux"), ("2001-03-03T00:00:00+00:00", "juste")):
        asyncio.run(execute_write("INSERT INTO daily_intents (user_id, date, intent, response, created_at) VALUES (?, ?, ?, 'r', ?)", (uid, quand[:10], mot, quand)))
    assert asyncio.run(menage.passer(JOUR))["daily_intents"] >= 1
    assert [r["intent"] for r in _un("SELECT intent FROM daily_intents WHERE user_id = ?", (uid,))] == ["juste"]


def test_le_journal_de_l_equipe_ne_garde_que_le_numero():
    chef, n = asyncio.run(_compte()), 800_000_000 + secrets.randbelow(90_000_000)
    lignes = ((f"Compte {n} (jean.{n}@example.com) supprimé : demandé par la personne", "delete_user"),
              (f"Compte {n} supprimé", "delete_user"), (f"E-mail de test envoyé à chef.{n}@example.com via SMTP", "email_test"))
    for details, action in lignes:
        asyncio.run(execute_write("INSERT INTO admin_audit_log (admin_id, action, details, created_at) VALUES (?, ?, ?, '2001-05-31T10:00:00+00:00')", (chef, action, details)))
    assert asyncio.run(menage.passer(JOUR))["admin_audit_log"] >= 1
    assert [r["details"] for r in _un("SELECT details FROM admin_audit_log WHERE admin_id = ? ORDER BY id", (chef,))] == [
        f"Compte {n} supprimé : demandé par la personne", f"Compte {n} supprimé", lignes[2][0]]  # l'équipe garde ses propres essais
    assert asyncio.run(menage.passer(JOUR))["admin_audit_log"] == 0


def test_une_table_absente_n_arrete_pas_les_autres(monkeypatch):
    uid = 900_000_000 + secrets.randbelow(90_000_000)
    _poser(uid)
    vrai = menage.execute_query

    async def en_panne(sql, p=()):
        if "web_ai_chat" in sql:
            raise RuntimeError("base occupée")
        return await vrai(sql, p)
    monkeypatch.setattr(menage, "execute_query", en_panne)
    fait = asyncio.run(menage.passer(JOUR))
    assert "web_ai_chat" not in fait and fait["user_notifications"] >= 2
