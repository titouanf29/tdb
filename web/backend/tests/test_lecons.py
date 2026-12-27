"""Une leçon se lit en court, puis en entier : deux états, deux notes, une seule fois les points."""

import asyncio
import random
import time
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient

from main import app
from api import database
from api.database import execute_query, execute_write
from api.routes import missions as M

client = TestClient(app)
LECON = "/api/learn/lessons/serie/lecon-7"


def _compte():
    n = f"{time.time_ns()}{random.randrange(999)}"
    ip = {"X-Forwarded-For": "10.%d.%d.%d" % tuple(random.randrange(1, 250) for _ in range(3))}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"lecon.{n}@example.com", "password": "Bonjour2026", "username": f"lecon{n[-9:]}"})
    assert r.status_code == 201, r.text
    d = r.json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}


def _lue(h, cle="serie/lecon-7"):
    return client.get("/api/learn/lessons", headers=h).json()["lessons"].get(cle)


def _mission(h, ident="first_quiz"):
    return next(m for m in client.get("/api/learn/missions", headers=h).json()["missions"] if m["id"] == ident)["status"]


def _points(h):
    return client.get("/api/learn/progress", headers=h).json()["xp"]


def test_l_essentiel_lu_n_est_pas_la_lecon_entiere():
    """La page de la leçon se disait « Terminée » quand seule la version courte avait été lue."""
    _, h = _compte()
    r = client.post(LECON, headers=h, json={"entiere": False}).json()
    assert r["already_completed"] is False and r["entiere_le"] is None
    lue = _lue(h)
    assert lue["completed_at"] and lue["entiere_le"] is None and lue["quiz_score"] is None and lue["note_courte"] is None
    points = _points(h)

    # La leçon entière, ensuite : l'état change, la date de la première lecture reste, et les points ne se gagnent pas deux fois.
    r = client.post(LECON, headers=h, json={"entiere": True}).json()
    assert r["already_completed"] is True and r["entiere_le"]
    assert _lue(h)["completed_at"] == lue["completed_at"] and _points(h) == points
    # Relire l'essentiel ne défait rien.
    client.post(LECON, headers=h, json={"entiere": False})
    assert _lue(h)["entiere_le"] == r["entiere_le"]


def test_les_deux_notes_ne_se_melangent_pas():
    _, h = _compte()
    client.post(LECON, headers=h, json={"entiere": False, "note_courte": 67})
    client.post(LECON, headers=h, json={"entiere": True, "quiz_score": 40})
    assert (_lue(h)["note_courte"], _lue(h)["quiz_score"]) == (67, 40)
    # La meilleure reste, une relecture sans note n'efface rien.
    client.post(LECON, headers=h, json={"entiere": False, "note_courte": 33})
    client.post(LECON, headers=h, json={"entiere": True, "quiz_score": 80})
    client.post(LECON, headers=h, json={"entiere": True})
    assert (_lue(h)["note_courte"], _lue(h)["quiz_score"]) == (67, 80)


def test_une_page_ouverte_avant_cette_version_garde_son_sens():
    """Une note sans rien d'autre vient des cinq questions de la leçon entière ; sans note, on ne sait que l'essentiel."""
    _, h = _compte()
    client.post(LECON, headers=h, json={"quiz_score": 60})
    client.post("/api/learn/lessons/serie/lecon-8", headers=h, json={"quiz_score": None})
    client.post("/api/learn/lessons/bases/rsi", headers=h, json={"quiz_score": None})
    assert _lue(h)["entiere_le"] and _lue(h, "serie/lecon-8")["entiere_le"] is None
    # Hors de la série, une leçon n'existe qu'en entier.
    assert _lue(h, "bases/rsi")["entiere_le"]


@pytest.mark.parametrize("note, reussi", [
    ({"note_courte": 100}, True), ({"note_courte": 67}, True), ({"note_courte": 33}, False),
    ({"quiz_score": 100}, True), ({"quiz_score": 80}, True), ({"quiz_score": 60}, False)])
def test_le_premier_test_reussi_se_coche_apres_la_lecture(note, reussi):
    """On lit d'abord, on se teste après : la leçon était déjà rangée, et la mission ne se cochait jamais."""
    _, h = _compte()
    client.post(LECON, headers=h, json={"entiere": False})
    points = _points(h)
    r = client.post(LECON, headers=h, json={"entiere": False, **note}).json()
    assert (_mission(h) == "completed") is reussi
    assert r["missions_completed"] == (["first_quiz"] if reussi else []) and r["xp_gained"] == _points(h) - points
    # Refaire le test ne rapporte plus rien.
    encore = client.post(LECON, headers=h, json={"entiere": False, **note}).json()
    assert encore["xp_gained"] == 0 and encore["missions_completed"] == []


def test_lue_et_reussie_du_meme_coup():
    _, h = _compte()
    r = client.post(LECON, headers=h, json={"entiere": True, "quiz_score": 100}).json()
    assert {"complete_lesson_1", "first_quiz", "daily_lesson"} <= set(r["missions_completed"])
    assert r["xp_gained"] == _points(h)


def test_deux_envois_ensemble_ne_comptent_qu_une_lecon():
    """L'essentiel et sa note partent presque en même temps : une ligne, la note gardée, les points une fois."""
    _, h = _compte()
    corps = [{"entiere": False}, {"entiere": False, "note_courte": 100}, {"entiere": True, "quiz_score": 80}, {"entiere": False}]
    with ThreadPoolExecutor(4) as x:
        assert [r.status_code for r in x.map(lambda c: client.post(LECON, headers=h, json=c), corps)] == [200] * 4
    lue = _lue(h)
    assert (lue["note_courte"], lue["quiz_score"]) == (100, 80) and lue["entiere_le"]
    trois = next(m for m in client.get("/api/learn/missions", headers=h).json()["missions"] if m["id"] == "complete_3_lessons")
    assert trois["progress"] == 1


@pytest.mark.parametrize("corps", [{"quiz_score": 101}, {"note_courte": -1}, {"note_courte": "beaucoup"}])
def test_une_note_impossible_est_refusee(corps):
    _, h = _compte()
    assert client.post(LECON, headers=h, json=corps).status_code == 422 and _lue(h) is None


def test_la_reprise_d_un_vieux_navigateur_garde_ses_lecons_entieres():
    _, h = _compte()
    client.post("/api/learn/lessons/import", headers=h, json={"completed": ["serie/lecon-7"], "quiz_scores": {"serie/lecon-7": 80}})
    assert _lue(h)["entiere_le"] and _lue(h)["quiz_score"] == 80


def test_les_colonnes_arrivent_dans_une_base_d_avant():
    """Une base d'avant n'a pas les deux colonnes : elles naissent une fois, et une leçon déjà finie reste « Terminée »."""
    uid, h = _compte()
    _lue(h)

    def base(sql, *p):
        return asyncio.run(execute_query(sql, p))
    asyncio.run(execute_write("DELETE FROM user_lessons WHERE user_id = ?", (uid,)))
    for colonne in ("note_courte", "entiere_le"):
        asyncio.run(execute_write(f"ALTER TABLE user_lessons DROP COLUMN {colonne}"))
    asyncio.run(execute_write("INSERT INTO user_lessons (user_id, lesson_key, quiz_score, completed_at) VALUES (?, ?, ?, ?)",
                              (uid, "serie/lecon-7", 100, "2026-01-02T10:00:00+00:00")))
    M._pretes.clear()
    assert _lue(h)["entiere_le"] == "2026-01-02T10:00:00+00:00"
    # Un redémarrage ne recommence pas : ce qui n'a été lu qu'en court le reste.
    client.post("/api/learn/lessons/serie/lecon-8", headers=h, json={"entiere": False})
    M._pretes.clear()
    assert _lue(h, "serie/lecon-8")["entiere_le"] is None
    assert len(base("SELECT * FROM user_lessons WHERE user_id = ?", uid)) == 2


def test_une_panne_de_base_ne_passe_pas_pour_une_colonne_de_trop(monkeypatch):
    """La base injoignable au premier appel : l'erreur remonte, et l'appel suivant recommence."""
    async def panne(*a, **k):
        raise RuntimeError("base injoignable")
    M._pretes.clear()
    monkeypatch.setattr(M, "execute_query", panne)
    with pytest.raises(RuntimeError):
        asyncio.run(M._colonnes_lecons())
    assert not M._pretes
    monkeypatch.undo()
    asyncio.run(M._colonnes_lecons())
    assert (("pg" if database.USE_POSTGRES else str(database.DATABASE_PATH))) in M._pretes
