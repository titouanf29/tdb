"""Le rappel du soir : quels trades, quand, et une seule fois."""

import asyncio
import time
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from main import app
from api.database import execute_write
from api.services import mots_du_journal
from api.services import rappel_journal as R
from api.temps import PARIS

client = TestClient(app)
NOMS = {"MC.PA": "LVMH", "GC=F": "Or"}


def test_la_fenetre_du_soir():
    soir = datetime(2026, 11, 3, 18, 45, tzinfo=PARIS)
    assert R.jour_d_envoi(soir) == "2026-11-03"
    assert R.jour_d_envoi(soir.replace(hour=18, minute=15)) is None
    assert R.jour_d_envoi(soir.replace(hour=20, minute=0)) is None
    assert R.jour_d_envoi(datetime(2026, 11, 8, 19, 0, tzinfo=PARIS)) == "2026-11-08"   # le dimanche aussi


def test_un_mot_de_la_personne_compte_une_ligne_du_site_non():
    jour, a = "2026-11-03", "2026-11-03T09:00:00+00:00"
    fermees = [{"symbol": s, "realized_pnl": 1.0, "created_at": a, "closed_at": f"{j}T15:00:00+00:00"}
               for s, j in (("MC.PA", jour), ("GC=F", jour), ("AAPL", "2026-11-02"))]
    faits = "Achat.\nEntrée à 100,00, sortie à 99,00 après 6 h.\nClôture automatique sur le stop.\n\nPourquoi suis-je entré ? "
    lignes = [{"symbol": s, "entry_time": a, "created_at": a, "pre_trade_notes": faits,
               "post_trade_notes": "• Le stop a fait son travail.\n\nCe que je referais pareil : \nCe que je changerais : "} for s in ("MC.PA", "GC=F")]
    lignes[0]["post_trade_notes"] += "attendre la clôture."

    def manquantes(*autres):
        l = [{**x, "notee": bool(mots_du_journal.mots(x))} for x in [*lignes, *autres]]
        return [p["symbol"] for p in R.sans_note(fermees, l, jour)]
    assert manquantes() == ["GC=F"]                                     # AAPL est d'hier, LVMH a son mot
    note = {"symbol": "GC=F", "entry_time": None, "post_trade_notes": "Entré trop tôt."}
    assert manquantes({**note, "created_at": "2026-11-03T18:00:00+00:00"}) == []       # ajoutée à la main, depuis
    assert manquantes({**note, "created_at": "2026-11-01T18:00:00+00:00"}) == ["GC=F"]  # d'un trade d'avant


def test_les_phrases():
    titre, message = R.rediger([{"symbol": "MC.PA", "realized_pnl": 12.5}], NOMS, "2026-12-28")
    assert titre == "Relisez votre trade sur LVMH" and message.startswith("Fermé lundi 28 décembre à +12,50 €, sans note")
    titre, message = R.rediger([{"symbol": "GC=F", "realized_pnl": -4}, {"symbol": "MC.PA", "realized_pnl": 1}], NOMS, "2027-01-01")
    assert titre == "2 trades fermés vendredi 1er janvier, sans note" and message.startswith("Or (−4,00 €) et 1 autre.")
    assert "aujourd'hui" not in titre + message                # la cloche le montre encore trois jours plus tard


def test_envoye_une_seule_fois():
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.55.{n % 250}.{(n // 250) % 250}"}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"soir.{n}@example.com", "password": "Bonjour2026", "username": f"soir{n % 10**7}"}).json()
    uid, h = d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}
    maintenant = datetime.now(timezone.utc)
    asyncio.run(execute_write(
        "INSERT INTO positions (user_id, symbol, direction, entry_price, quantity, amount, leverage, status, "
        "realized_pnl, created_at, closed_at) VALUES (?, 'MC.PA', 'LONG', 100, 1, 100, 1, 'closed', -3.2, ?, ?)",
        (f"web_{uid}", maintenant.isoformat(), maintenant.isoformat())))
    soir = datetime.now(PARIS).replace(hour=19, minute=0)
    R._envoyes.clear()
    asyncio.run(R.envoyer(soir))
    R._envoyes.clear()
    asyncio.run(R.envoyer(soir))
    notes = [x for x in client.get("/api/community/notifications", headers=h).json()["notifications"]
             if x["type"] == "journal"]
    assert len(notes) == 1 and notes[0]["link"] == "/journal"
    assert notes[0]["title"] == "Relisez votre trade sur LVMH"
    # Une note écrite : plus rien à rappeler demain pour ce trade.
    client.post("/api/journal", headers=h, json={"symbol": "MC.PA", "direction": "LONG", "post_trade_notes": "Entré trop tôt."})
    R._envoyes.clear()
    asyncio.run(execute_write("DELETE FROM user_notifications WHERE user_id = ? AND type = 'journal'", (uid,)))
    asyncio.run(R.envoyer(soir))
    assert not [x for x in client.get("/api/community/notifications", headers=h).json()["notifications"] if x["type"] == "journal"]
