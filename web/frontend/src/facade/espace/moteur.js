// Le moteur : bougies, moyennes, RSI, MACD, règles rejouées, frais, pire creux. Chez soi, les bougies viennent du serveur ; dans la visite et sur la page seule, elles sont inventées, et la page le dit. Les calculs sont les mêmes.
// Le serveur refait ces calculs de son côté pour surveiller une stratégie (backend/api/routes/_strategie.py) : un essai compare les deux. On ne change rien ici sans le changer là-bas.
import { actif, monde, reel } from '../mondes.js';
import { TAUX_MOYEN, TAUX_MOYEN_SERRE, TAXE, tauxMoyen, tauxTaxe } from '../couts.js';

const semer = (texte, sel = 0) => { let h = sel * 7919 + 2166136261; for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 4294967296; }; };
// chaque actif a son carnet de calculs : quand ses bougies changent, on jette le sien, et lui seul
const carnets = new Map(), garde = (id, cle, f) => { let m = carnets.get(id); if (!m) carnets.set(id, m = new Map()); if (!m.has(cle)) m.set(cle, f()); return m.get(cle); };
// une série posée à la main ; un vrai morceau de passé (« or@… ») se lit comme un actif de plus, et l'on ne garde que le dernier
const posees = new Map();
export const brancher = (id, S) => { for (const k of [...posees.keys()]) if (k.includes('@')) { posees.delete(k); carnets.delete(k); } posees.set(id, S); carnets.delete(id); };
const JOUR = 864e5, borne = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------- les vraies bougies ---------- */
// Chez soi, rien n'est inventé. Une série qui n'est pas encore là se demande : on lève SansCours, l'écran attend, la page va la chercher et recommence.
export class SansCours extends Error { constructor(id, b, absent) { super(`pas de cours : ${id}, ${b}`); this.name = 'SansCours'; this.id = id; this.b = b; this.absent = !!absent; } }
/* Par actif : j (dix ans de jours), a (un an de jours, pour passer tout un marché en revue), f (cinq minutes, les cinq derniers jours), w (une heure, un mois : la semaine d'une crypto), q (quinze minutes, deux mois), m (cinq minutes, un mois), u (une heure, trois mois). null : la source n'a rien. */
const vraies = new Map(); export const VRAI_ICI = (id) => reel.oui && id[0] !== '~' && !id.includes('@');
export const alimenter = (id, b, S) => { if (!vraies.has(id)) vraies.set(id, {}); vraies.get(id)[b] = S; carnets.delete(id); };
export const recue = (id, b) => vraies.get(id)?.[b];
// Le prix du moment étire la bougie du jour pour de bon : sans cela, un sommet vu il y a dix minutes serait oublié.
export const etirer = (id, p, jour) => { const v = vraies.get(id); if (v) for (const b of ['j', 'a']) { const S = v[b], k = S ? S.n - 1 : -1; if (k >= 0 && S.t[k] === jour) { if (p > S.h[k]) S.h[k] = p; if (p < S.l[k]) S.l[k] = p; } } };
// une séance a ouvert depuis : les bougies d'un jour que l'on garde s'arrêtent à la veille
export const depassee = (id, b) => { if (!VRAI_ICI(id) || (b !== 'j' && b !== 'a')) return false; const S = vraies.get(id)?.[b], a = actif(id); return !!S && !a.ancien && a.jour > S.t[S.n - 1]; };
// le prix vient de changer : ses calculs sont à refaire
export const bouger = (id) => { if (!posees.has(id)) carnets.delete(id); };
// ce qui suffit à dessiner : un an de jours remplace dix ans quand on ne demande pas plus
export const manque = (id, b) => { if (!VRAI_ICI(id)) return false; const v = vraies.get(id) || {}; return b === 'a' ? v.a === undefined && v.j === undefined : v[b] === undefined; };
export const oublierCours = () => { vraies.clear(); for (const k of [...carnets.keys()]) if (!k.includes('@')) carnets.delete(k); };
const lue = (id, b) => { const S = vraies.get(id)?.[b]; if (!S) throw new SansCours(id, b, S === null); return S; };
// de quoi remonter loin : les cinq ans d'une stratégie, les dix ans d'un plan
export const exiger = (id, b = 'j') => { if (VRAI_ICI(id)) lue(id, vite(b) ? b : 'j'); };
// et le prix du moment : sans lui, la page d'un actif n'a rien à dire
export const exigerPrix = (id) => { if (VRAI_ICI(id) && actif(id).prix === null) throw new SansCours(id, 'prix', actif(id).muet); };
// ce marché est-il ouvert en ce moment ? Posé par donnees/cours.js, qui connaît les horaires des places
export const dehors = { ouvert: () => false, ferie: () => false, fini: () => true, contrat() {} };

/* ---------- les prix ---------- */
// L'écart type d'une journée, en %. L'ordre de grandeur est celui du vrai marché (relevé sur cinq ans pour les plus suivis), pour que « un jour ordinaire » veuille dire quelque chose.
const SIGMA = { btc: 2.25, eth: 3.1, sol: 4.2, xrp: 3.7, bnb: 2.6, al: 1.15, lvmh: 1.75, airbus: 1.7, oreal: 1.35, sap: 1.6, asml: 2.35, cac: .88, aapl: 1.6, nvda: 2.9, msft: 1.5, tsla: 3.4, amzn: 1.9, spx: 1, or: 1.12, argent: 2.1, petrole: 2.35, gaz: 3.6, ble: 1.8, cafe: 2.1, eurusd: .43, gbpusd: .47, usdjpy: .56, usdchf: .46, eurgbp: .33 };
// Ce que chaque actif a fait en cinq ans, en gros : la courbe d'exemple garde cet ordre de grandeur.
const CINQ = { btc: 1.75, eth: .8, sol: .9, xrp: 2.2, bnb: 1.2, al: 1.25, lvmh: .8, airbus: 1.65, oreal: .9, sap: 1.8, asml: 1.2, cac: 1.15, aapl: 1.35, nvda: 6, msft: 1.45, tsla: 1.15, amzn: 1.35, spx: 1.45, or: 1.9, argent: 1.75, petrole: .9, gaz: .9, ble: .7, cafe: 1.7, eurusd: 1.03, gbpusd: 1, usdjpy: 1.33, usdchf: .88, eurgbp: 1.04 };
// Et les cinq années d'avant : [ce qu'il a fait, l'ampleur de ses écarts].
const AVANT = { btc: [14, 1], eth: [14, 1], sol: [8, 1], xrp: [5, 1], bnb: [9, 1], al: [1.55, .8], lvmh: [2.6, .8], airbus: [1.75, 1.2], oreal: [2.1, .8], sap: [1.5, .8], asml: [4.5, .8], cac: [1.35, .55], aapl: [4.2, .7], nvda: [7, .9], msft: [4.2, .7], tsla: [7, 1], amzn: [3.6, .8], spx: [1.9, .7], or: [1.5, .8], argent: [1.35, .8], petrole: [1.35, 1], gaz: [1, .9], ble: [1.7, .8], cafe: [1.6, .8], eurusd: [1.07, .7], gbpusd: [1.09, .8], usdjpy: [.98, .8], usdchf: [.9, .8], eurgbp: [.985, .8] };
const PENTE = { crypto: .05, europe: .03, usa: .042, or: .036, devises: .001 }, SANS_VOLUME = new Set(['cac', 'spx']); // un indice ne s'échange pas : pas de volume. Les devises non plus : aucune place ne les compte toutes
export const sigma = (id) => SIGMA[id] || 1.5, aVolume = (a) => a.monde !== 'devises' && a.classe !== 'indice' && !SANS_VOLUME.has(a.id);
// « Depuis un mois » part de la dernière clôture connue à la même date, un mois plus tôt. Rend son rang, ou -1 quand la série commence après. Le serveur compte pareil (backend/api/services/depuis.py) : un essai compare les deux.
// i : la bougie d'où l'on regarde, la dernière si l'on ne dit rien.
const RECULS = { m: 1, t: 3, e: 6, a: 12, r: 36, c: 60 };
export function origine(S, k, i = S.n - 1) {
  const der = S.t[i], d = new Date(der), an = d.getUTCFullYear(), mois = d.getUTCMonth() - (RECULS[k] || 0), cible = k === 's' ? der - 7 * JOUR : Date.UTC(an, mois, Math.min(d.getUTCDate(), new Date(Date.UTC(an, mois + 1, 0)).getUTCDate()));
  let g = 0, h = i + 1; while (g < h) { const m = (g + h) >> 1; if (S.t[m] <= cible) g = m + 1; else h = m; } return g - 1;
}
export const parAn = (id) => (actif(id).monde === 'crypto' ? 365 : 252), CINQ_ANS = (id) => parAn(id) * 5;

// L'heure de Paris, un jour donné : une séance ouvre à heure fixe, ici.
const FH = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hour12: false }), decalage = (jour) => garde('@', jour, () => (+FH.format(jour + 432e5) + 12) % 24);
const aParis = (jour, h) => jour + (h - decalage(jour)) * 36e5, plage = (a) => (a.monde === 'crypto' ? null : monde(a.monde).plages[0]); // la crypto change de jour à minuit, en temps universel
export const debutDe = (a, jour) => (plage(a) ? aParis(jour, plage(a)[0]) : jour), finDe = (a, jour) => (plage(a) ? aParis(jour, plage(a)[1]) : jour + JOUR), ouvre = (a, jour) => { const d = new Date(jour).getUTCDay(); return a.monde === 'crypto' || (d > 0 && d < 6 && !(Date.now() - jour < 90 * JOUR && dehors.ferie(a, jour))); };
// la dernière séance commencée depuis plus d'une heure ; chez soi, celle de la dernière bougie reçue
export const derniere = (a) => { if (VRAI_ICI(a.id)) { const S = bougies(a.id); return S.t[S.n - 1]; } let j = Math.floor(Date.now() / JOUR) * JOUR; while (!ouvre(a, j) || Date.now() < debutDe(a, j) + 36e5) j -= JOUR; return j; };
// Dix ans de bougies d'un jour : des humeurs qui changent tous les trois mois, des jours calmes et des jours agités, et un dernier prix qui tombe juste.
const inventees = (cle) => {
  const a = actif(cle), id = cle.replace('~', ''), alea = semer(id, 65), s = sigma(id), n = parAn(id) * 10, bourse = a.monde === 'europe' || a.monde === 'usa', gauss = () => (alea() + alea() + alea() + alea() - 2) * 1.73;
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
  const avant = (x, i) => c[i0] + prix0 - (i0 - i) * p1 + (x - (c[0] + i * brute)) * ample, prix = (x, i) => a.prix * Math.exp(((i < i0 ? avant(x, i) : x + (i >= n - 1 ? 0 : (i - n + 2) * pente)) - l) / 100); return { o: o.map(prix), h: h.map(prix), l: b.map(prix), c: c.map(prix), v: aVolume({ ...a, id }) ? v : null, t, n, clos: Date.now() >= finDe(a, t[n - 1]) };
};
// Chez soi : les jours reçus, et la séance en cours par-dessus, refaite avec ses cinq minutes, le prix du moment et ce que la source dit de cette séance (son plus haut, son volume) : les bougies d'un jour, elles, sont gardées une demi-heure.
function jours(id) {
  const v = vraies.get(id) || {}, S = v.j || v.a || lue(id, 'j'), f = v.f, a = actif(id), r = { o: [...S.o], h: [...S.h], l: [...S.l], c: [...S.c], v: S.v && [...S.v], t: [...S.t], n: S.n };
  if (f) { const de = f.debuts[f.debuts.length - 1], jour = f.jours[f.jours.length - 1]; let k = r.n - 1; if (jour > r.t[k]) { k++; r.o.push(f.o[de]); r.h.push(f.h[de]); r.l.push(f.l[de]); r.c.push(f.c[de]); r.t.push(jour); if (r.v) r.v.push(0); r.n++; for (let i = de; i < f.n && r.v; i++) r.v[k] += f.v ? f.v[i] : 0; } if (jour === r.t[k]) for (let i = de; i < f.n; i++) { r.h[k] = Math.max(r.h[k], f.h[i]); r.l[k] = Math.min(r.l[k], f.l[i]); r.c[k] = f.c[i]; } }
  const vu = a.bougie && a.bougie.jour === a.jour ? a.bougie : null;
  if (a.prix !== null && !a.ancien && a.jour > r.t[r.n - 1]) { for (const x of 'ohlc') r[x].push(vu && x !== 'c' ? vu[x] : a.prix); r.t.push(a.jour); if (r.v) r.v.push(vu ? vu.v : 0); r.n++; } // un prix d'aujourd'hui, et rien d'autre encore : la bougie est un point
  const k = r.n - 1, p = a.prix; if (p !== null && a.jour === r.t[k]) { r.c[k] = p; r.h[k] = Math.max(r.h[k], p, vu ? vu.h : p); r.l[k] = Math.min(r.l[k], p, vu ? vu.l : p); if (vu && r.v) r.v[k] = Math.max(r.v[k], vu.v); } r.clos = dehors.fini(a, r.t[k]); /* complète, volume compris */ return r;
}
export const bougies = (id) => garde(id, 'b', () => posees.get(id) || (VRAI_ICI(id) ? jours(id) : inventees(id)));
// Les mêmes, regroupées par semaine ou par mois : la dernière est encore en train de se former.
function grouper(S, cle) {
  const r = { o: [], h: [], l: [], c: [], v: S.v ? [] : null, t: [], n: 0 }; let k = null;
  for (let i = 0; i < S.n; i++) { const x = cle(S.t[i]); if (x !== k) { k = x; r.o.push(S.o[i]); r.h.push(S.h[i]); r.l.push(S.l[i]); r.c.push(S.c[i]); r.t.push(S.t[i]); if (S.v) r.v.push(S.v[i]); } else { const e = r.c.length - 1; r.h[e] = Math.max(r.h[e], S.h[i]); r.l[e] = Math.min(r.l[e], S.l[i]); r.c[e] = S.c[i]; if (S.v) r.v[e] += S.v[i]; } }
  r.n = r.c.length; return r;
}
export const semaines = (id) => garde(id, 's', () => grouper(bougies(id), (t) => t - ((new Date(t).getUTCDay() + 6) % 7) * JOUR)), mois = (id) => garde(id, 'M', () => grouper(bougies(id), (t) => new Date(t).getUTCFullYear() * 12 + new Date(t).getUTCMonth()));
// Une séance vue de près, cinq minutes par cinq minutes. On tire plusieurs chemins au hasard, de l'ouverture à la clôture, et l'on garde celui qui ressemble le plus à la bougie du jour :
// ni pente cachée, ni mémoire. Tout le reste (dix minutes, une heure) en est un regroupement : le même jour raconte partout la même histoire.
const cloche = (u, m, l) => Math.exp(-(((u - m) / l) ** 2)), pouls = (a, u) => (a.monde === 'europe' || a.monde === 'usa' ? .7 + 1.5 * Math.exp(-u / .07) + .6 * Math.exp(-(1 - u) / .07) : .72 + .85 * cloche(u, .66, .14)); // vive à l'ouverture et à la fin ; la nuit, un marché dort, puis New York le réveille
const fine = (id, i) => garde(id, 'f' + i, () => {
  const a = actif(id), S = bougies(id), de = debutDe(a, S.t[i]), fin = finDe(a, S.t[i]), a1 = i === S.n - 1 ? Math.min(Date.now(), fin) : fin, m = Math.max(4, Math.round((a1 - de) / 3e5)), tout = Math.max(m, Math.round((fin - de) / 3e5)), k = 4, n = m * k, alea = semer(id.replace('~', ''), 300 + i), o = S.o[i], h = S.h[i], l = S.l[i], c = S.c[i], H = Math.max(o, c), L = Math.min(o, c);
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
export const journee = (id, i, pas) => garde(id, `J${i}${pas || ''}`, () => { const S = bougies(id), F = fine(id, i); return regrouper(vide(S), F, pas || pasPour(F, 52), S.v ? S.v[i] : 1); });
// Les vraies, regroupées par l'horloge : une bougie manquante laisse un trou, elle ne décale rien.
function paquets(r, S, de, a, pas, t0 = 0) { const p = pas * 6e4; let k = null; for (let i = de; i < a; i++) { const x = Math.floor((S.t[i] - t0) / p), e = r.c.length - 1; if (x !== k) { k = x; r.o.push(S.o[i]); r.h.push(S.h[i]); r.l.push(S.l[i]); r.c.push(S.c[i]); r.t.push(S.t[i]); if (r.v) r.v.push(S.v[i]); } else { r.h[e] = Math.max(r.h[e], S.h[i]); r.l[e] = Math.min(r.l[e], S.l[i]); r.c[e] = S.c[i]; if (r.v) r.v[e] += S.v[i]; } } r.n = r.c.length; return r; }
const minutes = (S, de, a) => (S.t[a - 1] - S.t[de]) / 6e4 + S.pas, leBon = (m, nb) => PAS.find((p) => m / p <= nb) || 240, coller = (r, id) => { const p = actif(id).prix, k = r.n - 1; r.clos = !dehors.ouvert(actif(id)); /* marché fermé : la dernière bougie est finie */ if (p !== null && !r.clos) { r.c[k] = p; r.h[k] = Math.max(r.h[k], p); r.l[k] = Math.min(r.l[k], p); } else if (p !== null) r.prix = p; /* une Bourse fixe son dernier prix aux enchères, après la dernière bougie : la ligne du prix le suit, la bougie ne change pas */ return r; };
// la dernière séance reçue ; ouverte depuis moins d'une heure, elle garde la dernière heure de la précédente. hier : la bougie où la nouvelle commence ; celles d'avant disent leur jour
function seanceVraie(id) { const S = lue(id, 'f'), d = S.debuts[S.debuts.length - 1], de = S.n - d < 12 ? Math.max(0, d - 12) : d, pas = leBon(minutes(S, d, S.n) + (d - de) * S.pas, 52), r = vide(S); if (de < d) { paquets(r, S, de, d, pas); r.hier = r.n; } return coller(paquets(r, S, d, S.n, pas), id); }
function semaineVraie(id) { const cr = actif(id).monde === 'crypto', S = cr ? lue(id, 'w') : lue(id, 'f'), D = S.debuts.slice(cr ? -7 : -5), long = Math.max(...D.map((d, i) => minutes(S, d, D[i + 1] || S.n))), r = vide(S), pas = Math.max(S.pas, leBon(long, cr ? 9 : 13)); D.forEach((d, i) => paquets(r, S, d, D[i + 1] || S.n, pas)); return coller(r, id); }
export const seance = (id) => garde(id, 'h', () => (VRAI_ICI(id) ? seanceVraie(id) : journee(id, bougies(id).n - 1)));
export const seances = (id) => garde(id, 'H', () => { if (VRAI_ICI(id)) return semaineVraie(id); const S = bougies(id), a = actif(id), r = vide(S), cr = a.monde === 'crypto', k = cr ? 7 : 5, pas = pasPour(fine(id, S.n - 2), cr ? 9 : 13); for (let i = S.n - k; i < S.n; i++) regrouper(r, fine(id, i), pas, S.v ? S.v[i] : 1); return r; });
// fin[i] : la dernière bougie d'une séance terminée. On n'y achète plus, et l'on y referme tout : rien ne passe la nuit.
function serreesVraies(id, b) {
  const S = lue(id, b), r = { ...vide(S), fin: [], debuts: [], jours: S.jours }; r.o = [...S.o]; r.h = [...S.h]; r.l = [...S.l]; r.c = [...S.c]; r.t = S.t; r.v = S.v; r.n = S.n; r.debuts = S.debuts; for (const d of S.debuts.slice(1)) r.fin[d - 1] = true; if (!dehors.ouvert(actif(id))) r.fin[S.n - 1] = true; return coller(r, id);
}
const serrees = (id, b) => garde(id, 'x' + b, () => { if (VRAI_ICI(id)) return serreesVraies(id, b); const S = bougies(id), a = actif(id), r = { ...vide(S), fin: [], debuts: [], jours: [] }, { pas, jours } = VITE[b]; for (let i = S.n - jours; i < S.n; i++) { r.debuts.push(r.n); r.jours.push(S.t[i]); regrouper(r, fine(id, i), pas, S.v ? S.v[i] : 1); if (Date.now() >= finDe(a, S.t[i])) r.fin[r.n - 1] = true; } return r; });
// une heure et quatre heures, pour qui lit un graphique à plusieurs échelles : quatre heures se comptent depuis l'ouverture de la séance, pas depuis minuit
const HEURES = { u: 60, U: 240 }, enHeures = (id, b) => garde(id, 'x' + b, () => { const vrai = VRAI_ICI(id), S = vrai ? lue(id, 'u') : bougies(id), r = { ...vide(S), debuts: [] }; if (vrai) { S.debuts.forEach((d, i) => { r.debuts.push(r.n); paquets(r, S, d, S.debuts[i + 1] || S.n, HEURES[b], S.t[d]); }); return coller(r, id); } for (let i = S.n - 60; i < S.n; i++) { r.debuts.push(r.n); regrouper(r, fine(id, i), HEURES[b], S.v ? S.v[i] : 1); } return r; });
export const suite = (id, b = 'j') => (vite(b) ? serrees(id, b) : HEURES[b] ? enHeures(id, b) : ({ s: semaines, M: mois, h: seance, H: seances }[b] || bougies)(id));
// La même histoire en fil continu, pour la courbe simple : les vrais prix de clôture, et rien d'autre. Dans la visite : quatre points par bougie, un petit chemin au hasard qui reste entre le plus haut et le plus bas.
export const fil = (id, b, n = 0) => garde(id, 'f' + b + n, () => { const S = suite(id, b), d = n ? Math.max(0, S.n - n) : 0; if (VRAI_ICI(id)) { const p = [S.o[d], ...S.c.slice(d)]; return { o: p, h: p, l: p, c: p, v: null, t: [S.t[d], ...S.t.slice(d)], n: p.length, clos: S.clos, hier: S.hier && S.hier - d + 1 }; } const c = [], t = [], alea = semer(id.replace('~', '') + b, 71); for (let i = d; i < S.n; i++) { const o = i > d ? S.c[i - 1] : S.o[i], f = S.c[i], e = S.h[i] - S.l[i], pas = i + 1 < S.n ? S.t[i + 1] - S.t[i] : S.t[i] - S.t[i - 1]; if (i === d) { c.push(o); t.push(S.t[i]); } for (let k = 1; k <= 4; k++) { const u = k / 4; c.push(k === 4 ? f : replie(o + (f - o) * u + (alea() + alea() - 1) * e * .55 * Math.sin(Math.PI * u), S.l[i], S.h[i])); t.push(S.t[i] + (b === 'j' ? 0 : Math.min(pas, 36e5) * u)); } } return { o: c, h: c, l: c, c, v: null, t, n: c.length }; });
export const histoireLongue = (id) => bougies(id).c;

// Les sommets et les creux marquants : une bougie qui domine ses w voisines de chaque côté. De deux sommets qui se suivent, on garde le plus haut. Le serveur a la même règle (_figures.py, pivots).
export function pivots(H, L, w = Math.max(2, Math.min(8, Math.round(H.length / 22)))) {
  const l = [], n = H.length; if (n < 12) return l; const seul = (T, i, f) => { for (let j = i - w; j <= i + w; j++) if (j !== i && !f(T[i], T[j])) return false; return true; };
  for (let i = w; i < n - w; i++) { const haut = seul(H, i, (x, y) => x > y), bas = !haut && seul(L, i, (x, y) => x < y); if (!haut && !bas) continue; const p = { i, prix: haut ? H[i] : L[i], haut }, d = l[l.length - 1]; if (d && d.haut === haut) { if (haut ? p.prix > d.prix : p.prix < d.prix) l[l.length - 1] = p; } else l.push(p); } return l;
}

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
// le lissage de Wilder, amorcé par la moyenne des n premières valeurs ; p commence quand il y a quelque chose
export function wilder(p, n, de = 0) { const r = Array(p.length).fill(null); if (p.length - de < n) return r; let e = 0; for (let i = de; i < de + n; i++) e += p[i]; e /= n; r[de + n - 1] = e; for (let i = de + n; i < p.length; i++) r[i] = e += (p[i] - e) / n; return r; }
/** La force d'une tendance (ADX), et la poussée de chaque côté (DI+, DI−) : trois courbes, alignées sur les bougies. */
export function directions(S, n = 14) {
  const plus = [0], moins = [0], tr = [0]; for (let i = 1; i < S.n; i++) { const u = S.h[i] - S.h[i - 1], d = S.l[i - 1] - S.l[i]; plus.push(u > d && u > 0 ? u : 0); moins.push(d > u && d > 0 ? d : 0); tr.push(Math.max(S.h[i], S.c[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i], S.c[i - 1])); }
  const a = wilder(tr, n, 1), p = wilder(plus, n, 1), m = wilder(moins, n, 1), P = p.map((x, i) => (a[i] ? 100 * x / a[i] : null)), M = m.map((x, i) => (a[i] ? 100 * x / a[i] : null)), dx = [], ou = []; for (let i = 0; i < S.n; i++) { if (P[i] === null || !(P[i] + M[i])) continue; dx.push(100 * Math.abs(P[i] - M[i]) / (P[i] + M[i])); ou.push(i); }
  const x = wilder(dx, n), r = Array(S.n).fill(null); ou.forEach((i, j) => { r[i] = x[j]; }); return { adx: r, plus: P, moins: M };
}
/** Le stochastique lent : où finit le prix entre le plus bas et le plus haut des n dernières bougies, de 0 à 100, lissé sur trois ; puis son signal. */
export function stochastique(S, n = 14) {
  const brut = S.c.map((x, i) => { if (i < n - 1) return null; let h = -Infinity, b = Infinity; for (let j = i - n + 1; j <= i; j++) { if (S.h[j] > h) h = S.h[j]; if (S.l[j] < b) b = S.l[j]; } return h > b ? (x - b) / (h - b) * 100 : 50; }), trois = (l) => l.map((x, i) => (i < 2 || l[i - 2] === null ? null : (x + l[i - 1] + l[i - 2]) / 3)), k = trois(brut); return { k, d: trois(k), brut };
}
// le plus haut et le plus bas des n bougies d'avant, sans compter celle du jour
export function canal(S, n) { const h = Array(S.n).fill(null), b = Array(S.n).fill(null); for (let i = n; i < S.n; i++) { let x = -Infinity, y = Infinity; for (let j = i - n; j < i; j++) { if (S.h[j] > x) x = S.h[j]; if (S.l[j] < y) y = S.l[j]; } h[i] = x; b[i] = y; } return { h, b }; }
export const ind = {
  moyenne: (id, n, b) => garde(id, `m${b}${n}`, () => moyenne(suite(id, b).c, n)), rsi: (id, b) => garde(id, `r${b}`, () => rsi(suite(id, b).c)), amplitude: (id, b) => garde(id, `a${b}`, () => amplitude(suite(id, b))),
  macd: (id, b) => garde(id, `d${b}`, () => macd(suite(id, b).c)), bandes: (id, b) => garde(id, `z${b}`, () => bandes(suite(id, b).c)), canal: (id, n, b) => garde(id, `c${b}${n}`, () => canal(suite(id, b), n)), // le prix moyen du jour, pesé par les volumes : il repart de zéro à chaque séance
  juste: (id, b) => garde(id, `w${b}`, () => { const S = suite(id, b), neuf = new Set(S.debuts), r = []; let p = 0, q = 0; for (let i = 0; i < S.n; i++) { if (neuf.has(i)) p = q = 0; const v = S.v ? S.v[i] : 1, m = (S.h[i] + S.l[i] + S.c[i]) / 3; p += m * v; q += v; r.push(q > 0 ? p / q : m); } return r; }), // la première bougie d'une séance arrive parfois sans volume
  sto: (id, b) => garde(id, `sto${b}`, () => stochastique(suite(id, b))), adx: (id, b) => garde(id, `adx${b}`, () => directions(suite(id, b))),
  // de combien le prix est sous son plus haut, en %
  chute: (id, b) => garde(id, `u${b}`, () => { let h = 0; return suite(id, b).c.map((x) => { h = Math.max(h, x); return (x / h - 1) * 100; }); }), volume: (id, b) => garde(id, `v${b}`, () => { const v = suite(id, b).v; return v && moyenne(v, 20); }),
};
// l'amplitude d'un jour ordinaire, en % du prix
// aux rythmes rapides, on prend la moyenne des cinq dernières séances : une nuit calme ne change pas ce qu'est une bougie ordinaire
export const ordinaire = (id, b = 'j') => garde(id, 'o' + b, () => { const S = suite(id, b), A = ind.amplitude(id, b); if (!vite(b)) return A[S.n - 1] / S.c[S.n - 1] * 100; let s = 0, n = 0; for (let i = S.debuts[Math.max(0, S.debuts.length - 6)]; i < S.debuts[S.debuts.length - 1]; i++) if (A[i]) { s += A[i] / S.c[i]; n++; } return n ? s / n * 100 : A[S.n - 1] / S.c[S.n - 1] * 100; });

// chaque année civile, sur des bougies d'une semaine : où elle commence, où elle finit, et ce qu'elle a rapporté
export const parAnnee = (id) => garde(id, 'A', () => { const S = semaines(id), l = []; for (let i = 0; i < S.n; i++) { const an = new Date(S.t[i]).getUTCFullYear(), x = l[l.length - 1]; if (!x || x.an !== an) l.push({ an, i0: i, i1: i }); else x.i1 = i; } for (const x of l) x.v = (S.c[x.i1] / (x.i0 ? S.c[x.i0 - 1] : S.o[0]) - 1) * 100; return l.filter((x) => x.i1 - x.i0 > 7); });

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
// Ce que coûte un ordre, à l'achat comme à la vente : la table du simulateur (couts.js). Un petit nom (« al », « btc ») n'est pas un symbole : ceux-là se lisent à leur marché.
const petit = (id) => /^~?[a-z]/.test(id);
export const frais = (id) => { if (!petit(id)) return tauxMoyen(id.replace(/^~|@.*$/g, '')); const a = actif(id); return a.monde === 'or' || a.monde === 'devises' || a.unite.includes('pts') ? TAUX_MOYEN_SERRE : TAUX_MOYEN; };
// aux rythmes rapides, on s'arrête avant de s'énerver : trois achats par jour en quelques minutes, un seul dans la journée
export const PARJOUR = { m: 3, q: 1 };
// au-delà, une stratégie n'a pas d'objectif : elle laisse courir, et c'est une autre règle qui la fait sortir
export const SANS = 20;
export const taxe = (id, b) => { if (vite(b)) return 0; const s = id.replace(/^~|@.*$/g, ''); return ['al', 'lvmh', 'oreal'].includes(s) ? TAXE : tauxTaxe(s); }; // la taxe française sur l'achat d'une grande action dont le siège est en France ; elle ne touche pas ce que l'on revend le jour même
// Un achat, du premier jour au dernier : il sort au stop, à l'objectif, sur un signal, ou à la fin du temps donné. Si le prix ouvre au-delà du stop, on sort à l'ouverture : c'est pire, et c'est la vie.
export function essai(S, amp, i, s, sortir) {
  const v = s.sens === 'vente' ? -1 : 1, px = S.c[i], d = amp[i] * s.stop, but = s.but >= SANS ? v * Infinity : px + v * d * s.but; let stop = px - v * d;
  for (let k = i + 1; k < S.n; k++) {
    const o = S.o[k], pire = v > 0 ? S.l[k] : S.h[k], mieux = v > 0 ? S.h[k] : S.l[k];
    if (v * (o - stop) <= 0) return { i1: k, sortie: o, issue: 'stop', stop, d, but }; if (v * (o - but) >= 0) return { i1: k, sortie: o, issue: 'but', stop, d, but };
    if (v * (pire - stop) <= 0) return { i1: k, sortie: stop, issue: s.suit && v * (stop - px) > 0 ? 'suivi' : 'stop', stop, d, but }; if (v * (mieux - but) >= 0) return { i1: k, sortie: but, issue: 'but', stop, d, but };
    if (sortir && sortir(k)) return { i1: k, sortie: S.c[k], issue: 'signal', stop, d, but }; if (S.fin?.[k]) return { i1: k, sortie: S.c[k], issue: 'soir', stop, d, but }; if (k - i >= s.duree) return { i1: k, sortie: S.c[k], issue: 'duree', stop, d, but };
    if (s.suit) stop = v > 0 ? Math.max(stop, S.c[k] - d) : Math.min(stop, S.c[k] + d);
  }
  return { i1: S.n - 1, sortie: S.c[S.n - 1], issue: 'cours', stop, d, but };
}
// le résultat d'un essai, en « fois ce que l'on risquait », frais compris
const enR = (id, S, i, e, v, b) => (v * (e.sortie - S.c[i]) - S.c[i] * (frais(id) + (v > 0 ? taxe(id, b) : 0)) - e.sortie * frais(id)) / e.d, tard = (S, i) => !!S.fin && (S.fin[i] || S.fin[i + 1] || S.fin[i + 2]);
/* s : { conditions, lien, sens, bougie, stop, suit, but, duree, sortie, risque, actifs }. Rend la courbe du compte, celle d'« acheter et garder », et chaque essai. */
// Plusieurs actifs ne cotent pas les mêmes jours (jours fériés, week-end des cryptos) : tout se range sur un calendrier commun, par date. k0 et k1 y sont les places de l'achat et de la vente ; i0 et i1, celles dans la série de l'actif.
function calendrier(L) {
  const S0 = L[0].S; if (L.every((x) => x.S.n === S0.n && x.S.t[0] === S0.t[0] && x.S.t[x.S.n - 1] === S0.t[S0.n - 1] && x.S.t.every((v, i) => v === S0.t[i]))) { for (const x of L) x.k = x.i = null; return S0.t; }
  const de = Math.max(...L.map((x) => x.S.t[0])), T = [...new Set(L.flatMap((x) => x.S.t.filter((v) => v >= de)))].sort((p, q) => p - q), rang = new Map(T.map((v, k) => [v, k]));
  for (const x of L) { x.k = x.S.t.map((v) => rang.get(v) ?? -1); x.i = new Int32Array(T.length); let i = 0; for (let k = 0; k < T.length; k++) { while (i + 1 < x.S.n && x.S.t[i + 1] <= T[k]) i++; x.i[k] = i; } } return T;
}
// gratuit : la même chose sans aucun frais, pour voir ce qu'ils ont coûté.
export function rejouer(s, { actifs = s.actifs, ans, gratuit } = {}) {
  const b = s.bougie || 'j', v = s.sens === 'vente' ? -1 : 1, la = actifs.filter((id) => !(VRAI_ICI(id) && vraies.get(id)?.[vite(b) ? b : 'j'] === null)); for (const id of la.length ? la : actifs) exiger(id, b); // un actif sans aucun cours est mis de côté : les autres se rejouent sans lui
  const L = la.map((id) => { const S = suite(id, b); return { id, S, amp: ind.amplitude(id, b), oui: reunies(s, id), non: s.sortie ? vraie(id, b, s.sortie) : null }; }), T = calendrier(L), n = T.length, K = (x, i) => (x.k ? x.k[i] : i), I = (x, k) => (x.i ? x.i[k] : k), parId = new Map(L.map((x) => [x.id, x]));
  const parSeance = vite(b) ? n / L[0].S.debuts.length : 1, fr = gratuit ? () => 0 : frais, tx = (id) => (gratuit || v < 0 ? 0 : taxe(id, b)), N = b === 's' ? 520 : vite(b) ? n : CINQ_ANS(L[0].id), duree = ans ? Math.round(N * ans / (b === 's' ? 10 : 5)) : N, debut = Math.max(1, n - duree), essais = [], depuis = {};
  for (const x of L) { let i = 0; while (i < x.S.n && K(x, i) < debut) i++; depuis[x.id] = i; for (; i < x.S.n - 1; i++) { if (!x.amp[i] || tard(x.S, i) || !x.oui(i)) continue; const e = essai(x.S, x.amp, i, s, x.non && ((k) => x.non(k))); essais.push({ id: x.id, i0: i, k0: K(x, i), k1: K(x, e.i1), px: x.S.c[i], ...e, r: gratuit ? v * (e.sortie - x.S.c[i]) / e.d : enR(x.id, x.S, i, e, v, b) }); i = e.i1; } }
  essais.sort((p, q) => p.k0 - q.k0 || p.k1 - q.k1);
  if (vite(b)) { const faits = new Map(), jourDe = (e) => { const { debuts, jours } = parId.get(e.id).S; let a = 0, z = debuts.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (debuts[m] <= e.i0) a = m; else z = m - 1; } return jours[a]; }; let g = 0; for (const e of essais) { const j = jourDe(e), x = faits.get(j) || 0; if (x < PARJOUR[b]) { faits.set(j, x + 1); essais[g++] = e; } } essais.length = g; }
  // l'argent, jour après jour : chaque essai risque la même part du compte, sans jamais emprunter
  let cash = 10000, couts = 0, haut = 10000, creux = 0, brides = 0; const ouverts = [], courbe = [], parK = new Map(), place = vite(b) ? 1 / L.length : 1; for (const e of essais) (parK.get(e.k0) || parK.set(e.k0, []).get(e.k0)).push(e); const vaut = (e, px) => e.mise + v * (px - e.px) * e.q;
  for (let k = debut; k < n; k++) {
    for (let j = ouverts.length - 1; j >= 0; j--) { const e = ouverts[j]; if (e.k1 !== k || e.issue === 'cours') continue; const f = e.sortie * e.q * fr(e.id); cash += vaut(e, e.sortie) - f; couts += f; e.euros = v * (e.sortie - e.px) * e.q - f - e.f0; ouverts.splice(j, 1); }
    const tenu = () => ouverts.reduce((t, e) => { const x = parId.get(e.id); return t + vaut(e, x.S.c[I(x, k)]); }, 0);
    for (const e of parK.get(k) || []) { const compte = cash + tenu(); let q = compte * s.risque / 100 / e.d; const t = fr(e.id) + tx(e.id), max = Math.max(0, Math.min(cash, compte * place) / (1 + t)); if (q * e.px > max) { q = max / e.px; brides++; } e.q = q; e.mise = q * e.px; e.f0 = e.mise * t; e.compte = compte; cash -= e.mise + e.f0; couts += e.f0; ouverts.push(e); }
    const total = cash + tenu(); haut = Math.max(haut, total); creux = Math.max(creux, (haut - total) / haut); courbe.push(total);
  }
  for (const e of ouverts) { const x = parId.get(e.id); e.euros = vaut(e, x.S.c[x.S.n - 1]) - e.mise - e.f0; }
  const gardeC = Array.from({ length: n - debut }, (_, k) => 10000 * L.reduce((t, x) => t + x.S.c[I(x, debut + k)] / x.S.c[I(x, debut)] * (1 - fr(x.id) - (gratuit ? 0 : taxe(x.id))), 0) / L.length); let hg = 0, cg = 0; for (const x of gardeC) { hg = Math.max(hg, x); cg = Math.max(cg, (hg - x) / hg); }
  return { essais, courbe, garde: gardeC, debut, depuis, n, t: T.slice(debut), actifs: L.map((x) => x.id), couts, brides, creux: creux * 100, creuxGarde: cg * 100, fin: courbe[courbe.length - 1], finGarde: gardeC[gardeC.length - 1], ...bilan(essais, n - debut, b === 's' ? 52 : parAn(L[0].id) * parSeance), hasard: null };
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
  for (const id of Object.keys(parId)) { const S = suite(id, b), amp = ind.amplitude(id, b), non = s.sortie ? vraie(id, b, s.sortie) : null, l = []; for (let i = r.depuis[id]; i < S.n - 2; i++) { if (!amp[i] || tard(S, i)) continue; const e = essai(S, amp, i, s, non); if (e.issue !== 'cours') l.push(enR(id, S, i, e, v, b)); } parId[id].l = l; }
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
  exiger(id); const S = bougies(id), n = S.n, de = Math.max(0, n - parAn(id) * ans), f = frais(id) + taxe(id), t = [], verse = [], vaut = [], coup = []; let q = 0, mis = 0, mois = -1, fois = 0; for (let i = de; i < n; i++) { const m = new Date(S.t[i]).getUTCMonth(); if (m !== mois) { mois = m; mis += somme; fois++; q += somme * (1 - f) / S.c[i]; } t.push(S.t[i]); verse.push(mis); vaut.push(q * S.c[i]); }
  const q2 = mis * (1 - f) / S.c[de]; for (let i = de; i < n; i++) coup.push(q2 * S.c[i]); let bas = 0, ici = 0, sous = 0, dessous = 0; vaut.forEach((v, i) => { const p = v / verse[i] - 1; if (i > 60 && p < bas) { bas = p; ici = i; } if (v < verse[i]) { sous++; dessous = Math.max(dessous, sous); } else sous = 0; });
  let haut = 0, creux = 0; for (const v of coup) { haut = Math.max(haut, v); creux = Math.max(creux, 1 - v / haut); }
  return { t, verse, vaut, coup, mis, fois, fin: vaut[vaut.length - 1], finCoup: coup[coup.length - 1], bas: bas * 100, ici, sousMois: Math.round(dessous / parAn(id) * 12), creuxCoup: creux * 100 };
}
