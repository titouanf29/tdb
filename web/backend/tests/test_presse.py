"""La presse : un titre se lit avec son verbe, et l'écran ne conclut jamais l'inverse.

Le défaut d'origine : sous « Oil price falls after Trump says no immediate
plans for strikes on Iran », le site répondait « plutôt favorable » à une
pétrolière. Les titres ci-dessous sont de vrais titres, ou des pièges écrits
par des relecteurs qui ne connaissaient pas le code. Une première version en
lisait un sur quatre à l'envers : chaque ligne garde la trace d'une erreur.
"""
import asyncio
import sys
import time
import types
from collections import Counter

import pytest

from api.services.intel import context, exposure, sens, store, transmission
from api.services.intel.transmission import REGLES

BAISSE_DU_BARIL = "Oil price falls after Trump says no immediate plans for strikes on Iran"
BLOCUS = "How the U.S. Blockade Has Crushed Iran’s Oil Exports"
TREVE = ("Guerre en Ukraine : trois trêves à Noël, pour le jour de l'An et le Noël orthodoxe... "
         "L'armée russe confirme des cessez-le-feu pendant les fêtes")
FRAPPES_ET_TREVE = "Russian strikes kill at least 14 in Ukraine as Christmas ceasefire approaches"


def lu(cle, *titres):
    return sens.lire(cle, titres).sens


@pytest.fixture
def panneau(monkeypatch):
    """Ce que l'écran d'analyse reçoit quand la presse du jour dit `titres`."""
    async def neuf(_dossier):
        return {"nouveau": True, "nouveaute": 1.0, "absorption": 0.0,
                "age_heures": 0.0, "changements": []}

    monkeypatch.setattr(store, "enregistrer", neuf)

    def lire(symbole, *titres, **marche):
        async def flux():
            return [{"title": t, "summary": "", "source": f"Journal {i}",
                     "url": f"https://exemple.test/{i}"} for i, t in enumerate(titres)]
        monkeypatch.setattr(context, "collect_all", flux)
        monkeypatch.setitem(context._CACHE, "dossiers", [])
        monkeypatch.setitem(context._CACHE, "lu", None)
        monkeypatch.setitem(context._CACHE, "jusqu_a", 0.0)
        return asyncio.run(context.pour_symbole(symbole, **marche))
    yield lire
    context._CACHE.update(lu=None, jusqu_a=0.0, dossiers=[])


# ── Ce que dit un titre ─────────────────────────────────────────────────────


@pytest.mark.parametrize("cle, titre, attendu", [
    # Le prix du baril, quand le titre le donne, est un fait.
    ("choc_petrole", BAISSE_DU_BARIL, -1),
    ("choc_petrole", "Le pétrole grimpe en raison de l'escalade des attaques au Moyen-Orient", 1),
    ("choc_petrole", "Brent Crude Tops $93 on Houthi Strike Claims and Reported Tanker Fires", 1),
    ("choc_petrole", "Oil falls despite new Israeli strikes on Iran", -1),
    ("choc_petrole", "Trump says no immediate plan to strike Iran, and oil drops 3.6% to end 5-day rally", -1),
    ("choc_petrole", "Pétrole : forte baisse après la trêve", -1),
    ("choc_petrole", "Oil settles 3% higher on surprise US crude draw, Middle East tanker attacks", 1),
    ("choc_petrole", "Oil heads for third weekly loss as Iran tests US blockade with crude transfer", -1),
    ("choc_petrole", "Le pétrole signe une deuxième semaine de hausse", 1),
    ("choc_petrole", "US waives sanctions on Russian oil for 30 days", -1),
    ("choc_petrole", "Trump lifts sanctions on Iranian oil, crude rises anyway", 1),
    # Le baril n'est ni celui qui le vend, ni ce qu'on en produit.
    ("choc_petrole", "Refinery attacks force Russia to cut oil output to 23-year low", 1),
    ("choc_petrole", "Stocks fall as oil rises on Iran fears", 1),
    ("choc_petrole", "Oil stocks tumble in London", 0),
    ("choc_petrole", "Goldman: Middle East Oil Exports Hold Up Despite Hormuz Slowdown", 0),
    # L'inflation, et la banque centrale qui passe devant le chiffre.
    ("inflation_surprise", "Fed's Preferred Inflation Measure Slows in November", -1),
    ("inflation_surprise", "US PCE Inflation Reaches 3.8% in November, Above Fed Target", 1),
    ("inflation_surprise", "Inflation : Wall Street chute", 0),
    ("inflation_surprise", "Fed cuts rates despite sticky inflation", -1),
    ("inflation_surprise", "Eurozone inflation falls to 3.7 pct in November: Eurostat", -1),
    # Les taux.
    ("taux_hausse", "La BCE relève ses taux d'un quart de point", 1),
    ("taux_hausse", "Fed cuts rates by 25 basis points", -1),
    ("taux_hausse", "Fed holds rates steady at December meeting", 0),
    ("taux_hausse", "Fed weighs both a hike and a cut", 0),
    ("taux_hausse", "Taux de chômage en hausse aux États-Unis", 0),
    ("taux_hausse", "Fed raises interest rates by quarter point despite Trump's calls for cuts", 1),
    ("taux_hausse", "What the Fed's first rate hike in three years means for consumers", 1),
    # Les droits de douane et les sanctions : imposés, ou levés.
    ("douane", "Trump raises tariffs on Chinese goods", 1),
    ("douane", "US and China cut tariffs on $30B in goods after Trump-Xi meeting", -1),
    ("douane", "White House says the US is lifting tariffs on some Canadian goods", -1),
    ("douane", "New Year tariff hikes: Electricity up 3.80%, water 2.35% from January 1", 0),
    ("sanctions", "UE : un nouveau paquet de sanctions contre la Russie adopté", 1),
    ("sanctions", "Trump lifts sanctions on Russia's oil exports", -1),
    ("sanctions", "Kenya toughens anti-doping sanctions", 0),
    # Un conflit qui s'aggrave, ou qui s'apaise.
    ("conflit_general", "Deadly Russian strike on Kyiv damages residential buildings and a school", 1),
    ("conflit_general", TREVE, -1),
    ("conflit_general", "Ukraine ceasefire predictably ends in bloodbath", 1),
    ("conflit_general", "Peace talks stall in Geneva", 0),
    # La croissance et l'emploi.
    ("croissance", "German economy contracts as GDP falls 0.3%", -1),
    ("croissance", "China raises growth forecast for 2027", 1),
    ("croissance", "IMF cuts US growth forecast", -1),
    ("emploi", "US unemployment rate falls to 4.1%", 1),
    ("emploi", "US employers shed 90,000 jobs in November", -1),
])
def test_le_titre_se_lit_avec_son_verbe(cle, titre, attendu):
    assert lu(cle, titre) == attendu


@pytest.mark.parametrize("cle, titre", [
    ("choc_petrole", "Is the oil rally over?"),
    ("choc_petrole", "Oil could rise if Iran closes Hormuz"),
    ("choc_petrole", "Le pétrole pourrait baisser, selon la banque"),
    ("choc_petrole", "Oil does not fall after OPEC meeting"),
    ("conflit_general", "Moscow calls for swift end to Sudan war"),
    ("conflit_general", "Alex Karp, l'IA au service de la guerre des civilisations"),
    ("conflit_general", "La guerre des prix secoue les vendeurs de chaussures"),
    ("conflit_general", "Boeing strike on third week as union rejects offer"),
    ("conflit_general", "Une voie d'escalade ouverte dans les Alpes"),
    ("conflit_general", FRAPPES_ET_TREVE),
    # Nier, refuser, craindre, promettre : ce n'est pas annoncer.
    ("conflit_general", "Israel denies strike on Iran"),
    ("conflit_general", "Ukraine war: ceasefire hopes dashed"),
    ("conflit_general", "Guerre en Ukraine : Poutine refuse la paix"),
    ("conflit_general", "Iran signals readiness for dialogue with Saudi Arabia amid escalating attacks"),
    ("conflit_general", "The New Affordability Agenda, Step One: End The Iran War"),
    ("choc_petrole", "Le pétrole ne flambera pas, assure Trump après la frappe sur l'Iran"),
    ("choc_petrole", "Iran attack fails to dent oil supply"),
    ("choc_petrole", "Oil tanker seized by Iran released"),
    ("choc_petrole", "L'Iran renonce à bloquer les exportations de pétrole"),
    ("choc_petrole", "US denies lifting sanctions on Iranian oil"),
    ("douane", "Trump refuse de baisser les droits de douane sur la Chine"),
    ("douane", "Trump says he will not lift tariffs on China"),
    ("sanctions", "Kenya toughens anti-doping sanctions"),
    ("sanctions", "Guatemala's Miguel Martínez Drops US Sanctions Appeal"),
    ("taux_hausse", "Fed pushes back rate cut to 2027"),
    ("taux_hausse", "Fed rate hike fears fade"),
    ("taux_hausse", "Fed cuts rates less than expected"),
    ("taux_hausse", "Trump emailed Fed officials for lower rates"),
    ("taux_hausse", "Another Fed rate hike is reasonable, but timing stays murky"),
    ("inflation_surprise", "U.S. inflation rises less than expected in August"),
    ("inflation_surprise", "Lower inflation, US rate cuts may trigger recovery in gold, silver prices"),
    ("inflation_surprise", "Fed keeps interest rates steady despite rising inflation"),
    ("emploi", "Washington job losses hit 15,400 as unemployment dips to 4.8%"),
    # Une vieille histoire, ou deux temps dans la même phrase.
    ("taux_hausse", "Fed's 1994 rate hike shocked bond markets"),
    ("choc_petrole", "Twenty years ago, war in Iraq and the Gulf sent oil soaring"),
    ("douane", "Trump lève puis rétablit les droits de douane sur la Chine"),
    # La banque centrale d'un autre, ou deux banques qui font l'inverse.
    ("taux_hausse", "BoJ raises interest rates as Fed cuts"),
    ("inflation_surprise", "US yields, rising inflation may push RBI towards rate hike"),
])
def test_un_titre_qui_n_affirme_rien_ne_tranche_pas(cle, titre):
    assert lu(cle, titre) == 0


@pytest.mark.parametrize("titre", [
    # Chaque mot était lu à l'intérieur d'un autre : « easing » dans
    # « increasing », « rate rise » dans « corporate rise ».
    "Banks increasingly worried about lending",
    "Corporate rise in profits lifts shares",
])
def test_un_mot_ne_se_lit_pas_dans_un_autre(titre):
    assert lu("taux_hausse", titre) == 0


def test_des_titres_qui_se_contredisent_ne_font_pas_une_moyenne():
    assert lu("choc_petrole", "Oil rises on supply fears", "Oil falls as Iran talks resume") == 0
    # Un titre qui dit les deux ne laisse pas son voisin décider seul.
    assert lu("conflit_general", FRAPPES_ET_TREVE, TREVE) == 0
    # Un titre qui ne dit rien, lui, ne contredit personne.
    assert lu("conflit_general", TREVE, "Kyiv sous la neige") == -1


# ── Ce que le moteur en fait ────────────────────────────────────────────────


@pytest.mark.parametrize("regle", REGLES, ids=lambda r: r.cle)
def test_chaque_regle_se_lit_dans_les_trois_sens(regle, monkeypatch):
    """Le sens retourne les expositions. La solidité, elle, ne bouge pas."""
    entites = set(regle.requiert) | set(regle.parmi[:1]) | set(regle.sauf)
    vus = {}
    for s in (1, 0, -1):
        monkeypatch.setattr(transmission.lecture, "lire",
                            lambda cle, titres, s=s: sens.Lecture(evenement=s))
        r = transmission.analyser(entites, ["peu importe"])
        vus[s] = next((c for c in r["chaines"] if c["cle"] == regle.cle), None)
        if vus[s] is None:
            assert s == 0 and regle.exige_un_sens and not regle.sauf
            continue
        for cible, signe in regle.expose:
            assert r["exposes"][cible]["sens"] == signe * s or len(r["exposes"][cible]["via"]) > 1
        for variable, signe in regle.macro:
            assert r["macro"][variable]["sens"] == signe * s
        assert all(vus[s]["etapes"]) and "—" not in "".join([*vus[s]["etapes"], vus[s]["note"]])
    assert len({c["solidite"] for c in vus.values() if c}) == 1


def test_les_regles_a_l_envers_ont_leur_propre_texte():
    """« La menace recule » ne se dit pas avec les mots de la menace."""
    for cle in ("detroit_energie", "choc_petrole", "conflit_general", "sanctions"):
        r = next(r for r in REGLES if r.cle == cle)
        assert not {m.dire(1) for m in r.chaine} & {m.dire(-1) for m in r.chaine}, cle


@pytest.mark.parametrize("regle", REGLES, ids=lambda r: r.cle)
def test_chaque_effet_a_sa_phrase(regle):
    for cible, _ in regle.expose:
        for s in (1, -1):
            clair = exposure.expliquer(cible, s, regle.cle)
            assert clair["pourquoi"] and clair["effet"] and clair["a_surveiller"]
            assert "—" not in "".join(clair.values())
        assert exposure.expliquer(cible, 0, regle.cle)["effet"] == ""


def test_deux_regles_qui_ne_savent_pas_ne_se_contredisent_pas(monkeypatch):
    def lire(**par_regle):
        return lambda cle, titres: sens.Lecture(evenement=par_regle.get(cle, 0))
    entites = {"PETROLE", "MOYEN_ORIENT"}
    monkeypatch.setattr(transmission.lecture, "lire", lire())
    e = transmission.analyser(entites)["exposes"]["PETROLE"]
    assert (e["sens"], e["via"], e["conteste"]) == (0, ["choc_petrole", "detroit_energie"], False)
    muette = e["poids"]
    monkeypatch.setattr(transmission.lecture, "lire", lire(choc_petrole=1, detroit_energie=-1))
    assert transmission.analyser(entites)["exposes"]["PETROLE"]["conteste"] is True
    # Une seule règle tranche : c'est sa chaîne et sa solidité qu'on montre,
    # même si une autre, muette, est plus solide.
    monkeypatch.setattr(transmission.lecture, "lire", lire(detroit_energie=-1))
    e = transmission.analyser(entites)["exposes"]["PETROLE"]
    assert (e["sens"], e["via"][0], e["conteste"]) == (-1, "detroit_energie", False)
    assert e["poids"] < muette


@pytest.mark.parametrize("titres, sens_attendu, conteste", [
    (["Russian strike on Kyiv kills four"], 1, False),
    # Le mécanisme voudrait que l'or monte. Le titre dit qu'il baisse.
    (["Gold falls after Russian strike on Kyiv kills four"], 0, True),
    (["Gold steady after Russian strike on Kyiv kills four"], 0, False),
    (["Gold climbs after Russian strike on Kyiv kills four"], 1, False),
])
def test_un_cours_ecrit_passe_devant_le_mecanisme(titres, sens_attendu, conteste):
    e = transmission.analyser({"CONFLIT", "RUSSIE", "OR"}, titres)["exposes"]["OR"]
    assert (e["sens"], e["conteste"]) == (sens_attendu, conteste)


def test_le_baril_ecrit_departage_les_regles():
    """Une guerre qui dure ferait monter l'énergie. Mais le baril baisse, et
    c'est écrit : la pétrolière suit le baril, le transporteur a les deux."""
    r = transmission.analyser({"CONFLIT", "RUSSIE", "PETROLE"},
                              "Oil prices fall despite Russian strike on Kyiv")["exposes"]
    assert (r["ENERGIE"]["sens"], r["ENERGIE"]["via"][0]) == (-1, "choc_petrole")
    assert (r["TRANSPORT"]["sens"], r["TRANSPORT"]["conteste"]) == (0, True)


def test_un_mot_de_guerre_seul_ne_fait_pas_un_fait_de_marche():
    assert transmission.analyser({"CONFLIT"}, "Un film sur la guerre")["indetermine"]
    assert transmission.analyser({"DOUANE"}, "Tariffs, gold and harmony")["indetermine"]
    # Le baril, lui, reste concerné par ce qui touche sa région.
    r = transmission.analyser({"PETROLE", "MOYEN_ORIENT"}, "Oil in the Middle East, explained")
    assert not r["indetermine"] and r["exposes"]["PETROLE"]["sens"] == 0


# Quatre articles qui se contredisent, un qui dément, un qui reste vague.
@pytest.mark.parametrize("cle, titres, evenement, conflit", [
    # Un voisin vague ne fait pas taire un titre clair.
    ("choc_petrole", ["Oil settles higher as Hormuz attacks continue",
                      "Oil prices remain in focus as Iran talks stall"], 1, False),
    ("inflation_surprise", ["US inflation rises to 3.7% in September",
                            "What to expect from US inflation data"], 1, False),
    # Un démenti, si : « il ne lèvera pas » est peut-être le plus récent.
    ("douane", ["Trump lifts tariffs on China", "Trump will not lift tariffs on China"], 0, False),
    ("douane", ["Trump lifts tariffs on China", "Trump raises tariffs on China"], 0, True),
])
def test_plusieurs_titres_sur_le_meme_fait(cle, titres, evenement, conflit):
    dit = sens.lire(cle, titres)
    assert (dit.evenement or dit.prix, dit.conflit) == (evenement, conflit)


# ── Ce que la personne lit ──────────────────────────────────────────────────


@pytest.mark.parametrize("symbole, mot, sens_attendu", [
    ("CL=F", "plutôt défavorable", -1), ("BZ=F", "plutôt défavorable", -1),
    ("TTE.PA", "plutôt défavorable", -1), ("XOM", "plutôt défavorable", -1),
    ("AF.PA", "plutôt favorable", 1),
])
def test_le_petrole_baisse(panneau, symbole, mot, sens_attendu):
    """Le défaut d'origine, tel qu'il se voyait."""
    r = panneau(symbole, BAISSE_DU_BARIL)
    assert r["couvert"] and r["resume"].endswith(f"Il lui est {mot}.")
    assert [e["sens"] for e in r["evenements"]] == [sens_attendu]
    assert "plus cher" not in r["evenements"][0]["effet"]


def test_le_titre_cite_est_celui_qui_donne_le_sens(panneau):
    """Trois vrais articles du 23 décembre, que le moteur réunit."""
    e = panneau("TTE.PA", BLOCUS, "US oil: Trump meets Iran envoys", BAISSE_DU_BARIL)["evenements"][0]
    assert (e["sens"], e["titre"]) == (-1, BAISSE_DU_BARIL)
    assert e["mecanisme"][0] == "le titre dit que le baril baisse"


def test_un_titre_cite_dit_son_journal_et_mene_a_l_article(monkeypatch):
    """Un titre appartient à qui l'a écrit : l'écran le nomme, et une adresse douteuse disparaît sans emporter le nom."""
    recus = []

    async def neuf(dossier):
        recus.append(dossier)
        return {"nouveau": True, "nouveaute": 1.0, "absorption": 0.0, "age_heures": 0.0, "changements": []}

    def lire(source, lien):
        async def flux():
            return [{"title": BAISSE_DU_BARIL, "summary": "", "source": source, "language": "en", "link": lien}]
        monkeypatch.setattr(store, "enregistrer", neuf)
        monkeypatch.setattr(context, "collect_all", flux)
        monkeypatch.setitem(context._CACHE, "dossiers", [])
        monkeypatch.setitem(context._CACHE, "lu", None)
        monkeypatch.setitem(context._CACHE, "jusqu_a", 0.0)
        return asyncio.run(context.pour_symbole("XOM"))["evenements"][0]

    e = lire("CNBC Markets", "https://www.cnbc.com/2026/12/28/oil.html")
    assert e["titre"] == BAISSE_DU_BARIL
    assert e["article"] == {"journal": "CNBC", "lien": "https://www.cnbc.com/2026/12/28/oil.html", "langue": "en"}
    assert recus[-1]["details"]["article"] == e["article"]  # la page de la semaine le relit d'ici
    assert lire("Journal sans surnom", "https://exemple.test/a")["article"]["journal"] == "Journal sans surnom"
    for mauvais in ("javascript:alert(1)", "http://www.cnbc.com/a", "https://a@b.test/", ""):
        assert lire("BBC World", mauvais)["article"] == {"journal": "BBC", "lien": None, "langue": "en"}
    context._CACHE.update(lu=None, jusqu_a=0.0, dossiers=[])


# ── Une lecture pour tous, et rien ne se perd ───────────────────────────────


@pytest.fixture
def kiosque(monkeypatch):
    """Des journaux de papier : ce qu'ils disent, combien de fois on les a lus, et l'heure qu'il est."""
    class K:
        titres, lectures, heure, lent = [], 0, 1000.0, 0.0

        def passer(self, secondes):
            self.heure += secondes

    k = K()

    async def neuf(_dossier):
        return {"nouveau": True, "nouveaute": 1.0, "absorption": 0.0, "age_heures": 0.0, "changements": []}

    async def flux():
        k.lectures += 1
        await asyncio.sleep(k.lent)
        if isinstance(k.titres, Exception):
            raise k.titres
        return [{"title": t, "summary": "", "source": s, "link": ""} for s, t in k.titres]

    avant, vue = dict(context._CACHE), dict(context._VEILLE)
    monkeypatch.setattr(store, "enregistrer", neuf)
    monkeypatch.setattr(context, "collect_all", flux)
    monkeypatch.setattr(context, "time", types.SimpleNamespace(monotonic=lambda: k.heure))  # la montre du lecteur, et elle seule
    context._CACHE.update(lu=None, jusqu_a=0.0, dossiers=[])
    yield k
    context._CACHE.update(avant)
    context._VEILLE.update(vue)


CALME = [("BBC Business", "How to choose a winter coat"), ("BBC World", "A quiet day at the zoo"),
         ("NYT Business", "The best cookies of the year")]


def test_un_jour_calme_se_garde_comme_un_autre(kiosque):
    """Aucun dossier n'est pas « rien lu » : les journaux ne sont pas relus à chaque fiche ouverte."""
    kiosque.titres = CALME
    for symbole in ("XOM", "AAPL", "GC=F", "BTC-USD"):
        r = asyncio.run(context.pour_symbole(symbole))
        assert not r["couvert"] and r["veille"]["articles"] == 3
    assert kiosque.lectures == 1
    assert r["veille"]["redactions"] == 2  # BBC Business et BBC World : une seule maison
    kiosque.passer(context.DUREE - 1)
    asyncio.run(context.pour_symbole("XOM"))
    assert kiosque.lectures == 1


@pytest.mark.parametrize("panne", [[], RuntimeError("réseau")])
def test_une_panne_n_efface_pas_la_derniere_lecture(kiosque, panne):
    kiosque.titres = [("MarketWatch", BAISSE_DU_BARIL)]
    lu_a = asyncio.run(context.pour_symbole("XOM"))["veille"]["lu_a"]
    kiosque.titres = panne
    kiosque.passer(context.VIEUX + 1)
    r = asyncio.run(context.pour_symbole("XOM"))
    assert kiosque.lectures == 2 and r["couvert"] and r["veille"]["lu_a"] == lu_a  # l'heure dite reste la vraie
    asyncio.run(context.pour_symbole("XOM"))
    assert kiosque.lectures == 2  # on ne frappe pas à la porte à chaque visite
    kiosque.passer(context.APRES_PANNE)
    asyncio.run(context.pour_symbole("XOM"))
    assert kiosque.lectures == 3


def test_rien_n_a_encore_pu_etre_lu(kiosque):
    kiosque.titres = []
    context._VEILLE.update(articles=0, lu_a=None)
    r = asyncio.run(context.pour_symbole("XOM"))
    assert not r["couvert"] and r["veille"]["articles"] == 0  # l'écran dit « Aucun article n'a pu être lu »


def test_dix_visiteurs_une_seule_lecture(kiosque):
    kiosque.titres, kiosque.lent = [("MarketWatch", BAISSE_DU_BARIL)], .02

    async def ensemble():
        return await asyncio.gather(*[context.pour_symbole("XOM") for _ in range(10)])
    assert all(r["couvert"] for r in asyncio.run(ensemble())) and kiosque.lectures == 1


def test_une_lecture_un_peu_vieille_se_sert_pendant_la_neuve(kiosque):
    """Personne n'attend les journaux : l'ancienne lecture part tout de suite, la neuve arrive derrière."""
    kiosque.titres = [("MarketWatch", BAISSE_DU_BARIL)]

    async def deux():
        assert (await context.pour_symbole("XOM"))["couvert"]
        kiosque.titres, kiosque.lent = CALME, .02
        kiosque.passer(context.DUREE + 1)
        pendant = await context.pour_symbole("XOM")
        assert pendant["couvert"] and not context._lecture.done()  # servie avant la fin de la neuve
        await context._lecture
        return await context.pour_symbole("XOM")
    assert not asyncio.run(deux())["couvert"] and kiosque.lectures == 2


def test_un_visiteur_qui_part_ne_coupe_pas_la_lecture(kiosque):
    kiosque.titres, kiosque.lent = [("MarketWatch", BAISSE_DU_BARIL)], .02

    async def partir():
        t = asyncio.create_task(context.pour_symbole("XOM"))
        await asyncio.sleep(0)
        t.cancel()
        return await context.pour_symbole("XOM")
    assert asyncio.run(partir())["couvert"] and kiosque.lectures == 1


def test_la_traduction_ne_retient_personne(monkeypatch):
    """Un traducteur lent : la page part avec les titres d'origine, et le reste du serveur continue de répondre."""
    from api.routes import semaine

    appels = []

    class Lent:
        def __init__(self, **_):
            pass

        def translate(self, t):
            appels.append(t)
            time.sleep(.05)
            return "Le baril recule"

    monkeypatch.setitem(sys.modules, "deep_translator", types.SimpleNamespace(GoogleTranslator=Lent))
    monkeypatch.setattr(semaine, "_TRADUCTIONS", {})
    monkeypatch.setattr(semaine, "ATTENTE_TRADUCTION", .03)

    async def page():
        battements = 0

        async def coeur():
            nonlocal battements
            while True:
                await asyncio.sleep(.002)
                battements += 1
        c = asyncio.create_task(coeur())
        premiere = await semaine._en_francais(["Oil slips", "Le pétrole recule sur la semaine"])
        vus = battements
        await asyncio.sleep(.08)
        c.cancel()
        return premiere, vus, await semaine._en_francais(["Oil slips"])

    premiere, vus, ensuite = asyncio.run(page())
    assert premiere == ["Oil slips", "Le pétrole recule sur la semaine"] and vus >= 3
    assert ensuite == ["Le baril recule"] and appels == ["Oil slips"]


def test_un_traducteur_en_panne_n_est_pas_retenu(monkeypatch):
    from api.routes import semaine

    class Casse:
        def __init__(self, **_):
            pass

        def translate(self, t):
            raise RuntimeError("trop de demandes")

    monkeypatch.setitem(sys.modules, "deep_translator", types.SimpleNamespace(GoogleTranslator=Casse))
    monkeypatch.setattr(semaine, "_TRADUCTIONS", {})
    assert asyncio.run(semaine._en_francais(["Oil slips"])) == ["Oil slips"]
    assert semaine._TRADUCTIONS == {} and not semaine._traduction.locked()


def test_chaque_flux_a_un_nom_de_journal():
    """Le nom d'un flux (« NYT Business ») n'est pas celui d'un journal."""
    from api.services.intel import sources
    from api.services.news_fetcher import RSS_FEEDS
    for f in RSS_FEEDS:
        nom = sources.JOURNAL.get(f["name"], f["name"])
        assert not nom.endswith((" Business", " Markets", " World")), nom
    assert set(sources.JOURNAL) <= {f["name"] for f in RSS_FEEDS}


def test_l_or_et_une_treve(panneau):
    e = panneau("GC=F", TREVE)["evenements"][0]
    assert e["sens"] == -1 and "le risque retombe" in e["effet"]
    assert "attend souvent de voir si elle tient" in e["reserve"]
    # Des frappes à la veille d'une trêve : on ne dit rien plutôt qu'un sens.
    assert not panneau("GC=F", FRAPPES_ET_TREVE)["couvert"]


def test_un_titre_sans_sens_le_dit(panneau):
    r = panneau("JPM", "Fed holds rates steady at December meeting")
    assert r["resume"].endswith("Il ne penche d'aucun côté.")
    e = r["evenements"][0]
    assert (e["sens"], e["effet"], e["conteste"]) == (0, "", False)
    assert "pas dans quel sens" in e["reserve"]


def test_un_effet_conteste_dit_pourquoi(panneau):
    r = panneau("JPM", "Fed raises interest rates by a quarter point",
                "Fed cuts interest rates by a quarter point")
    assert r["resume"].endswith("Il a un effet contesté.")
    e = r["evenements"][0]
    assert (e["sens"], e["conteste"]) == (0, True) and "dans les deux sens" in e["effet"]
    # Le titre donne le cours de l'action elle-même.
    e = panneau("NVDA", "Trump raises tariffs on China, Nvidia shares jump")["evenements"][0]
    assert (e["sens"], e["conteste"]) == (0, True) and "annonce une hausse" in e["effet"]
    assert panneau("AAPL", "Trump raises tariffs on China, Nvidia shares jump")["evenements"][0]["sens"] == -1
    # Une règle qui se tait sur un titre vague parle quand deux titres clairs
    # disent l'inverse l'un de l'autre.
    e = panneau("GC=F", "Israel launches strike on Iran", "Israel calls off strike on Iran")["evenements"][0]
    assert (e["sens"], e["conteste"]) == (0, True)


@pytest.mark.parametrize("symbole, titre, attendu", [
    # Les « stocks » de brut sont des réserves, pas des actions.
    ("XOM", "Oil rises as US oil stocks fall more than expected, Iran talks stall", 1),
    ("CL=F", "Oil climbs 3% as US crude oil stocks drop and Iran threatens Hormuz", 1),
    ("XOM", "Oil falls as US oil stocks rise, Iran truce holds", -1),
    # Le baril monte, les pétrolières baissent : chacun son cours.
    ("CL=F", "Energy stocks fall as oil prices rise on Iran tensions", 1),
    ("XOM", "Energy stocks fall as oil prices rise on Iran tensions", 0),
    # Augmenter ses prix, ses tarifs ou son dividende n'est pas monter en Bourse.
    ("AAPL", "Trump raises tariffs on Chinese goods, Apple increases iPhone prices", -1),
    ("AF.PA", "Airlines increase fares as oil prices surge on Iran war", -1),
    ("XOM", "Exxon increases dividend as oil falls after Iran truce", -1),
    ("JPM", "JPMorgan lowers prime rate after Fed raises interest rates", 1),
    ("NVDA", "Nvidia climbs 4% as Trump raises tariffs on China", 0),
    # Le gaz européen, celui des Pays-Bas : le cours est dans le titre.
    ("NG=F", "European gas prices fall despite Russian strike on Kyiv", 0),
    ("NG=F", "Dutch gas prices jump after Russian strike on Kyiv", 1),
])
def test_un_verbe_se_rapporte_a_son_sujet(panneau, symbole, titre, attendu):
    assert panneau(symbole, titre)["evenements"][0]["sens"] == attendu


def test_un_raffineur_n_est_pas_un_producteur(panneau):
    """Il achète le brut : un baril plus cher n'élargit pas sa marge."""
    for symbole in ("VLO", "PSX", "MPC"):
        r = panneau(symbole, BAISSE_DU_BARIL)
        assert not r["couvert"] and r["surveille"] == []
    assert "ses clients" in panneau("SLB", BAISSE_DU_BARIL)["evenements"][0]["effet"]


@pytest.mark.parametrize("titre, touches, epargnes", [
    ("La BCE relève ses taux directeurs d'un quart de point", ["BNP.PA", "DBK.DE"],
     ["JPM", "AAPL", "BARC.L", "UBSG.SW"]),
    ("Bank of England raises interest rates to 4%", ["BARC.L"], ["JPM", "BNP.PA", "NVDA"]),
    ("Bank of Japan raises interest rates again", [], ["JPM", "BNP.PA", "BARC.L"]),
    # Les taux américains font bouger la technologie partout, mais pas la marge
    # d'une banque de Paris, ni le crédit d'un immeuble allemand.
    ("Fed raises interest rates by a quarter point", ["JPM", "AAPL", "ASML.AS"], ["BNP.PA", "BARC.L", "VNA.DE"]),
    ("US inflation rises to 3.7% in September", ["JPM", "AAPL"], ["BNP.PA", "URW.PA"]),
    ("Fed and ECB both raise interest rates", ["JPM", "BNP.PA"], ["BARC.L"]),
    ("China GDP growth beats forecasts", ["FDX"], ["JPM", "BNP.PA"]),
    # La décision est ailleurs, l'Amérique n'est que le décor.
    ("ECB cuts interest rates as US tariffs loom", ["BNP.PA"], ["JPM", "BARC.L"]),
    ("Bank of Japan raises interest rates, US stocks slide", [], ["JPM", "NVDA", "BNP.PA"]),
    ("US inflation rises to 3.7% as ECB watches", ["JPM", "NVDA"], ["BNP.PA"]),
    ("UK inflation falls to 3.2%, boosting hopes of interest rate cut", ["BARC.L"], ["JPM", "NVDA", "BNP.PA"]),
    ("L'inflation française recule à 0,9 %, la baisse des taux se rapproche", ["BNP.PA"], ["JPM", "BARC.L"]),
    ("Angola cuts main interest rate to 10-year-low as inflation slows", [], ["JPM", "AAPL"]),
])
def test_une_decision_reste_dans_sa_zone(panneau, titre, touches, epargnes):
    assert [s for s in touches + epargnes if panneau(s, titre)["couvert"]] == touches


def test_la_semaine_relit_tous_les_titres():
    """Le titre gardé ne dit pas toujours le sens : ses voisins, si."""
    from api.routes.semaine import _touches
    d = {"titre": "Kyiv sous la neige", "entites": ["CONFLIT", "UKRAINE"],
         "details": {"titres": ["Kyiv sous la neige", "Russian strike on Kyiv kills four"]}}
    assert _touches(d, ["GC=F", "AAPL"]) == ["GC=F"]
    assert _touches({**d, "details": {}}, ["GC=F", "AAPL"]) == []


def test_la_raison_donnee_est_la_bonne(panneau):
    """Une banque ne souffre pas des sanctions par sa marge d'intérêt, ni un
    transporteur des droits de douane par son carburant."""
    assert "crédits" in panneau("BNP.PA", "Trump lifts sanctions on Russia's oil exports")["evenements"][0]["effet"]
    e = panneau("FDX", "Trump raises tariffs on Chinese goods")["evenements"][0]
    assert "volumes" in e["effet"] and "volumes" in e["a_surveiller"] and "carburant" not in e["pourquoi"]
    e = panneau("AAPL", "Trump raises tariffs on Chinese goods")["evenements"][0]
    assert "frontières" in e["pourquoi"] and "quels produits" in e["a_surveiller"]
    assert "bénéfices" in panneau("AAPL", "Fed raises interest rates by a quarter point")["evenements"][0]["pourquoi"]
    assert "baril" in panneau("CL=F", BAISSE_DU_BARIL)["evenements"][0]["effet"]


def test_ce_qui_a_change_se_dit_en_francais():
    """« certitude en hausse : UNCERTAIN → PROBABLE » arrivait à l'écran."""
    def dossier(niveau, voix):
        return {"titre": "Fed raises interest rates", "entites": ["FED", "TAUX", "ESSAI"],
                "niveau": niveau, "confiance": 0.5, "voix": voix, "articles": voix}

    async def suivre():
        dit = [await store.enregistrer(dossier(n, v)) for n, v in
               (("UNCERTAIN", 1), ("PROBABLE", 4), ("PROBABLE", 5), ("POSSIBLE", 5))]
        await store.execute_write("DELETE FROM intel_events WHERE entites LIKE ?", ('%"ESSAI"%',))
        return [d["changements"] for d in dit]

    assert asyncio.run(suivre()) == [
        ["première apparition"],
        ["certitude en hausse : incertain, maintenant probable", "3 rédactions de plus en parlent"],
        ["une rédaction de plus en parle"],
        ["certitude en baisse : probable, maintenant possible"],
    ]


def test_le_marche_se_compare_au_sens_lu(panneau):
    m = panneau("CL=F", BAISSE_DU_BARIL, variation_pct=-3.6)["evenements"][0]["marche"]
    assert "dans le sens du mécanisme" in m["phrase"]


def test_aucun_doublon_dans_les_cles_des_regles():
    assert set(Counter(r.cle for r in REGLES).values()) == {1}
    assert {r.cle for r in REGLES} == set(sens._THEMES)
