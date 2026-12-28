// Le fil de la presse, pour qui trade déjà : l'heure, le titre, le journal, les actifs touchés et leur sens en un signe. Aucune phrase. Et sa version courte, pour l'accueil et la page d'un actif.
import { $, $$, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { actif, monde, MONDES } from './compte.js';
import { symboleDe } from '../donnees/symboles.js';
import { presseRecue, presseAttendue, lirePresse, suivrePresse } from '../donnees/presse.js';
import { duJour, heureDe, jourDuTitre, surActif } from './journal.js';
import { fait } from './lecteur.js';

const tri = (d, plein) => `<svg viewBox="0 0 12 12" aria-hidden="true"><path d="${d > 0 ? 'M6 1.6L11 10.4H1z' : 'M6 10.4L1 1.6h10z'}"${plein ? '' : ' class="creux"'}/></svg>`;
/** Le sens d'un titre pour un actif : [signe, en toutes lettres, couleur]. Creux : le prix l'a déjà fait. */
export function sens(l, id) {
  const s = l.touche[id]?.[0] || 0; if (l.ecarte || l.inconnu || l.cite) return ['·', 'cité', '']; if (fait(l, id)) return [tri(s), s > 0 ? 'a déjà monté' : 'a déjà baissé', s > 0 ? 'plus' : 'moins']; if (l.contredit || l.doute) return ['?', 'pas confirmé', '']; if (l.prevu && !l.surprise) return ['=', 'attendu', ''];
  if (!s) return ['·', 'effet inconnu', '']; return [tri(s, true), s > 0 ? 'plutôt favorable' : 'plutôt défavorable', s > 0 ? 'plus' : 'moins'];
}
// une paire se note comme sur les écrans de change : EUR/USD
const court = (a) => { const s = symboleDe(a.id), p = /^([A-Z]{3})([A-Z]{3})=X$/.exec(s); return p ? `${p[1]}/${p[2]}` : a.classe === 'action' || a.classe === 'fonds' ? s.split('.')[0] : a.classe === 'crypto' ? s.split('-')[0] : a.n; };
const force = (l, id) => Math.abs(l.touche[id]?.[1] || 0);
const suit = (c) => new Set([...c.positions.map((p) => p.id), ...c.suivis, ...c.alertes.map((x) => x.id)]), tousDe = (x) => [...new Set([...x.l.actifs || [], ...(x.l.ecarte ? [] : Object.keys(x.l.touche))])].filter(actif);
// du plus récent au plus ancien ; un titre d'exemple n'a que son heure, écrite : « 8 h 20 »
const moment = (x) => x.quand || ((m) => (m ? m[1] * 60 + +m[2] : 0))(/(\d+)\sh\s(\d+)/.exec(x.h)), recents = (l) => [...l].sort((a, b) => moment(b) - moment(a));
/** Les titres et leurs actifs, les siens d'abord. */
function lignes(c) { const s = suit(c); return recents(duJour(c)).map((x) => { const ids = tousDe(x).sort((a, b) => s.has(b) - s.has(a) || force(x.l, b) - force(x.l, a)); return { ...x, ids, mien: ids.some((id) => s.has(id)) }; }); }
const actifsDe = (x, n = 3) => `<span class="fi-as">${x.ids.slice(0, n).map((id) => { const a = actif(id), [g, dit, k] = sens(x.l, id); return `<button type="button" class="fi-a ${k}" data-vers="actif/${esc(id)}" title="${esc(a.n)} : ${dit}" aria-label="${esc(a.n)} : ${dit}"><i aria-hidden="true">${g}</i>${esc(court(a))}</button>`; }).join('')}${x.ids.length > n ? `<small>+${x.ids.length - n}</small>` : ''}</span>`;
export const lienTitre = (x) => (x.lien ? `<a href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">${esc(x.t)}<span class="invisible"> (${esc(x.source)}, nouvel onglet)</span></a>` : `<b>${esc(x.t)}</b>`);
// en court : les actifs dont le sens se lit, sinon le premier
const bref = (x) => { const l = x.ids.filter((id) => x.l.touche[id]?.[0]); return { ...x, ids: l.length ? l : x.ids.slice(0, 1) }; };
const ligne = (x, jour) => `<li class="fi-l"><time>${jour && x.quand && jourDuTitre(x.quand) !== 'aujourd’hui' ? `${jourDuTitre(x.quand)} ` : ''}${x.quand ? heureDe(x.quand) : esc(x.h)}</time>${lienTitre(x)}<small>${esc(x.source || 'exemple')}</small>${x.ids.length ? actifsDe(jour ? bref(x) : x, jour ? 2 : 3) : '<span class="fi-as"></span>'}</li>`;

/* ---------- ce qui manque se dit ---------- */
export const attente = (n = 5) => `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(n)}</div>`;
export const manqueDit = (c, n, dit) => (!c.vrai ? '' : presseAttendue() ? attente(n) : presseRecue().rate ? `<p class="doux pr-rate">${dit || esc(presseRecue().rate)}</p><button type="button" class="lien-simple" data-relire-presse>Réessayer</button>` : '');
/** « Réessayer » : la presse se relit, et f repose ce qui l'attendait. */
export const brancherRelire = (r, f) => r.addEventListener('click', (e) => { const b = e.target.closest('[data-relire-presse]'); if (!b) return; e.stopPropagation(); b.disabled = true; b.textContent = 'Un instant…'; lirePresse(true).then(() => r.isConnected && f()); });

/* ---------- les versions courtes ---------- */
export function filCourt(c, n = 8) { const rate = manqueDit(c); if (rate) return rate; const s = lignes(c).filter((x) => x.ids.length), siens = s.filter((x) => x.mien), l = recents([...siens, ...s.filter((x) => !x.mien && x.ids.some((id) => c.mondes.includes(actif(id).monde)))].slice(0, n)); return l.length ? `<ul class="fi fi-court">${l.map((x) => ligne(x, true)).join('')}</ul>` : '<p class="doux">Aucun titre sur vos marchés.</p>'; }
export function filDe(c, a) { const l = recents(surActif(c, a.id)).map((x) => ({ ...x, ids: [a.id] })); return l.length ? `<section class="carte xp-presse"><div class="tete-bloc"><h2>Presse</h2><button type="button" class="lien-simple" data-vers="presse/${esc(a.id)}">Le fil</button></div><ul class="fi fi-court">${l.map((x) => ligne(x, true)).join('')}</ul></section>` : ''; }

/* ---------- l'écran ---------- */
const F = { quoi: 'actifs', monde: '', q: '' }, net = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, ' ');
const passe = (x) => { if (F.quoi === 'actifs' ? !x.ids.length : F.quoi === 'liste' ? !x.mien : false) return false; if (F.monde && !x.ids.some((id) => actif(id).monde === F.monde)) return false; if (!F.q) return true; const m = net([x.t, x.source, ...x.ids.flatMap((id) => [actif(id).n, symboleDe(id)])].join(' ')); return net(F.q).split(' ').filter(Boolean).every((k) => ` ${m}`.includes(` ${k}`)); };
const QUOI = [['actifs', 'Avec un actif'], ['liste', 'Ma liste'], ['tout', 'Tout']], bouton = (de, k, t, on, n) => `<button type="button" data-${de}="${k}" aria-pressed="${on}">${t}${n === undefined ? '' : ` <small>${n}</small>`}</button>`;
const parQuoi = (l, k) => (k === 'actifs' ? l.filter((x) => x.ids.length) : k === 'liste' ? l.filter((x) => x.mien) : l).length;
function listeHtml(c, l) {
  const v = l.filter(passe), ailleurs = !v.length && F.quoi !== 'tout' && ((q) => { F.quoi = 'tout'; const n = l.filter(passe).length; F.quoi = q; return n; })(F.quoi); let j = '';
  if (!v.length) return `<p class="doux fi-rien">Aucun titre.${ailleurs ? ` <button type="button" class="lien-simple" data-quoi="tout">${ailleurs} dans tout le fil</button>` : ''}</p>`;
  return `<ul class="fi">${v.map((x) => { const d = x.quand ? jourDuTitre(x.quand) : '', t = d !== j && (j || d !== 'aujourd’hui') ? `<li class="fi-jour"><h3>${d}</h3></li>` : ''; j = d; return t + ligne(x); }).join('')}</ul>`;
}
const chiffresFil = (c) => { const l = lignes(c), n = (s) => l.filter((x) => x.ids.some((id) => sens(x.l, id)[2] === s)).length, une = (t, v, k = '') => `<div><dt>${t}</dt><dd class="${k}">${v}</dd></div>`, vide = c.vrai && !presseRecue().l; return [['Titres', l.length], ['Avec un actif', parQuoi(l, 'actifs')], ['Ma liste', parQuoi(l, 'liste')], ['En hausse', n('plus'), 'plus'], ['En baisse', n('moins'), 'moins'], ['Dernière lecture', c.vrai ? (vide ? '·' : heureDe(presseRecue().luA)) : 'exemple']].map(([t, v, k]) => une(t, vide ? '·' : v, vide ? '' : k)).join(''); };
export const fil = {
  bande: (c) => `<div class="fi-tete"><button type="button" class="rond-clair" data-vers="marches" aria-label="Retour aux marchés">${icone('retour')}</button><h1 tabindex="-1">Presse</h1></div><dl class="p-chiffres fi-chiffres">${chiffresFil(c)}</dl>`,
  feuille(c) {
    const l = lignes(c);
    return `<section class="carte fi-carte"><div class="fi-filtres"><div class="fi-g" role="group" aria-label="Quels titres">${QUOI.map(([k, t]) => bouton('quoi', k, t, F.quoi === k, parQuoi(l, k))).join('')}</div><label class="fi-q">${icone('loupe')}<input type="search" value="${esc(F.q)}" placeholder="Actif, mot, journal" aria-label="Filtrer par actif, mot ou journal" autocomplete="off" enterkeyhint="search"></label><div class="fi-g" role="group" aria-label="Marché">${bouton('marche', '', 'Tous', !F.monde)}${MONDES.map((x) => bouton('marche', x.id, monde(x.id).court, F.monde === x.id)).join('')}</div></div><div class="fi-zone">${manqueDit(c, 9) || listeHtml(c, l)}</div><p class="invisible fi-voix" aria-live="polite"></p></section>
      <p class="pied-e fi-pied"><span class="fi-cle">${tri(1, true)}${tri(-1, true)} effet lu dans le titre</span><span class="fi-cle">${tri(1)}${tri(-1)} le prix l’a déjà fait</span><span class="fi-cle"><i>?</i> pas confirmé</span><span class="fi-cle"><i>·</i> effet inconnu</span><span>${c.vrai ? 'Titres de moins de 36 heures. Seul le titre est lu, pas l’article.' : 'Titres d’exemple.'} Rien ici n’est un conseil d’investissement.</span></p>`;
  },
  // l'adresse peut nommer un actif : « presse/nvda »
  filtrer(quoi) { const a = quoi && actif(quoi); if (a) Object.assign(F, { quoi: 'actifs', monde: '', q: a.n, venu: true }); return !!a; },
  monter(z, ctx) { return ctx.c.vrai ? suivrePresse(z, () => poser($('.fi-chiffres', z), chiffresFil(ctx.c))) : undefined; },
  monterFeuille(f, ctx) {
    const c = ctx.c, zone = $('.fi-zone', f); let l = lignes(c);
    const refaire = () => { const la = zone.contains(document.activeElement) && document.activeElement, cle = la && (la.getAttribute('href') || la.dataset.vers); poser(zone, manqueDit(c, 9) || listeHtml(c, l)); if (cle) [...$$('a,button', zone)].find((x) => (x.getAttribute('href') || x.dataset.vers) === cle)?.focus({ preventScroll: true }); for (const [de, v] of [['quoi', F.quoi], ['marche', F.monde]]) for (const b of $$(`.fi-filtres [data-${de}]`, f)) { b.setAttribute('aria-pressed', b.dataset[de] === v); if (de === 'quoi') $('small', b).textContent = parQuoi(l, b.dataset.quoi); } };
    const choisir = () => { refaire(); $('.fi-voix', f).textContent = `${l.filter(passe).length} titres`; }, neuf = () => { l = lignes(c); refaire(); }; // du neuf : les filtres et le champ ne bougent pas
    f.addEventListener('input', (e) => { if (e.target.matches('.fi-q input')) { F.q = e.target.value.trim(); F.venu = false; choisir(); } });
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-quoi],[data-marche]'); if (!b) return; if ('quoi' in b.dataset) F.quoi = b.dataset.quoi; else F.monde = b.dataset.marche; choisir(); });
    brancherRelire(f, neuf); const finir = c.vrai ? suivrePresse(f, neuf) : null;
    // un filtre venu de la page d'un actif s'en va avec l'écran
    return () => { finir?.(); if (F.venu) setTimeout(() => { if (F.venu && !document.querySelector('.fe-presse:not(.part)')) Object.assign(F, { q: '', venu: false }); }, 700); };
  },
};
