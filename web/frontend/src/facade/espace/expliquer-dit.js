// « Expliquer » : d'où vient chaque chiffre d'un actif, comment le lire, et ce qu'il vaut. Tout se calcule sur ses bougies d'un jour ; aucune phrase ne dit ce qui va suivre.
// Ce fichier ne touche pas à la page : essais/expliquer.mjs le relit dans Node, sur tous les actifs d'exemple. Le tiroir et ses dessins sont dans expliquer.js.
import { suite, semaines, ind, origine, pivots, expo, recue } from './moteur.js';
import { prixDe } from '../mondes.js';
import { nb, pct } from './nombres.js';
import { avecArticle } from './lecture.js';

const NOMS_MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const somme = (l) => l.reduce((s, v) => s + v, 0), milieu = (l) => l[l.length >> 1], part = (l, v) => { let g = 0, h = l.length; while (g < h) { const m = (g + h) >> 1; if (l[m] < v) g = m + 1; else h = m; } return Math.round(g / l.length * 100); }, trie = (l) => l.sort((u, v) => u - v), net = (v, d = 1) => `${nb(Math.abs(v), d)} %`;

/* ---------- ce que vaut chaque lecture ---------- */
// scripts/mesurer_indicateurs.py : 60 actifs, de septembre 2017 à décembre 2026, 138 585 jours. Un mois après cette lecture, combien de fois sur cent le prix était plus haut ; la même chose un jour quelconque, pour les mêmes actifs ; la marge.
// Les cinq dernières lignes viennent de scripts/mesurer_signes.py : mêmes actifs, depuis janvier 2020. À refaire quand un calcul change.
const MESURES = {
  rsiBas: [58.6, 53, 3.1], rsiMoins: [54.3, 53.5, 1.6], rsiMilieu: [53.3, 54.2, 1.4], rsiPlus: [55.1, 55.4, 1.5], rsiHaut: [55.1, 55.4, 2.5], macdHaut: [54.4, 54.5, 1.4], macdBas: [54.5, 54.4, 1.4],
  stoBas: [55.4, 53.6, 1.7], stoMilieu: [53.6, 54.1, 1.3], stoHaut: [55.9, 55.8, 1.5], adxBas: [54.5, 54.5, 1.6], adxMilieu: [54.7, 54.7, 1.6], adxHausse: [53.7, 54.7, 2], adxBaisse: [55.3, 53.8, 2.1],
  m20Haut: [54.6, 55.1, 1.3], m20Bas: [54.4, 53.8, 1.4], m50Haut: [54.5, 55.2, 1.4], m50Bas: [54.4, 53.5, 1.5], m200Haut: [55.1, 55.5, 1.4], m200Bas: [53.4, 52.9, 1.7], croiseHaut: [54.6, 55.5, 1.5], croiseBas: [54.3, 52.8, 1.9],
  bandeHaut: [55.3, 54.7, 1.9], bandeMilieu: [54.2, 54.5, 1.2], bandeBas: [57.9, 54.1, 2], volHausse: [53.7, 52.7, 2.7], volBaisse: [54.2, 53.8, 2.6], volPeu: [51.3, 52.6, 2.2], volMilieu: [54.9, 54.8, 1.3],
  moisHaut: [55.6, 55.5, 2.1], moisMilieu: [54.2, 54.3, 1.2], moisBas: [56.8, 54.1, 3.7], sommet: [55.4, 57.5, 2.3], plancher: [52.6, 50.8, 2.9], anneeHaut: [55.4, 56.3, 1.6], anneeMilieu: [53.6, 53.6, 1.8], anneeBas: [53.7, 52.1, 2.1], partHaut: [54.3, 54.9, 1.7], partMilieu: [53.9, 54.6, 1.6], partBas: [55.4, 54.1, 1.8],
  semHaut: [54.8, 54.1, 2.1], semMilieu: [54.9, 54.1, 2.3], semBas: [51.3, 54.1, 3], sommetsHaut: [52.9, 54.1, 2.3], sommetsMilieu: [54.2, 54.1, 2.3], sommetsBas: [55.6, 54.1, 2.6], forceHaut: [54, 54.1, 2.3], forceMilieu: [54.1, 54.1, 3.2], forceBas: [54.1, 54.1, 2.4],
};
/** Un stop à une, deux ou trois amplitudes sous le prix : combien de fois sur cent il est touché dans le mois (même script). */
export const STOPS = [71, 48, 31];
/** Ce qu'une lecture a donné : { p, o, dit }. Un écart ne compte que s'il dépasse sa marge, et trois points. */
export function mesure(cle) {
  const m = MESURES[cle]; if (!m) return null; const [p, o, marge] = m, e = p - o, vrai = Math.abs(e) >= 3 && Math.abs(e) > marge;
  return { p: Math.round(p), o: Math.round(o), vrai, dit: vrai ? `Un petit penchant, loin d’une certitude : ${100 - Math.round(p)} fois sur 100, le prix n’était pas plus haut.` : 'Autant dire pareil : ce chiffre décrit ce qui s’est passé, il n’annonce pas la suite.' };
}

/* ---------- l'actif que l'on lit ---------- */
/** Ses bougies d'un jour, son prix, son jour ordinaire. dossier : celui de l'analyse, quand il est là ; vrai : un vrai compte, donc de vrais volumes. */
export function lecteur(a, { dossier = null, vrai = false } = {}) {
  const id = a.id, S = suite(id, 'j'), n = S.n - 1, J = recue(id, 'j') || recue(id, 'a'), crypto = a.monde === 'crypto', p = a.prix ?? S.c[n], atr = ind.amplitude(id, 'j')[n];
  const le = (i, T = S) => { const d = new Date(T.t[i]), j = d.getUTCDate(); return `${j === 1 ? '1er' : j} ${NOMS_MOIS[d.getUTCMonth()]}${S.t[n] - T.t[i] > 300 * 864e5 ? ` ${d.getUTCFullYear()}` : ''}`; };
  // k : la dernière bougie finie. La prochaine clôture se compte depuis elle
  return { a, id, S, n, k: S.clos && !(J && J.n < S.n) ? n : n - 1, p, atr, crypto, dossier, vrai, le, an: origine(S, 'a') + 1, parAn: crypto ? 365 : 252, px: (v) => prixDe(a, v), jours: (q) => `${nb(q, 0)} ${crypto ? 'jour' : 'séance'}${q > 1 ? 's' : ''}`, volume: !!S.v && a.classe !== 'indice' && a.monde !== 'devises' };
}
// ce qui se lit sur dix ans ne change pas d'un prix à l'autre : on le garde
const memoire = new Map(), retenu = (x, cle, f) => { const k = `${x.id} ${cle}`, m = memoire.get(k); if (m && m.n === x.S.n && m.t === x.S.t[0]) return m.v; const v = f(); memoire.set(k, { n: x.S.n, t: x.S.t[0], v }); return v; };
/** Depuis combien de bougies f est vraie, la dernière comprise. */
export const depuis = (n, f) => { let q = 0; while (n - q >= 0 && f(n - q)) q++; return q; };
/** Combien de fois f change d'avis entre deux bougies. */
const allers = (de, a, f) => { let q = 0, d = f(de); for (let i = de + 1; i <= a; i++) { const v = f(i); if (v !== d) { q++; d = v; } } return q; };
// le plus long passage où f reste vraie
const passage = (n, f) => { let m = 0, q = 0; for (let i = 0; i <= n; i++) { q = f(i) ? q + 1 : 0; if (q > m) m = q; } return m; };
const fois = (q) => (q > 1 ? `${nb(q, 0)} fois` : q ? 'une fois' : 'jamais'), pres = (x, v) => v > 0 && x.atr > 0 && Math.abs(v - x.p) <= 9 * x.atr;
// un écart de prix sans unité : le MACD, son signal
export const fin = (x, v) => { const d = Math.min(6, Math.max(0, Math.ceil(2 - Math.log10(x.atr || 1)))), r = +v.toFixed(d); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${nb(Math.abs(r), d)}`; };
const alerte = (x, v, dit) => (pres(x, v) && Math.abs(v / x.p - 1) > .0005 ? [{ v, dit }] : []);

/* Chaque chiffre : cas(x), ce que montre sa case, vite ; dire(x, c), tout le reste, quand on l'ouvre.
   cas : { valeur, sous : la petite ligne, teinte : le nombre qui donne la couleur, mot : la valeur en deux mots }
   dire : { pourquoi : [phrases], lire, piege, mesure, cas : « Après… », dessin, alertes : [{ v, dit }], voir : [le groupe de boutons du graphique, le bouton], lecon } */

/* ---------- son chemin : de combien le prix a bougé ---------- */
const DUREES = { jour: ['1 jour', 'un jour'], s: ['1 semaine', 'une semaine', 's'], mois: ['1 mois', 'un mois', 'm'], t: ['3 mois', 'trois mois', 't'], e: ['6 mois', 'six mois', 'e'], an: ['1 an', 'un an', 'a'] };
const LIRE = { jour: 'Un jour ne dit presque rien à lui seul. Regardez s’il sort de l’ordinaire, puis ce qu’en dit la presse.', court: 'Comparez-le à son mouvement ordinaire, pas à celui d’un autre actif : 3 % en un mois, c’est beaucoup pour l’euro, presque rien pour une crypto.', long: 'Plus la durée est longue, plus elle montre le fond. Un an de hausse peut cacher trois mois de baisse : lisez les durées ensemble.' };
const dix = (S) => ((S.t[S.n - 1] - S.t[0]) / 31557e6 > 9.5 ? 'en dix ans' : `depuis ${new Date(S.t[0]).getUTCFullYear()}`);
const chemin = (cle) => {
  const [nom, dite, lettre] = DUREES[cle];
  return {
    nom,
    cas(x) {
      const { S, n, p } = x, de = lettre ? origine(S, lettre) : n - 1; if (de < 0) return null; const v = lettre || x.a.v === null || x.a.v === undefined ? (p / S.c[de] - 1) * 100 : x.a.v, L = n - de;
      const l = retenu(x, `chemin ${L}`, () => { const r = []; for (let i = L; i < n; i++) r.push(Math.abs(S.c[i] / S.c[i - L] - 1) * 100); return trie(r); }), ord = l.length >= 60 ? milieu(l) : null, rang = ord === null ? null : part(l, Math.abs(v));
      // une grande baisse se compare aux baisses : l'or bouge souvent de 15 % en un an, mais presque toujours vers le haut
      const T = retenu(x, `sens ${L}`, () => { const r = []; for (let i = L; i < n; i++) r.push((S.c[i] / S.c[i - L] - 1) * 100); return r; }), autant = T.length >= 250 && Math.abs(v) > (ord || 0) ? T.filter((y) => (v < 0 ? y <= v : y >= v)).length / T.length * 100 : null, rare = autant !== null && autant <= 5 ? Math.max(1, Math.round(autant)) : null;
      const encours = !lettre && x.k < n; // la journée court encore : elle peut déjà être grande, elle n'est pas encore petite
      return { v, de, ord, rang, rare, encours, valeur: pct(v, lettre ? 1 : 2), teinte: v, sous: ord === null ? '' : `± ${nb(ord, 1)} %`, mot: rang === null ? '' : rare ? 'rare, pour lui' : rang >= 80 ? 'beaucoup, pour lui' : encours ? 'journée en cours' : rang <= 30 ? 'peu, pour lui' : 'ordinaire, pour lui' };
    },
    dire(x, c) {
      const { S, n, p, px } = x, de = c.de, bas = Math.min(p, ...S.l.slice(de + 1)), haut = Math.max(p, ...S.h.slice(de + 1)), z = x.atr ? (p / S.c[de] - 1) / (x.atr / p * Math.sqrt(21)) : 0, tot = de - 5;
      return {
        pourquoi: [lettre ? `Le ${x.le(de)}, il finissait à ${px(S.c[de])}. Il est à ${px(p)}.` : `À la clôture d’avant, il valait ${px(S.c[de])}. Il vaut ${px(p)}.`, `Entre les deux, il est descendu jusqu’à ${px(bas)} et monté jusqu’à ${px(haut)}.`, ...(c.ord === null ? [] : [`D’ordinaire, en ${dite}, il bouge de ${net(c.ord)}, dans un sens ou dans l’autre. ${c.encours && !c.rare && c.rang < 80 ? 'La journée n’est pas finie : attendez la fin pour comparer.' : c.encours && !c.rare ? `La journée n’est pas finie, et c’est déjà beaucoup : ${c.rang} fois sur 100, il bouge moins en une journée entière.` : c.rare ? `${c.encours ? 'La journée n’est pas finie, et c’est déjà rare' : 'Cette fois, c’est rare'} : ${c.rare === 1 ? 'une fois' : `${c.rare} fois`} sur 100 seulement, ${dix(S)}, il a autant ${c.v < 0 ? 'baissé' : 'monté'}.` : c.rang >= 80 ? `Cette fois, c’est beaucoup : ${c.rang} fois sur 100, il a moins bougé.` : c.rang <= 30 ? `Cette fois, c’est peu : ${100 - c.rang} fois sur 100, il a bougé davantage.` : 'Cette fois, rien d’inhabituel.'}`])],
        lire: LIRE[cle === 'jour' ? 'jour' : cle === 's' || cle === 'mois' ? 'court' : 'long'], piege: lettre && tot >= 0 && cle !== 's' ? `Le jour de départ compte autant que l’arrivée. Parti une semaine plus tôt, le même calcul donnerait ${pct((p / S.c[tot] - 1) * 100, 1)}.` : 'Le jour de départ compte autant que l’arrivée : après un creux, la hausse paraît toujours plus belle.',
        ...(cle === 'mois' ? { mesure: z > 1 ? 'moisHaut' : z < -1 ? 'moisBas' : 'moisMilieu', cas: z > 1 ? 'Après un mois de forte hausse' : z < -1 ? 'Après un mois de forte baisse' : 'Après un mois sans éclat' } : {}),
        dessin: { de: lettre ? de : Math.max(0, n - 21), courbes: [{ v: S.c, cl: 'prix' }], niveaux: [{ v: S.c[de], nom: 'départ' }], points: [{ i: de, v: S.c[de] }, { i: n, v: p, vif: true }] }, alertes: alerte(x, S.c[de], lettre ? `son prix d’il y a ${dite}` : 'sa clôture d’avant'), lecon: 3,
      };
    },
  };
};

/* ---------- son élan ---------- */
// les hausses et les baisses moyennes d'un RSI 14, à la bougie k
function poids(S, k) { let h = 0, b = 0; for (let i = 1; i <= k; i++) { const d = S.c[i] - S.c[i - 1], u = Math.max(0, d), v = Math.max(0, -d); if (i <= 14) { h += u / 14; b += v / 14; } else { h = (h * 13 + u) / 14; b = (b * 13 + v) / 14; } } return [h, b]; }
// la prochaine clôture qui mettrait le RSI à T
function cibleRsi(x, T) { const [h, b] = poids(x.S, x.k), monte = T / (100 - T) * b * 13 - h * 13; return x.S.c[x.k] + (monte >= 0 ? monte : -(h * 13 * (100 - T) / T - b * 13)); }
/** Le prix où le RSI passerait ce seuil à la prochaine clôture, ou null s'il en est trop loin. */
export function prixDuRsi(x, seuil) { const v = cibleRsi(x, seuil); return pres(x, v) ? v : null; }
const rsi = {
  nom: 'RSI 14',
  cas(x) { const v = ind.rsi(x.id, 'j')[x.n]; if (v === null || v === undefined) return null; const r = Math.round(v); return { v, valeur: nb(v, 0), sous: r >= 70 ? 'suracheté' : r > 55 ? 'en hausse' : r >= 45 ? 'équilibré' : r > 30 ? 'en baisse' : 'survendu', mot: r >= 70 ? 'suracheté' : r > 55 ? 'les hausses dominent' : r >= 45 ? 'équilibré' : r > 30 ? 'les baisses dominent' : 'survendu' }; },
  dire(x, c) {
    const { n, px } = x, r = ind.rsi(x.id, 'j'), v = c.v, V = Math.round(v), w = r[n - 5], sous = cibleRsi(x, 30), sur = cibleRsi(x, 70), long = passage(n, (i) => r[i] !== null && r[i] >= 70), bas = passage(n, (i) => r[i] !== null && r[i] <= 30);
    const seuil = [...(v > 30 && pres(x, sous) ? [`sous 30 vers ${px(sous)}`] : []), ...(v < 70 && pres(x, sur) ? [`au-dessus de 70 vers ${px(sur)}`] : [])], retour = v >= 70 && pres(x, sur) ? `Il repasserait sous 70 avec une clôture vers ${px(sur)}.` : v <= 30 && pres(x, sous) ? `Il repasserait au-dessus de 30 avec une clôture vers ${px(sous)}.` : seuil.length ? `À la prochaine clôture, il passerait ${seuil.join(', et ')}.` : '';
    return {
      pourquoi: [`Le RSI pèse les hausses et les baisses des 14 derniers jours, les plus récents un peu plus. Sur 100 de chemin parcouru, ${V} l’ont été en montant et ${100 - V} en descendant. Voilà ses ${V}.`, ...(w === null || w === undefined ? [] : [`Il y a une semaine, il était à ${nb(w, 0)} : ${v - w > 3 ? 'les hausses reprennent du poids' : v - w < -3 ? 'les baisses reprennent du poids' : 'presque rien n’a changé'}.`]), ...(retour ? [retour] : [])],
      lire: V >= 70 ? 'Au-dessus de 70, on le dit « suracheté » : le prix a monté vite. Cela ne veut pas dire qu’il va baisser.' : V <= 30 ? 'Sous 30, on le dit « survendu » : le prix a baissé vite. Cela ne veut pas dire qu’il va remonter.' : 'Au-dessus de 50, les hausses pèsent plus ; en dessous, les baisses. On ne parle d’extrême qu’au-delà de 70 ou sous 30.',
      piege: long > 2 || bas > 2 ? `Dans une forte tendance, il reste collé en haut ou en bas. Pour cet actif, jusqu’à ${x.jours(Math.max(long, bas))} de suite ${long >= bas ? 'au-dessus de 70' : 'sous 30'}.` : 'Dans une forte tendance, il peut rester collé en haut ou en bas pendant des semaines.',
      mesure: v < 30 ? 'rsiBas' : v < 45 ? 'rsiMoins' : v <= 55 ? 'rsiMilieu' : v <= 70 ? 'rsiPlus' : 'rsiHaut', cas: v < 30 ? 'Après un RSI sous 30' : v < 45 ? 'Après un RSI de 30 à 45' : v <= 55 ? 'Après un RSI de 45 à 55' : v <= 70 ? 'Après un RSI de 55 à 70' : 'Après un RSI au-dessus de 70',
      dessin: { de: n - 89, courbes: [{ v: r, cl: 'un' }], bornes: [0, 100], seuils: [30, 70], points: [{ i: n, v, vif: true }], part: [V, 'en montant', 'en descendant'] }, alertes: [...alerte(x, sous, 'RSI à 30'), ...alerte(x, sur, 'RSI à 70')], voir: ['sous', 'rsi'], lecon: 4,
    };
  },
};
const macd = {
  nom: 'MACD',
  cas(x) { const M = ind.macd(x.id, 'j'), h = M.h[x.n]; if (h === null || h === undefined || !x.atr) return null; const v = h / x.atr, plat = Math.abs(v) < .05; return { v, h, valeur: `${+v.toFixed(2) > 0 ? '+' : +v.toFixed(2) < 0 ? '−' : ''}${nb(Math.abs(v), 2)}`, sous: plat ? 'hésite' : v > 0 ? 'en hausse' : 'en baisse', mot: plat ? 'collé à son signal' : v > 0 ? 'au-dessus de son signal' : 'sous son signal' }; },
  dire(x, c) {
    const { S, n, k, px } = x, M = ind.macd(x.id, 'j'), a = expo(S.c, 12), b = expo(S.c, 26), q = depuis(n, (i) => M.h[i] !== null && M.h[i] > 0 === c.h > 0), de = Math.max(34, x.an), croise = allers(de, n, (i) => M.h[i] > 0), but = (M.s[k] - a[k] * 11 / 13 + b[k] * 25 / 27) / (2 / 13 - 2 / 27), g = M.h[n - 5];
    return {
      pourquoi: [`Sa moyenne rapide, sur 12 jours, est à ${px(a[n])}. Sa moyenne lente, sur 26 jours, à ${px(b[n])}. L’écart entre les deux, c’est le MACD : ${fin(x, M.m[n])}.`, `Son signal est la moyenne de cet écart sur 9 jours : ${fin(x, M.s[n])}. Le MACD est ${c.h > 0 ? 'au-dessus' : 'en dessous'} depuis ${x.jours(q)}. La différence vaut ${nb(Math.abs(c.v), 2)} jour ordinaire.`, ...(g === null || g === undefined ? [] : [Math.abs(c.h) > Math.abs(g) && c.h > 0 === g > 0 ? `Depuis une semaine, les barres grandissent : l’élan vers le ${c.h > 0 ? 'haut' : 'bas'} se renforce.` : c.h > 0 === g > 0 ? `Depuis une semaine, les barres raccourcissent : l’élan vers le ${c.h > 0 ? 'haut' : 'bas'} faiblit.` : 'Les barres ont changé de côté cette semaine.'])],
      lire: 'Au-dessus de son signal, le mouvement accélère vers le haut ; en dessous, vers le bas. La taille des barres dit la force de l’élan.', piege: `Fait de moyennes, il arrive après le mouvement. Et quand le prix tourne en rond, il croise sans arrêt : ${fois(croise)} en un an, ici.`,
      mesure: c.h > 0 ? 'macdHaut' : 'macdBas', cas: c.h > 0 ? 'Avec un MACD au-dessus de son signal' : 'Avec un MACD sous son signal', dessin: { de: n - 74, barres: M.h, courbes: [{ v: M.m, cl: 'un' }, { v: M.s, cl: 'deux' }], zero: true, cles: [['un', 'MACD'], ['deux', 'signal']] }, alertes: alerte(x, but, 'le MACD recroise'), voir: ['sous', 'macd'], lecon: 8,
    };
  },
};
const sto = {
  nom: 'Stochastique',
  cas(x) { const v = ind.sto(x.id, 'j').k[x.n]; if (v === null || v === undefined) return null; const r = Math.round(v); return { v, valeur: nb(v, 0), sous: r >= 80 ? 'tout en haut' : r <= 20 ? 'tout en bas' : r >= 65 ? 'dans le haut' : r <= 35 ? 'dans le bas' : 'au milieu', mot: r >= 80 ? 'tout en haut de ses 14 jours' : r <= 20 ? 'tout en bas de ses 14 jours' : r >= 65 ? 'dans le haut de ses 14 jours' : r <= 35 ? 'dans le bas de ses 14 jours' : 'entre les deux' }; },
  dire(x, c) {
    const { S, n, px } = x, T = ind.sto(x.id, 'j'), h = Math.max(...S.h.slice(n - 13)), b = Math.min(...S.l.slice(n - 13)), l = T.k.slice(x.an), haut = Math.round(l.filter((v) => v > 80).length / l.length * 100), bas = Math.round(l.filter((v) => v < 20).length / l.length * 100);
    return {
      pourquoi: [`En 14 jours, le prix est allé de ${px(b)} à ${px(h)}. Il est aujourd’hui à ${nb(T.brut[n], 0)} % de ce chemin. La moyenne des trois derniers jours donne ${nb(c.v, 0)}.`, `Son signal, une moyenne de plus, est à ${nb(T.d[n], 0)}.`],
      lire: 'Près de 100, le prix finit ses journées tout en haut de ce qu’il a fait en 14 jours. Près de 0, tout en bas.', piege: `Il touche ses extrêmes très souvent : depuis un an, ${haut} jours sur 100 au-dessus de 80, et ${bas} sous 20.`,
      mesure: c.v < 20 ? 'stoBas' : c.v > 80 ? 'stoHaut' : 'stoMilieu', cas: c.v < 20 ? 'Après un stochastique sous 20' : c.v > 80 ? 'Après un stochastique au-dessus de 80' : 'Avec un stochastique entre 20 et 80', dessin: { de: n - 74, courbes: [{ v: T.d, cl: 'deux' }, { v: T.k, cl: 'un' }], bornes: [0, 100], seuils: [20, 80], points: [{ i: n, v: c.v, vif: true }], cles: [['un', 'stochastique'], ['deux', 'signal']] }, alertes: [...alerte(x, b, 'son plus bas de 14 jours'), ...alerte(x, h, 'son plus haut de 14 jours')], voir: ['sous', 'sto'], lecon: 4,
    };
  },
};
const adx = {
  nom: 'ADX 14',
  cas(x) { const D = ind.adx(x.id, 'j'), v = D.adx[x.n]; if (v === null || v === undefined) return null; const haut = D.plus[x.n] > D.moins[x.n], fort = v > 25; return { v, haut, valeur: nb(v, 0), sous: v < 20 ? 'faible' : fort ? (haut ? 'vers le haut' : 'vers le bas') : 'moyen', mot: v < 20 ? 'pas de tendance nette' : fort ? `une tendance, vers le ${haut ? 'haut' : 'bas'}` : 'entre les deux' }; },
  dire(x, c) {
    const { n } = x, D = ind.adx(x.id, 'j'), w = D.adx[n - 10];
    return {
      pourquoi: [`Depuis 14 jours, la poussée vers le haut (DI+) vaut ${nb(D.plus[n], 0)}, la poussée vers le bas (DI−) ${nb(D.moins[n], 0)}. L’ADX mesure l’écart entre les deux, puis le lisse : ${nb(c.v, 0)}.`, ...(w === null || w === undefined ? [] : [`Il y a deux semaines, il était à ${nb(w, 0)} : ${c.v - w > 2 ? 'la tendance se renforce' : c.v - w < -2 ? 'la tendance s’essouffle' : 'presque rien n’a changé'}.`])],
      lire: 'Il dit la force d’une tendance, pas son sens. Sous 20, le prix tourne plutôt en rond. Au-delà de 25, il suit une direction : celle du DI le plus haut.', piege: 'Il est lent, car lissé deux fois : une tendance peut finir bien avant qu’il ne redescende.',
      mesure: c.v < 20 ? 'adxBas' : c.v <= 25 ? 'adxMilieu' : c.haut ? 'adxHausse' : 'adxBaisse', cas: c.v < 20 ? 'Avec un ADX sous 20' : c.v <= 25 ? 'Avec un ADX de 20 à 25' : c.haut ? 'Avec une tendance vers le haut' : 'Avec une tendance vers le bas', dessin: { de: n - 89, courbes: [{ v: D.plus, cl: 'hausse' }, { v: D.moins, cl: 'baisse' }, { v: D.adx, cl: 'un' }], seuils: [20, 25], sol: 0, cles: [['un', 'ADX'], ['hausse', 'DI+'], ['baisse', 'DI−']] }, alertes: [], voir: ['sous', 'adx'], lecon: 28,
    };
  },
};
const parcours = (S, i) => (Math.max(S.h[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i - 1])) / S.c[i] * 100;
const atr = {
  nom: 'ATR 14',
  cas(x) { if (!x.atr) return null; const v = x.atr / x.p * 100; return { v, valeur: `${nb(v, v < 1 ? 2 : 1)} %`, sous: x.px(x.atr), mot: 'son jour ordinaire' }; },
  dire(x, c) {
    const { S, n, k, p, px } = x, A = ind.amplitude(x.id, 'j'), P = S.c.map((_, i) => (i ? parcours(S, i) : null)), l = [...Array(14).keys()].map((q) => [P[k - q], k - q]).sort((u, v) => u[0] - v[0]), an = trie(A.slice(x.an, n).map((v, i) => v / S.c[x.an + i] * 100)), rang = part(an, c.v), forts = P.slice(x.an, k + 1).filter((v, i) => v > 3 * A[x.an + i - 1] / S.c[x.an + i - 1] * 100).length;
    return {
      pourquoi: [`En 14 jours, sauts du matin compris, il a parcouru en moyenne ${px(x.atr)} par jour, soit ${nb(c.v, c.v < 1 ? 2 : 1)} % de son prix.`, `Son jour le plus calme : ${net(l[0][0])}. Le plus agité : ${net(l[13][0])}, le ${x.le(l[13][1])}.`, rang >= 75 ? `C’est agité pour lui : depuis un an, ${rang} jours sur 100 l’étaient moins.` : rang <= 25 ? `C’est calme pour lui : depuis un an, ${100 - rang} jours sur 100 l’étaient plus.` : 'Pour lui, depuis un an, c’est une agitation habituelle.'],
      lire: 'C’est une bonne règle pour placer un stop : trop près, le bruit d’un jour ordinaire suffit à le toucher.', piege: `Il ne dit pas le sens, et il ne voit pas venir une annonce. Depuis un an, son prix ${forts ? `a fait ${fois(forts)}` : 'n’a jamais fait'} plus de trois ATR en un jour.`,
      stops: STOPS.map((s, i) => ({ nom: `À ${i + 1} ATR`, prix: px(p - (i + 1) * x.atr), s })), note: 'Un mois plus tard, l’ATR est resté du même ordre 74 fois sur 100. C’est l’un des rares chiffres qui se prolongent.', dessin: { de: k - 39, a: k, barres: P, gris: true, courbes: [{ v: A.map((v, i) => (v === null ? null : v / S.c[i] * 100)), cl: 'deux' }], sol: 0, seuils: 'auto', unite: ' %', cles: [['deux', 'ATR 14']] }, alertes: [...alerte(x, p - 2 * x.atr, '2 ATR plus bas'), ...alerte(x, p + 2 * x.atr, '2 ATR plus haut')], voir: ['sous', 'atr'], lecon: 19,
    };
  },
};
// un volume brut : 47,2 M, 812 k
const abrege = (v) => (v >= 1e9 ? `${nb(v / 1e9, 2)} milliards` : v >= 1e6 ? `${nb(v / 1e6, v >= 1e8 ? 0 : 1)} millions` : v >= 1e4 ? `${nb(v / 1e3, 0)} 000` : nb(v, 0));
const vol = {
  nom: 'Volume',
  cas(x) { const { S, k } = x, m = ind.volume(x.id, 'j'); if (!x.volume || !m || !m[k - 1] || !S.v[k]) return null; const v = S.v[k] / m[k - 1]; if (v < .05) return null; return { v, m: m[k - 1], valeur: `×\u00a0${nb(v, 1)}`, sous: v < .5 ? 'très calme' : v < .8 ? 'calme' : v <= 1.25 ? 'ordinaire' : v <= 2 ? 'soutenu' : 'très fort', mot: v < .5 ? 'très calme' : v < .8 ? 'plutôt calme' : v <= 1.25 ? 'ordinaire' : v <= 2 ? 'soutenu' : 'très fort' }; },
  dire(x, c) {
    const { S, k } = x, fin = x.a.classe === 'matiere' ? c.m / 20 : 0 /* un contrat qui finit : ces séances-là ne se comparent à rien (dossier.js) */, l = trie(S.v.slice(x.an, k).filter((v) => v > 0 && v >= fin)), rang = fin && l.length * 2 < k - x.an ? null : part(l, S.v[k]), j = (S.c[k] / S.c[k - 1] - 1) * 100, quoi = x.crypto ? '' : x.a.classe === 'action' || x.a.classe === 'etf' ? ' de titres' : ' de contrats', q = x.crypto ? 'jours' : 'séances';
    return {
      pourquoi: [x.vrai ? `Le ${x.le(k)}, il s’en est échangé ${abrege(S.v[k])}${S.v[k] >= 1e6 ? quoi : ''}. Les vingt ${q} d’avant : ${abrege(c.m)} en moyenne. L’un divisé par l’autre donne ${nb(c.v, 1)}.` : `Le ${x.le(k)}, on en a échangé ${c.v >= 2 ? `${nb(c.v, 1)} fois le volume habituel` : `${nb(c.v * 100, 0)} % du volume habituel`}, d’où ce ×\u00a0${nb(c.v, 1)}. L’habitude, ici, c’est la moyenne des vingt ${q} d’avant.`, `Ce jour-là, le prix a ${Math.abs(j) < .05 ? 'à peine bougé' : `${j > 0 ? 'monté' : 'baissé'} de ${net(j)}`}.${rang === null ? '' : ` ${rang < 1 ? `Depuis un an, presque ${x.crypto ? 'aucun jour' : 'aucune séance'} n’a eu moins de volume.` : rang > 99 ? `Depuis un an, presque ${x.crypto ? 'aucun jour' : 'aucune séance'} n’a eu plus de volume.` : `Depuis un an, ${rang} ${rang > 1 ? `${q} sur 100 ont` : `${x.crypto ? 'jour' : 'séance'} sur 100 a`} eu moins de volume.`}`}`],
      lire: 'Le volume dit combien de monde participe. Un grand mouvement avec beaucoup de volume engage plus d’acheteurs et de vendeurs qu’un mouvement fait presque seul.', piege: 'Il gonfle aussi pour des raisons sans rapport avec le prix : des résultats, une échéance, une entrée dans un indice. Et il ne dit pas le sens.',
      mesure: c.v > 2 ? (j > 0 ? 'volHausse' : 'volBaisse') : c.v < .5 ? 'volPeu' : 'volMilieu', cas: c.v > 2 ? `Après un volume double, un jour de ${j > 0 ? 'hausse' : 'baisse'}` : c.v < .5 ? 'Après un volume deux fois plus faible' : 'Après un volume ordinaire', dessin: { de: k - 39, a: k, barres: S.v, sensBarres: S.c, courbes: [{ v: ind.volume(x.id, 'j'), cl: 'deux' }], sol: 0, vive: k, cles: [['deux', 'moyenne, 20 séances']] }, alertes: [], voir: ['sur', 'vol'], lecon: 37,
    };
  },
};
// l'écart type des variations de vingt jours, ramené à l'année
const agite = (S, i, an) => { if (i < 20) return null; const l = []; for (let j = i - 19; j <= i; j++) l.push(Math.log(S.c[j] / S.c[j - 1])); const m = somme(l) / 20; return Math.sqrt(somme(l.map((v) => (v - m) ** 2)) / 20 * an) * 100; };
const hv = {
  nom: 'Volatilité, 20 jours',
  cas(x) { const v = agite(x.S, x.n, x.parAn); return v === null ? null : { v, valeur: `${nb(v, 0)} %`, sous: 'par an', mot: 'par an' }; },
  dire(x, c) {
    const { S, n } = x, H = retenu(x, 'hv', () => S.c.map((_, i) => agite(S, i, x.parAn))), l = trie(H.slice(x.an, n).filter((v) => v !== null)), rang = part(l, c.v), j = c.v / Math.sqrt(x.parAn);
    return {
      pourquoi: [`Depuis vingt jours, ses clôtures s’écartent de ${net(j, 2)} par jour. Ramené à une année, cela fait ${nb(c.v, 0)} %.`, rang >= 75 ? `C’est agité pour lui : depuis un an, ${rang} jours sur 100 l’étaient moins.` : rang <= 25 ? `C’est calme pour lui : depuis un an, ${100 - rang} jours sur 100 l’étaient plus.` : 'Pour lui, depuis un an, c’est habituel.'],
      lire: 'Elle compare deux actifs sur la même échelle. Une devise tourne souvent sous 10 %, un indice autour de 15 %, une crypto bien au-delà de 40 %.', piege: 'Elle regarde en arrière, et met les hausses et les baisses dans le même sac.', dessin: { de: n - 119, courbes: [{ v: H, cl: 'un' }], sol: 0, seuils: 'auto', unite: ' %', points: [{ i: n, v: c.v, vif: true }] }, alertes: [], lecon: 19,
    };
  },
};

/* ---------- sa place ---------- */
const FOND = { 20: ['un mois', 'Elle résume le mois écoulé'], 50: ['deux mois et demi', 'Elle résume les deux ou trois derniers mois'], 200: ['dix mois', 'Elle montre le fond, sur près d’un an de Bourse'] }, FOND_C = { 20: ['trois semaines', 'Elle résume les trois dernières semaines'], 50: ['sept semaines', 'Elle résume les deux derniers mois'], 200: ['six mois et demi', 'Elle montre le fond, sur plus de six mois'] };
const mm = (N) => ({
  nom: `Écart à la MM${N}`,
  cas(x) { const m = ind.moyenne(x.id, N, 'j')[x.n]; if (!m) return null; const v = (x.p / m - 1) * 100; return { v, m, valeur: pct(v, 1), teinte: v, sous: x.px(m), mot: `${v >= 0 ? 'au-dessus' : 'en dessous'} de sa moyenne` }; },
  dire(x, c) {
    const { S, n, p, px } = x, M = ind.moyenne(x.id, N, 'j'), F = (x.crypto ? FOND_C : FOND)[N], q = depuis(n, (i) => M[i] !== null && S.c[i] >= M[i] === c.v >= 0), pente = M[n - 20] ? (M[n] / M[n - 20] - 1) * 100 : null, l = retenu(x, `mm${N}`, () => trie(S.c.slice(0, n).map((v, i) => (M[i] ? Math.abs(v / M[i] - 1) * 100 : null)).filter((v) => v !== null))), rang = l.length > 120 ? part(l, Math.abs(c.v)) : null, croise = allers(Math.max(N, x.an), n, (i) => S.c[i] >= M[i]);
    return {
      pourquoi: [`Le prix est à ${px(p)}. La moyenne de ses ${N} dernières clôtures, soit ${F[0]}, est à ${px(c.m)}. Il est donc ${net(c.v)} ${c.v >= 0 ? 'au-dessus' : 'en dessous'}.`, `Il est de ce côté depuis ${x.jours(q)}.${pente === null ? '' : ` La moyenne, elle, ${Math.abs(pente) < .3 ? 'est plate' : pente > 0 ? 'monte' : 'descend'}.`}`, ...(rang === null ? [] : [rang >= 80 ? `C’est un grand écart pour lui : ${rang} jours sur 100, il était plus près d’elle.` : rang <= 25 ? `C’est un petit écart pour lui : ${100 - rang} jours sur 100, il était plus loin d’elle.` : 'C’est un écart habituel pour lui.'])],
      lire: `${F[1]}. Un prix au-dessus d’une moyenne qui monte : la tendance va vers le haut. En dessous d’une moyenne qui descend : vers le bas.`, piege: `Elle suit le prix, avec du retard. Quand il tourne en rond, il la traverse sans arrêt : ${fois(croise)} en un an, ici.`,
      mesure: `m${N}${c.v >= 0 ? 'Haut' : 'Bas'}`, cas: `Avec un prix ${c.v >= 0 ? 'au-dessus' : 'en dessous'} de sa MM${N}`, dessin: { de: Math.max(0, n - (N === 200 ? 179 : N === 50 ? 119 : 69)), courbes: [{ v: M, cl: 'un' }, { v: S.c, cl: 'prix' }], ecart: { i: n, de: c.m, a: p }, points: [{ i: n, v: p, vif: true }], cles: [['prix', 'le prix'], ['un', `sa MM${N}`]] }, alertes: alerte(x, c.m, `sa MM${N}`), voir: ['sur', `m${N}`], lecon: 6,
    };
  },
});
const bandes = {
  nom: 'Bollinger',
  cas(x) { const B = ind.bandes(x.id, 'j'), n = x.n; if (!B.h[n] || B.h[n] <= B.b[n]) return null; const v = (x.p - B.b[n]) / (B.h[n] - B.b[n]) * 100, large = (i) => (B.h[i] - B.b[i]) / B.m[i] * 100, l = retenu(x, 'bandes', () => { const r = []; for (let i = Math.max(20, x.an); i < n; i++) r.push(large(i)); return trie(r); }), rang = l.length > 60 ? part(l, large(n)) : 50; return { v, L: large(n), med: l.length ? milieu(l) : large(n), rang, valeur: `${nb(Math.max(-99, Math.min(199, v)), 0).replace('-', '−')} %`, sous: rang <= 25 ? 'serrées' : rang >= 75 ? 'larges' : 'usuelles', mot: v > 100 ? 'au-dessus de la bande haute' : v < 0 ? 'sous la bande basse' : 'du chemin entre les deux bandes' }; },
  dire(x, c) {
    const { S, n, px } = x, B = ind.bandes(x.id, 'j'), dedans = retenu(x, 'dedans', () => { let q = 0, t = 0; for (let i = 20; i < n; i++) { t++; if (S.c[i] <= B.h[i] && S.c[i] >= B.b[i]) q++; } return t ? Math.round(q / t * 100) : 0; }), colle = passage(n, (i) => B.h[i] && S.c[i] >= B.m[i] + (B.h[i] - B.m[i]) * .5);
    return {
      pourquoi: [`Autour de sa moyenne de 20 jours, ${px(B.m[n])}, deux bandes : ${px(B.b[n])} en bas, ${px(B.h[n])} en haut. Le prix est ${c.v > 100 ? 'au-dessus de la bande haute' : c.v < 0 ? 'sous la bande basse' : `à ${nb(c.v, 0)} % du chemin entre les deux`}.`, `Elles sont écartées de ${net(c.L)}, contre ${net(c.med)} d’ordinaire depuis un an : ${c.rang <= 25 ? 'serrées, le prix est calme' : c.rang >= 75 ? 'larges, le prix s’agite' : 'rien d’inhabituel'}.`],
      lire: `Leur écart suit l’agitation du prix. Pour cet actif, ${dedans} jours sur 100 finissent entre les deux.`, piege: `Toucher une bande n’est pas un signal. Dans une hausse, le prix longe celle du haut : jusqu’à ${x.jours(colle)} de suite dans le quart du haut, ici.`,
      mesure: c.v > 100 ? 'bandeHaut' : c.v < 0 ? 'bandeBas' : 'bandeMilieu', cas: c.v > 100 ? 'Après une clôture au-dessus de la bande haute' : c.v < 0 ? 'Après une clôture sous la bande basse' : 'Avec un prix entre ses bandes', dessin: { de: n - 74, nappe: B, courbes: [{ v: B.m, cl: 'tirets' }, { v: S.c, cl: 'prix' }], points: [{ i: n, v: x.p, vif: true }], cles: [['prix', 'le prix'], ['nappe', 'les bandes'], ['tirets', 'leur milieu']] }, alertes: [...alerte(x, B.b[n], 'la bande basse'), ...alerte(x, B.h[n], 'la bande haute')], voir: ['sur', 'bandes'], lecon: 9,
    };
  },
};
const TIERS = (w) => (w > 2 / 3 ? ['anneeHaut', 'Avec un prix dans le haut de son année'] : w < 1 / 3 ? ['anneeBas', 'Avec un prix dans le bas de son année'] : ['anneeMilieu', 'Avec un prix au milieu de son année']);
// les bords de son année : où, quand, et le chemin qui reste
const bords = (x) => { const { S, n, an, p } = x; let ih = an, il = an; for (let i = an; i <= n; i++) { if (S.h[i] > S.h[ih]) ih = i; if (S.l[i] < S.l[il]) il = i; } return { ih, il, h: Math.max(p, S.h[ih]), b: Math.min(p, S.l[il]) }; };
const bord = (haut) => ({
  nom: haut ? 'Plus haut d’un an' : 'Plus bas d’un an',
  cas(x) { if (x.an < 1 || x.n - x.an < 30) return null; const B = bords(x), v = haut ? B.h : B.b, e = (v / x.p - 1) * 100; return { v, i: haut ? B.ih : B.il, B, e, valeur: pct(e, 1), sous: x.px(v), mot: Math.abs(e) < .05 ? 'il y est' : `à ${nb(Math.abs(v - x.p) / x.atr, 1)} jour${Math.abs(v - x.p) / x.atr >= 2 ? 's ordinaires' : ' ordinaire'}` }; },
  dire(x, c) {
    const { S, n, px, p } = x, s = haut ? Math.min(p, ...S.l.slice(c.i)) : Math.max(p, ...S.h.slice(c.i)), y = Math.abs(c.e) < .05, d = Math.abs(c.v - p) / x.atr, w = c.B.h > c.B.b ? (p - c.B.b) / (c.B.h - c.B.b) : .5, [m, dit] = (haut ? p > .98 * c.v : p < 1.05 * c.v) ? (haut ? ['sommet', 'À moins de 2 % du plus haut'] : ['plancher', 'À moins de 5 % du plus bas']) : TIERS(w);
    return {
      pourquoi: [y ? `Il est à son plus ${haut ? 'haut' : 'bas'} d’un an, en ce moment même.` : `Il a touché ${px(c.v)} le ${x.le(c.i)}. Depuis un an, il n’est jamais allé plus ${haut ? 'haut' : 'bas'}.`, ...(y ? [] : [`Il lui faudrait ${haut ? 'monter' : 'baisser'} de ${net(c.e)} pour y retourner : environ ${nb(d, d < 10 ? 1 : 0)} jour${d >= 2 ? 's' : ''} ordinaire${d >= 2 ? 's' : ''}, tous dans le même sens.`, `Depuis ce jour-là, il est ${haut ? 'descendu' : 'monté'} jusqu’à ${px(s)}.`])],
      lire: haut ? 'Tout le monde voit ce prix. Le dépasser, c’est voir gagner tous ceux qui ont acheté depuis un an et n’ont pas vendu.' : 'Tout le monde voit ce prix. En dessous, tous ceux qui ont acheté depuis un an perdent de l’argent.', piege: `Ce n’est ni un ${haut ? 'plafond' : 'plancher'}, ni une cible : c’est un souvenir.`,
      mesure: m, cas: dit, dessin: { de: x.an, courbes: [{ v: S.c, cl: 'prix' }], niveaux: [{ v: c.v, nom: haut ? 'plus haut' : 'plus bas' }], points: [{ i: c.i, v: c.v }, { i: n, v: p, vif: true }] }, alertes: alerte(x, c.v, `son plus ${haut ? 'haut' : 'bas'} d’un an`), lecon: 33,
    };
  },
});
const annee = {
  nom: 'Place dans l’année',
  cas(x) { if (x.an < 1 || x.n - x.an < 30) return null; const B = bords(x); if (!(B.h > B.b)) return null; const v = (x.p - B.b) / (B.h - B.b) * 100; return { v, B, valeur: `${nb(v, 0)}/100`, sous: v > 66 ? 'vers le haut' : v < 33 ? 'vers le bas' : 'au milieu', mot: v > 66 ? 'dans le haut de son année' : v < 33 ? 'dans le bas de son année' : 'au milieu de son année' }; },
  dire(x, c) {
    const { S, n, p, px } = x, B = c.B;
    return { pourquoi: [`Depuis un an, son plus bas est ${px(B.b)}, le ${x.le(B.il)}. Son plus haut, ${px(B.h)}, le ${x.le(B.ih)}.`, `À ${px(p)}, il est à ${nb(c.v, 0)} % du chemin entre les deux.`], lire: 'Elle situe le prix d’un coup d’œil. 0 : à son plus bas d’un an. 100 : à son plus haut.', piege: 'Un prix en haut de son année n’est pas « cher », un prix en bas n’est pas « une affaire » : l’un et l’autre peuvent durer.', mesure: TIERS(c.v / 100)[0], cas: TIERS(c.v / 100)[1], dessin: { de: x.an, courbes: [{ v: S.c, cl: 'prix' }], niveaux: [{ v: B.h, nom: 'plus haut' }, { v: B.b, nom: 'plus bas' }], points: [{ i: n, v: p, vif: true }] }, alertes: [...alerte(x, B.b, 'son plus bas d’un an'), ...alerte(x, B.h, 'son plus haut d’un an')], lecon: 33 };
  },
};

/* ---------- les autres signes du score ---------- */
const croise = {
  nom: 'MM50 et MM200',
  cas(x) { const u = ind.moyenne(x.id, 50, 'j')[x.n], w = ind.moyenne(x.id, 200, 'j')[x.n]; if (!w) return null; const v = (u / w - 1) * 100; return { v, u, w, valeur: pct(v, 1), sous: v > 0 ? 'fond haussier' : 'fond baissier', mot: v > 0 ? 'la récente dépasse la longue' : 'la récente est sous la longue' }; },
  dire(x, c) {
    const { S, n, p, px } = x, U = ind.moyenne(x.id, 50, 'j'), W = ind.moyenne(x.id, 200, 'j'), q = depuis(n, (i) => W[i] !== null && U[i] >= W[i] === c.v >= 0), i = n - q + 1, su = i > 200;
    return {
      pourquoi: [`La moyenne de ses 50 derniers jours est à ${px(c.u)}, celle de ses 200 derniers jours à ${px(c.w)}. L’écart : ${pct(c.v, 1)}.`, su ? `Elles se sont croisées le ${x.le(i)}. Depuis, le prix a fait ${pct((p / S.c[i] - 1) * 100, 1)}.` : 'Elles ne se sont pas croisées depuis que l’on connaît ses prix.'],
      lire: 'Quand la moyenne récente passe au-dessus de la longue, on parle de « croix dorée » ; en dessous, de « croix de la mort ». Des noms qui font plus de bruit que les chiffres.', piege: 'Au moment du croisement, une bonne part du mouvement est déjà faite.', mesure: c.v >= 0 ? 'croiseHaut' : 'croiseBas', cas: c.v >= 0 ? 'Avec une MM50 au-dessus de la MM200' : 'Avec une MM50 sous la MM200',
      dessin: { de: Math.max(0, Math.min(n - 179, su ? i - 20 : n)), courbes: [{ v: S.c, cl: 'pale' }, { v: W, cl: 'un' }, { v: U, cl: 'deux' }], points: su ? [{ i, v: W[i], nom: 'croisement' }] : [], cles: [['deux', 'MM50'], ['un', 'MM200']] }, alertes: alerte(x, c.w, 'sa MM200'), voir: ['sur', 'm50', 'm200'], lecon: 6,
    };
  },
};
const enSemaines = {
  nom: 'En semaines',
  cas(x) { const W = semaines(x.id), n = W.n - 1; if (W.n < 50) return null; const u = somme(W.c.slice(-20)) / 20, w = somme(W.c.slice(-50)) / 50, v = (W.c[n] / u - 1) * 100, s = W.c[n] > u && u > w ? 1 : W.c[n] < u && u < w ? -1 : 0; return { v, u, w, s, valeur: pct(v, 1), sous: s > 0 ? 'ça monte' : s < 0 ? 'ça baisse' : 'en désordre', mot: s > 0 ? 'tout est rangé vers le haut' : s < 0 ? 'tout est rangé vers le bas' : 'en désordre' }; },
  dire(x, c) {
    const W = semaines(x.id), n = W.n - 1, m = (q) => W.c.map((_, i) => (i < q - 1 ? null : somme(W.c.slice(i - q + 1, i + 1)) / q)), U = m(20), Z = m(50);
    return { pourquoi: [`On prend une bougie par semaine. La dernière finit à ${x.px(W.c[n])}. La moyenne de 20 semaines est à ${x.px(c.u)}, celle de 50 semaines à ${x.px(c.w)}.`, c.s > 0 ? 'Le prix est au-dessus de la première, elle-même au-dessus de la seconde : tout est rangé vers le haut.' : c.s < 0 ? 'Le prix est sous la première, elle-même sous la seconde : tout est rangé vers le bas.' : 'Le prix et ses deux moyennes ne sont pas dans l’ordre : pas de direction nette.'], lire: 'En semaines, le bruit d’une séance disparaît. C’est l’échelle de ceux qui gardent des mois.', piege: 'Elle ne voit un retournement que des semaines plus tard.', mesure: c.s > 0 ? 'semHaut' : c.s < 0 ? 'semBas' : 'semMilieu', cas: c.s > 0 ? 'Avec des semaines rangées vers le haut' : c.s < 0 ? 'Avec des semaines rangées vers le bas' : 'Avec des semaines en désordre', dessin: { T: W, de: Math.max(0, n - 103), courbes: [{ v: Z, cl: 'un' }, { v: U, cl: 'deux' }, { v: W.c, cl: 'prix' }], points: [{ i: n, v: W.c[n], vif: true }], cles: [['deux', '20 semaines'], ['un', '50 semaines']] }, alertes: alerte(x, c.u, 'sa moyenne de 20 semaines'), lecon: 28 };
  },
};
const sommets = {
  nom: 'Sommets et creux',
  cas(x) { const { S, k } = x, de = Math.max(0, k + 1 - (x.crypto ? 182 : 126)), q = pivots(S.h.slice(de, k + 1), S.l.slice(de, k + 1), 5).slice(-4).map((y) => ({ ...y, i: y.i + de })); if (q.length < 4) return null; const u = [q[2].prix > q[0].prix, q[3].prix > q[1].prix], s = u[0] && u[1] ? 1 : !u[0] && !u[1] ? -1 : 0, mot = s > 0 ? 'montants' : s < 0 ? 'descendants' : 'mêlés'; return { q, s, valeur: mot, sous: '', mot: '' }; },
  dire(x, c) {
    const { S, n, px, p } = x, h = c.q.filter((y) => y.haut), b = c.q.filter((y) => !y.haut), dit = (l) => `de ${px(l[0].prix)}, le ${x.le(l[0].i)}, à ${px(l[1].prix)}, le ${x.le(l[1].i)}`;
    return { pourquoi: [`Ses deux derniers sommets vont ${dit(h)}.`, `Ses deux derniers creux vont ${dit(b)}.`, c.s > 0 ? 'Les deux montent : c’est la définition d’une tendance à la hausse.' : c.s < 0 ? 'Les deux descendent : c’est la définition d’une tendance à la baisse.' : 'Ils ne vont pas dans le même sens : pas de tendance claire.'], lire: 'C’est la façon la plus ancienne de lire une tendance, sans aucun calcul : on relie les sommets, puis les creux.', piege: 'Un sommet ne se connaît que cinq jours après : il faut attendre pour savoir que le prix s’est retourné.', mesure: c.s > 0 ? 'sommetsHaut' : c.s < 0 ? 'sommetsBas' : 'sommetsMilieu', cas: c.s > 0 ? 'Après des sommets et des creux montants' : c.s < 0 ? 'Après des sommets et des creux descendants' : 'Après des sommets et des creux mêlés', dessin: { de: Math.max(0, c.q[0].i - 12), courbes: [{ v: S.c, cl: 'prix' }], traits: [[h[0], h[1]], [b[0], b[1]]].map(([u, v]) => ({ i0: u.i, v0: u.prix, i1: v.i, v1: v.prix, cl: u.haut ? 'deux' : 'un' })), points: [...c.q.map((y) => ({ i: y.i, v: y.prix })), { i: n, v: p, vif: true }], cles: [['deux', 'les sommets'], ['un', 'les creux']] }, alertes: [...alerte(x, b[1].prix, 'son dernier creux'), ...alerte(x, h[1].prix, 'son dernier sommet')], lecon: 28 };
  },
};
const partHausse = {
  nom: 'Volume en hausse',
  cas(x) { const { S, k } = x; if (!x.volume || k < 20) return null; let u = 0, w = 0, h = 0, b = 0; for (let i = k - 19; i <= k; i++) { const v = S.v[i]; if (S.c[i] > S.c[i - 1]) { u += v; h++; } else if (S.c[i] < S.c[i - 1]) { w += v; b++; } } if (!(u + w > 0)) return null; const v = u / (u + w) * 100; return { v, h, b, valeur: `${nb(v, 0)} %`, sous: v >= 55 ? 'plus en hausse' : v <= 45 ? 'plus en baisse' : 'partagé', mot: v >= 55 ? 'on échange plus quand ça monte' : v <= 45 ? 'on échange plus quand ça baisse' : 'partagé' }; },
  dire(x, c) { const { S, k } = x, V = Math.round(c.v); return { pourquoi: [`Sur ses vingt dernières séances, ${c.h} ${c.h > 1 ? 'ont fini' : 'a fini'} en hausse et ${c.b} en baisse.`, `On additionne leurs volumes : ${V} % se sont échangés un jour de hausse, ${100 - V} % un jour de baisse.`], lire: 'Quand on échange plus les jours où ça monte, la hausse attire du monde. Quand on échange plus les jours où ça baisse, c’est l’inverse.', piege: 'Une seule séance énorme peut faire pencher tout le compte.', mesure: c.v >= 55 ? 'partHaut' : c.v <= 45 ? 'partBas' : 'partMilieu', cas: c.v >= 55 ? 'Avec plus de volume les jours de hausse' : c.v <= 45 ? 'Avec plus de volume les jours de baisse' : 'Avec un volume partagé', dessin: { de: k - 19, a: k, barres: S.v, sensBarres: S.c, sol: 0, part: [V, 'en hausse', 'en baisse'] }, alertes: [], voir: ['sur', 'vol'], lecon: 37 }; },
};
const force = {
  nom: 'Force relative',
  cas(x) { const f = x.dossier?.force, t = f?.trois_mois; if (!t) return null; const v = t.ecart; return { v, f, valeur: `${+v.toFixed(1) < 0 ? '−' : '+'}${nb(Math.abs(v), 1)} pts`, sous: v > 3 ? 'plus fort' : v < -3 ? 'plus faible' : 'pareil', mot: `face à ${avecArticle(f.repere.nom)}`.replace('à le ', 'au ') }; },
  dire(x, c) {
    const { f } = c, l = [['semaine', '1 semaine'], ['mois', '1 mois'], ['trois_mois', '3 mois'], ['an', '1 an']].filter(([k]) => f[k]), nom = f.repere.nom;
    return { pourquoi: [`En trois mois, il a fait ${pct(f.trois_mois.lui, 1)}, et ${avecArticle(nom)} ${pct(f.trois_mois.autre, 1)}. L’écart fait ${nb(Math.abs(c.v), 1)} point${Math.abs(c.v) >= 2 ? 's' : ''}, ${c.v >= 0 ? 'en sa faveur' : 'en sa défaveur'}.`], lire: 'Une hausse de 5 % n’a pas le même sens quand tout le marché fait 10 %. On compare donc l’actif à son marché.', piege: 'Il peut « battre » son marché en baissant moins que lui : cela reste une baisse.', mesure: c.v > 3 ? 'forceHaut' : c.v < -3 ? 'forceBas' : 'forceMilieu', cas: c.v > 3 ? 'Après trois mois meilleurs que son marché' : c.v < -3 ? 'Après trois mois moins bons que son marché' : 'Après trois mois comme son marché', face: { nom, l: l.map(([k, t]) => ({ t, lui: f[k].lui, autre: f[k].autre })) }, alertes: [] };
  },
};

/* ---------- la question que l'on se pose devant chaque chiffre ---------- */
const est = (qui, v) => `Pourquoi ${qui} à ${v} ?`, QUESTION = {
  ...Object.fromEntries(Object.entries(DUREES).map(([k, [, dite]]) => [k, (c) => `${c.valeur} en ${dite}, est-ce beaucoup ?`])),
  rsi: (c) => est('le RSI est-il', c.valeur), macd: (c) => est('le MACD est-il', c.valeur), sto: (c) => est('le stochastique est-il', c.valeur), adx: (c) => est('l’ADX est-il', c.valeur), atr: (c) => est('l’ATR est-il', c.valeur), vol: (c) => est('le volume est-il', c.valeur), hv: (c) => est('la volatilité est-elle', c.valeur),
  ...Object.fromEntries([20, 50, 200].map((N) => [`m${N}`, (c) => `Pourquoi ${c.valeur} d’écart à la MM${N} ?`])), bandes: (c) => (c.v > 100 || c.v < 0 ? 'Pourquoi le prix est-il sorti de ses bandes ?' : `Pourquoi ${c.valeur} entre ses bandes ?`), haut: () => 'Est-il loin de son plus haut d’un an ?', bas: () => 'Est-il loin de son plus bas d’un an ?', annee: () => 'Où en est-il dans son année ?',
  croise: (c) => `Pourquoi ${c.valeur} entre la MM50 et la MM200 ?`, semaines: () => 'Que disent ses semaines ?', sommets: () => 'Ses sommets montent-ils ?', volume: (c) => `Pourquoi ${c.valeur} du volume en hausse ?`, force: (c) => `Fait-il mieux que ${avecArticle(c.f.repere.nom)} ?`,
};
const COURT = { jour: 'Jour', s: '1 semaine', rsi: 'RSI 14', sto: 'Stoch.', hv: 'Volatilité', m20: 'MM20', m50: 'MM50', m200: 'MM200', haut: 'Plus haut', bas: 'Plus bas', annee: 'Son année', croise: 'MM50/200', semaines: 'Semaines', sommets: 'Sommets', volume: 'Vol. en hausse', force: 'Force' };

/* ---------- ce que la page demande ---------- */
export const CHIFFRES = { jour: chemin('jour'), s: chemin('s'), mois: chemin('mois'), t: chemin('t'), e: chemin('e'), an: chemin('an'), rsi, macd, sto, adx, atr, vol, hv, m20: mm(20), m50: mm(50), m200: mm(200), bandes, haut: bord(true), bas: bord(false), annee, croise, semaines: enSemaines, sommets, volume: partHausse, force };
/** Les cases de la page, en trois rangs de six ; sans volume, la volatilité prend sa place. */
export const RANGS = (x) => [['chemin', 'Son chemin', ['jour', 's', 'mois', 't', 'e', 'an']], ['elan', 'Son élan', ['rsi', 'macd', 'sto', 'adx', 'atr', x.volume ? 'vol' : 'hv']], ['place', 'Sa place', ['m20', 'm50', 'm200', 'bandes', 'bas', 'haut']]];
const SIGNES = ['annee', 'croise', 'semaines', 'sommets', 'volume', 'force'];
/** Tout ce qui s'explique pour cet actif, dans l'ordre où l'on passe de l'un à l'autre : [{ cle, nom, court }]. */
export const tous = (x) => [...RANGS(x).flatMap(([, , l]) => l), ...SIGNES].filter((k) => CHIFFRES[k].cas(x)).map((cle) => ({ cle, nom: CHIFFRES[cle].nom, court: COURT[cle] || CHIFFRES[cle].nom }));
/** La case d'un chiffre, ou null quand il manque de quoi le calculer. */
export const cas = (x, cle) => { const c = CHIFFRES[cle].cas(x); return c && { cle, nom: CHIFFRES[cle].nom, court: COURT[cle] || CHIFFRES[cle].nom, ...c }; };
/** Tout ce qu'il y a à en dire, ou null. */
export function expliquer(x, cle) { const d = CHIFFRES[cle], c = d?.cas(x); if (!c) return null; const e = d.dire(x, c); return { cle, nom: d.nom, question: QUESTION[cle](c), valeur: c.valeur, teinte: c.teinte, mot: c.mot, ...e, mesure: mesure(e.mesure) }; }
/** Le plus parlant du moment : celui qui sort de l'ordinaire ; sinon, le RSI. */
export function parlant(x) {
  const r = cas(x, 'rsi'); if (r && (r.v >= 70 || r.v <= 30)) return 'rsi'; const b = cas(x, 'bandes'); if (b && (b.v > 100 || b.v < 0)) return 'bandes'; for (const k of ['haut', 'bas']) { const c = cas(x, k); if (c && Math.abs(c.e) < 1.5) return k; }
  const v = cas(x, 'vol'); if (v && v.v > 2) return 'vol'; for (const k of ['jour', 'mois', 's']) { const c = cas(x, k); if (c && c.rang >= 90) return k; } return r ? 'rsi' : 'jour';
}
