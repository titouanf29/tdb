"""La mesure des retours : les gestes sont notés, les taux se calculent juste."""

import asyncio
import time
from datetime import date, datetime, timedelta, timezone

from fastapi.testclient import TestClient

from main import app
from api.database import execute_query, execute_write
from api.services import evenements
from api.services.retention import calculer, chemin, par_semaine_d_inscription, reponse

client = TestClient(app)


def _g(uid, type_, jour, heure="10:00:00"):
    return {"user_id": uid, "type": type_, "jour": jour, "cree_le": f"{jour}T{heure}+00:00"}


def test_les_taux_et_leurs_effectifs():
    auj = date(2026, 3, 31)
    inscrits = [
        {"id": 1, "created_at": "2026-03-01T09:00:00+00:00"},   # revient à J1, J7 et J30, activé
        {"id": 2, "created_at": "2026-03-01T09:00:00+00:00"},   # ne revient pas, analyse sans position
        {"id": 3, "created_at": "2026-03-30T09:00:00+00:00"},   # trop récent pour J7 et J30
        {"id": 4, "created_at": "2026-02-01T09:00:00+00:00"},   # inscrit avant le début de la mesure
    ]
    gestes = [
        _g(1, "analyse", "2026-03-01"), _g(1, "position", "2026-03-01", "11:00:00"),
        _g(1, "visite", "2026-03-02"), _g(1, "visite", "2026-03-08"), _g(1, "lecon", "2026-03-30"),
        _g(2, "analyse", "2026-03-01"),
        _g(3, "visite", "2026-03-31"),
    ]
    r = calculer(inscrits, gestes, abonnes={1}, debut="2026-03-01T00:00:00+00:00", aujourdhui=auj)
    assert r["cohorte"] == 3
    assert r["activation"] == {"oui": 1, "total": 3, "taux": 33.3}
    assert r["j1"] == {"oui": 2, "total": 3, "taux": 66.7}       # 1 le 2 mars, 3 le 31 mars
    assert r["j7"] == {"oui": 1, "total": 2, "taux": 50.0}       # 3 pas encore éligible
    assert r["j30"]["total"] == 0                                # personne n'a 32 jours de recul
    assert r["semaines_actives"] == 1                            # la leçon du 30 mars
    assert r["notifications"] == {"oui": 1, "total": 2, "taux": 50.0}
    assert len(r["semaines"]) == 8


def test_les_gestes_sont_notes_et_lisibles_par_l_administration():
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.66.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"retour.{n}@example.com", "password": "Bonjour2026", "username": f"retour{n % 10**7}"})
    d = r.json()
    uid, h = d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}
    for action in ("daily_login", "daily_login", "analysis_open"):
        client.post("/api/learn/progress/action", headers=h, json={"action": action})
    lignes = asyncio.run(execute_query("SELECT type FROM evenements WHERE user_id = ? ORDER BY type", (uid,)))
    # Une ligne par sorte de geste et par jour, même si le signal arrive deux fois.
    assert [l["type"] for l in lignes] == ["analyse", "inscription", "visite"]
    # La route est réservée à l'administration.
    assert client.get("/api/admin/retention", headers=h).status_code in (401, 403)


def test_l_entonnoir_par_etape_et_par_semaine():
    auj = date(2026, 3, 31)
    inscrits = [
        {"id": 1, "created_at": "2026-03-02T09:00:00+00:00", "email_verified": 1},  # tout le parcours
        {"id": 2, "created_at": "2026-03-03T09:00:00+00:00", "email_verified": 1},  # analyse, pas d'ordre
        {"id": 3, "created_at": "2026-03-04T09:00:00+00:00", "email_verified": 0},  # rien
        {"id": 4, "created_at": "2026-03-30T09:00:00+00:00", "email_verified": 1},  # trop récent pour J7
    ]
    gestes = [
        _g(1, "analyse", "2026-03-02"), _g(1, "position", "2026-03-02", "11:00:00"),
        _g(1, "visite", "2026-03-03"), _g(1, "visite", "2026-03-09"),
        _g(2, "analyse", "2026-03-03"),
        _g(4, "analyse", "2026-03-30"), _g(4, "visite", "2026-03-31"),
    ]
    r = calculer(inscrits, gestes, abonnes=set(), debut="2026-03-01T00:00:00+00:00", aujourdhui=auj)
    e = {x["cle"]: x for x in r["entonnoir"]["etapes"]}
    assert r["entonnoir"]["inscrits"] == 4
    assert (e["email"]["oui"], e["analyse"]["oui"], e["position"]["oui"]) == (3, 3, 1)
    assert (e["j1"]["oui"], e["j1"]["total"]) == (2, 4)      # 1 le 3 mars, 4 le 31 mars
    assert (e["j7"]["oui"], e["j7"]["total"]) == (1, 3)      # 4 pas encore éligible
    semaines = {s["debut"]: s["inscrits"] for s in r["entonnoir_semaines"]}
    assert semaines == {"2026-03-02": 3, "2026-03-30": 1}


def test_par_semaine_d_inscription_pas_encore_et_petits_nombres():
    auj = date(2026, 4, 15)      # un mercredi
    inscrits = [
        {"id": 1, "created_at": "2026-03-02T09:00:00+00:00"},   # semaine du 2 mars
        {"id": 2, "created_at": "2026-03-03T09:00:00+00:00"},
        # 23 h 30 à Londres le dimanche 5 avril : à Paris, déjà lundi 6.
        {"id": 3, "created_at": "2026-04-05T22:30:00+00:00"},
        {"id": 4, "created_at": "2026-04-15T08:00:00+00:00"},   # aujourd'hui
        {"id": 5, "created_at": "2026-01-05T08:00:00+00:00"},   # avant la mesure : ignoré
    ]
    venues = {1: {date(2026, 3, 2), date(2026, 3, 3), date(2026, 3, 9), date(2026, 4, 1)},
              2: {date(2026, 3, 3)}, 3: {date(2026, 4, 6), date(2026, 4, 7)}, 4: {auj}}
    r = {s["debut"]: s for s in par_semaine_d_inscription(inscrits, venues, "2026-02-01T00:00:00+00:00", auj)}
    mars, avril, ici = r["2026-03-02"], r["2026-04-06"], r["2026-04-13"]
    assert mars["inscrits"] == 2 and mars["lendemain"] == {"oui": 1, "total": 2, "taux": 50.0, "etat": "ok", "petit": True}
    assert (mars["jours_7"]["oui"], mars["jours_30"]["oui"], mars["jours_30"]["total"]) == (1, 1, 2)
    assert avril["inscrits"] == 1 and avril["lendemain"]["oui"] == 1
    assert avril["jours_30"]["etat"] == "pas_encore" and avril["jours_30"]["taux"] is None
    assert ici["lendemain"]["etat"] == "pas_encore"
    # « Pas encore », mais on sait quand : le jour d'après le délai du premier inscrit.
    assert ici["lendemain"]["des"] == "2026-04-17" and avril["jours_30"]["des"] == "2026-05-09" and "des" not in mars["jours_30"]
    assert r["2026-03-09"]["lendemain"]["etat"] == "vide"
    assert sum(s["inscrits"] for s in r.values()) == 4 and len(r) == 12
    # Sans mesure, aucun chiffre plutôt qu'un faux zéro.
    assert par_semaine_d_inscription(inscrits, venues, None, auj) == []


def test_le_chemin_d_arrivee():
    inscrits = [{"id": i, "created_at": f"2026-03-0{i}T09:00:00+00:00"} for i in (1, 2, 3)]
    venues = {1: {date(2026, 3, 1), date(2026, 3, 20)}, 2: {date(2026, 3, 2)}}
    c = chemin(inscrits, venues, ont_lu={1, 2, 99}, ont_achete={1}, debut="2026-02-01T00:00:00+00:00")
    assert [(e["cle"], e["oui"], e["total"]) for e in c["etapes"]] == [
        ("inscrit", 3, 3), ("lecon", 2, 3), ("achat", 1, 3), ("retour", 1, 3)]
    assert chemin([], {}, set(), set(), None)["etapes"][0]["etat"] == "vide"


def _inscrire(prefixe):
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.67.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"{prefixe}.{n}@example.com", "password": "Bonjour2026", "username": f"{prefixe}{n % 10**7}"})
    d = r.json()
    return d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}", **ip}


def test_la_facade_signale_ses_gestes():
    uid, h = _inscrire("geste")
    assert client.post("/api/evenements", json={"type": "jeu"}).status_code == 401
    for faux in ({"type": "visite"}, {"type": "inscription"}, {"type": ""}, {}):
        assert client.post("/api/evenements", headers=h, json=faux).status_code == 422

    def compteur():
        return asyncio.run(execute_query("SELECT nb FROM evenements WHERE user_id = ? AND type = 'jeu'", (uid,)))

    for _ in range(2):
        assert client.post("/api/evenements", headers=h, json={"type": "jeu"}).status_code == 200
    assert compteur() == [{"nb": 1}]

    # Onze minutes plus tard, dix envois en même temps : un seul de plus.
    asyncio.run(execute_write("UPDATE evenements SET dernier_le = ? WHERE user_id = ? AND type = 'jeu'",
                              ((datetime.now(timezone.utc) - timedelta(minutes=11)).isoformat(), uid)))

    async def ensemble():
        await asyncio.gather(*(evenements.noter(uid, "jeu") for _ in range(10)))
    asyncio.run(ensemble())
    assert compteur() == [{"nb": 2}]


def test_la_route_de_retention_garde_ses_chiffres_et_ajoute_les_semaines():
    uid, h = _inscrire("chefr")
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (uid,)))
    _inscrire("nouvelle")
    r = client.get("/api/admin/retention", headers=h)
    assert r.status_code == 200, r.text
    d = r.json()
    assert {"j1", "j7", "j30", "entonnoir", "semaines"} <= set(d)
    cette_semaine = d["inscriptions"][0]
    assert cette_semaine["inscrits"] >= 1 and cette_semaine["jours_30"]["etat"] == "pas_encore"
    assert [e["cle"] for e in d["chemin"]["etapes"]] == ["inscrit", "lecon", "achat", "retour"]
    assert d["chemin"]["etapes"][0]["oui"] == d["chemin"]["inscrits"]


def test_le_dernier_jour_doit_etre_fini():
    """Inscrit hier, on a encore ce soir pour revenir : ce n'est pas « 0 sur 1 », c'est « pas encore »."""
    inscrits = [{"id": 1, "created_at": "2026-04-14T09:00:00+00:00"}, {"id": 2, "created_at": "2026-04-07T09:00:00+00:00"}]
    venues = {1: {date(2026, 4, 14)}, 2: {date(2026, 4, 7)}}

    def le(jour):
        return {s["debut"]: s for s in par_semaine_d_inscription(inscrits, venues, "2026-03-01T00:00:00+00:00", jour)}
    r = le(date(2026, 4, 15))   # le lendemain de 1, et le 8e jour de 2
    assert r["2026-04-13"]["lendemain"]["etat"] == "pas_encore" and r["2026-04-06"]["jours_7"]["etat"] == "pas_encore"
    r = le(date(2026, 4, 16))
    assert (r["2026-04-13"]["lendemain"]["oui"], r["2026-04-13"]["lendemain"]["total"]) == (0, 1)
    assert r["2026-04-06"]["jours_7"]["total"] == 1


def test_la_reponse_est_ce_que_les_gens_reviennent():
    def inscrits(*jours):
        return [{"id": i, "created_at": f"2026-04-{j:02d}T09:00:00+00:00"} for i, j in enumerate(jours, 1)]
    auj, debut = date(2026, 4, 15), "2026-04-01T00:00:00+00:00"
    # Deux inscrits hier, un aujourd'hui ; un seul est revenu. Le premier chiffre du lendemain tombe demain.
    venues = {1: {date(2026, 4, 14), auj}, 2: {date(2026, 4, 14)}, 3: {auj}}
    assert reponse(inscrits(14, 14, 15), venues, debut, auj) == {
        "inscrits": 3, "revenus": 1, "du_jour": 1, "premier_chiffre": "2026-04-16"}
    # Tous arrivés aujourd'hui : personne n'a pu revenir, ce n'est pas « zéro ».
    r = reponse(inscrits(15, 15), {1: {auj}}, debut, auj)
    assert r["du_jour"] == r["inscrits"] == 2 and r["premier_chiffre"] == "2026-04-17"
    # Avec du recul, le chiffre existe déjà.
    assert reponse(inscrits(10), {}, debut, auj)["premier_chiffre"] is None
    assert reponse([], {}, None, auj) == {"inscrits": 0, "revenus": 0, "du_jour": 0, "premier_chiffre": None}


def test_la_reponse_et_les_premiers_pas_disent_le_meme_nombre():
    uid, h = _inscrire("chefm")
    asyncio.run(execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (uid,)))
    d = client.get("/api/admin/retention", headers=h).json()
    pas = {e["cle"]: e["oui"] for e in d["chemin"]["etapes"]}
    assert (d["reponse"]["inscrits"], d["reponse"]["revenus"]) == (pas["inscrit"], pas["retour"])
