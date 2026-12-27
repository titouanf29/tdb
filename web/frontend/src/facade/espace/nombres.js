// Écrire un nombre à la française. Sans aucun autre fichier : les pages React lisent les phrases de la fiche (lecture.js) par ici, sans emporter le compte.
export const nb = (v, d = 2) => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/\s/g, '\u202f');
export const plusMoins = (v, d, zero = '') => { const r = +v.toFixed(d); return r > 0 ? '+' : r < 0 ? '−' : zero; }; // le signe, lu après l'arrondi
// un montant rond s'écrit sans zéros inutiles : 10 000 €
export const euros = (v, d = Number.isInteger(+v.toFixed(2)) ? 0 : 2) => `${plusMoins(v, d) === '−' ? '−' : ''}${nb(Math.abs(v), d)}\u00a0€`;
export const signe = (v, d = 2) => plusMoins(v, d) + euros(Math.abs(v), d);
// une grosse somme : 3 404 Md$, 97,3 Md€, 512 M€
const SIGNES = { EUR: '€', USD: '$', GBP: '£', JPY: '¥' };
export const enGros = (v, devise) => { const [d, u] = Math.abs(v) >= 1e9 ? [1e9, 'Md'] : [1e6, 'M'], x = v / d; return `${nb(x, Math.abs(x) >= 100 ? 0 : 1)}\u00a0${u}\u202f${SIGNES[devise] || devise || ''}`.trim(); };
export const pct = (v, d = 2) => `${plusMoins(v, d)}${nb(Math.abs(v), d)}\u202f%`;
