// etiquettes.js : sur le graphique du trader, aucun nom n'en couvre un autre. Une position longue, une position à découvert, leurs stops et leurs objectifs, les niveaux, et les quatre outils
// de Fibonacci, sur la plage affichée comme sur le dernier mouvement, et en grand. Et l'entrée, le stop, l'objectif se voient toujours : sur leur ligne, ou écrits au bord avec leur prix et une flèche.
// DIST=<dossier de la page seule> node essais/etiquettes.js [largeur] [taille du texte]
const { ouvrir } = require('./vif.js'), [largeur = '390', taille = '100'] = process.argv.slice(2), V = process.env.V || '';
let rates = 0, vus = 0; const voir = (quoi, vrai, vu = '') => { if (!vrai) rates++; console.log(`${vrai ? 'ok  ' : 'RATÉ'} ${quoi}${vu === '' ? '' : ' : ' + (typeof vu === 'string' ? vu : JSON.stringify(vu))}`); };

(async () => {
  const L = +largeur, o = await ouvrir({ l: L, h: L < 600 ? 844 : 860, calme: true, dist: process.env.DIST }), p = o.p, dormir = (ms) => p.waitForTimeout(ms);
  await o.compte({ monde: 'usa', niveau: 2, but: 'suivre' });
  // une position dans chaque sens, calée sur le prix du moment : les stops et les objectifs tiennent dans l'écran
  await p.evaluate((t) => {
    const m = JSON.parse(localStorage['captentdb-espace']), c = m.compte || m; c.taille = t; c.especes = 4000; c.alertes = []; m.compte ? (m.compte = c) : 0; localStorage['captentdb-espace'] = JSON.stringify(m);
  }, +taille); await p.reload(); await p.waitForFunction(() => window.nordEssai, null, { timeout: 15000 }); await dormir(900);
  // deux étiquettes se couvrent si leurs lettres se touchent : on resserre chaque boîte, qui compte aussi le vide au-dessus et au-dessous des mots
  const couvertes = () => p.evaluate(() => {
    const s = document.querySelector('.e-actif:not(.part) #x-courbe svg, .fe-actif:not(.part) #x-courbe svg'), l = [...s.querySelectorAll('text')].filter((e) => e.textContent.trim() && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })).map((e) => { const r = e.getBoundingClientRect(), h = r.height * .24; return { t: e.textContent.replace(/[\u00a0\u202f\u2060]/g, ' '), g: r.left + 1, d: r.right - 1, h: r.top + h, b: r.bottom - h, k: e.getAttribute('class') || e.parentNode.getAttribute('class') || '' }; }).filter((e) => e.d > e.g);
    const mal = []; l.forEach((a, i) => l.slice(i + 1).forEach((b) => { if (Math.min(a.d, b.d) > Math.max(a.g, b.g) && Math.min(a.b, b.b) > Math.max(a.h, b.h)) mal.push(`${a.t} × ${b.t}`); })); return { mal, noms: l.filter((e) => /k-ligne|fb-/.test(e.k)).length };
  });
  const cas = []; for (const id of ['aapl', 'nvda', 'btc', 'or']) for (const b of ['u', 'j', 'q']) for (const [fibo, sur] of [[null], ['r', 'plage'], ['r', 'moment'], ['x', 'plage'], ['x', 'moment'], ['e', 'plage']]) cas.push({ id, b, fibo, sur });
  const mal = []; let noms = 0;
  for (const [k, x] of cas.entries()) {
    await p.evaluate(({ id, b, fibo, sur }) => {
      const { ctx } = nordEssai.espace, c = ctx.c, a = nordEssai.actif ? nordEssai.actif(id) : null, px = a?.prix || null; c.pro = { b, sur: ['m50', 'm200', 'vol', 'niveaux'], sous: [], ...(fibo ? { fibo, ...(sur === 'moment' ? { fiboSur: sur } : {}) } : {}) };
      window.__px = px; ctx.aller('marches');
    }, x); await dormir(140);
    await p.evaluate(({ id }) => { const { ctx } = nordEssai.espace; location.hash = '#/actif/' + id; ctx.voir?.(); }, x).catch(() => {}); await p.waitForSelector('#x-courbe svg .k-corps', { state: 'attached', timeout: 9000 }); await dormir(260);
    if (!k || cas[k - 1].id !== x.id) {
      // les positions se calent sur le prix lu à l'écran
      const prix = await p.evaluate(() => parseFloat((document.querySelector('#x-courbe .k-ici text')?.textContent || '').replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')));
      await p.evaluate(({ id, prix }) => { const c = nordEssai.espace.ctx.c; c.positions = [{ id, mise: 1500, px: prix * .985, stop: prix * .97, but: prix * 1.03 }, { id, mise: 1500, px: prix * 1.006, stop: prix * 1.022, but: prix * .962, simple: false, decouvert: true, sens: 'SHORT', levier: 1, liquidation: prix * 2 }]; nordEssai.espace.ctx.aller('marches'); }, { id: x.id, prix }); await dormir(160);
      await p.evaluate(({ id }) => { location.hash = '#/actif/' + id; }, x); await p.waitForSelector('#x-courbe svg .k-corps', { state: 'attached', timeout: 9000 }); await dormir(260);
    }
    if (x.fibo) { await p.waitForSelector('.fb-dit h2', { state: 'attached', timeout: 6000 }).catch(() => {}); await dormir(200); }
    const r = await couvertes(); vus++; noms += r.noms; if (r.mal.length) { mal.push({ ...x, mal: r.mal }); if (V && mal.length < 13) await (await p.$('#x-courbe')).screenshot({ path: `${V}et-${L}-${taille}-${x.id}-${x.b}-${x.fibo || 'rien'}-${x.sur || ''}.png` }); }
  }
  voir(`${L} px, texte ${taille} % : ${vus} graphiques, ${noms} noms, aucun n’en couvre un autre`, !mal.length && noms > vus * 4, mal.length ? `${mal.length} graphiques : ` + mal.slice(0, 14).map((m) => `${m.id} ${m.b} ${m.fibo || 'rien'} ${m.sur || ''} [${m.mal.join(' ; ')}]`).join(' | ') : '');
  // de tout près à très loin du prix : une ligne dans l'échelle, sinon le bord le dit (« Stop 107 136 », et une flèche du bon côté)
  const rouvrir = async (id, positions, fibo) => { await p.evaluate(({ positions, fibo }) => { const { ctx } = nordEssai.espace; ctx.c.pro = { b: 'j', sur: ['m50', 'm200', 'vol'], sous: ['rsi'], ...(fibo ? { fibo } : {}) }; ctx.c.positions = positions; ctx.aller('marches'); }, { positions, fibo }); await dormir(140); await p.evaluate((id) => { location.hash = '#/actif/' + id; }, id); await p.waitForSelector('#x-courbe svg .k-corps', { state: 'attached', timeout: 9000 }); await dormir(300); };
  const sorties = () => p.evaluate(() => {
    const s = document.querySelector('.e-actif:not(.part) #x-courbe svg, .fe-actif:not(.part) #x-courbe svg'), boite = (e) => e.getBoundingClientRect(), la = (e) => !!e && boite(e).width > 0, S = boite(s), ici = boite(s.querySelector('.k-ici text')).top;
    return ['k-revient', 'k-stop', 'k-but'].map((c) => { const l = s.querySelector(`.k-lignes .${c}`), b = s.querySelector(`.k-bords .${c}`); if (la(l?.querySelector('path'))) return la(l.querySelector('text')) ? 'ligne' : 'ligne sans nom'; if (!la(b)) return 'rien'; const r = boite(b), t = b.textContent.replace(/[\u00a0\u202f\u2060]/g, ' '), monte = b.querySelector('path').getAttribute('d').includes('0V-11'); return /\d/.test(t) && r.left >= S.left - 1 && r.right <= S.right && (r.top < ici) === monte ? t : `mal dit : ${t}`; });
  });
  // le nom écrit au bord n'est barré par aucune autre ligne : on croirait que c'est la sienne
  const barrees = () => p.evaluate(() => { const s = document.querySelector('.e-actif:not(.part) #x-courbe svg, .fe-actif:not(.part) #x-courbe svg'), boite = (e) => e.getBoundingClientRect(), vues = (q) => [...s.querySelectorAll(q)].filter((e) => boite(e).width > 0), hauteurs = vues('.k-lignes .k-ligne path').map((e) => boite(e).top); return vues('.k-bords .k-ligne text').filter((t) => hauteurs.some((y) => y > boite(t).top + 2 && y < boite(t).bottom - 2)).map((t) => t.textContent); });
  const LOIN = [['SHORT', 1.004, 1.06, .94], ['SHORT', 1.01, 1.3, .55], ['LONG', .985, .95, 1.06], ['LONG', .7, .6, 1.5], ['LONG', 1.09, .98, 1.7]], perdues = [], recouvertes = [], rayees = [], dits = new Set(); let n = 0;
  for (const id of ['btc', 'aapl', 'eurusd']) {
    await rouvrir(id, [], null); const prix = await p.evaluate(() => parseFloat(document.querySelector('#x-courbe .k-ici text').textContent.replace(/[\s\u202f\u00a0]/g, '').replace(',', '.')));
    for (const [sens, e, st, b] of LOIN) for (const fibo of [null, 'r', 'e']) { await rouvrir(id, [{ id, mise: 1500, px: prix * e, stop: prix * st, but: prix * b, ...(sens === 'SHORT' ? { simple: false, decouvert: true, sens, levier: 1, liquidation: prix * 2 } : {}) }], fibo); const lu = await sorties(), r = await couvertes(); n++; lu.forEach((t) => dits.add(t.replace(/ [\d ,]+$/, ''))); if (lu.some((t) => /^(rien|mal dit)/.test(t))) perdues.push([id, sens, st, fibo, lu]); const raye = await barrees(); if (raye.length) rayees.push([id, sens, st, fibo, raye]); if (r.mal.length) { recouvertes.push([id, sens, st, fibo, r.mal]); if (V) await (await p.$('#x-courbe')).screenshot({ path: `${V}et-${L}-${taille}-${id}-${sens}-${st}-${fibo || 'rien'}.png` }); } }
  }
  voir(`${n} positions, de tout près à très loin : l’entrée, le stop et l’objectif se voient toujours`, !perdues.length && ['ligne', 'Stop', 'Objectif'].every((x) => dits.has(x)), perdues.length ? perdues.slice(0, 6) : [...dits]); voir('et leurs noms ne couvrent rien', !recouvertes.length, recouvertes.slice(0, 6)); voir('aucune ligne ne barre un nom écrit au bord', !rayees.length, rayees.slice(0, 6));
  // Fibonacci en grand : ses quatre outils, et une position ouverte
  await p.click('[data-grand]'); await dormir(600); const enGrand = []; for (const k of ['r', 'x', 'e', 't']) { await p.evaluate((k) => document.querySelector(`[data-fb-outil="${k}"]`).click(), k); await dormir(700); const r = await couvertes(); if (r.mal.length) enGrand.push([k, r.mal]); if (V) await p.screenshot({ path: `${V}et-${L}-${taille}-grand-${k}.png` }); } voir('en grand, les quatre outils de Fibonacci : aucun nom n’en couvre un autre', !enGrand.length, enGrand); voir('console vide', !o.erreurs.length, o.erreurs.join(' ; ')); await o.fermer(); console.log(rates ? `${rates} raté(s)` : 'tout est bon'); process.exit(rates ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack).slice(0, 600)); process.exit(1); });
