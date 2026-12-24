"""Les phrases tapées par les visiteurs : on lit ce qu'elles disent, et rien d'autre.

Deux défauts à ne plus revoir. « Tester sans risquer mon argent » menait à
l'or et au pétrole, parce que le mot « argent » passait pour le métal. Et
« une position sur 3 mois » rendait une durée que le scanner refusait.
"""
import asyncio
import inspect
import re

import pytest

from api.routes import daily_intent
from api.routes._intent import ZONE_MOTS, parse
from api.routes.daily_intent import (_mis_bout_a_bout, clarifying_question, detect_market_strict,
                                     pick_assets, suggest_actions)


# ── « 3 mois » : ce que la phrase rend, le scanner doit savoir le lancer ─────

def _unite_acceptee(unite: str) -> bool:
    """La règle de la route du scan, lue dans sa signature et non recopiée ici."""
    from api.routes.analysis import scan_market
    regle = next(m.pattern for m in inspect.signature(scan_market).parameters["timeframe"].default.metadata
                 if getattr(m, "pattern", None))
    return re.fullmatch(regle, unite) is not None


@pytest.mark.parametrize("phrase, horizon", [
    ("Une position sur 3 mois", "long"),
    ("Les meilleures configurations sur 3 mois", "long"),     # un exemple proposé par l'écran
    ("une position à tenir 2 ans", "long"),
    ("j'ai 10 jours devant moi", "long"),
    ("Une opportunité sur 4 semaines en Europe et aux US", "swing"),
    ("Du short sur la crypto cette semaine", "swing"),
    ("J'ai 4 h devant moi, un trade en long ou short", "day"),
    ("j'ai 20 minutes devant moi", "scalp"),
    ("j'ai 2h30 devant moi", "day"),
    ("j'ai 20 ans devant moi", "long"),
    ("un placement à 5 ans", "long"),
    ("un placement sur les actions américaines, à 10 ans", "long"),
    ("à 5 ans, un placement sur l'or", "long"),
    ("j'ai 5 ans d'horizon, je veux investir", "long"),
    ("une position sur 3 semaines que je peux surveiller le soir", "swing"),
    ("un trade pour les 2 heures que j'ai devant moi", "day"),
    ("je veux revendre dans 3 mois", "long"),
    ("un trade pour aujourd'hui", "day"),
    ("3 mois", "long"),
    ("2 semaines max", "swing"),
    ("jamais plus dune heure en position", "scalp"),
    ("nonante minutes de libre cet aprem", "day"),            # en Belgique, en Suisse
    ("g 3/4 dheure de pause", "scalp"),
    ("en arrêt 3 semaines", "long"),
    ("45 min de pause toutes les 4h30, un truc sur le pétrole", "scalp"),
    ("sous 3 mois je veux revendre", "long"),
    ("à garder jusqu'à la retraite, dans 10 ans", "long"),
])
def test_chaque_duree_lue_se_lance_dans_le_scanner(phrase, horizon):
    lu = parse(phrase)
    assert lu["horizon"] == horizon
    assert _unite_acceptee(lu["timeframe"]), f"{lu['timeframe']} serait refusé par le scan"


def test_l_unite_rendue_est_connue_du_moteur():
    from api.routes._scoring import TIMEFRAME_FETCH
    for minutes in (1, 30, 60, 240, 1440, 10080, 43200, 129600, 525600):
        for lecture in (f"sur {minutes} minutes", f"j'ai {minutes} minutes devant moi"):
            assert parse(lecture)["timeframe"] in TIMEFRAME_FETCH


@pytest.mark.parametrize("phrase", [
    "J'ai 20 ans et je veux investir en bourse",              # un âge
    "à 45 ans je débute",
    "ma fille de 12 ans veut apprendre",
    "je débute depuis 2 mois, trouve moi une opportunité",    # une ancienneté
    "ça fait 2 ans que je trade",
    "ça fait 3 mois que l'or monte",
    "je trade, ça fait 2 ans",
    "2 ans que je trade",
    "j'ai dormi 4h cette nuit",
    "mon livre arrive dans 2 jours",                          # un rendez-vous
    "la crypto le week-end et le forex la semaine",           # une habitude
    "j'ai 3 ans d'expérience",
    "quelle action acheter aujourd'hui",                      # quand on achète, pas combien de temps on garde
    "je commence la bourse aujourd'hui",
    "New York ouvre à 15h30",                                 # l'heure qu'il est
    "que faire avant 17 h",
    "il est 3h du mat, montre moi la bourse de Tokyo",
    "un trade sur le cac 30 min après l'ouverture",
    "un trade toutes les 2 heures sur le dax",                # une fréquence
    "la moyenne mobile à 200 jours sur l'or",                 # un réglage d'indicateur
    "42 ans de travail derrière moi",
    "mon compte est validé sous 48h",                         # un délai
    "pas question de bloquer mes sous 10 ans",                # un refus
    "explique-moi la bourse comme si j'avais 5 ans",
    # Rien ne dit ce que la durée mesure, et la phrase ne demande rien à trader.
    "arrêter de regarder mon compte toutes les 5 minutes",
    "aujourd'hui je note mes erreurs de cette semaine",
    "apprendre à trader en 2 semaines",
    "je suis à court ce mois-ci",
])
def test_une_duree_qui_ne_parle_pas_de_la_position(phrase):
    assert parse(phrase)["horizon"] is None


@pytest.mark.parametrize("phrase, horizon", [
    ("j'ai 25 ans, une position sur 3 semaines", "swing"),
    ("42 ans de travail derrière moi, deux heures devant moi ce matin", "day"),
])
def test_un_age_n_efface_pas_la_duree_demandee(phrase, horizon):
    assert parse(phrase)["horizon"] == horizon


@pytest.mark.parametrize("phrase, redit", [
    ("j'ai 10 jours devant moi", "10 jours devant vous"),
    ("j'ai 90 minutes devant moi", "1 h 30 devant vous"),
    ("une position sur 6 semaines", "~6 semaines"),
    ("une position sur 18 mois", "~18 mois"),
    ("une position sur 1 mois", "~1 mois"),
    ("sur 2 ans", "~2 ans"),
])
def test_la_duree_est_redite_sans_arrondi(phrase, redit):
    assert redit in parse(phrase)["understood"][0]


# ── Le sens : ce que la personne veut faire passe avant ce que fait le cours ──

@pytest.mark.parametrize("phrase, sens", [
    ("ça baisse, j'achète quoi", "long"),
    ("le cac baisse j'achete", "long"),
    ("Du short sur la crypto", "short"),
    ("jouer la baisse du CAC", "short"),
    ("parier à la hausse sur Apple", "long"),
    ("long ou short", "both"),
    ("ça baisse, que faire", "both"),                          # un constat n'est pas une demande
    ("j'ai acheté du bitcoin, ça descend", "both"),
    ("une position long terme", "both"),
    ("une position long-terme sur Apple", "both"),
    # Un constat, une peur, une question, ses propres actions : aucun sens demandé.
    ("le bitcoin baisse, que faire", "both"),
    ("Apple baisse, que faire ?", "both"),
    ("j'ai peur de la baisse", "both"),
    ("c'est quoi un short", "both"),
    ("je veux vendre mes actions", "both"),
    ("je n'ai jamais acheté d'actions", "both"),
    ("short term trading", "both"),
    # Un sens refusé.
    ("pas de vente à découvert", "long"),
    ("je ne veux pas vendre à découvert", "long"),
    ("achat seulement, pas de short", "long"),
    ("uniquement à l'achat, sans vente à découvert", "long"),
    ("je n'achète jamais de crypto", "both"),
    # « Je vends » ne parie sur la baisse que s'il le dit.
    ("je vends le bitcoin à découvert", "short"),
    ("je vends mon bitcoin ?", "both"),
    ("je shorte le bitcoin", "short"),
    ("jcherche pas a acheter, jveux shorter", "short"),
    ("parier contre les banques italiennes", "short"),
    ("pas de levier pas de vente à découvert, j'achète", "long"),
    ("un truc qui monte, pas un truc qui descend", "long"),
    ("acheter l'euro, euh non pardon, le vendre", "short"),
    # Ni un ordre, ni un pari : une expression, une plainte, une abstention.
    ("mon pouvoir d'achat baisse et la hausse du loyer n'arrange rien", "both"),
    ("j'ai lu le site de long en large", "both"),
    ("en short et en tongs au camping", "both"),
    ("ne rien acheter aujourd'hui", "both"),
    ("j'ai jamais shorté", "both"),
])
def test_le_sens_demande(phrase, sens):
    assert parse(phrase)["direction"] == sens


@pytest.mark.parametrize("phrase", ["j'achète ou je vends ?", "l'or, on achète ou on vend ?",
                                    "faut-il acheter ou vendre l'or ?", "les deux sens"])
def test_acheter_ou_vendre_garde_les_deux_sens(phrase):
    lu = parse(phrase)
    assert lu["direction"] == "both" and any("Les deux sens" in u for u in lu["understood"])


@pytest.mark.parametrize("phrase, exigence", [
    ("je veux pas tout perdre", None),
    ("je n'y connais rien du tout", None),
    ("risque maximum 100 euros, merci beaucoup", None),
    ("un maximum d'idées", 50),
    ("toutes les opportunités en Europe", 50),
    ("je ne veux plus de trades perdants", None),
    ("je perds tous les trades", None),
    ("j'ai fait plein de trades perdants", None),
    ("je ne veux plus d'idées, juste apprendre", None),
    ("envoie-moi plein de trades", 50),
    ("Les meilleures configurations", 70),
    ("que des trucs sûrs", 70),
    ("que des trucs sur l'or", None),
    ("peu mais bon", 70),
    ("un max de trucs", 50),
    ("j'ai lu le site de long en large", None),
])
def test_une_peur_n_elargit_pas_la_recherche(phrase, exigence):
    assert parse(phrase)["min_score"] == exigence


# ── « argent » : la monnaie, sauf quand la phrase dit clairement le métal ────

@pytest.mark.parametrize("phrase", [
    "Tester sans risquer mon argent",
    "Je veux gagner de l'argent",
    "j'ai de l'argent à placer",
    "m'entraîner avec de l'argent fictif",
    "ne pas perdre d'argent",
    "je veux tester sur l'argent virtuel",
    "protéger l'argent que j'ai mis de côté",
    "j'y connais rien sur l'argent et la bourse",
    "j'ai peur de perdre mon argent, or je veux essayer",
])
def test_argent_la_monnaie_ne_mene_a_aucun_marche(phrase):
    assert detect_market_strict(phrase) is None
    assert "MATIERES" not in parse(phrase)["zones"]


@pytest.mark.parametrize("phrase", [
    "le cours de l'argent",
    "Une position sur l'argent",
    "trader l'argent métal",
    "l'or et l'argent",
    "or, argent et cuivre",
    "l'once d'argent",
    "silver",
])
def test_argent_le_metal_reste_reconnu(phrase):
    assert detect_market_strict(phrase) == "commodities"
    assert "MATIERES" in parse(phrase)["zones"]


# ── « or » de liaison, « paris » que l'on prend, marché que l'on écarte ──────

@pytest.mark.parametrize("phrase", [
    "or je débute",
    "je n'y connais rien, or je veux investir",
    "Or, comment on fait pour débuter",
    "Or c'est quoi une action",
    "la bourse c'est comme les paris sportifs ?",
    "j'ai arrêté les paris",
    "or mon compte baisse",
    "je veux investir mais pas dans la crypto",
    "pas de crypto svp",
    "pas de crypto, de forex ni d'or",
    "ni crypto ni forex",
    "je ne veux pas trader le forex",
    "je n'ai pas envie d'investir dans la crypto",
    "la crypto, non merci",
    "la crypto c'est pas pour moi",
    "j'habite à Paris",
    "un vol Paris New York, 8h à tuer",
    "je veux rien en crypto",
    "la crypto non plus",
    "les chiffres de l'emploi US",
    "donnez-moi un indice, je comprends rien",
    "on n'a pas de pétrole mais on a des idées",
])
def test_un_marche_ecarte_n_est_pas_un_marche_voulu(phrase):
    assert detect_market_strict(phrase) is None
    assert parse(phrase)["zones"] == []


@pytest.mark.parametrize("phrase, ecartees", [
    ("tout sauf la crypto", {"CRYPTO"}),
    ("tout sauf les actions américaines et la crypto", {"USA", "CRYPTO"}),
    ("tout sauf la crypto, l'or et les actions américaines", {"USA", "CRYPTO", "MATIERES"}),
    ("tout sauf l'argent métal", {"MATIERES"}),
    ("toutes les zones hors crypto", {"CRYPTO"}),
])
def test_tout_sauf_un_marche(phrase, ecartees):
    """Aucun marché n'est nommé pour l'accueil. Le scanner, lui, sait décocher."""
    assert detect_market_strict(phrase) is None
    assert set(ZONE_MOTS) - set(parse(phrase)["zones"]) == ecartees


@pytest.mark.parametrize("phrase, marche, zone", [
    ("l'or, je le trouve cher", "commodities", "MATIERES"),
    ("la bourse de Paris", "europe", "EUROPE"),
    ("pourquoi pas de l'or", "commodities", "MATIERES"),
    ("pas seulement la crypto", "crypto", "CRYPTO"),
    ("je ne connais pas la crypto", "crypto", "CRYPTO"),
    ("je ne veux pas perdre sur le bitcoin", "crypto", "CRYPTO"),
    ("une action pas chère et européenne", "europe", "EUROPE"),
    ("pas de crypto, plutôt des actions américaines", "usa", "USA"),
    ("des actions françaises", "europe", "EUROPE"),
    # Ne pas savoir, ne pas avoir, ne pas oser : le marché reste voulu.
    ("je sais pas trader la crypto, tu peux m'aider ?", "crypto", "CRYPTO"),
    ("j'ai pas de crypto, j'aimerais en acheter", "crypto", "CRYPTO"),
    ("je n'ose pas investir dans la crypto", "crypto", "CRYPTO"),
    ("je ne trade pas la crypto mais j'aimerais apprendre", "crypto", "CRYPTO"),
    ("pourquoi ne pas investir dans l'or", "commodities", "MATIERES"),
    ("ne faut-il pas acheter de l'or ?", "commodities", "MATIERES"),
    ("pas de levier sur l'or", "commodities", "MATIERES"),
    # Après la virgule, c'est le souhait.
    ("pas de forex, crypto seulement", "crypto", "CRYPTO"),
    ("pas de crypto, de l'or", "commodities", "MATIERES"),
    ("tout sauf la crypto, l'or par exemple", "commodities", "MATIERES"),
    ("sans la crypto, des actions américaines", "usa", "USA"),
    # « Or » en tête, quand on parle de son cours.
    ("or ce matin", "commodities", "MATIERES"),
    ("or, comment ça évolue ?", "commodities", "MATIERES"),
    ("or on achète ou on vend ?", "commodities", "MATIERES"),
    ("je connais rien en crypto, je débute", "crypto", "CRYPTO"),
    ("rien sauf l'or", "commodities", "MATIERES"),
    ("l'or, non ?", "commodities", "MATIERES"),
    # Une préférence écarte ce qui était nommé avant elle.
    ("le bitcoin c'est bien, mais je préfère l'or", "commodities", "MATIERES"),
    ("je préfère l'or au bitcoin", "commodities", "MATIERES"),
    ("des actions américaines, je préfère les grosses actions", "usa", "USA"),
    ("les US ok, l'Asie non, je dors", "usa", "USA"),
    ("l'inflation américaine, que faire sur l'or", "commodities", "MATIERES"),
    ("des banques italiennes", "europe", "EUROPE"),
    ("letherum", "crypto", "CRYPTO"),
    ("solana", "crypto", "CRYPTO"),
    # Les noms collés.
    ("je veux trader le S&P500", "usa", "USA"),
    ("nasdaq100", "usa", "USA"),
    ("dax40", "europe", "EUROPE"),
    ("marchés français", "europe", "EUROPE"),
    ("BTCUSD", "crypto", "CRYPTO"),
])
def test_un_marche_voulu_le_reste(phrase, marche, zone):
    assert detect_market_strict(phrase) == marche
    assert parse(phrase)["zones"] == [zone]


# ── Un mot est un mot, pas un morceau ────────────────────────────────────────

@pytest.mark.parametrize("phrase", [
    "Je voudrais que vous m'aidiez",          # « us » dans « vous »
    "une méthode simple",                     # « eth » dans « méthode »
    "voir mes transactions",                  # « action » dans « transactions »
    "trouver un trésor caché",                # « or » dans « trésor »
    "un effort par jour",                     # « or » dans « effort »
    "consolider mes bases",                   # « sol » dans « consolider »
])
def test_un_morceau_de_mot_ne_designe_aucun_marche(phrase):
    assert detect_market_strict(phrase) is None


def test_meilleur_n_est_pas_l_euro():
    # « meilleur » contient « eur » : la phrase ne parle pas d'essai en virtuel.
    assert {"label": "Trader en virtuel", "href": "/trading"} not in suggest_actions("la meilleure façon d'apprendre")


@pytest.mark.parametrize("phrase, marche", [
    ("Je veux regarder le Bitcoin", "crypto"),
    ("BTC", "crypto"),
    ("eur/usd ce matin", "forex"),
    ("les devises", "forex"),
    ("l'or", "commodities"),
    ("le pétrole", "commodities"),
    ("des actions européennes", "europe"),
    ("le CAC 40", "europe"),
    ("Actions US", "usa"),
    ("les valeurs américaines", "usa"),
    ("analyser LVMH", "europe"),
    ("Apple et Nvidia", "usa"),
])
def test_un_marche_nomme_est_reconnu(phrase, marche):
    assert detect_market_strict(phrase) == marche


# ── Rien n'a été nommé : on demande, on ne choisit pas à la place ────────────

def test_sans_marche_nomme_aucun_actif_n_est_pousse(monkeypatch):
    lus = []

    async def note(symbole, **k):
        lus.append(symbole)
    monkeypatch.setattr(daily_intent, "fetch_ohlcv", note)
    assert asyncio.run(pick_assets("Tester sans risquer mon argent")) == []
    assert lus == [], "aucun cours à lire : la phrase ne nomme aucun marché"
    asyncio.run(pick_assets("les devises"))
    assert lus and all(s.endswith("=X") for s in lus)


@pytest.mark.parametrize("phrase, attendus", [
    ("le pétrole", ["CL=F"]),
    ("Or et pétrole", ["GC=F", "CL=F"]),
    ("le cours de l'argent", ["SI=F"]),
    ("les matières premières", ["GC=F", "SI=F", "CL=F"]),
    ("analyser LVMH", ["MC.PA"]),
])
def test_un_actif_nomme_est_l_actif_propose(monkeypatch, phrase, attendus):
    lus = []

    async def note(symbole, **k):
        lus.append(symbole)
    monkeypatch.setattr(daily_intent, "fetch_ohlcv", note)
    asyncio.run(pick_assets(phrase))
    assert lus == attendus


def test_le_cours_d_un_actif_n_est_pas_une_lecon():
    assert "/learn" not in [a["href"] for a in suggest_actions("le cours de l'argent")]
    assert "/learn" in [a["href"] for a in suggest_actions("je cherche un cours sur le stop")]


@pytest.mark.parametrize("avant", ["Tester sans risquer mon argent", "je sais pas", "je suis pas sûr",
                                    "pas de crypto"])
def test_la_question_du_marche_et_chacune_de_ses_reponses(avant):
    q = clarifying_question(avant)
    assert "marché" in q["text"]
    # Le clic s'ajoute à ce qui précède : « je sais pas » puis « Crypto ».
    lus = [detect_market_strict(_mis_bout_a_bout([avant, o])) for o in q["options"]]
    assert None not in lus and len(set(lus)) == len(lus)
    # Une réponse d'un clic part comme un message : cinq caractères au moins.
    assert all(len(o) >= 5 for o in q["options"])


def test_tester_sans_risquer_mon_argent_propose_l_argent_fictif():
    assert suggest_actions("Tester sans risquer mon argent")[0]["href"] == "/trading"
