"""Le soir, relire ses trades : un rappel à 18 h 30 quand une position fermée
dans la journée n'a pas encore sa note au journal.

Le site enseigne qu'un trade s'apprend en le relisant, et le bilan du
vendredi compte les notes manquantes. Mais entre la clôture et le vendredi,
rien ne le rappelait : la position se fermait l'après-midi, la personne
n'était pas là, et le journal restait vide. Le rappel vient le soir même,
quand le trade est encore frais.

Une note, c'est un mot de la personne : sur la ligne de ce trade, dans une
phrase écrite depuis son espace, ou dans une entrée ajoutée à la main sur le
même actif. Le site remplit lui-même une ligne à chaque achat et à chaque
vente ; tant qu'elle ne contient que ses faits et son constat, le trade reste
« sans note » (services/mots_du_journal.py).

Un seul rappel par jour et par personne (clé « journal:AAAA-MM-JJ »), tous
les jours (la crypto se ferme aussi le week-end), et seulement s'il y a
quelque chose à relire. Chacun peut le couper dans ses réglages.
"""
from __future__ import annotations

import logging
from datetime import date, datetime, timezone

from ..database import execute_query
from ..temps import PARIS, jour_paris
from . import mots_du_journal

logger = logging.getLogger(__name__)

HEURE_DEBUT, HEURE_FIN = 18.5, 20.0


def jour_d_envoi(maintenant: datetime | None = None) -> str | None:
    """Pendant la fenêtre du soir, le jour (ISO, Paris) ; sinon None."""
    n = (maintenant or datetime.now(timezone.utc)).astimezone(PARIS)
    h = n.hour + n.minute / 60
    return n.date().isoformat() if HEURE_DEBUT <= h < HEURE_FIN else None


def sans_note(fermees: list[dict], lignes: list[dict], jour: str) -> list[dict]:
    """Les positions fermées ce jour où la personne n'a pas encore mis un mot. `lignes` : mots_du_journal.lignes."""
    return [p for p in fermees if (j := jour_paris(p.get("closed_at"))) and j.isoformat() == jour
            and not mots_du_journal.note_sur(p, lignes)]


def rediger(manquantes: list[dict], noms, jour: str) -> tuple[str, str]:
    """Le jour est écrit en toutes lettres : la cloche garde ce message, et « aujourd'hui » y serait faux dès le lendemain."""
    n = len(manquantes)
    p = manquantes[0]
    nom = noms.get(p["symbol"], p["symbol"])
    pnl = float(p.get("realized_pnl") or 0)
    from ..routes._fr import jour_fr, nombre_fr
    le = jour_fr(date.fromisoformat(jour))
    resultat = f"{nombre_fr(pnl, 2, signe=True)} €"
    if n == 1:
        titre = f"Relisez votre trade sur {nom}"
        message = (f"Fermé {le} à {resultat}, sans note au journal. Deux lignes suffisent : "
                   "ce qui était prévu, ce qui s'est passé. C'est là que l'on progresse.")
    else:
        titre = f"{n} trades fermés {le}, sans note"
        message = (f"{nom} ({resultat}) et {n - 1} autre{'s' if n > 2 else ''}. Deux lignes par trade : "
                   "ce qui était prévu, ce qui s'est passé. C'est là que l'on progresse.")
    return titre, message


_envoyes: set[str] = set()


async def envoyer(maintenant: datetime | None = None) -> int:
    """Envoie le rappel à ceux qui ont fermé un trade aujourd'hui sans le noter. Une fois par jour."""
    jour = jour_d_envoi(maintenant)
    if not jour or jour in _envoyes:
        return 0
    from .notifications import notifier
    from ..routes.market import SYMBOL_NAMES

    # Les clôtures du jour, par personne (comptes du site seulement).
    debut = (maintenant or datetime.now(timezone.utc)).astimezone(PARIS).replace(hour=0, minute=0, second=0, microsecond=0)
    rows = await execute_query(
        "SELECT user_id, symbol, realized_pnl, created_at, closed_at FROM positions WHERE status = 'closed' AND closed_at >= ?",
        (debut.astimezone(timezone.utc).isoformat(),)) or []
    par_personne: dict[int, list[dict]] = {}
    for r in rows:
        uid = str(r["user_id"])
        if not uid.startswith("web_"):
            continue
        par_personne.setdefault(int(uid[4:]), []).append(dict(r))

    n = 0
    for uid, fermees in sorted(par_personne.items()):
        try:
            manquantes = sans_note(fermees, await mots_du_journal.lignes(uid), jour)
            if not manquantes:
                continue
            titre, message = rediger(manquantes, SYMBOL_NAMES, jour)
            if await notifier(uid, "journal", titre, message, "/journal", cle=f"journal:{jour}"):
                n += 1
        except Exception as e:
            logger.info("rappel du journal non envoyé à %s : %s", uid, e)
    _envoyes.add(jour)
    return n
