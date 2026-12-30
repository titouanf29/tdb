"""L'espace d'une personne : tout ce qu'il faut à la façade, en un appel.

La façade ouvrait son premier écran avec un compte d'exemple. Le vrai demandait
une dizaine d'appels (compte, réglages, profil, portefeuille, favoris, alertes,
leçons, stratégies, messages), donc dix attentes sur un téléphone.

TROIS RÈGLES.

  · LA VÉRITÉ RESTE OÙ ELLE EST. Le niveau vit dans `web_users`, le rythme dans
    les réglages, les mondes dans le profil, les avis dans les notifications :
    ici on traduit, on ne recopie pas. Les autres pages lisent les mêmes tables.
    Seul ce qui n'existe nulle part ailleurs (la taille du texte, le foulard de
    Nord, le rangement de l'accueil…) a sa table, `espace_reglages`.
  · UNE PARTIE QUI TOMBE N'EMPORTE PAS LES AUTRES. Chacune est lue à part ; en
    échec, elle vaut null et son nom part dans `manque`.
  · L'ARGENT PASSE PAR wallet.py. Mêmes frais, mêmes limites, mêmes écritures que
    les routes du portefeuille. Ici, on regroupe et on parle en euros.
"""
from __future__ import annotations

import asyncio
import json
import logging
import math
import re
import time
from bisect import bisect_right
from datetime import date, datetime, timedelta, timezone
from datetime import time as heure
from typing import Any, Literal, Optional
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from slowapi import Limiter

from ..database import USE_POSTGRES, execute_query, execute_write
from ..limite import cle_client
from ..temps import PARIS, aujourdhui_paris, instant_lu, jour_paris
from . import _contrats, _prices
from . import wallet as W
from ._fr import prix_fr
from ._frais import frais_de, taxe_rendue, taxe_sur
from ._seances import horaire_de, jour_du_cours
from .auth import Refus, get_current_user, prenom_net
from .premium import get_user_limits, is_user_premium

logger = logging.getLogger(__name__)
router = APIRouter()
limiter = Limiter(key_func=cle_client)

_pret = False


async def init() -> None:
    global _pret
    if _pret:
        return
    cle = "SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    tables = (
        """CREATE TABLE IF NOT EXISTS espace_reglages (
            user_id INTEGER PRIMARY KEY, reglages TEXT NOT NULL, maj TEXT NOT NULL)""",
        f"""CREATE TABLE IF NOT EXISTS espace_notes (
            id {cle}, user_id INTEGER NOT NULL, sujet TEXT NOT NULL, texte TEXT NOT NULL, cree_le TEXT NOT NULL,
            symbole TEXT)""",
        "CREATE INDEX IF NOT EXISTS idx_espace_notes_user ON espace_notes (user_id)",
        # Un ordre déjà passé, sous la clé choisie par la page : après une
        # coupure, la page renvoie le même ordre sans risquer d'acheter deux fois.
        """CREATE TABLE IF NOT EXISTS espace_ordres (
            user_id INTEGER NOT NULL, cle TEXT NOT NULL, reponse TEXT NOT NULL, cree_le TEXT NOT NULL,
            PRIMARY KEY (user_id, cle))""",
    )
    for sql in tables:
        try:
            await execute_write(sql)
        except Exception:
            # Sous PostgreSQL, deux premières requêtes ensemble peuvent se gêner,
            # malgré IF NOT EXISTS. À la seconde lecture, la table est là.
            await asyncio.sleep(0.05)
            await execute_write(sql)
    _pret = True


def _maintenant() -> str:
    return datetime.now(timezone.utc).isoformat()


# ── Les réglages de l'espace ─────────────────────────────────────────────────

REGLAGES_MAX = 48 * 1024  # au-delà, le dernier envoi d'une page qui se ferme ne part plus (64 Ko)
_BLOCS = ("veille", "jeu", "scanner", "route", "actifs", "horaires", "semaine", "mot", "missions", "presse", "bouge",
          "rythme", "regle", "journal", "alertes", "instant")
_MONDES = ("crypto", "europe", "usa", "or", "devises")
# ce que chacun peut se choisir dans « Mon espace » (facade/espace/gouts.js, PERMIS) : la page qui s'ouvre, les leçons
# par semaine, le montant, le stop et l'objectif proposés, et si Nord commente. Ce qui n'y est pas vaut l'habitude.
_GOUTS = {"page": ("marches", "nord", "apprendre", "jouer"), "lecons": (1, 3, 5), "mise": (100, 250, 500, 1000),
          "stop": (1, 2, 3), "but": (1, 2, 3), "nord": ("parle", "calme")}
_MOT = re.compile(r"[a-z]{1,20}")
_HEX = re.compile(r"#[0-9A-Fa-f]{6}")
_QUESTIONS = 60  # la question du jour : deux mois de réponses suffisent à la semaine montrée et à « déjà vue »


def defauts() -> dict:
    return {
        "v": 1, "taille": 100, "vue": "", "couleur": None, "foulard": None, "blocs": None,
        "larges": {}, "graphe": None, "marche": None, "motJour": None, "rappels": [], "encours": None, "vus": {},
        "seances": {"n": 0, "tout": 0, "frais": 0}, "jeu": {"n": 0, "l": [], "cours": None},
        "atelier": {"brouillon": None, "reponses": None, "phrase": None},
        "connu": False, "regleOn": False, "profils": {}, "gouts": {}, "questions": [],
    }


def octets(v) -> int:
    return len(json.dumps(v, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))


def _texte(t: str) -> str:
    """Sans demi-caractère ni caractère nul : aucun des deux ne s'écrit en base, ni en UTF-8."""
    return "".join(c for c in t if c != "\x00" and not "\ud800" <= c <= "\udfff")


def _sain(v, niveau: int = 1):
    """Un JSON que l'on peut garder : 8 niveaux au plus, nombres finis, textes lisibles."""
    if isinstance(v, (dict, list)):
        if niveau > 8:
            raise ValueError("trop profond")
        if isinstance(v, list):
            return [_sain(x, niveau + 1) for x in v]
        return {_texte(str(k)): _sain(x, niveau + 1) for k, x in v.items()}
    if isinstance(v, str):
        return _texte(v)
    if v is None or isinstance(v, bool) or _fini(v):
        return v
    if isinstance(v, (int, float)):
        raise ValueError("nombre infini")
    raise ValueError("inconnu")


def _exiger(ok, v=None):
    if not ok:
        raise ValueError
    return v


def _entier(v, bas: int, haut: int) -> int:
    _exiger(isinstance(v, (int, float)) and not isinstance(v, bool) and v == int(v) and bas <= v <= haut)
    return int(v)


def _nombre(v):
    return _exiger(isinstance(v, (int, float)) and not isinstance(v, bool), v)


def _parmi(*valeurs):
    return lambda v: _exiger(any(v is x or (type(v) is type(x) and v == x) for x in valeurs), v)


def _court(v):
    return _exiger(isinstance(v, str) and _MOT.fullmatch(v), v)


def _encours(v):
    _exiger(isinstance(v, dict))
    return {"n": _entier(v.get("n"), 1, 200), "k": _entier(v.get("k", 0), 0, 20), "r": _entier(v.get("r", -1), -1, 20)}


def _seances(v):
    _exiger(isinstance(v, dict))
    return {"n": _entier(v.get("n", 0), 0, 10**6), "tout": _nombre(v.get("tout", 0)), "frais": _nombre(v.get("frais", 0))}


def _jeu(v):
    _exiger(isinstance(v, dict) and isinstance(v.get("l", []), list))
    cours = v.get("cours")
    if cours is not None and (not isinstance(cours, dict) or octets(cours) > 24 * 1024
                              or not isinstance(cours.get("coups") or [], list) or len(cours.get("coups") or []) > 400):
        cours = None  # la partie en cours est perdue, pas les parties finies
    return {**v, "n": _entier(v.get("n", 0), 0, 10**6), "l": v.get("l", [])[:8], "cours": cours}


def _atelier(v):
    _exiger(isinstance(v, dict) and octets(v) <= 16 * 1024)
    phrase = v.get("phrase")
    return {**v, "brouillon": v.get("brouillon"), "reponses": v.get("reponses"),
            "phrase": phrase[:500] if isinstance(phrase, str) else None}


def _gouts(v) -> dict:
    """Un goût inconnu ou faux tombe seul ; les autres restent."""
    _exiger(isinstance(v, dict))
    return {k: v[k] for k, permis in _GOUTS.items() if any(type(v.get(k)) is type(x) and v[k] == x for x in permis)}


def _questions(v) -> list:
    """Les réponses à la question du jour : [jour, 1 si juste, 0 sinon], dans l'ordre des jours.
    Une ligne fausse tombe seule ; un jour ne compte qu'une fois, avec sa première réponse."""
    _exiger(isinstance(v, list))
    jours: dict = {}
    for x in v:
        if isinstance(x, list) and len(x) == 2 and type(x[0]) is int and type(x[1]) is int \
                and 0 < x[0] < 100_000 and x[1] in (0, 1):
            jours.setdefault(x[0], x[1])
    return [[j, jours[j]] for j in sorted(jours)][-_QUESTIONS:]


def _blocs(v):
    # Un nom inconnu tombe, le rangement reste : une page plus récente que le
    # serveur ne doit pas remettre l'accueil de quelqu'un à zéro.
    _exiger(isinstance(v, list))
    return [b for b in dict.fromkeys(x for x in v if isinstance(x, str)) if b in _BLOCS]


# Le contenu de `jeu` et de `atelier` n'est contrôlé que dans sa forme : la page
# relit elle-même une partie ou un brouillon avant de s'en servir.
_REGLES = {
    "v": lambda v: 1,
    "taille": _parmi(100, 115, 130),
    "vue": _parmi("", "adaptee"),
    "couleur": _parmi(*_MONDES, "azur", "nuit", "prune", "framboise", "cacao", "olive", "ardoise"),
    # Il finit dans un attribut `style` de la page : rien d'autre qu'une couleur.
    "foulard": lambda v: _exiger(isinstance(v, str) and _HEX.fullmatch(v), v),
    "blocs": _blocs,
    "larges": lambda v: _exiger(isinstance(v, dict)) or {k: x for k, x in v.items() if k in _BLOCS and isinstance(x, bool)},
    "graphe": _court,
    "marche": _parmi(*_MONDES, "suivis"),
    "motJour": lambda v: _entier(v, 0, 10_000),
    "rappels": lambda v: _exiger(isinstance(v, list)) or [x for x in v if isinstance(x, str) and 0 < len(x) <= 40][-30:],
    "encours": _encours,
    "vus": lambda v: _exiger(isinstance(v, dict)) or dict(
        [(k, x) for k, x in v.items() if _MOT.fullmatch(k) and isinstance(x, bool)][:20]),
    "seances": _seances,
    "jeu": _jeu,
    "atelier": _atelier,
    "connu": _parmi(True, False),
    "regleOn": _parmi(True, False),
    "profils": lambda v: _exiger(isinstance(v, dict) and octets(v) <= 4 * 1024, v),
    "gouts": _gouts,
    "questions": _questions,
}


def valides(brut) -> dict:
    """Les clés connues et justes, et elles seules. Une clé absente du résultat vaut son défaut."""
    propres = {}
    for cle, v in (brut.items() if isinstance(brut, dict) else ()):
        if cle not in _REGLES or v is None:
            continue
        try:
            propres[cle] = _REGLES[cle](_sain(v))
        except (ValueError, TypeError, OverflowError):
            continue
    return propres


async def _lire_reglages(uid: int) -> tuple[dict, str | None]:
    r = await execute_query("SELECT reglages, maj FROM espace_reglages WHERE user_id = ?", (uid,))
    if not r:
        return defauts(), None
    try:
        garde = json.loads(r[0]["reglages"])
    except ValueError:
        garde = {}
    return {**defauts(), **valides(garde)}, r[0]["maj"]


async def _ecrire_reglages(uid: int, envoi: dict) -> None:
    """Seules les clés envoyées changent, même si un autre appareil écrit au même instant."""
    trop = HTTPException(status_code=413, detail="Trop de réglages à garder.")
    try:
        if octets(_sain(envoi, 0)) > REGLAGES_MAX:
            raise trop
    except (ValueError, OverflowError):
        pass  # une valeur illisible retombera sur son défaut, les autres passent
    async with W.transaction() as tx:
        await tx.ecrire("INSERT INTO espace_reglages (user_id, reglages, maj) VALUES (?, '{}', ?) "
                        "ON CONFLICT (user_id) DO NOTHING", (uid, _maintenant()))
        r = await tx.lire("SELECT reglages FROM espace_reglages WHERE user_id = ?"
                          + (" FOR UPDATE" if USE_POSTGRES else ""), (uid,))
        try:
            garde = valides(json.loads(r[0]["reglages"]))
        except ValueError:
            garde = {}
        nouveaux = valides(envoi)
        # Répondre au téléphone ne doit pas effacer la réponse donnée hier sur l'ordinateur : les deux listes se réunissent.
        if nouveaux.get("questions"):
            nouveaux["questions"] = _questions(garde.get("questions", []) + nouveaux["questions"])
        for cle in envoi:
            garde.pop(cle, None)
        garde.update(nouveaux)
        if octets(garde) > REGLAGES_MAX:
            raise trop
        await tx.ecrire("UPDATE espace_reglages SET reglages = ?, maj = ? WHERE user_id = ?",
                        (json.dumps(garde), _maintenant(), uid))


# ── Le profil et les avis, traduits ──────────────────────────────────────────

_NIVEAUX = ("beginner", "intermediate", "expert")
_RYTHMES = {"scalp": "minutes", "day": "jour", "swing": "semaines", "long": "annees"}
_STYLES = {v: k for k, v in _RYTHMES.items()}
_BUTS = ("comprendre", "tester", "suivre")
_AVIS = {"prix": "alertes", "regle": "strategie", "bilan": "bilan", "defi": "communaute"}


def _vers_marche(monde: str) -> str:
    return "matieres" if monde == "or" else monde


async def _lire_profil(user: dict) -> dict:
    from . import users as U
    s = await U._read_settings(user["id"])
    p = await U.get_profile_preferences(user)
    niveau = s.get("trading_level")
    return {
        "niveau": _NIVEAUX.index(niveau) if niveau in _NIVEAUX else None,
        "rythme": _RYTHMES.get(s.get("trading_style"), "semaines"),
        "but": p.get("goal"),
        "mondes": ["or" if m == "matieres" else m for m in p.get("markets") or []],
        "bienvenue_vue": bool(p.get("bienvenue_vue")),
    }


def _verifier_profil(profil: dict) -> None:
    """Avant d'écrire quoi que ce soit : un refus à mi-chemin laisserait un profil à moitié changé."""
    n, m = profil.get("niveau"), profil.get("mondes")
    fautes = {
        "niveau": n is not None and not (type(n) is int and 0 <= n <= 2),
        "rythme": profil.get("rythme") is not None and profil["rythme"] not in tuple(_STYLES),
        "but": profil.get("but") is not None and profil["but"] not in _BUTS,
        "mondes": m is not None and not (isinstance(m, list) and all(isinstance(x, str) and x in _MONDES for x in m)),
        "bienvenue_vue": not isinstance(profil.get("bienvenue_vue", False), (bool, type(None))),
    }
    for champ, faute in fautes.items():
        if faute:
            raise Refus(400, f"Ce choix n'existe pas ({champ}).", "profil")


async def _ecrire_profil(user: dict, profil: dict) -> None:
    from . import users as U
    uid = user["id"]
    if profil.get("niveau") is not None or profil.get("rythme") is not None:
        await U.update_user_settings(U.UpdateSettingsRequest(
            trading_level=_NIVEAUX[profil["niveau"]] if profil.get("niveau") is not None else None,
            trading_style=_STYLES[profil["rythme"]] if profil.get("rythme") is not None else None), user)
    if "niveau" in profil and profil["niveau"] is None:
        await execute_write("UPDATE web_users SET trading_level = NULL WHERE id = ?", (uid,))
    champs: dict = {}
    if profil.get("but") is not None:
        champs["goal"] = profil["but"]
    if profil.get("mondes") is not None:
        champs["markets"] = [_vers_marche(m) for m in profil["mondes"]]
    if profil.get("bienvenue_vue") is not None:
        vue = (await U.get_profile_preferences(user)).get("bienvenue_vue")
        # Déjà vue : la première date reste.
        champs["bienvenue_vue"] = (vue or _maintenant()) if profil["bienvenue_vue"] else ""
    if champs:
        await U.update_profile_preferences(U.ProfileRequest(**champs), user)
    if "but" in profil and profil["but"] is None:
        await execute_write("UPDATE user_profile SET goal = NULL WHERE user_id = ?", (uid,))


def _avis_de(prefs: dict) -> dict:
    # Un avis est « oui » dès qu'il arrive quelque part : dans le site ou sur un appareil.
    return {a: bool(prefs["categories"][c]["site"] or prefs["categories"][c]["appareil"]) for a, c in _AVIS.items()}


async def _lire_avis(uid: int) -> dict:
    from ..services import notifications as N
    return _avis_de(await N.lire_preferences(uid))


async def _ecrire_avis(uid: int, avis: dict) -> None:
    """Change ses quatre catégories, et rien d'autre : les heures calmes et le reste sont relus."""
    from ..services import notifications as N
    voulu = {a: v for a, v in avis.items() if a in _AVIS and isinstance(v, bool)}
    if not voulu:
        return
    await N.init()
    async with W.transaction() as tx:
        await tx.ecrire("INSERT INTO notif_preferences (user_id, reglages, maj) VALUES (?, ?, ?) "
                        "ON CONFLICT (user_id) DO NOTHING", (uid, json.dumps(N.normaliser(None)), _maintenant()))
        r = await tx.lire("SELECT reglages FROM notif_preferences WHERE user_id = ?"
                          + (" FOR UPDATE" if USE_POSTGRES else ""), (uid,))
        try:
            prefs = N.normaliser(json.loads(r[0]["reglages"]))
        except ValueError:
            prefs = N.normaliser(None)
        actuel = _avis_de(prefs)
        for a, v in voulu.items():
            # Inchangé, on n'y touche pas : « dans le site seulement » reste ainsi.
            if v != actuel[a]:
                prefs["categories"][_AVIS[a]] = {"site": v, "appareil": v}
        await tx.ecrire("UPDATE notif_preferences SET reglages = ?, maj = ? WHERE user_id = ?",
                        (json.dumps(prefs), _maintenant(), uid))


# ── Le portefeuille, regroupé ────────────────────────────────────────────────

ATTENTE_COURS = 8.0   # secondes : au-delà, l'écran s'ouvre sans les cours plutôt que d'attendre
FERMEES_MONTREES = 20


async def _cours(symboles) -> dict[str, dict]:
    """Les cours lisibles, ou rien. Une source muette ne fait pas tomber l'écran."""
    voulus = sorted({str(s).upper() for s in symboles})
    if not voulus:
        return {}
    try:
        lus = await asyncio.wait_for(_prices.fetch_prices(voulus), ATTENTE_COURS)
    except Exception as e:
        logger.info("espace : cours indisponibles (%s)", type(e).__name__)
        return {}
    return {s: c for s, c in lus.items() if c and _fini(c.get("price")) and c["price"] > 0}


def _fini(v) -> bool:
    try:
        return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)
    except OverflowError:
        return False  # un entier de 400 chiffres : lisible en JSON, pas comme un nombre


# Les deux lignes que l'espace sait regrouper et fermer : un achat, une vente à découvert, sans levier. Le reste garde sa page.
_LIGNES = {"LONG": W.au_comptant, "SHORT": W.a_decouvert}


def _nom(symbole: str) -> str:
    from .market import SYMBOL_NAMES
    return SYMBOL_NAMES.get(symbole, symbole)


async def _ouvertes(wid: str, uid: int, symbole: str | None = None, aussi=(), sens: str = "LONG") -> tuple[list[dict], list[dict], dict]:
    """Les positions ouvertes avec leur cours, celles que cette lecture a fermées, et les cours lus.

    Lire exécute les stops et les objectifs atteints, comme /wallet/positions."""
    rows = await execute_query(f"SELECT * FROM positions WHERE user_id = ? AND {W.OUVERTES} ORDER BY created_at, id",
                               (wid,)) or []
    if symbole:
        rows = [p for p in rows if p["symbol"] == symbole and _LIGNES[sens](p)]
    cours = await _cours([p["symbol"] for p in rows] + list(aussi))
    await W._price_positions(rows, cours)
    fermees = await W._execute_levels(wid, rows, uid)
    return [p for p in rows if p.get("status") == "open"], fermees, cours


def _cote_aujourdhui(symbole: str, maintenant: datetime | None = None, cours: dict | None = None) -> bool:
    """La variation du jour de cet actif est-elle celle d'AUJOURD'HUI ?

    Le samedi, ou le matin avant l'ouverture, la source rend encore la variation
    de la dernière séance : la compter afficherait vendredi soir comme si le
    compte avait bougé ce matin. À 9 h 05 aussi, le temps que les premiers prix
    de Paris arrivent ; et à minuit et demi, un bitcoin finit encore sa journée
    d'hier, puisqu'il change de jour à minuit, heure universelle."""
    t = maintenant or datetime.now(timezone.utc)
    return jour_du_cours(symbole, cours, t) >= t.astimezone(PARIS).date()


def _resultat_du_jour(p: dict, cours: dict, aujourdhui: date) -> float:
    """Ce que cette position a changé au compte depuis ce matin, frais compris."""
    mise, frais = float(p.get("amount") or 0), W.frais_entree(p)
    ouverte = p.get("status") == "open"
    # Ce qu'elle vaut maintenant, ou ce qu'elle a rendu en se fermant.
    vaut = (float(p.get("current_value") or 0) if ouverte
            else max(0.0, mise + float(p.get("realized_pnl") or 0) + frais))
    if jour_paris(p.get("created_at")) == aujourdhui:
        return vaut - mise - frais  # ce matin, elle était encore en espèces
    c = cours.get(str(p["symbol"]).upper())
    # Vendue ce matin sur l'ancien contrat, elle ne se compare pas au prix du nouveau.
    prix = _contrats.prix_pour(p, c)
    if not prix or not _fini(c.get("change")) or c["change"] <= -100 or not _cote_aujourdhui(p["symbol"], cours=c):
        return 0.0
    veille = prix / (1 + c["change"] / 100)
    return vaut - max(0.0, mise + W.resultat_brut(p, veille))


def _ligne(ps: list[dict]) -> dict:
    """Une ligne de l'espace. `ps` : les achats, ou les ventes à découvert, regroupés du plus ancien au plus récent.

    `simple` : un achat sans levier. `decouvert` : une vente à découvert sans levier. Ni l'un ni l'autre : un ordre
    avancé, qui se ferme sur sa page."""
    p = ps[-1]
    simple = W.au_comptant(p)
    mise = sum(float(x.get("amount") or 0) for x in ps)
    entrees = [(float(x.get("amount") or 0), float(x.get("entry_price") or 0)) for x in ps]
    titres = sum(m / e for m, e in entrees if e > 0)
    cote = all(x.get("price_available") for x in ps)
    combien = [W.titres_reels(x) for x in ps]
    ligne = {
        "symbol": p["symbol"], "nom": _nom(p["symbol"]), "ids": [x["id"] for x in ps],
        "mise": round(mise, 2),
        # Ce que l'achat a coûté en plus de la mise, dont la taxe : le gain en tient déjà compte. Puis ce que coûtera
        # l'ordre qui vend tout, dont la part fixe d'un courtier, et la taxe rendue si l'on vend aujourd'hui.
        "frais": round(sum(W.frais_entree(x) for x in ps), 2), "taxe": round(sum(float(x.get("taxe") or 0) for x in ps), 2),
        "frais_vente": W.frais_de_vente(ps),
        "frais_fixe": W.frais_de_vente([x for x in ps if not W.suit_le_montant(x)]),
        "taxe_rendue": round(sum(taxe_rendue(x) for x in ps), 2),
        # Le vrai nombre d'actions, d'onces ou de bitcoins ; null quand le taux de change manque encore.
        "quantite": None if None in combien else float(f"{sum(combien):.10g}"),
        "px": float(f"{mise / titres:.10g}") if titres > 0 else entrees[-1][1],
        "valeur": round(sum(float(x.get("current_value") or 0) for x in ps), 2) if cote else round(mise, 2),
        "gain": round(sum(float(x["unrealized_pnl"]) for x in ps), 2) if cote else None,
        "prix": p["current_price"] if cote else None,
        "jour": p.get("day_change_percent") if cote and _fini(p.get("day_change_percent")) else None,
        "stop": p.get("stop_loss"), "objectif": p.get("take_profit"),
        "sens": W.sens_de(p), "levier": int(p.get("leverage") or 1),
        "produit": p.get("instrument") or "cfd", "simple": simple, "decouvert": W.a_decouvert(p),
        "depuis": ps[0].get("created_at"),
    }
    if len(ps) > 1:
        # « Je viens d'acheter » : c'est de ce dernier achat que l'on parle, pas du premier de la ligne.
        ligne["dernier"] = {"le": p.get("created_at"), "mise": round(float(p.get("amount") or 0), 2), "frais": round(W.frais_entree(p), 2),
                            "taxe": round(float(p.get("taxe") or 0), 2), "px": float(f"{entrees[-1][1]:.10g}")}
    fins = sorted(x["fin"] for x in ps if x.get("fin"))
    if fins:
        # Chaque achat garde son heure : sur une ligne tenue depuis des mois, seul ce que l'on vient d'ajouter se referme ce soir.
        ligne["fin"], ligne["mise_fin"] = fins[0], round(sum(float(x.get("amount") or 0) for x in ps if x.get("fin") == fins[0]), 2)
    if p.get("contrat"):
        ligne["echeance"] = _contrats.mois_de(p["contrat"])  # la page ne compare pas `px` au prix d'un autre contrat
    if not simple:
        # Le cours où cette ligne se ferme d'office : la barrière, ou la mise mangée. Le premier touché, s'il y en a plusieurs.
        ligne["liquidation"] = min((v for x in ps if (v := W.niveau_de_sortie_forcee(x)) is not None), default=None)
    return ligne


def _lignes(ouvertes: list[dict]) -> list[dict]:
    groupes: dict[tuple, list[dict]] = {}
    lignes = []
    for p in ouvertes:
        if W.sans_levier(p):
            groupes.setdefault((p["symbol"], W.sens_de(p)), []).append(p)
        else:
            lignes.append(_ligne([p]))
    lignes += [_ligne(ps) for ps in groupes.values()]
    return sorted(lignes, key=lambda x: str(x["depuis"]), reverse=True)


def _sa_ligne(pf: dict, symbole: str, sens: str) -> dict | None:
    cle = "simple" if sens == "LONG" else "decouvert"
    return next((x for x in pf["lignes"] if x[cle] and x["symbol"] == symbole), None)


def _raison(p: dict) -> str:
    """Qui a fermé : le niveau, l'heure choisie, ou la personne. La sortie automatique s'écrit AU
    niveau même (wallet._execute_levels), une vente à la main au cours du moment."""
    sortie = p.get("exit_price")
    if sortie is None:
        return "vous"
    for niveau, raison in ((p.get("stop_loss"), "stop"), (W.niveau_de_sortie_forcee(p), "liquidation"),
                           (p.get("take_profit"), "objectif")):
        if niveau is not None and sortie in (niveau, W._px(float(niveau))):
            return raison
    return "heure" if W.a_son_heure(p) else "vous"


def _debut_du_jour() -> str:
    return datetime.combine(aujourdhui_paris(), heure.min, PARIS).astimezone(timezone.utc).isoformat()


async def _portefeuille(user: dict) -> dict:
    uid, wid = user["id"], W.get_user_id(user)
    if not await execute_query("SELECT user_id FROM wallet WHERE user_id = ?", (wid,)):
        await W.creer_portefeuille(wid)
    du_jour = "SELECT * FROM positions WHERE user_id = ? AND status = 'closed' AND closed_at >= ? " \
              "AND (archived IS NULL OR archived = 0)"
    deja = await execute_query(du_jour, (wid, _debut_du_jour())) or []
    neuves: set[int] = set()
    for _ in range(3):
        ouvertes, a_l_instant, cours = await _ouvertes(wid, uid, aussi=[p["symbol"] for p in deja])
        neuves |= {f["id"] for f in a_l_instant}
        # Les espèces, et les lignes ouvertes au même instant. Un ordre passé
        # pendant qu'on lisait les cours sortait des espèces sans entrer dans les
        # lignes : le total affichait 1 000 € de moins le temps d'une lecture.
        solde = await execute_query(
            "SELECT w.balance, COUNT(p.id) AS n, COALESCE(SUM(p.id), 0) AS ids, COALESCE(SUM(p.amount), 0) AS mises FROM wallet w "
            "LEFT JOIN positions p ON p.user_id = w.user_id AND p.status = 'open' "
            "AND (p.archived IS NULL OR p.archived = 0) WHERE w.user_id = ? GROUP BY w.balance", (wid,))
        # La mise aussi : une vente partielle garde la ligne et son identifiant.
        if (int(solde[0]["n"]), int(solde[0]["ids"])) == (len(ouvertes), sum(p["id"] for p in ouvertes)) \
                and abs(float(solde[0]["mises"]) - sum(float(p["amount"] or 0) for p in ouvertes)) < 0.005:
            break
    # Relu après : une vente ou un stop vient peut-être de passer.
    encore = {p["id"] for p in ouvertes}
    vendues = [p for p in await execute_query(du_jour, (wid, _debut_du_jour())) or [] if p["id"] not in encore]
    fermees = await execute_query(
        "SELECT * FROM positions WHERE user_id = ? AND status = 'closed' AND (archived IS NULL OR archived = 0) "
        "ORDER BY closed_at DESC, id DESC LIMIT ?", (wid, FERMEES_MONTREES)) or []
    # Tout ce qui a été vendu, et pas seulement les dernières lignes montrées : le
    # même « total_pnl » que /wallet/stats, pour que l'accueil et l'historique s'accordent.
    compte = await execute_query(
        "SELECT COUNT(*) AS n, COALESCE(SUM(CASE WHEN status = 'closed' AND (archived IS NULL OR archived = 0) "
        "THEN realized_pnl ELSE 0 END), 0) AS realise FROM positions WHERE user_id = ?", (wid,))
    especes = float(solde[0]["balance"] or 0)
    total = especes + sum(float(p.get("current_value") or 0) for p in ouvertes)
    aujourdhui = aujourdhui_paris()
    return {
        "especes": round(especes, 2),
        "total": round(total, 2),
        "depart": await W.capital_de_depart(),
        "matin": round(total - sum(_resultat_du_jour(p, cours, aujourdhui) for p in ouvertes + vendues), 2),
        "achats": int(compte[0]["n"]) if compte else 0,
        "realise": round(float(compte[0]["realise"] or 0), 2) if compte else 0,
        "lignes": _lignes(ouvertes),
        "fermees": [{"id": p["id"], "symbol": p["symbol"], "nom": _nom(p["symbol"]), "raison": _raison(p), "sens": W.sens_de(p),
                     "gain": round(float(p.get("realized_pnl") or 0), 2), "mise": round(float(p.get("amount") or 0), 2),
                     # Une ligne achetée en deux fois se vend d'un coup : la page additionne, sans l'erreur de deux arrondis.
                     "exact": round(float(p.get("realized_pnl") or 0), 4),
                     "le": p.get("closed_at"), "fin": p.get("fin"),
                     # Fermée par cette lecture même : la page peut le dire tout de suite.
                     "neuve": p["id"] in neuves} for p in fermees],
    }


# ── Le reste du premier écran ────────────────────────────────────────────────

NOTES_MAX = 200


async def _moi(user: dict) -> dict:
    prenom = await execute_query("SELECT first_name FROM web_users WHERE id = ?", (user["id"],))
    return {"id": user["id"], "prenom": (prenom[0]["first_name"] if prenom else None) or user.get("username"),
            "email": user.get("email"), "email_verifie": bool(user.get("email_verified")),
            "cree_le": user.get("created_at"), "admin": bool(user.get("is_admin")),
            "premium": await is_user_premium(user)}


async def _suivis(uid: int) -> list[str]:
    return [r["symbol"] for r in await execute_query(
        "SELECT symbol FROM web_favorites WHERE user_id = ? ORDER BY added_at DESC, id DESC", (uid,)) or []
        if (r["symbol"] or "").strip()]


async def _alertes(uid: int) -> list[dict]:
    from . import price_alerts as A
    await A._ensure_table()
    return [{"id": r["id"], "symbol": r["symbol"], "sens": "sur" if r["direction"] == "above" else "sous",
             "prix": float(r["target"])} for r in await execute_query(
        "SELECT id, symbol, direction, target FROM price_alerts WHERE user_id = ? AND status = 'active' ORDER BY id DESC",
        (str(uid),)) or []]


async def _lecons(user: dict) -> dict:
    from .missions import get_lessons
    cles = (await get_lessons(user))["lessons"]
    lues = {int(m.group(1)) for k in cles if (m := re.fullmatch(r"serie/lecon-(\d{1,3})", k))}
    return {"lues": sorted(lues), "cles": cles}


async def _jour(user: dict) -> dict:
    from .missions import aujourdhui
    j = await aujourdhui(user)
    return {"serie": j["serie"], "semaine": [bool(x["venu"]) for x in j["semaine"]],
            "missions": [{"id": m["id"], "titre": m["title"], "fait": bool(m["fait"])} for m in j["missions"]]}


async def _strategies(user: dict) -> list[dict]:
    from .strategies import lister
    return [{**{k: s[k] for k in ("lecture_seule", "surveillable", "raison") if k in s},
             "id": s["id"], "nom": s["nom"], "active": bool(s["active"]), "regles": s["regles"],
             "origine": s.get("origine"), "maj": s.get("updated_at")} for s in (await lister(user))["strategies"]]


def _note(r: dict) -> dict:
    d = datetime.fromisoformat(r["cree_le"])
    return {"id": r["id"], "q": r["sujet"], "t": r["texte"], "j": int(d.timestamp() * 1000), "s": r.get("symbole") or ""}


async def notes_de(uid: int) -> list[dict]:
    return [_note(r) for r in await execute_query(
        "SELECT id, sujet, texte, cree_le, symbole FROM espace_notes WHERE user_id = ? ORDER BY id DESC", (uid,)) or []]


async def _notifications(uid: int) -> dict:
    r = await execute_query("SELECT COUNT(*) AS n FROM user_notifications WHERE user_id = ? AND is_read = 0", (uid,))
    return {"non_lues": int(r[0]["n"])}


async def _messages(uid: int) -> dict:
    from ..services import messages_equipe
    return {"non_lus": await messages_equipe.non_lus(uid)}


async def _limites(user: dict) -> dict:
    from .nord import limite_du_jour
    from .price_alerts import MAX_ACTIVE_ALERTS
    from .strategies import STRATEGIES_MAX
    limites, (_, courtier, tarif) = await get_user_limits(user), await W._reglages_ordre(user)
    return {"positions": limites["max_positions"], "favoris": limites["max_favorites"],
            "strategies": STRATEGIES_MAX, "alertes": MAX_ACTIVE_ALERTS, "nord": await limite_du_jour(),
            # Ce que coûte un ordre à cette personne : l'écran l'annonce avant d'acheter.
            "courtier": courtier, "tarif": tarif}


async def _essayer(nom: str, lire, manque: list[str]):
    """Une partie de l'écran, ou null. Une seconde chance : une table créée au
    même instant par une autre requête, une base occupée."""
    for essai in range(2):
        try:
            return await lire()
        except Exception as e:
            # Le nom de la partie et celui de l'erreur, jamais le contenu.
            logger.warning("espace : %s illisible (%s)", nom, type(e).__name__)
            if not essai:
                await asyncio.sleep(0.05)
    manque.append(nom)
    return None


@router.get("")
@limiter.limit("60/minute")
async def lire_espace(request: Request, current_user: dict = Depends(get_current_user)):
    """Tout le premier écran."""
    user, uid = current_user, current_user["id"]
    manque: list[str] = []
    await _essayer("tables", init, [])
    parties = {
        "moi": lambda: _moi(user),
        "profil": lambda: _lire_profil(user),
        "reglages": lambda: _lire_reglages(uid),
        "portefeuille": lambda: _portefeuille(user),
        "suivis": lambda: _suivis(uid),
        "alertes": lambda: _alertes(uid),
        "lecons": lambda: _lecons(user),
        "jour": lambda: _jour(user),
        "strategies": lambda: _strategies(user),
        "notes": lambda: notes_de(uid),
        "avis": lambda: _lire_avis(uid),
        "notifications": lambda: _notifications(uid),
        "messages": lambda: _messages(uid),
        "limites": lambda: _limites(user),
    }
    lus = dict(zip(parties, await asyncio.gather(*[_essayer(n, f, manque) for n, f in parties.items()])))
    reglages = lus.pop("reglages")
    corps = {}
    for nom in parties:
        if nom == "reglages":
            corps["reglages"], corps["regle_le"] = reglages or (None, None)
        else:
            corps[nom] = lus[nom]
    return {**corps, "manque": sorted(manque), "maj": _maintenant()}


class Changement(BaseModel):
    reglages: Optional[dict] = None
    profil: Optional[dict] = None
    prenom: Optional[str] = None
    avis: Optional[dict] = None


@router.put("")
@limiter.limit("120/minute")
async def ecrire_espace(request: Request, data: Changement, current_user: dict = Depends(get_current_user)):
    """Partiel : ce qui n'est pas envoyé ne change pas."""
    await init()
    uid = current_user["id"]
    # Tout ce qui peut être refusé l'est avant la première écriture.
    prenom = None
    if data.prenom is not None:
        prenom = prenom_net(data.prenom)
        if prenom is None:
            raise Refus(400, "Le prénom fait de 2 à 40 caractères, sans signe < ni >.", "prenom_invalide")
    if data.profil:
        _verifier_profil(data.profil)
    if data.reglages:
        await _ecrire_reglages(uid, data.reglages)
    if data.profil:
        await _ecrire_profil(current_user, data.profil)
    if prenom is not None:
        await execute_write("UPDATE web_users SET first_name = ? WHERE id = ?", (prenom, uid))
    if data.avis:
        await _ecrire_avis(uid, data.avis)
    reglages, _ = await _lire_reglages(uid)
    return {"reglages": reglages, "profil": await _lire_profil(current_user),
            "prenom": prenom or (await _moi(current_user))["prenom"], "avis": await _lire_avis(uid)}


# ── Acheter, vendre, protéger ────────────────────────────────────────────────

MONTANT_MIN = 10.0
_SYMBOLE = re.compile(r"[\^A-Z0-9.\-=]{1,30}")
_CLE = re.compile(r"[\x21-\x7e]{8,64}")
_CLE_JOURS = 7


class Achat(BaseModel):
    # `Any` : un montant illisible mérite une phrase et un code, pas la liste
    # technique que rend un formulaire mal rempli.
    symbol: Any = None
    montant: Any = None
    stop: Any = None
    objectif: Any = None
    fin: Any = None  # l'heure à laquelle CET achat se referme tout seul : un instant ISO, avec son fuseau
    cle: Any = None


class Vente(BaseModel):
    symbol: Any = None
    part: Any = None  # 0,25 pour un quart ; rien pour toute la ligne
    cle: Any = None


class Sorties(BaseModel):
    symbol: Any = None
    stop: Any = None
    objectif: Any = None
    fin: Any = None  # pour toute la ligne
    sens: Any = None  # « SHORT » : la vente à découvert ; rien : l'achat


# Ce que l'on ouvre, puis ce qui le ferme : une clé d'ordre ne sert qu'à un seul de ces quatre gestes.
_GESTES = {"LONG": ("acheter", "vendre"), "SHORT": ("decouvrir", "racheter")}


def _symbole(v) -> str:
    s = v.strip().upper() if isinstance(v, str) else ""
    if not _SYMBOLE.fullmatch(s):
        raise Refus(400, "Cet actif n'est pas reconnu.", "symbole")
    return s


def _cle(v) -> str:
    if not isinstance(v, str) or not _CLE.fullmatch(v):
        raise Refus(400, "Cet ordre n'a pas de clé valable. Rechargez la page, puis réessayez.", "cle")
    return v


def _niveau(v, nom: str) -> float | None:
    if v is None:
        return None
    if not _fini(v) or v <= 0 or v > 1e12:
        raise Refus(400, f"{nom} n'est pas un prix.", "niveau")
    return float(v)


FIN_MAX = timedelta(days=14)  # une seule journée de Bourse, même après dix jours de fête à Shanghai


def _fin(v) -> str | None:
    """L'heure choisie pour refermer, en UTC. Toujours écrite pareil : deux heures se comparent alors comme deux textes."""
    if v is None:
        return None
    d = instant_lu(v) if isinstance(v, str) and 16 <= len(v) <= 40 else None
    maintenant = datetime.now(timezone.utc)
    try:
        d = d and d.astimezone(timezone.utc)
    except OverflowError:
        d = None
    if d is None:
        raise Refus(400, "L'heure pour refermer n'est pas reconnue.", "heure")
    if d <= maintenant:
        raise Refus(400, "L'heure pour refermer est déjà passée. Choisissez-en une autre.", "heure")
    if d > maintenant + FIN_MAX:
        raise Refus(400, "L'heure pour refermer est trop loin.", "heure")
    return d.isoformat(timespec="seconds")


def _sans_cours(symbole: str) -> Refus:
    from .market import SYMBOL_NAMES
    if symbole not in SYMBOL_NAMES:
        return Refus(400, "Cet actif est introuvable, ou son cours n'arrive pas.", "symbole")
    return Refus(400, f"Le cours de {_nom(symbole)} n'arrive pas pour l'instant. Rien n'a bougé : "
                      "réessayez dans quelques minutes.", "prix")


def _verifier_niveaux(cours: float, stop: float | None, objectif: float | None, sens: str = "LONG", d_office: float | None = None,
                      symbole: str | None = None) -> None:
    """Le stop du côté de la perte, l'objectif du côté du gain. `d_office` : là où une vente à découvert a tout perdu."""
    ici = prix_fr(cours, symbole)
    if sens == "SHORT":
        if stop is not None and stop <= cours:
            raise Refus(400, f"À la vente à découvert, le stop se place au-dessus du cours du moment ({ici}).", "niveau")
        if stop is not None and d_office and stop >= d_office:
            raise Refus(400, f"Ce stop est trop loin : à {prix_fr(d_office, symbole)}, toute la mise serait déjà perdue.", "niveau")
        if objectif is not None and objectif >= cours:
            raise Refus(400, f"À la vente à découvert, l'objectif se place sous le cours du moment ({ici}).", "niveau")
        return
    if stop is not None and stop >= cours:
        raise Refus(400, f"Le stop doit être sous le cours du moment ({ici}).", "niveau")
    if objectif is not None and objectif <= cours:
        raise Refus(400, f"L'objectif doit être au-dessus du cours du moment ({ici}).", "niveau")


# `sens` vient toujours de _GESTES, jamais de la requête.
_SA_LIGNE = {s: f"{W.OUVERTES} AND direction = '{s}' AND COALESCE(leverage, 1) = 1 AND COALESCE(instrument, 'cfd') = 'cfd'"
             for s in _GESTES}


async def _sorties_voulues(tx, wid: str, symbole: str, envoyes: set, stop, objectif, contrat=None, sens: str = "LONG") -> tuple:
    """Une sortie non envoyée garde celle de la ligne : racheter ne doit pas retirer
    un stop sans le dire. Un null, lui, l'enlève.

    Relue ICI, portefeuille verrouillé : lue avant, elle effaçait le stop que l'on
    posait au même instant depuis un autre écran."""
    r = await tx.lire(f"SELECT stop_loss, take_profit, contrat FROM positions WHERE user_id = ? AND symbol = ? AND {_SA_LIGNE[sens]} "
                      "ORDER BY created_at DESC, id DESC LIMIT 1", (wid, symbole))
    if r and contrat and r[0]["contrat"] not in (None, contrat):
        # La ligne vient de passer au contrat suivant : ces niveaux ont été choisis sur l'ancien prix.
        raise Refus(409, f"Le prix de {_nom(symbole)} vient de changer de contrat. Rien n'a bougé : "
                         "regardez le nouveau prix, puis réessayez.", "prix")
    if r:
        stop = stop if "stop" in envoyes else r[0]["stop_loss"]
        objectif = objectif if "objectif" in envoyes else r[0]["take_profit"]
    return stop, objectif


async def _poser_les_sorties(tx, wid: str, symbole: str, stop, objectif, sens: str = "LONG") -> int:
    return await tx.ecrire(f"UPDATE positions SET stop_loss = ?, take_profit = ? WHERE user_id = ? AND symbol = ? AND {_SA_LIGNE[sens]}",
                           (stop, objectif, wid, symbole))


class _DejaPasse(Exception):
    """La même clé vient d'arriver par un autre envoi."""


async def _reserver(tx, uid: int, cle: str, geste: str, symbole: str, corps: dict) -> None:
    """Garde la clé DANS la transaction de l'ordre : l'une ne va jamais sans l'autre."""
    await tx.ecrire("DELETE FROM espace_ordres WHERE user_id = ? AND cree_le < ?",
                    (uid, (datetime.now(timezone.utc) - timedelta(days=_CLE_JOURS)).isoformat()))
    neuve = await tx.ecrire("INSERT INTO espace_ordres (user_id, cle, reponse, cree_le) VALUES (?, ?, ?, ?) "
                            "ON CONFLICT (user_id, cle) DO NOTHING",
                            (uid, cle, json.dumps({"geste": geste, "symbol": symbole, "corps": corps}), _maintenant()))
    if neuve != 1:
        raise _DejaPasse


async def _deja_passe(user: dict, cle: str, geste: str, symbole: str) -> dict | None:
    """La première réponse donnée à cette clé, ou None."""
    r = await execute_query("SELECT reponse FROM espace_ordres WHERE user_id = ? AND cle = ?", (user["id"], cle))
    if not r:
        return None
    garde = json.loads(r[0]["reponse"])
    if (garde["geste"], garde["symbol"]) != (geste, symbole):
        raise Refus(409, "Cette clé a déjà servi pour un autre ordre. Rechargez la page, puis réessayez.", "cle")
    corps = garde["corps"]
    # Le premier envoi finit encore d'écrire, ou s'est coupé juste après
    # l'ordre : l'ordre est passé, on relit le portefeuille.
    return corps if corps.get("portefeuille") else await _finir(user, cle, geste, symbole, corps)


async def _finir(user: dict, cle: str, geste: str, symbole: str, corps: dict) -> dict:
    """Ajoute le portefeuille à la réponse, et la garde. L'ordre est déjà passé :
    rien ici ne doit le faire passer pour un échec."""
    ouvre = next((s for s, (ouvrir, _) in _GESTES.items() if ouvrir == geste), None)
    try:
        pf = await _portefeuille(user)
        corps = {**corps, "portefeuille": pf}
        if ouvre:
            corps["ligne"] = _sa_ligne(pf, symbole, ouvre)
        await execute_write("UPDATE espace_ordres SET reponse = ? WHERE user_id = ? AND cle = ?",
                            (json.dumps({"geste": geste, "symbol": symbole, "corps": corps}), user["id"], cle))
    except Exception as e:
        logger.warning("espace : ordre passé, portefeuille illisible (%s)", type(e).__name__)
        corps = {"ligne": None, "portefeuille": None, **corps} if ouvre else {"portefeuille": None, **corps}
    return corps


@router.post("/acheter")
@limiter.limit("30/minute")
async def acheter(request: Request, data: Achat, current_user: dict = Depends(get_current_user)):
    """Un achat au comptant, en euros, au cours du moment."""
    return await _ouvrir(current_user, data, "LONG")


@router.post("/decouvert")
@limiter.limit("30/minute")
async def vendre_a_decouvert(request: Request, data: Achat, current_user: dict = Depends(get_current_user)):
    """Une vente à découvert sans levier : elle gagne quand le prix baisse, et perd quand il monte.

    La mise est retenue, et c'est tout ce que l'on peut perdre ici : quand le prix a doublé, la ligne se ferme d'office."""
    return await _ouvrir(current_user, data, "SHORT")


async def _ouvrir(user: dict, data: Achat, sens: str) -> dict:
    from .market import _fetch_quote_data
    await init()
    uid, wid, geste = user["id"], W.get_user_id(user), _GESTES[sens][0]
    symbole, cle = _symbole(data.symbol), _cle(data.cle)
    deja = await _deja_passe(user, cle, geste, symbole)
    if deja:
        return deja
    if not _fini(data.montant) or data.montant < MONTANT_MIN:
        raise Refus(400, f"{'Un achat' if sens == 'LONG' else 'Une vente à découvert'} commence à 10 €.", "montant")
    mise = round(float(data.montant), 2)
    stop, objectif, fin = _niveau(data.stop, "Le stop"), _niveau(data.objectif, "L'objectif"), _fin(data.fin)

    # Un stop déjà touché sur cette ligne passe avant l'ordre.
    await _ouvertes(wid, uid, symbole, sens=sens)
    devis = await _fetch_quote_data(symbole)
    cours = devis.get("price") if devis else None
    if not _fini(cours) or cours <= 0:
        raise _sans_cours(symbole)
    cours, contrat = float(cours), _contrats.contrat_cote(symbole, devis)

    _, courtier, tarif = await W._reglages_ordre(user)
    cout = frais_de(courtier, tarif, symbole)
    frais, taxe, change = cout.par_ordre(mise), taxe_sur(symbole, mise, sens), await W.taux_du_moment(symbole)
    maxi = (await get_user_limits(user))["max_positions"]
    if not await execute_query("SELECT user_id FROM wallet WHERE user_id = ?", (wid,)):
        await W.creer_portefeuille(wid)
    cree_le, quantite = _maintenant(), mise / cours
    corps = {"ok": True, "ligne": None, "prix": cours, "frais": frais, "taxe": taxe}
    try:
        async with W.transaction() as tx:
            await tx.verrouiller(wid)
            await _reserver(tx, uid, cle, geste, symbole, corps)
            stop, objectif = await _sorties_voulues(tx, wid, symbole, data.model_fields_set, stop, objectif, contrat, sens)
            _verifier_niveaux(cours, stop, objectif, sens, W.prix_de_liquidation(cours, sens, 1), symbole)
            await W.inscrire_position(tx, wid, {
                "symbol": symbole, "direction": sens, "entry_price": cours, "quantity": quantite, "amount": mise,
                "leverage": 1, "take_profit": objectif, "stop_loss": stop, "created_at": cree_le,
                "instrument": "cfd", "frais": frais, "frais_taux": cout.taux, "taxe": taxe, "taux_change": change,
                "contrat": contrat, "fin": fin}, maxi)
            # Un seul stop et un seul objectif pour toute la ligne : les derniers choisis. L'heure, elle, reste à cet achat.
            await _poser_les_sorties(tx, wid, symbole, stop, objectif, sens)
    except _DejaPasse:
        return await _deja_passe(user, cle, geste, symbole)
    except Refus as r:
        if r.code != "limite":
            raise
        raise Refus(403, f"Vous avez déjà {maxi} {'achats' if sens == 'LONG' else 'positions'} en cours, c'est le maximum. "
                         "Il faut fermer une ligne avant d'en ouvrir une autre.", "limite") from None

    await W._journal_ouverture(wid, symbole, sens, cours, quantite, mise, 1, stop, objectif, cree_le, "cfd")
    from ..services import evenements
    await evenements.noter(uid, "position")
    from .missions import cocher
    await cocher(user, "position_open")
    return await _finir(user, cle, geste, symbole, corps)


@router.post("/vendre")
@limiter.limit("30/minute")
async def vendre(request: Request, data: Vente, current_user: dict = Depends(get_current_user)):
    """La ligne simple de l'actif, entière ou en partie, d'un bloc : tout ce qui est demandé est vendu, ou rien.

    Une part se prend sur chaque achat de la ligne, dans la même proportion : son prix d'achat moyen ne change pas."""
    return await _fermer(current_user, data, "LONG")


@router.post("/racheter")
@limiter.limit("30/minute")
async def racheter(request: Request, data: Vente, current_user: dict = Depends(get_current_user)):
    """Ferme la vente à découvert de l'actif, entière ou en partie, comme `vendre` ferme un achat."""
    return await _fermer(current_user, data, "SHORT")


async def _fermer(user: dict, data: Vente, sens: str) -> dict:
    await init()
    uid, wid, geste = user["id"], W.get_user_id(user), _GESTES[sens][1]
    symbole, part, cle = _symbole(data.symbol), W.part_lue(data.part), _cle(data.cle)
    deja = await _deja_passe(user, cle, geste, symbole)
    if deja:
        return deja
    absente = Refus(404, f"Vous n'avez {'rien à vendre' if sens == 'LONG' else 'pas de vente à découvert'} sur {_nom(symbole)}.", "ligne")
    # Un stop touché pendant que l'on appuyait sur « Vendre » : il ferme à son
    # niveau, et c'est bien une vente. On rend ce qu'il a rendu.
    ouvertes, par_niveau, _ = await _ouvertes(wid, uid, symbole, sens=sens)
    if not ouvertes and not par_niveau:
        # Le même envoi, reparti après une coupure, a pu vendre à l'instant.
        deja = await _deja_passe(user, cle, geste, symbole)
        if deja:
            return deja
        raise absente
    if any(not p.get("price_available") for p in ouvertes):
        raise _sans_cours(symbole)

    recu = sum(f["credit"] for f in par_niveau)
    gain = sum(f["realized_pnl"] for f in par_niveau)
    frais = sum(f["frais_sortie"] for f in par_niveau)
    taxe = sum(f["taxe_rendue"] for f in par_niveau)
    quand, vendues, payes = _maintenant(), [], set()
    raisons = {"stop_loss": "stop", "take_profit": "objectif", "liquidation": "liquidation", "heure": "heure"}
    corps = {"ok": True, "recu": 0.0, "gain": 0.0, "frais": 0.0, "taxe_rendue": 0.0, "partielle": part < 1 and bool(ouvertes),
             "raison": raisons.get(par_niveau[0]["reason"], "vous") if par_niveau and not ouvertes else "vous"}
    try:
        async with W.transaction() as tx:
            await tx.verrouiller(wid)
            for p in ouvertes:
                v = await W.vendre_position(tx, wid, p, float(p["current_price"]), quand, part, W.deja_paye(p, payes))
                if v:
                    vendues.append(v)
                    recu, gain = recu + v["credit"], gain + v["realise"]
                    frais, taxe = frais + v["frais"], taxe + v["rendue"]
            corps.update(recu=round(recu, 2), gain=round(gain, 2), frais=round(frais, 2), taxe_rendue=round(taxe, 2))
            await _reserver(tx, uid, cle, geste, symbole, corps)
            if not vendues and not par_niveau:
                raise absente  # vendue entre-temps, depuis un autre écran
    except _DejaPasse:
        return await _deja_passe(user, cle, geste, symbole)

    style = await W._trading_style(uid)
    for v in vendues:
        try:
            await W._journal_trace(wid, W.review_trade(v, v["cours"], v["realise"], style=style, closed_by=None,
                                                       frais=float(v.get("frais_payes") or 0) + v["frais"] - v["rendue"]),
                                   v["partielle"])
        except Exception as e:
            logger.warning("espace : journal de vente non écrit (%s)", type(e).__name__)
    return await _finir(user, cle, geste, symbole, corps)


@router.patch("/sorties")
@limiter.limit("60/minute")
async def changer_sorties(request: Request, data: Sorties, current_user: dict = Depends(get_current_user)):
    """Le stop et l'objectif de la ligne, comparés au cours DU MOMENT : un stop peut
    remonter au-dessus du prix d'achat. Un champ absent ne change pas, null enlève. L'heure pour refermer aussi."""
    user, uid, wid = current_user, current_user["id"], W.get_user_id(current_user)
    symbole = _symbole(data.symbol)
    if data.sens not in (None, *_GESTES):
        raise Refus(400, "Le sens de la ligne n'est pas reconnu.", "sens")
    sens = data.sens or "LONG"
    stop, objectif, fin = _niveau(data.stop, "Le stop"), _niveau(data.objectif, "L'objectif"), _fin(data.fin)
    ouvertes, _, cours = await _ouvertes(wid, uid, symbole, sens=sens)
    absente = Refus(404, f"Vous n'avez pas de ligne sur {_nom(symbole)}.", "ligne")
    if not ouvertes:
        raise absente
    c = cours.get(symbole)
    async with W.transaction() as tx:
        await tx.verrouiller(wid)
        if "fin" in data.model_fields_set:
            if not await tx.ecrire(f"UPDATE positions SET fin = ? WHERE user_id = ? AND symbol = ? AND {_SA_LIGNE[sens]}", (fin, wid, symbole)):
                raise absente
        if "fin" not in data.model_fields_set or data.model_fields_set & {"stop", "objectif"}:
            stop, objectif = await _sorties_voulues(tx, wid, symbole, data.model_fields_set, stop, objectif,
                                                    _contrats.contrat_cote(symbole, c), sens)
            if stop is not None or objectif is not None:
                if not c:
                    raise _sans_cours(symbole)
                _verifier_niveaux(float(c["price"]), stop, objectif, sens,
                                  min((v for p in ouvertes if (v := W.niveau_de_sortie_forcee(p)) is not None), default=None), symbole)
            if not await _poser_les_sorties(tx, wid, symbole, stop, objectif, sens):
                raise absente
    pf = await _portefeuille(user)
    return {"ok": True, "ligne": _sa_ligne(pf, symbole, sens), "portefeuille": pf}


@router.post("/recommencer")
@limiter.limit("10/minute")
async def recommencer(request: Request, current_user: dict = Depends(get_current_user)):
    """L'argent fictif revient au départ. Leçons, notes, réglages et suivis ne bougent pas."""
    await W.reset_wallet(current_user)
    return {"ok": True, "portefeuille": await _portefeuille(current_user)}


# ── La valeur du compte, jour par jour ───────────────────────────────────────
#
# Rien ne l'enregistrait. Elle se retrouve à rebours : on part des espèces
# d'aujourd'hui, on défait un à un les achats et les ventes, et chaque ligne
# ouverte un soir donné vaut sa mise au cours de clôture de ce soir-là.
#
# JAMAIS UN POINT INVENTÉ. Un jour où l'on tenait un actif dont la clôture est
# inconnue n'a pas de point, et l'actif est nommé dans `sans_cours`.
#
# SIMPLIFICATION ASSUMÉE. Un ajout ou un retrait d'argent fictif n'est noté nulle
# part : il décale tout le passé d'autant, au lieu de dessiner un faux gain.

_DUREES = {"s": 7, "m": 30, "a": 365, "tout": None}
_HISTOIRES = ((20, "1mo"), (80, "3mo"), (170, "6mo"), (350, "1y"), (715, "2y"), (1800, "5y"), (3600, "10y"))
_PASSE: dict[tuple, tuple[float, tuple, list[dict]]] = {}
_PASSE_SECONDES = 600.0
_PASSE_MAX = 500


def _date_de_bougie(ts, symbole: str) -> date:
    """Le jour DANS LA PLACE : lue en UTC, la bougie de Tokyo reculerait d'un jour."""
    if getattr(ts, "tzinfo", None) is not None:
        horaire = horaire_de(symbole)
        ts = ts.tz_convert(ZoneInfo(horaire.fuseau) if horaire else timezone.utc)
    return ts.date()


async def _clotures(symboles: set[str], depuis: date, aujourdhui: date) -> dict[str, tuple[list, list]]:
    """Les clôtures quotidiennes : {symbole: ([jours], [cours])}, dans l'ordre."""
    if not symboles:
        return {}
    ecart = (aujourdhui - depuis).days
    periode = next((p for n, p in _HISTOIRES if ecart <= n), "max")
    seuls = {s: c for s in symboles if (c := _contrats.a_lire_seul(s))}
    try:
        lus = await asyncio.wait_for(_prices.prewarm_ohlcv(sorted({*symboles, *seuls.values()}), periode, "1d"), 25)
    except Exception as e:
        logger.info("espace : clôtures indisponibles (%s)", type(e).__name__)
        return {}
    out = {}
    for s, df in lus.items():
        jours = {}
        for ts, c in df["Close"].items():
            if c == c and c > 0:
                jours[_date_de_bougie(ts, s)] = float(c)
        if jours:
            out[s] = (sorted(jours), [jours[j] for j in sorted(jours)])
    for s in [s for s in out if s.endswith("=F")]:
        out[s] = _contrats.clotures_suivies(s, *out[s], dict(zip(*out[seuls[s]])) if seuls.get(s) in out else None)
    return out


async def _passe(rows: list[dict], solde: float, debut: date, aujourdhui: date) -> tuple[list[dict], list[str]]:
    """Un point par jour, de `debut` à hier soir, et les actifs sans clôture connue."""
    jours = [debut + timedelta(days=k) for k in range((aujourdhui - debut).days)]
    if not jours:
        return [], []
    tenues = []
    especes = [solde] * len(jours)

    def defaire(jour: date | None, montant: float) -> None:
        # Un mouvement du jour J n'existait pas encore les soirs d'avant.
        for k in range(min(len(jours), max(0, ((jour or aujourdhui) - debut).days))):
            especes[k] -= montant

    for p in rows:
        achat = jour_paris(p.get("created_at")) or debut
        mise, frais = float(p.get("amount") or 0), W.frais_entree(p)
        defaire(achat, -(mise + frais))
        vente = None
        if p.get("status") == "closed":
            vente = jour_paris(p.get("closed_at")) or achat
            defaire(vente, max(0.0, mise + float(p.get("realized_pnl") or 0) + frais))
        de, a = max(debut, achat), min(vente or aujourdhui, aujourdhui)
        if de < a:
            tenues.append((p, (de - debut).days, (a - debut).days))

    clotures = await _clotures({str(p["symbol"]).upper() for p, _, _ in tenues}, debut, aujourdhui)
    sans, inconnus = set(), set()
    valeurs = list(especes)
    for p, de, a in tenues:
        sym = str(p["symbol"]).upper()
        dates, cours = clotures.get(sym, ([], []))
        # Une ligne fermée garde les prix du contrat où elle s'est fermée.
        f = (_contrats.facteur(sym, p.get("contrat"), perdu=1.0) or 1.0) if sym.endswith("=F") and p.get("status") == "closed" else 1.0
        for k in range(de, a):
            i = bisect_right(dates, jours[k]) - 1
            if i < 0:
                sans.add(sym)
                inconnus.add(k)
                continue
            valeurs[k] += max(0.0, float(p.get("amount") or 0) + W.resultat_brut(p, cours[i] / f))
    return [{"j": j.isoformat(), "v": round(valeurs[k], 2)} for k, j in enumerate(jours) if k not in inconnus], sorted(sans)


@router.get("/valeur")
@limiter.limit("60/minute")
async def valeur(request: Request, periode: Literal["s", "m", "a", "tout"] = "s",
                 current_user: dict = Depends(get_current_user)):
    """La vraie valeur du compte, un point par soir, et le dernier maintenant."""
    uid, wid = current_user["id"], W.get_user_id(current_user)
    pf = await _portefeuille(current_user)
    aujourdhui = aujourdhui_paris()
    async with W.transaction() as tx:  # le solde et les ordres du même instant
        await tx.verrouiller(wid)
        w = await tx.lire("SELECT balance, created_at FROM wallet WHERE user_id = ?", (wid,))
        rows = await tx.lire("SELECT * FROM positions WHERE user_id = ? AND (archived IS NULL OR archived = 0)", (wid,))
    solde, ouvert = float(w[0]["balance"] or 0), jour_paris(w[0].get("created_at")) or aujourdhui
    premier = min((j for p in rows if (j := jour_paris(p.get("created_at")))), default=None)
    # L'histoire commence la veille du premier achat, compte encore entier ; et
    # jamais avant le compte lui-même.
    depuis = min(aujourdhui, max(ouvert, premier - timedelta(days=1)) if premier and premier > ouvert else premier or ouvert)
    duree = _DUREES[periode]
    debut = max(depuis, aujourdhui - timedelta(days=duree)) if duree else depuis
    maintenant = {"j": aujourdhui.isoformat(), "v": pf["total"]}
    corps = {"depart": pf["depart"], "depuis": depuis.isoformat(), "sans_cours": []}
    if not rows:
        return {"points": [{"j": debut.isoformat(), "v": pf["total"]}, maintenant], **corps}

    # Un ordre passé ailleurs change l'empreinte : le passé gardé ne sert plus.
    empreinte = (aujourdhui, debut, round(solde, 2), len(rows), sum(p.get("status") == "closed" for p in rows))
    garde = _PASSE.get((uid, periode))
    if garde and garde[1] == empreinte and time.monotonic() - garde[0] < _PASSE_SECONDES:
        points = garde[2]
    else:
        points, corps["sans_cours"] = await _passe(rows, solde, debut, aujourdhui)
        if not corps["sans_cours"]:
            if len(_PASSE) >= _PASSE_MAX:
                _PASSE.pop(min(_PASSE, key=lambda k: _PASSE[k][0]), None)
            _PASSE[(uid, periode)] = (time.monotonic(), empreinte, points)
    if not points:
        # Compte ouvert aujourd'hui, ou aucune clôture connue : la valeur de ce
        # matin est vraie, et il faut deux points pour une droite.
        points = [{"j": aujourdhui.isoformat(), "v": pf["matin"]}]
    return {"points": [*points, maintenant], **corps}


# ── Les notes ────────────────────────────────────────────────────────────────

class Note(BaseModel):
    q: Optional[str] = ""
    t: str = ""
    # L'actif dont parle la note, quand elle en a un : la page Journal la range avec l'achat.
    s: Optional[str] = ""


@router.post("/notes")
@limiter.limit("30/minute")
async def noter(request: Request, data: Note, current_user: dict = Depends(get_current_user)):
    await init()
    uid, wid = current_user["id"], W.get_user_id(current_user)
    sujet, texte = _texte(data.q or "").strip(), _texte(data.t).strip()
    if not 1 <= len(texte) <= 2000:
        raise Refus(400, "Une note fait de 1 à 2 000 caractères.", "texte")
    if len(sujet) > 60:
        raise Refus(400, "Le sujet d'une note fait 60 caractères au plus.", "sujet")
    note = {"sujet": sujet, "texte": texte, "cree_le": _maintenant(), "symbole": _symbole(data.s) if data.s else None}
    async with W.transaction() as tx:
        await tx.verrouiller(wid)  # une note à la fois : le compte juste au-dessous reste vrai
        n = await tx.lire("SELECT COUNT(*) AS n FROM espace_notes WHERE user_id = ?", (uid,))
        if int(n[0]["n"]) >= NOTES_MAX:
            raise Refus(400, f"Votre journal est plein ({NOTES_MAX} notes). Retirez-en une pour écrire la suivante.", "limite")
        note["id"] = await tx.inserer(
            "INSERT INTO espace_notes (user_id, sujet, texte, cree_le, symbole) VALUES (?, ?, ?, ?, ?)",
            (uid, sujet, texte, note["cree_le"], note["symbole"]))
    return {"ok": True, "note": _note(note)}


@router.delete("/notes/{note_id}")
@limiter.limit("60/minute")
async def oter_note(request: Request, note_id: int, current_user: dict = Depends(get_current_user)):
    await init()
    if not 0 < note_id < 2**31:
        raise Refus(404, "Cette note n'existe plus.", "note")
    async with W.transaction() as tx:
        if not await tx.ecrire("DELETE FROM espace_notes WHERE id = ? AND user_id = ?", (note_id, current_user["id"])):
            raise Refus(404, "Cette note n'existe plus.", "note")
    return {"ok": True}
