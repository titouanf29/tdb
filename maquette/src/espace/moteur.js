// Le petit moteur de la maquette. Les prix sont inventés ; les calculs, eux, sont vrais : bougies, moyennes, RSI, MACD, règles rejouées, frais, pire creux.
import { actif, monde } from '../mondes.js';

const semer = (texte, sel = 0) => { let h = sel * 7919 + 2166136261; for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }; };
const memo = new Map(), garde = (cle, f) => { if (!memo.has(cle)) memo.set(cle, f()); return memo.get(cle); };
// un vrai morceau de passé, lu comme un actif de plus (« or@… ») : on ne garde que le dernier
export const brancher = (id, S) => { for (const k of [...memo.keys()]) if (k.includes('@')) memo.delete(k); memo.set('b' + id, S); };
const JOUR = 864e5, borne = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- les prix ---------- */
// L'écart type d'une journée, en %. L'ordre de grandeur est celui du vrai marché (relevé sur cinq ans pour les plus suivis), pour que « un jour ordinaire » veuille dire quelque chose.
const SIGMA = { btc: 2.25, eth: 3.1, sol: 4.2, xrp: 3.7, bnb: 2.6, al: 1.15, lvmh: 1.75, airbus: 1.7, oreal: 1.35, sap: 1.6, asml: 2.35, cac: .88, aapl: 1.6, nvda: 2.9, msft: 1.5, tsla: 3.4, amzn: 1.9, spx: 1, or: 1.12, argent: 2.1, petrole: 2.35, gaz: 3.6, ble: 1.8, cafe: 2.1, eurusd: .43, gbpusd: .47, usdjpy: .56, usdchf: .46, eurgbp: .33 };
// Ce que chaque actif a fait en cinq ans, en gros : la courbe d'exemple garde cet ordre de grandeur.
const CINQ = { btc: 1.75, eth: .8, sol: .9, xrp: 2.2, bnb: 1.2, al: 1.25, lvmh: .8, airbus: 1.65, oreal: .9, sap: 1.8, asml: 1.2, cac: 1.15, aapl: 1.35, nvda: 6, msft: 1.45, tsla: 1.15, amzn: 1.35, spx: 1.45, or: 1.9, argent: 1.75, petrole: .9, gaz: .9, ble: .7, cafe: 1.7, eurusd: 1.03, gbpusd: 1, usdjpy: 1.33, usdchf: .88, eurgbp: 1.04 };
// Et les cinq années d'avant : [ce qu'il a fait, l'ampleur de ses écarts].
const AVANT = { btc: [14, 1], eth: [14, 1], sol: [8, 1], xrp: [5, 1], bnb: [9, 1], al: [1.55, .8], lvmh: [2.6, .8], airbus: [1.75, 1.2], oreal: [2.1, .8], sap: [1.5, .8], asml: [4.5, .8], cac: [1.35, .55], aapl: [4.2, .7], nvda: [7, .9], msft: [4.2, .7], tsla: [7, 1], amzn: [3.6, .8], spx: [1.9, .7], or: [1.5, .8], argent: [1.35, .8], petrole: [1.35, 1], gaz: [1, .9], ble: [1.7, .8], cafe: [1.6, .8], eurusd: [1.07, .7], gbpusd: [1.09, .8], usdjpy: [.98, .8], usdchf: [.9, .8], eurgbp: [.985, .8] };
const PENTE = { crypto: .05, europe: .03, usa: .042, or: .036, devises: .001 }, SANS_VOLUME = new Set(['cac', 'spx']); // un indice ne s'échange pas : pas de volume. Les devises non plus : aucune place ne les compte toutes
export const sigma = (id) => SIGMA[id] || 1.5, aVolume = (a) => a.monde !== 'devises' && !SANS_VOLUME.has(a.id);
export const parAn = (id) => (actif(id).monde === 'crypto' ? 365 : 252), CINQ_ANS = (id) => parAn(id) * 5;

// L'heure de Paris, un jour donné : une séance ouvre à heure fixe, ici.
const FH = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }), decalage = (jour) => garde('z' + jour, () => (+FH.format(jour + 432e5) + 12) % 24);
const aParis = (jour, h) => jour + (h - decalage(jour)) * 36e5, plage = (a) => (a.monde === 'crypto' ? null : monde(a.monde).plages[0]); // la crypto change de jour à minuit, en temps universel
export const debutDe = (a, jour) => (plage(a) ? aParis(jour, plage(a)[0]) : jour), finDe = (a, jour) => (plage(a) ? aParis(jour, plage(a)[1]) : jour + JOUR), ouvre = (a, jour) => { const d = new Date(jour).getUTCDay(); return a.monde === 'crypto' || (d > 0 && d < 6); };
// la dernière séance commencée depuis plus d'une heure
export const derniere = (a) => { let j = Math.floor(Date.now() / JOUR) * JOUR; while (!ouvre(a, j) || Date.now() < debutDe(a, j) + 36e5) j -= JOUR; return j; };
// Dix ans de bougies d'un jour : des humeurs qui changent tous les trois mois, des jours calmes et des jours agités, et un dernier prix qui tombe juste.
export const bougies = (id) => garde('b' + id, () => {
  const a = actif(id), alea = semer(id, 65), s = sigma(id), n = parAn(id) * 10, bourse = a.monde === 'europe' || a.monde === 'usa', gauss = () => (alea() + alea() + alea() + alea() - 2) * 1.73;
  const t = []; let j = derniere(a); while (t.length < n) { if (ouvre(a, j)) t.push(j); j -= JOUR; } t.reverse();
  let l = 0, humeur = 0, nerf = 1; const c = [], o = [], h = [], b = [], v = [], sel = semer(id, 11), g2 = () => (sel() + sel() + sel() + sel() - 2) * 1.73;
  for (let i = 0; i < n; i++) {
    if (i % 63 === 0) humeur = (alea() - .5) * s * .32; let g = gauss(); if (sel() < (bourse ? .012 : .007)) g *= 2.7; nerf = borne(.93 * nerf + .07 * (.5 + .62 * Math.abs(g)), .55, 2.1);
    const d = i === n - 1 ? 100 * Math.log(1 + a.v / 100) : PENTE[a.monde] + humeur + g * s * nerf * .94 - l * .0011; // la dernière bougie est la variation du jour
    const lundi = new Date(t[i]).getUTCDay() === 1, saut = bourse ? g2() * s * .46 : a.monde === 'crypto' ? 0 : g2() * s * (lundi ? .3 : .03), de = l + saut, vers = l + d; l = vers; c.push(l); o.push(i ? de : vers - d);
    h.push(Math.max(o[i], de, vers) + Math.abs(g2()) * s * nerf * .5); b.push(Math.min(o[i], de, vers) - Math.abs(g2()) * s * nerf * .5);
    v.push((.62 + .42 * Math.abs(d) / s + .5 * sel()) * (a.monde === 'crypto' && [0, 6].includes(new Date(t[i]).getUTCDay()) ? .56 : 1));
  }
  const i0 = n - parAn(id) * 5, pente = (100 * Math.log(CINQ[id] || 1.2) - (c[n - 2] - c[i0])) / (n - 2 - i0), [fois, ample] = AVANT[id] || [1.5, 1], p1 = 100 * Math.log(fois) / i0, brute = (c[i0] - c[0]) / i0, prix0 = (i0 - n + 2) * pente;
  // avant : on retire la pente tirée au sort, on resserre les écarts, on remet la bonne
  const avant = (x, i) => c[i0] + prix0 - (i0 - i) * p1 + (x - (c[0] + i * brute)) * ample, prix = (x, i) => a.prix * Math.exp(((i < i0 ? avant(x, i) : x + (i >= n - 1 ? 0 : (i - n + 2) * pente)) - l) / 100); return { o: o.map(prix), h: h.map(prix), l: b.map(prix), c: c.map(prix), v: aVolume(a) ? v : null, t, n };
});
// Les mêmes, regroupées par semaine ou par mois : la dernière est encore en train de se former.
function grouper(S, cle) {
  const r = { o: [], h: [], l: [], c: [], v: S.v ? [] : null, t: [], n: 0 }; let k = null;
  for (let i = 0; i < S.n; i++) { const x = cle(S.t[i]); if (x !== k) { k = x; r.o.push(S.o[i]); r.h.push(S.h[i]); r.l.push(S.l[i]); r.c.push(S.c[i]); r.t.push(S.t[i]); if (S.v) r.v.push(S.v[i]); } else { const e = r.c.length - 1; r.h[e] = Math.max(r.h[e], S.h[i]); r.l[e] = Math.min(r.l[e], S.l[i]); r.c[e] = S.c[i]; if (S.v) r.v[e] += S.v[i]; } }
  r.n = r.c.length; return r;
}
export const semaines = (id) => garde('s' + id, () => grouper(bougies(id), (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * JOUR)), mois = (id) => garde('M' + id, () => grouper(bougies(id), (t) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth()));
// Une séance vue de près, cinq minutes par cinq minutes. On tire plusieurs chemins au hasard, de l'ouverture à la clôture, et l'on garde celui qui ressemble le plus à la bougie du jour :
// ni pente cachée, ni mémoire. Tout le reste (dix minutes, une heure) en est un regroupement : le même jour raconte partout la même histoire.
const cloche = (u, m, l) => Math.exp(-(((u - m) / l) ** 2)), pouls = (a, u) => (a.monde === 'europe' || a.monde === 'usa' ? .7 + 1.5 * Math.exp(-u / .07) + .6 * Math.exp(-(1 - u) / .07) : .72 + .85 * cloche(u, .66, .14)); // vive à l'ouverture et à la fin ; la nuit, un marché dort, puis New York le réveille
const fine = (id, i) => garde(`f${i}${id}`, () => {
  const a = actif(id), S = bougies(id), de = debutDe(a, S.t[i]), fin = finDe(a, S.t[i]), a1 = i === S.n - 1 ? Math.min(Date.now(), fin) : fin, m = Math.max(4, Math.round((a1 - de) / 3e5)), tout = Math.max(m, Math.round((fin - de) / 3e5)), k = 4, n = m * k, alea = semer(id, 300 + i), o = S.o[i], h = S.h[i], l = S.l[i], c = S.c[i], H = Math.max(o, c), L = Math.min(o, c);
  const w = new Float64Array(n + 1), part = new Float64Array(n + 1); for (let q = 1; q <= n; q++) { w[q] = pouls(a, q / k / tout); part[q] = part[q - 1] + w[q] * w[q]; } const s = (h - l) / 1.6 / Math.sqrt(part[n]) * 2.45; let bon = null, ecart = Infinity, bh = 0, bl = 0;
  for (let e = 0; e < 8; e++) { const x = new Float64Array(n + 1); for (let q = 1; q <= n; q++) x[q] = x[q - 1] + w[q] * s * (alea() + alea() - 1); const trop = x[n] - (c - o); let ma = H, mi = L; for (let q = 0; q <= n; q++) { x[q] += o - trop * part[q] / part[n]; if (x[q] > ma) ma = x[q]; if (x[q] < mi) mi = x[q]; } const d = Math.abs(ma - h) + Math.abs(mi - l); if (d < ecart) { ecart = d; bon = x; bh = ma; bl = mi; } }
  // ce qui dépasse est étiré, en haut et en bas, pour toucher le plus haut et le plus bas du jour
  const kh = bh > H ? (h - H) / (bh - H) : 1, kl = bl < L ? (L - l) / (L - bl) : 1, p = bon; for (let q = 0; q <= n; q++) p[q] = p[q] > H ? H + (p[q] - H) * kh : p[q] < L ? L - (L - p[q]) * kl : p[q]; p[0] = o; p[n] = c;
  const r = { o: [], h: [], l: [], c: [], v: [], de, m }, pas = (h - l) / Math.sqrt(m) || 1; for (let q = 0; q < m; q++) { let ma = -Infinity, mi = Infinity; for (let j = q * k; j <= q * k + k; j++) { if (p[j] > ma) ma = p[j]; if (p[j] < mi) mi = p[j]; } r.o.push(p[q * k]); r.c.push(p[q * k + k]); r.h.push(ma); r.l.push(mi); r.v.push(pouls(a, (q + .5) / tout) * (.35 + 1.1 * (ma - mi) / pas + .35 * alea())); }
  if (bh <= H) r.h[r.c.indexOf(Math.max(...r.c))] = h; if (bl >= L) r.l[r.c.indexOf(Math.min(...r.c))] = l; return r;
});
// deux rythmes rapides : quinze minutes sur les soixante dernières séances, cinq minutes sur les vingt dernières
export const VITE = { q: { pas: 15, jours: 60 }, m: { pas: 5, jours: 20 } }, vite = (b) => b === 'q' || b === 'm';
const PAS = [5, 10, 15, 30, 60, 120, 180, 240], replie = (x, l, h) => borne(x > h ? h - (x - h) * .8 : x < l ? l + (l - x) * .8 : x, l, h), vide = (S) => ({ o: [], h: [], l: [], c: [], v: S.v ? [] : null, t: [], n: 0 }), pasPour = (F, nb) => PAS.find((p) => F.m * 5 / p <= nb) || 240;
function regrouper(r, F, pas, vJour) {
  const k = pas / 5; for (let q = 0; q < F.m; q += k) { const z = Math.min(F.m, q + k); let ma = -Infinity, mi = Infinity, v = 0; for (let j = q; j < z; j++) { if (F.h[j] > ma) ma = F.h[j]; if (F.l[j] < mi) mi = F.l[j]; v += F.v[j]; } r.o.push(F.o[q]); r.c.push(F.c[z - 1]); r.h.push(ma); r.l.push(mi); r.t.push(F.de + q * 3e5); if (r.v) r.v.push(v / k * vJour); } r.n = r.c.length; return r;
}
export const journee = (id, i, pas) => garde(`J${i}${pas || ''}${id}`, () => { const S = bougies(id), F = fine(id, i); return regrouper(vide(S), F, pas || pasPour(F, 52), S.v ? S.v[i] : 1); });
export const seance = (id) => garde('h' + id, () => journee(id, bougies(id).n - 1));
export const seances = (id) => garde('H' + id, () => { const S = bougies(id), a = actif(id), r = vide(S), cr = a.monde === 'crypto', k = cr ? 7 : 5, pas = pasPour(fine(id, S.n - 2), cr ? 9 : 13); for (let i = S.n - k; i < S.n; i++) regrouper(r, fine(id, i), pas, S.v ? S.v[i] : 1); return r; });
// fin[i] : la dernière bougie d'une séance terminée. On n'y achète plus, et l'on y referme tout : rien ne passe la nuit.
const serrees = (id, b) => garde('x' + b + id, () => { const S = bougies(id), a = actif(id), r = { ...vide(S), fin: [], debuts: [] }, { pas, jours } = VITE[b]; for (let i = S.n - jours; i < S.n; i++) { r.debuts.push(r.n); regrouper(r, fine(id, i), pas, S.v ? S.v[i] : 1); if (Date.now() >= finDe(a, S.t[i])) r.fin[r.n - 1] = true; } return r; });
export const suite = (id, b = 'j') => (vite(b) ? serrees(id, b) : ({ s: semaines, M: mois, h: seance, H: seances }[b] || bougies)(id));
// La même histoire en fil continu, pour la courbe simple : quatre points par bougie, un petit chemin au hasard qui reste entre le plus haut et le plus bas.
export const fil = (id, b, n = 0) => garde('f' + b + n + id, () => { const S = suite(id, b), d = n ? S.n - n : 0, c = [], t = [], alea = semer(id + b, 71); for (let i = d; i < S.n; i++) { const o = i > d ? S.c[i - 1] : S.o[i], f = S.c[i], e = S.h[i] - S.l[i], pas = i + 1 < S.n ? S.t[i + 1] - S.t[i] : S.t[i] - S.t[i - 1]; if (i === d) { c.push(o); t.push(S.t[i]); } for (let k = 1; k <= 4; k++) { const u = k / 4; c.push(k === 4 ? f : replie(o + (f - o) * u + (alea() + alea() - 1) * e * .55 * Math.sin(Math.PI * u), S.l[i], S.h[i])); t.push(S.t[i] + (b === 'j' ? 0 : Math.min(pas, 36e5) * u)); } } return { o: c, h: c, l: c, c, v: null, t, n: c.length }; });
export const histoireLongue = (id) => bougies(id).c;

/* ---------- les indicateurs ---------- */
export function moyenne(p, n) { const r = []; let s = 0; for (let i = 0; i < p.length; i++) { s += p[i]; if (i >= n) s -= p[i - n]; r.push(i < n - 1 ? null : s / n); } return r; }
export function expo(p, n) { const k = 2 / (n + 1), r = Array(p.length).fill(null); let e = 0, s = 0, vus = 0; for (let i = 0; i < p.length; i++) { if (p[i] === null) continue; vus++; if (vus < n) s += p[i]; else if (vus === n) { e = (s + p[i]) / n; r[i] = e; } else { e = p[i] * k + e * (1 - k); r[i] = e; } } return r; }
export function rsi(p, n = 14) {
  const r = Array(p.length).fill(null); let h = 0, b = 0;
  for (let i = 1; i < p.length; i++) { const d = p[i] - p[i - 1], u = Math.max(0, d), v = Math.max(0, -d); if (i <= n) { h += u / n; b += v / n; } else { h = (h * (n - 1) + u) / n; b = (b * (n - 1) + v) / n; } if (i >= n) r[i] = b ? 100 - 100 / (1 + h / b) : 100; }
  return r;
}
// L'amplitude moyenne d'une bougie, sauts compris (ATR). C'est elle qui sert de mesure pour poser un stop.
export function amplitude(S, n = 14) { const r = Array(S.n).fill(null); let s = 0; for (let i = 1; i < S.n; i++) { const d = Math.max(S.h[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i - 1]); if (i <= n) s += d / n; else s = (s * (n - 1) + d) / n; if (i >= n) r[i] = s; } return r; }
export function macd(p) { const a = expo(p, 12), b = expo(p, 26), m = p.map((_, i) => (b[i] === null ? null : a[i] - b[i])), s = expo(m, 9); return { m, s, h: m.map((x, i) => (s[i] === null ? null : x - s[i])) }; }
export function bandes(p, n = 20, k = 2) { const m = moyenne(p, n), h = [], b = []; for (let i = 0; i < p.length; i++) { if (m[i] === null) { h.push(null); b.push(null); continue; } let s = 0; for (let j = i - n + 1; j <= i; j++) s += (p[j] - m[i]) ** 2; const e = Math.sqrt(s / n) * k; h.push(m[i] + e); b.push(m[i] - e); } return { m, h, b }; }
// le plus haut et le plus bas des n bougies d'avant, sans compter celle du jour
export function canal(S, n) { const h = Array(S.n).fill(null), b = Array(S.n).fill(null); for (let i = n; i < S.n; i++) { let x = -Infinity, y = Infinity; for (let j = i - n; j < i; j++) { if (S.h[j] > x) x = S.h[j]; if (S.l[j] < y) y = S.l[j]; } h[i] = x; b[i] = y; } return { h, b }; }
export const ind = {
  moyenne: (id, n, b) => garde(`m${id}${b}${n}`, () => moyenne(suite(id, b).c, n)), rsi: (id, b) => garde(`r${id}${b}`, () => rsi(suite(id, b).c)), amplitude: (id, b) => garde(`a${id}${b}`, () => amplitude(suite(id, b))),
  macd: (id, b) => garde(`d${id}${b}`, () => macd(suite(id, b).c)), bandes: (id, b) => garde(`z${id}${b}`, () => bandes(suite(id, b).c)), canal: (id, n, b) => garde(`c${id}${b}${n}`, () => canal(suite(id, b), n)), // le prix moyen du jour, pesé par les volumes : il repart de zéro à chaque séance
  juste: (id, b) => garde(`w${id}${b}`, () => { const S = suite(id, b), neuf = new Set(S.debuts), r = []; let p = 0, q = 0; for (let i = 0; i < S.n; i++) { if (neuf.has(i)) p = q = 0; const v = S.v ? S.v[i] : 1; p += (S.h[i] + S.l[i] + S.c[i]) / 3 * v; q += v; r.push(p / q); } return r; }),
  // de combien le prix est sous son plus haut, en %
  chute: (id, b) => garde(`u${id}${b}`, () => { let h = 0; return suite(id, b).c.map((x) => { h = Math.max(h, x); return (x / h - 1) * 100; }); }), volume: (id, b) => garde(`v${id}${b}`, () => { const v = suite(id, b).v; return v && moyenne(v, 20); }),
};
// l'amplitude d'un jour ordinaire, en % du prix
// aux rythmes rapides, on prend la moyenne des cinq dernières séances : une nuit calme ne change pas ce qu'est une bougie ordinaire
export const ordinaire = (id, b = 'j') => garde('o' + b + id, () => { const S = suite(id, b), A = ind.amplitude(id, b); if (!vite(b)) return A[S.n - 1] / S.c[S.n - 1] * 100; let s = 0, n = 0; for (let i = S.debuts[S.debuts.length - 6]; i < S.debuts[S.debuts.length - 1]; i++) { s += A[i] / S.c[i]; n++; } return s / n * 100; });

// chaque année civile, sur des bougies d'une semaine : où elle commence, où elle finit, et ce qu'elle a rapporté
export const parAnnee = (id) => garde('A' + id, () => { const S = semaines(id), l = []; for (let i = 0; i < S.n; i++) { const an = new Date(S.t[i]).getUTCFullYear(), x = l[l.length - 1]; if (!x || x.an !== an) l.push({ an, i0: i, i1: i }); else x.i1 = i; } for (const x of l) x.v = (S.c[x.i1] / (x.i0 ? S.c[x.i0 - 1] : S.o[0]) - 1) * 100; return l.filter((x) => x.i1 - x.i0 > 7); });

/* ---------- une condition est-elle vraie ? ---------- */
const VRAI = {
  tendance: (id, b, x) => { const p = suite(id, b).c, m = ind.moyenne(id, x.n, b); return (i) => m[i] !== null && (x.sens === 'sous' ? p[i] < m[i] : p[i] > m[i]); },
  croisement: (id, b, x) => { const u = ind.moyenne(id, x.a, b), v = ind.moyenne(id, x.b, b); return (i) => v[i] !== null && (x.sens === 'sous' ? u[i] < v[i] : u[i] > v[i]); },
  rsi: (id, b, x) => { const r = ind.rsi(id, b); return { sous: (i) => r[i] !== null && r[i] < x.v, sur: (i) => r[i] !== null && r[i] > x.v, remonte: (i) => r[i - 1] !== null && r[i] > x.v && r[i - 1] <= x.v, retombe: (i) => r[i - 1] !== null && r[i] < x.v && r[i - 1] >= x.v }[x.sens]; },
  cassure: (id, b, x) => { const p = suite(id, b).c, k = ind.canal(id, x.n, b); return x.sens === 'bas' ? (i) => k.b[i] !== null && p[i] < k.b[i] : (i) => k.h[i] !== null && p[i] > k.h[i]; },
  macd: (id, b, x) => { const { h } = ind.macd(id, b); return { monte: (i) => h[i - 1] !== null && h[i] > 0 && h[i - 1] <= 0, baisse: (i) => h[i - 1] !== null && h[i] < 0 && h[i - 1] >= 0, sur: (i) => h[i] !== null && h[i] > 0, sous: (i) => h[i] !== null && h[i] < 0 }[x.sens]; },
  volume: (id, b, x) => { const v = suite(id, b).v, m = ind.volume(id, b); return v ? (i) => m[i] !== null && v[i] > m[i] * x.x : () => false; },
};
export const vraie = (id, b, x) => VRAI[x.k](id, b, x);
export const reunies = (s, id) => { const f = s.conditions.map((x) => vraie(id, s.bougie, x)); return !f.length ? () => false : s.lien === 'une' ? (i) => f.some((g) => g(i)) : (i) => f.every((g) => g(i)); };

/* ---------- rejouer une stratégie ---------- */
// Ce que coûte un ordre à un particulier, à l'achat comme à la vente, tout compris. Des ordres de grandeur : chaque courtier a les siens.
export const frais = (id) => ({ europe: .001, usa: .003, crypto: .005, or: .0015, devises: .0002 })[actif(id).monde];
// aux rythmes rapides, on s'arrête avant de s'énerver : trois achats par jour en quelques minutes, un seul dans la journée
export const PARJOUR = { m: 3, q: 1 };
// au-delà, une stratégie n'a pas d'objectif : elle laisse courir, et c'est une autre règle qui la fait sortir
export const SANS = 20;
export const taxe = (id, b) => (!vite(b) && ['al', 'lvmh', 'oreal'].includes(id) ? .004 : 0); // la taxe française sur l'achat d'une grande action dont le siège est en France ; elle ne touche pas ce que l'on revend le jour même
// Un achat, du premier jour au dernier : il sort au stop, à l'objectif, sur un signal, ou à la fin du temps donné. Si le prix ouvre au-delà du stop, on sort à l'ouverture : c'est pire, et c'est la vie.
export function essai(S, amp, i, s, sortir) {
  const v = s.sens === 'vente' ? -1 : 1, px = S.c[i], d = amp[i] * s.stop, but = s.but >= SANS ? v * Infinity : px + v * d * s.but; let stop = px - v * d;
  for (let k = i + 1; k < S.n; k++) {
    const o = S.o[k], pire = v > 0 ? S.l[k] : S.h[k], mieux = v > 0 ? S.h[k] : S.l[k];
    if (v * (o - stop) <= 0) return { i1: k, sortie: o, issue: 'stop', stop, d, but }; if (v * (pire - stop) <= 0) return { i1: k, sortie: stop, issue: s.suit && v * (stop - px) > 0 ? 'suivi' : 'stop', stop, d, but };
    if (v * (o - but) >= 0) return { i1: k, sortie: o, issue: 'but', stop, d, but }; if (v * (mieux - but) >= 0) return { i1: k, sortie: but, issue: 'but', stop, d, but };
    if (sortir && sortir(k)) return { i1: k, sortie: S.c[k], issue: 'signal', stop, d, but }; if (S.fin?.[k]) return { i1: k, sortie: S.c[k], issue: 'soir', stop, d, but }; if (k - i >= s.duree) return { i1: k, sortie: S.c[k], issue: 'duree', stop, d, but };
    if (s.suit) stop = v > 0 ? Math.max(stop, S.c[k] - d) : Math.min(stop, S.c[k] + d);
  }
  return { i1: S.n - 1, sortie: S.c[S.n - 1], issue: 'cours', stop, d, but };
}
// le résultat d'un essai, en « fois ce que l'on risquait », frais compris
const enR = (id, S, i, e, v, b) => (v * (e.sortie - S.c[i]) - S.c[i] * (frais(id) + (v > 0 ? taxe(id, b) : 0)) - e.sortie * frais(id)) / e.d, tard = (S, i) => !!S.fin && (S.fin[i] || S.fin[i + 1] || S.fin[i + 2]);
/* s : { conditions, lien, sens, bougie, stop, suit, but, duree, sortie, risque, actifs }. Rend la courbe du compte, celle d'« acheter et garder », et chaque essai. */
// gratuit : la même chose sans aucun frais, pour voir ce qu'ils ont coûté.
export function rejouer(s, { actifs = s.actifs, ans, gratuit } = {}) {
  const b = s.bougie || 'j', v = s.sens === 'vente' ? -1 : 1, L = actifs.map((id) => { const S = suite(id, b); return { id, S, amp: ind.amplitude(id, b), oui: reunies(s, id), non: s.sortie ? vraie(id, b, s.sortie) : null }; }), n = Math.min(...L.map((x) => x.S.n)), parSeance = vite(b) ? n / VITE[b].jours : 1, fr = gratuit ? () => 0 : frais, tx = (id) => (gratuit || v < 0 ? 0 : taxe(id, b)), N = b === 's' ? 520 : vite(b) ? n : CINQ_ANS(actifs[0]), duree = ans ? Math.round(N * ans / (b === 's' ? 10 : 5)) : N, debut = Math.max(1, n - duree), essais = [];
  for (const x of L) { const dec = x.S.n - n; for (let i = debut; i < n - 1; i++) { if (!x.amp[i + dec] || tard(x.S, i + dec) || !x.oui(i + dec)) continue; const e = essai(x.S, x.amp, i + dec, s, x.non && ((k) => x.non(k))); essais.push({ id: x.id, i0: i + dec, k0: i, k1: e.i1 - dec, px: x.S.c[i + dec], ...e, r: gratuit ? v * (e.sortie - x.S.c[i + dec]) / e.d : enR(x.id, x.S, i + dec, e, v, b) }); i = e.i1 - dec; } }
  essais.sort((p, q) => p.k0 - q.k0 || p.k1 - q.k1);
  if (vite(b)) { const D = L[0].S.debuts, faits = new Map(); let j = 0, g = 0; for (const e of essais) { while (j + 1 < D.length && D[j + 1] <= e.k0 + L[0].S.n - n) j++; const x = faits.get(j) || 0; if (x < PARJOUR[b]) { faits.set(j, x + 1); essais[g++] = e; } } essais.length = g; }
  // l'argent, jour après jour : chaque essai risque la même part du compte, sans jamais emprunter
  let cash = 10000, couts = 0, haut = 10000, creux = 0, brides = 0; const ouverts = [], courbe = [], parK = new Map(), place = vite(b) ? 1 / L.length : 1; for (const e of essais) (parK.get(e.k0) || parK.set(e.k0, []).get(e.k0)).push(e); const vaut = (e, px) => e.mise + v * (px - e.px) * e.q;
  for (let k = debut; k < n; k++) {
    for (let j = ouverts.length - 1; j >= 0; j--) { const e = ouverts[j]; if (e.k1 !== k || e.issue === 'cours') continue; const f = e.sortie * e.q * fr(e.id); cash += vaut(e, e.sortie) - f; couts += f; e.euros = v * (e.sortie - e.px) * e.q - f - e.f0; ouverts.splice(j, 1); }
    const tenu = () => ouverts.reduce((t, e) => { const x = L.find((y) => y.id === e.id); return t + vaut(e, x.S.c[k + x.S.n - n]); }, 0);
    for (const e of parK.get(k) || []) { const compte = cash + tenu(); let q = compte * s.risque / 100 / e.d; const t = fr(e.id) + tx(e.id), max = Math.max(0, Math.min(cash, compte * place) / (1 + t)); if (q * e.px > max) { q = max / e.px; brides++; } e.q = q; e.mise = q * e.px; e.f0 = e.mise * t; e.compte = compte; cash -= e.mise + e.f0; couts += e.f0; ouverts.push(e); }
    const total = cash + tenu(); haut = Math.max(haut, total); creux = Math.max(creux, (haut - total) / haut); courbe.push(total);
  }
  for (const e of ouverts) { const x = L.find((y) => y.id === e.id); e.euros = vaut(e, x.S.c[x.S.n - 1]) - e.mise - e.f0; }
  const gardeC = Array.from({ length: n - debut }, (_, k) => 10000 * L.reduce((t, x) => { const d = x.S.n - n; return t + x.S.c[debut + k + d] / x.S.c[debut + d] * (1 - fr(x.id) - (gratuit ? 0 : taxe(x.id))); }, 0) / L.length); let hg = 0, cg = 0; for (const x of gardeC) { hg = Math.max(hg, x); cg = Math.max(cg, (hg - x) / hg); }
  return { essais, courbe, garde: gardeC, debut, n, t: L[0].S.t.slice(L[0].S.n - n + debut), couts, brides, creux: creux * 100, creuxGarde: cg * 100, fin: courbe[courbe.length - 1], finGarde: gardeC[gardeC.length - 1], ...bilan(essais, n - debut, b === 's' ? 52 : parAn(actifs[0]) * parSeance), hasard: null };
}
// ce que l'on peut dire d'une liste d'essais : la moyenne, sa marge, les séries
export function bilan(essais, jours = 0, an = 252) {
  const f = essais.filter((e) => e.issue !== 'cours'), n = f.length, r = f.map((e) => e.r), moy = n ? r.reduce((a, x) => a + x, 0) / n : 0, ec = n > 1 ? Math.sqrt(r.reduce((a, x) => a + (x - moy) ** 2, 0) / (n - 1)) : 0, m = n > 1 ? 1.96 * ec / Math.sqrt(n) : 9, gagnes = r.filter((x) => x > 0).length, issues = { but: 0, stop: 0, suivi: 0, signal: 0, soir: 0, duree: 0 }; let serie = 0, pire = 0;
  for (const e of [...f].sort((p, q) => p.k1 - q.k1)) { issues[e.issue]++; if (e.r <= 0) { serie++; pire = Math.max(pire, serie); } else serie = 0; }
  return { faits: n, gagnes, moy, bas: moy - m, haut: moy + m, somme: r.reduce((a, x) => a + x, 0), issues, serie: pire, parAn: jours ? n / (jours / an) : 0, cours: essais.length - n };
}
/* La même chose au hasard : autant d'essais, les mêmes sorties, mais des dates tirées au sort. Rend la part des tirages que la règle dépasse (de 0 à 100). */
export function auHasard(s, r, tirages = 300) {
  if (r.faits < 5) return null; const b = s.bougie || 'j', alea = semer(JSON.stringify(s.conditions) + s.stop + s.but, 5), v = s.sens === 'vente' ? -1 : 1, parId = {}; for (const e of r.essais) if (e.issue !== 'cours') (parId[e.id] ||= { n: 0 }).n++;
  for (const id of Object.keys(parId)) { const S = suite(id, b), amp = ind.amplitude(id, b), non = s.sortie ? vraie(id, b, s.sortie) : null, dec = S.n - r.n, l = []; for (let i = r.debut + dec; i < S.n - 2; i++) { if (!amp[i] || tard(S, i)) continue; const e = essai(S, amp, i, s, non); if (e.issue !== 'cours') l.push(enR(id, S, i, e, v, b)); } parId[id].l = l; }
  let mieux = 0, somme = 0; for (let t = 0; t < tirages; t++) { let x = 0; for (const { n, l } of Object.values(parId)) for (let k = 0; k < n; k++) x += l[Math.floor(alea() * l.length)] || 0; x /= r.faits; somme += x; if (r.moy > x) mieux++; } return { rang: mieux / tirages * 100, moy: somme / tirages };
}
// Où en sont les conditions, maintenant, sur un actif : lesquelles sont vraies, et combien il en manque.
export function maintenant(s, id) { const i = suite(id, s.bougie).n - 1, l = s.conditions.map((x) => !!vraie(id, s.bougie, x)(i)), oui = l.filter(Boolean).length; return { l, oui, manque: s.lien === 'une' ? (oui ? 0 : 1) : l.length - oui, ok: s.lien === 'une' ? oui > 0 : l.length > 0 && oui === l.length }; }
// Dix pertes de suite, en risquant r % à chaque fois.
// tenir un actif quand il est au-dessus de sa moyenne, et rien d'autre : le gain en %, le nombre d'achats
export function tenue(S, m, de, a, f) { let cap = 1, dedans = false, n = 0; for (let i = de; i < a; i++) { if (dedans) cap *= S.c[i] / S.c[i - 1]; const v = i < a - 1 && m[i] !== null && S.c[i] > m[i]; if (v !== dedans) { cap *= 1 - f; if (v) n++; } dedans = v; } return [(cap - 1) * 100, n]; }
export const dixPertes = (r, n = 10) => Array.from({ length: n + 1 }, (_, i) => 10000 * Math.pow(1 - r / 100, i));

/* ---------- un peu chaque mois ---------- */
// La même somme, le premier jour de chaque mois, frais compris. À côté : la même somme posée d'un coup, au début.
export function chaqueMois(id, somme = 100, ans = 10) {
  const S = bougies(id), n = S.n, de = Math.max(0, n - parAn(id) * ans), f = frais(id) + taxe(id), t = [], verse = [], vaut = [], coup = []; let q = 0, mis = 0, mois = -1, fois = 0; for (let i = de; i < n; i++) { const m = new Date(S.t[i]).getUTCMonth(); if (m !== mois) { mois = m; mis += somme; fois++; q += somme * (1 - f) / S.c[i]; } t.push(S.t[i]); verse.push(mis); vaut.push(q * S.c[i]); }
  const q2 = mis * (1 - f) / S.c[de]; for (let i = de; i < n; i++) coup.push(q2 * S.c[i]); let bas = 0, ici = 0, sous = 0, dessous = 0; vaut.forEach((v, i) => { const p = v / verse[i] - 1; if (i > 60 && p < bas) { bas = p; ici = i; } if (v < verse[i]) { sous++; dessous = Math.max(dessous, sous); } else sous = 0; });
  let haut = 0, creux = 0; for (const v of coup) { haut = Math.max(haut, v); creux = Math.max(creux, 1 - v / haut); }
  return { t, verse, vaut, coup, mis, fois, fin: vaut[vaut.length - 1], finCoup: coup[coup.length - 1], bas: bas * 100, ici, sousMois: Math.round(dessous / parAn(id) * 12), creuxCoup: creux * 100 };
}
