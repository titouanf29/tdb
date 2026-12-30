// Le scanner. On complète une phrase (une durée, deux heures, un marché, un sens), on lance : tous les actifs du marché passent en revue, et ceux qui sortent de l'ordinaire font une liste, une ligne chacun. Au moins deux raisons sur trois : c'est une occasion de s'entraîner. Les autres viennent dessous.
// La personne choisit, et s'entraîne avec de l'argent fictif. La phrase est dans scan.js, la journée dans frise.js, le tri dans occasions-tri.js, les phrases dans occasions-dit.js, les lignes dans occasions-carte.js : ici, l'écran.
import { $, $$, attendre, calme, esc, plusTard, poser, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { placesDe } from '../../lib/seances.ts';
import { lireBougies } from '../donnees/cours.js';
import { actif, monde } from './compte.js';
import { manque } from './moteur.js';
import { bas } from './reperes.js';
import { epure, brut } from './simple.js';
import { duJour, meilleurs } from './journal.js';
import { depechesDe, lireDepeches, lirePresse, presseAttendue, suivrePresse } from '../donnees/presse.js';
import { MARCHES, actifsLus, deQuand, enRetard, etatDuTableau, jourIci, lireTableau, oublierTableau, prixIci, rangDe, seanceIci, tousLesActifs } from '../donnees/tableau.js';
import { symboleDe } from '../donnees/symboles.js';
import { scoreIci } from '../donnees/signes.js';
import { piedScore } from './score.js';
import { lignesDe } from './tous.js';
import { table, monterTable } from './table.js';
import { agendaDe, heureDite, jourDit, lireAgenda, unParNom } from './agenda.js';
import { pageDuSite } from '../adresses.js';
import { MINI, chercher, peser } from './occasions-tri.js';
import { direLaJournee, direPlage, heure, leJour, lirePlage, ouvertDans, part, placesDuMarche } from './plage.js';
import { AVERTIR, DUREE, LONGUE_COURTE, MESURE, OCCASION, VAUT, brefRaisons, comprendre, direChoix, direMesure, direNouvelle, memeTitre, net, pointsDe } from './occasions-dit.js';
import { accorderPhrase, adresse, changer, demandeDe, lireAdresse, motChange, phrase, vientDePartir } from './scan.js';
import { accorderJournee, journee, vivreJournee } from './frise.js';
import { dessin, detail, gestes, optsOcc, porte, quandDe, raisonsDe, rangee } from './occasions-carte.js';
import { datee, lien, paru, presseSur } from './presse-sur.js';

/* ---------- où en est-on : prêt à partir, ou des résultats sous les yeux ; ce que l'on a tapé ---------- */
let phase = 'pret', o = null, tape = null; // tape : { texte, r, ids, vu, perdu, ici, ouvertes, attend : ses chiffres arrivent, lit : ses nouvelles arrivent }
const tel = () => matchMedia('(max-width:820px)').matches, sousLeHaut = () => (tel() ? 84 : 108), combien = (c) => (epure(c) ? 3 : 4);
// ce que la personne a sous les yeux : la ligne ouverte (rien encore : la première ; null : elle a tout refermé), les preuves dépliées, et combien de lignes dans chaque groupe. pose : la liste est complète, ou on l'a touchée. Elle le retrouve en revenant d'une fiche ; une autre demande repart de zéro
let vue = null, passages = 0; const cleDe = (c) => `${adresse(o)} ${c.niveau}`, repartir = (c) => { vue = { cle: cleDe(c), n: ++passages, pose: false, ouvert: undefined, ouvertes: new Set(), montre: [combien(c), combien(c)] }; };
const bandeIci = (ctx) => $('.e-occasions:not(.part)', ctx.racine), feuilleIci = (ctx) => $('.fe-occasions:not(.part)', ctx.racine), dire = (ctx, quoi) => feuilleIci(ctx)?.dispatchEvent(new CustomEvent('scan', { detail: quoi }));
/** Un ou plusieurs mots changent, d'où que ça vienne : la phrase, l'adresse, la couleur de la page et la feuille suivent. */
function mettre(ctx, neuf, { quoi = 'mots' } = {}) {
  const c = ctx.c, z = bandeIci(ctx), avant = o.marche; changer(c, neuf); repartir(c); if (z) accorderPhrase(z); if (quoi === 'glisse') { dire(ctx, quoi); return; }
  if (tape && !tape.ids.length && quoi === 'mots') tape = null; if (phase !== 'pret') ctx.situer(adresse(o)); if (avant !== o.marche) ctx.accorder(occasions.mode(c), z && $('[data-oc="marche"]', z)); dire(ctx, quoi);
}

/* ---------- les lignes à trier : les chiffres du tableau, les titres qui en parlent, et les heures où sa Bourse est ouverte ---------- */
const lot = () => (o.marche === 'tout' ? 'tous' : o.marche);
// un titre n'est lu que pour les actifs qu'il nomme ou qu'il touche
function titres(c) { if (!c.vrai) return { has: () => true }; const ids = new Set(); for (const x of duJour(c)) if (!x.l.ecarte) for (const id of [...(x.l.actifs || []), ...Object.keys(x.l.touche)]) ids.add(id); return ids; }
const JOURS = { jour: 1.5, semaine: 6, mois: 6 }, siennes = (id) => depechesDe(symboleDe(id), JOURS[o.duree]); // une nouvelle d'il y a quatre jours compte encore sur une semaine, plus sur une journée
const surLui = (c, id, cites) => presseSur(c, id, JOURS[o.duree], cites);
const completer = (c, { a, l }, ids) => ({ a, l: l && { ...l, prix: prixIci(a, l), jour: jourIci(a, l), seance: seanceIci(a, l), signes: l.signes || scoreIci(a.id)?.signes }, t: surLui(c, a.id, ids.has(a.id)), tard: enRetard(a, l), lue: !c.vrai || siennes(a.id) !== null });
// ce qu'il bouge d'ordinaire entre ces deux heures ; 0 : sa Bourse est fermée
const fenetre = (x, J) => { const p = placesDe(symboleDe(x.a.id)); return ouvertDans(p, J).length ? (x.l?.atr || 0) * part(x.a.monde, p, J) : 0; };
/** Tout ce qu'il faut pour trier et pour montrer : le jour, les lignes, et combien d'actifs dorment à ces heures-là. */
function regarder(c) {
  const J = o.duree === 'jour' ? leJour(placesDuMarche(o.marche), o.plage) : null, ids = titres(c), E = { c, o, J }, tous = lignesDe(c, o.marche); if (o.duree === 'jour' && !J) return { E, L: [], tous, fermes: tous.length };
  const L = tous.map((x) => completer(c, x, ids)); if (!J) return { E, L, tous, fermes: 0 }; const la = L.map((x) => ({ ...x, o: fenetre(x, J) })).filter((x) => x.o || (!x.l && ouvertDans(placesDe(symboleDe(x.a.id)), J).length)); return { E, L: la, tous, fermes: tous.length - la.length };
}
// en visite, une trentaine d'actifs d'exemple au lieu de neuf cents : le premier seuil suffit, et la liste a la taille qu'elle aura chez soi
const trier = ({ E, L }, n, large) => chercher(L, { duree: o.duree, sens: o.sens, n, parMarche: o.marche === 'tout' && !large ? 2 : 0, mini: E.c.vrai ? MINI[o.duree] : MINI.jour });
/** Ce qui sort de l'ordinaire, en deux : A, ceux qui ont au moins deux raisons sur trois ; B, les autres. Dans chacun, l'ordre du tri ne change pas. */
const partager = (V, n, large) => { const l = trier(V, n, large).map((r) => ({ id: r.x.a.id, r, R: raisonsDe(V.E, r) })), oui = (x) => x.R.pour >= OCCASION; return { A: l.filter(oui), B: l.filter((x) => !oui(x)) }; };

/* ---------- prêt : ceux que l'on va regarder ---------- */
const EUX = { tout: ['actif', 'actifs'], crypto: ['crypto', 'cryptos'], europe: ['actif d’Europe', 'actifs d’Europe'], usa: ['actif des États-Unis', 'actifs des États-Unis'], asie: ['actif d’Asie', 'actifs d’Asie'], or: ['matière première', 'matières premières'], devises: ['paire de devises', 'paires de devises'] };
const eux = (n) => `${n}\u00a0${EUX[o.marche][n > 1 ? 1 : 0]}`, MUR = 42, ETAPES = [['prix', 'Prix'], ['presse', 'Actualité'], ['score', 'Score']], PEU = 12;
// les plus connus devant : ce sont eux que l'on reconnaît
const leMur = (tous) => { const connus = new Set((o.marche === 'tout' ? MARCHES : [o.marche]).flatMap((m) => monde(m).actifs.slice(0, o.marche === 'tout' ? 5 : 40))), l = tous.map((x) => x.a); return [...l.filter((a) => connus.has(a.id)), ...l.filter((a) => !connus.has(a.id))].slice(0, MUR); };
const etapes = `<ul class="oc-etapes">${ETAPES.map(([k, t]) => `<li data-etape="${k}"><i aria-hidden="true">${icone('coche')}</i>${t}</li>`).join('')}</ul>`;
function pret(c, va) {
  const tous = lignesDe(c, o.marche), n = tous.length, titre = !n ? 'Le scanner est prêt' : va ? `Je passe ${eux(n)} en revue` : `${eux(n)} à passer en revue`;
  const peu = n && n <= PEU, un = (a, i) => { const j = jeton(a).replace('style="', `data-mur="${esc(a.id)}" style="--i:${i};`); return peu ? `<span class="oc-un">${j}<b>${esc(a.n)}</b></span>` : j; }; // peu de monde : les logos sont grands, avec leur nom
  const par = n < 5 ? n : n < 7 || n === 9 ? 3 : 4; // au téléphone, tant par rangée : aucun nom ne touche son voisin, aucun logo ne reste tout seul
  return `<section class="carte oc-pret${va ? ' va' : ''}"><div><h2 class="oc-titre">${titre}</h2>${etapes}</div><div class="oc-mur${peu ? ' peu' : ''}"${peu ? ` style="--par:${par}"` : ''} aria-hidden="true">${n ? leMur(tous).map(un).join('') : '<span class="jeton vide"></span>'.repeat(14)}</div></section>`;
}

// sur une semaine ou un mois, les deux heures ne se voient pas : une ligne le dit, tant que rien n'est lancé
const inviter = () => (phase === 'pret' && o.duree !== 'jour' ? `<p class="oc-inviter"><span>${icone('sablier')}Juste aujourd’hui, entre deux heures ?</span><button type="button" class="lien-simple" data-oc-mettre="duree:jour">Choisir mes heures</button></p>` : '');

/* ---------- une nouvelle que l'on a lue : un panneau, où elle se colle ou se raconte. Un nom, ou une demande en toutes lettres, s'y comprennent aussi ---------- */
const uneNouvelle = (c) => (c.vrai ? meilleurs(c, 6).find((x) => !x.l.doute && Object.values(x.l.touche).some(([s]) => s)) : { t: 'Et si Tesla annonçait des ventes record ?' });
const puces = (c) => { const x = uneNouvelle(c); return x ? `<button type="button" data-oc-dire="${esc(x.t)}">${icone('presse')}<span>${esc(x.t)}</span>${x.source ? `<small>${esc(x.source)}</small>` : ''}</button>` : ''; };
const repondu = () => !!tape && tape.ids.length > 0;
const champ = () => `<form class="oc-champ" role="search"><input type="text" name="envie" maxlength="180" autocomplete="off" spellcheck="false" enterkeyhint="go"${tel() ? '' : ' data-debut'} aria-label="Une nouvelle que vous avez lue, un nom, ou ce que vous cherchez" placeholder="Une nouvelle, ou un nom" value="${esc(repondu() ? tape.texte : '')}"><button type="button" class="oc-oter" data-oc-oter aria-label="Effacer"${repondu() ? '' : ' hidden'}>${icone('croix')}</button><button type="submit" class="envoi" aria-label="Lire cette nouvelle">${icone('envoyer')}</button></form>`; // au téléphone, le clavier ne se lève pas tout seul : on lit d'abord
const heuresDites = () => (o.duree === 'jour' ? direPlage(o.plage) : '');
// elle parle de cette nuit, ou de demain : on dit ce que l'on regarde vraiment
const plusTardDit = (r) => (o.duree !== 'jour' ? '' : r.nuit ? ' Une journée s’arrête à minuit : pour la suite, relancez-moi demain.' : r.demain && direLaJournee(o.marche, o.plage).J?.k === 0 ? ' Je regarde encore aujourd’hui. Demain, relancez-moi : les chiffres seront plus frais.' : '');
const touches = () => { const l = tape.ids.slice(0, 5).map((id) => bas(actif(id))); return l.length > 1 ? `${l.slice(0, -1).join(', ')} et ${l[l.length - 1]}` : l[0]; };
const compris = (c) => {
  const r = tape?.r; if (!r) return ''; const non = r.conseil ? 'Je ne vous dirai pas quoi acheter. ' : '';
  if (tape.perdu) return `${tape.texte.split(' ').length < 4 ? `Je n’ai pas trouvé « ${esc(tape.texte)} »${tape.ici ? '' : ' parmi les actifs d’exemple. Sur le site, il y en a plus de 900'}.` : 'Je n’ai pas compris.'} Dites-moi un nom, un titre, ou ce que vous cherchez. <button type="button" class="lien-simple" data-vers="nord/${encodeURIComponent(tape.texte)}">Demander à Nord</button>`;
  if (tape.ids.length) return `${non}${r.titre ? `J’ai lu votre nouvelle. Elle ${r.suppose ? 'toucherait' : 'touche'} ${touches()}.` : `Voici ce que je vois sur ${bas(actif(tape.ids[0]))}.${plusTardDit(r)}`}`;
  return `${non}${tape.inconnu ? `Je n’ai pas reconnu « ${esc(tape.inconnu)} ». ` : ''}J’ai compris : ${direChoix(o, heuresDites()).replace(/^./, (x) => x.toLowerCase())}${plusTardDit(r)}${r.marche === 'asie' && !c.vrai ? ' L’Asie manque aux exemples : sur le site, elle y est.' : ''}${r.annees ? ' Sur des années, le scanner ne sert à rien : il regarde ce qui vient de bouger.' : ''}`;
};
const lui = (c, id) => { const a = actif(id); if (!a) return null; const x = lignesDe(c, 'tout').find((y) => y.a.id === id), J = o.duree === 'jour' ? leJour(placesDe(symboleDe(id)), o.plage) : null; if (!x?.l) return { x: { a, l: null, t: [], tard: '' }, J }; const y = completer(c, x, titres(c)); return { x: J ? { ...y, o: fenetre(y, J) } : y, J }; };
// les actualités du jour en parlent-elles aussi ? Elles disent la même chose, ou autre chose, ou rien ; tant qu'on ne les a pas lues, on le dit
function retrouver(c, L, id) {
  if (tape.r.suppose) return 'C’est une supposition : on regarde ce qu’elle ferait, rien ne dit qu’elle arrivera.'; if (!c.vrai) return 'En visite, je n’ai que des titres d’exemple. Sur le site, je compare votre nouvelle aux actualités du jour.';
  const d = siennes(id), lui = [...(d || []), ...duJour(c)].find((x) => memeTitre(x.t, tape.texte)); if (lui) return `Ce titre est bien paru. ${paru(datee(lui))}`; // mot pour mot : il est paru, même si je ne sais pas le résumer
  const l = surLui(c, id, true), m = l.find((x) => x.l.quoi && x.l.quoi === L.quoi); if (m) return `Les actualités le disent aussi : ${lien(m)}`; if (presseAttendue() || tape.lit) return 'Je cherche aussi dans les actualités du jour.'; if (!d) return 'Ses nouvelles ne sont pas arrivées : je ne peux pas vérifier la vôtre.';
  return l.length ? `Je ne la retrouve pas dans les actualités, qui parlent pourtant de lui : ${lien(l[0])}` : 'Je ne la retrouve pas dans les actualités du jour. Vérifiez-la avant de vous en servir.';
}
// les actifs qu'elle touche, chacun avec la flèche de son côté ; ce qu'elle peut faire ; puis le même détail que dans la liste
function reponse(c) {
  if (!repondu() || tape.perdu) return ''; const id = tape.vu, y = lui(c, id), L = tape.r.titre; if (!y) return ''; const { x, J } = y, a = x.a, N = L && direNouvelle(L, id, bas(a), x.l, { quand: quandDe(c, x), suppose: tape.r.suppose }), sens = N?.sens || o.sens, E = { c, o, J };
  const un = (z) => { const s = L && !L.contredit ? L.touche[z]?.[0] || 0 : 0; return `${jeton(actif(z))}<b>${esc(actif(z).n)}</b>${s ? `<i class="oc-vers" data-sens="${s > 0 ? 'hausse' : 'baisse'}">${icone(s > 0 ? 'monte' : 'baisse')}<span class="invisible">, vers la ${s > 0 ? 'hausse' : 'baisse'}</span></i>` : ''}`; };
  const qui = tape.ids.length > 1 ? `<div class="oc-eux" role="group" aria-label="Choisir l’actif à regarder">${tape.ids.slice(0, 5).map((z) => `<button type="button" data-oc-vu="${esc(z)}" aria-pressed="${z === id}">${un(z)}</button>`).join('')}</div>` : `<p class="oc-lui">${un(id)}</p>`;
  const lu = L ? `<div class="oc-lu"><p>${N.quoi ? `<b>${esc(N.quoi)}</b> ` : ''}${esc(N.effet)}</p>${N.prix ? `<p>${esc(N.prix)}</p>` : ''}<div class="oc-verif">${retrouver(c, L, id)}</div></div>` : '';
  if (!x.l) return `${qui}${lu}<div class="oc-detail plie">${porte(a)}<p class="doux">${tape.attend ? 'Ses chiffres arrivent.' : 'Ses chiffres ne sont pas arrivés.'}</p>${gestes(a, sens, o, true)}</div>`; const r = peser(x, o.duree, sens);
  return qui + lu + detail(E, r, raisonsDe(E, r), { deux: true, ouvertes: tape.ouvertes });
}
const parole = (c) => `<div class="oc-parole"><h2 tabindex="-1">Vous avez lu une nouvelle ?</h2><p class="oc-parole-dit">Collez un titre, ou racontez-la. Je vous dis quels actifs elle touche, et dans quel sens.</p>${champ()}<div class="oc-puces"${repondu() ? ' hidden' : ''}>${puces(c)}</div><p class="oc-compris" aria-live="polite">${repondu() ? compris(c) : ''}</p><div class="oc-dit">${reponse(c)}</div></div>`;

/* ---------- ce que vaut la liste, et comment elle se fait ---------- */
const valeur = () => { const m = MESURE[o.duree]; return `<section class="carte oc-vaut"><div><h2>Ce que vaut cette liste</h2><p class="oc-vaut-dit">${VAUT}</p><button type="button" class="lien-simple" data-oc-tri aria-haspopup="dialog">Comment je compare</button></div><div class="oc-mesure"><p><b>${m.n}</b> fois sur 100, le prix a continué dans le même sens ${m.apres}.</p><div class="oc-jauge" aria-hidden="true"><i style="--v:${m.n}%"></i><span>Pile ou face</span></div><p class="doux">Vérifié sur 60 actifs, ${m.depuis}, sans l’actualité. Et il reste les frais à payer.</p></div></section>`; };
const ouvrirTri = (ctx) => ctx.tiroir(`<div class="oc-tri"><h2 tabindex="-1">Comment je compare</h2><p>Je passe en revue tous les actifs du marché. Chaque chose qui sort de l’ordinaire vaut des points, sur ${DUREE[o.duree]}.</p><ul>${((l) => l.map(([, nom, dit, p]) => `<li><b>${nom}</b><small>${dit}</small><i style="--v:${p / l[0][3] * 100}%"></i></li>`).join(''))(pointsDe(o.duree))}</ul><p>Ce qui va dans l’autre sens en retire. Un actif qui s’échange à peine, ou dont le prix n’est pas à jour, ne se montre pas. Ces points sont choisis à la main : rien n’est réglé sur le passé.</p>${o.duree === 'jour' ? '<p>Vos deux heures ne changent pas ces points. Elles disent quelles Bourses sont ouvertes, et de combien un prix y bouge d’ordinaire.</p>' : ''}<h3>Une occasion, c’est quoi ?</h3><p>Au moins deux raisons sur trois qui vont du même côté : le prix, l’actualité, le score. Les autres actifs viennent dessous, dans « À regarder aussi ».</p><h3>Ce que ça vaut</h3><p>${VAUT} ${direMesure(o.duree)}</p><p class="doux">${AVERTIR}</p></div>`, { classe: 'tiroir-oc' });
// les grandes annonces : posées sur la journée, ou d'ici la fin de la semaine. Elles peuvent tout changer
const HEURE = 36e5, grandes = (c) => (c.vrai && !epure(c) ? unParNom(agendaDe(c).l || []) : []);
const cejour = (c) => { if (!c.vrai) return []; const { t0, J } = direLaJournee(o.marche, o.plage), vu = new Set(); return unParNom(agendaDe(c).l || []).filter((x) => x.heure !== 'journée').map((x) => ({ x: (Date.parse(x.quand) - t0) / HEURE, h: heureDite(x), t: x.titre })).filter((x) => J && x.x >= J.debut && x.x < J.a && !vu.has(x.t) && vu.add(x.t)).slice(0, epure(c) ? 1 : 3); };
const annonces = (c) => { if (o.duree === 'jour') return ''; const p = grandes(c).filter((x) => Date.parse(x.quand) < Date.now() + 7 * 864e5).slice(0, 3); return p.length ? `<section class="carte oc-agenda"><h2>D’ici là</h2><ul>${p.map((x) => `<li><small>${jourDit(x)}, ${heureDite(x)}</small><b>${esc(x.titre)}</b></li>`).join('')}</ul><p class="doux">Une grande annonce peut tout changer en une minute.</p></section>` : ''; };

// ce qu'elle vaut se dit dessous, quand il y a une liste
const dessous = (c) => annonces(c) + (phase === 'vu' ? valeur() : '');

/* ---------- la liste ---------- */
const NOMBRE = ['', 'Une', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix', 'Onze', 'Douze', 'Treize', 'Quatorze', 'Quinze', 'Seize'], attente = `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(5)}</div>`;
const rate = '<div class="t-rate" role="alert"><p>Les chiffres ne sont pas arrivés. Votre compte, lui, n’a pas bougé.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button></div>';
const titreListe = (c, n) => (brut(c) ? `${n} actif${n > 1 ? 's' : ''} retenu${n > 1 ? 's' : ''}` : ((m) => `${NOMBRE[m] || m} occasion${m > 1 ? 's' : ''} de s’entraîner`)(Math.min(n, vue.montre[0]))), AUSSI = 'À regarder aussi';
// rien n'a deux raisons sur trois, ou rien ne bouge : la liste le dit franchement
const rienDeNet = (J) => ({ jour: J?.k ? 'Rien de net à ces heures-là' : 'Rien de net aujourd’hui', semaine: 'Rien de net cette semaine', mois: 'Rien de net ce mois-ci' })[o.duree];
// ce qui a été passé en revue, de quand sont les chiffres, et ce qui dort à ces heures-là
function etat(c, { L, fermes }) {
  const la = L.filter((x) => x.l).length; if (!la) return ''; const lu = `${la}\u00a0${o.marche === 'crypto' ? 'crypto' : 'actif'}${la > 1 ? 's' : ''} en revue.`, ferme = fermes ? ` Pour ${fermes > 1 ? `${fermes}\u00a0autres` : 'un autre'}, la Bourse est fermée à ces heures-là.` : ''; if (!c.vrai) return `${lu} Ce sont des exemples.${ferme}`; const t = etatDuTableau(lot()); if (!t) return '';
  return (t.partiel && la < L.length * .97 ? `Le tableau se remplit : ${la} actifs sur ${L.length}.` : `${lu} ${deQuand(o.marche)}.`) + ferme;
}
const mettreB = (v, t) => `<button type="button" class="bouton encre petit" data-oc-mettre="${v}">${t}</button>`;
// l'autre sens, une autre durée, un autre marché : un toucher, et la réponse est là
const ailleurs = () => [o.sens && ['sens:0', 'Voir les deux sens'], o.duree === 'semaine' ? ['duree:mois', 'Sur un mois'] : ['duree:semaine', 'Sur une semaine'], o.marche !== 'tout' && ['marche:tout', 'Tous les marchés']].filter(Boolean).map(([v, t]) => mettreB(v, t)).join('');
const rien = (reste) => `<div class="oc-rien"><p>${reste ? 'Aucun actif n’a deux raisons sur trois. C’est' : 'C’est calme, et c’est'} aussi une information : on a le droit de ne rien faire.</p><div>${ailleurs()}</div></div>`;
const ferme = () => { const P = direLaJournee(o.marche, o.plage).prendre; return `<div class="oc-rien"><p>Entre ${heure(o.plage[0])} et ${heure(o.plage[1])}, aucun prix n’y bouge. Les cryptos, elles, ne ferment jamais.</p><div>${P ? `<button type="button" class="bouton encre petit" data-of-prendre="${P.join('-')}">Prendre ${heure(P[0])} à ${heure(P[1])}</button>` : ''}${mettreB('marche:crypto', 'Voir les cryptos')}${mettreB('duree:semaine', 'Sur une semaine')}</div></div>`; };
// les premières d'un groupe ; celle que l'on avait ouverte reste là, même si d'autres lui sont passées devant
const premieres = (l, g, ouverte) => { const t = l.slice(0, vue.montre[g]), elle = l.slice(t.length).find((x) => x.id === ouverte); return elle ? [...t, elle] : t; };
const groupe = (E, l, g, ouverte) => { const t = premieres(l, g, ouverte); return `<section class="carte oc-groupe" data-oc-g="${g}"><ul>${t.map((x) => rangee(E, x, x.id === ouverte, vue.ouvertes)).join('')}</ul>${l.length > t.length ? `<button type="button" class="lien-simple" data-suite="${g}">Voir les suivantes</button>` : ''}</section>`; };
const criteres = (c) => (c.vrai && !epure(c) ? `<p class="oc-scanner">Vous voulez vos propres critères ? <a class="lien-simple" href="${pageDuSite('/scanner')}">Ouvrir le scanner à critères</a></p>` : '');
const entree = (x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 70, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' });

export const occasions = {
  titre: 'Scanner',
  explique: (c) => (brut(c) ? 'Une durée, des heures, un marché, un sens. Je range ce qui sort de l’ordinaire.' : 'Dites sur combien de temps, à quelles heures, et quel marché. Je passe tout en revue. À vous de choisir.'),
  autour: () => [['.oc-avant', 'Regardez aussi\n« À savoir avant ».'], ['.oc-jour', 'Plus la barre est haute,\nplus ça bouge à cette heure-là.'], ['.oc-vaut', 'Je préfère vous le dire :\nje ne lis pas l’avenir.']],
  mode: (c) => { const { marche } = demandeDe(c); return marche === 'tout' ? c.ici : marche; },
  bande(c, ...reste) {
    const qui = o; phase = lireAdresse(c, reste) ? 'vu' : 'pret'; o = demandeDe(c); if (qui && qui !== o) tape = null; if (vue?.cle !== cleDe(c)) repartir(c); const nord = !brut(c) && !tel(); // au téléphone, la phrase et la liste passent avant Nord
    return `<div class="m-mots oc-mots"><h1 tabindex="-1">Scanner</h1>${phrase(c)}<div class="oc-partir"><button type="button" class="bouton${phase === 'vu' ? ' ivoire' : ''}" data-oc-lancer>${icone('radar')}<span>${phase === 'vu' ? 'Relancer le scanner' : 'Lancer le scanner'}</span></button><button type="button" class="lien-simple" data-oc-parole aria-haspopup="dialog">Vous avez lu une nouvelle ?</button></div></div>${nord ? '<div class="debout"><p class="mot-nord">Je cherche,\nvous décidez.</p><i class="place-nord" data-ry="-.2"></i></div>' : ''}`;
  },
  feuille: (c) => `<section class="carte oc-jour"${o.duree === 'jour' ? '' : ' hidden'}>${journee(c, o, { simple: epure(c), sec: brut(c), annonces: cejour(c), muet: phase === 'vu' })}</section><section class="oc-liste"><div class="oc-zone">${phase === 'vu' ? attente : pret(c) + inviter()}</div></section><div class="oc-bas">${dessous(c)}</div>${criteres(c)}<p class="pied-e">${c.vrai ? '' : 'Prix et titres d’exemple. '}${AVERTIR}</p>`,
  monter(z, ctx) {
    z.addEventListener('change', (e) => { if (e.target.dataset.oc) mettre(ctx, motChange(e.target)); });
    z.addEventListener('click', (e) => { const b = e.target.closest('[data-oc-lancer],[data-oc-parole]'); if (b) dire(ctx, 'ocLancer' in b.dataset ? 'lancer' : 'parole'); });
  },
  monterFeuille(z, ctx) {
    const c = ctx.c, simple = epure(c), sec = brut(c), H = $('.oc-zone', z), JR = $('.oc-jour', z), la = () => !fini && z.isConnected; let T = [], E0 = null, vus = new Map(), fini = false, reprise = () => {}, tours = 0, enPanne = false, attendu = '', passe = 0, lecture = null;
    const occupe = () => z.contains(document.activeElement) && !document.activeElement.matches('.oc-titre'); // le titre reçoit la main quand le passage finit : personne n'est en train d'y toucher quelque chose
    const reprendre = (ms) => { reprise(); reprise = plusTard(() => la() && charger(true, true), ms); }, passeLa = () => !!$('.oc-pret.va', H);
    const aSuivre = () => { JR.hidden = o.duree !== 'jour'; if (!JR.hidden) accorderJournee(JR, c, o, { simple, sec, annonces: cejour(c), muet: phase === 'vu' }); }, basDePage = () => { poser($('.oc-bas', z), dessous(c)); vaut(); };
    let liste = true; const vaut = (oui = liste) => { liste = oui; const v = $('.oc-vaut', z); if (v) v.hidden = !oui; }; // ce que vaut la liste ne se dit que s'il y en a une
    const tete = (titre, quand, dit = '') => `<div class="liste-tete"><h2 class="oc-titre" tabindex="-1">${titre}</h2><p class="t-quand">${quand}</p></div>${dit}`;
    /* --- une seule ligne ouverte à la fois. Quand celle du dessus se referme, ou que la liste se relit, la page suit : ce que l'on regarde reste à la même hauteur --- */
    const LIGNES = '.oc-ligne,tr[data-ligne]', OUVERTE = '.oc-ligne.ici,tr.ici', cleL = (l) => l.dataset.ocLigne || l.dataset.ligne, ligneDe = (id) => $$(LIGNES, H).find((l) => cleL(l) === id), haut = (l) => l.getBoundingClientRect().top;
    const suivre = (l, y) => { const de = haut(l) - y; if (Math.abs(de) > .5) scrollBy({ top: de, behavior: 'instant' }); };
    // son détail tombe sous l'écran : la page monte de ce qu'il faut, sans jamais cacher son nom
    const amener = (l, fin) => { const de = Math.min(fin.getBoundingClientRect().bottom - innerHeight + (tel() ? 96 : 24), haut(l) - sousLeHaut()); if (de > 4) scrollBy({ top: de, behavior: calme.matches ? 'instant' : 'smooth' }); };
    const replier = (l) => { l.classList.remove('ici'); $('[data-oc-plus]', l).setAttribute('aria-expanded', 'false'); $('.oc-detail', l)?.remove(); };
    const deplier = (l) => { const x = vus.get(cleL(l)), h = document.createElement('div'); l.classList.add('ici'); $('[data-oc-plus]', l).setAttribute('aria-expanded', 'true'); poser(h, detail(E0, x.r, x.R, { ouvertes: vue.ouvertes })); l.append(h.firstElementChild); return x; };
    // redessiner sans reprendre la main de qui s'y promène, au doigt ou au clavier : le même bouton, ou la même raison, la garde. r : ce qui se redessine
    const sansGener = (r, faire) => { const f = document.activeElement, d = r.contains(f) ? { ...f.dataset, preuve: f.matches('summary') && f.parentNode.dataset.ocPreuve } : {}, q = d.ocVu ? `[data-oc-vu="${CSS.escape(d.ocVu)}"]` : d.vers ? `[data-vers="${CSS.escape(d.vers)}"]` : d.preuve ? `[data-oc-preuve="${CSS.escape(d.preuve)}"]>summary` : ''; faire(); tracer(); if (q) $(q, r)?.focus({ preventScroll: true }); };
    // ses nouvelles arrivent après elle : elle se relit à sa place, même sous le doigt
    const rafraichir = (l, x) => { $('.oc-h small', l).textContent = typo(brefRaisons(x.R)); if (l.classList.contains('ici')) sansGener(l, () => { replier(l); deplier(l); }); };
    function toucher(l) {
      const y = haut(l), avant = $(OUVERTE, H), ouvre = avant !== l; if (avant) replier(avant); vue.ouvert = ouvre ? cleL(l) : null; if (!ouvre) return; const x = deplier(l), d = $('.oc-detail', l); suivre(l, y); amener(l, d);
      if (!calme.matches) d.animate([{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' }); tracer();
      if (x.r.x.lue === false) lireUne(x).then((neuf) => { if (neuf && vus.get(x.id) === x && l.isConnected) rafraichir(l, x); }); // ses nouvelles n'avaient pas été demandées
    }
    // la première est ouverte d'office. Dès que la liste est posée, c'est elle que l'on regarde : si l'ordre change ensuite, elle le reste
    const figer = () => { vue.pose = true; const l = vue.ouvert === undefined && $('.oc-ligne.ici', H); if (l) vue.ouvert = cleL(l); };
    /* --- montrer ce que l'on sait. Rend les deux groupes, ou rien tant que les chiffres ne sont pas là --- */
    const montrer = (vite) => { const lisait = H.contains(document.activeElement) && document.activeElement.matches('.oc-titre'), l = vite && ($(OUVERTE, H) || $$(LIGNES, H).find((x) => haut(x) > 60)), y = l ? haut(l) : 1e9, D = dessiner(vite); if (lisait) $('.oc-titre', H)?.focus({ preventScroll: true }); const n = y < innerHeight && ligneDe(cleL(l)); if (n) suivre(n, y); return D; };
    const dessiner = (vite) => {
      const charge = !c.vrai || (actifsLus() && etatDuTableau(lot())); for (const t of T) t.fermer(); T = []; attendu = ''; if (!charge) { poser(H, enPanne ? tete('Je n’ai pas pu chercher', '') + rate : tete('Je cherche', '') + attente); return; }
      const V = regarder(c), envie = tape && !tape.ids.length && !tape.perdu ? `<p class="oc-compris">${compris(c)}</p>` : '';
      if (o.duree === 'jour' && !V.E.J) { vaut(false); poser(H, tete('Marché fermé à ces heures-là', '', envie) + ferme()); return { A: [], B: [] }; }
      if (V.L.length && !V.L.some((x) => x.l)) { poser(H, tete('Les chiffres arrivent', '', envie) + attente); return; } // le serveur vient de redémarrer : il n'a encore rien lu. « C'est calme » serait faux
      const D = partager(V, combien(c)), { A, B } = D, n = A.length, tous = [...A, ...B], ouverte = vue.ouvert === null ? null : tous.some((x) => x.id === vue.ouvert) ? vue.ouvert : A[0]?.id; E0 = V.E; E0.lire = lireUne; vus = new Map(tous.map((x) => [x.id, x])); vaut(tous.length > 0);
      const debut = tete(n ? titreListe(c, n) : rienDeNet(V.E.J), etat(c, V), envie) + (n ? '' : rien(B.length)), aussi = B.length ? `<h2 class="oc-aussi">${AUSSI}</h2>` : '';
      if (sec && tous.length) {
        if (!vue.pose) vue.n = ++passages; // elle n'est pas encore complète : la première ligne s'ouvre à chaque fois
        const G = [A, B].map((l, g) => l.length && optsOcc(V.E, ctx, l, { id: `occasions-${vue.n}-${g}`, nom: g ? AUSSI : 'Au moins deux raisons sur trois', seul: !g || !n, max: g && n ? 5 : 15, ouvert: g ? null : [...l].sort((p, q) => q.r.total - p.r.total)[0].id, ouvertes: vue.ouvertes })), carte = (x, g) => (x ? `<section class="carte oc-table" data-oc-g="${g}">${table(x)}${g || !B.length ? piedScore() : ''}</section>` : '');
        poser(H, debut + carte(G[0], 0) + aussi + carte(G[1], 1)); T = G.map((x, g) => x && monterTable($(`.oc-table[data-oc-g="${g}"]`, H), x)).filter(Boolean);
      } else poser(H, `${debut}${n ? groupe(V.E, A, 0, ouverte) : ''}${aussi}${B.length ? groupe(V.E, B, 1, ouverte) : ''}${tous.length && !simple ? `<p class="oc-regle">${LONGUE_COURTE} Toujours avec votre argent fictif.</p>` : ''}`);
      if (!vite && !calme.matches) $$('.oc-ligne,.oc-table,.oc-rien', H).slice(0, 6).forEach(entree); tracer(); if (!c.missions[2] && V.L.some((x) => x.l)) { c.missions[2] = 1; ctx.garder(); } // un marché passé en revue, même calme : c'est la mission du jour
      return D;
    };
    // les courbes arrivent après les chiffres, à leur place : un an de jours, pour les seuls actifs ouverts
    async function tracer() {
      if (!c.vrai) return; const de = () => [z, P].filter(Boolean).flatMap((r) => $$('[data-oc-trait]', r)), ids = [...new Set(de().map((x) => x.dataset.ocTrait))].filter((id) => manque(id, 'a')); if (ids.length) await lireBougies(ids.map((id) => [id, 'a'])).catch(() => {}); if (!la()) return;
      for (const x of de()) if (!x.childElementCount) { const y = lui(c, x.dataset.ocTrait)?.x; if (y?.l) poser(x, dessin({ c, o }, y)); }
    }
    // une ligne s'ouvre avant que ses nouvelles aient été demandées : on les demande, et elle se relit. Rend vrai s'il y a du neuf. Si elle change de groupe, elle y passera quand on ne la touchera plus
    const relireLui = (x) => { const id = x.r.x.a.id, avant = x.R.pour >= OCCASION, t = surLui(c, id, titres(c).has(id)), r = peser({ ...x.r.x, t, lue: true }, o.duree, x.r.sens); Object.assign(x, { t, r, R: raisonsDe(E0, r) }); if ((x.R.pour >= OCCASION) !== avant) attendu = 'groupe'; };
    const lireUne = async (x) => { const id = x.r.x.a.id, T0 = T; await lireDepeches([symboleDe(id)]).catch(() => {}); if (!la() || siennes(id) === null) return false; relireLui(x); if (T0 === T) for (const k of T) k.relire(new Set([id])); return true; };
    /* --- lire : les noms, les chiffres, les actualités du jour, puis celles des premiers de la liste --- */
    // ceux que l'on montre d'abord, dans les deux groupes ; ceux dont on n'a encore rien lu passent devant
    const lues = (s) => (depechesDe(s, JOURS[o.duree]) === null ? 0 : 1), lesPremiers = () => { const V = regarder(c), { A, B } = partager(V, combien(c)), [a, b] = sec ? [15, 6] : vue.montre.map((n) => n + 2); return [...new Set([...A.slice(0, a), ...B.slice(0, A.length ? b : a), ...trier(V, 6, true)].map((x) => symboleDe((x.r || x).x.a.id)))].sort((p, q) => lues(p) - lues(q)).slice(0, sec ? 24 : 12); };
    // le serveur en lit douze à la fois : le tableau en montre davantage, la suite part juste après
    const lireLesPremiers = async (encore) => { const l = lesPremiers(), a = await lireDepeches(l.slice(0, 12), encore), b = l.length > 12 && await lireDepeches(l.slice(12), encore).catch(() => false); return a || b; };
    // on ne les attend pas longtemps : celles qui tardent se posent ensuite, jamais sous le doigt
    const depeches = (ms, encore) => { if (!c.vrai || !etatDuTableau(lot())) return null; let tard = false; const moi = passe, l = lot(); return Promise.race([lireLesPremiers(encore).then((neuf) => { if (!tard || !neuf || !la() || moi !== passe || l !== lot() || phase !== 'vu' || passeLa()) return; if (!occupe()) { montrer(true); return; } attendu = 'plus tard'; const h = $('.oc-ligne.ici', H), x = h && vus.get(cleL(h)); if (x?.r.x.lue === false && siennes(x.id) !== null) { relireLui(x); rafraichir(h, x); } }, () => {}), attendre(ms).then(() => { tard = true; })]); };
    // vite : sans l'entrée des lignes. seul : une relecture d'elle-même ; rien ne bouge avant les chiffres neufs, ni sous le doigt
    async function charger(vite, seul) {
      reprise(); const vu = phase === 'vu'; if (!c.vrai) { if (vu) montrer(vite); return; } const l = lot(), moi = passe; if (!seul && vu) montrer(vite); else if (!seul && actifsLus() && etatDuTableau(l)) poser(H, pret(c) + inviter());
      const [noms, chiffres] = await Promise.allSettled([tousLesActifs(), lireTableau(l, tours > 0), Promise.race([lirePresse(), attendre(1600)])]); if (!la() || l !== lot() || moi !== passe) return; enPanne = noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(l));
      if (phase === 'vu') { await depeches(1400); if (!la() || l !== lot() || moi !== passe) return; }
      if (occupe() && H.childElementCount && phase === 'vu' && !$('.att-lignes,.t-rate', H)) attendu = 'plus tard'; else if (phase === 'vu') { montrer(tours > 0 || ctx.revient); figer(); } else if (noms.status === 'fulfilled') poser(H, pret(c) + inviter()); // jamais sous le doigt
      const vieux = chiffres.value && Date.now() - chiffres.value.maj > 12e5; reprendre(chiffres.status === 'rejected' ? 6e4 : chiffres.value.partiel ? 3e4 : vieux && tours < 4 ? 45e3 : 2e5); tours++;
    }
    // ceux qui sortent de l'ordinaire s'allument, de la couleur de leur côté ; les autres s'effacent
    const garder = () => { const J = $$('.oc-mur [data-mur]', H), R = new Map(trier(regarder(c), combien(c)).map((r) => [r.x.a.id, r.sens])); if (!J.some((x) => R.has(x.dataset.mur))) return; for (const x of J) { const s = R.get(x.dataset.mur); x.classList.add(s ? 'oc-garde' : 'oc-passe'); if (s) x.dataset.sens = s > 0 ? 'hausse' : 'baisse'; } $('.oc-pret', H).classList.add('fini'); };
    /* --- lancer : tout le marché passe sous la lumière, et chaque étape se coche quand elle est vraiment faite --- */
    async function lancer() {
      const moi = ++passe, ici = () => la() && moi === passe, B = bandeIci(ctx), deja = phase === 'vu', dit = tape; reprise(); phase = 'vu'; repartir(c); aSuivre(); basDePage(); if (!deja) ctx.situer(adresse(o)); for (const t of T) t.fermer(); T = []; if (B) { const b = $('[data-oc-lancer]', B); b.classList.add('ivoire'); $('span', b).textContent = 'Relancer le scanner'; }
      poser(H, pret(c, true)); const y = $('.oc-liste', z).getBoundingClientRect().top; if (y > innerHeight * .45 || y < 70) scrollBy({ top: y - sousLeHaut(), behavior: calme.matches ? 'auto' : 'smooth' }); ctx.humeur('cherche', 1, 2.4); ctx.mot('Je passe tout\nen revue.');
      const t0 = performance.now(), pause = async (ms) => { const reste = (calme.matches ? 0 : ms) - (performance.now() - t0); if (reste > 0) await attendre(reste); }, cocher = (k) => $(`[data-etape="${k}"]`, H)?.classList.add('fait'), l = lot();
      const prix = c.vrai ? Promise.allSettled([tousLesActifs(), lireTableau(l, deja)]) : null, presse = c.vrai ? Promise.race([lirePresse(deja), attendre(1600)]).catch(() => {}) : null;
      const [noms, chiffres] = (await prix) || []; await pause(380); if (!ici() || l !== lot()) return; enPanne = !!prix && (noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(l))); if (enPanne) { montrer(true); ctx.humeur('peine', 1, 2); ctx.mot('Je n’ai pas pu\nles lire.'); return; }
      if (c.vrai && !$('.oc-mur .jeton:not(.vide)', H)) poser(H, pret(c, true)); cocher('prix'); await presse; if (ici()) await depeches(1500, deja); await pause(760); if (!ici()) return; cocher('presse'); await pause(1100); if (!ici()) return; cocher('score'); garder(); await pause(1560); if (!ici()) return;
      const D = montrer(); figer(); if (D) { const n = D.A.length; ctx.humeur(n ? 'montre' : 'calme', -1, 2.4); ctx.mot(n ? 'Voilà ce qui\nsort du lot.' : D.B.length ? 'Rien de net.\nÇa arrive.' : 'Calme plat.'); } else { ctx.humeur('cherche', 1, 2); ctx.mot('Les chiffres\narrivent encore.'); }
      // une liste ouverte, ou un nom tapé entre-temps : la personne est ailleurs, la page ne bouge pas sous elle
      if (tape === dit && !document.querySelector('dialog[open]')) { $('.oc-titre', H)?.focus({ preventScroll: true }); const h = $('.oc-liste', z).getBoundingClientRect().top; if (h < 60 || h > innerHeight * .5) scrollBy({ top: h - sousLeHaut(), behavior: calme.matches ? 'auto' : 'smooth' }); }
      tours = 1; if (c.vrai) reprendre(!D || chiffres?.value?.partiel ? 3e4 : 2e5);
    }
    /* --- le panneau de la nouvelle. Il garde sa réponse : on la retrouve en le rouvrant --- */
    let P = null, clorePar = () => {};
    const repondre = () => { if (!P) return; poser($('.oc-compris', P), tape && (repondu() || tape.perdu) ? compris(c) : ''); poser($('.oc-dit', P), reponse(c)); $('[data-oc-oter]', P).hidden = !tape; $('.oc-puces', P).hidden = !!tape; P.classList.toggle('oui', repondu()); ctx.garnir(P); };
    const redire = () => { if (P) sansGener($('.oc-dit', P), repondre); };
    const effacer = () => { tape = null; const i = $('.oc-champ input', P); i.value = ''; repondre(); i.focus({ preventScroll: true }); };
    const noterPreuve = (e) => { const d = e.target.closest?.('[data-oc-preuve]'); if (d) (P?.contains(d) ? tape?.ouvertes : vue.ouvertes)?.[d.open ? 'add' : 'delete'](d.dataset.ocPreuve); }; // ce que l'on a déplié le reste
    const ouvrirParole = () => { clorePar = ctx.tiroir(parole(c), { classe: `tiroir-parole${repondu() ? ' oui' : ''}`, fermeture: () => { P = null; }, monter(d) {
      P = d; tracer(); d.addEventListener('toggle', noterPreuve, true); d.addEventListener('submit', (e) => { e.preventDefault(); const i = $('.oc-champ input', d); lire(i.value); i.blur(); });
      d.addEventListener('click', (e) => { const b = e.target.closest('button'), q = b?.dataset; if (!b) return; if (q.ocDire) lire(q.ocDire); else if ('ocOter' in q) effacer(); else if (q.ocVu) { const n = tape; n.vu = q.ocVu; chercherSes(n, 0); redire(); } });
      return () => { P = null; };
    } }); };
    // il est peut-être d'un autre marché que celui que l'on regarde : ses chiffres et ses nouvelles se demandent. On les attend un peu ; en retard, ils se posent à leur arrivée
    async function chercherSes(n, ms) {
      const id = n.vu, a = id && actif(id); if (!c.vrai || !a) return; const m = MARCHES.includes(a.monde) ? a.monde : 'tous', la2 = () => tape === n && n.vu === id && la(); let tard = false; n.attend = !rangDe(a); n.lit = siennes(id) === null;
      const tout = Promise.allSettled([n.attend && lireTableau(m), lireDepeches([symboleDe(id)])]).then(() => { if (!la2()) return; n.attend = n.lit = false; if (tard) redire(); }); await Promise.race([tout, attendre(ms)]); tard = true;
    }
    async function lire(texte) {
      const t = texte.trim(); if (!t) { effacer(); return; } $('.oc-champ input', P).value = t; const r = comprendre(t), n = tape = { texte: t, r, ids: r.ids.filter((id) => actif(id)), vu: null, perdu: false, ici: c.vrai, ouvertes: new Set() }, plus = () => tape !== n || !la() || !P; // on a tapé autre chose, ou fermé le panneau
      // « or », « total » : un nom tout seul se cherche comme dans la recherche du site
      if (r.rien || r.reste || (r.titre && !n.ids.length)) {
        const m = await import('./recherche.js').catch(() => null); if (c.vrai) await tousLesActifs().catch(() => {}); if (plus()) return;
        if (r.reste && !r.rien) { const l = m?.trouverActifs(r.reste, c, 1); if (l?.note >= 3.9) n.ids = [l[0].id]; else { const s = net(t), i = s.indexOf(r.reste); if (i >= 0 && /^(?:le |la |les |l'|un |une |du |de |des )?$/.test(s.slice(0, i))) n.inconnu = t.slice(i, i + r.reste.length); } } // « hsbc ce matin » : ce mot-là est un sigle, ou un nom exact ; à peu près, on ne devine pas
        else { const a = t.split(' ').length < 5 && m?.trouverActifs(t, c, 1)[0]; if (a) { n.ids = [a.id]; r.titre = null; } else n.perdu = true; }
      }
      n.vu = n.ids[0] || null; const mots = n.perdu ? null : { ...(r.duree && { duree: r.duree }), ...(r.plage && { plage: r.plage }), ...(r.marche && (c.vrai || r.marche !== 'asie') && { marche: r.marche }), ...(r.sens !== null && { sens: r.sens }) };
      if (!n.ids.length && !n.perdu) { mettre(ctx, mots, { quoi: 'envie' }); clorePar(); lancer(); return; } // une envie : c'est une demande, elle part tout de suite
      if (c.vrai) poser($('.oc-compris', P), 'Je regarde…'); const sien = chercherSes(n, 1400); let suite = null; if (mots && Object.keys(mots).length) { mettre(ctx, mots, { quoi: 'nom' }); suite = lecture; } else if (phase === 'vu' && !passeLa()) montrer(true); // la liste suit les mots compris
      await Promise.all([sien, suite && Promise.race([suite, attendre(1400)])]); if (plus()) return; repondre(); tracer();
    }
    z.addEventListener('scan', (e) => { const q = e.detail; if (q === 'parole') { ouvrirParole(); return; } aSuivre(); if (q === 'glisse') return; if (q === 'lancer') { lancer(); return; } if (passeLa()) ctx.mot('Je cherche,\nvous décidez.'); passe++; tours = 0; enPanne = false; basDePage(); if (q === 'envie') return; if (phase === 'pret') poser(H, pret(c) + inviter()); lecture = charger(q === 'nom'); });
    z.addEventListener('focusout', () => { if (attendu) setTimeout(() => la() && attendu && !occupe() && !passeLa() && montrer(true), 60); });
    z.addEventListener('toggle', noterPreuve, true);
    // la pastille allumée range la colonne qu'elle montre, toujours du plus grand au plus petit
    const ranger = (b) => { const t = b.closest('[data-tb]'), k = b.dataset.tbLa; for (let i = 0; i < 3 && $(`th[data-c="${k}"]`, t)?.getAttribute('aria-sort') !== 'descending'; i++) $(`[data-tb-tri="${k}"]`, t)?.click(); };
    // dans le tableau, c'est lui qui ouvre et qui referme (table.js) : on note où est la ligne avant, et l'on suit après
    let tenue = null; z.addEventListener('click', (e) => { const l = e.target.closest?.('.oc-table tr[data-ligne]'); if (e.target.closest?.('.oc-table')) vue.pose = true; tenue = l && { l, y: haut(l) }; }, true);
    const suivreTableau = () => { const { l, y } = tenue; tenue = null; if (!l.isConnected || !l.classList.contains('ici')) return; for (const x of $$('.oc-table [data-tb-plus][aria-expanded="true"]', H)) if (!l.contains(x)) x.click(); suivre(l, y); amener(l, l.nextElementSibling || l); };
    z.addEventListener('click', (e) => {
      if (tenue) suivreTableau(); const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('encore' in d) { enPanne = false; oublierTableau(); lancer(); }
      else if ('ocPlus' in d) toucher(b.closest('.oc-ligne'));
      else if ('suite' in d) { const g = `.oc-groupe[data-oc-g="${d.suite}"] .oc-ligne`, de = $$(g, H).length; vue.montre[+d.suite] += combien(c); montrer(true); depeches(0); const n = $$(g, H).slice(de); $('button', n[0])?.focus({ preventScroll: true }); if (!calme.matches) n.forEach(entree); }
      else if (d.tbLa) ranger(b);
      else if ('ocTri' in d) ouvrirTri(ctx);
      else if (d.ofPrendre) mettre(ctx, { plage: lirePlage(d.ofPrendre) });
      else if (d.ocMettre) { const [k, v] = d.ocMettre.split(':'); mettre(ctx, { [k]: k === 'sens' ? +v : k === 'plage' ? lirePlage(v) : v }); $('.oc-titre', H)?.focus({ preventScroll: true }); }
    });
    const large = matchMedia('(max-width:820px)'), tourner = () => { if (phase === 'vu' && !passeLa()) montrer(true); }; large.addEventListener('change', tourner); // les preuves se plient au téléphone, et se lisent à côté dès qu'il y a la place
    const lacher = vivreJournee(JR, () => o.plage, (plage, fin) => mettre(ctx, { plage }, { quoi: fin ? 'mots' : 'glisse' })), heureQuiPasse = () => { if (!document.hidden && !$('.of-frise.tire', JR) && !JR.contains(document.activeElement)) aSuivre(); }, minute = setInterval(heureQuiPasse, 6e4); document.addEventListener('visibilitychange', heureQuiPasse);
    if (vientDePartir()) lancer(); else charger(ctx.revient); if (c.vrai) lireAgenda(c).then(() => { if (!la()) return; aSuivre(); basDePage(); });
    const presse = c.vrai ? suivrePresse(z, () => { const h = P && $('.oc-puces', P); if (h && !h.contains(document.activeElement)) poser(h, puces(c)); if (phase !== 'vu' || passeLa()) return; if (occupe()) attendu = 'presse'; else montrer(true); }) : null;
    return () => { figer(); fini = true; reprise(); clearInterval(minute); document.removeEventListener('visibilitychange', heureQuiPasse); large.removeEventListener('change', tourner); presse?.(); lacher(); for (const t of T) t.fermer(); };
  },
};
