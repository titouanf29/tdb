// Banc : le corps en 3D et le corps à plat, côte à côte, dans la même humeur et la même posture.
import * as THREE from 'three';
import { creerPerso } from './perso.js';
import { creerPantin } from './pantin.js';
import { studioClair, lumieres } from './studio.js';
const W = 230, H = 230, cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12; rendu.setPixelRatio(1); rendu.setSize(W, H, false);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromScene(studioClair(), 0.04).texture; scene.environment = reflet; lumieres(scene);
const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 80); cam.position.set(0, 0.08, 7.4);
const p = creerPerso({ reflet, foulard: 0x2d46c9 }); scene.add(p); document.documentElement.style.setProperty('--foulard', '#2D46C9');
window.photo = (nom, humeur, duree, { posture = 'debout', ry = 0, rz = 0, nuit = false, fatigue = 0, sens = 1, ...opt } = {}) => {
  const c = document.createElement('div'); c.className = 'c'; c.innerHTML = `<b>${nom}</b>`; const o = document.createElement('canvas'); o.width = W; o.height = H; c.append(o); const z = document.createElement('div'); z.className = 'z'; c.append(z); document.body.append(c);
  const q = creerPantin(z);
  for (const u of [p.userData, q]) { for (const n in u.r) u.r[n].poser(u.r[n].cible); u.r.bonnet.poser(0); u.theta = 0.32; u.vitesse = 0; u.prochain = 1e9; u.cligne = -9; u.posture = posture; u.nuit = nuit; u.fatigue = fatigue; u.ombre = posture === 'debout' ? 1 : 0; u.dire(humeur || 'calme', 0, sens); let t = 0; while (t < duree) { u.animer(0.016, t, { ry, ...opt }); t += 0.016; } }
  p.rotation.set(0.03, ry, rz); rendu.setClearColor(0, 0); rendu.render(scene, cam); o.getContext('2d').drawImage(cv, 0, 0);
  q.placer(W / 2, H / 2 + 6, 81, rz);
};
window.pret = 1;
