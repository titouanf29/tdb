// Les époques de « Remonter le temps » : l'invitation du jour, une partie laissée en route, les années qui défilent. À part du jeu (temps.js), pour que l'accueil en parle sans le charger.
import { $$, calme } from './commun.js';
import { actif, euros, nb } from './compte.js';
import { PASSES } from './passe.js';
import { seule, chezSoi } from '../adresses.js';

const JOUR = 864e5;
export const MARCHES = ['or', 'btc', 'cac', 'aapl', 'eurusd'], PREMIER = { crypto: 'btc', europe: 'cac', usa: 'aapl', or: 'or', devises: 'eurusd' };
// de quoi parler de chacun : dans une phrase, au début d'une phrase, et ce que vaut un morceau
export const DIT = { or: ['l’or', 'L’once d’or', ' $'], btc: ['le bitcoin', 'Un bitcoin', ' $'], cac: ['le CAC 40', 'Le CAC 40', ' pts'], aapl: ['Apple', 'Une action Apple', ' $'], eurusd: ['l’euro', 'Un euro', ' $'] };
export const utc = (t, o) => new Date(t).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o }).replace(/^1 /, '1er '), leJour = (t) => utc(t, { day: 'numeric', month: 'long', year: 'numeric' }), leMois = (t) => utc(t, { month: 'long', year: 'numeric' }), lAn = (t) => new Date(t).getUTCFullYear();
export const ouAller = (c, id) => (PASSES[id] || id === 'mystere' ? id : PREMIER[actif(id)?.monde || c.ici]);
// l'époque du jour : la même pour tout le monde, et une autre demain
const EPOQUES = [['or', 2011], ['btc', 2017], ['cac', 2008], ['aapl', 2013], ['or', 2020], ['eurusd', 2014], ['btc', 2021], ['cac', 2020], ['aapl', 2007], ['or', 2008], ['eurusd', 2022], ['btc', 2018], ['cac', 2016], ['or', 2013], ['aapl', 2019], ['btc', 2016], ['or', 2025], ['cac', 2011], ['eurusd', 2008], ['btc', 2024], ['aapl', 2022]];
// en visite, on a touché une époque avant de créer son compte : une fois chez soi, c'est elle que l'on propose
const VOULUE = 'captentdb-epoque', retenue = () => { if (seule || !chezSoi()) return null; try { const [id, an] = (sessionStorage.getItem(VOULUE) || '').split('/'); return DEBUTS[id]?.[an] ? [id, +an] : null; } catch { return null; } }; export const retenir = (id, an) => { try { if (id) sessionStorage.setItem(VOULUE, `${id}/${an}`); else sessionStorage.removeItem(VOULUE); } catch { /* tant pis */ } };
export const epoqueDuJour = () => retenue() || EPOQUES[Math.floor(Date.now() / JOUR) % EPOQUES.length];
export const nomDe = (id) => DIT[id][0];
// Le premier jour de bourse de chaque époque, et son vrai cours ce soir-là. De quoi en parler ailleurs sans charger tous les prix.
export const DEBUTS = { or: { 2008: [2, 857], 2011: [3, 1422.6], 2013: [2, 1687.9], 2020: [2, 1524.5], 2025: [2, 2669] }, btc: { 2016: [1, 434.3], 2017: [1, 998.3], 2018: [1, 13657], 2021: [1, 29374], 2024: [1, 44167] }, cac: { 2008: [2, 5550.4], 2011: [3, 3900.9], 2016: [4, 4522.5], 2020: [2, 6041.5] }, aapl: { 2007: [3, 2.993], 2013: [2, 19.608], 2019: [2, 39.48], 2022: [3, 182.01] }, eurusd: { 2008: [2, 1.4688], 2014: [2, 1.3658], 2022: [3, 1.1355] } };
export const inviter = ([id, an]) => { const [j, v] = DEBUTS[id][an]; return { id, an, jour: `${j === 1 ? '1er' : j} janvier ${an}`, dit: `${DIT[id][1]} vaut`, prix: `${nb(v, PASSES[id].dec())}${id === 'cac' ? ' points' : ' $'}`, note: id === 'aapl' ? 'Prix corrigé des divisions d’actions.' : '' }; };
export const invitation = () => inviter(epoqueDuJour());
// pour un marché précis : l'une de ses époques, qui change d'un jour à l'autre ; rien pour ceux dont on n'a pas les vrais prix
export const invitationDe = (id) => { const l = EPOQUES.filter(([x]) => x === id); return l.length ? inviter(l[Math.floor(Date.now() / JOUR) % l.length]) : null; };

// une partie laissée en route : de quoi la proposer ailleurs. D'un marché mystère, on ne dit ni le nom, ni la date
export const laissee = (c) => { const x = c.temps?.cours; return x && x.p > 0 && Number.isFinite(x.moi) ? { id: x.id, mystere: !!x.x, de: x.de, jour: x.jour, an: lAn(x.jour), nom: x.x ? 'un marché mystère' : DIT[x.id][0], quand: x.x ? '' : `le ${leJour(x.jour)}`, moi: euros(x.moi, 0), elle: !!x.regle, vers: x.x ? 'temps/mystere/suite/reprendre' : `temps/${x.id}/${lAn(x.de)}/reprendre` } : null; };

/* ---------- les années qui défilent, derrière la courbe ---------- */
const roue = '<span class="tp-roue"><i>' + '01234567890'.split('').map((x) => `<b>${x}</b>`).join('') + '</i></span>';
export function compteur(el) {
  el.innerHTML = roue.repeat(4); const R = $$('.tp-roue i', el); let ici = 0, vers = 0, va = 0; const mettre = (y) => { let porte = y % 1; for (let k = 3; k >= 0; k--) { const d = Math.floor(y / 10 ** (3 - k) + 1e-9) % 10; R[k].style.transform = `translateY(${(-(d + porte) / 11 * 100).toFixed(2)}%)`; porte = d === 9 ? porte : 0; } };
  const pas = () => { const e = vers - ici; if (Math.abs(e) < .004) { ici = vers; va = 0; mettre(ici); return; } ici += e * .16; mettre(ici); va = requestAnimationFrame(pas); };
  return { aller(y, net) { vers = y; if (net || calme.matches) { ici = y; mettre(y); return; } if (!va) va = requestAnimationFrame(pas); }, fermer: () => cancelAnimationFrame(va) };
}
