"""L'inscription et la session : les pseudos avec espaces passent, le pseudo
se fabrique quand il manque, les refus sont dits en français et portent un
code, le cookie suit le jeton, un compte suspendu ne passe plus nulle part."""

import asyncio
import re
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from api.database import execute_query, execute_write
from api.routes import auth
from api.services import push
from main import app

client = TestClient(app)


def _ip():
    return {"X-Forwarded-For": f"10.77.{int(time.time() * 1000) % 250}.{int(time.time() * 997) % 250}"}


def test_pseudo_avec_espaces_accepte():
    n = int(time.time() * 1000)
    r = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"  jean.{n}@example.com ", "password": "Bonjour2026", "username": f"  Jean   Dupont {n % 100000} "})
    assert r.status_code == 201, r.text
    assert r.json()["user"]["username"].lower() == f"jean dupont {n % 100000}"


def test_refus_en_francais():
    r = client.post("/api/auth/register", headers=_ip(), json={"email": "pas-une-adresse", "password": "x", "username": "Jo"})
    assert r.status_code == 422
    messages = " ".join(e["msg"] for e in r.json()["detail"])
    assert "Le pseudo doit contenir au moins 3 caractères." in messages
    assert "L'adresse e-mail n'est pas valide." in messages
    assert "Le mot de passe doit contenir au moins 6 caractères." in messages


def test_mot_de_passe_sans_chiffre_explique():
    n = int(time.time() * 1000)
    r = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"sans.chiffre.{n}@example.com", "password": "motdepasse", "username": f"sanschiffre{n % 10000}"})
    assert r.status_code == 400 and "un chiffre" in r.json()["detail"]


# ── Le compte ouvert par Nord : un prénom, pas de pseudo ─────────────────────

MDP = "Bonjour2026"
JOUR = 86400


def _hasard():
    return {"X-Forwarded-For": "10." + ".".join(str(secrets.randbelow(250)) for _ in range(3))}


def _email():
    return f"essai.{secrets.token_hex(8)}@example.com"


def _inscrire(**corps):
    # Un client neuf à chaque fois : les cookies d'un compte ne suivent pas le suivant.
    c = TestClient(app)
    corps = {"email": _email(), "password": MDP, "first_name": "Zoé", **corps}
    return c, c.post("/api/auth/register", headers=_hasard(), json={k: v for k, v in corps.items() if v is not None})


def _compte(uid):
    return asyncio.run(execute_query("SELECT * FROM web_users WHERE id = ?", (uid,)))[0]


def _regler(uid, **colonnes):
    asyncio.run(execute_write(f"UPDATE web_users SET {', '.join(c + ' = ?' for c in colonnes)} WHERE id = ?",
                              (*colonnes.values(), uid)))


def _porteur(r):
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def _refus(r, statut, code):
    assert r.status_code == statut, r.text
    assert r.headers["X-Code"] == code and r.json()["code"] == code
    assert r.json()["detail"]
    return r.json()


def _duree_cookie(r):
    """La durée du cookie de session, et le jeton qu'il porte."""
    m = re.search(r"tdb_sess=([^;]+);.*?Max-Age=(\d+)", r.headers.get("set-cookie", ""))
    assert m, r.headers
    assert "HttpOnly" in r.headers["set-cookie"]
    return int(m.group(2)), m.group(1)


@pytest.mark.parametrize("prenom, debut", [
    ("Jo", "jo"), ("L'ami", "lami"), ("Zoé", "zoe"), ("Cœur", "coeur"), ("李雷", "membre"), ("  Léa  ", "lea"),
    ("Jean-François de la Tour du Pin", "jeanfrancoisdelatour"),
])
def test_pseudo_fabrique_depuis_le_prenom(prenom, debut):
    _, r = _inscrire(first_name=prenom)
    assert r.status_code == 201, r.text
    u = r.json()["user"]
    assert u["first_name"] == prenom.strip()
    assert re.fullmatch(debut + r"\d{4}", u["username"])


def test_pseudo_fabrique_deja_pris_on_en_tire_un_autre(monkeypatch):
    prenom = "Prenom" + "".join(secrets.choice("abcdefgh") for _ in range(10))
    _, un = _inscrire(first_name=prenom)
    tires = iter([un.json()["user"]["username"], un.json()["user"]["username"], prenom.lower() + "x1"])
    monkeypatch.setattr(auth, "pseudo_fabrique", lambda *_a: next(tires))
    _, deux = _inscrire(first_name=prenom)
    assert deux.status_code == 201, deux.text
    assert deux.json()["user"]["username"] == prenom.lower() + "x1"


@pytest.mark.parametrize("prenom", ["J", " J ", "<b>Jo</b>", "Jo\nLa", "Jo\u0000", "x" * 41, "x" * 101, "   ", None, 12])
def test_prenom_refuse(prenom):
    _, r = _inscrire(first_name=prenom)
    assert r.status_code in (400, 422)
    _refus(r, r.status_code, "prenom_invalide")


def test_ancien_corps_sans_prenom_ni_accord():
    pseudo = "ancien" + secrets.token_hex(5)
    _, r = _inscrire(first_name=None, username=pseudo)
    assert r.status_code == 201, r.text
    assert r.json()["user"]["first_name"] == pseudo and r.json()["user"]["username"] == pseudo
    c = _compte(r.json()["user"]["id"])
    assert c["cgu_acceptees_le"] is None and c["cgu_version"] is None and c["majeur_declare_le"] is None


def test_preuves_de_l_accord_gardees():
    avant = datetime.now(timezone.utc).isoformat()
    _, r = _inscrire(majeur=True, cgu_version="2026-12-01")
    assert r.status_code == 201, r.text
    c = _compte(r.json()["user"]["id"])
    assert c["cgu_version"] == "2026-12-01"
    assert avant <= c["cgu_acceptees_le"] <= datetime.now(timezone.utc).isoformat()
    assert c["majeur_declare_le"] == c["cgu_acceptees_le"]


@pytest.mark.parametrize("accord", [
    {"majeur": True}, {"cgu_version": "2026-12-01"}, {"majeur": False, "cgu_version": "2026-12-01"},
    {"majeur": True, "cgu_version": " "}, {"majeur": "oui", "cgu_version": "2026-12-01"},
])
def test_accord_donne_a_moitie_refuse(accord):
    c, r = _inscrire(**accord)
    _refus(r, r.status_code, "accord")
    assert r.status_code in (400, 422)


# ── Les codes ────────────────────────────────────────────────────────────────

def test_codes_de_l_inscription():
    email, pseudo = _email(), "pris" + secrets.token_hex(5)
    assert _inscrire(email=email, username=pseudo)[1].status_code == 201
    d = _refus(_inscrire(email=email.upper())[1], 400, "email_pris")
    assert "a déjà un compte" in d["detail"]
    d = _refus(_inscrire(username=pseudo.upper())[1], 400, "pseudo_pris")
    assert d["detail"] == "Ce pseudo est déjà pris : choisissez-en un autre."
    _refus(_inscrire(password="motdepasse")[1], 400, "mdp_faible")
    _refus(_inscrire(password="x")[1], 422, "mdp_faible")
    d = _refus(_inscrire(email="pas-une-adresse")[1], 422, "email_invalide")
    assert d["detail"][0]["msg"] == "L'adresse e-mail n'est pas valide."
    _refus(_inscrire(username="a")[1], 422, "pseudo_invalide")


def test_inscriptions_fermees():
    async def regler(valeur):
        n = datetime.now(timezone.utc).isoformat()
        await execute_write(
            "INSERT INTO admin_settings (key, value, created_at, updated_at) VALUES ('registration_enabled', ?, ?, ?) "
            "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value", (valeur, n, n))
    asyncio.run(regler("false"))
    try:
        _refus(_inscrire()[1], 403, "ferme")
    finally:
        asyncio.run(regler("true"))


def test_deux_inscriptions_simultanees(monkeypatch):
    """Les deux trouvent l'adresse libre, une seule s'écrit. Le contrôle
    d'avant est rendu aveugle : c'est bien l'unicité en base qui est essayée."""
    email = _email()
    vrai, vues = auth.execute_query, []

    async def aveugle(sql, params=()):
        if sql == "SELECT id FROM web_users WHERE email = ?" and len(vues) < 2:
            vues.append(params)
            return []
        return await vrai(sql, params)
    monkeypatch.setattr(auth, "execute_query", aveugle)
    with ThreadPoolExecutor(2) as pool:
        r = list(pool.map(lambda _: _inscrire(email=email)[1], range(2)))
    assert sorted(x.status_code for x in r) == [201, 400], [x.text for x in r]
    _refus(next(x for x in r if x.status_code == 400), 400, "email_pris")
    assert len(asyncio.run(execute_query("SELECT id FROM web_users WHERE email = ?", (email,)))) == 1


def test_double_appui_avec_un_pseudo_parle_de_l_adresse(monkeypatch):
    """Le premier envoi s'écrit pendant que le second vérifie : même adresse et
    même pseudo, c'est l'adresse qu'il faut dire prise, pas le pseudo."""
    email, pseudo = _email(), f"double{secrets.randbelow(10**7)}"
    vrai, passe = auth.execute_query, []

    async def entre_deux(sql, params=()):
        r = await vrai(sql, params)
        if "FROM web_users WHERE email = ?" in sql and not passe:
            passe.append(1)
            await execute_write("INSERT INTO web_users (email, username, password_hash, created_at) VALUES (?, ?, 'x', ?)",
                                (email, pseudo, "2026-12-24T10:00:00+00:00"))
        return r
    monkeypatch.setattr(auth, "execute_query", entre_deux)
    _refus(_inscrire(email=email, username=pseudo)[1], 400, "email_pris")


def test_connexion_refusee_porte_un_code():
    email = _email()
    _inscrire(email=email)
    c = TestClient(app)
    a = _refus(c.post("/api/auth/login", headers=_hasard(), json={"email": email, "password": "Autre2026"}), 401, "identifiants")
    b = _refus(c.post("/api/auth/login", headers=_hasard(), json={"email": _email(), "password": MDP}), 401, "identifiants")
    assert a == b  # rien ne dit si l'adresse a un compte
    _refus(c.post("/api/auth/login", headers=_hasard(), json={"email": email}), 422, "identifiants")


# ── Le cookie ────────────────────────────────────────────────────────────────

@pytest.mark.parametrize("rester, duree", [(False, 3600), (True, 30 * JOUR)])
def test_cookie_a_chaque_porte(rester, duree):
    c, r = _inscrire(remember_me=rester)
    uid = r.json()["user"]["id"]
    assert _duree_cookie(r) == (duree, r.json()["access_token"])

    r = c.post("/api/auth/refresh", headers=_porteur(r))
    assert r.status_code == 200
    assert _duree_cookie(r) == (duree, r.json()["access_token"])

    # Le lien de l'e-mail, ouvert dans le même navigateur, garde le choix fait.
    jeton = asyncio.run(auth._create_verification_token(uid))
    r = c.get(f"/api/auth/verify-email?token={jeton}", headers=_hasard())
    assert r.status_code == 200, r.text
    assert _duree_cookie(r) == (duree, r.json()["access_token"])

    r2 = c.post("/api/users/change-password", headers={**_porteur(r), **_hasard()},
                json={"current_password": MDP, "new_password": "Nouveau2026"})
    assert r2.status_code == 200, r2.text
    assert _duree_cookie(r2) == (duree, r2.json()["access_token"])
    # Le nouveau jeton ouvre, l'ancien ne passe plus.
    assert c.get("/api/auth/me", headers=_porteur(r2)).status_code == 200
    assert c.get("/api/auth/me", headers=_porteur(r)).status_code == 401


def test_lien_ouvert_ailleurs_donne_une_session_courte():
    _, r = _inscrire(remember_me=True)
    autre, _ = _inscrire(remember_me=True)  # le navigateur de quelqu'un d'autre
    jeton = asyncio.run(auth._create_verification_token(r.json()["user"]["id"]))
    assert _duree_cookie(autre.get(f"/api/auth/verify-email?token={jeton}", headers=_hasard()))[0] == 3600


def test_changement_de_mot_de_passe_refuse():
    c, r = _inscrire()
    def changer(actuel, nouveau):
        return c.post("/api/users/change-password", headers={**_porteur(r), **_hasard()},
                      json={"current_password": actuel, "new_password": nouveau})
    _refus(changer("Faux2026", "Nouveau2026"), 401, "identifiants")
    _refus(changer(MDP, "court"), 400, "mdp_faible")


# ── La suspension ────────────────────────────────────────────────────────────

def _dans(**delta):
    return (datetime.now(timezone.utc) + timedelta(**delta)).isoformat()


def test_suspendu_refuse_a_chaque_requete():
    email = _email()
    c, r = _inscrire(email=email)
    uid, h = r.json()["user"]["id"], _porteur(r)
    assert c.get("/api/auth/me", headers=h).status_code == 200
    _regler(uid, suspendu_le=_dans(), suspendu_motif="Messages insultants", suspendu_jusqu_au=_dans(days=7))
    # Le jeton d'avant, sur des routes de fichiers différents.
    for methode, chemin in (("GET", "/api/auth/me"), ("GET", "/api/users/settings"), ("GET", "/api/wallet/balance"),
                            ("GET", "/api/favorites"), ("POST", "/api/auth/refresh"), ("DELETE", "/api/favorites/AAPL")):
        d = _refus(c.request(methode, chemin, headers=h), 403, "suspendu")
        assert d["motif"] == "Messages insultants" and d["jusqu_au"]
        assert d["detail"].startswith("Ce compte est suspendu. Motif : Messages insultants. Il rouvrira le ")
    # À la connexion : le motif, seulement à qui a le bon mot de passe.
    _refus(c.post("/api/auth/login", headers=_hasard(), json={"email": email, "password": MDP}), 403, "suspendu")
    _refus(c.post("/api/auth/login", headers=_hasard(), json={"email": email, "password": "Faux2026"}), 401, "identifiants")


def test_suspendu_sans_motif_ni_fin():
    c, r = _inscrire()
    for colonnes in ({"suspendu_le": _dans()}, {"suspendu_le": None, "is_active": 0},
                     {"suspendu_le": _dans(), "is_active": 1, "suspendu_jusqu_au": "pas une date"}):
        _regler(r.json()["user"]["id"], **colonnes)
        d = _refus(c.get("/api/auth/me", headers=_porteur(r)), 403, "suspendu")
        assert d == {"detail": "Ce compte est suspendu.", "code": "suspendu", "motif": None, "jusqu_au": None}


def test_suspension_echue_se_rouvre_seule():
    c, r = _inscrire()
    uid = r.json()["user"]["id"]
    _regler(uid, suspendu_le=_dans(days=-8), suspendu_motif="x", suspendu_jusqu_au=_dans(days=-1), is_active=0)
    assert c.get("/api/auth/me", headers=_porteur(r)).status_code == 200
    u = _compte(uid)
    assert u["is_active"] == 1 and u["suspendu_le"] is None and u["suspendu_motif"] is None


def test_suspension_reposee_au_meme_instant_n_est_pas_levee():
    _, r = _inscrire()
    uid = r.json()["user"]["id"]
    _regler(uid, suspendu_le=_dans(days=-8), suspendu_jusqu_au=_dans(days=-1), is_active=0)
    lu = _compte(uid)
    _regler(uid, suspendu_le=_dans(), suspendu_jusqu_au=_dans(days=30))  # l'administration, entre-temps
    asyncio.run(auth._rouvrir_si_echue(lu))
    assert auth.suspension_de(_compte(uid))


def test_suspendu_peut_encore_ecrire_a_l_equipe():
    def ouvert(chemin, methode="GET"):
        return auth._ouvert_aux_suspendus(auth.Request({"type": "http", "method": methode, "path": chemin, "headers": []}))
    assert ouvert("/api/community/messages-equipe") and ouvert("/api/community/messages-equipe/12/lu")
    assert not ouvert("/api/community/messages-equipe-x") and not ouvert("/api/community/messages")
    # Et retirer son appareil des notifications, sans pouvoir en inscrire un.
    assert ouvert("/api/push/abonnement", "DELETE")
    assert not ouvert("/api/push/abonnement", "POST") and not ouvert("/api/push/abonnement/12", "DELETE")


# ── Les appareils : un nouveau mot de passe les retire tous ──────────────────

def _appareils(uid):
    return [r["appareil"] for r in asyncio.run(execute_query("SELECT appareil FROM push_abonnements WHERE user_id = ? ORDER BY id", (uid,)))]


def _abonner(uid, nom):
    asyncio.run(push.init())
    asyncio.run(execute_write("INSERT INTO push_abonnements (user_id, endpoint, p256dh, auth, cree_le, appareil) VALUES (?, ?, 'p', 'a', ?, ?)",
                              (uid, f"https://exemple.fr/{secrets.token_hex(8)}", _dans(), nom)))


def test_un_nouveau_mot_de_passe_retire_les_appareils():
    c, r = _inscrire()
    _, autre = _inscrire()
    uid, voisin = r.json()["user"]["id"], autre.json()["user"]["id"]
    for u, nom in ((uid, "Téléphone"), (uid, "Ordinateur"), (voisin, "Tablette")):
        _abonner(u, nom)
    faux = c.post("/api/users/change-password", headers={**_porteur(r), **_hasard()}, json={"current_password": "Faux2026", "new_password": "Nouveau2026"})
    assert faux.status_code == 401 and _appareils(uid) == ["Téléphone", "Ordinateur"]
    assert c.post("/api/users/change-password", headers={**_porteur(r), **_hasard()},
                  json={"current_password": MDP, "new_password": "Nouveau2026"}).status_code == 200
    assert _appareils(uid) == [] and _appareils(voisin) == ["Tablette"]

    # Le lien « mot de passe oublié » ferme les sessions, lui aussi.
    _abonner(uid, "Ancien téléphone")
    jeton = secrets.token_urlsafe(32)
    asyncio.run(execute_write("INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)",
                              (uid, auth._empreinte(jeton), _dans(minutes=20), _dans())))
    assert c.post("/api/auth/reset-password", headers=_hasard(), json={"token": jeton, "password": "Encore2026"}).status_code == 200
    assert _appareils(uid) == [] and _appareils(voisin) == ["Tablette"]


def test_en_tete_host_trafique_n_ouvre_rien():
    c, r = _inscrire()
    _regler(r.json()["user"]["id"], suspendu_le=_dans())
    _refus(c.get("/api/auth/me", headers={**_porteur(r), "Host": "x/api/community/messages-equipe/?"}), 403, "suspendu")


# ── La dernière venue ────────────────────────────────────────────────────────

def test_derniere_venue_toutes_les_cinq_minutes(monkeypatch):
    email = _email()
    c, r = _inscrire(email=email)
    uid, h = r.json()["user"]["id"], _porteur(r)
    assert _compte(uid)["last_login"] is None
    c.get("/api/auth/me", headers=h)
    premiere = _compte(uid)["last_active"]
    assert premiere

    ecrits, vrai = [], auth.execute_write

    async def espion(sql, params=()):
        ecrits.append(sql)
        await vrai(sql, params)
    monkeypatch.setattr(auth, "execute_write", espion)
    for _ in range(3):
        c.get("/api/auth/me", headers=h)
    assert not ecrits and _compte(uid)["last_active"] == premiere

    _regler(uid, last_active=_dans(minutes=-6))
    c.get("/api/auth/me", headers=h)
    assert _compte(uid)["last_active"] > premiere

    c.post("/api/auth/login", headers=_hasard(), json={"email": email, "password": MDP})
    assert _compte(uid)["last_login"] >= premiere


def test_renouveler_sa_session_n_est_pas_une_visite():
    """Un onglet oublié ouvert renouvelle sa session tout seul : le compte n'est pas « revenu » pour autant."""
    c, r = _inscrire()
    uid, h = r.json()["user"]["id"], _porteur(r)
    _regler(uid, last_active=_dans(days=-3))
    avant = _compte(uid)["last_active"]
    assert c.post("/api/auth/refresh", headers=h).status_code == 200
    assert _compte(uid)["last_active"] == avant
    c.get("/api/auth/me", headers=h)
    assert _compte(uid)["last_active"] > avant
