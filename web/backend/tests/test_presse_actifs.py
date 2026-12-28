"""Les nouvelles par actif : françaises, récentes, une seule fois chacune, et une panne qui se distingue du silence."""

import random
import threading
import time
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from main import app
from api.services import depeches as D

client = TestClient(app)


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


def _compte():
    n = f"{time.time_ns() % 10**12}{random.randint(10, 99)}"
    d = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"dep.{n}@example.com", "password": "Bonjour2026", "username": f"dep{n}"}).json()
    return {"Authorization": f"Bearer {d['access_token']}", **_ip()}


@pytest.fixture(autouse=True)
def cache_vide():
    for x in (D._gardees, D._en_route):
        x.clear()
    yield
    for x in (D._gardees, D._en_route):
        x.clear()


def _il_y_a(**k):
    return (datetime.now(timezone.utc) - timedelta(**k)).isoformat().replace("+00:00", "Z")


def _histoire(titre, heure=None, source="AFP", lien="https://exemple.fr/article", **plus):
    """Un article tel que la source l'envoie."""
    return {"__typename": "Story", "id": f"id-{titre}", "title": titre, "contentAttributes": {
        "publishTime": heure or _il_y_a(hours=2), "canonicalUrl": lien, "provider": {"displayName": source}, **plus}}


def _servir(monkeypatch, par_actif):
    """Ce que la source répond pour chaque actif ; une exception est une panne. Rend les actifs demandés, dans l'ordre."""
    vus = []

    def faux(symbole):
        vus.append(symbole)
        x = par_actif.get(symbole, [])
        if isinstance(x, Exception):
            raise x
        return x() if callable(x) else x
    monkeypatch.setattr(D, "_demander", faux)
    return vus


def _lire(s, h=None):
    r = client.get(f"/api/presse/actifs?s={s}", headers=h or _compte())
    assert r.status_code == 200, r.text
    return r.json()["titres"]


def test_compte_exige():
    assert client.get("/api/presse/actifs?s=TSLA", headers=_ip()).status_code in (401, 403)
    assert client.get("/api/presse/actifs", headers=_compte()).status_code == 422


def test_un_titre_arrive_avec_sa_source_son_heure_et_son_lien(monkeypatch):
    _servir(monkeypatch, {"TSLA": [_histoire("Tesla annonce des ventes record au quatrième trimestre", _il_y_a(hours=3))]})
    t, = _lire("tsla")["TSLA"]
    assert set(t) == {"id", "titre", "source", "lien", "heure"}
    assert t["titre"] == "Tesla annonce des ventes record au quatrième trimestre" and t["source"] == "AFP"
    assert t["lien"].startswith("https://") and datetime.fromisoformat(t["heure"]).tzinfo


def test_ce_qui_ne_vaut_rien_reste_dehors(monkeypatch):
    _servir(monkeypatch, {"TSLA": [
        _histoire("Tesla recule en Bourse", _il_y_a(days=1)),
        _histoire("Tesla recule en  Bourse", _il_y_a(days=2)),                    # le même, redonné
        _histoire("Tesla ouvre une usine en Allemagne", _il_y_a(days=7)),         # trop vieux
        _histoire("Tesla vend une usine", _il_y_a(hours=-2)),                     # daté de demain
        _histoire("Why Tesla stock is up after the results", _il_y_a(hours=1)),   # pas en français
        _histoire("Tesla : la suite", lien="http://exemple.fr/a"),                # un lien qui n'est pas sûr
        _histoire("Tesla sans source", source=""), _histoire(""), {}, _histoire("Tesla et une heure illisible", "hier"),
        _histoire("L&#39;usine de Tesla à l&#39;arrêt", _il_y_a(hours=5)),
    ]})
    assert [t["titre"] for t in _lire("TSLA")["TSLA"]] == ["L'usine de Tesla à l'arrêt", "Tesla recule en Bourse"]


def test_un_lien_d_ailleurs_se_lit_aussi(monkeypatch):
    _servir(monkeypatch, {"AAPL": [{"__typename": "Outlink", "id": "o1", "title": "Apple relève ses prix en Europe",
                                    "displayTime": _il_y_a(hours=4), "url": "https://exemple.fr/apple",
                                    "provider": {"displayName": "Investing.com"}}]})
    t, = _lire("AAPL")["AAPL"]
    assert t["source"] == "Investing.com" and t["lien"] == "https://exemple.fr/apple"


def test_une_panne_n_est_pas_un_silence(monkeypatch):
    vus = _servir(monkeypatch, {"TSLA": [], "NVDA": OSError("muet"), "AAPL": [_histoire("Apple baisse ses prix")]})
    h = _compte()
    d = _lire("TSLA,NVDA,AAPL", h)
    assert d["TSLA"] == [] and "NVDA" not in d and len(d["AAPL"]) == 1
    # rien ne se redemande tout de suite, pas même la panne
    assert _lire("TSLA,NVDA,AAPL", h) == d and sorted(vus) == ["AAPL", "NVDA", "TSLA"]
    # deux minutes plus tard, seule la panne se retente
    for s in ("TSLA", "NVDA", "AAPL"):
        D._gardees[s]["jusqu_a"] -= D.APRES_PANNE + 1
    monkeypatch.setattr(D, "_demander", lambda s: vus.append(s) or [_histoire("Nvidia signe un contrat avec la France")])
    assert len(_lire("TSLA,NVDA,AAPL", h)["NVDA"]) == 1 and vus[3:] == ["NVDA"]


def test_une_panne_ne_vide_pas_ce_qu_on_avait(monkeypatch):
    _servir(monkeypatch, {"TSLA": [_histoire("Tesla recule en Bourse")]})
    avant = _lire("TSLA")
    D._gardees["TSLA"]["jusqu_a"] = 0.0
    vus = _servir(monkeypatch, {"TSLA": ValueError("illisible")})
    assert _lire("TSLA") == avant and vus == ["TSLA"]


def test_un_titre_garde_vieillit(monkeypatch):
    """Le cache a pu attendre : l'âge se revérifie au moment de servir."""
    _servir(monkeypatch, {"TSLA": [_histoire("Tesla recule en Bourse")]})
    assert len(_lire("TSLA")["TSLA"]) == 1
    D._gardees["TSLA"]["titres"][0]["heure"] = (datetime.now(timezone.utc) - timedelta(days=6, minutes=1)).isoformat()
    assert _lire("TSLA")["TSLA"] == []


def test_seulement_nos_actifs_et_douze_au_plus(monkeypatch):
    from api.routes.market import catalogue_actifs
    vus = _servir(monkeypatch, {})
    assert _lire("INCONNU,../etc,TSLA,TSLA") == {"TSLA": []} and vus == ["TSLA"]
    beaucoup = [a["symbol"] for a in catalogue_actifs() if a["symbol"] != "TSLA"][:15]
    assert set(_lire(",".join(beaucoup))) == set(beaucoup[:D.MAX])


def test_six_a_la_fois_jamais_deux_pour_le_meme(monkeypatch):
    from api.routes.market import catalogue_actifs
    ensemble, le_plus, verrou, vus = 0, 0, threading.Lock(), []

    def lent(s):
        nonlocal ensemble, le_plus
        with verrou:
            ensemble, _ = ensemble + 1, vus.append(s)
            le_plus = max(le_plus, ensemble)
        time.sleep(0.05)
        with verrou:
            ensemble -= 1
        return []
    monkeypatch.setattr(D, "_demander", lent)
    l = ",".join(a["symbol"] for a in catalogue_actifs()[:12])
    assert len(_lire(l)) == 12 and 1 < le_plus <= 6 and len(vus) == len(set(vus)) == 12


def test_une_source_lente_ne_fait_pas_attendre(monkeypatch):
    fini = threading.Event()
    _servir(monkeypatch, {"TSLA": lambda: fini.wait(3) and [], "AAPL": [_histoire("Apple baisse ses prix")]})
    monkeypatch.setattr(D, "ATTENTE", 0.2)
    t = time.monotonic()
    d = _lire("TSLA,AAPL")
    fini.set()
    assert time.monotonic() - t < 2 and "TSLA" not in d and len(d["AAPL"]) == 1


def test_la_bibliotheque_peut_changer(monkeypatch):
    """Si yfinance n'a plus ce que l'on y prend, la source passe pour muette, et rien d'autre ne tombe."""
    import yfinance.base as base
    monkeypatch.delattr(base, "_NEWS_GRAPHQL_QUERY_", raising=False)
    assert _lire("TSLA") == {}


def _vieillir():
    """Le quart d'heure de cache est passé : la prochaine demande relit la source."""
    for x in D._gardees.values():
        x["jusqu_a"] = 0.0


def test_une_panne_apres_un_silence_n_est_plus_un_silence(monkeypatch):
    """On l'avait lu, sans aucun titre ; la source tombe : on ne sait plus rien de lui, et il manque à la réponse."""
    moi, dit = _compte(), {"TSLA": []}
    _servir(monkeypatch, dit)
    assert _lire("TSLA", moi) == {"TSLA": []}
    dit["TSLA"] = RuntimeError("coupée")
    _vieillir()
    assert _lire("TSLA", moi) == {}


def test_un_titre_garde_pendant_une_panne_finit_par_vieillir(monkeypatch):
    moi, dit = _compte(), {"TSLA": [_histoire("Tesla annonce des ventes record", _il_y_a(days=5, hours=23))]}
    _servir(monkeypatch, dit)
    assert len(_lire("TSLA", moi)["TSLA"]) == 1
    dit["TSLA"] = RuntimeError("coupée")
    _vieillir()
    assert len(_lire("TSLA", moi)["TSLA"]) == 1
    for x in D._gardees["TSLA"]["titres"]:
        x["heure"] = _il_y_a(days=7)
    _vieillir()
    assert _lire("TSLA", moi) == {}


@pytest.mark.parametrize("tordu", [
    {"contentAttributes": ["pas", "un", "objet"]},
    {"contentAttributes": {"provider": "AFP"}},
    {"contentAttributes": {"publishTime": "0001-01-01T00:00:00+14:00", "canonicalUrl": "https://exemple.fr/b",
                           "provider": {"displayName": "AFP"}}},
    {"contentAttributes": {"publishTime": 12, "canonicalUrl": 7, "provider": None}},
    "une phrase",
])
def test_un_article_mal_forme_ne_cache_pas_les_autres(monkeypatch, tordu):
    if isinstance(tordu, dict):
        tordu = {"title": "Tesla et la suite de la journée", **tordu}
    _servir(monkeypatch, {"TSLA": [tordu, _histoire("Tesla annonce des ventes record")]})
    l = _lire("TSLA")["TSLA"]
    assert [x["titre"] for x in l] == ["Tesla annonce des ventes record"]


def test_un_signe_coupe_en_deux_ne_fait_pas_echouer_les_autres(monkeypatch):
    """La source coupe parfois un titre au milieu d'un signe : il ne s'écrit pas, et la réponse des douze échouait."""
    _servir(monkeypatch, {"TSLA": [_histoire("Tesla annonce des ventes record \ud83d")],
                          "AAPL": [_histoire("Apple présente un nouveau téléphone")]})
    d = _lire("TSLA,AAPL")
    assert d["TSLA"][0]["titre"].startswith("Tesla annonce des ventes record") and len(d["AAPL"]) == 1


@pytest.mark.parametrize("flux", [
    {"edges": None}, {}, {"edges": [{"node": {"asset": None}}, {"node": None}]},
])
def test_une_erreur_repondue_en_200_est_une_panne(monkeypatch, flux):
    """La source répond parfois 200 avec une liste absente ou vide de contenu : ce n'est pas « personne n'en parle »."""
    import yfinance.data as yd

    class Reponse:
        def json(self):
            return {"data": {"lightyearList": {"main": flux}}}
    monkeypatch.setattr(yd.YfData, "post", lambda *a, **k: Reponse())
    with pytest.raises((KeyError, TypeError, ValueError)):
        D._demander("TSLA")


def test_une_liste_vraiment_vide_reste_un_silence(monkeypatch):
    import yfinance.data as yd

    class Reponse:
        def json(self):
            return {"data": {"lightyearList": {"main": {"edges": []}}}}
    monkeypatch.setattr(yd.YfData, "post", lambda *a, **k: Reponse())
    assert D._demander("TSLA") == []
