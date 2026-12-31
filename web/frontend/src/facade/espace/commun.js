// Petits outils partagés par tous les écrans de l'espace.
import { typo } from '../nord.js';
export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const calme = matchMedia('(prefers-reduced-motion: reduce)'), survol = matchMedia('(hover:hover) and (pointer:fine)');
export const borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), attendre = (ms) => new Promise((r) => setTimeout(r, ms));
/** Faire f dans ms millisecondes, et sous les yeux : une page cachée attend qu'on y revienne. Rend de quoi annuler. */
export function plusTard(f, ms) { const fil = new AbortController(), h = setTimeout(() => { if (document.hidden) document.addEventListener('visibilitychange', () => f(), { once: true, signal: fil.signal }); else f(); }, ms); return () => { clearTimeout(h); fil.abort(); }; }
export const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
/** Un nom dans une colonne étroite : « TotalEnergies » peut passer à la ligne entre ses deux mots. */
export const coupable = (n) => esc(n).replace(/\/(?=\S)/g, '/<wbr>').replace(/([a-zà-ÿ]{4,})(?=[A-ZÀ-Ý][a-zà-ÿ]{4,}|electronics)/g, '$1<wbr>')
  // les mots de douze lettres et plus de notre catalogue ont leur trait d'union de réserve, qui ne paraît qu'au bout d'une ligne trop courte
  .replace(/\b(Pharma|Communi|Infra|Semi|Enter|Inter|Constel|Techno|Health|Labora|Life|Thera|Schlum|Consoli|Construc|Decentra)(?=[a-z]{4,})/g, '$1\u00ad');
// le nom d'une fiche : son plus long mot, mesuré à peu près (en corps de lettre), choisit une taille qui le garde entier à côté des boutons (--n, lu par .x-tete h1)
const large = (l) => (/[\u00ad\u2060]/.test(l) ? 0 : /\s/.test(l) ? .26 : /[mwMW@&œæ]/.test(l) ? .93 : /[iljtfrI1'’.,-]/.test(l) ? .39 : /[A-ZÀ-Ý0-9]/.test(l) ? .74 : .57), corps = (m) => [...m].reduce((s, l) => s + large(l), 0), tel = (n) => coupable(n).replace(/&\w+;/g, '&');
export const plusLong = (n) => Math.max(2, ...tel(n).split(/<wbr>|\s|(?<=-)/).map(corps));
// et trois lignes au plus : un nom de fonds (« BNP Paribas Easy S&P 500 ETF ») s'écrit à peine plus petit. 4,8 : la place qu'il a sur le téléphone le plus étroit, en grandes lettres
const lignesA = (n, place) => { let l = 1, x = 0; tel(typo(n)).split(/(<wbr>| |(?<=-))/).forEach((m, i, M) => { if (i % 2) return; const w = corps(m), e = M[i - 1] === ' ' ? .26 : 0; if (x && x + e + w > place) { l++; x = w; } else x += e + w; }); return l; };
const placeDe = (n) => { const p = plusLong(n); let q = Math.max(p, 4.8); if (lignesA(n, q) <= 3) return p; while (q < 9 && lignesA(n, q) > 3) q += .1; return q * 1.03; };
/** Le nom dans une ligne d'actif : un mot de quinze lettres s'y écrit un peu plus petit sur un petit téléphone. */
export const nomDeLigne = (n) => `<b${plusLong(n) > 6.8 ? ' class="b-long"' : ''}>${coupable(n)}</b>`;
export const nomDeFiche = (a, dessous) => `<div style="--n:${placeDe(a.n).toFixed(2)}"><h1 tabindex="-1">${coupable(a.n)}</h1>${dessous}</div>`;
export const typoDans = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) w.currentNode.data = typo(w.currentNode.data); return el; };
export const poser = (el, html) => { el.innerHTML = html; return typoDans(el); };
export { typo };
/** Un titre cité entre « » : ses propres guillemets deviennent “ ”. */
export const citer = (t) => t.replace(/«\s*/g, '“').replace(/\s*»/g, '”');
// dans une rangée qui défile, amener un élément au milieu sans bouger la page
export const centrer = (l, el, doux) => { if (!l || !el || l.scrollWidth <= l.clientWidth + 1) return; const a = l.getBoundingClientRect(), b = el.getBoundingClientRect(); l.scrollTo({ left: l.scrollLeft + b.left - a.left - (a.width - b.width) / 2, behavior: doux && !calme.matches ? 'smooth' : 'auto' }); };

// un nombre qui glisse d'une valeur à l'autre
export function compter(el, de, vers, dire, duree = 900) {
  cancelAnimationFrame(el._compte); if (calme.matches || de === vers) { el.textContent = dire(vers); return; }
  const t0 = performance.now(); (function pas(n) { const u = borne((n - t0) / duree), e = 1 - Math.pow(1 - u, 4); el.textContent = dire(de + (vers - de) * e); if (u < 1) el._compte = requestAnimationFrame(pas); })(t0);
}
// sur un écran bas, l'ordre que l'on vient d'ouvrir se voit jusqu'à son bouton
export const montrerOrdre = (t) => { const b = t && $('[data-valider]', t)?.getBoundingClientRect(); if (b && b.bottom > innerHeight - 14) scrollBy({ top: Math.max(0, Math.min(b.bottom - innerHeight + 22, t.getBoundingClientRect().top - 104)), behavior: calme.matches ? 'auto' : 'smooth' }); };
/* --- une ligne qui s'ouvre : ce que l'on touche reste à la même hauteur, puis son détail vient sous les yeux --- */
const auTel = () => matchMedia('(max-width:820px)').matches;
export const hautDe = (e) => e.getBoundingClientRect().top, sousLeHaut = () => (auTel() ? 84 : 108);
/** Ce qui était au-dessus s'est refermé : la page suit, et la ligne ne bouge pas. */
export const suivre = (l, y) => { const de = hautDe(l) - y; if (Math.abs(de) > .5) scrollBy({ top: de, behavior: 'instant' }); };
/** Son détail tombe sous l'écran : la page monte de ce qu'il faut, sans jamais cacher son nom. */
export const amener = (l, fin) => { const de = Math.min(fin.getBoundingClientRect().bottom - innerHeight + (auTel() ? 96 : 24), hautDe(l) - sousLeHaut()); if (de > 4) scrollBy({ top: de, behavior: calme.matches ? 'instant' : 'smooth' }); };
// un élément s'envole d'un endroit à un autre, d'un écran au suivant
export function voler(de, vers, copie) {
  if (calme.matches || !vers) return; const b = vers.getBoundingClientRect(); if (!de.width || !b.width) return;
  const x = copie || vers.cloneNode(true); x.removeAttribute('id'); x.setAttribute('aria-hidden', 'true'); Object.assign(x.style, { position: 'fixed', left: b.left + 'px', top: b.top + 'px', width: b.width + 'px', height: b.height + 'px', margin: 0, zIndex: 95, pointerEvents: 'none', transformOrigin: '0 0' }); document.body.append(x); vers.style.visibility = 'hidden';
  const fin = () => { x.remove(); vers.style.visibility = ''; }; x.animate([{ transform: `translate(${de.left - b.left}px,${de.top - b.top}px) scale(${de.width / b.width},${de.height / b.height})` }, { transform: 'none' }], { duration: 560, easing: 'cubic-bezier(.3,1.12,.4,1)' }).finished.then(fin, fin);
}
// Une page en remplace une autre : l'ancienne s'efface d'un coup, la nouvelle arrive en cascade. Jamais deux textes l'un sur l'autre.
export function relayer(vieux, neufs, sens = 1, fini, dy = 0) {
  const va = vieux.filter(Boolean).map((v) => v.animate([{ opacity: 1 }, { opacity: 0, transform: `${v.style.transform} translateX(${-sens * 8}px)` }], { duration: 90, easing: 'linear', fill: 'forwards' })), parti = Promise.allSettled(va.map((a) => a.finished)); if (fini) parti.then(fini);
  for (const n of neufs) { va.push(n.animate([{ transform: `translate(${sens * 24}px,${sens ? dy : dy || 14}px)` }, { transform: 'none' }], { duration: 340, delay: 70, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' })); [...n.children].slice(0, 9).forEach((x, i) => va.push(x.animate([{ opacity: 0 }, {}], { duration: 190, delay: 74 + i * 26, easing: 'ease-out', fill: 'backwards' }))); }
  return va;
}
// tout ce qui a bougé glisse jusqu'à sa nouvelle place
export function glisser(els, changer, duree = 420) {
  const avant = new Map(els.map((e) => [e, e.getBoundingClientRect()])); changer(); if (calme.matches) return;
  for (const [e, a] of avant) { if (!e.isConnected) continue; const b = e.getBoundingClientRect(), dx = a.left - b.left, dy = a.top - b.top; if (!a.width) { e.animate([{ opacity: 0, transform: 'scale(.94)' }, { opacity: 1, transform: 'none' }], { duration: duree, easing: 'cubic-bezier(.2,.8,.2,1)' }); continue; } if (Math.abs(dx) + Math.abs(dy) > 1) e.animate([{ transform: `translate(${dx}px,${dy}px)` }, { transform: 'none' }], { duration: duree, easing: 'cubic-bezier(.2,.9,.25,1)' }); }
}
