// Les heures des mondes : fériés, demi-journées, changement d'heure. Sans navigateur. Usage : node heures.mjs
import { build } from 'esbuild';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), out = join(mkdtempSync(join(tmpdir(), 'heures-')), 'h.mjs');
await build({ stdin: { contents: "export * from './facade/espace/heures.js'; export { monde } from './facade/mondes.js'; export { fraicheur } from './lib/seances.ts';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const H = await import(pathToFileURL(out)); let ratees = 0;
const voir = (quoi, vu, veut) => { const ok = JSON.stringify(vu) === JSON.stringify(veut); if (!ok) ratees++; console.log(`${ok ? 'ok' : 'RATÉ'}  ${quoi}${ok ? '' : `\n      vu    ${JSON.stringify(vu)}\n      voulu ${JSON.stringify(veut)}`}`); };
const dit = (m, d) => H.ouverture(H.monde(m), Date.parse(d)).dit, jour = (f, m, d) => H[f](H.monde(m), Date.parse(d));

voir('24 décembre, 13 h, Paris', dit('europe', '2026-12-24T13:00+01:00'), 'Ouvert encore 1 h 00');
voir('24 décembre, 14 h 30, Paris', dit('europe', '2026-12-24T14:30+01:00'), 'Fermé, reprise lundi');
voir('24 décembre, 18 h, New York', dit('usa', '2026-12-24T18:00+01:00'), 'Ouvert encore 1 h 00');
voir('24 décembre, 19 h 30, New York', dit('usa', '2026-12-24T19:30+01:00'), 'Fermé, reprise lundi');
voir('25 décembre', dit('europe', '2026-12-25T11:00+01:00'), 'Fermé aujourd’hui : Noël, reprise lundi');
voir('1er janvier', dit('or', '2027-01-01T11:00+01:00'), 'Fermé aujourd’hui : jour de l’an, reprise lundi');
voir('2 janvier, un samedi : plus une fête', dit('usa', '2027-01-02T11:00+01:00'), 'Fermé, reprise lundi');
voir('Vendredi saint, les devises s’échangent', [dit('europe', '2027-03-26T11:00+01:00'), dit('devises', '2027-03-26T11:00+01:00')], ['Fermé aujourd’hui : Vendredi saint, reprise mardi', 'Ouvert encore 11 h 00']);
voir('Thanksgiving, l’or reprend le soir', dit('or', '2026-11-26T21:00+01:00'), 'Ouvre dans 3 h 00');
voir('la bande des heures, un jour fermé', jour('plagesDe', 'europe', '2026-12-25T11:00+01:00'), []);
voir('la bande des heures, une demi-journée', jour('plagesDe', 'usa', '2026-12-24T11:00+01:00'), [[15.5, 19]]);
voir('le cadran garde un jour ordinaire', jour('journeeDe', 'europe', '2026-12-24T11:00+01:00'), [[9, 17.5]]);
voir('le cadran, à cheval sur le changement d’heure', jour('journeeDe', 'europe', '2027-03-26T11:00+01:00'), [[9, 17.5]]);
voir('la phrase d’un jour fermé', jour('exception', 'usa', '2026-12-25T11:00+01:00'), 'Aujourd’hui, c’est fermé : Noël.');
voir('la phrase d’une demi-journée', jour('exception', 'usa', '2026-12-24T11:00+01:00'), 'Aujourd’hui, de 15 h 30 à 19 h : veille de Noël.');
voir('un jour ordinaire, un samedi, les cryptos : rien à dire', [jour('exception', 'usa', '2026-12-22T11:00+01:00'), jour('exception', 'usa', '2027-01-02T11:00+01:00'), jour('exception', 'crypto', '2026-12-25T11:00+01:00')], ['', '', '']);
voir('l’horaire du jour, dans la liste des séances', [jour('horaireDuJour', 'europe', '2026-12-24T11:00+01:00'), jour('horaireDuJour', 'europe', '2026-12-25T11:00+01:00'), jour('horaireDuJour', 'usa', '2026-12-28T11:00+01:00')], ['9 h à 14 h, veille de Noël', '9 h à 17 h 30', '15 h 30 à 22 h']);
const frais = (s, d) => H.fraicheur(s, Date.parse(d));
voir('devant un prix, le jour de Noël', [frais('AAPL', '2026-12-25T03:00+01:00'), frais('AI.PA', '2026-12-25T11:00+01:00'), frais('GC=F', '2026-12-25T11:00+01:00'), frais('BTC-USD', '2026-12-25T11:00+01:00')], ["marché fermé aujourd'hui : Noël", "marché fermé aujourd'hui : Noël", "marché fermé aujourd'hui : Noël", 'en direct']);
voir('la veille au soir et le lendemain, plus de fête', [frais('AAPL', '2026-12-24T23:30+01:00'), frais('GC=F', '2026-12-26T01:00+01:00'), frais('AI.PA', '2026-12-24T14:30+01:00')], ['marché fermé', 'marché fermé', 'marché fermé']);
// l'Asie, ce sont cinq places : elle est ouverte tant que l'une d'elles l'est
voir('l’Asie, le 31 décembre à 8 h : Bombay échange encore', dit('asie', '2026-12-31T08:00+01:00'), 'Ouvert encore 3 h 00');
voir('l’Asie, le même jour à midi : Bombay travaille le jour de l’an', dit('asie', '2026-12-31T12:00+01:00'), 'Fermé, reprise demain');
voir('l’Asie, un mardi à 15 h', dit('asie', '2026-12-29T15:00+01:00'), 'Fermé, reprise demain');
console.log(ratees ? `${ratees} ratée${ratees > 1 ? 's' : ''}` : 'tout est bon'); process.exit(ratees ? 1 : 0);
