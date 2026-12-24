// Nord à plat, mais vivant : le même corps qu'en 3D, dessiné en quelques formes, et mené par la même âme. Pour les appareils modestes, et en attendant la 3D.
import { creerAme, CORPS, surface, YEUX, REPOS, APPUI, borne, TAU } from './ame.js';
import { SILHOUETTE } from './plate.js';

const f = (v) => v.toFixed(2), deg = 180 / Math.PI; let numero = 0;
const g = (nom, dedans) => `<g data-p="${nom}">${dedans}</g>`;
// un point du corps, vu après un quart de tour : ce qui est de côté se resserre, ce qui est derrière disparaît
const tourne = (x, z, ry) => [x * Math.cos(ry) + z * Math.sin(ry), z * Math.cos(ry) - x * Math.sin(ry)];

function dessin(id) {
  const moufle = '<ellipse cy="15" rx="12.5" ry="21.5"/>', jambe = '<rect x="-16.5" y="-8" width="33" height="32" rx="14"/><ellipse cy="21" rx="18" ry="9" fill="#F8A828"/>';
  return `<svg viewBox="-117 -134 234 234" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#FFC548"/><stop offset=".55" stop-color="#FDB02B"/><stop offset="1" stop-color="#E88A1A"/></linearGradient><clipPath id="${id}c"><path d="${SILHOUETTE}"/></clipPath></defs>
${g('ombre', '<ellipse cy="97" rx="70" ry="9" fill="#021417" opacity=".34"/>')}${g('tout', `${g('derriere', '')}${g('tronc', `${g('aiguille', '<path d="M0 -53Q15 -30 16.500 0H-16.500Q-15 -30 0 -53Z" fill="#FF5C33"/><path d="M0 53Q15 30 16.500 0H-16.500Q-15 30 0 53Z" fill="#FFF4E0"/><circle r="6" fill="#C98A3A"/>')}${g('dos', '')}
<path d="${SILHOUETTE}" fill="url(#${id})"/><g clip-path="url(#${id}c)"><path d="M-90 13Q0 24 90 13V38Q0 50 -90 38Z" fill="var(--foulard,#0F6A70)"/></g><path d="M-82 14Q-85 26 -80 37M82 14Q85 26 80 37" fill="none" stroke="var(--foulard,#0F6A70)" stroke-width="7" stroke-linecap="round"/>
${g('joues', '<ellipse data-j="-1" rx="14" ry="9"/><ellipse data-j="1" rx="14" ry="9"/>')}
${g('noeud', `<g fill="var(--foulard,#0F6A70)" stroke="rgba(6,34,38,.16)" stroke-width="1">${g('pan1', '<path d="M-6 0L4 44Q-6 50 -15 43L-10 0Z" transform="translate(4 0)"/>')}${g('pan0', '<path d="M-7 0L-5 38Q6 47 15 38L8 0Z"/>')}<rect x="-13.500" y="-14" width="27" height="25" rx="11"/></g>`)}
${[-1, 1].map((s) => g(`oeil${s}`, `<g data-o="ouvert"><ellipse rx="9.800" ry="16.500"/><g fill="#fff"><circle cx="3.200" cy="-6.600" r="3.600"/><circle cx="-3.400" cy="6.600" r="1.600"/></g></g><path data-o="rit" d="M-9.800 3.500A9.800 9.800 0 0 1 9.800 3.500" fill="none" stroke="#06181B" stroke-width="6" stroke-linecap="round"/><path data-o="dort" d="M-9.800 -3A9.800 9.800 0 0 0 9.800 -3" fill="none" stroke="#06181B" stroke-width="6" stroke-linecap="round"/>`)).join('')}
${g('bouche', '<path data-o="sourit" d="M-6 -1Q0 5.500 6 -1" fill="none" stroke="#06181B" stroke-width="3.400" stroke-linecap="round"/><g data-o="parle"><path d="M-9.200 -1.500Q0 -4 9.200 -1.500Q9.600 10 0 10Q-9.600 10 -9.200 -1.500Z"/><ellipse cy="6" rx="5" ry="3" fill="#F2674A"/></g>')}
${g('bonnet', '<path d="M-64 -40C-58 -78 -36 -112 4 -120C40 -127 84 -118 98 -92C106 -78 106 -68 101 -58C94 -76 74 -84 52 -80C62 -66 66 -54 64 -40Z" fill="var(--foulard,#0F6A70)"/><path d="M52 -80C40 -78 30 -72 24 -64" fill="none" stroke="rgba(6,34,38,.2)" stroke-width="2.500" stroke-linecap="round"/><rect x="-73" y="-52" width="146" height="19" rx="9.500" fill="#FFF3DD"/><path d="M-58 -52V-33M-44 -52V-33M-30 -52V-33M-16 -52V-33M-2 -52V-33M12 -52V-33M26 -52V-33M40 -52V-33M54 -52V-33" stroke="rgba(120,80,20,.16)" stroke-width="2"/><circle cx="101" cy="-54" r="13.500" fill="#FFF3DD"/>')}${g('devant', '')}`)}${g('avant', '')}`)}
<g data-p="reserve" hidden>${[0, 1].map((i) => g(`bras${i}`, `<g fill="#F2A022">${moufle}</g>`) + g(`jambe${i}`, `<g fill="#EE9A20">${jambe}</g>`)).join('')}</g></svg>`;
}

export function creerPantin(hote) {
  const id = 'pa' + ++numero, w = document.createElement('div'); w.className = 'pantin'; w.setAttribute('aria-hidden', 'true'); w.innerHTML = dessin(id); if (hote) hote.append(w);
  const p = {}; for (const x of w.querySelectorAll('[data-p]')) p[x.dataset.p] = x; const o = (e, n) => e.querySelector(`[data-o="${n}"]`), yeux = [-1, 1].map((s) => ({ s, e: p['oeil' + s], ouvert: o(p['oeil' + s], 'ouvert'), rit: o(p['oeil' + s], 'rit'), dort: o(p['oeil' + s], 'dort') })), sourit = o(p.bouche, 'sourit'), parle = o(p.bouche, 'parle'), joues = [...p.joues.children];
  p.reserve.remove(); const ranger = (e, ou) => { if (e.parentNode !== ou) ou.append(e); }, tr = (e, t) => { if (e._t !== t) { e._t = t; e.setAttribute('transform', t); } }, voir = (e, oui) => { if (e._v !== oui) { e._v = oui; e.style.display = oui ? '' : 'none'; } }, pale = (e, v) => { const q = v.toFixed(2); if (e._o !== q) { e._o = q; e.style.opacity = q; } };
  joues.forEach((j) => j.setAttribute('fill', '#FF6A4A'));
  const u = creerAme(); u.element = w; u.ombre = 1; u.ry = 0;
  u.animer = (dt, t, opt = {}) => {
    const k = u.vivre(dt, t, opt), ry = (opt.ry || 0) + k.tourne, e = k.ecrase, C = Math.cos(ry), S = Math.sin(ry), devant = C > 0.05, etroit = Math.hypot(CORPS.a * C, CORPS.c * S) / CORPS.a;
    tr(p.tout, `translate(0 ${f(-k.saut * 100)})`); tr(p.tronc, `translate(0 ${f(-e * 72)}) rotate(${f(-k.penche * deg)}) scale(${f((1 - e * 0.55) * etroit)} ${f(1 + e)})`); const dx = 1 / etroit; // le visage n'est pas resserré avec le corps
    const saut = borne(k.saut); tr(p.ombre, `translate(0 ${f(5.6 * saut)}) scale(${f(1 - 0.42 * saut)} 1)`); pale(p.ombre, u.ombre * (1 - 0.6 * saut)); voir(p.ombre, u.ombre > 0.02);
    // les yeux glissent sur la surface quand il tourne la tête
    for (const y of yeux) {
      const x = y.s * YEUX.x + k.gx * 0.09, h = YEUX.y + k.gy * 0.075, [X, Z] = tourne(x, surface(x, h), ry), phi = Math.atan2(X, Z), vu = Math.abs(phi) < 1.42, i = y.s < 0 ? 0 : 1, clin = k.clin && y.s > 0, serre = Math.max(0.22, Math.cos(phi * 0.92));
      voir(y.e, vu); if (!vu) continue; tr(y.e, `translate(${f(X * 100 * dx)} ${f(-h * 100)}) rotate(${f(-y.s * k.sourcil * deg)}) scale(${f(serre * dx)} 1)`);
      voir(y.ouvert, !k.rieur && !k.dodo && !clin && !(k.ouvert < 0.3 && k.bras[i].voile > 0.7)); voir(y.rit, (k.rieur && !k.dodo) || clin); voir(y.dort, k.dodo); tr(y.ouvert, `scale(${f(k.taille * (1 + 0.16 * (1 - borne(k.ouvert))))} ${f(Math.max(0.09, k.ouvert) * k.taille)})`);
    }
    { const [X, Z] = tourne(0, surface(0, 0.02), ry), vu = Z > 0.16; voir(p.bouche, vu); if (vu) { const v = k.voix, gr = k.rieur ? 1.28 : 1.06, ouv = v > 0.14; tr(p.bouche, `translate(${f(X * 100 * dx)} ${f(-1.5)}) scale(${f(Math.max(0.3, Z / 0.66) * dx)} 1)`); voir(sourit, !ouv); voir(parle, ouv); if (ouv) tr(parle, `scale(${f((0.86 + 0.2 * v) * k.rond * gr * (k.large > 1 ? 1 + (k.large - 1) * 0.5 : 1))} ${f(Math.max(0.2, v) * (k.rond < 1 && k.large === 1 ? 1.25 : 1) * gr * k.large)})`); } }
    joues.forEach((j, i) => { const s = i ? 1 : -1, [X, Z] = tourne(s * 0.5, surface(0.5, -0.08), ry); voir(j, Z > 0.05 && k.joue > 0.03); tr(j, `translate(${f(X * 100 * dx)} 8) scale(${f(Math.max(0.2, borne(Z / 0.5)) * dx)} 1)`); pale(j, k.joue * 0.42); });
    { const [X, Z] = tourne(0.4, surface(0.4, -0.235, 0.05), ry); voir(p.noeud, Z > -0.12); tr(p.noeud, `translate(${f(X * 100 * dx)} 28) rotate(8) scale(${f(Math.max(0.4, borne(Z / 0.55 + 0.25)) * dx)} 1)`); for (let i = 0; i < 2; i++) tr(p['pan' + i], `translate(0 4) rotate(${f(-((i ? -0.05 : 0.42) + k.pans[i]) * deg)}) scale(1 ${f(Math.cos(borne(k.pansX - 0.1, -0.3, 1)))})`); }
    { const [X] = tourne(REPOS.aiguille[0], REPOS.aiguille[2], ry), v = borne(k.bonnet); voir(p.aiguille, v < 0.92); tr(p.aiguille, `translate(${f(X * 100 * dx)} -78) rotate(${f(-k.theta * deg)}) scale(${f(Math.max(0.01, 1 - v) * dx)} ${f(Math.max(0.01, 1 - v))})`); voir(p.bonnet, k.bonnet > 0.02); if (k.bonnet > 0.02) tr(p.bonnet, `translate(${f(S * 10)} ${f(-(1 - k.bonnet) * 50)}) scale(${f(0.4 + 0.6 * k.bonnet)} ${f(k.bonnet)})`); }
    // les bras et les jambes passent devant ou derrière, selon où ils pointent
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1, m = k.bras[i], v = m.voile, x = s * 0.27, z = surface(x, 0.08, 0.085), bx = s * REPOS.bras[0], X3 = bx + (x - bx) * v, Y3 = REPOS.bras[1] + (0.29 - REPOS.bras[1]) * v, Z3 = REPOS.bras[2] + (z - REPOS.bras[2]) * Math.sin(borne(v) * Math.PI / 2), [X, Z] = tourne(X3, Z3, ry), b = p['bras' + i], av = Math.cos(m.avant), lv = (-m.leve * (1 - v) + s * 0.5 * v) * (C < 0 ? -1 : 1);
      ranger(b, Z > 0.02 || v > 0.3 || m.avant < -0.45 ? p.devant : p.dos); tr(b, `translate(${f(X * 100 * dx)} ${f(-Y3 * 100)}) rotate(${f(-lv * deg)}) scale(${f((1 + 0.36 * v) * dx)} ${f((1 + 0.36 * v) * (0.34 * Math.sign(av || 1) + 0.66 * av))})`);
      const q = k.assis, [lx, lz] = tourne(s * (REPOS.jambe[0] - 0.02 * q), REPOS.jambe[2] + 0.42 * q, ry), j = p['jambe' + i]; ranger(j, q > 0.4 ? p.avant : p.derriere); tr(j, `translate(${f(lx * 100)} ${f(-(REPOS.jambe[1] + 0.02 * q) * 100 + 4 * q)}) rotate(${f((q > 0.4 ? s * -4 : -S * k.jambes[i] * 30))}) scale(1 ${f((0.78 + 0.22 * Math.cos(k.jambes[i] * 1.15)) * (1 - 0.06 * q))})`); void lz;
    }
    void devant;
  };
  // où le poser : le centre de son corps, en pixels, et son rayon
  u.placer = (x, y, R, rz = 0, plus = '') => { const d = R / 1.01 * 2.34; w.style.width = w.style.height = d.toFixed(1) + 'px'; w.style.transform = `translate(${(x - d / 2).toFixed(1)}px,${(y - d * 0.5726).toFixed(1)}px)${rz ? ` rotate(${(-rz * deg).toFixed(1)}deg)` : ''}${plus}`; };
  u.animer(0.016, 0, { calme: true });
  return u;
}
export { APPUI, TAU };
