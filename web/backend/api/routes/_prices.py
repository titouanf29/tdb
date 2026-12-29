"""
Shared price-fetching helper.

Priority chain per symbol type (most → least accurate):
  1. Twelve Data /quote  — intl stocks, indices, crypto, forex, commodities
  2. Polygon.io snapshot — US stocks (+ fallback for US indices)
  3. yfinance fast_info  — last resort for anything that fails above
"""
import asyncio
import os
import re
from datetime import datetime, timedelta, timezone

import httpx
import numpy as np

from ..services.depuis import UN_AN_ET_PLUS

# ── Exchange-suffix → Twelve Data exchange code ───────────────────────────────
EXCHANGE_MAP = {
    ".PA": "XPAR",  ".L":  "XLON",  ".DE": "XETR",
    ".AS": "XAMS",  ".BR": "XBRU",  ".LS": "XLIS",
    ".MC": "XMAD",  ".MI": "XMIL",  ".SW": "XSWX",
    ".T":  "XTKS",  ".HK": "XHKG",  ".KS": "XKRX",
    ".NS": "XNSE",  ".SS": "XSHG",
}

# ── yfinance index symbol → Twelve Data symbol ────────────────────────────────
INDEX_TO_TD: dict[str, str] = {
    "^GSPC":    "SPX",      "^IXIC":    "IXIC",     "^DJI":     "DJI",
    "^RUT":     "RUT",      "^VIX":     "VIX",      "^NDX":     "NDX",
    "^FCHI":    "CAC40",    "^GDAXI":   "DAX",      "^FTSE":    "FTSE100",
    "^STOXX50E":"SX5E",     "^AEX":     "AEX",      "^IBEX":    "IBEX35",
    "^N225":    "NI225",    "^HSI":     "HSI",      "^KS11":    "KOSPI",
    "^BSESN":   "SENSEX",   "^NSEI":    "NIFTY50",
}

# ── yfinance futures symbol → Twelve Data equivalent ─────────────────────────
# Spot prices are more real-time and accurate for display purposes.
COMMODITY_TO_TD: dict[str, str] = {
    "GC=F":  "XAU/USD",   # Gold spot
    "SI=F":  "XAG/USD",   # Silver spot
    "CL=F":  "WTI/USD",   # Crude oil WTI
    "BZ=F":  "BRENTOIL",  # Brent crude
    "NG=F":  "NATGAS",    # Natural gas
    "HG=F":  "COPPER",    # Copper
    "PL=F":  "XPT/USD",   # Platinum
    "PA=F":  "XPD/USD",   # Palladium
    "ZC=F":  "CORN",      # Corn
    "ZW=F":  "WHEAT",     # Wheat
    "ZS=F":  "SOYBN",     # Soybean
    "KC=F":  "COFFEE",    # Coffee
    "CT=F":  "COTTON",    # Cotton
    "SB=F":  "SUGAR",     # Sugar
    "CC=F":  "COCOA",     # Cocoa
}


def _yf_to_td(symbol: str) -> tuple[str, str]:
    """yfinance international symbol → (base, exchange_code) for Twelve Data."""
    s = symbol.upper()
    for suffix, exchange in EXCHANGE_MAP.items():
        if s.endswith(suffix.upper()):
            base = symbol[: len(symbol) - len(suffix)]
            return base, exchange
    return "", ""


def _forex_to_td(symbol: str) -> str:
    """EURUSD=X → EUR/USD"""
    base = symbol.upper().replace("=X", "")
    if len(base) == 6:
        return f"{base[:3]}/{base[3:]}"
    return base


def _crypto_to_td(symbol: str) -> str:
    """BTC-USD → BTC/USD"""
    return symbol.upper().replace("-", "/")


# ── Twelve Data batch /quote ──────────────────────────────────────────────────

async def _td_quotes(
    td_symbols: list[str],
    orig_map: dict[str, str],
    api_key: str,
) -> dict[str, dict]:
    """
    Batch-fetch quotes from Twelve Data.
    td_symbols : already-formatted TD symbols (e.g. "TTE:XPAR", "SPX", "BTC/USD")
    orig_map   : {td_symbol → original yf-style key used as result dict key}
    Returns    : {original_symbol.upper(): {price, change, volume}}
    """
    result: dict[str, dict] = {}
    if not td_symbols or not api_key:
        return result

    # Twelve Data recommends ≤ 120 symbols per request; split just in case.
    CHUNK = 80
    chunks = [td_symbols[i : i + CHUNK] for i in range(0, len(td_symbols), CHUNK)]

    async with httpx.AsyncClient(timeout=12.0) as client:
        for chunk in chunks:
            batch = ",".join(chunk)
            try:
                r = await client.get(
                    "https://api.twelvedata.com/quote",
                    params={"symbol": batch, "apikey": api_key},
                )
                if r.status_code != 200:
                    continue
                data = r.json()

                # Single symbol → plain object; multiple → {td_sym: object}
                items: dict = {chunk[0]: data} if len(chunk) == 1 else (
                    data if isinstance(data, dict) else {}
                )

                for td_sym, d in items.items():
                    if not isinstance(d, dict) or d.get("status") == "error":
                        continue
                    try:
                        price  = float(d.get("close") or d.get("price") or 0)
                        change = float(d.get("percent_change") or 0)
                        volume = int(float(d.get("volume") or 0))
                        if price <= 0:
                            continue
                        orig = orig_map.get(td_sym, td_sym)
                        result[orig.upper()] = {
                            "price":  round(price, 4),
                            "change": round(change, 2),
                            "volume": volume,
                        }
                    except Exception:
                        continue
            except Exception as e:
                print(f"[prices/td] chunk error: {e}")

    return result


# ── Polygon.io batch snapshot ─────────────────────────────────────────────────

async def _poly_stocks(symbols: list[str], api_key: str) -> dict[str, dict]:
    """Fetch US equity quotes from Polygon.io snapshot."""
    result: dict[str, dict] = {}
    if not symbols or not api_key:
        return result

    # Polygon accepts up to 250 tickers per call
    CHUNK = 200
    async with httpx.AsyncClient(timeout=12.0) as client:
        for i in range(0, len(symbols), CHUNK):
            chunk = symbols[i : i + CHUNK]
            tickers = ",".join(s.upper() for s in chunk)
            try:
                r = await client.get(
                    "https://api.polygon.io/v2/snapshot/locale/us/markets/stocks/tickers",
                    params={"tickers": tickers, "apiKey": api_key},
                )
                if r.status_code != 200:
                    continue
                for t in r.json().get("tickers", []):
                    sym    = t.get("ticker", "").upper()
                    day    = t.get("day", {})
                    prev   = t.get("prevDay", {})
                    price  = float(day.get("c") or t.get("lastTrade", {}).get("p") or 0)
                    prev_c = float(prev.get("c") or 0)
                    if price <= 0:
                        continue
                    change = float(t.get("todaysChangePerc") or (
                        ((price - prev_c) / prev_c * 100) if prev_c else 0
                    ))
                    result[sym] = {
                        "price":  round(price, 4),
                        "change": round(change, 2),
                        "volume": int(day.get("v") or 0),
                    }
            except Exception as e:
                print(f"[prices/poly] chunk error: {e}")

    return result


# ── yfinance fallback ─────────────────────────────────────────────────────────

def _seance_vue(fi, meta: dict, prix: float) -> dict:
    """Ce que la source rend avec le prix, sans demande de plus.

    `cote_le` : l'instant où ce prix a été coté, retard de la place compris. C'est lui qui dit de
    quelle séance il est. `seance` : l'ouverture, le plus haut, le plus bas et le volume de cette
    séance. Les bougies d'un jour sont gardées une demi-heure : sans ces quatre nombres, le plus
    haut du jour restait celui d'il y a vingt minutes, à côté d'un prix tout neuf.
    """
    out: dict = {}
    quand = meta.get("regularMarketTime")
    if isinstance(quand, (int, float)) and np.isfinite(quand):
        quand = datetime.fromtimestamp(quand, timezone.utc)
    if isinstance(quand, datetime) and quand.tzinfo is not None:
        out["cote_le"] = quand.astimezone(timezone.utc).isoformat(timespec="seconds")
    try:
        o, h, b, v = (float(getattr(fi, k, None) or 0) for k in ("open", "day_high", "day_low", "last_volume"))
    except (TypeError, ValueError, KeyError):
        return out
    # Le plus haut et le plus bas contiennent le prix et l'ouverture, à l'arrondi près : sinon ce n'est pas la même séance.
    if np.isfinite([o, h, b, v]).all() and 0 < b <= h and b * .999 <= min(o, prix) and max(o, prix) <= h * 1.001:
        out["seance"] = {"o": round(o, 6), "h": round(max(h, o, prix), 6), "l": round(min(b, o, prix), 6), "v": int(v)}
    return out


def _yf_one(sym: str) -> tuple[str, dict] | None:
    import yfinance as yf
    from ._contrats import change as change_de_contrat, mois_de, pareil, suivi
    # Un contrat à terme : le prix du contrat daté que le site suit, sous le nom que tout le monde connaît.
    date_ = suivi(sym)
    try:
        titre = yf.Ticker(date_ or sym)
        fi    = titre.fast_info
        price = float(fi.last_price or 0)
        # La clôture officielle de la veille. `previous_close` prend le dernier
        # échange, hors séance compris : l'or était dit à +0,1 % un jour où il
        # montait de 1,2 %. Seules les devises le gardent, car leur clôture du
        # jour est fausse à la source (voir _cloture_des_devises).
        prev = 0.0 if sym.upper().endswith("=X") else float(fi.regular_market_previous_close or 0)
        if not (np.isfinite(prev) and prev > 0):
            prev = float(fi.previous_close or 0)
            prev = prev if np.isfinite(prev) else 0.0
        if not (np.isfinite(price) and price > 0):
            return None
        change = ((price - prev) / prev * 100) if prev else 0.0
        lu = {
            "price":  round(price, 4),
            "change": round(change, 2),
            "volume": int(getattr(fi, "three_month_average_volume", None) or 0),
        }
        meta = getattr(titre, "history_metadata", None) or {}
        if pareil(price, meta.get("regularMarketPrice")):
            lu |= _seance_vue(fi, meta, price)
        if sym.upper().endswith("=F"):
            # Le contrat coté a pu changer depuis hier : la source dit, avec le prix, sa vraie variation.
            juste = meta.get("regularMarketChangePercent")
            if date_:
                lu["echeance"] = mois_de(date_)
                if juste is not None and pareil(price, meta.get("regularMarketPrice")):
                    lu["change"] = round(float(juste), 2)
            elif juste is None:
                lu["non_verifie"] = True
            elif pareil(price, meta.get("regularMarketPrice")):
                lu["change"] = round(float(juste), 2)
                if change_de_contrat(price, prev, meta["regularMarketPrice"], juste):
                    lu["contrat"] = True
        return sym.upper(), lu
    except Exception as e:
        print(f"[prices/yf] {sym}: {e}")
        return None


def _yf_fast_info(symbols: list[str]) -> dict[str, dict]:
    """Repli, en parallèle.

    Il interrogeait yfinance SYMBOLE PAR SYMBOLE, dans une seule boucle. Sans
    clé Twelve Data, lire les cours de 95 valeurs européennes prenait ainsi
    49 secondes — mesuré au départ d'un scan, qui restait bloqué là avant même
    d'avoir analysé quoi que ce soit. Chaque appel est une attente réseau,
    donc ils s'empilent au lieu de se recouvrir.

    Le parallélisme est borné : yfinance tape Yahoo, qui limite le débit, et
    lancer 800 requêtes d'un coup ferait remplacer l'attente par des refus.
    """
    from concurrent.futures import ThreadPoolExecutor
    if not symbols:
        return {}
    workers = min(16, max(1, len(symbols)))
    result: dict[str, dict] = {}
    with ThreadPoolExecutor(max_workers=workers) as pool:
        for got in pool.map(_yf_one, symbols):
            if got:
                result[got[0]] = got[1]
    return result


# ── Quote cache ───────────────────────────────────────────────────────────────
#
# Un cache de quelques secondes, qui règle deux problèmes d'un coup.
#
#   1. LA COHÉRENCE. Le wallet appelle /balance ET /positions dans le même
#      rafraîchissement. Chacun interrogeait le fournisseur de son côté, à
#      quelques centaines de millisecondes d'écart : on a vu /balance rendre
#      un résultat total de 0 pendant que /positions rendait -1,75 sur la même
#      position, simplement parce que les deux lectures étaient tombées sur
#      des instants différents. Deux appels dans la même seconde lisent
#      maintenant le même cours.
#
#   2. LA CADENCE. Un scalpeur rafraîchit toutes les 5 secondes, et il a
#      raison de le vouloir — mais son écran déclenche deux appels par tour,
#      soit 24 requêtes par minute et par symbole. Le quota gratuit de Twelve
#      Data est de 8 crédits par minute. Le cache découple la cadence de
#      l'écran du débit vers le fournisseur : l'utilisateur peut demander
#      toutes les 5 secondes, on ne sort en amont qu'une fois par TTL.
#
# La durée est volontairement plus courte que la cadence la plus rapide de
# l'interface (5 s en scalping) : le cache dédoublonne une rafale, il ne
# retarde pas une lecture. Et seuls les cours OBTENUS sont mémorisés — un
# symbole qui a échoué doit être réessayé au tour suivant, pas mis en cache
# comme absent pendant quatre secondes.
_QUOTE_CACHE: dict[str, tuple[float, dict]] = {}
_QUOTE_TTL = float(os.getenv("QUOTE_CACHE_TTL", "4"))
_QUOTE_CACHE_MAX = int(os.getenv("QUOTE_CACHE_MAX", "1000"))


def _quote_cache_get(symbols: list[str]) -> tuple[dict[str, dict], list[str]]:
    """Partage les symboles entre ceux encore frais en cache et ceux à relire."""
    import time as _time
    if _QUOTE_TTL <= 0:
        return {}, list(symbols)
    from ._contrats import mois_de, suivi
    now = _time.monotonic()
    fresh: dict[str, dict] = {}
    stale: list[str] = []
    for sym in symbols:
        hit = _QUOTE_CACHE.get(sym.upper())
        # Le prix d'un contrat que l'on ne suit plus n'est plus un prix.
        if hit is not None and sym.upper().endswith("=F") and hit[1].get("echeance") != ((c := suivi(sym)) and mois_de(c)):
            hit = None
        if hit is not None and now - hit[0] < _QUOTE_TTL:
            fresh[sym.upper()] = dict(hit[1])
        else:
            stale.append(sym)
    return fresh, stale


def _quote_cache_put(quotes: dict[str, dict]) -> None:
    import time as _time
    if _QUOTE_TTL <= 0 or not quotes:
        return
    now = _time.monotonic()
    if len(_QUOTE_CACHE) + len(quotes) > _QUOTE_CACHE_MAX:
        for key in sorted(_QUOTE_CACHE, key=lambda k: _QUOTE_CACHE[k][0])[: len(quotes)]:
            _QUOTE_CACHE.pop(key, None)
    for sym, data in quotes.items():
        _QUOTE_CACHE[sym.upper()] = (now, dict(data))


# ── Public API ────────────────────────────────────────────────────────────────

async def fetch_prices(symbols: list[str]) -> dict[str, dict]:
    """
    Returns {symbol: {price, change, volume, heure}} for each symbol.
    `heure` : l'instant où ce cours a été lu (iso, UTC). Un cours gardé en
    mémoire garde la sienne, il ne se fait pas passer pour neuf.
    Uses the most accurate real-time source available per symbol type.
    """
    if not symbols:
        return {}

    cached, symbols = _quote_cache_get(symbols)
    if not symbols:
        return cached

    from config import POLYGON_API_KEY, TWELVEDATA_API_KEY

    # ── Build Twelve Data request map ─────────────────────────────────────────
    # td_map: {td_formatted_symbol → original_symbol}
    td_map:  dict[str, str] = {}
    us_syms: list[str]      = []    # Polygon
    yf_only: list[str]      = []    # true last resort

    for sym in symbols:
        s = sym.upper()

        # Indices
        if s.startswith("^"):
            td_sym = INDEX_TO_TD.get(s)
            if td_sym:
                td_map[td_sym] = sym
            else:
                yf_only.append(sym)
            continue

        # Contrats à terme : le contrat lui-même, jamais le comptant.
        #
        # GC=F passait par Twelve Data en XAU/USD — l'or AU COMPTANT — alors
        # que les bougies, l'analyse, le stop et l'objectif sont ceux du
        # CONTRAT À TERME. Le contrat cote au-dessus du comptant (le coût de
        # portage, quelques dizaines de dollars sur l'or) : une position
        # s'ouvrait au comptant avec un stop calculé sur le contrat, décalé
        # parfois de la moitié de la distance au stop. Un seul prix, partout.
        if s.endswith("=F"):
            yf_only.append(sym)
            continue

        # Forex  EURUSD=X → EUR/USD
        if s.endswith("=X"):
            td_map[_forex_to_td(sym)] = sym
            continue

        # Crypto  BTC-USD → BTC/USD
        if "-USD" in s or "-BTC" in s:
            td_map[_crypto_to_td(sym)] = sym
            continue

        # International stocks  TTE.PA → TTE:XPAR
        base, exchange = _yf_to_td(sym)
        if base and exchange:
            td_map[f"{base}:{exchange}"] = sym
            continue

        # US stocks / ETFs → Polygon
        us_syms.append(sym)

    # ── Parallel fetch: Twelve Data + Polygon ─────────────────────────────────
    async def _empty() -> dict:
        return {}

    td_task   = _td_quotes(list(td_map), td_map, TWELVEDATA_API_KEY) if td_map   else _empty()
    poly_task = _poly_stocks(us_syms, POLYGON_API_KEY)                if us_syms else _empty()

    td_res, poly_res = await asyncio.gather(td_task, poly_task, return_exceptions=True)
    if isinstance(td_res,   Exception): td_res   = {}
    if isinstance(poly_res, Exception): poly_res = {}

    result: dict[str, dict] = {**td_res, **poly_res}

    # ── yfinance for anything still missing ───────────────────────────────────
    missing = [s for s in symbols if s.upper() not in result]
    needed  = list(set(yf_only + missing))
    if needed:
        loop   = asyncio.get_event_loop()
        yf_res = await loop.run_in_executor(None, _yf_fast_info, needed)
        result.update(yf_res)

    lu = datetime.now(timezone.utc).isoformat(timespec="seconds")
    for q in result.values():
        q["heure"] = lu
    _quote_cache_put(result)
    return {**cached, **result}


# ── OHLCV (used by analysis engine — yfinance historical bars) ────────────────

# In-process OHLCV cache. The scanner hits dozens of symbols in bursts and
# Yahoo rate-limits hard, so every avoided download matters.
#
# The lifetime depends on the interval. A single 90 s TTL for everything
# meant a daily series — which only gains one bar per session — was
# re-downloaded every scan, while the only thing that had changed was the
# last, still-forming candle. Intraday bars stay short-lived; daily and
# slower bars can be held for a long time without going stale.
_OHLCV_CACHE: dict = {}
# Sized above the largest scannable universe so a full scan does not
# evict its own entries; a frame is tens of KB, so this stays modest.
_OHLCV_CACHE_MAX = int(os.getenv("OHLCV_CACHE_MAX", "1000"))
_OHLCV_TTL_BY_INTERVAL = {
    "1m": 45.0, "2m": 60.0, "5m": 90.0, "15m": 120.0, "30m": 180.0,
    "60m": 300.0, "90m": 300.0, "1h": 300.0,
    "1d": 1800.0, "5d": 3600.0, "1wk": 7200.0, "1mo": 21600.0, "3mo": 21600.0,
}
_OHLCV_TTL_DEFAULT = 90.0


def _ohlcv_ttl(interval: str) -> float:
    return _OHLCV_TTL_BY_INTERVAL.get(interval, _OHLCV_TTL_DEFAULT)


def _cache_put(symbol: str, period: str, interval: str, df) -> None:
    """Store one frame, evicting the oldest when full.

    La série porte l'heure de sa lecture (`attrs["lu"]`) : c'est ce qui permet
    de reconnaître plus tard qu'une réponse déjà écrite est encore la bonne.
    """
    import time as _time
    df.attrs["lu"] = _time.time()
    if len(_OHLCV_CACHE) >= _OHLCV_CACHE_MAX:
        oldest = min(_OHLCV_CACHE, key=lambda k: _OHLCV_CACHE[k][0])
        _OHLCV_CACHE.pop(oldest, None)
    _OHLCV_CACHE[(symbol.upper(), period, interval)] = (_time.monotonic(), df.copy())


def _combien(period: str) -> dict:
    """La période, dans les mots de yfinance. Treize mois n'en est pas une chez toutes ses versions : on donne la date de départ."""
    if period != UN_AN_ET_PLUS:
        return {"period": period}
    return {"start": (datetime.now(timezone.utc) - timedelta(days=400)).strftime("%Y-%m-%d")}


def _download_ohlcv_sync(symbol: str, period: str, interval: str):
    """The one place that talks to Yahoo for bars. Module-level so tests and
    harnesses can swap the download while keeping the cache logic real."""
    import yfinance as yf
    import pandas as pd
    try:
        data = yf.download(
            tickers=symbol,
            **_combien(period),
            interval=interval,
            auto_adjust=False,
            progress=False,
        )
        if data.empty:
            return pd.DataFrame()
        if isinstance(data.columns, pd.MultiIndex):
            data.columns = data.columns.get_level_values(0)
        data.index.name = None
        return data[["Open", "High", "Low", "Close", "Volume"]]
    except Exception as e:
        print(f"[ohlcv] {symbol}: {e}")
        return pd.DataFrame()


async def _download_ohlcv(symbol: str, period: str, interval: str):
    from ._contrats import suivi
    if suivi(symbol):
        import pandas as pd
        return (await _download_ohlcv_batch([symbol], period, interval)).get(symbol.upper(), pd.DataFrame())
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, _download_ohlcv_sync, symbol, period, interval)


# Yahoo serves many tickers in ONE request. A scan of the full universe was
# issuing over 900 separate downloads: the single heaviest thing the backend does.
# Batching them turns that into ~17 requests, and the per-symbol code path
# below is left untouched: the batch simply pre-warms the same cache it reads.
_OHLCV_BATCH_SIZE = int(os.getenv("OHLCV_BATCH_SIZE", "50"))


def _split_batch_frame(data, symbols: list[str]) -> dict:
    """Split a multi-ticker download into one clean OHLCV frame per symbol.

    yfinance returns different shapes depending on the request: MultiIndex
    columns (ticker, field) with group_by="ticker", the transposed pairing,
    or flat columns when a single ticker survives. All three are handled —
    a wrong guess here would silently return empty frames for everything.
    """
    import pandas as pd
    out: dict = {}
    if data is None or len(data) == 0:
        return out

    cols = ["Open", "High", "Low", "Close", "Volume"]
    if isinstance(data.columns, pd.MultiIndex):
        lvl0 = set(data.columns.get_level_values(0))
        ticker_on_level0 = bool(lvl0 & {s.upper() for s in symbols})
        for sym in symbols:
            u = sym.upper()
            try:
                df = data[u] if ticker_on_level0 else data.xs(u, axis=1, level=1)
            except (KeyError, IndexError):
                continue
            if df is None or df.empty:
                continue
            missing = [c for c in cols if c not in df.columns]
            if missing:
                continue
            df = df[cols].dropna(how="all")
            if not df.empty:
                df.index.name = None
                out[u] = df
    elif len(symbols) == 1 and all(c in data.columns for c in cols):
        df = data[cols].dropna(how="all")
        if not df.empty:
            df.index.name = None
            out[symbols[0].upper()] = df
    return out


def _download_ohlcv_batch_sync(symbols: list[str], period: str, interval: str) -> dict:
    import yfinance as yf
    try:
        data = yf.download(
            tickers=" ".join(symbols),
            **_combien(period),
            interval=interval,
            auto_adjust=False,
            progress=False,
            group_by="ticker",
            threads=True,
        )
    except Exception as e:
        print(f"[ohlcv/batch] {len(symbols)} symbols: {e}")
        return {}
    return _split_batch_frame(data, symbols)


async def _download_ohlcv_batch(symbols: list[str], period: str, interval: str) -> dict:
    """Les contrats à terme sont raccordés ICI, au plus bas : la liste, la fiche, l'analyse,
    les stratégies et leur veille lisent toutes le même contrat sans y penser (_contrats.py)."""
    from ._contrats import bougies_suivies, suivi
    loop = asyncio.get_event_loop()

    async def lire(l: list[str], p: str, i: str) -> dict:
        return await loop.run_in_executor(None, _download_ohlcv_batch_sync, l, p, i) if l else {}
    suivis = {s.upper(): c for s in symbols if (c := suivi(s))}
    if not suivis or interval not in ("5m", "15m", "30m", "1h", "1d", "1wk", "1mo", "1m", "2m", "60m", "90m"):
        return await lire(symbols, period, interval)
    autres, termes = await asyncio.gather(lire([s for s in symbols if s.upper() not in suivis], period, interval),
                                          bougies_suivies(suivis, period, interval, lire))
    return {**autres, **termes}


# ── Des bougies justes ───────────────────────────────────────────────────────

# Depuis septembre 2010, la bougie du jour d'une devise arrive avec une clôture
# égale à son ouverture : le prix de minuit, à Londres, au DÉBUT du jour.
_DEVISES_SANS_CLOTURE = datetime(2010, 9, 1)


def _cloture_des_devises(df, symbol: str, interval: str):
    """La vraie clôture d'un jour de devises : le premier prix du jour d'après.

    Mesuré le 24 décembre 2026 sur huit paires et deux ans, contre les bougies
    d'une heure de la même source : la clôture reçue est à côté d'une moitié de
    la bougie, l'ouverture du lendemain de 4 %. Avant un week-end ou un férié,
    le premier prix d'après porte aussi ce qui s'est passé entre-temps : on
    s'arrête alors au haut et au bas du jour. La dernière bougie porte le cours
    du moment et ne change pas.
    """
    if interval != "1d" or not symbol.upper().endswith("=X") or df is None or len(df) < 2:
        return df
    import pandas as pd
    prix = df[["Open", "High", "Low", "Close"]].to_numpy(dtype=float).copy()
    bon = np.flatnonzero(np.isfinite(prix).all(axis=1))
    if len(bon) < 2:
        return df
    jour = pd.DatetimeIndex(df.index[bon])
    jour = (jour.tz_localize(None) if jour.tz is not None else jour).normalize()
    ici, apres = bon[:-1], prix[bon[1:], 0]
    haut, bas = prix[ici, 1], prix[ici, 2]
    lendemain = np.asarray(jour[1:] - jour[:-1] <= pd.Timedelta(days=1))
    vraie = np.where(lendemain, apres, np.clip(apres, bas, haut))
    touche = np.asarray(jour[:-1] >= _DEVISES_SANS_CLOTURE)
    prix[ici, 3] = np.where(touche, vraie, prix[ici, 3])
    # Un prix du jour que le haut ou le bas ne contenait pas : ils le contiennent.
    prix[ici, 1] = np.where(touche, np.maximum(haut, vraie), haut)
    prix[ici, 2] = np.where(touche, np.minimum(bas, vraie), bas)
    return df.assign(High=prix[:, 1], Low=prix[:, 2], Close=prix[:, 3])


def _arrondi(x: np.ndarray, mini: int = 0) -> np.ndarray:
    """Six chiffres significatifs, et jamais moins de `mini` décimales."""
    with np.errstate(divide="ignore"):
        avant = np.where(x == 0, 0, np.floor(np.log10(np.abs(np.where(x == 0, 1, x)))))
    decimales = np.clip(5 - avant, mini, 15).astype(int)
    out = np.empty_like(x)
    for d in np.unique(decimales):
        ici = decimales == d
        out[ici] = np.round(x[ici], d)
    return out


def bougies_nettes(df, symbol: str, mini: int = 0):
    """(lignes gardées, ouvertures, hauts, bas, clôtures, volumes), prêts à servir.

    Une bougie à laquelle il manque un prix est un trou, pas un prix : elle est
    écartée. Le haut et le bas contiennent toujours l'ouverture et la clôture ;
    la clôture du café, fixée à part, tombe parfois à côté. Le navigateur
    et la surveillance des stratégies passent tous deux par ici : ils lisent
    les mêmes nombres, donc ils voient les mêmes signaux.
    """
    prix = df[["Open", "High", "Low", "Close"]].to_numpy(dtype=float)
    bon = np.isfinite(prix).all(axis=1) & (prix != 0).all(axis=1)
    prix = prix[bon]
    volume = (df["Volume"].to_numpy(dtype=float)[bon] if "Volume" in df else np.zeros(len(prix)))
    volume = np.round(np.nan_to_num(volume, nan=0.0, posinf=0.0, neginf=0.0))
    if symbol.upper().endswith("=X"):
        mini = max(mini, 4)
    if not len(prix):
        return bon, *(np.empty(0) for _ in range(5))
    return (bon, _arrondi(prix[:, 0], mini), _arrondi(prix.max(axis=1), mini), _arrondi(prix.min(axis=1), mini),
            _arrondi(prix[:, 3], mini), volume)


# ── Un seul téléchargement à la fois pour une même série ─────────────────────
#
# Deux visiteurs qui ouvrent la même liste dans la même seconde trouvaient tous
# les deux le cache vide, et la téléchargeaient tous les deux. Chaque
# téléchargement en cours est donc inscrit ici, série par série : le second
# attend le premier. C'est une tâche à part, qu'un visiteur qui s'en va
# n'interrompt pas pour les autres.
#
# Le booléen dit si la tâche a tout essayé (source de secours, dernière copie).
# Un téléchargement groupé, non : ce qu'il n'a pas trouvé se redemande seul.
_EN_VOL: dict[tuple, tuple[asyncio.Task, bool]] = {}


def _vol(cle: tuple) -> tuple[asyncio.Task, bool] | None:
    vol = _EN_VOL.get(cle)
    # Une tâche née dans une autre boucle (les tests en ouvrent plusieurs) ne s'attend pas ici.
    if vol and not vol[0].done() and vol[0].get_loop() is asyncio.get_running_loop():
        return vol
    return None


def _poser(cles: list[tuple], travail, tout_essaye: bool) -> asyncio.Task:
    tache = asyncio.get_running_loop().create_task(travail)
    for cle in cles:
        _EN_VOL[cle] = (tache, tout_essaye)

    def fini(t):
        for cle in cles:
            if _EN_VOL.get(cle, (None,))[0] is t:
                del _EN_VOL[cle]
        # L'erreur est rendue à ceux qui attendent. S'il n'y a plus personne,
        # la lire ici évite un avertissement sans intérêt au journal.
        if not t.cancelled():
            t.exception()
    tache.add_done_callback(fini)
    return tache


# Une séance vient d'ouvrir et la série gardée s'arrête à la veille : on la redemande toutes les deux minutes, le temps que
# la bougie du jour y soit. Passé une heure et demie, l'actif ne s'échange sans doute pas ce jour-là : retour au rythme ordinaire.
_TTL_OUVERTURE, _APRES_OUVERTURE = 120.0, timedelta(minutes=90)


def _attend_sa_seance(symbol: str, df, ici: datetime | None = None) -> bool:
    """La dernière bougie du jour est-elle d'avant la séance qui vient de s'ouvrir, retard des cours compris ?"""
    import pandas as pd
    from ._seances import horaire_de, jour_de_seance, retard_annonce
    if df is None or df.empty:
        return False
    t = (ici or datetime.now(timezone.utc)) - timedelta(minutes=retard_annonce(symbol))
    jour = jour_de_seance(symbol, t)
    if jour == jour_de_seance(symbol, t - _APRES_OUVERTURE):
        return False
    fin = pd.Timestamp(df.index[-1])
    if fin.tzinfo is not None:  # le jour que porte une bougie est celui de sa place (bougies, market.py)
        horaire = horaire_de(symbol)
        fin = fin.tz_convert(horaire.fuseau if horaire else "UTC") + pd.Timedelta(hours=12)
    return fin.date() < jour


def _en_cache(symbol: str, period: str, interval: str, meme_expiree: bool = False):
    """La série gardée, si elle est encore fraîche (ou même expirée, sur demande)."""
    import time as _time
    hit = _OHLCV_CACHE.get((symbol.upper(), period, interval))
    if symbol.upper().endswith("=F") and hit is not None:
        from ._contrats import suivi
        if hit[1].attrs.get("suivi") != suivi(symbol):
            return None  # les bougies d'un contrat que l'on ne suit plus, même en secours
    if hit is None:
        return None
    age = _time.monotonic() - hit[0]
    if not meme_expiree and (age >= _ohlcv_ttl(interval)
                             or interval == "1d" and age >= _TTL_OUVERTURE and _attend_sa_seance(symbol.upper(), hit[1])):
        return None
    return hit[1].copy()


async def _charger_lot(symbols: list[str], period: str, interval: str) -> dict:
    """Un téléchargement groupé, rangé dans le cache."""
    out: dict = {}
    for sym, df in (await _download_ohlcv_batch(symbols, period, interval) or {}).items():
        if df is None or df.empty:
            continue
        df = _cloture_des_devises(df, sym, interval)
        df.attrs["source"] = "yahoo"
        _cache_put(sym, period, interval, df)
        out[sym] = df
    return out


async def prewarm_ohlcv(symbols: list[str], period: str = "1mo", interval: str = "1d",
                        lot: int | None = None) -> dict:
    """Fetch many symbols in batched requests and RETURN their frames.

    The caller gets the data directly rather than trusting it to still be in
    the cache: a scan of the full universe asks for more symbols than the
    cache holds, so it would evict its own earliest entries and every one of
    those symbols would then be re-downloaded individually — 836 requests
    instead of 17. Anything the batch does not return is simply absent, and
    the caller falls back to the per-symbol path for it.
    """
    taille = lot or _OHLCV_BATCH_SIZE
    have: dict = {}
    todo: list[str] = []
    attendus: list[tuple[list[str], asyncio.Task]] = []
    for u in dict.fromkeys(s.upper() for s in symbols):
        df = _en_cache(u, period, interval)
        if df is not None:
            have[u] = df
        elif vol := _vol((u, period, interval)):
            attendus.append(([u], vol[0]))
        else:
            todo.append(u)

    # Une matière première raccordée demande parfois deux lectures : dans son propre paquet, elle ne fait attendre personne.
    from ._contrats import suivi
    termes = [u for u in todo if suivi(u)]
    todo = [u for u in todo if u not in termes]
    for c in [l[i:i + taille] for l in (todo, termes) for i in range(0, len(l), taille)]:
        attendus.append((c, _poser([(u, period, interval) for u in c],
                                   _charger_lot(c, period, interval), tout_essaye=False)))

    results = await asyncio.gather(*[asyncio.shield(t) for _, t in attendus], return_exceptions=True)
    for (voulus, _), res in zip(attendus, results):
        if isinstance(res, BaseException) or not res:
            continue
        for u in voulus:
            df = res.get(u)
            if df is not None and not df.empty:
                have[u] = df.copy()  # la même série sert à tous ceux qui l'attendaient
    return have


async def fetch_ohlcv(symbol: str, period: str = "1mo", interval: str = "1d"):
    """
    Fetch OHLCV DataFrame for chart / analysis, through the cache.
    period:   1d|5d|1mo|3mo|6mo|1y|2y|5y|10y|max
    interval: 1m|5m|15m|30m|1h|1d|1wk|1mo
    """
    u = symbol.upper()
    cle = (u, period, interval)
    while True:
        df = _en_cache(u, period, interval)
        if df is not None:
            return df
        vol = _vol(cle) or (_poser([cle], _charger_un(symbol, period, interval), True), True)
        try:
            df = (await asyncio.shield(vol[0])).get(u)
        except Exception:
            if vol[1]:
                raise
            df = None
        if vol[1] or (df is not None and not df.empty):
            return df.copy() if df is not None else df
        # Le groupe que l'on attendait n'a rien rendu pour cet actif : on le redemande seul.


async def _charger_un(symbol: str, period: str, interval: str) -> dict:
    from . import _qualite
    u = symbol.upper()
    df = await _download_ohlcv(symbol, period, interval)
    if df is not None and not df.empty:
        _qualite.noter("yahoo")
        df = _cloture_des_devises(df, u, interval)
        df.attrs["source"] = "yahoo"
        _cache_put(u, period, interval, df)
        return {u: df}

    # Yahoo s'est tu : la source de secours, puis la dernière série valide,
    # même expirée, marquée comme telle (voir _qualite.py).
    df = await _qualite.twelvedata_ohlcv(symbol, period, interval)
    if df is not None and not df.empty:
        _qualite.noter("twelvedata", symbol, f"{period}/{interval}")
        df.attrs["source"] = "twelvedata"
        _cache_put(u, period, interval, df)
        return {u: df}
    old = _en_cache(u, period, interval, meme_expiree=True)
    if old is not None:
        _qualite.noter("cache_expire", symbol, f"{period}/{interval}")
        old.attrs["source"] = "cache_expire"
        return {u: old}
    _qualite.noter("echec", symbol, f"{period}/{interval}")
    return {u: df}


# ── Les bougies d'une liste entière ──────────────────────────────────────────

# Un actif qui vient de ne rien rendre n'est pas redemandé avant deux minutes :
# un seul symbole mort dans une liste relançait un téléchargement à chaque
# affichage, et la liste en cache mettait une seconde au lieu d'un instant.
_MUETS: dict[tuple, float] = {}
_MUET_SECONDES = 120.0
# Au-delà, ce n'est plus un actif qui manque, c'est la source qui se tait : on
# ne redemande pas soixante séries une à une. Huit : ce que la source de
# secours accepte par minute.
_REPRISES_MAX = 8
_ATTENTE_SERIES = 20.0
_LOT_SERIES = 10


async def series_ohlcv(symbols: list[str], period: str, interval: str) -> dict:
    """{symbole: bougies}, pour tout ce qui existe. Un actif sans données est absent.

    La source de chaque série est dans `attrs["source"]` : yahoo, twelvedata,
    ou cache_expire quand personne ne répond et qu'on rend la dernière reçue.
    """
    import time as _time
    voulus = list(dict.fromkeys(s.upper() for s in symbols))
    t0 = _time.monotonic()
    for cle in [c for c, quand in _MUETS.items() if t0 - quand > _MUET_SECONDES]:
        del _MUETS[cle]

    a_lire = [u for u in voulus if (u, period, interval) not in _MUETS
              or _en_cache(u, period, interval) is not None]

    async def lire() -> dict:
        trouves = await prewarm_ohlcv(a_lire, period, interval, lot=_LOT_SERIES)
        reste = [u for u in a_lire if u not in trouves]
        if 0 < len(reste) <= _REPRISES_MAX:
            res = await asyncio.gather(*[fetch_ohlcv(u, period, interval) for u in reste],
                                       return_exceptions=True)
            for u, df in zip(reste, res):
                if not isinstance(df, BaseException) and df is not None and not df.empty:
                    trouves[u] = df
        for u in reste:
            if u not in trouves or trouves[u].attrs.get("source") == "cache_expire":
                _MUETS[(u, period, interval)] = _time.monotonic()
        return trouves

    try:
        have = await asyncio.wait_for(lire(), _ATTENTE_SERIES)
    except asyncio.TimeoutError:
        # Trop long : on rend ce qui est arrivé. Le reste continue sans nous et
        # sera dans le cache au prochain appel.
        have = {}
    for u in voulus:
        if u not in have:
            df = _en_cache(u, period, interval)
            if df is None:
                df = _en_cache(u, period, interval, meme_expiree=True)
                if df is not None:
                    df.attrs["source"] = "cache_expire"
            if df is not None:
                have[u] = df
    return have


# ── Les taux de la Banque centrale européenne ────────────────────────────────

_BCE_JOUR = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml"


async def taux_bce() -> tuple[str, dict[str, float]] | None:
    """(date, {devise: unités pour un euro}), ou None. Le secours des taux du moment."""
    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            r = await client.get(_BCE_JOUR)
        jour = re.search(r"time=['\"](\d{4}-\d\d-\d\d)['\"]", r.text)
        paires = re.findall(r"currency=['\"]([A-Z]{3})['\"]\s+rate=['\"]([\d.]+)['\"]", r.text)
        if r.status_code != 200 or not jour or not paires:
            return None
        return jour.group(1), {d: float(v) for d, v in paires if float(v) > 0}
    except Exception as e:
        print(f"[taux/bce] {type(e).__name__}")
        return None
