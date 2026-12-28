// repondre.js <prefixe> <l> <h> [filtre] : pose des questions à Nord depuis son onglet, regarde la réponse, puis touche chacun de ses boutons et revient.
// env : ANCIEN=1 (le compte de démonstration, avec des actifs), CALME=1, PHOTOS=0
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const dist = process.env.DIST || path.join(__dirname, '../seule'), vues = path.join(__dirname, 'vues'), [, , nom = 'rep', l = 390, h = 844, filtre = ''] = process.argv, tactile = +l <= 820 || +h <= 500, pause = (ms) => new Promise((f) => setTimeout(f, ms));
let port, nav, oui = 0, non = 0; const ok = (quoi, b, d = '') => { b ? oui++ : non++; if (!b) console.log('  NON  ' + quoi, typeof d === 'string' ? d : JSON.stringify(d)); return b; };
// question, puis ce qu'on attend de chaque bouton : [écran, adresse au repos, dialogue ouvert ?, visite ?]
const QUESTIONS = [
  ['Tu peux me refaire la visite ?', [['accueil', '#/accueil', 'visite']]],
  ['Comment ça marche ici ?', [['accueil', '#/accueil', 'visite'], ['lecon', null, '']]],
  ['Où est la loupe ?', [['accueil', '#/accueil', 'dialogue']]],
  ['Comment poser une alerte ?', [['accueil', '#/accueil', 'dialogue']]],
  ['Préviens-moi si le bitcoin baisse', []], // trois seuils se touchent dans la réponse elle-même
  ['Je veux acheter du Nvidia', [['actif', null, 'dialogue'], ['actif', null, '']]],
  ['Comment jouer ?', [['temps', '#/temps', ''], ['jouer', '#/jouer', '']]],
  ['Je peux changer mes marchés ?', [['accueil', '#/accueil', 'dialogue']]],
  ['Où sont mes réglages ?', [['moi', '#/moi', '']]],
  ['c koi le rythme', [['accueil', '#/accueil', process.env.ANCIEN ? '' : 'dialogue']]],
  ['Comment créer ma stratégie ?', process.env.ANCIEN ? [['creer', '#/creer', ''], ['regles', '#/regles', '']] : [['creer', '#/creer', '']]],
  ['Ça coûte combien ?', []],
  ['Comment acheter ?', [['accueil', '#/accueil', 'dialogue'], ['marches', '#/marches', '']]],
  ['Je suis perdu dans le site', [['accueil', '#/accueil', 'visite']]],
];
async function page(memoire, hash = '') {
  const c = await nav.newContext({ viewport: { width: +l, height: +h }, isMobile: tactile, hasTouch: tactile, deviceScaleFactor: 1, reducedMotion: process.env.CALME ? 'reduce' : 'no-preference', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await c.newPage();
  p.on('pageerror', (e) => { non++; console.log('  ERREUR DE PAGE', String(e.stack || e).slice(0, 400)); });
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  if (memoire) await p.addInitScript((m) => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); for (const [k, v] of Object.entries(m)) localStorage.setItem(k, v); } }, memoire);
  await p.goto(`http://localhost:${port}/test.html${hash}`); await p.waitForFunction(() => window.nordEssai); await pause(1200); return p;
}
const ou = (p) => p.evaluate(() => ({ ecran: document.querySelector('[data-ecran]')?.dataset.ecran, hash: location.hash, visite: !!nordEssai.espace?.visite, dialogue: [...document.querySelectorAll('dialog[open]')].map((d) => d.className + ' ' + (d.querySelector('h2')?.textContent || '').trim()).join(' | '), y: Math.round(scrollY), large: document.documentElement.scrollWidth - document.documentElement.clientWidth, ticket: !!document.activeElement.closest('.x-ordre, .ticket, form') && document.activeElement.tagName === 'INPUT' }));
async function demander(p, q) {
  await p.fill('.causer-e input', q); await p.press('.causer-e input', 'Enter');
  await p.waitForFunction(() => { const x = document.querySelector('.causer-e form'); return x && !x.classList.contains('occupe') && document.querySelectorAll('.causer-e .lui').length; }, null, { timeout: 9000 }); await pause(700);
  return p.evaluate(() => { const l = [...document.querySelectorAll('.causer-e .lui')].pop(), s = [...document.querySelectorAll('.causer-e .suites')].filter((x) => l.compareDocumentPosition(x) & 4).pop(); return { dit: l.textContent, liens: [...(s?.querySelectorAll('a, .geste') || [])].map((a) => [a.textContent, a.getAttribute('href') || 'geste']), propositions: [...(s?.querySelectorAll('button:not(.geste)') || [])].map((b) => b.textContent) }; });
}
(async () => {
  const s = http.createServer((q, r) => { const f = path.join(dist, q.url === '/' ? 'test.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); }); }); await new Promise((f) => s.listen(0, f)); port = s.address().port;
  nav = await chromium.launch(); let memoire = null;
  if (!process.env.ANCIEN) { // un compte neuf, créé pour de vrai
    const p = await page(null, '#/inscription'); await p.evaluate((x) => { for (const c of document.querySelectorAll('.etape:not(.part) [name="monde"]')) if (c.checked !== (c.value === x)) c.click(); }, process.env.MONDE || 'europe'); for (let k = 0; k < 7; k++) { await pause(700); if (k === 6) await p.evaluate(() => document.querySelectorAll('.etape:not(.part) .case-accord input').forEach((c) => c.click())); await p.evaluate(() => document.querySelector('.carte-entree form, form.carte-entree').requestSubmit()); }
    await p.waitForFunction(() => nordEssai.espace?.visite?.etat.lit, null, { timeout: 15000 }); ok('la visite commence à la création du compte', true); await p.click('.v-passer'); await pause(1500); memoire = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage))); await p.context().close();
  }
  for (const [i, [q, attendus]] of QUESTIONS.entries()) {
    if (filtre && !filtre.split(',').includes(String(i))) continue;
    const p = await page(memoire, '#/nord'); const r = await demander(p, q); console.log(`${i}. ${q}\n   ${r.dit}\n   ${r.liens.map((x) => x.join(' → ')).join(' | ')}${r.propositions.length ? '  propositions : ' + r.propositions.join(' / ') : ''}`);
    if (process.env.PHOTOS !== '0') await p.screenshot({ path: path.join(vues, `${nom}-${String(i).padStart(2, '0')}.png`) });
    if (attendus) ok('autant de boutons que prévu', r.liens.length === attendus.length, r.liens);
    const e0 = await ou(p); ok('la page ne déborde pas', e0.large <= 0, e0);
    for (const [k, [ecran, hash, quoi]] of (attendus || []).slice(0, r.liens.length).entries()) {
      if (k) { await p.evaluate(() => { location.hash = '#/nord'; }); await pause(1100); }
      await p.evaluate((n) => { const l = [...document.querySelectorAll('.causer-e .suites')].pop(); l.querySelectorAll('a, .geste')[n].click(); }, k); await pause(3100);
      const e = await ou(p), bon = e.ecran === ecran && (!hash || e.hash === hash) && (quoi === 'visite' ? e.visite : quoi === 'dialogue' ? (!!e.dialogue || (+l > 900 && e.ticket)) && !e.visite : !e.dialogue && !e.visite);
      ok(`« ${r.liens[k]?.[0]} » mène où il faut`, bon, e); console.log(`      ${r.liens[k]?.[0]} : ${e.ecran} ${e.hash} ${e.visite ? '(visite)' : e.dialogue ? '(' + e.dialogue + ')' : ''}`);
      if (process.env.PHOTOS !== '0') await p.screenshot({ path: path.join(vues, `${nom}-${String(i).padStart(2, '0')}-${k}.png`) });
      if (quoi === 'visite') { await p.waitForFunction(() => nordEssai.espace.visite?.etat.lit, null, { timeout: 9000 }); await p.click('.v-passer'); await pause(1500); const f = await ou(p); ok('la visite se passe', !f.visite && f.ecran === 'accueil', f); }
      else if (quoi === 'dialogue' && e.dialogue) { await p.goBack(); await pause(900); const f = await ou(p); ok('Retour ferme le panneau', !f.dialogue && f.ecran === ecran, f); }
      await p.goBack(); await pause(1100); const g = await ou(p); ok('Retour ramène à Nord', g.ecran === 'nord' && !g.dialogue, g);
    }
    await p.context().close();
  }
  console.log(`${oui} oui, ${non} non`); await nav.close(); s.close();
})().catch((e) => { console.error(e); process.exit(1); });
