// Le studio photo : ce que les objets reflètent, et les lampes. Il est peint, pas construit : un ciel, un sol, des boîtes à lumière aux bords doux.
import * as THREE from 'three';

// [direction, demi-largeur, demi-hauteur, bord doux, couleur, force]. Les flancs du téléphone regardent derrière lui : c'est là que sont les grandes boîtes.
const BOITES = [
  [[-0.72, 0.5, 0.62], 0.62, 0.5, 0.35, [1, 0.955, 0.89], 5.2], // la grande lampe, en haut à gauche, devant
  [[0.86, 0.12, 0.42], 0.1, 1.5, 0.08, [0.93, 0.99, 1], 9], // une baguette à droite : elle dessine les arêtes
  [[0.66, 0.3, -0.72], 0.5, 0.95, 0.4, [1, 0.97, 0.93], 2.3], // derrière, à droite
  [[-0.74, 0.25, -0.66], 0.42, 0.95, 0.4, [0.92, 0.98, 1], 2.1], // derrière, à gauche
  [[-0.95, -0.05, 0.2], 0.07, 1.3, 0.06, [1, 1, 1], 5.5], // une baguette à gauche
  [[0.1, 0.98, -0.1], 0.9, 0.5, 0.4, [1, 1, 1], 3.2], // le plafond
  [[0.2, -0.85, 0.5], 0.9, 0.35, 0.5, [1, 0.8, 0.62], 0.8], // le sol renvoie un peu de chaud
];
const doux = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };

export function studio(rendu, L = 512) {
  const H = L / 2, d = new Uint16Array(L * H * 4), mi = THREE.DataUtils.toHalfFloat, un = mi(1), v = (a) => new THREE.Vector3(...a), D = new THREE.Vector3();
  const boites = BOITES.map(([c, l, h, bord, teinte, force]) => { const n = v(c).normalize(), x = new THREE.Vector3(0, 1, 0).cross(n).normalize(), y = n.clone().cross(x); return { n, x, y, l, h, bord, teinte, force }; });
  for (let j = 0; j < H; j++) for (let i = 0; i < L; i++) {
    const phi = ((i + 0.5) / L - 0.5) * Math.PI * 2, th = ((j + 0.5) / H - 0.5) * Math.PI, c = Math.cos(th); D.set(Math.cos(phi) * c, Math.sin(th), Math.sin(phi) * c);
    // une pièce sombre et froide, plus claire vers le haut
    const ciel = doux(-0.25, 0.9, D.y), sol = doux(0.1, -0.8, D.y); let r = 0.055 + 0.3 * ciel + 0.05 * sol, g = 0.085 + 0.36 * ciel + 0.045 * sol, b = 0.095 + 0.4 * ciel + 0.04 * sol;
    for (const q of boites) {
      const f = D.dot(q.n); if (f < 0.12) continue; const x = Math.abs(D.dot(q.x) / f), y = D.dot(q.y) / f, ay = Math.abs(y); if (x > q.l || ay > q.h) continue;
      const a = doux(q.l, q.l - q.bord * q.l, x) * doux(q.h, q.h - q.bord * q.h, ay) * (0.72 + 0.28 * y / q.h) * q.force; r += q.teinte[0] * a; g += q.teinte[1] * a; b += q.teinte[2] * a;
    }
    const k = (j * L + i) * 4; d[k] = mi(r); d[k + 1] = mi(g); d[k + 2] = mi(b); d[k + 3] = un;
  }
  const t = new THREE.DataTexture(d, L, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  const pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromEquirectangular(t).texture; pm.dispose(); t.dispose(); return reflet;
}
export function lumieres(scene) {
  const cle = new THREE.DirectionalLight(0xffe8d2, 2.2); cle.position.set(-7, 9, 1.6); scene.add(cle);
  const bord = new THREE.DirectionalLight(0xa8ecec, 1.1); bord.position.set(6, -1, -5); scene.add(bord);
  return { cle, bord };
}
