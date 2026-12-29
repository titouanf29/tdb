"""Les images et les textes que l'administration prépare pour les vidéos : le logo, de vrais prix, rien d'inventé.

Aucune image n'est comparée point par point : on vérifie ce qui a déjà manqué (une taille, une courbe inventée quand
les prix ne répondent pas, un RSI à 50 faute de passé, une adresse qui n'existe pas, le nom mal écrit).
"""
import asyncio
import base64
import io
import re
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from PIL import Image

from api.routes import content_factory as atelier
from api.routes import content_factory_visuals as visuels
from api.services import chart_generator as bilans
from api.services import dossier_actif, market_data, planche, planche_sujets, script_generator, textes_video

API = Path(planche.__file__).parents[1]
PAGES = Path(planche.__file__).parents[3] / "frontend" / "src" / "app"


def _cours(n: int, pas: str, fin="2026-12-29", depart: float = 100.0) -> pd.DataFrame:
    """Une marche au hasard, toujours la même : assez de bougies pour les moyennes longues."""
    alea = np.random.default_rng(7)
    c = depart * np.exp(np.cumsum(alea.normal(0, .012, n)))
    o = np.r_[c[0], c[:-1]]
    h, l = np.maximum(o, c) * (1 + alea.random(n) * .008), np.minimum(o, c) * (1 - alea.random(n) * .008)
    return pd.DataFrame({"Open": o, "High": h, "Low": l, "Close": c, "Volume": alea.integers(1e5, 9e5, n)},
                        index=pd.date_range(end=fin, periods=n, freq=pas, tz="America/New_York"))


def _donnees(bougie: str) -> dict:
    """La forme que rend `donnees_graphique`."""
    d = _cours(520, {"1d": "D", "1h": "h", "15m": "15min", "5m": "5min"}[bougie])
    return {"data": [{"timestamp": int(t.timestamp() * 1000), "open": r.Open, "high": r.High, "low": r.Low, "close": r.Close, "volume": int(r.Volume)}
                     for t, r in d.iterrows()]}


def _image(b64: str) -> Image.Image:
    return Image.open(io.BytesIO(base64.b64decode(b64)))


# ── Les sujets de vidéo ──────────────────────────────────────────────────────

@pytest.mark.parametrize("sujet", sorted(planche_sujets.SUJETS) + ["Un sujet que personne n'a prévu"])
def test_chaque_sujet_a_son_image(sujet):
    _, _, _, bougie, _ = planche_sujets.sujet(sujet)
    p = planche_sujets.dessiner(sujet, _donnees(bougie), "Bitcoin", "portrait")
    assert _image(p.png()).size == (1080, 1920)


@pytest.mark.parametrize("format, taille", [("landscape", (1920, 1080)), ("square", (1080, 1080)), ("inconnu", (1080, 1920))])
def test_les_autres_formats(format, taille):
    assert _image(planche_sujets.dessiner("RSI", _donnees("1d"), "Bitcoin", format).png()).size == taille


def test_l_image_animee_bouge_et_finit_pleine():
    p = planche_sujets.dessiner("RSI", _donnees("1d"), "Bitcoin", "portrait")
    g = _image(p.gif(images=6))
    assert g.size == (540, 960) and g.n_frames == 6
    g.seek(0)
    debut = np.asarray(g.convert("RGB")).astype(int)
    g.seek(5)
    fin = np.asarray(g.convert("RGB")).astype(int)
    assert np.abs(fin - debut).max() > 60
    # l'aiguille du logo reste corail : avec trop peu de couleurs, elle prenait le rouge des bougies
    fixe = np.asarray(p.image().resize((540, 960), Image.LANCZOS)).astype(int)
    x0, y0, x1, y1 = (v // 2 for v in p.place_logo)
    assert np.abs(fin - fixe)[y0:y1, x0:x1].max() < 40


def test_sans_prix_pas_de_courbe_inventee(monkeypatch):
    async def muet(*_):
        raise RuntimeError("la source ne répond pas")
    monkeypatch.setattr(visuels, "donnees_graphique", muet)
    assert asyncio.run(visuels.generate_chart_b64("RSI")) == (None, "unavailable")
    assert asyncio.run(visuels.generate_animated_gif_b64("RSI")) == (None, "unavailable")


# ── Les bilans ───────────────────────────────────────────────────────────────

class _Titre:
    """La source de prix, sans réseau."""
    def __init__(self, symbole):
        self.symbole = symbole

    def history(self, period=None, interval=None, **_):
        if self.symbole == "BNP.PA":
            return pd.DataFrame()
        graine = sum(map(ord, self.symbole)) % 90 + 10
        return _cours(400, "h", depart=graine) if interval == "1h" else _cours(260, "B", depart=graine)


@pytest.fixture
def releve(monkeypatch):
    monkeypatch.setattr(market_data.yf, "Ticker", _Titre)
    return lambda duree: asyncio.run(market_data.get_market_snapshot(duree))


@pytest.mark.parametrize("duree, bougies", [("week", 5), ("month", 20)])
def test_la_variation_compte_la_duree_dite(releve, duree, bougies):
    a = next(a for a in releve(duree)["usa"]["assets"] if a["ticker"] == "AAPL")
    c = _Titre("AAPL").history(interval="1d")["Close"]
    avant = c[c.index <= c.index[-1] - market_data.RECUL[duree]].iloc[-1]
    assert a["change_pct"] == pytest.approx((c.iloc[-1] / avant - 1) * 100, abs=.01)
    assert a["rsi"] != 50 and 0 < a["rsi"] < 100                      # une semaine de bougies donnait toujours 50
    assert len(a["ohlcv"]) - a["depuis"] == pytest.approx(bougies, abs=3)


def test_ce_qui_manque_ne_se_remplace_pas(releve):
    r = releve("week")
    assert "BNP.PA" not in [a["ticker"] for a in r["europe"]["assets"]]
    assert all(r[k]["top"]["ticker"] != "^VIX" and r[k]["flop"]["ticker"] != "^VIX" for k in r)
    leger = market_data.sans_bougies(r)
    assert "ohlcv" in r["usa"]["top"] and "ohlcv" not in leger["usa"]["top"] and "ohlcv" not in leger["usa"]["assets"][0]


def test_les_quatre_images(releve):
    r = releve("week")
    im = asyncio.run(bilans.generate_all_charts(r, {"value": 12, "label": "Peur extrême", "lu": True}, "week"))
    assert {k: _image(v).size for k, v in im.items()} == {
        "performance": (1920, 1080), "heatmap": (1920, 1080), "fear_greed": (1080, 1080), "top_asset": (1080, 1920)}


def test_une_humeur_non_lue_ne_se_dessine_ni_ne_se_dit(releve):
    muette = {"value": 50, "label": "Non lu", "lu": False}
    r = releve("week")
    im = asyncio.run(bilans.generate_all_charts(r, muette, "week"))
    assert im["fear_greed"] == "" and im["heatmap"]
    assert 0 < market_data.compute_heat_score(r, muette) < 10
    dit = str(script_generator._generate_template(r, [], muette, 4.1, "week", "A")) + str(
        script_generator._generate_briefing_template(r, [], muette, 4.1, "week"))
    assert "50 sur 100" not in dit and "peur et d'avidité des cryptos est à" not in dit


def test_sans_aucun_prix_aucune_image():
    vide = {"europe": {"label": "Europe", "assets": [], "top": None, "flop": None}}
    im = asyncio.run(bilans.generate_all_charts(vide, {"value": 50, "label": "Non lu", "lu": False}, "week"))
    assert set(im.values()) == {""}


# ── Les mots ─────────────────────────────────────────────────────────────────

def test_les_textes_ne_promettent_ni_n_inventent(releve):
    r, humeur = releve("month"), {"value": 12, "label": "Peur extrême", "lu": True}
    actus = [{"title": "Oil slides on output plan", "source": "Exemple", "impact": "high", "summary": "", "language": "en"},
             {"title": "La BCE laisse ses taux inchangés", "source": "Exemple", "impact": "high", "summary": "", "language": "fr"}]
    script = script_generator._generate_template(r, actus, humeur, 4.1, "month", "A")
    brief = script_generator._generate_briefing_template(r, actus, humeur, 4.1, "month")
    tout = f"{script} {brief}"
    assert "12 sur 100" in tout and "4,1 sur 10" in tout
    lu = script["hook"] + " ".join(x["text"] for x in script["segments"])
    assert "La BCE laisse ses taux inchangés" in lu and "Oil slides" not in lu
    assert "Taïwan" not in tout, "« plan » contient « pla », le sigle de l'armée chinoise"
    for interdit in ("CaptentDB", "\u2014", "opportunité", "comme un pro", "accumulent", "temps réel", "lien direct", "bénéficiaire"):
        assert interdit not in tout, interdit
    assert not re.search(r"\d\.\d+\s?%", tout), "un pourcentage écrit à l'anglaise"
    # ce que l'écran lit (lib/api.ts, InsightsBriefingRegion)
    for region in brief["regions"].values():
        assert set(region) == {"summary", "top_assets", "key_risk", "sentiment"} and all(region.values())


def test_le_nom_et_les_adresses():
    """Le nom s'écrit comme dans le logo ; chaque adresse citée mène à une page du site."""
    lus = [API / "services" / n for n in ("chart_generator.py", "script_generator.py", "planche.py", "planche_sujets.py", "textes_video.py")]
    lus.append(API / "routes" / "content_factory_visuals.py")
    for f in lus:
        texte = f.read_text(encoding="utf-8")
        assert "CaptentDB" not in texte and "Captentdb" not in texte, f.name
        if PAGES.is_dir():
            for adresse in set(re.findall(r"captentdb\.fr/([a-z0-9/-]+)", texte)):
                chemin = PAGES / adresse
                debut = adresse.split("/")[0]
                assert chemin.is_dir() or (debut == "lecon" and (PAGES / "lecon").is_dir()) or _facade(adresse), f"{f.name} : {adresse}"


def _facade(adresse: str) -> bool:
    """« espace/… » est servi par une seule page, qui lit la suite de l'adresse."""
    return adresse.startswith("espace/") and (PAGES / "espace" / "[[...chemin]]" / "route.ts").is_file()


PROMESSES = re.compile(r"idéal|meilleur|garanti|à coup sûr|facilement|signal d.entrée|opportunité|achetez|vendez|gratuit", re.I)
IMAGETTES = re.compile("[\U0001F000-\U0001FAFF\u2300-\u23FF\u2600-\u27BF\u25B6\uFE0F]")


@pytest.mark.parametrize("sujet", [*planche_sujets.SUJETS, "Un sujet que personne n'a prévu"])
def test_les_textes_tout_prets(sujet):
    """Ils partent sous le nom du site : pas de promesse, pas d'emoji, quarante-cinq secondes, une page qui existe."""
    m, g = textes_video.modele(sujet), textes_video.guide(sujet)
    tout = f"{m} {g} {textes_video.lisez_moi(sujet)}"
    assert not PROMESSES.search(tout) and not IMAGETTES.search(tout) and "\u2014" not in tout and "TradingView" not in tout
    assert [x for x in re.findall(r"\[([A-ZÉÈ]+)\]", m["script"])] == [p for p, _ in textes_video.PARTIES]
    assert "captentdb.fr" in m["cta"] and all("pas un conseil" in m[f"description_{ou}"] for ou in ("tiktok", "youtube", "instagram"))
    assert sum(int(p["duree"].split()[0]) for p in g["plans"]) == 45
    dits = textes_video.mots_a_dire(m["script"])
    assert not any("[" in mot or mot in ("?", ":", ";", "!", "»", "%", "€") for mot in dits)
    if sujet in planche_sujets.SUJETS:
        assert "À compléter" not in tout and 85 <= len(dits) <= 135, len(dits)     # deux mots et demi par seconde
    page = m["site_page_url"].strip("/")
    assert re.fullmatch(r"cours|lecon/([1-9]|[12]\d|3[0-7])", page), f"{page} : une légende mène à une page ouverte à tous"


def test_ce_que_l_ia_ecrit_est_relu():
    lu = textes_video.relire({"hook": "\U0001F4A1 Le RSI \u2014 enfin clair", "cta": "Abonne-toi", "hashtags_tiktok": ["#rsi \u2728"],
                             "hashtags_youtube": "rsi, bourse", "script": ""}, "RSI")
    assert lu["hook"] == "Le RSI, enfin clair" and lu["hashtags_tiktok"] == ["#rsi"] and "captentdb.fr" in lu["cta"]
    assert lu["script"] == textes_video.modele("RSI")["script"], "un champ vide reprend le modèle"
    assert lu["hashtags_youtube"] == textes_video.modele("RSI")["hashtags_youtube"], "une liste reste une liste"
    assert textes_video.legende("Le RSI. #trading", ["#trading", "#rsi"]) == "Le RSI. #trading\n\n#rsi"


@pytest.mark.parametrize("titre, resume, note", [
    ("Fed holds interest rates steady", "", "high"),
    ("Oil prices jump as OPEC+ cuts output", "", "high"),
    ("Tariffs hit European exporters", "", "high"),
    ("European stocks rise", "", "high"),
    ("Stock markets slip before the holiday", "", "high"),
    ("Serbia's opposition wins the election", "", "medium"),
    ("Insurer executive sells $71,193 in stock", "", "medium"),     # au singulier, une seule entreprise
    ("Retailer names a new boss", "Shares fell while inflation stayed high", "medium"),
    # « or » est dans « world » et « for », « war » dans « forward », « ism » dans « tourism » : ce ne sont pas des nouvelles des marchés
    ("Storms force thousands from their homes", "Tourism workers look forward to a calmer world", "low"),
    ("One dead after plane crash near airport", "", "low"),
])
def test_une_nouvelle_n_est_forte_que_si_elle_parle_des_marches(titre, resume, note):
    from api.services.news_fetcher import _score_article
    assert _score_article(titre, resume) == note


# ── Ce qu'une relecture a trouvé : une cause supposée, un niveau mal nommé, un nombre arrondi ────────────────

def _actif(nom, symbole, variation, prix=100.0):
    return {"name": nom, "ticker": symbole, "change_pct": variation, "last_price": prix, "rsi": 50.0}


def _agite(vix=30.0, vix_c=12.0, europe=(1.0, .5, .2), cryptos=(-6.0, -7.0)) -> dict:
    """Des prix qui bougent beaucoup, sans aucune nouvelle."""
    r = {"europe": [_actif(f"Europe {i}", f"E{i}.PA", v) for i, v in enumerate(europe)],
         "usa": [_actif("Un indice", "SPY", -1.0), _actif("Défense (XAR)", "XAR", 2.0), _actif("Technologie (XLK)", "XLK", -2.0),
                 _actif("VIX", "^VIX", vix_c, vix)],
         "crypto": [_actif(f"Crypto {i}", f"C{i}-USD", v) for i, v in enumerate(cryptos)],
         "commodities": [_actif("Or", "GC=F", 2.0), _actif("Pétrole WTI", "CL=F", 3.0), _actif("Indice dollar", "DX-Y.NYB", .8)]}
    hausse = lambda a: a["change_pct"]
    return {k: {"label": k, "assets": v, "top": max(market_data.sans_vix(v), key=hausse), "flop": min(market_data.sans_vix(v), key=hausse)}
            for k, v in r.items()}


HUMEUR = {"value": 12, "label": "Peur extrême", "lu": True}


def _ecrits(r, actus, duree="week"):
    return (script_generator._generate_template(r, actus, HUMEUR, 4.1, duree, "A"), script_generator._generate_template(r, actus, HUMEUR, 4.1, duree, "B"),
            script_generator._generate_briefing_template(r, actus, HUMEUR, 4.1, duree))


def test_un_mouvement_de_prix_n_est_pas_une_nouvelle():
    r = _agite()
    geo = script_generator._analyze_geo([], 4.1, snapshot=r)
    assert geo["themes"] == [] and geo["mechanism"] == "" and "aucun sujet ne domine" in geo["summary"]
    assert any("Pétrole" in s for s in geo["signals"]) and any("nerveuse" in s for s in geo["signals"])
    for ecrit in _ecrits(r, []):
        assert "Pourquoi cela compte" not in str(ecrit) and "l'énergie et le pétrole" not in str(ecrit)
    note = _ecrits(r, [])[2]
    assert note["geopolitical"]["themes"] == [] and note["geopolitical"]["mechanism"] == ""


@pytest.mark.parametrize("titre, sujet", [
    ("Interest rates in focus", "taux"), ("Traders bet on rate cuts", "taux"), ("Markets brace for elections", "politique"),
    ("Bank failures weigh on lenders", "banques"), ("Oil prices slip", "pétrole")])
def test_un_sujet_se_trouve_au_pluriel(titre, sujet):
    geo = script_generator._analyze_geo([{"title": titre, "source": "Exemple", "impact": "high", "summary": ""}], 4.1, snapshot=_agite())
    assert any(sujet in t for t in geo["themes"]) and geo["mechanism"]


def _nouvelles(*titres, note="high"):
    return [{"title": t, "source": "Exemple", "impact": note, "summary": ""} for t in titres]


def test_le_sujet_qui_domine_est_le_plus_cite():
    geo = script_generator._analyze_geo(_nouvelles("GDP could stall", "Oil prices fall", "New route for oil and gas", "China adds measures"), 4.1)
    assert geo["themes"][0] == "l'énergie et le pétrole" and "inflation" in geo["mechanism"]
    assert "Taïwan" not in str(script_generator._analyze_geo(_nouvelles("China's factory output slips"), 4.1))


@pytest.mark.parametrize("titre", ["One dead after plane crash near airport", "Nuclear plant restarts", "Shareholders vote on the merger",
                                   "Blue chips end the year higher", "Software defaults to French", "Retailer pivots to small shops"])
def test_un_mot_a_deux_sens_ne_fait_pas_un_sujet(titre):
    assert script_generator._analyze_geo(_nouvelles(titre), 4.1)["themes"] == []
    assert script_generator._analyze_geo(_nouvelles("Oil prices fall", note="low"), 4.1)["themes"] == []


def test_la_nervosite_se_lit_au_niveau_pas_a_la_variation():
    bas = " ".join(script_generator._analyze_geo([], 4.1, snapshot=_agite(vix=14.0))["signals"])
    assert "la nervosité monte, sans être forte" in bas and "nerveuse" not in bas and "extrême" not in bas
    # trois hausses en tête ne disent rien du reste : c'est la moyenne qui compte
    assert "tiennent" not in " ".join(script_generator._analyze_geo([], 4.1, snapshot=_agite(europe=(1.0, .5, .2, -6.0, -7.0)))["signals"])
    assert "tiennent" in " ".join(script_generator._analyze_geo([], 4.1, snapshot=_agite())["signals"])


def test_le_vix_ne_compte_pas_parmi_les_hausses():
    _, serie, note = _ecrits(_agite(), [])
    assert "1 sur 3 en hausse" in note["regions"]["usa"]["summary"] and "VIX" not in note["regions"]["usa"]["summary"]
    assert "1 sur 3 en hausse" in str(serie["scripts"][1]) and "VIX, " not in str(serie["scripts"])


@pytest.mark.parametrize("duree", ["day", "week", "month"])
def test_les_durees_se_disent_comme_elles_se_comptent(releve, duree):
    """Un mois glissant n'est pas « ce mois-ci »."""
    for ecrit in _ecrits(releve(duree), [], duree):
        assert market_data.SUR[duree] in str(ecrit)
        assert not re.search(r"ce mois-ci|cette semaine|aujourd.hui", str(ecrit))


def test_la_serie_fait_trois_videos(releve):
    serie = _ecrits(releve("week"), [])[1]
    videos = serie["scripts"]
    assert [v["label"] for v in videos] == ["L'Europe", "Les États-Unis", "Les cryptos"]
    assert serie["total_duration_sec"] == sum(v["total_duration_sec"] for v in videos)
    for i, v in enumerate(videos):
        dit = " ".join(x["text"] for x in v["segments"])
        assert v["hook"] and 30 <= v["total_duration_sec"] <= 55 and "captentdb.fr" in dit
        assert v["total_duration_sec"] == 5 + sum(x["duration_sec"] for x in v["segments"])
        assert ("La prochaine vidéo" in dit) == (i < 2)
    assert "les États-Unis" in videos[0]["segments"][-1]["text"] and "les cryptos" in videos[1]["segments"][-1]["text"]


def test_une_region_sans_prix_n_a_pas_de_video():
    r = _agite()
    r["europe"] = {"label": "Europe", "assets": [], "top": None, "flop": None}
    videos = _ecrits(r, [])[1]["scripts"]
    assert [v["label"] for v in videos] == ["Les États-Unis", "Les cryptos"] and videos[0]["segments"][0]["type"] == "geopolitique"
    vide = {k: {"label": k, "assets": [], "top": None, "flop": None} for k in r}
    assert _ecrits(vide, [])[1]["segments"], "sans aucun prix, il reste un texte"


@pytest.mark.parametrize("rendu, attendu", [
    ('[{"label": "L\'Europe", "hook": "a", "segments": []}]', "scripts"),
    ('{"scripts": [{"label": "L\'Europe", "hook": "a", "segments": []}]}', "scripts"),
    ('{"note": "rien"}', "template")])
def test_la_reponse_de_l_ia_a_toujours_un_texte(monkeypatch, rendu, attendu):
    import sys
    import types
    genai = types.ModuleType("google.generativeai")
    genai.configure = lambda **_: None
    genai.types = types.SimpleNamespace(GenerationConfig=lambda **k: k)
    genai.GenerativeModel = lambda *_, **__: types.SimpleNamespace(generate_content=lambda *_, **__: types.SimpleNamespace(text=rendu))
    google = types.ModuleType("google")
    google.generativeai = genai
    monkeypatch.setitem(sys.modules, "google", google)
    monkeypatch.setitem(sys.modules, "google.generativeai", genai)
    lu = asyncio.run(script_generator._generate_with_gemini("x", _agite(), [], HUMEUR, 4.1, "week", "B", ""))
    assert len(lu["scripts"]) == 1 if attendu == "scripts" else lu["generated_by"] == "template" and len(lu["scripts"]) == 3


@pytest.mark.parametrize("cote, touches, hauts, nom", [
    ("dessus", 3, 1, "Résistance"), ("dessus", 3, 0, "Ancien support"), ("dessous", 3, 2, "Support"), ("dessous", 3, 3, "Ancienne résistance")])
def test_un_niveau_porte_le_nom_de_ce_qui_s_y_est_passe(cote, touches, hauts, nom):
    """« Une résistance, une zone où il a déjà cessé de monter » : le texte de la vidéo le dit, l'image aussi."""
    assert planche_sujets._nom_du_niveau({"cote": cote, "touches": touches, "hauts": hauts}).replace("\n", " ") == nom


@pytest.mark.parametrize("format, bougies", [("portrait", 90), ("landscape", 120)])
def test_les_niveaux_se_comptent_sur_l_image(monkeypatch, format, bougies):
    vus, vrai = [], dossier_actif.niveaux
    monkeypatch.setattr(dossier_actif, "niveaux", lambda b, d, o, i: vus.append(d["an"]) or vrai(b, d, o, i))
    planche_sujets.dessiner("Support & Résistance", _donnees("1h"), "Euro/dollar", format)
    assert vus == [bougies - 1]


@pytest.mark.parametrize("sujet", sorted(planche_sujets.SUJETS))
def test_un_nombre_de_l_echelle_est_celui_de_son_trait(monkeypatch, sujet):
    """Un trait posé à 1,0825 s'écrivait « 1,083 »."""
    lus, vrai = [], planche.Planche._a_droite
    monkeypatch.setattr(planche.Planche, "_a_droite", lambda p, ax, v, mots, *a, **k: lus.append((v, mots)) or vrai(p, ax, v, mots, *a, **k))
    d = _donnees(planche_sujets.sujet(sujet)[3])
    for b in d["data"]:                                         # autour de 1,08, et presque immobile : là où il manquait un chiffre
        b.update({k: 1.08 + (b[k] - 100) / 9000 for k in ("open", "high", "low", "close")})
    planche_sujets.dessiner(sujet, d, "Euro/dollar", "portrait")
    dernier = d["data"][-1]["close"]
    nombres = [(v, m) for v, m in lus if re.fullmatch(r"\d[\d\s]*(,\d+)?", m) and v != dernier]
    assert nombres
    for v, mots in nombres:
        assert float(re.sub(r"\s", "", mots).replace(",", ".")) == pytest.approx(v, abs=1e-9), mots


def test_deux_dollars_ne_font_pas_une_formule():
    p = planche.Planche("portrait", "De 100 $ à 1 000 $", "Un sujet tapé à la main")
    assert p.fond.texts and not any(t.get_parse_math() for t in p.fond.texts)


@pytest.mark.parametrize("sujet", ["L’épargne, c’est l’œuf", "RSI", "De 100 € à 1 000 €"])
def test_le_dossier_se_telecharge_quel_que_soit_le_sujet(monkeypatch, sujet):
    async def une_ligne(*_):
        return [{"id": "abcdef12-0", "topic": sujet, "script": "", "format": "reels"}]
    monkeypatch.setattr(atelier, "execute_query", une_ligne)
    rendu = asyncio.run(atelier.export_piece("abcdef12-0", False, False, False, None, {}))
    entete = rendu.headers["content-disposition"]
    from urllib.parse import unquote
    assert entete.isascii() and re.search(r"[A-Za-zé]", unquote(entete.split("''")[1])) and entete.endswith(".zip")


@pytest.mark.parametrize("numero, sujet, ligne, page", [
    ("preview", "RSI", None, "/lecon/4"), ("un", None, {"topic": "RSI", "site_page_url": None}, "/lecon/4"),
    ("un", None, {"topic": "RSI", "site_page_url": "/cours"}, "/cours"), ("preview", None, None, "/lecon/4")])
def test_la_capture_montre_la_page_du_sujet(monkeypatch, numero, sujet, ligne, page):
    vues = []

    async def capture(adresse, format):
        vues.append(adresse)
        return None, "unavailable", None

    async def lire(*_):
        return [ligne] if ligne else []
    monkeypatch.setattr(visuels, "take_screenshot_b64", capture)
    monkeypatch.setattr(visuels, "execute_query", lire)
    asyncio.run(visuels.endpoint_screenshot(numero, visuels.VisualBody(topic=sujet), "portrait", {}))
    assert vues == [page]
