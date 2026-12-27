// Le journal : ce que la personne a écrit d'un côté, ce que le site constate de l'autre, et rien des questions sans réponse.
// node essais/journal.mjs
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const ICI = new URL('..', import.meta.url).pathname, sortie = join(mkdtempSync(join(tmpdir(), 'journal-')), 'j.mjs');
await build({ entryPoints: [join(ICI, 'src/lib/journal.ts')], outfile: sortie, bundle: true, format: 'esm', platform: 'node', logLevel: 'error', tsconfigRaw: { compilerOptions: { baseUrl: ICI, paths: { '@/*': ['src/*'] } } } });
await build({ entryPoints: [join(ICI, 'src/lib/quand.ts')], outfile: sortie.replace('j.mjs', 'q.mjs'), bundle: true, format: 'esm', platform: 'node', logLevel: 'error' });
const { lireLigne, duree, enCours } = await import(sortie), { leJour } = await import(sortie.replace('j.mjs', 'q.mjs'));
let bons = 0, rates = 0;
const oui = (dit, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) bons++; else { rates++; console.log('NON', dit, '\n   lu     ', x, '\n   attendu', y); } };

const OUVRE = 'Achat de 150,00 €, entrée à 186,00, stop à 183,50, objectif à 196,02.', APRES = '• Le cours n\'a pas bougé : ce que vous perdez, ce sont les frais, 0,30 € en tout.\n\nCe que je referais pareil : \nCe que je changerais : ';
const FAITS = 'Entrée à 186,00, sortie à 186,00 après 0 min.\nPlan : stop 183,50, objectif 196,02, rapport 1 : 4,01.\nRésultat : −0,30 € sur 150,00 € engagés, taxe à l\'achat comprise (0,60 €).\nClôture à la main, avant le stop et l\'objectif.\n\nPourquoi suis-je entré ? ';
oui('à l’ouverture, rien à relire', lireLigne({ pre_trade_notes: OUVRE }), { mots: [], constats: [] });
oui('sans stop ni objectif', lireLigne({ pre_trade_notes: 'Achat de 1 000,00 € avec un levier ×2, entrée à 3,125, sans stop, sans objectif.' }), { mots: [], constats: [] });
oui('un turbo', lireLigne({ pre_trade_notes: 'Achat de 500,00 €, entrée à 7 430,90, stop à 7 200,00, sans objectif (turbo).' }), { mots: [], constats: [] });
oui('fermée, phrases d’aujourd’hui', lireLigne({ pre_trade_notes: `${OUVRE} Achat.\n${FAITS}`, post_trade_notes: APRES }), { mots: [], constats: ['Le cours n\'a pas bougé : ce que vous perdez, ce sont les frais, 0,30 € en tout.'] });
oui('fermée, phrases d’avant', lireLigne({ pre_trade_notes: `${OUVRE} AI.PA · achat\n${FAITS.replace('−0,30', '-0,30')}`, post_trade_notes: APRES }).mots, []);
oui('avec levier', lireLigne({ pre_trade_notes: `Vente à découvert, levier ×3.\n${FAITS}` }).mots, []);
oui('turbo fermé', lireLigne({ pre_trade_notes: `Turbo long, 12 titres à 4,20 €, barrière 7 100,00.\nAucun niveau n'était posé au départ.\nClôture automatique sur la barrière du turbo.\n\nPourquoi suis-je entré ? ` }).mots, []);
oui('la réponse reste, la question part', lireLigne({ pre_trade_notes: `Achat.\n${FAITS}La tendance montait.` }).mots, ['La tendance montait.']);
oui('la suite de la phrase aussi', lireLigne({ pre_trade_notes: `Achat.\n${FAITS}La tendance montait.\nEt le volume avec.` }).mots, ['La tendance montait.', 'Et le volume avec.']);
oui('ce que je referais, rempli', lireLigne({ post_trade_notes: '• Rien à redire.\n\nCe que je referais pareil : attendre le repli.\nCe que je changerais : ' }).mots, ['Ce que je referais pareil : attendre le repli.']);
oui('une note écrite seul', lireLigne({ pre_trade_notes: 'Cassure de la MM50, volume fort.' }).mots, ['Cassure de la MM50, volume fort.']);
oui('une note qui commence par « Achat »', lireLigne({ pre_trade_notes: 'Achat sur repli, vu en leçon 12.' }).mots, ['Achat sur repli, vu en leçon 12.']);
oui('une note qui parle d’un plan', lireLigne({ pre_trade_notes: 'Plan : tenir trois jours.' }).mots, ['Plan : tenir trois jours.']);
oui('vide', lireLigne({}), { mots: [], constats: [] });

const t = (s) => new Date(`2026-12-${s}:00`).getTime();
oui('le même jour', leJour(t('27T00:05'), t('27T23:50')), 'aujourd’hui');
oui('hier soir', leJour(t('26T23:55'), t('27T00:10')), 'hier');
oui('avant-hier', leJour(t('25T12:00'), t('27T09:00')), 'le 25 décembre');
oui('le premier du mois', leJour(t('01T12:00'), t('27T09:00')), 'le 1er décembre');
oui('l’an dernier', leJour(new Date('2025-11-03T12:00:00').getTime(), t('27T09:00')), 'le 3 novembre 2025');
oui('à peine ouvert', duree('2026-12-27T10:00:00Z', '2026-12-27T10:00:12Z'), 'moins d’une minute');
oui('quarante minutes', duree('2026-12-27T10:00:00Z', '2026-12-27T10:40:00Z'), '40 min');
oui('deux heures et cinq', duree('2026-12-27T10:00:00Z', '2026-12-27T12:05:00Z'), '2 h 5 min');
oui('trois jours', duree('2026-12-24T10:00:00Z', '2026-12-27T10:20:00Z'), '3 j');
oui('à l’envers', duree('2026-12-27T10:00:00Z', '2026-12-24T10:00:00Z'), '');
oui('un achat en cours', [enCours({ setup: 'ouverture' }), enCours({ setup: 'ouverture', exit_time: 'x' }), enCours({ setup: 'manuel' }), enCours()], [true, false, false, false]);
console.log(`${bons} bons, ${rates} NON`); process.exit(rates ? 1 : 0);
