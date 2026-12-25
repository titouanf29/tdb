"""Le bilan de la semaine : ce qu'il dit, quand il part, et une seule fois."""

import asyncio
import time
from datetime import datetime, timedelta, timezone

from fastapi.testclient import TestClient

from main import app
from api.database import execute_write
from api.services import bilan as B
from api.temps import PARIS, aujourdhui_paris

client = TestClient(app)


def _semaine(**k):
    s = {"trades": 3, "resultat": 42.1, "gagnants": 2, "perdants": 1, "taux_reussite": 67, "sans_stop": 0,
         "fermetures_forcees": 0, "frais": 1.2, "meilleur": {"nom": "LVMH", "resultat": 30.0}, "pire": None,
         "journal": 3, "solde": 10042.1}
    s.update(k)
    return s


ACTIF = {"jours": 4, "analyses": 3, "lecons": 2, "serie": 4}


def test_une_bonne_semaine():
    l = B.lire(_semaine(), ACTIF)
    assert l["titre"] == "3 trades fermés, +42,10 €, et un stop posé à chacun."
    assert "Belle semaine" in l["conseil"]
    assert all(c["ton"] in ("bon", "neutre") for c in l["constats"])


def test_le_conseil_le_plus_utile_d_abord():
    assert "stop à chaque position" in B.lire(_semaine(sans_stop=1), ACTIF)["conseil"]
    assert "journal" in B.lire(_semaine(journal=1), ACTIF)["conseil"]
    sans_trade = B.lire(_semaine(trades=0, resultat=0, gagnants=0, journal=0, meilleur=None), ACTIF)
    assert sans_trade["titre"].startswith("Pas de trade fermé cette semaine : 4 jours sur le site")
    assert "petite somme" in sans_trade["conseil"]
    calme = B.lire(_semaine(trades=0, resultat=0, gagnants=0, journal=0, meilleur=None),
                   {"jours": 0, "analyses": 0, "lecons": 0, "serie": 0})
    assert "pas passé" in calme["titre"]


def test_la_fenetre_d_envoi():
    vendredi = datetime(2026, 10, 30, 23, 0, tzinfo=PARIS)
    assert B.lundi_de_la_semaine(vendredi).isoformat() == "2026-10-26"
    assert B.lundi_de_la_semaine(vendredi.replace(hour=21)) is None
    assert B.lundi_de_la_semaine(datetime(2026, 10, 31, 11, 0, tzinfo=PARIS)).isoformat() == "2026-10-26"
    assert B.lundi_de_la_semaine(datetime(2026, 10, 29, 23, 0, tzinfo=PARIS)) is None


def test_envoye_une_seule_fois_aux_actifs():
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.33.{n % 250}.{(n // 250) % 250}"}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"bilan.{n}@example.com", "password": "Bonjour2026", "username": f"bilan{n % 10**7}"}).json()
    uid, h = d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}
    client.post("/api/learn/progress/action", headers=h, json={"action": "daily_login"})
    maintenant = datetime.now(timezone.utc).isoformat()
    asyncio.run(execute_write(
        "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, stop_loss, status, "
        "realized_pnl, created_at, closed_at) VALUES (?, 'AAPL', 'LONG', 100, 1, 100, 1, 95, 'closed', 12.5, ?, ?)",
        (f"web_{uid}", maintenant, maintenant)))

    # Le vendredi soir de la semaine en cours.
    aujourdhui = aujourdhui_paris()
    vendredi = aujourdhui - timedelta(days=aujourdhui.weekday()) + timedelta(days=4)
    soir = datetime(vendredi.year, vendredi.month, vendredi.day, 23, 0, tzinfo=PARIS)
    B._envoyes.clear()
    asyncio.run(B.envoyer(soir))
    B._envoyes.clear()
    asyncio.run(B.envoyer(soir))   # même semaine : la clé empêche le doublon
    notes = [x for x in client.get("/api/community/notifications", headers=h).json()["notifications"]
             if x["type"] == "bilan"]
    assert len(notes) == 1 and notes[0]["link"] == "/semaine"
    assert "1 trade fermé, +12,50 €, et un stop posé à chacun." in notes[0]["message"]


def test_une_semaine_perdante_n_est_pas_une_belle_semaine():
    """Cinq pertes, un stop et une note à chacune : les règles ont tenu, mais on ne félicite pas."""
    l = B.lire(_semaine(trades=5, resultat=-2.79, gagnants=0, perdants=5, journal=9, meilleur=None), ACTIF)
    assert "Belle semaine" not in l["conseil"] and "dans le rouge" in l["conseil"]
    assert "Belle semaine" in B.lire(_semaine(), ACTIF)["conseil"]


def test_les_positions_ouvertes_se_comptent():
    rien = _semaine(trades=0, resultat=0, gagnants=0, journal=0, meilleur=None)
    assert "une position ouverte" in B.lire(rien, ACTIF, 1)["conseil"]
    assert "3 positions ouvertes" in B.lire(rien, ACTIF, 3)["conseil"]


def test_le_bilan_de_qui_debute():
    """Des achats et des ventes : ni journal, ni « trade fermé »."""
    def lu(ouvertes=0, activite=ACTIF, **k):
        l = B.lire(_semaine(**k), activite, ouvertes, debute=True)
        assert not {"trade", "trades", "journal", "position"} & set((l["titre"] + " " + l["conseil"]).lower().replace(".", " ").split())
        return l
    assert lu()["titre"] == "3 ventes cette semaine : +42,10 €." and "Belle semaine" in lu()["conseil"]
    assert lu()["constats"][0]["texte"] == "2 sur 3 avec un gain, le plus beau sur LVMH (+30,00 €)."
    assert "fictif" in lu(resultat=-5.0, gagnants=0, meilleur=None)["conseil"]
    assert "stop" in lu(sans_stop=1)["conseil"]
    rien = {"trades": 0, "resultat": 0, "gagnants": 0, "journal": 0, "meilleur": None}
    assert lu(**rien)["titre"] == "4 jours sur le site cette semaine, 2 leçons terminées."
    assert "premier achat" in lu(**rien)["conseil"] and "2 achats en cours" in lu(2, **rien)["conseil"]
    assert "pas passé" in lu(activite={"jours": 0, "analyses": 0, "lecons": 0, "serie": 0}, **rien)["titre"]


def _penser(profil, trades=0, ouvertes=()):
    from api.routes.semaine import _a_penser
    s = _semaine(trades=trades, resultat=0, gagnants=0, perdants=0, journal=trades, meilleur=None)
    return _a_penser({"style": "swing", **profil}, s, list(ouvertes), {}, {"a_venir": []})


def test_a_penser_ne_dit_pas_aucun_trade_a_qui_en_a_un():
    p = {"symbol": "AAPL", "direction": "LONG", "stop_loss": 95.0, "instrument": "cfd"}
    assert [x["titre"] for x in _penser({}, ouvertes=[p])] == ["Le risque d'écart à l'ouverture"]
    assert "une position" in _penser({}, ouvertes=[p])[0]["texte"]
    assert [x["titre"] for x in _penser({})] == ["Aucun trade cette semaine"]


def test_a_penser_pour_qui_debute():
    l = _penser({"debute": True, "goal": "comprendre"})
    assert [x["lien"] for x in l] == ["/espace/apprendre"] and _penser({"debute": True}) == []
    p = {"symbol": "AAPL", "direction": "LONG", "stop_loss": 95.0, "instrument": "cfd"}
    q = {**p, "symbol": "BTC-USD", "stop_loss": None}
    l = _penser({"debute": True, "style": "day", "goal": "comprendre"}, ouvertes=[p, q])
    assert len(l) == 2 and not any("métier" in x["texte"] for x in l)


def test_le_mois_est_le_meme_que_sur_le_reste_du_site():
    """22 séances pour une action, 30 jours pour une crypto : comme le tableau des actifs."""
    import pandas as pd
    from datetime import date
    from api.routes.semaine import _perf
    from api.services.tableau import ligne
    for symbole, pas in (("AAPL", "B"), ("BTC-USD", "D")):
        jours = pd.date_range(end="2026-12-25", periods=70, freq=pas)
        cours = [100 + (i * 37 % 23) + i / 7 for i in range(70)]
        df = pd.DataFrame({"Open": cours, "High": cours, "Low": cours, "Close": cours, "Volume": 1}, index=jours)
        b = {"t": [int(j.timestamp() * 1000) for j in jours], "o": cours, "h": cours, "l": cours, "c": cours, "v": None}
        crypto = symbole.endswith("-USD")
        attendu = ligne(b, "crypto" if crypto else "action", "crypto" if crypto else "usa", True)["p21"]
        assert _perf(df, date(2026, 12, 21), crypto)["mois_pct"] == attendu
        assert _perf(df.tail(12), date(2026, 12, 21), crypto)["mois_pct"] is None
