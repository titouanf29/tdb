"""Le site suit un seul contrat à terme à la fois : lequel, ses bougies, et l'argent fictif quand il change.

Sans réseau. Les cotes sont celles que la source donnait le 25 décembre 2026 (contrats_25_decembre.json) ;
les séances où l'on change de contrat sont fabriquées, dans ces essais seulement."""
import asyncio
import json
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.database import execute_query, execute_write
from api.routes import _contrats as K
from api.routes import _prices, _scoring, market, nimbo_suivi, price_alerts
from api.routes import espace as E
from api.routes import wallet as W
from api.services import suivi_contrats as SC
from api.services import tableau as T
from api.services import veille_notifs
from main import app

client = TestClient(app)
_numero = iter(range(10_000))
COTES = {k: {"fulldayPrice": p, "fulldayChangePercent": v, "close": [p, p]}
         for k, (p, v) in json.loads((Path(__file__).parent / "contrats_25_decembre.json").read_text()).items()}
NOEL = datetime(2026, 12, 24, 17, 0, tzinfo=timezone.utc)
SUIVIS = {"GC=F": "GCG27.CMX", "SI=F": "SIH27.CMX", "HG=F": "HGH27.CMX", "PL=F": "PLF27.NYM", "PA=F": "PAH27.NYM", "ALI=F": "ALIH27.CMX",
          "CL=F": "CLG27.NYM", "BZ=F": "BZH27.NYM", "NG=F": "NGG27.NYM", "RB=F": "RBG27.NYM", "HO=F": "HOG27.NYM", "ZC=F": "ZCH27.CBT",
          "ZW=F": "ZWH27.CBT", "ZS=F": "ZSH27.CBT", "LBR=F": "LBRH27.CME", "LE=F": "LEG27.CME", "HE=F": "HEG27.CME", "GF=F": "GFH27.CME",
          "KC=F": "KCH27.NYB", "CC=F": "CCH27.NYB", "SB=F": "SBH27.NYB", "CT=F": "CTH27.NYB", "OJ=F": "OJH27.NYB"}
JAN, FEV, MARS = "NGF27.NYM", "NGG27.NYM", "NGH27.NYM"


@contextmanager
def le(t):
    """L'heure qu'il est pour les bougies."""
    class Fige(datetime):
        @classmethod
        def now(cls, tz=None):
            return t
    with pytest.MonkeyPatch.context() as m:
        m.setattr(K, "datetime", Fige)
        yield


async def _vider():
    await SC.init()
    for t in ("contrats_suivis", "contrats_passages"):
        await execute_write(f"DELETE FROM {t}", ())
    await execute_write("UPDATE positions SET status = 'closed' WHERE symbol LIKE '%=F' AND status = 'open'", ())


@pytest.fixture(autouse=True)
def neuf(monkeypatch):
    for ou, quoi in ((K, "_COTES"), (K, "_SUIVIS"), (K, "_PASSAGES"), (K, "_DEPUIS"), (SC, "_VU"), (_prices, "_OHLCV_CACHE"), (_prices, "_QUOTE_CACHE"), (_prices, "_MUETS")):
        monkeypatch.setattr(ou, quoi, {})
    asyncio.run(_vider())
    yield
    asyncio.run(_vider())  # la base sert aux autres essais


# ── Lequel ───────────────────────────────────────────────────────────────────

def test_les_noms_disent_la_livraison_et_le_brent_a_un_mois_de_plus():
    assert K.nom_date("NG=F", 2027, 2) == FEV and K.mois_de(FEV) == "2027-02"
    assert K.nom_date("BZ=F", 2027, 1) == "BZG27.NYM" and K.fin_de("BZ=F", "BZG27.NYM") == date(2026, 12, 31)
    assert K.nom_date("BZ=F", 2026, 12) == "BZF27.NYM"
    for s in K._REGLES:
        l = K.candidats(s, date(2026, 12, 24))
        fins = [K.fin_de(s, c) for c in l]
        assert len(l) == 4 and fins == sorted(fins) and fins[0] >= date(2026, 12, 24)


def test_le_contrat_cote_des_vingt_trois_matieres():
    trouves = {s: K.reconnaitre(s, COTES, None, date(2026, 12, 24)) for s in K._REGLES}
    assert trouves == SUIVIS
    # Et le même quand on le suivait déjà.
    assert {s: K.reconnaitre(s, COTES, c, date(2026, 12, 24)) for s, c in SUIVIS.items()} == SUIVIS


def q(p, v):
    return {"fulldayPrice": p, "fulldayChangePercent": v}


def test_deux_contrats_presque_au_meme_prix():
    jour = date(2026, 12, 24)
    # Le platine : 1 378,9 et 1 378,4, un millième de point d'écart sur la variation. L'égalité tranche.
    assert K.reconnaitre("PL=F", COTES, "PLZ26.NYM", jour) == "PLF27.NYM"
    # Lus à une seconde d'écart, rien n'est plus égal : on garde celui que l'on suit, et sans lui on ne dit rien.
    flou = {**COTES, "PL=F": q(1378.6, 2.61)}
    assert K.reconnaitre("PL=F", flou, "PLZ26.NYM", jour) == "PLZ26.NYM"
    assert K.reconnaitre("PL=F", flou, None, jour) is None
    # Le même prix, mais pas la même variation : ce n'est pas lui.
    assert K.reconnaitre("NG=F", {"NG=F": q(3.0, -1.0), JAN: q(3.0, -2.8), FEV: q(3.0, -1.0)}, JAN, jour) == FEV


def test_rien_ne_correspond_et_jamais_en_arriere():
    jour = date(2026, 12, 24)
    assert K.reconnaitre("NG=F", {**COTES, "NG=F": q(9.0, 1.0)}, FEV, jour) is None
    assert K.reconnaitre("NG=F", {}, FEV, jour) is None and K.reconnaitre("NG=F", {"NG=F": None}, None, jour) is None
    # La nuit, la source remontre janvier : on suit déjà février.
    assert K.reconnaitre("NG=F", {**COTES, "NG=F": COTES[JAN]}, FEV, jour) is None


@pytest.fixture
def source(monkeypatch):
    """La source des cotes. `source.lus` : ce qu'elle répond."""
    class S:
        lus, appels = dict(COTES), 0
    s = S()

    async def lire(symbols):
        s.appels += 1
        return {x: s.lus[x] for x in symbols if x in s.lus}
    monkeypatch.setattr(K, "_telecharger", lire)
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda *a: pd.DataFrame())
    return s


def base(sql, p=()):
    return asyncio.run(execute_query(sql, p)) or []


def test_la_tache_de_fond_decouvre_garde_et_confirme(source):
    assert asyncio.run(SC.tour(NOEL)) == 23 and K._SUIVIS == SUIVIS
    assert K.cotes()["NG=F"] == (date(2026, 12, 24), False, -1.76)
    # Un redémarrage : relu en base, sans la source.
    K._SUIVIS.clear()
    assert asyncio.run(SC.charger()) == 23 and K.suivi("ng=f") == FEV
    # Mars passe en tête : une fois ne suffit pas, deux fois oui.
    source.lus["NG=F"] = COTES[MARS]
    assert asyncio.run(SC.tour(NOEL + timedelta(minutes=10))) == 0 and K.suivi("NG=F") == FEV
    source.lus["NG=F"] = COTES[FEV]
    assert asyncio.run(SC.tour(NOEL + timedelta(minutes=20))) == 0
    source.lus["NG=F"] = COTES[MARS]
    assert asyncio.run(SC.tour(NOEL + timedelta(minutes=30))) == 0
    assert asyncio.run(SC.tour(NOEL + timedelta(minutes=40))) == 1 and K.suivi("NG=F") == MARS
    # Et la source qui revient à février ne nous y ramène pas.
    source.lus["NG=F"] = COTES[FEV]
    for m in (50, 60):
        assert asyncio.run(SC.tour(NOEL + timedelta(minutes=m))) == 0
    assert K.suivi("NG=F") == MARS and len(base("SELECT * FROM contrats_passages")) == 1


def test_source_en_panne_base_vide_tout_marche_comme_avant(source, monkeypatch):
    source.lus = {}
    assert asyncio.run(SC.tour(NOEL)) == 0 and K._SUIVIS == {} and K.cotes() == {}

    async def panne(_s):
        raise OSError
    monkeypatch.setattr(K, "_telecharger", panne)
    assert asyncio.run(SC.tour(NOEL)) == 0
    assert K.suivi("NG=F") is None and K.suivi("AAPL") is None
    assert K.prix_pour({"symbol": "NG=F"}, {"price": 3.0}) == 3.0 and K.prix_pour({"symbol": "AAPL", "contrat": None}, None) is None


def test_marche_ferme_on_ne_redemande_rien(source):
    asyncio.run(SC.tour(NOEL))
    n = source.appels
    asyncio.run(SC.tour(datetime(2026, 12, 27, 12, 0, tzinfo=timezone.utc)))
    assert source.appels == n


# ── Les bougies ──────────────────────────────────────────────────────────────

def bougies(jours, prix, tz="America/New_York"):
    i = pd.DatetimeIndex(jours)
    i = i.tz_localize(tz) if tz and i.tz is None else i
    p = np.full(len(i), float(prix)) if np.isscalar(prix) else np.asarray(prix, float)
    return pd.DataFrame({"Open": p, "High": p + .01, "Low": p - .01, "Close": p, "Volume": 10}, index=i)


def ouvres(de, a):
    return [d for k in range((a - de).days + 1) if K._ouvre(d := de + timedelta(days=k))]


@pytest.fixture
def yahoo(monkeypatch):
    class Y:
        donnees, appels = {}, []
    y = Y()
    y.donnees, y.appels = {}, []

    def groupe(symbols, period, interval):
        y.appels.append((tuple(symbols), period, interval))
        return {s: y.donnees[(s, interval)].copy() for s in symbols if (s, interval) in y.donnees}
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", groupe)
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda s, p, i: groupe([s], p, i).get(s, pd.DataFrame()))
    with le(NOEL):
        yield y


def lire(symbole, periode, pas):
    return asyncio.run(_prices.series_ohlcv([symbole], periode, pas)).get(symbole)


def test_les_bougies_du_jour_finissent_au_prix_affiche(yahoo, monkeypatch):
    K._SUIVIS["NG=F"] = FEV
    j = ouvres(date(2026, 10, 1), date(2026, 12, 24))
    yahoo.donnees = {("NG=F", "1d"): bougies(j, 3.44), (FEV, "1d"): bougies(j, 3.12)}
    df = lire("NG=F", "3mo", "1d")
    assert list(df.index.date) == j and df["Close"].iloc[-1] == 3.12
    assert [c for d, c in zip(j, df["Close"]) if d <= date(2026, 11, 25)] == [3.44] * len([d for d in j if d <= date(2026, 11, 25)])
    assert set(c for d, c in zip(j, df["Close"]) if d > date(2026, 11, 25)) == {3.12}
    x = json.loads(market._ecrire_series({"NG=F": df}, "3mo", "1d")["NG=F"])
    assert [j[i] for i in x["contrats"]] == [date(2026, 10, 29), date(2026, 11, 27)]
    # Le contrat daté ne répond pas : pas de série, plutôt qu'une série qui finit sur un autre prix.
    monkeypatch.setattr(_prices, "_OHLCV_CACHE", {})
    monkeypatch.setattr(_prices, "_MUETS", {})
    del yahoo.donnees[(FEV, "1d")]
    assert lire("NG=F", "3mo", "1d") is None


def test_le_volume_est_celui_du_contrat_le_plus_echange(yahoo):
    """Le lendemain d'une échéance de l'argent : la série de la source finit sur un mois presque mort, et le premier
    jour du contrat suivi avait l'air d'un volume 750 fois supérieur à l'ordinaire."""
    K._SUIVIS["SI=F"] = "SIH27.CMX"
    j = ouvres(date(2026, 10, 1), date(2026, 12, 30))
    source, suivi = bougies(j, 41.5), bougies(j, 41.9)
    source["Volume"], suivi["Volume"] = 40, 30_000
    source.loc[source.index[5], "Volume"] = 50_000  # ce jour-là, le plus échangé, c'était lui
    yahoo.donnees = {("SI=F", "1d"): source, ("SIH27.CMX", "1d"): suivi}
    with le(datetime(2026, 12, 30, 17, 0, tzinfo=timezone.utc)):
        df = lire("SI=F", "3mo", "1d")
    assert df["Volume"].iloc[5] == 50_000 and set(df["Volume"].drop(df.index[5])) == {30_000}
    # Les prix, eux, restent ceux de chaque contrat, et l'échéance ne bouge pas.
    assert list(df["Close"].iloc[-2:]) == [41.5, 41.9] and set(df["Close"].iloc[:-1]) == {41.5}
    S = _scoring.compute_score(df["High"], df["Low"], df["Close"], df["Volume"])
    assert S["has_volume"] and S["volume_ratio"] == 1
    # Les bougies de ces jours-là sont plates : les classements et la recherche d'occasions le laissent encore de côté.
    x = T._calculer({"SI=F": df}, datetime(2026, 12, 30, 23, 0, tzinfo=timezone.utc), {}, {})["SI=F"]
    assert x["echange"] == 40 and x["vol"] == 1 and T._publier(market.fiche_catalogue("SI=F"), x)["mince"]


def test_un_contrat_qui_n_a_que_sa_derniere_bougie(yahoo):
    """Le bois : la source ne garde du contrat daté que le jour même."""
    K._SUIVIS["LBR=F"] = "LBRH27.CME"
    j = ouvres(date(2026, 11, 2), date(2026, 12, 24))
    yahoo.donnees = {("LBR=F", "1d"): bougies(j, 521.5), ("LBRH27.CME", "1d"): bougies(j[-1:], 526.0)}
    df = lire("LBR=F", "3mo", "1d")
    assert len(df) == len(j) and list(df["Close"].iloc[-2:]) == [521.5, 526.0]
    assert K.rangs("LBR=F", j, {}, df.attrs["raccord"])[-1] == len(j) - 1
    # Le tableau tait le saut, et dit la variation du contrat.
    lues = {"LBR=F": (j[-1], False, -1.31)}
    assert K.du_jour("LBR=F", j[-1], lues, df.attrs["raccord"]) == (True, -1.31)
    assert K.du_jour("LBR=F", j[-1], lues, None) == (False, None)


def heures(de, a, par_jour):
    return [datetime(d.year, d.month, d.day, 9, 0) + timedelta(minutes=5 * k) for d in ouvres(de, a) for k in range(par_jour)]


def test_les_petites_bougies_seules_ou_raccordees(yahoo):
    K._SUIVIS["NG=F"] = FEV
    de, a = date(2026, 10, 15), date(2026, 12, 24)
    yahoo.donnees = {("NG=F", "5m"): bougies(heures(de, a, 60), 3.44), (FEV, "5m"): bougies(heures(de, a, 60), 3.12)}
    df = lire("NG=F", "60d", "5m")
    assert set(df["Close"]) == {3.12} and "raccord" not in df.attrs and [x[0] for x in yahoo.appels] == [(FEV,)]
    # Presque pas échangé avant d'être en tête : l'autre contrat d'abord, et le rang du raccord.
    rare = heures(de, date(2026, 11, 25), 5) + heures(date(2026, 11, 27), a, 60)
    _prices._OHLCV_CACHE.clear()
    yahoo.donnees[(FEV, "5m")] = bougies(rare, 3.12)
    df = lire("NG=F", "60d", "5m")
    x = json.loads(market._ecrire_series({"NG=F": df}, "60d", "5m")["NG=F"])
    r, = x["contrats"]
    assert x["c"][r - 1:r + 1] == [3.44, 3.12] and x["c"][-1] == 3.12 and len(df) == len(yahoo.donnees[("NG=F", "5m")])
    # Sur un mois, la période commence après l'échéance : une seule demande.
    yahoo.appels.clear()
    K._SUIVIS["LE=F"] = "LEG27.CME"
    yahoo.donnees[("LEG27.CME", "5m")] = bougies(heures(date(2026, 11, 25), a, 40), 226.7)
    assert lire("LE=F", "1mo", "5m")["Close"].iloc[-1] == 226.7 and [x[0] for x in yahoo.appels] == [("LEG27.CME",)]


def test_la_semaine_ne_melange_pas_deux_contrats(yahoo):
    K._SUIVIS["NG=F"] = FEV
    j = ouvres(date(2026, 10, 1), date(2026, 12, 24))
    yahoo.donnees = {("NG=F", "1d"): bougies(j, 3.44), (FEV, "1d"): bougies(j, 3.12)}
    df = lire("NG=F", "2y", "1wk")
    assert ((df["High"] - df["Low"]) < .03).all() and df["Close"].iloc[-1] == 3.12
    lundi = pd.Timestamp("2026-11-23")  # l'échéance tombe le mercredi : la semaine ne garde que le vendredi
    assert df.loc[lundi, "Close"] == 3.12 and df.loc[lundi, "Volume"] == 10 and df.index[-1] == pd.Timestamp("2026-12-21")
    assert df.attrs["raccord"] == int(lundi.timestamp() * 1000) and df.attrs["suivi"] == FEV
    mois = lire("NG=F", "max", "1mo")
    assert mois.index[-1] == pd.Timestamp("2026-12-01") and mois["Close"].iloc[-1] == 3.12


def test_changer_de_contrat_perime_les_bougies_et_les_prix(yahoo):
    K._SUIVIS["NG=F"] = JAN
    j = ouvres(date(2026, 10, 1), date(2026, 12, 24))
    yahoo.donnees = {("NG=F", "1d"): bougies(j, 3.44), (JAN, "1d"): bougies(j, 3.444), (FEV, "1d"): bougies(j, 3.12)}
    assert lire("NG=F", "3mo", "1d")["Close"].iloc[-1] == 3.444
    _prices._quote_cache_put({"NG=F": {"price": 3.444, "echeance": "2027-01"}, "AAPL": {"price": 1.0}})
    assert _prices._quote_cache_get(["NG=F", "AAPL"])[1] == []
    K._SUIVIS["NG=F"] = FEV
    assert _prices._quote_cache_get(["NG=F", "AAPL"])[1] == ["NG=F"]
    assert lire("NG=F", "3mo", "1d")["Close"].iloc[-1] == 3.12


def test_les_autres_actifs_ne_voient_rien(yahoo):
    """Mêmes demandes, mêmes bougies, avec ou sans contrats suivis."""
    j = ouvres(date(2026, 10, 1), date(2026, 12, 24))
    l = ["AAPL", "BTC-USD", "^FCHI"]
    yahoo.donnees = {(s, i): bougies(j, 10 + k) for k, s in enumerate(l) for i in ("1d", "1wk")}
    for pas in ("1d", "1wk"):
        sans = asyncio.run(_prices._download_ohlcv_batch(l, "3mo", pas))
        n = len(yahoo.appels)
        K._SUIVIS.update(SUIVIS)
        avec = asyncio.run(_prices._download_ohlcv_batch(l, "3mo", pas))
        assert yahoo.appels[n - 1] == yahoo.appels[n] and len(yahoo.appels) == n + 1
        assert all(avec[s].equals(sans[s]) and avec[s].attrs == sans[s].attrs for s in l)
        # À côté d'une matière première, leur paquet reste le leur.
        asyncio.run(_prices._download_ohlcv_batch([*l, "NG=F"], "3mo", pas))
        assert (tuple(l), "3mo", pas) in yahoo.appels[n + 1:]
        K._SUIVIS.clear()
    K._SUIVIS.update(SUIVIS)
    assert all(K.suivi(a["symbol"]) is None for a in market.catalogue_actifs() if not a["symbol"].endswith("=F"))


def test_le_prix_est_celui_du_contrat_suivi(monkeypatch):
    import yfinance
    demandes = []

    class Faux:
        last_price, previous_close, regular_market_previous_close, three_month_average_volume = 3.125, 3.154, 3.181, 5
        history_metadata = {"regularMarketPrice": 3.125, "regularMarketChangePercent": -1.76}

        def __init__(self, s):
            demandes.append(s)
            self.fast_info = self
    monkeypatch.setattr(yfinance, "Ticker", Faux)
    K._SUIVIS["NG=F"] = FEV
    assert _prices._yf_one("NG=F") == ("NG=F", {"price": 3.125, "change": -1.76, "volume": 5, "echeance": "2027-02"})
    assert "echeance" not in _prices._yf_one("AAPL")[1] and demandes == [FEV, "AAPL"]


def test_le_tableau_relit_un_actif_qui_a_change_de_contrat(monkeypatch):
    t = NOEL
    monkeypatch.setattr(T, "_ECHECS", {})
    monkeypatch.setattr(T, "_LIGNES", {"NG=F": {"lu": t.timestamp(), "vif": True}, "AAPL": {"lu": t.timestamp(), "vif": True}})
    assert not T.a_relire("NG=F", "or", t)
    K._SUIVIS["NG=F"] = FEV
    assert T.a_relire("NG=F", "or", t) and not T.a_relire("AAPL", "usa", t)


# ── L'argent fictif ──────────────────────────────────────────────────────────

@pytest.fixture
def marche(monkeypatch, source):
    """Les prix de chaque contrat ; `m.sert` force le contrat servi (un cours lu juste avant le changement)."""
    class M:
        prix = {JAN: 3.444, FEV: 3.125, MARS: 2.336}
        sert = None

    m = M()
    m.prix = dict(M.prix)

    def un(s):
        c = m.sert or K.suivi(s)
        return {"price": m.prix[c], "change": 0.0, "volume": 1, "echeance": K.mois_de(c)} if s == "NG=F" and c else None

    async def prix(symbols, *a, **k):
        return {s: x for s in symbols if (x := un(s))}

    async def devis(s, *a, **k):
        return un(s)
    for ou in (_prices, price_alerts):
        monkeypatch.setattr(ou, "fetch_prices", prix)
    monkeypatch.setattr(market, "_fetch_quote_data", devis)
    source.lus = {c: q(p, 0.0) for c, p in m.prix.items()}
    m.source = source
    asyncio.run(SC.changer("NG=F", None, JAN, {}, NOEL - timedelta(days=20)))
    return m


def compte():
    n = int(time.time() * 1000) + next(_numero)
    ip = {"X-Forwarded-For": f"10.93.{n % 250}.{(n // 250) % 250}"}
    r = client.post("/api/auth/register", headers=ip, json={
        "email": f"contrat.{n}@example.com", "password": "Bonjour2026", "username": f"contrat{n % 10**7}"})
    assert r.status_code == 201, r.text
    h = {"Authorization": f"Bearer {r.json()['access_token']}", **ip}
    return h, client.get("/api/auth/me", headers=h).json()["id"]


def acheter(h, **k):
    r = client.post("/api/espace/acheter", headers=h, json={"symbol": "NG=F", "montant": 1000, "cle": f"contrat-{time.time_ns()}-{next(_numero)}", **k})
    assert r.status_code == 200, r.text
    return r.json()


def positions(h):
    r = client.get("/api/wallet/positions", headers=h).json()
    assert r["triggered"] == []
    return {p["id"]: p for p in r["positions"]}


def ouvrir(h, **k):
    r = client.post("/api/wallet/positions/open", headers=h, json={"symbol": "NG=F", "amount": 1000, **k})
    assert r.status_code == 200, r.text


def cloche(uid):
    return base("SELECT title, message FROM user_notifications WHERE user_id = ? AND type = 'contrat'", (uid,))


def basculer(m, t=NOEL, vers=FEV):
    return asyncio.run(SC.changer("NG=F", K.suivi("NG=F"), vers, m.source.lus, t))


SENS = [{"direction": "LONG", "stop_loss": 3.2, "take_profit": 3.9}, {"direction": "SHORT", "stop_loss": 3.8, "take_profit": 3.0},
        {"direction": "LONG", "leverage": 5}, {"direction": "SHORT", "leverage": 10, "stop_loss": 3.6},
        {"direction": "LONG", "instrument": "turbo", "leverage": 5}, {"direction": "SHORT", "instrument": "turbo", "leverage": 4, "stop_loss": 3.6}]


def test_ni_gain_ni_perte_quand_le_contrat_change(marche, monkeypatch):
    async def large(_u):
        return {"max_positions": 50}
    monkeypatch.setattr(W, "get_user_limits", large)
    h, uid = compte()
    for x in SENS:
        ouvrir(h, **x)
    marche.prix[JAN] = 3.5  # chacune a déjà un gain ou une perte
    marche.source.lus[JAN] = q(3.5, 0)
    avant = positions(h)
    assert len(avant) == len(SENS) and {p["contrat"] for p in avant.values()} == {JAN}
    assert basculer(marche)
    apres, f = positions(h), 3.125 / 3.5
    assert apres.keys() == avant.keys() and marche.prix[K.suivi("NG=F")] == 3.125
    for i, a in avant.items():
        b = apres[i]
        for k in ("amount", "unrealized_pnl", "current_value", "pnl_percent"):
            assert b[k] == pytest.approx(a[k], abs=.005), k
        assert b["contrat"] == FEV and b["current_price"] == 3.125
        for k in ("entry_price", "stop_loss", "take_profit", "barriere"):
            assert (b[k] is None and a[k] is None) or b[k] == pytest.approx(a[k] * f), k
        assert W.niveau_de_sortie_forcee(b) == pytest.approx(W.niveau_de_sortie_forcee(a) * f) if W.niveau_de_sortie_forcee(a) else True
    # Le marché bouge ensuite : le gain est celui de l'ancien contrat s'il avait bougé d'autant.
    marche.prix[FEV] *= 1.02
    marche.prix[JAN], marche.sert = 3.5 * 1.02, None
    for i, b in positions(h).items():
        assert b["unrealized_pnl"] == pytest.approx(W.resultat_brut(avant[i], 3.57) - avant[i]["frais_payes"], abs=.01)
    l = cloche(uid)
    assert [x["title"] for x in l] == ["Gaz naturel : votre position suit maintenant le contrat de février"]
    assert "votre gain non : prix d’entrée, stop et objectif ont été recalculés" in l[0]["message"] and "celui de janvier" in l[0]["message"]


def test_aucun_stop_ne_part_a_cause_du_changement(marche):
    """Même en lisant l'ancien prix juste après, ou le nouveau juste avant, et même par la veille du serveur."""
    h, uid = compte()
    acheter(h, stop=3.3, objectif=3.6)
    basculer(marche)
    for sert in (JAN, FEV):
        marche.sert = sert
        asyncio.run(veille_notifs.verifier_positions())
        p, = positions(h).values()
        assert p["price_available"] and p["unrealized_pnl"] == pytest.approx(-p["frais_payes"], abs=.005)
    # Une ligne restée sur l'ancien contrat, sans rapport connu : pas de prix, donc pas d'ordre.
    K._PASSAGES.clear()
    marche.sert = JAN
    p, = positions(h).values()
    assert p["price_available"] is False
    # Et un vrai stop part toujours, au nouveau niveau.
    marche.sert = None
    asyncio.run(SC.charger())
    marche.prix[FEV] = 2.9
    f = client.get("/api/wallet/positions", headers=h).json()["triggered"]
    assert f[0]["reason"] == "stop_loss" and f[0]["exit_price"] == pytest.approx(3.3 * 3.125 / 3.444, abs=.001)


def test_deux_passages_en_meme_temps_un_seul_changement(marche):
    comptes = [compte() for _ in range(3)]
    for h, _ in comptes:
        acheter(h, stop=3.2)
        acheter(h)
    # Le changement est écrit, les lignes pas encore : six fils les accordent ensemble.
    asyncio.run(execute_write("INSERT INTO contrats_passages (symbol, ancien, nouveau, rapport, le) VALUES ('NG=F', ?, ?, ?, ?)",
                              (JAN, FEV, .5, NOEL.isoformat())))
    SC._poser_passages(base("SELECT * FROM contrats_passages"))
    with ThreadPoolExecutor(6) as fils:
        n = sum(fils.map(lambda _: asyncio.run(SC.accorder("NG=F", FEV)), range(6)))
    assert n == 6
    for h, uid in comptes:
        for p in base("SELECT * FROM positions WHERE user_id = ? AND status = 'open'", (f"web_{uid}",)):
            assert p["entry_price"] == pytest.approx(1.722) and p["quantity"] == pytest.approx(1000 / 1.722) and p["amount"] == 1000
        assert len(cloche(uid)) == 1


def test_deux_serveurs_n_ecrivent_qu_un_changement(marche):
    h, uid = compte()
    acheter(h)
    with ThreadPoolExecutor(3) as fils:
        assert all(fils.map(lambda _: asyncio.run(SC.changer("NG=F", JAN, FEV, marche.source.lus, NOEL)), range(3)))
    assert len(base("SELECT * FROM contrats_passages")) == 1
    p, = positions(h).values()
    assert p["entry_price"] == pytest.approx(3.125) and len(cloche(uid)) == 1


def test_un_arret_au_milieu_se_finit_au_redemarrage(marche, monkeypatch):
    (h1, u1), (h2, u2) = compte(), compte()
    acheter(h1)
    acheter(h2)
    vrai, faits = SC._accorder_un, []

    async def coupe(s, vers, uid, *a):
        if faits:
            raise ConnectionError
        faits.append(uid)
        return await vrai(s, vers, uid, *a)
    monkeypatch.setattr(SC, "_accorder_un", coupe)
    basculer(marche)
    contrats = {p["contrat"] for u in (u1, u2) for p in base("SELECT contrat FROM positions WHERE user_id = ?", (f"web_{u}",))}
    assert contrats == {JAN, FEV}
    # Entre-temps, chacune garde son gain.
    for h in (h1, h2):
        assert positions(h).popitem()[1]["unrealized_pnl"] == pytest.approx(-.0, abs=.6)
    for d in (K._SUIVIS, K._PASSAGES, K._DEPUIS):
        d.clear()
    monkeypatch.setattr(SC, "_accorder_un", vrai)
    marche.source.lus["NG=F"] = marche.source.lus[FEV]
    asyncio.run(SC.tour(NOEL))
    asyncio.run(SC.tour(NOEL))
    for h, u in ((h1, u1), (h2, u2)):
        p, = positions(h).values()
        assert p["contrat"] == FEV and p["entry_price"] == pytest.approx(3.125) and len(cloche(u)) == 1
        assert cloche(u)[0]["message"].endswith("votre gain non : votre prix d’achat a été recalculé.")


def test_position_ancienne_sans_contrat_connu(marche):
    h, uid = compte()
    acheter(h)
    asyncio.run(execute_write("UPDATE positions SET contrat = NULL WHERE user_id = ?", (f"web_{uid}",)))
    asyncio.run(SC.accorder())
    p, = positions(h).values()
    assert p["contrat"] == JAN and p["entry_price"] == 3.444 and cloche(uid) == []


def test_serveur_longtemps_arrete_le_rapport_se_lit_dans_l_historique(marche, monkeypatch):
    """Janvier n'existe plus à la source : ses derniers jours sont dans la série du gaz."""
    h, uid = compte()
    acheter(h, stop=3.2)
    fin = K.fin_de("NG=F", JAN)
    j = ouvres(date(2026, 12, 1), date(2027, 1, 8))
    serie = {"NG=F": bougies(j, [4.0 if d <= fin else 3.0 for d in j], None), FEV: bougies(j, 3.0, None)}
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda s, p, i: serie.get(s, pd.DataFrame()))
    t = datetime(2027, 1, 8, 17, tzinfo=timezone.utc)
    marche.source.lus = {}  # la source des cotes se tait encore : le calendrier suffit
    asyncio.run(SC.tour(t))
    p = base("SELECT * FROM positions WHERE user_id = ?", (f"web_{uid}",))[0]
    assert K.suivi("NG=F") == FEV and p["entry_price"] == pytest.approx(3.444 * .75) and p["stop_loss"] == pytest.approx(2.4)
    x, = base("SELECT * FROM contrats_passages")
    assert x["rapport"] == pytest.approx(.75) and set(json.loads(x["clotures"]).values()) == {4.0}


def test_sans_aucun_jour_commun_on_ne_convertit_pas(marche, monkeypatch, caplog):
    h, uid = compte()
    acheter(h)
    assert client.post("/api/alerts", headers=h, json={"symbol": "NG=F", "direction": "above", "target": 3.6}).status_code == 200
    serie = {"NG=F": bougies(ouvres(date(2026, 12, 1), date(2026, 12, 29)), 4.0, None), FEV: bougies([date(2027, 1, 8)], 3.0, None)}
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda s, p, i: pd.DataFrame())
    t = datetime(2027, 1, 8, 17, tzinfo=timezone.utc)
    marche.source.lus = {}
    asyncio.run(SC.tour(t))
    assert K.suivi("NG=F") == JAN  # rien n'a répondu : on réessaiera
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda s, p, i: serie.get(s, pd.DataFrame()))
    asyncio.run(SC.tour(t))
    p = base("SELECT * FROM positions WHERE user_id = ?", (f"web_{uid}",))[0]
    assert K.suivi("NG=F") == FEV and p["entry_price"] == 3.444 and p["contrat"] == FEV
    assert "SANS conversion" in caplog.text
    l, = cloche(uid)
    assert "votre gain non" not in l["message"] and "n’a pas été recalculé" in l["message"] and "même distance" not in l["message"]


def test_une_alerte_garde_sa_distance_et_ne_sonne_pas(marche):
    h, uid = compte()
    for x in ({"direction": "below", "target": 3.3}, {"direction": "above", "target": 3.6}):
        assert client.post("/api/alerts", headers=h, json={"symbol": "NG=F", **x}).status_code == 200
    basculer(marche)
    for sert in (JAN, FEV):
        marche.sert = sert
        asyncio.run(veille_notifs.verifier_alertes())
        assert client.post("/api/alerts/check", headers=h).json() == {"triggered": [], "active_count": 2}
    a = {x["direction"]: x["target"] for x in client.get("/api/alerts", headers=h).json()["alerts"]}
    assert a["below"] == pytest.approx(3.3 * 3.125 / 3.444, abs=1e-5) and a["above"] == pytest.approx(3.6 * 3.125 / 3.444, abs=1e-5)
    assert [x["title"] for x in cloche(uid)] == ["Gaz naturel : vos alertes suivent maintenant le contrat de février"]
    # Le vrai franchissement, lui, sonne.
    marche.sert, marche.prix[FEV] = None, 2.9
    assert len(client.post("/api/alerts/check", headers=h).json()["triggered"]) == 1


def test_une_proposition_de_nord_suit_aussi(marche):
    async def essai():
        await nimbo_suivi.init()
        await execute_write("DELETE FROM nimbo_propositions WHERE symbol = 'NG=F'", ())
        await nimbo_suivi.noter("NG=F", "1d", "LONG", 80, 3.444, 3.2, 4.0)
        await SC.changer("NG=F", JAN, FEV, marche.source.lus, NOEL)
        await SC.accorder()
        return (await execute_query("SELECT * FROM nimbo_propositions WHERE symbol = 'NG=F'", ()))[0]
    p = asyncio.run(essai())
    assert p["contrat"] == FEV and p["entree"] == pytest.approx(3.125, abs=1e-4)
    assert (p["objectif"] - p["entree"]) / (p["entree"] - p["stop"]) == pytest.approx(.556 / .244, abs=1e-3)


def test_la_courbe_du_compte_reste_juste(marche, monkeypatch):
    """Achat sur janvier le 10, passage à février le 17 : chaque soir vaut ce qu'il valait, dans le contrat tenu ce soir-là."""
    h, uid = compte()
    j = ouvres(date(2026, 11, 2), date(2026, 12, 23))
    jan = {d: 3.4 + .01 * k for k, d in enumerate(j)}
    fev = {d: 3.0 + .02 * k for k, d in enumerate(j)}
    a, b = date(2026, 12, 10), date(2026, 12, 17)
    marche.prix.update({JAN: jan[a], FEV: fev[a]})
    acheter(h)
    asyncio.run(execute_write("UPDATE positions SET created_at = ? WHERE user_id = ?", (f"{a}T15:00:00+00:00", f"web_{uid}")))
    asyncio.run(execute_write("UPDATE wallet SET created_at = ? WHERE user_id = ?", ("2026-12-01T10:00:00+00:00", f"web_{uid}")))
    asyncio.run(execute_write("UPDATE contrats_suivis SET depuis = ?", ("2026-12-01",)))
    serie = {JAN: bougies(j, list(jan.values()), None), FEV: bougies(j, list(fev.values()), None)}
    monkeypatch.setattr(_prices, "_download_ohlcv_sync", lambda s, p, i: serie.get(s, pd.DataFrame()))
    lus = {JAN: q(jan[b], 0), FEV: q(fev[b], 0)}
    assert asyncio.run(SC.changer("NG=F", JAN, FEV, lus, datetime(2026, 12, 17, 12, tzinfo=timezone.utc)))

    async def histoire(symbols, *a, **k):  # ce que le site sert : février depuis la dernière échéance
        return {"NG=F": serie[FEV]} if "NG=F" in symbols else {}
    monkeypatch.setattr(_prices, "prewarm_ohlcv", histoire)
    marche.prix[FEV] = fev[j[-1]]
    monkeypatch.setattr(E, "aujourdhui_paris", lambda: date(2026, 12, 24))
    with le(NOEL):
        jours, cours = asyncio.run(E._clotures({"NG=F"}, date(2026, 12, 9), date(2026, 12, 24)))["NG=F"]
    entree = base("SELECT entry_price FROM positions WHERE user_id = ?", (f"web_{uid}",))[0]["entry_price"]
    vaut = {d: c / entree for d, c in zip(jours, cours)}
    for d in j:
        if a <= d < b:
            assert vaut[d] == pytest.approx(jan[d] / jan[a]), d
        elif d >= b:
            assert vaut[d] == pytest.approx(jan[b] / jan[a] * fev[d] / fev[b]), d
    # Une ligne vendue avant le changement garde ses prix à elle.
    f = K.facteur("NG=F", JAN)
    assert K.facteur("NG=F", None) == f and dict(zip(jours, cours))[a] / f == pytest.approx(jan[a])


def test_en_avance_sur_le_calendrier_la_courbe_lit_le_contrat_seul(monkeypatch):
    """On suit février dès le 24 ; le calendrier garde janvier jusqu'au 29 : ces soirs-là, la série servie montre janvier."""
    K._SUIVIS["NG=F"], K._DEPUIS["NG=F"] = FEV, "2026-12-24"
    j = ouvres(date(2026, 12, 21), date(2027, 1, 5))
    with le(datetime(2027, 1, 5, 17, tzinfo=timezone.utc)):
        assert K.a_lire_seul("NG=F") == FEV
        jours, cours = K.clotures_suivies("NG=F", j, [3.44 if d <= date(2026, 12, 29) else 3.1 for d in j], {d: 3.1 for d in j})
    assert [c for d, c in zip(jours, cours) if d >= date(2026, 12, 24)] == [3.1] * len([d for d in j if d >= date(2026, 12, 24)])
    with le(NOEL):
        assert K.a_lire_seul("NG=F") is None  # encore rien à corriger


# ── La relecture : ce qui arrive PENDANT le changement ───────────────────────

def pendant(m, monkeypatch, vers=FEV):
    """Le contrat change entre la lecture du cours et l'écriture de l'ordre."""
    lire_, faits = _prices.fetch_prices, []

    async def prix(symbols, *a, **k):
        r = await lire_(symbols)
        if not faits:
            faits.append(1)
            await SC.changer("NG=F", K.suivi("NG=F"), vers, m.source.lus, NOEL)
        return r
    monkeypatch.setattr(_prices, "fetch_prices", prix)


@pytest.mark.parametrize("route", ["/api/espace/vendre", "/api/wallet/positions/close"])
def test_une_vente_pendant_le_changement_s_ecrit_dans_un_seul_contrat(marche, monkeypatch, route):
    h, uid = compte()
    acheter(h)
    marche.prix[JAN] = 3.6
    marche.source.lus[JAN] = q(3.6, 0)
    i, = positions(h)
    pendant(marche, monkeypatch)
    r = client.post(route, headers=h, json={"symbol": "NG=F", "cle": f"vente-{time.time_ns()}", "position_id": i})
    assert r.status_code == 200, r.text
    p, = base("SELECT * FROM positions WHERE id = ?", (i,))
    assert p["status"] == "closed" and p["contrat"] == FEV
    # Le gain est celui d'avant, et les deux prix de la ligne le racontent.
    assert p["realized_pnl"] + p["frais_payes"] == pytest.approx(1000 * (3.6 / 3.444 - 1), abs=.01)
    assert p["exit_price"] / p["entry_price"] == pytest.approx(3.6 / 3.444, rel=1e-4)


def test_un_achat_pendant_le_changement_se_convertit_ensuite(marche, monkeypatch):
    h, uid = compte()
    pendant(marche, monkeypatch)
    acheter(h, stop=3.2)
    for _ in range(2):
        asyncio.run(SC.accorder())
        p, = positions(h).values()
        assert p["contrat"] == FEV and p["entry_price"] == pytest.approx(3.125) and p["stop_loss"] == pytest.approx(3.2 * 3.125 / 3.444)
        assert p["unrealized_pnl"] == pytest.approx(-p["frais_payes"], abs=.005)


def test_un_serveur_en_retard_ne_ramene_rien_en_arriere(marche):
    """Un autre serveur a déjà changé ; celui-ci croit encore suivre janvier."""
    h, uid = compte()
    acheter(h, stop=3.2)
    assert client.post("/api/alerts", headers=h, json={"symbol": "NG=F", "direction": "below", "target": 3.3}).status_code == 200
    asyncio.run(nimbo_suivi.noter("NG=F", "1d", "LONG", 80, 3.444, 3.2, 4.0))
    basculer(marche)
    lignes = [base(f"SELECT * FROM {t} WHERE symbol = 'NG=F' AND contrat = ?", (FEV,)) for t in ("positions", "price_alerts", "nimbo_propositions")]
    assert all(lignes)
    K._PASSAGES.clear()
    asyncio.run(SC.accorder("NG=F", JAN))
    assert lignes == [base(f"SELECT * FROM {t} WHERE symbol = 'NG=F' AND contrat = ?", (FEV,)) for t in ("positions", "price_alerts", "nimbo_propositions")]


def test_la_source_oublie_le_contrat_suivi_on_ne_devine_pas_son_voisin():
    """Le platine : deux contrats au même prix à quatre dix-millièmes. Sans la cote de l'un, l'autre n'est pas la preuve."""
    jour, flou = date(2026, 12, 24), {**COTES, "PL=F": q(1378.6, 2.61)}
    del flou["PLZ26.NYM"]
    assert K.reconnaitre("PL=F", flou, "PLZ26.NYM", jour) is None
    flou["PL=F"] = COTES["PLF27.NYM"]
    assert K.reconnaitre("PL=F", flou, "PLZ26.NYM", jour) == "PLF27.NYM"


def test_une_reponse_tordue_n_arrete_pas_la_boucle(source):
    for x in ([], "non", {"fulldayPrice": "x", "fulldayChangePercent": "y", "close": 3}, {"close": [None, "a", 2], "fulldayPrice": 3, "fulldayChangePercent": 1}):
        source.lus = {c: x for c in COTES}
        asyncio.run(SC.tour(NOEL))
    source.lus = dict(COTES)
    assert asyncio.run(SC.tour(NOEL)) == 23


def test_le_resultat_du_jour_ne_melange_pas_deux_contrats(marche):
    """La ligne attend encore sa conversion, le cours est déjà celui de février."""
    basculer(marche)
    p = {"symbol": "NG=F", "contrat": JAN, "amount": 1000, "entry_price": 3.444, "quantity": 1000 / 3.444, "direction": "LONG", "status": "open",
         "current_value": 1010.0, "created_at": "2026-12-20T10:00:00+00:00"}
    cours = {"NG=F": {"price": 3.125 * 1.01, "change": 1.0, "echeance": "2027-02"}}
    with pytest.MonkeyPatch.context() as m:
        m.setattr(E, "_cote_aujourdhui", lambda *a, **k: True)
        assert E._resultat_du_jour(p, cours, date(2026, 12, 24)) == pytest.approx(10.0, abs=.01)


def test_des_niveaux_poses_pendant_le_changement(marche, monkeypatch):
    h, uid = compte()
    ouvrir(h, direction="LONG", stop_loss=3.2, take_profit=3.9)
    i, = positions(h)
    vrai = W._validate_levels

    def valider(*a):  # le changement passe entre la lecture de la ligne et l'écriture
        vrai(*a)
        with ThreadPoolExecutor(1) as fil:
            fil.submit(basculer, marche).result()
    monkeypatch.setattr(W, "_validate_levels", valider)
    r = client.patch(f"/api/wallet/positions/{i}", headers=h, json={"stop_loss": 3.3, "take_profit": 3.9})
    p, = positions(h).values()
    assert r.status_code == 409 and p["contrat"] == FEV
    assert p["stop_loss"] == pytest.approx(3.2 * 3.125 / 3.444) and p["take_profit"] == pytest.approx(3.9 * 3.125 / 3.444)


def test_le_saut_du_raccord_ne_declenche_pas_une_strategie(yahoo):
    """Une cassure du plus bas de vingt jours, faite par le seul passage de 3,44 à 3,12 $."""
    from api.services import veille_strategies as V
    from api.routes import strategies as RS
    h, uid = compte()
    asyncio.run(V.tour())
    regles = json.dumps({"nom": "Cassure", "actifs": ["NG=F"], "unite": "1d", "sens": "vente", "conditions": [{"type": "cassure", "sens": "bas", "periode": 20}]})
    asyncio.run(execute_write("INSERT INTO strategies (user_id, nom, regles, active, created_at, updated_at) VALUES (?, 'Cassure', ?, 1, ?, ?)",
                              (uid, regles, NOEL.isoformat(), NOEL.isoformat())))
    st, = base("SELECT * FROM strategies WHERE user_id = ?", (uid,))
    assert RS.regles_de(st)["conditions"]
    K._SUIVIS["NG=F"] = FEV
    j = ouvres(date(2026, 7, 1), date(2027, 1, 8))
    onde = [.01 * np.sin(k) for k in range(len(j))]

    def au(fin, saut=0.0):
        _prices._OHLCV_CACHE.clear()
        n = len([d for d in j if d <= fin])
        yahoo.donnees = {("NG=F", "1d"): bougies(j[:n], [3.44 + x for x in onde[:n]]),
                         (FEV, "1d"): bougies(j[:n], [3.12 + x - (saut if k == n - 1 else 0) for k, x in enumerate(onde[:n])])}
        with le(datetime(fin.year, fin.month, fin.day, 17, tzinfo=timezone.utc)):
            return asyncio.run(V.verifier_une(st))
    assert au(date(2026, 12, 24)) == 0
    assert au(date(2026, 12, 30)) == 0  # janvier s'est arrêté le 29 : la bougie du 30 est la première de février
    assert au(date(2026, 12, 31)) == 0 and au(date(2027, 1, 7)) == 0
    assert au(date(2027, 1, 8), .5) == 1  # une vraie cassure, elle, se dit


def test_la_semaine_du_changement_se_tait_aussi():
    """À la semaine : du lendemain de l'échéance au dimanche, la bougie en cours est la seule du nouveau contrat."""
    j = ouvres(date(2026, 9, 1), date(2027, 1, 8))
    dit = {}
    for d in j[-9:]:
        with le(datetime(d.year, d.month, d.day, 17, tzinfo=timezone.utc)):
            dit[d.isoformat()[5:]] = (K.saut_au_bout(bougies([x for x in j if x <= d], 3.0), "NG=F"), K.saut_au_bout(bougies([x for x in j if x <= d], 3.0), "NG=F", True))
    assert [d for d, x in dit.items() if x[0]] == ["12-30"]  # janvier s'arrête le 29
    assert [d for d, x in dit.items() if x[1]] == ["12-30", "12-31"]
    df = bougies(j, 3.0)
    df.attrs["raccord"] = int(pd.Timestamp(j[-1]).timestamp() * 1000)  # le bois : seule la dernière bougie est au contrat suivi
    assert K.saut_au_bout(df, "LBR=F") and not K.saut_au_bout(bougies(j, 3.0), "LBR=F") and not K.saut_au_bout(df, "AAPL")


def test_vendue_le_matin_avant_le_changement(marche):
    """Fermée sur janvier, puis le site passe à février : le gain du jour ne bouge pas de dix pour cent."""
    h, uid = compte()
    acheter(h)
    asyncio.run(execute_write("UPDATE positions SET created_at = '2026-12-20T10:00:00+00:00' WHERE user_id = ?", (f"web_{uid}",)))
    r = client.post("/api/espace/vendre", headers=h, json={"symbol": "NG=F", "cle": f"vente-{time.time_ns()}"}).json()
    avant = r["portefeuille"]["matin"]
    basculer(marche)
    with pytest.MonkeyPatch.context() as m:
        m.setattr(E, "_cote_aujourdhui", lambda *a, **k: True)
        assert client.get("/api/espace", headers=h).json()["portefeuille"]["matin"] == pytest.approx(avant, abs=1.5)


def test_une_matiere_en_panne_ou_lente_n_emporte_pas_ses_voisins(yahoo, monkeypatch):
    j = ouvres(date(2026, 10, 1), date(2026, 12, 24))
    K._SUIVIS.update({"NG=F": FEV, "GC=F": "GCG27.CMX"})
    yahoo.donnees = {(s, "1d"): bougies(j, 10) for s in ("AAPL", "MSFT", "NG=F", FEV, "GC=F", "GCG27.CMX")}
    vrai = K.raccorder

    def casse(source, contrat, symbol, *a):
        if symbol == "NG=F":
            raise IndexError
        return vrai(source, contrat, symbol, *a)
    monkeypatch.setattr(K, "raccorder", casse)
    assert sorted(asyncio.run(_prices._download_ohlcv_batch(["AAPL", "NG=F", "GC=F", "MSFT"], "3mo", "1d"))) == ["AAPL", "GC=F", "MSFT"]
    # Le gaz met plus longtemps que ce que l'on accorde à une liste : les autres arrivent quand même.
    monkeypatch.setattr(K, "raccorder", vrai)
    monkeypatch.setattr(_prices, "_ATTENTE_SERIES", .6)
    vite = _prices._download_ohlcv_batch_sync

    def groupe(symbols, period, interval):
        if FEV in symbols:
            time.sleep(1.5)
        return vite(symbols, period, interval)
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", groupe)
    _prices._OHLCV_CACHE.clear()
    assert sorted(asyncio.run(_prices.series_ohlcv(["AAPL", "NG=F", "MSFT"], "3mo", "1d"))) == ["AAPL", "MSFT"]


def test_la_ligne_dit_son_echeance(marche):
    h, _ = compte()
    acheter(h)
    basculer(marche)
    l, = client.get("/api/espace", headers=h).json()["portefeuille"]["lignes"]
    assert l["echeance"] == "2027-02" and l["prix"] == 3.125 and l["px"] == pytest.approx(3.125)


@pytest.mark.parametrize("perdu", [False, True])
def test_la_courbe_traverse_deux_changements(monkeypatch, perdu):
    """Quatre lignes, trois contrats : chaque soir vaut ce que valait le contrat tenu ce soir-là. `perdu` : un rapport n'a pas pu être lu."""
    j = ouvres(date(2026, 11, 2), date(2027, 2, 9))
    cours = {c: {d: p * (1 + .004 * np.sin(k * w) + .001 * k) for k, d in enumerate(j)} for c, p, w in ((JAN, 3.4, .5), (FEV, 3.0, .7), (MARS, 2.3, .9))}
    debut, b1, b2 = date(2026, 12, 1), date(2026, 12, 17), date(2027, 1, 14)
    r1, r2 = None if perdu else cours[FEV][b1] / cours[JAN][b1], cours[MARS][b2] / cours[FEV][b2]
    tenu = lambda d: JAN if d < b1 else FEV if d < b2 else MARS  # noqa: E731
    K._SUIVIS["NG=F"], K._DEPUIS["NG=F"] = MARS, b2.isoformat()
    K._PASSAGES["NG=F"] = [{"ancien": a, "nouveau": n, "rapport": r, "le": f"{le_}T15:00:00+00:00", "depuis": de.isoformat(),
                            "clotures": {d.isoformat(): v for d, v in cours[a].items() if d >= de}}
                           for a, n, r, le_, de in ((JAN, FEV, r1, b1, debut), (FEV, MARS, r2, b2, b1))]
    # Ce que le site sert : le contrat du calendrier jusqu'au 27 janvier, puis celui que l'on suit.
    servie = {d: cours[JAN if d <= K.fin_de("NG=F", JAN) else FEV if d <= K.fin_de("NG=F", FEV) else MARS][d] for d in j}
    trames = {"NG=F": bougies(j, list(servie.values()), None), MARS: bougies(j, list(cours[MARS].values()), None)}

    async def histoire(symbols, *a, **k):
        return {s: trames[s] for s in symbols if s in trames}
    monkeypatch.setattr(_prices, "prewarm_ohlcv", histoire)

    def ligne(achat, vente=None):
        c, prix = tenu(achat), cours[tenu(achat)][achat]
        p = {"symbol": "NG=F", "direction": "LONG", "amount": 1000, "frais_ordre": 0, "entry_price": prix, "quantity": 1000 / prix,
             "status": "open", "contrat": c, "created_at": f"{achat}T12:00:00+00:00"}
        for le_, r, n in ((b1, r1, FEV), (b2, r2, MARS)):  # ce que `accorder` a fait
            if achat < le_ and (vente is None or vente >= le_):
                p.update(entry_price=p["entry_price"] * (r or 1), quantity=p["quantity"] / (r or 1), contrat=n)
        if vente:
            p.update(status="closed", closed_at=f"{vente}T12:00:00+00:00", realized_pnl=(cours[tenu(vente)][vente] - p["entry_price"]) * p["quantity"])
        return p
    cas = [(date(2026, 12, 3), date(2026, 12, 11)), (date(2027, 1, 5), date(2027, 1, 20)), (date(2027, 1, 19), None)] + ([] if perdu else [(date(2026, 12, 8), None)])
    for achat, vente in cas:
        p = ligne(achat, vente)
        with le(datetime(2027, 2, 10, 17, tzinfo=timezone.utc)):
            points, sans = asyncio.run(E._passe([p], 1000 + p["realized_pnl"] if vente else 0.0, achat, date(2027, 2, 10)))
        assert sans == [] and points
        vaut = {date.fromisoformat(x["j"]): x["v"] for x in points}
        for d in [d for d in j if achat <= d < (vente or date(2027, 2, 10))]:
            # La même ligne, vécue au jour le jour.
            v, c, e = 1000.0, tenu(achat), cours[tenu(achat)][achat]
            for le_, n in ((b1, FEV), (b2, MARS)):
                if achat < le_ <= d:
                    v, c, e = v * cours[c][le_] / e, n, cours[n][le_]
            assert vaut[d] == pytest.approx(v * cours[c][d] / e, abs=.02), (achat, vente, d)
