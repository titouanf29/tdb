// node titres.mjs "titre" … : ce que le lecteur de titres comprend, sans navigateur
import { mkdtempSync, writeFileSync, rmSync } from 'fs'; import { join, dirname } from 'path'; import { fileURLToPath } from 'url'; import { tmpdir } from 'os'; import { execFileSync } from 'child_process';
const ICI = dirname(fileURLToPath(import.meta.url)), A = process.argv.slice(2), SRC = process.env.SRC || join(ICI, '../src/facade'), T = A.length ? A : JSON.parse(process.env.TITRES || '[]');
const d = mkdtempSync(join(tmpdir(), 'lt-')), s = join(d, 'l.mjs'); execFileSync('npx', ['esbuild', SRC + '/espace/lecteur.js', '--bundle', '--format=esm', '--platform=node', '--outfile=' + s, '--log-level=error'], { cwd: join(ICI, '..') });
const { lireTitre } = await import(s); rmSync(d, { recursive: true, force: true });
for (const t of T) { const l = lireTitre(t); console.log(`${t}\n     ${l.ecarte ? 'ÉCARTÉ : ' + l.ecarte : l.inconnu ? 'inconnu' + (l.sujet ? ' (parle de ' + l.sujet + ')' : '') : `${l.dit || l.quoi || ''} | ${l.mais || l.pourquoi || ''} | ${JSON.stringify(l.touche)}`}`); }
