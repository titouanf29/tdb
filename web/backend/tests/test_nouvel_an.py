"""Le passage à la nouvelle année : une semaine à cheval reste une semaine, et le défi tourne.

L'année 2026 compte 53 semaines. En partant du numéro de la semaine, le défi du 28 décembre
et celui du 4 janvier étaient les mêmes ; et la préparation de la semaine changeait de clé le
vendredi 1er janvier, donc disparaissait en plein milieu.
"""
from datetime import date, datetime, timedelta, timezone

from api.routes.weekly_prep import _current_week_key
from api.services.defi import DEFIS, defi_de
from api.services.macro.libelles import presenter

LUNDIS = [date(2025, 1, 6) + timedelta(days=7 * k) for k in range(52 * 15)]


def test_jamais_deux_fois_le_meme_defi_de_suite():
    for avant, apres in zip(LUNDIS, LUNDIS[1:]):
        assert defi_de(avant)["id"] != defi_de(apres)["id"], (avant, apres)


def test_les_defis_passent_tous_a_tour_de_role():
    n = len(DEFIS)
    for k in range(0, len(LUNDIS) - n, n):
        assert {defi_de(x)["id"] for x in LUNDIS[k:k + n]} == {d["id"] for d in DEFIS}


def test_les_semaines_de_2026_gardent_le_defi_deja_annonce():
    for lundi in LUNDIS:
        if lundi.isocalendar()[0] == 2026:
            assert defi_de(lundi) == DEFIS[lundi.isocalendar()[1] % len(DEFIS)]


def test_la_semaine_garde_sa_cle_du_lundi_au_dimanche():
    vues = set()
    for lundi in LUNDIS:
        midi = datetime(lundi.year, lundi.month, lundi.day, 12, tzinfo=timezone.utc)
        cles = {_current_week_key(midi + timedelta(days=j)) for j in range(7)}
        assert len(cles) == 1, (lundi, cles)
        cle = cles.pop()
        assert cle not in vues, cle
        vues.add(cle)


def test_l_agenda_ecrit_le_premier_du_mois_en_toutes_lettres():
    vu = presenter({"titre": "ISM Manufacturing PMI", "pays": "US", "quand": "2027-02-01T15:00:00+00:00", "importance": "High"})
    assert (vu["jour"], vu["date_longue"]) == ("lundi 1er", "lundi 1er février")
    vu = presenter({"titre": "ISM Manufacturing PMI", "pays": "US", "quand": "2027-01-21T15:00:00+00:00", "importance": "High"})
    assert (vu["jour"], vu["date_longue"]) == ("jeudi 21", "jeudi 21 janvier")
