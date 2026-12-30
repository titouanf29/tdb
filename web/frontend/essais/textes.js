// textes.js largeur hauteur taille simple|complet|brut [ecrans,...] : textes coupés, qui débordent ou qui se touchent, sur chaque écran
const { ouvrir } = require('./vif.js'), [l = '390', h = '844', taille = '130', mode = 'simple', liste = ''] = process.argv.slice(2), DIST = process.env.DIST || require('path').join(__dirname, '../seule');
const TOUT = ['accueil', 'marches', 'occasions/semaine/tout', 'occasions/jour/tout', 'presse', 'question', 'actif/or', 'apprendre', 'lecon/1', 'jouer', 'temps/or', 'creer', 'regles', 'moi', 'moi/vous', 'moi/affichage', 'moi/nord', 'moi/marches', 'moi/accueil', 'moi/achats', 'moi/avis', 'moi/compte', 'nord', 'seance/btc', 'actif/or/ordre/baisse'], ecrans = liste ? liste.split(',') : TOUT;
const chercher = () => {
  const vus = [], pb = [], nom = (e) => (e.closest('[class]')?.getAttribute('class') || e.tagName).toString().slice(0, 40), W = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth > W + 1) pb.push(`PAGE plus large : ${document.documentElement.scrollWidth}`);
  const zone = document.querySelector('dialog[open]') || document.querySelector('.espace'), w = document.createTreeWalker(zone, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) {
    const t = w.currentNode, e = t.parentElement; if (!t.data.trim() || !e || !e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || e.closest('.invisible,[aria-hidden="true"] .n-rond,.place-nord,.part,.tp-roue,.pastilles,.route li button') || e.closest('.chercher')) continue;
    const r = document.createRange(); r.selectNodeContents(t); const R = [...r.getClientRects()].filter((x) => x.width > 2 && x.height > 2); if (!R.length) continue;
    let o = 1; for (let p = e; p; p = p.parentElement) o *= +getComputedStyle(p).opacity; if (o < .2) continue;
    // coupé par un parent qui cache ce qui dépasse
    for (const q of R) for (let p = e; p && p !== zone; p = p.parentElement) { const c = getComputedStyle(p); if (/hidden|clip/.test(c.overflowX + c.overflowY) && !p.closest('svg')) { const b = p.getBoundingClientRect(); if (b.width < 4 || b.height < 4) break; const dx = Math.max(b.left - q.left, q.right - b.right), dy = Math.max(b.top - q.top, q.bottom - b.bottom); if ((dx > 2 || dy > q.height * .25) && c.textOverflow !== 'ellipsis') pb.push(`COUPÉ « ${t.data.trim().slice(0, 40)} » dans ${nom(p)} (${dx.toFixed(0)}, ${dy.toFixed(0)})`); else if (dx > 2) pb.push(`POINTS « ${t.data.trim().slice(0, 40)} » dans ${nom(p)}`); break; } }
    // sort de son bouton
    const b = e.closest('button,.bouton,label,a'); if (b && zone.contains(b)) { const k = b.getBoundingClientRect(); for (const q of R) if (q.left < k.left - 2 || q.right > k.right + 2 || q.top < k.top - 3 || q.bottom > k.bottom + 3) { pb.push(`SORT « ${t.data.trim().slice(0, 40)} » de ${nom(b)}`); break; } }
    const fixe = (() => { for (let p = e; p; p = p.parentElement) if (/fixed|sticky/.test(getComputedStyle(p).position)) return true; return false; })();
    for (const q of R) vus.push({ q, t, e, fixe });
  }
  for (let i = 0; i < vus.length; i++) for (let j = i + 1; j < vus.length; j++) { const a = vus[i], b = vus[j]; if (a.t === b.t || a.fixe !== b.fixe || a.e.contains(b.e) && a.e.tagName !== 'svg' || b.e.contains(a.e)) continue; if (a.t.data === b.t.data && Math.abs(a.q.left - b.q.left) < 1 && Math.abs(a.q.top - b.q.top) < 1) continue; /* deux couches du même dessin, l'une découpée sur l'autre */ const x = Math.min(a.q.right, b.q.right) - Math.max(a.q.left, b.q.left), y = Math.min(a.q.bottom, b.q.bottom) - Math.max(a.q.top, b.q.top); if (x > 3 && y > Math.min(a.q.height, b.q.height) * .34) pb.push(`TOUCHE « ${a.t.data.trim().slice(0, 30)} » (${nom(a.e)}) et « ${b.t.data.trim().slice(0, 30)} » (${nom(b.e)})`); }
  return [...new Set(pb)].slice(0, 24);
};
(async () => {
  const o = await ouvrir({ l: +l, h: +h, dist: DIST }), p = o.p, dos = `${require('path').join(__dirname, 'vues')}/t${taille}-${mode}-${l}`; require('fs').mkdirSync(dos, { recursive: true });
  await o.compte({ monde: 'or', niveau: { simple: 0, brut: 2 }[mode] ?? 1, but: 'comprendre' });
  await p.evaluate((t) => { const c = JSON.parse(localStorage['captentdb-espace']); c.taille = +t; localStorage['captentdb-espace'] = JSON.stringify(c); }, taille); await p.reload(); await p.waitForFunction(() => window.nordEssai); await p.waitForTimeout(900);
  for (const e of ecrans) { await o.aller(e); await p.waitForTimeout(700); await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } scrollTo(0, 0); }); await p.waitForTimeout(400); const pb = await p.evaluate(chercher); const n = `${dos}/${e.replace('/', '-')}`; await o.photo(n + '.jpg', true); console.log(`${e} [${await p.evaluate(() => getComputedStyle(document.documentElement).fontSize)}] ${pb.length ? '\n   ' + pb.join('\n   ') : 'rien'}`); }
  console.log('erreurs', JSON.stringify(o.erreurs)); await o.fermer();
})().catch((e) => { console.log('ARRET', String(e.stack || e).slice(0, 900)); process.exit(1); });
