// Les noms des actifs. La façade dit « or », le serveur dit « GC=F » : la même table que backend/api/services/actifs_facade.py, qu'un essai compare à celle-ci.
// Les autres actifs du site (plus de neuf cents) arrivent avec le catalogue, au premier besoin.
import { ACTIFS, actif, declarer } from '../mondes.js';
import { appeler } from './reseau.js';

export const SYMBOLES = {
  btc: 'BTC-USD', eth: 'ETH-USD', sol: 'SOL-USD', xrp: 'XRP-USD', bnb: 'BNB-USD',
  al: 'AI.PA', lvmh: 'MC.PA', airbus: 'AIR.PA', oreal: 'OR.PA', sap: 'SAP.DE', asml: 'ASML.AS', cac: '^FCHI',
  aapl: 'AAPL', nvda: 'NVDA', msft: 'MSFT', tsla: 'TSLA', amzn: 'AMZN', spx: '^GSPC',
  or: 'GC=F', argent: 'SI=F', petrole: 'CL=F', gaz: 'NG=F', ble: 'ZW=F', cafe: 'KC=F',
  eurusd: 'EURUSD=X', gbpusd: 'GBPUSD=X', usdjpy: 'USDJPY=X', usdchf: 'USDCHF=X', eurgbp: 'EURGBP=X',
};
const RETOUR = Object.fromEntries(Object.entries(SYMBOLES).map(([i, s]) => [s, i]));
export const symboleDe = (id) => SYMBOLES[id] || id, idDe = (s) => RETOUR[s] || s;

// ce que la table des exemples ne dit pas : la monnaie d'un prix, et les prix donnés en cents (le site les écrit en dollars)
const MONNAIES = { crypto: 'USD', europe: 'EUR', usa: 'USD', or: 'USD' }, SIGNES = { EUR: ' €', USD: ' $', GBP: ' £', JPY: ' ¥', CHF: ' CHF', INR: ' ₹', KRW: ' ₩' };
for (const a of ACTIFS) { const s = SYMBOLES[a.id]; a.devise = a.monde === 'devises' ? s.slice(3, 6) : MONNAIES[a.monde]; if (a.monde === 'devises') a.base = s.slice(0, 3); a.classe = { crypto: 'crypto', or: 'matiere', devises: 'devise' }[a.monde] || (s[0] === '^' ? 'indice' : 'action'); if (a.id === 'ble' || a.id === 'cafe') a.echelle = 100; }

// un jeton pour un actif que nous n'avons pas dessiné : deux lettres, une couleur qui ne change jamais
const COULEURS = [['#0F6A70', '#fff'], ['#1F5FA8', '#fff'], ['#8E2A3C', '#fff'], ['#7A4B12', '#fff'], ['#2A3A8C', '#fff'], ['#24784F', '#fff'], ['#7A3E9D', '#fff'], ['#274A63', '#fff'], ['#5C3722', '#fff'], ['#23292F', '#fff'], ['#E8B54A', '#062226'], ['#AEBBC0', '#062226']];
const hache = (t) => { let h = 17; for (const c of t) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; }, PIECES = { EUR: '€', USD: '$', GBP: '£', JPY: '¥', CHF: 'Fr' };
const sigle = (x) => { if (x.classe === 'devise') { const p = (d) => PIECES[d] || d.slice(0, 2); return x.symbol.length === 8 ? `${p(x.symbol.slice(0, 3))}/${p(x.symbol.slice(3, 6))}` : `$/${p(x.symbol.slice(0, 3))}`; } if (x.classe === 'fonds') { const s = x.symbol.replace(/\W/g, ''); if (s.length <= 4) return s; } const mots = x.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9&]+/g, ' ').trim().split(' ').filter((m) => !/^(the|la|le|les|de|du|des|et|l|d)$/i.test(m)); return !mots.length ? x.symbol.replace(/\W/g, '').slice(0, 2) : mots.length > 1 ? (mots[0][0] + mots[1][0]).toUpperCase() : mots[0][0].toUpperCase() + (mots[0][1] || '').toLowerCase(); };
const LIEUX = { indice: 'Indice', fonds: 'Fonds', matiere: 'Matière première', devise: 'Devises', crypto: 'Crypto' };
// le nombre de décimales d'un prix, d'après sa taille : 0,34 et 0,35 ne sont pas le même prix
export const decimales = (a, p) => (a.classe === 'devise' ? (p >= 20 ? 2 : 4) : a.classe === 'indice' ? (p >= 1000 ? 1 : 2) : p >= 10000 ? 0 : p >= 1 ? 2 : p >= .01 ? 4 : p >= .0001 ? 6 : 8);

// une ligne du catalogue devient un actif de la façade. a.dec se règle à l'arrivée du premier prix.
export function ranger(x) {
  const id = idDe(x.symbol), deja = actif(id); if (deja) return deja; const [fond, encre] = COULEURS[hache(x.symbol) % COULEURS.length];
  return declarer({ id, n: x.nom.replace(/(\p{L})'(?=\p{L})/gu, '$1’'), s: sigle(x), ou: LIEUX[x.classe] || x.place, monde: x.monde, prix: null, v: null, fond, encre, dec: 2, unite: x.classe === 'indice' ? ' pts' : x.classe === 'devise' ? '' : SIGNES[x.devise] ?? ' ' + x.devise, devise: x.devise, classe: x.classe, place: x.place, ...(x.classe === 'devise' ? { base: x.symbol.slice(0, 3) } : {}), ...(x.echelle ? { echelle: x.echelle } : {}), deplus: true });
}
// un symbole que rien ne connaît encore (une ligne du portefeuille, un suivi) : de quoi l'afficher, le temps que le catalogue arrive
const seul = (s, nom) => ranger({ symbol: s, nom: nom || s.replace(/(-USD|=[FX]|\.[A-Z]+)$/, '').replace(/^\^/, ''), ...(/^[A-Z]{6}=X$/.test(s) ? { classe: 'devise', monde: 'devises', place: 'Devises', devise: s.slice(3, 6) } : s.endsWith('=F') ? { classe: 'matiere', monde: 'or', place: 'Matières premières', devise: 'USD' } : /-(USD|EUR)$/.test(s) ? { classe: 'crypto', monde: 'crypto', place: 'Crypto', devise: s.slice(-3) } : { classe: s[0] === '^' ? 'indice' : 'action', monde: 'usa', place: 'New York', devise: 'USD' }) });

let lignes = null, enRoute = null, usages = {};
// « google », « louis vuitton » : les noms d'usage voyagent avec le catalogue
export const surnoms = () => usages;
export const catalogue = () => (enRoute ||= appeler('/api/market/catalogue').then((r) => { lignes = r.actifs; usages = r.surnoms || {}; return lignes; }).catch((e) => { enRoute = null; throw e; }));
export const lignesDuCatalogue = () => lignes;
// l'actif d'un symbole : tout de suite s'il est connu, sinon après le catalogue. nom : ce que le serveur en a dit.
export const connu = (s) => actif(idDe(s));
export async function trouver(s, nom) { const a = connu(s); if (a) return a; const l = lignes || await catalogue().catch(() => null), x = l && l.find((y) => y.symbol === s); return x ? ranger(x) : seul(s, nom); }
// une ligne sans symbole, restée d'un très vieux compte, se saute : elle n'empêche pas les autres d'arriver
const symboleDeLigne = (x) => (typeof x === 'string' ? x : x?.symbol) || '';
export async function trouverTous(liste) { const l = liste.filter(symboleDeLigne); if (l.some((x) => !connu(symboleDeLigne(x)))) await catalogue().catch(() => null); return Promise.all(l.map((x) => trouver(symboleDeLigne(x), x.nom))); }

// chercher dans tout le catalogue : le début du nom d'abord, puis le symbole, puis n'importe où dans le nom
const net = (t) => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
export function chercherActifs(q, max = 8) {
  const t = net(q); if (!lignes || t.length < 2) return []; const r = [];
  for (const x of lignes) { const n = x.net ||= net(x.nom), s = net(x.symbol), v = n === t || s === t ? 0 : n.startsWith(t) ? 1 : s.startsWith(t) ? 2 : x.nom.split(/[\s’'-]+/).some((m) => net(m).startsWith(t)) ? 3 : n.includes(t) ? 4 : 9; if (v < 9) r.push([v, x]); }
  return r.sort((a, b) => a[0] - b[0] || a[1].nom.length - b[1].nom.length).slice(0, max).map(([, x]) => ranger(x));
}
