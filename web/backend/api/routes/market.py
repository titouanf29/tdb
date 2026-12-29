"""
Market data routes
"""
import asyncio
import json
import logging
import re
import sys
import time
import httpx
from bisect import bisect_left
from datetime import datetime, time as heure_du_jour, timezone
from pathlib import Path
from typing import Optional
from zoneinfo import ZoneInfo

import numpy as np
from fastapi import APIRouter, HTTPException, Query, Depends, Request, Response
from pydantic import BaseModel
from slowapi import Limiter
from ..limite import cle_client  # voir limite.py
from slowapi.util import get_remote_address

logger = logging.getLogger(__name__)


from config import MARKETS

from ..database import execute_query, execute_write
from ._search import ALIAS, chercher, preparer
from . import _contrats
from ._actifs_ajoutes import ACTIFS_LIVRES
from ._seances import cadran_du_jour, horaire_de, jour_de_seance, jour_du_cours
from ._universe import EXTRA_CRYPTO, PLACES, STABLECOINS, classify, extend_market
from ._figures import (detecter as detecter_figures, verdict as verdict_figure,
                       BASE_HAUSSE_20, ECHANTILLON_MINI, MESURE as MESURE_FIGURES,
                       STATISTIQUES as STATS_FIGURES)

# Ce qui permet à quelqu'un de contester nos chiffres — donc ce qui rend la
# mesure utile plutôt que décorative.
METHODE_FIGURES = {
    "panel": MESURE_FIGURES["actifs"],
    "bougies": MESURE_FIGURES["bougies"],
    "figures": MESURE_FIGURES["figures"],
    "annees": 10,
    "unite": "journalier",
    "base_hausse_20": BASE_HAUSSE_20,
    "echantillon_mini": ECHANTILLON_MINI,
    "note": ("Mesuré sur des actions, indices, ETF, matières premières, devises et "
             "crypto, sur dix ans de bougies journalières, en exigeant que l'écart au "
             "hasard tienne sur deux périodes séparées. La période est très haussière "
             "et les frais ne sont pas déduits."),
}
from .auth import get_current_user

from ..services import tableau as _tableau

router = APIRouter(lifespan=_tableau.vie)
limiter = Limiter(key_func=cle_client)
# Un symbole de cotation, rien d'autre : il part dans l'adresse d'une requête.
# `\Z` et non `$`, qui laisse passer un retour à la ligne final.
_SYMBOL_RE = re.compile(r'^\^?[A-Z0-9][A-Z0-9.\-=]{0,29}\Z')

# Human-readable names: covers ALL registered MARKETS assets (~900 symbols)
SYMBOL_NAMES: dict = {
    # ---- Indices ----
    "^FCHI": "CAC 40", "^SBF120": "SBF 120", "^GDAXI": "DAX 40", "^FTSE": "FTSE 100",
    "^AEX": "AEX Amsterdam", "^BFX": "BEL 20", "^IBEX": "IBEX 35", "^FTSEMIB": "FTSE MIB",
    "^SSMI": "SMI Suisse", "^STOXX50E": "Euro Stoxx 50", "^GSPC": "S&P 500", "^DJI": "Dow Jones",
    "^IXIC": "NASDAQ Composite", "^RUT": "Russell 2000", "^VIX": "VIX, la volatilité",
    "^N225": "Nikkei 225", "^HSI": "Hang Seng", "000001.SS": "Shanghai Composite",
    "^KOSPI": "KOSPI Corée du Sud", "^BSESN": "BSE Sensex Inde",
    # ---- ETFs USA ----
    "SPY": "SPDR S&P 500 ETF", "QQQ": "Invesco QQQ NASDAQ-100", "DIA": "SPDR Dow Jones ETF",
    "IWM": "iShares Russell 2000 ETF", "VOO": "Vanguard S&P 500 ETF", "VTI": "Vanguard Total Market ETF",
    "GLD": "SPDR Gold Shares ETF", "SLV": "iShares Silver Trust ETF", "TLT": "iShares 20Y Treasury ETF",
    "HYG": "iShares HY Corporate Bond ETF", "LQD": "iShares IG Corporate Bond ETF",
    "XLE": "Energy Select SPDR ETF", "XLF": "Financial Select SPDR ETF", "XLK": "Technology Select SPDR ETF",
    "XLV": "Health Care SPDR ETF", "XLI": "Industrial SPDR ETF", "XLY": "Consumer Discret SPDR ETF",
    "XLP": "Consumer Staples SPDR ETF", "XLU": "Utilities SPDR ETF", "XLRE": "Real Estate SPDR ETF",
    "XLB": "Materials SPDR ETF", "XLC": "Comm Services SPDR ETF",
    "ARKK": "ARK Innovation ETF", "SOXX": "iShares Semiconductor ETF",
    "VNQ": "Vanguard Real Estate ETF", "SCHD": "Schwab US Dividend ETF",
    "EFA": "iShares MSCI EAFE ETF", "EEM": "iShares MSCI Emerging Markets ETF",
    # ---- France CAC 40 ----
    "AI.PA": "Air Liquide", "AIR.PA": "Airbus", "ALO.PA": "Alstom", "MT.AS": "ArcelorMittal",
    "CS.PA": "AXA", "BNP.PA": "BNP Paribas", "EN.PA": "Bouygues", "CAP.PA": "Capgemini",
    "CA.PA": "Carrefour", "SGO.PA": "Saint-Gobain", "ACA.PA": "Crédit Agricole", "BN.PA": "Danone",
    "DSY.PA": "Dassault Systèmes", "EDEN.PA": "Edenred", "ENGI.PA": "Engie",
    "EL.PA": "EssilorLuxottica", "ERF.PA": "Eurofins Scientific", "RMS.PA": "Hermès",
    "KER.PA": "Kering", "LR.PA": "Legrand", "OR.PA": "L’Oréal", "MC.PA": "LVMH",
    "ML.PA": "Michelin", "ORA.PA": "Orange", "RI.PA": "Pernod Ricard", "PUB.PA": "Publicis Groupe",
    "RNO.PA": "Renault", "SAF.PA": "Safran", "SAN.PA": "Sanofi", "SU.PA": "Schneider Electric",
    "GLE.PA": "Société Générale", "STLA": "Stellantis", "STM.PA": "STMicroelectronics",
    "HO.PA": "Thales", "TTE.PA": "TotalEnergies", "URW.PA": "Unibail-Rodamco-Westfield",
    "VIE.PA": "Veolia", "DG.PA": "Vinci", "VIV.PA": "Vivendi", "SW.PA": "Sodexo",
    # ---- France SBF 120 ----
    "AF.PA": "Air France-KLM", "AM.PA": "Dassault Aviation", "BIM.PA": "bioMérieux",
    "BVI.PA": "Bureau Veritas", "CNP.PA": "CNP Assurances", "DEC.PA": "JCDecaux",
    "FDJ.PA": "Française des Jeux", "GTT.PA": "GTT", "ILD.PA": "Iliad", "NK.PA": "Imerys",
    "NEX.PA": "Nexans", "RUI.PA": "Rubis", "SEB.PA": "SEB", "TFI.PA": "TF1",
    "TKO.PA": "Tikehau Capital", "TE.PA": "Technip Énergies", "UBI.PA": "Ubisoft", "ATOS.PA": "Atos", "COFA.PA": "Coface",
    # ---- Netherlands AEX ----
    "ASML.AS": "ASML Holding", "ADYEN.AS": "Adyen", "HEIA.AS": "Heineken", "SHEL.AS": "Shell",
    "INGA.AS": "ING Groep", "WKL.AS": "Wolters Kluwer", "NN.AS": "NN Group", "AGN.AS": "Aegon",
    "RAND.AS": "Randstad", "PHIA.AS": "Philips", "ABN.AS": "ABN AMRO", "AKZA.AS": "Akzo Nobel",
    "UMG.AS": "Universal Music Group", "BESI.AS": "BE Semiconductor", "IMCD.AS": "IMCD",
    "ASRNL.AS": "ASR Nederland", "LIGHT.AS": "Signify", "DSFIR.AS": "DSM-Firmenich",
    "TKWY.AS": "Just Eat Takeaway", "GLPG.AS": "Galapagos",
    # ---- Belgium BEL 20 ----
    "ABI.BR": "AB InBev", "UCB.BR": "UCB", "KBC.BR": "KBC Groupe", "APAM.BR": "Aperam",
    "AGS.BR": "Ageas", "ACKB.BR": "Ackermans van Haaren", "COLR.BR": "Colruyt",
    "AED.BR": "Aedifica", "BEKB.BR": "Bekaert", "GBLB.BR": "Groupe Bruxelles Lambert",
    "PROX.BR": "Proximus", "SOF.BR": "Sofina", "UMI.BR": "Umicore", "WDP.BR": "Warehouses De Pauw",
    "SOLB.BR": "Solvay", "MELE.BR": "Melexis",
    # ---- Portugal PSI ----
    "EDP.LS": "EDP", "GALP.LS": "Galp Energia", "JMT.LS": "Jerónimo Martins",
    "NOS.LS": "NOS", "SON.LS": "Sonae", "BCP.LS": "Banco Comercial Português",
    "EDPR.LS": "EDP Renováveis",
    # ---- Germany DAX 40 ----
    "ADS.DE": "Adidas", "ALV.DE": "Allianz", "BAS.DE": "BASF", "BAYN.DE": "Bayer",
    "BEI.DE": "Beiersdorf", "BMW.DE": "BMW", "BNR.DE": "Brenntag", "CON.DE": "Continental",
    "DTG.DE": "Daimler Truck", "DBK.DE": "Deutsche Bank", "DB1.DE": "Deutsche Börse",
    "DHL.DE": "DHL Group", "DTE.DE": "Deutsche Telekom", "EOAN.DE": "E.ON", "FRE.DE": "Fresenius",
    "HNR1.DE": "Hannover Rück", "HEIDELG.DE": "Heidelberg Materials", "HEN3.DE": "Henkel",
    "IFX.DE": "Infineon Technologies", "MBG.DE": "Mercedes-Benz", "MRK.DE": "Merck KGaA",
    "MTX.DE": "MTU Aero Engines", "MUV2.DE": "Munich Re", "P911.DE": "Porsche AG",
    "PAH3.DE": "Porsche SE", "QIA.DE": "Qiagen", "RHM.DE": "Rheinmetall", "RWE.DE": "RWE",
    "SAP.DE": "SAP", "SRT3.DE": "Sartorius", "SIE.DE": "Siemens", "ENR.DE": "Siemens Energy",
    "SHL.DE": "Siemens Healthineers", "SY1.DE": "Symrise", "VOW3.DE": "Volkswagen",
    "VNA.DE": "Vonovia", "ZAL.DE": "Zalando", "1COV.DE": "Covestro", "PUM.DE": "Puma",
    # ---- UK FTSE 100 ----
    "AZN.L": "AstraZeneca", "SHEL.L": "Shell", "BP.L": "BP", "GSK.L": "GSK",
    "ULVR.L": "Unilever", "HSBA.L": "HSBC", "RIO.L": "Rio Tinto", "BHP.L": "BHP Group",
    "AAL.L": "Anglo American", "GLEN.L": "Glencore", "DGE.L": "Diageo", "REL.L": "RELX",
    "LSEG.L": "London Stock Exchange Group", "NG.L": "National Grid", "CPG.L": "Compass Group",
    "BA.L": "BAE Systems", "RR.L": "Rolls-Royce", "VOD.L": "Vodafone", "BT-A.L": "BT Group",
    "BARC.L": "Barclays", "LLOY.L": "Lloyds Banking Group", "STAN.L": "Standard Chartered",
    "NWG.L": "NatWest Group", "PRU.L": "Prudential", "LGEN.L": "Legal & General",
    "AV.L": "Aviva", "ADM.L": "Admiral Group", "FLTR.L": "Flutter Entertainment",
    "RMV.L": "Rightmove", "SGRO.L": "Segro", "RKT.L": "Reckitt", "SN.L": "Smith & Nephew",
    "HLN.L": "Haleon", "NXT.L": "Next", "JD.L": "JD Sports", "KGF.L": "Kingfisher",
    "MKS.L": "Marks & Spencer", "TW.L": "Taylor Wimpey", "PSN.L": "Persimmon",
    "HL.L": "Hargreaves Lansdown", "IMB.L": "Imperial Brands",
    "BATS.L": "British American Tobacco", "EXPN.L": "Experian",
    "WPP.L": "WPP", "IAG.L": "IAG Iberia British Airways", "EZJ.L": "easyJet",
    "RTO.L": "Rentokil Initial", "HLMA.L": "Halma", "TSCO.L": "Tesco",
    "SBRY.L": "Sainsbury’s", "ABF.L": "Associated British Foods", "SSE.L": "SSE",
    # ---- Spain IBEX 35 ----
    "ITX.MC": "Inditex Zara", "IBE.MC": "Iberdrola", "SAN.MC": "Banco Santander",
    "BBVA.MC": "BBVA", "CLNX.MC": "Cellnex Telecom", "CABK.MC": "CaixaBank",
    "FER.MC": "Ferrovial", "ACS.MC": "ACS", "REP.MC": "Repsol", "ELE.MC": "Endesa",
    "REE.MC": "Red Eléctrica", "AMS.MC": "Amadeus IT", "MAP.MC": "MAPFRE",
    "NTGY.MC": "Naturgy", "SAB.MC": "Banco Sabadell", "GRF.MC": "Grifols",
    "IAG.MC": "IAG", "ANA.MC": "Acciona", "IDR.MC": "Indra Sistemas",
    # ---- Italy FTSE MIB ----
    "ENI.MI": "Eni", "ENEL.MI": "Enel", "RACE.MI": "Ferrari", "ISP.MI": "Intesa Sanpaolo",
    "UCG.MI": "UniCredit", "MB.MI": "Mediobanca", "G.MI": "Generali",
    "STM.MI": "STMicroelectronics", "PRY.MI": "Prysmian", "MONC.MI": "Moncler",
    "BC.MI": "Brunello Cucinelli", "FBK.MI": "FinecoBank", "LDO.MI": "Leonardo",
    "NEXI.MI": "Nexi", "CPR.MI": "Campari", "SRG.MI": "Snam", "TRN.MI": "Terna",
    "BAMI.MI": "Banco BPM", "STLAM.MI": "Stellantis",
    # ---- Switzerland SMI ----
    "NESN.SW": "Nestlé", "NOVN.SW": "Novartis", "ROG.SW": "Roche", "UBSG.SW": "UBS Group",
    "ZURN.SW": "Zurich Insurance", "ABBN.SW": "ABB", "CFR.SW": "Richemont",
    "LONN.SW": "Lonza Group", "SIKA.SW": "Sika", "PGHN.SW": "Partners Group",
    "KNIN.SW": "Kühne+Nagel", "GIVN.SW": "Givaudan", "SREN.SW": "Swiss Re",
    "HOLN.SW": "Holcim", "GEBN.SW": "Geberit", "SOON.SW": "Sonova", "LISN.SW": "Lindt & Sprüngli",
    # ---- USA Tech / Mega Cap ----
    "AAPL": "Apple", "MSFT": "Microsoft", "NVDA": "Nvidia", "GOOGL": "Google (Alphabet)",
    "GOOG": "Google (Alphabet C)", "AMZN": "Amazon", "META": "Meta (Facebook)", "TSLA": "Tesla",
    "AVGO": "Broadcom", "ORCL": "Oracle", "AMD": "AMD", "INTC": "Intel",
    "QCOM": "Qualcomm", "TXN": "Texas Instruments", "MU": "Micron Technology",
    "AMAT": "Applied Materials", "LRCX": "Lam Research", "KLAC": "KLA Corp",
    "MRVL": "Marvell Technology", "ON": "ON Semiconductor", "ADI": "Analog Devices",
    "MCHP": "Microchip Technology", "SWKS": "Skyworks Solutions", "MPWR": "Monolithic Power",
    "ENPH": "Enphase Energy", "WOLF": "Wolfspeed", "ACLS": "Axcelis Technologies",
    "ONTO": "Onto Innovation", "RMBS": "Rambus", "CRUS": "Cirrus Logic", "MTSI": "MACOM Technology",
    "CSCO": "Cisco", "IBM": "IBM", "DELL": "Dell Technologies", "HPQ": "HP Inc",
    "HPE": "Hewlett Packard Enterprise", "ANET": "Arista Networks", "JNPR": "Juniper Networks",
    "FFIV": "F5 Networks", "CIEN": "Ciena", "PSTG": "Pure Storage", "NTAP": "NetApp",
    "WDC": "Western Digital", "STX": "Seagate Technology",
    # ---- USA Software / Cloud / SaaS ----
    "CRM": "Salesforce", "ADBE": "Adobe", "NOW": "ServiceNow", "WDAY": "Workday",
    "SNOW": "Snowflake", "DDOG": "Datadog", "ZS": "Zscaler", "CRWD": "CrowdStrike",
    "PANW": "Palo Alto Networks", "FTNT": "Fortinet", "OKTA": "Okta", "NET": "Cloudflare",
    "TEAM": "Atlassian", "MDB": "MongoDB", "HUBS": "HubSpot", "DOCN": "DigitalOcean",
    "GTLB": "GitLab", "BILL": "Bill.com", "PCTY": "Paylocity", "PATH": "UiPath",
    "NTNX": "Nutanix", "ESTC": "Elastic", "CFLT": "Confluent", "S": "SentinelOne",
    "TENB": "Tenable Holdings", "CYBR": "CyberArk",
    "TTD": "The Trade Desk", "PLTR": "Palantir", "SHOP": "Shopify",
    # ---- USA Internet / Plateformes ----
    "NFLX": "Netflix", "UBER": "Uber", "LYFT": "Lyft", "SNAP": "Snap",
    "PINS": "Pinterest", "TWTR": "Twitter (X)", "RDDT": "Reddit", "ABNB": "Airbnb",
    "DASH": "DoorDash", "COIN": "Coinbase", "RBLX": "Roblox", "U": "Unity Software",
    "EA": "Electronic Arts", "TTWO": "Take-Two Interactive", "ATVI": "Activision Blizzard",
    "MTCH": "Match Group", "IAC": "IAC", "EBAY": "eBay", "ETSY": "Etsy",
    "W": "Wayfair", "SPOT": "Spotify",
    # ---- USA Telecom / Media ----
    "T": "AT&T", "VZ": "Verizon", "TMUS": "T-Mobile US", "CMCSA": "Comcast",
    "DIS": "Walt Disney", "CHTR": "Charter Communications", "WBD": "Warner Bros Discovery",
    "PARA": "Parabolic Technologies", "FOX": "Fox Corp B", "FOXA": "Fox Corp A",
    # ---- USA Finance / Banques ----
    "JPM": "JPMorgan Chase", "BAC": "Bank of America", "WFC": "Wells Fargo",
    "GS": "Goldman Sachs", "MS": "Morgan Stanley", "C": "Citigroup",
    "BLK": "BlackRock", "SCHW": "Charles Schwab", "TFC": "Truist Financial",
    "USB": "U.S. Bancorp", "PNC": "PNC Financial Services",
    "COF": "Capital One", "DFS": "Discover Financial", "SYF": "Synchrony Financial",
    "ALLY": "Ally Financial", "V": "Visa", "MA": "Mastercard", "AXP": "American Express",
    "PYPL": "PayPal", "FIS": "Fidelity National Info", "FI": "Fiserv",
    "GPN": "Global Payments", "AFRM": "Affirm", "SQ": "Block",
    "ICE": "Intercontinental Exchange", "CME": "CME Group",
    "SPGI": "S&P Global", "MCO": "Moody’s", "MSCI": "MSCI",
    # ---- USA Assurances / Asset Managers ----
    "BRK-B": "Berkshire Hathaway B", "BRK-A": "Berkshire Hathaway A",
    "MET": "MetLife", "PRU": "Prudential Financial", "AFL": "Aflac",
    "TRV": "Travelers", "CB": "Chubb", "ALL": "Allstate", "PGR": "Progressive",
    "HIG": "Hartford Financial", "AON": "Aon", "MMC": "Marsh McLennan",
    "WTW": "Willis Towers Watson", "AJG": "Arthur J. Gallagher", "BRO": "Brown & Brown",
    "BX": "Blackstone", "KKR": "KKR & Co", "APO": "Apollo Global Management",
    "CG": "Carlyle Group", "ARES": "Ares Management", "BAM": "Brookfield Asset Management",
    # ---- USA Sante / Pharma ----
    "JNJ": "Johnson & Johnson", "UNH": "UnitedHealth Group", "PFE": "Pfizer",
    "ABBV": "AbbVie", "LLY": "Eli Lilly", "MRK": "Merck",
    "TMO": "Thermo Fisher Scientific", "ABT": "Abbott Laboratories", "MDT": "Medtronic",
    "BMY": "Bristol-Myers Squibb", "AMGN": "Amgen", "GILD": "Gilead Sciences",
    "BIIB": "Biogen", "REGN": "Regeneron", "VRTX": "Vertex Pharmaceuticals",
    "ILMN": "Illumina", "IQV": "IQVIA", "DHR": "Danaher", "BAX": "Baxter International",
    "BDX": "Becton Dickinson", "EW": "Edwards Lifesciences", "SYK": "Stryker",
    "ZBH": "Zimmer Biomet", "ISRG": "Intuitive Surgical", "BSX": "Boston Scientific",
    "HCA": "HCA Healthcare", "CNC": "Centene", "CVS": "CVS Health", "MCK": "McKesson",
    "CI": "Cigna", "HUM": "Humana", "MOH": "Molina Healthcare",
    "MRNA": "Moderna", "BNTX": "BioNTech", "NTLA": "Intellia Therapeutics",
    "BEAM": "Beam Therapeutics", "CRSP": "CRISPR Therapeutics", "TDOC": "Teladoc Health",
    # ---- USA Grande Conso / Retail ----
    "PG": "Procter & Gamble", "KO": "Coca-Cola", "PEP": "PepsiCo",
    "MDLZ": "Mondelez", "GIS": "General Mills", "K": "Kellanova",
    "CPB": "Campbell Soup", "CAG": "Conagra Brands", "HSY": "Hershey",
    "MKC": "McCormick", "SJM": "J.M. Smucker", "HRL": "Hormel Foods",
    "TSN": "Tyson Foods", "CL": "Colgate-Palmolive", "KMB": "Kimberly-Clark",
    "CHD": "Church & Dwight", "CLX": "Clorox", "MNST": "Monster Beverage",
    "PM": "Philip Morris", "MO": "Altria Group", "EL": "Estée Lauder",
    "WMT": "Walmart", "COST": "Costco", "TGT": "Target", "HD": "Home Depot",
    "LOW": "Lowe’s", "EBAY": "eBay", "ETSY": "Etsy", "W": "Wayfair",
    "ULTA": "Ulta Beauty", "TJX": "TJX Companies", "ROST": "Ross Stores",
    "BURL": "Burlington Stores", "FIVE": "Five Below", "DLTR": "Dollar Tree",
    "DG": "Dollar General", "KR": "Kroger", "SFM": "Sprouts Farmers Market",
    # ---- USA Restauration ----
    "MCD": "McDonald’s", "SBUX": "Starbucks", "CMG": "Chipotle Mexican Grill",
    "YUM": "Yum! Brands", "QSR": "Restaurant Brands International",
    "DRI": "Darden Restaurants", "TXRH": "Texas Roadhouse",
    "SHAK": "Shake Shack", "BROS": "Dutch Bros",
    # ---- USA Mode / Sport ----
    "NKE": "Nike", "LULU": "Lululemon Athletica", "DECK": "Deckers Outdoor",
    "SKX": "Skechers", "PVH": "PVH Corp", "RL": "Ralph Lauren",
    "TPR": "Tapestry", "CPRI": "Capri Holdings", "HBI": "Hanesbrands",
    # ---- USA Automobile ----
    "TSLA": "Tesla", "GM": "General Motors", "F": "Ford Motor",
    "RIVN": "Rivian Automotive", "LCID": "Lucid Motors",
    "NIO": "Nio", "LI": "Li Auto", "XPEV": "XPeng",
    # ---- USA Voyages / Hotels / Casinos ----
    "MAR": "Marriott International", "HLT": "Hilton Worldwide", "H": "Hyatt Hotels",
    "MGM": "MGM Resorts", "WYNN": "Wynn Resorts", "LVS": "Las Vegas Sands",
    "RCL": "Royal Caribbean", "CCL": "Carnival", "NCLH": "Norwegian Cruise Line",
    "DAL": "Delta Air Lines", "AAL": "American Airlines", "UAL": "United Airlines",
    "LUV": "Southwest Airlines", "BKNG": "Booking Holdings", "EXPE": "Expedia",
    # ---- USA Energie / Petrole / Gaz ----
    "XOM": "ExxonMobil", "CVX": "Chevron", "COP": "ConocoPhillips",
    "SLB": "SLB Schlumberger", "EOG": "EOG Resources", "MPC": "Marathon Petroleum",
    "VLO": "Valero Energy", "PSX": "Phillips 66", "HES": "Hess",
    "DVN": "Devon Energy", "FANG": "Diamondback Energy", "BKR": "Baker Hughes",
    "HAL": "Halliburton", "OXY": "Occidental Petroleum", "APA": "APA Corp",
    "CTRA": "Coterra Energy", "AR": "Antero Resources", "CHK": "Chesapeake Energy",
    # ---- USA Energie propre ----
    "FSLR": "First Solar", "RUN": "Sunrun", "ARRY": "Array Technologies",
    "CWEN": "Clearway Energy", "AES": "AES Corp", "NEP": "NextEra Energy Partners",
    "BE": "Bloom Energy", "PLUG": "Plug Power", "BLDP": "Ballard Power",
    # ---- USA Utilities ----
    "NEE": "NextEra Energy", "DUK": "Duke Energy", "SO": "Southern Company",
    "D": "Dominion Energy", "AEP": "American Electric Power", "EXC": "Exelon",
    "SRE": "Sempra Energy", "PCG": "PG&E", "ED": "Consolidated Edison",
    "XEL": "Xcel Energy", "WEC": "WEC Energy", "ES": "Eversource Energy",
    "PPL": "PPL Corp", "CMS": "CMS Energy", "ETR": "Entergy",
    "CEG": "Constellation Energy", "VST": "Vistra",
    # ---- USA Industrie / Defense ----
    "SPCX": "SpaceX",
    "BA": "Boeing", "CAT": "Caterpillar", "GE": "GE Aerospace", "HON": "Honeywell",
    "MMM": "3M", "LMT": "Lockheed Martin", "RTX": "RTX Raytheon",
    "NOC": "Northrop Grumman", "GD": "General Dynamics", "HII": "Huntington Ingalls",
    "AXON": "Axon Enterprise", "LHX": "L3Harris", "KTOS": "Kratos Defense",
    "BWXT": "BWX Technologies", "HEI": "Heico", "TDG": "TransDigm",
    "EMR": "Emerson Electric", "ETN": "Eaton", "ROK": "Rockwell Automation",
    "AME": "AMETEK", "PH": "Parker Hannifin", "ITW": "Illinois Tool Works",
    "DOV": "Dover", "IR": "Ingersoll Rand", "XYL": "Xylem",
    "IDEX": "IDEX Corp", "TRMB": "Trimble",
    # ---- USA Transport / Logistique ----
    "UNP": "Union Pacific", "CSX": "CSX Corp", "NSC": "Norfolk Southern",
    "CHRW": "C.H. Robinson", "ODFL": "Old Dominion Freight", "SAIA": "Saia",
    "XPO": "XPO Logistics", "JBHT": "J.B. Hunt Transport", "WERN": "Werner Enterprises",
    "GXO": "GXO Logistics", "FDX": "FedEx", "UPS": "United Parcel Service",
    # ---- USA Materiaux ----
    "LIN": "Linde", "APD": "Air Products", "SHW": "Sherwin-Williams",
    "PPG": "PPG Industries", "IFF": "International Flavors", "EMN": "Eastman Chemical",
    "RPM": "RPM International", "PKG": "Packaging Corp", "IP": "International Paper",
    "SEE": "Sealed Air", "BALL": "Ball Corp", "CCK": "Crown Holdings", "OLN": "Olin Corp",
    "CE": "Celanese", "ALB": "Albemarle", "FCX": "Freeport-McMoRan", "NEM": "Newmont",
    "AA": "Alcoa", "CLF": "Cleveland-Cliffs", "X": "U.S. Steel", "NUE": "Nucor",
    "STLD": "Steel Dynamics", "CF": "CF Industries", "MOS": "Mosaic",
    # ---- USA REITs ----
    "AMT": "American Tower", "PLD": "Prologis", "EQIX": "Equinix", "CCI": "Crown Castle",
    "SPG": "Simon Property Group", "O": "Realty Income", "PSA": "Public Storage",
    "EQR": "Equity Residential", "AVB": "AvalonBay Communities", "DLR": "Digital Realty",
    "VTR": "Ventas", "WELL": "Welltower", "ARE": "Alexandria Real Estate", "BXP": "BXP Inc",
    "KIM": "Kimco Realty", "REG": "Regency Centers", "NNN": "NNN REIT", "ADC": "Agree Realty",
    "STAG": "STAG Industrial", "VICI": "VICI Properties", "GLPI": "Gaming & Leisure Properties",
    "SUI": "Sun Communities", "ELS": "Equity Lifestyle", "UDR": "UDR",
    "CPT": "Camden Property", "ESS": "Essex Property Trust", "MAA": "Mid-America Apartment",
    # ---- Asie Japon ----
    "7203.T": "Toyota", "9984.T": "SoftBank Group", "6758.T": "Sony", "6861.T": "Keyence",
    "7974.T": "Nintendo", "9433.T": "KDDI", "6367.T": "Daikin", "8306.T": "Mitsubishi UFJ",
    "9432.T": "NTT", "6954.T": "Fanuc", "8035.T": "Tokyo Electron",
    "4063.T": "Shin-Etsu Chemical", "7741.T": "Hoya", "2914.T": "Japan Tobacco",
    "8766.T": "Tokio Marine",
    # ---- Asie Hong Kong / Chine ----
    "9988.HK": "Alibaba", "0700.HK": "Tencent", "0941.HK": "China Mobile",
    "1299.HK": "AIA Group", "0939.HK": "China Construction Bank", "9618.HK": "JD.com",
    "3690.HK": "Meituan", "2318.HK": "Ping An Insurance", "1810.HK": "Xiaomi",
    "0388.HK": "HKEX Hong Kong Exchanges",
    # ---- Asie Coree du Sud ----
    "005930.KS": "Samsung Electronics", "000660.KS": "SK Hynix", "035420.KS": "NAVER",
    "051910.KS": "LG Chem", "005380.KS": "Hyundai Motor", "000270.KS": "Kia",
    # ---- Asie Inde ----
    "RELIANCE.NS": "Reliance Industries", "TCS.NS": "Tata Consultancy Services",
    "INFY.NS": "Infosys", "HDFCBANK.NS": "HDFC Bank", "ICICIBANK.NS": "ICICI Bank",
    "WIPRO.NS": "Wipro", "HINDUNILVR.NS": "Hindustan Unilever", "ITC.NS": "ITC Ltd",
    "TATAMOTORS.NS": "Tata Motors", "BAJFINANCE.NS": "Bajaj Finance",
    # ---- Crypto ----
    "BTC-USD": "Bitcoin", "ETH-USD": "Ethereum", "BNB-USD": "BNB Binance Coin",
    "XRP-USD": "XRP Ripple", "SOL-USD": "Solana", "ADA-USD": "Cardano",
    "DOGE-USD": "Dogecoin", "TRX-USD": "TRON", "TON-USD": "TON Token", "AVAX-USD": "Avalanche",
    "DOT-USD": "Polkadot", "MATIC-USD": "Polygon MATIC", "ATOM-USD": "Cosmos",
    "NEAR-USD": "NEAR Protocol", "APT-USD": "Aptos", "ARB-USD": "ARbit",
    "OP-USD": "Optimism", "SUI-USD": "Sui", "SEI-USD": "Sei", "INJ-USD": "Injective",
    "UNI-USD": "Uniswap", "LINK-USD": "Chainlink", "AAVE-USD": "Aave",
    "MKR-USD": "Maker", "CRV-USD": "Curve DAO", "COMP-USD": "Compound",
    "BAL-USD": "Balancer", "SNX-USD": "Synthetix", "1INCH-USD": "1inch",
    "SUSHI-USD": "SushiSwap", "FIL-USD": "Filecoin", "GRT-USD": "The Graph",
    "LPT-USD": "Livepeer", "RNDR-USD": "Render Token", "AR-USD": "Arweave",
    "AXS-USD": "Axie Infinity", "SAND-USD": "The Sandbox", "MANA-USD": "Decentraland",
    "ENJ-USD": "Enjin Coin", "GALA-USD": "Gala Games", "USDT-USD": "Tether USDT",
    "USDC-USD": "USD Coin", "DAI-USD": "DAI Stablecoin", "LTC-USD": "Litecoin",
    "BCH-USD": "Bitcoin Cash", "XLM-USD": "Stellar", "ALGO-USD": "Algorand",
    "VET-USD": "VeChain", "HBAR-USD": "Hedera", "EOS-USD": "EOS",
    "XMR-USD": "Monero", "ZEC-USD": "Zcash", "DASH-USD": "Dash",
    # ---- Matieres premieres ----
    "CL=F": "Pétrole brut WTI", "NG=F": "Gaz naturel", "BZ=F": "Pétrole Brent",
    "RB=F": "Essence RBOB", "HO=F": "Fioul domestique", "GC=F": "Or",
    "SI=F": "Argent", "PL=F": "Platine", "PA=F": "Palladium",
    "HG=F": "Cuivre", "ALI=F": "Aluminium", "ZN=F": "Obligation américaine à 10 ans",
    "PB=F": "Plomb", "NI=F": "Nickel", "ZC=F": "Maïs", "ZW=F": "Blé",
    "ZS=F": "Soja", "KC=F": "Café", "SB=F": "Sucre", "CT=F": "Coton",
    "CC=F": "Cacao", "OJ=F": "Jus d’orange", "LBS=F": "Bois d’œuvre",
    "LE=F": "Bœuf vif", "GF=F": "Bœuf à l’engrais", "HE=F": "Porc maigre",
    "LBR=F": "Bois d’œuvre",
    # ---- Devises : la première contre la seconde ----
    "EURUSD=X": "Euro/dollar", "GBPUSD=X": "Livre/dollar", "USDJPY=X": "Dollar/yen",
    "USDCHF=X": "Dollar/franc suisse", "AUDUSD=X": "Dollar australien/dollar",
    "USDCAD=X": "Dollar/dollar canadien", "NZDUSD=X": "Dollar néo-zélandais/dollar",
    "EURGBP=X": "Euro/livre",
    # ---- Les symboles d'aujourd'hui d'actifs qui en ont changé (voir REMPLACES) ----
    "^KS11": "KOSPI Corée du Sud", "FTSEMIB.MI": "FTSE MIB", "STMPA.PA": "STMicroelectronics",
    "FDJU.PA": "FDJ United", "SK.PA": "SEB", "ATO.PA": "Atos", "SHELL.AS": "Shell", "APAM.AS": "Aperam",
    "HEI.DE": "Heidelberg Materials", "FLUT": "Flutter Entertainment", "RED.MC": "Redeia",
    "STMMI.MI": "STMicroelectronics", "ROP.SW": "Roche", "XYZ": "Block", "MRSH": "Marsh McLennan",
    "FISV": "Fiserv", "P": "Everpure", "EXE": "Expand Energy", "IEX": "IDEX Corp",
    "XIFR": "XPLR Infrastructure", "TMPV.NS": "Tata Motors Voitures", "TMCV.NS": "Tata Motors Utilitaires",
    "ZM": "Zoom",
    "POL28321-USD": "Polygon", "APT21794-USD": "Aptos", "ARB11841-USD": "Arbitrum",
    "SUI20947-USD": "Sui", "UNI7083-USD": "Uniswap", "COMP5692-USD": "Compound",
    "GRT6719-USD": "The Graph", "RENDER-USD": "Render", "S32684-USD": "Sonic (ex-Fantom)",
}
# Les cryptos ajoutées par le site (voir _universe.py) ont leur nom là-bas : sans
# cette ligne, dix-sept d'entre elles s'affichaient sous leur symbole.
for _s, _n in EXTRA_CRYPTO.items():
    SYMBOL_NAMES.setdefault(_s, _n)


class AssetRequestCreate(BaseModel):
    symbol: str
    asset_name: Optional[str] = None
    asset_type: Optional[str] = None  # stock, crypto, commodity, forex
    reason: Optional[str] = None


async def _fetch_quote_data(symbol: str) -> Optional[dict]:
    """Return best-effort quote data for a symbol, or None if unavailable."""
    symbol = symbol.upper()
    from config import POLYGON_API_KEY, TWELVEDATA_API_KEY
    from ._prices import _yf_to_td

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            # International stock via Twelve Data
            base, exchange = _yf_to_td(symbol)
            if base and exchange and TWELVEDATA_API_KEY:
                r = await client.get(
                    "https://api.twelvedata.com/quote",
                    params={"symbol": f"{base}:{exchange}", "apikey": TWELVEDATA_API_KEY}
                )
                if r.status_code == 200:
                    d = r.json()
                    if "close" in d:
                        price = float(d.get("close") or 0)
                        prev_close = float(d.get("previous_close") or price)
                        change = float(d.get("percent_change") or 0)
                        fw = d.get("fifty_two_week", {})
                        return {
                            "symbol": symbol,
                            "name": d.get("name", symbol),
                            "price": round(price, 4),
                            "change": round(change, 2),
                            "change_amount": round(price - prev_close, 4),
                            "high": float(d.get("high") or 0),
                            "low": float(d.get("low") or 0),
                            "open": float(d.get("open") or 0),
                            "volume": int(float(d.get("volume") or 0)),
                            "market_cap": None,
                            "pe_ratio": None,
                            "52w_high": float(fw.get("high") or 0) if fw else None,
                            "52w_low": float(fw.get("low") or 0) if fw else None,
                        }

            # US stock via Polygon.io
            if POLYGON_API_KEY:
                r = await client.get(
                    f"https://api.polygon.io/v2/snapshot/locale/us/markets/stocks/tickers/{symbol}",
                    params={"apiKey": POLYGON_API_KEY}
                )
                if r.status_code == 200:
                    t = r.json().get("ticker", {})
                    day = t.get("day", {})
                    prev = t.get("prevDay", {})
                    price = day.get("c") or t.get("lastTrade", {}).get("p") or 0
                    prev_c = prev.get("c") or 0
                    change = ((price - prev_c) / prev_c * 100) if prev_c else 0
                    if price:
                        return {
                            "symbol": symbol,
                            "name": SYMBOL_NAMES.get(symbol, symbol),
                            "price": round(float(price), 4),
                            "change": round(change, 2),
                            "change_amount": round(float(price) - float(prev_c), 4),
                            "high": float(day.get("h") or 0),
                            "low": float(day.get("l") or 0),
                            "open": float(day.get("o") or 0),
                            "volume": int(day.get("v") or 0),
                            "market_cap": None,
                            "pe_ratio": None,
                            "52w_high": None,
                            "52w_low": None,
                        }
    except Exception:
        # Fall through to yfinance
        pass

    # Fallback: yfinance (no API key needed)
    from ._prices import fetch_prices as _fetch_yf
    prices = await _fetch_yf([symbol])
    p = prices.get(symbol)
    if p and p.get("price"):
        return {
            "symbol": symbol,
            "name": SYMBOL_NAMES.get(symbol, symbol),
            "price": round(float(p["price"]), 4),
            "change": round(float(p.get("change", 0)), 2),
            "change_amount": 0.0,
            "high": 0.0,
            "low": 0.0,
            "open": 0.0,
            "volume": int(p.get("volume", 0)),
            **({"echeance": p["echeance"]} if p.get("echeance") else {}),
            "market_cap": None,
            "pe_ratio": None,
            "52w_high": None,
            "52w_low": None,
        }

    return None


@router.get("/list")
async def get_markets():
    """Get all available markets, with the size of each scannable universe.

    The counts go through extend_market so they match what a scan actually
    walks, and the union is reported too: "all assets" is over 900 symbols, which
    is a minute of scanning — the user should see that before spending their
    one daily scan on it rather than after.
    """
    out, union = [], set()
    for key, market in MARKETS.items():
        assets = extend_market(key, list(market["assets"]))
        union |= set(assets)
        out.append({
            "key": key,
            "name": market["name"],
            "description": market.get("description", market["name"]),
            "asset_count": len(assets),
            "always_open": market.get("always_open", False),
        })
    return {"markets": out, "all_asset_count": len(union)}


# ── Le catalogue ─────────────────────────────────────────────────────────────
#
# Tous les actifs que le site montre, avec leur nom, leur place et leur devise.
# La liste de départ (MARKETS) est écrite dans config.py ; les symboles, eux,
# changent : une entreprise est rachetée, une cotation déménage, et l'écran
# affichait une ligne sans prix. Tous les symboles ont été demandés à Yahoo le
# 24 décembre 2026, et le nom rendu comparé au nôtre.

# L'actif existe toujours, sous un autre symbole.
REMPLACES: dict[str, str] = {
    "^KOSPI": "^KS11", "^FTSEMIB": "FTSEMIB.MI", "MATIC-USD": "POL28321-USD", "LBS=F": "LBR=F",
    "STM.PA": "STMPA.PA", "FDJ.PA": "FDJU.PA", "SEB.PA": "SK.PA", "ATOS.PA": "ATO.PA",
    "SHEL.AS": "SHELL.AS", "APAM.BR": "APAM.AS", "HEIDELG.DE": "HEI.DE", "FLTR.L": "FLUT",
    "REE.MC": "RED.MC", "STM.MI": "STMMI.MI", "ROG.SW": "ROP.SW", "TATAMOTORS.NS": "TMPV.NS",
    "SQ": "XYZ", "MMC": "MRSH", "FI": "FISV", "PSTG": "P", "CHK": "EXE", "IDEX": "IEX", "NEP": "XIFR",
    # Le symbole court répond, mais pour une autre crypto : ARB-USD est « ARbit »,
    # à 0,0006 dollar, et non Arbitrum.
    "ARB-USD": "ARB11841-USD", "APT-USD": "APT21794-USD", "SUI-USD": "SUI20947-USD",
    "UNI-USD": "UNI7083-USD", "COMP-USD": "COMP5692-USD", "GRT-USD": "GRT6719-USD",
    "RNDR-USD": "RENDER-USD", "FTM-USD": "S32684-USD",
}

MASQUES: frozenset[str] = frozenset({
    # Rachetés, fusionnés ou retirés de la cote : plus aucun cours, ou un dernier cours figé.
    "CNP.PA", "ILD.PA", "TKWY.AS", "GLPG.AS", "HL.L", "1COV.DE", "CFLT", "CYBR", "TWTR", "EA", "ATVI",
    "IAC", "JNPR", "DFS", "K", "SKX", "HBI", "HES", "CTRA", "SEE", "X", "EQR", "AVB", "WBD", "AES",
    # Le symbole désigne désormais autre chose : Parabolic Technologies, une
    # obligation d'État (et non le zinc), un autre jeton que Toncoin.
    "PARA", "ZN=F", "TON-USD",
    # Plus de contrat suivi chez Yahoo.
    "PB=F", "NI=F",
    # Un prix, mais aucun historique : la fiche n'aurait pas de courbe.
    "^SBF120", "CC=F", "GALA-USD",
})

# Rangés dans aucune liste de départ, et pourtant attendus.
_AJOUTS: dict[str, tuple[str, ...]] = {"EUROPE": ("TE.PA",), "ASIA": ("TMCV.NS",)}
# Livrés avec le code (_actifs_ajoutes.py) : leur nom vaut partout dès l'import, dans le catalogue comme dans les pages.
for _s, _nom, _m in ACTIFS_LIVRES:
    SYMBOL_NAMES.setdefault(_s, _nom)
    _AJOUTS[_m] = (*_AJOUTS.get(_m, ()), _s)

# Deux indices dont le symbole ressemble à celui d'une action.
_INDICES_SANS_ACCENT = frozenset({"FTSEMIB.MI", "000001.SS"})

_CLASSES = {"ACTION": "action", "INDICE": "indice", "CRYPTO": "crypto", "MATIERE": "matiere"}
_MONDE_DE_PLACE = {"NEWYORK": "usa", "TOKYO": "asie", "HONGKONG": "asie", "SEOUL": "asie",
                   "SHANGHAI": "asie", "MUMBAI": "asie"}
_DEVISE_DE_PLACE = {"NEWYORK": "USD", "LONDRES": "GBP", "ZURICH": "CHF", "TOKYO": "JPY", "HONGKONG": "HKD",
                    "SEOUL": "KRW", "SHANGHAI": "CNY", "MUMBAI": "INR"}
# Les places que le scanner ne connaît pas, mais qu'une demande d'actif peut ajouter.
_AUTRES_PLACES = {
    ".ST": ("Stockholm", "europe", "SEK"), ".CO": ("Copenhague", "europe", "DKK"), ".OL": ("Oslo", "europe", "NOK"),
    ".HE": ("Helsinki", "europe", "EUR"), ".VI": ("Vienne", "europe", "EUR"),
    ".TW": ("Taipei", "asie", "TWD"), ".SI": ("Singapour", "asie", "SGD"), ".AX": ("Sydney", "asie", "AUD"),
}
# Cotés en centièmes : cents de dollar le boisseau ou la livre, pence à Londres.
_EN_CENTS = frozenset({"ZC=F", "ZW=F", "ZS=F", "KC=F", "SB=F", "CT=F", "OJ=F", "LE=F", "GF=F", "HE=F"})
# Un fonds dont le nom ne le dit pas.
_FONDS = frozenset({"QQQ"})
# À Londres, mais cotée en dollars entiers.
_LONDRES_EN_DOLLARS = frozenset({"CPG.L"})


def fiche_catalogue(symbol: str) -> dict:
    """La ligne d'un actif. `echelle` (100) n'y est que si le cours est en centièmes de sa devise."""
    s = symbol.upper()
    nom = SYMBOL_NAMES.get(s)
    if not nom or nom == s:  # un actif accepté par l'administration sans nom
        nom = re.sub(r"(-USD|=[FX]|\.[A-Z]+)$", "", s).lstrip("^")
    if s.endswith("=X"):
        return {"symbol": s, "nom": nom, "classe": "devise", "place": "Devises", "monde": "devises",
                "devise": s[3:6] if len(s) == 8 else "USD"}
    classe, place = classify(s)
    if classe == "CRYPTO" or s.endswith("-EUR"):
        return {"symbol": s, "nom": nom, "classe": "crypto", "place": "Crypto", "monde": "crypto",
                "devise": s[-3:]}
    if classe == "MATIERE":
        return {"symbol": s, "nom": nom, "classe": "matiere", "place": "Matières premières", "monde": "or",
                "devise": "USD", **({"echelle": 100} if s in _EN_CENTS else {})}
    if s in _INDICES_SANS_ACCENT:
        classe = "INDICE"
    ailleurs = _AUTRES_PLACES.get(s[s.rfind("."):]) if "." in s else None
    ou, monde, devise = ailleurs or ("Europe" if place == "EUROPE" else PLACES[place]["label"],
                                     _MONDE_DE_PLACE.get(place, "europe"), _DEVISE_DE_PLACE.get(place, "EUR"))
    if s in _LONDRES_EN_DOLLARS:
        devise = "USD"
    out = {"symbol": s, "nom": nom, "classe": _CLASSES[classe], "place": ou, "monde": monde, "devise": devise}
    if classe == "ACTION" and (s in _FONDS or re.search(r"\bETF\b", nom)):
        out["classe"] = "fonds"
    # Un indice se dit en points, jamais en pence.
    if classe == "ACTION" and place == "LONDRES" and not ailleurs and devise == "GBP":
        out["echelle"] = 100
    return out


# Construit une fois au premier appel : la liste ne change pas entre deux
# requêtes, et normaliser neuf cents noms à chaque frappe coûtait plus cher que
# la recherche elle-même. Accepter un actif dans l'administration vide `_INDEX`
# (_actifs_ajoutes.py), et tout se reconstruit à la demande suivante.
_INDEX: list = []
_PLACE: dict = {}
_CATALOGUE: list[dict] = []


def _index_recherche():
    global _INDEX, _CATALOGUE
    if not _INDEX:
        place: dict[str, str] = {}
        for market_key, market in MARKETS.items():
            for sym in [*extend_market(market_key, list(market["assets"])), *_AJOUTS.get(market_key, ())]:
                sym = REMPLACES.get(sym.upper(), sym.upper())
                if sym not in MASQUES and sym not in STABLECOINS:
                    place.setdefault(sym, market_key)
        for sym in SYMBOL_NAMES:
            if sym.endswith("=X"):
                place.setdefault(sym, "FOREX")
        _PLACE.clear()
        _PLACE.update(place)
        _CATALOGUE = [fiche_catalogue(sym) for sym in place]
        _INDEX = preparer([(a["symbol"], a["nom"]) for a in _CATALOGUE])
    return _INDEX


def catalogue_actifs() -> list[dict]:
    """Les actifs que le site montre, à lire sans les modifier."""
    _index_recherche()
    return _CATALOGUE


@router.get("/catalogue")
@limiter.limit("30/minute")
async def get_catalogue(request: Request):
    """Tous les actifs, sans leur prix : de quoi remplir les listes et la recherche."""
    # Les noms d'usage (« google », « louis vuitton ») voyagent avec : la façade cherche sans rappeler le serveur.
    cotes = {a["symbol"] for a in catalogue_actifs()}
    surnoms = {k: v for k, v in ALIAS.items() if v in cotes}
    return Response(json.dumps({"actifs": catalogue_actifs(), "surnoms": surnoms}, ensure_ascii=False, separators=(",", ":")),
                    media_type="application/json", headers={"Cache-Control": "public, max-age=86400"})


@router.get("/search")
@limiter.limit("30/minute")
async def search_assets(request: Request, q: str = Query(..., min_length=2, max_length=100)):
    """Search assets — catalogue local uniquement (actifs inscrits sur TDB).

    Le classement vit dans `_search.py`. L'ancienne version testait trois
    sous-chaînes : mesurée sur cinquante-quatre requêtes réalistes, elle
    trouvait le bon actif du premier coup une fois sur deux et ne rendait
    RIEN DU TOUT dans vingt-cinq cas — dont « google », « facebook » et
    « société générale », qui sont correctement orthographiés.
    """
    index = _index_recherche()
    resultats = chercher(q, index, limite=15)
    return {"results": [
        {
            "symbol": sym,
            "name": SYMBOL_NAMES.get(sym, sym),
            "exchange": _PLACE.get(sym, ""),
            "type": "EQUITY",
            # Le score est renvoyé pour que l'écran puisse distinguer une
            # correspondance franche d'un rattrapage de faute de frappe.
            "score": round(sc, 3),
        }
        for sym, sc in resultats
    ]}


@router.get("/my-requests")
async def get_my_asset_requests(
    current_user: dict = Depends(get_current_user)
):
    """Get user's asset requests"""
    user_id = current_user.get("id")

    requests = await execute_query("""
        SELECT * FROM asset_requests
        WHERE user_id = ?
        ORDER BY created_at DESC
    """, (user_id,))

    return {"requests": requests or []}


@router.get("/prices")
async def get_prices(symbols: str = Query(..., description="Comma-separated symbols")):
    """Return live prices for any symbol type (US, crypto, indices, commodities, international)."""
    from ._prices import fetch_prices

    raw = [s.strip() for s in symbols.split(",")]
    raw = [s for s in raw if _SYMBOL_RE.match(s.upper())][:50]
    if not raw:
        return {"prices": {}}

    prices = await fetch_prices(raw)
    maintenant = datetime.now(timezone.utc)
    lu = maintenant.isoformat(timespec="seconds")
    # `jour` : la bougie du jour à laquelle ce cours appartient, écrite comme son
    # `t` dans /series. La page ne le pose que sur celle-là, jamais sur la veille.
    # `seance` : ce que cette séance a déjà fait, quand la source le dit (_prices.py).
    return {"prices": {s: {**_sans_fausse_variation(s, p, maintenant), "heure": p.get("heure") or lu,
                           "jour": int(datetime.combine(jour_du_cours(s, p, maintenant), heure_du_jour.min,
                                                        timezone.utc).timestamp() * 1000)}
                       for s, p in prices.items()}}


def _sans_fausse_variation(s: str, p: dict, maintenant: datetime) -> dict:
    """Un contrat à terme le jour où il change d'échéance : `contrat`, et une variation juste, ou nulle."""
    out = {k: v for k, v in p.items() if k not in ("non_verifie", "cote_le")}
    if p.get("non_verifie") and _contrats.premier_jour(s.upper(), jour_de_seance(s, maintenant)):
        out |= {"change": None, "contrat": True}
    if out.get("contrat"):
        out.pop("seance", None)  # la séance d'un autre contrat ne se pose pas sur les bougies de l'ancien
    return out


# ── Les bougies d'une liste ──────────────────────────────────────────────────

_FIN = ("5m", "15m", "1h")
MAX_SERIES, MAX_SERIES_FIN = 60, 6


def _periode_possible(period: str, interval: str) -> str:
    """La plus longue période que la source garde pour ce découpage.

    Soixante jours en 5 et 15 minutes, deux ans à l'heure. Au-delà elle ne rend
    rien du tout : mieux vaut les bougies qui existent, et la série dit
    elle-même quand elle commence.
    """
    if interval in ("5m", "15m") and period not in ("1d", "5d", "1mo"):
        return "60d"
    if interval == "1h" and period in ("5y", "10y", "max"):
        return "2y"
    return period


def bougies(df, symbol: str, interval: str, mini: int = 0) -> dict | None:
    """Un tableau de cours en listes : t (ms), o, h, l, c, v, seances, jours. None : rien à dessiner.

    `seances` : le rang de la première bougie de chaque séance. `jours` : sa date,
    écrite comme le `t` d'une bougie du jour. Une séance, c'est une bougie du jour.

    Ce qui est gardé et comment c'est arrondi : `bougies_nettes` (_prices.py).
    """
    import pandas as pd
    from ._prices import bougies_nettes
    if df is None or df.empty:
        return None
    horaire = horaire_de(symbol)
    s = symbol.upper()
    par_jour = interval in ("1d", "5d", "1wk", "1mo", "3mo")

    quand = pd.DatetimeIndex(df.index)
    if par_jour:
        # Le jour que porte la bougie est celui de sa place. Yahoo la date de
        # minuit là-bas : douze heures plus tard, on est au milieu du bon jour
        # partout (même règle que `dateDeBougie`, lib/seances.ts).
        if quand.tz is not None:
            quand = (quand.tz_convert(horaire.fuseau if horaire else "UTC")
                     + pd.Timedelta(hours=12)).tz_localize(None)
        quand = quand.normalize()
    else:
        if quand.tz is None:
            # La source de secours écrit l'heure de la place, sans le dire.
            fuseau = horaire.fuseau if horaire and not s.endswith("=X") else "UTC"
            quand = quand.tz_localize(fuseau, ambiguous="NaT", nonexistent="shift_forward")
        quand = quand.tz_convert("UTC").tz_localize(None)

    bon, *listes = bougies_nettes(df, s, mini)
    quand = quand[bon]
    date = ~np.asarray(quand.isna())
    if not date.any():
        return None
    t = quand[date].as_unit("ms").asi8
    # Dans l'ordre, et une seule bougie par instant : la dernière reçue.
    ordre = np.argsort(t, kind="stable")
    t = t[ordre]
    garde = np.append(t[1:] != t[:-1], True)
    t = t[garde]
    o, h, l, c, volume = (x[date][ordre][garde] for x in listes)

    seances = jours = None
    if not par_jour:
        fuseau, avance = cadran_du_jour(s)
        jour = pd.DatetimeIndex(pd.to_datetime(t, unit="ms", utc=True)).tz_convert(fuseau).tz_localize(None)
        jour = (jour + pd.Timedelta(minutes=avance)).normalize().as_unit("ms").asi8
        seances = [0, *(np.flatnonzero(jour[1:] != jour[:-1]) + 1).tolist()]
        jours = jour[seances].tolist()
    return {"t": t.tolist(), "o": o.tolist(), "h": h.tolist(), "l": l.tolist(), "c": c.tolist(),
            "v": volume.astype("int64").tolist() if (volume > 0).any() else None,
            "seances": seances, "jours": jours}


# Chaque série, déjà écrite en JSON. L'écrire coûte plus que la lire en cache :
# une liste rouverte ne fait que recoller des morceaux. La clé porte l'heure de
# lecture des bougies, donc un morceau périmé ne ressort jamais.
_MORCEAUX: dict[tuple, tuple[tuple, bytes | None]] = {}
_MORCEAUX_MAX = 300


def _ecrire_series(frames: dict, period: str, interval: str, en_trait: bool = False, cotes: dict | None = None) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    for sym, df in frames.items():
        cle = (sym, period, "trait" if en_trait else interval)
        source = df.attrs.get("source") or "yahoo"
        terme = sym.endswith("=F") and interval == "1d" and not en_trait
        raccord = df.attrs.get("raccord") if not en_trait else None
        empreinte = (df.attrs.get("lu"), source, (cotes or {}).get(sym) if terme else None)
        garde = _MORCEAUX.get(cle)
        if garde and garde[0] == empreinte and empreinte[0] is not None:
            morceau = garde[1]
        else:
            b = bougies(df, sym, interval)
            if b and terme:
                b["contrats"] = _contrats.rangs(sym, [datetime.fromtimestamp(t / 1000, timezone.utc).date() for t in b["t"]], cotes or {}, raccord)
            elif b and raccord is not None:
                b["contrats"] = [r for r in [bisect_left(b["t"], raccord)] if 0 < r < len(b["t"])]
            dit = trait(b) if b and en_trait else {**b, "source": source} if b else None
            morceau = json.dumps(dit, separators=(",", ":"), allow_nan=False).encode() if dit else None
            while len(_MORCEAUX) >= _MORCEAUX_MAX:
                # Deux fils peuvent vider le même en même temps : `None` évite l'erreur.
                _MORCEAUX.pop(next(iter(list(_MORCEAUX))), None)
            _MORCEAUX[cle] = (empreinte, morceau)
        if morceau:
            out[sym] = morceau
    return out


@router.get("/series")
@limiter.limit("60/minute")
async def get_series(
    request: Request,
    symbols: str = Query(..., max_length=2000),
    period: str = Query(default="1y", pattern="^(5d|1mo|3mo|6mo|1y|13mo|2y|5y|10y|max)$"),
    interval: str = Query(default="1d", pattern="^(5m|15m|1h|1d|1wk)$"),
    current_user: dict = Depends(get_current_user),
):
    """Les bougies de plusieurs actifs en un appel.

    `contrats` (contrats à terme) : les rangs dont le prix ne se compare pas au
    précédent, parce que l'échéance a changé (_contrats.py).

    Un actif sans données n'est pas une erreur : il est dans `manquants`, et les
    autres arrivent.
    """
    from ._prices import series_ohlcv

    voulus = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))
    maxi = MAX_SERIES_FIN if interval in _FIN else MAX_SERIES
    if len(voulus) > maxi:
        raise HTTPException(status_code=400, detail=f"{maxi} actifs au plus à la fois.")
    valides = [s for s in voulus if _SYMBOL_RE.match(s)]
    periode = _periode_possible(period, interval)
    frames = await series_ohlcv(valides, periode, interval) if valides else {}
    cotes = _contrats.cotes() if interval == "1d" else {}
    # L'écriture est un calcul : dans un fil, pour ne pas arrêter le reste du site.
    ecrites = await asyncio.get_running_loop().run_in_executor(None, _ecrire_series, frames, periode, interval, False, cotes)
    corps = b",".join(json.dumps(s).encode() + b":" + ecrites[s] for s in voulus if s in ecrites)
    manquants = json.dumps([s for s in voulus if s not in ecrites]).encode()
    return Response(b'{"series":{' + corps + b'},"manquants":' + manquants + b"}",
                    media_type="application/json")


# ── Les petites courbes des listes ───────────────────────────────────────────

_POINTS_TRAIT = 28


def trait(b: dict, points: int = _POINTS_TRAIT) -> list[float]:
    """La dernière séance en quelques prix, le dernier compris.

    À peine ouverte, elle garde la fin de la précédente : deux points ne font
    pas une courbe."""
    c = b["c"][min(b["seances"][-1], max(0, len(b["c"]) - 8)):]
    if len(c) <= points:
        return c
    pas = (len(c) - 1) / (points - 1)
    return [c[round(i * pas)] for i in range(points)]


@router.get("/traits")
@limiter.limit("60/minute")
async def get_traits(request: Request, symbols: str = Query(..., max_length=2000),
                     current_user: dict = Depends(get_current_user)):
    """La journée de chaque actif d'une liste, juste de quoi la dessiner en petit.

    Une liste de trente noms tient en cinq kilo-octets, contre plus de deux cents
    pour les bougies. Un actif sans données est absent : pas de courbe."""
    from ._prices import series_ohlcv

    voulus = list(dict.fromkeys(s.strip().upper() for s in symbols.split(",") if s.strip()))
    if len(voulus) > MAX_SERIES:
        raise HTTPException(status_code=400, detail=f"{MAX_SERIES} actifs au plus à la fois.")
    valides = [s for s in voulus if _SYMBOL_RE.match(s)]
    frames = await series_ohlcv(valides, "5d", "15m") if valides else {}
    ecrits = await asyncio.get_running_loop().run_in_executor(None, _ecrire_series, frames, "5d", "15m", True)
    return Response(b'{"traits":{' + b",".join(json.dumps(s).encode() + b":" + ecrits[s] for s in voulus if s in ecrits)
                    + b"}}", media_type="application/json")


# ── Le tableau de tous les actifs ────────────────────────────────────────────

def _mondes(texte: str) -> list[str]:
    l = list(dict.fromkeys(m.strip() for m in texte.split(",") if m.strip()))
    if not l or any(m not in _tableau.MONDES for m in l):
        raise HTTPException(status_code=404, detail="Ce marché n'existe pas.")
    return l


@router.get("/tableau")
@limiter.limit("60/minute")
async def get_tableau(request: Request, monde: str = Query(default="tous", max_length=20),
                      current_user: dict = Depends(get_current_user)):
    """Une ligne de chiffres par actif d'un marché, calculée d'avance (services/tableau.py).

    `maj` : l'heure de la plus ancienne ligne. `partiel` : des actifs n'ont pas
    encore été lus. Les prix sont ceux de la source, comme dans /prices.
    """
    if monde != "tous":
        _mondes(monde)
    return Response(_tableau.tableau(monde), media_type="application/json", headers={"Cache-Control": "no-store"})


@router.get("/signes")
@limiter.limit("60/minute")
async def get_signes(request: Request, s: str = Query(..., min_length=1, max_length=600),
                     current_user: dict = Depends(get_current_user)):
    """Les douze signes de ces actifs (services/signes.py) : le score d'une liste suivie, sans relire tout un marché."""
    return await _tableau.des_signes(list(dict.fromkeys(x.strip().upper() for x in s.split(",") if x.strip()))[:_tableau.PAQUET])


@router.get("/bouge")
@limiter.limit("60/minute")
async def get_bouge(request: Request, mondes: str = Query(..., max_length=60), n: int = Query(default=5, ge=1, le=20),
                    sur: str = Query(default="jour", pattern=f"^({'|'.join(_tableau.DUREES_BOUGE)})$"),
                    current_user: dict = Depends(get_current_user)):
    """Les plus fortes variations de ces marchés : à leur dernière séance, sur une semaine, un mois ou un an."""
    return _tableau.bouge(_mondes(mondes), n, sur)


# ── FX ───────────────────────────────────────────────────────────────────────
# Declared BEFORE the catch-all "/{market_key}": Starlette matches in
# declaration order, so a literal route placed after it is unreachable.

_FX_CACHE: dict = {"rate": None, "ts": 0.0, "source": "fallback"}
_FX_TTL = 900.0          # 15 min — display conversion, not a trading rate
EUR_USD_FALLBACK = 1.09  # only used until the first successful fetch


@router.get("/fx")
async def get_fx_rates():
    """Live EUR/USD used to display USD-quoted assets in euros.

    This was a constant hard-coded in the frontend. Every USD price — crypto,
    US stocks, indices — was therefore converted with a rate that drifts a
    little more every month, and the error lands entirely on the displayed
    price: at 1.09 against a real 1.154, Bitcoin showed ~5.9% above its
    actual euro value while the dollar price was perfectly correct.
    """
    import time as _time
    from ._prices import fetch_prices

    now = _time.monotonic()
    if _FX_CACHE["rate"] and now - _FX_CACHE["ts"] < _FX_TTL:
        return {"EURUSD": _FX_CACHE["rate"], "source": _FX_CACHE["source"], "cached": True}

    rate, source = None, "fallback"
    try:
        quotes = await fetch_prices(["EURUSD=X"])
        q = quotes.get("EURUSD=X") or {}
        px = float(q.get("price") or 0)
        # Sanity band: EUR/USD has never been outside it in the euro's history.
        # A bad parse must fall back rather than distort every price on screen.
        if 0.7 < px < 1.7:
            rate, source = round(px, 4), "live"
    except Exception as exc:
        logger.warning("fx fetch failed: %s", exc)

    if rate is None:
        rate = _FX_CACHE["rate"] or EUR_USD_FALLBACK
        source = _FX_CACHE["source"] if _FX_CACHE["rate"] else "fallback"
    else:
        _FX_CACHE.update({"rate": rate, "ts": now, "source": source})

    return {"EURUSD": rate, "source": source, "cached": False}


# ── Les taux de change ───────────────────────────────────────────────────────

_TAUX: dict = {"taux": {}, "source": None, "maj": None, "lu": None}
_TAUX_TTL = 900.0
_TAUX_ESSAI = 60.0  # quand la source s'est tue, ou n'a rendu qu'une partie des paires


def devises_du_catalogue() -> list[str]:
    """Les devises dans lesquelles un actif du site peut être coté, sauf l'euro."""
    # Les trois couronnes n'y sont que si l'administration ajoute un actif de
    # Stockholm, Copenhague ou Oslo : le taux est prêt avant l'actif.
    d = {a["devise"] for a in catalogue_actifs()} | {"SEK", "DKK", "NOK"}
    return sorted(x for x in d if x != "EUR" and re.fullmatch(r"[A-Z]{3}", x))


async def _lire_taux() -> None:
    from ._prices import fetch_prices, taux_bce

    voulues, lus = devises_du_catalogue(), {}
    try:
        cours = await asyncio.wait_for(fetch_prices([f"EUR{d}=X" for d in voulues]), 15)
        for d in voulues:
            px = float((cours.get(f"EUR{d}=X") or {}).get("price") or 0)
            if px > 0 and np.isfinite(px):
                lus[d] = px
        # L'euro n'est jamais sorti de cette bande : au-delà, la lecture est fausse.
        if "USD" in lus and not 0.7 < lus["USD"] < 1.7:
            del lus["USD"]
    except Exception as exc:
        logger.warning("taux de change non lus : %s", type(exc).__name__)

    maintenant = time.monotonic()
    if lus:
        _TAUX.update(taux=lus, source="live", maj=datetime.now(timezone.utc).isoformat(timespec="seconds"),
                     lu=maintenant if len(lus) == len(voulues) else maintenant - _TAUX_TTL + _TAUX_ESSAI)
        return
    # Personne ne répond : le taux du jour de la Banque centrale européenne,
    # puis la dernière lecture. Jamais un nombre écrit d'avance.
    if (bce := await taux_bce()):
        jour, tous = bce
        fixe = datetime.fromisoformat(f"{jour}T14:15:00").replace(tzinfo=ZoneInfo("Europe/Berlin"))
        if not _TAUX["maj"] or datetime.fromisoformat(_TAUX["maj"]) < fixe:
            _TAUX.update(taux={d: tous[d] for d in voulues if d in tous}, maj=fixe.isoformat())
    _TAUX.update(source="secours", lu=maintenant - _TAUX_TTL + _TAUX_ESSAI)


async def les_taux() -> str:
    """Relit les taux s'ils ont plus d'un quart d'heure. Rend leur source."""
    from ._prices import _poser, _vol

    if _TAUX["lu"] is None or time.monotonic() - _TAUX["lu"] >= _TAUX_TTL:
        vol = _vol(("taux",)) or (_poser([("taux",)], _lire_taux(), True), True)
        await asyncio.shield(vol[0])
        return _TAUX["source"]
    return "secours" if _TAUX["source"] == "secours" else "cache"


def taux_vers(devise: str) -> float | None:
    """Combien vaut un euro dans cette devise, à la dernière lecture. None : on ne sait pas."""
    return 1.0 if devise == "EUR" else _TAUX["taux"].get(devise)


async def par_euro(symbol: str) -> float | None:
    """Combien font un euro dans l'unité du prix de cet actif : 1,07 pour une action en dollars, 107 pour du blé en
    cents. Diviser par le prix donne le nombre de titres qu'un euro achète. None : le taux n'est pas connu.

    Le prix ne l'attend jamais plus de deux secondes."""
    f = fiche_catalogue(symbol)
    if f["devise"] != "EUR":
        try:
            await asyncio.wait_for(les_taux(), 2)
        except Exception:
            pass  # la dernière lecture, ou rien
    taux = taux_vers(f["devise"])
    return taux * f.get("echelle", 1) if taux else None


@router.get("/taux")
@limiter.limit("60/minute")
async def get_taux(request: Request):
    """Combien vaut un euro dans chaque devise de cotation du site.

    `source` : « live » (lu à l'instant), « cache » (lu il y a moins d'un quart
    d'heure), « secours » (la source se tait : le taux de la Banque centrale
    européenne, ou la dernière lecture, dont `maj` dit l'heure). Une paire
    inconnue est absente.
    """
    source = await les_taux()
    return {"base": "EUR", "taux": _TAUX["taux"], "source": source, "maj": _TAUX["maj"]}


@router.get("/figures-mesure")
async def get_figures_mesure():
    """La mesure des figures, telle quelle — pour le cours du Parcours.

    DÉCLARÉE AVANT `/{market_key}`, et c'est obligatoire : FastAPI essaie
    les routes dans l'ordre, et la route générique répondait « Market not
    found » à « figures-mesure ».

    Le cours cite les mêmes chiffres que le graphique, et il les lit ICI
    plutôt que de les recopier : deux copies d'un même tableau finissent par
    dire deux choses différentes, et c'est le cours qui aurait tort en
    silence le jour où la mesure est relancée.
    """
    return {"methode": METHODE_FIGURES, "statistiques": STATS_FIGURES}


@router.get("/{market_key}")
async def get_market_info(market_key: str):
    """Get detailed info for a specific market"""
    market_key = market_key.upper()
    if market_key not in MARKETS:
        raise HTTPException(status_code=404, detail="Ce marché n'existe pas.")

    market = MARKETS[market_key]
    return {
        "key": market_key,
        **market
    }


@router.get("/{market_key}/assets")
async def get_market_assets(
    market_key: str,
    limit: int = Query(default=20, le=100),
    offset: int = Query(default=0, ge=0)
):
    """Return asset list instantly from config — no live prices, no yfinance."""
    market_key = market_key.upper()
    if market_key not in MARKETS:
        raise HTTPException(status_code=404, detail="Ce marché n'existe pas.")

    all_assets = MARKETS[market_key]["assets"]
    total = len(all_assets)
    batch = all_assets[offset:offset + limit]

    result = [
        {
            "symbol": s,
            "name": SYMBOL_NAMES.get(s, s),
            "price": 0,
            "change": 0,
            "volume": 0,
        }
        for s in batch
    ]
    return {"assets": result, "total": total, "offset": offset, "limit": limit}



@router.get("/quote/{symbol}")
@limiter.limit("20/minute")
async def get_quote(request: Request, symbol: str):
    """Get real-time quote for a symbol"""
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    symbol = symbol.upper()
    data = await _fetch_quote_data(symbol)
    if data:
        return {**data, "par_euro": await par_euro(symbol)}

    raise HTTPException(
        status_code=404,
        detail=f"Symbole \"{symbol}\" introuvable ou données indisponibles"
    )


@router.get("/figures/{symbol}")
@limiter.limit("10/minute")
async def get_chart_figures(
    request: Request,
    symbol: str,
    period: str = Query(default="1mo", pattern="^(1d|5d|1mo|3mo|6mo|1y|2y|5y|10y|max)$"),
    interval: str = Query(default="1d", pattern="^(1m|5m|15m|1h|1d|1wk|1mo)$"),
    limite: int = Query(default=2, ge=1, le=4),
):
    """Les figures présentes sur la fenêtre affichée, avec ce qu'elles valent.

    LA DÉTECTION SE FAIT SUR LES BOUGIES QUE LE GRAPHIQUE DESSINE, et pas sur
    une série récupérée ailleurs : c'est pourquoi cette route rappelle
    `get_chart_data` au lieu de refaire un chargement. Deux séries légèrement
    différentes — un fournisseur de secours, un fuseau, une bougie en cours —
    et la figure se dessinerait à côté du prix. Les indices rendus ici
    pointent dans le tableau `data` de la même requête de graphique.

    Chaque figure part avec son verdict mesuré. C'est la condition posée au
    reste du projet — rien n'est dessiné qui ne soit mesuré — étendue au seul
    endroit où elle n'était pas tenable jusqu'ici : on ne savait pas ce que
    valaient les figures, donc on n'en dessinait aucune. Maintenant on sait.
    """
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    chart = await donnees_graphique(symbol, period, interval)
    rows = chart.get("data") or []
    if len(rows) < 30:
        return {"symbol": symbol, "figures": [], "methode": METHODE_FIGURES}

    import pandas as _pd
    df = _pd.DataFrame({
        "High": [r["high"] for r in rows],
        "Low": [r["low"] for r in rows],
        "Close": [r["close"] for r in rows],
    })

    try:
        trouvees = detecter_figures(df)
    except Exception as exc:
        logger.warning("figures indisponibles pour %s : %s", symbol, exc)
        return {"symbol": symbol, "figures": [], "methode": METHODE_FIGURES}

    # Les plus récentes d'abord, et seulement celles dont TOUS les points
    # tiennent dans la fenêtre : une figure à moitié hors champ se dessine
    # comme une erreur.
    dedans = [f for f in trouvees
              if f["i_connu"] < len(rows) and all(0 <= p["i"] < len(rows) for p in f["points"])]
    dedans.sort(key=lambda f: -f["i_connu"])

    # UNE SEULE FIGURE PAR TYPE : deux doubles creux côte à côte racontent la
    # même chose deux fois et doublent le dessin sans rien ajouter. La plus
    # récente l'emporte.
    retenues, types = [], set()
    for f in dedans:
        if f["cle"] in types:
            continue
        types.add(f["cle"])
        retenues.append(f)
        if len(retenues) >= limite:
            break

    out = []
    for f in retenues:
        v = verdict_figure(f["cle"], f["sens"])
        # LA MESURE A ÉTÉ FAITE EN JOURNALIER, et elle ne se transpose pas
        # d'office. Sur un graphique en 15 minutes, afficher « mieux que le
        # hasard » serait affirmer une chose qu'on n'a pas vérifiée : le verdict
        # passe en « non mesuré » et cite le journalier comme simple repère.
        if interval not in ("1d",):
            unite = {"1wk": "en hebdomadaire", "1mo": "en mensuel", "1h": "en horaire",
                     "15m": "en 15 minutes", "5m": "en 5 minutes", "1m": "en 1 minute"}.get(interval, "sur cette unité")
            v = {**v, "ton": "inconnu",
                 "phrase": (f"Non mesurée {unite} : la mesure porte sur des bougies journalières, "
                            f"et rien ne garantit qu'elle se transpose. À titre de repère, en "
                            f"journalier : {v['phrase'][0].lower()}{v['phrase'][1:]}")}
        # Chaque point porte son HORODATAGE en plus de son indice : le
        # graphique arrive par une autre requête, et si une bougie s'est
        # ajoutée entre les deux, un indice désignerait la voisine. Un
        # horodatage désigne toujours la bonne.
        ts = lambda i: rows[i]["timestamp"]  # noqa: E731
        ligne = f.get("ligne")
        d = f.get("dessin") or {}
        indices = ([z["i"] for z in d.get("zone", [])]
                   + [t[k] for t in d.get("traces", []) for k in ("i1", "i2")]
                   + ([d["cassure"]["i"]] if d.get("cassure") else []))
        # Un tracé qui déborde de la série ne se dessine pas : il pointerait
        # vers une bougie qui n'existe pas dans le graphique.
        if not indices or not all(0 <= i < len(rows) for i in indices):
            continue
        dessin = {
            "zone": [{**z, "ts": ts(z["i"])} for z in d["zone"]],
            "traces": [{**t, "ts1": ts(t["i1"]), "ts2": ts(t["i2"])} for t in d["traces"]],
            "cassure": {**d["cassure"], "ts": ts(d["cassure"]["i"])},
        }
        out.append({
            **f,
            "dessin": dessin,
            "points": [{**p, "ts": ts(p["i"])} for p in f["points"]],
            "ligne": ({**ligne, "ts1": ts(ligne["i1"]), "ts2": ts(ligne["i2"])}
                      if ligne and ligne["i2"] < len(rows) else None),
            "verdict": v,
            "ts_fin": ts(f["i_fin"]),
            "ts_connu": ts(f["i_connu"]),
        })

    return {"symbol": symbol, "figures": out, "methode": METHODE_FIGURES}


@router.get("/chart/{symbol}")
@limiter.limit("10/minute")
async def get_chart_data(
    request: Request,
    symbol: str,
    period: str = Query(default="1mo", pattern="^(1d|5d|1mo|3mo|6mo|1y|2y|5y|10y|max)$"),
    interval: str = Query(default="1d", pattern="^(1m|5m|15m|1h|1d|1wk|1mo)$")
):
    """Get OHLCV chart data for a symbol"""
    return await donnees_graphique(symbol, period, interval)


async def donnees_graphique(symbol: str, period: str, interval: str) -> dict:
    """Le chargement lui-même, SANS le quota de la route.

    La route des figures a besoin exactement des mêmes bougies que le
    graphique. En rappelant la route décorée, chaque affichage aurait compté
    deux fois contre la limite de 10 par minute — et l'écran d'analyse, qui
    charge déjà le graphique, se serait fait refuser ses figures au bout de
    quelques actifs consultés.
    """
    if not _SYMBOL_RE.match(symbol.upper()):
        raise HTTPException(status_code=400, detail="Symbole invalide")
    symbol = symbol.upper()
    from ._prices import fetch_ohlcv

    # Le même chemin que l'analyse : le cache, puis Yahoo, puis la source de
    # secours. Les deux lectures directes d'avant s'arrêtaient à 500 bougies,
    # et sur cinq ans l'une gardait les plus anciennes.
    df = await fetch_ohlcv(symbol, _periode_possible(period, interval), interval)
    b = await asyncio.get_running_loop().run_in_executor(None, bougies, df, symbol, interval, 4)
    if not b:
        raise HTTPException(status_code=404, detail="Pas de cours pour cet actif sur cette période.")
    volumes = b["v"] or [0] * len(b["t"])
    return {
        "symbol": symbol, "period": period, "interval": interval,
        "data": [{"timestamp": t, "open": o, "high": h, "low": l, "close": c, "volume": v}
                 for t, o, h, l, c, v in zip(b["t"], b["o"], b["h"], b["l"], b["c"], volumes)],
    }


# ============== ASSET REQUESTS ==============

@router.post("/request-asset")
async def request_new_asset(
    request: AssetRequestCreate,
    current_user: dict = Depends(get_current_user)
):
    """Request a new asset to be added to the platform"""
    user_id = current_user.get("id")

    # Check if symbol already exists in any market
    symbol_upper = request.symbol.upper()
    for market_key, market in MARKETS.items():
        if symbol_upper in market["assets"]:
            raise HTTPException(
                status_code=400,
                detail=f"{symbol_upper} est déjà sur le site, dans {market['name']}."
            )

    # Check if there's already a pending request for this symbol
    existing = await execute_query(
        "SELECT * FROM asset_requests WHERE symbol = ? AND status = 'pending'",
        (symbol_upper,)
    )
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"{symbol_upper} est déjà demandé : la demande attend une réponse."
        )

    # Create the request
    from datetime import datetime as _dt
    await execute_write("""
        INSERT INTO asset_requests (user_id, symbol, asset_name, asset_type, reason, created_at)
        VALUES (?, ?, ?, ?, ?, ?)
    """, (user_id, symbol_upper, request.asset_name, request.asset_type, request.reason, _dt.utcnow().isoformat()))

    return {
        "success": True,
        "message": f"La demande pour {symbol_upper} est envoyée à l'équipe."
    }


