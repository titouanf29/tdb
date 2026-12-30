"""
AI Analysis routes - Using the same analyzer as the bot
"""
import logging
import math
import os
import re
import sys
import asyncio
from pathlib import Path
from typing import Optional
import pandas as pd
import numpy as np
import json as _json
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from slowapi import Limiter
from ..limite import cle_client  # voir limite.py
from slowapi.util import get_remote_address
from .auth import get_current_user, get_current_user_optional
from .premium import is_user_premium, get_user_limits, premium_en_permet_plus
from ..database import execute_query, execute_write
from ..services.depuis import UN_AN_ET_PLUS, variation
from ._prices import _cloture_des_devises, fetch_ohlcv, fetch_prices, prewarm_ohlcv
from ._indicators import rsi_wilder, atr_wilder, adx_wilder, true_range, data_confidence
from ._seances import bougie_perimee, cours_en_direct_utiles
from ._universe import (EXTRA_CRYPTO, extend_market, classify,
                        resolve_universe, universe_summary,
                        resolve_zones, zones_summary)
from ._intent import parse as parse_intent
from ._opportunity import describe as describe_opportunity, accorder_repere
from ._confluence import contexte_technique
from ._calibrage import probabilites
from ._evenements import pendant_le_plan
from .nimbo_suivi import noter as noter_proposition
from ._qualite import controle as controle_qualite, phrase as phrase_qualite
from ._liquidite import liquidite, blocage as blocage_liquidite, avertissement as avertissement_liquidite
from ._correlation import avec_positions, phrase as phrase_correlation
from .users import style_normalise
from ._risque import (ETUDE_SEUIL_AGRESSIF, SEUIL_ACHAT, risque_utilisateur, seuil_achat)
from ._climat import climat_marche
from ._market_context import (benchmark_for, compute_market_context,
                              apply_context_gate, regime_series)
from ._scoring import (bougies_notees, compute_score, derive_trend, derive_signal, TIMEFRAME_FETCH, derniere_bougie_en_cours, extension_validee, plan_structurel, objectif_plafonne, NIVEAUX_FENETRE, jours_par_bougie, horizon_rejeu,
                       HIGHER_TF, htf_trend, apply_htf_gate, resample_ohlcv,
                       htf_from_primary, price_decimals, poids_de_la_note, ENGINE_VERSION)
from ._backtest import run_backtest
from ._personnel import adapter as adapter_personnel, lire_profil
from ._figures import appliquer_figures, figures_actives
from ._fr import nombre_fr

logger = logging.getLogger(__name__)

router = APIRouter()
limiter = Limiter(key_func=cle_client)

_SYMBOL_RE = re.compile(r'^[\^A-Z0-9.\-=]{1,30}\Z')


def _safe(value, default=None, ndigits=None):
    """Convert a value to a JSON-safe Python scalar, replacing NaN/Inf with default."""
    try:
        v = float(value)
        if np.isnan(v) or np.isinf(v):
            return default
        return round(v, ndigits) if ndigits is not None else v
    except Exception:
        return default


def _rendement_fraction(info: dict | None) -> float | None:
    """Le rendement du dividende en fraction (0,0174 pour 1,74 %), quelle que soit la version de yfinance.

    `dividendYield` a changé d'unité : 0,0031 hier, 0,31 aujourd'hui, pour les mêmes 0,31 %.
    Un seuil ne tranche pas : lu seul, 0,31 disait « 31 % » chez Apple. On compare donc à deux
    repères dont l'unité n'a pas bougé : le dividende annoncé rapporté au prix, puis le rendement
    des douze derniers mois. Sans repère, c'est un pourcentage, l'usage d'aujourd'hui."""
    def lu(cle):
        try:
            f = float((info or {}).get(cle))
        except (TypeError, ValueError):
            return None
        return f if math.isfinite(f) and f >= 0 else None

    y = lu("dividendYield")
    if not y:
        return y
    annonce, prix = lu("dividendRate"), lu("currentPrice") or lu("regularMarketPrice")
    repere = (annonce / prix if annonce and prix else None) or lu("trailingAnnualDividendYield")
    if not repere:
        return y / 100
    return min((y, y / 100), key=lambda x: abs(math.log(x / repere)))


def _px(value, default=None):
    """Un PRIX, arrondi selon sa grandeur. Pour un pourcentage ou un ratio,
    utiliser _safe(..., 2) : ceux-là n'ont pas ce problème."""
    return _safe(value, default, price_decimals(value))


def _px_devise(value, default=None):
    """Le cours d'une paire de devises : 1,07158, et 155,12 quand elle se compte en yens.
    Trois décimales écrivaient 1,072 ici et 1,07158 sur la fiche du même actif."""
    v = _safe(value, None, 5)
    return default if v is None else round(v, 5 if abs(v) < 10 else 3)


_px_ordinaire = _px   # `analyze_asset` choisit l'un ou l'autre selon l'actif


def _sanitize(obj):
    """Recursively walk a dict/list and replace any NaN/Inf float with None."""
    if isinstance(obj, dict):
        return {k: _sanitize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_sanitize(v) for v in obj]
    # bools/strings/None must survive as-is (float(True) would turn them into 1.0)
    if obj is None or isinstance(obj, (bool, str)):
        return obj
    if isinstance(obj, float):
        if obj != obj or obj == float("inf") or obj == float("-inf"):  # NaN or Inf
            return None
        return obj
    # numpy scalars
    try:
        f = float(obj)
        if f != f or f == float("inf") or f == float("-inf"):
            return None
        return f
    except Exception:
        return obj


# Concurrent market-data fetches allowed to a single scan. Must stay below the
# app's I/O thread pool (IO_THREADS, 32 by default) so a scan can never take
# every thread and stall the rest of the site.
_SCAN_CONCURRENCY = int(os.getenv("SCAN_CONCURRENCY", "16"))


# ── Scan quota helpers ──────────────────────────────────────────────────────

def _next_scan_reset() -> str:
    """Next UTC midnight — when the daily scan quota refills."""
    from datetime import datetime, timedelta, timezone
    now = datetime.now(timezone.utc)
    return (now + timedelta(days=1)).replace(
        hour=0, minute=0, second=0, microsecond=0
    ).isoformat()


async def _get_scans_today(user_id: int) -> int:
    # UTC, deliberately: _record_scan writes an isoformat UTC timestamp, so
    # counting against the server's LOCAL date would compare two different
    # calendars and reset the quota at the wrong moment on any non-UTC host.
    from datetime import datetime, timezone
    today = datetime.now(timezone.utc).date().isoformat()
    result = await execute_query(
        "SELECT COUNT(*) as cnt FROM web_scan_usage WHERE user_id = ? AND created_at LIKE ?",
        (user_id, f"{today}%")
    )
    return result[0]["cnt"] if result else 0


async def _check_scan_limit(user: dict) -> dict:
    user_id = user.get("id")
    limits  = await get_user_limits(user)
    daily   = limits.get("scanner_scans_per_day", 1)
    scans   = await _get_scans_today(user_id)
    if daily == -1:
        return {"can_scan": True, "scans_today": scans, "daily_limit": -1,
                "remaining": -1, "is_premium": True, "next_reset": None}
    remaining = max(0, daily - scans)
    return {
        "can_scan":    remaining > 0,
        "scans_today": scans,
        "daily_limit": daily,
        "remaining":   remaining,
        "is_premium":  False,
        "next_reset":  _next_scan_reset() if remaining <= 0 else None,
    }


async def _record_scan(user_id: int, market: str) -> None:
    from datetime import datetime, timezone
    now = datetime.now(timezone.utc).isoformat()
    await execute_write(
        "INSERT INTO web_scan_usage (user_id, market, created_at) VALUES (?, ?, ?)",
        (user_id, market, now)
    )


def compute_trade_window(
    timeframe: str,
    atr_pct: float,
    rsi: float,
    adx: float,
    volatility_20d: float,
    trend_score: float,
    final_score: float,
) -> dict:
    """
    Compute recommended trade hold duration from technical context.
    Logic: optimal_candles × bar_minutes → precise duration tied to the timeframe.
    """

    # Minutes per bar for each timeframe
    BAR_MIN = {
        "5m": 5, "15m": 15, "30m": 30,
        "1h": 60, "4h": 240, "1d": 1440,
        "3d": 4320, "1w": 10080, "1mo": 43200,
    }
    bar_min = BAR_MIN.get(timeframe, 60)

    # Base candle range per timeframe (conservative → aggressive)
    BASE_CANDLES = {
        "5m":  (3, 6),  "15m": (3, 6),  "30m": (3, 7),
        "1h":  (3, 7),  "4h":  (2, 5),  "1d":  (2, 5),
        "3d":  (2, 4),  "1w":  (2, 4),  "1mo": (1, 3),
    }
    c_min, c_max = BASE_CANDLES.get(timeframe, (3, 6))

    reasons:  list[str] = []
    warnings: list[str] = []
    adj = 0  # candle adjustment (negative = shorten, positive = extend)

    # ── RSI ────────────────────────────────────────────────────────────────
    if rsi < 25:
        adj -= 2
        warnings.append(
            f"RSI très bas ({nombre_fr(rsi, 0)}) : un rebond peut venir vite, et ne pas durer"
        )
    elif rsi > 75:
        adj -= 2
        warnings.append(
            f"RSI très haut ({nombre_fr(rsi, 0)}) : un repli peut venir vite"
        )
    elif rsi < 35:
        adj -= 1
        warnings.append(
            f"RSI bas ({nombre_fr(rsi, 0)}) : un rebond, s'il vient, peut être court"
        )
    elif rsi > 65:
        adj -= 1
        warnings.append(
            f"RSI haut ({nombre_fr(rsi, 0)}) : la hausse est déjà bien avancée"
        )
    else:
        reasons.append(f"RSI neutre ({nombre_fr(rsi, 0)}) : rien ne presse, ni dans un sens ni dans l'autre")

    # ── ADX / Tendance ─────────────────────────────────────────────────────
    if adx > 35:
        adj += 2
        reasons.append(
            f"Tendance très nette (ADX {nombre_fr(adx, 0)}) : un mouvement comme celui-là dure souvent plus longtemps"
        )
    elif adx > 25:
        adj += 1
        reasons.append(f"Tendance nette (ADX {nombre_fr(adx, 0)})")
    elif adx < 15:
        adj -= 2
        warnings.append(
            f"Presque pas de tendance (ADX {nombre_fr(adx, 0)}) : le prix va et vient, les faux signaux sont fréquents"
        )
    elif adx < 20:
        adj -= 1
        warnings.append(
            f"Tendance faible (ADX {nombre_fr(adx, 0)}) : le sens n'est pas clair"
        )

    # ── Volatilité ATR ─────────────────────────────────────────────────────
    if atr_pct > 4:
        adj -= 2
        warnings.append(
            f"Le prix bouge très fort (ATR {nombre_fr(atr_pct, 1)} % par bougie) : stop et objectif sont vite atteints"
        )
    elif atr_pct > 2.5:
        adj -= 1
        warnings.append(
            f"Le prix bouge beaucoup (ATR {nombre_fr(atr_pct, 1)} % par bougie) : d'une bougie à l'autre, il peut sauter par-dessus le stop"
        )
    elif atr_pct < 0.8:
        adj += 1
        reasons.append(
            f"Le prix bouge peu (ATR {nombre_fr(atr_pct, 1)} % par bougie) : l'objectif demande plus de bougies"
        )
    else:
        reasons.append(f"Le prix bouge comme d'habitude à cette échelle (ATR {nombre_fr(atr_pct, 1)} % par bougie)")

    # ── Score global ───────────────────────────────────────────────────────
    if final_score >= 72:
        adj += 1
        reasons.append(
            f"Note haute ({round(final_score)}/100) : presque tous les signaux vont dans le même sens"
        )
    elif final_score <= 38:
        adj -= 1
        warnings.append(
            f"Note basse ({round(final_score)}/100) : les signaux ne portent pas ce plan"
        )

    # ── Volatilité historique ──────────────────────────────────────────────
    if volatility_20d and volatility_20d > 50:
        adj -= 1
        warnings.append(
            f"Volatilité historique très forte ({nombre_fr(volatility_20d, 0)} % par an) : les retournements sont brutaux"
        )

    # ── Calcul final ───────────────────────────────────────────────────────
    candles_opt = max(1, round((c_min + c_max) / 2) + adj)
    candles_min = max(1, c_min + adj)
    candles_max = max(candles_min + 1, c_max + adj)

    # EN JOURNALIER, LA DURÉE MESURÉE REMPLACE L'ESTIMATION.
    #
    # La fourchette ci-dessus (2 à 5 bougies, retouchée par le RSI, l'ADX…)
    # n'avait jamais été confrontée aux prix. Mesuré sur 40 actifs et 5 ans,
    # plan swing (stop 1,5 ATR, objectif 4,5 ATR, sortie à 20 séances) : quand
    # l'objectif est atteint, il l'est en 11 séances en médiane (7 à 15), et
    # les trades gagnants vont souvent jusqu'au bout des 20. L'écran disait
    # « 5 jours » — il faisait sortir avant que le rebond ait eu lieu. Les
    # avertissements qui poussaient à sortir vite tombent avec lui ; celui de
    # la volatilité, qui ne parle pas de durée, reste.
    if timeframe == "1d":
        candles_min, candles_opt, candles_max = 7, 11, 20
        reasons = [
            "Durée mesurée sur 40 actifs et 5 ans : quand l'objectif est atteint, il l'est "
            "en 11 séances en médiane (7 à 15), et les gagnants vont souvent jusqu'à 20. "
            "Un rebond prend du temps : sortir au bout de quelques jours le coupe."
        ]
        warnings = [w for w in warnings if w.startswith("Volatilité historique")]
    # Même chose pour le profil long terme (stop 2 ATR, objectif 6 ATR, sortie
    # à 40 bougies) : quand l'objectif est atteint, il l'est en 22 semaines en
    # médiane (13 à 30) en hebdomadaire, en 20 mois (13 à 29) en mensuel.
    # L'estimation disait 2 à 4 bougies.
    elif timeframe in ("1w", "1mo"):
        _u = "semaines" if timeframe == "1w" else "mois"
        candles_min, candles_opt, candles_max = (13, 22, 40) if timeframe == "1w" else (13, 20, 40)
        reasons = [
            f"Durée mesurée sur 40 actifs : quand l'objectif est atteint, il l'est en "
            f"{candles_opt} {_u} en médiane (13 à {'30' if timeframe == '1w' else '29'}). À cet "
            "horizon, c'est la durée de détention qui paie, plus que le moment d'entrée."
        ]
        warnings = [w for w in warnings if w.startswith("Volatilité historique")]

    min_min = candles_min * bar_min
    max_min = candles_max * bar_min
    opt_min = candles_opt * bar_min

    def _fmt(m: float) -> str:
        if m < 60:
            return f"{int(round(m))} min"
        h = m / 60
        if h < 24:
            hh = int(h)
            mm = int(round((h - hh) * 60))
            return f"{hh}h{mm:02d}" if mm else f"{hh}h"
        d = h / 24
        if d < 7:
            dd = int(d)
            hh = int(round((d - dd) * 24))
            return f"{dd}j{hh:02d}h" if hh else f"{dd}j"
        w = d / 7
        return f"{nombre_fr(w, 1)} sem"

    def _unite(n: int) -> str | None:
        """Des séances, semaines ou mois plutôt que des jours calendaires."""
        return {"1d": f"{n} séances", "1w": f"{n} semaines", "1mo": f"{n} mois"}.get(timeframe)

    # Impossible to give reliable window when ADX < 10 AND RSI extreme
    unreliable = adx < 10 and (rsi < 30 or rsi > 70)
    if unreliable:
        warnings.append(
            "Combinaison ADX très bas + RSI extrême : aucun signal directionnel fiable. "
            "Il est déconseillé de prendre position dans ces conditions. Mieux vaut attendre une "
            "confirmation de tendance (ADX > 20) avant d'entrer."
        )

    # Risk level
    risk_factors = sum([
        atr_pct > 3,
        rsi < 30 or rsi > 70,
        adx < 20,
        final_score < 40,
        bool(volatility_20d and volatility_20d > 45),
    ])
    risk_level = "high" if risk_factors >= 3 else "medium" if risk_factors >= 1 else "low"

    return {
        "min_minutes":     int(min_min),
        "max_minutes":     int(max_min),
        "optimal_minutes": int(opt_min),
        "candles_min":     candles_min,
        "candles_max":     candles_max,
        "candles_opt":     candles_opt,
        # En journalier, des séances : une bougie n'est pas un jour calendaire
        # (7 séances font près d'une semaine et demie, pas une).
        "label_min":       _unite(candles_min) or _fmt(min_min),
        "label_max":       _unite(candles_max) or _fmt(max_min),
        "label_optimal":   _unite(candles_opt) or _fmt(opt_min),
        "bar_label":       timeframe,
        "risk_level":      risk_level,
        "unreliable":      unreliable,
        "reasons":         reasons,
        "warnings":        warnings,
    }


def upcoming_risk_catalysts(symbol: str, horizon_hours: float) -> list[dict]:
    """Return upcoming high-impact macro events within horizon_hours from now."""
    from datetime import datetime, timezone, timedelta, date
    import calendar as cal_mod

    now = datetime.now(timezone.utc)
    cutoff = now + timedelta(hours=horizon_hours)
    s = symbol.upper()

    # Symbol classification
    is_us     = not any(x in s for x in [".PA",".DE",".L",".T",".HK",".AS",".KS"])
    is_europe = any(x in s for x in [".PA",".DE",".L",".AS",".BR",".MC"])
    is_crypto = s.endswith("-USD") or s.endswith("-BTC")
    is_us_index = s in {"^GSPC","^IXIC","^DJI","^RUT","SPX","NDX","DJI"}

    events: list[dict] = []

    # ── Helper: first weekday N of a month ──────────────────────────────
    def _first_weekday(year: int, month: int, weekday: int) -> date:
        """Return the first `weekday` (0=Mon…6=Sun) in given year/month."""
        d = date(year, month, 1)
        while d.weekday() != weekday:
            d += timedelta(days=1)
        return d

    # ── FOMC dates 2025-2026 (decision day = 2nd day) ───────────────────
    FOMC = [
        date(2025,1,29), date(2025,3,19), date(2025,5,7),  date(2025,6,18),
        date(2025,7,30), date(2025,9,17), date(2025,10,29),date(2025,12,10),
        date(2026,1,28), date(2026,3,18), date(2026,5,6),  date(2026,6,17),
        date(2026,7,29), date(2026,9,16), date(2026,10,28),date(2026,12,9),
    ]

    # ── ECB dates 2025-2026 ─────────────────────────────────────────────
    ECB = [
        date(2025,1,30), date(2025,3,6),  date(2025,4,17), date(2025,6,5),
        date(2025,7,24), date(2025,9,11), date(2025,10,30),date(2025,12,18),
        date(2026,1,29), date(2026,3,5),  date(2026,4,16), date(2026,6,4),
        date(2026,7,23), date(2026,9,10), date(2026,10,29),date(2026,12,17),
    ]

    def _add(event_date: date, name: str, impact: str, relevance: str, hour_utc: int = 13):
        dt = datetime(event_date.year, event_date.month, event_date.day,
                      hour_utc, 30, tzinfo=timezone.utc)
        if now <= dt <= cutoff:
            delta = dt - now
            days  = delta.days
            hours = int(delta.total_seconds() // 3600)
            if days >= 2:   when = f"dans {days}j"
            elif hours >= 1: when = f"dans {hours}h"
            else:            when = "imminent"
            events.append({
                "name":      name,
                "datetime":  dt.isoformat(),
                "when":      when,
                "impact":    impact,
                "relevance": relevance,
            })

    # NFP — first Friday of each month at 13:30 UTC
    if is_us or is_us_index:
        for m_offset in range(3):
            d = now.date()
            m = (d.month - 1 + m_offset) % 12 + 1
            y = d.year + ((d.month - 1 + m_offset) // 12)
            nfp = _first_weekday(y, m, 4)  # 4 = Friday
            _add(nfp, "NFP (Emplois non-agricoles)", "high",
                 "Mouvement fort sur indices US et USD attendu", 13)

    # CPI US — around 10th-14th (use 12th as approximation)
    if is_us or is_us_index or is_crypto:
        for m_offset in range(3):
            d = now.date()
            m = (d.month - 1 + m_offset) % 12 + 1
            y = d.year + ((d.month - 1 + m_offset) // 12)
            try:
                _add(date(y, m, 12), "CPI USA (Inflation)", "high",
                     "Volatilité forte si surprise inflationniste", 12)
            except ValueError:
                pass

    # FOMC
    if is_us or is_us_index or is_crypto:
        for d in FOMC:
            _add(d, "Décision FOMC (Fed)", "high",
                 "Un changement de cap est possible : fort effet sur les actions et la crypto", 19)

    # ECB
    if is_europe:
        for d in ECB:
            _add(d, "Décision BCE", "high",
                 "Impact direct sur actions européennes et EUR", 13)

    # Sort by datetime
    events.sort(key=lambda e: e["datetime"])
    return events[:5]  # at most 5


# Registered BEFORE the catch-all "/{symbol}": Starlette matches routes in
# declaration order, so a literal path declared after it is unreachable —
# /api/analysis/scan-limit was being served as an analysis of the ticker
# "scan-limit". Any new literal route under this prefix belongs here too.
# ── Fundamentals / news: cached, and skipped where they cannot exist ───────
# `.info` is the slowest call an analysis makes (1-3 s, sometimes far more)
# and it was made on EVERY analysis — including crypto, indices, forex and
# futures, where Yahoo has no P/E, no margins, no analysts to return. It is
# now skipped for those, and cached for 12 h for the rest: a company's
# balance sheet does not change between two page loads.
_INFO_CACHE: dict = {}
_INFO_TTL = 12 * 3600.0
_EDGE_CACHE: dict = {}
_EDGE_TTL = 3600.0


def _has_fundamentals(symbol: str) -> bool:
    u = symbol.upper()
    return not (u.startswith("^") or u.endswith("-USD") or u.endswith("-BTC")
                or u.endswith("=X") or u.endswith("=F"))


def _comptes_lus(info: dict) -> bool:
    """La source répond en deux fois : le prix, puis les comptes. Quand les seconds
    manquent (« Invalid Crumb »), il reste assez de champs pour croire la réponse
    entière. `maxAge` ne vient qu'avec les comptes, d'une action comme d'un fonds."""
    return "maxAge" in info


def _fetch_ticker_info_sync(symbol: str):
    """(ticker, info) — blocking; call from the executor."""
    import time as _time
    import yfinance as yf
    hit = _INFO_CACHE.get(symbol)
    # Une réponse vide ou à moitié lue est une panne de la source, pas une entreprise
    # sans comptes : gardée douze heures, elle les effaçait de l'écran.
    if hit and _time.monotonic() - hit[0] < (_INFO_TTL if _comptes_lus(hit[1][1]) else 120):
        return hit[1]
    for encore in (True, False):
        try:
            ticker = yf.Ticker(symbol)
            info = ticker.info or {}
        except Exception:
            ticker, info = None, {}
        if _comptes_lus(info) or not encore:
            break
        _time.sleep(0.6)   # le refus passe presque toujours à la deuxième demande
    if hit and not _comptes_lus(info) and _comptes_lus(hit[1][1]):   # une panne n'efface pas ce que l'on savait
        _INFO_CACHE[symbol] = (_time.monotonic() - _INFO_TTL + 120, hit[1])
        return hit[1]
    _INFO_CACHE[symbol] = (_time.monotonic(), (ticker, info))
    return ticker, info


_NEWS_CACHE: dict[str, tuple[float, list]] = {}
_NEWS_TTL = 600


async def _actualite(symbol: str, ticker) -> list:
    """Les cinq derniers articles, gardés dix minutes : ils étaient relus à
    chaque ouverture de l'analyse (0,5 à 0,8 s), même pour un actif vu à
    l'instant."""
    import time as _time
    hit = _NEWS_CACHE.get(symbol)
    if hit and _time.monotonic() - hit[0] < _NEWS_TTL:
        return hit[1]
    news = await asyncio.get_running_loop().run_in_executor(None, _fetch_news_sync, ticker)
    _NEWS_CACHE[symbol] = (_time.monotonic(), news)
    return news


async def _sans_trainer(tache, secondes: float, defaut):
    """Attendre un complément au plus `secondes`. S'il traîne, l'analyse part
    sans lui ; le calcul continue en arrière-plan (shield) et remplit son
    cache pour la visite suivante. Réservé à ce qui n'entre pas dans la
    décision : l'actualité, les événements pendant le plan."""
    try:
        return await asyncio.wait_for(asyncio.shield(tache), secondes)
    except asyncio.TimeoutError:
        return defaut
    except Exception:
        return defaut


def _fetch_news_sync(ticker):
    """Blocking network call; was being made inline in an async route."""
    try:
        return ticker.news[:5] if ticker is not None and getattr(ticker, "news", None) else []
    except Exception:
        return []


async def _historical_edge(symbol: str, timeframe: str, hist, sl_atr: float,
                           tp_atr: float, bench_close=None, current_regime: str | None = None,
                           bench_symbol: str | None = None) -> dict:
    """Triple-barrier replay of THIS asset's history with the user's own
    stop/target, cached for an hour.

    When a benchmark series is supplied, every past trade is also labelled
    with the market regime that was visible when it opened, so the engine can
    answer the sharper question: not "what followed this score level here?"
    but "what followed it here, in a market like today's?".

    Le rejeu tourne dans un processus à part (_rejeu.py) : deux secondes de
    calcul pur qui, dans un thread, bloquaient le serveur et passaient en
    file derrière les autres."""
    import time as _time
    from ._rejeu import rejouer
    key = (symbol, timeframe, round(sl_atr, 2), round(tp_atr, 2), current_regime or "-", ENGINE_VERSION)
    hit = _EDGE_CACHE.get(key)
    if hit and _time.monotonic() - hit[0] < _EDGE_TTL:
        return hit[1]
    try:
        r = await rejouer(hist, timeframe, sl_atr, tp_atr, bench_close, bench_symbol)
        edge = {
            "n_trades": r.get("n_trades", 0),
            "enough_samples": r.get("enough_samples", False),
            "expectancy_net_r": r.get("expectancy_net_r"),
            "se_r": r.get("se_r"),
            "win_rate": r.get("win_rate"),
            "p_target": r.get("p_target"),
            "p_stop": r.get("p_stop"),
            "p_timeout": r.get("p_timeout"),
            "profit_factor": r.get("profit_factor"),
            "engine_version": r.get("engine_version"),
            "by_regime": r.get("by_regime") or {},
            "by_direction": r.get("by_direction") or {},
            "min_trades_for_condition": r.get("min_trades_for_condition"),
        }
        edge["scenario"] = _build_scenario(edge, current_regime)
    except Exception:
        edge = {"n_trades": 0, "enough_samples": False, "scenario": None}
    _EDGE_CACHE[key] = (_time.monotonic(), edge)
    return edge


_REGIME_FR = {"BULL": "marché haussier", "BEAR": "marché baissier", "NEUTRAL": "marché neutre"}

# Les deux seuils qui décident du poids de l'edge sur le verdict, en R par
# trade et nets de frais.
#
# -0,05 R est le bruit : sur une quarantaine de trades, une espérance à
# -0,03 R ne se distingue pas de zéro et n'a rien à dire. -0,25 R ne se
# confond avec rien — c'est un quart du risque perdu à chaque passage, et
# répété assez souvent pour qu'un compte y passe.
#
# Entre les deux, on avertit. Au-delà, on bloque : pas parce que la direction
# serait fausse, mais parce que CE plan, sur CET actif, avec CE stop et CET
# objectif, a déjà été joué et a perdu.
# ── L'INTRADAY N'A PAS D'AVANTAGE MESURÉ ────────────────────────────────────
#
# Mesuré en septembre 2026 sur 40 actifs, avec TOUTE la chaîne de décision de
# l'écran (portes, R/R jusqu'au premier obstacle, volatilité, et le blocage
# par l'avantage de l'actif recalculé à chaque date avec ses seuls trades
# déjà clos), frais compris, trois périodes successives :
#   · 5 min : −0,36 / −0,31 / −0,28 R par trade proposé, aucun actif gagnant
#     sur les deux dernières périodes ;
#   · 1 h   : −0,01 / −0,07 / −0,04 R — environ zéro, toujours négatif ;
#   · 4 h   : −0,03 / −0,03 / +0,07 R — environ zéro, de signe instable.
# Le filtre par actif fait son travail (les achats qu'il bloque perdaient
# ~0,8 R) mais ce qui reste ne bat pas les frais. Le moteur ne PROPOSE donc
# pas de position à ces horizons : il analyse, et le dit. 15 et 30 min n'ont
# pas été mesurés à part ; ils se situent entre 5 min et 1 h, où les frais
# pèsent déjà plus que tout avantage.
INTRADAY_SANS_AVANTAGE = {"5m", "15m", "30m", "1h", "4h"}
INTRADAY_ETUDE = ("−0,28 à −0,36 R par trade en 5 min, environ zéro en 1 h et en 4 h, frais compris, "
                  "40 actifs, trois périodes")

EDGE_BRUIT = -0.05
EDGE_BLOQUANT = -0.25

# LA VENTE À DÉCOUVERT N'EST PROPOSÉE QUE LÀ OÙ ELLE A PAYÉ.
#
# Mesuré en septembre 2026 sur 40 actifs (actions US, Europe, Japon, crypto,
# matières premières, indices, devises), 5 ans de bougies journalières,
# stop 2 ATR, objectif 3 ATR, frais inclus, sans regard vers le futur : les
# plans de vente du moteur ont perdu 0,16 R par trade sur plus de 4 000
# trades, sur 36 actifs sur 40, et autant sur les trois premières années que
# sur les deux dernières. Filtrer par la tendance ne les sauvait pas.
#
# Le verdict baissier reste affiché — c'est une lecture du marché, elle a sa
# valeur — mais le plan qui l'accompagne devient un exemple, sauf si
# l'historique de CET actif, dans CE sens, dit le contraire.
# L'HISTORIQUE D'UN ACTIF NE PRÉDIT SON AVENIR QU'EN INTRADAY.
#
# Mesuré en septembre 2026 sur 40 actifs (période de réglage puis période
# jamais vue) : en bougies de 5 min et d'une heure, un actif qui perdait
# continue de perdre (corrélation +0,67 et +0,43 entre les deux périodes,
# 100 à 200 trades par actif) — surtout parce que ses frais, rapportés à ses
# mouvements, ne changent pas. En journalier, hebdomadaire et mensuel, avec
# 10 à 30 trades par actif, aucun lien (≈ 0, voire négatif) : les actifs
# qu'il aurait bloqués ont même fait un peu mieux ensuite, et la moyenne de
# tous les actifs prévoyait mieux (erreur 0,82 R contre 1,21 R en hebdo).
# Au-dessus de l'intraday, l'historique de l'actif est donc AFFICHÉ, mais il
# ne bloque rien ; la page cite le résultat mesuré sur l'ensemble des actifs.
EDGE_ACTIF_FIABLE = {"5m", "15m", "30m", "1h", "4h"}
# Achats du moteur avec le plan du profil, sur la période jamais vue.
EDGE_PANEL = {
    "1d":  (0.33, "40 actifs, 5 ans de séances"),
    "3d":  (0.55, "40 actifs, 5 ans"),
    "1w":  (0.59, "40 actifs, 10 ans"),
    "1mo": (0.88, "28 actifs, historiques complets"),
}


def edge_actif_pris_en_compte(timeframe: str | None) -> bool:
    return (timeframe or "1d") in EDGE_ACTIF_FIABLE


VENTE_MINIMUM_R = 0.10
VENTE_ETUDE = "−0,16 R par trade sur plus de 4 000 ventes, 36 actifs sur 40, 5 ans de données"


def edge_du_sens(edge: dict, direction: str | None) -> dict | None:
    """L'edge historique DANS LE SENS que le verdict propose.

    Le replay prend l'achat au-dessus de 60 et la vente sous 40 : l'espérance
    globale mélange donc deux populations. Opposer cette moyenne à un verdict
    haussier, c'est lui opposer pour moitié des trades pris à la vente.

    La découpe par sens est préférée dès qu'elle tient assez de trades ; en
    dessous on retombe sur la mesure globale ET ON LE DIT, parce qu'une
    espérance calculée sur onze trades présentée comme un verdict serait la
    même faute que les taux de réussite inventés retirés de cette page.
    """
    if not edge or not edge.get("n_trades"):
        return None

    sens = "long" if (direction or "").upper() in ("LONG", "BULLISH", "BULL") else \
           "short" if (direction or "").upper() in ("SHORT", "BEARISH", "BEAR") else None

    cellule = (edge.get("by_direction") or {}).get(sens or "")
    if sens and cellule and cellule.get("enough"):
        return {
            "base": "directionnelle",
            "sens": sens,
            "n_trades": cellule.get("n_trades"),
            "expectancy_net_r": cellule.get("expectancy_net_r"),
            "se_r": cellule.get("se_r"),
            "win_rate": cellule.get("win_rate"),
            "fiable": True,
        }

    return {
        "base": "globale",
        "sens": sens,
        "n_trades": edge.get("n_trades"),
        "expectancy_net_r": edge.get("expectancy_net_r"),
        "se_r": edge.get("se_r"),
        "win_rate": edge.get("win_rate"),
        # Hors découpe directionnelle, la mesure ne vaut que si l'échantillon
        # global est lui-même suffisant.
        "fiable": bool(edge.get("enough_samples")),
    }


def _build_scenario(edge: dict, current_regime: str | None) -> dict | None:
    """The most likely outcome for THIS setup, in TODAY's market.

    Conditioning on the regime is the sharper answer, but slicing ~40 trades
    three ways leaves cells of a dozen. So the conditional figure is only used
    above MIN_TRADES_FOR_CONDITION; otherwise the engine falls back to the
    all-regimes figure and SAYS it did. A twelve-trade frequency presented as
    a probability would be the same lie as the invented hit rates removed from
    this page earlier — with extra machinery.
    """
    if not edge.get("n_trades"):
        return None

    cell = (edge.get("by_regime") or {}).get(current_regime or "")
    if cell and cell.get("enough"):
        basis, stats = "conditional", cell
        label = f"Ce setup en {_REGIME_FR.get(current_regime, 'ce régime')}"
    else:
        basis = "unconditional"
        stats = {
            "n_trades": edge.get("n_trades"),
            "p_target": edge.get("p_target"),
            "p_stop": edge.get("p_stop"),
            "p_timeout": edge.get("p_timeout"),
            "win_rate": edge.get("win_rate"),
            "expectancy_net_r": edge.get("expectancy_net_r"),
            "enough": edge.get("enough_samples"),
        }
        label = "Ce setup, tous régimes confondus"

    outcomes = [("target", stats.get("p_target") or 0.0),
                ("stop", stats.get("p_stop") or 0.0),
                ("timeout", stats.get("p_timeout") or 0.0)]
    most = max(outcomes, key=lambda o: o[1])
    return {
        "basis": basis,
        "regime": current_regime,
        "label": label,
        "n_trades": stats.get("n_trades"),
        "enough": stats.get("enough"),
        "p_target": stats.get("p_target"),
        "p_stop": stats.get("p_stop"),
        "p_timeout": stats.get("p_timeout"),
        "expectancy_net_r": stats.get("expectancy_net_r"),
        "most_likely": most[0],
        "most_likely_pct": round(most[1], 1),
        # Why the conditional figure was not used, when it was not.
        "fallback_reason": (
            None if basis == "conditional"
            else ("no_regime" if not current_regime
                  else f"{(cell or {}).get('n_trades', 0)} trades dans ce régime, sous le seuil")
        ),
    }


def _signal_quality(factor_agreement, htf_aligned, edge: dict) -> dict:
    """How much to trust the DIRECTION — distinct from data quality, which
    says how much to trust the numbers it was computed from. A pristine
    500-bar series can still yield a signal that four factors dispute."""
    pts, notes = 50, []
    if factor_agreement is not None:
        pts += int((factor_agreement - 50) * 0.5)      # ±25
        if factor_agreement < 40:
            notes.append("Facteurs en désaccord")
    if htf_aligned is True:
        pts += 15; notes.append("Confirmé par l'unité de temps au-dessus")
    elif htf_aligned is False:
        pts -= 15; notes.append("Contredit par l'unité de temps au-dessus")
    if edge.get("hors_mesure"):
        notes.append("À cette échelle, l'historique d'un seul actif ne prédit pas son avenir : il n'est pas pris en compte")
    elif edge.get("enough_samples"):
        e = edge.get("expectancy_net_r") or 0.0
        if e > 0.15:
            pts += 10; notes.append(f"Edge historique positif sur cet actif (+{nombre_fr(e, 2)}R)")
        elif e < -0.15:
            pts -= 10; notes.append(f"Edge historique négatif sur cet actif ({nombre_fr(e, 2)}R)")
    else:
        notes.append("Historique trop court pour mesurer l'edge")
    return {"score": max(0, min(100, pts)), "notes": notes}


def _tradeability(
    risk_reward: float | None,
    data_stale: bool,
    confidence: int,
    vol_percentile: float | None,
    n_bars: int,
    factor_agreement: int | None,
    edge_sens: dict | None = None,
    neutre: bool = False,
    vente_non_prouvee: bool = False,
    jusqua_obstacle: bool = False,
    timeframe: str | None = None,
    liquidite: dict | None = None,
    qualite: dict | None = None,
    source_cours: str | None = None,
) -> dict:
    """Is this direction actually worth acting on?

    A direction is not a trade. The engine can be confident that an asset is
    heading up and the trade still be a bad idea — reward that does not pay
    for the risk, data too old to act on, volatility that makes any stop a
    lottery. Every blocker is named so the refusal can be argued with rather
    than merely obeyed.
    """
    blockers: list[str] = []
    warnings: list[str] = []

    if (timeframe or "") in INTRADAY_SANS_AVANTAGE:
        # Dit sans jargon : le détail chiffré est dans INTRADAY_ETUDE.
        blockers.append(
            "Intraday : sur des mouvements aussi courts, les frais mangent le gain. "
            "Mesurés, les signaux du moteur n'y ont pas gagné d'argent")
    # Hors du terrain mesuré : le moteur a été rejoué sur des actifs très
    # échangés, où les frais simulés disent la vérité (voir _liquidite.py).
    _bq, _aq = phrase_qualite(qualite, source_cours)
    if _bq:
        blockers.append(_bq)
    if _aq:
        warnings.append(_aq)
    _bl = blocage_liquidite(liquidite)
    if _bl:
        blockers.append(_bl)
    _av = avertissement_liquidite(liquidite)
    if _av:
        warnings.append(_av)
    if neutre:
        blockers.append("Verdict neutre : le moteur ne voit pas de sens assez net")
    if vente_non_prouvee:
        blockers.append(
            "Note basse : le moteur ne retient pas d'achat. Ni de vente à découvert : "
            "mesurés, ses plans de vente ont perdu en moyenne "
            f"({VENTE_ETUDE})."
        )
    # Mesuré (40 actifs, période A puis période jamais vue B, frais compris) :
    # en journalier, les achats bloqués ici — presque tous parce que l'objectif
    # bute sur une résistance proche — ont rapporté -0,02 R et -0,03 R par
    # trade, contre +0,22 R et +0,35 R pour les achats acceptés. Le blocage
    # tient. En intraday il ne change rien : acceptés ou bloqués, les achats
    # perdent autant (-0,6 à -0,7 R en 5 min, -0,15 R en 1 h), les frais
    # dominent. L'assouplir n'y ajouterait que des trades perdants.
    if risk_reward is not None and risk_reward < 1.2:
        blockers.append(
            f"Rapport gain/risque de {nombre_fr(risk_reward, 1)} jusqu'au premier obstacle : sous 1,2, "
            "le risque est mal payé" if jusqua_obstacle else
            f"Rapport gain/risque de {nombre_fr(risk_reward, 1)} : sous 1,2, le risque est mal payé")
    if data_stale:
        blockers.append("Données de marché périmées : le prix affiché ne reflète plus la séance")
    if confidence < 40:
        blockers.append(f"Confiance des données à {confidence} % : historique trop court pour conclure")
    if n_bars < 60:
        blockers.append(f"Seulement {n_bars} bougies disponibles : insuffisant pour les indicateurs longs")
    if vol_percentile is not None and vol_percentile >= 95:
        blockers.append("Volatilité dans son centile extrême : tout stop devient une loterie")

    # L'EDGE HISTORIQUE NÉGATIF PÈSE ICI, et c'est le bon endroit.
    #
    # Il ne se discutait nulle part : il valait -10 points sur un score
    # secondaire, et la phrase affichée disait mot pour mot « le verdict reste
    # ce qu'il est, mais l'historique ne le soutient pas ». Le moteur mesurait
    # que ce plan avait perdu de l'argent sur cet actif, puis annonçait qu'il
    # n'en tenait pas compte.
    #
    # Ce n'est pourtant pas une mesure de plus : c'est la seule qui ait été
    # CONFRONTÉE AU PRIX. Les indicateurs décrivent, l'edge rapporte ce qui
    # s'est réellement produit quand on a pris ce pari, sur cet actif, avec ce
    # stop et cet objectif.
    #
    # Il bloque plutôt qu'il ne corrige le score, parce que la direction et le
    # plan sont deux questions. Le moteur peut avoir raison sur le sens et le
    # trade rester mauvais — c'est exactement ce que cette fonction existe
    # pour dire, et la raison est nommée plutôt que fondue dans un chiffre.
    if edge_sens and edge_sens.get("fiable") and edge_sens.get("pris_en_compte", True):
        e = edge_sens.get("expectancy_net_r")
        n = edge_sens.get("n_trades") or 0
        precision = ("dans ce sens" if edge_sens.get("base") == "directionnelle"
                     else "les deux sens confondus")
        # L'EFFET DOIT DÉPASSER SA PROPRE IMPRÉCISION AVANT D'INTERDIRE.
        #
        # Mesuré sur KO : -0,306 R sur 19 trades, ce qui se lit comme un
        # verdict et n'en est pas un — l'erreur-type à cet effectif tourne
        # autour de 0,23 R, donc l'intervalle mord largement sur zéro.
        # Bloquer là-dessus, ce serait interdire un trade sur du bruit.
        #
        # On raisonne donc sur la borne la PLUS FAVORABLE de la mesure : même
        # en accordant une erreur-type de marge, l'espérance reste-t-elle
        # nettement négative ? Si oui, le constat tient. Sinon il reste une
        # alerte, ce qu'il est vraiment.
        se = edge_sens.get("se_r") or 0.0
        borne_favorable = (e + se) if e is not None else None
        if borne_favorable is not None and borne_favorable <= EDGE_BLOQUANT:
            blockers.append(
                f"Ce plan a déjà perdu sur cet actif : {nombre_fr(abs(e), 2)} R en moyenne "
                f"sur {n} trades comparables ({precision}). Le sens peut être bon, "
                "le plan a été joué et n'a pas payé."
            )
        elif e is not None and e <= EDGE_BRUIT:
            warnings.append(
                f"Historique défavorable sur cet actif : {nombre_fr(abs(e), 2)} R perdus en "
                f"moyenne sur {n} trades comparables ({precision})"
            )

    if factor_agreement is not None and factor_agreement < 40:
        warnings.append(f"Facteurs en désaccord ({factor_agreement} %) : signal fragile")
    if vol_percentile is not None and 75 <= vol_percentile < 95:
        warnings.append("Volatilité élevée pour cet actif : à mise égale, le risque est plus grand")
    if confidence < 70:
        warnings.append(f"Confiance des données à {confidence} %")

    return {
        "tradable": not blockers,
        "blockers": blockers,
        "warnings": warnings,
    }


async def _horizon_utilisateur(current_user: dict) -> str:
    """Le style de trading déclaré : scalp, day, swing ou long.

    En cas de doute on rend « day », qui est aussi le défaut des réglages :
    un scan ne doit jamais échouer parce qu'une préférence est absente.
    """
    try:
        rows = await execute_query(
            "SELECT trading_style FROM web_user_settings WHERE user_id = ?",
            (current_user.get("id"),),
        )
        if rows and rows[0].get("trading_style"):
            return style_normalise(rows[0]["trading_style"])
    except Exception:
        pass
    return "day"


@router.get("/scan-universe")
async def get_scan_universe(current_user: dict = Depends(get_current_user)):
    """Les places et les classes réellement disponibles, avec leurs effectifs.

    L'interface ne doit RIEN écrire en dur : une place proposée mais vide est
    une promesse que le scan ne tiendra pas, et c'est ce genre d'écart qui
    fait douter d'un outil.
    """
    u = universe_summary()
    u["zones"] = zones_summary()
    return u


@router.get("/scan-intent")
async def read_scan_intent(
    q: str = Query(default="", max_length=400),
    current_user: dict = Depends(get_current_user),
):
    """Une phrase en français -> des réglages de scan, et ce qui a été compris.

    Le résultat est RENDU, pas appliqué : l'écran affiche ce qu'il a lu et
    l'utilisateur corrige avant de lancer. Un réglage posé sans qu'on sache
    d'où il sort est pire qu'un réglage qu'on aurait mis soi-même — on ne peut
    ni le vérifier ni le reprendre.
    """
    return parse_intent(q)


_BOUGIES_DE = {"5m": "de 5 minutes", "15m": "de 15 minutes", "30m": "de 30 minutes", "1h": "d'une heure", "4h": "de 4 heures",
               "1d": "d'un jour", "3d": "de 3 jours", "1w": "d'une semaine", "1mo": "d'un mois"}


async def _pas_de_quoi_lire(symbol: str, timeframe: str, jours) -> str:
    """Ce qu'on dit quand les bougies manquent : des prix qui n'arrivent pas, un nom que personne ne cote,
    un actif trop jeune, ou une durée de bougie qui ne va pas à cet actif."""
    from .market import SYMBOL_NAMES
    try:
        n = len(await jours)
    except Exception:
        n = 0
    if n == 0:
        return ("Les prix de cet actif n'arrivent pas pour le moment. Réessayez dans quelques minutes." if symbol in SYMBOL_NAMES
                else f"Nous n'avons pas de prix pour {symbol}. Vérifiez le nom, ou choisissez-le dans la liste.")
    if n < 20 or timeframe == "1d":
        return "Cet actif n'a pas encore assez de prix passés pour une analyse."
    return f"Cet actif n'a pas assez de bougies {_BOUGIES_DE.get(timeframe, 'de cette durée')}. Choisissez une autre durée."


@router.get("/scan-limit")
async def get_scan_limit(current_user: dict = Depends(get_current_user)):
    """Get user's remaining daily scan quota."""
    return await _check_scan_limit(current_user)


@router.get("/{symbol}")
@limiter.limit("10/minute")
async def analyze_asset(
    request: Request,
    symbol: str,
    timeframe: str = Query(default="1d", pattern="^(5m|15m|30m|1h|4h|1d|3d|1w|1mo)$"),
    # The stop/target multiples of the user's trading profile. The risk plan,
    # the setups and the backtest all use the same pair, so one page never
    # shows two different stops for the same asset.
    sl_atr: float = Query(default=2.0, ge=0.2, le=10.0),
    tp_atr: float = Query(default=3.0, ge=0.2, le=20.0),
    # Weight of fundamentals in the verdict, 0-0.5, set by the profile
    # (0 for scalping, up to 0.45 for long term). Applied ONLY when enough
    # fundamental fields actually exist — a weight on a None is worse than
    # no weight.
    fund_weight: float = Query(default=0.0, ge=0.0, le=0.5),
    # L'horizon déclaré, pour que les constats personnels puissent proposer
    # un autre horizon quand celui-ci ne tient pas avec les disponibilités.
    style: str = Query(default="day", pattern="^(scalp|day|swing|long)$"),
    # Le risque par trade choisi par l'utilisateur (le bouton de l'écran). À
    # défaut, celui de ses réglages. Il ne touche ni au score ni au plan : il
    # abaisse seulement le seuil d'achat des profils agressifs, là où c'est
    # mesuré (voir _risque.py).
    risk_level: Optional[str] = Query(default=None, pattern="^(conservative|moderate|aggressive|very_aggressive)$"),
    # OPTIONNEL, et c'est délibéré : l'analyse doit continuer de répondre sans
    # jeton. Un utilisateur connu reçoit en plus le bloc `personnel`.
    current_user: Optional[dict] = Depends(get_current_user_optional),
):
    """Get AI analysis for an asset"""
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    symbol = symbol.upper()
    _px = _px_devise if symbol.endswith("=X") else _px_ordinaire
    # LA VÉRIFICATION DU SCANNER (en-tête X-Nimbo-Scanner) ne demande que la
    # DÉCISION : score, portes, plan, blocages. Ce qui ne fait qu'ajouter du
    # contexte ou des avertissements (actualité et sa traduction, climat,
    # événements pendant le plan, corrélation, bloc personnel) est sauté :
    # une seconde à quatre par actif, pour rien que la carte affiche. Tout
    # reste calculé quand la personne ouvre l'analyse.
    _leger = bool(request.headers.get("X-Nimbo-Scanner"))

    try:
        # Get historical data
        _period, actual_interval, _resample = TIMEFRAME_FETCH.get(timeframe, ("2y", "1d", None))
        # EN PARALLÈLE, PAS L'UN APRÈS L'AUTRE. Le cours en direct part en
        # même temps que l'historique (0,6 s de gagnées), et plus bas
        # l'actualité et les événements du plan partent dès que la fiche de
        # l'actif est connue, pendant le rejeu de l'historique.
        _live_tache = (None if symbol.endswith("=F")
                       else asyncio.ensure_future(fetch_prices([symbol])))
        # « Depuis un mois » se compte sur des clôtures de jours, quelle que soit l'unité choisie :
        # ce sont celles de la fiche et de la liste, et presque toujours déjà en mémoire.
        _jours_tache = asyncio.ensure_future(fetch_ohlcv(symbol, period=UN_AN_ET_PLUS, interval="1d"))
        hist = await fetch_ohlcv(symbol, period=_period, interval=actual_interval)
        # La liquidité se lit sur les bougies d'origine, avant regroupement.
        _liquidite = liquidite(hist, symbol, {"1wk": 5, "1mo": 21}.get(actual_interval, 1.0))
        # D'où viennent les bougies, et tiennent-elles debout (_qualite.py).
        _source_cours = (getattr(hist, "attrs", None) or {}).get("source", "yahoo")
        _qualite_cours = controle_qualite(hist, symbol)
        if _resample:
            hist = resample_ohlcv(hist, _resample)
        hist = bougies_notees(hist, timeframe)

        if hist.empty or len(hist) < 20:
            raise HTTPException(status_code=400, detail=await _pas_de_quoi_lire(symbol, timeframe, _jours_tache))

        # ── Data quality: freshness & completeness ─────────────────────────
        from datetime import datetime as _dt, timezone as _tz
        _INTERVAL_MIN = {
            "5m": 5, "15m": 15, "30m": 30, "1h": 60, "4h": 240,
            "1d": 1440, "3d": 1440, "1w": 10080, "1mo": 43200,
        }
        try:
            _last_dt = hist.index[-1].to_pydatetime()
            if _last_dt.tzinfo is None:
                _last_dt = _last_dt.replace(tzinfo=_tz.utc)
            last_bar_age_min = (_dt.now(_tz.utc) - _last_dt).total_seconds() / 60
        except Exception:
            last_bar_age_min = 0.0
        _step_min = _INTERVAL_MIN.get(timeframe, 1440)
        # Seul compte le temps où la place a coté : la nuit, le week-end et Noël ne périment rien.
        data_stale = last_bar_age_min > 0 and bougie_perimee(symbol, _last_dt, _step_min)
        data_nan_ratio = float(hist["Close"].isna().mean())

        # ── Indicators + 5-component score — shared pure engine ───────────
        close = hist['Close']
        high = hist['High']
        low = hist['Low']
        volume = hist['Volume']

        _cc = close.dropna()
        current_price = float(_cc.iloc[-1])
        prev_price    = float(_cc.iloc[-2]) if len(_cc) >= 2 else current_price
        price_change  = ((current_price - prev_price) / prev_price * 100) if prev_price else 0.0

        # Live price from the same source as top-movers so both stay consistent
        try:
            # Pas pour un contrat à terme (=F) : la source « live » y renvoie
            # le cours AU COMPTANT (GC=F → XAU/USD). Mêler ce prix aux EMA,
            # à l'ATR et aux niveaux du contrat décalait tout de la base —
            # parfois de plus d'un ATR sur le gaz naturel.
            live = {} if _live_tache is None else await _live_tache
            lp = live.get(symbol.upper())
            if lp and lp.get("price"):
                current_price = float(lp["price"])
                price_change  = float(lp.get("change", price_change))
        except Exception:
            pass  # keep OHLCV-derived values as fallback

        _jpb = jours_par_bougie(hist, timeframe)
        S = compute_score(high, low, close, volume, current_price=current_price,
                          partial_last=derniere_bougie_en_cours(hist, timeframe),
                          extension=extension_validee(timeframe),
                          jours_par_bougie=_jpb)
        close_clean = S["close_clean"]; vol_clean = S["vol_clean"]
        avg_volume = S["avg_volume"]; volume_ratio = S["volume_ratio"]
        rsi = S["rsi"]; current_rsi = S["current_rsi"]; rsi_divergence = S["rsi_divergence"]
        macd = S["macd"]; signal = S["signal"]; macd_hist = S["macd_hist"]
        ema20 = S["ema20"]; ema50 = S["ema50"]; ema200 = S["ema200"]
        bb_upper = S["bb_upper"]; bb_mid = S["bb_mid"]; bb_lower = S["bb_lower"]
        bb_percent_b = S["bb_percent_b"]; bb_width_pct = S["bb_width_pct"]
        relative_atr = S["relative_atr"]; atr = S["atr"]
        adx_val = S["adx_val"]; current_plus_di = S["current_plus_di"]; current_minus_di = S["current_minus_di"]
        current_stoch_k = S["current_stoch_k"]; current_stoch_d = S["current_stoch_d"]
        current_wr = S["current_wr"]
        obv_trend = S["obv_trend"]; obv_slope = S["obv_slope"]; current_cmf = S["current_cmf"]
        momentum_3d = S["momentum_3d"]; momentum_5d = S["momentum_5d"]
        momentum_10d = S["momentum_10d"]; momentum_20d = S["momentum_20d"]
        fibonacci = S["fibonacci"]
        bullish_signals = S["bullish_signals"]; bearish_signals = S["bearish_signals"]
        conviction_score = S["conviction_score"]

        # Two slow, independent jobs start now and are collected later, so
        # their latency overlaps instead of adding up: fundamentals (skipped
        # where Yahoo has none) and the triple-barrier replay of this asset.
        _loop = asyncio.get_event_loop()
        _info_fut = (_loop.run_in_executor(None, _fetch_ticker_info_sync, symbol)
                     if _has_fundamentals(symbol) else None)
        # The historical replay starts once the benchmark is in hand, a few
        # lines below: labelling each past trade with the regime that was
        # visible when it opened is what turns "what followed this score?"
        # into "what followed it in a market like today's?".
        technical_score = S["technical_score"]; trend_score = S["trend_score"]
        volume_score = S["volume_score"]; momentum_score = S["momentum_score"]
        volatility_score = S["volatility_score"]; final_score = S["final_score"]

        # ── Multi-timeframe confirmation ───────────────────────────────────
        # A daily BUY inside a weekly downtrend (or the mirror case) is the
        # classic trap. The signal is pulled back toward neutral when the
        # higher timeframe disagrees, and credited when it confirms.
        higher_tf_info = {"interval": None, "trend": "UNKNOWN", "aligned": None}
        # Le score AVANT les portes, gardé pour que l'écran puisse dire
        # « le signal seul serait à 63, mais la tendance de fond est contre » —
        # la raison la plus fréquente pour laquelle le moteur se tait.
        _score_avant_portes = float(final_score)
        _htf = htf_from_primary(hist, timeframe)   # derived, no second download
        if _htf:
            try:
                _htf_interval, _htf_closes = _htf
                _h_trend = htf_trend(_htf_closes)
                _avant = final_score
                final_score, _aligned, _bull_note, _bear_note = apply_htf_gate(
                    final_score, _h_trend, _htf_interval)
                higher_tf_info = {"interval": _htf_interval, "trend": _h_trend, "aligned": _aligned,
                                  "ajustement": round(final_score - _avant, 1)}
                if _bull_note: bullish_signals.append(_bull_note)
                if _bear_note: bearish_signals.append(_bear_note)
            except Exception:
                pass

        # ── Market context ────────────────────────────────────────────────
        # The one thing the asset's own candles cannot say: is its market
        # rising, and is the asset leading or lagging it? Same function as the
        # scanner, so the two cannot reach different conclusions.
        market_context = None
        _bench_close = None
        _bench = benchmark_for(symbol)
        if _bench:
            try:
                _b_hist = await fetch_ohlcv(_bench, period=_period, interval=actual_interval)
                if _resample and _b_hist is not None and not _b_hist.empty:
                    _b_hist = resample_ohlcv(_b_hist, _resample)
                _b_hist = bougies_notees(_b_hist, timeframe)
                if _b_hist is not None and not _b_hist.empty:
                    _bench_close = _b_hist["Close"]
                    market_context = compute_market_context(close, _b_hist["Close"], _bench)
                    _avant = final_score
                    final_score, _c_bull, _c_bear = apply_context_gate(final_score, market_context)
                    market_context["ajustement"] = round(final_score - _avant, 1)
                    if _c_bull: bullish_signals.append(_c_bull)
                    if _c_bear: bearish_signals.append(_c_bear)
            except Exception as exc:
                logger.warning("market context failed for %s: %s", symbol, exc)

        # ── Figures chartistes ─────────────────────────────────────────────
        # Le moteur les voit toutes ; leur poids vient de la mesure
        # (_figures.STATISTIQUES), et il est nul tant qu'aucune ne bat le
        # hasard de façon stable. Même fonction que le scanner.
        final_score, _f_bull, _f_bear, figures_bloc = appliquer_figures(
            final_score, hist, timeframe, current_price)
        bullish_signals.extend(_f_bull)
        bearish_signals.extend(_f_bear)

        _edge_fut = asyncio.ensure_future(_historical_edge(
            symbol, timeframe, hist, sl_atr, tp_atr,
            _bench_close, (market_context or {}).get("regime"), _bench))

        # Determine trend (based on EMA alignment) — shared with the scanner
        trend = derive_trend(current_price, float(ema20.iloc[-1]), float(ema50.iloc[-1]))

        # Support/Resistance levels
        # 20 bars of the DISPLAYED timeframe: 20 days on a daily chart, but
        # 20 months on a monthly one. The window is reported alongside the
        # levels so a support 20% below the price is read as the multi-year
        # floor it is, not as an intraday level.
        _levels_window = NIVEAUX_FENETRE
        recent_low = low.tail(_levels_window).min()
        recent_high = high.tail(_levels_window).max()

        # ── Structure, Fibonacci et confluence — EN SHADOW ────────────────
        # Où se situe le prix dans la géométrie de son mouvement (voir
        # _structure.py et _confluence.py). Calculé à partir de ce que le
        # moteur a déjà (compute_score, niveaux de l'écran) : ~15 ms. AUCUN
        # effet sur le score tant que la mesure n'a pas montré un apport
        # (scripts/mesurer_structure.py). Absent du scanner : son coût y
        # serait multiplié par des centaines d'actifs pour un score identique.
        contexte_tech = None
        try:
            contexte_tech = contexte_technique(hist, S, timeframe, current_price, {
                "support 20 bougies": float(recent_low),
                "résistance 20 bougies": float(recent_high),
                "moyenne 50": float(ema50.iloc[-1]),
                "moyenne 200": float(S["ema200"].iloc[-1]) if S.get("ema200") is not None else None,
            })
        except Exception as exc:
            logger.warning("contexte technique indisponible pour %s : %s", symbol, exc)

        # Collect the two background jobs launched right after the engine ran.
        if _info_fut is not None:
            ticker, info = await _info_fut
        else:
            ticker, info = None, {}
        _news_tache = (asyncio.ensure_future(_actualite(symbol, ticker))
                       if ticker is not None and not _leger else None)
        _plan_tache = (None if _leger else asyncio.ensure_future(
            pendant_le_plan(symbol, timeframe, info=info, nom=(info or {}).get("shortName") or (info or {}).get("longName"))))
        historical_edge = await _edge_fut

        # Fundamental metrics
        fundamentals = {
            "market_cap": info.get("marketCap"),
            "pe_ratio": info.get("trailingPE"),
            "forward_pe": info.get("forwardPE"),
            "peg_ratio": info.get("pegRatio"),
            "price_to_book": info.get("priceToBook"),
            # En fraction : l'écran multiplie par cent. Il a affiché « 174,00 % » sur
            # Air Liquide, puis « 31,00 % » sur Apple.
            "dividend_yield": _rendement_fraction(info),
            "profit_margin": info.get("profitMargins"),
            "revenue_growth": info.get("revenueGrowth"),
            "earnings_growth": info.get("earningsGrowth"),
            "debt_to_equity": info.get("debtToEquity"),
            "current_ratio": info.get("currentRatio"),
            "roe": info.get("returnOnEquity"),
            "roa": info.get("returnOnAssets"),
            "beta": info.get("beta"),
            "52w_high": info.get("fiftyTwoWeekHigh"),
            "52w_low": info.get("fiftyTwoWeekLow"),
            "50d_avg": info.get("fiftyDayAverage"),
            "200d_avg": info.get("twoHundredDayAverage"),
            "avg_volume": info.get("averageVolume"),
            "shares_outstanding": info.get("sharesOutstanding"),
            "short_ratio": info.get("shortRatio"),
            "target_price": info.get("targetMeanPrice"),
            "target_high": info.get("targetHighPrice"),
            "target_low": info.get("targetLowPrice"),
            "recommendation": info.get("recommendationKey"),
            "num_analysts": info.get("numberOfAnalystOpinions"),
        }

        # Fundamental score (enhanced)
        fundamental_score = 50
        if fundamentals.get("pe_ratio"):
            pe = fundamentals["pe_ratio"]
            # Un P/E négatif est une entreprise en pertes : il tombait dans
            # « pe < 18 » et rapportait +8, comme une valeur bon marché.
            if pe <= 0:       fundamental_score -= 8
            elif pe < 12:     fundamental_score += 15
            elif pe < 18:     fundamental_score += 8
            elif pe < 30:     fundamental_score += 2
            elif pe > 60:     fundamental_score -= 15
            elif pe > 40:     fundamental_score -= 8
        if fundamentals.get("peg_ratio"):
            peg = fundamentals["peg_ratio"]
            if peg <= 0:      pass  # croissance ou bénéfice négatif : le PEG ne dit rien
            elif peg < 1:     fundamental_score += 12
            elif peg < 2:     fundamental_score += 5
            elif peg > 3:     fundamental_score -= 8
        if fundamentals.get("revenue_growth"):
            rg = fundamentals["revenue_growth"]
            if rg > 0.20:  fundamental_score += 12
            elif rg > 0.10: fundamental_score += 7
            elif rg > 0:    fundamental_score += 3
            elif rg < -0.05: fundamental_score -= 10
        if fundamentals.get("earnings_growth"):
            eg = fundamentals["earnings_growth"]
            if eg > 0.20:  fundamental_score += 8
            elif eg > 0.10: fundamental_score += 4
            elif eg < -0.10: fundamental_score -= 8
        if fundamentals.get("profit_margin"):
            pm = fundamentals["profit_margin"]
            if pm > 0.25:  fundamental_score += 8
            elif pm > 0.15: fundamental_score += 4
            elif pm < 0:   fundamental_score -= 12
        if fundamentals.get("roe"):
            roe = fundamentals["roe"]
            if roe > 0.20:  fundamental_score += 6
            elif roe > 0.12: fundamental_score += 3
            elif roe < 0:   fundamental_score -= 6
        if fundamentals.get("debt_to_equity"):
            de = fundamentals["debt_to_equity"]
            if de < 30:    fundamental_score += 5
            elif de > 150: fundamental_score -= 8
            elif de > 80:  fundamental_score -= 4
        if fundamentals.get("current_ratio"):
            cr = fundamentals["current_ratio"]
            if cr > 2.0:   fundamental_score += 4
            elif cr < 1.0: fundamental_score -= 6
        fundamental_score = max(0, min(100, fundamental_score))

        # Fundamentals enter the verdict only when the profile asks for it AND
        # the data is actually there. Weighting 45% of a long-term verdict on
        # fields Yahoo left empty would be worse than ignoring them.
        _fund_fields = [fundamentals.get(k) for k in
                        ("pe_ratio", "peg_ratio", "revenue_growth", "earnings_growth",
                         "profit_margin", "roe", "debt_to_equity", "current_ratio")]
        _fund_present = sum(1 for v in _fund_fields if v is not None)
        # The technical final_score stays the ONE verdict shared with the
        # scanner — blending fundamentals into it would make the analysis
        # page disagree with the scanner for the same asset, the exact fault
        # fixed last month. The profile-weighted reading is reported as a
        # separate, labelled score instead.
        fundamentals_applied = fund_weight > 0 and _fund_present >= 3
        profile_score = (int(round(final_score * (1 - fund_weight) + fundamental_score * fund_weight))
                         if fundamentals_applied else int(round(final_score)))

        # Signal — shared thresholds with the scanner
        signal_text = derive_signal(final_score)
        signal_emoji = {"STRONG BUY": "🔥", "BUY": "🟢", "HOLD": "🟡",
                        "SELL": "🟠", "STRONG SELL": "🔴"}[signal_text]

        # ── Direction- and structure-aware risk plan ───────────────────────
        # SELL setups get a short-side plan (SL above, TP below). Stops
        # anchor to the nearest invalidation level (support/resistance with
        # an ATR buffer) when that level sits inside the raw 2×ATR distance,
        # and targets are capped at the first structural obstacle.
        is_short_setup = final_score < 40
        # L'edge du sens proposé, calculé une fois ici : le plan de risque,
        # la jouabilité et la phrase de l'écran doivent lire la MÊME mesure,
        # sinon la page explique un chiffre et en bloque un autre.
        _edge_sens = edge_du_sens(historical_edge, "SHORT" if is_short_setup else "LONG")
        if _edge_sens is not None:
            _edge_sens["pris_en_compte"] = edge_actif_pris_en_compte(timeframe)
            if not _edge_sens["pris_en_compte"] and timeframe in EDGE_PANEL:
                _edge_sens["panel"] = {"expectancy_net_r": EDGE_PANEL[timeframe][0],
                                       "base": EDGE_PANEL[timeframe][1]}
        _support = float(recent_low)
        _resistance = float(recent_high)
        risk_notes: list[str] = []
        sl_basis = "atr"
        tp_capped = False

        # A level only counts as an obstacle/anchor when it sits at a
        # meaningful distance (≥1 ATR): at fresh highs/lows the 20-bar
        # extreme IS the current price and must not strangle the plan.
        # Multiples come from the trading profile (query), so this plan, the
        # setups and the backtest describe ONE stop and ONE target.
        _plan = plan_structurel(current_price, atr, _support, _resistance,
                                is_short_setup, sl_atr, tp_atr,
                                plafonner=objectif_plafonne(timeframe))
        _sl, _tp = _plan["sl"], _plan["tp"]
        sl_basis, tp_capped = _plan["sl_basis"], _plan["tp_capped"]
        _obstacle = _plan["obstacle"]
        if tp_capped:
            risk_notes.append("Objectif plafonné au support, premier obstacle sur la route" if is_short_setup
                              else "Objectif plafonné à la résistance, premier obstacle sur la route")
        elif _obstacle:
            risk_notes.append(
                f"Objectif au-delà {'du support' if is_short_setup else 'de la résistance'} "
                f"({nombre_fr(_plan['tp_structure'], price_decimals(_plan['tp_structure']))}) : mesuré à cette échelle, "
                "viser le multiple d'ATR complet a mieux payé que s'arrêter au premier obstacle")
        if is_short_setup:
            _sl_t = current_price + atr * sl_atr * 0.5
            # « Prudent » veut dire plus proche : jamais au-delà de l'objectif
            # principal, même quand celui-ci a été ramené au support.
            _tp_c = max(current_price - atr * tp_atr * 0.5, _tp)
        else:
            _sl_t = current_price - atr * sl_atr * 0.5
            _tp_c = min(current_price + atr * tp_atr * 0.5, _tp)

        _rr = abs(_tp - current_price) / abs(_sl - current_price) if abs(_sl - current_price) > 1e-9 else None
        # Faut-il entrer ? Jugé sur la place jusqu'au PREMIER OBSTACLE, même
        # quand l'objectif le dépasse : un achat juste sous une résistance
        # paie tout le risque pour une marge minuscule (mesuré : les achats
        # ainsi bloqués ont rapporté ~0 R en journalier).
        _rr_structure = (abs(_plan["tp_structure"] - current_price) / abs(_sl - current_price)
                         if abs(_sl - current_price) > 1e-9 else None)
        if _rr_structure is not None and _rr_structure < 1.2:
            risk_notes.append(
                f"R/R de {nombre_fr(_rr_structure, 1)} jusqu'{'au support' if is_short_setup else 'à la résistance'} "
                "sous 1,2 : le risque est mal payé" if _obstacle and not tp_capped else
                f"R/R de {nombre_fr(_rr_structure, 1)} sous 1,2 : le risque est mal payé")

        # Un verdict neutre n'est pas un trade (le backtest ne le compte pas
        # comme tel). Le plan reste affiché — il apprend à lire un stop et un
        # objectif — mais il est dit illustratif, et la jouabilité le refuse.
        _niveau_risque = risk_level or await risque_utilisateur(current_user)
        _seuil = seuil_achat(_niveau_risque, timeframe)
        _plan_neutre = 40 <= final_score < _seuil
        # Profil agressif, en journalier : un score de 55 à 59 devient un
        # achat proposé — la seule tranche « neutre » mesurée gagnante.
        _seuil_abaisse = _seuil <= final_score < SEUIL_ACHAT
        if _seuil_abaisse:
            risk_notes.append(f"Profil agressif : achat proposé dès {_seuil} en journalier "
                              f"({ETUDE_SEUIL_AGRESSIF})")
        if _plan_neutre:
            risk_notes.append("Verdict neutre : ce plan à l'achat est un exemple, pas une recommandation")
        _vente_prouvee = bool(
            is_short_setup and _edge_sens and _edge_sens.get("base") == "directionnelle"
            and _edge_sens.get("fiable") and _edge_sens.get("pris_en_compte", True)
            and (_edge_sens.get("expectancy_net_r") or 0) >= VENTE_MINIMUM_R
        )
        _vente_non_prouvee = is_short_setup and not _vente_prouvee
        if _vente_non_prouvee:
            risk_notes.append("Plan de vente donné en exemple : par le passé, les ventes de ce moteur n'ont pas payé")
        # Pas de plan quand les niveaux n'ont pas de sens : un multiple d'ATR
        # qui dépasse le cours (horizon mensuel sur une action volatile), ou
        # un actif sans cotation réelle (ATR nul, stop égal à l'objectif).
        _degenere = bool(_plan.get("degenere")) or bool(blocage_liquidite(_liquidite))
        if _degenere:
            risk_notes.append("Pas de plan affichable sur cet horizon : les niveaux calculés n'ont pas de sens ici")
        risk_block = {
            "direction":                 "SHORT" if is_short_setup else "LONG",
            "illustratif":               _plan_neutre or _vente_non_prouvee or _degenere,
            "degenere":                  _degenere,
            "suggested_sl":              _px(_sl),
            "suggested_tp":              _px(_tp),
            "suggested_sl_tight":        _px(_sl_t),
            "suggested_tp_conservative": _px(_tp_c),
            # Pas de valeur inventée : sans distance au stop, il n'y a pas de
            # rapport à afficher (il valait 1,5 par défaut).
            "risk_reward":               _safe(_rr, None, 2),
            "atr_stop_pct":              _safe(atr / current_price * 200, None, 2),
            "sl_basis":                  sl_basis,
            "tp_capped_at_level":        tp_capped,
            # Un obstacle (résistance, ou support pour une vente) se trouve
            # entre le cours et l'objectif ; `tp_structure` est ce niveau.
            "obstacle":                  _obstacle,
            "tp_structure":              _px(_plan["tp_structure"]),
            "risk_reward_obstacle":      _safe(_rr_structure, None, 2),
            "notes":                     risk_notes,
        }

        # Company info
        company_info = {
            "name": info.get("shortName") or info.get("longName"),
            "sector": info.get("sector"),
            "industry": info.get("industry"),
            "country": info.get("country"),
            "employees": info.get("fullTimeEmployees"),
            "description": info.get("longBusinessSummary"),
            "website": info.get("website"),
        }

        # Get recent news (handles both old and new yfinance formats)
        news_items = []
        try:
            news = await _sans_trainer(_news_tache, 2.5, []) if _news_tache is not None else []
            for item in news:
                content = item.get("content") or {}
                provider = content.get("provider") or {}

                # Title: top-level or nested
                title = item.get("title") or content.get("title") or ""

                # Publisher: top-level or nested
                publisher = (
                    item.get("publisher")
                    or provider.get("displayName")
                    or "Yahoo Finance"
                )

                # Link: try all known yfinance field locations
                click_through = content.get("clickThroughUrl") or {}
                canonical     = content.get("canonicalUrl") or {}
                link = (
                    item.get("link")
                    or content.get("url")
                    or (click_through.get("url") if isinstance(click_through, dict) else click_through)
                    or (canonical.get("url") if isinstance(canonical, dict) else canonical)
                    or ""
                )
                if isinstance(link, dict):
                    link = link.get("url", "")

                # Date: Unix timestamp or ISO string
                date = item.get("providerPublishTime")
                if not date:
                    pub_date_str = item.get("pubDate") or content.get("pubDate") or ""
                    if pub_date_str:
                        try:
                            from datetime import timezone
                            dt = datetime.fromisoformat(pub_date_str.replace("Z", "+00:00"))
                            date = int(dt.timestamp())
                        except Exception:
                            date = None

                # Type
                item_type = item.get("type") or item.get("contentType") or ""

                if title:
                    news_items.append({
                        "title": title,
                        "publisher": publisher,
                        "link": link,
                        "date": date,
                        "type": item_type,
                    })

            # Translate titles to French
            try:
                import sys
                sys.path.insert(0, "/app")
                from utils.translate import translate_news_items
                # Jusqu'à cinq appels HTTP bloquants : hors de la boucle
                # d'événements, sinon tout le serveur attend la traduction.
                news_items = await asyncio.to_thread(translate_news_items, news_items)
            except Exception:
                pass
        except Exception:
            pass

        # Historical performance
        performance = {"1d": round(price_change, 2)}
        try:
            _jours = _cloture_des_devises(await _jours_tache, symbol, "1d")["Close"]
        except Exception:
            _jours = close
        for _cle, _quoi in (("1w", "semaine"), ("1m", "mois"), ("3m", "trois_mois"), ("6m", "six_mois"),
                            ("ytd", "janvier"), ("1y", "an")):
            _v = variation(_jours, _quoi, current_price)
            performance[_cle] = round(_v, 4) if _v is not None else None   # l'écran arrondit : 2,9469 lu 2,95 devenait 3,0 ici et 2,9 sur la fiche

        # Volatility analysis
        daily_returns = close.pct_change().dropna()
        # Annualisée avec le bon nombre de bougies par an : √252 supposait
        # des bougies d'un jour — la volatilité d'une bougie de 5 minutes en
        # sortait ~9 fois trop basse, celle d'une bougie hebdomadaire ~2 fois
        # trop haute, et elle nourrit la durée de détention conseillée.
        _bougies_an = 252.0 / max(_jpb, 1e-6)
        volatility_20d = daily_returns.tail(20).std() * np.sqrt(_bougies_an) * 100
        volatility_60d = daily_returns.tail(60).std() * np.sqrt(_bougies_an) * 100 if len(daily_returns) > 60 else None

        # Price targets based on ATR multiples + trend context
        atr_mult_bull = 4.0 if trend == "BULLISH" else 2.5
        atr_mult_base = 2.0 if trend == "BULLISH" else 1.0
        atr_mult_bear = -2.0 if trend != "BEARISH" else -4.0

        target_bull = current_price + atr * atr_mult_bull
        target_base = current_price + atr * atr_mult_base
        target_bear = current_price + atr * atr_mult_bear

        _confidence = max(0, data_confidence(
            n_bars=len(close.dropna()),
            has_ema200=ema200 is not None,
            adx_valid=adx_val > 0,
            has_volume=bool(len(vol_clean)) and float(vol_clean.sum()) > 0,
        ) - (25 if data_stale else 0) - (10 if data_nan_ratio > 0.05 else 0))

        # Analyst sentiment
        analyst_sentiment = "neutral"
        if fundamentals.get("recommendation"):
            rec = fundamentals["recommendation"].lower()
            if "buy" in rec or "strong" in rec:
                analyst_sentiment = "bullish"
            elif "sell" in rec or "under" in rec:
                analyst_sentiment = "bearish"

        # ── Trade window ──────────────────────────────────────────────────────
        trade_window = compute_trade_window(
            timeframe=timeframe,
            atr_pct=float(_safe(relative_atr, 2.0)),
            rsi=float(_safe(current_rsi, 50.0)),
            adx=float(adx_val),
            volatility_20d=float(_safe(volatility_20d, 20.0) or 20.0),
            trend_score=float(trend_score),
            final_score=float(final_score),
        )
        # Horizon for catalyst lookup: 3× max window, capped at 30 days
        catalyst_horizon = min((trade_window["max_minutes"] / 60) * 3, 720)
        trade_window["catalysts"] = upcoming_risk_catalysts(symbol, catalyst_horizon)
        if data_stale:
            trade_window.setdefault("warnings", []).append(
                "Dernière bougie ancienne : les niveaux affichés peuvent être décalés du marché actuel"
            )

        result = {
            "symbol": symbol,
            "timeframe": timeframe,
            "company": company_info,
            "price": {
                "current": _px(current_price, 0.0),
                "change": _safe(price_change, 0.0, 2),
                "high_24h": _px(high.iloc[-1], 0.0),
                "low_24h": _px(low.iloc[-1], 0.0),
            },
            "score": {
                "total": final_score,
                "technical": int(technical_score),
                "trend": int(trend_score),
                "volume": int(volume_score),
                "momentum": int(momentum_score),
                "volatility": int(volatility_score),
                "fundamental": fundamental_score,
                "conviction": conviction_score,
                "confidence": _confidence,
            },
            "data_quality": {
                "stale": data_stale,
                "last_bar_age_minutes": _safe(last_bar_age_min, 0, 0),
                "nan_ratio": _safe(data_nan_ratio, 0.0, 3),
            },
            # Stamped so a position opened months ago can be traced back to the
            # engine that produced its numbers.
            "engine_version": ENGINE_VERSION,
            "risk_multiples": {"sl_atr": sl_atr, "tp_atr": tp_atr},
            # Second reading, weighted by the profile's fundamental share.
            # Absent from the scanner (no fundamentals there), hence kept apart.
            "profile_score": {
                "total": profile_score,
                "signal": derive_signal(profile_score),
                "fundamentals_applied": fundamentals_applied,
                "fund_weight": fund_weight if fundamentals_applied else 0.0,
                "fund_fields_present": _fund_present,
            },
            # What this score level has been worth ON THIS ASSET — always with
            # its sample size, never as a bare percentage.
            "historical_edge": historical_edge,
            # La même mesure, restreinte au sens que le plan propose. C'est
            # elle que la jouabilité oppose au verdict, donc c'est elle que
            # l'écran doit citer : expliquer une moyenne tous sens confondus
            # et bloquer sur une autre mesure rendrait le refus incontestable
            # faute d'être compréhensible.
            "edge_direction": _edge_sens,
            # L'edge du SENS proposé, comme la jouabilité : la page affichait
            # « edge négatif » pour un achat dont l'historique à l'achat était
            # positif, parce qu'elle lisait ici la moyenne des deux sens.
            "signal_quality": _signal_quality(
                S.get("factor_agreement"), higher_tf_info.get("aligned"),
                {"hors_mesure": not _edge_sens.get("pris_en_compte", True),
                 "enough_samples": bool(_edge_sens and _edge_sens.get("fiable")
                                        and _edge_sens.get("pris_en_compte", True)),
                 "expectancy_net_r": (_edge_sens or {}).get("expectancy_net_r")}
                if _edge_sens else historical_edge),
            "volatility_context": {
                "percentile": S.get("vol_percentile"),
                "regime": S.get("vol_regime"),
                "basis": S.get("vol_basis"),
            },
            "factor_directions": S.get("factor_directions"),
            # Regime of the asset's own market, and whether it leads or lags it.
            "market_context": market_context,
            # Peur (VIX) et taux US 10 ans : contexte à lire, hors score
            # (voir _climat.py pour la mesure qui l'a décidé).
            "climat_marche": None if _leger else await climat_marche(),
            # A direction is not a trade. Blockers are listed explicitly so the
            # refusal is auditable rather than a silent downgrade.
            # Le seuil d'achat appliqué à CET utilisateur, pour que l'écran
            # dise pourquoi un score sous 60 est proposé.
            "poids": poids_de_la_note(S.get("extension_score") is not None),
            # Ce que les portes ont fait au score. Mesuré (septembre 2026, 40
            # actifs, plan de l'écran, frais compris) : en journalier, les
            # achats que la tendance hebdomadaire éteint ont rapporté +0,13 R
            # et +0,30 R par trade sur les deux périodes, contre +0,43 R et
            # +0,40 R pour ceux qu'elle laisse passer — la porte trie dans le
            # bon sens, elle reste. En hebdomadaire, les signaux éteints par la
            # tendance mensuelle ont paru meilleurs, mais sur 4 actifs par
            # période et un seul épisode dominant : pas assez pour la retirer.
            "portes": {
                "score_avant": round(_score_avant_portes, 1),
                "unite_superieure": higher_tf_info.get("ajustement", 0.0),
                "contexte": (market_context or {}).get("ajustement", 0.0),
            },
            # Ce qui arrive en vrai aux achats que le moteur propose à cet
            # horizon : objectif, stop ou échéance, sur dix (voir _calibrage.py).
            "probabilites": probabilites(timeframe, final_score, _seuil_abaisse),
            "seuil_achat": {
                "valeur": _seuil,
                "niveau_risque": _niveau_risque,
                "abaisse": _seuil_abaisse,
                "etude": ETUDE_SEUIL_AGRESSIF if _seuil < SEUIL_ACHAT else None,
            },
            "tradeability": _tradeability(
                # La décision d'entrer : la place jusqu'au premier obstacle.
                risk_reward=_rr_structure,
                jusqua_obstacle=_obstacle and not tp_capped,
                timeframe=timeframe,
                data_stale=data_stale,
                confidence=_confidence,
                vol_percentile=S.get("vol_percentile"),
                n_bars=len(close.dropna()),
                factor_agreement=S.get("factor_agreement"),
                # L'edge mesuré DANS LE SENS que le plan propose, pas la
                # moyenne des deux sens.
                edge_sens=_edge_sens,
                neutre=_plan_neutre,
                vente_non_prouvee=_vente_non_prouvee,
                liquidite=_liquidite,
                qualite=_qualite_cours,
                source_cours=_source_cours,
            ),
            "liquidite": _liquidite,
            "qualite_donnees": {"source": _source_cours, **(_qualite_cours or {})},
            "higher_timeframe": higher_tf_info,
            "conviction": {
                "score": conviction_score,
                "bullish_signals": bullish_signals,
                "bearish_signals": bearish_signals,
                "total_signals": len(bullish_signals) + len(bearish_signals),
            },
            "signal": {
                "text": signal_text,
                "emoji": signal_emoji
            },
            "trend": trend,
            "indicators": {
                # L'écart du cours à sa moyenne 200 bougies, en ATR — la
                # composante qui pèse 60 % du score depuis le moteur 2.1.
                "extension": {
                    "atr": _safe(S.get("extension_atr"), None, 2),
                    "score": S.get("extension_score"),
                },
                "rsi": {
                    "value": _safe(current_rsi, 50.0, 1),
                    "signal": "oversold" if current_rsi < 30 else "overbought" if current_rsi > 70 else "neutral",
                    "divergence": rsi_divergence,
                },
                "macd": {
                    "value": _safe(macd.iloc[-1], 0.0, 4),
                    "signal_line": _safe(signal.iloc[-1], 0.0, 4),
                    "histogram": _safe(macd_hist.iloc[-1], 0.0, 4),
                    "signal": "bullish" if _safe(macd_hist.iloc[-1], 0) > 0 else "bearish"
                },
                # Celles qui entrent dans la note : exponentielles.
                "ema": {
                    "ema20": _px(ema20.iloc[-1]),
                    "ema50": _px(ema50.iloc[-1]),
                    "ema200": _px(ema200.iloc[-1]) if ema200 is not None else None
                },
                # Celles qu'on montre : simples, comme sur la fiche et sur les graphiques.
                "sma": {f"sma{n}": _px(close_clean.tail(n).mean()) if len(close_clean) >= n else None for n in (20, 50, 200)},
                "bollinger": {
                    "upper": _px(bb_upper.iloc[-1]),
                    "middle": _px(bb_mid.iloc[-1]),
                    "lower": _px(bb_lower.iloc[-1]),
                    "position": "upper" if current_price > _safe(bb_upper.iloc[-1], current_price + 1)
                                else "lower" if current_price < _safe(bb_lower.iloc[-1], current_price - 1)
                                else "middle",
                    "percent_b": _safe(bb_percent_b, 50.0, 1),
                    "width_pct": _safe(bb_width_pct, 20.0, 1),
                },
                "adx": {
                    "value": _safe(adx_val, 0.0, 1),
                    "plus_di": _safe(current_plus_di, 0.0, 1),
                    "minus_di": _safe(current_minus_di, 0.0, 1),
                    "signal": "strong_bull" if adx_val > 25 and current_plus_di > current_minus_di
                              else "strong_bear" if adx_val > 25
                              else "weak",
                },
                "stochastic": {
                    "k": _safe(current_stoch_k, 50.0, 1),
                    "d": _safe(current_stoch_d, 50.0, 1),
                    "signal": "oversold" if current_stoch_k < 20 else "overbought" if current_stoch_k > 80 else "neutral",
                },
                "williams_r": {
                    "value": _safe(current_wr, -50.0, 1),
                    "signal": "oversold" if current_wr < -80 else "overbought" if current_wr > -20 else "neutral",
                },
                "obv": {
                    "trend": obv_trend,
                    "slope": "up" if obv_slope > 0 else "down",
                },
                "cmf": {
                    "value": _safe(current_cmf, 0.0, 3),
                    "signal": "bullish" if current_cmf > 0.1 else "bearish" if current_cmf < -0.1 else "neutral",
                },
                "momentum": {
                    "3d":  _safe(momentum_3d,  0.0, 2),
                    "5d":  _safe(momentum_5d,  0.0, 2),
                    "10d": _safe(momentum_10d, 0.0, 2),
                    "20d": _safe(momentum_20d, 0.0, 2),
                },
                "atr": _safe(atr, 0.0, 4),
                "atr_pct": _safe(relative_atr, 2.0, 2),
                # Une devise, un indice : personne ne publie leur volume. « 1 fois la moyenne » serait inventé.
                "volume_ratio": _safe(volume_ratio, 1.0, 2) if S["has_volume"] else None,
            },
            "fibonacci": fibonacci,
            # Le nouveau moteur de structure, en shadow (version, jambes par
            # échelle, niveaux et zones, confluence par familles).
            "contexte_technique": contexte_tech,
            "levels": {
                "support":    _px(recent_low),
                "resistance": _px(recent_high),
                "pivot":      _safe((recent_high + recent_low + current_price) / 3, None, 2),
                "window_bars":    _levels_window,
                "window_interval": timeframe,
            },
            "risk": risk_block,
            "fundamentals": fundamentals,
            "performance": performance,
            "volatility": {
                "20d": _safe(volatility_20d, None, 2),
                "60d": _safe(volatility_60d, None, 2) if volatility_60d is not None else None,
            },
            "targets": {
                "bull": _px(target_bull),
                "base": _px(target_base),
                "bear": _px(target_bear),
                "analyst_mean": fundamentals.get("target_price"),
                "analyst_high": fundamentals.get("target_high"),
                "analyst_low":  fundamentals.get("target_low"),
            },
            "analyst_sentiment": analyst_sentiment,
            "trade_window": trade_window,
            "news": news_items,
            # Ce que le moteur a vu en figures, et le poids qu'il leur a donné.
            "figures": figures_bloc,
        }

        # ── Ce qui tombe pendant le plan : résultats, Fed, BCE ─────────────
        # Un avertissement, jamais un blocage : mesuré, les achats qui
        # enjambent une publication n'ont pas fait pire en moyenne, seulement
        # plus dispersé (voir _evenements.py).
        try:
            ev_plan = ({"phrases": []} if _plan_tache is None
                       else await _sans_trainer(_plan_tache, 2.5, {"jours": None, "resultats": None, "macro": [], "phrases": []}))
            result["evenements_plan"] = ev_plan
            if ev_plan["phrases"]:
                result["tradeability"]["warnings"] = ev_plan["phrases"] + result["tradeability"]["warnings"]
        except Exception as e:
            logger.warning("événements du plan indisponibles pour %s : %s", symbol, e)

        # ── Ce trade ressemble-t-il à ceux qui sont déjà ouverts ? ─────────
        # Arithmétique du portefeuille, pas un signal : le verdict ne bouge
        # pas, l'avertissement s'ajoute (voir _correlation.py).
        if current_user and not _leger:
            try:
                corr = await avec_positions(current_user, symbol, risk_block.get("direction"),
                                            hist if timeframe == "1d" else None)
                if corr:
                    result["correlation_positions"] = corr
                    ph = phrase_correlation(corr)
                    if ph:
                        result["tradeability"]["warnings"].insert(0, ph)
            except Exception as e:
                logger.warning("corrélation indisponible pour %s : %s", symbol, e)

        # ── Le suivi réel : chaque proposition est notée (nimbo_suivi.py) ──
        # Après tous les avertissements, sur le verdict final : seule une
        # proposition que l'écran FAIT est suivie.
        if (result["tradeability"]["tradable"] and not risk_block.get("illustratif")
                and risk_block.get("suggested_sl") and risk_block.get("suggested_tp")
                # Le scanner vérifie avec ce moteur sans que la vérification
                # compte comme une proposition faite : elle le sera quand la
                # personne ouvrira l'analyse.
                and not request.headers.get("X-Nimbo-Scanner")):
            try:
                await noter_proposition(symbol, timeframe, risk_block["direction"], float(final_score),
                                        float(current_price), float(risk_block["suggested_sl"]),
                                        float(risk_block["suggested_tp"]), seuil_abaisse=bool(_seuil_abaisse),
                                        # La veille des favoris analyse au nom d'un abonné : lui
                                        # aussi doit être prévenu (nimbo_suivi.veiller_favoris).
                                        auteur=None if request.headers.get("X-Nimbo-Veille") or not current_user
                                        else current_user.get("id"))
            except Exception as e:
                logger.warning("proposition %s non suivie : %s", symbol, e)

        # ── Quand Nord ne propose rien : quand revenir (_revoir.py) ───────
        # La même phrase sur l'analyse et dans le scanner, calculée une fois.
        _propose = (result["tradeability"]["tradable"] and not risk_block.get("illustratif")
                    and risk_block.get("suggested_sl") and risk_block.get("suggested_tp"))
        result["nimbo"] = {
            "propose": bool(_propose),
            "sens": ("short" if risk_block.get("direction") == "SHORT" else "long") if _propose else None,
            "raison": None if _propose else (result["tradeability"]["blockers"] or [None])[0],
            "revoir": None,
        }
        if not _propose:
            try:
                from ._revoir import quand_revenir
                result["nimbo"]["revoir"] = quand_revenir(
                    result["nimbo"]["raison"] or "Verdict neutre", timeframe, symbol)
            except Exception as e:
                logger.warning("revoir %s : %s", symbol, e)

        # ── Ce que cette analyse veut dire POUR CETTE PERSONNE ─────────────
        #
        # Ajouté après coup sur le résultat complet, et jamais dans le calcul
        # du verdict : les réponses de l'utilisateur décident de ce qu'on lui
        # montre et de ce dont on l'avertit, pas de ce que fait le marché.
        # Un échec ici doit coûter le bloc, pas l'analyse.
        if current_user and not _leger:
            try:
                profil = await lire_profil(current_user["id"])
                personnel = adapter_personnel(profil, result, style)
                if personnel:
                    result["personnel"] = personnel
            except Exception as e:
                logger.warning("bloc personnel indisponible pour %s : %s", symbol, e)

            # ── Depuis la dernière lecture (_lectures.py) ──────────────────
            # Le score et le verdict de la dernière fois qu'elle a ouvert cette
            # analyse un autre jour, pour voir ce qui a bougé sans s'en souvenir.
            try:
                from ._lectures import relire
                lecture = await relire(
                    int(current_user["id"]), symbol, timeframe, result["score"]["total"], result.get("trend"),
                    bool(_propose), result["price"]["current"])
                if lecture:
                    result["derniere_lecture"] = lecture
            except Exception as e:
                logger.warning("dernière lecture indisponible pour %s : %s", symbol, e)

        return _sanitize(result)

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


ASSET_NAMES: dict[str, str] = {
    **EXTRA_CRYPTO,
    # ── Indices ────────────────────────────────────────────────────────────
    "^FCHI": "CAC 40", "^GDAXI": "DAX 40", "^STOXX50E": "Euro Stoxx 50",
    "^FTSE": "FTSE 100", "^N225": "Nikkei 225", "^HSI": "Hang Seng",
    "000001.SS": "Shanghai Composite", "^KS11": "KOSPI", "^BSESN": "SENSEX",
    "^GSPC": "S&P 500", "^DJI": "Dow Jones", "^IXIC": "NASDAQ Composite",
    "^RUT": "Russell 2000",
    # ── ETFs ───────────────────────────────────────────────────────────────
    "SPY": "SPDR S&P 500", "QQQ": "Invesco QQQ (NASDAQ)", "DIA": "SPDR Dow Jones",
    "IWM": "iShares Russell 2000", "XLK": "Tech Select SPDR", "XLF": "Financial Select SPDR",
    "XLE": "Energy Select SPDR",
    # ── Commodities ────────────────────────────────────────────────────────
    "GC=F": "Or (Gold)", "SI=F": "Argent (Silver)", "PL=F": "Platine",
    "PA=F": "Palladium", "CL=F": "Pétrole Brut WTI", "BZ=F": "Pétrole Brent",
    "NG=F": "Gaz Naturel", "HO=F": "Fioul de Chauffage", "RB=F": "Essence (Gasoline)",
    "HG=F": "Cuivre", "ALI=F": "Aluminium",
    "ZC=F": "Maïs", "ZW=F": "Blé", "ZS=F": "Soja",
    "KC=F": "Café", "SB=F": "Sucre", "CT=F": "Coton",
    "OJ=F": "Jus d'Orange", "CC=F": "Cacao", "LBS=F": "Bois d'Œuvre",
    "LE=F": "Bœuf (Live Cattle)", "GF=F": "Bœuf Engraissé", "HE=F": "Porc (Lean Hogs)",
    # ── Crypto ─────────────────────────────────────────────────────────────
    "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "BNB-USD": "BNB", "XRP-USD": "XRP",
    "SOL-USD": "Solana", "ADA-USD": "Cardano", "AVAX-USD": "Avalanche",
    "DOT-USD": "Polkadot", "MATIC-USD": "Polygon", "ATOM-USD": "Cosmos",
    "NEAR-USD": "NEAR Protocol", "APT-USD": "Aptos", "SUI-USD": "Sui",
    "SEI-USD": "Sei", "TIA-USD": "Celestia", "INJ-USD": "Injective",
    "MINA-USD": "Mina Protocol", "EGLD-USD": "MultiversX", "FTM-USD": "Fantom",
    "HBAR-USD": "Hedera", "ALGO-USD": "Algorand", "ICP-USD": "Internet Computer",
    "ARB-USD": "Arbitrum", "OP-USD": "Optimism",
    "UNI-USD": "Uniswap", "LINK-USD": "Chainlink", "AAVE-USD": "Aave",
    "MKR-USD": "Maker", "CRV-USD": "Curve DAO", "LDO-USD": "Lido DAO",
    "GMX-USD": "GMX", "DYDX-USD": "dYdX", "PENDLE-USD": "Pendle",
    "JUP-USD": "Jupiter", "ORCA-USD": "Orca",
    "GRT-USD": "The Graph", "FIL-USD": "Filecoin", "RNDR-USD": "Render",
    "OCEAN-USD": "Ocean Protocol", "ROSE-USD": "Oasis Network",
    "ANKR-USD": "Ankr", "ENS-USD": "Ethereum Name Service", "SNX-USD": "Synthetix",
    "IMX-USD": "Immutable X", "SAND-USD": "The Sandbox", "MANA-USD": "Decentraland",
    "AXS-USD": "Axie Infinity", "GALA-USD": "Gala Games",
    "BEAM-USD": "Beam", "MAGIC-USD": "Treasure (MAGIC)", "PRIME-USD": "Echelon Prime",
    "DOGE-USD": "Dogecoin", "SHIB-USD": "Shiba Inu", "PEPE-USD": "Pepe",
    "FLOKI-USD": "Floki", "BONK-USD": "Bonk", "WIF-USD": "dogwifhat",
    "LTC-USD": "Litecoin", "BCH-USD": "Bitcoin Cash", "XLM-USD": "Stellar",
    "ETC-USD": "Ethereum Classic", "XMR-USD": "Monero", "ZEC-USD": "Zcash",
    "BAT-USD": "Basic Attention Token", "ZIL-USD": "Zilliqa",
    "IOTA-USD": "IOTA", "VET-USD": "VeChain", "HOT-USD": "Holo",
    # ── Japon ──────────────────────────────────────────────────────────────
    "7203.T": "Toyota", "9984.T": "SoftBank Group", "6758.T": "Sony Group",
    "6861.T": "Keyence", "7974.T": "Nintendo", "9433.T": "KDDI",
    "6501.T": "Hitachi", "6702.T": "Fujitsu", "6752.T": "Panasonic",
    "4063.T": "Shin-Etsu Chemical", "8306.T": "Mitsubishi UFJ", "9432.T": "NTT",
    "7267.T": "Honda Motor", "2914.T": "Japan Tobacco", "6594.T": "Nidec",
    "6367.T": "Daikin Industries",
    # ── Hong Kong / Chine ──────────────────────────────────────────────────
    "9988.HK": "Alibaba Group", "0700.HK": "Tencent Holdings",
    "0941.HK": "China Mobile", "1299.HK": "AIA Group",
    "0939.HK": "CCB (Construction Bank)", "9618.HK": "JD.com",
    "3690.HK": "Meituan", "9999.HK": "NetEase", "6690.HK": "Haier Smart Home",
    "1810.HK": "Xiaomi", "9888.HK": "Baidu",
    # ── Corée du Sud ───────────────────────────────────────────────────────
    "005930.KS": "Samsung Electronics", "000660.KS": "SK Hynix",
    "035420.KS": "NAVER", "051910.KS": "LG Chem",
    "035720.KS": "Kakao", "068270.KS": "Celltrion",
    "207940.KS": "Samsung Biologics", "003670.KS": "POSCO Holdings",
    # ── Inde ───────────────────────────────────────────────────────────────
    "RELIANCE.NS": "Reliance Industries", "TCS.NS": "Tata Consultancy",
    "INFY.NS": "Infosys", "HDFCBANK.NS": "HDFC Bank",
    "WIPRO.NS": "Wipro", "ICICIBANK.NS": "ICICI Bank",
    "BHARTIARTL.NS": "Bharti Airtel", "ADANIENT.NS": "Adani Enterprises",
    "TATAMOTORS.NS": "Tata Motors", "BAJFINANCE.NS": "Bajaj Finance",
    "SUNPHARMA.NS": "Sun Pharma", "LTIM.NS": "LTIMindtree",
    # ── Singapour / Taïwan / Australie ─────────────────────────────────────
    "D05.SI": "DBS Group", "O39.SI": "OCBC Bank", "U11.SI": "UOB",
    "2330.TW": "TSMC", "2317.TW": "Hon Hai (Foxconn)", "2308.TW": "Delta Electronics",
    "CBA.AX": "Commonwealth Bank", "BHP.AX": "BHP Group",
    "CSL.AX": "CSL Limited", "WES.AX": "Wesfarmers", "ANZ.AX": "ANZ Bank",
    # ── Europe (tickers peu lisibles) ──────────────────────────────────────
    "ASML.AS": "ASML Holding", "INGA.AS": "ING Groep",
    "PHIA.AS": "Philips", "AD.AS": "Ahold Delhaize",
    "UMI.BR": "Umicore", "ABI.BR": "AB InBev",
    "NESN.SW": "Nestlé", "ROG.SW": "Roche", "NOVN.SW": "Novartis", "UHR.SW": "Swatch Group",
    "SAN.MC": "Banco Santander", "IBE.MC": "Iberdrola", "TEF.MC": "Telefónica",
    "ISP.MI": "Intesa Sanpaolo", "ENI.MI": "Eni", "ENEL.MI": "Enel",
    "VOW3.DE": "Volkswagen", "SIE.DE": "Siemens", "BAS.DE": "BASF",
    "BAYN.DE": "Bayer", "ALV.DE": "Allianz", "MBG.DE": "Mercedes-Benz",
    "SAP.DE": "SAP", "ADS.DE": "Adidas", "IFX.DE": "Infineon",
    "DHER.DE": "Delivery Hero", "DBK.DE": "Deutsche Bank",
    "ENR.DE": "Siemens Energy", "RWE.DE": "RWE",
    "ULVR.L": "Unilever", "SHEL.L": "Shell", "AZN.L": "AstraZeneca",
    "HSBA.L": "HSBC", "BP.L": "BP", "GSK.L": "GSK",
    "LSEG.L": "London Stock Exchange", "RIO.L": "Rio Tinto",
    "GLEN.L": "Glencore", "DGE.L": "Diageo", "BA.L": "BAE Systems",
    "TSCO.L": "Tesco",
    "MC.PA": "LVMH", "OR.PA": "L’Oréal", "AIR.PA": "Airbus",
    "SAN.PA": "Sanofi", "BNP.PA": "BNP Paribas", "SU.PA": "Schneider Electric",
    "TTE.PA": "TotalEnergies", "EN.PA": "Bouygues", "CA.PA": "Carrefour",
    "SAF.PA": "Safran", "RMS.PA": "Hermès", "CS.PA": "AXA",
    "DSY.PA": "Dassault Systèmes", "EL.PA": "EssilorLuxottica",
    "SGO.PA": "Saint-Gobain", "STM.PA": "STMicroelectronics",
    "VIE.PA": "Veolia", "RI.PA": "Pernod Ricard",
    "ACA.PA": "Crédit Agricole", "GLE.PA": "Société Générale",
    "HO.PA": "Thales", "ERF.PA": "Eurofins Scientific",
    "ALO.PA": "Alstom", "TCH.PA": "Téléperformance",
    "EDEN.PA": "Edenred", "CRBP2.PA": "Crédit Agricole Île-de-France",
    # ── Indices (compléments) ──────────────────────────────────────────────
    "^SBF120": "SBF 120", "^AEX": "AEX 25", "^BFX": "BEL 20",
    "^IBEX": "IBEX 35", "^FTSEMIB": "FTSE MIB", "^SSMI": "SMI",
    "^KOSPI": "KOSPI", "^VIX": "VIX (Volatilité)",
    # ── ETFs (compléments) ─────────────────────────────────────────────────
    "VOO": "Vanguard S&P 500", "VTI": "Vanguard Total Stock Market",
    "GLD": "SPDR Gold Shares", "SLV": "iShares Silver Trust",
    "TLT": "iShares 20+ Year Treasury", "HYG": "iShares High Yield Corp Bond",
    "LQD": "iShares Investment Grade Corp Bond", "XLV": "Health Care Select SPDR",
    "XLI": "Industrial Select SPDR", "XLY": "Consumer Discretionary SPDR",
    "XLP": "Consumer Staples SPDR", "XLU": "Utilities Select SPDR",
    "XLRE": "Real Estate Select SPDR", "XLB": "Materials Select SPDR",
    "XLC": "Communication Services SPDR", "ARKK": "ARK Innovation ETF",
    "SOXX": "iShares Semiconductor ETF", "VNQ": "Vanguard Real Estate ETF",
    "SCHD": "Schwab US Dividend Equity ETF", "EFA": "iShares MSCI EAFE ETF",
    "EEM": "iShares MSCI Emerging Markets ETF",
    # ── USA - Mega Cap Tech & Semiconducteurs ──────────────────────────────
    "AAPL": "Apple", "MSFT": "Microsoft", "NVDA": "Nvidia",
    "GOOGL": "Alphabet (A)", "GOOG": "Alphabet (C)", "AMZN": "Amazon",
    "META": "Meta Platforms", "TSLA": "Tesla", "AVGO": "Broadcom",
    "ORCL": "Oracle", "AMD": "Advanced Micro Devices", "INTC": "Intel",
    "QCOM": "Qualcomm", "TXN": "Texas Instruments", "MU": "Micron Technology",
    "AMAT": "Applied Materials", "LRCX": "Lam Research", "KLAC": "KLA Corp",
    "MRVL": "Marvell Technology", "ON": "ON Semiconductor", "ADI": "Analog Devices",
    "MCHP": "Microchip Technology", "SWKS": "Skyworks Solutions",
    "MPWR": "Monolithic Power Systems", "ENPH": "Enphase Energy",
    "WOLF": "Wolfspeed", "ACLS": "Axcelis Technologies", "ONTO": "Onto Innovation",
    "RMBS": "Rambus", "CRUS": "Cirrus Logic", "MTSI": "MACOM Technology",
    # ── USA - Software / Cloud ─────────────────────────────────────────────
    "CRM": "Salesforce", "ADBE": "Adobe", "NOW": "ServiceNow",
    "WDAY": "Workday", "SNOW": "Snowflake", "DDOG": "Datadog",
    "ZS": "Zscaler", "CRWD": "CrowdStrike", "NET": "Cloudflare",
    "OKTA": "Okta", "TEAM": "Atlassian", "MDB": "MongoDB",
    "HUBS": "HubSpot", "ZM": "Zoom", "DOCN": "DigitalOcean",
    "GTLB": "GitLab", "BILL": "Bill.com", "PCTY": "Paylocity",
    "PATH": "UiPath", "NTNX": "Nutanix", "ESTC": "Elastic",
    "CFLT": "Confluent", "S": "SentinelOne", "TENB": "Tenable",
    "CYBR": "CyberArk",
    # ── USA - Internet / Plateformes ───────────────────────────────────────
    "NFLX": "Netflix", "UBER": "Uber", "LYFT": "Lyft", "SNAP": "Snap",
    "PINS": "Pinterest", "TWTR": "Twitter", "RDDT": "Reddit", "ABNB": "Airbnb",
    "DASH": "DoorDash", "COIN": "Coinbase", "RBLX": "Roblox",
    "U": "Unity Software", "EA": "Electronic Arts", "TTWO": "Take-Two Interactive",
    "ATVI": "Activision Blizzard", "MTCH": "Match Group", "IAC": "IAC",
    # ── USA - Hardware / IT ────────────────────────────────────────────────
    "CSCO": "Cisco", "IBM": "IBM", "DELL": "Dell Technologies", "HPQ": "HP Inc.",
    "HPE": "Hewlett Packard Enterprise", "PSTG": "Pure Storage", "NTAP": "NetApp",
    "WDC": "Western Digital", "STX": "Seagate Technology", "ANET": "Arista Networks",
    "JNPR": "Juniper Networks", "FFIV": "F5 Networks", "CIEN": "Ciena",
    # ── USA - Finance / Banques / Paiements ────────────────────────────────
    "JPM": "JPMorgan Chase", "BAC": "Bank of America", "WFC": "Wells Fargo",
    "GS": "Goldman Sachs", "MS": "Morgan Stanley", "C": "Citigroup",
    "BLK": "BlackRock", "SCHW": "Charles Schwab", "TFC": "Truist Financial",
    "USB": "U.S. Bancorp", "PNC": "PNC Financial", "COF": "Capital One",
    "DFS": "Discover Financial", "SYF": "Synchrony Financial", "ALLY": "Ally Financial",
    "V": "Visa", "MA": "Mastercard", "AXP": "American Express", "PYPL": "PayPal",
    "FIS": "Fidelity National Information", "FI": "Fiserv", "GPN": "Global Payments",
    "AFRM": "Affirm", "SQ": "Block (Square)",
    # ── USA - Assurances / Asset Managers ──────────────────────────────────
    "BRK-B": "Berkshire Hathaway (B)", "BRK-A": "Berkshire Hathaway (A)",
    "MET": "MetLife", "PRU": "Prudential Financial", "AFL": "Aflac",
    "TRV": "Travelers", "CB": "Chubb", "ALL": "Allstate", "PGR": "Progressive",
    "HIG": "Hartford Financial", "AON": "Aon", "MMC": "Marsh McLennan",
    "WTW": "Willis Towers Watson", "AJG": "Arthur J. Gallagher", "BRO": "Brown & Brown",
    "BX": "Blackstone", "KKR": "KKR", "APO": "Apollo Global Management",
    "CG": "Carlyle Group", "ARES": "Ares Management", "BAM": "Brookfield Asset Management",
    # ── USA - Santé / Pharma ───────────────────────────────────────────────
    "JNJ": "Johnson & Johnson", "UNH": "UnitedHealth", "PFE": "Pfizer",
    "ABBV": "AbbVie", "LLY": "Eli Lilly", "MRK": "Merck", "TMO": "Thermo Fisher",
    "ABT": "Abbott", "MDT": "Medtronic", "BMY": "Bristol-Myers Squibb",
    "AMGN": "Amgen", "GILD": "Gilead Sciences", "BIIB": "Biogen", "REGN": "Regeneron",
    "VRTX": "Vertex Pharmaceuticals", "ILMN": "Illumina", "IQV": "IQVIA",
    "DHR": "Danaher", "BAX": "Baxter International", "BDX": "Becton Dickinson",
    "EW": "Edwards Lifesciences", "SYK": "Stryker", "ZBH": "Zimmer Biomet",
    "ISRG": "Intuitive Surgical", "BSX": "Boston Scientific", "HCA": "HCA Healthcare",
    "CNC": "Centene", "CVS": "CVS Health", "MCK": "McKesson", "CI": "Cigna",
    "HUM": "Humana", "MOH": "Molina Healthcare", "MRNA": "Moderna", "BNTX": "BioNTech",
    "NTLA": "Intellia Therapeutics", "BEAM": "Beam Therapeutics",
    "CRSP": "CRISPR Therapeutics", "TDOC": "Teladoc Health",
    # ── USA - Grande Consommation ──────────────────────────────────────────
    "PG": "Procter & Gamble", "KO": "Coca-Cola", "PEP": "PepsiCo",
    "MDLZ": "Mondelez", "GIS": "General Mills", "K": "Kellanova",
    "CPB": "Campbell Soup", "CAG": "Conagra Brands", "HSY": "Hershey",
    "MKC": "McCormick", "SJM": "J.M. Smucker", "HRL": "Hormel Foods",
    "TSN": "Tyson Foods", "CL": "Colgate-Palmolive", "KMB": "Kimberly-Clark",
    "CHD": "Church & Dwight",
    # ── USA - Distribution / Retail ────────────────────────────────────────
    "WMT": "Walmart", "COST": "Costco", "TGT": "Target", "HD": "Home Depot",
    "LOW": "Lowe's", "EBAY": "eBay", "ETSY": "Etsy", "W": "Wayfair",
    "ULTA": "Ulta Beauty", "TJX": "TJX Companies", "ROST": "Ross Stores",
    "BURL": "Burlington Stores", "FIVE": "Five Below", "DLTR": "Dollar Tree",
    "DG": "Dollar General", "KR": "Kroger", "SFM": "Sprouts Farmers Market",
    # ── USA - Restauration ─────────────────────────────────────────────────
    "MCD": "McDonald's", "SBUX": "Starbucks", "CMG": "Chipotle",
    "YUM": "Yum! Brands", "QSR": "Restaurant Brands", "DRI": "Darden Restaurants",
    "TXRH": "Texas Roadhouse", "SHAK": "Shake Shack", "BROS": "Dutch Bros",
    # ── USA - Mode / Luxe / Sport ──────────────────────────────────────────
    "NKE": "Nike", "LULU": "Lululemon", "DECK": "Deckers Outdoor",
    "SKX": "Skechers", "PVH": "PVH Corp", "RL": "Ralph Lauren",
    "TPR": "Tapestry", "CPRI": "Capri Holdings", "HBI": "Hanesbrands",
    # ── USA - Médias / Télécoms ────────────────────────────────────────────
    "DIS": "Walt Disney", "WBD": "Warner Bros. Discovery", "PARA": "Paramount Global",
    "FOX": "Fox Corp", "FOXA": "Fox Corp (A)", "CMCSA": "Comcast",
    "CHTR": "Charter Communications", "TMUS": "T-Mobile US", "VZ": "Verizon",
    "T": "AT&T",
    # ── USA - Automobile ───────────────────────────────────────────────────
    "AAL": "American Airlines", "BA": "Boeing",
    "GM": "General Motors", "F": "Ford", "RIVN": "Rivian", "LCID": "Lucid Motors",
    "NIO": "Nio", "LI": "Li Auto", "XPEV": "XPeng",
    # ── USA - Voyages / Hôtels / Aérien ────────────────────────────────────
    "MAR": "Marriott", "HLT": "Hilton", "H": "Hyatt", "MGM": "MGM Resorts",
    "WYNN": "Wynn Resorts", "LVS": "Las Vegas Sands", "RCL": "Royal Caribbean",
    "CCL": "Carnival", "NCLH": "Norwegian Cruise Line", "DAL": "Delta Air Lines",
    "UAL": "United Airlines", "LUV": "Southwest Airlines", "BKNG": "Booking Holdings",
    "EXPE": "Expedia",
    # ── USA - Énergie ──────────────────────────────────────────────────────
    "XOM": "ExxonMobil", "CVX": "Chevron", "COP": "ConocoPhillips",
    "SLB": "Schlumberger", "EOG": "EOG Resources", "MPC": "Marathon Petroleum",
    "VLO": "Valero Energy", "PSX": "Phillips 66", "HES": "Hess", "DVN": "Devon Energy",
    "FANG": "Diamondback Energy", "BKR": "Baker Hughes", "HAL": "Halliburton",
    "OXY": "Occidental Petroleum", "APA": "APA Corp", "CTRA": "Coterra Energy",
    "AR": "Antero Resources", "CHK": "Chesapeake Energy",
    # ── USA - Énergie propre ───────────────────────────────────────────────
    "FSLR": "First Solar", "RUN": "Sunrun", "ARRY": "Array Technologies",
    "CWEN": "Clearway Energy", "AES": "AES Corp", "NEP": "NextEra Energy Partners",
    "BE": "Bloom Energy", "PLUG": "Plug Power", "BLDP": "Ballard Power Systems",
    # ── USA - Utilities ────────────────────────────────────────────────────
    "NEE": "NextEra Energy", "DUK": "Duke Energy", "SO": "Southern Company",
    "D": "Dominion Energy", "AEP": "American Electric Power", "EXC": "Exelon",
    "SRE": "Sempra Energy", "PCG": "PG&E", "ED": "Consolidated Edison",
    "XEL": "Xcel Energy", "WEC": "WEC Energy Group", "ES": "Eversource Energy",
    "PPL": "PPL Corp", "CMS": "CMS Energy", "ETR": "Entergy",
    "CEG": "Constellation Energy", "VST": "Vistra",
    # ── USA - Industriel / Défense ─────────────────────────────────────────
    "CAT": "Caterpillar", "GE": "GE Aerospace", "HON": "Honeywell", "MMM": "3M",
    "LMT": "Lockheed Martin", "RTX": "RTX (Raytheon)", "NOC": "Northrop Grumman",
    "GD": "General Dynamics", "HII": "Huntington Ingalls", "AXON": "Axon Enterprise",
    "LHX": "L3Harris Technologies", "KTOS": "Kratos Defense", "BWXT": "BWX Technologies",
    "HEI": "Heico", "TDG": "TransDigm", "EMR": "Emerson Electric", "ETN": "Eaton",
    "ROK": "Rockwell Automation", "AME": "AMETEK", "PH": "Parker Hannifin",
    "ITW": "Illinois Tool Works", "DOV": "Dover", "IR": "Ingersoll Rand",
    "XYL": "Xylem", "IDEX": "IDEX Corp", "TRMB": "Trimble",
    # ── USA - Transport / Logistique ───────────────────────────────────────
    "UNP": "Union Pacific", "CSX": "CSX Corp", "NSC": "Norfolk Southern",
    "CHRW": "C.H. Robinson", "ODFL": "Old Dominion Freight", "SAIA": "Saia",
    "XPO": "XPO Logistics", "JBHT": "J.B. Hunt Transport", "WERN": "Werner Enterprises",
    "GXO": "GXO Logistics", "FDX": "FedEx", "UPS": "United Parcel Service",
    # ── USA - Matériaux ────────────────────────────────────────────────────
    "LIN": "Linde", "APD": "Air Products", "SHW": "Sherwin-Williams",
    "PPG": "PPG Industries", "IFF": "International Flavors & Fragrances",
    "EMN": "Eastman Chemical", "RPM": "RPM International", "PKG": "Packaging Corp",
    "IP": "International Paper", "SEE": "Sealed Air", "BALL": "Ball Corp",
    "CCK": "Crown Holdings", "OLN": "Olin Corp", "CE": "Celanese",
    "ALB": "Albemarle", "FCX": "Freeport-McMoRan", "NEM": "Newmont",
    "AA": "Alcoa", "CLF": "Cleveland-Cliffs", "X": "U.S. Steel", "NUE": "Nucor",
    "STLD": "Steel Dynamics", "CF": "CF Industries", "MOS": "Mosaic",
    # ── USA - REITs / Immobilier ───────────────────────────────────────────
    "AMT": "American Tower", "PLD": "Prologis", "EQIX": "Equinix",
    "CCI": "Crown Castle", "SPG": "Simon Property Group", "O": "Realty Income",
    "PSA": "Public Storage", "EQR": "Equity Residential", "AVB": "AvalonBay Communities",
    "DLR": "Digital Realty", "VTR": "Ventas", "WELL": "Welltower",
    "ARE": "Alexandria Real Estate", "BXP": "BXP Inc.", "KIM": "Kimco Realty",
    "REG": "Regency Centers", "NNN": "National Retail Properties", "ADC": "Agree Realty",
    "STAG": "Stag Industrial", "VICI": "VICI Properties",
    "GLPI": "Gaming & Leisure Properties", "SUI": "Sun Communities",
    "ELS": "Equity Lifestyle", "UDR": "UDR", "CPT": "Camden Property",
    "ESS": "Essex Property", "MAA": "Mid-America Apartment",
    # ── Japon (compléments) ────────────────────────────────────────────────
    "6954.T": "Fanuc", "8035.T": "Tokyo Electron", "7741.T": "Hoya",
    "8766.T": "Tokio Marine",
    # ── Hong Kong / Chine (compléments) ────────────────────────────────────
    "2318.HK": "Ping An Insurance", "0388.HK": "HKEX",
    # ── Corée du Sud (compléments) ─────────────────────────────────────────
    "005380.KS": "Hyundai Motor", "000270.KS": "Kia",
    # ── Inde (compléments) ─────────────────────────────────────────────────
    "HINDUNILVR.NS": "Hindustan Unilever", "ITC.NS": "ITC Ltd",
    # ── France - CAC 40 (compléments) ──────────────────────────────────────
    "AI.PA": "Air Liquide", "ALO.PA": "Alstom", "MT.AS": "ArcelorMittal",
    "CAP.PA": "Capgemini", "BN.PA": "Danone", "ENGI.PA": "Engie",
    "KER.PA": "Kering", "LR.PA": "Legrand", "MC.PA": "LVMH", "ML.PA": "Michelin",
    "ORA.PA": "Orange", "PUB.PA": "Publicis Groupe", "RNO.PA": "Renault",
    "STLA": "Stellantis", "TTE.PA": "TotalEnergies", "URW.PA": "Unibail-Rodamco-Westfield",
    "DG.PA": "Vinci", "VIV.PA": "Vivendi", "SW.PA": "Sodexo",
    # ── France - SBF 120 (compléments) ─────────────────────────────────────
    "AF.PA": "Air France-KLM", "AM.PA": "Dassault Aviation", "BIM.PA": "BioMérieux",
    "BVI.PA": "Bureau Veritas", "CNP.PA": "CNP Assurances", "DEC.PA": "JCDecaux",
    "FDJ.PA": "FDJ (La Française des Jeux)", "GTT.PA": "Gaztransport & Technigaz",
    "ILD.PA": "Iliad", "NK.PA": "Imerys", "NEX.PA": "Nexans", "RUI.PA": "Rubis",
    "SEB.PA": "SEB", "TFI.PA": "TF1", "TKO.PA": "Tikehau Capital", "UBI.PA": "Ubisoft",
    "ATOS.PA": "Atos", "COFA.PA": "Coface",
    # ── Pays-Bas - AEX (compléments) ───────────────────────────────────────
    "ADYEN.AS": "Adyen", "HEIA.AS": "Heineken", "SHEL.AS": "Shell",
    "WKL.AS": "Wolters Kluwer", "NN.AS": "NN Group", "AGN.AS": "Aegon",
    "RAND.AS": "Randstad", "ABN.AS": "ABN AMRO", "AKZA.AS": "Akzo Nobel",
    "UMG.AS": "Universal Music Group", "BESI.AS": "BE Semiconductor",
    "IMCD.AS": "IMCD", "ASRNL.AS": "ASR Nederland", "LIGHT.AS": "Signify",
    "DSFIR.AS": "DSM-Firmenich", "TKWY.AS": "Just Eat Takeaway", "GLPG.AS": "Galapagos",
    # ── Belgique - BEL 20 ──────────────────────────────────────────────────
    "UCB.BR": "UCB", "KBC.BR": "KBC Group", "APAM.BR": "Aperam", "AGS.BR": "Ageas",
    "ACKB.BR": "Ackermans & van Haaren", "COLR.BR": "Colruyt", "AED.BR": "Aedifica",
    "BEKB.BR": "Bekaert", "GBLB.BR": "Groupe Bruxelles Lambert", "PROX.BR": "Proximus",
    "SOF.BR": "Sofina", "WDP.BR": "Warehouses De Pauw", "SOLB.BR": "Solvay",
    "MELE.BR": "Melexis",
    # ── Portugal - PSI ─────────────────────────────────────────────────────
    "EDP.LS": "EDP - Energias de Portugal", "GALP.LS": "Galp Energia",
    "JMT.LS": "Jerónimo Martins", "NOS.LS": "NOS", "SON.LS": "Sonae",
    "BCP.LS": "Banco Comercial Português", "EDPR.LS": "EDP Renováveis",
    # ── Allemagne - DAX 40 (compléments) ───────────────────────────────────
    "BEI.DE": "Beiersdorf", "BMW.DE": "BMW", "BNR.DE": "Brenntag", "CON.DE": "Continental",
    "DTG.DE": "Daimler Truck", "DB1.DE": "Deutsche Börse", "DHL.DE": "DHL Group",
    "DTE.DE": "Deutsche Telekom", "EOAN.DE": "E.ON", "FRE.DE": "Fresenius",
    "HNR1.DE": "Hannover Re", "HEIDELG.DE": "Heidelberg Materials", "HEN3.DE": "Henkel",
    "MRK.DE": "Merck KGaA", "MTX.DE": "MTU Aero Engines", "MUV2.DE": "Munich Re",
    "P911.DE": "Porsche AG", "PAH3.DE": "Porsche Automobil Holding", "QIA.DE": "Qiagen",
    "RHM.DE": "Rheinmetall", "SRT3.DE": "Sartorius", "SHL.DE": "Siemens Healthineers",
    "SY1.DE": "Symrise", "VNA.DE": "Vonovia", "ZAL.DE": "Zalando",
    "1COV.DE": "Covestro", "PUM.DE": "Puma",
    # ── Royaume-Uni - FTSE 100 (compléments) ───────────────────────────────
    "BHP.L": "BHP Group", "AAL.L": "Anglo American", "REL.L": "RELX",
    "NG.L": "National Grid", "CPG.L": "Compass Group", "RR.L": "Rolls-Royce",
    "VOD.L": "Vodafone", "BT-A.L": "BT Group", "BARC.L": "Barclays",
    "LLOY.L": "Lloyds Banking Group", "STAN.L": "Standard Chartered",
    "NWG.L": "NatWest Group", "PRU.L": "Prudential", "LGEN.L": "Legal & General",
    "AV.L": "Aviva", "ADM.L": "Admiral Group", "FLTR.L": "Flutter Entertainment",
    "RMV.L": "Rightmove", "SGRO.L": "Segro", "RKT.L": "Reckitt Benckiser",
    "SN.L": "Smith & Nephew", "HLN.L": "Haleon", "NXT.L": "Next", "JD.L": "JD Sports",
    "KGF.L": "Kingfisher", "MKS.L": "Marks & Spencer", "TW.L": "Taylor Wimpey",
    "PSN.L": "Persimmon", "HL.L": "Hargreaves Lansdown", "IMB.L": "Imperial Brands",
    "BATS.L": "British American Tobacco", "EXPN.L": "Experian", "WPP.L": "WPP",
    "IAG.L": "International Airlines Group", "EZJ.L": "easyJet", "RTO.L": "Rentokil Initial",
    "HLMA.L": "Halma", "SBRY.L": "Sainsbury's", "ABF.L": "Associated British Foods",
    "SSE.L": "SSE",
    # ── Espagne - IBEX 35 ──────────────────────────────────────────────────
    "ITX.MC": "Inditex", "BBVA.MC": "BBVA", "CLNX.MC": "Cellnex Telecom",
    "CABK.MC": "CaixaBank", "FER.MC": "Ferrovial", "ACS.MC": "ACS Group",
    "REP.MC": "Repsol", "ELE.MC": "Endesa", "REE.MC": "Redeia (Red Eléctrica)",
    "AMS.MC": "Amadeus IT Group", "MAP.MC": "Mapfre", "NTGY.MC": "Naturgy",
    "SAB.MC": "Banco Sabadell", "GRF.MC": "Grifols", "IAG.MC": "International Airlines Group",
    "ANA.MC": "Acciona", "IDR.MC": "Indra Sistemas",
    # ── Italie - FTSE MIB ──────────────────────────────────────────────────
    "RACE.MI": "Ferrari", "UCG.MI": "UniCredit", "MB.MI": "Mediobanca",
    "G.MI": "Generali", "STM.MI": "STMicroelectronics", "PRY.MI": "Prysmian",
    "MONC.MI": "Moncler", "BC.MI": "Brunello Cucinelli", "FBK.MI": "FinecoBank",
    "LDO.MI": "Leonardo", "NEXI.MI": "Nexi", "CPR.MI": "Campari", "SRG.MI": "Snam",
    "TRN.MI": "Terna", "BAMI.MI": "Banco BPM", "STLAM.MI": "Stellantis",
    # ── Suisse - SMI (compléments) ─────────────────────────────────────────
    "UBSG.SW": "UBS Group", "ZURN.SW": "Zurich Insurance", "ABBN.SW": "ABB",
    "CFR.SW": "Richemont", "LONN.SW": "Lonza Group", "SIKA.SW": "Sika",
    "PGHN.SW": "Partners Group", "KNIN.SW": "Kühne + Nagel", "GIVN.SW": "Givaudan",
    "SREN.SW": "Swiss Re", "HOLN.SW": "Holcim", "GEBN.SW": "Geberit",
    "SOON.SW": "Sonova", "LISN.SW": "Lindt & Sprüngli",
    # ── Crypto (compléments) ───────────────────────────────────────────────
    "TON-USD": "Toncoin", "TRX-USD": "TRON", "USDT-USD": "Tether",
    "USDC-USD": "USD Coin", "DAI-USD": "Dai", "AR-USD": "Arweave",
    "LPT-USD": "Livepeer", "COMP-USD": "Compound", "BAL-USD": "Balancer",
    "1INCH-USD": "1inch", "SUSHI-USD": "SushiSwap", "ENJ-USD": "Enjin Coin",
    "EOS-USD": "EOS", "DASH-USD": "Dash",
    # ── Matières premières (compléments) ───────────────────────────────────
    "ZN=F": "Zinc", "PB=F": "Plomb", "NI=F": "Nickel",
}


@router.get("/scan/{market_key}")
@limiter.limit("2/minute")
async def scan_market(
    request: Request,
    market_key: str,
    min_score: int = Query(default=60, ge=0, le=100),
    limit: int = Query(default=20, le=50),
    opportunity_type: str = Query(default="all"),
    # Scanning on one timeframe and opening the analysis on another is the
    # surest way to contradict yourself. The client sends the timeframe its
    # trading style will land on.
    timeframe: str = Query(default="1d", pattern="^(5m|15m|30m|1h|4h|1d|3d|1w|1mo)$"),
    direction: str = Query(default="both", pattern="^(long|short|both)$"),
    zones: str = Query(default="", description="EUROPE,USA,CRYPTO… — leur RÉUNION"),
    places: str = Query(default="", description="PARIS,FRANCFORT,… — vide = toutes"),
    classes: str = Query(default="", description="ACTION,CRYPTO,… — vide = toutes"),
    stream: bool = Query(default=False, description="Diffuser chaque actif dès qu'il est scoré"),
    current_user: dict = Depends(get_current_user),
):
    """Scan a market for opportunities — parallel, enriched scoring (RSI+MACD+EMA+Volume+Momentum)"""
    from config import MARKETS

    # ── Quota check ────────────────────────────────────────────────────────
    quota = await _check_scan_limit(current_user)
    if not quota["can_scan"]:
        raise HTTPException(
            status_code=429,
            detail={
                "message": ("Vous avez fait toutes vos recherches du jour dans le Scanner à critères. Elles reviennent demain."
                            + premium_en_permet_plus("scanner_scans_per_day", quota["daily_limit"])),
                "scans_today": quota["scans_today"],
                "daily_limit": quota["daily_limit"],
                "remaining": 0,
                "next_reset": quota.get("next_reset"),
            }
        )

    # L'HORIZON DÉCLARÉ, lu une fois pour tout le scan. Le client envoie déjà
    # l'unité de temps que son style vise, mais l'unité ne dit pas le style :
    # « 1d » sert aussi bien au swing qu'au long terme, et ces deux profils ne
    # doivent pas recevoir le même conseil sur un rebond à contre-tendance.
    _style = await _horizon_utilisateur(current_user)
    # Le risque par trade, lu de même : un profil agressif, en journalier, voit
    # aussi les achats dès 55 — la règle de l'analyse, pour que le scanner et
    # la page d'analyse ne se contredisent pas.
    _seuil = seuil_achat(await risque_utilisateur(current_user), timeframe)
    # L'exigence par défaut (60) suit ce seuil ; une exigence choisie à la main
    # reste celle de l'utilisateur.
    _exigence_long = _seuil if min_score == SEUIL_ACHAT else min_score

    fetch_period, fetch_interval, fetch_resample = TIMEFRAME_FETCH.get(timeframe, ("2y", "1d", None))

    # L'univers se compose sur deux axes indépendants — les places et les
    # classes d'actifs — parce que « un marché à la fois » ne permettait
    # d'exprimer ni « uniquement Paris », ni « tout sauf la crypto », ni
    # aucun mélange. Le segment d'URL reste accepté pour ne rien casser de ce
    # qui existe, mais il n'est plus que l'un des trois filtres possibles.
    market_key = market_key.upper()
    want_places = [p.strip().upper() for p in (places or "").split(",") if p.strip()]
    want_classes = [c.strip().upper() for c in (classes or "").split(",") if c.strip()]
    want_markets: list[str] = []
    if market_key and market_key != "ALL":
        if market_key not in MARKETS:
            raise HTTPException(status_code=404, detail="Ce marché n'existe pas.")
        want_markets = [market_key]

    # Les ZONES s'unissent, les places et classes se croisent : ce sont deux
    # façons de désigner un univers, pas deux réglages du même. « Europe ET
    # crypto » n'a de sens qu'en réunion — aucune crypto ne cote à Paris — et
    # c'est pourtant la combinaison la plus naturelle à demander. Les zones
    # priment donc quand elles sont fournies ; les axes fins restent pour qui
    # veut composer exactement.
    want_zones = [z.strip().upper() for z in (zones or "").split(",") if z.strip()]
    if want_zones:
        assets = resolve_zones(want_zones)
        if want_classes:
            assets = [a for a in assets if classify(a)[0] in want_classes]
    else:
        assets = resolve_universe(places=want_places, classes=want_classes,
                                  markets=want_markets)
    if not assets:
        raise HTTPException(
            status_code=400,
            detail="Aucun actif ne correspond à cette sélection. Élargissez les places ou les classes."
        )

    async def _analyze(symbol: str):
        """Score one asset with the SAME engine, on the SAME history, as the
        analysis page the user lands on after clicking the row.

        This used to be a private simplified scorer (RSI/MACD/EMA/volume only)
        running on a fixed 3-month daily history, while the analysis page ran
        compute_score() on the timeframe of the user's trading style, with its
        own trend rule and its own signal thresholds. Four independent sources
        of disagreement: the scanner could label an asset HAUSSIER and the
        analysis open on a red bearish panel for the same asset, at the same
        moment. Everything below now goes through the shared engine."""
        try:
            # Use the batched frame when we have it; fall back per symbol
            # for anything the batch did not return.
            hist = prewarmed.get(symbol.upper())
            if hist is None:
                hist = await fetch_ohlcv(symbol, period=fetch_period, interval=fetch_interval)
            if fetch_resample:
                hist = resample_ohlcv(hist, fetch_resample)
            hist = bougies_notees(hist, timeframe)
            if hist is None or len(hist) < 20:
                return None
            # LE SCANNER NE PROPOSE PAS CE QUE L'ANALYSE REFUSE. Un actif sans
            # cotation réelle (ARB-USD à 0,0006 $, 19 séances sans échange)
            # sortait en tête d'un scan crypto avec stop = objectif = prix. La
            # même règle de liquidité que la page d'analyse, avant le score.
            if blocage_liquidite(liquidite(hist, symbol, {"1w": 5, "1mo": 21}.get(timeframe, 1.0))):
                return None
            if float(hist["Close"].iloc[-1]) <= 0:
                return None

            close = hist["Close"].astype(float)
            high  = hist["High"].astype(float)
            low   = hist["Low"].astype(float)
            vol   = hist["Volume"].astype(float)
            n     = len(close)

            price = float(close.iloc[-1])
            _lp = live_px.get(symbol.upper())
            if _lp and _lp.get("price"):
                price = float(_lp["price"])
            if price <= 0:
                return None

            S = compute_score(high, low, close, vol, current_price=price,
                              partial_last=derniere_bougie_en_cours(hist, timeframe),
                              extension=extension_validee(timeframe),
                              jours_par_bougie=jours_par_bougie(hist, timeframe))
            final_score = S["final_score"]
            ups   = list(S["bullish_signals"])
            downs = list(S["bearish_signals"])

            # Same higher-timeframe confirmation the analysis applies. Skipping
            # it here would leave an 8-point gap — enough to show BUY in the
            # scanner and HOLD on the analysis page for the same asset.
            _htf = htf_from_primary(hist, timeframe)   # derived, no second download
            if _htf:
                try:
                    _htf_interval, _htf_closes = _htf
                    _h_trend = htf_trend(_htf_closes)
                    final_score, _al, _bn, _rn = apply_htf_gate(final_score, _h_trend, _htf_interval)
                    if _bn: ups.append(_bn)
                    if _rn: downs.append(_rn)
                except Exception:
                    pass

            # Same market context the analysis applies, from the shared bars.
            _bench = benchmark_for(symbol)
            _ctx = None
            if _bench and _bench in bench_bars:
                try:
                    _bb = bench_bars[_bench]
                    if _bb is not None and not _bb.empty:
                        _ctx = compute_market_context(close, _bb["Close"], _bench)
                        final_score, _cb, _cr = apply_context_gate(final_score, _ctx)
                        if _cb: ups.append(_cb)
                        if _cr: downs.append(_cr)
                except Exception:
                    pass

            # Même porte des figures que l'analyse : sans elle, le jour où une
            # figure gagnerait un poids, le scanner et l'analyse donneraient
            # deux scores différents au même actif.
            if figures_actives():
                final_score, _fb, _fr, _ = appliquer_figures(final_score, hist, timeframe, price)
                ups.extend(_fb)
                downs.extend(_fr)

            score = int(round(final_score))
            ema20_last = float(S["ema20"].iloc[-1])
            ema50_last = float(S["ema50"].iloc[-1])
            trend_en   = derive_trend(price, ema20_last, ema50_last)
            signal     = derive_signal(final_score)

            rsi        = float(S["current_rsi"])
            vol_ratio  = float(S["volume_ratio"])
            macd_above = float(S["macd"].iloc[-1]) > float(S["signal"].iloc[-1])
            macd_cross = macd_above and float(S["macd"].iloc[-2]) <= float(S["signal"].iloc[-2])

            # ── Performance over the fetched history ───────
            chg_1d = float((price - close.iloc[-2]) / close.iloc[-2] * 100) if n >= 2 else 0.0
            chg_1w = variation(close, "semaine", price) or 0.0
            chg_1m = variation(close, "mois", price) or 0.0

            # ── Structure ──────────────────────────────────
            # Deux échelles, et la distinction compte.
            #
            # Les extrêmes de TOUT l'historique servent à dire « proche de son
            # plus haut » — c'est bien la question posée. Mais ils ne peuvent
            # pas servir de niveaux d'invalidation : sur deux ans d'historique,
            # le plus bas d'une action à 25 € était à 12,67 €, et annoncer
            # « sous 12,67 le scénario tombe » ne veut rien dire. Un niveau
            # qu'on ne verra pas de l'année n'invalide rien.
            #
            # Les niveaux ACTIONNABLES se lisent donc sur la période récente —
            # une quarantaine de bougies, soit deux mois en journalier —, la
            # fenêtre où le prix a réellement buté.
            high_hist = float(high.max())
            low_hist  = float(low.min())
            _w = min(len(close), max(20, min(60, n // 4)))
            recent_high = float(high.iloc[-_w:].max())
            recent_low  = float(low.iloc[-_w:].min())
            near_breakout = (price / high_hist) >= 0.96 if high_hist > 0 else False
            near_support  = (price / low_hist) <= 1.10 if low_hist > 0 else False
            pct_from_high = (price - high_hist) / high_hist * 100 if high_hist > 0 else 0.0

            bb_up  = float(S["bb_upper"].iloc[-1])
            bb_low = float(S["bb_lower"].iloc[-1])
            bb_mid = float(S["bb_mid"].iloc[-1])
            bb_squeeze = (bb_up - bb_low) / bb_mid * 100 < 5.0 if bb_mid else False
            vol_spike = vol_ratio > 1.8

            # ── Opportunity tags (kept for the signal filter) ──
            tags = []
            opp_type = "momentum"
            if macd_cross:
                tags.append("Croisement MACD"); opp_type = "breakout"
            if rsi < 35:
                tags.append(f"RSI survendu ({nombre_fr(rsi, 0)})"); opp_type = "reversal"
            if vol_spike:
                tags.append(f"Vol. ×{nombre_fr(vol_ratio, 1)}")
            if near_breakout:
                tags.append("Proche du plus haut"); opp_type = "breakout"
            if bb_squeeze:
                tags.append("Squeeze BB"); opp_type = "breakout"
            if chg_1w > 5 and not tags:
                tags.append(f"+{nombre_fr(chg_1w, 1)}% / semaine")
            if near_support and rsi < 40:
                tags.append("Rebond support"); opp_type = "reversal"
            opportunity = " · ".join(tags[:2]) if tags else "Momentum"

            # ── Why this asset ranks here ──────────────────
            # Built from the very conviction signals the analysis page prints,
            # so the scanner and the analysis describe the asset in the same
            # words. Leading drivers first, main drag after a "mais".
            lead  = ups[:2] if downs else ups[:3]
            if not lead:
                lead, downs = downs[:2], []
            reason = ", ".join(lead)
            if downs and lead:
                reason += f", mais {downs[0].lower()}"
            reason = (reason[:1].upper() + reason[1:] + ".") if reason else ""

            # Une phrase, pas une liste de cases cochées. Les niveaux passés
            # ici sont ceux du même historique que le score : le lecteur voit
            # la configuration ET ce qui l'invalide, qui manquait entièrement.
            _cls, _place = classify(symbol)
            opp = describe_opportunity(
                symbol=symbol, price=price, rsi=rsi, volume_ratio=vol_ratio,
                macd_cross=macd_cross, macd_above=macd_above,
                near_breakout=near_breakout, bb_squeeze=bb_squeeze,
                pct_from_high=pct_from_high,
                support=recent_low if recent_low > 0 else None,
                resistance=recent_high if recent_high > 0 else None,
                ema20=ema20_last, ema50=ema50_last,
                chg_1w=chg_1w, chg_1m=chg_1m,
                trend=trend_en, signal=signal, score=float(score),
                # L'horizon déclaré : c'est lui qui décide si un rebond à
                # contre-tendance est une opération ou une distraction.
                style=_style,
                seuil_achat=_seuil,
            )

            return {
                "symbol":        symbol,
                "name":          ASSET_NAMES.get(symbol, symbol),
                "place":         _place,
                "asset_class":   _cls,
                "setup":         opp["setup"],
                "family":        opp["family"],
                "headline":      opp["headline"],
                "action":        opp["action"],
                # « long », « short » ou « aucun », et la raison — adossée à
                # l'horizon de l'utilisateur, pas au seul score.
                "sens":          opp["sens"],
                # En intraday, le moteur n'a pas d'avantage mesuré : le
                # conseil reste une lecture, et la carte le dit.
                "sens_phrase":   opp["sens_phrase"] + (
                    " En intraday, le moteur n'a pas d'avantage mesuré après frais : "
                    "une lecture, pas une proposition."
                    if timeframe in INTRADAY_SANS_AVANTAGE and opp["sens"] == "long" else ""),
                # Entrée, objectif, invalidation — ce que l'écran d'analyse
                # reprendra pour expliquer d'où vient la sélection.
                "plan":          opp["plan"],
                "price":         round(price, 4),
                "change":        round(chg_1d, 2),
                "change_1w":     round(chg_1w, 2),
                "change_1m":     round(chg_1m, 2),
                "score":         score,
                "signal":        signal,
                "rsi":           round(rsi, 1),
                "volume_ratio":  round(vol_ratio, 2) if S["has_volume"] else None,
                # French labels are what the table renders; the shared helper
                # speaks the analysis page's language.
                "trend":         {"BULLISH": "HAUSSIER", "BEARISH": "BAISSIER"}.get(trend_en, "NEUTRE"),
                "opportunity":   opportunity,
                "reason":        reason,
                "opp_type":      opp_type,
                "macd_signal":   "HAUSSIER" if macd_above else "BAISSIER",
                "support":       _px(recent_low),
                "resistance":    _px(recent_high),
                # Le repère de la phrase actionnable : Nord le relit face au stop
                # qu'il propose (accorder_repere).
                "ema20":         round(ema20_last, 6),
                "near_breakout": near_breakout,
                "pct_from_high": round(pct_from_high, 1),
                "market_regime": (_ctx or {}).get("regime"),
                "relative_strength": (_ctx or {}).get("relative_strength"),
            }
        except Exception:
            return None

    # ── Run ALL assets in parallel (batches of 30) ──────────────────────
    # A semaphore rather than sequential batches of 30. Batching made every
    # asset wait for the slowest member of its batch, and 30 in flight filled
    # the whole shared I/O pool — the rest of the site stalled for the duration
    # of a scan. The cap stays below the pool size so interactive requests keep
    # threads available while a scan runs.
    # The analysis page overrides the last close with a live price. Without the
    # same override the scanner can place an asset on the wrong side of an EMA
    # and label it HAUSSIER while the analysis says NEUTRE. fetch_prices is
    # batched, so this is one request for the whole universe.
    live_px: dict = {}
    if not stream:
        try:
            live_px = (await fetch_prices(assets) or {}) if cours_en_direct_utiles(assets) else {}
        except Exception:
            live_px = {}

    # Pre-warm the bar cache in bulk. Yahoo serves many tickers per request,
    # so the full universe goes from ~800 downloads to ~17. The per-symbol
    # path below is unchanged — it now simply finds everything in cache, and
    # any ticker the batch skipped is still fetched individually.
    prewarmed: dict = {}
    if not stream:
        try:
            prewarmed = await prewarm_ohlcv(assets, period=fetch_period, interval=fetch_interval)
        except Exception as exc:
            logger.warning("prewarm failed, falling back to per-symbol: %s", exc)

    # Benchmarks for the whole universe are a handful of indices: fetched once
    # and reused for every asset, so market context costs one extra request.
    bench_bars: dict = {}

    async def _load_benchmarks():
        """Les indices de référence : une poignée, partagés par tout l'univers."""
        try:
            _benches = sorted({b for s in assets if (b := benchmark_for(s))})
            if not _benches:
                return
            got = await prewarm_ohlcv(_benches, period=fetch_period, interval=fetch_interval)
            if fetch_resample:
                got = {k: resample_ohlcv(v, fetch_resample) for k, v in got.items()}
            bench_bars.update({k: bougies_notees(v, timeframe) for k, v in got.items()})
        except Exception as exc:
            logger.warning("benchmark prewarm failed: %s", exc)

    if not stream:
        await _load_benchmarks()

    # ── Le sens demandé ──────────────────────────────────────────────────
    #
    # Le score du moteur est orienté à la HAUSSE : 80 veut dire « bonne
    # configuration acheteuse », 20 veut dire l'inverse — pas « mauvais ».
    # Filtrer bêtement sur « score >= min_score » ne pouvait donc jamais
    # rendre une seule idée à la vente, et une demande de short serait
    # revenue vide en laissant croire qu'il n'y a rien à vendre.
    #
    # Un short est donc cherché de l'autre côté de l'échelle, avec la même
    # exigence : à exigence 70, on garde les scores <= 30.
    seuil_bas = 100 - min_score

    def _garde(r: dict) -> bool:
        if opportunity_type != "all" and r["opp_type"] != opportunity_type:
            return False
        if direction == "long":
            return r["score"] >= _exigence_long
        # Strictement sous 40 : à l'exigence 60, le miroir « <= 40 » gardait
        # un score de 40, que le moteur classe NEUTRE et pour lequel aucun
        # sens n'est conseillé.
        vente = r["score"] <= seuil_bas and r["score"] < 40
        if direction == "short":
            return vente
        return r["score"] >= _exigence_long or vente

    def _rang(r: dict) -> float:
        """Les achats d'abord, puis les neutres, les scores bas en dernier.

        Le tri se faisait sur l'écart à 50 « quel que soit le sens » : un 20
        passait devant un 70. Depuis que le moteur ne propose plus de vente
        à découvert, un score bas veut dire « pas le moment d'acheter » — il
        n'a rien à faire en tête de liste.

        Ce que le tri NE fait PAS, et pourquoi. Mesuré chaque vendredi sur
        40 actifs et 5 ans (plan swing) : parmi les actifs à 60 ou plus,
        prendre les 3 replis les plus profonds, ou les 3 meilleurs scores,
        ne fait pas mieux que les prendre tous (+0,29 R et +0,27 R contre
        +0,33 R par trade sur la période jamais vue). Le rang à l'intérieur
        des achats n'est donc pas une promesse, et l'écran ne le présente
        pas comme tel."""
        return r["score"]

    # ── NIMBO VÉRIFIE CHAQUE OPPORTUNITÉ RETENUE ──────────────────────────
    #
    # Le scanner partageait le SCORE de l'analyse, pas sa DÉCISION. Il
    # étiquetait « long » ou « short » d'après le score et l'horizon, alors
    # que Nord, sur la page d'analyse, ne propose qu'après toutes ses portes :
    # rapport gain/risque jusqu'au premier obstacle, historique du plan sur
    # l'actif, liquidité, qualité des données, vente à découvert non prouvée,
    # intraday. On cliquait sur un « long » et Nord ne proposait rien.
    #
    # Les opportunités gardées passent donc par la fonction d'analyse
    # elle-même, aux réglages du profil (mêmes multiples d'ATR que l'écran,
    # lib/tradingStyle.ts). Le sens, le stop, l'objectif et la raison
    # affichés sont ceux que Nord montrera au clic, et quand il ne propose
    # rien, la carte dit pourquoi et quand revenir.
    _PLAN_STYLE = {"scalp": (4.0, 6.0, 0.0), "day": (4.0, 6.0, 0.05),
                   "swing": (1.5, 4.5, 0.2), "long": (2.0, 6.0, 0.45)}
    _risque_profil = await risque_utilisateur(current_user)

    from starlette.requests import Request as _Req
    _sl_atr, _tp_atr, _fund_w = _PLAN_STYLE.get(_style, _PLAN_STYLE["day"])
    _req_verif = _Req({"type": "http", "method": "GET", "path": "/", "query_string": b"",
                       "headers": [(b"x-nimbo-scanner", b"1")], "client": ("127.0.0.1", 0)})
    _sem_verif = asyncio.Semaphore(4)

    async def _verifier(r: dict) -> dict:
        """L'avis de Nord sur une opportunité, posé sur la ligne elle-même."""
        async with _sem_verif:
            try:
                a = await analyze_asset.__wrapped__(
                    request=_req_verif, symbol=r["symbol"], timeframe=timeframe,
                    sl_atr=_sl_atr, tp_atr=_tp_atr, fund_weight=_fund_w,
                    style=_style, risk_level=_risque_profil, current_user=current_user)
            except Exception as e:
                logger.info("confirmation %s : %s", r.get("symbol"), e)
                return r
        n = (a or {}).get("nimbo") or {}
        rk = (a or {}).get("risk") or {}
        r["nimbo"] = {
            "propose": bool(n.get("propose")),
            "sens": n.get("sens"),
            "raison": n.get("raison"),
            "revoir": n.get("revoir"),
            "stop": rk.get("suggested_sl") if n.get("propose") else None,
            "objectif": rk.get("suggested_tp") if n.get("propose") else None,
            "rr": rk.get("risk_reward") if n.get("propose") else None,
        }
        r["sens"] = n.get("sens") or "aucun"
        # La phrase du repère, accordée au plan affiché : un stop au-dessus de
        # la moyenne « à tenir », ou un achat sous la moyenne « à repasser »,
        # se disent au lieu de se contredire.
        r["action"] = accorder_repere(
            r.get("action") or "", ema20=r.get("ema20"), price=float(r.get("price") or 0),
            stop=r["nimbo"]["stop"], sens=n.get("sens") if n.get("propose") else None)
        if n.get("propose"):
            r["sens_phrase"] = ("Position short possible : toutes les vérifications passent" if n.get("sens") == "short"
                                else "Position longue possible : toutes les vérifications passent") + (
                f", 1 risqué pour {nombre_fr(rk['risk_reward'], 1)} visé."
                if rk.get("risk_reward") else ".")
        else:
            # La première phrase de la raison : le détail chiffré est sur
            # l'analyse, la carte du scanner dit l'essentiel.
            raison = (n.get("raison") or "le moteur ne voit pas de plan assez net").split(". ")[0].rstrip(".")
            r["sens_phrase"] = f"Les vérifications ne passent pas toutes : {raison[:1].lower() + raison[1:]}."
        return r

    async def _confirmer(rows: list) -> None:
        await asyncio.gather(*[_verifier(r) for r in rows])
        # Ce que Nord propose passe devant, puis le reste par score.
        rows.sort(key=lambda r: (bool((r.get("nimbo") or {}).get("propose")), r["score"]), reverse=True)

    gate = asyncio.Semaphore(_SCAN_CONCURRENCY)

    async def _analyze_gated(symbol: str):
        async with gate:
            return await _analyze(symbol)

    # ── Diffusion au fil de l'eau ────────────────────────────────────────
    #
    # Un scan de 56 valeurs parisiennes prend 45 secondes ; l'univers entier
    # en compte plus de 900. Attendre la fin pour tout afficher d'un coup, c'est une
    # minute de sablier devant lequel on ne sait pas si quelque chose
    # travaille.
    #
    # En mode flux, chaque actif part DÈS QU'IL EST SCORÉ. L'écran se remplit
    # en direct : le compteur monte, les places s'allument, les opportunités
    # se rangent au fur et à mesure. L'animation n'est pas une barre de
    # progression simulée sur une durée devinée — elle montre le travail réel.
    #
    # Les actifs écartés sont annoncés aussi (« seen »), sans leur charge
    # utile : c'est ce qui permet de montrer le balayage complet sans envoyer
    # 900 objets dont on n'affichera qu'une poignée.
    if stream:
        async def _events():
            # L'univers part en premier, avant la moindre requête réseau.
            # Mesuré : la préparation — cours en direct puis indices de
            # référence — occupait 56 secondes AVANT que le flux ne s'ouvre.
            # L'écran restait vide pendant ce temps, alors qu'il a déjà tout
            # ce qu'il faut pour dessiner l'univers et commencer à vivre.
            yield _json.dumps({
                "type": "start", "total": len(assets), "symbols": assets,
                "timeframe": timeframe, "min_score": min_score, "seuil_achat": _seuil,
            }) + "\n"

            # SÉANCES FERMÉES : PAS DE LECTURE EN DIRECT. Un vendredi soir,
            # dix secondes à lire des cours qui n'ont pas bougé depuis la
            # clôture, devant un écran à « 0 / 423 ». La dernière clôture est
            # le cours ; on le dit, et on passe à l'analyse.
            if cours_en_direct_utiles(assets):
                yield _json.dumps({"type": "phase", "phase": "prices",
                                   "label": "Lecture des derniers cours"}) + "\n"
                try:
                    live_px.update(await fetch_prices(assets) or {})
                except Exception:
                    pass
            else:
                yield _json.dumps({"type": "phase", "phase": "prices",
                                   "label": "Séances fermées : cours de la dernière clôture"}) + "\n"

            yield _json.dumps({"type": "phase", "phase": "benchmarks",
                               "label": "Chargement des indices de référence"}) + "\n"
            await _load_benchmarks()

            yield _json.dumps({"type": "phase", "phase": "scan",
                               "label": "Analyse des actifs"}) + "\n"

            kept: list = []
            analyzed_n = 0
            # LA VÉRIFICATION DÉMARRE PENDANT LE BALAYAGE. Le balayage attend
            # surtout le réseau ; la vérification, elle, calcule (le rejeu de
            # l'historique du plan, deux secondes par actif). Les enchaîner
            # additionnait les deux attentes ; les superposer, c'est n'en
            # payer qu'une. Chaque opportunité retenue part donc en
            # vérification dès qu'elle est retenue, et son avis est diffusé
            # dès qu'il est prêt.
            verifs: dict = {}
            avis_prets: asyncio.Queue = asyncio.Queue()

            async def _verifier_et_signaler(r: dict) -> None:
                await _verifier(r)
                await avis_prets.put(r)

            def _vider_avis():
                out = []
                while not avis_prets.empty():
                    r = avis_prets.get_nowait()
                    out.append(_json.dumps({"type": "nimbo", "done": None, "total": None,
                                            "item": _sanitize(r)}) + "\n")
                return out
            done_n = 0

            # PAR PAQUETS, et c'est tout l'intérêt.
            #
            # Le premier jet diffusait bien chaque actif dès qu'il était scoré
            # — et les 56 résultats arrivaient quand même tous à la même
            # seconde. L'horodatage l'a montré : 36,7 s pour le premier, 37,6 s
            # pour le dernier. Le goulot n'est pas le scoring mais le
            # téléchargement groupé, fait EN ENTIER avant la moindre analyse.
            # Diffuser au fil de l'eau par-dessus, c'était habiller une attente
            # immobile d'une animation qui ne montrait rien.
            #
            # On télécharge donc paquet par paquet, et chaque paquet est scoré
            # dès qu'il est là. Le premier résultat tombe après un paquet, pas
            # après l'univers entier.
            CHUNK = 40
            paquets = [assets[i:i + CHUNK] for i in range(0, len(assets), CHUNK)]
            for paquet in paquets:
                try:
                    got = await prewarm_ohlcv(paquet, period=fetch_period,
                                              interval=fetch_interval)
                    prewarmed.update(got)
                except Exception as exc:
                    logger.warning("prewarm paquet: %s", exc)

                tasks = [asyncio.create_task(_analyze_gated(sym)) for sym in paquet]
                try:
                    for fut in asyncio.as_completed(tasks):
                        r = await fut
                        done_n += 1
                        if r is None:
                            yield _json.dumps({"type": "skip", "done": done_n}) + "\n"
                            continue
                        analyzed_n += 1
                        keep = _garde(r)
                        for ligne in _vider_avis():
                            yield ligne
                        if keep:
                            kept.append(r)
                            # Plafonné : à l'exigence « Large » sur tout
                            # l'univers, des centaines d'actifs sont retenus.
                            if len(verifs) < limit + 10:
                                verifs[r["symbol"]] = asyncio.create_task(_verifier_et_signaler(r))
                            yield _json.dumps({"type": "result", "done": done_n,
                                               "item": _sanitize(r)}) + "\n"
                        else:
                            yield _json.dumps({
                                "type": "seen", "done": done_n,
                                "symbol": r["symbol"], "score": r["score"],
                                "place": r.get("place"),
                            }) + "\n"
                finally:
                    # Un client qui ferme l'onglet ne doit pas laisser des
                    # centaines de tâches tourner pour personne.
                    for t in tasks:
                        if not t.done():
                            t.cancel()

            await _record_scan(current_user["id"], market_key)
            q = await _check_scan_limit(current_user)
            kept.sort(key=_rang, reverse=True)
            retenus = kept[:limit]
            garder = {r["symbol"] for r in retenus}
            for sym, t in verifs.items():
                if sym not in garder and not t.done():
                    t.cancel()
            for r in retenus:
                if r["symbol"] not in verifs:
                    verifs[r["symbol"]] = asyncio.create_task(_verifier_et_signaler(r))
            a_attendre = [verifs[r["symbol"]] for r in retenus]
            deja = sum(1 for t in a_attendre if t.done())
            yield _json.dumps({"type": "phase", "phase": "nimbo", "total": len(retenus), "deja": deja,
                               "label": "Nord vérifie chaque opportunité"}) + "\n"
            for ligne in _vider_avis():
                yield ligne
            faits = deja
            for fut in asyncio.as_completed([t for t in a_attendre if not t.done()]):
                try:
                    await fut
                except Exception:
                    pass
                faits += 1
                for ligne in _vider_avis():
                    yield ligne
                yield _json.dumps({"type": "phase", "phase": "nimbo", "total": len(retenus), "deja": faits,
                                   "label": "Nord vérifie chaque opportunité"}) + "\n"
            for ligne in _vider_avis():
                yield ligne
            retenus.sort(key=lambda r: (bool((r.get("nimbo") or {}).get("propose")), r["score"]), reverse=True)
            yield _json.dumps({
                "type": "done",
                "total_scanned": len(assets),
                "total_analyzed": analyzed_n,
                "kept": len(kept),
                "results": [_sanitize(r) for r in retenus],
                "quota": {
                    "scans_today": q["scans_today"], "daily_limit": q["daily_limit"],
                    "remaining": q["remaining"], "is_premium": q["is_premium"],
                    "next_reset": q.get("next_reset"),
                },
            }) + "\n"

        return StreamingResponse(
            _events(),
            media_type="application/x-ndjson",
            # Sans cet en-tête, un proxy qui met en tampon réduit le flux à
            # une seule livraison finale — soit exactement ce qu'on évitait.
            headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
        )

    all_results = await asyncio.gather(*[_analyze_gated(s) for s in assets])

    analyzed = [r for r in all_results if r is not None]
    results = [r for r in analyzed if _garde(r)]
    results.sort(key=_rang, reverse=True)
    results = results[:limit]
    await _confirmer(results)

    # Record the scan usage (non-blocking)
    await _record_scan(current_user["id"], market_key)
    # Refresh quota after recording
    new_quota = await _check_scan_limit(current_user)

    return {
        "market":         market_key,
        "timeframe":      timeframe,
        "min_score":      min_score,
        "seuil_achat":    _seuil,
        "total_scanned":  len(assets),
        # Requested vs actually priced. A gap means some tickers returned no
        # data — better surfaced than silently shrinking the universe.
        "total_analyzed": len(analyzed),
        "results":        results[:limit],
        "quota": {
            "scans_today": new_quota["scans_today"],
            "daily_limit": new_quota["daily_limit"],
            "remaining":   new_quota["remaining"],
            "is_premium":  new_quota["is_premium"],
            "next_reset":  new_quota.get("next_reset"),
        }
    }


@router.get("/{symbol}/chart")
@limiter.limit("10/minute")
async def get_chart_data(
    request: Request,
    symbol: str,
    timeframe: str = Query(default="1d", pattern="^(5m|15m|30m|1h|4h|1d|3d|1w|1mo)$"),
    current_user: dict = Depends(get_current_user),
):
    """Return OHLCV candles + technical overlays + future projection (premium only)."""
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    symbol = symbol.upper()
    if not await is_user_premium(current_user):
        raise HTTPException(
            status_code=403, detail="Cette fonctionnalité est réservée aux membres Premium"
        )

    period_map = {
        "5m":  ("5d",   "5m"),
        "15m": ("10d",  "15m"),
        "30m": ("10d",  "30m"),
        "1h":  ("2mo",  "1h"),
        "4h":  ("3mo",  "1h"),
        "1d":  ("1y",   "1d"),
        "3d":  ("2y",   "1d"),
        "1w":  ("3y",   "1wk"),
        "1mo": ("10y",  "1mo"),
    }
    fetch_period, fetch_interval = period_map[timeframe]

    try:
        hist = await fetch_ohlcv(symbol, period=fetch_period, interval=fetch_interval)

        if hist.empty or len(hist) < 10:
            raise HTTPException(status_code=400, detail="Données insuffisantes pour ce symbole")

        # Resample to synthetic intervals not natively supported by yfinance
        if timeframe == "4h":
            hist = hist.resample("4h").agg({
                "Open": "first", "High": "max", "Low": "min",
                "Close": "last", "Volume": "sum"
            }).dropna()
        elif timeframe == "3d":
            hist = hist.resample("3D").agg({
                "Open": "first", "High": "max", "Low": "min",
                "Close": "last", "Volume": "sum"
            }).dropna()

        hist.index = hist.index.tz_localize(None) if hist.index.tzinfo is not None else hist.index

        close = hist["Close"]
        n = len(close)

        # ── Candles ────────────────────────────────────────────────────────────
        candles = []
        for ts, row in hist.iterrows():
            candles.append({
                "time":   int(ts.timestamp()),
                "open":   round(float(row["Open"]),   4),
                "high":   round(float(row["High"]),   4),
                "low":    round(float(row["Low"]),     4),
                "close":  round(float(row["Close"]),  4),
                "volume": int(row["Volume"]),
            })

        # ── EMA overlays ───────────────────────────────────────────────────────
        def _ema_series(span):
            vals = close.ewm(span=span, adjust=False).mean()
            return [
                {"time": int(ts.timestamp()), "value": round(float(v), 4)}
                for ts, v in zip(hist.index, vals)
                if not np.isnan(v)
            ]

        ema20_data  = _ema_series(20)
        ema50_data  = _ema_series(50)
        ema200_data = _ema_series(200) if n >= 200 else []

        # ── Bollinger Bands (20, 2σ) ───────────────────────────────────────────
        bb_mid  = close.rolling(20).mean()
        bb_std  = close.rolling(20).std(ddof=0)   # les mêmes bandes que le score et que la façade
        bb_upper = bb_mid + 2 * bb_std
        bb_lower = bb_mid - 2 * bb_std

        def _bb_series(s):
            return [
                {"time": int(ts.timestamp()), "value": round(float(v), 4)}
                for ts, v in zip(hist.index, s)
                if not np.isnan(v)
            ]

        bollinger = {
            "upper":  _bb_series(bb_upper),
            "middle": _bb_series(bb_mid),
            "lower":  _bb_series(bb_lower),
        }

        # ── Key levels ────────────────────────────────────────────────────────
        recent = hist.tail(20)
        support    = round(float(recent["Low"].min()), 4)
        resistance = round(float(recent["High"].max()), 4)
        pivot      = round((resistance + support + float(close.iloc[-1])) / 3, 4)

        # ── Future projection (précision améliorée) ────────────────────────────
        last_price = float(close.iloc[-1])
        last_ts    = hist.index[-1]

        # -- 1. Régression quadratique à poids exponentiels -------------------
        #    Les données récentes ont un poids proche de 1, les anciennes ~e^-2
        x = np.arange(n, dtype=float)
        w = np.exp(np.linspace(-2.0, 0.0, n))          # poids décroissants vers le passé
        coeffs2 = np.polyfit(x, close.values.astype(float), 2, w=w)

        # Dérivée du polynôme en x=n-1 → tendance instantanée (pente locale)
        # poly ax²+bx+c → dérivée 2ax+b
        local_slope = 2 * coeffs2[0] * (n - 1) + coeffs2[1]

        # -- 2. ATR sur 14 périodes (volatilité réelle des traders) -----------
        _atr_last = atr_wilder(hist["High"], hist["Low"], hist["Close"]).iloc[-1]
        atr14 = float(_atr_last) if not pd.isna(_atr_last) else 0.0
        if atr14 == 0:
            atr14 = float(close.std()) * 0.01

        # -- 3. Facteur RSI : dévie légèrement la trajectoire ----------------
        #    RSI > 60 → léger biais haussier, RSI < 40 → léger biais baissier
        _rsi_last = rsi_wilder(close).iloc[-1]
        current_rsi = float(_rsi_last) if not pd.isna(_rsi_last) else 50.0
        momentum_bias = (current_rsi - 50) / 50 * atr14 * 0.15  # ±15 % d'ATR max

        # -- 4. Mean-reversion vers EMA20 ------------------------------------
        ema20_last = float(close.ewm(span=20, adjust=False).mean().iloc[-1])
        mean_rev_force = (ema20_last - last_price) * 0.08  # rappel doux

        # -- 5. Temps delta entre bougies ------------------------------------
        if n >= 2:
            delta_sec = int((hist.index[-1] - hist.index[-2]).total_seconds())
        else:
            delta_sec = 86400

        # -- 6. Génération des points de projection --------------------------
        n_future = max(8, n // 5)
        projection = []
        for i in range(1, n_future + 1):
            # Tendance quadratique projetée depuis le dernier point
            trend = local_slope * i + coeffs2[0] * i * i * 0.3  # amortir le quadratique
            # Rappel progressif vers EMA + biais RSI (effet décroissant)
            correction = (mean_rev_force + momentum_bias) * np.exp(-i / (n_future * 0.6))
            base = last_price + trend + correction
            # Bandes ATR : s'élargissent en racine du temps (marche aléatoire)
            band = atr14 * (i ** 0.5) * 1.5
            future_ts = int(last_ts.timestamp()) + delta_sec * i
            projection.append({
                "time":  future_ts,
                "value": round(max(base, 0.0001), 4),
                "upper": round(max(base + band, 0.0001), 4),
                "lower": round(max(base - band, 0.0001), 4),
            })

        # Tendance générale de la projection
        proj_trend = "bullish" if local_slope > 0 else "bearish"

        return {
            "symbol":     symbol.upper(),
            "timeframe":  timeframe,
            "candles":    candles,
            "ema20":      ema20_data,
            "ema50":      ema50_data,
            "ema200":     ema200_data,
            "bollinger":  bollinger,
            "projection": projection,
            "projection_meta": {
                "trend":         proj_trend,
                "rsi":           round(current_rsi, 1),
                "atr":           round(atr14, 4),
                "target":        round(projection[-1]["value"], 4) if projection else last_price,
                "target_upper":  round(projection[-1]["upper"], 4) if projection else last_price,
                "target_lower":  round(projection[-1]["lower"], 4) if projection else last_price,
            },
            "levels": {
                "support":    support,
                "resistance": resistance,
                "pivot":      pivot,
            },
        }

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Erreur lors de la récupération des données: {str(e)}")


@router.get("/{symbol}/backtest")
@limiter.limit("3/minute")
async def backtest_symbol(
    request: Request,
    symbol: str,
    timeframe: str = Query(default="1d", pattern="^(1h|4h|1d|1w)$"),
    # Par défaut, la durée de détention du rejeu de l'analyse (voir
    # horizon_rejeu) : le bouton et la page mesurent le même plan.
    horizon: int | None = Query(default=None, ge=1, le=60),
    # The stop and target the backtest walks against. The client sends the
    # multiples of the user's trading profile, so the backtest validates the
    # plan actually shown on screen rather than a generic 2/3 ATR.
    sl_atr: float = Query(default=2.0, ge=0.2, le=10.0),
    tp_atr: float = Query(default=3.0, ge=0.2, le=20.0),
    cost_bps: float = Query(default=10.0, ge=0.0, le=200.0),
    mode: str = Query(default="event", pattern="^(event|overlapping)$"),
    current_user: dict = Depends(get_current_user),
):
    """Walk-forward, triple-barrier backtest of the production engine.

    Replays compute_score() bar by bar with no lookahead, then walks each
    signal forward against the same ATR stop/target the risk plan shows,
    and reports the outcome in R (multiples of risk), gross and net of costs.
    """
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    symbol = symbol.upper()

    period_map = {"1h": ("6mo", "1h"), "4h": ("1y", "1h"), "1d": ("2y", "1d"), "1w": ("5y", "1wk")}
    fetch_period, fetch_interval = period_map[timeframe]

    hist = await fetch_ohlcv(symbol, period=fetch_period, interval=fetch_interval)
    # Yahoo ne sert pas de bougies de 4 h : on les agrège, comme l'analyse.
    # Le backtest « 4h » tournait sur les bougies d'une heure — stop, objectif,
    # horizon et ATR décrivaient un autre plan que celui affiché.
    if timeframe == "4h" and hist is not None and not hist.empty:
        hist = resample_ohlcv(hist, "4h")
    if hist is None or hist.empty or len(hist) < 90:
        raise HTTPException(status_code=400, detail="Historique insuffisant pour un backtest (minimum 90 bougies)")

    # Le marché de référence, comme pour l'analyse : sans lui, le rejeu
    # ne peut pas appliquer la porte de contexte que l'écran applique.
    _bench, _bench_close = benchmark_for(symbol), None
    if _bench:
        try:
            _bh = await fetch_ohlcv(_bench, period=fetch_period, interval=fetch_interval)
            if timeframe == "4h" and _bh is not None and not _bh.empty:
                _bh = resample_ohlcv(_bh, "4h")
            if _bh is not None and not _bh.empty:
                _bench_close = _bh["Close"]
        except Exception:
            _bench_close = None

    loop = asyncio.get_event_loop()
    result = await loop.run_in_executor(
        None,
        lambda: run_backtest(hist, horizon=horizon or horizon_rejeu(timeframe), sl_atr=sl_atr, tp_atr=tp_atr,
                             cost_bps=cost_bps, mode=mode,
                             extension=extension_validee(timeframe),
                             timeframe=timeframe, bench_close=_bench_close,
                             bench_symbol=_bench,
                             jours_par_bougie=jours_par_bougie(hist, timeframe)),
    )

    return _sanitize({
        "symbol": symbol,
        "timeframe": timeframe,
        "period": fetch_period,
        "bars_analyzed": len(hist),
        **result,
        "disclaimer": "Performances passées, sans aucune garantie sur les résultats futurs. Outil éducatif.",
    })
