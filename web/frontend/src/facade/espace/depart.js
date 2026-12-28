// D'où partent les deux sorties d'un ordre, le stop et l'objectif, en % du prix : de ce que l'actif fait d'ordinaire au rythme choisi (quelques dixièmes en minutes, bien plus loin sur des années),
// et de ce que la personne préfère, plus près ou plus loin (gouts.js). Une position qui se referme à la fin d'une plage (a-l-heure.js) part de ce qu'il bouge d'ici là : le même stop, à peu près, que dans la journée. L'ordre (ticket.js) s'en sert, « Mon espace » le montre sur un exemple.
import { CADENCE } from './strategie.js';
import { ordinaire, recue, vite } from './moteur.js';
import { rythmeDe } from './rythme.js';
import { stopDe, butDe } from './gouts.js';

/** dici : ce que ce prix bouge d'ordinaire jusqu'à la fin des heures choisies, en %. 0 : la position n'a pas d'heure de fin. */
export function sortiesDe(c, id, dici = 0) {
  const r = rythmeDe(c), b = c.vrai && vite(r.bougie) && !recue(id, r.bougie) ? 'j' : r.bougie; // pas de petites bougies pour lui : un jour ordinaire sert de mesure
  const k = CADENCE[dici ? 'q' : b], brut = dici ? 1.5 * dici : k.stop * ordinaire(id, b), pas = [.05, .1, .25, .5, 1, 2].find((x) => brut / x <= 14) || 2, rond = (v) => Math.max(pas, Math.round(v / pas) * pas), stop = Math.min(40, rond(stopDe(c, brut)));
  return { bougie: b, brut, pas, rond, stop, but: Math.min(80, rond(stop * butDe(c, Math.min(2, k.but)))) }; // l'objectif part du stop que l'on lit : « deux fois ce que vous risquez » doit tomber juste
}
