"""Les erreurs serveur qui s'enchaînent préviennent l'équipe, une fois par heure ; les pages qui cassent se signalent."""

import asyncio
import time

from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.services import surveillance

client = TestClient(app, raise_server_exceptions=False)


async def _panne(symbole: str):
    raise RuntimeError(f"panne sur {symbole}")

app.add_api_route("/api/test-panne/{symbole}", _panne, methods=["GET"])


def _admin():
    n = int(time.time() * 1000)
    d = client.post("/api/auth/register", headers={"X-Forwarded-For": f"10.77.{n % 250}.{(n // 250) % 250}"}, json={
        "email": f"surv.{n}@example.com", "password": "Bonjour2026", "username": f"surv{n % 10**7}"}).json()
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (d["user"]["id"],)))
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}


def test_cinq_erreurs_previennent_l_equipe_une_fois():
    surveillance._recentes.clear()
    surveillance._derniere_alerte = 0.0
    uid, h = _admin()
    # Une boucle qui reste ouverte, comme celle du serveur : l'alerte part
    # dans une tâche de fond.
    with TestClient(app, raise_server_exceptions=False) as c:
        for s in ["AAPL", "TSLA", "MC.PA", "BTC", "GLE.PA", "SAN.PA"]:
            assert c.get(f"/api/test-panne/{s}").status_code == 500
        # On attend qu'elle ait fini, sans parier sur la vitesse de la machine.
        limite = time.time() + 30
        while surveillance._envois and time.time() < limite:
            time.sleep(0.05)
    notes = asyncio.run(execute_query(
        "SELECT title, message, link FROM user_notifications WHERE user_id = ? AND type = 'admin_erreurs'", (uid,)))
    assert len(notes) == 1
    # Elle dit à qui confier la chose, et le lien ouvre le bon bloc.
    assert "la personne qui gère le serveur" in notes[0]["message"] and notes[0]["link"].endswith("&voir=erreurs")
    # Le modèle de la route : six symboles différents restent une seule panne.
    assert "GET /api/test-panne/{symbole}" in notes[0]["message"] and "RuntimeError" in notes[0]["message"]
    liste = client.get("/api/admin/erreurs", headers=h).json()
    assert liste[0]["route"] == "GET /api/test-panne/{symbole}" and liste[0]["detail"] == "panne sur SAN.PA"


IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 16_3 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/16.3 Mobile/15E148 Safari/604.1"
ANDROID = "Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36 BytedanceWebview"


def _signaler(ou, quoi, n, agent=IPHONE):
    return client.post("/api/evenements/panne", json={"ou": ou, "quoi": quoi},
                       headers={"X-Forwarded-For": f"10.88.0.{n}", "User-Agent": agent})


def test_une_page_qui_casse_se_signale_sans_dire_chez_qui():
    surveillance._pages.clear()
    _, h = _admin()
    # Sans compte : la page qui casse peut être celle de la connexion. Deux fois la même panne font une seule ligne.
    assert _signaler("/espace/regles?jeton=secret", "TypeError : e.replace is not a function (espace-A1.js:3:12)", 1).json() == {"ok": True}
    _signaler("/espace/regles", "TypeError : e.replace is not a function (espace-A1.js:3:12)", 2, ANDROID)
    _signaler("/espace/equipe/48213", "Error : https://captentdb.fr/reset-password?token=abc a cassé", 3)
    l = client.get("/api/admin/pannes", headers=h).json()
    assert [(p["ou"], p["fois"]) for p in l] == [("/espace/equipe/N", 1), ("/espace/regles", 2)]
    assert l[1]["sur"] == ["Safari sur iPhone", "TikTok sur Android"]
    # Ni l'adresse du visiteur, ni un jeton, ni un compte ne restent.
    assert not any(x in str(l) for x in ("10.88", "secret", "token", "48213", "user"))
    vu = client.get("/api/admin/aujourdhui", headers=h).json()["site"]
    assert vu["pannes_24h"] == 2 and vu["derniere_panne"] == l[0]["a"]


def test_les_pannes_ne_remplissent_pas_la_memoire_et_restent_a_l_equipe():
    surveillance._pages.clear()
    for i in range(surveillance.PAGES_GARDEES + 20):
        surveillance.noter_page("/espace", f"panne {i}")
    assert len(surveillance.pages()) == surveillance.PAGES_GARDEES and surveillance.pages()[0]["quoi"] == f"panne {surveillance.PAGES_GARDEES + 19}"
    surveillance.noter_page("/espace", "   ")
    assert surveillance.pages()[0]["quoi"].startswith("panne")
    assert client.get("/api/admin/pannes").status_code in (401, 403)
    assert _signaler("/espace", "x" * 900, 9).status_code == 422
    # Une page folle ne parle pas sans fin.
    assert 429 in [_signaler("/espace", f"boucle {i}", 10).status_code for i in range(9)]
