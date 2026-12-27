#!/usr/bin/env node
// nord-images.mjs : photographie Nord pour les pages React, une image par humeur.
//   node scripts/nord-images.mjs [dossier]      écrit src/images/nord/*.webp (demande Playwright)
// À relancer seulement si le personnage change : les images, elles, s'enregistrent dans le dépôt.
//
// Chaque image contient quatre vues l'une sous l'autre, lues par styles/nord.css :
//   1. Nord, le foulard de la couleur de son corps ;
//   2. la place exacte du foulard, que la page peint avec la couleur de la personne ;
//   3. les ombres et les reflets du tissu, à poser sur cette couleur ;
//   4. ses paupières, pour qu'il cligne des yeux (rien quand il les a déjà fermés).
import { createRequire } from 'node:module'; import { mkdirSync, writeFileSync } from 'node:fs'; import { dirname, join } from 'node:path'; import { fileURLToPath } from 'node:url'; import { build } from 'esbuild'; import sharp from 'sharp';
const { chromium } = createRequire(import.meta.url)('playwright'), ICI = join(dirname(fileURLToPath(import.meta.url)), '..'), SORTIE = process.argv[2] || join(ICI, 'src/images/nord');
// l'humeur de la page, le geste du personnage, et l'instant où on le prend
const HUMEURS = {
  content: ['calme', { t: 1 }], salue: ['salue', { t: 1.02 }], pointe: ['montre', { t: 1.2 }], cap: ['montre', { t: 1.2, regard: [.2, .5] }], reflechit: ['cherche', { t: 1.15 }],
  fete: ['joie', { t: 1.14 }], surpris: ['surprise', { t: .7 }], prudent: ['calme', { t: 1, regard: [-.95, -.25], moue: true }], triste: ['peine', { t: 1.7, moue: true }], dort: ['dort', { t: 1.6 }],
};
const RIENS = new Set(['salue', 'fete', 'dort']); // il a déjà les yeux fermés : rien à cligner
const TAILLES = [['', 400, 80], ['-petit', 132, 82]], TISSUS = [0x0f6a70, 0x2d46c9, 0xa8324a, 0x935c08, 0x24784f, 0x7a3e9d, 0x46607a]; // les sept couleurs de styles/cadre.css

const js = (await build({ entryPoints: [join(ICI, 'src/facade/pack.js')], bundle: true, write: false, format: 'iife', minify: true, loader: { '.webp': 'dataurl' }, define: { SEULE: 'false', IMAGES: '{}' }, logLevel: 'error' })).outputFiles[0].text;
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 400, height: 300 } }); p.on('pageerror', (e) => { console.error(String(e)); process.exitCode = 1; });
await p.setContent('<!doctype html><body>'); await p.addScriptTag({ content: js }); await p.waitForFunction(() => window.pret);
mkdirSync(SORTIE, { recursive: true });
for (const [nom, [geste, options]] of Object.entries(HUMEURS)) {
  const poids = [];
  for (const [suffixe, n, qualite] of TAILLES) {
    const url = await p.evaluate(async ({ geste, options, n, cligne, tissus }) => {
      const lire = async (u) => { const i = new Image(); i.src = u; await i.decode(); return i; }, g = n * 3, cadre = { n: g, haut: 2.36, y: .152 };   // photographié en triple, puis réduit : les bords sont lisses
      const CORPS = 0xffb82c, photo = async (c, plus) => reduire(await lire(window.pose(geste, c, { ...cadre, ...options, ...plus })));
      function reduire(i) { let c = i, t = g; while (t > n) { const s = Math.max(n, Math.round(t / 1.8)), d = document.createElement('canvas'); d.width = d.height = s; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, s, s); c = d; t = s; } return c.getContext('2d').getImageData(0, 0, n, n); }
      const nu = await photo(CORPS), place = reduire(await lire(window.foulardSeul())), clos = cligne ? await photo(CORPS, { ferme: true }) : null, peints = []; for (const c of tissus) peints.push([[c >> 16, c >> 8 & 255, c & 255], await photo(c)]);
      const feuille = document.createElement('canvas'); feuille.width = n; feuille.height = n * 4; const x = feuille.getContext('2d'); 
      // la place du foulard : du blanc, plus ou moins opaque
      const relief = x.createImageData(n, n), clair = ([r, v, b]) => .2126 * r + .7152 * v + .0722 * b;
      for (let i = 0; i < place.data.length; i += 4) {
        const part = place.data[i] / 255, a = part * place.data[i + 3]; place.data[i] = place.data[i + 1] = place.data[i + 2] = 255; place.data[i + 3] = a;
        if (nu.data[i + 3] < 250) nu.data[i + 3] *= 1 - part; // au bord de la silhouette, le tissu seul : pas de liseré orange
        if (part < .5) continue; let s = 0; for (const [c, im] of peints) { const l = clair(im.data.subarray(i, i + 3)), l0 = clair(c); s += l < l0 ? l / l0 - 1 : (l - l0) / (255 - l0); } s /= peints.length;
        relief.data[i] = relief.data[i + 1] = relief.data[i + 2] = s > 0 ? 255 : 0; relief.data[i + 3] = Math.abs(s) * 255;
      }
      x.putImageData(nu, 0, 0); x.putImageData(place, 0, n); x.putImageData(relief, 0, 2 * n);
      // les paupières : seulement ce qui change quand il ferme les yeux
      if (clos) { const garde = new Uint8Array(n * n); for (let i = 0; i < n * n; i++) { const k = i * 4; garde[i] = Math.abs(clos.data[k] - nu.data[k]) + Math.abs(clos.data[k + 1] - nu.data[k + 1]) + Math.abs(clos.data[k + 2] - nu.data[k + 2]) > 14 ? 1 : 0; }
        const r = Math.max(1, Math.round(n / 140)); for (let Y = 0; Y < n; Y++) for (let X = 0; X < n; X++) { let v = 0; for (let j = -r; j <= r && !v; j++) for (let i = -r; i <= r && !v; i++) v = garde[(Y + j) * n + X + i] ? 1 : 0; if (!v) clos.data[(Y * n + X) * 4 + 3] = 0; } x.putImageData(clos, 0, 3 * n); }
      return feuille.toDataURL('image/png');
    }, { geste, options, n, cligne: !RIENS.has(nom), tissus: TISSUS });
    const o = await sharp(Buffer.from(url.split(',')[1], 'base64')).webp({ quality: qualite, alphaQuality: 60, effort: 6, smartSubsample: true }).toBuffer(); writeFileSync(join(SORTIE, `${nom}${suffixe}.webp`), o); poids.push((o.length / 1024).toFixed(1));
  }
  console.log(nom.padEnd(10), poids.join(' Ko, '), 'Ko');
}
await b.close();
