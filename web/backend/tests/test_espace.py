"""L'espace : tout le premier écran en un appel, et ce que la personne règle.

Sans réseau : les cours sont fixés par l'essai."""
import asyncio
import json
import re
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from api.database import execute_query, execute_write
from api.routes import _prices
from api.routes import espace as E
from main import app

client = TestClient(app)
_numero = iter(range(10_000))

PARTIES = {"moi", "profil", "reglages", "portefeuille", "suivis", "alertes", "lecons", "jour",
           "strategies", "notes", "avis", "notifications", "messages", "limites"}


@pytest.fixture(autouse=True)
def _sans_reseau(monkeypatch):
    async def rien(symbols, *a, **k):
        return {}
    monkeypatch.setattr(_prices, "fetch_prices", rien)


def compte():
    n = int(time.time() * 1000) + next(_numero)
    ip = {"X-Forwarded-For": f"10.91.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"espace.{n}@example.com", "password": "Bonjour2026", "username": f"espace{n % 10**7}",
        "first_name": "Camille"})
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['access_token']}", **ip}
    return h, client.get("/api/auth/me", headers=h).json()["id"]


def lire(h):
    r = client.get("/api/espace", headers=h)
    assert r.status_code == 200, r.text
    return r.json()


def ecrire(h, attendu=200, **k):
    r = client.put("/api/espace", headers=h, json=k)
    assert r.status_code == attendu, r.text
    return r.json()


def base(sql, *p):
    return asyncio.run(execute_query(sql, p))


# ── Lire ─────────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("methode, route, corps", [
    ("get", "", None), ("put", "", {}), ("get", "/valeur", None), ("post", "/recommencer", None),
    ("post", "/acheter", {"symbol": "AAPL", "montant": 100, "cle": "12345678"}),
    ("post", "/vendre", {"symbol": "AAPL", "cle": "12345678"}), ("patch", "/sorties", {"symbol": "AAPL"}),
    ("post", "/notes", {"q": "", "t": "x"}), ("delete", "/notes/1", None)])
def test_sans_compte_rien(methode, route, corps):
    r = client.request(methode, f"/api/espace{route}", json=corps)
    assert r.status_code in (401, 403)


def test_un_compte_neuf_recoit_tout():
    h, uid = compte()
    e = lire(h)
    assert e["manque"] == [] and PARTIES <= set(e)
    assert e["moi"]["id"] == uid and e["moi"]["prenom"] == "Camille" and e["moi"]["admin"] is False
    assert e["profil"] == {"niveau": None, "rythme": e["profil"]["rythme"], "but": None, "mondes": [], "bienvenue_vue": False}
    assert e["reglages"] == E.defauts() and e["regle_le"] is None
    assert e["portefeuille"] == {"especes": 10000.0, "total": 10000.0, "depart": 10000.0, "matin": 10000.0,
                                 "achats": 0, "realise": 0, "lignes": [], "fermees": []}
    assert e["lecons"] == {"lues": [], "cles": {}} and len(e["jour"]["semaine"]) == 7
    assert (e["suivis"], e["alertes"], e["strategies"], e["notes"]) == ([], [], [], [])
    assert e["messages"] == {"non_lus": 0}
    assert set(e["limites"]) == {"positions", "favoris", "strategies", "alertes", "nord", "courtier", "tarif"}
    # Lire n'écrit pas de réglages.
    assert base("SELECT * FROM espace_reglages WHERE user_id = ?", uid) == []


def test_les_parties_disent_ce_que_disent_les_autres_routes():
    h, uid = compte()
    client.post("/api/favorites", headers=h, json={"symbol": "BTC-USD"})
    asyncio.run(execute_write("INSERT INTO user_lessons (user_id, lesson_key, quiz_score, completed_at) VALUES (?, ?, ?, ?)",
                              (uid, "serie/lecon-28", 100, "2026-01-02T10:00:00+00:00")))
    asyncio.run(execute_write("INSERT INTO user_lessons (user_id, lesson_key, quiz_score, completed_at) VALUES (?, ?, ?, ?)",
                              (uid, "bases/autre", None, "2026-01-02T10:00:00+00:00")))
    r = client.post("/api/alerts", headers=h, json={"symbol": "BTC-USD", "direction": "below", "target": 80000})
    e = lire(h)
    assert e["lecons"]["lues"] == [28] and e["lecons"]["cles"]["serie/lecon-28"]["quiz_score"] == 100
    assert "bases/autre" in e["lecons"]["cles"]
    favoris = client.get("/api/favorites", headers=h).json()
    favoris = favoris.get("favorites", favoris) if isinstance(favoris, dict) else favoris
    assert e["suivis"] == [f["symbol"] for f in favoris]
    if r.status_code == 200:
        assert e["alertes"][0]["sens"] == "sous" and e["alertes"][0]["prix"] == 80000


@pytest.mark.parametrize("partie, fonction", [
    ("moi", "_moi"), ("profil", "_lire_profil"), ("reglages", "_lire_reglages"), ("portefeuille", "_portefeuille"),
    ("suivis", "_suivis"), ("alertes", "_alertes"), ("lecons", "_lecons"), ("jour", "_jour"),
    ("strategies", "_strategies"), ("notes", "notes_de"), ("avis", "_lire_avis"),
    ("notifications", "_notifications"), ("messages", "_messages"), ("limites", "_limites")])
def test_une_partie_qui_tombe_n_emporte_pas_les_autres(monkeypatch, partie, fonction):
    h, _ = compte()

    async def panne(*a, **k):
        raise RuntimeError("panne")
    monkeypatch.setattr(E, fonction, panne)
    e = lire(h)
    assert e["manque"] == [partie] and e[partie] is None
    assert all(e[p] is not None for p in PARTIES - {partie})


def test_le_premier_appel_en_double_ne_casse_rien():
    h, uid = compte()
    with ThreadPoolExecutor(4) as x:
        for e in x.map(lambda _: lire(h), range(4)):
            assert e["manque"] == [] and e["portefeuille"]["especes"] == 10000
    assert len(base("SELECT * FROM wallet WHERE user_id = ?", f"web_{uid}")) == 1


# ── Régler ───────────────────────────────────────────────────────────────────

def test_seul_ce_qui_est_envoye_change():
    h, _ = compte()
    r = ecrire(h, reglages={"taille": 115, "foulard": "#A1b2C3", "marche": "usa"})
    assert set(r) == {"reglages", "profil", "prenom", "avis"} and set(r["reglages"]) == set(E.defauts())
    r = ecrire(h, reglages={"couleur": "or", "marche": None})["reglages"]
    assert (r["taille"], r["foulard"], r["couleur"], r["marche"]) == (115, "#A1b2C3", "or", None)
    e = lire(h)
    assert e["reglages"] == r and e["regle_le"]


@pytest.mark.parametrize("cle, faux", [
    ("connu", 1), ("taille", 101), ("taille", True), ("vue", "autre"), ("couleur", "rouge"),
    ("foulard", "red;background:url(x)"), ("foulard", "#A1B2C3;"), ("foulard", "#A1B2C3\n"), ("foulard", 5),
    ("blocs", "jeu"), ("larges", []), ("graphe", "Barres"), ("graphe", "a" * 21), ("marche", "actions"),
    ("motJour", -1), ("rappels", {}), ("encours", {"n": 0}), ("encours", {"n": 201}), ("encours", {"n": 3, "k": 21}),
    ("vus", []), ("seances", {"n": -1}), ("seances", {"n": 1, "tout": "3"}), ("jeu", []), ("jeu", {"l": 3}),
    ("atelier", {"brouillon": "a" * 17000}), ("connu", "oui"), ("regleOn", 1), ("profils", {"a": "b" * 5000}),
    ("profils", [1]), ("gouts", []), ("gouts", "calme"), ("questions", {}), ("questions", "20817"), ("atelier", {"brouillon": [[[[[[[[1]]]]]]]]})])
def test_une_valeur_fausse_vaut_son_defaut(cle, faux):
    h, _ = compte()
    r = ecrire(h, reglages={cle: faux, "taille": 130} if cle != "taille" else {cle: faux})["reglages"]
    assert r[cle] == E.defauts()[cle]
    if cle != "taille":
        assert r["taille"] == 130  # les autres clés passent


def test_les_bonnes_valeurs_passent():
    h, _ = compte()
    bon = {"taille": 130, "vue": "adaptee", "couleur": "ardoise", "foulard": "#112233",
           "blocs": ["mot", "jeu"], "larges": {"mot": True}, "graphe": "bougies", "marche": "suivis", "motJour": 12,
           "rappels": ["le stop"], "encours": {"n": 28, "k": 2, "r": -1}, "vus": {"accueil": True},
           "seances": {"n": 3, "tout": -12.5, "frais": 4},
           "jeu": {"n": 2, "l": [{"m": 1.5}], "cours": {"n": 1, "coups": [1, 2]}},
           "atelier": {"brouillon": {"a": [1]}, "reponses": {"b": 1}, "phrase": "Je suis la tendance."},
           "connu": True, "regleOn": True, "profils": {"crypto": {"rythme": "jour"}},
           "gouts": {"page": "marches", "lecons": 3, "mise": 500, "stop": 1, "but": 3, "nord": "calme"},
           "questions": [[20816, 1], [20817, 0]]}
    r = ecrire(h, reglages=bon)["reglages"]
    assert {k: r[k] for k in bon} == bon
    assert lire(h)["reglages"] == r


def test_un_gout_faux_tombe_seul():
    h, _ = compte()
    r = ecrire(h, reglages={"gouts": {"page": "admin", "lecons": True, "mise": 250.5, "stop": "2", "but": 1, "nord": None, "x": 1}})["reglages"]
    assert r["gouts"] == {"but": 1}
    r = ecrire(h, reglages={"gouts": {}})["reglages"]
    assert r["gouts"] == {}  # revenir à l'habitude efface


def test_la_question_du_jour_se_garde():
    h, _ = compte()
    lire_q = lambda: lire(h)["reglages"]["questions"]
    assert lire_q() == []
    # une ligne fausse tombe seule, un jour ne compte qu'une fois, et la première réponse reste
    ecrire(h, reglages={"questions": [[20817, 1], [20816, 0], [20817, 0], [20818], [20819, 2], ["20820", 1], [20821, True],
                                      [0, 1], [-3, 1], 7, None, [20822.5, 1], [20823, 1, 1]]})
    assert lire_q() == [[20816, 0], [20817, 1]]
    # un autre appareil, qui n'a pas vu ces réponses, envoie la sienne : rien ne se perd
    ecrire(h, reglages={"questions": [[20815, 1], [20816, 1]]})
    assert lire_q() == [[20815, 1], [20816, 0], [20817, 1]]
    ecrire(h, reglages={"taille": 115})
    assert lire_q() == [[20815, 1], [20816, 0], [20817, 1]]
    # les soixante dernières, pas plus
    ecrire(h, reglages={"questions": [[j, j % 2] for j in range(20900, 21000)]})
    assert lire_q() == [[j, j % 2] for j in range(20940, 21000)]
    ecrire(h, reglages={"questions": []})
    assert lire_q() == []


FACADE = Path(__file__).resolve().parents[2] / "frontend" / "src"


def test_la_page_et_le_serveur_connaissent_les_memes_gouts():
    ligne = re.search(r"export const PERMIS = \{(.*?)\};", (FACADE / "facade/espace/gouts.js").read_text("utf-8")).group(1)
    page = {k: tuple(json.loads("[" + v.replace("'", '"') + "]")) for k, v in re.findall(r"(\w+): \[(.*?)\]", ligne)}
    assert page == E._GOUTS


def test_les_memes_couleurs_partout():
    """Une couleur que la page propose et que le serveur refuse se perdrait au premier rechargement."""
    ids = re.search(r"export const COULEURS = \[(.*?)\]", (FACADE / "facade/espace/compte.js").read_text("utf-8")).group(1)
    page = re.findall(r"'(\w+)'", ids)
    assert len(page) == 12 and all(E._REGLES["couleur"](x) == x for x in page)
    site = re.search(r"const COULEURS = \[(.*?)\]", (FACADE / "lib/teinte.ts").read_text("utf-8")).group(1)
    assert sorted(re.findall(r'"(\w+)"', site)) == sorted(page)
    assert sorted(re.findall(r'\[data-teinte="(\w+)"\]\s*\{', (FACADE / "styles/cadre.css").read_text("utf-8"))) == sorted(page)


def test_chaque_bloc_de_l_accueil_se_garde():
    """Un bloc que le serveur ne connaît pas disparaîtrait de l'accueil dès que la personne range le sien."""
    textes = {n: (FACADE / f"facade/espace/{n}.js").read_text("utf-8") for n in ("accueil", "compte")}
    blocs = set(re.findall(r"^  (\w+): \{ nom: '", textes["accueil"].split("export const BLOCS = {")[1], re.M))
    ordres = re.findall(r"^const (?:ORDRES|SIMPLES|BRUTS) = \{(.*?)\};", textes["compte"], re.M)
    assert len(ordres) == 3 and "scanner" in blocs and "'instant'" in ordres[2]
    assert blocs | {b for o in ordres for b in re.findall(r"'(\w+)'", o)} <= set(E._BLOCS)
    h, _ = compte()
    r = ecrire(h, reglages={"blocs": ["scanner", "jeu"], "larges": {"scanner": True}})["reglages"]
    assert r["blocs"] == ["scanner", "jeu"] and r["larges"] == {"scanner": True}


def test_ce_qui_deborde_est_taille():
    h, _ = compte()
    r = ecrire(h, reglages={"inconnu": 1, "__proto__": {}, "v": 9, "blocs": ["jeu", "inconnu", "jeu", "mot"],
                            "larges": {"jeu": True, "x": True, "mot": 1}, "rappels": ["a"] * 40 + ["b" * 41],
                            "vus": {f"{chr(97 + i % 26)}{'z' * (i // 26)}": True for i in range(30)} | {"Non": True},
                            "jeu": {"n": 1, "l": list(range(20)), "cours": {"coups": [0] * 401}},
                            "atelier": {"phrase": "é" * 900}})["reglages"]
    assert set(r) == set(E.defauts()) and r["v"] == 1
    assert r["blocs"] == ["jeu", "mot"] and r["larges"] == {"jeu": True}
    assert len(r["rappels"]) == 30 and len(r["vus"]) == 20
    assert len(r["jeu"]["l"]) == 8 and r["jeu"]["cours"] is None and len(r["atelier"]["phrase"]) == 500


def test_trop_de_reglages():
    h, _ = compte()
    ecrire(h, reglages={"taille": 115})
    # 25 000 « é » font 50 000 octets : les accents comptent pour deux.
    r = ecrire(h, 413, reglages={"taille": 130, "inconnu": "é" * 25_000})
    assert r["detail"] == "Trop de réglages à garder."
    assert lire(h)["reglages"]["taille"] == 115
    ecrire(h, reglages={"inconnu": "e" * 25_000})
    # Le tout compte aussi, pas seulement l'envoi.
    gros = {"coups": [], "x": "a" * 23_000}
    ecrire(h, reglages={"jeu": {"l": [], "cours": gros}, "atelier": {"brouillon": "b" * 15_000}})
    ecrire(h, 413, reglages={"jeu": {"l": ["c" * 20_000], "cours": gros}})
    assert lire(h)["reglages"]["jeu"]["l"] == []


def test_un_texte_illisible_et_un_nombre_infini_ne_font_pas_tomber():
    h, _ = compte()
    r = client.put("/api/espace", headers={**h, "Content-Type": "application/json"},
                   content='{"reglages":{"atelier":{"phrase":"a\\ud800\\u0000b"},"seances":{"n":1,"tout":NaN},"taille":115}}')
    assert r.status_code == 200, r.text
    r = lire(h)["reglages"]
    assert r["atelier"]["phrase"] == "ab" and r["seances"] == E.defauts()["seances"] and r["taille"] == 115


def test_un_entier_demesure_vaut_son_defaut():
    """400 chiffres : le navigateur y lirait « Infinity »."""
    h, _ = compte()
    r = client.put("/api/espace", headers={**h, "Content-Type": "application/json"},
                   content='{"reglages":{"seances":{"n":1,"tout":1%s,"frais":0},"taille":115}}' % ("0" * 400))
    assert r.status_code == 200, r.text
    assert r.json()["reglages"]["seances"] == E.defauts()["seances"] and r.json()["reglages"]["taille"] == 115


def test_deux_appareils_n_ecrasent_pas_leurs_reglages():
    h, _ = compte()
    envois = [{"taille": 115}, {"couleur": "or"}, {"vue": "adaptee"}, {"connu": True}, {"regleOn": True}, {"graphe": "ligne"}]
    with ThreadPoolExecutor(6) as x:
        list(x.map(lambda e: ecrire(h, reglages=e), envois))
    r = lire(h)["reglages"]
    for e in envois:
        for k, v in e.items():
            assert r[k] == v


def test_le_profil_vit_dans_ses_tables():
    h, uid = compte()
    p = {"niveau": 1, "rythme": "annees", "but": "tester", "mondes": ["or", "crypto"], "bienvenue_vue": True}
    assert ecrire(h, profil=p)["profil"] == p
    assert client.get("/api/users/settings", headers=h).json()["trading_style"] == "long"
    prefs = client.get("/api/users/profile/preferences", headers=h)
    if prefs.status_code == 200:
        assert prefs.json()["markets"] == ["matieres", "crypto"]
    vue = base("SELECT bienvenue_vue FROM user_profile WHERE user_id = ?", uid)[0]["bienvenue_vue"]
    p2 = ecrire(h, profil={"niveau": None, "but": None, "bienvenue_vue": True})["profil"]
    assert p2 == {**p, "niveau": None, "but": None}
    assert base("SELECT bienvenue_vue FROM user_profile WHERE user_id = ?", uid)[0]["bienvenue_vue"] == vue
    assert lire(h)["profil"] == p2


@pytest.mark.parametrize("faux", [{"niveau": 3}, {"niveau": True}, {"rythme": "scalp"}, {"but": "riche"},
                                  {"mondes": ["or", "lune"]}, {"mondes": "or"}, {"mondes": [["or"]]}, {"bienvenue_vue": 1}])
def test_un_profil_faux_n_ecrit_rien(faux):
    h, _ = compte()
    avant = lire(h)
    r = ecrire(h, 400, profil=faux, reglages={"taille": 130}, prenom="Autre")
    assert r["code"] == "profil" and r["detail"]
    apres = lire(h)
    assert (apres["profil"], apres["reglages"], apres["moi"]) == (avant["profil"], avant["reglages"], avant["moi"])


def test_le_prenom():
    h, _ = compte()
    assert ecrire(h, prenom="  Zoé ")["prenom"] == "Zoé"
    assert lire(h)["moi"]["prenom"] == "Zoé"
    for faux in ("Z", "<b>Zoé</b>", "a" * 41, "Zoé\nx"):
        assert ecrire(h, 400, prenom=faux)["code"] == "prenom_invalide"
    assert lire(h)["moi"]["prenom"] == "Zoé"


def test_les_avis_ne_touchent_ni_aux_autres_ni_aux_heures_calmes():
    from api.services import notifications as N
    h, uid = compte()
    prefs = asyncio.run(N.lire_preferences(uid))
    prefs["categories"]["alertes"] = {"site": True, "appareil": False}
    prefs["categories"]["positions"] = {"site": True, "appareil": False}
    asyncio.run(N.ecrire_preferences(uid, prefs))
    avant = asyncio.run(N.lire_preferences(uid))
    r = ecrire(h, avis={"defi": False, "prix": True, "autre": False, "regle": "non"})["avis"]
    assert r == {"prix": True, "regle": True, "bilan": True, "defi": False}
    apres = asyncio.run(N.lire_preferences(uid))
    assert apres["categories"]["communaute"] == {"site": False, "appareil": False}
    avant["categories"].pop("communaute"), apres["categories"].pop("communaute")
    assert apres == avant
    assert lire(h)["avis"]["defi"] is False


# ── Les notes, et la cloison entre comptes ───────────────────────────────────

def test_les_notes():
    h, _ = compte()
    r = client.post("/api/espace/notes", headers=h, json={"q": " Bitcoin ", "t": " J'ai attendu. "})
    assert r.status_code == 200, r.text
    n = r.json()["note"]
    assert (n["q"], n["t"]) == ("Bitcoin", "J'ai attendu.") and abs(n["j"] / 1000 - time.time()) < 60
    client.post("/api/espace/notes", headers=h, json={"q": "", "t": "x" * 2000})
    notes = lire(h)["notes"]
    assert [x["t"] for x in notes] == ["x" * 2000, "J'ai attendu."] and notes[1] == n
    for faux in ({"q": "", "t": "  "}, {"q": "", "t": "x" * 2001}, {"q": "x" * 61, "t": "a"}):
        r = client.post("/api/espace/notes", headers=h, json=faux)
        assert r.status_code == 400 and r.json()["code"] in ("texte", "sujet")
    assert client.delete(f"/api/espace/notes/{n['id']}", headers=h).json() == {"ok": True}
    assert client.delete(f"/api/espace/notes/{n['id']}", headers=h).status_code == 404
    assert client.delete(f"/api/espace/notes/{2**40}", headers=h).status_code == 404


def test_deux_cents_notes_au_plus(monkeypatch):
    monkeypatch.setattr(E, "NOTES_MAX", 3)
    h, uid = compte()
    with ThreadPoolExecutor(6) as x:
        codes = list(x.map(lambda i: client.post("/api/espace/notes", headers=h, json={"q": "", "t": str(i)}).status_code, range(6)))
    assert sorted(codes) == [200] * 3 + [400] * 3
    assert len(base("SELECT id FROM espace_notes WHERE user_id = ?", uid)) == 3


def test_deux_comptes_ne_se_voient_pas():
    a, _ = compte()
    b, _ = compte()
    ecrire(a, reglages={"taille": 130}, profil={"niveau": 2}, prenom="Alix", avis={"prix": False})
    n = client.post("/api/espace/notes", headers=a, json={"q": "", "t": "secret"}).json()["note"]
    e = lire(b)
    assert e["reglages"]["taille"] == 100 and e["profil"]["niveau"] is None and e["avis"]["prix"] is True
    assert e["notes"] == [] and "secret" not in json.dumps(e)
    assert client.delete(f"/api/espace/notes/{n['id']}", headers=b).status_code == 404
    assert len(lire(a)["notes"]) == 1


def test_de_vieilles_lignes_abimees_n_empechent_pas_d_entrer():
    """Ce qu'un très vieux site a pu laisser : un solde jamais écrit, un favori sans nom, une position d'un sens et d'une
    écriture oubliés, des règles illisibles. Le compte s'ouvre quand même, partout."""
    h, moi = compte()
    client.get("/api/wallet/balance", headers=h)  # le premier passage crée le portefeuille

    async def abimer():
        await execute_write("UPDATE wallet SET balance = NULL, currency = NULL WHERE user_id = ?", (f"web_{moi}",))
        await execute_write("INSERT INTO web_favorites (user_id, symbol, added_at) VALUES (?, ?, ?)", (moi, "", "2025-02-01"))
        await execute_write("INSERT INTO web_favorites (user_id, symbol, added_at) VALUES (?, ?, ?)", (moi, "AAPL", "2025-02-01"))
        for symbole, sens, prix in (("btc-usd", "long", 60000), ("FOOBAR", "BUY", 12), ("TSLA", "LONG", 0)):
            await execute_write(
                "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, created_at) "
                "VALUES (?, ?, ?, ?, 1, 100, NULL, 'open', '2025-03-01 10:00:00')", (f"web_{moi}", symbole, sens, prix))
        await execute_write("INSERT INTO strategies (user_id, nom, regles, active, created_at, updated_at) "
                            "VALUES (?, 'Cassée', 'pas du json', 0, '2025-02-01', '2025-02-01')", (moi,))
    client.get("/api/strategies", headers=h)  # sa table aussi naît au premier passage
    asyncio.run(abimer())

    e = lire(h)
    assert e["suivis"] == ["AAPL"] and len(e["portefeuille"]["lignes"]) == 3
    b = client.get("/api/wallet/balance", headers=h)
    assert b.status_code == 200 and b.json()["balance"] == 0 and b.json()["currency"] == "USD"
    for a in ("wallet/stats", "wallet/positions", "wallet/history", "wallet/courbe", "favorites", "strategies", "journal",
              "users/export", "nord/bilan"):
        assert client.get(f"/api/{a}", headers=h).status_code == 200, a
