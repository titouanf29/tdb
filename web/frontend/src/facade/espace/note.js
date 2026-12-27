// La note du moteur, sur 100, refaite dans le navigateur. Chez soi, c'est le serveur qui la calcule (backend/api/routes/_scoring.py) ; ce fichier sert à la visite, dont les prix sont des exemples.
// Un essai compare les deux sur les mêmes bougies (backend/tests/test_note_croisee.py) : on ne change rien ici sans le changer là-bas.
// Ce fichier ne touche pas à la page. S : { o, h, l, c, v, t, n }, des bougies d'un jour.
import { rsi, amplitude } from './moteur.js';

const JOUR = 864e5, JOURS_NOTES = 725, borne = (v, a = 0, b = 100) => Math.min(b, Math.max(a, v)), somme = (l) => l.reduce((s, x) => s + x, 0), entier = Math.trunc;
/** La moyenne exponentielle du serveur : elle part de la première valeur (pandas, adjust=False). */
export const lisse = (p, n, k = 2 / (n + 1)) => { const r = []; let e = 0; for (let i = 0; i < p.length; i++) { e = i ? e + k * (p[i] - e) : p[i]; r.push(e); } return r; };
// le lissage de Wilder, amorcé par la moyenne des n premières valeurs ; p commence quand il y a quelque chose
function wilder(p, n, de = 0) { const r = Array(p.length).fill(null); if (p.length - de < n) return r; let e = somme(p.slice(de, de + n)) / n; r[de + n - 1] = e; for (let i = de + n; i < p.length; i++) r[i] = e += (p[i] - e) / n; return r; }
/** ADX, DI+ et DI− sur n bougies ; zéro partout quand il n'y a pas de quoi. */
export function adx(S, n = 14) {
  const plus = [0], moins = [0], tr = [0]; for (let i = 1; i < S.n; i++) { const u = S.h[i] - S.h[i - 1], d = S.l[i - 1] - S.l[i]; plus.push(u > d && u > 0 ? u : 0); moins.push(d > u && d > 0 ? d : 0); tr.push(Math.max(S.h[i], S.c[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i], S.c[i - 1])); }
  const a = wilder(tr, n, 1), p = wilder(plus, n, 1), m = wilder(moins, n, 1), P = p.map((x, i) => (a[i] ? 100 * x / a[i] : null)), M = m.map((x, i) => (a[i] ? 100 * x / a[i] : null)), dx = [], ou = []; for (let i = 0; i < S.n; i++) { if (P[i] === null || !(P[i] + M[i])) continue; dx.push(100 * Math.abs(P[i] - M[i]) / (P[i] + M[i])); ou.push(i); }
  const x = wilder(dx, n), der = (l) => l[l.length - 1] ?? 0; return { adx: der(x), plus: der(P), moins: der(M) };
}
// l'arrondi de Python : une moitié exacte va vers le chiffre pair
export const rondPair = (v) => { const f = Math.floor(v), r = v - f; return r === .5 ? f + (f % 2) : Math.round(v); }, rond1 = (x) => (Number.isInteger(x * 4) && (x * 4) % 2 ? rondPair(x * 10) / 10 : +x.toFixed(1));
/** Où tombe la dernière valeur dans sa propre histoire, de 0 à 100 ; null sous soixante valeurs. */
export const rangDe = (l) => { const p = l.filter((x) => x !== null && Number.isFinite(x)); if (p.length < 60) return null; const v = p[p.length - 1]; return rond1(p.filter((x) => x < v).length / p.length * 100); };
const couper = (S, de) => ({ o: S.o.slice(de), h: S.h.slice(de), l: S.l.slice(de), c: S.c.slice(de), v: S.v && S.v.slice(de), t: S.t.slice(de), n: S.n - de });
const POIDS = { technique: 30, tendance: 25, volume: 20, elan: 20, stabilite: 5 }, PART = .6, PENTE = 5;

/* ---------- les cinq familles, et l'écart à la moyenne de 200 jours ---------- */
function brute(S, prix, partielle) {
  const { c, h, l, n } = S, R = rsi(c), r = R[n - 1] ?? 50, e12 = lisse(c, 12), e26 = lisse(c, 26), m = c.map((_, i) => e12[i] - e26[i]), si = lisse(m, 9), hist = m.map((x, i) => x - si[i]), e20 = lisse(c, 20), e50 = lisse(c, 50), e200 = n >= 200 ? lisse(c, 200) : null, A = amplitude(S), atr = A[n - 1], D = adx(S);
  const kDe = (i) => { if (i < 13) return null; const H = Math.max(...h.slice(i - 13, i + 1)), L = Math.min(...l.slice(i - 13, i + 1)); return H > L ? 100 * (c[i] - L) / (H - L) : null; }, ks = [n - 3, n - 2, n - 1].map(kDe), k = ks[2] ?? 50, d = ks.some((x) => x === null) ? 50 : somme(ks) / 3, wr = kDe(n - 1) === null ? -50 : kDe(n - 1) - 100;
  const mil = [], larg = []; for (let i = 0; i < n; i++) { if (i < 19) { mil.push(null); larg.push(null); continue; } const p = c.slice(i - 19, i + 1), mo = somme(p) / 20; mil.push(mo); larg.push(Math.sqrt(somme(p.map((x) => (x - mo) ** 2)) / 20)); } const haute = mil[n - 1] + 2 * larg[n - 1], basse = mil[n - 1] - 2 * larg[n - 1];
  // le volume se lit sur la dernière bougie finie, et dans le sens de cette bougie
  const v = S.v || Array(n).fill(0), a = somme(v.slice(-20)) > 0, ref = partielle && n >= 21 ? n - 2 : n - 1, moy = somme(v.slice(Math.max(0, ref - 19), ref + 1)) / Math.min(20, ref + 1), ratio = moy > 0 ? v[ref] / moy : 1, sens = c[ref] / c[ref - 1] - 1 >= 0 ? 1 : -1;
  const obv = [0]; for (let i = 1; i < n; i++) obv.push(obv[i - 1] + Math.sign(c[i] - c[i - 1]) * v[i]); const oe = lisse(obv, 20)[n - 1], monte = obv[n - 1] > oe, penteO = obv[n - 1] - obv[n - 6]; let clv = 0, sv = 0; for (let i = n - 20; i < n; i++) { if (h[i] > l[i]) clv += ((c[i] - l[i]) - (h[i] - c[i])) / (h[i] - l[i]) * v[i]; sv += v[i]; } const cmf = sv ? clv / sv : 0;
  const el = (q) => (n > q ? (prix - c[n - 1 - q]) / c[n - 1 - q] * 100 : 0);
  // une divergence : le prix refait son extrême, le RSI non
  let div = ''; { const w = R.filter((x) => x !== null).slice(-10), p = c.slice(-10); if (w.length === 10) { const pH = Math.max(...p.slice(0, 7)), pB = Math.min(...p.slice(0, 7)), rH = Math.max(...w.slice(0, 7)), rB = Math.min(...w.slice(0, 7)); if (p[9] >= pH * .98 && w[9] < rH * .95) div = 'baisse'; else if (p[9] <= pB * 1.02 && w[9] > rB * 1.05) div = 'hausse'; } }

  // survendu dans une vraie baisse n'est pas un signe d'achat ; suracheté dans une vraie hausse n'est pas un signe de vente
  let haut = prix > e50[n - 1] && e20[n - 1] > e50[n - 1], bas = prix < e50[n - 1] && e20[n - 1] < e50[n - 1]; if (D.adx > 25) { if (haut && D.moins > D.plus) haut = false; if (bas && D.plus > D.moins) bas = false; }
  const H = (x) => (bas ? Math.floor(x / 3) : x), B = (x) => (haut ? Math.floor(x / 3) : x);
  let T = 50; T += r < 25 ? H(20) : r < 30 ? H(15) : r < 40 ? H(8) : r > 80 ? -B(20) : r > 70 ? -B(15) : r > 60 ? -B(5) : 0;
  const x1 = hist[n - 1], x0 = hist[n - 2], mini = .05 * (atr || 0); T += x1 > mini && x0 <= 0 ? H(20) : x1 < -mini && x0 >= 0 ? -B(20) : x1 > mini ? 8 : x1 < -mini ? -8 : 0; T += div === 'hausse' ? H(12) : div === 'baisse' ? -B(12) : 0;
  T += k < 20 && k > d ? H(8) : k > 80 && k < d ? -B(8) : k < 30 ? H(4) : k > 70 ? -B(4) : 0; T += wr < -80 ? H(7) : wr > -20 ? -B(7) : 0; T += prix < basse ? H(5) : prix > haute ? -B(5) : 0;
  const loin = (e, pts, plein) => (atr > 0 ? borne((prix - e) / (atr * plein), -1, 1) * pts : prix > e ? pts : -pts); let te = 50 + loin(e20[n - 1], 8, 1) + loin(e50[n - 1], 12, 2) + (e200 ? loin(e200[n - 1], 15, 4) : 0); te += (D.adx > 30 ? 12 : D.adx > 20 ? 6 : 0) * (D.plus > D.moins ? 1 : -1);
  let vo = 50; vo += monte && penteO > 0 ? 18 : !monte && penteO < 0 ? -18 : monte ? 8 : -8; vo += cmf > .2 ? 15 : cmf > .1 ? 8 : cmf < -.2 ? -15 : cmf < -.1 ? -8 : 0; vo += ratio > 2 ? 12 * sens : ratio > 1.5 ? 8 * sens : ratio > 1.2 ? 4 * sens : ratio < .5 ? -10 : ratio < .8 ? -5 : 0; if (!a) vo = 50;
  const palier = (x, l) => { const y = l.find(([s]) => Math.abs(x) > s); return y ? Math.sign(x) * y[1] : 0; }, elan = 50 + palier(el(3), [[3, 8], [1, 4]]) + palier(el(10), [[8, 15], [4, 9], [1, 4]]) + palier(el(20), [[15, 18], [8, 10], [3, 5]]);
  const rangs = [rangDe(mil.map((x, i) => (x ? 4 * larg[i] / x * 100 : null))), rangDe(A.map((x, i) => (x === null ? null : x / c[i] * 100)))].filter((x) => x !== null), stable = rangs.length ? rondPair(100 - rond1(somme(rangs) / rangs.length)) : 50;
  const C = { technique: borne(T), tendance: borne(rondPair(te)), volume: borne(vo), elan: borne(elan), stabilite: borne(stable) }; let note = borne(entier(C.technique * .3 + C.tendance * .25 + C.volume * .2 + C.elan * .2 + C.stabilite * .05)), ecart = null;
  if (e200 && atr > 0) { ecart = (prix - e200[n - 1]) / atr; C.etirement = entier(borne(50 - PENTE * ecart)); note = borne(entier((1 - PART) * note + PART * C.etirement)); }
  return { note, C, ecart };
}

/* ---------- les portes : la tendance des semaines, puis celle du marché ---------- */
function deLaSemaine(S) {
  const c = []; let k = null; for (let i = 0; i < S.n; i++) { const x = Math.floor((S.t[i] / JOUR + 3) / 7); if (x !== k) { k = x; c.push(S.c[i]); } else c[c.length - 1] = S.c[i]; } if (c.length < 21) return null;
  const p = c[c.length - 1], a = lisse(c, 20)[c.length - 1], b = c.length >= 50 ? lisse(c, 50)[c.length - 1] : a; return p > a && a >= b ? 'hausse' : p < a && a <= b ? 'baisse' : 'plat';
}
function duMarche(S, M) {
  const la = new Map(M.t.map((t, i) => [t, M.c[i]])), x = [], y = []; for (let i = 0; i < S.n; i++) if (la.has(S.t[i])) { x.push(S.c[i]); y.push(la.get(S.t[i])); } const n = x.length; if (n < 40) return null;
  const a = lisse(y, 20)[n - 1], b = lisse(y, 50)[n - 1], p = y[n - 1], v = (l) => (l[n - 1] / l[n - 21] - 1) * 100; return { sens: n < 60 ? null : p > a && a > b ? 'hausse' : p < a && a < b ? 'baisse' : 'plat', force: Math.round((v(x) - v(y)) * 100) / 100 };
}
/** La note, ses familles et ses portes, dans la forme du serveur. null sous soixante bougies. prix : celui du moment ; repere : { S, nom } ; enCours : la dernière bougie se forme encore. */
export function noter(S0, { prix = null, repere = null, enCours = false } = {}) {
  const depuis = S0.t[S0.n - 1] - JOURS_NOTES * JOUR, S = couper(S0, S0.t.findIndex((t) => t >= depuis)); if (S.n < 60) return null; const p = prix ?? S.c[S.n - 1], { note: brut, C, ecart } = brute(S, p, enCours);
  const fond = deLaSemaine(S); let n = brut; if (n >= 55 && fond === 'baisse') n = Math.max(0, n - 8); else if (n <= 45 && fond === 'hausse') n = Math.min(100, n + 8); const apres = n;
  const m = repere && duMarche(S, couper(repere.S, Math.max(0, repere.S.t.findIndex((t) => t >= repere.S.t[repere.S.n - 1] - JOURS_NOTES * JOUR)))); if (m) { let j = 0; if (m.sens === 'baisse' && n >= 55) j -= 4; else if (m.sens === 'hausse' && n <= 45) j += 4; if (m.force >= 5) j += 2; else if (m.force <= -5) j -= 2; n = borne(n + borne(j, -6, 6)); }
  const part = 'etirement' in C ? PART : 0, poids = Object.fromEntries(Object.entries(POIDS).map(([k, v]) => [k, Math.round(v * (1 - part) * 10) / 10])); if (part) poids.etirement = PART * 100;
  return { version: 'exemple', unite: 'jour', note: rondPair(n), brut, composantes: C, poids, etirement: ecart === null ? null : Math.round(ecart * 10) / 10, portes: { fond: apres - brut, marche: n - apres, figures: 0 }, fond, marche: m ? m.sens : null, repere: repere ? repere.nom : null };
}
