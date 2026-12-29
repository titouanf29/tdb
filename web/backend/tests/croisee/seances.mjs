// Les séances vues par l'écran : lib/seances.ts, interrogée place par place. Usage : node seances.mjs <dossier lib> <début> <fin> (ms), ou, pour les bougies complètes : <dossier lib> <début> <fin> <symbole…>
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

// Node lit le TypeScript seul, mais veut le nom entier des fichiers : on lui donne une copie où il y est.
const [, , lib, de, a, ...symboles] = process.argv, ici = mkdtempSync(join(tmpdir(), 'seances-'));
writeFileSync(join(ici, 'feries.ts'), readFileSync(join(lib, 'feries.ts')));
writeFileSync(join(ici, 'seances.ts'), readFileSync(join(lib, 'seances.ts'), 'utf8').replace('"./feries"', '"./feries.ts"'));
const S = await import(pathToFileURL(join(ici, 'seances.ts')));

const out = {};
// la bougie du jour et celle de la veille sont-elles complètes ? toutes les cinq minutes
for (const s of symboles) { out[s] = ''; for (let t = +de; t < +a; t += 3e5) { const j = Math.floor(t / 864e5) * 864e5; out[s] += (S.jourComplet(s, j, t) ? '1' : '0') + (S.jourComplet(s, j - 864e5, t) ? '1' : '0'); } }
if (!symboles.length) for (const place of Object.keys(S.HORAIRES)) {
  let demi = ''; const noms = {}, bords = [];
  for (let t = +de; t < +a; t += 18e5) demi += S.estOuvert([place], t) ? '1' : '0';
  for (let t = +de + 432e5; t < +a; t += 864e5) {
    const f = S.jourFerme(place, t), r = S.jourRaccourci(place, t);
    noms[t] = [f?.nom ?? null, r?.nom ?? null, S.feriesConnus(place, t)];
  }
  for (let t = +de; t < +a;) { const o = S.prochaineOuverture([place], t), f = S.fermeture([place], o); bords.push([o, f]); t = f; }
  out[place] = { demi, noms, bords };
}
process.stdout.write(JSON.stringify(out));
