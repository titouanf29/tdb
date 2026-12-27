// Ce que l'on peut demander à Nord : à côté de la conversation sur un grand écran, derrière un bouton ailleurs. Jamais dedans : une aide mêlée aux réponses ne se retrouve plus, et cache ce que l'on lisait.
import { $, esc } from './commun.js';

const rang = ([q, d, fait = 1]) => `<li><button type="button" data-${fait ? 'lancer' : 'ecrire'}="${esc(q)}"><b>${esc(q)}</b>${d ? `<small>${d}</small>` : ''}</button></li>`, liste = (l) => `<ul>${l.map(rang).join('')}</ul>`;
/** groupes : [[titre, [[ce qui se demande, ce que cela donne, fait]]]]. fait : la question part d'un toucher ; à 0, elle s'écrit dans le champ, à relire. replie : un groupe ouvert à la fois. */
export const panneau = (groupes, replie = false) => groupes.map(([titre, l], i) => (!titre ? liste(l) : replie ? `<details name="aide-nord"${i ? '' : ' open'}><summary>${titre}</summary>${liste(l)}</details>` : `<section><h3>${titre}</h3>${liste(l)}</section>`)).join('');
/** La même aide, dans un tiroir : choisir referme, puis demande. faire(question, tout de suite ?) */
export function ouvrirAide(ctx, titre, html, faire) {
  // un autre nom que dans la colonne, même cachée : sinon son groupe ouvert fermerait celui du tiroir
  let choix = null; ctx.tiroir(`<div class="aide-tiroir"><h2 tabindex="-1">${titre}</h2>${html.replaceAll('name="aide-nord"', 'name="aide-tiroir"')}</div>`, { monter: (d, clore) => { d.addEventListener('click', (e) => { const b = e.target.closest('[data-lancer],[data-ecrire]'); if (!b) return; choix = [b.dataset.lancer || b.dataset.ecrire, 'lancer' in b.dataset]; clore(); }); }, fermeture: () => { if (choix) setTimeout(() => faire(...choix), 0); } }); // après : le tiroir rend d'abord le clavier à l'endroit d'où il s'est ouvert
}
/** L'aide est-elle à l'écran, à côté ? */
export const aCote = (el) => !!el && getComputedStyle(el).display !== 'none';
/** On la montre, là où elle est. */
export function pointer(el) { el.classList.remove('vue'); void el.offsetWidth; el.classList.add('vue'); $('h2', el)?.focus({ preventScroll: true }); if (el.getBoundingClientRect().top < 0 || el.getBoundingClientRect().top > innerHeight - 160) el.scrollIntoView({ block: 'center' }); }
