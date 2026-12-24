// Un curseur à crans : il suit le doigt, puis se cale sur le cran le plus proche avec un petit ressort. Le clavier marche aussi.
/* dessiner(u) : la place exacte, de 0 à max. cran(k) : on vient de franchir un cran. choisir(k) : on l'a lâché dessus. Rend { mettre(k), fermer, ici } */
export function poserRail(rail, { calme, dessiner, cran, choisir }) {
  const inp = rail.querySelector('input'), max = +inp.max; let u = +inp.value, cible = u, ici = u, garde = u, tenu = false, va = 0, t0 = 0, vit = 0;
  const tracer = () => dessiner(Math.min(max, Math.max(0, u))); // le ressort dépasse un peu : ce que l'on dessine reste sur le rail
  const passer = (k) => { if (k === ici) return; ici = k; inp.value = k; if (tenu) navigator.vibrate?.(8); cran(k); };
  const pas = (t) => {
    const dt = Math.min(.05, (t - t0) / 1000 || .016); t0 = t; if (tenu) { u += (cible - u) * (1 - Math.exp(-dt * 22)); vit = 0; } else { vit += ((cible - u) * 190 - vit * 21) * dt; u += vit * dt; }
    if (!tenu && Math.abs(cible - u) < .002 && Math.abs(vit) < .02) { u = cible; vit = 0; va = 0; tracer(); return; } tracer(); va = requestAnimationFrame(pas);
  };
  const lancer = () => { if (calme.matches) { u = cible; tracer(); return; } if (!va) { t0 = performance.now(); va = requestAnimationFrame(pas); } };
  const mettre = (k, vrai = true) => { cible = k; passer(k); lancer(); if (garde !== k) { garde = k; if (vrai) choisir?.(k); } };
  inp.addEventListener('input', () => mettre(+inp.value));
  const lire = (e) => { const r = rail.getBoundingClientRect(), m = r.height / 2; return Math.min(1, Math.max(0, (e.clientX - r.left - m) / (r.width - 2 * m))) * max; }, suivre = (e) => { cible = lire(e); passer(Math.round(cible)); lancer(); };
  rail.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); inp.focus({ preventScroll: true }); tenu = true; rail.setPointerCapture(e.pointerId); rail.parentNode.classList.add('tenu'); suivre(e); });
  rail.addEventListener('pointermove', (e) => { if (tenu) suivre(e); }); const lacher = () => { if (!tenu) return; tenu = false; rail.parentNode.classList.remove('tenu'); mettre(Math.round(cible)); }; rail.addEventListener('pointerup', lacher); rail.addEventListener('pointercancel', lacher);
  // un long voyage d'un cran à l'autre, à allure choisie
  const voyager = (k, ms) => { if (calme.matches || !ms) { mettre(k, false); return; } cancelAnimationFrame(va); const de = u, t1 = performance.now(); (function pas2(t) { if (tenu) { va = 0; lancer(); return; } const x = Math.min(1, Math.max(0, (t - t1) / ms)), e = x < .5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2; u = cible = de + (k - de) * e; passer(Math.round(u)); tracer(); if (x < 1) va = requestAnimationFrame(pas2); else { u = cible = garde = k; vit = 0; va = 0; tracer(); } })(t1); };
  tracer(); return { mettre, voyager, fermer: () => cancelAnimationFrame(va), get ici() { return ici; } };
}
