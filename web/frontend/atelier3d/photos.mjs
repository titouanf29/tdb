#!/usr/bin/env node
// node atelier3d/photos.mjs [monde…] : photographie les mondes cuits, pour la version légère du site (src/facade/img/monde-*.webp).
// Affiche aussi le haut des deux grands objets de chaque photo : c'est le tableau SOMMETS de src/facade/scene-plate.js.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(import.meta.url)('playwright'), F = join(dirname(fileURLToPath(import.meta.url)), '../src/facade'), IMG = join(F, 'img');
const mondes = process.argv.slice(2).length ? process.argv.slice(2) : ['crypto', 'europe', 'usa', 'or', 'devises'], images = Object.fromEntries(readdirSync(IMG).map((f) => [f, '/' + f]));
const js = (await build({ entryPoints: [join(F, 'essai-socles.js')], bundle: true, write: false, format: 'iife', logLevel: 'error', define: { SEULE: 'true', IMAGES: JSON.stringify(images) } })).outputFiles[0].text;
const s = createServer((q, r) => { const f = q.url.slice(1); if (images[f]) { r.writeHead(200, { 'content-type': 'image/webp' }); return r.end(readFileSync(join(IMG, f))); } r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); r.end(q.url === '/' ? `<script>${js.replace(/<\/script/g, '<\\/script')}</script>` : ''); }).listen(0);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), p = await b.newPage(); p.on('pageerror', (e) => console.error(String(e))); await p.goto(`http://127.0.0.1:${s.address().port}/`); await p.waitForFunction('window.pret');
const S = {}; for (const id of mondes) { const { image, sommets } = await p.evaluate((x) => window.photo(x), id), o = Buffer.from(image.split(',')[1], 'base64'); writeFileSync(join(IMG, `monde-${id}.webp`), o); S[id] = sommets; console.log(id, (o.length / 1024).toFixed(1), 'Ko'); }
console.log('SOMMETS', JSON.stringify(S)); await b.close(); s.close();
