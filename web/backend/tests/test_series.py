"""Les bougies d'une liste, le graphique, les cours et les taux : vrais, groupés, jamais inventés."""
import asyncio
import json
import math
import random
import time
from datetime import datetime, timedelta, timezone

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import _prices, _qualite, market

client = TestClient(app)
NAN = float("nan")


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


@pytest.fixture(scope="module")
def compte():
    n = int(time.time() * 1000)
    r = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"series.{n}@example.com", "password": "Bonjour2026", "first_name": "Zoé",
        "username": f"serie{n % 10**7}"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def cours(index, lignes=None, volume=1000.0):
    lignes = lignes or [(10.0 + i, 12.0 + i, 9.0 + i, 11.0 + i) for i in range(len(index))]
    df = pd.DataFrame(lignes, columns=["Open", "High", "Low", "Close"], index=index)
    df["Volume"] = volume
    return df


def jours(n=5, debut="2026-12-01", tz=None):
    return pd.date_range(debut, periods=n, freq="D", tz=tz)


@pytest.fixture
def source(monkeypatch):
    """Yahoo, remplacé : `source.donnees` est ce qu'il a, `source.appels` ce qu'on lui a demandé."""
    class Source:
        donnees: dict = {}
        appels: list = []
        lent = 0.0

        def groupe(self, symbols, period, interval):
            self.appels.append((tuple(symbols), period, interval))
            time.sleep(self.lent)
            return {s: self.donnees[s].copy() for s in symbols if s in self.donnees}

        def seul(self, symbol, period, interval):
            self.appels.append(((symbol,), period, interval))
            return self.donnees[symbol].copy() if symbol in self.donnees else pd.DataFrame()

    async def muet(*_a):
        return pd.DataFrame()

    s = Source()
    s.donnees, s.appels = {}, []
    for garde in (_prices._OHLCV_CACHE, _prices._MUETS, _prices._EN_VOL, market._MORCEAUX):
        garde.clear()
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", s.groupe)
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", s.seul)
    monkeypatch.setattr(_qualite, "twelvedata_ohlcv", muet)
    yield s
    for garde in (_prices._OHLCV_CACHE, _prices._MUETS, _prices._EN_VOL, market._MORCEAUX):
        garde.clear()


def lire(h, symbols, **q):
    r = client.get("/api/market/series", params={"symbols": symbols, **q}, headers={**h, **_ip()})
    assert r.status_code == 200, r.text
    return r.json()


# ── /series ──────────────────────────────────────────────────────────────────


def test_il_faut_un_compte(source):
    assert client.get("/api/market/series?symbols=AI.PA", headers=_ip()).status_code == 401
    assert source.appels == []


def test_une_liste_et_ses_manquants(source, compte):
    source.donnees = {"AI.PA": cours(jours()), "^FCHI": cours(jours(), volume=0.0)}
    r = lire(compte, "ai.pa, ^FCHI,XYZ,AI.PA,<b>", period="1mo")
    assert list(r["series"]) == ["AI.PA", "^FCHI"] and r["manquants"] == ["XYZ", "<B>"]
    s = r["series"]["AI.PA"]
    assert set(s) == {"t", "o", "h", "l", "c", "v", "seances", "jours", "source"}
    assert s["t"][0] == int(datetime(2026, 12, 1, tzinfo=timezone.utc).timestamp() * 1000)
    assert s["c"] == [11.0, 12.0, 13.0, 14.0, 15.0] and s["v"] == [1000] * 5
    assert s["seances"] is None and s["jours"] is None and s["source"] == "yahoo"
    assert r["series"]["^FCHI"]["v"] is None       # un indice n'a pas de volume
    assert all("<B>" not in a[0] for a in source.appels)


def test_en_cache_rien_n_est_redemande_meme_un_symbole_mort(source, compte):
    source.donnees = {"AI.PA": cours(jours())}
    un = lire(compte, "AI.PA,XYZ")
    n = len(source.appels)
    assert lire(compte, "AI.PA,XYZ") == un and len(source.appels) == n


def test_les_bougies_incompletes_sont_ecartees_et_les_meches_tiennent(source, compte):
    source.donnees = {"GC=F": cours(jours(4), [
        (10, 12, 9, 11), (10, NAN, 9, 11), (0, 12, 9, 11),
        (10, 10.5, 10.2, 13),      # la clôture de l'or, fixée hors de la bougie
    ])}
    s = lire(compte, "GC=F")["series"]["GC=F"]
    assert len(s["t"]) == 2
    assert s["h"] == [12, 13] and s["l"] == [9, 10]


def test_que_des_trous_c_est_un_manquant(source, compte):
    source.donnees = {"AI.PA": cours(jours(2), [(NAN,) * 4] * 2)}
    assert lire(compte, "AI.PA") == {"series": {}, "manquants": ["AI.PA"]}


@pytest.mark.parametrize("symbole, fuseau", [("7203.T", "Asia/Tokyo"), ("AAPL", "America/New_York"),
                                             ("EURUSD=X", "Europe/London"), ("BTC-USD", "UTC")])
def test_la_bougie_du_jour_garde_la_date_de_sa_place(source, compte, symbole, fuseau):
    """Minuit à Tokyo, c'est la veille à Paris : la bougie reculait d'un jour."""
    source.donnees = {symbole: cours(jours(3, tz=fuseau))}
    t = lire(compte, symbole)["series"][symbole]["t"]
    assert [datetime.fromtimestamp(x / 1000, timezone.utc).isoformat()[:19] for x in t] == [
        "2026-12-01T00:00:00", "2026-12-02T00:00:00", "2026-12-03T00:00:00"]


def test_deux_bougies_pour_un_jour_la_derniere_reste(source, compte):
    idx = pd.DatetimeIndex(["2026-12-02", "2026-12-01", "2026-12-02 15:30"])
    source.donnees = {"AI.PA": cours(idx, [(10, 12, 9, 11), (8, 9, 7, 8), (10, 14, 9, 13)])}
    assert lire(compte, "AI.PA")["series"]["AI.PA"]["c"] == [8, 13]


@pytest.mark.parametrize("symbole, fuseau, debut, attendu", [
    ("AI.PA", "Europe/Paris", "2026-12-01 16:00", [0, 8, 32]),       # le jour change à minuit à Paris
    ("AAPL", "America/New_York", "2026-12-01 14:00", [0, 10, 34]),   # à minuit à New York
    ("BTC-USD", "UTC", "2026-12-01 21:00", [0, 3, 27]),              # crypto : à minuit UTC
    ("EURUSD=X", "Europe/London", "2026-12-01 21:00", [0, 3, 27]),   # devises : à minuit à Londres
    ("GC=F", "America/New_York", "2026-12-01 15:00", [0, 3, 27]),    # l'or : à 18 h à New York, la veille au soir
    ("ZW=F", "America/New_York", "2026-12-01 15:00", [0, 5, 29]),    # le blé : à 20 h
])
def test_les_seances_d_une_serie_fine(source, compte, symbole, fuseau, debut, attendu):
    idx = pd.date_range(debut, periods=36, freq="h", tz=fuseau)
    source.donnees = {symbole: cours(idx)}
    s = lire(compte, symbole, period="5d", interval="1h")["series"][symbole]
    assert s["seances"] == attendu
    # La date de chaque séance s'écrit comme le `t` d'une bougie du jour.
    premier = 2 if symbole.endswith("=F") and idx[0].hour >= 18 else 1
    assert [datetime.fromtimestamp(j / 1000, timezone.utc).day for j in s["jours"]] == [premier, premier + 1, premier + 2]
    assert s["t"][0] == int(idx[0].timestamp() * 1000)


def test_la_source_de_secours_ecrit_l_heure_de_la_place(source, compte, monkeypatch):
    async def secours(symbol, period, interval):
        return cours(pd.date_range("2026-12-01 09:30", periods=3, freq="5min"))
    monkeypatch.setattr(_qualite, "twelvedata_ohlcv", secours)
    s = lire(compte, "AAPL", period="5d", interval="5m")["series"]["AAPL"]
    assert s["source"] == "twelvedata"
    assert s["t"][0] == int(datetime(2026, 12, 1, 14, 30, tzinfo=timezone.utc).timestamp() * 1000)
    # Relue en cache, elle dit toujours d'où elle vient.
    assert lire(compte, "AAPL", period="5d", interval="5m")["series"]["AAPL"]["source"] == "twelvedata"


def test_la_source_se_tait_la_derniere_serie_est_servie_et_dite(source, compte):
    source.donnees = {"AI.PA": cours(jours())}
    un = lire(compte, "AI.PA")["series"]["AI.PA"]
    cle = ("AI.PA", "1y", "1d")
    _prices._OHLCV_CACHE[cle] = (time.monotonic() - 10 ** 6, _prices._OHLCV_CACHE[cle][1])
    source.donnees = {}
    for _ in range(2):
        deux = lire(compte, "AI.PA")["series"]["AI.PA"]
        assert deux == {**un, "source": "cache_expire"}


def test_une_panne_generale_ne_redemande_pas_tout_un_a_un(source, compte):
    lire(compte, ",".join(f"T{i}" for i in range(40)))
    assert all(len(a[0]) == 10 for a in source.appels) and len(source.appels) == 4


def test_les_nombres_ont_six_chiffres_et_les_devises_quatre_decimales(source, compte):
    source.donnees = {
        "BTC-USD": cours(jours(1), [(98765.4321, 98765.4321, 98765.4321, 98765.4321)]),
        "SHIB-USD": cours(jours(1), [(0.0000123456789,) * 4]),
        "USDJPY=X": cours(jours(1), [(161.873456,) * 4]),
        "EURUSD=X": cours(jours(1), [(1.0712349,) * 4]),
    }
    r = {k: v["c"][0] for k, v in lire(compte, "BTC-USD,SHIB-USD,USDJPY=X,EURUSD=X")["series"].items()}
    assert r == {"BTC-USD": 98765.4, "SHIB-USD": 0.0000123457, "USDJPY=X": 161.8735, "EURUSD=X": 1.07123}


def test_combien_d_actifs_et_quelles_periodes(source, compte):
    def statut(n, **q):
        return client.get("/api/market/series", headers={**compte, **_ip()},
                          params={"symbols": ",".join(f"T{i}" for i in range(n)), **q})
    assert statut(60).status_code == 200 and statut(61).status_code == 400
    assert statut(6, interval="15m", period="5d").status_code == 200
    r = statut(7, interval="1h", period="5d")
    assert r.status_code == 400 and r.json()["detail"] == "6 actifs au plus à la fois."
    assert statut(1, period="3y").status_code == 422 and statut(1, interval="1m").status_code == 422
    assert client.get("/api/market/series?symbols=,", headers={**compte, **_ip()}).json() == {"series": {}, "manquants": []}


def test_des_bougies_fines_au_dela_de_ce_que_la_source_garde(source, compte):
    """Un an de bougies de 5 minutes n'existe pas : la source rendait une page vide."""
    for period, interval, demande in (("1y", "5m", "60d"), ("3mo", "15m", "60d"), ("max", "1h", "2y"), ("1mo", "5m", "1mo")):
        source.appels.clear()
        lire(compte, "AI.PA", period=period, interval=interval)
        assert source.appels[0][1] == demande


# ── Deux visiteurs à la fois ─────────────────────────────────────────────────


def test_deux_visiteurs_un_seul_telechargement(source):
    source.donnees, source.lent = {"AI.PA": cours(jours()), "MC.PA": cours(jours())}, 0.2

    async def ensemble():
        return await asyncio.gather(
            _prices.series_ohlcv(["AI.PA", "MC.PA"], "1y", "1d"),
            _prices.series_ohlcv(["MC.PA", "AI.PA"], "1y", "1d"),
            _prices.fetch_ohlcv("AI.PA", "1y", "1d"))
    a, b, seul = asyncio.run(ensemble())
    assert sorted(s for appel in source.appels for s in appel[0]) == ["AI.PA", "MC.PA"]
    assert a["AI.PA"].equals(b["AI.PA"]) and seul.equals(a["AI.PA"])
    assert a["AI.PA"] is not b["AI.PA"]      # chacun sa copie : en changer une n'abîme pas l'autre
    assert _prices._EN_VOL == {}


def test_le_premier_visiteur_s_en_va_le_second_a_sa_reponse(source):
    source.donnees, source.lent = {"AI.PA": cours(jours())}, 0.2

    async def ensemble():
        un = asyncio.create_task(_prices.series_ohlcv(["AI.PA"], "1y", "1d"))
        await asyncio.sleep(0.05)
        deux = asyncio.create_task(_prices.series_ohlcv(["AI.PA"], "1y", "1d"))
        await asyncio.sleep(0.05)
        un.cancel()
        return await deux
    assert "AI.PA" in asyncio.run(ensemble()) and len(source.appels) == 1


def test_un_actif_absent_du_lot_attendu_est_redemande_une_seule_fois(source):
    source.lent = 0.1

    async def ensemble():
        lot = asyncio.create_task(_prices.prewarm_ohlcv(["XYZ"], "1y", "1d"))
        await asyncio.sleep(0.02)
        return await asyncio.gather(lot, *[_prices.fetch_ohlcv("XYZ", "1y", "1d") for _ in range(5)])
    lot, *autres = asyncio.run(ensemble())
    assert lot == {} and all(d.empty for d in autres)
    assert len(source.appels) == 2


def test_une_source_trop_lente_ne_retient_pas_la_page(source, monkeypatch):
    source.donnees, source.lent = {"AI.PA": cours(jours())}, 0.4
    monkeypatch.setattr(_prices, "_ATTENTE_SERIES", 0.1)

    async def deux_fois():
        un = await _prices.series_ohlcv(["AI.PA"], "1y", "1d")
        await asyncio.sleep(0.6)
        return un, await _prices.series_ohlcv(["AI.PA"], "1y", "1d")
    un, deux = asyncio.run(deux_fois())
    assert un == {} and "AI.PA" in deux and len(source.appels) == 1


# ── /chart ───────────────────────────────────────────────────────────────────


def test_le_graphique_passe_par_le_cache_et_accepte_dix_ans(source):
    source.donnees = {"AAPL": cours(jours())}
    for _ in range(2):
        r = client.get("/api/market/chart/aapl?period=10y&interval=1d", headers=_ip())
        assert r.status_code == 200
    d = r.json()
    assert source.appels == [(("AAPL",), "10y", "1d")]
    assert set(d) == {"symbol", "period", "interval", "data"} and d["period"] == "10y" and len(d["data"]) == 5
    assert d["data"][0] == {"timestamp": 1764547200000 + 365 * 86400000, "open": 10.0, "high": 12.0, "low": 9.0,
                            "close": 11.0, "volume": 1000}
    assert client.get("/api/market/chart/XYZ?period=1mo", headers=_ip()).status_code == 404


# ── /prices ──────────────────────────────────────────────────────────────────


def test_un_cours_dit_quand_il_a_ete_lu(monkeypatch):
    monkeypatch.setattr(_prices, "_QUOTE_CACHE", {})
    monkeypatch.setattr(_prices, "_yf_fast_info",
                        lambda syms: {s: {"price": 10.0, "change": 1.0, "volume": 5} for s in syms if s != "XYZ"})
    r = client.get("/api/market/prices?symbols=GC=F,XYZ", headers=_ip()).json()["prices"]
    assert set(r) == {"GC=F"} and set(r["GC=F"]) == {"price", "change", "volume", "heure", "jour"}
    age = datetime.now(timezone.utc) - datetime.fromisoformat(r["GC=F"]["heure"])
    assert 0 <= age.total_seconds() < 10
    # Relu en mémoire, il garde l'heure de sa lecture.
    monkeypatch.setitem(_prices._QUOTE_CACHE, "GC=F", (time.monotonic(), {"price": 10.0, "heure": "2026-01-01T00:00:00+00:00"}))
    r = client.get("/api/market/prices?symbols=GC=F", headers=_ip()).json()["prices"]
    assert r["GC=F"]["heure"] == "2026-01-01T00:00:00+00:00"


def test_la_variation_du_jour_part_de_la_cloture_officielle(monkeypatch):
    """L'or : 3 618,6 à la clôture, 3 657,5 au dernier échange avant minuit."""
    import yfinance

    class Faux:
        last_price, previous_close, regular_market_previous_close, three_month_average_volume = 3662.0, 3657.5, 3618.6, 5

        def __init__(self, s):
            self.fast_info = self
    monkeypatch.setattr(yfinance, "Ticker", Faux)
    assert _prices._yf_one("GC=F")[1]["change"] == 1.2
    # la clôture du jour d'une devise est fausse à la source : le dernier échange
    assert _prices._yf_one("EURUSD=X")[1]["change"] == 0.12
    # une veille sans cours ne donne pas un nombre qui casse la réponse
    monkeypatch.setattr(Faux, "regular_market_previous_close", NAN)
    assert _prices._yf_one("GC=F")[1]["change"] == 0.12
    monkeypatch.setattr(Faux, "previous_close", NAN)
    assert _prices._yf_one("GC=F")[1]["change"] == 0.0


def test_un_prix_dit_son_instant_et_sa_seance(monkeypatch):
    """La source rend, avec le prix, l'heure de sa cotation et le plus haut du jour : la page n'attend pas les bougies."""
    import pandas as pd
    import yfinance

    class Faux:
        last_price, regular_market_previous_close, three_month_average_volume = 142.07, 141.85, 5
        open, day_high, day_low, last_volume = 141.86, 143.15, 141.07, 39_818_602
        history_metadata = {"regularMarketPrice": 142.07, "regularMarketTime": pd.Timestamp("2026-12-29 10:28:49", tz="America/New_York")}

        def __init__(self, s):
            self.fast_info = self
    monkeypatch.setattr(yfinance, "Ticker", Faux)
    monkeypatch.setattr(_prices, "_QUOTE_CACHE", {})
    lu = _prices._yf_one("NVDA")[1]
    assert lu["cote_le"] == "2026-12-29T15:28:49+00:00" and lu["seance"] == {"o": 141.86, "h": 143.15, "l": 141.07, "v": 39818602}
    # La page reçoit le jour de cette cotation, pas l'instant lui-même.
    r = client.get("/api/market/prices?symbols=NVDA", headers=_ip()).json()["prices"]["NVDA"]
    assert "cote_le" not in r and r["seance"]["h"] == 143.15
    assert datetime.fromtimestamp(r["jour"] / 1000, timezone.utc).date().isoformat() == "2026-12-29"
    # Un instant écrit en secondes se lit aussi.
    monkeypatch.setattr(Faux, "history_metadata", {"regularMarketPrice": 142.07, "regularMarketTime": 1798558129})
    assert _prices._yf_one("NVDA")[1]["cote_le"] == "2026-12-29T15:28:49+00:00"
    # Le prix n'est pas celui dont parle la source, ou sort de sa propre séance : on ne dit rien de plus.
    monkeypatch.setattr(Faux, "history_metadata", {"regularMarketPrice": 150.0, "regularMarketTime": 1798558129})
    assert set(_prices._yf_one("NVDA")[1]) == {"price", "change", "volume"}
    monkeypatch.setattr(Faux, "history_metadata", {"regularMarketPrice": 142.07, "regularMarketTime": 1798558129})
    monkeypatch.setattr(Faux, "day_high", 141.9)
    assert "seance" not in _prices._yf_one("NVDA")[1]
    monkeypatch.setattr(Faux, "day_high", NAN)
    assert "seance" not in _prices._yf_one("NVDA")[1]


def test_un_symbole_ne_sort_pas_de_l_adresse(source, compte, monkeypatch):
    """« AAPL?x=1 » rendait le cours d'Apple sous un faux nom, et « ../ » changeait d'adresse."""
    demandes = []
    monkeypatch.setattr(_prices, "_QUOTE_CACHE", {})
    monkeypatch.setattr(_prices, "_yf_fast_info", lambda syms: demandes.extend(syms) or {})
    for faux in ("../../v7/finance/quote", "AAPL?x=1", "AAPL#", "<b>", "..", "a b"):
        assert client.get("/api/market/prices", params={"symbols": faux}, headers=_ip()).json() == {"prices": {}}
        assert lire(compte, faux)["manquants"] == [faux.upper()]
    assert demandes == [] and source.appels == []
    client.get("/api/market/prices", params={"symbols": "aapl,^FCHI,BRK-B,GC=F"}, headers=_ip())
    assert sorted(demandes) == ["BRK-B", "GC=F", "^FCHI", "aapl"]
    assert client.get("/api/market/chart/AAPL%0A", headers=_ip()).status_code == 400
    assert client.get("/api/market/quote/AAPL%0A", headers=_ip()).status_code == 400


# ── Les devises ──────────────────────────────────────────────────────────────


def test_la_cloture_d_une_devise_n_est_pas_celle_de_la_veille(source, compte):
    """La source donne pour clôture le prix de minuit au début du jour. La vraie
    est l'ouverture du lendemain ; avant un week-end, sans sortir du haut et du bas."""
    lignes = [(1.08903, 1.08905, 1.07818, 1.08921), (1.07673, 1.08483, 1.07648, 1.07619),
              (1.0786, 1.07921, 1.07399, 1.07849), (1.09, 1.092, 1.074, 1.09), (1.0743, 1.0764, 1.0723, 1.0755)]
    mercredi = pd.DatetimeIndex(["2026-12-09", "2026-12-10", "2026-12-11", "2026-12-14", "2026-12-15"])
    brut = cours(mercredi, lignes, volume=0.0)
    source.donnees = {"EURUSD=X": brut, "AI.PA": brut}
    r = lire(compte, "EURUSD=X,AI.PA")["series"]
    # le vendredi 11, l'ouverture de lundi (1,09) dépasse son plus haut : on s'y arrête
    assert r["EURUSD=X"]["c"] == [1.07673, 1.0786, 1.07921, 1.0743, 1.0755]
    assert r["EURUSD=X"]["l"][0] == 1.07673 and r["EURUSD=X"]["h"][2] == 1.07921
    assert r["EURUSD=X"]["o"] == [x[0] for x in lignes]
    assert r["AI.PA"]["c"] == [x[3] for x in lignes]          # rien d'autre ne change
    # le même prix par l'autre chemin, et pour les bougies d'une semaine rien ne bouge
    _prices._OHLCV_CACHE.clear()
    assert asyncio.run(_prices.fetch_ohlcv("EURUSD=X", "1y", "1d"))["Close"].tolist() == r["EURUSD=X"]["c"]
    assert lire(compte, "EURUSD=X", interval="1wk")["series"]["EURUSD=X"]["c"] == [x[3] for x in lignes]


def test_les_devises_d_avant_2010_gardent_leur_cloture():
    df = cours(jours(3, "2009-03-02"), [(1.26, 1.27, 1.25, 1.255), (1.258, 1.27, 1.25, 1.26), (1.261, 1.27, 1.25, 1.265)])
    assert _prices._cloture_des_devises(df, "EURUSD=X", "1d")["Close"].tolist() == [1.255, 1.26, 1.265]
    # un jour sans prix ne sert pas de lendemain, et reste un trou
    df = cours(jours(3), [(1.26, 1.27, 1.25, 1.26), (NAN, NAN, NAN, NAN), (1.265, 1.27, 1.25, 1.268)])
    c = _prices._cloture_des_devises(df, "EURUSD=X", "1d")["Close"].tolist()
    assert c[0] == 1.265 and math.isnan(c[1]) and c[2] == 1.268


# ── /taux ────────────────────────────────────────────────────────────────────


@pytest.fixture
def taux(monkeypatch):
    monkeypatch.setattr(market, "_TAUX", {"taux": {}, "source": None, "maj": None, "lu": None})
    etat = {"cours": {}, "bce": None, "appels": 0}

    async def cours_du_moment(symbols):
        etat["appels"] += 1
        return {s: {"price": p} for s, p in etat["cours"].items() if s in symbols}

    async def bce():
        return etat["bce"]
    monkeypatch.setattr(_prices, "fetch_prices", cours_du_moment)
    monkeypatch.setattr(_prices, "taux_bce", bce)
    return etat


def _taux():
    r = client.get("/api/market/taux", headers=_ip())
    assert r.status_code == 200, r.text
    return r.json()


def test_les_taux_du_moment_puis_le_cache(taux):
    taux["cours"] = {f"EUR{d}=X": 2.0 for d in market.devises_du_catalogue()} | {"EURUSD=X": 1.07}
    r = _taux()
    assert r["base"] == "EUR" and r["source"] == "live" and r["taux"]["USD"] == 1.07
    assert {"USD", "GBP", "CHF", "JPY", "SEK", "DKK", "NOK", "HKD", "INR", "KRW", "CNY"} <= set(r["taux"])
    assert "EUR" not in r["taux"]
    assert _taux() == {**r, "source": "cache"} and taux["appels"] == 1


def test_une_paire_absente_reste_absente(taux):
    taux["cours"] = {"EURUSD=X": 1.07, "EURGBP=X": 0.0, "EURCHF=X": NAN}
    assert _taux()["taux"] == {"USD": 1.07}


def test_la_source_se_tait(taux):
    assert _taux() == {"base": "EUR", "taux": {}, "source": "secours", "maj": None}
    market._TAUX["lu"] = None
    taux["bce"] = ("2026-12-24", {"USD": 1.0695, "GBP": 0.83718, "THB": 36.2})
    r = _taux()
    assert r["taux"] == {"USD": 1.0695, "GBP": 0.83718} and r["source"] == "secours"
    assert r["maj"].startswith("2026-12-24T14:15:00")
    assert _taux()["source"] == "secours"     # même relu en mémoire


def test_une_lecture_plus_recente_que_la_banque_centrale_est_gardee(taux):
    market._TAUX.update(taux={"USD": 1.08}, source="live", maj="2026-12-24T18:00:00+00:00", lu=None)
    taux["bce"] = ("2026-12-24", {"USD": 1.0695})
    assert _taux() == {"base": "EUR", "taux": {"USD": 1.08}, "source": "secours", "maj": "2026-12-24T18:00:00+00:00"}


def test_un_taux_absurde_est_refuse(taux):
    taux["cours"] = {"EURUSD=X": 107.0, "EURGBP=X": 0.84}
    assert _taux()["taux"] == {"GBP": 0.84}


def test_la_page_de_la_banque_centrale_se_lit(monkeypatch):
    class Reponse:
        status_code = 200
        text = "<Cube time='2026-12-24'><Cube currency='USD' rate='1.0695'/><Cube currency='JPY' rate='173.21'/></Cube>"

    async def get(self, url, **k):
        return Reponse()
    monkeypatch.setattr(_prices.httpx.AsyncClient, "get", get)
    assert asyncio.run(_prices.taux_bce()) == ("2026-12-24", {"USD": 1.0695, "JPY": 173.21})


# ── Les petites courbes ──────────────────────────────────────────────────────

def quarts(jour, n, tz="Europe/Paris"):
    return pd.date_range(f"{jour} 09:00", periods=n, freq="15min", tz=tz)


def test_un_trait_tient_en_quelques_points_et_finit_sur_le_dernier_prix(source, compte):
    index = quarts("2026-12-17", 34).append(quarts("2026-12-18", 34))
    source.donnees = {"AI.PA": cours(index)}
    r = client.get("/api/market/traits?symbols=AI.PA,ZZZ9", headers={**compte, **_ip()})
    assert r.status_code == 200, r.text
    traits = r.json()["traits"]
    assert set(traits) == {"AI.PA"}, "un actif sans données n'a pas de courbe"
    # La seconde séance seulement : ses clôtures vont de 45 à 78.
    assert len(traits["AI.PA"]) == 28 and traits["AI.PA"][0] == 45.0 and traits["AI.PA"][-1] == 78.0


def test_une_seance_a_peine_ouverte_garde_la_fin_de_la_precedente(source, compte):
    index = quarts("2026-12-17", 34).append(quarts("2026-12-18", 2))
    source.donnees = {"AI.PA": cours(index)}
    r = client.get("/api/market/traits?symbols=AI.PA", headers={**compte, **_ip()})
    assert r.json()["traits"]["AI.PA"] == [39.0 + i for i in range(8)]


def test_les_traits_et_les_bougies_ne_se_melangent_pas(source, compte):
    source.donnees = {"AI.PA": cours(quarts("2026-12-18", 34))}
    entete = {**compte, **_ip()}
    client.get("/api/market/traits?symbols=AI.PA", headers=entete)
    b = client.get("/api/market/series?symbols=AI.PA&period=5d&interval=15m", headers=entete).json()
    assert len(b["series"]["AI.PA"]["t"]) == 34
    encore = client.get("/api/market/traits?symbols=AI.PA", headers=entete).json()
    assert len(encore["traits"]["AI.PA"]) == 28
    assert len(source.appels) == 1, "les deux lectures partagent le même téléchargement"


def test_les_traits_demandent_un_compte_et_soixante_actifs_au_plus(compte):
    assert client.get("/api/market/traits?symbols=AI.PA", headers=_ip()).status_code == 401
    trop = ",".join(f"A{i}" for i in range(61))
    assert client.get(f"/api/market/traits?symbols={trop}", headers={**compte, **_ip()}).status_code == 400


def test_l_ecriture_est_du_vrai_json():
    """Un NaN s'écrirait « NaN », et le navigateur ne saurait pas lire la page."""
    b = market.bougies(cours(jours(3), [(1, 2, 1, 2), (NAN, 2, 1, 2), (1, math.inf, 1, 2)]), "AI.PA", "1d")
    assert len(b["t"]) == 1 and json.loads(json.dumps(b, allow_nan=False)) == b


@pytest.mark.parametrize("symbole, quand, attendu", [
    ("AI.PA", "2026-12-24T07:00", 23),      # avant l'ouverture : la séance d'hier
    ("AI.PA", "2026-12-24T08:00", 24),      # neuf heures à Paris
    ("AAPL", "2026-12-24T14:29", 23), ("AAPL", "2026-12-24T14:30", 24),
    ("AI.PA", "2026-12-26T12:00", 24),      # samedi : jeudi, le vendredi était Noël
    ("GC=F", "2026-12-20T22:59", 18),       # dimanche, une minute avant l'or
    ("GC=F", "2026-12-20T23:00", 21),       # dimanche, 18 h à New York : la séance de lundi
    ("GC=F", "2026-12-21T22:30", 21), ("GC=F", "2026-12-21T23:00", 22),
    ("ZW=F", "2026-12-22T00:59", 21), ("ZW=F", "2026-12-22T01:00", 22),
    ("EURUSD=X", "2026-12-20T22:30", 18), ("EURUSD=X", "2026-12-21T00:00", 21),
    ("BTC-USD", "2026-12-26T00:00", 26), ("BTC-USD", "2026-12-25T23:59", 25),
    ("7203.T", "2026-12-23T23:59", 23), ("7203.T", "2026-12-24T00:00", 24),
])
def test_la_date_de_la_derniere_seance(symbole, quand, attendu):
    from api.routes._seances import jour_de_seance
    assert jour_de_seance(symbole, datetime.fromisoformat(quand).replace(tzinfo=timezone.utc)).day == attendu


@pytest.mark.parametrize("symbole, fuseau, fin, ici, attendu", [
    ("AAPL", "America/New_York", "2026-12-28", "2026-12-29T14:20", False),   # New York n'a pas encore ouvert
    ("AAPL", "America/New_York", "2026-12-28", "2026-12-29T14:31", True),    # elle est ouverte, et la série s'arrête à la veille
    ("AAPL", "America/New_York", "2026-12-29", "2026-12-29T14:31", False),   # la bougie du jour y est
    ("AAPL", "America/New_York", "2026-12-28", "2026-12-29T16:10", False),   # une heure et demie plus tard : le rythme ordinaire
    ("AI.PA", "Europe/Paris", "2026-12-28", "2026-12-29T08:10", False),      # ouverte, mais ses cours ont un quart d'heure de retard
    ("AI.PA", "Europe/Paris", "2026-12-28", "2026-12-29T08:16", True),
    ("AI.PA", "Europe/Paris", "2026-12-24", "2026-12-25T08:30", False),      # Noël : pas de séance à attendre
    ("BTC-USD", "UTC", "2026-12-28", "2026-12-29T00:05", True),
    ("BTC-USD", "UTC", "2026-12-29", "2026-12-29T00:05", False),
])
def test_une_seance_qui_vient_d_ouvrir_attend_sa_bougie(symbole, fuseau, fin, ici, attendu):
    debut = (datetime.fromisoformat(fin) - timedelta(days=2)).date().isoformat()
    df = cours(jours(3, debut, tz=fuseau))
    assert _prices._attend_sa_seance(symbole, df, datetime.fromisoformat(ici).replace(tzinfo=timezone.utc)) is attendu


def test_les_bougies_d_un_jour_se_relisent_vite_apres_une_ouverture(monkeypatch):
    """Une demi-heure en mémoire d'ordinaire, deux minutes tant que la bougie du jour manque."""
    cle = ("AI.PA", "1y", "1d")
    _prices._cache_put(*cle, cours(jours()))
    for attend, age, garde in ((False, 1000, True), (True, 100, True), (True, 150, False), (False, 1900, False)):
        _prices._OHLCV_CACHE[cle] = (time.monotonic() - age, _prices._OHLCV_CACHE[cle][1])
        monkeypatch.setattr(_prices, "_attend_sa_seance", lambda *_: attend)
        assert (_prices._en_cache(*cle) is not None) is garde
        assert _prices._en_cache(*cle, meme_expiree=True) is not None
