// Tout ce qui se dit d'un actif : les titres de la page Presse qui le nomment, puis les dépêches lues pour lui seul.
// Le scanner et Nord lisent la même liste, et la montrent de la même façon.
import { citer, esc } from './commun.js';
import { actif } from './compte.js';
import { chez } from './reperes.js';
import { penche, quandDit, surActif } from './journal.js';
import { aLui } from './occasions-dit.js';
import { depechesDe } from '../donnees/presse.js';
import { symboleDe } from '../donnees/symboles.js';

/** Une dépêche arrive avec son instant : la page dit son heure. */
export const datee = (x) => (x.h ? x : { ...x, h: quandDit(x.quand) });
/** jours : jusqu'où remonter dans ses dépêches. cites : avec les titres de la page Presse. Chaque titre dit de quel côté il va (sens), et s'il le nomme. */
export function presseSur(c, id, jours, cites = true) {
  const l = cites ? surActif(c, id).map((x) => ({ ...x, sens: penche(x, id), force: x.l.touche[id]?.[1] || 1, nomme: (x.l.actifs || []).includes(id) })) : [], d = c.vrai && depechesDe(symboleDe(id), jours);
  return d?.length ? aLui(l, d, id, chez(actif(id)), penche).map(datee) : l;
}

const article = (t) => (t.lien ? ` <a href="${esc(t.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article<span class="invisible">, nouvel onglet</span></a>` : ''), dOu = (t) => (t.source ? `${esc(t.source)}, ${t.h}.` : 'Titre d’exemple.');
/** Où un titre est paru : son journal, son heure, son lien. */
export const paru = (t) => `<small>${dOu(t)}${article(t)}</small>`;
/** Un titre de la page Presse se cite. Une dépêche lue pour ce seul actif se dit avec nos mots : le titre reste chez celui qui l'a écrit. */
export const lien = (t) => `${t.depeche ? `<p>${esc(t.quoi)}</p>` : `<q>${esc(citer(t.t))}</q>`}${paru(t)}`;
