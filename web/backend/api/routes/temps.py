"""« Remonter le temps » : les vrais cours du passé, un marché à la fois.

Le jeu fait rejouer des années de vrais prix. Il lui faut vingt ans de bougies
du jour pour cinq marchés : trop pour les redemander à chaque partie, et assez
peu pour tenir dans un fichier chacun.

L'ÉCRITURE EST CELLE DE `web/frontend/scripts/prix.py`, que relit la fonction
`deplier` de la façade (espace/passe.js) : l'écart avec la veille, l'ouverture,
puis ce qui dépasse en haut et en bas, sur 90 signes. Quarante kilo-octets pour
cinq mille jours. Changer un signe ici, c'est casser la lecture là-bas.

UNE COPIE PAR JOUR. Elle est gardée sur le disque et en mémoire, refaite en
tâche de fond quand la date change (à minuit, temps universel). Si la source se
tait, la dernière copie est servie : à un jour près, le passé ne change pas.
Le dossier est celui de DONNEES_DIR ; sans ce réglage, un dossier temporaire,
et la copie est refaite après une mise en ligne.
"""
from __future__ import annotations

import asyncio
import csv
import io
import json
import logging
import math
import os
import tempfile
import time
import urllib.parse
import uuid
import zipfile
from contextlib import asynccontextmanager, suppress
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from slowapi import Limiter

from ..limite import cle_client  # voir limite.py
from .auth import get_current_user

logger = logging.getLogger(__name__)
limiter = Limiter(key_func=cle_client)

# symbole, premier jour, unités : (à partir de quel prix, plus petite unité gardée)
PASSES: dict[str, tuple[str, str, list[tuple[float, float]]]] = {
    "or": ("GC=F", "2006-01-01", [(0, .1)]),
    "btc": ("BTC-USD", "2014-09-17", [(0, .1), (3000, 1)]),
    "cac": ("^FCHI", "2006-01-01", [(0, .1)]),
    "aapl": ("AAPL", "2006-01-01", [(0, .001), (30, .01)]),
    "eurusd": ("BCE", "2006-01-01", [(0, .0001)]),
}
_BCE = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist.zip"
_YAHOO = "https://query1.finance.yahoo.com/v8/finance/chart/"
_JOUR = timedelta(days=1)

Ligne = tuple[date, float, float, float, float]  # jour, ouverture, haut, bas, clôture


# ── Lire la source ───────────────────────────────────────────────────────────

def _telecharger(url: str) -> bytes:
    r = httpx.get(url, headers={"User-Agent": "Mozilla/5.0"}, timeout=20, follow_redirects=True)
    r.raise_for_status()
    return r.content


def _lignes_bce(debut: date, auj: date) -> list[Ligne]:
    """Un seul cours par jour : la bougie va de la veille à ce cours."""
    with zipfile.ZipFile(io.BytesIO(_telecharger(_BCE))) as z, z.open(z.namelist()[0]) as f:
        t = list(csv.reader(io.TextIOWrapper(f, "utf8")))
    j = t[0].index("USD")
    cours = sorted((date.fromisoformat(x[0]), float(x[j])) for x in t[1:]
                   if len(x) > j and x[j] not in ("", "N/A") and debut <= date.fromisoformat(x[0]) < auj)
    out, veille = [], None
    for jour, c in cours:
        o = c if veille is None else veille
        out.append((jour, o, max(c, o), min(c, o), c))
        veille = c
    return out


def _lignes_yahoo(symbole: str, debut: date, auj: date) -> list[Ligne]:
    minuit = datetime(debut.year, debut.month, debut.day, tzinfo=timezone.utc)
    url = (f"{_YAHOO}{urllib.parse.quote(symbole)}?period1={int(minuit.timestamp())}"
           f"&period2={int(time.time())}&interval=1d")
    r = json.loads(_telecharger(url))["chart"]["result"][0]
    q = r["indicators"]["quote"][0]
    out: list[Ligne] = []
    for i, t in enumerate(r["timestamp"]):
        o, h, b, c = (q[x][i] for x in ("open", "high", "low", "close"))
        jour = datetime.fromtimestamp(t, timezone.utc).date()
        if None in (o, h, b, c) or min(o, h, b, c) <= 0 or not debut <= jour < auj:
            continue
        if out and jour <= out[-1][0]:
            continue  # deux bougies pour un même jour : la première
        # Le cours de clôture de l'or est fixé à part : il tombe parfois hors de la bougie.
        out.append((jour, o, max(h, o, c), min(b, o, c), c))
    return out


def lignes(ident: str) -> list[Ligne]:
    """Les bougies du jour, sans celle d'aujourd'hui, qui n'est pas finie."""
    symbole, debut, _ = PASSES[ident]
    auj = datetime.now(timezone.utc).date()
    if symbole == "BCE":
        return _lignes_bce(date.fromisoformat(debut), auj)
    return _lignes_yahoo(symbole, date.fromisoformat(debut), auj)


# ── L'écriture serrée ────────────────────────────────────────────────────────

# 45 signes pour finir un nombre, 45 pour dire qu'il continue.
SIGNES = "".join(chr(i) for i in range(35, 127) if chr(i) not in "'\\")


def _nombre(v: int) -> str:
    s = ""
    while v >= 45:
        s += SIGNES[45 + v % 45]
        v //= 45
    return s + SIGNES[v]


def _zig(v: int) -> int:
    return v * 2 if v >= 0 else -v * 2 - 1


def ecrire(l: list[Ligne], unites: list[tuple[float, float]], tous: bool) -> dict:
    """`tous` : ce marché cote aussi le week-end."""
    trous: list[int] = []
    ech: list[list] = []
    texte: list[str] = []
    u: float | None = None
    avant = 0
    jour = l[0][0]
    for i, (j, o, h, b, c) in enumerate(l):
        # Les jours où l'on s'attendait à un prix et où il n'y en a pas : les fériés.
        while jour < j:
            if tous or jour.weekday() < 5:
                trous.append((jour - l[0][0]).days)
            jour += _JOUR
        jour = j + _JOUR
        n = next(v for p, v in reversed(unites) if c >= p) if u is None else u
        for p, v in unites:
            if c >= p and v > (u or 0):
                n = v
        if n != u:
            # La veille dans la nouvelle unité, calculée comme la recalcule
            # `deplier` : depuis la valeur déjà arrondie. La reprendre du vrai
            # cours pouvait donner un cran d'écart, et décaler toute la suite.
            avant = math.floor(avant * u / n + .5) if u is not None else 0
            u = n
            ech.append([i, u])
        O, H, B, C = (round(x / u) for x in (o, h, b, c))
        H, B = max(H, O, C), min(B, O, C)
        texte.append(_nombre(_zig(C - avant)) + _nombre(_zig(O - avant))
                     + _nombre(H - max(O, C)) + _nombre(min(O, C) - B))
        avant = C
    ecarts = [trous[0]] + [b - a for a, b in zip(trous, trous[1:])] if trous else []
    return {"de": l[0][0].isoformat(), "tous": int(tous), "trous": ecarts, "ech": ech, "p": "".join(texte)}


# ── La copie ─────────────────────────────────────────────────────────────────

# {marché: {"fait_le": "2026-12-24", "jours": 5231, "fin": "2026-12-23", "objet": {…}, "octets": b"…"}}
_memoire: dict[str, dict] = {}
_essais: dict[str, float] = {}
_en_cours: dict[str, asyncio.Task] = {}
REPOS = 900.0        # après un échec, quand une copie existe
REPOS_SANS = 30.0    # après un échec, quand il n'y a rien à montrer
ATTENTE = 22.0       # la page renonce à vingt-six secondes


def dossier() -> Path:
    racine = os.getenv("DONNEES_DIR")
    return (Path(racine) if racine else Path(tempfile.gettempdir()) / "tdb-donnees") / "temps"


def _aujourdhui() -> str:
    return datetime.now(timezone.utc).date().isoformat()


def _ranger(ident: str, copie: dict) -> dict:
    copie = {**copie, "octets": json.dumps(copie["objet"], separators=(",", ":")).encode()}
    _memoire[ident] = copie
    return copie


def _du_disque(ident: str) -> dict | None:
    try:
        copie = json.loads((dossier() / f"{ident}.json").read_text("ascii"))
        date.fromisoformat(copie["fait_le"]), date.fromisoformat(copie["fin"]), int(copie["jours"])
        if set(copie["objet"]) != {"de", "tous", "trous", "ech", "p"} or not copie["objet"]["p"]:
            return None
        return copie
    except FileNotFoundError:
        return None
    except Exception as e:
        logger.warning("temps %s : copie illisible (%s)", ident, type(e).__name__)
        return None


def _sur_disque(ident: str, copie: dict) -> None:
    """D'un seul geste : un arrêt au milieu ne laisse pas un demi-fichier."""
    d = dossier()
    essai = d / f"{ident}.{uuid.uuid4().hex}.essai"
    try:
        d.mkdir(parents=True, exist_ok=True)
        essai.write_text(json.dumps(copie, separators=(",", ":")), "ascii")
        os.replace(essai, d / f"{ident}.json")
    except OSError as e:
        logger.warning("temps %s : copie non gardée sur le disque (%s)", ident, type(e).__name__)
        with suppress(OSError):
            essai.unlink()


def _refaire(ident: str) -> dict:
    """Télécharge, écrit et range. Lève si la source se tait ou répond mal."""
    ancienne = _memoire.get(ident)
    l = lignes(ident)
    if len(l) < 2:
        raise ValueError("aucun cours")
    # Une réponse tronquée ne remplace pas vingt ans de cours.
    if ancienne and (len(l) < ancienne["jours"] * .98 or l[-1][0].isoformat() < ancienne["fin"]
                     or l[0][0].isoformat() > ancienne["objet"]["de"]):
        raise ValueError(f"réponse incomplète : {len(l)} jours")
    copie = {"fait_le": _aujourdhui(), "jours": len(l), "fin": l[-1][0].isoformat(),
             "objet": ecrire(l, PASSES[ident][2], tous=ident == "btc")}
    _sur_disque(ident, copie)
    return copie


async def _tache(ident: str) -> dict:
    copie = await asyncio.get_running_loop().run_in_executor(None, _refaire, ident)
    return _ranger(ident, copie)


def _lancer(ident: str) -> asyncio.Task:
    """Un seul téléchargement par marché, même si dix parties commencent ensemble."""
    t = _en_cours.get(ident)
    if t is None or t.done() or t.get_loop() is not asyncio.get_running_loop():
        _essais[ident] = time.monotonic()
        t = asyncio.create_task(_tache(ident))
        t.add_done_callback(lambda t: t.cancelled() or not t.exception()
                            or logger.warning("temps %s : %s", ident, type(t.exception()).__name__))
        _en_cours[ident] = t
    return t


def _repose(ident: str, duree: float) -> bool:
    return ident in _essais and time.monotonic() - _essais[ident] < duree


async def _copie(ident: str) -> dict | None:
    if ident not in _memoire:
        copie = await asyncio.get_running_loop().run_in_executor(None, _du_disque, ident)
        if copie and ident not in _memoire:
            _ranger(ident, copie)
    return _memoire.get(ident)


async def tour() -> None:
    """Refait les copies d'hier, une à une. Ne lève jamais."""
    for ident in PASSES:
        try:
            copie = await _copie(ident)
            if (copie is None or copie["fait_le"] != _aujourdhui()) and not _repose(ident, REPOS):
                await asyncio.shield(_lancer(ident))
                await asyncio.sleep(2)
        except Exception as e:
            logger.info("temps %s : à refaire plus tard (%s)", ident, type(e).__name__)


async def _boucle() -> None:
    # Après la démo de l'accueil, qui demande elle aussi des cours au démarrage.
    await asyncio.sleep(120)
    while True:
        await tour()
        await asyncio.sleep(600)


@asynccontextmanager
async def _vie(_app):
    tache = asyncio.create_task(_boucle())
    try:
        yield
    finally:
        tache.cancel()


# La tâche de fond vit avec le routeur : le site la démarre et l'arrête avec lui.
router = APIRouter(lifespan=_vie)


@router.get("/{ident}")
@limiter.limit("60/minute")
async def temps(request: Request, ident: str, current_user: dict = Depends(get_current_user)):
    if ident not in PASSES:
        raise HTTPException(status_code=404, detail="Ce marché n'est pas dans le jeu.")
    copie = await _copie(ident)
    if copie and copie["fait_le"] != _aujourdhui() and not _repose(ident, REPOS):
        _lancer(ident)  # la copie d'hier part tout de suite, la prochaine sera fraîche
    if copie is None:
        t = _en_cours.get(ident)
        if (t is None or t.done()) and _repose(ident, REPOS_SANS):
            t = None
        else:
            t = _lancer(ident)
        try:
            copie = await asyncio.wait_for(asyncio.shield(t), ATTENTE) if t else None
        except Exception:
            copie = None
    if copie is None:
        raise HTTPException(status_code=503, detail="Les prix du passé n'arrivent pas pour le moment. "
                                                    "Réessayez dans quelques minutes.")
    return Response(copie["octets"], media_type="application/json",
                    headers={"Cache-Control": "private, max-age=3600"})
