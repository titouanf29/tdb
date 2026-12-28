// Les dessins ajoutés aux leçons longues, là où le texte passait longtemps sans rien montrer. Les textes des leçons ne bougent pas : ils sont dans src/lib/cours.
// { numéro de la leçon : { titre de la partie : un dessin, ou plusieurs } }. `apres` compte les blocs de la partie qui passent devant (un, si rien n'est dit).
// Les nombres sont ceux de la leçon, ou des exemples qui les suivent. scripts/facade.mjs range ces données dans le paquet de chaque leçon, et s'arrête si un titre n'existe plus.
// Un dessin : une vue, des étapes (`vues`) ou des cas côte à côte (`cas`). Ce que sait dessiner espace/figures.js : bougies, courbes, colonnes, barres, journée (`lignes`), échelle, calcul, cases.
const tous = (n, f) => Array.from({ length: n }, (_, i) => f(i));

export default {
  1: {
    'L’unité de temps': {
      apres: 3, titre: 'Le même marché, au même instant', haut: 190, niveaux: [{ prix: 4000, c: 'g' }],
      cas: [
        { titre: 'En bougies d’un mois', chemin: [[0, 1700], [7, 1880], [12, 1800], [21, 2350], [27, 2280], [35, 3500], [40, 4350], [43, 4000]], graine: 11, bruit: 0.02, leg: 'Une grande hausse, d’environ 1 700 à 4 000 $.' },
        { titre: 'En bougies d’un jour', chemin: [[0, 4350], [7, 4250], [12, 4300], [22, 4090], [27, 4140], [37, 3930], [41, 4000]], graine: 12, bruit: 0.006, leg: 'Un recul, de 4 350 à 3 930 $, et un début de rebond.' },
        { titre: 'En bougies de 4 heures', chemin: [[0, 3930], [8, 3955], [13, 3943], [22, 3981], [28, 3966], [36, 4000]], graine: 13, bruit: 0.002, leg: 'Une petite hausse, de 3 930 à 4 000 $.' },
      ],
      leg: 'Trois dessins, et le même dernier prix : 4 000 $ (cours d’exemple). Chacun répond à une question différente.',
    },
  },
  2: {
    'Quand chaque marché est ouvert': {
      apres: 3, titre: 'Un jour de semaine, à l’heure de Paris', de: 0, a: 24, pas: 6, zone: [14, 18, 'Le plus actif'],
      lignes: [{ n: 'Devises', d: 'jour et nuit, en semaine', p: [[0, 24, 'u']] }, { n: 'Or', d: 'une pause vers 23 h', p: [[0, 23, 'u']] }, { n: 'Crypto', d: 'jour et nuit, week-end compris', p: [[0, 24, 'u']] }, { n: 'Paris, Francfort', d: 'de 9 h à 17 h 30', p: [[9, 17.5, 'u']] }, { n: 'New York', d: 'de 15 h 30 à 22 h', p: [[15.5, 22, 'u']] }],
    },
    'Comment il bouge : la volatilité': {
      apres: 3, titre: 'Trois marchés, sur la même échelle', y: { u: ' %', d: 1 }, lire: 'Heure', dit: 'Trois marchés pendant une semaine d’exemple, en pour cent de mouvement : l’euro-dollar reste entre −0,5 et +1 %, l’or entre −1 et +2,5 %, le Bitcoin entre −4 et +6 %.',
      courbes: [{ chemin: [[0, 100], [20, 96.5], [45, 102.5], [70, 98.5], [95, 105.5], [119, 103]], graine: 23, bruit: 0.0045, c: 'e', nom: 'Bitcoin' }, { chemin: [[0, 100], [25, 101.4], [50, 99.4], [80, 101.8], [100, 100.9], [119, 102.2]], graine: 22, bruit: 0.0016, c: 'r', nom: 'Or' }, { chemin: [[0, 100], [30, 100.4], [60, 99.8], [90, 100.5], [119, 100.3]], graine: 21, bruit: 0.0006, c: 'u', nom: 'Euro-dollar' }],
      leg: 'Une semaine d’exemple, heure par heure, en pour cent. Chacun sur son propre graphique remplirait toute la hauteur : ici, on voit lequel bouge vraiment.',
    },
    'L’effet de levier : il grossit tout': {
      apres: 2, titre: 'Ce que vous déposez, sur la position entière', max: 100, dit: 'La marge demandée, en part de la position',
      barres: [{ n: 'Devises, levier 30', v: [3.3, 96.7], c: ['r', 's'], d: '3,3 %' }, { n: 'Or et indices, levier 20', v: [5, 95], c: ['r', 's'], d: '5 %' }, { n: 'Actions, levier 5', v: [20, 80], c: ['r', 's'], d: '20 %' }, { n: 'Cryptos, levier 2', v: [50, 50], c: ['r', 's'], d: '50 %' }],
      leg: 'En foncé, la marge que vous déposez. Mais vous gagnez, ou vous perdez, sur la barre entière.',
    },
  },
  3: {
    'Le corps et les mèches': {
      apres: 3, titre: 'La bougie de l’exemple, en grand', bougies: [{ o: 4000, h: 4019, l: 3982, c: 4010 }], gros: 74, haut: 300, nu: true,
      cotes: [{ i: 0, p0: 4010, p1: 4019, dit: 'mèche haute : 9 $' }, { i: 0, p0: 4000, p1: 4010, dit: 'corps : 10 $', c: 'h' }, { i: 0, p0: 3982, p1: 4000, dit: 'mèche basse : 18 $' }],
      notes: [{ i: 0, prix: 4019, texte: 'plus haut 4 019 $', cote: 'g' }, { i: 0, prix: 4010, texte: 'clôture 4 010 $', cote: 'g', c: 'h' }, { i: 0, prix: 4000, texte: 'ouverture 4 000 $', cote: 'g', c: 'h' }, { i: 0, prix: 3982, texte: 'plus bas 3 982 $', cote: 'g' }],
      dit: 'Une bougie verte : ouverture 4 000 $, clôture 4 010 $, plus haut 4 019 $, plus bas 3 982 $. Le corps mesure 10 $, la mèche haute 9 $, la mèche basse 18 $.',
    },
    'Une bougie qui se forme, minute par minute': {
      apres: 3, titre: 'La même bougie, vue quatre fois pendant son heure', bougies: [{ o: 4000, h: 4019, l: 3999, c: 4019 }, { o: 4000, h: 4019, l: 3995, c: 3996 }, { o: 4000, h: 4019, l: 3982, c: 3993 }, { o: 4000, h: 4019, l: 3982, c: 4010 }], gros: 130, x: [[0, 'à 15 min'], [1, 'à 30 min'], [2, 'à 45 min'], [3, 'à la clôture']],
      leg: 'Verte, puis rouge, puis verte : sa couleur change jusqu’à la fin. Mais 4 019 $, le plus haut, est atteint au bout d’un quart d’heure, et la mèche le garde.',
    },
  },
  4: {
    'Ce qu’il mesure': {
      apres: 2, titre: 'Les 14 dernières bougies, une par une', y: { u: ' $' }, x: [[0, 'il y a 14 bougies'], [13, 'la dernière']],
      colonnes: [12, -6, 9, 14, -4, 8, -5, 11, 13, -3, -8, 7, 10, -2].map((v) => ({ v, c: v > 0 ? 'h' : 'b' })), dit: 'Quatorze variations : huit hausses, qui font 84 $, et six baisses, qui font 28 $.',
      leg: 'De combien chaque bougie a monté, en vert, ou baissé, en rouge (exemple). Les hausses font 84 $ : divisées par 14, 6 $. Les baisses font 28 $ : 2 $.',
    },
    'Une échelle de 0 à 100': { apres: 2, titre: 'L’exemple, posé sur l’échelle', echelle: 1, zones: [{ de: 0, a: 50, n: 'les baisses dominent', c: 'b' }, { de: 50, a: 100, n: 'les hausses dominent', c: 'h' }], reperes: [{ v: 75, n: '6 $ de hausse contre 2 $ de baisse', c: 'h' }, { v: 50, n: '4 $ contre 4 $ : l’équilibre' }], bornes: [0, 25, 50, 75, 100], curseur: { nom: 'RSI', avant: 'RSI ', pas: 1, depart: 30 } },
    'La divergence': {
      apres: 5, titre: 'La divergence de l’exercice, en trois temps', chemin: [[0, 3900], [8, 3895], [18, 4060], [21, 4085, 'haut'], [30, 4020], [38, 4060], [47, 4100], [51, 4112, 'haut'], [58, 4040], [69, 3950]], graine: 53, bruit: 0.005, unite: 'jour', panneaux: ['rsi'],
      vues: [
        { jusqua: 26, marques: [{ i: 21, prix: 4085, type: 'point', label: '4 085 $' }], rsiPoints: [21], leg: 'Un premier sommet, à <b>4 085 $</b>. Le RSI monte à <b>83,2</b>.' },
        { jusqua: 54, marques: [{ i: 21, prix: 4085, type: 'point', label: '4 085 $' }, { i: 51, prix: 4112, type: 'point', label: '4 112 $' }], traits: [{ de: [21, 4085], a: [51, 4112], c: 'h' }], rsiPoints: [21, 51], leg: 'Un second, plus haut : <b>4 112 $</b>. Mais le RSI ne monte qu’à <b>70,5</b>. Les deux lignes ne vont plus dans le même sens : c’est la divergence.' },
        { marques: [{ i: 21, prix: 4085, type: 'point', label: '4 085 $' }, { i: 51, prix: 4112, type: 'point', label: '4 112 $' }, { i: 61, type: 'vente', label: 'Clôture dessous' }], traits: [{ de: [21, 4085], a: [51, 4112], c: 'h' }], niveaux: [{ prix: 4006.5, label: 'Dernier creux', c: 'o' }], rsiPoints: [21, 51], leg: 'La confirmation vient du prix : au jour 62, l’or clôture à <b>4 004 $</b>, sous le dernier creux.' },
      ],
    },
    'Bien s’en servir': {
      titre: 'Dans une hausse, deux replis', chemin: [[0, 4010], [5, 4004], [18, 4078], [27, 4030, 'bas'], [44, 4122], [52, 4076, 'bas'], [68, 4170]], graine: 44, bruit: 0.0035, unite: '4 heures', panneaux: ['rsi'], rsiPoints: [27, 52], rsiSeuls: true,
      marques: [{ i: 27, type: 'point', label: 'Repli' }, { i: 52, type: 'point', label: 'Repli' }], leg: 'Un cours d’exemple. À chaque repli, le RSI redescend vers 45, loin de 30, puis la hausse reprend. Elle aurait pu s’arrêter là.',
    },
  },
  5: {
    'Un contrat sur son prix, pas un lingot': {
      apres: 2, titre: 'Le même mouvement, vu des deux côtés', y: { u: ' $', d: 0 }, lire: 'Fermeture à', depuis: 3960, saut: 10, lireU: ' $',
      courbes: [{ v: tous(9, (i) => i * 10 - 40), c: 'h', nom: 'Celui qui a acheté' }, { v: tous(9, (i) => 40 - i * 10), c: 'b', nom: 'Celui qui a vendu' }], x: [[0, '3 960 $'], [2, '3 980 $'], [4, '4 000 $'], [6, '4 020 $'], [8, '4 040 $']],
      leg: 'Les deux ont ouvert à 4 000 $, pour une once. En bas, le prix de fermeture ; à droite, ce que chacun gagne ou perd. Ce que l’un gagne, l’autre le perd.',
    },
    'Troisième moteur : la peur': {
      apres: 1, titre: 'Les trois moteurs, d’un coup d’œil', nu: true, haut: 130,
      cas: [
        { titre: 'Le dollar baisse', courbes: [{ chemin: [[0, 104], [9, 103], [18, 101], [29, 98]], graine: 5, bruit: 0.003, c: 'g', nom: 'Dollar' }, { chemin: [[0, 97], [10, 98], [19, 101], [29, 105]], graine: 6, bruit: 0.003, c: 'o', nom: 'Or' }] },
        { titre: 'Les taux baissent', courbes: [{ v: tous(30, (i) => 4 - 2 * Math.floor(i / 7.5)), c: 'g', nom: 'Taux' }, { chemin: [[0, 97], [8, 98], [16, 100.5], [29, 105]], graine: 8, bruit: 0.003, c: 'o', nom: 'Or' }] },
        { titre: 'La peur monte', courbes: [{ chemin: [[0, 98], [12, 98.3], [16, 104.5], [29, 103.5]], graine: 9, bruit: 0.002, c: 'g', nom: 'Peur' }, { chemin: [[0, 97], [12, 97.5], [18, 102], [29, 105]], graine: 10, bruit: 0.003, c: 'o', nom: 'Or' }] },
      ],
      leg: 'Un schéma d’école, sans échelle. Souvent, pas toujours : les trois moteurs tirent parfois dans des sens opposés.',
    },
    'Quand bouge-t-il le plus ? L’après-midi': { titre: 'Une journée d’or, à l’heure de Paris', de: 0, a: 24, pas: 6, zone: [14, 18, 'Le plus de monde'], lignes: [{ n: 'Asie', d: 'souvent plus calme', p: [[1, 10, 'g']] }, { n: 'Londres', d: 'l’or physique', p: [[9, 18, 'u']] }, { n: 'New York', d: 'les contrats à terme', p: [[14, 23, 'u']], m: [[14.5, 'r']] }], leg: 'Le trait rouille, dans la journée de New York : 14 h 30, l’heure des grands chiffres américains.' },
    'Deuxième risque : la taille du lot': { apres: 2, titre: 'L’once baisse de 40 $ : ce que vous perdez', barres: [{ n: 'Avec 0,01 lot', v: 40, c: 'b', d: '40 $' }, { n: 'Avec 0,10 lot', v: 400, c: 'b', d: '400 $' }, { n: 'Avec 1 lot', v: 4000, c: 'b', d: '4 000 $' }, { n: 'Tout le compte', v: 2000, c: 'e', d: '2 000 $' }] },
    'Troisième risque : l’effet de levier': { apres: 2, titre: '0,10 lot d’or, et un compte de 2 000 $', barres: [{ n: 'Ce que vaut la position', v: 40000, c: 'u', d: '40 000 $' }, { n: 'La marge déposée', v: 2000, c: 'r', d: '2 000 $' }, { n: 'Tout le compte', v: 2000, c: 'e', d: '2 000 $' }], leg: 'On dépose la petite barre ; on gagne ou l’on perd sur la grande.' },
    'La règle d’or : jamais de revanche': {
      apres: 2, titre: 'Quatre pertes de suite', commun: true, haut: 190, y: { u: ' $' },
      cas: [{ titre: 'En doublant à chaque fois', colonnes: [20, 40, 80, 160].map((v, i) => ({ v, d: `${v} $`, c: 'b', n: `${i + 1}${i ? 'e' : 're'}` })), leg: '<b>300 $</b> en tout : 15 % d’un compte de 2 000 $.' }, { titre: 'En gardant sa taille', colonnes: [20, 20, 20, 20].map((v, i) => ({ v, d: `${v} $`, c: 'b', n: `${i + 1}${i ? 'e' : 're'}` })), leg: '<b>80 $</b> en tout : 4 %.' }],
    },
  },
  6: {
    'Une moyenne, recalculée à chaque bougie': {
      apres: 3, titre: 'L’exemple, jour après jour', y: { u: ' $', d: 0 }, lire: 'Jour', depuis: 1, courbes: [{ v: [4002, 4010, 3998, 4015, 4021, 4012], c: 'e', points: 1, nom: 'Clôtures de l’or' }], x: tous(6, (i) => [i, `jour ${i + 1}`]),
      vues: [
        { jusqua: 4, zones: [{ i0: 0, i1: 4, p0: 3996, p1: 4023, c: 'u', label: 'Les 5 clôtures' }], niveaux: [{ prix: 4009.2, label: 'Moyenne', c: 'u' }], leg: 'Les cinq premières clôtures font 20 046 $. Divisées par 5 : la moyenne vaut <b>4 009,2 $</b>.' },
        { zones: [{ i0: 1, i1: 5, p0: 3996, p1: 4023, c: 'u', label: 'Les 5 clôtures' }], niveaux: [{ prix: 4011.2, label: 'Moyenne', c: 'u' }], leg: 'Le lendemain, la fenêtre avance : 4 002 sort, 4 012 entre. La moyenne monte à <b>4 011,2 $</b>.' },
      ],
    },
    'S’en servir, sans s’y fier': {
      titre: 'Un repère, pas un mur', chemin: [[0, 3960], [14, 3984], [30, 4052], [39, 4035, 'bas'], [54, 4108], [63, 4093, 'bas'], [76, 4158], [92, 4088]], graine: 66, bruit: 0.0025, unite: 'jour', moyennes: [{ n: 20 }],
      marques: [{ i: 39, type: 'point', label: 'Il y revient' }, { i: 63, type: 'point', label: 'Encore' }, { i: 84, type: 'point', label: 'Il la traverse' }], leg: 'Un cours d’exemple et sa moyenne 20. Deux fois, le prix y revient et repart. La troisième, il passe à travers.',
    },
  },
  7: {
    'Le stop, la sortie de secours': {
      apres: 2, titre: 'La même chute, avec et sans stop', chemin: [[0, 1.0984], [6, 1.0993], [11, 1.1002], [15, 1.0994], [20, 1.0978], [27, 1.0958], [32, 1.0966], [41, 1.092]], graine: 71, bruit: 0.0004, unite: 'heure',
      niveaux: [{ prix: 1.1, label: 'Achat', pointille: false }, { prix: 1.098, label: 'Stop', c: 'b' }], marques: [{ i: 11, type: 'achat' }, { i: 19, prix: 1.098, type: 'croix', label: 'sorti : −20 $' }], zones: [{ i0: 20, i1: 41, p0: 1.098, p1: 1.092, c: 'b' }], notes: [{ i: 41, prix: 1.092, texte: 'sans stop : −80 $', c: 'b', dessous: true }],
      leg: 'Un achat de 0,10 lot à 1,1000. Avec le stop, la perte s’arrête à 20 $. Sans lui, elle est déjà de 80 $ au bout du graphique, et rien ne dit qu’elle s’arrêtera là.',
    },
    'Le ratio risque / rendement': { apres: 5, titre: 'Sur 100 positions, combien de gagnantes pour ne pas perdre', max: 100, barres: [['1 pour 1', 50], ['1 pour 1,5', 40], ['1 pour 2', 34], ['1 pour 3', 25]].map(([n, v]) => ({ n, v: [v, 100 - v], c: ['h', 's'], d: `${v}` })), leg: 'En vert, les positions gagnantes ; en clair, toutes celles que vous pouvez perdre.' },
    'Une petite part du capital à chaque fois : souvent 1 %': [
      {
        apres: 3, titre: 'Dix pertes de suite, sur un compte de 2 000 $', y: { de: 0, a: 2000, u: ' $', d: 0 }, lire: 'Pertes :', x: [[0, 'au départ'], [5, '5 pertes'], [10, '10 pertes']],
        courbes: [[1, 'h'], [5, 'r'], [10, 'b']].map(([p, c]) => ({ v: tous(11, (i) => Math.round(2000 * (1 - p / 100) ** i)), c, bout: `${p} %` })), leg: 'Le même malheur, trois façons de le vivre : 1 809 $ restent en risquant 1 % à chaque fois, 1 197 $ à 5 %, 697 $ à 10 %.',
      },
      { apres: 5, titre: 'Ce qu’il faut gagner ensuite pour revenir', y: { u: ' %' }, haut: 230, colonnes: [[10, 11], [20, 25], [30, 43], [50, 100]].map(([p, g]) => ({ v: g, c: 'u', n: `après −${p} %`, d: `+${g} %` })) },
    ],
  },
  8: {
    'La ligne MACD : leur écart': {
      apres: 3, titre: 'Le jour 59 de l’exemple', chemin: [[0, 4000], [25, 4010], [35, 3975], [45, 3990], [75, 4180], [85, 4170], [100, 4060], [125, 3920], [139, 3950]], graine: 83, bruit: 0.005, unite: 'jour', n: 74, jusqua: 58, panneaux: ['macd'],
      moyennes: [{ n: 12, type: 'ema', c: 'u', label: 'Rapide (12)' }, { n: 26, type: 'ema', c: 'g', label: 'Lente (26)' }], cotes: [{ i: 58, p0: 4022.6, p1: 4040.1, dit: 'écart : 17,5 $' }],
      leg: 'En haut, 17,5 $ séparent les deux moyennes. En bas, la ligne MACD, en bleu, est au même moment à 17,5 : elle ne dessine rien d’autre que cet écart.',
    },
    'L’histogramme : la force du mouvement': {
      apres: 2, titre: 'L’histogramme de l’exemple, jour après jour', colonnes: [3.3, 3.2, 5.4, 5.8, 6, 6.1, 6.6, 6.5, 6.6, 6, 5.9, 6, 6, 5.8, 4.7, 5.9, 6.5, 5.9, 6, 5.5, 4.8, 5.1, 5, 4.8, 3.3, 3.9, 3.4, 3.3, 2.3, 1.7, 1.7, 0.9, -1, -2, -3.4, -4].map((v) => ({ v, c: v > 0 ? 'h' : 'b' })),
      x: [[8, 'jour 57 : le plus haut'], [30, 'jour 79 : l’or culmine']], dit: 'Les barres de l’histogramme : 6,6 au jour 57, 5,0 au jour 71, 1,7 au jour 79, puis sous zéro au jour 81.',
      leg: 'Du jour 49 au jour 84. L’or monte jusqu’au jour 79, à 4 193 $, mais les barres rapetissent depuis longtemps. Au jour 81, elles passent sous zéro.',
    },
  },
  9: {
    'L’écart-type, la mesure de l’agitation': {
      apres: 2, titre: 'Les cinq prix de l’exemple, puis deux fois plus écartés', commun: true, haut: 250, x: tous(5, (i) => [i, `${i + 1}`]),
      cas: [
        { titre: 'Écart-type : 14,1 $', courbes: [{ v: [4000, 4010, 3990, 4020, 3980], c: 'e', points: 1 }], niveaux: [{ prix: 4028.3, label: 'Bande du haut', c: 'u', pointille: false }, { prix: 4000, label: 'Moyenne', c: 'u' }, { prix: 3971.7, label: 'Bande du bas', c: 'u', pointille: false }], leg: 'Les bandes se tiennent à 28,3 $ de la moyenne.' },
        { titre: 'Écart-type : 28,3 $', courbes: [{ v: [4000, 4020, 3980, 4040, 3960], c: 'e', points: 1 }], niveaux: [{ prix: 4056.6, label: 'Bande du haut', c: 'u', pointille: false }, { prix: 4000, label: 'Moyenne', c: 'u' }, { prix: 3943.4, label: 'Bande du bas', c: 'u', pointille: false }], leg: 'Les prix s’agitent deux fois plus : les bandes s’écartent d’autant.' },
      ],
    },
  },
  10: {
    'Une figure chartiste, c’est quoi ?': {
      apres: 2, titre: 'Les quatre dessins de cette leçon', nu: true, haut: 130, type: 'ligne',
      cas: [
        { titre: 'Le double sommet', chemin: [[0, 90], [8, 110], [13, 101], [18, 110], [26, 88]], graine: 1, bruit: 0.002, traits: [{ de: [9, 101], a: [26, 101], c: 'o', pointille: true }] },
        { titre: 'Le double creux', chemin: [[0, 110], [8, 90], [13, 99], [18, 90], [26, 112]], graine: 2, bruit: 0.002, traits: [{ de: [9, 99], a: [26, 99], c: 'o', pointille: true }] },
        { titre: 'La tête et les épaules', chemin: [[0, 88], [5, 102], [9, 96], [14, 112], [19, 96], [23, 102], [30, 85]], graine: 3, bruit: 0.002, traits: [{ de: [6, 96], a: [30, 96], c: 'o', pointille: true }] },
        { titre: 'Le triangle', chemin: [[0, 96], [5, 110], [10, 90], [15, 107], [20, 94], [24, 104], [30, 116]], graine: 4, bruit: 0.002, traits: [{ de: [5, 110], a: [26, 103], c: 'b', pointille: true }, { de: [10, 90], a: [26, 97], c: 'h', pointille: true }] },
      ],
      leg: 'Schémas. En pointillé, la ligne qui décide : tant que le prix ne l’a pas franchie, il n’y a pas de figure.',
    },
    'À l’envers : le double creux': {
      titre: 'Un double creux confirmé', chemin: [[0, 4060], [6, 3985], [12, 3882, 'bas'], [18, 3948], [21, 3970, 'haut'], [25, 3930], [29, 3880, 'bas'], [34, 3935], [37, 3958], [38, 3966], [39, 3990], [45, 4030], [51, 4075]], graine: 121, bruit: 0.003, unite: 'jour',
      niveaux: [{ prix: 3970, label: 'Ligne de cou', c: 'o' }, { prix: 3880, label: 'Support', c: 'h' }], marques: [{ i: 12, prix: 3882, type: 'point', label: '1er creux' }, { i: 29, prix: 3880, type: 'point', label: '2e creux' }, { i: 39, type: 'achat', label: 'Clôture au-dessus' }], leg: 'Deux fois, les vendeurs butent sur 3 880 $. La figure n’est confirmée qu’à la clôture au-dessus de 3 970 $, le sommet entre les deux creux.',
    },
    'La tête et les épaules inversée': {
      titre: 'Trois creux, celui du milieu le plus bas', chemin: [[0, 4090], [6, 4010], [11, 3940, 'bas'], [16, 3998, 'haut'], [22, 3850, 'bas'], [27, 4002, 'haut'], [32, 3938, 'bas'], [36, 3985], [38, 3999], [39, 4025], [45, 4060], [50, 4105]], graine: 122, bruit: 0.003, unite: 'jour',
      traits: [{ de: [16, 3998], a: [27, 4002], label: 'Ligne de cou', c: 'o', pointille: true, prolonger: true }], marques: [{ i: 11, prix: 3940, type: 'point', label: 'Épaule' }, { i: 22, prix: 3850, type: 'point', label: 'Tête' }, { i: 32, prix: 3938, type: 'point', label: 'Épaule' }, { i: 39, type: 'achat', label: 'Cassure' }],
    },
    'Jamais une garantie, toujours un stop': {
      apres: 3, titre: 'L’exemple, sur le graphique', chemin: [[0, 3880], [6, 3950], [12, 4040], [16, 4120, 'haut'], [21, 4050], [24, 4030, 'bas'], [28, 4080], [32, 4118, 'haut'], [36, 4070], [39, 4045], [40, 4038], [41, 4020], [42, 4005], [45, 3985], [50, 3930], [56, 3880]], graine: 101, bruit: 0.004, meche: 0.6, unite: 'jour', n: 57, jusqua: 41,
      niveaux: [{ prix: 4125, label: 'Stop', c: 'b', pointille: false }, { prix: 4030, label: 'Ligne de cou', c: 'o' }], marques: [{ i: 41, type: 'vente', prix: 4020, label: 'Vente à 4 020 $' }], cotes: [{ i: 41, p0: 4020, p1: 4125, dit: '105 $', c: 'b', loin: 26 }],
      leg: 'Le stop se place au-dessus du deuxième sommet : si le prix y remonte, la figure est ratée. 105 $ de risque par once, c’est trop pour un compte de 2 000 $ à 1 %.',
    },
  },
  11: {
    'Le remède : laisser partir le train': {
      titre: 'Un train part, d’autres suivent', chemin: [[0, 1.1002], [8, 1.0996], [13, 1.1042], [20, 1.1012, 'bas'], [29, 1.1058], [37, 1.103, 'bas'], [46, 1.1072], [54, 1.1046, 'bas'], [62, 1.1084]], graine: 131, bruit: 0.0004, unite: 'heure',
      marques: [{ i: 13, type: 'point', prix: 1.1042, label: 'Raté' }, { i: 20, type: 'point', prix: 1.1012, label: 'Un recul' }, { i: 37, type: 'point', prix: 1.103, label: 'Un autre' }, { i: 54, type: 'point', prix: 1.1046, label: 'Encore un' }], leg: 'La première montée est partie sans vous. Le prix s’est ensuite arrêté trois fois pour souffler : autant d’occasions de regarder si le plan est rempli.',
    },
    'La revanche : vouloir se refaire': { apres: 3, titre: 'La spirale, perte après perte', max: 200, barres: [{ n: 'La première, prévue', v: 20, c: 'g', d: '20 $' }, { n: 'La revanche, 0,30 lot', de: 20, v: 60, c: 'b', d: '60 $' }, { n: 'La suivante, 0,60 lot', de: 80, v: 120, c: 'b', d: '120 $' }, { n: 'En tout', v: [20, 180], c: ['g', 'b'], d: '200 $' }], leg: 'Trois fois 20 pips contre vous. En gris, la seule perte que le plan avait prévue.' },
    'Trop de positions': {
      apres: 2, titre: 'Un mois de frais, sans gagner ni perdre', y: { de: 0, a: 2000, u: ' $', d: 0 }, lire: 'Jour', x: [[0, 'début du mois'], [10, 'jour 10'], [20, 'jour 20']],
      courbes: [{ v: tous(21, (i) => 2000 - i), c: 'h', nom: 'Une position par jour' }, { v: tous(21, (i) => 2000 - 20 * i), c: 'b', nom: 'Vingt positions par jour' }], leg: 'À 1 $ d’écart par position, un compte de 2 000 $ finit à 1 980 $ d’un côté, à 1 600 $ de l’autre. Le marché n’a rien fait : ce sont les frais.',
    },
    'Le journal, relu chaque semaine': {
      apres: 3, titre: 'La semaine du journal, additionnée', y: { u: ' $', d: 0 }, x: [[0, 'lundi'], [2, 'mercredi'], [4, 'jeudi']],
      courbes: [{ v: [40, 40, 40, 20, 20], c: 'h', nom: 'Seulement le plan', points: 1 }, { v: [40, -20, -20, -40, -65], c: 'b', nom: 'Tout ce qui a été fait', points: 1 }], dit: 'Le résultat de la semaine, position après position : plus 20 dollars en suivant seulement le plan, moins 65 avec les deux positions hors plan.', leg: 'Les deux positions hors plan font tout l’écart : +20 $ d’un côté, −65 $ de l’autre.',
    },
  },
  12: {
    'Un marché qui suit le soleil': { apres: 3, titre: 'Une journée d’hiver, à l’heure de Paris', de: 0, a: 24, pas: 6, zone: [14, 18, 'Les deux ensemble'], lignes: [{ n: 'Tokyo', d: 'de 1 h à 10 h', p: [[1, 10, 'g']] }, { n: 'Londres', d: 'de 9 h à 18 h', p: [[9, 18, 'u']] }, { n: 'New York', d: 'de 14 h à 23 h', p: [[14, 23, 'e']] }] },
    'Le soir et la nuit : moins de monde, des ordres plus chers': { apres: 3, titre: 'Ce que coûte la même entrée, selon l’heure', max: 20, barres: [{ n: 'En plein après-midi', v: 0.6, c: 'b', d: '0,60 $' }, { n: 'Vers 23 h', v: 2, c: 'b', d: '2 $' }, { n: 'Votre risque, au stop', v: 20, c: 'g', d: '20 $' }], leg: 'Les chiffres de l’exemple, pour 0,10 lot et un stop de 20 pips. Le soir, un dixième du risque part à l’entrée.' },
    'Au changement d’heure, tout peut bouger d’une heure': { apres: 2, titre: 'Ce qui change, vu de Paris', de: 0, a: 24, pas: 6, lignes: [{ n: 'Tokyo', d: 'en hiver', p: [[1, 10, 'g']] }, { n: 'Tokyo', d: 'en été, une heure plus tard', p: [[2, 11, 'g']] }, { n: 'New York', d: 'presque toute l’année', p: [[14, 23, 'e']], m: [[14.5]] }, { n: 'New York', d: 'pendant les semaines de décalage', p: [[13, 22, 'e']], m: [[13.5]] }], leg: 'Le trait rouille : l’heure des chiffres américains. D’ordinaire 14 h 30 ; 13 h 30 pendant ces semaines-là.' },
    'Ce que ça change pour vous': { apres: 2, titre: 'Vos heures, et ce qui vous attend', de: 0, a: 24, pas: 6, lignes: [{ n: 'La nuit', d: 'peu de mouvement, ordres plus chers', p: [[0, 9, 'g'], [23, 24, 'g']] }, { n: 'Le matin', d: 'Londres, des mouvements nets', p: [[9, 14, 'u']] }, { n: 'L’après-midi', d: 'Londres et New York, le plus agité', p: [[14, 18, 'r']], m: [[14.5, 'e']] }, { n: 'Le soir', d: 'New York seule, plus calme', p: [[18, 23, 'e']] }], leg: 'À l’heure de Paris. Le trait dans l’après-midi : 14 h 30, les chiffres américains. Ce sont des habitudes, pas des règles.' },
  },
  13: {
    'Trois chiffres pour chaque annonce': { apres: 3, titre: 'Les trois chiffres de l’exemple', barres: [{ n: 'Le précédent', v: 150, c: 'g', d: '150 000' }, { n: 'Le prévu', v: 170, c: 'g', d: '170 000' }, { n: 'Le publié', v: [170, 60], c: ['g', 'r'], d: '230 000' }], leg: 'En rouille, la surprise : 60 000 emplois de plus que prévu.' },
    'Les plus fortes : l’emploi, l’inflation, les taux': { titre: 'Les heures à connaître, à Paris', de: 8, a: 24, pas: 4, zone: [14, 18, 'Londres et New York'], lignes: [{ n: 'BCE', d: 'le taux à 14 h 15, la conférence à 14 h 45', m: [[14.25], [14.75]] }, { n: 'Emploi et inflation des États-Unis', d: '14 h 30', m: [[14.5]] }, { n: 'Fed', d: 'le taux à 20 h, la conférence à 20 h 30', m: [[20], [20.5]] }] },
    'C’est la surprise qui fait bouger': {
      apres: 2, titre: 'L’euro-dollar à 14 h 30, trois chiffres possibles', commun: true, haut: 190, surligne: [12],
      cas: [
        { titre: '172 000 : presque la prévision', chemin: [[0, 1.0999], [11, 1.1], [12, 1.0994], [14, 1.1003], [28, 1.0999]], graine: 141, bruit: 0.0002, leg: 'Un petit aller-retour.' },
        { titre: '230 000 : bien plus que prévu', chemin: [[0, 1.1], [11, 1.1], [12, 1.0968], [15, 1.0974], [28, 1.0962]], graine: 142, bruit: 0.0003, leg: 'Dollar plus fort : l’euro-dollar baisse.' },
        { titre: '90 000 : bien moins que prévu', chemin: [[0, 1.1], [11, 1.1], [12, 1.1031], [15, 1.1025], [28, 1.1038]], graine: 143, bruit: 0.0003, leg: 'Dollar plus faible : l’euro-dollar monte.' },
      ],
      leg: 'Des réactions d’école : les plus probables, jamais certaines. La prévision était de 170 000.',
    },
    'Le réflexe : le calendrier chaque matin': { titre: 'Un matin, la journée repérée', de: 8, a: 20, pas: 4, zone: [14.25, 14.9, 'La pause'], lignes: [{ n: 'Zone euro', d: 'une annonce faible, à 11 h', m: [[11, 'g']] }, { n: 'États-Unis', d: 'l’emploi, à 14 h 30 : une annonce forte', m: [[14.5]] }, { n: 'Beaucoup de traders', d: 'n’ouvrent rien autour de 14 h 30', p: [[8, 14.25, 'u'], [14.9, 20, 'u']] }], leg: 'Un jour d’exemple. La pause couvre quelques minutes avant, et quelques minutes après : chacun choisit la sienne.' },
  },
  14: {
    'L’ordre au marché : tout de suite': { apres: 3, titre: 'Ce que coûte le clic, à 0,10 lot', max: 4, barres: [{ n: 'Un jour calme', v: 1, c: 'g', d: '1 $, servi à 1,1001' }, { n: 'Un jour d’annonce', v: [1, 3], c: ['g', 'b'], d: '4 $, servi à 1,1004' }], leg: 'En gris, l’écart entre les deux prix. En rouge, le glissement : le prix a bougé entre le clic et l’exécution.' },
    'Les quatre ordres en attente, d’un coup d’œil': {
      titre: 'Où se place chaque ordre, le prix étant à 1,1000', chemin: [[0, 1.0988], [6, 1.1004], [12, 1.0993], [18, 1.1007], [24, 1.1]], graine: 151, bruit: 0.0003, n: 46, jusqua: 24, unite: 'heure',
      niveaux: [{ prix: 1.1035, label: 'Achat stop', c: 'h' }, { prix: 1.1022, label: 'Vente à cours limité', c: 'b' }, { prix: 1.1, label: 'Le prix', c: 'e', pointille: false }, { prix: 1.0978, label: 'Achat à cours limité', c: 'h' }, { prix: 1.0965, label: 'Vente stop', c: 'b' }],
      leg: 'Au-dessus et en dessous, un ordre de chaque famille. À cours limité, on attend un meilleur prix ; avec un stop, on attend que le prix confirme, ou l’on se protège.',
    },
  },
  15: {
    'Vendre : être « short »': {
      titre: 'Vendre d’abord, racheter ensuite', chemin: [[0, 3984], [8, 4000, 'haut'], [16, 3984], [23, 3991], [34, 3960, 'bas'], [41, 3967]], graine: 161, bruit: 0.0009, unite: 'heure',
      zones: [{ i0: 9, i1: 34, p0: 4000, p1: 3960, c: 'h', label: '40 $ de gain' }], marques: [{ i: 8, type: 'vente', label: 'Vente à 4 000 $' }, { i: 34, type: 'achat', label: 'Rachat à 3 960 $' }], leg: 'Une once vendue à 4 000 $, rachetée à 3 960 $. Si le prix était monté de 40 $, la même position aurait perdu 40 $.',
    },
    'Le risque n’est pas le même dans les deux sens': {
      apres: 2, titre: 'Ce que l’on peut perdre, sans stop, sur une once', y: { de: 0, a: 8000, u: ' $', d: 0 }, lire: 'Or à', saut: 500, lireU: ' $', x: [[0, '0 $'], [8, '4 000 $'], [16, '8 000 $'], [24, '12 000 $']],
      courbes: [{ v: tous(25, (i) => Math.max(0, 4000 - 500 * i)), c: 'u', nom: 'Perte de celui qui a acheté' }, { v: tous(25, (i) => Math.max(0, 500 * i - 4000)), c: 'b', nom: 'Perte de celui qui a vendu' }],
      leg: 'Les deux ont ouvert à 4 000 $. En bas, où va le prix. La perte de l’acheteur s’arrête à 4 000 $, quand le prix touche zéro ; celle du vendeur n’a pas de bout.',
    },
  },
  16: {
    'Un prix sur le graphique, deux sur la plateforme': {
      apres: 3, titre: 'Deux prix qui avancent ensemble', y: { d: 5 }, lire: 'Seconde', depuis: 1, entre: [0, 1], entreC: 'o', courbes: [0.0001, 0].map((e) => ({ v: tous(46, (i) => +(1.1 + 0.00032 * Math.sin(i / 7) + 0.00013 * Math.sin(i / 2.3) + e).toFixed(5)), c: e ? 'h' : 'b', nom: e ? 'Pour acheter' : 'Pour vendre' })),
      leg: 'Une minute d’euro-dollar, exemple. Entre les deux lignes, l’écart : ici 1 pip, 0,0001. Le graphique, lui, ne montre en général que la ligne du bas.',
    },
    'L’écart n’est pas fixe': { apres: 2, titre: 'L’écart, selon le moment', max: 9, barres: [{ n: 'Londres et New York', v: 1, c: 'b', d: 'autour de 1 pip' }, { n: 'La nuit', v: [2, 1], c: ['b', 's'], d: '2 à 3 pips' }, { n: 'L’ouverture du lundi', v: [5, 1.5], c: ['b', 's'], d: '5 pips et plus' }, { n: 'Une annonce forte', v: 9, c: 's', d: 'imprévisible' }], leg: 'Des ordres d’idée, pour l’euro-dollar. En clair, ce qui peut s’ajouter.' },
    'Le piège de la vente à découvert': {
      apres: 2, titre: 'Le stop touché, sans que le graphique y monte', y: { d: 4 }, lire: 'Seconde', depuis: 1, x: [[0, 'avant l’annonce'], [22, 'l’annonce'], [44, 'après']],
      courbes: [[1, 'h', 'Pour acheter'], [0, 'b', 'Pour vendre, sur le graphique']].map(([haut, c, nom]) => ({ v: tous(45, (i) => { const f = Math.exp(-((i - 23) ** 2) / 14); return +(1.1001 + 0.00015 * Math.sin(i / 2.7) + 0.0011 * f + haut * (0.0001 + 0.0011 * f)).toFixed(5); }), c, nom })),
      niveaux: [{ prix: 1.102, label: 'Votre stop', c: 'e' }], marques: [{ i: 22, prix: 1.102, type: 'croix', label: 'Position fermée' }], leg: 'Une vente à 1,1000, un stop à 1,1020 (exemple). Pendant l’annonce, l’écart passe de 1 à 12 pips : le prix pour acheter touche le stop, alors que le graphique culmine à 1,1013.',
    },
    'Plus de positions, plus de frais': { titre: 'La part du gain visé qui part en frais, avec 1 pip d’écart', max: 100, barres: [[5, 20], [20, 5], [40, 2.5]].map(([p, x]) => ({ n: `Viser ${p} pips`, v: [x, 100 - x], c: ['b', 's'], d: `${String(x).replace('.', ',')} %` })) },
  },
  17: {
    'Le lot, la taille de votre position': { apres: 3, titre: 'Un lot, c’est cent micro-lots', cases: [[1, 'e'], [9, 'r']], cles: [['e', 'un micro-lot : <b>0,10 $</b> par pip'], ['r', 'avec lui, un mini-lot : <b>1 $</b>'], ['s', 'le tout, un lot : <b>10 $</b>']], dit: 'Cent cases : une case pour un micro-lot, dix pour un mini-lot, les cent pour un lot.' },
    'Ce que vaut un pip': { titre: 'Pour un lot d’euro-dollar', calcul: [['100 000 €', 'la taille'], '×', ['0,0001', 'le pas du prix'], '=', ['10 $', 'par pip']] },
    'Un lot entier, c’est énorme pour débuter': { titre: '50 pips contre vous', barres: [{ n: 'Un micro-lot, 0,01', v: 5, c: 'b', d: '5 $' }, { n: 'Un mini-lot, 0,10', v: 50, c: 'b', d: '50 $' }, { n: 'Un lot', v: 500, c: 'b', d: '500 $' }, { n: 'Tout le compte', v: 2000, c: 'e', d: '2 000 $' }] },
  },
  18: {
    'Le levier : ouvrir plus gros que son argent': { apres: 2, titre: 'Avec un levier de 30', barres: [{ n: 'Votre argent', v: 1000, c: 'e', d: '1 000 €' }, { n: 'La position ouverte', v: 30000, c: 'u', d: '30 000 €' }], leg: 'Vos gains et vos pertes se comptent sur la seconde barre.' },
    'En Europe, il est plafonné': { apres: 2, titre: 'Ce qu’ouvre 1 €, au plus', barres: [['Grandes paires de devises', 30], ['Or, grands indices', 20], ['Matières premières', 10], ['Actions', 5], ['Cryptomonnaies', 2]].map(([n, v]) => ({ n, v, c: 'u', d: `${v} €` })) },
    'Ce que le levier ne change pas : la valeur du pip': { apres: 3, titre: '0,10 lot d’euro-dollar, avec trois leviers', cas: [{ titre: 'L’argent mis de côté', barres: [['Levier 1', 10000, '10 000 €'], ['Levier 10', 1000, '1 000 €'], ['Levier 30', 333, '333 €']].map(([n, v, d]) => ({ n, v, c: 'g', d })) }, { titre: 'La perte, stop à 20 pips', barres: ['Levier 1', 'Levier 10', 'Levier 30'].map((n) => ({ n, v: 20, c: 'b', d: '20 $' })) }] },
    'L’appel de marge, puis la clôture forcée': {
      apres: 2, titre: 'Un compte de 1 000 €, avec tout le levier', y: { de: 0, a: 1000, u: ' €', d: 0 }, lire: 'Recul de', saut: 1 / 6, lireD: 2, lireU: ' %', x: [[0, 'à l’achat'], [6, '−1 %'], [12, '−2 %']], courbes: [{ v: tous(13, (i) => Math.round(1000 - 50 * i)), c: 'u', nom: 'Ce qui reste du compte' }],
      niveaux: [{ prix: 500, label: 'La moitié de la marge', c: 'b' }], marques: [{ i: 10, prix: 500, type: 'croix', label: 'Clôture forcée à −1,67 %' }], leg: 'Une position de 30 000 € prend toute la marge. Chaque recul de 1 % coûte 300 € : à −1,67 %, il ne reste que 500 €, et le courtier ferme.',
    },
    'La bonne taille se choisit avec le stop, pas avec le levier': { apres: 2, titre: 'Le même stop de 20 pips, sur un compte de 2 000 $', barres: [{ n: 'La taille calculée, 0,10 lot', v: 20, c: 'b', d: '20 $, 1 % du compte' }, { n: 'Tout le levier, 0,54 lot', v: 108, c: 'b', d: '108 $, 5,4 %' }], leg: 'Ce que coûte le stop quand il est touché. Avec un levier de 30, 2 000 $ ouvrent au plus 60 000 $, environ 0,54 lot.' },
  },
  19: {
    'Étape 1 : votre risque en argent': { titre: 'Un centième du compte', cases: [[1, 'b']], dit: 'Cent cases pour le compte de 2 000 dollars, une seule en rouge : 20 dollars.', leg: 'Le compte de 2 000 $, en cent cases. En rouge, 1 % : 20 $, ce que coûte un stop touché.' },
    'Le calcul, puis la vérification': { apres: 2, titre: 'Le calcul, d’un coup d’œil', calcul: [['20 $', 'votre risque'], '÷', ['200 $', '20 pips × 10 $, pour un lot'], '=', ['0,10 lot', 'votre taille']] },
    'Entre deux tailles, toujours vers le bas': { apres: 2, titre: 'L’exemple : un risque de 20 $', echelle: 1, de: 0.11, a: 0.135, zones: [{ de: 0.11, a: 0.125, n: 'sous 20 $', c: 'h' }, { de: 0.125, a: 0.135, n: 'au-dessus', c: 'b' }], reperes: [{ v: 0.13, n: '20,80 $ : trop', c: 'b' }, { v: 0.125, n: 'le calcul : 20 $', t: '0,125' }, { v: 0.12, n: '19,20 $', c: 'h', d: false }], bornes: [0.11, 0.135], curseur: { nom: 'La taille, en lots', apres: ' lot', pas: 0.001, d: 3, fois: 160, u: '$', depart: 0.116 } },
  },
  20: {
    'Erreur 2 : une position trop grosse': { apres: 2, titre: 'Cinq pertes de suite, stop à 20 pips', y: { de: 0, a: 2000, u: ' $', d: 0 }, haut: 260, lire: 'Pertes :', x: tous(6, (i) => [i, `${i}`]), courbes: [{ v: tous(6, (i) => Math.round(2000 * 0.99 ** i)), c: 'h', points: 1, bout: '0,10 lot' }, { v: tous(6, (i) => Math.round(2000 * 0.9 ** i)), c: 'b', points: 1, bout: '1 lot' }], leg: 'Il reste environ 1 902 $ d’un côté, 1 181 $ de l’autre.' },
    'Erreur 3 : vouloir se refaire': { titre: 'Six pertes de suite : ce qui est perdu en tout', y: { de: 0, a: 1400, u: ' $', d: 0 }, haut: 280, lire: 'Perte n°', depuis: 1, x: tous(6, (i) => [i, `${i + 1}`]), courbes: [{ v: tous(6, (i) => 20 * (2 ** (i + 1) - 1)), c: 'b', points: 1, bout: 'en doublant' }, { v: tous(6, (i) => 20 * (i + 1)), c: 'h', points: 1, bout: 'même taille' }], leg: 'Première perte : 20 $. À la sixième, celui qui double a perdu 1 260 $, plus de la moitié d’un compte de 2 000 $. L’autre a perdu 120 $.' },
    'Erreur 5 : reculer son stop': {
      titre: 'Un stop reculé deux fois', chemin: [[0, 1.0998], [5, 1.1001], [12, 1.0983], [16, 1.0988], [22, 1.0963], [27, 1.0969], [34, 1.094], [40, 1.0934]], graine: 201, bruit: 0.0003, unite: 'heure', niveaux: [{ prix: 1.1, label: 'Achat', pointille: false }],
      traits: [{ de: [5, 1.098], a: [13, 1.098], label: '20 $', c: 'b' }, { de: [14, 1.096], a: [23, 1.096], label: '40 $', c: 'b' }, { de: [24, 1.094], a: [34, 1.094], label: '60 $', c: 'b' }], marques: [{ i: 34, prix: 1.094, type: 'croix' }], leg: 'En rouge, le stop et ce qu’il risque, sur 0,10 lot. Laissé à sa première place, il aurait coûté 20 $. Reculé deux fois, il en coûte 60.',
    },
  },
  21: {
    'Trois frais, pas un seul': { apres: 2, titre: 'Quand chaque frais tombe, du lundi au jeudi', de: 0, a: 96, heures: [[12, 'lundi'], [36, 'mardi'], [60, 'mercredi'], [84, 'jeudi']], lignes: [{ n: 'La position', p: [[10, 87, 'g']] }, { n: 'L’écart', d: 'une fois, à l’entrée', m: [[10]] }, { n: 'La commission', d: 'à l’entrée et à la sortie', m: [[10], [87]] }, { n: 'Les frais de nuit', d: 'chaque soir vers 23 h', m: [[23], [47], [71]] }] },
    'La commission': { apres: 3, titre: 'Deux comptes qui coûtent pareil', max: 1, barres: [{ n: 'Avec commission', v: [0.3, 0.7], c: ['g', 'r'], d: '1 pip' }, { n: 'Sans commission', v: 1, c: 'g', d: '1 pip' }], leg: 'En gris, l’écart. En rouille, la commission de 7 $ par lot, convertie en pips : 0,7.' },
    'Le mercredi, trois nuits d’un coup': { apres: 2, titre: 'Les nuits payées, soir après soir', nu: true, haut: 170, colonnes: [['lundi', 1], ['mardi', 1], ['mercredi', 3], ['jeudi', 1], ['vendredi', 1]].map(([n, v]) => ({ n, v, c: v > 1 ? 'r' : 'g', d: v > 1 ? `${v} nuits` : '1 nuit' })) },
    'Un exemple complet': { apres: 1, titre: 'L’addition, face au risque', max: 20, barres: [{ n: 'L’écart', v: 0.3, c: 'g', d: '0,30 $' }, { n: 'La commission', de: 0.3, v: 0.7, c: 'r', d: '0,70 $' }, { n: 'Cinq nuits', de: 1, v: 4, c: 'b', d: '4 $' }, { n: 'En tout', v: [0.3, 0.7, 4], c: ['g', 'r', 'b'], d: '5 $' }, { n: 'Votre risque', v: 20, c: 'e', d: '20 $' }] },
    'Le bon réflexe': { apres: 2, titre: 'Trois semaines de frais de nuit', y: { de: 0, a: 22, u: ' $', d: 2 }, haut: 240, lire: 'Nuit', x: [[0, 'l’entrée'], [7, '7 nuits'], [14, '14 nuits'], [21, '21 nuits']], courbes: [{ v: tous(22, (i) => +(0.8 * i).toFixed(2)), c: 'b', nom: 'Frais de nuit additionnés' }], niveaux: [{ prix: 20, label: 'Votre risque', c: 'e' }], leg: 'À 0,80 $ la nuit, 21 nuits coûtent 16,80 $. Le prix, lui, n’a peut-être pas bougé.' },
  },
  22: {
    'D’où il vient : la vitesse': {
      titre: 'Entre le clic et l’exécution', y: { d: 4 }, haut: 230, courbes: [{ v: [1.1, 1.1, 1.1, 1.1, 1.1, 1.10005, 1.1001, 1.1001, 1.10015, 1.1002, 1.1002, 1.10025, 1.1003, 1.1003, 1.1003, 1.10035, 1.10035, 1.1004], c: 'u', nom: 'Prix pour acheter' }], marques: [{ i: 4, prix: 1.1, type: 'point', label: 'Vous cliquez : 1,1000' }, { i: 13, prix: 1.1003, type: 'point', label: 'Exécuté : 1,1003' }],
      dit: 'Le prix pour acheter vaut 1,1000 au moment du clic, et 1,1003 une fraction de seconde plus tard, quand l’ordre est exécuté.', leg: 'Une fraction de seconde, un jour d’annonce (exemple). Pendant que l’ordre voyage, le prix prend 3 pips : 3 $ de plus sur 0,10 lot.',
    },
    'D’où il vient : les ordres en face': { titre: 'Un achat de 0,10 lot, quand les vendeurs manquent', barres: [{ n: 'À 1,1000', v: 0.04, c: 'r', d: '0,04 lot' }, { n: 'À 1,1001', v: 0.03, c: 'r', d: '0,03 lot' }, { n: 'À 1,1002', v: [0.03, 0.02], c: ['r', 's'], d: '0,05 lot' }, { n: 'À 1,1003', v: 0.02, c: 's', d: '0,02 lot' }, { n: 'À 1,1004', v: 0.06, c: 's', d: '0,06 lot' }], leg: 'Les vendeurs en face, prix par prix (exemple). En rouille, ce que votre ordre a pris : 0,04, puis 0,03, puis 0,03 lot, à trois prix différents.' },
  },
  23: {
    'Le premier réglage : la somme de départ': { apres: 3, titre: 'Le même ordre de 5 lots, le même stop à 20 pips', max: 100, barres: [{ n: 'Sur 100 000 $ fictifs', v: [1, 99], c: ['b', 's'], d: '1 %' }, { n: 'Sur vos 2 000 $', v: [50, 50], c: ['b', 's'], d: '50 %' }], leg: 'En rouge, la part du compte que coûte le stop : 1 000 $ dans les deux cas.' },
    'À quoi il sert': { apres: 2, titre: 'Une erreur de virgule, avec un stop à 20 pips', barres: [{ n: '0,10 lot', v: 20, c: 'b', d: '20 $' }, { n: '10 lots', v: 2000, c: 'b', d: '2 000 $' }], leg: 'Cent fois plus. En démo, cette erreur ne coûte rien.' },
    'Tenir un journal de trading': { titre: 'Une fiche, en exemple', calcul: [['Un support rejeté', 'pourquoi j’entre'], ['20 pips', 'mon stop'], ['0,10 lot', 'ma taille'], ['−20 $', 'le résultat']] },
    'Quand passer au réel': { apres: 3, titre: 'Monter par paliers, sur un compte de 2 000 $', nu: true, haut: 210, colonnes: [['0,01 lot', 2], ['0,02 lot', 4], ['0,05 lot', 10], ['0,10 lot', 20]].map(([n, v]) => ({ n, v, c: 'b', d: `${v} $` })), leg: 'Ce que coûte un stop à 20 pips. Les paliers du milieu sont un exemple ; le dernier, 20 $, est 1 % du compte.' },
  },
  24: {
    '1. Sur quoi, et quand ?': { titre: 'L’exemple, sur une journée à Paris', de: 0, a: 24, pas: 6, zone: [14, 17, 'Vos trois heures'], lignes: [{ n: 'Londres', d: 'de 9 h à 18 h', p: [[9, 18, 'u']] }, { n: 'New York', d: 'de 14 h à 23 h', p: [[14, 23, 'e']] }] },
    '2. Le signal : la situation qui vous fait entrer': { titre: 'Le signal de l’exemple, vu de près', comme: 0, fenetre: [14, 29], unite: 'quart d’heure', surligne: [15], niveaux: [{ prix: 1.095, zone: 0.0008, label: 'Support', c: 'h' }], notes: [{ i: 15, prix: 1.09395, texte: 'La mèche passe dessous, la clôture repasse au-dessus', cote: 'g', c: 'h' }] },
    'Le relire avant chaque position, comme une liste à cocher': { titre: 'Trois questions, dans l’ordre', tri: [['La bonne heure, le bon marché ?', 'Non', 'Pas d’entrée.'], ['Mon signal est là ?', 'Non', 'Pas d’entrée.'], ['Mon stop et ma taille sont prêts ?', 'Non', 'Pas d’entrée.']], passe: 'Trois oui : le plan permet d’entrer.' },
    'L’essayer, le noter, le corriger': { apres: 2, titre: 'Les pertes d’un mois, jour par jour (exemple)', nu: true, haut: 190, colonnes: [['lundi', 1], ['mardi', 2], ['mercredi', 1], ['jeudi', 2], ['vendredi soir', 6]].map(([n, v]) => ({ n, v, c: v > 5 ? 'b' : 'g', d: v > 1 ? `${v} pertes` : '1 perte' })) },
  },
  25: {
    'Une suite de nombres vieille de huit siècles': { titre: 'Chaque nombre, la somme des deux d’avant', nu: true, haut: 210, colonnes: [[1], [1], [2, '1 + 1'], [3, '1 + 2'], [5, '2 + 3'], [8, '3 + 5'], [13, '5 + 8']].map(([v, n]) => ({ v, n, c: 'u', d: `${v}` })) },
    'Le nombre d’or : 1,618': { titre: 'Un nombre de la suite, divisé par celui d’avant', y: { de: 0.95, a: 2.05, d: 3 }, haut: 250, x: ['1 ÷ 1', '2 ÷ 1', '3 ÷ 2', '5 ÷ 3', '8 ÷ 5', '13 ÷ 8', '21 ÷ 13', '34 ÷ 21', '55 ÷ 34', '89 ÷ 55'].map((t, i) => [i, t]), courbes: [{ v: [1, 2, 1.5, 1.667, 1.6, 1.625, 1.615, 1.619, 1.618, 1.618], c: 'u', points: 1, nom: 'Le résultat' }], niveaux: [{ prix: 1.618, label: 'Le nombre d’or', c: 'r' }] },
    'Deux objectifs, et le stop à l’entrée': {
      titre: 'Après le premier objectif, deux suites possibles', commun: true, haut: 270, unite: 'heure', niveaux: [{ prix: 1.108, label: 'Entrée, et nouveau stop', c: 'e' }],
      cas: [
        { titre: 'Le prix se retourne', chemin: [[0, 1.1079], [16, 1.1254, 'haut'], [30, 1.108], [35, 1.1066]], graine: 251, bruit: 0.0007, marques: [{ i: 16, type: 'vente', label: 'La moitié sort' }, { i: 30, prix: 1.108, type: 'croix', label: 'Le reste sort, à zéro' }] },
        { titre: 'Le prix continue', chemin: [[0, 1.1079], [16, 1.1254, 'haut'], [22, 1.1196, 'bas'], [35, 1.1324, 'haut']], graine: 252, bruit: 0.0007, marques: [{ i: 16, type: 'vente', label: 'La moitié sort' }, { i: 35, type: 'vente', label: 'Le reste sort, plus haut' }] },
      ],
    },
    'Avant d’entrer : comparer le risque à l’objectif': { titre: 'Ce que l’on risque, ce que l’on vise', max: 174, cas: [[174, 'Plus de quatre fois le risque'], [30, 'Moins que le risque']].map(([v, titre]) => ({ titre, barres: [{ n: 'Risque', v: 40, c: 'b', d: '40 pips' }, { n: 'Objectif', v, c: 'h', d: `${v} pips` }] })) },
  },
  26: {
    '3. Tout noter, frais compris': { apres: 2, titre: 'Les trois positions du tableau, additionnées', y: { de: -8, a: 44, u: ' $', d: 0 }, haut: 240, x: ['départ', 'n° 1', 'n° 2', 'n° 3'].map((t, i) => [i, t]), courbes: [{ v: [0, 40, 20, 0], c: 'g', points: 1, bout: 'sans les frais' }, { v: [0, 39, 18, -3], c: 'b', points: 1, bout: 'frais compris' }], leg: 'Sans les frais, ce test finit à zéro. Avec eux, il a perdu 3 $.' },
    'Même un bon test ne promet rien': { titre: 'Un bon test, puis une autre année (exemple inventé)', y: { u: ' $', d: 0 }, haut: 260, lire: 'Position', lireU: '', x: [[0, 'départ'], [50, '50 positions'], [100, '100 positions']], courbes: [{ chemin: [[0, 100], [14, 190], [22, 160], [38, 330], [50, 400], [60, 360], [74, 400], [88, 290], [100, 250]], graine: 263, bruit: 0.05, c: 'u', nom: 'Gains et pertes additionnés' }], zones: [{ i0: 0, i1: 50, p0: 0, p1: 330, c: 'h', label: 'Le test, sur le passé' }, { i0: 51, i1: 100, p0: 0, p1: 330, c: 'o', label: 'La suite, en direct' }] },
  },
  27: {
    'La pyramide de Ponzi': { apres: 2, titre: 'La caisse d’une pyramide, mois par mois (exemple)', y: { de: 0, a: 240000, u: ' €', d: 0 }, lire: 'Mois', depuis: 1, x: [[0, 'mois 1'], [5, 'mois 6'], [9, 'mois 10']], courbes: [{ v: [5, 14, 31, 64, 129, 218, 223, 176, 110, 38].map((x) => x * 1000), c: 'u', nom: 'Ce qu’il y a dans la caisse' }, { v: [1, 3, 7, 15, 31, 55, 67, 71, 72, 72].map((x) => x * 1000), c: 'b', nom: 'Ce qu’il faut payer ce mois-là' }], marques: [{ i: 9, prix: 38000, type: 'croix', label: 'Plus de quoi payer' }], leg: 'Chacun verse 1 000 €, dont la moitié pour l’organisateur. 10 personnes entrent le premier mois, 240 le sixième, plus aucune le dixième. Jusqu’au neuvième mois, tout le monde est payé : rien ne se voit.' },
    'Avant de confier un euro : vérifier': { apres: 3, titre: 'Trois vérifications, dans l’ordre', tri: [['Le nom est-il sur la liste noire de l’AMF ?', 'Oui', 'N’allez pas plus loin.'], ['Est-il dans le registre officiel de son métier ?', 'Non', 'Ne lui confiez rien. Un courtier ou une banque se cherche sur Regafi, une plateforme de cryptos sur la liste blanche de l’AMF.'], ['L’adresse du site est-elle exactement la bonne ?', 'Non', 'C’est peut-être une imitation.']], passe: 'Tout est en ordre : la société a le droit d’exercer. Elle ne peut toujours rien garantir.' },
  },
  28: {
    'En hausse : sommets et creux plus hauts': { titre: 'Les acheteurs reviennent de plus en plus tôt', comme: 0, marques: [[11, 101], [23, 103], [35, 105], [47, 107]].map(([i, p]) => ({ i, prix: p, type: 'point', label: `Creux à ${p}` })), traits: [{ de: [11, 101], a: [47, 107], c: 'h' }] },
  },
  29: {
    'Les mèches ou les corps : une seule façon': { titre: 'Deux façons de tracer la même hausse', chemin: [[0, 4022], [9, 4000], [18, 4034], [27, 4018], [36, 4052], [43, 4046]], graine: 291, bruit: 0.0011, unite: 'heure', meches: { 9: { l: 3976 }, 27: { l: 3996 } }, traits: [{ de: [9, 4000], a: [27, 4018], prolonger: true, c: 'u', label: 'Par les corps' }, { de: [9, 3976], a: [27, 3996], prolonger: true, c: 'r', label: 'Par les mèches' }] },
  },
  30: {
    'La vraie cassure se voit à la clôture': {
      titre: 'La même sortie, deux clôtures', commun: true, haut: 250, unite: 'heure', niveaux: [{ prix: 1.1, label: 'Plafond', c: 'b' }], surligne: [6],
      cas: [{ titre: 'Une vraie cassure', comme: 0, fenetre: [34, 40], leg: 'La bougie monte à 1,1033 et ferme à 1,1030 : un corps franc, dehors.' }, { titre: 'Une fausse cassure', comme: 1, fenetre: [34, 40], leg: 'Elle monte à 1,1018, puis ferme à 1,0992 : il ne reste qu’une mèche.' }],
    },
    'Qui se fait piéger, et comment': { apres: 2, titre: 'Le piège, dessiné', chemin: [[0, 1.0972], [7, 1.0999, 'haut'], [13, 1.0974], [18, 1.0991], [19, 1.0992], [20, 1.0978], [27, 1.0958]], graine: 301, bruit: 0.00025, meches: { 19: { h: 1.1018 } }, unite: 'heure', niveaux: [{ prix: 1.1, label: 'Plafond', c: 'e' }, { prix: 1.099, label: 'Votre stop', c: 'b', pointille: false }], marques: [{ i: 19, prix: 1.101, type: 'point', label: 'Achat à 1,1010' }, { i: 20, prix: 1.099, type: 'croix', label: 'Stop touché : −20 $' }] },
    'Et toujours, le stop de l’autre côté du niveau': { apres: 2, titre: 'Deux entrées, le même stop', comme: 0, fenetre: [33, 56], unite: 'heure', niveaux: [{ prix: 1.1, label: 'Ancien plafond', c: 'h' }, { prix: 1.099, label: 'Stop', c: 'b', pointille: false }], marques: [{ i: 7, prix: 1.103, type: 'point', label: 'À la clôture, 1,1030' }, { i: 18, prix: 1.101, type: 'point', label: 'Au retour, 1,1010' }], cotes: [{ i: 7, p0: 1.103, p1: 1.099, dit: '40 pips', c: 'b' }, { i: 18, p0: 1.101, p1: 1.099, dit: '20 pips', c: 'b' }], leg: '40 pips avec 0,05 lot, ou 20 pips avec 0,10 lot : 20 $ de risque dans les deux cas.' },
  },
  31: {
    'Entrer : le signal, le stop, l’objectif': { apres: 2, titre: 'L’exemple, dessiné', comme: 0, fenetre: [38, 62], unite: 'heure', surligne: [14], niveaux: [{ prix: 1.106, label: 'Objectif', c: 'h', pointille: false }, { prix: 1.1, label: 'Le niveau', c: 'e' }, { prix: 1.099, label: 'Stop', c: 'b', pointille: false }], marques: [{ i: 14, prix: 1.101, type: 'point', label: 'Achat à 1,1010' }], cotes: [{ i: 14, p0: 1.101, p1: 1.099, dit: '20 pips', c: 'b' }, { i: 14, p0: 1.101, p1: 1.106, dit: '50 pips', c: 'h' }], leg: 'Ici, l’objectif a été atteint. Une autre fois, ce sera le stop.' },
  },
  32: {
    'Une bougie avec une très longue mèche': { titre: 'La bougie, coupée en trois tiers', nu: true, haut: 290, niveaux: [{ prix: 10 }, { prix: 20 }], cas: [{ titre: 'Une pin bar', bougies: [{ o: 22, c: 26, h: 30, l: 0 }], gros: 96, cotes: [{ i: 0, p0: 0, p1: 22, dit: '73 %', c: 'h' }], leg: 'La mèche dépasse les deux tiers : le corps tient dans le dernier.' }, { titre: 'Une bougie ordinaire', bougies: [{ o: 15, c: 27, h: 30, l: 0 }], gros: 96, cotes: [{ i: 0, p0: 0, p1: 15, dit: '50 %', c: 'b' }], leg: 'La mèche s’arrête à la moitié : ce n’est pas une pin bar.' }] },
    'Attendre sa clôture': {
      titre: 'La même bougie, sur le support de 1,1000', commun: true, haut: 260, unite: 'heure', surligne: [5], niveaux: [{ prix: 1.1, label: 'Support', c: 'h' }],
      cas: [['Dix minutes avant la fin', 1.1005, 1.0986, 'On croit voir un marteau.'], ['À la clôture', 1.0984, 1.0982, 'Il reste une grande bougie rouge.']].map(([titre, c, l, leg]) => ({ titre, leg, bougies: [[1.1037, 1.1031, 1.1041, 1.1027], [1.1031, 1.1034, 1.1037, 1.1027], [1.1034, 1.1022, 1.1035, 1.1019], [1.1022, 1.1015, 1.1024, 1.1011], [1.1015, 1.1007, 1.1017, 1.1004], [1.1007, c, 1.1009, l]].map(([o, d, h, b]) => ({ o, c: d, h, l: b })) })),
    },
    'Les deux pièges': {
      titre: 'Sur une minute, de longues mèches partout', chemin: [[0, 1.1003], [12, 1.1006], [24, 1.1001], [37, 1.1005], [48, 1.0999], [59, 1.1002]], graine: 322, bruit: 0.00012, meches: { 4: { l: 1.10008 }, 9: { l: 1.10012 }, 27: { h: 1.1004 }, 38: { l: 1.10014 }, 50: { h: 1.10034 } }, unite: 'minute', surligne: [4, 9, 27, 38, 50],
      leg: 'Une heure d’exemple : cinq longues mèches encadrées. Le prix n’en suit qu’une, la première.',
    },
  },
  33: {
    'Pourquoi ça marche : le marché a de la mémoire': { titre: 'Le retour à 92, vu par ceux qui étaient là', chemin: [[0, 98], [9, 92, 'bas'], [23, 100, 'haut'], [35, 92, 'bas'], [44, 97]], graine: 331, bruit: 0.005, unite: 'jour', niveaux: [{ prix: 92, c: 'h' }], notes: [{ i: 9, prix: 92, texte: 'L’un achète', dessous: true }, { i: 23, prix: 100, texte: 'L’autre a raté le départ' }, { i: 35, prix: 92, texte: 'Les deux achètent', dessous: true }] },
    'Ce qui rend un niveau solide': {
      apres: 1, titre: 'Le même niveau, deux histoires', commun: true, haut: 230, unite: 'jour', niveaux: [{ prix: 100, zone: 0.8, c: 'h' }],
      cas: [{ titre: 'Solide', chemin: [[0, 106], [8, 100, 'bas'], [16, 107], [25, 100, 'bas'], [33, 106.4], [41, 100, 'bas'], [49, 107]], graine: 332, bruit: 0.004, leg: 'Trois demi-tours francs.' }, { titre: 'Fragile', chemin: [[0, 106], [10, 101], [15, 99.4], [20, 100.7], [26, 99.2], [32, 100.6], [38, 99.5], [43, 100.9], [49, 100.2]], graine: 333, bruit: 0.004, leg: 'Le prix traîne autour, et le traverse.' }],
    },
    'S’en servir pour une position': { apres: 1, titre: 'L’exemple, dessiné', chemin: [[0, 99.6], [16, 92, 'bas'], [27, 101, 'haut'], [37, 92.4], [38, 93], [51, 101, 'haut'], [55, 99.4]], graine: 334, bruit: 0.005, meches: { 38: { o: 92.4, l: 91.7 } }, unite: 'jour', surligne: [38], niveaux: [{ prix: 101, label: 'Résistance, l’objectif', c: 'u' }, { prix: 92.05, zone: 1.1, label: 'Support', c: 'h', doux: true }, { prix: 91, label: 'Stop', c: 'b', pointille: false }], marques: [{ i: 38, prix: 93, type: 'point', label: 'Achat à 93' }], cotes: [{ i: 38, p0: 93, p1: 91, dit: 'risque 2', c: 'b' }, { i: 38, p0: 93, p1: 101, dit: 'objectif 8', c: 'h' }] },
  },
  34: {
    'Le piège : entrer au milieu': {
      apres: 2, titre: 'Le même range, deux entrées', commun: true, haut: 270, unite: '4 heures', n: 31, niveaux: [{ prix: 1.105, label: 'Plafond', c: 'e' }, { prix: 1.095, label: 'Plancher', c: 'e' }, { prix: 1.094, label: 'Stop', c: 'b', pointille: false }],
      cas: [
        { titre: 'Au bord : 20 pips risqués, 80 visés', chemin: [[0, 1.1004], [5, 1.095, 'bas'], [12, 1.105, 'haut'], [19, 1.095, 'bas'], [20, 1.096]], graine: 341, bruit: 0.0005, jusqua: 20, cotes: [{ i: 20, p0: 1.096, p1: 1.094, dit: '20', c: 'b' }, { i: 20, p0: 1.096, p1: 1.104, dit: '80', c: 'h' }] },
        { titre: 'Au milieu : 60 pips risqués, 40 visés', chemin: [[0, 1.1004], [5, 1.095, 'bas'], [12, 1.105, 'haut'], [19, 1.095, 'bas'], [23, 1.1]], graine: 341, bruit: 0.0005, jusqua: 23, cotes: [{ i: 23, p0: 1.1, p1: 1.094, dit: '60', c: 'b' }, { i: 23, p0: 1.1, p1: 1.104, dit: '40', c: 'h' }] },
      ],
    },
  },
  35: {
    'Le triangle symétrique': { titre: 'Les deux camps cèdent du terrain', chemin: [[0, 1.0982], [5, 1.106, 'haut'], [11, 1.094, 'bas'], [18, 1.1044, 'haut'], [24, 1.09575, 'bas'], [31, 1.1028, 'haut'], [37, 1.0975, 'bas'], [40, 1.0997]], graine: 351, bruit: 0.0006, unite: '4 heures', n: 53, jusqua: 40, traits: [{ de: [5, 1.106], a: [31, 1.1028], prolonger: true, c: 'b', label: 'Des sommets plus bas' }, { de: [11, 1.094], a: [37, 1.0975], prolonger: true, c: 'h', label: 'Des creux plus hauts' }] },
    'Entrer : une clôture nette dehors': { apres: 3, titre: 'L’exemple, dessiné', chemin: [[0, 1.0958], [4, 1.092, 'bas'], [10, 1.1, 'haut'], [16, 1.0945, 'bas'], [22, 1.1, 'haut'], [28, 1.097, 'bas'], [32, 1.0994], [33, 1.1012], [38, 1.1034], [42, 1.1019], [54, 1.108, 'haut'], [57, 1.107]], graine: 352, bruit: 0.0005, unite: '4 heures', surligne: [33], niveaux: [{ prix: 1.108, label: 'Objectif', c: 'u' }, { prix: 1.1, label: 'Plafond', c: 'e' }, { prix: 1.0992, label: 'Stop', c: 'b', pointille: false }], traits: [{ de: [4, 1.092], a: [28, 1.097], c: 'h' }], marques: [{ i: 33, prix: 1.1012, type: 'point', label: 'Achat à 1,1012' }], cotes: [{ i: 4, p0: 1.092, p1: 1.1, dit: '80 pips', cote: 'g' }, { i: 57, p0: 1.1, p1: 1.108, dit: '80 pips', cote: 'g' }] },
  },
  36: {
    'La marge libre : celle qui fond': { titre: 'Vos 1 000 €, une fois la position ouverte', barres: [{ n: 'Marge bloquée', v: 333, c: 'g', d: '333 €' }, { n: 'Marge libre', de: 333, v: 667, c: 'h', d: '667 €' }] },
    'Le niveau de marge, le chiffre à surveiller': { apres: 2, titre: 'Le même compte, quand le prix recule', max: 1000, cles: [['g', 'marge bloquée'], ['h', 'marge libre']], barres: [['À l’ouverture', [333, 667], '300 %'], ['Recul de 1 %', [333, 567], '270 %'], ['Recul de 3 %', [333, 367], '210 %'], ['Recul de 6,67 %', 333, '100 % : appel de marge'], ['Recul de 8,33 %', 167, '50 % : clôture forcée']].map(([n, v, d]) => ({ n, v, c: ['g', 'h'], d })), leg: 'Au bout de chaque barre, le niveau de marge.' },
    'Avec tout le levier, aucune marge d’erreur': { apres: 2, titre: 'Le recul qui déclenche la clôture forcée', barres: [{ n: 'Avec 10 000 € ouverts', v: 8.33, c: 'b', d: '8,33 %' }, { n: 'Avec 30 000 € ouverts', v: 1.67, c: 'b', d: '1,67 %' }] },
  },
};
