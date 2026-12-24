// Une courbe que l'on parcourt du doigt, à la souris ou aux flèches. Pas d'axe : le grand chiffre suit le curseur.
import { calme, borne, typo } from './commun.js';

const reprendre = (v, n) => (v.length === n ? v : Array.from({ length: n }, (_, i) => { const x = i * (v.length - 1) / (n - 1), k = Math.floor(x), f = x - k; return v[k] + ((v[k + 1] ?? v[k]) - v[k]) * f; }));
let numero = 0;
/* o : { vals, quand(i, n), survol(v, i) ou null à la sortie, libelle(v, i), lignes: [{ v, classe, nom, doux : seulement si la courbe passe par là }], autres: [{ vals, classe, nom }], bougies, marge } */
export function graphique(hote, o) {
  const id = 'g' + ++numero; hote.classList.add('graphe'); hote.innerHTML = `<svg aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" class="g-haut"/><stop offset="1" class="g-bas"/></linearGradient></defs><path class="g-aire" fill="url(#${id})"/><g class="g-autres"></g><g class="g-bougies"></g><path class="g-trait"/><g class="g-lignes"></g><path class="g-fil"/><circle class="g-fin" r="6"/><circle class="g-point" r="7"/></svg><span class="g-date" aria-hidden="true"></span>`;
  const s = hote.firstElementChild, [aire, autres, bougies, trait, lignes, fil, fin, point] = [...s.children].slice(1), date = hote.lastElementChild; let W = 0, H = 0, vals = o.vals, vus = o.vals, ici = -1, course = 0;
  hote.tabIndex = 0; hote.setAttribute('role', 'slider'); hote.setAttribute('aria-label', o.nom || 'Courbe'); hote.setAttribute('aria-valuemin', 0);
  const X = (i, n = vus.length) => i * W / (n - 1), etendue = () => { const t = [vus, ...(o.autres || []).map((a) => a.vals)].flat(), b = o.bougies ? tranches().flatMap((x) => [x.h, x.b]) : [], q = [...t, ...b, ...(o.lignes || []).filter((l) => !l.doux).map((l) => l.v)]; let a = Math.min(...q), z = Math.max(...q); if (z - a < 1e-9) { a -= 1; z += 1; } const m = (a + z) / 2, e = Math.abs(m) * (o.mini || 0) / 2; return z - a < 2 * e ? [m - e, m + e] : [a, z]; }; // mini : vingt-cinq centimes sur dix mille euros ne remplissent pas l'écran
  const tranches = () => { const n = Math.max(12, Math.min(34, Math.round(W / 22))), k = vals.length / n, r = []; for (let i = 0; i < n; i++) { const t = vals.slice(Math.floor(i * k), Math.floor((i + 1) * k) + 1), d = Math.max(...t) - Math.min(...t); r.push({ o: t[0], f: t[t.length - 1], h: Math.max(...t) + d * .12, b: Math.min(...t) - d * .12 }); } return r; };
  let mi = 0, ma = 1; const Y = (v) => H - (o.marge ?? 14) - (v - mi) / (ma - mi) * (H - 2 * (o.marge ?? 14)), chemin = (v) => v.map((y, i) => `${i ? 'L' : 'M'}${X(i, v.length).toFixed(1)} ${Y(y).toFixed(1)}`).join('');
  function dessiner() {
    if (!W || !H) return; [mi, ma] = etendue(); const d = chemin(vus); trait.setAttribute('d', o.bougies ? '' : d); aire.setAttribute('d', o.bougies || o.nu ? '' : `${d}V${H}H0Z`);
    autres.innerHTML = (o.autres || []).map((a) => `<path class="${a.classe}" d="${chemin(a.vals)}"/>`).join('');
    bougies.innerHTML = o.bougies ? tranches().map((b, i, t) => { const l = W / t.length, x = l * (i + .5), up = b.f >= b.o, y1 = Y(Math.max(b.o, b.f)), y2 = Y(Math.min(b.o, b.f)); return `<g class="${up ? 'monte' : 'baisse'}"><path d="M${x.toFixed(1)} ${Y(b.h).toFixed(1)}V${Y(b.b).toFixed(1)}"/><rect x="${(x - l * .31).toFixed(1)}" y="${y1.toFixed(1)}" width="${(l * .62).toFixed(1)}" height="${Math.max(2, y2 - y1).toFixed(1)}" rx="2.500"/></g>`; }).join('') : '';
    lignes.innerHTML = (o.lignes || []).filter((l) => !l.doux || (l.v > mi && l.v < ma)).map((l) => `<g class="${l.classe}"><path d="M0 ${Y(l.v).toFixed(1)}H${W}"/><text x="${W - 4}" y="${(Y(l.v) - 8).toFixed(1)}" text-anchor="end">${l.nom}</text></g>`).join('');
    fin.setAttribute('cx', W); fin.setAttribute('cy', Y(vus[vus.length - 1])); fin.style.display = o.bougies ? 'none' : ''; curseur();
  }
  function curseur() {
    const la = ici >= 0; hote.classList.toggle('suivi', la); if (!la) return; const x = X(ici, vals.length), y = Y(vals[ici]); fil.setAttribute('d', `M${x} 0V${H}`); point.setAttribute('cx', x); point.setAttribute('cy', y); date.textContent = typo(o.quand ? o.quand(ici, vals.length) : ''); const l = date.offsetWidth; date.style.transform = `translateX(${borne(x - l / 2, 0, W - l).toFixed(1)}px)`;
  }
  function viser(i, clavier) {
    const n = vals.length; i = i < 0 ? -1 : borne(Math.round(i), 0, n - 1); if (i === ici) return; ici = i; curseur(); if (o.survol) o.survol(i < 0 ? null : vals[i], i, vals);
    if (i >= 0) { hote.setAttribute('aria-valuenow', i); if (clavier) hote.setAttribute('aria-valuetext', typo(`${o.libelle ? o.libelle(vals[i], i) : vals[i]}${o.quand ? ', ' + o.quand(i, n) : ''}`)); }
  }
  const surX = (e) => { const r = hote.getBoundingClientRect(); viser((e.clientX - r.left) / r.width * (vals.length - 1)); }; let tient = false;
  hote.addEventListener('pointerdown', (e) => { tient = true; if (e.pointerType !== 'mouse') surX(e); }); hote.addEventListener('pointermove', (e) => { if (e.pointerType === 'mouse' || tient) surX(e); });
  for (const n of ['pointerleave', 'pointerup', 'pointercancel']) hote.addEventListener(n, (e) => { if (n !== 'pointerup' || e.pointerType !== 'mouse') { tient = false; viser(-1); } });
  hote.addEventListener('blur', () => viser(-1)); hote.addEventListener('keydown', (e) => { const n = vals.length, p = Math.max(1, Math.round(n / 24)), k = { ArrowLeft: (ici < 0 ? n - 1 : ici) - p, ArrowDown: (ici < 0 ? n - 1 : ici) - p, ArrowRight: (ici < 0 ? n - 1 : ici) + p, ArrowUp: (ici < 0 ? n - 1 : ici) + p, Home: 0, End: n - 1, Escape: -1 }[e.key]; if (k === undefined || (k === -1 && e.key === 'Escape' && ici < 0)) return; e.preventDefault(); e.stopPropagation(); viser(e.key === 'Escape' ? -1 : borne(k, 0, n - 1), true); });
  const regle = () => { hote.setAttribute('aria-valuemax', vals.length - 1); hote.setAttribute('aria-valuenow', vals.length - 1); hote.setAttribute('aria-valuetext', typo(o.libelle ? o.libelle(vals[vals.length - 1], vals.length - 1) : '')); };
  const taille = new ResizeObserver(() => { const l = hote.clientWidth, h = hote.clientHeight; if (l === W && h === H) return; W = l; H = h; s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W); s.setAttribute('height', H); dessiner(); }); taille.observe(hote); regle();
  return {
    // une nouvelle suite de prix : l'ancienne se déforme jusqu'à elle
    changer(neuf) {
      const de = vus; ici = -1; if (o.survol) o.survol(null, -1, neuf.vals || vals); Object.assign(o, neuf); vals = o.vals; regle(); cancelAnimationFrame(course); if (calme.matches || !neuf.vals) { vus = vals; dessiner(); return; }
      const n = vals.length, a = reprendre(de, n), t0 = performance.now(); (function pas(t) { const u = borne((t - t0) / 460), e = 1 - Math.pow(1 - u, 3); vus = u < 1 ? a.map((v, i) => v + (vals[i] - v) * e) : vals; dessiner(); if (u < 1) course = requestAnimationFrame(pas); })(t0);
    },
    // la courbe se trace, de gauche à droite
    tracer(duree = 900) { if (calme.matches || o.bougies) return; for (const x of [trait, ...autres.children]) { const l = x.getTotalLength ? x.getTotalLength() : 0; if (l) x.animate([{ strokeDasharray: `${l} ${l}`, strokeDashoffset: l }, { strokeDasharray: `${l} ${l}`, strokeDashoffset: 0 }], { duration: duree, easing: 'cubic-bezier(.3,.6,.2,1)' }); } aire.animate([{ opacity: 0 }, { opacity: 1 }], { duration: duree * .8, delay: duree * .3, fill: 'backwards' }); fin.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, delay: duree * .9, fill: 'backwards' }); },
    fermer() { taille.disconnect(); cancelAnimationFrame(course); },
    dessiner: () => { const l = hote.clientWidth, h = hote.clientHeight; W = l; H = h; s.setAttribute('viewBox', `0 0 ${W} ${H}`); s.setAttribute('width', W); s.setAttribute('height', H); dessiner(); },
    y: (v) => Y(v),
  };
}
