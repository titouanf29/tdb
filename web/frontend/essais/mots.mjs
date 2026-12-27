// node mots.mjs : tout mot de métier affiché sur un écran a son explication, dans mots.js, donc dans le glossaire et chez Nord.
// 1. les étiquettes et les sigles, lus dans le code des écrans ; 2. le lexique, en deux phrases simples ; 3. Nord, qui explique chaque mot, aux trois niveaux ; 4. la recherche du glossaire.
import { build } from 'esbuild';
import ts from 'typescript';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compte, demander } from './compte-vrai.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'mots-')), out = join(dos, 'n.mjs');
await build({ stdin: { contents: "export { MOTS } from './facade/espace/mots.js'; export { PRECIS } from './facade/espace/precis.js'; export { AUSSI, ENCORE, SIGLES, motDe, sigleDe, clef } from './facade/espace/noms-courts.js'; export { TERMES, chercher } from './lib/glossary.ts';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, alias: { '@': src }, logLevel: 'error' });
const { MOTS, PRECIS, AUSSI, ENCORE, SIGLES, motDe, sigleDe, clef, TERMES, chercher } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bonnes = 0, ratees = 0; const net = (t) => t.replace(/[\u00a0\u202f\u2060]/g, ' '), rate = (quoi, eu, veut) => { ratees++; console.log(`RATÉ  ${quoi}\n   eu     ${eu}\n   voulu  ${veut}`); }, bon = (quoi, oui, eu, veut) => { if (oui) bonnes++; else rate(quoi, eu, veut); };

/* ---------- 1. les écrans ---------- */
// où une étiquette se tient dans le code : une case de chiffres, une colonne, une ligne de tableau, un réglage
const FACADE = [/\b(?:stat|rang|une|un|ligne)\((?:[^'`(),]{1,40} \? )?'([^']+)'(?: : '([^']+)')?/g, /\b(?:stat|rang|une|un|ligne)\(`([^`$<]+)/g, /\bcolonne\('[^']*', '([^']+)'/g, /\bnom: '([^']+)'/g, /<(?:dt|th)\b[^>]*>([^<$`{]+)</g, /\['([A-ZÀ-Þ][^']{0,40})', (?:\(|n\()/g, /\['[a-z0-9]+', '([^']+)'[,\]]/g, /\btab\('([^']+)'/g];
const REACT = [/\b(?:label|name|nom|terme|titre|title)[=:] ?\{?"([^"{}]+)"/g, /\["([A-ZÀ-Þ][^"]{0,40})", (?!")/g, /<(?:dt|th)\b[^>]*>\s*([^<{]+?)\s*</g];
const E = 'facade/espace/', ECRANS = { [E + 'analyse.js']: [FACADE, 40], [E + 'lecture.js']: [FACADE, 6], [E + 'pro.js']: [FACADE, 25], [E + 'poste.js']: [FACADE, 25], [E + 'tous.js']: [FACADE, 10], [E + 'agir.js']: [FACADE, 10], [E + 'atelier.js']: [FACADE, 6], [E + 'banc.js']: [FACADE, 20], [E + 'temps-brut.js']: [FACADE, 14], [E + 'reperes.js']: [FACADE, 20], [E + 'fiche.js']: [FACADE, 3], ...Object.fromEntries([['Verdict', 1], ['Plan', 6], ['Details', 5], ['Brute', 20], ['Reglages', 5], ['AnnotatedChart', 2]].map(([f, n]) => [`components/analysis/${f}.tsx`, [REACT, n]])), 'app/trading/page.tsx': [REACT, 10], 'app/scanner/page.tsx': [REACT, 8] };
// des mots que tout le monde connaît : pas besoin de les expliquer
const ORDINAIRES = new Set(`
an ans année mois semaine sem jour jours min temps durée depuis janvier février veille maintenant moment fin chaque quatre deux trois
haut bas hausse baisse monte chute fortes grandes plus moins dessus dessous entre près sur si où qui quand comment pourquoi combien tout tous toute seule fois suite puis aucun
prix valeur montant coût total débité euros dollar livre yen payé achat acheter vendre entrée sortie sens gain perte moyen moyenne écart variation part compte garder investi engager engage produit
dernier dernière premier meilleur pire gagnants cas ordinaire reste motif chemin mystère partie liste suivie suivi famille presse agenda rendez vous
voir choisir choisi chercher recherché lire dit analyser commenté complet complète avancé intermédiaire découverte affichage détail contexte scénarios qualité méthode version vérifications données manquantes forme
idée large normale stricte exigence établies visé tenir situe se me sont est ici aller retour arrête piège annuler réessayer rouvrir noter écrivez prévenir chargement suffit londres new york apple
regardez le trop ça somme placée dans fait rapport son historique autres mesures comptes entreprise montre affichée affichées nombre ce source lues confiance typique croissance ventes
`.split(/\s+/).map(clef));
// des codes du programme, et les noms des gens
const CODES = /^(LONG|SHORT|BULL|BEAR|NFD|JSON|SMS|IA|FAITES|ROMPUE|HH|HL|IP|AU|AAPL|GSPC|FCHI|DX|LVMH|BNP|SAP|ASML|DJI|IXIC|RUT|GDAXI|AEX|BFX|SSMI|HSI|KS11|BSESN|MIB|BEL)$/;
// une étiquette se comprend si chaque morceau est expliqué, ou est un mot de tous les jours : « Écart à la MM200 », « Stop si achat »
const reste = (t) => { let l = clef(t).split(' ').filter((m) => m && !/^\d+$/.test(m)); for (let n = Math.min(4, l.length); n; n--) for (let i = 0; i + n <= l.length; i++) { const x = l.slice(i, i + n).join(' '); if (n === 1 && ORDINAIRES.has(x)) continue; if (motDe(x) || sigleDe(x)) { l = [...l.slice(0, i), ...l.slice(i + n)]; i = -1; } } return l.filter((m) => m.length > 1 && !ORDINAIRES.has(m)); };
const inconnus = new Map(), technique = new Set(), noter = (t, f) => inconnus.set(t, [...(inconnus.get(t) || []), f.replace(/^facade\/espace\//, '')]);
for (const [f, [motifs, moins]] of Object.entries(ECRANS)) {
  const code = readFileSync(join(src, f), 'utf8'), l = new Set(); for (const r of motifs) for (const m of code.matchAll(r)) for (const t of m.slice(1)) if (t && /\p{L}{2}|^R$/u.test(t) && t.split(' ').length < 6 && /^[A-ZÀ-Þ0-9×]/.test(t) && !/[<>{}]/.test(t)) l.add(net(t).trim());
  bon(`${f} : les étiquettes se lisent encore`, l.size >= moins, `${l.size} étiquettes`, `${moins} au moins : le code a changé de forme, revoir les motifs`);
  for (const t of l) if (motDe(t) || sigleDe(t)) { bonnes++; if (!/^Mes /.test(t)) technique.add(t); } else if (!reste(t).length) bonnes++; else noter(t, f); // « c'est quoi mes actifs » : il parle de son compte
  // les suites de majuscules, dans tout ce qui s'affiche
  const lire = (t) => { for (const [, s] of t.matchAll(/(?<![\w./#=&'"%-])([A-Z][A-Z&]{1,5}\d{0,3})(?![\w'"=(.])/g)) if (!/^[MLHVCSQTAZ]\d/.test(s) && !CODES.test(s)) { if (sigleDe(s) || motDe(s)) { bonnes++; technique.add(s); } else noter(s, f); } };
  (function voir(n) { if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isJsxText(n)) lire(n.text); else if (ts.isTemplateExpression(n)) [n.head, ...n.templateSpans.map((s) => s.literal)].forEach((x) => lire(x.text)); ts.forEachChild(n, voir); })(ts.createSourceFile(f, code, ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.JS));
}
for (const [t, ou] of inconnus) rate(`« ${t} », affiché dans ${[...new Set(ou)].join(', ')}`, 'aucune explication', 'l’ajouter à mots.js, à ses autres noms (noms-courts.js), ou aux mots ordinaires de cet essai');

/* ---------- 2. le lexique ---------- */
const phrases = (t) => t.split(/(?<=[.!?])\s+(?=[A-ZÀ-Þ0-9«+])/).length, INTERDIT = /[—–]|[Ll]eçon \d|'| {2}|(?:^|[.!?:] )(?:Achetez|Vendez)\b|meilleure stratégie|gain garanti/i;
for (const [nom, dit, lecon] of MOTS) { bon(`« ${nom} », deux phrases simples`, phrases(dit) === 2 && dit.length > 50 && dit.length < 215 && /\.$/.test(dit) && !INTERDIT.test(dit) && Number.isInteger(lecon) && lecon > 0 && lecon < 38, `${phrases(dit)} phrases, ${dit.length} signes, leçon ${lecon} : ${dit}`, 'deux phrases, 50 à 215 signes, une leçon de 1 à 37'); bon(`« ${nom} » n’y est qu’une fois`, MOTS.filter((x) => clef(x[0]) === clef(nom)).length === 1, 'deux fois', 'une seule entrée'); }
for (const [, nom, dit] of PRECIS) bon(`« ${nom} », serré`, (nom === 'Levier' || MOTS.some((x) => x[0] === nom)) && dit.length < 215 && !INTERDIT.test(dit), dit, 'un mot du lexique, sous 215 signes');
{ const vus = new Map(MOTS.map((x) => [clef(x[0]), x[0]])); for (const table of [AUSSI, ENCORE]) for (const [nom, noms] of Object.entries(table)) { bon(`les autres noms de « ${nom} »`, MOTS.some((x) => x[0] === nom), 'ce mot n’est pas dans mots.js', 'un mot du lexique'); for (const n of noms.split(', ')) { const k = clef(n), deja = vus.get(k); bon(`« ${n} », autre nom de « ${nom} »`, k && (!deja || deja === nom), `déjà « ${deja} »`, 'un seul mot pour ce nom'); vus.set(k, nom); } } }

/* ---------- 3. Nord ---------- */
const SEC = /^Je n’ai pas (la|de) réponse|n’est pas arrivé/, C = [0, 1, 2].map((niveau) => compte({ niveau })), dit = async (niveau, q) => net((await demander(C[niveau], q)).dit), plat = (t) => clef(t).split(' ');
for (const n of [0, 1, 2]) for (const nom of [...MOTS.map((x) => x[0]), ...technique]) { const t = await dit(n, `c'est quoi ${nom} ?`), x = motDe(nom), s = sigleDe(nom), la = plat(t); bon(`niveau ${n}, « c'est quoi ${nom} ? »`, !SEC.test(t) && [nom, x?.[0], s?.[0]].some((y) => y && plat(y).some((m) => la.includes(m))), t, `une explication de « ${x?.[0] || nom} »`); }
// les sigles de l'écran, et toutes les façons de les demander
const FACONS = [(s) => `ça veut dire quoi ${s}`, (s) => `ça veut dire quoi ${s} ?`, (s) => `c koi ${s}`, (s) => `sa veut dire koi ${s}`, (s) => `c'est quoi ça ${s}`, (s) => `${s} c'est quoi`, (s) => `${s} ça veut dire quoi`, (s) => `c quoi ${s.toLowerCase()}`, (s) => `${s.toLowerCase()} sa veu dire quoi`, (s) => `kesako ${s}`, (s) => `qu'est-ce que ça veut dire ${s} ?`, (s) => `je comprends pas ${s}`, (s) => `c'est marqué ${s} c'est quoi`, (s) => `que signifie ${s} ?`];
const ATTENDU = { BTC: /^BTC, c’est le nom court du bitcoin\./, ETH: /^ETH, c’est le nom court d’Ethereum\./, SOL: /^SOL, c’est le nom court de Solana\./, XRP: /^XRP, c’est le nom d’une crypto/, BNB: /^BNB, c’est le nom de la crypto de la plateforme Binance/, CAC: /^CAC, ce sont les premières lettres.*quarante grandes entreprises/, 'S&P': /^S&P, c’est .*500 grandes entreprises américaines/, WTI: /^WTI, c’est le nom court du pétrole américain/, 'EUR/USD': /^EUR\/USD, c’est l’euro face au dollar/, DAX: /^DAX, c’est l’indice de la Bourse de Francfort/, GBP: /^GBP, c’est le code de la livre/ };
for (const n of [0, 1, 2]) for (const [s, veut] of Object.entries(ATTENDU)) for (const f of FACONS) { const t = await dit(n, f(s)); bon(`niveau ${n}, « ${f(s)} »`, veut.test(t), t, veut); }
for (const [s] of SIGLES) for (const f of FACONS.slice(0, 7)) { const t = await dit(0, f(s)), x = motDe(s); bon(`« ${f(s)} »`, !SEC.test(t) && (t.startsWith(`${s}, `) || (x && plat(t).includes(plat(x[0])[0]))), t, `« ${s}, c’est… »`); }
for (const [n, q, veut, jamais] of [
  [0, 'BTC', /^BTC, c’est le nom court du bitcoin\. Le bitcoin vaut/], [0, 'btc ?', /^BTC, c’est le nom court du bitcoin\. Le bitcoin vaut/], [2, 'BTC', /^Bitcoin : [\d ]+ €/], [0, 'RSI ça veut dire quoi', /« relative strength index ».*0 à 100/], [0, 'ETF ça veut dire quoi', /« exchange traded fund ».*panier/i], [0, 'c\'est quoi un etf', /panier/], [0, 'c\'est quoi MM200', /200 dernières bougies/], [2, 'c\'est quoi le VWAP', /pondéré par le volume/, /nuit/], [1, 'vwap', /^VWAP\./, /nuit/], [1, 'momentum ça veut dire quoi', /^Élan, ou momentum\./],
  [0, 'c\'est quoi le SL et le TP', /tort.*raison/], [0, 'c\'est quoi un trailing stop', /^Stop suiveur, ou trailing stop\./], [0, 'c\'est quoi un short', /^(Vente à découvert, ou short|Vendre à découvert)/], [0, 'je sais pas c\'est quoi le spread', /écart/], [0, 'tu peux m\'expliquer ce que veut dire PER stp', /price earnings ratio/], [0, 'cé koi la volatilitée', /ampleur/], [0, 'c\'est quoi le détachement du dividende', /se sépare de l’action/], [0, 'c\'est quoi mes positions', /fictif/, /^Position\./], [0, 'c\'est quoi la différence entre un etf et une action', /./, /^ETF\. Un panier.*Action\. Une petite part/], [0, 'c\'est quoi ça', /^Quel mot \?/], [0, 'ça veut dire quoi ?', /^Quel mot \?/], [1, 'SA VEUT DIRE QUOI CA', /^Quel mot \?/], [2, 'c\'est quoi ça ?', /^Quel terme \?/], [0, 'c\'est quoi CA', /chiffre d’affaires/], [0, 'c\'est quoi le CA ?', /chiffre d’affaires/i], [0, 'c\'est quoi une alerte', /^Alerte\. Un message/], [1, 'NVDA ça veut dire quoi', /^NVDA, c’est le nom court de Nvidia en Bourse\./], [2, 'aapl c\'est quoi', /^AAPL, c’est le nom court d’Apple en Bourse\./],
]) { const t = await dit(n, q); bon(`niveau ${n}, « ${q} »`, veut.test(t) && !(jamais && jamais.test(t)), t, `${veut}${jamais ? ` sans ${jamais}` : ''}`); }

/* ---------- 4. le glossaire ---------- */
const noms = (q, precis) => { const r = chercher(q, precis); return [r.noms.map((t) => t.nom), r.textes.map((t) => t.nom)]; };
for (const [nom] of MOTS) bon(`le glossaire a « ${nom} », et le trouve en premier`, TERMES.some((t) => t.nom === nom && t.simple && t.titreLecon) && noms(nom)[0][0] === nom, noms(nom)[0].join(', '), nom);
for (const [q, premier] of [['PER', 'PER'], ['per', 'PER'], ['le per', 'PER'], ['vix', 'VIX'], ['force relative', 'Force relative'], ['valorisation', 'Valorisation'], ['take profit', 'Objectif'], ['sl', 'Stop'], ['BTC', 'BTC'], ['s&p', 'S&P'], ['MM200', 'Moyenne mobile'], ['volatilté', 'Volatilité'], ['levier', 'Effet de levier'], ['Prix / fonds propres', 'Prix sur fonds propres'], ['Dette / capitaux propres', 'Dette sur fonds propres'], ['R', 'R']]) bon(`« ${q} » cherché dans le glossaire`, noms(q)[0][0] === premier, noms(q)[0].join(', ') || 'rien', premier);
for (const q of ['per', 'vix', 'atr', 'sl', 'r', 'etf']) { const [a, b] = noms(q); bon(`« ${q} », trois lettres au plus : un seul nom, et peu de textes`, a.length === 1 && b.length < 7, `${a.join(', ')} | ${b.join(', ')}`, 'pas de morceaux de mots : « perte » contient « per »'); }
bon('« bourse » : les noms d’abord, les textes ensuite', noms('bourse')[0][0] === 'Bourse' && noms('bourse')[0].every((n) => /bourse/i.test(n + (AUSSI[n] || ''))) && noms('bourse')[1].length > 3, noms('bourse').join(' | '), 'Bourse en premier'); bon('un mot qui n’existe pas', !noms('zzzz').flat().length, noms('zzzz').join(' | '), 'rien');

console.log(ratees ? `${ratees} ratée${ratees > 1 ? 's' : ''}, ${bonnes} bonnes` : `${bonnes} bonnes, tout est bon`); process.exit(ratees ? 1 : 0);
