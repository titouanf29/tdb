// Fibonacci, sans écran : trouver le mouvement, calculer les niveaux, et dire ce qu'ils montrent. Le dessin et les gestes sont dans fibo-trace.js ; essais/fibo.mjs relit tout ceci.
// Un mouvement va d'un creux A à un sommet B, ou l'inverse. C : jusqu'où le prix est revenu depuis.
import { pivots } from './moteur.js';

export const OUTILS = { r: 'Retracement', x: 'Extension', e: 'Éventail', t: 'Temps' };
export const NIVEAUX = { r: [0, .236, .382, .5, .618, .786, 1], x: [.618, 1, 1.618], e: [.382, .5, .618] }, RANGS = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144];
// scripts/mesurer_fibonacci.py, 60 actifs, 2017 à 2026, bougies d'un jour : part des touches où le prix repart d'une journée ordinaire. Les niveaux de Fibonacci, puis tous les autres pourcentages
export const MESURE = { fibo: 46, autres: 46, actifs: 60 };

const point = (S, i, haut) => ({ i, v: haut ? S.h[i] : S.l[i], t: S.t[i] });
export const monteDe = (M) => M.B.v > M.A.v, ampleur = (M) => Math.abs(M.B.v - M.A.v);

/** Le grand mouvement d'une fenêtre : son plus bas et son plus haut, dans l'ordre où ils sont venus. */
export function mouvement(S, de, a) {
  const i0 = Math.max(0, Math.ceil(de)), i1 = Math.min(S.n, Math.ceil(a)) - 1; if (i1 - i0 < 8) return null; let h = i0, b = i0;
  for (let i = i0; i <= i1; i++) { if (S.h[i] >= S.h[h]) h = i; if (S.l[i] <= S.l[b]) b = i; } if (h === b || !(S.h[h] > S.l[b])) return null;
  return avecRecul(S, b < h ? { A: point(S, b, false), B: point(S, h, true) } : { A: point(S, h, true), B: point(S, b, false) });
}
/** C : le plus loin que le prix soit revenu depuis B, tant qu'il n'a pas dépassé B. Rien si le recul ne se voit pas encore. */
export function avecRecul(S, M) {
  const monte = monteDe(M); let c = -1; for (let i = M.B.i + 1; i < S.n; i++) { if (monte ? S.h[i] > M.B.v : S.l[i] < M.B.v) break; if (c < 0 || (monte ? S.l[i] < S.l[c] : S.h[i] > S.h[c])) c = i; }
  const C = c < 0 ? null : point(S, c, !monte); return { ...M, C: C && Math.abs(M.B.v - C.v) >= ampleur(M) * .1 ? C : null };
}
/** La série a changé (une bougie de plus, une autre unité de temps) : chaque point se retrouve par sa date, et se recolle à sa bougie. */
export function recaler(S, M) {
  const poser = (p, haut) => { if (S.t[p.i] === p.t && (haut ? S.h : S.l)[p.i] === p.v) return p; let i = S.t.findIndex((t) => t > p.t); i = i < 0 ? S.n - 1 : Math.max(0, i - 1); return point(S, i, haut); }, monte = monteDe(M), N = { A: poser(M.A, !monte), B: poser(M.B, monte) };
  return N.A.i < N.B.i && monteDe(N) === monte ? avecRecul(S, N) : null;
}
// les retournements de la série, et celui qui se forme au bout
const W = 5, coudes = (S) => { const de = Math.max(0, S.n - 420); return pivots(S.h.slice(de), S.l.slice(de), W).map((p) => ({ i: p.i + de, haut: p.haut })); }, bout = (S) => { const z = Math.max(0, S.n - W - 1); let h = z, b = z; for (let i = z; i < S.n; i++) { if (S.h[i] >= S.h[h]) h = i; if (S.l[i] <= S.l[b]) b = i; } return [h > z && { i: h, haut: true }, b > z && { i: b, haut: false }].filter(Boolean); };
/** Le retournement d'à côté, avant (−1) ou après (1), pour un bout du mouvement : le sens reste le même. Rend le mouvement, ou rien. */
export function voisin(S, M, qui, sens) {
  const monte = monteDe(M), haut = qui === 'B' ? monte : !monte, ici = M[qui].i, autre = qui === 'A' ? M.B : M.A;
  const l = [...coudes(S), ...bout(S)].filter((p) => p.haut === haut && (qui === 'A' ? p.i < autre.i - 1 : p.i > autre.i + 1) && (haut ? S.h[p.i] > autre.v : S.l[p.i] < autre.v) && (sens < 0 ? p.i < ici : p.i > ici)).sort((a, b) => (b.i - a.i) * -sens);
  return l.length ? avecRecul(S, { ...M, [qui]: point(S, l[0].i, haut) }) : null;
}
/** Un bout que l'on tire : il se colle au plus haut ou au plus bas de la bougie, le plus proche du doigt. */
export function tirer(S, M, qui, i, v) {
  const [bas, haut] = qui === 'A' ? [0, M.B.i - 1] : [M.A.i + 1, S.n - 1], k = Math.max(bas, Math.min(haut, Math.round(i))), p = point(S, k, Math.abs(S.h[k] - v) <= Math.abs(S.l[k] - v)), N = { ...M, [qui]: p };
  if (qui === 'C') return k > M.B.i ? { ...M, C: point(S, k, !monteDe(M)) } : M; return N.A.v === N.B.v ? M : avecRecul(S, N);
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
 *  Rend { titre, phrases, bornes : les niveaux qui encadrent le prix, limite }. */
export function lireFibo(o) { const L = lireTout(o); return { ...L, phrases: L.phrases.map((x) => x.replace(/\.\.(?=\s|$)/g, '.')) }; }
function lireTout({ outil, S, M, prix, atr, reperes = [], fmt, jour }) {
  const monte = monteDe(M), haut = ampleur(M), der = S.n - 1, fin = monte ? 'sommet' : 'creux', debut = monte ? 'creux' : 'sommet', nom = monte ? 'montée' : 'baisse', retour = monte ? 'recul' : 'rebond', N = niveaux(outil, M, der);
  const phrases = [], tout = [...N].sort((a, b) => a.v - b.v), marge = atr * .35, pres = (v) => reperes.filter((x) => Math.abs(x.v - v) <= marge);
  const borne = (n) => n && { ...n, ecart: (n.v / prix - 1) * 100, avec: liste(pres(n.v).map((x) => x.nom)) }, dessus = borne(tout.find((n) => n.v > prix)), dessous = borne([...tout].reverse().find((n) => n.v <= prix)), bornes = [dessus && { ...dessus, cote: 'dessus' }, dessous && { ...dessous, cote: 'dessous' }].filter(Boolean);
  const ensemble = () => { const l = N.filter((n) => !(outil === 'r' && (n.r === 0 || n.r === 1)) && pres(n.v).length); if (!l.length) return; const n = l.sort((a, b) => Math.abs(a.v - prix) - Math.abs(b.v - prix))[0], x = pres(n.v); phrases.push(`Le niveau ${n.nom} tombe à côté ${liste(x.map((y) => `${y.de} (${fmt(y.v)})`))} : ${NOMBRES[x.length + 1] || x.length + 1} repères au même endroit.`); };
  const petit = atr > 0 && haut < atr * 3;
  if (outil === 'r') {
    const r = (M.B.v - prix) / (M.B.v - M.A.v), p = Math.round(r * 100), titre = `${monte ? 'Montée' : 'Baisse'} du ${jour(M.A.i)} au ${jour(M.B.i)}`;
    if (petit) phrases.push(`Ce mouvement est petit : ${(haut / atr).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} ATR. Ses niveaux sont trop serrés pour dire quelque chose.`);
    else if (r < -.02) phrases.push(`Le prix a dépassé ce ${fin}. L’outil est à reposer sur le nouveau.`);
    else if (r < .05) phrases.push(`Le prix est encore tout près du ${fin} : pas de ${retour} à mesurer. Les niveaux disent où regarder s’il commence.`);
    else phrases.push(`Depuis, le prix a ${monte ? 'rendu' : 'repris'} ${p} % de la ${nom}. ${r >= 1 ? 'Le mouvement est effacé, ces niveaux ne servent plus.' : r > .618 ? `C’est un ${retour} profond : le mouvement est ${r > .9 ? 'presque' : 'plus qu’à moitié'} effacé.` : r >= .382 ? `C’est un ${retour} moyen, dans la zone la plus regardée.` : `C’est un ${retour} court.`}`);
    if (!petit) ensemble();
    return { titre, amp: (M.B.v / M.A.v - 1) * 100, phrases, bornes, limite: `Mesuré en bougies d’un jour sur ${MESURE.actifs} actifs, depuis 2017 : un prix repart d’un niveau de Fibonacci ${MESURE.fibo} fois sur 100, comme de n’importe quel autre pourcentage. C’est un repère partagé, pas un mur.` };
  }
  if (outil === 'x') {
    if (!M.C) return { titre: `Pas encore de ${retour}`, phrases: [`L’extension part d’un mouvement, puis d’un ${retour}. Après le ${fin} du ${jour(M.B.i)}, il n’y en a pas encore.`], bornes: [], limite: '' };
    const fait = (prix - M.C.v) / (M.B.v - M.A.v), cent = N.find((n) => n.r === 1);
    phrases.push(`Si le prix refait la même ${nom} depuis le ${debut} du ${jour(M.C.i)}, il arrive à ${fmt(cent.v)} : c’est le 100 %.`);
    phrases.push(fait < .03 ? 'Il n’a pas encore commencé ce chemin.' : fait > 1.62 ? 'Il est déjà allé plus loin que tous les niveaux.' : `Il en a déjà fait ${Math.round(fait * 100)} %.`); ensemble();
    return { titre: `Projection depuis le ${debut} du ${jour(M.C.i)}`, phrases, bornes, limite: 'Une projection prolonge le passé avec une règle. Ce n’est pas une prévision.' };
  }
  if (outil === 'e') {
    const passees = N.filter((n) => (monte ? prix < n.v : prix > n.v)).length, de = (q) => (monte ? `sous ${q}` : `au-dessus ${q.replace(/^les /, 'des ').replace(/^la /, 'de la ')}`);
    phrases.push([`Le prix est encore ${monte ? 'au-dessus' : 'en dessous'} des trois pentes : la ${nom} garde son rythme.`, `Le prix est passé ${de('la première pente')}, pas ${de('les deux autres')}.`, `Le prix est passé ${de('les deux premières pentes')}. La dernière tient encore.`, `Le prix est passé ${de('les trois pentes')} : la ${nom} a perdu son rythme.`][passees]); ensemble();
    return { titre: `Trois pentes depuis le ${debut} du ${jour(M.A.i)}`, phrases, bornes, limite: 'Une pente dépend des deux points choisis : déplacez-en un, elle change.' };
  }
  const passe = der - M.A.i, vus = RANGS.filter((n) => n <= passe), avant = vus[vus.length - 1], apres = RANGS.find((n) => n > passe), touches = marques(S, M).filter((m) => m.touche).length, hasard = vus.length * Math.min(1, coudes(S).filter((p) => p.i > M.A.i).length * 3 / Math.max(1, passe));
  if (avant) phrases.push(`Dernier repère : la ${avant === 1 ? '1re' : `${avant}e`} bougie, le ${jour(M.A.i + avant)}.${apres ? ` Le prochain, la ${apres}e, tombe dans ${apres - passe} bougie${apres - passe > 1 ? 's' : ''}.` : ''}`);
  if (vus.length > 3) { const h = Math.round(hasard); phrases.push(`Sur ${vus.length} repères passés, ${touches === 0 ? 'aucun n’est tombé' : touches === 1 ? 'un seul est tombé' : `${touches} sont tombés`} sur un retournement${touches ? ` (trait${touches > 1 ? 's' : ''} épais)` : ''}. Le hasard en donnerait ${h === 0 ? 'moins d’un' : `environ ${h}`}.`); }
  return { titre: `${passe} bougie${passe > 1 ? 's' : ''} depuis le ${debut} du ${jour(M.A.i)}`, phrases, bornes: [], limite: 'Ces nombres comptent des bougies, rien de plus. Un repère ne vaut que si le prix se retourne vraiment dessus.' };
}
