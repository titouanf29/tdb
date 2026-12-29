"""
Le dossier d'analyse d'un actif : ses calculs contre des comptes refaits à part,
sa route, puis ce que la page en dit à chaque profil. Sans réseau.

Ce que ces essais gardent a été faux un jour : une séance finie dite « en
cours », un mois de 21 bougies d'un côté et 22 de l'autre, un prix du moment
oublié d'un des deux côtés, une note dont les parts ne font pas la note.
"""
import asyncio
import json
import shutil
import subprocess
from datetime import datetime, timezone
from pathlib import Path

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from api.routes import fiche_analyse as F
from api.routes.auth import get_current_user
from api.services import dossier_actif as D

FACADE = Path(__file__).resolve().parents[2] / "frontend" / "src" / "facade"
J = 86_400_000
ACTION = {"symbol": "AI.PA", "nom": "Air Liquide", "classe": "action", "monde": "europe", "place": "Paris", "devise": "EUR"}
CRYPTO = {"symbol": "ETH-USD", "nom": "Ethereum", "classe": "crypto", "monde": "crypto", "place": "", "devise": "USD"}


def bougies(n=900, graine=5, prix=100.0, pas=.015, crypto=False):
    r = np.random.default_rng(graine)
    c = prix * np.exp(np.cumsum(r.normal(0, pas, n)))
    o = np.r_[prix, c[:-1]] * (1 + r.normal(0, .003, n))
    h, l = np.maximum(o, c) * (1 + abs(r.normal(0, .005, n))), np.minimum(o, c) * (1 - abs(r.normal(0, .005, n)))
    jours = pd.date_range("2022-01-03", periods=n) if crypto else pd.bdate_range("2022-01-03", periods=n)
    t = [int(x.timestamp() * 1000) for x in jours]
    return {"t": t, "o": list(o), "h": list(h), "l": list(l), "c": list(c), "v": list(r.integers(1e5, 9e5, n).astype(float))}


def droite(valeurs):
    """Une série dont chaque bougie est un point : tout s'y calcule de tête."""
    v = [float(x) for x in valeurs]
    t = [int(x.timestamp() * 1000) for x in pd.bdate_range("2022-01-03", periods=len(v))]
    return {"t": t, "o": v, "h": v, "l": v, "c": v, "v": [1000.0] * len(v)}


# ── les calculs ──────────────────────────────────────────────────────────────

def depart(b, mois=0, jours=0):
    """Le rang de la dernière clôture à la même date, `mois` ou `jours` plus tôt, cherché à la main."""
    dates = [pd.Timestamp(t, unit="ms") for t in b["t"]]
    cible = dates[-1] - pd.DateOffset(months=mois, days=jours)
    return max(i for i, x in enumerate(dates) if x <= cible)


@pytest.mark.parametrize("fiche, crypto", [(ACTION, False), (CRYPTO, True)])
def test_les_fenetres(fiche, crypto):
    b = bougies(crypto=crypto)
    d, c = D.calculer(b, fiche), b["c"]
    for nom, de in (("semaine", depart(b, jours=7)), ("mois", depart(b, 1)), ("an", depart(b, 12))):
        attendu = (c[-1] / c[de] - 1) * 100
        assert d["horizons"][nom]["variation"] == pytest.approx(attendu, abs=6e-5)   # la page arrondit, pas nous
        assert d["performances"][nom] == d["horizons"][nom]["variation"]
    assert d["annee"]["haut"] == pytest.approx(max(b["h"][de + 1:]), abs=1e-5)
    assert d["annee"]["bas"] == pytest.approx(min(b["l"][de + 1:]), abs=1e-5)
    assert d["temps"][0]["moyennes"]["50"]["prix"] == pytest.approx(sum(c[-50:]) / 50, abs=1e-5)


def test_le_sens_se_mesure_en_jours_ordinaires():
    assert D.sens_de(1.0, 22, 22, 1.0) == "plat" and D.sens_de(1.2, 22, 22, 1.0) == "hausse"
    assert D.sens_de(-1.2, 22, 22, 1.0) == "baisse" and D.sens_de(None, 22, 22, 1.0) is None
    # quatre fois plus long, deux fois plus large
    assert D.sens_de(2.1, 88, 22, 1.0) == "plat" and D.sens_de(2.3, 88, 22, 1.0) == "hausse"


def test_un_an_a_moins_quinze_pour_cent_n_est_jamais_plat():
    b = droite(np.linspace(100, 85, 270))
    c, t, r = np.array(b["c"]), np.array(b["t"]), D.rythme("europe")
    assert D.sens_de(D._entre(c, depart(b, 12)), 252, 22, 6.0) == "plat"          # agité comme le gaz
    assert D.horizons(c, t, r, 6.0)["an"]["sens"] == "baisse"


def test_le_prix_du_moment_se_pose_comme_dans_le_navigateur():
    b = bougies(60)
    haut, bas, t = b["h"][-1], b["l"][-1], b["t"][-1]
    x, point = D.avec_prix(b, haut * 1.1, t)
    assert (point, x["c"][-1], x["h"][-1], x["l"][-1], len(x["t"])) == (False, haut * 1.1, haut * 1.1, bas, 60)
    x, point = D.avec_prix(b, 50.0, t + J)
    assert (point, x["c"][-1], x["v"][-1], len(x["t"]), len(x["v"])) == (True, 50.0, 0, 61, 61)
    assert D.avec_prix(b, None, t) == (b, False) and D.avec_prix(b, 50.0, t - J)[0]["c"] == b["c"]
    # La source dit déjà le plus haut, le plus bas et le volume de la séance : la bougie gardée une demi-heure les prend.
    vue = {"o": bas, "h": haut * 1.2, "l": bas * .9, "v": 10**9}
    x, point = D.avec_prix(b, haut, t, vue)
    assert (point, x["c"][-1], x["h"][-1], x["l"][-1], x["v"][-1]) == (False, haut, haut * 1.2, bas * .9, 10**9)
    assert D.avec_prix(b, haut, t, {**vue, "h": haut, "l": bas, "v": 1})[0]["v"][-1] == b["v"][-1]   # jamais moins que ce que l'on savait
    x, point = D.avec_prix(b, haut, t + J, vue)                        # la bougie du jour n'est pas encore là : la voici, entière
    assert (point, [x[k][-1] for k in "ohlcv"], len(x["t"])) == (False, [bas, haut * 1.2, bas * .9, haut, 10**9], 61)
    assert len(b["t"]) == 60 and b["h"][-1] == haut                    # l'original est au cache : on n'y touche pas


def test_une_seance_d_un_seul_prix_ne_dit_pas_encore_ce_qu_elle_a_parcouru():
    """À 9 h 01, la bougie du jour n'est qu'un point : 0 % d'amplitude se lirait « une journée très calme »."""
    b = bougies()
    for prix in (b["c"][-1], b["c"][-1] * 1.004):
        x, _ = D.avec_prix(b, prix, b["t"][-1] + J)
        a = D.calculer(x, ACTION, en_cours=True)["agitation"]
        assert a["aujourdhui"] is None and a["ordinaire"] > 0 and a["rang"] is not None
    # Dès que la source donne un plus haut et un plus bas, on compte, saut de l'ouverture compris.
    p = b["c"][-1]
    x, _ = D.avec_prix(b, p * 1.02, b["t"][-1] + J, {"o": p * 1.01, "h": p * 1.03, "l": p * 1.005, "v": 1e5})
    assert D.calculer(x, ACTION, en_cours=True)["agitation"]["aujourdhui"] == pytest.approx(3, abs=.01)


def test_une_seance_en_cours_ne_compte_pas_dans_le_volume():
    b = bougies()
    b["v"][-1], b["v"][-2] = 10.0, 3e6
    moyenne = sum(b["v"][-22:-2]) / 20
    assert D.calculer(b, ACTION, en_cours=True)["volume"]["fois"] == pytest.approx(3e6 / moyenne, abs=.006)
    assert D.calculer(b, ACTION)["volume"]["fois"] == 0
    assert D.calculer(b, {**ACTION, "classe": "indice"})["volume"] is None


def test_les_niveaux_sont_des_prix_touches_deux_fois():
    b = bougies(500, 9)
    d = D.calculer(b, ACTION)
    assert d["niveaux"], "la série d'essai doit en avoir"
    for x in d["niveaux"]:
        assert x["touches"] >= 2 and x["jours"] <= 15 and 0 <= x["hauts"] <= x["touches"]
        assert (x["prix"] > d["prix"]) == (x["cote"] == "dessus") == (x["ecart"] > 0)
        assert min(b["l"][-252:]) <= x["prix"] <= max(b["h"][-252:])
    assert [x["prix"] for x in d["niveaux"]] == sorted((x["prix"] for x in d["niveaux"]), reverse=True)
    assert D.calculer(droite(np.linspace(50, 100, 300)), ACTION)["niveaux"] == []


def test_deja_vu_refait_a_la_main():
    b = bougies(2400, 11)
    p, c, n = D.calculer(b, ACTION)["passe"], np.array(b["c"]), 22
    ord_ = D.ordinaires(D._serie(b))

    def situation(i):
        v = (c[i] / c[depart({"t": b["t"][:i + 1]}, 1)] - 1) * 100
        return c[i] >= c[i - 199:i + 1].mean(), "plat" if abs(v) < 1.1 * ord_[i] else v > 0

    cas, dernier = [], -n
    for i in range(200, len(c) - n):
        if situation(i) == situation(len(c) - 1) and i - dernier >= n:
            cas.append(c[i + n] / c[i] - 1)
            dernier = i
    assert p["cas"] == len(cas) and p["assez"] == (len(cas) >= 30)
    if p["assez"]:
        assert p["hausse"] == round(np.mean(np.array(cas) > 0) * 100)
        assert p["milieu"] == pytest.approx(np.median(cas) * 100, abs=.06)


def test_trop_peu_de_cas_ne_donne_aucun_pourcentage():
    p = D.calculer(bougies(600), ACTION)["passe"]
    assert p["assez"] is False and "hausse" not in p
    assert D.calculer(bougies(300), ACTION)["passe"] == {"raison": "court"}


def test_la_force_se_lit_entre_les_memes_dates():
    a, b = bougies(400, 1), bougies(400, 2)
    f = D.calculer(a, ACTION, b)["force"]["an"]
    de = depart(a, 12)
    assert f["lui"] == pytest.approx((a["c"][-1] / a["c"][de] - 1) * 100, abs=.006)
    assert f["autre"] == pytest.approx((b["c"][-1] / b["c"][de] - 1) * 100, abs=.006)
    # le repère a manqué dix séances au milieu : les dates commandent, pas les rangs
    troue = {k: v[:-60] + v[-50:] for k, v in b.items()}
    assert D.calculer(a, ACTION, troue)["force"]["an"]["autre"] == f["autre"]
    arrete = {k: v[:-20] for k, v in b.items()}
    assert D.calculer(a, ACTION, arrete)["force"] is None


def test_un_contrat_qui_saute_ne_raconte_pas_son_passe():
    b = bougies(900, 4)
    for i in range(-200, -20, 20):
        b["o"][i] = b["c"][i - 1] * 1.2
        b["h"][i] = max(b["h"][i], b["o"][i])
    d = D.calculer(b, {**ACTION, "classe": "matiere", "monde": "or"})
    assert d["contrat"]["genant"] and d["passe"] == {"raison": "echeances"}


def test_un_prix_nul_ne_casse_rien():
    b = bougies(400)
    b["c"][-253] = b["l"][-253] = 0.0
    json.dumps(D.calculer(b, ACTION), allow_nan=False)
    json.dumps(D.calculer(droite([5.0] * 300), ACTION, droite([7.0] * 300)), allow_nan=False)


# ── la séance, la note, l'entreprise ─────────────────────────────────────────

@pytest.mark.parametrize("symbole, jour, ici, vrai", [
    ("NVDA", "2026-12-22", "2026-12-22T18:00", True), ("NVDA", "2026-12-22", "2026-12-23T03:00", False),
    ("AI.PA", "2026-12-22", "2026-12-22T14:00", True), ("AI.PA", "2026-12-22", "2026-12-22T18:30", False),
    # l'enchère de clôture, puis le quart d'heure de retard de Paris : 18 h
    ("AI.PA", "2026-12-22", "2026-12-22T16:55", True), ("AI.PA", "2026-12-22", "2026-12-22T17:00", False),
    ("NVDA", "2026-12-22", "2026-12-22T21:10", True), ("NVDA", "2026-12-22", "2026-12-22T21:15", False),
    # la veille de Noël, Paris ferme à 14 h ; et ce matin-là, la bougie de la veille est complète
    ("AI.PA", "2026-12-24", "2026-12-24T13:20", True), ("AI.PA", "2026-12-24", "2026-12-24T13:40", False),
    ("AI.PA", "2026-12-23", "2026-12-24T08:05", False),
    ("BTC-USD", "2026-12-22", "2026-12-22T23:30", True), ("BTC-USD", "2026-12-22", "2026-12-23T00:30", False)])
def test_en_cours(symbole, jour, ici, vrai):
    t = int(datetime.fromisoformat(jour).replace(tzinfo=timezone.utc).timestamp() * 1000)
    assert F.en_cours(symbole, t, datetime.fromisoformat(ici).replace(tzinfo=timezone.utc)) is vrai


def test_l_entreprise_sans_comptes_ni_avis():
    assert F.entreprise({}) is None
    e = F.entreprise({"marketCap": 1e9, "currency": "GBp", "trailingPE": -4, "profitMargins": float("nan"), "targetMeanPrice": 12,
                      "recommendationKey": "buy"})
    assert e["devise"] == "GBP" and e["per"] is None and e["marge"] is None and e["ventes"] is None
    assert "buy" not in json.dumps(e) and 12 not in e.values()
    assert F.entreprise({"marketCap": 1e9, "priceToBook": .001})["prix_sur_fonds"] is None


@pytest.mark.parametrize("info, attendu", [
    ({"dividendYield": .31, "dividendRate": 1.08, "currentPrice": 345.67}, .0031),        # Apple : 0,31 %, et non 31 %
    ({"dividendYield": .71, "dividendRate": 1.0, "currentPrice": 141.83}, .0071),
    ({"dividendYield": 1.81, "dividendRate": 3.36, "currentPrice": 186}, .0181),
    ({"dividendYield": .0174, "dividendRate": 3.2, "currentPrice": 184}, .0174),          # l'ancienne unité, déjà en fraction
    ({"dividendYield": 5.5, "dividendRate": .5, "currentPrice": 909}, .055),              # Londres : le prix est en pence, pas le dividende
    ({"dividendYield": 1.03, "trailingAnnualDividendYield": .0077, "regularMarketPrice": 740.23}, .0103),   # un fonds : pas de dividende annoncé
    ({"dividendYield": .31}, .0031), ({"dividendYield": 0}, 0), ({}, None), (None, None), ({"dividendYield": "n/a"}, None), ({"dividendYield": float("nan")}, None),
])
def test_le_dividende_ne_se_lit_jamais_cent_fois_trop_grand(info, attendu):
    from api.routes.analysis import _rendement_fraction
    r = _rendement_fraction(info)
    assert r == attendu if attendu is None else r == pytest.approx(attendu)
    e = F.entreprise({"marketCap": 1e9, **(info or {})})
    assert e["dividende"] == (round(attendu * 100, 2) if attendu else None)


def test_une_reponse_a_moitie_lue_se_redemande(monkeypatch):
    """Le prix sans les comptes : la source a refusé la seconde moitié. On redemande une fois, on ne la garde pas, et elle n'efface pas ce que l'on savait."""
    import time
    import yfinance
    from api.routes import analysis as A
    MOITIE, ENTIERE = {"currentPrice": 10, "marketCap": 1e9, "trailingPE": 12, "currency": "EUR", "shortName": "X", "dividendYield": 1.2}, {"maxAge": 86400, "profitMargins": .1}
    file, demandes = [], []

    class Ticker:
        def __init__(self, s):
            demandes.append(s)
            self.info = file.pop(0)
    monkeypatch.setattr(yfinance, "Ticker", Ticker)
    monkeypatch.setattr(time, "sleep", lambda s: None)
    monkeypatch.setattr(A, "_INFO_CACHE", {})
    heure = [1e6]
    monkeypatch.setattr(time, "monotonic", lambda: heure[0])
    file[:] = [MOITIE, ENTIERE]
    assert A._fetch_ticker_info_sync("X")[1] == ENTIERE and len(demandes) == 2
    assert A._fetch_ticker_info_sync("X")[1] == ENTIERE and len(demandes) == 2      # gardée
    heure[0] += 13 * 3600
    file[:] = [MOITIE, {}]
    assert A._fetch_ticker_info_sync("X")[1] == ENTIERE and len(demandes) == 4      # la panne n'efface rien
    heure[0] += 60
    assert A._fetch_ticker_info_sync("X")[1] == ENTIERE and len(demandes) == 4
    heure[0] += 90
    file[:] = [ENTIERE | {"profitMargins": .2}]
    assert A._fetch_ticker_info_sync("X")[1]["profitMargins"] == .2                 # deux minutes plus tard, on redemande
    file[:] = [MOITIE, MOITIE]
    assert A._fetch_ticker_info_sync("Y")[1] == MOITIE                              # mieux que rien, mais pas pour douze heures
    heure[0] += 130
    file[:] = [ENTIERE]
    assert A._fetch_ticker_info_sync("Y")[1] == ENTIERE


def test_a_quoi_on_compare():
    f = lambda s, classe, place="", monde="usa": F.repere_de({"symbol": s, "classe": classe, "place": place, "monde": monde})   # noqa: E731
    assert f("AI.PA", "action", "Paris", "europe") == "^FCHI" and f("NVDA", "action", "New York") == "^GSPC"
    assert f("ETH-USD", "crypto") == "BTC-USD" and f("BTC-USD", "crypto") == "^GSPC"
    assert f("EURUSD=X", "devise") is None and f("SPY", "fonds", "New York") is None and f("^FCHI", "indice", "Paris", "europe") == "^STOXX50E"
    # un fonds sur le monde entier, coté à Amsterdam, ne se compare pas à l'AEX ; un fonds sur le CAC 40, pas au CAC 40
    assert f("IWDA.AS", "fonds", "Amsterdam", "europe") == "^STOXX50E" and f("CAC.PA", "fonds", "Paris", "europe") is None
    assert f("RYA.IR", "action", "Dublin", "europe") == "^STOXX50E"


# ── la route ─────────────────────────────────────────────────────────────────

@pytest.fixture
def client(monkeypatch):
    from main import app
    F._DOSSIERS.clear()
    monkeypatch.setattr(F.limiter, "enabled", False)
    app.dependency_overrides[get_current_user] = lambda: {"id": 1}
    yield TestClient(app)
    app.dependency_overrides.pop(get_current_user, None)
    F._DOSSIERS.clear()


def test_il_faut_un_compte(client):
    from main import app
    app.dependency_overrides.pop(get_current_user)
    assert client.get("/api/market/fiche/AI.PA").status_code in (401, 403)


def test_la_route_garde_son_dossier(client, monkeypatch):
    appels = []

    async def composer(fiche):
        appels.append(fiche["symbol"])
        return {} if fiche["symbol"] == "MC.PA" else {"symbol": fiche["symbol"], "attend": ["entreprise"] if fiche["symbol"] == "NVDA" else []}

    monkeypatch.setattr(F, "composer", composer)
    assert client.get("/api/market/fiche/ai.pa").json()["symbol"] == "AI.PA"
    assert client.get("/api/market/fiche/AI.PA").status_code == 200 and appels == ["AI.PA"]
    assert client.get("/api/market/fiche/PASUNACTIF").status_code == 404 and appels == ["AI.PA"]
    assert client.get("/api/market/fiche/MC.PA").status_code == 404
    client.get("/api/market/fiche/NVDA")
    reste = {s: F._DOSSIERS[s][0] - F._DOSSIERS["AI.PA"][0] for s in ("NVDA",)}
    assert reste["NVDA"] < -250                                        # incomplet : on repassera vite


def test_deux_personnes_un_seul_calcul(monkeypatch):
    appels = []

    async def composer(fiche):
        appels.append(1)
        await asyncio.sleep(.05)
        return {"symbol": fiche["symbol"], "attend": []}

    monkeypatch.setattr(F, "composer", composer)
    monkeypatch.setattr(F.limiter, "enabled", False)
    F._DOSSIERS.clear()

    async def deux():
        return await asyncio.gather(*(F.get_fiche.__wrapped__(None, "AI.PA", {}) for _ in range(5)))

    assert len({r.body for r in asyncio.run(deux())}) == 1 and appels == [1]
    F._DOSSIERS.clear()


def test_ce_qui_traine_ne_retient_pas_le_dossier(monkeypatch):
    monkeypatch.setattr(F, "PATIENCE", .02)

    async def essai():
        lent = asyncio.ensure_future(asyncio.sleep(.2, "tard"))

        async def casse():
            raise RuntimeError
        a = await F._borne(lent, {})
        b = await F._borne(asyncio.ensure_future(casse()), [])
        return a, b, await lent                                        # il a continué sans nous

    assert asyncio.run(essai()) == (({}, False), ([], True), "tard")


# ── ce que la page en dit ────────────────────────────────────────────────────

DIRE = """
import { readFileSync } from 'node:fs'; import { pathToFileURL } from 'node:url'; import { join } from 'node:path';
const L = await import(pathToFileURL(join(process.argv[1], 'espace/lecture.js'))), l = JSON.parse(readFileSync(0, 'utf8'));
const px = (v) => v.toFixed(2).replace('.', ',') + ' €', argent = (v) => (v / 1e9).toFixed(1).replace('.', ',') + ' Md €';
process.stdout.write(JSON.stringify(l.map((d) => ({ ou: L.ouIlEnEst(d, 'le titre'), agite: L.agite(d), argent: L.enArgent(d), rdv: L.direRendezVous(L.bientot(d)), points: L.points(d, { nom: 'Le titre', px, argent }) }))));"""
RDV = [{"genre": "decision", "titre": "Décision de taux de la Fed", "quand": "2027-01-27", "jours": 33, "heure": "20:00"},
       {"genre": "resultats", "titre": None, "quand": "2027-02-01", "jours": 38, "heure": None, "estime": True}]
INTERDITS = ("undefined", "NaN", "null", "[object", "Infinity", "—", "achetez", "vendez", "conseil", "devrait", "va monter", "va baisser", "signal")


def dossiers():
    out = []
    for g in range(24):
        crypto = g % 4 == 3
        fiche = CRYPTO if crypto else ACTION if g % 4 else {**ACTION, "classe": "matiere", "monde": "or"}
        d = D.calculer(bougies([45, 280, 900, 2500][g // 6], g, [100, .004, 40000][g % 3], [.004, .02, .05][g % 3], crypto), fiche,
                       bougies(2500, 99, crypto=crypto) if g % 5 else None)
        if d["force"]:
            d["force"]["repere"] = {"symbol": "^FCHI", "nom": "CAC 40"}
        d["entreprise"] = [None, F.entreprise({"marketCap": 5e10, "trailingPE": 18.24, "totalRevenue": 2e10, "netIncomeToCommon": 2e9}),
                           F.entreprise({"marketCap": 5e10, "totalRevenue": 2e10, "netIncomeToCommon": -2e9})][g % 3]
        d["rendez_vous"], d["attend"] = [[], RDV[:1], RDV][g % 3], []
        out.append(d)
    return out


@pytest.mark.skipif(shutil.which("node") is None, reason="node absent")
def test_les_phrases_disent_ce_que_dit_le_dossier():
    l = dossiers()
    r = subprocess.run(["node", "--input-type=module", "-e", DIRE, str(FACADE)], input=json.dumps(l), capture_output=True, text=True, timeout=60)
    assert r.returncode == 0, r.stderr[-600:]
    vus = set()
    for d, x in zip(l, json.loads(r.stdout)):
        texte = json.dumps(x, ensure_ascii=False)
        assert not [m for m in INTERDITS if m in texte.replace(": null", "")], texte
        an, mois = d["horizons"]["an"], d["horizons"]["mois"]
        if an and abs(an["variation"]) >= 4:
            assert (" a pris " if an["variation"] > 0 else " a perdu ") in x["ou"]
            assert {"plat": "ça bouge peu", "hausse": "ça monte", "baisse": "ça baisse"}[mois["sens"]] in x["ou"]
        p = {y["id"]: y for y in x["points"]}
        vus |= set(p)
        assert ("passe" in p) == (d["passe"]["raison"] is None)
        if "passe" in p and not d["passe"]["assez"]:
            assert "%" not in p["passe"]["chiffre"] + p["passe"]["dit"]
        if "force" in p and d["force"]["an"]:
            e = d["force"]["an"]["ecart"]
            assert p["force"]["dit"].startswith("Autant" if abs(e) < 1 else "Mieux" if e > 0 else "Moins bien")
        if "niveaux" in p:
            assert ("Support à" in p["niveaux"]["dit"]) == any(n["cote"] == "dessous" for n in d["niveaux"])
        if len(d["rendez_vous"]) == 2:
            assert x["rdv"]["t"].startswith("Vers le 1er février, l’entreprise dira")              # ses résultats d'abord, et la date est une estimation
    assert vus == {"tendance", "volatilite", "niveaux", "force", "passe", "valeur"}
