// Les dessins des leçons longues : des bougies d'école, ce que la leçon pose dessus, et quelques figures simples (barres, journée, échelle, calcul). Des données, un SVG écrit à la main, rien d'autre.
// Un graphique est tracé à la largeur exacte de sa place, et retracé quand elle change : ses lettres gardent leur taille, du téléphone au grand écran.
// Ses mots cherchent une place libre : jamais l'un sur l'autre, jamais hors du cadre, et sur les bougies en dernier recours.
import { $, $$, borne, calme, esc, poser } from './commun.js';
import { bollinger, ema, macd, rsi, sma } from '../../lib/cours/marche.ts';
import { bilan, deplacer, positionDe } from './figures-position.js';
import { arrivees, echelle, heures, panneau, pousser, rejouer, trier } from './figures-vives.js';

/* ---------- les nombres et les mots ---------- */
const FIN = '\u202f', nb = (v, d = 0) => (Math.abs(v) < .5 / 10 ** d ? 0 : v).toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\s/g, FIN).replace('-', '−');
const dec = (v) => { let d = 0; while (d < 5 && Math.abs(v * 10 ** d - Math.round(v * 10 ** d)) > 1e-6 * 10 ** d) d++; return d; };
const prix = (v) => { const a = Math.abs(v); return nb(v, a >= 1000 ? 0 : a >= 100 ? 1 : a >= 10 ? 2 : a >= 1 ? 4 : 5); };
const n1 = (v) => Math.round(v * 10) / 10; // un dixième de pixel suffit
// la largeur d'un mot, avec la police de la page : on la mesure une fois, en grand
const toile = document.createElement('canvas').getContext('2d'), larges = new Map(); let T = 14, police = 'sans-serif';
const large = (t, gras = 600) => { const k = gras + t; if (!larges.has(k)) { toile.font = `${gras} 100px ${police}`; larges.set(k, toile.measureText(t).width / 100); } return larges.get(k) * T; };
// un mot trop long se coupe en deux, au plus près du milieu
const couper = (t, max, gras = 700) => {
  const w = large(t, gras), l = [{ l: [t], w, p: 0 }], m = t.split(' '), gros = w > max; if (m.length < 2 || w < 5 * T) return l;
  const deux = m.slice(1).map((_, k) => { const a = m.slice(0, k + 1).join(' '), b = m.slice(k + 1).join(' '); return { l: [a, b], w: Math.max(large(a, gras), large(b, gras)), p: gros ? .08 : .3 }; }).sort((a, b) => a.w - b.w)[0]; return [...l, deux];
};
// « Stop 1,0980 : 20 pips » : le prix est déjà écrit au bout de la ligne, sur l'échelle. Le nom suffit, et l'échelle garde les décimales que la leçon a dites.
const sansPrix = (t, p, compter) => {
  for (let d = 5; d >= 0; d--) {
    const q = nb(p, d).replace(/\s/g, '\\s'), r = new RegExp(`(?:(?: à|,| :)? )?${d ? '' : '(?<![\\d,])'}${q}(?![\\d,]*\\d)(?:\\s\\$)?(?:\\s:|,(?=\\s))? ?`).exec(t.replace(/\u202f:/g, ' :')); if (!r) continue; if (compter) return d;
    const u = t.replace(/\u202f:/g, ' :'), a = u.slice(0, r.index).trim(), b = u.slice(r.index + r[0].length).trim(), s = a && b ? `${a}\u00a0: ${b}` : a || b; return s && s[0].toUpperCase() + s.slice(1);
  }
  return compter ? null : t;
};
const decDe = (q) => sansPrix(q.label || '', q.prix, true) ?? (Math.abs(q.prix) < 10 ? Math.min(4, dec(q.prix)) : dec(q.prix));

/* ---------- le dessin, trait par trait ---------- */
const ligne = (d, c) => (d ? `<path class="${c}" d="${d}"/>` : ''), droite = (x0, y0, x1, y1, c) => ligne(`M${n1(x0)} ${n1(y0)}L${n1(x1)} ${n1(y1)}`, c);
const bloc = (x, y, w, h, c, r = 0) => `<rect class="${c}" x="${n1(x)}" y="${n1(y)}" width="${n1(Math.max(0, w))}" height="${n1(Math.max(0, h))}"${r ? ` rx="${r}"` : ''}/>`;
const mot = (x, y, t, c = '', ancre = '') => `<text x="${n1(x)}" y="${n1(y)}"${c ? ` class="${c}"` : ''}${ancre ? ` text-anchor="${ancre}"` : ''}>${esc(t)}</text>`;
const croise = (a, b, j, v = j) => a.x < b.x + b.w + j && a.x + a.w > b.x - j && a.y < b.y + b.h + v && a.y + a.h > b.y - v;

/* ---------- les données ---------- */
const lire = ({ dec: k, d, v }) => { const l = [], u = 10 ** k; let c = 0; for (let i = 0; i < d.length; i += 4) { const o = c + d[i], f = o + d[i + 1]; l.push({ o: o / u, h: (Math.max(o, f) + d[i + 2]) / u, l: (Math.min(o, f) - d[i + 3]) / u, c: f / u, v: v?.[i / 4] }); c = f; } return l; };
// les indicateurs d'un cours, calculés une fois pour toutes ses étapes
const faits = new WeakMap(), calcul = (S, cle, f) => { if (!faits.has(S)) faits.set(S, {}); return faits.get(S)[cle] ||= f(S.map((b) => b.c)); };
function preparer(v, cours) {
  const S = v.s === undefined ? null : v.n ? cours[v.s].slice(0, v.n) : cours[v.s], F = (v.moyennes || []).map((m, k) => ({ v: calcul(S, (m.type || 'sma') + m.n, (x) => (m.type === 'ema' ? ema : sma)(x, m.n)), c: m.c || 'urge'[k], nom: m.label || `Moyenne ${m.n}` })), { n = 20, k = 2 } = v.bollinger || {};
  const B = v.bollinger && calcul(S, `bol${n}-${k}`, (x) => bollinger(x, n, k)); if (B) F.push({ v: B.milieu, c: 'u', nom: `Moyenne ${n}`, tirets: 1, fin: 1 });
  F.push(...(v.courbes || [])); return { ...v, S, F, B, n: v.n || (S ? S.length : v.colonnes ? v.colonnes.length : Math.max(1, ...F.map((f) => f.v.length))) };
}
// l'échelle couvre tout ce que la figure montrera, étape après étape : rien ne saute quand le temps avance
function etendue(vues) {
  let lo = Infinity, hi = -Infinity; const voir = (x) => { if (x === null || x === undefined) return; if (x < lo) lo = x; if (x > hi) hi = x; };
  for (const v of vues) {
    if (v.y?.de !== undefined && v.y?.a !== undefined) return [v.y.de, v.y.a]; voir(v.y?.de); voir(v.y?.a);
    for (const b of v.S || []) if (v.type === 'ligne') voir(b.c); else { voir(b.l); voir(b.h); }
    for (const f of [...v.F.map((x) => x.v), ...(v.B ? [v.B.haut, v.B.bas] : [])]) f.forEach(voir);
    for (const q of v.niveaux || []) { voir(q.prix - (q.zone || 0) / 2); voir(q.prix + (q.zone || 0) / 2); } for (const z of v.zones || []) { voir(z.p0); voir(z.p1); } for (const c of v.cotes || []) { voir(c.p0); voir(c.p1); }
    for (const c of v.colonnes || []) { voir(0); [c.v].flat().forEach(voir); }
  }
  if (!(hi > lo)) { lo -= 1; hi += 1; } const m = (hi - lo) * .03; return vues[0].colonnes ? [lo && lo - m, hi && hi + m] : [lo - m, hi + m];
}
const graduer = (lo, hi, n) => { const brut = (hi - lo) / n, p = 10 ** Math.floor(Math.log10(brut)), pas = [1, 2, 2.5, 5, 10].map((k) => k * p).find((k) => k >= brut * .999), l = []; for (let k = Math.ceil(lo / pas - 1e-9); k * pas <= hi + pas * 1e-9; k++) l.push(k * pas); return [l, dec(pas)]; };
const DUREES = { minute: 'd’une minute', heure: 'd’une heure', jour: 'd’un jour', semaine: 'd’une semaine', mois: 'd’un mois', 'demi-heure': 'd’une demi-heure', 'quart d’heure': 'd’un quart d’heure' };
const bougiesDe = (v) => (v.unite ? (v.type === 'ligne' ? `Cours d’exemple, un point par ${v.unite}` : `Cours d’exemple, bougies ${DUREES[v.unite] || 'de ' + v.unite}`) : 'Cours d’exemple');

const etage = (P, petit) => (P.includes('volume') ? (petit ? 58 : 70) : petit ? 88 : 112) + T * 1.5; // un étage sous les prix : le RSI et le MACD se lisent, le volume se devine

/* ---------- la place des mots ---------- */
// Chacun propose des places, de la meilleure à la moins bonne : on garde celle qui gêne le moins, puis on repasse, maintenant que les autres sont posés.
function placer(mots, { L, H, durs, gene, avant }) {
  const fil = (m, r) => { if (!r.fil || !m.de) return null; const [x, y] = m.de, a = borne(x, r.x + 3, r.x + r.w - 3), b = r.y > y ? r.y : r.y + r.h; return { x: Math.min(x, a), w: Math.abs(x - a), y: Math.min(y, b), h: Math.abs(b - y) }; };
  const pris = [], cout = (k, r) => {
    let p = r.p + gene(r); const a = avant.get(mots[k].cle); if (a && Math.abs(a.x - r.x) < 3 && Math.abs(a.y - r.y) < 3) p -= .3; // d'une étape à l'autre, un mot reste où il est
    if (r.x < .5 || r.x + r.w > L + .5 || r.y < 0 || r.y + r.h > H) p += 90; for (const d of durs) if (croise(r, d, 2)) p += 40; const f = fil(mots[k], r); pris.forEach((q, j) => { if (j === k) return; const g = fil(mots[j], q); if (croise(r, q, 4, 2)) p += 60; if (f && croise(f, q, 2)) p += 8; if (g && croise(g, r, 2)) p += 8; }); return p;
  };
  for (let tour = 0; tour < 3; tour++) mots.forEach((m, k) => { let mieux = null, bas = Infinity; for (const r of m.places) { const p = cout(k, r); if (p < bas) { bas = p; mieux = r; } } pris[k] = mieux; });
  return pris;
}
// ce qu'un mot cache d'une courbe ou d'une ligne
const barrer = (r, L) => { let p = 0; const s = r.serre || 0; for (const f of L) { let k = 0; for (let x = Math.max(0, r.x); x <= r.x + r.w; x += 5) { const y = f(x); if (y !== null && y > r.y - 1 + s && y < r.y + r.h + 1 - s) k++; } if (k) p += .3 + k * 12 / r.w; } return p; };
const HL = () => T * 1.22; // la hauteur d'une ligne de texte
// les places d'un mot, dans les deux coupes possibles (une ligne, deux lignes) : ou(l, h) rend [x, y, gêne, relié]
const places = (t, max, ou, gras) => couper(t, max, gras).flatMap((c) => ou(c.w, c.l.length * HL()).map(([x, y, p, fil, serre]) => ({ x, y, w: c.w, h: c.l.length * HL(), l: c.l, p: p + c.p, fil, serre })));
// autour d'un point : au-dessus ou en dessous d'abord, puis à côté, puis plus loin, relié par un fil
const autour = (x, y, r, sens, L) => (w, h) => {
  const l = [], poseX = (k) => borne(x - w / 2 + k * w, 1, Math.max(1, L - w - 1));
  for (const [s, p] of [[sens, 0], [-sens, .4]]) for (const [d, q] of [[0, 0], [6, .08], [14, .3], [30, .42], [50, .56], [74, .72], [100, .9]]) for (const k of [0, -.24, .24, -.42, .42]) l.push([poseX(k), s < 0 ? y - r - d - h : y + r + d, p + q + Math.abs(k) * .25, d > 8]);
  for (const s of [1, -1]) for (const [k, q] of [[-.5, .16], [-1, .24], [0, .24]]) l.push([s > 0 ? x + r + 3 : x - r - 3 - w, y + k * h, q + .06, false]); return l;
};

/* ---------- le graphique : des bougies, des courbes ou des colonnes, et ce que l'on pose dessus ---------- */
let fenetres = 0;
function graphe(v, { W, H, E, avant, petit }) {
  const { S, F, B, n } = v, K = v.colonnes, P = v.panneaux || [], fin = Math.min(n - 1, v.jusqua ?? n - 1), u = v.y?.u || '', niv = v.niveaux || [], [lo, hi] = E, sol = [], fond = [], prixs = [], traits = [], ciel = [], mots = [], durs = [], fils = [], R = [];
  // l'échelle des prix, à droite : quelques repères, et chaque niveau dans sa pastille
  const HE = etage(P, petit), HP = H - P.length * HE, [marches, d0] = v.nu ? [[], 0] : graduer(lo, hi, HP > 250 ? 4 : HP > 170 ? 3 : 2), devise = hi < 10 && (S || v.y?.d > 3) ? 4 : 0, dA = Math.max(d0, devise), pastilles = v.nu ? [] : niv.filter((q) => !q.doux).map((q) => ({ p: q.prix, t: nb(q.prix, Math.max(dA, decDe(q))) + u, c: q.c || 'e', tire: q.tire })), prise = niv.some((q) => q.tire) ? 13 : 0; // un cours de devise garde ses quatre décimales
  const A = v.nu ? 0 : Math.ceil(Math.max(0, ...marches.map((m) => large(nb(m, dA) + u, 500)), ...pastilles.map((q) => large(q.t, 700)))) + 17 + prise, L = W - A;
  // l'air, en haut et en bas, est pour les mots ; le pied, pour les noms sous l'axe
  const air = v.marques || v.notes || v.zones || v.cotes || niv.length || v.traits || K ? T * 1.65 : T * .7, noms = v.x || (K ? K.map((c, i) => [i, c.n]).filter((x) => x[1]) : []);
  const bout = F.some((f) => f.bout) ? Math.max(...F.filter((f) => f.bout).map((f) => large(f.bout, 700))) + 12 : 0, nu = !S && !K, slot = nu ? (L - 8 - bout) / Math.max(1, n - 1) : Math.min((L - bout) / n, v.gros || (n < 7 ? 100 : 1e9)), x0 = nu ? 4 : (L - bout - slot * n) / 2, X = (i) => (nu ? x0 + i * slot : x0 + (i + .5) * slot);
  const place = Math.max(slot, L / Math.max(1, noms.length)) - 8, coupes = noms.map(([i, t]) => { const l = couper(t, place, 500); return [i, l[0].w <= place ? l[0] : l[l.length - 1]]; }), pied = noms.length ? Math.max(...coupes.map(([, c]) => c.l.length)) * HL() + 7 : 0, haut = air, bas = HP - pied - (K && lo === 0 ? 1 : air), Y = (p) => haut + (hi - p) / (hi - lo) * (bas - haut);
  for (const m of marches) sol.push(droite(0, Y(m), L, Y(m), 'fl-grille'));
  // ce que l'on ne montre pas encore
  const xf = X(fin) + (nu ? 0 : slot / 2); if (fin < n - 1) { sol.push(bloc(xf, 0, L - xf, H - pied, 'fl-suite', 12)); const w = large('la suite', 500); if (L - xf > w + 14) { const x = (xf + L) / 2; ciel.push(mot(x, T * 1.25, 'la suite', 'c-g', 'middle')); durs.push({ x: x - w / 2, y: 0, w, h: T * 1.5 }); } }
  for (const z of v.zones || []) {
    const c = z.c || 'u', a = Math.max(0, X(z.i0) - slot / 2), b = Math.min(L, X(z.i1) + slot / 2), y0 = Y(Math.max(z.p0, z.p1)), y1 = Y(Math.min(z.p0, z.p1)); fond.push(bloc(a, y0, b - a, y1 - y0, `fl-zone c-${c}`, 5)); if (!z.label) continue;
    mots.push({ c, cle: z.label, places: places(z.label, Math.max(b - a, 120), (w, h) => [[a, y0 - 3 - h, 0], [(a + b - w) / 2, y0 - 3 - h, .05], [b - w, y0 - 3 - h, .1], [borne(a, 1, L - w - 1), y0 - 3 - h, .12], [borne(b - w, 1, L - w - 1), y0 - 3 - h, .14], [a, y1 + 3, .2], [borne((a + b - w) / 2, 1, L - w - 1), y1 + 3, .22], [a + 6, y0 + 3, .26], [a + 6, y1 - 3 - h, .3], [(a + b - w) / 2, (y0 + y1 - h) / 2, .3]]) });
  }
  if (B) { const nappe = []; for (let i = 0; i <= fin; i++) if (B.haut[i] !== null) nappe.push(i); const tour = (s, l) => l.map((i) => `${n1(X(i))} ${n1(Y(s[i]))}`).join('L'); if (nappe.length) { fond.push(`<path class="fl-zone c-u" d="M${tour(B.haut, nappe)}L${tour(B.bas, [...nappe].reverse())}Z"/>`); for (const s of [B.haut, B.bas]) { prixs.push(ligne('M' + tour(s, nappe), 'fl-courbe c-u mince')); fils.push(suivre(s)); } } }
  if (v.entre) { const [f, g] = v.entre.map((k) => F[k].v), t = (s, r) => (r ? [...s].reverse() : s).map((y, i) => `${n1(X(r ? s.length - 1 - i : i))} ${n1(Y(y))}`).join('L'); fond.push(`<path class="fl-zone c-${v.entreC || 'r'}" d="M${t(f)}L${t(g, 1)}Z"/>`); }
  function suivre(s, ech = Y) { return (x) => { const i = nu ? (x - x0) / slot : (x - x0) / slot - .5, a = Math.floor(i), y0 = s[a], y1 = s[a + 1]; return i < 0 || a >= fin || y0 == null || y1 == null ? null : ech(y0 + (y1 - y0) * (i - a)); }; }
  // les niveaux, sous le prix
  for (const q of niv) { const c = q.c || 'e', y = Y(q.prix); if (q.zone) fond.push(bloc(0, Y(q.prix + q.zone / 2), L, Y(q.prix - q.zone / 2) - Y(q.prix + q.zone / 2), `fl-zone c-${c}`)); fond.push(droite(0, y, L, y, `fl-niveau c-${c}${q.pointille === false ? ' plein' : ''}`)); fils.push(() => y); }
  // le prix : des bougies, ou une courbe quand elles seraient trop fines
  const trait = S && (v.type === 'ligne' || slot < 1.75), lc = borne(slot * .64, 1.1, v.gros ? v.gros * .56 : 26);
  if (S && trait) { const c = S.map((b) => b.c); prixs.push(ligne(tracer(c), `fl-courbe c-e${n > 150 ? ' prix' : ''}`)); fils.push(suivre(c)); }
  else if (S) {
    for (const i of (v.surligne || []).filter((i) => i <= fin)) { const w = Math.max(slot, 12); fond.push(bloc(X(i) - w / 2, Y(S[i].h) - 7, w, Y(S[i].l) - Y(S[i].h) + 14, 'fl-marque', 5)); R.push({ x: X(i) - w / 2, w, y: Y(S[i].h) - 8, b: Y(S[i].l) + 8 }); }
    const d = ['', '']; for (let i = 0; i <= fin; i++) { const b = S[i]; R.push({ x: X(i) - slot / 2, w: slot, y: Y(b.h), b: Y(b.l) }); if (!v.vivant || i < fin) d[b.c >= b.o ? 0 : 1] += uneBougie(b, i); }
    d.forEach((x, k) => prixs.push(ligne(x, `fl-bougie ${'hb'[k]}${slot < 5 ? ' fine' : ''}`))); if (v.vivant) prixs.push(ligne(uneBougie(S[fin], fin), `fl-bougie vive ${S[fin].c >= S[fin].o ? 'h' : 'b'}`));
  }
  function uneBougie(b, i) { const x = X(i), a = Y(Math.max(b.o, b.c)), z = Y(Math.min(b.o, b.c)); return `M${n1(x)} ${n1(Y(b.h))}V${n1(a)}M${n1(x)} ${n1(z)}V${n1(Y(b.l))}M${n1(x - lc / 2)} ${n1(a)}h${n1(lc)}v${n1(Math.max(1, z - a))}h${n1(-lc)}z`; }
  function tracer(s) { let d = '', leve = true; for (let i = 0; i <= Math.min(fin, s.length - 1); i++) { if (s[i] === null || s[i] === undefined) { leve = true; continue; } d += `${leve ? 'M' : 'L'}${n1(X(i))} ${n1(Y(s[i]))}`; leve = false; } return d; }
  // des colonnes, posées sur zéro, le bout arrondi du côté de la valeur
  (K || []).forEach((c, i) => {
    const [a, b] = Array.isArray(c.v) ? c.v : [0, c.v], y0 = Y(a), y1 = Y(b), w = Math.min(slot * .68, 54), x = X(i) - w / 2, s = Math.sign(y1 - y0) || -1, r = Math.min(4, Math.abs(y1 - y0)); prixs.push(ligne(`M${n1(x)} ${n1(y0)}V${n1(y1 - s * r)}Q${n1(x)} ${n1(y1)} ${n1(x + r)} ${n1(y1)}H${n1(x + w - r)}Q${n1(x + w)} ${n1(y1)} ${n1(x + w)} ${n1(y1 - s * r)}V${n1(y0)}Z`, `fl-colonne c-${c.c || 'u'}${c.pale ? ' pale' : ''}" data-y="${n1(y0)}`)); R.push({ x, w, y: Math.min(y0, y1), b: Math.max(y0, y1) });
    if (c.d) { const g = large(c.d, 700); const yt = s < 0 ? y1 - 6 : y1 + T + 1; ciel.push(mot(X(i), yt, c.d, 'fort', 'middle')); durs.push({ x: X(i) - g / 2, y: yt - T, w: g, h: T * 1.2 }); }
  });
  if (K) sol.push(droite(0, Y(0), L, Y(0), 'fl-zero'));
  // les noms sous l'axe : tous s'ils tiennent, sinon un sur deux, ou un sur trois. L'axe reste régulier.
  const sous = coupes.map(([i, c]) => ({ c, x: borne(X(i), c.w / 2 + 2, W - c.w / 2 - 2) })), tient = (s) => sous.filter((_, k) => k % s === 0).every((q, k, l) => !k || q.x - q.c.w / 2 >= l[k - 1].x + l[k - 1].c.w / 2 + 8); let un = 1; if (v.x) while (un < sous.length && !tient(un)) un++;
  sous.forEach((q, j) => { if (j % un === 0) q.c.l.forEach((t, k) => ciel.push(mot(q.x, HP - pied + 5 + T + k * HL(), t, 'c-g', 'middle'))); });
  for (const f of F) { prixs.push(ligne(tracer(f.v), `fl-courbe c-${f.c || 'u'}${f.tirets ? ' tirets' : ''}${f.fin ? ' mince' : ''}${f.pale ? ' pale' : ''}`)); fils.push(suivre(f.v)); if (f.points) f.v.forEach((y, i) => { if (i <= fin && y !== null) { prixs.push(`<circle class="fl-point c-${f.c || 'u'}" cx="${n1(X(i))}" cy="${n1(Y(y))}" r="5"/>`); durs.push({ x: X(i) - 5, y: Y(y) - 5, w: 10, h: 10 }); } }); }
  // le nom d'une courbe, à son bout. Deux bouts proches : les noms s'écartent.
  const bouts = F.filter((f) => f.bout).map((f) => { const i = Math.min(fin, f.v.length - 1); return { f, x: X(i), y: Y(f.v[i]) }; }).sort((a, b) => a.y - b.y); bouts.forEach((q, k) => { q.z = Math.max(q.y, k ? bouts[k - 1].z + HL() : T * .6); }); for (let k = bouts.length - 1, m = HP - pied - T * .5; k >= 0; k--) { bouts[k].z = Math.min(bouts[k].z, m); m = bouts[k].z - HL(); }
  for (const q of bouts) { ciel.push(`<circle class="fl-point c-${q.f.c || 'u'}" cx="${n1(q.x)}" cy="${n1(q.y)}" r="4.5"/>`, mot(q.x + 10, q.z + T * .35, q.f.bout, 'fort')); durs.push({ x: q.x, y: q.z - T * .6, w: large(q.f.bout, 700) + 10, h: HL() }); }
  for (const t of v.traits || []) {
    const [i0, p0] = t.de, [i1, p1] = t.a, m = (p1 - p0) / (i1 - i0 || 1), i2 = Math.min(t.prolonger ? n - 1 : i1, m ? i0 + ((m > 0 ? hi : lo) - p0) / m : n), c = t.c || 'e', f = (x) => (x < X(i0) || x > X(i2) ? null : Y(p0 + m * ((x - X(i0)) / slot))); traits.push(droite(X(i0), Y(p0), X(i2), Y(p0 + m * (i2 - i0)), `fl-trait c-${c}${t.pointille ? ' tirets' : ''}`)); fils.push(f); if (!t.label) continue;
    mots.push({ c, cle: t.label, places: places(t.label, Math.min(230, L * .6), (w, h) => [1, .85, .7, .55, .4, .25, .1, 0].flatMap((q, k) => { const x = X(i0) + (X(i2) - X(i0)) * q, y = Y(p0 + m * ((x - X(i0)) / slot)); return [0, -.5, .5].flatMap((e) => { const g = borne(x - w / 2 + e * w, 1, L - w - 1), pentes = [f(borne(g, X(i0), X(i2))) ?? y, f(borne(g + w, X(i0), X(i2))) ?? y]; return [[g, Math.min(...pentes) - 6 - h, k * .04 + Math.abs(e) * .1], [g, Math.max(...pentes) + 6, k * .04 + .1 + Math.abs(e) * .1]]; }); })) });
  }
  // un mot ne passe pas derrière la ligne d'un autre niveau : on l'y croirait chez lui
  const chezLui = (y, h, p, sauf) => (q) => (niv.some((o) => o !== sauf && (Y(o.prix) - y) * (Y(o.prix) - q[1] - h / 2) < 0) ? [q[0], q[1], q[2] + p, ...q.slice(3)] : q);
  for (const m of (v.marques || []).filter((m) => m.i <= fin)) {
    const b = S?.[m.i], p = m.prix ?? (trait || !b ? b?.c ?? F[0].v[m.i] : m.type === 'vente' ? b.h : b.l), x = X(m.i), y = Y(p), k = petit ? .9 : 1, c = { achat: 'h', vente: 'b', croix: 'b' }[m.type] || 'e';
    ciel.push(m.type === 'achat' ? ligne(`M${n1(x)} ${n1(y + 5)}l${7 * k} ${11 * k}h${-14 * k}z`, 'fl-fleche c-h') : m.type === 'vente' ? ligne(`M${n1(x)} ${n1(y - 5)}l${7 * k} ${-11 * k}h${-14 * k}z`, 'fl-fleche c-b') : m.type === 'croix' ? ligne(`M${n1(x - 6)} ${n1(y - 6)}l12 12M${n1(x + 6)} ${n1(y - 6)}l-12 12`, 'fl-croix c-b') : `<circle class="fl-point c-e" cx="${n1(x)}" cy="${n1(y)}" r="5.5"/>`);
    const s = m.type === 'vente' ? -1 : m.type === 'achat' ? 1 : m.prix !== undefined && b && m.prix >= (b.h + b.l) / 2 ? -1 : 1, dy = m.type === 'achat' ? y + 5 : m.type === 'vente' ? y - 5 - 11 * k : y - 6; durs.push({ x: x - 7, y: dy, w: 14, h: 12 });
    if (m.label) mots.push({ c, cle: m.label + m.i, de: [x, y], places: places(m.label, Math.min(200, L * .55), (w, h) => autour(x, m.type === 'achat' ? y + 11 : m.type === 'vente' ? y - 11 : y, 10, s, L)(w, h).map(chezLui(y, h, .8))) });
  }
  for (const o of (v.notes || []).filter((o) => o.i <= fin)) mots.push({ c: o.c || 'e', cle: o.texte + o.i, de: [X(o.i), Y(o.prix)], places: places(o.texte, Math.min(210, L * .6), o.cote ? (w, h) => { const d = lc / 2 + 12, x = o.cote === 'g' ? X(o.i) - d - w : X(o.i) + d; return [[x, Y(o.prix) - h / 2, 0], [x, Y(o.prix) - h * .9, .2], [x, Y(o.prix) - h * .1, .2]]; } : autour(X(o.i), Y(o.prix), 5, o.dessous ? 1 : -1, L)) });
  // une cote : la distance entre deux prix, comme sur un plan. Son mot glisse le long du trait, pour ne pas tomber sur un niveau.
  for (const c of v.cotes || []) {
    const s = c.cote === 'g' ? -1 : 1, x = X(c.i) + s * (lc / 2 + 12 + (c.loin || 0)), a = Y(c.p0), b = Y(c.p1), d = Math.abs(b - a); ciel.push(ligne(`M${n1(x - s * 5)} ${n1(a)}h${s * 5}V${n1(b)}h${-s * 5}`, `fl-cote c-${c.c || 'e'}`)); durs.push({ x: x - 4, y: Math.min(a, b), w: 8, h: d });
    mots.push({ c: c.c || 'e', cle: c.dit + c.i, places: places(c.dit, 1e4, (w, h) => [...[0, -.1, .1, -.2, .2, -.3, .3, -.42, .42].flatMap((k) => [s, -s].map((z) => [z > 0 ? x + 8 : x - 8 - w, (a + b) / 2 + k * d - h / 2, Math.abs(k) * .3 + (z === s ? 0 : .4)])), [borne(x - w / 2, 1, L - w - 1), Math.max(a, b) + 4, .3], [borne(x - w / 2, 1, L - w - 1), Math.min(a, b) - 4 - h, .4]]) });
  }
  for (const q of niv) { const t = q.label && (v.nu || q.doux ? q.label : sansPrix(q.label, q.prix)), y = Y(q.prix); if ((v.marques || []).some((m) => m.label === t && m.i <= fin)) continue; const z = q.zone ? Math.abs(Y(q.prix + q.zone / 2) - y) : 0, ne = (v.marques || []).find((m) => !m.label && m.prix === q.prix && m.i <= fin); if (t) mots.push({ c: q.c || 'e', cle: q.label, de: ne && [X(ne.i), y], places: places(t, Math.min(260, L * .72), (w, h) => (ne ? autour(X(ne.i), y, 10, -1, L)(w, h).map(([a, b, p, f]) => [a, b, p + .5, f]).map(chezLui(y, h, .8, q)) : []).concat(Array.from({ length: 18 }, (_, k) => k).flatMap((k) => { const x = 2 + (L - w - 4) * k / 17; return [[x, y - z - 4 - h, k * .02], [x, y + z + 4, k * .02 + .1], [x, y - z - 1 - h, k * .02 + .5, false, 2], [x, y + z + 1, k * .02 + .6, false, 2], [x, y - z - 11 - h, k * .02 + .3], [x, y + z + 11, k * .02 + .4]].map(chezLui(y, h, 1.2, q)); })), 700) }); }

  // un mot sur les bougies se lit mal, sur une ligne un peu moins bien
  const gene = (r) => {
    let p = 0, c = 0; for (const b of R) if (b.x + b.w > r.x - 1 && b.x < r.x + r.w + 1) { const d = Math.min(r.y + r.h, b.b) - Math.max(r.y, b.y); if (d > 0) c += Math.min(1, d / r.h + .15) * b.w; } if (c) p += .3 + c / r.w * 4;
    return p + barrer(r, fils);
  };
  mots.sort((a, b) => (b.de ? 1 : 0) - (a.de ? 1 : 0)); // ce qui tient à un point se place d'abord : le reste a plus de choix
  const lieux = placer(mots, { L, H: HP - pied, durs, gene, avant }); avant.clear();
  mots.forEach((m, k) => {
    const r = lieux[k]; avant.set(m.cle, r); if (r.fil && m.de) { const [x, y] = m.de, dessous = r.y > y, a = borne(x, r.x + 3, r.x + r.w - 3); ciel.push(droite(x, y + (dessous ? 9 : -9), a, dessous ? r.y - 1 : r.y + r.h + 1, 'fl-fil')); }
    ciel.push(`<text class="fl-mot c-${m.c}" text-anchor="middle">${r.l.map((t, j) => `<tspan x="${n1(r.x + r.w / 2)}" y="${n1(r.y + T * .94 + j * HL())}">${esc(t)}</tspan>`).join('')}</text>`);
  });
  // l'axe, à la fin : deux pastilles proches s'écartent, un repère s'efface devant elles
  const hp = T + 9, axe = []; pastilles.forEach((q) => { q.y = q.z = Y(q.p); }); pastilles.sort((a, b) => a.y - b.y).forEach((q, k) => { if (k) q.z = Math.max(q.z, pastilles[k - 1].z + hp + 1); }); for (let k = pastilles.length - 1, m = HP - hp / 2; k >= 0; k--) { pastilles[k].z = Math.min(pastilles[k].z, m); m = pastilles[k].z - hp - 1; }
  for (const m of marches) if (!pastilles.some((q) => Math.abs(q.z - Y(m)) < (hp + T) / 2) && Y(m) < HP - pied) axe.push(mot(L + 9, Y(m) + T * .35, nb(m, dA) + u, 'c-g'));
  for (const q of pastilles) { if (Math.abs(q.z - q.y) > 1) axe.push(droite(L, q.y, L + 5, q.z, `fl-cote c-${q.c}`)); axe.push(bloc(L + 3, q.z - hp / 2, A - 3, hp, `fl-pastille c-${q.c}`, 6), mot(L + 9 + (q.tire ? prise : 0), q.z + T * .35, q.t, 'fl-pastille-t')); }

  // les étages du dessous partagent l'axe du temps
  P.forEach((q, k) => {
    const y0 = HP + k * HE, h0 = y0 + T * 1.55, h1 = y0 + HE - 6, max = q === 'rsi' ? 100 : q === 'volume' ? Math.max(...S.map((b) => b.v)) : 0; sol.push(droite(0, y0 + 3, W, y0 + 3, 'fl-zero')); const titre = (x, t, c) => { if (c) ciel.push(droite(x, y0 + T * 1.1 - 4, x + 16, y0 + T * 1.1 - 4, `fl-courbe c-${c}`)); ciel.push(mot(x + (c ? 21 : 0), y0 + T * 1.1, t, 'fort')); return x + (c ? 21 : 0) + large(t, 700) + 18; };
    if (q === 'rsi') {
      const r = calcul(S, 'rsi', (x) => rsi(x)), y = (p) => h1 - p / 100 * (h1 - h0), s = v.rsiSeuils || [30, 70]; titre(0, `RSI (14)${r[fin] === null ? '' : `\u00a0: ${nb(r[fin], 1)}`}`); sol.push(bloc(0, y(100), L, y(Math.max(...s)) - y(100), 'fl-zone c-r'), bloc(0, y(Math.min(...s)), L, y(0) - y(Math.min(...s)), 'fl-zone c-r'));
      for (const p of s) { sol.push(droite(0, y(p), L, y(p), 'fl-niveau c-r')); axe.push(mot(L + 9, y(p) + T * .35, String(p), 'c-r')); } prixs.push(ligne(d1(r, y), 'fl-courbe c-u'));
      const l = (v.rsiPoints || []).filter((i) => i <= fin), sous = l.length > 1 && r[l[1]] < r[l[0]]; if (l.length > 1 && !v.rsiSeuls) ciel.push(droite(X(l[0]), y(r[l[0]]), X(l[1]), y(r[l[1]]), `fl-trait c-${sous ? 'b' : 'h'}`));
      // le nombre de chaque point, là où il ne cache ni la courbe ni les seuils
      const [bas, haut] = [Math.min(...s), Math.max(...s)], x1 = X(l[0]), x2 = X(l[1]), ds = r.map((q) => (q === null ? null : y(q))), L1 = [suivre(r, y), ...s.map((q) => () => y(q)), (x) => (l.length < 2 || v.rsiSeuls || x < x1 || x > x2 ? null : ds[l[0]] + (ds[l[1]] - ds[l[0]]) * (x - x1) / (x2 - x1))];
      const nombres = l.map((i) => { const t = nb(r[i], 1), w = large(t, 700), h = T * .76, z = ds[i], x = X(i); return { cle: i, places: [...[z + 9, y(haut) + 5, z - 9 - h, y(bas) - 5 - h].flatMap((b, k) => [-.5, -.8, -.2, -1, 0].map((e) => [x + e * w, b, k * .1 + Math.abs(e + .5) * .1])), ...[1, -1].flatMap((s) => [z + 1, z - h / 2, z - 1 - h].map((b) => [s > 0 ? x + 10 : x - 10 - w, b, .25]))].map(([a, b, p]) => ({ x: borne(a, 1, L - w - 1), y: b, w, h, l: [t], p })) }; }); // la boîte serre les chiffres : ils n'ont pas de jambage
      placer(nombres, { L, H: h1 + 4, durs: [{ x: 0, y: y0, w: L * .45, h: T * 1.5 }, ...l.map((i) => ({ x: X(i) - 5, y: ds[i] - 5, w: 10, h: 10 }))], gene: (q) => barrer(q, L1), avant: new Map() }).forEach((q, k) => ciel.push(`<circle class="fl-point c-e" cx="${n1(X(l[k]))}" cy="${n1(ds[l[k]])}" r="5.5"/>`, mot(q.x, q.y + q.h, q.l[0], 'fl-mot')));
    } else if (q === 'volume') { titre(0, 'Volume'); const d = ['', '']; for (let i = 0; i <= fin; i++) { const h = S[i].v / max * (h1 - h0); d[S[i].c >= S[i].o ? 0 : 1] += `M${n1(X(i) - lc / 2)} ${n1(h1)}v${n1(-h)}h${n1(lc)}v${n1(h)}z`; } prixs.push(ligne(d[0], 'fl-volume h'), ligne(d[1], 'fl-volume b')); }
    else {
      const m = calcul(S, 'macd', (x) => macd(x)), top = Math.max(...[...m.macd, ...m.signal, ...m.histo].map((x) => Math.abs(x || 0)), 1e-9), y = (p) => (h0 + h1) / 2 - p / top * (h1 - h0) / 2, d = ['', '']; for (let i = 0; i <= fin; i++) if (m.histo[i] !== null) d[m.histo[i] >= 0 ? 0 : 1] += `M${n1(X(i) - lc / 2)} ${n1(y(0))}V${n1(y(m.histo[i]))}h${n1(lc)}V${n1(y(0))}z`;
      titre(titre(0, `MACD${m.macd[fin] === null ? '' : `\u00a0: ${nb(m.macd[fin], dec1(top))}`}`, 'u'), 'Signal', 'r'); sol.push(droite(0, y(0), L, y(0), 'fl-zero')); axe.push(mot(L + 9, y(0) + T * .35, '0', 'c-g')); prixs.push(ligne(d[0], 'fl-volume h'), ligne(d[1], 'fl-volume b'), ligne(d1(m.macd, y), 'fl-courbe c-u'), ligne(d1(m.signal, y), 'fl-courbe c-r'));
    }
  });
  function d1(s, y) { let d = ''; for (let i = 0; i <= fin; i++) if (s[i] !== null) d += `${d && s[i - 1] !== null ? 'L' : 'M'}${n1(X(i))} ${n1(y(s[i]))}`; return d; }
  return { svg: `<svg role="img" aria-label="${esc(decrire(v, fin))}" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><clipPath id="fl-w${++fenetres}"><rect x="-12" y="-30" width="${W + 24}" height="${H + 60}"/></clipPath><g>${sol.join('')}</g><g class="fl-corps">${fond.join('')}${prixs.join('')}${traits.join('')}</g><g class="fl-ciel">${ciel.join('')}</g><g>${axe.join('')}</g><g class="fl-ici"></g></svg>`, X, Y, L, fin, slot, x0, nu, bas: H - pied, trait, xf, uneBougie, fenetre: `fl-w${fenetres}`, prixA: (y) => hi - (y - haut) / (bas - haut) * (hi - lo), prises: pastilles.filter((q) => q.tire) };
}
const dec1 = (v) => (v >= 10 ? 1 : v >= 1 ? 2 : v >= .01 ? 4 : 5);

/** Ce que montre un graphique, en mots, pour qui ne le voit pas. */
function decrire(v, fin) {
  if (v.ariaLabel || v.dit) return v.ariaLabel || v.dit; const l = [], S = v.S?.slice(0, fin + 1);
  if (S) l.push(`${bougiesDe(v)}\u00a0: ${S.length} ${v.type === 'ligne' ? 'points' : S.length > 1 ? 'bougies' : 'bougie'}, de ${prix(S[0].o)} à ${prix(S[fin].c)}, au plus haut ${prix(Math.max(...S.map((b) => b.h)))}, au plus bas ${prix(Math.min(...S.map((b) => b.l)))}`);
  for (const f of v.F) if (f.nom || f.bout) l.push(S ? f.nom : `${f.nom || f.bout}\u00a0: de ${nb(f.v[0], dec(f.v[0]) && 1)} à ${nb(f.v[f.v.length - 1], 1)}${v.y?.u || ''}`); if (v.B) l.push('Bandes de Bollinger autour du prix');
  for (const c of v.colonnes || []) l.push(`${c.n || 'Colonne'}\u00a0: ${c.d || nb([c.v].flat().pop(), 1)}`);
  for (const q of v.niveaux || []) l.push(`${q.label ? sansPrix(q.label, q.prix) || 'Niveau' : 'Niveau'}\u00a0: ${nb(q.prix, decDe(q))}${v.y?.u || ''}`);
  for (const m of (v.marques || []).filter((m) => m.i <= fin)) l.push(`${m.label || { achat: 'Achat', vente: 'Vente', croix: 'Erreur' }[m.type] || 'Repère'}, bougie ${m.i + 1}`); for (const x of [...(v.zones || []), ...(v.traits || [])]) if (x.label) l.push(x.label); for (const o of (v.notes || []).filter((o) => o.i <= fin)) l.push(o.texte);
  if (v.panneaux) l.push(`Dessous\u00a0: ${v.panneaux.map((p) => ({ rsi: 'le RSI', macd: 'le MACD', volume: 'le volume' })[p]).join(', ')}`); if (S && fin < v.n - 1) l.push('La suite est cachée'); return l.join('. ') + '.';
}

/* ---------- les figures simples : du texte et des formes, sans SVG ---------- */
const SIMPLES = {
  // des barres couchées : un nom, une longueur, sa valeur au bout
  barres(v) {
    const max = v.max || Math.max(...v.barres.map((b) => (b.de || 0) + [b.v].flat().reduce((a, x) => a + x, 0))), pc = (x) => n1(x / max * 100);
    return `<div class="fl-barres" style="--r:${Math.min(13, Math.max(0, ...v.barres.map((b) => (b.d || '').length * .56 + .9)))}em">${v.barres.map((b) => `<div class="fl-barre"><span>${b.n}</span><div>${[b.v].flat().map((x, k) => `<i class="c-${[b.c || 'u'].flat()[k] || 'g'}" style="${k ? '' : b.de ? `margin-left:calc(${pc(b.de)}% - var(--r)*${n1(b.de / max * 100) / 100});` : ''}width:calc(${pc(x)}% - var(--r)*${pc(x) / 100})"></i>`).join('')}${b.d ? `<b>${b.d}</b>` : ''}</div></div>`).join('')}</div>`;
  },
  // une journée, ou une semaine : ce qui est ouvert, et quand
  frise(v) {
    const { de, a, pas, h = (x) => `${x}\u00a0h` } = v, x = (t) => n1((t - de) / (a - de) * 100), heures = v.heures || Array.from({ length: Math.floor((a - de) / pas) + 1 }, (_, k) => [de + k * pas, h(de + k * pas)]);
    return `<div class="fl-frise">${v.zone ? `<div class="fl-frise-zone" style="left:${x(v.zone[0])}%;width:${n1(x(v.zone[1]) - x(v.zone[0]))}%"></div><p class="fl-frise-mot" style="--x:${n1((x(v.zone[0]) + x(v.zone[1])) / 2)}">${v.zone[2]}</p>` : ''}${v.lignes.map((l) => `<div class="fl-frise-l"><p><b>${l.n}</b>${l.d ? ` ${l.d}` : ''}</p><div>${(l.p || []).map(([b, c, k = 'u', t]) => `<i class="c-${k}" style="left:${x(b)}%;width:${n1(x(c) - x(b))}%">${t ? `<span>${t}</span>` : ''}</i>`).join('')}${(l.m || []).map(([t, k = 'r']) => `<u class="c-${k}" style="left:${x(t)}%"></u>`).join('')}</div></div>`).join('')}<div class="fl-frise-h" aria-hidden="true">${heures.map(([t, m]) => `<span style="left:${x(t)}%">${m}</span>`).join('')}</div></div>`;
  },
  // une échelle de 0 à 100 : ses zones, et des repères
  echelle(v) {
    const { de = 0, a = 100 } = v, x = (t) => n1((t - de) / (a - de) * 100);
    return `<div class="fl-echelle"><div class="fl-echelle-t">${v.reperes.map((r) => { const d = r.d ?? x(r.v) < 50; return `<p class="fl-echelle-r c-${r.c || 'e'}${d ? ' d' : ''}" style="${d ? 'margin-left' : 'width'}:${x(r.v)}%"><span>${r.n}</span><b>${r.t || nb(r.v, dec(r.v))}</b></p>`; }).join('')}</div><div class="fl-echelle-z">${v.zones.map((z) => `<i class="c-${z.c || 'g'}" style="left:${x(z.de)}%;width:${n1(x(z.a) - x(z.de))}%"><span>${z.n}</span></i>`).join('')}</div><div class="fl-frise-h" aria-hidden="true">${v.bornes.map((t) => `<span style="left:${x(t)}%">${nb(t, dec(t))}</span>`).join('')}</div></div>`;
  },
  // un calcul, posé en clair : des nombres et ce qu'ils sont, des signes entre eux
  calcul: (v) => `<div class="fl-calcul">${v.calcul.map((x) => (typeof x === 'string' ? `<span class="fl-signe">${x}</span>` : `<p${x[2] ? ` class="c-${x[2]}"` : ''}><b>${x[0]}</b><span>${x[1]}</span></p>`)).join('')}</div>`,
  // cent cases : une part qui se compte. `cases` : [combien, couleur], l'un après l'autre
  cases(v) { const c = v.cases.flatMap(([n, t]) => Array(n).fill(t)); return `<div class="fl-cases" role="img" aria-label="${esc(v.dit || '')}">${Array.from({ length: 100 }, (_, i) => `<i class="c-${c[i] || 's'}"></i>`).join('')}</div>`; },
  // des questions dans l'ordre : une seule mauvaise réponse, et l'on s'arrête
  tri: (v) => `<ol class="fl-tri">${v.tri.map(([q, r, d]) => `<li><b>${q}</b><p><i>${r}</i> ${d}</p></li>`).join('')}</ol><p class="fl-tri-fin">${v.passe}</p>`,
};
const simple = (v) => Object.keys(SIMPLES).find((k) => (k === 'frise' ? v.lignes : v[k]) !== undefined);

/* ---------- la figure, dans le texte ---------- */
const cle = (c, t, tirets) => `<span><i class="c-${c}${tirets ? ' tirets' : ''}"></i>${t}</span>`;
// ce qui se lit au-dessus d'un graphique : ce que sont ses bougies, et le nom de chaque courbe
const legende = (v) => [v.S && !v.nu ? `<span>${bougiesDe(v)}</span>` : '', ...v.F.filter((f) => f.nom).map((f) => cle(f.c || 'u', f.nom, f.tirets)), v.B ? cle('u', 'Bandes de Bollinger') : ''].join('');
// trop d'étapes pour tenir à côté du dessin : elles passent dessous, sur deux colonnes
const longue = (vues) => vues.reduce((h, v) => h + 30 + Math.ceil(v.leg.replace(/<[^>]*>/g, '').length / 32) * 23, 0) > 530;
/** Une figure prête à être posée ; monterFigures la dessine ensuite, à la largeur de sa place. */
export function figure(b, k) {
  const vues = b.cas || b.vues, pas = !b.cas && vues.length > 1, zone = (v) => { const s = simple(v); return s ? (v.cles ? `<div class="fl-noms fl-cles">${v.cles.map(([t, m]) => cle(t, m)).join('')}</div>` : '') + SIMPLES[s](v) : '<div class="fl-noms"></div><div class="fl-dessin"></div>'; };
  const corps = b.cas ? `<div class="fl-cas n${vues.length}">${vues.map((v) => `<div>${v.titre ? `<p class="fl-cas-t">${v.titre}</p>` : ''}${zone(v)}${v.leg ? `<p class="fl-leg">${v.leg}</p>` : ''}</div>`).join('')}</div>`
    : pas ? `<div class="fl-pas${longue(vues) ? ' longue' : ''}"><div class="fl-vue">${zone(vues[0])}</div><ol class="fl-etapes">${vues.map((v, j) => `<li><button type="button" aria-label="Étape ${j + 1} sur ${vues.length}">${j + 1}</button><p>${v.leg}</p></li>`).join('')}</ol></div>` : zone(vues[0]);
  return `<figure class="fl" data-f="${k}"${b.titre ? ` aria-labelledby="fl-t${k}"` : ''}>${b.titre ? `<p class="fl-titre" id="fl-t${k}">${b.titre}</p>` : ''}${corps}${b.leg ? `<figcaption class="fl-leg">${b.leg}</figcaption>` : ''}</figure>`;
}

const HAUT = (W, v) => { const p = (v.panneaux || []).length, m = Math.max(1, 1 + ((v.niveaux || []).length + (v.marques || []).length + (v.notes || []).length - 3) * .03); return Math.round((v.haut ? v.haut * (W < 460 ? .86 : 1) : W < 260 ? 160 : W < 460 ? 236 * m : W < 700 ? 290 : 330) * Math.max(1, T / 14.5) - (p ? 20 : 0) + p * etage(v.panneaux || [], W < 460)); };
/** Dessine les figures d'une leçon, et les retrace quand leur place change. `signal` les arrête toutes. `appel` : { la, lu() }, le premier graphique dit une fois qu'il se touche. */
export function monterFigures(racine, l, signal, appel) {
  const cours = l.series.map(lire), figs = l.texte.filter((b) => b.t === 'fig'), tous = [], inscrire = arrivees(signal);
  $$('.fl', racine).forEach((el) => {
    const b = figs[+el.dataset.f], vues = (b.cas || b.vues).map((v) => (simple(v) ? null : preparer(v, cours))), hotes = $$('.fl-dessin', el);
    if (!hotes.length) { const v = (b.cas || b.vues)[0]; inscrire(el, el, () => pousser(el)); if (!b.cas && v.lignes) heures(el, v, signal); else if (!b.cas && v.echelle) echelle(el, v, signal); else if (v.tri) trier(el, v, signal); return; }
    // les graphiques d'une carte se tracent ensemble, et se rejouent d'un même bouton
    const vivre = (l) => { inscrire(el, l[0].hote, () => l.forEach((u) => u.naitre())); const q = l.filter((u) => u.temps); if (q.length) rejouer($('.fl-titre', el) || $('.fl-noms', el), q, signal); };
    if (b.cas) { const memes = b.commun && etendue(vues.filter(Boolean)), l = vues.filter(Boolean).map((v, k) => poserUn(hotes[k], [v], signal, { memes })); tous.push(...l); vivre(l); return; }
    const premier = appel?.la && vues[0].S && !tous.some((u) => u.appelle), un = poserUn(hotes[0], vues, signal, { P: positionDe(vues), appel: premier && appel }); tous.push(un); vivre([un]); const pas = $$('.fl-etapes li', el); if (!pas.length) return;
    const aller = (k, doux) => { pas.forEach((x, j) => { x.classList.toggle('ici', j === k); const t = $('button', x); if (j === k) t.setAttribute('aria-current', 'step'); else t.removeAttribute('aria-current'); }); un.aller(k, doux); };
    const ol = $('.fl-etapes', el); ol.addEventListener('click', (e) => { const x = e.target.closest('li'); if (x && !e.target.closest('.lien-mot') && !String(getSelection())) aller(pas.indexOf(x), true); }, { signal });
    ol.addEventListener('keydown', (e) => { const i = pas.findIndex((x) => x.contains(document.activeElement)), k = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: pas.length - 1 }[e.key]; if (i < 0 || k === undefined || !pas[k]) return; e.preventDefault(); $('button', pas[k]).focus(); aller(k, true); }, { signal });
    un.entier = () => aller(pas.length - 1, true); aller(pas.length - 1); // la dernière étape montre tout : on comprend sans rien toucher
  });
  const ro = new ResizeObserver((l) => { for (const e of l) tous.find((u) => u.hote === e.target || u.suite === e.target)?.tracer(); }); tous.forEach((u) => { ro.observe(u.hote); if (u.suite) ro.observe(u.suite); }); signal.addEventListener('abort', () => ro.disconnect());
  document.fonts?.ready.then(() => { if (signal.aborted) return; larges.clear(); tous.forEach((u) => u.tracer(true)); });
}

// `memes` : l'échelle partagée avec d'autres ; `P` : la position que l'on peut déplacer ; `appel` : ce graphique dit qu'il se touche
function poserUn(hote, vues, signal, { memes, P, appel } = {}) {
  const noms = hote.previousElementSibling, suite = $('.fl-etapes', hote.closest('.fl')), voisin = () => (suite && suite.getBoundingClientRect().left >= hote.getBoundingClientRect().right ? suite.offsetHeight - noms.offsetHeight - 12 : 0), der = vues.length - 1, E = memes || etendue(vues), avant = new Map(); let k = 0, W = 0, H = 0, G = null, lu = -1, taille = 0, etapes = 0;
  const pose = P && { stop: P.stop, but: P.but, bouge: false }; let posee = P && deplacer(vues[der], P, pose); const doigt = document.createElement('div'), v = () => (P && k === der ? posee : vues[k]), lisible = vues[0].S || vues[0].F.length; if (lisible) { doigt.className = 'fl-doigt'; doigt.tabIndex = 0; doigt.setAttribute('role', 'slider'); doigt.setAttribute('aria-label', vues[0].S ? 'Lire les prix du graphique' : 'Lire les valeurs du graphique'); }
  if (P) { const r = Math.abs(P.e - P.stop), g = P.but === undefined ? 0 : Math.abs(P.but - P.e) * .25, [x, y] = P.sens > 0 ? [P.e - r * 1.8, (P.but ?? P.e) + g] : [(P.but ?? P.e) - g, P.e + r * 1.8]; E[0] = Math.min(E[0], x); E[1] = Math.max(E[1], y); } // de la place pour éloigner le stop
  const dire = () => { const t = legende(v()) + (appel ? `<span class="fl-appel"><i></i>${matchMedia('(hover:none)').matches ? 'Touchez' : 'Survolez'} une bougie : elle dit ses prix</span>` : ''); poser(noms, t); noms.hidden = !t; };
  function tracer(force) {
    const s = getComputedStyle(hote), w = Math.round(hote.clientWidth), t = parseFloat(s.fontSize), h = suite ? suite.offsetHeight : 0; if (!w || (!force && w === W && t === taille && h === etapes)) return; if (w !== W) avant.clear(); W = w; T = taille = t; etapes = h; if (police !== s.fontFamily) { police = s.fontFamily; larges.clear(); }
    // la légende garde, à chaque étape, la hauteur de la plus longue : ni le dessin ni les étapes ne bougent sous le doigt
    if (vues.length > 1) { noms.hidden = false; noms.style.setProperty('--noms', 0); noms.style.setProperty('--noms', `${Math.max(...vues.map((x) => { poser(noms, legende(x)); return noms.offsetHeight; }))}px`); dire(); }
    // à côté d'une longue suite d'étapes, le graphique prend leur hauteur
    H = Math.max(...vues.map((x) => HAUT(W, x)), Math.min(430, voisin())); suite?.style.setProperty('--colle', `${H + noms.offsetHeight}px`); dessiner();
  }
  function dessiner() {
    T = taille; G = graphe(v(), { W, H, E, avant, petit: W < 460 }); const neuf = document.createElement('div'), vieux = $('svg', hote); neuf.innerHTML = G.svg; if (vieux) vieux.replaceWith(neuf.firstChild); else hote.append(neuf.firstChild); course?.prendre(); saisir(); pouls(); if (!lisible) return; if (!doigt.isConnected) hote.append(doigt); doigt.style.width = `${n1(Math.min(G.L, G.xf + 8) + 6)}px`; doigt.setAttribute('aria-valuemin', 1); doigt.setAttribute('aria-valuemax', G.fin + 1); lu = Math.min(lu, G.fin); montrer(lu);
  }
  // Lire une bougie : ses quatre prix prennent la place de la légende, comme en haut d'une plateforme. Rien ne se pose sur le dessin.
  function montrer(i) {
    if (i >= 0) { course?.finir(); if (appel) { appel.lu(); appel = null; pouls(); if (vues.length < 2) noms.style.setProperty('--noms', `${noms.offsetHeight}px`); } } hote.closest('.fl').classList.toggle('lit', i >= 0); lu = i; const g = $('.fl-ici', hote), x = v(), S = x.S; doigt.setAttribute('aria-valuenow', Math.max(1, i + 1)); if (i < 0) { g.innerHTML = ''; noms.style.minHeight = ''; noms.classList.remove('serre'); dire(); doigt.setAttribute('aria-valuetext', 'Flèches gauche et droite pour lire'); return; }
    if (!noms.style.minHeight) noms.style.minHeight = `${noms.offsetHeight}px`; noms.hidden = false; const b = S?.[i], u = x.y?.u || '', X = n1(G.X(i)), court = W < 560, serre = W < 400 && b && !G.trait; let t, dit;
    g.innerHTML = `<path class="fl-viseur" d="M${X} 0V${n1(G.bas - (serre ? 21 : 0))}"/>${(b && !G.trait ? [] : b ? [[b.c, 'e']] : x.F.map((f) => [f.v[i], f.c || 'u'])).filter(([y]) => y !== undefined && y !== null).map(([y, c]) => `<circle class="fl-point c-${c}" cx="${X}" cy="${n1(G.Y(y))}" r="5"/>`).join('')}${serre ? mot(borne(X, 20, G.xf - 26), G.bas - 6, `n°\u00a0${i + 1}`, 'fl-mot', 'middle') : ''}`; noms.classList.toggle('serre', !!serre);
    if (b && x.type === 'ligne') { t = `<span><b>Point ${i + 1}</b></span><span>${prix(b.c)}</span>`; dit = `Point ${i + 1}, ${prix(b.c)}`; }
    else if (b) { // au téléphone, une lettre par prix, et le numéro de la bougie à son pied ; sous un graphique à étages, la clôture et ce que dit l'étage
      const c = b.c >= b.o, l = [['Ouverture', 'O', prix(b.o)], ['Plus haut', 'H', prix(b.h)], ['Plus bas', 'B', prix(b.l)], ['Clôture', 'C', prix(b.c)]], e = (x.panneaux || []).map((q) => { if (q === 'volume') return ['Volume', 0, nb(b.v)]; const s = q === 'rsi' ? calcul(S, 'rsi', (x) => rsi(x)) : calcul(S, 'macd', (x) => macd(x)).macd; return [q === 'rsi' ? 'RSI' : 'MACD', 0, s[i] === null ? 'pas encore' : nb(s[i], 1)]; });
      dit = `Bougie ${i + 1}, ${c ? 'en hausse' : 'en baisse'}, ${[...l, ...e].map(([m, , q]) => `${m.length > 4 ? m.toLowerCase() : m} ${q}`).join(', ')}`; t = `${serre ? '' : `<span><b>Bougie ${i + 1}</b>${court ? '' : c ? ', hausse' : ', baisse'}</span>`}${(court && e.length ? [['Clôture', 0, l[3][2]], ...e] : [...l, ...e]).map(([m, p, q]) => `<span>${court && p ? p : m} <b>${q}</b></span>`).join('')}`;
    }
    else { t = `<span><b>${x.lire ? `${x.lire} ${nb(i * (x.saut || 1) + (x.depuis || 0), x.lireD)}${x.lireU || ''}` : (x.x || []).find(([j]) => j === i)?.[1] || i + 1}</b></span>${x.F.filter((f) => f.v[i] !== undefined && f.v[i] !== null).map((f) => cle(f.c || 'u', `${f.nom || f.bout || ''} <b>${nb(f.v[i], x.y?.d ?? 1)}${u}</b>`)).join('')}`; dit = t.replace(/<[^>]*>/g, ' '); }
    poser(noms, t); doigt.setAttribute('aria-valuetext', dit);
  }
  const ou = (e) => { const r = hote.getBoundingClientRect(), i = Math.round((e.clientX - r.left - G.x0) / G.slot - (G.nu ? 0 : .5)); return borne(i, 0, G.fin); };
  if (lisible) {
    // au doigt, on lit d'un appui ou en glissant de côté : faire défiler la page en partant d'un graphique ne déclenche rien
    let x0 = null; const lireA = (e) => { const i = ou(e); if (i !== lu) montrer(i); }; doigt.addEventListener('click', lireA, { signal }); doigt.addEventListener('pointerdown', (e) => { x0 = e.pointerType === 'touch' ? e.clientX : null; if (x0 === null) lireA(e); }, { signal });
    doigt.addEventListener('pointermove', (e) => { if (x0 !== null) { if (Math.abs(e.clientX - x0) < 8) return; x0 = null; lireA(e); doigt.focus({ preventScroll: true }); } else lireA(e); }, { signal }); doigt.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== doigt) montrer(-1); }, { signal }); doigt.addEventListener('blur', () => montrer(-1), { signal });
    doigt.addEventListener('focus', () => { if (lu < 0 && doigt.matches(':focus-visible')) montrer(G.fin); }, { signal });
    doigt.addEventListener('keydown', (e) => { const p = Math.max(1, Math.round(G.fin / 12)), i = lu < 0 ? G.fin : lu, z = { ArrowRight: i + 1, ArrowUp: i + 1, ArrowLeft: i - 1, ArrowDown: i - 1, PageUp: i + p, PageDown: i - p, Home: 0, End: G.fin }[e.key]; if (z === undefined) return; e.preventDefault(); montrer(borne(z, 0, G.fin)); }, { signal });
  }
  function aller(j, doux) {
    const f0 = G?.fin ?? 0; course?.finir(); k = j; lu = -1; tracer(true); direPose(); if (!doux || calme.matches) return;
    // le temps avance : les bougies nouvelles viennent une à une ; sinon, le dessin change en fondu
    if (G.fin > f0) defiler(f0, Math.min(1100, 260 + 26 * (G.fin - f0))); else $('svg', hote).animate([{ opacity: .3 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' });
  }
  // Le dessin se trace, de la bougie `de` à la dernière : tout ce qui suit le temps se découvre de gauche à droite, la bougie du bord naît, et les mots viennent quand il les atteint. La grille et l'échelle, elles, sont là d'avance.
  let course = null;
  function defiler(de, duree, fini) {
    course?.finir(); if (!G || calme.matches || document.hidden) { fini?.(); return; } let svg, rect, corps, ciel, cols, nee, tour = 0, u = 0, t0 = 0;
    const N = () => G.fin - de, bougies = () => v().S && !G.trait && !G.nu, bord = () => { const p = u * N(), j = de + 1 + Math.floor(p); return bougies() ? [Math.min(j, G.fin), p % 1, G.X(de) + G.slot / 2 + Math.floor(p) * G.slot] : [0, 0, de < 0 ? -12 + u * (G.L + 24) : G.X(de) + u * (G.X(G.fin) - G.X(de)) + 1]; };
    const peindre = () => {
      const [j, q, x] = bord(); rect.setAttribute('width', n1(Math.max(0, x + 12))); if (nee) { const b = v().S[j], e = 1 - (1 - q) ** 2, c = b.o + (b.c - b.o) * e, h = Math.max(b.o, c) + (b.h - Math.max(b.o, b.c)) * e, l = Math.min(b.o, c) - (Math.min(b.o, b.c) - b.l) * e; nee.setAttribute('d', u < 1 ? G.uneBougie({ o: b.o, c, h, l }, j) : ''); nee.setAttribute('class', `fl-bougie ${b.c >= b.o ? 'h' : 'b'}${G.slot < 5 ? ' fine' : ''}`); }
      cols.forEach((c, i) => { const y = +c.dataset.y, s = 1 - (1 - borne((u * (cols.length + 1.5) - i) / 1.5)) ** 3; c.setAttribute('transform', `translate(0 ${y}) scale(1 ${Math.max(.001, s).toFixed(3)}) translate(0 ${-y})`); }); const la = cols.length ? -12 + u * (G.L + 40) : x; for (const m of ciel) if (m.x !== null && m.x <= la) { m.e.style.opacity = ''; m.x = null; }
    };
    const prendre = () => { // le dessin vient d'être refait : on le reprend où il en était
      svg = $('svg', hote); corps = $('.fl-corps', svg); cols = [...corps.querySelectorAll('.fl-colonne')]; rect = $('clipPath rect', svg); if (!cols.length) corps.setAttribute('clip-path', `url(#${G.fenetre})`); ciel = [...$('.fl-ciel', svg).children].map((e) => { const r = e.getBBox(); e.style.opacity = 0; return { e, x: r.x + r.width / 2 }; }); if (bougies()) { nee = document.createElementNS('http://www.w3.org/2000/svg', 'path'); $('.fl-ciel', svg).before(nee); } peindre();
    };
    const pas = (n) => { t0 ||= n; const t = borne((n - t0) / duree); u = de < 0 ? 1 - (1 - t) ** 1.25 : t; if (t >= 1) { finir(); return; } peindre(); tour = requestAnimationFrame(pas); };
    const finir = () => { if (!course) return; course = null; cancelAnimationFrame(tour); corps.removeAttribute('clip-path'); nee?.remove(); for (const c of cols) c.removeAttribute('transform'); for (const m of ciel) m.e.style.opacity = ''; pouls(); fini?.(); };
    course = { prendre, finir }; prendre(); tour = requestAnimationFrame(pas);
  }
  // un point qui bat, sur une bougie, tant que personne n'a lu le premier graphique
  const point = document.createElement('i'); point.className = 'fl-pouls'; point.setAttribute('aria-hidden', 'true');
  function pouls() { if (!appel || !G || !v().S || course) { point.remove(); return; } const i = Math.round(G.fin * .62), b = v().S[i]; point.style.transform = `translate(${n1(G.X(i))}px,${n1(G.Y((b.h + b.l) / 2))}px)`; if (!point.isConnected) hote.append(point); }

  // Le stop et l'objectif se tirent, sur le dessin entier : les zones, les mots et la fin de la position suivent. L'échelle, elle, ne bouge pas.
  const essai = P && panneau(P), prises = (P ? ['stop', ...(P.but === undefined ? [] : ['but'])] : []).map((q) => {
    const el = document.createElement('div'), nom = q === 'stop' ? 'Stop' : 'Objectif'; el.className = 'fl-prise'; el.innerHTML = '<i><svg width="12" height="18" viewBox="0 0 12 18" aria-hidden="true"><path d="M2.500 6.500L6 3l3.500 3.500M2.500 11.500L6 15l3.500-3.500"/></svg></i>'; for (const [a, x] of [['role', 'slider'], ['tabindex', 0], ['aria-orientation', 'vertical'], ['aria-label', nom]]) el.setAttribute(a, x);
    // du bon côté de l'entrée, jamais collé à elle, jamais hors du dessin
    const mini = Math.max(P.pas, (E[1] - E[0]) / 42), air = (E[1] - E[0]) * .015, bas = (q === 'stop') === P.sens > 0, [a, b] = bas ? [E[0] + air, P.e - mini] : [P.e + mini, E[1] - air]; el.setAttribute('aria-valuemin', +a.toPrecision(6)); el.setAttribute('aria-valuemax', +b.toPrecision(6));
    const mettre = (p) => { const x = +(Math.round(borne(p, a, b) / P.pas) * P.pas).toPrecision(9); if (x === pose[q]) return; course?.finir(); pose[q] = x; pose.bouge = pose.stop !== P.stop || pose.but !== P.but; posee = deplacer(vues[der], P, pose); dessiner(); direPose(); };
    let y0 = null, p0 = 0; el.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); el.setPointerCapture(e.pointerId); el.focus({ preventScroll: true }); el.classList.add('tenue'); y0 = e.clientY; p0 = pose[q]; }, { signal }); el.addEventListener('pointermove', (e) => { if (y0 !== null) mettre(G.prixA(G.Y(p0) + e.clientY - y0)); }, { signal }); for (const t of ['pointerup', 'pointercancel']) el.addEventListener(t, () => { y0 = null; el.classList.remove('tenue'); }, { signal });
    el.addEventListener('keydown', (e) => { const d = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key], n = d ? pose[q] + d * P.pas : e.key === 'Home' ? a : e.key === 'End' ? b : null; if (n === null) return; e.preventDefault(); mettre(n); }, { signal }); return { q, el, nom };
  });
  function saisir() { if (!P) return; for (const { q, el, nom } of prises) { const g = k === der && G.prises.find((x) => x.tire === q); if (!g) { el.remove(); continue; } const autre = G.prises.find((x) => x.tire !== q), h = Math.min(44, autre ? Math.abs(autre.z - g.z) : 44); Object.assign(el.style, { left: `${n1(G.L - 9)}px`, top: `${n1(g.z - h / 2)}px`, height: `${n1(h)}px` }); el.setAttribute('aria-valuenow', pose[q]); el.setAttribute('aria-valuetext', `${nom} à ${g.t}. ${bilan(P, vues[der].S, pose.stop, pose.but).dit.replace(/<[^>]*>/g, '')}`); if (!el.isConnected) hote.append(el); } }
  function direPose() { if (P) essai.dire(bilan(P, vues[der].S, pose.stop, pose.but), pose.bouge, k !== der); }
  if (P) {
    const f = hote.closest('.fl'), e = $('.fl-pas', f); if (e) e.classList.contains('longue') ? $('.fl-vue', e).after(essai.el) : e.append(essai.el); else hote.after(essai.el);
    essai.el.addEventListener('click', (e) => { if (e.target.closest('[data-entier]')) { rendu.entier(); prises[0].el.focus({ preventScroll: true }); } if (e.target.closest('[data-remettre]')) { Object.assign(pose, { stop: P.stop, but: P.but, bouge: false }); posee = deplacer(vues[der], P, pose); course?.finir(); dessiner(); direPose(); prises[0].el.focus({ preventScroll: true }); } }, { signal });
  }
  // « comme en direct » : la dernière bougie respire autour de sa clôture, tant qu'on la voit
  if (vues[0].vivant && vues[0].type !== 'ligne' && !calme.matches) {
    let vue = false; const oeil = new IntersectionObserver(([e]) => { vue = e.isIntersecting; }), bat = setInterval(() => { const x = $('.vive', hote); if (!vue || !x || document.hidden || lu >= 0) return; const b = v().S[G.fin], c = b.c + (Math.random() - .5) * (b.h - b.l) * .5; x.setAttribute('d', G.uneBougie({ o: b.o, c, h: Math.max(b.h, c), l: Math.min(b.l, c) }, G.fin)); x.setAttribute('class', `fl-bougie vive ${c >= b.o ? 'h' : 'b'}`); }, 1100);
    oeil.observe(hote); signal.addEventListener('abort', () => { clearInterval(bat); oeil.disconnect(); });
  }
  const temps = !!lisible && !v().colonnes, duree = (a, b, c) => borne((G?.fin || 0) * a, b, c);
  const rendu = { hote, suite, tracer, aller, temps, appelle: !!appel, finir: () => course?.finir(), naitre: () => defiler(-1, duree(17, 620, 1150)), rejouer: (fini) => { montrer(-1); defiler(-1, duree(62, 1700, 4200), fini); } }; dire(); tracer(); direPose(); return rendu;
}
