// Les cinq petits mondes, photographiés sans fond, pour la version légère. Lancé par atelier3d/photos.mjs.
import * as THREE from 'three';
import { creerDecors } from './decors.js';
const W = 480, H = 390, cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.setPixelRatio(3); rendu.setSize(W, H, false);
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(22, W / H, 0.1, 80); cam.position.set(0, 0, 20);
const d = creerDecors({ rendu }); scene.add(d);
// même cadrage que la scène : le socle fait 3 de large, vu d'un peu haut ; ici 300 px pour 3
const demi = Math.tan(11 * Math.PI / 180) * 17, e = 300 / H * 2 * demi / 3; d.scale.setScalar(e); d.rotation.x = 0.26; d.position.set(0, -(H / 2 - 94) / H * 2 * demi, 3);
window.photo = async (id) => {
  await d.userData.charger(id); d.userData.choisir(id, 0, 0, 0, true); for (let t = 0; t < 0.6; t += 0.016) d.userData.animer(0.016, t); rendu.setClearColor(0, 0); rendu.render(scene, cam);
  const o = document.createElement('canvas'); o.width = W * 1.5; o.height = H * 1.5; const x = o.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(cv, 0, 0, o.width, o.height); d.updateMatrixWorld(true);
  return { image: o.toDataURL('image/webp', 0.86), sommets: [0, 1].map((k) => { const v = d.userData.sommet(k, new THREE.Vector3()).project(cam); return [Math.round((v.x + 1) / 2 * W), Math.round((1 - v.y) / 2 * H)]; }) };
};
window.pret = 1;
