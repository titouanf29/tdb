"""« Me prévenir » : la cloche d'une annonce tient sa promesse, une fois, à qui l'a demandé."""

import asyncio
import json
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from api.database import execute_query, execute_write
from api.routes._fr import heure_fr
from api.services.macro import calendrier, suivi
from api.temps import PARIS
from main import app

client = TestClient(app)


def lancer(x):
    return asyncio.run(x)


def compte(prefixe: str) -> tuple[int, dict]:
    n = time.time_ns()
    d = client.post("/api/auth/register", headers={"X-Forwarded-For": f"10.77.{n // 1000 % 250}.{n // 250000 % 250}"}, json={
        "email": f"{prefixe}.{n}@example.com", "password": "Bonjour2026", "username": f"{prefixe}{n % 10**9}"}).json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}


def annonce(dans: timedelta, importance: str = "Low", **plus) -> tuple[int, datetime]:
    """Une annonce de l'agenda, à une minute ronde comme les vraies."""
    quand = (datetime.now(timezone.utc) + dans).replace(second=0, microsecond=0)
    lancer(calendrier.init())
    cle = f"essai:{time.time_ns()}"
    lancer(calendrier._ecrire(cle, "Retail Sales m/m", "USD", quand, importance=importance, source="essai",
                              officiel=False, **plus))
    return lancer(execute_query("SELECT id FROM macro_calendar WHERE cle = ?", (cle,)))[0]["id"], quand


def demander(h: dict, *cles) -> None:
    r = client.put("/api/espace", headers=h, json={"reglages": {"rappels": list(cles)}})
    assert r.status_code == 200, r.text


def avis(uid: int, ev: int | None = None) -> list[dict]:
    return [dict(r) for r in lancer(execute_query(
        "SELECT * FROM user_notifications WHERE user_id = ? AND type IN ('rappel_annonce', 'macro') ORDER BY id", (uid,))) or []
        if ev is None or r["link"] == f"/macro?e={ev}"]


@pytest.fixture(autouse=True)
def sans_reseau(monkeypatch):
    async def rien(_banque):
        return {}
    monkeypatch.setattr(suivi, "_exposes", rien)


def test_un_seul_avis_dans_l_heure_meme_peu_important():
    uid, h = compte("cloche")
    autre, _ = compte("sans")
    ev, quand = annonce(timedelta(minutes=40))
    demander(h, f"macro:{ev}")
    for _ in range(3):
        lancer(suivi.rappels_demandes())
    recus = avis(uid)
    assert len(recus) == 1 and avis(autre) == []
    r = recus[0]
    assert r["title"] == f"À {heure_fr(quand.astimezone(PARIS))} : Ventes au détail"
    assert r["message"] == "Vous nous aviez demandé de vous prévenir."
    assert r["link"] == f"/macro?e={ev}" and r["type"] == "rappel_annonce"
    genres = lancer(execute_query("SELECT genre FROM macro_notifie WHERE evenement_id = ? AND user_id = ?", (ev, uid)))
    assert [g["genre"] for g in genres] == ["demande"]


def test_ni_trop_tot_ni_trop_tard():
    uid, h = compte("heure")
    loin, _ = annonce(timedelta(minutes=95))
    passee, _ = annonce(timedelta(minutes=-10))
    demander(h, f"macro:{loin}", f"macro:{passee}", "macro:999999999", "Lun.14 h 30", "macro:abc")
    lancer(suivi.rappels_demandes())
    assert avis(uid) == []


def test_des_reglages_illisibles_ne_privent_pas_les_autres():
    casse, _ = compte("casse")
    tordu, _ = compte("tordu")
    uid, h = compte("sain")
    ev, _ = annonce(timedelta(minutes=30))
    demander(h, f"macro:{ev}")
    for u, texte in ((casse, f'{{"rappels": ["macro:{ev}"'), (tordu, json.dumps({"rappels": f"macro:{ev}"}))):
        lancer(execute_write("INSERT INTO espace_reglages (user_id, reglages, maj) VALUES (?, ?, 'x')", (u, texte)))
    lancer(suivi.rappels_demandes())
    assert len(avis(uid)) == 1 and avis(casse) == [] and avis(tordu) == []


def test_expose_et_demande_un_seul_avis_complet(monkeypatch):
    uid, h = compte("double")
    seul, _ = compte("expose")
    ev, _ = annonce(timedelta(minutes=45), "High", famille="FED_DECISION", banque="FED")
    demander(h, f"macro:{ev}")

    async def exposes(_banque):
        return {uid: [("GC=F", "Or", -1)], seul: [("GC=F", "Or", -1)]}
    monkeypatch.setattr(suivi, "_exposes", exposes)
    lancer(suivi.rappels_demandes())
    lancer(suivi.rappels())
    assert [a["message"] for a in avis(uid, ev)] == ["Vous nous aviez demandé de vous prévenir. Vos positions exposées : Or."]
    assert [a["title"][:15] for a in avis(seul, ev)] == ["Dans une heure "]


def test_la_demande_l_emporte_sur_les_annonces_coupees():
    uid, h = compte("coupe")
    client.put("/api/notifications/preferences", headers=h,
               json={"categories": {"macro": {"site": False, "appareil": False}}})
    ev, _ = annonce(timedelta(minutes=20))
    demander(h, f"macro:{ev}")
    lancer(suivi.rappels_demandes())
    assert len(avis(uid)) == 1


def test_apres_trente_rappels_ce_sont_les_derniers_qui_restent():
    _, h = compte("trente")
    demander(h, *[f"macro:{i}" for i in range(40)])
    garde = client.get("/api/espace", headers=h).json()["reglages"]["rappels"]
    assert len(garde) == 30 and garde[-1] == "macro:39"


def test_l_agenda_dit_jusqu_ou_il_va(monkeypatch):
    """Les statistiques sont publiées du dimanche au samedi : le vendredi, une liste vide n'est pas « rien de prévu »."""
    from api.services.macro import calendrier

    async def dernier(quand):
        async def lire(requete, params=()):
            return [{"dernier": quand}]
        monkeypatch.setattr(calendrier, "execute_query", lire)
        return await calendrier.statistiques_jusqu_au()

    # Le vendredi 25 à 8 h, à New York ; le dimanche 20 à 19 h 30 ; un samedi ; et un site qui n'a encore rien lu.
    assert lancer(dernier("2026-12-25T13:00:00+00:00")) == "2026-12-26"
    assert lancer(dernier("2026-12-21T00:30:00+00:00")) == "2026-12-26"
    assert lancer(dernier("2026-12-26T15:00:00+00:00")) == "2026-12-26"
    assert lancer(dernier(None)) is None
