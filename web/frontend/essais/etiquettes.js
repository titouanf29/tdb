// etiquettes.js : sur le graphique du trader, aucun nom n'en couvre un autre. Une position longue, une position à découvert, leurs stops et leurs objectifs, les niveaux, et les quatre outils
// de Fibonacci, sur la plage affichée comme sur le dernier mouvement. DIST=<dossier de la page seule> node essais/etiquettes.js [largeur] [taille du texte]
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
    if (x.fibo) { await p.waitForSelector('.fb-dit h2', { timeout: 6000 }).catch(() => {}); await dormir(200); }
    const r = await couvertes(); vus++; noms += r.noms; if (r.mal.length) { mal.push({ ...x, mal: r.mal }); if (V && mal.length < 13) await (await p.$('#x-courbe')).screenshot({ path: `${V}et-${L}-${taille}-${x.id}-${x.b}-${x.fibo || 'rien'}-${x.sur || ''}.png` }); }
  }
  voir(`${L} px, texte ${taille} % : ${vus} graphiques, ${noms} noms, aucun n’en couvre un autre`, !mal.length && noms > vus * 4, mal.length ? `${mal.length} graphiques : ` + mal.slice(0, 14).map((m) => `${m.id} ${m.b} ${m.fibo || 'rien'} ${m.sur || ''} [${m.mal.join(' ; ')}]`).join(' | ') : ''); voir('console vide', !o.erreurs.length, o.erreurs.join(' ; ')); await o.fermer(); console.log(rates ? `${rates} raté(s)` : 'tout est bon'); process.exit(rates ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack).slice(0, 600)); process.exit(1); });
