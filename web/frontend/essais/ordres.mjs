// « vends la moitié d'Apple », « vends 30 % nvda », « je peux vendre juste une partie ? » : la part que Nord comprend, et ce qu'il répond. Sans navigateur. Usage : node ordres.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compte, demander, N } from './compte-vrai.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'ordres-')), out = join(dos, 'o.mjs');
await build({ stdin: { contents: "export { entendre } from './facade/espace/ordres.js'; export { reel } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const { entendre, reel } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true }); reel.oui = true;
let bons = 0, rates = 0; const net = (t) => String(t || '').replace(/<[^>]*>/g, '').replace(/[\u00a0\u202f]/g, ' '), voir = (quoi, ok, vu) => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${vu}`); } };

// la phrase, l'actif, et la part : un nombre, « ? » s'il faut la choisir, « 500 € », ou rien quand on vend tout
const PHRASES = [
  ["vends la moitié d'apple", 'aapl', .5], ['vendre la moitié de mes apple', 'aapl', .5], ['je veux vendre la moitié de mon bitcoin', 'btc', .5], ['vends un quart de tesla', 'tsla', .25], ["vends les trois quarts de l'or", 'or', .75], ['vends un tiers de nvidia', 'nvda', 1 / 3],
  ['vends 30 % de nvidia', 'nvda', .3], ['vendre 25% apple', 'aapl', .25], ['vends 12,5 % de bitcoin', 'btc', .125], ['vends 3/4 apple', 'aapl', .75], ["vends une partie d'apple", 'aapl', '?'], ['vends juste un bout de mon bitcoin', 'btc', '?'],
  ["vends 500 € d'apple", 'aapl', '500 €'], ['vendre 200 euros de bitcoin', 'btc', '200 €'], ['vends apple', 'aapl', null], ['vends tout apple', 'aapl', null], ['vends ma ligne apple', 'aapl', null], ['vends 100 % apple', 'aapl', null],
  ['vends la moitié', null, .5], ['je veux vendre une partie', null, '?'], ['vends', null, null],
];
for (const [q, id, part] of PHRASES) { const o = entendre(q), p = o?.part, vu = !o ? 'rien' : `${o.geste} ${o.actifs[0]?.id || '-'} ${!p ? 'tout' : p.euros ? `${p.euros} €` : p[0] || '?'}`, voulu = `vendre ${id || '-'} ${part === null ? 'tout' : part}`; voir(`« ${q} »`, vu === voulu, `${vu}, au lieu de ${voulu}`); }
// ce qui n'est pas un ordre n'en devient pas un
for (const q of ['dois-je vendre la moitié de mes apple', 'faut-il vendre une partie', 'comment vendre une partie', 'pourquoi vendre la moitié', "la moitié des traders perdent de l'argent"]) voir(`« ${q} » n'est pas un ordre`, !entendre(q), JSON.stringify(entendre(q)));

const DEUX = { lignes: [['aapl', 1500, 200, 204, 1.5], ['btc', 800, 90000, 91000, .8]] }, UNE = { lignes: [['aapl', 1500, 200, 204, 1.5]] };
const essai = async (quoi, o, niveau, q, veut, jamais = /$^/) => { const r = await demander(compte({ ...o, niveau }), q), t = net(r.dit) + ' | ' + r.liens.map(net).join(' | '); voir(`${quoi}, niveau ${niveau}, « ${q} »`, veut.test(t) && !jamais.test(t), t); };
for (const n of [0, 1, 2]) {
  await essai('une part, un actif nommé', DEUX, n, "vends la moitié d'apple", /^La vente est prête : rien ne part avant que vous validiez\./); await essai('une partie, sans dire laquelle', DEUX, n, "vends une partie d'apple", /^La vente est prête\. Choisissez combien :/);
  await essai('une part, sans dire de quoi', DEUX, n, 'vends la moitié', /^Quelle ligne \? \| Apple.*Bitcoin/); await essai('une part, et une seule ligne', UNE, n, 'vends la moitié', /^La vente est prête :/);
  await essai('rien à vendre', {}, n, 'comment vendre une partie ?', /on peut vendre une partie.*rien à vendre/i); await essai('un avis', UNE, n, 'je dois vendre la moitié ?', /./, /^Oui\b/);
}
await essai('comment faire', UNE, 0, 'je peux vendre juste une partie ?', /^La vente est prête\. Choisissez combien/); await essai('comment faire', UNE, 0, 'comment vendre une partie ?', /^Oui\. Écrivez-moi « vends la moitié »/); await essai('comment faire', UNE, 1, 'comment vendre une partie ?', /^Oui : « Vendre », sur votre accueil.*tout, la moitié ou un quart/); await essai('comment faire', UNE, 2, 'comment vendre une partie ?', /25, 50, 75 ou 100 %/);
void N; console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
