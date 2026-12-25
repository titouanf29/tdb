"""« Depuis un mois » : la dernière clôture connue à la même date, un mois plus tôt. Partout, et quelle que soit l'unité."""
import numpy as np
import pandas as pd
import pytest

from api.services.depuis import RECULS, rang, rangs, variation


def ms(jours):
    return [int(x.timestamp() * 1000) for x in jours]


def test_semaine_en_hebdomadaire():
    # Bougies hebdomadaires : la semaine est la bougie d'avant, pas cinq semaines plus tôt.
    idx = pd.date_range("2026-01-02", periods=10, freq="W-FRI")
    close = pd.Series([100, 102, 104, 106, 108, 110, 112, 114, 116, 120.0], index=idx)
    assert variation(close, "semaine") == pytest.approx((120 / 116 - 1) * 100)


def test_semaine_en_journalier():
    idx = pd.bdate_range("2026-03-02", periods=12)
    close = pd.Series(range(100, 112), index=idx, dtype=float)
    # Une semaine de bourse : cinq séances plus tôt.
    assert variation(close, "semaine") == pytest.approx((111 / 106 - 1) * 100)
    assert variation(close, "semaine", 113) == pytest.approx((113 / 106 - 1) * 100)


def test_un_ferie_ne_decale_pas_le_depart():
    """Nvidia, le 24 décembre 2026 : Thanksgiving retire une séance, le départ reste le 24 novembre."""
    t = [d for d in pd.bdate_range("2026-11-02", "2026-12-24") if d != pd.Timestamp("2026-11-26")]
    assert t[rang(ms(t), "mois")] == pd.Timestamp("2026-11-24")
    # le 24 novembre était fermé : la dernière clôture d'avant
    t.remove(pd.Timestamp("2026-11-24"))
    assert t[rang(ms(t), "mois")] == pd.Timestamp("2026-11-23")


def test_la_fin_du_mois():
    t = list(pd.date_range("2025-11-01", "2026-03-31"))
    assert t[rang(ms(t), "mois")] == pd.Timestamp("2026-02-28")
    assert t[rang(ms(t), "trois_mois")] == pd.Timestamp("2025-12-31")


def test_historique_trop_court():
    idx = pd.bdate_range("2026-03-02", periods=3)
    assert variation(pd.Series([1.0, 2.0, 3.0], index=idx), "mois") is None
    assert rang(ms(idx), "mois") is None and rang([], "mois") is None
    assert variation(pd.Series([np.nan], index=idx[:1]), "mois") is None


def test_depuis_janvier_part_de_la_derniere_cloture_de_decembre():
    idx = pd.to_datetime(["2025-12-30", "2025-12-31", "2026-01-02", "2026-01-05"])
    assert variation(pd.Series([90.0, 100.0, 104.0, 110.0], index=idx), "janvier") == pytest.approx(10)
    assert variation(pd.Series([104.0, 110.0], index=idx[2:]), "janvier") is None


@pytest.mark.parametrize("quoi", RECULS)
def test_vu_de_chaque_bougie_c_est_le_meme_rang(quoi):
    t = ms(pd.bdate_range("2019-01-01", "2026-12-24"))
    tous = rangs(np.array(t), quoi)
    for i in list(range(0, len(t), 97)) + [len(t) - 1]:
        assert tous[i] == (-1 if (k := rang(t[:i + 1], quoi)) is None else k)
