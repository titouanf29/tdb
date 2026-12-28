// Chercher une occasion de s'entraîner : parmi les actifs d'un marché, ceux où il se passe quelque chose. Ce fichier range ; il ne dit rien et ne touche pas à la page.
// L'écran (occasions.js), Nord et la mesure (backend/scripts/mesurer_occasions.py) passent tous par lui : ce que le site montre est ce qui a été mesuré.
// La règle est un compte, écrit en clair. Chaque fait qui sort de l'ordinaire vaut des points : vers la hausse, vers la baisse, ou sans côté. Rien n'est réglé sur le passé, et la liste ne prédit rien.
import { scoreDe } from './score-dit.js';

export const DUREES = ['jour', 'semaine', 'mois'];
const PERIODE = { jour: 'jour', semaine: 'p5', mois: 'p21' }; // la colonne du tableau qui dit de combien le prix a bougé
/** Un grand mouvement, compté en amplitudes d'une journée (ATR). Mesuré : chaque seuil est dépassé une fois sur sept, qu'il s'agisse d'un jour, d'une semaine ou d'un mois. */
export const GRAND = { jour: 1, semaine: 2.25, mois: 4.9 };
/** Le mouvement du milieu, d'une clôture à l'autre, dans la même unité : une fois sur deux, le prix bouge moins que ça. */
const MILIEU = { jour: .43, semaine: 1.02, mois: 2.22 };
/** Ce que cet actif fait d'ordinaire sur cette durée, en %. */
export const dOrdinaire = (l, duree) => l.atr * MILIEU[duree];
/** Un fait « bouge », compté en mouvements ordinaires de cet actif : 1,5 fois, 3 fois. */
export const foisOrdinaire = (f, duree) => f.fois * GRAND[duree] / MILIEU[duree];
/** De combien il a bougé sur cette durée, en %, ou null. */
export const mouvement = (l, duree) => (la(l[PERIODE[duree]]) ? l[PERIODE[duree]] : null);
/** Ce que chaque fait peut rapporter, au plus. Plus la durée est courte, plus le jour même compte ; plus elle est longue, plus le score pèse. */
export const POINTS = {
  jour: { bouge: 3, presse: 2, volume: 2, bord: .75, score: .5, rsi: 0 },
  semaine: { bouge: 2.5, presse: 1.5, volume: 1.5, bord: .75, score: 2, rsi: 0 },
  mois: { bouge: 2, presse: 1, volume: .5, bord: 1, score: 3, rsi: 1 },
};
/** En dessous, rien ne sort vraiment de l'ordinaire : mieux vaut une liste courte. Un seuil par durée, parce qu'un score qui penche pèse plus sur un mois que sur un jour. Compté le 28 décembre 2026, un jour calme, sur les 793 actifs du site : un sur sept environ le passe, quelle que soit la durée. Sur six ans et 60 actifs : de un sur cinq à un sur trois. */
export const MINI = { jour: 1, semaine: 2.25, mois: 3 };
const la = (v) => v !== null && v !== undefined && Number.isFinite(v);

/** Peut-on montrer cet actif ? Pas s'il s'échange à peine, ni, sur une journée, si ses chiffres ne sont pas du dernier jour. */
export const utile = (x, duree) => !!x.l && la(x.l.prix) && la(x.l.atr) && x.l.atr > 0 && !x.l.mince && !(duree === 'jour' && (x.l.contrat || x.tard)) && !(x.a.monde !== 'crypto' && Math.abs(x.l.jour || 0) > 45);

/** Ce qui sort de l'ordinaire chez cet actif, le plus fort d'abord : [{ cle, sens: 1|-1|0, points, v, fois }].
    x : { a, l, t }. l, sa ligne de chiffres. t, ce que la presse en dit : [{ sens, force, nomme }]. */
export function faitsDe(x, duree) {
  const { l } = x, P = POINTS[duree], r = [], ajouter = (cle, sens, points, plus) => { if (points > 0) r.push({ cle, sens, points, ...plus }); };
  const p = l[PERIODE[duree]], fois = la(p) ? Math.abs(p) / (l.atr * GRAND[duree]) : 0;
  if (fois >= .5) ajouter('bouge', Math.sign(p), P.bouge * Math.min(1, fois / 3), { v: p, fois });
  if (l.vol >= 1.5) ajouter('volume', 0, P.volume * Math.min(1, (l.vol - 1) / 2), { v: l.vol });
  if (la(l.haut) && la(l.bas) && l.haut > l.bas * 1.05) { // un an presque plat n'a ni sommet ni creux
    if (l.prix >= l.haut * .985) ajouter('haut', 1, P.bord, { v: Math.min(0, (l.prix / l.haut - 1) * 100) });
    else if (l.prix <= l.bas * 1.015) ajouter('bas', -1, P.bord, { v: Math.max(0, (l.prix / l.bas - 1) * 100) });
  }
  const s = scoreDe(l.signes); if (s && s.sens !== 'plat') ajouter('score', s.sens === 'hausse' ? 1 : -1, P.score * (s.v - 50) / 50, { v: s.v, s });
  if (la(l.rsi) && l.rsi <= 30) ajouter('rsi', 1, P.rsi, { v: l.rsi });
  for (const cote of [1, -1, 0]) { const T = (x.t || []).filter((t) => t.sens === cote); if (T.length) ajouter('presse', cote, P.presse * Math.min(1, T.reduce((n, t) => n + (cote ? Math.max(1, t.force) / 2 : .5) * (t.nomme ? 1 : .5), 0)), { t: T[0], n: T.length }); }
  return r.sort((a, b) => b.points - a.points);
}
/** Le même actif, vu dans un sens : ce qui va dans ce sens, ce qui va contre, et le total. Sens 0 : le côté le plus chargé. */
export function peser(x, duree, sens = 0, F = faitsDe(x, duree)) {
  if (!sens) { const h = peser(x, duree, 1, F), b = peser(x, duree, -1, F); return b.total > h.total ? b : h; }
  const de = (s) => F.filter((f) => f.sens === s), somme = (l) => l.reduce((n, f) => n + f.points, 0), pour = de(sens), contre = de(-sens), sans = de(0);
  return { x, sens, total: somme(pour) + somme(sans) / 2 - .7 * somme(contre), pour, contre, sans };
}
/** A-t-il sa place dans la liste ? null quand rien ne va dans ce sens, ou trop peu. */
export function juger(x, duree, sens, F, mini = MINI[duree]) { const r = peser(x, duree, sens, F); return r.pour.length && r.total >= mini ? r : null; }
/** Tous les actifs qui sortent de l'ordinaire, dans l'ordre. sens : 1, -1, ou 0 pour les deux. n : combien on en montre d'abord ; parmi eux, jamais plus de parMarche du même marché, et les deux sens quand ils existent. mini : un autre seuil que celui de la durée. */
export function chercher(lignes, { duree = 'jour', sens = 0, n = 3, parMarche = 0, mini = MINI[duree] } = {}) {
  const l = lignes.filter((x) => utile(x, duree)).map((x) => { const F = faitsDe(x, duree); return (sens ? [sens] : [1, -1]).map((s) => juger(x, duree, s, F, mini)).filter(Boolean).sort((a, b) => b.total - a.total)[0]; }).filter(Boolean).sort((a, b) => b.total - a.total || (a.x.a.id < b.x.a.id ? -1 : 1));
  const tete = [], compte = {}; for (const r of l) { if (tete.length === n) break; const m = r.x.a.monde; if (parMarche && (compte[m] || 0) >= parMarche) continue; compte[m] = (compte[m] || 0) + 1; tete.push(r); }
  if (!sens && tete.length > 1 && tete.every((r) => r.sens === tete[0].sens)) { const autre = l.find((r) => r.sens !== tete[0].sens); if (autre) tete[tete.length - 1] = autre; }
  return [...tete, ...l.filter((r) => !tete.includes(r))];
}
