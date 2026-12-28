// node essais/tous.mjs [mot] [combien] : lance tous les essais (ou ceux dont le nom contient ce mot), trois à la fois, et ne montre que ce qui rate.
import { execFileSync, spawn } from 'child_process'; import { mkdirSync, writeFileSync } from 'fs'; import { dirname, join } from 'path'; import { fileURLToPath } from 'url';
const ICI = dirname(fileURLToPath(import.meta.url)), [mot = '', combien = '3'] = process.argv.slice(2), VUES = join(ICI, 'vues'), JOURNAL = join(VUES, 'journal'); mkdirSync(JOURNAL, { recursive: true });
const P = { L: '390', H: '844' }, O = { L: '1280', H: '800' }, T = [];
const jeux = (f, noms, ...formats) => { for (const env of formats) for (const j of noms.split(' ')) T.push([f, [j], env]); };
T.push(['repondre.js', ['rep', 390, 844], { PHOTOS: '0' }], ['repondre.js', ['rep', 1280, 800], { PHOTOS: '0', ANCIEN: '1' }], ['urgences.js', [], {}], ['questions.js', ['tout'], {}], ['questions.js', ['tout', 'ancien'], {}], ['questions.js', ['tout', 'complet'], {}], ['resultat.mjs', [], {}], ['libres.mjs', [], {}], ['ordres.mjs', [], {}], ['risque.mjs', [], {}], ['premier.mjs', [], {}], ['heures.mjs', [], {}], ['abime.mjs', [], {}], ['mots.mjs', [], {}], ['pourquoi.mjs', [], {}], ['ferme.mjs', [], {}], ['journal.mjs', [], {}], ['anciens.mjs', [], {}], ['legers.mjs', [], {}], ['fibo.mjs', [], {}], ['positions.mjs', [], {}], ['expliquer.mjs', [], {}], ['courtes.mjs', [], {}], ['decouvert.mjs', [], {}], ['occasions.mjs', [], {}], ['plage.mjs', [], {}], ['score.mjs', [], {}], ['ronds.mjs', [], {}]);
for (const l of ['390', '1280']) { T.push(['gestes.js', [l], {}], ['dessins-vivants.js', [l], {}], ['listes.js', [l], {}], ['heure.js', ['0', l], {}], ['heure.js', ['1', l], {}], ['heure.js', ['2', l], {}], ['reglages.js', [l, '1'], {}], ['reglages.js', [l, '2'], {}], ['reglages.js', [l, '3'], {}], ['chiffres.js', [l], {}]); for (const n of ['0', '1', '2']) T.push(['decouvert.js', [n, l], {}], ['scanner.js', [n, l], {}], ['scanner-vrai.js', [n, l], {}]); }
for (const l of ['360', '390', '821', '1024', '1280', '1600']) T.push(['poste.js', [l], {}]); for (const l of ['360', '390', '1280']) T.push(['figures-lecons.js', [l], {}]); for (const [l, t] of [['390', '100'], ['360', '115'], ['1280', '130']]) T.push(['etiquettes.js', [l, t], {}]); for (const l of ['390', '1280']) T.push(['tenues.js', [l], {}], ['souple.js', [l], {}]);
jeux('essais.js', 'jeu telephone question nav calme sans3d perte pertefin largeurs', {});
jeux('essais-espace.js', 'entree inscription argent alertes ranger recherche portes mots atelier mesregles lecon gestes vivant moi nord retour liens fiches1 panneaux reprise etapes nordsait clavier', O, P);
jeux('essais-temps.js', 'clavier doigt paysage calme coupe mystere vite elle entrees', {});
jeux('partie.js', 'premiere suite bilan an vente semaine', {}); jeux('partie-gardee.js', 'reprise strategie nouvelles gestes phrases', {});
jeux('details.js', 'blocs journal strategie reglages presse seance', {}); jeux('graphe.js', 'fond echelle panneaux grises grand doigts clavier accueil visite', {}); jeux('retouches.js', 'annee mystere garde nouvelles retour bulle note bilan presse', {});
T.push(['essais-lecteur.mjs', [], {}], ['lecons.mjs', [], {}], ['oral.mjs', [], {}], ['lecon-entiere.mjs', ['390'], {}], ['lecon-entiere.mjs', ['1280'], {}]); jeux('essais-presse.js', 'voyants tri essai jeu ia nord fiche recherche profils', O, P);
for (const f of ['deroule,revenir,clavier,toucher', 'une_fois,passer,nord,calme', 'en_route,retour,quitter', 'rejouer,taille']) T.push(['visite-essais.js', ['390', '844', f], {}], ['visite-essais.js', ['1280', '800', f], {}]);
T.push(['porte.js', ['390', '844'], {}], ['porte.js', ['360', '640'], {}], ['porte.js', ['1280', '800'], {}]);
T.push(['tard.js', ['390'], {}], ['tard.js', ['1280'], {}]);
for (const [n, l] of [['2', '360'], ['2', '390'], ['2', '1280'], ['1', '360'], ['1', '1280'], ['0', '360'], ['0', '1280']]) T.push(['coupes.js', [n, l], {}]);
for (const [n, l] of [['2', '390'], ['2', '820'], ['2', '1280'], ['1', '390'], ['0', '360']]) T.push(['coupes.js', [n, l], { TAILLE: '130' }]);
for (const [n, q] of [['2', 'ecrans'], ['2', '1-18'], ['2', '19-37'], ['1', 'ecrans'], ['1', '1-37'], ['0', 'ecrans'], ['0', '1-37']]) T.push(['invisibles.js', [n, q], {}]);
T.push(['anciens-cases.js', ['390', '844', 'simple'], {}], ['anciens-cases.js', ['390', '844', 'brut'], {}], ['anciens-cases.js', ['1024', '768', 'complet'], {}]);
for (const m of ['simple', 'complet', 'brut']) for (const f of ['acces.js']) T.push([f, ['390', '844', m], {}], [f, ['1280', '800', m], {}]);
for (const m of ['simple', 'complet', 'brut']) T.push(['textes.js', ['390', '844', '130', m], {}], ['serres.js', ['390', '844', '130', m], {}]);
const MAL = /ERREUR|ARR[ÊE]T|RAT[ÉE]\b|^\s*(NON|non|✗|KO)\b|\b[1-9]\d* (non|rat|ko|manqu|à côté)/, file = T.filter((t) => t.flat().join(' ').includes(mot)); let bons = 0; const rates = [];
// la page du vrai site, faite une fois avant que plusieurs essais la lisent en même temps
if (file.some(([f]) => /scanner-vrai|coupes/.test(f))) execFileSync('node', ['scripts/facade.mjs', '--silence'], { cwd: join(ICI, '..'), stdio: 'inherit' });
const un = ([f, a, env]) => new Promise((fin) => {
  const nom = `${f.replace(/\.js$/, '')} ${a.join(' ')}${env.L ? ' ' + env.L : ''}${env.TAILLE ? ' ' + env.TAILLE : ''}`, t = Date.now(); let s = '';
  const p = spawn('node', [join(ICI, f), ...a], { env: { ...process.env, ...env }, cwd: ICI }), trop = setTimeout(() => { s += '\nARRÊT trop long'; p.kill('SIGKILL'); }, 300000); p.stdout.on('data', (d) => { s += d; }); p.stderr.on('data', (d) => { s += d; });
  p.on('close', (code) => { clearTimeout(trop); writeFileSync(join(JOURNAL, nom.replace(/\W+/g, '-') + '.txt'), s); const l = s.split('\n').filter((x) => MAL.test(x)); if (code || l.length) { rates.push(nom); console.log(`RATÉ  ${nom} (${Math.round((Date.now() - t) / 1000)} s)\n   ${(l.length ? l : s.trim().split('\n').slice(-3)).slice(0, 6).map((x) => x.trim().slice(0, 260)).join('\n   ')}`); } else bons++; fin(); });
});
const t0 = Date.now(); await Promise.all(Array.from({ length: +combien }, async () => { while (file.length) await un(file.shift()); })); console.log(`${bons} bons, ${rates.length} ratés, ${Math.round((Date.now() - t0) / 1000)} s${rates.length ? '\n' + rates.join('\n') : ''}`); process.exit(rates.length ? 1 : 0);
