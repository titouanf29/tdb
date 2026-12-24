// essais.js <scenario…> : vrais gestes, une ligne « ok » ou « RATÉ » par point vérifié
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const choix = process.argv.slice(2), types = { '.html': 'text/html', '.js': 'text/javascript', '.webp': 'image/webp' };
const s = http.createServer((q, r) => { const f = path.join(process.env.DIST || path.join(__dirname, '../seule'), q.url === '/' ? 'test.html' : q.url.split('?')[0]); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); r.end(d); } }); });
const GL = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let rates = 0; const dit = (nom, bon, plus = '') => { if (!bon) rates++; console.log(`${bon ? 'ok  ' : 'RATÉ'} ${nom}${plus !== '' && (!bon || process.env.TOUT) ? ' : ' + plus : ''}`); };
let b, bPlat; const base = () => `http://localhost:${s.address().port}/`;
async function page({ w = 1440, h = 900, plat = false, calme = false, avant, nom = '' } = {}) {
  const mob = w <= 820 || h < 500, nav = plat ? (bPlat ||= await chromium.launch({ args: ['--disable-3d-apis'] })) : b;
  const c = await nav.newContext({ viewport: { width: w, height: h }, isMobile: mob, hasTouch: mob, reducedMotion: calme ? 'reduce' : 'no-preference' }), p = await c.newPage();
  p.fautes = []; p.on('pageerror', (e) => { p.fautes.push(String(e)); dit(`${nom} erreur de page`, false, String(e).slice(0, 200)); }); p.on('console', (m) => { if (m.type() === 'error') { p.fautes.push(m.text()); dit(`${nom} console`, false, m.text().slice(0, 200)); } });
  if (avant) await p.addInitScript(avant); await p.goto(base()); await p.waitForTimeout(plat ? 900 : 2000); return p;
}
const aller = async (p, id, d = 0, t = 1300) => { await p.evaluate(([id, d]) => { const r = document.getElementById(id).getBoundingClientRect(); scrollTo({ top: r.top + scrollY + d, behavior: 'instant' }); }, [id, d]); await p.waitForTimeout(t); };
const actif = (p) => p.evaluate(() => { const a = document.activeElement; return a ? (a.id || a.className || a.tagName) + '|' + (a.textContent || '').trim().slice(0, 40) : ''; });
const toucher = async (p, sel) => { const r = await p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel); await p.mouse.click(...r); }; // l'écran flotte : on vise comme une vraie souris
const photo = (p, n) => p.screenshot({ path: `${__dirname}/vues/e-${n}.jpg`, type: 'jpeg', quality: 82 });
const E = {
  async jeu() { // tout au clavier, jusqu'au score, puis rejouer
    const p = await page({ nom: 'jeu' }); await aller(p, 'jouer', 0, 2600);
    const pret = () => p.waitForFunction(() => document.querySelector('#choix .pari').getAttribute('aria-disabled') === 'false', null, { timeout: 8000 }), fini = () => p.waitForFunction(() => !document.querySelector('#suite-jeu').hidden, null, { timeout: 8000 });
    await pret(); await p.focus('#choix .pari.hausse'); let justes = 0;
    for (let i = 0; i < 5; i++) {
      await pret(); await p.keyboard.press('Enter'); await fini(); const t = await p.textContent('#propos'); if (/Bien vu/.test(t)) justes++;
      if (i === 0) await photo(p, 'jeu-verdict'); const a = await actif(p); dit(`jeu ${i + 1} : le clavier passe au bouton suivant`, /Courbe suivante|Voir mon score/.test(a), a);
      if (i < 4) { await p.keyboard.press('Enter'); await p.waitForTimeout(120); const c = await actif(p); if (i === 0) dit('jeu : le clavier revient au premier choix', /Ça monte/.test(c), c); await p.focus('#choix .pari.hausse'); }
    }
    await p.keyboard.press('Enter'); await p.waitForTimeout(400); const score = await p.textContent('#propos'); dit('jeu : score juste', score.includes(`${justes} sur 5`), score); await photo(p, 'jeu-score');
    dit('jeu : lien vers le compte et vers les vrais prix', (await p.$$eval('#suite-jeu a', (x) => x.map((a) => a.getAttribute('href')).join(' '))) === '#/inscription #/temps/or/2020'); await p.click('#rejouer'); await p.waitForTimeout(300);
    dit('jeu : tout repart à zéro', await p.evaluate(() => [...document.querySelectorAll('#manches li')].map((l) => l.textContent).join('') === '12345')); 
    // le curseur du clavier ne doit pas être volé quand il est ailleurs
    await pret(); await p.evaluate(() => { document.querySelector('#choix .pari.baisse').click(); document.querySelector('.dock-compte').focus(); }); await fini(); const a = await actif(p); dit('jeu : le clavier n’est pas volé', /Commencer/.test(a), a);
    // deux clics rapides ne comptent qu'une fois
    await p.evaluate(() => { document.querySelector('#suite-jeu .bouton').click(); }); await pret(); await p.evaluate(() => { const x = document.querySelector('#choix .pari.hausse'), y = document.querySelector('.pari.baisse'); x.click(); y.click(); x.click(); }); await fini();
    dit('jeu : un double clic ne compte qu’une fois', await p.evaluate(() => document.querySelectorAll('#manches li.juste, #manches li.faux').length === 2)); await p.context().close();
  },
  async telephone() { // le téléphone est la porte : on touche l'écran, on entre au bon endroit
    for (const [sel, but, nom] of [['#e-periodes button:nth-child(2)', 'accueil', 'l’écran'], ['#film > :nth-child(1) [data-vers="jouer"]', 'marches', '« Acheter »'], ['#film > :nth-child(1) [data-vers="apprendre"]', 'apprendre', 'le parcours']]) {
      const p = await page({ nom: 'telephone' }); await p.waitForTimeout(3600); if (!(await p.locator(sel).count())) { dit(`téléphone : ${nom}`, false, 'absent'); continue; } await toucher(p, sel); await p.waitForFunction(() => document.documentElement.dataset.vue === 'espace', null, { timeout: 9000 }).catch(() => {}); await p.waitForTimeout(500);
      const r = await p.evaluate(() => [document.documentElement.dataset.vue, document.querySelector('#espace').dataset.ecran, location.hash]); dit(`téléphone : toucher ${nom} mène à ${but}`, r[0] === 'espace' && r[1] === but, r.join(' ')); await p.context().close();
    }
  },
  async cases(w = 1440, h = 900) {
    const n = `cases ${w}`, p = await page({ w, h, nom: n }); await aller(p, 'tout'); const ids = await p.$$eval('.case', (x) => x.map((c) => c.dataset.id)); dit(`${n} : dix cases`, ids.length === 10, ids.length);
    for (const id of ids) {
      const c = p.locator(`.case[data-id="${id}"]`); await c.scrollIntoViewIfNeeded(); await p.waitForTimeout(260); await c.click({ position: { x: 30, y: 24 } }); await p.waitForTimeout(750);
      const r = await p.evaluate(() => { const f = document.querySelector('#fiche'), d = document.querySelector('#fiche-dedans'), q = f.getBoundingClientRect(), x = document.querySelector('#fiche-fermer').getBoundingClientRect(), t = document.querySelector('#fiche-titre'), tr = t.getBoundingClientRect(), im = document.querySelector('#fiche-image'), deb = [...im.querySelectorAll('.image *')].filter((e) => { const r = e.getBoundingClientRect(), z = im.getBoundingClientRect(); return r.width && (r.right > z.right + 2 || r.left < z.left - 2) && getComputedStyle(im).overflow !== 'hidden'; }).length; return { ouverte: f.open, dans: q.left >= -1 && q.right <= innerWidth + 1 && q.top >= -1 && q.bottom <= innerHeight + 1, croix: x.top >= 0 && x.bottom <= innerHeight, haut: d.scrollTop, defile: d.scrollHeight - d.clientHeight, titre: t.textContent, voit: tr.top >= q.top && tr.bottom <= q.bottom, lien: document.querySelector('#fiche-lien').getAttribute('href'), deja: document.querySelector('#fiche-deja').hidden, focus: document.activeElement.id, deb }; });
      dit(`${n} ${id}`, r.ouverte && r.dans && r.croix && r.haut === 0 && r.lien.startsWith('#/') && (w < 900 || r.voit), JSON.stringify(r)); if (['lecons', 'simulateur', 'marches', 'journal', 'alertes'].includes(id)) await photo(p, `fiche-${w}x${h}-${id}`);
      if (id === 'lecons' || id === 'journal') await p.keyboard.press('Escape'); else await p.click('#fiche-fermer'); await p.waitForTimeout(650);
      const a = await p.evaluate(() => [document.querySelector('#fiche').open, document.activeElement.dataset.id]); if (a[0] || a[1] !== id) dit(`${n} ${id} se ferme et rend le clavier`, false, a.join(' '));
    }
    // clics en rafale
    for (let i = 0; i < 4; i++) { await p.evaluate((i) => { const x = document.querySelectorAll('.case'); x[i].click(); x[i + 1].click(); }, i); await p.waitForTimeout(90); await p.evaluate(() => document.querySelector('#fiche-fermer').click()); await p.waitForTimeout(60); }
    await p.waitForTimeout(900); if (await p.evaluate(() => document.querySelector('#fiche').open)) { await p.click('#fiche-fermer'); await p.waitForTimeout(900); } // un clic sur la croix avant que la fiche soit affichée est ignoré : on doit alors pouvoir la fermer normalement
    await p.waitForFunction(() => !document.querySelector('#fiche').open && ![...document.querySelectorAll('.case')].some((c) => c.style.viewTransitionName), null, { timeout: 4000 }).catch(() => {});
    const reste = await p.evaluate(() => [document.querySelector('#fiche').open, [...document.querySelectorAll('.case')].filter((c) => c.style.viewTransitionName).map((c) => c.dataset.id).join(',')]); dit(`${n} : clics en rafale sans casse`, !reste[0] && !reste[1], reste.join(' | '));
    await p.context().close();
  },
  async question() { // « Demander à Nord » depuis une case
    const p = await page({ nom: 'question' }); await aller(p, 'tout'); await p.click('.case[data-id="journal"]', { position: { x: 30, y: 24 } }); await p.waitForTimeout(700); await p.click('#fiche-nord'); await p.waitForTimeout(4200);
    const t = await p.textContent('#fil'); dit('question : la question de la case est posée', t.includes('journal de trading'), t.slice(0, 120)); dit('question : la réponse parle du journal', /note|noter|journal/i.test(await p.textContent('#fil .lui')), t.slice(0, 300));
    dit('question : on est chez Nord', await p.evaluate(() => { const r = document.getElementById('nord').getBoundingClientRect(); return r.top < innerHeight / 2 && r.bottom > innerHeight / 2; })); await photo(p, 'nord-case'); await p.context().close();
  },
  async nav() {
    const p = await page({ nom: 'nav' }); await p.keyboard.press('Tab'); const a = await actif(p); dit('nav : premier arrêt, le lien d’évitement', /contenu|principal/i.test(a), a); await p.keyboard.press('Enter'); await p.waitForTimeout(300); const c = await p.evaluate(() => document.activeElement.id); dit('nav : le lien d’évitement déplace le clavier', c === 'contenu', c);
    for (const id of ['monde', 'apprendre', 'jouer', 'strategie', 'questions']) { const l = p.locator(`#barre a[href="#${id}"]`); if (!(await l.count())) { dit(`nav : lien ${id}`, false, 'absent'); continue; } await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' })); await p.waitForTimeout(150); await l.click(); await p.waitForTimeout(2300); const r = await p.evaluate((id) => [document.activeElement.id, Math.round(document.getElementById(id).getBoundingClientRect().top)], id); dit(`nav : ${id}`, r[0] === id && Math.abs(r[1]) < 40, r.join(' ')); }
    for (const id of ['apprendre', 'jouer', 'nord', 'strategie', 'tout']) { await p.click(`#dock a[data-cible="${id}"]`); await p.waitForTimeout(1700); const r = await p.evaluate(() => [...document.querySelectorAll('#dock [aria-current]')].map((x) => x.dataset.cible + '=' + x.getAttribute('aria-current')).join()); dit(`nav : barre du bas, ${id}`, r === id + '=true', r); }
    await p.click('#dock a[data-cible="nord"]'); await p.waitForTimeout(1900); dit('nav : sur ordinateur, le champ de Nord est prêt', (await p.evaluate(() => document.activeElement.id)) === 'question', await actif(p)); await p.context().close();
    const m = await page({ w: 390, h: 844, nom: 'nav mobile' }); await m.evaluate(() => scrollTo({ top: 1500, behavior: 'instant' })); await m.waitForTimeout(700); const h1 = await m.evaluate(() => document.querySelector('#barre').getBoundingClientRect().bottom); await m.evaluate(() => scrollTo({ top: 1380, behavior: 'instant' })); await m.waitForTimeout(700); const h2 = await m.evaluate(() => document.querySelector('#barre').getBoundingClientRect().top); dit('nav mobile : l’en-tête s’efface puis revient', h1 <= 0 && h2 >= 0, `${h1} ${h2}`);
    await m.locator('#dock a[data-cible="nord"]').tap(); await m.waitForTimeout(1900); dit('nav mobile : pas de clavier forcé', (await m.evaluate(() => document.activeElement.id)) !== 'question'); await m.context().close();
  },
  async ia(mode) { // 0 répond, 1 refuse, 2 vide, 3 muette, 4 question posée trop tôt
    const noms = ['répond', 'refuse', 'réponse vide', 'ne répond jamais', 'question en attente'], n = `ia ${noms[mode]}`;
    const p = await page({ nom: n, avant: `window.__mode=${mode};window.__n=0;window.claude={use:async(x)=>x!=='sample'?null:(entree,o)=>{window.__n++;window.__entree=entree;const m=window.__mode;if(m===1)return Promise.reject({code:'not_granted'});if(m===2)return Promise.resolve({text:'',truncated:false});if(m===3)return new Promise((ok,non)=>o.signal.addEventListener('abort',()=>non({code:'cancelled'})));return (async()=>{const t='Un stop, c’est votre sortie de secours — posée d’avance. **Si le prix descend jusque-là**, vous sortez : la perte est connue avant même d’acheter.';for(let i=8;i<t.length;i+=9){await new Promise(r=>setTimeout(r,45));o.onText({text:t.slice(0,i),delta:''});}return {text:t,truncated:false};})();}};` });
    await aller(p, 'nord', 0, 900); if (mode === 3) await p.clock.install();
    await p.fill('#question', "C'est quoi un stop ?"); await p.press('#question', 'Enter');
    if (mode === 3) { await p.clock.runFor(300); dit(`${n} : Nord dit qu’il cherche`, /cherche/.test(await p.textContent('#fil'))); await p.clock.fastForward(95000); for (let i = 0; i < 40; i++) await p.clock.runFor(100); }
    else if (mode === 4) { await p.waitForTimeout(150); await p.evaluate(() => { document.querySelector('#idees button').click(); }); const t0 = Date.now(); await p.waitForTimeout(600); await p.waitForFunction(() => !document.querySelector('.envoi').hasAttribute('aria-disabled'), null, { timeout: 20000 }).catch(() => {}); console.log('     bouton rendu après', Date.now() - t0, 'ms'); }
    else { await p.waitForTimeout(600); await p.waitForFunction(() => !document.querySelector('.envoi').hasAttribute('aria-disabled'), null, { timeout: 20000 }).catch(() => {}); }
    const t = await p.evaluate(() => [...document.querySelectorAll('#fil .lui')].map((x) => x.textContent)); dit(`${n} : une réponse s’affiche`, t.length >= 1 && t[t.length - 1].length > 40, JSON.stringify(t)); dit(`${n} : pas de tiret long ni d’étoiles`, !/[—*]/.test(t.join(''))); dit(`${n} : on peut reposer une question`, await p.evaluate(() => !document.querySelector('.envoi').hasAttribute('aria-disabled')));
    if (mode === 1) { await p.fill('#question', 'Combien ça coûte ?'); await p.press('#question', 'Enter'); await p.waitForTimeout(2500); dit(`${n} : l’IA n’est pas redemandée`, (await p.evaluate(() => window.__n)) === 1); }
    await photo(p, `ia-${mode}`); await p.context().close();
  },
  async tel_nord() { // sur téléphone : la dernière question reste visible
    const p = await page({ w: 390, h: 844, nom: 'nord téléphone' }); await aller(p, 'nord', 0, 1200); await photo(p, 'nord-tel-0');
    for (const [i, q] of ["C'est quoi un stop ?", 'Je peux perdre de l’argent ?', 'Bitcoin ou actions ?'].entries()) { await p.fill('#question', q); await p.press('#question', 'Enter'); await p.waitForTimeout(3600); const r = await p.evaluate(() => { const m = [...document.querySelectorAll('#fil .moi')].pop().getBoundingClientRect(), l = [...document.querySelectorAll('#fil .lui')].pop().getBoundingClientRect(), d = document.querySelector('#dock').getBoundingClientRect(), q = document.querySelector('#question').getBoundingClientRect(); return { moi: Math.round(m.top), fin: Math.round(l.bottom), dock: Math.round(d.top), champ: Math.round(q.bottom) }; }); dit(`nord téléphone : réponse ${i + 1} visible`, r.moi >= 0 && r.fin <= r.dock, JSON.stringify(r)); await photo(p, `nord-tel-${i + 1}`); }
    await p.context().close();
  },
  async calme() { // mouvement réduit : le téléphone ne tourne pas sur lui-même
    const p = await page({ calme: true, nom: 'calme' }); const tours = []; const a = await p.evaluate(() => ['apprendre', 'jouer'].map((i) => { const r = document.getElementById(i).getBoundingClientRect(); return r.top + scrollY; }));
    for (let i = 0; i <= 10; i++) { await p.evaluate((y) => scrollTo({ top: y, behavior: 'instant' }), a[0] + (a[1] - a[0]) * i / 10); await p.waitForTimeout(220); tours.push(await p.evaluate(() => { const m = [...document.querySelectorAll('#couche-dom *')].map((e) => e.style.transform).find((t) => /matrix3d/.test(t) && !/matrix3d\(1,0,0,0,0/.test(t)) || ''; return m.slice(0, 60); })); }
    dit('calme : deux poses seulement, sans rotation', new Set(tours).size <= 2, [...new Set(tours)].length + ' poses'); await photo(p, 'calme'); await p.context().close();
  },
  async sans3d() {
    for (const [w, h, n] of [[1440, 900, 'large'], [1280, 720, 'moyen'], [390, 844, 'tel'], [844, 390, 'couche']]) { const p = await page({ w, h, plat: true, nom: `sans 3D ${n}` }); for (const id of ['haut', 'apprendre', 'jouer', 'strategie', 'nord', 'commencer']) { await aller(p, id, 0, 750); await photo(p, `plat-${n}-${id}`); const r = await p.evaluate((id) => { const t = document.querySelector('.telephone-plat').getBoundingClientRect(), x = document.querySelector(`#${id} .texte`); if (!x) return null; const g = document.createRange(); const h = x.querySelector('h1,h2'); g.selectNodeContents(h); const q = g.getBoundingClientRect(); return !(q.right > t.left + 4 && q.left < t.right - 4 && q.bottom > t.top + 4 && q.top < t.bottom - 4); }, id); if (r !== null) dit(`sans 3D ${n} ${id} : le téléphone ne couvre pas le titre`, r); } await p.context().close(); }
  },
  async perte() { // la carte graphique disparaît puis revient, sur la page puis dans le site
    for (const [chemin, nom] of [['', 'page'], ['#/accueil', 'site']]) {
      const p = await page({ nom: 'perte ' + nom }); if (chemin) { await p.evaluate((h) => { location.hash = h; }, chemin); } await p.waitForFunction(() => document.querySelector('canvas') && window.nordEssai.etat.sorte === '3d', null, { timeout: 20000 }); await p.waitForTimeout(1500); await photo(p, `perte-${nom}-avant`);
      await p.evaluate(() => { const c = document.querySelector('canvas'), g = c.getContext('webgl2'); window.__x = g.getExtension('WEBGL_lose_context'); __x.loseContext(); }); await p.waitForTimeout(1500); const e1 = await p.evaluate(() => window.nordEssai.etat.sorte); await photo(p, `perte-${nom}-pendant`); await p.evaluate(() => __x.restoreContext()); await p.waitForTimeout(2500); const e2 = await p.evaluate(() => window.nordEssai.etat.sorte);
      const nu = await p.evaluate(() => { const t = window.nordEssai.scene.toile, r = t.getBoundingClientRect(); return r.width > 40 && r.height > 40; }); dit(`perte ${nom} : une scène reste à l’écran`, nu, `${e1} puis ${e2}`); console.log('     ', nom, e1, 'puis', e2); await photo(p, `perte-${nom}-apres`); await p.context().close();
    }
  },
  async pertefin() { // elle ne revient pas : la version dessinée prend le relais, au même endroit
    for (const [chemin, nom] of [['', 'page'], ['#/accueil', 'site']]) {
      const p = await page({ nom: 'perte sans retour ' + nom }); if (chemin) await p.evaluate((h) => { location.hash = h; }, chemin); await p.waitForFunction(() => document.querySelector('canvas') && window.nordEssai.etat.sorte === '3d', null, { timeout: 20000 }); await p.waitForTimeout(2500);
      await p.evaluate(() => { const c = document.querySelector('canvas'), g = c.getContext('webgl2'); g.getExtension('WEBGL_lose_context').loseContext(); }); await p.waitForTimeout(4200); const e = await p.evaluate(() => [window.nordEssai.etat.sorte, !!document.querySelector('canvas')]); dit(`perte sans retour ${nom} : la version légère prend le relais`, e[0] === 'plat', e.join(' ')); await photo(p, `perte-${nom}-fin`); await p.context().close();
    }
  },
  async largeurs() { // aucun débordement horizontal
    for (const w of [320, 360, 414, 600, 768, 821, 900, 1024, 1100, 1366, 1700, 2200]) { const p = await page({ w, h: w < 700 ? 720 : 860, plat: true, nom: `largeur ${w}` }); const d = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth); dit(`largeur ${w}`, d <= 0, d); await p.context().close(); }
  },
};
s.listen(0, async () => { b = await chromium.launch({ args: GL }); await Promise.all(choix.map(async (c) => { const [n, ...a] = c.split(':'); try { await E[n](...a.map(Number)); } catch (e) { dit(`${c} s’est arrêté`, false, String(e).slice(0, 300)); } })); await b.close(); if (bPlat) await bPlat.close(); s.close(); console.log(rates ? `${rates} RATÉ(S)` : 'TOUT PASSE'); });
