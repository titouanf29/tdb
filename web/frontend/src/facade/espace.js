// L'espace dans son propre fichier, avec son style : la page d'arrivée ne le charge qu'une fois tranquille, ou dès qu'un doigt approche d'une porte.
import style from './espace/_style.js';
import { creerEspace } from './espace/index.js';

const feuille = document.createElement('style'); feuille.id = 'style-espace'; feuille.textContent = style; document.getElementById('style-page').after(feuille);
export { creerEspace }; export { compte } from './donnees/compte.js';
