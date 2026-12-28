// Le scanner. On complète une phrase (une durée, deux heures, un marché, un sens), on lance : tous les actifs du marché passent en revue, et ceux qui sortent de l'ordinaire restent, avec leurs raisons.
// La personne choisit, et s'entraîne avec de l'argent fictif. La phrase est dans scan.js, la journée dans frise.js, le tri dans occasions-tri.js, les phrases dans occasions-dit.js, les cartes dans occasions-carte.js : ici, l'écran.
import { $, $$, attendre, calme, esc, plusTard, poser } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { placesDe } from '../../lib/seances.ts';
import { lireBougies } from '../donnees/cours.js';
import { actif, monde } from './compte.js';
import { manque } from './moteur.js';
import { bas, chez } from './reperes.js';
import { epure, brut } from './simple.js';
import { duJour, meilleurs, penche, quandDit, surActif } from './journal.js';
import { depechesDe, lireDepeches, lirePresse, presseAttendue, suivrePresse } from '../donnees/presse.js';
import { MARCHES, actifsLus, deQuand, enRetard, etatDuTableau, jourIci, lireTableau, oublierTableau, prixIci, rangDe, tousLesActifs } from '../donnees/tableau.js';
import { symboleDe } from '../donnees/symboles.js';
import { scoreIci } from '../donnees/signes.js';
import { piedScore } from './score.js';
import { lignesDe } from './tous.js';
import { table, monterTable } from './table.js';
import { agendaDe, heureDite, jourDit, lireAgenda, unParNom } from './agenda.js';
import { pageDuSite } from '../adresses.js';
import { MINI, chercher, peser } from './occasions-tri.js';
import { direLaJournee, direPlage, heure, leJour, lirePlage, ouvertDans, part, placesDuMarche } from './plage.js';
import { AVERTIR, DUREE, LONGUE_COURTE, MESURE, VAUT, aLui, comprendre, direChoix, direMesure, direNouvelle, memeTitre, net, pointsDe } from './occasions-dit.js';
import { accorderPhrase, adresse, changer, demandeDe, lireAdresse, motChange, phrase, vientDePartir } from './scan.js';
import { accorderJournee, journee, vivreJournee } from './frise.js';
import { cartes, corps, dessin, gestes, lien, optsOcc, paru, quandDe } from './occasions-carte.js';

/* ---------- où en est-on : prêt à partir, ou des résultats sous les yeux ; ce que l'on a tapé ; combien de cartes ---------- */
let phase = 'pret', o = null, tape = null, montre = 0; // tape : { texte, r, ids, vu, perdu, ici, attend : ses chiffres arrivent, lit : ses nouvelles arrivent }
const tel = () => matchMedia('(max-width:820px)').matches, sousLeHaut = () => (tel() ? 84 : 108), combien = (c) => (epure(c) ? 3 : 4);
const bandeIci = (ctx) => $('.e-occasions:not(.part)', ctx.racine), feuilleIci = (ctx) => $('.fe-occasions:not(.part)', ctx.racine), dire = (ctx, quoi) => feuilleIci(ctx)?.dispatchEvent(new CustomEvent('scan', { detail: quoi }));
/** Un ou plusieurs mots changent, d'où que ça vienne : la phrase, l'adresse, la couleur de la page et la feuille suivent. */
function mettre(ctx, neuf, { quoi = 'mots' } = {}) {
  const c = ctx.c, z = bandeIci(ctx), avant = o.marche; changer(c, neuf); montre = combien(c); if (z) accorderPhrase(z); if (quoi === 'glisse') { dire(ctx, quoi); return; }
  if (tape && !tape.ids.length && quoi === 'mots') tape = null; if (phase !== 'pret') ctx.situer(adresse(o)); if (avant !== o.marche) ctx.accorder(occasions.mode(c), z && $('[data-oc="marche"]', z)); dire(ctx, quoi);
}

/* ---------- les lignes à trier : les chiffres du tableau, les titres qui en parlent, et les heures où sa Bourse est ouverte ---------- */
const lot = () => (o.marche === 'tout' ? 'tous' : o.marche);
// un titre n'est lu que pour les actifs qu'il nomme ou qu'il touche
function titres(c) { if (!c.vrai) return { has: () => true }; const ids = new Set(); for (const x of duJour(c)) if (!x.l.ecarte) for (const id of [...(x.l.actifs || []), ...Object.keys(x.l.touche)]) ids.add(id); return ids; }
const JOURS = { jour: 1.5, semaine: 6, mois: 6 }, siennes = (id) => depechesDe(symboleDe(id), JOURS[o.duree]); // une nouvelle d'il y a quatre jours compte encore sur une semaine, plus sur une journée
const datee = (x) => (x.h ? x : { ...x, h: quandDit(x.quand) }); // une dépêche arrive avec son instant : la page dit son heure
const surLui = (c, id, cites) => { const l = cites ? surActif(c, id).map((x) => ({ ...x, sens: penche(x, id), force: x.l.touche[id]?.[1] || 1, nomme: (x.l.actifs || []).includes(id) })) : []; const d = c.vrai && siennes(id); return d?.length ? aLui(l, d, id, chez(actif(id)), penche).map(datee) : l; };
const completer = (c, { a, l }, ids) => ({ a, l: l && { ...l, prix: prixIci(a, l), jour: jourIci(a, l), signes: l.signes || scoreIci(a.id)?.signes }, t: surLui(c, a.id, ids.has(a.id)), tard: enRetard(a, l), lue: !c.vrai || siennes(a.id) !== null });
// ce qu'il bouge d'ordinaire entre ces deux heures ; 0 : sa Bourse est fermée
const fenetre = (x, J) => { const p = placesDe(symboleDe(x.a.id)); return ouvertDans(p, J).length ? (x.l?.atr || 0) * part(x.a.monde, p, J) : 0; };
/** Tout ce qu'il faut pour trier et pour montrer : le jour, les lignes, et combien d'actifs dorment à ces heures-là. */
function regarder(c) {
  const J = o.duree === 'jour' ? leJour(placesDuMarche(o.marche), o.plage) : null, ids = titres(c), E = { c, o, J }, tous = lignesDe(c, o.marche); if (o.duree === 'jour' && !J) return { E, L: [], tous, fermes: tous.length };
  const L = tous.map((x) => completer(c, x, ids)); if (!J) return { E, L, tous, fermes: 0 }; const la = L.map((x) => ({ ...x, o: fenetre(x, J) })).filter((x) => x.o || (!x.l && ouvertDans(placesDe(symboleDe(x.a.id)), J).length)); return { E, L: la, tous, fermes: tous.length - la.length };
}
// en visite, une trentaine d'actifs d'exemple au lieu de huit cents : le premier seuil suffit, et la liste a la taille qu'elle aura chez soi
const trier = ({ E, L }, n, large) => chercher(L, { duree: o.duree, sens: o.sens, n, parMarche: o.marche === 'tout' && !large ? 2 : 0, mini: E.c.vrai ? MINI[o.duree] : MINI.jour });

/* ---------- prêt : ceux que l'on va regarder ---------- */
const EUX = { tout: ['actif', 'actifs'], crypto: ['crypto', 'cryptos'], europe: ['actif d’Europe', 'actifs d’Europe'], usa: ['actif des États-Unis', 'actifs des États-Unis'], asie: ['actif d’Asie', 'actifs d’Asie'], or: ['matière première', 'matières premières'], devises: ['paire de devises', 'paires de devises'] };
const eux = (n) => `${n}\u00a0${EUX[o.marche][n > 1 ? 1 : 0]}`, MUR = 42, ETAPES = [['prix', 'Prix'], ['presse', 'Actualité'], ['score', 'Score']], PEU = 12;
// les plus connus devant : ce sont eux que l'on reconnaît
const leMur = (tous) => { const connus = new Set((o.marche === 'tout' ? MARCHES : [o.marche]).flatMap((m) => monde(m).actifs.slice(0, o.marche === 'tout' ? 5 : 40))), l = tous.map((x) => x.a); return [...l.filter((a) => connus.has(a.id)), ...l.filter((a) => !connus.has(a.id))].slice(0, MUR); };
const etapes = `<ul class="oc-etapes">${ETAPES.map(([k, t]) => `<li data-etape="${k}"><i aria-hidden="true">${icone('coche')}</i>${t}</li>`).join('')}</ul>`;
function pret(c, va) {
  const tous = lignesDe(c, o.marche), n = tous.length, titre = !n ? 'Le scanner est prêt' : va ? `Je passe ${eux(n)} en revue` : `${eux(n)} à passer en revue`;
  const peu = n && n <= PEU, un = (a, i) => { const j = jeton(a).replace('style="', `data-mur="${esc(a.id)}" style="--i:${i};`); return peu ? `<span class="oc-un">${j}<b>${esc(a.n)}</b></span>` : j; }; // peu de monde : les logos sont grands, avec leur nom
  return `<section class="carte oc-pret${va ? ' va' : ''}"><div><h2 class="oc-titre">${titre}</h2>${etapes}</div><div class="oc-mur${peu ? ' peu' : ''}" aria-hidden="true">${n ? leMur(tous).map(un).join('') : '<span class="jeton vide"></span>'.repeat(14)}</div></section>`;
}

// sur une semaine ou un mois, les deux heures ne se voient pas : une ligne le dit, tant que rien n'est lancé
const inviter = () => (phase === 'pret' && o.duree !== 'jour' ? `<p class="oc-inviter"><span>${icone('sablier')}Juste aujourd’hui, entre deux heures ?</span><button type="button" class="lien-simple" data-oc-mettre="duree:jour">Choisir mes heures</button></p>` : '');

/* ---------- ce que la personne a tapé : une nouvelle, un nom, ou une envie ---------- */
const ENVIES = ['La crypto, aujourd’hui de 8 h à 19 h', 'Ce qui baisse en Europe, sur une semaine'];
const uneNouvelle = (c) => (c.vrai ? meilleurs(c, 6).find((x) => !x.l.doute && Object.values(x.l.touche).some(([s]) => s))?.t : 'Et si Tesla annonçait des ventes record ?');
const puces = (c) => { const n = uneNouvelle(c); return [...(n ? [n] : []), ...ENVIES].map((t) => `<button type="button" data-oc-dire="${esc(t)}">${icone(t === n ? 'presse' : 'loupe')}<span>${esc(t)}</span></button>`).join(''); };
const champ = () => `<form class="oc-champ" role="search"><input type="text" name="envie" maxlength="180" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-label="Une nouvelle lue dans la presse, un nom, ou ce que vous cherchez" placeholder="Une nouvelle, ou un nom" value="${esc(tape?.texte || '')}"><button type="submit" class="envoi" aria-label="Chercher">${icone('envoyer')}</button></form>`;
const heuresDites = () => (o.duree === 'jour' ? direPlage(o.plage) : '');
// elle parle de cette nuit, ou de demain : on dit ce que l'on regarde vraiment
const plusTardDit = (r) => (o.duree !== 'jour' ? '' : r.nuit ? ' Une journée s’arrête à minuit : pour la suite, relancez-moi demain.' : r.demain && direLaJournee(o.marche, o.plage).J?.k === 0 ? ' Je regarde encore aujourd’hui. Demain, relancez-moi : les chiffres seront plus frais.' : '');
const compris = (c) => {
  const r = tape?.r; if (!r) return ''; const non = r.conseil ? 'Je ne vous dirai pas quoi acheter. ' : '';
  if (tape.perdu) return `${tape.texte.split(' ').length < 4 ? `Je n’ai pas trouvé « ${esc(tape.texte)} »${tape.ici ? '' : ' parmi les actifs d’exemple. Sur le site, il y en a près de 800'}.` : 'Je n’ai pas compris.'} Dites-moi un nom, un titre de presse, ou ce que vous cherchez. <button type="button" class="lien-simple" data-vers="nord/${encodeURIComponent(tape.texte)}">Demander à Nord</button>`;
  if (tape.ids.length) return `${non}${r.titre ? 'J’ai lu votre nouvelle.' : `Voici ce que je vois sur ${bas(actif(tape.ids[0]))}.${plusTardDit(r)}`}`;
  return `${non}${tape.inconnu ? `Je n’ai pas reconnu « ${esc(tape.inconnu)} ». ` : ''}J’ai compris : ${direChoix(o, heuresDites()).replace(/^./, (x) => x.toLowerCase())}${plusTardDit(r)}${r.marche === 'asie' && !c.vrai ? ' L’Asie manque aux exemples : sur le site, elle y est.' : ''}${r.annees ? ' Sur des années, ce tri ne sert à rien : il regarde ce qui vient de bouger.' : ''}`;
};
const lui = (c, id) => { const a = actif(id); if (!a) return null; const x = lignesDe(c, 'tout').find((y) => y.a.id === id), J = o.duree === 'jour' ? leJour(placesDe(symboleDe(id)), o.plage) : null; if (!x?.l) return { x: { a, l: null, t: [], tard: '' }, J }; const y = completer(c, x, titres(c)); return { x: J ? { ...y, o: fenetre(y, J) } : y, J }; };
// la presse du jour en parle-t-elle aussi ? Elle dit la même chose, ou autre chose, ou rien ; tant qu'on ne l'a pas lue, on le dit
function retrouver(c, L, id) {
  if (tape.r.suppose) return 'C’est une supposition : on regarde ce qu’elle ferait, rien ne dit qu’elle arrivera.'; if (!c.vrai) return 'En visite, je n’ai pas la vraie presse. Sur le site, je compare votre nouvelle aux titres du jour.';
  const d = siennes(id), lui = [...(d || []), ...duJour(c)].find((x) => memeTitre(x.t, tape.texte)); if (lui) return `Ce titre est bien paru. ${paru(datee(lui))}`; // mot pour mot : il est paru, même si je ne sais pas le résumer
  const l = surLui(c, id, true), m = l.find((x) => x.l.quoi && x.l.quoi === L.quoi); if (m) return `La presse le dit aussi : ${lien(m)}`; if (presseAttendue() || tape.lit) return 'Je cherche aussi dans la presse du jour.'; if (!d) return 'Ses nouvelles ne sont pas arrivées : je ne peux pas vérifier la vôtre.';
  return l.length ? `Je ne la retrouve pas dans la presse, qui parle pourtant de lui : ${lien(l[0])}` : 'Je ne la retrouve pas dans la presse du jour. Vérifiez-la avant de vous en servir.';
}
function reponse(c) {
  if (!tape || !tape.ids.length || tape.perdu) return ''; const id = tape.vu, y = lui(c, id), L = tape.r.titre; if (!y) return ''; const { x, J } = y, a = x.a, N = L && direNouvelle(L, id, bas(a), x.l, { quand: quandDe(c, x), suppose: tape.r.suppose }), sens = N?.sens || o.sens;
  const autres = tape.ids.length > 1 ? `<div class="oc-eux" role="group" aria-label="Choisir l’actif à regarder">${tape.ids.slice(0, 5).map((z) => `<button type="button" data-oc-vu="${esc(z)}" aria-pressed="${z === id}">${jeton(actif(z))}<b>${esc(actif(z).n)}</b></button>`).join('')}</div>` : '';
  return `${L ? `${autres}<div class="oc-lu"><p>${N.quoi ? `<b>${esc(N.quoi)}</b> ` : ''}${esc(N.effet)}</p>${N.prix ? `<p>${esc(N.prix)}</p>` : ''}<div class="oc-verif">${retrouver(c, L, id)}</div></div>` : autres}${x.l ? corps({ c, o, J }, peser(x, o.duree, sens), true) : `<p class="doux">${tape.attend ? 'Ses chiffres arrivent.' : 'Ses chiffres ne sont pas arrivés.'}</p>${gestes(a, sens, o, true)}`}`;
}
const repondu = () => !!tape && tape.ids.length > 0; // une réponse porte une carte entière : elle prend toute la largeur
const parole = (c) => `<section class="carte oc-parole"><div class="tete-bloc"><h2 tabindex="-1">Vous avez lu une nouvelle ?</h2><button type="button" class="rond-clair" data-oc-oter aria-label="Effacer"${tape ? '' : ' hidden'}>${icone('croix')}</button></div><p class="oc-parole-dit">${brut(c) ? 'Une nouvelle, un nom, ou une demande : je dis ce que j’en vois.' : 'Écrivez-la comme vous l’avez lue. Je dis qui elle touche, et ce que le prix en a déjà fait.'}</p>${champ()}<div class="oc-puces"${tape ? ' hidden' : ''}>${puces(c)}</div><p class="oc-compris" aria-live="polite">${tape && (tape.ids.length || tape.perdu) ? compris(c) : ''}</p><div class="oc-dit">${reponse(c)}</div></section>`;

/* ---------- ce que vaut la liste, et comment elle se fait ---------- */
const valeur = () => { const m = MESURE[o.duree]; return `<section class="carte oc-vaut"><div><h2>Ce que vaut cette liste</h2><p class="oc-vaut-dit">${VAUT}</p><button type="button" class="lien-simple" data-oc-tri aria-haspopup="dialog">Comment je trie</button></div><div class="oc-mesure"><p><b>${m.n}</b> fois sur 100, le prix a continué dans le même sens ${m.apres}.</p><div class="oc-jauge" aria-hidden="true"><i style="--v:${m.n}%"></i><span>Pile ou face</span></div><p class="doux">Vérifié sur 60 actifs, ${m.depuis}, sans la presse. Et il reste les frais à payer.</p></div></section>`; };
const ouvrirTri = (ctx) => ctx.tiroir(`<div class="oc-tri"><h2 tabindex="-1">Comment je trie</h2><p>Je passe en revue tous les actifs du marché. Chaque chose qui sort de l’ordinaire vaut des points, sur ${DUREE[o.duree]}.</p><ul>${((l) => l.map(([, nom, dit, p]) => `<li><b>${nom}</b><small>${dit}</small><i style="--v:${p / l[0][3] * 100}%"></i></li>`).join(''))(pointsDe(o.duree))}</ul><p>Ce qui va dans l’autre sens en retire. Je laisse de côté les actifs qui s’échangent à peine, et ceux dont les prix ne sont pas à jour. Ces points sont choisis à la main : rien n’est réglé sur le passé.</p>${o.duree === 'jour' ? '<p>Vos deux heures ne changent pas ces points. Elles disent quelles Bourses sont ouvertes, et de combien un prix y bouge d’ordinaire.</p>' : ''}<h3>Ce que ça vaut</h3><p>${VAUT} ${direMesure(o.duree)}</p><p class="doux">${AVERTIR}</p></div>`, { classe: 'tiroir-oc' });
// les grandes annonces : posées sur la journée, ou d'ici la fin de la semaine. Elles peuvent tout changer
const HEURE = 36e5, grandes = (c) => (c.vrai && !epure(c) ? unParNom(agendaDe(c).l || []) : []);
const cejour = (c) => { if (!c.vrai) return []; const { t0, J } = direLaJournee(o.marche, o.plage), vu = new Set(); return unParNom(agendaDe(c).l || []).filter((x) => x.heure !== 'journée').map((x) => ({ x: (Date.parse(x.quand) - t0) / HEURE, h: heureDite(x), t: x.titre })).filter((x) => J && x.x >= J.debut && x.x < J.a && !vu.has(x.t) && vu.add(x.t)).slice(0, epure(c) ? 1 : 3); };
const annonces = (c) => { if (o.duree === 'jour') return ''; const p = grandes(c).filter((x) => Date.parse(x.quand) < Date.now() + 7 * 864e5).slice(0, 3); return p.length ? `<section class="carte oc-agenda"><h2>D’ici là</h2><ul>${p.map((x) => `<li><small>${jourDit(x)}, ${heureDite(x)}</small><b>${esc(x.titre)}</b></li>`).join('')}</ul><p class="doux">Une grande annonce peut tout changer en une minute.</p></section>` : ''; };

/* ---------- la liste ---------- */
const NOMBRE = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze', 'Treize', 'Quatorze', 'Quinze', 'Seize'], attente = `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(5)}</div>`;
const rate = '<div class="t-rate" role="alert"><p>Les chiffres ne sont pas arrivés. Votre compte, lui, n’a pas bougé.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button></div>';
const titreListe = (c, n) => (!n ? 'Rien ne sort de l’ordinaire' : brut(c) ? `${n} actif${n > 1 ? 's' : ''} retenu${n > 1 ? 's' : ''}` : ((m) => `${NOMBRE[m] || m} occasion${m > 1 ? 's' : ''} de s’entraîner`)(Math.min(n, montre || combien(c))));
// ce qui a été passé en revue, de quand sont les chiffres, et ce qui dort à ces heures-là
function etat(c, { L, fermes }) {
  const la = L.filter((x) => x.l).length; if (!la) return ''; const ferme = fermes ? ` ${fermes > 1 ? `${fermes} actifs sont laissés de côté : leur Bourse est fermée` : 'Un actif est laissé de côté : sa Bourse est fermée'} à ces heures-là.` : ''; if (!c.vrai) return `${eux(la)} en revue. Ce sont des exemples.${ferme}`; const t = etatDuTableau(lot()); if (!t) return '';
  return (t.partiel && la < L.length * .97 ? `Le tableau se remplit : ${la} actifs sur ${L.length}.` : `${eux(la)} en revue. ${deQuand(o.marche)}.`) + ferme;
}
const mettreB = (v, t) => `<button type="button" class="bouton encre petit" data-oc-mettre="${v}">${t}</button>`;
const rien = () => `<div class="oc-rien"><p>C’est calme, et c’est aussi une information : on a le droit de ne rien faire.</p><div>${[o.sens && ['sens:0', 'Voir les deux sens'], o.duree === 'jour' && ['duree:semaine', 'Sur une semaine'], o.marche !== 'tout' && ['marche:tout', 'Tous les marchés']].filter(Boolean).map(([v, t]) => mettreB(v, t)).join('')}</div></div>`;
const ferme = () => `<div class="oc-rien"><p>Entre ${heure(o.plage[0])} et ${heure(o.plage[1])}, aucun prix n’y bouge. Les cryptos, elles, ne ferment jamais.</p><div>${mettreB('marche:crypto', 'Voir les cryptos')}</div></div>`;
const criteres = (c) => (c.vrai && !epure(c) ? `<p class="oc-scanner">Vous voulez vos propres critères ? <a class="lien-simple" href="${pageDuSite('/scanner')}">Ouvrir le scanner à critères</a></p>` : '');
const entree = (x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 70, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });

export const occasions = {
  titre: 'Scanner',
  explique: (c) => (brut(c) ? 'Une durée, des heures, un marché, un sens. Je range ce qui sort de l’ordinaire.' : 'Dites sur combien de temps, à quelles heures, et quel marché. Je passe tout en revue. À vous de choisir.'),
  autour: () => [['.oc-carte', 'Regardez aussi\n« À savoir avant ».'], ['.oc-jour', 'Plus la barre est haute,\nplus ça bouge à cette heure-là.'], ['.oc-vaut', 'Je préfère vous le dire :\nje ne lis pas l’avenir.']],
  mode: (c) => { const { marche } = demandeDe(c); return marche === 'tout' ? c.ici : marche; },
  bande(c, ...reste) {
    const qui = o; phase = lireAdresse(c, reste) ? 'vu' : 'pret'; o = demandeDe(c); if (qui && qui !== o) tape = null; montre ||= combien(c); const nord = !brut(c) && !tel(); // au téléphone, la phrase et les cartes passent avant Nord
    return `<div class="m-mots oc-mots"><button type="button" class="t-retour" data-vers="marches">${icone('retour')}<span>Marchés</span></button><h1 tabindex="-1">Scanner</h1>${phrase(c)}<div class="oc-partir"><button type="button" class="bouton" data-oc-lancer>${icone('radar')}<span>${phase === 'vu' ? 'Relancer le scanner' : 'Lancer le scanner'}</span></button><button type="button" class="lien-simple" data-oc-parole>Vous avez lu une nouvelle ?</button></div></div>${nord ? '<div class="debout"><p class="mot-nord">Je cherche,\nvous décidez.</p><i class="place-nord" data-ry="-.2"></i></div>' : ''}`;
  },
  feuille: (c) => `<section class="carte oc-jour"${o.duree === 'jour' ? '' : ' hidden'}>${journee(c, o, { simple: epure(c), sec: brut(c), annonces: cejour(c) })}</section><section class="oc-liste"><div class="oc-zone">${phase === 'vu' ? attente : pret(c) + inviter()}</div></section><div class="oc-bas${repondu() ? ' oc-large' : ''}">${parole(c)}<div class="oc-plusbas">${annonces(c)}${valeur()}</div></div>${criteres(c)}<p class="pied-e">${c.vrai ? '' : 'Prix et titres d’exemple. '}${AVERTIR}</p>`,
  monter(z, ctx) {
    z.addEventListener('change', (e) => { if (e.target.dataset.oc) mettre(ctx, motChange(e.target)); });
    z.addEventListener('click', (e) => { if (e.target.closest('[data-oc-lancer]')) dire(ctx, 'lancer'); else if (e.target.closest('[data-oc-parole]')) { const f = $('.oc-parole', feuilleIci(ctx)), i = $('input', f); f.scrollIntoView({ block: 'center', behavior: calme.matches ? 'auto' : 'smooth' }); i.focus({ preventScroll: true }); } });
  },
  monterFeuille(z, ctx) {
    const c = ctx.c, simple = epure(c), sec = brut(c), H = $('.oc-zone', z), JR = $('.oc-jour', z), la = () => !fini && z.isConnected; let T = null, fini = false, reprise = () => {}, tours = 0, enPanne = false, attendu = '', passe = 0, lecture = null;
    const occupe = () => z.contains(document.activeElement) && !document.activeElement.matches('.oc-titre'); // le titre reçoit la main quand le passage finit : personne n'est en train d'y toucher quelque chose
    const reprendre = (ms) => { reprise(); reprise = plusTard(() => la() && charger(true, true), ms); }, passeLa = () => !!$('.oc-pret.va', H);
    const aSuivre = () => { JR.hidden = o.duree !== 'jour'; if (!JR.hidden) accorderJournee(JR, c, o, { simple, sec, annonces: cejour(c) }); }, basDePage = () => poser($('.oc-plusbas', z), annonces(c) + valeur());
    const tete = (titre, quand, dit = '') => `<div class="liste-tete"><h2 class="oc-titre" tabindex="-1">${titre}</h2><p class="t-quand">${quand}</p></div>${dit}`;
    /* --- montrer ce que l'on sait. Rend les actifs retenus, ou rien tant que les chiffres ne sont pas là --- */
    const montrer = (vite) => { const lisait = H.contains(document.activeElement) && document.activeElement.matches('.oc-titre'), R = dessiner(vite); if (lisait) $('.oc-titre', H)?.focus({ preventScroll: true }); return R; };
    const dessiner = (vite) => {
      const charge = !c.vrai || (actifsLus() && etatDuTableau(lot())); T?.fermer(); T = null; attendu = ''; if (!charge) { poser(H, enPanne ? tete('Je n’ai pas pu chercher', '') + rate : tete('Je cherche', '') + attente); return; }
      const V = regarder(c), R = trier(V, combien(c)), envie = tape && !tape.ids.length && !tape.perdu ? `<p class="oc-compris">${compris(c)}</p>` : '', regle = R.length && !sec ? `<p class="oc-regle">${LONGUE_COURTE} Toujours avec votre argent fictif.</p>` : '', haut = o.duree === 'jour' && !V.E.J ? tete('Rien à trier à ces heures-là', '', envie) : tete(titreListe(c, R.length), etat(c, V), envie + regle);
      if (V.L.length && !V.L.some((x) => x.l)) { poser(H, tete('Les chiffres arrivent', '', envie) + attente); return; } // le serveur vient de redémarrer : il n'a encore rien lu. « C'est calme » serait faux
      V.E.lire = lireUne;
      if (o.duree === 'jour' && !V.E.J) poser(H, haut + ferme()); else if (!R.length) poser(H, haut + rien()); else if (sec) { const x = optsOcc(V.E, ctx, R); poser(H, `${haut}<section class="carte oc-table">${table(x)}${piedScore()}</section>`); T = monterTable($('.oc-table', H), x); }
      else poser(H, `${haut}${cartes(V.E, R.slice(0, montre), combien(c))}${R.length > montre ? '<button type="button" class="bouton encre t-suite" data-suite>Voir les suivantes</button>' : ''}`);
      if (!vite && !calme.matches) $$('.oc-carte,.oc-table,.oc-rien', H).slice(0, 4).forEach(entree);
      tracer(); if (!c.missions[2] && V.L.some((x) => x.l)) { c.missions[2] = 1; ctx.garder(); } // un marché passé en revue, même calme : c'est la mission du jour
      return R;
    };
    // les courbes arrivent après les chiffres, à leur place : un an de jours, pour les seuls actifs montrés
    async function tracer() {
      if (!c.vrai) return; const de = () => $$('[data-oc-trait]', z), ids = [...new Set(de().map((x) => x.dataset.ocTrait))].filter((id) => manque(id, 'a')); if (ids.length) await lireBougies(ids.map((id) => [id, 'a'])).catch(() => {}); if (!la()) return;
      for (const x of de()) if (!x.childElementCount) { const y = lui(c, x.dataset.ocTrait)?.x; if (y?.l) poser(x, dessin({ c, o }, y)); }
    }
    // une ligne du tableau s'ouvre avant que ses nouvelles aient été demandées : on les demande, et elle se relit. Rend vrai s'il y a du neuf
    const lireUne = async (x) => { const id = x.a.id, T0 = T; await lireDepeches([symboleDe(id)]).catch(() => {}); if (!la() || siennes(id) === null) return false; const t = surLui(c, id, titres(c).has(id)); Object.assign(x, { t, r: peser({ ...x.r.x, t, lue: true }, o.duree, x.r.sens) }); if (T0 && T === T0) T.relire(new Set([id])); return true; };
    /* --- lire : les noms, les chiffres, la presse du jour, puis celle des premiers de la liste --- */
    const lesPremiers = () => { const V = regarder(c); return [...new Set([...trier(V, combien(c)).slice(0, sec ? 17 : montre + 2), ...trier(V, 6, true)].map((r) => symboleDe(r.x.a.id)))].slice(0, sec ? 24 : 12); };
    // le serveur en lit douze à la fois : le tableau en montre quinze, la suite part juste après
    const lireLesPremiers = async (encore) => { const l = lesPremiers(), a = await lireDepeches(l.slice(0, 12), encore), b = l.length > 12 && await lireDepeches(l.slice(12), encore).catch(() => false); return a || b; };
    // on ne les attend pas longtemps : celles qui tardent se posent ensuite, jamais sous le doigt
    const depeches = (ms, encore) => { if (!c.vrai || !etatDuTableau(lot())) return null; let tard = false; const moi = passe, l = lot(); return Promise.race([lireLesPremiers(encore).then((neuf) => { if (tard && neuf && la() && moi === passe && l === lot() && phase === 'vu' && !passeLa()) { if (occupe()) attendu = 'plus tard'; else montrer(true); } }, () => {}), attendre(ms).then(() => { tard = true; })]); };
    // vite : sans l'entrée des cartes. seul : une relecture d'elle-même ; rien ne bouge avant les chiffres neufs, ni sous le doigt
    async function charger(vite, seul) {
      reprise(); const vu = phase === 'vu'; if (!c.vrai) { if (vu) montrer(vite); return; } const l = lot(), moi = passe; if (!seul && vu) montrer(vite); else if (!seul && actifsLus() && etatDuTableau(l)) poser(H, pret(c) + inviter());
      const [noms, chiffres] = await Promise.allSettled([tousLesActifs(), lireTableau(l, tours > 0), Promise.race([lirePresse(), attendre(1600)])]); if (!la() || l !== lot() || moi !== passe) return; enPanne = noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(l));
      if (phase === 'vu') { await depeches(1400); if (!la() || l !== lot() || moi !== passe) return; }
      if (occupe() && H.childElementCount && phase === 'vu' && !$('.att-lignes,.t-rate', H)) attendu = 'plus tard'; else if (phase === 'vu') montrer(tours > 0); else if (noms.status === 'fulfilled') poser(H, pret(c) + inviter()); // jamais sous le doigt
      const vieux = chiffres.value && Date.now() - chiffres.value.maj > 12e5; reprendre(chiffres.status === 'rejected' ? 6e4 : chiffres.value.partiel ? 3e4 : vieux && tours < 4 ? 45e3 : 2e5); tours++;
    }
    // ceux qui sortent de l'ordinaire s'allument, de la couleur de leur côté ; les autres s'effacent
    const garder = () => { const J = $$('.oc-mur [data-mur]', H), R = new Map(trier(regarder(c), combien(c)).map((r) => [r.x.a.id, r.sens])); if (!J.some((x) => R.has(x.dataset.mur))) return; for (const x of J) { const s = R.get(x.dataset.mur); x.classList.add(s ? 'oc-garde' : 'oc-passe'); if (s) x.dataset.sens = s > 0 ? 'hausse' : 'baisse'; } $('.oc-pret', H).classList.add('fini'); };
    /* --- lancer : tout le marché passe sous la lumière, et chaque étape se coche quand elle est vraiment faite --- */
    async function lancer() {
      const moi = ++passe, ici = () => la() && moi === passe, B = bandeIci(ctx), deja = phase === 'vu', dit = tape; reprise(); phase = 'vu'; montre = combien(c); if (!deja) ctx.situer(adresse(o)); T?.fermer(); T = null; if (B) $('[data-oc-lancer] span', B).textContent = 'Relancer le scanner';
      poser(H, pret(c, true)); const y = $('.oc-liste', z).getBoundingClientRect().top; if (y > innerHeight * .45 || y < 70) scrollBy({ top: y - sousLeHaut(), behavior: calme.matches ? 'auto' : 'smooth' }); ctx.humeur('cherche', 1, 2.4); ctx.mot('Je passe tout\nen revue.');
      const t0 = performance.now(), pause = async (ms) => { const reste = (calme.matches ? 0 : ms) - (performance.now() - t0); if (reste > 0) await attendre(reste); }, cocher = (k) => $(`[data-etape="${k}"]`, H)?.classList.add('fait'), l = lot();
      const prix = c.vrai ? Promise.allSettled([tousLesActifs(), lireTableau(l, deja)]) : null, presse = c.vrai ? Promise.race([lirePresse(deja), attendre(1600)]).catch(() => {}) : null;
      const [noms, chiffres] = (await prix) || []; await pause(380); if (!ici() || l !== lot()) return; enPanne = !!prix && (noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(l))); if (enPanne) { montrer(true); ctx.humeur('peine', 1, 2); ctx.mot('Je n’ai pas pu\nles lire.'); return; }
      if (c.vrai && !$('.oc-mur .jeton:not(.vide)', H)) poser(H, pret(c, true)); cocher('prix'); await presse; if (ici()) await depeches(1500, deja); await pause(760); if (!ici()) return; cocher('presse'); await pause(1100); if (!ici()) return; cocher('score'); garder(); await pause(1560); if (!ici()) return;
      const R = montrer(); if (R) { ctx.humeur(R.length ? 'montre' : 'calme', -1, 2.4); ctx.mot(R.length ? 'Voilà ce qui\nsort du lot.' : 'Calme plat.'); } else { ctx.humeur('cherche', 1, 2); ctx.mot('Les chiffres\narrivent encore.'); }
      // une liste ouverte, ou un nom tapé entre-temps : la personne est ailleurs, la page ne bouge pas sous elle
      if (tape === dit && !document.querySelector('dialog[open]')) { $('.oc-titre', H)?.focus({ preventScroll: true }); const h = $('.oc-liste', z).getBoundingClientRect().top; if (h < 60 || h > innerHeight * .5) scrollBy({ top: h - sousLeHaut(), behavior: calme.matches ? 'auto' : 'smooth' }); }
      tours = 1; if (c.vrai) reprendre(!R || chiffres?.value?.partiel ? 3e4 : 2e5);
    }
    /* --- ce qui est tapé --- */
    const P = () => $('.oc-parole', z), repondre = () => { poser($('.oc-compris', P()), tape && (tape.ids.length || tape.perdu) ? compris(c) : ''); poser($('.oc-dit', P()), reponse(c)); $('[data-oc-oter]', P()).hidden = !tape; $('.oc-puces', P()).hidden = !!tape; P().parentNode.classList.toggle('oc-large', repondu()); ctx.garnir(P()); };
    // la réponse se redessine sans reprendre la main de qui s'y promène au clavier
    const redire = () => { const f = document.activeElement, d = f?.closest('.oc-dit') ? f.dataset : {}, q = d.ocVu ? `[data-oc-vu="${CSS.escape(d.ocVu)}"]` : d.vers ? `[data-vers="${CSS.escape(d.vers)}"]` : ''; repondre(); tracer(); if (q) $(q, P())?.focus({ preventScroll: true }); };
    // il est peut-être d'un autre marché que celui que l'on regarde : ses chiffres et ses nouvelles se demandent. On les attend un peu ; en retard, ils se posent à leur arrivée
    async function chercherSes(n, ms) {
      const id = n.vu, a = id && actif(id); if (!c.vrai || !a) return; const m = MARCHES.includes(a.monde) ? a.monde : 'tous', la2 = () => tape === n && n.vu === id && la(); let tard = false; n.attend = !rangDe(a); n.lit = siennes(id) === null;
      const tout = Promise.allSettled([n.attend && lireTableau(m), lireDepeches([symboleDe(id)])]).then(() => { if (!la2()) return; n.attend = n.lit = false; if (tard) redire(); }); await Promise.race([tout, attendre(ms)]); tard = true;
    }
    async function lire(texte) {
      const t = texte.trim(), i = $('.oc-champ input', z); if (!t) { tape = null; repondre(); i.focus(); return; } i.value = t; const r = comprendre(t), n = tape = { texte: t, r, ids: r.ids.filter((id) => actif(id)), vu: null, perdu: false, ici: c.vrai };
      // « or », « total » : un nom tout seul se cherche comme dans la recherche du site
      if (r.rien || r.reste || (r.titre && !n.ids.length)) {
        const m = await import('./recherche.js').catch(() => null); if (c.vrai) await tousLesActifs().catch(() => {}); if (tape !== n || !la()) return;
        if (r.reste && !r.rien) { const l = m?.trouverActifs(r.reste, c, 1); if (l?.note >= 3.9) n.ids = [l[0].id]; else { const s = net(t), i = s.indexOf(r.reste); if (i >= 0 && /^(?:le |la |les |l'|un |une |du |de |des )?$/.test(s.slice(0, i))) n.inconnu = t.slice(i, i + r.reste.length); } } // « hsbc ce matin » : ce mot-là est un sigle, ou un nom exact ; à peu près, on ne devine pas
        else { const a = t.split(' ').length < 5 && m?.trouverActifs(t, c, 1)[0]; if (a) { n.ids = [a.id]; r.titre = null; } else n.perdu = true; }
      }
      n.vu = n.ids[0] || null; const mots = n.perdu ? null : { ...(r.duree && { duree: r.duree }), ...(r.plage && { plage: r.plage }), ...(r.marche && (c.vrai || r.marche !== 'asie') && { marche: r.marche }), ...(r.sens !== null && { sens: r.sens }) };
      if (!n.ids.length && !n.perdu) { mettre(ctx, mots, { quoi: 'envie' }); repondre(); lancer(); return; } // une envie : c'est une demande, elle part tout de suite
      const sien = chercherSes(n, 1400); let liste = null; if (mots && Object.keys(mots).length) { mettre(ctx, mots, { quoi: 'nom' }); liste = lecture; } else if (phase === 'vu' && !passeLa()) montrer(true); // la liste suit les mots compris
      await Promise.all([sien, liste && Promise.race([liste, attendre(1400)])]); if (tape !== n || !la()) return; repondre(); tracer(); if (n.perdu) ctx.humeur('cherche', 1, 1.4); else { const y = P().getBoundingClientRect(); if (y.top > innerHeight * .3 || y.top < 60) scrollBy({ top: y.top - sousLeHaut(), behavior: calme.matches ? 'auto' : 'smooth' }); }
    }
    z.addEventListener('scan', (e) => { const q = e.detail; aSuivre(); if (q === 'glisse') return; if (q === 'lancer') { lancer(); return; } if (passeLa()) ctx.mot('Je cherche,\nvous décidez.'); passe++; tours = 0; enPanne = false; basDePage(); if (tape?.ids.length && q !== 'nom') repondre(); if (q === 'envie') return; if (phase === 'pret') poser(H, pret(c) + inviter()); lecture = charger(q === 'nom'); });
    z.addEventListener('submit', (e) => { e.preventDefault(); const i = $('.oc-champ input', z); lire(i.value); i.blur(); });
    z.addEventListener('focusout', () => { if (attendu) setTimeout(() => la() && attendu && !occupe() && !passeLa() && montrer(true), 60); });
    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('encore' in d) { enPanne = false; oublierTableau(); lancer(); }
      else if ('suite' in d) { const de = montre; montre += combien(c); montrer(true); depeches(0); const n = $$('.oc-carte', H)[de]; $('.oc-nom button', n)?.focus({ preventScroll: true }); if (!calme.matches) $$('.oc-carte', H).slice(de).forEach(entree); }
      else if ('ocTri' in d) ouvrirTri(ctx);
      else if (d.ocDire) lire(d.ocDire);
      else if (d.ofPrendre) mettre(ctx, { plage: lirePlage(d.ofPrendre) });
      else if (d.ocMettre) { const [k, v] = d.ocMettre.split(':'); mettre(ctx, { [k]: k === 'sens' ? +v : k === 'plage' ? lirePlage(v) : v }); $('.oc-titre', H)?.focus({ preventScroll: true }); }
      else if ('ocOter' in d) { tape = null; const i = $('.oc-champ input', z); i.value = ''; repondre(); i.focus({ preventScroll: true }); }
      else if (d.ocVu) { const n = tape; n.vu = d.ocVu; chercherSes(n, 0); redire(); }
    });
    const lacher = vivreJournee(JR, () => o.plage, (plage, fin) => mettre(ctx, { plage }, { quoi: fin ? 'mots' : 'glisse' })), heureQuiPasse = () => { if (!document.hidden && !$('.of-frise.tire', JR) && !JR.contains(document.activeElement)) aSuivre(); }, minute = setInterval(heureQuiPasse, 6e4); document.addEventListener('visibilitychange', heureQuiPasse);
    if (vientDePartir()) lancer(); else charger(); if (c.vrai) lireAgenda(c).then(() => { if (!la()) return; aSuivre(); basDePage(); });
    const presse = c.vrai ? suivrePresse(z, () => { const h = $('.oc-puces', z); if (h && !h.contains(document.activeElement)) poser(h, puces(c)); if (phase !== 'vu' || passeLa()) return; if (occupe()) attendu = 'presse'; else montrer(true); }) : null;
    return () => { fini = true; reprise(); clearInterval(minute); document.removeEventListener('visibilitychange', heureQuiPasse); presse?.(); lacher(); T?.fermer(); };
  },
};
