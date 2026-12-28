"""Un prix dans une phrase s'écrit comme à l'écran : la même monnaie, les mêmes décimales, jamais des pence ni des cents."""
import asyncio

import pytest

from api.routes import _trade_review, price_alerts
from api.routes._fr import prix_fr
from tests.test_espace_argent import base, client, compte, cours, ecrire  # noqa: F401

FINE, SOUDE = "\u202f", "\u00a0"


def net(t: str) -> str:
    return t.replace(FINE, " ").replace(SOUDE, " ")


@pytest.mark.parametrize("symbole, prix, ecrit", [
    ("LPT-USD", 0.6475, "0,6475 $"), ("BTC-USD", 48260.4, "48 260 $"), ("ETH-USD", 2914.6, "2 914,60 $"), ("PEPE24478-USD", 0.0000123, "0,00001230 $"),
    ("AAPL", 241.8, "241,80 $"), ("AI.PA", 186, "186,00 €"), ("NESN.SW", 84.22, "84,22 CHF"), ("7203.T", 2841.5, "2 841,50 ¥"),
    ("SHEL.L", 2530, "25,30 £"),            # la Bourse de Londres cote en pence
    ("ZW=F", 542.25, "5,42 $"),             # le blé, en cents
    ("GC=F", 4321.5, "4 321,5 $"), ("CL=F", 66.24, "66,24 $"),
    ("^GSPC", 7430.9, "7 430,9 pts"), ("^VIX", 14.2, "14,20 pts"),
    ("EURUSD=X", 1.06774, "1,0677"), ("USDJPY=X", 154.381, "154,38"),
])
def test_la_monnaie_et_les_decimales_de_l_ecran(symbole, prix, ecrit):
    assert net(prix_fr(prix, symbole)) == ecrit


def test_ce_qui_manque_ou_ce_qui_est_rond():
    assert prix_fr(None, "AAPL") == prix_fr("?", "AAPL") == "n.d."
    assert net(prix_fr(1234.5)) == "1 234,50"                       # sans actif, pas de monnaie inventée
    assert net(prix_fr(250, "TSLA", rond=True)) == "250 $"          # tel que la personne l'a tapé
    assert net(prix_fr(250.5, "TSLA", rond=True)) == "250,50 $"
    assert net(prix_fr(2500, "SHEL.L", rond=True)) == "25 £"


def test_deux_prix_differents_ne_s_ecrivent_pas_pareil():
    assert net(prix_fr(0.64998, "LPT-USD", 0.65)) == "0,64998 $"
    assert net(prix_fr(2.901, "NG=F", 2.904)) == "2,901 $" and net(prix_fr(2.904, "NG=F", 2.901)) == "2,904 $"
    assert net(prix_fr(2.901, "NG=F", 2.901)) == net(prix_fr(2.901, "NG=F")) == "2,90 $"


def test_le_constat_d_une_vente_dit_la_monnaie():
    pos = {"symbol": "SHEL.L", "direction": "LONG", "entry_price": 2530, "stop_loss": 2480, "take_profit": 2700, "amount": 200,
           "leverage": 1, "created_at": "2026-12-28T08:00:00+00:00", "closed_at": "2026-12-28T10:00:00+00:00"}
    dit = " ".join(net(x) for x in _trade_review.build_advice(pos, 2500, -2.4, "day", 120, None))
    assert "à la main à 25,00 £, avant le stop prévu à 24,80 £" in dit and "2 500" not in dit
    dit = " ".join(net(x) for x in _trade_review.build_advice(pos, 2480, -4, "day", 120, "stop_loss"))
    assert "Le stop à 24,80 £ a été touché" in dit


def test_une_alerte_dit_le_prix_tape_et_le_prix_du_moment(cours):  # noqa: F811
    _, uid = compte()
    asyncio.run(price_alerts._ensure_table())
    ecrire("INSERT INTO price_alerts (user_id, symbol, target, direction, status, created_at) VALUES (?, 'TSLA', 250, 'below', 'active', '2026-12-28')", str(uid))
    a = dict(base("SELECT * FROM price_alerts WHERE user_id = ?", str(uid))[0])
    assert asyncio.run(price_alerts.declencher_si_franchie(a, 249.998))
    n = base("SELECT title, message FROM user_notifications WHERE user_id = ? AND type = 'price_alert'", uid)[0]
    assert net(n["title"]) == "Tesla est passé sous 250 $" and "cote 249,998 $." in net(n["message"])
