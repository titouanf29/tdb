"""Les contrats à terme qui changent d'échéance : quand, et la variation juste ce jour-là."""

import asyncio
from datetime import date, datetime, timedelta, timezone

import pandas as pd
import pytest

from api.routes import _contrats as K
from api.routes import _prices, market
from api.routes._universe import classify


@pytest.fixture(autouse=True)
def memoire_neuve(monkeypatch):
    monkeypatch.setattr(K, "_COTES", {})
    monkeypatch.setattr(K, "_lu", -1e12)
    monkeypatch.setattr(K, "_verrou", None)


def seances(de: date, a: date) -> list[date]:
    return [d for k in range((a - de).days + 1) if K._ouvre(d := de + timedelta(days=k))]


# Le premier jour du contrat suivant dans la série de la source, retrouvé en
# comparant chaque clôture à celles des contrats datés.
VRAIS = [("GC=F", "2026-07-31"), ("GC=F", "2026-11-30"), ("SI=F", "2026-11-27"), ("PA=F", "2025-11-26"),
         ("CL=F", "2026-12-22"), ("BZ=F", "2026-12-01"), ("NG=F", "2026-11-27"), ("RB=F", "2026-12-01"),
         ("HO=F", "2026-12-01"), ("ZC=F", "2026-12-15"), ("ZW=F", "2026-12-15"), ("ZS=F", "2026-11-16"),
         ("LE=F", "2026-11-02"), ("HE=F", "2026-12-15"), ("GF=F", "2026-11-20"), ("KC=F", "2026-12-21"),
         ("SB=F", "2026-10-01"), ("CT=F", "2026-12-09"), ("OJ=F", "2026-11-10"), ("ALI=F", "2026-11-27")]


@pytest.mark.parametrize("symbole,quand", VRAIS)
def test_les_vrais_changements_tombent_au_jour_dit(symbole, quand):
    d = date.fromisoformat(quand)
    jours = seances(d - timedelta(days=9), d + timedelta(days=9))
    assert [jours[i] for i in K.releves(symbole, jours)] == [d]
    assert K.premier_jour(symbole, d) and not K.premier_jour(symbole, jours[-1])


def test_chaque_contrat_du_catalogue_a_sa_regle():
    assert {a["symbol"] for a in market.catalogue_actifs() if a["symbol"].endswith("=F")} <= set(K._REGLES)
    assert K.releves("AAPL", seances(date(2026, 1, 2), date(2026, 12, 1))) == []
    un_an = seances(date(2025, 12, 24), date(2026, 12, 24))
    assert {s: len(K.releves(s, un_an)) for s in ("GC=F", "NG=F", "ZC=F", "LE=F")} == {"GC=F": 5, "NG=F": 12, "ZC=F": 5, "LE=F": 6}
    assert classify("NG=F")


def test_en_direct_la_variation_du_contrat_l_emporte():
    # Le 24 décembre 2026 : janvier finissait à 3,543, février cote 3,125 et perd 1,76 %.
    assert K.change(3.125, 3.543, 3.125, -1.76)
    # La nuit venue, la série revient à janvier : 3,444 contre 3,543, tout est cohérent.
    assert not K.change(3.444, 3.543, 3.125, -1.76)
    # Une vraie chute de 12 % : le contrat et la série disent la même chose.
    assert not K.change(3.118, 3.543, 3.118, -11.995)
    # Le sucre, dont la compensation diffère d'un cheveu.
    assert not K.change(17.5, 17.67, 17.5, -0.971)
    # Le cacao du 24 décembre 2026 : le même contrat, mais deux clôtures de la veille à la source (5 743 et 5 730).
    assert not K.change(5692, 5743, 5692, -.668)
    assert not K.change(3.1, 3.5, None, None) and not K.change(3.1, 3.5, 3.1, -100)


def reponse(clotures, prix, variation):
    return {"close": clotures, "fulldayPrice": prix, "fulldayChangePercent": variation}


def test_ce_que_rend_la_source_et_ce_qu_on_en_dit(monkeypatch):
    t = datetime(2026, 12, 24, 17, 0, tzinfo=timezone.utc)
    lues = K.lire_cotes({"NG=F": reponse([3.581, 3.543, 3.125], 3.125, -1.76), "GC=F": reponse([3607.3, 3618.6, 3646.7], 3646.7, .777),
                         "CC=F": reponse([5000], 5000, 1), "SI=F": None}, t)
    d = date(2026, 12, 24)
    assert lues == {"NG=F": (d, True, -1.76), "GC=F": (d, False, .78)}
    assert K.du_jour("NG=F", d, lues) == (True, -1.76) and K.du_jour("GC=F", d, lues) == (False, None)
    assert K.du_jour("NG=F", date(2026, 12, 23), lues) == (False, None)  # une bougie d'hier : la lecture ne parle pas d'elle
    assert K.du_jour("NG=F", date(2026, 11, 27), {}) == (True, None)     # sans la source, l'échéance suffit à se taire
    jours = seances(date(2026, 11, 20), d)
    assert [jours[i] for i in K.rangs("NG=F", jours, lues)] == [date(2026, 11, 27), d]
    assert [jours[i] for i in K.rangs("NG=F", jours, {})] == [date(2026, 11, 27)]
    # Vingt minutes après la reprise du soir, la source mêle deux séances.
    assert K.lire_cotes({"NG=F": reponse([3.581, 3.543, 3.125], 3.125, -1.76)}, datetime(2026, 12, 22, 23, 20, tzinfo=timezone.utc)) == {}


def test_une_panne_de_la_source_ne_casse_rien(monkeypatch):
    appels = []

    async def panne(_s):
        appels.append(1)
        raise OSError
    monkeypatch.setattr(K, "_telecharger", panne)
    assert asyncio.run(K.cotes()) == {} and asyncio.run(K.cotes()) == {}
    assert len(appels) == 1  # et on ne la harcèle pas


def test_le_prix_porte_la_variation_du_contrat(monkeypatch):
    import yfinance

    class Faux:
        last_price, previous_close, regular_market_previous_close, three_month_average_volume = 3.125, 3.154, 3.543, 5
        history_metadata = {"regularMarketPrice": 3.125, "regularMarketChangePercent": -1.76}

        def __init__(self, s):
            self.fast_info = self
    monkeypatch.setattr(yfinance, "Ticker", Faux)
    lu = _prices._yf_one("NG=F")[1]
    assert lu["change"] == -1.76 and lu["contrat"] is True
    assert "contrat" not in _prices._yf_one("AAPL")[1]
    # La veille de la source est un peu à côté : la variation juste, sans crier au changement.
    monkeypatch.setattr(Faux, "regular_market_previous_close", 3.189)
    lu = _prices._yf_one("NG=F")[1]
    assert lu["change"] == -1.76 and "contrat" not in lu
    monkeypatch.setattr(Faux, "regular_market_previous_close", 3.543)
    # Sans la variation de la source : on se tait le lendemain d'une échéance, et seulement ce jour-là.
    monkeypatch.setattr(Faux, "history_metadata", {})
    lu = _prices._yf_one("NG=F")[1]
    apres, avant = (datetime(2026, 11, j, 16, 0, tzinfo=timezone.utc) for j in (27, 24))
    assert market._sans_fausse_variation("NG=F", lu, apres) == {"price": 3.125, "volume": 5, "change": None, "contrat": True}
    assert market._sans_fausse_variation("NG=F", lu, avant) == {"price": 3.125, "volume": 5, "change": -11.8}


def test_la_serie_dit_ses_changements():
    jours = seances(date(2026, 11, 20), date(2026, 12, 4))
    df = pd.DataFrame({k: [3.0 + i / 100 for i in range(len(jours))] for k in ("Open", "High", "Low", "Close")} | {"Volume": 10},
                      index=pd.DatetimeIndex(jours).tz_localize("America/New_York"))
    import json
    x = json.loads(market._ecrire_series({"NG=F": df}, "1mo", "1d")["NG=F"])
    assert [jours[i] for i in x["contrats"]] == [date(2026, 11, 27)]
    assert "contrats" not in json.loads(market._ecrire_series({"AAPL": df}, "1mo", "1d")["AAPL"])
