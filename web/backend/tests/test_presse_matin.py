"""La presse du matin : des titres français datés, récents, sans doublon, et un seul cache pour tous."""

import asyncio
import random
import time
from datetime import datetime, timedelta, timezone
from email.utils import format_datetime

import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import presse
from api.services import news_fetcher as nf

client = TestClient(app)
MAINTENANT = datetime.now(timezone.utc)


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def _compte():
    n = f"{time.time_ns() % 10**12}{random.randint(10, 99)}"
    d = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"presse.{n}@example.com", "password": "Bonjour2026", "username": f"presse{n}"}).json()
    return {"Authorization": f"Bearer {d['access_token']}", **_ip()}


@pytest.fixture(autouse=True)
def cache_vide():
    presse._cache.update(titres=[], lu_a=None, jusqu_a=0.0)
    presse._relecture = None
    yield
    presse._cache.update(titres=[], lu_a=None, jusqu_a=0.0)
    presse._relecture = None


def _article(titre, lien, date=None, resume="Un résumé qui reste chez son auteur"):
    quand = f"<pubDate>{date}</pubDate>" if date is not None else ""
    return (f"<item><title><![CDATA[{titre}]]></title><link>{lien}</link>{quand}"
            f"<description>{resume}</description></item>")


def _flux(*articles):
    return ('<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>x</title>'
            + "".join(articles) + "</channel></rss>").encode()


def _il_y_a(**k):
    return format_datetime(MAINTENANT - timedelta(**k))


def _servir(monkeypatch, contenus):
    """Un contenu par flux, dans l'ordre ; les suivants sont muets. Rend le nombre de lectures."""
    vu = {"n": 0}

    async def faux(session, url):
        vu["n"] += 1
        i = [f["url"] for f in nf.FLUX_MATIN].index(url)
        if i >= len(contenus) or contenus[i] is None:
            raise OSError("muet")
        return contenus[i]
    monkeypatch.setattr(nf, "_telecharger", faux)
    return vu


def test_compte_exige():
    assert client.get("/api/presse/matin", headers=_ip()).status_code in (401, 403)


def test_titres_dates_tries_sans_doublon_et_sans_resume(monkeypatch):
    _servir(monkeypatch, [
        _flux(_article("Le CAC 40 finit en hausse", "https://fr.investing.com/1", _il_y_a(hours=5)),
              _article("L&#039;or au plus haut &amp; le dollar recule", "https://fr.investing.com/2", _il_y_a(hours=1)),
              _article("Trop vieux", "https://fr.investing.com/3", _il_y_a(hours=37)),
              _article("Sans date", "https://fr.investing.com/4"),
              _article("Date illisible", "https://fr.investing.com/5", "mardi dernier"),
              _article("Demain", "https://fr.investing.com/6", format_datetime(MAINTENANT + timedelta(hours=5))),
              _article("Pas en https", "http://fr.investing.com/7", _il_y_a(hours=1)),
              _article("Piège", "javascript:alert(1)", _il_y_a(hours=1)),
              _article("Le même lien", "https://fr.investing.com/1#suite", _il_y_a(hours=6))),
        _flux(_article("Le CAC 40 finit en hausse !", "https://fr.investing.com/9", _il_y_a(hours=7)),
              _article("Date sans fuseau", "https://fr.investing.com/10",
                       (MAINTENANT - timedelta(hours=2)).strftime("%Y-%m-%d %H:%M:%S"))),
    ])
    r = client.get("/api/presse/matin", headers=_compte())
    assert r.status_code == 200
    d = r.json()
    assert [t["titre"] for t in d["titres"]] == [
        "L'or au plus haut & le dollar recule", "Date sans fuseau", "Le CAC 40 finit en hausse"]
    t = d["titres"][0]
    assert set(t) == {"id", "titre", "source", "langue", "heure", "lien"}
    assert t["langue"] == "fr" and t["source"] == "Investing.com" and t["lien"] == "https://fr.investing.com/2" and t["id"]
    assert datetime.fromisoformat(t["heure"]).tzinfo and datetime.fromisoformat(d["lu_a"]).tzinfo
    assert "résumé" not in r.text


def test_un_code_de_redaction_ne_reste_pas_dans_un_titre():
    assert nf._texte_simple("Enquête sur les poignées de {{13994|Tesla}} : 3,7 millions de véhicules") == "Enquête sur les poignées de Tesla : 3,7 millions de véhicules"
    assert nf.sans_code("{{ 26490 | Apple }} et {{0|Nvidia}}, un {prix} entier") == "Apple et Nvidia, un {prix} entier"


def test_pas_plus_de_titres_que_la_limite(monkeypatch):
    _servir(monkeypatch, [_flux(*[_article(f"Titre numéro {i}", f"https://fr.investing.com/{i}", _il_y_a(minutes=i))
                                  for i in range(nf.TITRES_MAX + 20)])])
    titres = client.get("/api/presse/matin", headers=_compte()).json()["titres"]
    assert len(titres) == nf.TITRES_MAX and titres[0]["titre"] == "Titre numéro 0"
    assert titres[-1]["titre"] == f"Titre numéro {nf.TITRES_MAX - 1}"


def test_flux_muets_rendent_une_liste_vide(monkeypatch):
    _servir(monkeypatch, [])
    d = client.get("/api/presse/matin", headers=_compte()).json()
    assert d["titres"] == [] and d["lu_a"]


def test_un_flux_abime_ne_fait_pas_taire_les_autres(monkeypatch):
    piege = b'<?xml version="1.0"?><!DOCTYPE r [<!ENTITY a "aaaa">]><rss><item><title>&a;</title></item></rss>'
    _servir(monkeypatch, [b"<html>refus", piege, _flux(_article("Bon titre", "https://fr.investing.com/1", _il_y_a(hours=1)))])
    assert [t["titre"] for t in client.get("/api/presse/matin", headers=_compte()).json()["titres"]] == ["Bon titre"]


def test_cache_partage_entre_les_comptes(monkeypatch):
    vu = _servir(monkeypatch, [_flux(_article("Un", "https://fr.investing.com/1", _il_y_a(hours=1)))])
    client.get("/api/presse/matin", headers=_compte())
    client.get("/api/presse/matin", headers=_compte())
    assert vu["n"] == len(nf.FLUX_MATIN)


def _titre(nom, **age):
    return {"id": nom, "titre": nom, "source": "Investing.com", "langue": "fr",
            "heure": (MAINTENANT - timedelta(**age)).isoformat(), "lien": f"https://a.fr/{nom}"}


def _essai(coro):
    """La route telle quelle, sans passer par le débit ni le compte : ici, seul le cache compte."""
    return asyncio.run(coro)


def test_l_ancien_est_servi_pendant_qu_on_relit(monkeypatch):
    async def suite():
        porte = asyncio.Event()
        vu = {"n": 0}

        async def lent():
            vu["n"] += 1
            await porte.wait()
            return [_titre("neuf", minutes=1)]
        monkeypatch.setattr(nf, "titres_du_matin", lent)
        # Un ancien résultat, périmé, dont un titre a dépassé 36 heures en attendant.
        presse._cache.update(titres=[_titre("ancien", hours=2), _titre("passe", hours=36)],
                             lu_a="2026-01-01T00:00:00+00:00", jusqu_a=0.0)
        route = presse.presse_du_matin.__wrapped__
        a, b = await asyncio.wait_for(asyncio.gather(route(None, {}), route(None, {})), 2)
        assert [t["titre"] for t in a["titres"]] == ["ancien"] == [t["titre"] for t in b["titres"]]
        assert a["lu_a"] == "2026-01-01T00:00:00+00:00"
        await asyncio.sleep(0)
        assert vu["n"] == 1  # deux demandes, une seule relecture
        porte.set()
        await presse._relecture
        c = await route(None, {})
        assert [t["titre"] for t in c["titres"]] == ["neuf"] and vu["n"] == 1
    _essai(suite())


def test_une_panne_garde_l_ancien(monkeypatch):
    async def suite():
        async def panne():
            return None
        monkeypatch.setattr(nf, "titres_du_matin", panne)
        presse._cache.update(titres=[_titre("ancien", hours=2)], lu_a="2026-01-01T00:00:00+00:00", jusqu_a=0.0)
        route = presse.presse_du_matin.__wrapped__
        await route(None, {})
        await presse._relecture
        d = await route(None, {})
        assert [t["titre"] for t in d["titres"]] == ["ancien"] and d["lu_a"].startswith("2026-01-01")
    _essai(suite())


@pytest.mark.parametrize("brut, attendu", [
    ("Thu, 24 Dec 2026 15:00:06 +0100", "2026-12-24T14:00:06+00:00"),
    ("Thu, 24 Dec 2026 14:23:15 GMT", "2026-12-24T14:23:15+00:00"),
    ("2026-12-24T14:58:00+01:00", "2026-12-24T13:58:00+00:00"),
    ("2026-12-24T14:58:00Z", "2026-12-24T14:58:00+00:00"),
    ("2026-12-24 14:39:48", "2026-12-24T14:39:48+00:00"),
    ("hier", None), ("", None), (None, None), ("Thu, 99 Dec 2026 15:00:06 +0100", None),
])
def test_dates(brut, attendu):
    d = nf.lire_date(brut)
    assert (d.isoformat() if d else None) == attendu


def test_les_flux_disent_leurs_conditions():
    for f in nf.FLUX_MATIN:
        assert f["url"].startswith("https://") and f["conditions"].startswith("https://") and f["name"]
    # Le nom du site n'est envoyé à personne, et le moteur de croisement lit sept flux.
    assert "capten" not in str(nf.ENTETES).lower()
    assert len(nf.RSS_FEEDS) == 7


def test_les_redactions_a_usage_personnel_ne_sont_lues_nulle_part():
    """Le propriétaire les a retirées le 27 décembre 2026 : un accord écrit d'abord, le flux ensuite."""
    maisons = {nf._maison(f["url"]) for f in nf.FLUX_MATIN + nf.RSS_FEEDS}
    assert not maisons & {"lemonde.fr", "franceinfo.fr", "bfmtv.com", "tradingsat.com"}
    assert {f["name"] for f in nf.FLUX_MATIN} == {"Investing.com", "Insee"}


def test_un_titre_ne_mene_que_chez_sa_redaction():
    flux = _flux(_article("Chez nous", "https://www.investing.com/a", _il_y_a(hours=1)),
                 _article("Ailleurs", "https://autre.fr/a", _il_y_a(hours=1)),
                 _article("Presque", "https://faux-investing.com/a", _il_y_a(hours=1)),
                 _article("Une machine", "https://127.0.0.1/a", _il_y_a(hours=1)),
                 _article("Un port", "https://fr.investing.com:8443/a", _il_y_a(hours=1)))
    assert [t["titre"] for t in nf.lire_flux(flux, "Investing.com", nf._maison("https://fr.investing.com/rss.xml"))] == ["Chez nous"]


def test_les_vrais_flux_sont_lus_avec_leur_domaine(monkeypatch):
    async def faux(session, url):
        return _flux(_article(f"Ailleurs {url}", "https://autre.fr/a", _il_y_a(hours=1)))
    monkeypatch.setattr(nf, "_telecharger", faux)
    assert asyncio.run(nf.titres_du_matin()) == []


def test_un_titre_sans_caractere_invisible_ni_balise_ouverte():
    flux = _flux(_article("L'or \u202emonte\u200b vite", "https://a.fr/1", _il_y_a(hours=1)),
                 _article("Le blé &lt;img src=x onerror=alert(1)", "https://a.fr/2", _il_y_a(hours=2)))
    assert [t["titre"] for t in nf.lire_flux(flux, "S")] == ["L'or monte vite", "Le blé"]


@pytest.mark.parametrize("brut, attendu", [
    ("L'once se raPPR (ex Pinault Printemps)ocher à nouveau des 5.000 dollars", "L'once se rapprocher à nouveau des 5.000 dollars"),
    ("Kering (ex PPR) recule", "Kering (ex PPR) recule"),
    ("PPR (ex Pinault Printemps) ouvre une usine", "PPR (ex Pinault Printemps) ouvre une usine"),
    ("L'iPhone (Apple) baisse", "L'iPhone (Apple) baisse"),
])
def test_un_mot_coupe_par_un_nom_de_societe_est_recolle(brut, attendu):
    assert nf._texte_simple(brut) == attendu
