// Le dossier d'un actif, refait dans le navigateur, pour la visite : ses prix sont des exemples, la méthode est la vraie (donnees/exemple.js s'en sert). Chez soi, il vient du serveur (backend/api/services/dossier_actif.py).
// Un essai compare les deux sur les mêmes bougies (backend/tests/test_dossier_croise.py) : on ne change rien ici sans le changer là-bas.
import { bougies, semaines, mois, origine, pivots, moyenne, rsi, amplitude } from './moteur.js';
import { lisse, lireBougies } from './signes.js';

const JOUR = 864e5, PLAT_AN = 10, PLAT = 1.1, MINI_CAS = 30, SAUTS_MAX = 5, somme = (l) => l.reduce((s, x) => s + x, 0);
// le lissage de Wilder, amorcé par la moyenne des n premières valeurs ; p commence quand il y a quelque chose
function wilder(p, n, de = 0) { const r = Array(p.length).fill(null); if (p.length - de < n) return r; let e = somme(p.slice(de, de + n)) / n; r[de + n - 1] = e; for (let i = de + n; i < p.length; i++) r[i] = e += (p[i] - e) / n; return r; }
/** ADX, DI+ et DI− sur n bougies ; zéro partout quand il n'y a pas de quoi. */
function adx(S, n = 14) {
  const plus = [0], moins = [0], tr = [0]; for (let i = 1; i < S.n; i++) { const u = S.h[i] - S.h[i - 1], d = S.l[i - 1] - S.l[i]; plus.push(u > d && u > 0 ? u : 0); moins.push(d > u && d > 0 ? d : 0); tr.push(Math.max(S.h[i], S.c[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i], S.c[i - 1])); }
  const a = wilder(tr, n, 1), p = wilder(plus, n, 1), m = wilder(moins, n, 1), P = p.map((x, i) => (a[i] ? 100 * x / a[i] : null)), M = m.map((x, i) => (a[i] ? 100 * x / a[i] : null)), dx = [], ou = []; for (let i = 0; i < S.n; i++) { if (P[i] === null || !(P[i] + M[i])) continue; dx.push(100 * Math.abs(P[i] - M[i]) / (P[i] + M[i])); ou.push(i); }
  const x = wilder(dx, n), der = (l) => l[l.length - 1] ?? 0; return { adx: der(x), plus: der(P), moins: der(M) };
}
// l'arrondi de Python : une moitié exacte va vers le chiffre pair
const rondPair = (v) => { const f = Math.floor(v), r = v - f; return r === .5 ? f + (f % 2) : Math.round(v); }, rond1 = (x) => (Number.isInteger(x * 4) && (x * 4) % 2 ? rondPair(x * 10) / 10 : +x.toFixed(1));
/** Où tombe la dernière valeur dans sa propre histoire, de 0 à 100 ; null sous soixante valeurs. */
const rangDe = (l) => { const p = l.filter((x) => x !== null && Number.isFinite(x)); if (p.length < 60) return null; const v = p[p.length - 1]; return rond1(p.filter((x) => x < v).length / p.length * 100); };
const n = (v, d = 4) => (v === null || v === undefined || !Number.isFinite(v) ? null : d ? +v.toFixed(d) : rondPair(v)), leJour = (t) => new Date(t).toISOString().slice(0, 10);
const part = (l, p) => { const t = [...l].sort((x, y) => x - y), k = (t.length - 1) * p, i = Math.floor(k); return i + 1 < t.length ? t[i] + (t[i + 1] - t[i]) * (k - i) : t[i]; }, milieu = (l) => part(l, .5);
const rythme = (monde) => (monde === 'crypto' ? { semaine: 7, mois: 30, an: 365 } : { semaine: 5, mois: 22, an: 252 });
const entre = (c, de, a = c.length - 1) => (de < 0 || de >= a || !(c[de] > 0 && c[a] > 0) ? null : (c[a] / c[de] - 1) * 100), depuis = (S, k) => entre(S.c, origine(S, k));
const sensDe = (v, nb, mo, o) => (v === null || !o ? null : Math.abs(v) < PLAT * o * Math.sqrt(nb / mo) ? 'plat' : v > 0 ? 'hausse' : 'baisse');

function lecture(S, unite) {
  if (S.n < 30) return null; const c = S.c, k = S.n - 1, a = lisse(c, 12), b = lisse(c, 26), m = c.map((_, i) => a[i] - b[i]), s = lisse(m, 9), D = adx(S), at = amplitude(S)[k], moyennes = {}, assez = S.n >= 35;
  for (const q of [20, 50, 200]) { const x = S.n >= q ? somme(c.slice(-q)) / q : 0; moyennes[q] = x > 0 ? { prix: n(x, 6), ecart: n((c[k] / x - 1) * 100) } : null; }
  return { unite, bougies: S.n, rsi: n(rsi(c)[k], 1), macd: assez ? n(m[k], 6) : null, signal: assez ? n(s[k], 6) : null, adx: D.adx ? n(D.adx, 1) : null, plus: D.adx ? n(D.plus, 1) : null, moins: D.adx ? n(D.moins, 1) : null, atr: n(at, 6), atr_pct: c[k] > 0 ? n(at / c[k] * 100) : null, moyennes };
}
const horizons = (S, r, o) => Object.fromEntries([['semaine', 's', 20], ['mois', 'm', 50], ['an', 'a', 200]].map(([nom, k, moy]) => { const v = depuis(S, k), m = S.n >= moy ? somme(S.c.slice(-moy)) / moy : 0; return [nom, v === null ? null : { variation: n(v), sens: nom !== 'an' || Math.abs(v) < PLAT_AN ? sensDe(v, r[nom], r.mois, o) : v > 0 ? 'hausse' : 'baisse', jours_ordinaires: o ? n(Math.abs(v) / o, 1) : null, moyenne: moy, ecart_moyenne: m > 0 ? n((S.c[S.n - 1] / m - 1) * 100) : null }]; }));

// les prix où la courbe s'est retournée au moins deux fois depuis un an, à un demi-jour ordinaire près
function niveaux(S, r, o, finies) {
  const de = Math.max(0, finies - r.an), prix = S.c[S.n - 1]; if (!o || finies < 40 || prix <= 0) return []; const marge = prix * o / 200, out = []; let p = pivots(S.h.slice(de, finies), S.l.slice(de, finies), 3);
  while (p.length) {
    const pres = (x) => p.filter((y) => Math.abs(y.prix - x.prix) <= marge); let bon = null, nb = 0; for (const x of p) { const k = pres(x).length; if (k > nb || (k === nb && x.i > bon.i)) { bon = x; nb = k; } } if (nb < 2) break;
    const g = pres(bon), v = milieu(g.map((y) => y.prix)), e = (v / prix - 1) * 100; p = p.filter((y) => !g.includes(y)); out.push({ prix: n(v, 6), touches: nb, ecart: n(e), jours: n(Math.abs(e) / o, 1), cote: e > 0 ? 'dessus' : 'dessous', dernier: leJour(S.t[de + Math.max(...g.map((y) => y.i))]) });
  }
  return ['dessus', 'dessous'].flatMap((k) => out.filter((x) => x.cote === k && x.jours <= 15).sort((x, y) => y.touches - x.touches || x.jours - y.jours).slice(0, 3)).sort((x, y) => y.prix - x.prix);
}
function agitation(S, ord, r) {
  const k = S.n - 1; if (S.n < 15 || !(ord[k] > 0)) return null; const g = rangDe(ord.slice(-r.an)), v = S.c[k - 1];
  return { ordinaire: n(ord[k]), rang: g, etat: g === null ? null : g <= 25 ? 'calme' : g >= 75 ? 'agite' : 'habituel', aujourdhui: v > 0 ? n((Math.max(S.h[k], v) - Math.min(S.l[k], v)) / v * 100) : null };
}
function annee(S) {
  if (S.n < 60) return null; const k = origine(S, 'a'), p = S.c[S.n - 1]; let ih = k + 1, il = k + 1; for (let i = k + 1; i < S.n; i++) { if (S.h[i] > S.h[ih]) ih = i; if (S.l[i] < S.l[il]) il = i; } const h = S.h[ih], b = S.l[il]; if (h <= b || b <= 0) return null;
  return { haut: n(h, 6), haut_le: leJour(S.t[ih]), bas: n(b, 6), bas_le: leJour(S.t[il]), place: n((p - b) / (h - b) * 100, 0), sous_haut: n((p / h - 1) * 100), sur_bas: n((p / b - 1) * 100), entiere: k >= 0 };
}
function volume(S, r, finies) {
  const v = S.v && S.v.slice(0, finies); if (!v || v.length < 21 || v[finies - 1] <= 0) return null; const m = somme(v.slice(-21, -1)) / 20; if (m <= 0) return null;
  return { fois: n(v[finies - 1] / m), dernier: n(v[finies - 1], 0), moyenne: n(m, 0), le: leJour(S.t[finies - 1]), rang: rangDe(v.slice(-r.an)), sens: S.c[finies - 1] >= S.c[finies - 2] ? 1 : -1 };
}
function performances(S) { const an = new Date(S.t[S.n - 1]).getUTCFullYear(), jan = S.t.findIndex((t) => t >= Date.UTC(an, 0)); return { ...Object.fromEntries(Object.entries({ semaine: 's', mois: 'm', trois_mois: 't', six_mois: 'e', an: 'a', trois_ans: 'r', cinq_ans: 'c' }).map(([nom, k]) => [nom, n(depuis(S, k))])), janvier: n(entre(S.c, jan - 1)), depuis_le: leJour(S.t[0]), depuis: n(entre(S.c, 0)) }; }
function force(S, A, r) {
  if (!A || A.n < 30 || S.t[S.n - 1] - A.t[A.n - 1] > 6 * JOUR) return null; let k = -1; const la = S.t.map((t) => { while (k + 1 < A.n && A.t[k + 1] <= t) k++; return k < 0 ? NaN : A.c[k]; }), out = {};
  for (const [nom, q] of [['semaine', 's'], ['mois', 'm'], ['trois_mois', 't'], ['an', 'a']]) { const de = origine(S, q), lui = entre(S.c, de), eux = entre(la, de); out[nom] = lui === null || eux === null ? null : { lui: n(lui), autre: n(eux), ecart: n(lui - eux) }; }
  const x = [], y = []; for (let i = S.n - 1, j = 0; j < 52 && i - r.semaine >= 0; j++, i -= r.semaine) { const u = S.c[i - r.semaine] / S.c[i] - 1, v = la[i - r.semaine] / la[i] - 1; if (Number.isFinite(u) && Number.isFinite(v)) { x.push(u); y.push(v); } }
  const mx = somme(x) / x.length, my = somme(y) / y.length, co = (p, mp, q, mq) => somme(p.map((v, i) => (v - mp) * (q[i] - mq))); out.ensemble = x.length >= 26 ? n(co(x, mx, y, my) / Math.sqrt(co(x, mx, x, mx) * co(y, my, y, my))) : null; return out;
}
const sauts = (S, ord, r) => { let s = 0; for (let i = Math.max(1, S.n - r.an); i < S.n; i++) if (Math.abs(S.o[i] / S.c[i - 1] - 1) * 100 > ord[i - 1] && ord[i - 1] !== null) s++; return s; };
// les autres fois où il était dans la même situation, et ce qu'il a fait un mois plus tard
function passe(S, ord, r, finies) {
  const nb = r.mois, c = S.c.slice(0, finies), T = { t: S.t, n: finies }; if (finies < 200 + r.an) return { raison: 'court' };
  const m = moyenne(c, 200), s = c.map((v, i) => { if (i < 200) return null; const x = sensDe(entre(c, origine(T, 'm', i), i), nb, nb, ord[i]); return x && m[i] > 0 ? [v >= m[i] ? 'dessus' : 'dessous', x] : null; }), fin = s[finies - 1]; if (!fin) return { raison: 'court' };
  const apres = []; for (let i = 0; i < finies - nb; i++) apres.push(entre(c, i, i + nb)); const ordi = apres.slice(200).filter((v) => v !== null), cas = []; let der = -nb; for (let i = 200; i < finies - nb; i++) if (s[i] && s[i][0] === fin[0] && s[i][1] === fin[1] && i - der >= nb && apres[i] !== null) { cas.push(apres[i]); der = i; }
  const k = cas.length, base = ordi.filter((v) => v > 0).length / ordi.length * 100, out = { raison: null, moyenne: fin[0], mois: fin[1], bougies: nb, cas: k, assez: k >= MINI_CAS, depuis: leJour(S.t[200]), ordinaire: n(base, 0), ordinaire_milieu: n(milieu(ordi), 1) }; if (k < MINI_CAS) return out;
  const p = cas.filter((v) => v > 0).length / k, marge = 196 * Math.sqrt(p * (1 - p) / k); return { ...out, hausse: n(p * 100, 0), marge: n(marge, 0), milieu: n(milieu(cas), 1), quart_bas: n(part(cas, .25), 1), quart_haut: n(part(cas, .75), 1), differe: Math.abs(p * 100 - base) > marge };
}

/** Tout ce qui se lit dans les bougies de cet actif. autre : les bougies de ce à quoi on le compare. */
export function calculer(id, { monde, classe }, autre = null, enCours = false) {
  const S = bougies(id), r = rythme(monde), finies = enCours && S.n > 1 ? S.n - 1 : S.n, ord = amplitude(S).map((x, i) => (x === null || !(S.c[i] > 0) ? null : x / S.c[i] * 100)), o = ord[S.n - 1], k = classe === 'matiere' ? sauts(S, ord, r) : null, contrat = k === null ? null : { sauts: k, genant: k >= SAUTS_MAX }; let trous = 0; for (let i = Math.max(1, S.n - r.an + 1); i < S.n; i++) if ((S.t[i] - S.t[i - 1]) / JOUR > (monde === 'crypto' ? 1.5 : 5.5)) trous++;
  return { prix: n(S.c[S.n - 1], 6), jour: leJour(S.t[S.n - 1]), en_cours: enCours, bougies: S.n, depuis: leJour(S.t[0]), trous, horizons: horizons(S, r, o), temps: [lecture(S, 'jour'), lecture(semaines(id), 'semaine'), lecture(mois(id), 'mois')].filter(Boolean), agitation: agitation(S, ord, r), annee: annee(S), niveaux: niveaux(S, r, o, finies), volume: classe === 'indice' || classe === 'devise' ? null : volume(S, r, finies), performances: performances(S), force: force(S, autre, r), contrat, passe: contrat && contrat.genant ? { raison: 'echeances' } : passe(S, ord, r, finies), score: lireBougies(S, { monde, classe, autre, finies }) };
}
