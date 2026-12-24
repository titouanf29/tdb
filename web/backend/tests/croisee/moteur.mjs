// Le moteur de l'atelier, lancé hors du navigateur pour l'essai croisé (tests/test_strategie_croisee.py).
// Entrée : { serie: {t,o,h,l,c,v}, cas: [{ id, s }] }, s étant l'objet de l'atelier. `t` compte des jours depuis 1970.
// Sortie : pour chaque cas, les bougies où l'on achèterait, celles où la condition de sortie est vraie, et chaque essai.
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';

const facade = process.argv[2], venu = (f) => import(pathToFileURL(join(facade, f)));
const { ACTIFS, actif } = await venu('mondes.js'), M = await venu('espace/moteur.js');
const { serie: S, cas } = JSON.parse(readFileSync(0, 'utf8'));

// les mêmes bougies pour tous, posées avant le premier calcul ; pas de volume là où l'atelier n'en compte pas
for (const a of ACTIFS) M.brancher(a.id, { o: S.o, h: S.h, l: S.l, c: S.c, v: M.aVolume(a) ? S.v : null, t: S.t.map((j) => j * 864e5), n: S.c.length });

const vrais = (n, f) => Array.from({ length: n - 1 }, (_, k) => k + 1).filter((k) => f(k));
const rendu = cas.map(({ id, s }) => {
  const n = M.suite(id, s.bougie).n, r = M.rejouer(s, { actifs: [id] });
  return {
    n, debut: r.debut, signaux: vrais(n, M.reunies(s, id)), sorties: s.sortie ? vrais(n, M.vraie(id, s.bougie, s.sortie)) : null,
    essais: r.essais.map((e) => ({ i0: e.i0, i1: e.i1, issue: e.issue, sortie: e.sortie, r: e.r })),
  };
});
process.stdout.write(JSON.stringify({
  sans: M.SANS, rendu, actifs: ACTIFS.map((a) => ({ id: a.id, monde: a.monde, frais: M.frais(a.id), taxe: M.taxe(a.id, 'j'), volume: M.aVolume(actif(a.id)) })),
}));
