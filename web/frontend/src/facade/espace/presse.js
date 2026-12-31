// Vos actualités : les nouvelles de vos actifs, la plus récente d'abord. On en touche une, et Nord l'explique : ce qui se passe, puis, en une phrase, ce que ça peut faire au prix.
import { $, $$, esc, poser, calme, citer, centrer } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { actif, monde } from './compte.js';
import { MOTS, fait } from './lecteur.js';
import { duJour, trier, bas } from './journal.js';
import { chez, sur } from './reperes.js';
import { epure, brut } from './simple.js';
import { suivreUnActif } from './marches.js';
import { presseAttendue, lirePresse, suivrePresse } from '../donnees/presse.js';
import { presseSur } from './presse-sur.js';
import { actualites, lesDits, suivisDe, lireLesSiennes, heureDite, jourDit, titreDe, enAnglais } from './actualites.js';
import { attente, filParJour, filCourt, filDe, manqueDit, brancherRelire } from './fil.js';

/* ---------- un titre, et ce qu'il change ---------- */
const souligne = (l) => { let r = '', k = 0; for (const [i, j, c] of l.marques) { r += `${esc(l.t.slice(k, i))}<mark class="m-${c}">${esc(l.t.slice(i, j))}</mark>`; k = j; } return r + esc(l.t.slice(k)); };
const muet = (l) => l.contredit || l.doute || (l.prevu && !l.surprise), sens = (l, id) => (muet(l) ? 0 : l.touche[id]?.[0] || 0);
// l'effet, et sur quoi : « peut faire monter l'or ». Jamais une certitude
const pousse = (s, id) => `peut faire ${s > 0 ? 'monter' : 'baisser'} ${bas(actif(id))}`;
const mot = (l, id) => { const s = l.touche[id]?.[0] || 0; return fait(l, id) ? `${bas(actif(id))} a déjà ${s > 0 ? 'monté' : 'baissé'}` : l.contredit ? 'pas confirmé' : l.doute ? (s ? `${pousse(s, id)}, si c’est confirmé` : 'pas encore sûr') : l.prevu && !l.surprise ? 'déjà dans le prix' : s ? pousse(s, id) : l.cite ? `parle ${chez(actif(id))}` : `${bas(actif(id))} : ${MOTS[0]}`; };
const fleche = (s) => icone(s > 0 ? 'monte' : s < 0 ? 'baisse' : 'egal'), teinte = (s) => (s > 0 ? 'plus' : s < 0 ? 'moins' : 'egal');
export const effet = (l, id) => { const s = sens(l, id); return `<small class="pr-effet ${teinte(s)}">${fleche(s)}<span>${mot(l, id)}</span></small>`; };
/** Ce que la nouvelle peut faire au prix, en une phrase. Quand on ne le sait pas, on le dit. */
function suite(l, id) {
  const s = l.touche[id]?.[0] || 0, a = actif(id);
  if (fait(l, id)) return `Le prix ${chez(a)} a déjà ${s > 0 ? 'monté' : 'baissé'}.`; if (l.contredit) return 'Je n’ai pas pu le confirmer : mieux vaut attendre.'; if (l.doute) return 'Ce n’est pas encore fait : le titre parle de ce qui pourrait arriver.';
  if (l.prevu && !l.surprise) return 'Tout le monde s’y attendait : le prix a sans doute déjà bougé.'; return s ? `Cette nouvelle ${pousse(s, id)}.` : l.cite ? '' : 'Personne ne sait de quel côté le prix ira.';
}
// ceux qu'elle touche aussi : « Elle touche aussi Nvidia et l'or. » Qui débute n'en lit qu'un
const etEux = (x) => { const l = x.eux.slice(1, 4).map((id) => bas(actif(id))); return l.length ? `<p class="pr-aussi">Elle touche aussi ${l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0]}.</p>` : ''; };
/** Nord explique : ce qui se passe, ce que ça peut faire, et ce qu'il a vérifié ailleurs. */
export function explication(c, x, id) {
  const l = x.l, deux = (a, b) => `<p class="pr-clair">${a}</p>${b}`; if (!x.pour) return deux(esc(x.vague ? 'Le titre seul ne dit pas ce que ça change. L’article le dira mieux.' : x.dit), '');
  const s = sens(l, id), dit = suite(l, id), su = l.verifie ? `<p class="pr-su">${esc(l.verifie)}${l.source ? ` <a href="${l.source[1]}" target="_blank" rel="noopener">${l.source[0]}</a>` : ''}</p>` : '';
  return deux(`${x.depeche ? '' : `<b>${esc(l.quoi)}</b> `}${esc(l.parce)}`, `${dit ? `<p class="pr-effet ${teinte(s)}">${fleche(s)}<span>${dit}</span></p>` : ''}${su}${epure(c) ? '' : etEux(x)}`);
}
/** Dans la liste, une seule phrase suffit : ce que la nouvelle peut changer. */
function enBref(x, id) {
  const l = x.l, s = l.touche[id]?.[0] || 0; if (fait(l, id)) return `Le prix a déjà ${s > 0 ? 'monté' : 'baissé'}.`; if (l.contredit) return 'Je n’ai pas pu le confirmer.'; if (l.doute) return 'Ce n’est pas encore fait.'; if (l.prevu && !l.surprise) return 'Tout le monde s’y attendait.';
  return l.cite ? '' : l.parce || (s ? `Ça ${pousse(s, id)}.` : '');
}

/** Nord explique une nouvelle, avec son journal, son heure et son lien. cle : celle de la ligne touchée, ou un titre entier. Une dépêche n'y montre que nos mots. */
export function ouvrirLecture(ctx, cle, id) {
  const c = ctx.c, elle = (y) => y.id === cle || y.t === cle, la = (id && presseSur(c, id, 7, true, 40).find(elle)) || duJour(c).find(elle) || null, lu = la ? la.l : cle; let x;
  if (la?.depeche) x = { ...la, pour: !la.vague, eux: [id] }; else if (la?.pour) x = { ...la }; else { const t = trier(c, lu); x = { ...la, ...(t.pour ? t : trier(c, lu, true)) }; }
  if (id && x.eux.includes(id)) x.eux = [id, ...x.eux.filter((y) => y !== id)]; const un = x.eux[0], voir = x.pour && ctx.racine.dataset.ecran !== 'actif' ? `<button type="button" class="${x.lien ? 'lien-simple' : 'bouton petit'}" data-voir data-vers="actif/${un}">Voir ${bas(actif(un))}</button>` : '';
  ctx.tiroir(`${x.source ? `<small class="pr-exemple">${esc(x.source)}, ${x.h}</small>` : ''}<h2 class="pr-titre" tabindex="-1">${x.depeche ? esc(x.quoi) : souligne(x.l)}</h2><div class="pr-corps">${explication(c, x, un)}</div><div class="pr-pied">${x.lien ? `<a class="bouton petit" href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article${enAnglais(x) ? ', en anglais' : ''}</a>` : ''}${voir}${x.pour ? '<p class="doux">C’est un constat, pas une consigne.</p>' : ''}</div>`, { classe: 't-lecture', monter() { const s = x.pour ? sens(x.l, un) : 0; ctx.humeur(s > 0 ? 'joie' : s < 0 ? 'guette' : 'calme', 1, 1.6); } });
}
export const lireTitres = (ctx) => (e) => { const b = e.target.closest('[data-lire]'); if (b) ouvrirLecture(ctx, b.dataset.lire, b.dataset.id); };

/* ---------- une ligne de la liste ---------- */
const autres = (n) => (n > 1 ? ` et ${n} autres` : n > 0 ? ' et 1 autre' : ''), photo = (a) => (a ? jeton(a) : `<span class="jeton ac-sans" aria-hidden="true">${icone('presse')}</span>`);
const bouton = (x, dedans) => `<button type="button" class="ac-l" data-lire="${esc(x.id || x.t)}"${x.ids[0] ? ` data-id="${esc(x.ids[0])}"` : ''}>${dedans}</button>`;
// qui et quand : « Nvidia et 1 autre, 8 h 20 ». Sur la page d'un actif, son nom ne se répète pas
const qui = (x, seule, chezLui) => { const a = actif(x.ids[0]); return `<small class="ac-qui">${[chezLui || !a ? '' : esc(a.n) + autres(x.ids.length - 1), heureDite(x, seule)].filter(Boolean).join(', ')}</small>`; };
const article = (x) => (x.lien ? `<a class="ps-lire" href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article${enAnglais(x) ? ', en anglais' : ''}<span class="invisible"> « ${citer(esc(titreDe(x)))} », nouvel onglet</span></a>` : '');
const dessous = (c, x) => { const id = x.ids[0]; if (!id || x.vague) return ''; if (!epure(c)) return x.l.touche[id]?.[0] || x.l.contredit || x.l.doute || x.l.prevu ? effet(x.l, id) : ''; /* rien à en dire encore : la ligne se tait */ const t = enBref(x, id); return t ? `<span class="ac-dit">${esc(t)}</span>` : ''; };
const une = (c, x, chezLui) => `<li class="ac-une">${bouton(x, `${chezLui ? '' : photo(actif(x.ids[0]))}<span>${qui(x, chezLui, chezLui)}<b>${esc(titreDe(x))}</b>${dessous(c, x)}</span>`)}<p class="ac-bas"><small>${esc(x.source || '')}</small>${article(x)}</p></li>`;
const courte = (x) => `<li>${bouton(x, `${photo(actif(x.ids[0]))}<span>${qui(x, true)}<b>${esc(titreDe(x))}</b></span>`)}</li>`;

/* ---------- sur la page d'un actif : toujours au même endroit, trois nouvelles au plus ---------- */
export function cartePourquoi(c, a) {
  const l = actualites(c, a.id), manque = l.length ? '' : manqueDit(c, 2, a.id);
  return `<section class="carte pr-pourquoi"><div class="tete-bloc"><h2>Actualités</h2>${l.length ? `<button type="button" class="lien-simple" data-vers="presse/${esc(a.id)}">Tout voir</button>` : ''}</div>${manque || (!l.length ? `<p class="doux">Rien de neuf ${esc(sur(a))}.</p><button type="button" class="lien-simple" data-vers="presse">Vos autres actualités</button>` : brut(c) ? filDe(c, a) : `<ul class="ac-liste dedans">${l.slice(0, 3).map((x) => une(c, x, true)).join('')}</ul>`)}</section>`;
}
/** Ses nouvelles arrivent souvent après la page : f est appelée quand la carte a changé, et seulement alors. Rend le ménage. */
export function suivrePourquoi(el, ctx, a, f) {
  if (!ctx.c.vrai) return undefined; let dit = cartePourquoi(ctx.c, a); const refaire = () => { if (!el.isConnected) return; const h = cartePourquoi(ctx.c, a); if (h === dit) return; dit = h; f(h); }, lire = () => lireLesSiennes(ctx.c, a.id).then(refaire);
  brancherRelire(el, () => { dit = ''; return lire(); }); lire(); return suivrePresse(el, refaire);
}
/* ---------- sur l'accueil : trois, et la porte de la page ---------- */
export function blocPresse(c) {
  const l = actualites(c).slice(0, 3), m = l.length ? '' : manqueDit(c, 3), tout = '<button type="button" class="lien-simple" data-vers="presse">Tout voir</button>';
  return `<div class="tete-bloc"><h3>Vos actualités</h3>${l.length ? tout : ''}</div>${m || (l.length ? `<ul class="ac-courtes">${l.map(courte).join('')}</ul>` : '<p class="doux">Rien de neuf sur vos actifs.</p><button type="button" class="lien-simple" data-vers="presse/tout">Voir toutes les actualités</button>')}`;
}
/** Rend de quoi le refaire : la personne a changé de marché, et ses nouvelles avec. */
export function vivreBloc(r, ctx, html) {
  let dit = html(ctx.c); const f = () => { const h = html(ctx.c); if (!r.isConnected || h === dit) return; dit = h; poser(r, h); ctx.garnir(r); }, lire = () => lireLesSiennes(ctx.c).then(f);
  r.addEventListener('click', lireTitres(ctx)); brancherRelire(r, () => { dit = ''; return lire(); }); if (!ctx.c.vrai) return undefined; suivrePresse(r, f); lire(); return () => { dit = html(ctx.c); lire(); };
}

/* ---------- la page ---------- */
const PAGE = 40, V = { quoi: '', n: PAGE, cherche: false }, connu = (q) => q === 'tout' || !!actif(q); // ce que l'on a choisi de lire : en y revenant, on le retrouve
const siens = (c) => suivisDe(c).length > 0, phrase = (c) => (V.quoi === 'tout' ? 'Toutes les actualités, sur tous les marchés.' : V.quoi ? `Toutes les actualités ${sur(actif(V.quoi))}.` : siens(c) ? 'Toutes les actualités, choisies selon vos actifs.' : `Toutes les actualités du marché « ${esc(monde(c.ici).court)} ».`);
function choix(c) {
  const l = lesDits(c).slice(0, 12), b = (q, dedans, couleur) => `<button type="button" data-actu="${esc(q)}" aria-pressed="${V.quoi === q}"${couleur ? '' : ' class="nue"'}>${dedans}</button>`; if (V.quoi && V.quoi !== 'tout' && !l.includes(V.quoi)) l.unshift(V.quoi);
  return `<div class="pastilles ac-choix" role="group" aria-label="Choisir les actualités">${b('', siens(c) ? 'Vos actifs' : esc(monde(c.ici).court))}${b('tout', 'Tout')}${l.map((id) => b(id, `${jeton(actif(id))}<span>${esc(actif(id).n)}</span>`, true)).join('')}</div>`;
}
const VIDE = (c) => (V.quoi === 'tout' ? 'Aucune actualité pour l’instant.' : V.quoi ? `Rien de neuf ${sur(actif(V.quoi))}.` : 'Rien de neuf sur vos actifs.');
function liste(c) {
  const l = actualites(c, V.quoi); if (!l.length) return `<section class="carte ac-rien">${V.cherche ? attente(4) : manqueDit(c, 4, V.quoi) || `<i class="photo" data-humeur="dort" aria-hidden="true"></i><p>${esc(VIDE(c))}</p>${V.quoi === 'tout' ? '' : '<button type="button" class="bouton encre petit" data-actu="tout">Voir toutes les actualités</button>'}`}</section>`;
  const la = l.slice(0, V.n), plus = l.length > V.n ? '<button type="button" class="bouton encre petit ac-plus" data-plus>En voir plus</button>' : ''; if (brut(c)) return filParJour(la) + plus;
  const jours = []; for (const x of la) { const j = jourDit(x), d = jours[jours.length - 1]; if (d && d[0] === j) d[1].push(x); else jours.push([j, [x]]); }
  return jours.map(([j, x]) => `<section class="ac-j"><h2 class="ac-jour">${j}</h2><ul class="ac-liste">${x.map((y) => une(c, y)).join('')}</ul></section>`).join('') + plus;
}
const zoneDe = (ctx) => $('.fe-presse:not(.part) .ac-zone', ctx.racine);
// la liste se redessine quand elle a changé ; qui était dessus au clavier y reste
function redessiner(ctx, doux) {
  const h = zoneDe(ctx); if (!h) return; const html = liste(ctx.c); if (h._dit === html) return; const ici = h.contains(document.activeElement) ? document.activeElement.dataset.lire : ''; h._dit = html; poser(h, html); ctx.garnir(h); if (ici) $(`[data-lire="${CSS.escape(ici)}"]`, h)?.focus({ preventScroll: true });
  if (doux && !calme.matches) $$('.ac-une,.fi-l', h).slice(0, 8).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 360, delay: i * 34, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }));
}
const chercher = (ctx) => { const q = V.quoi; if (!ctx.c.vrai || q === 'tout') return undefined; V.cherche = true; redessiner(ctx); return lireLesSiennes(ctx.c, q).then(() => { if (V.quoi === q) { V.cherche = false; redessiner(ctx); } }); };
function choisir(ctx, q) {
  V.quoi = q; V.n = PAGE; V.cherche = false; const s = $('.fe-presse:not(.part) .ac-sans-suivi', ctx.racine); if (s) s.hidden = !!q; const z = $('.e-presse:not(.part) .ac-choix', ctx.racine), b = z && $(`[data-actu="${CSS.escape(q)}"]`, z); if (z && !b) { ctx.rafraichir(); return; }
  if (z) { for (const x of $$('[data-actu]', z)) x.setAttribute('aria-pressed', x === b); centrer(z, b, true); const m = $('.e-presse:not(.part) .m-mots .sous', ctx.racine); if (m) poser(m, phrase(ctx.c)); } redessiner(ctx, true); chercher(ctx); if (scrollY > 260) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });
}
export const presse = {
  titre: 'Vos actualités', classe: 'e-marches e-presse', neuf() { V.quoi = ''; V.n = PAGE; V.cherche = false; }, laisse: () => ({ quoi: V.quoi, n: V.n }), revenu({ quoi = '', n = PAGE }) { V.quoi = quoi; V.n = n; V.cherche = false; }, // on y revient : le même choix, la même longueur
  explique: (c) => { const n = actualites(c, V.quoi).length; return n ? `${n > 1 ? `${n} nouvelles` : 'Une nouvelle'}. Touchez-en une, je vous l’explique.` : 'Je vous préviens ici dès qu’il y a du neuf.'; },
  bande(c, quoi) { if (connu(quoi)) V.quoi = quoi; return `<div class="m-mots"><h1 tabindex="-1">Vos actualités</h1><p class="sous">${phrase(c)}</p></div>${choix(c)}${brut(c) ? '' : '<div class="debout"><p class="mot-nord">Touchez une nouvelle,\nje vous l’explique.</p><i class="place-nord" data-ry="-.2"></i></div>'}`; },
  feuille: (c) => `${siens(c) ? '' : `<p class="ac-sans-suivi"${V.quoi ? ' hidden' : ''}>Vous ne suivez encore aucun actif.</p>`}<div class="ac-zone">${liste(c)}</div><button type="button" class="bouton encre m-tous" data-suivre-un>${siens(c) ? 'Suivre un autre actif' : 'Choisir mes actifs'}</button><p class="pied-e">${c.vrai ? 'Nord lit les titres, pas les articles : ouvrez-les avant de vous faire une idée.' : 'De vraies nouvelles, dites avec nos mots. Sur votre compte, la liste se renouvelle toute la journée.'} Rien ici n’est un conseil d’investissement.</p>`,
  monter(z, ctx) { if (ctx.c.vrai) ctx.signaler('presse'); z.addEventListener('click', (e) => { const b = e.target.closest('[data-actu]'); if (b && b.dataset.actu !== V.quoi) choisir(ctx, b.dataset.actu); }); },
  monterFeuille(f, ctx, quoi, titre) {
    const c = ctx.c; f.addEventListener('click', (e) => { const b = e.target.closest('[data-actu]'); if (e.target.closest('[data-suivre-un]')) suivreUnActif(ctx, () => ctx.rafraichir()); else if (b) choisir(ctx, b.dataset.actu); else if (e.target.closest('[data-plus]')) { V.n += PAGE; redessiner(ctx); } else lireTitres(ctx)(e); }); brancherRelire(f, () => { const h = zoneDe(ctx); if (h) h._dit = ''; if (V.quoi === 'tout') redessiner(ctx); return chercher(ctx); });
    // « presse/lire/un titre » : on attend les titres, puis la lecture s'ouvre
    if (quoi === 'lire') { const faire = () => setTimeout(() => $('.fe-presse:not(.part)', ctx.racine) && presse.geste(ctx, quoi, titre), calme.matches ? 0 : 700); if (c.vrai && presseAttendue()) lirePresse().then(faire); else faire(); }
    chercher(ctx); return c.vrai ? suivrePresse(f, () => redessiner(ctx)) : undefined;
  },
  geste(ctx, quoi, titre) { if (quoi === 'lire' && titre) { try { ouvrirLecture(ctx, decodeURIComponent(titre)); } catch { /* une adresse abîmée */ } } else if (connu(quoi)) choisir(ctx, quoi); },
  autour: (c) => (brut(c) ? [] : [['.ac-zone', 'Une nouvelle ne dit pas\nce que le prix fera.']]),
};
export { filCourt };
