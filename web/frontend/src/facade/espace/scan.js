// Ce que l'on demande au scanner : une durée, deux heures, un marché, un sens. La même phrase à compléter sert à l'accueil, dans Marchés et sur l'écran du scanner (occasions.js), et garde ses mots de l'un à l'autre.
import { $, $$ } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { liste, remettre } from './choisir.js';
import { actif, monde } from './compte.js';
import { rythmeDe } from './rythme.js';
import { epure } from './simple.js';
import { MARCHES } from '../donnees/tableau.js';
import { DUREES } from './occasions-tri.js';
import { DEFAUT, DUREE, OU, SENS, ecrirePlage, heure, lirePlage } from './plage.js';

const COTE = { hausse: 1, baisse: -1 }, grand = (t) => t.charAt(0).toUpperCase() + t.slice(1), marcheOui = (c, m) => m === 'tout' || (MARCHES.includes(m) && (c.vrai || m !== 'asie')); // l'Asie n'a pas d'exemples
let o = null; // { qui, ici, duree, plage, marche, sens }
const dureeDe = (c) => ({ minutes: 'jour', jour: 'jour', semaines: 'semaine', annees: 'mois' })[rythmeDe(c).id];
/** Ce qui est demandé en ce moment. Une autre personne, ou la visite : on repart de son marché et de son rythme. Elle change de monde : le marché suit. */
export function demandeDe(c) { const la = (c.vrai ? 'vrai ' : '') + c.pseudo; if (!o || o.qui !== la) o = { qui: la, ici: c.ici, duree: dureeDe(c), plage: [...DEFAUT], marche: c.ici, sens: 0 }; else if (o.ici !== c.ici) o.ici = o.marche = c.ici; return o; }
/** L'adresse d'une demande : « occasions/jour/usa/hausse/8-12 ». Les heures ne s'écrivent que si l'on en a changé. */
export const adresse = ({ duree, marche = 'tout', sens = 0, plage = DEFAUT }) => ['occasions', duree, marche, ...(sens ? [sens > 0 ? 'hausse' : 'baisse'] : []), ...(duree === 'jour' && ecrirePlage(plage) !== ecrirePlage(DEFAUT) ? [ecrirePlage(plage)] : [])].join('/');
/** Lire une adresse. Rend vrai quand elle porte une demande : on montre alors les résultats tout de suite. */
export function lireAdresse(c, [duree, marche, ...reste]) {
  demandeDe(c); if (!DUREES.includes(duree)) return false;
  Object.assign(o, { duree, marche: marcheOui(c, marche) ? marche : c.ici, sens: reste.map((x) => COTE[x]).find(Boolean) || 0, plage: reste.map(lirePlage).find(Boolean) || [...DEFAUT] }); return true;
}
/** Changer un ou plusieurs mots : { duree, marche, sens, plage, de, a }. Les deux heures se suivent : la première poussée au-delà de la seconde l'emmène avec elle. */
export function changer(c, { de, a, ...neuf }) {
  demandeDe(c); if (neuf.marche && !marcheOui(c, neuf.marche)) delete neuf.marche; Object.assign(o, neuf); let [d, f] = o.plage; const large = f - d;
  if (de !== undefined) { d = de; if (f <= d) f = Math.min(24, d + large); } if (a !== undefined) { f = a; if (d >= f) d = Math.max(0, f - large); } o.plage = [d, f]; return o;
}

/* ---------- la phrase ---------- */
const AIDE = { jour: ['soleil', 'Entre deux heures de votre choix'], semaine: ['calendrier', 'Garder quelques jours'], mois: ['sablier', 'Laisser le temps à une tendance'], 0: ['regles', 'Ce qui monte et ce qui baisse'], 1: ['monte', 'On gagne si ça monte'], '-1': ['baisse', 'On gagne si ça baisse'], tout: ['grille', 'Tout le site, d’un coup'] };
const LONGUE = { 1: 'Longue : on gagne si ça monte', '-1': 'Short : on gagne si ça baisse' }; // ces deux mots viennent plus tard, quand on a les bases
const HEURES = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => [String(i + de), `${i + de}\u202fh`, { court: heure(i + de) }]);
const lesChoix = (c) => { const x = (T) => (k) => [k, grand(T[k]), { court: T[k], i: AIDE[k]?.[0] || (k === 'asie' ? 'monde' : k), d: (!epure(c) && LONGUE[k]) || AIDE[k]?.[1] || '' }]; return { duree: DUREES.map(x(DUREE)), de: HEURES(0, 23), a: HEURES(1, 24), marche: ['tout', ...MARCHES].filter((k) => c.vrai || k !== 'asie').map(x(OU)), sens: ['0', '1', '-1'].map(x(SENS)) }; };
const valeur = (cle) => String(cle === 'de' ? o.plage[0] : cle === 'a' ? o.plage[1] : o[cle]);
const trou = (c, cle, nom, fin = '') => { const l = lesChoix(c)[cle], v = valeur(cle), heures = cle === 'de' || cle === 'a'; return `<span class="oc-bout"><span class="oc-trou${heures ? ' oc-heure' : ''}"><b aria-hidden="true">${l.find(([k]) => k === v)?.[2].court || ''}</b>${icone('bas')}${liste(`data-oc="${cle}"`, `oc-${cle}`, nom, l, v, { vivant: cle === 'marche' ? 'ouvert' : '', en: heures ? 6 : 0 })}</span>${fin}</span>`; };
/** « Je m'entraîne sur [une journée], de [8 h] à [19 h]. Je regarde [les cryptos], [dans les deux sens]. » Un mot que l'endroit dit déjà, ou que l'on garde pour plus tard, se laisse de côté ; un sens que l'on a choisi se dit toujours, même en petit : c'est la même demande. */
export function phrase(c, { marche = true, sens = true, avec = null } = {}) {
  demandeDe(c); if (avec) { const garde = o; o = { ...o, ...avec }; try { return phrase(c, { marche, sens }); } finally { o = garde; } } // avec : ses mots à elle, sans toucher à ce qui est demandé
  sens ||= !!o.sens; const j = o.duree === 'jour', suite = sens && !marche; // sans marché, le sens suit les heures dans la même phrase
  return `<p class="oc-phrase"${suite ? ' data-suite' : ''}><span>Je m’entraîne sur ${trou(c, 'duree', 'Durée', `<i class="oc-fin">${j || suite ? ',' : '.'}</i>`)}</span> <span class="oc-heures"${j ? '' : ' hidden'}>de ${trou(c, 'de', 'À partir de')} à ${trou(c, 'a', 'Jusqu’à', suite ? ',' : '.')}</span>${marche ? ` <span>Je regarde ${trou(c, 'marche', 'Marché', sens ? ',' : '.')}</span>` : ''}${sens ? ` <span>${trou(c, 'sens', 'Sens', '.')}</span>` : ''}</p>`;
}
/** Remettre la phrase d'accord avec ce qui est demandé. z : ce qui la contient. */
export function accorderPhrase(z) {
  if (!o) return; for (const s of $$('[data-oc]', z)) remettre(s, valeur(s.dataset.oc)); const j = o.duree === 'jour';
  for (const x of $$('.oc-heures', z)) { x.hidden = !j; $('.oc-fin', x.parentNode).textContent = j || 'suite' in x.parentNode.dataset ? ',' : '.'; }
}
/** Ce que dit un mot que l'on vient de changer : { duree: 'semaine' }, { de: 9 }. */
export const motChange = (s) => ({ [s.dataset.oc]: /^(de|a|sens)$/.test(s.dataset.oc) ? +s.value : s.value });

/** On arrive en ayant touché « Lancer le scanner » : le passage se montre. Lu une fois. */
let parti = false; export const partir = () => { parti = true; }, vientDePartir = () => { const x = parti; parti = false; return x; };

/* ---------- la même demande en petit : dans Marchés, et sur l'accueil ---------- */
/** Ce que le bouton scanne. marche : celui de la page où l'on est ; sans lui, c'est la phrase qui le dit. */
export const boutonScan = (marche = '') => `<button type="button" class="bouton" data-scan="${marche}">${icone('radar')}<span>${marche ? `Scanner ${OU[marche]}` : 'Lancer le scanner'}</span></button>`;
// les places autour de Nord, en pour cent du cadre ; chacun s'éclaire quand le faisceau passe sur lui
const PLACES = [[15, 31], [71, 80], [86, 34], [29, 77], [33, 19], [66, 20], [10, 74], [91, 77]], tourDe = ([x, y]) => ((Math.atan2((x - 50) * 1.8, 50 - y) / (2 * Math.PI) + 1) % 1).toFixed(3);
/** Nord au milieu, et quelques-uns de ceux qu'il va regarder : les plus connus du marché choisi. */
export const radar = (c) => { const { marche } = demandeDe(c), M = MARCHES.filter((m) => c.vrai || m !== 'asie').map((m) => monde(m).actifs), l = marche === 'tout' ? [...M.map((x) => x[0]), ...M.map((x) => x[1])] : monde(marche).actifs; return `<i class="bs-faisceau"></i>${l.slice(0, PLACES.length).map((id, i) => jeton(actif(id)).replace('style="', `style="left:${PLACES[i][0]}%;top:${PLACES[i][1]}%;--t:${tourDe(PLACES[i])};`)).join('')}`; };
/** Ses mots se gardent, et le bouton mène au scanner, déjà parti. change : ce que la page fait quand un mot change. */
export function vivrePhrase(z, ctx, change = () => {}) {
  const relire = () => { for (const s of $$('[data-oc]', z)) changer(ctx.c, motChange(s)); }; // plusieurs phrases peuvent se suivre chez Nord : celle que l'on touche a le dernier mot
  z.addEventListener('change', (e) => { if (!e.target.dataset?.oc) return; const m = motChange(e.target); relire(); changer(ctx.c, m); accorderPhrase(z); change(e.target.dataset.oc); });
  z.addEventListener('click', (e) => { const b = e.target.closest('[data-scan]'); if (!b) return; relire(); if (b.dataset.scan) changer(ctx.c, { marche: b.dataset.scan }); partir(); ctx.aller(adresse(demandeDe(ctx.c))); });
}
