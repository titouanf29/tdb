// `noter` de la façade, lancée hors du navigateur pour tests/test_note_croisee.py.
// Entrée : [{ b: {t,o,h,l,c,v}, repere: {…} ou null, prix, enCours }]. Sortie : la note de chaque série, telle que le serveur la rend.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const { noter } = await import(pathToFileURL(join(process.argv[2], 'espace/note.js'))), S = (b) => ({ ...b, n: b.c.length });
process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(({ b, repere, prix, enCours }) => noter(S(b), { prix, enCours, repere: repere ? { S: S(repere), nom: 'Repère' } : null }))));
