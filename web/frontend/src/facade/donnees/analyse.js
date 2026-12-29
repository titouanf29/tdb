// Le dossier d'analyse d'un actif, tel que le serveur le calcule (GET /api/market/fiche/…). Gardé cinq minutes, comme là-bas ; ses prix sont ramenés à l'unité que la page affiche.
// Dans la visite, le même dossier se calcule ici, sur les prix d'exemple (exemple.js), et la page dit que ce sont des exemples.
import { actif, reel } from '../mondes.js';
import { appeler, Refus } from './reseau.js';
import { symboleDe } from './symboles.js';
import { auPrix } from '../espace/au-prix.js';

const VIE = 3e5, dossiers = new Map(), enVol = new Map();
// au prix affiché en haut de la page, tant que c'est la même séance ; un même prix rend le même objet
const vif = (id, g) => { const a = actif(id), d = g.d; if (!d || !a || a.prix === null || a.ancien || !a.jour || Date.parse(d.jour) !== a.jour) return d; if (g.p !== a.prix) { g.p = a.prix; g.v = auPrix(d, a.prix); } return g.v; };
export const dossierDe = (id) => { const g = dossiers.get(id); return g ? vif(id, g) : null; };
/** Le même, tel que le serveur l'a calculé : il ne change que lorsqu'il est relu. */
export const socleDe = (id) => dossiers.get(id)?.d || null;
export const oublierDossiers = () => { dossiers.clear(); };
// un cours en pence se lit en livres, partout sur la page
function al(id, d) {
  const e = d.echelle || 1; if (e === 1) return d; const p = (o, ...l) => { if (o) for (const k of l) if (typeof o[k] === 'number') o[k] /= e; };
  p(d, 'prix'); p(d.annee, 'haut', 'bas'); d.niveaux.forEach((x) => p(x, 'prix')); for (const t of d.temps) { p(t, 'macd', 'signal', 'atr'); for (const k in t.moyennes) p(t.moyennes[k], 'prix'); } return d;
}
/** Le dossier, ou null si cet actif n'en a pas (trop peu de cours). Une panne se lève : la page la dit, et propose de recommencer. */
export async function lireDossier(id, ms = VIE) {
  const g = dossiers.get(id); if (g && Date.now() - g.lu < ms) return vif(id, g); if (enVol.has(id)) return enVol.get(id);
  if (!reel.oui) { const { dossierExemple } = await import('./exemple.js'), d = dossierExemple(id); dossiers.set(id, { d, lu: Date.now() }); return d; }
  const p = appeler('/api/market/fiche/' + encodeURIComponent(symboleDe(id))).then((d) => { const x = al(id, d); if (actif(id)) dossiers.set(id, { d: x, lu: x.attend.length ? Date.now() - VIE : Date.now() }); return dossierDe(id) || x; }, (e) => { if (e instanceof Refus && e.statut === 404) { dossiers.set(id, { d: null, lu: Date.now() }); return null; } throw e; }).finally(() => enVol.delete(id));
  enVol.set(id, p); return p;
}
