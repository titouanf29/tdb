import * as THREE from 'three';
import { creerPerso } from './perso.js';
import { studioClair, lumieres } from './studio.js';
const Q = new URLSearchParams(location.search), W = +(Q.get('w') || 300), H = +(Q.get('h') || 300);
const cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12; rendu.setPixelRatio(1); rendu.setSize(W, H, false);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromScene(studioClair(), 0.04).texture; scene.environment = reflet; lumieres(scene);
const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 80); cam.position.set(0, 0.12, +(Q.get('z') || 7.6));
const p = creerPerso({ reflet, couleur: Q.get('c') ? parseInt(Q.get('c'), 16) : undefined, foulard: Q.get('f') ? parseInt(Q.get('f'), 16) : undefined, essai: { foulard: Q.get('nu') ? 0 : 1, bouche: Q.get('b') !== '0', ton: !!Q.get('ton') } }); scene.add(p); window.p = p;
const FONDS = ['#0F5A60', '#E9DFCB', '#FFFFFF', '#FF6B45', '#06282C', '#CDE5E5'];
window.photo = (fond, ry, rx, humeur, duree, opt = {}) => {
  const u = p.userData; for (const n in u.r) u.r[n].poser(u.r[n].cible); u.theta = opt.cap ?? 0.32; u.vitesse = 0; u.prochain = 1e9; u.dire(humeur || 'calme', 0, opt.sens);
  p.rotation.set(rx || 0, ry || 0, 0); let t = 0; while (t < duree) { u.animer(0.016, t, opt); t += 0.016; } u.animer(0.016, t, opt);
  rendu.setClearColor(0, 0); rendu.render(scene, cam);
  const o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d'); x.fillStyle = FONDS[fond] || fond; x.fillRect(0, 0, W, H); x.drawImage(cv, 0, 0); document.body.append(o);
};
window.pret = 1;
