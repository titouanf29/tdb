// Quand un marché dort, le prix que l'on voit est celui de sa dernière séance. Nord le dit avant un achat ou une vente, et à qui demande « c'est ouvert ? ».
// Les séances, les fêtes et les demi-journées sont celles du site (lib/seances.ts), lues pour l'actif dont on parle : Tokyo, Londres et l'or n'ont pas les heures de Paris.
import { placesDe, estOuvert, horairesEnClair } from '../../lib/seances.ts';
import { ceQuiChange as change, direOrdreFerme, fermeDe } from '../../lib/marcheFerme.ts';
import { reel, heureParis, monde } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { duJourMeme, nomDuJour, exception, exceptionDe, places, plagesDe, plagesDes, feteDe, courtDe } from './heures.js';

const JOUR = 864e5, h = (x) => { const m = Math.round(x * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
/** Midi à Paris, ce jour-là : la séance du jour y est la même pour toutes les places. */
export const midi = (t = Date.now()) => t + (12 - heureParis(t)) * 36e5;
const repos = (t) => [0, 6].includes(new Date(midi(t)).getUTCDay()), deQui = (m, a) => (a ? a.p || placesDe(symboleDe(a.id)) : m === 'bourse' ? [...places(monde('europe')), ...places(monde('usa'))] : places(monde(m)));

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
// « Ferme dans 2 h 05 » : « elle ferme dans 2 h 05 » ; « Ouvre demain à 9 h » : « elle rouvre demain à 9 h », ou « elle ouvre dans 40 min » le jour même
const elle = (x) => (/^Ouvre (?!dans |aujourd)/.test(x) ? `r${x[0].toLowerCase()}${x.slice(1)}` : `${x[0].toLowerCase()}${x.slice(1)}`);
/** « La Bourse », ce sont deux villes : [ouverte quelque part ?, « Paris ferme dans 1 h 59, New York dans 6 h 29. »]. question : on demande oui ou non, et chaque ville répond pour elle. inverse : « c'est fermé ? ». */
export function deuxVilles({ question = false, inverse = false } = {}, t = Date.now()) {
  const L = [['Paris', 'europe'], ['New York', 'usa']].map(([nom, m]) => { const p = places(monde(m)); return { nom, la: estOuvert(p, t), x: change(p, t) }; }), [P, N] = L, n = L.filter((v) => v.la).length;
  if (n === 2 && P.x.startsWith('Ferme ') && N.x.startsWith('Ferme ')) return [true, `Paris ${elle(P.x)}, New York ${N.x.slice(6)}.`]; if (n !== 1) return [n > 0, ''];
  const la = P.la ? P : N, non = P.la ? N : P, tot = /^Ouvre (dans|aujourd)/.test(non.x); // la seconde n'a pas encore ouvert, ou elle a déjà fermé
  if (!question) return [true, `${la.nom} est ouverte : elle ${elle(la.x)}. ${non.nom} ${elle(non.x)}.`];
  return [true, `${la.nom}, ${inverse ? 'non' : 'oui'} : elle ${elle(la.x)}. ${non.nom}, ${tot && !inverse ? 'pas encore' : inverse ? 'oui' : 'non'} : elle ${elle(non.x)}.`];
}
const TOUS = [['Paris', 'europe'], ['New York', 'usa'], ['l’Asie', 'asie'], ['l’or', 'or'], ['les devises', 'devises'], ['la crypto', 'crypto']], enListe = (l) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0] || '');
/** Tous les marchés, là, maintenant : « Ouverts en ce moment : Paris, New York, l'or, les devises et la crypto. Paris ferme dans 1 h 59, New York dans 6 h 29. » */
export function toutDeSuite(t = Date.now()) {
  const L = TOUS.map(([nom, m]) => ({ nom, m, p: places(monde(m)) })), la = L.filter((v) => estOuvert(v.p, t)).map((v) => v.nom), [, villes] = deuxVilles({}, t);
  const reste = villes ? villes.replace(/^(Paris|New York) est ouverte : elle /, '$1 ') : L.filter((v) => !la.includes(v.nom)).slice(0, 2).map((v) => `${v.nom[0].toUpperCase()}${v.nom.slice(1)} ${elle(change(v.p, t))}.`).join(' ');
  return `${la.length > 1 ? `Ouverts en ce moment : ${enListe(la)}.` : 'En ce moment, seule la crypto est ouverte : elle ne ferme jamais.'} ${reste}`.trim();
}
/** Les heures d'un actif, ou d'une ville, qui ne cote pas sur la place de son monde : « de 1 h à 7 h 30, heure de Paris, du lundi au vendredi » pour Tokyo, le café, Londres. Vide sinon. Francfort a les heures de Paris, mais pas ses fêtes : elle les dit aussi. */
export function sesHeures(a, t = Date.now()) {
  const p = deQui('', a); return a.monde !== 'asie' && p.join() === places(monde(a.monde)).join() ? '' : horairesEnClair(p, t).replace(/^D/, 'd').replace(/( h) 00\b/g, '$1').replace(/\b0 h(?! \d)/g, 'minuit');
}
/** Ce que ce jour a de particulier : « Aujourd'hui, c'est fermé : Noël. » Pour la Bourse, Paris et New York, d'une phrase si elles s'accordent. */
export function rareDe(m, a, t = Date.now()) {
  if (a || m !== 'bourse') return exceptionDe(deQui(m, a), t); const [p, n] = [exception(monde('europe'), t), exception(monde('usa'), t)]; if (p === n) return p;
  return [['Paris', p], ['New York', n]].filter(([, x]) => x).map(([v, x]) => `${v}, ${x[0].toLowerCase()}${x.slice(1)}`).join(' ');
}

/* ---------- « et demain ? », « et le 1er janvier ? » ---------- */
const MOIS = 'janvier février mars avril mai juin juillet août septembre octobre novembre décembre'.split(' '), nu = (x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), SEMAINE = 'dimanche lundi mardi mercredi jeudi vendredi samedi'.split(' '), LE = new RegExp(`\\b(1er|\\d{1,2}) (${MOIS.map(nu).join('|')})\\b`);
/** Le jour dont parle une question, sans accents : [midi ce jour-là, « Demain », « Le 1er janvier »]. Null s'il n'en est pas question ; samedi et dimanche ont leur réponse à eux. */
export function jourDit(q, t = Date.now()) {
  const la = midi(t), auj = new Date(la), le = (j, m) => { const x = (an) => Date.UTC(an, m, j, 11), an = auj.getUTCFullYear(), v = x(an) < la - JOUR / 2 ? x(an + 1) : x(an); return [v, `Le ${j === 1 ? '1er' : j} ${MOIS[m]}${v - la > 60 * JOUR && v !== x(an) ? ` ${an + 1}` : ''}`]; };
  if (/\bapres[- ]demain\b/.test(q)) return [la + 2 * JOUR, 'Après-demain']; if (/\bdemain\b/.test(q)) return [la + JOUR, 'Demain']; if (/\b(jour de l'an|nouvel an)\b/.test(q)) return le(1, 0); if (/\bnoel\b/.test(q)) return le(25, 11); const d = q.match(LE); if (d) return le(parseInt(d[1], 10), MOIS.findIndex((m) => nu(m) === d[2]));
  const k = SEMAINE.findIndex((x) => new RegExp(`\\b${x}s?\\b`).test(q)); if (k < 1 || k > 5) return null; const n = (k - auj.getUTCDay() + 7) % 7; return [la + n * JOUR, n ? SEMAINE[k][0].toUpperCase() + SEMAINE[k].slice(1) : 'Aujourd’hui'];
}
// ce jour-là : [ouvert ?, la fête ou le week-end, ses heures si la journée est courte]
function ceJour(m, a, t) {
  const p = deQui(m, a); if (!p.length) return [true, '', '']; if (repos(t)) return [false, 'c’est le week-end', '']; const fete = feteDe(p, t); if (fete) return [false, fete.nom, ''];
  const l = plagesDes(p, t); return [true, courtDe(p, t)?.nom || '', l.length === 1 && l[0][1] - l[0][0] < 12 ? `de ${h(l[0][0])} à ${h(l[0][1])}` : ''];
}
/** « Demain, c'est fermé : c'est le week-end. » « Le 1er mai, Paris est fermée (fête du Travail). New York est ouverte, de 15 h 30 à 22 h. » */
export function ouvertCeJour(m, a, [t, nom]) {
  if (m === 'bourse') { const P = ceJour('europe', null, t), N = ceJour('usa', null, t); if (P[0] !== N[0]) { const [o, O, f, F] = P[0] ? ['Paris', P, 'New York', N] : ['New York', N, 'Paris', P]; return `${nom}, ${f} est fermée (${F[1]}). ${o} est ouverte, ${O[2]}, heure de Paris.`; } return P[0] ? `${nom}, c’est ouvert. Paris, ${P[2]} ; New York, ${N[2]}, heure de Paris.` : `${nom}, c’est fermé : ${P[1]}.`; }
  const [oui, dit, heures] = ceJour(m, a, t); return oui ? `${nom}, c’est ouvert${heures ? ` ${heures}` : ''}${dit ? `${heures ? ' seulement' : ''} : ${dit}` : ''}.` : `${nom}, c’est fermé : ${dit}.`;
}

/* ---------- « et ce soir ? », « et cette nuit ? » ---------- */
// le soir va de 18 h à minuit, la nuit de 23 h à 6 h ; ce qui est déjà passé ne compte plus
const MOMENTS = { soir: [18, 24], nuit: [23, 30] };
/** Ouvert ce soir, ou cette nuit ? { oui, de, a } : de quelle heure, jusqu'à quelle heure, à Paris ; vides quand ça n'ouvre ni ne ferme d'ici là. Fermé : { depuis }, l'heure où ça s'est arrêté tout à l'heure. */
export function tantot(quoi, m, a, t = Date.now()) {
  const p = deQui(m, a), ici = heureParis(t), [de, fin] = quoi === 'nuit' && ici < 6 ? [ici, 6] : [Math.max(ici, MOMENTS[quoi][0]), MOMENTS[quoi][1]];
  const l = [...plagesDes(p, t), ...(fin > 24 ? plagesDes(p, midi(t) + JOUR).map((x) => x.map((v) => v + 24)) : [])].reduce((r, [o, f]) => { const d = r[r.length - 1]; if (d && o - d[1] < 2.01) d[1] = f; else r.push([o, f]); return r; }, []); // la pause de midi à Tokyo, l'heure d'arrêt de l'or : ce n'est pas fermé
  const x = l.map(([o, f]) => [Math.max(o, de), Math.min(f, fin)]).find(([o, f]) => f - o > .01); if (x) return { oui: true, de: x[0] > de + .01 ? x[0] % 24 : null, a: x[1] < fin - .01 ? x[1] % 24 : null };
  const passe = l.filter(([, f]) => f <= ici && f >= MOMENTS.soir[0]).pop(); return { oui: false, depuis: passe ? passe[1] : null };
}
const heureDite = (x) => (x % 24 ? h(x) : 'minuit');
/** Les mots qui suivent « Oui » ou « Non ». inverse : « c'est fermé ce soir ? ». */
export function direTantot(quoi, { oui, de, a, depuis }, inverse) {
  const heures = de !== null && de !== undefined ? (a !== null ? `de ${heureDite(de)} à ${heureDite(a)}` : `à partir de ${heureDite(de)}`) : a !== null && a !== undefined ? `jusqu’à ${heureDite(a)}` : '';
  if (oui) return inverse ? `, c’est ouvert${heures && ` ${heures}`}` : heures && `, ${heures}`; if (depuis) return inverse ? `, depuis ${heureDite(depuis)}` : `, c’est fermé depuis ${heureDite(depuis)}`; return inverse ? '' : quoi === 'soir' ? ', pas ce soir' : ', pas cette nuit';
}
/** « La Bourse, ce soir ? » : Paris a sa réponse, New York la sienne. Vide quand New York n'ouvre pas ce soir : une seule réponse suffit alors. */
export function villesCeSoir(inverse, t = Date.now()) {
  const N = tantot('soir', 'usa', null, t); if (!N.oui) return ''; const [oui, fete] = ceJour('europe', null, midi(t)), fin = oui && plagesDe(monde('europe'), t).pop()[1];
  return `Paris, ${inverse ? 'oui' : 'non'} : elle ${!oui ? `est fermée aujourd’hui (${fete})` : `${fin <= heureParis(t) ? 'a fermé' : 'ferme'} à ${h(fin)}`}. New York, ${inverse ? 'non : elle est ouverte' : 'oui'}${inverse ? direTantot('soir', N).replace(',', '') : direTantot('soir', N)}, heure de Paris.`;
}
/** Tous les marchés, ce soir ou cette nuit : « Ouverts ce soir : New York (jusqu'à 22 h), l'or, les devises et la crypto. » */
export function tousTantot(quoi, t = Date.now()) {
  const la = TOUS.map(([nom, m]) => [nom, tantot(quoi, m, null, t)]).filter(([, x]) => x.oui).map(([nom, x]) => `${nom}${direTantot(quoi, x).replace(/^, (.+)$/, ' ($1)')}`), quand = quoi === 'soir' ? 'ce soir' : 'cette nuit';
  return la.length > 1 ? `Ouverts ${quand} : ${enListe(la)}. Heures de Paris.` : `${quand[0].toUpperCase()}${quand.slice(1)}, seule la crypto est ouverte : elle ne ferme jamais.`;
}
