"""Les messages entre une personne et l'équipe.

Un seul endroit pour écrire, lire et compter, que la demande vienne de la
nouvelle façade, de l'espace ou de l'administration.
Les tables sont celles du support (`admin_tickets`, une conversation, et
`admin_ticket_messages`), avec une colonne de plus : `lu_personne`, le numéro
du dernier message que la personne a vu.

Une personne suspendue passe aussi par ici : c'est la seule porte qui lui
reste (routes/auth.py, `_OUVERT_AUX_SUSPENDUS`).
"""
from __future__ import annotations

import asyncio
import logging
from collections import defaultdict
from datetime import datetime, timedelta, timezone
from weakref import WeakValueDictionary

from ..database import execute_query, execute_write

logger = logging.getLogger(__name__)

SUJET_PERSONNE = "Message à l'équipe"
SUJET_EQUIPE = "Message de l'équipe"
TEXTE_MAX = 5000
SUJET_MAX = 120
MESSAGES_PAR_JOUR = 40
# Le même texte renvoyé dans ce délai est un double appui, pas un second message.
DOUBLE_APPUI = timedelta(seconds=15)

_pret = False
_verrous: WeakValueDictionary[int, asyncio.Lock] = WeakValueDictionary()


class Refus(Exception):
    """Un refus à montrer tel quel : le code HTTP et la phrase."""

    def __init__(self, code: int, phrase: str):
        super().__init__(phrase)
        self.code, self.phrase = code, phrase


async def init() -> None:
    global _pret
    if _pret:
        return
    try:
        await execute_write("ALTER TABLE admin_tickets ADD COLUMN lu_personne INTEGER")
        # La colonne vient de naître : les réponses d'avant ne doivent pas
        # toutes apparaître comme nouvelles.
        await execute_write(
            "UPDATE admin_tickets SET lu_personne = "
            "(SELECT COALESCE(MAX(m.id), 0) FROM admin_ticket_messages m WHERE m.ticket_id = admin_tickets.id)")
    except Exception:
        pass  # la colonne existe déjà
    _pret = True


def _maintenant() -> str:
    return datetime.now(timezone.utc).isoformat()


def _verrou(uid: int) -> asyncio.Lock:
    """Une personne à la fois : deux envois simultanés ouvraient deux
    conversations au lieu d'une."""
    v = _verrous.get(uid)
    if v is None:
        v = asyncio.Lock()
        _verrous[uid] = v
    return v


def propre(texte: str | None, maximum: int) -> str:
    """Sans espaces autour ni caractère nul (PostgreSQL le refuse)."""
    return (texte or "").replace("\x00", "").strip()[:maximum]


def _texte_valide(texte: str | None) -> str:
    net = propre(texte, TEXTE_MAX + 1)
    if not net:
        raise Refus(400, "Écrivez votre message avant de l'envoyer.")
    if len(net) > TEXTE_MAX:
        raise Refus(400, "Votre message est trop long : 5 000 caractères au plus.")
    return net


def _un_message(m: dict) -> dict:
    return {"id": m["id"], "de": "equipe" if m["is_admin"] else "moi", "texte": m["message"], "le": m["created_at"]}


async def _fils(tickets: list[dict]) -> list[dict]:
    """Les conversations prêtes pour l'écran, messages dans l'ordre d'arrivée."""
    if not tickets:
        return []
    marques = ", ".join("?" for _ in tickets)
    lignes = await execute_query(
        f"SELECT id, ticket_id, message, is_admin, created_at FROM admin_ticket_messages "
        f"WHERE ticket_id IN ({marques}) ORDER BY id", tuple(t["id"] for t in tickets)) or []
    par_fil: dict[int, list[dict]] = defaultdict(list)
    for m in lignes:
        par_fil[m["ticket_id"]].append(m)
    fils = []
    for t in tickets:
        messages = par_fil[t["id"]]
        lu = t.get("lu_personne") or 0
        fils.append({
            "id": t["id"], "sujet": t["subject"], "etat": "fermee" if t["status"] == "closed" else "ouverte",
            "non_lus": sum(1 for m in messages if m["is_admin"] and m["id"] > lu),
            "maj": messages[-1]["created_at"] if messages else t["updated_at"],
            "messages": [_un_message(m) for m in messages],
        })
    return sorted(fils, key=lambda f: f["maj"], reverse=True)


async def conversations(uid: int) -> list[dict]:
    """Tout ce qu'une personne et l'équipe se sont écrit, le plus récent d'abord."""
    await init()
    return await _fils(await execute_query(
        "SELECT * FROM admin_tickets WHERE user_id = ? ORDER BY updated_at DESC LIMIT 50", (uid,)) or [])


async def non_lus(uid: int) -> int:
    """Combien de messages de l'équipe la personne n'a pas encore vus."""
    await init()
    r = await execute_query(
        "SELECT COUNT(*) AS n FROM admin_ticket_messages m JOIN admin_tickets t ON t.id = m.ticket_id "
        "WHERE t.user_id = ? AND m.is_admin = 1 AND m.id > COALESCE(t.lu_personne, 0)", (uid,))
    return int(r[0]["n"] or 0) if r else 0


async def _choisir(uid: int, ticket_id: int | None, sujet: str, defaut: str) -> dict | None:
    """La conversation où écrire : celle qu'on nomme, sinon celle qui est
    ouverte (sauf nouveau sujet), sinon aucune : il faut en ouvrir une."""
    if ticket_id:
        r = await execute_query("SELECT * FROM admin_tickets WHERE id = ? AND user_id = ?", (ticket_id, uid))
        if not r:
            raise Refus(404, "Cette conversation n'existe pas.")
        return r[0]
    r = await execute_query(
        "SELECT * FROM admin_tickets WHERE user_id = ? AND status = 'open' ORDER BY updated_at DESC, id DESC LIMIT 20",
        (uid,)) or []
    if not sujet:
        return r[0] if r else None
    return next((t for t in r if t["subject"] == sujet), None)


async def _ecrire(uid: int, auteur: int, texte: str, sujet: str | None, ticket_id: int | None,
                  equipe: bool) -> tuple[dict, bool]:
    """Pose un message et rend (conversation, message neuf). Écrire dans une
    conversation fermée la rouvre."""
    await init()
    texte = _texte_valide(texte)
    sujet = " ".join(propre(sujet, SUJET_MAX).split())
    async with _verrou(uid):
        ticket = await _choisir(uid, ticket_id, sujet, SUJET_EQUIPE if equipe else SUJET_PERSONNE)
        maintenant = _maintenant()
        if ticket:
            dernier = await execute_query(
                "SELECT message, is_admin, created_at FROM admin_ticket_messages WHERE ticket_id = ? "
                "ORDER BY id DESC LIMIT 1", (ticket["id"],))
            limite = (datetime.now(timezone.utc) - DOUBLE_APPUI).isoformat()
            if (dernier and dernier[0]["message"] == texte and bool(dernier[0]["is_admin"]) == equipe
                    and dernier[0]["created_at"] >= limite):
                return ticket, False
        else:
            await execute_write(
                "INSERT INTO admin_tickets (user_id, subject, status, created_at, updated_at, lu_personne) "
                "VALUES (?, ?, 'open', ?, ?, 0)",
                (uid, sujet or (SUJET_EQUIPE if equipe else SUJET_PERSONNE), maintenant, maintenant))
            ticket = (await execute_query(
                "SELECT * FROM admin_tickets WHERE user_id = ? AND created_at = ? ORDER BY id DESC LIMIT 1",
                (uid, maintenant)))[0]
        await execute_write(
            "INSERT INTO admin_ticket_messages (ticket_id, user_id, message, is_admin, created_at) "
            "VALUES (?, ?, ?, ?, ?)", (ticket["id"], auteur, texte, 1 if equipe else 0, maintenant))
        await execute_write("UPDATE admin_tickets SET status = 'open', updated_at = ? WHERE id = ?",
                            (maintenant, ticket["id"]))
    return ticket, True


async def _un_fil(ticket_id: int) -> dict:
    return (await _fils(await execute_query("SELECT * FROM admin_tickets WHERE id = ?", (ticket_id,))))[0]


# ── Côté personne ────────────────────────────────────────────────────────────

async def ecrire_a_l_equipe(personne: dict, texte: str, sujet: str | None = None,
                            ticket_id: int | None = None) -> dict:
    """Un message de la personne ; l'équipe est prévenue une fois par échange,
    pas à chaque ligne. Rend la conversation à jour."""
    uid = int(personne["id"])
    hier = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
    n = await execute_query(
        "SELECT COUNT(*) AS n FROM admin_ticket_messages WHERE user_id = ? AND is_admin = 0 AND created_at > ?",
        (uid, hier))
    if n and int(n[0]["n"] or 0) >= MESSAGES_PAR_JOUR:
        raise Refus(429, f"Vous avez envoyé {MESSAGES_PAR_JOUR} messages en un jour. L'équipe les lira : "
                         "revenez demain pour la suite.")
    ticket, neuf = await _ecrire(uid, uid, texte, sujet, ticket_id, equipe=False)
    if neuf:
        await _prevenir_l_equipe(personne, ticket)
    return await _un_fil(ticket["id"])


async def _prevenir_l_equipe(personne: dict, ticket: dict) -> None:
    """La clé porte la dernière réponse de l'équipe : tant qu'elle n'a pas
    répondu, dix messages d'affilée ne font qu'une notification."""
    from ..database import create_admin_notification
    from .notifications import notifier
    try:
        uid, tid = int(personne["id"]), ticket["id"]
        r = await execute_query(
            "SELECT COALESCE(MAX(id), 0) AS dernier FROM admin_ticket_messages WHERE ticket_id = ? AND is_admin = 1",
            (tid,))
        cle = f"message:{tid}:{r[0]['dernier'] if r else 0}"
        nom = personne.get("first_name") or personne.get("username") or "Une personne"
        lien = f"/admin?section=support&compte={uid}"
        neuf = False
        for a in await execute_query("SELECT id FROM web_users WHERE is_admin = 1") or []:
            if int(a["id"]) != uid:
                neuf = await notifier(a["id"], "admin_message", f"{nom} vous écrit",
                                      f"À propos de : {ticket['subject']}", lien, cle=cle) or neuf
        if neuf:
            await create_admin_notification("new_ticket", "Nouveau message", f"{nom} : {ticket['subject']}", lien)
    except Exception as e:
        logger.warning("équipe non prévenue d'un message : %s", type(e).__name__)


async def marquer_lu(uid: int, ticket_id: int, jusqu_a: int | None = None) -> None:
    """La personne a vu la conversation, jusqu'au message `jusqu_a` s'il est
    donné : une réponse arrivée pendant sa lecture reste non lue."""
    await init()
    r = await execute_query("SELECT id FROM admin_tickets WHERE id = ? AND user_id = ?", (ticket_id, uid))
    if not r:
        raise Refus(404, "Cette conversation n'existe pas.")
    m = await execute_query("SELECT COALESCE(MAX(id), 0) AS dernier FROM admin_ticket_messages WHERE ticket_id = ?",
                            (ticket_id,))
    dernier = int(m[0]["dernier"] or 0) if m else 0
    if jusqu_a is not None:
        dernier = min(dernier, jusqu_a)
    # Seulement vers l'avant : deux onglets ne se rendent pas l'un l'autre
    # des messages déjà lus.
    await execute_write("UPDATE admin_tickets SET lu_personne = ? WHERE id = ? AND COALESCE(lu_personne, 0) < ?",
                        (dernier, ticket_id, dernier))
    # La cloche suit : l'annonce de cette réponse n'a plus rien à annoncer.
    await execute_write(
        "UPDATE user_notifications SET is_read = 1 WHERE user_id = ? AND type = 'ticket_reply' AND link IN (?, ?)",
        (uid, f"/espace/equipe/{ticket_id}", f"/support?ticket={ticket_id}"))  # la seconde : l'adresse d'avant


# ── Côté équipe ──────────────────────────────────────────────────────────────

async def ecrire_a(admin_id: int, uid: int, texte: str, sujet: str | None = None,
                   ticket_id: int | None = None) -> dict:
    """Un message de l'équipe à une personne, qui en reçoit la notification."""
    from .notifications import notifier
    if not await execute_query("SELECT id FROM web_users WHERE id = ?", (uid,)):
        raise Refus(404, "Ce compte n'existe plus.")
    ticket, neuf = await _ecrire(uid, admin_id, texte, sujet, ticket_id, equipe=True)
    if neuf:
        await notifier(uid, "ticket_reply", "L'équipe vous a écrit", f"À propos de : {ticket['subject']}",
                       f"/espace/equipe/{ticket['id']}")
    return await _un_fil(ticket["id"])


async def _qui_attend() -> dict[int, dict]:
    """Par personne, sa dernière conversation, et si elle attend une réponse :
    une conversation ouverte dont le dernier mot est le sien."""
    await init()
    tickets = await execute_query("""
        SELECT t.id, t.user_id, t.subject, t.status, m.id AS message_id, m.message, m.is_admin, m.created_at AS le
        FROM admin_tickets t
        JOIN admin_ticket_messages m
          ON m.id = (SELECT MAX(d.id) FROM admin_ticket_messages d WHERE d.ticket_id = t.id)
        ORDER BY m.id DESC
    """) or []
    gens: dict[int, dict] = {}
    for t in tickets:
        g = gens.setdefault(int(t["user_id"]), {"dernier": t, "attend": False, "ouverte": False, "conversations": 0})
        g["conversations"] += 1
        if t["status"] != "closed":
            g["ouverte"] = True
            if not t["is_admin"]:
                g["attend"] = True
    return gens


async def sans_reponse() -> int:
    """Combien de personnes attendent une réponse."""
    r = await execute_query("""
        SELECT COUNT(DISTINCT t.user_id) AS n FROM admin_tickets t
        JOIN web_users u ON u.id = t.user_id
        JOIN admin_ticket_messages m
          ON m.id = (SELECT MAX(d.id) FROM admin_ticket_messages d WHERE d.ticket_id = t.id)
        WHERE t.status = 'open' AND m.is_admin = 0
    """)
    return int(r[0]["n"] or 0) if r else 0


async def boite(cherche: str = "", filtre: str = "toutes") -> list[dict]:
    """La boîte de l'équipe : une ligne par personne, celles qui attendent
    d'abord, puis la plus récente."""
    gens = await _qui_attend()
    fiches = {int(u["id"]): u for u in await execute_query("""
        SELECT id, username, first_name, email, last_active, last_login, is_active,
               suspendu_le, suspendu_jusqu_au
        FROM web_users WHERE id IN (SELECT user_id FROM admin_tickets)
    """) or []}
    mot = cherche.strip().lower()
    trouves: set[int] | None = None
    if mot:
        # Les sujets et les messages se cherchent en base, les noms ici.
        motif = f"%{mot.replace('!', '!!').replace('%', '!%').replace('_', '!_')}%"
        r = await execute_query("""
            SELECT DISTINCT t.user_id FROM admin_tickets t
            LEFT JOIN admin_ticket_messages m ON m.ticket_id = t.id
            WHERE LOWER(t.subject) LIKE ? ESCAPE '!' OR LOWER(m.message) LIKE ? ESCAPE '!'
        """, (motif, motif)) or []
        trouves = {int(x["user_id"]) for x in r}
        trouves |= {uid for uid, u in fiches.items()
                    if any(mot in str(u.get(c) or "").lower() for c in ("username", "first_name", "email"))}
    lignes = []
    for uid, g in gens.items():
        u, d = fiches.get(uid), g["dernier"]
        if not u or (trouves is not None and uid not in trouves) or (filtre == "sans_reponse" and not g["attend"]):
            continue
        lignes.append({
            "user_id": uid, "prenom": u.get("first_name") or u.get("username"), "pseudo": u.get("username"),
            "email": u.get("email"), "vu_le": u.get("last_active") or u.get("last_login"),
            "attend": g["attend"], "etat": "ouverte" if g["ouverte"] else "fermee",
            "id": d["id"], "sujet": d["subject"],
            "dernier": {"de": "equipe" if d["is_admin"] else "personne", "texte": (d["message"] or "")[:160], "le": d["le"]},
            "_u": u,
        })
    lignes.sort(key=lambda c: c["dernier"]["le"], reverse=True)
    lignes.sort(key=lambda c: not c["attend"])
    return lignes


async def regler(uid: int) -> None:
    """Fermer tout ce qui est ouvert avec cette personne."""
    await execute_write("UPDATE admin_tickets SET status = 'closed', updated_at = ? WHERE user_id = ? AND status = 'open'",
                        (_maintenant(), uid))
