"""
Market data service — uses yfinance (free, no API key).
Fetches prices, computes RSI, identifies Top/Flop per region.

Ce que la source n'a pas rendu ne se remplace pas : l'actif manque, le RSI vaut None, l'humeur est dite « non lue ».
"""
import asyncio
import logging
from concurrent.futures import ThreadPoolExecutor
from typing import Any, Dict, List, Optional

import numpy as np
import pandas as pd
import yfinance as yf

from ..routes._contrats import suivi
from ..routes._indicators import rsi_wilder

logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Asset universe
# ---------------------------------------------------------------------------
REGION_ASSETS: Dict[str, Dict] = {
    "europe": {
        "label": "Europe",
        "indices": {
            "CAC 40":        "^FCHI",
            "DAX":           "^GDAXI",
            "FTSE 100":      "^FTSE",
            "Euro Stoxx 50": "^STOXX50E",
        },
        "stocks": {
            "LVMH":          "MC.PA",
            "ASML":          "ASML.AS",
            "TotalEnergies": "TTE.PA",
            "SAP":           "SAP.DE",
            "Airbus":        "AIR.PA",
            "Stellantis":    "STLAM.MI",
            "BNP Paribas":   "BNP.PA",
        },
    },
    "usa": {
        "label": "États-Unis",
        "indices": {
            "S&P 500": "^GSPC",
            "Nasdaq":  "^IXIC",
            "Dow Jones": "^DJI",
            "VIX":     "^VIX",          # volatility — high VIX = fear
        },
        "sectors": {
            "Technologie (XLK)": "XLK",
            "Énergie (XLE)":    "XLE",
            "Finance (XLF)":    "XLF",
            "Santé (XLV)":      "XLV",
            "Consommation (XLY)": "XLY",
            "Industrie (XLI)":  "XLI",
            "Défense (XAR)":    "XAR",  # le secteur de la défense américaine
        },
        "stocks": {
            "Nvidia":    "NVDA",
            "Apple":     "AAPL",
            "Tesla":     "TSLA",
            "ExxonMobil":"XOM",
            "Microsoft": "MSFT",
            "Amazon":    "AMZN",
        },
    },
    "crypto": {
        "label": "Cryptos",
        "assets": {
            "Bitcoin":  "BTC-USD",
            "Ethereum": "ETH-USD",
            "Solana":   "SOL-USD",
            "BNB":      "BNB-USD",
            "XRP":      "XRP-USD",
        },
    },
    "commodities": {
        "label": "Matières premières",
        "assets": {
            "Or":           "GC=F",    # gold — risk-off signal
            "Pétrole WTI":  "CL=F",   # oil — geopolitical proxy
            "Argent":       "SI=F",
            "Gaz naturel":  "NG=F",
            "Cuivre":       "HG=F",
            "Indice dollar": "DX-Y.NYB",  # la force du dollar
        },
    },
}

_executor = ThreadPoolExecutor(max_workers=12)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
# Le recul de chaque durée. Une journée se compte en heures ; une semaine et un mois, au calendrier.
RECUL = {"day": pd.Timedelta(hours=24), "week": pd.DateOffset(days=7), "month": pd.DateOffset(months=1)}


# Ces mêmes durées dans une phrase. « Ce mois-ci » serait faux : le 2 décembre, on part du 2 novembre.
SUR = {"day": "sur 24 heures", "week": "sur une semaine", "month": "sur un mois"}


def _fetch_ticker(ticker: str, name: str, period: str) -> Optional[Dict]:
    try:
        t = yf.Ticker(suivi(ticker) or ticker)  # un contrat à terme : celui que tout le site suit

        # assez de passé pour que le RSI soit celui du site ; la variation, elle, ne compte que la durée demandée
        hist = t.history(period="1mo", interval="1h") if period == "day" else t.history(period="1y", interval="1d")
        hist = hist.dropna(subset=["Open", "High", "Low", "Close"])
        if len(hist) < 2:
            return None
        # le prix d'alors : le dernier connu à ce moment-là (un lundi, celui du vendredi)
        avant = hist[hist.index <= hist.index[-1] - RECUL.get(period, RECUL["week"])]
        if avant.empty:
            return None
        first, last = float(avant["Close"].iloc[-1]), float(hist["Close"].iloc[-1])
        if not first:
            return None
        change_pct = round((last - first) / first * 100, 2)
        rsi        = float(rsi_wilder(hist["Close"]).iloc[-1])

        # les bougies de l'image : celles de cette durée, et autant avant, pour voir d'où l'on vient. À l'heure de Paris.
        depuis = len(hist) - len(avant)
        montre = hist.iloc[-max(24, 2 * depuis):]
        ohlcv = []
        for ts, row in montre.iterrows():
            if period == "day" and ts.tzinfo:
                ts = ts.tz_convert("Europe/Paris")
            ohlcv.append({
                "date":   ts.strftime("%Y-%m-%d %H:%M"),
                "open":   round(float(row["Open"]),   6),
                "high":   round(float(row["High"]),   6),
                "low":    round(float(row["Low"]),    6),
                "close":  round(float(row["Close"]),  6),
                "volume": int(row["Volume"]) if pd.notna(row["Volume"]) else 0,
            })

        return {
            "name":       name,
            "ticker":     ticker,
            "last_price": round(last, 4),
            "change_pct": change_pct,
            "rsi":        round(rsi, 1) if np.isfinite(rsi) else None,
            "ohlcv":      ohlcv,
            "depuis":     len(montre) - depuis,   # le rang de la première bougie de cette durée
        }

    except Exception as e:
        logger.warning("yfinance error for %s (%s): %s", ticker, name, e)
        return None


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------
def sans_vix(assets: List[Dict]) -> List[Dict]:
    """Le VIX mesure la nervosité : quand il monte, la bourse baisse. Il ne se classe pas parmi les hausses."""
    return [a for a in assets if a["ticker"] != "^VIX"]


def sans_bougies(snapshot: Dict[str, Any]) -> Dict[str, Any]:
    """Pour l'écran, qui ne montre que des nombres : trente actifs avec leurs bougies pèsent lourd."""
    def nu(a):
        return a and {k: v for k, v in a.items() if k not in ("ohlcv", "depuis")}
    return {k: {**r, "assets": [nu(a) for a in r["assets"]], "top": nu(r["top"]), "flop": nu(r["flop"])} for k, r in snapshot.items()}


async def get_market_snapshot(period: str = "week") -> Dict[str, Any]:
    """
    Returns a snapshot of all regions with top/flop assets for the given period.
    """
    loop    = asyncio.get_event_loop()
    snapshot: Dict[str, Any] = {}

    for region_key, config in REGION_ASSETS.items():
        pairs: Dict[str, str] = {}
        for sub in ("indices", "stocks", "assets", "sectors"):
            pairs.update(config.get(sub, {}))

        futures = [
            loop.run_in_executor(_executor, _fetch_ticker, ticker, name, period)
            for name, ticker in pairs.items()
        ]
        results = await asyncio.gather(*futures)
        assets  = [r for r in results if r is not None]
        assets.sort(key=lambda x: x["change_pct"], reverse=True)
        rangs = sans_vix(assets)

        snapshot[region_key] = {
            "label":  config["label"],
            "assets": assets,
            "top":    rangs[0]  if rangs else None,
            "flop":   rangs[-1] if rangs else None,
        }

    return snapshot


# Les cinq mots de la source, en français.
HUMEURS = {"Extreme Fear": "Peur extrême", "Fear": "Peur", "Neutral": "Neutre", "Greed": "Avidité", "Extreme Greed": "Avidité extrême"}


async def get_fear_and_greed() -> Dict[str, Any]:
    """
    L'indice de peur et d'avidité des cryptos (alternative.me), de 0 à 100, et son mot.
    `lu` est faux quand la source n'a pas répondu : la valeur ne sert alors à rien, et ne s'affiche pas.
    """
    import httpx
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r    = await client.get("https://api.alternative.me/fng/?limit=1")
            data = r.json()
            return {
                "value": int(data["data"][0]["value"]),
                "label": HUMEURS.get(data["data"][0]["value_classification"], data["data"][0]["value_classification"]),
                "lu":    True,
            }
    except Exception as e:
        logger.warning("Fear & Greed fetch failed: %s", e)
        return {"value": 50, "label": "Non lu", "lu": False}


def compute_heat_score(snapshot: Dict, fear_greed: Dict) -> float:
    """
    Computes an overall market stress score (0-10).
    10 = extreme stress/volatility, 0 = calm/bullish.

    Weighted: Fear & Greed 40% + cross-asset volatility 40% + avg direction 20%.
    Quand l'indice n'a pas été lu, les deux autres parts se partagent la note.
    """
    all_changes: List[float] = []
    for region_data in snapshot.values():
        for asset in region_data.get("assets", []):
            all_changes.append(asset["change_pct"])

    if not all_changes:
        return 5.0

    fg_score    = (100 - fear_greed["value"]) / 10 if fear_greed.get("lu", True) else None   # 0-10 (low fg = high stress)
    volatility  = float(np.std(all_changes))
    vol_score   = min(volatility / 3, 10)
    avg_change  = sum(all_changes) / len(all_changes)
    dir_score   = max(0, -avg_change / 2)

    reste = vol_score * 0.4 + dir_score * 0.2
    heat = round(reste / 0.6 if fg_score is None else fg_score * 0.4 + reste, 1)
    return min(max(heat, 0.5), 9.9)
