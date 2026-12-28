// node essais/abime.mjs : un compte dont la base garde des lignes abîmées (sans nom, sans prix, sans argent, sans date) s'ouvre, et ses totaux restent des nombres.
import { serveur } from './compte-vrai.mjs';
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'abime-')), out = join(dos, 'n.mjs');
await build({ stdin: { contents: "export { compte } from './facade/donnees/compte.js'; export { total, gain, valeur } from './facade/espace/compte.js'; export { reel } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const garde = new Map([['tdb_token', 'x.' + Buffer.from(JSON.stringify({ exp: Date.now() / 1000 + 9e5 })).toString('base64') + '.y'], ['tdb_user', JSON.stringify({ id: 7, first_name: 'Léa', email: 'essai@exemple.fr' })]]);
globalThis.localStorage = { getItem: (k) => garde.get(k) ?? null, setItem: (k, v) => garde.set(k, String(v)), removeItem: (k) => garde.delete(k) };
const M = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true }); M.reel.oui = true;

const L = (x) => ({ symbol: 'AAPL', ids: [1], mise: 500, px: 300, prix: 330, stop: null, objectif: null, frais: 0.5, taxe: 0, frais_vente: 0.5, quantite: 1.9, depuis: '2026-12-20T10:00:00', jour: '2026-12-24', ...x });
const F = (x) => ({ id: 1, symbol: 'AAPL', nom: 'Apple', gain: 12.5, mise: 500, le: '2026-12-21T10:00:00', raison: 'vente', ...x });
const reglages = { taille: 100, vue: '', couleur: null, foulard: null, larges: {}, graphe: null, rappels: [], vus: {}, seances: {}, connu: [], profils: {}, gouts: {}, marche: null, motJour: null, encours: null, jeu: {}, atelier: { brouillon: null, reponses: null, phrase: '' }, blocs: null };
const espace = (x = {}) => ({ moi: { id: 7, prenom: 'Léa', email: 'essai@exemple.fr', email_verifie: true, admin: false, premium: false, cree_le: '2026-01-01' }, profil: { niveau: 1, but: 'comprendre', rythme: 'semaines', mondes: ['usa'], bienvenue_vue: true }, reglages, portefeuille: { lignes: [], fermees: [], especes: 1000, matin: 1000, achats: 3, realise: 0, depart: 10000 }, lecons: { lues: [], cles: {} }, jour: { serie: 0, semaine: [], missions: [] }, suivis: [], alertes: [], notes: [], strategies: [], notifications: { non_lues: 0 }, messages: { non_lus: 0 }, limites: {}, ...x });
const CAS = [
  ['une ligne saine', [L()], 1, 1500],
  ['une ligne sans nom', [L(), L({ symbol: null, mise: 200 })], 1, 1500],
  ['une ligne sans prix ni argent', [L(), L({ symbol: 'MSFT', mise: null, px: null, prix: null })], 1, 1500],
  ['une ligne à zéro', [L(), L({ symbol: 'MSFT', mise: 0, px: 0 })], 1, 1500],
  ['de l’argent, mais pas de prix d’achat', [L(), L({ symbol: 'MSFT', mise: 200, px: null })], 2, 1700],
  ['de l’argent, et un prix d’achat à zéro', [L(), L({ symbol: 'MSFT', mise: 200, px: 0, quantite: null, depuis: null })], 2, 1700],
];
let bons = 0, mal = 0; const dit = (ok, quoi) => { if (ok) bons++; else { mal++; console.log('RATÉ', quoi); } };
for (const [nom, lignes, combien, plancher] of CAS) {
  serveur['/api/espace'] = espace({ portefeuille: { ...espace().portefeuille, lignes, fermees: [F(), F({ id: 2, symbol: null }), F({ id: 3, gain: null, mise: null, le: null })] }, suivis: ['AAPL', null], alertes: [{ id: 1, symbol: null, prix: 3, sens: 'sur' }, { id: 2, symbol: 'AAPL', prix: 400, sens: 'sur' }], strategies: [{ id: 1, nom: 'Ancienne', active: true, origine: null }, { id: 2, nom: 'Abîmée', active: false, origine: { quoi: 1 } }] });
  const c = await M.compte.charger().catch((e) => (console.log(e), null)); if (!c) { dit(false, nom + ' : le compte ne s’ouvre pas'); continue; }
  const t = M.total(c); dit(c.positions.length === combien, `${nom} : ${c.positions.length} lignes au lieu de ${combien}`); dit(Number.isFinite(t) && t >= plancher - 1, `${nom} : le total vaut ${t}`);
  dit(c.positions.every((p) => Number.isFinite(M.valeur(p)) && Number.isFinite(M.gain(p))), `${nom} : une ligne n’a pas de valeur`); dit(c.alertes.length === 1 && c.suivis.length === 1 && c.fermees.every((f) => f.id), `${nom} : une alerte, un suivi ou une vente sans nom est resté`);
}
console.log(`${bons} bons, ${mal} ratés`); process.exit(mal ? 1 : 0);
