// Les actualités en lignes serrées, pour qui trade déjà : l'heure, le titre, le journal, les actifs touchés et leur sens en un signe. Aucune phrase.
import { esc } from './commun.js';
import { actif } from './compte.js';
import { symboleDe } from '../donnees/symboles.js';
import { presseRecue, presseAttendue, lirePresse } from '../donnees/presse.js';
import { actualites, heureDite, jourDit, titreDe } from './actualites.js';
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
// seule : la ligne n'a pas son jour au-dessus d'elle
const ligne = (x, seule, n = 3) => `<li class="fi-l"><time>${heureDite(x, seule)}</time>${lienTitre(x)}<small>${esc(x.source || '')}</small>${actifsDe(x, n)}</li>`;

/* ---------- ce qui manque se dit ---------- */
export const attente = (n = 5) => `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(n)}</div>`;
export const manqueDit = (c, n, dit) => (!c.vrai ? '' : presseAttendue() ? attente(n) : presseRecue().rate ? `<p class="doux pr-rate">${dit || esc(presseRecue().rate)}</p><button type="button" class="lien-simple" data-relire-presse>Réessayer</button>` : '');
/** « Réessayer » : la presse se relit, et f repose ce qui l'attendait. */
export const brancherRelire = (r, f) => r.addEventListener('click', (e) => { const b = e.target.closest('[data-relire-presse]'); if (!b) return; e.stopPropagation(); b.disabled = true; b.textContent = 'Un instant…'; lirePresse(true).then(() => r.isConnected && f()); });

/* ---------- les trois listes : la page, l'accueil, la page d'un actif ---------- */
export function filParJour(l) { let j = ''; return `<section class="carte fi-carte"><ul class="fi${l.some((x) => heureDite(x)) ? '' : ' sans-heure'}">${l.map((x) => { const d = jourDit(x), t = d === j ? '' : `<li class="fi-jour"><h2>${d}</h2></li>`; j = d; return t + ligne(x); }).join('')}</ul></section>`; }
export function filCourt(c, n = 6) { const l = actualites(c).slice(0, n); return l.length ? `<ul class="fi fi-court">${l.map((x) => ligne(x, true, 2)).join('')}</ul>` : manqueDit(c) || '<p class="doux">Rien de neuf sur vos actifs.</p>'; }
export const filDe = (c, a, n = 4) => { const l = actualites(c, a.id).slice(0, n); return l.length ? `<ul class="fi fi-court">${l.map((x) => ligne(x, true, 1)).join('')}</ul>` : ''; };
/** Ce que veulent dire les signes, une fois, sous la liste. */
export const filCle = () => `<span class="fi-cle">${tri(1, true)}${tri(-1, true)} effet lu dans le titre</span><span class="fi-cle">${tri(1)}${tri(-1)} le prix l’a déjà fait</span><span class="fi-cle"><i>?</i> pas confirmé</span><span class="fi-cle"><i>=</i> attendu</span>`;
