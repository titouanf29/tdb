// node legers.mjs : aucune règle de style n'oblige le navigateur à revérifier toute la page.
// Quand « :has(…) » porte sur un ancêtre ou un voisin de la cible, chaque élément ajouté dans la page fait relire toutes les cibles possibles. Une cible nommée par une classe : quelques éléments. Une balise nue (td, span, svg) ou « * » : la page entière, à chaque trait redessiné. Mesuré sur la fiche d'un actif, au téléphone : 5 ms par trait, contre 0,4.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = join(dirname(fileURLToPath(import.meta.url)), '..'); let bons = 0, rates = 0; const voir = (quoi, vrai, vu = '') => { if (vrai) bons++; else { rates++; console.log(`RATÉ  ${quoi}${vu ? `\n   ${vu}` : ''}`); } };
// « a, b » et « a > b » se coupent hors des parenthèses et des crochets
const couper = (s, ou) => { const l = []; let n = 0, c = ''; for (const x of s) { if ('(['.includes(x)) n++; if (')]'.includes(x)) n--; if (!n && ou.includes(x)) { if (c.trim()) l.push(c.trim()); c = ''; } else c += x; } if (c.trim()) l.push(c.trim()); return l; };
// ce qui reste d'un maillon sans ses parenthèses : « label:not(.a) » donne « label:not »
const nu = (m) => { let t = '', n = 0; for (const x of m) { if (x === '(') n++; if (!n) t += x; if (x === ')') n--; } return t; };
export const lourde = (selecteur) => couper(selecteur, ',').filter((s) => { const m = couper(s, ' >+~'), cible = m.pop(); return m.some((x) => x.includes(':has(')) && !/[.#[]/.test(nu(cible)) && !/^:is\((?:[.#[][^,()]*,?)+\)$/.test(cible); });
const regles = (css) => { const l = [], t = css.replace(/\/\*[\s\S]*?\*\//g, ''); let c = ''; for (const x of t) { if (x === '{') { l.push(c.trim()); c = ''; } else if (x === '}' || x === ';') c = ''; else c += x; } return l.filter((s) => s && s[0] !== '@'); };

// la règle elle-même, sur des cas connus
for (const s of ['.a:has(.b) .c>*', '.a:has(:checked) i', '.t:has(th[data-c="x"]) tbody td', '.a:has(.b)+div::after', '.a:has(.b) .c,.d:has(.e) button:not(.f)']) voir(`lourde : ${s}`, lourde(s).length === 1, String(lourde(s)));
for (const s of ['.a:has(.b)', '.a:has(.b) .c', '.a .b:has(+.c)', '.a>:checked~i', '.a:has(.b) :is(.c,.d)', '.a:has(.b) [data-x]', 'html:has(.b)', '.a:has(.b) .c::before']) voir(`légère : ${s}`, !lourde(s).length, String(lourde(s)));
let n = 0; for (const d of ['src/facade', 'src/styles']) for (const f of readdirSync(join(ici, d)).filter((x) => x.endsWith('.css'))) for (const s of regles(readFileSync(join(ici, d, f), 'utf8'))) if (s.includes(':has(')) { n++; const l = lourde(s); voir(`${d}/${f}`, !l.length, `${l.join('\n   ')}\n   La cible se nomme par une classe, pas par une balise.`); }
voir('des règles ont bien été lues', n > 40, String(n));
console.log(rates ? `${rates} raté(s), ${bons} bon(s)` : `tout est bon : ${n} règles en « :has », aucune ne fait relire la page`); process.exit(rates ? 1 : 0);
