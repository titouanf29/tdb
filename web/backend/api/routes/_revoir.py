"""Quand Nord ne propose rien : quand revenir voir.

« Je ne propose pas de position » ne suffit pas. La personne veut savoir si
c'est une affaire de minutes, d'heures, ou si cet actif ne se prêtera pas à
ce plan avant longtemps. La réponse dépend de la raison :

  · une configuration pas encore mûre (verdict neutre, rapport gain/risque
    trop faible, volatilité extrême, score trop bas) se relit à chaque
    nouvelle bougie : on dit quand la prochaine se ferme ;
  · un marché fermé ou des données qui datent de la dernière séance : on dit
    quand il rouvre ;
  · l'intraday, sans avantage mesuré : rien à attendre, c'est l'horizon qui
    ne va pas ;
  · un plan qui a déjà perdu sur cet actif, une liquidité ou un historique
    insuffisants : ce n'est pas une question d'heure, et on le dit.

Aucune heure n'est inventée : elles viennent des horaires réels des places
(_seances.py, la table de tout le serveur) et de l'unité de temps de l'analyse.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Optional
from zoneinfo import ZoneInfo

from ._fr import JOURS, heure_fr, jour_fr
from ._seances import Horaire, fin_du_jour, horaire_de, ouvert, prochaine_ouverture

PARIS = ZoneInfo("Europe/Paris")
_PAS_MIN = {"5m": 5, "15m": 15, "30m": 30, "1h": 60, "4h": 240}
_UNITE = {"5m": "de 5 minutes", "15m": "de 15 minutes", "30m": "de 30 minutes", "1h": "d'une heure",
          "4h": "de 4 heures", "1d": "du jour", "3d": "de 3 jours", "1w": "de la semaine", "1mo": "du mois"}


def _dire(cible: datetime, t: datetime) -> str:
    """« dans 25 min », « dans 3 h », « demain vers 15 h 30 », « lundi vers 9 h », « le jeudi 31 décembre vers 17 h 30 »."""
    minutes = max(1, round((cible - t).total_seconds() / 60))
    if minutes < 60:
        return f"dans {minutes} min"
    if minutes < 6 * 60:
        h = round(minutes / 60)
        return f"dans {h} h"
    loc, maintenant = cible.astimezone(PARIS), t.astimezone(PARIS)
    heure = heure_fr(loc)
    if (loc.hour, loc.minute) == (0, 0):
        # Minuit appartient à la soirée qui finit, comme à l'écran (lib/seances.ts) :
        # « demain vers 0 h » ferait revenir une journée trop tard.
        loc, heure = loc - timedelta(minutes=1), "minuit"
    ecart = (loc.date() - maintenant.date()).days
    if ecart > 6:
        # « Revenez jeudi » pour la fin du mois ramenait la personne trois semaines trop tôt.
        return f"le {jour_fr(loc)} vers {heure}"
    jour = {0: "ce soir" if loc.hour >= 18 else "aujourd'hui", 1: "demain"}.get(ecart, JOURS[loc.weekday()])
    return f"{jour} vers {heure}"


def _fin_de_periode(horaire: Optional[Horaire], t: datetime, mois: bool) -> datetime:
    """La dernière séance de la semaine, ou du mois : c'est elle qui ferme la bougie."""
    def periode(fin: datetime):
        # Une seconde avant : la crypto ferme à minuit pile, déjà le lendemain.
        d = fin - timedelta(seconds=1)
        return (d.year, d.month) if mois else tuple(d.isocalendar())[:2]
    fin = fin_du_jour(horaire, t)
    while periode(suivante := fin_du_jour(horaire, fin + timedelta(minutes=1))) == periode(fin):
        fin = suivante
    return fin


def _prochaine_bougie(timeframe: str, horaire: Optional[Horaire], t: datetime) -> datetime:
    """La clôture de la bougie en cours, marché ouvert."""
    pas = _PAS_MIN.get(timeframe)
    if pas:
        u = t.astimezone(timezone.utc)
        ecoule = (u.hour * 60 + u.minute) % pas
        return u.replace(second=0, microsecond=0) + timedelta(minutes=pas - ecoule)
    if timeframe in ("1w", "1mo"):
        return _fin_de_periode(horaire, t, mois=timeframe == "1mo")
    return fin_du_jour(horaire, t)


def quand_revenir(blocage: Optional[str], timeframe: str, symbol: str,
                  maintenant: Optional[datetime] = None) -> Optional[dict]:
    """{"texte", "a", "quand", "ferme"} : ce qu'il faut attendre, l'instant (ISO) s'il y en a un, le même en deux
    mots (« lundi vers 9 h ») pour les écrans courts, et si c'est la réouverture du marché qu'on attend."""
    if not blocage:
        return None
    t = maintenant or datetime.now(timezone.utc)
    s = horaire_de(symbol)
    b = blocage

    if b.startswith("Intraday"):
        return {"texte": "Rien à attendre ici : sur des mouvements aussi courts, les frais mangent le gain. "
                         "L'horizon Swing est celui où les signaux mesurés ont gagné.", "a": None}

    if (b.startswith("Ce plan a déjà perdu") or "liquidit" in b.lower() or b.startswith("Confiance des données")
            or b.startswith("Seulement") or "qualit" in b.lower() or "source" in b.lower()):
        return {"texte": "Ce n'est pas une question d'heure : la raison tient à l'actif lui-même, "
                         "pas au moment. Mieux vaut chercher ailleurs.", "a": None}

    if not ouvert(s, t):
        o = prochaine_ouverture(s, t)
        return {"texte": f"Le marché est fermé : il rouvre {_dire(o, t)}. Revenez après l'ouverture, "
                         "avec un cours frais.", "a": o.astimezone(timezone.utc).isoformat(), "quand": _dire(o, t), "ferme": True}

    if b.startswith("Données de marché périmées"):
        # Le marché cote et rien n'arrive : un actif qui s'échange peu, ou une panne de la source.
        return {"texte": "Aucun cours récent n'est arrivé alors que le marché est ouvert : cet actif "
                         "s'échange peu, ou ses cours ont du retard. Revenez un peu plus tard.", "a": None}

    unite = _UNITE.get(timeframe, "")
    if timeframe == "3d":
        # Ces bougies comptent 72 heures depuis 1970 (resample_ohlcv) : leur fin
        # tombe un jour qui dépend de l'actif et de la saison. On n'en promet pas.
        quand, a = "dans deux ou trois jours", None
    else:
        c = _prochaine_bougie(timeframe, s, t)
        quand, a = _dire(c, t), c.astimezone(timezone.utc).isoformat()
    if b.startswith("Score bas"):
        return {"texte": "Pas de vente à découvert sur ce signal : mesurées, ces ventes ont perdu. "
                         f"Le score se relit à chaque bougie {unite} : revenez {quand}.", "a": a, "quand": quand}
    return {"texte": f"La configuration se relit à chaque nouvelle bougie {unite} : revenez {quand}"
                     f"{', à sa clôture' if a else ''}.", "a": a, "quand": quand}
