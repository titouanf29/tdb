// Les façons de dire que Nord comprend (tournures.js), et les demandes qui portent sur plusieurs actifs, un marché ou une date (demandes.js, demandes-prix.js). Le serveur est imité, chaque chiffre est refait ici. node essais/tournures.mjs [voir]
import { compte, demander, serveur, lu, N, JOUR } from './compte-vrai.mjs';
const montre = process.argv.includes('voir'), net = (t) => String(t).replace(/[\u00a0\u202f\u2060\u00ad]/g, (x) => (x === '\u2060' || x === '\u00ad' ? '' : ' ')); let bonnes = 0, ratees = 0;
const voir = (quoi, vrai, vu = '') => { if (vrai) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n      vu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } };
const nb = (v, d = 0) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/[\u00a0\u202f]/g, ' '), pc = (v, d = 1) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), d)} %`;

/* ---------- le serveur imité ---------- */
const FIN = { 'BTC-USD': 48000, 'ETH-USD': 3000, AAPL: 300, NVDA: 140, TSLA: 260, 'GC=F': 3600, 'MC.PA': 380, '^FCHI': 8400, '^GSPC': 6900, 'EURUSD=X': 1.08 }, SYM = { btc: 'BTC-USD', eth: 'ETH-USD', aapl: 'AAPL', nvda: 'NVDA', tsla: 'TSLA', or: 'GC=F', lvmh: 'MC.PA', cac: '^FCHI', sp500: '^GSPC', eurusd: 'EURUSD=X' }, SERIES = {};
const serie = (s) => {
  if (SERIES[s]) return SERIES[s]; const crypto = /-USD$/.test(s), t = []; for (let j = JOUR - 3660 * 864e5; j <= JOUR; j += 864e5) if (crypto || ![0, 6].includes(new Date(j).getUTCDay())) t.push(j);
  let g = [...s].reduce((h, x) => (h * 31 + x.charCodeAt(0)) >>> 0, 7), v = FIN[s] || 100; const alea = () => ((g = (g * 1664525 + 1013904223) >>> 0) / 2 ** 32 - .5), n = t.length, c = Array(n); for (let i = n - 1; i >= 0; i--) { c[i] = +v.toFixed(4); v /= 1 + alea() * .03 + .0003; }
  const o = c.map((x, i) => +((c[i - 1] ?? x) * (1 + alea() * .004)).toFixed(4)); if (s === 'MC.PA') o[n - 30] = +(c[n - 31] * .94).toFixed(4); // un grand trou, à un jour connu
  return (SERIES[s] = { t, o, h: c.map((x, i) => +(Math.max(x, o[i]) * (1 + Math.abs(alea()) * .012 + .001)).toFixed(4)), l: c.map((x, i) => +(Math.min(x, o[i]) * (1 - Math.abs(alea()) * .012 - .001)).toFixed(4)), c, v: c.map(() => Math.round(1e6 * (1 + alea()))), seances: [], jours: [], source: 'essai' });
};
const SIGNES = { AAPL: '++++++++-+0+', NVDA: '----0--0-0--', TSLA: '+-+-0+-0+-+-' };
Object.assign(serveur, {
  '/api/market/taux': { taux: { EUR: 1, USD: 1.2, GBP: .85, JPY: 170, CHF: .95 } }, '/api/market/series': (q) => ({ series: Object.fromEntries(q.get('symbols').split(',').map((s) => [s, serie(s)])) }),
  '/api/market/prices': (q) => ({ prices: Object.fromEntries(q.get('symbols').split(',').map((s) => { const S = serie(s), n = S.c.length - 1; return [s, { price: S.c[n], change: +((S.c[n] / S.c[n - 1] - 1) * 100).toFixed(2), jour: JOUR, heure: new Date().toISOString() }]; })) }),
  '/api/market/signes': (q) => ({ signes: Object.fromEntries(q.get('s').split(',').filter((s) => SIGNES[s]).map((s) => [s, SIGNES[s]])) }),
});
// les plus fortes variations : ce que le serveur rend, marché par marché
const LIGNE = (symbol, jour, x = {}) => ({ symbol, prix: FIN[symbol] || 100, jour, p5: jour * 2, p21: jour * 3, an: jour * 10, haut: 120, bas: 80, seance: JOUR, signes: SIGNES[symbol] || null, ...x }); let vide = false; const demandes = [];
serveur['/api/market/bouge'] = (q) => { demandes.push(q.toString()); if (vide) return { hausses: [], baisses: [], maj: new Date().toISOString() }; const m = q.get('mondes').split(','), H = [], B = []; if (m.includes('usa')) { H.push(LIGNE('NVDA', 4.2), LIGNE('AAPL', 1.6)); B.push(LIGNE('TSLA', -3.4)); } if (m.includes('europe')) { H.push(LIGNE('^FCHI', .4)); B.push(LIGNE('MC.PA', -2.1)); } if (m.includes('crypto')) { H.push(LIGNE('ETH-USD', 5.5)); B.push(LIGNE('BTC-USD', -1.2)); } const s = q.get('sur') || 'jour'; return { hausses: H.sort((a, b) => b[s] - a[s]), baisses: B.sort((a, b) => a[s] - b[s]), maj: new Date().toISOString() }; };
// l'agenda : une réunion de la Fed dans dix jours, une de la BCE dans vingt, l'inflation américaine après-demain
const dans = (j, h) => { const d = new Date(Date.now() + j * 864e5), k = d.toISOString().slice(0, 10); return new Date(`${k}T${h}:00Z`); }, EV = (x, j, h) => ({ ...x, importance: 'High', quand: dans(j, h).toISOString(), jour: 'mercredi', heure: new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' }).format(dans(j, h)) });
const FED = EV({ id: 1, titre: 'Décision de taux de la Fed', famille: 'FED_DECISION', pays: 'USD' }, 10, '19:00'), BCE = EV({ id: 2, titre: 'Décision de taux de la BCE', famille: 'BCE_DECISION', pays: 'EUR' }, 20, '13:15'), CPI = EV({ id: 3, titre: 'Inflation américaine (CPI)', titre_origine: 'CPI m/m', famille: null, pays: 'USD' }, 2, '13:30');
serveur['/api/macro/agenda'] = (q) => ({ evenements: +q.get('jours') > 7 ? [CPI, FED, BCE] : [CPI], statistiques_jusqu_au: dans(6, '12:00').toISOString().slice(0, 10) });
const DATE = (e) => new Date(e.quand).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Europe/Paris' }).replace(/(^| )1 (?=\D)/, '$11er '), HEURE = (e) => e.heure.replace(/^0/, '').replace(':', ' h ').replace(/ h 00$/, ' h');

// le même mouvement du jour, qu'il vienne du prix lu ou de la liste du marché
const JOURNEE = { nvda: 4.2, aapl: 1.6, tsla: -3.4, cac: .4, lvmh: -2.1, eth: 5.5, btc: -1.2 }, poser = () => { for (const [id, s] of Object.entries(SYM)) { const a = N.actif(id), S = serie(s); if (a) lu(id, { prix: S.c[S.c.length - 1], v: JOURNEE[id] ?? .1 }); } };
const SALE = /\u2014|\u2013|undefined|null\b|NaN|\[object|Infinity| {2}|(?:^|[.:;] )(?:Achetez|Vendez)\b|conseill/, RIEN = /Je n’ai pas (?:de|la) réponse|Hors sujet \?|Ce n’était pas votre question/;
const dit = async (q, niveau = 0, o = {}) => { const c = compte({ ...o, niveau }); poser(); const r = await demander(c, q), t = net(r.dit); voir(`« ${q} », niveau ${niveau} : une phrase propre`, !SALE.test(t) && !RIEN.test(t) && t.length < (niveau === 2 && /score/.test(q) ? 520 : 460) && r.liens.length < 4, t); if (montre) console.log(`[${niveau}] ${q}\n   ${t}\n   ${r.liens.join(' | ')}`); return { ...r, t }; };
/* ---------- 0. en visite, avant toute lecture : des exemples, et on le dit ---------- */
for (const niveau of [0, 1, 2]) { const c = compte({ niveau }); N.reel.oui = false; c.vrai = false; for (const a of N.ACTIFS) if (a.monde === 'crypto') a.unite = ' €'; for (const [q, veut] of [['plus fortes hausses us', /exemple/], ['plus fortes hausses de la semaine', /exemple/], ['prochaine reunion fed', /huit fois par an/], ['agenda economique', /Avec un compte/], ['pivot apple', /\$.*exemple\.$/], ['correlation apple nvidia', /[+−]\d,\d\d.*exemple\.$/], ['rsi le plus bas entre apple nvidia et tesla', /exemple\.$/], ['mon drawdown', /^Au[^]*(?!exemple)/], ['exporter mes trades', /Avec un compte/], ['les marchés aujourd\'hui', /exemple\.$/], ['comment va la bourse', /exemple\.$/]]) { const r = await demander(c, q), t = net(r.dit); if (montre) console.log(`[visite ${niveau}] ${q}\n   ${t}`); voir(`visite, « ${q} », niveau ${niveau}`, veut.test(t) && !SALE.test(t) && !r.liens.some((l) => / → \/(?!#)/.test(l)), [t, r.liens]); } }
N.reel.oui = false; N.entrerVrai();

/* ---------- 1. une autre façon de dire la même chose ---------- */
for (const [q, veut] of [
  ['ca veut dire quoi vendre a decouvert', /découvert/i], ['c\'est quoi vendre', /^Vendre, c’est/], ['tes qui toi en fait', /Nord/], ['faut avoir 18 ans ?', /18 ans/], ['passer un ordre ca coute combien', /frais/i], ['mode nuit', /clair|sombre|noir/i], ['reset mon compte', /Repartir de 10 000 €/], ['mes stats', /./],
  ['ouverture new york', /15 h 30/], ['apple a fait combien cette année', /Apple/], ['combien a perdu tesla en un an', /Tesla/], ['plus haut 52 semaines apple', /Apple/], ['il se passe quoi sur tesla', /Tesla/], ['tesla va monter demain ?', /ne (?:sai[ts]|le sai[ts])|personne|prédi/i], ['vol apple', /Apple/], ['vol c\'est quoi', /^Vol, c’est le volume.*volatilité/],
]) { const r = await dit(q); voir(`« ${q} »`, veut.test(r.t), r.t); }
// une seule faute dans un nom très connu
for (const [q, veut] of [['prix telsa', 'Tesla'], ['cours aple', 'Apple'], ['prix nvdia', 'Nvidia'], ['cours bitcion', 'bitcoin'], ['etherum prix', 'Ethereum']]) { const r = await dit(q); voir(`« ${q} » : ${veut}`, r.t.includes(veut) && /\d/.test(r.t), r.t); }
// un mot juste, lui, n'est jamais « corrigé » en un nom d'actif
for (const q of ['quelle est la marge', 'je suis perdu', 'merci beaucoup', 'comment marche la bourse']) { const r = await dit(q); voir(`« ${q} » ne devient pas un actif`, !/Tesla|Apple|Nvidia|Orange|Kering/.test(r.t), r.t); }

/* ---------- 2. les faits du site, qui ne doivent pas se contredire ---------- */
for (const [q, niveau, veut, jamais] of [
  ['je peux shorter tesla ici', 0, /^Oui, ici, avec votre argent fictif\..*Tesla/], ['on peut perdre plus que sa mise en short', 1, /Ici, elle s’arrête à la mise/], ['si la boite fait faillite je perds tout ?', 0, /^Oui\. .*zéro/], ['une action ca peut tomber a zero ?', 1, /^Oui\. .*zéro/], ['que se passe-t-il si une entreprise fait faillite', 0, /^Si l’entreprise/],
  ['j\'ai vendu par erreur', 0, /ne s’annule pas/], ['alerte sur le macd', 0, /se pose sur un prix/], ['bon score pour acheter ?', 0, /^Il ne dit ni d’acheter, ni de vendre\. Le score compte|Aucun score ne veut dire « bon »/], ['30% sur nvidia c\'est trop ?', 1, /un seul nom/], ['spread apple', 0, /aucun spread/], ['apple bouge de combien par jour', 0, /bouge d’environ [\d,]+ %/], ['c\'est normal que l\'or bouge autant ?', 1, /parcourt [\d,]+ % par jour/], ['ichimoku apple', 2, /n’est pas sur le site/], ['ordre limite', 0, /alerte/], ['exporter mes trades en csv', 1, /JSON, pas CSV/], ['je peux perdre pendant que je dors', 0, /^Oui/],
]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, veut.test(r.t) && !(jamais && jamais.test(r.t)), r.t); }

/* ---------- 3. la prochaine date ---------- */
for (const niveau of [0, 1, 2]) {
  for (const [q, e] of [['prochaine reunion fed', FED], ['quand est la prochaine decision de la bce', BCE], ['date cpi', CPI]]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau} : ${DATE(e)}, ${HEURE(e)}`, r.t.includes(DATE(e)) && r.t.includes(HEURE(e)), r.t); }
  { const r = await dit('agenda economique', niveau); voir(`l’agenda, niveau ${niveau}`, r.t.includes(DATE(CPI)) && r.liens.some((l) => l.endsWith('/macro')), [r.t, r.liens]); }
}

/* ---------- 4. les plus fortes hausses, les plus fortes baisses ---------- */
for (const niveau of [0, 1, 2]) {
  const haut = await dit('plus fortes hausses us', niveau), bas = await dit('quelles actions baissent le plus aux etats-unis', niveau), sem = await dit('top crypto semaine', niveau);
  voir(`hausses à New York, niveau ${niveau}`, /Nvidia \(\+4,2 %\).*Apple \(\+1,6 %\)/.test(haut.t) && !/Tesla/.test(haut.t) && haut.liens[0] === 'Voir Nvidia → #/actif/nvda', [haut.t, haut.liens]); voir(`baisses, niveau ${niveau}`, /Tesla \(−3,4 %\)/.test(bas.t) && !/Nvidia/.test(bas.t), bas.t); voir(`la crypto sur une semaine, niveau ${niveau}`, /en une semaine/.test(sem.t) && /Ethereum \(\+11,0 %\)/.test(sem.t) && /bitcoin \(−2,4 %\)/.test(sem.t), sem.t);
  if (niveau < 2) voir(`et cela ne promet rien, niveau ${niveau}`, /ne dit pas la suite|pas ce qui bougera/.test(haut.t) && /baisse/.test(bas.t.replace(/baisses/, '')) === (niveau === 0), [haut.t, bas.t]);
}
{ const r = await dit('plus fortes hausses cac 40', 0); voir('à Paris, des actions de Paris, et pas l’indice', /^Personne à Paris parmi les plus fortes hausses d’Europe, aujourd’hui\.$/.test(r.t) && !/Nvidia|\+0,4/.test(r.t), r.t); { const b = await dit('plus fortes baisses cac 40', 0); voir('et les baisses de Paris', /Les plus fortes baisses à Paris, aujourd’hui : LVMH \(−2,1 %\)/.test(b.t), b.t); } voir('la durée part bien au serveur', demandes.some((d) => /sur=p5/.test(d)) && demandes.some((d) => !/sur=/.test(d)), demandes); }
for (const q of ['quelle action va monter le plus demain', 'pourquoi nvidia monte']) { const r = await dit(q); voir(`« ${q} » n’est pas un classement`, !/Les plus fortes hausses/.test(r.t), r.t); }

/* ---------- 5. un point pivot, un trou, deux prix ensemble ---------- */
const px = (id, v) => net(`${nb(v, N.actif(id).dec)}${N.actif(id).unite}`), jourDit = (t) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(t).replace(/^1 (?=\D)/, '1er ');
for (const [id, nom] of [['aapl', 'apple'], ['btc', 'btc']]) {
  const S = serie(SYM[id]), P = [S.c.length - 1, S.c.length - 2].map((k) => (S.h[k] + S.l[k] + S.c[k]) / 3); for (const niveau of [0, 1, 2]) { const r = await dit(`pivot ${nom}`, niveau); voir(`le pivot : ${nom}, niveau ${niveau}`, P.some((v) => r.t.includes(px(id, v))), `${r.t}   voulu ${P.map((v) => px(id, v)).join(' ou ')}`); }
}
{ const S = serie('MC.PA'), i = S.c.length - 30, g = (S.o[i] / S.c[i - 1] - 1) * 100; for (const niveau of [0, 1, 2]) { const r = await dit('gap lvmh', niveau); voir(`le plus grand trou de LVMH, niveau ${niveau}`, r.t.includes(pc(g)) && r.t.includes(jourDit(S.t[i])), `${r.t}   voulu ${pc(g)}, ${jourDit(S.t[i])}`); } const r = await dit('gap bitcoin', 0); voir('le bitcoin ne ferme jamais', /ne ferme jamais/.test(r.t), r.t); }
{ const corr = (a, b) => { const A = serie(a), B = serie(b), M = new Map(B.t.map((t, i) => [t, B.c[i]])), k = A.t.map((t, i) => [t, A.c[i]]).filter(([t]) => M.has(t)), un = (l) => { const x = l.slice(-91), ra = x.slice(1).map((v, i) => v[1] / x[i][1] - 1), rb = x.slice(1).map((v, i) => M.get(v[0]) / M.get(x[i][0]) - 1), m = (z) => z.reduce((s, v) => s + v, 0) / z.length, ma = m(ra), mb = m(rb); return ra.reduce((s, v, i) => s + (v - ma) * (rb[i] - mb), 0) / Math.sqrt(ra.reduce((s, v) => s + (v - ma) ** 2, 0) * rb.reduce((s, v) => s + (v - mb) ** 2, 0)); }; return [un(k), un(k.slice(0, -1))]; }, R = corr('AAPL', 'NVDA').map((v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 2)}`); for (const niveau of [0, 1, 2]) { const r = await dit('correlation apple nvidia', niveau); voir(`Apple et Nvidia ensemble, niveau ${niveau}`, R.some((v) => r.t.includes(v)), `${r.t}   voulu ${R.join(' ou ')}`); } }

/* ---------- 6. le même chiffre pour plusieurs, et lequel a fait mieux ---------- */
{ const rsi = (s) => { const c = serie(s).c; let g = 0, b = 0; for (let i = 1; i <= 14; i++) { const d = c[i] - c[i - 1]; if (d > 0) g += d; else b -= d; } g /= 14; b /= 14; for (let i = 15; i < c.length; i++) { const d = c[i] - c[i - 1]; g = (g * 13 + Math.max(d, 0)) / 14; b = (b * 13 + Math.max(-d, 0)) / 14; } return 100 - 100 / (1 + g / b); }, L = [['Apple', rsi('AAPL')], ['Nvidia', rsi('NVDA')], ['Tesla', rsi('TSLA')]].sort((a, b) => a[1] - b[1]); for (const niveau of [0, 1, 2]) { const r = await dit('rsi le plus bas entre apple nvidia et tesla', niveau); voir(`le RSI le plus bas des trois, niveau ${niveau}`, r.t.startsWith(`Le RSI le plus bas : ${L[0][0]}, ${nb(L[0][1])}.`) && L.every(([n, v]) => r.t.includes(n) && r.t.includes(nb(v))), `${r.t}   voulu ${JSON.stringify(L)}`); } }
{ const depuis = (s, ans) => { const S = serie(s), n = S.c.length - 1, d = new Date(S.t[n]), but = Date.UTC(d.getUTCFullYear() - ans, d.getUTCMonth(), d.getUTCDate()); let i = n; while (S.t[i] > but) i--; return (S.c[n] / S.c[i] - 1) * 100; }, court = (v) => pc(v, Math.abs(v) >= 200 ? 0 : 1); for (const [q, ans, a, b] of [['apple ou nvidia le mieux sur un an', 1, ['Apple', 'AAPL'], ['Nvidia', 'NVDA']], ['bitcoin contre or sur 5 ans', 5, ['bitcoin', 'BTC-USD'], ['or', 'GC=F']]]) for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau), va = depuis(a[1], ans), vb = depuis(b[1], ans), m = va > vb ? a : b; voir(`« ${q} », niveau ${niveau}`, r.t.includes(court(va)) && r.t.includes(court(vb)) && r.t.indexOf(m[0]) >= 0 && r.t.indexOf(court(Math.max(va, vb))) < r.t.indexOf(court(Math.min(va, vb))), `${r.t}   voulu ${court(va)} et ${court(vb)}`); } }

/* ---------- 7. ce qui fait un score ---------- */
for (const niveau of [0, 1, 2]) { const r = await dit('pourquoi le score d\'apple est si haut', niveau); voir(`le score d’Apple et ses raisons, niveau ${niveau}`, /^Le score d’Apple : \d+/.test(r.t) && /moyennes de 20, 50 et 200 jours/.test(r.t), r.t); }

/* ---------- 8. son stop, son recul ---------- */
for (const niveau of [0, 1, 2]) { const r = await dit('ou mettre mon stop sur apple', niveau), m = r.t.match(/(?:à|dans l’ordre :) (\d+(?:,\d)?) %, soit (\d+,\d\d) \$/), p = N.actif('aapl').prix; voir(`le stop proposé, niveau ${niveau}`, m && Math.abs(+m[2].replace(',', '.') - p * (1 - +m[1].replace(',', '.') / 100)) < .02, r.t); voir(`il mène à l’ordre, niveau ${niveau}`, r.liens[0] === 'Préparer l’ordre → #/actif/aapl/ordre', r.liens); }
serveur['/api/espace/valeur'] = () => ({ points: [10000, 10200, 10400, 9880, 10100, 10250].map((v, i) => ({ j: new Date(JOUR - (6 - i) * 864e5).toISOString().slice(0, 10), v })), sans_cours: [] });
for (const niveau of [0, 1, 2]) { const r = await dit('mon drawdown', niveau, { lignes: [['aapl', 1000, 300, 300, 1]] }); voir(`le plus gros recul du compte, niveau ${niveau}`, r.t.includes(pc((9880 / 10400 - 1) * 100)), r.t); }
{ const r = await dit('mon drawdown', 0); voir('rien acheté, rien perdu', /^Aucun recul/.test(r.t), r.t); }

/* ---------- 9. une alerte sur un indicateur : le prix qui y mène ---------- */
for (const [q, veut] of [['alerte rsi btc 30', /\$/], ['alerte macd or', /se pose sur un prix/]]) { const r = await dit(q, 1); voir(`« ${q} »`, veut.test(r.t) && !/30 000/.test(r.t), r.t); }

/* ---------- 10. rien n'arrive : on le dit, sans chiffre inventé ---------- */
{ vide = true; const r = await dit('plus fortes hausses devises', 0); voir('une liste vide ne fait pas un marché en baisse', /n’arrivent pas en ce moment/.test(r.t) && !/Rien ne monte/.test(r.t), r.t); vide = false; }
// l'heure où trader, et le retard d'un prix : le nom d'un actif ne change pas la question
for (const niveau of [0, 1, 2]) {
  for (const q of ['à quel moment trader le cac 40 ?', 'quelle est la meilleure heure pour trader le dax ?', 'quel moment pour scalper le nasdaq']) { const { t } = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, /^Il n’y a pas d’heure magique\./.test(t), t); }
  for (const [q, veut] of [['le prix de lvmh est en direct ?', /LVMH est vrai, et il arrive avec 15 minutes de retard au plus/], ['combien de retard a le prix de l’or ?', /l’or est vrai, et il arrive avec 30 minutes de retard au plus/], ['le cours du bitcoin est en temps réel ?', /bitcoin est vrai, et il arrive en direct/]]) { const { t } = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, veut.test(t), t); }
}
console.log(ratees ? `${ratees} RATÉS sur ${bonnes + ratees}` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
