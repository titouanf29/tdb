"""Le tableau de tous les actifs : les mêmes chiffres que la façade, rien d'inventé, et une source ménagée."""
import asyncio
import json
import math
import random
import subprocess
import time
from datetime import datetime, timedelta, timezone

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import _prices, market
from api.services import signes as G, tableau as T
from .test_strategie_croisee import FACADE, ICI, _node_convient

client = TestClient(app)
JOUR = 864e5
UTC = timezone.utc


def _ip():
    return {"X-Forwarded-For": ".".join(["10"] + [str(random.randint(1, 250)) for _ in range(3)])}


@pytest.fixture(scope="module")
def compte():
    n = int(time.time() * 1000)
    r = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"tableau.{n}@example.com", "password": "Bonjour2026", "first_name": "Zoé",
        "username": f"tabl{n % 10**7}"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(autouse=True)
def propre(monkeypatch, tmp_path):
    monkeypatch.setenv("DONNEES_DIR", str(tmp_path))
    for garde in (T._LIGNES, T._VEILLES, T._ECHECS, T._VUS, T._ECRITS, T._REPERES, _prices._OHLCV_CACHE):
        garde.clear()


def serie(n=300, graine=1, volume=5e6, prix=100.0, fin=None):
    """Des bougies d'un jour, en semaine, dans la forme de market.bougies."""
    r, c, b = random.Random(graine), prix, {k: [] for k in "tohlcv"}
    t = fin or datetime(2026, 12, 23, tzinfo=UTC)
    dates = []
    while len(dates) < n:
        if t.weekday() < 5:
            dates.append(t)
        t -= timedelta(days=1)
    for d in reversed(dates):
        o = c * (1 + r.gauss(0, .002))
        c = o * (1 + r.gauss(0, .015))
        b["t"].append(int(d.timestamp() * 1000)); b["o"].append(o); b["c"].append(c)
        b["h"].append(max(o, c) * (1 + abs(r.gauss(0, .004)))); b["l"].append(min(o, c) * (1 - abs(r.gauss(0, .004))))
        b["v"].append(int(volume * r.uniform(.5, 1.5)))
    return b


def cadre(b):
    return pd.DataFrame({"Open": b["o"], "High": b["h"], "Low": b["l"], "Close": b["c"], "Volume": b["v"] or 0},
                        index=pd.to_datetime(b["t"], unit="ms"))


# ── Les chiffres ─────────────────────────────────────────────────────────────

def test_les_memes_chiffres_que_la_facade():
    if not FACADE.is_dir() or not _node_convient():
        pytest.skip("la façade ou Node manque")
    cas = [{"monde": m, "classe": k, "clos": clos, "b": serie(n, g)}
           for g, (m, k, clos, n) in enumerate([
               ("usa", "action", True, 275), ("usa", "action", False, 263), ("europe", "action", True, 262),
               ("crypto", "crypto", False, 398), ("devises", "devise", False, 270), ("europe", "indice", True, 255),
               ("or", "matiere", False, 251), ("usa", "action", True, 136), ("usa", "action", False, 30),
               ("asie", "action", True, 12), ("usa", "fonds", True, 3)])]
    r = subprocess.run(["node", "--no-warnings", str(ICI / "tableau.mjs"), str(FACADE)], input=json.dumps(cas),
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr
    for x, la in zip(cas, json.loads(r.stdout)):
        ici = T.ligne(x["b"], x["classe"], x["monde"], x["clos"])
        # La façade mesure aussi trois mois (p63), que le tableau ne montre pas.
        for k in ("p5", "p21", "an", "rsi", "atr", "m50", "m200", "vol", "haut", "bas"):
            v = la[k]
            assert (v is None) == (ici[k] is None), (x["monde"], len(x["b"]["c"]), k, v, ici[k])
            assert v is None or abs(v - ici[k]) < .1, (x["monde"], k, v, ici[k])
        assert (ici["an"] is None) == (len(x["b"]["c"]) < 260), len(x["b"]["c"])


def test_ce_qui_manque_vaut_null():
    x = T.ligne(serie(12), "action", "usa", True)
    assert [k for k in ("p21", "an", "rsi", "atr", "m50", "m200", "vol") if x[k] is not None] == []
    assert x["jour"] is not None and x["p5"] is not None
    assert T.ligne(serie(1), "action", "usa", True) is None


def test_des_jours_absents_ne_font_pas_une_variation_du_jour():
    b = serie(60)
    for k in b:
        del b[k][-9:-1]
    assert T.ligne(b, "action", "usa", True)["jour"] is None


def test_une_crypto_sans_sa_bougie_de_la_veille():
    """La source l'oublie quelques heures après minuit : la journée part alors de l'ouverture, pas de l'avant-veille."""
    b = serie(300)
    b["t"] = [b["t"][-1] - 864e5 * (299 - i) for i in range(300)]
    b["t"][-1] += 864e5
    b["o"][-1], b["c"][-2], b["c"][-1] = 100.0, 95.0, 101.0
    assert T.ligne(b, "crypto", "crypto", False)["jour"] == 1.0


def test_un_contrat_qui_change_d_echeance():
    b = serie(120)
    for k in "ohlc":
        b[k][-1] = b[k][-1] * .88
    x = T.ligne(b, "matiere", "or", False, (True, -1.76))
    assert x["contrat"] and x["jour"] == -1.76
    assert T.ligne(b, "matiere", "or", False, (True, None))["jour"] is None
    x = T.ligne(b, "matiere", "or", False)  # le même contrat : une vraie chute se dit
    assert "contrat" not in x and x["jour"] < -11


# ── Ce qui bouge ─────────────────────────────────────────────────────────────

def poser(symbol, jour, **plus):
    a = market.fiche_catalogue(symbol)
    x = {**T.ligne(serie(60), a["classe"], a["monde"], True), "jour": jour, "echange": 5e8,
         "lu": time.time(), "vif": False, **plus}
    T._LIGNES[symbol] = x
    return x


def test_bouge_ecarte_ce_qui_ne_veut_rien_dire(compte):
    veille = poser("AAPL", 1.0)["seance"] - JOUR
    poser("MSFT", 3.0); poser("NVDA", -2.0); poser("TSLA", None)
    poser("KO", 9.0, echange=2e5)              # presque pas échangé
    poser("PEP", 8.0, seance=veille)           # resté à la veille
    poser("GE", 96.0)                          # un titre divisé
    poser("^VIX", -7.0, echange=None)
    poser("GC=F", .8, echange=9e4); poser("NG=F", None, contrat=True); poser("PL=F", 4.0, echange=0)
    r = client.get("/api/market/bouge?mondes=usa,or&n=3", headers={**compte, **_ip()})
    assert r.status_code == 200
    d = r.json()
    assert [x["symbol"] for x in d["hausses"]] == ["MSFT", "AAPL", "GC=F"]
    assert [x["symbol"] for x in d["baisses"]] == ["NVDA"]
    assert d["hausses"][0]["monde"] == "usa" and datetime.fromisoformat(d["maj"])
    assert client.get("/api/market/bouge?mondes=lune", headers={**compte, **_ip()}).status_code == 404


def test_bouge_ne_melange_pas_deux_seances(compte):
    """À l'ouverture, un marché se relit par paquets : tant que la plupart de ses actifs racontent la veille, tous se classent sur la veille."""
    hier = poser("AAPL", 1.0)["seance"]
    poser("MSFT", 3.0); poser("NVDA", -2.0); poser("KO", 4.0); poser("GE", .5)
    # Microsoft et Coca-Cola sont déjà passés à aujourd'hui
    for s, j in (("MSFT", -1.5), ("KO", 9.0)):
        T._VEILLES[s] = T._LIGNES[s]
        poser(s, j, seance=hier + JOUR)
    lire = lambda: client.get("/api/market/bouge?mondes=usa&n=9", headers={**compte, **_ip()}).json()  # noqa: E731
    cotes = lambda d: tuple([(x["symbol"], x["jour"]) for x in d[k]] for k in ("hausses", "baisses"))  # noqa: E731
    d = lire()
    assert cotes(d) == ([("KO", 4.0), ("MSFT", 3.0), ("AAPL", 1.0), ("GE", .5)], [("NVDA", -2.0)])
    assert {x["seance"] for x in d["hausses"] + d["baisses"]} == {hier}
    # puis la moitié y est : le classement est celui d'aujourd'hui, et de lui seul
    poser("NVDA", 2.5, seance=hier + JOUR)
    assert cotes(lire()) == ([("KO", 9.0), ("NVDA", 2.5)], [("MSFT", -1.5)])


def test_une_ligne_neuve_garde_celle_de_la_veille(monkeypatch):
    b = serie(280)
    def groupe(symbols, period, interval):  # noqa: E306
        return {s: cadre({k: v if v is None else v[:groupe.n] for k, v in b.items()}) for s in symbols}
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", groupe)
    groupe.n = 279
    asyncio.run(T.lire(["AAPL"]))
    assert "AAPL" not in T._VEILLES
    veille = T._LIGNES["AAPL"]
    groupe.n = 280
    asyncio.run(T.lire(["AAPL"]))
    assert T._VEILLES["AAPL"] == veille and T._LIGNES["AAPL"]["seance"] > veille["seance"]
    asyncio.run(T.lire(["AAPL"]))  # la même séance, relue : la veille ne bouge pas
    assert T._VEILLES["AAPL"] == veille


def test_l_heure_d_un_marche_est_celle_de_sa_derniere_seance(compte):
    maintenant = time.time()
    jour = poser("AAPL", 1.0, lu=maintenant - 60)["seance"]
    poser("MSFT", 1.0, lu=maintenant - 120)
    poser("KO", 1.0, lu=maintenant - 80000, seance=jour - JOUR)  # resté à la veille : sa lecture ne date pas les autres
    T._version += 1
    d = client.get("/api/market/tableau?monde=usa", headers={**compte, **_ip()}).json()
    assert abs(datetime.fromisoformat(d["maj"]).timestamp() - (maintenant - 120)) < 2


def test_bouge_sur_une_autre_duree(compte):
    """Une semaine, un mois, un an : le même tri, sur la même liste d'actifs."""
    poser("AAPL", 1.0, p5=-4.0, p21=12.0, an=30.0); poser("MSFT", 3.0, p5=6.0, p21=None, an=-8.0)
    poser("NVDA", -2.0, p5=9.0, p21=-20.0, an=None); poser("KO", 1.0, p5=-75.0, p21=2.0, an=2.0)  # un titre divisé
    lire = lambda sur: client.get(f"/api/market/bouge?mondes=usa&n=5&sur={sur}", headers={**compte, **_ip()})  # noqa: E731
    cotes = lambda d: tuple([x["symbol"] for x in d[k]] for k in ("hausses", "baisses"))  # noqa: E731
    assert cotes(lire("jour").json()) == (["MSFT", "AAPL", "KO"], ["NVDA"])
    assert cotes(lire("p5").json()) == (["NVDA", "MSFT"], ["AAPL"])
    assert cotes(lire("p21").json()) == (["AAPL", "KO"], ["NVDA"])
    assert cotes(lire("an").json()) == (["AAPL", "KO"], ["MSFT"])
    assert lire("rsi").status_code == 422


def test_bouge_sans_rien(compte):
    assert client.get("/api/market/bouge?mondes=usa", headers={**compte, **_ip()}).json() == {
        "hausses": [], "baisses": [], "maj": None}


# ── La route ─────────────────────────────────────────────────────────────────

def test_le_tableau_d_un_marche(compte):
    vide = client.get("/api/market/tableau?monde=usa", headers={**compte, **_ip()}).json()
    assert vide == {"lignes": [], "maj": None, "partiel": True}
    poser("AAPL", 1.0); poser("AI.PA", 2.0); T._version += 1
    d = client.get("/api/market/tableau?monde=usa", headers={**compte, **_ip()}).json()
    assert [x["symbol"] for x in d["lignes"]] == ["AAPL"] and d["partiel"]
    assert set(d["lignes"][0]) == {"symbol", "prix", "jour", "p5", "p21", "an", "rsi", "atr", "m50", "m200", "vol",
                                   "haut", "bas", "seance", "signes"}
    assert len(client.get("/api/market/tableau", headers={**compte, **_ip()}).json()["lignes"]) == 2
    assert client.get("/api/market/tableau?monde=lune", headers={**compte, **_ip()}).status_code == 404
    assert client.get("/api/market/tableau?monde=usa", headers=_ip()).status_code in (401, 403)


def test_le_tableau_dit_ce_qui_s_echange_a_peine(compte):
    poser("AAPL", 1.0); poser("KO", 9.0, echange=2e5); poser("^GSPC", .4, echange=None); poser("^VIX", -7.0, echange=None)
    poser("GC=F", .8, echange=9e4); poser("PL=F", 4.0, echange=0); T._version += 1
    d = client.get("/api/market/tableau", headers={**compte, **_ip()}).json()["lignes"]
    # la marque n'est écrite que là où elle est vraie : le tableau reste léger
    assert {x["symbol"]: x.get("mince") for x in d} == {
        "AAPL": None, "KO": True, "^GSPC": None, "^VIX": True, "GC=F": None, "PL=F": True}


def test_les_signes_d_une_liste(compte, monkeypatch):
    lus = []

    def groupe(symbols, period, interval):
        lus.append(sorted(symbols))
        return {s: cadre(serie(280, i)) for i, s in enumerate(symbols) if s != "MSFT"}
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", groupe)
    poser("AAPL", 1.0, signes="+++0-+++0-+.")
    demander = lambda q: client.get(f"/api/market/signes?s={q}", headers={**compte, **_ip()})  # noqa: E731
    assert demander("AAPL").json()["signes"] == {"AAPL": "+++0-+++0-+."} and not lus
    # ce que le tableau n'a pas encore se lit tout de suite, une seule fois ; un inconnu n'est jamais demandé
    d = demander("aapl,AI.PA,MSFT,PAS-UN-ACTIF").json()["signes"]
    assert set(d) == {"AAPL", "AI.PA"} and len(d["AI.PA"]) == 12 and lus[0] == ["AI.PA", "MSFT"]
    n = len(lus)
    demander("AI.PA,MSFT")
    assert len(lus) == n
    assert demander("").status_code == 422
    assert client.get("/api/market/signes?s=AAPL", headers=_ip()).status_code in (401, 403)


def test_une_ligne_trop_vieille_ne_sort_plus(compte):
    poser("AAPL", 1.0, lu=time.time() - T.PERIME - 60)
    assert client.get("/api/market/tableau?monde=usa", headers={**compte, **_ip()}).json()["lignes"] == []


# ── Lire sans bousculer la source ────────────────────────────────────────────

def test_un_paquet_lu_range_et_garde(monkeypatch):
    demandes = []

    def groupe(symbols, period, interval):
        demandes.append((len(symbols), period, interval))
        return {s: cadre(serie(260, i)) for i, s in enumerate(symbols) if s != "MSFT"}
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", groupe)
    assert asyncio.run(T.lire(["AAPL", "MSFT", "BTC-USD"])) == 2
    # trois actifs, puis le S&P 500, à quoi les deux premiers et le bitcoin se comparent
    assert demandes == [(3, "13mo", "1d"), (1, "13mo", "1d")]
    assert len(T._LIGNES["AAPL"]["signes"]) == 12 and T._LIGNES["AAPL"]["signes"][G.CLES.index("force")] != "."
    asyncio.run(T.lire(["AAPL"]))
    assert demandes[2:] == [(1, "13mo", "1d")]   # le repère sert une demi-heure
    assert set(T._LIGNES) == {"AAPL", "BTC-USD"} and "MSFT" in T._ECHECS
    assert not _prices._OHLCV_CACHE  # les séries des visiteurs gardent leur place
    T._garder(); garde = dict(T._LIGNES); T._LIGNES.clear()
    # des lignes comptées avec une autre règle ne reviennent pas
    monkeypatch.setattr(T, "REGLE", T.REGLE + 1); T._reprendre(); assert not T._LIGNES
    monkeypatch.setattr(T, "REGLE", T.REGLE - 1); T._reprendre()
    assert T._LIGNES == garde


def test_le_volume_attend_l_enchere_de_cloture():
    """À 17 h 35, la bougie du jour est là, sans son enchère de clôture : le volume dit reste celui de la veille."""
    b = serie(260, fin=datetime(2026, 12, 22, tzinfo=UTC))
    b["v"][-2], b["v"][-1] = 5_000_000, 1_000_000
    lu = lambda h, m: T._calculer({"AI.PA": cadre(b)}, datetime(2026, 12, 22, h, m, tzinfo=UTC), {}, {})["AI.PA"]["vol"]  # noqa: E731
    veille, soir = 5e6 / (sum(b["v"][-22:-2]) / 20), 1e6 / (sum(b["v"][-21:-1]) / 20)
    assert lu(16, 0) == lu(16, 35) == pytest.approx(veille, abs=.01) and lu(17, 5) == pytest.approx(soir, abs=.01)


def test_la_source_muette_n_arrete_rien(monkeypatch):
    monkeypatch.setattr(_prices, "_download_ohlcv_batch_sync", lambda *a: {})
    poser("AAPL", 1.0, lu=time.time() - 5 * 86400)
    assert asyncio.run(T.tour()) == 0
    assert "AAPL" in T._LIGNES and len(T._ECHECS) == T.PAQUET


def test_on_ne_relit_que_ce_qui_a_pu_changer():
    seance, nuit = datetime(2026, 12, 22, 18, 0, tzinfo=UTC), datetime(2026, 12, 22, 23, 30, tzinfo=UTC)
    assert T.a_relire("AAPL", "usa", seance)  # jamais lu
    T._LIGNES["AAPL"] = {"lu": seance.timestamp(), "vif": True}
    dans = lambda m: seance + timedelta(minutes=m)  # noqa: E731
    assert not T.a_relire("AAPL", "usa", dans(20))      # personne ne regarde
    T._VUS["usa"] = dans(20).timestamp()
    assert T.a_relire("AAPL", "usa", dans(20)) and not T.a_relire("AAPL", "usa", dans(10))
    assert T.a_relire("AAPL", "usa", nuit)              # la clôture
    T._LIGNES["AAPL"] = {"lu": nuit.timestamp(), "vif": False}
    assert not T.a_relire("AAPL", "usa", nuit + timedelta(hours=6))
    T._ECHECS["AAPL"] = nuit.timestamp()
    assert not T.a_relire("AAPL", "usa", nuit + timedelta(minutes=30))


def test_les_marches_regardes_passent_devant():
    T._VUS["devises"] = time.time()
    assert market.fiche_catalogue(T.prochains()[0])["monde"] == "devises"
    assert len(T.prochains()) == T.PAQUET


def test_pas_de_tache_de_fond_pendant_les_essais():
    async def vivre():
        avant = len(asyncio.all_tasks())
        async with T.vie(app):
            return len(asyncio.all_tasks()) - avant
    assert asyncio.run(vivre()) == 0


def test_rien_que_des_nombres_finis():
    b = serie(260)
    b["c"][-1] = b["c"][-2]
    x = T.ligne({**b, "v": [0] * 260}, "action", "usa", True)
    assert len(x.pop("signes")) == 12
    assert x["vol"] is None and all(math.isfinite(v) for v in x.values() if v is not None)
