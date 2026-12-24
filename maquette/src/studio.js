// Le studio photo : ce que les objets reflètent, et les lampes.
import * as THREE from 'three';
export function studioClair() {
  const s = new THREE.Scene();
  s.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), new THREE.MeshBasicMaterial({ color: 0x0d2f33, side: THREE.BackSide })));
  const panneau = (x, y, z, w, h, c, f) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(f), side: THREE.DoubleSide, toneMapped: false })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  panneau(-5, 5, 5, 5, 4, 0xfff0dd, 5.5); panneau(6.5, 1.5, 2, 1.4, 7, 0xd8f4f2, 5.5); panneau(0, -6.5, 3, 7, 1.6, 0xffc3a3, 3); panneau(-7, -1, -3, 2, 6, 0x9fdcdc, 3); panneau(1.5, 7.5, -2, 7, 1.2, 0xffffff, 6); panneau(0, 0, 9, 1.2, 8, 0xffffff, 1.4); panneau(3.4, 1, 8, 0.5, 9, 0xfff4e6, 5);
  return s;
}
export function lumieres(scene) {
  const cle = new THREE.DirectionalLight(0xffe8d2, 2.2); cle.position.set(-7, 9, 1.6); scene.add(cle);
  const bord = new THREE.DirectionalLight(0xa8ecec, 1.1); bord.position.set(6, -1, -5); scene.add(bord);
}
