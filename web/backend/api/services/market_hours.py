"""
La date et l'état des marchés, dits à l'assistant.

Un modèle n'a pas d'horloge : sans ce bloc, il annonce des marchés fermés en
pleine semaine. Les heures viennent de la table du serveur (routes/_seances.py).
Elles venaient avant de config.MARKETS, qui disait l'or ouvert le vendredi
jusqu'à minuit et fermé le dimanche soir, et l'Europe ouverte dès 8 h.
"""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

from ..routes._fr import heure_fr, jour_fr
from ..routes._seances import HORAIRES, fermeture, jour_ferme, jour_raccourci, prochaine_ouverture

PARIS = ZoneInfo("Europe/Paris")

# Le marché, et la place dont il suit les heures.
MARCHES: tuple[tuple[str, str], ...] = (
    ("Bourses européennes", "PARIS"),
    ("Bourses américaines", "NEWYORK"),
    ("Bourse de Tokyo", "TOKYO"),
    ("Devises", "DEVISES"),
    ("Or, argent, pétrole et gaz", "METAUX_ENERGIE"),
)


def _instant(d: datetime) -> str:
    p = d.astimezone(PARIS)
    if (p.hour, p.minute) == (0, 0):  # minuit appartient à la soirée qui finit
        return f"{jour_fr(p - timedelta(minutes=1))} à minuit"
    return f"{jour_fr(p)} à {heure_fr(p)}"


def build_market_context(now_utc: datetime | None = None) -> str:
    """Build a French, human-readable market-status block to ground the AI assistant."""
    now = now_utc or datetime.now(timezone.utc)
    paris = now.astimezone(PARIS)
    lines = [f"Date et heure actuelles : {jour_fr(paris)} {paris.year}, {heure_fr(paris)} (heure de Paris).",
             "État des marchés en ce moment (heures de Paris) :"]
    for nom, place in MARCHES:
        horaire = HORAIRES[place]
        ferme, fete, court = fermeture(horaire, now), jour_ferme(horaire, now), jour_raccourci(horaire, now)
        if ferme:
            etat = f"OUVERT, ferme {_instant(ferme)}" + (f" (journée raccourcie : {court.nom})" if court else "")
        else:
            etat = f"FERMÉ{f' aujourd’hui ({fete.nom})' if fete else ''}, rouvre {_instant(prochaine_ouverture(horaire, now))}"
        lines.append(f"- {nom} : {etat}")
    lines.append("- Crypto : OUVERT, jour et nuit, tous les jours")
    lines.append(
        "Les jours fériés et les demi-journées sont déjà comptés dans ces horaires. "
        "Utilise impérativement ces informations pour toute question sur "
        "l'ouverture/fermeture des marchés ou la date. Ne devine jamais la date."
    )
    return "\n".join(lines)
