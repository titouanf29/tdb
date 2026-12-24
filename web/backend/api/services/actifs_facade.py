"""Les actifs de la façade et les symboles du serveur : une seule table.

La façade appelle ses actifs par un petit nom (« al », « or », « btc ») ; le
serveur et les sources de cours ne connaissent que les symboles (« AI.PA »,
« GC=F », « BTC-USD »). La correspondance vit ici, et nulle part ailleurs.
Un actif hors de la table garde son symbole comme identifiant.

L'Oréal est « OR.PA » et l'or est « GC=F » : on ne devine jamais l'un depuis
l'autre par le texte. Les petits noms sont en minuscules, les symboles en
majuscules, et la casse compte : « or » est le métal, « OR » serait un
symbole de New York.

Ici aussi, ce que la façade sait d'un actif et dont dépend le rejeu d'une
stratégie : son marché, ce que coûte un ordre, et s'il a un volume. Mêmes
nombres que `frais`, `taxe` et `aVolume` dans `facade/espace/moteur.js` ;
tests/test_strategie_croisee.py vérifie qu'ils ne s'éloignent pas.
"""
from __future__ import annotations

import re
from typing import Optional

SYMBOLES: dict[str, str] = {
    "btc": "BTC-USD", "eth": "ETH-USD", "sol": "SOL-USD", "xrp": "XRP-USD", "bnb": "BNB-USD",
    "al": "AI.PA", "lvmh": "MC.PA", "airbus": "AIR.PA", "oreal": "OR.PA", "sap": "SAP.DE", "asml": "ASML.AS",
    "cac": "^FCHI",
    "aapl": "AAPL", "nvda": "NVDA", "msft": "MSFT", "tsla": "TSLA", "amzn": "AMZN", "spx": "^GSPC",
    "or": "GC=F", "argent": "SI=F", "petrole": "CL=F", "gaz": "NG=F", "ble": "ZW=F", "cafe": "KC=F",
    "eurusd": "EURUSD=X", "gbpusd": "GBPUSD=X", "usdjpy": "USDJPY=X", "usdchf": "USDCHF=X", "eurgbp": "EURGBP=X",
}
IDENTIFIANTS: dict[str, str] = {s: i for i, s in SYMBOLES.items()}

# Un symbole de cotation, rien d'autre : il part ensuite dans une requête vers
# le fournisseur de cours.
SYMBOLE = re.compile(r"\^?[A-Z0-9][A-Z0-9.\-=]{0,19}")

MONDES = ("crypto", "europe", "usa", "or", "devises", "asie")
_PLACES_EUROPE = {"PA", "AS", "BR", "LS", "DE", "F", "L", "MC", "MI", "SW", "ST", "CO", "OL", "HE", "VI", "IR"}
_PLACES_ASIE = {"T", "HK", "SS", "SZ", "KS", "KQ", "NS", "BO", "TW", "SI", "AX"}

# Ce que coûte un ordre, à l'achat comme à la vente, en part du montant.
# L'Asie n'est pas encore dans la façade : comptée comme l'Amérique, une place
# lointaine.
_FRAIS = {"europe": 0.001, "usa": 0.003, "crypto": 0.005, "or": 0.0015, "devises": 0.0002, "asie": 0.003}
# La taxe française sur l'achat, pour les trois actions que la façade taxe.
_TAXES = {"AI.PA": 0.004, "MC.PA": 0.004, "OR.PA": 0.004}

# Deux indices dont le symbole ressemble à celui d'une action.
_INDICES = {"FTSEMIB.MI", "000001.SS"}


def symbole(identifiant: object) -> Optional[str]:
    """Le symbole d'un actif de la façade, ou None s'il n'existe pas."""
    if not isinstance(identifiant, str):
        return None
    if identifiant in SYMBOLES:
        return SYMBOLES[identifiant]
    return identifiant if SYMBOLE.fullmatch(identifiant) else None


def identifiant(symbole_: str) -> str:
    """Le petit nom de la façade ; à défaut, le symbole lui-même."""
    return IDENTIFIANTS.get(symbole_, symbole_)


def monde(symbole_: str) -> str:
    """Le marché d'un symbole, d'après sa forme : le même que `monde` au
    catalogue du site (/api/market/catalogue). La liste de config.py range
    Stellantis de New York en Europe : on ne la lit pas."""
    if symbole_.endswith("=X"):
        return "devises"
    if symbole_.endswith("=F"):
        return "or"
    if re.search(r"-(USD|USDT|USDC|EUR)$", symbole_):
        return "crypto"
    if symbole_.startswith("^"):
        from ..routes._universe import REGIONS, classify
        place = classify(symbole_)[1]
        return "asie" if place in REGIONS["ASIE"] else "usa" if place == "NEWYORK" else "europe"
    place = symbole_.rpartition(".")[2] if "." in symbole_ else ""
    return "europe" if place in _PLACES_EUROPE else "asie" if place in _PLACES_ASIE else "usa"


def frais(symbole_: str) -> float:
    return _FRAIS[monde(symbole_)]


def taxe(symbole_: str) -> float:
    return _TAXES.get(symbole_, 0.0)


def a_volume(symbole_: str) -> bool:
    """Un indice ne s'échange pas, et personne ne compte tous les échanges sur
    les devises : une condition de volume n'y est jamais vraie."""
    return not symbole_.startswith("^") and symbole_ not in _INDICES and monde(symbole_) != "devises"
