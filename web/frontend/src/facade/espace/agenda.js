// L'agenda économique des sept jours à venir : celui du site, lu au plus une fois par demi-heure.
import { appeler } from '../donnees/reseau.js';

const la = { cle: null, lu: 0, l: null, loin: [], rate: false, route: null, fin: null }, demander = (q) => appeler(`/api/macro/agenda?passe=0&${q}`), cleDe = (c, importance) => `${c.id}|${importance}`;
/** Où en est-on ? { l : les annonces à venir, ou null }, { loin : si la semaine est vide, les deux prochaines grandes dates }, { rate : la lecture a échoué }. */
export const agendaDe = (c, importance = 'High') => (la.cle !== cleDe(c, importance) ? { l: null, loin: [], rate: false } : { l: la.l && la.l.filter((x) => Date.parse(x.quand) > Date.now()), loin: la.loin, rate: la.rate });
/** Le relit s'il a vieilli. Rend vrai quand il y a du neuf à montrer. */
export function lireAgenda(c, importance = 'High') {
  const cle = cleDe(c, importance); if (la.cle !== cle) Object.assign(la, { cle, l: null, loin: [], lu: 0, rate: false, route: null }); if (la.l && Date.now() - la.lu < 18e5) return Promise.resolve(false);
  return la.route ||= demander(`jours=7&importance=${importance}`).then(async (r) => { const loin = r.evenements.length ? [] : ((await demander('jours=90&importance=High').catch(() => null))?.evenements || []).slice(0, 2); if (la.cle !== cle) return false; Object.assign(la, { l: r.evenements, loin, lu: Date.now(), rate: false, fin: r.statistiques_jusqu_au || null }); return true; }, () => { if (la.cle !== cle) return false; la.rate = !la.l; return true; }).finally(() => { if (la.cle === cle) la.route = null; });
}
// les grandes dates des trois mois à venir : les réunions des banques centrales y sont déjà
const loin = { l: null, lu: 0, route: null };
export const grandesDates = () => loin.l && loin.l.filter((x) => Date.parse(x.quand) > Date.now());
export const lireGrandesDates = () => (loin.l && Date.now() - loin.lu < 18e5 ? Promise.resolve() : (loin.route ||= demander('jours=90&importance=High').then((r) => { loin.l = r.evenements; loin.lu = Date.now(); }, () => {}).finally(() => { loin.route = null; })));
/** Deux chiffres du même rapport portent le même nom à la même heure : sans les chiffres, une ligne suffit. */
export const unParNom = (l) => l.filter((x, i) => l.findIndex((y) => y.titre === x.titre && y.quand === x.quand) === i);
export const oublierAgenda = () => { la.rate = false; };
/** Le programme est publié le dimanche, jusqu'au samedi. En fin de semaine, une liste vide ne dit rien de la suite : on le dit. */
export const suiteDite = () => { if (!la.fin) return ''; const ici = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }), dans = Math.round((Date.parse(la.fin) - Date.parse(ici)) / 864e5); return dans < 0 ? 'Le programme de la semaine arrive dans la journée.' : dans < 4 ? 'Le programme de la semaine prochaine arrive dimanche.' : ''; };
export const heureDite = (x) => (x.heure === 'journée' ? 'journée' : x.heure.replace(/^0/, '').replace(':', ' h ').replace(/ h 00$/, ' h')), jourDit = (x) => x.jour.charAt(0).toUpperCase() + x.jour.slice(1);
/** Une date lointaine se dit avec son mois : « 27 janv. », ou « Mercredi 27 janvier » en entier. */
export const dateDite = (x, entiere) => new Date(x.quand).toLocaleDateString('fr-FR', { ...(entiere ? { weekday: 'long' } : {}), day: 'numeric', month: entiere ? 'long' : 'short', timeZone: 'Europe/Paris' }).replace(/(^| )1 (?=\D)/, (_, a) => `${a}1er `).replace(/^./, (l) => l.toUpperCase());
