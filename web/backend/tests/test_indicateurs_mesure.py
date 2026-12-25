"""
Les indicateurs contre des formules écrites à part, bougie par bougie, sans
pandas : le serveur, puis le navigateur sur les mêmes bougies. Sans réseau.

Ce que ces essais gardent a été faux un jour : l'amorce de Wilder sur une
série courte, une clôture hors de la bougie, une bougie sans prix, des niveaux
arrondis à deux décimales, un volume lu la veille marché fermé.
"""
import json
import shutil
import subprocess
from pathlib import Path

import numpy as np
import pandas as pd
import pytest

from api.routes._indicators import adx_wilder, atr_wilder, rsi_wilder, true_range
from api.routes._scoring import compute_score

FACADE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "facade"


def cours(n=300, graine=3, prix=100.0):
    r = np.random.default_rng(graine)
    c = prix * np.exp(np.cumsum(r.normal(0, .015, n)))
    o = np.r_[prix, c[:-1]] * (1 + r.normal(0, .004, n))
    h = np.maximum(o, c) * (1 + abs(r.normal(0, .006, n)))
    l = np.minimum(o, c) * (1 - abs(r.normal(0, .006, n)))
    return pd.DataFrame({"Open": o, "High": h, "Low": l, "Close": c, "Volume": r.integers(1e5, 9e5, n).astype(float)},
                        index=pd.bdate_range("2024-01-02", periods=n))


def lisse(x, n):
    m = sum(x[:n]) / n
    for v in x[n:]:
        m = (m * (n - 1) + v) / n
    return m


def ref_rsi(c, n=14):
    d = [b - a for a, b in zip(c, c[1:])]
    g, p = lisse([max(x, 0) for x in d], n), lisse([max(-x, 0) for x in d], n)
    return 100.0 if p == 0 else 100 - 100 / (1 + g / p)


def ref_atr(h, l, c, n=14):
    return lisse([max(h[i], c[i], c[i - 1]) - min(l[i], c[i], c[i - 1]) for i in range(1, len(c))], n)


def ref_adx(h, l, c, n=14):
    tr, plus, moins = [], [], []
    for i in range(1, len(c)):
        a, b = h[i] - h[i - 1], l[i - 1] - l[i]
        tr.append(max(h[i], c[i - 1]) - min(l[i], c[i - 1]))
        plus.append(a if a > b and a > 0 else 0)
        moins.append(b if b > a and b > 0 else 0)
    dx = []
    for k in range(n, len(tr) + 1):
        t, p, m = lisse(tr[:k], n), lisse(plus[:k], n), lisse(moins[:k], n)
        dx.append(100 * abs(p - m) / (p + m))
    return lisse(dx, n)


@pytest.mark.parametrize("n", [40, 60, 300])
def test_wilder_juste_meme_sur_une_serie_courte(n):
    d = cours(n)
    h, l, c = (list(d[k]) for k in ("High", "Low", "Close"))
    assert rsi_wilder(d.Close).iloc[-1] == pytest.approx(ref_rsi(c), abs=1e-8)
    assert atr_wilder(d.High, d.Low, d.Close).iloc[-1] == pytest.approx(ref_atr(h, l, c), rel=1e-9)
    assert adx_wilder(d.High, d.Low, d.Close)[0] == pytest.approx(ref_adx(h, l, c), abs=1e-6)


def test_une_cloture_hors_de_la_bougie_compte():
    d = cours(60)
    d.iloc[-1, d.columns.get_loc("Close")] = d.High.iloc[-1] * 1.05
    tr = true_range(d.High, d.Low, d.Close).iloc[-1]
    assert tr == pytest.approx(d.Close.iloc[-1] - min(d.Low.iloc[-1], d.Close.iloc[-2]))


def test_une_bougie_sans_prix_ne_change_rien():
    d = cours(300)
    vide = pd.DataFrame({"Open": np.nan, "High": np.nan, "Low": np.nan, "Close": np.nan, "Volume": 5e5},
                        index=[d.index[-1] + pd.Timedelta(days=1)])
    e, prix = pd.concat([d, vide]), float(d.Close.iloc[-1])
    a, b = (compute_score(x.High, x.Low, x.Close, x.Volume, current_price=prix, partial_last=p)
            for x, p in ((d, False), (e, True)))
    for k in ("final_score", "volume_score", "technical_score", "bb_percent_b", "current_cmf"):
        assert a[k] == b[k], k


def test_les_bandes_et_les_niveaux():
    d = cours(120, prix=1.08)
    S = compute_score(d.High, d.Low, d.Close, d.Volume)
    c = list(d.Close)[-20:]
    m = sum(c) / 20
    s = (sum((x - m) ** 2 for x in c) / 20) ** .5
    assert S["bb_percent_b"] == pytest.approx((c[-1] - (m - 2 * s)) / (4 * s) * 100, abs=.06)
    # deux décimales ne disent rien d'une paire de devises
    assert S["fibonacci"]["high"] == pytest.approx(float(d.High.tail(60).max()), abs=1e-3)


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_le_navigateur_lit_les_memes_chiffres():
    d = cours(300, 8)
    S = {"o": list(d.Open), "h": list(d.High), "l": list(d.Low), "c": list(d.Close), "v": list(d.Volume)}
    code = """
import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { join } from 'node:path';
const S = JSON.parse(readFileSync(0, 'utf8')), M = await import(pathToFileURL(join(process.argv[1], 'espace/moteur.js')));
const n = S.c.length; M.brancher('al', { ...S, t: S.c.map((_, i) => (19000 + i) * 864e5), n }); const f = (t) => t[t.length - 1], z = M.ind.bandes('al', 'j');
process.stdout.write(JSON.stringify({ rsi: f(M.ind.rsi('al', 'j')), haut: f(z.h), bas: f(z.b), m50: f(M.ind.moyenne('al', 50, 'j')) }));"""
    r = subprocess.run(["node", "--input-type=module", "-e", code, str(FACADE)], input=json.dumps(S),
                       capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-600:]
    v, c = json.loads(r.stdout), list(d.Close)
    m = sum(c[-20:]) / 20
    e = (sum((x - m) ** 2 for x in c[-20:]) / 20) ** .5
    assert v["rsi"] == pytest.approx(ref_rsi(c), abs=1e-6)
    assert (v["haut"], v["bas"]) == pytest.approx((m + 2 * e, m - 2 * e), rel=1e-9)
    assert v["m50"] == pytest.approx(sum(c[-50:]) / 50, rel=1e-9)
