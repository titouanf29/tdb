// Les actualités en lignes serrées, pour qui trade déjà : l'heure, le titre, le journal, les actifs touchés et leur sens en un signe. Aucune phrase.
import { $, esc } from './commun.js';
import { actif } from './compte.js';
import { symboleDe } from '../donnees/symboles.js';
import { presseRecue, presseAttendue, lirePresse } from '../donnees/presse.js';
import { actualites, rechercheDe, heureDite, jourDit, titreDe, enAnglais } from './actualites.js';
import { fait } from './lecteur.js';

const tri = (d, plein) => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${d > 0 ? 'M6 1.6L11 10.4H1z' : 'M6 10.4L1 1.6h10z'}"${plein ? '' : ' class="creux"'}/></svg>`;
/** Le sens d'une nouvelle pour un actif : [signe, en toutes lettres, couleur]. Creux : le prix l'a déjà fait. */
export function sens(l, id) {
  const s = l.touche[id]?.[0] || 0; if (l.ecarte || l.inconnu || l.cite) return ['', 'cité', '']; if (fait(l, id)) return [tri(s), s > 0 ? 'a déjà monté' : 'a déjà baissé', s > 0 ? 'plus' : 'moins']; if (l.contredit || l.doute) return ['?', 'pas confirmé', '']; if (l.prevu && !l.surprise) return ['=', 'attendu', ''];
  if (!s) return ['', 'effet inconnu', '']; return [tri(s, true), s > 0 ? 'plutôt favorable' : 'plutôt défavorable', s > 0 ? 'plus' : 'moins'];
}
// une paire se note comme sur les écrans de change : EUR/USD
const court = (a) => { const s = symboleDe(a.id), p = /^([A-Z]{3})([A-Z]{3})=X$/.exec(s); return p ? `${p[1]}/${p[2]}` : a.classe === 'action' || a.classe === 'fonds' ? s.split('.')[0] : a.classe === 'crypto' ? s.split('-')[0] : a.n; };
const actifsDe = (x, n) => { const l = x.ids.slice(0, n); return `<span class="fi-as">${l.map((id) => { const a = actif(id), [g, dit, k] = sens(x.l, id); return `<button type="button" class="fi-a ${k}" data-vers="actif/${esc(id)}" title="${esc(a.n)} : ${dit}" aria-label="${esc(a.n)} : ${dit}"><i aria-hidden="true">${g}</i>${esc(court(a))}</button>`; }).join('')}${x.ids.length > l.length ? `<small>+${x.ids.length - l.length}</small>` : ''}</span>`; };
export const lienTitre = (x) => (x.lien ? `<a href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">${esc(titreDe(x))}<span class="invisible"> (${esc(x.source)}, nouvel onglet)</span></a>` : `<b>${esc(titreDe(x))}</b>`);
// le journal, sa langue quand ce n'est pas le français, et la petite flèche qui sort du site
const dOu = (x) => `<small>${esc(x.source || '')}${enAnglais(x) ? ' <abbr title="en anglais">EN</abbr>' : ''}${x.lien ? '<svg class="fi-sort" viewBox="0 0 12 12" aria-hidden="true"><path d="M3 9L9 3M4.6 3H9v4.4"/></svg>' : ''}</small>`;
// seule : la ligne n'a pas son jour au-dessus d'elle
const ligne = (x, seule, n = 3) => `<li class="fi-l"><time>${heureDite(x, seule)}</time>${lienTitre(x)}${dOu(x)}${actifsDe(x, n)}</li>`;

/* ---------- ce qui manque se dit ---------- */
export const attente = (n = 5) => `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(n)}</div>`;
/** La liste est vide : on cherche encore, ou la lecture a échoué. Rend '' quand il n'y a vraiment rien de neuf. quoi : '' pour ses actifs, 'tout', ou un seul. */
export function manqueDit(c, n, quoi = '') {
  if (!c.vrai) return ''; const ou = rechercheDe(c, quoi), { rate } = presseRecue(); if (presseAttendue() || (!rate && !ou)) return attente(n);
  return rate || ou === 'rate' ? `<p class="doux pr-rate">${rate ? esc(rate) : 'Ces nouvelles ne sont pas arrivées.'}</p><button type="button" class="lien-simple" data-relire-presse>Réessayer</button>` : '';
}
/** « Réessayer » : la presse se relit, et f repose ce qui l'attendait. Au clavier, on ne perd pas sa place. */
export const brancherRelire = (r, f) => r.addEventListener('click', (e) => { const b = e.target.closest('[data-relire-presse]'); if (!b) return; e.stopPropagation(); b.disabled = true; b.textContent = 'Un instant…'; lirePresse(true).then(() => r.isConnected && f()).then(() => { if (r.isConnected && document.activeElement === document.body) ($('[data-relire-presse]', r) || $('[data-lire]', r))?.focus({ preventScroll: true }); }); });

/* ---------- les trois listes : la page, l'accueil, la page d'un actif ---------- */
export function filParJour(l) { let j = ''; return `<section class="carte fi-carte"><ul class="fi${l.some((x) => heureDite(x)) ? '' : ' sans-heure'}">${l.map((x) => { const d = jourDit(x), t = d === j ? '' : `<li class="fi-jour"><h2>${d}</h2></li>`; j = d; return t + ligne(x); }).join('')}</ul></section>${filCle(l)}`; }
export function filCourt(c, n = 6) { const l = actualites(c).slice(0, n); return l.length ? `<ul class="fi fi-court">${l.map((x) => ligne(x, true, 2)).join('')}</ul>` : manqueDit(c) || '<p class="doux">Rien de neuf sur vos actifs.</p>'; }
export const filDe = (c, a, n = 4) => { const l = actualites(c, a.id).slice(0, n); return l.length ? `<ul class="fi fi-court">${l.map((x) => ligne(x, true, 1)).join('')}</ul>` : ''; };
/** Ce que veulent dire les signes, une fois, sous la liste : seulement ceux que l'on y voit. */
function filCle(l) {
  const S = new Set(l.flatMap((x) => x.ids.slice(0, 3).map((id) => { const [g, dit] = sens(x.l, id); return !g ? '' : g === '?' || g === '=' ? g : /déjà/.test(dit) ? 'fait' : 'effet'; }))), un = (k, g, dit) => (S.has(k) ? `<span class="fi-cle">${g} ${dit}</span>` : '');
  const h = un('effet', tri(1, true) + tri(-1, true), 'effet lu dans le titre') + un('fait', tri(1) + tri(-1), 'le prix l’a déjà fait') + un('?', '<i>?</i>', 'pas confirmé') + un('=', '<i>=</i>', 'attendu'); return h && `<p class="fi-cles">${h}</p>`;
}
