// Les 37 leçons : les trois questions de la leçon courte, la leçon entière telle que le serveur l'envoie, ses parties, les dessins que la façade y ajoute, et leur français. Sans navigateur. Usage : node lecons.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = join(dirname(fileURLToPath(import.meta.url)), '..'), dossier = mkdtempSync(join(tmpdir(), 'lecons-')), out = join(dossier, 'l.cjs');
// Nord.tsx et nord.ts ne diffèrent que par une majuscule : esbuild les confond
const nord = { name: 'nord', setup(b) { b.onResolve({ filter: /\/nord$/ }, (a) => ({ path: join(a.resolveDir, a.path + '.ts') })); } };
await build({ absWorkingDir: ici, bundle: true, format: 'cjs', platform: 'node', jsx: 'automatic', outfile: out, logLevel: 'error', plugins: [nord], define: { SEULE: 'false', 'process.env.NODE_ENV': '"production"' }, stdin: { resolveDir: ici, loader: 'tsx', contents: `
  import { renderToString } from 'react-dom/server';
  import { AuthProvider } from './src/lib/AuthContext';
  import { LeconVue } from './src/components/cours/LeconVue';
  export { CHARGEURS } from './src/lib/cours/lecons';
  export { FICHES } from './src/lib/cours/catalogue';
  export { decouper } from './src/lib/cours/morceaux';
  export { etatDe } from './src/lib/cours/suivi';
  export { nommer, soigner } from './src/lib/cours/liens';
  export { troisQuestions } from './src/facade/espace/questions.js';
  export { versEntiere } from './src/facade/espace/lecons.js';
  export { default as AJOUTS } from './src/facade/espace/figures-lecons.js';
  export const servir = (lecon) => renderToString(<AuthProvider><LeconVue lecon={lecon} /></AuthProvider>);` } });
const L = createRequire(import.meta.url)(out); rmSync(dossier, { recursive: true, force: true });
let bons = 0, ratees = 0; const voir = (quoi, ok, vu = '') => { if (ok) bons++; else { ratees++; console.log(`RATÉ  ${quoi}${vu ? ` : ${vu}` : ''}`); } };
const net2 = (t) => L.soigner(t).replace(/[\s\u00a0\u202f]+/g, ' '); // un titre de leçon a le droit de nommer ce qu'elle enseigne : « Le spread : ce que vous coûte… »
const net = (t) => t.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/[\s\u00a0\u202f]+/g, '');
const dites = (b) => ({ p: () => [b.html], piege: () => [b.html], exemple: () => [b.titre, b.html], h: () => [b.texte], liste: () => b.items, tableau: () => [...b.entetes, ...b.lignes.flat(), b.legende], qr: () => b.items.flatMap((x) => [x.q, x.r]), graphique: () => [b.legende], scenes: () => [b.titre], outil: () => [b.titre, b.consigne] })[b.t]?.().filter(Boolean) || [];
// Ce que les leçons disent en français. « trader », « trading », « stop », « pip », « doji » et les sigles restent : le dictionnaire, ou le site entier, les emploie.
const ANGLAIS = new RegExp(`(?<![\\p{L}\\d])(${'ranges? timeframes? top-down bullish bearish trends? breakouts? pullbacks? trades? tradez stop.loss(es)? take.profits? spreads? squeezes? golds? forex scalp(ing|ers?) swings? day bids? asks? charts? candles? candlesticks? setups? drawdowns? fomo overtrading revenge momentum feelings? timings? mindset scans? screeners? brokers? longs shorts? cross golden death backtests? pin hammers? shooting engulfing tops? bottoms? shoulders? wedges? pennants? leverages? margin slippages? gaps? fees? swaps? rollover fake trailing breakeven overbought oversold neckline resistance daily weekly monthly hebdo journaliers? buy sell hold low high close bullrun'.split(' ').join('|')})(?![\\p{L}\\d])`, 'giu');
// Le mot qu'une leçon enseigne y est chez lui, une fois expliqué : la pin bar, le range. Et l'arnaqueur de la leçon 27 garde son langage.
const CHEZ_LUI = { 15: /^(long|short)$/i, 23: /^range$/, 27: /^trade$/i, 32: /^(pin|hammer|shooting)$/i, 34: /^ranges?$/i }, AVANCEES = /^(tradez|journaliers?|hebdo)$/i; // passé les dix premières, « en journalier » se dit
// ce qu'un dessin donne à lire : ses titres, ses légendes, ses mots ; pas ses réglages
const motsDe = (x, k = '') => (typeof x === 'string' ? (/^(c|type|cote|entreC|unite)$/.test(k) || x.length < 2 ? [] : [x]) : Array.isArray(x) ? x.flatMap((y) => motsDe(y, k)) : x && typeof x === 'object' ? Object.entries(x).flatMap(([j, y]) => motsDe(y, j)) : []);
const sansParentheses = (t) => { let k; do { k = t; t = t.replace(/\([^()]*\)/g, ' '); } while (t !== k); return t; };

voir('37 leçons', L.FICHES.length === 37 && Object.keys(L.CHARGEURS).length === 37);
voir('la leçon entière s’ouvre dans le même onglet', L.versEntiere(7, '#quiz') === 'href="/lecon/7#quiz"', L.versEntiere(7, '#quiz'));
voir('l’essentiel n’est pas la leçon entière', L.etatDe(null) === null && L.etatDe({ entiere_le: null }) === 'essentiel' && L.etatDe({ entiere_le: '2026-12-24T10:00:00' }) === 'terminee');
for (const { numero: n, duree, titre } of L.FICHES) {
  const lecon = (await L.CHARGEURS[n]()).default, dit = (quoi, ok, vu) => voir(`leçon ${n}, ${quoi}`, ok, vu);
  // la leçon courte : trois questions, une bonne réponse chacune, pas toujours au même endroit
  const q3 = L.troisQuestions(n); dit('trois questions', q3.length === 3 && new Set(q3.map((x) => x.q)).size === 3); dit('la bonne réponse change de place', new Set(q3.map((x) => x.juste)).size > 1, q3.map((x) => x.juste).join(' '));
  for (const { q, r, juste, dit: pourquoi } of q3) { dit('trois réponses', r.length === 3 && new Set(r).size === 3 && !!r[juste], q); dit('une question', /[?…]$/.test(q), q); dit('une explication d’une phrase', /[.!]$/.test(pourquoi) && !/[.!?] \p{Lu}/u.test(pourquoi), pourquoi); }
  // le test complet, au bout de la leçon entière
  dit('au moins cinq questions au bout', lecon.quiz.length >= 5 && lecon.quiz.every((x) => new Set(x.options).size === x.options.length && !!x.options[x.correct] && x.explanation));
  // ses parties : les mêmes blocs, dans l'ordre. Leurs durées et deux minutes de questions font celle de la leçon, sauf quand il y a plus de parties que de minutes (l'or)
  const groupes = L.decouper(lecon, parseInt(duree, 10)), morceaux = groupes.flatMap((g) => g.morceaux), ids = [...groupes, ...morceaux].map((x) => x.id);
  dit('ses parties la redonnent entière', JSON.stringify(groupes.flatMap((g) => [...g.avant, ...g.morceaux.flatMap((m) => [{ t: 'h', texte: m.titre }, ...m.blocs])]).map((b) => [b.t, dites(b)])) === JSON.stringify(lecon.parties.flatMap((p) => p.blocs).map((b) => [b.t, dites(b)])));
  dit('une adresse par partie', new Set(ids).size === ids.length); const somme = morceaux.reduce((s, m) => s + m.minutes, 0); dit('la durée des parties', morceaux.length > 2 && somme === Math.max(morceaux.length, parseInt(duree, 10) - 2), `${somme} min sur ${duree}`);
  // ce que le serveur envoie : tout le texte, rien de replié. C'est ce que lisent Google et qui n'a pas de compte.
  const html = L.servir(lecon), page = net(html), manque = [lecon.accroche, lecon.promesse, ...lecon.parties.flatMap((p) => p.blocs.flatMap(dites)), ...lecon.mots.flatMap((m) => [m.terme, m.en?.toLowerCase() === m.terme.toLowerCase() ? '' : m.en || '', m.def]), ...lecon.retenir].filter((t) => !page.includes(net(L.nommer(t)))); dit('tout le texte est dans la page servie', !manque.length, manque.slice(0, 2).join(' | '));
  dit('rien n’est replié dans la page servie', !/ hidden=""/.test(html) && !/<h[23][^>]*><button/.test(html) && !/>Continuer</.test(html));
  // elles parlent français : un mot anglais n'y vient qu'entre parenthèses. La petite ligne du vocabulaire, marquée comme anglaise, est faite pour lui.
  const texte = html.replace(/<(\w+)[^>]* lang="en"[^>]*>[^<]*<\/\1>/g, '').replace(/<\/?(b|em|span|a)\b[^>]*>/g, '').replace(/<[^>]*>/g, ' | ').replace(/&#x27;/g, "'").replace(/[\s\u00a0\u202f]+/g, ' '), tout = `${texte} | ${lecon.quiz.flatMap((x) => [x.question, ...x.options, x.explanation]).map(L.nommer).join(' | ')} | ${lecon.parties.flatMap((p) => p.blocs).flatMap((b) => (b.t === 'scenes' ? b.scenes.map((s) => s.legende) : [])).join(' | ').replace(/<[^>]*>/g, '')}`;
  const nus = [...sansParentheses(tout.replaceAll(net2(titre), ' ')).matchAll(ANGLAIS)].filter((x) => !CHEZ_LUI[n]?.test(x[1]) && !(n > 10 && AVANCEES.test(x[1]))).map((x) => x.input.slice(Math.max(0, x.index - 30), x.index + 25)); dit('pas de mot anglais nu', !nus.length, [...new Set(nus)].slice(0, 6).join(' || '));
  // les dessins de la leçon longue (espace/figures-lecons.js) : sous une partie qui existe, et tenus à la même langue. Une leçon en montre au moins trois, les siens et ceux-là.
  const plus = L.AJOUTS[n] || {}, blocs = lecon.parties.flatMap((p) => p.blocs), titres = new Set([...lecon.parties.map((p) => p.titre), ...blocs.filter((b) => b.t === 'h').map((b) => b.texte)]), perdus = Object.keys(plus).filter((t) => !titres.has(t)), dessines = motsDe(Object.values(plus)).map((t) => t.replace(/<[^>]*>/g, ''));
  dit('ses dessins ont leur partie', !perdus.length, perdus.join(' | ')); dit('au moins trois dessins', blocs.filter((b) => b.t === 'graphique' || b.t === 'scenes').length + Object.values(plus).flat().length >= 3);
  const anglais = dessines.filter((t) => [...sansParentheses(t).matchAll(ANGLAIS)].some((x) => !CHEZ_LUI[n]?.test(x[1]) && !(n > 10 && AVANCEES.test(x[1])))); dit('pas de mot anglais nu dans ses dessins', !anglais.length, anglais.slice(0, 4).join(' || ')); const rudes = dessines.filter((t) => /[—–]|\d\.\d|\b(achetez|vendez)\b/i.test(t)); dit('ses dessins constatent, à la française', !rudes.length, rudes.slice(0, 4).join(' || '));
}
console.log(ratees ? `${bons} bons, ${ratees} ratés` : `tout est bon : ${bons}`); process.exit(ratees ? 1 : 0);
