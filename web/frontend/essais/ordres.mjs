// « vends la moitié d'Apple », « vends 30 % nvda », « je peux vendre juste une partie ? » : la part que Nord comprend, et ce qu'il répond. « achète 100 € de bitcoin », « mets 50 € sur l'or » : la somme. Sans navigateur. Usage : node ordres.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compte, demander, N } from './compte-vrai.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'ordres-')), out = join(dos, 'o.mjs');
await build({ stdin: { contents: "export { entendre, hesite } from './facade/espace/ordres.js'; export { reel } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const { entendre, hesite, reel } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true }); reel.oui = true;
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

// ce que l'on veut acheter, et pour combien : des euros, des dollars, un nombre de titres, ou rien de dit
const ACHATS = [
  ['achète 100 € de bitcoin', 'btc', '100 €'], ["acheter 50 euros d'or", 'or', '50 €'], ["mets 50 euros sur l'or", 'or', '50 €'], ['place 100 € en bitcoin', 'btc', '100 €'], ['investis 300 dans apple', 'aapl', '300 €'], ['je prends 200 € de tesla', 'tsla', '200 €'],
  ['achète pour 1 000 € de nvidia', 'nvda', '1000 €'], ['achète 1.000 € de nvidia', 'nvda', '1000 €'], ['achète 1k€ de bitcoin', 'btc', '1000 €'], ["achète 12,50 € d'apple", 'aapl', '12.5 €'], ['achat bitcoin 100€', 'btc', '100 €'], ['achète 50 balles de bitcoin', 'btc', '50 €'], ['achète 250 nvidia', 'nvda', '250 €'], ['achète pour 100 euros fictifs de bitcoin', 'btc', '100 €'],
  ['achète 500 $ de tesla', 'tsla', '500 $'], ['achète 100 dollars de bitcoin', 'btc', '100 $'], ['achète 2 apple', 'aapl', '2 titres'], ['achète 2 actions apple', 'aapl', '2 titres'], ['achète 10 titres nvidia', 'nvda', '10 titres'], ['achète 0,01 bitcoin', 'btc', '0.01 titres'], ['achète apple', 'aapl', 'rien'], ['achète une action apple', 'aapl', 'rien'], ['je veux acheter apple', 'aapl', 'rien'],
];
for (const sec of [false, true]) for (const [q, id, somme] of ACHATS) { const o = entendre(q, sec), s = o?.somme, vu = !o ? 'rien compris' : `${o.geste} ${o.actifs[0]?.id || '-'} ${!s ? 'rien' : s.euros ? `${s.euros} €` : s.dollars ? `${s.dollars} $` : `${s.titres} titres`}`, voulu = `acheter ${id} ${somme}`; voir(`« ${q} »${sec ? ', à qui trade déjà' : ''}`, vu === voulu, `${vu}, au lieu de ${voulu}`); }
for (const q of ['dois-je acheter 100 € de bitcoin', 'faut-il acheter apple', "pourquoi acheter de l'or", 'combien acheter de bitcoin ?', 'comment acheter 100 € de bitcoin']) voir(`« ${q} » n'est pas un achat`, entendre(q)?.geste !== 'acheter', JSON.stringify(entendre(q)?.geste));

// entre deux actifs, il ne choisit pas : il les met côte à côte
for (const [q, ids] of [
  ['or ou btc ?', 'or btc'], ["lequel est le mieux, l'or ou le bitcoin ?", 'or btc'], ['quel est le mieux entre or et btc', 'or btc'], ["plutôt apple ou tesla", 'aapl tsla'], ["j'achète l'or ou le bitcoin ?", 'or btc'], ['faut-il acheter apple ou nvidia', 'aapl nvda'], ['je prends apple, tesla ou nvidia ?', 'aapl tsla nvda'],
  ["entre l'or et le bitcoin, lequel est le mieux ?", 'or btc'], ['comment choisir entre apple et nvidia', 'aapl nvda'], ["l'or ou l'argent ?", 'or argent'], ['différence entre btc et eth', 'btc eth'],
]) { const o = hesite(q); voir(`« ${q} » : entre deux`, o?.map((a) => a.id).join(' ') === ids && entendre(q)?.geste === 'comparer', o?.map((a) => a.id).join(' ') || 'rien'); }
for (const q of ['long ou short ?', 'acheter ou vendre ?', 'le bitcoin monte ou baisse ?', 'apple monte ou descend', "gagner de l'argent ou en perdre", "le lien entre l'or et le bitcoin", "pourquoi l'or ou le bitcoin montent", 'action ou crypto ?', "ou en est l'or", 'stop ou objectif', "mets une alerte sur l'or ou le bitcoin", 'btc ou pas']) voir(`« ${q} » n'est pas un choix entre deux actifs`, entendre(q)?.geste !== 'comparer', JSON.stringify(hesite(q)?.map((a) => a.id)));

const DEUX = { lignes: [['aapl', 1500, 200, 204, 1.5], ['btc', 800, 90000, 91000, .8]] }, UNE = { lignes: [['aapl', 1500, 200, 204, 1.5]] };
const essai = async (quoi, o, niveau, q, veut, jamais = /$^/) => { const r = await demander(compte({ ...o, niveau }), q), t = net(r.dit) + ' | ' + r.liens.map(net).join(' | '); voir(`${quoi}, niveau ${niveau}, « ${q} »`, veut.test(t) && !jamais.test(t), t); };
for (const n of [0, 1, 2]) {
  await essai('une part, un actif nommé', DEUX, n, "vends la moitié d'apple", /^La vente est prête : rien ne part avant que vous validiez\./); await essai('une partie, sans dire laquelle', DEUX, n, "vends une partie d'apple", /^La vente est prête\. Choisissez combien :/);
  await essai('une part, sans dire de quoi', DEUX, n, 'vends la moitié', /^Quelle ligne \? \| Apple.*Bitcoin/); await essai('une part, et une seule ligne', UNE, n, 'vends la moitié', /^La vente est prête :/);
  await essai('rien à vendre', {}, n, 'comment vendre une partie ?', /on peut vendre une partie.*rien à vendre/i); await essai('un avis', UNE, n, 'je dois vendre la moitié ?', /./, /^Oui\b/);
}
for (const n of [0, 1, 2]) { await essai('trop pour le compte', UNE, n, "achète 50000 € d'apple", /^Il vous reste 8 498,50 €.* : pas assez pour 50 000 €\./); await essai('trop peu', UNE, n, 'achète 5 € de bitcoin', /^Un achat commence à 10 €\./); }
for (const n of [0, 1]) { await essai('entre deux', UNE, n, 'or ou btc ?', /^Lequel choisir, c’est à vous de le dire\. /, /Choisir la somme/); await essai('la différence', UNE, n, 'différence entre btc et eth', /./, /Lequel choisir|Je n’ai pas la réponse/); }
await essai('la somme dite', UNE, 2, 'achète 0,01 bitcoin', /^Ordre sur le bitcoin.* : [\d ,]+ €, soit 0,01 BTC\./); await essai('la somme dite', UNE, 2, 'achète 2 actions apple', /^Ordre sur Apple.* : [\d ,]+ €, soit 2 titres\./); await essai('sans somme', UNE, 2, 'achète apple', /^Ordre sur Apple, à [^:]*\./);
await essai('comment faire', UNE, 0, 'je peux vendre juste une partie ?', /^La vente est prête\. Choisissez combien/); await essai('comment faire', UNE, 0, 'comment vendre une partie ?', /^Oui\. Écrivez-moi « vends la moitié »/); await essai('comment faire', UNE, 1, 'comment vendre une partie ?', /^Oui : « Vendre », sur votre accueil.*tout, la moitié ou un quart/); await essai('comment faire', UNE, 2, 'comment vendre une partie ?', /25, 50, 75 ou 100 %/);
void N; console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
