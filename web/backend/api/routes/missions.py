"""
Missions & Quests API — adaptive educational system
"""
import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Optional, List

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from .. import database
from ..database import execute_query, execute_write
from ..temps import aujourdhui_paris, jour_paris
from .auth import get_current_user

router = APIRouter()
logger = logging.getLogger(__name__)

# ─── Mission Definitions ──────────────────────────────────────────────────────

MISSIONS = [
    # ── Débutant ──────────────────────────────────────────────────────────────
    {
        "id": "first_login",
        "title": "Premier pas",
        "description": "Vous êtes entré : c’est déjà fait.",
        "icon": "👋",
        "xp": 50,
        "category": "onboarding",
        "level": "beginner",
        "target": 1,
        "action": "login",
        "badge": "first_step",
    },
    {
        "id": "complete_lesson_1",
        "title": "Première leçon",
        "description": "Finissez une leçon, celle que vous voulez.",
        "icon": "📚",
        "xp": 100,
        "category": "learn",
        "level": "beginner",
        "target": 1,
        "action": "lesson_complete",
        "badge": None,
    },
    {
        "id": "complete_3_lessons",
        "title": "Trois leçons",
        "description": "Finissez trois leçons, dans l’ordre qui vous plaît.",
        "icon": "🎓",
        "xp": 250,
        "category": "learn",
        "level": "beginner",
        "target": 3,
        "action": "lesson_complete",
        "badge": "diligent_student",
    },
    {
        "id": "first_quiz",
        "title": "Premier test réussi",
        "description": "Testez-vous après une leçon, avec une erreur au plus.",
        "icon": "✅",
        "xp": 150,
        "category": "learn",
        "level": "beginner",
        "target": 1,
        "action": "quiz_pass",
        "badge": None,
    },
    {
        "id": "first_analysis",
        "title": "Première analyse",
        "description": "Ouvrez la page d’un actif et lisez où il en est.",
        "icon": "📈",
        "xp": 100,
        "category": "analysis",
        "level": "beginner",
        "target": 1,
        "action": "analysis_open",
        "badge": None,
    },
    {
        "id": "first_scanner",
        "title": "Un marché au scanner",
        "description": "Passez tout un marché en revue, d’un seul geste.",
        "icon": "🔍",
        "xp": 100,
        "category": "scanner",
        "level": "beginner",
        "target": 1,
        "action": "scanner_run",
        "badge": None,
    },
    {
        "id": "first_ai_chat",
        "title": "Une question à Nord",
        "description": "Demandez-lui un mot que vous ne comprenez pas.",
        "icon": "🤖",
        "xp": 75,
        "category": "ai",
        "level": "beginner",
        "target": 1,
        "action": "ai_chat",
        "badge": None,
    },
    # ── Intermédiaire ─────────────────────────────────────────────────────────
    {
        "id": "complete_10_lessons",
        "title": "Dix leçons",
        "description": "Finissez dix leçons : vous aurez fait le tour des bases.",
        "icon": "🏆",
        "xp": 500,
        "category": "learn",
        "level": "intermediate",
        "target": 10,
        "action": "lesson_complete",
        "badge": "training_complete",
    },
    {
        "id": "streak_7",
        "title": "Sept jours de suite",
        "description": "Revenez sept jours d’affilée, même cinq minutes.",
        "icon": "🔥",
        "xp": 300,
        "category": "streak",
        "level": "intermediate",
        "target": 7,
        "action": "daily_login",
        "badge": "streak_7",
    },
    {
        "id": "first_wallet_position",
        "title": "Premier achat fictif",
        "description": "Achetez un actif avec l’argent fictif du site.",
        "icon": "💼",
        "xp": 200,
        "category": "wallet",
        "level": "intermediate",
        "target": 1,
        "action": "position_open",
        "badge": None,
    },
]

# ── Missions quotidiennes — se réinitialisent chaque jour (UTC) ──────────────
DAILY_MISSIONS = [
    {
        "id": "daily_analysis",
        "title": "L’analyse du jour",
        "description": "Lisez l’analyse d’un actif, aujourd’hui.",
        "icon": "📊",
        "xp": 25,
        "category": "daily",
        "level": "beginner",
        "target": 1,
        "action": "analysis_open",
        "badge": None,
        "daily": True,
    },
    {
        "id": "daily_lesson",
        "title": "La leçon du jour",
        "description": "Finissez une nouvelle leçon, aujourd’hui.",
        "icon": "📖",
        "xp": 40,
        "category": "daily",
        "level": "beginner",
        "target": 1,
        "action": "lesson_complete",
        "badge": None,
        "daily": True,
    },
    {
        "id": "daily_scan",
        "title": "Le scanner du jour",
        "description": "Passez un marché en revue, aujourd’hui.",
        "icon": "🔎",
        "xp": 20,
        "category": "daily",
        "level": "beginner",
        "target": 1,
        "action": "scanner_run",
        "badge": None,
        "daily": True,
    },
]

ALL_MISSIONS = MISSIONS + DAILY_MISSIONS

BADGES = {
    "first_step": {"icon": "🌟", "name": "Premier pas", "color": "#638CFF"},
    "diligent_student": {"icon": "📖", "name": "Trois leçons", "color": "#00D4AA"},
    "training_complete": {"icon": "🏆", "name": "Dix leçons", "color": "#FFD700"},
    "streak_7": {"icon": "🔥", "name": "7 jours de suite", "color": "#FF4757"},
}

XP_PER_LEVEL = 500


def _xp_to_level(xp: int) -> int:
    return max(1, xp // XP_PER_LEVEL + 1)


# ─── Helpers ──────────────────────────────────────────────────────────────────

async def _get_or_create_progress(user_id: int) -> dict:
    rows = await execute_query(
        "SELECT * FROM user_progress WHERE user_id = ?", (user_id,)
    )
    if rows:
        r = rows[0]
        return {
            "user_id": r["user_id"],
            "xp": r["xp"],
            "level": r["level"],
            "badges": json.loads(r["badges"]),
            "streak_days": r["streak_days"],
            "last_activity_date": r["last_activity_date"],
        }
    now = datetime.now(timezone.utc).isoformat()
    # ON CONFLICT DO NOTHING : deux appels concurrents pour un utilisateur qui
    # n'a pas encore de ligne passent tous les deux le SELECT ci-dessus, et le
    # second faisait remonter une IntegrityError en 500. Cela arrive dès qu'un
    # utilisateur a deux onglets ouverts. Supporté par SQLite (3.24+) et par
    # PostgreSQL ; _to_pg ne réécrit que les « ? », la clause passe telle quelle.
    await execute_write(
        "INSERT INTO user_progress (user_id, xp, level, badges, streak_days, updated_at) "
        "VALUES (?, 0, 1, '[]', 0, ?) ON CONFLICT (user_id) DO NOTHING",
        (user_id, now),
    )
    return {"user_id": user_id, "xp": 0, "level": 1, "badges": [], "streak_days": 0, "last_activity_date": None}


async def _get_user_missions(user_id: int) -> List[dict]:
    rows = await execute_query(
        "SELECT * FROM user_missions WHERE user_id = ?", (user_id,)
    )
    return [dict(r) for r in rows]


def _completed_today(um: Optional[dict], today: str) -> bool:
    """True if this user-mission row was completed today (à Paris)."""
    if not um or um.get("status") != "completed" or not um.get("completed_at"):
        return False
    j = jour_paris(um["completed_at"])
    return bool(j) and j.isoformat() == today


# ─── Routes ───────────────────────────────────────────────────────────────────

@router.get("/missions")
async def list_missions(current_user: dict = Depends(get_current_user)):
    user_id = current_user["id"]
    today = aujourdhui_paris().isoformat()
    user_mission_rows = await _get_user_missions(user_id)
    user_map = {r["mission_id"]: r for r in user_mission_rows}

    result = []
    for m in ALL_MISSIONS:
        um = user_map.get(m["id"])
        # A daily mission completed on a previous day resets to not_started
        if m.get("daily") and um and um.get("status") == "completed" and not _completed_today(um, today):
            um = None
        result.append({
            **m,
            "status": um["status"] if um else "not_started",
            "progress": um["progress"] if um else 0,
            "completed_at": um["completed_at"] if um else None,
        })

    return {"missions": result}


@router.get("/progress")
async def get_progress(current_user: dict = Depends(get_current_user)):
    user_id = current_user["id"]
    progress = await _get_or_create_progress(user_id)
    # LA BARRE DU NIVEAU EN COURS, ET SEULEMENT ELLE. Le total à atteindre
    # (niveau × 500) était comparé aux points gagnés DANS le niveau : au
    # niveau 2, 100 points sur 500 s'affichaient « 100 sur 1 000 », et la
    # progression paraissait de plus en plus lente à chaque niveau.
    debut_niveau = (progress["level"] - 1) * XP_PER_LEVEL
    return {
        **progress,
        "xp_for_next_level": XP_PER_LEVEL,
        "xp_in_current_level": max(0, min(XP_PER_LEVEL, progress["xp"] - debut_niveau)),
        "badges_detail": [BADGES.get(b) for b in progress["badges"] if b in BADGES],
    }


# Les gestes que le navigateur peut signaler. La valeur n'est plus libre :
# « value: 1000 » réussissait d'un coup toutes les missions d'une action.
ACTIONS_CLIENT = {m["action"] for m in MISSIONS}


# Où mène chaque mission du jour.
_LIEN_DU_JOUR = {"daily_analysis": "/analysis", "daily_lesson": "/learn", "daily_scan": "/scanner"}


@router.get("/aujourdhui")
async def aujourdhui(current_user: dict = Depends(get_current_user)):
    """L'encart « Aujourd'hui » de l'accueil : la série de jours d'affilée,
    les sept derniers jours, les trois missions du jour et le niveau.

    La série affichée est celle qui tient ENCORE : venue hier ou aujourd'hui,
    elle continue ; sinon elle est retombée à zéro, même si la base garde
    l'ancien compte jusqu'à la prochaine visite."""
    user_id = current_user["id"]
    progress = await _get_or_create_progress(user_id)
    today = aujourdhui_paris()
    last = progress.get("last_activity_date")
    serie = progress["streak_days"] or 0
    try:
        ecart = (today - datetime.fromisoformat(last).date()).days if last else None
    except ValueError:
        ecart = None
    if ecart is None or ecart > 1:
        serie = 0

    # Les jours venus : le journal des gestes, et à défaut la série elle-même.
    venus: set[str] = set()
    try:
        from ..services import evenements
        await evenements.init()
        debut = (today - timedelta(days=6)).isoformat()
        rows = await execute_query("SELECT DISTINCT jour FROM evenements WHERE user_id = ? AND jour >= ?",
                                   (user_id, debut)) or []
        venus = {r["jour"] for r in rows}
    except Exception:
        pass
    if serie and last:
        fin = datetime.fromisoformat(last).date()
        venus |= {(fin - timedelta(days=k)).isoformat() for k in range(min(serie, 7))}
    semaine = []
    for k in range(6, -1, -1):
        j = today - timedelta(days=k)
        semaine.append({"jour": j.isoformat(), "venu": j.isoformat() in venus, "aujourdhui": k == 0})

    user_map = {r["mission_id"]: r for r in await _get_user_missions(user_id)}
    du_jour = []
    for m in DAILY_MISSIONS:
        fait = _completed_today(user_map.get(m["id"]), today.isoformat())
        du_jour.append({"id": m["id"], "title": m["title"], "description": m["description"],
                        "xp": m["xp"], "fait": fait, "lien": _LIEN_DU_JOUR.get(m["id"], "/learn/missions")})

    # La prochaine analyse : le favori le plus récent, sinon Apple.
    fav = await execute_query("SELECT symbol FROM web_favorites WHERE user_id = ? ORDER BY id DESC LIMIT 1", (user_id,))
    symbole = fav[0]["symbol"] if fav else "AAPL"
    for m in du_jour:
        if m["id"] == "daily_analysis":
            m["lien"] = f"/analysis?symbol={symbole}"

    debut_niveau = (progress["level"] - 1) * XP_PER_LEVEL
    return {
        "serie": serie,
        "semaine": semaine,
        "missions": du_jour,
        "niveau": progress["level"],
        "xp_niveau": max(0, min(XP_PER_LEVEL, progress["xp"] - debut_niveau)),
        "xp_par_niveau": XP_PER_LEVEL,
    }


class ProgressAction(BaseModel):
    action: str  # e.g. "lesson_complete", "quiz_pass", "scanner_run"
    value: int = 1  # toujours ramené à 1 : un geste compte pour un


async def _poser_mission(sql: str, params: tuple) -> bool:
    """Vrai si la ligne a été posée. Deux appareils ouverts au même instant envoient
    la même visite : la seconde écriture n'a plus rien à faire, et ne rapporte rien.
    Avant, elle échouait (erreur 500), ou comptait les points deux fois."""
    from .wallet import transaction
    async with transaction() as tx:
        return await tx.ecrire(sql, params) > 0


async def cocher(user: dict, action: str) -> None:
    """Une mission que le serveur valide lui-même : l’achat fictif, la question à Nord.

    Une seule lecture quand elle est déjà faite, et jamais d’erreur pour le geste qui l’a déclenchée :
    on n’annule pas un achat parce qu’une petite croix n’a pas pu être posée."""
    try:
        voulues = {m["id"] for m in MISSIONS if m["action"] == action}
        faites = {r["mission_id"] for r in await _get_user_missions(user["id"]) if r["status"] == "completed"}
        if voulues - faites:
            await record_action(ProgressAction(action=action), user)
    except Exception as e:
        logger.warning("Mission « %s » non cochée (%s)", action, type(e).__name__)


@router.post("/progress/action")
async def record_action(body: ProgressAction, current_user: dict = Depends(get_current_user)):
    if body.action not in ACTIONS_CLIENT:
        raise HTTPException(status_code=400, detail="Action inconnue.")
    body.value = 1
    user_id = current_user["id"]
    # Le même signal alimente le journal des gestes (la mesure des retours).
    from ..services import evenements
    await evenements.noter(user_id, evenements.PAR_ACTION.get(body.action, ""))
    now = datetime.now(timezone.utc).isoformat()
    today = aujourdhui_paris().isoformat()

    progress = await _get_or_create_progress(user_id)
    user_missions = await _get_user_missions(user_id)
    user_map = {r["mission_id"]: r for r in user_missions}

    # LA SÉRIE AVANT LES MISSIONS. La mission « 7 jours consécutifs » ajoutait
    # +1 à chaque connexion quotidienne, même espacées d'un mois : elle
    # comptait des visites, pas une série. Sa progression est maintenant la
    # série elle-même, qui retombe à 1 après un jour manqué.
    streak = progress["streak_days"]
    last_date = progress.get("last_activity_date")
    if body.action == "daily_login":
        if last_date == today:
            pass  # already counted today
        elif last_date and (datetime.fromisoformat(today) - datetime.fromisoformat(last_date)).days == 1:
            streak += 1
        else:
            streak = 1
        progress["last_activity_date"] = today
        progress["streak_days"] = streak

    xp_gained = 0
    completed = []
    new_badges = []

    for m in ALL_MISSIONS:
        if m["action"] != body.action:
            continue

        um = user_map.get(m["id"])
        if um and um["status"] == "completed":
            # Daily missions can be re-completed once per day
            if not (m.get("daily") and not _completed_today(um, today)):
                continue
            um = {**um, "progress": 0}

        if m.get("category") == "streak":
            current_progress = streak
        else:
            current_progress = (um["progress"] if um else 0) + body.value
        if current_progress >= m["target"]:
            # Complete the mission
            if um:
                posee = await _poser_mission(
                    "UPDATE user_missions SET status='completed', progress=?, completed_at=?, xp_earned=? "
                    "WHERE user_id=? AND mission_id=? AND COALESCE(completed_at, '') = ?",
                    (m["target"], now, m["xp"], user_id, m["id"], um.get("completed_at") or ""),
                )
            else:
                posee = await _poser_mission(
                    "INSERT INTO user_missions (user_id, mission_id, status, progress, completed_at, xp_earned, created_at) "
                    "VALUES (?,?,?,?,?,?,?) ON CONFLICT (user_id, mission_id) DO NOTHING",
                    (user_id, m["id"], "completed", m["target"], now, m["xp"], now),
                )
            if not posee:
                continue
            xp_gained += m["xp"]
            completed.append(m["id"])
            if m.get("badge"):
                badges = progress["badges"]
                if m["badge"] not in badges:
                    badges.append(m["badge"])
                    new_badges.append(m["badge"])
                    progress["badges"] = badges
        else:
            # Update progress
            if um:
                await execute_write(
                    "UPDATE user_missions SET status='active', progress=? WHERE user_id=? AND mission_id=?",
                    (current_progress, user_id, m["id"]),
                )
            else:
                await _poser_mission(
                    "INSERT INTO user_missions (user_id, mission_id, status, progress, created_at) "
                    "VALUES (?,?,?,?,?) ON CONFLICT (user_id, mission_id) DO NOTHING",
                    (user_id, m["id"], "active", current_progress, now),
                )

    # LES POINTS S'AJOUTENT EN BASE, pas en mémoire. Deux gestes au même
    # instant (une analyse pendant le signal de visite) lisaient le même total
    # et le second écrivait le sien par-dessus : des points disparaissaient.
    await execute_write(
        "UPDATE user_progress SET xp = xp + ?, streak_days=?, last_activity_date=?, updated_at=? WHERE user_id=?",
        (xp_gained, streak, progress.get("last_activity_date"), now, user_id),
    )
    frais = await execute_query("SELECT xp, badges FROM user_progress WHERE user_id = ?", (user_id,))
    new_xp = int(frais[0]["xp"]) if frais else progress["xp"] + xp_gained
    new_level = _xp_to_level(new_xp)
    try:
        badges_base = set(json.loads(frais[0]["badges"])) if frais else set()
    except (TypeError, ValueError):
        badges_base = set()
    tous_badges = sorted(badges_base | set(progress["badges"]))
    await execute_write("UPDATE user_progress SET level=?, badges=? WHERE user_id=?",
                        (new_level, json.dumps(tous_badges), user_id))

    return {
        "xp_gained": xp_gained,
        "missions_completed": completed,
        "new_badges": [BADGES.get(b) for b in new_badges if b in BADGES],
        "new_xp": new_xp,
        "new_level": new_level,
        # Pour le message de réussite : le titre lisible, pas l'identifiant,
        # et le passage de niveau que le client ne peut pas déduire seul.
        "mission_titles": [m["title"] for m in ALL_MISSIONS if m["id"] in completed],
        "level_up": new_level > _xp_to_level(new_xp - xp_gained),
    }


# ─── Lesson progress ──────────────────────────────────────────────────────────
#
# Which lessons a user has finished used to live in localStorage under
# "tdb_learn_progress". Everything else about their learning — XP, level,
# badges, streak — was already on the server, so the one part that was not was
# the part that says where they are in the course. Open the site on a phone
# after working through six lessons on a laptop and the course starts again
# from zero, having also silently re-awarded nothing, because the missions that
# did fire were recorded server-side. Half-persisted progress is worse than
# none: it looks like data loss to the user and it is.
#
# A lesson_key is "moduleId/lessonId". The frontend owns the catalogue, so the
# server stores keys without validating them against a list it would then have
# to keep in sync — a stale key costs one orphan row, a duplicated catalogue
# costs a permanent divergence.


# LA LEÇON COURTE N'EST PAS LA LEÇON ENTIÈRE. L'espace apprend l'essentiel en
# trois minutes ; la page /lecon/N en donne douze de plus. Une seule ligne
# « leçon faite » servait aux deux : après l'essentiel, la page entière se
# disait « Terminée » alors que personne ne l'avait ouverte. Et une seule note
# mélangeait les trois questions de l'une et les cinq de l'autre.
#
#   completed_at : la première fois, quelle que soit la version (l'étape du
#                  parcours, la mission, la série : une leçon compte une fois) ;
#   entiere_le   : la leçon entière a été lue ;
#   note_courte  : la meilleure note aux questions de la leçon courte ;
#   quiz_score   : la meilleure note aux questions de la leçon entière.

# Une seule erreur : deux bonnes réponses sur trois, ou quatre sur cinq.
REUSSI = 66

_pretes: set[str] = set()


async def _colonnes_lecons() -> None:
    """Les deux colonnes, pour une base d'avant. Une seule fois par base."""
    ou = "pg" if database.USE_POSTGRES else str(database.DATABASE_PATH)
    if ou in _pretes:
        return
    from .wallet import transaction
    try:
        async with transaction() as tx:
            await tx.ecrire("ALTER TABLE user_lessons ADD COLUMN note_courte INTEGER")
            await tx.ecrire("ALTER TABLE user_lessons ADD COLUMN entiere_le TEXT")
            # Les colonnes viennent de naître : jusqu'ici, finir une leçon voulait
            # dire la leçon entière. Personne ne perd son « Terminée ».
            await tx.ecrire("UPDATE user_lessons SET entiere_le = completed_at")
    except Exception as e:
        # Elles existent déjà : une lecture le dit, et toute autre panne remonte.
        logger.debug("Colonnes des leçons : %s", type(e).__name__)
        await execute_query("SELECT note_courte, entiere_le FROM user_lessons WHERE user_id = ?", (0,))
    _pretes.add(ou)


class LessonDone(BaseModel):
    # En pour cent. Absente quand les questions n'ont pas été faites.
    quiz_score: Optional[int] = Field(default=None, ge=0, le=100)
    note_courte: Optional[int] = Field(default=None, ge=0, le=100)
    # Sans réponse (une page ouverte avant cette version) : une note aux
    # questions de la leçon entière dit qu'elle a été lue.
    entiere: Optional[bool] = None


class LessonImport(BaseModel):
    """One-off migration of whatever a browser still holds locally."""
    completed: List[str] = []
    quiz_scores: dict = {}


_CHAMPS_LECON = ("quiz_score", "note_courte", "completed_at", "entiere_le")


@router.get("/lessons")
async def get_lessons(current_user: dict = Depends(get_current_user)):
    await _colonnes_lecons()
    rows = await execute_query(
        f"SELECT lesson_key, {', '.join(_CHAMPS_LECON)} FROM user_lessons WHERE user_id=?",
        (current_user["id"],),
    )
    return {"lessons": {r["lesson_key"]: {c: r[c] for c in _CHAMPS_LECON} for r in rows}}


@router.post("/lessons/{module_id}/{lesson_id}")
async def complete_lesson(
    module_id: str,
    lesson_id: str,
    body: LessonDone,
    current_user: dict = Depends(get_current_user),
):
    """Une leçon lue, en court ou en entier, avec ses notes, et les points qui vont avec.

    La même leçon ne compte qu'une fois pour les missions, lue en court puis en
    entier. Les notes gardent la meilleure des tentatives. Un test réussi coche
    sa mission même sur une leçon déjà lue : on lit d'abord, on se teste après,
    et la mission « premier test » ne se cochait donc jamais.
    """
    await _colonnes_lecons()
    user_id = current_user["id"]
    key = f"{module_id}/{lesson_id}"
    now = datetime.now(timezone.utc).isoformat()
    # Seule la série a deux versions ; les autres leçons n'existent qu'en entier.
    entiere = module_id != "serie" or (body.entiere if body.entiere is not None else body.quiz_score is not None)

    neuve = await _poser_mission(
        "INSERT INTO user_lessons (user_id, lesson_key, quiz_score, note_courte, completed_at, entiere_le) "
        "VALUES (?,?,?,?,?,?) ON CONFLICT (user_id, lesson_key) DO NOTHING",
        (user_id, key, body.quiz_score, body.note_courte, now, now if entiere else None),
    )
    if not neuve:
        # En une seule écriture, sans relire : deux envois ensemble gardent la meilleure note.
        # -1 veut dire « pas de note » : une relecture n'efface rien.
        quiz, courte = (-1 if v is None else v for v in (body.quiz_score, body.note_courte))
        garder = "CASE WHEN COALESCE({0}, -1) < CAST(? AS INTEGER) THEN CAST(? AS INTEGER) ELSE {0} END"
        await execute_write(
            f"UPDATE user_lessons SET quiz_score = {garder.format('quiz_score')}, "
            f"note_courte = {garder.format('note_courte')}, entiere_le = COALESCE(entiere_le, CAST(? AS TEXT)) "
            "WHERE user_id = ? AND lesson_key = ?",
            (quiz, quiz, courte, courte, now if entiere else None, user_id, key),
        )

    # The missions engine is the single source of XP, so a first completion
    # goes through it rather than touching user_progress here.
    recompenses = []
    if neuve:
        recompenses.append(await record_action(ProgressAction(action="lesson_complete"), current_user))
    if any(v is not None and v >= REUSSI for v in (body.quiz_score, body.note_courte)):
        recompenses.append(await record_action(ProgressAction(action="quiz_pass"), current_user))
    gagne = dict(recompenses[-1]) if recompenses else {}
    for champ in ("missions_completed", "new_badges", "mission_titles"):
        gagne[champ] = [x for r in recompenses for x in r[champ]]
    gagne["xp_gained"] = sum(r["xp_gained"] for r in recompenses)
    gagne["level_up"] = any(r["level_up"] for r in recompenses)

    lignes = await execute_query(
        f"SELECT {', '.join(_CHAMPS_LECON)} FROM user_lessons WHERE user_id=? AND lesson_key=?", (user_id, key))
    return {"already_completed": not neuve, **(lignes[0] if lignes else {}), **gagne}


@router.post("/lessons/import")
async def import_lessons(
    body: LessonImport,
    current_user: dict = Depends(get_current_user),
):
    """Adopt a browser's local progress, once.

    Silent about XP on purpose. These lessons were finished before the server
    tracked them; the missions they triggered were already recorded at the
    time, so replaying them through the missions engine would pay twice for
    the same work. This only restores the map of where the user got to.
    """
    await _colonnes_lecons()
    user_id = current_user["id"]
    now = datetime.now(timezone.utc).isoformat()

    existing = await execute_query(
        "SELECT lesson_key FROM user_lessons WHERE user_id=?", (user_id,)
    )
    known = {r["lesson_key"] for r in existing}

    added = 0
    for key in body.completed[:500]:
        if not isinstance(key, str) or "/" not in key or key in known:
            continue
        raw = body.quiz_scores.get(key)
        score = int(raw) if isinstance(raw, (int, float)) else None
        if score is not None:
            score = max(0, min(100, score))
        await execute_write(
            "INSERT INTO user_lessons (user_id, lesson_key, quiz_score, completed_at, entiere_le) VALUES (?,?,?,?,?) "
            "ON CONFLICT (user_id, lesson_key) DO NOTHING",
            (user_id, key, score, now, now),
        )
        known.add(key)
        added += 1

    return {"imported": added}
