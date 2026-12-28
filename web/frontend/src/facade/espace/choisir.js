// Choisir dans une liste, avec une liste dessinée pour le site : ni celle de Windows, ni celle du téléphone.
// Dans la page, un vrai bouton, posé sur le mot qu'il change. Derrière lui, un <select> que l'on ne voit pas : il garde le choix, et prévient l'écran comme n'importe quel champ (« change »).
// Sur ordinateur, la liste s'ouvre sous le bouton. Au téléphone, elle monte du bas, comme les autres panneaux. Au clavier : flèches, Début, Fin, premières lettres, Entrée, Échap.
import { $, $$, borne, calme, esc, typo, typoDans } from './commun.js';
import { icone } from '../cases.js';
import { MONDES, monde } from './compte.js';
import { ouverture } from './heures.js';

const tel = () => matchMedia('(max-width:820px)').matches, nomme = (nom, dit) => typo(`${nom} : ${dit}`), ditDe = (o) => o?.dataset.court || o?.text || '';
// ce qui change d'une minute à l'autre se relit quand la liste s'ouvre : ce marché est-il ouvert ?
const VIVANT = { ouvert: (v) => (MONDES.some((m) => m.id === v) || v === 'asie' ? ouverture(monde(v)).dit : '') };

/** À poser dans un élément en position relative qui montre déjà le choix dans un <b>. cle : la même liste, retrouvée après un nouveau dessin de l'écran.
    choix : [valeur, texte, { i : une icône, d : une précision, n : un nombre, court : ce qu'en dit la page }]. en : nombres et années se rangent sur plusieurs colonnes. vivant : une précision relue à l'ouverture. */
export function liste(attr, cle, nom, choix, ici, { en = 0, vivant = '' } = {}) {
  const [, t = '', p = {}] = choix.find(([v]) => String(v) === String(ici)) || [], dit = p.court || t;
  return `<button type="button" class="ch-b" data-ch="${cle}" aria-haspopup="listbox" aria-expanded="false" aria-label="${esc(nomme(nom, dit))}"></button><select ${attr} data-nom="${esc(nom)}"${en ? ` data-en="${en}"` : ''}${vivant ? ` data-vivant="${vivant}"` : ''} tabindex="-1" aria-hidden="true">${choix.map(([v, x, q = {}]) => `<option value="${esc(v)}"${String(v) === String(ici) ? ' selected' : ''}${['i', 'd', 'n', 'court'].map((k) => (q[k] === undefined || q[k] === '' ? '' : ` data-${k}="${esc(q[k])}"`)).join('')}>${esc(x)}</option>`).join('')}</select>`;
}

/** La page montre ce que la liste garde : le mot change, et le nom du bouton avec lui. */
export function remettre(s, valeur = s.value) {
  if (s.value !== valeur) s.value = valeur; const dit = typo(ditDe(s.selectedOptions[0])), b = $('b', s.parentNode); s.previousElementSibling.setAttribute('aria-label', nomme(s.dataset.nom, dit)); if (!b || b.textContent === dit) return;
  b.textContent = dit; if (!calme.matches) b.animate([{ opacity: .2, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'ease-out' });
}

const rang = (o, i, oui, d) => `<div role="option" tabindex="${oui ? 0 : -1}" data-i="${i}" aria-selected="${oui}"${oui ? ' data-debut' : ''}>${o.dataset.i ? `<i class="ch-i" aria-hidden="true">${icone(o.dataset.i)}</i>` : ''}<span class="ch-t"><b>${esc(o.text)}</b>${d ? `<small>${esc(d)}</small>` : ''}</span>${o.dataset.n ? `<span class="ch-n">${esc(o.dataset.n)}</span>` : ''}<i class="ch-coche" aria-hidden="true">${icone('coche')}</i></div>`;
const sansAccent = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// les gestes, les mêmes sous le bouton et dans le panneau du téléphone
function manier(boite, en, fini) {
  const L = $('[role="listbox"]', boite), R = $$('[role="option"]', L); let lettres = '', quand = 0;
  const aller = (i) => { const x = R[i]; if (!x) return; for (const y of R) y.tabIndex = y === x ? 0 : -1; x.focus({ preventScroll: true }); const a = L.getBoundingClientRect(), b = x.getBoundingClientRect(); if (b.top < a.top) L.scrollTop -= a.top - b.top + 6; else if (b.bottom > a.bottom) L.scrollTop += b.bottom - a.bottom + 6; };
  L.addEventListener('click', (e) => { const x = e.target.closest('[role="option"]'); if (x) fini(+x.dataset.i); });
  L.addEventListener('pointermove', (e) => { const x = e.pointerType === 'mouse' && e.target.closest('[role="option"]'); if (x && x !== document.activeElement) aller(+x.dataset.i); }); // la souris et les flèches montrent la même ligne
  L.addEventListener('keydown', (e) => {
    const i = Math.max(0, R.indexOf(document.activeElement)), n = R.length - 1, pas = en || 1, k = e.key, va = { ArrowDown: i + pas, ArrowUp: i - pas, ArrowRight: en ? i + 1 : i, ArrowLeft: en ? i - 1 : i, Home: 0, End: n, PageDown: Math.min(n, i + 6), PageUp: Math.max(0, i - 6) }[k];
    if (va !== undefined) { e.preventDefault(); aller(va); return; } if (k === 'Enter' || k === ' ') { e.preventDefault(); fini(i); return; } if (k === 'Tab') { e.preventDefault(); fini(null); return; }
    if (k.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return; e.preventDefault(); e.stopPropagation(); lettres = e.timeStamp - quand > 900 ? k : lettres + k; quand = e.timeStamp; const dit = sansAccent(lettres), de = lettres.length > 1 ? i : i + 1; for (let j = 0; j <= n; j++) { const x = (de + j) % (n + 1); if (sansAccent($('b', R[x]).textContent).replace(/^(l’|les |le |la )/, '').startsWith(dit) || sansAccent(R[x].textContent).startsWith(dit)) { aller(x); return; } }
  });
  const x = R.find((y) => y.getAttribute('aria-selected') === 'true') || R[0], voir = () => { L.scrollTop = Math.max(0, x.offsetTop - L.offsetTop - (L.clientHeight - x.offsetHeight) / 2); }; voir(); return { voir, aller, ici: +x.dataset.i };
}

const montrer = (b, oui) => { b.setAttribute('aria-expanded', oui); b.parentElement?.classList.toggle('ch-ouvert', oui); }; // la flèche du cadre se retourne
const leur = (ctx, cle) => $$(`[data-ch="${CSS.escape(cle)}"]`, ctx.racine).find((x) => !x.closest('.part,[inert]'));
/** Ouvre la liste de ce bouton. */
export function ouvrirListe(ctx, b) {
  if (b.getAttribute('aria-expanded') === 'true') return; const cle = b.dataset.ch, s = b.nextElementSibling, nom = s.dataset.nom, en = +s.dataset.en || 0, l = [...s.options], vif = VIVANT[s.dataset.vivant];
  const html = `<div class="ch-l${en ? ' ch-cases' : ''}" role="listbox" aria-label="${esc(nom)}"${en ? ` style="--en:${en}"` : ''}>${l.map((o, i) => rang(o, i, i === s.selectedIndex, vif?.(o.value) || o.dataset.d)).join('')}</div>`;
  // Le choix est fait. L'écran a pu se redessiner pendant que la liste était ouverte : on retrouve la même, on la change, et l'on y reste.
  const finir = (i) => {
    montrer(b, false); const B = b.isConnected ? b : leur(ctx, cle), S = B?.nextElementSibling, v = typeof i === 'number' ? l[i].value : null, revenir = () => { const n = leur(ctx, cle); if (n && (document.activeElement === document.body || !document.activeElement?.isConnected || document.activeElement.matches('h1'))) n.focus({ preventScroll: true }); };
    if (!B) return; B.focus({ preventScroll: true }); if (v !== null && v !== S.value) { remettre(S, v); S.dispatchEvent(new Event('change', { bubbles: true })); } if (!B.isConnected || document.activeElement !== B) { revenir(); setTimeout(revenir, 40); }
  };
  montrer(b, true);
  if (tel()) { let choix = null; ctx.tiroir(`<h2 tabindex="-1">${esc(nom)}</h2>${html}`, { classe: 'tiroir-ch', monter(t, clore) { manier(t, en, (i) => { choix = i; clore(); }); }, fermeture() { finir(choix); setTimeout(() => finir(null), 0); } }); return; }

  const d = document.createElement('dialog'), fil = new AbortController(), o = { signal: fil.signal }; d.className = 'ch-liste'; d.style.cssText = ctx.racine.style.cssText; d.innerHTML = html; d.setAttribute('aria-label', nom); typoDans(d); ctx.racine.append(d);
  // sous le bouton dès qu'il y a de quoi lire ; sinon au-dessus, s'il y a plus de place ; jamais hors de l'écran
  const a = b.getBoundingClientRect(), u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, bord = 12, large = Math.min(innerWidth - 2 * bord, Math.max(a.width + 16, (en ? Math.min(en, l.length) * 78 + 16 : l.some((x) => x.dataset.d || x.dataset.i) ? 340 : 260) * u)), sous = innerHeight - a.bottom - 8 - bord, sur = a.top - 8 - bord;
  d.style.width = large + 'px'; d.style.left = borne(a.left - 8, bord, innerWidth - large - bord) + 'px'; d.showModal(); const h = Math.min(d.scrollHeight, 470 * u), dessous = h <= sous || sous >= Math.min(sur, 300 * u), haut = Math.min(h, dessous ? sous : sur); d.style.maxHeight = haut + 'px'; if (dessous) d.style.top = a.bottom + 8 + 'px'; else d.style.bottom = innerHeight - a.top + 8 + 'px'; d.style.transformOrigin = `${borne(a.left + 24 - parseFloat(d.style.left), 0, large)}px ${dessous ? 0 : '100%'}`;
  const clore = (i = null) => {
    if (fil.signal.aborted) return; fil.abort(); d.close(); if (calme.matches) d.remove(); else { d.classList.add('ferme'); const fin = () => d.remove(); d.animate([{ opacity: 1 }, { opacity: 0, transform: `translateY(${dessous ? -5 : 5}px) scale(.985)` }], { duration: 130, easing: 'ease-in', fill: 'forwards' }).finished.then(fin, fin); } finir(i);
  };
  d.clore = () => clore(); d.menage = () => { fil.abort(); montrer(b, false); }; const M = manier(d, en, clore); $$('[role="option"]', d)[M.ici].focus({ preventScroll: true });
  d.addEventListener('cancel', (e) => { e.preventDefault(); clore(); }, o); d.addEventListener('pointerdown', (e) => { const r = d.getBoundingClientRect(); if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) { e.preventDefault(); clore(); } }, o);
  addEventListener('resize', () => clore(), o); addEventListener('scroll', (e) => { if (d.contains(e.target)) return; const y = b.isConnected ? b.getBoundingClientRect().top - a.top : 999; if (Math.abs(y) > 48) clore(); else d.style.translate = `0 ${y}px`; }, { ...o, capture: true, passive: true }); // la page défile encore un peu : la liste suit son bouton. Elle défile pour de bon : elle se referme
  if (!calme.matches) d.animate([{ opacity: 0, transform: `translateY(${dessous ? -8 : 8}px) scale(.96)` }, { opacity: 1, transform: 'none' }], { duration: 190, easing: 'cubic-bezier(.2,1,.3,1)' });
}
/** Au clavier, haut et bas ouvrent la liste du bouton où l'on est. */
export const toucheListe = (ctx, e) => { if (!/^Arrow(Up|Down)$/.test(e.key) || !e.target.matches?.('[data-ch]')) return false; e.preventDefault(); e.stopPropagation(); ouvrirListe(ctx, e.target); return true; };
