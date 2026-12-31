// Les marchés, et ce que chaque actif y porte : son étoile, ses alertes, et de quoi en choisir un. L'ordre fictif est dans ticket.js.
import { $, $$, esc, poser, calme, borne, typo, centrer, plusTard } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, varDe, prixVoulu, cadran24 } from '../mondes.js';
import { euros, pct, nb, position, decouverte, enEuros, monnaie as monnaieDe, monde, actif, teint, MONDES, avecAlertes } from './compte.js';
import { horaireDe, horaireDuJour, exception, journeeDe } from './heures.js';
import { lirePrixEcrit } from './sorties.js';
import { placesDe, fraicheurDuGroupe } from '../../lib/seances.ts';
import { symboleDe } from '../donnees/symboles.js';
import { pageDuSite } from '../adresses.js';
import { ordinaire, manque } from './moteur.js';
import { bas, sur } from './reperes.js';
import { epure, brut, repli } from './simple.js';
import { table, monterTable } from './table.js';
import { COLONNES, lignesDe, optsActifs, versTous, compter as combien, prix } from './tous.js';
import { actifsLus, deQuand, etatDuTableau, jourIci, lireTableau, oublierTableau, prixIci, rangDe, tousLesActifs } from '../donnees/tableau.js';
import { ouverture, ligneActif, pastilleMonde } from './accueil.js';
import { piedScore } from './score.js';
import { scoreIci, lireScores } from '../donnees/signes.js';

export { lieu, enE, etoile };
export { ouvrirTicket, ticket } from './ticket.js';
const suivi = (c, id) => c.suivis.includes(id), lieu = (a) => (a.ou === 'Crypto' ? a.id.toUpperCase() : a.ou.replace(/(\d) (?=k?g$)/, '$1\u00a0')), enE = (a, v = a.prix) => { if (v === null || !(/\$|cts/.test(a.unite) || (a.deplus && /action|fonds|matiere|crypto/.test(a.classe) && monnaieDe(a) !== 'EUR'))) return ''; const u = enEuros(a); if (u === null) return ''; const e = u * v / a.prix; return `environ ${euros(e, e < 1000 ? 2 : 0)}`; }; // sous le nom : la place de cotation, ou le sigle
const etoile = (c, a) => `<button type="button" class="etoile" data-suivre="${a.id}" aria-pressed="${suivi(c, a.id)}" aria-label="Suivre ${esc(a.n)}"><svg width="24" height="24" aria-hidden="true"><use href="#i-etoile"/></svg></button>`;
export const basculerSuivi = (ctx, b) => { const c = ctx.c, id = b.dataset.suivre, oui = !suivi(c, id); c.suivis = oui ? [id, ...c.suivis] : c.suivis.filter((x) => x !== id); ctx.garder(); b.setAttribute('aria-pressed', oui); if (oui && !calme.matches) b.firstElementChild.animate([{ transform: 'scale(.5) rotate(-70deg)' }, { transform: 'none' }], { duration: 480, easing: 'cubic-bezier(.22,1.5,.36,1)' }); };

// le marché regardé : il reste le même après un rechargement
let filtre = null; export const filtrer = (id) => { filtre = id; }; const filtreDe = (c) => { filtre ||= c.marche === 'suivis' || MONDES.some((m) => m.id === c.marche) ? c.marche : c.ici; return filtre; };
const listeDe = (c) => (filtre === 'suivis' ? c.suivis.map(actif).filter(Boolean) : monde(filtre).actifs.map(actif));
// des prix en dollars, un portefeuille en euros : on dit pourquoi, avant la liste
const monnaie = (l) => { const n = l.filter((a) => /\$/.test(a.unite)).length, autres = l.some((a) => !/\$|pts/.test(a.unite)); return n ? `<p class="doux m-monnaie">${autres ? 'Le signe $ veut dire dollars. Certains prix sont en dollars, comme sur les marchés.' : 'Ces prix sont en dollars, comme sur les marchés.'}</p>` : ''; };
// au-delà des plus connus : la recherche pour qui débute, la liste entière pour les autres
const ailleurs = (c) => (epure(c) ? `<button type="button" class="bouton encre m-tous" data-vers="tous">Chercher un autre nom</button>` : `<button type="button" class="bouton encre m-tous" data-vers="${versTous(filtre === 'suivis' ? 'tout' : filtre)}">${filtre === 'suivis' ? 'Voir tous les actifs' : `Tous les actifs, côté ${monde(filtre).cote}`}</button>`);
const listeHtml = (c) => { const l = epure(c) && filtre !== 'suivis' ? listeDe(c).slice(0, 5) : listeDe(c), m = filtre === 'suivis' ? null : monde(filtre), o = m && ouverture(m); return `<div class="liste-tete"><h2>${m ? m.nom : 'Ceux que vous suivez'}</h2>${o ? `<span class="etat ${o.oui ? 'ouvert' : ''}" data-ouvert="${m.id}">${o.dit}</span>` : ''}</div>${epure(c) && l.length ? monnaie(l) : ''}${l.length ? `<div class="lignes">${l.map((a) => `<div class="ligne-avec">${ligneActif(a, lieu(a), undefined, scoreIci(a.id), epure(c))}${etoile(c, a)}</div>`).join('')}</div>${l.some((a) => scoreIci(a.id)) ? piedScore(epure(c) ? 'anneau' : 'chiffre') : ''}` : '<p class="doux">Touchez l’étoile d’un actif, il viendra se ranger ici.</p>'}${ailleurs(c)}`; };
// chez soi, les scores arrivent après la liste : elle se redessine une fois, jamais sous le doigt
const chercherScores = (z, ctx) => { const c = ctx.c, ou = filtre, l = $('.liste', z); if (!c.vrai || !l) return; lireScores(listeDe(c).map((a) => a.id)).then((neuf) => { if (!neuf || !l.isConnected || ou !== filtre || l.contains(document.activeElement)) return; poser(l, listeHtml(c)); ctx.surveiller(); }); };
const bas1 = (t) => t.charAt(0).toLowerCase() + t.slice(1);
// la journée de ce marché : un cadran de 24 heures, l'aiguille sur maintenant
const raccourcie = (m) => { const x = ouverture(m).dit.includes('aujourd’hui') ? '' : exception(m); return x ? `<strong>${x}</strong> ` : ''; }; // un jour de fête, l'aiguille le dit déjà
const maintenant = (m) => { const o = ouverture(m); return o.fete ? `<strong>Fermé aujourd’hui : ${o.fete}.</strong> Reprise ${o.reprise}.` : `${raccourcie(m)}L’aiguille, c’est maintenant : ${bas1(o.dit)}.`; };
const journee = (c) => { const m = monde(filtre === 'suivis' ? c.ici : filtre); return `${cadran24({ ...m, plages: journeeDe(m) }, 156, undefined, true)}<div><h2>${horaireDe(m)}</h2><p>${m.horaire2.charAt(0).toUpperCase()}${m.horaire2.slice(1)}.</p><p class="doux">${maintenant(m)}</p></div>`; };
// le retard des prix de la liste, dit en une ligne
const pied = (c) => { if (!c.vrai) return 'Prix d’exemple. Sur le site, les vrais prix : en direct à New York, avec 15 minutes de retard au plus à Paris.'; const p = [...new Set(listeDe(c).flatMap((a) => placesDe(symboleDe(a.id))))], r = fraicheurDuGroupe(p).replace(/'/g, '’'); return `Vrais prix, ${filtre !== 'suivis' && !ouverture(monde(filtre)).oui ? 'à la fin de la dernière séance' : r === 'en direct' ? 'en direct' : `avec ${r}`}. Rien ici n’est un conseil d’investissement.`; };
export const visible = (s) => `${s}:not(details:not([open]) *)`; // ce qui est encore replié, Nord n'en parle pas
const estMarche = (x) => x === 'suivis' || MONDES.some((m) => m.id === x);
// des pages du site, hors de la façade : au premier niveau, elles se cherchent, on ne les propose pas
const OUTILS = [['/scanner', 'Scanner à critères', 'Vos critères, et un plan chiffré pour chaque actif'], ['/macro', 'Agenda des annonces', 'Taux, inflation, emploi : ce qui tombe, et quand'], ['/analysis', 'Analyse complète', 'Tous les indicateurs d’un actif, sur une page'], ['/trading?from=espace', 'Ordre avancé', 'Achat ou vente à découvert, levier, stop, en argent fictif']];
const outils = (court) => `<ul class="m-liens">${OUTILS.map(([v, t, d]) => `<li><a href="${pageDuSite(v)}"><span><b>${t}</b>${court ? '' : `<small>${d}</small>`}</span>${icone('fleche')}</a></li>`).join('')}</ul>`;

/* ---------- qui trade déjà : tout le marché en chiffres, puis les plus connus dans un tableau ---------- */
const lignesIci = (c) => (filtre === 'suivis' ? c.suivis.map(actif).filter(Boolean).map((a) => ({ a, l: c.vrai ? rangDe(a) : lignesDe(c, 'tout').find((x) => x.a === a)?.l || null })) : lignesDe(c, filtre)), lotsIci = (c) => (filtre === 'suivis' ? [...new Set(c.suivis.map(actif).filter(Boolean).map((a) => a.monde))] : [filtre]);
const optsMarche = (c, ctx) => { const l = lignesIci(c), noms = filtre === 'suivis' ? null : new Set(monde(filtre).actifs); return optsActifs(ctx, { id: 'marche', nom: filtre === 'suivis' ? 'Les actifs suivis' : monde(filtre).nom, colonnes: COLONNES.map((k) => (k.id === 'der' ? { ...k, html: (x) => `<span data-px="${esc(x.a.id)}">${prix(x)}</span>` } : k)), lignes: !noms ? l : l.length ? l.filter((x) => noms.has(x.a.id)) : [...noms].map(actif).filter(Boolean).map((a) => ({ a, l: null })), max: 20 }); }; // la liste entière n'est pas encore là : les noms, et des points à la place des chiffres
const LARGEUR = [['En hausse', { jour: 'hausse' }], ['En baisse', { jour: 'baisse' }], ['Au-dessus de MM50', { m50: 'dessus' }, 'm50'], ['Au-dessus de MM200', { m200: 'dessus' }, 'm200'], ['RSI 70 et plus', { rsi: 'haut' }], ['RSI 30 et moins', { rsi: 'bas' }], ['À 5 % du plus haut', { an: 'haut' }], ['À 5 % du plus bas', { an: 'bas' }]];
function largeur(c) {
  const l = lignesIci(c), la = l.filter((x) => x.l), t = c.vrai && lotsIci(c).map(etatDuTableau).find(Boolean), vers = filtre !== 'suivis'; if (!l.length) return ''; if (!la.length) return c.vrai ? '<div class="att-lignes" role="status"><span class="invisible">Un instant…</span><i></i><i></i></div>' : '';
  return `<div class="tete-bloc"><h2>${vers ? `${monde(filtre).nom}, ${la.length} actifs` : `Vos ${la.length} suivis`}</h2><small>${!c.vrai ? 'Prix d’exemple' : la.length < l.length * .97 ? `${la.length} lus sur ${l.length}` : t?.maj ? (vers ? deQuand(filtre) : 'Dernière séance de chaque marché') : ''}</small></div><div class="m-large">${LARGEUR.map(([n, f, part]) => { const k = combien(l, f), base = part ? la.filter((x) => x.l[part] !== null && x.l[part] !== undefined).length : 0, v = part ? (base ? `${nb(k / base * 100, 0)}\u202f%` : '·') : String(k), d = `<span>${n}</span><b>${v}</b>`; return vers ? `<button type="button" data-vers="${versTous(filtre, f)}">${d}</button>` : `<div>${d}</div>`; }).join('')}</div>`;
}
const seances = () => `<h2>Séances</h2><ul class="m-seances">${[...MONDES, monde('asie')].map((m) => { const o = ouverture(m); return `<li><span><b>${m.court}</b><small>${horaireDuJour(m)}</small></span><span class="etat ${o.oui ? 'ouvert' : ''}" data-ouvert="${m.id}">${o.dit}</span></li>`; }).join('')}</ul>`;
const tableIci = (c) => { const o = optsMarche(c); return `<div class="tete-bloc"><h2>${filtre === 'suivis' ? 'Suivis' : 'Les plus connus'}</h2><button type="button" class="lien-simple" data-vers="${versTous(filtre === 'suivis' ? 'tout' : filtre)}">Tous les actifs</button></div>${o.lignes.length ? table(o) + piedScore() : `<p class="doux tb-vide">${filtre === 'suivis' ? 'Aucun actif suivi. L’étoile, sur une fiche, en ajoute un.' : 'Rien à montrer ici pour l’instant.'}</p>`}`; };
// la liste d'abord ; ce que fait tout le marché, les séances et les outils viennent dessous
const feuilleBrute = (c) => `<section class="carte liste m-table">${tableIci(c)}</section><section class="carte m-etat"${lignesIci(c).length ? '' : ' hidden'}>${largeur(c)}</section><section class="carte m-heures">${seances()}</section>${c.vrai ? `<section class="carte m-raccourcis"><h2>Outils</h2>${outils(true)}</section>` : ''}<p class="pied-e">${pied(c)}</p>`;
function monterBrut(f, ctx) {
  const c = ctx.c; let T = null, fini = false, reprise = () => {}; const la = () => !fini && f.isConnected, relire = () => { T?.fermer(); const o = optsMarche(c, ctx); T = o.lignes.length ? monterTable($('.m-table', f), o) : null; if (c.vrai && T) { const T0 = T; lireScores(o.lignes.map(o.cle)).then((neuf) => neuf && T === T0 && f.isConnected && T0.relire(new Set(o.lignes.map(o.cle)))); } };
  const peindre = () => { const y = scrollY, h = f.contains(document.activeElement) && document.activeElement.dataset.vers; T?.fermer(); poser(f, feuilleBrute(c)); relire(); if (h) $(`[data-vers="${CSS.escape(h)}"]`, f)?.focus({ preventScroll: true }); scrollTo({ top: y, behavior: 'instant' }); };
  async function charger() {
    reprise(); if (!c.vrai) return; const ou = filtre, lus = await Promise.allSettled([tousLesActifs(), ...lotsIci(c).map(lireTableau)]); if (!la() || ou !== filtre) return; const rate = lus.some((x) => x.status === 'rejected');
    if (!f.contains(document.activeElement) || document.activeElement.dataset.vers) peindre(); if (rate && !lignesIci(c).some((x) => x.l)) { const z = $('.m-etat', f); z.hidden = false; poser(z, '<div class="t-rate" role="alert"><p>Les chiffres ne sont pas arrivés. Votre compte, lui, n’a pas bougé.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button></div>'); }
    ctx.surveiller(); reprise = plusTard(() => la() && charger(), rate ? 6e4 : lus.some((x) => x.value?.partiel) ? 3e4 : 2e5);
  }
  f.addEventListener('marche', () => { peindre(); charger(); }); f.addEventListener('click', (e) => { if (e.target.closest('[data-encore]')) { oublierTableau(); peindre(); charger(); } });
  relire(); if (c.vrai) ctx.auCours((ids) => T?.relire(ids)); charger(); return () => { fini = true; reprise(); T?.fermer(); };
}
export const marches = {
  titre: 'Marchés',
  explique(c) { const m = filtre === 'suivis' ? null : monde(filtre || c.ici); return m ? `${m.court} : ${ouverture(m).dit.toLowerCase()}. Touchez un nom.` : 'Ici, seulement ceux que vous suivez.'; },
  autour: () => [['.liste', 'En vert, ça monte.\nL’étoile, pour suivre.'], [visible('.journee'), 'L’aiguille, c’est maintenant.\nLa partie colorée, c’est ouvert.']],
  mode(c) { return filtreDe(c) === 'suivis' ? c.ici : filtre; },
  bande(c, quoi) { if (estMarche(quoi)) filtre = c.marche = quoi; filtreDe(c); const s = epure(c), t = brut(c), les = s ? MONDES.filter((m) => c.mondes.includes(m.id) || m.id === filtre) : MONDES; return `<div class="m-mots"><h1 tabindex="-1">Marchés</h1>${t ? '' : `<p class="sous">${s ? 'Touchez un nom pour voir son prix.' : 'Les plus demandés. Plus de 900 autres se cherchent par leur nom.'}</p>`}</div>${s && les.length < 2 && !c.suivis.length ? '' : `<div class="pastilles" role="group" aria-label="Choisir un marché"><button type="button" data-monde="suivis" aria-pressed="${filtre === 'suivis'}" class="p-suivis"${s && !c.suivis.length && filtre !== 'suivis' ? ' hidden' : ''}><i><svg width="24" height="24" aria-hidden="true"><use href="#i-etoile"/></svg></i><span>Suivis</span></button>${les.map((m) => pastilleMonde(m.id, filtre)).join('')}</div>`}${t ? '' : '<div class="debout"><p class="mot-nord">Un nom vous parle ?\nTouchez-le.</p><i class="place-nord" data-ry="-.2"></i></div>'}`; },
  feuille(c) { if (brut(c)) return feuilleBrute(c); const s = epure(c), dedans = `<section class="carte journee">${journee(c)}</section>`; return `<div class="deux${s ? ' m-simple' : ''}"><section class="carte liste">${listeHtml(c)}</section><aside>${repli(c, 'Voir la journée du marché', dedans, 'journee')}${!s && c.vrai ? `<details class="repli m-outils"><summary><span>Plus d’outils</span>${icone('bas')}</summary><div class="repli-dedans"><section class="carte">${outils()}</section></div></details>` : ''}</aside></div><p class="pied-e">${pied(c)}</p>`; },
  monter(z, ctx) { z.addEventListener('click', (e) => { const b = e.target.closest('[data-monde]'); if (!b || b.dataset.monde === filtre) return; filtre = ctx.c.marche = b.dataset.monde; ctx.garder(); for (const x of $$('[data-monde]', z)) x.setAttribute('aria-pressed', x === b); centrer(b.parentNode, b, true); if (brut(ctx.c)) { ctx.accorder(marches.mode(ctx.c), b); $('.fe-marches:not(.part)', ctx.racine)?.dispatchEvent(new Event('marche')); return; } const l = $('.fe-marches:not(.part) .liste', ctx.racine), jr = $('.fe-marches:not(.part) .journee', ctx.racine); poser(l, listeHtml(ctx.c)); poser(jr, journee(ctx.c)); if (ctx.c.vrai) { poser($('.fe-marches:not(.part) .pied-e', ctx.racine), pied(ctx.c)); ctx.surveiller(); chercherScores($('.fe-marches:not(.part)', ctx.racine), ctx); } if (!calme.matches) $('svg', jr).animate([{ transform: 'rotate(-90deg)', opacity: .2 }, { transform: 'none', opacity: 1 }], { duration: 640, easing: 'cubic-bezier(.2,1.05,.3,1)' }); if (!calme.matches) $$('.ligne-avec', l).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: i * 38, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' })); ctx.accorder(marches.mode(ctx.c), b); ctx.mot(filtre === 'suivis' ? 'Vos préférés,\nau même endroit.' : monde(filtre).mot); ctx.humeur('montre', -1); });
    if (ctx.c.vrai) ctx.auCours(() => { for (const x of $$('.liste [data-ouvert]', ctx.racine)) { const o = ouverture(monde(x.dataset.ouvert)); x.textContent = typo(o.dit); x.classList.toggle('ouvert', o.oui); } });
    // l'aiguille du cadran avance avec l'heure
    const tic = setInterval(() => { const j = !document.hidden && $('.fe-marches:not(.part) .journee', ctx.racine); if (j) poser(j, journee(ctx.c)); }, 6e4); return () => clearInterval(tic); },
  monterFeuille(f, ctx, quoi) {
    if (quoi === 'revue') setTimeout(() => f.isConnected && marches.geste(ctx, quoi), 0); if (brut(ctx.c)) return monterBrut(f, ctx); chercherScores(f, ctx);
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-suivre]'); if (b) basculerSuivi(ctx, b); });
  },
  // « marches/revue », l'ancienne adresse : elle mène au scanner
  geste(ctx, quoi) { if (estMarche(quoi)) { const b = $(`.e-marches:not(.part) [data-monde="${quoi}"]`, ctx.racine); if (b) b.click(); else { filtre = ctx.c.marche = quoi; ctx.rafraichir(); } return; } if (quoi === 'revue') ctx.aller('occasions'); },
};
// les alertes d'un actif : la cloche se remplit, une étiquette les dit, un trait les montre sur la courbe
const alertesDe = (c, id) => c.alertes.map((x, i) => ({ ...x, i })).filter((x) => x.id === id), sensDit = (x) => (x.sens === 'sous' ? 'sous' : 'au-dessus de');
export const etiquettes = (c, a) => ((l) => l.slice(0, l.length > 3 ? 2 : 3).map((x) => `<span class="x-alerte">${icone('cloche')}<span>Alerte ${sensDit(x)} ${prixVoulu(a, x.px)}</span><button type="button" data-oter="${x.i}" aria-label="Retirer l’alerte ${sensDit(x)} ${prixVoulu(a, x.px)}">${icone('croix')}</button></span>`).join('') + (l.length > 3 ? `<button type="button" class="x-alerte autres" data-alerter>et ${l.length - 2} autres</button>` : ''))(alertesDe(c, a.id));
/** Ce que l'on tient, posé sur les bougies : le prix payé, le stop, l'objectif. */
export const lignesTenues = (c, a) => [position(c, a.id), decouverte(c, a.id)].filter(Boolean).flatMap((p) => [{ v: p.px, classe: 'k-revient', nom: p.decouvert ? 'Vendu à découvert' : 'Votre prix' }, p.stop && { v: p.stop, classe: 'k-stop', nom: 'Stop' }, p.but && { v: p.but, classe: 'k-but', nom: 'Objectif' }].filter(Boolean)).map((x) => ({ ...x, doux: true, proche: true, libre: true }));
export const traits = (c, a) => alertesDe(c, a.id).map((x) => ({ v: x.px, classe: 'g-alerte', nom: 'Alerte', doux: true, libre: true })), clocheDit = (c, a) => (alertesDe(c, a.id).length ? `Une autre alerte ${sur(a)}` : `Poser une alerte ${sur(a)}`), alertee = (c, a) => alertesDe(c, a.id).length > 0;
// en simple, un grand prix se dit sans virgule : « 3 394 $ »
export const prixRond = (a, v) => (v >= 1000 ? nb(v, 0) + a.unite.replace(' ', '\u00a0') : prixDe(a, v));
export const grand = () => matchMedia('(min-width:1000px)').matches;

/* ---------- choisir, être prévenu ---------- */
// son prix et sa journée, quand on les connaît : un nom trouvé dans la liste entière n'a pas toujours déjà les siens
const droiteDe = (a) => { const x = rangDe(a), p = prixIci(a, x), v = jourIci(a, x), la = (q) => q !== null && q !== undefined; return `<b data-px="${esc(a.id)}">${la(p) ? prixDe(a, p) : ''}</b><small class="signee ${teint(v)}" data-vr="${esc(a.id)}">${la(v) ? varDe(v) : ''}</small>`; };
/** Choisir un actif, sans quitter la page : ceux-là d'abord, et un champ qui trouve tous les autres, même mal écrits. suite(id) part quand le panneau est refermé. */
function choisirParmi(ctx, titre, l, suite) {
  const c = ctx.c, lignes = (r) => r.map((a) => ligneActif(a, lieu(a), droiteDe(a)).replace(`data-vers="actif/${a.id}"`, `data-choix="${esc(a.id)}"`)).join('');
  ctx.tiroir(`<h2 tabindex="-1">${titre}</h2><label class="champ-recherche champ-choix">${icone('loupe')}<input type="text" aria-label="Chercher un actif par son nom" placeholder="${brut(c) ? 'Nom ou symbole' : 'Un autre nom'}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="search"></label><div class="lignes">${lignes(l)}</div><p class="doux choix-rien" role="status"></p>`, { monter: (d, clore) => {
    const champ = $('input', d), z = $('.lignes', d), rien = $('.choix-rien', d); let repos = 0;
    const montrer = async () => {
      const q = champ.value.trim(), m = q ? await import('./recherche.js').catch(() => null) : null; if (!d.isConnected || q !== champ.value.trim()) return; // on a continué d'écrire
      const r = q ? m?.parNom(q, c) || [] : l; poser(z, lignes(r)); rien.textContent = r.length || !q ? '' : c.vrai && !actifsLus() ? 'La liste entière arrive. Un instant.' : 'Rien à ce nom.';
      if (c.vrai) { clearTimeout(repos); repos = setTimeout(() => d.isConnected && ctx.surveiller(), 450); }
    };
    // au téléphone, le panneau prend toute la hauteur : le champ et ses réponses restent au-dessus du clavier
    champ.addEventListener('focus', () => { d.classList.add('en-recherche'); if (c.vrai) tousLesActifs().catch(() => null).then(() => { if (d.isConnected && champ.value.trim()) montrer(); }); }, { once: true });
    champ.addEventListener('input', montrer); champ.addEventListener('keydown', (e) => { if (e.key !== 'Enter') return; e.preventDefault(); if (champ.value.trim()) montrer().then(() => $('[data-choix]', z)?.click()); });
    z.addEventListener('click', (e) => { const b = e.target.closest('[data-choix]'); if (!b) return; clore(); setTimeout(() => suite(b.dataset.choix), calme.matches ? 0 : 180); }); if (c.vrai) ctx.surveiller();
  } });
}
export function choisirActif(ctx, titre, suite) { const c = ctx.c; choisirParmi(ctx, titre, [...new Set([...c.suivis, ...monde(c.ici).actifs])].map(actif).filter(Boolean).slice(0, 8), suite); }
/** Suivre un actif de plus : les plus connus de ses marchés, et tous les autres par leur nom. fini() : la liste a changé. */
export function suivreUnActif(ctx, fini) {
  const c = ctx.c, l = c.mondes.flatMap((m) => monde(m).actifs).filter((id) => !c.suivis.includes(id) && !c.positions.some((p) => p.id === id)).map(actif).filter(Boolean).slice(0, 8);
  choisirParmi(ctx, 'Quel actif voulez-vous suivre ?', l, (id) => {
    if (suivi(c, id)) { ctx.dire(`${actif(id).n} est déjà dans vos actifs.`); return; }
    const avant = [...c.suivis]; c.suivis = [...c.suivis, id]; ctx.garder(); fini(); ctx.dire(`${actif(id).n} est dans vos actifs.`, ['Annuler', () => { c.suivis = avant; ctx.garder(); fini(); }]);
  });
}
// la même ligne sur l'accueil et dans le panneau : l'actif, le prix, et une croix pour la retirer
export const ligneAlerte = (x, i) => { const a = actif(x.id); return `<li><button type="button" class="alerte-qui" data-vers="actif/${a.id}">${jeton(a)}<span><b>${a.n}</b><small>${x.sens === 'sous' ? 'si le prix passe sous' : 'si le prix dépasse'} <span>${prixVoulu(a, x.px)}</span></small></span></button><button type="button" class="rond-clair" data-oter="${i}" aria-label="Retirer l’alerte sur ${esc(a.n)}">${icone('croix')}</button></li>`; };
const chezSoi = (ctx) => !!$('.fe-accueil:not(.part)', ctx.racine);
export const nouvelleAlerte = (ctx) => choisirActif(ctx, 'Une alerte sur quel actif ?', (id) => poserAlerte(ctx, id, () => chezSoi(ctx) && ctx.rafraichir()));
export function mesAlertes(ctx) {
  const c = ctx.c; if (!c.alertes.length) { nouvelleAlerte(ctx); return; } let change = false, suite = false;
  ctx.tiroir(`<h2 tabindex="-1">Vos alertes</h2><p>Le site vérifie toutes les 3 minutes, même fermé.</p><div class="alertes-zone"><ul class="alertes">${c.alertes.map(ligneAlerte).join('')}</ul></div><button type="button" class="bouton plein-large" data-neuve>Nouvelle alerte</button>`, {
    monter: (d, clore) => d.addEventListener('click', (e) => { const b = e.target.closest('[data-oter]'); if (b) { c.alertes.splice(+b.dataset.oter, 1); ctx.garder(); change = true; poser($('.alertes-zone', d), c.alertes.length ? `<ul class="alertes">${c.alertes.map(ligneAlerte).join('')}</ul>` : '<p class="doux">Plus aucune alerte. Personne ne vous dérangera.</p>'); ctx.garnir(d); $('[data-oter],[data-neuve]', d).focus({ preventScroll: true }); } else if (e.target.closest('[data-neuve]')) { suite = true; clore(); setTimeout(() => nouvelleAlerte(ctx), calme.matches ? 0 : 180); } }),
    fermeture: () => { if (change && !suite && chezSoi(ctx)) ctx.rafraichir(); },
  });
}
/** Retirer une alerte : on le dit (le message d'avant ne serait plus vrai), et on peut la reprendre. `redire` remet la liste d'accord. */
export const retirerAlerte = (ctx, i, redire) => { const [x] = ctx.c.alertes.splice(i, 1), tous = () => { ctx.garder(); redire(); ctx.racine.dispatchEvent(new CustomEvent('alertes')); }; if (!x) return; tous(); ctx.dire('Alerte retirée.', ['Annuler', () => { ctx.c.alertes.splice(i, 0, x); tous(); }]); };
const dejaPosees = (d, ctx, a) => { const c = ctx.c, z = $('.alerter-deja', d), refaire = () => poser(z, alertesDe(c, a.id).map((x) => `<li><span>Déjà posée : ${sensDit(x)} <b>${prixVoulu(a, x.px)}</b></span><button type="button" class="lien-simple" data-oter="${x.i}">Retirer</button></li>`).join('')); refaire(); z.addEventListener('click', (e) => { const b = e.target.closest('[data-oter]'); if (!b) return; c.alertes.splice(+b.dataset.oter, 1); ctx.garder(); refaire(); ctx.racine.dispatchEvent(new CustomEvent('alertes')); ($('[data-oter]', d) || $('h2', d)).focus({ preventScroll: true }); }); };
function garderAlerte(ctx, a, px, clore, fin) {
  const c = ctx.c, sens = px < a.prix ? 'sous' : 'sur'; if (alertesDe(c, a.id).some((x) => x.px === px && x.sens === sens)) { ctx.humeur('cherche'); return 'Celle-ci est déjà posée. Choisissez un autre prix.'; }
  c.alertes.unshift({ id: a.id, px, sens }); avecAlertes(c); ctx.garder(); clore(); ctx.humeur('guette', 1, 1.6); ctx.dire(`C’est noté : ${a.n}, si le prix ${sens === 'sous' ? 'passe sous' : 'dépasse'} ${prixVoulu(a, px)}.`, ['Mes alertes', () => ctx.aller('accueil/alertes')]); ctx.racine.dispatchEvent(new CustomEvent('alertes')); fin?.(); return '';
}
// qui trade déjà écrit son prix : le sens s'en déduit, l'écart se lit en % et en ATR
function ecrireAlerte(ctx, a, fin) {
  const c = ctx.c, atr = manque(a.id, 'a') ? 0 : ordinaire(a.id), pas = atr ? [-2, -1, 1, 2] : [-5, -2, 2, 5], ecrit = (v) => nb(v, a.dec);
  ctx.tiroir(`<div class="s-boite"><h2 tabindex="-1">Nouvelle alerte</h2><div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small data-px="${a.id}">${prixDe(a)}</small></p></div><div class="s-ligne"><label class="champ"><span>Prix</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-prix aria-describedby="s-alerte"${grand() ? ' data-debut' : ''}></label><div class="t-puces s-puces">${pas.map((n) => `<button type="button" data-puce="${n}">${n < 0 ? '−' : '+'}${Math.abs(n)}\u202f${atr ? 'ATR' : '%'}</button>`).join('')}</div><p class="s-dit" id="s-alerte" aria-live="polite"></p></div><button type="button" class="bouton plein-large" data-valider>Poser l’alerte</button><ul class="alerter-deja"></ul></div>`, { classe: 's-sorties', monter: (d, clore) => {
    const champ = $('[data-prix]', d), dit = $('.s-dit', d), lu = () => lirePrixEcrit(champ.value), faux = (v) => (v === null || Number.isNaN(v) ? `Écrivez un prix, par exemple ${ecrit(a.prix * .97)}.` : v === a.prix ? 'C’est le prix du moment.' : '');
    const dire = (fort) => { const v = lu(), f = faux(v), rouge = !!f && (fort || v !== null); if (rouge) champ.setAttribute('aria-invalid', 'true'); else champ.removeAttribute('aria-invalid'); dit.className = 's-dit' + (rouge ? ' faux' : ''); dit.textContent = typo(f && !rouge ? 'Au-dessus ou en dessous du prix : le sens s’en déduit.' : f || `Si le prix ${v < a.prix ? 'passe sous' : 'dépasse'} ce niveau : ${pct((v / a.prix - 1) * 100, 1)}${atr ? `, soit ${nb(Math.abs(v / a.prix - 1) * 100 / atr, 1)}\u00a0ATR` : ''}.`); $('[data-valider]', d).classList.toggle('pale', !!f); return !f; };
    champ.addEventListener('input', () => dire()); champ.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-valider]', d).click(); } });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-puce],[data-valider]'); if (!b) return; if (b.dataset.puce) { champ.value = ecrit(a.prix * (1 + b.dataset.puce * (atr || 1) / 100)); dire(); return; } if (!dire(true)) { champ.focus(); return; } const non = garderAlerte(ctx, a, lu(), clore, fin); if (non) { dit.className = 's-dit faux'; dit.textContent = typo(non); } });
    dejaPosees(d, ctx, a); dire(); if (!c.vrai) return undefined; ctx.surveiller(); return ctx.auCours((ids) => { if (ids.has(a.id) && d.isConnected) dire(); });
  } });
}
// le nombre d'alertes d'un compte a une limite
const plein = (ctx) => { const c = ctx.c; if (!c.vrai || c.alertes.length < (c.limites.alertes || 30)) return false; ctx.dire(`Vous avez déjà ${c.alertes.length} alertes, c’est le maximum.`, ['En retirer une', () => mesAlertes(ctx)]); return true; };
/** Une alerte à un prix déjà choisi, un niveau du graphique par exemple : posée en un toucher. */
export function alerteA(ctx, a, px) { if (a.prix === null || plein(ctx)) return; if (garderAlerte(ctx, a, +px.toFixed(a.dec), () => {}, null)) ctx.dire('Cette alerte est déjà posée.'); }
export function poserAlerte(ctx, id, fin) {
  const a = actif(id), c = ctx.c; if (a.prix === null) { ctx.dire(`Le prix de ${a.n} n’est pas encore arrivé. Réessayez dans un instant.`); return; }
  if (plein(ctx)) return;
  if (brut(c)) { ecrireAlerte(ctx, a, fin); return; }
  let k = -3, ecrit = null; const tape = !epure(c), px = () => ecrit ?? +(a.prix * (1 + k / 100)).toPrecision(a.dec === 4 ? 5 : 4); // ecrit : un prix tapé se garde tel quel
  ctx.tiroir(`<div class="alerter">${jeton(a, 'grand')}<h2 tabindex="-1">Prévenez-moi si ${bas(a)}</h2><p class="alerter-phrase"><span></span><b></b></p><input type="range" min="-15" max="15" step="0.5" value="${k}" aria-label="Prix de l’alerte"><p class="graduations"><span>−15 %</span><span>${prixDe(a)} maintenant</span><span>+15 %</span></p>${tape ? '<label class="champ alerter-ecrit"><span>Ou écrivez le prix</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="14" enterkeyhint="done" data-prix></label>' : ''}<button type="button" class="bouton plein-large" data-oui>Me prévenir</button><p class="alerter-dit" role="status"></p><ul class="alerter-deja"></ul><p class="doux">Le site vérifie toutes les 3 minutes, même fermé. Vous recevez une notification.</p></div>`, { monter: (d, clore) => {
    const r = $('[type="range"]', d), champ = $('[data-prix]', d), non = $('.alerter-dit', d), dire = () => { if (ecrit === null && Math.abs(k) < .5) k = k < 0 ? -.5 : .5; $('.alerter-phrase span', d).textContent = k < 0 ? 'passe sous' : 'dépasse'; $('.alerter-phrase b', d).textContent = prixDe(a, px()); r.setAttribute('aria-valuetext', typo(`${k < 0 ? 'passe sous' : 'dépasse'} ${prixDe(a, px())}`)); r.style.setProperty('--k', borne((k + 15) / 30, 0, 1) * 100 + '%'); };
    // le curseur et le champ disent toujours le même prix ; un champ illisible ne change rien, et se signale au moment de valider
    const montrer = () => { if (champ) champ.value = nb(px(), a.dec); }, faux = () => { const v = champ ? lirePrixEcrit(champ.value) : px(); return v === null || Number.isNaN(v) ? `Écrivez un prix, par exemple ${nb(a.prix * .97, a.dec)}.` : v === a.prix ? 'C’est le prix du moment. Choisissez-en un autre.' : ''; };
    r.addEventListener('input', () => { ecrit = null; k = +r.value; non.textContent = ''; champ?.removeAttribute('aria-invalid'); dire(); montrer(); }); dire(); montrer(); dejaPosees(d, ctx, a);
    champ?.addEventListener('input', () => { non.textContent = ''; champ.removeAttribute('aria-invalid'); if (faux()) return; ecrit = lirePrixEcrit(champ.value); k = (ecrit / a.prix - 1) * 100; r.value = k; dire(); });
    champ?.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('[data-oui]', d).click(); } });
    $('[data-oui]', d).addEventListener('click', () => { const f = faux(); if (f) { non.textContent = typo(f); champ.setAttribute('aria-invalid', 'true'); champ.focus(); return; } non.textContent = garderAlerte(ctx, a, px(), clore, fin); });
  } });
}
