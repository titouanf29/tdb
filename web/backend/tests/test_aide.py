"""Nord et les questions sur le site : l'IA est cadrée, et la page a un repli."""

import json
import re
import time
from pathlib import Path

from fastapi.testclient import TestClient

from main import app
from api.routes import aide
from api.routes._llm import LLMUnavailable
from api.services.guide_site import DESTINATIONS, GUIDE, LECONS

client = TestClient(app)


def _compte():
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.11.{n % 250}.{(n // 250) % 250}"}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"aide.{n}@example.com", "password": "Bonjour2026", "username": f"aide{n % 10**7}"}).json()
    return {"Authorization": f"Bearer {d['access_token']}"}


def test_reponse_cadree(monkeypatch):
    vu = {}

    async def fausse_ia(messages, **k):
        vu["messages"] = messages
        return json.dumps({"reponse": "Allez dans **Mon espace** — puis Wallet : « Recommencer ».",
                           "destinations": ["wallet", "inventee", "wallet", "contacter", "analyse"]})
    monkeypatch.setattr(aide, "llm_chat", fausse_ia)
    h = _compte()
    r = client.post("/api/aide/question", headers=h, json={
        "question": "Je veux repartir de zéro", "page": "/wallet",
        "historique": [{"role": "moi", "texte": "Bonjour"}, {"role": "nimbo", "texte": "Bonjour."}]}).json()
    assert r["source"] == "ia"
    assert r["reponse"] == "Allez dans Mon espace, puis Wallet : « Recommencer »."
    assert [d["libelle"] for d in r["destinations"]] == ["Mon compte en détail", "Écrire à l'équipe",
                                                             "Ouvrir l'analyse complète"]
    systeme = vu["messages"][0]["content"]
    assert "Guide du site" in systeme and "le wallet de simulation" in systeme
    assert "Tu es Nord" in systeme and "Nimbo" not in systeme
    assert [m["role"] for m in vu["messages"]] == ["system", "user", "assistant", "user"]


def test_repli_quand_l_ia_ne_repond_pas(monkeypatch):
    async def panne(messages, **k):
        raise LLMUnavailable()
    monkeypatch.setattr(aide, "llm_chat", panne)
    r = client.post("/api/aide/question", headers=_compte(), json={"question": "Comment contacter l'équipe ?"}).json()
    assert r["source"] == "indisponible" and r["reponse"] is None


def test_reponse_illisible(monkeypatch):
    async def bavarde(messages, **k):
        return "Voici ma réponse sans JSON"
    monkeypatch.setattr(aide, "llm_chat", bavarde)
    r = client.post("/api/aide/question", headers=_compte(), json={"question": "Où est le journal ?"}).json()
    assert r["source"] == "indisponible"


def test_question_trop_longue_refusee():
    r = client.post("/api/aide/question", headers=_compte(), json={"question": "x" * 400})
    assert r.status_code == 422


def test_nord_a_remplace_nimbo_dans_ce_que_lisent_les_gens():
    lu = GUIDE + aide.CONSIGNES + " ".join(l for l, _ in DESTINATIONS.values()) + " ".join(aide.PAGES.values())
    assert "Nimbo" not in lu and "nuage" not in lu and "—" not in lu
    for onglet in ("Accueil", "Marchés", "Nord", "Apprendre", "S'entraîner", "Mon espace"):
        assert onglet in GUIDE


def test_le_guide_nomme_les_lignes_comme_l_ecran():
    """« Mot de passe et données » : le même nom sur l'écran, dans la recherche, chez Nord et dans le guide de l'IA."""
    front = Path(__file__).resolve().parents[2] / "frontend" / "src"
    nom = re.search(r"porte\('/settings', '([^']+)'", (front / "facade/espace/moi.js").read_text()).group(1)
    assert f"'{nom}', '/settings'" in (front / "facade/espace/recherche.js").read_text()
    assert (front / "facade/espace/guide.js").read_text().count(f"« {nom} »") >= 2
    assert f"« {nom} »" in GUIDE and DESTINATIONS["reglages_profil"][0] == nom
    reglages = (front / "app/settings/page.tsx").read_text()
    for partie in ("Mes ordres", "Notifications"):
        assert f'label: "{partie}"' in reglages and f"« {partie} »" in GUIDE


def test_chaque_destination_mene_a_un_ecran_qui_existe():
    front = Path(__file__).resolve().parents[2] / "frontend" / "src"
    # les écrans toujours là, et ceux qui viennent quand on les ouvre
    index = (front / "facade/espace/index.js").read_text()
    ecrans = "".join(re.search(rf"const {nom} = \{{(.*?)\n?\}},", index, re.S).group(1) for nom in ("ECRANS", "TARD"))
    for libelle, cible in DESTINATIONS.values():
        chemin = cible["lien"].split("?")[0]
        if chemin.startswith("/espace"):
            nom = (chemin.split("/") + ["accueil"])[2]
            assert re.search(rf"\b{nom}\b", ecrans), chemin
        else:
            assert (front / "app" / chemin.strip("/") / "page.tsx").exists(), chemin


def test_les_titres_des_lecons_sont_ceux_de_la_facade():
    source = (Path(__file__).resolve().parents[2] / "frontend/src/facade/mondes.js").read_text().replace("’", "'")
    assert list(LECONS) == list(range(1, 38))
    for titre in LECONS.values():
        assert titre in source, titre


def test_la_page_ou_l_on_est():
    assert aide._page("/espace/marches/suivis") == "les marchés" and aide._page("/espace") == "l'accueil"
    assert aide._page("/analysis?symbol=AAPL") == "l'analyse complète d'un actif"
    assert aide._page("/espace/inconnu") == "une page du site" == aide._page("/")


def test_une_detresse_a_sa_reponse_ecrite_ici_aussi(monkeypatch):
    vu = []

    async def ia(messages, **k):
        vu.append(messages)
        return json.dumps({"reponse": "Bonjour.", "destinations": []})
    monkeypatch.setattr(aide, "llm_chat", ia)
    h = _compte()
    monkeypatch.setattr(aide, "QUESTIONS_PAR_JOUR", 0)  # même quand la limite est atteinte
    for question, numero in (("Je veux mourir", "3114"), ("Je suis accro au trading", "09 74 75 13 13"),
                             ("On m'a arnaqué", "01 53 45 62 00")):
        r = client.post("/api/aide/question", headers=h, json={"question": question}).json()
        assert numero in r["reponse"] and r["source"] == "ia" and r["destinations"] == []
    assert vu == []
    # Ni avec la question suivante, que la page envoie avec les échanges d'avant.
    monkeypatch.setattr(aide, "QUESTIONS_PAR_JOUR", 80)
    client.post("/api/aide/question", headers=h, json={"question": "Où sont les leçons ?", "historique": [
        {"role": "moi", "texte": "Je veux mourir"}, {"role": "nimbo", "texte": "Appelez le 3114."}]})
    assert [m["content"] for m in vu[0][1:]] == ["Où sont les leçons ?"]
