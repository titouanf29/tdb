// ancres.js : les rubriques d'une longue page, côte à côte en haut de la feuille.
// Au téléphone, une partie à la fois : on touche un mot, elle s'ouvre, et la page reste courte. Sur un écran large, tout reste ouvert : la page y va, et le mot de ce que l'on lit s'allume.
import { $, $$, calme, centrer } from './commun.js';

const etroite = matchMedia('(max-width:820px)'); let gardee = {}; // la partie ouverte, et sur quelle page : en revenant, on la retrouve

/** l : [clé, nom, html] ; une rubrique vide n'est pas proposée. */
export const ancres = (l, dit = 'Sur cette page') => `<nav class="rubriques ancres" aria-label="${dit}">${l.map(([id, t], i) => `<button type="button" data-ancre="${id}"${i ? '' : ' aria-current="true"'}><span>${t}</span></button>`).join('')}</nav>`;
export const partie = ([id, t, html]) => `<section class="x-part" data-part="${id}" aria-label="${t}" tabindex="-1">${html}</section>`;

/** Au téléphone, ouvre la partie où se trouve cette carte : un lien qui y mène ne tombe jamais sur une carte cachée. */
export function ouvrirPartieDe(el) { const p = el?.closest('[data-part]'); if (p?.parentElement.classList.contains('une-seule') && !p.classList.contains('la')) p.dispatchEvent(new Event('ouvrir-partie', { bubbles: true })); }

/** Ouvre une partie, ou y va. cle : la page (un actif). Rend de quoi tout arrêter. */
export function monterAncres(f, cle = '') {
  const z = $('.ancres', f), parts = () => $$('[data-part]', f), boite = parts()[0]?.parentElement; if (!z || !boite) return () => {}; let dort = 0, image = 0;
  const allumer = (id) => { const b = $(`[data-ancre="${id}"]`, z); if (!b || b.hasAttribute('aria-current')) return; for (const x of $$('[data-ancre]', z)) if (x === b) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); if (z.scrollWidth > z.clientWidth + 2) centrer(z, b, true); };
  const seule = (id) => { for (const p of parts()) p.classList.toggle('la', p.dataset.part === id); allumer(id); };
  // celle que l'on lit : la dernière dont le haut est passé sous la rangée ; tout en bas de la page, la dernière
  const suivre = () => { image = 0; if (!z.isConnected) return; z.classList.toggle('collee', z.getBoundingClientRect().top <= (parseFloat(getComputedStyle(z).top) || 0) + 1); if (etroite.matches || performance.now() < dort) return; const l = parts(), y = z.getBoundingClientRect().bottom + 90; let k = l[0]; for (const x of l) if (x.getBoundingClientRect().top <= y) k = x; if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4 && scrollY > 200) k = l[l.length - 1]; if (k) allumer(k.dataset.part); };
  const defile = () => { image ||= requestAnimationFrame(suivre); };
  const ranger = () => { boite.classList.toggle('une-seule', etroite.matches); if (!etroite.matches) { suivre(); return; } const l = parts().map((p) => p.dataset.part); seule(gardee.cle === cle && l.includes(gardee.id) ? gardee.id : l[0]); };
  boite.addEventListener('ouvrir-partie', (e) => { const id = e.target.dataset.part; gardee = { cle, id }; seule(id); });
  z.addEventListener('click', (e) => {
    const b = e.target.closest('[data-ancre]'), id = b?.dataset.ancre, x = b && parts().find((p) => p.dataset.part === id); if (!x) return; const doux = calme.matches ? 'auto' : 'smooth', sous = (parseFloat(getComputedStyle(z).top) || 0) + z.offsetHeight; dort = performance.now() + 900;
    if (etroite.matches) { gardee = { cle, id }; seule(id); scrollTo({ top: Math.max(0, scrollY + boite.getBoundingClientRect().top - sous - 14), behavior: doux }); if (!calme.matches) x.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1)' }); return; }
    allumer(id); scrollTo({ top: Math.max(0, scrollY + x.getBoundingClientRect().top - sous - 6), behavior: doux }); x.focus({ preventScroll: true });
  });
  addEventListener('scroll', defile, { passive: true }); etroite.addEventListener('change', ranger); ranger(); return () => { removeEventListener('scroll', defile); etroite.removeEventListener('change', ranger); cancelAnimationFrame(image); };
}
