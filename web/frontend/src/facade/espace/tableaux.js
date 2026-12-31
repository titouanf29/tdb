// Les graphiques des leçons, tous sur les prix d'exemple (« fige »), même chez une vraie personne : une leçon montre toujours le même dessin.
// Chaque marché a les siens : un passage choisi dans l'histoire d'un de ses actifs, et ce que la leçon y montre.
import { actif, fige } from '../mondes.js';
import { bougies, suite, ind, essai, rejouer } from './moteur.js';
import { depart, surLui } from './strategie.js';

const RANG = { crypto: 0, europe: 1, usa: 2, or: 3, devises: 4 };
// Dans l'ordre : crypto, Europe, États-Unis, or, devises. Pour chacun : l'actif, la première bougie, combien on en voit, combien restent cachées, et les bougies dont on parle.
const D = {
  bougies: [['eth',2789,11,0,[7]],['al',1327,11,0,[5]],['aapl',2479,11,0,[5]],['petrole',2145,11,0,[7]],['usdjpy',1897,11,0,[5]]],
  rsi: [['bnb',2027,50,0,[32,39,38]],['al',1628,50,0,[32,40,38]],['aapl',670,50,0,[32,42,41]],['argent',1445,50,0,[32,39,36]],['gbpusd',510,50,0,[32,41,36]]],
  macd: [['btc',2126,55,0,[16,40]],['cac',2176,55,0,[17,42]],['nvda',920,55,0,[16,45]],['argent',2110,55,0,[13,39]],['eurusd',1334,55,0,[20,39]]],
  bandes: [['eth',2382,52,0,[28,49]],['al',1622,52,0,[28,45]],['aapl',1322,52,0,[28,44]],['petrole',1179,52,0,[28,40]],['eurusd',935,52,0,[28,50]]],
  'creux/tient': [['btc',1701,56,0,[19,29,42,53]],['cac',2343,43,0,[10,16,27,30]],['aapl',1622,56,0,[16,27,32,40]],['petrole',1792,56,0,[18,27,33,39]],['gbpusd',663,56,0,[17,19,33,40]]],
  'creux/casse': [['xrp',1753,35,18,[12,16,22,34]],['cac',1945,34,17,[17,21,30,33]],['spx',1549,42,19,[18,25,34,41]],['ble',1555,39,19,[19,26,31,38]],['usdchf',1806,30,7,[11,18,23,29]]],
  fibo: [['sol',262,49,0,[6,26,33]],['al',1584,48,0,[6,23,33]],['msft',472,40,0,[6,26,31]],['argent',2077,54,0,[6,29,38]],['eurgbp',536,55,0,[6,27,39]]],
  structure: [['sol',909,59,0,[5,14,24,33,41,54]],['oreal',2275,52,0,[5,12,17,28,36,47]],['msft',473,41,0,[5,9,17,25,30,36]],['argent',961,38,0,[5,9,16,20,24,33]],['usdjpy',1886,40,0,[5,10,14,22,27,35]]],
  droite: [['bnb',1828,43,0,[6,22,33]],['lvmh',799,37,0,[6,15,27]],['nvda',1885,44,0,[6,22,34]],['or',227,38,0,[6,14,28]],['usdchf',459,38,0,[6,14,28]]],
  'cassure/vraie': [['btc',1724,31,13,[4,10,20,26,30]],['al',853,31,13,[4,13,30]],['msft',2149,31,13,[6,21,28,30]],['ble',529,31,13,[13,19,30]],['eurgbp',1393,31,13,[5,16,30]]],
  'cassure/fausse': [['xrp',359,31,13,[3,9,17,30]],['cac',2396,31,13,[5,12,23,30]],['spx',850,31,13,[6,18,26,30]],['gaz',2121,31,13,[11,22,28,30]],['usdjpy',592,31,13,[4,10,17,28,30]]],
  'cassure/retour': [['btc',278,49,0,[6,27,30,35]],['lvmh',1099,49,0,[15,26,30,33]],['aapl',1105,49,0,[4,28,30,34]],['or',1358,49,0,[16,25,30,35]],['usdjpy',1261,49,0,[3,14,30,36]]],
  pin: [['btc',1248,24,0,[13]],['al',622,24,0,[13]],['tsla',1409,24,0,[13]],['argent',2102,24,0,[13]],['usdjpy',668,24,0,[13]]],
  'pin-b': [['btc',1920,24,0,[13]],['oreal',2246,24,0,[13]],['msft',1888,24,0,[13]],['ble',2441,24,0,[13]],['eurusd',1423,24,0,[13]]],
  support: [['btc',1056,60,0,[9,41,52]],['al',2062,43,0,[9,18,35]],['nvda',2124,60,0,[9,25,52]],['argent',1568,60,0,[9,21,52]],['usdchf',2084,58,0,[9,25,50]]],
  'support-b': [['sol',2293,42,0,[9,23,34]],['lvmh',597,50,0,[9,21,42]],['tsla',787,56,0,[9,24,48]],['cafe',2036,41,0,[9,18,33]],['usdjpy',2127,57,0,[9,29,49]]],
  couloir: [['eth',1430,40,0,[[1,31,38],[5,14,29,36]]],['al',716,40,0,[[1,9,16,31,38],[22,36]]],['nvda',2107,52,0,[[1,16,35,46],[26,42]]],['gaz',1615,46,0,[[17,34,43],[2,15,23,30]]],['eurusd',1774,40,0,[[2,16,34],[8,15,26]]]],
  'couloir-b': [['btc',2254,52,0,[[13,21,45],[1,27,35,46]]],['airbus',2448,46,0,[[1,13,44],[4,26,35]]],['spx',1870,46,0,[[1,16,31],[5,29,40]]],['cafe',874,46,0,[[9,21,36],[1,30,41]]],['usdchf',2086,52,0,[[1,16,41],[7,23,48]]]],
  triangle: [['btc',3024,40,13,[6,28,15,32,40]],['airbus',1402,40,13,[14,35,23,36,40]],['aapl',546,25,13,[10,22,6,23,25]],['or',1155,33,13,[6,25,9,29,33]],['usdjpy',210,45,13,[19,38,6,42,45]]],
  'triangle-b': [['eth',2007,41,13,[6,36,14,36,41]],['lvmh',2074,37,13,[9,29,6,28,37]],['spx',368,44,13,[6,42,9,40,44]],['argent',2010,51,13,[6,40,8,41,51]],['usdjpy',2064,39,13,[6,36,14,35,39]]],
  annonce: [['sol',2643,38,0,[24]],['airbus',2165,38,0,[24]],['msft',1780,38,0,[24]],['or',1397,38,0,[24]],['eurusd',1719,38,0,[24]]],
  'annonce-b': [['xrp',1536,38,0,[24]],['al',2038,38,0,[24]],['aapl',617,38,0,[24]],['argent',2448,38,0,[24]],['usdjpy',1153,38,0,[24]]],
  limite: [['xrp',1966,30,16,[29,36]],['lvmh',503,30,16,[29,33]],['msft',2314,30,16,[29,33]],['argent',1093,30,16,[29,38]],['eurusd',350,30,16,[29,34]]],
  sens: [['btc',3318,28,14,[27]],['oreal',1198,28,14,[27]],['aapl',1925,28,14,[27]],['or',2005,28,14,[27]],['eurusd',1084,28,14,[27]]],
  recule: [['eth',1709,28,13,[20,27]],['al',1179,28,13,[21,27]],['aapl',395,28,13,[23,27]],['ble',1414,28,13,[16,27]],['eurusd',1673,28,13,[18,27]]],
  levier: [['btc',3419,53,0,[24]],['lvmh',1854,53,0,[24]],['aapl',2393,53,0,[20]],['or',2434,53,0,[24]],['eurusd',2431,53,0,[20]]],
  'levier-b': [['eth',3187,53,0,[25]],['al',1670,53,0,[27]],['msft',2291,53,0,[24]],['or',1874,53,0,[28]],['usdjpy',2368,53,0,[28]]],
  'plan/gagne': [['btc',2979,31,18,[30]],['al',2454,31,17,[30]],['aapl',2323,31,18,[30]],['or',1940,31,17,[30]],['eurusd',2376,31,17,[30]]],
  'plan/perd': [['btc',817,31,21,[30]],['airbus',2152,31,14,[30]],['aapl',2059,31,17,[30]],['or',1680,31,23,[30]],['usdjpy',1688,31,21,[30]]],
  volume: [['btc',1928,38,0,[26]],['lvmh',1765,38,0,[26]],['nvda',248,38,0,[26]],['gaz',1424,38,0,[26]],['or',2378,38,0,[26]]],
  trou: [['xrp',1536,24,9,[23,24]],['lvmh',2313,28,8,[27,28]],['tsla',2404,28,8,[27,28]],['argent',2448,24,9,[23,24]],['usdjpy',1153,24,9,[23,24]]],
  'rsi-b': [['xrp',1321,50,0,[32,42,42]],['cac',1764,50,0,[32,38,38]],['aapl',672,50,0,[32,40,37]],['petrole',2365,50,0,[32,36,34]],['usdjpy',1355,50,0,[32,42,41]]],
  'macd-b': [['sol',3090,55,0,[16,43]],['oreal',282,55,0,[11,39]],['msft',894,55,0,[21,42]],['or',1800,55,0,[11,45]],['eurgbp',2430,55,0,[16,33]]],
  'bandes-b': [['xrp',1652,52,0,[28,43]],['asml',706,52,0,[28,43]],['amzn',2134,52,0,[28,50]],['or',1494,52,0,[28,43]],['usdjpy',414,52,0,[28,48]]],
  'fibo-b': [['bnb',1117,47,0,[6,19,31]],['airbus',1658,58,0,[6,30,42]],['amzn',494,58,0,[6,30,43]],['gaz',1765,53,0,[6,29,40]],['spx',709,52,0,[6,30,37]]],
  'structure-b': [['btc',1349,45,0,[5,10,17,25,29,40]],['asml',1343,48,0,[5,17,23,29,38,43]],['spx',2439,49,0,[5,18,24,32,38,44]],['cafe',1408,47,0,[5,14,18,28,33,42]],['gbpusd',1725,45,0,[5,18,24,31,35,40]]],
  'droite-b': [['eth',3523,51,0,[6,19,41]],['airbus',1234,43,0,[6,19,33]],['aapl',813,42,0,[6,19,32]],['petrole',886,36,0,[6,15,26]],['eurgbp',1671,45,0,[6,26,35]]],
  'volume-b': [['eth',2188,38,0,[26]],['sap',2150,38,0,[26]],['msft',1506,38,0,[26]],['petrole',869,38,0,[26]],['ble',1339,38,0,[26]]],
  'trou-b': [['sol',2929,24,9,[23,24]],['oreal',1007,28,8,[27,28]],['msft',1595,28,8,[27,28]],['petrole',959,24,9,[23,24]],['gbpusd',870,24,9,[23,24]]],
  'sens-b': [['eth',2963,31,18,[30]],['lvmh',2370,31,17,[30]],['nvda',1598,31,18,[30]],['argent',1721,31,18,[30]],['eurusd',1161,31,18,[30]]],
  'retour-b': [['sol',2053,49,0,[22,27,30,34]],['cac',1697,49,0,[23,28,30,33]],['tsla',1304,49,0,[16,28,30,35]],['gaz',1420,49,0,[17,22,30,35]],['usdchf',930,49,0,[10,17,22,30,33]]],
};
// Les exercices où l'on recommence : plusieurs passages par marché, dans les deux sens.
const TOURS = {
  cassure: { crypto: [['xrp',756,31,13,[11,17,28,30]],['eth',2716,31,13,[6,12,25,30]],['btc',698,31,13,[9,16,30]],['btc',498,31,13,[15,28,30]]], europe: [['oreal',851,31,13,[18,28,30]],['al',1268,31,13,[9,15,30]],['lvmh',2235,31,13,[3,24,30]],['al',853,31,13,[4,13,30]]], usa: [['tsla',534,31,13,[10,16,22,30]],['msft',2149,31,13,[6,21,28,30]],['aapl',1440,31,13,[2,8,30]],['oreal',851,31,13,[18,28,30]]], or: [['cafe',1621,31,13,[2,26,30]],['petrole',538,31,13,[19,25,30]],['cafe',723,31,13,[22,28,30]],['argent',441,31,13,[13,20,30]]], devises: [['eurgbp',964,31,13,[15,27,30]],['gbpusd',1083,31,13,[16,28,30]],['cafe',1621,31,13,[2,26,30]],['usdchf',1691,31,13,[22,28,30]]] },
  triangle: { crypto: [['eth',2007,41,13,[6,36,14,36,41]],['btc',1461,26,13,[12,22,6,23,26]],['eth',3199,26,13,[7,24,13,22,26]]], europe: [['lvmh',2074,37,13,[9,29,6,28,37]],['airbus',541,37,13,[6,34,17,35,37]],['cac',1352,48,13,[21,42,6,43,48]]], usa: [['tsla',1625,45,13,[7,42,19,39,45]],['msft',2037,47,13,[14,42,6,31,47]],['tsla',273,48,13,[16,42,6,41,48]]], or: [['argent',2010,51,13,[6,40,8,41,51]],['petrole',1054,42,13,[19,35,6,33,42]],['argent',1658,40,13,[6,31,12,35,40]]], devises: [['usdjpy',2064,39,13,[6,36,14,35,39]],['usdjpy',2410,28,13,[11,26,7,24,28]],['gbpusd',398,37,13,[16,31,6,34,37]]] },
  plan: { crypto: [['sol',3226,31,24,[30]],['btc',2800,31,17,[30]],['eth',3124,31,23,[30]],['btc',3517,31,17,[30]]], europe: [['lvmh',863,31,18,[30]],['al',1908,31,18,[30]],['asml',2424,31,24,[30]],['airbus',2011,31,18,[30]]], usa: [['amzn',1367,31,24,[30]],['aapl',2003,31,18,[30]],['nvda',1988,31,21,[30]],['nvda',1118,31,18,[30]]], or: [['gaz',2332,31,21,[30]],['argent',1906,31,18,[30]],['petrole',2416,31,20,[30]],['or',1026,31,18,[30]]], devises: [['usdjpy',942,31,24,[30]],['eurusd',2270,31,19,[30]],['gbpusd',1079,31,19,[30]],['usdchf',2213,31,18,[30]]] },
};
const JOURS = [['btc',2724],['al',1622],['msft',1792],['gaz',1695],['usdjpy',1959]]; // une journée à refaire heure par heure
export const reglage = { crypto: ['bnb', 735], europe: ['airbus', 585], usa: ['spx', 710], or: ['argent', 935], devises: ['gbpusd', 1485] }; // deux années de suite : la règle réglée sur la première déçoit la seconde
const ouvrir = ([vrai, de, n, reste, p]) => { const id = fige(vrai), q = (i) => (Array.isArray(i) ? i.map(q) : de + i); return { id, A: actif(id), S: bougies(id), amp: ind.amplitude(id, 'j'), de, vu: de + n, a: de + n + reste, p: p.map(q) }; };
export const extrait = (cle, m) => ouvrir(D[cle][RANG[m.id]]), tours = (cle, m) => TOURS[cle][m.id].map(ouvrir), jourDe = (m) => { const [vrai, i] = JOURS[RANG[m.id]], id = fige(vrai); return { id, i, A: actif(id), S: bougies(id) }; };
export function recent(m, n = 62, vrai = m.actifs[0]) { const id = fige(vrai), S = bougies(id); return { id, A: actif(id), S, amp: ind.amplitude(id, 'j'), de: S.n - n, vu: S.n, a: S.n, p: [] }; }
export const COMMUN = { b: 'j', trait: false, axes: true, air: 1, muet: true, lignes: [], nomsLibres: true };
// ce que l'on pose sur le graphique
export const sousLui = (S, i, n) => ({ i, v: S.l[i], n, dy: 19 }), surLuiMeme = (S, i, n) => ({ i, v: S.h[i], n, dy: -19 });
export const plusHaut = (S, a, z) => { let k = a; for (let i = a; i <= z; i++) if (S.h[i] > S.h[k]) k = i; return k; }, plusBas = (S, a, z) => { let k = a; for (let i = a; i <= z; i++) if (S.l[i] < S.l[k]) k = i; return k; };
export const plafond = (x, s) => S1(x, x.de + 4, s - 1), S1 = (x, a, z) => x.S.h[plusHaut(x.S, a, z)];
export const surDroite = (i0, v0, i1, v1, i) => v0 + (v1 - v0) * (i - i0) / (i1 - i0);
export const zoneDe = (x, l) => { const v = l.map((i) => x.S.l[i]), a = x.amp[l[0]]; return { v0: Math.min(...v) - .1 * a, v1: Math.max(...v) + .1 * a }; };
export const deuxDroites = (x) => { const [h1, h2, b1, b2] = x.p, { h, l } = x.S; return { haute: (i) => surDroite(h1, h[h1], h2, h[h2], i), basse: (i) => surDroite(b1, l[b1], b2, l[b2], i) }; };
export const parRSI = (x) => ({ k: 'rsi', vals: ind.rsi(x.id, 'j'), seuils: [30, 70], nom: 'RSI' }), parMACD = (x) => ({ k: 'macd', ...ind.macd(x.id, 'j'), nom: 'MACD' });
export const levierDe = (x) => { const s = x.de, d = (1 - x.S.l[plusBas(x.S, s, x.a - 1)] / x.S.c[s]) * 100; return [2, 5, 10, 15, 20, 25, 30, 40, 50].find((l) => 100 / l < d * .82) || 50; };
export const jourFort = (x) => { let k = x.de; for (let i = x.de; i < x.a; i++) if (x.S.v[i] > x.S.v[k]) k = i; return k; };

const milieu = (l) => { let k = 0; for (let i = 1; i < l.length; i++) if (l[i] - l[i - 1] > l[k + 1] - l[k]) k = i - 1; return (l[k] + l[k + 1]) / 2; }; // là où un nom tient entre deux épingles
const tout = (x, o) => ({ ...COMMUN, S: x.S, de: x.de, a: x.a, vu: x.a, ...o });
// Par leçon : le graphique (o), les points où Nord s'arrête (pts), ou le chemin qu'il suit (marche).
const IMAGES = {
  1: (m) => { const x = recent(m); return { x, o: tout(x, { trait: true, franc: true, air: 2 }), marche: [x.de + 3, x.a - 1], reperes: true }; },
  3: (m) => { const x = extrait('bougies', m), i = x.p[0], { o, h, l, c } = x.S; return { x, o: tout(x, { de: i, a: i + 1, vu: i + 1, air: 0, gros: 58, sansPrix: true, sansDates: true, mots: [{ i, v: h[i], t: 'le plus haut', cote: 'g' }, { i, v: c[i], t: 'la fin', cote: 'd' }, { i, v: o[i], t: 'le départ', cote: 'd' }, { i, v: l[i], t: 'le plus bas', cote: 'g' }] }), marche: [i] }; }, // une seule bougie, en grand : ses quatre prix se lisent sans rien toucher
  4: (m) => { const x = extrait('rsi', m), [a, z] = x.p; return { x, o: tout(x, { sous: parRSI(x), zones: [{ i0: a, i1: z, nom: 'sous 30' }] }), marche: [a - 14, a] }; },
  5: (m) => { const x = recent(m, 76, 'or'); return { x, o: tout(x, { air: 2 }), marche: [x.a - 40, x.a - 1] }; },
  6: (m) => { const x = recent(m, 76); return { x, o: tout(x, { courbes: [{ vals: ind.moyenne(x.id, 20, 'j'), classe: 'un', nom: '20 jours' }, { vals: ind.moyenne(x.id, 50, 'j'), classe: 'deux', nom: '50 jours' }] }), marche: [x.de + 6, x.a - 2] }; },
  7: (m) => { const x = extrait('plan/perd', m), s = x.p[0], e = essai(x.S, x.amp, s, { stop: 2, but: 2, duree: 24 }), px = x.S.c[s]; return { x, o: tout(x, { position: { i0: s, i1: e.i1, px, stop: e.stop, but: e.but, sortie: e.sortie, r: -1 }, sol: 16, mots: [{ i: s, v: px, t: 'l’achat', cote: 'g' }, { i: e.i1, v: e.stop, t: 'le stop', cote: 'bg' }] }), marche: [s, e.i1] }; },
  8: (m) => { const x = extrait('macd', m); return { x, o: tout(x, { sol: 20, sous: parMACD(x) }), pts: x.p.map((i, k) => sousLui(x.S, i, k + 1)) }; },
  9: (m) => { const x = extrait('bandes', m), b = ind.bandes(x.id, 'j'), [a, z] = x.p; return { x, o: tout(x, { nappe: { h: b.h, b: b.b, classe: 'un' }, zones: [{ i0: a - 5, i1: a + 3, nom: 'calme' }, { i0: z - 5, i1: Math.min(x.a - 1, z + 3), nom: 'agité' }] }), marche: [a, z - 5], sens: 1 }; },
  10: (m) => { const x = extrait('creux/tient', m), [i, b, j, s] = x.p; return { x, o: tout(x, { sol: 20, traits: [{ i0: b - 3, v0: x.S.h[b], i1: s + 2, v1: x.S.h[b], classe: 'pointille' }] }), pts: [sousLui(x.S, i, 1), sousLui(x.S, j, 2)], apres: s }; },
  13: (m) => { const x = extrait('annonce', m), i = x.p[0]; return { x, o: tout(x, { zones: [{ i0: i, i1: i, nom: 'l’annonce' }] }), marche: [i - 15, i - 6], sens: 1 }; },
  14: (m) => { const x = extrait('limite', m), s = x.vu - 1, c = x.S.c[s], u = x.amp[s]; return { x, o: tout(x, { a: x.vu + 5, vu: x.vu, lignes: [{ v: c, nom: 'au marché' }, { v: c - 1.3 * u, nom: 'à cours limité' }, { v: c - 2.9 * u, nom: 'stop', classe: 'stop' }] }), marche: [s - 9, s] }; },
  15: (m) => { const x = extrait('sens', m), s = x.p[0], z = plusBas(x.S, s + 1, x.a - 1), px = x.S.c[s]; return { x, o: tout(x, { position: { i0: s, i1: z, px, stop: px + 1.6 * x.amp[s], but: x.S.l[z], sortie: x.S.l[z], r: 1 }, sol: 20, mots: [{ i: s, v: x.S.h[s], t: 'vendu ici', cote: 'g' }, { i: z, v: x.S.l[z], t: 'racheté là', cote: 'b' }] }), marche: [s, z] }; },
  18: (m) => levier(extrait('levier', m)), 36: (m) => levier(extrait('levier-b', m)),
  19: (m) => { const x = extrait('plan/gagne', m), s = x.p[0], px = x.S.c[s], u = x.amp[s]; return { x, o: tout(x, { vu: x.vu, position: { i0: s, i1: s + 9, px, stop: px - 2 * u, but: px, r: 1 }, sol: 14, mots: [{ i: s + 5, v: px, t: 'l’achat', cote: 'h' }, { i: s + 5, v: px - 2 * u, t: 'le stop', cote: 'b' }] }), marche: [s - 8, s] }; },
  20: (m) => { const x = extrait('recule', m), [e, s] = x.p, px = x.S.c[e], stop = x.S.c[s] - .4 * x.amp[s]; return { x, o: tout(x, { vu: x.vu, lignes: [{ v: px, nom: 'votre achat' }, { v: stop, nom: 'votre stop', classe: 'stop' }] }), marche: [e, s] }; },
  22: (m) => { const x = extrait('trou', m), [s, q] = x.p, v = stopTroue(x); return { x, o: tout(x, { lignes: [{ v, nom: 'votre stop', classe: 'stop' }], zones: [{ i0: q, i1: q, classe: 'baisse' }], sol: 8, mots: x.S.o[q] < v ? [{ i: q, v: x.S.o[q], t: 'vous sortez là', cote: 'g' }] : [] }), marche: [s - 9, s] }; },
  24: (m) => { const x = extrait('plan/gagne', m), s = x.p[0], px = x.S.c[s], u = x.amp[s]; return { x, o: tout(x, { vu: x.vu, position: { i0: s, i1: x.a - 1, px, stop: px - 2 * u, but: px + 4 * u, r: 1 }, mots: [{ i: (s + x.a - 1) / 2 + .3, v: px + 2 * u, t: 'si j’ai raison', cote: 'c' }, { i: s, v: px, t: 'j’entre', cote: 'g' }, { i: (s + x.a - 1) / 2 + .3, v: px - u, t: 'si j’ai tort', cote: 'c' }] }), marche: [s - 20, s] }; },
  25: (m) => { const x = extrait('fibo', m), [i, j, k] = x.p, b = x.S.l[i], h = x.S.h[j]; return { x, o: tout(x, { lignes: [38.2, 50, 61.8].map((p) => ({ v: h - (h - b) * p / 100, nom: `${Math.round(p)} %`, doux: true })), traits: [{ i0: i, v0: b, i1: j, v1: h }], mots: [{ i: k, v: x.S.l[k], t: 'le retour', cote: 'b' }] }), marche: [j, k] }; },
  26: (m) => { const s = depart(m.id), id = fige(m.actifs[0]), l = surLui(s, id), r = rejouer(l), S = suite(id, l.bougie), n = r.t.length; return { x: { id, A: actif(id), S }, dit: 'exemple dessiné, cinq ans de prix', o: { ...COMMUN, S, b: l.bougie, de: S.n - n, a: S.n, trait: true, nu: true, air: Math.round(n * .02), essais: r.essais.map((e) => ({ i0: e.i0, i1: e.i1, px: e.px, sortie: e.sortie, r: e.r })) }, marche: [S.n - n + 90, S.n - 60], trait: true }; },
  28: (m) => { const x = extrait('structure', m), p = x.p; return { x, o: tout(x, { sol: 20, traits: p.slice(1).map((i, k) => ({ i0: p[k], v0: k % 2 ? x.S.h[p[k]] : x.S.l[p[k]], i1: i, v1: k % 2 ? x.S.l[i] : x.S.h[i], classe: 'fin' })) }), pts: [p[0], p[2], p[4]].map((i, k) => sousLui(x.S, i, k + 1)) }; },
  29: (m) => { const x = extrait('droite', m), [i, j, k] = x.p, l = x.S.l; return { x, o: tout(x, { sol: 20, traits: [{ i0: i, v0: l[i], i1: x.a - 1, v1: surDroite(i, l[i], k, l[k], x.a - 1) }] }), pts: [i, j, k].map((q, r) => sousLui(x.S, q, r + 1)) }; },
  30: (m) => { const x = extrait('cassure/vraie', m), s = x.p[x.p.length - 1]; return { x, o: tout(x, { lignes: [{ v: plafond(x, s), nom: 'le plafond', cote: 'd' }], zones: [{ i0: s, i1: s, nom: 'il sort' }] }), marche: [x.p[0], s - 6, x.a - 2] }; },
  31: (m) => { const x = extrait('cassure/retour', m), [s, r] = x.p.slice(-2); return { x, o: tout(x, { lignes: [{ v: plafond(x, s), nom: 'l’ancien plafond' }] }), pts: [surLuiMeme(x.S, s, 1), sousLui(x.S, r, 2)] }; },
  32: (m) => { const x = extrait('pin-b', m), i = x.p[0], { o, c, l } = x.S, co = Math.max(o[i], c[i]); return { x, o: tout(x, { de: i - 2, a: i + 6, vu: i + 1, air: 0, gros: 28, sansPrix: true, seules: [i], mots: [{ i, v: l[i], t: 'il est allé là', cote: 'd' }, { i, v: co, t: 'renvoyé ici', cote: 'd' }] }), marche: [i - 2], sens: 1 }; },
  33: (m) => { const x = extrait('support', m); return { x, o: tout(x, { sol: 24, zones: [{ ...zoneDe(x, x.p), nom: 'le support', sous: true, ancre: milieu(x.p) }] }), pts: x.p.map((i, k) => ({ ...sousLui(x.S, i, k + 1), dy: 21 })) }; },
  34: (m) => { const x = extrait('couloir', m), h = Math.max(...x.p[0].map((i) => x.S.h[i])), b = Math.min(...x.p[1].map((i) => x.S.l[i])); return { x, o: tout(x, { lignes: [{ v: h, nom: 'plafond' }, { v: b, nom: 'plancher' }], zones: [{ v0: b, v1: h }] }), marche: [x.p[1].find((i) => i - x.de > 11) ?? x.p[1][0], x.p[0][x.p[0].length - 1]] }; },
  35: (m) => { const x = extrait('triangle', m), [h1, , b1, , s] = x.p, d = deuxDroites(x), z = s + 2; return { x, o: tout(x, { traits: [{ i0: h1, v0: d.haute(h1), i1: z, v1: d.haute(z) }, { i0: b1, v0: d.basse(b1), i1: z, v1: d.basse(z) }] }), marche: [Math.min(h1, b1), s, x.a - 2] }; },
  37: (m) => { const x = extrait('volume', m), j = jourFort(x); return { x, o: tout(x, { volume: true, moyenneVolume: ind.volume(x.id, 'j'), zones: [{ i0: j, i1: j, nom: 'du monde' }] }), marche: [j - 16, j - 6], sens: 1 }; },
};
function levier(x) { const s = x.de, px = x.S.c[s], l = levierDe(x), v = px * (1 - 1 / l), k = x.S.l.findIndex((b, i) => i > s && b <= v); return { x, o: tout(x, { lignes: [{ v: px, nom: 'votre achat', cote: 'd' }, { v, nom: `levier ${l} : fini`, classe: 'stop' }] }), marche: [s, k] }; }
// le stop posé avant un trou : entre la dernière clôture et ce qui vient
export function stopTroue(x) { const [s, q] = x.p, c = x.S.c[s], o = x.S.o[q]; return o < c * .9985 ? c - .3 * (c - o) : c - .22 * (c - x.S.c[q]); }
export const aGraphique = (n) => !!IMAGES[n];
export const tableau = (n, m) => (IMAGES[n] ? { pts: [], ...IMAGES[n](m) } : null);
