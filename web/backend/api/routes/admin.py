"""
Admin API routes for TDB
Only whitelisted admin emails can access these routes
"""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field
from typing import Literal, Optional, List
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
import json
import logging
import math
import os
import re

from ..database import execute_query, execute_write, create_user_notification
from ..services import journal_admin, messages_equipe, usages
from ..temps import PARIS
from .auth import get_current_user, suspension_de
from ._fr import jour_fr, nombre_fr

router = APIRouter()

# Admin whitelist — chargé exclusivement depuis la variable d'environnement ADMIN_EMAILS
# (ex: ADMIN_EMAILS="email1@example.com,email2@example.com")
# Ne jamais mettre d'emails en dur ici.
ADMIN_WHITELIST: list[str] = []

env_admins = os.environ.get("ADMIN_EMAILS", "")
if env_admins:
    ADMIN_WHITELIST.extend([e.strip() for e in env_admins.split(",") if e.strip()])


async def figer_admins() -> None:
    """Une seule fois : inscrit en base les administrateurs que donnaient les
    anciennes règles, avant qu'elles disparaissent.

    LE STATUT D'ADMINISTRATEUR VENAIT DE TROIS SOURCES, DONT DEUX
    DANGEREUSES. « Le premier inscrit », relu à chaque requête, désignait le
    plus petit identifiant ENCORE PRÉSENT : le compte n° 1 supprimé (bouton
    RGPD, ménage d'un admin), le suivant devenait administrateur, même banni.
    Et une adresse de ADMIN_EMAILS sans compte pouvait être prise à
    l'inscription, puisque l'adresse n'y est pas vérifiée.

    Désormais seul `is_admin` compte (plus ADMIN_BOOTSTRAP_*, qui exige aussi
    le mot de passe dans l'environnement). Pour ne déposséder personne, les
    admins que donnaient les anciennes règles sont figés au premier démarrage,
    puis plus jamais recalculés.
    """
    try:
        await execute_write(
            "CREATE TABLE IF NOT EXISTS migrations_securite (cle TEXT PRIMARY KEY, faite_le TEXT NOT NULL)")
        fait = await execute_query("SELECT cle FROM migrations_securite WHERE cle = 'admins_figes'")
        if fait:
            return
        for email in {e.lower().strip() for e in ADMIN_WHITELIST if e.strip()}:
            await execute_write("UPDATE web_users SET is_admin = 1 WHERE LOWER(email) = ?", (email,))
        deja = await execute_query("SELECT id FROM web_users WHERE is_admin = 1 LIMIT 1")
        if not deja:
            premier = await execute_query("SELECT id FROM web_users ORDER BY id ASC LIMIT 1")
            if premier:
                await execute_write("UPDATE web_users SET is_admin = 1 WHERE id = ?", (premier[0]["id"],))
        await execute_write(
            "INSERT INTO migrations_securite (cle, faite_le) VALUES ('admins_figes', ?)",
            (datetime.now(timezone.utc).isoformat(),))
    except Exception as e:
        print(f"⚠️ figer_admins : {e}")


async def check_if_admin(user: dict) -> bool:
    """Administrateur = `is_admin` en base, sur un compte actif. Rien d'autre."""
    user_id = user.get("id")
    if not user_id:
        return False
    try:
        rows = await execute_query("SELECT is_admin, is_active FROM web_users WHERE id = ?", (user_id,))
    except Exception:
        return False
    if not rows:
        return False
    return bool(rows[0].get("is_admin")) and rows[0].get("is_active") not in (0, False)


async def get_admin_user(current_user: dict = Depends(get_current_user)):
    """Dependency to check if current user is an admin"""
    is_admin = await check_if_admin(current_user)

    if not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Réservé à l'équipe."
        )

    return current_user


# ============== MODELS ==============

class BroadcastMessage(BaseModel):
    title: str
    message: str
    type: str = "info"  # info, warning, success, error

class ChangelogCreate(BaseModel):
    title: str
    content: str
    version: Optional[str] = None

class UserAction(BaseModel):
    user_id: int
    action: str  # ban, unban, reset_wallet, delete
    reason: Optional[str] = None

class Suspension(BaseModel):
    motif: str = Field(..., max_length=2000)
    duree: Literal["7j", "30j", "sans_fin"]

class MessageAPersonne(BaseModel):
    # La longueur est vérifiée par le service, avec une phrase lisible.
    user_id: int = Field(..., ge=1, le=2**31 - 1)
    texte: str = Field(..., max_length=20_000)
    sujet: Optional[str] = Field(default=None, max_length=1000)
    id: Optional[int] = Field(default=None, ge=1, le=2**31 - 1)

class SystemSetting(BaseModel):
    key: str
    value: str

class WalletAdjustment(BaseModel):
    user_id: Optional[int] = None  # l'identifiant de l'adresse fait foi
    amount: float
    reason: str


# ============== CHECK ADMIN ==============

@router.get("/check")
async def check_admin_status(current_user: dict = Depends(get_current_user)):
    """Check if current user has admin privileges"""
    user_email = (current_user.get("email") or "").lower()
    is_admin = await check_if_admin(current_user)

    return {
        "is_admin": is_admin,
        "email": user_email if is_admin else None
    }


# ============== ÉTAT DE L'IA ==============

class EmailTestRequest(BaseModel):
    # Vide : l'adresse de l'administrateur connecté — celle qu'on sait lire.
    to: Optional[str] = None


def _etat_email() -> dict:
    """La configuration des e-mails, SANS aucune valeur secrète : seulement
    quelles variables sont posées, et la voie qui en résulte."""
    from .. import email_service as e
    return {
        "fournisseur": e.fournisseur(),
        "expediteur": e.EMAIL_FROM or None,
        "frontend_url": e.FRONTEND_URL,
        "frontend_url_locale": "localhost" in (e.FRONTEND_URL or ""),
        "variables": {
            "BREVO_API_KEY": bool(e.BREVO_API_KEY),
            "RESEND_API_KEY": bool(e.RESEND_API_KEY),
            "SMTP_HOST": bool(e.SMTP_HOST),
            "SMTP_USER": bool(e.SMTP_USER),
            "SMTP_PASSWORD": bool(e.SMTP_PASSWORD),
            "EMAIL_FROM": bool(os.getenv("EMAIL_FROM") or os.getenv("SMTP_FROM")),
            "FRONTEND_URL": bool(os.getenv("FRONTEND_URL")),
        },
    }


@router.get("/email/status")
async def email_status(admin: dict = Depends(get_admin_user)):
    """Quelle voie d'envoi est configurée, et ce qui manque."""
    return _etat_email()


@router.post("/email/test")
async def email_test(data: EmailTestRequest, admin: dict = Depends(get_admin_user)):
    """Envoie un e-mail de test ET ATTEND le résultat.

    Les envois du site partent en tâche de fond : un échec n'y laisse qu'une
    ligne dans les journaux de Railway, que personne ne lit. Ici l'envoi est
    fait en direct, et l'erreur exacte — avec le conseil qui va avec — est
    rendue à l'écran. C'est ce qui manquait pour comprendre pourquoi un
    « mot de passe oublié » n'arrivait jamais.
    """
    from .. import email_service as e
    to = (data.to or admin.get("email") or "").strip()
    if "@" not in to:
        raise HTTPException(status_code=400, detail="Adresse de destination invalide.")
    html = e._gabarit(
        "Un, deux, un, deux. Je vous entends.", "L'envoi d'e-mails fonctionne",
        e._p("Si vous lisez ceci, CaptenTDB sait envoyer ses e-mails. Les liens de confirmation "
             "d'adresse et de mot de passe oublié arriveront de la même façon, sous cette forme.")
        + e._bouton(e.adresse_site(), "Ouvrir le site"),
        apercu="Test de l'envoi d'e-mails de CaptenTDB.",
    )
    try:
        voie = await e.envoyer(to, "E-mail de test · CaptenTDB", html)
    except e.EchecEnvoi as exc:
        return {"ok": False, "to": to, "erreur": exc.message, "conseil": exc.conseil, **_etat_email()}
    except Exception as exc:  # une erreur imprévue doit s'afficher, pas faire un 500 muet
        return {"ok": False, "to": to, "erreur": f"{type(exc).__name__} : {exc}", "conseil": "", **_etat_email()}
    await log_admin_action(admin["id"], "email_test", f"E-mail de test envoyé à {to} via {voie}")
    return {"ok": True, "to": to, "voie": voie, **_etat_email()}


def _panne_ia(resultats: list[dict]) -> Optional[str]:
    """Pourquoi l'IA se tait, en un mot que l'écran traduit : la clé manque, elle
    est refusée, la limite est atteinte, ou le service est muet. None : elle répond."""
    if any(r["ok"] for r in resultats):
        return None
    essayes = [r for r in resultats if r["key"]]
    if not essayes:
        return "sans_cle"
    codes = {m[1] for r in essayes if (m := re.search(r"a répondu (\d{3})", r["detail"] or ""))}
    return "cle_refusee" if codes & {"401", "403"} else "limite" if "429" in codes else "muette"


@router.get("/ai-health")
async def ai_health(admin: dict = Depends(get_admin_user)):
    """Quel fournisseur répond, avec quel modèle, en combien de temps.

    Quand l'assistant est tombé — Groq avait retiré le modèle écrit en dur —
    il n'existait aucun moyen de le constater depuis le site : il fallait
    poser une question et lire l'erreur. Ce point interroge réellement chaque
    fournisseur configuré, il ne se contente pas de vérifier qu'une clé est
    posée. Une clé présente et un service muet, c'est exactement le cas qu'on
    veut distinguer.
    """
    from ._llm import PROVIDERS, probe

    results = [await probe(name) for name in PROVIDERS]
    usable = [r for r in results if r["ok"]]
    return {
        "ok": bool(usable),
        "serving": usable[0]["provider"] if usable else None,
        "raison": _panne_ia(results),
        "providers": results,
    }


@router.get("/data-health")
async def data_health(admin: dict = Depends(get_admin_user)):
    """D'où viennent les bougies depuis le démarrage : Yahoo, le secours, ou rien.

    Tout le moteur repose sur Yahoo, qui n'a pas d'accord de service. Quand
    il fléchit, l'analyse bascule sur Twelve Data ou sur la dernière série
    gardée en mémoire (voir _qualite.py) — et cet écran le montre.
    """
    from config import TWELVEDATA_API_KEY
    from ._qualite import etat_des_sources

    return {**etat_des_sources(), "secours_configure": bool(TWELVEDATA_API_KEY)}


def _wuid(user_id) -> str:
    """L'identifiant sous lequel le wallet et les positions d'un compte du site sont rangés."""
    return f"web_{int(user_id)}"


# ============== RÉTENTION ==============

@router.get("/erreurs")
async def get_erreurs(admin: dict = Depends(get_admin_user)):
    """Les dernières erreurs serveur non gérées (services/surveillance.py)."""
    from ..services import surveillance
    return [{k: v for k, v in e.items() if k != "t"} for e in surveillance.dernieres()]


@router.get("/pannes")
async def get_pannes(admin: dict = Depends(get_admin_user)):
    """Les pages qui ont cassé dans le navigateur d'un visiteur : où, quoi, combien de fois. Jamais chez qui."""
    from ..services import surveillance
    return surveillance.pages()


@router.get("/retention")
async def get_retention(admin: dict = Depends(get_admin_user)):
    """Qui revient : activation, retours à J1, J7, J30, semaines actives
    (services/retention.py pour les définitions)."""
    from ..services import evenements, retention
    debut = await evenements.debut_mesure()
    il_y_a_120j = datetime.now(PARIS).date() - timedelta(days=120)
    depuis = (datetime.now(timezone.utc) - timedelta(days=120)).isoformat()
    # L'équipe vient tous les jours : comptée, elle embellirait tout.
    inscrits = await execute_query(
        "SELECT id, created_at, last_login, last_active, email_verified FROM web_users "
        "WHERE created_at >= ? AND COALESCE(is_admin, 0) = 0", (depuis,)) or []
    equipe = {int(r["id"]) for r in (await execute_query("SELECT id FROM web_users WHERE is_admin = 1") or [])}
    gestes = [g for g in await evenements.lignes(depuis) if int(g["user_id"]) not in equipe]
    try:
        from ..services import push
        await push.init()
        abonnes = {int(r["user_id"]) for r in (await execute_query("SELECT DISTINCT user_id FROM push_abonnements") or [])}
    except Exception:
        abonnes = set()
    venues = await usages.jours_de_venue(il_y_a_120j, inscrits)
    faits = await usages.premiers_pas(il_y_a_120j)
    return {
        "reponse": retention.reponse(inscrits, venues, debut),
        **retention.calculer(inscrits, gestes, abonnes, debut),
        "inscriptions": retention.par_semaine_d_inscription(inscrits, venues, debut),
        "chemin": retention.chemin(inscrits, venues, faits["lecon"], faits["achat"], debut),
        "petit_nombre": retention.PETIT_NOMBRE,
    }


@router.get("/aujourdhui")
async def get_aujourdhui(admin: dict = Depends(get_admin_user)):
    """Le premier écran : qui est venu, les nouveaux comptes, ce qui attend une
    réponse, et l'état du site. Chaque nombre avec celui d'avant."""
    from ..services import surveillance
    from .community import init_communaute
    await messages_equipe.init()
    await init_communaute()
    maintenant = datetime.now(timezone.utc)
    il_y_a_7j, il_y_a_14j = ((maintenant - timedelta(days=n)).isoformat() for n in (7, 14))

    async def combien(requete: str, params: tuple = ()) -> int:
        r = await execute_query(requete, params)
        return int(r[0]["n"] or 0) if r else 0

    async def recus(table: str, colonne: str, condition: str = "1 = 1") -> dict:
        base = f"SELECT COUNT(*) AS n FROM {table} WHERE {condition} AND {colonne} > ?"
        return {"recus_7j": await combien(base, (il_y_a_7j,)),
                "recus_7j_avant": await combien(f"{base} AND {colonne} <= ?", (il_y_a_14j, il_y_a_7j))}

    reglages = {r["key"]: r["value"] for r in (await execute_query(
        "SELECT key, value FROM admin_settings WHERE key IN ('maintenance_mode', 'registration_enabled')") or [])}
    erreurs, pannes = surveillance.dernieres(), surveillance.pages()
    hier = (maintenant - timedelta(days=1)).isoformat()
    return {
        **await usages.frequentation(),
        "messages": {"sans_reponse": await messages_equipe.sans_reponse(),
                     **await recus("admin_ticket_messages", "created_at", "is_admin = 0")},
        "signalements": {"a_traiter": await combien(
                             "SELECT COUNT(DISTINCT message_id) AS n FROM community_signalements WHERE traite = 0"),
                         **await recus("community_signalements", "cree_le")},
        # Une demande acceptée attend encore l'équipe : l'actif n'est pas sur le site. Une précision demandée, non :
        # la réponse de la personne arrive dans les messages, où elle compte déjà.
        "actifs_demandes": await combien("SELECT COUNT(*) AS n FROM asset_requests WHERE status IN ('pending', 'accepted')"),
        "site": {
            "maintenance": reglages.get("maintenance_mode") == "true",
            "inscriptions_ouvertes": reglages.get("registration_enabled") != "false",
            "erreurs_24h": sum(1 for e in erreurs if e["a"] >= hier[:19]),
            "derniere_erreur": erreurs[0]["a"] if erreurs else None,
            "pannes_24h": sum(1 for p in pannes if p["a"] >= hier[:19]),
            "derniere_panne": pannes[0]["a"] if pannes else None,
        },
    }


@router.get("/usages")
async def get_usages(admin: dict = Depends(get_admin_user)):
    """Ce que font les gens, en gros : par usage, combien de personnes et
    combien de fois, sur 7 et 30 jours. Jamais le contenu."""
    return {"usages": await usages.usages()}


# ============== DASHBOARD ==============

@router.get("/dashboard")
async def get_admin_dashboard(admin: dict = Depends(get_admin_user)):
    """Get admin dashboard with all stats"""

    # Compute cutoff datetimes in Python (works for both SQLite and PostgreSQL)
    now = datetime.now(timezone.utc)
    cutoff_1d = (now - timedelta(days=1)).isoformat()
    cutoff_7d = (now - timedelta(days=7)).isoformat()

    # User stats
    total_users = await execute_query("SELECT COUNT(*) as count FROM web_users")
    active_24h = await execute_query(
        "SELECT COUNT(*) as count FROM web_users WHERE COALESCE(last_active, last_login) > ?",
        (cutoff_1d,)
    )
    active_7d = await execute_query(
        "SELECT COUNT(*) as count FROM web_users WHERE COALESCE(last_active, last_login) > ?",
        (cutoff_7d,)
    )
    new_users_7d = await execute_query(
        "SELECT COUNT(*) as count FROM web_users WHERE created_at > ?",
        (cutoff_7d,)
    )

    # Trading stats
    total_positions = await execute_query("SELECT COUNT(*) as count FROM positions WHERE status = 'open'")
    trades_24h = await execute_query(
        "SELECT COUNT(*) as count FROM positions WHERE created_at > ?",
        (cutoff_1d,)
    )
    total_volume = await execute_query(
        "SELECT COALESCE(SUM(amount), 0) as total FROM positions WHERE created_at > ?",
        (cutoff_7d,)
    )

    # Wallet stats
    total_balance = await execute_query("SELECT COALESCE(SUM(balance), 0) as total FROM wallet")

    # AI Chat stats
    ai_messages = await execute_query("SELECT COUNT(*) as count FROM web_ai_chat")
    ai_messages_24h = await execute_query(
        "SELECT COUNT(*) as count FROM web_ai_chat WHERE created_at > ?",
        (cutoff_1d,)
    )

    # Favorites stats
    total_favorites = await execute_query("SELECT COUNT(*) as count FROM web_favorites")

    # Support tickets stats
    open_tickets = await execute_query(
        "SELECT COUNT(*) as count FROM admin_tickets WHERE status = 'open'"
    )
    awaiting_response = await execute_query("""
        SELECT COUNT(*) as count FROM admin_tickets t
        WHERE t.status = 'open'
        AND (SELECT is_admin FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY id DESC LIMIT 1) = 0
    """)

    # Recent activity
    recent_users = await execute_query("""
        SELECT id, email, username, created_at, last_login, is_active
        FROM web_users
        ORDER BY created_at DESC
        LIMIT 10
    """)

    return {
        "stats": {
            "users": {
                "total": total_users[0]["count"] if total_users else 0,
                "active_24h": active_24h[0]["count"] if active_24h else 0,
                "active_7d": active_7d[0]["count"] if active_7d else 0,
                "new_7d": new_users_7d[0]["count"] if new_users_7d else 0,
            },
            "trading": {
                "open_positions": total_positions[0]["count"] if total_positions else 0,
                "trades_24h": trades_24h[0]["count"] if trades_24h else 0,
                "volume_7d": total_volume[0]["total"] if total_volume else 0,
            },
            "wallets": {
                "total_balance": total_balance[0]["total"] if total_balance else 0,
            },
            "ai": {
                "total_messages": ai_messages[0]["count"] if ai_messages else 0,
                "messages_24h": ai_messages_24h[0]["count"] if ai_messages_24h else 0,
            },
            "favorites": {
                "total": total_favorites[0]["count"] if total_favorites else 0,
            },
            "tickets": {
                "open": open_tickets[0]["count"] if open_tickets else 0,
                "awaiting_response": awaiting_response[0]["count"] if awaiting_response else 0,
            }
        },
        "recent_users": recent_users or [],
        "admin_email": admin.get("email"),
    }


# ============== USER MANAGEMENT ==============

# Ce qu'aucune réponse de l'administration ne doit contenir : la liste des
# comptes renvoyait `SELECT u.*`, donc chaque empreinte de mot de passe.
_COLONNES_SECRETES = ("password_hash", "verification_token", "reset_token", "remember_token",
                      "password_changed_at", "stripe_customer_id", "stripe_subscription_id")


def _sans_secrets(ligne: dict) -> dict:
    return {k: v for k, v in dict(ligne).items() if k not in _COLONNES_SECRETES}


def _compte(ligne: dict) -> dict:
    """Un compte prêt pour l'écran : sa dernière venue, et sa suspension si
    elle court encore (auth.suspension_de, la règle qui ferme la porte)."""
    suspension = suspension_de(ligne)
    return {
        **_sans_secrets(ligne),
        "vu_le": max((v for v in (ligne.get("last_active"), ligne.get("last_login")) if v), default=None),
        # Le même test que la page Premium : un abonnement que la carte paie encore.
        "abonne": bool(ligne.get("stripe_subscription_id"))
                  and ligne.get("premium_statut") in ("active", "annulation_programmee", "impaye"),
        "suspendu": suspension is not None,
        "suspension": {**suspension, "depuis": ligne.get("suspendu_le")} if suspension else None,
    }


@router.get("/users")
async def get_all_users(
    page: int = 1,
    limit: int = 50,
    search: str = Query(default="", max_length=120),
    tri: Literal["inscription", "venue"] = "inscription",
    suspendus: bool = False,
    admin: dict = Depends(get_admin_user)
):
    """Les comptes, page par page : recherche par prénom, pseudo ou e-mail, et
    tri par date d'inscription ou par dernière venue."""
    limit = max(1, min(limit, 200))
    page = max(1, min(page, 100_000))

    conditions, params = [], []
    mot = search.replace("\x00", "").strip()
    if mot:
        # PostgreSQL distingue les majuscules dans LIKE, SQLite non : on
        # compare en minuscules des deux côtés, sans prendre « % » et « _ »
        # pour des jokers.
        motif = "%" + mot.lower().replace("!", "!!").replace("%", "!%").replace("_", "!_") + "%"
        conditions.append("(LOWER(u.email) LIKE ? ESCAPE '!' OR LOWER(u.username) LIKE ? ESCAPE '!' "
                          "OR LOWER(COALESCE(u.first_name, '')) LIKE ? ESCAPE '!')")
        params += [motif] * 3
    if suspendus:
        # Une suspension arrivée à son terme n'en est plus une, même si la
        # personne n'est pas encore revenue la lever (auth.suspension_de).
        conditions.append("(u.is_active = 0 OR u.suspendu_le IS NOT NULL) "
                          "AND (u.suspendu_jusqu_au IS NULL OR u.suspendu_jusqu_au > ?)")
        params.append(datetime.now(timezone.utc).isoformat())
    ou = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    # La plus récente des deux traces, comme `vu_le` : la liste se lit dans l'ordre de ce qu'elle affiche.
    vu = ("CASE WHEN COALESCE(u.last_login, '') > COALESCE(u.last_active, '') THEN u.last_login "
          "ELSE COALESCE(u.last_active, u.created_at) END")
    ordre = f"{vu} DESC, u.id DESC" if tri == "venue" else "u.created_at DESC, u.id DESC"

    users = await execute_query(f"""
        SELECT u.*, w.balance,
               (SELECT COUNT(*) FROM positions WHERE user_id = 'web_' || u.id AND status = 'open') as open_positions,
               (SELECT COUNT(*) FROM web_favorites WHERE user_id = u.id) as favorites_count
        FROM web_users u
        LEFT JOIN wallet w ON w.user_id = 'web_' || u.id
        {ou}
        ORDER BY {ordre}
        LIMIT ? OFFSET ?
    """, (*params, limit, (page - 1) * limit))
    r = await execute_query(f"SELECT COUNT(*) as count FROM web_users u {ou}", tuple(params))
    total = r[0]["count"] if r else 0

    return {
        "users": [_compte(u) for u in (users or [])],
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit
    }


async def _compte_ou_404(user_id: int) -> dict:
    rows = await execute_query("SELECT * FROM web_users WHERE id = ?", (user_id,)) if 0 < user_id < 2**31 else []
    if not rows:
        raise HTTPException(status_code=404, detail="Ce compte n'existe pas.")
    return rows[0]


@router.get("/users/{user_id}")
async def get_user_details(user_id: int, admin: dict = Depends(get_admin_user)):
    """La fiche d'un compte : qui il est, et des totaux.

    Ni ses ordres un par un, ni ses conversations avec l'IA : les deux étaient
    renvoyés ici. Pour aider quelqu'un, savoir combien suffit ; ce qu'il a
    demandé et ce qu'il a acheté ne regardent que lui.
    """
    user = await _compte_ou_404(user_id)

    # LE WALLET ET LES POSITIONS SONT RANGÉS SOUS « web_{id} » (wallet.get_user_id).
    # Cherchés sous l'identifiant brut, ils ne remontaient jamais : la fiche
    # montrait un solde vide et aucune position pour tous les comptes du site.
    wuid = _wuid(user_id)
    wallet = await execute_query("SELECT balance, currency, created_at FROM wallet WHERE user_id = ?", (wuid,))
    ordres = await execute_query("""
        SELECT COUNT(*) AS total,
               SUM(CASE WHEN status = 'open' THEN 1 ELSE 0 END) AS ouvertes,
               SUM(CASE WHEN status = 'closed' THEN 1 ELSE 0 END) AS fermees,
               SUM(CASE WHEN status = 'closed' AND realized_pnl > 0 THEN 1 ELSE 0 END) AS gagnantes,
               SUM(CASE WHEN status = 'closed' THEN realized_pnl ELSE 0 END) AS resultat
        FROM positions WHERE user_id = ?
    """, (wuid,))
    o = ordres[0] if ordres else {}

    async def combien(requete: str, *params) -> int:
        try:
            r = await execute_query(requete, params)
            return int(r[0]["n"] or 0) if r else 0
        except Exception:
            return 0  # la table n'existe pas encore

    reglages = await execute_query(
        "SELECT trading_style FROM web_user_settings WHERE user_id = ?", (user_id,))
    profil = await execute_query("SELECT goal, markets FROM user_profile WHERE user_id = ?", (user_id,))
    try:
        marches = json.loads(profil[0]["markets"] or "[]") if profil else []
    except (TypeError, ValueError):
        marches = []
    return {
        "user": _compte(user),
        "wallet": wallet[0] if wallet else None,
        "totaux": {
            "achats": int(o.get("total") or 0),
            "positions_ouvertes": int(o.get("ouvertes") or 0),
            "positions_fermees": int(o.get("fermees") or 0),
            "gagnantes": int(o.get("gagnantes") or 0),
            "resultat": round(float(o.get("resultat") or 0), 2),
            "favoris": await combien("SELECT COUNT(*) AS n FROM web_favorites WHERE user_id = ?", user_id),
            "questions": await combien(
                "SELECT COUNT(*) AS n FROM web_ai_chat WHERE user_id = ? AND role = 'user'", user_id),
        },
        # Ce que la personne a choisi à l'arrivée. Vide : elle n'a pas répondu.
        "profil": {
            "niveau": user.get("trading_level"),
            "rythme": reglages[0]["trading_style"] if reglages else None,
            "but": profil[0]["goal"] if profil else None,
            "marches": marches if isinstance(marches, list) else [],
        },
    }


# ============== SUSPENDRE, ROUVRIR ==============

_DUREES = {"7j": 7, "30j": 30, "sans_fin": None}
MOTIF_MAX = 300


async def _suspendre(cible: dict, motif: str, duree: str, admin: dict) -> dict:
    """Ferme un compte. L'effet est immédiat, sur tous ses appareils :
    auth.get_current_user relit ces colonnes à chaque requête."""
    motif = " ".join((motif or "").replace("\x00", "").split())
    if len(motif) < 3:
        raise HTTPException(status_code=400, detail="Écrivez le motif : la personne le lira.")
    if len(motif) > MOTIF_MAX:
        raise HTTPException(status_code=400, detail=f"Le motif est trop long : {MOTIF_MAX} caractères au plus.")
    if cible["id"] == admin["id"]:
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas suspendre votre propre compte.")
    if cible.get("is_admin"):
        raise HTTPException(status_code=400, detail="Ce compte est administrateur : il ne peut pas être suspendu.")
    maintenant = datetime.now(timezone.utc)
    jours = _DUREES[duree]
    fin = maintenant + timedelta(days=jours) if jours else None
    # La condition est répétée en base : nommé administrateur à l'instant, il
    # n'est pas suspendu pour autant.
    await execute_write(
        "UPDATE web_users SET is_active = 0, suspendu_le = ?, suspendu_motif = ?, suspendu_jusqu_au = ? "
        "WHERE id = ? AND COALESCE(is_admin, 0) = 0",
        (maintenant.isoformat(), motif, fin.isoformat() if fin else None, cible["id"]))
    apres = await _compte_ou_404(cible["id"])
    if apres.get("suspendu_le") is None:
        raise HTTPException(status_code=409, detail="Ce compte vient de changer. Rouvrez sa fiche.")
    jusque = f"jusqu'au {jour_fr(fin.astimezone(PARIS))}" if fin else "sans date de fin"
    await log_admin_action(admin["id"], "ban_user", f"Compte {cible['id']} suspendu {jusque}. Motif : {motif}")
    return _compte(apres)


async def _rouvrir(cible: dict, admin: dict) -> dict:
    await execute_write(
        "UPDATE web_users SET is_active = 1, suspendu_le = NULL, suspendu_motif = NULL, suspendu_jusqu_au = NULL "
        "WHERE id = ?", (cible["id"],))
    await log_admin_action(admin["id"], "unban_user", f"Compte {cible['id']} rouvert")
    return _compte(await _compte_ou_404(cible["id"]))


@router.post("/users/{user_id}/suspendre")
async def suspendre_compte(user_id: int, data: Suspension, admin: dict = Depends(get_admin_user)):
    """Suspendre : un motif, montré à la personne, et une durée."""
    return {"ok": True, "user": await _suspendre(await _compte_ou_404(user_id), data.motif, data.duree, admin)}


@router.post("/users/{user_id}/rouvrir")
async def rouvrir_compte(user_id: int, admin: dict = Depends(get_admin_user)):
    return {"ok": True, "user": await _rouvrir(await _compte_ou_404(user_id), admin)}


@router.post("/users/action")
async def perform_user_action(action: UserAction, admin: dict = Depends(get_admin_user)):
    """Les autres gestes sur un compte (reset_wallet, delete), et les anciens
    noms de la suspension (ban, unban)."""
    cible = await _compte_ou_404(action.user_id)

    if action.action == "ban":
        await _suspendre(cible, action.reason or "", "sans_fin", admin)
        return {"success": True, "message": "Le compte est suspendu."}

    elif action.action == "unban":
        await _rouvrir(cible, admin)
        return {"success": True, "message": "Le compte est rouvert."}

    elif action.action == "reset_wallet":
        await execute_write(
            "UPDATE wallet SET balance = 10000 WHERE user_id = ?",
            (_wuid(action.user_id),)
        )
        # Close all open positions
        await execute_write(
            "UPDATE positions SET status = 'closed', realized_pnl = 0, closed_at = ? WHERE user_id = ? AND status = 'open'",
            (datetime.now(timezone.utc).isoformat(), _wuid(action.user_id))
        )
        await log_admin_action(admin["id"], "reset_wallet",
                               f"Argent fictif du compte {action.user_id} remis à 10 000 €")
        return {"success": True, "message": "L'argent fictif est revenu à 10 000 €."}

    elif action.action == "delete":
        # La suppression complète, la même que celle de l'utilisateur
        # (users.effacer_compte) : toutes les tables, positions et wallet
        # compris (rangés sous « web_<id> », que l'ancien code ne visait pas),
        # et l'abonnement Stripe annulé d'abord.
        if action.user_id == admin["id"]:
            raise HTTPException(status_code=400,
                                detail="Pour supprimer votre propre compte, passez par vos réglages.")
        # Sinon, supprimer ferait ce que suspendre refuse.
        if cible.get("is_admin"):
            raise HTTPException(status_code=400, detail="Ce compte est administrateur. Retirez-lui d'abord ce rôle.")
        from .users import effacer_compte
        await effacer_compte(action.user_id)
        # Sans l'adresse e-mail : le journal garderait sinon ce qu'on vient
        # d'effacer.
        await log_admin_action(admin["id"], "delete_user", f"Compte {action.user_id} supprimé")
        return {"success": True, "message": "Le compte et ses données ont été supprimés."}

    else:
        raise HTTPException(status_code=400, detail="Geste inconnu.")


@router.get("/users/{user_id}/activite")
async def get_user_activity(user_id: int, admin: dict = Depends(get_admin_user)):
    """Ce que fait ce compte, en gros : les jours où il est venu, à quoi lui
    sert le site, sa progression. Ni actif, ni montant, ni texte."""
    u = await _compte_ou_404(user_id)
    aujourdhui = datetime.now(PARIS).date()
    jours = (await usages.jours_de_venue(date(2000, 1, 2), [u], user_id)).get(user_id, set())

    async def un(q, params):
        try:
            r = await execute_query(q, params)
            return r[0] if r else {}
        except Exception:
            return {}

    progres = await un("SELECT xp, level, streak_days FROM user_progress WHERE user_id = ?", (user_id,))
    missions = await un("SELECT COUNT(*) AS n FROM user_missions WHERE user_id = ? AND status = 'completed'", (user_id,))
    lecons = await un("SELECT COUNT(*) AS n FROM user_lessons WHERE user_id = ?", (user_id,))
    alertes = await un("SELECT COUNT(*) AS n FROM price_alerts WHERE user_id = ? AND status = 'active'", (str(user_id),))
    appareils = await un("SELECT COUNT(*) AS n FROM push_abonnements WHERE user_id = ?", (user_id,))

    return {
        "derniere_activite": _compte(u)["vu_le"],
        "jours_venus": len(jours),
        "jours_venus_30j": sum(1 for j in jours if (aujourdhui - j).days < 30),
        "usages": await usages.usages_de(user_id),
        "niveau": int(progres.get("level") or 1), "xp": int(progres.get("xp") or 0),
        "serie": int(progres.get("streak_days") or 0),
        "missions": int(missions.get("n") or 0), "lecons": int(lecons.get("n") or 0),
        "alertes_actives": int(alertes.get("n") or 0), "appareils": int(appareils.get("n") or 0),
    }


# ============== LES MESSAGES ==============
#
# La boîte de l'équipe : une ligne par personne, celles qui attendent une
# réponse d'abord. Les règles sont dans services/messages_equipe.py ; les
# routes « /tickets » plus bas restent pour l'existant.

async def _ou_refus(attente):
    try:
        return await attente
    except messages_equipe.Refus as e:
        raise HTTPException(status_code=e.code, detail=e.phrase)


def _vu_de_l_equipe(fil: dict) -> dict:
    """Le service écrit « moi » du point de vue de la personne : ici, c'est elle."""
    return {**fil, "messages": [{**m, "de": "personne" if m["de"] == "moi" else "equipe"} for m in fil["messages"]]}


@router.get("/messages")
async def boite_de_messages(
    filtre: Literal["toutes", "sans_reponse"] = "toutes",
    q: str = Query(default="", max_length=120),
    admin: dict = Depends(get_admin_user)
):
    lignes = await messages_equipe.boite(q.replace("\x00", ""), filtre)
    return {
        "conversations": [{**{k: v for k, v in c.items() if k != "_u"}, "suspendu": suspension_de(c["_u"]) is not None}
                          for c in lignes[:200]],
        "total": len(lignes),
        "sans_reponse": await messages_equipe.sans_reponse(),
    }


@router.post("/messages")
async def ecrire_a_une_personne(m: MessageAPersonne, admin: dict = Depends(get_admin_user)):
    """Écrire à quelqu'un, ou lui répondre : dans la conversation `id`, sinon
    dans celle qui est ouverte, sinon dans une nouvelle."""
    fil = await _ou_refus(messages_equipe.ecrire_a(admin["id"], m.user_id, m.texte, m.sujet, m.id))
    # Que le geste, jamais le texte : le journal n'est pas une boîte aux lettres.
    await log_admin_action(admin["id"], "message", f"Message envoyé au compte {m.user_id}")
    return {"ok": True, "id": fil["id"], "conversation": _vu_de_l_equipe(fil)}


@router.get("/messages/{user_id}")
async def fil_d_une_personne(user_id: int, admin: dict = Depends(get_admin_user)):
    """Tout ce qu'une personne et l'équipe se sont écrit. Vide si rien encore :
    c'est de là qu'on lui écrit pour la première fois."""
    u = _compte(await _compte_ou_404(user_id))
    fils = await messages_equipe.conversations(user_id)
    return {
        "personne": {"id": user_id, "prenom": u.get("first_name") or u.get("username"), "pseudo": u.get("username"),
                     "email": u.get("email"), "vu_le": u["vu_le"], "suspendu": u["suspendu"]},
        "conversations": [_vu_de_l_equipe(f) for f in fils],
    }


@router.post("/messages/{user_id}/regler")
async def regler_une_conversation(user_id: int, admin: dict = Depends(get_admin_user)):
    """« C'est réglé » : plus rien n'attend. Un nouveau message rouvre."""
    await _compte_ou_404(user_id)
    await messages_equipe.regler(user_id)
    await log_admin_action(admin["id"], "ticket_close", f"Conversation avec le compte {user_id} marquée comme réglée")
    return {"ok": True}


@router.post("/users/{user_id}/adjust-wallet")
async def adjust_user_wallet(user_id: int, adjustment: WalletAdjustment, admin: dict = Depends(get_admin_user)):
    """Adjust user wallet balance"""

    if not math.isfinite(adjustment.amount) or abs(adjustment.amount) > 10_000_000:
        raise HTTPException(status_code=400, detail="Ce montant n'est pas possible.")
    lire = ("SELECT balance FROM wallet WHERE user_id = ?", (_wuid(user_id),))
    wallet = await execute_query(*lire)
    if not wallet:
        raise HTTPException(status_code=404, detail="Ce compte n'a pas encore d'argent fictif.")
    if wallet[0]["balance"] + adjustment.amount < 0:
        raise HTTPException(status_code=400, detail="Le solde ne peut pas devenir négatif.")

    # Ajouté en base, pas recopié : un achat fait au même moment n'est pas perdu.
    await execute_write(
        "UPDATE wallet SET balance = balance + ? WHERE user_id = ? AND balance + ? >= 0",
        (adjustment.amount, _wuid(user_id), adjustment.amount)
    )
    apres = (await execute_query(*lire))[0]["balance"]

    await log_admin_action(
        admin["id"],
        "adjust_wallet",
        f"Argent fictif du compte {user_id} : {nombre_fr(adjustment.amount, 2, signe=True)} €. {adjustment.reason[:200]}"
    )

    return {
        "success": True,
        "previous_balance": wallet[0]["balance"],
        "adjustment": adjustment.amount,
        "new_balance": apres
    }


async def _destinataires() -> dict:
    """Qui lira une annonce : tous les comptes, sauf l'équipe et les comptes
    suspendus, qui n'entrent plus."""
    tous = await execute_query("SELECT COUNT(*) AS n FROM web_users WHERE COALESCE(is_admin, 0) = 0")
    douteux = await execute_query(
        "SELECT is_active, suspendu_le, suspendu_motif, suspendu_jusqu_au FROM web_users "
        "WHERE COALESCE(is_admin, 0) = 0 AND (is_active = 0 OR suspendu_le IS NOT NULL)") or []
    suspendus = sum(1 for u in douteux if suspension_de(u))
    return {"personnes": int(tous[0]["n"]) - suspendus, "suspendus": suspendus}


async def _hors_du_fil(mot: dict, texte: str) -> None:
    """Une annonce retirée l'est partout : le même mot quitte aussi la
    Communauté, où `_dans_le_fil` l'avait mis juste après."""
    from .community import init_communaute
    await init_communaute()
    for m in await execute_query(
            "SELECT id, donnees FROM community_messages WHERE genre = 'equipe' AND is_deleted = 0 AND user_id = ? "
            "AND content = ? AND created_at >= ? ORDER BY id", (mot["admin_id"], texte, mot["created_at"])) or []:
        try:
            titre = json.loads(m["donnees"] or "{}").get("titre")
        except ValueError:
            continue
        if titre == mot["title"]:
            await execute_write("UPDATE community_messages SET is_deleted = 1 WHERE id = ?", (m["id"],))
            return


async def _dans_le_fil(admin_id: int, titre: str, texte: str) -> None:
    """Les mots de l'équipe s'affichent aussi dans la Communauté : le fil a
    toujours de quoi être lu, et on peut y répondre."""
    try:
        from .community import publier
        await publier(admin_id, texte, "equipe", {"titre": titre})
    except Exception as e:
        logging.getLogger(__name__).info("mot de l'équipe non publié dans le fil : %s", e)


# ============== BROADCAST ==============

@router.post("/broadcast")
async def send_broadcast(message: BroadcastMessage, admin: dict = Depends(get_admin_user)):
    """Send broadcast message to all users"""

    # Store broadcast in database
    await execute_write("""
        INSERT INTO admin_broadcasts (admin_id, title, message, type, created_at)
        VALUES (?, ?, ?, ?, ?)
    """, (admin["id"], message.title, message.message, message.type, datetime.now(timezone.utc).isoformat()))

    await log_admin_action(admin["id"], "broadcast", f"Sent broadcast: {message.title}")
    await _dans_le_fil(admin["id"], message.title, message.message)

    return {
        "success": True,
        "message": "L'annonce est envoyée."
    }


@router.get("/broadcasts")
async def get_broadcasts(limit: int = 20, admin: dict = Depends(get_admin_user)):
    """Les annonces envoyées, et combien de personnes liront la prochaine."""

    broadcasts = await execute_query("""
        SELECT b.*, u.email as admin_email
        FROM admin_broadcasts b
        LEFT JOIN web_users u ON b.admin_id = u.id
        ORDER BY b.created_at DESC
        LIMIT ?
    """, (limit,))

    return {"broadcasts": broadcasts or [], "destinataires": await _destinataires()}


@router.get("/broadcasts/public")
async def get_public_broadcasts(limit: int = 5, current_user: dict = Depends(get_current_user)):
    """Get recent broadcasts sent AFTER the current user registered."""
    user_id = current_user["id"]

    # Fetch user's registration date so we never show broadcasts sent before they existed
    user_rows = await execute_query(
        "SELECT created_at FROM web_users WHERE id = ?", (user_id,)
    )
    user_created_at = user_rows[0]["created_at"] if user_rows else "1970-01-01T00:00:00"

    broadcasts = await execute_query("""
        SELECT id, title, message, type, created_at
        FROM admin_broadcasts
        WHERE created_at > ?
        ORDER BY created_at DESC
        LIMIT ?
    """, (user_created_at, limit))

    return {"broadcasts": broadcasts or []}


@router.delete("/broadcast/{broadcast_id}")
async def delete_broadcast(broadcast_id: int, admin: dict = Depends(get_admin_user)):
    """Retirer une annonce : de la cloche de chacun, et de la Communauté."""
    a = await execute_query("SELECT * FROM admin_broadcasts WHERE id = ?", (broadcast_id,))
    if not a:
        raise HTTPException(status_code=404, detail="Cette annonce est déjà supprimée.")
    await execute_write("DELETE FROM admin_broadcasts WHERE id = ?", (broadcast_id,))
    await _hors_du_fil(a[0], a[0]["message"])
    await log_admin_action(admin["id"], "delete_broadcast", f"Annonce supprimée : {a[0]['title']}")
    return {"success": True}


# ============== CHANGELOG ==============

@router.post("/changelog")
async def create_changelog(data: ChangelogCreate, admin: dict = Depends(get_admin_user)):
    """Create a new changelog entry visible to all users on next login."""
    await execute_write("""
        INSERT INTO admin_changelogs (admin_id, title, content, version, created_at)
        VALUES (?, ?, ?, ?, ?)
    """, (admin["id"], data.title, data.content, data.version, datetime.now(timezone.utc).isoformat()))

    await log_admin_action(admin["id"], "create_changelog", f"Changelog created: {data.title}")
    await _dans_le_fil(admin["id"], data.title, data.content)

    return {"success": True, "message": "La nouveauté est en ligne."}


@router.get("/changelogs")
async def get_changelogs(limit: int = 20, admin: dict = Depends(get_admin_user)):
    """Get all changelog entries (admin view)."""
    rows = await execute_query("""
        SELECT c.*, u.email as admin_email
        FROM admin_changelogs c
        LEFT JOIN web_users u ON c.admin_id = u.id
        ORDER BY c.created_at DESC
        LIMIT ?
    """, (limit,))
    return {"changelogs": rows or []}


@router.delete("/changelog/{changelog_id}")
async def delete_changelog(changelog_id: int, admin: dict = Depends(get_admin_user)):
    """Retirer une nouveauté, de la même façon qu'une annonce."""
    c = await execute_query("SELECT * FROM admin_changelogs WHERE id = ?", (changelog_id,))
    if not c:
        raise HTTPException(status_code=404, detail="Cette nouveauté est déjà supprimée.")
    await execute_write("DELETE FROM user_changelog_reads WHERE changelog_id = ?", (changelog_id,))
    await execute_write("DELETE FROM admin_changelogs WHERE id = ?", (changelog_id,))
    await _hors_du_fil(c[0], c[0]["content"])
    await log_admin_action(admin["id"], "delete_changelog", f"Nouveauté supprimée : {c[0]['title']}")
    return {"success": True}


@router.get("/changelog/latest-unread")
async def get_latest_unread_changelog(current_user: dict = Depends(get_current_user)):
    """Return the most recent changelog the user hasn't read, posted AFTER they registered."""
    user_id = current_user["id"]

    user_rows = await execute_query(
        "SELECT created_at FROM web_users WHERE id = ?", (user_id,)
    )
    user_created_at = user_rows[0]["created_at"] if user_rows else "1970-01-01T00:00:00"

    rows = await execute_query("""
        SELECT c.*
        FROM admin_changelogs c
        WHERE c.id NOT IN (
            SELECT changelog_id FROM user_changelog_reads WHERE user_id = ?
        )
        AND c.created_at > ?
        ORDER BY c.created_at DESC
        LIMIT 1
    """, (user_id, user_created_at))
    return {"changelog": rows[0] if rows else None}


@router.post("/changelog/{changelog_id}/read")
async def mark_changelog_read(changelog_id: int, current_user: dict = Depends(get_current_user)):
    """Mark a changelog as read for the current user."""
    user_id = current_user["id"]
    try:
        await execute_write("""
            INSERT INTO user_changelog_reads (user_id, changelog_id, read_at)
            VALUES (?, ?, ?)
            ON CONFLICT (user_id, changelog_id) DO NOTHING
        """, (user_id, changelog_id, datetime.now(timezone.utc).isoformat()))
    except Exception:
        pass  # Already read (unique constraint)
    return {"success": True}


# ============== SYSTEM SETTINGS ==============

@router.get("/settings")
async def get_system_settings(admin: dict = Depends(get_admin_user)):
    """Get all system settings"""

    settings = await execute_query("SELECT * FROM admin_settings ORDER BY key")

    return {"settings": settings or []}


# Ouvrir et fermer le site, ce sont les deux gestes que tout le monde voit : ils
# laissent une ligne au journal, comme les autres.
_REGLAGES_DITS = {
    ("maintenance_mode", "true"): "Site fermé au public", ("maintenance_mode", "false"): "Site rouvert au public",
    ("registration_enabled", "false"): "Inscriptions fermées", ("registration_enabled", "true"): "Inscriptions rouvertes",
}


@router.post("/settings")
async def update_system_setting(setting: SystemSetting, admin: dict = Depends(get_admin_user)):
    """Update or create system setting"""

    existing = await execute_query(
        "SELECT * FROM admin_settings WHERE key = ?",
        (setting.key,)
    )

    _now = datetime.now(timezone.utc).isoformat()
    if existing:
        await execute_write(
            "UPDATE admin_settings SET value = ?, updated_at = ? WHERE key = ?",
            (setting.value, _now, setting.key)
        )
    else:
        await execute_write(
            "INSERT INTO admin_settings (key, value, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (setting.key, setting.value, _now, _now)
        )

    # Toggling maintenance carries two bookkeeping keys with it. Turning it ON
    # stamps the start (the public status endpoint needs it to draw a real
    # progress bar); turning it OFF wipes the timer so a leftover past end_time
    # can't auto-disable the next maintenance window the moment it opens.
    if setting.key == "maintenance_mode":
        if setting.value == "true":
            await _upsert_setting("maintenance_started_at", _now, _now)
        else:
            for k in ("maintenance_end_time", "maintenance_started_at"):
                await _upsert_setting(k, "", _now)

    if (existing[0]["value"] if existing else None) != setting.value:
        # Jamais la valeur d'un réglage inconnu : ce peut être un secret.
        await log_admin_action(admin["id"], "reglage", _REGLAGES_DITS.get(
            (setting.key, setting.value), f"Réglage changé : {setting.key[:60]}"))

    return {"success": True, "key": setting.key, "value": setting.value}


async def _upsert_setting(key: str, value: str, now: str) -> None:
    existing = await execute_query("SELECT key FROM admin_settings WHERE key = ?", (key,))
    if existing:
        await execute_write(
            "UPDATE admin_settings SET value = ?, updated_at = ? WHERE key = ?",
            (value, now, key)
        )
    else:
        await execute_write(
            "INSERT INTO admin_settings (key, value, created_at, updated_at) VALUES (?, ?, ?, ?)",
            (key, value, now, now)
        )


# ============== ANALYTICS ==============

@router.get("/analytics/users")
async def get_user_analytics(days: int = 30, admin: dict = Depends(get_admin_user)):
    """Get user registration and activity analytics"""

    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    # Daily registrations
    registrations = await execute_query("""
        SELECT DATE(created_at) as date, COUNT(*) as count
        FROM web_users
        WHERE created_at > ?
        GROUP BY DATE(created_at)
        ORDER BY date
    """, (cutoff,))

    # Daily active users
    active_users = await execute_query("""
        SELECT DATE(last_login) as date, COUNT(*) as count
        FROM web_users
        WHERE last_login > ?
        GROUP BY DATE(last_login)
        ORDER BY date
    """, (cutoff,))

    return {
        "registrations": registrations or [],
        "active_users": active_users or []
    }


@router.get("/analytics/trading")
async def get_trading_analytics(days: int = 30, admin: dict = Depends(get_admin_user)):
    """Get trading analytics"""

    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    # Daily trades
    trades = await execute_query("""
        SELECT DATE(created_at) as date, COUNT(*) as count, SUM(amount) as volume
        FROM positions
        WHERE created_at > ?
        GROUP BY DATE(created_at)
        ORDER BY date
    """, (cutoff,))

    # Most traded symbols
    top_symbols = await execute_query("""
        SELECT symbol, COUNT(*) as count, SUM(amount) as volume
        FROM positions
        WHERE created_at > ?
        GROUP BY symbol
        ORDER BY count DESC
        LIMIT 10
    """, (cutoff,))

    # PnL distribution
    pnl_distribution = await execute_query("""
        SELECT
            CASE
                WHEN realized_pnl < -1000 THEN 'loss_large'
                WHEN realized_pnl < -100 THEN 'loss_medium'
                WHEN realized_pnl < 0 THEN 'loss_small'
                WHEN realized_pnl = 0 THEN 'breakeven'
                WHEN realized_pnl < 100 THEN 'profit_small'
                WHEN realized_pnl < 1000 THEN 'profit_medium'
                ELSE 'profit_large'
            END as category,
            COUNT(*) as count
        FROM positions
        WHERE status = 'closed' AND created_at > ?
        GROUP BY category
    """, (cutoff,))

    return {
        "daily_trades": trades or [],
        "top_symbols": top_symbols or [],
        "pnl_distribution": pnl_distribution or []
    }


@router.get("/analytics/ai")
async def get_ai_analytics(days: int = 30, admin: dict = Depends(get_admin_user)):
    """Get AI assistant usage analytics"""

    cutoff = (datetime.now(timezone.utc) - timedelta(days=days)).isoformat()

    # Daily messages
    messages = await execute_query("""
        SELECT DATE(created_at) as date, COUNT(*) as count
        FROM web_ai_chat
        WHERE created_at > ?
        GROUP BY DATE(created_at)
        ORDER BY date
    """, (cutoff,))

    # Top users by AI usage
    top_users = await execute_query("""
        SELECT c.user_id, u.email, u.username, COUNT(*) as message_count
        FROM web_ai_chat c
        LEFT JOIN web_users u ON c.user_id = u.id
        WHERE c.created_at > ?
        GROUP BY c.user_id, u.email, u.username
        ORDER BY message_count DESC
        LIMIT 10
    """, (cutoff,))

    return {
        "daily_messages": messages or [],
        "top_users": top_users or []
    }


# ============== AUDIT LOG ==============

@router.get("/audit-log")
async def get_audit_log(
    page: int = 1,
    limit: int = 50,
    admin: dict = Depends(get_admin_user)
):
    """Ce que l'équipe a fait, du plus récent au plus ancien, en français et avec
    des noms (services/journal_admin.py)."""
    page, limit = max(1, min(page, 100_000)), max(1, min(limit, 200))
    logs = await execute_query("""
        SELECT l.*, u.email AS admin_email, COALESCE(NULLIF(u.first_name, ''), u.username) AS admin_nom
        FROM admin_audit_log l
        LEFT JOIN web_users u ON l.admin_id = u.id
        ORDER BY l.created_at DESC, l.id DESC
        LIMIT ? OFFSET ?
    """, (limit, (page - 1) * limit))

    total = await execute_query("SELECT COUNT(*) as count FROM admin_audit_log")

    return {
        "logs": await journal_admin.raconter(logs or []),
        "total": total[0]["count"] if total else 0,
        "page": page,
        "limit": limit
    }


# ============== POSITIONS MANAGEMENT ==============

@router.get("/positions")
async def get_all_positions(
    status: str = "all",
    page: int = 1,
    limit: int = 50,
    admin: dict = Depends(get_admin_user)
):
    """Les achats fictifs, pour en débloquer un resté coincé.

    Sans dire à qui ils sont : la liste montrait le nom, l'adresse et chaque
    ordre de chacun, ce que la fiche d'un compte ne montre plus. L'actif, le
    montant et la date suffisent pour retrouver celui dont on nous parle."""
    page, limit = max(1, min(page, 100_000)), max(1, min(limit, 200))
    ou, params = ("", ()) if status == "all" else ("WHERE status = ?", (status,))
    positions = await execute_query(f"""
        SELECT id, symbol, direction, entry_price, quantity, amount, leverage, status, realized_pnl, created_at, closed_at
        FROM positions {ou}
        ORDER BY created_at DESC, id DESC
        LIMIT ? OFFSET ?
    """, (*params, limit, (page - 1) * limit))
    total = await execute_query(f"SELECT COUNT(*) as count FROM positions {ou}", params)

    return {
        "positions": positions or [],
        "total": total[0]["count"] if total else 0,
        "page": page,
        "limit": limit
    }


@router.post("/positions/{position_id}/close")
async def force_close_position(position_id: int, admin: dict = Depends(get_admin_user)):
    """Force close a position"""

    position = await execute_query("SELECT * FROM positions WHERE id = ?", (position_id,))
    if not position:
        raise HTTPException(status_code=404, detail="Cette position n'existe pas.")

    if position[0]["status"] == "closed":
        raise HTTPException(status_code=400, detail="Cette position est déjà fermée.")

    # Close with 0 PnL (admin force close). Un résultat nul, donc des frais
    # rendus eux aussi : sinon le trade affiche 0 € et le solde a baissé.
    rendu = float(position[0]["amount"]) + float(position[0].get("frais_payes") or 0)
    # Deux clics, ou un stop au même instant : seul celui qui a vraiment fermé
    # la position (son heure est inscrite) rend l'argent.
    heure = datetime.now(timezone.utc).isoformat()
    await execute_write("""
        UPDATE positions
        SET status = 'closed', realized_pnl = 0, frais_payes = 0, closed_at = ?
        WHERE id = ? AND status = 'open'
    """, (heure, position_id))
    apres = await execute_query("SELECT closed_at FROM positions WHERE id = ?", (position_id,))
    if not apres or apres[0]["closed_at"] != heure:
        raise HTTPException(status_code=400, detail="Cette position est déjà fermée.")

    # Return amount to user wallet
    await execute_write("""
        UPDATE wallet SET balance = balance + ? WHERE user_id = ?
    """, (rendu, position[0]["user_id"]))

    await log_admin_action(admin["id"], "force_close_position", f"Force closed position {position_id}")

    return {"success": True, "message": "La position est fermée, l'argent fictif est rendu."}


# ============== HELPER FUNCTIONS ==============

async def log_admin_action(admin_id: int, action: str, details: str):
    """Log admin action to audit log"""
    await execute_write("""
        INSERT INTO admin_audit_log (admin_id, action, details, created_at)
        VALUES (?, ?, ?, ?)
    """, (admin_id, action, details, datetime.now(timezone.utc).isoformat()))


# ============== ADMIN MANAGEMENT ==============

class PromoteAdmin(BaseModel):
    user_id: int
    promote: bool = True  # True to promote, False to demote


@router.post("/promote")
async def promote_user_to_admin(data: PromoteAdmin, admin: dict = Depends(get_admin_user)):
    """Donner ou retirer le rôle d'administrateur"""
    cible = await _compte_ou_404(data.user_id)
    if not data.promote and data.user_id == admin["id"]:
        # Le dernier administrateur qui se retire son rôle ferme la porte à clé
        # de l'intérieur.
        raise HTTPException(status_code=400, detail="Vous ne pouvez pas vous retirer ce rôle vous-même.")
    if data.promote and suspension_de(cible):
        raise HTTPException(status_code=400, detail="Ce compte est suspendu : rouvrez-le d'abord.")

    await execute_write(
        "UPDATE web_users SET is_admin = ? WHERE id = ?",
        (1 if data.promote else 0, data.user_id)
    )
    await log_admin_action(admin["id"], "promote_admin" if data.promote else "demote_admin",
                           f"Rôle d'administrateur {'donné au' if data.promote else 'retiré au'} compte {data.user_id}")
    return {
        "success": True,
        "message": "Ce compte est maintenant administrateur." if data.promote
        else "Ce compte n'est plus administrateur."
    }


# ============== ASSET REQUESTS ==============
#
# Le traitement d'une demande, en étapes :
#
#   pending ──(précisions)──► info_requested ──► accepted ──(« Ajouté »)──► added
#        └──────────────────────────────── rejected
#
# Les précisions passent par un ticket support : le client les lit et y
# répond dans « Écrire à l'équipe », l'administrateur voit l'échange dans la ligne
# de la demande. « Ajouté » ne vient qu'à la fin, avec le symbole Yahoo et le
# marché exacts, après vérification que le symbole renvoie un cours : c'est
# là que l'actif entre réellement sur le site, et que le client est prévenu.

class AssetRequestAction(BaseModel):
    """L'écran envoie `action` (« approve » / « reject ») et `note` ; l'ancien
    contrat disait `status` et `admin_notes`. Les deux formes sont reçues."""
    request_id: int
    status: Optional[str] = None
    action: Optional[str] = None
    admin_notes: Optional[str] = None
    note: Optional[str] = None


class AssetQuestion(BaseModel):
    message: str


class AssetAjout(BaseModel):
    symbol: str
    name: Optional[str] = None
    market: Optional[str] = None


_ETATS_OUVERTS = (None, "pending", "info_requested", "accepted")


@router.get("/asset-requests")
async def get_asset_requests(
    status: str = "all",
    page: int = 1,
    limit: int = 50,
    admin: dict = Depends(get_admin_user)
):
    """Les demandes d'actif, avec le dernier message de l'échange de précisions."""
    offset = (page - 1) * limit
    base = """
        SELECT r.*, u.email, u.username, u.first_name,
               (SELECT message FROM admin_ticket_messages WHERE ticket_id = r.ticket_id ORDER BY created_at DESC LIMIT 1) AS dernier_message,
               (SELECT is_admin FROM admin_ticket_messages WHERE ticket_id = r.ticket_id ORDER BY created_at DESC LIMIT 1) AS dernier_de_admin
        FROM asset_requests r
        LEFT JOIN web_users u ON r.user_id = u.id
    """
    if status == "all":
        requests = await execute_query(base + " ORDER BY r.created_at DESC LIMIT ? OFFSET ?", (limit, offset))
        total = await execute_query("SELECT COUNT(*) as count FROM asset_requests")
    else:
        requests = await execute_query(base + " WHERE r.status = ? ORDER BY r.created_at DESC LIMIT ? OFFSET ?",
                                       (status, limit, offset))
        total = await execute_query("SELECT COUNT(*) as count FROM asset_requests WHERE status = ?", (status,))
    return {
        "requests": requests or [],
        "total": total[0]["count"] if total else 0,
        "page": page,
        "limit": limit,
    }


async def _demande(request_id: int) -> dict:
    rows = await execute_query("SELECT * FROM asset_requests WHERE id = ?", (request_id,))
    if not rows:
        raise HTTPException(status_code=404, detail="Demande introuvable.")
    return rows[0]


@router.post("/asset-requests/action")
async def process_asset_request(data: AssetRequestAction, admin: dict = Depends(get_admin_user)):
    """Accepter (l'ajout est en cours) ou refuser une demande."""
    status = data.status or {"approve": "accepted", "reject": "rejected"}.get((data.action or "").lower())
    if status == "approved":
        status = "accepted"
    if status not in ("accepted", "rejected"):
        raise HTTPException(status_code=422, detail="Action attendue : approve ou reject.")
    note = (data.admin_notes or data.note or "").strip() or None
    demande = await _demande(data.request_id)
    if demande.get("status") not in _ETATS_OUVERTS:
        raise HTTPException(status_code=409, detail="Cette demande a déjà été traitée.")

    await execute_write("""
        UPDATE asset_requests SET status = ?, admin_notes = COALESCE(?, admin_notes), processed_at = ?, processed_by = ?
        WHERE id = ?
    """, (status, note, datetime.now(timezone.utc).isoformat(), admin["id"], data.request_id))
    await log_admin_action(admin["id"], f"asset_request_{status}",
                           f"Asset request {data.request_id} ({demande['symbol']}): {status}")

    if status == "rejected":
        await _clore_conversation(demande, admin["id"],
                                  "Nous ne retenons pas cette demande." + (f" {note}" if note else ""))
        try:
            await create_user_notification(
                user_id=demande["user_id"], type="asset_request",
                title=f"Demande pour {demande['symbol']}",
                message="Votre demande n'a pas été retenue." + (f" Raison : {note}" if note else ""),
                link="/espace/equipe",
            )
        except Exception:
            pass
    return {"success": True, "status": status}


@router.post("/asset-requests/{request_id}/question")
async def ask_asset_details(request_id: int, data: AssetQuestion, admin: dict = Depends(get_admin_user)):
    """Demander une précision au client : le symbole exact, la place de cotation…"""
    texte = data.message.strip()
    if not texte:
        raise HTTPException(status_code=422, detail="Écrivez votre question.")
    demande = await _demande(request_id)
    if demande.get("status") not in _ETATS_OUVERTS:
        raise HTTPException(status_code=409, detail="Cette demande a déjà été traitée.")
    now = datetime.now(timezone.utc).isoformat()

    ticket_id = demande.get("ticket_id")
    if not ticket_id:
        await execute_write(
            "INSERT INTO admin_tickets (user_id, subject, status, created_at, updated_at) VALUES (?, ?, 'open', ?, ?)",
            (demande["user_id"], f"Votre demande d'actif : {demande['symbol']}", now, now))
        t = await execute_query("SELECT id FROM admin_tickets WHERE user_id = ? ORDER BY id DESC LIMIT 1",
                                (demande["user_id"],))
        ticket_id = t[0]["id"]
    else:
        await execute_write("UPDATE admin_tickets SET status = 'open', updated_at = ? WHERE id = ?", (now, ticket_id))
    await execute_write(
        "INSERT INTO admin_ticket_messages (ticket_id, user_id, message, is_admin, created_at) VALUES (?, ?, ?, 1, ?)",
        (ticket_id, admin["id"], texte, now))
    await execute_write("UPDATE asset_requests SET status = 'info_requested', ticket_id = ? WHERE id = ?",
                        (ticket_id, request_id))
    await log_admin_action(admin["id"], "asset_request_question", f"Asset request {request_id}: question")
    try:
        await create_user_notification(
            user_id=demande["user_id"], type="asset_request",
            title=f"Une précision sur {demande['symbol']}",
            message="L'équipe a une question sur votre demande d'actif.",
            link=f"/espace/equipe/{ticket_id}",
        )
    except Exception:
        pass
    return {"success": True, "ticket_id": ticket_id}


async def _clore_conversation(demande: dict, admin_id: int, texte: str) -> None:
    """La demande est réglée : l'échange de précisions reçoit le mot de la fin
    et se ferme, pour ne pas rester « en attente de réponse » des deux côtés."""
    tid = demande.get("ticket_id")
    if not tid:
        return
    now = datetime.now(timezone.utc).isoformat()
    try:
        await execute_write(
            "INSERT INTO admin_ticket_messages (ticket_id, user_id, message, is_admin, created_at) VALUES (?, ?, ?, 1, ?)",
            (tid, admin_id, texte, now))
        await execute_write("UPDATE admin_tickets SET status = 'closed', updated_at = ? WHERE id = ?", (now, tid))
    except Exception:
        pass


async def _verifier_symbole(symbol: str) -> float:
    """Le symbole doit renvoyer un cours : un symbole mort ajouté au site
    serait un actif vide dans les marchés et le scanner."""
    from ._prices import fetch_prices
    try:
        px = (await fetch_prices([symbol]) or {}).get(symbol) or {}
    except Exception:
        px = {}
    prix = px.get("price") if isinstance(px, dict) else None
    if not prix:
        raise HTTPException(
            status_code=422,
            detail=f"Aucun prix trouvé avec le code {symbol}. Vérifiez-le sur Yahoo Finance : SOI.PA pour Soitec, par exemple.")
    return float(prix)


@router.post("/asset-requests/{request_id}/added")
async def mark_asset_added(request_id: int, data: AssetAjout, admin: dict = Depends(get_admin_user)):
    """« Ajouté » : l'actif entre sur le site, et le client est prévenu."""
    from ._actifs_ajoutes import ajouter
    demande = await _demande(request_id)
    if demande.get("status") not in _ETATS_OUVERTS:
        raise HTTPException(status_code=409, detail="Cette demande a déjà été traitée.")
    symbol = (data.symbol or demande["symbol"]).strip().upper()
    nom = (data.name or demande.get("asset_name") or "").strip() or None
    prix = await _verifier_symbole(symbol)
    marche = await ajouter(symbol, nom, demande.get("asset_type"), request_id, admin["id"], data.market)
    now = datetime.now(timezone.utc).isoformat()
    await execute_write("""
        UPDATE asset_requests SET status = 'added', symbole_final = ?, marche_final = ?, ajoute_le = ?,
               processed_at = ?, processed_by = ?
        WHERE id = ?
    """, (symbol, marche, now, now, admin["id"], request_id))
    await log_admin_action(admin["id"], "asset_request_added", f"Asset request {request_id}: {symbol} added")
    await _clore_conversation(demande, admin["id"],
                              f"C'est fait : {nom or symbol} ({symbol}) est ajouté au site. Merci pour la demande !")
    try:
        await create_user_notification(
            user_id=demande["user_id"], type="asset_request",
            title=f"{nom or symbol} est disponible",
            message=f"Votre demande est ajoutée : {nom or symbol} ({symbol}) est sur le site, vous pouvez l'analyser.",
            link=f"/analysis?symbol={symbol}",
        )
    except Exception:
        pass
    return {"success": True, "symbol": symbol, "marche": marche, "prix": prix}


@router.get("/actifs-ajoutes")
async def list_added_assets(admin: dict = Depends(get_admin_user)):
    from ._actifs_ajoutes import lister
    return {"actifs": await lister()}


@router.post("/actifs-ajoutes")
async def add_asset_direct(data: AssetAjout, admin: dict = Depends(get_admin_user)):
    """Ajouter un actif sans demande en ligne (un client l'a demandé ailleurs)."""
    from ._actifs_ajoutes import ajouter
    symbol = data.symbol.strip().upper()
    if not symbol:
        raise HTTPException(status_code=422, detail="Indiquez son code sur Yahoo Finance.")
    prix = await _verifier_symbole(symbol)
    marche = await ajouter(symbol, (data.name or "").strip() or None, None, None, admin["id"], data.market)
    await log_admin_action(admin["id"], "asset_added", f"{symbol} added directly")
    return {"success": True, "symbol": symbol, "marche": marche, "prix": prix}


# ============== SUPPORT TICKETS ==============

@router.get("/tickets")
async def get_admin_tickets(
    status: str = "all",
    page: int = 1,
    limit: int = 20,
    admin: dict = Depends(get_admin_user)
):
    """Get all support tickets (admin)"""
    offset = (page - 1) * limit

    if status == "all":
        tickets = await execute_query("""
            SELECT t.*, u.email, u.username,
                   (SELECT COUNT(*) FROM admin_ticket_messages WHERE ticket_id = t.id) as message_count,
                   (SELECT message FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message,
                   (SELECT is_admin FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_from_admin
            FROM admin_tickets t
            LEFT JOIN web_users u ON t.user_id = u.id
            ORDER BY t.updated_at DESC
            LIMIT ? OFFSET ?
        """, (limit, offset))
        total = await execute_query("SELECT COUNT(*) as count FROM admin_tickets")
    else:
        tickets = await execute_query("""
            SELECT t.*, u.email, u.username,
                   (SELECT COUNT(*) FROM admin_ticket_messages WHERE ticket_id = t.id) as message_count,
                   (SELECT message FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message,
                   (SELECT is_admin FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY created_at DESC LIMIT 1) as last_from_admin
            FROM admin_tickets t
            LEFT JOIN web_users u ON t.user_id = u.id
            WHERE t.status = ?
            ORDER BY t.updated_at DESC
            LIMIT ? OFFSET ?
        """, (status, limit, offset))
        total = await execute_query(
            "SELECT COUNT(*) as count FROM admin_tickets WHERE status = ?",
            (status,)
        )

    return {
        "tickets": tickets or [],
        "total": total[0]["count"] if total else 0,
        "page": page,
        "limit": limit
    }


@router.get("/tickets/stats")
async def get_ticket_stats(admin: dict = Depends(get_admin_user)):
    """Get ticket statistics for admin dashboard"""
    open_tickets = await execute_query(
        "SELECT COUNT(*) as count FROM admin_tickets WHERE status = 'open'"
    )
    total_tickets = await execute_query(
        "SELECT COUNT(*) as count FROM admin_tickets"
    )
    # Tickets awaiting admin response (last message from user)
    awaiting_response = await execute_query("""
        SELECT COUNT(*) as count FROM admin_tickets t
        WHERE t.status = 'open'
        AND (SELECT is_admin FROM admin_ticket_messages WHERE ticket_id = t.id ORDER BY id DESC LIMIT 1) = 0
    """)

    return {
        "open": open_tickets[0]["count"] if open_tickets else 0,
        "total": total_tickets[0]["count"] if total_tickets else 0,
        "awaiting_response": awaiting_response[0]["count"] if awaiting_response else 0
    }


@router.get("/tickets/{ticket_id}")
async def get_ticket_detail(ticket_id: int, admin: dict = Depends(get_admin_user)):
    """Get ticket detail with messages"""
    ticket = await execute_query("""
        SELECT t.*, u.email, u.username
        FROM admin_tickets t
        LEFT JOIN web_users u ON t.user_id = u.id
        WHERE t.id = ?
    """, (ticket_id,))

    if not ticket:
        raise HTTPException(status_code=404, detail="Cette conversation n'existe pas.")

    messages = await execute_query("""
        SELECT m.*, u.username
        FROM admin_ticket_messages m
        LEFT JOIN web_users u ON m.user_id = u.id
        WHERE m.ticket_id = ?
        ORDER BY m.created_at ASC
    """, (ticket_id,))

    return {
        "ticket": ticket[0],
        "messages": messages or []
    }


class TicketReplyRequest(BaseModel):
    message: str


@router.post("/tickets/{ticket_id}/reply")
async def admin_reply_ticket(ticket_id: int, data: TicketReplyRequest, admin: dict = Depends(get_admin_user)):
    """Admin reply to a ticket"""
    ticket = await execute_query("SELECT * FROM admin_tickets WHERE id = ?", (ticket_id,))
    if not ticket:
        raise HTTPException(status_code=404, detail="Cette conversation n'existe pas.")

    await _ou_refus(messages_equipe.ecrire_a(admin["id"], ticket[0]["user_id"], data.message, ticket_id=ticket_id))
    await log_admin_action(admin["id"], "ticket_reply", f"Réponse dans la conversation {ticket_id}")
    return {"success": True}


@router.post("/tickets/{ticket_id}/close")
async def admin_close_ticket(ticket_id: int, admin: dict = Depends(get_admin_user)):
    """Close a ticket"""
    await execute_write(
        "UPDATE admin_tickets SET status = 'closed', updated_at = ? WHERE id = ?",
        (datetime.now(timezone.utc).isoformat(), ticket_id)
    )
    await log_admin_action(admin["id"], "ticket_close", f"Closed ticket {ticket_id}")
    return {"success": True}


@router.post("/tickets/{ticket_id}/reopen")
async def admin_reopen_ticket(ticket_id: int, admin: dict = Depends(get_admin_user)):
    """Reopen a ticket"""
    await execute_write(
        "UPDATE admin_tickets SET status = 'open', updated_at = ? WHERE id = ?",
        (datetime.now(timezone.utc).isoformat(), ticket_id)
    )
    await log_admin_action(admin["id"], "ticket_reopen", f"Reopened ticket {ticket_id}")
    return {"success": True}


# ============== ADMIN NOTIFICATIONS ==============

@router.get("/notifications")
async def get_admin_notifications(admin: dict = Depends(get_admin_user)):
    """Get admin notifications (unread first, then recent)"""
    notifications = await execute_query("""
        SELECT * FROM admin_notifications
        ORDER BY is_read ASC, created_at DESC
        LIMIT 50
    """)
    unread_count = sum(1 for n in notifications if not n["is_read"])
    return {
        "notifications": notifications,
        "unread_count": unread_count
    }


@router.post("/notifications/{notif_id}/read")
async def mark_notification_read(notif_id: int, admin: dict = Depends(get_admin_user)):
    """Mark a single notification as read"""
    await execute_write(
        "UPDATE admin_notifications SET is_read = 1 WHERE id = ?",
        (notif_id,)
    )
    return {"success": True}


@router.post("/notifications/read-all")
async def mark_all_notifications_read(admin: dict = Depends(get_admin_user)):
    """Mark all notifications as read"""
    await execute_write("UPDATE admin_notifications SET is_read = 1", ())
    return {"success": True}


@router.post("/notifications/mark-type-read")
async def mark_notifications_type_read(type: str = Query(...), admin: dict = Depends(get_admin_user)):
    """Mark all notifications of a given type as read"""
    await execute_write("UPDATE admin_notifications SET is_read = 1 WHERE type = ?", (type,))
    return {"success": True}


@router.get("/panel", response_class=HTMLResponse)
async def marketing_panel(admin: dict = Depends(get_admin_user)):
    """Serve the marketing panel HTML — protected by server-side admin auth."""
    panel_path = Path(__file__).parent.parent.parent / "static" / "panel.html"
    if not panel_path.exists():
        raise HTTPException(status_code=404, detail="Cet écran n'existe pas.")
    return HTMLResponse(content=panel_path.read_text(encoding="utf-8"))
