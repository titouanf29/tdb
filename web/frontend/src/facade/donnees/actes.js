// Les gestes d'argent, fictif : acheter, vendre, protéger, repartir de zéro. Dans la visite, la page les fait elle-même ; chez soi, c'est le serveur, à son prix.
import { actif } from '../mondes.js';
import * as exemple from '../espace/compte.js';
import { appeler, envoyer } from './reseau.js';
import { symboleDe } from './symboles.js';
import { compte, poserArgent } from './compte.js';
import { fraisDe, montantMaxi, fraisParOrdre, ORDRE_MINIMUM } from '../../lib/frais.ts';

const cle = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12)), ech = (id) => actif(id).echelle || 1, prix = (id, v) => (v ? +(v * ech(id)).toPrecision(12) : null);
// ce qu'un ordre coûte, et ce que l'on peut mettre au plus : les mêmes calculs que le serveur
export const taux = (a) => fraisDe('none', '', symboleDe(a.id), false);
export const maximum = (c, a) => (c.vrai ? montantMaxi(c.especes, 1, taux(a)) : c.especes), coute = (c, a, mise) => (c.vrai ? fraisParOrdre(taux(a), mise) : 0), MINIMUM = ORDRE_MINIMUM;

// Le réseau coupe au mauvais moment ? Le même ordre repart avec la même clé : il ne passe qu'une fois.
let ouvert = null; async function ordre(chemin, corps) { const sig = chemin + JSON.stringify(corps), k = ouvert && ouvert.sig === sig && Date.now() - ouvert.t < 6e5 ? ouvert.k : cle(); ouvert = { sig, k, t: Date.now() }; const partir = () => envoyer(chemin, { ...corps, cle: k }); try { const r = await partir().catch((e) => { if (e.statut) throw e; return new Promise((f) => setTimeout(f, 900)).then(partir); }); ouvert = null; return r; } catch (e) { if (e.statut && e.statut < 500) ouvert = null; throw e; } }
const rater = (e) => ({ ok: false, motif: e.statut ? e.message : 'La connexion a coupé. Réessayez : l’ordre ne passera qu’une fois.', code: e.code || '' });

export async function acheter(c, id, mise, stop, but) {
  if (!c.vrai) return { ok: exemple.acheter(c, id, mise, stop, but), motif: 'Il ne vous reste pas assez.' };
  try { const premier = !c.achats, r = await ordre('/api/espace/acheter', { symbol: symboleDe(id), montant: mise, stop: prix(id, stop), objectif: prix(id, but) }); await poserArgent(r.portefeuille); if (premier && !c.blocs.includes('actifs')) c.blocs.unshift('actifs'); if (!c.suivis.includes(id)) c.suivis.unshift(id); exemple.garder(c); return { ok: true, prix: r.prix / ech(id), frais: r.frais }; } catch (e) { if (e.code === 'prix') actif(id).muet = actif(id).prix === null; return rater(e); }
}
export async function vendre(c, id) {
  if (!c.vrai) return { ok: true, gain: exemple.vendre(c, id) };
  try { const r = await ordre('/api/espace/vendre', { symbol: symboleDe(id) }); await poserArgent(r.portefeuille); return { ok: true, gain: r.gain, frais: r.frais, recu: r.recu }; } catch (e) { if (e.statut === 404) await compte.relire().catch(() => {}); return rater(e); }
}
export async function sorties(c, id, stop, but) {
  if (!c.vrai) { const p = exemple.position(c, id); if (p) Object.assign(p, { stop, but }); return { ok: !!p }; }
  try { const r = await appeler('/api/espace/sorties', { methode: 'PATCH', corps: { symbol: symboleDe(id), stop: prix(id, stop), objectif: prix(id, but) } }); await poserArgent(r.portefeuille); return { ok: true }; } catch (e) { return rater(e); }
}
export async function recommencer(c) { try { const r = await envoyer('/api/espace/recommencer'); await poserArgent(r.portefeuille); return { ok: true }; } catch (e) { return rater(e); } }
