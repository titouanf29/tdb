"""
Les annonces en français : libellé, pays, importance, chiffres.

Le calendrier économique est publié en anglais et à l'anglaise (« Core CPI
m/m », « 54.1 », « 201K »). Tout ce que le site en montre passe par ici.
"""
from __future__ import annotations

import re

# Les annonces qui reviennent, en clair. LE PREMIER MOTIF TROUVÉ L'EMPORTE :
# du plus précis au plus large (« Non-Manufacturing PMI » contient
# « Manufacturing PMI », « SPPI » contient « PPI »). `{b}` reçoit le nom de la
# banque centrale du pays. Le titre d'origine reste dans `titre_origine` :
# c'est celui qu'on retrouve dans la presse, et la version « je trade déjà »
# le montre.
_ZERO = "Au-dessus de zéro, l'activité de la région accélère ; en dessous, elle ralentit."
_CINQUANTE = "Au-dessus de 50, l'activité accélère ; en dessous, elle ralentit."
_LOGEMENT = "Le logement réagit vite aux taux : c'est souvent le premier secteur à ralentir ou à repartir."
_MENAGES = "Ce que les ménages pensent de l'économie. Un ménage inquiet dépense moins."
_PATRONS = "Ce que les entreprises pensent des mois qui viennent."
_REUNION = "Rien n'est décidé ce jour-là en général, mais une phrase peut faire bouger les marchés."
LIBELLES = [
    # ── Les banques centrales ──
    ("Federal Funds Rate", "Décision de taux de la Fed",
     "Le rendez-vous le plus important du mois pour tous les marchés."),
    ("FOMC Meeting Minutes", "Compte rendu de la réunion de la Fed",
     "Ce que les membres de la Fed se sont dit à la dernière réunion, publié trois semaines après."),
    ("Beige Book", "Livre beige de la Fed", "Ce que les entreprises racontent à la Fed, région par région."),
    ("Main Refinancing Rate", "Décision de taux de la BCE",
     "Le taux directeur de la zone euro : il fait bouger l'euro et les banques européennes."),
    ("Meeting Accounts", "Compte rendu de la réunion de la BCE",
     "Ce qui s'est dit à la dernière réunion de la BCE, publié environ un mois après."),
    ("Official Bank Rate Votes", "Votes à la Banque d'Angleterre",
     "Combien de membres voulaient monter, garder ou baisser le taux : un vote serré annonce souvent la suite."),
    ("Official Bank Rate", "Décision de taux de la Banque d'Angleterre", "Fait bouger la livre et le FTSE."),
    ("BOJ Policy Rate", "Décision de taux de la Banque du Japon",
     "Fait bouger le yen, et par ricochet tous les marchés quand elle surprend."),
    ("SNB Policy Rate", "Décision de taux de la Banque nationale suisse", "Fait bouger le franc suisse."),
    ("Overnight Rate", "Décision de taux de la Banque du Canada", "Fait bouger le dollar canadien."),
    ("Official Cash Rate", "Décision de taux de la Banque de Nouvelle-Zélande", "Fait bouger le dollar néo-zélandais."),
    ("Cash Rate", "Décision de taux de la Banque d'Australie", "Fait bouger le dollar australien."),
    ("Loan Prime Rate", "Taux de prêt de référence en Chine", "Le taux de départ des crédits accordés en Chine."),
    ("Summary of Opinions", "Avis des membres{b}", "Ce que chacun a défendu à la dernière réunion."),
    ("Summary of Deliberations", "Compte rendu de la réunion{b}", "Ce qui s'est dit avant la dernière décision de taux."),
    ("Monetary Policy Meeting Minutes", "Compte rendu de la réunion{b}", "Ce qui s'est dit avant la dernière décision de taux."),
    ("Economic Projections", "Prévisions économiques{b}", "Où la banque centrale voit les taux, les prix et la croissance."),
    ("Outlook Report", "Prévisions économiques{b}", "Où la banque centrale voit les prix et la croissance."),
    ("Business Outlook Survey", "Enquête auprès des entreprises{b}", _PATRONS),
    ("Monetary Policy Assessment", "Communiqué sur les taux{b}", "Le texte qui accompagne la décision de taux."),
    ("RBNZ Monetary Policy Statement", "Rapport de politique monétaire{b}", "Où la banque centrale voit les prix et la croissance."),
    ("RBA Monetary Policy Statement", "Rapport de politique monétaire{b}", "Où la banque centrale voit les prix et la croissance."),
    ("Monetary Policy Statement", "Communiqué sur les taux{b}", "Le texte qui accompagne la décision de taux."),
    ("Monetary Policy Summary", "Communiqué sur les taux{b}", "Le texte qui accompagne la décision de taux."),
    ("Rate Statement", "Communiqué sur les taux{b}", "Le texte qui accompagne la décision de taux."),
    ("FOMC Statement", "Communiqué sur les taux{b}", "Le texte qui accompagne la décision de taux."),
    ("Policy Report Hearings", "Audition devant le Parlement{b}", _REUNION),
    ("Monetary Policy Report", "Rapport de politique monétaire{b}", "Où la banque centrale voit les prix et la croissance."),
    ("Financial Stability Report", "Rapport sur la stabilité financière{b}", "Les fragilités que la banque centrale surveille."),
    ("Quarterly Bulletin", "Bulletin trimestriel{b}", "L'état de l'économie, vu par la banque centrale."),
    ("Economic Bulletin", "Bulletin économique{b}", "L'état de l'économie, vu par la banque centrale."),
    ("Buba Monthly Report", "Rapport mensuel de la banque centrale allemande", "L'état de l'économie allemande, vu par sa banque centrale."),
    ("NBS Press Conference", "Conférence de presse sur l'économie chinoise", "Le bureau des statistiques chinois commente ses chiffres."),
    ("Press Conference", "Conférence de presse{b}",
     "Les réponses du gouverneur précisent souvent la suite, et déplacent la devise."),
    ("Policy Rate", "Décision de taux{b}", "La banque centrale fixe le coût de l'argent dans sa devise."),
    # ── L'emploi et les salaires ──
    ("ADP Non-Farm Employment Change", "Emplois privés américains (ADP)",
     "Une première idée de l'emploi, publiée avant le rapport officiel."),
    ("ADP Weekly Employment Change", "Emplois privés américains de la semaine (ADP)",
     "Une première idée de l'emploi, entre deux rapports officiels."),
    ("Non-Farm Employment Change", "Créations d'emplois américaines (NFP)",
     "Le chiffre qui fait le plus bouger le dollar et les indices US : il dit si l'économie embauche, donc si la Fed peut baisser ses taux."),
    ("Average Hourly Earnings", "Salaires horaires américains",
     "Des salaires qui montent vite nourrissent l'inflation : la Fed les suit de près."),
    ("Average Cash Earnings", "Salaires au Japon", "Des salaires qui montent poussent la Banque du Japon à relever ses taux."),
    ("Average Earnings Index", "Salaires au Royaume-Uni", "Des salaires qui montent vite nourrissent l'inflation."),
    ("Wage Price Index", "Salaires en Australie", "Des salaires qui montent vite nourrissent l'inflation."),
    ("Employment Cost Index", "Coût du travail américain",
     "La mesure des salaires que la Fed juge la plus solide : elle ne sort que tous les trois mois."),
    ("Unit Labor Costs", "Coût du travail par unité produite", "Quand produire coûte plus cher, les prix finissent souvent par monter."),
    ("Productivity", "Productivité du travail", "Ce que l'on produit en une heure de travail."),
    ("Claimant Count Change", "Demandeurs d'emploi au Royaume-Uni", "Le nombre de personnes en plus, ou en moins, qui touchent le chômage."),
    ("Unemployment Claims", "Inscriptions hebdomadaires au chômage (US)", "Le thermomètre le plus rapide du marché du travail américain."),
    ("Unemployment Change", "Variation du chômage", "Le nombre de chômeurs en plus, ou en moins."),
    ("Unemployment Rate", "Taux de chômage",
     "Un chômage qui monte pousse la banque centrale vers des baisses de taux."),
    ("JOLTS", "Offres d'emploi (JOLTS)", "Le nombre de postes à pourvoir aux États-Unis."),
    ("Challenger Job Cuts", "Licenciements annoncés (Challenger)", "Les suppressions de postes annoncées par les entreprises américaines."),
    ("Job Advertisements", "Offres d'emploi publiées", "Des offres qui diminuent annoncent souvent un emploi qui ralentit."),
    ("Employment Change", "Variation de l'emploi", "Le nombre d'emplois créés ou perdus sur la période."),
    # ── Les prix ──
    ("Trimmed", "Inflation sans les prix extrêmes",
     "Les hausses et les baisses les plus fortes sont retirées : on voit mieux la tendance."),
    ("Median CPI", "Inflation médiane", "La hausse de prix du milieu : la moitié des prix montent plus, l'autre moins."),
    ("Common CPI", "Inflation commune", "Ce qui monte en même temps dans tous les prix."),
    ("Tokyo Core CPI", "Inflation sous-jacente à Tokyo", "Publiée avant le chiffre du pays entier : elle en donne la direction."),
    ("Core CPI", "Inflation sous-jacente (hors énergie et alimentation)",
     "La mesure que les banques centrales surveillent le plus : une surprise à la hausse éloigne les baisses de taux."),
    ("CPI", "Inflation (indice des prix)",
     "Plus d'inflation que prévu, c'est des taux plus hauts plus longtemps : mauvais pour les actions de croissance, bon pour la devise."),
    ("Core PCE", "Inflation PCE sous-jacente",
     "L'indicateur d'inflation préféré de la Fed."),
    ("PCE Price Index", "Inflation PCE", "L'indicateur d'inflation que la Fed a pris pour cible."),
    ("GDP Price Index", "Hausse des prix dans le PIB", "La hausse des prix de tout ce que l'économie produit."),
    ("SPPI", "Prix des services entre entreprises", "Une hausse finit souvent dans les prix payés par les ménages."),
    ("IPPI", "Prix des produits industriels", "L'inflation en amont, qui annonce souvent celle des prix à la consommation."),
    ("RMPI", "Prix des matières premières", "Ce que l'industrie paie pour produire."),
    ("Core PPI", "Prix à la production (hors énergie et alimentation)",
     "L'inflation en amont, qui annonce souvent celle des prix à la consommation."),
    ("PPI", "Prix à la production",
     "L'inflation en amont, qui annonce souvent celle des prix à la consommation."),
    ("WPI", "Prix de gros", "L'inflation en amont, qui annonce souvent celle des prix à la consommation."),
    ("RPI ", "Prix de détail (RPI)", "L'ancienne mesure britannique de l'inflation, qui sert encore à fixer des loyers et des tarifs."),
    ("Import Prices", "Prix des importations", "Des importations plus chères finissent souvent dans les prix du pays."),
    ("Inflation Expectations", "Anticipations d'inflation",
     "La hausse de prix que les ménages attendent. Les banques centrales ne veulent pas la voir monter."),
    ("Inflation Gauge", "Inflation estimée chaque mois", "Une estimation privée, avant le chiffre officiel."),
    ("ISM Manufacturing Prices", "Prix payés par l'industrie américaine (ISM)", "Au-dessus de 50, les usines paient plus cher qu'avant."),
    ("Commodity Prices", "Prix des matières premières exportées", "Ce que rapportent les exportations du pays."),
    ("GDT Price Index", "Prix du lait aux enchères (GDT)", "Le lait compte beaucoup dans les exportations néo-zélandaises."),
    # ── La croissance et l'activité ──
    ("GDP", "Croissance (PIB)", "La santé de l'économie, en un chiffre."),
    ("Core Retail Sales", "Ventes au détail, hors automobile", "La consommation des ménages, sans les voitures, qui brouillent le chiffre."),
    ("Retail Sales Monitor", "Ventes des magasins britanniques (BRC)", "La consommation des ménages, vue par les commerçants."),
    ("Realized Sales", "Ventes des magasins britanniques (CBI)", "La consommation des ménages, vue par les commerçants."),
    ("Retail Sales", "Ventes au détail", "La consommation des ménages, moteur de l'économie."),
    ("Vehicle Sales", "Ventes de voitures", "Un achat que l'on fait quand on a confiance."),
    ("Wholesale Sales", "Ventes des grossistes", "Ce que les magasins commandent."),
    ("Manufacturing Sales", "Ventes de l'industrie", "Ce que les usines ont livré."),
    ("ISM Manufacturing PMI", "Indice ISM manufacturier (États-Unis)", "Au-dessus de 50, l'industrie accélère ; en dessous, elle ralentit."),
    ("ISM Services PMI", "Indice ISM des services (États-Unis)", "Le secteur qui pèse le plus dans l'économie américaine."),
    ("Non-Manufacturing PMI", "Indice PMI hors industrie", _CINQUANTE),
    ("Manufacturing PMI", "Indice PMI manufacturier", "Au-dessus de 50, l'industrie accélère ; en dessous, elle ralentit."),
    ("Services PMI", "Indice PMI des services", "Le moral des entreprises de services."),
    ("Construction PMI", "Indice PMI de la construction", _CINQUANTE),
    ("Composite PMI", "Indice PMI de toute l'économie", _CINQUANTE),
    ("Chicago PMI", "Indice PMI de Chicago", _CINQUANTE),
    ("Ivey PMI", "Indice PMI canadien (Ivey)", _CINQUANTE),
    ("Philly Fed Manufacturing Index", "Industrie à Philadelphie (Philly Fed)", _ZERO),
    ("Empire State Manufacturing Index", "Industrie à New York (Empire State)", _ZERO),
    ("Richmond Manufacturing Index", "Industrie à Richmond", _ZERO),
    ("Tankan Non-Manufacturing", "Moral des entreprises de services au Japon (Tankan)", _PATRONS),
    ("Tankan Manufacturing", "Moral des industriels au Japon (Tankan)", _PATRONS),
    ("Manufacturing Index", "Activité de l'industrie", "Une enquête auprès des usines, avant les chiffres officiels."),
    ("Core Durable Goods Orders", "Commandes de biens durables, hors transport",
     "Machines, ordinateurs, électroménager : des achats que l'on fait quand on a confiance."),
    ("Durable Goods Orders", "Commandes de biens durables",
     "Machines, avions, électroménager : des achats que l'on fait quand on a confiance."),
    ("Factory Orders", "Commandes à l'industrie", "Ce que les usines auront à produire."),
    ("Industrial Order Expectations", "Carnets de commandes britanniques (CBI)", "Ce que les usines auront à produire."),
    ("Machinery Orders", "Commandes de machines", "Quand les entreprises s'équipent, elles croient à la suite."),
    ("Machine Tool Orders", "Commandes de machines-outils", "Quand les entreprises s'équipent, elles croient à la suite."),
    ("Industrial Production", "Production industrielle", "Ce que les usines, les mines et l'énergie ont produit."),
    ("Manufacturing Production", "Production des usines", "Ce que les usines ont produit."),
    ("Capacity Utilization", "Taux d'utilisation des usines", "Des usines qui tournent à plein poussent les prix vers le haut."),
    ("Index of Services", "Activité des services", "Le secteur qui pèse le plus dans une économie développée."),
    ("Personal Income", "Revenus des ménages", "Ce que les ménages ont gagné, et pourront dépenser."),
    ("Credit Card Spending", "Dépenses par carte", "La consommation des ménages, moteur de l'économie."),
    ("Consumer Credit", "Crédit à la consommation", "Ce que les ménages empruntent pour dépenser."),
    ("Construction Spending", "Dépenses de construction", _LOGEMENT),
    ("Capital Spending", "Investissement des entreprises", "Quand les entreprises s'équipent, elles croient à la suite."),
    ("Spending", "Dépenses des ménages", "La consommation des ménages, moteur de l'économie."),
    ("Foreign Direct Investment", "Investissements étrangers", "L'argent que les entreprises étrangères placent dans le pays."),
    ("Fixed Asset Investment", "Investissement (usines, routes, logements)", "Un moteur important de l'économie chinoise."),
    ("Business Investment", "Investissement des entreprises", "Quand les entreprises s'équipent, elles croient à la suite."),
    ("Capital Expenditure", "Investissement des entreprises", "Quand les entreprises s'équipent, elles croient à la suite."),
    ("Wholesale Inventories", "Stocks des grossistes", "Des stocks qui s'accumulent peuvent annoncer des ventes en baisse."),
    ("Business Inventories", "Stocks des entreprises", "Des stocks qui s'accumulent peuvent annoncer des ventes en baisse."),
    ("Crude Oil Inventories", "Stocks de pétrole américains", "Des stocks qui baissent plus que prévu font monter le pétrole."),
    ("Weekly Statistical Bulletin", "Stocks de pétrole américains (API)", "Une première estimation, avant le chiffre officiel."),
    ("Natural Gas Storage", "Stocks de gaz américains", "Des stocks qui baissent plus que prévu font monter le gaz."),
    # ── Le logement ──
    ("New Home Sales", "Ventes de logements neufs", _LOGEMENT),
    ("Existing Home Sales", "Reventes de logements", _LOGEMENT),
    ("Pending Home Sales", "Promesses de vente de logements", _LOGEMENT),
    ("Home Sales", "Ventes de logements", _LOGEMENT),
    ("New Home Prices", "Prix des logements neufs", _LOGEMENT),
    ("Housing Starts", "Mises en chantier", _LOGEMENT),
    ("Building Permits", "Permis de construire", _LOGEMENT),
    ("Building Approvals", "Permis de construire", _LOGEMENT),
    ("Building Consents", "Permis de construire", _LOGEMENT),
    ("Housing Market Index", "Moral des constructeurs (NAHB)", _LOGEMENT),
    ("House Price Balance", "Prix des logements (RICS)", _LOGEMENT),
    ("HPI", "Prix des logements", _LOGEMENT),
    ("Mortgage Approvals", "Crédits immobiliers accordés", _LOGEMENT),
    # ── Le moral ──
    ("German Ifo", "Climat des affaires allemand (Ifo)", "Le baromètre de la première économie européenne."),
    ("ZEW", "Moral des investisseurs (ZEW)", "Ce que les professionnels de la finance attendent des six prochains mois."),
    ("Sentix", "Moral des investisseurs européens (Sentix)", "Ce que les investisseurs attendent de la zone euro."),
    ("UoM Consumer Sentiment", "Moral des ménages américains (Michigan)",
     "Ce que les ménages pensent de l'économie, et de l'inflation à venir."),
    ("Consumer Confidence", "Confiance des consommateurs", _MENAGES),
    ("Consumer Sentiment", "Moral des ménages", _MENAGES),
    ("Consumer Climate", "Moral des ménages", _MENAGES),
    ("Economic Optimism", "Optimisme des ménages américains", _MENAGES),
    ("Watchers Sentiment", "Moral des commerçants au Japon", "Chauffeurs, serveurs, vendeurs : ceux qui voient l'économie en premier."),
    ("Small Business Index", "Moral des petites entreprises américaines (NFIB)", _PATRONS),
    ("Business Confidence", "Moral des entreprises", _PATRONS),
    ("Economic Barometer", "Baromètre économique suisse (KOF)", "Au-dessus de 100, l'économie devrait accélérer dans les mois qui viennent."),
    ("Economic Expectations", "Attentes des économistes", "Ce que les professionnels attendent des six prochains mois."),
    ("Leading Ind", "Indicateur avancé", "Plusieurs chiffres réunis pour deviner la suite de l'économie."),
    # ── Les comptes d'un pays, l'argent qui circule ──
    ("USD-Denominated Trade Balance", "Balance commerciale, en dollars", "La différence entre exportations et importations."),
    ("Goods Trade Balance", "Balance commerciale des biens", "La différence entre exportations et importations, sans les services."),
    ("Trade Balance", "Balance commerciale", "La différence entre exportations et importations."),
    ("Current Account", "Balance des paiements courants", "Ce que le pays gagne et dépense avec le reste du monde."),
    ("Budget Balance", "Solde du budget de l'État", "La différence entre ce que l'État encaisse et ce qu'il dépense."),
    ("Public Sector Net Borrowing", "Emprunts de l'État britannique", "Ce que l'État a dû emprunter dans le mois."),
    ("Budget Release", "Présentation du budget", "Les impôts et les dépenses à venir : la devise et les taux du pays réagissent."),
    ("Forecast Statement", "Prévisions budgétaires", "Les impôts et les dépenses à venir : la devise et les taux du pays réagissent."),
    ("TIC Long-Term", "Achats étrangers de titres américains", "L'argent que le reste du monde place aux États-Unis."),
    ("Foreign Currency Reserves", "Réserves de change", "Les devises que détient la banque centrale."),
    ("Money Supply", "Masse monétaire", "L'argent qui circule dans l'économie."),
    ("Money Stock", "Masse monétaire", "L'argent qui circule dans l'économie."),
    ("Monetary Base", "Base monétaire", "L'argent créé par la banque centrale."),
    ("New Loans", "Nouveaux crédits en Chine", "Ce que les banques chinoises ont prêté dans le mois."),
    ("Private Loans", "Crédits aux ménages", "Des crédits qui repartent annoncent souvent des dépenses."),
    ("Private Sector Credit", "Crédits au secteur privé", "Des crédits qui repartent annoncent souvent des dépenses."),
    ("Lending to Individuals", "Crédits aux particuliers", "Des crédits qui repartent annoncent souvent des dépenses."),
    ("Bond Auction", "Vente d'emprunts d'État", "Quand les acheteurs manquent, les taux montent."),
    ("Visitor Arrivals", "Arrivées de touristes", "Le tourisme pèse lourd dans l'économie du pays."),
    # ── Les réunions et les jours à part ──
    ("OPEC", "Réunion de l'OPEP", "Ce que les pays producteurs décident de pomper fait bouger le pétrole."),
    ("G7 ", "Réunion du G7", _REUNION),
    ("G20", "Réunion du G20", _REUNION),
    ("IMF Meetings", "Réunions du FMI", _REUNION),
    ("WEF", "Forum économique mondial (Davos)", _REUNION),
    ("Jackson Hole", "Rencontre de Jackson Hole", "Les banquiers centraux du monde entier s'y parlent, et y annoncent parfois la suite."),
    ("Eurogroup", "Réunion de l'Eurogroupe", _REUNION),
    ("ECOFIN", "Réunion des ministres des Finances européens", _REUNION),
    ("Economic Summit", "Sommet économique", _REUNION),
    ("Economic Forecasts", "Prévisions économiques", "Où l'on voit la croissance et les prix dans les mois qui viennent."),
    ("Stress Test", "Tests de résistance des banques", "Les banques tiendraient-elles en cas de crise ? La réponse, banque par banque."),
    ("Election", "Élection", "Un résultat inattendu fait bouger la devise et les actions du pays."),
    ("Daylight Saving", "Changement d'heure", "Les horaires des marchés se décalent d'une heure."),
    ("Bank Holiday", "Jour férié", "Marché fermé ou peu actif dans ce pays."),
    # ── Ce qui reste, par banque centrale ──
    ("FOMC", "Fed (FOMC)",
     "Tout ce que dit la Fed sur ses prochains taux déplace le dollar, l'or et les indices."),
    ("ECB", "BCE",
     "Les mots de la BCE sur l'inflation et les taux font bouger l'euro et les actions européennes."),
    ("BOJ", "Banque du Japon", "Fait bouger le yen, et par ricochet tous les marchés quand elle surprend."),
]
PAYS = {"USD": "États-Unis", "EUR": "Zone euro", "GBP": "Royaume-Uni", "JPY": "Japon",
        "CHF": "Suisse", "CAD": "Canada", "AUD": "Australie", "NZD": "Nouvelle-Zélande",
        "CNY": "Chine", "All": "Monde"}
IMPORTANCE = {"High": "forte", "Medium": "moyenne", "Low": "faible", "Holiday": "férié"}
BANQUES = {"USD": "Fed", "EUR": "BCE", "GBP": "Banque d'Angleterre", "JPY": "Banque du Japon",
           "CHF": "Banque nationale suisse", "CAD": "Banque du Canada", "AUD": "Banque d'Australie",
           "NZD": "Banque de Nouvelle-Zélande"}

# Le pays quand la ligne parle de la zone euro entière ; la racine évite « allemand en Allemagne ».
_LIEUX = [("French ", " en France", "franç"), ("German ", " en Allemagne", "allema"),
          ("Spanish ", " en Espagne", "espagn"), ("Italian ", " en Italie", "itali")]
_ETAPES = [("Flash ", "première estimation"), ("Advance ", "première estimation"),
           ("Prelim ", "chiffre provisoire"), ("Revised ", "chiffre révisé"), ("Final ", "chiffre définitif")]
_DUREES = [("ytd/y", "depuis le début de l'année"), ("3m/y", "sur un an"), ("m/m", "sur un mois"),
           ("q/q", "sur un trimestre"), ("y/y", "sur un an"), ("q/y", "sur un an")]

# Qui parle, quand le titre est « … Speaks » ou « … Testifies ».
_ORATEURS = [(r"\bFed\b|FOMC", "Fed"), (r"\bECB\b", "BCE"), (r"\bBuba\b", "Bundesbank"),
             (r"\bBOE\b|\bMPC\b", "Banque d'Angleterre"), (r"\bBOJ\b", "Banque du Japon"),
             (r"\bBOC\b", "Banque du Canada"), (r"\bRBA\b", "Banque d'Australie"),
             (r"\bRBNZ\b", "Banque de Nouvelle-Zélande"), (r"\bSNB\b|Gov Board", "Banque nationale suisse"),
             (r"Treasury", "Trésor américain")]


def _discours(titre: str, pays: str | None) -> str | None:
    """« FOMC Member Waller Speaks » : « Discours de Waller (Fed) »."""
    m = re.search(r"((?:(?:de|von|van|der|del|la) )*[A-ZÀ-Ý][\w'’-]+) (?:Speaks|Testifies)", titre)
    if not m:
        return None
    qui = m[1]
    ou = next((nom for motif, nom in _ORATEURS if re.search(motif, titre)), None)
    if ou is None and "President" in titre and pays == "USD":
        ou = "Maison-Blanche"
    de = " : " if qui[0].islower() else " d'" if qui[0] in "AEIOUÉÈÊ" else " de "
    return f"Discours{de}{qui}{f' ({ou})' if ou else ''}"


def libelle(titre: str, pays: str | None = None) -> tuple[str, str]:
    """Le nom français d'une annonce et, en une phrase, pourquoi elle compte."""
    discours = _discours(titre, pays)
    if discours:
        return discours, "Un discours peut déplacer le marché s'il laisse entendre un changement de politique."
    for motif, fr, pourquoi in LIBELLES:
        if motif.lower() in f"{titre} ".lower():
            b = BANQUES.get(pays or "")
            fr = fr.replace("{b}", f" ({b})" if b else "")
            lieu = next((ou for cle, ou, racine in _LIEUX if cle in titre and racine not in fr.lower()), "")
            etape = next((f", {mot}" for cle, mot in _ETAPES if cle in titre), "")
            ans = re.match(r"(?:\w+ )?(\d+)-y ", titre)
            duree = f" à {ans[1]} an{'s' if ans[1] != '1' else ''}" if ans else ""
            return f"{fr}{lieu}{duree}{etape}", pourquoi
    return titre, ""


def periode(titre: str, pays: str | None = None) -> str | None:
    """Sur quelle durée le chiffre se compte : « CPI m/m » et « CPI y/y » sortent ensemble et ne disent pas la même chose."""
    if pays == "USD" and "q/q" in titre and re.search(r"GDP|Productivity|Labor Costs", titre):
        return "en rythme annuel"
    return next((mots for cle, mots in _DUREES if cle in titre), None)


def chiffre(v) -> str | None:
    """« 54.1 » → « 54,1 », « 201K » → « 201 000 » : le calendrier est publié à l'anglaise."""
    if not v:
        return None
    v = str(v).strip()
    if re.fullmatch(r"[\d.]+\|[\d.]+", v):      # une vente d'emprunts : le taux obtenu, puis la demande
        taux, demande = v.replace(".", ",").split("|")
        return f"{taux}\u202f%, demande {demande} fois l'offre"
    if m := re.fullmatch(r"(-?)([\d.]+)K", v):      # le « k » des Anglais, pour des milliers, ne se lit pas en français
        return ("−" if m[1] and float(m[2]) else "") + f"{round(float(m[2]) * 1000):,}".replace(",", "\u202f")
    v = re.sub(r"^-(?=\d)", "−", v).replace(".", ",")
    v = v.replace("%", "\u202f%")
    for suffixe, fr in (("M", "\u202fM"), ("B", "\u202fMd"), ("T", "\u202fbillions")):
        if v.endswith(suffixe):
            v = v[:-1] + (fr[:-1] if fr.endswith("s") and re.match(r"[−-]?[01]\b", v) else fr)
            break
    return v




# ── Une annonce, telle que l'écran la montre ──────────────────────────────

from datetime import datetime, timezone  # noqa: E402
from zoneinfo import ZoneInfo  # noqa: E402

from .familles import FAMILLES  # noqa: E402

PARIS = ZoneInfo("Europe/Paris")
JOURS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
        "septembre", "octobre", "novembre", "décembre"]


def presenter(r: dict) -> dict:
    q = datetime.fromisoformat(str(r["quand"]).replace("Z", "+00:00"))
    if q.tzinfo is None:
        q = q.replace(tzinfo=timezone.utc)
    quand = q.astimezone(PARIS)
    jour = "1er" if quand.day == 1 else quand.day
    fr, pourquoi = libelle(r["titre"], r["pays"])
    fam = FAMILLES.get(r.get("famille") or "")
    if fam and fam["type"] == "decision" and fr.startswith("Décision"):
        # la décision elle-même ; le communiqué et la conférence de presse du même jour gardent leur nom
        fr, pourquoi = fam["nom"], fam["explication"]
    elif fam and not pourquoi:
        pourquoi = fam["explication"]
    res = r.get("resultat") or {}
    return {
        "id": r.get("id"),
        "titre": fr,
        "titre_origine": r["titre"],
        "periode": periode(r["titre"], r["pays"]),
        "pourquoi": pourquoi,
        "famille": r.get("famille"),
        "famille_nom": fam["nom"] if fam else None,
        "banque": r.get("banque"),
        "pays": r["pays"],
        "pays_nom": PAYS.get(r["pays"], r["pays"]),
        "quand": quand.isoformat(),
        "jour": f"{JOURS[quand.weekday()]} {jour}",
        "date_longue": f"{JOURS[quand.weekday()]} {jour} {MOIS[quand.month - 1]}",
        "heure": quand.strftime("%H:%M") if (quand.hour, quand.minute) != (0, 0) else "journée",
        "importance": IMPORTANCE.get(r.get("importance") or "", "faible"),
        "prevision": chiffre(r.get("prevision")),
        "precedent": chiffre(r.get("precedent")),
        "officiel": bool(r.get("officiel")),
        "source": r.get("source"),
        "note": r.get("note"),
        "statut": r.get("statut") or "a_venir",
        # le moteur ne lit après coup que les annonces qui comptent (`suivi.a_resoudre`) : des autres, la fiche n'attend rien
        "suivie": bool(fam) and r.get("importance") in ("High", "Medium"),
        "resume": res.get("resume"),
        "lecture": (res.get("lecture") or {}).get("sens"),
    }
