// vif.js : ouvre la maquette en temps réel (vrais clics, vraies attentes), version légère de Nord sauf trois:true.
// const { ouvrir } = require('./vif.js'); const o = await ouvrir({ l: 390, h: 844 });
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
exports.ouvrir = async function ({ l = 390, h = 844, dist = process.env.DIST || path.join(__dirname, '../seule'), hash = '', trois = false, calme = false, echelle = 1, heure = null, zoom = 0, tard = false, route = null, avant = null } = {}) {
  const tactile = l <= 820, s = http.createServer((q, r) => { const f = path.join(dist, q.url === '/' ? 'test.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(e ? '' : d); }); }); await new Promise((f) => s.listen(0, '127.0.0.1', f));
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const c = await b.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: echelle, hasTouch: tactile, isMobile: tactile, reducedMotion: calme ? 'reduce' : 'no-preference', timezoneId: 'Europe/Paris', locale: 'fr-FR' }), p = await c.newPage(), erreurs = []; p.setDefaultTimeout(8000);
  p.on('pageerror', (e) => erreurs.push('exception : ' + String(e.stack || e).slice(0, 500))); p.on('console', (m) => { if (m.type() === 'error') erreurs.push('console : ' + m.text().slice(0, 300)); });
  if (heure !== null) await p.clock.install({ time: new Date(heure) }).then(() => p.clock.resume()); // ex. '2026-12-23T14:00:00+01:00'
  if (!trois) await p.addInitScript(() => { localStorage.setItem('captentdb-animations', 'legeres'); });
  if (zoom) await p.addInitScript((z) => { addEventListener('DOMContentLoaded', () => { document.documentElement.style.fontSize = z + '%'; }); }, zoom);
  if (avant) await p.addInitScript(avant); if (route) await p.route('**/*.js', route); await p.goto(`http://127.0.0.1:${s.address().port}/${hash}`); await p.waitForFunction(() => window.nordEssai, null, { timeout: 30000 }); if (!tard) await p.evaluate(() => nordEssai.tout()); await p.waitForTimeout(600);
  const o = { p, b, erreurs, tactile, fermer: async () => { await b.close(); s.close(); },
    // un compte neuf, par de vrais gestes. niveau : 0 je débute, 1 j'ai les bases, 2 je trade déjà. but : comprendre, tester, suivre. rythme : minutes, journee, semaines, annees
    async compte({ monde = 'or', niveau = 0, but = 'comprendre', visite = false } = {}) {
      await p.evaluate(() => { location.hash = '#/inscription'; }); await p.waitForSelector('.etape.q-monde'); await p.waitForTimeout(500); const suite = async (q) => { await p.click('form.carte-entree button[type=submit]'); await p.waitForSelector('.etape.q-' + q + ':not(.part)'); await p.waitForTimeout(380); };
      for (const v of await p.$$eval('.etape:not(.part) [name=monde]:checked', (x) => x.map((i) => i.value))) if (v !== monde) await p.click(`.etape:not(.part) label:has([value=${v}])`); if (!(await p.$(`.etape:not(.part) [value=${monde}]:checked`))) await p.click(`.etape:not(.part) label:has([value=${monde}])`);
      await suite('pseudo'); await suite('niveau'); await p.click(`.etape:not(.part) label:has([name=niveau][value="${niveau}"])`); await p.click('form.carte-entree button[type=submit]'); await p.waitForSelector('.etape.q-rythme:not(.part), .etape.q-but:not(.part)'); await p.waitForTimeout(380); if (await p.$('.etape.q-rythme:not(.part)')) await suite('but'); await p.click(`.etape:not(.part) label:has([name=but][value=${but}])`); await suite('clefs'); await suite('accord');
      await p.click('.etape:not(.part) [name=age]'); await p.click('.etape:not(.part) [name=cgu]'); await p.click('form.carte-entree button[type=submit]'); await p.waitForSelector('.fe-accueil'); if (visite) return; if (niveau === 2) { await p.waitForTimeout(1600); return; } /* qui trade déjà n'est pas visité d'office */ await p.waitForSelector('.v-carte.la', { timeout: 15000 }); await p.waitForTimeout(500); await p.click('.v-passer'); await p.waitForFunction(() => !document.querySelector('.visite')); await p.waitForTimeout(700); },
    aller: async (r) => { await p.evaluate((x) => { location.hash = '#/' + x; }, r); await p.waitForTimeout(1100); },
    photo: (f, entier = false) => p.screenshot({ path: f, type: 'jpeg', quality: 82, fullPage: entier }) };
  return o;
};
