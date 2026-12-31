// Fibonacci, sans écran : trouver le mouvement, calculer les niveaux, et dire ce qu'ils montrent. Le dessin et les gestes sont dans fibo-trace.js ; essais/fibo.mjs relit tout ceci.
// Un mouvement va d'un creux A à un sommet B, ou l'inverse. C : jusqu'où le prix est revenu depuis.
// Les deux bouts sont toujours de vrais retournements : une bougie plus basse, ou plus haute, que ses voisines des deux côtés, ou celle qui se forme au bout. Jamais le simple bord de l'écran.
export const OUTILS = { r: 'Retracement', x: 'Extension', e: 'Éventail', t: 'Temps' };
// ce que l'on mesure : le grand mouvement de ce que l'on voit, ou le dernier, celui du moment
export const SUR = { plage: 'Plage affichée', moment: 'Dernier mouvement' };
export const NIVEAUX = { r: [0, .236, .382, .5, .618, .786, 1], x: [.618, 1, 1.618, 2.618], e: [.382, .5, .618] }, RANGS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
// scripts/mesurer_fibonacci.py, 60 actifs, 2017 à 2026, bougies d'un jour : part des touches où le prix repart d'une journée ordinaire. Les niveaux de Fibonacci, puis tous les autres pourcentages ; pareil sur la plage affichée et sur le dernier mouvement
export const MESURE = { fibo: 46, autres: 46, actifs: 60 };

const entre = (x, a, b) => Math.max(a, Math.min(b, x)), point = (S, i, haut) => ({ i, v: haut ? S.h[i] : S.l[i], t: S.t[i] });
export const monteDe = (M) => M.B.v > M.A.v, ampleur = (M) => Math.abs(M.B.v - M.A.v);

/* ---------- les retournements ---------- */
/** Ceux des bougies de..a : chacun domine ses w voisines de chaque côté, même celles qui sont hors de l'écran. Au bout de la série, il se forme encore : il ne domine que celles d'avant. */
export function tournants(S, de, a, w) {
  const l = [], i1 = Math.min(S.n, a);
  for (let i = Math.max(2, de); i < i1; i++) {
    let haut = true, bas = true; for (let j = Math.max(0, i - w), d = Math.min(S.n - 1, i + w); j <= d && (haut || bas); j++) { if (j < i) { if (S.h[j] > S.h[i]) haut = false; if (S.l[j] < S.l[i]) bas = false; } else if (j > i) { if (S.h[j] >= S.h[i]) haut = false; if (S.l[j] <= S.l[i]) bas = false; } }
    if (haut) l.push({ i, haut: true }); if (bas) l.push({ i, haut: false });
  } return l;
}
const coudes = (S) => tournants(S, S.n - 420, S.n, 5), voisines = (n) => entre(Math.round(n / 22), 2, 8);
/** L'ampleur ordinaire d'une bougie, sur les quatorze dernières. */
export function ordinaire(S) { let s = 0, n = 0; for (let i = Math.max(1, S.n - 14); i < S.n; i++) { s += Math.max(S.h[i], S.c[i - 1]) - Math.min(S.l[i], S.c[i - 1]); n++; } return n ? s / n : 0; }

/** C : le plus loin que le prix soit revenu depuis B, tant qu'il n'a pas dépassé B. Rien si le recul ne se voit pas encore. */
export function avecRecul(S, M) {
  const monte = monteDe(M); let c = -1; for (let i = M.B.i + 1; i < S.n; i++) { if (monte ? S.h[i] > M.B.v : S.l[i] < M.B.v) break; if (c < 0 || (monte ? S.l[i] < S.l[c] : S.h[i] > S.h[c])) c = i; }
  const C = c < 0 ? null : point(S, c, !monte); return { ...M, C: C && Math.abs(M.B.v - C.v) >= ampleur(M) * .1 ? C : null };
}
// l'extension prolonge un mouvement : il va d'un trait de A à B, puis un recul se voit et tient. Il n'a pas tout effacé, et depuis deux bougies au moins, le prix n'est pas repassé derrière
function tient(S, M) {
  if (!M.C || S.n - M.C.i < 3 || Math.abs(M.B.v - M.C.v) < ampleur(M) * .2) return false; const monte = monteDe(M), k = monte ? 1 : -1; if ((M.C.v - M.A.v) * k <= 0) return false;
  for (let i = M.A.i; i <= M.B.i; i++) if (monte ? S.l[i] < M.A.v || S.h[i] > M.B.v : S.h[i] > M.A.v || S.l[i] < M.B.v) return false;
  for (let i = M.C.i + 1; i < S.n; i++) if (monte ? S.l[i] < M.C.v : S.h[i] > M.C.v) return false; return true;
}

/* ---------- le mouvement ---------- */
/** Le grand mouvement de la plage affichée : le plus ample, d'un vrai retournement à un autre, dans l'ordre où ils sont venus. */
export function mouvement(S, de, a, outil = 'r') {
  const i0 = Math.max(0, Math.ceil(de)), i1 = Math.min(S.n, Math.ceil(a)), l = []; if (i1 - i0 < 9) return null; const P = tournants(S, i0, i1, voisines(i1 - i0));
  for (let k = 0; k < P.length; k++) for (let j = k + 1; j < P.length; j++) if (P[k].haut !== P[j].haut && P[j].i > P[k].i) { const A = point(S, P[k].i, P[k].haut), B = point(S, P[j].i, P[j].haut); if (P[j].haut ? B.v > A.v : B.v < A.v) l.push({ A, B }); }
  l.sort((x, y) => ampleur(y) - ampleur(x) || y.B.i - x.B.i); if (outil !== 'x') return l.length ? avecRecul(S, l[0]) : null;
  for (const x of l.slice(0, 200)) { const M = avecRecul(S, x); if (tient(S, M)) return M; } return null;
}
/** Les mouvements de la série, l'un après l'autre : leurs bouts, chacun à trois bougies ordinaires au moins du précédent. Le dernier se forme encore. */
export function bouts(S) {
  const de = Math.max(0, S.n - 420), T = ordinaire(S) * 3, P = []; if (!(T > 0) || S.n - de < 9) return P; let sens = 0, h = de, b = de;
  for (let i = de + 1; i < S.n; i++) {
    if (sens >= 0 && S.h[i] >= S.h[h]) h = i; if (sens <= 0 && S.l[i] <= S.l[b]) b = i;
    if (sens <= 0 && i > b && S.h[i] - S.l[b] >= T) { P.push({ i: b, haut: false }); sens = 1; h = i; } else if (sens >= 0 && i > h && S.h[h] - S.l[i] >= T) { P.push({ i: h, haut: true }); sens = -1; b = i; }
  }
  if (sens) P.push(sens > 0 ? { i: h, haut: true } : { i: b, haut: false }); return P;
}
function enCours(S, outil) {
  const P = bouts(S), d = P.length - 1, M = (k) => ({ A: point(S, P[k - 1].i, P[k - 1].haut), B: point(S, P[k].i, P[k].haut) }); if (d < 1) return null;
  if (outil === 'x') { for (let k = d; k > 0; k--) { const m = avecRecul(S, M(k)); if (tient(S, m)) return m; } return null; }
  if (d > 1) { const m = M(d - 1); if ((m.B.v - M(d).B.v) / (m.B.v - m.A.v) <= .618) return avecRecul(S, m); } return avecRecul(S, M(d));
}
/** Le dernier mouvement, celui du moment : celui que le prix est en train de rendre, tant qu'il n'en a pas effacé l'essentiel ; sinon, celui qui se forme. S'il part de trop loin, le plus ample des dernières bougies. */
export function dernier(S, outil = 'r') { const m = enCours(S, outil); return m && S.n - m.A.i <= 60 ? m : mouvement(S, S.n - (outil === 'x' ? 60 : 45), S.n, outil) || m; }

/** La série a changé (une bougie de plus, une autre unité de temps) : chaque point se retrouve par sa date, et se recolle à sa bougie. */
export function recaler(S, M) {
  const poser = (p, haut) => { if (S.t[p.i] === p.t && (haut ? S.h : S.l)[p.i] === p.v) return p; let i = S.t.findIndex((t) => t > p.t); i = i < 0 ? S.n - 1 : Math.max(0, i - 1); return point(S, i, haut); }, monte = monteDe(M), N = { A: poser(M.A, !monte), B: poser(M.B, monte) };
  return N.A.i < N.B.i && monteDe(N) === monte ? avecRecul(S, N) : null;
}
/** Le retournement d'à côté, avant (−1) ou après (1), pour un bout du mouvement : le sens reste le même. Rend le mouvement, ou rien. */
export function voisin(S, M, qui, sens) {
  const monte = monteDe(M), haut = qui === 'B' ? monte : !monte, ici = M[qui].i, autre = qui === 'A' ? M.B : M.A;
  const l = coudes(S).filter((p) => p.haut === haut && (qui === 'A' ? p.i < autre.i - 1 : p.i > autre.i + 1) && (haut ? S.h[p.i] > autre.v : S.l[p.i] < autre.v) && (sens < 0 ? p.i < ici : p.i > ici)).sort((a, b) => (b.i - a.i) * -sens);
  return l.length ? avecRecul(S, { ...M, [qui]: point(S, l[0].i, haut) }) : null;
}
/** Un bout que l'on tire : il se colle au plus haut ou au plus bas de la bougie, le plus proche du doigt. S'il y a un vrai retournement à portée (en bougies), c'est lui qu'il prend. */
export function tirer(S, M, qui, i, v, portee = 0) {
  const [bas, haut] = qui === 'A' ? [0, M.B.i - 1] : [M.A.i + 1, S.n - 1], k = entre(Math.round(i), bas, haut), enHaut = Math.abs(S.h[k] - v) <= Math.abs(S.l[k] - v);
  if (qui === 'C') return k > M.B.i ? { ...M, C: point(S, k, !monteDe(M)) } : M;
  const pres = portee > 0 && tournants(S, Math.max(bas, k - portee), Math.min(haut, k + portee) + 1, 3).filter((p) => p.haut === enHaut).sort((a, b) => Math.abs(a.i - k) - Math.abs(b.i - k))[0], N = { ...M, [qui]: point(S, pres ? pres.i : k, enHaut) };
  return N.A.v === N.B.v ? M : avecRecul(S, N);
}

/* ---------- les niveaux ---------- */
export const dire = (r) => `${(Math.round(r * 1000) / 10).toLocaleString('fr-FR')} %`;
/** Le prix de chaque niveau. L'éventail se lit à une bougie donnée. */
export function niveaux(outil, M, i = 0) {
  if (outil === 't' || (outil === 'x' && !M.C)) return []; const d = M.B.v - M.A.v;
  return NIVEAUX[outil].map((r) => ({ r, nom: dire(r), v: outil === 'r' ? M.B.v - d * r : outil === 'x' ? M.C.v + d * r : M.A.v + d * (1 - r) * (i - M.A.i) / (M.B.i - M.A.i) }));
}

/** Les repères de temps : { n : le rang, i : la bougie, touche : un retournement y est tombé, à une bougie près }. */
export const marques = (S, M) => { const P = coudes(S).filter((p) => p.i > M.A.i); return RANGS.map((n) => ({ n, i: M.A.i + n, touche: P.some((p) => Math.abs(p.i - M.A.i - n) <= 1) })); };

/* ---------- la lecture ---------- */
const liste = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}`), NOMBRES = ['aucun', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six'];
/** Ce que l'outil montre, en deux ou trois phrases courtes.
 *  prix : celui du moment ; atr : l'ampleur ordinaire d'une bougie, dans la monnaie de l'actif ; reperes : [{ nom : « la MM50 », v }] ; fmt : un prix en clair ; jour(i) : la date d'une bougie.
 *  Rend { titre, phrases, dabord : les deux premières, suite : les autres, bornes : les niveaux qui encadrent le prix, tous : chaque niveau, du plus haut au plus bas, limite }. */
export function lireFibo(o) { const L = lireTout(o), phrases = L.phrases.map((x) => x.replace(/\.\.(?=\s|$)/g, '.')), l = unes(phrases.join(' ')); return { ...L, phrases, dabord: l.slice(0, 2).join(' '), suite: l.slice(2).join(' ') }; }
// une phrase finit par un point, suivi d'une majuscule : « le 5 oct. Le prochain » en fait deux, « le 5 oct., il » une seule
const unes = (t) => { const m = t.split(/([.!?]) (?=[A-ZÀÂÇÉÈÊÎÔÛ])/), l = []; for (let k = 0; k < m.length; k += 2) l.push(m[k] + (m[k + 1] || '')); return l; };
function lireTout({ outil, S, M, prix, atr, reperes = [], fmt, jour }) {
  const monte = monteDe(M), haut = ampleur(M), der = S.n - 1, fin = monte ? 'sommet' : 'creux', debut = monte ? 'creux' : 'sommet', nom = monte ? 'montée' : 'baisse', retour = monte ? 'recul' : 'rebond', N = niveaux(outil, M, der);
  const phrases = [], tout = N.filter((n) => n.v > 0).sort((a, b) => a.v - b.v), // un prix ne passe pas sous zéro
     marge = atr * .35, pres = (v) => reperes.filter((x) => Math.abs(x.v - v) <= marge);
  const cadre = (n) => n && { ...n, ecart: (n.v / prix - 1) * 100, avec: liste(pres(n.v).map((x) => x.nom)) }, dessus = cadre(tout.find((n) => n.v > prix)), dessous = cadre([...tout].reverse().find((n) => n.v <= prix)), bornes = [dessus && { ...dessus, cote: 'dessus' }, dessous && { ...dessous, cote: 'dessous' }].filter(Boolean), tous = [...tout].reverse().map(cadre);
  const ensemble = () => { const l = tout.filter((n) => !(outil === 'r' && (n.r === 0 || n.r === 1)) && pres(n.v).length); if (!l.length) return; const n = l.sort((a, b) => Math.abs(a.v - prix) - Math.abs(b.v - prix))[0], x = pres(n.v); phrases.push(`Le niveau ${n.nom} tombe à côté ${liste(x.map((y) => `${y.de} (${fmt(y.v)})`))} : ${NOMBRES[x.length + 1] || x.length + 1} repères au même endroit.`); };
  const petit = atr > 0 && haut < atr * 3;
  if (outil === 'r') {
    const r = (M.B.v - prix) / (M.B.v - M.A.v), p = Math.round(r * 100), loin = M.C ? Math.round((M.B.v - M.C.v) / (M.B.v - M.A.v) * 100) : 0, rendu = monte ? 'rendu' : 'repris', titre = `${monte ? 'Montée' : 'Baisse'} du ${jour(M.A.i)} au ${jour(M.B.i)}`;
    if (petit) phrases.push(`Ce mouvement est petit : ${(haut / atr).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ATR. Ses niveaux sont trop serrés pour dire quelque chose.`);
    else if (r < -.02) phrases.push(`Le prix a dépassé ce ${fin}${loin ? `, après avoir ${rendu} ${loin} % de la ${nom}` : ''}. Le mouvement a repris.`);
    else if (r < .05) phrases.push(`Le prix est encore tout près du ${fin} : pas de ${retour} à mesurer. Les niveaux disent où regarder s’il commence.`);
    else {
      phrases.push(`Depuis, le prix a ${rendu} ${p} % de la ${nom}. ${r >= 1 ? 'Le mouvement est effacé, ces niveaux ne servent plus.' : r > .618 ? `C’est un ${retour} profond : le mouvement est ${r > .9 ? 'presque' : 'plus qu’à moitié'} effacé.` : r >= .382 ? `C’est un ${retour} moyen, dans la zone la plus regardée.` : `C’est un ${retour} court.`}`);
      if (loin - p >= 8 && loin < 100) phrases.push(`Au plus ${monte ? 'bas' : 'haut'}, le ${jour(M.C.i)}, il en avait ${rendu} ${loin} %.`);
    }
    if (!petit) ensemble();
    return { titre, amp: (M.B.v / M.A.v - 1) * 100, phrases, bornes, tous, limite: `Mesuré en bougies d’un jour sur ${MESURE.actifs} actifs, depuis 2017 : un prix repart d’un niveau de Fibonacci ${MESURE.fibo} fois sur 100, comme de n’importe quel autre pourcentage. C’est un repère partagé, pas un mur.` };
  }
  if (outil === 'x') {
    if (!M.C) return { titre: `Pas encore de ${retour}`, phrases: [`L’extension part d’un mouvement, puis d’un ${retour}. Après le ${fin} du ${jour(M.B.i)}, il n’y en a pas encore.`], bornes: [], tous: [], limite: '' };
    const fait = (prix - M.C.v) / (M.B.v - M.A.v), cent = N.find((n) => n.r === 1);
    phrases.push(cent.v > 0 ? `Si le prix refait la même ${nom} depuis le ${debut} du ${jour(M.C.i)}, il arrive à ${fmt(cent.v)} : c’est le 100 %.` : `La même ${nom}, depuis le ${debut} du ${jour(M.C.i)}, mènerait sous zéro : le 100 % ne sert pas ici.`);
    phrases.push(fait < .03 ? 'Il n’a pas encore commencé ce chemin.' : fait > 2.62 ? 'Il est déjà allé plus loin que tous les niveaux.' : `Il en a déjà fait ${Math.round(fait * 100)} %.`); ensemble();
    return { titre: `Projection depuis le ${debut} du ${jour(M.C.i)}`, phrases, bornes, tous, limite: 'Une projection prolonge le passé avec une règle. Ce n’est pas une prévision.' };
  }
  if (outil === 'e') {
    const passees = N.filter((n) => (monte ? prix < n.v : prix > n.v)).length, de = (q) => (monte ? `sous ${q}` : `au-dessus ${q.replace(/^les /, 'des ').replace(/^la /, 'de la ')}`);
    phrases.push([`Le prix est encore ${monte ? 'au-dessus' : 'en dessous'} des trois pentes : la ${nom} garde son rythme.`, `Le prix est passé ${de('la première pente')}, pas ${de('les deux autres')}.`, `Le prix est passé ${de('les deux premières pentes')}. La dernière tient encore.`, `Le prix est passé ${de('les trois pentes')} : la ${nom} a perdu son rythme.`][passees]); ensemble();
    return { titre: `Trois pentes depuis le ${debut} du ${jour(M.A.i)}`, phrases, bornes, tous, limite: 'Une pente dépend des deux points choisis : déplacez-en un, elle change.' };
  }
  const passe = der - M.A.i, vus = RANGS.filter((n) => n <= passe), avant = vus[vus.length - 1], apres = RANGS.find((n) => n > passe), touches = marques(S, M).filter((m) => m.touche && m.n <= passe).length, hasard = vus.length * Math.min(1, coudes(S).filter((p) => p.i > M.A.i).length * 3 / Math.max(1, passe));
  if (avant) phrases.push(`Dernier repère : la ${avant === 1 ? '1re' : `${avant}e`} bougie, le ${jour(M.A.i + avant)}.${apres ? ` Le prochain, la ${apres}e, tombe dans ${apres - passe} bougie${apres - passe > 1 ? 's' : ''}.` : ''}`);
  if (vus.length > 3) { const h = Math.round(hasard); phrases.push(`Sur ${vus.length} repères passés, ${touches === 0 ? 'aucun n’est tombé' : touches === 1 ? 'un seul est tombé' : `${touches} sont tombés`} sur un retournement${touches ? ` (trait${touches > 1 ? 's' : ''} épais)` : ''}. Le hasard en donnerait ${h === 0 ? 'moins d’un' : `environ ${h}`}.`); }
  return { titre: `${passe} bougie${passe > 1 ? 's' : ''} depuis le ${debut} du ${jour(M.A.i)}`, phrases, bornes: [], tous: [], limite: 'Ces nombres comptent des bougies, rien de plus. Un repère ne vaut que si le prix se retourne vraiment dessus.' };
}
