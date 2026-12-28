// « Au plus tard à 19 h » : une position prise depuis le scanner, pour une journée, ne passe pas la nuit. Elle se referme à la fin des heures choisies, ou quand sa Bourse ferme si c'est avant ; le stop et l'objectif passent d'abord.
// Chaque achat garde son heure : ce que l'on tenait déjà sur le même actif ne bouge pas. Chez soi, c'est le serveur qui referme ; dans la visite, la page (compte.js).
import { $, poser } from './commun.js';
import { icone } from '../cases.js';
import { actif, heureParis } from '../mondes.js';
import { placesDe } from '../../lib/seances.ts';
import { symboleDe } from '../donnees/symboles.js';
import { mettreHeure } from '../donnees/actes.js';
import { euros, laLigne, sensDe, signe } from './compte.js';
import { h, jourVu } from './heures.js';
import { laFin, part } from './plage.js';
import { SansCours, ordinaire } from './moteur.js';
import { epure } from './simple.js';
import { motsDe } from './decouvert.js';

const horloge = (t) => { const x = heureParis(t); return x ? h(x) : 'minuit'; };
/** Un instant à venir, comme on le dit : « à 19 h », « demain à 17 h 30 », « à minuit ». */
export function aQuand(t, la = Date.now()) { const j = jourVu(t - 6e4, la); return `${j === 'aujourd’hui' ? '' : `${j} `}à\u00a0${horloge(t)}`; }
/** Le même instant, une fois passé : seule l'heure compte encore. */
export const aLHeure = (t) => `à\u00a0${horloge(t)}`;

/* ---------- dans l'ordre que l'on prépare ---------- */
/** L'heure de fin d'un ordre. plage : les heures du scanner ([8, 19]) ; sans elles, l'ordre n'en parle pas. */
export function finDe(a, plage) {
  const p = placesDe(symboleDe(a.id)), F = {
    f: null, oui: true, lire() { F.f = plage ? laFin(p, plage) : null; return F; },
    /** De combien ce prix bouge d'ordinaire d'ici là, en % : une fois sur deux, moins. 0 : on ne sait pas. Le stop et l'objectif proposés en partent (depart.js). */
    get bouge() { if (!F.f) return 0; try { return ordinaire(a.id, 'j') * part(a.monde, p, F.f.J); } catch (e) { if (!(e instanceof SansCours)) throw e; return 0; } },
    /** L'instant à envoyer, ou null. Il se relit quand il vient de passer pendant que l'on réfléchissait. */
    get t() { if (F.f && F.f.t - Date.now() < 3e4) F.lire(); return F.oui && F.f ? F.f.t : null; },
    /** Refermé le jour même : la taxe d'un achat est rendue. */
    get jour() { return F.t !== null && F.f.k === 0; }, get plage() { return F.oui ? plage : null; },
  }; return F.lire();
}
const mots = (c, a, F, sens) => `<b>${epure(c) ? `Nord ${motsDe(sens).nord}` : 'Refermer'} au plus tard ${aQuand(F.f.t)}</b>${F.f.tot ? `<small>C’est l’heure où ${a.monde === 'or' || a.monde === 'devises' ? 'son marché' : 'sa Bourse'} ferme.</small>` : ''}`;
export const caseFin = (c, a, F, sens) => (F.f ? `<label class="bascule t-fin"><input type="checkbox" role="switch" data-fin${F.oui ? ' checked' : ''}><i></i><span>${mots(c, a, F, sens)}</span></label>` : '');
/** Les mots suivent le côté, et l'heure quand elle est passée. */
export function accorderFin(el, c, a, F, sens) { const s = $('.t-fin span', el); if (!s || !F.f) return; const m = mots(c, a, F, sens); if (s.dit !== m) { s.dit = m; poser(s, m); } }

/* ---------- sous une ligne que l'on tient ---------- */
/** « fin à 19 h » : dans une liste, à la place du stop. */
export const finCourte = (p) => (p.fin > Date.now() ? `fin ${aQuand(p.fin)}` : 'se referme');
/** Quand elle se referme toute seule, et le bouton qui l'enlève. Une partie de la ligne, parfois : chaque achat garde son heure. */
export function ligneFin(c, p) {
  if (!p.fin) return ''; const tout = !(p.miseFin < p.mise - .005), { nord } = motsDe(sensDe(p)), q = p.fin > Date.now() ? aQuand(p.fin) : '';
  const dit = !q ? `${tout ? 'L’heure est passée' : `L’heure est passée pour ${euros(p.miseFin)}`} : ${tout ? 'elle se referme' : 'ils se referment'} au prochain prix.` : epure(c) ? `Au plus tard, Nord ${nord} ${tout ? '' : `${euros(p.miseFin)} `}${q}.` : `${tout ? 'Se referme' : `${euros(p.miseFin)} se referment`} ${q} au plus tard.`;
  return `<div class="tenue-fin">${icone('sablier')}<p>${dit}</p><button type="button" class="lien-simple" data-sans-fin data-sens="${sensDe(p)}" aria-label="Enlever l’heure de fin">Enlever</button></div>`;
}
/** La position reste ouverte après l'heure : son stop et son objectif, eux, ne changent pas. Un geste de trop se rattrape, quand toute la ligne avait la même heure. */
export async function enleverFin(ctx, id, sens) {
  const c = ctx.c, a = actif(id), avant = laLigne(c, id, sens); if (!avant?.fin) return; const t = avant.fin, tout = !(avant.miseFin < avant.mise - .005);
  const passer = async (fin) => { const r = await mettreHeure(c, id, sens, fin); if (!r.ok) { ctx.dire(r.motif); ctx.humeur('peine', 1, 1.8); return false; } ctx.garder(); ctx.rafraichir(); return true; };
  if (!await passer(null)) return; const p = laLigne(c, id, sens); ctx.dire(`${a.n} : plus d’heure de fin.${p && !p.stop && !p.but ? ` C’est vous qui ${motsDe(sens).verbe}.` : ''}`, tout && t > Date.now() + 6e4 ? ['Annuler', async () => { if (laLigne(c, id, sens) && await passer(t)) ctx.dire(`${a.n} : fermeture ${aQuand(t)} au plus tard.`); }] : undefined);
}

/* ---------- ce qui se referme tout seul ---------- */
/** Celles qui ont une heure de fin, la plus proche d'abord : « Ethereum se referme à 19 h au plus tard, Or demain à 19 h. » Aucune : ''. */
export function direFins(c) { const l = c.positions.filter((p) => p.fin > Date.now()).sort((x, y) => x.fin - y.fin).slice(0, 3); return l.length ? `${l.map((p, i) => `${actif(p.id).n} ${i ? '' : 'se referme '}${aQuand(p.fin)}${i ? '' : ' au plus tard'}`).join(', ')}.` : ''; }
/** Une position qui s'est refermée sans que l'on touche à rien, et pourquoi. f : { id, nom, raison, sens, gain, fin }. */
export function direFermee(f) {
  const n = actif(f.id)?.n || f.nom, g = signe(f.gain), decouvert = f.sens === 'SHORT';
  return f.raison === 'objectif' ? `${n} a touché votre objectif : ${g}.` : f.raison === 'heure' && f.fin ? `${n} : position refermée ${aLHeure(Date.parse(f.fin) || f.fin)}, comme prévu. ${g}.` : f.raison === 'stop' ? `Votre stop a ${decouvert ? 'racheté' : 'vendu'} ${n} : ${g}. Il a fait son travail.` : f.raison === 'liquidation' && decouvert ? `${n} a doublé depuis votre vente à découvert : elle s’est refermée, ${g}.` : `${n} s’est fermé tout seul : ${g}.`;
}
/** La dernière, chez soi comme dans la visite ; undefined s'il n'y en a pas. */
export const derniereSeule = (c) => (c.fermees || []).find((f) => f.raison && f.raison !== 'vous') || c.finie;
