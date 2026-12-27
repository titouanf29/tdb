// Le score d'un actif, le même partout. Chez soi : celui de son dossier s'il est lu, sinon celui du tableau, sinon celui que l'on a demandé au serveur pour une liste. Dans la visite : calculé ici, sur les prix d'exemple.
import { actif, reel } from '../mondes.js';
import { bougies, finDe, SansCours } from '../espace/moteur.js';
import { lireBougies } from '../espace/signes.js';
import { scoreDe } from '../espace/score-dit.js';
import { dossierDe } from './analyse.js';
import { rangDe } from './tableau.js';
import { appeler } from './reseau.js';
import { symboleDe, idDe } from './symboles.js';

const VIE = 3e5, lus = new Map(), exemples = new Map();
/** Dans la visite : à quoi chacun se compare, parmi les actifs d'exemple. Chez soi, le serveur a sa propre table. */
export const face = (a) => (a.monde === 'devises' || a.id === 'spx' || a.id === 'cac' ? null : a.id === 'btc' ? 'spx' : a.monde === 'crypto' ? 'btc' : a.id === 'argent' ? 'or' : a.monde === 'or' ? null : a.monde === 'usa' ? 'spx' : 'cac');
/** Combien de ces bougies sont finies : la dernière ne compte pas tant que la séance est ouverte. */
export const finies = (a, S) => S.n - (Date.now() < finDe(a, S.t[S.n - 1]) ? 1 : 0);
function exemple(id) {
  const g = exemples.get(id); if (g) return g; const a = actif(id); let s = null;
  try { const S = bougies(id), k = face(a), d = lireBougies(S, { monde: a.monde, classe: a.classe, autre: k && bougies(k), finies: finies(a, S) }); s = d && scoreDe(d.signes); } catch (e) { if (!(e instanceof SansCours)) throw e; }
  exemples.set(id, s); return s;
}
/** Le score à montrer, tel que scoreDe le rend, ou null : pas encore lu, ou trop peu de signes. */
export function scoreIci(id) {
  if (!reel.oui) return exemple(id); const d = dossierDe(id); if (d?.score) return scoreDe(d.score.signes);
  const a = actif(id), g = lus.get(id); return scoreDe(g?.s || (a && rangDe(a)?.signes) || null);
}
export const oublierScores = () => { lus.clear(); };
/** Demande ce qui manque pour une liste, d'un seul coup. Rend vrai si quelque chose est arrivé. Une panne ne casse rien : la liste se montre sans score. */
export async function lireScores(ids) {
  if (!reel.oui) return false; const t = Date.now(), manque = [...new Set(ids)].filter((id) => { const g = lus.get(id); return !(g && t - g.lu < VIE) && !dossierDe(id)?.score && actif(id) && !rangDe(actif(id))?.signes; }); if (!manque.length) return false;
  let neuf = false;
  for (let i = 0; i < manque.length; i += 40) {
    const l = manque.slice(i, i + 40); for (const id of l) lus.set(id, { s: lus.get(id)?.s || null, lu: t });
    try { const r = await appeler('/api/market/signes?s=' + l.map((id) => encodeURIComponent(symboleDe(id))).join(',')); for (const [sym, s] of Object.entries(r.signes || {})) { lus.set(idDe(sym), { s, lu: t }); neuf = true; } } catch { for (const id of l) lus.delete(id); }
  }
  return neuf;
}
