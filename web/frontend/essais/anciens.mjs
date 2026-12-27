// node anciens.mjs : les iPhone restés avant iOS 16.4, dont Safari ne connaît pas le « regard en arrière » des expressions régulières.
// 1. tete.js le leur apprend : mêmes réponses qu'un navigateur qui sait ; 2. Nord y comprend toujours le langage parlé ; 3. aucun fichier fabriqué ne l'écrit en dur, ni un drapeau trop récent (v, d) : un seul suffirait, et le site ne démarrerait pas ; 4. les seuils des cases s'écrivent comme anciens.js sait les traduire.
import { build, transform } from 'esbuild';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const ici = join(dirname(fileURLToPath(import.meta.url)), '..'), sansRegard = { 'regexp-lookbehind-assertions': false };
let bons = 0, rates = 0; const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}${vu ? `\n   eu  ${vu}` : ''}`); } };

// un monde où RegExp refuse le regard en arrière, comme Safari 16.3, puis la tête de page
const vieux = vm.createContext({}); vm.runInContext(`globalThis.window = globalThis; (() => { const R = RegExp; function V(s, f) { if (/\\(\\?<[=!]/.test(s instanceof R ? s.source : String(s))) throw new SyntaxError('Invalid regular expression: invalid group specifier name'); return new R(s, f); } V.prototype = R.prototype; globalThis.RegExp = V; })()`, vieux);
voir('le vieux navigateur refuse bien le regard en arrière', vm.runInContext("(() => { try { new RegExp('(?<!a)b'); return false; } catch { return true; } })()", vieux));
const { code } = await transform(readFileSync(join(ici, 'src/facade/tete.js'), 'utf8'), { minify: true, target: 'es2015', define: { SEULE: 'true' } }); vm.runInContext(code, vieux);

/* ---------- 1. les mêmes réponses ---------- */
const TEXTES = ['l\'or et l\'argent d\'abord', 'je trade. Il monte ! Et après ? Oui', 'g perdu, jg 3 g de temps', 'aab b ab bab', '', 'à la Bourse de Paris, la Bourse de Paris', 'prix 1.5 et 2. fin', '😀b b😀 ab', 'ca monte pas, il monte pas'];
const FORMES = [["(?<=\\p{L})'(?=\\p{L})", 'gu'], ['(?<=[.!?])\\s+(?=[A-Z])', 'g'], ["(?<![\\p{L}\\p{N}'])(?:g|jg)(?![\\p{L}])", 'giu'], ['(?<!a)b', 'g'], ['(?<!a)b', ''], ['(?<!a )(?<!la )\\b[Bb]ourse', 'g'], ['(?<=\\b(?:ca|il) )monte pas', 'g'], ['(?<!\\d)[.](?!\\d)', 'g'], ['(?<=^|[,;] ?)il', 'g'], ['(?<!a)b', 'y'], ['(?<=a)', 'g']];
const lireTout = `(s, f, t) => JSON.stringify([new RegExp(s, f).test(t), new RegExp(s, f).exec(t), t.match(new RegExp(s, f)), t.replace(new RegExp(s, f), (m, k) => '<' + m + '>'), t.split(new RegExp(s, f)), t.search(new RegExp(s, f)), f.includes('g') ? [...t.matchAll(new RegExp(s, f))].map((m) => [m.index, m[0]]) : 0, (() => { const r = new RegExp(s, f), l = []; for (let k = 0; k < 5; k++) l.push([!!r.exec(t), r.lastIndex]); return l; })(), new RegExp(s, f) instanceof RegExp, new RegExp(new RegExp('a', 'g')).flags])`;
const neuf = eval(lireTout), ancien = vm.runInContext(lireTout, vieux); let pareils = 0;
for (const [s, f] of FORMES) for (const t of TEXTES) { const a = neuf(s, f, t), b = ancien(s, f, t); if (a === b) pareils++; else voir(`/${s}/${f} sur « ${t} »`, false, `${b}\n   au lieu de  ${a}`); }
voir(`${FORMES.length * TEXTES.length} lectures, toutes pareilles`, pareils === FORMES.length * TEXTES.length, `${pareils} pareilles`);
// au milieu d'une expression, le regard disparaît, et le reste marche
voir('au milieu : plus large, sans casser', vm.runInContext(`new RegExp('x(?<!y)z|(?<!sans )surprise|choc').test('sans surprise') && new RegExp('[(](?<=\\\\()a').test('(a')`, vieux));

/* ---------- 2. Nord et le langage parlé ---------- */
const r = await build({ absWorkingDir: ici, bundle: true, write: false, format: 'iife', globalName: 'ORAL', logLevel: 'error', supported: sansRegard, entryPoints: ['src/facade/espace/oral.js'] }), ici2 = vm.createContext({}); vm.runInContext(r.outputFiles[0].text, ici2); vm.runInContext(r.outputFiles[0].text, vieux);
const DITS = ['jpeu perdre combien', 'c kan ke sa ouvre', 'ya til des frais ?', 'g perdu 200 balles', 'wesh nord c koi le rsi', 'le btc il monte ou quoi', 'jcomprend rien', 'g envie den finir', 'on ma arnaké sur 1 plateforme', 'trading ça marche comment', 'le gang des traders', 'est ce que je peu perdre plus que ma mise', 'dis nord est ce que l’or monte', 'C KOI UN PIP', 'Je suis au Luxembourg, est-ce grave ?', 'jsp koi faire', "l'or est ce que la plateforme bloque"];
for (const t of DITS) { const q = `ORAL.oral(${JSON.stringify(t)})`, a = vm.runInContext(q, ici2), b = vm.runInContext(q, vieux); voir(`« ${t} » se lit pareil`, a === b, `${b}\n   au lieu de  ${a}`); }

/* ---------- 3. ce qui est fabriqué ---------- */
const acorn = await import('acorn').catch(() => null), tous = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? tous(join(d, f.name)) : /\.js$/.test(f.name) ? [join(d, f.name)] : [])) : []);
const fichiers = [...tous(process.env.DIST || join(ici, 'public/facade')), ...tous(join(ici, '.next/static/chunks'))]; let lus = 0; const mauvais = [];
if (acorn) for (const f of fichiers) { const t = readFileSync(f, 'utf8'); acorn.parse(t, { ecmaVersion: 'latest', sourceType: /\bimport\b|\bexport\b/.test(t) ? 'module' : 'script', allowHashBang: true, onToken: (k) => { if (k.type.label === 'regexp' && (/\(\?<[=!]/.test(k.value.pattern) || /[vd]/.test(k.value.flags))) mauvais.push(`${f.replace(ici + '/', '')} : /${k.value.pattern.slice(0, 80)}/`); } }); lus++; }
voir(`aucun regard en arrière écrit en dur (${lus} fichiers lus)`, !mauvais.length, [...new Set(mauvais)].slice(0, 6).join('\n   ')); if (!lus) console.log('   rien de fabriqué à lire : node scripts/facade.mjs d’abord');

/* ---------- 4. les seuils des cases ---------- */
// src/facade/anciens.js traduit « @container (min-width:…) » en px ou en rem, et rien d'autre : une autre écriture s'appliquerait partout, tout le temps
const feuilles = readdirSync(join(ici, 'src/facade')).filter((f) => /\.css$/.test(f)); let conditions = 0;
for (const f of feuilles) for (const [ligne] of readFileSync(join(ici, 'src/facade', f), 'utf8').matchAll(/@container[^{]*/g)) { conditions++; voir(`${f} : « ${ligne.trim()} » se traduit`, /^@container ?\((?:min|max)-width: ?[\d.]+(?:px|rem)\)(?: and \((?:min|max)-width: ?[\d.]+(?:px|rem)\))*$/.test(ligne.trim()), ligne.trim()); }
voir(`${conditions} seuils de case lus`, conditions > 30, String(conditions));
console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
