// Un chiffre du graphique, demandé en deux mots : « RSI Apple », « support de l'or », « record du bitcoin ». La demande se lit dans court.js ; les calculs et leurs dessins sont ceux d'« Expliquer » (expliquer-dit.js).
// Trois façons de le dire : l'idée pour qui débute, le chiffre et comment le lire pour qui a les bases, les chiffres seuls pour qui trade déjà. Du passé, toujours : aucune phrase ne dit la suite.
// parler.js charge ce fichier à la première demande, et lit d'abord les bougies d'un jour ; il manque des bougies : SansCours, et l'on recommence quand elles sont là.
import { LECONS } from '../mondes.js';
import { titreDe } from '../nord.js';
import { dossierDe } from '../donnees/analyse.js';
import { ind, origine, semaines } from './moteur.js';
import { nb, pct } from './nombres.js';
import { epure, brut } from './simple.js';
import { sujet, bas, chez } from './reperes.js';
import { lecteur, cas, expliquer, fin, depuis } from './expliquer-dit.js';
import { voisins, demiTour, avecArticle } from './lecture.js';
import { mouvement, niveaux as nivFibo, monteDe, MESURE } from './fibo.js';

const uni = (...l) => l.filter(Boolean).join(' '), net = (v, d = 1) => `${nb(Math.abs(v), d)} %`, maj = (t) => t[0].toUpperCase() + t.slice(1);
const LETTRES = ['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'], fois = (q) => `${LETTRES[q] || nb(q, 0)} fois`;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'], moisDe = (t) => { const d = new Date(t); return `${MOIS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; }, enAnnees = (S, i = 0) => (S.t[S.n - 1] - S.t[i]) / 315576e5;
const SUITE = 'Cela ne dit pas où ira le prix.', PASSE = 'Ce qu’il a fait ne dit pas ce qu’il fera.';
/** Ceux qui se lisent aussi dans l'analyse de l'actif : elle se demande avant. */
export const AVEC_DOSSIER = new Set(['niveaux', 'force']);

/* ---------- ce qu'un prix a fait ---------- */
const aFait = (v) => (Math.abs(v) < .05 ? 'n’a presque pas bougé' : v >= 200 ? `a été multiplié par ${nb(1 + v / 100, 1)}` : `a ${v > 0 ? 'gagné' : 'perdu'} ${net(v)}`);
// [ce que l'on dit devant, ce que lit un trader, la case d'« Expliquer » ou le nombre d'années]
export const DUREE = { jour: ['', 'dernière séance', 'jour'], s: ['En une semaine', '1 semaine', 's'], m: ['En un mois', '1 mois', 'mois'], t: ['En trois mois', '3 mois', 't'], e: ['En six mois', '6 mois', 'e'], jan: ['Depuis janvier', 'depuis janvier'], a: ['En un an', '1 an', 'an'], r: ['En trois ans', '3 ans'], c: ['En cinq ans', '5 ans'], d: ['En dix ans', '10 ans'] };
/** La bougie d'où part une durée ; −1 quand on ne connaît pas ses prix d'aussi loin. */
export function depart(S, k) {
  if (k === 'd') return enAnnees(S) > 9.9 ? 0 : -1; if (k !== 'jan') return origine(S, k);
  const an = new Date(S.t[S.n - 1]).getUTCFullYear(); let i = S.n - 1; while (i >= 0 && new Date(S.t[i]).getUTCFullYear() === an) i--; return i;
}
// une longue histoire se dessine semaine par semaine : le même tracé, cinq fois moins de points
function longue(x, i, niveaux, points = []) { const W = semaines(x.id), semaine = (j) => { let k = W.n - 1; while (k > 0 && W.t[k] > x.S.t[j]) k--; return k; }, de = semaine(i), rang = (j) => Math.max(de, semaine(j)); return { T: W, de, courbes: [{ v: W.c, cl: 'prix' }], niveaux, points: [...points.map(({ i: j, v }) => ({ i: rang(j), v })), { i: W.n - 1, v: x.p, vif: true }] }; }

/* Chaque chiffre : (x, k, e, d) → [pour qui débute, pour qui a les bases, pour qui trade déjà], ou { dits, d'autres choses à dessiner }.
   x : l'actif que l'on lit ; k : sa case ; e : son explication ; d : la demande. */
const cote = (oui) => (oui ? 'haut' : 'bas'), place = (oui) => (oui ? 'au-dessus' : 'en dessous');
const mm = (N) => (x, k, e) => {
  const oui = k.v >= 0, pres = Math.abs(k.v) < .5, { a, px } = x;
  return [`Sur ses ${N} derniers jours${x.crypto ? '' : ' de Bourse'}, le prix ${chez(a)} a été de ${px(k.m)} en moyenne. Il est aujourd’hui ${pres ? 'tout près : il ne penche d’aucun côté' : `${net(k.v)} ${place(oui)} : sur cette durée, il va plutôt vers le ${cote(oui)}`}. Cela peut changer.`,
    `Le prix ${chez(a)} est ${net(k.v)} ${place(oui)} de sa moyenne de ${N} jours, à ${px(k.m)}. ${e.lire}`,
    `MM${N} ${chez(a)} : ${px(k.m)}. Prix ${net(k.v)} ${place(oui)}. ${e.pourquoi[1]}`];
};
const bord = (haut) => (x, k, e) => {
  const { a, px } = x, la = Math.abs(k.e) < .05, j = Math.abs(k.v - x.p) / x.atr, dit = uni(la ? `${sujet(a)} est à son plus ${haut ? 'haut' : 'bas'} d’un an, en ce moment même : ${px(k.v)}.` : `En un an, le plus ${haut ? 'haut' : 'bas'} ${chez(a)} est ${px(k.v)}, touché le ${x.le(k.i)}. Il lui faudrait ${haut ? 'monter' : 'baisser'} de ${net(k.e)} pour y retourner.`, e.piege);
  return [dit, dit, uni(`Plus ${haut ? 'haut' : 'bas'} d’un an ${chez(a)} : ${px(k.v)}, le ${x.le(k.i)}.`, la ? 'Il y est.' : `Écart : ${k.valeur}, soit ${nb(j, 1)} ATR.`)];
};
const DIRE = {
  rsi(x, k, e) {
    const V = nb(k.v, 0), r = Math.round(k.v), { a } = x;
    return [`Le RSI dit si un prix a surtout monté, ou surtout baissé, ces 14 derniers jours. Pour ${bas(a)}, il est à ${V} sur 100 : ${r >= 70 ? 'le prix a beaucoup monté' : r > 55 ? 'le prix a plutôt monté' : r >= 45 ? 'ni l’un, ni l’autre' : r > 30 ? 'le prix a plutôt baissé' : 'le prix a beaucoup baissé'}. ${SUITE}`,
      `Le RSI ${chez(a)} est à ${V} sur 100 : ${k.mot}. ${e.lire}`, uni(`RSI 14 ${chez(a)} : ${V}, ${k.mot}.`, ...e.pourquoi.slice(1))];
  },
  macd(x, k, e) {
    const { a, n } = x, M = ind.macd(x.id, 'j'), q = x.jours(depuis(n, (i) => M.h[i] !== null && M.h[i] > 0 === k.h > 0)), plat = Math.abs(k.v) < .05, ou = cote(k.h > 0);
    return [`Le MACD compare deux moyennes d’un prix, une rapide et une lente, pour voir de quel côté il penche. Pour ${bas(a)} : ${plat ? 'd’aucun côté, pour l’instant' : `vers le ${ou}, depuis ${q}`}. C’est ce qui s’est passé, pas ce qui va suivre.`,
      `Le MACD ${chez(a)} est ${plat ? 'collé à son signal : pas d’élan net' : `${k.mot} depuis ${q} : l’élan va vers le ${ou}`}. Fait de moyennes, il arrive après le mouvement.`,
      uni(`MACD ${chez(a)} : ${fin(x, M.m[n])}, signal ${fin(x, M.s[n])}. ${plat ? 'Collé à son signal.' : `${maj(place(k.h > 0))} depuis ${q}.`}`, e.pourquoi[2])];
  },
  sto(x, k, e) {
    const V = nb(k.v, 0), { a } = x;
    return [`Le stochastique dit où en est un prix entre son plus bas et son plus haut de 14 jours. Pour ${bas(a)}, il est à ${V} sur 100 : ${k.sous}. ${SUITE}`, `Le stochastique ${chez(a)} est à ${V} sur 100 : ${k.sous}. ${e.lire}`, `Stochastique ${chez(a)} : ${V}, ${k.sous}. ${e.pourquoi[1]}`];
  },
  adx(x, k, e) {
    const V = nb(k.v, 0), { a, n } = x, D = ind.adx(x.id, 'j'), ou = cote(k.haut), rond = k.v < 20, fort = k.v > 25;
    return [`L’ADX dit si un prix suit une direction ou s’il tourne en rond. Pour ${bas(a)}, il est à ${V} : ${rond ? 'le prix tourne plutôt en rond' : fort ? `le prix suit une direction, vers le ${ou}` : 'entre les deux'}. Cela peut changer.`,
      `L’ADX ${chez(a)} est à ${V} : ${rond ? 'pas de tendance nette' : fort ? `une tendance, vers le ${ou}` : 'une tendance peu marquée'}. Il en dit la force, pas le sens : sous 20, le prix tourne plutôt en rond ; au-delà de 25, il suit une direction.`,
      uni(`ADX 14 ${chez(a)} : ${V}, ${rond ? 'pas de tendance nette' : fort ? `tendance vers le ${ou}` : 'tendance peu marquée'}. DI+ ${nb(D.plus[n], 0)}, DI− ${nb(D.moins[n], 0)}.`, e.pourquoi[1])];
  },
  atr(x, k, e) {
    const { a, px } = x, p = nb(k.v, k.v < 1 ? 2 : 1), etat = e.pourquoi[2], humeur = /^C’est (agité|calme)/.exec(etat)?.[1];
    const jour = humeur ? ['En ce moment', ' par jour'] : ['Un jour ordinaire', '']; // un prix agité plus que d'habitude n'a rien d'ordinaire
    return [uni(`${jour[0]}, le prix ${chez(a)} bouge d’environ ${p} %${jour[1]}. Pour 1 000 € placés, c’est à peu près ${nb(Math.max(1, Math.round(k.v * 10)), 0)} €, en plus ou en moins.`, humeur && `C’est plus ${humeur} que d’habitude.`),
      `${jour[0]}, le prix ${chez(a)} parcourt ${p} %${jour[1]}, soit ${px(x.atr)} : c’est son ATR. Un stop posé plus près peut sauter sur le bruit d’une seule journée.`, `ATR 14 ${chez(a)} : ${px(x.atr)}, soit ${p} % du prix. ${etat}`];
  },
  // la volatilité « par an » ne parle qu'à qui la connaît : pour qui débute, c'est de combien il bouge en un jour
  hv(x, k, e, d, ton) {
    const { a } = x, t = cas(x, 'atr'), p = t && nb(t.v, t.v < 1 ? 2 : 1); if (!ton && t) { const y = expliquer(x, 'atr'); return { dits: [`${DIRE.atr(x, t, y)[0]} Plus ce chiffre est grand, plus le prix est agité.`], cle: 'atr', e: y }; }
    return ['', uni(`La volatilité ${chez(a)} est de ${nb(k.v, 0)} % par an.`, t && `En ce moment, son prix parcourt ${p} % par jour.`, e.pourquoi[1]), uni(`Volatilité ${chez(a)}, sur 20 jours : ${nb(k.v, 0)} % par an.`, t && `ATR 14 : ${p} % par jour.`, e.pourquoi[1])];
  },
  vol(x, k, e) {
    const { a, v = k.v } = x, le = x.le(x.k), combien = v >= 2 ? `${nb(v, 1)} fois le volume habituel` : `${nb(v * 100, 0)} % du volume habituel`, encore = x.k < x.n ? ' Celui d’aujourd’hui n’est pas encore complet.' : '';
    return [`Le volume, c’est ce qui s’échange dans la journée. Le ${le}, pour ${bas(a)}, il était ${v < .5 ? 'bien plus faible que d’habitude' : v < .8 ? 'plus faible que d’habitude' : v <= 1.25 ? 'comme d’habitude' : v <= 2 ? 'plus fort que d’habitude' : 'bien plus fort que d’habitude'}.${encore} Il dit combien de monde participe, pas où ira le prix.`,
      `Le ${le}, il s’est échangé ${combien} ${chez(a)} : c’est ${k.mot}.${encore} ${e.lire}`, `Volume ${chez(a)}, le ${le} : ${nb(v, 1)} fois sa moyenne de 20 ${x.crypto ? 'jours' : 'séances'}, ${k.mot}. ${e.pourquoi[1]}`];
  },
  m20: mm(20), m50: mm(50), m200: mm(200),
  bandes(x, k, e) {
    const { a, n, px } = x, B = ind.bandes(x.id, 'j'), b = px(B.b[n]), h = px(B.h[n]), ou = k.v > 100 ? 'au-dessus de la bande haute' : k.v < 0 ? 'sous la bande basse' : `à ${nb(k.v, 0)} % du chemin entre les deux`;
    return [`Les bandes de Bollinger dessinent un couloir autour du prix. Pour ${bas(a)}, il va de ${b} à ${h}, et le prix est ${k.v > 100 ? 'passé au-dessus' : k.v < 0 ? 'passé en dessous' : 'dedans'}. En toucher le bord n’est pas un signal.`,
      `Les bandes de Bollinger ${chez(a)} vont de ${b} à ${h}. Le prix est ${ou}. ${e.lire}`, `Bollinger ${chez(a)} : bas ${b}, milieu ${px(B.m[n])}, haut ${h}. Prix ${ou}. ${e.pourquoi[1]}`];
  },
  croise(x, k, e) {
    const { a, px } = x, oui = k.v >= 0;
    return [`On parle de « croix dorée » quand la moyenne récente d’un prix passe au-dessus de la longue, et de « croix de la mort » dans l’autre sens. Pour ${bas(a)}, la récente est ${place(oui)}. Ces noms font plus de bruit que les chiffres.`,
      `La moyenne de 50 jours ${chez(a)} est ${place(oui)} de celle de 200 jours. ${e.pourquoi[1]} ${e.piege}`, `${a.n} : MM50 ${px(k.u)}, MM200 ${px(k.w)}, écart ${k.valeur}. ${e.pourquoi[1]}`];
  },
  sommets(x, k, e) {
    const { a } = x, dit = `Les derniers sommets et les derniers creux ${chez(a)} ${k.s > 0 ? 'montent : c’est la définition d’une tendance à la hausse' : k.s < 0 ? 'descendent : c’est la définition d’une tendance à la baisse' : 'ne vont pas dans le même sens : pas de tendance claire'}.`;
    return [`${dit} Cela peut changer.`, `${dit} ${e.lire}`, `Structure ${chez(a)} : sommets et creux ${k.valeur}. ${e.pourquoi[0]} ${e.pourquoi[1]}`];
  },
  force(x, k, e) {
    const { a } = x, f = k.f, dit = e.pourquoi[0].replace('il a fait', `${bas(a)} a fait`), sur = [['mois', 'un mois'], ['an', 'un an']].filter(([q]) => f[q]).map(([q, t]) => `sur ${t}, ${f[q].ecart < 0 ? '−' : '+'}${nb(Math.abs(f[q].ecart), 1)}`);
    return { dits: [`${dit} Faire mieux ou moins bien que les autres ne dit pas où ira le prix.`, `${dit} ${e.lire}`, uni(`Force relative ${chez(a)}, face à ${avecArticle(f.repere.nom)} : ${k.valeur} en trois mois.`.replace('à le ', 'au '), sur.length && `${maj(sur.join(' ; '))}.`)], face: e.face };
  },
  haut: bord(true), bas: bord(false),
};

/* ---------- ceux qui n'ont pas de case dans « Expliquer » : leur texte et leur dessin se font ici ---------- */
const COUTUMES = [20, 50, 200];
const LIBRES = {
  // « moyenne mobile Apple » : les trois que l'on calcule. Une autre, demandée par son nombre, se dit
  moyennes(x, d) {
    const l = COUTUMES.map((N) => [N, cas(x, `m${N}`)]).filter(([, k]) => k), { a, S, n, px } = x; if (!l.length) return null; const [N, k] = l[l.length - 1], cle = `m${N}`, sur = l.filter(([, y]) => y.v >= 0).map(([q]) => q), sous = l.filter(([, y]) => y.v < 0).map(([q]) => q), autre = d.autre && 'Je calcule celles de 20, 50 et 200 jours.';
    const liste = (q) => (q.length > 1 ? `${q.slice(0, -1).join(', ')} et ${q[q.length - 1]}` : q[0]), celles = (q) => `${q.length > 1 ? 'de ses moyennes' : 'de sa moyenne'} de ${liste(q)} jours`, simple = mm(N)(x, k, expliquer(x, cle));
    return { dits: [uni(autre, simple[0]), uni(autre, `Le prix ${chez(a)} est ${[sur.length && `au-dessus ${celles(sur)}`, sous.length && `en dessous ${celles(sous)}`].filter(Boolean).join(', et ')}.`, 'Elles suivent le prix, avec du retard : la plus courte réagit vite, la plus longue montre le fond.'), uni(autre, `Moyennes ${chez(a)} : ${l.map(([q, y], i) => `MM${q} ${px(y.m)} (${i ? '' : 'prix '}${y.valeur})`).join(', ')}.`)], cle, lecon: 6, nom: 'Le prix et ses moyennes',
      d: { de: Math.max(0, n - 179), courbes: [...l.map(([q]) => ({ v: ind.moyenne(x.id, q, 'j'), cl: { 20: 'tirets', 50: 'deux', 200: 'un' }[q] })), { v: S.c, cl: 'prix' }], points: [{ i: n, v: x.p, vif: true }], cles: [['prix', 'le prix'], ...l.map(([q]) => [{ 20: 'tirets', 50: 'deux', 200: 'un' }[q], `${q} jours`])] } };
  },
  // le plus haut, ou le plus bas, de tout ce que l'on connaît : dix ans au plus. Un record plus ancien peut exister, et cela se dit
  record(x, { cote: ou }) {
    const { S, n, a, px, p } = x, haut = ou !== 'bas', T = haut ? S.h : S.l; let i = 0; for (let j = 1; j <= n; j++) if (haut ? T[j] >= T[i] : T[j] <= T[i]) i = j; const v = haut ? Math.max(T[i], p) : Math.min(T[i], p), la = Math.abs(p / v - 1) < .0005, e = (p / v - 1) * 100, dix = enAnnees(S) > 9.5, mot = haut ? 'plus haut' : 'plus bas';
    const debut = dix ? 'Sur les dix ans de prix que je connais' : `Depuis ${moisDe(S.t[0])}, d’où partent les prix que je connais`, ecart = la ? 'Il y est, en ce moment même.' : haut ? `Il est aujourd’hui ${net(e)} plus bas.` : e >= 100 ? `Depuis, son prix a été multiplié par ${nb(p / v, 1)}.` : `Il est aujourd’hui ${net(e)} plus haut.`, avant = dix ? 'Un record plus ancien peut exister.' : '';
    const dit = uni(`${debut}, le ${mot} ${chez(a)} est ${px(v)}, touché le ${x.le(i)}.`, ecart, avant || SUITE);
    return { dits: [dit, dit, uni(`${maj(mot)} ${chez(a)} depuis ${moisDe(S.t[0])} : ${px(v)}, le ${x.le(i)}.`, la ? 'Il y est.' : `Prix du moment : ${pct(e, 1)}.`)], cle: x.an > 0 && i >= x.an ? (haut ? 'haut' : 'bas') : null, lecon: 33, nom: `Son ${mot} depuis ${moisDe(S.t[0])}`, d: longue(x, 0, [{ v, nom: mot }], [{ i, v }]) };
  },
  // la dernière séance, en quatre prix
  seance(x, { vise } = {}) {
    const { S, n, a, px, p } = x, o = S.o[n], h = Math.max(S.h[n], p), b = Math.min(S.l[n], p), v = S.c[n - 1], finie = x.k === n, le = x.le(n), g = (p / v - 1) * 100; if (!(o > 0) || !(v > 0)) return null;
    // une séance dont on n'a encore que le dernier prix : ni ouverture, ni plus haut, ni plus bas
    if (h === b && !x.crypto) { const un = `Le ${le}, le prix ${chez(a)} ${finie ? 'a fini' : 'est'} à ${px(p)}, contre ${px(v)} à la clôture d’avant : ${pct(g, 2)}.`; return { dits: [un, un, `${a.n}, séance du ${le} : ${finie ? 'clôture' : 'prix'} ${px(p)}, ${pct(g, 2)} sur la clôture d’avant (${px(v)}). Ouverture et extrêmes pas encore arrivés.`], cle: 'jour', lecon: 3, nom: 'Ses dernières séances', d: { ...expliquer(x, 'jour').dessin, niveaux: [{ v, nom: 'clôture d’avant' }] } }; }
    const u = (o / v - 1) * 100, w = (p / o - 1) * 100, plat = (z) => Math.abs(z) < .05, avant = x.crypto ? 'la veille' : 'à la clôture d’avant';
    if (vise === 'cloture') { const un = finie ? `Le ${le}, le prix ${chez(a)} a fini à ${px(p)}, contre ${px(v)} ${avant} : ${pct(g, 2)}.` : `Le ${x.le(n - 1)}, le prix ${chez(a)} a fini à ${px(v)}. Le ${le}, il est à ${px(p)} : ${pct(g, 2)}, pour l’instant.`; return { dits: [un, un, finie ? `${a.n}, clôture du ${le} : ${px(p)} (${pct(g, 2)}). Celle d’avant : ${px(v)}.` : `${a.n}, clôture du ${x.le(n - 1)} : ${px(v)}. Prix du ${le} : ${px(p)} (${pct(g, 2)}).`], cle: 'jour', lecon: 3, nom: 'Ses dernières séances', d: { ...expliquer(x, 'jour').dessin, niveaux: [{ v, nom: x.crypto ? 'la veille' : 'clôture d’avant' }] } }; }
    const monte = `monté jusqu’à ${px(h)}`, tombe = `descendu jusqu’à ${px(b)}`, bornes = vise && h > b && uni(`Le ${le}, le prix ${chez(a)} est ${vise === 'bas' ? `${tombe} et ${monte}` : `${monte} et ${tombe}`}${finie ? '' : ', pour l’instant'}.`, `Il a ${x.crypto ? 'commencé la journée' : 'ouvert'} à ${px(o)}${x.crypto ? '' : `, contre ${px(v)} ${avant}`} ; ${finie ? 'il a fini' : 'il est'} à ${px(p)}.`);
    const dit = bornes || uni(x.crypto ? `Le ${le}, le prix ${chez(a)} a commencé la journée à ${px(o)}.` : `Le ${le}, le prix ${chez(a)} a ouvert ${plat(u) ? 'presque sans bouger' : u > 0 ? 'en hausse' : 'en baisse'}, à ${px(o)}, contre ${px(v)} ${avant}.`, `Depuis${x.crypto ? '' : ' l’ouverture'}, il ${plat(w) ? `n’a presque pas bougé : ${finie ? 'il a fini' : 'il est'} à ${px(p)}` : `a ${w > 0 ? 'pris' : 'perdu'} ${net(w)} : ${finie ? 'il a fini' : 'il est'} à ${px(p)}`}.`, h > b && `Il est allé de ${px(b)} à ${px(h)}${finie ? '' : ', pour l’instant'}.`);
    return { dits: [dit, dit, `${a.n}, ${x.crypto ? 'journée' : 'séance'} du ${le} : ouverture ${px(o)} (${pct(u, 2)}), plus haut ${px(h)}, plus bas ${px(b)}, ${finie ? 'clôture' : 'prix'} ${px(p)}, ${pct(w, 2)} depuis l’ouverture. ${x.crypto ? 'Veille' : 'Clôture d’avant'} : ${px(v)} (${pct(g, 2)}).`], cle: 'jour', lecon: 3, nom: 'Ses dernières séances', d: { ...expliquer(x, 'jour').dessin, niveaux: [{ v, nom: x.crypto ? 'la veille' : 'clôture d’avant' }] } };
  },
  // là où le prix a déjà fait demi-tour, d'après son analyse. Le côté demandé d'abord, et seul
  niveaux(x, { cote: ou }) {
    const D = x.dossier, { S, n, a, px } = x; if (!D) return { dits: Array(3).fill(`Les niveaux ${chez(a)} n’arrivent pas en ce moment. Réessayez dans un instant.`), cle: null, lecon: 33 };
    const v = voisins(D), bas0 = ou !== 'haut' && v.bas, haut0 = ou !== 'bas' && v.haut, ecart = (y) => (Math.abs(y.ecart) < .05 ? 'tout près' : `${net(y.ecart)} plus ${y.cote === 'dessus' ? 'haut' : 'bas'}`), A = D.annee, extreme = (haut) => A && `${haut ? 'Au-dessus' : 'En dessous'}, rien de net avant son plus ${haut ? 'haut' : 'bas'} ${A.entiere ? 'de l’année' : 'connu'}, ${px(haut ? A.haut : A.bas)}.`;
    const manque = [ou !== 'haut' && !v.bas && extreme(false), ou !== 'bas' && !v.haut && extreme(true)], un = (y, nom, seul) => `${nom}${seul ? ` ${chez(a)}` : ''} : ${px(y.prix)} (${y.touches} touches, ${Math.abs(y.ecart) < .05 ? 'tout près' : `${net(y.ecart)} ${y.cote === 'dessus' ? 'au-dessus' : 'dessous'}`}).`;
    const k1 = bas0 && demiTour(bas0), k2 = haut0 && demiTour(haut0), premier = (k) => `En un an, ${{ haut: `la hausse ${chez(a)} a calé`, bas: `la baisse ${chez(a)} s’est arrêtée`, deux: `le prix ${chez(a)} a fait demi-tour` }[k]}`, second = (k) => (k === k1 ? { haut: 'Elle a aussi calé', bas: 'Elle s’est aussi arrêtée', deux: 'Il a aussi fait demi-tour' } : { haut: 'La hausse, elle, a calé', bas: 'La baisse, elle, s’est arrêtée', deux: 'Il a aussi fait demi-tour' })[k];
    const dire = (loin) => uni(bas0 && `${premier(k1)} ${fois(bas0.touches)} vers ${px(bas0.prix)}${loin ? `, ${ecart(bas0)}` : ''} : ${loin ? 'c’est son support le plus proche' : 'on appelle cela un support'}.`, haut0 && `${bas0 ? second(k2) : premier(k2)} ${fois(haut0.touches)} vers ${px(haut0.prix)}${loin ? `, ${ecart(haut0)}` : ''} : ${loin ? 'c’est sa résistance la plus proche' : 'c’est une résistance'}.`, ...manque, (bas0 || haut0) && 'Rien n’oblige le prix à recommencer.');
    return { dits: [dire(false), dire(true), uni(bas0 && un(bas0, 'Support', true), haut0 && un(haut0, 'Résistance', !bas0), ...manque)], cle: null, lecon: 33, nom: 'Son année, et les prix où il a fait demi-tour',
      d: { de: Math.max(0, x.an), courbes: [{ v: S.c, cl: 'prix' }], niveaux: [haut0 && { v: haut0.prix, nom: 'résistance' }, bas0 && { v: bas0.prix, nom: 'support' }].filter(Boolean), points: [{ i: n, v: x.p, vif: true }] } };
  },
  // « Fibonacci Apple » : le grand mouvement de l'année, et ce que le prix en a rendu. Avec ce que ces repères valent vraiment (scripts/mesurer_fibonacci.py)
  fibo(x) {
    const { S, n, a, px, p } = x, M = mouvement(S, x.an, S.n); if (!M) return null; const monte = monteDe(M), nom = monte ? 'montée' : 'baisse', bout = monte ? 'sommet' : 'creux', r = (M.B.v - p) / (M.B.v - M.A.v), L = nivFibo('r', M).filter((y) => [.382, .5, .618].includes(y.r)), entier = x.an > 0;
    const etat = r < -.02 ? `Depuis, le prix a dépassé ce ${bout}.` : r < .05 ? `Le prix est encore tout près de ce ${bout}.` : r >= 1 ? `Depuis, le prix a tout ${monte ? 'rendu' : 'repris'} : ce mouvement est effacé.` : `Depuis, le prix a ${monte ? 'rendu' : 'repris'} ${nb(r * 100, 0)} % de cette ${nom}.`;
    const reperes = L.map((y) => `${y.nom} à ${px(y.v)}`).join(', '), quand = entier ? 'En un an' : `Depuis ${moisDe(S.t[0])}`;
    return { dits: [`Fibonacci partage un grand mouvement en morceaux, pour avoir des repères. ${quand}, la plus grande ${nom} ${chez(a)} va de ${px(M.A.v)} à ${px(M.B.v)}. ${etat} Un prix repart d’un de ces repères ${MESURE.fibo} fois sur 100, comme de n’importe quel autre prix.`,
      `${quand}, la plus grande ${nom} ${chez(a)} va de ${px(M.A.v)}, le ${x.le(M.A.i)}, à ${px(M.B.v)}, le ${x.le(M.B.i)}. ${etat} Les repères les plus regardés : ${reperes}. Mesuré sur ${MESURE.actifs} actifs : un prix en repart ${MESURE.fibo} fois sur 100, comme de n’importe quel autre pourcentage.`,
      `Fibonacci ${chez(a)}, ${nom} du ${x.le(M.A.i)} (${px(M.A.v)}) au ${x.le(M.B.i)} (${px(M.B.v)}) : ${reperes}. ${etat}`], cle: null, lecon: 25, nom: `Sa plus grande ${nom} ${entier ? 'de l’année' : 'connue'}, et trois repères`,
      d: { de: Math.max(0, M.A.i - 10), courbes: [{ v: S.c, cl: 'prix' }], niveaux: L.map((y) => ({ v: y.v, nom: y.nom, seul: true })), traits: [{ i0: M.A.i, v0: M.A.v, i1: M.B.i, v1: M.B.v, cl: 'tirets' }], points: [{ i: M.A.i, v: M.A.v }, { i: M.B.i, v: M.B.v }, { i: n, v: p, vif: true }] } };
  },
  // de combien il a bougé : une durée quand on la dit, sinon l'année d'abord, puis de plus près
  perf(x, { duree }) {
    const { S, n, a, px, p } = x, mesure = (k) => { const c = DUREE[k][2] && cas(x, DUREE[k][2]); if (c) return { v: c.v, i: c.de }; const i = k === 'jour' ? -1 : depart(S, k); return i < 0 ? null : { v: (p / S.c[i] - 1) * 100, i }; }, trace = (k, i) => (DUREE[k][2] ? expliquer(x, DUREE[k][2]).dessin : longue(x, i, [{ v: S.c[i], nom: 'départ' }]));
    if (duree) {
      const m = mesure(duree), [dite, nom, cle = null] = DUREE[duree]; if (!m) { const v = (p / S.c[0] - 1) * 100, dit = `Je ne connais ses prix que depuis ${moisDe(S.t[0])}. Depuis, le prix ${chez(a)} ${aFait(v)}. ${PASSE}`; return { dits: [dit, dit, `${a.n}, depuis ${moisDe(S.t[0])} : ${pct(v, 1)}. Pas de prix avant.`], cle: null, lecon: 3, nom: `Depuis ${moisDe(S.t[0])}`, d: longue(x, 0, [{ v: S.c[0], nom: 'départ' }]) }; }
      const e = cle && expliquer(x, cle), debut = duree === 'jour' ? `Le ${x.le(n)}${x.k < n ? ', pour l’instant' : ''}` : dite, dit = `${debut}, le prix ${chez(a)} ${aFait(m.v)} : de ${px(S.c[m.i])} à ${px(p)}.`;
      return { dits: [`${dit} ${PASSE}`, uni(dit, e?.pourquoi[2] || PASSE), uni(`${a.n}, ${duree === 'jour' && x.k < n ? `${x.crypto ? 'journée' : 'séance'} en cours` : nom} : ${pct(m.v, duree === 'jour' ? 2 : 1)}. De ${px(S.c[m.i])} à ${px(p)}.`, e?.pourquoi[2])], cle, lecon: 3, nom: duree === 'jour' ? `Le ${x.le(n)}` : debut, d: cle ? e.dessin : trace(duree, m.i) };
    }
    const M = Object.fromEntries(Object.keys(DUREE).filter((k) => k !== 'jour').map((k) => [k, mesure(k)])), base = ['a', 'e', 't', 'm', 's'].find((k) => M[k]); if (!base) return null; const autres = ['m', 's'].filter((k) => k !== base && M[k]).map((k) => `${DUREE[k][0].toLowerCase()}, il ${aFait(M[k].v)}`);
    const suite = (l) => l.length && `${maj(l.join(', et '))}.`, tete = `${DUREE[base][0]}, le prix ${chez(a)} ${aFait(M[base].v)}.`, liste = ['s', 'm', 't', 'e', 'jan', 'a', 'r', 'c', 'd'].filter((k) => M[k]).map((k) => `${DUREE[k][1]} ${pct(M[k].v, 1)}`);
    return { dits: [uni(tete, suite(autres.slice(0, 1)), PASSE), uni(tete, suite(autres), PASSE), `${a.n} : ${liste.join(', ')}.`], cle: DUREE[base][2], lecon: 3, nom: DUREE[base][0], d: trace(base, M[base].i) };
  },
};

/** La réponse à « RSI Apple », « record du bitcoin »… : { dit, liens, chiffre : { a, x, d (le dessin), face, cle (celle d'« Expliquer »), nom } }. d : ce que rend court.js. */
export function direChiffre(c, d) {
  const { a, cle } = d, ton = brut(c) ? 2 : epure(c) ? 0 : 1, liens = (n) => [[`Voir ${bas(a)}`, `#/actif/${a.id}`], ...(LECONS[n] ? [[`Leçon : ${titreDe(n)}`, `#/lecon/${n}`]] : [])];
  if (cle === 'vol' && (a.classe === 'indice' || a.monde === 'devises')) return { dit: a.classe === 'indice' ? `${sujet(a)} n’a pas de volume à lui : ce sont les actions qu’il suit qui s’échangent.` : 'Les monnaies s’échangent entre banques, sans compteur commun : personne ne connaît leur volume exact.', liens: liens(37) };
  const x = lecteur(a, { dossier: dossierDe(a.id), vrai: c.vrai }), peu = { dit: `Je n’ai pas encore assez de jours de prix pour faire ce calcul sur ${bas(a)}.`, liens: liens(0) };
  if (LIBRES[cle]) { const r = LIBRES[cle](x, d); if (!r) return peu; const { dits, lecon, ...dessin } = r; return { dit: dits[ton], liens: liens(lecon), ...(dessin.d ? { chiffre: { a, x, ...dessin } } : {}) }; }
  const k = cas(x, cle), e = k && expliquer(x, cle); if (!k) return cle === 'vol' && x.S.n > 60 ? { dit: `Je n’ai pas le volume ${chez(a)} pour sa dernière séance finie. Réessayez plus tard.`, liens: liens(37) } : cle === 'force' ? { dit: `Je n’ai pas de quoi comparer ${bas(a)} à son marché en ce moment. Réessayez dans un instant.`, liens: liens(28) } : cle === 'haut' || cle === 'bas' ? direChiffre(c, { ...d, cle: 'record', cote: cle }) : peu;
  const r = DIRE[cle](x, k, e, d, ton), { dits, face = null, cle: autre = cle, e: y = e } = Array.isArray(r) ? { dits: r } : r;
  return { dit: dits[ton], liens: liens(y.lecon), chiffre: { a, x, d: y.dessin || null, face, cle: autre, nom: y.nom } };
}
