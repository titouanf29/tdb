// Les petites missions du jour. Chacune mène à l'écran où elle se fait, et se coche quand elle est vraiment faite : c'est le serveur qui le retient.
import { icone } from '../cases.js';
import { LECONS, route, estLue, monde } from './compte.js';
import { CHAPITRES } from './lecons.js';

export const TOUTES = CHAPITRES.flatMap(([, l]) => l);
/** La première leçon pas encore lue : dans le parcours d'abord, puis dans l'ordre des thèmes. Rien, si tout est lu. */
export const aLire = (c) => route(c).find((l) => !estLue(c, l.n)) || LECONS[TOUTES.find((n) => !estLue(c, n))] || null;
// une leçon relue ne compte pas pour la mission : elle mène donc toujours à une leçon neuve, et disparaît quand les 37 sont lues
export function missions(c) {
  const l = aLire(c), m = monde(c.ici); return [
    ...(l || c.missions[0] ? [{ t: 'Finir une leçon', vers: l ? 'lecon/' + l.n : 'apprendre', fait: !!c.missions[0] }] : []),
    { t: 'Lire l’analyse d’un actif', vers: 'actif/' + m.actifs[0], fait: !!c.missions[1] }, { t: 'Passer un marché en revue', vers: 'marches/revue', fait: !!c.missions[2] },
  ];
}
const jour = () => { try { return ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'].indexOf(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'short' }).format(new Date()).slice(0, 3)); } catch { return new Date().getDay(); } };
export const serieHtml = (c) => { const j = (jour() + 6) % 7; return `<div class="serie"><b>${c.serie}</b><span>jour${c.serie > 1 ? 's' : ''} de suite</span><span class="jours" aria-hidden="true">${'LMMJVSD'.split('').map((x, i) => `<i class="${(c.vrai ? c.semaine[i] : i <= j && i > j - c.serie) ? 'oui' : ''}">${c.vrai ? 'LMMJVSD'[(j + 1 + i) % 7] : x}</i>`).join('')}</span></div>`; };
export const listeMissions = (c) => `<ul class="missions">${missions(c).map((x) => `<li class="${x.fait ? 'faite' : ''}"><button type="button" data-vers="${x.vers}"><i>${x.fait ? icone('coche') : ''}</i><span>${x.t}${x.fait ? '<span class="invisible">, fait</span>' : ''}</span>${x.fait ? '' : icone('fleche')}</button></li>`).join('')}</ul>`;
export const titreMissions = (c) => { const l = missions(c); return l.every((x) => x.fait) ? 'Tout est fait, pour aujourd’hui' : l.length > 2 ? 'Trois petites missions' : 'Deux petites missions'; };
