// Au doigt, sur un graphique et sur les rangées qui défilent.

/** Un graphique au doigt. Un doigt qui glisse de côté remonte le temps, deux doigts rapprochent ou éloignent, un doigt posé sans bouger lit les bougies une à une,
 *  un toucher en lit une, deux touchers rapides rapprochent. De haut en bas, la page défile comme partout ; la souris a ses propres gestes.
 *  Tous reçoivent des x de l'écran. lache(v) : la vitesse, en pixels par milliseconde ; lit(null) : fini de lire ; debut et bouge : { x : le milieu, d : l'écart }. */
export function auDoigt(el, { prend, glisse, lache, lit, touche, double, debut, bouge, fin }, signal) {
  const la = new Map(), O = { signal, capture: true }, ou = () => { const [p, q] = [...la.values()]; return { x: (p.x + q.x) / 2, d: Math.max(30, Math.hypot(p.x - q.x, p.y - q.y)) }; };
  let mode = '', x0 = 0, y0 = 0, minute = 0, trace = [], avant = { t: 0, x: 0, y: 0 }; const devient = (m) => { clearTimeout(minute); mode = m; }, partir = (x) => { devient('glisse'); trace = []; prend(x); };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' || e.target.closest?.('button')) return; e.stopPropagation(); la.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (la.size === 2) { if (mode === 'glisse') lache(0); devient('pince'); debut(ou()); } if (la.size > 1) return;
    x0 = e.clientX; y0 = e.clientY; devient('attend'); minute = setTimeout(() => { if (mode !== 'attend') return; mode = 'lit'; navigator.vibrate?.(8); lit(x0); }, 340);
  }, O);
  el.addEventListener('pointermove', (e) => {
    if (!la.has(e.pointerId)) return; e.stopPropagation(); la.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (mode === 'pince') { if (la.size === 2) bouge(ou()); return; }
    if (mode === 'attend') { const dx = Math.abs(e.clientX - x0), dy = Math.abs(e.clientY - y0); if (Math.hypot(dx, dy) < 7) return; if (dx > dy) partir(x0); else devient('page'); }
    if (mode === 'glisse') { trace.push([performance.now(), e.clientX]); if (trace.length > 8) trace.shift(); glisse(e.clientX); } else if (mode === 'lit') lit(e.clientX);
  }, O);
  for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, (e) => {
    if (!la.delete(e.pointerId)) return; e.stopPropagation(); const m = mode, t = performance.now(), leve = n === 'pointerup'; if (m === 'pince') { if (la.size > 1) return; fin(); const [r] = la.values(); if (r && leve) { x0 = r.x; y0 = r.y; partir(r.x); } else devient(''); return; } // le doigt qui reste continue de faire glisser
    devient(''); if (m === 'glisse') { const l = trace.filter((p) => t - p[0] < 110), d = l.length > 1 ? t - l[0][0] : 0; lache(leve && d > 8 ? (e.clientX - l[0][1]) / d : 0); } else if (m === 'lit') lit(null);
    else if (m === 'attend' && leve) { if (t - avant.t < 320 && Math.hypot(e.clientX - avant.x, e.clientY - avant.y) < 28) { avant.t = 0; double(e.clientX); } else { avant = { t, x: e.clientX, y: e.clientY }; touche(e.clientX); } }
  }, O);
  el.addEventListener('contextmenu', (e) => { if (la.size) e.preventDefault(); }, O); // un doigt posé longtemps lit une bougie, il n'ouvre pas de menu
  // un doigt levé « quitte » aussi le graphique : la bougie que l'on vient de toucher reste lue
  el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'mouse') e.stopImmediatePropagation(); }, O);
  // la page ne défile pas pendant que le graphique bouge, ni pendant que l'on lit
  for (const n of ['touchstart', 'touchmove']) el.addEventListener(n, (e) => { if ((e.touches.length > 1 || mode === 'glisse' || mode === 'lit') && e.cancelable) e.preventDefault(); }, { signal, passive: false });
}

/** Une rangée qui défile : un dégradé, du côté où il en reste à voir. */
export function bords(rangee, signal) {
  const dire = () => { const x = rangee.scrollLeft, reste = rangee.scrollWidth - rangee.clientWidth; rangee.classList.toggle('reste-g', x > 3); rangee.classList.toggle('reste-d', x < reste - 3); };
  rangee.addEventListener('scroll', dire, { signal, passive: true }); const oeil = new ResizeObserver(dire); oeil.observe(rangee); signal.addEventListener('abort', () => oeil.disconnect()); dire();
}
