// node essais/au-prix.mjs : le dossier ramené au prix du moment (espace/au-prix.js) donne les mêmes nombres que le dossier refait à ce prix.
import { calculer } from '../src/facade/espace/dossier.js';
import { brancher } from '../src/facade/espace/moteur.js';
import { declarer } from '../src/facade/mondes.js';
import { auPrix } from '../src/facade/espace/au-prix.js';

let ko = 0, bon = 0; const voir = (quoi, vrai, vu = '') => { if (vrai) bon++; else { ko++; if (ko < 30) console.log('RATÉ', quoi, vu); } };
const JOUR = 864e5, alea = (g) => () => { g = (g * 1664525 + 1013904223) >>> 0; return g / 4294967296; };
function serie(graine, n, prix) {
  const r = alea(graine), S = { t: [], o: [], h: [], l: [], c: [], v: [], n }; let p = prix, j = Date.UTC(2026, 11, 29); const t = [];
  while (t.length < n) { if (![0, 6].includes(new Date(j).getUTCDay())) t.push(j); j -= JOUR; } S.t = t.reverse();
  for (let i = 0; i < n; i++) { const o = p, c = p * (1 + (r() - .495) * .03); S.o.push(o); S.c.push(c); S.h.push(Math.max(o, c) * (1 + r() * .008)); S.l.push(Math.min(o, c) * (1 - r() * .008)); S.v.push(Math.round(1e6 * (1 + r()))); p = c; } return S;
}
// la même série, dont le dernier prix a bougé : c'est ce que ferait moteur.js
const bouger = (S, p) => { const k = S.n - 1; return { ...S, c: [...S.c.slice(0, k), p], h: [...S.h.slice(0, k), Math.max(S.h[k], p)], l: [...S.l.slice(0, k), Math.min(S.l[k], p)] }; };
const pres = (a, b, tol) => a === b || (typeof a === 'number' && typeof b === 'number' && Math.abs(a - b) <= tol);
let i = 0; for (const [graine, n, prix] of [[7, 1300, 80], [11, 700, 2400], [23, 260, .8], [41, 90, 15]]) {
  const S = serie(graine, n, prix), M = S.c[n - 1];
  for (const k of [1.0004, .9991, 1.004, .995, 1.02, .97, 1.2, .8]) {
    const lui = (B) => { const id = 'essai' + i++; declarer({ id, n: id, monde: 'usa', classe: 'action', prix: null, v: null }); brancher(id, B); return calculer(id, { monde: 'usa', classe: 'action' }, serie(5, n, 100)); };
    const A = lui(S), V = auPrix(A, M * k), B = lui(bouger(S, M * k)), quoi = `${n} jours, × ${k}`, tol = 2e-3 * Math.max(1, k > 1.1 || k < .9 ? 3 : 1);
    voir(`${quoi}, prix`, pres(V.prix, +(M * k).toFixed(6), 1e-5) || pres(V.prix, M * k, 1e-5), `${V.prix} ${M * k}`);
    for (const h of ['semaine', 'mois', 'an']) { const x = V.horizons[h], y = B.horizons[h]; voir(`${quoi}, horizon ${h}`, x === y || (x && y && pres(x.variation, y.variation, tol) && pres(x.ecart_moyenne, y.ecart_moyenne, tol)), JSON.stringify([x, y])); }
    V.temps.forEach((t, j) => { for (const q of [20, 50, 200]) { const x = t.moyennes[q], y = B.temps[j].moyennes[q]; voir(`${quoi}, MM${q} ${t.unite}`, x === y || (pres(x.prix, y.prix, 2e-5 * M) && pres(x.ecart, y.ecart, tol)), JSON.stringify([x, y])); } });
    if (B.annee) for (const c of ['haut', 'bas', 'place', 'sous_haut', 'sur_bas', 'haut_le', 'bas_le']) voir(`${quoi}, année ${c}`, typeof V.annee[c] === 'string' ? V.annee[c] === B.annee[c] : pres(V.annee[c], B.annee[c], c === 'place' ? 1 : c === 'haut' || c === 'bas' ? 2e-5 * M : tol), `${V.annee[c]} ${B.annee[c]}`);
    for (const c in B.performances) voir(`${quoi}, performance ${c}`, pres(V.performances[c], B.performances[c], tol), `${V.performances[c]} ${B.performances[c]}`);
    for (const c of ['semaine', 'mois', 'trois_mois', 'an']) { const x = V.force?.[c], y = B.force?.[c]; voir(`${quoi}, force ${c}`, x === y || (!x && !y) || (pres(x.lui, y.lui, tol) && pres(x.autre, y.autre, tol) && pres(x.ecart, y.ecart, tol)), JSON.stringify([x, y])); }
    // les paliers restent ceux du dossier : seuls leur écart et leur côté suivent le prix
    voir(`${quoi}, paliers`, V.niveaux.length === A.niveaux.length && V.niveaux.every((x, j) => x.prix === A.niveaux[j].prix && pres(x.ecart, (x.prix / (M * k) - 1) * 100, 1e-3) && (x.cote === 'dessus') === (x.prix > M * k)), JSON.stringify(V.niveaux[0]));
    voir(`${quoi}, le reste ne change pas`, V.score === A.score && V.volume === A.volume && V.agitation === A.agitation && V.passe === A.passe && A.prix !== V.prix);
  }
  const A = calculer('essai0', { monde: 'usa', classe: 'action' }); voir('même prix, même objet', auPrix(A, A.prix) === A); voir('sans prix, on ne touche à rien', auPrix(A, null) === A && auPrix(A, NaN) === A);
}
console.log(ko ? `${ko} raté(s) sur ${ko + bon}` : `${bon} vérifications : tout est bon`); process.exit(ko ? 1 : 0);
