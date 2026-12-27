// node questions.js [tout] [ancien|complet] : pose à Nord les questions de questions.json, sans navigateur, et dit lesquelles tombent à côté. env SRC, JEU (un autre jeu de questions)
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const src = process.env.SRC || path.join(__dirname, '../src/facade'), racine = path.join(__dirname, '..'), dos = fs.mkdtempSync(path.join(os.tmpdir(), 'nord-'));
fs.writeFileSync(path.join(dos, 'e.js'), ["export { chezVousPour } from 'SRC/espace/parler.js';", "export { debanque, enDanger, enClair, lire } from 'SRC/nord.js';", "export { ancien, nouveau, LECONS, ACTIFS } from 'SRC/espace/compte.js';", "export { MOTS } from 'SRC/espace/mots.js';", "export { oral } from 'SRC/espace/oral.js';"].join('\n').replace(/SRC/g, src));
execFileSync(path.join(racine, 'node_modules/.bin/esbuild'), [path.join(dos, 'e.js'), '--bundle', '--format=cjs', '--platform=node', '--external:./prix-*', '--define:SEULE=true', '--define:IMAGES={}', '--log-level=error', '--outfile=' + path.join(dos, 'o.cjs')], { cwd: racine });
const rien = () => {}, faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'matches' ? false : faux), apply: () => faux, construct: () => faux });
Object.assign(globalThis, { window: globalThis, document: faux, matchMedia: () => ({ matches: false, addEventListener: rien }), innerWidth: 390, innerHeight: 844, addEventListener: rien, localStorage: { getItem: () => null, setItem: rien }, sessionStorage: { getItem: () => null, setItem: rien }, location: { hash: '' }, history: {} });
const N = require(path.join(dos, 'o.cjs')), dire = (c, tapee) => { const q = N.oral(tapee), d = N.enDanger(q); return d ? [d, []] : N.chezVousPour(c, q) || N.debanque(q); }, veut = (x) => process.argv.includes(x), L = JSON.parse(fs.readFileSync(process.env.JEU || path.join(__dirname, 'questions.json'), 'utf8')); let non = 0;
const c = veut('ancien') ? N.ancien('europe') : N.nouveau({ ici: 'or', pseudo: 'Léa', mondes: veut('complet') ? ['or', 'europe', 'crypto'] : ['or'], niveau: veut('complet') ? 2 : 0, but: 'comprendre' });
// un compte qui a déjà des actifs et une alerte n'attend pas les mêmes réponses qu'un compte vide
const PLEIN = { 'où est le bouton vendre ?': 'votre accueil', 'comment vendre ?': 'votre accueil', vendre: 'votre accueil', 'où sont mes alertes ?': 'Vous en avez une', 'ou sont mes achats': 'Vos actifs' };
const INTERDIT = /—|–|[Ll]eçon \d|meilleure stratégie|adapté à votre profil|page Stratégie|un seul mot|undefined|null/;
for (const [q, vide, serree, plein] of L) { // la troisième colonne : la définition serrée que lit qui trade déjà ; la quatrième : ce que lit un compte qui a des lignes, avec ses chiffres à lui
  const attendu = (veut('ancien') && (plein || PLEIN[q])) || (veut('complet') && serree) || vide;
  const r = dire(c, q), t = r ? [r[0], ...(r[1] || []).map((x) => x.join(' ')), ...(r[2] || [])].join('\n').replace(/[\u00a0\u202f]/g, ' ') : '', bon = !!r && new RegExp(attendu, 'is').test(t) && !INTERDIT.test(t); if (!bon) non++;
  if (!bon || veut('tout')) console.log((bon ? '  ' : 'X ') + q + '  [' + attendu + ']\n     ' + (r ? r[0] + '\n     ' + (r[1] || []).map((x) => x.join(' → ')).join(' | ') + (r[2] ? '  propose : ' + r[2].join(' / ') : '') : 'aucune réponse'));
}
fs.rmSync(dos, { recursive: true, force: true }); console.log(`${L.length - non} sur ${L.length}`); process.exit(non ? 1 : 0);
