// Quand un marché dort, le prix que l'on voit est celui de sa dernière séance. Nord le dit avant un achat ou une vente, et à qui demande « c'est ouvert ? ».
// Les séances, les fêtes et les demi-journées sont celles du site (lib/seances.ts), lues pour l'actif dont on parle : Tokyo, Londres et l'or n'ont pas les heures de Paris.
import { placesDe, estOuvert, jourFerme, jourRaccourci, horairesEnClair } from '../../lib/seances.ts';
import { ceQuiChange as change, direOrdreFerme, fermeDe } from '../../lib/marcheFerme.ts';
import { reel, heureParis, monde } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { duJourMeme, nomDuJour, exception, places, plagesDe } from './heures.js';

const JOUR = 864e5, h = (x) => { const m = Math.round(x * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
/** Midi à Paris, ce jour-là : la séance du jour y est la même pour toutes les places. */
export const midi = (t = Date.now()) => t + (12 - heureParis(t)) * 36e5;
const repos = (t) => [0, 6].includes(new Date(midi(t)).getUTCDay()), deQui = (m, a) => (a ? placesDe(symboleDe(a.id)) : m === 'bourse' ? [...places(monde('europe')), ...places(monde('usa'))] : places(monde(m)));

/** Fermé en ce moment ? { fete : « Noël », ou vide, quand : « aujourd'hui (Noël) », rouvre : « lundi à 15 h 30 » }. Null quand ça cote, et toujours pour une crypto. */
export const ferme = (a, t = Date.now()) => fermeDe(deQui('', a), t);
/** « Ce prix est celui de la dernière séance, jeudi : le marché est fermé aujourd'hui (Noël), et il rouvre lundi à 15 h 30. » Le soir, la séance était celle du jour. Vide quand ça cote, et en visite, où les prix sont des exemples. */
export function prixDort(a, sec, t = Date.now()) {
  const f = reel.oui && a.prix !== null && ferme(a, t); if (!f) return ''; const jour = a.jour && duJourMeme(a, t), nom = a.jour ? nomDuJour(a) : '';
  return sec ? `Prix ${jour ? 'de clôture' : `de ${nom || 'la dernière séance'}`}, marché fermé ${f.quand}, réouverture ${f.rouvre}.` : `Ce prix est ${jour ? 'le dernier de la journée' : `celui de la dernière séance${nom && `, ${nom}`}`} : le marché est fermé ${f.quand}, et il rouvre ${f.rouvre}.`;
}
/** Passer un ordre quand ça dort. Ici, il passe au dernier prix ; chez un courtier, il attendrait l'ouverture. Vide quand ça cote, pour une crypto, et en visite. */
export function ordreFerme(a, { sec = false, vente = false, verbe = vente ? 'vendez' : 'achetez' } = {}, t = Date.now()) {
  const f = reel.oui && a.prix !== null && ferme(a, t); return f ? direOrdreFerme(f, !a.jour ? '' : duJourMeme(a, t) ? 'jour' : nomDuJour(a), { sec, verbe }) : '';
}
/** « Le prix ne bougera pas avant lundi à 15 h 30. » : après un achat, on ne guette pas l'écran pour rien. */
export const prixFige = (a, t = Date.now()) => { const f = reel.oui && ferme(a, t); return f ? `Le prix ne bougera pas avant ${/^dans /.test(f.rouvre) ? 'l’ouverture, ' : ''}${f.rouvre}.` : ''; };

/* ---------- « c'est ouvert ? » ---------- */
/** Un actif, un monde, ou « bourse » (Paris et New York) : [ouvert ?, « Ça rouvre lundi à 9 h » ou « Ça ferme dans 2 h 05 », vide si rien ne change avant un jour]. */
export function cote(m, a, t = Date.now()) { const p = deQui(m, a), x = p.length ? change(p, t) : ''; return [estOuvert(p, t), /^Ouvre/.test(x) ? `Ça r${x[0].toLowerCase()}${x.slice(1)}` : /^Ferme/.test(x) ? `Ça f${x.slice(1)}` : '']; }
/** Les heures d'un actif qui ne suit pas celles de son monde : « de 1 h à 7 h 30, heure de Paris, du lundi au vendredi » pour Tokyo, le café, Londres. Vide sinon. */
export function sesHeures(a, t = Date.now()) {
  const dit = horairesEnClair(deQui('', a), t); return a.monde !== 'asie' && dit === horairesEnClair(places(monde(a.monde)), t) ? '' : dit.replace(/^D/, 'd').replace(/( h) 00\b/g, '$1');
}
/** Ce que ce jour a de particulier : « Aujourd'hui, c'est fermé : Noël. » Pour la Bourse, Paris et New York, d'une phrase si elles s'accordent. */
export function rareDe(m, a, t = Date.now()) {
  if (a && sesHeures(a, t)) { const fete = ferme(a, t)?.fete; return fete ? `Aujourd’hui, c’est fermé : ${fete}.` : ''; }
  if (m !== 'bourse') return exception(monde(m), t); const [p, n] = [exception(monde('europe'), t), exception(monde('usa'), t)]; if (p === n) return p;
  return [['Paris', p], ['New York', n]].filter(([, x]) => x).map(([v, x]) => `${v}, ${x[0].toLowerCase()}${x.slice(1)}`).join(' ');
}

/* ---------- « et demain ? », « et le 1er janvier ? » ---------- */
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' '), nu = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), SEMAINE = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' '), LE = new RegExp(`\\b(1er|\\d{1,2}) (${MOIS.map(nu).join('|')})\\b`);
/** Le jour dont parle une question, sans accents : [midi ce jour-là, « Demain », « Le 1er janvier »]. Null s'il n'en est pas question ; samedi et dimanche ont leur réponse à eux. */
export function jourDit(q, t = Date.now()) {
  const la = midi(t), auj = new Date(la), le = (j, m) => { const x = (an) => Date.UTC(an, m, j, 11), an = auj.getUTCFullYear(), v = x(an) < la - JOUR / 2 ? x(an + 1) : x(an); return [v, `Le ${j === 1 ? '1er' : j} ${MOIS[m]}`]; };
  if (/\bapres[- ]demain\b/.test(q)) return [la + 2 * JOUR, 'Après-demain']; if (/\bdemain\b/.test(q)) return [la + JOUR, 'Demain']; if (/\b(jour de l'an|nouvel an)\b/.test(q)) return le(1, 0); const d = q.match(LE); if (d) return le(parseInt(d[1], 10), MOIS.findIndex((m) => nu(m) === d[2]));
  const k = SEMAINE.findIndex((x) => new RegExp(`\\b${x}s?\\b`).test(q)); if (k < 1 || k > 5) return null; const n = (k - auj.getUTCDay() + 7) % 7; return [la + n * JOUR, n ? SEMAINE[k][0].toUpperCase() + SEMAINE[k].slice(1) : 'Aujourd’hui'];
}
// ce jour-là : [ouvert ?, la fête ou le week-end, ses heures si la journée est courte]
function ceJour(m, a, t) {
  const p = deQui(m, a); if (!p.length) return [true, '', '']; if (repos(t)) return [false, 'c’est le week-end', '']; const fete = jourFerme(p[0], t); if (fete) return [false, fete.nom, ''];
  const l = a && sesHeures(a, t) ? [] : plagesDe(monde(m), t); return [true, jourRaccourci(p[0], t)?.nom || '', l.length === 1 && l[0][1] - l[0][0] < 12 ? `de ${h(l[0][0])} à ${h(l[0][1])}` : ''];
}
/** « Demain, c'est fermé : c'est le week-end. » « Le 1er mai, Paris est fermée (fête du Travail). New York est ouverte, de 15 h 30 à 22 h. » */
export function ouvertCeJour(m, a, [t, nom]) {
  if (m === 'bourse') { const P = ceJour('europe', null, t), N = ceJour('usa', null, t); if (P[0] !== N[0]) { const [o, O, f, F] = P[0] ? ['Paris', P, 'New York', N] : ['New York', N, 'Paris', P]; return `${nom}, ${f} est fermée (${F[1]}). ${o} est ouverte, ${O[2]}, heure de Paris.`; } return P[0] ? `${nom}, c’est ouvert. Paris, ${P[2]} ; New York, ${N[2]}, heure de Paris.` : `${nom}, c’est fermé : ${P[1]}.`; }
  const [oui, dit, heures] = ceJour(m, a, t); return oui ? `${nom}, c’est ouvert${heures ? ` ${heures}` : ''}${dit ? `${heures ? ' seulement' : ''} : ${dit}` : ''}.` : `${nom}, c’est fermé : ${dit}.`;
}
