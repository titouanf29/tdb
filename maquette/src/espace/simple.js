// L'affichage simple : moins de choses à l'écran pour qui débute. On l'enlève ou on le remet quand on veut, dans « Mon espace ».
import { icone } from '../cases.js';

export const epure = (c) => c.simple ?? c.niveau === 0;
// le prix en courbe, plutôt qu'en bougies
export const enSimple = (c) => (c.graphe ? c.graphe !== 'bougies' : c.niveau < 2);
// Ce qui peut attendre se replie sous un seul bouton : rien n'est perdu, rien n'encombre. En affichage complet, tout est posé à plat.
export const repli = (c, titre, html, cle = '') => (epure(c) ? `<details class="repli"${cle ? ` data-repli="${cle}"` : ''}><summary><span>${titre}</span>${icone('bas')}</summary><div class="repli-dedans">${html}</div></details>` : html);
