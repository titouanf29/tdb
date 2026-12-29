"""
Content Factory — admin-only routes for generating short-form video content packs.
"""
import base64
import io
import json
import uuid
import zipfile
from datetime import datetime, timezone
from typing import List, Optional
from urllib.parse import quote

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from ..database import execute_query, execute_write
from ..services import textes_video
from .admin import get_admin_user

router = APIRouter()

# Modèle résolu à l'exécution — voir _llm.py.
from ._llm import configured_providers, llm_one  # noqa: E402

CONTENT_LIBRARY = [
    {"topic": "RSI",                      "category": "indicator"},
    {"topic": "MACD",                     "category": "indicator"},
    {"topic": "EMA",                      "category": "indicator"},
    {"topic": "Bollinger Bands",          "category": "indicator"},
    {"topic": "Volume",                   "category": "indicator"},
    {"topic": "Stochastique",             "category": "indicator"},
    {"topic": "ATR",                      "category": "indicator"},
    {"topic": "Ichimoku",                 "category": "indicator"},
    {"topic": "Support & Résistance",     "category": "concept"},
    {"topic": "Chandelier Japonais",      "category": "concept"},
    {"topic": "Tendance",                 "category": "concept"},
    {"topic": "Risk Management",          "category": "concept"},
    {"topic": "Take Profit / Stop Loss",  "category": "concept"},
    {"topic": "Scalping",                 "category": "strategy"},
    {"topic": "Swing Trading",            "category": "strategy"},
    {"topic": "Day Trading",              "category": "strategy"},
]

CATEGORY_LABELS = {
    "indicator": "Indicateur",
    "concept":   "Concept",
    "strategy":  "Stratégie",
    "tip":       "Conseil",
}


# ── Pydantic models ───────────────────────────────────────────────────────────

class GenerateScriptRequest(BaseModel):
    topic: str
    category: str = "indicator"


class CreatePieceRequest(BaseModel):
    title: str
    topic: str
    category: str = "indicator"
    status: str = "draft"
    script: Optional[str] = None
    hook: Optional[str] = None
    call_to_action: Optional[str] = None
    hashtags_tiktok: Optional[List[str]] = None
    hashtags_youtube: Optional[List[str]] = None
    hashtags_instagram: Optional[List[str]] = None
    description_tiktok: Optional[str] = None
    description_youtube: Optional[str] = None
    description_instagram: Optional[str] = None
    site_page_url: Optional[str] = None


class UpdatePieceRequest(BaseModel):
    title: Optional[str] = None
    topic: Optional[str] = None
    category: Optional[str] = None
    status: Optional[str] = None
    script: Optional[str] = None
    hook: Optional[str] = None
    call_to_action: Optional[str] = None
    hashtags_tiktok: Optional[List[str]] = None
    hashtags_youtube: Optional[List[str]] = None
    hashtags_instagram: Optional[List[str]] = None
    description_tiktok: Optional[str] = None
    description_youtube: Optional[str] = None
    description_instagram: Optional[str] = None
    site_page_url: Optional[str] = None


# ── Helpers ───────────────────────────────────────────────────────────────────

def _deserialize_piece(row: dict) -> dict:
    piece = dict(row)
    for key in ("hashtags_tiktok", "hashtags_youtube", "hashtags_instagram"):
        val = piece.get(key)
        if val:
            try:
                piece[key] = json.loads(val)
            except Exception:
                piece[key] = []
        else:
            piece[key] = []
    return piece


# ── CRUD ──────────────────────────────────────────────────────────────────────

@router.get("/pieces")
async def list_pieces(current_user: dict = Depends(get_admin_user)):
    rows = await execute_query(
        "SELECT * FROM content_pieces ORDER BY created_at DESC"
    )
    return {"pieces": [_deserialize_piece(r) for r in (rows or [])]}


@router.post("/pieces")
async def create_piece(body: CreatePieceRequest, current_user: dict = Depends(get_admin_user)):
    now = datetime.now(timezone.utc).isoformat()
    piece_id = str(uuid.uuid4())
    await execute_write(
        """INSERT INTO content_pieces
           (id, title, topic, category, status, script, hook, call_to_action,
            hashtags_tiktok, hashtags_youtube, hashtags_instagram,
            description_tiktok, description_youtube, description_instagram,
            site_page_url, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        (
            piece_id,
            body.title,
            body.topic,
            body.category,
            body.status,
            body.script,
            body.hook,
            body.call_to_action,
            json.dumps(body.hashtags_tiktok or []),
            json.dumps(body.hashtags_youtube or []),
            json.dumps(body.hashtags_instagram or []),
            body.description_tiktok,
            body.description_youtube,
            body.description_instagram,
            body.site_page_url,
            now,
            now,
        ),
    )
    rows = await execute_query("SELECT * FROM content_pieces WHERE id = ?", (piece_id,))
    return {"piece": _deserialize_piece(rows[0]) if rows else {"id": piece_id}}


@router.get("/pieces/{piece_id}")
async def get_piece(piece_id: str, current_user: dict = Depends(get_admin_user)):
    rows = await execute_query("SELECT * FROM content_pieces WHERE id = ?", (piece_id,))
    if not rows:
        raise HTTPException(status_code=404, detail="Ce contenu n'existe plus.")
    return {"piece": _deserialize_piece(rows[0])}


@router.put("/pieces/{piece_id}")
async def update_piece(
    piece_id: str,
    body: UpdatePieceRequest,
    current_user: dict = Depends(get_admin_user),
):
    if not await execute_query("SELECT id FROM content_pieces WHERE id = ?", (piece_id,)):
        raise HTTPException(status_code=404, detail="Ce contenu n'existe plus.")

    now = datetime.now(timezone.utc).isoformat()
    updates: list[str] = []
    params: list = []

    def _add(value, col: str, transform=None):
        if value is not None:
            updates.append(f"{col} = ?")
            params.append(transform(value) if transform else value)

    _add(body.title,             "title")
    _add(body.topic,             "topic")
    _add(body.category,          "category")
    _add(body.status,            "status")
    _add(body.script,            "script")
    _add(body.hook,              "hook")
    _add(body.call_to_action,    "call_to_action")
    _add(body.hashtags_tiktok,   "hashtags_tiktok",   json.dumps)
    _add(body.hashtags_youtube,  "hashtags_youtube",  json.dumps)
    _add(body.hashtags_instagram,"hashtags_instagram",json.dumps)
    _add(body.description_tiktok,   "description_tiktok")
    _add(body.description_youtube,  "description_youtube")
    _add(body.description_instagram,"description_instagram")
    _add(body.site_page_url,     "site_page_url")

    updates.append("updated_at = ?")
    params.append(now)
    params.append(piece_id)

    if updates:
        await execute_write(
            "UPDATE content_pieces SET " + ", ".join(updates) + " WHERE id = ?",
            tuple(params),
        )
    return {"success": True}


@router.delete("/pieces/{piece_id}")
async def delete_piece(piece_id: str, current_user: dict = Depends(get_admin_user)):
    await execute_write("DELETE FROM content_pieces WHERE id = ?", (piece_id,))
    return {"success": True}


@router.get("/library")
async def get_library(current_user: dict = Depends(get_admin_user)):
    return {"library": CONTENT_LIBRARY}


# ── Script generation ─────────────────────────────────────────────────────────

@router.post("/generate-script")
async def generate_script(
    body: GenerateScriptRequest,
    current_user: dict = Depends(get_admin_user),
):
    system_msg, user_msg = textes_video.consigne(body.topic)
    messages = [
        {"role": "system", "content": system_msg},
        {"role": "user",   "content": user_msg},
    ]

    # ── 1. L'IA, par le premier fournisseur qui répond ───────────────────────
    #
    # La chaîne Groq-puis-Mistral était écrite ici à la main, avec le nom du
    # modèle Mistral en dur — « mistral-small-latest », qui n'est plus un
    # identifiant valide. Le repli aurait donc échoué lui aussi. Elle vit
    # maintenant dans _llm.py, une seule fois pour tout le site.
    for provider in configured_providers():
        try:
            text = await llm_one(provider, messages, temperature=0.75,
                                 max_tokens=2048,
                                 response_format={"type": "json_object"},
                                 timeout=60.0)
            result = json.loads(text)
            return {"success": True, "generated": textes_video.relire(result, body.topic), "source": provider}
        except Exception as exc:
            print(f"[ContentFactory] {provider} indisponible : {exc}")

    # ── 2. Le modèle de secours ──────────────────────────────────────────────
    return {"success": True, "generated": textes_video.modele(body.topic), "source": "template"}


# ── ZIP export ────────────────────────────────────────────────────────────────

def _fmt_srt_time(t: float) -> str:
    h  = int(t // 3600)
    m  = int((t % 3600) // 60)
    s  = int(t % 60)
    ms = int(round((t - int(t)) * 1000))
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def _generate_srt(script: str) -> str:
    words = textes_video.mots_a_dire(script)
    if not words:
        return "1\n00:00:00,000 --> 00:00:45,000\n(Ajouter les sous-titres)\n"
    wps             = 2.5   # ~150 wpm speaking rate
    chunk_size      = 5     # max words per subtitle line
    segments: list[str] = []
    current_start   = 0.0

    for i in range(0, len(words), chunk_size):
        chunk    = words[i : i + chunk_size]
        duration = len(chunk) / wps
        end      = current_start + duration
        segments.append(
            f"{len(segments) + 1}\n"
            f"{_fmt_srt_time(current_start)} --> {_fmt_srt_time(end)}\n"
            f"{' '.join(chunk)}\n"
        )
        current_start = end

    return "\n".join(segments)


@router.get("/export/{piece_id}")
async def export_piece(
    piece_id: str,
    include_chart: bool = Query(False),
    include_screenshot: bool = Query(False),
    include_ai_image: bool = Query(False),
    stock_photo_url: Optional[str] = Query(None),
    current_user: dict = Depends(get_admin_user),
):
    rows = await execute_query("SELECT * FROM content_pieces WHERE id = ?", (piece_id,))
    if not rows:
        raise HTTPException(status_code=404, detail="Ce contenu n'existe plus.")

    p = _deserialize_piece(rows[0])
    topic  = p.get("topic", "Trading")
    script = p.get("script") or ""
    tout_pret = textes_video.modele(topic)

    parties = f"{script}\n\nLES DURÉES\n{textes_video.durees()}\n" if script else "Le texte n'est pas encore écrit.\n"

    tags_yt = ", ".join(p["hashtags_youtube"]) if p["hashtags_youtube"] else "trading, captentdb"

    desc_tt = textes_video.legende(p.get("description_tiktok") or tout_pret["description_tiktok"], p["hashtags_tiktok"])
    desc_yt = (
        f"Titre : {p.get('title') or topic}\n\n"
        f"Description :\n{p.get('description_youtube') or tout_pret['description_youtube']}\n\n"
        f"Mots-clés : {tags_yt}\n"
    )
    desc_ig = textes_video.legende(p.get("description_instagram") or tout_pret["description_instagram"], p["hashtags_instagram"])

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("texte.txt",               script or "Le texte n'est pas encore écrit.\n")
        zf.writestr("texte-et-durees.txt",     parties)
        zf.writestr("sous-titres.srt",         _generate_srt(script))
        zf.writestr("legende-tiktok.txt",      desc_tt)
        zf.writestr("legende-youtube.txt",     desc_yt)
        zf.writestr("legende-instagram.txt",   desc_ig)
        zf.writestr("LISEZ-MOI.txt",           textes_video.lisez_moi(topic))

        # ── Optional visual assets ────────────────────────────────────────────
        if include_chart or include_screenshot or include_ai_image or stock_photo_url:
            try:
                from .content_factory_visuals import generate_chart_b64, take_screenshot_b64
            except ImportError:
                pass
            else:
                if include_chart:
                    try:
                        data_url, _src = await generate_chart_b64(topic, fmt="portrait")
                        if data_url and data_url.startswith("data:image/png;base64,"):
                            img_bytes = base64.b64decode(data_url.split(",", 1)[1])
                            zf.writestr("images/graphique.png", img_bytes)
                    except Exception as exc:
                        print(f"[Export] chart generation failed: {exc}")

                if include_screenshot:
                    try:
                        page_slug = p.get("site_page_url") or textes_video.modele(topic)["site_page_url"]
                        data_url, _src, _err = await take_screenshot_b64(page_slug, fmt="portrait")
                        if data_url and data_url.startswith("data:image/png;base64,"):
                            img_bytes = base64.b64decode(data_url.split(",", 1)[1])
                            zf.writestr("images/page-du-site.png", img_bytes)
                    except Exception as exc:
                        print(f"[Export] screenshot failed: {exc}")

                if include_ai_image:
                    try:
                        from .content_factory_visuals import generate_ai_image_b64
                        data_url, _prompt, _src = await generate_ai_image_b64(topic)
                        if data_url and data_url.startswith("data:image/png;base64,"):
                            img_bytes = base64.b64decode(data_url.split(",", 1)[1])
                            zf.writestr("images/image-ia.png", img_bytes)
                    except Exception as exc:
                        print(f"[Export] AI image failed: {exc}")

        if stock_photo_url:
            try:
                async with httpx.AsyncClient(timeout=30.0) as client:
                    resp = await client.get(stock_photo_url)
                    if resp.status_code == 200:
                        zf.writestr("images/photo.jpg", resp.content)
            except Exception as exc:
                print(f"[Export] stock photo download failed: {exc}")

    buf.seek(0)

    safe_topic = topic.replace(" ", "_").replace("/", "_").replace("&", "et")
    filename   = f"captentdb_{safe_topic}_{datetime.now().strftime('%Y%m%d')}.zip"
    return StreamingResponse(
        buf,
        media_type="application/zip",
        # un en-tête ne porte que des lettres simples : « L’épargne » s'y écrit codé
        headers={"Content-Disposition": f"attachment; filename=\"captentdb.zip\"; filename*=UTF-8''{quote(filename)}"},
    )
