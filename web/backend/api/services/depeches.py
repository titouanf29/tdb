"""Les nouvelles d'un seul actif, en français : un titre, sa source, son heure, son lien.

Le scanner les demande pour les premiers de sa liste. La page s'en sert pour
comprendre ce qui se passe (facade/espace/lecteur.js) et le dit avec ses
propres mots, à côté de la source, de l'heure et du lien.

Un seul cache pour tout le monde, un quart d'heure par actif. Six lectures à la
fois, jamais deux pour le même actif. Une source muette se distingue d'un actif
dont personne ne parle : dans le premier cas l'actif manque à la réponse, dans
le second sa liste est vide, et l'écran le dit autrement.
"""
from __future__ import annotations

import asyncio
import html
import logging
import re
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import suppress
from datetime import datetime, timedelta, timezone

from .news_fetcher import sans_code

logger = logging.getLogger(__name__)

DUREE = 900         # un quart d'heure
APRES_PANNE = 120   # muette : on retente deux minutes plus tard
ATTENTE = 8.0       # secondes : au-delà, on répond avec ce que l'on a, la lecture finit derrière
MAX = 12            # actifs par demande
PAR_ACTIF = 10      # titres gardés, les plus récents
AGE = timedelta(days=6)

_POOL = ThreadPoolExecutor(max_workers=6, thread_name_prefix="depeches")
_gardees: dict[str, dict] = {}              # symbole : {titres (None tant que rien n'est venu), jusqu_a}
_en_route: dict[str, asyncio.Task] = {}
_dit = {"a": -1e12}                         # la dernière panne écrite au journal

# L'édition française laisse passer quelques titres anglais : lus comme du français, ils diraient n'importe quoi.
_FRANCAIS = re.compile(
    r"\b(?:le|la|les|l|du|des|d|un|une|et|à|au|aux|pour|sur|dans|par|que|qui|est|sont|son|sa|ses|avec|plus|selon|après"
    r"|avant|entre|face|vers|chez|sous|contre|malgré|annonce|baisse|hausse|bourse|résultats?|milliards?)\b|[éèêëàâçùûôîïœ]", re.I)
_ANGLAIS = re.compile(
    r"\b(?:the|to|of|and|for|is|are|with|its|by|after|over|from|at|will|stock|shares?|why|how|what|this|be|has|have"
    r"|amid|says?|you|quarter|results|call|as)\b", re.I)


def _en_francais(titre: str) -> bool:
    n = len(_FRANCAIS.findall(titre))
    return n > 0 and n >= len(_ANGLAIS.findall(titre))


def _demander(symbole: str) -> list[dict]:
    """Les articles que Yahoo range sous cet actif, dans son édition française, du plus récent au plus ancien.

    yfinance sait les demander, mais la langue y est un réglage de tout le programme : la changer ici changerait
    aussi les cours. On refait donc la même demande, en français. Si la bibliothèque change, l'import échoue et la
    source passe pour muette : rien d'autre ne s'arrête.
    """
    from yfinance.base import _NEWS_GRAPHQL_QUERY_, _NEWS_GRAPHQL_URL_
    from yfinance.data import YfData

    liste = "list=finance-FR-fr-FR-ticker-news"
    corps = {
        "operationName": "FinanceTickerListNews",
        "query": _NEWS_GRAPHQL_QUERY_,
        "variables": {
            "clientContext": {"device": "desktop", "lang": "fr-FR", "region": "FR", "site": "finance"},
            "gqlContext": [{"listAlias": liste}],
            "imageResize": [],
            "listInput": {
                "disableDedupe": False, "enableBlockedContent": False, "enableQueryTimeLicenseCheck": True,
                "filterClientContext": False, "getFullList": True,
                "queryVariables": {"tickerSymbol": [symbole]}, "slug": liste,
            },
            "mlRecsInput": {
                "count": 200, "instance": "FINANCE",
                "rankInput": {"financeQuoteNewsV2": {
                    "aboutnessWeight": 0, "boostDurationHours": 16, "halfLifeHours": 24, "recencyWeight": 1,
                    "tickerSymbol": [symbole]}},
            },
            "mlRecsFirst": 14, "after": None,
        },
    }
    r = YfData().post(_NEWS_GRAPHQL_URL_, body=corps, headers={"x-yahoo-cg-client-name": "finance"}, timeout=6)
    flux = r.json()["data"]["lightyearList"]["main"]
    l = [(e.get("node") or {}).get("asset") for e in flux["edges"]]  # pas de liste : c'est une panne, pas un silence
    if l and not any(l):
        raise ValueError("articles vides")
    return [a for a in l if a]


def _article(a: dict) -> dict | None:
    """Un titre daté, français, avec un lien sûr : sinon rien."""
    plus = a.get("contentAttributes") or {}
    titre = " ".join(sans_code(html.unescape(str(a.get("title") or ""))).split())[:240]
    lien = str(plus.get("canonicalUrl") or plus.get("clickthroughUrl") or a.get("url") or "")
    heure = plus.get("publishTime") or plus.get("displayTime") or a.get("displayTime")
    source = " ".join(str((plus.get("provider") or a.get("provider") or {}).get("displayName") or "").split())[:60]
    if not titre or not source or not lien.startswith("https://") or not _en_francais(titre):
        return None
    try:
        quand = datetime.fromisoformat(str(heure).replace("Z", "+00:00"))
    except ValueError:
        return None
    if quand.tzinfo is None:
        quand = quand.replace(tzinfo=timezone.utc)
    x = {"id": str(a.get("id") or lien)[:80], "titre": titre, "source": source, "lien": lien[:600],
         "heure": quand.astimezone(timezone.utc).isoformat()}
    return {k: v.encode("utf-8", "ignore").decode() for k, v in x.items()}  # un signe coupé en deux ne s'écrirait pas


def _trier(articles: list[dict]) -> list[dict]:
    """Les plus récents d'abord, de moins de six jours, chacun une seule fois."""
    maintenant, vus, l = datetime.now(timezone.utc), set(), []
    for x in sorted(articles, key=lambda x: x["heure"], reverse=True):
        age, cle = maintenant - datetime.fromisoformat(x["heure"]), re.sub(r"\W+", "", x["titre"].lower())
        if cle in vus or age > AGE or age < timedelta(minutes=-10):
            continue
        vus.add(cle)
        l.append(x)
    return l[:PAR_ACTIF]


def _lire(symbole: str) -> list[dict]:
    l = []
    for a in _demander(symbole):
        with suppress(AttributeError, TypeError, ValueError, OverflowError):  # un article mal formé ne cache pas les autres
            if x := _article(a):
                l.append(x)
    return _trier(l)


async def _relire(symbole: str) -> None:
    try:
        titres = await asyncio.get_running_loop().run_in_executor(_POOL, _lire, symbole)
    except Exception as e:
        # On garde ce qu'on avait, tant que c'est récent : un titre d'hier reste vrai. Sans titre, on ne sait plus rien de lui.
        titres, maintenant = None, time.monotonic()
        if maintenant - _dit["a"] > 3600:
            _dit["a"] = maintenant
            logger.warning("Nouvelles par actif : la source ne répond pas (%s)", type(e).__name__)
    avant = _gardees.get(symbole) or {}
    _gardees[symbole] = {"titres": _trier(avant.get("titres") or []) or None if titres is None else titres,
                         "jusqu_a": time.monotonic() + (APRES_PANNE if titres is None else DUREE)}


def _lancer(symbole: str) -> asyncio.Task:
    """Une seule lecture à la fois par actif, partagée par tous ceux qui l'attendent."""
    t = _en_route.get(symbole)
    if t is None or t.done() or t.get_loop() is not asyncio.get_running_loop():
        t = _en_route[symbole] = asyncio.create_task(_relire(symbole))
    return t


async def des_actifs(symboles: list[str]) -> dict[str, list[dict]]:
    """Les titres récents de ces actifs. Celui dont la source n'a rien pu dire manque à la réponse."""
    from ..routes.market import catalogue_actifs
    connus = {a["symbol"] for a in catalogue_actifs()}
    l = [s for s in dict.fromkeys(symboles) if s in connus][:MAX]
    maintenant = time.monotonic()
    if vieux := [_lancer(s) for s in l if maintenant >= (_gardees.get(s) or {}).get("jusqu_a", 0.0)]:
        await asyncio.wait(vieux, timeout=ATTENTE)
    return {s: _trier(x["titres"]) for s in l if (x := _gardees.get(s)) and x["titres"] is not None}
