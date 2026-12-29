"""
Content Factory Visuals — admin-only endpoints for generating visual assets.
Covers: trading chart (aux couleurs du site : services/planche_sujets.py), screenshot (playwright),
stock photos (Unsplash), AI image (DALL-E 3), screencast stub.
"""
import asyncio
import base64
import os
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

import httpx

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel

from ..database import execute_query
from ..services import planche_sujets, textes_video
from .admin import get_admin_user
from .fiche_analyse import nom_de
from .market import donnees_graphique

router = APIRouter()

UNSPLASH_QUERIES: dict[str, str] = {
    "RSI":                      "stock market chart trading screen",
    "MACD":                     "stock market chart trading screen",
    "EMA":                      "stock market chart trading screen",
    "Bollinger Bands":          "stock market chart trading screen",
    "Stochastique":             "stock market chart trading screen",
    "Volume":                   "trading dashboard financial data",
    "ATR":                      "trading dashboard financial data",
    "Ichimoku":                 "financial chart analysis",
    "Chandelier Japonais":      "financial chart analysis",
    "Support & Résistance":     "financial chart analysis",
    "Tendance":                 "financial chart analysis",
    "Risk Management":          "risk management investment",
    "Take Profit / Stop Loss":  "risk management investment",
    "Scalping":                 "day trader multiple monitors",
    "Day Trading":              "day trader multiple monitors",
    "Swing Trading":            "swing trading investment strategy",
}

UNSPLASH_QUERIES_V2: dict[str, list[str]] = {
    "RSI":                  ["RSI oscillator trading screen dark mode", "overbought oversold trading chart", "technical indicator trading monitor"],
    "MACD":                 ["MACD crossover trading chart dark screen", "momentum indicator stock market", "signal line histogram trading"],
    "EMA":                  ["exponential moving average gold chart", "trend following trading screen", "moving average crossover finance"],
    "Bollinger Bands":      ["bollinger bands squeeze trading chart", "volatility breakout trading screen", "band trading cryptocurrency chart"],
    "Volume":               ["volume spike stock market breakout", "trading volume chart financial data", "order flow trading screen monitor"],
    "Stochastique":         ["stochastic oscillator trading screen", "oversold indicator crypto trading", "technical analysis chart dark mode"],
    "ATR":                  ["volatility trading dashboard financial", "risk management trading screen ATR", "stop loss calculation trading chart"],
    "Ichimoku":             ["ichimoku cloud chart forex trading", "japanese trading indicator chart screen", "kumo cloud technical analysis"],
    "Support & Résistance": ["support resistance levels chart trading", "horizontal levels price bouncing chart", "key levels trading technical analysis"],
    "Chandelier Japonais":  ["japanese candlestick patterns chart", "hammer doji engulfing candlestick", "candlestick pattern trading screen dark"],
    "Tendance":             ["uptrend market financial chart growth", "trend trading higher highs chart", "bull market upward trending chart"],
    "Risk Management":      ["risk reward trading calculation screen", "stop loss take profit trading chart", "position sizing trading risk money"],
    "Take Profit / Stop Loss": ["stop loss take profit chart levels", "risk reward ratio trading setup", "exit strategy trading screen chart"],
    "Scalping":             ["day trader multiple monitors trading desk", "scalping 1 minute chart fast trading", "high frequency trading screen charts"],
    "Swing Trading":        ["swing trading chart daily timeframe", "multi-day price movement chart trading", "swing trade setup technical analysis"],
    "Day Trading":          ["day trader professional trading desk setup", "intraday trading screen charts monitors", "active trading workstation financial"],
}

DALLE_DESCS: dict[str, str] = {
    "RSI":                      "an RSI oscillator line moving between two horizontal levels",
    "MACD":                     "MACD signal lines crossing with green and red histogram bars",
    "EMA":                      "multiple exponential moving average lines on a gold price chart",
    "Bollinger Bands":          "Bollinger Bands with price bouncing between the upper and lower bands",
    "Volume":                   "volume bars beneath a candlestick chart with highlighted spikes",
    "Stochastique":             "a stochastic oscillator with two lines crossing",
    "ATR":                      "a price chart whose candles grow wider as the market gets restless",
    "Ichimoku":                 "an Ichimoku cloud chart with colourful cloud and signal lines",
    "Support & Résistance":     "horizontal support and resistance lines with price bouncing off them",
    "Chandelier Japonais":      "a few large Japanese candlesticks, drawn simply",
    "Tendance":                 "a price line climbing in steps, each low higher than the last",
    "Risk Management":          "a trading risk-reward dashboard showing stop loss and take-profit levels",
    "Take Profit / Stop Loss":  "price chart with green take-profit and red stop-loss horizontal lines",
    "Scalping":                 "a fast price chart with many small candles",
    "Swing Trading":            "a daily swing trading chart with multi-day price swings highlighted",
    "Day Trading":              "a day trading monitor showing intraday price action and indicators",
}


# ── Le graphique (aussi pour l'archive, content_factory.py) ───────────────────

SANS_PRIX = "Les prix n’ont pas répondu. Réessayez dans une minute."
# Un dessin à la fois : matplotlib partage ses polices entre les images.
_UN_A_LA_FOIS = ThreadPoolExecutor(max_workers=1, thread_name_prefix="planche")


def _dessin(topic: str, donnees: dict, actif: str, fmt: str, anime: bool) -> str:
    p = planche_sujets.dessiner(topic, donnees, actif, fmt)
    return "data:image/gif;base64," + p.gif() if anime else "data:image/png;base64," + p.png()


async def _graphique(topic: str, fmt: str, anime: bool) -> tuple[str | None, str]:
    """(image, source). Sans prix, pas d'image : une courbe inventée finirait dans une vidéo."""
    _, symbole, periode, bougie, _ = planche_sujets.sujet(topic)
    try:
        donnees = await donnees_graphique(symbole, periode, bougie)
        image = await asyncio.get_running_loop().run_in_executor(
            _UN_A_LA_FOIS, _dessin, topic, donnees, nom_de(symbole), fmt, anime)
        return image, "cours du site"
    except Exception as exc:
        print(f"[Visuals] graphique {topic} : {type(exc).__name__} {exc}")
        return None, "unavailable"


async def generate_chart_b64(topic: str, fmt: str = "portrait") -> tuple[str | None, str]:
    return await _graphique(topic, fmt, False)


async def generate_animated_gif_b64(topic: str, fmt: str = "portrait") -> tuple[str | None, str]:
    """Le même graphique, qui se découvre de gauche à droite."""
    return await _graphique(topic, fmt, True)


# ── Screenshot helper (also importable) ───────────────────────────────────────

async def take_screenshot_b64(page_slug: str, fmt: str = "portrait") -> tuple[str | None, str, str | None]:
    """Return (base64_png_or_None, source, error_or_None)."""
    dims = {"portrait": (1080, 1920), "landscape": (1920, 1080), "square": (1080, 1080)}
    w, h = dims.get(fmt, dims["portrait"])
    url  = "https://captentdb.fr" + (page_slug or "/")
    preview_token = os.getenv("PREVIEW_TOKEN", "")
    try:
        from playwright.async_api import async_playwright
        async with async_playwright() as p:
            browser = await p.chromium.launch(args=["--no-sandbox", "--disable-setuid-sandbox"])
            page    = await browser.new_page()
            await page.set_viewport_size({"width": w, "height": h})
            if preview_token:
                await page.context.add_cookies([{
                    "name": "cf_preview_token", "value": preview_token,
                    "domain": "captentdb.fr", "path": "/",
                }])
            try:
                await page.goto(url, timeout=15_000, wait_until="networkidle")
            except Exception:
                await page.goto(url, timeout=15_000, wait_until="load")
            raw = await page.screenshot(full_page=False, type="png")
            await browser.close()
        return "data:image/png;base64," + base64.b64encode(raw).decode(), "playwright", None
    except ImportError:
        return None, "unavailable", "Playwright non installé. Exécutez : pip install playwright && playwright install chromium"
    except Exception as exc:
        return None, "unavailable", str(exc)


# ── AI image helper (also importable) ─────────────────────────────────────────

def _consigne_image(topic: str) -> str:
    """Les couleurs du site (web/docs/identite.md), sans néon ni texte."""
    desc = DALLE_DESCS.get(topic, f"a trading chart about {topic}")
    return (
        f"Calm editorial illustration, vertical format 9:16, showing {desc}. "
        f"Deep petrol background (#06282C), a large sheet of warm ivory paper (#F5F2EA), one coral accent (#FF6B45). "
        f"Flat shapes, soft light, plenty of empty space. "
        f"No neon, no glow, no 3D render, no text, no numbers, no logo, no watermark."
    )


async def generate_ai_image_b64(topic: str) -> tuple[str | None, str, str]:
    """Return (base64_png_or_None, prompt, source)."""
    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        return None, "", "unavailable"
    prompt = _consigne_image(topic)
    try:
        import openai as _openai
        client   = _openai.AsyncOpenAI(api_key=api_key)
        response = await client.images.generate(
            model="dall-e-3", prompt=prompt,
            size="1024x1792", quality="hd", style="natural", n=1,
        )
        img_url = response.data[0].url
        async with httpx.AsyncClient(timeout=30.0) as http:
            raw = await http.get(img_url)
        return "data:image/png;base64," + base64.b64encode(raw.content).decode(), prompt, "dall-e-3"
    except Exception:
        return None, prompt, "unavailable"


# ── Pydantic ──────────────────────────────────────────────────────────────────

class VisualBody(BaseModel):
    topic:    Optional[str] = None
    category: Optional[str] = None


# ── Endpoints ─────────────────────────────────────────────────────────────────

@router.post("/pieces/{piece_id}/chart")
async def endpoint_chart(
    piece_id: str,
    body: VisualBody,
    format: str = Query("portrait", pattern="^(portrait|landscape|square)$"),
    animated: bool = Query(False),
    current_user: dict = Depends(get_admin_user),
):
    topic = body.topic
    if not topic and piece_id != "preview":
        rows = await execute_query("SELECT topic FROM content_pieces WHERE id = ?", (piece_id,))
        if rows:
            topic = rows[0]["topic"]
    t = topic or "RSI"
    image, source = await (generate_animated_gif_b64 if animated else generate_chart_b64)(t, format)
    resp: dict = {"image": image, "source": source, "animated": animated}
    if not image:
        resp["error"] = SANS_PRIX
    return resp


@router.post("/pieces/{piece_id}/screenshot")
async def endpoint_screenshot(
    piece_id: str,
    body: VisualBody,
    format: str = Query("portrait", pattern="^(portrait|landscape|square)$"),
    current_user: dict = Depends(get_admin_user),
):
    topic, page_slug = body.topic, None
    if piece_id != "preview":
        rows = await execute_query("SELECT topic, site_page_url FROM content_pieces WHERE id = ?", (piece_id,))
        if rows:
            topic, page_slug = topic or rows[0]["topic"], rows[0].get("site_page_url")
    page_slug = page_slug or textes_video.modele(topic or "RSI")["site_page_url"]     # la page que le texte cite
    image, source, error = await take_screenshot_b64(page_slug, format)
    resp: dict = {"image": image, "source": source}
    if error:
        resp["error"] = error
    return resp


@router.get("/pieces/{piece_id}/stock-photos")
async def endpoint_stock_photos(
    piece_id: str,
    current_user: dict = Depends(get_admin_user),
):
    topic = None
    if piece_id != "preview":
        rows = await execute_query("SELECT topic FROM content_pieces WHERE id = ?", (piece_id,))
        if rows:
            topic = rows[0]["topic"]
    # Use V2 multi-query for more relevant results (up to 2 queries, deduplicated)
    queries_v2  = UNSPLASH_QUERIES_V2.get(topic or "", ["fintech financial technology trading"])
    query_main  = queries_v2[0]
    query_extra = queries_v2[1] if len(queries_v2) > 1 else None
    api_key     = os.getenv("UNSPLASH_ACCESS_KEY", "")
    if not api_key:
        return {"photos": [], "error": "UNSPLASH_ACCESS_KEY non configuré", "query": query_main}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp1 = await client.get(
                "https://api.unsplash.com/search/photos",
                params={"query": query_main, "orientation": "portrait", "per_page": 6},
                headers={"Authorization": f"Client-ID {api_key}"},
            )
            results: list[dict] = []
            if resp1.status_code == 200:
                results += resp1.json().get("results", [])
            # Second targeted query if available and we have quota
            if query_extra and len(results) < 9:
                resp2 = await client.get(
                    "https://api.unsplash.com/search/photos",
                    params={"query": query_extra, "orientation": "portrait", "per_page": 6},
                    headers={"Authorization": f"Client-ID {api_key}"},
                )
                if resp2.status_code == 200:
                    seen_ids = {r["id"] for r in results}
                    results += [r for r in resp2.json().get("results", []) if r["id"] not in seen_ids]

        photos = [
            {
                "id":         p["id"],
                "url":        p["urls"]["regular"],
                "thumb":      p["urls"]["thumb"],
                "credit":     p["user"]["name"],
                "credit_url": p["user"]["links"]["html"],
            }
            for p in results[:12]
        ]
        return {"photos": photos, "query": query_main}
    except Exception as exc:
        return {"photos": [], "error": str(exc)}


@router.post("/pieces/{piece_id}/ai-image")
async def endpoint_ai_image(
    piece_id: str,
    body: VisualBody,
    current_user: dict = Depends(get_admin_user),
):
    topic = body.topic
    if not topic and piece_id != "preview":
        rows = await execute_query("SELECT topic FROM content_pieces WHERE id = ?", (piece_id,))
        if rows:
            topic = rows[0]["topic"]
    if not topic:
        topic = "RSI"

    api_key = os.getenv("OPENAI_API_KEY", "")
    if not api_key:
        return {"image": None, "source": "unavailable", "error": "OPENAI_API_KEY non configuré"}

    prompt = _consigne_image(topic)
    try:
        import openai as _openai
        client   = _openai.AsyncOpenAI(api_key=api_key)
        response = await client.images.generate(
            model="dall-e-3", prompt=prompt,
            size="1024x1792", quality="hd", style="natural", n=1,
        )
        img_url = response.data[0].url
        async with httpx.AsyncClient(timeout=30.0) as http:
            raw = await http.get(img_url)
        image = "data:image/png;base64," + base64.b64encode(raw.content).decode()
        return {"image": image, "source": "dall-e-3", "prompt": prompt}
    except ImportError:
        return {"image": None, "source": "unavailable", "error": "Package openai non installé"}
    except Exception as exc:
        return {"image": None, "source": "unavailable", "error": str(exc)}


@router.post("/pieces/{piece_id}/screencast")
async def endpoint_screencast(
    piece_id: str,
    body: VisualBody,
    current_user: dict = Depends(get_admin_user),
):
    return {
        "video": None,
        "source": "unavailable",
        "error": "Le screencast nécessite ffmpeg + Chromium. Disponible prochainement.",
    }


@router.get("/pieces/{piece_id}/filming-guide")
async def endpoint_filming_guide(
    piece_id: str,
    topic: Optional[str] = Query(None),
    current_user: dict = Depends(get_admin_user),
):
    if not topic and piece_id != "preview":
        rows = await execute_query("SELECT topic FROM content_pieces WHERE id = ?", (piece_id,))
        if rows:
            topic = rows[0]["topic"]
    resolved_topic = topic or "RSI"
    return {"topic": resolved_topic, "guide": textes_video.guide(resolved_topic)}
