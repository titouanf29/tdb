// L'agenda économique des sept jours à venir : celui du site, lu au plus une fois par demi-heure.
import { appeler } from '../donnees/reseau.js';

const la = { cle: null, lu: 0, l: null, rate: false, route: null, fin: null }, cleDe = (c, importance) => `${c.id}|${importance}`;
/** Où en est-on ? { l : les annonces à venir, ou null } et { rate : la lecture a échoué }. */
export const agendaDe = (c, importance = 'High') => (la.cle !== cleDe(c, importance) ? { l: null, rate: false } : { l: la.l && la.l.filter((x) => Date.parse(x.quand) > Date.now()), rate: la.rate });
/** Le relit s'il a vieilli. Rend vrai quand il y a du neuf à montrer. */
export function lireAgenda(c, importance = 'High') {
  const cle = cleDe(c, importance); if (la.cle !== cle) Object.assign(la, { cle, l: null, lu: 0, rate: false, route: null }); if (la.l && Date.now() - la.lu < 18e5) return Promise.resolve(false);
  return la.route ||= appeler(`/api/macro/agenda?jours=7&passe=0&importance=${importance}`).then((r) => { if (la.cle !== cle) return false; Object.assign(la, { l: r.evenements, lu: Date.now(), rate: false, fin: r.statistiques_jusqu_au || null }); return true; }, () => { if (la.cle !== cle) return false; la.rate = !la.l; return true; }).finally(() => { if (la.cle === cle) la.route = null; });
}
export const oublierAgenda = () => { la.rate = false; };
/** Le programme est publié le dimanche, jusqu'au samedi. En fin de semaine, une liste vide ne dit rien de la suite : on le dit. */
export const suiteDite = () => { if (!la.fin) return ''; const ici = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), dans = Math.round((Date.parse(la.fin) - Date.parse(ici)) / 864e5); return dans < 0 ? 'Le programme de la semaine arrive dans la journée.' : dans < 4 ? 'Le programme de la semaine prochaine arrive dimanche.' : ''; };
export const heureDite = (x) => (x.heure === 'journée' ? 'journée' : x.heure.replace(/^0/, '').replace(':', ' h ')), jourDit = (x) => x.jour.charAt(0).toUpperCase() + x.jour.slice(1);
