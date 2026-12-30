// La vie de Nord autour du téléphone : où il va, ce qu'il y fait. Des petites scènes, tirées au hasard, jamais deux fois la même de suite.
// Tout est en pixels de la scène ; la 3D et la version légère lisent la même chose.
import { APPUI, borne, doux, TAU } from './ame.js';

export const DESCENTE = { leve: 0.03, coin: 0.11, passe: 0.175, lache: 0.44, pose: 0.62 }; // les temps de la descente, de 0 (assis en haut) à 1 (posé en bas)
const PI = Math.PI, SIEGE = -0.42, entre = (a, b, u) => a + (b - a) * u, vite = (u) => u * u, lent = (u) => 1 - (1 - u) * (1 - u);

/* m, à chaque image : { pt(u, v) → [x, y] sur la face du téléphone (de -1 à 1), rz : son inclinaison, W, H, V : la scène et sa partie visible, sol, R : la taille de Nord ici,
   petit : un écran de téléphone, poste : [x, y] où l'acte le place, places : { bouton: [x, y, sens] }, cotes : il y a de la place à côté du téléphone, calme : pas de grands gestes } */
export function creerVie({ humeur, secouer, tourner, dire, evenement = () => {}, hasard = Math.random }) {
  let file = [], pas = null, t0 = 0, de = null, m = null, derniere = '', prochaine = 0, nom = '', maintenant = 0, fatigue = 0, endormi = false, ou = SIEGE, w = 0, mode = 'non', tenu = null, vol = null;
  const p = { x: 0, y: 0, R: 60, rz: 0, ry: 0, posture: 'assis', devant: true, ombre: 0, vise: null, corde: null, w: 0 };

  /* ---------- les endroits ---------- */
  // le centre du corps, une fois posé sur un point, dans une posture et une inclinaison données
  const pose = ([x, y], posture = 'debout', rz = 0, R = m.R) => [x - Math.sin(rz) * APPUI[posture] * R, y - Math.cos(rz) * APPUI[posture] * R];
  const crete = (u = ou) => m.pt(u, 1); // le bord du haut
  const flanc = (s, v, dehors = 0.5) => { const [x, y] = m.pt(s, v); return [x + s * m.R * dehors, y]; };
  const pied = (s) => { const [x] = m.pt(s, -0.3), g = m.R * (m.petit ? 0.8 : 1.15); return [borne(x + s * m.R * 1.02, g, m.W - g), m.sol]; };
  const poste = () => [m.poste[0], m.poste[1] + APPUI.debout * m.R];
  const versBord = (x) => { const [g] = m.pt(-1, 1), [d] = m.pt(1, 1); return borne((x - g) / (d - g || 1) * 2 - 1, -0.86, 0.86); };

  /* ---------- les gestes ---------- */
  // assis au bord du téléphone : il suit chacun de ses mouvements
  const assis = (d, o = {}) => ({ d, posture: 'assis', va() { const [x, y] = pose(crete(), 'assis', m.rz); return { x, y, rz: m.rz, ry: 0.08 }; }, ...o });
  const debout = (d, f, o = {}) => ({ d, posture: 'debout', va() { const [x, y] = pose(f()); return { x, y, rz: 0, ry: o.ry || 0 }; }, ...o });
  // un bond, en cloche, jusqu'à un point qui peut bouger
  const bond = (f, { h = 1.1, d = 0.62, arrivee = 'debout', rz = 0, tour = 0, ry = 0, taille, ...o } = {}) => ({ d, posture: 'debout', humeur: 'tombe', va(u, a) { const but = typeof rz === 'function' ? rz() : rz, R = entre(a.R, taille || m.R, doux(u)), [x, y] = pose(f(), arrivee, but, taille || m.R); return { x: entre(a.x, x, u), y: entre(a.y, y, u) - Math.sin(PI * u) * h * m.R, rz: entre(a.rz, but, u) + tour * TAU * doux(u), ry: entre(a.ry, ry, u), R }; }, ...o });
  // il court au sol ; la durée suit la distance
  const courir = (f, { allure = 6.4, ...o } = {}) => ({ d: (a) => Math.max(0.25, Math.abs(f()[0] - a.x) / (allure * (1 - 0.45 * fatigue) * m.R)), posture: 'debout', va(u, a) { const [x, y] = pose(f()); return { x: entre(a.x, x, doux(u)), y: entre(a.y, y, borne(u * 6)), rz: 0, ry: 0 }; }, ...o });
  const grimper = (s, d = 1.7) => ({ d, posture: 'grimpe', humeur: 'grimpe', va(u) { const v = u - 0.018 * Math.sin(u * TAU * 5), [x, y] = flanc(s, entre(m.petit ? -0.2 : -0.5, 0.9, v), 0.42); return { x, y, rz: m.rz - s * 0.1, ry: -s * 0.75 }; } });
  const glisser = (s, d = 0.95) => ({ d, posture: 'debout', humeur: 'glisse', va(u) { const [x, y] = flanc(s, entre(0.92, m.petit ? -0.2 : -0.5, vite(u)), 0.36); return { x, y, rz: m.rz + s * 0.14, ry: -s * 0.3 }; } });
  const seisme = (o) => ({ d: 0, debut: () => secouer(o) }), atterrit = (f = 0.45) => seisme({ y: f, rz: ou * 0.35 });
  const dit = (texte, d) => ({ d: 0, debut: () => dire(texte, d) });

  // du sol jusqu'en haut : il s'accroche, grimpe, et s'assied
  const remonter = (s) => [bond(() => { const [x, y] = flanc(s, m.petit ? -0.2 : -0.5, 0.42); return [x, y + m.R * APPUI.debout]; }, { h: 0.4, d: 0.36 }), grimper(s), bond(crete, { h: 0.9, d: 0.42, arrivee: 'assis', rz: () => m.rz }), atterrit(0.4), assis(0.9, { humeur: 'fier' })];
  const rentrer = () => (mode === 'assis' ? remonter(p.x > m.pt(0, 0)[0] ? 1 : -1) : [courir(poste), debout(0.2, poste)]);
  const cote = () => (hasard() < 0.5 ? 1 : -1);

  /* ---------- les petites scènes ---------- */
  const SCENES = {
    // il se laisse pendre par les pieds et regarde l'écran à l'envers
    pendu: () => { const tenir = (d, o) => ({ d, posture: 'pendu', vise: 'ecran', ...o }); return [
      tenir(0.62, { humeur: 'tombe', va(u) { const r = m.rz + PI * doux(u), [x, y] = pose(crete(), 'pendu', r); return { x, y, rz: r, ry: 0 }; } }), seisme({ rx: 0.5 }),
      tenir(4.4, { humeur: 'calme', debut: () => { if (hasard() < 0.7) dire('D’ici aussi,\nça monte ?', 3600); }, va(u, a, t) { const r = m.rz + PI + Math.sin(t * 2.3) * 0.16 * (1 - 0.6 * u), [x, y] = pose(crete(), 'pendu', r); return { x, y, rz: r, ry: 0 }; } }),
      tenir(0.6, { humeur: 'grimpe', va(u) { const r = m.rz + PI + PI * doux(u), [x, y] = pose(crete(), 'pendu', r); return { x, y, rz: r, ry: 0 }; }, fin: () => { p.rz -= TAU; } }),
      { d: 0.24, posture: 'assis', humeur: 'fier', va(u, a) { const [x, y] = pose(crete(), 'assis', m.rz); return { x: entre(a.x, x, u), y: entre(a.y, y, u), rz: entre(a.rz, m.rz, u), ry: 0 }; } }, assis(0.7, { humeur: 'fier' })]; },
    // trois sauts sur le téléphone, qui plie un peu à chaque fois
    trampoline: () => [...[0.9, 1.3, 1.75].flatMap((h, i) => [bond(crete, { h, d: 0.36 + 0.09 * i, rz: () => m.rz, humeur: 'glisse', tour: i === 2 ? 1 : 0 }), seisme({ y: 0.5 + 0.2 * i, rz: ou * 0.35 })]), assis(1.5, { humeur: 'joie' })],
    // il change de coin
    promene: () => { const a0 = ou, u = ou < 0 ? 0.4 : SIEGE; return [{ d: 1.1 + 0.8 * fatigue, posture: 'debout', va(v, a) { const [x, y] = pose(crete(entre(a0, u, v)), 'debout', m.rz); return { x, y: entre(a.y, y, borne(v * 6)), rz: m.rz, ry: 0 }; }, fin: () => { ou = u; } }, assis(0.6)]; },
    // il toque à la vitre, puis il écoute
    toque: () => [assis(1.2, { humeur: 'dessous', vise: 'ecran' }), assis(1.4, { humeur: 'toque', vise: 'ecran', debut: () => { for (const q of [0.15, 0.48, 0.81]) setTimeout(() => secouer({ rx: 0.16, y: 0.08 }), q * 1000); } }), assis(1.1, { humeur: 'clin' })],
    // il tombe derrière, et on le retrouve de l'autre côté
    cachette: () => { const s = m.petit ? 1 : cote(), bout = (e) => { const [x, y] = m.pt(s, 0.36); return { x: x + s * entre(-m.R * 1.2, m.R * 0.42, e), y, rz: -s * 0.36 * borne(e), ry: 0 }; }, derriere = (d, o) => ({ d, derriere: true, posture: 'debout', ...o }); return [
      bond(() => { const [x, y] = crete(); return [x, y - m.R * 0.4]; }, { h: 1.3, d: 0.42, rz: () => m.rz, humeur: 'surprise' }), derriere(0.36, { humeur: 'tombe', va: (u, a) => ({ x: a.x, y: a.y + vite(u) * m.R * 3.6, rz: a.rz, ry: 0 }) }), derriere(1, { va: () => { const [x, y] = m.pt(0, 0.1); return { x, y, rz: 0, ry: 0 }; } }),
      derriere(0.5, { va: (u) => bout(lent(u)) }), derriere(2, { humeur: 'salue', debut: () => dire('Coucou !', 1900), va: () => bout(1) }), derriere(0.36, { va: (u) => bout(1 - vite(u)) }),
      derriere(0.45, { va: () => { const [x, y] = m.pt(ou, 0.55); return { x, y, rz: 0, ry: 0 }; } }), derriere(0.4, { humeur: 'glisse', va(u, a) { const [x, y] = crete(); return { x, y: entre(a.y, y - m.R * 1.9, lent(u)), rz: 0, ry: 0 }; } }), bond(crete, { h: 0.1, d: 0.26, arrivee: 'assis', rz: () => m.rz }), atterrit(), assis(1.2, { humeur: 'joie' })]; },
    // il glisse le long du téléphone, le pousse : le téléphone fait un tour ; puis il remonte
    toboggan: () => { const s = m.petit ? 1 : -1, la = () => pied(s), b = m.places.bouton; return [bond(() => { const [x, y] = m.pt(s, 0.92); return [x + s * m.R * 0.36, y + m.R * APPUI.debout]; }, { h: 0.5, d: 0.4 }), glisser(s), bond(la, { h: 0.25, d: 0.24 }), seisme({ rz: -0.25 * s }), debout(0.6, la, { humeur: 'fier' }),
      debout(1, la, { humeur: 'pousse', sens: -s, ry: -s * 0.5 }), debout(1.7, la, { humeur: 'surprise', debut: () => tourner() }), debout(1.6, la, { humeur: 'applaudit' }),
      ...(b ? [courir(() => m.places.bouton || la()), debout(2.8, () => m.places.bouton || la(), { humeur: 'montre', sens: b[2], debut: () => dire('C’est par ici.', 2600) }), courir(la)] : []), ...remonter(s)]; },
    baille: () => [assis(2, { humeur: 'baille' }), assis(0.6)], etire: () => [assis(2, { humeur: 'etire' }), assis(0.4)],
    somnole: () => [assis(6.5, { humeur: 'somnole' }), assis(2, { humeur: 'baille' })],
    clin: () => [assis(1, { humeur: 'clin' })], danse: () => [assis(2.6, { humeur: 'danse' })],
    invite: () => [assis(3.4, { humeur: 'dessous', vise: 'ecran', debut: () => { dire('Touchez l’écran,\non entre.', 5200); evenement('invite'); } })],
    /* à côté du téléphone, dans les autres sections */
    // il grimpe, regarde de là-haut, puis redescend en glissant
    visite: () => { const s = Math.sign(m.poste[0] - m.pt(0, 0)[0]) || 1; ou = s * 0.4; return [courir(() => pied(s)), ...remonter(s), assis(2.4, { humeur: 'dessous', vise: 'ecran' }), assis(2.6), bond(() => { const [x, y] = m.pt(s, 0.92); return [x + s * m.R * 0.36, y + m.R * APPUI.debout]; }, { h: 0.5, d: 0.4 }), glisser(s), bond(() => pied(s), { h: 0.25, d: 0.24 }), debout(0.6, () => pied(s), { humeur: 'fier' }), courir(poste), debout(0.2, poste)]; },
    cache: () => { const s = Math.sign(m.poste[0] - m.pt(0, 0)[0]) || 1, dedans = () => { const [x] = m.pt(s, 0); return [x - s * m.R * 1.3, m.poste[1] + APPUI.debout * m.R]; }, guet = () => { const [x] = m.pt(s, 0); return [x + s * m.R * 0.25, m.poste[1] + APPUI.debout * m.R]; }; return [courir(() => { const [x] = m.pt(s, 0); return [x + s * m.R * 1.05, m.poste[1] + APPUI.debout * m.R]; }), courir(dedans, { derriere: true, allure: 4.5 }), debout(0.9, dedans, { derriere: true }), courir(guet, { derriere: true, allure: 3 }), debout(1.6, guet, { derriere: true, humeur: 'salue', debut: () => dire('Coucou !', 1500) }), courir(poste, { derriere: true, allure: 3.4 }), debout(0.2, poste)]; },
    pousse: () => { const s = Math.sign(m.poste[0] - m.pt(0, 0)[0]) || 1, la = () => pied(s); return [courir(la), debout(1, la, { humeur: 'pousse', sens: -s, ry: -s * 0.5 }), debout(1.6, la, { humeur: 'surprise', debut: () => tourner() }), debout(1.4, la, { humeur: 'applaudit' }), courir(poste), debout(0.2, poste)]; },
    valse: () => [debout(2.8, poste, { humeur: 'danse' })], bras: () => [debout(1.9, poste, { humeur: 'etire' })], bouche: () => [debout(2, poste, { humeur: 'baille' })], hop: () => [bond(poste, { h: 1.2, d: 0.6, tour: 1, humeur: 'glisse' }), debout(1, poste, { humeur: 'fier' })],
  };
  // ce qu'il a envie de faire, selon l'endroit et selon l'heure
  const envies = () => {
    if (mode === 'assis') return fatigue > 0.4 ? ['baille', 'somnole', 'somnole', 'etire', 'promene', 'invite'] : ['pendu', 'trampoline', 'cachette', 'promene', 'toque', 'clin', 'danse', 'invite', ...(m.cotes ? ['toboggan', 'toboggan'] : [])];
    if (fatigue > 0.4) return ['bouche', 'bras']; if (m.calme) return ['bras', 'hop']; return ['valse', 'bras', 'hop', ...(m.petit ? [] : ['cache', 'pousse']), ...(m.dessus ? ['visite', 'visite'] : [])];
  };

  function suivre(t) {
    if (pas && pas.fin) pas.fin(); const q = file.shift(); if (!q) { pas = null; nom = ''; prochaine = t + entre(3.8, 7.5, hasard()) * (1 + fatigue); humeur(endormi ? 'dort' : 'calme'); evenement('fin'); return; }
    pas = q; t0 = t; de = { x: p.x, y: p.y, rz: p.rz, ry: p.ry, R: p.R }; pas.duree = typeof q.d === 'function' ? q.d(de) : q.d; if (q.debut) q.debut(); if (q.va) humeur(q.humeur || 'calme', q.sens); if (!pas.duree) suivre(t);
  }
  const jouer = (n, etapes) => { nom = n; file = etapes; pas = null; vol = null; suivre(maintenant); };
  const lancer = (n) => { derniere = n; jouer(n, SCENES[n]()); };

  /* ---------- la descente ---------- */
  // La page défile : il court jusqu'au coin du téléphone, y noue son foulard, descend en rappel, repousse le téléphone des deux pieds et se pose à côté du jeu.
  // d.c dit où l'on en est, de 0 à 1 : quand la page remonte, il remonte. d.s : de quel côté. d.bord : ce qu'il ne doit pas toucher, à côté du téléphone. d.v1 : d'où il saute. d.fixe(u, v) : un point du téléphone, comme s'il ne tournait pas. d.arrive : où il se pose, [x, sol, R].
  let rejoint = null, voulue = '', cAvant = 0, allant = 0, bougeA = 0;
  function rappel(d, v, t, lieu) { // au bout de la corde, à la hauteur v : son corps, et la main qui tient
    const { s } = d, R = m.R, [cx, cy] = lieu(s * 0.985, 0.905), [px, py] = lieu(s, v), long = Math.max(0, py - cy), q = Math.max(0, long - R * 0.75) / (R * 1.5) * PI, place = s * (d.bord - px) / R - 0.88, ecart = borne(place, -0.3, 0.84), saute = Math.abs(allant) * Math.pow(Math.sin(q), 2) * borne((place - ecart) / 0.55), balance = 0.05 * (1 - Math.abs(allant)) * (1 - Math.cos((t - bougeA) * 1.7)) / 2 * borne(place - ecart);
    const x = px + s * (R * (ecart + 0.55 * saute) + long * balance), y = py, rz = -s * (0.46 + 0.2 * saute), hx = -s * 0.74, hy = 0.08, c = Math.cos(rz), n = Math.sin(rz);
    return { x, y, rz, place: place - ecart, ry: -s * 0.42, coin: [cx, cy], main: [x + R * (hx * c - hy * n), y - R * (hx * n + hy * c)], q };
  }
  function descendre(d, t, dt, ame, humeurVue) {
    const { c, s } = d, R = m.R, T = DESCENTE, demi = Math.max(1, m.pt(s, 0)[1] - m.pt(s, 1)[1]), v0 = 0.95 - 0.95 * R / demi, v1 = Math.min(d.v1, v0 - 0.04), dc = c - cAvant; cAvant = c; if (Math.abs(dc) > 1e-5) bougeA = t;
    allant += (borne(dc / Math.max(dt, 0.001) / 0.55, -1, 1) - allant) * (1 - Math.exp(-dt * 9)); const attend = t - bougeA; let q, h = 'calme', corde = null, phase = 0, r = R;
    if (c < T.leve) { const [x, y] = pose(crete(), 'assis', m.rz); q = { x, y, rz: m.rz, ry: 0.08, posture: 'assis' }; h = 'dessous'; }
    else if (c < T.coin) { const u = (c - T.leve) / (T.coin - T.leve), [x, y] = pose(crete(entre(ou, s * 0.76, u)), 'debout', m.rz), a = pose(crete(), 'assis', m.rz), k = borne(u * 5); q = { x: entre(a[0], x, k), y: entre(a[1], y, k), rz: m.rz, ry: 0, posture: 'debout' }; if (attend > 0.7) h = 'dessous'; if (u > 0.8) { const a = m.pt(s * 0.985, 0.905); corde = { a, b: a, noeud: (u - 0.8) * 5 }; } }
    else if (c < T.passe) { // il enjambe le coin, dos au vide
      const u = doux((c - T.coin) / (T.passe - T.coin)), a = pose(crete(s * 0.76), 'debout', m.rz), z = rappel(d, v0, t, m.pt), [cx, cy] = m.pt(s * 0.7, 0.86), a1 = Math.atan2(a[1] - cy, (a[0] - cx) * s), a2 = Math.atan2(z.y - cy, (z.x - cx) * s), r = entre(Math.hypot(a[0] - cx, a[1] - cy), Math.hypot(z.x - cx, z.y - cy), u), g = entre(a1, a2, u);
      const x = cx + s * r * Math.cos(g), y = cy + r * Math.sin(g); q = { x, y, rz: entre(m.rz, z.rz, u), ry: entre(0, z.ry, u), posture: 'debout' }; h = 'rappel'; phase = z.q; const tr = q.rz - z.rz, cs = Math.cos(tr), n = Math.sin(tr), mx = z.main[0] - z.x, my = z.main[1] - z.y, tend = borne(u * 3); corde = { a: z.coin, b: [entre(z.coin[0], x + mx * cs + my * n, tend), entre(z.coin[1], y + my * cs - mx * n, tend)] };
    } else if (c < T.lache) { const z = rappel(d, entre(v0, v1, (c - T.passe) / (T.lache - T.passe)), t, m.pt); q = { ...z, posture: 'debout' }; h = 'rappel'; phase = z.q; corde = { a: z.coin, b: z.main }; }
    else { // il repousse le téléphone, qui part en tournant ; il retombe sur ses pieds, et la corde revient
      const u = borne((c - T.lache) / (T.pose - T.lache)), z = rappel(d, v1, t, d.fixe), e = borne(u / 0.42), k = 1 - (1 - e) * (1 - e), [xa, sol, Ra] = d.arrive; r = entre(R, Ra, doux(u));
      q = { x: entre(z.x, xa, doux(u)) + s * R * 0.6 * borne(z.place, 0, 0.9) * Math.sin(PI * u), y: entre(z.y, sol - APPUI.debout * Ra, u * u) - R * 0.9 * Math.sin(PI * u), rz: u < 1 ? entre(z.rz, -s * TAU, doux(u)) : 0, ry: entre(z.ry, 0, u), posture: 'debout' }; h = u < 1 ? 'glisse' : dc >= 0 && attend < 0.1 ? 'fier' : 'calme'; phase = z.q;
      if (e < 1) { const cs = Math.cos(q.rz - z.rz), n = Math.sin(q.rz - z.rz), mx = z.main[0] - z.x, my = z.main[1] - z.y, b = [q.x + mx * cs + my * n, q.y + my * cs - mx * n]; corde = { a: [entre(z.coin[0], b[0], k), entre(z.coin[1], b[1], k)], b, noeud: 1 - k }; }
    }
    if (rejoint) { const k = doux(borne((t - rejoint.t) / 0.34)); if (k >= 1) rejoint = null; else { r = entre(rejoint.R, r, k); q.x = entre(rejoint.x, q.x, k); q.y = entre(rejoint.y, q.y, k) - Math.sin(PI * k) * rejoint.haut; q.rz = entre(rejoint.rz, q.rz, k); q.ry = entre(rejoint.ry, q.ry, k); if (corde) corde = null; } }
    Object.assign(p, { x: q.x, y: q.y, rz: q.rz, ry: q.ry, R: r, posture: q.posture, devant: true, vise: null, ombre: c >= T.pose ? 1 : 0, corde, w: 1 }); w = 1;
    if (ame) { ame.phase = phase; ame.elan = Math.abs(allant); ame.attend = attend; ame.remonte = allant < -0.05; } if (h !== voulue || (h !== 'calme' && humeurVue === 'calme')) { voulue = h; humeur(h, -s, h === 'fier' ? 1.6 : 0); } return p;
  }

  /* ---------- les passages ---------- */
  // D'une section à l'autre, c'est lui qui fait bouger la page : il court derrière le téléphone, le pousse à sa nouvelle place, et s'arrête, fier de lui. Si la page remonte, il le tire.
  // d : f (de 0 à 1), genre ('pousse' : d'un bord à l'autre ; 'tourne' : sur place ; 'feuille' : la page blanche le soulève), s0 et s1 (son côté au départ et à l'arrivée), de et vers ([x, sol, R]),
  //     cadre ([gauche, haut, droite, bas] du téléphone), tour (le téléphone fait un tour complet), saut (il descend de son petit monde), feuille (le haut de la page blanche)
  let fAvant = 0;
  function passer(d, t, dt, ame, humeurVue) {
    const { f, s0, s1, de: [x0, y0, R0], vers: [x1, y1, R1], cadre } = d, df = f - fAvant; fAvant = f; if (Math.abs(df) > 1e-5) bougeA = t; allant += (borne(df / Math.max(dt, 0.001) / 0.8, -1, 1) - allant) * (1 - Math.exp(-dt * 9));
    const R = entre(R0, R1, doux(borne((f - 0.3) / 0.4))), sol = entre(y0, y1, doux(borne((f - 0.3) / 0.4))), bord = (s) => (s > 0 ? cadre[2] : cadre[0]), attend = t - bougeA, part = (a, b) => borne((f - a) / (b - a)); let x, y = sol, ry = 0, h = 'calme', sens = -s1, devant = true, ombre = 1;
    if (d.genre === 'feuille') { // la page blanche monte : elle le soulève ; il s'amuse, puis saute derrière
      const haut = Math.min(sol, d.feuille + 2), leve = borne((sol - haut) / (R * 0.8)), saute = part(d.saute, d.saute + 0.12); x = x0; y = haut - Math.sin(PI * Math.min(1, saute * 1.25)) * R * 1.1 + R * 3.4 * Math.max(0, saute - 0.5) * 2; h = saute > 0 ? 'glisse' : leve > 0 ? 'fier' : 'calme'; ombre = leve > 0 || saute ? 0 : 1; sens = s0;
    } else if (d.genre === 'tourne') { // sur place, du même côté : il pousse le bord, le téléphone pivote
      const contre = bord(s0) + s0 * R * 0.72, va = doux(part(0.06, 0.2)) * (1 - doux(part(d.tour ? 0.36 : 0.62, d.tour ? 0.5 : 0.84))); x = entre(entre(x0, x1, doux(part(0.4, 0.8))), s0 > 0 ? Math.min(contre, Math.max(x0, x1)) : Math.max(contre, Math.min(x0, x1)), va); ry = -0.55 * s0 * va; h = f > 0.16 && va > 0.45 ? 'pousse' : d.tour && f > 0.4 && f < 0.8 ? 'surprise' : f >= 0.8 ? 'fier' : 'calme';
    } else {
      const tient = (v) => borne(v, R * 0.94, m.W - R * 0.94), a = tient(bord(s0) + s0 * R * 1.04), contre = tient(bord(s1) + s1 * R * 0.8), dehors = part(0.03, 0.11), derriere = part(0.12, 0.27), place = doux(part(0.8, 0.94));
      if (f < 0.12) { x = entre(x0, a, d.saut ? 1 : doux(dehors)); } else if (f < 0.27) { x = entre(a, contre, derriere); devant = false; ry = 0; }
      else { x = entre(contre, x1, place); h = 'pousse'; ry = -s1 * 0.5 * (1 - place);
        // un grand élan : le téléphone lui échappe en tournant sur lui-même, il court derrière et le rattrape
        if (d.tour) { const lache = part(0.4, 0.75); if (f > 0.4) { x = entre(d.la ?? contre, x1, lache); ry = 0; h = f < 0.75 ? 'glisse' : 'fier'; } else d.lacher(contre); }
        if (place > 0.15) h = 'fier'; }
    }
    // s'il attend au milieu, il se tourne vers vous et vous fait signe
    if (attend > 0.9 && h === 'pousse') { h = attend % 5.2 < 2.3 ? 'salue' : 'pousse'; if (h === 'salue') ry *= 0.2; }
    y -= APPUI.debout * R; let r = R, rz = 0; if (rejoint) { const k = doux(borne((t - rejoint.t) / 0.34)); if (k >= 1) rejoint = null; else { r = entre(rejoint.R, R, k); x = entre(rejoint.x, x, k); y = entre(rejoint.y, y, k) - Math.sin(PI * k) * rejoint.haut; rz = entre(rejoint.rz, 0, k); ry = entre(rejoint.ry, ry, k); } }
    Object.assign(p, { x, y, rz, ry, R: r, posture: 'debout', devant, vise: null, ombre, corde: null, w: 1 }); w = 1;
    if (h !== voulue || (h !== 'calme' && humeurVue === 'calme' && !(h === 'surprise' || h === 'salue'))) { voulue = h; humeur(h, sens, h === 'fier' ? 1.6 : 0); } return p;
  }

  // lâché : il tombe, rebondit, et retombe sur ses pieds, ou sur le téléphone s'il est dessous
  function tomber(dt) {
    const R = m.R, bas = p.y + APPUI.assis * R; vol.vy += 42 * R * dt; p.x += vol.vx * dt; p.y += vol.vy * dt; p.rz += (0 - p.rz) * (1 - Math.exp(-dt * 7));
    if (p.x < R * 0.8 || p.x > m.W - R * 0.8) { p.x = borne(p.x, R * 0.8, m.W - R * 0.8); vol.vx *= -0.5; }
    const [g] = m.pt(-1, 1), [d] = m.pt(1, 1);
    if (vol.vy > 0 && mode === 'assis' && p.x > g && p.x < d) { const u = versBord(p.x), [, y] = crete(u); if (bas <= y + 4 && p.y + APPUI.assis * R >= y) { ou = u; vol = null; jouer('retombe', [atterrit(0.8), assis(1.6, { humeur: 'joie' })]); return; } }
    if (p.y + APPUI.debout * R > m.sol) { p.y = m.sol - APPUI.debout * R; vol.vx *= 0.6; if (vol.vy > 9 * R) { vol.vy *= -0.36; humeur('surprise'); } else { vol = null; const la = p.x; jouer('retombe', [debout(1.7, () => [la, m.sol], { humeur: hasard() < 0.5 ? 'tourni' : 'fier' }), ...rentrer()]); } }
  }

  return {
    p, get nom() { return nom; }, get occupe() { return !!(pas || tenu || vol); }, get tenu() { return !!tenu; }, get mode() { return mode; },
    // l'image d'après. m : l'endroit ; ici : 'assis' (chez lui, sur le téléphone), 'poste' (l'acte le place), 'descente' et 'passage' (il mène la page), 'non' (la page bouge)
    image(metres, t, ici, { lasse = 0, dort = false, libre = true, descente = null, passage = null, ame = null, humeurVue = '' } = {}) {
      const dt = borne(t - maintenant, 0, 0.05); m = metres; maintenant = t; fatigue = lasse;
      if (ici === 'descente' || ici === 'passage') {
        if (mode !== ici) { const tours = Math.round(p.rz / TAU) * TAU; rejoint = w > 0.5 && (pas || tenu || vol) ? { x: p.x, y: p.y, rz: p.rz - tours, ry: p.ry, R: p.R, haut: pas && pas.derriere ? 0 : m.R * 0.5, t } : null; file = []; pas = tenu = vol = null; nom = ''; mode = ici; endormi = false; voulue = ''; if (descente) cAvant = descente.c; else fAvant = passage.f; allant = 0; bougeA = t; }
        return descente ? descendre(descente, t, dt, ame, humeurVue) : passer(passage, t, dt, ame, humeurVue);
      }
      p.corde = null;
      if (mode === 'descente' || mode === 'passage') { mode = ici; prochaine = t + entre(3, 5, hasard()); if (!pas && voulue !== 'calme' && voulue !== 'fier') humeur('calme'); } // il est arrivé, en haut ou en bas
      if (ici !== mode) { if (ici === 'non' || (pas && mode !== 'non')) { file = []; if (pas) { pas = null; nom = ''; humeur('calme'); } vol = null; tenu = null; } if (ici === 'assis') ou = SIEGE; mode = ici; prochaine = t + entre(3, 5, hasard()); p.rz %= TAU; }
      if (dort !== endormi) { endormi = dort; if (dort && !pas) humeur('dort'); }
      if (tenu) { // tenu par l'aiguille : il se balance au bout du doigt
        tenu.vx += ((tenu.x - tenu.xa) / Math.max(dt, 0.008) - tenu.vx) * 0.25; tenu.vy += ((tenu.y - tenu.ya) / Math.max(dt, 0.008) - tenu.vy) * 0.25; tenu.xa = tenu.x; tenu.ya = tenu.y;
        const f = 1 - Math.exp(-dt * 9); p.rz += (borne(-tenu.vx / m.R * 0.05, -1.1, 1.1) - p.rz) * f; const k = 1 - Math.exp(-dt * 30), X = tenu.x + Math.sin(p.rz) * m.R, Y = tenu.y + Math.cos(p.rz) * m.R; p.x += (X - p.x) * k; p.y += (Y - p.y) * k; p.ry += (0 - p.ry) * k; p.R = m.R; p.posture = 'debout'; p.devant = true; p.ombre = 0; p.vise = null; w = 1; p.w = 1; return p;
      }
      if (vol) { tomber(dt); if (vol) { p.posture = 'debout'; p.devant = true; p.ombre = 0; p.w = w = 1; return p; } }
      let garde = 0; while (pas && t - t0 >= pas.duree && garde++ < 8) suivre(t);
      if (!pas && libre && !endormi && mode !== 'non' && t > prochaine) { const e = envies().filter((n) => n !== derniere); if (mode === 'poste') { p.x = m.poste[0]; p.y = m.poste[1]; p.R = m.R; p.rz = 0; p.ry = 0; } if (e.length) lancer(e[Math.floor(hasard() * e.length)]); else prochaine = t + 5; }
      const vers = pas || mode === 'assis' ? 1 : 0; if (mode === 'poste') w = vers; else { w += (vers - w) * (1 - Math.exp(-dt * (vers ? 6 : 13))); if (Math.abs(vers - w) < 0.004) w = vers; }
      let q = pas; if (!q && mode === 'assis') { const [x, y] = pose(crete(), 'assis', m.rz); q = { posture: 'assis', va: () => ({ x, y, rz: m.rz, ry: 0.08 }) }; }
      if (q && q.va) { const u = pas ? borne((t - t0) / Math.max(0.01, pas.duree)) : 0, v = q.va(u, de || p, t); p.x = v.x; p.y = v.y; p.rz = v.rz || 0; p.ry = v.ry || 0; p.R = v.R || m.R; p.posture = q.posture || 'debout'; p.devant = !q.derriere; p.vise = q.vise || null; }
      p.ombre = p.posture === 'debout' && Math.abs(p.y + APPUI.debout * m.R - m.sol) < m.R * 0.7 ? 1 : 0; p.w = w; return p;
    },
    jouer(n) { if (SCENES[n]) lancer(n); }, suite: jouer, scenes: Object.keys(SCENES),
    outils: { assis, bond, courir, debout, seisme, atterrit, dit, crete, pied, pose, flanc, poste },
    entier() { w = 1; }, absent() { w = p.w = 0; }, // tout de suite à sa place, sans rejoindre celle-ci en douceur ; ou tout de suite là où la page le pose
    // on l'interrompt : il revient s'asseoir
    arreter() { file = []; pas = null; vol = null; tenu = null; nom = ''; p.rz %= TAU; prochaine = maintenant + 5; ou = SIEGE; humeur('calme'); },
    attendre(s) { prochaine = Math.max(prochaine, maintenant + s); },
    // au bout du doigt
    prendre(x, y) { file = []; pas = null; vol = null; nom = 'tenu'; tenu = { x, y, xa: x, ya: y, vx: 0, vy: 0 }; humeur('tombe'); },
    bouger(x, y) { if (tenu) { tenu.x = x; tenu.y = y; } },
    lacher() { if (!tenu) return; const k = m.R * 26; vol = { vx: borne(tenu.vx, -k, k), vy: borne(tenu.vy, -k, k) }; tenu = null; humeur('tombe'); },
    asseoir(u) { ou = u; }, get siege() { return ou; },
  };
}
