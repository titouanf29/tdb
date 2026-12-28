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
/** Ce qu'une nouvelle a à voir avec un actif qu'elle ne nomme pas, en une phrase. Rien quand elle le nomme, ou quand on ne sait pas la résumer. */
const aVoir = (x, id) => (x.nomme || x.vague || !x.l.quoi || x.l.constat ? '' : x.l.nature === 'Devises' && actif(id).classe === 'devise' ? 'Le dollar est l’une de ses deux monnaies.' : x.l.parce || '');
/** jours : jusqu'où remonter dans ses dépêches. cites : avec les titres de la page Presse. Chaque titre dit de quel côté il va (sens), s'il le nomme, et sinon pourquoi il est là (parce). */
export function presseSur(c, id, jours, cites = true) {
  const l = cites ? surActif(c, id).map((x) => ({ ...x, sens: penche(x, id), force: x.l.touche[id]?.[1] || 1, nomme: (x.l.actifs || []).includes(id) })) : [], d = c.vrai && depechesDe(symboleDe(id), jours);
  return (d?.length ? aLui(l, d, id, chez(actif(id)), penche).map(datee) : l).map((x) => ({ ...x, parce: aVoir(x, id) }));
}

const article = (t) => (t.lien ? ` <a href="${esc(t.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article<span class="invisible">, nouvel onglet</span></a>` : ''), dOu = (t) => (t.source ? `${esc(t.source)}, ${t.h}.` : 'Titre d’exemple.');
/** Où un titre est paru : son journal, son heure, son lien. */
export const paru = (t) => `<small>${dOu(t)}${article(t)}</small>`;
/** Un titre de la page Presse se cite. Une dépêche lue pour ce seul actif se dit avec nos mots : le titre reste chez celui qui l'a écrit.
    dire : quand la nouvelle ne nomme pas l'actif (« des frappes sur Cuba », pour l'or), une phrase dit ce qu'elle a à voir avec lui. */
export const lien = (t, dire) => `${t.depeche ? `<p>${esc(t.quoi)}</p>` : `<q>${esc(citer(t.t))}</q>`}${dire && t.parce ? `<p class="n-pourquoi">${esc(t.parce)}</p>` : ''}${paru(t)}`;
