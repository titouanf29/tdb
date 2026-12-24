// Trois profils, trois façons de se servir du site. Ils se choisissent dans « Mon espace », et chaque écran les suit :
// 0, « je débute » : l'essentiel, sans jargon, une chose à la fois ; ce qui peut attendre se replie ;
// 1, « j'ai les bases » : tout est à l'écran, avec les vrais mots, et leur explication à portée de doigt ;
// 2, « je trade déjà » : des chiffres et des tableaux, presque pas de phrases. On ne tient plus la main.
import { icone } from '../cases.js';

export const epure = (c) => c.niveau === 0, brut = (c) => c.niveau === 2;
// le prix en courbe, plutôt qu'en bougies
export const enSimple = (c) => (c.graphe ? c.graphe !== 'bougies' : c.niveau < 2);
// Ce qui peut attendre se replie sous un seul bouton : rien n'est perdu, rien n'encombre. Aux deux autres profils, tout est posé à plat.
export const repli = (c, titre, html, cle = '') => (epure(c) ? `<details class="repli"${cle ? ` data-repli="${cle}"` : ''}><summary><span>${titre}</span>${icone('bas')}</summary><div class="repli-dedans">${html}</div></details>` : html);
