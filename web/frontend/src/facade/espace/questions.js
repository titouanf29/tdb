// « Se tester » après une leçon courte : trois questions, sur ce que l'essentiel vient de dire, et sur rien d'autre.
// Chaque réponse se trouve dans la leçon courte elle-même : l'idée, la manipulation, ou l'explication de sa question (lecons.js, mains.js). Une leçon courte qui change se relit ici.
// Les cinq questions de la leçon entière, elles, sont avec son texte, dans src/lib/cours.
// numéro : trois fois [la question, la bonne réponse puis deux autres, pourquoi, en une phrase]. Quand les réponses se suivent (1, 10, 100…), elles gardent leur ordre, et le rang de la bonne est dit à la fin.
const Q = {
  1: [
    ['Sur un graphique, le temps avance…', ['vers la droite', 'vers la gauche', 'vers le haut'], 'À gauche c’est le passé, tout à droite c’est maintenant.'],
    ['Sur un graphique, le point le plus haut, c’est le jour où le prix était…', ['le plus élevé', 'le plus bas', 'le plus calme'], 'Le prix monte vers le haut : plus le point est haut, plus le prix est élevé.'],
    ['Sur un graphique, qu’y a-t-il à droite d’aujourd’hui ?', ['Rien du tout', 'Le prix de demain', 'Le prix d’hier'], 'Demain n’est pas écrit : un graphique montre où était le prix, pas où il sera.'],
  ],
  2: [
    ['Y a-t-il un meilleur marché pour tout le monde ?', ['Non, chacun le sien', 'Oui, la crypto', 'Oui, les actions'], 'Le bon marché est celui qui vous va, à vous.'],
    ['Pour choisir votre marché, que regardez-vous ?', ['Ses horaires et son rythme', 'S’il a monté hier', 'S’il est très connu'], 'Un marché ouvert quand vous dormez ne vous sert à rien.'],
    ['Dimanche, trois heures du matin. Qu’est-ce qui est ouvert ?', ['La crypto', 'La Bourse de Paris', 'Rien du tout'], 'La crypto ne ferme jamais, ni la nuit, ni le week-end.'],
  ],
  3: [
    ['Que montre le corps d’une bougie ?', ['Le départ et l’arrivée du prix', 'Le nombre d’acheteurs', 'Le prix de demain'], 'Le corps va du prix du début au prix de la fin.'],
    ['Que montrent les mèches d’une bougie ?', ['Jusqu’où le prix est allé', 'Combien de temps il reste', 'Combien de gens ont acheté'], 'Elles gardent le plus haut et le plus bas de la période.'],
    ['La période est finie. La bougie…', ['ne bouge plus', 'grandit encore', 'disparaît'], 'Elle se forme pendant la période, et reste ainsi ensuite.'],
  ],
  4: [
    ['Le RSI est une note qui va…', ['de 0 à 10', 'de 0 à 100', 'de 0 à 1 000'], 'Tout en bas, le prix a beaucoup baissé ; tout en haut, il a beaucoup monté.', 1],
    ['Le RSI dit-il où ira le prix ?', ['Non', 'Oui, quand il passe sous 30', 'Oui, toujours'], 'Il dit seulement si le prix a bougé vite ces derniers temps.'],
    ['Le RSI est sous 30. Le prix peut-il encore baisser ?', ['Oui, c’est possible', 'Non, il va remonter', 'Non, il ne bouge plus'], 'La baisse a été forte, et elle peut continuer.'],
  ],
  5: [
    ['En quelle monnaie se paie l’or ?', ['En dollars', 'En euros', 'En livres'], 'L’or se paie en dollars, et c’est pour cela que l’euro change votre gain.'],
    ['Une once d’or, c’est environ…', ['3 grammes', '31 grammes', '310 grammes'], 'Le prix de l’or est celui d’une once, soit environ 31 grammes.', 1],
    ['À quoi l’or réagit-il surtout ?', ['Aux taux américains et à l’inquiétude', 'À la météo et aux récoltes', 'À l’ouverture des bijouteries'], 'Quand les taux changent, ou que l’inquiétude monte, l’or bouge.'],
  ],
  6: [
    ['Une moyenne mobile, c’est…', ['le prix moyen des derniers jours', 'le prix le plus haut de l’année', 'le prix prévu pour demain'], 'On fait la moyenne des derniers jours, et l’on recommence chaque jour.'],
    ['À quoi sert une moyenne mobile ?', ['À effacer le bruit', 'À deviner demain', 'À payer moins cher'], 'Les petits mouvements s’effacent, et la direction se voit mieux.'],
    ['Une moyenne sur 200 jours est…', ['calme, mais en retard', 'nerveuse et rapide', 'toujours juste'], 'Plus la durée est longue, plus elle tarde à réagir.'],
  ],
  7: [
    ['Quand décide-t-on de ce que l’on accepte de perdre ?', ['Avant d’acheter', 'Quand le prix baisse', 'Après avoir vendu'], 'Avant d’acheter, on décide encore au calme.'],
    ['Dix pertes de suite, à 1 % chacune. Sur 10 000 €, il reste…', ['un peu plus de 9 000 €', 'environ 5 000 €', 'plus rien du tout'], 'Dix petites pertes coûtent un peu moins de 1 000 €, pas tout le compte.'],
    ['Vous risquez 10 % à chaque fois, au lieu de 1 %. Une mauvaise série…', ['fait bien plus mal', 'ne change rien', 'fait moins mal'], 'Plus on perd, plus il faut regagner ensuite pour revenir.'],
  ],
  8: [
    ['Que compare le MACD ?', ['Deux moyennes mobiles', 'Deux actions', 'Deux journées'], 'Il compare une moyenne rapide et une moyenne lente.'],
    ['Les deux moyennes du MACD s’écartent. Le mouvement…', ['prend de la force', 's’arrête', 'repart à zéro'], 'Plus l’écart grandit, plus le mouvement est fort.'],
    ['Le MACD donne son signal…', ['un peu après le mouvement', 'un peu avant le mouvement', 'la veille du mouvement'], 'Il ne connaît que le prix passé : il confirme, il ne devine pas.'],
  ],
  9: [
    ['Le prix s’agite. Que font les deux bandes ?', ['Elles s’écartent', 'Elles se resserrent', 'Elles s’effacent'], 'Plus le prix s’agite, plus elles s’éloignent l’une de l’autre.'],
    ['Les bandes disent-elles de quel côté le prix va partir ?', ['Non', 'Oui, vers le haut', 'Oui, vers le bas'], 'Elles disent si le prix est calme ou agité, c’est tout.'],
    ['Où se trouve le prix, le plus souvent ?', ['Entre les deux bandes', 'Au-dessus des bandes', 'En dessous des bandes'], 'Les deux bandes l’encadrent, une de chaque côté.'],
  ],
  10: [
    ['Sur un graphique, une figure, c’est…', ['une forme qui revient', 'une promesse de gain', 'un ordre d’achat'], 'Double creux, tête et épaules, triangle : des formes que l’on revoit souvent.'],
    ['Une très belle figure peut-elle échouer ?', ['Oui, cela arrive', 'Non, si elle est nette', 'Non, jamais'], 'Elle décrit ce que l’on voit, elle ne prédit pas à coup sûr.'],
    ['La figure échoue. Avec un stop, votre perte est…', ['plus petite', 'plus grande', 'la même'], 'Le stop vous sort tôt, au lieu de vous laisser dans la baisse.'],
  ],
  11: [
    ['Après une perte, l’envie de se refaire tout de suite est…', ['normale, mais risquée', 'toujours une bonne idée', 'réservée aux débutants'], 'Tout le monde la ressent, et la suivre mène souvent à une deuxième perte.'],
    ['Cinq pertes de suite. Celui qui double sa mise à chaque fois…', ['perd bien plus', 'perd autant', 'perd moins'], 'Chaque perte est deux fois plus grosse que la précédente.'],
    ['Pourquoi relire son plan après une perte ?', ['Il a été écrit au calme', 'Il promet un gain', 'Il efface la perte'], 'On décide mal à chaud, et le plan a été écrit à froid.'],
  ],
  12: [
    ['Quand les prix bougent-ils le plus ?', ['Quand deux places sont ouvertes ensemble', 'Quand une seule place est ouverte', 'Quand toutes les places sont fermées'], 'Deux places ouvertes ensemble, c’est plus de monde en même temps.'],
    ['Quelle place ouvre en premier ?', ['Tokyo', 'Londres', 'New York'], 'Tokyo, puis Londres, puis New York : elles se passent le relais.'],
    ['La Bourse de New York vient d’ouvrir. À Paris, c’est…', ['l’après-midi', 'le matin', 'la nuit'], 'New York ouvre quand Londres est encore ouverte : c’est l’après-midi, à Paris.'],
  ],
  13: [
    ['L’heure d’une grande annonce est connue…', ['à l’avance', 'juste après', 'le lendemain'], 'Taux, inflation, emploi : on sait quand le chiffre tombera.'],
    ['Au moment de l’annonce, le prix peut sauter…', ['vers le haut ou vers le bas', 'vers le haut seulement', 'vers le bas seulement'], 'On connaît l’heure, jamais le sens.'],
    ['Attendre que l’annonce soit passée, ça coûte…', ['rien', 'un peu', 'très cher'], 'C’est agir à cet instant qui coûte plus cher.', 0],
  ],
  14: [
    ['Vous voulez acheter tout de suite, au prix du moment. Quel ordre ?', ['Au marché', 'À cours limité', 'Un stop'], 'Au marché, l’ordre passe tout de suite, au prix du moment.'],
    ['Votre ordre à cours limité attend 150 €. Le prix reste au-dessus. Que se passe-t-il ?', ['Vous n’achetez pas', 'Vous achetez plus cher', 'Vous achetez la moitié'], 'À cours limité, c’est votre prix ou rien.'],
    ['Quel ordre attend qu’un prix soit franchi ?', ['Le stop', 'L’ordre au marché', 'Aucun des deux'], 'Le stop ne fait rien, jusqu’au moment où le prix franchit son niveau.'],
  ],
  15: [
    ['Vous achetez pour revendre plus haut. Vous êtes…', ['long', 'short', 'ni l’un ni l’autre'], 'Long, on achète d’abord, et l’on gagne quand ça monte.'],
    ['Vous êtes short, et le prix baisse. Vous…', ['gagnez', 'perdez', 'ne gagnez rien'], 'Vous rachetez moins cher que vous n’avez vendu.'],
    ['Quand on est short, la perte peut-elle grossir sans limite ?', ['Oui, d’où le stop', 'Non, elle s’arrête à la mise', 'Non, le prix finit par baisser'], 'Un prix peut monter sans plafond, et la perte avec lui.'],
  ],
  16: [
    ['Il y a deux prix. Lequel est le plus élevé ?', ['Celui pour acheter', 'Celui pour vendre', 'C’est le même'], 'On achète un peu plus cher que l’on ne revend.'],
    ['L’écart entre les deux prix se paie…', ['à chaque aller-retour', 'une seule fois par an', 'seulement si l’on perd'], 'On le paie chaque fois que l’on achète, puis que l’on revend.'],
    ['L’écart est de 0,10 €. Pour être à zéro, le prix doit monter…', ['de 0,01 €', 'de 0,10 €', 'de 1 €'], 'Les 10 premiers centimes remboursent l’écart, et le gain vient après.', 1],
  ],
  17: [
    ['Le lot, c’est…', ['la taille de votre achat', 'le prix d’une devise', 'le nom d’une devise'], 'Plus le lot est gros, plus chaque mouvement compte.'],
    ['L’euro/dollar passe de 1,1740 à 1,1741. C’est…', ['1 pip', '10 pips', '100 pips'], 'La quatrième décimale a avancé d’une seule marche.', 0],
    ['Votre lot est dix fois plus gros. Chaque pip compte dix fois plus…', ['en gain et en perte', 'en gain seulement', 'en perte seulement'], 'Un lot plus gros grossit tout, dans les deux sens.'],
  ],
  18: [
    ['Levier de 10, le prix monte de 1 %. Votre mise gagne…', ['1 %', '10 %', '100 %'], 'Avec un levier de 10, un mouvement de 1 % en vaut 10.', 1],
    ['Que grossit le levier ?', ['Les gains et les pertes', 'Les gains seulement', 'Les pertes seulement'], 'Il marche dans les deux sens.'],
    ['Avec un levier plus grand, la baisse qui fait tout perdre est…', ['plus petite', 'plus grande', 'la même'], 'Avec un levier de 10, une baisse de 10 % suffit déjà.'],
  ],
  19: [
    ['Votre stop est plus loin du prix. Pour ne pas risquer plus, vous achetez…', ['moins de titres', 'plus de titres', 'autant de titres'], 'Chaque titre peut perdre plus, donc il en faut moins.'],
    ['Vous risquez 50 €. Le stop est 10 € sous le prix. Combien de titres ?', ['5', '50', '500'], '50 divisé par 10, cela fait cinq titres.', 0],
    ['Un stop posé tout près du prix…', ['est vite touché', 'est toujours plus sûr', 'n’est jamais touché'], 'Un jour ordinaire suffit à l’atteindre.'],
  ],
  20: [
    ['Laquelle de ces habitudes coûte cher ?', ['Acheter sans stop', 'Acheter petit', 'Attendre un peu'], 'Trop gros, sans stop, trop souvent : ce sont les trois erreurs qui coûtent cher.'],
    ['Vous éloignez votre stop, et le prix continue de baisser. Votre perte…', ['grossit', 's’arrête', 's’efface'], 'Laissé à sa place, le stop vous aurait sorti plus tôt.'],
    ['Trop gros, sans stop, trop souvent. Quand évite-t-on ces erreurs ?', ['Avant d’acheter', 'Quand le prix baisse', 'Après la perte'], 'La taille et le stop se décident avant.'],
  ],
  21: [
    ['Quand paie-t-on la commission ?', ['À chaque ordre', 'Une fois par an', 'Quand on gagne'], 'Chaque ordre la paie, gagnant ou perdant.'],
    ['Quand paie-t-on le swap ?', ['Chaque nuit', 'Le jour de l’achat', 'Le jour de la vente'], 'Garder son achat une nuit de plus, c’est un swap de plus.'],
    ['Vous passez deux fois plus d’ordres. Vos commissions…', ['doublent', 'ne changent pas', 'baissent'], 'Ce sont de petits montants, mais ils s’additionnent.'],
  ],
  22: [
    ['Vous demandez à sortir à 50 €, et ça bouge très vite. Vous obtenez…', ['parfois un peu moins', 'toujours 50 €', 'toujours un peu plus'], 'Quand ça bouge vite, l’ordre passe un peu plus loin.'],
    ['Un stop promet-il le prix exact de sortie ?', ['Non, c’est une demande', 'Oui, au centime près', 'Oui, la nuit seulement'], 'Le prix peut sauter par-dessus, et vous sortez alors un peu plus loin.'],
    ['Un jour calme, votre ordre passe…', ['tout près de votre prix', 'très loin de votre prix', 'le lendemain matin'], 'Le prix vous échappe surtout quand ça bouge vite.'],
  ],
  23: [
    ['À quoi sert un compte démo ?', ['À se tromper gratuitement', 'À gagner de l’argent', 'À battre les autres'], 'En démo, l’erreur ne coûte rien, et elle apprend.'],
    ['En démo, vous misez toujours tout d’un coup. Le danger ?', ['En garder l’habitude', 'Perdre son argent', 'Payer des frais'], 'L’habitude prise en démo est celle que l’on garde en vrai.'],
    ['Pour que la démo vous apprenne quelque chose, traitez-la…', ['comme du vrai argent', 'comme une loterie', 'comme un concours'], 'Si l’on n’y croit pas, elle n’apprend rien.'],
  ],
  24: [
    ['Un plan tient en combien de lignes ?', ['3', '10', '30'], 'Où j’entre, où je sors si j’ai tort, où je sors si j’ai raison.', 0],
    ['« J’entre à 100 €, je sors à 120 € si j’ai raison. » Que manque-t-il ?', ['Où je sors si j’ai tort', 'Le nom du marché', 'L’heure de l’achat'], 'Un plan dit aussi où l’on s’arrête quand on se trompe.'],
    ['Le stop de votre plan est touché. Vous perdez…', ['ce qui était prévu', 'tout votre compte', 'le double du prévu'], 'La perte avait été choisie avant d’entrer.'],
  ],
  25: [
    ['Après un grand mouvement, le prix…', ['revient souvent un peu', 's’arrête toujours net', 'retombe toujours à zéro'], 'Il rend souvent une partie du chemin, mais pas toujours.'],
    ['38, 50 et 62 %, ce sont…', ['des repères', 'des promesses', 'des frais'], 'Ils aident à situer jusqu’où le prix est revenu.'],
    ['Le prix s’arrête-t-il toujours sur un de ces repères : 38, 50 ou 62 % ?', ['Non', 'Oui, au centime', 'Oui, à 50 %'], 'Un repère n’est pas une loi : le prix s’arrête où il veut.'],
  ],
  26: [
    ['Pourquoi rejouer une idée sur le passé ?', ['Pour ne pas croire sur parole', 'Pour connaître l’avenir', 'Pour payer moins de frais'], 'On voit ce qu’elle aurait donné, au lieu de la croire.'],
    ['Un réglage est parfait sur l’année passée. L’année suivante, il…', ['peut décevoir', 'gagnera à coup sûr', 'gagnera le double'], 'Trop ajusté au passé, il casse au premier imprévu.'],
    ['Une règle ne gagne que sur une seule année. C’est sans doute…', ['de la chance', 'une très bonne règle', 'une erreur de calcul'], 'Une bonne règle tient aussi sur les autres années.'],
  ],
  27: [
    ['« Il reste deux places, jusqu’à minuit. » C’est…', ['un signe d’arnaque', 'une belle occasion', 'une règle de la Bourse'], 'On vous presse pour que vous ne réfléchissiez pas.'],
    ['Un inconnu très gentil veut vous faire gagner de l’argent. Vous…', ['fermez la fenêtre', 'essayez avec peu', 'laissez votre numéro'], 'Un inconnu trop gentil est déjà un signe.'],
    ['Où vérifier si un site est sur une liste noire ?', ['Auprès de l’AMF', 'Sur ce site lui-même', 'Auprès de l’inconnu'], 'L’AMF publie des listes noires, en accès libre.'],
  ],
  28: [
    ['Des sommets à 120, 112, puis 105. Que fait le prix ?', ['Il descend', 'Il monte', 'On ne sait pas'], 'Chaque sommet est plus bas que le précédent.'],
    ['Pour savoir si ça monte, on compare…', ['les creux et les sommets', 'le vert et le rouge', 'le matin et le soir'], 'De plus en plus hauts, ça monte ; de plus en plus bas, ça descend.'],
    ['Le prix recule un peu, mais son creux reste plus haut que le précédent. Ça…', ['monte toujours', 'descend maintenant', 's’est arrêté'], 'Les creux montent encore, et le petit recul n’est que du bruit.'],
  ],
  29: [
    ['Pour commencer une ligne de tendance, on relie…', ['deux creux', 'un creux et un sommet', 'le début et la fin'], 'Deux creux donnent la ligne, et l’on attend ensuite le troisième.'],
    ['Un troisième creux touche votre ligne. Elle…', ['commence à compter', 'ne sert plus', 'garantit la suite'], 'C’est le troisième point qui la confirme.'],
    ['Votre ligne traverse les bougies. Que faites-vous ?', ['Vous la baissez un peu', 'Vous la gardez ainsi', 'Vous achetez'], 'Une bonne ligne passe sous les creux, sans couper les bougies.'],
  ],
  30: [
    ['Une fausse cassure, c’est quand le prix sort de sa zone…', ['puis y revient aussitôt', 'et ne revient jamais', 'un jour férié'], 'Il avait l’air de partir pour de bon, et il est rentré.'],
    ['Le prix vient de sortir de sa zone. Sait-on si c’est pour de bon ?', ['Non, personne', 'Oui, tout de suite', 'Oui, à la couleur'], 'On ne le sait qu’après, d’où le stop.'],
    ['Vous avez acheté la sortie, et le prix rentre dans sa zone. Votre idée…', ['ne tient plus', 'est encore meilleure', 'n’a pas changé'], 'C’est à ce moment que le stop vous sort.'],
  ],
  31: [
    ['Le prix vient de franchir une ligne. Souvent, ensuite, il…', ['revient la toucher', 'ne bouge plus', 'tombe à zéro'], 'Il revient souvent sur la ligne qu’il a franchie, mais pas toujours.'],
    ['Le prix a franchi la ligne sans vous. Que peut-on attendre ?', ['Son retour sur la ligne', 'Le lendemain matin', 'Un prix encore plus haut'], 'C’est une deuxième chance d’entrer, sans courir après.'],
    ['Le prix revient sur la ligne, puis passe dessous. Le plancher…', ['n’a pas tenu', 'est plus solide', 'monte avec lui'], 'L’ancien plafond ne sert de plancher que tant qu’il tient.'],
  ],
  32: [
    ['Longue mèche en bas, petit corps en haut. Qui a ramené le prix ?', ['Les acheteurs', 'Les vendeurs', 'Personne'], 'Le prix est descendu, puis des acheteurs l’ont ramené.'],
    ['Le prix a été renvoyé d’où il venait. Sa bougie a…', ['une longue mèche', 'un très grand corps', 'une autre couleur'], 'La mèche montre où il est allé, et le petit corps où on l’a ramené.'],
    ['Une longue mèche promet-elle la suite ?', ['Non, c’est une trace', 'Oui, une hausse', 'Oui, une baisse'], 'Elle raconte ce qui s’est passé, pas ce qui vient.'],
  ],
  33: [
    ['Trois fois, le prix monte vers 200 €, et redescend. 200 €, c’est…', ['une résistance', 'un support', 'une moyenne'], 'C’est un prix qui a déjà repoussé, comme un plafond.'],
    ['Où cherche-t-on un support ?', ['Là où ça a déjà rebondi', 'Au prix le plus haut', 'Au prix de demain'], 'On le repère dans le passé, là où le prix est déjà reparti.'],
    ['Un support, c’est plutôt…', ['une zone', 'un trait au centime près', 'une promesse'], 'Le prix peut le dépasser un peu, puis repartir.'],
  ],
  34: [
    ['Le prix tourne entre 90 et 110. Le plancher est vers…', ['90', '100', '110'], 'Le plancher est en bas, là où le prix s’arrête de baisser.', 0],
    ['Le prix tourne entre un plancher et un plafond. Pourquoi ne pas acheter au milieu ?', ['Le stop serait loin', 'C’est interdit', 'Les frais y doublent'], 'Près du plancher, le stop est tout proche, alors qu’au milieu il est loin de tout.'],
    ['Vous achetez près du plancher, avec un stop juste dessous. Si vous avez tort, vous perdez…', ['peu', 'beaucoup', 'tout'], 'Le stop est tout proche, donc la perte est petite.', 0],
  ],
  35: [
    ['Dans un triangle, les sommets baissent, et les creux…', ['montent', 'baissent aussi', 'disparaissent'], 'Les deux se rapprochent, et le prix se serre.'],
    ['Le prix se serre en triangle. De quel côté va-t-il sortir ?', ['Personne ne le sait', 'Toujours par le haut', 'Toujours par le bas'], 'Le triangle dit que ça va bouger, pas dans quel sens.'],
    ['Le prix est sorti du côté que vous aviez choisi. C’était…', ['un pari gagné', 'écrit dans le dessin', 'le seul côté possible'], 'C’est bien vu, mais le dessin ne le disait pas.'],
  ],
  36: [
    ['Levier de 20. Quelle baisse suffit pour tout perdre ?', ['5 %', '20 %', '100 %'], 'Vingt fois 5 %, c’est toute la mise.', 0],
    ['Avec un levier, vous avez tout perdu, puis le prix remonte. Pour vous…', ['c’est déjà fini', 'tout revient', 'le gain est double'], 'La suite se passe sans vous.'],
    ['Lequel laisse le plus de place à l’erreur ?', ['Un levier de 2', 'Un levier de 10', 'Un levier de 20'], 'Plus le levier est petit, plus il faut une grande baisse pour tout perdre.', 0],
  ],
  37: [
    ['Que compte le volume ?', ['Les échanges', 'Les jours', 'Les gains'], 'Plus on achète et plus on vend, plus le volume est grand.'],
    ['Le prix monte, avec beaucoup de volume. Derrière ce mouvement, il y a…', ['du monde', 'personne', 'une seule personne'], 'Beaucoup d’échanges, c’est beaucoup de gens qui ont suivi.'],
    ['Le prix monte, avec très peu de volume. C’est plutôt…', ['fragile', 'solide', 'garanti'], 'Peu de monde a suivi, alors on attend de voir si ça tient.'],
  ],
};
/** Les trois questions d'une leçon courte. La bonne réponse change de place d'une question à l'autre, toujours de la même façon. */
export const troisQuestions = (n) => Q[n].map(([q, r, dit, rang], k) => {
  if (rang !== undefined) return { q, r, juste: rang, dit }; const place = (n + k * (1 + n % 2)) % 3; return { q, r: r.map((_, i) => r[(i - place + 3) % 3]), juste: place, dit };
});
