// L'âme de Nord : ce qu'il ressent et comment il se tient. Elle ne dessine rien : le corps en 3D et le corps à plat la lisent à chaque image.
export const TAU = Math.PI * 2, borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), doux = (u) => u * u * (3 - 2 * u), puiss = (v, p) => Math.pow(Math.abs(v), p);

// Le galet : ses trois demi-axes et sa rondeur. Plus large en bas, le sommet un peu plus rond.
export const CORPS = { a: 0.8, b: 0.72, c: 0.66, p: 2.75 };
export const large = (y) => { const h = y / CORPS.b; return 1 - 0.075 * h - 0.03 * Math.max(0, h) * h; };
// où est la surface, devant, pour un point (x, y) du visage
export const surface = (x, y, ecart = 0) => { const { a, b, c, p } = CORPS, l = large(y); return c * l * Math.pow(Math.max(0.02, 1 - puiss(x / l / a, p) - puiss(y / b, p)), 1 / p) + ecart; };
export const YEUX = { x: 0.285, y: 0.1, l: 0.098, h: 0.165 };
export const REPOS = { bras: [0.744, -0.26, 0.12], jambe: [0.33, -0.67, 0.02], aiguille: [0, 0.78, -0.12] };
// du centre du corps à ce qui le porte, en unités de corps : debout sur ses pieds, assis au bord, pendu par les pieds
export const APPUI = { debout: 0.955, assis: 0.7, grimpe: 0, pendu: 0.9 };

// Un ressort : la valeur rejoint sa cible en dépassant un peu, comme une vraie matière.
export class Ressort {
  constructor(v = 0, raide = 160, frein = 14) { this.v = v; this.w = 0; this.cible = v; this.raide = raide; this.frein = frein; }
  pas(dt) { const n = Math.max(1, Math.ceil(dt / 0.012)), h = dt / n; for (let i = 0; i < n; i++) { this.w += ((this.cible - this.v) * this.raide - this.w * this.frein) * h; this.v += this.w * h; } return this.v; }
  poser(v) { this.v = this.cible = v; this.w = 0; }
}

const dresser = (v) => { let a = v % TAU; if (a > Math.PI) a -= TAU; if (a < -Math.PI) a += TAU; return 1.12 * Math.tanh(a / 1.12); };

export function creerAme() {
  const r = {
    saut: new Ressort(0, 120, 11), ecrase: new Ressort(0, 210, 11), penche: new Ressort(0, 90, 11), tete: new Ressort(0, 90, 12),
    bg: new Ressort(0.32, 110, 9), bd: new Ressort(-0.32, 110, 9), avG: new Ressort(0, 110, 12), avD: new Ressort(0, 110, 12),
    gx: new Ressort(0, 170, 24), gy: new Ressort(0, 170, 24), ouvert: new Ressort(1, 420, 34), joue: new Ressort(0, 60, 14), voG: new Ressort(0, 130, 15), voD: new Ressort(0, 130, 15), taille: new Ressort(1, 200, 16), sourcil: new Ressort(0, 120, 16), voix: new Ressort(0, 900, 46),
    assis: new Ressort(0, 150, 20), bonnet: new Ressort(0, 170, 13), jg: new Ressort(0, 130, 12), jd: new Ressort(0, 130, 12),
  };
  const k = { saut: 0, tourne: 0, penche: 0, ecrase: 0, souffle: 0, bras: [{ voile: 0, avant: 0, leve: 0 }, { voile: 0, avant: 0, leve: 0 }], jambes: [0, 0], assis: 0, gx: 0, gy: 0, ouvert: 1, rieur: false, dodo: false, clin: false, taille: 1, sourcil: 0, voix: 0, rond: 1, large: 1, joue: 0, theta: 0, pans: [0, 0], pansX: 0, bonnet: 0 };
  const u = { r, corps: k, theta: 0, vitesse: 0, humeur: 'calme', tHumeur: 0, duree: 0, prochain: 2, cligne: -1, marche: 0, posture: 'debout', fatigue: 0, nuit: false, sens: 1, phase: 0, elan: 0, attend: 0 }; // phase, elan, attend : où en sont ses gestes quand c'est la page qui le mène, à quelle allure, et depuis combien de temps il attend
  u.dire = (h, t, sens, duree) => { u.humeur = h; u.tHumeur = t; u.duree = duree || 0; if (sens) u.sens = sens; };

  // options : cap = angle où pointer l'aiguille ; regard = [-1..1, -1..1] ; calme = mouvement réduit
  u.vivre = (dt, t, { cap = 0.32, regard = [0, 0], calme = false, vx = 0, vy = 0, ferme = false, voix = 0 } = {}) => {
    cap = dresser(cap); if (u.duree && t - u.tHumeur > u.duree) { u.humeur = 'calme'; u.duree = 0; }
    const h = u.humeur, d = t - u.tHumeur, F = u.fatigue, assis = u.posture === 'assis', pendu = u.posture === 'pendu', fin = (s) => { if (d > s) u.humeur = 'calme'; };
    let gx = regard[0], gy = regard[1], rieur = false, ouvre = 1 - 0.4 * F, joue = 0.3, taille = 1, sourcil = 0, bg = 0.32, bd = -0.32, avG = 0, avD = 0, saut = 0, penche = 0, ecrase = 0, tourne = 0, voile = 0, voileD = null, rond = 1, large = 1, clin = false, jg = 0, jd = 0, vrille = 0;
    if (assis) { bg = 0.62; bd = -0.62; const q = calme ? 0 : t * (2.5 - 1.2 * F); jg = -0.42 + 0.34 * Math.sin(q); jd = -0.42 + 0.34 * Math.sin(q + 2.3); }
    if (pendu) { const q = calme ? 0 : Math.sin(t * 1.7) * 0.16; bg = 2.66 + q; bd = -2.66 + q; }
    if (h === 'joie') { // il s'accroupit, saute en tournant, retombe, et rit
      if (assis || pendu) { rieur = d > 0.08; voix = rieur ? 0.95 : 0; joue = 1; bg = 2.3 + Math.sin(d * 14) * 0.3; bd = -bg; penche = Math.sin(d * 9) * 0.09; jg = -0.6 + Math.sin(d * 15) * 0.6; jd = -0.6 - Math.sin(d * 15) * 0.6; saut = Math.abs(Math.sin(d * 7)) * 0.08; fin(1.5); }
      else { const s = d < 0.16 ? 0 : borne((d - 0.16) / 0.62); ecrase = d < 0.16 ? -0.2 : 0; saut = Math.sin(Math.PI * s) * 0.75; tourne = doux(s) * TAU; rieur = d > 0.12; voix = rieur ? 0.95 : 0; joue = 1; bg = 2.5; bd = -2.5; if (d > 0.78 && d < 1.5) saut = Math.abs(Math.sin((d - 0.78) * 8.7)) * 0.16; fin(2.1); }
    } else if (h === 'peine') { gx = Math.sin(d * 9) * 0.9 * Math.max(0, 1 - d); gy = -0.5; sourcil = 0.3; ouvre = 0.8; penche = Math.sin(d * 9) * 0.1 * Math.max(0, 1 - d); bg = 0.1; bd = -0.1; ecrase = -0.05; fin(2); }
    else if (h === 'cherche') { gx = Math.sin(d * 1.3) * 0.7; gy = 0.95; bd = -0.5; avD = -2.1; penche = Math.sin(d * 1.3) * 0.05; vrille = 1; }
    else if (h === 'salue') { rieur = d > 0.2 && d < 2.1; voix = rieur ? 0.72 : 0; joue = 0.8; bd = -2.45 + Math.sin(d * 11) * 0.38; penche = 0.08; fin(2.4); }
    else if (h === 'montre') { const s = u.sens || 1; if (s > 0) bd = -1.62; else bg = 1.62; gx = s * 0.9; penche = -s * 0.07; }
    else if (h === 'dessous') { gy = -1; gx = 0; avD = -0.95; bd = -0.18; ecrase = -0.03; penche = 0.05; } // il montre ce qui est sous lui
    else if (h === 'cache') { voile = 1; ouvre = 0.09; ecrase = -0.04; }
    else if (h === 'guette') { voile = 1; voileD = 0.42; gx = 0.5; gy = 0.1; ecrase = -0.03; }
    else if (h === 'dort') { const q = Math.sin(t * 1.25); ouvre = 0.05; gy = -0.6; gx = 0; penche = 0.13 + q * 0.02; ecrase = q * 0.028 - 0.03; bg = assis ? 0.3 : 0.12; bd = -bg; jg *= 0.12; jd *= 0.12; if (assis) { jg -= 0.3; jd -= 0.3; } joue = 0.55; }
    else if (h === 'somnole') { const c = d % 4.6, v = borne(c / 3.4); if (c < 3.7) { ouvre = 0.52 * (1 - v) + 0.04; penche = 0.2 * v * v; gy = -0.7 * v; } else { ouvre = 1; taille = 1.1; penche = -0.03; gy = 0.2; } bg *= 0.6; bd *= 0.6; } // sa tête tombe, il se redresse d'un coup
    else if (h === 'baille') { const v = Math.sin(Math.PI * borne(d / 1.9)); ouvre = 1 - 0.96 * borne(v * 1.8); voix = v; large = 1 + 0.75 * v; rond = 1 - 0.18 * v; ecrase = 0.09 * v; penche = -0.07 * v; bg = 0.4 + 2.2 * v; avD = -1.5 * v; bd = -0.3 + 0.12 * v; gy = 0.6 * v; joue = 0.5; fin(1.95); }
    else if (h === 'etire') { const v = Math.sin(Math.PI * borne(d / 1.7)); bg = 0.4 + 2.45 * v; bd = -0.4 - 2.45 * v; ecrase = 0.15 * v; penche = Math.sin(d * 3.7) * 0.12 * v; ouvre = 1 - 0.95 * borne(v * 1.6); rieur = d > 1.3; joue = 0.7; gy = 0.7 * v; fin(1.9); }
    else if (h === 'reveil') { // en sursaut, puis il se frotte les yeux, puis il vous reconnaît
      if (d < 0.42) { taille = 1.24; voix = 0.55; rond = 0.62; saut = Math.sin(Math.PI * d / 0.42) * 0.3; bg = 1.5; bd = -1.5; ouvre = 1; } else if (d < 1.5) { voile = 0.93 + Math.sin(d * 21) * 0.07; ouvre = 0.05; penche = Math.sin(d * 10) * 0.03; } else { rieur = d > 1.72; voix = rieur ? 0.6 : 0; joue = 0.9; bd = -2.4 + Math.sin(d * 11) * 0.34; penche = 0.07; } fin(3);
    } else if (h === 'surprise') { taille = 1.22; voix = 0.62; rond = 0.66; saut = d < 0.35 ? Math.sin(Math.PI * d / 0.35) * 0.22 : 0; bg = 0.9; bd = -0.9; fin(1.4); }
    else if (h === 'chatouille') { const v = Math.max(0, 1 - d / 1.35); rieur = true; joue = 1; voix = 0.75 + 0.25 * Math.sin(d * 24); penche = Math.sin(d * 23) * 0.13 * v; saut = Math.abs(Math.sin(d * 12)) * 0.07 * v; bg = 0.75 + Math.sin(d * 27) * 0.35 * v; bd = -0.75 + Math.sin(d * 25 + 1) * 0.35 * v; fin(1.35); }
    else if (h === 'tourni') { const v = Math.max(0, 1 - d / 2.6); gx = Math.cos(d * 9) * 0.95; gy = Math.sin(d * 9) * 0.95; penche = Math.sin(d * 5.5) * 0.17 * v; bg = 0.8 + Math.sin(d * 6) * 0.3; bd = -0.8 + Math.sin(d * 6) * 0.3; voix = 0.35; rond = 0.7; vrille = 0.9 * v + 1; ouvre = 0.92; fin(2.6); }
    else if (h === 'clin') { clin = d > 0.12 && d < 0.62; joue = 0.9; penche = 0.1; bd = -1.9; avD = -0.5; voix = clin ? 0.35 : 0; fin(1); }
    else if (h === 'toque') { const v = Math.abs(Math.sin(d * 9.5)); avD = -1.75 + 0.45 * v; bd = -0.1; gx = regard[0] || 0.1; gy = 0.15; ecrase = -0.02 * v; fin(1.35); }
    else if (h === 'pousse') { const s = u.sens || 1; avG = avD = -1.35; bg = s > 0 ? 0.9 : 0.05; bd = s > 0 ? -0.05 : -0.9; penche = -s * 0.24; sourcil = -0.22; ouvre = 0.72; voix = 0.2; rond = 1.15; ecrase = -0.06 + Math.sin(d * 16) * 0.02; }
    else if (h === 'grimpe') { const q = d * 9.2, s = Math.sin(q); bg = 2.55 + 0.42 * s; bd = -2.55 + 0.42 * s; penche = 0.07 * s; jg = -0.35 + 0.5 * s; jd = -0.35 - 0.5 * s; gy = 0.95; sourcil = -0.1; ecrase = 0.05 * Math.cos(q * 2); }
    else if (h === 'rappel') { // au bout de sa corde : une main après l'autre, les pieds contre le téléphone ; s'il attend, il vous fait signe
      const q = u.phase, s = u.sens || 1, v = Math.sin(q), a = u.attend, signe = a > 0.9 && a % 5.2 < 2.3, tient = 2.32 + 0.24 * v, libre = signe ? 1.9 + 0.42 * Math.sin(a * 11) : 1.15 - 0.5 * v; bg = s > 0 ? libre : tient; bd = s > 0 ? -tient : -libre; if (!signe) { if (s > 0) avG = -1.5; else avD = -1.5; }
      jg = -0.34 + 0.46 * v; jd = -0.34 - 0.46 * v; rieur = signe || u.elan > 0.72; joue = 0.8; voix = rieur ? 0.8 : 0.1; if (!signe) { gx = s * 0.35; gy = a > 0.5 ? 0 : -0.75; } else { gx = gy = 0; } }
    else if (h === 'glisse') { bg = 2.35 + Math.sin(d * 17) * 0.16; bd = -2.35 + Math.sin(d * 15) * 0.16; rieur = true; joue = 1; voix = 0.95; jg = -0.9; jd = -0.7; gy = -0.5; }
    else if (h === 'tombe') { bg = 1.9 + Math.sin(d * 30) * 0.7; bd = -1.9 + Math.sin(d * 30 + 1) * 0.7; taille = 1.18; voix = 0.6; rond = 0.7; jg = Math.sin(d * 26) * 0.7; jd = -jg; gy = -0.6; }
    else if (h === 'applaudit') { const v = Math.abs(Math.sin(d * 11)); avG = avD = -1.3; bg = 0.2 - 0.5 * v; bd = -bg; rieur = true; joue = 0.9; voix = 0.55; saut = Math.abs(Math.sin(d * 5.5)) * 0.05; fin(1.7); }
    else if (h === 'danse') { const q = d * 6.6; penche = Math.sin(q) * 0.16; bg = 1.5 + Math.sin(q) * 1.05; bd = -1.5 + Math.sin(q) * 1.05; saut = Math.abs(Math.sin(q)) * 0.16; rieur = true; joue = 0.9; voix = 0.45 + 0.3 * Math.sin(q * 2); jg += Math.max(0, Math.sin(q)) * 0.5; jd += Math.max(0, -Math.sin(q)) * 0.5; }
    else if (h === 'parle') { const q = calme ? 0 : d * 2.1; voix = calme ? 0 : Math.max(voix, borne(0.5 + 0.55 * Math.sin(d * 15.7) * Math.sin(d * 3.9 + 0.6) + 0.2 * Math.sin(d * 9.1))); bg = 0.42 + 0.3 * Math.max(0, Math.sin(q)); bd = -0.42 - 0.5 * Math.max(0, Math.sin(q + 2.2)); penche = 0.045 * Math.sin(q * 0.8); gy = 0.1; }
    else if (h === 'fier') { rieur = true; joue = 0.7; bg = 0.95; bd = -0.95; ecrase = 0.03; }
    // cligner des yeux, de temps en temps, parfois deux fois ; plus lentement quand il est fatigué
    if (!calme && !rieur && !clin && ouvre > 0.45) { if (t > u.prochain) { u.cligne = t; u.prochain = t + (Math.random() < 0.18 ? 0.32 : 2.2 + Math.random() * 3.4); } if (t - u.cligne < 0.11 + 0.2 * F) ouvre = 0; }
    if (ferme) ouvre = 0;
    // la marche : les jambes suivent la vitesse, les bras balancent, l'aiguille traîne
    const allure = calme || assis || pendu ? 0 : borne(Math.abs(vx) * 0.55); u.marche += dt * (4 + 16 * allure) * (allure > 0.04 ? 1 : 0); const foulee = Math.sin(u.marche) * 0.75 * allure;
    r.gx.cible = borne(gx, -1, 1); r.gy.cible = borne(gy, -1, 1); r.ouvert.cible = ouvre; r.joue.cible = joue; r.taille.cible = taille; r.sourcil.cible = sourcil; r.voix.cible = voix;
    r.bg.cible = bg + borne(-vy * 0.5, -0.4, 1.3); r.bd.cible = bd - borne(-vy * 0.5, -0.4, 1.3); r.avG.cible = avG + foulee; r.avD.cible = avD - foulee; r.saut.cible = saut; r.penche.cible = penche - borne(vx * 0.12, -0.22, 0.22); r.ecrase.cible = ecrase; r.voG.cible = voile; r.voD.cible = voileD ?? voile;
    r.assis.cible = assis ? 1 : 0; r.jg.cible = jg; r.jd.cible = jd; r.bonnet.cible = u.nuit && h === 'dort' ? 1 : 0;
    if (calme) for (const n in r) r[n].poser(r[n].cible); else for (const n in r) r[n].pas(Math.min(dt, 0.05));
    if (h === 'joie' && !calme && !assis && !pendu) r.saut.v = saut;
    // ce que les corps vont lire
    const souffle = calme ? 0 : Math.sin(t * (2.1 - 0.7 * F)) * 0.012;
    k.saut = r.saut.v + (calme ? 0 : Math.abs(foulee) * 0.09); k.tourne = calme ? 0 : tourne; k.penche = r.penche.v; k.ecrase = borne(r.ecrase.v + souffle + (calme ? 0 : borne(r.saut.w * 0.012, -0.12, 0.12)), -0.3, 0.3);
    k.bras[0].voile = borne(r.voG.v, 0, 1.08); k.bras[1].voile = borne(r.voD.v, 0, 1.08); k.bras[0].avant = r.avG.v; k.bras[1].avant = r.avD.v; k.bras[0].leve = r.bg.v; k.bras[1].leve = r.bd.v;
    k.assis = borne(r.assis.v, 0, 1.1); k.jambes[0] = r.jg.v - foulee * 1.1; k.jambes[1] = r.jd.v + foulee * 1.1;
    k.gx = r.gx.v; k.gy = r.gy.v; k.ouvert = r.ouvert.v; k.rieur = rieur; k.clin = clin; k.dodo = (h === 'dort' || h === 'baille' || (h === 'somnole' && ouvre < 0.1)) && r.ouvert.v < 0.22; k.taille = r.taille.v; k.sourcil = r.sourcil.v; k.voix = borne(r.voix.v); k.rond = rond; k.large = large; k.joue = borne(r.joue.v); k.bonnet = borne(r.bonnet.v, 0, 1.2);
    for (let i = 0; i < 2; i++) k.pans[i] = (calme ? 0 : Math.sin(t * 2.3 + i) * 0.05) + borne(-vx * 0.5 + r.penche.w * 0.05, -0.9, 0.9); k.pansX = 0.1 + borne(r.saut.w * 0.12, -0.3, 1.2);
    // l'aiguille est une vraie aiguille : elle dépasse son cap, puis revient
    const vers = vrille ? u.theta + 1.4 * vrille : h === 'peine' ? cap + 1.1 : h === 'dort' ? 1.5 : cap + borne(vx * 0.35, -0.9, 0.9); let ecart = (vers - u.theta) % TAU; if (ecart > Math.PI) ecart -= TAU; if (ecart < -Math.PI) ecart += TAU;
    const pas = Math.min(dt, 0.033); u.vitesse += (ecart * 46 - u.vitesse * 5.6) * pas; u.theta += u.vitesse * pas; if (calme) { u.theta = cap; u.vitesse = 0; }
    k.theta = u.theta + (calme ? 0 : Math.sin(t * 3.1) * 0.02);
    return k;
  };
  return u;
}
// d'un corps à l'autre (la 3D relaie la version légère, ou l'inverse) : même humeur, mêmes élans, rien ne saute
export function recopier(de, vers) {
  for (const n in vers.r) for (const c of ['v', 'w', 'cible']) vers.r[n][c] = de.r[n][c];
  for (const c of ['theta', 'vitesse', 'humeur', 'tHumeur', 'duree', 'prochain', 'cligne', 'marche', 'posture', 'fatigue', 'nuit', 'sens', 'phase', 'elan', 'attend']) vers[c] = de[c];
}
