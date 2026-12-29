"""
Script generator — uses Google Gemini API (free tier) to generate
TikTok/Reels scripts in French, for CaptenTDB.

Falls back to a structured template if GEMINI_API_KEY is not set.
"""
import json
import logging
import os
import re
from typing import Any, Dict, List, Optional

from ..routes._fr import nombre_fr
from .market_data import SUR, sans_vix

logger = logging.getLogger(__name__)

GEMINI_MODEL = "gemini-1.5-flash"

# ─── Les pages du site à montrer dans une vidéo ─────────────────────────────

CAPTENTDB_TOOLS = {
    "accueil":   {"name": "Accueil",               "url": "captentdb.fr/espace",              "desc": "Votre liste de suivi, votre compte fictif et ce qui a bougé"},
    "markets":   {"name": "Marchés",               "url": "captentdb.fr/espace/marches",      "desc": "Les prix par marché, avec leur retard écrit"},
    "analysis":  {"name": "Fiche d'un actif",      "url": "captentdb.fr/actifs",              "desc": "Le graphique, les indicateurs expliqués et le score de Nord, de 0 à 100"},
    "scanner":   {"name": "Scanner",               "url": "captentdb.fr/espace/occasions",    "desc": "Les actifs triés par durée, par marché et par sens, pour s'entraîner"},
    "wallet":    {"name": "Compte d'entraînement", "url": "captentdb.fr/wallet",              "desc": "10 000 € fictifs"},
    "portfolio": {"name": "Portefeuille",          "url": "captentdb.fr/portfolio",           "desc": "Le suivi de ses propres lignes"},
    "favorites": {"name": "Liste de suivi",        "url": "captentdb.fr/espace/marche/suivis", "desc": "Les actifs que l'on suit"},
    "learn":     {"name": "Cours",                 "url": "captentdb.fr/cours",               "desc": "Les leçons, du premier jour aux plus techniques"},
}

# Map segment type → tool most relevant to show in that section
SEGMENT_TOOL_MAP = {
    "geopolitique": "accueil",
    "europe":       "markets",
    "usa":          "markets",
    "crypto":       "analysis",
    "commodities":  "scanner",
    "takeaway":     "scanner",
    "cta":          "accueil",
}

# ─── Prompts ─────────────────────────────────────────────────────────────────

_TOOLS_LIST = "\n".join(
    f"  - {v['name']} ({v['url']}) : {v['desc']}"
    for v in CAPTENTDB_TOOLS.values()
)

SYSTEM_PROMPT = f"""Tu écris des textes de vidéos TikTok et Reels, en FRANÇAIS, pour CaptenTDB (captentdb.fr).
CaptenTDB est un site français pour apprendre le trading et s'entraîner avec 10 000 € fictifs. Le nom s'écrit toujours « CaptenTDB ».

RÈGLES ABSOLUES :
- Aucun conseil d'achat ou de vente, aucune promesse de gain, aucune prévision présentée comme sûre
- Aucun chiffre qui ne soit dans les données fournies ; aucun résultat personnel inventé
- Une cause ne s'affirme que si une actualité fournie la donne ; sinon, dire seulement ce que le prix a fait
- Jamais de "Bonjour" ou introduction générique IA, jamais de "En tant qu'IA" ou formules robotiques
- Style : naturel, phrases courtes, un mot technique est expliqué dès qu'il apparaît
- Nombres à la française : « +1,3 % », « 10 000 € »
- Cite CaptenTDB avec la page PRÉCISE concernée (voir liste ci-dessous), une ou deux fois, pas plus

PAGES DU SITE à montrer dans les images et à citer dans le texte :
{_TOOLS_LIST}

EXEMPLES DE MENTIONS NATURELLES :
- "sur la fiche de l'actif, chaque indicateur est expliqué en deux phrases"
- "j'ai trié ça dans le Scanner de CaptenTDB, par durée et par marché"
- "pour essayer, prends le compte fictif : 10 000 €, aucun argent réel"

CONTEXTE GÉOPOLITIQUE :
- Si le thème dominant dit qu'aucun sujet ne domine, le segment "geopolitique" cite seulement ce que les prix ont fait, sans inventer d'événement
- Sinon, le segment "geopolitique" DOIT :
  * Nommer l'événement géopolitique/macro dominant (Fed, BCE, conflit, données éco...)
  * Expliquer le MÉCANISME D'IMPACT sur les marchés en mots simples (ex. : « des taux plus hauts rendent l'emprunt plus cher »)
  * Relier l'actualité à un prix seulement quand une source fournie le dit ; sinon, citer l'une puis l'autre
  * Être le segment le plus dense en information (12-15 secondes)
  * Inclure le champ "geo_note" avec le mécanisme explicite

FORMAT DE SORTIE (JSON strict, sans markdown) :
{{
  "hook": "...",
  "geo_context": "1-2 phrases résumant le contexte géopolitique/macro dominant",
  "segments": [
    {{
      "type": "geopolitique|europe|usa|crypto|commodities|takeaway|cta",
      "label": "Label affiché",
      "text": "Texte de la vidéo, naturel, direct, prêt à être lu",
      "geo_note": "Mécanisme géopolitique/macro impactant ce segment (optionnel mais conseillé)",
      "visual": "Instruction visuelle détaillée pour le monteur",
      "tool_url": "l'adresse de la page, prise dans la liste",
      "tool_name": "Nom de la page CaptenTDB",
      "duration_sec": 10
    }}
  ],
  "total_duration_sec": 60,
  "mode": "A"
}}
"""

MODE_B_SYSTEM_PROMPT = SYSTEM_PROMPT.replace('"mode": "A"', '"mode": "B"') + """
CETTE FOIS, UNE SÉRIE DE TROIS VIDÉOS : l'Europe, les États-Unis, puis les cryptos.
Chacune se comprend seule : son accroche, ses segments, sa durée (35 à 50 secondes). Les deux premières annoncent la suivante.
Réponds avec un seul objet JSON :
{"geo_context": "...", "scripts": [{"label": "L'Europe", "hook": "...", "segments": [...], "total_duration_sec": 40}, ...], "mode": "B"}
"""


# ─── Geopolitical context analyzer ──────────────────────────────────────────

# Les sujets : les mots cherchés, leur nom, et pourquoi cela compte. Un mot à deux sens n'y est pas : « crash » (d'avion),
# « nuclear » (une centrale), « vote » (d'actionnaires), « default » (un réglage), « chip » (« blue chip »).
_GEO_RULES = [
    (
        ["fed", "federal reserve", "fomc", "powell", "rate hike", "rate cut", "interest rate", "taux directeur", "bce", "ecb",
         "lagarde", "hawkish", "dovish", "quantitative easing", "quantitative tightening"],
        "les taux de la Fed et de la BCE",
        "quand les taux montent, emprunter coûte plus cher, et les actions les plus chères en souffrent souvent le plus",
    ),
    (
        ["inflation", "cpi", "consumer price", "prix à la consommation"],
        "l'inflation",
        "quand les prix montent vite, les banques centrales gardent souvent des taux plus hauts",
    ),
    (
        ["ukraine", "russia", "russian", "russie", "russe", "moscow", "kremlin", "zelensky", "zelenskyy"],
        "la Russie et l'Ukraine",
        "un conflit en Europe peut faire monter l'énergie et l'or, et peser sur les actions européennes",
    ),
    (
        ["israel", "israël", "hamas", "hezbollah", "iran", "iranian", "gaza", "hormuz", "ormuz",
         "west bank", "lebanon", "liban", "red sea", "mer rouge", "houthi", "middle east", "moyen-orient"],
        "le Moyen-Orient",
        "l'instabilité de la région peut faire monter le pétrole et l'or",
    ),
    (
        ["taiwan", "taïwan", "south china sea", "mer de chine"],
        "Taïwan",
        "une grande partie des puces vient de Taïwan : une tension peut peser sur la technologie et les bourses d'Asie",
    ),
    (
        ["china", "chinese", "chine", "chinois", "chinoise", "beijing", "pékin", "xi jinping"],
        "la Chine",
        "la Chine achète beaucoup de métaux, de pétrole et de produits de luxe : ce qui s'y passe compte pour ces marchés",
    ),
    (
        ["north korea", "corée du nord", "kim jong", "icbm"],
        "la Corée du Nord",
        "une provocation pousse parfois vers ce qui est jugé sûr, comme l'or",
    ),
    (
        ["tariff", "droits de douane", "trade war", "guerre commerciale", "sanction", "embargo", "export control", "protectionism"],
        "les droits de douane et les sanctions",
        "ils freinent le commerce : des produits coûtent plus cher, et certaines entreprises vendent moins à l'étranger",
    ),
    (
        ["oil", "pétrole", "crude", "brent", "wti", "opec", "opep", "energy crisis", "crise énergétique"],
        "l'énergie et le pétrole",
        "le prix de l'énergie pèse sur l'inflation, que les banques centrales surveillent",
    ),
    (
        ["nvidia", "semiconductor", "chipmaker", "semi-conducteur", "artificial intelligence", "intelligence artificielle"],
        "les puces et l'intelligence artificielle",
        "quelques grands noms de la technologie pèsent lourd dans les indices américains : ce qui les touche s'y voit vite",
    ),
    (
        ["recession", "récession", "gdp", "pib", "nfp", "non-farm payroll", "payroll",
         "unemployment", "chômage", "pmi", "ism", "retail sales", "stagflation"],
        "la santé de l'économie",
        "des chiffres économiques faibles font craindre des bénéfices plus bas",
    ),
    (
        ["election", "élection", "trump", "congress", "congrès", "senate", "sénat",
         "debt ceiling", "plafond de la dette", "government shutdown", "fiscal cliff"],
        "la politique et les budgets",
        "l'incertitude politique rend les prix plus nerveux, surtout les taux et le dollar",
    ),
    (
        ["bank failure", "bank run", "banking crisis", "faillite bancaire", "crise bancaire", "credit crunch",
         "systemic risk", "risque systémique", "sovereign default", "debt default", "défaut souverain", "liquidity crisis"],
        "la solidité des banques",
        "un stress bancaire peut passer d'un marché à l'autre",
    ),
]


def _pct(v: float) -> str:
    """« +1,3 % »"""
    return nombre_fr(v, 1, True) + "\u00a0%"


def _titres_francais(news: List[Dict]) -> List[str]:
    """Un texte lu à voix haute ne cite pas un titre en anglais."""
    return [n["title"].rstrip(" .") for n in news if n.get("language", "fr") == "fr"][:2]


def _humeur(fear_greed: Dict) -> str:
    """L'indice de peur et d'avidité, en une phrase. Rien quand il n'a pas été lu."""
    if not fear_greed.get("lu", True):
        return ""
    return f"L'indice de peur et d'avidité des cryptos est à {fear_greed['value']} sur 100 : {fear_greed['label'].lower()}. "


def _analyze_geo(
    news: List[Dict],
    heat_score: float,
    snapshot: Optional[Dict] = None,
) -> Dict[str, str]:
    """Ce qui se passe, en deux parts qui ne se mélangent pas : les sujets trouvés dans les nouvelles, et ce que
    montrent les prix. Un pétrole qui monte n'est pas une nouvelle : sans titre qui en parle, aucun sujet ne domine."""
    market_signals: List[str] = []
    top_news_title = news[0]["title"] if news else ""

    # ── 1. Les nouvelles : titre et résumé, des mots entiers, au singulier comme au pluriel. Celui dont le plus de
    #       nouvelles parlent passe en premier ; à égalité, celui de la nouvelle la mieux classée. ──
    textes = [(n["title"] + " " + (n.get("summary") or "")).lower() for n in news[:10] if n.get("impact") != "low"]
    trouves = []
    for mots, theme, mechanism in _GEO_RULES:
        motif = re.compile(r"\b(?:" + "|".join(map(re.escape, mots)) + r")s?\b")
        ou = [i for i, texte in enumerate(textes) if motif.search(texte)]
        if ou:
            trouves.append((-len(ou), ou[0], theme, mechanism))
    trouves.sort()
    themes, mechanisms = [t[2] for t in trouves], [t[3] for t in trouves]

    # ── 2. Les prix ──
    if snapshot:
        for asset in snapshot.get("commodities", {}).get("assets", []):
            t, c = asset["ticker"], asset["change_pct"]
            if t == "GC=F" and c > 1.2:
                market_signals.append(f"Or {_pct(c)} : souvent lu comme une recherche d'abri")
            elif t == "GC=F" and c < -1.0:
                market_signals.append(f"Or {_pct(c)} : souvent lu comme un goût du risque plus fort")
            elif t == "CL=F" and c > 2.0:
                market_signals.append(f"Pétrole {_pct(c)} : souvent lu comme une offre plus rare")
            elif t == "CL=F" and c < -2.5:
                market_signals.append(f"Pétrole {_pct(c)} : souvent lu comme une demande plus faible ou une offre plus large")
            elif t == "DX-Y.NYB" and c > 0.5:
                market_signals.append(f"Indice dollar {_pct(c)} : souvent lu comme une recherche d'abri")

        usa = {a["ticker"]: a for a in snapshot.get("usa", {}).get("assets", [])}
        if "^VIX" in usa:
            niveau, c = usa["^VIX"]["last_price"], usa["^VIX"]["change_pct"]
            if niveau > 25:
                market_signals.append(f"VIX à {niveau:.0f} ({_pct(c)}) : la bourse américaine est nerveuse")
            elif c > 10:
                market_signals.append(f"VIX à {niveau:.0f} ({_pct(c)}) : la nervosité monte, sans être forte")
        if "XAR" in usa and "XLK" in usa and usa["XAR"]["change_pct"] > 1.5 and usa["XLK"]["change_pct"] < -1.0:
            market_signals.append(f"Défense {_pct(usa['XAR']['change_pct'])}, technologie {_pct(usa['XLK']['change_pct'])} : "
                                  "les deux vont en sens contraire")

        def _moyenne(cle: str) -> Optional[float]:
            v = [a["change_pct"] for a in snapshot.get(cle, {}).get("assets", [])]
            return sum(v) / len(v) if v else None
        cryptos, europe = _moyenne("crypto"), _moyenne("europe")
        if cryptos is not None and europe is not None:
            if cryptos < -5 and europe > 0:
                market_signals.append("Les cryptos perdent plus de 5 % en moyenne pendant que les actions européennes tiennent")
            elif cryptos > 8 and europe < -1:
                market_signals.append("Les cryptos gagnent plus de 8 % en moyenne pendant que les actions européennes baissent")

    # ── 3. Heat-score based fallback ───────────────────────────────────────
    heat_status = (
        "sous forte tension" if heat_score > 7 else
        "sous tension"       if heat_score > 5 else
        "assez animé"        if heat_score > 3 else
        "calme"
    )

    theme_str = ", puis ".join(themes[:2]) or "aucun sujet ne domine"
    mechanism_str = mechanisms[0] if mechanisms else ""       # sans sujet, rien à expliquer

    # ── 4. Les phrases ──
    actu = [f"Dans l'actualité : {theme_str}"] + ([f"Pourquoi cela compte : {mechanism_str}"] if mechanism_str else [])
    tension = f"Tension : {nombre_fr(heat_score)} sur 10"
    summary = ". ".join(
        ([top_news_title.rstrip(" .")] if top_news_title else []) + actu
        + (["Ce que montrent les prix : " + " ; ".join(market_signals[:3])] if market_signals else [])
        + [f"{tension}, marché {heat_status}"]) + "."
    geo_note = ".\n".join(
        actu + (["Ce que montrent les prix : " + " ; ".join(market_signals[:2])] if market_signals else [])
        + [f"{tension}, {heat_status}"]) + "."

    return {
        "themes":     themes[:2],
        "theme":      theme_str,
        "mechanism":  mechanism_str,
        "signals":    market_signals,
        "summary":    summary,
        "geo_note":   geo_note,
        "heat_status": heat_status,
    }


# ─── Prompt builder ──────────────────────────────────────────────────────────

def _build_user_prompt(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
    mode: str,
    custom_context: str = "",
) -> str:
    period_label = SUR.get(period, SUR["week"])

    # Compact market summary
    market_summary: Dict = {}
    for region_key, region_data in snapshot.items():
        top = region_data.get("top")
        flop = region_data.get("flop")
        market_summary[region_key] = {
            "label": region_data.get("label", region_key),
            "top": {"name": top["name"], "change": f"{_pct(top['change_pct'])}", "rsi": top["rsi"]} if top else None,
            "flop": {"name": flop["name"], "change": f"{_pct(flop['change_pct'])}", "rsi": flop["rsi"]} if flop else None,
        }

    # Geopolitical analysis (uses both news + market snapshot)
    geo = _analyze_geo(news, heat_score, snapshot=snapshot)

    # All high/medium impact news (up to 6)
    impactful_news = [
        {"title": n["title"], "source": n["source"], "impact": n["impact"]}
        for n in news[:6]
        if n["impact"] in ("high", "medium")
    ]

    demande = "d'une vidéo de 60 secondes" if mode == "A" else "d'une série de trois vidéos : l'Europe, les États-Unis, les cryptos"

    prompt = f"""
Écris le texte {demande}. Les variations sont mesurées {period_label}.

═══ DONNÉES MARCHÉ ═══
{json.dumps(market_summary, ensure_ascii=False, indent=2)}

═══ SENTIMENT ═══
- {_humeur(fear_greed) or "Indice de peur et d'avidité : non lu, ne pas en parler."}
- Tension des marchés (indice maison) : {nombre_fr(heat_score)} sur 10

═══ ANALYSE GÉOPOLITIQUE / MACRO ═══
Thème dominant : {geo['theme']}
Mécanisme d'impact : {geo['mechanism'] or 'aucun, ne pas en inventer'}
Signaux de marché : {" | ".join(geo['signals'][:4]) or 'aucun'}
Résumé complet : {geo['summary']}

═══ ACTUALITÉS HIGH/MEDIUM IMPACT ═══
{json.dumps(impactful_news, ensure_ascii=False, indent=2)}

═══ CONSIGNES VISUELLES ═══
Pour chaque segment, propose une page PRÉCISE du site à filmer, prise dans la liste des pages.
Renseigne "tool_url" et "tool_name" avec cette page.
Le logo de CaptenTDB doit rester visible dans toutes les suggestions visuelles.

═══ CONTEXTE ADDITIONNEL ═══
{custom_context or "Aucun contexte additionnel fourni."}

Retourne UNIQUEMENT le JSON demandé, sans markdown, sans balises code.
""".strip()
    return prompt


# ─── Gemini generation ───────────────────────────────────────────────────────

async def generate_script(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str = "week",
    mode: str = "A",
    custom_context: str = "",
) -> Dict[str, Any]:
    api_key = os.environ.get("GEMINI_API_KEY", "")

    if api_key:
        return await _generate_with_gemini(
            api_key, snapshot, news, fear_greed, heat_score, period, mode, custom_context
        )
    else:
        logger.warning("GEMINI_API_KEY not set — using template fallback")
        return _generate_template(snapshot, news, fear_greed, heat_score, period, mode)


async def _generate_with_gemini(
    api_key: str,
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
    mode: str,
    custom_context: str,
) -> Dict[str, Any]:
    try:
        import google.generativeai as genai
        genai.configure(api_key=api_key)

        model = genai.GenerativeModel(
            GEMINI_MODEL,
            system_instruction=SYSTEM_PROMPT if mode == "A" else MODE_B_SYSTEM_PROMPT,
        )

        user_prompt = _build_user_prompt(
            snapshot, news, fear_greed, heat_score, period, mode, custom_context
        )

        response = model.generate_content(
            user_prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.85,
                max_output_tokens=4096 if mode == "A" else 8192,
                response_mime_type="application/json",
            ),
        )

        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        raw = raw.strip().rstrip("```").strip()

        data = json.loads(raw)
        if isinstance(data, list):                      # trois textes, sans rien autour
            data = {"scripts": data}
        if not data.get("segments") and not data.get("scripts"):
            raise ValueError("réponse sans texte")
        data["generated_by"] = "gemini"
        return data

    except Exception as e:
        logger.error("Gemini generation failed: %s", e)
        return _generate_template(snapshot, news, fear_greed, heat_score, period, mode)


# ─── Template fallback ───────────────────────────────────────────────────────

_ACCROCHE_S = 5        # le temps de dire l'accroche


def _minuscule(nom: str) -> str:
    """« Les États-Unis » au milieu d'une phrase : « les États-Unis »."""
    return nom[0].lower() + nom[1:]


def _generate_template(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
    mode: str,
) -> Dict[str, Any]:
    """Le texte écrit sans IA : des prix lus et une actualité. Jamais une cause qu'on ne connaît pas, jamais une suite
    annoncée. En série : une vidéo par région, chacune avec son accroche, et l'annonce de la suivante."""
    duree = SUR.get(period, SUR["week"])
    geo = _analyze_geo(news, heat_score, snapshot=snapshot)

    def _classes(cle: str) -> List[Dict]:
        """Les actifs de la région, de la plus forte hausse à la plus forte baisse."""
        return sorted(sans_vix(snapshot.get(cle, {}).get("assets", [])), key=lambda a: -a["change_pct"])

    def _dit(a: Dict) -> str:
        return f"{a['name']}, {_pct(a['change_pct'])}"

    matieres = {a["ticker"]: a for a in snapshot.get("commodities", {}).get("assets", [])}
    titres = _titres_francais(news)
    geo_text = (
        (f"{titres[0]}. " if titres else "")
        + (f"Et aussi : {titres[1]}. " if len(titres) > 1 else "")
        + (f"L'or : {_pct(matieres['GC=F']['change_pct'])}. " if "GC=F" in matieres else "")
        + (f"Le pétrole : {_pct(matieres['CL=F']['change_pct'])}. " if "CL=F" in matieres else "")
        + f"Notre indice de tension est à {nombre_fr(heat_score)} sur 10 : marché {geo['heat_status']}."
    )

    def _note(bas: Optional[Dict]) -> Optional[str]:
        """Ce que la personne doit vérifier avant de parler."""
        dit = []
        if geo["themes"]:
            dit.append(f"Dans l'actualité : {geo['theme']}. À relier à un prix seulement si une source le dit.")
        if bas:
            dit.append(f"{bas['name']} ({_pct(bas['change_pct'])}) : chercher la vraie raison avant de l'affirmer.")
        return " ".join(dit) or None

    def _segment(type_, label, texte, note, visuel, page, secondes) -> Dict[str, Any]:
        outil = CAPTENTDB_TOOLS[page]
        return {"type": type_, "label": label, "text": texte, "geo_note": note, "visual": visuel if "logo" in visuel else f"{visuel} Le logo reste visible.",
                "tool_url": outil["url"], "tool_name": outil["name"], "duration_sec": secondes}

    ouverture = _segment(
        "geopolitique", "Ce qui se passe", geo_text,
        geo["geo_note"] + (f"\nL'actualité en tête : « {news[0]['title'].rstrip(' .')} ». La vérifier, et la traduire au besoin, avant de la citer." if news else ""),
        "L'accueil du site à l'écran" + (", le titre de l'actualité par-dessus." if titres else "."), "accueil", 14)

    def _fin(texte: str) -> Dict[str, Any]:
        return {**_segment("cta", "Fin", texte, None, "Le logo de CaptenTDB en grand sur fond pétrole, l'adresse dessous, « Lien en bio ».", "accueil", 8),
                "tool_url": "captentdb.fr", "tool_name": "CaptenTDB"}

    invite = "Pour t'entraîner sans argent réel, avec 10 000 € fictifs et des leçons claires : captentdb.fr. Le lien est en bio."
    humeur = "L'indice de peur et d'avidité dit l'humeur du moment, pas la suite."

    def _accroche(actifs: List[Dict], ou: str) -> str:
        """Le plus gros mouvement, dans un sens ou dans l'autre."""
        fort = max(actifs, key=lambda a: abs(a["change_pct"]), default=None)
        return (f"Le plus gros mouvement {ou} {duree} : {_dit(fort)}. " if fort else "") + "Voilà ce que les prix ont fait, sans prédire la suite."

    # région : son nom, où, le plus gros mouvement « de… », ce qu'on montre du site, et ce qu'on en dit
    regions = {
        "europe": ("L'Europe", "En Europe", "d'Europe", "markets", "Tous les prix sont dans Marchés, sur CaptenTDB."),
        "usa": ("Les États-Unis", "Aux États-Unis", "aux États-Unis", "scanner",
                "Le Scanner trie les actifs par durée et par sens, pour s'entraîner."),
        "crypto": ("Les cryptos", "Côté cryptos", "des cryptos", "analysis",
                   "Sur la fiche, chaque indicateur est expliqué en deux phrases."),
    }

    def _montre(cle: str, haut: Optional[Dict], bas: Optional[Dict]) -> str:
        if cle == "europe" and mode == "B":
            return "La page Marchés : faire défiler la liste, puis ouvrir une ligne."
        if cle == "europe":
            return f"La page Marchés, puis {haut['name'] if haut else 'le premier'} et {bas['name'] if bas else 'le dernier'}."
        if cle == "usa":
            return "Le Scanner : choisir une durée et un marché, puis ouvrir la première carte."
        return f"La fiche {haut['name'] if haut else 'Bitcoin'} : le graphique, puis « Expliquer » sur un chiffre."

    commun = {"geo_context": geo["summary"], "mode": mode, "generated_by": "template"}

    lues = [cle for cle in regions if _classes(cle)]
    if mode == "B" and lues:
        videos = []
        for i, cle in enumerate(lues):
            nom, ou, de, page, phrase = regions[cle]
            actifs = _classes(cle)
            haut, bas, monte = actifs[0], actifs[-1], sum(a["change_pct"] > 0 for a in actifs)
            tete = " ; ".join(_dit(a) for a in actifs[:3]) if len(actifs) > 3 else _dit(haut)
            segments = ([ouverture] if i == 0 else []) + [
                _segment(cle, "Les prix",
                         f"{ou}, {duree} : {monte} sur {len(actifs)} en hausse. En tête : {tete}."
                         + (f" En bas : {_dit(bas)}." if bas is not haut else ""),
                         _note(bas), f"La page Marchés, puis {haut['name']}" + (f" et {bas['name']}." if bas is not haut else "."), "markets", 14),
                _segment(cle, "Sur le site", (_humeur(fear_greed) if cle == "crypto" else "") + phrase,
                         humeur if cle == "crypto" else None, _montre(cle, haut, bas), page, 9),
                _fin(f"La prochaine vidéo : {_minuscule(regions[lues[i + 1]][0])}. Pour t'entraîner sans argent réel : captentdb.fr. Le lien est en bio."
                     if i + 1 < len(lues) else invite),
            ]
            videos.append({"label": nom, "hook": _accroche(actifs, de), "segments": segments, "total_duration_sec": _ACCROCHE_S + sum(x["duration_sec"] for x in segments)})
        return {**commun, "scripts": videos, "hook": "", "segments": [], "total_duration_sec": sum(v["total_duration_sec"] for v in videos)}

    def _bouts(cle: str) -> tuple:
        actifs = _classes(cle)
        return (actifs[0], actifs[-1]) if actifs else (None, None)

    segments = [ouverture]
    for cle, label in (("europe", "Europe"), ("usa", "États-Unis"), ("crypto", "Cryptos")):
        _, ou, _, page, phrase = regions[cle]
        haut, bas = _bouts(cle)
        if cle == "crypto":
            texte = _humeur(fear_greed) + (f"{_dit(haut)}. {_dit(bas)}. " if haut else "") + phrase
        else:
            texte = (f"{ou}, {duree} : en tête, {_dit(haut)}. En bas, {_dit(bas)}. " if haut else "") + phrase
        segments.append(_segment(cle, label, texte, humeur if cle == "crypto" else _note(bas), _montre(cle, haut, bas), page, 11))
    segments.append(_fin(invite))

    return {
        **commun,
        "hook": _accroche([a for cle in snapshot for a in _bouts(cle) if a], "de notre liste"),
        "segments": segments,
        "total_duration_sec": _ACCROCHE_S + sum(x["duration_sec"] for x in segments),
    }


# ─── Raw Briefing (no video instructions) ────────────────────────────────────

_BRIEF_SYSTEM_PROMPT = """Tu es un analyste financier expert. Tu produis des bilans géopolitiques et économiques
structurés, sans aucune consigne vidéo, sans CTA, sans mention d'outils marketing.
Ton seul objectif : analyser objectivement l'état des marchés et le contexte macro/géopolitique.

Réponds en JSON strict avec cette structure :
{
  "headline": "Titre accrocheur résumant la situation globale",
  "executive_summary": "3-4 phrases synthétisant l'essentiel",
  "geopolitical": {
    "themes": ["theme1", "theme2"],
    "dominant_event": "L'événement géopolitique/macro le plus impactant",
    "mechanism": "Comment cet événement impacte concrètement les marchés",
    "signals": ["signal1", "signal2"],
    "outlook": "Perspective à court terme (1-2 phrases)"
  },
  "regions": {
    "europe": {"summary": "Bilan Europe", "top_assets": ["ASML +3,4 %"], "key_risk": "Point de vigilance", "sentiment": "en hausse|en baisse|partagé"},
    "usa": {"summary": "Bilan États-Unis", "top_assets": ["..."], "key_risk": "...", "sentiment": "..."},
    "crypto": {"summary": "Bilan cryptos", "top_assets": ["..."], "key_risk": "...", "sentiment": "..."},
    "commodities": {"summary": "Bilan matières premières", "top_assets": ["..."], "key_risk": "...", "sentiment": "..."}
  },
  "risk_level": "low|moderate|elevated|high|extreme",
  "key_themes": ["theme1", "theme2", "theme3"],
  "trade_implications": "Ce que cela signifie concrètement pour un trader (sans conseil direct)"
}
"""


def _build_brief_prompt(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
    custom_context: str = "",
) -> str:
    period_label = SUR.get(period, SUR["week"])

    market_summary: Dict = {}
    for region_key, region_data in snapshot.items():
        top  = region_data.get("top")
        flop = region_data.get("flop")
        market_summary[region_key] = {
            "label": region_data.get("label", region_key),
            "top":  {"name": top["name"],  "change": f"{_pct(top['change_pct'])}",  "rsi": top["rsi"]}  if top  else None,
            "flop": {"name": flop["name"], "change": f"{_pct(flop['change_pct'])}", "rsi": flop["rsi"]} if flop else None,
            "assets_count": len(region_data.get("assets", [])),
        }

    geo = _analyze_geo(news, heat_score, snapshot=snapshot)

    impactful_news = [
        {"title": n["title"], "source": n["source"], "impact": n["impact"]}
        for n in news[:8]
    ]

    prompt = f"""
Produis un bilan brut géopolitique et économique. Les variations sont mesurées {period_label}.

═══ DONNÉES MARCHÉ ═══
{json.dumps(market_summary, ensure_ascii=False, indent=2)}

═══ SENTIMENT ═══
- {_humeur(fear_greed) or "Indice de peur et d'avidité : non lu, ne pas en parler."}
- Tension des marchés (indice maison) : {nombre_fr(heat_score)} sur 10

═══ ANALYSE GÉOPOLITIQUE PRÉ-CALCULÉE ═══
Thème dominant : {geo['theme']}
Mécanisme : {geo['mechanism'] or 'aucun, ne pas en inventer'}
Signaux marché : {" | ".join(geo['signals'][:4]) or 'aucun'}
Résumé : {geo['summary']}

═══ ACTUALITÉS ═══
{json.dumps(impactful_news, ensure_ascii=False, indent=2)}

═══ CONTEXTE ADDITIONNEL ═══
{custom_context or "Aucun contexte additionnel."}

Retourne UNIQUEMENT le JSON demandé, sans markdown.
""".strip()
    return prompt


async def generate_briefing(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str = "week",
    custom_context: str = "",
) -> Dict[str, Any]:
    """
    Generates a raw geopolitical + economic briefing without any video/CTA instructions.
    Uses Gemini if available, otherwise falls back to a structured template.
    """
    api_key = os.environ.get("GEMINI_API_KEY", "")
    if api_key:
        return await _generate_briefing_with_gemini(
            api_key, snapshot, news, fear_greed, heat_score, period, custom_context
        )
    else:
        logger.warning("GEMINI_API_KEY not set — using briefing template fallback")
        return _generate_briefing_template(snapshot, news, fear_greed, heat_score, period)


async def _generate_briefing_with_gemini(
    api_key: str,
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
    custom_context: str,
) -> Dict[str, Any]:
    try:
        import google.generativeai as genai
        genai.configure(api_key=api_key)

        model = genai.GenerativeModel(
            GEMINI_MODEL,
            system_instruction=_BRIEF_SYSTEM_PROMPT,
        )

        user_prompt = _build_brief_prompt(
            snapshot, news, fear_greed, heat_score, period, custom_context
        )

        response = model.generate_content(
            user_prompt,
            generation_config=genai.types.GenerationConfig(
                temperature=0.7,
                max_output_tokens=2048,
                response_mime_type="application/json",
            ),
        )

        raw = response.text.strip()
        if raw.startswith("```"):
            raw = raw.split("```")[1]
            if raw.startswith("json"):
                raw = raw[4:]
        raw = raw.strip().rstrip("```").strip()

        data = json.loads(raw)
        data["generated_by"] = "gemini"
        data["period"] = period
        return data

    except Exception as e:
        logger.error("Gemini briefing generation failed: %s", e)
        return _generate_briefing_template(snapshot, news, fear_greed, heat_score, period)


def _generate_briefing_template(
    snapshot: Dict,
    news: List[Dict],
    fear_greed: Dict,
    heat_score: float,
    period: str,
) -> Dict[str, Any]:
    """Structured briefing fallback — no AI needed."""
    geo      = _analyze_geo(news, heat_score, snapshot=snapshot)

    def _get(region_key: str, which: str):
        region = snapshot.get(region_key, {})
        asset  = region.get(which)
        if not asset:
            return None, None
        return asset["name"], _pct(asset["change_pct"])

    risk_level = (
        "extreme"  if heat_score >= 8.5 else
        "high"     if heat_score >= 7   else
        "elevated" if heat_score >= 5   else
        "moderate" if heat_score >= 3   else
        "low"
    )

    duree = SUR.get(period, SUR["week"])

    def _region(cle: str, nom: str, risque: str) -> Dict[str, Any]:
        """Les deux bouts de la région, et de quel côté elle penche."""
        actifs = sans_vix(snapshot.get(cle, {}).get("assets", []))
        (haut, haut_p), (bas, bas_p) = _get(cle, "top"), _get(cle, "flop")
        if not haut:
            return {"summary": f"{nom} : aucun prix lu.", "top_assets": [], "key_risk": risque, "sentiment": "n.d."}
        monte = sum(a["change_pct"] > 0 for a in actifs)
        return {
            "summary": f"{nom}, {duree} : {monte} sur {len(actifs)} en hausse. En tête, {haut} ({haut_p}) ; en bas, {bas} ({bas_p}).",
            "top_assets": [f"{haut} {haut_p}", f"{bas} {bas_p}"],
            "key_risk": risque,
            "sentiment": "en hausse" if monte > len(actifs) * 2 / 3 else "en baisse" if monte < len(actifs) / 3 else "partagé",
        }

    a_verifier = "Chercher la raison d'un mouvement dans une source avant de l'affirmer."
    return {
        "headline": f"Bilan {duree} : marché {geo['heat_status']} ({nombre_fr(heat_score)} sur 10)",
        "executive_summary": (
            f"Dans l'actualité : {geo['theme']}. "
            + (f"Pourquoi cela compte : {geo['mechanism']}. " if geo["mechanism"] else "")
            + f"{_humeur(fear_greed)}"
            f"Tension des marchés : {nombre_fr(heat_score)} sur 10."
        ),
        "geopolitical": {
            "themes": geo["themes"],
            "dominant_event": news[0]["title"] if news else "Aucune nouvelle marquante",
            "mechanism": geo["mechanism"],
            "signals": geo.get("signals", []),
            "outlook": f"Marché {geo['heat_status']}. Personne ne connaît la suite.",
        },
        "regions": {
            "europe": _region("europe", "Europe", a_verifier),
            "usa": _region("usa", "États-Unis", a_verifier),
            "crypto": _region("crypto", "Cryptos", "L'indice de peur et d'avidité dit l'humeur du moment, pas la suite."),
            "commodities": _region("commodities", "Matières premières", a_verifier),
        },
        "risk_level": risk_level,
        "key_themes": list(dict.fromkeys(geo["themes"] + _titres_francais(news))) or ["Aucun sujet ne domine"],
        "trade_implications": (
            "Comment les actions, l'or, le dollar et les cryptos bougent les uns par rapport aux autres. "
            f"Ce que les prix montrent : {' ; '.join(geo.get('signals', [])[:3]) or 'rien de particulier'}. "
            "Ce n'est pas un conseil."
        ),
        "generated_by": "template",
        "period": period,
    }
