// node essais-vives.js : les deux cases vivantes de la présentation. Le levier ne se montre que sur ordinateur, les actualités partout. L, H : une seule taille au lieu des deux ; VIF=1 : animations ; TROISD=1 : vraie scène
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path');
(async () => {
  const E = process.env, tailles = E.L || E.H ? [[+(E.L || 390), +(E.H || 664)]] : [[390, 664], [1280, 800]], dist = (process.env.DIST || path.join(__dirname, '../seule')), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' }; let oui = 0, non = 0;
  const srv = http.createServer((q, r) => { const f = path.join(dist, decodeURIComponent(q.url.split('?')[0])); fs.readFile(f, (er, d) => { r.writeHead(er ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); }); }).listen(0), port = srv.address().port;
  const nav = await chromium.launch({ args: E.TROISD ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--disable-gpu'] });
  for (const [L, H] of tailles) {
  const mobile = L <= 820 || H <= 500, ctx = await nav.newContext({ viewport: { width: L, height: H }, hasTouch: mobile, isMobile: mobile, reducedMotion: E.VIF ? 'no-preference' : 'reduce' }), p = await ctx.newPage(); p.setDefaultTimeout(9000);
  const ok = (v, m) => { if (v) oui++; else { non++; console.log('NON', `${L}x${H}`, m); } }; p.on('pageerror', (x) => ok(false, 'erreur ' + x.message + (x.stack || '').split('\n')[1])); p.on('console', (x) => { if (x.type() === 'error' && !/favicon|404/.test(x.text())) ok(false, 'console ' + x.text().slice(0, 160)); });
  await p.addInitScript((plat) => { if (plat) { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (x, ...a) { return /webgl/.test(x) ? null : g.call(this, x, ...a); }; } }, !E.TROISD);
  const pose = (ms) => p.waitForTimeout(E.VIF ? ms : Math.min(ms, 220)), val = (f, a) => p.evaluate(f, a), a = async (s, dy = 70) => { await val(({ s, dy }) => { const r = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + r.top - dy, behavior: 'instant' }); }, { s, dy }); await p.waitForTimeout(600); };
  const base = `http://localhost:${port}/test.html`; await p.goto(base); await p.waitForTimeout(E.TROISD ? 4500 : 1200);

  /* le levier : sur ordinateur seulement. Un téléphone ne le montre pas, et aucune touche ne s'y arrête */
  if (mobile) ok(await val(() => { const z = document.querySelector('.v-rythme'); return !z.offsetHeight && [...z.querySelectorAll('a,button,input')].every((x) => !x.offsetParent); }), 'au téléphone, le levier ne se montre pas');
  else {
  await a('.vr-rail', H * .4); await p.waitForTimeout(E.VIF ? 1300 : 0); const place = () => val(() => { const b = document.querySelector('.vr-bouton').getBoundingClientRect(), r = document.querySelector('.vr-rail').getBoundingClientRect(); return (b.left + b.width / 2 - r.left - r.height / 2) / (r.width - r.height) * 3; }), nom = () => val(() => document.querySelector('.vr-dit>.ici b').textContent), hauteur = () => val(() => document.querySelector('.v-rythme').offsetHeight), h0 = await hauteur();
  ok(Math.abs(await place() - 2) < .05, 'départ sur « semaines » ' + await place()); ok(/Quelques semaines/.test(await nom()), 'nom de départ');
  const d0 = await val(() => document.querySelector('.vr-trait').getAttribute('d'));
  for (const [k, n] of [[3, /années/], [1, /journée/i], [0, /Quelques minutes/]]) { await p.locator(`.vr-noms [data-cran="${k}"]`).click(); await pose(900); ok(Math.abs(await place() - k) < .06, `cran ${k} : place ${await place()}`); ok(n.test(await nom()), `cran ${k} : nom ${await nom()}`); ok(await hauteur() === h0, `cran ${k} : la case change de hauteur`); ok(await val((k) => document.querySelectorAll('.vr-tas>.ici').length === 2 && [...document.querySelectorAll('.vr-noms button')].findIndex((b) => b.classList.contains('ici')) === k, k), `cran ${k} : un seul texte à la fois`); }
  ok(await val(() => document.querySelector('.vr-trait').getAttribute('d')) !== d0, 'la courbe a changé');
  const q = await p.locator('.vr-rail').boundingBox(), y = q.y + q.height / 2, X = (k) => q.x + q.height / 2 + (q.width - q.height) * k / 3; await p.mouse.move(X(0), y); await p.mouse.down(); for (let i = 1; i <= 12; i++) { await p.mouse.move(X(i / 12 * 2.8), y); await p.waitForTimeout(16); } ok(await val(() => document.querySelector('.v-rythme').classList.contains('tenu')), 'tenu pendant le geste ' + JSON.stringify([q, await val(({ x, y }) => { const r = document.querySelector('.vr-rail').getBoundingClientRect(), z = document.elementFromPoint(x, y); return [r.left, r.top, scrollY, z && (z.id || String(z.className.baseVal ?? z.className) || z.tagName), document.documentElement.className]; }, { x: X(0), y })])); await p.mouse.up(); await pose(900); ok(Math.abs(await place() - 3) < .06, 'glissé : se cale sur « années » ' + await place());
  await p.locator('.vr-rail input').focus(); await p.keyboard.press('ArrowLeft'); await pose(700); ok(/semaines/.test(await nom()), 'clavier : flèche gauche'); await p.keyboard.press('ArrowLeft'); await pose(900); ok(/journée/i.test(await nom()), 'clavier : encore'); ok(await val(() => document.querySelector('.vr-rail input').getAttribute('aria-valuetext')) === 'La journée' || /journée/i.test(await val(() => document.querySelector('.vr-rail input').getAttribute('aria-valuetext'))), 'nom lu au clavier');
  }

  /* les actualités : on touche un actif, sa courte liste change, et chaque ligne dit ce que ça peut faire au prix */
  await a('.v-actus', mobile ? 70 : 100); const lire = () => val(() => { const z = document.querySelector('.v-actus'), vu = (x) => x.offsetHeight > 0, noms = [...z.querySelectorAll('.va-actifs button')].filter(vu), li = [...z.querySelectorAll('.va-liste li')].filter(vu); return { noms: noms.map((b) => b.textContent), hauts: noms.map((b) => b.offsetHeight), ici: noms.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent).join(), titres: li.map((x) => x.querySelector('b').textContent), effets: li.map((x) => x.querySelector('span').textContent), tout: z.innerText }; });
  let e = await lire(); const { noms } = e, lus = []; ok(/Vos actualités/.test(e.tout) && /Toutes les actualités, choisies selon vos actifs/.test(e.tout), 'le titre et la phrase'); ok(/Titres d’exemple/.test(e.tout), 'marquée « Titres d’exemple »'); ok(noms.length === (mobile ? 3 : 4), 'actifs proposés : ' + noms); ok(e.ici === noms[0], 'le premier est choisi en arrivant : ' + e.ici); ok(e.hauts.every((h) => h >= 44), 'des boutons assez grands pour le doigt : ' + e.hauts);
  for (const nom of [...noms.slice(1), noms[0]]) {
    await p.locator('.va-actifs button', { hasText: nom })[mobile ? 'tap' : 'click'](); await pose(600); e = await lire(); lus.push(...e.titres);
    ok(e.ici === nom, `${nom} : un seul actif choisi, ${e.ici}`); ok(e.titres.length === (mobile ? 2 : 3), `${nom} : ${e.titres.length} titres`); ok(e.effets.every((x) => /prix|monte|baisse/.test(x) && x.length < 90), `${nom} : ce que ça peut faire au prix, en une phrase : ${e.effets.join(' / ')}`); ok(!/achetez|vendez/i.test(e.tout), `${nom} : aucun conseil`);
  }
  ok(new Set(lus).size === lus.length, 'chaque actif a ses propres titres'); ok(!/écart|tri[ée]|gardé|sur 5|\d+ (titre|article|actualité)/i.test(e.tout), 'rien sur ce qu’on écarte, et aucun compte : ' + e.tout.slice(0, 200)); ok(!/press?e triée|écartée?s?|tampon/i.test(await val(() => document.body.innerText)), 'plus un mot du tri dans toute la page');
  await p.locator('.va-actifs button').nth(1).focus(); await p.keyboard.press('Enter'); await pose(500); ok((await lire()).ici === noms[1], 'au clavier aussi'); ok(await val(() => document.querySelector('.va-liste').getAttribute('aria-live') === 'polite'), 'la nouvelle liste se dit à voix haute'); ok(await val(() => document.documentElement.scrollWidth <= innerWidth), 'rien ne déborde');

  /* jusqu'au site : le rythme choisi est déjà réglé à l'inscription, les actualités s'ouvrent */
  if (!mobile) {
  await p.locator('.v-rythme .lien-fort').click(); await p.waitForTimeout(E.TROISD ? 3500 : 1600); ok(/#\/inscription/.test(p.url()), 'inscription ' + p.url());
  await p.locator('.e-inscription [data-monde], .choix-mondes [data-monde], [data-m]').first().click({ timeout: 1500 }).catch(() => {});
  const lu = await val(() => sessionStorage.getItem('captentdb-inscription')); await p.waitForTimeout(300); const lu2 = await val(() => sessionStorage.getItem('captentdb-inscription')); ok(/"rythme":"jour"/.test(lu2 || lu || ''), 'rythme déjà choisi : ' + (lu2 || lu));
  await p.goto(base); await p.waitForTimeout(E.TROISD ? 4000 : 1000);
  }
  await a('.va-bas', H * .5); await p.locator('.va-bas .lien-fort').click(); await p.waitForTimeout(E.TROISD ? 3500 : 1600); ok(/#\/presse/.test(p.url()) && await val(() => /actualités|presse/i.test(document.querySelector('#espace,.espace').textContent)), 'les actualités s’ouvrent ' + p.url());
  await ctx.close();
  }
  await nav.close(); srv.close(); console.log(`vives ${tailles.map((t) => t.join('x')).join(' et ')}${E.VIF ? ' animé' : ''}${E.TROISD ? ' 3D' : ''} : ${oui} oui, ${non} non`);
})().catch((e) => { console.log('ARRÊT', e.message.slice(0, 400)); process.exit(1); });
