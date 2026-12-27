// Le clavier de qui trade déjà : haut et bas changent de ligne dans un tableau, une lettre appuie sur son bouton, « ? » montre la liste.
// Rien pendant qu'on écrit dans un champ, ni avec Ctrl, Alt ou Cmd, ni quand un tiroir est ouvert. Les raccourcis d'une seule touche se coupent.
import { $, $$, calme } from './commun.js';
import { brut } from './simple.js';

const HORS = '.part,[inert],[hidden]', ici = (x) => !x.closest(HORS) && x.getClientRects().length > 0, posee = (x) => x === document.body || x.matches('h1'), actives = (c) => c.pro?.touches !== false;

/* ---------- les lignes ---------- */
// la ligne choisie, et ce qu'elle a déplié, restent sous les yeux
function montrer(b, ctx, doux) {
  const l = b.closest('tr'), s = l.nextElementSibling, haut = ($('.tete', ctx.racine)?.getBoundingClientRect().bottom || 0) + 10, fin = innerHeight - (matchMedia('(max-width:820px)').matches ? 104 : 22), a = l.getBoundingClientRect().top, z = (s?.matches('.tb-plus') ? s : l).getBoundingClientRect().bottom;
  const d = a < haut ? a - haut : z > fin ? Math.min(z - fin, a - haut) : 0; if (Math.abs(d) > 1) scrollBy({ top: d, behavior: doux && !calme.matches ? 'smooth' : 'instant' });
}
// ce qui se déplie peut arriver un instant plus tard : on attend que le graphique soit là
function suivreLigne(b, ctx) {
  const s = b.isConnected && b.closest('tr').nextElementSibling; if (!s) return; montrer(b, ctx, true); if (!s.matches('.tb-plus')) return;
  const o = new ResizeObserver(() => { if (document.activeElement === b) montrer(b, ctx, true); }); o.observe(s); setTimeout(() => o.disconnect(), 4000);
}
function changerDeLigne(ctx, sens) {
  const l = $$('tr[data-ligne] th button', ctx.racine).filter(ici), f = document.activeElement, r = f.closest('.tb-plus')?.previousElementSibling || f.closest('tr[data-ligne]'), i = r ? l.indexOf($('th button', r)) : -1; let but = null;
  if (i >= 0) {
    const tout = sens > 0 && l[i].closest('.tb') !== l[i + 1]?.closest('.tb') && $('[data-tb-tout]', l[i].closest('.tb')); if (tout) { tout.click(); montrer(document.activeElement, ctx); return true; } // la suite du tableau, d'abord
    but = f.closest('.tb-plus') && sens < 0 ? l[i] : l[i + sens];
  } else if (sens > 0 && f.closest('.tb')) but = l.find((x) => f.closest('.tb').contains(x)); // de l'en-tête à la première ligne
  else if (sens > 0 && posee(f)) { but = l.find((x) => x.getBoundingClientRect().top > 60); if (but && but.getBoundingClientRect().top > innerHeight * 1.6) but = null; } // la première sous les yeux, ou juste dessous
  if (!but) return false; but.focus({ preventScroll: true }); montrer(but, ctx); return true;
}

/** L'écran se redessine tout seul quand le compte change : la ligne choisie au clavier le reste. À appeler avant ; rend de quoi la retrouver après. */
export const ligneTenue = (racine) => { const f = document.activeElement, t = f?.closest('[data-tb]')?.dataset.tb, l = f?.closest('tr[data-ligne]')?.dataset.ligne; return () => (t && l ? $$(`[data-tb="${t}"] tr[data-ligne="${CSS.escape(l)}"] th button`, racine).find(ici) : null); };

/* ---------- le graphique ---------- */
// gauche et droite lisent les bougies sans avoir à choisir le graphique ; en plein écran, tout son clavier lui revient
function versLeGraphique(ctx, touche) {
  const g = $$('.xp-poste .graphe', ctx.racine).find(ici), f = document.activeElement, grand = ctx.racine.classList.contains('sous-grand'); if (!g || g === f || !(grand || (posee(f) && /^Arrow/.test(touche)))) return false;
  g.focus({ preventScroll: true }); g.dispatchEvent(new KeyboardEvent('keydown', { key: touche, bubbles: true, cancelable: true })); return true;
}

/* ---------- la liste des touches ---------- */
const K = (...l) => l.map((x) => (Array.isArray(x) ? `<kbd><span aria-hidden="true">${x[0]}</span><span class="invisible">${x[1]}</span></kbd>` : `<kbd>${x}</kbd>`)).join(' ');
const LISTE = [
  ['Partout', [[K('/'), 'Chercher'], [K('?'), 'Cette liste'], [K('Échap'), 'Fermer, réduire']]],
  ['Dans un tableau', [[K(['↑', 'Flèche haut'], ['↓', 'Flèche bas']), 'Changer de ligne'], [K('Entrée'), 'Ouvrir, refermer']]],
  ['Page d’un actif', [[K('f'), 'Graphique en plein écran'], [K('e'), 'Expliquer un chiffre'], [K('+', ['−', 'Moins']), 'Zoomer, dézoomer'], [K(['←', 'Flèche gauche'], ['→', 'Flèche droite']), 'Bougie par bougie'], [K(['Page ↑', 'Page haut'], ['Page ↓', 'Page bas']), 'En plein écran : plus tôt, plus tard']]],
  ['Remonter le temps', [[K(['→', 'Flèche droite']), 'Avancer'], [K('Espace'), 'Lecture, pause'], [K('A', 'V'), 'Acheter, vendre'], [K('S'), 'Sortir'], [K('E'), 'Stop à l’entrée']]],
];
export const ouvrirTouches = (ctx) => ctx.tiroir(`<h2>Au clavier</h2><div class="touches">${LISTE.map(([t, l]) => `<section><h3>${t}</h3><dl>${l.map(([k, dit]) => `<div><dt>${k}</dt><dd>${dit}</dd></div>`).join('')}</dl></section>`).join('')}</div>
  <div class="touches-une"><label class="bascule"><input type="checkbox" data-une${actives(ctx.c) ? ' checked' : ''}><i></i><span>Raccourcis d’une touche</span></label><p>Coupés, ${K('/')} ${K('?')} ${K('f')} ${K('e')} ${K('+')} ${K(['−', 'Moins'])} ne font plus rien.</p></div>`, { classe: 'tiroir-touches', monter(d) { $('[data-une]', d).addEventListener('change', (e) => { (ctx.c.pro ||= {}).touches = e.target.checked; ctx.garder(); }); } });
/** Le bouton qui ouvre la liste, pour qui ne connaît pas « ? ». Au doigt, il ne se montre pas. */
export const boutonTouches = '<button type="button" class="lien-simple b-touches" data-touches aria-label="Touches du clavier">Clavier</button>';

/** Une touche vient d'être pressée. Rend vrai si elle est prise, ou coupée. */
export function touches(e, ctx) {
  const c = ctx.c, k = e.key; if (!brut(c) || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"])') || $('dialog[open]')) return false;
  if (k === 'Enter') { const b = e.target.closest?.('[data-tb-plus]'); if (b) setTimeout(() => suivreLigne(b, ctx)); return false; } // le bouton fait son travail, on garde la suite sous les yeux
  if (k === 'ArrowDown' || k === 'ArrowUp') { if (e.shiftKey || !changerDeLigne(ctx, k === 'ArrowDown' ? 1 : -1)) return false; e.preventDefault(); return true; }
  if (/^(Arrow(Left|Right)|Page(Up|Down)|Home|End)$/.test(k)) { if (e.shiftKey || !versLeGraphique(ctx, k)) return false; e.preventDefault(); return true; }
  if (k.length !== 1 || k === ' ') return false; if (!actives(c)) return k === '/';
  if (k === '?') { e.preventDefault(); ouvrirTouches(ctx); return true; }
  const b = $$('[data-touche]', ctx.racine).find((x) => x.dataset.touche === k.toLowerCase() && !x.closest(HORS)); if (!b || (e.repeat && k.toLowerCase() === 'f')) return false; e.preventDefault(); if (!b.disabled) b.click(); return true;
}
