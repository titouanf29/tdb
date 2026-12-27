"""La note de la visite et celle du serveur : les mêmes bougies donnent le même nombre.

Chez soi, la note vient du serveur (fiche_analyse.note_moteur). Dans la visite,
dont les prix sont des exemples, le navigateur la refait (espace/note.js). Un
visiteur qui ouvre un compte ne doit pas voir deux méthodes.
"""
import json
import random
import subprocess

import pandas as pd
import pytest

from api.routes import fiche_analyse as F
from api.services import dossier_actif as D
from .test_strategie_croisee import FACADE, ICI, _node_convient
from .test_tableau import cadre, serie


@pytest.mark.parametrize("volume", [5e6, 0])
def test_la_meme_note_que_le_serveur(volume):
    if not (FACADE / "espace" / "note.js").exists() or not _node_convient():
        pytest.skip("la façade ou Node manque")
    g, cas = random.Random(27), []
    for k in range(60):
        b = serie(g.choice([90, 180, 230, 420, 700, 900]), 100 + k, volume or 5e6, g.choice([.4, 12.0, 100.0, 40_000.0]))
        # des tendances franches aussi : au hasard pur, la note reste au milieu
        pente = g.choice([0, 0, .0012, -.0012, .003, -.003])
        for i in range(len(b["c"])):
            m = (1 + pente) ** i
            for x in "ohlc":
                b[x][i] *= m
        if not volume:
            b["v"] = [0] * len(b["c"])
        repere = serie(len(b["c"]), 900 + k) if g.random() < .6 else None
        cas.append({"b": b, "repere": repere, "prix": b["c"][-1] * g.choice([1, 1, 1.004, .99]), "enCours": False})
    r = subprocess.run(["node", "--no-warnings", str(ICI / "note.mjs"), str(FACADE)], input=json.dumps(cas),
                       capture_output=True, text=True, timeout=120)
    assert r.returncode == 0, r.stderr[-2000:]
    vues, notes = json.loads(r.stdout), []
    for x, nav in zip(cas, vues, strict=True):
        ici = F.note_moteur(cadre(x["b"]), cadre(x["repere"]) if x["repere"] else None,
                            "^GSPC" if x["repere"] else None, x["prix"])
        assert nav["composantes"] == ici["composantes"], (len(x["b"]["c"]), nav, ici)
        for cle in ("note", "brut", "poids", "etirement", "fond", "marche"):
            assert nav[cle] == ici[cle], (cle, nav, ici)
        assert nav["portes"] == pytest.approx(ici["portes"])
        notes.append(ici["note"])
    # l'essai ne vaut que s'il a vu des notes hautes, basses et moyennes
    assert min(notes) < 35 and max(notes) > 65 and any(45 <= n <= 55 for n in notes)
    assert pd.Series(notes).nunique() > 20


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
