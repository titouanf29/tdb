// La même scène que la 3D, en version légère : un téléphone en HTML, Nord en pantin, un petit socle. Mêmes ordres, mêmes poses. Rien à télécharger de plus.
import { creerPantin } from './pantin.js';
import { borne, Ressort, APPUI, recopier } from './ame.js';
import { uni, svg, CADRE } from '../marque/logo.js';

const TEL = { l: 414, h: 866 }, LOIN = { x: 0, y: -3, z: 0, rx: 0, ry: 0, rz: 0, h: 0.4 }, OBJETS = ['tel', 'nord', 'piece', 'socle'];
// le haut des deux grands objets, sur la photo de chaque petit monde (480 x 390)
const SOMMETS = { crypto: [[148, 185], [331, 174]], europe: [[165, 166], [337, 100]], usa: [[154, 112], [329, 157]], or: [[161, 247], [326, 203]], devises: [[148, 185], [333, 190]] };
const boite = (c) => { const e = document.createElement('div'); e.className = c; e.setAttribute('aria-hidden', 'true'); return e; };

export function creerScenePlate({ ecran, dessinSocle }) {
  const toile = boite('theatre-plat'), socle = boite('socle-plat'), tel = document.createElement('div'), dos = boite('dos-plat'); tel.className = 'telephone-plat'; tel.append(dos); toile.append(socle, tel);
  dos.innerHTML = '<svg viewBox="0 0 414 866"><rect x="62" y="52" width="290" height="84" rx="42" fill="#07343A"/><circle cx="104" cy="94" r="27" fill="#0A0D0E" stroke="#D8A45C" stroke-width="4"/><circle cx="184" cy="94" r="27" fill="#0A0D0E" stroke="#D8A45C" stroke-width="4"/>' + svg(uni('#D8A45C', 'dos-plat'), ...CADRE, ' x="132" y="350" width="150" height="170"') + '</svg>';
  const brin = boite('brin-plat'), noeudCorde = boite('noeud-plat'); brin.style.display = noeudCorde.style.display = 'none'; toile.append(brin, noeudCorde); const nord = creerPantin(toile), corps = nord.element;
  const etat = { tel: { x: 0, y: -3, z: 0, rx: 0, ry: -0.9, rz: 0, h: 0.8 }, nord: { x: 0.2, y: 1.6, z: 3, rx: 0, ry: 0, rz: 0, h: 0.2 }, piece: { ...LOIN }, socle: { ...LOIN }, sur: 0 }, pointeur = { x: 0, y: 0, tx: 0, ty: 0 }, sec = { rx: new Ressort(0, 90, 7), ry: new Ressort(0, 90, 7), rz: new Ressort(0, 90, 7), y: new Ressort(0, 110, 8) };
  let L = 1, H = 1, visible = { tel: true, nord: true, socle: false }, presence = null, xa = null, ya = 0, vx = 0, vy = 0, choix = '', fini = false, couleur = '', tourA = 0, tourD = 0, courant = null, foulard = '';
  const T = { x: 0, y: 0, k: 1, rz: 0, sx: 1 }, N = { x: 0, y: 0, R: 1, rz: 0 }, S = { x: 0, y: 0, d: 1 }, tr = (e, t) => { if (e._t !== t) { e._t = t; e.style.transform = t; } }, voir = (e, oui) => { if (e._v !== oui) { e._v = oui; e.style.display = oui ? '' : 'none'; } };
  const px = (s) => [(s.x + 1) / 2 * L, (1 - s.y) / 2 * H], pt = (u, v) => { const a = u * TEL.l / 2 * T.k * T.sx, b = -v * TEL.h / 2 * T.k, c = Math.cos(T.rz), s = Math.sin(T.rz); return [T.x + a * c + b * s, T.y - a * s + b * c]; };

  // sa corde : son foulard qui s'allonge, noué au coin du téléphone
  function tendre(c, R) {
    voir(brin, !!c); voir(noeudCorde, !!c); if (!c) return; const [ax, ay] = c.a, [bx, by] = c.b, l = Math.hypot(bx - ax, by - ay), e = R * 0.15, d = R * 0.34 * (c.noeud ?? 1);
    brin.style.width = e.toFixed(1) + 'px'; brin.style.height = l.toFixed(1) + 'px'; tr(brin, `translate(${(ax - e / 2).toFixed(1)}px,${ay.toFixed(1)}px) rotate(${(Math.atan2(ax - bx, by - ay) * 57.2958).toFixed(2)}deg)`); noeudCorde.style.width = noeudCorde.style.height = d.toFixed(1) + 'px'; tr(noeudCorde, `translate(${(ax - d / 2).toFixed(1)}px,${(ay - d / 2).toFixed(1)}px)`);
  }
  function image(dt, t, cible, o) {
    const k = 1 - Math.exp(-dt * (o.vif || 5)), vie = o.calme ? 0 : 1, libre = vie * (1 - (o.plein || 0)); for (const n of OBJETS) for (const c in cible[n]) { const d = (cible[n][c] - etat[n][c]) * k; if (d === d) etat[n][c] += d; } etat.sur += ((cible.sur || 0) - etat.sur) * k; if (etat.sur < 0.001) etat.sur = 0;
    for (const n in sec) sec[n].pas(Math.min(dt, 0.05)); pointeur.x += (pointeur.tx - pointeur.x) * (1 - Math.exp(-dt * 4)); pointeur.y += (pointeur.ty - pointeur.y) * (1 - Math.exp(-dt * 4));
    voir(tel, visible.tel);
    if (visible.tel) {
      const e = etat.tel, [x, y] = px(e), tour = tourD ? borne((t - tourA) / tourD) : 1, ry = e.ry + (tour < 1 ? Math.PI * 2 * (1 - Math.pow(1 - tour, 3)) : 0) + sec.ry.v * 0.3 * libre, c = Math.cos(ry); T.x = x; T.y = y - (Math.sin(t * 0.9) * 0.0026 * H + sec.y.v * 0.03 * H) * libre; T.k = e.h * H / TEL.h; T.rz = e.rz * 0.8 + sec.rz.v * 0.12 * libre; T.sx = Math.max(0.04, Math.abs(c)) * (1 - 0.02 * sec.rx.v * libre);
      tr(tel, `translate(${(T.x - TEL.l / 2).toFixed(1)}px,${(T.y - TEL.h / 2).toFixed(1)}px) rotate(${(-T.rz * 57.2958).toFixed(2)}deg) scale(${(T.k * T.sx).toFixed(4)},${T.k.toFixed(4)})`); voir(dos, c < 0);
    }
    const la = visible.socle && etat.socle.y > -1.72; voir(socle, la); if (la) { const [x, y] = px(etat.socle); S.x = x; S.y = y; S.d = etat.socle.h * H; const s = S.d / 300; tr(socle, `translate(${(x - 150).toFixed(1)}px,${(y - 150).toFixed(1)}px) scale(${s.toFixed(4)})`); }
    voir(corps, visible.nord); if (!visible.nord) return;
    const w = la ? etat.sur : 0; let [x, y] = px(etat.nord), R = etat.nord.h * H / 2, rz = etat.nord.rz, ry = etat.nord.ry, posture = 'debout', devant = etat.nord.z > -1, ombre = 1;
    const v = o.vie ? o.vie() : null; tendre(v && v.corde, v ? v.R : 1); if (v && v.w > 0) { x += (v.x - x) * v.w; y += (v.y - y) * v.w; R += (v.R - R) * v.w; rz += (v.rz - rz) * v.w; ry += (v.ry - ry) * v.w; if (v.w > 0.5) { posture = v.posture; devant = v.devant; ombre = v.ombre; } }
    if (w > 0) { // il saute sur le socle, ou en redescend
      const D = S.d * 0.27; x += (S.x - x) * w; y += (S.y + S.d * 0.02 - D * APPUI.debout - y) * w - Math.sin(Math.PI * w) * 0.85 * R * vie; R += (D - R) * w; }
    if (xa !== null && dt > 0) { const f = 1 - Math.exp(-dt * 12); vx += (borne((x - xa) / dt / R * 0.17, -2.4, 2.4) * (1 - w) - vx) * f; vy += (borne((ya - y) / dt / R * 0.17, -2.4, 2.4) * (1 - w) - vy) * f; } xa = x; ya = y; const rapide = o.roule ? -vx : vx;
    let taille = 1; if (presence) { const f = borne((t - presence.t) / presence.duree); taille = presence.revient ? 1 - Math.pow(1 - f, 3) : 1 - f * f; if (f >= 1) { if (presence.revient) presence = null; else presence.fait = true; } }
    N.x = x; N.y = y; N.R = R; N.rz = rz; corps.style.zIndex = devant ? 3 : 0; nord.posture = posture; nord.ombre = ombre; voir(corps, taille > 0.01);
    let cap = 0.32, regard = [pointeur.x * 0.25 * vie, -pointeur.y * 0.25 * vie]; if (o.vise) { const dx = o.vise[0] - x, dy = y - o.vise[1]; cap = Math.atan2(dx, dy) - rz; if (cap < -Math.PI) cap += 2 * Math.PI; cap = -cap; regard = [borne(dx / (0.24 * Math.max(L, 700)), -1, 1), borne(dy / (0.3 * H), -1, 1)]; if (Math.cos(rz) < 0) regard = [-regard[0], -regard[1]]; }
    nord.animer(dt, t, { cap, regard, calme: o.calme, vx: rapide, vy: o.roule ? 0 : vy, ry: ry + (borne(rapide * 0.42, -1, 1) + pointeur.x * 0.16) * vie }); nord.placer(x, y + (1 - taille) * R * 0.7, R * Math.max(0.01, taille), rz);
  }

  return {
    sorte: 'plat', toile, taille(l, h) { L = l; H = h; }, image, etat, nord, tel, pointeur, pt, ptDe(p, u, v) { const [x, y] = px(p), k = p.h * H / TEL.h, rz = p.rz * 0.8, a = u * TEL.l / 2 * k * Math.max(0.04, Math.abs(Math.cos(p.ry))), b = -v * TEL.h / 2 * k, c = Math.cos(rz), s = Math.sin(rz); return [x + a * c + b * s, y - a * s + b * c]; }, get visible() { return visible; }, get mondeCourant() { return courant; }, get foulard() { return foulard; },
    prechauffer: () => Promise.resolve(), installer() { ecran.hidden = false; ecran.style.transform = ecran.style.visibility = ''; tel.prepend(ecran); }, reprendre(v) { for (const n of OBJETS) Object.assign(etat[n], v.etat[n]); etat.sur = v.etat.sur; Object.assign(pointeur, v.pointeur); recopier(v.ame, nord); },
    get inclinaison() { return T.rz; }, get largeurTel() { return TEL.l * T.k; }, get nordVisible() { return visible.nord; },
    montrer(v) { tendre(null); visible = { tel: false, nord: false, socle: false, ...v }; xa = null; vx = vy = 0; },
    humeur(h, t, sens, duree) { nord.dire(h, t, sens, duree); }, humeurDeNord: () => nord.humeur, ame: nord,
    secouer(o) { for (const n in o) if (sec[n]) sec[n].w += o[n] * (n === 'y' ? -12 : 8); }, tour(t, d = 1.5) { tourA = t; tourD = d; },
    eclipser(t, duree = 0.12) { presence = { t, duree }; }, parti: () => !!presence?.fait, revenir(t, duree = 0.42) { presence = { t, duree, revient: true }; },
    monde(m, t, aussitot) { courant = m; foulard = m.couleur; if (m.id !== choix || m.couleur !== couleur) { choix = m.id; couleur = m.couleur; socle.style.setProperty('--c', m.couleur); socle.innerHTML = dessinSocle ? dessinSocle(m.id) : ''; if (!aussitot && fini) socle.classList.remove('monte'), void socle.offsetWidth, socle.classList.add('monte'); } fini = true; toile.style.setProperty('--foulard', m.couleur); },
    nouer(c) { foulard = c; toile.style.setProperty('--foulard', c); },
    poser(c) { for (const n of OBJETS) if (c[n]) Object.assign(etat[n], c[n]); if ('sur' in c) etat.sur = c.sur; xa = null; },
    ou() { return [N.x, N.y]; }, rayon: () => N.R, tete: () => [N.x - Math.sin(N.rz) * N.R * 0.8, N.y - Math.cos(N.rz) * N.R * 0.8],
    sommets: () => (visible.socle && etat.sur > 0.93 && SOMMETS[choix] ? SOMMETS[choix].map(([a, b]) => [S.x + (a - 240) * S.d / 300, S.y + (b - 296) * S.d / 300]) : null),
    cadreTel() { const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => pt(u, v)), X = q.map((a) => a[0]), Y = q.map((a) => a[1]); return [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)]; },
    ombrer() {}, alleger: () => false, portrait: () => null, refaire() {}, fermer() { toile.remove(); },
  };
}
