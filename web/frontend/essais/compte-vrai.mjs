// Un vrai compte fabriqué, un serveur imité, et Nord en entier (repondreA), sans navigateur : pour resultat.mjs, mots.mjs et pourquoi.mjs.
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'vrai-')), out = join(dos, 'n.mjs');
await build({ stdin: { contents: "export { repondreA } from './facade/espace/parler.js'; export { enDanger } from './facade/nord.js'; export { demandeDeResultat } from './facade/espace/resultat.js'; export { ancien, nouveau, total } from './facade/espace/compte.js'; export { actif, reel } from './facade/mondes.js'; export { brut } from './facade/espace/simple.js'; export { lirePresse } from './facade/donnees/presse.js'; export { presseSur, lien } from './facade/espace/presse-sur.js'; export { ordreFerme, prixFige } from './facade/espace/ferme.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const rien = () => {}, faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'matches' ? false : k === 'then' ? undefined : faux), apply: () => faux, construct: () => faux });
Object.assign(globalThis, { window: globalThis, document: faux, matchMedia: () => ({ matches: false, addEventListener: rien }), innerWidth: 390, innerHeight: 844, addEventListener: rien, localStorage: { getItem: () => null, setItem: rien, removeItem: rien }, sessionStorage: { getItem: () => null, setItem: rien, removeItem: rien }, location: { hash: '', pathname: '/nord', search: '' }, history: {} });
// le serveur : ce que chaque adresse répond ; toute autre adresse est muette
export const serveur = {}; globalThis.fetch = async (chemin) => { const [a, q = ''] = String(chemin).split('?'), r = serveur[a], d = typeof r === 'function' ? r(new URLSearchParams(q)) : r; return d === undefined ? { ok: false, status: 503, json: async () => ({ detail: 'muet' }) } : { ok: true, status: 200, json: async () => d }; };
export const N = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
/** Le jour d'aujourd'hui à Paris, comme le serveur date un prix. lu(id, …) : ce prix vient d'être lu, avec sa séance. */
export const JOUR = Date.parse(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(Date.now())), lu = (id, x = {}) => Object.assign(N.actif(id), { jour: JOUR, lu: Date.now(), ...x });
/** lignes : [id, mise, prix d'achat, prix d'aujourd'hui, frais, dont taxe, frais de la vente à venir] ; limites : le courtier choisi et son tarif ; ventes : [id, nom, résultat, mise] ; bilan : ce que le serveur sait de toutes les ventes, null s'il ne répond pas. */
export function compte({ niveau = 0, lignes = [], ventes = [], frais = 0, bilan, ajout = 0, matin, limites } = {}) {
  N.reel.oui = true; const c = N.nouveau({ ici: 'usa', pseudo: 'Léa', mondes: ['usa', 'crypto', 'or'], niveau, but: 'comprendre' }), gain = ventes.reduce((s, v) => s + v[2], 0);
  for (const [id, , , prix] of lignes) lu(id, { prix, v: N.actif(id).v ?? 0 });
  Object.assign(c, { vrai: true, email: 'essai@exemple.fr', depart: 10000, courbes: {}, limites: limites || {}, positions: lignes.map(([id, mise, px, , f = 0, taxe = 0, fraisVente = f - taxe], i) => ({ id, ids: [i + 1], mise, px, stop: null, but: null, frais: f, taxe, fraisVente, fraisFixe: 0, taxeRendue: 0, depuis: `2026-12-2${i}T10:00:00` })), fermees: ventes.map(([id, nom, g, mise = 100], i) => ({ n: i + 1, id, symbol: id, nom, gain: g, mise, le: '2026-12-24T10:00:00', raison: 'vente' })), achats: lignes.length + ventes.length, especes: +(10000 + ajout + gain - lignes.reduce((s, l) => s + l[1] + (l[4] || 0), 0)).toFixed(2) });
  c.matin = matin ?? N.total(c); const tout = { ventes: ventes.length, gagnantes: ventes.filter((v) => v[2] > 0).length, gain: +gain.toFixed(2), frais }; serveur['/api/nord/bilan'] = bilan === null ? undefined : (q) => { const s = q.get('actif'); if (!s) return bilan || tout; const l = ventes.filter((v) => s.toLowerCase().startsWith(v[0].slice(0, 3))); return { ventes: l.length, gagnantes: l.filter((v) => v[2] > 0).length, gain: +l.reduce((t, v) => t + v[2], 0).toFixed(2), frais: l.length ? frais : 0 }; }; return c;
}
const ctx = (c) => ({ c, humeur: rien, viser: rien, aller: rien, rafraichir: rien, garder: rien, dire: rien, tiroir: rien, racine: faux });
/** Ce que Nord répond vraiment : le danger d'abord, comme dans la conversation, puis tout le reste. */
export async function demander(c, q) { const d = N.enDanger(q); if (d) return { dit: d, liens: [], grave: true }; const r = await N.repondreA(ctx(c), q, []); return { ...r, liens: r.liens.map(([t, l]) => `${t} → ${l}`) }; }
