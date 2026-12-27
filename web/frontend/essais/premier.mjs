// Le premier du mois s'écrit « 1er janvier », et le navigateur, lui, écrit « 1 janvier ». Chaque date en toutes lettres du site est relue. Sans navigateur. Usage : node premier.mjs
import { build } from 'esbuild';
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import './compte-vrai.mjs'; // la page que ces modules attendent

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'); let bons = 0, rates = 0;
const voir = (quoi, ok, vu) => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${vu}`); } };

// 1. dans le code : une ligne qui demande le jour et le mois au navigateur dit aussi quoi faire du 1 (`1er`), ou passe par une fonction qui le sait
const SAIT = /1er|premier\(|jourSeul\(|jourDeParis\(|\butc\(|: F\(\{ day/, fichiers = (d) => readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? (['prix', 'img', 'polices'].includes(x.name) ? [] : fichiers(join(d, x.name))) : /\.(tsx?|js)$/.test(x.name) && x.name !== '_page.js' ? [join(d, x.name)] : []));
for (const f of fichiers(src)) readFileSync(f, 'utf8').split('\n').forEach((l, i) => { if (/day: ?['"]numeric['"]/.test(l) && /month:|weekday:/.test(l) && !/month: ?['"]numeric['"]/.test(l)) voir(`${relative(src, f)}:${i + 1}`, SAIT.test(l), l.trim().slice(0, 160)); });

// 2. à l'écran : les mêmes fonctions, un premier du mois, un 21 et un 31
const dos = mkdtempSync(join(tmpdir(), 'premier-')), out = join(dos, 'p.mjs');
await build({ stdin: { contents: "export * as Q from './lib/quand'; export { quand, leJour, jourSeul } from './components/admin/outils'; export { dateAnalyse, jourDit } from './lib/actifs-serveur'; export { dateDite } from './facade/espace/agenda.js'; export { depuis, bref, nomJour } from './facade/espace/avis.js'; export { quand as surLaCourbe } from './facade/espace/compte.js'; export { leJour as bougie, quandCourt } from './facade/espace/bougies.js'; export { tempsDe } from './components/analysis/dessin';", resolveDir: src, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], define: { SEULE: 'false', IMAGES: '{}' }, tsconfig: join(src, '..', 'tsconfig.json'), logLevel: 'error' });
const M = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
const net = (t) => String(t).replace(/[\u00a0\u202f]/g, ' '), le = (iso) => Date.parse(iso), plusTard = le('2027-03-20T12:00:00Z');
const dit = (quoi, eu, voulu) => voir(quoi, net(eu) === voulu, `« ${net(eu)} », au lieu de « ${voulu} »`);
for (const [iso, jour, court, sem] of [['2027-01-01T11:00:00Z', '1er janvier', '1er janv.', 'vendredi'], ['2027-02-01T11:00:00Z', '1er février', '1er févr.', 'lundi'], ['2027-01-21T11:00:00Z', '21 janvier', '21 janv.', 'jeudi'], ['2027-01-31T11:00:00Z', '31 janvier', '31 janv.', 'dimanche']]) {
  const t = le(iso), S = sem[0].toUpperCase() + sem.slice(1);
  dit('ilYA', M.Q.ilYA(iso, plusTard), `le ${jour}`); dit('deQuand', M.Q.deQuand(iso, plusTard), `du ${jour}`); dit('leJour', M.Q.leJour(t, plusTard), `le ${jour}`); dit('leMoment', M.Q.leMoment(t).replace(/ à .*/, ''), `${jour} 2027`);
  dit("administration, l'heure", M.quand(iso), `${jour} à 12 h 00`); dit('administration, le jour', M.leJour(iso), `${jour} 2027`);
  dit("page d'un actif", M.dateAnalyse(iso), `${sem} ${jour}, 12 h 00`); dit("séance d'un actif", M.jourDit(iso.slice(0, 10)), `${sem} ${jour}`);
  dit('agenda', M.dateDite({ quand: iso }), court); dit('agenda, en entier', M.dateDite({ quand: iso }, true), `${S} ${jour}`);
  dit('avis', M.depuis(t, plusTard), `le ${jour}`); dit('avis, en bref', M.bref(t, plusTard), court); dit('avis, le jour', M.nomJour(t, plusTard), `${S} ${jour}`);
  dit("bougie d'un jour", M.bougie(t), `${jour}${Date.now() - t > 300 * 864e5 ? ' 2027' : ''}`); dit("analyse, bougies d'une heure", M.tempsDe('BTC-USD', [0, 1, 2, 3].map((k) => ({ timestamp: t + k * 36e5 }))).dite(t), `${sem.slice(0, 3)}. ${court}, 12 h`);
  dit('courbe du compte', M.surLaCourbe('t', 0, 3, { vrai: true, courbes: { t: { t: [t, t, t] } } }), `le ${jour}`);
}
console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
