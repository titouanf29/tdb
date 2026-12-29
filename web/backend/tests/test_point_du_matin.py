"""Le point du matin : ce qu'il dit, quand il part, et une seule fois."""

import asyncio
import time
from datetime import date, datetime, timezone

from fastapi.testclient import TestClient

from main import app
from api.database import execute_write
from api.services import point_du_matin as M
from api.temps import PARIS

client = TestClient(app)

MARDI, MERCREDI = date(2026, 11, 3), date(2026, 11, 4)
MARCHES = [("le CAC 40", 0.34, MARDI), ("le S&P 500", -0.21, MARDI), ("le bitcoin", 1.8, MERCREDI)]
AGENDA = [{"nom": "Décision de la Fed", "heure": "20 h"}]


def test_avec_des_favoris_et_une_position():
    titre, message = M.rediger(
        [{"symbol": "MC.PA", "nom": "LVMH", "pct": 2.4, "jour": MARDI}, {"symbol": "AAPL", "nom": "Apple", "pct": -0.8, "jour": MARDI}],
        {"n": 2, "pnl": 34.1}, ["LVMH"], AGENDA, MARCHES, 4, MERCREDI)
    assert titre == "LVMH +2,4 % hier"
    assert message == ("Vos actifs hier : LVMH +2,4 % et Apple −0,8 %. Vos 2 positions ouvertes sont à +34,10 €. "
                       "Toutes les vérifications passent sur LVMH : à vous de juger. "
                       "À 20 h, décision de la Fed : les cours peuvent bouger vite autour. "
                       "Série en cours : 4 jours. Une analyse aujourd'hui la prolonge.")


def test_sans_rien_de_suivi_les_grands_marches():
    titre, message = M.rediger([], {"n": 0, "pnl": 0}, [], [], MARCHES, 0, MERCREDI)
    assert titre == "Votre point du matin"
    assert message.startswith("Ce matin, le bitcoin est à +1,8 %. Hier, le CAC 40 a fini à +0,3 % et le S&P 500 à −0,2 %.")
    assert "Séance calme" not in message  # il y a déjà quelque chose à lire


def test_le_titre_suit_la_proposition_quand_rien_ne_bouge_fort():
    titre, _ = M.rediger([{"symbol": "AAPL", "nom": "Apple", "pct": 0.4, "jour": MARDI}], {"n": 0}, ["Apple"], [], MARCHES, 1, MERCREDI)
    assert titre == "Apple : toutes les vérifications passent"


def test_une_seule_position_au_singulier():
    _, message = M.rediger([], {"n": 1, "pnl": -5}, [], [], [], 0, MERCREDI)
    assert message.startswith("Votre position ouverte est à −5,00 €.")
    assert "Séance calme" not in message


def test_la_fenetre_d_envoi():
    mardi = datetime(2026, 11, 3, 9, 0, tzinfo=PARIS)
    assert M.jour_d_envoi(mardi) == "2026-11-03"
    assert M.jour_d_envoi(mardi.replace(hour=8, minute=30)) is None
    assert M.jour_d_envoi(mardi.replace(hour=10, minute=5)) is None
    assert M.jour_d_envoi(datetime(2026, 11, 7, 9, 0, tzinfo=PARIS)) is None   # samedi
    assert M.jour_d_envoi(datetime(2026, 12, 25, 9, 0, tzinfo=PARIS)) is None   # Noël


def test_au_retour_d_un_pont_le_message_nomme_le_dernier_jour():
    from api.routes._seances import jour_dit, jour_du_cours
    matin = lambda j, h=8, m=50: datetime(j.year, j.month, j.day, h, m, tzinfo=PARIS)  # noqa: E731
    dit = lambda s, j, *a: jour_dit(jour_du_cours(s, None, matin(j, *a)), j)            # noqa: E731
    assert dit("AI.PA", date(2026, 12, 23)) == "hier" and dit("AI.PA", date(2026, 12, 21)) == "vendredi"
    assert dit("AI.PA", date(2026, 12, 28)) == dit("AAPL", date(2026, 12, 28)) == "jeudi"   # Noël tombait un vendredi
    # Le lendemain d'un jour férié d'un seul côté de l'Atlantique : chacun sa date.
    assert (dit("^FCHI", date(2026, 11, 27)), dit("^GSPC", date(2026, 11, 27))) == ("hier", "mercredi")
    assert (dit("^FCHI", date(2027, 3, 30)), dit("^GSPC", date(2027, 3, 30))) == ("jeudi", "hier")
    # Passé l'ouverture de Paris et le retard des cours, sa variation est déjà celle du jour ; le bitcoin a la sienne depuis 1 h.
    assert (dit("AI.PA", date(2026, 12, 23), 9, 10), dit("AI.PA", date(2026, 12, 23), 9, 20)) == ("hier", "aujourd'hui")
    assert dit("BTC-USD", date(2026, 12, 23)) == "aujourd'hui"
    assert jour_dit(date(2027, 2, 16), date(2027, 2, 24)) == "mardi 16 février"
    pont = [{"symbol": "AAPL", "nom": "Apple", "pct": 2.4, "jour": date(2026, 12, 24)}]
    titre, message = M.rediger(pont, {"n": 0}, [], [], MARCHES, 0, date(2026, 12, 28))
    assert titre == "Apple +2,4 % jeudi" and message.startswith("Vos actifs jeudi : Apple +2,4 %.")
    pont.append({"symbol": "BTC-USD", "nom": "Bitcoin", "pct": -1, "jour": date(2026, 12, 28)})
    assert M.rediger(pont, {"n": 0}, [], [], MARCHES, 0, date(2026, 12, 28))[1].startswith("Vos actifs à leur dernière séance : Apple +2,4 % et Bitcoin −1,0 %.")
    assert M.rediger(pont[1:], {"n": 0}, [], [], MARCHES, 0, date(2026, 12, 28))[1].startswith("Vos actifs ce matin : Bitcoin −1,0 %.")


def test_envoye_une_seule_fois_a_ceux_qui_suivent_quelque_chose(monkeypatch):
    n = int(time.time() * 1000)
    ip = {"X-Forwarded-For": f"10.44.{n % 250}.{(n // 250) % 250}"}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"matin.{n}@example.com", "password": "Bonjour2026", "username": f"matin{n % 10**7}"}).json()
    uid, h = d["user"]["id"], {"Authorization": f"Bearer {d['access_token']}"}
    client.post("/api/favorites", headers=h, json={"symbol": "MC.PA"})

    async def faux_cours(symboles):
        return {s: {"price": 100.0, "change": 1.6 if s == "MC.PA" else 0.2, "volume": 0} for s in symboles}
    monkeypatch.setattr(M, "_cours", faux_cours)

    # Un mardi matin, dans la fenêtre.
    matin = datetime(2026, 11, 3, 8, 50, tzinfo=PARIS).astimezone(timezone.utc)
    M._envoyes.clear()
    asyncio.run(M.envoyer(matin))
    M._envoyes.clear()
    asyncio.run(M.envoyer(matin))   # même jour : la clé empêche le doublon
    notes = [x for x in client.get("/api/community/notifications", headers=h).json()["notifications"]
             if x["type"] == "matin"]
    assert len(notes) == 1 and notes[0]["link"] == "/dashboard"
    assert "LVMH +1,6 %" in notes[0]["message"]
