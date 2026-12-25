"""
GET /api/market/fiche/{symbol} : le dossier d'analyse d'un actif, en faits.

Trois étages, du plus sûr au plus fragile. Les calculs sur les bougies
(services/dossier_actif.py), toujours là. La note du moteur, refaite avec les
mêmes portes que la page d'analyse. Et ce que d'autres savent (comptes de
l'entreprise, rendez-vous) : attendu deux secondes au plus, puis `attend` dit
ce qui manque encore, et la page repasse le chercher.

Le dossier est le même pour tout le monde : calculé une fois, gardé tant que
les bougies n'ont pas été relues. Rien de personnel n'y entre.
"""
from __future__ import annotations

import asyncio
import json
import logging
import time
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from slowapi import Limiter

from ..limite import cle_client
from ..services import dossier_actif
from ._evenements import _a_une_publication, _prochaine_publication_sync, pendant_le_plan
from ._figures import appliquer_figures
from ._market_context import apply_context_gate, benchmark_for, compute_market_context
from ._qualite import controle
from ._scoring import (ENGINE_VERSION, EXTENSION_POIDS, apply_htf_gate, compute_score, derniere_bougie_en_cours, extension_validee,
                       htf_from_primary, htf_trend, jours_par_bougie)
from ._seances import cadran_du_jour, horaire_de, jour_de_seance, retard_annonce
from .auth import get_current_user

logger = logging.getLogger(__name__)
router = APIRouter()
limiter = Limiter(key_func=cle_client)

GARDE = 300.0          # secondes ; les bougies d'un jour sont relues à ce rythme-là
GARDE_PARTIEL = 4.0    # un dossier à qui il manque un morceau se redemande vite
PATIENCE = 2.0
_DOSSIERS: dict[str, tuple[float, bytes]] = {}
_EN_VOL: dict[str, asyncio.Task] = {}
_MAX = 400

# À quoi un actif se compare. Dans la même devise autant que possible : contre
# un indice d'ailleurs, on mesurerait surtout le taux de change.
_REPERE_PLACE = {"Paris": "^FCHI", "Francfort": "^GDAXI", "Londres": "^FTSE", "Amsterdam": "^AEX", "Bruxelles": "^BFX",
                 "Madrid": "^IBEX", "Milan": "FTSEMIB.MI", "Zurich": "^SSMI", "New York": "^GSPC", "Tokyo": "^N225",
                 "Hong Kong": "^HSI", "Séoul": "^KS11", "Mumbai": "^BSESN", "Shanghai": "000001.SS"}
_DOLLAR = "DX-Y.NYB"
# Ces fonds sont l'indice : les comparer à lui ne dirait rien.
_COPIES = {"SPY", "VOO", "IVV"}


def repere_de(fiche: dict) -> str | None:
    s, classe = fiche["symbol"], fiche["classe"]
    if classe == "devise" or s in _COPIES or s in ("^VIX", "^GSPC"):
        return None
    if classe == "crypto":
        return "^GSPC" if s == "BTC-USD" else "BTC-USD"
    if classe == "matiere":
        return "GC=F" if s in ("SI=F", "PL=F", "PA=F") else _DOLLAR
    r = _REPERE_PLACE.get(fiche["place"], "^STOXX50E" if fiche["monde"] == "europe" else None)
    if classe == "indice":
        r = "^GSPC" if fiche["place"] == "New York" else "^STOXX50E" if fiche["monde"] == "europe" else None
    return None if r == s else r


def nom_de(symbol: str | None) -> str | None:
    from .market import SYMBOL_NAMES
    return None if symbol is None else "Indice dollar" if symbol == _DOLLAR else SYMBOL_NAMES.get(symbol, symbol)


# ── La note du moteur ────────────────────────────────────────────────────────

_POIDS = {"technique": 30, "tendance": 25, "volume": 20, "elan": 20, "stabilite": 5}   # _scoring.compute_score


def _deux_ans(df):
    """Les bougies que lit la page d'analyse en journalier : deux ans."""
    return df[df.index >= df.index[-1] - timedelta(days=731)]


def note_moteur(df, repere_df, repere: str | None, prix: float | None) -> dict | None:
    """La note de la page d'analyse en journalier, porte après porte (analysis.analyze_asset, mêmes appels).

    Le score brut, puis ce que chaque porte lui ajoute ou lui retire : l'écran
    doit pouvoir dire d'où vient le chiffre."""
    h = _deux_ans(df)
    if len(h) < 60:
        return None
    S = compute_score(h["High"], h["Low"], h["Close"], h["Volume"], current_price=prix or float(h["Close"].dropna().iloc[-1]),
                      partial_last=derniere_bougie_en_cours(h, "1d"), extension=extension_validee("1d"),
                      jours_par_bougie=jours_par_bougie(h, "1d"))
    brut = note = S["final_score"]
    fond = regime = None
    htf = htf_from_primary(h, "1d")
    if htf:
        fond = htf_trend(htf[1])
        note, *_ = apply_htf_gate(note, fond, htf[0])
    apres_fond = note
    if repere is not None and repere_df is not None and not repere_df.empty:
        contexte = compute_market_context(h["Close"], _deux_ans(repere_df)["Close"], repere)
        regime = (contexte or {}).get("regime")
        note, *_ = apply_context_gate(note, contexte)
    apres_marche = note
    note, *_ = appliquer_figures(note, h, "1d", S["current_price"])
    n = dossier_actif._n
    # L'écart à la moyenne de 200 jours pèse plus que tout le reste : le taire ferait
    # mentir les cinq autres, dont la somme ne donnerait pas la note.
    part = EXTENSION_POIDS if S.get("extension_score") is not None else 0
    return {
        "version": ENGINE_VERSION, "unite": "jour", "note": int(round(note)), "brut": int(round(brut)),
        "composantes": {"technique": S["technical_score"], "tendance": S["trend_score"], "volume": S["volume_score"],
                        "elan": S["momentum_score"], "stabilite": S["volatility_score"],
                        **({"etirement": S["extension_score"]} if part else {})},
        "poids": {k: n(p * (1 - part), 1) for k, p in _POIDS.items()} | ({"etirement": n(part * 100, 0)} if part else {}),
        "etirement": n(S["extension_atr"], 1), "accord": n(S["factor_agreement"], 0),
        "portes": {"fond": n(apres_fond - brut, 1), "marche": n(apres_marche - apres_fond, 1), "figures": n(note - apres_marche, 1)},
        "fond": {"BULLISH": "hausse", "BEARISH": "baisse", "NEUTRAL": "plat"}.get(str(fond)),
        "marche": {"BULL": "hausse", "BEAR": "baisse", "NEUTRAL": "plat"}.get(str(regime)), "repere": nom_de(repere),
    }


# ── L'entreprise ─────────────────────────────────────────────────────────────

def _iso(ts) -> str | None:
    try:
        return datetime.fromtimestamp(float(ts), tz=timezone.utc).date().isoformat() if ts else None
    except (TypeError, ValueError, OverflowError, OSError):
        return None


def entreprise(info: dict) -> dict | None:
    """Ce qu'elle gagne et ce qu'elle vaut, sur douze mois. Aucun avis d'analyste, aucun objectif de cours."""
    from .analysis import _rendement_fraction
    n = dossier_actif._n
    pc = lambda k: None if info.get(k) is None or n(info[k]) is None else n(float(info[k]) * 100, 1)   # noqa: E731
    r = _rendement_fraction(info.get("dividendYield"))
    ca, benefice, ratio = n(info.get("totalRevenue"), 0), n(info.get("netIncomeToCommon"), 0), n(info.get("trailingPE"), 1)
    out = {
        "vaut": n(info.get("marketCap"), 0), "devise": (info.get("currency") or "").replace("GBp", "GBP") or None,
        "ventes": ca, "benefice": benefice, "devise_comptes": info.get("financialCurrency"),
        "per": ratio if ratio and ratio > 0 else None, "marge": pc("profitMargins"),
        "croissance_ventes": pc("revenueGrowth"), "croissance_benefice": pc("earningsGrowth"), "roe": pc("returnOnEquity"),
        "dette_sur_fonds": n(info.get("debtToEquity"), 0), "prix_sur_fonds": n(info.get("priceToBook"), 1),
        "dividende": n(r * 100, 2) if r else None, "beta": n(info.get("beta"), 2),
        "arretes_au": _iso(info.get("mostRecentQuarter")),
    }
    return out if out["vaut"] or out["ventes"] else None


# ── Les rendez-vous ──────────────────────────────────────────────────────────

_DEVISES_SUIVIES = {"USD", "EUR", "GBP", "JPY", "CHF", "CNY"}


def _devises(fiche: dict) -> set[str]:
    s = fiche["symbol"]
    if fiche["classe"] == "devise":
        return {s[:3], s[3:6]} & _DEVISES_SUIVIES if len(s) == 8 else {"USD", s[:3]} & _DEVISES_SUIVIES
    return {fiche["devise"]} & _DEVISES_SUIVIES


async def rendez_vous(fiche: dict, info: dict | None) -> list[dict]:
    """Ce qui est daté et qui le concerne : ses résultats, son dividende, les grandes annonces de sa monnaie."""
    from ..services.macro import calendrier
    from ..services.macro.libelles import presenter
    s, ici, out = fiche["symbol"], datetime.now(timezone.utc), []

    def dans(d: datetime) -> int:
        return max(0, (d.date() - ici.date()).days)

    if fiche["classe"] == "action" and _a_une_publication(s):
        d = await asyncio.get_running_loop().run_in_executor(None, _prochaine_publication_sync, s, info)
        if d and dans(d) <= 120:
            out.append({"genre": "resultats", "titre": None, "quand": d.date().isoformat(), "jours": dans(d), "heure": None,
                        # Beaucoup de dates sont déduites des années d'avant : la page dit « vers le ».
                        "estime": (info or {}).get("isEarningsDateEstimate") is not False})
        ex = _iso((info or {}).get("exDividendDate"))
        if ex and ici.date().isoformat() <= ex:
            d = datetime.fromisoformat(ex).replace(tzinfo=timezone.utc)
            out.append({"genre": "dividende", "titre": None, "quand": ex, "jours": dans(d), "heure": None})
    vus = set()
    for m in (await pendant_le_plan(s, "3d", info=info, nom=fiche["nom"]))["macro"]:
        if m["dans_jours"] > 45:
            continue
        vus.add(m["banque"])
        out.append({"genre": "decision", "titre": m["titre"], "quand": m["quand"][:10], "jours": m["dans_jours"],
                    "heure": m["quand"][11:16] if m["quand"][11:16] != "00:00" else None})
    devises = _devises(fiche)
    if devises:
        for e in await calendrier.evenements(ici, ici + timedelta(days=8), devises=devises, importance_min="High"):
            v = presenter(e)
            if e.get("importance") == "Holiday" or (v["banque"] in vus and str(v["famille"]).endswith("_DECISION")):
                continue
            q = datetime.fromisoformat(v["quand"])
            out.append({"genre": "annonce", "titre": v["titre"], "quand": v["quand"][:10], "jours": dans(q),
                        "heure": None if v["heure"] == "journée" else v["heure"]})
    clair, garde = set(), []
    for x in sorted(out, key=lambda x: (x["quand"], x["heure"] or "")):
        if (x["titre"], x["genre"], x["quand"]) not in clair:      # deux chiffres du même rapport, une ligne
            clair.add((x["titre"], x["genre"], x["quand"]))
            garde.append(x)
    return garde[:8]


# ── Le tout ──────────────────────────────────────────────────────────────────

def en_cours(symbol: str, dernier: int, ici: datetime | None = None) -> bool:
    """La dernière bougie appartient à une séance qui n'est pas finie, retard des cours compris."""
    ici, jour = ici or datetime.now(timezone.utc), datetime.fromtimestamp(dernier / 1000, tz=timezone.utc)
    horaire, minutes = horaire_de(symbol), 24 * 60
    fuseau = ZoneInfo(cadran_du_jour(symbol)[0])
    if horaire is not None and not symbol.upper().endswith("=X"):
        minutes = horaire.seances[-1][1] + retard_annonce(symbol)
    return ici < datetime(jour.year, jour.month, jour.day, tzinfo=fuseau) + timedelta(minutes=minutes)


def _calculs(df, repere_df, repere, note_repere, note_df, fiche: dict, vif: dict | None) -> dict:
    from .market import bougies
    b = bougies(df, fiche["symbol"], "1d")
    if not b or len(b["c"]) < 30:
        return {}
    prix = (vif or {}).get("price")
    # La bougie du jour, telle que la page la date (market.get_prices).
    jour = jour_de_seance(fiche["symbol"], datetime.now(timezone.utc))
    b, point = dossier_actif.avec_prix(b, prix, int(datetime(jour.year, jour.month, jour.day, tzinfo=timezone.utc).timestamp() * 1000))
    out = dossier_actif.calculer(b, fiche, bougies(repere_df, repere, "1d") if repere_df is not None else None,
                                 point or en_cours(fiche["symbol"], b["t"][-1]))
    if out["force"]:
        out["force"]["repere"] = {"symbol": repere, "nom": nom_de(repere)}
    try:
        out["note"] = note_moteur(df, note_df, note_repere, None if fiche["symbol"].endswith("=F") else prix)
    except Exception as e:
        logger.warning("note du moteur impossible pour %s : %s", fiche["symbol"], e)
        out["note"] = None
    q = controle(df, fiche["symbol"])
    out["qualite"] = {"source": df.attrs.get("source") or "yahoo", "retard": retard_annonce(fiche["symbol"]),
                      "niveau": q["niveau"] if q else None, "douteuses": q["incoherentes"] + q["nulles"] + q["pics"] if q else None,
                      "trous": out.pop("trous")}
    return out


async def _borne(tache, defaut):
    """(valeur, arrivé ?). Ce qui traîne continue sans nous et remplit son cache."""
    try:
        return await asyncio.wait_for(asyncio.shield(tache), PATIENCE), True
    except asyncio.TimeoutError:
        tache.add_done_callback(lambda t: t.cancelled() or t.exception())
        return defaut, False
    except Exception as e:
        logger.info("dossier : un complément a échoué : %s", type(e).__name__)
        return defaut, True


async def composer(fiche: dict) -> dict:
    from ._prices import fetch_prices, series_ohlcv
    from .analysis import _fetch_ticker_info_sync
    s, boucle = fiche["symbol"], asyncio.get_running_loop()
    repere, moteur = repere_de(fiche), benchmark_for(s)

    async def savoir():
        info = {}
        if fiche["classe"] == "action":
            _, info = await boucle.run_in_executor(None, _fetch_ticker_info_sync, s)
        return info or {}

    async def agenda(infos):
        return await rendez_vous(fiche, await infos)

    infos = asyncio.ensure_future(savoir())
    dates = asyncio.ensure_future(agenda(asyncio.shield(infos)))
    vif = asyncio.ensure_future(fetch_prices([s]))
    frames = await series_ohlcv(list(dict.fromkeys(x for x in (s, repere, moteur) if x)), "10y", "1d")
    df = frames.get(s)
    if df is None or df.empty:
        for t in (infos, dates, vif):
            t.cancel()
        return {}
    direct, _ = await _borne(vif, {})
    faits = await boucle.run_in_executor(None, _calculs, df, frames.get(repere) if repere else None, repere, moteur,
                                         frames.get(moteur) if moteur else None, fiche, direct.get(s))
    if not faits:
        return {}
    (info, la), (rdv, su) = await asyncio.gather(_borne(infos, {}), _borne(dates, []))
    attend = [k for k, ok in (("entreprise", la), ("rendez_vous", su)) if not ok]
    return {"symbol": s, "nom": fiche["nom"], "classe": fiche["classe"], "monde": fiche["monde"],
            "echelle": fiche.get("echelle", 1), **faits,
            "entreprise": entreprise(info) if fiche["classe"] == "action" else None, "rendez_vous": rdv,
            "attend": attend, "calcule_a": datetime.now(timezone.utc).isoformat(timespec="seconds")}


async def _dossier(fiche: dict) -> bytes:
    d = await composer(fiche)
    if not d:
        return b""
    corps = json.dumps(d, ensure_ascii=False, separators=(",", ":"), allow_nan=False).encode()
    while len(_DOSSIERS) >= _MAX:
        _DOSSIERS.pop(next(iter(_DOSSIERS)))
    _DOSSIERS[fiche["symbol"]] = (time.monotonic() + (GARDE_PARTIEL if d["attend"] else GARDE), corps)
    return corps


@router.get("/fiche/{symbol}")
@limiter.limit("40/minute")
async def get_fiche(request: Request, symbol: str, current_user: dict = Depends(get_current_user)):
    """Le dossier d'analyse d'un actif du catalogue. 404 : inconnu, ou trop peu de cours pour en dire quelque chose."""
    from .market import _index_recherche, catalogue_actifs
    s = symbol.strip().upper()
    _index_recherche()
    fiche = next((a for a in catalogue_actifs() if a["symbol"] == s), None)
    if fiche is None:
        raise HTTPException(status_code=404, detail="Cet actif n’est pas sur le site.")
    garde = _DOSSIERS.get(s)
    corps = garde[1] if garde and garde[0] > time.monotonic() else None
    if corps is None:
        # Deux personnes sur la même page au même moment : un seul calcul.
        t = _EN_VOL.get(s)
        if t is None:
            t = _EN_VOL[s] = asyncio.ensure_future(_dossier(fiche))
            t.add_done_callback(lambda _t, k=s: _EN_VOL.pop(k, None))
        corps = await asyncio.shield(t)
    if not corps:
        raise HTTPException(status_code=404, detail="Trop peu de cours pour analyser cet actif.")
    return Response(corps, media_type="application/json")
