"""La lecture précédente d'une analyse : rendue si elle date d'un autre jour."""
import asyncio
from datetime import datetime, timedelta, timezone

from api.routes import _lectures


def relire(*a):
    return asyncio.run(_lectures.relire(*a))


def test_premiere_lecture_ne_rend_rien():
    t = datetime(2026, 11, 5, 9, 0, tzinfo=timezone.utc)
    assert relire(901, "AAPL", "1d", 51, "NEUTRE", False, 100.0, t) is None


def test_meme_jour_ne_rend_rien_mais_note():
    t = datetime(2026, 11, 5, 9, 0, tzinfo=timezone.utc)
    relire(902, "AAPL", "1d", 51, "NEUTRE", False, 100.0, t)
    assert relire(902, "AAPL", "1d", 58, "HAUSSIER", True, 101.0, t + timedelta(hours=6)) is None
    # Le lendemain, c'est la lecture de l'après-midi qui sert de référence.
    d = relire(902, "AAPL", "1d", 60, "HAUSSIER", True, 102.0, t + timedelta(days=1))
    assert d is not None and d["score"] == 58 and d["propose"] is True and d["prix"] == 101.0


def test_autre_jour_rend_la_precedente_et_par_unite_de_temps():
    t = datetime(2026, 11, 5, 9, 0, tzinfo=timezone.utc)
    relire(903, "BTC-USD", "1d", 40, "BAISSIER", False, 70000.0, t)
    assert relire(903, "BTC-USD", "1w", 70, "HAUSSIER", True, 70000.0, t + timedelta(days=2)) is None
    d = relire(903, "BTC-USD", "1d", 45, "NEUTRE", False, 71000.0, t + timedelta(days=2))
    assert d == {"lu_le": "2026-11-05T09:00+00:00", "score": 40, "trend": "BAISSIER", "propose": False, "prix": 70000.0}


def test_une_note_comptee_autrement_n_est_pas_comparee():
    """Avant décembre 2026, la note gardée mélangeait les fondamentaux : la comparer annoncerait un faux mouvement."""
    from api.database import execute_write
    t = datetime(2026, 12, 1, 9, 0, tzinfo=timezone.utc)
    relire(904, "NVDA", "1d", 62, "BAISSIER", False, 140.0, t)
    asyncio.run(execute_write("UPDATE analyses_lues SET regle = NULL WHERE user_id = 904", ()))
    d = relire(904, "NVDA", "1d", 52, "BAISSIER", False, 141.0, t + timedelta(days=1))
    assert d["score"] is None and d["prix"] == 140.0
    d = relire(904, "NVDA", "1d", 54, "BAISSIER", False, 142.0, t + timedelta(days=2))
    assert d["score"] == 52
