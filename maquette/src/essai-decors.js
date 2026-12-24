import * as THREE from 'three';
import { creerPerso } from './perso.js';
import { creerDecors } from './decors.js';
import { studioClair, lumieres } from './studio.js';
const Q = new URLSearchParams(location.search), W = +(Q.get('w') || 480), H = +(Q.get('h') || 420);
const cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12; rendu.setPixelRatio(1); rendu.setSize(W, H, false);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromScene(studioClair(), 0.04).texture; scene.environment = reflet; lumieres(scene);
const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 80); cam.position.set(0, 0, +(Q.get('z') || 9.4));
const tout = new THREE.Group(), d = creerDecors({ reflet }), n = creerPerso({ reflet }); tout.add(d, n); scene.add(tout); tout.position.y = -0.95; tout.rotation.x = 0.24;
window.photo = (id, fond, couleur, clair, ry, humeur, duree) => {
  d.userData.choisir(id, 0, couleur, clair, duree < 0); const p = d.userData.place[id]; n.position.set(p[0], 0.965 * d.userData.taille, p[1]); n.scale.setScalar(d.userData.taille); n.userData.nouer(couleur); n.userData.prochain = 1e9; n.userData.dire(humeur, 0); let t = 0; const T = Math.abs(duree); while (t < T) { d.userData.animer(0.016, t); n.userData.animer(0.016, t); t += 0.016; }
  tout.rotation.y = ry; rendu.setClearColor(0, 0); rendu.render(scene, cam); const o = document.createElement('canvas'); o.width = W; o.height = H; const x = o.getContext('2d'); x.fillStyle = fond; x.fillRect(0, 0, W, H); x.drawImage(cv, 0, 0); document.body.append(o);
};
window.pret = 1; window.infos = () => rendu.info.render;
