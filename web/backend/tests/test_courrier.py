"""Les e-mails du compte : à qui ils parlent, où mènent leurs liens, comment ils s'écrivent. Rien ne part dehors."""

import asyncio
import html
import re
import time

import pytest
from fastapi.testclient import TestClient

from api import email_service as e
from api.routes import auth
from main import app

client = TestClient(app)


@pytest.fixture
def boite(monkeypatch):
    recus = []

    async def envoyer(a, objet, lettre):
        recus.append((a, objet, lettre))
        return "essai"
    monkeypatch.setattr(e, "envoyer", envoyer)
    monkeypatch.setattr(e, "EMAIL_ENABLED", True)
    monkeypatch.setenv("FRONTEND_URL", "https://captentdb.fr,https://autre.exemple")
    return recus


def lisible(lettre: str) -> str:
    """Ce qu'on lit : sans la tête, sans les balises, sans les adresses."""
    corps = lettre[lettre.index("<body"):]
    return re.sub(r"https?://\S+", "", html.unescape(re.sub(r"<[^>]*>", " ", corps)))


@pytest.mark.parametrize("prenom, attendu", [
    ("Léa", "Léa"), ("Jean-Pierre", "Jean-Pierre"), ("L'ami", "L'ami"), ("  Marie   Anne ", "Marie Anne"),
    (None, "lea7303"), ("", "lea7303"), ("lea2", "lea7303"), ("exemple.com", "lea7303"),
    ("http://exemple.com", "lea7303"), ("Gagnez 500 € sur exemple.com", "lea7303"),
    ("Un deux trois quatre", "lea7303"), ("A" * 31, "lea7303"),
])
def test_on_salue_par_le_prenom(prenom, attendu):
    assert e.appel({"first_name": prenom, "username": "lea7303"}) == attendu


def test_inscription_renvoi_et_oubli_disent_le_prenom(monkeypatch):
    dits = []

    def noter(nom):
        def faux(*a):
            dits.append((nom, *a[:2]))

            async def rien():
                return None
            return rien()
        return faux
    monkeypatch.setattr(auth, "EMAIL_ENABLED", True)
    monkeypatch.setattr(auth, "_envoyer_verification", noter("confirmer"))
    monkeypatch.setattr(auth, "_envoyer_lien", noter("oubli"))
    n = time.time_ns()
    mail, tete = f"zoe.{n}@example.com", {"X-Forwarded-For": f"10.93.{n // 1000 % 250}.{n // 250000 % 250}"}
    r = client.post("/api/auth/register", headers=tete, json={
        "email": mail, "password": "Bonjour2026", "first_name": "Zoé", "majeur": True, "cgu_version": "1.1"})
    assert r.status_code == 201, r.text
    assert re.fullmatch(r"zoe\d{4,}", r.json()["user"]["username"])  # le pseudo fabriqué, jamais choisi
    assert client.post("/api/auth/resend-verification", headers=tete, json={"email": mail}).status_code == 200
    assert client.post("/api/auth/forgot-password", headers=tete, json={"email": mail}).status_code == 200
    assert dits == [("confirmer", mail, "Zoé"), ("confirmer", mail, "Zoé"), ("oubli", mail, "Zoé")]


def test_les_lettres_menent_au_site_et_s_ecrivent_bien(boite):
    jeton = "aB_9-xYz"
    asyncio.run(e.send_verification_email("lea@example.com", "Léa", jeton))
    asyncio.run(e.send_password_reset_email("lea@example.com", "L'ami", jeton))
    asyncio.run(e.send_confirmation_abonnement("lea@example.com", "Léa", "5,99 €", "10/01/2027", "CaptenTDB"))
    assert [(a, o.split(" · ")[1]) for a, o, _ in boite] == [("lea@example.com", "CaptenTDB")] * 3
    confirmer, oubli, recu = (x[2] for x in boite)
    assert confirmer.count(f'href="https://captentdb.fr/verify-email?token={jeton}"') == 2
    assert oubli.count(f'href="https://captentdb.fr/reset-password?token={jeton}"') == 2
    assert "Bonjour  Léa" in lisible(confirmer) and "Bonjour  L’ami" in lisible(oubli)
    assert "24\u00a0heures" in confirmer and "1\u00a0heure" in oubli
    for lettre in (confirmer, oubli, recu):
        # Ni image, ni police, ni lien chez un tiers : ouvrir l'e-mail ne prévient personne.
        assert all(u.startswith("https://captentdb.fr") for u in re.findall(r'(?:src|href)="([^"]*)"', lettre))
        lu = lisible(lettre)
        assert not re.search(r"[\u2014\u2013]", lu), "pas de tiret long"
        assert "'" not in lu and not re.search(r"\S [;:!?»]", lu), lu


def test_l_ecriture_ne_touche_pas_aux_balises():
    avant = '<a href="https://x.fr/?a=l\'b" title="oui : non">l\'or : 3 jours ; « fini » !</a>'
    assert e._typo(avant) == ('<a href="https://x.fr/?a=l\'b" title="oui : non">'
                              'l’or\u00a0: 3\u00a0jours\u00a0; «\u00a0fini\u00a0»\u00a0!</a>')
