// Cinq cours d'exemple, inventés mais réalistes : la forme compte, pas le nom de l'actif.
function hasard(graine) { let s = graine >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

// points : [position 0..1, niveau] ; on relie, puis on ajoute un grain de marché
function serie(points, n, graine, grain) {
  const r = hasard(graine), y = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1); let k = 0; while (k < points.length - 2 && u > points[k + 1][0]) k++;
    const [a, va] = points[k], [b, vb] = points[k + 1], w = Math.min(1, Math.max(0, (u - a) / (b - a))), s = w * w * (3 - 2 * w);
    y.push(va + (vb - va) * s);
  }
  let bruit = 0;
  return y.map((v, i) => { bruit = bruit * 0.55 + (r() - 0.5) * grain; return i === 0 || i === n - 1 ? v : v + bruit; });
}

const N = 58, S = 26;
export const MANCHES = [
  { avant: serie([[0, 96], [0.14, 101], [0.26, 98.6], [0.44, 105], [0.58, 102.2], [0.78, 109], [0.92, 106.4], [1, 107]], N, 7, 1.5),
    suite: serie([[0, 107], [0.3, 109.5], [0.5, 108.4], [1, 114.2]], S, 21, 0.9), juste: 'hausse',
    indice: 'Regardez les creux, un par un.',
    lecon: 'Chaque creux est plus haut que le précédent : les acheteurs acceptent de payer de plus en plus cher.', cours: [28, 'La structure du marché'] },
  { avant: serie([[0, 104], [0.12, 100.2], [0.24, 104.6], [0.4, 100.1], [0.55, 103.4], [0.7, 100.3], [0.84, 102], [0.94, 100], [1, 98.9]], N, 31, 1.2),
    suite: serie([[0, 98.9], [0.2, 99.8], [0.45, 96.6], [0.65, 97.2], [1, 92.8]], S, 44, 0.9), juste: 'baisse',
    indice: 'Trois fois arrêté au même endroit. Et là ?',
    lecon: 'Le plancher vient de céder. Quand un niveau qui tenait lâche, le prix part souvent plus bas.', cours: [33, 'Les supports et les résistances'] },
  { avant: serie([[0, 100], [0.15, 103.8], [0.3, 100.2], [0.45, 103.9], [0.62, 100.4], [0.8, 103.8], [0.9, 105.8], [1, 103.5]], N, 57, 1.2),
    suite: serie([[0, 103.5], [0.25, 103.9], [0.55, 100.6], [1, 98.2]], S, 63, 0.9), juste: 'baisse',
    indice: 'Il sort par le haut… puis il rentre.',
    lecon: 'Une fausse cassure : le prix dépasse la zone, puis rentre aussitôt. Ceux qui ont acheté trop vite revendent.', cours: [30, 'La cassure et la fausse cassure'] },
  { avant: serie([[0, 99], [0.16, 102.8], [0.34, 99.4], [0.5, 102.9], [0.62, 100.4], [0.76, 106.4], [0.92, 103.1], [1, 103.6]], N, 91, 1.2),
    suite: serie([[0, 103.6], [0.3, 106.2], [0.5, 105.3], [1, 111.6]], S, 18, 0.9), juste: 'hausse',
    indice: 'Il est revenu toucher la zone qu’il vient de quitter.',
    lecon: 'Un pullback : après la cassure, le prix revient tester la zone, puis repart dans le même sens.', cours: [31, 'Le pullback'] },
  { avant: serie([[0, 95], [0.2, 100.6], [0.34, 98.8], [0.55, 105.2], [0.7, 103], [0.9, 108.6], [1, 108.2]], N, 12, 1.4),
    suite: serie([[0, 108.2], [0.18, 109], [0.4, 104.2], [0.6, 105], [1, 99.8]], S, 77, 1.1), juste: 'baisse',
    indice: 'Tout a l’air de monter. Vraiment tout ?',
    lecon: 'Tout disait la hausse, et le marché n’a pas suivi. Ça arrive, même aux meilleurs : c’est à cela que sert un stop.', cours: [7, 'Gérer son risque'] },
];

const NS = 'http://www.w3.org/2000/svg';
const el = (n, a) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };

export function creerGraphe(svg) {
  const W = 342, H = 560, cadre = { x0: 0, x1: 300, y0: 16, y1: 544 };
  let m = null, bas = 0, haut = 1, chemin, futur, bille, halo, ligne, zone, uA = 0, uB = 0;
  const X = (i) => cadre.x0 + (cadre.x1 - cadre.x0) * i / (N + S - 2) * 1.0;
  const Y = (v) => cadre.y1 - (v - bas) / (haut - bas) * (cadre.y1 - cadre.y0);
  const trace = (t, d) => t.map((v, i) => `${i ? 'L' : 'M'}${X(i + d).toFixed(1)} ${Y(v).toFixed(1)}`).join(' ');

  function preparer(manche) {
    m = manche; uA = uB = 0; const tout = m.avant.concat(m.suite); const mn = Math.min(...tout), mx = Math.max(...tout), mg = (mx - mn) * 0.14; bas = mn - mg; haut = mx + mg;
    svg.replaceChildren();
    for (let i = 0; i < 6; i++) { const y = cadre.y0 + (cadre.y1 - cadre.y0) * i / 5; svg.append(el('line', { x1: 0, x2: W, y1: y, y2: y, stroke: 'rgba(245,242,234,.1)', 'stroke-width': 1.5 })); }
    zone = el('rect', { x: X(N - 1), y: 0, width: W - X(N - 1), height: cadre.y1 + 16, fill: 'rgba(245,242,234,.05)' }); svg.append(zone);
    chemin = el('path', { d: '', fill: 'none', stroke: '#F5F2EA', 'stroke-width': 3.6, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    futur = el('path', { d: '', fill: 'none', stroke: '#95F2C5', 'stroke-width': 4.4, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' });
    ligne = el('line', { x1: X(N - 1), x2: W, y1: Y(m.avant[N - 1]), y2: Y(m.avant[N - 1]), stroke: 'rgba(245,242,234,.5)', 'stroke-width': 2, 'stroke-dasharray': '3 7', 'stroke-linecap': 'round', opacity: 0 });
    halo = el('circle', { r: 16, fill: '#FF6B45', opacity: 0.25 }); bille = el('circle', { r: 7.5, fill: '#FF6B45' });
    svg.append(chemin, ligne, futur, halo, bille);
  }
  function dessiner(u) { // u de 0 à 1 : le cours connu
    uA = u;
    const n = Math.max(2, Math.round(u * N)), t = m.avant.slice(0, n); chemin.setAttribute('d', trace(t, 0));
    const x = X(n - 1), y = Y(t[n - 1]); for (const c of [bille, halo]) { c.setAttribute('cx', x); c.setAttribute('cy', y); }
    ligne.setAttribute('opacity', u >= 1 ? 1 : 0);
    return t[n - 1];
  }
  function reveler(u) { // la suite
    uB = u;
    const n = Math.max(1, Math.round(u * S)), t = m.suite.slice(0, n), v = t[n - 1], monte = v >= m.avant[N - 1];
    futur.setAttribute('d', trace(t, N - 1)); futur.setAttribute('stroke', monte ? '#95F2C5' : '#FF9AA4');
    const x = X(N - 2 + n), y = Y(v); for (const c of [bille, halo]) { c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('fill', monte ? '#95F2C5' : '#FF9AA4'); }
    return v;
  }
  // sur un petit écran, la courbe se serre dans la partie visible du téléphone
  let vise = cadre.y1;
  function cadrer(y1, glisse) {
    y1 = Math.round(Math.min(544, Math.max(130, y1))); if (Math.abs(y1 - vise) < 3) return; vise = y1; const de = cadre.y1, t0 = performance.now();
    const poser = (y) => { cadre.y1 = y; if (m) { const a = uA, b = uB; preparer(m); if (a) dessiner(a); if (b) reveler(b); } };
    if (!glisse || !m) { poser(y1); return; }
    (function pas(n) { if (vise !== y1) return; const u = Math.min(1, Math.max(0, (n - t0) / 460)); poser(de + (y1 - de) * (1 - Math.pow(1 - u, 3))); if (u < 1) requestAnimationFrame(pas); })(t0);
  }
  return { preparer, dessiner, reveler, cadrer, battre(t) { if (halo) halo.setAttribute('r', 15 + Math.sin(t * 4) * 5); }, depart: () => m.avant[N - 1] };
}
