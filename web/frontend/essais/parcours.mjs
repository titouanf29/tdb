// parcours.mjs : le parcours de chacun, sans navigateur : sept leçons par marché et par profil, sans doublon, qui existent toutes. Qui débute lit la courbe d'abord, puis les bougies, avant toute leçon qui en montre. Usage : node parcours.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import './compte-vrai.mjs'; // la page que ces modules attendent

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'parcours-')), out = join(dos, 'p.mjs'); let bons = 0, rates = 0;
const voir = (quoi, ok, vu) => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${JSON.stringify(vu)}`); } };
await build({ stdin: { contents: "export { nouveau, route, prochaine, leconsDe } from './facade/espace/compte.js'; export { MONDES, LECONS } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const P = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });

for (const m of P.MONDES) for (const niveau of [0, 1, 2]) {
  const c = P.nouveau({ ici: m.id, pseudo: 'Léa', mondes: [m.id], niveau, but: 'comprendre' }), r = P.route(c).map((l) => l?.n), dit = (t) => `${m.id}, niveau ${niveau} : ${t}`;
  voir(dit('sept leçons, toutes différentes, qui existent'), r.length === 7 && new Set(r).size === 7 && r.every((n) => P.LECONS[n]), r);
  if (niveau) continue;
  voir(dit('la première apprend à lire la courbe'), r[0] === 1, r); voir(dit('les bougies viennent avant toute leçon de prix'), r.indexOf(3) >= 1 && r.indexOf(3) <= 2 && [12, 13, 14, 16].every((n) => !r.includes(n) || r.indexOf(n) > r.indexOf(3)), r);
  voir(dit('une leçon lue, la suivante vient'), P.prochaine({ ...c, lues: [1] }).n === r[1], P.prochaine({ ...c, lues: [1] }).n); voir(dit('la page d’un actif propose les mêmes'), P.leconsDe(c, m).join() === r.join(), P.leconsDe(c, m));
}
console.log(rates ? `${bons} bons, ${rates} ratés` : `tout est bon : ${bons}`); process.exit(rates ? 1 : 0);
