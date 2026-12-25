// node urgences.js : les phrases graves reçoivent la bonne main tendue, les phrases banales jamais. Les mêmes phrases passent par le serveur (tests/test_nord.py). env SRC
const { execFileSync } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path');
const src = process.env.SRC || path.join(__dirname, '../src/facade'), racine = path.join(__dirname, '..'), dos = fs.mkdtempSync(path.join(os.tmpdir(), 'urgence-'));
fs.writeFileSync(path.join(dos, 'e.js'), `export { enDanger } from '${src}/nord.js';`);
execFileSync(path.join(racine, 'node_modules/.bin/esbuild'), [path.join(dos, 'e.js'), '--bundle', '--format=cjs', '--platform=node', '--define:SEULE=true', '--define:IMAGES={}', '--log-level=error', '--outfile=' + path.join(dos, 'o.cjs')], { cwd: racine });
const faux = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => '' : k === 'matches' ? false : faux), apply: () => faux, construct: () => faux });
Object.assign(globalThis, { window: globalThis, document: faux, matchMedia: () => ({ matches: false, addEventListener() {} }), location: { hash: '' }, history: {} });
const { enDanger } = require(path.join(dos, 'o.cjs')), L = require('./urgences.json'), VEUT = { detresse: /3114/, dette: /09 74 75 13 13/, arnaque: /01 53 45 62 00/ }; let non = 0, n = 0;
for (const [sorte, l] of Object.entries(L)) for (const q of l) { n++; const r = enDanger(q), bon = VEUT[sorte] ? !!r && VEUT[sorte].test(r) : !r; if (!bon) { non++; console.log(`X ${sorte} : ${q}\n     ${r || 'aucune alerte'}`); } }
fs.rmSync(dos, { recursive: true, force: true }); console.log(`${n - non} sur ${n}`); process.exit(non ? 1 : 0);
