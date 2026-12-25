"""Le nom français des annonces du calendrier : aucun anglais à l'écran, et jamais deux chiffres sous le même nom."""

import pytest

from api.services.macro.libelles import LIBELLES, chiffre, libelle, periode, presenter

# Les annonces fortes et moyennes telles que ForexFactory les écrit, par devise.
CALENDRIER = {
    "USD": ["Non-Farm Employment Change", "ADP Non-Farm Employment Change", "Average Hourly Earnings m/m", "Unemployment Rate",
            "Unemployment Claims", "Core CPI m/m", "CPI m/m", "CPI y/y", "Core PPI m/m", "PPI m/m", "Core PCE Price Index m/m",
            "Core Retail Sales m/m", "Retail Sales m/m", "Advance GDP q/q", "Prelim GDP q/q", "Final GDP q/q", "Advance GDP Price Index q/q",
            "ISM Manufacturing PMI", "ISM Manufacturing Prices", "ISM Services PMI", "JOLTS Job Openings", "CB Consumer Confidence",
            "Prelim UoM Consumer Sentiment", "Prelim UoM Inflation Expectations", "Flash Manufacturing PMI", "Flash Services PMI",
            "Empire State Manufacturing Index", "Philly Fed Manufacturing Index", "Building Permits", "Housing Starts", "New Home Sales",
            "Existing Home Sales", "Pending Home Sales m/m", "Core Durable Goods Orders m/m", "Durable Goods Orders m/m",
            "Employment Cost Index q/q", "Prelim Unit Labor Costs q/q", "Prelim Nonfarm Productivity q/q", "Trade Balance",
            "Goods Trade Balance", "FOMC Meeting Minutes", "10-y Bond Auction", "30-y Bond Auction", "Chicago PMI", "Factory Orders m/m",
            "Industrial Production m/m", "Personal Spending m/m", "Federal Budget Balance", "Beige Book", "FOMC Economic Projections",
            "President Trump Speaks", "Fed Chair Powell Testifies", "FOMC Member Waller Speaks", "Treasury Sec Bessent Speaks", "Bank Holiday"],
    "EUR": ["CPI Flash Estimate y/y", "Core CPI Flash Estimate y/y", "German Prelim CPI m/m", "French Flash Manufacturing PMI",
            "German Flash Services PMI", "German ifo Business Climate", "German ZEW Economic Sentiment", "ZEW Economic Sentiment",
            "Spanish Flash CPI y/y", "German Factory Orders m/m", "German Retail Sales m/m", "ECB President Lagarde Speaks",
            "ECB Monetary Policy Meeting Accounts", "Main Refinancing Rate", "Monetary Policy Statement", "ECB Press Conference",
            "German Unemployment Change", "Sentix Investor Confidence", "Eurogroup Meetings", "Italian Bank Holiday"],
    "GBP": ["Official Bank Rate", "MPC Official Bank Rate Votes", "BOE Monetary Policy Report", "Monetary Policy Summary",
            "BOE Gov Bailey Speaks", "CPI y/y", "Core CPI y/y", "Claimant Count Change", "Average Earnings Index 3m/y", "GDP m/m",
            "Retail Sales m/m", "Construction PMI", "Annual Budget Release", "Monetary Policy Report Hearings"],
    "JPY": ["BOJ Policy Rate", "Monetary Policy Statement", "BOJ Press Conference", "BOJ Outlook Report", "BOJ Gov Ueda Speaks",
            "Tokyo Core CPI y/y", "BOJ Summary of Opinions", "Average Cash Earnings y/y", "Household Spending y/y", "Tankan Manufacturing Index"],
    "CAD": ["Overnight Rate", "BOC Rate Statement", "BOC Press Conference", "CPI m/m", "Median CPI y/y", "Trimmed CPI y/y",
            "Common CPI y/y", "Employment Change", "GDP m/m", "Ivey PMI", "BOC Gov Macklem Speaks", "BOC Summary of Deliberations"],
    "AUD": ["Cash Rate", "RBA Rate Statement", "RBA Press Conference", "Monetary Policy Meeting Minutes", "CPI q/q", "Trimmed Mean CPI q/q",
            "Employment Change", "Wage Price Index q/q", "RBA Gov Bullock Speaks"],
    "NZD": ["Official Cash Rate", "RBNZ Rate Statement", "RBNZ Monetary Policy Statement", "GDT Price Index", "Inflation Expectations q/q"],
    "CHF": ["SNB Policy Rate", "SNB Monetary Policy Assessment", "SNB Press Conference", "SNB Chairman Schlegel Speaks", "KOF Economic Barometer"],
    "CNY": ["Manufacturing PMI", "Non-Manufacturing PMI", "GDP q/y", "Industrial Production y/y", "Fixed Asset Investment ytd/y",
            "NBS Press Conference", "New Loans", "USD-Denominated Trade Balance"],
    "All": ["OPEC-JMMC Meetings", "G7 Meetings", "G20 Meetings", "WEF Annual Meetings", "IMF Meetings", "Jackson Hole Symposium"],
}
ANGLAIS = {"the", "of", "rate", "change", "index", "speaks", "price", "prices", "sales", "orders", "claims", "meetings", "auction",
           "statement", "report", "consumer", "services", "home", "employment", "earnings", "spending", "production"} - {"services", "production"}


@pytest.mark.parametrize("pays,titre", [(p, t) for p, l in CALENDRIER.items() for t in l])
def test_chaque_annonce_a_un_nom_et_une_raison_en_francais(pays, titre):
    nom, pourquoi = libelle(titre, pays)
    assert nom != titre and pourquoi and "{b}" not in nom
    assert not {m.strip("(),").lower() for m in nom.split()} & ANGLAIS, nom
    assert "—" not in nom + pourquoi and not nom.count("(") > 1, nom


@pytest.mark.parametrize("pays", CALENDRIER)
def test_deux_annonces_du_meme_pays_se_distinguent(pays):
    vus = {}
    for t in CALENDRIER[pays]:
        cle = (libelle(t, pays)[0], periode(t, pays))
        assert cle not in vus, f"{t} et {vus.get(cle)} : {cle}"
        vus[cle] = t


def test_les_noms_qui_se_contiennent():
    assert libelle("ADP Non-Farm Employment Change", "USD")[0] == "Emplois privés américains (ADP)"
    assert libelle("Final GDP Price Index q/q", "USD")[0] == "Hausse des prix dans le PIB, chiffre définitif"
    assert libelle("Final GDP q/q", "GBP")[0] == "Croissance (PIB), chiffre définitif"
    assert libelle("SPPI y/y", "JPY")[0] == "Prix des services entre entreprises"
    assert libelle("German ifo Business Climate", "EUR")[0] == "Climat des affaires allemand (Ifo)"
    assert libelle("German Prelim CPI m/m", "EUR")[0] == "Inflation (indice des prix) en Allemagne, chiffre provisoire"
    assert libelle("German 10-y Bond Auction", "EUR")[0] == "Vente d'emprunts d'État en Allemagne à 10 ans"
    assert libelle("1-y Loan Prime Rate", "CNY")[0].endswith("à 1 an")


def test_qui_parle():
    assert libelle("FOMC Member Waller Speaks", "USD")[0] == "Discours de Waller (Fed)"
    assert libelle("BOJ Gov Ueda Speaks", "JPY")[0] == "Discours d'Ueda (Banque du Japon)"
    assert libelle("ECB Vice President de Guindos Speaks", "EUR")[0] == "Discours : de Guindos (BCE)"
    assert libelle("President Trump Speaks", "USD")[0] == "Discours de Trump (Maison-Blanche)"
    assert libelle("Treasury Sec Bessent Speaks", "USD")[0] == "Discours de Bessent (Trésor américain)"


def test_la_periode():
    assert periode("CPI m/m", "USD") == "sur un mois" and periode("CPI y/y", "USD") == "sur un an"
    assert periode("Average Earnings Index 3m/y", "GBP") == "sur un an"
    assert periode("Final GDP q/q", "USD") == "en rythme annuel" and periode("Final GDP q/q", "GBP") == "sur un trimestre"
    assert periode("Employment Cost Index q/q", "USD") == "sur un trimestre"
    assert periode("Foreign Direct Investment ytd/y", "CNY") == "depuis le début de l'année"
    assert periode("Unemployment Rate", "USD") is None


def test_les_chiffres_a_la_francaise():
    assert chiffre("-0.3%") == "−0,3\u202f%" and chiffre("201K") == "201\u202f000" and chiffre("1.3K") == "1\u202f300" and chiffre("-12.5K") == "−12\u202f500" and chiffre("0K") == "0" and chiffre("-27.4B") == "−27,4\u202fMd"
    assert chiffre("1.35T") == "1,35\u202fbillion" and chiffre("-2.10T") == "−2,10\u202fbillions"
    assert chiffre("4.11|2.6") == "4,11\u202f%, demande 2,6 fois l'offre"
    assert chiffre("2-0-7") == "2-0-7" and chiffre("<0.50%") == "<0,50\u202f%" and chiffre("") is None


def test_la_decision_et_ce_qui_l_entoure():
    ligne = {"id": 1, "pays": "JPY", "quand": "2027-01-22T03:00:00+00:00", "famille": "BOJ_DECISION", "banque": "BOJ", "importance": "High"}
    assert presenter({**ligne, "titre": "BOJ Policy Rate"})["titre"] == "Décision de la Banque du Japon"
    assert presenter({**ligne, "titre": "BOJ Press Conference"})["titre"] == "Conférence de presse (Banque du Japon)"
    fed = presenter({**ligne, "pays": "USD", "famille": "FED_DECISION", "banque": "FED", "titre": "Décision de taux de la Fed"})
    assert fed["titre"] == "Décision de taux de la Fed" and fed["periode"] is None and "Réserve fédérale" in fed["pourquoi"]


def test_aucun_motif_n_est_masque_par_un_plus_large():
    for i, (motif, *_) in enumerate(LIBELLES):
        avant = [m for m, *_ in LIBELLES[:i] if m.lower() in f"{motif} ".lower()]
        assert not avant, f"« {motif} » ne sert jamais : « {avant[0]} » passe avant"
