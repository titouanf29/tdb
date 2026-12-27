// `calculer` de la façade, lancée hors du navigateur pour tests/test_dossier_croise.py.
// Entrée : [{ monde, classe, enCours, b: {t,o,h,l,c,v}, autre }]. Sortie : le dossier de chaque série, tel que le serveur le rend.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const lire = (f) => import(pathToFileURL(join(process.argv[2], f))), { calculer } = await lire('espace/dossier.js'), { brancher } = await lire('espace/moteur.js'), { declarer } = await lire('mondes.js'), S = (b) => ({ ...b, n: b.c.length });
process.stdout.write(JSON.stringify(JSON.parse(readFileSync(0, 'utf8')).map(({ monde, classe, enCours, b, autre }, i) => { const id = 'essai' + i; declarer({ id, n: id, monde, classe, prix: null, v: null }); brancher(id, S(b)); return calculer(id, { monde, classe }, autre && S(autre), enCours); })));
