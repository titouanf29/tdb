// Les douze signes d'un actif, refaits dans le navigateur pour la visite, dont les prix sont des exemples. Chez soi, ils viennent du serveur (backend/api/services/signes.py), qui dit d'où ils sortent et ce qu'ils valent.
// Un essai compare les deux sur les mêmes bougies (backend/tests/test_signes.py) : on ne change rien ici sans le changer là-bas. Ce fichier ne touche pas à la page.
import { origine, pivots, rsi, amplitude } from './moteur.js';

const JOUR = 864e5, somme = (l) => l.reduce((s, x) => s + x, 0), moy = (l, k) => somme(l.slice(-k)) / k, cote = (x, seuil) => (Math.abs(x) < seuil ? 0 : x > 0 ? 1 : -1), MARQUE = (v) => (v === undefined ? '.' : v > 0 ? '+' : v < 0 ? '-' : '0');
/** La moyenne exponentielle du serveur : elle part de la première valeur (pandas, adjust=False). */
export const lisse = (p, n, k = 2 / (n + 1)) => { const r = []; let e = 0; for (let i = 0; i < p.length; i++) { e = i ? e + k * (p[i] - e) : p[i]; r.push(e); } return r; };
export const CLES = ['m20', 'm50', 'm200', 'croise', 'semaines', 'sommets', 'rsi', 'macd', 'mois', 'volume', 'force', 'annee'];
function contre(S, A) {
  const k = origine(S, 't'), fin = S.n - 1; if (!A || A.n < 30 || k < 0 || S.t[fin] - A.t[A.n - 1] > 6 * JOUR) return null;
  const la = (t) => { let i = A.n - 1; while (i >= 0 && A.t[i] > t) i--; return i; }, i = la(S.t[k]), j = la(S.t[fin]); return i < 0 || !(S.c[k] > 0 && A.c[i] > 0) ? null : (S.c[fin] / S.c[k] - A.c[j] / A.c[i]) * 100;
}
/** { signes: « +++0-.… », valeurs } ou null. S : des bougies d'un jour ; autre : celles de ce à quoi on le compare ; finies : combien sont finies. */
export function lireBougies(S, { monde, classe, autre = null, finies = S.n } = {}) {
  const { c, h, l, n } = S, p = c[n - 1]; if (n < 60 || !(p > 0)) return null; const a = amplitude(S)[n - 1]; if (!(a > 0)) return null;
  const v = {}, x = {}, m = {}; for (const k of [20, 50, 200]) if (n >= k) { m[k] = moy(c, k); x['m' + k] = (p / m[k] - 1) * 100; v['m' + k] = cote(p - m[k], .25 * a); }
  if (m[200]) { x.croise = (m[50] / m[200] - 1) * 100; v.croise = cote(m[50] - m[200], .25 * a); }
  const lundi = (t) => Math.floor((Math.floor(t / JOUR) + 3) / 7), s = c.filter((_, i) => i === n - 1 || lundi(S.t[i]) !== lundi(S.t[i + 1])); if (s.length >= 50) { const u = moy(s, 20), w = moy(s, 50); x.semaines = (p / u - 1) * 100; v.semaines = p > u && u > w ? 1 : p < u && u < w ? -1 : 0; }
  const de = Math.max(0, finies - (monde === 'crypto' ? 182 : 126)), q = pivots(h.slice(de, finies), l.slice(de, finies), 5).slice(-4), monte = q.length === 4 && [q[2].prix > q[0].prix, q[3].prix > q[1].prix]; v.sommets = monte ? (monte[0] && monte[1] ? 1 : !monte[0] && !monte[1] ? -1 : 0) : 0;
  x.rsi = rsi(c)[n - 1]; v.rsi = x.rsi > 55 ? 1 : x.rsi < 45 ? -1 : 0; const e = lisse(c, 12), f = lisse(c, 26), M = c.map((_, i) => e[i] - f[i]), d = M[n - 1] - lisse(M, 9)[n - 1]; x.macd = d / a; v.macd = cote(d, .05 * a);
  let k = origine(S, 'm'); if (k >= 0 && c[k] > 0) { x.mois = (p / c[k] - 1) * 100; v.mois = cote(x.mois, 1.1 * a / p * 100); }
  if (classe !== 'indice' && classe !== 'devise' && S.v && finies >= 21) { let u = 0, w = 0, vus = 0; for (let i = finies - 20; i < finies; i++) { const z = S.v[i]; if (z > 0) vus++; if (c[i] > c[i - 1]) u += z; else if (c[i] < c[i - 1]) w += z; } if (u + w > 0 && vus >= 15) { x.volume = u / (u + w) * 100; v.volume = x.volume >= 55 ? 1 : x.volume <= 45 ? -1 : 0; } }
  const ec = contre(S, autre); if (ec !== null) { x.force = ec; v.force = ec > 3 ? 1 : ec < -3 ? -1 : 0; }
  k = origine(S, 'a') + 1; const H = Math.max(...h.slice(k)), L = Math.min(...l.slice(k)); if (H > L && L > 0) { x.annee = (p - L) / (H - L) * 100; v.annee = x.annee >= 200 / 3 ? 1 : x.annee <= 100 / 3 ? -1 : 0; }
  return { signes: CLES.map((z) => MARQUE(v[z])).join(''), valeurs: Object.fromEntries(Object.entries(x).filter(([, z]) => Number.isFinite(z)).map(([z, y]) => [z, +y.toFixed(4)])) };
}
