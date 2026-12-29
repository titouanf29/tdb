"""Les jours fériés et les demi-journées : les bons jours, et les mêmes à l'écran et sur le serveur."""
import json
import subprocess
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from api.routes._feries import CONNU_JUSQU_A, FERMES, h, jour_special, paques
from api.routes._seances import (
    HORAIRES, en_cours, feries_connus, fermeture, horaire_de, jour_de_seance, jour_ferme, jour_raccourci, ouvert,
    prochaine_ouverture, seance_ouverte,
)
from api.services.market_hours import build_market_context
from tests.test_strategie_croisee import _node_convient

PARIS = ZoneInfo("Europe/Paris")
LIB = Path(__file__).parents[2] / "frontend" / "src" / "lib"


def paris(*quand) -> datetime:
    return datetime(*quand, tzinfo=PARIS)


def _fermes(place: str, annee: int) -> set[str]:
    d, out = date(annee, 1, 1), set()
    while d.year == annee:
        j = jour_special(place, d)
        if j and not j.seances:
            out.add(f"{d:%m-%d}")
        d += timedelta(days=1)
    return out


def _courts(place: str, annee: int) -> dict[str, int]:
    d, out = date(annee, 1, 1), {}
    while d.year == annee:
        j = jour_special(place, d)
        if j and j.seances:
            out[f"{d:%m-%d}"] = j.seances[-1][1]
        d += timedelta(days=1)
    return out


# ── Les calendriers officiels, recopiés ──────────────────────────────────


@pytest.mark.parametrize("annee, jour", [(2024, "03-31"), (2025, "04-20"), (2026, "04-05"), (2027, "03-28"),
                                         (2028, "04-16"), (2038, "04-25")])
def test_paques(annee, jour):
    assert f"{paques(annee):%m-%d}" == jour


@pytest.mark.parametrize("place, annee, jours", [
    ("NEWYORK", 2026, "01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25"),
    ("NEWYORK", 2027, "01-01 01-18 02-15 03-26 05-31 06-18 07-05 09-06 11-25 12-24"),
    ("NEWYORK", 2028, "01-17 02-21 04-14 05-29 06-19 07-04 09-04 11-23 12-25"),
    ("PARIS", 2026, "01-01 04-03 04-06 05-01 12-25"),
    ("PARIS", 2027, "01-01 03-26 03-29"),
    ("MILAN", 2026, "01-01 04-03 04-06 05-01 12-24 12-25 12-31"),
    ("MILAN", 2027, "01-01 03-26 03-29"),
    ("MADRID", 2027, "01-01 03-26 03-29"),
    ("FRANCFORT", 2027, "01-01 03-26 03-29 12-24 12-31"),
    ("FRANCFORT", 2028, "04-14 04-17 05-01 12-25 12-26"),
    ("LONDRES", 2027, "01-01 03-26 03-29 05-03 05-31 08-30 12-27 12-28"),
    ("LONDRES", 2028, "01-03 04-14 04-17 05-01 05-29 08-28 12-25 12-26"),
    ("DUBLIN", 2027, "01-01 03-26 03-29 05-03 12-27 12-28"),
    ("STOCKHOLM", 2027, "01-01 01-06 03-26 03-29 05-06 06-25 12-24 12-31"),
    ("COPENHAGUE", 2027, "01-01 03-25 03-26 03-29 05-06 05-07 05-17 12-24 12-31"),
    ("HELSINKI", 2027, "01-01 01-06 03-26 03-29 05-06 06-25 12-06 12-24 12-31"),
    ("OSLO", 2027, "01-01 03-25 03-26 03-29 05-06 05-17 12-24 12-31"),
    ("SYDNEY", 2027, "01-01 01-26 03-26 03-29 06-14 12-27 12-28"),
    ("SHANGHAI", 2027, "01-01 02-05 02-08 02-09 02-10 02-11 02-12 04-05 05-03 05-04 05-05 06-09 09-15 10-01 10-04 "
                       "10-05 10-06 10-07"),
    ("CAFE", 2026, "01-01 01-19 02-16 04-03 05-25 06-19 07-03 09-07 11-26 12-25"),
])
def test_les_jours_fermes_sont_ceux_de_la_place(place, annee, jours):
    assert _fermes(place, annee) == set(jours.split())


@pytest.mark.parametrize("place, annee, attendu", [
    ("NEWYORK", 2026, {"11-27": h(13), "12-24": h(13)}),
    ("NEWYORK", 2027, {"11-26": h(13)}),
    ("NEWYORK", 2028, {"07-03": h(13), "11-24": h(13)}),
    ("PARIS", 2026, {"12-24": h(14), "12-31": h(14)}),
    ("PARIS", 2028, {}),  # un dimanche : pas de demi-journée le vendredi
    ("LISBONNE", 2027, {"12-24": h(13), "12-31": h(13)}),
    ("FRANCFORT", 2026, {"12-30": h(14)}),
    ("LONDRES", 2026, {"12-24": h(12, 30), "12-31": h(12, 30)}),
    ("LONDRES", 2028, {"12-22": h(12, 30), "12-29": h(12, 30)}),
    ("STOCKHOLM", 2027, {"01-05": h(13), "03-25": h(13), "04-30": h(13), "05-05": h(13), "11-05": h(13)}),
    ("OSLO", 2027, {"03-24": h(13)}),
    ("HONGKONG", 2027, {"02-05": h(12), "12-24": h(12), "12-31": h(12)}),
])
def test_les_demi_journees(place, annee, attendu):
    assert _courts(place, annee) == attendu


def test_aucun_jour_de_week_end_dans_les_listes():
    for place, texte in FERMES.items():
        for x in texte.split(", "):
            d = date(int(x[:4]), int(x[4:6]), int(x[6:8]))
            assert d.weekday() < 5 and d <= CONNU_JUSQU_A[place], f"{place} {x}"


# ── Ce que le site disait de faux ─────────────────────────────────────────


def test_le_24_decembre_new_york_ferme_a_19_h_de_paris():
    """Il disait « États-Unis, ouvert encore 2 h 59 » à 19 h."""
    ny, europe = horaire_de("AAPL"), horaire_de("AI.PA")
    assert fermeture(ny, paris(2026, 12, 24, 18, 0)) == paris(2026, 12, 24, 19, 0)
    assert seance_ouverte("AAPL", paris(2026, 12, 24, 19, 0)) is False
    assert prochaine_ouverture(ny, paris(2026, 12, 24, 19, 30)) == paris(2026, 12, 28, 15, 30)
    assert fermeture(europe, paris(2026, 12, 24, 13, 0)) == paris(2026, 12, 24, 14, 0)
    assert prochaine_ouverture(europe, paris(2026, 12, 24, 14, 30)) == paris(2026, 12, 28, 9, 0)
    assert jour_raccourci(europe, paris(2026, 12, 24, 13, 0)).nom == "veille de Noël"
    assert jour_ferme(europe, paris(2026, 12, 24, 13, 0)) is None


def test_noel_et_le_vendredi_saint():
    for symbole in ("AI.PA", "AAPL", "GC=F", "EURUSD=X"):
        assert jour_ferme(horaire_de(symbole), paris(2026, 12, 25, 11, 0)).nom == "Noël"
        assert seance_ouverte(symbole, paris(2026, 12, 25, 11, 0)) is False
    vendredi = paris(2027, 3, 26, 16, 0)
    assert jour_ferme(horaire_de("AI.PA"), vendredi).nom == "Vendredi saint"
    assert seance_ouverte("GC=F", vendredi) is False
    assert seance_ouverte("EURUSD=X", vendredi) is True   # les devises s'échangent
    assert seance_ouverte("BTC-USD", vendredi) is True
    assert jour_ferme(horaire_de("BTC-USD"), vendredi) is None


def test_l_or_les_jours_ou_new_york_ferme():
    """Thanksgiving : Wall Street est fermée, l'or cote jusqu'à 14 h 30 là-bas et reprend le soir."""
    or_ = horaire_de("GC=F")
    assert fermeture(or_, paris(2026, 11, 26, 12, 0)) == paris(2026, 11, 26, 20, 30)
    assert prochaine_ouverture(or_, paris(2026, 11, 26, 21, 0)) == paris(2026, 11, 27, 0, 0)
    # Noël un vendredi : arrêt le jeudi soir, reprise le dimanche.
    assert fermeture(or_, paris(2026, 12, 24, 12, 0)) == paris(2026, 12, 24, 19, 45)
    assert prochaine_ouverture(or_, paris(2026, 12, 25, 12, 0)) == paris(2026, 12, 28, 0, 0)


def test_la_derniere_seance_un_jour_ferie_est_celle_de_la_veille():
    assert jour_de_seance("AAPL", paris(2026, 12, 25, 18, 0)) == date(2026, 12, 24)
    assert jour_de_seance("AI.PA", paris(2027, 3, 29, 12, 0)) == date(2027, 3, 25)


def test_un_long_arret_ne_fait_pas_tomber_la_prochaine_ouverture():
    shanghai = HORAIRES["SHANGHAI"]
    t = datetime(2027, 2, 4, 8, 0, tzinfo=timezone.utc)
    assert prochaine_ouverture(shanghai, t) == datetime(2027, 2, 15, 9, 30, tzinfo=ZoneInfo("Asia/Shanghai"))


def test_au_dela_de_la_liste_on_n_affirme_rien():
    tokyo = HORAIRES["TOKYO"]
    assert feries_connus(tokyo, paris(2027, 12, 31, 12, 0)) is True
    assert feries_connus(tokyo, paris(2028, 1, 3, 12, 0)) is False
    assert jour_ferme(tokyo, paris(2028, 1, 3, 12, 0)) is None
    assert feries_connus(HORAIRES["PARIS"], paris(2040, 1, 3, 12, 0)) is True


def test_l_assistant_sait_que_c_est_noel():
    t = build_market_context(paris(2026, 12, 25, 11, 0))
    assert "Bourses européennes : FERMÉ aujourd’hui (Noël), rouvre lundi 28 décembre à 9 h" in t
    veille = build_market_context(paris(2026, 12, 24, 13, 0))
    assert "Bourses américaines : FERMÉ, rouvre jeudi 24 décembre à 15 h 30" in veille
    assert "Bourses européennes : OUVERT, ferme jeudi 24 décembre à 14 h (journée raccourcie : veille de Noël)" in veille


# ── La même chose à l'écran ───────────────────────────────────────────────


@pytest.mark.skipif(not _node_convient(), reason="Node trop ancien ou absent")
def test_l_ecran_et_le_serveur_ouvrent_et_ferment_aux_memes_instants():
    """Chaque place, chaque demi-heure de 2026 à 2028, et chaque ouverture à la minute près."""
    de, a = datetime(2026, 1, 1, tzinfo=timezone.utc), datetime(2029, 1, 1, tzinfo=timezone.utc)
    ms = lambda t: int(t.timestamp() * 1000)
    r = subprocess.run(["node", "--no-warnings", str(Path(__file__).parent / "croisee" / "seances.mjs"), str(LIB),
                        str(ms(de)), str(ms(a))], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-2000:]
    ecran = json.loads(r.stdout)
    assert set(ecran) == set(HORAIRES)
    demi_heures = [de + timedelta(minutes=30 * i) for i in range(int((a - de) / timedelta(minutes=30)))]
    for place, horaire in HORAIRES.items():
        lu = ecran[place]
        bords, t = [], de
        while t < a:
            o = prochaine_ouverture(horaire, t)
            t = fermeture(horaire, o)
            bords.append([ms(o), ms(t)])
        assert lu["bords"] == bords, place
        demi = "".join("1" if ouvert(horaire, t) else "0" for t in demi_heures)
        if demi != lu["demi"]:
            i = next(i for i, (x, y) in enumerate(zip(demi, lu["demi"])) if x != y)
            raise AssertionError(f"{place} : {demi_heures[i]} serveur {demi[i]}, écran {lu['demi'][i]}")
        for quand, (ferme, court, connu) in lu["noms"].items():
            t = datetime.fromtimestamp(int(quand) / 1000, timezone.utc)
            f, c = jour_ferme(horaire, t), jour_raccourci(horaire, t)
            assert [f and f.nom, c and c.nom, feries_connus(horaire, t)] == [ferme, court, connu], (place, t)


@pytest.mark.skipif(not _node_convient(), reason="Node trop ancien ou absent")
def test_l_ecran_et_le_serveur_attendent_la_meme_cloture():
    """Une bougie d'un jour est complète au même instant des deux côtés, fêtes et demi-journées comprises."""
    de, a = datetime(2026, 12, 21, tzinfo=timezone.utc), datetime(2027, 1, 6, tzinfo=timezone.utc)
    ms = lambda t: int(t.timestamp() * 1000)
    noms = ["AI.PA", "NVDA", "SAP.DE", "BP.L", "7203.T", "0700.HK", "RELIANCE.NS", "^GSPC", "GC=F", "KC=F", "ZW=F", "EURUSD=X", "BTC-USD"]
    r = subprocess.run(["node", "--no-warnings", str(Path(__file__).parent / "croisee" / "seances.mjs"), str(LIB),
                        str(ms(de)), str(ms(a)), *noms], capture_output=True, text=True, timeout=300)
    assert r.returncode == 0, r.stderr[-2000:]
    ecran, pas = json.loads(r.stdout), [de + timedelta(minutes=5 * i) for i in range(int((a - de) / timedelta(minutes=5)))]
    for s in noms:
        for i, t in enumerate(pas):
            j = ms(t) // 86_400_000 * 86_400_000
            ici = "".join("0" if en_cours(s, x, t) else "1" for x in (j, j - 86_400_000))
            assert ici == ecran[s][2 * i:2 * i + 2], (s, t)
