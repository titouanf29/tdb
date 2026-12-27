// Les douze signes de la façade, lus hors du navigateur pour tests/test_signes.py.
// Entrée : [{ monde, classe, finies, b: {t,o,h,l,c,v}, autre }]. Sortie : ce que `lireBougies` rend, et le score que l'écran en tire.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const lire = (f) => import(pathToFileURL(join(process.argv[2], f))), { lireBougies } = await lire('espace/signes.js'), { scoreDe } = await lire('espace/score-dit.js'), S = (b) => ({ ...b, n: b.c.length });
process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(({ monde, classe, finies, b, autre }) => { const r = lireBougies(S(b), { monde, classe, finies, autre: autre && S(autre) }); return r && { ...r, score: scoreDe(r.signes)?.n ?? null }; })));
