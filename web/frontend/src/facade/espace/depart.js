// D'où partent les deux sorties d'un ordre, le stop et l'objectif, en % du prix : de ce que l'actif fait d'ordinaire au rythme choisi (quelques dixièmes en minutes, bien plus loin sur des années),
// et de ce que la personne préfère, plus près ou plus loin (gouts.js). L'ordre (ticket.js) s'en sert, « Mon espace » le montre sur un exemple.
import { CADENCE } from './strategie.js';
import { ordinaire, recue, vite } from './moteur.js';
import { rythmeDe } from './rythme.js';
import { stopDe, butDe } from './gouts.js';

export function sortiesDe(c, id) {
  const r = rythmeDe(c), b = c.vrai && vite(r.bougie) && !recue(id, r.bougie) ? 'j' : r.bougie; // pas de petites bougies pour lui : un jour ordinaire sert de mesure
  const k = CADENCE[b], brut = k.stop * ordinaire(id, b), pas = [.05, .1, .25, .5, 1, 2].find((x) => brut / x <= 14) || 2, rond = (v) => Math.max(pas, Math.round(v / pas) * pas), stop = Math.min(40, rond(stopDe(c, brut)));
  return { bougie: b, brut, pas, rond, stop, but: Math.min(80, rond(stop * butDe(c, Math.min(2, k.but)))) }; // l'objectif part du stop que l'on lit : « deux fois ce que vous risquez » doit tomber juste
}
