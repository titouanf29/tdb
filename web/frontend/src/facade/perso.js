// Nord : un petit galet doré, deux yeux, une aiguille de boussole en guise de mèche.
import * as THREE from 'three';
import { TAU, borne, puiss, galet, vinyle, creuser } from './matiere.js';
import { creerAme, CORPS, surface, YEUX, REPOS } from './ame.js';

export { CORPS };

export function creerPerso({ reflet, couleur = 0xffb82c, foulard = 0x0f6a70, essai = { } }) {
  const { a, b, c, p } = CORPS, g = new THREE.Group(), tout = new THREE.Group(), tronc = new THREE.Group(); g.add(tout); tout.add(tronc);
  const peau = vinyle(couleur, reflet, { vertexColors: true }), peau2 = vinyle(couleur, reflet, { assombri: 0.93, vertexColors: true }), encre = new THREE.MeshPhysicalMaterial({ color: 0x06181b, roughness: 0.34, clearcoat: 0.35, clearcoatRoughness: 0.3, envMap: reflet, envMapIntensity: 0.4 });
  const laiton = new THREE.MeshPhysicalMaterial({ color: 0xe0b06a, metalness: 1, roughness: 0.24, envMap: reflet });

  // la forme : plus large en bas, le sommet un peu plus rond
  const modele = (v) => { const h = v.y / b; const l = 1 - 0.075 * h - 0.03 * Math.max(0, h) * h; v.x *= l; v.z *= l; };
  const pic = (v, m, e) => Math.exp(-(((v - m) / e) ** 2)), corps = new THREE.Mesh(creuser(galet(a, b, c, p, 28, modele), (v) => 0.5 * pic(v.y, -0.37, 0.085) + 0.3 * pic(v.y, -0.12, 0.05) + 0.55 * borne((-0.52 - v.y) / 0.34) + 0.35 * pic(Math.abs(v.x), a * 0.97, 0.12) * pic(v.y, -0.28, 0.2)), peau); tronc.add(corps); // l'ombre du foulard, du dessous, des bras

  // les yeux
  const yeux = [-1, 1].map((s) => {
    const o = new THREE.Group(), ouvert = new THREE.Group(), rieur = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.031, 12, 28, Math.PI), encre);
    ouvert.add(new THREE.Mesh(galet(YEUX.l, YEUX.h, 0.05, 2.2, 10), encre));
    const blanc = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }), e1 = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), blanc), e2 = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 10), blanc);
    e1.scale.z = e2.scale.z = 0.5; e1.position.set(0.032, 0.066, 0.04); e2.position.set(-0.034, -0.066, 0.038); ouvert.add(e1, e2);
    for (const t of [0, Math.PI]) { const bout = new THREE.Mesh(new THREE.SphereGeometry(0.031, 12, 10), encre); bout.position.set(Math.cos(t) * 0.098, 0, 0); rieur.add(bout); }
    rieur.position.y = -0.045; rieur.visible = false; o.add(ouvert, rieur); tronc.add(o);
    return { o, ouvert, rieur, s };
  });
  // les joues, à peine visibles : elles rosissent quand il est content
  const tacheTex = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const x = k.getContext('2d'), d = x.createRadialGradient(32, 32, 0, 32, 32, 32); d.addColorStop(0, 'rgba(255,255,255,1)'); d.addColorStop(0.45, 'rgba(255,255,255,.62)'); d.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = d; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(k); })();
  const joueMat = new THREE.MeshBasicMaterial({ map: tacheTex, color: 0xff6a4a, transparent: true, opacity: 0, depthWrite: false }), joues = [-1, 1].map((s) => { const j = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.2), joueMat), x = s * 0.5, y = -0.08; j.position.set(x, y, surface(x, y, 0.012)); j.rotation.y = s * 0.55; j.rotation.x = 0.1; tronc.add(j); return j; });

  // le foulard : c'est lui qui porte la couleur de chacun
  const tissu = new THREE.MeshPhysicalMaterial({ color: foulard, roughness: 0.78, sheen: 0.6, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffffff), envMap: reflet, envMapIntensity: 0.4, emissive: foulard, emissiveIntensity: 0.22 }), pans = [];
  if (essai.foulard !== 0) {
    const y0 = -0.235, N = 112, M = 16, pos = [], idx = [], coupe = (y) => { const h = y / b; return (1 - 0.075 * h - 0.03 * Math.max(0, h) * h) * Math.pow(Math.max(0.02, 1 - puiss(h, p)), 1 / p); };
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
      const t = i / N * TAU, q = j / M * TAU, cx = Math.cos(t), sz = Math.sin(t), n = Math.pow(puiss(cx, p) + puiss(sz, p), -1 / p), y = y0 + 0.022 * Math.sin(t + 0.7) - 0.02 * sz + 0.118 * Math.sin(q), k = coupe(y) * n;
      const nx = Math.sign(cx) * puiss(cx * n, p - 1) / a, nz = Math.sign(sz) * puiss(sz * n, p - 1) / c, nl = Math.hypot(nx, nz), pli = 1 + 0.2 * Math.sin(q * 2 + t * 5 + 1.2 * Math.sin(t * 2)), e = 0.062 * pli * Math.max(-0.6, Math.cos(q));
      pos.push(cx * k * a + nx / nl * e, y, sz * k * c + nz / nl * e);
      const i2 = (i + 1) % N, j2 = (j + 1) % M; idx.push(i * M + j, i * M + j2, i2 * M + j, i2 * M + j, i * M + j2, i2 * M + j2);
    }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); bg.setIndex(idx); bg.computeVertexNormals(); tronc.add(new THREE.Mesh(bg, tissu));
    const noeud = new THREE.Mesh(galet(0.13, 0.115, 0.095, 2.4, 9), tissu); noeud.position.set(0.4, y0 - 0.03, surface(0.4, y0, 0.05)); noeud.rotation.set(0, 0.45, -0.25); tronc.add(noeud);
    for (const [q, long, ang] of [[0, 0.46, 0.42], [1, 0.36, -0.05]]) { const o = new THREE.Group(), g1 = galet(0.1, long / 2, 0.036, 3.4, 10, (v) => { const h = v.y / (long / 2); v.x *= 1 - 0.26 * h; v.z += 0.02 * Math.sin(h * 3); }); g1.translate(0, -long / 2, 0); const m = new THREE.Mesh(g1, tissu); o.add(m); o.position.set(0.41 + q * 0.02, y0 - 0.05, surface(0.41, y0, 0.03) + q * 0.025); o.rotation.set(0.1, 0.5, ang); o.userData.ang = ang; tronc.add(o); pans.push(o); }
  }
  const bouche = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.0165, 10, 24, Math.PI * 0.86), encre); bouche.rotation.z = Math.PI + Math.PI * 0.07; bouche.position.set(0, 0.035, surface(0, 0.02, 0.008)); bouche.visible = essai.bouche !== false; tronc.add(bouche);
  // la même bouche, ouverte : il parle, il rit, il s'étonne
  const parole = new THREE.Group(), langue = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), new THREE.MeshBasicMaterial({ color: 0xf2674a, toneMapped: false })); parole.add(new THREE.Mesh(galet(0.092, 0.1, 0.03, 2.25, 10, (v) => { if (v.y > 0) v.y *= 0.28; }), encre), langue);
  langue.scale.set(1, 0.6, 0.34); langue.position.set(0, -0.058, 0.02); parole.position.set(0, 0.022, surface(0, -0.02, 0.006)); parole.visible = false; tronc.add(parole);
  // les bras : deux moufles, attachées à l'épaule
  const bras = [-1, 1].map((s) => { const o = new THREE.Group(), m = new THREE.Mesh(creuser(galet(0.125, 0.215, 0.13, 2.3, 12, (v) => { v.x *= 1 - 0.14 * v.y / 0.215; }), (v) => 0.6 * borne((v.y - 0.06) / 0.15) + 0.35 * borne(-s * v.x / 0.13)), peau2); m.position.y = -0.15; o.add(m); o.position.set(s * REPOS.bras[0], essai.foulard === 0 ? -0.1 : REPOS.bras[1], REPOS.bras[2]); o.userData.repos = o.position.clone(); tronc.add(o); return o; });
  const mainsOmbre = [-1, 1].map(() => { const w = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.78), new THREE.MeshBasicMaterial({ map: tacheTex, color: 0x5a2a00, transparent: true, opacity: 0, depthWrite: false })); w.visible = false; tronc.add(w); return w; });
  // les jambes : courtes, avec un pied qui dépasse un peu devant
  const jambes = [-1, 1].map((s) => { const o = new THREE.Group(), m = new THREE.Mesh(creuser(galet(0.165, 0.2, 0.175, 2.5, 10), (v) => 0.95 * borne((v.y + 0.02) / 0.16) + 0.3 * borne(-s * v.x / 0.17)), peau2), q = new THREE.Mesh(creuser(galet(0.175, 0.09, 0.225, 2.5, 12), (v) => 0.5 * borne((-0.02 - v.y) / 0.07)), peau2); m.position.y = -0.1; q.position.set(0, -0.2, 0.05); o.add(m, q); o.position.set(s * REPOS.jambe[0], REPOS.jambe[1], REPOS.jambe[2]); tout.add(o); return o; });

  // l'aiguille : une moitié corail qui montre le nord, une moitié ivoire
  const aiguille = new THREE.Group();
  const corail = new THREE.MeshPhysicalMaterial({ color: 0xff5c33, roughness: 0.4, clearcoat: 0.35, clearcoatRoughness: 0.35, envMap: reflet, envMapIntensity: 0.45, emissive: 0xff4a1c, emissiveIntensity: 0.34 }), ivoire = new THREE.MeshPhysicalMaterial({ color: 0xfff8ea, roughness: 0.45, clearcoat: 0.3, envMap: reflet, envMapIntensity: 0.45, emissive: 0xfff0da, emissiveIntensity: 0.3 });
  const lame = galet(0.165, 0.53, 0.105, 1.38, 18), tri = lame.index.array, haut = [], bas = [], py = lame.attributes.position; for (let i = 0; i < tri.length; i += 3) (py.getY(tri[i]) + py.getY(tri[i + 1]) + py.getY(tri[i + 2]) > 0 ? haut : bas).push(tri[i], tri[i + 1], tri[i + 2]);
  lame.setIndex([...haut, ...bas]); lame.addGroup(0, haut.length, 0); lame.addGroup(haut.length, bas.length, 1); aiguille.add(new THREE.Mesh(lame, [corail, ivoire]));
  const clou = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), laiton); clou.scale.z = 0.6; clou.position.z = 0.09; aiguille.add(clou);
  aiguille.position.set(0, b + 0.06, -0.12); tronc.add(aiguille);

  // le bonnet de nuit : un bord de laine crème, la pointe qui retombe, un pompon
  const bonnet = new THREE.Group(); let laine = null;
  if (essai.foulard !== 0) {
    laine = new THREE.MeshPhysicalMaterial({ color: 0xfff3dd, roughness: 0.95, sheen: 0.8, sheenRoughness: 0.6, sheenColor: new THREE.Color(0xffffff), envMap: reflet, envMapIntensity: 0.35, emissive: 0xffe9c8, emissiveIntensity: 0.22 });
    const base = 0.4, coupe = (y) => { const h = y / b; return (1 - 0.075 * h - 0.03 * Math.max(0, h) * h) * Math.pow(Math.max(0.02, 1 - puiss(h, p)), 1 / p); }, contour = (t, k) => { const cx = Math.cos(t), sz = Math.sin(t), n = Math.pow(puiss(cx, p) + puiss(sz, p), -1 / p); return [cx * n * a * k, sz * n * c * k]; };
    const nappe = (N, M, point) => { const pos = [], idx = []; for (let i = 0; i < N; i++) for (let j = 0; j <= M; j++) pos.push(...point(i / N * TAU, j / M)); for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const A = i * (M + 1) + j, B = (i + 1) % N * (M + 1) + j; idx.push(A, A + 1, B, B, A + 1, B + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    // la pointe : des anneaux enfilés sur un chemin qui monte, puis retombe
    const chemin = new THREE.CatmullRomCurve3([[0, base], [0, 0.66], [0.09, 0.9], [0.36, 1.02], [0.7, 0.9], [0.9, 0.62]].map(([x, y]) => new THREE.Vector3(x, y, 0.02))), tang = new THREE.Vector3(), au = new THREE.Vector3();
    bonnet.add(new THREE.Mesh(nappe(48, 26, (t, s) => {
      chemin.getPoint(s, au); chemin.getTangent(s, tang); const k0 = coupe(base) * 1.02, k = k0 * Math.pow(1 - s, 0.8) * (1 + 0.1 * Math.sin(Math.min(1, s * 2.4) * Math.PI)) + 0.05, m = borne(s * 1.6), [x0, z0] = contour(t, 1), rond = 0.74, x = (x0 * (1 - m) + Math.cos(t) * rond * m) * k * (1 + 0.025 * Math.sin(t * 7 + s * 9)), z = (z0 * (1 - m) + Math.sin(t) * rond * m) * k; const nx = tang.y, ny = -tang.x; return [au.x + nx * x, au.y + ny * x, au.z + z];
    }), tissu));
    bonnet.add(new THREE.Mesh(nappe(90, 12, (t, s) => { const q = s * TAU, y = base + 0.02 + 0.095 * Math.sin(q), k = coupe(base) * 1.05, [x, z] = contour(t, k), l = Math.hypot(x, z), e = 0.085 * (1 + 0.09 * Math.sin(t * 30)) * Math.max(-0.4, Math.cos(q)); return [x + x / l * e, y, z + z / l * e]; }), laine));
    const pompon = new THREE.Mesh(galet(0.135, 0.135, 0.135, 2, 9, (v) => v.multiplyScalar(1 + 0.05 * Math.sin(v.x * 60) * Math.sin(v.y * 60) * Math.sin(v.z * 60 + 1))), laine); pompon.position.set(0.92, 0.52, 0.04); bonnet.add(pompon);
    bonnet.rotation.set(0.06, 0, -0.05); bonnet.visible = false; tronc.add(bonnet);
  }

  const u = g.userData = creerAme(); Object.assign(u, { matieres: [peau, peau2], tissu, bouche, pans, corps3: corps, aiguille, tout, tronc, yeux, joues, bras, jambes, bonnet, ombre: 1 });

  function placerYeux(k) {
    for (const y of yeux) {
      const x = y.s * YEUX.x + k.gx * 0.09, h = YEUX.y + k.gy * 0.075, voile = k.bras[y.s < 0 ? 0 : 1].voile, clin = k.clin && y.s > 0; y.o.position.set(x, h, surface(x, h, 0.012)); y.o.rotation.set(-h * 0.35, x * 0.62, y.s * k.sourcil);
      y.ouvert.visible = !k.rieur && !k.dodo && !clin && !(k.ouvert < 0.3 && voile > 0.7); y.rieur.visible = k.rieur || k.dodo || clin; const bas = k.dodo; y.rieur.rotation.z = bas ? Math.PI : 0; y.rieur.position.y = bas ? 0.03 : -0.045; y.ouvert.scale.set(k.taille * (1 + 0.16 * (1 - borne(k.ouvert))), Math.max(0.09, k.ouvert) * k.taille, 1);
    }
  }
  // l'âme décide, le corps suit
  u.animer = (dt, t, o = {}) => {
    u.teinter(dt, t); const k = u.vivre(dt, t, o), e = k.ecrase, q = k.assis;
    tout.position.y = k.saut; tout.rotation.y = k.tourne; tronc.rotation.z = k.penche; tronc.scale.set(1 - e * 0.55, 1 + e, 1 - e * 0.55); tronc.position.y = e * b;
    bras.forEach((o, i) => { const s = i ? 1 : -1, m = k.bras[i], v = m.voile, d = o.userData.repos, x = s * 0.27, z = surface(x, 0.08, 0.085); // de l'épaule jusque devant l'œil
      o.position.set(d.x + (x - d.x) * v, d.y + (0.29 - d.y) * v, d.z + (z - d.z) * Math.sin(borne(v) * Math.PI / 2)); o.rotation.set(m.avant, 0, -m.leve * (1 - v) + s * 0.5 * v); o.scale.setScalar(1 + 0.36 * v); const w = mainsOmbre[i]; w.visible = v > 0.62; w.material.opacity = 0.34 * borne((v - 0.62) / 0.3); w.position.set(o.position.x + s * 0.09, o.position.y - 0.2, surface(x, 0.05, 0.014)); w.rotation.z = s * 0.5; });
    pans.forEach((o, i) => { o.rotation.z = o.userData.ang + k.pans[i]; o.rotation.x = k.pansX; });
    // assis, les jambes passent devant et pendent dans le vide
    jambes.forEach((o, i) => { o.rotation.x = k.jambes[i]; o.position.set((i ? 1 : -1) * (REPOS.jambe[0] - 0.02 * q), REPOS.jambe[1] + 0.02 * q, REPOS.jambe[2] + 0.42 * q); });
    placerYeux(k); const v = k.voix; parole.visible = v > 0.14; bouche.visible = !parole.visible && essai.bouche !== false; const gr = k.rieur ? 1.28 : 1.06; parole.scale.set((0.86 + 0.2 * v) * k.rond * gr * (k.large > 1 ? 1 + (k.large - 1) * 0.5 : 1), Math.max(0.2, v) * (k.rond < 1 && k.large === 1 ? 1.25 : 1) * gr * k.large, 1);
    joueMat.opacity = k.joue * 0.55; for (const j of joues) j.visible = joueMat.opacity > 0.01;
    aiguille.rotation.z = k.theta; const w = k.bonnet; aiguille.visible = w < 0.92; aiguille.scale.setScalar(Math.max(0.01, 1 - borne(w))); bonnet.visible = w > 0.02; if (bonnet.visible) { bonnet.scale.set(0.4 + 0.6 * w, w, 0.4 + 0.6 * w); bonnet.position.y = (1 - w) * 0.6; }
  };
  const teinte = new THREE.Color(foulard); let quand = -1;
  u.nouer = (hex, retard = 0, t = 0) => { teinte.set(hex); if (retard) quand = t + retard; else { quand = -1; tissu.color.copy(teinte); tissu.emissive.copy(teinte); } };
  u.teinter = (dt, t) => { if (quand >= 0 && t > quand) { tissu.color.lerp(teinte, 1 - Math.exp(-dt * 9)); tissu.emissive.copy(tissu.color); } };
  u.teindre = (hex) => { for (const m of [peau, peau2]) m.userData.teindre(hex); };
  u.animer(0.016, 0, { calme: true });
  return g;
}
