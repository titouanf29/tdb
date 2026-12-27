// L'analyse de la visite : les prix sont des exemples, les calculs sont les vrais. Ce module ne se charge jamais chez soi, où l'analyse vient du serveur (analyse.js).
import { actif } from '../mondes.js';
import { bougies, finDe } from '../espace/moteur.js';
import { calculer } from '../espace/dossier.js';
import { symboleDe } from './symboles.js';
import { face } from './signes.js';

/** Le dossier d'exemple : la même forme que celui du serveur. Ni comptes, ni agenda : ceux-là ne s'inventent pas. */
export function dossierExemple(id) {
  const a = actif(id), S = bougies(id), k = face(a), enCours = Date.now() < finDe(a, S.t[S.n - 1]), d = calculer(id, a, k && bougies(k), enCours); if (d.force) d.force.repere = { symbol: symboleDe(k), nom: actif(k).n };
  return { symbol: symboleDe(id), nom: a.n, classe: a.classe, monde: a.monde, echelle: 1, ...d, qualite: null, entreprise: null, rendez_vous: [], attend: [], exemple: true };
}
