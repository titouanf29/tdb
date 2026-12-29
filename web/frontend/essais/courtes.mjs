// « RSI Apple », « record du bitcoin », « solde », « cacao » : les demandes en deux mots. Nord rend le bon chiffre, dans le ton de chacun, avec un petit dessin juste ; et ce qui n'en est pas une garde son chemin. Sans navigateur. Usage : node courtes.mjs [voir]
import { N, serveur, compte, demander, lu, JOUR } from './compte-vrai.mjs';
import { readFileSync, readdirSync } from 'node:fs';
const montre = process.argv[2] === 'voir', net = (t) => String(t).replace(/<[^>]+>/g, ' ').replace(/[\u00a0\u202f\u2060]/g, ' ').replace(/\s+/g, ' ').trim(); let bons = 0, rates = 0;
const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { rates++; if (rates < 40) console.log(`RATÉ  ${quoi}\n      vu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } };
const nb = (v, d = 2) => net(v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }));

/* ---------- 1. ce que l'on comprend ---------- */
// demande → ce que l'on veut, l'actif, le chiffre, le côté ou la durée
const COMPRIS = `RSI Apple|chiffre aapl rsi
rsi d'apple ?|chiffre aapl rsi
apple est suracheté ?|chiffre aapl rsi
macd de l'or|chiffre or macd
MM200 Apple|chiffre aapl m200
moyenne mobile 200 jours bitcoin|chiffre btc m200
moyenne mobile Apple|chiffre aapl moyennes
moyenne 100 jours apple|chiffre aapl moyennes
croix dorée bitcoin|chiffre btc croise
bollinger bitcoin|chiffre btc bandes
stochastique nvidia|chiffre nvda sto
adx tesla|chiffre tsla adx
volume apple|chiffre aapl vol
volatilité tesla|chiffre tsla hv
atr de nvidia|chiffre nvda atr
force relative apple|chiffre aapl force
support de l'or|chiffre or niveaux bas
résistance apple|chiffre aapl niveaux haut
supports et résistances de lvmh|chiffre lvmh niveaux
niveaux clés du bitcoin|chiffre btc niveaux
fibonacci apple|chiffre aapl fibo
niveaux de fibonacci de l'or|chiffre or fibo
le plus haut d'Apple|chiffre aapl haut
plus bas de nvidia sur un an|chiffre nvda bas
plus haut du jour apple|chiffre aapl seance
clôture d'hier apple|chiffre aapl seance
record du bitcoin|chiffre btc record haut
plus bas historique de l'or|chiffre or record bas
sommets et creux du cac 40|chiffre cac sommets
performance apple|chiffre aapl perf
performance de l'or cette année|chiffre or perf jan
apple cette année|chiffre aapl perf jan
bitcoin sur 5 ans|chiffre btc perf c
apple 6 mois|chiffre aapl perf e
argent rsi|chiffre argent rsi
haut et bas d'apple|haut aapl
apple 52 semaines|haut aapl
capitalisation apple|comptes aapl vaut
dette lvmh|comptes lvmh dette
marge nette nvidia|comptes nvda marge
bêta tesla|comptes tsla beta
que fait nvidia|activite nvda
dans quel secteur est lvmh ?|activite lvmh
c'est quoi le bitcoin|activite btc
qu'est-ce que l'or|activite or
apple en euros|euros aapl
combien vaut nvidia en euros|euros nvda
score apple|avis aapl
actu tesla|nouvelles tsla
frais apple|frais aapl
taxe lvmh|frais lvmh
combien de taxe quand j'achète du lvmh|frais lvmh
quels frais pour 1 000 € de bitcoin|frais btc
rsi eur/usd|chiffre eurusd rsi
RSI EUR / USD|chiffre eurusd rsi
macd btc/usd|chiffre btc macd
score usd/jpy|avis usdjpy
actu eth/usdt|nouvelles eth`;
for (const l of COMPRIS.split('\n')) { const [q, veut] = l.split('|'), d = N.court(q), vu = d ? [d.quoi, d.a.id, d.cle, d.cote || d.duree].filter(Boolean).join(' ') : 'rien'; voir(`il comprend « ${q} »`, vu === veut, `${vu}, voulu ${veut}`); }
// ce qui leur ressemble, et qui parle d'autre chose
const FAUX_AMIS = `Tesla bat son record de ventes|support Binance|marge bitcoin|Apple dans 5 ans|acheter pour 5 ans|un max de bitcoin|c'est quoi un gap|c'est quoi l'argent|c'est quoi le total|c'est quoi BTC|c'est quoi le wti|c'est quoi un support|dollar en euros|le volume de ma perceuse|quel est le niveau de la mer|je veux un prêt à 5 %|la moyenne de ma classe|mon record personnel|pourquoi le RSI d'Apple baisse|comment lire le RSI d'Apple|alerte apple 200|stop apple 180|acheter apple|vendre tesla|apple ou nvidia`;
for (const q of FAUX_AMIS.split('|')) { const d = N.court(q); voir(`« ${q} » suit son chemin`, !d, d && `${d.quoi} ${d.cle || ''} ${d.a?.id}`); }
for (const [q, id] of [['et Nvidia ?', 'nvda'], ['et pour l’or', 'or'], ['pareil pour lvmh', 'lvmh'], ['et celui de tesla ?', 'tsla'], ['et après ?', ''], ['et si je vends ?', ''], ['nvidia', '']]) voir(`« ${q} » : ${id || 'rien'}`, (N.pareil(q)?.id || '') === id, N.pareil(q)?.id);

/* ---------- 2. ce que l'on dit ---------- */
const FAUX = /undefined|\bnull\b|NaN|depuis 0 |Infinity|\[object|\u2014|\u2013| {2}|\.\.|, ,|: \.|\( ?\)/, CONSEIL = /\b((?<!vous )achetez|(?<!vous )vendez|il faut (?:acheter|vendre)|opportunité|à coup sûr|garanti\w*|(?<!pas dire qu’(?:il|elle) )va (?:monter|baisser)|prix cible|profitez)\b/i, dites = new Set();
const tenir = (ou, r) => { const t = net(r.dit); dites.add(t); voir(`${ou} : la phrase tient debout`, !FAUX.test(t) && /[.?»:]$/.test(t) && /^[A-ZÀ-Ý0-9+−«]/.test(t), t); voir(`${ou} : elle ne conseille rien`, !CONSEIL.test(t), t); voir(`${ou} : elle reste courte`, t.length <= 390, `${t.length} signes : ${t}`); voir(`${ou} : des liens qui mènent quelque part`, (r.liens || []).every((l) => /\S → (?:#\/|\/|\(\) =>|\(c\) =>|.*=>)/.test(l) && !/undefined|null/.test(l)), r.liens); return t; };
// le dessin : tout y est un nombre, rien ne sort de la toile, et deux noms ne se couvrent pas
const TRAITS = new Set(); function dessine(ou, q) {
  const { d, x, nom } = q; for (const [k] of d?.cles || []) TRAITS.add(k === 'nappe' ? 'ex-nappe' : k); for (const y of [...(d?.courbes || []), ...(d?.traits || [])]) TRAITS.add(y.cl); if (!d) { voir(`${ou} : un dessin, ou une comparaison`, !!q.face?.l?.length, nom); return; } const T = d.T || x.S, fin = d.a ?? T.n - 1; voir(`${ou} : il montre des jours que l’on connaît`, d.de >= 0 && d.de < fin && fin < T.n, `${d.de} à ${fin} sur ${T.n}`);
  for (const L of [280, 560]) {
    const svg = N.dessin(d, x, L, nom); voir(`${ou} : que des nombres`, !/NaN|undefined|null|Infinity/.test(svg), svg.match(/.{30}(?:NaN|undefined|null|Infinity).{20}/)?.[0]);
    const mots = [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" text-anchor="(\w+)"[^>]*>([^<]+)</g)].map(([, px, py, ou2, t]) => { const l = net(t).length * 7.2, g = ou2 === 'end' ? +px - l : ou2 === 'middle' ? +px - l / 2 : +px; return { t: net(t), g, d: g + l, y: +py }; });
    voir(`${ou} : les noms tiennent dans la toile, à ${L}`, mots.every((m) => m.g > -4 && m.d < L + 6 && m.y > 8 && m.y < 215), mots.filter((m) => !(m.g > -4 && m.d < L + 6 && m.y > 8 && m.y < 215))); for (let i = 0; i < mots.length; i++) for (let j = 0; j < i; j++) voir(`${ou} : deux noms côte à côte, à ${L}`, Math.abs(mots[i].y - mots[j].y) >= 11 || mots[i].d < mots[j].g || mots[j].d < mots[i].g, `${mots[j].t} et ${mots[i].t}`);
  }
}

// a. en visite : des prix d'exemple, et on le dit
const visite = (niveau) => { const c = compte({ niveau }); N.reel.oui = false; c.vrai = false; for (const a of N.ACTIFS) if (a.monde === 'crypto') a.unite = ' €'; return c; }, EXEMPLE = ['rsi', 'macd', 'mm200', 'moyenne mobile', 'bollinger', 'stochastique', 'adx', 'atr', 'volatilité', 'volume', 'support et résistance', 'fibonacci', 'plus haut', 'plus bas', 'record', 'performance', 'croix dorée', 'sommets et creux', 'haut du jour'];
for (const id of ['btc', 'or', 'aapl', 'lvmh', 'cac', 'eurusd']) for (const mot of EXEMPLE) for (const niveau of [0, 1, 2]) { const q = `${mot} ${N.actif(id).n}`, ou = `visite, ${q}, niveau ${niveau}`, r = await demander(visite(niveau), q), t = tenir(ou, r); if (montre) console.log(ou, '\n  ', t); voir(`${ou} : un chiffre`, r.quoi === 'chiffre', r.quoi); if (r.chiffre) { voir(`${ou} : des prix d’exemple, et c’est dit`, /Ce sont des prix d’exemple\.$/.test(t), t); dessine(ou, r.chiffre); } else voir(`${ou} : sans dessin, seulement pour un volume qui n’existe pas`, mot === 'volume' && /cac|eurusd/.test(id), t); }
for (const niveau of [0, 1, 2]) { const de = async (q) => tenir(`visite, ${q}, niveau ${niveau}`, await demander(visite(niveau), q)); voir('visite : les comptes n’y sont pas, et on le dit', /Les comptes des entreprises manquent aux exemples/.test(await de('dette apple'))); voir('visite : ce qui manque se dit', /^Le cacao n’est pas parmi les actifs d’exemple\. En matières premières, il y a l’or/.test(await de('prix du cacao')) && !/cuivre/.test(await de('cacao'))); voir('visite : un nom absent aussi', /^OpenAI n’est pas parmi les actifs d’exemple\.$/.test(await de('action openai'))); voir('visite : pas de liste de ventes', /vente/.test(await de('mes ventes'))); }

// b. un vrai compte : en entrant, la page oublie les exemples (entrerVrai). Des bougies fabriquées, dont on connaît chaque extrême, et chaque chiffre refait ici
serveur['/api/market/taux'] = { taux: { EUR: 1, USD: 1.2, GBP: .85, JPY: 170, CHF: .95 } }; N.reel.oui = false; N.entrerVrai(); const RANGS = {}, serie = (s) => {
  if (RANGS[s]) return RANGS[s]; const crypto = /-USD$/.test(s), base = { 'BTC-USD': 48000, AAPL: 300, NVDA: 140, 'GC=F': 3600, 'MC.PA': 380, '^FCHI': 8400, 'EURUSD=X': 1.08, TSLA: 260, '^GSPC': 6900 }[s] || 100, t = []; for (let j = JOUR - 3660 * 864e5; j <= JOUR; j += 864e5) if (crypto || ![0, 6].includes(new Date(j).getUTCDay())) t.push(j);
  let g = [...s].reduce((h, x) => (h * 31 + x.charCodeAt(0)) >>> 0, 7), v = base; const hasard = () => ((g = (g * 1664525 + 1013904223) >>> 0) / 2 ** 32 - .5), n = t.length, c = Array(n); for (let i = n - 1; i >= 0; i--) { c[i] = +v.toFixed(4); v /= 1 + hasard() * .03 + .0002; }
  const o = c.map((x, i) => +((c[i - 1] ?? x) * (1 + hasard() * .004)).toFixed(4)), h = c.map((x, i) => +(Math.max(x, o[i]) * (1 + Math.abs(hasard()) * .012)).toFixed(4)), l = c.map((x, i) => +(Math.min(x, o[i]) * (1 - Math.abs(hasard()) * .012)).toFixed(4)), vol = c.map(() => Math.round(1e6 * (1 + hasard())));
  const an = c.slice(-240), M = Math.max(...h.slice(-400)), m = Math.min(...l.slice(-400)), H = Math.max(...h), B = Math.min(...l); h[n - 90] = +(M * 1.05).toFixed(4); l[n - 170] = +(m * .95).toFixed(4); h[n - 900] = +(H * 1.3).toFixed(4); l[n - 1900] = +(B * .7).toFixed(4); // les extrêmes, à des jours connus
  return (RANGS[s] = { t, o, h, l, c, v: vol, seances: [], jours: [], source: 'essai', an });
}, SYM = { btc: 'BTC-USD', aapl: 'AAPL', nvda: 'NVDA', or: 'GC=F', lvmh: 'MC.PA', cac: '^FCHI', eurusd: 'EURUSD=X', tsla: 'TSLA' };
serveur['/api/market/series'] = (q) => ({ series: Object.fromEntries(q.get('symbols').split(',').map((s) => [s, serie(s)])) });
serveur['/api/market/prices'] = (q) => ({ prices: Object.fromEntries(q.get('symbols').split(',').map((s) => { const S = serie(s), n = S.c.length - 1; return [s, { price: S.c[n], change: +((S.c[n] / S.c[n - 1] - 1) * 100).toFixed(2), jour: JOUR, heure: new Date().toISOString() }]; })) });
const DOSSIER = { echelle: 1, prix: 300, en_cours: false, agitation: null, horizons: {}, rendez_vous: [], attend: [], entreprise: { vaut: 5006772666368, devise: 'USD', ventes: null, benefice: null, per: 38.4, marge: 27.6, roe: 141.2, dette_sur_fonds: 84, prix_sur_fonds: 44.7, dividende: .31, beta: 1.07 }, annee: { haut: 360.83, bas: 243.42, entiere: true }, niveaux: [{ prix: 312.4, touches: 3, hauts: 3, ecart: 4.1, jours: 2.4, cote: 'dessus' }, { prix: 288.2, touches: 4, hauts: 0, ecart: -3.9, jours: 2.2, cote: 'dessous' }], force: { repere: { symbol: '^GSPC', nom: 'S&P 500' }, semaine: { lui: 1, autre: 2, ecart: -1 }, mois: { lui: 3, autre: 2, ecart: 1 }, trois_mois: { lui: 8, autre: 2.5, ecart: 5.5 }, an: { lui: 20, autre: 12, ecart: 8 } } };
for (const s of ['AAPL', 'NVDA']) serveur['/api/market/fiche/' + s] = DOSSIER; serveur['/api/market/fiche/MC.PA'] = { ...DOSSIER, entreprise: { ...DOSSIER.entreprise, devise: 'EUR', vaut: 1.9e11, dette_sur_fonds: null } };
const poser = () => { for (const [id, s] of Object.entries(SYM)) { const S = serie(s), n = S.c.length - 1; lu(id, { prix: S.c[n], v: (S.c[n] / S.c[n - 1] - 1) * 100 }); } }, dit = async (q, niveau, o = {}) => { const c = compte({ ...o, niveau }); poser(); const r = await demander(c, q); r.t = tenir(`${q}, niveau ${niveau}`, r); if (montre) console.log(`[${niveau}] ${q}\n   ${r.t}`); return r; };
const dernierAvant = (S, mois) => { const d = new Date(S.t[S.t.length - 1]), y = d.getUTCFullYear(), m = d.getUTCMonth() - mois, but = Date.UTC(y, m, Math.min(d.getUTCDate(), new Date(Date.UTC(y, m + 1, 0)).getUTCDate())); let i = S.t.length - 1; while (S.t[i] > but) i--; return i; };
for (const [id, s] of Object.entries(SYM)) {
  const S = serie(s), n = S.c.length, p = S.c[n - 1], a = N.actif(id), moyenne = (k) => S.c.slice(-k).reduce((x, y) => x + y, 0) / k; compte({}); poser(); const px = (v) => net(nb(v, a.dec) + a.unite), dans = async (q, veut) => { for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau); voir(`${q}, niveau ${niveau} : le bon chiffre`, veut.every((x) => (Array.isArray(x) ? x[niveau] === null || r.t.includes(x[niveau]) : r.t.includes(x))), `${r.t}   voulu : ${JSON.stringify(veut)}`); if (r.chiffre) dessine(`${q}, niveau ${niveau}`, r.chiffre); else voir(`${q}, niveau ${niveau} : son dessin`, false, r.t); } };
  await dans(`plus haut ${a.n}`, [px(S.h[n - 90])]); await dans(`plus bas ${a.n}`, [px(S.l[n - 170])]); await dans(`record ${a.n}`, [px(S.h[n - 900])]); await dans(`plus bas historique ${a.n}`, [px(S.l[n - 1900])]);
  await dans(`mm200 ${a.n}`, [px(moyenne(200))]); await dans(`mm50 ${a.n}`, [px(moyenne(50))]); await dans(`moyennes mobiles ${a.n}`, [[px(moyenne(200)), null, px(moyenne(50))]]);
  { const i = dernierAvant(S, 12), v = (p / S.c[i] - 1) * 100; await dans(`${a.n} 1 an`, [px(S.c[i]), px(p), nb(Math.abs(v), 1)]); } { const i = dernierAvant(S, 60), v = (p / S.c[i] - 1) * 100; await dans(`performance ${a.n} 5 ans`, [px(S.c[i]), v >= 200 ? [nb(1 + v / 100, 1), nb(1 + v / 100, 1), nb(v, 1)] : nb(Math.abs(v), 1)]); }
  { const y = new Date(S.t[n - 1]).getUTCFullYear(); let i = n - 1; while (new Date(S.t[i]).getUTCFullYear() === y) i--; await dans(`${a.n} cette année`, [px(S.c[i]), nb(Math.abs(p / S.c[i] - 1) * 100, 1)]); }
  await dans(`séance du jour ${a.n}`.replace('séance', 'haut'), [px(S.o[n - 1]), px(Math.max(S.h[n - 1], p)), px(Math.min(S.l[n - 1], p)), ...(/-USD$/.test(s) ? [[null, null, px(S.c[n - 2])]] : [px(S.c[n - 2])])]);
  { const w = Math.abs(p / S.o[n - 1] - 1) * 100; await dans(`cours d'ouverture ${a.n}`, [px(S.o[n - 1]), px(p), [w < .05 ? null : nb(w, 1), w < .05 ? null : nb(w, 1), nb(w, 2)]]); } await dans(`clôture d'hier ${a.n}`, [px(S.c[n - 2]), px(p)]);
  { let g = 0, b = 0; for (let i = 1; i <= 14; i++) { const d = S.c[i] - S.c[i - 1]; if (d > 0) g += d; else b -= d; } g /= 14; b /= 14; for (let i = 15; i < n; i++) { const d = S.c[i] - S.c[i - 1]; g = (g * 13 + Math.max(d, 0)) / 14; b = (b * 13 + Math.max(-d, 0)) / 14; } await dans(`rsi ${a.n}`, [nb(100 - 100 / (1 + g / b), 0)]); }
  { const B = S.c.slice(-20), m = moyenne(20), e = Math.sqrt(B.reduce((x, y) => x + (y - m) ** 2, 0) / 20); await dans(`bollinger ${a.n}`, [px(m - 2 * e), px(m + 2 * e)]); }
  { const r = await dit(`fibonacci ${a.n}`, 2), m = r.t.match(/, (montée|baisse) du .+? \((.+?)\) au .+? \((.+?)\) : 38,2 % à (.+?), 50 % à (.+?), 61,8 % à (.+?)\. /); const lire = (t) => +t.replace(/[^\d,]/g, '').replace(',', '.'), [A, B, x, y, z] = m ? m.slice(2).map(lire) : []; voir(`fibonacci ${a.n} : les trois niveaux partagent le mouvement`, m && (B > A) === (m[1] === 'montée') && [[x, .382], [y, .5], [z, .618]].every(([v, k]) => Math.abs(v - (B - (B - A) * k)) < Math.abs(B - A) * .002 + 10 ** -a.dec), r.t); dessine(`fibonacci ${a.n}`, r.chiffre); }
}
// son analyse : niveaux, force, comptes
for (const [q, ...veut] of [['support apple', /s’est arrêtée quatre fois vers 288,20 \$/, /288,20 \$, 3,9 % plus bas : c’est son support le plus proche/, /^Support d’Apple : 288,20 \$ \(4 touches, 3,9 % dessous\)\.$/], ['résistance apple', /a calé trois fois vers 312,40 \$/, /312,40 \$, 4,1 % plus haut/, /^Résistance d’Apple : 312,40 \$ \(3 touches, 4,1 % au-dessus\)\.$/], ['force relative apple', /S&P 500/, /5,5 points/, /\+5,5/],
  ['capitalisation apple', /5 007 milliards de dollars/, /5 007 Md \$/, /^Capitalisation d’Apple : 5 007 Md \$\.$/], ['dette apple', /84/, /84/, /^Dette d’Apple : 84 % des fonds propres\.$/], ['dette lvmh', /^Je n’ai pas ce chiffre pour LVMH\.$/, /^Je n’ai pas ce chiffre pour LVMH\.$/, /^Je n’ai pas ce chiffre pour LVMH\.$/], ['marge apple', /il lui en reste 28/, /il lui en reste 28/, /27,6 %/], ['beta apple', /1,1 %/, /1,1 %/, /1,07/], ['dette bitcoin', /./, /./, /./], ['capitalisation bitcoin', /^Je n’ai pas la capitalisation du bitcoin/, /multiplié par toutes les pièces/, /./],
  ['que fait nvidia', /^Nvidia, c’est une action américaine\. Son métier : les puces/, /Son métier/, /^Nvidia, une action américaine : les puces/], ['c’est quoi le bitcoin', /^Le bitcoin, c’est une crypto : une monnaie numérique\. Il n’y en aura jamais plus de 21 millions\./, /./, /./], ['c’est quoi ethereum', /^Ethereum, c’est une crypto/, /./, /./], ['c’est quoi btc', /^BTC, c’est le nom court du bitcoin\./, /^BTC, c’est le nom court/, /^BTC, c’est le nom court/], ['aapl c’est quoi', /^AAPL, c’est le nom court d’Apple en Bourse/, /^AAPL/, /^AAPL/], ['c’est quoi le solde disponible', /^Disponible\./, /^Disponible\./, /^Disponible\./], ['c’est quoi le cac 40', /^CAC 40, c’est l’indice de la Bourse de Paris/, /./, /./],
  ['apple en euros', /^Apple vaut 300,00 \$, soit environ 250,00 € au taux du moment\. Quand vous achetez ici, la conversion se fait toute seule\.$/, /250,00 €/, /, soit 250,00 € au taux du moment\.$/], ['lvmh en euros', /est déjà en euros/, /./, /./], ['cac 40 en euros', /se compte en points, pas en euros/, /./, /./]]) for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau); voir(`${q}, niveau ${niveau}`, veut[niveau].test(r.t), r.t); }
for (const [q, n] of [['c’est quoi l’or', 5], ['c’est quoi le dollar', 17], ['c’est quoi le bitcoin', 2]]) { const r = await dit(q, 0); voir(`${q} : la leçon ${n}`, r.liens.some((l) => l.endsWith(`#/lecon/${n}`)), r.liens); }
// « et Nvidia ? » : la même demande, pour un autre. Elle s'oublie dès que l'on parle d'autre chose
{ const c = compte({ niveau: 1 }); poser(); const de = async (q) => { const r = await demander(c, q); return `${r.chiffre?.cle || r.quoi || ''} ${r.chiffre?.a.id || r.a?.id || ''} ${net(r.dit)}`; }; await de('rsi apple'); voir('« et Nvidia ? » : son RSI', /^rsi nvda Le RSI de Nvidia est à/.test(await de('et nvidia ?')), await de('et nvidia ?')); voir('« et l’or ? » : son RSI encore', /^rsi or Le RSI de l’or/.test(await de('et l’or ?'))); await de('merci'); voir('un merci ne la fait pas oublier', /^rsi tsla/.test(await de('et tesla ?'))); await de('c’est quoi un etf'); voir('puis on parle d’autre chose, et c’est fini', !/^rsi/.test(await de('et nvidia ?')), await de('et nvidia ?')); }
// une panne se dit, sans chiffre
{ const s = serveur['/api/market/series']; serveur['/api/market/series'] = () => ({ series: {} }); const r = await dit('rsi amazon', 0); voir('sans bougies : on le dit, sans chiffre', !/\d/.test(r.t.replace(/Amazon/g, '')) && !r.chiffre, r.t); serveur['/api/market/series'] = s; }
{ const muettes = ['/api/market/prices', '/api/market/series'], avant = muettes.map((k) => serveur[k]); for (const k of muettes) serveur[k] = undefined; const r = await dit('microsoft en euros', 0); voir('sans prix : on le dit', r.t === 'Les prix de Microsoft n’arrivent pas en ce moment. Réessayez dans un instant.', r.t); muettes.forEach((k, i) => { serveur[k] = avant[i]; }); }

// ce que coûte un ordre sur lui : le tarif de cette personne, et la taxe des grandes actions françaises, à l'achat seulement
for (const [q, ...veut] of [
  ['frais lvmh', /^Un achat de 100 € sur LVMH coûte 0,10 € de frais, plus 0,40 € de taxe : c’est une grande entreprise française\. À la vente, comptez 0,10 € encore\. Si vous revendez le jour même, la taxe est rendue\.$/, /plus 0,40 € de taxe/, /^LVMH : frais 0,1 % par ordre, plus 0,4 % de taxe à l’achat\. La taxe est rendue en cas de revente le jour même\. Rien à découvert\.$/],
  ['quels frais pour acheter 2 500 € de lvmh ?', /^Pour 2 500 € de LVMH, comptez 2,50 € de frais à l’achat, puis 2,50 € à la vente\. L’achat paie aussi 10 € de taxe : en tout, 15 €\.$/, /2,50 € de frais à l’achat, 2,50 € à la vente\. Et 10 € de taxe à l’achat : en tout, 0,6 %/, /2,50 € \+ 2,50 € \+ 10 € de taxe\. Total 15 €, 0,6 %\./],
  ['taxe apple', /^Un achat de 100 € sur Apple coûte 0,10 € de frais\. À la vente, comptez 0,10 € encore\. Pas de taxe : elle ne touche que les grandes entreprises françaises\.$/, /Pas de taxe/, /^Apple : frais 0,1 % par ordre\. Pas de taxe à l’achat\.$/],
  ['frais or', /coûte 0,02 € de frais/, /0,02 €/, /^Or : frais 0,02 % par ordre\.$/], ['frais eur/usd', /coûte 0,02 € de frais/, /0,02 €/, /0,02 % par ordre/], ['frais bitcoin', /^Un achat de 100 € sur le bitcoin coûte 0,10 € de frais\. À la vente, comptez 0,10 € encore\.$/, /./, /^Bitcoin : frais 0,1 % par ordre\.$/],
  ['quels sont les frais ?', /0,1 % de la somme sur une action ou une crypto, 0,02 % sur l’or.*0,4 % de taxe/, /0,4 % de taxe/, /0,1 % de la somme/], ['frais des fonds', /déjà comptés dans son prix/, /déjà comptés/, /déjà comptés/], ['frais pour garder une position la nuit', /c’est le swap\. Ici, il n’est pas compté/, /pas compté/, /pas compté/], ['frais de change', /au taux du moment, sans frais/, /sans frais/, /sans frais/], ['les frais sont élevés ?', /^Des frais, comme en vrai/, /./, /./], ['la taxe ?', /0,4 % de taxe/, /0,4 %/, /0,4 %/], ['la taxe', /0,4 % de taxe/, /0,4 %/, /0,4 %/], ['taxe sur mes gains', /le site des impôts fait foi/, /impôts/, /impôts/]]) for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, veut[niveau].test(r.t), r.t); }
{ const sans = { limites: { courtier: 'autre', tarif: '0' } }, un = { limites: { courtier: 'autre', tarif: '1' } }, c0 = await dit('frais lvmh', 0, sans), c1 = await dit('frais lvmh', 0, un); for (const [q, niveau, veut] of [['frais lvmh', 2, /^LVMH : aucuns frais, mais 0,4 % de taxe à l’achat\. La taxe est rendue/], ['frais lvmh 500 €', 2, /^Aucuns frais, au tarif choisi\. Taxe à l’achat : 2 €\.$/], ['frais apple 500 €', 2, /^Aucuns frais, au tarif choisi\. Pas de taxe\.$/], ['quels sont les frais ?', 0, /^Ici, un ordre ne vous coûte rien/], ['quels sont les frais ?', 1, /^Ici, un ordre ne vous coûte rien/]]) { const r = await dit(q, niveau, sans); voir(`« ${q} », sans frais, niveau ${niveau}`, veut.test(r.t), r.t); }
  voir('un courtier sans frais : il reste la taxe', /est sans frais ici.*Il reste la taxe, 0,40 € pour 100 €/.test(c0.t), c0.t); voir('un courtier à 1 € par ordre', /coûte 1,00 € de frais, plus 0,40 € de taxe/.test(c1.t), c1.t); }
// les fonds qui suivent un indice : on les cite, sans en pousser un
for (const [q, ...liens] of [['etf s&p 500', 'ESE.PA', 'PE500.PA', 'SPY'], ['etf cac40', 'CAC.PA'], ['tracker nasdaq', 'PUST.PA', 'QQQ'], ['etf msci world', 'CW8.PA', 'WPEA.PA', 'IWDA.AS'], ['quels etf ?', 'famille-fonds'], ['c’est quoi le msci world', 'famille-fonds']]) for (const niveau of [0, 1, 2]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, liens.every((s) => r.liens.some((l) => l.endsWith(s))) && !/meilleur|conseill/.test(r.t), `${r.t} ${r.liens}`); }

/* ---------- 3. son compte, en deux mots ---------- */
const VIDE = {}, PLEIN = { lignes: [['aapl', 1500, 280, 300, 1.5], ['btc', 800, 47000, 48000, .8]] }, VENDU = { lignes: [['aapl', 1500, 280, 300, 1.5]], ventes: [['nvda', 'Nvidia', 12.4, 900], ['or', 'L’or', -31.2, 1200]], frais: 4.2 };
for (const q of ['solde', 'capital', 'mon capital', 'quel est mon capital ?', 'combien j’ai investi', 'mon argent']) for (const niveau of [0, 1, 2]) { const v = await dit(q, niveau, VIDE), p = await dit(q, niveau, PLEIN); voir(`« ${q} », rien acheté, niveau ${niveau}`, /10 000 € fictifs sont entiers/.test(v.t), v.t); voir(`« ${q} », deux lignes, niveau ${niveau}`, /7 697,70 €/.test(p.t), p.t); }
for (const q of ['mes ventes', 'historique', 'mon dernier trade', 'mes trades passés']) for (const niveau of [0, 1, 2]) { const v = await dit(q, niveau, VIDE), p = await dit(q, niveau, VENDU); voir(`« ${q} », aucune, niveau ${niveau}`, /Aucune vente pour l’instant/.test(v.t), v.t); voir(`« ${q} », deux ventes, niveau ${niveau}`, /12,40 €/.test(p.t), p.t); }
for (const niveau of [0, 1, 2]) { voir(`« mon score », niveau ${niveau}`, /jamais (?:à )?une personne/.test((await dit('mon score', niveau)).t)); voir(`« mes ordres », niveau ${niveau}`, (await dit('mes ordres', niveau)).geste === 'positions'); voir(`« mes notes », niveau ${niveau}`, /du plus récent au plus ancien/.test((await dit('mes notes', niveau)).t)); }
for (const niveau of [0, 1]) for (const q of ['ma liste', 'watchlist', 'mes favoris']) { const c = compte({ niveau }); c.suivis = ['aapl', 'nvda']; poser(); const r = await demander(c, q); voir(`« ${q} », niveau ${niveau}`, /^Vous suivez Apple et Nvidia\./.test(net(r.dit)), net(r.dit)); }

/* ---------- 4. ce que l'on n'a pas ---------- */
for (const [q, veut] of [['cacao', /^Le cacao n’est pas sur le site/], ['prix du cacao', /^Le cacao/], ['acheter du nickel', /^Le nickel/], ['huile de palme', /^L’huile de palme/], ['action openai', /^OpenAI n’est pas sur le site/], ['cours de l’action revolut', /^Revolut/], ['openai', /^OpenAI/]]) for (const niveau of [0, 2]) { const r = await dit(q, niveau); voir(`« ${q} », niveau ${niveau}`, veut.test(r.t) && r.liens.some((l) => /equipe\/nouveau\//.test(l)), `${r.t} ${r.liens}`); }
for (const q of ['revolut c’est bien ?', 'je suis chez revolut', 'openai va-t-elle entrer en bourse ?', 'le prix du riz au supermarché', 'or', 'pétrole']) { const c = compte({}); voir(`« ${q} » n’est pas un actif qui manque`, !N.absent(c, q), N.absent(c, q)); }
/* ---------- 5. les traits se voient ---------- */
// chacun a sa couleur, et aucun style général du même nom ne l'efface : « .fil:empty », de la conversation, a longtemps caché la moyenne de 20 jours
{ const dos = new URL('../src/facade/', import.meta.url), css = readdirSync(dos).filter((f) => f.endsWith('.css')).map((f) => readFileSync(new URL(f, dos), 'utf8')).join('\n').replace(/\/\*[\s\S]*?\*\//g, ''), regles = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, s, d]) => s.split(',').map((y) => [y.trim(), d]));
  for (const k of TRAITS) { voir(`le trait « ${k} » a sa couleur`, regles.some(([s, d]) => new RegExp(`^\\.ex-toile \\.${k}\\b`).test(s) && /stroke|fill/.test(d))); const efface = regles.filter(([s, d]) => new RegExp(`^\\.${k}(?::[\\w-]+)*$`).test(s) && /display:none|visibility:hidden|opacity:0(?![.\d])/.test(d)); voir(`le trait « ${k} » n’est effacé par personne`, !efface.length, efface); }
  voir('des traits de plusieurs sortes', TRAITS.size >= 6, [...TRAITS]); }
console.log(rates ? `${rates} RATÉS` : `tout est bon : ${bons} vérifications, ${dites.size} phrases différentes`); process.exit(rates ? 1 : 0);
