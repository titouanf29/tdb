// Un tableau de chiffres, pour qui trade déjà. Les colonnes se trient, au doigt ou au clavier ; toucher une ligne ouvre l'actif, ou déplie la suite juste dessous.
// Au téléphone, les colonnes marquées « tel » restent en place, et des pastilles choisissent celle qui les accompagne : rien ne défile de côté.
import { $, $$, amener, calme, esc, hautDe, poser, suivre } from './commun.js';
import { icone } from '../cases.js';

/* Une colonne : { id, nom, dit : le nom en entier, v(x) : ce qui trie (un nombre, un mot, ou null) ; sans v, elle ne se trie pas, html(x), tel : toujours là au téléphone, large : jamais au téléphone, g : le titre de son groupe, sens : le premier tri, 1 croissant ou -1 décroissant }
   Un tableau : { id, nom, colonnes, lignes : [x], cle(x), tri : [colonne, sens] ou null, la : la colonne du téléphone, vers(x) : l'adresse de la ligne, plus(el, x) : remplit la suite dépliée et rend { fermer, relire }, vif(x) : sur une colonne, le nombre dont un changement se voit d'un éclat, ouvert : la ligne dépliée en arrivant, vide : ce qui se dit sans rien, max : au-delà, on demande, sur(x) : au téléphone, ce qui s'écrit au-dessus du chiffre choisi (le prix), apres : les pastilles viennent sous le tableau, quand il est court } */
const auChoix = (o) => o.colonnes.slice(1).filter((k) => !k.tel && !k.large);
const etats = new Map(), etatDe = (o) => { if (!etats.has(o.id)) etats.set(o.id, { tri: o.tri || null, la: o.la || auChoix(o)[0]?.id, tout: false, ouvert: o.ouvert ?? null }); return etats.get(o.id); };
const rien = (v) => v === null || v === undefined || Number.isNaN(v), comparer = (a, b, s) => (rien(a) ? (rien(b) ? 0 : 1) : rien(b) ? -1 : (typeof a === 'string' ? a.localeCompare(b, 'fr') : a - b) * s);
/** Les lignes, dans l'ordre demandé. Ce qui n'a pas de chiffre reste en bas, dans les deux sens. */
export const rangees = (o) => { const e = etatDe(o), k = e.tri && o.colonnes.find((x) => x.id === e.tri[0]); return k ? [...o.lignes].sort((x, y) => comparer(k.v(x), k.v(y), e.tri[1])) : o.lignes; };
const classe = (k, e) => [k.tel ? 'tel' : '', k.id === e.la ? 'la' : ''].filter(Boolean).join(' ');
const dedans = (o, k, x, e) => (o.sur && k.id === e.la ? `<span class="tb-sur">${o.sur(x)}</span>` : '') + k.html(x);
const ligne = (o, x, e) => { const cle = o.cle(x); return `<tr data-ligne="${esc(cle)}">${o.colonnes.map((k, i) => (i ? `<td data-c="${k.id}" class="${classe(k, e)}">${dedans(o, k, x, e)}</td>` : `<th scope="row" data-c="${k.id}" class="tel">${o.plus || o.vers ? `<button type="button" ${o.plus ? `data-tb-plus aria-expanded="false"` : `data-vers="${o.vers(x)}"`}>${k.html(x)}</button>` : k.html(x)}</th>`)).join('')}</tr>`; };
const montrees = (o) => { const l = rangees(o); return o.max && !etatDe(o).tout ? l.slice(0, o.max) : l; }, corps = (o) => montrees(o).map((x) => ligne(o, x, etatDe(o))).join('');
const sensDe = (o, k) => { const t = etatDe(o).tri; return !t || t[0] !== k.id ? 'none' : t[1] > 0 ? 'ascending' : 'descending'; };

/** Une ligne au-dessus des titres, si les colonnes ont des groupes : « Variations », « Indicateurs ». */
function groupes(o) { const l = []; for (const k of o.colonnes) if (l.length && l[l.length - 1].g === k.g) l[l.length - 1].n++; else l.push({ g: k.g, n: 1 }); return l.some((x) => x.g) ? `<tr class="tb-gr">${l.map((x) => (x.g ? `<th scope="colgroup" colspan="${x.n}"><span>${x.g}</span></th>` : `<td colspan="${x.n}"></td>`)).join('')}</tr>` : ''; }

export function table(o) {
  if (!o.lignes.length) return `<p class="doux tb-vide">${o.vide || ''}</p>`;
  const e = etatDe(o), choix = auChoix(o), n = o.max && !e.tout ? o.lignes.length - o.max : 0, pastilles = choix.length > 1 ? `<div class="tb-choix" role="group" aria-label="Colonne affichée">${choix.map((k) => `<button type="button" data-tb-la="${k.id}" aria-pressed="${k.id === e.la}">${k.nom}</button>`).join('')}</div>` : '';
  return `<div class="tb${o.plus || o.vers ? '' : ' fixe'}${o.colonnes.some((k) => k.id === 'score') ? ' tb-score' : ''}" data-tb="${o.id}">${o.apres ? '' : pastilles}
    <table><caption class="invisible">${esc(o.nom)}</caption><thead>${groupes(o)}<tr>${o.colonnes.map((k, i) => `<th scope="col" data-c="${k.id}" class="${i ? classe(k, e) : 'tel'}"${k.v ? ` aria-sort="${sensDe(o, k)}"><button type="button" data-tb-tri="${k.id}"${k.dit ? ` title="${esc(k.dit)}"` : ''}><span>${k.nom}</span>${icone('bas')}</button>` : `><span>${k.nom}</span>`}</th>`).join('')}</tr></thead><tbody>${corps(o)}</tbody></table>${n > 0 ? `<button type="button" class="lien-simple" data-tb-tout>Voir les ${o.lignes.length} lignes</button>` : ''}${o.apres ? pastilles : ''}</div>`;
}

/** Le tableau posé dans r prend vie. Rend { relire(cles) : refaire ces lignes sur place, sans changer leur ordre ; refaire() ; fermer() }. */
export function monterTable(r, o) {
  const z = () => $(`[data-tb="${o.id}"]`, r), e = etatDe(o), fil = new AbortController(), la = (cle) => o.lignes.some((x) => o.cle(x) === cle); let suite = null, vu = null; if (e.ouvert !== null && !la(e.ouvert)) e.ouvert = o.ouvert ?? null;
  const large = () => { const p = $('.tb-plus td', z() || r); if (p) p.colSpan = $$('thead tr:last-child th', z()).filter((h) => h.offsetWidth).length || 1; };
  const clore = () => { suite?.fermer?.(); suite = null; }, replier = () => { clore(); const t = z(); if (!t) return; $('.tb-plus', t)?.remove(); $('[aria-expanded="true"]', t)?.setAttribute('aria-expanded', 'false'); $('tr.ici', t)?.classList.remove('ici'); };
  function deplier(cle, anime) {
    replier(); e.ouvert = cle; const t = z(), x = cle !== null && o.lignes.find((y) => o.cle(y) === cle), l = x && t && $(`tr[data-ligne="${CSS.escape(cle)}"]`, t); if (!l) return;
    l.insertAdjacentHTML('afterend', '<tr class="tb-plus"><td><div class="tb-dedans"></div></td></tr>'); l.classList.add('ici'); $('button', l).setAttribute('aria-expanded', 'true'); large(); const d = $('.tb-dedans', l.nextElementSibling); suite = o.plus(d, x) || null;
    if (anime && !calme.matches) d.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' });
  }
  const noter = () => { const t = z(); if (t) o.colonnes.forEach((c, i) => { if (c.vif) for (const x of o.lignes) { const l = $(`tr[data-ligne="${CSS.escape(o.cle(x))}"]`, t); if (l) l.children[i]._v = c.vif(x); } }); };
  const refaire = () => { const t = z(); if (!t) return; const ici = $('tbody', t).contains(document.activeElement) && document.activeElement.closest('tr[data-ligne]')?.dataset.ligne; clore(); poser($('tbody', t), corps(o)); noter(); if (o.plus && e.ouvert !== null) deplier(e.ouvert); if (ici) $(`tr[data-ligne="${CSS.escape(ici)}"] button`, t)?.focus({ preventScroll: true }); };
  // ces lignes, sur place : seules les cases qui changent se redessinent, et un prix nouveau se voit d'un éclat
  function relire(cles) {
    const t = z(); if (!t) return; for (const x of o.lignes) { const k = o.cle(x); if (!cles.has(k)) continue; const l = $(`tr[data-ligne="${CSS.escape(k)}"]`, t); if (l) o.colonnes.forEach((c, i) => { const h = i && dedans(o, c, x, e), td = l.children[i]; if (!i || td._dit === h) return; td._dit = h; poser(td, h); if (!c.vif) return; const v = c.vif(x), ou = td.offsetWidth ? td : $('.la', l) || td; if (!calme.matches && !rien(v) && !rien(td._v) && v !== td._v) ou.animate([{ backgroundColor: v > td._v ? 'rgba(11,107,71,.2)' : 'rgba(180,35,58,.2)' }, { backgroundColor: 'transparent' }], { duration: 1100, easing: 'ease-out' }); td._v = v; }); if (k === e.ouvert) suite?.relire?.(); }
  }
  r.addEventListener('click', (ev) => {
    const t = z(); if (!t || !t.contains(ev.target)) return; const b = ev.target.closest('button');
    if (b?.dataset.tbTri) { const k = o.colonnes.find((x) => x.id === b.dataset.tbTri), d = k.sens || -1; e.tri = e.tri?.[0] !== k.id ? [k.id, d] : e.tri[1] === d ? [k.id, -d] : o.tri && o.tri[0] !== k.id ? [...o.tri] : null; for (const h of $$('thead [aria-sort]', t)) h.setAttribute('aria-sort', sensDe(o, o.colonnes.find((x) => x.id === h.dataset.c))); refaire(); }
    else if (b?.dataset.tbLa) { e.la = b.dataset.tbLa; for (const x of $$('[data-tb-la]', t)) x.setAttribute('aria-pressed', x === b); for (const x of $$('[data-c]', t)) x.classList.toggle('la', x.dataset.c === e.la); if (o.sur) relire(new Set(o.lignes.map(o.cle))); }
    else if (b && 'tbTout' in b.dataset) { e.tout = true; b.remove(); refaire(); $$('tbody [data-ligne] button', t)[o.max]?.focus({ preventScroll: true }); }
    else if (b && 'tbPlus' in b.dataset) { const l = b.closest('tr'), cle = l.dataset.ligne, y = hautDe(l); if (e.ouvert === cle) { replier(); e.ouvert = null; } else { deplier(cle, true); suivre(l, y); amener(l, l.nextElementSibling || l); } }
    else if (!b) { const l = ev.target.closest('tbody tr[data-ligne]'); if (l) $('th button', l)?.click(); } // toute la ligne se touche
  }, { signal: fil.signal });
  if (window.ResizeObserver) { vu = new ResizeObserver(large); vu.observe(r); }
  noter(); if (o.plus && e.ouvert !== null) deplier(e.ouvert); const ch = $('[data-tb-la][aria-pressed="true"]', z() || r); if (ch) ch.parentNode.scrollLeft = ch.offsetLeft - ch.parentNode.offsetLeft - 40; // la colonne choisie se voit, même en bout de rangée
  return { refaire, relire, fermer() { clore(); vu?.disconnect(); fil.abort(); } };
}
