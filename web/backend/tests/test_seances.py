"""Les séances : quel marché cote, jusqu'à quand, et la même table sur le serveur et à l'écran."""
import re
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from api.routes import _seances
from api.routes._seances import (
    HORAIRES, bougie_perimee, cours_en_direct_utiles, fermeture, h, horaire_de, minutes_de_cotation, prochaine_ouverture, retard_annonce,
    seance_ouverte, veille,
)
from api.routes._universe import _SUFFIX_TO_PLACE, full_universe
from api.services.market_hours import build_market_context

NY = ZoneInfo("America/New_York")
PARIS = ZoneInfo("Europe/Paris")
ECRAN = Path(__file__).resolve().parents[2] / "frontend/src/lib/seances.ts"


def paris(*quand) -> datetime:
    return datetime(*quand, tzinfo=PARIS)


def test_vendredi_soir_les_actions_sont_fermees_la_crypto_cote():
    t = paris(2026, 11, 6, 22, 10)  # vendredi 22 h 10 à Paris, 16 h 10 à New York
    assert seance_ouverte("NVDA", t) is False
    assert seance_ouverte("MC.PA", t) is False
    assert seance_ouverte("BTC-USD", t) is True
    assert cours_en_direct_utiles(["NVDA", "AAPL", "MC.PA"], t) is False
    assert cours_en_direct_utiles(["NVDA", "BTC-USD"], t) is True


def test_en_seance():
    assert seance_ouverte("NVDA", datetime(2026, 11, 5, 11, 0, tzinfo=NY)) is True      # jeudi 11 h à New York
    assert seance_ouverte("MC.PA", paris(2026, 11, 5, 11, 0)) is True                   # jeudi 11 h à Paris
    assert seance_ouverte("MC.PA", paris(2026, 11, 5, 18, 0)) is False                  # Paris a fermé
    assert seance_ouverte("NVDA", datetime(2026, 11, 7, 11, 0, tzinfo=NY)) is False     # samedi


# ── Le vendredi soir : l'or et les devises étaient dits fermés une heure trop tôt ──


@pytest.mark.parametrize("symbole", ["GC=F", "CL=F", "SI=F", "EURUSD=X"])
def test_le_vendredi_soir_l_or_et_les_devises_cotent_jusqu_a_23_h(symbole):
    assert seance_ouverte(symbole, paris(2026, 11, 6, 22, 30)) is True
    assert seance_ouverte(symbole, paris(2026, 11, 6, 22, 59)) is True
    assert seance_ouverte(symbole, paris(2026, 11, 6, 23, 0)) is False


@pytest.mark.parametrize("vendredi", [(2026, 3, 13), (2026, 3, 27), (2026, 10, 30)])
def test_quand_paris_et_new_york_n_ont_pas_change_d_heure_ensemble(vendredi):
    """Une heure plus tôt à Paris, quelques semaines par an : tout suit New York."""
    assert seance_ouverte("GC=F", paris(*vendredi, 21, 30)) is True
    assert seance_ouverte("GC=F", paris(*vendredi, 22, 0)) is False
    assert seance_ouverte("AAPL", paris(*vendredi, 14, 45)) is True
    assert seance_ouverte("AAPL", paris(*vendredi, 21, 0)) is False


def test_la_pause_du_soir_de_l_or_et_pas_des_devises():
    pause = paris(2026, 11, 4, 23, 30)  # mercredi
    assert seance_ouverte("GC=F", pause) is False
    assert prochaine_ouverture(horaire_de("GC=F"), pause) == paris(2026, 11, 5, 0, 0)
    assert seance_ouverte("EURUSD=X", pause) is True
    assert seance_ouverte("GC=F", paris(2026, 11, 4, 3, 0)) is True


def test_la_reouverture_du_dimanche_soir():
    dimanche = paris(2026, 11, 8, 23, 30)
    assert seance_ouverte("EURUSD=X", dimanche) is True   # les devises repartent à 23 h
    assert seance_ouverte("GC=F", dimanche) is False      # l'or à minuit
    assert seance_ouverte("GC=F", paris(2026, 11, 9, 0, 0)) is True
    assert seance_ouverte("GC=F", paris(2026, 11, 7, 12, 0)) is False
    assert seance_ouverte("EURUSD=X", paris(2026, 11, 8, 22, 59)) is False


def test_jusqu_a_quand():
    mercredi = paris(2026, 11, 4, 10, 0)
    assert fermeture(horaire_de("EURUSD=X"), mercredi) == paris(2026, 11, 6, 23, 0)  # d'une traite jusqu'à vendredi
    assert fermeture(horaire_de("GC=F"), mercredi) == paris(2026, 11, 4, 23, 0)
    assert fermeture(horaire_de("MC.PA"), mercredi) == paris(2026, 11, 4, 17, 30)
    assert fermeture(horaire_de("MC.PA"), paris(2026, 11, 7, 10, 0)) is None


@pytest.mark.parametrize("symbole, matin", [
    ("ABI.BR", (9, 5)), ("ENI.MI", (9, 5)), ("EDP.LS", (9, 5)), ("SHEL.L", (9, 5)), ("NOKIA.HE", (9, 5)),
])
def test_les_autres_places_d_europe(symbole, matin):
    """Bruxelles, Milan et Lisbonne étaient lues à l'heure de New York."""
    assert seance_ouverte(symbole, paris(2026, 11, 5, *matin)) is True
    assert seance_ouverte(symbole, paris(2026, 11, 5, 20, 0)) is False


def test_l_asie_place_par_place():
    assert seance_ouverte("7203.T", datetime(2026, 11, 5, 15, 15, tzinfo=ZoneInfo("Asia/Tokyo"))) is True
    assert seance_ouverte("7203.T", datetime(2026, 11, 5, 15, 30, tzinfo=ZoneInfo("Asia/Tokyo"))) is False
    matin = paris(2026, 11, 5, 10, 0)
    assert seance_ouverte("7203.T", matin) is False
    assert seance_ouverte("RELIANCE.NS", matin) is True
    assert seance_ouverte("600519.SS", datetime(2026, 11, 5, 14, 0, tzinfo=ZoneInfo("Asia/Shanghai"))) is True


@pytest.mark.parametrize("symbole, fuseau, avant, pendant, apres", [
    ("7203.T", "Asia/Tokyo", (11, 29), (12, 0), (12, 30)),
    ("0700.HK", "Asia/Hong_Kong", (11, 59), (12, 30), (13, 0)),
    ("600519.SS", "Asia/Shanghai", (11, 29), (12, 30), (13, 0)),
])
def test_la_pause_de_midi_en_asie(symbole, fuseau, avant, pendant, apres):
    """Sans elle, l'écran annonçait chaque midi un cours en retard."""
    ouvertures = [seance_ouverte(symbole, datetime(2026, 12, 16, *heure, tzinfo=ZoneInfo(fuseau)))
                  for heure in (avant, pendant, apres)]
    assert ouvertures == [True, False, True]


# ── La même table à l'écran ───────────────────────────────────────────────


def _seances_de(texte: str) -> tuple:
    """« [[h(9, 30), h(16)]] » en minutes, avec les fonctions du serveur."""
    heures = [
        {"h": h, "veille": veille}[fonction](int(heure), int(minutes or 0))
        for fonction, heure, minutes in re.findall(r"(h|veille)\((\d+)(?:, (\d+))?\)", texte)
    ]
    return tuple(zip(heures[::2], heures[1::2]))


def _table_de_l_ecran() -> dict:
    texte = ECRAN.read_text(encoding="utf-8")
    lignes = re.findall(r'^  (\w+): \{ fuseau: "([^"]+)", seances: (\[\[.+\]\]), retard: (\d+) \},$', texte, re.M)
    return {nom: (fuseau, _seances_de(seances), int(retard)) for nom, fuseau, seances, retard in lignes}


def _correspondances(nom: str) -> dict:
    texte = ECRAN.read_text(encoding="utf-8")
    bloc = texte[texte.index(f"const {nom}"):]
    return dict(re.findall(r'"([^"]+)"(?::|,) "?(\w+)"?', bloc[:bloc.index(";")]))


def test_l_ecran_et_le_serveur_ont_les_memes_heures():
    assert _table_de_l_ecran() == {nom: (x.fuseau, x.seances, x.retard) for nom, x in HORAIRES.items()}


def test_l_ecran_et_le_serveur_rangent_les_actifs_de_la_meme_facon():
    assert _correspondances("CONTRATS") == _seances.CONTRATS
    assert _correspondances("SUFFIXES") == {**_SUFFIX_TO_PLACE, **_seances.SUFFIXES}
    assert {s: int(r) for s, r in _correspondances("RETARDS_A_PART").items()} == _seances.RETARDS_A_PART
    indices = _correspondances("INDICES")
    for symbole in (s for s in full_universe() if s.startswith("^")):
        place = next((p for nom, p in indices.items() if nom in symbole), "NEWYORK")
        assert horaire_de(symbole) is HORAIRES[place], symbole


# ── Le retard des cours ───────────────────────────────────────────────────


@pytest.mark.parametrize("symbole, minutes", [
    ("MC.PA", 15), ("SAP.DE", 15), ("SHEL.L", 20), ("NESN.SW", 30), ("GC=F", 30), ("CL=F", 30), ("ZC=F", 10),
    ("AAPL", 0), ("^GSPC", 0), ("^VIX", 15), ("^N225", 30), ("7203.T", 20), ("EURUSD=X", 0), ("BTC-USD", 0),
])
def test_le_retard_annonce_par_place(symbole, minutes):
    assert retard_annonce(symbole) == minutes


# ── Des cours périmés, ou un marché fermé ─────────────────────────────────


def test_seul_compte_le_temps_ou_la_place_cote():
    # Du jeudi 5 novembre 17 h au vendredi 9 h 30 : la dernière demi-heure, puis la première.
    assert minutes_de_cotation("MC.PA", paris(2026, 11, 5, 17, 0), paris(2026, 11, 6, 9, 30)) == 60
    assert minutes_de_cotation("BTC-USD", paris(2026, 11, 5, 17, 0), paris(2026, 11, 5, 18, 0)) == 60


@pytest.mark.parametrize("symbole, derniere, pas, maintenant, perimee", [
    ("AI.PA", paris(2026, 12, 24, 13, 0), 60, paris(2026, 12, 25, 11, 0), False),    # Noël : rien n'a pu naître depuis
    ("AI.PA", paris(2026, 12, 24, 13, 55), 5, paris(2026, 12, 28, 9, 20), False),    # les premières minutes du lundi
    ("AI.PA", paris(2026, 12, 24, 13, 0), 60, paris(2026, 12, 28, 18, 0), True),     # un lundi entier sans une bougie
    ("AI.PA", paris(2026, 11, 3, 9, 0), 240, paris(2026, 11, 4, 17, 0), True),       # presque deux séances sans rien
    ("NVDA", paris(2026, 11, 5, 21, 0), 60, paris(2026, 11, 6, 9, 0), False),        # la nuit
    ("BTC-USD", paris(2026, 12, 24, 22, 0), 60, paris(2026, 12, 25, 11, 0), True),   # la crypto, elle, cote à Noël
    ("7203.T", paris(2026, 12, 30, 0, 0), 1440, paris(2027, 1, 4, 4, 0), False),     # Tokyo rouvre après cinq jours
    ("MC.PA", paris(2026, 11, 6, 0, 0), 1440, paris(2026, 11, 9, 12, 0), False),     # le lundi midi
    ("MC.PA", paris(2026, 11, 6, 0, 0), 1440, paris(2026, 11, 11, 10, 0), True),     # le mercredi, deux séances manquent
])
def test_une_place_fermee_ne_perime_pas_ses_cours(symbole, derniere, pas, maintenant, perimee):
    assert bougie_perimee(symbole, derniere, pas, maintenant) is perimee


# ── Ce que l'assistant sait de l'heure ────────────────────────────────────


def test_l_assistant_connait_les_vraies_heures():
    vendredi_soir = build_market_context(paris(2026, 11, 6, 22, 30))
    assert "vendredi 6 novembre 2026, 22 h 30" in vendredi_soir
    assert "Or, argent, pétrole et gaz : OUVERT, ferme vendredi 6 novembre à 23 h" in vendredi_soir
    assert "Bourses européennes : FERMÉ, rouvre lundi 9 novembre à 9 h" in vendredi_soir
    dimanche = build_market_context(paris(2026, 11, 8, 23, 30))
    assert "Devises : OUVERT" in dimanche
    assert "Or, argent, pétrole et gaz : FERMÉ, rouvre dimanche 8 novembre à minuit" in dimanche
