// invisibles.js : aucun tracé d'un graphique ne se perd faute de couleur. Une courbe a un dessin, mais ni trait ni remplissage : personne ne la voit. DIST=<dossier de la page seule> node essais/invisibles.js [0|1|2] [ecrans|1-37]
const { ouvrir } = require('./vif.js'), [, , niveau = '2', quoi = 'ecrans'] = process.argv;
const suite = (t) => t.split(',').flatMap((x) => { const [a, b = a] = x.split('-').map(Number); return Array.from({ length: b - a + 1 }, (_, i) => 'lecon/' + (a + i)); });
const ECRANS = ['accueil', 'marches', 'tous', 'actif/aapl', 'actif/btc', 'actif/or', 'jouer', 'temps', 'creer', 'strategies', 'nord', 'comparer/aapl/nvda', 'occasions/jour/usa', 'journal', 'apprendre', 'presse', 'question'];
(async () => {
  const o = await ouvrir({ l: 1280, h: 900, calme: true, echelle: 1 }), { p } = o; let n = 0, mal = 0;
  try {
    await o.compte({ monde: 'usa', niveau: +niveau, but: 'tester' });
    for (const e of quoi === 'ecrans' ? ECRANS : suite(quoi)) {
      await o.aller(e); await p.waitForTimeout(450);
      const [vus, l] = await p.evaluate(() => { const m = [], l = [...document.querySelectorAll('.espace svg :is(path,polyline,line,rect,circle)')].filter((x) => !x.closest('.part,defs,clipPath,mask,symbol') && x.getClientRects().length); for (const x of l) { if (x.tagName === 'path' && !x.getAttribute('d')) continue; const c = getComputedStyle(x); if (c.stroke === 'none' && /^none$|, 0\)$/.test(c.fill)) m.push(`${x.tagName}.${x.getAttribute('class')} dans ${x.closest('svg').parentElement.className}`); } return [l.length, [...new Set(m)].slice(0, 6)]; });
      n += vus; if (l.length) { mal++; console.log(`RATÉ ${e} : ${l.join(' ; ')}`); }
    }
    if (o.erreurs.length) { mal++; console.log('RATÉ erreurs', o.erreurs.join(' ; ').slice(0, 300)); }
  } finally { await o.fermer(); }
  console.log(`niveau ${niveau}, ${quoi} : ${n} tracés regardés, ${mal ? `${mal} écrans RATÉS` : 'tous visibles'}`); process.exit(mal ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack || e).slice(0, 500)); process.exit(1); });
