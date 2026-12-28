"""Les frais du simulateur : comptés par défaut, les mêmes à l'écran, et nommés au bilan."""
import re
import time
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from main import app
from api.routes import _frais as F
from api.routes._trade_review import build_advice

client = TestClient(app)
ECRAN = Path(__file__).resolve().parents[2] / "frontend" / "src"
_numero = iter(range(10_000))


@pytest.fixture
def compte(monkeypatch):
    """Un compte neuf et un cours fixe, que l'essai peut déplacer."""
    from api.routes import _prices, market
    cours = {"prix": 100.0}

    async def _devis(symbol, *a, **k):
        return {"price": cours["prix"], "change": 0.0}

    async def _prix(symbols, *a, **k):
        return {s: {"price": cours["prix"], "change": 0.0} for s in symbols}

    monkeypatch.setattr(market, "_fetch_quote_data", _devis)
    monkeypatch.setattr(_prices, "fetch_prices", _prix)
    n = int(time.time() * 1000) + next(_numero)
    ip = {"X-Forwarded-For": f"10.88.{n % 250}.{(n // 250) % 250}"}
    d = client.post("/api/auth/register", headers=ip, json={
        "email": f"frais.{n}@example.com", "password": "Bonjour2026", "username": f"frais{n % 10**7}"}).json()
    return {"Authorization": f"Bearer {d['access_token']}", **ip}, cours


def ouvrir(h, attendu=200, **k):
    r = client.post("/api/wallet/positions/open", headers=h, json={
        "symbol": "AAPL", "direction": "LONG", "amount": 1000, "leverage": 1, "instrument": "cfd", **k})
    assert r.status_code == attendu, r.text
    return r.json()


def en_cours(h):
    return client.get("/api/wallet/positions?status=open", headers=h).json()["positions"][0]


def fermer(h):
    r = client.post("/api/wallet/positions/close", headers=h, json={"position_id": en_cours(h)["id"]})
    assert r.status_code == 200, r.text
    return r.json()


def reglages(h, **k):
    assert client.put("/api/users/settings", headers=h, json=k).status_code == 200


@pytest.mark.parametrize("courtier, tarif, symbole, turbo, attendu", [
    ("none", "0", "AAPL", False, F.Frais(taux=0.001)),
    (None, None, "BTC-USD", False, F.Frais(taux=0.001)),
    ("cfd", "0", "EURUSD=X", False, F.Frais(taux=0.0002)),
    ("none", "0", "gc=f", False, F.Frais(taux=0.0002)),
    ("none", "0", "^FCHI", False, F.Frais(taux=0.0002)),
    ("none", "3", "AAPL", False, F.Frais(fixe=3)),             # un montant tapé passe avant
    ("trade_republic", "1", "^FCHI", False, F.Frais(fixe=1)),
    ("boursorama", "1,99", "AAPL", True, F.Frais(fixe=1.99)),
    ("other", "0", "AAPL", False, F.Frais()),                  # « aucun frais » reste un choix
    ("none", "0", "AAPL", True, F.Frais()),                    # l'écart est déjà dans le turbo
    ("none", "illisible", "AAPL", False, F.Frais(taux=0.001)),
    ("trade_republic", "900", "AAPL", False, F.Frais(fixe=50)),
])
def test_le_tarif_d_un_ordre(courtier, tarif, symbole, turbo, attendu):
    assert F.frais_de(courtier, tarif, symbole, turbo=turbo) == attendu


def test_un_ordre_coute_au_moins_un_centime():
    assert F.Frais(taux=0.0002).par_ordre(10) == 0.01
    assert F.Frais(taux=0.001).par_ordre(1234.56) == 1.23
    assert F.Frais(fixe=1.99).par_ordre(50_000) == 1.99


@pytest.mark.parametrize("montant, attendu", [(15, 0.02), (45, 0.05), (105, 0.11), (125, 0.13), (1000, 1.0)])
def test_le_demi_centime_s_arrondit_comme_a_l_ecran(montant, attendu):
    """`round` de Python va au chiffre pair : l'écran annonçait 0,13 € et le
    serveur prenait 0,12 €."""
    assert F.Frais(taux=0.001).par_ordre(montant) == attendu


def test_l_ecran_et_le_serveur_ont_les_memes_taux():
    couts, texte = (ECRAN / f for f in ("facade/couts.js", "lib/frais.ts"))
    couts, texte = couts.read_text(encoding="utf-8"), texte.read_text(encoding="utf-8")
    taux = {nom: float(v) for nom, v in re.findall(r"export const (TA\w+) = ([\d.]+);", couts)}
    assert taux == {"TAUX_MOYEN": F.TAUX_MOYEN, "TAUX_MOYEN_SERRE": F.TAUX_MOYEN_SERRE, "TAXE": F.TAXE}
    taxees = re.search(r"TAXEES = new Set\('([^']+)'", couts).group(1).split()
    assert {f"{s}.PA" for s in taxees} == F.TAXEES and len(taxees) == len(F.TAXEES) == 103
    nus = re.search(r"INDICES_NUS = new Set\(\[([^\]]+)\]", couts).group(1)
    assert set(re.findall(r"'([^']+)'", nus)) == F.INDICES_NUS
    sans = re.search(r"const SANS_TARIF = \[([^\]]*)\]", texte).group(1)
    assert tuple(re.findall(r'"(\w+)"', sans)) == F.SANS_TARIF


# Cotées à Paris, et pourtant sans taxe : leur siège est ailleurs, elles valaient moins d'un milliard au 1er décembre 2026, ou ce sont des fonds.
SANS_TAXE = {
    "AIR.PA", "ATO.PA", "ERF.PA", "STMPA.PA", "TE.PA", "UBI.PA",
    "AL2SI.PA", "DBV.PA", "ELIOR.PA", "ENX.PA", "GNFT.PA", "NXI.PA", "PLX.PA", "SESG.PA", "VLA.PA", "VIRI.PA", "WLN.PA",
    "CW8.PA", "WPEA.PA", "ESE.PA", "PE500.PA", "PUST.PA", "CAC.PA",
}


def test_chaque_action_de_paris_est_taxee_ou_nommee():
    """Soitec et Argan ont longtemps été annoncées sans taxe : personne n'avait relu la liste."""
    from api.routes.market import catalogue_actifs
    paris = {a["symbol"] for a in catalogue_actifs() if a["symbol"].endswith(".PA")}
    assert paris - F.TAXEES == SANS_TAXE & paris, "une action de Paris n'est ni taxée, ni nommée ici"
    assert SANS_TAXE <= paris and not SANS_TAXE & F.TAXEES
    assert F.TAXEES <= paris, "une action taxée n'est pas sur le site"


def test_sans_courtier_un_aller_retour_coute(compte):
    h, _ = compte
    r = ouvrir(h)
    assert r["frais"] == 1.0 and r["new_balance"] == 8999.0
    p = en_cours(h)
    assert p["frais_ordre"] == 1.0 and p["unrealized_pnl"] == -1.0
    f = fermer(h)
    assert f["realized_pnl"] == -2.0 and f["frais"] == 2.0 and f["new_balance"] == 9998.0
    assert f["review"]["result"] == "loss"
    assert any("ce sont les frais, 2,00 €" in a for a in f["review"]["advice"])


def test_le_levier_paie_sur_l_exposition(compte):
    h, _ = compte
    assert ouvrir(h, leverage=5)["frais"] == 5.0
    assert ouvrir(h, symbol="EURUSD=X", leverage=10)["frais"] == 2.0


def test_un_courtier_choisi_garde_son_montant_fixe(compte):
    h, _ = compte
    reglages(h, broker="trade_republic", order_fee="1")
    assert ouvrir(h, amount=5000)["frais"] == 1.0
    assert fermer(h)["realized_pnl"] == -2.0


def test_aucun_frais_reste_possible(compte):
    h, _ = compte
    reglages(h, broker="other", order_fee="0")
    assert ouvrir(h)["frais"] == 0
    assert fermer(h)["realized_pnl"] == 0


def test_un_turbo_ne_paie_pas_deux_fois(compte):
    h, _ = compte
    assert ouvrir(h, instrument="turbo", leverage=5)["frais"] == 0


def test_le_solde_doit_couvrir_les_frais(compte):
    h, _ = compte
    r = ouvrir(h, attendu=400, amount=10_000)
    assert "il faut 10 010,00 € (dont 10,00 € de frais)" in r["detail"].replace(" ", " ").replace(" ", " ")
    assert ouvrir(h, amount=9990.01)["new_balance"] == 0.0


@pytest.mark.parametrize("levier, sortie, perte", [(5, 75.0, -1005.0), (100, 95.0, -1100.0)])
def test_une_liquidation_coute_toute_la_mise_et_pas_plus(compte, levier, sortie, perte):
    """Le bilan par actif disait « −110 % du capital engagé »."""
    h, cours = compte
    ouvrir(h, leverage=levier)
    cours["prix"] = sortie
    assert client.get("/api/wallet/positions?status=open", headers=h).json()["positions"] == []
    bilan = client.get("/api/wallet/history/by-symbol", headers=h).json()["by_symbol"][0]
    assert bilan["pnl"] == perte and bilan["return_pct"] == -100.0


def test_un_trade_ouvert_garde_ses_frais(compte):
    h, _ = compte
    ouvrir(h)
    reglages(h, broker="boursorama", order_fee="1.99")
    assert fermer(h)["frais"] == 2.0


def test_une_annulation_par_l_administrateur_est_neutre(compte):
    """Un résultat de 0 € et un solde qui baisse ne vont pas ensemble."""
    import asyncio
    from api.routes import admin
    h, _ = compte
    ouvrir(h, leverage=5)
    asyncio.run(admin.force_close_position(en_cours(h)["id"], admin={"id": 1}))
    assert client.get("/api/wallet/balance", headers=h).json()["balance"] == 10_000.0
    p = client.get("/api/wallet/positions?status=closed", headers=h).json()["positions"][0]
    assert (p["realized_pnl"], p["frais_payes"]) == (0, 0)


def test_les_frais_seuls_ne_font_pas_une_fermeture_d_office():
    """Levier 100, sortie choisie : la mise est perdue, mais une fois les frais
    ajoutés. Personne n'a fermé la position à sa place."""
    from api.routes.semaine import _fermee_d_office
    assert not _fermee_d_office({"amount": 1000, "realized_pnl": -1000, "frais_payes": 200})
    assert _fermee_d_office({"amount": 1000, "realized_pnl": -1100, "frais_payes": 100})
    assert _fermee_d_office({"amount": 1000, "realized_pnl": -1000, "frais_payes": None})
    assert not _fermee_d_office({"amount": None, "realized_pnl": 0})


def test_une_position_d_avant_ne_paie_rien(compte):
    """Les trades ouverts avant ce calcul ont zéro frais enregistré : ils le gardent."""
    from api.routes.wallet import frais_de_sortie
    assert frais_de_sortie({"frais_ordre": 0, "amount": 1000}, 50) == 0
    assert frais_de_sortie({"frais_ordre": None, "amount": 1000}, 50) == 0


def conseils(sortie, frais, **k):
    pos = {"direction": "LONG", "entry_price": 100.0, "stop_loss": 95.0, "take_profit": 110.0, "leverage": 5, **k}
    return " ".join(build_advice(pos, sortie, (sortie - 100.0) * 50 - frais, "swing", 5, None, frais))


def test_le_bilan_ne_prend_pas_les_frais_pour_une_erreur():
    immobile, gagne_puis_mange, vraie_perte = conseils(100.0, 10), conseils(100.1, 10), conseils(99.0, 10)
    assert "Le cours n'a pas bougé" in immobile and "10,00 €" in immobile
    assert "5,00 € gagnés sur le cours, 10,00 € de frais" in gagne_puis_mange
    for texte in (immobile, gagne_puis_mange):
        assert "levier" not in texte and "avant le stop" not in texte
    assert "a transformé −10,00 € de variation en −50,00 €" in vraie_perte
    assert "Chaque trade commence" not in vraie_perte and "avant le stop" in vraie_perte
    assert "rien n'aurait arrêté la perte" in conseils(100.0, 10, stop_loss=None)
    # Le cours a pris 1 €, les frais 10 € : c'est de frais qu'il faut parler.
    a_peine = conseils(99.98, 10, leverage=5)
    assert "ne vous a pris que 1,00 €" in a_peine and "10,00 €" in a_peine and "levier" not in a_peine
    # Un turbo se revend un peu moins cher qu'il ne s'achète, sans que le cours
    # ait bougé : ce n'est pas le cours qui a pris cet argent.
    turbo = conseils(99.98, 10, instrument="turbo")
    assert "Le cours et l'écart du turbo ne vous ont pris que 1,00 €" in turbo
