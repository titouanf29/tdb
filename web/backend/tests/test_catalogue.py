"""Le catalogue : tous les actifs, sous leur vrai nom, à leur vraie place, et la recherche qui les trouve."""
import random
import re
from collections import Counter
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import _actifs_ajoutes, market
from api.routes._universe import STABLECOINS

client = TestClient(app)
# Les devises que les écrans proposent, dans la façade.
ECRANS = [Path(__file__).resolve().parents[2] / "frontend/src/facade" / f for f in ("donnees/symboles.js", "espace/reperes.js")]


def _ip():
    return {"X-Forwarded-For": f"10.{random.randint(1, 250)}.{random.randint(1, 250)}.{random.randint(1, 250)}"}


@pytest.fixture(scope="module")
def actifs():
    r = client.get("/api/market/catalogue", headers=_ip())
    assert r.status_code == 200 and "max-age=86400" in r.headers["cache-control"]
    return {a["symbol"]: a for a in r.json()["actifs"]}


def _cherche(q):
    r = client.get("/api/market/search", params={"q": q}, headers=_ip())
    assert r.status_code == 200, r.text
    return r.json()["results"]


def test_chaque_ligne_est_complete(actifs):
    assert len(actifs) > 900
    for a in actifs.values():
        assert set(a) - {"echelle"} == {"symbol", "nom", "classe", "place", "monde", "devise"}
        assert a["classe"] in {"action", "indice", "crypto", "matiere", "devise", "fonds"}
        assert a["monde"] in {"europe", "usa", "asie", "crypto", "or", "devises"}
        assert re.fullmatch(r"[A-Z]{3}", a["devise"]) and a["place"] and market._SYMBOL_RE.match(a["symbol"])
    assert {m for m, n in Counter(a["monde"] for a in actifs.values()).items() if n >= 5} == {
        "europe", "usa", "asie", "crypto", "or", "devises"}


@pytest.mark.parametrize("symbole, attendu", [
    ("AI.PA", ("Air Liquide", "action", "Paris", "europe", "EUR")),
    ("^FCHI", ("CAC 40", "indice", "Paris", "europe", "EUR")),
    ("FTSEMIB.MI", ("FTSE MIB", "indice", "Milan", "europe", "EUR")),
    ("000001.SS", ("Shanghai Composite", "indice", "Shanghai", "asie", "CNY")),
    ("^KS11", ("KOSPI Corée du Sud", "indice", "Séoul", "asie", "KRW")),
    ("SPY", ("SPDR S&P 500 ETF", "fonds", "New York", "usa", "USD")),
    ("OKTA", ("Okta", "action", "New York", "usa", "USD")),
    ("GC=F", ("Or", "matiere", "Matières premières", "or", "USD")),
    ("NG=F", ("Gaz naturel", "matiere", "Matières premières", "or", "USD")),
    ("KAS-USD", ("Kaspa", "crypto", "Crypto", "crypto", "USD")),
    ("USDJPY=X", ("Dollar/yen", "devise", "Devises", "devises", "JPY")),
    ("NESN.SW", ("Nestlé", "action", "Zurich", "europe", "CHF")),
    # Livrés avec le code (_actifs_ajoutes.py).
    ("AC.PA", ("Accor", "action", "Paris", "europe", "EUR")),
    ("PLTR", ("Palantir", "action", "New York", "usa", "USD")),
    ("RYA.IR", ("Ryanair", "action", "Dublin", "europe", "EUR")),
    ("1211.HK", ("BYD", "action", "Hong Kong", "asie", "HKD")),
    ("IWDA.AS", ("iShares Core MSCI World ETF", "fonds", "Amsterdam", "europe", "EUR")),
])
def test_quelques_actifs(actifs, symbole, attendu):
    a = actifs[symbole]
    assert (a["nom"], a["classe"], a["place"], a["monde"], a["devise"]) == attendu


def test_les_pages_disent_les_memes_noms():
    """L'analyse, le portefeuille et le journal tenaient leur propre liste : 64 actifs y restaient des codes
    (« STMPA.PA »), 85 portaient un autre nom, dont trois celui d'une autre entreprise."""
    from scripts.noms_des_actifs import FICHIER, texte
    assert FICHIER.read_text(encoding="utf-8") == texte(), "relancez : python scripts/noms_des_actifs.py"


def test_un_fonds_se_dit_fonds_meme_si_son_nom_ne_le_dit_pas(actifs):
    assert actifs["QQQ"]["classe"] == actifs["SPY"]["classe"] == "fonds"


def test_les_strategies_rangent_chaque_actif_au_meme_marche(actifs):
    """Les frais d'un rejeu dépendent du marché : Stellantis à New York était
    comptée en Europe, et deux indices passaient pour avoir un volume."""
    from api.services import actifs_facade as A
    assert [s for s, a in actifs.items() if A.monde(s) != a["monde"]] == []
    assert [s for s, a in actifs.items() if A.a_volume(s) == (a["classe"] in ("indice", "devise"))] == []
    assert [s for s in actifs if A.symbole(s) != s] == []


def test_les_cotations_en_centiemes_le_disent(actifs):
    """Le blé à 553 vaut 5,53 dollars, et AstraZeneca est en pence."""
    assert actifs["ZW=F"]["echelle"] == actifs["LE=F"]["echelle"] == actifs["AZN.L"]["echelle"] == 100
    assert not any("echelle" in actifs[s] for s in ("GC=F", "AAPL", "^FTSE", "CPG.L"))
    assert actifs["CPG.L"]["devise"] == "USD"


def test_un_vrai_nom_pour_tous(actifs):
    """Un sigle peut être le nom de l'entreprise (SAP, IBM) ; un symbole de cotation, jamais."""
    for a in actifs.values():
        assert not re.search(r"[\^=]|-USD|\d{4}", a["nom"].replace("Russell 2000", "")), a
        if a["nom"] == a["symbol"]:
            assert a["symbol"] in {"IBM", "AMD", "UDR", "IAC"}, a


def test_les_actifs_livres_y_sont_tous_une_fois(actifs):
    livres = [s for s, _, _ in _actifs_ajoutes.ACTIFS_LIVRES]
    assert len(livres) == len(set(livres)) and set(livres) <= set(actifs)
    depart = {market.REMPLACES.get(s, s) for m in market.MARKETS.values() for s in m["assets"]} - set(livres)
    assert not {market.SYMBOL_NAMES[s] for s in livres} & {market.SYMBOL_NAMES.get(s) for s in depart}, "une entreprise écrite deux fois"
    assert {actifs[s]["devise"] for s, n, m in _actifs_ajoutes.ACTIFS_LIVRES if "ETF" in n} == {"EUR"}


def test_les_textes_annoncent_le_bon_nombre(actifs):
    """« Plus de 900 actifs », dans la façade comme dans ce que Nord sait du site : une phrase vraie, et la même partout."""
    racine = Path(__file__).resolve().parents[2]
    fichiers = [f for f in (racine / "frontend/src/facade").rglob("*.js") if f.name != "_page.js" and "prix" not in f.parts]
    fichiers.append(racine / "backend/api/services/guide_site.py")
    dits = {n for f in fichiers for n in re.findall(r"(?i)((?:plus de|près de|presque|environ) \d[\d ]*) actifs", f.read_text("utf8"))}
    assert {x.lower() for x in dits} == {"plus de 900"} and 900 < len(actifs) < 1000


def test_les_paires_de_devises_de_l_ecran_y_sont_toutes(actifs):
    texte = "".join(f.read_text("utf8") for f in ECRANS)
    paires = set(re.findall(r"[A-Z]{6}=X", texte))
    assert len(paires) == 8 and "EURGBP=X" in paires
    assert paires <= {s for s, a in actifs.items() if a["classe"] == "devise"}


def test_rien_de_mort_ni_de_stable(actifs):
    assert not set(actifs) & (STABLECOINS | market.MASQUES | set(market.REMPLACES))
    assert not {"^KOSPI", "^FTSEMIB", "MATIC-USD", "LBS=F", "USDT-USD"} & set(actifs)
    assert {"^KS11", "FTSEMIB.MI", "POL28321-USD", "LBR=F"} <= set(actifs)


def test_chaque_remplacant_a_un_nom():
    assert all(market.SYMBOL_NAMES.get(s) for s in market.REMPLACES.values())


@pytest.mark.parametrize("q, symbole", [
    ("kaspa", "KAS-USD"), ("internet comp", "ICP-USD"), ("ethereum cl", "ETC-USD"), ("polygon", "POL28321-USD"),
    ("euro/dollar", "EURUSD=X"), ("eurusd", "EURUSD=X"), ("livre", "GBPUSD=X"), ("yen", "USDJPY=X"),
    ("neo-zelandais", "NZDUSD=X"), ("franc suisse", "USDCHF=X"), ("maïs", "ZC=F"), ("mais", "ZC=F"),
    ("bœuf vif", "LE=F"), ("kospi", "^KS11"), ("ftse mib", "FTSEMIB.MI"),
    # Ce qui marchait déjà marche encore.
    ("google", "GOOGL"), ("oréal", "OR.PA"), ("or", "GC=F"), ("meta", "META"), ("cac40", "^FCHI"),
    ("societe generale", "GLE.PA"), ("aple", "AAPL"),
    # Les noms livrés avec le code, et leurs noms d'usage.
    ("accor", "AC.PA"), ("palantir", "PLTR"), ("valeo", "FR.PA"), ("fdj", "FDJU.PA"), ("eurotunnel", "GET.PA"), ("peugeot", "STLAM.MI"),
    ("sony", "6758.T"), ("temu", "PDD"), ("cac 40", "^FCHI"), ("nasdaq", "^IXIC"), ("cw8", "CW8.PA"),
])
def test_la_recherche(q, symbole):
    r = _cherche(q)
    assert r and r[0]["symbol"] == symbole, r[:3]
    assert set(r[0]) == {"symbol", "name", "exchange", "type", "score"} and r[0]["exchange"]


def test_un_nom_qui_n_est_pas_cote_ne_mene_pas_ailleurs():
    """TikTok et ChatGPT ne sont cotés nulle part : ni Alibaba, ni Microsoft."""
    for q in ("tiktok", "chatgpt", "openai"):
        assert not {x["symbol"] for x in _cherche(q)} & {"BABA", "9988.HK", "MSFT"}, q
    # « msci world » : les fonds qui le suivent, et rien d'autre devant eux
    assert {x["symbol"] for x in _cherche("msci world")[:3]} == {"CW8.PA", "WPEA.PA", "IWDA.AS"}


def test_ce_que_la_recherche_trouve_est_au_catalogue(actifs):
    for q in ("usd", "ar", "corp", "bank", "dollar", "to"):
        assert {x["symbol"] for x in _cherche(q)} <= set(actifs)


def test_un_actif_accepte_par_l_administration_arrive_tout_de_suite(monkeypatch):
    monkeypatch.setitem(market.MARKETS, "EUROPE", {**market.MARKETS["EUROPE"], "assets": list(market.MARKETS["EUROPE"]["assets"])})
    noms = dict(market.SYMBOL_NAMES)
    client.get("/api/market/catalogue", headers=_ip())
    try:
        _actifs_ajoutes._greffer("MAERSK-B.CO", "EUROPE", "Maersk")
        _actifs_ajoutes._greffer("EVO.ST", "EUROPE", None)
        a = {x["symbol"]: x for x in client.get("/api/market/catalogue", headers=_ip()).json()["actifs"]}
        assert a["MAERSK-B.CO"] == {"symbol": "MAERSK-B.CO", "nom": "Maersk", "classe": "action",
                                    "place": "Copenhague", "monde": "europe", "devise": "DKK"}
        assert a["EVO.ST"]["nom"] == "EVO" and a["EVO.ST"]["devise"] == "SEK"
        assert _cherche("maersk")[0]["symbol"] == "MAERSK-B.CO"
    finally:
        market.SYMBOL_NAMES.clear()
        market.SYMBOL_NAMES.update(noms)
        market._INDEX.clear()
