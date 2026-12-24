// Banc : les cinq petits mondes, photographiés sans fond, pour la version légère.
import * as THREE from 'three';
import { creerDecors } from './decors.js';
import { studioClair, lumieres } from './studio.js';
const W = 480, H = 390, cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12; rendu.setPixelRatio(2); rendu.setSize(W, H, false);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromScene(studioClair(), 0.04).texture; scene.environment = reflet; lumieres(scene);
const cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 80); cam.position.set(0, 0, 20);
const d = creerDecors({ reflet }), tout = new THREE.Group(); tout.add(d); scene.add(tout);
// même cadrage que la scène : le socle fait 3 de large, vu d'un peu haut ; ici 300 px pour 3
const demi = Math.tan(11 * Math.PI / 180) * 17, e = 300 / H * 2 * demi / 3; tout.scale.setScalar(e); tout.rotation.x = 0.26; tout.position.set(0, -(H / 2 - 94) / H * 2 * demi, 3);
window.photo = (id, couleur, clair) => { d.userData.choisir(id, 0, couleur, clair, true); let t = 0; while (t < 0.6) { d.userData.animer(0.016, t); t += 0.016; } rendu.setClearColor(0, 0); rendu.render(scene, cam); const o = document.createElement('canvas'); o.width = W * 1.5; o.height = H * 1.5; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, o.width, o.height); return o.toDataURL('image/webp', 0.86); };
window.pret = 1;
