"""La presse du matin : des titres français, une source, une heure, un lien.

Jamais le résumé : l'article se lit chez la rédaction qui l'a écrit. Le tri
(« Pour vous, ce matin ») se fait dans la page, avec les mondes choisis ; le
serveur ne sait donc pas qui lit quoi.

Un seul cache pour tout le monde, relu au plus toutes les dix minutes. Quand
il a vieilli, il est servi tel quel et la relecture part derrière : personne
n'attend les journaux. Si les flux se taisent, la liste est vide : un titre
inventé, même en exemple, serait pire que rien.
"""
from __future__ import annotations

import asyncio
import time
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Query, Request
from slowapi import Limiter

from ..limite import cle_client  # voir limite.py
from ..services import depeches, news_fetcher
from .auth import get_current_user

router = APIRouter()
limiter = Limiter(key_func=cle_client)

DUREE = 600        # dix minutes
APRES_PANNE = 60   # tous les flux muets : on retente au bout d'une minute

_cache: dict = {"titres": [], "lu_a": None, "jusqu_a": 0.0}
_relecture: asyncio.Task | None = None


async def _relire() -> None:
    maintenant = time.monotonic()
    try:
        titres = await news_fetcher.titres_du_matin()
    except Exception:
        titres = None
    if titres is None:
        # On garde l'ancien résultat, avec son heure à lui.
        _cache["jusqu_a"] = maintenant + APRES_PANNE
        return
    _cache.update(titres=news_fetcher.trier_titres(titres), jusqu_a=maintenant + DUREE,
                  lu_a=datetime.now(timezone.utc).isoformat())


def _lancer_relecture() -> asyncio.Task:
    """Une seule relecture à la fois, partagée par tous ceux qui l'attendent."""
    global _relecture
    if _relecture is None or _relecture.done() or _relecture.get_loop() is not asyncio.get_running_loop():
        _relecture = asyncio.create_task(_relire())
    return _relecture


@router.get("/matin")
@limiter.limit("30/minute")
async def presse_du_matin(request: Request, current_user: dict = Depends(get_current_user)):
    """Les titres français de moins de 36 heures, les plus récents d'abord."""
    if time.monotonic() >= _cache["jusqu_a"]:
        tache = _lancer_relecture()
        if _cache["lu_a"] is None:
            # Rien à montrer encore. Le bouclier : un visiteur qui part ne
            # coupe pas la lecture des autres.
            await asyncio.shield(tache)
    # L'âge se revérifie au moment de servir : le cache a pu attendre la nuit.
    return {"titres": news_fetcher.trier_titres(_cache["titres"]),
            "lu_a": _cache["lu_a"] or datetime.now(timezone.utc).isoformat()}


@router.get("/actifs")
@limiter.limit("20/minute")
async def presse_des_actifs(request: Request, s: str = Query(..., min_length=1, max_length=300),
                            current_user: dict = Depends(get_current_user)):
    """Les titres français récents de quelques actifs, chacun les siens : le scanner s'en sert pour dire pourquoi."""
    return {"titres": await depeches.des_actifs([x.strip().upper() for x in s.split(",") if x.strip()])}
