// Entre deux heures : le bon jour, les bonnes heures d'ouverture, un mouvement ordinaire qui colle à la mesure, et des phrases qui tiennent debout. Sans navigateur. Usage : node essais/plage.mjs [voir]
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url)), src = join(ici, '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'plage-')), out = join(dos, 'p.mjs'), montre = process.argv[2] === 'voir';
await build({ stdin: { contents: "export * as P from './facade/espace/plage.js'; export { places, plagesDe } from './facade/espace/heures.js'; export { placesDe } from './lib/seances.ts'; export { monde } from './facade/mondes.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' });
const vide = () => {}, faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : faux), apply: () => faux, construct: () => faux }); Object.assign(globalThis, { window: globalThis, document: faux, matchMedia: () => ({ matches: false, addEventListener: vide }), addEventListener: vide });
const { P, places, placesDe, monde } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bons = 0, rates = 0; const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${typeof vu === 'string' ? vu : JSON.stringify(vu)}`); } }, net = (t) => String(t).replace(/[\u00a0\u202f\u2060]/g, ' '), t = (x) => Date.parse(x), p = (id) => places(monde(id)), rond = (x) => Math.round(x * 100) / 100;

/* ---------- 1. quel jour ? ---------- */
const jour = (id, plage, quand) => { const J = P.leJour(p(id), plage, t(quand)); return J ? `${P.direJour(J)} | ${J.ouvert.map(([x, y]) => `${rond(x)}-${rond(y)}`).join(' ')}` : 'jamais'; }, attendre = (quoi, vu, veut) => voir(quoi, net(vu) === veut, `${net(vu)}\n  veut ${veut}`);
attendre('un lundi à 7 h, la crypto', jour('crypto', [8, 19], '2026-12-28T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 8-19');
attendre('un lundi à 10 h 24, la plage a commencé', jour('crypto', [8, 19], '2026-12-28T10:24:00+01:00'), 'Aujourd’hui, jusqu’à 19 h | 10.4-19');
attendre('à 18 h 45, il ne reste pas une demi-heure : demain', jour('crypto', [8, 19], '2026-12-28T18:45:00+01:00'), 'Demain, de 8 h à 19 h | 8-19');
attendre('Paris, un lundi matin', jour('europe', [8, 19], '2026-12-28T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 9-17.5');
attendre('Paris à 17 h 20 : dix minutes ne suffisent pas', jour('europe', [8, 19], '2026-12-28T17:20:00+01:00'), 'Demain, de 8 h à 19 h | 9-17.5');
attendre('New York ouvre l’après-midi', jour('usa', [8, 19], '2026-12-28T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 15.5-19');
attendre('le samedi, les actions attendent lundi', jour('europe', [8, 19], '2027-01-09T10:00:00+01:00'), 'Lundi, de 8 h à 19 h | 9-17.5');
attendre('le samedi, la crypto reste ouverte', jour('crypto', [8, 19], '2027-01-09T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 8-19');
attendre('le 1er janvier est férié : lundi 4', jour('europe', [8, 19], '2027-01-01T10:00:00+01:00'), 'Lundi, de 8 h à 19 h | 9-17.5');
attendre('la veille du Nouvel An, Paris ferme tôt', jour('europe', [8, 19], '2026-12-31T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 9-14');
attendre('de 8 h à 12 h, New York n’ouvre jamais', jour('usa', [8, 12], '2026-12-28T07:00:00+01:00'), 'jamais');
attendre('en mars, New York ouvre une heure plus tôt pour nous', jour('usa', [8, 19], '2027-03-16T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | 14.5-19');
attendre('la nuit où l’heure change, demain reste demain', jour('crypto', [8, 19], '2027-03-27T20:00:00+01:00'), 'Demain, de 8 h à 19 h | 8-19');
attendre('jusqu’à minuit', jour('crypto', [20, 24], '2026-12-28T12:00:00+01:00'), 'Aujourd’hui, de 20 h à minuit | 20-24');
attendre('un jour entier', jour('crypto', [0, 24], '2027-01-08T23:50:00+01:00'), 'Demain, toute la journée | 0-24');
attendre('de minuit à 8 h, un matin : demain', jour('devises', [0, 8], '2026-12-29T12:00:00+01:00'), 'Demain, de minuit à 8 h | 0-8');

/* ---------- 1 bis. quand une position prise maintenant se referme ---------- */
const horloge = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }), fin = (places, plage, quand) => { const F = P.laFin(places, plage, t(quand)); return F ? `${horloge.format(F.t)} | ${F.k}${F.tot ? ' | sa Bourse ferme avant' : ''}` : 'jamais'; };
for (const [quoi, places, plage, quand, veut] of [
  ['la crypto, un matin', [], [8, 19], '2026-12-28T10:24:00+01:00', 'lundi 28 décembre à 19:00 | 0'],
  ['avant le début de la plage', [], [8, 19], '2026-12-28T06:00:00+01:00', 'lundi 28 décembre à 19:00 | 0'],
  ['une action de Paris finit avec sa Bourse', p('europe'), [8, 19], '2026-12-28T10:24:00+01:00', 'lundi 28 décembre à 17:30 | 0 | sa Bourse ferme avant'],
  ['une plage qui finit avant la Bourse', p('europe'), [9, 12], '2026-12-29T09:30:00+01:00', 'mardi 29 décembre à 12:00 | 0'],
  ['New York, jusqu’à 19 h', p('usa'), [8, 19], '2026-12-28T10:24:00+01:00', 'lundi 28 décembre à 19:00 | 0'],
  ['New York, toute la journée', p('usa'), [0, 24], '2026-12-28T10:24:00+01:00', 'lundi 28 décembre à 22:00 | 0 | sa Bourse ferme avant'],
  ['jusqu’à minuit', [], [8, 24], '2026-12-28T10:24:00+01:00', 'mardi 29 décembre à 00:00 | 0'],
  ['il ne reste pas une demi-heure : demain', [], [8, 19], '2026-12-28T18:45:00+01:00', 'mardi 29 décembre à 19:00 | 1'],
  ['Paris est fermé : demain', p('europe'), [8, 19], '2026-12-28T18:00:00+01:00', 'mardi 29 décembre à 17:30 | 1 | sa Bourse ferme avant'],
  ['vendredi soir : lundi', p('europe'), [8, 19], '2027-01-08T18:00:00+01:00', 'lundi 11 janvier à 17:30 | 3 | sa Bourse ferme avant'],
  ['le réveillon, Paris ferme à 14 h', p('europe'), [8, 19], '2026-12-31T10:00:00+01:00', 'jeudi 31 décembre à 14:00 | 0 | sa Bourse ferme avant'],
  ['le jeudi de Pâques au soir : le mardi', p('europe'), [8, 19], '2027-03-25T19:00:00+01:00', 'mardi 30 mars à 17:30 | 5 | sa Bourse ferme avant'],
  ['la veille du passage à l’été', [], [8, 19], '2027-03-27T20:00:00+01:00', 'dimanche 28 mars à 19:00 | 1'],
  ['la nuit du passage à l’été, avant deux heures', [], [8, 19], '2027-03-28T01:10:00+01:00', 'dimanche 28 mars à 19:00 | 0'],
  ['le matin du passage à l’été', [], [8, 19], '2027-03-28T09:00:00+02:00', 'dimanche 28 mars à 19:00 | 0'],
  ['la veille du passage à l’hiver', [], [8, 19], '2027-10-30T20:00:00+02:00', 'dimanche 31 octobre à 19:00 | 1'],
  ['la nuit du passage à l’hiver, avant trois heures', [], [8, 19], '2027-10-31T01:10:00+02:00', 'dimanche 31 octobre à 19:00 | 0'],
  ['jusqu’à minuit, le jour du passage à l’hiver', [], [8, 24], '2027-10-31T10:00:00+01:00', 'lundi 1 novembre à 00:00 | 0'],
  ['en juillet', [], [8, 19], '2027-07-13T10:24:00+02:00', 'mardi 13 juillet à 19:00 | 0'],
  ['New York en mars, une heure plus tôt pour nous', p('usa'), [0, 24], '2027-03-16T10:00:00+01:00', 'mardi 16 mars à 21:00 | 0 | sa Bourse ferme avant'],
  ['Tokyo, l’hiver, ferme avant 8 h : pas avant deux semaines, donc rien', placesDe('7203.T'), [8, 19], '2027-03-14T12:00:00+01:00', 'jamais'],
  ['New York n’ouvre pas à ces heures', p('usa'), [8, 12], '2026-12-28T07:00:00+01:00', 'jamais'],
]) attendre(quoi, fin(places, plage, quand), veut);
// quel que soit le moment : dans l'avenir, à une demi-heure au moins, et à une semaine au plus (le serveur, lui, accepte 14 jours)
for (const id of ['crypto', 'europe', 'usa', 'or', 'devises', 'asie']) for (let q = t('2026-12-20T00:07:00+01:00'); q < t('2027-04-15T00:00:00+02:00'); q += 7.3 * 36e5) for (const plage of [[8, 19], [0, 8], [20, 24]]) { const F = P.laFin(id === 'asie' ? placesDe('7203.T') : p(id), plage, q); if (!F) continue; if (!(F.t - q >= 29 * 6e4 && F.t - q < 8.1 * 864e5 && F.t % 6e4 === 0)) voir('l’heure de fin est à venir, et proche', false, [id, plage, new Date(q).toISOString(), new Date(F.t).toISOString()]); else bons++; }
voir('l’adresse d’un ordre', P.versOrdre('btc', 1, [8, 19]) === 'actif/btc/ordre/hausse/8-19' && P.versOrdre('btc', -1, [8, 19]) === 'actif/btc/ordre/baisse/8-19' && P.versOrdre('btc', -1, null) === 'actif/btc/ordre/baisse' && P.versOrdre('btc', 1) === 'actif/btc/ordre');

/* ---------- 2. l'adresse ---------- */
voir('8-19 se lit', P.lirePlage('8-19').join() === '8,19'); voir('0-24 aussi', P.lirePlage('0-24').join() === '0,24'); for (const x of ['19-8', '8-8', '8-25', '8', '', null, 'usa', '-3-8', '8-19-20']) voir(`« ${x} » ne se lit pas`, P.lirePlage(x) === null, P.lirePlage(x)); voir('aller et retour', P.ecrirePlage(P.lirePlage('9-17')) === '9-17');

/* ---------- 3. le mouvement ordinaire, face à ce que la mesure a trouvé (backend/scripts/mesurer_heures.py) ---------- */
const lundi = '2026-12-28T01:00:00+01:00', de = (id, plage, places = p(id)) => { const J = P.leJour(places, plage, t(lundi)); return J ? P.part(id, places, J) : 0; };
for (const [id, l] of Object.entries({ crypto: [[8, 19, .26], [8, 12, .12], [10, 17, .19], [14, 19, .2], [16, 22, .2]], or: [[8, 19, .35], [8, 12, .16], [10, 17, .3], [14, 19, .28], [16, 22, .23]], devises: [[8, 19, .3], [8, 12, .17], [10, 17, .23], [14, 19, .2], [16, 22, .18]], europe: [[9, 11, .22], [9, 13, .25], [11, 15, .18], [9, 18, .35]], usa: [[15, 22, .36]] })) for (const [a, b, mesure] of l) voir(`${id}, de ${a} à ${b} h : ${mesure} ATR mesuré`, Math.abs(de(id, [a, b]) / mesure - 1) < .08, rond(de(id, [a, b])));
voir('plus la plage est longue, plus il bouge', [9, 11, 14, 19, 23].every((a, i, l) => !i || de('crypto', [8, a]) > de('crypto', [8, l[i - 1]]))); voir('la moitié d’une heure pèse la moitié', Math.abs(P.part('usa', p('usa'), P.leJour(p('usa'), [15, 16], t(lundi))) ** 2 - .0633 / 2) < 1e-6);
voir('le café tient tout son jour dans une séance courte', de('or', [8, 19], placesDe('KC=F')) > de('or', [8, 19]) * 1.05, [de('or', [8, 19], placesDe('KC=F')), de('or', [8, 19])]); voir('fermé : zéro', P.part('europe', p('europe'), P.leJour([], [20, 23], t(lundi))) === 0);
for (const id of ['crypto', 'or', 'devises', 'europe', 'usa']) { const J = P.leJour(p(id), [0, 24], t(lundi)), b = P.barres(id, p(id), J.t0); voir(`${id} : vingt-quatre barres, et leur somme est la journée`, b.length === 24 && Math.abs(Math.sqrt(b.reduce((n, x) => n + x * x, 0)) / P.part(id, p(id), { ...J, debut: 0 }) - 1) < .02, b.map(rond)); }
voir('à New York, la première heure est la plus haute', (() => { const b = P.barres('usa', p('usa'), P.leJour(p('usa'), [0, 24], t(lundi)).t0); return b[15] > 0 && b[16] === Math.max(...b) && b[8] === 0 && b[23] === 0; })());
attendre('les deux heures fortes de la crypto', String(P.fort('crypto', [], P.leJour([], [8, 19], t(lundi)))), '15,17'); voir('trop court pour choisir', P.fort('crypto', [], P.leJour([], [8, 11], t(lundi))) === null);
// Nord et la mesure lisent la même table
const py = readFileSync(join(ici, '..', '..', 'backend', 'scripts', 'mesurer_heures.py'), 'utf8'); voir('le script de mesure existe toujours', /def parts\(/.test(py));

/* ---------- 4. toutes les phrases, un jour de semaine sur trois heures ---------- */
const MAL = /undefined|null|NaN|\[object|—|–| {2}|\.\.|%[a-z]|\u202f\u202f| ,| \.|(?:de|à) 0 h| 24 h/, NOMS = { crypto: 'La crypto', europe: 'Paris', usa: 'New York', or: 'L’or', devises: 'Le marché des devises', asie: 'Tokyo' }, dites = new Set();
for (const id of Object.keys(NOMS)) for (const jourJ of ['2026-12-28', '2026-12-31', '2027-01-09', '2027-01-10', '2027-03-16', '2027-07-14']) for (const h of ['00:10', '07:30', '10:24', '15:05', '18:20', '23:40']) for (const plage of [[8, 19], [9, 12], [15, 22], [0, 24], [20, 24], [0, 8], [17, 18]]) {
  const q = t(`${jourJ}T${h}:00${jourJ === '2027-07-14' ? '+02:00' : '+01:00'}`), J = P.leJour(p(id), plage, q); if (!J) continue;
  voir('le jour choisi est ouvert au moins une demi-heure', P.dure(J.ouvert) >= .5 && J.debut < J.a && J.ouvert.every(([x, y]) => x >= J.debut - 1e-6 && y <= J.a + 1e-6), J);
  for (const s of [P.direJour(J) + '.', ...P.direOuvert(J, NOMS[id], q), ...P.direLaJournee(id, plage, q).l]) { const n = net(s); if (dites.has(n)) continue; dites.add(n); voir('la phrase tient debout', !MAL.test(n) && /^[A-ZÀ-Ý]/.test(n) && /\.$/.test(n), n); voir('elle est courte', n.length <= 95, `${n.length} : ${n}`); }
}
/* ---------- 5. la journée en mots ---------- */
const mots = (id, plage, quand) => { const D = P.direLaJournee(id, plage, t(quand)); return net(`${D.titre} | ${D.l.join(' ')} | ${D.prendre || 'rien'}`); };
attendre('New York vu de Paris, un matin', mots('usa', [8, 19], '2026-12-28T10:24:00+01:00'), 'Aujourd’hui, jusqu’à 19 h | Il est 10 h 24 : il reste 8 h 36. New York n’ouvre qu’à 15 h 30. | 15,22');
attendre('New York fermé de 8 h à midi', mots('usa', [8, 12], '2026-12-28T07:00:00+01:00'), 'Fermé à ces heures-là | New York ouvre de 15 h 30 à 22 h, heure de Paris. | 15,22');
attendre('la crypto', mots('crypto', [8, 19], '2026-12-28T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | D’ordinaire, c’est de 15 h à 17 h que ça bouge le plus. | rien');
attendre('l’Europe', mots('europe', [8, 19], '2026-12-29T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | L’Europe ouvre à 9 h et ferme à 17 h 30. D’ordinaire, c’est de 9 h à 11 h que ça bouge le plus. | rien');
attendre('l’Asie, le matin', mots('asie', [8, 19], '2026-12-29T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | L’Asie ferme à 11 h. | rien');
attendre('l’Asie, l’après-midi : demain', mots('asie', [8, 19], '2026-12-29T14:00:00+01:00'), 'Demain, de 8 h à 19 h | L’Asie ferme à 11 h. | 1,11');
attendre('l’or, huit à dix-neuf heures : pas de séance entière à prendre', mots('or', [8, 19], '2026-12-29T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | D’ordinaire, c’est de 15 h à 17 h que ça bouge le plus. | rien');
attendre('tous les marchés', mots('tout', [8, 19], '2026-12-29T07:00:00+01:00'), 'Aujourd’hui, de 8 h à 19 h | Chaque marché a ses heures : je garde ceux qui sont ouverts. | rien');
for (const id of Object.keys(NOMS)) for (const quand of ['2026-12-28T10:24:00+01:00', '2026-12-31T16:00:00+01:00', '2027-01-09T09:00:00+01:00']) for (const plage of [[8, 9], [8, 12], [12, 14], [18, 22], [23, 24]]) { const D = P.direLaJournee(id, plage, t(quand)); if (D.prendre) { const E = P.direLaJournee(id, D.prendre, t(quand)); voir('les heures proposées sont bien ouvertes', E.J && !E.prendre, [id, quand, plage, D, E]); } }
if (montre) for (const s of [...dites].sort()) console.log(s);
console.log(rates ? `${rates} ratés, ${bons} bons` : `tout est bon : ${bons} vérifications, ${dites.size} phrases`); process.exit(rates ? 1 : 0);
