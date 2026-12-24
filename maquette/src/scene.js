// La scène 3D : le téléphone (cadre en métal, vitre, écran en vrai HTML), Nord, les petits mondes et la pièce « 0 € ».
import * as THREE from 'three';
import { FRAPPE } from './frappe.js';
import { creerPerso } from './perso.js';
import { creerDecors } from './decors.js';
import { studioClair, lumieres } from './studio.js';
import { Ressort, recopier } from './ame.js';
import { TEL, ECRAN } from './mesures.js';

const TAU = Math.PI * 2, borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), entre = (a, b, w) => a + (b - a) * w;
function rectArrondi(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

// Reflet pur, ajouté sur ce qu'il y a dessous (même sur le HTML de l'écran) sans l'assombrir.
function verre(force, reflet) {
  return new THREE.MeshPhysicalMaterial({
    color: 0x000000, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, envMap: reflet, opacity: force,
    transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
    blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
  });
}

function telephone(tex, reflet) {
  const g = new THREE.Group();
  const metal = new THREE.MeshPhysicalMaterial({ color: 0xd6c3a0, metalness: 1, roughness: 0.26, clearcoat: 0.4, clearcoatRoughness: 0.3 });
  const { w, h, d, r, bord } = TEL;
  const corps = new THREE.Mesh(new THREE.ExtrudeGeometry(rectArrondi(w - 2 * bord, h - 2 * bord, r - bord), { depth: d - 2 * bord, bevelEnabled: true, bevelSize: bord, bevelThickness: bord, bevelSegments: 10, curveSegments: 32 }), metal);
  corps.geometry.translate(0, 0, -(d - 2 * bord) / 2);
  g.add(corps);
  const noir = new THREE.MeshPhysicalMaterial({ color: 0x05090a, metalness: 0, roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.03 });
  const face = new THREE.Mesh(new THREE.ShapeGeometry(rectArrondi(w - 0.05, h - 0.05, r - 0.025), 32), noir);
  face.position.z = d / 2 + 0.001; g.add(face);
  const trou = new THREE.Mesh(new THREE.ShapeGeometry(rectArrondi(TEL.sw, TEL.sh, r - TEL.cadre), 32), new THREE.MeshBasicMaterial({ color: 0x000000, opacity: 0, transparent: true, blending: THREE.NoBlending }));
  trou.position.z = d / 2 + 0.003; trou.renderOrder = 1; g.add(trou);
  const vitre = new THREE.Mesh(new THREE.ShapeGeometry(rectArrondi(w - 0.05, h - 0.05, r - 0.025), 32), verre(0.07, reflet));
  g.userData.vitre = vitre.material; vitre.position.z = d / 2 + 0.006; vitre.renderOrder = 3; g.add(vitre);
  const touche = (x, y, l) => { const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, l, 6, 12), metal); b.position.set(x, y, 0); g.add(b); };
  touche(w / 2 + 0.008, 1.05, 0.62); touche(-w / 2 - 0.008, 1.35, 0.34); touche(-w / 2 - 0.008, 0.85, 0.34);
  // le dos : un verre pétrole, une barre photo, la marque en laiton
  const verreDos = new THREE.MeshPhysicalMaterial({ color: 0x0b4b52, metalness: 0.15, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.1, envMap: reflet, envMapIntensity: 0.6 });
  const plaque = new THREE.Mesh(new THREE.ShapeGeometry(rectArrondi(w - 0.09, h - 0.09, r - 0.045), 32), verreDos);
  plaque.rotation.y = Math.PI; plaque.position.z = -d / 2 - 0.002; g.add(plaque);
  const laiton = new THREE.MeshPhysicalMaterial({ color: 0xd8a45c, metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.15 });
  const yb = h / 2 - 0.78, barre = new THREE.Mesh(new THREE.ExtrudeGeometry(rectArrondi(2.2, 0.62, 0.31), { depth: 0.05, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.035, bevelSegments: 6, curveSegments: 32 }), new THREE.MeshPhysicalMaterial({ color: 0x07343a, metalness: 0.2, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.06 }));
  barre.rotation.y = Math.PI; barre.position.set(0, yb, -d / 2); g.add(barre);
  for (const x of [0.74, 0.16]) {
    const bague = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.022, 16, 56), laiton); bague.position.set(x, yb, -d / 2 - 0.088); g.add(bague);
    const lentille = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 56), noir); lentille.rotation.x = Math.PI / 2; lentille.position.set(x, yb, -d / 2 - 0.082); g.add(lentille);
    const iris = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.01, 12, 40), new THREE.MeshPhysicalMaterial({ color: 0x1b7f86, metalness: 0.6, roughness: 0.2 })); iris.position.set(x, yb, -d / 2 - 0.108); g.add(iris);
  }
  const eclair = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.03, 32), new THREE.MeshPhysicalMaterial({ color: 0xfff3dc, roughness: 0.5, emissive: 0xffe9c4, emissiveIntensity: 0.25 })); eclair.rotation.x = Math.PI / 2; eclair.position.set(-0.5, yb, -d / 2 - 0.085); g.add(eclair);
  if (tex) {
    const dos = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 1.15), new THREE.MeshPhysicalMaterial({ map: tex, color: 0xe2b271, transparent: true, metalness: 1, roughness: 0.22 }));
    dos.rotation.y = Math.PI; dos.position.set(0, -0.3, -d / 2 - 0.004); g.add(dos);
  }
  return g;
}

const toiles = [];
function texture(taille, dessin) {
  const c = document.createElement('canvas'); c.width = c.height = taille;
  const x = c.getContext('2d'); dessin(x, taille);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  t.redessiner = () => { x.clearRect(0, 0, taille, taille); dessin(x, taille); t.needsUpdate = true; };
  toiles.push(t); return t;
}

// L'ombre portée : la silhouette floue d'un rectangle arrondi, posée derrière l'objet.
function ombrePortee(w, h, r, marge, force) {
  const e = 256 / (w + 2 * marge), c = document.createElement('canvas'); c.width = 256; c.height = Math.round((h + 2 * marge) * e);
  const x = c.getContext('2d'), X = marge * e, Y = marge * e, W = w * e, H = h * e, R = Math.min(r * e, W / 2, H / 2), loin = c.width * 3;
  x.shadowColor = '#fff'; x.shadowBlur = marge * e * 0.9; x.shadowOffsetX = loin; x.fillStyle = '#fff'; x.translate(-loin, 0);
  x.beginPath(); x.moveTo(X + R, Y); x.arcTo(X + W, Y, X + W, Y + H, R); x.arcTo(X + W, Y + H, X, Y + H, R); x.arcTo(X, Y + H, X, Y, R); x.arcTo(X, Y, X + W, Y, R); x.fill();
  const t = new THREE.CanvasTexture(c);
  return new THREE.Mesh(new THREE.PlaneGeometry(w + 2 * marge, h + 2 * marge), new THREE.MeshBasicMaterial({ map: t, color: 0x02181b, transparent: true, opacity: force, depthWrite: false, toneMapped: false }));
}

const TITRE = "'Red Hat Display', 'Avenir Next', sans-serif";
function dessinMarque(x, n) {
  const c = n / 2; x.translate(c, c); x.strokeStyle = '#fff'; x.lineWidth = n * 0.05; x.beginPath(); x.arc(0, 0, c * 0.86, 0, TAU); x.stroke();
  x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -c * 0.62); x.lineTo(c * 0.2, 0); x.lineTo(-c * 0.2, 0); x.fill();
  x.globalAlpha = 0.55; x.beginPath(); x.moveTo(0, c * 0.62); x.lineTo(c * 0.2, 0); x.lineTo(-c * 0.2, 0); x.fill();
  x.setTransform(1, 0, 0, 1, 0, 0); x.globalAlpha = 1;
}

// Les faces de la pièce : un émail pétrole posé sur un métal guilloché, dont les rayons ondulent.
function dessinEmail(x, n) {
  const c = n / 2, g = x.createRadialGradient(c * 0.78, c * 0.62, 0, c, c, c);
  g.addColorStop(0, '#1C7C86'); g.addColorStop(0.5, '#0D565E'); g.addColorStop(1, '#06343A'); x.fillStyle = g; x.fillRect(0, 0, n, n);
  x.translate(c, c); x.lineWidth = n * 0.0021;
  for (let i = 0; i < 180; i++) {
    x.rotate(TAU / 180); x.strokeStyle = i % 2 ? 'rgba(190,240,240,.13)' : 'rgba(0,16,20,.26)'; x.beginPath();
    for (let r = 0.06; r <= 1; r += 0.012) { const a = Math.sin(r * 30) * 0.03; x.lineTo(Math.sin(a) * r * c, -Math.cos(a) * r * c); }
    x.stroke();
  }
  x.setTransform(1, 0, 0, 1, 0, 0);
}
const LEGENDE = 'AUCUN ARGENT RÉEL  •  RIEN À DÉPOSER  •  ';
function dessinLegende(x, n) {
  const c = n / 2, r = c * 0.878; x.translate(c, c); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `800 ${n * 0.062}px ${TITRE}`;
  // chaque lettre prend la place de sa largeur, puis le tout fait exactement un tour
  const l = [...LEGENDE].map((k) => x.measureText(k).width), reste = (TAU * r - l.reduce((a, b) => a + b, 0)) / l.length; let s = 0;
  [...LEGENDE].forEach((k, i) => { x.save(); x.rotate((s + l[i] / 2) / r - 1.16); x.fillText(k, 0, -r); x.restore(); s += l[i] + reste; });
  x.setTransform(1, 0, 0, 1, 0, 0);
}
// une face plate qui prend la lumière comme si elle était bombée : le reflet glisse au lieu de tout blanchir d'un coup
function bomber(geo, f) {
  const p = geo.attributes.position, n = geo.attributes.normal, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) if (n.getZ(i) > 0.99) { v.set(p.getX(i) * f, p.getY(i) * f, 1).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
  return geo;
}
function face(laiton, reflet, email, legende) {
  const g = new THREE.Group(), z = 0.13;
  const champ = new THREE.Mesh(bomber(new THREE.CircleGeometry(0.77, 96), 0.62), new THREE.MeshPhysicalMaterial({ map: email, metalness: 0.3, roughness: 0.36, clearcoat: 0.8, clearcoatRoughness: 0.08, envMap: reflet, envMapIntensity: 0.6, emissive: 0xffffff, emissiveMap: email, emissiveIntensity: 0.28 }));
  champ.position.z = z + 0.002; g.add(champ);
  const lettres = new THREE.Mesh(bomber(new THREE.CircleGeometry(0.77, 96), 0.62), new THREE.MeshPhysicalMaterial({ map: legende, color: 0xf0c987, transparent: true, metalness: 0.75, roughness: 0.36, emissive: 0xe0ac62, emissiveMap: legende, emissiveIntensity: 0.35, depthWrite: false }));
  lettres.position.z = z + 0.0035; lettres.renderOrder = 1; g.add(lettres);
  const cercle = (r, e) => { const t = new THREE.Mesh(new THREE.TorusGeometry(r, e, 14, 180), laiton); t.position.z = z + 0.002; g.add(t); };
  cercle(0.775, 0.012); cercle(0.6, 0.0055);
  // le grènetis : un tour de perles, comme sur une vraie pièce
  const perles = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0135, 14, 10), laiton, 120), m = new THREE.Matrix4();
  for (let i = 0; i < 120; i++) perles.setMatrixAt(i, m.makeTranslation(Math.sin(i * TAU / 120) * 0.822, Math.cos(i * TAU / 120) * 0.822, z - 0.001));
  g.add(perles);
  // « 0 € » en relief : le dessus satiné pour rester lisible, les arêtes polies pour prendre la lumière
  const k = 0.475, trace = (d) => { const s = new THREE.Path(); for (const [, op, v] of d.matchAll(/([MLQ])([^MLQ]+)/g)) { const p = v.trim().split(/\s+/).map((a) => a * k); if (op === 'M') s.moveTo(p[0], p[1]); else if (op === 'L') s.lineTo(p[0], p[1]); else s.quadraticCurveTo(p[0], p[1], p[2], p[3]); } return s; };
  const plein = (d) => { const s = new THREE.Shape(); s.curves = trace(d).curves; return s; }, rond = plein(FRAPPE[0]); rond.holes.push(trace(FRAPPE[1]));
  const satin = new THREE.MeshPhysicalMaterial({ color: 0xf3cf93, metalness: 0.82, roughness: 0.34, clearcoat: 0.5, clearcoatRoughness: 0.3, emissive: 0xd9a051, emissiveIntensity: 0.2 });
  const chiffres = new THREE.Mesh(bomber(new THREE.ExtrudeGeometry([rond, plein(FRAPPE[2])], { depth: 0.034, curveSegments: 18, bevelEnabled: true, bevelSize: 0.013, bevelOffset: -0.004, bevelThickness: 0.016, bevelSegments: 5 }), 0.4), [satin, laiton]);
  chiffres.position.z = z + 0.002; g.add(chiffres);
  return g;
}

// Un anneau cannelé, comme la lunette d'une belle montre.
function anneauCannele(profil, dents, creux, seg = 540) {
  const np = profil.length, pos = [], idx = [];
  for (let i = 0; i < seg; i++) {
    const a = i / seg * TAU, onde = Math.pow((1 + Math.cos(a * dents)) / 2, 3.2);
    for (const [r, z, k] of profil) { const rr = r - creux * onde * k; pos.push(Math.cos(a) * rr, Math.sin(a) * rr, z - creux * 0.5 * onde * k); }
  }
  // le dernier pas rejoint le premier : l'anneau se referme sans couture
  for (let i = 0; i < seg; i++) for (let j = 0; j < np - 1; j++) { const p = i * np + j, q = (i + 1) % seg * np + j; idx.push(p, q, p + 1, q, q + 1, p + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function pieceZero(reflet) {
  const g = new THREE.Group(), laiton = new THREE.MeshPhysicalMaterial({ color: 0xd8a45c, metalness: 1, roughness: 0.2, clearcoat: 0.6, clearcoatRoughness: 0.15, side: THREE.DoubleSide });
  const profil = [[0.98, 0.0, 0.7], [1.004, 0.03, 1], [1.008, 0.07, 1], [0.998, 0.112, 1], [0.978, 0.129, 0], [0.966, 0.141, 0], [0.944, 0.15, 0], [0.92, 0.147, 0], [0.904, 0.13, 0], [0.86, 0.128, 0]];
  g.add(new THREE.Mesh(anneauCannele([...profil.slice().reverse().map(([r, z, k]) => [r, -z, k]), ...profil.slice(1)], 120, 0.013, 1440), laiton));
  const email = texture(1024, dessinEmail), legende = texture(1024, dessinLegende), dos = face(laiton, reflet, email, legende); dos.rotation.y = Math.PI; g.add(face(laiton, reflet, email, legende), dos);
  return g;
}

export function creerScene({ canvas, coucheDom, ecran }) {
  let rendu;
  try { rendu = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' }); } catch (e) { return null; }
  if (!rendu.getContext()) return null;
  rendu.setClearColor(0x000000, 0); rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 80); camera.position.z = 20;
  const eclairer = () => { const pm = new THREE.PMREMGenerator(rendu), t = pm.fromScene(studioClair(), 0.04).texture; pm.dispose(); scene.environment = t; return t; };
  const reflet = eclairer(); lumieres(scene);

  const OBJETS = ['tel', 'nord', 'piece', 'socle'], fantome = new THREE.Object3D();
  const tel = telephone(texture(256, dessinMarque), reflet), nord = creerPerso({ reflet }), piece = pieceZero(reflet), socle = creerDecors({ reflet });
  scene.add(tel, nord, piece, socle);
  const ombreTel = ombrePortee(TEL.w, TEL.h, TEL.r, 0.75, 0.42), ombrePiece = ombrePortee(1.96, 1.96, 0.98, 0.4, 0.36); ombrePiece.renderOrder = 2; scene.add(ombreTel, ombrePiece);
  // l'ombre de Nord reste au sol quand il saute
  const flou = texture(64, (x, n) => { const d = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.45, 'rgba(255,255,255,.55)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, n, n); });
  const ombreSol = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 1.5), new THREE.MeshBasicMaterial({ map: flou, color: 0x021417, transparent: true, opacity: 0.42, depthWrite: false, toneMapped: false })); ombreSol.rotation.x = -Math.PI / 2; ombreSol.position.set(0, -0.955, 0.02); nord.add(ombreSol);
  // sa corde : son foulard qui s'allonge, noué au coin du téléphone
  const corde = new THREE.Group(), brin = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14, 1), nord.userData.tissu), noeudCorde = new THREE.Mesh(new THREE.SphereGeometry(1, 22, 16), nord.userData.tissu); corde.add(brin, noeudCorde); corde.visible = false; scene.add(corde);
  function tendre(c, R) {
    corde.visible = !!c; if (!c) return; const z = 3.02, demi = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - z), k = 2 * demi / H, [ax, ay] = c.a, [bx, by] = c.b, X = (x) => (x - L / 2) * k, Y = (y) => (H / 2 - y) * k, l = Math.hypot(bx - ax, by - ay) * k, e = R * 0.075 * k;
    brin.position.set(X((ax + bx) / 2), Y((ay + by) / 2), z); brin.rotation.z = Math.atan2(bx - ax, by - ay); brin.scale.set(e, Math.max(0.001, l), e); noeudCorde.position.set(X(ax), Y(ay), z); noeudCorde.scale.setScalar(R * 0.17 * k * (c.noeud ?? 1));
  }
  document.fonts && document.fonts.load(`900 60px ${TITRE}`).then(() => toiles.forEach((t) => t.redessiner())).catch(() => {});

  // l'écran du téléphone est du vrai HTML, posé sur la vitre par une seule matrice : Safari perd les étages de transformations 3D
  const pas = TEL.sw / ECRAN.w, feuille = new THREE.Matrix4().set(pas, 0, 0, -TEL.sw / 2, 0, -pas, 0, ECRAN.h / 2 * pas, 0, 0, pas, TEL.d / 2 + 0.003, 0, 0, 0, 1), fenetre = new THREE.Matrix4(), pose = new THREE.Matrix4();
  function poserEcran() {
    const e = pose.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(tel.matrixWorld).multiply(feuille).premultiply(fenetre).elements;
    // de dos, on ne voit pas l'écran : le signe de sa surface à l'écran le dit
    const devant = e[0] * (e[5] * e[15] - e[13] * e[7]) - e[4] * (e[1] * e[15] - e[13] * e[3]) + e[12] * (e[1] * e[7] - e[5] * e[3]) > 0;
    ecran.style.visibility = devant ? '' : 'hidden'; if (devant) ecran.style.transform = `matrix3d(${e.map((n) => (n / e[15]).toFixed(9)).join()})`;
  }

  const loin = { x: 0, y: -3, z: 0, rx: 0, ry: 0, rz: 0, h: 0.4 };
  const etat = { tel: { x: 0, y: -9, z: 0, rx: 0.4, ry: -0.9, rz: 0, h: 0.8 }, nord: { x: 0.2, y: 1.6, z: 3, rx: 0, ry: 0, rz: 0, h: 0.2 }, piece: { ...loin }, socle: { ...loin }, sur: 0 };
  // le téléphone réagit : il plie quand Nord atterrit, penche quand il le pousse, et sait faire un tour
  const sec = { rx: new Ressort(0, 90, 7), ry: new Ressort(0, 90, 7), rz: new Ressort(0, 90, 7), y: new Ressort(0, 110, 8) }; let tourA = 0, tourD = 0, courant = null, foulard = 0;
  let finesse = 1, L = 1, H = 1, visible = { tel: true, nord: true, piece: false, socle: false }, xAvant = null, yAvant = 0, vx = 0, vy = 0, px = 0, pz = 0.2;
  const pointeur = { x: 0, y: 0, tx: 0, ty: 0 }; let presence = null, ombreForce = 1; // il s'éclipse avant un grand passage, et revient de l'autre côté : { t, duree, revient }
  const v3 = new THREE.Vector3(), v3b = new THREE.Vector3(), q = new THREE.Quaternion();

  function taille(l, h) {
    if (l === L && h === H) return;
    L = l; H = h; const dpr = window.devicePixelRatio || 1, r = Math.max(Math.min(1, dpr), Math.min(dpr, l < 900 ? 1.75 : 2) * finesse);
    rendu.setPixelRatio(r); rendu.setSize(l, h, false); camera.aspect = l / h; camera.updateProjectionMatrix(); fenetre.set(l / 2, 0, 0, l / 2, 0, -h / 2, 0, h / 2, 0, 0, -1, 0, 0, 0, 0, 1);
  }
  // une position exprimée en fraction de l'écran (-1 à 1) devient une position 3D
  function placer(objet, s, base) {
    const demi = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - s.z);
    objet.position.set(s.x * demi * camera.aspect, s.y * demi, s.z);
    objet.rotation.set(s.rx, s.ry, s.rz);
    objet.scale.setScalar(s.h * 2 * demi / base);
  }
  const alEcran = (v) => { v.project(camera); return [(v.x + 1) / 2 * L, (1 - v.y) / 2 * H]; }, pt = (u, v) => alEcran(v3.set(u * TEL.w / 2, v * TEL.h / 2, 0).applyMatrix4(tel.matrixWorld)), pencher = () => { const [a, b] = pt(-0.5, 1), [c, d] = pt(0.5, 1); return c > a ? Math.atan2(b - d, c - a) : 0; };
  // l'angle de l'aiguille pour viser un point de l'écran
  function angleVers(px, py) {
    v3.set(px / L * 2 - 1, 1 - py / H * 2, 0.5).unproject(camera).sub(camera.position).normalize();
    v3.multiplyScalar(camera.position.z / -v3.z).add(camera.position);
    nord.getWorldPosition(v3b); v3.sub(v3b); nord.getWorldQuaternion(q); v3.applyQuaternion(q.invert());
    return Math.atan2(-v3.x, v3.y);
  }

  function image(dt, t, cible, options) {
    const k = 1 - Math.exp(-dt * (options.vif || 5)), vie = options.calme ? 0 : 1, libre = vie * (1 - (options.plein || 0));
    pointeur.x += (pointeur.tx - pointeur.x) * (1 - Math.exp(-dt * 4)); pointeur.y += (pointeur.ty - pointeur.y) * (1 - Math.exp(-dt * 4));
    for (const n of OBJETS) for (const c in cible[n]) { const d = (cible[n][c] - etat[n][c]) * k; if (d === d) etat[n][c] += d; }
    etat.sur += ((cible.sur || 0) - etat.sur) * k; if (etat.sur < 0.001) etat.sur = 0; for (const n in sec) sec[n].pas(Math.min(dt, 0.05));
    tel.visible = ombreTel.visible = visible.tel;
    if (visible.tel) {
      const tourne = Math.min(1, Math.abs(cible.tel.ry - etat.tel.ry) * 1.6); tel.userData.vitre.opacity += (0.06 + 0.2 * tourne - tel.userData.vitre.opacity) * Math.min(1, dt * 6);
      placer(tel, etat.tel, TEL.h);
      tel.rotation.y += pointeur.x * 0.1 * libre; tel.rotation.x += pointeur.y * 0.06 * libre + Math.sin(t * 0.7) * 0.012 * libre; tel.position.y += (Math.sin(t * 0.9) * 0.05 + sec.y.v * 0.5) * libre; if (libre) { tel.rotation.x += sec.rx.v * 0.12 * libre; tel.rotation.y += sec.ry.v * 0.3 * libre; tel.rotation.z += sec.rz.v * 0.12 * libre; if (tourD) { const u = borne((t - tourA) / tourD); if (u >= 1) tourD = 0; else tel.rotation.y += TAU * (1 - Math.pow(1 - u, 3)); } }
      tel.updateMatrixWorld();
      const s = tel.scale.x; ombreTel.position.set(tel.position.x + 0.16 * s, tel.position.y - 0.3 * s, tel.position.z - 0.9 * s); ombreTel.rotation.z = tel.rotation.z; ombreTel.scale.set(s * Math.max(0.2, Math.abs(Math.cos(tel.rotation.y))), s * Math.max(0.3, Math.abs(Math.cos(tel.rotation.x))), 1);
    }
    piece.visible = ombrePiece.visible = visible.piece;
    if (visible.piece) {
      placer(piece, etat.piece, 2.02); piece.rotation.order = 'YXZ'; piece.rotation.y += pointeur.x * 0.16 * vie; piece.rotation.x += pointeur.y * 0.1 * vie; const s = piece.scale.x;
      ombrePiece.position.set(piece.position.x + 0.1 * s, piece.position.y - 0.2 * s, piece.position.z - 0.5 * s); ombrePiece.scale.set(s * Math.max(0.25, Math.abs(Math.cos(piece.rotation.y))), s, 1);
    }
    socle.visible = visible.socle && etat.socle.y > -1.72;
    if (socle.visible) { placer(socle, etat.socle, 3); socle.rotation.y += (Math.sin(t * 0.45) * 0.07 + pointeur.x * 0.16) * vie; socle.userData.animer(dt, t, options.calme); socle.updateMatrixWorld(); }
    nord.visible = visible.nord;
    if (visible.nord) {
      const u = nord.userData, w = socle.visible ? etat.sur : 0, a = options.vie ? options.vie() : null, va = a && a.w > 0 ? a.w : 0; tendre(a && a.corde, a ? a.R : 1); let s = etat.nord, posture = 'debout', ombre = 1;
      if (va) { // il est libre : sa place vient de sa petite vie, au pixel près
        const b = { x: a.x / L * 2 - 1, y: 1 - a.y / H * 2, h: a.R * 2 / H }; s = { ...etat.nord }; for (const c in b) s[c] += (b[c] - s[c]) * va; s.rz += (a.rz - s.rz) * va; s.ry += (a.ry - s.ry) * va;
        if (va > 0.5) { s.z = a.devant ? 3 : -5; posture = a.posture; ombre = a.ombre; }
      }
      placer(nord, s, 2.02); const R = s.h * H / 2, X = (s.x + 1) / 2 * L, Y = (1 - s.y) / 2 * H;
      // sa vitesse, en corps par seconde : c'est elle qui fait courir ses jambes
      if (xAvant !== null && dt > 0) { const f = 1 - Math.exp(-dt * 12); vx += (borne((X - xAvant) / dt / R * 0.17, -2.4, 2.4) * (1 - w) - vx) * f; vy += (borne((yAvant - Y) / dt / R * 0.17, -2.4, 2.4) * (1 - w) - vy) * f; } xAvant = X; yAvant = Y; if (options.roule) { vx = -vx; vy = 0; }
      nord.rotation.y += (borne(vx * 0.42, -1, 1) * (posture === 'debout' ? 1 : 0.2) + pointeur.x * 0.16) * vie; nord.rotation.x += pointeur.y * 0.05 * vie; u.posture = posture;
      if (w > 0) { // il saute sur le socle, ou en redescend
        const c = socle.userData.place[socle.userData.choix] || [0, 0.2], e = 1 - Math.exp(-dt * 6), g = socle.userData.taille; px += (c[0] - px) * e; pz += (c[1] - pz) * e;
        v3.set(px, 0.962 * g, pz).applyMatrix4(socle.matrixWorld); nord.position.lerp(v3, w); nord.scale.setScalar(entre(nord.scale.x, socle.scale.x * g, w)); nord.position.y += Math.sin(Math.PI * w) * 0.85 * nord.scale.x * vie; nord.rotation.x = entre(nord.rotation.x, socle.rotation.x, w); nord.rotation.y = entre(nord.rotation.y, socle.rotation.y * 0.7, w);
      }
      if (presence) { const f = borne((t - presence.t) / presence.duree), e = presence.revient ? 1 - Math.pow(1 - f, 3) : 1 - f * f; nord.position.y -= (1 - e) * nord.scale.x * 0.7; nord.scale.multiplyScalar(Math.max(0.001, e)); if (f >= 1) { if (presence.revient) presence = null; else presence.fait = true; } }
      nord.updateMatrixWorld();
      let cap = 0.32, regard = [pointeur.x * 0.25 * vie, -pointeur.y * 0.25 * vie];
      if (options.vise) { const [nx, ny] = alEcran(v3.set(0, 0.1, 0).applyMatrix4(nord.matrixWorld)); cap = angleVers(options.vise[0], options.vise[1]); regard = [borne((options.vise[0] - nx) / (0.24 * Math.max(L, 700)), -1, 1), borne((ny - options.vise[1]) / (0.3 * H), -1, 1)]; if (Math.cos(nord.rotation.z) < 0) regard = [-regard[0], -regard[1]]; }
      u.animer(dt, t, { cap, regard, calme: options.calme, vx, vy }); const saut = borne(u.tout.position.y); ombreSol.scale.setScalar(1 - 0.42 * saut); ombreForce += (ombre - ombreForce) * (1 - Math.exp(-dt * 14)); ombreSol.material.opacity = 0.42 * (1 - 0.6 * saut) * ombreForce; ombreSol.visible = ombreForce > 0.02;
    }
    rendu.render(scene, camera);
    if (visible.tel) poserEcran();
  }

  let modele = null;
  return {
    sorte: '3d', toile: canvas, taille, image, etat, nord, tel, piece, socle, pointeur, pt, ptDe(p, u, v) { placer(fantome, p, TEL.h); fantome.updateMatrixWorld(); return alEcran(v3.set(u * TEL.w / 2, v * TEL.h / 2, 0).applyMatrix4(fantome.matrixWorld)); }, // un point du téléphone, tel qu'il serait dans une autre pose
    ame: nord.userData, get inclinaison() { return pencher(); }, get largeurTel() { const [a, b] = pt(-1, 0), [c, d] = pt(1, 0); return Math.hypot(c - a, d - b); }, get nordVisible() { return visible.nord; },
    secouer(o) { for (const n in o) if (sec[n]) sec[n].w += o[n] * (n === 'y' ? -12 : 8); }, tour(t, d = 1.5) { tourA = t; tourD = d; }, nouer(c, retard = 0, t = 0) { foulard = c; nord.userData.nouer(c, retard, t); },
    // prête avant d'être montrée : ses couleurs se calculent en coulisses, puis elle prend la suite de l'autre au même endroit
    prechauffer: () => (rendu.compileAsync ? rendu.compileAsync(scene, camera) : Promise.resolve(rendu.compile(scene, camera))), installer() { ecran.hidden = false; coucheDom.append(ecran); },
    reprendre(v) { for (const n of OBJETS) Object.assign(etat[n], v.etat[n]); etat.sur = v.etat.sur; Object.assign(pointeur, v.pointeur); recopier(v.ame, nord.userData); }, get visible() { return visible; }, get mondeCourant() { return courant; }, get foulard() { return foulard; },
    // on libère la carte graphique quand on repasse à la version légère
    fermer() { ecran.style.transform = ecran.style.visibility = ''; scene.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } }); scene.environment?.dispose(); rendu.dispose(); rendu.forceContextLoss(); canvas.remove(); },
    montrer(v) { corde.visible = false; visible = { tel: false, nord: false, piece: false, socle: false, ...v }; coucheDom.style.visibility = v.tel ? 'visible' : 'hidden'; xAvant = null; vx = vy = 0; },
    humeur(h, t, sens, duree) { nord.userData.dire(h, t, sens, duree); },
    eclipser(t, duree = 0.12) { presence = { t, duree }; }, parti: () => !!presence?.fait, revenir(t, duree = 0.42) { presence = { t, duree, revient: true }; },
    monde(m, t, aussitot) { courant = m; foulard = m.couleur; socle.userData.choisir(m.id, t, m.couleur, m.clair, aussitot); nord.userData.nouer(m.couleur, aussitot ? 0 : 0.35, t); },
    poser(cible) { for (const n of OBJETS) if (cible[n]) Object.assign(etat[n], cible[n]); if ('sur' in cible) etat.sur = cible.sur; xAvant = null; },
    // place à l'écran d'un objet, en pixels
    ou(objet) { return alEcran(objet.getWorldPosition(v3)); },
    // le sommet des deux grands objets du socle, en pixels ; rien tant que Nord n'y est pas posé
    sommets() { return socle.visible && etat.sur > .93 && socle.userData.fini() ? [0, 1].map((k) => alEcran(socle.userData.sommet(k, v3))) : null; },
    rayon() { return nord.scale.x * 1.01 / (Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * (camera.position.z - nord.position.z)) * H / 2; },
    // le cadre du téléphone à l'écran : [gauche, haut, droite, bas]
    cadreTel() {
      let g = 1e9, h = 1e9, d = -1e9, b = -1e9;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const [x, y] = alEcran(v3.set(sx * TEL.w / 2, sy * TEL.h / 2, 0).applyMatrix4(tel.matrixWorld)); g = Math.min(g, x); d = Math.max(d, x); h = Math.min(h, y); b = Math.max(b, y); }
      return [g, h, d, b];
    },
    ombrer(v) { ombrePiece.material.opacity = 0.36 * v; },
    // moins fin quand l'appareil peine ; renvoie faux si on ne peut pas descendre plus bas
    alleger(sens = 1) { const n = borne(finesse - 0.17 * sens, 0.55, 1); if (n === finesse) return false; finesse = n; L = H = 0; return true; },
    // une photo de Nord, seul, dans une humeur donnée
    portrait(n, { humeur = 'calme', duree = 1.2, couleur = 0x0f6a70, ry = 0, rx = 0.06, sens = 1, regard = [0, 0], cap = 0.32, ferme = false, cadre = [0, 0.17, 1.2] } = {}) {
      modele ||= creerPerso({ reflet }); const u = modele.userData, [cx, cy, r] = cadre, cam = new THREE.OrthographicCamera(cx - r, cx + r, cy + r, cy - r, 0.1, 20); cam.position.z = 8;
      for (const c in u.r) u.r[c].poser(u.r[c].v); u.nouer(couleur); u.theta = cap; u.vitesse = 0; u.prochain = 1e9; u.dire(humeur, 0, sens); modele.rotation.set(rx, ry, 0); let t = 0; while (t < duree) { u.animer(0.02, t, { regard, cap, ferme }); t += 0.02; }
      // dans un coin de la même toile, entre deux images : rien ne change de taille
      const p = rendu.getPixelRatio(), k = Math.min(n, canvas.width, canvas.height), d = k / p, caches = scene.children.filter((c) => c.visible && !c.isLight); caches.forEach((c) => { c.visible = false; }); scene.add(modele);
      rendu.setViewport(0, 0, d, d); rendu.setScissor(0, 0, d, d); rendu.setScissorTest(true); rendu.render(scene, cam);
      const toile = document.createElement('canvas'); toile.width = toile.height = n; toile.getContext('2d').drawImage(canvas, 0, canvas.height - k, k, k, 0, 0, n, n);
      rendu.setScissorTest(false); rendu.setViewport(0, 0, L, H); scene.remove(modele); caches.forEach((c) => { c.visible = true; }); return toile.toDataURL('image/webp', 0.92);
    },
    humeurDeNord: () => nord.userData.humeur,
    // le navigateur a repris puis rendu la carte graphique : on refait les reflets et les textures
    refaire() { const t = eclairer(); scene.traverse((o) => { for (const m of [].concat(o.material || [])) if (m.envMap) { m.envMap = t; m.needsUpdate = true; } }); toiles.forEach((x) => x.redessiner()); },
  };
}
