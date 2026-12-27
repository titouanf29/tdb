// Le journal : ce que la personne a écrit d'un côté, ce que le site constate de l'autre, et rien des questions sans réponse.
// node essais/journal.mjs
import { build } from 'esbuild';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const ICI = new URL('..', import.meta.url).pathname, sortie = join(mkdtempSync(join(tmpdir(), 'journal-')), 'j.mjs');
await build({ entryPoints: [join(ICI, 'src/lib/journal.ts')], outfile: sortie, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', tsconfigRaw: { compilerOptions: { baseUrl: ICI, paths: { '@/*': ['src/*'] } } } });
await build({ entryPoints: [join(ICI, 'src/lib/quand.ts')], outfile: sortie.replace('j.mjs', 'q.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const { lireLigne, separer, reunir, duree, enCours } = await import(sortie), { leJour, lHeure, leMoment } = await import(sortie.replace('j.mjs', 'q.mjs'));
let bons = 0, rates = 0;
const oui = (dit, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) bons++; else { rates++; console.log('NON', dit, '\n   lu     ', x, '\n   attendu', y); } };

// Les exemples servent aussi au serveur (backend/tests/test_un_seul_journal.py) : l'écran et les rappels lisent pareil.
for (const x of JSON.parse(readFileSync(join(ICI, 'essais/journal.json'), 'utf8'))) {
  const e = { pre_trade_notes: x.avant, post_trade_notes: x.apres }, v = separer(e), refait = reunir(v, v.avant, v.apres);
  oui(x.dit, lireLigne(e), { mots: x.mots, constats: x.constats });
  oui(`${x.dit}, enregistrée sans rien changer`, separer(refait), v);
  const autre = reunir(v, 'Mes mots.', '');
  oui(`${x.dit}, réécrite`, [lireLigne(autre), separer(autre).faits], [{ mots: ['Mes mots.'], constats: x.constats }, v.faits]);
}

const t = (s) => new Date(`2026-12-${s}:00`).getTime();
oui('le même jour', leJour(t('27T00:05'), t('27T23:50')), 'aujourd’hui');
oui('hier soir', leJour(t('26T23:55'), t('27T00:10')), 'hier');
oui('avant-hier', leJour(t('25T12:00'), t('27T09:00')), 'le 25\u00a0décembre');
oui('le premier du mois', leJour(t('01T12:00'), t('27T09:00')), 'le 1er\u00a0décembre');
oui('l’an dernier', leJour(new Date('2025-11-03T12:00:00').getTime(), t('27T09:00')), 'le 3\u00a0novembre 2025');
oui('une heure s’écrit d’une seule façon', [lHeure('2026-12-27T09:05:00'), lHeure('2026-12-27T13:00:00'), lHeure('2026-12-27T00:05:00'), lHeure('2026-12-27T12:53:00Z', 'Europe/Paris')], ['9\u00a0h\u00a005', '13\u00a0h', '0\u00a0h\u00a005', '13\u00a0h\u00a053']);
oui('un instant', leMoment('2027-01-01T13:53:00'), '1er\u00a0janvier 2027 à 13\u00a0h\u00a053');
oui('à peine ouvert', duree('2026-12-27T10:00:00Z', '2026-12-27T10:00:12Z'), 'moins d’une minute');
oui('quarante minutes', duree('2026-12-27T10:00:00Z', '2026-12-27T10:40:00Z'), '40 min');
oui('deux heures et cinq', duree('2026-12-27T10:00:00Z', '2026-12-27T12:05:00Z'), '2 h 5 min');
oui('trois jours', duree('2026-12-24T10:00:00Z', '2026-12-27T10:20:00Z'), '3 j');
oui('à l’envers', duree('2026-12-27T10:00:00Z', '2026-12-24T10:00:00Z'), '');
oui('un achat en cours', [enCours({ setup: 'ouverture' }), enCours({ setup: 'ouverture', exit_time: 'x' }), enCours({ setup: 'manuel' }), enCours()], [true, false, false, false]);
console.log(`${bons} bons, ${rates} NON`); process.exit(rates ? 1 : 0);
