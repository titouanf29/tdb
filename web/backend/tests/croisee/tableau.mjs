// `mesures(id)` de la façade, lancée hors du navigateur pour tests/test_tableau.py.
// Entrée : [{ monde, classe, clos, b: {t,o,h,l,c,v} }]. Sortie : les mesures de chaque série.
// Le texte de la fonction est pris tel quel dans espace/poste.js, dont les autres imports demandent un navigateur.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const facade = process.argv[2], { ind } = await import(pathToFileURL(join(facade, 'espace/moteur.js'))), M = await import(pathToFileURL(join(facade, 'espace/moteur.js')));
const texte = /export (function mesures\(id\) \{[^]*?\n\})/.exec(readFileSync(join(facade, 'espace/poste.js'), 'utf8'))[1];
const { declarer } = await import(pathToFileURL(join(facade, 'mondes.js')));
const rendu = JSON.parse(readFileSync(0, 'utf8')).map(({ monde, classe, clos, b }, i) => {
  const id = 'essai' + i, S = { ...b, v: classe === 'indice' || classe === 'devise' ? null : b.v, n: b.c.length, clos }, a = declarer({ id, n: id, monde, classe, prix: null, v: null });
  M.brancher(id, S); const f = new Function('sansAn', 'actif', 'suite', 'lues', 'ind', 'recue', 'origine', texte + '; return mesures;')(() => false, () => a, M.suite, new Map(), ind, M.recue, M.origine), { S: _, ...m } = f(id); return m;
});
process.stdout.write(JSON.stringify(rendu));
