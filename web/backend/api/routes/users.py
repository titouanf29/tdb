"""
User routes — settings, profile, password, RGPD export & account deletion.
"""
import logging
import re
import os
from datetime import datetime, timezone
import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials
from pydantic import BaseModel, Field
from slowapi import Limiter
from ..limite import cle_client  # voir limite.py
from slowapi.util import get_remote_address

from ..database import execute_query, execute_write
from .auth import (
    Refus,
    SESSION_COOKIE,
    regle_mot_de_passe,
    get_current_user,
    hash_password,
    ouvrir_session,
    prenom_net,
    reste_connecte,
    security,
    verify_password,
)
from ._frais import FRAIS_MAXI

logger = logging.getLogger(__name__)
router = APIRouter()

# app.state.limiter and the RateLimitExceeded handler are registered in main.py,
# so a router-local Limiter works. Handlers decorated with @limiter.limit MUST
# take a parameter literally named `request: Request` — hence every Pydantic
# body parameter in this module is named `data`.
limiter = Limiter(key_func=cle_client)

VALID_STYLES     = {"scalp", "day", "swing", "long"}
VALID_RISKS      = {"conservative", "moderate", "aggressive", "very_aggressive"}
VALID_LEVELS     = {"beginner", "intermediate", "expert"}
VALID_THEMES     = {"dark", "light"}
VALID_LANGS      = {"fr", "en"}
VALID_CURRENCIES = {"EUR", "USD"}
VALID_LEVERAGES  = {"1", "2", "5", "10"}
VALID_ACCENTS    = {"blue", "purple", "teal", "orange", "pink"}
VALID_RECAPS     = {"off", "always", "daily", "weekly"}

# Older rows stored human-readable style labels; normalize them on read.
LEGACY_STYLE_MAP = {
    "Day Trading": "day",
    "Scalping": "scalp",
    "scalping": "scalp",
    "Swing Trading": "swing",
    "Long Term": "long",
    "Long Terme": "long",
}

def style_normalise(v) -> str:
    """Un style lisible par le moteur : scalp, day, swing ou long."""
    v = LEGACY_STYLE_MAP.get(v, v)
    return v if v in ("scalp", "day", "swing", "long") else "swing"


SETTINGS_DEFAULTS = {
    "trading_style": "swing",
    "risk_level": "moderate",
    "notifications_enabled": True,
    "theme": "dark",
    "language": "fr",
    "currency": "EUR",
    "default_leverage": "1",
    "accent_color": "blue",
    "recap_frequency": "always",
    "broker": "none",
    "order_mode": "cfd",
    "order_fee": "0",
}

# Le courtier réel, pour que le simulateur passe les ordres comme lui.
VALID_BROKERS = {"none", "trade_republic", "boursorama", "degiro", "cfd", "other"}
VALID_ORDER_MODES = {"cfd", "turbo"}


def _frais(value) -> str:
    """Des frais par ordre lisibles : un nombre entre 0 et 50, virgule acceptée."""
    try:
        v = float(str(value).replace(",", "."))
    except (TypeError, ValueError):
        return "0"
    if not (0 <= v <= FRAIS_MAXI):
        return "0"
    return f"{round(v, 2):g}"


def _clamp(value, allowed: set, fallback: str) -> str:
    """An out-of-range stored value must never reach the client."""
    return value if value in allowed else fallback


async def _safe_query(sql: str, params: tuple = ()) -> list:
    """Some tables are created lazily by their route module — tolerate absence."""
    try:
        return await execute_query(sql, params) or []
    except Exception:
        return []


async def _read_settings(user_id: int) -> dict:
    """Single source of truth for the settings payload shape (GET and PUT)."""
    rows = await execute_query(
        "SELECT * FROM web_user_settings WHERE user_id = ?", (user_id,)
    )
    user_rows = await execute_query(
        "SELECT trading_level FROM web_users WHERE id = ?", (user_id,)
    )
    trading_level = user_rows[0].get("trading_level") if user_rows else None
    if trading_level not in VALID_LEVELS:
        trading_level = None

    row = rows[0] if rows else {}

    def g(col: str):
        val = row.get(col)
        return SETTINGS_DEFAULTS[col] if val is None else val

    raw_style = g("trading_style")
    style = LEGACY_STYLE_MAP.get(raw_style, raw_style)

    notif = row.get("notifications_enabled")
    return {
        "trading_style":         _clamp(style, VALID_STYLES, "day"),
        "risk_level":            _clamp(g("risk_level"), VALID_RISKS, "moderate"),
        "notifications_enabled": True if notif is None else bool(notif),
        "theme":                 _clamp(g("theme"), VALID_THEMES, "dark"),
        "language":              _clamp(g("language"), VALID_LANGS, "fr"),
        "currency":              _clamp(g("currency"), VALID_CURRENCIES, "EUR"),
        "default_leverage":      _clamp(str(g("default_leverage")), VALID_LEVERAGES, "1"),
        "accent_color":          _clamp(g("accent_color"), VALID_ACCENTS, "blue"),
        "recap_frequency":       _clamp(g("recap_frequency"), VALID_RECAPS, "always"),
        "broker":                _clamp(g("broker"), VALID_BROKERS, "none"),
        "order_mode":            _clamp(g("order_mode"), VALID_ORDER_MODES, "cfd"),
        "order_fee":             _frais(g("order_fee")),
        "trading_level":         trading_level,
        "updated_at":            row.get("updated_at"),
    }


class UpdateSettingsRequest(BaseModel):
    trading_style: Optional[str] = None
    risk_level: Optional[str] = None
    notifications_enabled: Optional[bool] = None
    theme: Optional[str] = None
    language: Optional[str] = None
    currency: Optional[str] = None
    default_leverage: Optional[str] = None
    accent_color: Optional[str] = None
    recap_frequency: Optional[str] = None
    trading_level: Optional[str] = None
    broker: Optional[str] = None
    order_mode: Optional[str] = None
    order_fee: Optional[str] = None


@router.get("/settings")
async def get_user_settings(current_user: dict = Depends(get_current_user)):
    """Get web user settings. No row → defaults (nothing is inserted)."""
    return await _read_settings(current_user["id"])


@router.put("/settings")
async def update_user_settings(
    data: UpdateSettingsRequest,
    current_user: dict = Depends(get_current_user),
):
    """Update web user settings (upsert). Returns the full reconciled settings."""
    user_id = current_user["id"]

    for field, allowed in [
        ("trading_style",   VALID_STYLES),
        ("risk_level",      VALID_RISKS),
        ("theme",           VALID_THEMES),
        ("language",        VALID_LANGS),
        ("currency",        VALID_CURRENCIES),
        ("default_leverage", VALID_LEVERAGES),
        ("accent_color",    VALID_ACCENTS),
        ("recap_frequency", VALID_RECAPS),
        ("trading_level",   VALID_LEVELS),
        ("broker",          VALID_BROKERS),
        ("order_mode",      VALID_ORDER_MODES),
    ]:
        value = getattr(data, field)
        if value is not None and value not in allowed:
            raise HTTPException(
                status_code=400,
                detail=f"Valeur invalide pour {field}. Valeurs acceptées : {sorted(allowed)}",
            )

    if data.order_fee is not None:
        brut = str(data.order_fee).replace(",", ".").strip()
        try:
            ok = 0 <= float(brut) <= FRAIS_MAXI
        except ValueError:
            ok = False
        if not ok:
            raise HTTPException(
                status_code=400,
                detail=f"Frais par ordre invalides : un montant entre 0 et {FRAIS_MAXI:g} €.",
            )
        data.order_fee = _frais(brut)

    # trading_level lives on web_users, not on the settings table
    if data.trading_level is not None:
        await execute_write(
            "UPDATE web_users SET trading_level = ? WHERE id = ?",
            (data.trading_level, user_id),
        )

    # Bare upsert: every other column has a DB default, so a trading_level-only
    # PUT can no longer reset trading_style/risk_level.
    await execute_write(
        # Le style explicitement : la colonne a pour défaut l'ancien libellé
        # « Day Trading », que la normalisation du démarrage ne rattrape
        # qu'au redémarrage suivant. D'ici là, le scanner lisait un horizon
        # inconnu et le traitait comme un horizon long.
        "INSERT INTO web_user_settings (user_id, trading_style) VALUES (?, 'swing') ON CONFLICT (user_id) DO NOTHING",
        (user_id,),
    )

    # Fixed field → column mapping. Column names are never derived from input.
    # notifications_enabled == "show in-app price-alert notifications".
    SAFE_COLUMN_MAP = [
        ("trading_style",         data.trading_style),
        ("risk_level",            data.risk_level),
        ("notifications_enabled", None if data.notifications_enabled is None
                                  else (1 if data.notifications_enabled else 0)),
        ("theme",                 data.theme),
        ("language",              data.language),
        ("currency",              data.currency),
        ("default_leverage",      data.default_leverage),
        ("accent_color",          data.accent_color),
        ("recap_frequency",       data.recap_frequency),
        ("broker",                data.broker),
        ("order_mode",            data.order_mode),
        ("order_fee",             data.order_fee),
    ]
    updates, params = [], []
    for col_name, db_val in SAFE_COLUMN_MAP:
        if db_val is not None:
            updates.append(f"{col_name} = ?")
            params.append(db_val)
    if updates:
        updates.append("updated_at = ?")
        params.append(datetime.now(timezone.utc).isoformat())
        params.append(user_id)
        query = "UPDATE web_user_settings SET " + ", ".join(updates) + " WHERE user_id = ?"
        await execute_write(query, tuple(params))

    return {"success": True, "settings": await _read_settings(user_id)}


# === Profile ==================================================================

class UpdateProfileRequest(BaseModel):
    # The 2..40 rule is enforced in the handler (after .strip()) so the client
    # gets a 400 with a French message instead of a raw 422 validation array.
    display_name: str = Field(min_length=1, max_length=200)


@router.put("/profile")
@limiter.limit("10/minute")
async def update_profile(
    request: Request,
    data: UpdateProfileRequest,
    current_user: dict = Depends(get_current_user),
):
    """Update the free-text display name (web_users.first_name). username stays immutable."""
    name = prenom_net(data.display_name)  # la même règle qu'à l'inscription
    if not name:
        raise Refus(400, "Nom d'affichage invalide", "prenom_invalide")

    await execute_write(
        "UPDATE web_users SET first_name = ? WHERE id = ?", (name, current_user["id"])
    )
    return {"success": True, "display_name": name}


# === Password =================================================================

class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    # min length 8 is enforced in the handler (400 + French message, not a 422);
    # 72 is bcrypt's hard input limit.
    new_password: str = Field(min_length=1, max_length=72)


@router.post("/change-password")
@limiter.limit("5/minute")
async def change_password(
    request: Request,
    response: Response,
    data: ChangePasswordRequest,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_user: dict = Depends(get_current_user),
):
    """Change the account password and invalidate every other live session."""
    new = data.new_password
    # La même règle que la réinitialisation, écrite une seule fois (auth.py).
    erreur = regle_mot_de_passe(new)
    if erreur:
        raise Refus(400, erreur, "mdp_faible")
    if new == data.current_password:
        raise HTTPException(
            status_code=400,
            detail="Le nouveau mot de passe doit être différent de l'actuel.",
        )

    # Never trust the bearer token alone.
    if not verify_password(data.current_password, current_user["password_hash"]):
        raise Refus(401, "Mot de passe actuel incorrect", "identifiants")

    uid = current_user["id"]
    changed_at = datetime.now(timezone.utc).isoformat()
    await execute_write(
        "UPDATE web_users SET password_hash = ?, password_changed_at = ? WHERE id = ?",
        (hash_password(new), changed_at, uid),
    )

    # Mint a replacement token so the caller isn't left holding one that
    # get_current_user will now reject.
    token = ouvrir_session(response, {**current_user, "password_changed_at": changed_at},
                           reste_connecte(credentials.credentials))
    # Les autres appareils viennent d'être déconnectés : ils ne reçoivent plus
    # les notifications. Celui-ci se réabonne aussitôt (app/settings/page.tsx).
    from ..services import push
    await push.oublier_les_appareils(uid)
    return {"success": True, "access_token": token, "token_type": "bearer"}


# === RGPD =====================================================================

async def _des_lignes(table: str, uid: int, *en_json: str) -> list:
    """Les lignes d'un compte dans une table. `en_json` : les colonnes qui
    portent du JSON en texte, rendues lisibles plutôt qu'échappées."""
    lignes = await _safe_query(f"SELECT * FROM {table} WHERE user_id = ?", (uid,))
    for ligne in lignes:
        for col in en_json:
            try:
                ligne[col] = json.loads(ligne[col])
            except (KeyError, TypeError, ValueError):
                pass  # colonne absente, vide ou illisible : rendue telle quelle
    return lignes


async def _une_ligne(table: str, uid: int, *en_json: str) -> Optional[dict]:
    lignes = await _des_lignes(table, uid, *en_json)
    return lignes[0] if lignes else None


@router.get("/export")
@limiter.limit("3/minute")
async def export_user_data(
    request: Request,
    current_user: dict = Depends(get_current_user),
):
    """RGPD art. 20 — full portable export of the user's own data."""
    uid = current_user["id"]
    web_uid = f"web_{uid}"
    tuid = (str(uid), web_uid)

    wallet_rows = await _safe_query(
        "SELECT * FROM wallet WHERE user_id IN (?, ?)", tuid
    )

    # account is built by explicit key selection — password_hash must never leak.
    account = {
        "id": uid,
        "email": current_user.get("email"),
        "username": current_user.get("username"),
        "display_name": current_user.get("first_name"),
        "last_name": current_user.get("last_name"),
        "created_at": current_user.get("created_at"),
        "last_login": current_user.get("last_login"),
        "email_verified": bool(current_user.get("email_verified")),
        "trading_level": current_user.get("trading_level"),
        "is_premium": bool(current_user.get("is_premium")),
    }

    payload = {
        "export_version": 1,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "account": account,
        "settings": await _read_settings(uid),
        "wallet": wallet_rows[0] if wallet_rows else None,
        # TEXT user_id, "web_{id}" convention
        "positions": await _safe_query(
            "SELECT * FROM positions WHERE user_id IN (?, ?)", tuid),
        "real_positions": await _safe_query(
            "SELECT * FROM real_positions WHERE user_id IN (?, ?)", tuid),
        "journal": await _safe_query(
            "SELECT * FROM trading_journal WHERE user_id IN (?, ?)", tuid),
        # price_alerts uses the plain "{id}" convention (price_alerts._uid)
        "price_alerts": await _safe_query(
            "SELECT * FROM price_alerts WHERE user_id IN (?, ?)", tuid),
        # INTEGER user_id
        "favorites": await _safe_query(
            "SELECT * FROM web_favorites WHERE user_id = ?", (uid,)),
        "ai_chat": await _safe_query(
            "SELECT * FROM web_ai_chat WHERE user_id = ?", (uid,)),
        "notifications": await _safe_query(
            "SELECT * FROM user_notifications WHERE user_id = ?", (uid,)),
        "profile": await _une_ligne("user_profile", uid, "markets", "connait"),
        "strategies": await _des_lignes("strategies", uid, "regles", "origine"),
        "lessons": await _des_lignes("user_lessons", uid),
        "progress": await _une_ligne("user_progress", uid, "badges"),
        "notification_preferences": await _une_ligne("notif_preferences", uid, "reglages"),
        "espace_reglages": await _une_ligne("espace_reglages", uid, "reglages"),
        "espace_notes": await _des_lignes("espace_notes", uid),
        # Ce que la personne a écrit aux autres. Colonnes choisies une à une : le
        # numéro de compte de qui lui a répondu n'est pas à elle.
        "community_messages": await _safe_query(
            "SELECT id, content, created_at FROM community_messages WHERE user_id = ? ORDER BY id", (uid,)),
        "team_messages": await _safe_query(
            "SELECT t.subject, m.message, m.is_admin, m.created_at FROM admin_ticket_messages m "
            "JOIN admin_tickets t ON t.id = m.ticket_id WHERE t.user_id = ? ORDER BY m.id", (uid,)),
        # Ce que le site compte : une ligne par jour et par usage, jamais ce qui a
        # été lu, cherché ou acheté. L'administration lit ces mêmes lignes.
        "visites": await _safe_query(
            "SELECT jour, type, COALESCE(nb, 1) AS nb FROM evenements WHERE user_id = ? ORDER BY jour, type", (uid,)),
        # Les actifs analysés, gardés pour dire ce qui a changé depuis.
        "analyses": await _safe_query(
            "SELECT symbol, timeframe, score, trend, prix, lu_le FROM analyses_lues WHERE user_id = ? ORDER BY lu_le", (uid,)),
        "missions": await _safe_query(
            "SELECT mission_id, status, progress, completed_at FROM user_missions WHERE user_id = ? ORDER BY id", (uid,)),
        "defis": await _safe_query(
            "SELECT semaine, rejoint_le FROM defi_participants WHERE user_id = ? ORDER BY semaine", (uid,)),
        "intentions": await _safe_query(
            "SELECT date, intent, response, created_at FROM daily_intents WHERE user_id = ? ORDER BY id", (uid,)),
        "syntheses": await _safe_query(
            "SELECT lundi, texte, created_at FROM weekend_synthese WHERE user_id = ? ORDER BY lundi", (uid,)),
        "demandes_actifs": await _safe_query(
            "SELECT symbol, asset_name, reason, status, created_at FROM asset_requests WHERE user_id = ? ORDER BY id", (uid,)),
        "demandes_premium": await _safe_query(
            "SELECT message, status, admin_response, created_at FROM premium_requests WHERE user_id = ? ORDER BY id", (uid,)),
        # Les preuves de l'accord donné à l'inscription (vides pour un compte
        # créé avant qu'elles soient gardées).
        "accords": {k: current_user.get(k) for k in ("cgu_acceptees_le", "cgu_version", "majeur_declare_le")},
    }

    stamp = datetime.now(timezone.utc).strftime("%Y%m%d")
    filename = f"tdb-export-{current_user.get('username') or uid}-{stamp}.json"
    return JSONResponse(
        content=payload,
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


class DeleteAccountRequest(BaseModel):
    password: str
    confirm: str


# Tout ce qui appartient à un compte, par la convention de son user_id. Une
# table oubliée ici garde des données personnelles après la suppression :
# la liste a été dressée à partir de toutes les tables du site.
_TABLES_TEXTE = ("positions", "real_positions", "trading_journal", "price_alerts",
                 "dashboard_snapshots", "wallet")
_TABLES_ENTIER = ("web_favorites", "web_ai_chat", "user_notifications", "user_changelog_reads",
                  "web_scan_usage", "user_missions", "user_progress", "user_lessons",
                  "community_message_likes", "community_messages", "admin_ticket_messages",
                  "admin_tickets", "daily_intents", "email_verification_tokens",
                  "password_reset_tokens", "push_abonnements", "user_profile", "asset_requests",
                  "premium_requests", "macro_notifie", "weekend_synthese", "strategies",
                  "web_user_settings", "notif_preferences", "evenements", "analyses_lues",
                  "defi_participants", "community_signalements", "espace_reglages",
                  "espace_notes", "espace_ordres", "nord_questions")

# Ce qui parle du compte sans porter son numéro : à effacer AVANT les tables
# ci-dessus, dont ces requêtes se servent encore pour s'y retrouver.
_LIES_AU_COMPTE = (
    # Ses demandes Premium et ses échanges avec l'équipe, réponses comprises.
    "DELETE FROM premium_request_messages WHERE sender_id = ?",
    "DELETE FROM premium_request_messages WHERE request_id IN (SELECT id FROM premium_requests WHERE user_id = ?)",
    "DELETE FROM admin_ticket_messages WHERE ticket_id IN (SELECT id FROM admin_tickets WHERE user_id = ?)",
    # Ce que d'autres ont posé sur ses messages de la Communauté.
    "DELETE FROM community_message_likes WHERE message_id IN (SELECT id FROM community_messages WHERE user_id = ?)",
    "DELETE FROM community_signalements WHERE message_id IN (SELECT id FROM community_messages WHERE user_id = ?)",
    # Ce qu'il y a écrit, cité dans la cloche des autres.
    *(f"DELETE FROM user_notifications WHERE cle IN (SELECT {c} FROM community_messages WHERE user_id = ?)"
      for c in ("'reponse:' || id", "'signalement:' || id || ':premier'", "'signalement:' || id || ':masque'")),
)


async def _effacer(sql: str, params: tuple) -> None:
    """Une table créée à la première visite peut ne pas exister encore : rien à
    y effacer. Toute autre panne remonte : passée sous silence, elle laissait
    des données derrière un compte annoncé comme supprimé. Le compte étant
    effacé en dernier, la personne peut recommencer."""
    try:
        await execute_write(sql, params)
    except Exception as e:
        absente = type(e).__name__ in ("UndefinedTableError", "UndefinedColumnError") \
            or "no such table" in str(e) or "no such column" in str(e)
        if not absente:
            raise


def _pour_like(texte: str) -> str:
    return re.sub(r"([!%_])", r"!\1", texte or "")


async def effacer_compte(uid: int) -> None:
    """Supprime un compte et toutes ses données (RGPD, art. 17).

    La même fonction sert à l'utilisateur (réglages) et à l'administration.
    L'abonnement Stripe est annulé AVANT d'effacer quoi que ce soit : effacé
    d'abord, le compte disparaissait et la carte continuait d'être débitée
    chaque mois, sans plus aucun moyen de le voir ni de l'arrêter depuis le
    site. Si Stripe refuse, rien n'est supprimé et l'erreur est rendue."""
    rows = await execute_query("SELECT email, username, stripe_subscription_id FROM web_users WHERE id = ?", (uid,))
    if not rows:
        raise HTTPException(status_code=404, detail="Compte introuvable.")
    sid = rows[0].get("stripe_subscription_id")
    if sid and os.getenv("STRIPE_SECRET_KEY"):
        try:
            import stripe
            stripe.api_key = os.getenv("STRIPE_SECRET_KEY", "")
            stripe.Subscription.cancel(sid)
        except Exception as e:
            if "No such subscription" not in str(e) and "canceled" not in str(e).lower():
                raise HTTPException(status_code=502,
                                    detail=f"L'abonnement Stripe n'a pas pu être annulé, rien n'a été supprimé : {e}")

    email, pseudo = rows[0]["email"], rows[0]["username"]
    await _effacer_traces(uid, email, pseudo)
    await execute_write("DELETE FROM web_users WHERE id = ?", (uid,))
    # Une seconde fois : une page restée ouverte (un achat, une lecture) a pu
    # écrire derrière la première. Plus rien n'entre maintenant : ce numéro de
    # compte ne passe plus aucune porte.
    try:
        await _effacer_traces(uid, email, pseudo)
    except Exception as e:
        logger.warning("compte %s supprimé, second passage incomplet (%s)", uid, type(e).__name__)


async def _effacer_traces(uid: int, email: str, pseudo: str) -> None:
    """Tout ce qui parle d'un compte, sauf la ligne du compte lui-même."""
    tuid = (str(uid), f"web_{uid}")  # les deux conventions des user_id texte
    for sql in _LIES_AU_COMPTE:
        await _effacer(sql, (uid,))
    for tbl in _TABLES_TEXTE:
        await _effacer(f"DELETE FROM {tbl} WHERE user_id IN (?, ?)", tuid)
    for tbl in _TABLES_ENTIER:
        await _effacer(f"DELETE FROM {tbl} WHERE user_id = ?", (uid,))
    # Les annonces reçues par l'équipe : elles portent son adresse, son prénom, le
    # sujet de ses messages. Leur lien finit par son numéro.
    for tbl in ("admin_notifications", "user_notifications"):
        await _effacer(f"DELETE FROM {tbl} WHERE link LIKE '/admin?%' AND link LIKE ?", (f"%&compte={uid}",))
    await _effacer("DELETE FROM admin_notifications WHERE type = 'new_user' AND message LIKE ? ESCAPE '!'",
                   (f"%({_pour_like(email)})%",))
    # Celles du Premium n'ont que le pseudo, en tête de phrase (premium.py).
    await _effacer("DELETE FROM admin_notifications WHERE (type = 'premium_request' AND message = ?) "
                   "OR (type = 'premium_message' AND message LIKE ? ESCAPE '!')",
                   (f"{pseudo} souhaite passer Premium", f"{_pour_like(pseudo)} a repondu a sa demande Premium #%"))
    # Le journal de l'administration ne note plus que des numéros de compte. Ses
    # vieilles lignes citaient l'adresse : la ligne reste, l'adresse s'en va.
    await _effacer("UPDATE admin_audit_log SET details = REPLACE(details, ?, ?) WHERE details LIKE ? ESCAPE '!'",
                   (email, f"compte {uid}", f"%{_pour_like(email)}%"))


@router.delete("/me")
@limiter.limit("3/minute")
async def delete_account(
    request: Request,
    response: Response,
    data: DeleteAccountRequest,
    current_user: dict = Depends(get_current_user),
):
    """RGPD art. 17 — permanently delete the account and cascade its data."""
    if data.confirm.strip().upper() not in {"SUPPRIMER", "DELETE"}:
        raise HTTPException(
            status_code=400,
            detail="Confirmation invalide. Tapez SUPPRIMER pour confirmer.",
        )
    if not verify_password(data.password, current_user["password_hash"]):
        raise Refus(401, "Mot de passe incorrect", "identifiants")

    await effacer_compte(current_user["id"])
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"success": True}


@router.get("/favorites")
async def get_favorites(current_user: dict = Depends(get_current_user)):
    """Get user's favorite assets"""
    user_id = current_user["id"]
    favorites = await execute_query(
        "SELECT symbol FROM web_favorites WHERE user_id = ? ORDER BY added_at DESC",
        (user_id,)
    )
    return {"favorites": [f["symbol"] for f in favorites]}


@router.post("/favorites/{symbol}")
async def add_favorite(symbol: str, current_user: dict = Depends(get_current_user)):
    """Add asset to favorites"""
    user_id = current_user["id"]
    existing = await execute_query(
        "SELECT symbol FROM web_favorites WHERE user_id = ? AND symbol = ?",
        (user_id, symbol.upper())
    )
    if existing:
        return {"success": False, "message": "Vous suivez déjà cet actif."}
    await execute_write(
        "INSERT INTO web_favorites (user_id, symbol, added_at) VALUES (?, ?, ?)",
        (user_id, symbol.upper(), datetime.now(timezone.utc).isoformat())
    )
    return {"success": True, "message": f"Vous suivez {symbol}."}


@router.delete("/favorites/{symbol}")
async def remove_favorite(symbol: str, current_user: dict = Depends(get_current_user)):
    """Remove asset from favorites"""
    await execute_write(
        "DELETE FROM web_favorites WHERE user_id = ? AND symbol = ?",
        (current_user["id"], symbol.upper())
    )
    return {"success": True, "message": f"{symbol} removed from favorites"}


@router.get("/public-settings")
async def get_public_settings(current_user: dict = Depends(get_current_user)):
    """Return admin_settings keys that are safe for any authenticated user to read."""
    # « gold_hub_enabled » a disparu avec l'écran Gold Hub : plus rien ne
    # l'écrit ni ne le lit. Une éventuelle ligne restée en base est simplement
    # ignorée — on ne la supprime pas, une donnée d'exploitation ne se détruit
    # pas au passage d'un nettoyage de code.
    PUBLIC_KEYS = {"maintenance_mode", "registration_enabled"}
    DEFAULTS = {"maintenance_mode": "false", "registration_enabled": "true"}
    rows = await execute_query(
        "SELECT key, value FROM admin_settings WHERE key IN ({})".format(
            ",".join("?" * len(PUBLIC_KEYS))
        ),
        tuple(PUBLIC_KEYS),
    )
    result = dict(DEFAULTS)
    result.update({r["key"]: r["value"] for r in (rows or [])})
    return {"settings": result}


# ─── Profil de personnalisation ───────────────────────────────────────────────
#
# Trois questions, et une règle qui a décidé lesquelles : chacune doit changer
# quelque chose de visible. Une question posée dont la réponse ne sert à rien
# est un formulaire pour rien — elle coûte du temps à l'inscription, donne
# l'impression d'un fichage, et déçoit quand l'utilisateur constate que rien
# n'a bougé.
#
#   goal         pourquoi la personne est là -> ce que l'accueil met en avant
#   markets      ce qu'elle suit             -> la place ouverte par défaut
#                                               dans les Marchés
#   weekly_time  le temps dont elle dispose  -> le rythme proposé au Parcours
#
# Le niveau (trading_level) reste où il est, dans les réglages : il est
# antérieur à ce profil et déjà lu par plusieurs écrans.

VALID_GOALS = {"comprendre", "tester", "suivre"}
VALID_MARKETS = {"europe", "usa", "crypto", "devises", "matieres"}
VALID_TIMES = {"court", "moyen", "long"}

# ── Les réponses qui entrent dans le CALCUL de l'analyse ────────────────────
#
# Les trois champs ci-dessus orientent des écrans. Ceux-ci sont lus par
# routes/_personnel.py et produisent des nombres : la taille de position, la
# comparaison du stop avec la perte acceptée, la faisabilité de la fenêtre de
# trade. Les ensembles sont donc fermés pour la même raison que plus haut —
# une valeur inattendue produirait une phrase fausse à propos de l'argent de
# quelqu'un.
VALID_DISPONIBILITES = {"continu", "quotidien", "soir", "weekend"}
VALID_REACTIONS = {"coupe", "attend", "renforce", "inconnu"}
VALID_LECTURES = {"verdict", "raisons", "detail"}
VALID_PERTES = {2, 5, 10, 20}
VALID_INDICATEURS = {"rsi", "macd", "ema", "bollinger", "adx", "atr", "volume"}
# Un plafond, pas un jugement : au-delà, c'est une faute de frappe.
MISE_MAX_EUR = 10_000_000


class ProfileRequest(BaseModel):
    goal: Optional[str] = None
    markets: Optional[List[str]] = None
    weekly_time: Optional[str] = None
    # Les intentions. `0` pour mise_eur vaut « je préfère ne pas le dire » et
    # efface la valeur, ce qui doit rester possible à tout moment.
    mise_eur: Optional[int] = None
    perte_max_pct: Optional[int] = None
    disponibilite: Optional[str] = None
    reaction: Optional[str] = None
    lecture: Optional[str] = None
    # Quand la fenêtre de bienvenue a été fermée (ISO) : vaut pour tous les appareils.
    bienvenue_vue: Optional[str] = None
    connait: Optional[List[str]] = None


@router.get("/profile-preferences")
async def get_profile_preferences(current_user: dict = Depends(get_current_user)):
    vide = {
        "goal": None, "markets": [], "weekly_time": None, "updated_at": None,
        "mise_eur": None, "perte_max_pct": None, "disponibilite": None,
        "reaction": None, "lecture": None, "connait": [], "intentions_at": None,
        "bienvenue_vue": None,
    }
    rows = await execute_query(
        "SELECT goal, markets, weekly_time, updated_at, mise_eur, perte_max_pct, "
        "disponibilite, reaction, lecture, connait, intentions_at, bienvenue_vue "
        "FROM user_profile WHERE user_id = ?",
        (current_user["id"],),
    )
    if not rows:
        return vide

    r = rows[0]
    try:
        markets = json.loads(r.get("markets") or "[]")
    except (ValueError, TypeError):
        markets = []
    try:
        connait = json.loads(r.get("connait") or "[]")
    except (ValueError, TypeError):
        connait = []

    def _dans(valeur, ensemble):
        return valeur if valeur in ensemble else None

    mise = r.get("mise_eur")
    perte = r.get("perte_max_pct")
    return {
        "goal": _dans(r.get("goal"), VALID_GOALS),
        "markets": [m for m in markets if m in VALID_MARKETS],
        "weekly_time": _dans(r.get("weekly_time"), VALID_TIMES),
        "updated_at": r.get("updated_at"),
        "mise_eur": int(mise) if isinstance(mise, int) and 0 < mise <= MISE_MAX_EUR else None,
        "perte_max_pct": int(perte) if perte in VALID_PERTES else None,
        "disponibilite": _dans(r.get("disponibilite"), VALID_DISPONIBILITES),
        "reaction": _dans(r.get("reaction"), VALID_REACTIONS),
        "lecture": _dans(r.get("lecture"), VALID_LECTURES),
        "connait": [c for c in connait if c in VALID_INDICATEURS],
        "intentions_at": r.get("intentions_at"),
        "bienvenue_vue": r.get("bienvenue_vue"),
    }


@router.put("/profile-preferences")
async def update_profile_preferences(
    data: ProfileRequest,
    current_user: dict = Depends(get_current_user),
):
    """Partial update: only the fields actually sent are touched.

    Validated against the allowed sets rather than stored as received — these
    values steer which screen opens on what, so an unexpected string would
    silently land a user on a blank default with no way to tell why.
    """
    user_id = current_user["id"]
    now = datetime.now(timezone.utc).isoformat()

    current = await get_profile_preferences(current_user)

    goal = current["goal"]
    if data.goal is not None:
        if data.goal not in VALID_GOALS:
            raise HTTPException(status_code=400, detail=f"Objectif inconnu : {data.goal}")
        goal = data.goal

    markets = current["markets"]
    if data.markets is not None:
        unknown = [m for m in data.markets if m not in VALID_MARKETS]
        if unknown:
            raise HTTPException(status_code=400, detail=f"Marché inconnu : {unknown[0]}")
        # Dédoublonné en gardant l'ordre : c'est l'ordre de préférence, et
        # les Marchés ouvrent sur le premier.
        markets = list(dict.fromkeys(data.markets))[:5]

    weekly_time = current["weekly_time"]
    if data.weekly_time is not None:
        if data.weekly_time not in VALID_TIMES:
            raise HTTPException(status_code=400, detail=f"Rythme inconnu : {data.weekly_time}")
        weekly_time = data.weekly_time

    # ── Les intentions ──────────────────────────────────────────────────────
    #
    # Même règle partout : un champ absent n'est pas touché, un champ envoyé
    # est validé. `mise_eur = 0` est la seule valeur qui EFFACE — « je préfère
    # ne pas le dire » doit rester disponible après avoir répondu, sans quoi
    # une réponse donnée une fois serait définitive.
    mise = current["mise_eur"]
    if data.mise_eur is not None:
        if data.mise_eur == 0:
            mise = None
        elif 0 < data.mise_eur <= MISE_MAX_EUR:
            mise = data.mise_eur
        else:
            raise HTTPException(status_code=400, detail="Montant hors limites")

    perte = current["perte_max_pct"]
    if data.perte_max_pct is not None:
        if data.perte_max_pct == 0:
            perte = None
        elif data.perte_max_pct in VALID_PERTES:
            perte = data.perte_max_pct
        else:
            raise HTTPException(status_code=400, detail=f"Perte inconnue : {data.perte_max_pct}")

    def _valide(envoye, actuel, ensemble, nom):
        if envoye is None:
            return actuel
        if envoye == "":
            return None
        if envoye not in ensemble:
            raise HTTPException(status_code=400, detail=f"{nom} inconnu : {envoye}")
        return envoye

    disponibilite = _valide(data.disponibilite, current["disponibilite"],
                            VALID_DISPONIBILITES, "Disponibilité")
    reaction = _valide(data.reaction, current["reaction"], VALID_REACTIONS, "Réaction")
    lecture = _valide(data.lecture, current["lecture"], VALID_LECTURES, "Mode de lecture")

    connait = current["connait"]
    if data.connait is not None:
        inconnu = [c for c in data.connait if c not in VALID_INDICATEURS]
        if inconnu:
            raise HTTPException(status_code=400, detail=f"Indicateur inconnu : {inconnu[0]}")
        connait = list(dict.fromkeys(data.connait))

    # La date des intentions n'est posée que lorsqu'une intention est
    # réellement répondue : elle sert à savoir s'il faut proposer le
    # questionnaire, et une simple mise à jour de marchés ne doit pas faire
    # croire qu'il a été rempli.
    touche_intentions = any(v is not None for v in (
        data.mise_eur, data.perte_max_pct, data.disponibilite,
        data.reaction, data.lecture, data.connait,
    ))
    intentions_at = now if touche_intentions else current.get("intentions_at")

    bienvenue_vue = current.get("bienvenue_vue")
    if data.bienvenue_vue is not None:
        if len(data.bienvenue_vue) > 40 or any(c in data.bienvenue_vue for c in "<>\n\r\t"):
            raise HTTPException(status_code=400, detail="Horodatage invalide")
        bienvenue_vue = data.bienvenue_vue or None

    # ON CONFLICT DO UPDATE : deux onglets ouverts, ou un double envoi, ne
    # doivent pas remonter une violation de clé primaire en 500.
    await execute_write(
        """INSERT INTO user_profile (user_id, goal, markets, weekly_time, updated_at,
                                     mise_eur, perte_max_pct, disponibilite, reaction,
                                     lecture, connait, intentions_at, bienvenue_vue)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id) DO UPDATE
           SET goal = EXCLUDED.goal,
               markets = EXCLUDED.markets,
               weekly_time = EXCLUDED.weekly_time,
               updated_at = EXCLUDED.updated_at,
               mise_eur = EXCLUDED.mise_eur,
               perte_max_pct = EXCLUDED.perte_max_pct,
               disponibilite = EXCLUDED.disponibilite,
               reaction = EXCLUDED.reaction,
               lecture = EXCLUDED.lecture,
               connait = EXCLUDED.connait,
               intentions_at = EXCLUDED.intentions_at,
               bienvenue_vue = EXCLUDED.bienvenue_vue""",
        (user_id, goal, json.dumps(markets), weekly_time, now,
         mise, perte, disponibilite, reaction, lecture, json.dumps(connait), intentions_at, bienvenue_vue),
    )

    return {
        "goal": goal, "markets": markets, "weekly_time": weekly_time, "updated_at": now,
        "mise_eur": mise, "perte_max_pct": perte, "disponibilite": disponibilite,
        "reaction": reaction, "lecture": lecture, "connait": connait,
        "intentions_at": intentions_at, "bienvenue_vue": bienvenue_vue,
    }
