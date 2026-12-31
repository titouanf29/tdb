// La page d'un actif. En simple : un prix, une courbe, et Nord qui dit l'essentiel. En bougies : les prix à droite, les dates en bas, et les repères de ce marché.
// Nord sait aussi monter sur la courbe pour la raconter, et y rejouer une stratégie, achat par achat.
import { $, $$, esc, poser, typo, calme, borne, montrerOrdre, nomDeFiche, voler } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, varDe, COURT, reel } from '../mondes.js';
import { fraicheur } from '../../lib/seances.ts';
import { symboleDe } from '../donnees/symboles.js';
import { lireBougies, vivant } from '../donnees/cours.js';
import { euros, signe, pct, nb, position, decouverte, laLigne, sensDe, valeur, gain, quantite, queLesFrais, desFrais, actif, monde, teint, flecheDe, leconsDe, LECONS } from './compte.js';
import { bougies, seance, seances, semaines, mois, fil, rejouer, maintenant, suite, vite, frais, ordinaire, origine, VITE, recue, exiger, exigerPrix, SansCours } from './moteur.js';
import { chandelles, quandEst, leJour } from './bougies.js';
import { promeneur, bas, croix as fermer, faits, DEMAIN } from './recit.js';
import { INDICS, indicsDe, autresDe, longue, dixAns, reperesDe, modeDe, passage, description, visite, raconte, sur, seanceDite, serree, cadre, ligneDoree } from './reperes.js';
import { rythmeDe, rapide, RYTHMES } from './rythme.js';
import { ouvrirRythme } from './cadence.js';
import { carteLong, carteMois, monterMois } from './annees.js';
import { cartePourquoi, suivrePourquoi, lireTitres } from './presse.js';
import { ancres, partie, monterAncres } from './ancres.js';
import { depart, siennes, pour, surLui, poses, direCondition, sansTrou, temps as dureeDite, surCombien } from './strategie.js';
import { enSimple, epure, brut } from './simple.js';
import { page as pro, monter as monterPro, monterFeuille as monterFeuillePro, ouvrirOrdre } from './pro.js';
import { besoinsAnalyse, blocScore, blocAnalyse, monterAnalyse, allerAuScore } from './analyse.js';
import { arrets, conclusion } from './regarder.js';
import { roue, puce, remplir } from './score.js';
import { scoreIci } from '../donnees/signes.js';
import { lireDossier } from '../donnees/analyse.js';
import { poserEssais } from './essais.js';
import { changerSorties } from './sorties.js';
import { invitationDe, nomDe } from './epoques.js';
import { liste } from './choisir.js';
import { etiquettes, traits, lignesTenues, clocheDit, alertee, grand, lieu, enE, etoile, basculerSuivi, ouvrirTicket, ticket, poserAlerte, retirerAlerte, prixRond, visible } from './marches.js';
import { vendreActif } from './vendre.js';
import { enBaisse, motsDe, versOu, refermer } from './decouvert.js';
import { enleverFin, ligneFin } from './a-l-heure.js';
import { lirePlage } from './plage.js';

const PERIODES = { d: ['2 h', 'Deux heures'], j: ['1 j', 'Aujourd’hui'], s: ['1 sem.', 'Une semaine'], m: ['1 mois', 'Un mois'], t: ['3 mois', 'Trois mois'], a: ['1 an', 'Un an'], c: ['5 ans', 'Cinq ans'], x: ['10 ans', 'Dix ans'] }, LES = { minutes: 'djsm', jour: 'jsmt', semaines: 'jsmtac', annees: 'macx' }, DEPUIS = { d: 'en deux heures', s: 'en une semaine', m: 'en un mois', t: 'en trois mois', a: 'en un an', c: 'en cinq ans', x: 'en dix ans' };
// pour qui débute : quatre périodes, et le prix toujours en courbe
const LES_SIMPLES = { ...LES, semaines: 'jmta' }, enCourbe = (c) => epure(c) || enSimple(c), etroit = matchMedia('(max-width:820px)');
// sur un petit écran, « en trois mois » s'écrit « en 3 mois » et tient sur la ligne
const bref = (t) => (etroit.matches ? t.replace('en une ', 'en 1 ').replace('en un ', 'en 1 ').replace('deux', '2').replace('trois', '3').replace('cinq', '5').replace('dix', '10') : t);
// une personne qui débute, sans stratégie, ne lit rien sur une stratégie
const sansRegle = (c) => epure(c) && !siennes(c).length;
const lui = (id) => actif(id) || actif('btc'), maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
let marche = null, periode = 'j', clair = null, vu = '', allure = ''; // la période reste d'un actif à l'autre ; le repère allumé, lui, appartient à son marché

// Chez soi, un actif n'a pas toujours tout : on ne propose que ce que l'on peut montrer. Le rythme choisi, s'il a ces petites bougies ; sinon, les semaines.
const rythmeIci = (c, a) => { const r = rythmeDe(c); return c.vrai && rapide(r) && [r.bougie, serree(a, r.id)].some((b) => recue(a.id, b) === null) ? RYTHMES[2] : r; };
// les séries que demande une période
const pourPeriode = (a, k, r) => [[a.id, k === 'd' ? 'm' : k === 's' && a.monde === 'crypto' ? 'w' : k === 'j' || k === 's' ? 'f' : 'j'], ...(k === 'j' && (r === 'minutes' || r === 'jour') ? [[a.id, serree(a, r)]] : [])];
const assez = (a, k, r) => { if (!reel.oui) return true; if (pourPeriode(a, k, r).some(([id, b]) => recue(id, b) === null)) return false; const S = bougies(a.id); return 'djs'.includes(k) || (k === 'x' ? S.n > (a.monde === 'crypto' ? 365 : 252) * 5.5 : origine(S, k) >= 0); };
const periodesDe = (c, a, r) => { const l = [...(epure(c) ? LES_SIMPLES : LES)[r.id]].filter((k) => assez(a, k, r.id)); return l.length ? l : ['m']; }, nomPeriode = (a, k) => (k === 'x' && !longue(a) ? ['Tout', maj(dixAns(a))] : PERIODES[k]);
// une carte de plus ne doit jamais empêcher la page : s'il lui manque des cours, elle ne se montre pas
const tenter = (f) => { try { return f(); } catch (e) { if (e instanceof SansCours) return ''; throw e; } };
// ce que montre chaque période : quelles bougies, depuis quand, et le prix d'où l'on part
function fenetre(a, k, trait, precis, r = 'semaines') {
  const J = bougies(a.id), n = J.n, N = Math.min(n - 1, { j: 1, x: n - 1 }[k] ?? n - 1 - Math.max(0, origine(J, k))), ref = J.c[n - 1 - N], dit = k === 'x' ? dixAns(a) : DEPUIS[k];
  // les rythmes rapides lisent leurs propres bougies, de cinq ou de quinze minutes
  if (k === 'd') { const M = suite(a.id, 'm'), S = trait ? fil(a.id, 'm', 24) : M; return { S, b: 'm', de: trait ? 0 : M.n - 24, a: S.n, ref: M.c[M.n - 25], dit: DEPUIS.d }; }
  if (k === 'j' && !trait && (r === 'minutes' || r === 'jour')) { const b = serree(a, r), S = suite(a.id, b); return { S, b, de: Math.min(S.debuts[S.debuts.length - 1], S.n - 30), a: S.n, ref, dit: seanceDite(a) }; }
  // les longues périodes, en semaines quand on y pose un repère, en mois sinon
  if (!trait && r === 'annees' && precis && k !== 'm') { const S = semaines(a.id); return { S, b: 's', de: Math.max(0, S.n - { a: 52, c: 260, x: 520 }[k]), a: S.n, ref, dit }; }
  if (!trait && k === 'x') { const S = mois(a.id); return { S, b: 'M', de: Math.max(0, S.n - 120), a: S.n, ref, dit }; } const chaqueJour = precis && r === 'semaines';
  if (k === 'j') { const S = trait ? fil(a.id, 'h') : seance(a.id); return { S, b: 'h', de: 0, a: S.n, ref, dit: seanceDite(a) }; } if (k === 's') { const S = trait ? fil(a.id, 'H') : seances(a.id); return { S, b: 'H', de: 0, a: S.n, ref, dit: DEPUIS.s }; }
  if (trait && (k === 'm' || k === 't')) { const S = fil(a.id, 'j', N); return { S, b: 'j', de: 0, a: S.n, ref, dit }; }
  if (!trait && !chaqueJour && (k === 'a' || k === 'c')) { const S = k === 'a' ? semaines(a.id) : mois(a.id); return { S, b: k === 'a' ? 's' : 'M', de: Math.max(0, S.n - (k === 'a' ? 52 : 60)), a: S.n, ref, dit }; }
  return { S: J, b: 'j', de: Math.max(0, n - N), a: n, ref, dit };
}
const RIEN = { courbes: [], nappe: null, volume: false, moyenneVolume: null, sous: null, zones: [], essais: [], position: null, epingles: [], muet: false, marge: 0, nu: false };

/* ---------- ce qu'il y a sous le graphique ---------- */
function carteMienne(c, a) {
  const s = pour(c, a), t = surLui(s, a.id), m = maintenant(t, a.id), siennesL = siennes(c), elle = siennesL.includes(s), n = m.manque;
  return `<section class="carte x-mienne"><h2>${elle ? 'Ma stratégie, ici' : 'Une stratégie, ici'}</h2><p>${elle ? `« ${esc(s.nom)} »` : `Vous n’en avez pas encore. Voici un réglage de départ pour ce marché, à changer comme vous voulez.`}</p><ul class="x-conditions">${t.conditions.map((x, i) => `<li class="${m.l[i] ? 'oui' : 'non'}"><i>${icone(m.l[i] ? 'coche' : 'croix')}</i><span>${maj(sansTrou(direCondition(x, t.bougie)))}</span></li>`).join('')}</ul><p class="x-bilan"><b>${m.ok ? 'Tout est réuni, au prix de maintenant.' : `Il manque ${n === 1 ? 'une condition' : `${n} conditions`}.`}</b> ${m.ok ? 'C’est un constat, pas une consigne.' : 'Rien à faire, donc. C’est aussi une réponse.'}</p><div class="x-mienne-bas"><button type="button" class="bouton encre petit" data-rejouer>La rejouer ici</button><button type="button" class="lien-simple" data-vers="regles">${elle ? 'La changer' : 'Créer ma stratégie'}</button></div></section>`;
}
/* Les cartes des rythmes rapides : rejouer une séance, et ce que pèsent les frais. */
const carteSeance = (a, r, sobre) => `<section class="carte x-seance"><div><h2>Rejouer une séance</h2><p>${sobre ? 'Une journée passée, en accéléré.' : r.id === 'minutes' ? 'Cinq minutes par bougie.' : 'Quinze minutes par bougie.'} Vous achetez, vous sortez, Nord compte les frais.</p><button type="button" class="bouton petit" data-vers="seance/${a.id}">Commencer</button></div>${petites(a, r)}</section>`;
// un bout de séance, dessiné : le plaisir est déjà dans l'image
function petites(a, r) {
  const S = suite(a.id, r.bougie), n = 22, de = S.debuts[S.debuts.length - 2] + 4, L = S.l.slice(de, de + n), H = S.h.slice(de, de + n), mi = Math.min(...L), ma = Math.max(...H), y = (v) => (8 + (ma - v) / (ma - mi) * 84).toFixed(1); let m = '', b = '';
  for (let i = 0; i < n; i++) { const k = de + i, x = 5 + i * 9.1, haut = S.c[k] >= S.o[k], s = `M${x.toFixed(1)} ${y(S.h[k])}V${y(S.l[k])}M${(x - 2.6).toFixed(1)} ${y(Math.max(S.o[k], S.c[k]))}h5.2V${(+y(Math.min(S.o[k], S.c[k])) + .8).toFixed(1)}h-5.2z`; if (haut) m += s; else b += s; }
  return `<svg class="x-petites" viewBox="0 0 202 100" aria-hidden="true"><path class="monte" d="${m}"/><path class="baisse" d="${b}"/></svg>`;
}
function carteFrais(a, r) {
  const f = frais(a.id) * 200, o = ordinaire(a.id, r.bougie), p = (v) => `${nb(v, v < 1 ? 2 : 1)} %`, M = Math.max(f, o), k = f / o, dit = k > 1.6 ? `Il faut ${nb(Math.ceil(k), 0)} bougies dans le bon sens, juste pour ne rien perdre.` : k > .8 ? 'Une bougie entière dans le bon sens, juste pour ne rien perdre.' : `Les frais prennent ${k > .45 ? 'la moitié' : k > .28 ? 'un tiers' : k > .2 ? 'un quart' : 'une petite part'} d’une bougie dans le bon sens.`;
  return `<section class="carte x-frais"><h2>Les frais, d’abord</h2><dl><div class="cout"><dt>Acheter, puis vendre</dt><dd><i style="--k:${(f / M).toFixed(3)}"></i><b>${p(f)}</b></dd></div><div><dt>Une bougie de ${VITE[r.bougie].pas} minutes</dt><dd><i style="--k:${(o / M).toFixed(3)}"></i><b>${p(o)}</b></dd></div></dl><p>${dit}</p></section>`;
}
// ce que l'on a, et ce que l'on y gagne
const chiffresTenue = (c, p) => `<span><b>${euros(valeur(p))}</b><small>${epure(c) ? `${euros(p.mise)} placés` : quantite(p)}</small></span><span class="${teint(gain(p))}"><b>${signe(gain(p))}</b><small>${pct(gain(p) / p.mise * 100)}</small></span>`;
/** Sous une ligne dans le rouge : la part des frais. Tout juste acheté, ils expliquent tout. */
const direFrais = (p) => { const f = p.frais || 0, t = p.taxe || 0; return f < .005 || gain(p) > -.005 || actif(p.id).prix === null ? '' : queLesFrais(p) ? `C’est ce que ${motsDe(sensDe(p)).cout} a coûté : ${desFrais(f - t, t)}. Le prix, lui, n’a pas ${motsDe(sensDe(p)).bouge}.` : `Dont ${desFrais(f - t, t)}, payés ${motsDe(sensDe(p)).payes}.`; };
// où Nord vend pour nous, en une phrase ; un ordre passé ailleurs sur le site peut n'avoir ni stop, ni objectif
const direSorties = (a, p) => { const { nord, verbe } = motsDe(sensDe(p)), [v1, v2] = versOu(sensDe(p)), b = (v) => `<b>${prixRond(a, v)}</b>`; return p.stop && p.but ? `Nord ${nord} pour vous si le prix ${v1} à ${b(p.stop)}, ou s’il ${v2} à ${b(p.but)}.` : p.stop ? `Nord ${nord} pour vous si le prix ${v1} à ${b(p.stop)}.` : p.but ? `Nord ${nord} pour vous si le prix ${v2} à ${b(p.but)}.` : `Aucun prix de sortie : c’est vous qui ${verbe}.`; };
// à découvert et sans stop, la limite est le double du prix de vente : elle se dit
const direLimite = (a, p) => (p.decouvert && p.liquidation && !p.stop ? ` À ${prixRond(a, p.liquidation)}, le double de votre prix de vente, tout se referme et la mise est perdue.` : '');
// où est le prix entre les deux sorties
const placeEntre = (a, p) => (borne((a.prix - p.stop) / (p.but - p.stop), .03, .97) * 100).toFixed(1) + '%', franchi = (a, p) => [p.stop, p.but, p.decouvert && p.liquidation].some((v) => v && (a.prix - v) * (p.px - v) <= 0);
const entre = (a, p) => { if (!p.stop || !p.but) return `<p class="tenue-dit">${p.stop ? `Stop à <b>${prixDe(a, p.stop)}</b>. Pas d’objectif.` : p.but ? `Objectif à <b>${prixDe(a, p.but)}</b>. Pas de stop.` : `Ni stop, ni objectif : c’est vous qui ${motsDe(sensDe(p)).verbe}.`}${direLimite(a, p)}</p>`; return `<div class="reperes" style="--k:${placeEntre(a, p)}"><i></i><span>Stop<b>${prixDe(a, p.stop)}</b></span><span>Objectif<b>${prixDe(a, p.but)}</b></span></div>`; };
/** Ce que l'on a sur cet actif, une carte par sens : l'achat, la vente à découvert. Et le geste qui la referme. */
const cartesTenues = (c, a) => [position(c, a.id), decouverte(c, a.id)].filter(Boolean).map((p, i) => {
  const sens = sensDe(p), court = enBaisse(sens), fermer = `<button type="button" class="bouton encre petit" data-vendre="${a.id}" data-sens="${sens}">${refermer(sens)}</button>`;
  return `<section class="carte tenue${i ? '' : ' en-bas'}" data-tenue="${sens}"><h2>${court ? 'Votre vente à découvert' : 'Vous en avez'}</h2><div class="tenue-l">${chiffresTenue(c, p)}</div><p class="tenue-frais">${direFrais(p)}</p>${epure(c) ? `<p class="tenue-dit">${court ? 'Vous gagnez quand le prix baisse. ' : ''}${direSorties(a, p)}${direLimite(a, p)}</p>${ligneFin(c, p)}${fermer}` : `${entre(a, p)}${ligneFin(c, p)}<div class="tenue-gestes">${fermer}<button type="button" class="lien-simple" data-sorties data-sens="${sens}" aria-haspopup="dialog">${p.stop || p.but ? 'Changer le stop ou l’objectif' : 'Ajouter un stop ou un objectif'}</button></div>`}</section>`;
}).join('');
// les vrais prix d'autrefois, pour les cinq marchés qui en ont : la carte du jeu, en petit
function carteJeu(a) { const x = invitationDe(a.id); if (!x) return ''; const f = monde(a.monde).fond; return `<section class="x-jeu" style="--j1:${f[0]};--j2:${f[1]};--j3:${f[2]}"><h2>Rejouer ${nomDe(x.id)} depuis ${x.an}</h2><p class="bj-dit"><span>${x.jour}.</span> ${x.dit} <b>${x.prix}</b>. Et après ?</p><p class="bj-vrai">Vrais prix, argent fictif.${x.note ? ` ${x.note}` : ''}</p><button type="button" class="bouton" data-vers="temps/${x.id}/${x.an}/partir">Jouer la suite</button></section>`; }

/* ---------- un achat rejoué, raconté ---------- */
function direAchat(e, a, s) {
  const S = suite(a.id, s.bougie), n = e.i1 - e.i0, u = s.bougie === 's' ? 'semaine' : a.monde === 'crypto' ? 'jour' : 'séance', temps = s.bougie === 'j' ? `${n} ${u}${n > 1 ? 's' : ''}` : dureeDite(s.bougie, n), f = (v) => prixDe(a, v), g = `<b class="${e.euros >= 0 ? 'plus' : 'moins'}">${signe(e.euros, 0)}</b>`;
  const debut = `${s.bougie === 's' ? 'La ' + quandEst(S, e.i0, 's') : 'Le ' + (vite(s.bougie) ? quandEst(S, e.i0, s.bougie) : leJour(S.t[e.i0]))}, tout est réuni : achat à ${f(e.px)}.`, saute = e.issue === 'stop' && (s.sens === 'vente' ? e.sortie > e.stop * 1.0005 : e.sortie < e.stop * .9995);
  return `${debut} ${{ but: `${maj(temps)} plus tard, l’objectif est touché.`, stop: saute ? `${maj(temps)} plus tard, le prix ouvre plus bas que le stop : sortie à ${f(e.sortie)}, au lieu de ${f(e.stop)}.` : `${maj(temps)} plus tard, le stop est touché.`, suivi: `Le stop a suivi le prix, et l’a rattrapé ${temps} plus tard.`, signal: `${maj(temps)} plus tard, votre condition de sortie est vraie.`, duree: `Au bout de ${temps}, ni stop ni objectif : sortie à ${f(e.sortie)}.`, soir: `La journée se termine : on referme à ${f(e.sortie)}.`, cours: 'Celui-ci est encore ouvert.' }[e.issue]} ${g}`;
}

const coteDe = (ou) => (ou === 'baisse' ? 'SHORT' : 'LONG');
// la pastille du score, près du prix. Tant qu'il n'est pas lu, sa place est gardée ; un actif trop jeune n'en a pas
const pastille = (a) => { const s = scoreIci(a.id); return s ? puce(s) : ''; };

export const fiche = {
  titre: (c, id) => lui(id).n,
  // chez soi : ce que la page va chercher dès l'arrivée, d'un seul coup
  besoins(c, id) { const a = lui(id); if (brut(c)) return pro.besoins(c, a); const r = rythmeDe(c), s = pour(c, a), l = ['j', 'f', ...(rapide(r) ? [r.bougie, serree(a, r.id)] : []), ...(vite(s.bougie) ? [s.bougie] : [])]; return [...[...new Set(l)].map((b) => [a.id, b]), ...autresDe(a, r.id), ...besoinsAnalyse(c, a.id)]; },
  bande(c, id) {
    const a = lui(id); if (brut(c)) return pro.bande(c, a); exiger(a.id); exigerPrix(a.id); const sobre = epure(c), s = enCourbe(c), r = rythmeIci(c, a), P = periodesDe(c, a, r); if (vu !== a.id) { vu = a.id; clair = null; } if (allure !== r.id) { allure = r.id; clair = null; periode = r.vue; } if (!P.includes(periode)) periode = P.includes(r.vue) ? r.vue : P[P.length - 1];
    return `<div class="x-tete"><button type="button" class="rond-clair retour-p" data-retour aria-label="Retour">${icone('retour')}</button>${jeton(a, 'grand')}${nomDeFiche(a, `<small>${sobre ? lieu(a) : `<button type="button" class="x-mode" data-rythme aria-haspopup="dialog" aria-label="Mode ${modeDe(a.monde)}, rythme : ${r.nom.toLowerCase()}. Changer de rythme">${icone(r.icone)}<span><span class="long">Mode ${modeDe(a.monde)}, </span>${{ minutes: 'en minutes', jour: 'en journée', semaines: 'en semaines', annees: 'en années' }[r.id]}</span>${icone('bas')}</button>`}</small>`)}${etoile(c, a)}<button type="button" class="rond-clair cloche${alertee(c, a) ? ' posee' : ''}" data-alerter aria-label="${esc(clocheDit(c, a))}">${icone('cloche')}</button></div>
    <div class="x-prix"><span class="x-combien"><b class="chiffres" id="x-prix">${prixDe(a)}</b>${c.vrai || enE(a) ? `<small id="x-euros">${enE(a)}</small>` : ''}</span><span class="x-score" id="x-score">${pastille(a)}</span><span class="x-etat"><span class="a-gain" id="x-var"></span><span class="x-aussi" id="x-aussi"></span><span class="x-alertes" id="x-alertes">${etiquettes(c, a)}</span></span><button type="button" class="en-bougies" data-bougies${sobre ? ` hidden aria-label="Revenir à la courbe">${icone('courbe')}<span>Courbe</span>` : ` aria-pressed="${!s}">${icone('bougies')}<span>Bougies</span>`}</button></div>
    <div class="x-courbe" id="x-courbe"></div>
    <div class="x-indics" role="group" aria-label="Repères ${esc(sur(a))}">${sobre ? '' : `<button type="button" class="x-geste" data-visite>${icone('boussole')}Montrez-moi</button>`}${indicsDe(a, r.id).map((k) => `<button type="button" data-indic="${k}" aria-pressed="false">${INDICS[k].nom}</button>`).join('')}${sobre ? '' : `<button type="button" class="x-geste" data-rejouer>${icone('regles')}Stratégie</button>`}</div>
    <div class="periodes" role="group" aria-label="Période">${P.map((k) => `<button type="button" data-periode="${k}" aria-label="${nomPeriode(a, k)[1]}" aria-pressed="${k === periode}">${nomPeriode(a, k)[0]}</button>`).join('')}</div>
    <div class="x-gestes" role="group" aria-label="Avec votre argent fictif"></div>
    <p class="x-comment">Touchez un repère : Nord vous le montre, et vous dit comment le lire.</p>
    <section class="x-recit" aria-label="Nord raconte" hidden></section>
    <div class="x-ordre"><div class="x-dessus"><div class="x-bulle"><p class="mot-nord">${r !== rythmeDe(c) ? 'Pas de petites bougies pour lui : je le lis en semaines. ' : ''}${etroit.matches && s ? '' : description(a, r.id)}</p><span class="x-choix"><button type="button" data-visite>Montrez-moi<span class="x-ou"> sur la courbe</span></button>${sobre ? '' : '<button type="button" data-rejouer><span class="long">Ma stratégie</span><span class="court">Stratégie</span></button>'}</span></div><i class="place-nord" data-pose="derriere" data-ry="-.12"></i></div><div class="ticket-carte" data-ticket></div></div>`;
  },
  feuille(c, id) {
    const a = lui(id); if (brut(c)) return pro.feuille(c, a); const sobre = epure(c), al = rythmeIci(c, a), vif = rapide(al), long = al.id === 'annees', tenues = cartesTenues(c, a), m = monde(a.monde), r = reperesDe(a), l = leconsDe(c, m).map((n) => LECONS[n]).filter((x) => !c.lues.includes(x.n)).slice(0, 2);
    const quand = `<div><dt>Quand</dt><dd>${r.quand}${r.fort ? ` ${r.fort}` : ''}</dd></div>`, savoir = `<section class="carte x-savoir"><h2>${sobre ? 'Ce marché' : 'Bon à savoir'}</h2><dl>${quand}${sobre ? '' : `<div><dt>Ce qui fait bouger le prix</dt><dd>${maj(r.bouge)}.</dd></div><div><dt>Le piège</dt><dd>${r.piege}</dd></div>`}</dl></section>`; // qui débute a lu le reste dans « Ce qui peut le secouer »
    const lecons = l.length ? `<section class="carte lecons-liees"><h2>Pour aller plus loin</h2>${l.map((x) => `<button type="button" data-vers="lecon/${x.n}"><b>${icone('livre')}</b><span>${x.t}<small>${COURT} min</small></span>${icone('fleche')}</button>`).join('')}</section>` : '', pied = `<p class="pied-e">${!c.vrai ? 'Prix d’exemple.' : a.ancien ? `Dernier cours connu, celui du ${leJour(a.jour)}.` : `Vrai prix, ${fraicheur(symboleDe(a.id)).replace(/'/g, '’')}.`} Rien ici n’est un conseil d’investissement.</p>`;
    // quatre rubriques, dans l'ordre où l'on en a besoin : lire, savoir ce qui se dit, s'exercer, comprendre le marché
    const P = [['analyse', 'Analyse', `<div class="x-an">${blocScore(c, a.id)}${blocAnalyse(c, a.id)}</div>${long ? carteLong(a) : ''}`], ['actus', 'Actualités', cartePourquoi(c, a)], ['essai', 'Essayer', `${vif ? tenter(() => carteSeance(a, al, sobre)) : ''}${sobre && !siennes(c).length ? '' : tenter(() => carteMienne(c, a))}${carteJeu(a)}${long ? carteMois(a) : ''}`], ['savoir', 'À savoir', `${vif ? tenter(() => carteFrais(a, al)) : ''}${savoir}${lecons}`]].filter((x) => x[2]);
    return `${tenues ? `<div class="x-tenues">${tenues}</div>` : ''}${ancres(P)}<div class="x-parts">${P.map(partie).join('')}</div>${pied}`;
  },
  // Près du prix, acheter et vendre. « Vendre » referme ce que l'on a ; sans rien, il parie sur la baisse. Qui débute et n'a rien ne voit qu'« Acheter » : on ne vend pas ce que l'on n'a pas, et le ticket garde les deux côtés. La cloche, en haut, pose les alertes.
  barre(c, id) { const a = lui(id), p = position(c, a.id) || decouverte(c, a.id); return `<button type="button" class="bouton" data-ordre>Acheter</button>${p ? `<button type="button" class="bouton encre" data-vendre="${a.id}" data-sens="${sensDe(p)}">${refermer(sensDe(p))}</button>` : epure(c) ? '' : '<button type="button" class="bouton encre" data-ordre="baisse">Vendre</button>'}`; },
  // la même chose dans l'en-tête, quand le prix est passé plus haut
  entete(c, id) { const a = lui(id), [achat, vente] = fiche.barre(c, id).split('</button>'); return `<button type="button" class="rond-clair" data-retour aria-label="Retour">${icone('retour')}</button><span class="b-qui">${jeton(a)}<span><b>${esc(a.n)}</b><small data-px="${a.id}">${prixDe(a)}</small></span></span><span class="b-gestes">${achat}</button>${brut(c) ? `${vente}</button>` : ''}</span>`; },
  presser(ctx, e, id) { const a = lui(id), b = e.target.closest('button'); if (!b) return; if ('ordre' in b.dataset) (brut(ctx.c) ? ouvrirOrdre : ouvrirTicket)(ctx, a, 0, coteDe(b.dataset.ordre)); else if (b.dataset.vendre) vendreActif(ctx, b.dataset.vendre, null, b.dataset.sens); else if ('alerter' in b.dataset) poserAlerte(ctx, a.id); },
  accueillir: (z, r) => voler(r, $('.jeton', z)),
  mode: (c, id) => lui(id).monde,
  autour(c, id) { const p = position(c, lui(id).id) || decouverte(c, lui(id).id), veille = p && !p.stop ? `Et c’est vous qui ${motsDe(sensDe(p)).verbe}.` : epure(c) ? 'Je veille sur le prix.' : 'Le stop veille.'; return [['.tenue', p ? { plus: `Vous gagnez, pour l’instant.\n${veille}`, nul: `Tout juste ${p.decouvert ? 'vendu' : 'acheté'}.\n${veille}`, moins: `Vous perdez, pour l’instant.\n${epure(c) || !p.stop ? veille : 'Le stop est là pour ça.'}` }[teint(gain(p))] : ''], ['.pr-pourquoi', 'Touchez un titre,\nje vous l’explique.'], ['.sc-carte', 'Douze signes, un seul chiffre.\nTouchez une ligne : je détaille.'], ['.rg-carte', 'Cinq choses à regarder,\ndans cet ordre.'], ['.x-savoir', epure(c) ? 'Quand il bouge,\net pourquoi.' : 'Lisez le piège.\nTout le monde y passe.'], ['.x-jeu', 'De vrais prix, d’autrefois.\nOn rejoue ?'], ['.x-mienne', 'Vos règles, sur cet actif.\nOn la rejoue ici ?'], ['.x-seance', 'On rejoue une séance ?\nJe monte sur les bougies.'], ['.x-frais', 'Les frais se paient\nmême quand on se trompe.'], ['.n-long', 'Sur dix ans,\nc’est ça qui compte.'], ['.n-mois', 'La même somme, chaque mois.\nSans se demander quand.'], ['.lecons-liees', 'Ces leçons parlent\nde ce que vous voyez.']].map(([s, dit]) => [visible(s), dit]); },
  // toucher Nord, c'est lui demander de raconter
  touche(ctx) { if (!fiche.raconter || ctx.racine.classList.contains('raconte')) return false; fiche.raconter(); return true; },

  monter(z, ctx, id, geste, ou, heures) {
    const a = lui(id), c = ctx.c, plage = lirePlage(heures); if (brut(c)) return monterPro(z, ctx, a, geste, ou, plage); const ry = rythmeIci(c, a), hote = $('#x-courbe', z), px = $('#x-prix', z), vr = $('#x-var', z), au = $('#x-aussi', z), eu = $('#x-euros', z), recit = $('.x-recit', z), dessus = $('.x-dessus .place-nord', z), bulle = $('.x-bulle', z), bougiesB = $('[data-bougies]', z), sobre = epure(c), fmt = (v) => prixDe(a, v);
    const passe = (marche ?? c.ici) !== a.monde && !geste; marche = a.monde;
    let etat = enCourbe(c) ? 'simple' : 'bougies', F = null, histoire = null, dit = null, minute = 0; c.missions[1] = 1; ctx.garder(); const plusTard = (f, ms) => { clearTimeout(minute); minute = setTimeout(() => z.isConnected && f(), calme.matches ? 0 : ms); }, conte = () => etat === 'visite' || etat === 'strategie';
    const options = () => { F = fenetre(a, periode, etat === 'simple', !!clair, ry.id); const p = clair && etat === 'bougies' ? INDICS[clair].pose(a, F.b) : {}, { ref: _r, dit: _, ...v } = F; return { ...RIEN, ...v, trait: etat === 'simple', axes: etat !== 'simple', ...p, lignes: [...(p.lignes || []), ...(sobre || clair || etat !== 'bougies' ? [] : lignesTenues(c, a)), ...traits(c, a)] }; };
    let doigt = false; const dire = (i = -1) => { const v = i < 0 ? a.prix : F.S.c[i], d = c.vrai && i < 0 && periode === 'j' && a.v !== null && !conte() ? a.v : (v / F.ref - 1) * 100; /* la variation du jour : le même chiffre que dans les listes */ px.textContent = fmt(v); if (eu) eu.textContent = enE(a, v); vr.className = 'a-gain ' + teint(d); vr.innerHTML = typo(`${icone(flecheDe(d))}${varDe(d)} <span>${i < 0 ? bref(F.dit) : quandEst(F.S, i, F.b)}</span>`); vr.hidden = i < 0 && periode === 'j' && a.contrat && a.v === null; /* un contrat à terme vient de changer d'échéance : sa variation du jour ne veut rien dire */ const jour = i < 0 && periode !== 'j' && a.v !== null && !conte(); au.className = `x-aussi ${teint(a.v)}`; au.innerHTML = jour ? typo(`<b>${varDe(a.v)}</b> ${bref(seanceDite(a))}`) : ''; };
    // le doigt sur une bougie : Nord la lit à voix haute
    const mot = $('.mot-nord', bulle), lire = (i) => { if (etat !== 'bougies') return; if (i < 0) { if (dit !== null) mot.textContent = dit; dit = null; return; } if (dit === null) dit = mot.textContent; const S = F.S, o = S.o[i], f = S.c[i], q = quandEst(S, i, F.b); mot.classList.remove('change'); mot.textContent = typo(`${q === 'maintenant' ? 'En ce moment' : maj(q)} : ouvre à ${fmt(o)}, ${i === S.n - 1 && !S.clos ? 'en est' : 'finit'} à ${fmt(f)}. ${innerHeight < 600 ? '' : Math.abs(f / o - 1) < .0002 ? 'Presque rien n’a bougé.' : f > o ? 'La bougie est verte : le prix a monté.' : 'La bougie est rouge : le prix a baissé.'}`.trim()); };
    const court = () => etroit.matches && etat === 'simple', dites = (t) => { dit = null; if (court()) { mot.textContent = ''; delete mot.dataset.dit; } else ctx.mot(t); };
    z.dataset.etat = etat; const g = chandelles(hote, { ...options(), nom: `Prix, ${a.n}`, fmt, survol: (i) => { doigt = i >= 0; if (conte()) return; dire(i); lire(i); } }); dire(); setTimeout(() => g.tracer(900), 80);
    // un autre marché : Nord prévient, ses repères arrivent un à un, puis il dit l'essentiel
    if (passe && !court()) { mot.textContent = typo(passage(a)); mot.style.whiteSpace = 'pre-line'; let k = 0; if (!calme.matches) for (const b of [$('.x-mode', z), ...$$('.x-indics [data-indic]', z)]) b?.animate([{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }], { duration: 460, delay: 520 + 90 * k++, easing: 'cubic-bezier(.22,1.3,.36,1)', fill: 'backwards' }); setTimeout(() => { if (z.isConnected && !conte() && !clair && mot.textContent === typo(passage(a))) { mot.style.whiteSpace = ''; dites(description(a, ry.id)); } }, 3400); }
    const P = promeneur(ctx, hote, g, (x) => histoire && recit.style.setProperty('--x', x.toFixed(1) + 'px')), croix = fermer('Revenir au prix');

    // d'un état à l'autre : simple, bougies, visite, stratégie
    const tel = () => !grand(); function passer(neuf, duree = 620) {
      const avant = etat, contait = conte(); etat = neuf; z.dataset.etat = neuf; const c2 = conte(); if (c2 !== contait) ctx.passer(c2 ? () => { if (z.isConnected && conte()) finir(); } : null); /* la touche Retour referme le récit */ recit.hidden = !c2; ctx.racine.classList.toggle('raconte', c2); dessus.dataset.pose = tel() && neuf === 'bougies' ? 'debout' : 'derriere'; if (sobre) bougiesB.hidden = neuf !== 'bougies'; else bougiesB.setAttribute('aria-pressed', neuf === 'bougies'); if (!c2) { histoire = null; P.oublier(); ctx.loger(dessus); g.changer(options(), duree); dire(); jetons(); } else if (avant !== neuf) P.cadrer(); }
    const jetons = () => { if (!clair || etat !== 'bougies') $('.x-comment', z).textContent = 'Touchez un repère\u00a0: Nord vous le montre, et vous dit comment le lire.'; for (const b of $$('.x-indics [data-indic]', z)) b.setAttribute('aria-pressed', etat === 'bougies' && b.dataset.indic === clair); for (const b of $$('[data-periode]', z)) b.setAttribute('aria-pressed', b.dataset.periode === periode); }; jetons(); dessus.dataset.pose = tel() && etat === 'bougies' ? 'debout' : 'derriere';
    const garderEtat = (e) => { if (sobre) return; c.graphe = e; ctx.garder(); };
    const bonne = (k) => { const { ou, vue } = INDICS[k]; return ou.includes(periode) && assez(a, periode, ry.id) ? periode : [vue, ...ou].find((x) => assez(a, x, ry.id)) || periode; }; // la période où ce repère se lit, si l'actif l'a
    const allumer = (k, montrer) => ctx.avec(k ? pourPeriode(a, bonne(k), ry.id) : [], () => { if (z.isConnected) eclairer(k, montrer); }), eclairer = (k, montrer) => { clair = k; if (k) periode = bonne(k); if (etat !== 'bougies') { garderEtat('bougies'); passer('bougies'); } else { g.changer(options()); dire(); jetons(); } if (k) { const [d, comment] = INDICS[k].lire(a, F.b); dites(d); poser($('.x-comment', z), comment); ctx.humeur('montre', grand() ? 1 : -1, 2.4); const b = $(`.x-indics [data-indic="${k}"]`, z), r = b.parentNode; if (r.scrollWidth > r.clientWidth + 2) r.scrollTo({ left: b.offsetLeft - r.clientWidth / 2 + b.offsetWidth / 2, behavior: calme.matches ? 'auto' : 'smooth' }); } else dites(description(a, ry.id)); if (montrer) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); };

    /* ---------- le guide : quoi regarder, dans quel ordre (regarder.js) ---------- */
    // Sur la courbe pour qui débute, sur les bougies pour qui a les bases. Chaque arrêt a sa fenêtre : une année pour situer, un mois pour l'agitation.
    function guider(d, voulu) {
      const S = bougies(a.id), l = [...arrets(a, d, sobre), conclusion(a, d)], k = Math.max(0, l.findIndex((x) => x.id === voulu)), m = l[k].montre; clearTimeout(minute); histoire = { sorte: 'guide', l, k: -1, b: 'j' }; passer('visite'); F = { ...fenetre(a, 'a', true), S, b: 'j' };
      g.changer({ ...RIEN, S, b: 'j', de: m.de, a: S.n, trait: sobre, axes: true, air: 1, marge: tel() && innerHeight < 501 ? 44 : 58, muet: true, lignes: [] }, 720); P.oublier(); P.aller(m.i0, 1, { trait: sobre }); P.monter(); arretDe(k);
    }
    function arretDe(k) {
      const { l } = histoire, n = l.length, x = l[k], m = x.montre; histoire.k = k; const fin = sansRegle(c) ? '<button type="button" class="bouton petit" data-fin>Terminer</button>' : '<button type="button" class="bouton petit" data-rejouer>Ma stratégie, ici</button>';
      changerRecit(`${croix}<div class="r-arret">${x.score ? roue(x.score, 'sc-m') : ''}<p class="r-dit" aria-live="polite"><b>${x.titre}</b>${esc(x.surLaCourbe)}</p></div>${bas(k, n, x.fin ? fin : '')}`); remplir(recit);
      g.changer({ de: m.de, a: bougies(a.id).n, zones: m.zones || [], courbes: m.courbes || [], lignes: m.lignes || [] }, k ? 640 : 720);
      const pas = Math.abs(m.i1 - m.i0) > 3; P.aller(m.i0, k ? 620 : 1, { trait: sobre }); ctx.humeur(m.humeur, m.humeur === 'cherche' ? -1 : 1, 2.4); if (pas) { if (calme.matches) P.aller(m.i1, 1, { trait: sobre }); else plusTard(() => { if (histoire?.k === k && histoire.sorte === 'guide') P.aller(m.i1, 1500, { trait: sobre }); }, 780); }
      $('[data-avance],.bouton', recit)?.focus({ preventScroll: true });
    }

    /* ---------- la visite d'un rythme rapide : là ça descend, là ça monte, pourquoi ---------- */
    const changerRecit = (html) => { poser(recit, html); if (!calme.matches) recit.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 240, easing: 'ease-out' }); };
    function raconter(depuis = 0) { const l = visite(a, ry.id), K = cadre(a, ry.id); clearTimeout(minute); histoire = { sorte: 'visite', l, k: -1, b: K.b }; passer('visite'); F = { ...fenetre(a, { minutes: 'j', jour: 'j', semaines: 't', annees: 'x' }[ry.id], true), S: K.S, b: K.b }; dire(); g.changer({ ...RIEN, S: K.S, b: K.b, de: l[0].de, a: l[0].a, trait: false, axes: true, air: 1, marge: tel() && innerHeight < 501 ? 44 : 58, muet: true, lignes: [] }, 720); P.oublier(); P.aller(l[0].i0 ?? l[0].ici, 1); P.monter(); etapeDe(depuis); }
    function etapeDe(k) {
      const { l } = histoire, n = l.length, nue = l[k].fin && !l[k].vif && sansRegle(c), x = nue ? { ...l[k], texte: `${l[k].texte.split(' ? ')[0]} ? Personne ne le sait. Et c’est vrai pour tout le monde.` } : l[k]; histoire.k = k; changerRecit(`${croix}<p class="r-dit" aria-live="polite">${x.texte}</p>${bas(k, n, x.fin ? (nue ? '<button type="button" class="bouton petit" data-fin>Revenir au prix</button>' : x.vif ? `<button type="button" class="bouton petit" data-vers="seance/${a.id}">Rejouer une séance</button>` : `<button type="button" class="bouton petit" data-rejouer>Ma stratégie, ici</button>`) : '')}`);
      g.changer({ zones: x.i1 !== undefined ? [{ i0: x.i0, i1: x.i1, classe: x.sens }] : [], courbes: x.moyenne || x.fin ? [{ vals: ligneDoree(a, histoire.b), classe: 'deux' }] : [] }, k ? 420 : 720);
      if (x.i1 !== undefined) { P.aller(x.i0, k ? 620 : 1); plusTard(() => { if (histoire?.k !== k || histoire.sorte !== 'visite') return; ctx.humeur(x.sens === 'baisse' ? 'glisse' : 'grimpe', 1, 1.7); P.aller(x.i1, 1700); plusTard(() => ctx.humeur(x.sens === 'baisse' ? 'surprise' : 'joie', 1), 1800); }, k ? 760 : 820); if (calme.matches) P.aller(x.i1, 1); } else { P.aller(x.ici, 900); ctx.humeur(x.pourquoi ? 'cherche' : x.moyenne ? 'montre' : 'parle', -1, x.pourquoi ? 3.4 : 2.6); }
      $('[data-avance],[data-rejouer],.bouton', recit)?.focus({ preventScroll: true });
    }

    /* ---------- la stratégie, rejouée ici ---------- */
    const lesQuelles = () => { const l = [...siennes(c)], d = depart(a.monde, c.rythme); if (!l.some((x) => x.monde === a.monde && JSON.stringify(x.conditions) === JSON.stringify(d.conditions))) l.push(d); return l; };
    function strategie(laquelle) {
      const L2 = lesQuelles(), voulue = laquelle ?? pour(c, a), s0 = L2.find((x) => x === voulue) || L2.find((x) => JSON.stringify(x.conditions) === JSON.stringify(voulue.conditions)) || L2[0], s = surLui(s0, a.id); ctx.avec([[a.id, vite(s.bougie) ? s.bougie : 'j']], () => { if (z.isConnected) jouerIci(s, s0, L2); });
    }
    function jouerIci(s, s0, L2) {
      let r = null; try { r = rejouer(s); } catch (e) { if (!(e instanceof SansCours)) throw e; ctx.dire('Cet actif n’a pas les petites bougies de cette stratégie.'); return; } const l = r.essais; clearTimeout(minute); histoire = { sorte: 'strategie', s, s0, r, l, L2, k: -1 }; passer('strategie'); apercu();
    }
    const quoi = () => { const { L2, s0 } = histoire; return L2.length > 1 ? `<span class="r-choix"><b aria-hidden="true">${esc(s0.nom)}</b>${icone('bas')}${liste('data-laquelle', 'laquelle', 'Stratégie', L2.map((x, i) => [i, x.nom, { i: 'boussole' }]), L2.indexOf(s0))}</span>` : `<b class="r-nom">${esc(s0.nom)}</b>`; };
    function apercu() {
      const { s, r, l } = histoire, n = r.t.length, S = suite(a.id, s.bougie), K = (r.finGarde / 10000 - 1) * 100, retire = histoire.s0.conditions.length - s.conditions.length, quand = surCombien(s.bougie, r.t); histoire.k = -1;
      const ouvert = l.length - r.faits, creux = `avec un creux de −${nb(r.creuxGarde, 0)}\u202f%`;
      const dont = ouvert ? `${l.length} achats, dont un encore ouvert` : `${l.length} achats`; // le même nombre que dans la case
      changerRecit(`${croix}<div class="r-tete">${quoi()}<span class="long">${quand}<span>${vite(s.bougie) ? '' : `, en risquant ${nb(s.risque, s.risque % 1 ? 1 : 0)} % par achat`}</span></span></div>${l.length ? `${faits(r)}<p class="r-dit">${r.faits < 30 ? `${dont} : trop peu pour conclure. ` : ouvert ? `${dont}. ` : ''}Acheter et garder : ${pct(K, 0)}, ${creux}.${retire ? ' Sans la condition de volume, qui n’existe pas ici.' : ''}</p>` : '<p class="r-dit">Ici, vos conditions n’ont jamais été vraies ensemble. Aucun achat. Essayez-en une de moins.</p>'}<p class="r-note"><span class="long">Frais compris.</span><span class="court">${maj(quand.replace('sur ', ''))}, frais compris.</span> ${DEMAIN}</p><div class="r-bas">${l.length ? '<button type="button" class="bouton petit" data-achat="0">Voir chaque achat</button>' : ''}<button type="button" class="lien-simple" data-vers="regles">Mes règles</button></div>`);
      g.changer({ ...RIEN, S, b: s.bougie, de: S.n - n, a: S.n, trait: true, axes: true, air: Math.round(n * .02), marge: 40, muet: true, nu: true, lignes: [], essais: l.map((e) => ({ i0: e.i0, i1: e.i1, px: e.px, sortie: e.sortie, r: e.r })) }, 760); P.oublier(); P.aller(S.n - Math.round(n * .12), 1, { trait: true }); P.monter(); plusTard(() => ctx.humeur(!r.faits ? 'cherche' : r.somme > 0 ? 'fier' : 'doux', 1, 2.2), 700); $('[data-achat],[data-vers]', recit)?.focus({ preventScroll: true });
    }
    function achat(k) {
      const { s, l } = histoire, e = l[k], S = suite(a.id, s.bougie), long = e.i1 - e.i0, de = Math.max(0, e.i0 - Math.max(12, Math.round(long * .7))), fin = Math.min(S.n, e.i1 + Math.max(6, Math.round(long * .35))), p = poses(s, a.id); histoire.k = k; const n = l.length;
      changerRecit(`${croix}<div class="r-tete"><b class="r-nom">Achat ${k + 1} sur ${n}</b><button type="button" class="lien-simple" data-ensemble>Tout revoir</button></div><p class="r-dit" aria-live="polite">${direAchat(e, a, s)}</p><div class="r-bas"><button type="button" class="rond-clair" data-achat="${k - 1}" aria-label="Achat précédent"${k ? '' : ' disabled'}>${icone('retour')}</button><button type="button" class="bouton petit" data-achat="${k + 1 < n ? k + 1 : 0}">${k + 1 < n ? 'Le suivant' : 'Revenir au premier'}</button></div>`);
      g.changer({ ...RIEN, S, b: s.bougie, de, a: fin, trait: false, axes: true, air: 1, marge: 46, muet: true, lignes: [], courbes: p.courbes, nappe: p.nappe, sous: innerHeight > 560 ? p.sous : null, position: { i0: e.i0, i1: e.i1, px: e.px, stop: e.stop, but: e.but, sortie: e.sortie, r: e.r } }, 760);
      P.oublier(); P.aller(e.i0, 1); plusTard(() => { if (histoire?.k !== k) return; P.aller(e.i1, borne(long * 60, 500, 1600)); plusTard(() => ctx.humeur(e.r > 0 ? 'joie' : 'peine', 1), borne(long * 60, 500, 1600) + 80); }, 820); if (calme.matches) P.aller(e.i1, 1); $('[data-achat]:not([disabled]).bouton', recit)?.focus({ preventScroll: true });
    }
    let lu = 0; function finir(rendre = true) { clearTimeout(minute); const y = lu; lu = 0; ctx.racine.classList.remove('nord-devant'); ctx.humeur('calme'); passer(enCourbe(c) ? 'simple' : 'bougies', 700); if (rendre && y) { scrollTo({ top: y, behavior: calme.matches ? 'auto' : 'smooth' }); $('.fe-actif:not(.part) [data-montre]', ctx.racine)?.focus({ preventScroll: true }); return; } if (rendre) ($(sobre ? 'h1' : grand() || etat === 'simple' ? '.x-choix [data-visite]' : '.x-indics [data-visite]', z))?.focus({ preventScroll: true }); }
    const enHaut = () => { if (scrollY > 24) scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); };
    const parLaVisite = () => ctx.avec(pourPeriode(a, { minutes: 'j', jour: 'j', semaines: 't', annees: 'x' }[ry.id], ry.id), () => { if (z.isConnected) raconter(); });
    // les cinq arrêts, à partir de celui que l'on demande ; sans dossier (actif trop jeune, panne), la visite d'avant
    fiche.montrer = (voulu) => { lu = scrollY > 200 ? scrollY : 0; enHaut(); ctx.humeur('cherche', 1, 1.6); lireDossier(a.id).then((d) => { if (!z.isConnected) return; if (d) guider(d, voulu); else parLaVisite(); }, () => z.isConnected && parLaVisite()); };
    fiche.raconter = () => { if (rapide(ry)) { enHaut(); parLaVisite(); } else fiche.montrer(); }; fiche.rejouer = () => { enHaut(); strategie(); }; fiche.voir = (k) => allumer(k, true);

    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if (d.periode) { const k = d.periode; ctx.avec(pourPeriode(a, k, ry.id), () => { if (!z.isConnected) return; if (!assez(a, k, ry.id)) { b.hidden = true; ctx.dire('Pas de prix aussi rapprochés pour lui.'); return; } periode = k; if (clair && !INDICS[clair].ou.includes(periode)) clair = null; g.changer(options()); dire(); jetons(); dites(raconte(a, periode, F.ref)); }); }
      else if ('bougies' in d) { clair = null; const v = etat === 'bougies' ? 'simple' : 'bougies'; garderEtat(v); passer(v); dites(v === 'bougies' ? 'Une bougie, une période. Posez le doigt dessus, je vous la lis.' : description(a, ry.id)); }
      else if (d.indic) allumer(clair === d.indic ? null : d.indic); else if ('visite' in d) fiche.raconter(); else if ('rejouer' in d) fiche.rejouer(); else if ('fin' in d) finir(); else if ('avance' in d) { enHaut(); (histoire.sorte === 'guide' ? arretDe : etapeDe)(histoire.k + 1); } else if ('recule' in d) (histoire.sorte === 'guide' ? arretDe : etapeDe)(histoire.k - 1); else if ('scVoir' in d) allerAuScore(ctx); else if (d.achat !== undefined) { enHaut(); achat(+d.achat); } else if ('ensemble' in d) { enHaut(); apercu(); }
      else if ('rythme' in d) ouvrirRythme(ctx, a.id);
      else if (d.suivre) basculerSuivi(ctx, b); else if ('alerter' in d) poserAlerte(ctx, a.id); else if (d.oter) { ctx.humeur('calme'); retirerAlerte(ctx, +d.oter, () => { if (z.isConnected) alertes(); }); $('.cloche', z).focus({ preventScroll: true }); }
    });
    z.addEventListener('change', (e) => { if (e.target.matches('[data-laquelle]')) strategie(histoire.L2[+e.target.value]); });
    z.addEventListener('keydown', (e) => { if (!conte()) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finir(); } });
    const alertes = () => { const l = $('#x-alertes', z), n = l.childElementCount, k = $('.cloche', z); poser(l, etiquettes(c, a)); k.classList.toggle('posee', !!l.childElementCount); k.setAttribute('aria-label', typo(clocheDit(c, a))); if (!conte()) g.changer(options()); if (l.childElementCount > n && !calme.matches) l.firstElementChild.animate([{ opacity: 0, transform: 'scale(.8)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1.3,.36,1)' }); }; ctx.racine.addEventListener('alertes', alertes);
    // la pastille arrive avec le dossier, puis le suit
    const noter = () => { const o = $('#x-score', z), h = pastille(a); if (!o || o.dit === h) return; const premiere = !o.childElementCount; o.dit = h; poser(o, h); if (premiere && h && !calme.matches) o.firstElementChild.animate([{ opacity: 0, transform: 'scale(.86)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.22,1.3,.36,1)' }); }; ctx.racine.addEventListener('dossier', noter);
    const large = matchMedia('(min-width:1000px)'), change = () => { if (!conte()) dessus.dataset.pose = tel() && etat === 'bougies' ? 'debout' : 'derriere'; P.cadrer(); }; large.addEventListener('change', change); addEventListener('resize', change);
    // chez soi, le prix bouge : la dernière bougie le suit, et les séries se relisent de temps en temps. Rien ne change sous le doigt, ni pendant que Nord raconte
    let relues = Date.now(); const redessiner = () => { if (!z.isConnected || conte() || doigt) return; try { g.changer(options(), 0); dire(); } catch (e) { if (!(e instanceof SansCours)) throw e; } }, veille = c.vrai ? ctx.auCours((ids) => { if (!ids.has(a.id)) return; redessiner(); if (Date.now() - relues > 95e3 && vivant(a)) { relues = Date.now(); lireBougies([[a.id, 'f'], ...pourPeriode(a, periode, ry.id)]).then(redessiner, () => {}); } }) : null;
    ctx.racine.addEventListener('achat', redessiner); // ce que l'on vient de prendre se pose aussi sur les bougies
    let clore = null; if (grand()) { const t = $('[data-ticket]', z); clore = ticket(t, ctx, a, undefined, 0, geste === 'ordre' ? coteDe(ou) : 'LONG', plage); if (geste === 'ordre') setTimeout(() => { $('input', t)?.focus({ preventScroll: true }); montrerOrdre(t); }, 620); } else if (geste === 'ordre') setTimeout(() => ouvrirTicket(ctx, a, 0, coteDe(ou), plage), calme.matches ? 0 : 520); if (geste === 'strategie') setTimeout(() => z.isConnected && strategie(), calme.matches ? 0 : 700);
    return () => { veille?.(); clearTimeout(minute); g.fermer(); clore?.(); ctx.racine.removeEventListener('achat', redessiner); ctx.racine.removeEventListener('alertes', alertes); large.removeEventListener('change', change); removeEventListener('resize', change); ctx.racine.classList.remove('raconte', 'nord-devant'); ctx.racine.removeEventListener('dossier', noter); fiche.raconter = fiche.rejouer = fiche.voir = fiche.montrer = null; };
  },
  // « actif/aapl/ordre » : le ticket. « actif/aapl/ordre/baisse » : le même, du côté de la vente à découvert. « actif/aapl/ordre/hausse/8-19 » : pris dans le scanner, refermé au plus tard à 19 h
  geste(ctx, id, quoi, ou, heures) { if (quoi === 'strategie') { if (brut(ctx.c)) poserEssais(ctx, lui(id)); else fiche.rejouer?.(); return; } if (quoi !== 'ordre') return; const plage = lirePlage(heures), t = $('.e-actif:not(.part) [data-ticket] input', ctx.racine); if (grand() && t && !plage) { scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); $(`[data-cote="${coteDe(ou)}"]`, t.closest('[data-ticket]'))?.click(); t.focus({ preventScroll: true }); } else (brut(ctx.c) ? ouvrirOrdre : ouvrirTicket)(ctx, actif(id), 0, coteDe(ou), plage); },
  monterFeuille(f, ctx, id) { if (brut(ctx.c)) return monterFeuillePro(f, ctx, lui(id)); let mois = monterMois(f, lui(id), ctx), analyse = monterAnalyse(f, ctx, lui(id).id), rangee = monterAncres(f, lui(id).id); f.addEventListener('click', lireTitres(ctx));
    // après un achat, le reste de la page se met à jour : ce que l'on a, et de quoi le vendre
    const achat = () => { mois?.(); analyse(); rangee(); poser(f, fiche.feuille(ctx.c, id)); ctx.garnir(f); mois = monterMois(f, lui(id), ctx); analyse = monterAnalyse(f, ctx, lui(id).id); rangee = monterAncres(f, lui(id).id); ctx.barrer(); }; ctx.racine.addEventListener('achat', achat); const presse = suivrePourquoi(f, ctx, lui(id), achat);
    // ce que l'on a suit le prix ; quand il touche un stop ou un objectif, le compte se relit : le serveur a vendu
    const suivre = ctx.c.vrai ? ctx.auCours((ids) => { const a = lui(id); if (!ids.has(a.id) || a.prix === null) return; for (const t of $$('.tenue', f)) { const p = laLigne(ctx.c, a.id, t.dataset.tenue); if (!p) continue; poser($('.tenue-l', t), chiffresTenue(ctx.c, p)); poser($('.tenue-frais', t), direFrais(p)); $('.reperes', t)?.style.setProperty('--k', placeEntre(a, p)); if (franchi(a, p)) ctx.revoir(2e4); } }) : null;
    f.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.indic) fiche.voir?.(b.dataset.indic); else if (b.dataset.montre) fiche.montrer?.(b.dataset.montre); else if ('rejouer' in b.dataset) fiche.rejouer?.(); else if ('visite' in b.dataset) fiche.raconter?.(); else if ('rythme' in b.dataset) ouvrirRythme(ctx, lui(id).id); else if ('sorties' in b.dataset) changerSorties(ctx, lui(id).id, b.dataset.sens); else if ('sansFin' in b.dataset) enleverFin(ctx, lui(id).id, b.dataset.sens); else fiche.presser(ctx, e, id); }); return () => { presse?.(); suivre?.(); mois?.(); analyse(); rangee(); ctx.racine.removeEventListener('achat', achat); }; },
};
