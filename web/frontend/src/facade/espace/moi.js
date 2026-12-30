// Mon espace : tout ce qui se règle, au même endroit, et toujours de la même façon.
// Sur ordinateur, les sections à gauche et une seule carte à droite. Au téléphone, une liste, puis une page par section.
// Une ligne par réglage : son nom, ce qu'il fait en ce moment, et de quoi le changer. Chacun change vraiment quelque chose ; aucun n'est là pour faire nombre.
import { $, $$, esc, poser, calme, typo } from './commun.js';
import { icone } from '../cases.js';
import { COULEURS, FOULARDS, palette, regler, garder, rangement, nb } from './compte.js';
import { gout, gouter, nordParle, butDe, semaineDe, direSemaine } from './gouts.js';
import { sortiesDe } from './depart.js';
import { sur } from './reperes.js';
import { tousLes, blocDe } from './accueil.js';
import { lignesMondes, majMondes, basculerMonde } from './vos-mondes.js';
import { NIVEAUX, BUTS, nomValable, MANQUE_NOM } from './entree.js';
import { seule } from '../adresses.js';
import { courrier } from '../donnees/avis.js';
import { MONDES, monde, actif } from '../mondes.js';
import { recommencer } from '../donnees/actes.js';
import { appeler } from '../donnees/reseau.js';
import { RYTHMES, rythmeDe } from './rythme.js';
import { CADENCE } from './strategie.js';
import { epure, brut, enSimple } from './simple.js';
import { liste, remettre } from './choisir.js';
import { TAILLES, SUR, SOUS, DEPART, PLACES, pro, surDe, allumes, sousDe } from './pro-reglages.js';
import { ouvrirTouches } from './touches.js';
import { mailDit, renvoyer, ligneAppareil, brancherAppareil, oublierAppareil } from './avis.js';
import { dejaInstalle, estIos, installationPossible, installer, surChangement } from '../../lib/installation.ts';
import { enPhrase } from '../imprevu.js';

const tel = matchMedia('(max-width:820px)'), fin = matchMedia('(pointer:fine)');

/* ---------- les petites pièces ---------- */
// sur une couleur claire, la coche s'écrit en foncé
const claire = (h) => { const [r, v, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return .299 * r + .587 * v + .114 * b > 170; };
const pastille = (nom, v, coul, oui, t, classe = '') => `<label class="teinte${claire(coul) ? ' claire' : ''}${classe}" style="--t:${coul}"><input type="radio" name="${nom}" value="${v}"${oui ? ' checked' : ''}><i>${icone('coche')}</i><span>${t}</span></label>`;
// une ligne : le nom, ce que cela fait, et la commande à droite ; « large », la commande passe dessous
const ligne = (cle, nom, corps, { dit = '', large = false } = {}) => `<div class="mo-l${large ? ' mo-large' : ''}" data-regle="${cle}"><div class="mo-m"><b id="mo-n-${cle}">${nom}</b><small id="mo-d-${cle}"${dit ? '' : ' hidden'}>${dit}</small></div><div class="mo-c">${corps}</div></div>`;
const parmi = (cle, l, v, classe = '') => `<div class="mo-seg${classe}" role="radiogroup" aria-labelledby="mo-n-${cle}" aria-describedby="mo-d-${cle}" style="--n:${l.length}">${l.map(([x, t, plus = '']) => `<label${plus}><input type="radio" name="${cle}" value="${x}"${String(v) === String(x) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
// un interrupteur : toute la ligne se touche
const bascule = (cle, nom, attr, oui, dit = '') => `<label class="mo-l mo-b" data-regle="${cle}"><span class="mo-m"><b id="mo-n-${cle}">${nom}</b><small id="mo-d-${cle}"${dit ? '' : ' hidden'}>${dit}</small></span><span class="bascule"><input type="checkbox" role="switch" ${attr}${oui ? ' checked' : ''} aria-labelledby="mo-n-${cle}" aria-describedby="mo-d-${cle}"><i></i></span></label>`;
const deroule = (cle, nom, l, v, o) => { const [, t, p = {}] = l.find(([x]) => String(x) === String(v)) || l[0]; return `<span class="mo-ch"><b>${p.court || t}</b>${icone('bas')}${liste(`name="${cle}"`, 'moi-' + cle, nom, l, v, o)}</span>`; };
const puces = (cle, nom, l, oui) => `<div class="mo-puces" role="group" aria-label="${nom}">${l.map(([x, t]) => `<label><input type="checkbox" data-${cle}="${x}"${oui.includes(x) ? ' checked' : ''}><span>${icone('coche')}${t}</span></label>`).join('')}</div>`;
const porte = (h, t, d) => `<a class="mo-l mo-a" href="${h}"><span class="mo-m"><b>${t}</b><small>${d}</small></span>${icone('fleche')}</a>`;
const geste = (cle, t, d, attr, bouton, classe = 'clair') => ligne(cle, t, `<button type="button" class="bouton ${classe} petit" ${attr}>${bouton}</button>`, { dit: d });

/* ---------- ce que chaque réglage fait, en ce moment ---------- */
const HEURES = Array.from({ length: 24 }, (_, i) => [i, `${i}\u202fh`]), MISES = [100, 250, 500, 1000], maj = (t) => t.replace(/^./, (x) => x.toUpperCase()), de = (t) => (/^[aeiouyéh]/.test(t) ? `d’${t}` : `de ${t}`);
const PAGES = [['', 'Accueil', { i: 'accueil' }], ['marches', 'Marchés', { i: 'courbe' }], ['nord', 'Nord', { i: 'boussole' }], ['apprendre', 'Apprendre', { i: 'livre' }], ['jouer', 'S’entraîner', { i: 'rejouer' }]];
// un exemple vaut mieux qu'une règle : les deux sorties que l'ordre proposerait, sur un actif à soi
const FOIS = { 1: 'autant que', 1.5: 'une fois et demie', 2: 'deux fois', 2.5: 'deux fois et demie', 3: 'trois fois' }, pc = (v) => `${nb(v, v % 1 ? (v * 10 % 1 > 1e-9 ? 2 : 1) : 0)}\u202f%`;
const vise = (c) => FOIS[butDe(c, Math.min(2, CADENCE[rythmeDe(c).bougie].but))], exemple = (c) => { const a = actif(c.positions.find((p) => !p.decouvert)?.id || c.suivis[0] || monde(c.ici).actifs[0]); try { return { ou: maj(sur(a)), ...sortiesDe(c, a.id) }; } catch { return null; } };
const nomFoulard = (c) => FOULARDS.find(([h]) => h === c.foulard)?.[1], calmeDe = (c) => ({ actif: false, debut: 22, fin: 8, ...(c.vrai ? su?.calme : c.calme) });
const DIT = {
  prenom: () => 'Nord vous appelle ainsi.',
  niveau: (c) => NIVEAUX[c.niveau][1],
  but: (c) => BUTS.find(([v]) => v === c.but)[2],
  rythme: (c) => { const r = rythmeDe(c); return brut(c) ? `${maj(r.jargon)}. Bougies ${de(r.une)}.` : r.dit; },
  lecons: (c) => { const s = semaineDe(c); return s ? direSemaine(s) : 'Quand vous voulez. Personne ne compte.'; },
  couleur: (c) => (c.couleur ? `${palette(c).nom}, partout sur le site.` : `Elle suit le marché où vous êtes. En ce moment, ${palette(c).nom.toLowerCase()}.`),
  taille: () => 'Tout le site suit, boutons compris.',
  vue: () => 'Si le vert et le rouge se ressemblent pour vous, prenez l’autre paire.',
  anim: (c, leger) => (leger ? 'Nord est dessiné. Mieux pour un petit appareil ou une petite connexion.' : 'Nord est en 3D. La version légère va plus vite sur un petit appareil.'),
  page: (c) => (gout(c, 'page') ? 'À la place de l’accueil, quand vous arrivez.' : 'Quand vous arrivez sur le site.'),
  blocs: () => 'Allumez ce qui vous sert, éteignez le reste.',
  ici: (c) => `Votre accueil s’ouvre côté ${monde(c.ici).cote}.`,
  mise: () => 'Déjà écrit quand vous préparez un ordre. Vous le changez quand vous voulez.',
  stop: (c) => { const e = !brut(c) && exemple(c); return e ? `${e.ou}, environ ${pc(e.stop)} sous votre prix d’achat.` : brut(c) ? 'Distance écrite d’avance dans l’ordre.' : 'Selon ce que l’actif fait d’ordinaire, à votre rythme.'; },
  objectif: (c) => { const e = !brut(c) && exemple(c); return e ? `${e.ou}, environ ${pc(e.but)} au-dessus : ${vise(c)} ce que vous risquez.` : brut(c) ? 'En nombre de fois le risque.' : `Vous visez ${vise(c)} ce que vous risquez.`; },
  graphe: (c) => (enSimple(c) ? 'Une ligne, facile à suivre.' : 'Une bougie par période : ouverture, plus haut, plus bas, fin.'),
  unite: (c) => (TAILLES.some(([x]) => x === c.pro?.b) ? 'La même pour tous les actifs.' : `Selon votre rythme : ${TAILLES.find(([x]) => x === (DEPART[c.rythme] || 'j'))[1]}.`),
  sur: () => 'Tracés sur le prix.',
  sous: () => `Sous le prix, ${PLACES() === 2 ? 'deux' : 'trois'} au plus.`,
  touches: () => '/ chercher, f plein écran, e expliquer, ? la liste.',
  foulard: (c) => (c.foulard ? `${nomFoulard(c) || 'Le vôtre'}, où qu’il soit.` : 'De la couleur de votre espace.'),
  nord: (c) => (!nordParle(c) ? 'Il se tait. Touchez-le, il vous répond.' : tel.matches ? 'Il commente, et vient marcher en bas de l’écran.' : 'Il commente ce que vous faites.'),
  bravo: () => 'Vos missions finies, une série de jours : un petit mot, et c’est tout.',
  calme: (c) => { const k = calmeDe(c); return k.actif ? `De ${k.debut} h à ${k.fin} h, rien ne sonne. Tout vous attend dans la cloche.` : 'La nuit, par exemple : rien ne sonne, tout vous attend dans la cloche.'; },
};

/* ---------- les sections ---------- */
const AVIS = [['prix', 'Un prix que je surveille', 'Vérifié toutes les 3 minutes.', 'Alerte de prix'], ['regle', 'Ma stratégie se déclenche', 'Je décide, Nord prévient.', 'Signal de stratégie'], ['bilan', 'Le résumé du vendredi soir', 'Ma semaine, en une minute.', 'Bilan, vendredi soir'], ['defi', 'Le défi du lundi', 'Pour s’entraîner autrement.', 'Défi, lundi']];
// l'installation : quand le navigateur la propose, ou à la main sur iPhone ; jamais si c'est déjà fait
const installable = () => !seule && !dejaInstalle() && (installationPossible() || estIos()), INSTALLE = () => (installationPossible() ? 'Une icône sur votre écran, sans rien télécharger d’autre.' : 'Sur iPhone : Partager, puis « Sur l’écran d’accueil ».');
// les heures calmes et le détail des avis vivent sur le serveur (services/notifications.py) ; dans la maquette et en visite, dans ce navigateur
let su = null;
// les félicitations (avis.js) se coupent sur cet appareil
const COUPE = 'tdb_felicitations', bravos = (v) => { try { if (v === undefined) return localStorage.getItem(COUPE) !== 'off'; localStorage.setItem(COUPE, v ? 'on' : 'off'); } catch { /* sans mémoire, on garde l'habitude */ } return true; };
const heures = (c) => { const k = calmeDe(c); return `<div class="mo-l mo-heures" data-regle="heures"${k.actif ? '' : ' hidden'}><div class="mo-m"><b>De quelle heure à quelle heure</b></div><div class="mo-c">${deroule('debut', 'Début des heures calmes', HEURES, k.debut, { en: 6 })}<span>à</span>${deroule('fin', 'Fin des heures calmes', HEURES, k.fin, { en: 6 })}</div></div>`; };
const lesBlocs = (c) => tousLes(c).map((id) => `<label class="mo-case"><span>${blocDe(c, id).nom}</span><span class="bascule"><input type="checkbox" role="switch" data-bloc-oui="${id}"${c.blocs.includes(id) ? ' checked' : ''} aria-label="${esc(blocDe(c, id).nom)}"><i></i></span></label>`).join('');
const ouvreIci = (c) => (c.mondes.length < 2 ? '' : ligne('ici', 'Celui qui s’ouvre d’abord', deroule('ici', 'Le marché qui s’ouvre d’abord', MONDES.filter((m) => c.mondes.includes(m.id)).map((m) => [m.id, m.nom, { i: m.id, court: m.court }]), c.ici), { dit: DIT.ici(c) }));
const L = {
  prenom: (c) => ligne('prenom', 'Prénom', `<span class="mo-v" data-nom>${esc(c.pseudo)}</span><button type="button" class="bouton clair petit" data-renommer>Changer</button>`, { dit: DIT.prenom() }),
  niveau: (c) => ligne('niveau', 'Votre profil', parmi('niveau', NIVEAUX.map(([t], i) => [i, t]), c.niveau), { dit: DIT.niveau(c) }),
  but: (c) => ligne('but', 'Ce qui vous amène', parmi('but', [['comprendre', 'Apprendre'], ['tester', 'Tester'], ['suivre', 'Suivre']], c.but), { dit: DIT.but(c) }),
  rythme: (c) => ligne('rythme', 'Votre rythme', parmi('rythme', RYTHMES.map((x) => [x.id, x.court]), rythmeDe(c).id), { dit: DIT.rythme(c) }),
  lecons: (c) => ligne('lecons', 'Vos leçons, par semaine', parmi('lecons', [[0, 'Libre'], [1, '1'], [3, '3'], [5, '5']], gout(c, 'lecons')), { dit: DIT.lecons(c) }),
  couleur: (c) => ligne('couleur', 'Votre couleur', `<div class="mo-teintes">${pastille('couleur', '', monde(c.ici).couleur, !c.couleur, 'Comme le marché', ' auto')}${COULEURS.map((x) => pastille('couleur', x.id, x.fond[0], c.couleur === x.id, x.nom)).join('')}</div>`, { dit: DIT.couleur(c), large: true }),
  taille: (c) => ligne('taille', 'Taille du texte', parmi('taille', [[100, 'Normale'], [115, 'Grande'], [130, 'Très grande']], c.taille || 100, ' mo-lettres'), { dit: DIT.taille() }),
  vue: (c) => ligne('vue', 'Hausse et baisse', parmi('vue', [['', 'Vert et rouge', ' class="v1"'], ['adaptee', 'Bleu et orange', ' class="v2"']].map(([v, t, k]) => [v, `<span class="invisible">${t}</span><i class="h" aria-hidden="true">+2,40\u202f%</i><i class="b" aria-hidden="true">−1,85\u202f%</i>`, k]), c.vue || '', ' mo-essais'), { dit: DIT.vue() }),
  anim: (c) => ligne('anim', 'Animations', parmi('anim', [['', 'Complètes'], ['1', 'Légères']], 'x'), { dit: DIT.anim(c, false) }),
  foulard: (c) => ligne('foulard', 'Son foulard', `<div class="mo-teintes">${pastille('foulard', '', palette(c).couleur, !c.foulard, 'Comme votre espace', ' auto')}${FOULARDS.map(([h, t]) => pastille('foulard', h, h, c.foulard === h, t)).join('')}</div>${brut(c) ? '<i class="photo mo-photo" data-humeur="joie" aria-hidden="true"></i>' : ''}`, { dit: DIT.foulard(c), large: true }),
  nord: (c) => (brut(c) && !tel.matches ? '' : ligne('nord', 'Il vous parle', parmi('nord', [['parle', 'De lui-même'], ['calme', 'Si je l’appelle']], nordParle(c) ? 'parle' : 'calme'), { dit: DIT.nord(c) })),
  bravo: (c) => (c.vrai && !brut(c) ? bascule('bravo', 'Il me félicite', 'name="bravo"', bravos(), DIT.bravo()) : ''),
  mondes: (c) => `<div class="mo-l mo-large mo-mondes" data-regle="mondes"><ul class="mes-mondes">${lignesMondes(c, false)}</ul></div>`,
  ici: ouvreIci,
  page: (c) => ligne('page', 'La page qui s’ouvre', deroule('page', 'La page qui s’ouvre', PAGES, gout(c, 'page')), { dit: DIT.page(c) }),
  blocs: (c) => ligne('blocs', 'Ce que vous y voyez', `<div class="mo-cases">${lesBlocs(c)}</div>`, { dit: DIT.blocs(), large: true }),
  ranger: (c) => ligne('ranger', 'L’ordre des blocs', `<button type="button" class="bouton clair petit" data-origine${c.blocs.join() === rangement(c).join() ? ' hidden' : ''}>Comme au départ</button><button type="button" class="bouton clair petit" data-vers="accueil/ranger">Les ranger</button>`, { dit: 'Sur l’accueil, vous les déplacez comme vous voulez.' }),
  mise: (c) => ligne('mise', brut(c) ? 'Montant' : 'Montant proposé', parmi('mise', MISES.map((v) => [v, `${nb(v, 0)}\u202f€`]), gout(c, 'mise')), { dit: DIT.mise() }),
  stop: (c) => ligne('stop', brut(c) ? 'Stop' : epure(c) ? 'La sortie, si vous avez tort' : 'Stop proposé', parmi('stop', brut(c) ? [[1, '1 ATR'], [2, '2 ATR'], [3, '3 ATR']] : [[1, 'Serré'], [2, 'Normal'], [3, 'Large']], gout(c, 'stop')), { dit: DIT.stop(c) }),
  objectif: (c) => ligne('objectif', brut(c) ? 'Objectif' : epure(c) ? 'La sortie, si vous avez raison' : 'Objectif proposé', parmi('objectif', brut(c) ? [[1, '1 R'], [2, '2 R'], [3, '3 R']] : [[1, 'Proche'], [2, 'Normal'], [3, 'Loin']], gout(c, 'but')), { dit: DIT.objectif(c) }),
  graphe: (c) => (epure(c) || brut(c) ? '' : ligne('graphe', 'Le prix, dessiné en', parmi('graphe', [['simple', 'Courbe'], ['bougies', 'Bougies']], enSimple(c) ? 'simple' : 'bougies'), { dit: DIT.graphe(c) })),
  unite: (c) => (brut(c) ? ligne('unite', 'Unité de temps', deroule('unite', 'Unité de temps', [['', 'Selon mon rythme', { court: 'Selon mon rythme' }], ...TAILLES.map(([x, t, , d]) => [x, t, { d }])], TAILLES.some(([x]) => x === c.pro?.b) ? c.pro.b : ''), { dit: DIT.unite(c) }) : ''),
  sur: (c) => (brut(c) ? ligne('sur', 'Repères', puces('sur-oui', 'Repères', SUR, surDe(c)), { dit: DIT.sur(), large: true }) : ''),
  sous: (c) => (brut(c) ? ligne('sous', 'Panneaux', puces('sous-oui', 'Panneaux', SOUS, sousDe(c)), { dit: DIT.sous(), large: true }) : ''),
  touches: (c) => (brut(c) && fin.matches ? bascule('touches', 'Raccourcis d’une touche', 'name="touches"', c.pro?.touches !== false, DIT.touches()) : ''),
  frais: (c) => (c.vrai && !epure(c) ? porte('/settings?section=trading', 'Courtier et frais', 'Les frais comptés à chaque ordre, et le levier de départ.') : ''),
  avis: (c) => AVIS.map(([k, t, d, sec]) => bascule('avis-' + k, brut(c) ? sec : t, `data-avis="${k}"`, c.avis[k], brut(c) ? '' : d)).join(''),
  appareil: (c) => (c.vrai ? `<ul class="avis mo-appareil">${ligneAppareil()}</ul>` : ''),
  calme: (c) => bascule('calme', 'Heures calmes', `name="calme"${c.vrai && !su ? ' disabled' : ''}`, calmeDe(c).actif, DIT.calme(c)) + heures(c),
  detail: (c) => (c.vrai && !epure(c) ? porte('/settings?section=notifications', 'Avis par avis', 'Ce qui sonne, ce qui attend dans la cloche, et sur quel appareil.') : ''),
  // le vrai compte
  mail: (c) => ligne('mail', 'Adresse e\u2060-\u2060mail', `<span class="c-mail">${mailDit(c)}</span>${c.verifie ? '' : '<button type="button" class="bouton clair petit c-renvoi" data-renvoyer>Renvoyer l’e-mail</button>'}`, { dit: c.verifie ? '' : 'C’est là qu’arrive le lien si vous oubliez votre mot de passe. Vérifiez qu’elle est juste.' }),
  portes: (c) => porte('/settings', 'Mot de passe et données', 'Changer, exporter, supprimer.') + (c.admin ? porte('/admin', 'Administration', 'Les comptes, les messages, le site.') : ''),
  ailleurs: () => `<h3>Aussi pour vous</h3>${porte('/journal', 'Mon journal', 'Mes achats, mes ventes, mes phrases.')}${porte('/community', 'La communauté', 'Lire et répondre aux autres.')}${porte('/portfolio', 'Mes placements hors du site', 'Les noter, les suivre au même endroit.')}${installable() ? geste('installer', 'Installer l’application', INSTALLE(), 'data-installer', 'Installer') : ''}`,
  visite: () => geste('visite', 'La visite', 'Nord vous remontre tout, en une minute.', 'data-vers="accueil/visite"', 'Refaire la visite'),
  zero: (c) => (c.vrai ? geste('zero', 'L’argent fictif', 'Vos achats ne s’affichent plus. Vos leçons, vos stratégies et vos réglages restent.', 'data-repartir', 'Repartir de 10\u202f000 €') : geste('zero', 'Tout effacer', 'Compte, achats, leçons : on repart de la première question.', 'data-zero', 'Recommencer à zéro')),
  partir: (c) => (c.vrai ? geste('partir', 'Votre session', 'Tout reste au chaud jusqu’à votre retour.', 'data-deconnecter', 'Se déconnecter', 'encre') : (seule ? '' : geste('inscription', 'Votre vrai compte', 'Ce que vous faites ici est un essai. Là-bas, tout se garde.', 'data-vers="inscription"', 'Créer mon compte', 'encre')) + geste('sortie', 'La présentation', 'La première page du site.', 'data-quitter', 'Y retourner')),
};
const court = (c) => { const n = nomFoulard(c); return n ? `Foulard ${n.toLowerCase()}` : 'Foulard assorti'; };
const SECTIONS = [
  { id: 'vous', i: 'profil', nom: () => 'Vous', bref: (c) => `${esc(c.pseudo)}, ${NIVEAUX[c.niveau][0].replace(/^J/, 'j')}`, mot: 'Dites-moi tout,\nje m’adapte.', l: ['prenom', 'niveau', 'but', 'rythme', 'lecons'] },
  { id: 'affichage', i: 'oeil', nom: () => 'Affichage', bref: (c) => `${palette(c).nom}, texte ${{ 115: 'grand', 130: 'très grand' }[c.taille] || 'normal'}`, mot: 'Vous voyez bien ?\nSinon, on agrandit.', l: ['couleur', 'taille', 'vue', 'anim'] },
  { id: 'nord', i: 'boussole', nom: () => 'Nord', bref: (c) => `${court(c)}${gout(c, 'nord') === 'calme' ? ', discret' : ''}`, mot: 'Ça me va bien ?', l: ['foulard', 'nord', 'bravo'] },
  { id: 'marches', i: 'monde', nom: () => 'Marchés', bref: (c) => MONDES.filter((m) => c.mondes.includes(m.id)).map((m) => m.court).join(', '), mot: 'Un marché de plus,\net tout le site suit.', l: ['mondes', 'ici'] },
  { id: 'accueil', i: 'accueil', nom: () => 'Accueil', bref: (c) => { const n = tousLes(c).filter((x) => c.blocs.includes(x)).length; return `${n} bloc${n > 1 ? 's' : ''}${gout(c, 'page') ? `, ouvre sur ${PAGES.find(([v]) => v === gout(c, 'page'))[1]}` : ''}`; }, mot: 'Vous choisissez,\nje range.', l: ['page', 'blocs', 'ranger'], plus: true },
  { id: 'achats', i: 'bougies', nom: (c) => (brut(c) ? 'Ordres et graphique' : epure(c) ? 'Achats' : 'Achats et graphique'), bref: (c) => `${nb(gout(c, 'mise'), 0)} € proposés`, mot: 'Je propose,\nvous décidez.', l: ['mise', 'stop', 'objectif', 'graphe', 'unite', 'sur', 'sous', 'touches', 'frais'], plus: true },
  { id: 'avis', i: 'cloche', nom: () => 'Avis', bref: (c) => { const n = AVIS.filter(([k]) => c.avis[k]).length; return n ? `${n} allumé${n > 1 ? 's' : ''} sur ${AVIS.length}` : 'Tout est coupé'; }, mot: 'Je préviens,\nje ne harcèle pas.', l: ['avis', 'appareil', 'calme', 'detail'] },
  { id: 'compte', i: 'cadenas', nom: (c) => (c.vrai ? 'Compte' : seule ? 'Cette maquette' : 'Cette visite'), bref: (c) => (c.vrai ? esc(c.email) : 'Un compte d’exemple'), mot: 'Je garde tout\nau chaud.', l: ['mail', 'portes', 'ailleurs', 'visite', 'zero', 'partir'] },
];
const section = (id) => SECTIONS.find((s) => s.id === id), AUTRES = new Set(['mail', 'portes', 'ailleurs']); // ce qui n'existe qu'avec un vrai compte
const carte = (c, s) => `<section class="carte mo-carte" data-section="${s.id}" aria-label="${s.nom(c)}">${tel.matches ? '' : `<h2>${s.nom(c)}</h2>`}${s.id === 'compte' && !c.vrai ? `<p class="mo-dit">${seule ? 'Vos choix restent dans ce navigateur, et nulle part ailleurs.' : 'Ce compte et ces prix sont des exemples. Vos essais restent dans ce navigateur.'}</p>` : ''}${s.l.filter((k) => c.vrai || !AUTRES.has(k)).map((k) => L[k](c)).join('')}</section>`;
const cote = (c, ici) => {
  const une = (s) => `<li><button type="button" data-moi="${s.id}"${s.id === ici ? ' aria-current="true"' : ''}><i>${icone(s.i)}</i><span><b>${s.nom(c)}</b><small>${s.bref(c)}</small></span>${icone('fleche')}</button></li>`, sobre = epure(c), l = SECTIONS.filter((s) => !sobre || !s.plus), plus = sobre ? SECTIONS.filter((s) => s.plus) : [];
  return `<div class="mo-cote"><nav class="mo-nav" aria-label="Vos réglages"><ul>${l.map(une).join('')}</ul>${plus.length ? `<details${plus.some((s) => s.id === ici) ? ' open' : ''}><summary><i>${icone('plus')}</i><span>Plus de réglages</span>${icone('bas')}</summary><ul>${plus.map(une).join('')}</ul></details>` : ''}</nav>${c.vrai ? `<button type="button" class="mo-equipe" data-vers="equipe"><i>${icone('bulle')}</i><span><b>${c.nonLus ? 'Lire la réponse de l’équipe' : 'Écrire à l’équipe'}</b><small>Une vraie personne vous répond.</small></span>${c.nonLus ? `<em>${c.nonLus}</em>` : ''}</button>` : ''}</div>`;
};

/* ---------- les adresses ---------- */
// « moi/affichage » : la section ; « moi/affichage/taille » : la section, et la ligne à montrer. Les adresses d'avant, plus courtes, mènent au même endroit.
const AVANT = { texte: ['affichage', 'taille'], chiffres: ['affichage', 'vue'], animations: ['affichage', 'anim'], couleur: ['affichage', 'couleur'], prenom: ['vous', 'prenom'], niveau: ['vous', 'niveau'], but: ['vous', 'but'], rythme: ['vous', 'rythme'], lecons: ['vous', 'lecons'], foulard: ['nord', 'foulard'], mondes: ['marches', 'mondes'], zero: ['compte', 'zero'] };
const laSection = (c, ou) => section(ou) || (tel.matches ? null : SECTIONS[0]);

export const moi = {
  titre: (c, ou) => (section(ou) ? `${section(ou).nom(c)}, Mon espace` : 'Mon espace'),
  lire: ([ou, quoi]) => (AVANT[ou] ? AVANT[ou] : section(ou) ? (quoi ? [ou, quoi] : [ou]) : []),
  explique: (c, ou) => (laSection(c, ou)?.mot || 'Touchez une ligne.\nJe vous ouvre.'),
  autour: (c, ou) => (section(ou) ? [['.mo-carte', section(ou).mot]] : [['.mo-nav li', 'Touchez une ligne.\nJe vous ouvre.']]),
  bande(c, ou) {
    const s = tel.matches && section(ou), sec = brut(c), nord = (mot) => (sec ? '' : `<div class="debout"><p class="mot-nord">${typo(mot)}</p><i class="place-nord" data-ry="-.16"></i></div>`);
    if (s) return `<div class="m-mots"><button type="button" class="t-retour" data-liste>${icone('retour')}<span>Mon espace</span></button><h1 tabindex="-1">${s.nom(c)}</h1></div>${nord(s.mot)}`;
    return `<div class="m-mots"><h1 tabindex="-1">${sec ? 'Mon espace' : `C’est chez\u00a0vous, <span data-nom>${esc(c.pseudo)}</span>.`}</h1>${sec ? '' : '<p class="sous">Réglez votre espace comme vous aimez. Rien n’est définitif.</p>'}</div>${nord('Ça me va bien ?')}`;
  },
  feuille(c, ou) { c.avis ||= { prix: true, regle: true, bilan: true, defi: false }; const s = laSection(c, ou); return `<div class="mo">${tel.matches && s ? '' : cote(c, s?.id)}${s ? `<div class="mo-corps">${carte(c, s)}</div>` : ''}</div>`; },
  monter(z, ctx) { $('[data-liste]', z)?.addEventListener('click', () => ctx.aller('moi', { sens: -1 })); },
  // on y va, et l'on montre la ligne dont on vous parle
  geste(ctx, ou, quoi) {
    if (quoi === 'prenom') { $('.fe-moi:not(.part) [data-renommer]', ctx.racine)?.click(); return; }
    const l = $(`.fe-moi:not(.part) [data-regle="${CSS.escape(quoi || '')}"]`, ctx.racine) || (quoi ? null : $('.fe-moi:not(.part) .mo-carte .mo-l', ctx.racine)), b = l && ($('input:checked', l) || $('input:not(:disabled),button,a', l) || l); if (!b) return;
    const r = l.getBoundingClientRect(); if (r.top < 84 || r.bottom > innerHeight - 96) scrollTo({ top: scrollY + r.top - 110, behavior: calme.matches ? 'auto' : 'smooth' }); b.focus({ preventScroll: true }); if (!quoi) return; l.classList.remove('brille'); void l.offsetWidth; l.classList.add('brille'); setTimeout(() => l.classList.remove('brille'), 2800);
  },
  monterFeuille(f, ctx, ou, quoi) {
    const c = ctx.c, corps = $('.mo-corps', f), menage = []; let ici = laSection(c, ou)?.id;
    if (c.vrai && c.nonLus && !courrier.fils) courrier.relire().catch(() => {});
    // le navigateur propose l'installation quand il veut
    menage.push(surChangement(() => { if (f.isConnected && c.vrai && ici === 'compte' && installable() !== !!$('[data-installer]', f) && !$('dialog[open]')) ctx.rafraichir(); }));
    // un téléphone que l'on tourne, une fenêtre que l'on élargit : la liste et la carte se remettent côte à côte
    const largeur = () => { if (f.isConnected) ctx.rafraichir(); }; tel.addEventListener('change', largeur); menage.push(() => tel.removeEventListener('change', largeur));
    // la 3D arrive après l'écran : le réglage la suit
    const page = document.documentElement, anim = () => { const leger = ctx.animations.legeres; for (const x of $$('[name="anim"]', f)) x.checked = !!x.value === leger; redire('anim', leger); }; page.addEventListener('animations', anim); menage.push(() => page.removeEventListener('animations', anim));
    /** Ce que fait le réglage se relit dès qu'il change. */
    const redire = (cle, ...plus) => { const d = $(`#mo-d-${cle}`, f), t = d && DIT[cle] ? typo(DIT[cle](c, ...plus)) : ''; if (!t || d.textContent === t) return ''; poser(d, t); return t; };
    const vivre = () => { ctx.garnir(corps); if (ici === 'affichage') anim(); if (ici === 'avis') { brancherAppareil(corps, ctx); calmer(); } };
    if (corps) vivre();
    if (quoi) { const t = setTimeout(() => f.isConnected && moi.geste(ctx, ici, quoi), calme.matches ? 0 : 560); menage.push(() => clearTimeout(t)); }

    /* --- changer de section, sans changer de page --- */
    function montrer(id) {
      const s = section(id); if (tel.matches || !corps) { ctx.aller('moi/' + id, { sens: 1 }); return; } if (id === ici && ou) return; ici = ou = id; ctx.situer('moi/' + id);
      for (const b of $$('[data-moi]', f)) if (b.dataset.moi === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
      poser(corps, carte(c, s)); vivre(); document.title = `${typo(moi.titre(c, id))}, CaptenTDB`; ctx.annoncer(s.nom(c)); ctx.mot(s.mot); const y = corps.getBoundingClientRect().top; if (y < 80) scrollTo({ top: scrollY + y - 100, behavior: 'instant' });
      if (!calme.matches) corps.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
    // l'écran se refait autour du réglage que l'on vient de toucher
    const refaire = (s) => { ctx.rafraichir(); const x = $(s, $('.fe-moi:not(.part)', ctx.racine)); if (!x) return; x.focus({ preventScroll: true }); const r = x.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 100) x.scrollIntoView({ block: 'center' }); };
    const garder_ = (cle, ...plus) => { ctx.garder(); const t = redire(cle, ...plus); if (t) ctx.annoncer(t); brefs(); }, brefs = () => { for (const b of $$('[data-moi]', f)) { const s = section(b.dataset.moi); poser($('small', b), s.bref(c)); } };
    const remplacer = (cle) => { const l = $(`[data-regle="${cle}"]`, f), h = L[cle](c), n = document.createElement('div'); if (!l && !h) return; poser(n, h); const x = n.firstElementChild; if (!l) $('.mo-mondes', f)?.after(x); else if (x) l.replaceWith(x); else l.remove(); };

    /* --- les heures calmes --- */
    async function calmer() { if (!c.vrai || su) return; try { su = await appeler('/api/notifications/preferences'); } catch { const d = $('#mo-d-calme', f); if (d) poser(d, 'Vos heures ne sont pas arrivées. Revenez dans un instant.'); return; } if (f.isConnected && ici === 'avis') poserCalme(); }
    const poserCalme = () => { const i = $('[name="calme"]', f), k = calmeDe(c), h = $('.mo-heures', f); if (!i) return; i.disabled = false; i.checked = k.actif; h.hidden = !k.actif; for (const n of ['debut', 'fin']) remettre($(`[name="${n}"]`, h), String(k[n])); redire('calme'); };
    async function reglerCalme(neuf) {
      const avant = calmeDe(c), k = { ...avant, ...neuf }; if (k.debut === k.fin) { ctx.dire('Il faut deux heures différentes.'); poserCalme(); return; } if (!c.vrai) { c.calme = k; ctx.garder(); poserCalme(); return; }
      su = { ...su, calme: k }; poserCalme(); // les quatre avis d'ici ont pu changer entre-temps : on relit le détail avant de tout renvoyer
      try { const p = await appeler('/api/notifications/preferences'); su = await appeler('/api/notifications/preferences', { methode: 'PUT', corps: { categories: Object.fromEntries(p.categories.map((x) => [x.id, { site: x.site, appareil: x.appareil }])), calme: k } }); } catch (e) { su = { ...su, calme: avant }; ctx.dire(enPhrase(e)); } if (f.isConnected) poserCalme();
    }

    /* --- chaque réglage, et ce qu'il change --- */
    const FAIRE = {
      niveau(v) { regler(c, { niveau: +v }); ctx.garder(); refaire(`[name="niveau"][value="${c.niveau}"]`); ctx.dire(['L’essentiel, sans jargon. Tout le site vient de changer.', 'Les vrais mots, avec leur explication. Tout le site vient de changer.', 'Des chiffres, peu de phrases. Tout le site vient de changer.'][c.niveau]); ctx.mot(['On ira doucement.', 'Parfait, on accélère.', 'Oh ! Un habitué.'][c.niveau]); ctx.humeur(['doux', 'fier', 'surprise'][c.niveau]); },
      but(v) { const avant = [c.but, [...c.blocs]]; regler(c, { but: v }); garder_('but'); ctx.dire(c.blocs.join() === avant[1].join() ? 'C’est noté. Votre accueil reste rangé comme vous l’aviez fait.' : 'Votre accueil s’est rangé autour de ça.', ['Annuler', () => { [c.but, c.blocs] = avant; ctx.garder(); const x = $(`.fe-moi:not(.part) [name="but"][value="${c.but}"]`, ctx.racine); if (x) { x.checked = true; redire('but'); } }]); },
      rythme(v) { const r = RYTHMES.find((y) => y.id === v); c.rythme = r.id; garder_('rythme'); ctx.humeur(r.humeur, 1, 1.6); ctx.mot(r.mot); },
      lecons(v) { gouter(c, 'lecons', +v); garder_('lecons'); ctx.humeur(+v ? 'fier' : 'doux', 1, 1.6); ctx.mot(+v ? 'À votre pas.\nJe compte avec vous.' : 'Sans compter.\nÇa me va aussi.'); },
      couleur(v, i) { c.couleur = v || null; ctx.garder(); ctx.teindre(monde(c.ici), i.closest('label')); assortir(); garder_('couleur'); ctx.humeur('joie'); ctx.mot('J’aime bien.'); },
      taille(v, i) { c.taille = +v; garder_('taille'); ctx.voir(); ctx.humeur('fier', 1, 1.4); ctx.mot(c.taille > 100 ? 'Plus facile\nà lire ?' : 'Retour à\nla normale.'); const r = i.closest('.mo-l').getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 100) i.closest('.mo-l').scrollIntoView({ block: 'center' }); },
      vue(v) { c.vue = v; ctx.garder(); ctx.voir(); ctx.humeur('fier', 1, 1.6); },
      anim(v) { const leger = !!v, l = $('[data-regle="anim"]', f); if (leger === ctx.animations.legeres || l.hasAttribute('aria-busy')) { anim(); return; } l.setAttribute('aria-busy', 'true'); ctx.animations.mettre(leger).then((oui) => { l.removeAttribute('aria-busy'); if (!f.isConnected) return; anim(); ctx.humeur(oui ? 'fier' : 'doux'); ctx.dire(!oui ? 'Cet appareil n’affiche que la version légère.' : leger ? 'Voilà, je me fais tout léger.' : 'Me revoilà en 3D.'); }); },
      foulard(v) { c.foulard = v || null; garder_('foulard'); ctx.foulard(); ctx.humeur('fier'); ctx.mot('Tout de suite,\non se sent mieux.'); },
      nord(v) { const parle = v === 'parle'; gouter(c, 'nord', parle === !brut(c) ? '' : v); garder_('nord'); ctx.humeur(parle ? 'joie' : 'doux', 1, 1.6); ctx.dire(parle ? 'Avec plaisir. J’en dirai un mot quand il le faut.' : 'Entendu. Touchez-moi quand vous voulez.'); },
      ici(v, i) { ctx.changerMonde(v, i.closest('.mo-ch')); majMondes($('.mes-mondes', f), c); garder_('ici'); ctx.mot(monde(c.ici).mot); },
      page(v) { gouter(c, 'page', v); garder_('page'); ctx.humeur('fier', 1, 1.4); ctx.mot(v ? `${PAGES.find(([x]) => x === v)[1]} d’abord.\nC’est noté.` : 'Par la grande porte.'); },
      mise(v) { gouter(c, 'mise', +v); garder_('mise'); },
      stop(v) { gouter(c, 'stop', +v); garder_('stop'); ctx.mot(['Tout près.\nIl sautera plus souvent.', 'La distance habituelle.', 'Plus d’air.\nOn risque plus, aussi.'][v - 1]); },
      objectif(v) { gouter(c, 'but', +v); garder_('objectif'); ctx.mot(['Tout près :\ntouché plus souvent,\nmais pour peu.', 'La distance habituelle.', 'Plus loin.\nIl faudra être patient.'][v - 1]); },
      graphe(v) { c.graphe = v; garder_('graphe'); },
      unite(v) { if (v) pro(c).b = v; else delete pro(c).b; garder_('unite'); },
      touches(v, i) { pro(c).touches = i.checked; ctx.garder(); if (i.checked) ctx.dire('Raccourcis allumés.', ['Voir la liste', () => ouvrirTouches(ctx)]); },
      bravo(v, i) { bravos(i.checked); ctx.humeur(i.checked ? 'joie' : 'doux', 1, 1.4); },
      calme(v, i) { reglerCalme({ actif: i.checked }); },
      debut(v) { reglerCalme({ debut: +v }); },
      fin(v) { reglerCalme({ fin: +v }); },
    };
    // la première pastille suit le marché où l'on est ; celle du foulard, la couleur de l'espace
    const assortir = () => { for (const [n, coul, v] of [['couleur', monde(c.ici).couleur, c.couleur || ''], ['foulard', palette(c).couleur, c.foulard || '']]) for (const x of $$(`[name="${n}"]`, f)) { x.checked = x.value === v; if (!x.value) x.closest('label').style.setProperty('--t', coul); } };
    const places = {}; // un bloc éteint puis rallumé retrouve sa place
    f.addEventListener('change', (e) => {
      const i = e.target, d = i.dataset;
      if (d.mondeOui) { basculerMonde(ctx, d.mondeOui, i.checked, i.closest('label')); majMondes($('.mes-mondes', f), c); remplacer('ici'); brefs(); }
      else if (d.avis) { c.avis[d.avis] = i.checked; ctx.garder(); brefs(); }
      else if (d.blocOui) { const id = d.blocOui, k = c.blocs.indexOf(id); if (i.checked && k < 0) c.blocs.splice(places[id] ?? c.blocs.length, 0, id); else if (!i.checked && k >= 0) { places[id] = k; c.blocs.splice(k, 1); } ctx.garder(); brefs(); $('[data-origine]', f).hidden = c.blocs.join() === rangement(c).join(); }
      else if (d.surOui) { const l = surDe(c).filter((k) => k !== d.surOui); pro(c).sur = i.checked ? [...l, d.surOui] : l; ctx.garder(); }
      else if (d.sousOui) { const l = allumes(c).filter((k) => k !== d.sousOui); if (i.checked) { if (l.length >= PLACES()) { const x = l.shift(); $(`[data-sous-oui="${x}"]`, f).checked = false; ctx.dire(`${PLACES() === 2 ? 'Deux' : 'Trois'} panneaux au plus : ${SOUS.find(([k]) => k === x)[1]} laisse sa place.`); } l.push(d.sousOui); } pro(c).sous = l; ctx.garder(); }
      else if (Object.hasOwn(FAIRE, i.name)) FAIRE[i.name](i.value, i);
    });
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
      if (x.moi) montrer(x.moi);
      else if ('renommer' in x) renommer(ctx, brefs);
      else if ('origine' in x) { const avant = [c.blocs, c.larges]; c.blocs = rangement(c); c.larges = {}; ctx.garder(); remplacer('blocs'); brefs(); b.hidden = true; $('[data-vers="accueil/ranger"]', f).focus({ preventScroll: true }); ctx.dire('Votre accueil est rangé comme au premier jour.', ['Annuler', () => { [c.blocs, c.larges] = avant; ctx.garder(); if (f.isConnected && ici === 'accueil') { remplacer('blocs'); b.hidden = false; brefs(); } }]); }
      else if ('deconnecter' in x) { b.setAttribute('aria-busy', 'true'); ctx.humeur('salue'); oublierAppareil().then(() => ctx.deconnecter(b)); }
      else if ('installer' in x) { if (!installationPossible()) { ctx.dire('Touchez Partager, puis « Sur l’écran d’accueil ».'); return; } installer().then((r) => { if (r !== 'accepted') return; if (f.isConnected) ctx.rafraichir(); ctx.dire('CaptenTDB est installé sur cet appareil.'); }, () => {}); }
      else if ('repartir' in x) repartir(ctx);
      else if ('renvoyer' in x) renvoyer(ctx, b);
      else if ('zero' in x) effacer(ctx);
    });
    return () => { for (const m of menage) m?.(); };
  },
};
// tout effacer ne se fait pas d'un doigt qui glisse : on demande
function effacer(ctx) {
  ctx.tiroir(`<h2 tabindex="-1">Tout effacer ?</h2><p>Votre compte, vos achats fictifs, vos stratégies et vos leçons lues disparaissent de ce navigateur. On ne pourra pas les retrouver.</p><div class="f-gestes"><button type="button" class="bouton encre" data-oui>Tout effacer</button><button type="button" class="bouton clair" data-fermer>Garder mon compte</button></div>`, { monter(d, clore) { $('[data-oui]', d).addEventListener('click', () => { clore('oui'); }); }, fermeture(r) { if (r === 'oui') ctx.effacer(); } });
}
// chez soi, seul l'argent fictif repart de zéro : les leçons, les stratégies et les réglages restent
function repartir(ctx) {
  ctx.tiroir(`<h2 tabindex="-1">Repartir de 10\u202f000 € ?</h2><p>Vos achats en cours et vos ventes passées ne s’afficheront plus. Vos leçons, vos stratégies et vos réglages restent.</p><p class="erreur" role="alert" hidden></p><div class="f-gestes"><button type="button" class="bouton encre" data-oui>Repartir de zéro</button><button type="button" class="bouton clair" data-fermer>Garder mes achats</button></div>`, { monter(d, clore) { const b = $('[data-oui]', d), e = $('.erreur', d); b.addEventListener('click', async () => { if (b.hasAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true'); e.hidden = true; const r = await recommencer(ctx.c); b.removeAttribute('aria-busy'); if (!r.ok) { e.textContent = typo(r.motif); e.hidden = false; return; } clore(); ctx.humeur('joie'); ctx.dire('C’est fait. 10 000 € fictifs vous attendent.'); }); } });
}
function renommer(ctx, suite) {
  const c = ctx.c; ctx.tiroir(`<h2 tabindex="-1">Comment vous appelle-t-on ?</h2><form class="f-nom" novalidate><label class="champ" for="m-nom"><span>Prénom ou pseudo</span><input id="m-nom" value="${esc(c.pseudo)}" maxlength="18" autocomplete="${ctx.c.vrai ? 'given-name' : 'off'}" autocapitalize="words" spellcheck="false" enterkeyhint="done" data-debut></label><p class="erreur" role="alert" hidden></p><button type="submit" class="bouton plein-large">C’est moi</button></form>`, { monter(d, clore) {
    const i = $('#m-nom', d), e = $('.erreur', d); i.select(); i.addEventListener('input', () => { e.hidden = true; });
    $('form', d).addEventListener('submit', (v) => { v.preventDefault(); const t = i.value.trim(); if (!nomValable(t)) { e.textContent = typo(MANQUE_NOM); e.hidden = false; i.focus(); return; } c.pseudo = t; garder(c); for (const x of $$('.ecran-bande:not(.part) [data-nom],.fe-moi:not(.part) [data-nom]', ctx.racine)) x.textContent = t; $('.avatar', ctx.racine).textContent = t.charAt(0).toUpperCase(); suite?.(); clore(); ctx.humeur('salue'); ctx.mot([...t].length > 11 ? 'Enchanté !' : `Enchanté,\n${t} !`); });
  } });
}
