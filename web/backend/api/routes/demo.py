"""La démo de l'accueil et les pages publiques par actif, sur les vrais cours.

Un visiteur sans compte voit la VRAIE analyse d'actifs choisis : le même
moteur que l'écran Analyse, en mode léger (sans actualité ni climat), traduit
pour une page publique. Deux usages :

  · la démo de l'accueil (components/landing/DemoSection.tsx), cinq actifs ;
  · les pages « l'analyse du jour » (app/actif/[slug]), une trentaine
    d'actifs parmi les plus recherchés, pour que Google amène des visiteurs.

Une liste fermée et pas un champ libre : la page est publique, chaque analyse
coûte des appels au fournisseur de cours.

Chaque analyse est gardée dix minutes. Passé ce délai, la page reçoit encore
l'ancienne pendant qu'une nouvelle se calcule : aucun visiteur n'attend le
moteur, sauf le tout premier après un redémarrage (et le serveur les prépare
au démarrage). Si le moteur échoue, la route le dit et la page garde son
exemple fixe (démo) ou l'annonce (page d'actif).
"""
from __future__ import annotations

import asyncio
import logging
import time
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, Request
from slowapi import Limiter
from starlette.requests import Request as _Requete

from ..limite import cle_client
from ..services import tableau
from ..temps import PARIS
from . import analysis
from ._fr import nombre_fr
from ._prices import fetch_ohlcv
from ._scoring import TIMEFRAME_FETCH, derive_signal
from ._seances import seance_ouverte
from .fiche_analyse import nom_de, repere_de
from .market import fiche_catalogue

logger = logging.getLogger(__name__)
router = APIRouter()
limiter = Limiter(key_func=cle_client)

# slug → (symbole, nom affiché, unité du cours, décimales, catégorie, présentation : « Tesla est … »)
_A = [
    # Les cinq de la démo de l'accueil, en tête.
    ("or", "GC=F", "Or", "$", 2, "Matières premières", "le métal refuge, analysé ici sur son contrat à terme en dollars l'once"),
    ("apple", "AAPL", "Apple", "$", 2, "Actions américaines", "le fabricant de l'iPhone et du Mac, l'une des plus grosses capitalisations au monde"),
    ("bitcoin", "BTC-USD", "Bitcoin", "$", 0, "Cryptomonnaies", "la première cryptomonnaie, qui cote sept jours sur sept, jour et nuit"),
    ("tesla", "TSLA", "Tesla", "$", 2, "Actions américaines", "le constructeur de voitures électriques d'Elon Musk, réputé pour ses fortes variations"),
    ("sp500", "^GSPC", "S&P 500", "pts", 2, "Indices", "l'indice des 500 plus grandes entreprises américaines"),
    # Actions françaises.
    ("lvmh", "MC.PA", "LVMH", "€", 2, "Actions françaises", "le numéro un mondial du luxe (Louis Vuitton, Dior, Moët Hennessy)"),
    ("totalenergies", "TTE.PA", "TotalEnergies", "€", 2, "Actions françaises", "le groupe pétrolier et gazier français, de plus en plus présent dans l'électricité"),
    ("airbus", "AIR.PA", "Airbus", "€", 2, "Actions françaises", "le constructeur d'avions européen"),
    ("bnp-paribas", "BNP.PA", "BNP Paribas", "€", 2, "Actions françaises", "la première banque de la zone euro"),
    ("loreal", "OR.PA", "L’Oréal", "€", 2, "Actions françaises", "le numéro un mondial des cosmétiques"),
    ("hermes", "RMS.PA", "Hermès", "€", 2, "Actions françaises", "une maison de luxe française, l'une des actions les plus chères de la cote"),
    ("societe-generale", "GLE.PA", "Société Générale", "€", 2, "Actions françaises", "l'une des grandes banques françaises"),
    ("sanofi", "SAN.PA", "Sanofi", "€", 2, "Actions françaises", "le premier laboratoire pharmaceutique français"),
    ("schneider-electric", "SU.PA", "Schneider Electric", "€", 2, "Actions françaises", "le spécialiste de la gestion de l'énergie et des automatismes"),
    ("renault", "RNO.PA", "Renault", "€", 2, "Actions françaises", "un constructeur automobile français"),
    ("orange", "ORA.PA", "Orange", "€", 2, "Actions françaises", "le premier opérateur de télécommunications français"),
    ("kering", "KER.PA", "Kering", "€", 2, "Actions françaises", "le groupe de luxe de Gucci et Saint Laurent"),
    ("danone", "BN.PA", "Danone", "€", 2, "Actions françaises", "un géant français de l'alimentation"),
    ("capgemini", "CAP.PA", "Capgemini", "€", 2, "Actions françaises", "une grande entreprise française de services informatiques"),
    # Actions américaines.
    ("nvidia", "NVDA", "Nvidia", "$", 2, "Actions américaines", "le concepteur de puces graphiques au cœur de l'intelligence artificielle"),
    ("microsoft", "MSFT", "Microsoft", "$", 2, "Actions américaines", "l'éditeur de Windows et d'Office, géant du cloud"),
    ("amazon", "AMZN", "Amazon", "$", 2, "Actions américaines", "le géant du commerce en ligne et du cloud"),
    ("alphabet", "GOOGL", "Google (Alphabet)", "$", 2, "Actions américaines", "la maison mère de Google et de YouTube"),
    ("meta", "META", "Meta (Facebook)", "$", 2, "Actions américaines", "la maison mère de Facebook, Instagram et WhatsApp"),
    # Cryptomonnaies.
    ("ethereum", "ETH-USD", "Ethereum", "$", 2, "Cryptomonnaies", "la deuxième cryptomonnaie, support de nombreuses applications"),
    ("solana", "SOL-USD", "Solana", "$", 2, "Cryptomonnaies", "une cryptomonnaie rapide et très volatile"),
    # Indices.
    ("cac40", "^FCHI", "CAC 40", "pts", 2, "Indices", "l'indice des 40 grandes entreprises de la Bourse de Paris"),
    ("nasdaq", "^IXIC", "Nasdaq", "pts", 2, "Indices", "l'indice des valeurs technologiques américaines"),
    # Matières premières et devises.
    ("petrole", "CL=F", "Pétrole WTI", "$", 2, "Matières premières", "le baril américain, analysé ici sur son contrat à terme"),
    ("argent", "SI=F", "Argent", "$", 2, "Matières premières", "un métal précieux, plus agité que l'or"),
    ("eur-usd", "EURUSD=X", "Euro/dollar", "", 4, "Devises", "la paire de devises la plus échangée au monde"),
]
ACTIFS = {a[0]: {"symbole": a[1], "nom": a[2], "unite": a[3], "dec": a[4], "categorie": a[5], "presentation": a[6]} for a in _A}
# Comment un actif se dit dans une phrase quand son nom ne suffit pas : le sujet, puis ce qu'on demande (« Faut-il … ? »).
_PHRASES = {
    "or": ("l'or", "acheter de l'or"), "argent": ("l'argent", "acheter de l'argent (le métal)"), "petrole": ("le pétrole WTI", "acheter du pétrole"),
    "bitcoin": ("le Bitcoin", "acheter du Bitcoin"), "ethereum": ("l'Ethereum", "acheter de l'Ethereum"), "solana": ("Solana", "acheter du Solana"),
    "sp500": ("le S&P 500", "investir sur le S&P 500"), "cac40": ("le CAC 40", "investir sur le CAC 40"), "nasdaq": ("le Nasdaq", "investir sur le Nasdaq"),
    "eur-usd": ("l'euro/dollar", "acheter l'euro contre le dollar"), "alphabet": ("Alphabet", "acheter Google"), "meta": ("Meta", "acheter Meta"),
}
# L'or en tête : c'est l'actif que les visiteurs connaissent le mieux, et
# celui qui attire. Il ouvre l'accueil (haut de page, démo, personnalisation).
DEMO = ("or", "apple", "bitcoin", "tesla", "sp500")
# Le nom sous lequel un symbole se lit sur les plateformes, quand il diffère
# du symbole de la source de cours. Affiché seulement ; le symbole, lui, reste
# celui que l'analyse et l'application comprennent.
AFFICHAGE = {"GC=F": "XAU/USD", "SI=F": "XAG/USD", "CL=F": "WTI", "EURUSD=X": "EUR/USD"}

FRAICHEUR = 600          # secondes avant de recalculer
VIEILLE = 3 * 3600       # une analyse que personne n'ouvre est refaite quand même : le premier visiteur n'attend pas
POINTS = 60              # séances dessinées
_cache: dict[str, tuple[float, dict]] = {}
_en_cours: dict[str, asyncio.Task] = {}

REGIMES = {"BULLISH": "Haussier", "BEARISH": "Baissier"}
SENS = {"BULLISH": "À la hausse", "BEARISH": "À la baisse"}


def _prix(v: float, unite: str, dec: int = 2) -> str:
    dec = 0 if v >= 10000 else dec
    return f"{nombre_fr(v, dec)} {unite}".strip()


def _tendance(a: dict) -> str:
    """La tendance de fond en un mot : celui de la liste, et de la première raison."""
    t = (a.get("factor_directions") or {}).get("trend", 0) or 0
    return "hausse" if t > 0.3 else "baisse" if t < -0.3 else "neutre"


def _raisons(a: dict) -> list[str]:
    f = a.get("factor_directions") or {}
    elan, flux = f.get("momentum", 0) or 0, f.get("flow", 0) or 0
    raisons = [
        {"hausse": "La tendance de fond est orientée à la hausse.", "baisse": "La tendance de fond est orientée à la baisse.",
         "neutre": "La tendance de fond n'est pas tranchée."}[_tendance(a)],
        "L'élan accompagne le mouvement." if elan > 0.3
        else "L'élan s'essouffle sur les dernières séances." if elan < -0.3
        else "L'élan est à l'arrêt : ni accélération, ni essoufflement.",
        "Les volumes confirment les dernières séances." if flux > 0.2
        else "Les volumes ne suivent pas le mouvement." if flux < -0.2
        else "Les volumes restent dans la moyenne.",
    ]
    # Le plan : ce qu'il manque se dit. « Les vérifications ne passent pas toutes » laissait chercher lesquelles.
    n, note = a.get("nimbo") or {}, float((a.get("score") or {}).get("total") or 50)
    if n.get("propose"):
        raisons.append("Le signal est assez net pour un plan d'exemple, " + ("à la vente" if n.get("sens") == "short" else "à l'achat")
                       + ", avec son stop et son objectif.")
    elif note >= 60:
        raisons.append("Pas de plan d'exemple aujourd'hui : l'objectif, le stop ou l'historique ne tient pas assez bien.")
    elif note >= 40:
        raisons.append("Pas de plan d'exemple aujourd'hui : le signal n'est pas assez net.")
    else:
        raisons.append("Pas de plan d'exemple aujourd'hui : le moteur n'en montre pas quand la note penche vers la baisse.")
    return raisons


def _direction(nimbo: dict) -> str:
    """Haussier ou Baissier quand toutes les vérifications passent, Neutre sinon."""
    if not nimbo.get("propose"):
        return "Neutre"
    return "Baissier" if nimbo.get("sens") == "short" else "Haussier"


def traduire(ident: str, a: dict, cloture: list[float], jours: list[str] | None = None) -> dict:
    """L'analyse complète, ramenée à ce qu'une page publique affiche. `jours` : la date de chaque clôture (AAAA-MM-JJ)."""
    fiche = ACTIFS[ident]
    symbole, nom, unite, dec = fiche["symbole"], fiche["nom"], fiche["unite"], fiche["dec"]
    score = a.get("score") or {}
    total = float(score.get("total") or 0)
    signal = derive_signal(total)
    nimbo = a.get("nimbo") or {}
    # La direction affichée suit le PLAN de Nord, pas le score seul : un
    # score de 62 sur un rebond, sous une tendance baissière et sans plan
    # proposé, s'affichait « Haussier » au-dessus de raisons qui disaient
    # l'inverse. Même règle que l'écran Analyse.
    sens = _direction(nimbo)
    pct = (a.get("volatility_context") or {}).get("percentile")
    f = a.get("factor_directions") or {}
    niveaux = a.get("levels") or {}
    lignes = [
        ("Facteur tendance", nombre_fr(f.get("trend"), 2, signe=True)),
        ("Facteur élan", nombre_fr(f.get("momentum"), 2, signe=True)),
        ("Facteur volumes", nombre_fr(f.get("flow"), 2, signe=True)),
        ("Volatilité (percentile)", f"{int(pct)}ᵉ" if pct is not None else "n.d."),
        ("RSI 14", nombre_fr(((a.get("indicators") or {}).get("rsi") or {}).get("value"), 1)),
        ("Régime du marché", REGIMES.get((a.get("market_context") or {}).get("regime"), "Neutre")),
        ("Support", _prix(niveaux["support"], unite, dec) if niveaux.get("support") else "n.d."),
        ("Résistance", _prix(niveaux["resistance"], unite, dec) if niveaux.get("resistance") else "n.d."),
        ("Plan proposé", ("À la vente" if nimbo.get("sens") == "short" else "À l'achat")
         if nimbo.get("propose") else "Aucun aujourd'hui"),
    ]
    return {
        "id": ident,
        "name": nom,
        "ticker": symbole,
        "affiche": AFFICHAGE.get(symbole, symbole),
        "price": _prix(float((a.get("price") or {}).get("current") or 0), unite, dec),
        "change": float((a.get("price") or {}).get("change") or 0),
        "direction": sens,
        "score": int(round(total)),
        "reasons": _raisons(a),
        "factors": [
            {"label": "Tendance", "value": int(score.get("trend") or 0)},
            {"label": "Momentum", "value": int(score.get("momentum") or 0)},
            {"label": "Volume", "value": int(score.get("volume") or 0)},
            {"label": "Volatilité", "value": int(pct) if pct is not None else 50},
        ],
        "tendance": _tendance(a),
        "risk": "n.d." if pct is None else "Faible" if pct < 33 else "Modérée" if pct < 66 else "Élevée",
        "advanced": [{"label": l, "value": v} for l, v in lignes],
        "series": [round(x, 4) for x in cloture],
        "jours": jours or [],
        "support": niveaux.get("support"),
        "resistance": niveaux.get("resistance"),
        "verdict": signal,
        # Pour les pages par actif.
        "categorie": fiche["categorie"],
        "presentation": fiche["presentation"],
        "dit": _PHRASES.get(ident, (nom, ""))[0],
        "question": _PHRASES.get(ident, ("", f"acheter {nom}"))[1],
        "performance": {k: (a.get("performance") or {}).get(k) for k in ("1w", "1m", "3m", "ytd")},
        "moyennes": {k: (a.get("indicators") or {}).get("ema", {}).get(k) for k in ("ema20", "ema50", "ema200")},
        "rsi": ((a.get("indicators") or {}).get("rsi") or {}).get("value"),
        "tendance_hebdo": SENS.get((a.get("higher_timeframe") or {}).get("trend"), "Sans direction nette"),
    }


async def _signes(symbole: str) -> str | None:
    """Les douze signes du score de Nord, les mêmes que sur la fiche et dans les listes ; lus tout de suite s'ils ne sont pas en mémoire.
    Sans eux, la page garde les phrases du moteur."""
    try:
        return (await asyncio.wait_for(tableau.des_signes([symbole]), timeout=12))["signes"].get(symbole)
    except Exception as e:
        logger.warning("signes %s non lus : %s", symbole, type(e).__name__)
        return None


def _au_present(donnees: dict) -> dict:
    """Une analyse se garde dix minutes et plus ; le score, lui, est celui que les autres pages montrent en ce moment."""
    x = tableau.quelques([donnees["ticker"]]).get(donnees["ticker"]) or {}
    return {**donnees, "signes": x["signes"]} if x.get("signes") else donnees


def _requete_legere() -> _Requete:
    # L'en-tête du scanner : la décision seule, et la proposition n'est pas
    # comptée dans le suivi de Nord (personne ne l'a ouverte).
    return _Requete({"type": "http", "method": "GET", "path": "/api/demo", "query_string": b"",
                     "headers": [(b"x-nimbo-scanner", b"1")], "client": ("127.0.0.1", 0)})


async def _calculer(ident: str) -> dict:
    symbole = ACTIFS[ident]["symbole"]
    signes = asyncio.ensure_future(_signes(symbole))
    a = await analysis.analyze_asset.__wrapped__(
        request=_requete_legere(), symbol=symbole, timeframe="1d", sl_atr=2.0, tp_atr=3.0,
        fund_weight=0.0, style="swing", risk_level=None, current_user=None)
    periode, intervalle, _ = TIMEFRAME_FETCH["1d"]
    hist = await fetch_ohlcv(symbole, period=periode, interval=intervalle)
    serie = hist["Close"].dropna().tail(POINTS)
    jours = [d.date().isoformat() for d in serie.index] if hasattr(serie.index, "tz") else []
    cloture = [float(x) for x in serie]
    # Le dernier point est la séance en cours : il porte le prix affiché en haut de la page, pas un relevé de tout à l'heure.
    if cloture and (prix := (a.get("price") or {}).get("current")):
        cloture[-1] = float(prix)
    donnees = traduire(ident, a, cloture, jours)
    fiche = fiche_catalogue(symbole)
    donnees |= {"signes": await signes, "monde": fiche["monde"], "repere": nom_de(repere_de(fiche)),
                "analyse_a": datetime.now(PARIS).isoformat(timespec="minutes")}
    _cache[ident] = (time.time(), donnees)
    return donnees


def _lancer(ident: str) -> asyncio.Task:
    tache = _en_cours.get(ident)
    if tache is None or tache.done():
        tache = asyncio.ensure_future(_calculer(ident))
        # Un recalcul lancé en arrière-plan peut échouer sans personne pour
        # l'attendre : l'erreur est notée, l'ancienne analyse reste servie.
        tache.add_done_callback(lambda t: t.cancelled() or not t.exception()
                                or logger.warning("démo %s : %s", ident, t.exception()))
        _en_cours[ident] = tache
    return tache


def _a_refaire(ident: str) -> bool:
    """Jamais faite, ou vieille de trois heures quand son marché cote (d'un jour quand il est fermé)."""
    age = time.time() - _cache.get(ident, (0, {}))[0]
    return age > (VIEILLE if seance_ouverte(ACTIFS[ident]["symbole"]) else 8 * VIEILLE)


async def prechauffer() -> None:
    """Au démarrage : les prix de la liste et la démo d'abord, puis les pages d'actif, une à une (sans saturer
    le fournisseur de cours), avant les premiers visiteurs. Ensuite, celles que personne n'a ouvertes depuis longtemps."""
    await asyncio.sleep(30)
    try:
        await tableau.preparer([f["symbole"] for f in ACTIFS.values()])
    except Exception as e:
        logger.warning("prix des pages publiques non préparés : %s", e)
    while True:
        for ident in [i for i in DEMO + tuple(i for i in ACTIFS if i not in DEMO) if _a_refaire(i)]:
            try:
                await _lancer(ident)
            except Exception as e:
                logger.warning("analyse publique %s non préparée : %s", ident, e)
            await asyncio.sleep(2)
        await asyncio.sleep(1800)


def _resume(ident: str, x: dict | None) -> dict:
    """Ce que la liste montre d'un actif : son prix, sa dernière séance, ses signes. Ce qui n'est pas encore lu n'y est pas."""
    if not x:
        return {}
    f = ACTIFS[ident]
    return {"prix": _prix(x["prix"], f["unite"], f["dec"]), "jour": x["jour"],
            "seance": datetime.fromtimestamp(x["seance"] / 1000, timezone.utc).date().isoformat(),
            **({"signes": x["signes"]} if x.get("signes") else {})}


@router.get("")
@limiter.limit("60/minute")
async def liste(request: Request):
    """Les actifs publics, pour la page d'index (avec leur prix) et le plan du site. Tout est déjà en mémoire : aucun appel."""
    lignes = tableau.quelques([f["symbole"] for f in ACTIFS.values()])
    return [{"id": i, "nom": f["nom"], "symbole": f["symbole"], "categorie": f["categorie"],
             "demo": i in DEMO, **_resume(i, lignes.get(f["symbole"]))} for i, f in ACTIFS.items()]


@router.get("/{ident}")
@limiter.limit("40/minute")
async def demo(request: Request, ident: str):
    if ident not in ACTIFS:
        raise HTTPException(status_code=404, detail="Actif absent des pages publiques")
    garde = _cache.get(ident)
    if garde:
        if time.time() - garde[0] > FRAICHEUR:
            _lancer(ident)       # la suivante sera fraîche
        return _au_present(garde[1])
    try:
        return await asyncio.wait_for(asyncio.shield(_lancer(ident)), timeout=25)
    except Exception as e:
        logger.warning("démo %s indisponible : %s", ident, e)
        raise HTTPException(status_code=503, detail="Analyse indisponible pour le moment")
