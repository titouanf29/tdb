// photos.js largeur hauteur taille simple|complet [écrans,…] : chaque écran photographié en entier, avec une stratégie créée. Photos dans vues/
const { ouvrir } = require('./vif.js'), [l = '390', h = '844', taille = '130', mode = 'complet', liste = ''] = process.argv.slice(2), V = `${require('path').join(__dirname, '../vues')}/p-${l}-${taille}-${mode}/`;
require('fs').mkdirSync(V, { recursive: true });
const ECRANS = liste ? liste.split(',') : ['accueil', 'marches', 'presse', 'actif/or', 'apprendre', 'lecon/3', 'jouer', 'temps/or', 'regles', 'creer', 'atelier', 'moi', 'nord', 'seance/btc'];
(async () => {
  const o = await ouvrir({ l: +l, h: +h, dist: process.env.DIST || require('path').join(__dirname, '../dist'), calme: true }), p = o.p, t = (q) => (o.tactile ? q.tap() : q.click());
  try {
    await o.compte({ monde: 'or', niveau: mode === 'simple' ? 0 : 1, but: 'tester' });
    await o.aller('creer'); await t(p.locator('#espace [data-idees]').first()); await p.waitForTimeout(700); await t(p.locator('dialog[open] [data-idee="hausse"]')); await p.waitForTimeout(2500);
    await p.evaluate((n) => { const k = 'captentdb-espace', e = JSON.parse(localStorage.getItem(k)), c = e.compte || e; c.taille = n; localStorage.setItem(k, JSON.stringify(e)); }, +taille); await p.reload(); await p.waitForFunction(() => window.nordEssai); await p.waitForTimeout(900);
    for (const e of ECRANS) { await o.aller(e); await p.waitForTimeout(700); await p.screenshot({ path: `${V}${e.replace(/\//g, '-')}.jpg`, type: 'jpeg', quality: 86, fullPage: true }); }
    console.log('erreurs', JSON.stringify(o.erreurs));
  } finally { await o.fermer(); }
})();
