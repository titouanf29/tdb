// Le compte : ce que les écrans lisent et changent. Celui d'exemple, gardé dans ce navigateur seulement, naît ici ; le vrai vient du serveur (donnees/compte.js) et a la même forme.
import { ACTIFS, MONDES, LECONS, monde, actif, reel } from '../mondes.js';
import { epure, brut } from './simple.js';
import { nb, euros, signe, pct } from './nombres.js';
export { nb, euros, signe, pct };

export const TAUX = { EUR: 1, USD: 1.1742 }; // pour un euro. Ici, le prix d'exemple de la liste ; chez soi, donnees/cours.js y met les vrais
// la monnaie d'un prix, et ce que vaut une unité, en euros ; null : on ne sait pas encore
export const monnaie = (a) => (/\$/.test(a.unite) ? 'USD' : /€/.test(a.unite) ? 'EUR' : a.devise || (a.id === 'spx' ? 'USD' : 'EUR'));
export const enEuros = (a) => { if (a.prix === null) return null; const d = monnaie(a); if (a.monde !== 'devises') return TAUX[d] ? a.prix / TAUX[d] : null; const b = a.base || 'EUR'; return TAUX[b] ? 1 / TAUX[b] : TAUX[d] ? a.prix / TAUX[d] : null; };

const S = (n, un, des = un + 's', d = 0) => `${nb(n, d)}\u00a0${n >= 2 ? des : un}`;
const COINS = { btc: 'BTC', eth: 'ETH', sol: 'SOL', xrp: 'XRP', bnb: 'BNB' }, TAS = { or: ['once', 'onces'], argent: ['once', 'onces'], petrole: ['baril', 'barils'], gaz: ['lot', 'lots'], ble: ['boisseau', 'boisseaux'], cafe: ['livre', 'livres'] };
const cent = (v) => Math.round(v * 100) / 100; // au centime : ce que l'on lit est ce qui s'additionne
// Sans prix, une ligne vaut sa mise. Un ordre avancé (vente à découvert, levier) suit son sens, et ne descend pas sous zéro.
// Un contrat à terme : tant que la ligne n’est pas passée au contrat du prix affiché, elle garde le dernier prix du sien (vu).
const sien = (p) => { const a = actif(p.id); return p.echeance && a.echeance && a.echeance !== p.echeance ? p.vu ?? null : a.prix; };
export const valeur = (p, x = sien(p)) => { return x === null || !(p.px > 0) ? p.mise : p.simple === false ? cent(Math.max(0, p.mise * (1 + (p.sens === 'SHORT' ? -1 : 1) * (p.levier || 1) * (x / p.px - 1)))) : cent(p.mise * x / p.px); };
/** Ce qu'une ligne pèse sur le marché, signé : un achat pèse ce qu'il vaut ; une vente à découvert, ce qu'il faudrait racheter, en négatif. */
export const poids = (p, x = sien(p)) => (p.simple !== false ? valeur(p, x) : x === null || !(p.px > 0) ? 0 : (p.sens === 'SHORT' ? -1 : 1) * p.mise * (p.levier || 1) * x / p.px);
// ce que l'achat a coûté en plus de la mise compte dès le départ, comme sur le serveur
export const gain = (p) => cent(valeur(p) - p.mise - (p.frais || 0));
// Qui joue la séance, ou referme ce soir, revend le jour même : la taxe d'un achat du jour lui est rendue. Le bon compte déjà ainsi (pro.js, ticket.js) ; la ligne dit le même nombre.
const duJour = (p, c) => !!p.taxeRendue && (p.fin ? enDate(new Date(p.fin)) === enDate(new Date()) : c?.rythme === 'minutes' || c?.rythme === 'jour');
export const taxeDuJour = (p, c) => (duJour(p, c) ? p.taxeRendue : 0);
// ce que donnera la ligne vendue à ce prix, l'ordre de vente payé : c'est ce que vaut un stop, ou un objectif
export const vendue = (p, x = sien(p), c = null) => { const v = valeur(p, x); return cent(v - p.mise - (p.frais || 0) - Math.min(p.fraisVente || 0, v) + (duJour(p, c) ? p.taxeRendue : 0)); };
/** Vendre maintenant, tout ou une partie, compté comme sur le serveur. recu : ce qui revient sur le compte. frais : à l'achat et à la vente. taxe : celle qui reste due ; rendue : celle d'un achat du jour. */
export function vente(p, part = 1) {
  const mise = part < 1 ? cent(p.mise * part) : p.mise, g = p.mise ? mise / p.mise : 1, v = valeur({ ...p, mise }), fixe = p.fraisFixe || 0, payes = (p.frais || 0) * g, taxe = (p.taxe || 0) * g, rendue = (p.taxeRendue || 0) * g;
  const sortie = Math.min(((p.fraisVente || 0) - fixe) * g + fixe, v); return { recu: cent(v - sortie + rendue), gain: cent(v - mise - payes - sortie + rendue), frais: cent(payes - taxe + sortie), taxe: cent(taxe - rendue), rendue: cent(rendue) };
}
/** Une perte qui ne vient que des frais : le prix, lui, n'a pas baissé. */
export const queLesFrais = (p) => (p.frais || 0) >= .005 && gain(p) < -.004 && valeur(p) >= p.mise - .004;
/** « 0,25 € de frais », « 1,25 € de frais et de taxe » */
export const desFrais = (frais, taxe = 0) => `${euros(frais + taxe, 2)} de frais${taxe >= .005 ? ' et de taxe' : ''}`;
// un gain nul n'est ni vert, ni rouge
export const teint = (v) => (Math.abs(v) < .005 ? 'nul' : v > 0 ? 'plus' : 'moins'), flecheDe = (v) => ({ plus: 'monte', moins: 'baisse', nul: 'egal' })[teint(v)];
/** Le nombre de titres, d'onces ou de bitcoins. Chez soi, le serveur le tient depuis l'achat ; pour un ordre que l'on prépare, il se compte au prix et au taux du moment. */
export function quantite(p) {
  if (p.decouvert) { const u = enEuros(actif(p.id)); return `${quantite({ id: p.id, mise: p.mise, px: p.px, quantite: p.quantite ?? (u ? -poids(p) / u : 0) }).replace(' engagés', '')} à découvert`; }
  const a = actif(p.id), u = enEuros(a), q = p.quantite !== undefined ? p.quantite || 0 : u ? valeur(p) / u : 0;
  if (p.simple === false) return `${p.sens === 'SHORT' ? 'Vente à découvert' : 'Achat'}${p.levier > 1 ? `, levier ${p.levier}` : ''}`;
  if (a.monde === 'devises' || !q) return `${euros(p.mise, 0)} engagés`;
  if (a.monde === 'crypto') return `${nb(q, q < .01 ? 5 : q < 1 ? 3 : q < 1000 ? 2 : 0)}\u00a0${COINS[a.id] || a.id.replace(/-.*$/, '')}`;
  if (TAS[a.id]) return S(q, ...TAS[a.id], q < 1 ? (q < .1 ? 4 : 2) : q < 10 ? 2 : 0); if (a.classe === 'matiere') return `${euros(p.mise, 0)} engagés`; // une matière dont nous n'avons pas l'unité : on ne l'invente pas
  return a.unite.includes('pts') ? S(q, 'part', 'parts', 2) : S(q, 'titre', 'titres', q >= 1 && Math.abs(q - Math.round(q)) < .005 ? 0 : q < .1 ? 4 : 2);
}

// Camille a déjà commencé : les mêmes lignes que sur le téléphone de la présentation.
const DEJA = { al: [1893.6, 157.8], or: [1155.52, 3392], btc: [971.4, 80950], aapl: [1005.36, 236.1], eurusd: [1000, 1.1701] }, PLUS = { usa: 'aapl', devises: 'eurusd' };
export const TOTAL = 10243.18;
export function ancien(ici, pseudo = 'Camille') {
  const mondes = MONDES.map((m) => m.id).filter((id) => id === ici || ['crypto', 'europe', 'or'].includes(id));
  const positions = ['al', 'or', 'btc', ...(PLUS[ici] ? [PLUS[ici]] : [])].map((id) => ({ id, mise: DEJA[id][0], px: DEJA[id][1], stop: +(DEJA[id][1] * .96).toPrecision(5), but: +(DEJA[id][1] * 1.08).toPrecision(5) }));
  const matin = cent(TOTAL - positions.reduce((s, p) => s + cent(valeur(p) - valeur(p) / (1 + actif(p.id).v / 100)), 0)); // le compte à l'ouverture : la hausse du jour est celle de ses lignes
  const c = { v: 1, neuf: false, matin, pseudo, mondes, ici, niveau: 1, but: 'comprendre', rythme: 'semaines', temps: 'court', positions, especes: +(TOTAL - positions.reduce((s, p) => s + valeur(p), 0)).toFixed(2), lues: [1, 2, 3, 5, 12, 13, 14, 16], suivis: ['btc', 'al', 'or', 'nvda', 'eurusd'], alertes: [{ id: 'btc', px: 80000, sens: 'sous' }], missions: [1, 0, 0], serie: 4, notes: [{ q: 'Bitcoin', t: 'J’ai acheté trop vite, sans regarder le stop. La prochaine fois, je le pose d’abord.' }], regleOn: true, active: 0, graphe: null, presse: 1, jeu: 1, scan: 1, larges: {}, couleur: null, foulard: null, gouts: {} }; c.blocs = rangement(c); return c;
}
export function nouveau(r) {
  const c = { ...ancien(r.ici, r.pseudo), neuf: true, matin: 10000, mondes: r.mondes, ici: r.ici, niveau: r.niveau, but: r.but, rythme: r.rythme || 'semaines', temps: r.temps, positions: [], especes: 10000, lues: [], suivis: monde(r.ici).actifs.slice(0, 3), alertes: [], missions: [0, 0, 0], serie: 1, notes: [], strategies: [], regleOn: false }; c.blocs = rangement(c); return c;
}
// ce que l'accueil met en avant dépend de la raison de venir, et du profil : pour qui débute, trois ou quatre blocs suffisent ; qui trade déjà ne vient ni pour un parcours, ni pour un mot du jour
const ORDRES = { comprendre: ['route', 'jeu', 'scanner', 'rythme', 'actifs', 'presse', 'bouge', 'horaires', 'mot', 'semaine', 'missions'], tester: ['regle', 'scanner', 'jeu', 'rythme', 'bouge', 'actifs', 'presse', 'journal', 'route', 'semaine'], suivre: ['bouge', 'presse', 'scanner', 'jeu', 'rythme', 'actifs', 'horaires', 'semaine', 'mot', 'missions', 'route'] };
const SIMPLES = { comprendre: ['jeu', 'route', 'bouge', 'mot'], tester: ['jeu', 'regle', 'scanner', 'route'], suivre: ['bouge', 'presse', 'scanner', 'jeu', 'route'] };
const BRUTS = { comprendre: ['veille', 'actifs', 'bouge', 'presse', 'semaine', 'horaires', 'regle'], tester: ['veille', 'regle', 'actifs', 'bouge', 'presse', 'semaine', 'journal'], suivre: ['veille', 'actifs', 'bouge', 'presse', 'semaine', 'horaires'] };
const ordre = (c) => (brut(c) ? BRUTS : epure(c) ? SIMPLES : ORDRES)[c.but];
/** Le bloc des alertes arrive avec la première : juste après les actifs ou, pour qui trade déjà, à côté de l'agenda. */
export const avecAlertes = (c, l = c.blocs) => { if (l && !l.includes('alertes')) { const pres = brut(c) ? l.indexOf('semaine') : l.indexOf('actifs'); l.splice(pres < 0 ? l.length : brut(c) ? pres : pres + 1, 0, 'alertes'); } return l; };
// ce que l'on possède vient en premier dès qu'il y a quelque chose
export const rangement = (c) => { const l = [...ordre(c)]; if (c.positions.length && !l.includes('actifs')) l.unshift('actifs'); return c.alertes.length ? avecAlertes(c, l) : l; };
// est-il encore rangé comme à l'arrivée ? ce qui s'est ajouté tout seul ne compte pas
const nus = (l) => l.filter((x) => !['jeu', 'scanner', 'actifs', 'alertes', 'journal'].includes(x)).join(), parDefaut = (c) => [ORDRES, SIMPLES, BRUTS].some((o) => Object.values(o).some((l) => nus(l) === nus(c.blocs)));
// un réglage qui change ce que l'on voit : l'accueil suit, sauf si la personne l'a rangé elle-même
export function regler(c, o) { const suit = parDefaut(c), avant = c.niveau; Object.assign(c, o); if (suit && (c.niveau !== avant || 'but' in o)) c.blocs = rangement(c); return c; }
// une leçon quittée au milieu : où l'on en était
export const enCours = (c, n) => c.encours?.n === n && c.encours.k > 0;
export const total = (c) => c.especes + c.positions.reduce((s, p) => s + valeur(p), 0);
export const position = (c, id) => c.positions.find((p) => p.id === id && p.simple !== false), decouverte = (c, id) => c.positions.find((p) => p.id === id && p.decouvert);
/** La ligne d'un actif, dans un sens : l'achat, ou la vente à découvert (SHORT). */
export const laLigne = (c, id, sens = 'LONG') => (sens === 'SHORT' ? decouverte : position)(c, id);
/** Celles que l'on referme d'ici. Avec un levier, ou un turbo, un ordre a sa page. */
export const dIci = (p) => p.simple !== false || !!p.decouvert, sensDe = (p) => (p.sens === 'SHORT' ? 'SHORT' : 'LONG');
export const estLue = (c, n) => c.lues.includes(n);
// la route d'un monde, selon le niveau
export function route(c, m = monde(c.ici)) { const r = c.niveau === 2 ? [19, ...m.parcours.slice(-3), 24, 26, 37, 11, 28] : c.niveau === 1 && c.neuf ? [...m.parcours.slice(1), 24, 26] : m.parcours; return r.filter((n, i, t) => t.indexOf(n) === i).slice(0, 7).map((n) => LECONS[n]); }
export const prochaine = (c, m) => { const r = route(c, m); return r.find((l) => !estLue(c, l.n)) || r[r.length - 1]; };
// où l'on en est : la route, le rang de l'étape en cours (0 pour la première), et celle d'après
export const etape = (c) => { const r = route(c), i = r.findIndex((l) => !estLue(c, l.n)); return { r, i: i < 0 ? r.length : i, fini: i < 0, ici: r[i], apres: i < 0 ? null : r.slice(i + 1).find((l) => !estLue(c, l.n)) }; };

// Dans la visite, chaque achat garde son heure, comme sur le serveur : fins, des [instant, montant]. La ligne montre la prochaine, et ce qu'elle referme.
export function garderHeures(p, fins) { const l = fins.filter(([, m]) => m >= .01).sort((a, b) => a[0] - b[0]); if (!l.length) { delete p.fins; delete p.fin; delete p.miseFin; return; } p.fins = l; p.fin = l[0][0]; p.miseFin = cent(l.reduce((s, [t, m]) => s + (t === p.fin ? m : 0), 0)); }
export function acheter(c, id, mise, stop, but, sens = 'LONG', fin = null) {
  const a = actif(id), p = laLigne(c, id, sens), court = sens === 'SHORT'; if (mise > c.especes + .005 || mise <= 0) return false; c.especes = +(c.especes - mise).toFixed(2);
  if (p && court) { p.px = (p.mise + mise) / (p.mise / p.px + mise / a.prix); p.mise += mise; Object.assign(p, { stop, but, liquidation: 2 * p.px }); }
  else if (p) { const v = valeur(p) + mise; p.px = v ? (p.mise + mise) * a.prix / v : a.prix; p.mise += mise; Object.assign(p, { stop, but }); } else c.positions.unshift({ id, mise, px: a.prix, stop, but, ...(court ? { simple: false, decouvert: true, sens, levier: 1, liquidation: 2 * a.prix } : {}) }); // à découvert, tout est perdu quand le prix a doublé
  if (fin) { const l = laLigne(c, id, sens); garderHeures(l, [...(l.fins || []), [fin, mise]]); }
  if (!c.achats && !c.blocs.includes('actifs')) c.blocs.unshift('actifs'); c.achats = (c.achats || 0) + 1; // au premier achat, ce que l'on possède prend sa place sur l'accueil
  if (!c.suivis.includes(id)) c.suivis.unshift(id); return true;
}
export function vendre(c, id, part = 1, sens = 'LONG') { const p = laLigne(c, id, sens); if (!p) return 0; const { recu, gain: g } = vente(p, part); c.especes = +(c.especes + recu).toFixed(2); if (part < 1) { p.mise = cent(p.mise - cent(p.mise * part)); garderHeures(p, (p.fins || []).map(([t, m]) => [t, cent(m * (1 - part))])); } else c.positions = c.positions.filter((x) => x !== p); return g; }
/** Dans la visite, ce dont l'heure est passée se referme au prix du moment : [{ id, sens, gain, fin }]. */
export function refermerALHeure(c, t = Date.now()) {
  const l = []; for (const p of [...c.positions]) while (p.fin <= t && c.positions.includes(p)) { const { fin, miseFin, fins } = p, sens = sensDe(p), reste = fins.filter((x) => x[0] !== fin), part = miseFin / p.mise; l.push({ id: p.id, sens, raison: 'heure', fin, gain: vendre(c, p.id, part > .9999 ? 1 : part, sens) }); garderHeures(p, reste); }
  if (l.length) c.finie = l[l.length - 1]; return l; // Nord s'en souvient, si on lui demande pourquoi
}

// L'histoire du portefeuille : une suite d'exemple, toujours la même, qui finit sur le total d'aujourd'hui.
const DEPARTS = { s: 10281.38, m: 10121.73, t: 10000 }, POINTS = { j: 49, s: 57, m: 61, t: 97 }, RELIEF = { j: 8, s: 38, m: 74, t: 118 };
export const PERIODES = [['j', '1 j', 'aujourd’hui'], ['s', '1 sem.', 'cette semaine'], ['m', '1 mois', 'ce mois-ci'], ['t', 'Tout', 'depuis le début']];
export function histoire(c, k) {
  if (c.vrai) { const l = c.courbes[k], fin = total(c); return l && l.v.length ? [...l.v, fin] : [c.matin, fin]; } // chez soi, de vrais points (donnees/valeur.js) ; en attendant, ce matin et maintenant
  const n = POINTS[k], fin = total(c), de = c.neuf ? 10000 : DEPARTS[k] || c.matin; if (c.neuf) return Array.from({ length: n }, (_, i) => (i === n - 1 ? fin : 10000));
  let h = 971 + k.charCodeAt(0) * 613; const alea = () => { h = (h * 1664525 + 1013904223) >>> 0; return h / 4294967296; }; const p = [0]; for (let i = 1; i < n; i++) p.push(p[i - 1] + (alea() - .5) * 2 + Math.sin(i / 7 + h % 5) * .16);
  const r = p.map((v, i) => v - p[n - 1] * i / (n - 1)), e = RELIEF[k] / Math.max(...r.map(Math.abs), .5); return r.map((v, i) => de + (fin - de) * i / (n - 1) + v * e);
}
const JOUR = 864e5, fmt = (o) => { const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }); return (d) => f.format(d).replace(/^1 (?=\D)/, '1er ').replace(/\b0?(\d{1,2}):(\d{2})\b/, '$1\u00a0h\u00a0$2'); }, enHeure = fmt({ hour: '2-digit', minute: '2-digit' }), enJourHeure = fmt({ weekday: 'short', hour: '2-digit', minute: '2-digit' }), enDate = fmt({ day: 'numeric', month: 'long' });
export function quand(k, i, n, c) { if (c && c.vrai) { const t = i < n - 1 ? c.courbes[k]?.t[i] : 0; return !t ? (i ? 'maintenant' : 'ce matin') : k === 'j' ? `à ${enHeure(new Date(t))}` : `le ${enDate(new Date(t))}`; } const recul = (n - 1 - i) / (n - 1), d = new Date(Date.now() - recul * { j: 1, s: 7, m: 30, t: 96 }[k] * JOUR); if (i >= n - 1) return 'maintenant'; return k === 'j' ? `à ${enHeure(d)}` : k === 's' ? enJourHeure(d) : `le ${enDate(d)}`; }

// Les couleurs qu'on peut donner à son espace : celles des cinq marchés, et sept de plus, dans l'ordre de l'arc-en-ciel. L'ivoire se lit sur chacune (4,5 au moins).
const NOMS = { crypto: 'Bleu', europe: 'Pétrole', usa: 'Grenat', or: 'Ambre', devises: 'Sapin' }, DE_PLUS = {
  azur: ['Azur', '#1F6FB8', '#123E6B', '#DCEBF8', '#2A72B5', '#21609C', '#153F6B'], nuit: ['Nuit', '#33437A', '#171F40', '#E1E5F3', '#3D4D86', '#2C3868', '#1B2447'], prune: ['Prune', '#7A3E9D', '#3C1A52', '#F0E2F7', '#9456B8', '#6E388E', '#4C2466'],
  framboise: ['Framboise', '#A8386C', '#4F1732', '#F9E0EB', '#AF4274', '#93305C', '#661E40'], cacao: ['Cacao', '#6A4636', '#331F16', '#EEE3DC', '#72503F', '#5C3F31', '#3F2A20'], olive: ['Olive', '#606A28', '#2B3010', '#EBEED6', '#687130', '#545D22', '#393F15'], ardoise: ['Ardoise', '#46607A', '#1E2D3B', '#DFE8F0', '#4F6D88', '#425C76', '#2E4256'],
};
export const COULEURS = ['azur', 'crypto', 'nuit', 'prune', 'framboise', 'usa', 'cacao', 'or', 'olive', 'devises', 'europe', 'ardoise'].map((id) => { if (DE_PLUS[id]) { const [nom, couleur, fonce, clair, ...fond] = DE_PLUS[id]; return { id, nom, couleur, fonce, clair, fond }; } const m = monde(id); return { id, nom: NOMS[id], couleur: m.couleur, fonce: m.fonce, clair: m.clair, fond: m.fond, lum: m.lum }; });
export const FOULARDS = [['#2A72B5', 'Azur'], ['#2D46C9', 'Bleu'], ['#1E2D3B', 'Nuit'], ['#7A3E9D', 'Prune'], ['#B83A74', 'Framboise'], ['#A8324A', 'Grenat'], ['#6A4636', 'Cacao'], ['#687130', 'Olive'], ['#24784F', 'Sapin'], ['#0F6A70', 'Pétrole'], ['#5B7690', 'Ardoise'], ['#F5F2EA', 'Ivoire']];
export const palette = (c) => COULEURS.find((x) => x.id === (c.couleur || c.ici)) || COULEURS.find((x) => x.id === 'europe');

// Garder les choix d'une visite à l'autre, si le navigateur le permet.
// Le vrai compte se garde sur le serveur : donnees/compte.js reçoit la main par confier().
const CLE = 'captentdb-espace'; let gardien = null; export const confier = (f) => { gardien = f; };
export const garder = (c) => { if (c.vrai) { gardien?.(); return; } try { localStorage.setItem(CLE, JSON.stringify(c)); } catch { /* tant pis */ } };
export const oublier = () => { try { localStorage.removeItem(CLE); } catch { /* tant pis */ } };
export function relire() {
  try { const c = JSON.parse(localStorage.getItem(CLE)); if (!c || c.v !== 1 || !Array.isArray(c.mondes) || !c.mondes.length || !c.positions.every((p) => actif(p.id) && p.px > 0 && p.mise >= 0) || !MONDES.some((m) => m.id === c.ici)) return null; if (c.matin === undefined && c.neuf) c.matin = 10000; if (!c.presse && Array.isArray(c.blocs) && !c.blocs.includes('presse')) c.blocs.splice(3, 0, 'presse'); const r = { ...ancien(c.ici), ...c, pseudo: String(c.pseudo).slice(0, 18) }; if (!c.jeu) { r.jeu = 1; if (parDefaut(r)) r.blocs = rangement(r); else if (!r.blocs.includes('jeu')) r.blocs.splice(1, 0, 'jeu'); } if (!c.scan) { r.scan = 1; if (parDefaut(r)) r.blocs = rangement(r); else if (!brut(r) && !r.blocs.includes('scanner')) r.blocs.splice(1, 0, 'scanner'); } return r; } catch { return null; }
}
// un actif par son sigle, son nom écrit n'importe comment, ou l'un de ses surnoms
export const nu = (t) => String(t).toLowerCase().replace(/œ/g, 'oe').replace(/æ/g, 'ae').normalize('NFD').replace(/[^a-z0-9]/g, '');
const AUSSI = { ai: 'al', gold: 'or', xau: 'or', xauusd: 'or', btcusd: 'btc', btcusdt: 'btc', btceur: 'btc', ethusd: 'eth', ethusdt: 'eth', etheur: 'eth', silver: 'argent', wti: 'petrole', oil: 'petrole', mc: 'lvmh', air: 'airbus', loreal: 'oreal', cac: 'cac', sp500: 'spx', sandp: 'spx', forex: 'eurusd', euro: 'eurusd', dollar: 'eurusd', yen: 'usdjpy', livresterling: 'gbpusd', sterling: 'gbpusd', francsuisse: 'usdchf', yendollar: 'usdjpy', dollareuro: 'eurusd', dollarlivre: 'gbpusd', livreeuro: 'eurgbp', francdollar: 'usdchf', dollarfrancsuisse: 'usdchf' };
export const trouverActif = (x) => { const a = actif(x); return (a && (reel.oui || !a.deplus) && a) || ACTIFS.find((y) => nu(y.n) === nu(x)) || actif(AUSSI[nu(x)]); };
export { ACTIFS, MONDES, LECONS, monde, actif };
