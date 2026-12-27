// Ce que les dessins de Nord ont en commun : des barres qui partent du même zéro, une piste avec ses repères, une courbe étirée à la largeur, et des noms au bout des lignes qui ne se marchent pas dessus.
import { borne } from './commun.js';

export const sait = (v) => v !== null && v !== undefined && !Number.isNaN(v);
/** Des barres sur la même échelle, de part et d'autre du même zéro : rend de quoi dessiner chacune, à partir de sa valeur. */
export function barres(valeurs) {
  const v = valeurs.filter(sait), bas = Math.min(0, ...v), large = Math.max(0, ...v) - bas || 1, part = (x) => `${(x / large * 100).toFixed(2)}%`;
  return (x) => (sait(x) ? `<i class="d-barre" aria-hidden="true"><u style="left:${part(Math.min(x, 0) - bas)};width:${part(Math.abs(x))}"${x < 0 ? ' class="moins"' : ''}></u><s style="left:${part(-bas)}"></s></i>` : '<i class="d-barre"></i>');
}
/** Une piste de 0 à 100, ses repères, et le point où l'on en est. */
export const piste = (place, reperes = []) => `<i class="d-barre d-piste" aria-hidden="true">${reperes.map((r) => `<s style="left:${r}%"></s>`).join('')}${sait(place) ? `<em style="left:${borne(place, 0, 100).toFixed(2)}%"></em>` : ''}</i>`;
/** Le tracé d'une suite de points, dans un carré de 100 que l'on étire : le trait, lui, garde son épaisseur (voir .d-ligne). */
export const ligne = (points) => points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`).join('');
/** De combien la personne a agrandi le texte : les noms prennent plus de place, les dessins doivent la leur laisser. */
export const lettre = () => Math.max(1, parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1);
/** Les noms au bout des lignes : écartés d'au moins « mini » %, dans leur ordre, sans sortir du cadre. l : [{ y }], du haut vers le bas. */
export function ecarter(l, mini) {
  for (let i = 1; i < l.length; i++) l[i].y = Math.max(l[i].y, l[i - 1].y + mini);
  const n = l.length - 1, trop = n < 0 ? 0 : l[n].y - (100 - mini / 2); if (trop > 0) { l[n].y -= trop; for (let i = n - 1; i >= 0; i--) l[i].y = Math.min(l[i].y, l[i + 1].y - mini); } return l;
}
