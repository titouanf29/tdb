// Nord, seul, sur fond transparent : les images et les animations à donner pour les vidéos.
import * as THREE from 'three';
import { creerPerso } from './perso.js';
import { creerDecors } from './decors.js';
import { studioClair, lumieres } from './studio.js';
import { MONDES } from './mondes.js';
const cv = document.createElement('canvas'), rendu = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: true, preserveDrawingBuffer: true });
rendu.toneMapping = THREE.ACESFilmicToneMapping; rendu.toneMappingExposure = 1.12; rendu.setPixelRatio(1); rendu.setClearColor(0, 0);
const scene = new THREE.Scene(), pm = new THREE.PMREMGenerator(rendu), reflet = pm.fromScene(studioClair(), 0.04).texture; scene.environment = reflet; lumieres(scene);
const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 80); let p = null, sol = null, decors = null;
const viser = (haut, y, n, ny = n) => { rendu.setSize(n, ny, false); cam.aspect = n / ny; cam.position.set(0, y, haut / 0.3888); cam.updateProjectionMatrix(); };
const neuf = (couleur) => { if (p) scene.remove(p); p = creerPerso({ reflet, foulard: couleur }); p.userData.prochain = 1e9; p.userData.theta = 0.3; scene.add(p); };
window.pose = (humeur, couleur, { t = 1, ry = 0, sens = 1, n = 1080, haut = 2.72, y = 0.27, ...o } = {}) => { neuf(couleur); viser(haut, y, n); const u = p.userData; u.dire(humeur, 0, sens); p.rotation.y = ry; let k = 0; while (k < t) { u.animer(0.016, k, { cap: 0.3, ...o }); k += 0.016; } rendu.render(scene, cam); return cv.toDataURL('image/png'); };
window.mondeDe = (id, humeur = 'calme', n = 1080) => {
  const m = MONDES.find((x) => x.id === id), g = new THREE.Group(); neuf(m.couleur); decors ||= creerDecors({ reflet }); const d = decors.userData; viser(3.35, -0.4, n); g.add(decors, p); scene.add(g); g.position.y = -0.95; g.rotation.x = 0.24;
  d.choisir(id, 0, m.couleur, m.clair, true); const q = d.place[id]; p.position.set(q[0], 0.965 * d.taille, q[1]); p.scale.setScalar(d.taille); p.userData.dire(humeur, 0); let t = 0; while (t < 1.1) { d.animer(0.016, t); p.userData.animer(0.016, t); t += 0.016; }
  rendu.render(scene, cam); scene.remove(g); scene.add(p); return cv.toDataURL('image/png');
};
// une animation : film(nom) prépare, image(i) dessine
const F = 1 / 30, ALLER = {
  respire: { n: 90, retour: true, joue: (t) => ({ ferme: t > 1.5 && t < 1.62 }) }, salue: { n: 87, humeur: 'salue' }, joie: { n: 84, humeur: 'joie' }, parle: { n: 105, humeur: 'parle', retour: true, joue: (t) => ({ ferme: t > 2 && t < 2.12 }) }, reflechit: { n: 75, humeur: 'cherche', retour: true },
  'montre-droite': { n: 96, humeur: 'montre', sens: 1, duree: 2.5 }, 'montre-gauche': { n: 96, humeur: 'montre', sens: -1, duree: 2.5 }, surprise: { n: 72, humeur: 'surprise' }, oups: { n: 78, humeur: 'peine' }, 'cache-yeux': { n: 120, humeur: 'cache', suite: [[1.5, 'guette'], [2.7, 'salue']] }, dort: { n: 68, humeur: 'dort', retour: true, avance: 1.2 }, marche: { n: 63, ry: 0.95, joue: () => ({ vx: 0.9 }), avance: 1.05 },
};
let film = null; window.films = Object.fromEntries(Object.entries(ALLER).map(([k, v]) => [k, { n: v.n, retour: !!v.retour }]));
window.film = (nom, couleur, n = 1080) => { const a = ALLER[nom]; neuf(couleur); viser(3.4, 0.6, n); p.rotation.y = a.ry || 0; const u = p.userData; film = { a, t: 0, suite: [...(a.suite || [])] }; for (let i = 0; i < 40; i++) u.animer(F, 0, { cap: 0.3 }); if (a.humeur) u.dire(a.humeur, 0, a.sens, a.duree); for (let t = 0; t < (a.avance || 0); t += F) { u.animer(F, t, { cap: 0.3, ...(a.joue ? a.joue(t) : {}) }); film.t = t + F; } film.debut = film.t; };
window.image = () => { const { a, t } = film, u = p.userData; while (film.suite.length && t >= film.suite[0][0]) u.dire(film.suite.shift()[1], t); rendu.render(scene, cam); const d = cv.toDataURL('image/png'); u.animer(F, t, { cap: 0.3, ...(a.joue ? a.joue(t - film.debut) : {}) }); film.t += F; return d; };
window.pret = 1;
