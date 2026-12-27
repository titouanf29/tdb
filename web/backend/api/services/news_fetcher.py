"""
News fetcher — parses free RSS feeds to extract high-impact macro/financial/geopolitical news.
No API key required.

Reuters feeds are deprecated (404). Replaced with BBC, CNBC, MarketWatch, NYT, FXStreet, Le Monde.
"""
import asyncio
import hashlib
import html
import logging
import re
import unicodedata
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Dict, List
from urllib.parse import urlsplit

import httpx

logger = logging.getLogger(__name__)

# Un nom de lecteur neutre : une rédaction n'a pas à savoir quel site la lit.
ENTETES = {"User-Agent": "Mozilla/5.0 (compatible; lecteur-rss/1.0)"}

# ─── RSS feeds ────────────────────────────────────────────────────────────────
# Prioritise coverage: business/macro + world/geopolitics in EN and FR
RSS_FEEDS = [
    {
        "name": "BBC Business",
        "url": "https://feeds.bbci.co.uk/news/business/rss.xml",
        "language": "en",
        "category": "business",
    },
    {
        "name": "BBC World",
        "url": "https://feeds.bbci.co.uk/news/world/rss.xml",
        "language": "en",
        "category": "geopolitics",
    },
    {
        "name": "MarketWatch",
        "url": "https://feeds.marketwatch.com/marketwatch/topstories",
        "language": "en",
        "category": "markets",
    },
    {
        # L'ancienne adresse (cnbc.com/id/…/device/rss) renvoie 403 depuis un
        # serveur. Celle-ci, servie par leur moteur de recherche, rend la même
        # rubrique et répond.
        "name": "CNBC Markets",
        "url": "https://search.cnbc.com/rs/search/combinedcms/view.xml"
               "?partnerId=wrss01&id=10000664",
        "language": "en",
        "category": "markets",
    },
    {
        "name": "NYT Business",
        "url": "https://rss.nytimes.com/services/xml/rss/nyt/Business.xml",
        "language": "en",
        "category": "business",
    },
    {
        # Remplace FXStreet, qui renvoie 403 depuis un serveur. Même terrain :
        # marchés, devises, matières premières.
        "name": "Investing.com",
        "url": "https://www.investing.com/rss/news.rss",
        "language": "en",
        "category": "markets",
    },
    # ── Deux rédactions de plus, et c'est le point ──────────────────────────
    #
    # Le moteur mesure la certitude d'un fait au nombre de RÉDACTIONS
    # INDÉPENDANTES qui le couvrent. Nos flux se réduisaient à quatre maisons
    # — BBC, Dow Jones, le New York Times et Le Monde — parce que deux flux
    # d'une même maison comptent pour une voix. Avec quatre voix possibles, un
    # fait ne pouvait pratiquement jamais dépasser « possible » sur l'échelle
    # d'incertitude, quelle que soit sa solidité réelle.
    #
    # Ces deux-là sont des salles de rédaction distinctes, pas des
    # agrégateurs : un agrégateur qui republie des dépêches gonflerait le
    # décompte de voix sans rien confirmer, ce qui est exactement l'erreur que
    # cette couche existe pour éviter.
    {
        "name": "Guardian Business",
        "url": "https://www.theguardian.com/uk/business/rss",
        "language": "en",
        "category": "business",
    },
    {
        "name": "DW Business",
        "url": "https://rss.dw.com/rdf/rss-en-bus",
        "language": "en",
        "category": "business",
    },
    {
        "name": "Le Monde Économie",
        "url": "https://www.lemonde.fr/economie/rss_full.xml",
        "language": "fr",
        "category": "business",
    },
    {
        "name": "Le Monde International",
        "url": "https://www.lemonde.fr/international/rss_full.xml",
        "language": "fr",
        "category": "geopolitics",
    },
]

# ─── La presse du matin : des flux français, et eux seuls ─────────────────────
#
# Une liste à part. L'ajouter à RSS_FEEDS changerait le nombre de rédactions
# indépendantes que compte le moteur de croisement (intel), donc ses seuils.
#
# On n'affiche que le titre, la rédaction, l'heure et le lien vers l'article,
# jamais le résumé. `conditions` est l'adresse de leurs règles, relevée le
# 24 décembre 2026. Aucune de ces maisons de presse n'autorise noir sur blanc
# la reprise de ses titres par un autre site ; Le Monde la soumet à un accord
# (syndication@lemonde.fr). Seul l'Insee publie sous licence ouverte.
#
# Écartés, bien que leur flux réponde : Le Figaro et Cointribune (conditions
# qui interdisent d'utiliser leur RSS hors usage privé), La Tribune (interdit
# de recopier ses titres sur un autre site), 20 Minutes (refuse la lecture
# automatique), RFI (conditions illisibles d'ici). Les Échos, Zonebourse et
# Boursier.com refusent les serveurs (403). Le Monde International n'y est pas :
# trop loin des marchés, il prenait le tiers des places.
FLUX_MATIN = [
    {"name": "Le Monde", "url": "https://www.lemonde.fr/economie/rss_full.xml",
     "conditions": "https://www.lemonde.fr/economie/rss_full.xml (balise copyright)"},
    {"name": "franceinfo", "url": "https://www.franceinfo.fr/economie.rss",
     "conditions": "https://www.franceinfo.fr/cgu.html"},
    {"name": "BFM Business", "url": "https://www.bfmtv.com/rss/economie/",
     "conditions": "https://www.bfmtv.com/cgu/"},
    {"name": "BFM Bourse", "url": "https://www.tradingsat.com/rssbourse.xml",
     "conditions": "https://www.bfmtv.com/cgu/"},
    {"name": "Investing.com", "url": "https://fr.investing.com/rss/news_14.rss",  # économie
     "conditions": "https://fr.investing.com/about-us/terms-and-conditions"},
    {"name": "Investing.com", "url": "https://fr.investing.com/rss/news_25.rss",  # actions
     "conditions": "https://fr.investing.com/about-us/terms-and-conditions"},
    {"name": "Investing.com", "url": "https://fr.investing.com/rss/news_11.rss",  # matières premières
     "conditions": "https://fr.investing.com/about-us/terms-and-conditions"},
    {"name": "Investing.com", "url": "https://fr.investing.com/rss/news_1.rss",  # devises
     "conditions": "https://fr.investing.com/about-us/terms-and-conditions"},
    {"name": "Investing.com", "url": "https://fr.investing.com/rss/news_301.rss",  # crypto
     "conditions": "https://fr.investing.com/about-us/terms-and-conditions"},
    {"name": "Insee", "url": "https://www.insee.fr/fr/flux/1",
     "conditions": "https://www.insee.fr/fr/information/2008466"},
]

# ─── Impact keywords ──────────────────────────────────────────────────────────

HIGH_IMPACT_KEYWORDS = [
    # Banques centrales / politique monétaire
    "fed", "federal reserve", "ecb", "bce", "bank of england", "boj", "banque centrale",
    "interest rate", "taux directeur", "inflation", "cpi", "pce", "ppi",
    "fomc", "powell", "lagarde", "hawkish", "dovish", "pivot", "rate hike", "rate cut",
    "quantitative tightening", "quantitative easing", "qe", "qt",
    # Données macro
    "gdp", "pib", "unemployment", "chômage", "nfp", "non-farm payroll", "pmi", "ism",
    "retail sales", "recession", "récession", "stagflation", "deflation",
    # Commerce / sanctions
    "tariff", "tariffs", "droits de douane", "trade war", "guerre commerciale",
    "sanction", "sanctions", "embargo", "export controls", "blacklist",
    # ─── GÉOPOLITIQUE : conflits militaires ───
    "war", "guerre", "warfare", "military", "armed forces", "army",
    "missile", "missiles", "rocket", "bomb", "bombing", "airstrike", "drone attack",
    "attack", "attaque", "offensive", "invasion", "occupied",
    "ceasefire", "cease-fire", "armistice", "truce", "peace talks",
    "troops", "soldiers", "nato", "otan", "alliance militaire",
    # Zones de conflit
    "ukraine", "russia", "russie", "moscow", "moscou", "kremlin", "zelenskyy",
    "israel", "israel-hamas", "hamas", "hezbollah", "iran", "iranian",
    "gaza", "west bank", "lebanon", "liban", "beirut",
    "middle east", "moyen-orient", "red sea", "mer rouge", "houthi",
    "taiwan", "taiwan strait", "china", "chine", "beijing", "xi jinping",
    "south china sea", "mer de chine", "north korea", "corée du nord", "kim jong",
    "india", "pakistan", "kashmir", "myanmar", "sudan", "soudan", "sahel",
    "syria", "syrie", "iraq", "irak",
    # Risque politique
    "election", "élection", "trump", "biden", "vote", "congress", "sénat",
    "coup", "putsch", "protest", "manifestation", "civil unrest",
    "debt ceiling", "plafond dette", "government shutdown", "défaut souverain",
    "sovereign default", "budget", "stimulus", "bailout",
    # Énergie / matières premières
    "oil", "pétrole", "crude", "brent", "wti", "opec", "opep",
    "gas", "gaz", "lng", "natural gas", "energy crisis", "crise énergétique",
    "gold", "or", "silver", "argent", "commodity", "matières premières",
    # Marchés / systémique
    "crash", "selloff", "vente massive", "correction", "bear market", "bull market",
    "circuit breaker", "volatility", "volatilité", "vix", "fear",
    "bitcoin", "crypto", "cryptocurrency", "nvidia", "earnings",
    "bank failure", "faillite bancaire", "credit crunch", "contagion",
]

MEDIUM_IMPACT_KEYWORDS = [
    "market", "stock", "equity", "bond", "yield", "dollar", "euro",
    "tech", "energy", "bank", "merger", "acquisition", "ipo",
    "earnings", "résultats", "guidance", "profit warning",
    "marché", "croissance", "fusion", "bourse", "actions", "obligations",
    "dollar", "forex", "currency", "devise",
    "real estate", "immobilier", "housing", "supply chain",
]


# ─── Scoring ──────────────────────────────────────────────────────────────────

def _score_article(title: str, summary: str) -> str:
    # Scan BOTH title and summary for maximum detection coverage
    text = (title + " " + summary).lower()
    for kw in HIGH_IMPACT_KEYWORDS:
        if kw in text:
            return "high"
    for kw in MEDIUM_IMPACT_KEYWORDS:
        if kw in text:
            return "medium"
    return "low"


# ─── Feed fetcher ─────────────────────────────────────────────────────────────

async def _fetch_feed(session: httpx.AsyncClient, feed: Dict) -> List[Dict]:
    try:
        resp = await session.get(feed["url"], timeout=10, follow_redirects=True)
        resp.raise_for_status()

        import xml.etree.ElementTree as ET
        try:
            root = ET.fromstring(resp.text)
        except ET.ParseError:
            # Some feeds return slightly malformed XML — try with encoding header stripped
            cleaned = resp.text.replace('<?xml version="1.0" encoding="UTF-8"?>', "")
            root = ET.fromstring(cleaned)

        items: List[Dict] = []
        ns = {"atom": "http://www.w3.org/2005/Atom"}
        entries = root.findall(".//item") or root.findall(".//atom:entry", ns)

        for entry in entries[:12]:
            def _text(tag: str) -> str:
                """Le texte d'une balise, quel que soit le dialecte du flux.

                LE PIÈGE EST DANS LE « or ». Un Element d'ElementTree est FAUX
                quand il n'a pas d'enfant — et un <title> n'en a jamais. Donc
                « entry.find(tag) or entry.find(atom:tag) » renvoyait
                systématiquement le second terme, c'est-à-dire None sur un flux
                RSS classique. Le titre ressortait vide, l'article était écarté
                par le « if not title », et la fonction rendait zéro article
                sur des flux parfaitement valides.

                Mesuré au moment de la correction : 176 entrées reçues sur six
                flux, zéro article extrait. Le fil d'actualité du site était
                donc vide en permanence, sans la moindre erreur dans les
                journaux.
                """
                el = entry.find(tag)
                if el is None:
                    el = entry.find(f"atom:{tag}", ns)
                if el is None:
                    return ""
                if (el.text or "").strip():
                    return el.text.strip()
                # Atom met parfois le lien dans un attribut plutôt que dans le
                # texte : <link href="..."/>.
                return (el.get("href") or "").strip()

            title   = _text("title")
            summary = _text("description") or _text("summary") or _text("content")
            pub     = _text("pubDate") or _text("published") or _text("updated")
            link    = _text("link")

            if not title:
                continue

            impact = _score_article(title, summary)
            items.append({
                "title":    title[:200],
                "summary":  summary[:500],
                "source":   feed["name"],
                "language": feed["language"],
                "category": feed.get("category", "general"),
                "pub_date": pub,
                "link":     link,
                "impact":   impact,
            })

        logger.debug("Feed %s → %d items", feed["name"], len(items))
        return items

    except Exception as e:
        logger.warning("Feed fetch failed (%s): %s", feed["name"], e)
        return []


# ─── Public API ───────────────────────────────────────────────────────────────

async def collect_all() -> List[Dict[str, Any]]:
    """TOUS les articles des flux, sans plafond ni dédoublonnage.

    get_macro_news rend les dix meilleurs, ce qui convient à un bandeau
    d'actualité et ne convient pas du tout à un moteur de croisement : on ne
    peut pas mesurer combien de rédactions couvrent un fait si on n'en voit
    qu'une sur sept.

    Le dédoublonnage par titre est également écarté ici, et c'est le point
    important : DEUX ARTICLES QUASI IDENTIQUES DE DEUX RÉDACTIONS SONT
    EXACTEMENT CE QU'ON CHERCHE. Les écarter, c'est jeter la confirmation
    croisée avant de l'avoir mesurée. Le regroupement en événements s'en
    charge ensuite, en gardant trace de qui a publié quoi.
    """
    async with httpx.AsyncClient(
        headers=ENTETES,
        timeout=12,
    ) as session:
        results = await asyncio.gather(
            *[_fetch_feed(session, feed) for feed in RSS_FEEDS],
            return_exceptions=True,
        )

    out: List[Dict] = []
    for batch in results:
        if isinstance(batch, Exception):
            continue
        out.extend(batch)
    logger.info("collect_all: %d articles depuis %d flux", len(out), len(RSS_FEEDS))
    return out


async def get_macro_news(max_items: int = 10) -> List[Dict[str, Any]]:
    """
    Fetch and rank macro/financial/geopolitical news from free RSS feeds.
    Returns up to max_items articles sorted by impact (high first).
    """
    async with httpx.AsyncClient(
        headers=ENTETES,
        timeout=12,
    ) as session:
        results = await asyncio.gather(
            *[_fetch_feed(session, feed) for feed in RSS_FEEDS],
            return_exceptions=True,
        )

    all_articles: List[Dict] = []
    seen: set = set()

    for batch in results:
        if isinstance(batch, Exception):
            continue
        for article in batch:
            key = article["title"][:60].lower()
            if key not in seen:
                seen.add(key)
                all_articles.append(article)

    # Sort: high → medium → low; within same impact keep geopolitics first
    cat_order = {"geopolitics": 0, "forex": 1, "markets": 2, "business": 3, "general": 4}
    impact_order = {"high": 0, "medium": 1, "low": 2}
    all_articles.sort(key=lambda x: (impact_order.get(x["impact"], 2), cat_order.get(x.get("category", "general"), 4)))

    logger.info("News fetch: %d total articles, %d high-impact",
                len(all_articles),
                sum(1 for a in all_articles if a["impact"] == "high"))

    return all_articles[:max_items]


# ─── Les titres du matin ──────────────────────────────────────────────────────

# Cent vingt : un jour ordinaire tient en entier. À quarante, les titres de la veille au soir, ceux de Wall Street,
# avaient déjà disparu à midi.
TITRES_MAX = 120
AGE_MAX = timedelta(hours=36)
# Une horloge en avance est tolérée un peu ; au-delà, la date ne veut rien dire.
AVANCE_MAX = timedelta(minutes=30)
TAILLE_MAX = 3_000_000
_ESPACES_DE_NOMS = ("", "{http://www.w3.org/2005/Atom}", "{http://purl.org/rss/1.0/}",
                    "{http://purl.org/dc/elements/1.1/}")


def lire_date(brut: str) -> datetime | None:
    """La date d'un flux, en temps universel : la forme du courrier (RSS) ou ISO (Atom).
    Sans fuseau, elle est déjà en temps universel (Investing.com, vérifié). Illisible : None."""
    brut = (brut or "").strip()
    if not brut:
        return None
    d = None
    try:
        d = parsedate_to_datetime(brut)
    except (TypeError, ValueError, IndexError):
        try:
            d = datetime.fromisoformat(brut.replace("Z", "+00:00"))
        except ValueError:
            return None
    try:
        return (d if d.tzinfo else d.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)
    except (OverflowError, ValueError):
        return None


def _balise(entree, *noms: str) -> str:
    for nom in noms:
        for ns in _ESPACES_DE_NOMS:
            for el in entree.findall(ns + nom):
                # Atom donne plusieurs liens : seul celui de l'article compte.
                if el.get("rel") not in (None, "alternate"):
                    continue
                t = "".join(el.itertext()).strip() or (el.get("href") or "").strip()
                if t:
                    return t
    return ""


def _texte_simple(brut: str) -> str:
    """Un titre sans balise ni entité, sur une ligne. Deux passes : certains flux échappent deux fois."""
    t = html.unescape(html.unescape(brut or ""))
    t = re.sub(r"\s+", " ", re.sub(r"</?[a-zA-Z][^<>]*(?:>|$)", " ", t))
    # Le robot d'une rédaction pose le nom d'une société au milieu d'un mot : « raPPR (ex Pinault Printemps)ocher ».
    t = re.sub(r"(?<=[a-zà-ÿ])([A-Z]{2,6}) \([^()]{2,40}\)(?=[a-zà-ÿ])", lambda m: m[1].lower(), t)
    # Les caractères invisibles : certains retournent le sens de lecture du titre à l'écran.
    return "".join(c for c in t if unicodedata.category(c) not in ("Cc", "Cf", "Co", "Cs")).strip()


def _maison(adresse: str) -> str:
    """Le domaine d'une rédaction : « www.lemonde.fr » et « abonnes.lemonde.fr » sont chez « lemonde.fr »."""
    return ".".join((urlsplit(adresse).hostname or "").split(".")[-2:])


def _lien_sur(brut: str, maison: str = "") -> str:
    """Le lien s'il est en https, complet et sans piège ; sinon rien. `maison` : le domaine de la rédaction, le seul où
    un titre signé d'elle peut mener."""
    lien = (brut or "").strip()
    if len(lien) > 800 or re.search(r"[\s\"'<>\\\x00-\x1f]", lien) or any(unicodedata.category(c) == "Cf" for c in lien):
        return ""
    try:
        u = urlsplit(lien)
        if u.scheme.lower() != "https" or not u.hostname or u.username or u.password or u.port not in (None, 443):
            return ""
        if maison and u.hostname != maison and not u.hostname.endswith("." + maison):
            return ""
    except ValueError:
        return ""
    return u._replace(fragment="").geturl()


def lire_flux(contenu: bytes, source: str, maison: str = "") -> List[Dict[str, Any]]:
    """Les titres datés d'un flux. Sans date lisible, sans titre ou sans lien https : écarté."""
    import xml.etree.ElementTree as ET
    # Un flux de presse ne déclare jamais d'entités à lui ; un fichier piégé, si.
    if len(contenu) > TAILLE_MAX or b"<!ENTITY" in contenu:
        raise ValueError("flux refusé")
    racine = ET.fromstring(contenu.strip())
    sortie = []
    for ns in _ESPACES_DE_NOMS[:3]:
        for e in racine.iter(ns + ("entry" if "Atom" in ns else "item")):
            titre = _texte_simple(_balise(e, "title"))
            quand = lire_date(_balise(e, "pubDate", "date", "published", "updated"))
            lien = _lien_sur(_balise(e, "link"), maison)
            if not titre or not quand or not lien:
                continue
            if len(titre) > 240:
                titre = titre[:240].rsplit(" ", 1)[0] + "…"
            sortie.append({"id": hashlib.sha256(lien.encode()).hexdigest()[:16], "titre": titre,
                           "source": source, "langue": "fr", "heure": quand.isoformat(), "lien": lien})
    return sortie


def _cle_titre(titre: str) -> str:
    return re.sub(r"[\W_]+", " ", titre.lower()).strip()


def trier_titres(titres: List[Dict[str, Any]], maintenant: datetime | None = None) -> List[Dict[str, Any]]:
    """Moins de 36 heures, les plus récents d'abord, sans doublon (même lien ou même titre), TITRES_MAX au plus."""
    maintenant = maintenant or datetime.now(timezone.utc)
    liens, noms, sortie = set(), set(), []
    for t in sorted(titres, key=lambda x: (x["heure"], x["id"]), reverse=True):
        age = maintenant - datetime.fromisoformat(t["heure"])
        cle = _cle_titre(t["titre"])
        if age >= AGE_MAX or age < -AVANCE_MAX or t["lien"] in liens or cle in noms:
            continue
        liens.add(t["lien"])
        noms.add(cle)
        sortie.append(t)
        if len(sortie) == TITRES_MAX:
            break
    return sortie


async def _telecharger(session: httpx.AsyncClient, url: str) -> bytes:
    r = await session.get(url, timeout=8, follow_redirects=True)
    r.raise_for_status()
    return r.content


async def titres_du_matin() -> List[Dict[str, Any]] | None:
    """Tous les titres français datés, non triés. None si aucun flux n'a répondu."""
    async def un(session, flux):
        try:
            return lire_flux(await _telecharger(session, flux["url"]), flux["name"], _maison(flux["url"]))
        except Exception as e:
            logger.warning("Presse du matin, %s muet : %s", flux["url"], type(e).__name__)
            return None

    async with httpx.AsyncClient(headers=ENTETES) as session:
        lots = await asyncio.gather(*[un(session, f) for f in FLUX_MATIN])
    if all(lot is None for lot in lots):
        return None
    return [t for lot in lots if lot for t in lot]
