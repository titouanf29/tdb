#!/usr/bin/env node
// facade.mjs : fabrique la façade du site, c'est-à-dire la page de présentation et l'espace.
//
//   node scripts/facade.mjs                 pour le site : public/facade/ et src/facade/_page.js (lancé tout seul avant « next build » et « next dev »)
//   node scripts/facade.mjs --veille        la même chose, refaite à chaque changement
//   node scripts/facade.mjs --seule <dossier>  la page seule, sans serveur, avec le compte d'exemple : pour la montrer, et pour les essais
//
// Les sources sont dans src/facade. Rien de ce qui est fabriqué ici ne s'enregistre dans le dépôt.
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, watch, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

const ICI = join(dirname(fileURLToPath(import.meta.url)), '..'), SRC = join(ICI, 'src/facade'), SORTIE = join(ICI, 'public/facade'), ADRESSE = '/facade/';
// la page prend dans src/marque/logo.js les deux symboles du logo, le nom et le signe : un seul dessin pour tout
const LOGO = await import('data:text/javascript;base64,' + readFileSync(join(ICI, 'src/marque/logo.js')).toString('base64'));
const MARQUE = `<symbol id="marque" viewBox="${LOGO.CADRE_NOM}">${LOGO.nom(LOGO.VERSIONS.souple)}</symbol><symbol id="signe" viewBox="${LOGO.CADRE_SIGNE}">${LOGO.signe(LOGO.VERSIONS.souple, true)}</symbol>`;
const lire = (f) => { const t = readFileSync(join(SRC, f), 'utf8'); return f === 'page.html' ? t.replace('<!--marque-->', MARQUE) : t; };

/* ---------- le style ---------- */
// Les tailles suivent le réglage du lecteur : 16px s'écrit 1rem. Au réglage normal, rien ne change d'un pixel.
// Les petits textes grandissent en plein, les grands titres un peu moins, les chiffres d'un graphique encore moins : tout tient à l'écran.
// Là où la place est comptée, « 14px/*part .2*/ » ne prend qu'un cinquième de la hausse. Le téléphone dessiné de la présentation, lui, garde ses tailles.
const DESSINE = /\.(ecran|vue|[ehmljsf]-[a-z]+|cadran-fond|montant|geant|zero-geant|ticket|pile|cotes|phrases|bulle|coches|defi|definition|manches)\b/;
const n = (v) => v.toFixed(5).replace(/0+$/, '').replace(/\.$/, '');
function mesure(t, part) {
  const s = [...t.matchAll(/([\d.]+)px/g)].map((m) => +m[1]), haut = Math.min(s[s.length - 1], 20);
  if (t.startsWith('clamp')) return `calc(${t} - ${n(haut * part)}px + ${n(haut * part / 16)}rem)`;
  if (part === 1 && s[0] <= 20) return n(s[0] / 16) + 'rem';
  return `calc(${n(s[0] - haut * part)}px + ${n(haut * part / 16)}rem)`;
}
const souple = (css, sauf) => css.replace(/([^{}]+)\{([^{}]*)\}/g, (tout, qui, corps) => {
  const ou = qui.trim(); if (sauf && sauf.test(ou)) return tout;
  const part = /\btext$/.test(ou) ? .45 : /\.jeton(\.\w+)?$/.test(ou) ? .2 : 1;
  return qui + '{' + corps.replace(/(font-size:|font:(?:\d{3} )?)(clamp\((?:[^()]|\([^()]*\))*px\)|[\d.]+px)(?:\/\*part ([\d.]+)\*\/)?/g, (_, debut, taille, p) => debut + mesure(taille, p ? +p : part)) + '}';
});
// Un survol n'existe qu'avec une souris. Au doigt, il resterait allumé sur le bouton qu'on vient de toucher : on le réserve à qui peut survoler.
function morceaux(s) { const l = []; let p = 0, k = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if ('(['.includes(c)) p++; else if (')]'.includes(c)) p--; else if (c === ',' && !p) { l.push(s.slice(k, i)); k = i + 1; } } return [...l, s.slice(k)]; }
const survol = (css) => css.replace(/([^{};]+)\{([^{}]*)\}/g, (tout, ou, corps) => {
  if (!ou.includes(':hover') || ou[0] === '@') return tout;
  const l = morceaux(ou), sans = l.filter((x) => !x.includes(':hover')), avec = l.filter((x) => x.includes(':hover'));
  return (sans.length ? sans.join(',') + '{' + corps + '}' : '') + '@media (hover:hover){' + avec.join(',') + '{' + corps + '}}';
});
const feuille = async (fichiers, sauf) => survol((await transform(souple(fichiers.map(lire).join(''), sauf), { loader: 'css', minify: true })).code.trim());
const ESPACE = ['espace.css', 'espace-petit.css', 'espace-strategie.css', 'espace-rythme.css', 'espace-seance.css', 'espace-presse.css', 'espace-visite.css', 'espace-temps.css', 'espace-cloche.css', 'espace-marches.css', 'espace-occasions.css', 'espace-analyse.css', 'espace-score.css', 'espace-lecons.css', 'espace-nord.css', 'espace-simple.css', 'espace-brut.css', 'espace-fibo.css', 'espace-expliquer.css', 'espace-choisir.css', 'espace-moi.css', 'espace-cadre.css', 'espace-serre.css'];

/* ---------- la page ---------- */
const FN = '\u202f', NB = '\u00a0'; // une espace fine, une espace qui ne coupe pas
const texte = (t) => t.replace(/(?<=[\p{L}\p{N}_»)’'%€]) ?([?!;:%])(?=[\s<]|$)/gu, (_, s) => FN + s).replace(/«\s*/g, '«' + NB).replace(/\s*»/g, NB + '»')
  .replace(/(?<=\d) (?=\d{3}(?!\d))/g, FN).replace(/(?<=\d)\s?€/g, NB + '€').replace(/\b(\d{1,2}) h (\d{2})\b/g, `$1${NB}h${NB}$2`).replace(/(?<=\p{L})'(?=\p{L})/gu, '’');
const ponctuer = (html) => html.split(/(<style[^]*?<\/style>|<script[^]*?<\/script>|<svg[^]*?<\/svg>)/).map((b, i) => (i % 2 ? b : b.split(/(<[^>]*>)/).map((x, j) => (j % 2 ? x : texte(x))).join(''))).join('');
// « #/lecon/1 » dans les sources ; sur le site, de vraies adresses, que Google suit et qui marchent sans JavaScript
const PORTES = { connexion: '/login', inscription: '/register', accueil: '/visite' }, adresses = (html) => html.replace(/href="#\/([^"]*)"/g, (_, c) => `href="${PORTES[c] || '/visite/' + c}" data-chemin="${c}"`).replace(/(?:target="_blank" rel="noopener" )?href="https:\/\/captentdb\.fr\//g, 'href="/');
const POLICES = [['Red Hat Display', 900, 'titre'], ['Red Hat Text', 700, 'texte']], police = ([nom, gras], url) => `@font-face{font-family:"${nom}";font-style:normal;font-weight:300 ${gras};font-display:swap;src:url(${url}) format("woff2")}`;

/* ---------- les leçons entières ---------- */
// Le texte, les graphiques et les cinq questions viennent de src/lib/cours, comme la page /lecon/N : une seule source. Un petit fichier par leçon, lu quand on l'ouvre.
// Des outils à manipuler, il ne reste que le nom : ils vivent sur la page de la leçon. Les dessins qui manquent au texte sont à part, dans src/facade/espace/figures-lecons.js.
let cours = null; const JOUE = new Set(['nimbo']), TEINTE = { up: 'h', down: 'b', bleu: 'u', 'amber-ink': 'r', ambre: 'o', 'gris-trait': 'g', 'ink-3': 'g', ink: 'e', 'ink-2': 'e' }; // les couleurs, en une lettre : espace-lecons.css les rend
const colle = (t) => t.replace(/(?<=\d) (?=\$)|(?<=[×÷]) (?=\d)|(?<=\d\)?) (?=[×÷] \(?\d)/g, '\u00a0'); // un nombre ne quitte ni son signe, ni son opération
const seul = (f) => import('data:text/javascript;base64,' + readFileSync(join(SRC, f)).toString('base64'));
// Un cours tient en petits entiers : l'ouverture comptée depuis la clôture d'avant, le corps, la mèche du haut, celle du bas. Le pas est assez fin pour qu'un prix rond le reste.
function tasser(b, volume) {
  const ecart = Math.max(...b.map((x) => x.h)) - Math.min(...b.map((x) => x.l)), dec = Math.max(0, Math.ceil(-Math.log10(ecart / 300))), e = (v) => Math.round(v * 10 ** dec), d = []; let avant = 0;
  for (const x of b) { const o = e(x.o), c = e(x.c); d.push(o - avant, c - o, Math.max(0, e(x.h) - Math.max(o, c)), Math.max(0, Math.min(o, c) - e(x.l))); avant = c; }
  return volume ? { dec, d, v: b.map((x) => x.v) } : { dec, d };
}
// Un dessin, prêt pour espace/figures.js : le cours rangé avec ceux de la leçon (une seule fois, même s'il sert à dix étapes), les couleurs en une lettre, les nombres sans leurs poussières.
function dessins(serie, net, propres) {
  const cles = [], cours = [], volumes = new Set(), CODE = new Set(['g', 'c', 'type', 'cote', 'bougies']);
  const ranger = (b, volume) => { const k = JSON.stringify(b.map((x) => [x.o, x.h, x.l, x.c])); let i = cles.indexOf(k); if (i < 0) { i = cles.push(k) - 1; cours.push(b); } if (volume) volumes.add(i); return i; };
  const net1 = (x, cle) => (typeof x === 'number' ? +x.toPrecision(9) : typeof x === 'string' ? (/^var\(--cap-/.test(x) ? TEINTE[x.slice(10, -1)] || 'e' : CODE.has(cle) ? x : cle === 'leg' || cle === 'titre' ? net(x) : texte(colle(x))) : Array.isArray(x) ? x.map((y) => net1(y, cle)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).filter(([, v]) => v !== undefined).map(([k, v]) => [k === 'couleur' ? 'c' : k, net1(v, k)])) : x);
  // une courbe peut se dire comme un cours, par ses points de passage : elle part alors de 100, et se lit en pour cent de mouvement
  const courbe = ({ chemin, graine, bruit, ...x }) => (chemin ? { ...x, v: serie(chemin, { graine, bruit }).map((b) => +(b.c - 100).toFixed(2)) } : x);
  // `comme` : reprendre le énième cours de la leçon ; `fenetre` : n'en garder qu'un morceau ; `meches` : reprendre une bougie à la main, { 19: { h: 1.1018 } }
  const vue = ({ bougies, chemin, graine, bruit, meche, meches, volume, hauteur, apparition, sansSurvol, comme, fenetre, ...c }) => { if (comme !== undefined) bougies = propres[comme]; if (fenetre) bougies = bougies.slice(fenetre[0], fenetre[1] + 1); if (c.courbes) c = { ...c, courbes: c.courbes.map(courbe) }; if (chemin) bougies = serie(chemin, { graine, bruit, meche }).map((b, i) => ({ ...b, ...meches?.[i], ...(volume ? { v: volume[i] ?? b.v } : {}) })); return { ...net1(c), ...(bougies ? { s: ranger(bougies, c.panneaux?.includes('volume')) } : {}) }; };
  return {
    graphique: (b) => [{ t: 'fig', leg: b.legende && net(b.legende), vues: [vue(b.cfg)] }],
    // des étapes qui changent de cours en chemin sont deux dessins : on ne compare pas ce que l'on ne voit pas ensemble
    scenes(b) { const l = []; for (const s of b.scenes) { const v = { leg: net(s.legende).replace(/^(<b>)?\d+\.(<\/b>)?\s/, ''), ...vue(s.cfg) }, d = l[l.length - 1]; if (d && d.vues[0].s === v.s) d.vues.push(v); else l.push({ t: 'fig', vues: [v] }); } if (b.titre) l[0].titre = net(b.titre); return l; },
    // un dessin ajouté : une vue, des étapes (`vues`) ou plusieurs cas côte à côte (`cas`)
    plus({ apres, leg, titre, commun, vues, cas, ...v }) { return { t: 'fig', ...(titre ? { titre: net(titre) } : {}), ...(leg ? { leg: net(leg) } : {}), ...(commun ? { commun } : {}), ...(cas ? { cas: cas.map((x) => vue({ ...v, ...x })) } : { vues: (vues || [{}]).map((x) => vue({ ...v, ...x })) }) }; },
    series: () => cours.map((b, i) => tasser(b, volumes.has(i))),
  };
}
const lesCours = () => (cours ||= (async () => {
  const numeros = readdirSync(join(ICI, 'src/lib/cours/lecons')).map((f) => parseInt(f, 10)).filter(Boolean).sort((a, b) => a - b), vide = { name: 'sans-dessin', setup(b) { b.onResolve({ filter: /components\// }, () => ({ path: 'vide', namespace: 'vide' })); b.onLoad({ filter: /.*/, namespace: 'vide' }, () => ({ contents: 'module.exports = new Proxy({}, { get: (_, k) => (k === "__esModule" ? false : () => null) });', loader: 'js' })); } };
  const r = await build({ absWorkingDir: ICI, bundle: true, write: false, format: 'esm', logLevel: 'error', jsx: 'transform', jsxFactory: 'rien', jsxFragment: 'rien', banner: { js: 'const rien = () => null;' }, plugins: [vide], stdin: { resolveDir: ICI, loader: 'ts', contents: numeros.map((n) => `export { default as l${n} } from './src/lib/cours/lecons/${String(n).padStart(2, '0')}';`).join('') + "export { nommer } from './src/lib/cours/liens'; export { serie } from './src/lib/cours/marche';" } });
  const m = await import('data:text/javascript;base64,' + Buffer.from(r.outputFiles[0].text).toString('base64')), PLUS = (await seul('espace/figures-lecons.js')).default, net = (t) => texte(colle(m.nommer(t)).replace(/<\/?em>/g, '').replace(/<span class="mot">([^]*?)<\/span>/g, '<b>$1</b>').replace(/<b style=[^>]*>/g, '<b>').replace(/<a href="\/(lecon\/\d+)"[^>]*>([^]*?)<\/a>/g, '<button type="button" class="lien-mot" data-vers="$1">$2</button>'));
  const nets = (x) => (typeof x === 'string' ? net(x) : Array.isArray(x) ? x.map(nets) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 't' ? v : nets(v)])) : x), titre = (b) => b.t === 'h' || b.t === 'H';
  return Object.fromEntries(numeros.map((n) => {
    const l = m['l' + n], blocs = l.parties.flatMap((p) => [...(p.titre ? [{ t: 'H', texte: p.titre }] : []), ...p.blocs]).filter((b) => !JOUE.has(b.t)), ajouts = new Map();
    const propres = [...new Map(blocs.flatMap((b) => (b.t === 'graphique' ? [b.cfg] : b.t === 'scenes' ? b.scenes.map((s) => s.cfg) : [])).map((c) => [JSON.stringify(c.bougies.map((x) => x.c)), c.bougies])).values()], D = dessins(m.serie, net, propres);
    for (const [nom, f] of Object.entries(PLUS[n] || {})) { // « 16 : { titre de la partie : dessin } » ; `apres` compte les blocs qui passent devant, un paragraphe si rien n'est dit
      const i = nom ? blocs.findIndex((b) => titre(b) && b.texte === nom) : -1; if (nom && i < 0) throw new Error(`La leçon ${n} n’a plus de partie « ${nom} » : à corriger dans src/facade/espace/figures-lecons.js`);
      let fin = i + 1; while (fin < blocs.length && !titre(blocs[fin])) fin++; for (const x of [f].flat()) { const ou = Math.min(fin, i + 1 + (x.apres ?? 1)); ajouts.set(ou, [...(ajouts.get(ou) || []), D.plus(x)]); }
    }
    const suite = blocs.flatMap((b, i) => [...(ajouts.get(i) || []), ...(D[b.t] ? D[b.t](b) : [b.t === 'outil' ? { t: 'outil', titre: net(b.titre) } : nets(b)])]).concat(ajouts.get(blocs.length) || []);
    return [n, { ...nets({ promesse: l.promesse, mots: l.mots, retenir: l.retenir, quiz: l.quiz.map((q) => ({ q: q.question, r: q.options, juste: q.correct, dit: q.explanation })) }), texte: suite, series: D.series() }];
  }));
})());
const COURS = { name: 'cours', setup(b) {
  b.onResolve({ filter: /\/_cours\.js$/ }, () => ({ path: 'index', namespace: 'cours' })); b.onResolve({ filter: /^lecon-\d+$/, namespace: 'cours' }, (a) => ({ path: a.path, namespace: 'cours' }));
  b.onLoad({ filter: /.*/, namespace: 'cours' }, async ({ path }) => { const l = await lesCours(); return path === 'index' ? { contents: `export const ENTIERES = {${Object.keys(l).map((n) => `${n}: () => import('lecon-${n}')`).join(',')}};` } : { contents: `export default ${JSON.stringify(l[path.slice(6)])}` }; });
} };

/* ---------- les deux filets de la tête ---------- */
const tete = async (seule) => (await transform(lire('tete.js'), { minify: true, target: 'es2015', legalComments: 'none', define: { SEULE: String(seule) } })).code.trim().replace(/<\/script/gi, '<\\/script');

/* ---------- les modules ---------- */
const modules = (styleEspace, plus) => build({
  absWorkingDir: ICI, bundle: true, splitting: true, format: 'esm', minify: true, target: 'es2020', supported: { 'regexp-lookbehind-assertions': false } /* tete.js les apprend aux iPhone d'avant iOS 16.4 */, legalComments: 'none', metafile: true, logLevel: 'error',
  plugins: [{ name: 'style-espace', setup(b) { b.onResolve({ filter: /\/_style\.js$/ }, () => ({ path: 'style-espace', namespace: 'style' })); b.onLoad({ filter: /.*/, namespace: 'style' }, () => ({ contents: styleEspace, loader: 'text' })); } }, COURS], ...plus,
});
const poids = (f) => { const t = readFileSync(f); return `${String(t.length).padStart(8)} ${String(gzipSync(t).length).padStart(8)}`; };

/* ---------- pour le site ---------- */
export async function pourLeSite({ silence = false } = {}) {
  // Les nouveaux fichiers d'abord, le ménage ensuite : une page ouverte pendant ce temps ne perd rien.
  mkdirSync(SORTIE, { recursive: true }); const faits = new Set();
  const marquer = (nom, contenu) => { const e = createHash('sha256').update(contenu).digest('hex').slice(0, 10), i = nom.lastIndexOf('.'), f = `${nom.slice(0, i)}-${e}${nom.slice(i)}`; writeFileSync(join(SORTIE, f), contenu); faits.add(f); return ADRESSE + f; };
  const images = Object.fromEntries(readdirSync(join(SRC, 'img')).map((f) => [f, marquer(f, readFileSync(join(SRC, 'img', f)))]));
  const urls = Object.fromEntries(POLICES.map(([, , f]) => [f, marquer(`police-${f}.woff2`, readFileSync(join(SRC, 'polices', f + '.woff2')))]));
  const styleEspace = await feuille(ESPACE), stylePage = await feuille(['style.css'], DESSINE);
  const r = await modules(styleEspace, { entryPoints: ['src/facade/app.js'], outdir: 'public/facade', entryNames: '[name]-[hash]', chunkNames: '[name]-[hash]', define: { SEULE: 'false', IMAGES: JSON.stringify(images) } });
  const sorties = Object.entries(r.metafile.outputs), de = (f) => '/' + f.replace(/^public\//, ''), celui = (f) => sorties.find(([, o]) => o.entryPoint === 'src/facade/' + f), suivis = (o) => o.imports.filter((x) => x.kind === 'import-statement').map((x) => de(x.path));
  for (const [f] of sorties) faits.add(f.replace(/^public\/facade\//, ''));
  // tout ce qu'un fichier appelle, de proche en proche ; et pour chaque écran qui vient plus tard, ce que l'espace n'a pas déjà
  const chaine = (f, vus = new Set([f])) => { for (const x of r.metafile.outputs[f].imports) if (x.kind === 'import-statement' && !vus.has(x.path)) { vus.add(x.path); chaine(x.path, vus); } return vus; };
  const [app, espace, trois] = ['app.js', 'espace.js', 'trois.js'].map(celui), deja = new Set([...chaine(app[0]), ...chaine(espace[0])]);
  const ecrans = Object.fromEntries(sorties.filter(([, o]) => /^src\/facade\/espace\/[a-z-]+\.js$/.test(o.entryPoint || '')).map(([f, o]) => [o.entryPoint.replace(/^.*\/|\.js$/g, ''), [...chaine(f)].filter((x) => !deja.has(x)).map(de)]));
  const fichiers = { app: de(app[0]), avant: suivis(app[1]), espace: de(espace[0]), avantEspace: [...chaine(espace[0])].slice(1).map(de), ecrans, trois: de(trois[0]), titre: urls.titre, texte: urls.texte };
  writeFileSync(join(SRC, '_page.js'), `// fait par scripts/facade.mjs\nexport const STYLE = ${JSON.stringify(POLICES.map((p) => police(p, urls[p[2]])).join('') + stylePage)};\nexport const CORPS = ${JSON.stringify(adresses(ponctuer(lire('page.html'))).trim())};\nexport const FICHIERS = ${JSON.stringify(fichiers)};\nexport const TETE = ${JSON.stringify(await tete(false))};\n`);
  for (const f of readdirSync(SORTIE)) if (!faits.has(f)) rmSync(join(SORTIE, f), { force: true });
  if (!silence) for (const [f] of sorties.sort((a, b) => b[1].bytes - a[1].bytes)) console.log(f.replace(/^public\/facade\//, '').padEnd(28), poids(join(ICI, f)));
  return fichiers;
}

/* ---------- la page seule ---------- */
const BASE = ':root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}';
export const MOMENT = "(function(){var d=new Date(),h=d.getHours()+d.getMinutes()/60;document.documentElement.dataset.moment=h>=22||h<5.5?'nuit':h<11?'matin':h<18?'jour':'soir'})()";
const PRIX = ['or', 'btc', 'cac', 'aapl', 'eurusd'];
export async function pageSeule(ou) {
  const manque = PRIX.filter((p) => !existsSync(join(SRC, 'prix', p + '.js'))); if (manque.length) throw new Error('Les prix du jeu manquent (' + manque.join(', ') + '). Lancez d’abord : python3 scripts/prix.py');
  mkdirSync(ou, { recursive: true }); for (const f of readdirSync(ou)) if (/\.(js|html|webp)$/.test(f)) rmSync(join(ou, f));
  const imgs = readdirSync(join(SRC, 'img')); for (const f of imgs) copyFileSync(join(SRC, 'img', f), join(ou, f));
  const styleEspace = await feuille(ESPACE), stylePage = await feuille(['style.css'], DESSINE);
  await modules(styleEspace, { entryPoints: ['src/facade/app.js', 'src/facade/espace.js', 'src/facade/trois.js', ...PRIX.map((p) => ({ in: `src/facade/prix/${p}.js`, out: 'prix-' + p }))].map((e) => (typeof e === 'string' ? { in: e, out: e.replace(/^.*\/|\.js$/g, '') } : e)), outdir: ou, entryNames: '[name]', chunkNames: 'commun-[hash]', define: { SEULE: 'true', IMAGES: JSON.stringify(Object.fromEntries(imgs.map((f) => [f, f]))) } });
  // les polices ferment la page : sur une petite connexion, le texte s'affiche sans les attendre
  const polices = POLICES.map((p) => police(p, 'data:font/woff2;base64,' + readFileSync(join(SRC, 'polices', p[2] + '.woff2')).toString('base64'))).join('');
  const page = `${lire('seule.html').trim()}\n<script>${await tete(true)}${MOMENT}</script>\n<link rel="modulepreload" href="app.js">\n<style id="style-page">${stylePage}</style>\n\n${ponctuer(lire('page.html')).trim()}\n\n<style>${polices}</style>\n<script type="module" src="app.js"></script>\n`;
  writeFileSync(join(ou, 'index.html'), page);
  writeFileSync(join(ou, 'test.html'), `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>${BASE}</style></head><body>${page}</body></html>`);
  for (const f of readdirSync(ou).filter((x) => /\.(js|html)$/.test(x))) console.log(f.padEnd(28), poids(join(ou, f)));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , mode, ou] = process.argv;
  if (mode === '--seule') await pageSeule(resolve(ou && !ou.startsWith('--') ? ou : 'seule'));
  else {
    await pourLeSite({ silence: mode === '--silence' || mode === '--veille' });
    if (mode === '--veille') { // le dossier entier est regardé ; plusieurs changements d'affilée ne font qu'une fabrication
      let t = 0; console.log('La façade se refait à chaque changement.');
      watch(SRC, { recursive: true }, (_, f) => { if (/^_page\.js$/.test(f || '')) return; if (/figures-lecons/.test(f || '')) cours = null; clearTimeout(t); t = setTimeout(() => pourLeSite({ silence: true }).then(() => console.log('façade refaite'), (e) => console.error(e.message)), 160); });
    }
  }
}
