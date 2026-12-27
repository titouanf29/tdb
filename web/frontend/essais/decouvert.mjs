// La vente à découvert, en chiffres : ce qu'elle vaut quand le prix bouge, le double qui la referme, deux lignes sur un même actif, la moitié rachetée, et les mots de chaque côté. Sans navigateur. Usage : node decouvert.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'decouvert-')), out = join(dos, 'd.mjs');
await build({ stdin: { contents: "export * as C from './facade/espace/compte.js'; export * as D from './facade/espace/decouvert.js'; export { actif } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const rien = () => {}, faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : faux), apply: () => faux, construct: () => faux }); Object.assign(globalThis, { window: globalThis, document: faux, matchMedia: () => ({ matches: false, addEventListener: rien }), addEventListener: rien }); // ce que la page a, et que Node n'a pas
const { C, D, actif } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bons = 0, rates = 0; const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } }, pres = (a, b, e = .006) => Math.abs(a - b) < e;
const neuf = (niveau = 1) => C.nouveau({ ici: 'usa', pseudo: 'Léa', mondes: ['usa', 'crypto', 'or'], niveau, but: 'comprendre' }), a = actif('aapl'), au = (x) => { a.prix = x; }, net = (t) => String(t).replace(/<[^>]*>/g, '').replace(/[\u00a0\u202f]/g, ' ').replace(/\s+/g, ' ').trim();

// une vente à découvert de 250 € à 200 : dix pour cent de moins rapportent 25 €, dix de plus les coûtent
const c = neuf(); au(200); C.acheter(c, 'aapl', 250, 210, 180, 'SHORT'); const p = C.laLigne(c, 'aapl', 'SHORT');
voir('la ligne est à découvert, sans levier, avec sa limite', p.sens === 'SHORT' && p.decouvert && p.levier === 1 && p.liquidation === 400 && C.dIci(p) && !C.position(c, 'aapl'), p); voir('la mise est sortie du compte', c.especes === 9750 && pres(C.total(c), 10000), c.especes);
for (const [x, v] of [[200, 250], [180, 275], [220, 225], [100, 375], [300, 125], [400, 0], [900, 0]]) { au(x); voir(`à ${x}, elle vaut ${v}`, pres(C.valeur(p), v) && pres(C.gain(p), v - 250), C.valeur(p)); }
au(180); voir('elle pèse sur le marché ce qu’il faudrait racheter, en négatif', pres(C.poids(p), -225), C.poids(p)); voir('au stop, à l’objectif : le bon signe', C.vendue(p, p.stop) < 0 && C.vendue(p, p.but) > 0, [C.vendue(p, p.stop), C.vendue(p, p.but)]);
// une deuxième, plus haut : le prix d'entrée est la moyenne des titres, et la limite suit
au(220); C.acheter(c, 'aapl', 250, 240, 180, 'SHORT'); const titres = 250 / 200 + 250 / 220; voir('la moyenne se compte en titres', pres(p.px, 500 / titres, 1e-9) && pres(p.liquidation, 1000 / titres, 1e-9) && p.mise === 500 && c.positions.length === 1, p); au(200); voir('et la valeur est la somme des deux', pres(C.valeur(p), 250 + 250 * (1 + 20 / 220)), C.valeur(p));
// un achat du même actif : deux lignes, chacune de son côté, et les gestes ne se trompent pas
C.acheter(c, 'aapl', 300, 190, 230); voir('un achat et une vente à découvert vivent côte à côte', c.positions.length === 2 && C.laLigne(c, 'aapl').mise === 300 && C.laLigne(c, 'aapl', 'SHORT').mise === 500, c.positions);
const avant = C.total(c); C.vendre(c, 'aapl', 1); voir('vendre referme l’achat, pas l’autre', c.positions.length === 1 && c.positions[0].decouvert && pres(C.total(c), avant), c.positions); const v0 = C.valeur(p); C.vendre(c, 'aapl', .5, 'SHORT'); voir('racheter la moitié rend la moitié', p.mise === 250 && pres(C.valeur(p), v0 / 2, .02) && pres(C.total(c), avant, .02), [p.mise, C.valeur(p), C.total(c)]); C.vendre(c, 'aapl', 1, 'SHORT'); voir('puis le reste', !c.positions.length && pres(c.especes, avant, .02), c.especes);
// ce que l'on lit
au(200); C.acheter(c, 'aapl', 250, 210, 180, 'SHORT'); const q = net(C.quantite(c.positions[0])); voir('la quantité dit de quel côté', /^\d+,\d+ titres? à découvert$/.test(q), q); C.acheter(c, 'eurusd', 250, 1.3, 1, 'SHORT'); const q2 = net(C.quantite(C.laLigne(c, 'eurusd', 'SHORT'))); voir('une devise se compte en euros', q2 === '250 € à découvert', q2);
for (const n of [0, 1, 2]) {
  const m = neuf(n), l = net(D.coteDit(m, 'LONG')), s = net(D.coteDit(m, 'SHORT')); voir(`niveau ${n} : le risque se dit avant de vendre à découvert`, /perdre/.test(s) && /en vrai|En réel/.test(s) && /data-dec/.test(D.coteDit(m, 'SHORT')), s); voir(`niveau ${n} : et l’achat garde ses mots`, n === 2 ? l === '' : /Au pire, vous perdez votre mise/.test(l), l);
  voir(`niveau ${n} : deux boutons, un seul pressé`, (D.choixCote(m, 'SHORT').match(/aria-pressed="true"/g) || []).length === 1 && /data-cote="SHORT" aria-pressed="true"/.test(D.choixCote(m, 'SHORT')), D.choixCote(m, 'SHORT')); voir(`niveau ${n} : rien en face, rien à dire`, D.dejaEnFace(m, a, 'LONG') === '' && D.dejaEnFace(m, a, 'SHORT') === '');
  C.acheter(m, 'aapl', 200, 210, 180, 'SHORT'); const f = net(D.dejaEnFace(m, a, 'LONG')); voir(`niveau ${n} : acheter quand on a vendu à découvert, cela se dit`, /découvert/i.test(f) && /200 €/.test(f) && /data-fermer-face="SHORT"/.test(D.dejaEnFace(m, a, 'LONG')) && D.dejaEnFace(m, a, 'SHORT') === '', f);
}
voir('refermer : un mot de chaque côté', D.refermer('LONG') === 'Vendre' && D.refermer('SHORT') === 'Refermer' && net(D.motsDe('SHORT').demande(a)) === 'Refermer la vente sur Apple ?' && net(D.motsDe('LONG').demande(a)) === 'Vendre Apple ?', [D.motsDe('SHORT').demande(a), D.motsDe('LONG').demande(a)]);
console.log(rates ? `${rates} ratées, ${bons} bonnes` : `tout est bon : ${bons} vérifications`); process.exit(rates ? 1 : 0);
