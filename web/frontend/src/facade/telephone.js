// Le téléphone : un cadre en métal au vrai profil, une vitre bombée au bord, des boutons, un dos en verre dépoli. L'écran, lui, est du vrai HTML.
import * as THREE from 'three';
import { TEL } from './mesures.js';

const TAU = Math.PI * 2;
// le tour d'un rectangle arrondi : [x, y, normale x, normale y]. « crans » ajoute des points sur les grands côtés, pour y poser une bande.
function tour(w, h, r, coin = 14, crans = []) {
  const X = w / 2 - r, Y = h / 2 - r, P = [], cote = (x, s) => crans.map((y) => y * s).filter((y) => Math.abs(y) < Y).sort((a, b) => (a - b) * s).forEach((y) => P.push([x, y, Math.sign(x), 0]));
  const arc = (cx, cy, a) => { for (let i = 0; i <= coin; i++) { const t = a + i / coin * TAU / 4; P.push([cx + Math.cos(t) * r, cy + Math.sin(t) * r, Math.cos(t), Math.sin(t)]); } };
  arc(X, Y, 0); arc(-X, Y, TAU / 4); cote(-w / 2, -1); arc(-X, -Y, TAU / 2); arc(X, -Y, TAU * 0.75); cote(w / 2, 1); return P;
}
// un profil promené le long du tour : [retrait, z, normale vers le dehors, normale en z]
function ruban(P, profil, bande) {
  const n = P.length, m = profil.length, pos = [], nor = [], un = [], deux = [];
  for (const [x, y, nx, ny] of P) for (const [e, z, a, b] of profil) { const l = Math.hypot(a, b) || 1; pos.push(x - nx * e, y - ny * e, z); nor.push(nx * a / l, ny * a / l, b / l); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = (i + 1) % n * m + j; (bande && bande(P[i], P[(i + 1) % n]) ? deux : un).push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex([...un, ...deux]);
  if (deux.length) { g.addGroup(0, un.length, 0); g.addGroup(un.length, deux.length, 1); } return g;
}
// un quart de rond, du dessus (retrait e0, hauteur z0) jusqu'au flanc (e1, z1)
const quart = (e0, z0, e1, z1, n) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n * TAU / 4, s = Math.sin(t), c = Math.cos(t); return [e0 + (e1 - e0) * s, z1 + (z0 - z1) * c, s, c]; });

export function rectArrondi(w, h, r, n = 14) { const s = new THREE.Shape(); tour(w, h, r, n).forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); return s; }
const plaque = (w, h, r) => new THREE.ShapeGeometry(rectArrondi(w, h, r));

// ce que la vitre renvoie : deux fenêtres floues qui glissent quand il tourne, et un voile qui fonce les bords
function peindre(l, h, dessin) { const c = document.createElement('canvas'); c.width = l; c.height = h; dessin(c.getContext('2d'), l, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
const glace = () => peindre(256, 256, (x, l, h) => { x.fillStyle = '#000'; x.fillRect(0, 0, l, h); x.filter = 'blur(5px)'; x.translate(l / 2, h / 2); x.transform(1, 0, -0.42, 1, 0, 0); for (const [a, e, f] of [[-46, 62, 0.95], [28, 15, 0.7]]) { const d = x.createLinearGradient(0, -h * 0.6, 0, h * 0.6); d.addColorStop(0, `rgba(255,255,255,${f})`); d.addColorStop(0.62, `rgba(255,255,255,${f * 0.35})`); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(a - e / 2, -h, e, h * 2); } });
const voile = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uVoile: { value: 0.1 }, uCorps: { value: new THREE.Vector4(0, 0, 1, 0) } }, vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: 'varying vec2 vP; uniform float uVoile; uniform vec4 uCorps; void main() { float k = smoothstep(0.35, 1.0, clamp(0.5 + vP.x * 0.17 - vP.y * 0.085, 0.0, 1.0)); vec2 d = (vP - uCorps.xy) / uCorps.z; float s = uCorps.w * exp(-1.5 * dot(d, d)); gl_FragColor = vec4(0.004, 0.05, 0.062, 1.0 - (1.0 - uVoile * k) * (1.0 - s)); }' });

export function telephone({ reflet, marque }) {
  const g = new THREE.Group(), { w, h, d, r, cadre } = TEL, t = d / 2, M = (geo, mat, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); g.add(m); return m; };
  const metal = new THREE.MeshStandardMaterial({ color: 0x9c958b, metalness: 1, roughness: 0.32 }), arete = new THREE.MeshStandardMaterial({ color: 0xd6cfc4, metalness: 1, roughness: 0.16 }), bandeau = new THREE.MeshStandardMaterial({ color: 0x5d584f, metalness: 0.2, roughness: 0.6 });
  const noir = new THREE.MeshStandardMaterial({ color: 0x040607, metalness: 0, roughness: 0.08, envMapIntensity: 1.5 }), creux = new THREE.MeshBasicMaterial({ color: 0x050607 });
  // le cadre : un flanc à peine bombé, entre deux arêtes polies ; une fine bande le coupe en quatre endroits, comme sur un vrai
  const yb = h / 2 - 0.92, eb = 0.022, P = tour(w, h, r, 16, [yb - eb, yb + eb, -yb - eb, -yb + eb]), bande = (a, b) => a[3] === 0 && b[3] === 0 && Math.abs(Math.abs((a[1] + b[1]) / 2) - yb) < eb * 0.6, c = 0.052;
  M(ruban(P, [[0, t - c, 1, 0.09], [-0.003, (t - c) * 0.5, 1, 0.04], [-0.004, 0, 1, 0], [-0.003, -(t - c) * 0.5, 1, -0.04], [0, -t + c, 1, -0.09]], bande), [metal, bandeau]);
  const levre = [[0.03, t - 0.003, 0, 1], ...quart(0.018, t - 0.003, 0, t - c, 6)]; M(ruban(P, levre), arete); M(ruban(P, levre.map(([e, z, a, b]) => [e, -z, a, -b]).reverse()), arete);
  // la vitre : son bord s'arrondit, et c'est lui qui accroche la lumière
  const rond = (z, s) => { const q = quart(0.066, t + 0.014, 0.034, t - 0.012, 7); return s > 0 ? q : q.map(([e, y, a, b]) => [e, -y, a, -b]).reverse(); };
  M(ruban(P, rond(t, 1)), noir); M(plaque(w - 0.132, h - 0.132, r - 0.066), noir, 0, 0, t + 0.014); M(ruban(P, [[0.028, t - 0.012, 0, 1], [0.036, t - 0.012, 0, 1]]), creux);
  // le trou : on y voit l'écran, posé derrière la toile
  const zE = t + 0.0155, trou = M(plaque(TEL.sw, TEL.sh, r - cadre), new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, transparent: true, blending: THREE.NoBlending }), 0, 0, zE); trou.renderOrder = 1;
  const surEcran = (geo, mat, z, ordre) => { const m = M(geo, mat, 0, 0, z); m.renderOrder = ordre; return m; }, uv = (geo, l, H) => { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / l + 0.5, p.getY(i) / H + 0.5); return geo; };
  const ombre = voile(), brille = new THREE.MeshBasicMaterial({ map: glace(), color: 0xf4fbfa, transparent: true, opacity: 0.1, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); brille.map.wrapS = THREE.MirroredRepeatWrapping;
  surEcran(plaque(TEL.sw, TEL.sh, r - cadre), ombre, zE + 0.0015, 2); surEcran(uv(plaque(w - 0.132, h - 0.132, r - 0.066), w, h), brille, zE + 0.004, 4);
  // l'objectif de face, dans l'écran
  const oeil = new THREE.Group(), pastille = new THREE.MeshBasicMaterial({ color: 0x030405, transparent: true, depthWrite: false }), eclat = new THREE.MeshBasicMaterial({ color: 0x3d6f8c, transparent: true, depthWrite: false }); [[0.058, 0, 0, pastille], [0.02, 0.006, 0.006, eclat]].forEach(([R, x, y, m], i) => { const q = new THREE.Mesh(new THREE.CircleGeometry(R, 32), m); q.position.set(x, y, i * 0.0005); q.renderOrder = 3; oeil.add(q); }); oeil.position.set(0, TEL.sh / 2 - 0.135, zE + 0.0025); g.add(oeil);
  // les boutons : dans leur logement, à peine sortis
  const touche = (s, y, l) => { const f = rectArrondi(0.1, l, 0.05, 6), q = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: 0.012, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 6 }), metal), o = new THREE.Mesh(new THREE.ShapeGeometry(rectArrondi(0.132, l + 0.032, 0.066, 6)), creux); for (const [m, e] of [[o, 0.0055], [q, 0.006]]) { m.rotation.y = s * Math.PI / 2; m.position.set(s * (w / 2 + e), y, 0); g.add(m); } };
  touche(1, 0.98, 0.66); touche(-1, 1.4, 0.4); touche(-1, 0.86, 0.4);
  // le dos : un verre dépoli à la couleur du site, un îlot pour les deux objectifs, et Nord en laiton
  const depoli = new THREE.MeshStandardMaterial({ color: 0x0d5a62, metalness: 0.35, roughness: 0.36, envMapIntensity: 0.8 }), laiton = new THREE.MeshStandardMaterial({ color: 0xdcae6b, metalness: 1, roughness: 0.2 });
  M(ruban(P, rond(t, -1)), depoli); const pl = M(plaque(w - 0.132, h - 0.132, r - 0.066), depoli, 0, 0, -t - 0.014); pl.rotation.y = Math.PI;
  const yi = h / 2 - 0.8, zi = -t - 0.014, ilot = M(new THREE.ExtrudeGeometry(rectArrondi(2.02, 0.74, 0.37, 12), { depth: 0.045, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 12 }), new THREE.MeshStandardMaterial({ color: 0x0a474e, metalness: 0.5, roughness: 0.22 }), 0, yi, zi); ilot.rotation.y = Math.PI;
  const lentille = new THREE.MeshPhysicalMaterial({ color: 0x04080b, metalness: 0, roughness: 0.04, iridescence: 1, iridescenceIOR: 1.7, envMapIntensity: 1.6 }), profil = [[0.262, 0], [0.262, 0.05], [0.25, 0.066], [0.232, 0.066], [0.222, 0.05], [0.215, 0.03]].map(([x, y]) => new THREE.Vector2(x, y));
  for (const x of [0.62, 0]) { const o = new THREE.Group(); o.add(new THREE.Mesh(new THREE.LatheGeometry(profil, 48), laiton)); const v = new THREE.Mesh(new THREE.SphereGeometry(0.5, 32, 8, 0, TAU, 0, 0.445), lentille); v.position.y = -0.41; v.scale.y = 0.9; o.add(v, ...[0.13, 0.085].map((R, i) => { const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.006, 6, 40), i ? arete : bandeau); a.rotation.x = Math.PI / 2; a.position.y = 0.036 + i * 0.008; return a; })); o.rotation.x = -Math.PI / 2; o.position.set(x, yi, zi - 0.074); g.add(o); }
  const lampe = M(new THREE.CylinderGeometry(0.085, 0.085, 0.02, 28), new THREE.MeshStandardMaterial({ color: 0xfff6e2, roughness: 0.35, emissive: 0xffe9c4, emissiveIntensity: 0.3 }), -0.6, yi, zi - 0.078); lampe.rotation.x = Math.PI / 2;
  if (marque) { const q = M(new THREE.PlaneGeometry(1.06, 1.2), new THREE.MeshStandardMaterial({ map: marque, color: 0xe6ba78, metalness: 1, roughness: 0.24, transparent: true, depthWrite: false }), 0, -0.35, -t - 0.0155); q.rotation.y = Math.PI; }
  // quand il tourne, la lumière glisse sur la vitre ; plein écran, elle s'efface
  g.userData.eclairer = (ry, rx, elan, plein = 0) => { const s = Math.sin(ry), a = Math.abs(s); brille.map.offset.set(s * 0.9 + 0.06, rx * 0.4); brille.opacity = (0.09 + 0.2 * a + 0.16 * elan) * (1 - plein); ombre.uniforms.uVoile.value = (0.1 + 0.5 * a) * (1 - plein); oeil.visible = plein < 0.98; pastille.opacity = eclat.opacity = 1 - plein; };
  // l'ombre de Nord sur la vitre : sa place, sa taille, sa force, dans les mesures du téléphone
  g.userData.ombrer = (x, y, rayon, force) => ombre.uniforms.uCorps.value.set(x, y, rayon, force);
  g.userData.eclairer(0, 0, 0); return g;
}
