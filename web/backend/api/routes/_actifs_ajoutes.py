"""Les actifs ajoutés à l'univers depuis l'administration.

Quand un administrateur accepte une demande d'actif, l'actif doit
réellement apparaître : dans la liste des marchés, dans le scanner. Avant,
« Accepter » changeait un statut et rien d'autre, puisque l'univers (MARKETS)
est écrit dans config.py, partagé avec le bot Telegram, qu'on ne modifie pas.

Les ajouts sont donc gardés dans leur propre table et greffés en mémoire sur
MARKETS côté web, au démarrage puis à chaque acceptation. Le bot n'en voit
rien, et un redéploiement ne les perd pas.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Optional

from config import MARKETS

from ..database import execute_query, execute_write

_SUFFIXES_EUROPE = (".PA", ".AS", ".BR", ".LS", ".DE", ".MI", ".MC", ".L", ".SW",
                    ".ST", ".CO", ".HE", ".OL", ".VI", ".IR")
_SUFFIXES_ASIE = (".T", ".HK", ".KS", ".SS", ".SZ", ".TW", ".SI", ".AX", ".NS", ".BO")


def marche_de(symbol: str, asset_type: Optional[str] = None) -> Optional[str]:
    """Le marché de MARKETS où ranger un symbole Yahoo, d'après sa forme."""
    s = symbol.upper()
    t = (asset_type or "").lower()
    if s.endswith("-USD") or s.endswith("-EUR") or t == "crypto":
        return "CRYPTO"
    if s.endswith("=F") or t == "commodity":
        return "COMMODITIES"
    if s.endswith("=X") or t == "forex":
        return None  # pas de marché « devises » dans l'univers : analysable, pas listé
    if s.endswith(_SUFFIXES_EUROPE):
        return "EUROPE"
    if s.endswith(_SUFFIXES_ASIE):
        return "ASIA"
    return "USA"


# Les actifs livrés avec le code : ils rejoignent l'univers au démarrage, sur
# tout serveur, sans passer par la base. Le reste des ajouts se fait depuis
# l'administration (table ci-dessous).
#
# Le 28 décembre 2026, il manquait Accor, Eiffage ou Valeo : la liste a reçu les
# sociétés françaises de plus d'un milliard d'euros (la liste officielle de la
# taxe, voir _frais.py), quelques plus petites que l'on demande souvent, des fonds
# en euros, et les étrangères les plus suivies. Chaque nom a été lu un par un à la
# source : un prix, et deux ans de bougies sans trou ni saut impossible. Restent
# dehors les actions qui s'échangent trop peu, moins de 500 000 € un jour ordinaire
# (Lagardère, LDC, Verallia, et Fnac Darty depuis l'offre de rachat) : quelques
# ordres y font le prix, et l'on n'y apprend rien. Christian Dior aussi, qui ne
# tient que des titres LVMH.
_LIVRES: dict[str, dict[str, str]] = {
    "EUROPE": {
        "SOI.PA": "Soitec", "ARG.PA": "Argan",
        "ABVX.PA": "Abivax", "AC.PA": "Accor", "ADP.PA": "Aéroports de Paris", "AKE.PA": "Arkema",
        "ALTA.PA": "Altarea", "ATE.PA": "Alten", "AMUN.PA": "Amundi", "AYV.PA": "Ayvens", "BB.PA": "Bic",
        "BOL.PA": "Bolloré", "CARM.PA": "Carmila", "CLARI.PA": "Clariane", "COV.PA": "Covivio",
        "DBG.PA": "Derichebourg", "FGR.PA": "Eiffage", "ELIS.PA": "Elis", "EMEIS.PA": "Emeis", "RF.PA": "Eurazeo",
        "ETL.PA": "Eutelsat", "EXA.PA": "Exail Technologies", "EXENS.PA": "Exosens", "FRVIA.PA": "Forvia",
        "GFC.PA": "Gecina", "GET.PA": "Getlink", "ICAD.PA": "Icade", "IDL.PA": "ID Logistics",
        "ITP.PA": "Interparfums", "IPN.PA": "Ipsen", "IPS.PA": "Ipsos", "LI.PA": "Klépierre", "FII.PA": "Lisi",
        "MMT.PA": "M6 Métropole Télévision", "MAU.PA": "Maurel & Prom", "MEDCL.PA": "Medincell",
        "NANO.PA": "Nanobiotix", "OPM.PA": "OPmobility", "OVH.PA": "OVHcloud", "PLNW.PA": "Planisware",
        "RCO.PA": "Rémy Cointreau", "RXL.PA": "Rexel", "DIM.PA": "Sartorius Stedim Biotech", "SCR.PA": "Scor",
        "SOP.PA": "Sopra Steria", "SPIE.PA": "Spie", "TEP.PA": "Teleperformance", "TRI.PA": "Trigano",
        "FR.PA": "Valeo", "VK.PA": "Vallourec", "VCT.PA": "Vicat", "VIRP.PA": "Virbac", "VU.PA": "VusionGroup",
        "MF.PA": "Wendel",
        # Plus petites, ou de siège étranger : sans taxe à l'achat.
        "AL2SI.PA": "2CRSi", "DBV.PA": "DBV Technologies", "ELIOR.PA": "Elior", "ENX.PA": "Euronext",
        "GNFT.PA": "Genfit", "NXI.PA": "Nexity", "PLX.PA": "Pluxee", "SESG.PA": "SES",
        "VLA.PA": "Valneva", "VIRI.PA": "Viridien", "WLN.PA": "Worldline",
        "BOSS.DE": "Hugo Boss", "LHA.DE": "Lufthansa", "TUI1.DE": "TUI", "LOGN.SW": "Logitech", "RYA.IR": "Ryanair",
        # Des fonds en euros. Leur nom complet dit « UCITS », et la part ; ici, ce qui les distingue.
        "CW8.PA": "Amundi MSCI World ETF", "WPEA.PA": "iShares MSCI World PEA ETF",
        "IWDA.AS": "iShares Core MSCI World ETF", "VWCE.DE": "Vanguard FTSE All-World ETF",
        "ESE.PA": "BNP Paribas Easy S&P 500 ETF", "PE500.PA": "Amundi PEA S&P 500 ETF",
        "PUST.PA": "Amundi PEA Nasdaq-100 ETF", "CAC.PA": "Amundi CAC 40 ETF",
    },
    "USA": {
        "AMC": "AMC Entertainment", "APP": "AppLovin", "ARM": "Arm", "ASTS": "AST SpaceMobile", "BYND": "Beyond Meat",
        "CCJ": "Cameco", "CVNA": "Carvana", "CRCL": "Circle", "CRWV": "CoreWeave", "QBTS": "D-Wave Quantum",
        "DUOL": "Duolingo", "FIG": "Figma", "GME": "GameStop", "HIMS": "Hims & Hers", "IONQ": "IonQ",
        "JOBY": "Joby Aviation", "KLAR": "Klarna", "MARA": "MARA Holdings", "MELI": "MercadoLibre", "NOK": "Nokia",
        "NVO": "Novo Nordisk", "NU": "Nu Holdings", "OKLO": "Oklo", "PLTR": "Palantir", "PANW": "Palo Alto Networks",
        "PDD": "PDD Holdings", "RGTI": "Rigetti Computing", "RIOT": "Riot Platforms", "HOOD": "Robinhood",
        "RKLB": "Rocket Lab", "SHOP": "Shopify", "SOFI": "SoFi", "SOUN": "SoundHound AI", "SPOT": "Spotify",
        "MSTR": "Strategy (MicroStrategy)", "SMCI": "Super Micro Computer", "TTD": "The Trade Desk", "TSM": "TSMC",
    },
    "ASIA": {"1211.HK": "BYD", "9888.HK": "Baidu"},
}
ACTIFS_LIVRES: list[tuple[str, str, str]] = [(s, nom, m) for m, noms in _LIVRES.items() for s, nom in noms.items()]


async def _table() -> None:
    await execute_write("""
        CREATE TABLE IF NOT EXISTS actifs_ajoutes (
            symbol TEXT PRIMARY KEY,
            marche TEXT,
            nom TEXT,
            demande_id INTEGER,
            ajoute_par INTEGER,
            ajoute_le TEXT NOT NULL
        )
    """)


def _greffer(symbol: str, marche: Optional[str], nom: Optional[str]) -> None:
    if marche and marche in MARKETS:
        actifs = MARKETS[marche]["assets"]
        if symbol not in actifs:
            actifs.append(symbol)
    try:
        from . import market as _m
        if nom:
            _m.SYMBOL_NAMES.setdefault(symbol, nom)
            # Le nom que le scanner affiche sur ses cartes.
            from . import analysis as _a
            _a.ASSET_NAMES.setdefault(symbol, nom)
        # L'index de recherche est construit une fois, au premier appel : on
        # le vide pour que l'actif ajouté s'y trouve à la frappe suivante.
        _m._INDEX.clear()
    except Exception:
        pass


async def charger() -> int:
    """Au démarrage : remet en place les ajouts livrés et enregistrés. Ne lève jamais."""
    for symbol, nom, marche in ACTIFS_LIVRES:
        _greffer(symbol, marche, nom)
    try:
        await _table()
        rows = await execute_query("SELECT symbol, marche, nom FROM actifs_ajoutes") or []
    except Exception:
        return 0
    for r in rows:
        _greffer(r["symbol"], r.get("marche"), r.get("nom"))
    return len(rows) + len(ACTIFS_LIVRES)


MARCHES = ("EUROPE", "USA", "ASIA", "CRYPTO", "COMMODITIES")


async def lister() -> list[dict]:
    try:
        await _table()
        return await execute_query("SELECT * FROM actifs_ajoutes ORDER BY ajoute_le DESC") or []
    except Exception:
        return []


async def ajouter(symbol: str, nom: Optional[str], asset_type: Optional[str],
                  demande_id: Optional[int], admin_id: int, marche: Optional[str] = None) -> Optional[str]:
    """Ajoute l'actif à l'univers web et renvoie le marché retenu (ou None).

    Le marché choisi par l'administrateur l'emporte ; à défaut, il se déduit
    de la forme du symbole."""
    symbol = symbol.upper()
    marche = marche if marche in MARCHES else marche_de(symbol, asset_type)
    await _table()
    deja = await execute_query("SELECT symbol FROM actifs_ajoutes WHERE symbol = ?", (symbol,))
    if not deja:
        await execute_write(
            "INSERT INTO actifs_ajoutes (symbol, marche, nom, demande_id, ajoute_par, ajoute_le) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            (symbol, marche, nom, demande_id, admin_id, datetime.now(timezone.utc).isoformat()),
        )
    _greffer(symbol, marche, nom)
    return marche
