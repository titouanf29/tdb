// tard.js : les écrans qui viennent à la demande. node essais/tard.js [largeur]
// Une ligne lente, une coupure, un autre choix pendant l'attente, la touche Retour : on arrive toujours où l'on voulait, et rien ne reste vide.
const { ouvrir } = require('./vif.js'), L = +(process.argv[2] || 390);
let bons = 0, rates = 0; const ok = (t, v, plus = '') => { if (v) bons++; else rates++; console.log((v ? '  oui  ' : '  NON  ') + t + (v ? '' : ' ' + JSON.stringify(plus))); };
const lire = (p) => p.evaluate(() => ({ ecran: document.querySelector('[data-ecran]')?.dataset.ecran, hash: location.hash, onglet: document.querySelector('.onglets [aria-current]')?.dataset.vers || '', titre: document.querySelector('.ecran-bande:not(.part) h1')?.textContent || '', mot: document.querySelector('#e-bref:not([hidden])')?.innerText || '', attente: !!document.querySelector('.bande-zone > .attente') }));
(async () => {
  // une petite connexion : rien ne vient d'avance. L'espace est là, chaque écran met une seconde et demie.
  const regle = { attend: 0, coupe: false, demandes: 0 }, route = async (r) => { regle.demandes++; if (regle.coupe) { await r.abort(); return; } if (regle.attend) await new Promise((f) => setTimeout(f, regle.attend)); await r.continue().catch(() => {}); };
  const lente = () => Object.defineProperty(navigator, 'connection', { configurable: true, value: { saveData: true, effectiveType: '4g', addEventListener() {} } });
  const o = await ouvrir({ l: L, h: L > 820 ? 800 : 844, hash: '#/accueil', tard: true, route, avant: lente }), { p } = o; await p.waitForSelector('.fe-accueil'); await p.waitForTimeout(5000);
  const avant = regle.demandes, enTout = require('fs').readdirSync(process.env.DIST || require('path').join(__dirname, '../seule')).filter((f) => /\.js$/.test(f) && !/^prix-/.test(f)).length; ok(`sur une petite connexion, ${avant} fichiers sur ${enTout} à l’arrivée`, avant < enTout * .6, [avant, enTout]);
  regle.attend = 1500; await p.evaluate(() => { location.hash = '#/moi'; }); await p.waitForTimeout(300); let e = await lire(p); ok('pendant l’attente, l’écran d’avant reste là', e.ecran === 'accueil' && /./.test(e.titre), e);
  await p.waitForTimeout(700); e = await lire(p); ok('si cela dure, Nord prévient', /J’arrive/.test(e.mot), e); await p.waitForFunction(() => document.querySelector('[data-ecran]')?.dataset.ecran === 'moi', null, { timeout: 12000 }); await p.waitForTimeout(500); e = await lire(p); ok('puis l’écran s’ouvre, et le mot s’en va', e.ecran === 'moi' && !e.mot, e);
  await p.evaluate(() => { location.hash = '#/apprendre'; }); await p.waitForTimeout(200); e = await lire(p); ok('l’onglet s’allume tout de suite', e.onglet === 'apprendre' && e.ecran === 'moi', e);
  await p.click('.onglets [data-vers=marches]'); await p.waitForTimeout(700); e = await lire(p); ok('un autre choix l’emporte', e.ecran === 'marches' && e.onglet === 'marches', e); await p.waitForTimeout(2600); e = await lire(p); ok('et l’écran arrivé trop tard ne s’impose pas', e.ecran === 'marches', e);
  // la touche Retour, pendant qu'un écran vient
  await p.click('.onglets [data-vers=accueil]'); await p.waitForTimeout(900); await p.evaluate(() => { location.hash = '#/jouer'; }); await p.waitForFunction(() => document.querySelector('[data-ecran]')?.dataset.ecran === 'jouer', null, { timeout: 15000 }); await p.waitForTimeout(600); await p.goBack(); await p.waitForTimeout(900); e = await lire(p); ok('Retour revient à l’écran d’avant', e.ecran === 'accueil', e);
  // une coupure : on le dit, et « Réessayer » suffit
  regle.attend = 0; regle.coupe = true; await p.evaluate(() => { location.hash = '#/creer'; }); await p.waitForTimeout(900); e = await lire(p); ok('une coupure se dit, et l’écran d’avant reste', e.ecran === 'accueil' && /coupé/.test(e.mot) && /Réessayer/.test(e.mot), e); ok('l’onglet revient où l’on est', e.onglet === 'accueil', e);
  regle.coupe = false; await p.click('#e-bref button'); await p.waitForTimeout(1600); e = await lire(p); ok('« Réessayer » ouvre l’écran', e.ecran === 'creer', e);
  // la recherche vient aussi à la demande
  await p.click('[data-logo]'); await p.waitForTimeout(1000); await p.click('[data-chercher]'); await p.waitForSelector('dialog[open] input', { timeout: 6000 }).catch(() => {}); ok('la recherche s’ouvre', await p.evaluate(() => !!document.querySelector('dialog[open] input'))); await p.keyboard.press('Escape'); await p.waitForTimeout(500);
  ok('aucune erreur', !o.erreurs.filter((x) => !/ERR_FAILED|Failed to load/.test(x)).length, o.erreurs); await o.fermer();
  // l'adresse d'un écran lourd, ouverte directement
  const q = await ouvrir({ l: L, h: L > 820 ? 800 : 844, hash: '#/actif/or', tard: true }); await q.p.waitForSelector('.fe-actif', { timeout: 15000 }).catch(() => {}); e = await lire(q.p); ok('l’adresse d’un actif s’ouvre directement', e.ecran === 'actif' && !e.attente, e); ok('sans erreur', !q.erreurs.length, q.erreurs);
  const combien = () => q.p.evaluate(() => performance.getEntriesByType('resource').filter((r) => /\.js/.test(r.name)).length), n0 = await combien(); await q.p.waitForTimeout(9000); const n1 = await combien(); ok(`le reste arrive tout seul ensuite : ${n0} fichiers, puis ${n1}`, n1 > n0 + 5, [n0, n1]); await q.fermer();
  console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
})();
