#!/usr/bin/env node
// node scripts/partage.mjs : refait public/og-image.jpg (1200 x 630), l'image affichée quand on partage un lien du site.
// C'est la vraie page de présentation, photographiée en milieu de matinée : rien n'est dessiné à part.
// Demande Playwright et la page seule : node scripts/facade.mjs --seule seule
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), R = join(dirname(fileURLToPath(import.meta.url)), '..'), D = join(R, 'seule'), sortie = process.argv[2] || join(R, 'public/og-image.jpg');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.webp': 'image/webp' };
const s = createServer((q, r) => { const f = join(D, decodeURIComponent(q.url.split('?')[0])); if (!f.startsWith(D) || !existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(readFileSync(f)); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, timezoneId: 'Europe/Paris', locale: 'fr-FR' });
await p.addInitScript(() => { const vrai = Date, matin = new vrai(2026, 0, 6, 10, 30).getTime() - vrai.now(); globalThis.Date = class extends vrai { constructor(...a) { a.length ? super(...a) : super(vrai.now() + matin); } static now() { return vrai.now() + matin; } }; });
await p.goto(`http://127.0.0.1:${s.address().port}/index.html`); await p.waitForFunction(() => document.documentElement.classList.contains('avec-3d'), null, { timeout: 30000 });
await p.addStyleTag({ content: `
  .menu, .acces, #parole, #monde { visibility: hidden !important; } #haut .gestes > * { display: none; }
  .scene, body { background: rgb(10,67,74) !important; }
  #haut .gestes::after { content: 'captentdb.fr'; font: 700 26px/1 'Red Hat Display', sans-serif; color: #FF8A66; padding: 6px 0; }
  .logo { transform: scale(1.18); transform-origin: 0 50%; }` });
await p.waitForTimeout(6000);
// photographiée en double, puis réduite : les bords restent nets
const grand = (await p.screenshot({ type: 'png' })).toString('base64'), jpg = Buffer.from(await p.evaluate(async (u) => { const i = new Image(); i.src = 'data:image/png;base64,' + u; await i.decode(); const c = document.createElement('canvas'); c.width = 1200; c.height = 630; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(i, 0, 0, 1200, 630); return c.toDataURL('image/jpeg', 0.88).split(',')[1]; }, grand), 'base64');
writeFileSync(sortie, jpg); console.log(sortie, (jpg.length / 1024).toFixed(0), 'Ko'); await b.close(); s.close();
