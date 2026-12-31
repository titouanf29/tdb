// Vos actualités : une seule liste, choisie selon vos actifs, la plus récente d'abord. L'accueil, la page « Vos actualités » et la page d'un actif lisent la même.
import { actif, monde } from './compte.js';
import { duJour, jourDuTitre, heureDe } from './journal.js';
import { presseSur } from './presse-sur.js';
import { depechesDe, lireDepeches } from '../donnees/presse.js';
import { symboleDe } from '../donnees/symboles.js';

const net = (t) => String(t).toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, ' ').trim(), recentes = (l) => l.sort((a, b) => b.quand - a.quand);
/** Ce qu'il a, ce qu'il suit, ce dont il attend un prix. */
export const suivisDe = (c) => [...new Set([...c.positions.map((p) => p.id), ...c.suivis, ...c.alertes.map((x) => x.id)])].filter((id) => actif(id));
/** Les actifs dont on lui parle : les siens ; tant qu'il n'en suit aucun, ceux du marché qu'il a choisi. */
export const lesDits = (c) => { const l = suivisDe(c); return l.length ? l : monde(c.ici).actifs; };
// une nouvelle peut en toucher plusieurs : les siens d'abord, puis les plus touchés
const rangees = (c, x) => { const s = new Set(suivisDe(c)), force = (id) => Math.abs(x.l.touche[id]?.[1] || 0); return [...new Set([...(x.l.actifs || []), ...Object.keys(x.l.touche)])].filter((id) => actif(id)).sort((a, b) => s.has(b) - s.has(a) || force(b) - force(a)); };

/** quoi : '' pour ses actifs, 'tout', ou un seul actif. Chaque nouvelle porte ids, les actifs dont elle parle, et quand. */
export function actualites(c, quoi = '') {
  if (quoi === 'tout') return recentes(duJour(c).filter((x) => !x.l.ecarte).map((x) => ({ ...x, ids: rangees(c, x) })));
  const vues = new Map(), dites = new Map();
  for (const id of quoi ? [quoi] : lesDits(c)) for (const x of presseSur(c, id, quoi ? 7 : 1.5, true, 40)) {
    const y = vues.get(net(x.t)) || (x.depeche && !x.vague && dites.get(x.quoi)); if (y) { if (!y.ids.includes(id)) y.ids.push(id); continue; }
    const neuve = { ...x, ids: [id] }; vues.set(net(x.t), neuve); if (x.depeche && !x.vague) dites.set(x.quoi, neuve); // la même nouvelle, chez deux journaux : une seule fois
  }
  return recentes([...vues.values()]);
}
const lues = new Map(), ceux = (c, quoi) => (quoi ? [quoi] : lesDits(c)).slice(0, 12); // les actifs d'une recherche : 'lu', ou 'rate' quand la source n'a pas répondu pour l'un d'eux
/** Où en est cette recherche : '' tant qu'elle n'a pas abouti une première fois. */
export const rechercheDe = (c, quoi = '') => (quoi === 'tout' ? 'lu' : lues.get(ceux(c, quoi).join()) || '');
/** Chez une vraie personne : va chercher ce qui se dit de ses douze premiers actifs, ou de celui qu'elle regarde. */
export function lireLesSiennes(c, quoi = '') {
  if (!c.vrai || quoi === 'tout') return Promise.resolve(); const l = ceux(c, quoi), dire = () => { lues.set(l.join(), l.some((id) => depechesDe(symboleDe(id)) === null) ? 'rate' : 'lu'); };
  return lireDepeches(l.map(symboleDe)).then(dire, dire);
}

/** Le jour d'une nouvelle, en tête de liste : « Aujourd’hui », « Lundi », « 18 décembre ». */
export const jourDit = (x) => { const j = jourDuTitre(x.quand); return j.charAt(0).toUpperCase() + j.slice(1); };
/** Son heure ; rien quand on n'en connaît que le jour. seule : sans son jour au-dessus d'elle, elle le dit. */
export const heureDite = (x, seule) => { const j = jourDuTitre(x.quand), h = x.jourSeul ? '' : heureDe(x.quand); return !seule || j === 'aujourd’hui' ? h || (seule ? j : '') : h && j === 'hier' ? `hier, ${h}` : j; };
// l'article derrière le lien est en anglais : on le dit avant d'y envoyer quelqu'un. On le sait par le site, ou par le titre que le journal a écrit
const SITES = /(?:^|\.)(?:theblock\.co|coindesk\.com|cointelegraph\.com|decrypt\.co|nvidia\.com|interfax\.com|reuters\.com|bloomberg\.com|cnbc\.com|marketwatch\.com|barrons\.com|wsj\.com|ft\.com|fortune\.com|forbes\.com|fool\.com|benzinga\.com|seekingalpha\.com|zacks\.com|kitco\.com|oilprice\.com|businesswire\.com|prnewswire\.com|thestreet\.com|investopedia\.com)$/, ANGLAIS = /\b(?:the|of|and|as|for|with|after|its|is|to|by|from|stocks?|shares|says?|why|how|new|this|will)\b/gi, FRANCAIS = /\b(?:le|la|les|des|du|une?|et|pour|sur|dans|est|au|aux|qui|que)\b/i;
export const enAnglais = (x) => { if (!x.lien) return false; let h = ''; try { h = new URL(x.lien).hostname; } catch { return false; } return SITES.test(h) || (x.depeche && !FRANCAIS.test(x.t) && (String(x.t).match(ANGLAIS) || []).length > 1); };
/** Ce qui s'affiche : le titre, tel que le journal l'a écrit ; ou notre phrase, quand la nouvelle a été lue pour un seul actif. */
export const titreDe = (x) => (x.depeche ? x.quoi : x.t);
