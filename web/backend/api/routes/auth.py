"""
Authentication routes - Email/Password with email verification
"""
import asyncio
import hashlib
import json
import logging
import os
import re
import secrets
import unicodedata
from datetime import datetime, timedelta, timezone
from typing import Optional

from fastapi import APIRouter, HTTPException, Depends, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.routing import APIRoute
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from pydantic import BaseModel, field_validator, EmailStr, Field, StrictBool
import jwt
from jwt import PyJWTError as JWTError
import bcrypt
from slowapi import Limiter
from ..limite import cle_client  # voir limite.py
from slowapi.util import get_remote_address

from ..database import execute_query, execute_write, create_admin_notification
from ..email_service import appel, send_verification_email, send_password_reset_email, EMAIL_ENABLED
from ..temps import PARIS
from ._fr import jour_fr


# === Les refus, avec leur code ================================================
#
# `detail` est une phrase, faite pour être lue. Une page qui doit réagir (revenir
# au champ de l'e-mail, proposer la connexion) ne peut pas s'y fier : un mot
# corrigé la casserait. Chaque refus porte donc aussi un code court, dans
# l'en-tête `X-Code` et dans le corps, à côté de `detail`.

class Refus(HTTPException):
    """Un refus avec son code. `infos` : des champs de plus dans le corps."""

    def __init__(self, status_code: int, detail: str, code: str, **infos):
        super().__init__(status_code=status_code, detail=detail, headers={"X-Code": code})
        self.code = code
        self.infos = infos


async def _rendre_refus(request: Request, exc: Refus) -> JSONResponse:
    """Le code dans le corps, à côté de la phrase. Branché dans main.py : un
    compte suspendu est refusé depuis n'importe quelle route."""
    return JSONResponse(status_code=exc.status_code, headers=exc.headers,
                        content={"detail": exc.detail, "code": exc.code, **exc.infos})


# Le champ mal formé, et le code qui le désigne.
_CODES_CHAMPS = {"email": "email_invalide", "password": "mdp_faible", "first_name": "prenom_invalide",
                 "username": "pseudo_invalide", "majeur": "accord", "cgu_version": "accord"}


class _RouteCompte(APIRoute):
    """Les routes de ce fichier : un formulaire mal rempli (422) reçoit, lui
    aussi, son code. Sa liste de messages reste celle de l'application."""

    def get_route_handler(self):
        suite = super().get_route_handler()

        async def traiter(request: Request) -> Response:
            try:
                return await suite(request)
            except RequestValidationError as exc:
                rendre = request.app.exception_handlers.get(RequestValidationError)
                champs = [str(e.get("loc", ("",))[-1]) for e in exc.errors()]
                code = next((_CODES_CHAMPS[c] for c in champs if c in _CODES_CHAMPS), None)
                if code == "mdp_faible" and request.scope["path"].endswith("/login"):
                    code = "identifiants"  # à la connexion, un mot de passe absent n'est pas « faible »
                if not rendre or not code:
                    raise
                reponse = await rendre(request, exc)
                return JSONResponse(status_code=reponse.status_code, headers={"X-Code": code},
                                    content={**json.loads(reponse.body), "code": code})

        return traiter


router = APIRouter(route_class=_RouteCompte)
security = HTTPBearer(auto_error=False)
limiter = Limiter(key_func=cle_client)

# JWT Configuration
from ..secret_jwt import SECRET as _JWT_SECRET_ENV  # voir secret_jwt.py
from ..environnement import EN_PRODUCTION
SECRET_KEY = _JWT_SECRET_ENV
ALGORITHM = "HS256"
ACCESS_TOKEN_EXPIRE_HOURS = 1   # session courte (sans "rester connecté")
REMEMBER_ME_EXPIRE_DAYS   = 30  # session longue (avec "rester connecté")

VERIFICATION_EXPIRE_HOURS = 24


# === Models ===

class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    # Lettres, chiffres, point, tiret et souligné : le pseudo est repris dans
    # les e-mails du site, il ne doit pas pouvoir y injecter du HTML.
    # Les espaces sont permis à l'intérieur (« Jean Dupont ») : ils ne peuvent
    # rien injecter. Ceux du début et de la fin sont retirés.
    # Absent, il est fabriqué à partir du prénom (voir pseudo_fabrique).
    username: Optional[str] = Field(default=None, min_length=3, max_length=30, pattern=r"^[A-Za-zÀ-ÿ0-9_.\- ]+$")
    first_name: Optional[str] = Field(default=None, max_length=100)
    # L'accord donné : la majorité déclarée et la version des conditions lue.
    # Absents tous les deux, c'est l'ancien formulaire (une seule case, vérifiée
    # dans la page) ; dès que l'un est envoyé, les deux sont exigés.
    majeur: Optional[StrictBool] = None
    cgu_version: Optional[str] = Field(default=None, max_length=40, pattern=r"^[A-Za-z0-9_.\- ]*$")
    remember_me: bool = False

    @field_validator("username", mode="before")
    @classmethod
    def _pseudo_net(cls, v):
        # « Jean   Dupont  » devient « Jean Dupont ».
        return " ".join(str(v).split()) if isinstance(v, str) else v

    @field_validator("email", mode="before")
    @classmethod
    def _email_net(cls, v):
        # Un espace collé par le clavier du téléphone ne doit pas tout refuser.
        return v.strip() if isinstance(v, str) else v


class LoginRequest(BaseModel):
    email: EmailStr
    password: str
    remember_me: bool = False

    @field_validator("email", mode="before")
    @classmethod
    def _email_net(cls, v):
        return v.strip() if isinstance(v, str) else v


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: dict


# === Helpers ===

# bcrypt refuses anything over 72 BYTES (not characters): "éé…" is 2 bytes per
# char, so a 40-char accented passphrase overflows and raises ValueError. Left
# unhandled that surfaced as a 500 on register / login / change-password /
# delete-account. We truncate on the byte boundary — the historical bcrypt
# behaviour — instead of crashing.
BCRYPT_MAX_BYTES = 72


def _bcrypt_bytes(password: str) -> bytes:
    raw = (password or "").encode("utf-8")
    if len(raw) <= BCRYPT_MAX_BYTES:
        return raw
    # Cut at a valid UTF-8 boundary so we never split a multibyte character
    return raw[:BCRYPT_MAX_BYTES].decode("utf-8", "ignore").encode("utf-8")


def hash_password(password: str) -> str:
    return bcrypt.hashpw(_bcrypt_bytes(password), bcrypt.gensalt()).decode()


def verify_password(password: str, hashed: str) -> bool:
    """Never raises: a malformed/legacy hash means 'wrong password', not a 500."""
    try:
        return bcrypt.checkpw(_bcrypt_bytes(password), (hashed or "").encode())
    except (ValueError, TypeError):
        return False


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (expires_delta or timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS))
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)


def duree_session(remember_me: bool) -> timedelta:
    return (timedelta(days=REMEMBER_ME_EXPIRE_DAYS) if remember_me
            else timedelta(hours=ACCESS_TOKEN_EXPIRE_HOURS))


def reste_connecte(jeton: Optional[str], user_id: Optional[int] = None) -> bool:
    """« Rester connecté » était-il coché pour ce jeton ? Non, s'il est
    illisible, périmé, ou s'il appartient à un autre compte que `user_id`."""
    try:
        p = jwt.decode(jeton or "", SECRET_KEY, algorithms=[ALGORITHM])
    except JWTError:
        return False
    return bool(p.get("rm", False)) and (user_id is None or p.get("sub") == str(user_id))


def token_payload(user: dict, remember_me: bool = False) -> dict:
    """Build the JWT payload for a user.

    `pwc` (password changed at) is stamped in so that changing the password
    invalidates every token minted before the change (see get_current_user).
    Users who never changed their password have password_changed_at NULL and
    therefore no `pwc` claim — their existing sessions are never invalidated.
    """
    p = {"sub": str(user["id"]), "rm": remember_me}
    if user.get("password_changed_at"):
        p["pwc"] = user["password_changed_at"]
    return p


async def _create_verification_token(user_id: int) -> str:
    """Generate and store a fresh verification token, deleting old ones."""
    await execute_write(
        "DELETE FROM email_verification_tokens WHERE user_id = ?",
        (user_id,)
    )
    token = secrets.token_urlsafe(32)
    expires_at = (datetime.now(timezone.utc) + timedelta(hours=VERIFICATION_EXPIRE_HOURS)).isoformat()
    await execute_write(
        """INSERT INTO email_verification_tokens (user_id, token, expires_at, created_at)
           VALUES (?, ?, ?, ?)""",
        (user_id, token, expires_at, datetime.now(timezone.utc).isoformat())
    )
    return token


# === La suspension ============================================================

# Ce qu'un compte suspendu peut encore atteindre : écrire à l'équipe et lire sa
# réponse. Une adresse ouvre aussi ce qui est dessous (« …/12/lu »). Un seul
# geste s'y ajoute : retirer son appareil des notifications en se déconnectant.
# Rien d'autre ne doit entrer ici.
_OUVERT_AUX_SUSPENDUS = ("/api/community/messages-equipe",)
_RETRAIT_D_APPAREIL = ("DELETE", "/api/push/abonnement")


def _ouvert_aux_suspendus(request: Request) -> bool:
    # `scope["path"]`, l'adresse qui a servi à choisir la route : `request.url`
    # se reconstruit avec l'en-tête Host, que le visiteur écrit lui-même.
    chemin = request.scope.get("path", "")
    return ((request.scope.get("method"), chemin) == _RETRAIT_D_APPAREIL
            or any(chemin == a or chemin.startswith(a + "/") for a in _OUVERT_AUX_SUSPENDUS))


def _instant(texte) -> Optional[datetime]:
    """Un instant ISO, ou None. Sans fuseau, il est lu en UTC."""
    try:
        d = datetime.fromisoformat(str(texte))
    except ValueError:
        return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def suspension_de(user: dict) -> Optional[dict]:
    """La suspension en cours d'un compte, `{"motif", "jusqu_au"}`, ou None.

    `suspendu_jusqu_au` dépassé : le compte est rouvert, même si `is_active`
    vaut encore 0. Une date illisible ne rouvre rien. `is_active = 0` sans
    `suspendu_le` est l'ancienne suspension, sans motif ni fin."""
    if user.get("suspendu_le"):
        brut = user.get("suspendu_jusqu_au")
        fin = _instant(brut) if brut else None
        if fin and fin <= datetime.now(timezone.utc):
            return None
        return {"motif": (user.get("suspendu_motif") or "").strip() or None,
                "jusqu_au": fin.isoformat() if fin else None}
    if user.get("is_active") in (0, False):
        return {"motif": None, "jusqu_au": None}
    return None


async def _rouvrir_si_echue(user: dict) -> None:
    """La suspension a pris fin : on l'efface, pour que le reste du site (le
    bilan, l'administration), qui lit les colonnes, voie un compte ouvert.
    La date est dans la condition : une suspension posée au même instant par
    l'administration n'est pas levée."""
    if not user.get("suspendu_le") or suspension_de(user):
        return
    await execute_write(
        "UPDATE web_users SET is_active = 1, suspendu_le = NULL, suspendu_motif = NULL, suspendu_jusqu_au = NULL "
        "WHERE id = ? AND suspendu_le = ? AND suspendu_jusqu_au = ?",
        (user["id"], user["suspendu_le"], user["suspendu_jusqu_au"]))
    user.update(is_active=1, suspendu_le=None, suspendu_motif=None, suspendu_jusqu_au=None)


async def refuser_si_suspendu(user: dict) -> None:
    s = suspension_de(user)
    if not s:
        await _rouvrir_si_echue(user)
        return
    # Le motif est aussi dans la phrase : les écrans qui n'affichent que
    # `detail` doivent le montrer.
    phrase = "Ce compte est suspendu."
    if s["motif"]:
        phrase += f" Motif : {s['motif']}" + ("" if s["motif"][-1] in ".!?…" else ".")
    if s["jusqu_au"]:
        fin = _instant(s["jusqu_au"]).astimezone(PARIS)
        phrase += f" Il rouvrira le {jour_fr(fin)} {fin.year}."
    raise Refus(403, phrase, "suspendu", motif=s["motif"], jusqu_au=s["jusqu_au"])


# Une page qui s'ouvre fait dix appels d'un coup : noter la venue à chacun
# écrivait dix fois la même chose en base. Cinq minutes suffisent.
ACTIVITE_MINUTES = 5


async def _noter_activite(user: dict) -> None:
    maintenant = datetime.now(timezone.utc)
    limite = (maintenant - timedelta(minutes=ACTIVITE_MINUTES)).isoformat()
    if user.get("last_active") and str(user["last_active"]) > limite:
        return
    # La même condition en base : de dix appels simultanés, un seul écrit.
    await execute_write(
        "UPDATE web_users SET last_active = ? WHERE id = ? AND (last_active IS NULL OR last_active <= ?)",
        (maintenant.isoformat(), user["id"], limite))
    # `last_active` s'écrase à la visite suivante : le jour, lui, reste noté.
    # C'est lui qui dit, plus tard, qui est revenu.
    from ..services import evenements
    await evenements.noter(user["id"], "visite")


async def get_current_user(request: Request, credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Get current authenticated user from JWT"""
    if not credentials:
        raise HTTPException(status_code=401, detail="Connectez-vous pour continuer.")
    try:
        payload = jwt.decode(credentials.credentials, SECRET_KEY, algorithms=[ALGORITHM])
        user_id = payload.get("sub")
        if user_id is None:
            raise HTTPException(status_code=401, detail="Votre connexion a expiré. Reconnectez-vous.")
    except JWTError:
        raise HTTPException(status_code=401, detail="Votre connexion a expiré. Reconnectez-vous.")

    users = await execute_query("SELECT * FROM web_users WHERE id = ?", (int(user_id),))
    if not users:
        raise HTTPException(status_code=404, detail="Ce compte n'existe plus.")
    user = dict(users[0])

    # Tokens minted before the last password change are rejected.
    changed = user.get("password_changed_at")
    if changed and payload.get("pwc") != changed:
        raise HTTPException(status_code=401, detail="Session expirée, reconnectez-vous")

    # Un compte suspendu ne passe plus, même avec un jeton encore valide, et à
    # chaque requête : l'administration n'a aucune session à fermer.
    if not _ouvert_aux_suspendus(request):
        await refuser_si_suspendu(user)

    # Un onglet oublié ouvert renouvelle sa session tout seul : ce n'est pas une
    # visite, et le bilan des retours ne doit pas la compter.
    if request.scope.get("path") != "/api/auth/refresh":
        await _noter_activite(user)
    user["user_type"] = "email"
    return user


async def get_current_user_optional(request: Request, credentials: HTTPAuthorizationCredentials = Depends(security)):
    if not credentials:
        return None
    try:
        return await get_current_user(request, credentials)
    except HTTPException:
        return None


# === Routes ===

EMAIL_PRIS = ("Cette adresse e-mail a déjà un compte. Connectez-vous, ou utilisez « Mot de passe oublié » "
              "si vous ne vous en souvenez plus.")
PSEUDO_PRIS = "Ce pseudo est déjà pris : choisissez-en un autre."
IDENTIFIANTS = ("Adresse e-mail ou mot de passe incorrect. Vous l'avez oublié ? "
                "« Mot de passe oublié » vous envoie un lien.")


def prenom_net(brut: Optional[str]) -> Optional[str]:
    """Le prénom tel qu'on le garde, ou None s'il ne convient pas : 2 à 40
    caractères, sans chevron, retour à la ligne ni caractère invisible de
    commande. « Jo », « L'ami » et « Zoé » passent."""
    brut = (brut or "").strip()
    if not 2 <= len(brut) <= 40 or any(
            c in "<>" or unicodedata.category(c) in ("Cc", "Cs", "Zl", "Zp") for c in brut):
        return None
    return brut


# Ces lettres ne se décomposent pas en « lettre + accent ».
_LIGATURES = str.maketrans({"œ": "oe", "æ": "ae", "ß": "ss", "ø": "o", "ł": "l", "đ": "d"})


def pseudo_fabrique(prenom: str, chiffres: int = 4) -> str:
    """« Zoé » donne « zoe4821 » : le prénom sans accent ni signe, sinon
    « membre », et des chiffres tirés au hasard."""
    plat = unicodedata.normalize("NFKD", prenom.lower().translate(_LIGATURES))
    base = re.sub(r"[^a-z]", "", plat)[:20] or "membre"
    return base + "".join(secrets.choice("0123456789") for _ in range(chiffres))


async def _pris(email: str, pseudo: str) -> Optional[Refus]:
    """Ce qui est déjà pris, l'adresse d'abord, ou None."""
    # En une seule lecture : l'autre envoi d'un double appui peut s'écrire entre
    # deux, et l'on répondait « pseudo déjà pris » à qui venait de s'inscrire.
    pris = await execute_query("SELECT email FROM web_users WHERE email = ? OR username = ?", (email, pseudo))
    if any(p["email"] == email for p in pris):
        return Refus(400, EMAIL_PRIS, "email_pris")
    return Refus(400, PSEUDO_PRIS, "pseudo_pris") if pris else None


async def _creer_compte(data: RegisterRequest, prenom: str) -> None:
    """Écrit le compte, ou refuse. Entre « cette adresse est-elle libre ? » et
    l'écriture, une autre inscription peut passer (deux appuis sur le bouton) :
    c'est l'unicité en base qui tranche, et son erreur devient un refus."""
    email = data.email.lower()
    fabrique = data.username is None
    if not fabrique:
        refus = await _pris(email, data.username.lower())
        if refus:
            raise refus
    elif await execute_query("SELECT id FROM web_users WHERE email = ?", (email,)):
        raise Refus(400, EMAIL_PRIS, "email_pris")

    empreinte = hash_password(data.password)
    maintenant = datetime.now(timezone.utc).isoformat()
    accord = maintenant if data.majeur else None
    # Quatre chiffres d'abord ; six si le hasard tombe toujours sur un pseudo pris.
    essais = (4, 4, 4, 4, 4, 6, 6) if fabrique else (0,)
    for i, chiffres in enumerate(essais):
        pseudo = pseudo_fabrique(prenom, chiffres) if fabrique else data.username.lower()
        try:
            await execute_write(
                """INSERT INTO web_users (email, username, password_hash, first_name, created_at, email_verified,
                                          cgu_acceptees_le, cgu_version, majeur_declare_le)
                   VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)""",
                (email, pseudo, empreinte, prenom, maintenant,
                 accord, data.cgu_version if accord else None, accord))
            return
        except Exception:
            refus = await _pris(email, pseudo)
            if refus is None:
                raise  # une vraie panne, pas un doublon
            if refus.code == "pseudo_pris" and i + 1 < len(essais):
                continue
            raise refus from None


@router.post("/register", status_code=201)
@limiter.limit("5/minute")
async def register(request: Request, response: Response, data: RegisterRequest):
    """Register a new user and send verification email."""
    # Check if registrations are open
    reg_rows = await execute_query(
        "SELECT value FROM admin_settings WHERE key = 'registration_enabled'"
    )
    reg_enabled = reg_rows[0]["value"] if reg_rows else "true"
    if reg_enabled == "false":
        msg_rows = await execute_query(
            "SELECT value FROM admin_settings WHERE key = 'registration_closed_message'"
        )
        msg = (msg_rows[0]["value"] if msg_rows else None) or \
              "Les inscriptions sont temporairement fermées."
        raise Refus(403, msg, "ferme")

    # L'accord d'abord : sans lui, on ne regarde pas le reste.
    if {"majeur", "cgu_version"} & data.model_fields_set and not (
            data.majeur and (data.cgu_version or "").strip()):
        raise Refus(400, "Pour créer un compte, confirmez que vous avez 18 ans et que vous acceptez "
                         "les conditions d'utilisation.", "accord")

    # L'ancien formulaire n'envoie parfois que le pseudo : il tient lieu de prénom.
    prenom = prenom_net(data.first_name if (data.first_name or "").strip() else data.username)
    if not prenom:
        raise Refus(400, "Le prénom doit contenir entre 2 et 40 caractères, sans les signes < et >.",
                    "prenom_invalide")

    # La même règle que le changement et la réinitialisation du mot de passe :
    # l'inscription acceptait « 123456 ».
    erreur_mdp = regle_mot_de_passe(data.password)
    if erreur_mdp:
        raise Refus(400, erreur_mdp, "mdp_faible")

    await _creer_compte(data, prenom)

    users = await execute_query(
        "SELECT * FROM web_users WHERE email = ?", (data.email.lower(),)
    )
    user = users[0]

    # Welcome bonus: read from admin_settings (default 10 000)
    bonus_rows = await execute_query(
        "SELECT value FROM admin_settings WHERE key = 'welcome_bonus_amount'"
    )
    try:
        welcome_bonus = float(bonus_rows[0]["value"]) if bonus_rows else 10000.0
    except (ValueError, TypeError):
        welcome_bonus = 10000.0

    await execute_write(
        "INSERT INTO wallet (user_id, balance, currency, created_at) VALUES (?, ?, 'USD', ?)",
        (f"web_{user['id']}", welcome_bonus, datetime.now(timezone.utc).isoformat())
    )

    # Mark all existing changelogs as already read so new users don't see old ones
    existing_changelogs = await execute_query("SELECT id FROM admin_changelogs")
    _now_iso = datetime.now(timezone.utc).isoformat()
    for cl in (existing_changelogs or []):
        try:
            await execute_write(
                """INSERT INTO user_changelog_reads (user_id, changelog_id, read_at)
                   VALUES (?, ?, ?)
                   ON CONFLICT (user_id, changelog_id) DO NOTHING""",
                (user["id"], cl["id"], _now_iso)
            )
        except Exception:
            pass  # Ignore if table uses different conflict syntax

    # Notify admins of new registration
    await create_admin_notification(
        type="new_user",
        title="Nouvel utilisateur",
        message=f"{user['username']} vient de s'inscrire ({user['email']})",
        link="/admin?tab=users"
    )

    # La vérification de l'adresse, en douceur : l'espace est utilisable tout
    # de suite, un e-mail part avec le lien de confirmation, et un bandeau le
    # rappelle tant que l'adresse n'est pas confirmée. Sans service d'envoi
    # configuré (développement), le compte est vérifié d'office : personne
    # n'attend un e-mail qui ne partira jamais.
    verifie = False
    if EMAIL_ENABLED:
        jeton = await _create_verification_token(user["id"])
        asyncio.create_task(_envoyer_verification(user["email"], appel(user), jeton))
    else:
        await execute_write("UPDATE web_users SET email_verified = 1 WHERE id = ?", (user["id"],))
        verifie = True
    from ..services import evenements
    await evenements.noter(user["id"], "inscription")
    await _prevenir_les_admins(user)
    access_token = ouvrir_session(response, user, data.remember_me)
    return TokenResponse(
        access_token=access_token,
        user={
            "id": user["id"], "email": user["email"],
            "username": user["username"],
            "first_name": user.get("first_name"),
            "trading_level": user.get("trading_level"),
            "user_type": "email",
            "email_verified": verifie,
        }
    )


async def _prevenir_les_admins(user: dict) -> None:
    """Chaque inscription, annoncée à l'équipe : dans la cloche, sur ses
    appareils (catégorie « Administration », réglable), et dans le fil de
    l'administration. Ne fait jamais échouer l'inscription."""
    try:
        from ..services.notifications import notifier
        from ..database import create_admin_notification
        debut = datetime.now(timezone.utc).replace(hour=0, minute=0, second=0, microsecond=0).isoformat()
        jour = await execute_query("SELECT COUNT(*) AS n FROM web_users WHERE created_at >= ?", (debut,))
        n = int((jour or [{"n": 1}])[0]["n"] or 1)
        pseudo = user.get("username") or user.get("email")
        titre = f"Nouvelle inscription : {pseudo}"
        message = f"{user.get('email')} vient de créer son compte. {n} inscription{'s' if n > 1 else ''} aujourd'hui."
        lien = f"/admin?section=users&compte={user['id']}"
        admins = await execute_query("SELECT id FROM web_users WHERE is_admin = 1 AND id != ?", (user["id"],)) or []
        for a in admins:
            await notifier(a["id"], "admin_inscription", titre, message, lien, cle=f"inscription:{user['id']}")
        await create_admin_notification("new_user", titre, message, lien)
    except Exception as e:
        logging.getLogger(__name__).warning("équipe non prévenue de l'inscription %s : %s", user.get("id"), e)


async def _envoyer_verification(email: str, nom: str, jeton: str) -> None:
    """En tâche de fond : l'inscription n'attend pas le fournisseur d'e-mail."""
    try:
        await send_verification_email(email, nom, jeton)
    except Exception as e:  # le compte existe ; le bandeau permet de renvoyer le lien
        logging.getLogger(__name__).error("E-mail de vérification non envoyé : %s", e)


SESSION_COOKIE = "tdb_sess"


def _set_session_cookie(response: Response, token: str, max_age: int) -> None:
    """Mirror the access token into an httpOnly cookie.

    The app itself authenticates with the Authorization header and keeps the
    token in localStorage. That is invisible to anything running before the
    page's JavaScript — including the Next.js edge middleware, which is the
    only place a lock can be enforced *before* HTML reaches the browser.

    So the same token is also written as a cookie. httpOnly keeps it out of
    reach of scripts (so this is not a new XSS surface), SameSite=Lax keeps it
    off cross-site requests, and Secure is dropped only in local development
    where there is no HTTPS.
    """
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=max_age,
        httponly=True,
        secure=EN_PRODUCTION,
        samesite="lax",
        path="/",
    )


def ouvrir_session(response: Response, user: dict, remember_me: bool = False) -> str:
    """Le jeton d'une session et son cookie, de même durée. Toutes les portes
    d'entrée passent ici : posé par la seule connexion, le cookie manquait
    après une inscription et expirait pendant qu'on renouvelait le jeton."""
    duree = duree_session(remember_me)
    jeton = create_access_token(token_payload(user, remember_me), expires_delta=duree)
    _set_session_cookie(response, jeton, int(duree.total_seconds()))
    return jeton


# Une empreinte bcrypt quelconque, calculée une fois, pour les tentatives sur
# une adresse inconnue (voir login).
_EMPREINTE_FACTICE = bcrypt.hashpw(b"empreinte-factice", bcrypt.gensalt()).decode()


@router.post("/login", response_model=TokenResponse)
@limiter.limit("10/minute")
async def login(request: Request, response: Response, data: LoginRequest):
    """Login with email/password. Une adresse non confirmée n'empêche pas d'entrer."""
    users = await execute_query(
        "SELECT * FROM web_users WHERE email = ?", (data.email.lower(),)
    )
    if not users:
        # Le même calcul bcrypt qu'avec un vrai compte : sans lui, la réponse
        # arrivait plus vite et trahissait qu'aucun compte n'existe.
        verify_password(data.password, _EMPREINTE_FACTICE)
        raise Refus(401, IDENTIFIANTS, "identifiants")

    user = users[0]

    if not verify_password(data.password, user["password_hash"]):
        raise Refus(401, IDENTIFIANTS, "identifiants")
    await refuser_si_suspendu(user)

    await execute_write(
        "UPDATE web_users SET last_login = ? WHERE id = ?",
        (datetime.now(timezone.utc).isoformat(), user["id"])
    )

    access_token = ouvrir_session(response, user, data.remember_me)
    return TokenResponse(
        access_token=access_token,
        user={
            "id": user["id"], "email": user["email"],
            "username": user["username"],
            "first_name": user.get("first_name"),
            "trading_level": user.get("trading_level"),
            "user_type": "email",
        }
    )


@router.get("/verify-email")
@limiter.limit("10/minute")
async def verify_email(request: Request, response: Response, token: str):
    """Verify email address from token link."""
    rows = await execute_query(
        "SELECT * FROM email_verification_tokens WHERE token = ?", (token,)
    )
    if not rows:
        raise HTTPException(status_code=400, detail="Ce lien n'est plus valable : il a expiré, il a déjà servi, ou un lien plus récent a été envoyé. Demandez-en un nouveau.")

    record = rows[0]
    if datetime.now(timezone.utc) > datetime.fromisoformat(record["expires_at"]):
        await execute_write(
            "DELETE FROM email_verification_tokens WHERE token = ?", (token,)
        )
        raise HTTPException(status_code=400, detail="Ce lien a expiré (il dure 24 heures). Demandez-en un nouveau.")

    user_id = record["user_id"]
    await execute_write("UPDATE web_users SET email_verified = 1 WHERE id = ?", (user_id,))
    await execute_write("DELETE FROM email_verification_tokens WHERE user_id = ?", (user_id,))

    users = await execute_query("SELECT * FROM web_users WHERE id = ?", (user_id,))
    if not users:
        raise HTTPException(status_code=400, detail="Ce lien n'est plus valable : ce compte n'existe plus.")
    user = users[0]
    await refuser_si_suspendu(user)
    # Le lien s'ouvre d'ordinaire là où l'on vient de s'inscrire : qui avait
    # choisi de rester connecté ne retombe pas à une session d'une heure.
    access_token = ouvrir_session(response, user, reste_connecte(request.cookies.get(SESSION_COOKIE), user["id"]))

    return TokenResponse(
        access_token=access_token,
        user={
            "id": user["id"], "email": user["email"],
            "username": user["username"],
            "first_name": user.get("first_name"),
            "trading_level": user.get("trading_level"),
            "user_type": "email",
            "email_verified": True,
        }
    )


@router.post("/resend-verification")
@limiter.limit("3/minute")
async def resend_verification(request: Request, data: dict):
    """Resend verification email."""
    email = str(data.get("email") or "").lower().strip()[:254]
    if not email:
        raise HTTPException(status_code=400, detail="Indiquez votre adresse e-mail.")
    neutre = {"message": "Si cette adresse a un compte à confirmer, un nouveau lien vient de lui être envoyé. "
                         "Pensez à regarder dans les indésirables."}

    users = await execute_query("SELECT * FROM web_users WHERE email = ?", (email,))
    if not users or users[0].get("email_verified"):
        return neutre
    user = users[0]
    token = await _create_verification_token(user["id"])
    asyncio.create_task(_envoyer_verification(email, appel(user), token))
    return neutre


@router.get("/me")
async def get_me(current_user: dict = Depends(get_current_user)):
    return {
        "id": current_user["id"],
        "email": current_user.get("email"),
        "username": current_user.get("username"),
        "first_name": current_user.get("first_name"),
        "last_name": current_user.get("last_name"),
        "created_at": current_user.get("created_at"),
        "email_verified": bool(current_user.get("email_verified")),
        "user_type": "email",
        "trading_level": current_user.get("trading_level"),
    }


@router.post("/refresh")
async def refresh_token(
    response: Response,
    credentials: HTTPAuthorizationCredentials = Depends(security),
    current_user: dict = Depends(get_current_user),
):
    """Issue a fresh token, en conservant le flag remember_me du token précédent."""
    new_token = ouvrir_session(response, current_user, reste_connecte(credentials.credentials))
    return {"access_token": new_token, "token_type": "bearer"}


@router.post("/logout")
async def logout(response: Response):
    # Leaving the cookie behind would keep an admin past the maintenance gate
    # long after they signed out.
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"message": "Vous êtes déconnecté."}



# === Mot de passe oublié ======================================================
#
# Le modèle d'e-mail de réinitialisation existait (email_service), mais aucune
# route ne l'utilisait et aucune page n'y menait : un utilisateur qui oubliait
# son mot de passe n'avait AUCUN moyen de récupérer son compte. Seul
# l'administrateur avait une porte de secours (ADMIN_BOOTSTRAP_* dans main.py).
#
# Les règles de sécurité, et pourquoi chacune :
#   · même réponse que le compte existe ou non — sinon le formulaire sert à
#     vérifier quelles adresses sont inscrites ;
#   · l'e-mail part en tâche de fond, pour que le temps de réponse ne trahisse
#     pas davantage l'existence du compte ;
#   · on stocke l'EMPREINTE du jeton, pas le jeton ; une fuite de la table ne
#     donne aucun lien utilisable ;
#   · un lien vaut 1 heure et sert une fois ; en demander un nouveau annule
#     les précédents ; trois demandes par heure et par compte au maximum ;
#   · réinitialiser fixe `password_changed_at`, ce qui déconnecte toutes les
#     sessions ouvertes — si quelqu'un d'autre utilisait le compte, il en sort.

_log = logging.getLogger(__name__)

RESET_EXPIRE_MINUTES = 60
RESET_MAX_PAR_HEURE = 3

REPONSE_NEUTRE = {
    "success": True,
    "message": ("Si un compte existe pour cette adresse, un e-mail vient de lui être "
                "envoyé avec un lien valable une heure. Pensez à regarder dans les "
                "indésirables."),
}

LIEN_INVALIDE = ("Ce lien n'est plus valable : il a expiré, il a déjà servi, ou un "
                 "lien plus récent a été demandé. Demandez-en un nouveau.")


def regle_mot_de_passe(motdepasse: str) -> Optional[str]:
    """La règle d'un mot de passe, en un seul endroit — le changement de mot
    de passe dans les Réglages et la réinitialisation appliquent la même.
    Rend le message d'erreur, ou None si le mot de passe convient."""
    if len(motdepasse) < 8 or not re.search(r"[A-Za-z]", motdepasse) or not re.search(r"\d", motdepasse):
        return "Le mot de passe doit contenir au moins 8 caractères, une lettre et un chiffre."
    if len(motdepasse.encode("utf-8")) > 72:
        # La limite de bcrypt : au-delà, les caractères en trop sont ignorés
        # en silence, et deux mots de passe différents deviendraient égaux.
        # La limite est en OCTETS : un caractère accentué en compte deux.
        # Annoncer « 72 caractères » serait faux pour un mot de passe accentué.
        return "Le mot de passe est trop long : raccourcissez-le un peu."
    return None


def _empreinte(jeton: str) -> str:
    return hashlib.sha256(jeton.encode("utf-8")).hexdigest()


async def _jeton_valide(jeton: str) -> Optional[dict]:
    if not jeton or len(jeton) > 200:
        return None
    rows = await execute_query(
        "SELECT * FROM password_reset_tokens WHERE token_hash = ?", (_empreinte(jeton),)
    )
    if not rows:
        return None
    r = rows[0]
    if r.get("used_at"):
        return None
    try:
        expire = datetime.fromisoformat(str(r["expires_at"]))
    except (TypeError, ValueError):
        return None
    if expire.tzinfo is None:
        expire = expire.replace(tzinfo=timezone.utc)
    return r if expire > datetime.now(timezone.utc) else None


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=20, max_length=200)
    password: str = Field(min_length=1, max_length=128)


async def _envoyer_lien(email: str, nom: str, jeton: str) -> None:
    try:
        await send_password_reset_email(email, nom, jeton)
    except Exception as exc:  # jamais d'échec visible : la réponse est déjà partie
        _log.error("envoi du lien de réinitialisation impossible : %s", exc)


@router.post("/forgot-password")
@limiter.limit("5/minute")
async def forgot_password(request: Request, data: ForgotPasswordRequest):
    """Envoie un lien de réinitialisation. Répond pareil dans tous les cas."""
    email = data.email.strip().lower()
    users = await execute_query(
        "SELECT id, username, first_name, email, is_active, suspendu_le, suspendu_motif, suspendu_jusqu_au "
        "FROM web_users WHERE email = ?", (email,)
    )
    # Compte inexistant ou suspendu : même réponse, aucun e-mail.
    if not users or suspension_de(users[0]):
        return REPONSE_NEUTRE
    u = users[0]
    maintenant = datetime.now(timezone.utc)

    recents = await execute_query(
        "SELECT COUNT(*) AS n FROM password_reset_tokens WHERE user_id = ? AND created_at > ?",
        (u["id"], (maintenant - timedelta(hours=1)).isoformat()),
    )
    if recents and int(recents[0]["n"] or 0) >= RESET_MAX_PAR_HEURE:
        return REPONSE_NEUTRE

    # Un nouveau lien annule les précédents : seul le dernier e-mail reçu marche.
    await execute_write(
        "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
        (maintenant.isoformat(), u["id"]),
    )
    jeton = secrets.token_urlsafe(32)
    await execute_write(
        """INSERT INTO password_reset_tokens (user_id, token_hash, expires_at, created_at)
           VALUES (?, ?, ?, ?)""",
        (u["id"], _empreinte(jeton),
         (maintenant + timedelta(minutes=RESET_EXPIRE_MINUTES)).isoformat(),
         maintenant.isoformat()),
    )

    if EMAIL_ENABLED:
        asyncio.create_task(_envoyer_lien(u["email"], appel(u), jeton))
    else:
        # Rien ne peut partir : l'exploitant doit le savoir, l'utilisateur
        # reçoit la même réponse (la lui changer révélerait que le compte existe).
        _log.warning("SMTP non configuré : lien de réinitialisation NON envoyé (compte %s)", u["id"])
    return REPONSE_NEUTRE


@router.get("/reset-password/check")
@limiter.limit("20/minute")
async def check_reset_token(request: Request, token: str = Query(..., max_length=200)):
    """Le lien est-il encore bon ? Permet à la page de le dire AVANT la saisie."""
    return {"valid": (await _jeton_valide(token)) is not None}


@router.post("/reset-password")
@limiter.limit("10/minute")
async def reset_password(request: Request, data: ResetPasswordRequest):
    """Pose le nouveau mot de passe et consomme le lien."""
    r = await _jeton_valide(data.token)
    if not r:
        raise HTTPException(status_code=400, detail=LIEN_INVALIDE)
    erreur = regle_mot_de_passe(data.password)
    if erreur:
        raise Refus(400, erreur, "mdp_faible")

    maintenant = datetime.now(timezone.utc).isoformat()
    # Le lien est consommé AVANT d'écrire le mot de passe, et on vérifie qu'on
    # est bien celui qui l'a consommé : deux envois simultanés du même lien ne
    # doivent pas produire deux changements.
    await execute_write(
        "UPDATE password_reset_tokens SET used_at = ? WHERE id = ? AND used_at IS NULL",
        (maintenant, r["id"]),
    )
    verif = await execute_query("SELECT used_at FROM password_reset_tokens WHERE id = ?", (r["id"],))
    if not verif or str(verif[0].get("used_at")) != maintenant:
        raise HTTPException(status_code=400, detail=LIEN_INVALIDE)

    # `password_changed_at` déconnecte toutes les sessions ouvertes ;
    # `email_verified` : recevoir ce lien prouve que l'adresse est la bonne.
    await execute_write(
        "UPDATE web_users SET password_hash = ?, password_changed_at = ?, email_verified = 1 WHERE id = ?",
        (hash_password(data.password), maintenant, r["user_id"]),
    )
    await execute_write(
        "UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL",
        (maintenant, r["user_id"]),
    )
    # Déconnectés, ces appareils n'ont plus à recevoir les notifications du
    # compte. Le bon se réabonne tout seul à sa prochaine connexion.
    from ..services import push
    await push.oublier_les_appareils(r["user_id"])
    return {"success": True}
