// anciens-cases.js largeur hauteur simple|complet|brut [écrans,…] : un navigateur d'avant 2023 (src/facade/anciens.js) voit-il la même mise en page qu'un récent ? Case par case, à deux pixels près.
const { ouvrir } = require('./vif.js'), [l = '390', h = '844', mode = 'simple', liste = ''] = process.argv.slice(2), dist = process.env.DIST || require('path').join(__dirname, '../seule');
const TOUT = ['accueil', 'marches', 'presse', 'actif/or', 'actif/btc', 'apprendre', 'lecon/1', 'jouer', 'temps/or', 'regles', 'creer', 'creer/mots', 'atelier', 'moi', 'nord', 'presse/jeu', 'actif/or/ordre'], ecrans = liste ? liste.split(',') : TOUT;
// le navigateur dit qu'il ne sait pas, et ne lit plus aucune règle de case : la feuille traduite fait tout
const VIEUX = () => { const vrai = CSS.supports.bind(CSS); CSS.supports = (...a) => !/container-type|^clip$|color-mix/.test(a.join(' ')) && !(a[0] === 'overflow' && a[1] === 'clip') && vrai(...a); delete window.CSSPropertyRule; };
const mesurer = () => {
  const zone = document.querySelector('dialog[open]') || document.querySelector('#espace .ecran:not(.part)') || document.querySelector('#espace'), r = {};
  for (const x of document.querySelectorAll('dialog[open] *, #espace *')) {
    if (x.closest('svg *, canvas, .part, [data-nord], .nord, .v-carte, [hidden]')) continue; const b = x.getBoundingClientRect(), s = getComputedStyle(x); let n = '', e = x;
    while (e && e !== document.body && n.length < 260) { n = `${e.localName}${typeof e.className === 'string' && e.className ? '.' + e.className.trim().split(/\s+/).join('.') : ''}:${[...e.parentElement.children].indexOf(e)}>${n}`; e = e.parentElement; }
    r[n] = [Math.round(b.left + scrollX), Math.round(b.top + scrollY), Math.round(b.width), Math.round(b.height), s.display, s.fontSize, s.backgroundColor + (s.backgroundImage === 'none' ? '' : '*')];
  }
  return { r, large: document.documentElement.scrollWidth, regles: [...document.styleSheets].flatMap((f) => [...f.cssRules]).filter((x) => /Container/.test(x.constructor.name)).length };
};
async function tour(avant) {
  const o = await ouvrir({ l: +l, h: +h, dist, calme: true, avant, heure: '2026-12-23T14:00:00+01:00' }), p = o.p, vues = {}; await o.compte({ monde: 'or', niveau: { simple: 0, brut: 2 }[mode] ?? 1, but: 'comprendre' });
  for (const e of ecrans) { await o.aller(e); await p.waitForTimeout(e === 'temps/or' ? 1500 : 800); await p.evaluate(async () => { document.querySelectorAll('#espace .ecran-bande:not(.part) details').forEach((d) => d.setAttribute('open', '')); for (let y = 0; y < document.documentElement.scrollHeight; y += 700) { scrollTo(0, y); await new Promise((r) => setTimeout(r, 30)); } scrollTo(0, 0); }); await p.waitForTimeout(250); vues[e] = await p.evaluate(mesurer); if (process.env.PHOTO) await p.screenshot({ path: `${process.env.PHOTO}-${avant ? 'ancien' : 'recent'}-${e.replace(/\W/g, '-')}.jpg`, type: 'jpeg', quality: 80 }); }
  const erreurs = o.erreurs; await o.fermer(); return { vues, erreurs };
}
(async () => {
  const [a, b] = await Promise.all([tour(), tour(VIEUX)]); let mal = 0;
  for (const e of ecrans) {
    const x = a.vues[e].r, y = b.vues[e].r, manque = Object.keys(x).filter((k) => !y[k]).length, cache = (k) => !(x[k][2] || x[k][3] || y[k][2] || y[k][3]), loin = Object.keys(x).filter((k) => y[k] && !cache(k) && (x[k].slice(0, 4).some((v, i) => Math.abs(v - y[k][i]) > 2) || x[k][4] !== y[k][4] || x[k][5] !== y[k][5]));
    // le premier qui bouge pousse les autres : on montre ceux dont la taille change d'abord
    const tailles = loin.filter((k) => [2, 3].some((i) => Math.abs(x[k][i] - y[k][i]) > 2) || x[k][4] !== y[k][4] || x[k][5] !== y[k][5]), n = Object.keys(x).length; const bon = !tailles.length && loin.length < n * .02 && manque < n * .02 && !b.vues[e].regles && b.vues[e].large === a.vues[e].large; if (!bon) mal++;
    console.log(`${bon ? '  oui' : '  NON'}  ${e} : ${n} cases, ${tailles.length} d'une autre taille, ${loin.length} ailleurs, ${manque} introuvables${b.vues[e].regles ? `, ${b.vues[e].regles} règles de case restées` : ''}`);
    if (!bon) for (const k of (tailles.length ? tailles : loin).slice(0, +(process.env.DETAIL || 6))) console.log('       ', k.split('>').slice(-4).join('>').slice(0, 150), JSON.stringify(x[k]), JSON.stringify(y[k]));
  }
  console.log(`${ecrans.length - mal} bons, ${mal} ratés`, JSON.stringify([...a.erreurs, ...b.erreurs])); process.exit(mal ? 1 : 0);
})().catch((e) => { console.log('ARRET', String(e.stack || e).slice(0, 900)); process.exit(1); });
