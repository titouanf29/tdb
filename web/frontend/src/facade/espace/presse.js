// Vos actualités : les nouvelles de vos actifs, la plus récente d'abord. On en touche une, et Nord l'explique : ce qui se passe, ce que ça touche, ce que ça change dans son regard.
import { $, $$, esc, poser, calme, citer, centrer } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { actif, monde } from './compte.js';
import { MOTS, fait } from './lecteur.js';
import { duJour, trier, analyse, coursDuRegard, sujet, bas } from './journal.js';
import { cadran, animer } from './cadran.js';
import { chez, sur } from './reperes.js';
import { epure, brut } from './simple.js';
import { SansCours } from './moteur.js';
import { presseAttendue, lirePresse, suivrePresse } from '../donnees/presse.js';
import { presseSur } from './presse-sur.js';
import { actualites, lesDits, suivisDe, lireLesSiennes, heureDite, jourDit, titreDe } from './actualites.js';
import { attente, filParJour, filCourt, filDe, filCle, manqueDit, brancherRelire } from './fil.js';

/* ---------- un titre, et ce qu'il change ---------- */
const souligne = (l) => { let r = '', k = 0; for (const [i, j, c] of l.marques) { r += `${esc(l.t.slice(k, i))}<mark class="m-${c}">${esc(l.t.slice(i, j))}</mark>`; k = j; } return r + esc(l.t.slice(k)); };
const muet = (l) => l.contredit || l.doute || (l.prevu && !l.surprise), sens = (l, id) => (muet(l) ? 0 : l.touche[id]?.[0] || 0);
// l'effet, et sur quoi : « peut faire monter l'or ». Jamais une certitude
const pousse = (s, id) => `peut faire ${s > 0 ? 'monter' : 'baisser'} ${bas(actif(id))}`;
const mot = (l, id) => { const s = l.touche[id]?.[0] || 0; return fait(l, id) ? `${bas(actif(id))} a déjà ${s > 0 ? 'monté' : 'baissé'}` : l.contredit ? 'pas confirmé' : l.doute ? (s ? `${pousse(s, id)}, si c’est confirmé` : 'pas encore sûr') : l.prevu && !l.surprise ? 'déjà dans le prix' : s ? pousse(s, id) : l.cite ? `parle ${chez(actif(id))}` : `${bas(actif(id))} : ${MOTS[0]}`; };
const fleche = (s) => icone(s > 0 ? 'monte' : s < 0 ? 'baisse' : 'egal'), teinte = (s) => (s > 0 ? 'plus' : s < 0 ? 'moins' : 'egal');
export const effet = (l, id) => { const s = sens(l, id); return `<small class="pr-effet ${teinte(s)}">${fleche(s)}<span>${mot(l, id)}</span></small>`; };
const POURQUOI_PAS = (l, id) => (fait(l, id) ? 'Le prix a déjà bougé : je ne change rien.' : l.contredit ? 'Ça ne se confirme pas : je ne change rien.' : l.doute ? 'Pas encore confirmé : je ne change rien.' : l.prevu && !l.surprise ? 'Tout le monde s’y attendait : je ne change rien.' : sens(l, id) ? '' : l.cite ? 'Le titre ne dit pas ce qui change : je ne change rien.' : 'Je ne sais pas de quel côté ça ira : je ne change rien.');
// sans ses cours, pas d'aiguille : la phrase suffit
const regard = (c, x, id) => { let an; try { an = analyse(c, id, [x]); } catch (e) { if (!(e instanceof SansCours)) throw e; return `<h4>Pour ${bas(actif(id))}</h4><p class="pr-nouvelle">${effet(x.l, id)}</p>`; } const pas = POURQUOI_PAS(x.l, id), a = pas ? an.de : an.a; return `<h4>Mon regard sur ${bas(actif(id))}</h4><p class="pr-nouvelle">La nouvelle : ${effet(x.l, id)}</p>${cadran(an.de, a, pas || an.dit)}${a === an.de ? '' : '<p class="pr-legende"><i></i>sans cette nouvelle</p>'}`; };
const SAVOIR = (l) => l.verifie || (l.doute ? 'Le titre dit « pourrait » ou « selon des sources ». Une rumeur ne bouge rien chez moi.' : l.prevu && !l.surprise ? 'Quand tout le monde sait déjà, le prix a déjà bougé.' : '');
const etape = (i, h, corps) => `<li><i>${icone(i)}</i><div><h4>${h}</h4>${corps}</div></li>`;
/** Ce que Nord a lu : j'ai compris, puis les actifs touchés (à toucher, pour voir l'aiguille de chacun). */
export function lecture(c, x, ici = x.eux[0]) {
  const l = x.l; if (!x.pour) return `<div class="pr-non"><p>${esc(x.vague ? 'Le titre seul ne dit pas ce que ça change. L’article le dira mieux.' : x.dit)}</p></div>`; const n = x.eux.length - 4, dit = `${x.depeche ? '' : `<b>${esc(l.quoi)}</b> `}${esc(l.parce)}`;
  return `<ol class="pr-pas">${dit ? etape('oeil', 'J’ai compris', `<p>${dit}</p>`) : ''}${etape('courbe', 'Ça touche', `<div class="pr-touche" role="group" aria-label="Choisir l’actif à regarder">${x.eux.slice(0, 4).map((id) => `<button type="button" data-sur="${id}" aria-pressed="${id === ici}" aria-label="${actif(id).n}, ${mot(l, id)}">${jeton(actif(id))}<b>${actif(id).n}</b><span class="pr-sens ${teinte(sens(l, id))}">${fleche(sens(l, id))}</span></button>`).join('')}${n > 0 ? `<small>et ${n === 1 ? 'un autre' : `${n} autres`}</small>` : ''}</div>`)}</ol>`;
}
const avis = (c, x, ici = x.eux[0]) => (x.pour ? `<div class="pr-avis">${regard(c, x, ici)}</div>` : '');
/** Ce qu'il a vérifié, avec sa source, ou ce qu'il faut savoir. */
const verifie = (x) => { const l = x.l, su = x.pour ? SAVOIR(l) : ''; return su ? `<ol class="pr-pas pr-su">${etape('loupe', l.source ? 'J’ai vérifié' : 'À savoir', `<p>${esc(su)}${l.source ? ` <a href="${l.source[1]}" target="_blank" rel="noopener">${l.source[0]}</a>` : ''}</p>`)}</ol>` : ''; };
/** Les pas arrivent un par un, puis l'aiguille bouge. */
function derouler(z, ctx, x) {
  const l = $$('.pr-pas:not(.pr-su)>li', z), av = $('.pr-avis', z), su = $('.pr-su', z), an = av && $('.pr-cadran', av), pas = calme.matches ? 0 : 420; if (pas) [...l, av || $('.pr-non', z), su].filter(Boolean).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: i * pas, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }));
  if (an) { animer(an, l.length * pas + 460); setTimeout(() => z.isConnected && ctx.humeur(an.dataset.a === an.dataset.de ? 'fier' : +an.dataset.a > +an.dataset.de ? 'joie' : 'guette', 1, 1.8), l.length * pas + 700); } else ctx.humeur('calme', 1, 1.4);
}
/* toucher un actif change le cadran, sans quitter le titre */
const brancherLecture = (z, ctx, x) => z.addEventListener('click', (e) => { const b = e.target.closest('[data-sur]'); if (!b) return; for (const y of $$('[data-sur]', z)) y.setAttribute('aria-pressed', y === b); const id = b.dataset.sur; ctx.avec([coursDuRegard(ctx.c, id)], () => { if (b.getAttribute('aria-pressed') !== 'true' || !b.isConnected) return; poser($('.pr-avis', z), regard(ctx.c, x, id)); animer(z, 260); }); const v = $('[data-voir]', z); if (v) { v.dataset.vers = `actif/${id}`; v.textContent = `Voir ${bas(actif(id))}`; } });

/** Pour qui débute : deux phrases, sans un mot de métier. */
export function enClair(x, id) {
  const l = x.l, s = l.touche[id]?.[0] || 0, a = actif(id), deja = fait(l, id), monte = s > 0 ? 'monté' : 'baissé'; if (deja && (l.constat || l.contredit || l.doute || l.prevu)) return `<b>${sujet(a)} a ${monte}.</b> C’est déjà fait : le prix que vous voyez en tient compte.`;
  if (l.contredit) return '<b>Je n’ai pas pu le confirmer.</b> Mieux vaut attendre.'; if (l.doute) return '<b>Ce n’est pas encore fait.</b> Le titre parle de ce qui pourrait arriver.'; if (l.prevu && !l.surprise) return '<b>Tout le monde s’y attendait.</b> Le prix a sans doute déjà bougé avant.';
  return `${x.depeche ? '' : `<b>${esc(l.quoi)}</b> `}${esc(l.parce)}${deja ? ` Le prix a déjà ${monte}.` : s ? ` Ça ${pousse(s, id)}.` : ''}`;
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
  if (id && x.eux.includes(id)) x.eux = [id, ...x.eux.filter((y) => y !== id)]; const un = x.eux[0], simple = epure(c), voir = x.pour && ctx.racine.dataset.ecran !== 'actif' ? `<button type="button" class="${x.lien ? 'lien-simple' : 'bouton petit'}" data-voir data-vers="actif/${un}">Voir ${bas(actif(un))}</button>` : '';
  const corps = simple && x.pour ? `<p class="pr-clair">${enClair(x, un)}</p>` : `${lecture(c, x)}${avis(c, x)}${verifie(x)}`;
  const ouvrir = () => ctx.tiroir(`${x.source ? `<small class="pr-exemple">${esc(x.source)}, ${x.h}</small>` : ''}<h2 class="pr-titre" tabindex="-1">${x.depeche ? esc(x.quoi) : souligne(x.l)}</h2><div class="pr-corps">${corps}</div><div class="pr-pied">${x.lien ? `<a class="bouton petit" href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article</a>` : ''}${voir}${x.pour ? '<p class="doux">C’est un constat, pas une consigne.</p>' : ''}</div>`, { classe: 't-lecture', monter(d) { brancherLecture(d, ctx, x); setTimeout(() => d.isConnected && derouler($('.pr-corps', d), ctx, x), calme.matches ? 0 : 260); } });
  if (x.pour && !simple) ctx.avec([coursDuRegard(c, un)], ouvrir); else ouvrir();
}
export const lireTitres = (ctx) => (e) => { const b = e.target.closest('[data-lire]'); if (b) ouvrirLecture(ctx, b.dataset.lire, b.dataset.id); };

/* ---------- une ligne de la liste ---------- */
const autres = (n) => (n > 1 ? ` et ${n} autres` : n > 0 ? ' et 1 autre' : ''), photo = (a) => (a ? jeton(a) : `<span class="jeton ac-sans" aria-hidden="true">${icone('presse')}</span>`);
const bouton = (x, dedans) => `<button type="button" class="ac-l" data-lire="${esc(x.id || x.t)}"${x.ids[0] ? ` data-id="${esc(x.ids[0])}"` : ''}>${dedans}</button>`;
// qui et quand : « Nvidia et 1 autre, 8 h 20 ». Sur la page d'un actif, son nom ne se répète pas
const qui = (x, seule, chezLui) => { const a = actif(x.ids[0]); return `<small class="ac-qui">${[chezLui || !a ? '' : esc(a.n) + autres(x.ids.length - 1), heureDite(x, seule)].filter(Boolean).join(', ')}</small>`; };
const article = (x) => (x.lien ? `<a class="ps-lire" href="${esc(x.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article<span class="invisible"> « ${citer(esc(titreDe(x)))} », nouvel onglet</span></a>` : '');
const dessous = (c, x) => { const id = x.ids[0]; if (!id || x.vague) return ''; if (!epure(c)) return x.l.touche[id]?.[0] || x.l.contredit || x.l.doute || x.l.prevu ? effet(x.l, id) : ''; /* rien à en dire encore : la ligne se tait */ const t = enBref(x, id); return t ? `<span class="ac-dit">${esc(t)}</span>` : ''; };
const une = (c, x, chezLui) => `<li class="ac-une">${bouton(x, `${chezLui ? '' : photo(actif(x.ids[0]))}<span>${qui(x, chezLui, chezLui)}<b>${esc(titreDe(x))}</b>${dessous(c, x)}</span>`)}<p class="ac-bas"><small>${esc(x.source || '')}</small>${article(x)}</p></li>`;
const courte = (x) => `<li>${bouton(x, `${photo(actif(x.ids[0]))}<span>${qui(x, true)}<b>${esc(titreDe(x))}</b></span>`)}</li>`;

/* ---------- sur la page d'un actif : toujours au même endroit, trois nouvelles au plus ---------- */
const cherches = new Set(); // les actifs dont on a fini de chercher les nouvelles
export function cartePourquoi(c, a) {
  const l = actualites(c, a.id), attend = c.vrai && !l.length && (presseAttendue() || !cherches.has(a.id));
  return `<section class="carte pr-pourquoi"><div class="tete-bloc"><h2>Actualités</h2>${l.length ? `<button type="button" class="lien-simple" data-vers="presse/${esc(a.id)}">Tout voir</button>` : ''}</div>${attend ? attente(2) : !l.length ? `<p class="doux">Rien de neuf ${esc(sur(a))}.</p><button type="button" class="lien-simple" data-vers="presse">Vos autres actualités</button>` : brut(c) ? filDe(c, a) : `<ul class="ac-liste dedans">${l.slice(0, 3).map((x) => une(c, x, true)).join('')}</ul>`}</section>`;
}
/** Ses nouvelles arrivent souvent après la page : f est appelée quand la carte a changé, et seulement alors. Rend le ménage. */
export function suivrePourquoi(el, ctx, a, f) {
  if (!ctx.c.vrai) return undefined; let dit = cartePourquoi(ctx.c, a); const refaire = () => { if (!el.isConnected) return; const h = cartePourquoi(ctx.c, a); if (h === dit) return; dit = h; f(h); };
  lireLesSiennes(ctx.c, a.id).then(() => { cherches.add(a.id); refaire(); }); return suivrePresse(el, refaire);
}
/* ---------- sur l'accueil : trois, et la porte de la page ---------- */
export function blocPresse(c) {
  const l = actualites(c).slice(0, 3), m = l.length ? '' : manqueDit(c, 3), tout = '<button type="button" class="lien-simple" data-vers="presse">Tout voir</button>';
  return `<div class="tete-bloc"><h3>Vos actualités</h3>${l.length ? tout : ''}</div>${m || (l.length ? `<ul class="ac-courtes">${l.map(courte).join('')}</ul>` : '<p class="doux">Rien de neuf sur vos actifs.</p><button type="button" class="lien-simple" data-vers="presse/tout">Voir toutes les actualités</button>')}`;
}
export function vivreBloc(r, ctx, html) { const f = () => { if (r.isConnected) { poser(r, html(ctx.c)); ctx.garnir(r); } }; r.addEventListener('click', lireTitres(ctx)); brancherRelire(r, f); if (ctx.c.vrai) { suivrePresse(r, f); lireLesSiennes(ctx.c).then((neuf) => neuf && f()); } }

/* ---------- la page ---------- */
const PAGE = 40, V = { quoi: '', n: PAGE, cherche: false }, connu = (q) => q === 'tout' || !!actif(q); // ce que l'on a choisi de lire : en y revenant, on le retrouve
const siens = (c) => suivisDe(c).length > 0, PHRASE = 'Toutes les actualités, choisies selon vos actifs.';
function choix(c) {
  const l = lesDits(c).slice(0, 12), b = (q, dedans, couleur) => `<button type="button" data-actu="${esc(q)}" aria-pressed="${V.quoi === q}"${couleur ? '' : ' class="nue"'}>${dedans}</button>`; if (V.quoi && V.quoi !== 'tout' && !l.includes(V.quoi)) l.unshift(V.quoi);
  return `<div class="pastilles ac-choix" role="group" aria-label="Choisir les actualités">${b('', siens(c) ? 'Vos actifs' : esc(monde(c.ici).court))}${b('tout', 'Tout')}${l.map((id) => b(id, `${jeton(actif(id))}<span>${esc(actif(id).n)}</span>`, true)).join('')}</div>`;
}
const VIDE = (c) => (V.quoi === 'tout' ? 'Aucune actualité pour l’instant.' : V.quoi ? `Rien de neuf ${sur(actif(V.quoi))}.` : 'Rien de neuf sur vos actifs.');
function liste(c) {
  const l = actualites(c, V.quoi); if (!l.length) return `<section class="carte ac-rien">${V.cherche ? attente(4) : manqueDit(c, 4) || `<i class="photo" data-humeur="dort" aria-hidden="true"></i><p>${esc(VIDE(c))}</p>${V.quoi === 'tout' ? '' : '<button type="button" class="bouton encre petit" data-actu="tout">Voir toutes les actualités</button>'}`}</section>`;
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
const chercher = (ctx) => { const q = V.quoi; if (!ctx.c.vrai || q === 'tout') return; V.cherche = true; redessiner(ctx); lireLesSiennes(ctx.c, q).then(() => { if (V.quoi === q) { V.cherche = false; redessiner(ctx); } }); };
function choisir(ctx, q) {
  V.quoi = q; V.n = PAGE; V.cherche = false; const z = $('.e-presse:not(.part) .ac-choix', ctx.racine), b = z && $(`[data-actu="${CSS.escape(q)}"]`, z); if (z && !b) { ctx.rafraichir(); return; }
  if (z) { for (const x of $$('[data-actu]', z)) x.setAttribute('aria-pressed', x === b); centrer(z, b, true); } redessiner(ctx, true); chercher(ctx); if (scrollY > 260) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' });
}
export const presse = {
  titre: 'Vos actualités', classe: 'e-marches e-presse', neuf() { V.quoi = ''; V.n = PAGE; V.cherche = false; },
  explique: (c) => { const n = actualites(c, V.quoi).length; return n ? `${n > 1 ? `${n} nouvelles` : 'Une nouvelle'}. Touchez-en une, je vous l’explique.` : 'Je vous préviens ici dès qu’il y a du neuf.'; },
  bande(c, quoi) { if (connu(quoi)) V.quoi = quoi; return `<div class="m-mots"><h1 tabindex="-1">Vos actualités</h1><p class="sous">${PHRASE}</p></div>${choix(c)}${brut(c) ? '' : '<div class="debout"><p class="mot-nord">Touchez une nouvelle,\nje vous l’explique.</p><i class="place-nord" data-ry="-.2"></i></div>'}`; },
  feuille: (c) => `${siens(c) ? '' : `<p class="ac-sans-suivi">Vous ne suivez encore aucun actif. Voici les nouvelles du marché « ${esc(monde(c.ici).court)} ».</p>`}<div class="ac-zone">${liste(c)}</div><button type="button" class="bouton encre m-tous" data-chercher>${siens(c) ? 'Suivre un autre actif' : 'Choisir mes actifs'}</button><p class="pied-e">${c.vrai ? 'Nord lit les titres, pas les articles : ouvrez-les avant de vous faire une idée.' : 'De vraies nouvelles, dites avec nos mots. Sur votre compte, la liste se renouvelle toute la journée.'} Rien ici n’est un conseil d’investissement.${brut(c) ? `<span class="fi-cles">${filCle()}</span>` : ''}</p>`,
  monter(z, ctx) { if (ctx.c.vrai) ctx.signaler('presse'); z.addEventListener('click', (e) => { const b = e.target.closest('[data-actu]'); if (b && b.dataset.actu !== V.quoi) choisir(ctx, b.dataset.actu); }); },
  monterFeuille(f, ctx, quoi, titre) {
    const c = ctx.c; f.addEventListener('click', (e) => { const b = e.target.closest('[data-actu]'); if (b) choisir(ctx, b.dataset.actu); else if (e.target.closest('[data-plus]')) { V.n += PAGE; redessiner(ctx); } else lireTitres(ctx)(e); }); brancherRelire(f, () => redessiner(ctx));
    // « presse/lire/un titre » : on attend les titres, puis la lecture s'ouvre
    if (quoi === 'lire') { const faire = () => setTimeout(() => $('.fe-presse:not(.part)', ctx.racine) && presse.geste(ctx, quoi, titre), calme.matches ? 0 : 700); if (c.vrai && presseAttendue()) lirePresse().then(faire); else faire(); }
    chercher(ctx); return c.vrai ? suivrePresse(f, () => redessiner(ctx)) : undefined;
  },
  geste(ctx, quoi, titre) { if (quoi === 'lire' && titre) { try { ouvrirLecture(ctx, decodeURIComponent(titre)); } catch { /* une adresse abîmée */ } } else if (connu(quoi)) choisir(ctx, quoi); },
  autour: (c) => (brut(c) ? [] : [['.ac-zone', 'Une nouvelle ne dit pas\nce que le prix fera.']]),
};
export { filCourt };
