"""Les mêmes actifs et les mêmes monnaies des deux côtés : le navigateur et le serveur ont chacun leur table."""
import re
from pathlib import Path

from api.routes import market
from api.services import actifs_facade as A

ECRAN = Path(__file__).resolve().parents[2] / "frontend" / "src"


def _table(texte: str, debut: str) -> str:
    i = texte.index(debut)
    return texte[i:texte.index("}", i)]


def test_les_petits_noms_des_deux_cotes():
    js = (ECRAN / "facade" / "donnees" / "symboles.js").read_text(encoding="utf-8")
    assert dict(re.findall(r"(\w+): '([^']+)'", _table(js, "export const SYMBOLES"))) == A.SYMBOLES


def test_chaque_petit_nom_est_au_catalogue():
    market._index_recherche()
    fiches = {a["symbol"]: a for a in market.catalogue_actifs()}
    assert [s for s in A.SYMBOLES.values() if s not in fiches] == []
    # le marché que l'on montre est celui que le serveur compte
    assert {s: fiches[s]["monde"] for s in A.SYMBOLES.values()} == {s: A.monde(s) for s in A.SYMBOLES.values()}


def test_les_prix_en_centiemes_se_disent_pareil():
    """Le blé en cents, Londres en pence : un écran qui l'oublie écrit un prix cent fois trop grand."""
    ts = (ECRAN / "lib" / "devise.ts").read_text(encoding="utf-8")
    cents = set(re.findall(r'"([A-Z]+=F)"', ts[ts.index("EN_CENTS = new Set("):ts.index(");", ts.index("EN_CENTS = new Set("))]))
    dollars = set(re.findall(r'"([A-Z.]+\.L)"', ts[ts.index("LONDRES_EN_DOLLARS = new Set("):]))
    market._index_recherche()
    fiches = market.catalogue_actifs()
    assert {a["symbol"] for a in fiches if a["classe"] == "matiere" and a.get("echelle") == 100} == cents & {a["symbol"] for a in fiches}
    assert market._LONDRES_EN_DOLLARS == dollars
    for a in fiches:
        if a["symbol"].endswith(".L"):
            assert (a.get("echelle") == 100) != (a["symbol"] in dollars), a["symbol"]
