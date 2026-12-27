// Au doigt, sur un graphique et sur les rangées qui défilent.

/** Deux doigts : on les écarte pour voir de plus près, on les glisse pour remonter le temps. Un seul continue de lire les bougies, ou de faire défiler la page.
 *  debut, bouge reçoivent { x : le milieu, d : l'écart }, en pixels. */
export function deuxDoigts(el, { debut, bouge, fin }, signal) {
  const la = new Map(), ou = () => { const [p, q] = [...la.values()]; return { x: (p.x + q.x) / 2, d: Math.max(30, Math.hypot(p.x - q.x, p.y - q.y)) }; }, O = { signal, capture: true }; let va = false;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; la.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (la.size === 2) { va = true; debut(ou()); } if (va) e.stopPropagation(); }, O);
  el.addEventListener('pointermove', (e) => { if (!la.has(e.pointerId)) return; la.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (!va) return; e.stopPropagation(); if (la.size === 2) bouge(ou()); }, O);
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => { if (la.delete(e.pointerId) && va && la.size < 2) { va = false; fin(); } }, O);
  // tant que deux doigts sont posés, la page ne défile pas dessous
  for (const n of ['touchstart', 'touchmove']) el.addEventListener(n, (e) => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { signal, passive: false });
}

/** Une rangée qui défile : un dégradé, du côté où il en reste à voir. */
export function bords(rangee, signal) {
  const dire = () => { const x = rangee.scrollLeft, reste = rangee.scrollWidth - rangee.clientWidth; rangee.classList.toggle('reste-g', x > 3); rangee.classList.toggle('reste-d', x < reste - 3); };
  rangee.addEventListener('scroll', dire, { signal, passive: true }); const oeil = new ResizeObserver(dire); oeil.observe(rangee); signal.addEventListener('abort', () => oeil.disconnect()); dire();
}
