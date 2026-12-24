// La matière des personnages et des décors : un vinyle doux, dont les ombres restent colorées.
import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const TAU = Math.PI * 2, borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), doux = (u) => u * u * (3 - 2 * u), puiss = (v, p) => Math.pow(Math.abs(v), p);

export function vinyle(couleur, reflet, { assombri = 1, brillant = 0.28, rugueux = 0.52, ...plus } = {}) {
  const bain = { value: new THREE.Color(couleur) }, m = new THREE.MeshPhysicalMaterial({ color: new THREE.Color(couleur).multiplyScalar(assombri), roughness: rugueux, metalness: 0, clearcoat: brillant, clearcoatRoughness: 0.4, envMap: reflet, envMapIntensity: 0.42, toneMapped: false, ...plus });
  m.onBeforeCompile = (s) => {
    s.uniforms.uBain = bain;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBain;').replace('#include <opaque_fragment>', `float fort = max(max(outgoingLight.r, outgoingLight.g), outgoingLight.b);
      if (fort > 0.94) { float reste = fort - 0.94, haut = 0.94 + 0.06 * (1.0 - exp(-reste * 6.0)); outgoingLight = mix(outgoingLight, mix(outgoingLight * haut / fort, vec3(1.0, 0.95, 0.78), 0.26 * (1.0 - exp(-reste * 0.9))), 0.5); } // trop de lumière tire vers le blanc, jamais vers le citron
      #include <opaque_fragment>`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float bordDoux = 1.0 - saturate(dot(normalize(vViewPosition), normal));
      float dessus = 0.5 + 0.5 * normal.y, face = saturate(0.35 + 0.65 * normal.z);
      vec3 creux = vec3(1.0);
      #ifdef USE_COLOR
      creux = vColor;
      #endif
      totalEmissiveRadiance += creux * uBain * mix(vec3(1.05, 0.7, 0.45), vec3(1.0, 0.98, 0.9), smoothstep(0.05, 0.85, dessus)) * (0.2 + 0.26 * face) + creux * uBain * vec3(1.0, 0.72, 0.36) * pow(bordDoux, 2.4) * 0.3;`);
  };
  m.userData.teindre = (c) => { bain.value.set(c); m.color.set(c).multiplyScalar(assombri); };
  return m;
}

// Entre la bille et le cube aux coins ronds : la norme p règle la rondeur. « forme » finit de modeler.
export function galet(a, b, c, p, seg = 40, forme) {
  const g = new THREE.BoxGeometry(2, 2, 2, seg, seg, seg); g.deleteAttribute('normal'); g.deleteAttribute('uv');
  const o = mergeVertices(g, 1e-4), q = o.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < q.count; i++) {
    v.fromBufferAttribute(q, i); v.set(Math.tan(v.x * Math.PI / 4), Math.tan(v.y * Math.PI / 4), Math.tan(v.z * Math.PI / 4)); // des mailles de taille égale
    v.multiplyScalar(1 / Math.pow(puiss(v.x, p) + puiss(v.y, p) + puiss(v.z, p), 1 / p)); v.set(v.x * a, v.y * b, v.z * c); if (forme) forme(v); q.setXYZ(i, v.x, v.y, v.z);
  }
  o.clearGroups(); o.computeVertexNormals(); return o;
}

// Les creux prennent l'ombre : « combien » dit, de 0 à 1, ce que chaque point perd de lumière. L'ombre reste chaude, jamais grise.
export function creuser(g, combien) {
  const p = g.attributes.position, v = new THREE.Vector3(), c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const k = borne(combien(v.fromBufferAttribute(p, i)), 0, 0.9); c[i * 3] = 1 - 0.3 * k; c[i * 3 + 1] = 1 - 0.56 * k; c[i * 3 + 2] = 1 - 0.66 * k; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
}

// Un tracé « M x y L x y Q x y x y », en forme extrudable.
export function formes(liste, k) {
  const tracer = (d, s) => { for (const [, op, v] of d.matchAll(/([MLQ])([^MLQ]+)/g)) { const p = v.trim().split(/\s+/).map((a) => a * k); if (op === 'M') s.moveTo(p[0], p[1]); else if (op === 'L') s.lineTo(p[0], p[1]); else s.quadraticCurveTo(p[0], p[1], p[2], p[3]); } return s; };
  const pleins = liste.filter((q) => q[0]).map((q) => tracer(q[1], new THREE.Shape())), trous = liste.filter((q) => !q[0]).map((q) => tracer(q[1], new THREE.Path()));
  for (const t of trous) { const m = t.getPoint(0); let hote = pleins[0], petite = 1e9; for (const s of pleins) { const b = new THREE.Box2().setFromPoints(s.getPoints(8)); if (b.containsPoint(m)) { const z = b.getSize(new THREE.Vector2()), aire = z.x * z.y; if (aire < petite) { petite = aire; hote = s; } } } hote.holes.push(t); }
  return pleins;
}
