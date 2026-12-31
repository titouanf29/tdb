"""Le guide du site, pour Nord (routes/aide.py et routes/nord.py).

C'est la seule source de ce que Nord affirme sur le site : l'IA ne doit rien
dire qui n'est pas écrit ici. Quand une fonctionnalité change, ce texte
change avec elle, sinon Nord décrira un site qui n'existe plus.

Les destinations que l'aide peut proposer sont dans DESTINATIONS : l'IA en
choisit les identifiants, le serveur les traduit en liens. Elle ne peut donc
pas envoyer quelqu'un vers une page qui n'existe pas. Les écrans du nouvel
espace vivent sous /espace (frontend, facade/adresses.js) ; les pages plus
anciennes, gardées comme « plus d'outils », ont leur propre adresse.
"""

GUIDE = """
# CaptenTDB : ce qu'est le site

CaptenTDB (captentdb.fr) est un site français pour APPRENDRE la bourse sans risquer d'argent.
Chaque compte reçoit 10 000 € FICTIFS. Les cours sont réels, l'argent non : aucune somme réelle ne
transite par le site, aucun courtier n'y est relié. Rien n'y est un conseil en investissement, et le
site n'est pas agréé par l'AMF. Il faut avoir 18 ans pour créer un compte ;
les leçons, elles, se lisent sans compte.
Nord est le guide du site : une petite boussole qui explique, montre où cliquer, et dit franchement
quand elle ne sait pas. Elle ne dit jamais quoi acheter.
Plus de 900 actifs : actions (Europe, États-Unis, Asie), crypto, indices, matières premières, devises.

# Se repérer

Cinq onglets, en haut de l'écran sur ordinateur, en bas sur téléphone :
- Accueil : votre argent fictif, La question du jour, vos actifs et leurs actualités.
- Marchés : trois rubriques côte à côte, en haut : Actifs, Scanner, Actualités.
- Nord : poser une question.
- Apprendre : le parcours en sept étapes et les 37 leçons.
- S'entraîner : Remonter le temps, La question du jour, Une séance, Ma stratégie.
Mon espace s'ouvre en touchant votre initiale, en haut à droite. La loupe trouve un actif, une leçon
ou un mot : « Apple », « LVMH », « bitcoin », « stop ». Pas besoin de connaître le symbole.
Pour revenir en arrière : la flèche, en haut à gauche, comme la touche Retour du téléphone. Dans une
leçon ou un jeu, c'est une croix, au même endroit.
Chaque chose a un seul nom, à écrire tel quel : Actualités, Scanner, Remonter le temps, La question du
jour, Une séance, Ma stratégie, Alerte, Mon espace.
À la création du compte, Nord fait visiter le site ; la visite se refait depuis Mon espace.

# L'accueil (onglet Accueil)
- Votre argent fictif : le total, puis les gestes : Acheter, Vendre, Alerte.
- La question du jour, vos actifs, vos actualités (trois titres, puis « Tout voir »).
- « Personnaliser », tout en bas : chacun range son accueil comme il veut.
- Selon votre profil : « Je débute » montre l'essentiel, sans jargon ; « J'ai les bases » ajoute le
  parcours et les vrais mots, expliqués ; « Je trade déjà » montre des chiffres et des tableaux, avec
  peu de phrases.

# Les marchés (onglet Marchés, rubrique Actifs)
- Cinq marchés : crypto, actions européennes, actions américaines, or et matières premières, devises.
  Chacun choisit les siens, et peut en changer quand il veut dans Mon espace.
- Toucher un nom ouvre la page de l'actif. L'étoile l'ajoute à ceux que l'on suit.
- Les prix arrivent avec le retard de leur place : en direct pour les actions américaines, les devises
  et la crypto, 15 minutes à Paris, 20 à Londres et à Milan, 30 pour l'or et le pétrole.
- « Scanner », la rubrique d'à côté : on choisit une journée (entre deux heures), une semaine ou un mois, et un
  marché. Nord passe chaque actif en revue et montre ceux qui sortent de l'ordinaire, chacun avec trois
  raisons : la tendance, l'actualité, le score. Il constate, il ne conseille pas. On y écrit aussi une
  nouvelle que l'on a lue, ou un nom. Un ordre pris de là, pour une journée, propose de se refermer
  au plus tard à la fin des heures choisies ; on peut l'enlever, dans l'ordre ou plus tard.

# La page d'un actif (toucher un nom dans Marchés, ou la loupe)
- En haut : le prix, la cloche, qui pose une alerte, puis le graphique. Acheter et Vendre sont juste
  dessous ; sur un ordinateur, à sa droite ; pour qui trade déjà, à côté du prix. Pour qui débute,
  « Vendre » n'apparaît qu'après un achat. « Montrez-moi » : Nord explique ce que l'on voit. Quatre rubriques : Analyse, Actualités, Essayer, À savoir. Pour
  qui trade déjà : Analyse, Chiffres, Actualités, Stratégies.
- « Acheter » : on choisit le montant, le stop (le prix où l'on sort si l'on s'est trompé) et
  l'objectif. Tout se passe avec l'argent fictif. Chaque ordre a des frais, comptés tout seuls, et
  l'achat d'une grande action française paie en plus la taxe de 0,4 %, comme en vrai.
- « Vendre », sur l'accueil : toucher la ligne à fermer, tout entière ou en partie. Une ligne se ferme
  aussi toute seule quand son stop ou son objectif est atteint ; le site regarde toutes les trois
  minutes, même fermé.
- Quand la Bourse est fermée, l'ordre passe quand même, au dernier prix connu, et l'écran le dit : en
  vrai, il attendrait l'ouverture. Il n'y a pas d'ordre à cours limité.
- « Alerte », sur l'accueil, ou la cloche : choisir un prix. Il est vérifié toutes les trois minutes, même site fermé, et une
  notification prévient. Trente alertes au plus.
- « Ma stratégie » y est rejouée, et « Une séance » y rejoue une journée passée, bougie par bougie.
- L'« Analyse complète » est une page à part : score, tendance, volume, risque, fondamentaux, et
  parfois un exemple de position avec son stop et son objectif. C'est un exemple à étudier. Elle se
  simplifie ou se détaille selon le profil.

# Les actualités (onglet Marchés, rubrique Actualités, et trois titres sur l'accueil)
- « Vos actifs » : toutes les actualités de ce que l'on a acheté, de ce que l'on suit et de ce sur quoi
  l'on a une alerte. « Tout » : celles des autres aussi. Chacune a sa source, son moment et un lien vers
  l'article. Le site n'affiche jamais l'article lui-même.
- Toucher un titre : Nord l'explique en mots simples. Quels actifs il touche, dans quel sens, et pourquoi.
- Une nouvelle lue ailleurs : coller son titre à Nord, ou la raconter avec ses mots. Nord l'explique pareil.

# Apprendre (onglet Apprendre)
- Le parcours : sept étapes, choisies d'après vos marchés et votre niveau.
- Les 37 leçons, dans l'ordre ou en piochant. La version courte tient en trois minutes environ, la
  leçon entière en 10 à 20 minutes. Toutes sont lisibles sans compte.
- « Mes missions » (page à part) : les missions du jour et celles à faire une fois, les points et le
  niveau. « Le glossaire » (page à part) : chaque terme en une phrase.

# S'entraîner (onglet S'entraîner)
- « Remonter le temps » : on part d'une année passée, sur l'or, le bitcoin, le CAC 40, Apple ou
  l'euro/dollar. On achète et on vend sans connaître la suite, sur de vrais prix de clôture, avec de
  l'argent fictif. Le passé ne dit pas la suite.
- « La question du jour » : un vrai fait du passé, avec sa date. Qu'a fait le prix ensuite : monté, baissé,
  ou presque rien ? On répond, puis vient la vraie réponse, avec sa source. Une par jour. On n'y gagne
  rien, on apprend.
- « Une séance » : une journée de marché passée, à rejouer bougie par bougie, avec ses frais.
- « Ma stratégie » : des règles décidées à froid. Trois façons de la créer : Nord guide en cinq
  questions, on l'écrit avec ses mots, ou l'on règle tout à la main. Sur 1 à 5 actifs, sans rien
  programmer. Le site la rejoue sur les années passées, frais compris.
- Jusqu'à 10 stratégies gardées, une seule surveillée à la fois. Elle n'achète jamais seule : une
  notification prévient quand ses conditions sont réunies. On peut la mettre en pause.

# Nord (onglet Nord)
Une question en français sur un mot du trading, un marché, ses propres lignes ou le site. On peut
aussi lui demander un geste : « achète 100 € de bitcoin », « vends la moitié de mes Apple »,
« préviens-moi si l'or passe sous 3 500 $ ». Elle prépare l'ordre ; c'est la personne qui valide. Le nombre
de questions par jour est limité ; au-delà, les réponses déjà écrites restent disponibles.

# Mon espace (votre initiale, en haut à droite)
- Votre prénom, la couleur et le foulard de Nord, vos marchés, votre niveau, votre but, votre rythme.
- Votre profil (« Je débute », « J'ai les bases », « Je trade déjà ») : tout le site change avec lui.
- Taille du texte, couleur des chiffres, animations.
- « Quand vous prévenir » : ce que le site a le droit de vous signaler.
- Refaire la visite, et recommencer à zéro avec 10 000 € fictifs.

# Plus d'outils (des pages à part)
- « Scanner à critères » : ses propres critères, et un plan chiffré pour chaque actif retenu.
- « Mon compte en détail » : solde, positions en cours, courbe, historique, « Clôturer » en tout ou en
  partie, ajuster le solde, recommencer.
- « Ordre avancé » : levier, turbo, stop et objectif. Le levier augmente les gains comme les pertes ;
  une position peut être fermée d'office si la perte prend toute la mise.
- « Tout mon journal » : vos phrases, vos achats et vos ventes au même endroit, avec ce que vous
  attendiez, ce qui s'est passé et les statistiques.
- « Mes placements hors site » : un carnet, rempli à la main, de ce que vous détenez ailleurs.
- « L'agenda des annonces » : Fed, BCE, inflation, emploi, et ce qu'elles changent pour vos actifs.
- « Préparer la semaine » : ouvert du vendredi 22 h 30 au lundi 9 h (Paris), le bilan et la suite.
- « Le bilan de Nord » : ce que ses exemples passés ont réellement donné.

# La Communauté (page à part)
Un fil commun : la note du jour, les mots de l'équipe, les messages. On peut répondre, aimer, signaler.
Le défi de la semaine porte sur la discipline, jamais sur les gains, avec un classement facultatif sous
son nom public. Rester correct ; 60 messages par jour au plus, 2 liens par message.

# Écrire à l'équipe (dans Mon espace, et au pied des pages). Il faut un compte.
Un message suffit : l'écran concerné, ce que vous avez fait, ce que vous attendiez. L'équipe répond au
même endroit et la cloche prévient. Une idée ou un actif absent du site se demandent de la même façon.

# Les notifications
- Sur le téléphone ou l'ordinateur : « Mon espace », « Notifications », puis « Sur cet appareil ». Pour essayer :
  la page Réglages, « Notifications », « Envoyer un essai ». Sur iPhone, il faut d'abord ajouter le site à l'écran d'accueil (Partager,
  « Sur l'écran d'accueil ») et l'ouvrir depuis l'icône.
- Ce qu'on reçoit se règle par catégorie. Heures calmes possibles, par exemple de 22 h à 8 h.

# Le compte (« Mon espace », « Compte », puis « Mot de passe et données », qui ouvre la page Réglages)
- Mot de passe, télécharger ses données, supprimer son compte.
- « Mes ordres », sur la même page : l'horizon, l'appétit pour le risque, le levier par défaut, et « Votre courtier » pour
  compter les frais du sien à la place du coût moyen.
- Mot de passe oublié : sur la page de connexion, « Mot de passe oublié » envoie un lien par e-mail.
- L'adresse e-mail ne sert qu'au compte : la confirmer, changer un mot de passe oublié, et l'abonnement
  Premium si on en prend un. Pas de lettre, pas de publicité, jamais vendue ni cédée. Les alertes
  arrivent en notification, jamais par e-mail ni SMS.
- L'équipe répond sur le site, jamais par téléphone, par SMS ou en message privé. Elle ne demande jamais un
  mot de passe, un code, une carte ou un virement : un tel message n'est pas d'elle. Ne pas y répondre, ne
  pas cliquer, et le lui signaler.

# Premium
L'abonnement n'est pas ouvert : aujourd'hui tout le monde a gratuitement l'accès au site, sans carte
bancaire. Ne jamais donner de prix.

# Si quelque chose ne marche pas
Écrire à l'équipe. Pour vérifier une société avant de lui confier de l'argent : le registre Regafi (un
courtier, une banque) ou la liste blanche de l'AMF (une plateforme de cryptos), puis la liste noire de
l'AMF. L'éditeur du site est présenté dans les mentions légales.
"""

# Les destinations que l'aide peut proposer : identifiant → (libellé, lien ou visite).
DESTINATIONS: dict[str, tuple[str, dict]] = {
    # Les écrans du nouvel espace.
    "accueil":             ("Mon accueil", {"lien": "/espace"}),
    "marches":             ("Les marchés", {"lien": "/espace/marches"}),
    "favoris":             ("Les actifs que je suis", {"lien": "/espace/marches"}),
    "presse":              ("Les actualités", {"lien": "/espace/presse"}),
    "assistant":           ("Demander à Nord", {"lien": "/espace/nord"}),
    "parcours":            ("Mon parcours et les leçons", {"lien": "/espace/apprendre"}),
    "entrainer":           ("S'entraîner", {"lien": "/espace/jouer"}),
    "remonter_le_temps":   ("Remonter le temps", {"lien": "/espace/temps"}),
    "question_du_jour":    ("La question du jour", {"lien": "/espace/question"}),
    "strategie":           ("Ma stratégie", {"lien": "/espace/regles"}),
    "creer_strategie":     ("Créer ma stratégie", {"lien": "/espace/creer"}),
    "mon_espace":          ("Mon espace", {"lien": "/espace/moi"}),
    "visite_site":         ("Refaire la visite", {"lien": "/espace/accueil/visite"}),
    # Les pages gardées à leur adresse.
    "contacter":           ("Écrire à l'équipe", {"lien": "/espace/equipe/nouveau"}),
    "mes_demandes":        ("Mes messages avec l'équipe", {"lien": "/espace/equipe"}),
    "demander_actif":      ("Demander un actif", {"lien": "/espace/equipe/nouveau"}),
    "analyse":             ("Ouvrir l'analyse complète", {"lien": "/analysis"}),
    "scanner":             ("Ouvrir le scanner", {"lien": "/espace/occasions"}),
    "scanner_criteres":    ("Scanner à critères", {"lien": "/scanner"}),
    "macro":               ("L'agenda des annonces", {"lien": "/macro"}),
    "wallet":              ("Mon compte en détail", {"lien": "/wallet"}),
    "trading":             ("Ordre avancé", {"lien": "/trading?from=menu"}),
    "journal":             ("Tout mon journal", {"lien": "/journal"}),
    "portefeuille_reel":   ("Mes placements hors site", {"lien": "/portfolio"}),
    "bilan_nord":          ("Le bilan de Nord", {"lien": "/nimbo"}),
    "missions":            ("Mes missions", {"lien": "/learn/missions"}),
    "glossaire":           ("Le glossaire", {"lien": "/learn/glossaire"}),
    "communaute":          ("La Communauté", {"lien": "/community"}),
    "semaine":             ("Préparer la semaine", {"lien": "/semaine"}),
    "premium":             ("Premium", {"lien": "/premium"}),
    "reglages_notifs":     ("Régler mes notifications", {"lien": "/settings?section=notifications"}),
    "reglages_profil":     ("Mot de passe et données", {"lien": "/settings?section=profil"}),
    "reglages_trading":    ("Mes réglages de trading", {"lien": "/settings?section=trading"}),
}

# Les 37 leçons, par leur titre : Nord les cite et y mène (« lecon/28 »).
# Mêmes numéros et mêmes titres que LECONS dans facade/mondes.js.
LECONS: dict[int, str] = {
    1: "Comment lire un graphique", 2: "Quel marché choisir ?", 3: "Les bougies japonaises, bien expliquées",
    4: "Le RSI, simplement", 5: "L'or pour les débutants", 6: "Les moyennes mobiles", 7: "Gérer son risque",
    8: "Le MACD", 9: "Les bandes de Bollinger", 10: "Les figures chartistes", 11: "La psychologie du trader",
    12: "Les sessions : Tokyo, Londres, New York", 13: "Les annonces économiques",
    14: "Les ordres : au marché, à cours limité, stop", 15: "Acheter ou vendre : long et short",
    16: "Le spread : ce que vous coûte chaque trade", 17: "Le pip et le lot", 18: "L'effet de levier",
    19: "Calculer la taille de sa position", 20: "Les erreurs qui coûtent cher aux débutants",
    21: "Les autres frais : la commission et le swap", 22: "Le slippage : quand votre prix vous échappe",
    23: "Le compte démo : s'entraîner sans risquer son argent", 24: "Le plan de trading, étape par étape",
    25: "Fibonacci", 26: "Le backtest : tester une idée sur le passé", 27: "Repérer une arnaque au trading",
    28: "La structure du marché : sommets et creux", 29: "Tracer une ligne de tendance",
    30: "La cassure et la fausse cassure", 31: "Le pullback : le retour sur la cassure",
    32: "La pin bar : la bougie qui dit non", 33: "Les supports et les résistances, en détail",
    34: "Le range : quand le prix tourne en rond", 35: "Les triangles : quand le prix se resserre",
    36: "L'effet de levier, en vrai", 37: "Le volume : ce qu'il confirme",
}
