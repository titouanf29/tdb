// coupes.js : rien n'est coupé, aucun texte n'en recouvre un autre, avec un compte connecté : ni un nom long, ni un chiffre qui n'existe qu'avec les comptes d'une entreprise, ni la source d'un titre. La visite n'a rien de tout cela, ses essais ne peuvent pas le voir. [TAILLE=130] node essais/coupes.js [0|1|2] [360|390|1280] [adresses,…]
const { ouvrirVrai } = require('./vrai.js'), [niv = '2', l = '360', seules = ''] = process.argv.slice(2), sec = niv === '2';
let faux = 0; const voir = (quoi, vrai, vu = '') => { console.log(`${vrai ? 'ok   ' : 'RATÉ '} ${quoi}${vrai ? '' : '\n      ' + (typeof vu === 'string' ? vu : vu.join('\n      ')).slice(0, 1800)}`); if (!vrai) faux++; };
const LONGS = { NFLX: 'Norwegian Cruise Line', AMD: 'XPLR Infrastructure', INTC: 'BE Semiconductor', DIS: 'Willis Towers Watson', NKE: 'Texas Roadhouse', 'SAP.DE': 'Siemens Healthineers', 'NG=F': 'Bœuf à l’engrais', 'USDCHF=X': 'Dollar néo-zélandais/dollar', F: 'Tata Consultancy Services' };
const S = {
  nom: (s) => LONGS[s], prenom: 'Peggy', taille: +process.env.TAILLE || 100,
  titres: [['Le dollar monte, l’or, le pétrole et le bitcoin reculent après la décision de la Fed', '09:52'], ['Restrictions sur les puces : Nvidia, ASML, AMD et Intel reculent', '09:10'], ['Airbus décroche une commande record', '08:20']].map(([titre, h], i) => ({ id: `m${i}`, titre, source: 'Investing.com', lien: 'https://exemple.fr/article', heure: `2026-12-28T${h}:00+01:00` })),
  // de vrais ordres de grandeur, et un trimestre qui se compare à un an plus tôt
  fiche: () => ({ entreprise: { vaut: 5023456789012, devise: 'USD', ventes: 479123456789, benefice: 132123456789, devise_comptes: 'USD', per: 38.5, marge: 27.6, croissance_ventes: 111.7, croissance_benefice: -114.1, roe: 141.2, dette_sur_fonds: 184, prix_sur_fonds: 44.8, dividende: 10.31, beta: 1.09, arretes_au: '2026-09-26' }, rendez_vous: [{ genre: 'resultats', titre: 'Résultats', quand: '2027-01-28', jours: 31, heure: null, estime: true }, { genre: 'dividende', titre: 'Dividende', quand: '2027-02-09', jours: 43, heure: null, estime: false }, { genre: 'decision', titre: 'Décision de la Fed sur ses taux', quand: '2027-01-27', jours: 30, heure: '20:00', estime: false }] }),
  argent: { especes: 4240.12, lignes: [['AAPL', 'LONG', 2500, 109], ['DIS', 'SHORT', 1200, 97], ['BTC-USD', 'LONG', 1800, 112]].map(([symbol, sens, mise, px], i) => ({ symbol, ids: [i + 1], mise, px, prix: 100, jour: .4, stop: sens === 'LONG' ? px * .9 : px * 1.1, objectif: null, frais: 2.5, taxe: 0, quantite: mise / px, depuis: '2026-12-20T10:00:00Z', fin: i === 1 ? '2026-12-28T21:00:00+00:00' : null, mise_fin: i === 1 ? mise : 0, echeance: null, simple: sens === 'LONG', sens, levier: 1, liquidation: sens === 'LONG' ? null : px * 2, decouvert: sens !== 'LONG' })), fermees: [] },
};
// un texte qui dépasse le bord d'une case où rien ne défile, qui finit en points de suspension, ou qui en recouvre un autre ; une icône écrasée par le texte voisin
const chercher = () => {
  const L = [], vus = new Set(), la = [], dire = (t, e, quoi) => { const k = `${quoi} « ${t.slice(0, 70)} » dans <${e.tagName.toLowerCase()}.${String(e.className).slice(0, 50)}>`; if (!vus.has(k)) { vus.add(k); L.push(k); } }, w = document.createTreeWalker(document.querySelector('.espace'), NodeFilter.SHOW_TEXT);
  for (let n; (n = w.nextNode());) {
    const t = n.nodeValue.trim(), e = n.parentElement; if (!t || !e || e.closest('.invisible,.part,svg,script,style,[inert],.tp-roue') || !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue; // .tp-roue : des chiffres qui roulent derrière leur fenêtre, c'est voulu
    const g = document.createRange(); g.selectNodeContents(n); const R = [...g.getClientRects()].filter((x) => x.width > 1 && x.height > 1); if (!R.length) continue;
    if (!e.closest('.dit,dialog,canvas,.jeton,label') && !(() => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) if (/fixed|sticky/.test(getComputedStyle(a).position)) return true; return false; })()) { const k = getComputedStyle(e).textOverflow === 'ellipsis' ? e.getBoundingClientRect().right : 1e9; for (const z of R) la.push({ z: { left: z.left, right: Math.min(z.right, k), top: z.top, bottom: z.bottom, height: z.height }, t, e }); }
    const s = getComputedStyle(e); if (s.textOverflow === 'ellipsis' && e.scrollWidth > e.clientWidth + 1) { dire(t, e, 'raccourci'); continue; }
    for (let a = e; a && a !== document.documentElement; a = a.parentElement) {
      const c = getComputedStyle(a), x = c.overflowX, y = c.overflowY; if (c.position === 'fixed' || /auto|scroll/.test(x) || (/auto|scroll/.test(y) && a.scrollHeight > a.clientHeight + 1)) break; if (!/hidden|clip/.test(x + y)) continue;
      const q = a.getBoundingClientRect(); if (q.width < 3 || q.height < 3) break; if (R.some((z) => (/hidden|clip/.test(x) && (z.right > q.right + 1.5 || z.left < q.left - 1.5)) || (/hidden|clip/.test(y) && (z.bottom > q.bottom + 4 || z.top < q.top - 4)))) { dire(t, a, 'coupé'); break; }
    }
  }
  // th button : la flèche de tri n'a de largeur que dans la colonne triée
  for (const s of document.querySelectorAll('.espace svg[width="24"]')) { const r = s.getBoundingClientRect(), e = s.parentElement; if (r.height > 8 && r.width < r.height - 2 && !s.closest('.invisible,.part,[inert],th button') && e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) dire(e.textContent.trim() || s.firstElementChild?.getAttribute('href') || '?', e, `icône écrasée (${Math.round(r.width)} × ${Math.round(r.height)})`); }
  la.sort((a, b) => a.z.top - b.z.top); for (let i = 0; i < la.length; i++) for (let j = i + 1; j < la.length && la[j].z.top < la[i].z.bottom; j++) { const { z: a, e, t } = la[i], { z: b, e: f, t: u } = la[j]; if (e === f) continue; /* la boîte d'un texte dépasse son dessin, en haut et en bas */ if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 4 && Math.min(a.bottom - a.height * .15, b.bottom - b.height * .15) - Math.max(a.top + a.height * .15, b.top + b.height * .15) > 2) dire(`${t.slice(0, 40)} » et « ${u.slice(0, 40)}`, e, 'superposé'); }
  return L;
};
// ce qui a le droit d'être raccourci : le code d'un actif sous son nom, un résumé que le panneau redonne, un titre proposé en exemple
// un mot de treize lettres et plus (« Semiconductor ») ne tient pas dans la colonne d'un téléphone : il finit par « … »
const permis = (x) => /^raccourci .*<(?:small\.|span\.\s*>)/.test(x) || (+l < 400 && /^raccourci « (?:.* )?\S{13,}(?: .*)? » dans <b\.>/.test(x));
(async () => {
  const o = await ouvrirVrai({ niveau: +niv, l: +l, h: +l < 820 ? 844 : 860, mondes: ['usa', 'or', 'devises'], S }), { p } = o;
  for (const a of seules ? seules.split(',') : ['', 'marches', 'tous', 'occasions/jour/usa', 'occasions/semaine/tous', 'actif/aapl', 'actif/dis', 'actif/btc', 'presse', 'moi']) {
    await o.aller(a); await p.waitForFunction(() => !document.querySelector('.espace .attend'), null, { timeout: 20000 }).catch(() => {}); await p.waitForTimeout(1200);
    await p.evaluate(async () => { for (let y = 0; y < document.documentElement.scrollHeight; y += 600) { scrollTo(0, y); await new Promise((f) => setTimeout(f, 60)); } scrollTo(0, 0); await new Promise((f) => setTimeout(f, 250)); });
    const L = (await p.evaluate(chercher)).filter((x) => !permis(x)), large = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (process.env.V) await o.photo(`${process.env.V}${niv}-${l}-${(a || 'accueil').replace(/\W/g, '_')}.jpg`, true);
    voir(`${a || 'accueil'} : rien n’est coupé, rien ne déborde`, !L.length && large <= 1, [...L, ...(large > 1 ? [`déborde de ${large}`] : [])]);
    if (a === 'actif/aapl' && sec) { const t = await o.lire('.fe-actif:not(.part) .an-large'); voir('les comptes de l’entreprise sont là, en entier', /479 Md \$/.test(t) && /\+111,7 % sur un an/.test(t) && /−114,1 % sur un an/.test(t), t); }
  }
  voir('aucune erreur', !o.erreurs.length, o.erreurs); await o.fermer(); console.log(faux ? `${faux} raté(s)` : 'tout est bon'); process.exit(faux ? 1 : 0);
})().catch((e) => { console.log('ARRÊT', String(e.stack).slice(0, 900)); process.exit(1); });
