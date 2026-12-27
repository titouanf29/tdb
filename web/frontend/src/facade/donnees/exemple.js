// L'analyse de la visite : les prix sont des exemples, les calculs sont les vrais. Ce module ne se charge jamais chez soi, où l'analyse vient du serveur (analyse.js).
import { actif } from '../mondes.js';
import { bougies, finDe } from '../espace/moteur.js';
import { calculer } from '../espace/dossier.js';
import { noter } from '../espace/note.js';
import { symboleDe } from './symboles.js';

// à quoi chacun se compare, parmi les actifs de la visite ; la note, elle, regarde toujours le marché de l'actif
const face = (a) => (a.monde === 'devises' || a.id === 'spx' || a.id === 'cac' ? null : a.id === 'btc' ? 'spx' : a.monde === 'crypto' ? 'btc' : a.id === 'argent' ? 'or' : a.monde === 'or' ? null : a.monde === 'usa' ? 'spx' : 'cac'), marcheDe = (a) => { const m = { crypto: 'btc', usa: 'spx', europe: 'cac', or: 'spx' }[a.monde]; return m && m !== a.id ? m : null; };
/** Le dossier d'exemple : la même forme que celui du serveur. Ni comptes, ni agenda : ceux-là ne s'inventent pas. */
export function dossierExemple(id) {
  const a = actif(id), S = bougies(id), k = face(a), m = marcheDe(a), enCours = Date.now() < finDe(a, S.t[S.n - 1]), d = calculer(id, a, k && bougies(k), enCours); if (d.force) d.force.repere = { symbol: symboleDe(k), nom: actif(k).n };
  return { symbol: symboleDe(id), nom: a.n, classe: a.classe, monde: a.monde, echelle: 1, ...d, note: noter(S, { prix: a.prix, enCours, repere: m && { S: bougies(m), nom: actif(m).n } }), qualite: null, entreprise: null, rendez_vous: [], attend: [], exemple: true };
}
