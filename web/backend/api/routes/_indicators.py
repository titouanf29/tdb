"""
Technical indicators — Wilder-correct implementations.

These match the reference formulas used by TradingView / brokers so the
values shown to users are comparable with what they see elsewhere:

- RSI:  Wilder's smoothed averages (alpha = 1/period), not a simple SMA.
- ATR:  Wilder smoothing of True Range.
- ADX:  Wilder smoothing of +DM / -DM / TR, then Wilder-smoothed DX.

All functions are pure (Series in → Series/float out) and NaN-safe.
"""
import numpy as np
import pandas as pd


def _wilder(s: pd.Series, period: int) -> pd.Series:
    """Le lissage de Wilder, amorcé comme lui : par la moyenne des `period`
    premières valeurs. Partir de la première seule, comme avant, faussait les
    séries courtes : sur 40 bougies, jusqu'à 6 points de RSI et 14 % d'ATR
    (42 actifs, décembre 2026)."""
    v = s.to_numpy(dtype=float)
    ok = np.flatnonzero(~np.isnan(v))
    if len(ok) < period:
        return pd.Series(np.nan, index=s.index)
    i, w = ok[period - 1], v.copy()
    w[:i] = np.nan
    w[i] = v[ok[:period]].mean()
    return pd.Series(w, index=s.index).ewm(alpha=1 / period, adjust=False).mean()


def rsi_wilder(close: pd.Series, period: int = 14) -> pd.Series:
    """Relative Strength Index with Wilder's smoothing (the standard RSI)."""
    delta = close.diff()
    gain = delta.clip(lower=0.0)
    loss = (-delta).clip(lower=0.0)
    avg_gain, avg_loss = _wilder(gain, period), _wilder(loss, period)
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    # When avg_loss is 0 (straight rally) RSI is 100 by definition
    rsi = rsi.where(avg_loss != 0, 100.0)
    return rsi


def true_range(high: pd.Series, low: pd.Series, close: pd.Series) -> pd.Series:
    # Une clôture peut tomber hors du plus haut et du plus bas (le café : 67
    # séances sur 503, le prix de règlement étant fixé à part). La bougie
    # l'inclut alors, comme dans le navigateur (`bougies_nettes`).
    high, low = np.fmax(high, close), np.fmin(low, close)
    prev_close = close.shift(1)
    return pd.concat(
        [high - low, (high - prev_close).abs(), (low - prev_close).abs()],
        axis=1,
    ).max(axis=1)


def atr_wilder(high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14) -> pd.Series:
    """Average True Range with Wilder's smoothing (the standard ATR)."""
    # La première bougie n'a pas de veille : elle n'entre pas dans l'amorce.
    return _wilder(true_range(high, low, close).where(close.shift(1).notna()), period)


def adx_wilder(
    high: pd.Series, low: pd.Series, close: pd.Series, period: int = 14
) -> tuple[float, float, float]:
    """ADX with Wilder smoothing. Returns (adx, +DI, -DI) as floats.

    Falls back to (0, 0, 0) when there is not enough data — callers treat
    0 as "no measurable trend".
    """
    up_move = high.diff()
    down_move = -low.diff()
    plus_dm = pd.Series(
        np.where((up_move > down_move) & (up_move > 0), up_move, 0.0), index=high.index
    )
    minus_dm = pd.Series(
        np.where((down_move > up_move) & (down_move > 0), down_move, 0.0), index=low.index
    )
    tr = true_range(high, low, close)

    veille = close.shift(1).notna()
    atr = _wilder(tr.where(veille), period)
    plus_di = 100 * _wilder(plus_dm.where(veille), period) / atr.replace(0, np.nan)
    minus_di = 100 * _wilder(minus_dm.where(veille), period) / atr.replace(0, np.nan)

    di_sum = (plus_di + minus_di).replace(0, np.nan)
    dx = 100 * (plus_di - minus_di).abs() / di_sum
    adx = _wilder(dx, period)

    def _last(s: pd.Series) -> float:
        v = s.iloc[-1] if len(s) else np.nan
        return float(v) if not pd.isna(v) else 0.0

    return _last(adx), _last(plus_di), _last(minus_di)


def data_confidence(
    n_bars: int,
    has_ema200: bool,
    adx_valid: bool,
    has_volume: bool,
) -> int:
    """0-100 confidence in the analysis, driven by data quantity/coverage.

    A 20-bar IPO and a 500-bar blue chip should not present their scores
    with the same authority.
    """
    # Sample size: 20 bars = minimum viable, 200+ = full marks (60 pts)
    size_pts = min(1.0, max(0.0, (n_bars - 20) / 180)) * 60
    coverage_pts = (20 if has_ema200 else 0) + (12 if adx_valid else 0) + (8 if has_volume else 0)
    return int(round(min(100, size_pts + coverage_pts)))


def percentile_rank(series: pd.Series, value: float | None = None) -> float | None:
    """Where `value` sits inside `series`' own distribution, 0-100.

    Absolute thresholds cannot work across asset classes: 25% Bollinger width
    is a crisis on a utility and an ordinary Tuesday on an altcoin. Ranking a
    reading against the asset's OWN history makes "high volatility" mean the
    same thing everywhere. Returns None when there is too little history for
    the rank to carry information.
    """
    s = series.dropna()
    if len(s) < 60:
        return None
    v = float(s.iloc[-1]) if value is None else float(value)
    if np.isnan(v):
        return None
    return round(float((s < v).mean() * 100), 1)


def volatility_regime(vol_pct: float | None) -> str:
    """LOW / NORMAL / HIGH / EXTREME from a volatility percentile."""
    if vol_pct is None:
        return "UNKNOWN"
    if vol_pct >= 95:
        return "EXTREME"
    if vol_pct >= 75:
        return "HIGH"
    if vol_pct <= 25:
        return "LOW"
    return "NORMAL"
