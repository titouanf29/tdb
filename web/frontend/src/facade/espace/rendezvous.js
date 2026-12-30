// Le rendez-vous : une question par jour, la même pour tout le monde. On garde le jour et la réponse, rien d'autre ; personne ne compte les jours manqués.
import { actif } from './compte.js';
import { faitDuJour, TOUR } from './journal.js';
import { quantieme } from './heures.js';

const GARDES = 60, ici = () => quantieme(Date.now());
export { faitDuJour };
/** Sa réponse du jour : 1 juste, 0 non ; rien s'il n'a pas répondu. */
export const reponse = (c, jour = ici()) => (c.questions || []).find(([j]) => j === jour)?.[1];
export function noter(c, bon) { const jour = ici(); if (reponse(c, jour) === undefined) c.questions = [...(c.questions || []), [jour, bon ? 1 : 0]].slice(-GARDES); }
/** Le jour où il crée son compte, tant qu'il n'a encore rien fait : on l'accueille. Dès le lendemain, la question du jour l'attend. */
export const premierJour = (c) => !!c.neuf && !c.lues.length && !(c.questions || []).length && (!c.cree || quantieme(Date.parse(String(c.cree).replace(' ', 'T'))) === ici());
/** Trois jours sans répondre, ou plus : Nord est content de le revoir, et ne compte rien. */
export const revenu = (c) => { const q = c.questions || []; return q.length > 0 && ici() - q[q.length - 1][0] > 3; };
/** Le même fait revient après trois semaines : l'a-t-il déjà eu ? */
export const dejaVue = (c) => (c.questions || []).some(([j]) => j < ici() && (ici() - j) % TOUR === 0);
/** Sa semaine, du lundi au dimanche : { jours: [[lettre, nom, fait, aujourd'hui]], n } */
export function semaine(c) {
  const la = ici(), lundi = la - (new Date(la * 864e5).getUTCDay() + 6) % 7, faits = new Set((c.questions || []).map(([j]) => j));
  const jours = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'].map((nom, i) => [nom[0].toUpperCase(), nom, faits.has(lundi + i), lundi + i === la]); return { jours, n: jours.filter((x) => x[2]).length };
}
/** Sept pastilles et une phrase. Rien tant qu'il n'a pas répondu cette semaine. */
export function pastillesDeLaSemaine(c) {
  const { jours, n } = semaine(c); if (!n) return ''; return `<p class="q-semaine"><span aria-hidden="true">${jours.map(([l, , fait, la]) => `<i class="${fait ? 'fait' : ''}${la ? ' ici' : ''}">${l}</i>`).join('')}</span><b>${n} jour${n > 1 ? 's' : ''} cette semaine</b></p>`;
}
/** De quoi parle la question d'aujourd'hui : « Nvidia, 16 avril 2025 ». */
export const nomDuFait = (f) => f.nom || actif(f.id).n;
export const annonce = () => { const f = faitDuJour(); return `${nomDuFait(f)}, ${f.q.charAt(0).toLowerCase()}${f.q.slice(1)}`; };
