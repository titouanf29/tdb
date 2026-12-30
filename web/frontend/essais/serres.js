// serres.js largeur hauteur taille simple|complet|brut : les textes tassés dans une colonne étroite (trois lignes ou plus sur moins de 34 % de l'écran), avec une stratégie créée
const { ouvrir } = require('./vif.js'), [l = '390', h = '844', taille = '130', mode = 'simple'] = process.argv.slice(2);
const ECRANS = ['accueil', 'marches', 'occasions/jour/crypto', 'occasions/semaine/tout', 'presse', 'question', 'actif/or', 'actif/or/strategie', 'apprendre', 'lecon/1', 'jouer', 'temps/or', 'regles', 'creer', 'creer/mots', 'atelier', 'moi', 'moi/vous', 'moi/affichage', 'moi/nord', 'moi/marches', 'moi/accueil', 'moi/achats', 'moi/avis', 'moi/compte', 'nord', 'seance/btc'];
const chercher = (part) => {
  const net = (s) => (s || '').replace(/[\u202f\u00a0]/g, ' ').replace(/\u2060/g, '').replace(/\s+/g, ' ').trim(), r = [];
  for (const x of document.querySelectorAll('.espace *')) {
    if (!x.offsetWidth || x.closest('svg,[aria-hidden="true"],.part,select,option')) continue; const propre = [...x.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' '); if (net(propre).length < 9) continue;
    const g = document.createRange(); g.selectNodeContents(x); const b = [...g.getClientRects()].filter((q) => q.width > 2); if (!b.length) continue; const hauts = [...new Set(b.map((q) => Math.round(q.top / 6)))].length, large = Math.max(...b.map((q) => q.right)) - Math.min(...b.map((q) => q.left));
    if (hauts >= 3 && large < innerWidth * part) r.push(`${hauts} lignes sur ${Math.round(large)} px : « ${net(x.textContent).slice(0, 70)} » (${x.closest('[class]')?.className.toString().slice(0, 40)})`);
  }
  return [...new Set(r)];
};
(async () => {
  const o = await ouvrir({ l: +l, h: +h, dist: process.env.DIST || require('path').join(__dirname, '../seule'), calme: true }), p = o.p, t = (q) => (o.tactile ? q.tap() : q.click());
  try {
    await o.compte({ monde: 'or', niveau: { simple: 0, brut: 2 }[mode] ?? 1, but: 'tester' });
    await o.aller('creer');
    if (mode === 'brut') { await t(p.locator('#espace [data-modele="hausse"]').first()); await p.waitForTimeout(900); await t(p.locator('#espace [data-garde]').locator('visible=true').first()); } else { await t(p.locator('#espace [data-idees]').first()); await p.waitForTimeout(700); await t(p.locator('dialog[open] [data-idee="hausse"]')); }
    await p.waitForTimeout(2500);
    await p.evaluate((n) => { const k = 'captentdb-espace', e = JSON.parse(localStorage.getItem(k)), c = e.compte || e; c.taille = n; localStorage.setItem(k, JSON.stringify(e)); }, +taille); await p.reload(); await p.waitForFunction(() => window.nordEssai); await p.waitForTimeout(900);
    for (const e of ECRANS) {
      await o.aller(e); await p.waitForTimeout(500); await p.evaluate(() => { for (const b of document.querySelectorAll('.espace .repli-b, .espace button[aria-expanded="false"], .espace summary')) if (b.offsetWidth && /plus loin|En savoir|Voir plus|Autres façons/.test(b.textContent)) b.click(); }); await p.waitForTimeout(500);
      const r = await p.evaluate(chercher, .34); console.log(`${e} : ${r.length ? '' : 'rien'}`); for (const x of r) console.log('   ' + x);
      const lar = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (lar > 1) console.log('   DÉBORDE de', lar);
    }
    console.log('erreurs', JSON.stringify(o.erreurs));
  } finally { await o.fermer(); }
})();
