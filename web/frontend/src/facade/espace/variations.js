// « Plus fortes variations » : ce qui a le plus monté et le plus baissé, sur la séance, une semaine, un mois ou un an. Le même bloc à l'accueil et dans Marchés, pour qui trade déjà.
// Chez soi, le serveur classe tout le marché ; dans la visite, ou tant qu'il n'a rien à dire, ce sont les actifs les plus connus.
import { $, $$, esc, poser, calme } from './commun.js';
import { prixDe, varDe, MONDES } from '../mondes.js';
import { bougeDe, classe, lireBouge, prixIci, seanceDe } from '../donnees/tableau.js';
import { actif, pct, teint } from './compte.js';
import { duJourMeme, nomDuJour } from './heures.js';

const DUREES = [['jour', 'Jour'], ['p5', '1 semaine'], ['p21', '1 mois'], ['an', '1 an']], DEMANDES = 12, MONTRES = 8;
let sur = 'jour'; // la durée regardée : la même d'une page à l'autre, tant que l'on reste sur le site
/** Les actifs les plus connus de ces marchés. */
export const connusDe = (mondes) => [...new Set(MONDES.filter((m) => mondes.includes(m.id)).flatMap((m) => m.actifs))];
/** Le serveur a-t-il de quoi remplir la liste ? */
export const variationsSues = (c, mondes) => { const b = c.vrai ? bougeDe(mondes, DEMANDES, sur) : null; return b && b.hausses.length + b.baisses.length ? b : null; };

// mes(id) : ce que dit un an de journées, pour les actifs que le serveur n'a pas classés (poste.js)
const de = (x, mes) => (sur === 'jour' ? classe(x.a, x.l).jour : x.l ? x.l[sur] : mes(x.a.id)?.[sur]) ?? null;
function classer(c, { mondes, mes }) {
  const b = variationsSues(c, mondes), l = (b ? [...b.hausses, ...b.baisses] : connusDe(mondes).map((id) => ({ a: actif(id) }))).map((x) => ({ ...x, v: de(x, mes) })).filter((x) => x.v !== null), cote = (s) => l.filter((x) => s * x.v > 0).sort((x, y) => s * (y.v - x.v)).slice(0, MONTRES);
  return { hausses: cote(1), baisses: cote(-1), attend: c.vrai && !bougeDe(mondes, DEMANDES, sur) };
}
const jourDe = (x) => (sur !== 'jour' ? '' : x.l ? seanceDe(x.l) : duJourMeme(x.a) ? '' : nomDuJour(x.a));
// les barres ont toutes la même échelle : la plus longue est la plus forte des deux côtés
const ligne = (x, max, commun) => { const q = commun ? '' : jourDe(x), id = esc(x.a.id), vif = sur === 'jour', le = vif && x.l?.seance ? ` data-le="${x.l.seance}"` : ''; return `<li style="--p:${(Math.abs(x.v) / max).toFixed(3)}"><button type="button" data-vers="actif/${id}"><b><span>${esc(x.a.n)}</span>${q ? ` <small>${q.slice(0, 3)}.</small>` : ''}</b><span data-px="${id}"${le}>${prixDe(x.a, vif ? classe(x.a, x.l).prix : prixIci(x.a, x.l))}</span><span class="signee ${teint(x.v)}"${vif ? ` data-vr="${id}"${le}` : ''}>${vif ? varDe(x.v) : pct(x.v, 1)}</span></button></li>`; };
function listes(c, o) {
  const r = classer(c, o), l = [...r.hausses, ...r.baisses], h = o.h === 'h2' ? 'h3' : 'h4'; if (!l.length) return r.attend ? '<div class="att-lignes" role="status"><span class="invisible">Un instant…</span><i></i><i></i><i></i><i></i></div>' : '<p class="doux">Pas encore de chiffres sur cette durée.</p>';
  const j = new Set(l.map(jourDe)), commun = j.size === 1 ? [...j][0] : '', max = Math.max(...l.map((x) => Math.abs(x.v))), un = (nom, k, t) => `<div class="pv-cote ${k}"><${h}>${nom}</${h}><ul>${t.map((x) => ligne(x, max, j.size === 1)).join('') || '<li class="doux">Aucune</li>'}</ul></div>`;
  return `${commun ? `<p class="pv-quand">Séance de ${commun}</p>` : ''}<div class="pv-listes">${un('Hausses', 'haut', r.hausses)}${un('Baisses', 'bas', r.baisses)}</div>`;
}

/** Le bloc entier. o : { mondes, mes, h : le niveau du titre }. */
export const variations = (c, o) => `<div class="tete-bloc pv-tete"><${o.h || 'h3'}>Plus fortes variations</${o.h || 'h3'}><div class="t-choix pv-durees" role="group" aria-label="Sur combien de temps ?">${DUREES.map(([k, t]) => `<button type="button" data-sur="${k}" aria-pressed="${k === sur}">${t}</button>`).join('')}</div></div><div class="pv-zone" aria-live="polite">${listes(c, o)}</div>`;

/** Le bloc posé dans r prend vie. quoi() rend le même o que ci-dessus. Rend { redire, demander }. */
export function monterVariations(r, ctx, quoi) {
  const c = ctx.c, zone = () => $('.pv-zone', r); let vu = null;
  const redire = () => { const z = zone(); if (z && r.isConnected && !z.contains(document.activeElement)) poser(z, listes(c, quoi())); };
  const demander = () => { if (!c.vrai || !zone()) return; const { mondes } = quoi(), k = sur; lireBouge(mondes, DEMANDES, k).then((b) => { if (!r.isConnected || k !== sur || b === vu) return; vu = b; redire(); ctx.surveiller(); }, () => { if (r.isConnected && k === sur && $('.att-lignes', r)) poser(zone(), '<p class="doux">Les chiffres ne sont pas arrivés.</p>'); }); };
  r.addEventListener('click', (e) => {
    const b = e.target.closest('[data-sur]'); if (!b || b.dataset.sur === sur) return; sur = b.dataset.sur; vu = null; for (const x of $$('[data-sur]', r)) x.setAttribute('aria-pressed', x === b); redire(); demander();
    if (!calme.matches) zone().animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
  });
  // un prix plus frais a retourné l'une de ces lignes, ou l'a fait passer devant une autre : la liste est à refaire. Sous une souris, l'ordre attend : on ne déplace pas ce que l'on va toucher
  const taille = (x) => parseFloat(x.textContent.replace(/[^\d,]/g, '').replace(',', '.')), retournee = () => sur === 'jour' && $$('.pv-cote', r).some((d) => { const l = $$('.signee', d); return l.some((x) => x.textContent[0] !== (d.classList.contains('haut') ? '+' : '−')) || (!d.matches(':hover') && l.some((x, i) => i && taille(x) > taille(l[i - 1]))); });
  demander(); if (c.vrai) ctx.auCours((ids) => { if (!zone()) return; const { mondes } = quoi(); if (retournee() || (sur === 'jour' && !variationsSues(c, mondes) && connusDe(mondes).some((id) => ids.has(id)))) redire(); demander(); });
  return { redire, demander };
}
