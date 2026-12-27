"""Les stratégies des utilisateurs : vérifier, tester, sauvegarder, appliquer.

Le calcul est dans _strategie.py ; ici, l'accès aux cours, à la base et au
compte. Une stratégie ACTIVE est celle que Nord prend en compte ailleurs sur
le site : il la surveille, et sur la page d'analyse il dit si elle se
déclenche sur l'actif, avec son stop et son objectif. Une seule à la fois.

Une stratégie arrive sous deux formes. L'atelier de la façade envoie la
sienne (`origine`), gardée telle quelle, et le serveur en tire les règles.
L'ancienne page envoie des `regles`, et l'origine est fabriquée à la lecture.
Dans les deux cas, `lire` est le seul endroit qui dit ce que vaut une ligne.
"""

from __future__ import annotations

import asyncio
import json
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Annotated, Optional

from fastapi import APIRouter, Depends, HTTPException, Path, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from slowapi import Limiter

from .. import database as base
from ..database import USE_POSTGRES, execute_query, init_web_tables
from ..limite import cle_client
from .auth import get_current_user
from ._prices import fetch_ohlcv
from . import _strategie as S
from ._rejeu import executer

router = APIRouter()
limiter = Limiter(key_func=cle_client)

STRATEGIES_MAX = 10
_PERIODE = {"1d": ("5y", "1d"), "1wk": ("10y", "1wk")}
_VERROU = 8115        # pour ne pas croiser un autre verrou de la même base
ID_MAX = 2**31 - 1    # au-delà, PostgreSQL refuse le nombre et répondait par une erreur
Identifiant = Annotated[int, Path(ge=1, le=ID_MAX)]


class Regles(BaseModel):
    regles: dict


class Sauvegarde(BaseModel):
    regles: Optional[dict] = None
    origine: Optional[dict] = None
    id: Optional[int] = Field(None, ge=0, le=ID_MAX)


class Activation(BaseModel):
    active: Optional[bool] = None


def _refus(statut: int, code: str, texte: str) -> JSONResponse:
    return JSONResponse(status_code=statut, content={"detail": texte, "code": code})


@asynccontextmanager
async def _seul(uid: int):
    """Une écriture à la fois par compte. Sans cela, deux enregistrements au
    même instant passaient tous les deux la limite de dix, et deux activations
    pouvaient laisser deux stratégies actives. Rend une fonction qui lit et
    écrit dans la même transaction : tout est gardé, ou rien."""
    await init_web_tables()
    if USE_POSTGRES:
        pool = await base._get_pool()
        async with pool.acquire() as conn, conn.transaction():
            await conn.execute("SELECT pg_advisory_xact_lock($1::int, $2::int)", _VERROU, uid)

            async def faire(requete: str, params: tuple = ()) -> list[dict]:
                return [dict(r) for r in await conn.fetch(base._to_pg(requete), *params)]
            yield faire
    else:
        import aiosqlite
        async with aiosqlite.connect(base.DATABASE_PATH, isolation_level=None, timeout=20) as conn:
            conn.row_factory = aiosqlite.Row
            await conn.execute("BEGIN IMMEDIATE")

            async def faire(requete: str, params: tuple = ()) -> list[dict]:
                async with conn.execute(requete, params) as curseur:
                    return [dict(r) for r in await curseur.fetchall()]
            try:
                yield faire
            except BaseException:
                await conn.execute("ROLLBACK")
                raise
            await conn.execute("COMMIT")


_pret = False


async def _table() -> None:
    global _pret
    if _pret:
        return
    cle = "SERIAL PRIMARY KEY" if USE_POSTGRES else "INTEGER PRIMARY KEY AUTOINCREMENT"
    async with _seul(0) as faire:
        await faire(f"""
            CREATE TABLE IF NOT EXISTS strategies (
                id {cle},
                user_id INTEGER NOT NULL,
                nom TEXT NOT NULL,
                regles TEXT NOT NULL,
                active INTEGER DEFAULT 0,
                dernier_test TEXT,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL,
                origine TEXT
            )
        """)
        # La table existait avant `origine`.
        if USE_POSTGRES:
            await faire("ALTER TABLE strategies ADD COLUMN IF NOT EXISTS origine TEXT")
        elif not any(c["name"] == "origine" for c in await faire("PRAGMA table_info(strategies)")):
            await faire("ALTER TABLE strategies ADD COLUMN origine TEXT")
    _pret = True


def _json(texte) -> Optional[dict]:
    try:
        d = json.loads(texte) if texte else None
        # Un nombre infini ou un demi-caractère se garde en base mais ne
        # s'envoie pas : une seule ligne ainsi faite fermait toute la liste.
        json.dumps(d, allow_nan=False, ensure_ascii=False).encode("utf-8")
    except (TypeError, ValueError):
        return None
    return d if isinstance(d, dict) else None


def _regles_et_origine(r: dict) -> tuple[dict, Optional[dict], list[str]]:
    """Ce que dit une ligne de la table : ses règles, son origine, et ce qui
    change en passant de l'une à l'autre. Quand la façade a envoyé la sienne,
    les règles en sont tirées à chaque lecture : elles ne peuvent pas diverger."""
    gardee = _json(r.get("origine"))
    if gardee is not None:
        try:
            origine, _ = S.lire_origine(gardee)
            return S.vers_regles(origine), origine, []
        except S.OrigineInvalide:
            pass
    regles = S.normaliser(_json(r.get("regles")) or {})
    origine, ecarts = S.vers_origine(regles)
    return regles, origine, ecarts


def regles_de(r: dict) -> dict:
    """Les règles d'une ligne de la table, pour la veille."""
    return _regles_et_origine(r)[0]


def lire(r: dict) -> dict:
    """Une ligne de la table, telle que le site la reçoit."""
    regles, origine, ecarts = _regles_et_origine(r)
    ignores = regles.pop("ignores")
    possible, raison = S.surveillable(regles)
    active = bool(r.get("active"))
    if origine is not None:
        # L'interrupteur de la façade reflète la surveillance réelle.
        origine["veille"] = active and possible
    return {"id": r["id"], "nom": r.get("nom") or regles["nom"], "active": active, "regles": regles,
            "origine": origine, "lecture_seule": origine is None, "ecarts": ecarts,
            "surveillable": possible, "raison": raison, "ignores": ignores,
            "dernier_test": _json(r.get("dernier_test")), "updated_at": r.get("updated_at"), "maj": r.get("updated_at")}


async def lire_toutes(uid: int) -> list[dict]:
    """Les stratégies d'un compte, la plus récente d'abord."""
    await _table()
    rows = await execute_query("SELECT * FROM strategies WHERE user_id = ? ORDER BY updated_at DESC, id DESC", (uid,))
    return [lire(r) for r in rows or []]


def _recues(regles: dict) -> tuple[dict, list[dict], list[dict]]:
    """Des règles reçues : nettoyées, ce qui n'a pas été gardé, et les avis."""
    r = S.normaliser(regles)
    ignores = r.pop("ignores")
    return r, ignores, S.verifier(r)


# Ce qui empêche un rejeu sur le serveur, dit avant tout calcul.
def _trop_rapide(regles: dict) -> Optional[str]:
    return None if regles["unite"] in _PERIODE else (
        "Les rythmes de 5 et 15 minutes se rejouent dans l'atelier, pas sur le serveur.")


def _periode(regles: dict) -> tuple[str, str]:
    """L'atelier rejoue cinq ans avec des moyennes déjà chaudes : il lui faut
    les années d'avant. Ses semaines sont faites avec les bougies du jour."""
    return ("10y", "1d") if regles["calcul"] == "atelier" else _PERIODE[regles["unite"]]


def periode_du_signal(regles: dict) -> tuple[str, str]:
    """Les cours à lire pour savoir si elle se déclenche aujourd'hui."""
    if regles["unite"] != "1wk":
        return "2y", "1d"
    return "10y", "1d" if regles["calcul"] == "atelier" else "1wk"


def _decrire(regles: dict) -> dict:
    return {"conditions": [S.decrire_condition(c) for c in regles["conditions"]],
            "sortie": S.decrire_condition(regles["sortie"]) if regles["sortie"] else None,
            "unite": S.UNITES.get(regles["unite"]) or S.RAPIDES[regles["unite"]]}


@router.post("/verifier")
@limiter.limit("60/minute")
async def verifier(request: Request, data: Regles, current_user: dict = Depends(get_current_user)):
    """Ce que Nord relève dans la stratégie, avant tout test."""
    regles, ignores, avis = _recues(data.regles)
    return {"regles": regles, "avis": avis, "bloquante": S.bloquante(avis), "description": _decrire(regles),
            "ignores": ignores}


@router.post("/backtest")
@limiter.limit("6/minute")
async def backtest(request: Request, data: Regles, current_user: dict = Depends(get_current_user)):
    """Rejoue la stratégie sur des années de cours réels."""
    regles, ignores, avis = _recues(data.regles)
    if S.bloquante(avis):
        return {"regles": regles, "avis": avis, "bloquante": True, "resultat": None, "ignores": ignores}
    if raison := _trop_rapide(regles):
        return _refus(400, "rythme", raison)
    periode, intervalle = _periode(regles)

    async def un(symbol: str) -> dict:
        try:
            hist = await fetch_ohlcv(symbol, period=periode, interval=intervalle)
        except Exception:
            hist = None
        if hist is None or len(hist) < 80:
            return {"symbol": symbol, "trades": [], "erreur": "Pas assez de cours pour cet actif."}
        # Dans des processus à part : les actifs se calculent vraiment en même
        # temps, et le reste du serveur n'attend pas derrière le calcul.
        r = await executer(S.rejouer, hist, regles, symbol)
        r.pop("masques", None)
        return r

    par_actif = await asyncio.gather(*[un(a) for a in regles["actifs"]])
    resultat = S.synthese(par_actif, regles)
    resultat["par_actif"] = [{
        "symbol": r["symbol"], "trades": len(r.get("trades") or []),
        "r_total": round(sum(t["r"] for t in r.get("trades") or []), 2),
        "debut": r.get("debut"), "fin": r.get("fin"), "erreur": r.get("erreur"),
    } for r in par_actif]
    return {"regles": regles, "avis": avis, "bloquante": False, "resultat": resultat,
            "description": _decrire(regles), "ignores": ignores}


class Film(BaseModel):
    regles: dict
    symbol: str


@router.post("/film")
@limiter.limit("12/minute")
async def film(request: Request, data: Film, current_user: dict = Depends(get_current_user)):
    """Le détail bougie par bougie d'un actif, pour rejouer le test pas à pas."""
    regles, _, avis = _recues(data.regles)
    if S.bloquante(avis):
        raise HTTPException(status_code=400, detail="Corrigez d'abord les erreurs que Nord signale.")
    if raison := _trop_rapide(regles):
        return _refus(400, "rythme", raison)
    symbol = data.symbol.strip().upper()
    if not S.SYMBOLE.fullmatch(symbol):
        raise HTTPException(status_code=400, detail="Symbole invalide.")
    periode, intervalle = _periode(regles)
    try:
        hist = await fetch_ohlcv(symbol, period=periode, interval=intervalle)
    except Exception:
        hist = None
    if hist is None or len(hist) < 80:
        return {"symbol": symbol, "erreur": "Pas assez de cours pour cet actif."}
    return await executer(S.film, hist, regles, symbol)


@router.get("")
async def lister(current_user: dict = Depends(get_current_user)):
    return {"strategies": await lire_toutes(current_user["id"]), "max": STRATEGIES_MAX}


def _lire_envoi(data: Sauvegarde) -> tuple[dict, Optional[dict], list[dict], list[dict]]:
    """Les règles à garder, l'origine si la façade l'a envoyée, ce qui n'a pas
    été gardé, et les avis. Lève OrigineInvalide si elle ne se comprend pas."""
    if data.origine is None:
        regles, ignores, avis = _recues(data.regles or {})
        if S.bloquante(avis):
            raise S.OrigineInvalide("Corrigez d'abord les erreurs que Nord signale.")
        return regles, None, ignores, avis
    origine, ignores = S.lire_origine(data.origine)
    if data.regles is not None:
        ignores = ignores + [{"champ": "regles", "raison": "les règles sont tirées de l'origine, celles-ci sont laissées"}]
    regles = S.vers_regles(origine)
    ignores = ignores + regles.pop("ignores")
    # Des conditions qui s'excluent n'empêchent pas de garder son travail : la
    # façade les laisse passer, et l'avis dit qu'elle n'achètera jamais.
    return regles, origine, ignores, S.verifier(regles)


@router.post("")
async def sauvegarder(data: Sauvegarde, current_user: dict = Depends(get_current_user)):
    """Enregistre une stratégie (nouvelle, ou modifiée si `id`).

    `origine` : l'objet de l'atelier, il suffit. `regles` : l'ancienne forme ;
    le résumé du dernier test est gardé avec elle, s'il est dans `regles._test`."""
    if data.origine is None and data.regles is None:
        return _refus(400, "strategie_invalide", "Il manque la stratégie à enregistrer.")
    if data.origine is not None and len(json.dumps(data.origine, ensure_ascii=False).encode("utf-8", "replace")) > S.ORIGINE_MAX:
        return _refus(413, "trop_long", "Cette stratégie est trop longue pour être gardée.")
    try:
        regles, origine, ignores, avis = _lire_envoi(data)
    except S.OrigineInvalide as e:
        return _refus(400, "strategie_invalide", str(e))
    test = (data.regles or {}).get("_test") if origine is None else None
    test_json = json.dumps(test) if isinstance(test, dict) else None
    # Un résumé trop long serait coupé au milieu, ou illisible au retour : il n'est pas gardé, et c'est dit.
    if test_json is not None and (len(test_json) > 20000 or _json(test_json) is None):
        test_json = None
        ignores = ignores + [{"champ": "_test", "raison": "résumé du test trop long ou illisible, non gardé"}]
    regles_json = json.dumps(regles)
    origine_json = json.dumps(origine) if origine is not None else None
    possible, _ = S.surveillable(regles)
    now = datetime.now(timezone.utc).isoformat()
    uid = current_user["id"]
    await _table()
    async with _seul(uid) as faire:
        if data.id:
            avant = await faire("SELECT * FROM strategies WHERE id = ? AND user_id = ?", (data.id, uid))
            if not avant:
                return _refus(404, "introuvable", "Stratégie introuvable.")
            # Un résumé de test ne vaut que pour les règles qu'il a testées.
            if test_json is None and not _memes_regles(regles_de(avant[0]), regles):
                garde = None
            else:
                garde = test_json or avant[0].get("dernier_test")
            # Passée à un rythme que le serveur ne suit pas, elle n'est plus surveillée.
            active = 1 if avant[0].get("active") and possible else 0
            await faire(
                "UPDATE strategies SET nom = ?, regles = ?, origine = ?, dernier_test = ?, active = ?, updated_at = ? "
                "WHERE id = ? AND user_id = ?",
                (regles["nom"], regles_json, origine_json, garde, active, now, data.id, uid))
            sid = data.id
        else:
            deja = await faire("SELECT id, active FROM strategies WHERE user_id = ?", (uid,))
            if len(deja) >= STRATEGIES_MAX:
                return _refus(400, "limite",
                              f"{STRATEGIES_MAX} stratégies au maximum : supprimez-en une pour en créer une autre.")
            # La première devient active, sauf si la façade montre son
            # interrupteur éteint : on ne prévient pas quelqu'un à son insu.
            voulue = data.origine.get("veille") if data.origine is not None else None
            premiere = not deja if voulue is None else voulue is True and not any(d["active"] for d in deja)
            await faire(
                "INSERT INTO strategies (user_id, nom, regles, origine, active, dernier_test, created_at, updated_at) "
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (uid, regles["nom"], regles_json, origine_json, 1 if premiere and possible else 0, test_json, now, now))
            sid = (await faire("SELECT MAX(id) AS id FROM strategies WHERE user_id = ?", (uid,)))[0]["id"]
        row = await faire("SELECT * FROM strategies WHERE id = ?", (sid,))
    return {"strategie": lire(row[0]), "avis": avis, "ignores": ignores}


def _memes_regles(a: dict, b: dict) -> bool:
    """Les mêmes règles, au nom près."""
    hors = ("nom", "ignores")
    return {k: v for k, v in a.items() if k not in hors} == {k: v for k, v in b.items() if k not in hors}


@router.delete("/{sid}")
async def supprimer(sid: Identifiant, current_user: dict = Depends(get_current_user)):
    await _table()
    async with _seul(current_user["id"]) as faire:
        await faire("DELETE FROM strategies WHERE id = ? AND user_id = ?", (sid, current_user["id"]))
    return {"ok": True}


@router.post("/{sid}/activer")
async def activer(sid: Identifiant, data: Optional[Activation] = None, current_user: dict = Depends(get_current_user)):
    """Une seule stratégie active : celle que Nord surveille.
    `{"active": true|false}` dit ce que l'on veut, et le redire ne change rien.
    Sans corps, c'est une bascule : réactiver l'active la met en pause."""
    await _table()
    uid = current_user["id"]
    async with _seul(uid) as faire:
        row = await faire("SELECT * FROM strategies WHERE id = ? AND user_id = ?", (sid, uid))
        if not row:
            return _refus(404, "introuvable", "Stratégie introuvable.")
        voulu = data.active if data is not None and data.active is not None else not row[0].get("active")
        if not voulu:
            await faire("UPDATE strategies SET active = 0 WHERE id = ? AND user_id = ?", (sid, uid))
            return {"id": sid, "active": False}
        possible, raison = S.surveillable(regles_de(row[0]))
        if not possible:
            return _refus(400, "non_surveillable", raison)
        await faire("UPDATE strategies SET active = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE user_id = ?", (sid, uid))
    return {"id": sid, "active": True}


@router.get("/active/signal")
@limiter.limit("30/minute")
async def signal(request: Request, symbol: str, current_user: dict = Depends(get_current_user)):
    """La stratégie active se déclenche-t-elle sur cet actif aujourd'hui ?"""
    await _table()
    rows = await execute_query("SELECT * FROM strategies WHERE user_id = ? AND active = 1 LIMIT 1",
                               (current_user["id"],))
    if not rows:
        autres = await execute_query("SELECT COUNT(*) AS n FROM strategies WHERE user_id = ?", (current_user["id"],))
        return {"strategie": None, "autres": int(autres[0]["n"])}
    st = lire(rows[0])
    symbol = symbol.strip().upper()
    if not S.SYMBOLE.fullmatch(symbol):
        raise HTTPException(status_code=400, detail="Symbole invalide.")
    if not st["surveillable"]:
        return {"strategie": {"id": st["id"], "nom": st["nom"]}, "signal": {"possible": False, "raison": st["raison"]}}
    periode, intervalle = periode_du_signal(st["regles"])
    try:
        hist = await fetch_ohlcv(symbol, period=periode, interval=intervalle)
    except Exception:
        hist = None
    if hist is None or len(hist) < 60:
        return {"strategie": {"id": st["id"], "nom": st["nom"]}, "signal": {"possible": False,
                "raison": "Pas assez de cours pour appliquer la stratégie à cet actif."}}
    sig = await asyncio.get_running_loop().run_in_executor(None, S.signal_du_jour, S.preparer(hist, st["regles"], symbol),
                                                            st["regles"], None)
    if sig.get("plan") and sig["plan"]["objectif"] is None:
        # L'écran d'analyse attend un objectif dans `plan` et s'arrêterait sans
        # lui : un plan qui n'en a pas voyage sous un autre nom.
        sig["plan"], sig["plan_sans_objectif"] = None, sig["plan"]
    return {
        "strategie": {"id": st["id"], "nom": st["nom"], "regles": st["regles"],
                      "testee_sur": st["regles"]["actifs"], "dernier_test": st["dernier_test"]},
        "signal": sig,
    }
