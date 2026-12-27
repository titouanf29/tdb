// Une alerte se montre : où est le prix, où est le seuil, combien de jours ordinaires les séparent, et comment la personne sera prévenue. Elle se change et se retire sur place.
// Sans prix dit, trois seuils qui veulent dire quelque chose, à poser d'un toucher. Chargé à la demande par agir.js.
import { $, esc, poser, typo } from './commun.js';
import { prixDe, prixVoulu, reel } from '../mondes.js';
import { pct, nb } from './compte.js';
import { suite, pivots, ordinaire, manque } from './moteur.js';
import { leJour } from './bougies.js';
import { enPrix, prixEcrit } from './ordres.js';
import { ligneAppareil, brancherAppareil } from './avis.js';
import { sujet, bas } from './reperes.js';
import { enJours } from './personnel.js';
import { epure, brut } from './simple.js';
import { ligne, ecarter, lettre } from './dessins-nord.js';
import { icone } from '../cases.js';
import { refus, inscrire } from './agir.js';

const SEANCES = 126; // six mois de Bourse : au-delà, un creux ne dit plus grand-chose du prix d'aujourd'hui
const lues = (a) => { try { if (manque(a.id, 'a')) return null; const S = suite(a.id, 'j'), o = ordinaire(a.id); return S.n > 20 && o > 0 ? { S, o } : null; } catch { return null; } };
/** Combien de jours ordinaires entre le prix du moment et ce seuil ; null sans ses bougies. */
export const enOrdinaires = (a, px) => { const l = lues(a); return l && a.prix ? Math.abs(px / a.prix - 1) * 100 / l.o : null; };
const rond = (a, v) => +v.toFixed(a.dec);

/** Trois seuils lus sur ses prix : [{ px, quoi: 'sommet' | 'creux' | 'jour', dit, sec }], du plus haut au plus bas. Sans ses prix passés, deux écarts ronds, et on le dit. */
export function seuils(a) {
  const p = a.prix, l = lues(a); if (!l) return [[5, 'plus haut'], [-5, 'plus bas']].map(([k, ou]) => ({ px: rond(a, p * (1 + k / 100)), quoi: 'rond', dit: `Un écart rond, ${ou} : ses prix passés n’arrivent pas, je n’ai pas de repère à vous montrer.`, sec: 'Écart rond, faute d’historique' }));
  const { S, o } = l, de = Math.max(0, S.n - SEANCES), H = S.h.slice(de), L = S.l.slice(de), P = pivots(H, L, 5).reverse(), loin = (x) => Math.abs(x / p - 1) * 100 / o, jour = (i) => leJour(S.t[de + i]);
  // trop près, un seuil sonnerait aussitôt : on veut au moins un bon tiers de jour ordinaire
  const sommet = P.find((x) => x.haut && x.prix > p && loin(x.prix) > .35), creux = P.find((x) => !x.haut && x.prix < p && loin(x.prix) > .35), mx = Math.max(...H), mn = Math.min(...L);
  const haut = sommet ? { px: sommet.prix, dit: `Au-dessus de son dernier sommet, celui du ${jour(sommet.i)}. Le prix n’avait pas réussi à monter plus haut.`, sec: `Dernier sommet, ${jour(sommet.i)}` }
    : loin(mx) > .35 && mx > p ? { px: mx, dit: `Au-dessus de son plus haut de six mois, celui du ${jour(H.indexOf(mx))}.`, sec: `Plus haut de 6 mois, ${jour(H.indexOf(mx))}` } : { px: p * (1 + 2 * o / 100), dit: 'Deux jours ordinaires plus haut : le prix est déjà à son sommet, il n’y a pas de repère au-dessus.', sec: 'Deux jours ordinaires plus haut' };
  const bas2 = creux ? { px: creux.prix, dit: `Sous son dernier creux, celui du ${jour(creux.i)}. La baisse s’était arrêtée là : plus bas, elle reprend.`, sec: `Dernier creux, ${jour(creux.i)}` }
    : loin(mn) > .35 && mn < p ? { px: mn, dit: `Sous son plus bas de six mois, celui du ${jour(L.indexOf(mn))}.`, sec: `Plus bas de 6 mois, ${jour(L.indexOf(mn))}` } : { px: p * (1 - 2 * o / 100), dit: 'Deux jours ordinaires plus bas : le prix est déjà à son creux, il n’y a pas de repère en dessous.', sec: 'Deux jours ordinaires plus bas' };
  // un jour ordinaire plus bas, ou plus haut si le creux est déjà à cette distance
  const k = Math.abs(loin(bas2.px) - 1) < .3 ? 1 : -1, un = { px: p * (1 + k * o / 100), dit: `Un jour ordinaire plus ${k > 0 ? 'haut' : 'bas'}. C’est tout près : elle peut sonner dès demain, sans rien annoncer.`, sec: `Un jour ordinaire plus ${k > 0 ? 'haut' : 'bas'}` };
  return [{ ...haut, quoi: 'sommet' }, { ...bas2, quoi: 'creux' }, { ...un, quoi: 'jour' }].map((x) => ({ ...x, px: rond(a, x.px) })).filter((x, i, t) => x.px > 0 && x.px !== p && t.findIndex((y) => y.px === x.px) === i).sort((x, y) => y.px - x.px);
}

const passe = (y, a) => `${y.sens === 'sous' ? 'passe sous' : 'dépasse'} ${prixVoulu(a, y.px)}`, ecart = (a, px) => (px / a.prix - 1) * 100;
/** « 5,0 % plus bas, soit 2,1 jours ordinaires » */
export function distance(a, px, sec) {
  const k = ecart(a, px), j = enOrdinaires(a, px); return sec ? `${pct(k, 1)}${j === null ? '' : `, ${nb(j, 1)} ATR`}` : `${nb(Math.abs(k), 1)} % plus ${k < 0 ? 'bas' : 'haut'}${j === null ? '' : `, soit ${enJours(j)}`}`;
}
/** Ce que Nord dit avant la carte. change : le seuil vient d'être déplacé. */
export const annoncer = (c, a, y, change) => (brut(c) ? `Alerte ${change ? 'changée' : 'posée'} : ${a.n} ${y.sens === 'sous' ? 'sous' : 'au-dessus de'} ${prixVoulu(a, y.px)}, à ${distance(a, y.px, true)}.` : `${change ? 'Changé' : 'C’est noté'} : je vous préviens quand ${bas(a)} ${passe(y, a)}.`);

/* ---------- le dessin : trois mois de prix, et les seuils en face ---------- */
function dessin(a, niveaux, mini) {
  const entre = 40 * lettre(), haut = Math.max(mini, Math.round(entre * (niveaux.length + 1.2))), l = lues(a), p = a.prix, S = l?.S, de = S ? Math.max(0, S.n - 63) : 0, C = S ? [...S.c.slice(de, -1), p] : [p, p], H = S ? S.h.slice(de) : C, B = S ? S.l.slice(de) : C, v = [...H, ...B, p, ...niveaux.map((x) => x.px)], mn = Math.min(...v), mx = Math.max(...v), m = (mx - mn || p * .02) * .12, y0 = mn - m, y1 = mx + m, Y = (x) => (y1 - x) / (y1 - y0) * 100, point = (x, i) => [i / (C.length - 1) * 100, Y(x)]; // la bande claire va du plus haut au plus bas de chaque jour : un creux se lit là, pas sur la clôture
  const noms = ecarter([...niveaux.map((x) => ({ ...x, y: Y(x.px) })), { px: p, ici: true, y: Y(p) }].sort((x, y) => x.y - y.y), entre / haut * 100);
  return `<div class="al-dessin"><div class="d-champ" style="height:${haut}px" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none">${S ? `<path class="al-ampleur" d="${ligne([...H.map(point), ...B.map(point).reverse()])}Z"/>` : ''}${niveaux.length === 1 ? `<rect class="al-ecart" x="0" width="100" y="${Math.min(Y(p), Y(niveaux[0].px)).toFixed(2)}" height="${Math.abs(Y(p) - Y(niveaux[0].px)).toFixed(2)}"/>` : ''}<path class="d-grille zero" d="M0 ${Y(p).toFixed(2)}H100"/>${niveaux.map((x) => `<path class="al-seuil" d="M0 ${Y(x.px).toFixed(2)}H100"/>`).join('')}${S ? `<path class="d-ligne" d="${ligne(C.map(point))}"/>` : ''}</svg><i class="d-rond" style="left:100%;top:${Y(p).toFixed(2)}%"></i></div>
  <div class="d-bouts" style="height:${haut}px">${noms.map((x) => `<span style="top:${x.y.toFixed(2)}%"><b>${x.ici ? prixDe(a) : prixVoulu(a, x.px)}</b><small>${x.ici ? 'maintenant' : x.nom || 'votre alerte'}</small></span>`).join('')}</div>${S ? '<div class="d-dates" aria-hidden="true"><span style="left:0">il y a trois mois</span></div>' : ''}</div>`;
}

/* ---------- la carte ---------- */
const COMMENT = (c) => (brut(c) ? [`Prix relus toutes les 3 minutes, site fermé compris. ${c.vrai ? 'Une ligne dans la cloche, et une notification sur les appareils que vous avez autorisés.' : 'Chez un inscrit : cloche et notification. Dans cette visite, rien ne part.'} Elle sonne une fois, puis quitte la liste.`]
  : ['Le site relit les prix toutes les 3 minutes, même quand il est fermé.', c.vrai ? 'Vous le lisez dans la cloche, en haut de l’écran, et sur les appareils où vous l’avez permis.' : 'Un inscrit le lit dans la cloche, en haut de l’écran, et sur son téléphone s’il l’a permis. Dans cette visite, rien ne part vraiment.', 'Elle sonne une fois, puis elle s’efface.']);
const saisie = (a, nom, bouton) => `<form class="al-prix" novalidate><label class="champ"><span>${nom}</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="14" enterkeyhint="done" name="prix" placeholder="${esc(nb(a.prix * .95, a.dec))}"></label><button type="submit" class="bouton encre">${bouton}</button><p class="al-non" role="status"></p></form>`;
/** Le prix tapé, ou pourquoi il ne va pas. « -5 % » passe aussi. */
function lirePrix(f, c, a, sauf) {
  const champ = $('input', f), non = $('.al-non', f), x = prixEcrit(champ.value), px = x ? enPrix(a, x) : null, mal = !px ? `Écrivez un prix, par exemple ${nb(a.prix * .95, a.dec)}, ou un écart, « -5 % ».` : refus(c, a, px, 0, sauf); non.textContent = mal ? typo(mal) : ''; if (mal) { champ.setAttribute('aria-invalid', 'true'); champ.focus(); return null; } champ.removeAttribute('aria-invalid'); return px;
}

/** L'alerte posée. y : l'alerte ; titre : ce que la carte annonce elle-même, quand on vient de choisir le seuil ici. */
export function montrer(d, ctx, a, y, titre = '') {
  const c = ctx.c, sec = brut(c), j = enOrdinaires(a, y.px), l = lues(a);
  poser(d, `<div class="n-alerte">${titre ? `<h3 tabindex="-1">${titre}</h3>` : ''}${dessin(a, [y], sec ? 132 : 150)}
    ${sec ? '' : `<p class="al-loin"><b>${maj(distance(a, y.px))}.</b>${l ? ` ${epure(c) ? `Un jour ordinaire, ${bas(a)} bouge de ${nb(l.o, 1)} %. ` : ''}${j < .95 ? 'C’est tout près : elle peut sonner dès aujourd’hui.' : 'Cela ne dit pas quand : le prix peut y aller demain, ou jamais.'}` : ''}</p>`}
    <div class="al-comment"><h3>Comment vous le saurez</h3><ul>${COMMENT(c).map((x) => `<li>${x}</li>`).join('')}</ul>${c.vrai ? `<ul class="avis">${ligneAppareil()}</ul>` : ''}</div>
    <div class="al-gestes"><button type="button" class="bouton clair" data-al-changer aria-expanded="false">Changer le prix</button><button type="button" class="bouton clair" data-al-oter>Retirer</button><button type="button" class="lien-simple" data-vers="accueil/alertes">Voir mes alertes</button></div><div class="al-zone"></div></div>`);
  const r = $('.n-alerte', d), zone = $('.al-zone', r), ici = () => c.alertes.indexOf(y); if (c.vrai) brancherAppareil(r, ctx);
  r.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if ('alChanger' in b.dataset) { const ouvre = !zone.childElementCount; b.setAttribute('aria-expanded', ouvre); poser(zone, ouvre ? saisie(a, 'Le nouveau prix', 'Changer') : ''); $('input', zone)?.focus(); return; }
    if (!('alOter' in b.dataset)) return; const i = ici(); if (i >= 0) { c.alertes.splice(i, 1); ctx.garder(); } ctx.racine.dispatchEvent(new CustomEvent('alertes')); poser(d, `<div class="n-alerte retiree"><p role="status">Alerte retirée : rien ne sonnera si ${bas(a)} ${passe(y, a)}.</p><button type="button" class="bouton clair" data-al-remettre>La remettre</button></div>`);
    $('[data-al-remettre]', d).addEventListener('click', () => { const mal = refus(c, a, y.px, y.sens === 'sous' ? -1 : 1); if (mal) { $('p', d).textContent = typo(mal); return; } montrer(d, ctx, a, inscrire(ctx, a, y.px, y.sens), 'Elle est de nouveau posée.'); $('h3', d).focus({ preventScroll: true }); }); $('[data-al-remettre]', d).focus({ preventScroll: true });
  });
  // changer le prix, c'est poser une alerte neuve à la place : l'ancienne garde sinon son numéro chez le serveur, et son ancien seuil
  r.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); const px = lirePrix(e.target, c, a, y); if (px === null) return; const i = ici(); if (i >= 0) c.alertes.splice(i, 1); const n = inscrire(ctx, a, px, px < a.prix ? 'sous' : 'sur', Math.max(0, i)); montrer(d, ctx, a, n, annoncer(c, a, n, true)); $('h3', d).focus({ preventScroll: true }); });
}
const maj = (t) => t[0].toUpperCase() + t.slice(1);

/** Sans prix dit : trois seuils expliqués, à poser d'un toucher, ou le sien. */
export function choisir(d, ctx, a) {
  const c = ctx.c, sec = brut(c), l = seuils(a), noms = { sommet: 'dernier sommet', creux: 'dernier creux', jour: 'un jour ordinaire', rond: 'écart rond' };
  poser(d, `<div class="n-alerte">${dessin(a, l.map((x) => ({ px: x.px, nom: noms[x.quoi] })), sec ? 168 : 186)}
    <ul class="al-choix">${l.map((x) => { const s = x.px < a.prix ? 'sous' : 'sur', mal = refus(c, a, x.px, 0); return `<li><button type="button" data-al-px="${x.px}"${mal ? ' disabled' : ''}><span><b>${s === 'sous' ? 'Sous' : 'Au-dessus de'} ${prixVoulu(a, x.px)}</b><small>${mal || (sec ? x.sec : x.dit)}</small></span><em>${sec ? distance(a, x.px, true) : maj(distance(a, x.px))}</em>${icone('cloche')}</button></li>`; }).join('')}</ul>
    ${saisie(a, 'Ou le vôtre', 'Me prévenir')}</div>`);
  // les seuils partis, la phrase qui les annonçait part aussi : il ne reste d'elle que le prix du moment
  const pose = (px) => { const y = inscrire(ctx, a, px, px < a.prix ? 'sous' : 'sur'), dit = d.previousElementSibling; if (dit?.matches('p')) dit.textContent = typo(auPrix(c, a)); montrer(d, ctx, a, y, annoncer(c, a, y)); $('h3', d).focus({ preventScroll: true }); ctx.humeur('guette', 1, 1.6); };
  const r = $('.n-alerte', d); r.addEventListener('click', (e) => { const b = e.target.closest('[data-al-px]'); if (b) pose(+b.dataset.alPx); });
  r.addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); const px = lirePrix(e.target, c, a); if (px !== null) pose(px); });
}
const auPrix = (c, a) => `${brut(c) ? `${a.n} :` : `${sujet(a)} vaut`} ${prixDe(a)}${reel.oui ? '' : ', en prix d’exemple'}.`;
/** Ce que Nord dit quand on n'a pas donné de prix. */
export const demander = (c, a) => { const trois = seuils(a).length === 3; return brut(c) ? `${auPrix(c, a)} ${trois ? 'Trois' : 'Deux'} seuils, ou le vôtre.` : `À quel prix ? ${auPrix(c, a)} ${trois ? 'Voici trois seuils qui veulent dire quelque chose' : 'Voici deux seuils'} : touchez celui qui vous va, ou écrivez le vôtre.`; };
