// Les chiffres de tous les actifs. Le serveur les calcule en tâche de fond (backend/api/services/tableau.py) ; ici on les demande marché par marché, et on les garde un moment.
import { MONDES } from '../mondes.js';
import { appeler } from './reseau.js';
import { catalogue, connu, decimales, lignesDuCatalogue, ranger, surnoms, symboleDe, trouverTous } from './symboles.js';
export { surnoms };

const FRAIS = 18e4, ENCORE = 25e3; // trois minutes ; moins longtemps tant que le serveur n'a pas fini de le remplir
const lots = new Map(), rangs = new Map(), routes = new Map(), dates = new Map();
const lotDe = (m) => { const a = lots.get(m), b = m === 'tous' ? null : lots.get('tous'); return b && (!a || b.lu > a.lu) ? b : a || null; };
const bon = (t) => !!t && Date.now() - t.lu < (t.partiel ? ENCORE : FRAIS);
/** Ce que l'on sait déjà d'un marché : { maj, partiel, lu }, ou rien. */
export const etatDuTableau = (m = 'tous') => lotDe(m);
/** Lire un marché, ou « tous ». Rend tout de suite ce qui est encore frais. */
export function lireTableau(m = 'tous', encore = false) {
  if (!encore && bon(lotDe(m))) return Promise.resolve(lotDe(m)); if (routes.has(m)) return routes.get(m);
  const p = appeler('/api/market/tableau?monde=' + m).then((r) => { for (const x of r.lignes) rangs.set(x.symbol, x); dates.clear(); const t = { maj: r.maj ? Date.parse(r.maj) : null, partiel: !!r.partiel, lu: Date.now() }; lots.set(m, t); return t; }).finally(() => routes.delete(m));
  routes.set(m, p); return p;
}
export const oublierTableau = () => { lots.clear(); rangs.clear(); bouges.clear(); };
/** La ligne de chiffres d'un actif, ou null. Ses prix sont remis dans l'unité que le site affiche. */
export const rangDe = (a) => { const x = rangs.get(symboleDe(a.id)); return x ? enUnite(a, x) : null; };
function enUnite(a, x) { if (!x.pose) { const k = a.echelle || 1; Object.assign(x, { prix: x.prix / k, haut: x.haut / k, bas: x.bas / k, pose: true }); } if (a.prix === null && (a.deplus || a.monde === 'crypto')) a.dec = decimales(a, x.prix); return x; }
// un prix lu il y a peu vaut mieux que celui du tableau
const lu = (a) => a.prix !== null && !a.ancien && a.lu && Date.now() - a.lu < 3e5;
export const prixIci = (a, x) => (lu(a) || !x ? a.prix : x.prix), jourIci = (a, x) => (lu(a) || !x ? a.v : x.jour);
/** De quelle séance est ce chiffre-là : celle du prix lu à l'instant, ou celle de la ligne. */
export const seanceIci = (a, x) => (lu(a) && a.jour ? a.jour : x?.seance);
/** Dans un classement, toutes les variations sont de la même séance : un prix lu à l'instant n'y entre que s'il en est aussi. À l'ouverture, une hausse de lundi ne se compare pas à une baisse de mardi matin. */
export const classe = (a, x) => (x?.seance && lu(a) && a.jour && a.jour !== x.seance ? { prix: x.prix, jour: x.jour } : { prix: prixIci(a, x), jour: jourIci(a, x) });

/** Tous les actifs du site, rangés : chacun devient un actif de la façade. */
let ranges = null; export async function tousLesActifs() { const l = await catalogue(); if (!ranges || ranges.de !== l) ranges = { de: l, l: l.map(ranger), place: new Map(l.map((x) => [x.symbol, x.place])) }; return ranges.l; }
// la place où il cote ; les actifs d'exemple, eux, n'en ont pas : celle de leur marché
export const placeDe = (a) => ranges?.place.get(symboleDe(a.id)) || a.place || (a.monde === 'usa' ? 'New York' : a.monde === 'europe' ? 'Europe' : '');
export const actifsLus = () => (lignesDuCatalogue() && ranges ? ranges.l : null);

/* ---------- ce qui bouge le plus ---------- */
const bouges = new Map(), cleB = (ms, n, sur) => `${[...ms].sort()} ${n} ${sur}`, rangeB = (l) => l.filter((x) => connu(x.symbol)).map((x) => ({ a: connu(x.symbol), l: enUnite(connu(x.symbol), { ...x }) })); // sa ligne à lui : celle du tableau a pu passer à la séance d'après
export const bougeDe = (ms, n, sur = 'jour') => bouges.get(cleB(ms, n, sur)) || null;
/** Les plus fortes variations de ces marchés, sur tous leurs actifs : { hausses, baisses : [{ a, l }], maj, lu }. sur : la séance (jour), une semaine (p5), un mois (p21), un an (an). */
export async function lireBouge(ms, n = 5, sur = 'jour') {
  const k = cleB(ms, n, sur), deja = bouges.get(k); if (deja && Date.now() - deja.lu < 12e4) return deja; if (routes.has(k)) return routes.get(k);
  const p = (async () => { const r = await appeler(`/api/market/bouge?mondes=${[...ms].join(',')}&n=${n}${sur === 'jour' ? '' : `&sur=${sur}`}`), l = [...r.hausses, ...r.baisses]; await trouverTous(l.map((x) => x.symbol)); for (const x of l) if (!(rangs.get(x.symbol)?.seance > x.seance)) rangs.set(x.symbol, { ...x }); const b = { hausses: rangeB(r.hausses), baisses: rangeB(r.baisses), maj: r.maj ? Date.parse(r.maj) : null, lu: Date.now() }; bouges.set(k, b); return b; })().finally(() => routes.delete(k));
  routes.set(k, p); return p;
}

/* ---------- l'heure de ces chiffres ---------- */
const H = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: 'numeric', minute: '2-digit' }), J = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }), NOM = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long', day: 'numeric', month: 'long' }), enLettres = (t) => NOM.format(t).replace(/ 1 (?=\D)/, ' 1er ');
/** « 14 h 05 », ou « mercredi 23 décembre » si ce n'est pas d'aujourd'hui. */
export const quandMaj = (t) => (!t ? '' : J.format(t) === J.format(Date.now()) ? H.format(t).replace(/^0?(\d+)\D(\d\d).*$/, '$1 h $2') : enLettres(t));
/** La séance d'une ligne, si ce n'est pas celle d'aujourd'hui : « mercredi ». */
export const seanceDe = (x) => (!x || !x.seance || new Date(x.seance).toISOString().slice(0, 10) >= J.format(Date.now()) ? '' : new Date(x.seance).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long' }));
// la dernière séance d'un marché : celle que la moitié de ses actifs a déjà
const derniere = (m) => { if (!dates.has(m)) { const l = ranges.l.filter((y) => y.monde === m).map((y) => rangs.get(symboleDe(y.id))?.seance).filter(Boolean).sort((p, q) => q - p); dates.set(m, l[l.length >> 1] || 0); } return dates.get(m); };
/** Le jour d'une ligne restée en arrière de son marché (Bourse fermée ce jour-là, titre figé), sinon rien : l'en-tête dit déjà de quand sont les autres. */
export function enRetard(a, x) {
  if (!x?.seance || lu(a) || !ranges) return ''; const d = derniere(a.monde);
  return x.seance < d ? new Date(x.seance).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...(d - x.seance < 6 * 864e5 ? { weekday: 'long' } : { day: 'numeric', month: 'long' }) }).replace(/^1 /, '1er ') : '';
}
/** Pareil, et aussi quand le chiffre est en avance : à l'ouverture, l'en-tête dit encore « Séance de lundi », et les premiers actifs relus sont déjà d'aujourd'hui. */
export function jourAPart(a, x) { const t = enRetard(a, x), s = seanceIci(a, x); return t || (s && ranges && x?.seance && s > derniere(a.monde) && derniere(a.monde) ? seanceDe({ seance: s }) || 'aujourd’hui' : ''); }
/** Combien montent et combien baissent, à la dernière séance de ce marché : { n, hausses, baisses, seance }. Null tant qu'on n'en sait pas assez. */
export function partage(m) {
  if (!ranges) return null; const d = derniere(m), l = ranges.l.filter((a) => a.monde === m && a.classe !== 'indice').map((a) => rangs.get(symboleDe(a.id))).filter((x) => x && x.seance === d && Number.isFinite(x.jour));
  return l.length < 10 ? null : { n: l.length, hausses: l.filter((x) => x.jour > 0).length, baisses: l.filter((x) => x.jour < 0).length, seance: d };
}
/** De quand sont les chiffres d'un marché : sa dernière séance si elle est passée, l'heure de la lecture sinon. « tout » mélange les deux, et le dit. */
export function deQuand(m) {
  const t = lotDe(m === 'tout' ? 'tous' : m); if (!t?.maj) return ''; if (m === 'tout') return 'Dernière séance de chaque marché'; const d = ranges ? derniere(m) : 0;
  return d && new Date(d).toISOString().slice(0, 10) < J.format(Date.now()) ? `Séance de ${enLettres(d + 432e5)}` : `Chiffres de ${quandMaj(t.maj)}`;
}
export const familleDe = (a) => (a.classe === 'fonds' || a.classe === 'indice' || a.classe === 'crypto' || a.classe === 'matiere' || a.classe === 'devise' ? a.classe : 'action'), MARCHES = [...MONDES.map((m) => m.id), 'asie'];
