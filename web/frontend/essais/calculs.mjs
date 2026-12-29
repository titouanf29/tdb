// Les petits calculs demandés à Nord : ce qu'il lit dans la phrase (calcul.js, lu seul), puis ce qu'il répond aux trois niveaux, chaque nombre refait ici. node essais/calculs.mjs [voir]
import { lireCalcul, preparer, nombres } from '../src/facade/espace/calcul.js';
import { compte, demander, serveur, lu, N, JOUR } from './compte-vrai.mjs';
const montre = process.argv.includes('voir'), net = (t) => String(t).replace(/[\u00a0\u202f\u2060]/g, ' '); let bonnes = 0, ratees = 0;
const voir = (quoi, vrai, vu = '') => { if (vrai) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n      vu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } };
const nb = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[\u00a0\u202f]/g, ' ');

/* ---------- 1. lire un nombre : sa valeur, son unité ---------- */
for (const [q, ...veut] of [['10 000 € a 2 %', [10000, '€'], [2, '%']], ['1.500 euros', [1500, '€']], ['1,5 %', [1.5, '%']], ['2k', [2000, '']], ['dix pertes de suite', [10, 'perte']], ['depuis 2015', [2015, 'date']], ['x5', [5, 'x']], ['3 actions', [3, 'titre']], ['20 ans', [20, 'an']], ['mm200', null]]) {
  const l = nombres(preparer(q)).map((x) => [x.v, x.u]); voir(`« ${q} » : ses nombres`, JSON.stringify(l) === JSON.stringify(veut[0] === null ? [] : veut), l);
}
{ const l = nombres(preparer('le cac 40 et le s&p 500')); voir('« CAC 40 », « S&P 500 » : des noms, pas des nombres', !l.length, l); }

/* ---------- 2. reconnaître le calcul, sans rien inventer ---------- */
const APPLE = { id: 'aapl', n: 'Apple', classe: 'action', prix: 300 }, aide = (a = null) => ({ total: 10000, enDevise: () => 300, nommer: (mots) => ({ actifs: a ? [a] : [], reste: a ? [] : mots }) });
const cle = (q, a) => { try { return lireCalcul(q, aide(a))?.cle ?? null; } catch (e) { return `erreur : ${e.message}`; } };
for (const [q, veut, a] of [['perdu 30 % combien pour remonter', 'remonter'], ['10 pertes de suite a 2 % il me reste combien', 'serie'], ['ratio 1:3 winrate minimum', 'mini'], ['45% de reussite avec un ratio de 2 c\'est rentable', 'esperance'], ['7% par an pendant 20 ans', 'rythme'], ['100 euros par mois pendant 10 ans', 'versements'], ['100 dollars en euros', 'change'], ['de 280 a 343 ca fait combien en %', 'ecart'], ['levier max', 'levierMax'], ['combien d\'actions avec 1000 euros', 'nombre', APPLE], ['5% sous le prix d\'apple', 'niveau', APPLE]]) voir(`« ${q} » : ${veut}`, cle(q, a) === veut, cle(q, a));
// il manque quelque chose, ou ce n'est pas un calcul : la phrase suit son chemin
for (const q of ['apple à 330 € c\'est bien', 'pourquoi apple a pris 5% c\'est beaucoup', 'qu\'est ce que je risque', 'bonjour', 'comment debuter', 'apple monte', 'j\'ai 30 ans', 'la lecon 7', 'il y a 20 leçons', 'c\'est quoi un pip']) voir(`« ${q} » : pas un calcul`, cle(q) === null, cle(q));

/* ---------- 3. les réponses, aux trois niveaux ---------- */
const TAUX = { EUR: 1, USD: 1.25, GBP: .85, JPY: 170, CHF: .95 }, SERIES = {}; serveur['/api/market/taux'] = { taux: TAUX };
// dix ans de bougies toutes droites : 1 % de plus chaque mois ou presque, et l'on sait le prix de chaque jour
const serie = (s) => { if (SERIES[s]) return SERIES[s]; const crypto = /-USD$/.test(s), t = []; for (let j = JOUR - 3660 * 864e5; j <= JOUR; j += 864e5) if (crypto || ![0, 6].includes(new Date(j).getUTCDay())) t.push(j); const fin = { 'BTC-USD': 50000, AAPL: 300, NVDA: 150, 'GC=F': 3600, 'MC.PA': 400, '^FCHI': 8000, 'EURUSD=X': 1.25 }[s] || 100, n = t.length, c = t.map((_, i) => +(fin * (.2 + .8 * i / (n - 1))).toFixed(6)); return (SERIES[s] = { t, o: c, h: c.map((v) => v * 1.01), l: c.map((v) => v * .99), c, v: c.map(() => 1e6), seances: [], jours: [], source: 'essai' }); };
serveur['/api/market/series'] = (q) => ({ series: Object.fromEntries(q.get('symbols').split(',').map((s) => [s, serie(s)])) });
serveur['/api/market/prices'] = (q) => ({ prices: Object.fromEntries(q.get('symbols').split(',').map((s) => { const S = serie(s), n = S.c.length - 1; return [s, { price: S.c[n], change: .1, jour: JOUR, heure: new Date().toISOString() }]; })) });
N.reel.oui = false; N.entrerVrai(); const SYM = { btc: 'BTC-USD', aapl: 'AAPL', nvda: 'NVDA', or: 'GC=F', lvmh: 'MC.PA', cac: '^FCHI', eurusd: 'EURUSD=X' };
const poser = () => { for (const [id, s] of Object.entries(SYM)) { const S = serie(s); lu(id, { prix: S.c[S.c.length - 1], v: .1 }); } };
const SALE = /\u2014|\u2013|undefined|null\b|NaN|\[object|Infinity| {2}|(?:^|[.:;] )(?:Achetez|Vendez)\b|conseill/, dit = async (q, niveau, o = {}) => { const c = compte({ ...o, niveau }); poser(); const r = await demander(c, q), t = net(r.dit); voir(`« ${q} », niveau ${niveau} : une phrase propre`, !SALE.test(t) && t.length < 420, t); if (montre) console.log(`[${niveau}] ${q}\n   ${t}`); return { ...r, t }; };
// ce que tout le monde doit lire, quel que soit le niveau : le nombre juste
const JUSTES = [
  // remonter une perte : 1 / (1 − p) − 1
  ...[10, 20, 30, 50, 75].map((p) => [`perdu ${p} % combien pour remonter`, [nb((1 / (1 - p / 100) - 1) * 100, p === 10 || p === 30 ? 1 : 0)]]), ['j\'ai perdu 50% il faut faire combien pour revenir a zero', ['100 %']],
  // des pertes à la suite : (1 − p)^n
  ['10 pertes de suite a 2% il me reste combien', ['81,7']], ['dix pertes de suite à 2 %', ['81,7']], ['5 trades perdants d\'affilée a 1 % ca fait combien', ['95,1']],
  // réussir assez souvent : 1 / (1 + ratio)
  ['ratio 1:3 winrate minimum', ['25 %']], ['quel taux de réussite pour un ratio 1:2', ['33,3 %']], ['stop 5% objectif 10% ratio ?', ['2', '33,3 %']], ['ratio si j\'achete a 100 stop 95 objectif 115', ['3', '25 %']],
  // la taille : la perte acceptée, divisée par la distance du stop
  ['je veux risquer 1% de mon compte avec un stop a 4%', ['2 500 €']], ['risque 100 € stop 5 % quelle taille', ['2 000 €']], ['combien je mets si je veux pas perdre plus de 50 euros', ['1 000 €']],
  // un prix d'entrée dit passe avant celui du moment ; à la baisse aussi ; un objectif donne le ratio
  ['risque 1 % stop 90 entree 100', ['1 000 €', '10 titres']], ['risk 1% entry 100 sl 90', ['1 000 €']], ['risque 1% entrée 100 stop 90 objectif 120', ['1 000 €', '200 €', '2']], ['short entree 90 stop 100 risque 1%', ['900 €']], ['j\'achète à 50 stop 48 je veux perdre 100 € max', ['2 500 €', '50 titres']],
  ['entree 330 stop 320 risque 100 € apple combien d\'actions', ['3 300 €', '12,5']], ['entrée 100 € stop 95 € risque 50 €', ['1 000 €', '10 titres']], ['risque 1 % stop 90', ['entrée 95']],
  // en pips : 20 pips sur 1,25, c'est 0,16 % ; un lot, c'est 100 000
  ['taille de lot risque 1% stop 20 pips eurusd', ['62 500 €', '0,63 lot']], ['50 pips sur l\'eurusd ça fait combien en euros', ['0,4 %', '4 €']],
  // ce que coûte un stop sur une somme placée
  ['acheter 500 € d\'apple stop 240 je risque combien', ['100 €', '20 %']], ['combien je perds si je place 2000 € avec un stop à 4 %', ['80 €']], ['combien placer pour 100 € de perte avec un stop à 5 %', ['2 000 €']],
  // dix pertes de suite : 1 − (1 − p)^10
  ['je risque 5 % par trade c\'est trop ?', ['40,1 %', '4 013 €', '9,6 %']], ['je risque 200 euros c\'est trop ?', ['2 %', '18,3 %', '1 829 €']], ['2% par trade c\'est bien ?', ['18,3 %']], ['risquer 1 % c\'est bien', ['9,6 %', '956 €']],
  // l'ampleur d'un mouvement : ici, des bougies toutes droites, qui ne font jamais 5 % en un jour
  ['apple a pris 5% c\'est beaucoup ?', ['jamais|0 jours', '5 %']], ['-3% sur le cac c\'est beaucoup ?', ['jamais|0 jours', '3 %']], ['5 % en un jour c\'est beaucoup ?', ['CAC 40', 'jamais|, 0']], ['+10% sur une action c\'est beaucoup ?', ['CAC 40', '10 %']],
  // un seul nom dans le compte, s'il perdait 20 %
  ['mettre 3000 € sur une action c\'est trop ?', ['30 %', '6 %', '600 €']], ['c\'est trop 500 € sur apple', ['5 %', '1 %', '100 €']], ['30% sur nvidia c\'est trop ?', ['6 %', '600 €']],
  // combien d'actions, combien cela coûte
  ['combien d\'actions nvidia avec 1200 euros', ['10']], ['combien coute 3 actions apple', ['720 €']], ['combien de bitcoin pour 400 €', ['0,01']], ['3 actions lvmh ca fait combien', ['1 200 €']],
  // un résultat, une hausse, une baisse
  ['acheté apple a 240 combien de gain', ['25 %']], ['acheté lvmh à 500 je suis à combien', ['20 %']], ['si apple monte de 10% je gagne combien avec 500 euros', ['50 €']], ['si le bitcoin baisse de 20% je perds combien avec 1000 euros', ['200 €']], ['si nvidia arrive a 180 avec 1000 € ca fait combien', ['20 %', '200 €']],
  // un pourcentage, un prix plus bas, une monnaie
  ['de 280 à 343 ça fait combien en %', ['22,5 %']], ['5% sous le prix d\'apple', ['285,00 $']], ['100 dollars en euros', ['80']], ['500 € en dollars', ['625']],
  // le temps, et ce qu'il fait d'un rythme
  ['7% par an pendant 20 ans', ['3,9']], ['2% par mois pendant 3 ans avec 1000 €', ['2 040 €']], ['combien de temps pour doubler avec 5% par an', ['1[45]']], ['100 euros par mois pendant 10 ans', ['12 000 €']], ['3% par mois c\'est bien ?', ['42,6 %']],
  // le levier
  ['marge 5000 levier 5', ['25 000 €', '20 %']],
];
for (const [q, veut] of JUSTES) for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau} : ${veut.join(', ')}`, veut.every((x) => new RegExp(`(?<![\\d,])(?:${x.replace(/([$.+()])/g, '\\$1')})(?!\\d|,\\d)`).test(r.t.replace(/(\d),00(?= €)/g, '$1'))), r.t); }

/* ---------- 4. une somme placée autrefois : le bon jour, le bon prix ---------- */
{ const S = serie('AAPL'), n = S.t.length - 1; for (const an of [2018, 2020, 2023]) { let i = 0; while (new Date(S.t[i]).getUTCFullYear() < an) i++; const v = 1000 * S.c[n] / S.c[i]; for (const niveau of [0, 1, 2]) { const r = await dit(`si j'avais mis 1000 € sur apple en ${an}`, niveau); voir(`1 000 € sur Apple en ${an}, niveau ${niveau}`, r.t.includes(nb(v)) || r.t.includes(nb(Math.round(v / 10) * 10)), `${r.t}   voulu ${nb(v)} €`); } } }
// la fiche déjà ouverte ne garde qu'une année : elle ne doit pas cacher les dix (moteur.js lit d'abord ce qui est là)
{ const S = serie('BTC-USD'); let i = 0; while (new Date(S.t[i]).getUTCFullYear() < 2019) i++; const v = 500 * S.c[S.c.length - 1] / S.c[i]; await dit('rsi bitcoin', 0); const r = await dit('si j\'avais mis 500 € dans le bitcoin en 2019', 0); voir('le bitcoin en 2019, après son RSI du jour', r.t.includes(nb(v)), `${r.t}   voulu ${nb(v)} €`); voir('et l’on ne dit pas ne pas connaître ses prix', !/ne connais ses prix que/.test(r.t), r.t); }
{ const r = await dit('si j\'avais mis 100 € sur apple en 1998', 0); voir('trop vieux : cela se dit, avec la première date connue', /connais ses prix que depuis|depuis/.test(r.t), r.t); }

/* ---------- 5. ni conseil, ni promesse ---------- */
for (const [q, veut] of [['7% par an pendant 20 ans', /rien ne garantit|jamais perdre|sans perte|hypothèse/i], ['si apple monte de 10% je gagne combien avec 500 euros', /pas une prévision/], ['si j\'avais mis 1000 € sur apple en 2020', /passé/]]) for (const niveau of [0, 1]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau} : la réserve`, veut.test(r.t), r.t); }
{ const r = await dit('levier max', 0); voir('le levier : ici, aucun à l’achat', /aucun/.test(r.t), r.t); }
for (const q of ['je peux acheter une demi action ?', 'est ce que je suis obligé d\'acheter une action entière']) { const r = await dit(q, 0); voir(`« ${q} » : la réponse va dans le bon sens`, (/obligé/.test(q) ? /^Non\./ : /^Oui\./).test(r.t), r.t); }

/* ---------- 6. en visite, avec des prix d'exemple ---------- */
{ N.reel.oui = false; const c = compte({ niveau: 0 }); N.reel.oui = false; c.vrai = false; for (const q of ['perdu 30 % combien pour remonter', '7% par an pendant 20 ans', 'combien d\'actions apple avec 1000 euros', '100 dollars en euros', 'si apple monte de 10% je gagne combien avec 500 euros', 'levier max']) { const r = await demander(c, q), t = net(r.dit); if (montre) console.log(`[visite] ${q}\n   ${t}`); voir(`visite, « ${q} »`, !SALE.test(t) && t.length > 20 && !/Je n’ai pas de réponse/.test(t), t); } }
console.log(ratees ? `${ratees} RATÉS sur ${bonnes + ratees}` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
