"""Les textes légaux citent le site : ses boutons, ses écrans, ses versions. Un nom changé d'un côté se change de l'autre."""

import html
import re
from pathlib import Path

import pytest

from api import legal
from api.services.notifications import CATEGORIES

SITE = Path(__file__).resolve().parents[2] / "frontend/src"
TEXTES = {n: f"app/{n}/page.tsx" for n in ("politique-de-confidentialite", "cgu", "cgv", "mentions-legales")}
MOIS = "janvier|février|mars|avril|mai|juin|juillet|août|septembre|octobre|novembre|décembre"
# Des mots du droit ou de la langue, pas des noms d'écran.
PAS_UN_ECRAN = {"droit à l'oubli", "le Service", "l'Éditeur", "le Client", "en l'état", "via le support", "personne physique",
                "en qualité de professionnel", "possible", "CGU", "Complet", "TradingView", "Commenté"}


def net(t):
    """Le texte tel qu'on le lit : une seule sorte d'espace et d'apostrophe."""
    t = html.unescape(t.replace("\\u00a0", " ").replace("\\u202f", " ").replace("\\u2060", ""))
    return re.sub(r"\s+", " ", t.replace("\u2060", "").replace("\u2019", "'"))


def lire(chemin):
    return net((SITE / chemin).read_text(encoding="utf-8"))


def sans_notes(texte):
    """La page sans ses commentaires : seul ce qui s'affiche compte."""
    return re.sub(r"/\*.*?\*/", "", texte)


@pytest.fixture(scope="module")
def site():
    """Tout ce que le site affiche, hors des textes légaux et des fichiers fabriqués."""
    return " ".join(
        net(f.read_text(encoding="utf-8")) for dossier in ("app", "components", "facade") for f in sorted((SITE / dossier).rglob("*"))
        if f.suffix in (".js", ".ts", ".tsx", ".html") and f.name != "_page.js" and "essais" not in f.parts
        and str(f.relative_to(SITE)) not in TEXTES.values())


@pytest.mark.parametrize("nom", TEXTES)
def test_les_boutons_et_les_ecrans_cites_existent(nom, site):
    cites = {c for c in re.findall(r"« ([^«»]{3,60}) »", sans_notes(lire(TEXTES[nom])))} - PAS_UN_ECRAN
    assert cites, "le texte ne cite plus rien : cet essai ne sert plus"
    assert [c for c in sorted(cites) if c not in site] == []


def test_le_bouton_de_commande_est_celui_de_la_page_premium():
    cite = re.search(r"valide sa commande par le bouton « (.+?) »", lire(TEXTES["cgv"]))[1]
    assert re.search(rf"`{re.escape(cite)} : \$\{{prix\}} par mois`", lire("app/premium/page.tsx"))


@pytest.mark.parametrize("nom", TEXTES)
def test_la_version_et_la_date_sont_les_memes_en_haut_et_en_bas(nom):
    haut, bas = (re.search(m, lire(TEXTES[nom]))[0] for m in (r"marques=\{\[.*?\]\}", r"<span>Version .*?</span>"))
    version = r"[Vv]ersion (\{[^}]+\}|\d+\.\d+)"
    date = rf"(?:{MOIS}) 20\d\d"
    assert re.search(version, haut)[1] == re.search(version, bas)[1]
    assert re.search(date, haut, re.I)[0].lower() == re.search(date, bas, re.I)[0].lower()


def test_la_version_des_conditions_de_vente_est_la_meme_des_deux_cotes(monkeypatch):
    monkeypatch.delenv("CGV_VERSION", raising=False)
    assert f'cgv_version: "{legal.version_cgv()}"' in lire("lib/legal-serveur.ts")


def test_les_pages_legales_interrogent_le_serveur_du_site():
    """L'adresse du serveur est la même pour le relais et pour les textes : sinon ils resteraient à leur état de départ."""
    for f in ("middleware.ts", "lib/actifs-serveur.ts", "lib/legal-serveur.ts"):
        assert "(process.env.BACKEND_URL || " in lire(f), f


def test_l_inscription_garde_la_version_affichee_des_conditions():
    assert re.search(r'export const VERSION_CGU = "\d+\.\d+";', lire("lib/legal.ts"))
    assert "cguVersion: VERSION_CGU" in lire("facade/espace/entree.js")


def test_les_avis_cites_sont_ceux_de_la_cloche():
    cites = re.search(r"Les avis reçus dans la cloche \((.+?)\)", lire(TEXTES["politique-de-confidentialite"]))[1].split(", ")
    assert len(cites) == len([c for c in CATEGORIES if not c.get("admin_only")])


@pytest.mark.parametrize("texte, cible, renvoi", [
    ("cgu", "cgu", r"\(voir l'article (\d+)\) : les mêmes outils"),
    ("politique-de-confidentialite", "politique-de-confidentialite", r"n'est pas branché \(article (\d+)\)"),
    ("mentions-legales", "cgu", r"dans les conditions de l'article (\d+) des CGU"),
])
def test_les_renvois_menent_au_bon_article(texte, cible, renvoi):
    titres = dict(re.findall(r'<LegalSectionTitle num="(\d+)" id="[^"]+" title="([^"]+)"', lire(TEXTES[cible])))
    attendu = {"cgu": "Abonnement Premium", "politique-de-confidentialite": "Sous-traitants & transferts hors UE",
               "mentions-legales": "Disponibilité du service"}[texte]
    assert titres[re.search(renvoi, lire(TEXTES[texte]))[1]] == attendu


def test_l_age_est_celui_que_demande_l_inscription():
    """Les leçons se lisent sans compte, et rien n'y demande l'âge : la règle porte sur le compte, ici comme dans les réponses de Nord."""
    for nom, debut in (("cgu", "La création d'un compte est"), ("politique-de-confidentialite", "La création d'un compte CaptenTDB est")):
        texte = re.sub(r"</?strong[^>]*>", "", lire(TEXTES[nom]))
        assert f"{debut} strictement réservée aux personnes physiques âgées d'au moins 18 ans" in texte
        assert "strictement réservé aux" not in texte
    assert "J'ai 18 ans ou plus." in lire("facade/espace/entree.js")
    assert "Il faut avoir 18 ans pour créer un compte." in lire("facade/prudence.js")


def test_on_supprime_son_compte_par_le_chemin_ecrit():
    chemin = "« Mon espace »{}« Compte », puis la ligne « Mot de passe et données », puis « Supprimer mon compte »."
    assert chemin.format(", ") in lire(TEXTES["cgu"])
    assert chemin.format(" : ouvrez ") in lire(TEXTES["politique-de-confidentialite"])
    assert "nom: (c) => (c.vrai ? 'Compte'" in lire("facade/espace/moi.js")
    assert "porte('/settings', 'Mot de passe et données'" in lire("facade/espace/moi.js")
    assert "Supprimer mon compte" in lire("app/settings/page.tsx")


def test_l_abonnement_ne_se_dit_ouvert_que_s_il_l_est():
    """Entre le jour où l'éditeur a un statut et celui où la vente ouvre, les mentions légales disent que l'abonnement n'est pas encore ouvert."""
    assert ("{e.offre_ouverte ? \"L'abonnement Premium est régi par les\" : \"L'abonnement Premium n'est pas encore ouvert. "
            "Le jour venu, il sera régi par les\"}") in lire(TEXTES["mentions-legales"])


def test_les_e_mails_du_site_sont_ceux_que_l_on_annonce():
    """Un nouvel e-mail aux membres se dit d'abord dans la politique de confidentialité, puis dans la réponse de Nord et le courrier d'accueil."""
    code = (SITE.parents[1] / "backend/api/email_service.py").read_text(encoding="utf-8")
    assert set(re.findall(r"^async def (send_\w+)", code, re.M)) == {"send_verification_email", "send_password_reset_email", "send_confirmation_abonnement"}
    assert "l'annonce d'un changement de prix" in lire(TEXTES["politique-de-confidentialite"])
    assert "confirmer votre abonnement ou annoncer un changement de prix" in re.sub(r'"\s*"', "", code)
    assert "ni publicité ni lettre d'information" in lire("facade/prudence.js")
