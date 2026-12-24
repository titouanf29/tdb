"""« Remonter le temps » : vingt ans de cours, une écriture serrée que la page sait relire."""
import asyncio
import io
import json
import math
import random
import shutil
import subprocess
import time
import zipfile
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import temps

client = TestClient(app)
PASSE_JS = Path(__file__).resolve().parents[2] / "frontend/src/facade/espace/passe.js"


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


@pytest.fixture(scope="module")
def compte():
    n = int(time.time() * 1000)
    r = client.post("/api/auth/register", headers=_ip(), json={
        "email": f"temps.{n}@example.com", "password": "Bonjour2026", "first_name": "Zoé",
        "username": f"temps{n % 10**7}"})
    assert r.status_code == 201, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def deplier(d):
    """La fonction `deplier` de la façade (espace/passe.js), ligne pour ligne."""
    signes = "".join(chr(i) for i in range(35, 127) if chr(i) not in "'\\")
    rang = {c: i for i, c in enumerate(signes)}
    trous, s = set(), 0
    for x in d["trous"]:
        s += x
        trous.add(s)
    p, k, avant, u, e, out = d["p"], 0, 0, 1, 0, []

    def lire_un():
        nonlocal k
        v, m = 0, 1
        while True:
            r = rang[p[k]]
            k += 1
            if r < 45:
                return v + r * m
            v += (r - 45) * m
            m *= 45

    def zag(v):
        return -(v + 1) // 2 if v & 1 else v // 2
    j0, j, i = date.fromisoformat(d["de"]), 0, 0
    while k < len(p):
        jour = j0 + timedelta(days=j)
        if (d["tous"] or jour.weekday() < 5) and j not in trous:
            if e < len(d["ech"]) and d["ech"][e][0] == i:
                v = d["ech"][e][1]
                e += 1
                avant, u = math.floor(avant * u / v + .5), v
            c = avant + zag(lire_un())
            o = avant + zag(lire_un())
            h = max(o, c) + lire_un()
            b = min(o, c) - lire_un()
            out.append((jour, *(round(x * u, 4) for x in (o, h, b, c))))
            avant, i = c, i + 1
        j += 1
    return out


def marche(n=900, depart=20.0, debut=date(2006, 1, 2), tous=False, graine=1):
    """Un marché inventé, avec ses jours fériés, qui monte assez pour changer d'unité."""
    r, out, jour, c = random.Random(graine), [], debut, depart
    while len(out) < n:
        if (tous or jour.weekday() < 5) and (not out or r.random() > .03):
            o = c * (1 + r.gauss(0, .004))
            c = c * (1 + r.gauss(.0009, .015))
            out.append((jour, o, max(o, c) * (1 + r.random() * .01), min(o, c) * (1 - r.random() * .01), c))
        jour += timedelta(days=1)
    return out


@pytest.fixture
def jeu(monkeypatch, tmp_path):
    """Un dossier neuf, et une source que le test remplit."""
    etat = {"lignes": marche(), "appels": 0, "lent": 0.0}

    def lignes(ident):
        etat["appels"] += 1
        time.sleep(etat["lent"])
        if isinstance(etat["lignes"], Exception):
            raise etat["lignes"]
        return etat["lignes"]
    monkeypatch.setenv("DONNEES_DIR", str(tmp_path))
    monkeypatch.setattr(temps, "lignes", lignes)
    for d in ("_memoire", "_essais", "_en_cours"):
        monkeypatch.setattr(temps, d, {})
    etat["dossier"] = tmp_path / "temps"
    return etat


def _demander(h, ident="or"):
    return client.get(f"/api/temps/{ident}", headers={**h, **_ip()})


# ── L'écriture ───────────────────────────────────────────────────────────────


@pytest.mark.parametrize("ident, depart", [("or", 640.0), ("btc", 460.0), ("cac", 4700.0), ("aapl", 2.5), ("eurusd", 1.18)])
def test_ce_qui_est_ecrit_se_relit(ident, depart):
    unites, tous = temps.PASSES[ident][2], ident == "btc"
    l = marche(2500, depart, tous=tous, graine=len(ident))
    lu = deplier(temps.ecrire(l, unites, tous))
    assert [x[0] for x in lu] == [x[0] for x in l]
    pire = max(v for _, v in unites)
    for (_, *vrai), (_, *relu) in zip(l, lu):
        assert all(abs(a - b) <= pire * .51 for a, b in zip(vrai, relu))
        o, h, b, c = relu
        assert h >= max(o, c) and b <= min(o, c)


def test_le_changement_d_unite_ne_decale_pas_la_suite():
    """29,99449 s'écrit 29,994 puis se relit 29,99, et 29,9945 aussi : l'écart suivant part de la même valeur."""
    j = [date(2026, 12, d) for d in (1, 2, 3, 4)]
    for c in (29.99449, 29.9945, 29.9949, 29.99551):
        l = [(j[0], c, c, c, c), *((x, 31.0, 31.0, 31.0, 31.0) for x in j[1:])]
        d = temps.ecrire(l, temps.PASSES["aapl"][2], False)
        assert d["ech"] == [[0, .001], [1, .01]]
        assert [x[4] for x in deplier(d)][1:] == [31.0, 31.0, 31.0]


def test_la_page_lit_la_meme_chose(jeu):
    """Le vrai `deplier` de la façade, s'il y a Node pour le faire tourner."""
    if not shutil.which("node") or not PASSE_JS.exists():
        pytest.skip("Node ou la façade absents")
    js = PASSE_JS.read_text("utf8")
    if "const SIGNES" not in js or "export function deplier" not in js:
        pytest.skip("la façade a changé de forme")
    signes = js[js.index("const SIGNES"):].split("\n", 1)[0]
    corps = js[js.index("export function deplier"):]
    corps = corps[:corps.index("\n}\n") + 2].replace("export ", "")
    objet = temps.ecrire(jeu["lignes"], temps.PASSES["aapl"][2], False)
    code = (f"{signes}\n{corps}\nconst d = JSON.parse(require('fs').readFileSync(0, 'utf8'));"
            "const S = deplier(d); console.log(JSON.stringify(S.t.map((t, i) => [t, S.o[i], S.h[i], S.l[i], S.c[i]])));")
    r = subprocess.run(["node", "-e", code], input=json.dumps(objet), capture_output=True, text=True, timeout=30)
    assert r.returncode == 0, r.stderr
    attendu = [[int(datetime(j.year, j.month, j.day, tzinfo=timezone.utc).timestamp() * 1000), *x]
               for j, *x in deplier(objet)]
    assert json.loads(r.stdout) == attendu


# ── Les sources ──────────────────────────────────────────────────────────────


def test_lire_yahoo(monkeypatch):
    j = [int(datetime(2026, 12, d, 5, tzinfo=timezone.utc).timestamp()) for d in (1, 2, 3)]
    j.append(int(time.time()))
    vus = []

    def faux(url):
        vus.append(url)
        return json.dumps({"chart": {"result": [{"timestamp": j, "indicators": {"quote": [{
            "open": [10, None, 10, 1], "high": [12, 1, 10.5, 1], "low": [9, 1, 10.2, 1], "close": [11, 1, 13, 1]}]}}]}}).encode()
    monkeypatch.setattr(temps, "_telecharger", faux)
    # Le jour sans prix et celui qui n'est pas fini sont écartés ; la clôture tient dans la bougie.
    assert temps.lignes("cac") == [(date(2026, 12, 1), 10, 12, 9, 11), (date(2026, 12, 3), 10, 13, 10, 13)]
    assert "%5EFCHI?" in vus[0]


def test_lire_la_banque_centrale(monkeypatch):
    f = io.BytesIO()
    with zipfile.ZipFile(f, "w") as z:
        z.writestr("eurofxref-hist.csv", "Date,USD,JPY,\n2026-12-03,1.07,170,\n2026-12-02,N/A,170,\n2026-12-01,1.05,170,\n2005-12-30,1.18,139,\n")
    monkeypatch.setattr(temps, "_telecharger", lambda url: f.getvalue())
    assert temps.lignes("eurusd") == [(date(2026, 12, 1), 1.05, 1.05, 1.05, 1.05), (date(2026, 12, 3), 1.05, 1.07, 1.05, 1.07)]


# ── La route ─────────────────────────────────────────────────────────────────


def test_il_faut_un_compte_et_un_marche_du_jeu(jeu, compte):
    assert client.get("/api/temps/or", headers=_ip()).status_code == 401
    for inconnu in ("tsla", "OR", "..%2f..%2fetc"):
        assert _demander(compte, inconnu).status_code == 404
    assert jeu["appels"] == 0


def test_la_reponse_est_l_objet_que_la_page_deplie(jeu, compte):
    r = _demander(compte)
    assert r.status_code == 200 and set(r.json()) == {"de", "tous", "trous", "ech", "p"}
    assert [x[0] for x in deplier(r.json())] == [x[0] for x in jeu["lignes"]]
    assert _demander(compte).json() == r.json() and jeu["appels"] == 1


def test_apres_un_redemarrage_la_copie_du_disque_sert(jeu, compte):
    un = _demander(compte).json()
    temps._memoire.clear()
    jeu["lignes"] = OSError("coupé")
    assert _demander(compte).json() == un and jeu["appels"] == 1


def test_la_copie_d_hier_est_servie_puis_refaite(jeu, compte, monkeypatch):
    un = _demander(compte).json()
    monkeypatch.setattr(temps, "_aujourdhui", lambda: "2099-01-01")
    temps._essais.clear()
    jeu["lignes"] = marche(901)

    async def passer():
        copie = await temps._copie("or")
        assert copie["fait_le"] != temps._aujourdhui()
        await temps.tour()
    asyncio.run(passer())
    deux = _demander(compte).json()
    assert deux != un and len(deplier(deux)) == 901
    assert json.loads((jeu["dossier"] / "or.json").read_text())["fait_le"] == "2099-01-01"
    assert not list(jeu["dossier"].glob("*.essai"))


def test_la_source_se_tait_la_derniere_copie_reste(jeu, compte, monkeypatch):
    un = _demander(compte).json()
    monkeypatch.setattr(temps, "_aujourdhui", lambda: "2099-01-01")
    # Muette, vide, ou tronquée : aucune des trois ne remplace vingt ans de cours.
    for reponse in (OSError("coupé"), [], marche(300)):
        temps._essais.clear()
        jeu["lignes"] = reponse
        asyncio.run(temps.tour())
        assert _demander(compte).json() == un


def test_sans_copie_une_phrase_claire(jeu, compte):
    jeu["lignes"] = OSError("coupé")
    r = _demander(compte)
    assert r.status_code == 503 and r.json()["detail"].startswith("Les prix du passé n'arrivent pas")
    # Et la source n'est pas harcelée.
    n = jeu["appels"]
    assert _demander(compte).status_code == 503 and jeu["appels"] == n


def test_une_copie_abimee_est_refaite(jeu, compte):
    jeu["dossier"].mkdir(parents=True)
    (jeu["dossier"] / "or.json").write_text('{"fait_le": "2026-')
    assert _demander(compte).status_code == 200 and jeu["appels"] == 1


def test_un_disque_en_lecture_seule_n_empeche_pas_de_jouer(jeu, compte, monkeypatch, tmp_path):
    (tmp_path / "bouche").write_text("")
    monkeypatch.setenv("DONNEES_DIR", str(tmp_path / "bouche"))
    assert _demander(compte).status_code == 200


def test_dix_parties_un_seul_telechargement(jeu):
    jeu["lent"] = .1

    async def ensemble():
        return await asyncio.gather(*[asyncio.shield(temps._lancer("or")) for _ in range(10)])
    assert len(asyncio.run(ensemble())) == 10 and jeu["appels"] == 1
