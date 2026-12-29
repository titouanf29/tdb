// Les gestes d'argent, fictif : acheter, vendre, vendre à découvert, racheter, protéger, repartir de zéro. Dans la visite, la page les fait elle-même ; chez soi, c'est le serveur, à son prix.
import { actif } from '../mondes.js';
import * as exemple from '../espace/compte.js';
import { appeler, envoyer } from './reseau.js';
import { symboleDe } from './symboles.js';
import { compte, poserArgent } from './compte.js';
import { fraisDe, montantMaxi, montantPourRisque, fraisParOrdre, coutMoyenApplique, ORDRE_MINIMUM } from '../../lib/frais.ts';
import { tauxTaxe } from '../couts.js';

const cle = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)), ech = (id) => actif(id).echelle || 1, prix = (id, v) => (v ? +(v * ech(id)).toPrecision(12) : null);
export const MINIMUM = ORDRE_MINIMUM;

/* ---------- ce qu'un ordre coûte ---------- */
// Les mêmes calculs que le serveur : le tarif du courtier choisi dans les réglages, ou un coût moyen ; et la taxe
// sur l'achat d'une grande action française. La visite, elle, n'en compte pas.
const courtier = (c) => [c.limites?.courtier || 'none', c.limites?.tarif || '0'], enMoyenne = (c) => coutMoyenApplique(...courtier(c));
const tarif = (c, a) => fraisDe(...courtier(c), symboleDe(a.id), false), taxeDe = (a) => tauxTaxe(symboleDe(a.id));
const court = (sens) => sens === 'SHORT'; // à découvert, on n'achète pas l'action : pas de taxe
/** Ce que l'ordre coûte en plus du montant, puis ce que coûtera celui qui referme toute la ligne. p : la ligne déjà tenue, dans ce sens. ordre : l'aller et le retour de celui-ci seulement. */
export function facture(c, a, mise, p = null, sens = 'LONG') {
  if (!c.vrai || !(mise > 0)) return { achat: 0, taxe: 0, vente: 0, ordre: 0 };
  const t = tarif(c, a), achat = fraisParOrdre(t, mise), dejaFixe = !t.taux && p?.fraisFixe > 0; // le montant fixe d'un courtier ne se paie qu'une fois par vente
  return { achat, taxe: court(sens) ? 0 : Math.round(mise * taxeDe(a) * 100) / 100, vente: (p?.fraisVente || 0) + (dejaFixe ? 0 : achat), ordre: achat + (dejaFixe ? 0 : achat) };
}
/** Ce que l'on peut mettre au plus, une fois les frais et la taxe payés. */
export const maximum = (c, a, sens = 'LONG') => (c.vrai ? montantMaxi(c.especes, 1, tarif(c, a), court(sens) ? 0 : taxeDe(a)) : c.especes);
/** Le montant qui fait perdre `budget` au stop, tout compris. distance : l'écart au stop, en part du prix. */
export const pourRisque = (c, a, budget, distance, avecTaxe) => (c.vrai ? montantPourRisque(budget, distance, 1, tarif(c, a), avecTaxe ? taxeDe(a) : 0) : budget / distance);
const pc = (v) => `${(v * 100).toLocaleString('fr-FR', { maximumFractionDigits: 2 })}\u202f%`, eur = (v) => `${v.toFixed(2).replace('.', ',')}\u00a0€`;
/** « 0,1 % par ordre », « 1,00 € par ordre » */
export const tarifDit = (c, a) => { const t = tarif(c, a); return t.taux ? `${pc(t.taux)} par ordre` : t.fixe ? `${eur(t.fixe)} par ordre` : 'aucun'; };
/** La règle des frais de cette personne, dans une phrase. */
export const regleFrais = (c) => { if (!c.vrai || enMoyenne(c)) return '0,1 % de la somme sur une action ou une crypto, 0,02 % sur l’or, un indice ou une devise'; const v = Number(courtier(c)[1]) || 0; return v ? `${eur(v)} par ordre, le tarif choisi dans vos réglages` : 'rien, d’après le tarif choisi dans vos réglages'; };

/** Le courtier choisi dans les réglages ne prend rien. */
export const sansFrais = (c) => c.vrai && !enMoyenne(c) && !(Number(courtier(c)[1]) > 0);

// Le réseau coupe au mauvais moment ? Le même ordre repart avec la même clé : il ne passe qu'une fois.
let ouvert = null; async function ordre(chemin, corps) { const sig = chemin + JSON.stringify(corps), k = ouvert && ouvert.sig === sig && Date.now() - ouvert.t < 6e5 ? ouvert.k : cle(); ouvert = { sig, k, t: Date.now() }; const partir = () => envoyer(chemin, { ...corps, cle: k }); try { const r = await partir().catch((e) => { if (e.statut) throw e; return new Promise((f) => setTimeout(f, 900)).then(partir); }); ouvert = null; return r; } catch (e) { if (e.statut && e.statut < 500) ouvert = null; throw e; } }
const rater = (e) => ({ ok: false, motif: e.statut ? e.message : 'La connexion a coupé. Réessayez : l’ordre ne passera qu’une fois.', code: e.code || '' });

/** Prendre position : un achat, ou une vente à découvert quand sens vaut SHORT. fin : l'instant où elle se referme toute seule, ou null. */
export async function acheter(c, id, mise, stop, but, sens = 'LONG', fin = null) {
  if (!c.vrai) return { ok: exemple.acheter(c, id, mise, stop, but, sens, fin), motif: 'Il ne vous reste pas assez.' };
  try { const premier = !c.achats, r = await ordre(court(sens) ? '/api/espace/decouvert' : '/api/espace/acheter', { symbol: symboleDe(id), montant: mise, stop: prix(id, stop), objectif: prix(id, but), ...(fin ? { fin: new Date(fin).toISOString() } : {}) }); await poserArgent(r.portefeuille); if (premier && !c.blocs.includes('actifs')) c.blocs.unshift('actifs'); if (!c.suivis.includes(id)) c.suivis.unshift(id); exemple.garder(c); return { ok: true, prix: r.prix / ech(id), frais: r.frais, taxe: r.taxe || 0 }; } catch (e) { if (e.code === 'prix') actif(id).muet = actif(id).prix === null; return rater(e); }
}
/** Refermer toute la ligne, ou une part : .25 pour un quart. Le reste garde son prix d'entrée, son stop et son objectif. Un achat se vend ; une vente à découvert se rachète. */
export async function vendre(c, id, part = 1, sens = 'LONG') {
  if (!c.vrai) return { ok: true, gain: exemple.vendre(c, id, part, sens) };
  try { const r = await ordre(court(sens) ? '/api/espace/racheter' : '/api/espace/vendre', { symbol: symboleDe(id), ...(part < 1 ? { part } : {}) }); await poserArgent(r.portefeuille); return { ok: true, gain: r.gain, frais: r.frais, recu: r.recu, rendue: r.taxe_rendue || 0 }; } catch (e) { if (e.statut === 404) await compte.relire().catch(() => {}); return rater(e); }
}
export async function sorties(c, id, stop, but, sens = 'LONG') {
  if (!c.vrai) { const p = exemple.laLigne(c, id, sens); if (p) Object.assign(p, { stop, but }); return { ok: !!p }; }
  try { const r = await appeler('/api/espace/sorties', { methode: 'PATCH', corps: { symbol: symboleDe(id), stop: prix(id, stop), objectif: prix(id, but), ...(court(sens) ? { sens } : {}) } }); await poserArgent(r.portefeuille); return { ok: true }; } catch (e) { return rater(e); }
}
/** L'heure de fin de toute une ligne : un instant, ou null pour la laisser ouverte. */
export async function mettreHeure(c, id, sens = 'LONG', fin = null) {
  if (!c.vrai) { const p = exemple.laLigne(c, id, sens); if (p) exemple.garderHeures(p, fin ? [[fin, p.mise]] : []); return { ok: !!p }; }
  try { const r = await appeler('/api/espace/sorties', { methode: 'PATCH', corps: { symbol: symboleDe(id), fin: fin ? new Date(fin).toISOString() : null, ...(court(sens) ? { sens } : {}) } }); await poserArgent(r.portefeuille); return { ok: true }; } catch (e) { return rater(e); }
}
export async function recommencer(c) { try { const r = await envoyer('/api/espace/recommencer'); await poserArgent(r.portefeuille); return { ok: true }; } catch (e) { return rater(e); } }
