"""Le dossier de la visite et celui du serveur : les mêmes bougies donnent les mêmes chiffres.

Chez soi, le dossier vient du serveur (services/dossier_actif.py). Dans la
visite, dont les prix sont des exemples, le navigateur le refait
(espace/dossier.js). Un visiteur qui ouvre un compte ne doit pas voir deux
méthodes.
"""
import json
import random
import subprocess

import pytest

from api.services import dossier_actif as D
from .test_strategie_croisee import FACADE, ICI, _node_convient
from .test_tableau import serie


def _proche(a, b, ou):
    """Le même arbre, les mêmes mots, et les mêmes nombres à la dernière décimale près."""
    if isinstance(b, dict):
        assert a.keys() == b.keys(), (ou, a, b)
        for k in b:
            _proche(a[k], b[k], f"{ou}.{k}")
    elif isinstance(b, list):
        assert len(a) == len(b), (ou, a, b)
        for i, (x, y) in enumerate(zip(a, b)):
            _proche(x, y, f"{ou}[{i}]")
    elif isinstance(b, float) and a is not None:
        assert a == pytest.approx(b, rel=1e-5, abs=2e-4), ou
    else:
        assert a == b, ou


def test_le_meme_dossier_que_le_serveur():
    if not (FACADE / "espace" / "dossier.js").exists() or not _node_convient():
        pytest.skip("la façade ou Node manque")
    g, cas = random.Random(4), []
    for k, (monde, classe, n) in enumerate([
            ("usa", "action", 2520), ("usa", "action", 700), ("europe", "action", 1300), ("crypto", "crypto", 1500),
            ("devises", "devise", 2520), ("europe", "indice", 460), ("or", "matiere", 2000), ("usa", "action", 230),
            ("usa", "action", 61), ("asie", "action", 34), ("europe", "action", 2520), ("crypto", "crypto", 2600)]):
        b = serie(n, 300 + k, 5e6, g.choice([1.1, 40.0, 4000.0]))
        cas.append({"monde": monde, "classe": classe, "enCours": bool(k % 2), "b": b,
                    "autre": serie(g.choice([n, 300, 2520]), 700 + k) if classe != "devise" else None})
    r = subprocess.run(["node", "--no-warnings", str(ICI / "dossier.mjs"), str(FACADE)], input=json.dumps(cas),
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr[-2000:]
    for i, (x, nav) in enumerate(zip(cas, json.loads(r.stdout), strict=True)):
        ici = D.calculer(x["b"], {"monde": x["monde"], "classe": x["classe"]}, x["autre"], x["enCours"])
        _proche(nav, json.loads(json.dumps(ici)), f"cas {i}")
