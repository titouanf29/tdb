// node oral.mjs : ce que les gens tapent (« jpeu perdre combien ») est remis en français avant que Nord ne lise. 1. les tournures connues ; 2. un texte déjà français ressort tel quel : tous ceux du site y passent ; 3. un bouton touché envoie son texte à Nord : mis en page, il se relit comme il a été écrit ; 4. un appel à l'aide en « SMS » reste un appel à l'aide.
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ici = join(dirname(fileURLToPath(import.meta.url)), '..'), dos = mkdtempSync(join(tmpdir(), 'oral-')), out = join(dos, 'o.mjs');
const nord = { name: 'nord', setup(b) { b.onResolve({ filter: /\/nord$/ }, (a) => ({ path: join(a.resolveDir, a.path + '.ts') })); } };
await build({ absWorkingDir: ici, bundle: true, format: 'esm', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error', plugins: [nord], banner: { js: "import { createRequire } from 'node:module'; const require = createRequire(import.meta.url); for (const [k, v] of Object.entries({ window: globalThis, matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {}, innerWidth: 390, location: { hash: '', search: '', pathname: '' } })) globalThis[k] ??= v;" }, define: { SEULE: 'true', IMAGES: '{}', 'process.env.NODE_ENV': '"production"' }, external: ['./prix-*'], stdin: { resolveDir: ici, loader: 'tsx', contents: `
  export { oral } from './src/facade/espace/oral.js'; export { enDanger, typo, lire as relire } from './src/facade/nord.js'; export { MOTS } from './src/facade/espace/mots.js'; export { PRECIS } from './src/facade/espace/precis.js'; export { CHARGEURS } from './src/lib/cours/lecons';` } });
const { oral, enDanger, typo, relire, MOTS, PRECIS, CHARGEURS } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bons = 0, rates = 0; const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}${vu ? `\n   eu  ${vu}` : ''}`); } };

const TOURNURES = [
  ['jpeu perdre combien', 'je peux perdre combien'], ['kel action acheter', 'quel action acheter'], ['c kan ke sa ouvre', "c'est quand que ça ouvre"], ['ya til des frais ?', 'y a-t-il des frais ?'], ['cmt vendre', 'comment vendre'], ['pk sa baisse', 'pourquoi ça baisse'], ['pq le btc chute', 'pourquoi le btc chute'],
  ['c koi un pip', "c'est quoi un pip"], ["c'est koi le levier", "c'est quoi le levier"], ['kesako un stop', "c'est quoi un stop"], ['keske le spread', "qu'est-ce que le spread"], ['est ce que je peu perdre plus que ma mise', 'est-ce que je peux perdre plus que ma mise'], ['jveu vendre mon or', 'je veux vendre mon or'], ['g perdu 50 euros', "j'ai perdu 50 euros"], ['chui débutant', 'je suis débutant'],
  ['sa veut dire quoi', 'ça veut dire quoi'], ['wesh nord c koi le rsi', "c'est quoi le rsi"], ['le btc il monte ou quoi', 'le btc il monte'], ['combi1 sa coute', 'combien ça coute'], ['jcomprend rien', 'je comprends rien'], ['il faux koi pour commencer', 'il faut quoi pour commencer'], ['jarrive pas a vendre', "j'arrive pas a vendre"], ['mon argen est ou', 'mon argent est ou'], ['ajd sa monte ?', "aujourd'hui ça monte ?"],
  // « aide-moi à vendre » demande comment vendre ; « aide-moi à faire de l'argent » a sa réponse, et reste tel quel
  ['aide-moi à vendre', 'comment vendre'], ['aide moi a placer mon stop', 'comment placer mon stop'], ['tu peux m\'aider à créer une stratégie ?', 'comment créer une stratégie ?'], ['aide-moi à comprendre le levier', 'explique-moi le levier'],
  ["aide-moi à faire de l'argent", "aide-moi à faire de l'argent"], ['aide-moi à faire de l’argent', "aide-moi à faire de l'argent"], ['aide moi a gagner', 'aide moi a gagner'], ['aide-moi à choisir', 'aide-moi à choisir'], ['aide moi a bien commencer', 'aide moi a bien commencer'],
  ['je mennuie', "je m'ennuie"], ['comparer or et bitcoin', "comparer l'or et bitcoin"], ['comparer or argent', "comparer l'or l'argent"],
  // on est perdu, on cherche un endroit : ces phrases-là se tapent vite
  ['jsui paumé', 'je suis paumé'], ['je c pas quoi faire', 'je sais pas quoi faire'], ['jy connai rien', "j'y connais rien"], ['tou est compliqué', 'tout est compliqué'], ['ou je voi mes alertes', 'ou je vois mes alertes'], ['comment je suprime mon compte', 'comment je supprime mon compte'], ['sa veu dire koi 67', 'ça veut dire quoi 67'], ['ou est ce quon voit les prix', "ou est-ce qu'on voit les prix"],
  // un sigle reste un sigle, et une phrase criée se lit quand même
  ['action SA', 'action SA'], ['CB ou virement', 'CB ou virement'], ['C KOI UN PIP', "c'est quoi un pip"],
];
for (const [tape, voulu] of TOURNURES) voir(`« ${tape} » → « ${voulu} »`, oral(tape) === voulu, oral(tape));

// les textes du site : les 37 leçons, leurs questions, les mots expliqués, les questions déjà bien écrites
const phrases = new Set(), net = (t) => t.replace(/<[^>]*>/g, '').replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim(), ajouter = (t) => { for (const p of net(t).split(/(?<=[.!?…:;]) (?=\S)/)) if (/\p{Ll}/u.test(p) && p.length > 3) phrases.add(p); };
const lire = (x, cle = '') => { if (typeof x === 'string') { if (!['t', 'type', 'couleur', 'href', 'humeur', 'slug', 'v', 'bonne', 'en', 'cle'].includes(cle) && / /.test(x)) ajouter(x); } else if (Array.isArray(x)) x.forEach((y) => lire(y, cle)); else if (x && typeof x === 'object' && !x.$$typeof) for (const [k, v] of Object.entries(x)) if (!['bougies', 'el'].includes(k)) lire(v, k); };
for (const n of Object.keys(CHARGEURS)) lire((await CHARGEURS[n]()).default); lire(MOTS); lire(PRECIS);
let changees = 0; for (const p of phrases) { const o = oral(p); if (o.toLowerCase() !== p.toLowerCase().replace(/bitcoins/g, 'bitcoin')) { changees++; if (changees < 16) console.log(`CHANGÉ  ${p}\n     →  ${o}`); } }
voir(`les ${phrases.size} phrases du site ressortent telles quelles`, !changees && phrases.size > 5000, `${changees} changées`);

// la mise en page : ses liants et ses espaces ne se voient pas, et ne changent pas ce que Nord comprend
const serre = (t) => relire(t).replace(/ /g, ''); let autres = 0; for (const p of phrases) if (serre(typo(p)) !== serre(p)) { autres++; if (autres < 9) console.log(`RELU AUTREMENT  ${p}\n     →  ${relire(typo(p))}`); }
voir('mises en page, elles se relisent pareil', !autres, `${autres} relues autrement`);
for (const t of ['Scanner les États-Unis', 'Et si on allait aux Pays-Bas ?', 'Montrez-moi l’Europe, puis le Royaume-Uni']) voir(`« ${t} » ne se coupe pas au trait d'union`, /[a-z]\u2060-\u2060[A-Z]/.test(typo(t)) && serre(typo(t)) === serre(t), JSON.stringify(typo(t)));

// l'aide : en français, Nord la reconnaît ; en « SMS » aussi
for (const t of ['g envie den finir', 'jveu mourir', "g plu envi de vivre", 'jveu en finir', 'chui accro au trading', "jarrive plus a marreter de trader", 'on ma arnaké sur 1 plateforme', 'g des dettes et jcontinu a trader', 'aide-moi à arrêter de jouer', 'aide moi a arreter de trader', 'aide moi a decrocher du trading']) voir(`appel à l'aide : « ${t} »`, !!enDanger(oral(t)) || !!enDanger(t), oral(t));
console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
