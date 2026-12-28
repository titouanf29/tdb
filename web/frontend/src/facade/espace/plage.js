// Entre deux heures de la même journée : quel jour on regarde, quand c'est ouvert, et de combien un prix y bouge d'ordinaire. Ce fichier compte et parle ; il ne touche pas à la page.
import { placesDe } from '../../lib/seances.ts';
import { h, jourVu, minuit, places, plagesDes } from './heures.js';
import { heureParis, monde } from '../mondes.js';

const HEURE = 36e5, MOITIE = .5, dans = (l, de, a) => l.map(([x, y]) => [Math.max(x, de), Math.min(y, a)]).filter(([x, y]) => y - x > 1e-6);

/* ---------- la part de chaque heure dans le mouvement d'une journée ----------
   Mesuré par backend/scripts/mesurer_heures.py : 60 actifs, 730 séances de bougies d'une heure, de décembre 2023 à décembre 2026. À refaire avec lui.
   Les parts sont en millièmes d'ATR au carré, parce qu'elles s'ajoutent sous une racine : entre deux heures, le prix bouge une fois sur deux de moins que ATR × racine(somme des parts / 1000).
   L'écart avec ce qui a été mesuré : 1 à 3 % au milieu, moins de 7 % neuf fois sur dix. Un actif seul s'en éloigne davantage : on écrit toujours « environ ».
   Ce qui cote jour et nuit se compte à l'heure de Paris. Une action se compte depuis l'ouverture de sa Bourse, et sa dernière part est celle de la dernière demi-heure. */
const PARTS = {
  crypto: [3.6, 3.5, 4.6, 5.4, 4.3, 3.5, 3, 3.3, 3.4, 4.3, 4.3, 3.2, 3.2, 3, 6, 9.2, 12.6, 7.7, 5.6, 5.7, 3.9, 3.5, 3.1, 3.7],
  or: [2.1, 1.6, 5.4, 5.3, 3.1, 2, 2.4, 4.4, 5.9, 7.2, 7.1, 6.2, 6.1, 9.3, 15.9, 25.8, 19.8, 13.3, 7.5, 5.5, 4.6, 2.7, 1.5],
  devises: [1.8, 1.8, 3, 2.5, 1.6, 1.4, 1.5, 2.3, 7.2, 9.7, 7.7, 4.8, 4.4, 5.8, 10.2, 9.9, 12.3, 6.9, 4.1, 3, 2.2, 1.6, 1.5, .8],
  europe: [33.6, 14.1, 9.2, 7.2, 7, 9.6, 18.1, 14.7, 5.2],
  usa: [63.3, 18.9, 11.1, 9, 7.6, 6.6, 7.3],
  asie: [54.6, 17.6, 4.4, 10.3, 7.4, 7.1, 3.1],
};
const HORLOGE = new Set(['crypto', 'or', 'devises']), LONGUE = 20;

// la somme des parts entre deux heures, sur les heures d'ouverture l de ce jour
function compter(marche, l, de, a) {
  const P = PARTS[marche], horloge = HORLOGE.has(marche), base = horloge ? 0 : l[0]?.[0], fin = P.length - 1; let s = 0;
  for (const [o, f] of dans(l, de, a)) for (let x = o; x < f - 1e-6;) { const i = Math.floor(x - base + 1e-6), y = Math.min(f, base + i + 1), k = Math.min(i, fin); s += P[k] * Math.min(1, (y - x) / (!horloge && k === fin ? MOITIE : 1)); x = y; }
  return s;
}
// le café et le blé dorment une partie de la journée : tout leur mouvement tient dans leur séance. L'or qui rouvre le dimanche soir, lui, n'a pas une séance courte
const somme = (marche, l, de, a) => compter(marche, l, de, a) * (marche === 'or' && l.length && dure(l) < LONGUE && l[0][0] < 20 ? compter('or', [[0, 23]], 0, 23) / compter('or', l, 0, 24) : 1);

/** Combien d'heures font ces morceaux de journée. */
export const dure = (l) => l.reduce((n, [x, y]) => n + y - x, 0);

/* ---------- les mots de la phrase à compléter : combien de temps, où, dans quel sens ---------- */
export const DUREE = { jour: 'une journée', semaine: 'une semaine', mois: 'un mois' };
export const OU = { tout: 'tous les marchés', crypto: 'les cryptos', europe: 'l’Europe', usa: 'les États-Unis', asie: 'l’Asie', or: 'l’or et les matières', devises: 'les devises' };
export const SENS = { 0: 'dans les deux sens', 1: 'à la hausse', '-1': 'à la baisse' };

/* ---------- la plage : deux heures rondes ---------- */
export const DEFAUT = [8, 19];
/** « 8-19 » : [8, 19], ou null. */
export function lirePlage(t) { const m = /^(\d{1,2})-(\d{1,2})$/.exec(t || ''), de = m && +m[1], a = m && +m[2]; return m && de < a && a <= 24 ? [de, a] : null; }
export const ecrirePlage = ([de, a]) => `${de}-${a}`;
/** « 8 h », « 15 h 30 », « minuit ». */
export const heure = (x) => (x % 24 ? h(x) : 'minuit');
export const direPlage = ([de, a]) => (a - de === 24 ? 'toute la journée' : `de ${heure(de)} à ${heure(a)}`);

/* ---------- le jour que l'on regarde ---------- */
// l'Asie cote dès que Tokyo ouvre, et jusqu'à ce que Bombay ferme
const ASIE = ['7203.T', '0700.HK', '005930.KS', '600519.SS', 'RELIANCE.NS'].flatMap(placesDe);
/** Les places d'un marché du site. Aucune : ouvert jour et nuit (la crypto, ou tous les marchés ensemble). */
export const placesDuMarche = (id) => (id === 'tout' ? [] : id === 'asie' ? ASIE : places(monde(id)));
// les heures d'ouverture d'une place, un jour donné : gardées, on les demande pour neuf cents actifs
const lues = new Map(); function heures(p, t0) { const k = `${p.join()} ${t0}`; if (!lues.has(k)) { if (lues.size > 400) lues.clear(); lues.set(k, plagesDes(p, t0 + 12 * HEURE)); } return lues.get(k); }
/** Le premier jour, à partir d'aujourd'hui, où l'une de ces places est ouverte entre ces deux heures : { t0, k, nom, de, a, debut, encours, ouvert }.
    p : des places (lib/seances.ts) ; aucune : ouvert jour et nuit. debut : maintenant, si la plage a déjà commencé. null : jamais ouvert à ces heures-là. des : 1 pour ne pas prendre avant demain. */
export function leJour(p, [de, a], t = Date.now(), des = 0) {
  const ici = heureParis(t);
  for (let k = 0, t0 = minuit(t); k < 16; k++, t0 = minuit(t0 + 36 * HEURE)) { // + 36 h : le lendemain, même la nuit où l'heure change
    const debut = k ? de : Math.max(de, ici); if (k < des || a - debut < MOITIE) continue;
    const ouvert = dans(heures(p, t0), debut, a); if (dure(ouvert) >= MOITIE) return { t0, k, nom: jourVu(t0 + 12 * HEURE, t), de, a, debut, encours: debut > de, ouvert };
  }
  return null;
}
/** Les heures où cette place est ouverte dans la plage de ce jour. Moins d'une demi-heure : rien. */
export function ouvertDans(p, J) { const l = dans(heures(p, J.t0), J.debut, J.a); return dure(l) >= MOITIE ? l : []; }
/** Quand finit une position prise maintenant pour ces heures-là : { t : l'instant, k : 0 pour aujourd'hui, tot : sa Bourse ferme avant la fin de la plage, J : ce jour-là }. null : elle n'ouvre pas à ces heures, ou pas avant une semaine. */
export function laFin(p, plage, t = Date.now()) {
  const J = leJour(p, plage, t); if (!J || J.k > 7) return null; const a = J.ouvert[J.ouvert.length - 1][1], brut = J.t0 + a * HEURE, ecart = (a - heureParis(brut) + 36) % 24 - 12; // l'heure de l'horloge, même la nuit où elle change
  return { t: Math.round((brut + ecart * HEURE) / 6e4) * 6e4, k: J.k, tot: a < J.a - .1, J };
}
/** L'adresse d'un ordre. Sur une journée, il part avec les heures choisies : « actif/btc/ordre/baisse/8-19 ». */
export const versOrdre = (id, sens, plage) => `actif/${id}/ordre${plage ? `/${sens < 0 ? 'baisse' : 'hausse'}/${ecrirePlage(plage)}` : sens < 0 ? '/baisse' : ''}`;
/** De combien ce prix bouge d'ordinaire dans cette plage, en part de son amplitude d'une journée (ATR) : une fois sur deux, moins que ça. 0 : sa Bourse est fermée. */
export function part(marche, p, J) { const l = heures(p, J.t0); return ouvertDans(p, J).length ? Math.sqrt(somme(marche, l, J.debut, J.a) / 1000) : 0; }
/** Une journée en vingt-quatre barres : ce que chaque heure bouge d'ordinaire, dans la même unité. */
export const barres = (marche, p, t0) => { const l = heures(p, t0); return Array.from({ length: 24 }, (_, i) => Math.sqrt(somme(marche, l, i, i + 1) / 1000)); };
/** Les deux heures de la plage où ça bouge le plus : [15, 17]. null quand la plage est trop courte pour choisir. */
export function fort(marche, p, J) {
  const l = heures(p, J.t0), o = ouvertDans(p, J); if (dure(o) < 4) return null; const de = Math.ceil(J.debut - 1e-6); let r = null, haut = 0;
  for (let i = de; i + 2 <= J.a; i++) { const s = somme(marche, l, i, i + 2); if (s > haut) { haut = s; r = [i, i + 2]; } } return r;
}
// des heures d'ouverture en heures rondes : [15, 22] pour New York
const rondes = (l) => [Math.floor(l[0][0] + 1e-6), Math.min(24, Math.ceil(l[l.length - 1][1] - 1e-6))];

/* ---------- ce qu'on en dit ---------- */
const grand = (t) => t.charAt(0).toUpperCase() + t.slice(1), laps = (x) => { const m = Math.round(x * 60); return m < 60 ? `${m} minute${m > 1 ? 's' : ''}` : h(m / 60); };
/** « Aujourd'hui, de 8 h à 19 h », « Aujourd'hui, jusqu'à 19 h », « Lundi, de 8 h à 19 h ». */
export const direJour = (J) => grand(`${J.nom}, ${J.encours ? `jusqu’à ${heure(J.a)}` : direPlage([J.de, J.a])}`);
/** La même chose, au milieu d'une phrase : « d'ici 19 h », « de 8 h à 19 h ». */
export const direDans = (J) => (J.encours ? `d’ici ${heure(J.a)}` : direPlage([J.de, J.a]));
/** Ce qu'il reste, et ce qui est ouvert, en deux phrases au plus. nom : « Paris », « New York ». t : maintenant. */
export function direOuvert(J, nom, t = Date.now()) {
  const l = [], o = J.ouvert[0][0], f = J.ouvert[J.ouvert.length - 1][1], tard = o > J.debut + .1, tot = f < J.a - .1;
  if (J.encours) l.push(`Il est ${h(Math.floor(heureParis(t) * 60 + 1e-6) / 60)} : il reste ${laps(J.a - J.debut)}.`);
  if (tard || tot) l.push(`${nom} ${tard && tot ? `ouvre à ${heure(o)} et ferme à ${heure(f)}` : tard ? `n’ouvre qu’à ${heure(o)}` : `ferme à ${heure(f)}`}.`);
  return l;
}
/** La Bourse d'un seul actif, quand elle n'est pas ouverte sur toute la plage : « Sa Bourse n'ouvre qu'à 15 h 30. » Rien à en dire : ''. */
export function direSaBourse(marche, p, J) {
  const l = p.length ? ouvertDans(p, J) : []; if (!l.length) return ''; const o = l[0][0], f = l[l.length - 1][1], tard = o > J.debut + .1, tot = f < J.a - .1, qui = marche === 'or' || marche === 'devises' ? 'Son marché' : 'Sa Bourse';
  return tard && tot ? `${qui} ouvre à ${heure(o)} et ferme à ${heure(f)}.` : tard ? `${qui} n’ouvre qu’à ${heure(o)}.` : tot ? `${qui} ferme à ${heure(f)}.` : '';
}
/** Ses heures, un jour où il ouvre : « de 9 h à 17 h 30 ». Jour et nuit : ''. */
export function direSesHeures(p, t = Date.now()) { const K = p.length ? leJour(p, [0, 24], t) : null, l = K && heures(p, K.t0); return l ? `de ${heure(l[0][0])} à ${heure(l[l.length - 1][1])}` : ''; }
/** Le marché, au début d'une phrase. */
export const PLACE = { europe: 'L’Europe', usa: 'New York', or: 'L’or', devises: 'Le marché des devises', asie: 'L’Asie' };
/** La journée du scanner, en mots : { J, t0, titre, l : une à trois phrases, prendre : [15, 22] quand le marché est surtout ouvert à d'autres heures }. J est null quand il est fermé à ces heures-là, tous les jours. */
export function direLaJournee(marche, plage, t = Date.now()) {
  const p = placesDuMarche(marche), nom = PLACE[marche] || '', J = leJour(p, plage, t), K = J || leJour(p, [0, 24], t), entier = K && heures(p, K.t0), courte = p.length > 0 && entier && dure(entier) < 12;
  if (!J) { const o = heures(p, K.t0), [de, a] = [o[0][0], o[o.length - 1][1]]; return { J, t0: K.t0, titre: 'Fermé à ces heures-là', l: [`${nom} ouvre de ${heure(de)} à ${heure(a)}, heure de Paris.`], prendre: rondes(o) }; }
  const reste = courte ? dans(entier, J.k ? 0 : heureParis(t), 24) : [], F = marche === 'tout' ? null : fort(marche, p, J), l = direOuvert(J, nom, t);
  if (marche === 'tout') l.push('Chaque marché a ses heures : je garde ceux qui sont ouverts.'); if (F) l.push(`${J.encours ? 'D’ici là, c’est d’ordinaire' : 'D’ordinaire, c’est'} de ${heure(F[0])} à ${heure(F[1])} que ça bouge le plus.`);
  return { J, t0: J.t0, titre: direJour(J), l, prendre: courte && dure(J.ouvert) < .6 * dure(reste) ? rondes(reste) : null };
}
