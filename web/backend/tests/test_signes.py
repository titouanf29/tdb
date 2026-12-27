"""Les douze signes : le même score sur la fiche, dans les listes et dans la visite, et rien d'inventé."""
import json
import random
import subprocess

import pytest

from api.services import signes as G
from .test_strategie_croisee import FACADE, ICI, _node_convient
from .test_tableau import serie


def penche(b, pente):
    """La même série, tirée vers le haut ou vers le bas."""
    for i in range(len(b["c"])):
        m = (1 + pente) ** i
        for x in "ohlc":
            b[x][i] *= m
    return b


def des_cas(n=90):
    g, cas = random.Random(12), []
    for k in range(n):
        monde, classe = g.choice([("usa", "action"), ("europe", "action"), ("crypto", "crypto"), ("devises", "devise"),
                                  ("europe", "indice"), ("or", "matiere"), ("asie", "action"), ("usa", "fonds")])
        b = penche(serie(g.choice([59, 60, 75, 140, 210, 262, 275, 700, 2500]), 500 + k, g.choice([5e6, 5e6, 5e6, 0]),
                         g.choice([.4, 12.0, 40_000.0])), g.choice([0, 0, .001, -.001, .003, -.003]))
        autre = penche(serie(g.choice([20, 275, 2500]), 900 + k), g.choice([0, .001, -.001])) if g.random() < .7 else None
        cas.append({"monde": monde, "classe": classe, "finies": len(b["c"]) - g.randint(0, 1), "b": b, "autre": autre})
    return cas


def test_les_memes_signes_que_la_facade():
    if not (FACADE / "espace" / "signes.js").exists() or not _node_convient():
        pytest.skip("la façade ou Node manque")
    cas = des_cas()
    r = subprocess.run(["node", "--no-warnings", str(ICI / "signes.mjs"), str(FACADE)], input=json.dumps(cas),
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr[-2000:]
    vus = set()
    for i, (x, nav) in enumerate(zip(cas, json.loads(r.stdout), strict=True)):
        ici = G.lire(x["b"], x["monde"], x["classe"], x["autre"], x["finies"])
        if ici is None:
            assert nav is None, i
            continue
        assert nav["signes"] == ici["signes"], (i, nav, ici)
        assert nav["valeurs"] == pytest.approx(ici["valeurs"], abs=2e-4, rel=1e-6), i
        assert nav["score"] == G.score(ici["signes"]), i
        vus.add(nav["score"])
    # l'essai ne vaut que s'il a vu de tout : des scores hauts, bas, du milieu, et des actifs sans score
    assert None in vus and len(vus) > 12 and min(vus - {None}) < 20 and max(vus - {None}) > 80


def test_treize_mois_suffisent():
    """La fiche lit dix ans, le tableau treize mois : le score doit être le même."""
    for k, x in enumerate(des_cas(60)):
        b, n = x["b"], len(x["b"]["c"])
        if n < 700:
            continue
        court = {c: b[c][-(400 if x["monde"] == "crypto" else 280):] for c in "tohlcv"}
        lu = G.lire(b, x["monde"], x["classe"], x["autre"], x["finies"])
        assert lu["signes"] == G.lire(court, x["monde"], x["classe"], x["autre"], len(court["c"]) - (n - x["finies"]))["signes"], k


def test_le_score_se_compte():
    assert G.score("+" * 12) == 100 and G.score("-" * 12) == 0 and G.score("0" * 12) == 50
    assert G.score("+++------+++") == 50
    # trois signes d'écart sur douze : la même distance de part et d'autre
    assert (G.score("+++000000000"), G.score("---000000000")) == (63, 37)
    # ce que l'on ne sait pas ne compte pas, ni pour ni contre ; et trop d'inconnues, pas de score
    assert G.score("+" * 8 + "....") == 100 and G.score("+" * 7 + ".....") is None and G.score(None) is None


def test_ce_que_l_on_ne_sait_pas():
    b = penche(serie(275, 3), .002)
    devise = G.lire(b, "devises", "devise")
    assert devise["signes"][G.CLES.index("volume")] == "." and devise["signes"][G.CLES.index("force")] == "."
    assert "volume" not in devise["valeurs"] and len(devise["signes"]) == 12
    # sans volume publié, on ne dit rien du volume ; avec trop peu de jours, rien du tout
    assert G.lire({**b, "v": [0] * 275}, "usa", "action")["signes"][G.CLES.index("volume")] == "."
    assert G.lire({k: v[-59:] for k, v in b.items()}, "usa", "action") is None
    # une vraie tendance se voit
    assert G.score(G.lire(b, "usa", "action", penche(serie(275, 4), 0))["signes"]) >= 75
