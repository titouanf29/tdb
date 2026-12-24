"""L'essai croisé : la même stratégie, sur les mêmes bougies, calculée par le
navigateur (facade/espace/moteur.js, lancé par Node) et par le serveur
(_strategie.py). Ce que la page montre doit être ce que le serveur surveille :
mêmes jours de signal, mêmes entrées, mêmes sorties, même résultat.

La série de tests/croisee/serie.json est inventée et figée. Les stratégies de
tests/croisee/origines.json ont été composées par la façade elle-même (ses
départs, ses idées, quelques phrases libres).
"""
import json
import random
import re
import shutil
import subprocess
from pathlib import Path

import pandas as pd
import pytest

from api.routes import _prices, _strategie as S, market
from api.services import actifs_facade as A

ICI = Path(__file__).parent / "croisee"
FACADE = Path(__file__).parents[2] / "frontend" / "src" / "facade"
SERIE = json.loads((ICI / "serie.json").read_text())
ORIGINES = json.loads((ICI / "origines.json").read_text())
ISSUES = {"but": "objectif", "stop": "stop", "suivi": "suivi", "signal": "signal", "duree": "durée",
          "cours": "en cours"}

PIECES = [
    {"k": "tendance", "sens": "sur", "n": 200}, {"k": "tendance", "sens": "sous", "n": 50},
    {"k": "croisement", "sens": "sur", "a": 20, "b": 50}, {"k": "croisement", "sens": "sous", "a": 50, "b": 200},
    {"k": "rsi", "sens": "sous", "v": 30}, {"k": "rsi", "sens": "sur", "v": 70},
    {"k": "rsi", "sens": "remonte", "v": 40}, {"k": "rsi", "sens": "retombe", "v": 60},
    {"k": "cassure", "sens": "haut", "n": 20}, {"k": "cassure", "sens": "bas", "n": 50},
    {"k": "macd", "sens": "monte"}, {"k": "macd", "sens": "baisse"},
    {"k": "macd", "sens": "sur"}, {"k": "macd", "sens": "sous"},
    {"k": "volume", "x": 1.5}, {"k": "volume", "x": 1.2},
]


def _s(conditions, **plus):
    return {"sens": "achat", "lien": "toutes", "bougie": "j", "stop": 2, "suit": False, "but": 2, "duree": 40,
            "sortie": None, "risque": 1, "versions": 1, "monde": "europe", "actifs": ["al"], "nom": "Essai",
            "conditions": conditions, **plus}


def _cas():
    # chaque condition seule : sur une action, sur une crypto (l'historique y
    # est plus court que la période rejouée, donc sans chauffe), en semaines
    l = [("al", _s([p])) for p in PIECES] + [("btc", _s([p])) for p in PIECES]
    l += [("aapl", _s([p], bougie="s", stop=1.5, duree=26)) for p in PIECES]
    # chaque condition comme sortie, chaque façon de sortir, les deux sens
    l += [("sap", _s([PIECES[0]], sortie=p, but=20, duree=60)) for p in PIECES[:14]]
    l += [("or", _s([PIECES[8]], suit=suit, but=but, sens=sens, duree=duree))
          for suit in (True, False) for but in (.5, 3, 20) for sens in ("achat", "vente") for duree in (5, 60)]
    # un indice et une devise : la condition de volume n'y est jamais vraie
    l += [(i, _s([PIECES[14], PIECES[4]], lien="une")) for i in ("cac", "spx", "eurusd")]
    # celles de la façade, sur leur premier et leur dernier actif
    l += [(a, o) for o in ORIGINES if o["bougie"] in "js" for a in {o["actifs"][0], o["actifs"][-1]}]
    # et des mélanges au hasard, toujours les mêmes
    g = random.Random(815)
    ids = sorted(A.SYMBOLES)
    for _ in range(80):
        l.append((g.choice(ids), _s(
            [dict(p) for p in g.sample(PIECES, g.randint(1, 3))], lien=g.choice(["toutes", "une"]),
            sens=g.choice(["achat", "achat", "vente"]), bougie=g.choice("jjs"), stop=g.choice([.5, 1, 1.75, 2.5, 4]),
            suit=g.random() < .4, but=g.choice([.75, 1.5, 2, 4.25, 20]), duree=g.choice([2, 7, 20, 40, 120, 260]),
            sortie=g.choice([None, None, *PIECES]))))
    return l


def _node_convient() -> bool:
    """Lire les modules de la façade demande un Node qui les reconnaît seul."""
    if not shutil.which("node"):
        return False
    dit = subprocess.run(["node", "--version"], capture_output=True, text=True, timeout=30).stdout
    m = re.match(r"v(\d+)\.(\d+)", dit)
    v = (int(m[1]), int(m[2])) if m else (0, 0)
    return v >= (22, 7) or (20, 19) <= v < (21, 0)


def _lancer(serie, cas):
    if not (FACADE / "espace" / "moteur.js").exists():
        pytest.skip("la façade n'est pas dans ce dossier")
    if not _node_convient():
        pytest.skip("Node manque, ou il est trop ancien")
    r = subprocess.run(["node", "--no-warnings", str(ICI / "moteur.mjs"), str(FACADE)], capture_output=True, text=True,
                       input=json.dumps({"serie": serie, "cas": [{"id": i, "s": s} for i, s in cas]}), timeout=180)
    assert r.returncode == 0, r.stderr[-2000:]
    return json.loads(r.stdout)


@pytest.fixture(scope="module")
def navigateur():
    cas = _cas()
    return cas, _lancer(SERIE, cas)


def _jours() -> pd.DataFrame:
    return pd.DataFrame({"Open": SERIE["o"], "High": SERIE["h"], "Low": SERIE["l"], "Close": SERIE["c"],
                         "Volume": SERIE["v"]}, index=pd.to_datetime(SERIE["t"], unit="D"))


def _semaines() -> pd.DataFrame:
    h = _jours()
    lundi = h.index - pd.to_timedelta(h.index.weekday, unit="D")
    s = h.groupby(lundi).agg({"Open": "first", "High": "max", "Low": "min", "Close": "last", "Volume": "sum"})
    s.index = h.index.to_series().groupby(lundi).first().values
    return s


def _regles(s):
    origine, ignores = S.lire_origine(s)
    assert ignores == []
    r = S.vers_regles(origine)
    assert r["ignores"] == []
    return r


def _vrais(hist, conditions, une):
    M = [m.to_numpy() for m in S.masques(hist, conditions, True).values()]
    return [i for i in range(1, len(hist)) if (any if une else all)(m[i] for m in M)]


def test_les_memes_jours_les_memes_essais(navigateur):
    cas, js = navigateur
    hist = {"j": _jours(), "s": _semaines()}
    essais, issues = 0, set()
    for (ident, s), nav in zip(cas, js["rendu"], strict=True):
        ou = f"{ident} {json.dumps(s, ensure_ascii=False)}"
        regles, sym = _regles(s), A.symbole(ident)
        h = S.preparer(hist[s["bougie"]], regles, sym)
        assert len(h) == nav["n"], ou
        assert _vrais(h, regles["conditions"], s["lien"] == "une") == nav["signaux"], ou
        if s["sortie"]:
            assert _vrais(h, [regles["sortie"]], False) == nav["sorties"], ou
        r = S.rejouer(hist[s["bougie"]], regles, sym)
        assert r["i_debut"] == nav["debut"], ou
        assert [(t["i_e"], t["i_s"], t["issue"]) for t in r["trades"]] == \
               [(e["i0"], e["i1"], ISSUES[e["issue"]]) for e in nav["essais"]], ou
        for t, e in zip(r["trades"], nav["essais"]):
            assert t["sortie"] == pytest.approx(e["sortie"], abs=1e-5), ou
            assert abs(t["r"] - e["r"]) <= 0.001, ou   # le serveur arrondit au millième
            issues.add(t["issue"])
        essais += len(r["trades"])
    # l'essai ne prouve rien s'il ne passe pas par tous les chemins
    assert essais > 1000 and issues == set(ISSUES.values())


def test_les_memes_signaux_sur_les_prix_bruts_de_la_source():
    """Le navigateur reçoit des bougies nettes (/api/market/series), le serveur
    lit celles de la source : clôture hors de la bougie, trous, prix à zéro,
    huit décimales. Sur les vrais cours du café, trois jours de signal différaient."""
    g, brut = random.Random(7), _jours()
    for i in range(len(brut)):
        x = g.random()
        if x < .15:
            brut.iloc[i, 3] = brut.iloc[i, 1] * (1 + g.random() * .004)     # fermé au-dessus du plus haut
        elif x < .3:
            brut.iloc[i, 0] = brut.iloc[i, 2] * (1 - g.random() * .004)     # ouvert sous le plus bas
        elif x < .31:
            brut.iloc[i, g.randrange(4)] = g.choice([float("nan"), 0.0])
        else:
            brut.iloc[i, :4] += g.uniform(-1, 1) * 1e-4
    brut["Volume"] = brut["Volume"].astype(float)
    for ident in ("cafe", "usdjpy"):
        sym = A.symbole(ident)
        b = market.bougies(brut, sym, "1d")
        cas = [(ident, _s([p], bougie=bougie, suit=suit, but=3)) for p in PIECES for bougie in "js" for suit in (True, False)]
        js = _lancer({**b, "t": [t // 86_400_000 for t in b["t"]], "v": b["v"] or [0] * len(b["t"])}, cas)
        for (_, s), nav in zip(cas, js["rendu"], strict=True):
            regles = _regles(s)
            h = S.preparer(brut, regles, sym)
            assert len(h) == nav["n"] and _vrais(h, regles["conditions"], False) == nav["signaux"], (ident, s)
            r = S.rejouer(brut, regles, sym)["trades"]
            assert [(t["i_e"], t["i_s"], t["issue"]) for t in r] == \
                   [(e["i0"], e["i1"], ISSUES[e["issue"]]) for e in nav["essais"]], (ident, s)
            assert all(abs(t["r"] - e["r"]) <= .001 for t, e in zip(r, nav["essais"])), (ident, s)


def test_preparer_deux_fois_ne_change_rien():
    for bougie in "js":
        regles = _regles(_s([PIECES[0]], bougie=bougie))
        une = S.preparer(_jours(), regles, "AI.PA")
        pd.testing.assert_frame_equal(S.preparer(une, regles, "AI.PA"), une)
    assert _prices.bougies_nettes(_jours().iloc[:0], "AI.PA")[0].size == 0


def test_les_memes_actifs_frais_et_volumes(navigateur):
    _, js = navigateur
    # la façade peut connaître plus d'actifs que la table, jamais moins
    assert set(A.SYMBOLES) <= {a["id"] for a in js["actifs"]}
    for a in js["actifs"]:
        sym = A.SYMBOLES.get(a["id"])
        if sym is None:
            continue
        assert (A.monde(sym), A.frais(sym), A.taxe(sym), A.a_volume(sym)) == \
               (a["monde"], a["frais"], a["taxe"], a["volume"]), a["id"]
    assert js["sans"] == S.SANS_OBJECTIF


def test_le_signal_du_jour_est_celui_de_la_veille(navigateur):
    """La veille lit la dernière bougie : elle doit dire ce que dit le navigateur."""
    cas, js = navigateur
    hist = {"j": _jours(), "s": _semaines()}
    vus = set()
    for (ident, s), nav in list(zip(cas, js["rendu"]))[-80:]:
        regles = _regles(s)
        h = S.preparer(hist[s["bougie"]], regles, A.symbole(ident))
        for fin in (nav["n"], nav["n"] - 3):
            sig = S.signal_du_jour(h.iloc[:fin], regles)
            assert sig["reunies"] == (fin - 1 in nav["signaux"]), (ident, s)
            vus.add(sig["reunies"])
    assert vus == {True, False}


@pytest.mark.parametrize("o", ORIGINES, ids=lambda o: f"{o['monde']}-{o['bougie']}-{o['nom'][:18]}")
def test_aller_retour_sans_rien_perdre(o):
    """origine, règles, origine : le même objet. Sans Node."""
    lue, ignores = S.lire_origine(o)
    assert ignores == [] and lue == {**o, "veille": False}
    regles = S.vers_regles(lue)
    assert regles.pop("ignores") == []
    refaite, ecarts = S.vers_origine(regles)
    assert refaite == lue and ecarts == []
    # les règles, relues depuis la base, ne bougent plus
    relues = S.normaliser(json.loads(json.dumps(regles)))
    assert relues.pop("ignores") == [] and relues == regles
    assert S.surveillable(regles)[0] == (o["bougie"] in "js")
