"""Ce que la personne a écrit dans son journal, à part de ce que le site y écrit seul.

Chaque achat et chaque vente a sa ligne, remplie d'office : les faits avant, un
constat après, et des débuts de phrase à compléter (routes/wallet.py,
routes/_trade_review.py). Le rappel du soir, le bilan de la semaine et le défi
comptaient ces lignes comme des notes : qui n'avait jamais rien écrit lisait
« 5 notes pour 5 trades fermés », et le rappel ne partait plus.

L'écran fait la même lecture (web/frontend/src/lib/journal.ts) ; les deux sont
tenus par les mêmes exemples (web/frontend/essais/journal.json).
"""
from __future__ import annotations

import re
from datetime import datetime, timezone

from ..database import execute_query

_N = r"[\d\s.,]+"
# « Achat de 150,00 €, entrée à 186,00, stop à 183,50, objectif à 196,02. »
_OUVERTURE = re.compile(rf"(Achat|Vente) de {_N}€( avec un levier ×[\d.,]+)?, entrée à {_N}?, (stop à {_N}?|sans stop), "
                        rf"(objectif à {_N}?|sans objectif)( \(turbo\))?\.(\s|$)")
# « Achat, levier ×3. » ; avant décembre 2026, « AI.PA · achat · levier ×3 »
_ENTETE = re.compile(r"(^|\s)([\^A-Z0-9.=-]{1,30} · (achat|vente à découvert|turbo (long|short))( · .*)?"
                     r"|(Achat|Vente à découvert)(, levier ×[\d.,]+)?\.|Turbo (long|short), .+ titres à .+, barrière .+\.)$")
_FAITS = re.compile(r"^(Entrée à .+, sortie à .+ après .+\.|Plan\s?: stop .+, objectif .+\.|Aucun niveau n['’]était posé au départ\."
                    r"|Résultat\s?: .+ engagés.*\.|Clôture (automatique (sur|à)|à la main).*)$")
_QUESTION = re.compile(r"^Pourquoi suis-je entré\s?\?\s*")
_AMORCE = re.compile(r"^Ce que je (referais pareil|changerais)\s?:$")


def mots(ligne: dict) -> list[str]:
    """Les phrases de la personne dans une ligne du journal, sans les faits, le constat ni les questions sans réponse."""
    avant = []
    for brut in _OUVERTURE.sub("", ligne.get("pre_trade_notes") or "").split("\n"):
        texte = _ENTETE.sub("", brut.strip()).strip()
        if texte and not _FAITS.match(texte) and (texte := _QUESTION.sub("", texte)):
            avant.append(texte)
    apres = [x.strip() for x in (ligne.get("post_trade_notes") or "").split("\n")]
    return avant + [x for x in apres if x and not x.startswith("•") and not _AMORCE.match(x)]


async def lignes(uid: int, compte: str | None = None) -> list[dict]:
    """Toutes les lignes du journal d'une personne ; `notee` dit si elle y a mis un mot, ou une phrase dans l'espace."""
    from ..routes import espace, journal
    entrees = [dict(r) for r in await execute_query(
        "SELECT symbol, setup, entry_time, exit_time, created_at, updated_at, pre_trade_notes, post_trade_notes "
        "FROM trading_journal WHERE user_id = ?", (compte or f"web_{int(uid)}",)) or []]
    await espace.init()
    journal.ranger_les_notes(entrees, await espace.notes_de(int(uid)))
    for e in entrees:
        e["notee"] = bool(e["raisons"] or mots(e))
    return entrees


def note_sur(position: dict, entrees: list[dict]) -> bool:
    """Ce trade a-t-il un mot de la personne ? Sur sa propre ligne, reconnue à son heure d'entrée, ou dans une note
    écrite à la main sur le même actif depuis qu'il a commencé."""
    debut, actif = str(position.get("created_at") or ""), str(position.get("symbol") or "").upper()
    return any(e["notee"] and str(e.get("symbol") or "").upper() == actif
               and (e["entry_time"] == debut if e.get("entry_time") else str(e.get("created_at") or "") >= debut)
               for e in entrees)


async def ecrites(uid: int, debut: str, fin: str) -> int:
    """Combien de notes la personne a écrites entre deux instants : ses phrases, et les lignes où elle a mis un mot."""
    from ..routes import espace
    await espace.init()
    phrases = [datetime.fromtimestamp(n["j"] / 1000, timezone.utc).isoformat() for n in await espace.notes_de(int(uid))]
    quand = [str(e.get("updated_at") or e.get("created_at") or "") for e in await lignes(uid) if mots(e)]
    return sum(1 for t in phrases + quand if debut <= t < fin)
