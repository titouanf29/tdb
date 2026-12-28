// node essais/figures-lecons.js [largeur] [leçons] [agrandi] : ouvre les leçons longues (qui trade déjà), déroule chaque étape de chaque figure, et regarde ses dessins.
// Rien d'illisible, rien qui sorte du cadre, pas un mot sur un autre, une description partout ; le dessin garde sa hauteur d'une étape à l'autre ; les étapes et la lecture d'une bougie marchent au clavier.
// Exemples : figures-lecons.js 360 · figures-lecons.js 1280 4,8,12 · figures-lecons.js 390 1-37 130 (le texte agrandi, comme le réglage du compte).
const { ouvrir } = require('./vif.js'), [, , l = '390', qui = '1-37', agrandi = '0'] = process.argv;
const suite = (t) => t.split(',').flatMap((x) => { const [a, b = a] = x.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => a + i); });

const regarder = () => {
  const mal = [], R = { figures: 0, vues: 0 }, dire = (ou, t) => mal.push(`${ou} : ${t}`), boite = (e) => e.getBoundingClientRect(), long = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left), haut = (a, b) => Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  const dessin = (svg, ou) => {
    R.vues++; const c = boite(svg), T = [...svg.querySelectorAll('text')].map((e) => ({ t: e.textContent, r: boite(e), p: parseFloat(getComputedStyle(e).fontSize) }));
    if (/NaN|undefined|Infinity/.test(svg.outerHTML)) dire(ou, 'un nombre qui n’en est pas un'); if (!svg.getAttribute('aria-label') || svg.getAttribute('role') !== 'img') dire(ou, 'sans description');
    for (const e of svg.querySelectorAll('path,rect,circle')) { const q = boite(e); if (q.width + q.height && (q.left < c.left - 3 || q.right > c.right + 3 || q.top < c.top - 3 || q.bottom > c.bottom + 3)) { dire(ou, `« ${e.getAttribute('class')} » sort du dessin`); break; } }
    T.forEach((x, i) => {
      if (x.p < 13) dire(ou, `« ${x.t} » écrit à ${x.p} px`); if (x.r.left < c.left - 1 || x.r.right > c.right + 1 || x.r.top < c.top - 2 || x.r.bottom > c.bottom + 2) dire(ou, `« ${x.t} » sort du dessin`);
      for (const y of T.slice(0, i)) if (long(x.r, y.r) > 1 && haut(x.r, y.r) > x.p * .28) dire(ou, `« ${x.t} » sur « ${y.t} »`); // la boîte d'un texte a de l'air autour des lettres
    });
  };
  document.querySelectorAll('.fl').forEach((f, k) => {
    R.figures++; const ou = `figure ${k + 1}`, pas = [...f.querySelectorAll('.fl-etapes li>button')], zones = [...f.querySelectorAll('.fl-dessin')], hauts = new Set();
    for (const [j, b] of (pas.length ? pas : [null]).entries()) { b?.click(); for (const z of zones) { const s = z.querySelector('svg'); if (s) dessin(s, b ? `${ou}, étape ${j + 1}` : ou); else dire(ou, 'un dessin vide'); } if (b) hauts.add(Math.round(boite(zones[0]).height)); } for (const q of f.querySelectorAll('.fl-prise')) { for (const [t, n] of [['Home', 1], ['PageUp', 1], ['PageUp', 2], ['PageUp', 3], ['End', 1], ['PageDown', 1], ['PageDown', 2]]) for (let j = 0; j < n; j++) { q.dispatchEvent(new KeyboardEvent('keydown', { key: t, bubbles: true, cancelable: true })); dessin(zones[0].querySelector('svg'), `${ou}, ${q.getAttribute('aria-label')} à ${q.getAttribute('aria-valuenow')}`); } } f.querySelector('[data-remettre]')?.click();
    if (hauts.size > 1) dire(ou, `le dessin change de hauteur d’une étape à l’autre (${[...hauts].join(', ')})`);
    const r = boite(f); for (const c of f.querySelectorAll('.fl-curseur')) for (const t of ['Home', 'End']) { c.dispatchEvent(new KeyboardEvent('keydown', { key: t, bubbles: true, cancelable: true })); const q = boite(c.querySelector('b')); if (q.right > r.right + 1 || q.left < r.left - 1) dire(ou, `« ${c.textContent} » sort de la carte, au bout de l’échelle`); } // à toute heure du jour, la pastille reste dans la carte
    for (const e of f.querySelectorAll('*')) if (!e.closest('svg') && !e.matches('.fl-curseur')) { const q = boite(e); /* le curseur lui-même est une place vide, large comme un doigt : on regarde son trait et sa pastille */ if (q.width && (q.right > r.right + 1 || q.left < r.left - 1)) { dire(ou, `« ${(e.textContent || e.className).slice(0, 40)} » dépasse de la carte`); break; } }
    const M = [...f.querySelectorAll('.fl-titre,.fl-cas-t,.fl-noms span,.fl-leg,.fl-barre>span,.fl-barre b,.fl-frise-l p,.fl-frise-mot,.fl-frise-h span,.fl-echelle-r span,.fl-echelle-r b,.fl-echelle-z span,.fl-calcul p,.fl-tri b,.fl-tri p,.fl-tri-fin')].filter((e) => e.textContent.trim());
    M.forEach((a, i) => { for (const b of M.slice(0, i)) if (!a.contains(b) && !b.contains(a) && long(boite(a), boite(b)) > 1 && haut(boite(a), boite(b)) > 2) dire(ou, `« ${a.textContent.slice(0, 30)} » sur « ${b.textContent.slice(0, 30)} »`); });
  });
  if (!R.figures) dire('la leçon', 'aucune figure'); if (document.documentElement.scrollWidth > innerWidth) dire('la page', `déborde de ${document.documentElement.scrollWidth - innerWidth} px`);
  for (const t of document.querySelectorAll('.lt-tableau')) { const r = boite(t); if ([...t.querySelectorAll('th,td,small')].some((e) => boite(e).width && boite(e).right > r.right + 1)) dire('un tableau', `« ${t.textContent.slice(0, 30)} » déborde`); }
  return { ...R, mal: [...new Set(mal)] };
};

(async () => {
  const o = await ouvrir({ l: +l, h: +l > 820 ? 800 : 844, calme: true }), { p } = o, N = suite(qui); let figures = 0, vues = 0, rates = 0; const non = (n, t) => { rates++; console.log(`NON leçon ${n}, ${t}`); };
  try {
    await o.compte({ monde: 'usa', niveau: 2, but: 'tester' });
    if (+agrandi) { await p.evaluate((t) => { const c = JSON.parse(localStorage['captentdb-espace']); c.taille = t; localStorage['captentdb-espace'] = JSON.stringify(c); }, +agrandi); await p.reload(); await p.waitForFunction(() => window.nordEssai); await p.evaluate(() => nordEssai.tout()); await p.waitForTimeout(700); }
    for (const n of N) { const avant = o.erreurs.length; await o.aller('lecon/' + n); await p.waitForSelector('.lt-quiz', { timeout: 9000 }); await p.waitForTimeout(160); const r = await p.evaluate(regarder); figures += r.figures; vues += r.vues; for (const t of r.mal.slice(0, 8)) non(n, t); for (const t of o.erreurs.slice(avant)) non(n, t); }
    // au clavier, dans la dernière leçon ouverte : une étape, puis une bougie
    const der = N[N.length - 1], etape = p.locator('.fl-etapes li>button').first(), doigt = p.locator('.fl-doigt').first();
    if (await etape.count()) { await etape.focus(); await p.keyboard.press('End'); if (!(await p.evaluate(() => document.activeElement.getAttribute('aria-current') === 'step' && !document.activeElement.closest('li').nextElementSibling))) non(der, 'la touche Fin ne mène pas à la dernière étape'); }
    if (await doigt.count()) { await doigt.focus(); await p.keyboard.press('Home'); const un = await doigt.getAttribute('aria-valuetext'); await p.keyboard.press('ArrowRight'); if (!un || un === (await doigt.getAttribute('aria-valuetext'))) non(der, 'les flèches ne lisent pas les bougies'); }
  } finally { await o.fermer(); }
  console.log(`${l} px${+agrandi ? `, texte à ${agrandi} %` : ''} : ${N.length} leçons, ${figures} figures, ${vues} dessins regardés, ${rates} ratés`); process.exit(rates ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack || e).slice(0, 600)); process.exit(1); });
