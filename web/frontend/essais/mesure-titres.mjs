// mesure-titres.mjs fichier : combien de vrais titres le lecteur garde, écarte ou ne comprend pas
import { mkdtempSync, rmSync, readFileSync } from 'fs'; import { dirname, join } from 'path'; import { fileURLToPath } from 'url'; import { tmpdir } from 'os'; import { execFileSync } from 'child_process';
const ICI = dirname(fileURLToPath(import.meta.url)), SRC = process.env.SRC || join(ICI, '../src/facade'), T = readFileSync(process.argv[2], 'utf8').split('\n').map((t) => t.split('\t').pop().trim()).filter(Boolean);
const d = mkdtempSync(join(tmpdir(), 'mt-')), s = join(d, 'l.mjs'); execFileSync('npx', ['esbuild', SRC + '/espace/lecteur.js', '--bundle', '--format=esm', '--platform=node', '--outfile=' + s, '--log-level=error'], { cwd: join(ICI, '..') });
const { lireTitre } = await import(s); rmSync(d, { recursive: true, force: true });
const n = { lus: 0, ecartes: 0, inconnus: 0, gardes: 0 }, G = [], pourquoi = {};
for (const t of new Set(T)) { n.lus++; const l = lireTitre(t); if (l.ecarte) { n.ecartes++; pourquoi[l.ecarte] = (pourquoi[l.ecarte] || 0) + 1; } else if (l.inconnu) n.inconnus++; else { n.gardes++; G.push(t.slice(0, 120) + '   →   ' + (l.dit || l.quoi || '')); } }
console.log(n); console.log(Object.entries(pourquoi).sort((a, b) => b[1] - a[1]).slice(0, 8)); console.log(G.slice(0, 60).join('\n'));
