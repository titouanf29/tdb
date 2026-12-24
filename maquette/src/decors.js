// Les cinq mondes, en petits décors posés sur un socle. Quand on en change, l'ancien rentre dans le socle et le nouveau en sort, pièce par pièce.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { TAU, borne, vinyle, formes } from './matiere.js';
import { SIGNES } from './signes.js';

const pave = (l, h, p, r = 0.03) => new RoundedBoxGeometry(l, h, p, 4, Math.min(r, l / 2.01, h / 2.01, p / 2.01)).translate(0, h / 2, 0);
const cyl = (r1, r2, h, n = 48) => new THREE.CylinderGeometry(r1, r2, h, n).translate(0, h / 2, 0);

export function creerDecors({ reflet }) {
  const g = new THREE.Group(), memo = {}, V = (c, o) => (memo[c + JSON.stringify(o || '')] ||= vinyle(c, reflet, o));
  const M = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); return m; };

  // le socle : un galet plat, à la couleur du monde
  const R = 1.5, cote = vinyle(0x0f6a70, reflet, { rugueux: 0.6 }), dessusMat = vinyle(0xcde5e5, reflet, { rugueux: 0.7, brillant: 0.1 });
  const profil = [[0.001, -0.3], [R - 0.12, -0.3], [R - 0.05, -0.285], [R - 0.012, -0.24], [R, -0.18], [R, -0.12], [R - 0.012, -0.06], [R - 0.05, -0.015], [R - 0.12, 0]].map(([x, y]) => new THREE.Vector2(x, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(profil, 96), cote)); const tapis = new THREE.Mesh(new THREE.CircleGeometry(R - 0.12, 96), dessusMat); tapis.rotation.x = -Math.PI / 2; tapis.position.y = 0.002; g.add(tapis);

  // une ombre douce, sous chaque objet
  const flou = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.5, 'rgba(255,255,255,.5)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(k); })();
  const ombre = (l, p, f = 0.34) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(l, p), new THREE.MeshBasicMaterial({ map: flou, color: 0x031214, transparent: true, opacity: f, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.006; return m; };

  const piece = (signe, r, mat, mat2, ticks) => {
    const o = new THREE.Group(), e = r * 0.24, t = r * 0.045;
    const bordure = [[0.001, -e / 2], [r * 0.86, -e / 2], [r * 0.88, -e / 2 - t], [r * 0.97, -e / 2 - t], [r, -e / 2], [r, e / 2], [r * 0.97, e / 2 + t], [r * 0.88, e / 2 + t], [r * 0.86, e / 2], [0.001, e / 2]].map(([x, y]) => new THREE.Vector2(x, y));
    const rond = new THREE.Mesh(new THREE.LatheGeometry(bordure, 72), mat); rond.rotation.x = Math.PI / 2; o.add(rond);
    const f = formes(SIGNES[signe], r * 1.02); if (ticks) for (const x of [-0.12, 0.16]) for (const s of [-1, 1]) { const q = new THREE.Shape(); const X = x * r, Y = s * r * 0.57, l = r * 0.075, h = r * 0.1; q.moveTo(X - l, Y - h); q.lineTo(X + l, Y - h); q.lineTo(X + l, Y + h); q.lineTo(X - l, Y + h); f.push(q); }
    for (const s of [1, -1]) { const m = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: r * 0.05, curveSegments: 12, bevelEnabled: true, bevelSize: r * 0.014, bevelThickness: r * 0.02, bevelSegments: 3 }), mat2 || mat); m.position.z = s * (e / 2 - r * 0.01); if (s < 0) m.rotation.y = Math.PI; o.add(m); }
    return o;
  };
  const debout = (p, r, x, z, ry, rz = 0) => { const o = new THREE.Group(); p.position.y = r * 0.99; p.rotation.z = rz; o.add(p, ombre(r * 2.3, r * 0.9)); o.position.set(x, 0, z); o.rotation.y = ry; return o; };
  // un métal de jouet : il brille, mais garde toujours sa couleur
  const dore = (c, m = 0.35) => vinyle(c, reflet, { metalness: m, rugueux: 0.3, brillant: 0.9, envMapIntensity: 0.8 });
  const or = dore(0xffb21f), or2 = dore(0xffd669, 0.2), argent = dore(0xb9c9d0), argent2 = dore(0xf2f8fa, 0.2), cuivre = dore(0xe8814f), cuivre2 = dore(0xffbf9c, 0.2);
  const pile = (n, r, mat, x, z) => { const o = new THREE.Group(); for (let i = 0; i < n; i++) { const m = M(cyl(r, r, 0.07), mat, Math.sin(i * 2.1) * 0.014, i * 0.082, Math.cos(i * 1.7) * 0.014); o.add(m, M(new THREE.TorusGeometry(r, 0.012, 8, 48).rotateX(Math.PI / 2), mat, m.position.x, i * 0.082 + 0.065, m.position.z)); } o.add(ombre(r * 3, r * 3)); o.position.set(x, 0, z); return o; };

  const MONDES = {};
  /* ---- crypto : la pièce, le cristal, la chaîne de blocs ---- */
  { const btc = debout(piece('b', 0.52, or, or2, true), 0.52, -0.92, -0.28, 0.42, -0.12);
    const cristal = new THREE.Group(), bleu = vinyle(0x9db0ff, reflet, { flatShading: true, brillant: 0.7, rugueux: 0.25 }), bleu2 = vinyle(0x6f86f5, reflet, { flatShading: true, brillant: 0.7, rugueux: 0.25 }), t = new THREE.Group();
    const haut = M(new THREE.ConeGeometry(0.36, 0.56, 4).translate(0, 0.28, 0), bleu, 0, 0.02, 0), bas = M(new THREE.ConeGeometry(0.36, 0.36, 4).rotateX(Math.PI).translate(0, -0.18, 0), bleu2, 0, -0.03, 0); t.add(haut, bas); t.position.y = 0.62; cristal.add(t, ombre(0.8, 0.8, 0.26)); cristal.position.set(0.94, 0, -0.4); cristal.userData.vivre = (n) => { t.rotation.y = n * 0.7; t.position.y = 0.64 + Math.sin(n * 1.6) * 0.05; };
    const chaine = new THREE.Group(); [0, 1, 2].forEach((i) => { const a = 0.5 + i * 0.36, r = 1.16; const c = M(pave(0.24, 0.24, 0.24, 0.05), V(i === 1 ? 0xffffff : 0x8ea2ff), Math.sin(a) * r, 0, Math.cos(a) * r); c.rotation.y = a; chaine.add(c); if (i < 2) { const b = a + 0.18, l = M(new THREE.CapsuleGeometry(0.03, 0.12, 4, 10).rotateZ(Math.PI / 2), argent, Math.sin(b) * r, 0.12, Math.cos(b) * r); l.rotation.y = b; chaine.add(l); } });
    MONDES.crypto = [btc, cristal, chaine, pile(3, 0.17, or, -1.02, 0.52)]; }
  /* ---- Europe : la Bourse de Paris, la tour de l'horloge ---- */
  { const pierre = V(0xfff3df, { rugueux: 0.75, brillant: 0.08 }), pierre2 = V(0xf1dfc2, { rugueux: 0.8, brillant: 0.05 }), toit = V(0x3f7f86, { rugueux: 0.6 }), t = new THREE.Group();
    t.add(M(pave(1.16, 0.07, 0.72, 0.02), pierre2), M(pave(1.06, 0.07, 0.62, 0.02), pierre2, 0, 0.07), M(pave(0.86, 0.5, 0.36, 0.02), pierre2, 0, 0.14, -0.04));
    for (let i = 0; i < 6; i++) { const x = -0.44 + i * 0.176; t.add(M(cyl(0.042, 0.05, 0.5, 20), pierre, x, 0.14, 0.24), M(pave(0.12, 0.035, 0.12, 0.01), pierre, x, 0.64, 0.24)); }
    t.add(M(pave(1.08, 0.11, 0.64, 0.02), pierre, 0, 0.675)); const f = new THREE.Shape(); f.moveTo(-0.55, 0); f.lineTo(0.55, 0); f.lineTo(0, 0.25); t.add(M(new THREE.ExtrudeGeometry(f, { depth: 0.56, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 3 }).translate(0, 0, -0.28), pierre, 0, 0.8)); const f2 = new THREE.Shape(); f2.moveTo(-0.4, 0.035); f2.lineTo(0.4, 0.035); f2.lineTo(0, 0.205); t.add(M(new THREE.ShapeGeometry(f2), toit, 0, 0.8, 0.303));
    t.add(ombre(1.7, 1.2)); t.position.set(-0.82, 0, -0.5); t.rotation.y = 0.42;
    const h = new THREE.Group(); h.add(M(pave(0.34, 0.1, 0.34, 0.02), pierre2), M(pave(0.26, 0.92, 0.26, 0.02), pierre, 0, 0.08), M(pave(0.33, 0.33, 0.33, 0.03), pierre2, 0, 0.98), M(new THREE.ConeGeometry(0.235, 0.4, 4).rotateY(Math.PI / 4).translate(0, 0.2, 0), toit, 0, 1.31), M(new THREE.SphereGeometry(0.03, 12, 10), or, 0, 1.73));
    for (const x of [-0.07, 0, 0.07]) h.add(M(pave(0.022, 0.72, 0.02, 0.008), pierre2, x, 0.18, 0.13));
    for (const [rx, x, z] of [[0, 0, 0.168], [Math.PI / 2, 0.168, 0], [-Math.PI / 2, -0.168, 0]]) { const c = new THREE.Group(); c.add(new THREE.Mesh(new THREE.CircleGeometry(0.12, 32), V(0xffffff)), new THREE.Mesh(new THREE.TorusGeometry(0.122, 0.014, 8, 40), or)); const a = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.09).translate(0, 0.04, 0.004), new THREE.MeshBasicMaterial({ color: 0x062226 })), b = new THREE.Mesh(new THREE.PlaneGeometry(0.018, 0.066).translate(0, 0.03, 0.004), a.material); b.rotation.z = -2.1; c.add(a, b); c.rotation.y = rx; c.position.set(x, 1.145, z); h.add(c); }
    h.add(ombre(0.8, 0.8)); h.position.set(1.0, 0, -0.45); h.rotation.y = -0.4;
    MONDES.europe = [t, h, pile(3, 0.16, or, 1.12, 0.46)]; }
  /* ---- États-Unis : les gratte-ciel, un taxi jaune ---- */
  { const fenetres = (nx, ny, fond, jour) => { const k = document.createElement('canvas'); k.width = nx * 16; k.height = ny * 16; const x = k.getContext('2d'); x.fillStyle = fond; x.fillRect(0, 0, k.width, k.height); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { x.fillStyle = (i * 7 + j * 13 + i * j) % 5 < 2 ? '#FFE2A0' : jour; x.fillRect(i * 16 + 4, j * 16 + 3, 8, 10); } const t = new THREE.CanvasTexture(k); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; };
    const bloc = (l, h, p, nx, ny, c, jour, toit) => { const t = fenetres(nx, ny, c, jour), m = new THREE.MeshPhysicalMaterial({ map: t, emissive: 0xffffff, emissiveMap: t, emissiveIntensity: 0.42, roughness: 0.6, clearcoat: 0.2, envMap: reflet, envMapIntensity: 0.4, toneMapped: false }), d = V(toit); return new THREE.Mesh(new THREE.BoxGeometry(l, h, p).translate(0, h / 2, 0), [m, m, d, d, m, m]); };
    const a = new THREE.Group(), C = '#F3E4D0', J = '#8FB2C2', T = 0xf7ead6; a.add(bloc(0.56, 0.78, 0.46, 6, 9, C, J, T)); let y = 0.78; for (const [l, h, p, nx, ny] of [[0.42, 0.42, 0.34, 5, 5], [0.28, 0.24, 0.24, 3, 3]]) { const b = bloc(l, h, p, nx, ny, C, J, T); b.position.y = y; a.add(b); y += h; } a.add(M(cyl(0.05, 0.09, 0.12, 20), V(T), 0, y), M(cyl(0.008, 0.022, 0.3, 12), argent, 0, y + 0.1), ombre(1.1, 1)); a.position.set(-0.86, 0, -0.52); a.rotation.y = 0.35;
    const b = new THREE.Group(), b1 = bloc(0.4, 0.98, 0.38, 4, 11, '#B9483F', '#F2C9B0', 0xc65a4e), b2 = bloc(0.34, 0.62, 0.34, 4, 7, '#2F6F8E', '#BFE0EA', 0x3f86a8); b2.position.set(-0.42, 0, 0.12); b.add(b1, b2, M(cyl(0.09, 0.09, 0.13, 20), V(0x7a4a2e), 0.05, 1.03, 0), M(new THREE.ConeGeometry(0.11, 0.08, 20), V(0x5c3722), 0.05, 1.2, 0), ombre(1.2, 0.9)); b.position.set(1.02, 0, -0.5); b.rotation.y = -0.35;
    const taxi = new THREE.Group(), jaune = V(0xffc629), noir = V(0x122226), vit = V(0x1f3f47, { brillant: 1, rugueux: 0.15 }); taxi.add(M(pave(0.56, 0.15, 0.26, 0.06), jaune, 0, 0.055), M(pave(0.31, 0.14, 0.23, 0.05), vit, -0.02, 0.185), M(pave(0.27, 0.04, 0.215, 0.02), jaune, -0.02, 0.3), M(pave(0.09, 0.045, 0.06, 0.012), V(0xffffff), -0.02, 0.335)); for (const x of [-0.17, 0.17]) for (const z of [-0.12, 0.12]) taxi.add(M(new THREE.CylinderGeometry(0.066, 0.066, 0.05, 24).rotateX(Math.PI / 2), noir, x, 0.066, z), M(new THREE.CylinderGeometry(0.028, 0.028, 0.056, 16).rotateX(Math.PI / 2), argent, x, 0.066, z)); for (let i = 0; i < 9; i++) taxi.add(M(new THREE.PlaneGeometry(0.03, 0.028), i % 2 ? noir : V(0xffffff), -0.12 + i * 0.03, 0.135, 0.1315)); taxi.add(ombre(0.8, 0.5)); taxi.position.set(0.86, 0, 0.72); taxi.rotation.y = -0.62; taxi.userData.vivre = (n) => { taxi.position.y = Math.abs(Math.sin(n * 7)) * 0.006; };
    MONDES.usa = [a, b, taxi]; }
  /* ---- l'or et les matières premières : les lingots, le baril, le blé ---- */
  { const lingot = () => { const s = new THREE.Shape(); s.moveTo(-0.17, 0); s.lineTo(0.17, 0); s.lineTo(0.12, 0.17); s.lineTo(-0.12, 0.17); return new THREE.ExtrudeGeometry(s, { depth: 0.5, bevelEnabled: true, bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 4 }).translate(0, 0.018, -0.25); };
    const p = new THREE.Group(), poli = dore(0xffb21f, 0.45), geo = lingot(); for (const [x, y] of [[-0.4, 0], [0, 0], [0.4, 0], [-0.2, 0.205], [0.2, 0.205], [0, 0.41]]) { const m = M(geo, poli, x, y); m.rotation.y = (x * 7 + y * 3) % 1 * 0.05; p.add(m); } p.add(ombre(1.8, 1.1)); p.position.set(-0.86, 0, -0.34); p.rotation.y = 0.55;
    const f = new THREE.Group(), tole = V(0x274a63, { brillant: 0.6 }), profilB = [[0.001, 0], [0.27, 0], [0.29, 0.02], [0.29, 0.05], [0.272, 0.07], [0.272, 0.28], [0.288, 0.3], [0.288, 0.33], [0.272, 0.35], [0.272, 0.55], [0.288, 0.57], [0.288, 0.6], [0.272, 0.62], [0.272, 0.8], [0.29, 0.82], [0.29, 0.85], [0.27, 0.87], [0.262, 0.845], [0.001, 0.845]].map(([x, y]) => new THREE.Vector2(x, y)); f.add(new THREE.Mesh(new THREE.LatheGeometry(profilB, 56), tole), M(cyl(0.05, 0.05, 0.03, 20), argent, 0.12, 0.845, 0.06)); const goutte = new THREE.Shape(); goutte.moveTo(0, 0.13); goutte.bezierCurveTo(0.03, 0.06, 0.085, 0.02, 0.085, -0.04); goutte.absarc(0, -0.04, 0.085, 0, -Math.PI, true); goutte.bezierCurveTo(-0.085, 0.02, -0.03, 0.06, 0, 0.13); f.add(M(new THREE.ShapeGeometry(goutte, 20), V(0xffc24d), 0, 0.45, 0.276), ombre(0.95, 0.95)); f.position.set(1.0, 0, -0.42);
    const ble = new THREE.Group(), epi = V(0xf0c15a), tige = V(0xd9a441); [[-0.09, 0.62, 0.16], [0, 0.74, 0], [0.09, 0.6, -0.18]].forEach(([x, h, r]) => { const t = new THREE.Group(); t.add(M(cyl(0.012, 0.014, h, 8), tige)); for (let i = 0; i < 9; i++) { const q = M(new THREE.SphereGeometry(0.042, 12, 10), epi, (i % 2 ? 1 : -1) * 0.03, h - 0.16 + i * 0.03, 0); q.scale.set(0.8, 1.35, 0.8); q.rotation.z = (i % 2 ? -1 : 1) * 0.5; t.add(q); } t.position.x = x; t.rotation.z = r; ble.add(t); }); ble.add(ombre(0.5, 0.5)); ble.position.set(1.16, 0, 0.34); ble.userData.vivre = (n) => { ble.rotation.z = Math.sin(n * 1.3) * 0.035; };
    MONDES.or = [p, f, ble]; }
  /* ---- les devises : trois pièces, et une pile ---- */
  MONDES.devises = [debout(piece('euro', 0.52, or, or2), 0.52, -0.94, -0.24, 0.42, -0.08), debout(piece('dollar', 0.5, argent, argent2), 0.5, 0.98, -0.3, -0.42, 0.08), debout(piece('livre', 0.27, cuivre, cuivre2), 0.27, 1.14, 0.5, -0.5, 0.1), pile(4, 0.17, argent, -1.04, 0.52)];

  const u = g.userData = { choix: null, place: { crypto: [0.02, 0.2], europe: [0.12, 0.26], usa: [0.04, 0.22], or: [0.1, 0.2], devises: [0.03, 0.2] }, taille: 0.8 }, objets = [];
  for (const id in MONDES) MONDES[id].forEach((o, i) => { const e = new THREE.Group(); e.position.copy(o.position); o.position.set(0, 0, 0); e.add(o); e.visible = false; g.add(e); objets.push({ e, o, id, i, v: 0, w: 0, depuis: -9 }); });
  const cA = new THREE.Color(0x0f6a70), cB = new THREE.Color(0xcde5e5), nA = new THREE.Color(), nB = new THREE.Color();
  u.choisir = (id, t, couleur, clair, aussitot) => { if (id === u.choix && !aussitot) return; u.choix = id; nA.set(couleur); nB.set(clair); for (const q of objets) { q.depuis = t + (q.id === id ? 0.2 + q.i * 0.09 : q.i * 0.03); if (aussitot) { q.v = q.id === id ? 1 : 0; q.w = 0; } } if (aussitot) { cA.copy(nA); cB.copy(nB); } };
  u.animer = (dt, t, calme) => {
    const h = Math.min(dt, 0.04), k = calme ? 1 : 1 - Math.exp(-h * 7); cA.lerp(nA, k); cB.lerp(nB, k); cote.userData.teindre(cA); dessusMat.userData.teindre(cB);
    for (const q of objets) {
      const la = q.id === u.choix ? 1 : 0; if (t >= q.depuis || calme) { if (calme) { q.v = la; q.w = 0; } else for (let i = 0; i < 3; i++) { q.w += ((la - q.v) * (la ? 170 : 260) - q.w * (la ? 13 : 30)) * h / 3; q.v += q.w * h / 3; } }
      const v = borne(q.v, 0, 1.4); q.e.visible = v > 0.012; if (!q.e.visible) continue;
      q.e.scale.set(0.35 + 0.65 * v, v, 0.35 + 0.65 * v); q.e.rotation.y = (1 - v) * 1.1; if (q.o.userData.vivre && !calme) q.o.userData.vivre(t);
    }
  };
  // où poser une étiquette : au-dessus du grand objet de gauche (0), puis de celui de droite (1)
  const HAUTS = { crypto: [1.06, 1.24], europe: [1.12, 1.74], usa: [1.86, 1.3], or: [0.68, 0.92], devises: [1.06, 1.02] };
  u.sommet = (k, v) => { const q = objets.find((x) => x.id === u.choix && x.i === k); return q ? v.set(q.e.position.x, HAUTS[u.choix][k], q.e.position.z).applyMatrix4(g.matrixWorld) : null; };
  u.fini = () => objets.every((q) => Math.abs((q.id === u.choix ? 1 : 0) - q.v) < 0.004 && Math.abs(q.w) < 0.02);
  return g;
}
