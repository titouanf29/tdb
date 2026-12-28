// Ce que l'on demande au scanner : une durée, deux heures, un marché, un sens. La même phrase à compléter sert à l'accueil, dans Marchés et sur l'écran du scanner (occasions.js), et garde ses mots de l'un à l'autre.
import { $, $$ } from './commun.js';
import { icone } from '../cases.js';
import { liste, remettre } from './choisir.js';
import { rythmeDe } from './rythme.js';
import { MARCHES } from '../donnees/tableau.js';
import { DUREES } from './occasions-tri.js';
import { DEFAUT, DUREE, OU, SENS, ecrirePlage, heure, lirePlage } from './plage.js';

const COTE = { hausse: 1, baisse: -1 }, grand = (t) => t.charAt(0).toUpperCase() + t.slice(1), marcheOui = (m) => m === 'tout' || MARCHES.includes(m);
let o = null; // { qui, duree, plage, marche, sens }
const dureeDe = (c) => ({ minutes: 'jour', jour: 'jour', semaines: 'semaine', annees: 'mois' })[rythmeDe(c).id];
/** Ce qui est demandé en ce moment. Une autre personne, ou la visite : on repart de son marché et de son rythme. */
export function demandeDe(c) { const la = (c.vrai ? 'vrai ' : '') + c.pseudo; if (!o || o.qui !== la) o = { qui: la, duree: dureeDe(c), plage: [...DEFAUT], marche: c.ici, sens: 0 }; return o; }
/** L'adresse d'une demande : « occasions/jour/usa/hausse/8-12 ». Les heures ne s'écrivent que si l'on en a changé. */
export const adresse = ({ duree, marche = 'tout', sens = 0, plage = DEFAUT }) => ['occasions', duree, marche, ...(sens ? [sens > 0 ? 'hausse' : 'baisse'] : []), ...(duree === 'jour' && ecrirePlage(plage) !== ecrirePlage(DEFAUT) ? [ecrirePlage(plage)] : [])].join('/');
/** Lire une adresse. Rend vrai quand elle porte une demande : on montre alors les résultats tout de suite. */
export function lireAdresse(c, [duree, marche, ...reste]) {
  demandeDe(c); if (!DUREES.includes(duree)) return false;
  Object.assign(o, { duree, marche: marcheOui(marche) ? marche : c.ici, sens: reste.map((x) => COTE[x]).find(Boolean) || 0, plage: reste.map(lirePlage).find(Boolean) || [...DEFAUT] }); return true;
}
/** Changer un ou plusieurs mots : { duree, marche, sens, plage, de, a }. Les deux heures se suivent : la première poussée au-delà de la seconde l'emmène avec elle. */
export function changer(c, { de, a, ...neuf }) {
  demandeDe(c); if (neuf.marche && !marcheOui(neuf.marche)) delete neuf.marche; Object.assign(o, neuf); let [d, f] = o.plage; const large = f - d;
  if (de !== undefined) { d = de; if (f <= d) f = Math.min(24, d + large); } if (a !== undefined) { f = a; if (d >= f) d = Math.max(0, f - large); } o.plage = [d, f]; return o;
}

/* ---------- la phrase ---------- */
const AIDE = { jour: ['soleil', 'Entre deux heures de votre choix'], semaine: ['calendrier', 'Garder quelques jours'], mois: ['sablier', 'Laisser le temps à une tendance'], 0: ['regles', 'Ce qui monte et ce qui baisse'], 1: ['monte', 'Position longue'], '-1': ['baisse', 'Position short'], tout: ['grille', 'Tout le site, d’un coup'] };
const HEURES = (de, a) => Array.from({ length: a - de + 1 }, (_, i) => [String(i + de), `${i + de}\u202fh`, { court: heure(i + de) }]);
const lesChoix = (c) => { const x = (T) => (k) => [k, grand(T[k]), { court: T[k], i: AIDE[k]?.[0] || (k === 'asie' ? 'monde' : k), d: AIDE[k]?.[1] || '' }]; return { duree: DUREES.map(x(DUREE)), de: HEURES(0, 23), a: HEURES(1, 24), marche: ['tout', ...MARCHES].filter((k) => c.vrai || k !== 'asie').map(x(OU)), sens: ['0', '1', '-1'].map(x(SENS)) }; };
const valeur = (cle) => String(cle === 'de' ? o.plage[0] : cle === 'a' ? o.plage[1] : o[cle]);
const trou = (c, cle, nom, fin = '') => { const l = lesChoix(c)[cle], v = valeur(cle), heures = cle === 'de' || cle === 'a'; return `<span class="oc-bout"><span class="oc-trou${heures ? ' oc-heure' : ''}"><b aria-hidden="true">${l.find(([k]) => k === v)?.[2].court || ''}</b>${icone('bas')}${liste(`data-oc="${cle}"`, `oc-${cle}`, nom, l, v, { vivant: cle === 'marche' ? 'ouvert' : '', en: heures ? 6 : 0 })}</span>${fin}</span>`; };
/** « Je m'entraîne sur [une journée], de [8 h] à [19 h]. Je regarde [les cryptos], [dans les deux sens]. » */
export function phrase(c) {
  demandeDe(c); const j = o.duree === 'jour';
  return `<p class="oc-phrase"><span>Je m’entraîne sur ${trou(c, 'duree', 'Durée', `<i class="oc-fin">${j ? ',' : '.'}</i>`)}</span> <span class="oc-heures"${j ? '' : ' hidden'}>de ${trou(c, 'de', 'À partir de')} à ${trou(c, 'a', 'Jusqu’à', '.')}</span> <span>Je regarde ${trou(c, 'marche', 'Marché', ',')}</span> <span>${trou(c, 'sens', 'Sens', '.')}</span></p>`;
}
/** Remettre la phrase d'accord avec ce qui est demandé. z : ce qui la contient. */
export function accorderPhrase(z) {
  if (!o) return; for (const s of $$('[data-oc]', z)) remettre(s, valeur(s.dataset.oc)); const j = o.duree === 'jour';
  for (const x of $$('.oc-heures', z)) { x.hidden = !j; $('.oc-fin', x.parentNode).textContent = j ? ',' : '.'; }
}
/** Ce que dit un mot que l'on vient de changer : { duree: 'semaine' }, { de: 9 }. */
export const motChange = (s) => ({ [s.dataset.oc]: /^(de|a|sens)$/.test(s.dataset.oc) ? +s.value : s.value });

/** On arrive en ayant touché « Lancer le scanner » : le passage se montre. Lu une fois. */
let parti = false; export const partir = () => { parti = true; }, vientDePartir = () => { const x = parti; parti = false; return x; };
/** La phrase hors de l'écran du scanner (Marchés, accueil) : ses mots se gardent, et le bouton y mène. Rend le ménage. */
export function vivrePhrase(z, ctx) {
  const mot = (e) => { if (!e.target.dataset?.oc) return; changer(ctx.c, motChange(e.target)); accorderPhrase(z); }, clic = (e) => { if (!e.target.closest('[data-scan]')) return; partir(); ctx.aller(adresse(demandeDe(ctx.c))); };
  z.addEventListener('change', mot); z.addEventListener('click', clic); return () => { z.removeEventListener('change', mot); z.removeEventListener('click', clic); };
}
