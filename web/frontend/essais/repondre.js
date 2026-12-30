// repondre.js <prefixe> <l> <h> [filtre] : pose des questions à Nord depuis son onglet, regarde la réponse, puis touche chacun de ses boutons et revient.
// env : ANCIEN=1 (le compte de démonstration, avec des actifs), NIVEAU=0, 1 ou 2 (le profil du compte neuf, 0 par défaut), MONDE=europe, CALME=1, PHOTOS=0
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const dist = process.env.DIST || path.join(__dirname, '../seule'), vues = path.join(__dirname, 'vues'), [, , nom = 'rep', l = 390, h = 844, filtre = ''] = process.argv, tactile = +l <= 820 || +h <= 500, pause = (ms) => new Promise((f) => setTimeout(f, ms));
let port, nav, oui = 0, non = 0; const ok = (quoi, b, d = '') => { b ? oui++ : non++; if (!b) console.log('  NON  ' + quoi, typeof d === 'string' ? d : JSON.stringify(d)); return b; };
const ANCIEN = !!process.env.ANCIEN, NIVEAU = +(process.env.NIVEAU || 0), debute = !ANCIEN && !NIVEAU;
// une question, telle qu'on la tape, puis les adresses attendues pour un débutant au compte neuf. Les autres profils ont parfois d'autres boutons : jamais plus de trois
const QUESTIONS = [
  ['Tu peux me refaire la visite ?', ['#/accueil/visite']],
  ['Comment ça marche ici ?', ['#/accueil/visite', '#/lecon/1']],
  ['Où est la loupe ?', ['#/accueil/chercher']],
  ['Comment poser une alerte ?', ['#/accueil/alerte']],
  ['Préviens-moi si le bitcoin baisse', []], // trois seuils se touchent dans la réponse elle-même
  ['Je veux acheter du Nvidia', ['#/actif/nvda/ordre', '#/actif/nvda']],
  ['Comment jouer ?', ['#/temps', '#/question']],
  ['Je peux changer mes marchés ?', ['#/moi/marches']],
  ['Où sont mes réglages ?', ['#/moi']],
  ['c koi le rythme', ['#/accueil/rythme']],
  ['Comment créer ma stratégie ?', ['#/creer']],
  ['Ça coûte combien ?', []],
  ['Comment acheter ?', ['#/accueil/acheter', '#/marches']],
  ['Je suis perdu dans le site', ['#/accueil/visite', '#/lecon/1', '#/accueil/acheter']],
  ['c ou le scanner', ['#/occasions']],
  ['je trouve plus les actus', ['#/presse']],
  ['sa veu dire koi 67 vers la hausse', ['#/lecon/1']],
  ['J’ai lu une nouvelle, explique-la-moi', ['#/presse']],
  ['ils disent que tesla va construire une usine ca change quoi', ['#/presse/lire/Tesla%20va%20construire%20une%20usine', '#/actif/tsla']],
  ['Il y a quoi de neuf aujourd’hui ?', [/^#\/actif\/\w+$/, '#/presse', '#/question']],
  ['comment je revien en arriere', ['#/accueil']],
  ['ou je voi mes achats', ['#/accueil/acheter']],
];
// où mène une adresse : [écran, adresse au repos, « dialogue » ou « visite » s'il s'en ouvre un, « rythme » : le bloc de l'accueil s'il y est, son panneau sinon]
const MENE = [
  [/^#\/accueil\/visite$/, ['accueil', '#/accueil', 'visite']], [/^#\/accueil\/rythme$/, ['accueil', '#/accueil', ANCIEN || NIVEAU ? 'rythme' : 'dialogue']], [/^#\/accueil\/(?:chercher|alerte|acheter)$/, ['accueil', '#/accueil', 'dialogue']], [/^#\/accueil/, ['accueil', '#/accueil', '']], [/^#\/presse\/lire\//, ['presse', '#/presse', 'dialogue']],
  [/^#\/actif\/\w+\/ordre$/, ['actif', null, 'dialogue']], [/^#\/(actif|lecon|moi|presse|seance)\b/, null], [/^#\/(marches|occasions|temps|jouer|question|creer|regles|apprendre|equipe)$/, null], [/^#\/question\/cinq$/, ['question', null, '']], [/^#\/atelier\/neuve$/, ['atelier', '#/atelier/neuve', '']], [/^ticket$/, ['nord', '#/nord', 'dialogue']],
];
const mene = (adresse) => { for (const [re, ou] of MENE) { const m = adresse.match(re); if (m) return ou || [m[1], /^#\/\w+$/.test(adresse) ? adresse : null, '']; } return [null, null, '']; };
// chez qui trade déjà, un bouton ne montre pas son adresse : on la connaît par son nom, et il doit mener où son nom le dit
const PAR_NOM = { 'Refaire la visite': '#/accueil/visite', Chercher: '#/accueil/chercher', 'Poser une alerte': '#/accueil/alerte', 'Choisir quoi acheter': '#/accueil/acheter', 'Régler mon rythme': '#/accueil/rythme', 'Voir mon accueil': '#/accueil', 'Remonter le temps': '#/temps', 'La question du jour': '#/question', 'Cinq faits à deviner': '#/question/cinq', 'Choisir mes marchés': '#/moi/marches', 'Ouvrir mon espace': '#/moi', 'Créer ma stratégie': '#/atelier/neuve', 'Voir les marchés': '#/marches', 'Ouvrir le scanner': '#/occasions', 'Voir les actualités': '#/presse', 'Voir ma lecture': '#/presse/lire/…', 'Rouvrir l’ordre': 'ticket' };
const parNom = (vu) => { const nom = vu.replace(/[\u202f\u00a0]/g, ' ').replace(/\u2060/g, ''); return PAR_NOM[nom] || (/^Leçon : /.test(nom) ? '#/lecon/…' : /^Voir /.test(nom) ? '#/actif/x' : `inconnu : ${nom}`); };
// un écran pas encore posé dans cette copie n'est pas essayé, et l'essai le dit
const POSE = fs.existsSync(path.join(__dirname, '../src/facade/espace/question.js')), absent = (adresse) => !POSE && (adresse.startsWith('#/question') || (NIVEAU === 2 && adresse.startsWith('#/presse/lire/')));
async function page(memoire, hash = '') {
  const c = await nav.newContext({ viewport: { width: +l, height: +h }, isMobile: tactile, hasTouch: tactile, deviceScaleFactor: 1, reducedMotion: process.env.CALME ? 'reduce' : 'no-preference', locale: 'fr-FR', timezoneId: 'Europe/Paris' }), p = await c.newPage();
  p.on('pageerror', (e) => { non++; console.log('  ERREUR DE PAGE', String(e.stack || e).slice(0, 400)); });
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : g.call(this, t, ...a); }; });
  if (memoire) await p.addInitScript((m) => { if (!sessionStorage.getItem('pose')) { sessionStorage.setItem('pose', '1'); for (const [k, v] of Object.entries(m)) localStorage.setItem(k, v); } }, memoire);
  await p.goto(`http://localhost:${port}/test.html${hash}`); await p.waitForFunction(() => window.nordEssai); await pause(1200); return p;
}
const ou = (p) => p.evaluate(() => ({ ecran: document.querySelector('[data-ecran]')?.dataset.ecran, hash: location.hash, visite: !!nordEssai.espace?.visite, dialogue: [...document.querySelectorAll('dialog[open]')].map((d) => d.className + ' ' + (d.querySelector('h2')?.textContent || '').trim()).join(' | '), rythme: !!document.querySelector('.bloc-rythme'), y: Math.round(scrollY), large: document.documentElement.scrollWidth - document.documentElement.clientWidth, ticket: !!document.activeElement.closest('.x-ordre, .ticket, form') && document.activeElement.tagName === 'INPUT' }));
// qui trade déjà a sa propre page : la dernière réponse y est en haut, avec ses boutons (pupitre.js)
const SUITES = NIVEAU === 2 && !ANCIEN ? '.pu-rep:first-child .pu-suites' : '.causer-e .suites', DIT = NIVEAU === 2 && !ANCIEN ? '.pu-rep:not(.pu-attend) .lui' : '.causer-e .lui';
async function demander(p, q) {
  await p.fill('.causer-e input', q); await p.press('.causer-e input', 'Enter');
  await p.waitForFunction((dit) => { const x = document.querySelector('.causer-e form'); return x && !x.classList.contains('occupe') && document.querySelectorAll(dit).length; }, DIT, { timeout: 9000 }); await pause(700);
  if (SUITES[1] === 'p') return p.evaluate(() => { const r = document.querySelector('.pu-rep'); return { dit: r.querySelector('.lui').textContent, liens: [...r.querySelectorAll('.pu-suites a, .pu-suites button')].map((a) => a.textContent), propositions: [] }; }).then((r) => ({ ...r, liens: r.liens.map((nom) => [nom, parNom(nom)]) }));
  return p.evaluate(() => { const l = [...document.querySelectorAll('.causer-e .lui')].pop(), s = [...document.querySelectorAll('.causer-e .suites')].filter((x) => l.compareDocumentPosition(x) & 4).pop(); return { dit: l.textContent, liens: [...(s?.querySelectorAll('a, .geste') || [])].map((a) => [a.textContent, a.getAttribute('href') || 'geste']), propositions: [...(s?.querySelectorAll('button:not(.geste)') || [])].map((b) => b.textContent) }; });
}
(async () => {
  const s = http.createServer((q, r) => { const f = path.join(dist, q.url === '/' ? 'test.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': types[path.extname(f)] || 'text/plain' }); r.end(d); }); }); await new Promise((f) => s.listen(0, f)); port = s.address().port;
  nav = await chromium.launch(); let memoire = null;
  if (!process.env.ANCIEN) { // un compte neuf, créé pour de vrai
    const p = await page(null, '#/inscription'); await p.evaluate((x) => { for (const c of document.querySelectorAll('.etape:not(.part) [name="monde"]')) if (c.checked !== (c.value === x)) c.click(); }, process.env.MONDE || 'europe'); for (let k = 0; k < 7; k++) { await pause(700); await p.evaluate((n) => document.querySelector(`.etape:not(.part) [name="niveau"][value="${n}"]`)?.click(), NIVEAU); if (k === 6) await p.evaluate(() => document.querySelectorAll('.etape:not(.part) .case-accord input').forEach((c) => c.click())); await p.evaluate(() => document.querySelector('.carte-entree form, form.carte-entree').requestSubmit()); }
    await p.waitForSelector('.fe-accueil', { timeout: 15000 }); if (NIVEAU === 2) { await pause(1600); ok('qui trade déjà n’est pas visité d’office', await p.evaluate(() => !nordEssai.espace?.visite)); } else { await p.waitForFunction(() => nordEssai.espace?.visite?.etat.lit, null, { timeout: 15000 }); ok('la visite commence à la création du compte', true); await p.click('.v-passer'); await pause(1500); } memoire = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage))); await p.context().close();
  }
  for (const [i, [q, attendus]] of QUESTIONS.entries()) {
    if (filtre && !filtre.split(',').includes(String(i))) continue;
    const p = await page(memoire, '#/nord'); const r = await demander(p, q); console.log(`${i}. ${q}\n   ${r.dit}\n   ${r.liens.map((x) => x.join(' → ')).join(' | ')}${r.propositions.length ? '  propositions : ' + r.propositions.join(' / ') : ''}`);
    if (process.env.PHOTOS !== '0') await p.screenshot({ path: path.join(vues, `${nom}-${String(i).padStart(2, '0')}.png`) });
    const portes = r.liens.map((x) => x[1]); ok('trois boutons au plus', portes.length <= 3, r.liens); ok(debute ? 'les boutons prévus' : 'des boutons si l’on en attend', debute ? portes.length === attendus.length && attendus.every((x, k) => (x.test ? x.test(portes[k]) : x === portes[k])) : !attendus.length || portes.length > 0, r.liens);
    const e0 = await ou(p); ok('la page ne déborde pas', e0.large <= 0, e0);
    for (const [k, adresse] of portes.entries()) {
      if (absent(adresse)) { console.log(`      ${r.liens[k][0]} : pas essayé, cet écran n’est pas dans cette copie`); continue; } const [ecran, hash, quoi] = mene(adresse);
      if (k) { await p.evaluate(() => { location.hash = '#/nord'; }); await pause(1100); }
      if (adresse === 'ticket' && (await ou(p)).dialogue) { await p.goBack(); await pause(900); } // chez qui trade déjà, l'ordre s'est ouvert tout seul : on le ferme, puis on le rouvre
      await p.evaluate(([ou, n]) => { const l = [...document.querySelectorAll(ou)].pop(); l.querySelectorAll(ou[1] === 'p' ? 'a, button' : 'a, .geste')[n].click(); }, [SUITES, k]); await pause(3100);
      const e = await ou(p), bon = e.ecran === ecran && (!hash || e.hash === hash) && (quoi === 'visite' ? e.visite : quoi === 'dialogue' ? (!!e.dialogue || (+l > 900 && e.ticket)) && !e.visite : quoi === 'rythme' ? !e.visite && (e.rythme ? !e.dialogue : /rythme/i.test(e.dialogue)) : !e.dialogue && !e.visite);
      ok(`« ${r.liens[k]?.[0]} » mène où il faut`, bon, e); console.log(`      ${r.liens[k]?.[0]} : ${e.ecran} ${e.hash} ${e.visite ? '(visite)' : e.dialogue ? '(' + e.dialogue + ')' : ''}`);
      if (process.env.PHOTOS !== '0') await p.screenshot({ path: path.join(vues, `${nom}-${String(i).padStart(2, '0')}-${k}.png`) });
      if (quoi === 'visite') { await p.waitForFunction(() => nordEssai.espace.visite?.etat.lit, null, { timeout: 9000 }); await p.click('.v-passer'); await pause(1500); const f = await ou(p); ok('la visite se passe', !f.visite && f.ecran === 'accueil', f); }
      else if (/^(?:dialogue|rythme)$/.test(quoi) && e.dialogue) { await p.goBack(); await pause(900); const f = await ou(p); ok('Retour ferme le panneau', !f.dialogue && f.ecran === ecran, f); }
      if (adresse !== 'ticket') await p.goBack(); await pause(1100); const g = await ou(p); ok('Retour ramène à Nord', g.ecran === 'nord' && !g.dialogue, g);
    }
    await p.context().close();
  }
  console.log(`${oui} oui, ${non} non`); await nav.close(); s.close();
})().catch((e) => { console.error(e); process.exit(1); });
