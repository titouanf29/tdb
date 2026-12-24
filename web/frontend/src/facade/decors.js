// Les cinq mondes : des miniatures modelées et éclairées dans l'atelier (web/frontend/atelier3d), posées sur un boîtier de boussole.
// La lumière est déjà dans les images : la carte graphique n'a presque rien à calculer. Quand on change de monde, l'ancien rentre dans le socle et le nouveau en sort, pièce par pièce.
import * as THREE from 'three';
import { borne } from './matiere.js';

const FORMES = { crypto: () => import('./mondes/crypto.js'), europe: () => import('./mondes/europe.js'), usa: () => import('./mondes/usa.js'), or: () => import('./mondes/or.js'), devises: () => import('./mondes/devises.js') };

// relire les formes : des écarts entre voisins, octets faibles puis octets forts, compressés
async function deplier({ PARTS, FORMES: texte }) {
  const brut = Uint8Array.from(atob(texte), (c) => c.charCodeAt(0)), o = new Uint8Array(await new Response(new Blob([brut]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()); let k = 0;
  const suite = (n) => { const t = new Uint16Array(n); let v = 0; for (let i = 0; i < n; i++) { const z = o[k + i] | (o[k + n + i] << 8); v += z & 1 ? -((z + 1) >> 1) : z >> 1; t[i] = v; } k += 2 * n; return t; };
  return PARTS.map((p) => {
    const [x, y, z, u, v] = [0, 0, 0, 0, 0].map(() => suite(p.s)), pos = new Float32Array(p.s * 3), uv = new Float32Array(p.s * 2), e = p.e / 8191; for (let i = 0; i < p.s; i++) { pos[i * 3] = p.min[0] + x[i] * e; pos[i * 3 + 1] = p.min[1] + y[i] * e; pos[i * 3 + 2] = p.min[2] + z[i] * e; uv[i * 2] = u[i] / 8191; uv[i * 2 + 1] = v[i] / 8191; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(suite(p.i), 1)); g.computeBoundingSphere(); return { ...p, g };
  });
}
/* global IMAGES */
const peinture = (f) => new Promise((ok, non) => new THREE.TextureLoader().load(IMAGES[f], (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, non));

export function creerDecors({ rendu } = {}) {
  const g = new THREE.Group(), prets = {}, attentes = {}, objets = [];
  // le socle garde sa forme et change d'image : la nouvelle se fond dans l'ancienne
  const fondu = { a: { value: null }, b: { value: null }, m: { value: 1 } }, bois = new THREE.MeshBasicMaterial({ toneMapped: false }); let socle = null;
  bois.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uA: fondu.a, uB: fondu.b, uM: fondu.m }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvU = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vU; uniform sampler2D uA, uB; uniform float uM;').replace('#include <map_fragment>', 'diffuseColor.rgb = mix(texture2D(uA, vU).rgb, texture2D(uB, vU).rgb, uM);');
  };
  const u = g.userData = { choix: null, place: { crypto: [0.02, 0.2], europe: [0.12, 0.26], usa: [0.04, 0.22], or: [0.1, 0.2], devises: [0.03, 0.2] }, taille: 0.8 };

  const charger = (id) => (attentes[id] ||= Promise.all([FORMES[id]().then(deplier), peinture(`lueur-${id}.webp`), peinture(`cadran-${id}.webp`)]).then(([parts, lueur, cadran]) => {
    if (u.ferme) return; for (const t of [lueur, cadran]) rendu?.initTexture(t); const mat = new THREE.MeshBasicMaterial({ map: lueur, toneMapped: false }); prets[id] = { cadran, hauts: [] };
    if (!socle) { socle = new THREE.Mesh(parts[0].g, bois); g.add(socle); fondu.a.value = fondu.b.value = cadran; }
    parts.slice(1).forEach((p, i) => { const e = new THREE.Group(); e.position.set(p.ou[0], 0, p.ou[1]); e.add(new THREE.Mesh(p.g, mat)); e.visible = false; g.add(e); objets.push({ e, id, i, v: 0, w: 0, depuis: -9 }); prets[id].hauts.push(p.haut); });
    if (u.choix === id) entrer(id, u.t || 0, u.net);
  }).catch(() => { delete attentes[id]; }));
  function entrer(id, t, aussitot) {
    const c = prets[id].cadran; if (fondu.b.value !== c) { if (fondu.m.value > 0.5) fondu.a.value = fondu.b.value; fondu.b.value = c; fondu.m.value = 0; } if (aussitot) { fondu.a.value = c; fondu.m.value = 1; }
    for (const q of objets) { q.depuis = t + (q.id === id ? 0.2 + q.i * 0.09 : q.i * 0.03); if (aussitot) { q.v = q.id === id ? 1 : 0; q.w = 0; } }
  }
  u.charger = charger; u.pret = (id) => !!prets[id];
  u.choisir = (id, t, _couleur, _clair, aussitot) => { if (id === u.choix && !aussitot) return; u.choix = id; u.net = aussitot; if (prets[id]) entrer(id, t, aussitot); else charger(id); };
  u.animer = (dt, t, calme) => {
    const h = Math.min(dt, 0.04); u.t = t; fondu.m.value += (1 - fondu.m.value) * (calme ? 1 : 1 - Math.exp(-h * 7));
    for (const q of objets) {
      const la = q.id === u.choix && prets[u.choix] ? 1 : 0; if (t >= q.depuis || calme) { if (calme) { q.v = la; q.w = 0; } else for (let i = 0; i < 3; i++) { q.w += ((la - q.v) * (la ? 170 : 260) - q.w * (la ? 13 : 30)) * h / 3; q.v += q.w * h / 3; } }
      const v = borne(q.v, 0, 1.4); q.e.visible = v > 0.012; if (!q.e.visible) continue;
      q.e.scale.set(0.35 + 0.65 * v, v, 0.35 + 0.65 * v); q.e.rotation.y = (1 - v) * 0.9;
    }
  };
  // où poser une étiquette : au-dessus du grand objet de gauche (0), puis de celui de droite (1)
  u.sommet = (k, v) => { const q = objets.find((x) => x.id === u.choix && x.i === k); return q ? v.set(q.e.position.x, prets[u.choix].hauts[k], q.e.position.z).applyMatrix4(g.matrixWorld) : null; };
  u.fini = () => !!prets[u.choix] && objets.every((q) => Math.abs((q.id === u.choix ? 1 : 0) - q.v) < 0.004 && Math.abs(q.w) < 0.02);
  u.fermer = () => { u.ferme = true; for (const id in prets) prets[id].cadran.dispose(); };
  return g;
}
