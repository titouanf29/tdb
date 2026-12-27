"""« Quand revenir » : des heures réelles, et le silence quand l'heure n'y change rien."""

from datetime import datetime, timezone

from api.routes._revoir import quand_revenir

DIMANCHE_MIDI = datetime(2026, 10, 18, 11, 0, tzinfo=timezone.utc)
LUNDI_14H_PARIS = datetime(2026, 10, 19, 12, 0, tzinfo=timezone.utc)


def test_marche_ferme_le_week_end():
    r = quand_revenir("Verdict neutre", "1d", "MC.PA", DIMANCHE_MIDI)
    assert "rouvre demain vers 9 h" in r["texte"] and r["a"]
    assert r["quand"] == "demain vers 9 h" and r["ferme"]


def test_contrats_a_terme_rouvrent_dimanche_a_minuit():
    """18 h à New York, soit minuit à Paris : l'écran disait 23 h, l'heure des devises."""
    r = quand_revenir("Verdict neutre", "1d", "GC=F", DIMANCHE_MIDI)
    assert "ce soir vers minuit" in r["texte"]
    r = quand_revenir("Verdict neutre", "1d", "EURUSD=X", DIMANCHE_MIDI)
    assert "ce soir vers 23 h" in r["texte"]


def test_l_or_le_vendredi_a_22_h_30_n_est_pas_ferme():
    r = quand_revenir("Verdict neutre", "1h", "GC=F", datetime(2026, 11, 6, 21, 30, tzinfo=timezone.utc))
    assert "bougie d'une heure" in r["texte"] and "dans 30 min" in r["texte"]


def test_donnees_perimees_marche_ouvert():
    """Le marché cote et rien n'arrive : il n'est pas « fermé » pour autant."""
    r = quand_revenir("Données de marché périmées : …", "1h", "MC.PA", datetime(2026, 10, 19, 7, 5, tzinfo=timezone.utc))
    assert "est fermé" not in r["texte"] and "alors que le marché est ouvert" in r["texte"]


def test_la_bougie_de_la_semaine_et_celle_du_mois():
    """La semaine de l'or finit le vendredi soir, celle du bitcoin le dimanche à minuit (UTC), le mois à sa dernière séance."""
    def fin(unite: str, actif: str) -> str:
        return quand_revenir("Verdict neutre", unite, actif, LUNDI_14H_PARIS)["a"]

    assert fin("1w", "GC=F").startswith("2026-10-23T21:00")
    assert fin("1w", "BTC-USD").startswith("2026-10-26T00:00")
    assert fin("1mo", "MC.PA").startswith("2026-10-30T16:30")


def test_une_date_lointaine_est_dite_en_entier():
    """« Revenez vendredi » pour le vendredi de la semaine d'après ramenait trop tôt."""
    assert "revenez le vendredi 30 octobre vers 17 h 30" in \
        quand_revenir("Verdict neutre", "1mo", "MC.PA", LUNDI_14H_PARIS)["texte"]
    assert "revenez vendredi vers 17 h 30" in \
        quand_revenir("Verdict neutre", "1w", "MC.PA", LUNDI_14H_PARIS)["texte"]


def test_une_bougie_de_trois_jours_ne_promet_pas_de_jour():
    r = quand_revenir("Verdict neutre", "3d", "MC.PA", LUNDI_14H_PARIS)
    assert r["a"] is None and r["texte"].endswith("revenez dans deux ou trois jours.")


def test_prochaine_bougie_quand_le_marche_est_ouvert():
    r = quand_revenir("Rapport gain/risque de 0,9", "4h", "MC.PA", LUNDI_14H_PARIS)
    assert "bougie de 4 heures" in r["texte"] and "dans 4 h" in r["texte"]
    assert r["quand"] == "dans 4 h" and not r.get("ferme")


def test_crypto_toujours_ouverte():
    r = quand_revenir("Verdict neutre", "1h", "BTC-USD", DIMANCHE_MIDI)
    assert "dans 1 h" in r["texte"]


def test_raison_structurelle_sans_heure():
    r = quand_revenir("Ce plan a déjà perdu sur cet actif", "1d", "KO", LUNDI_14H_PARIS)
    assert r["a"] is None and "pas une question d'heure" in r["texte"]


def test_intraday_renvoie_vers_le_swing():
    r = quand_revenir("Intraday : …", "15m", "AAPL", LUNDI_14H_PARIS)
    assert r["a"] is None and "Swing" in r["texte"]


def test_rien_a_dire_sans_blocage():
    assert quand_revenir(None, "1d", "AAPL") is None
