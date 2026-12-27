"""Les gestes que la façade signale : une leçon, une partie, la presse…

Le site sait ainsi ce que les gens font, en gros, sans jamais savoir quoi :
le corps ne porte qu'un mot d'une liste fermée, ni l'actif, ni la question,
ni le texte (services/evenements.py pour le comptage).
"""
from typing import Literal

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from slowapi import Limiter

from ..limite import cle_client  # voir limite.py
from ..services import evenements, surveillance
from .auth import get_current_user
from .missions import cocher

router = APIRouter()
limiter = Limiter(key_func=cle_client)


class Geste(BaseModel):
    type: Literal["jeu", "presse", "strategie", "nord", "lecon", "analyse"]


class Panne(BaseModel):
    ou: str = Field(max_length=200)
    quoi: str = Field(max_length=300)


@router.post("/panne")
@limiter.limit("6/minute")
async def signaler_panne(request: Request, panne: Panne):
    """Une page a cassé dans un navigateur : l'endroit et l'erreur, sans compte ni contenu.

    Sans connexion : la page qui casse peut être celle de la connexion."""
    surveillance.noter_page(panne.ou, panne.quoi, request.headers.get("user-agent") or "")
    return {"ok": True}


@router.post("")
@limiter.limit("30/minute")
async def signaler_geste(request: Request, geste: Geste, current_user: dict = Depends(get_current_user)):
    """Compte un geste, au plus un par type et par dix minutes."""
    await evenements.noter(current_user["id"], geste.type)
    if geste.type == "nord":
        await cocher(current_user, "ai_chat")
    return {"ok": True}
