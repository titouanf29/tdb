// Chercher une occasion de s'entraîner. On complète une phrase (une durée, un marché, un sens), ou l'on tape une envie, un nom, une nouvelle lue dans la presse.
// Nord montre ce qui sort de l'ordinaire, avec ce qu'il faut savoir avant ; la personne choisit, et s'entraîne avec de l'argent fictif. Le tri est dans occasions-tri.js, les phrases dans occasions-dit.js : ici, l'écran.
import { $, $$, attendre, calme, citer, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, varDe } from '../mondes.js';
import { lireBougies } from '../donnees/cours.js';
import { actif, monde, nb, teint } from './compte.js';
import { bougies, frais, manque, origine, recue, taxe } from './moteur.js';
import { ouverture } from './heures.js';
import { bas, seanceDite } from './reperes.js';
import { rythmeDe } from './rythme.js';
import { epure, brut } from './simple.js';
import { duJour, meilleurs, penche, surActif } from './journal.js';
import { lirePresse, presseAttendue, suivrePresse } from '../donnees/presse.js';
import { MARCHES, actifsLus, deQuand, enRetard, etatDuTableau, jourIci, lireTableau, oublierTableau, prixIci, seanceDe, tousLesActifs } from '../donnees/tableau.js';
import { scoreIci } from '../donnees/signes.js';
import { ligneScore, piedScore, tour } from './score.js';
import { COLONNES, SCORE, lignesDe, optsActifs, suiteDe } from './tous.js';
import { table, monterTable } from './table.js';
import { enCouleur } from './poste.js';
import { liste, remettre } from './choisir.js';
import { agendaDe, heureDite, jourDit, lireAgenda, unParNom } from './agenda.js';
import { pageDuSite } from '../adresses.js';
import { DUREES, chercher, dOrdinaire, mouvement, peser } from './occasions-tri.js';
import { AVERTIR, DUREE, MESURE, OU, SENS, VAUT, aSavoir, comprendre, direChoix, direFait, direMesure, direNouvelle, pointsDe } from './occasions-dit.js';

/* ---------- ce qui est demandé : trois mots dans l'adresse, et ce que l'on a tapé. On le retrouve en revenant ---------- */
const COTE = { hausse: 1, baisse: -1 }, grand = (t) => t.charAt(0).toUpperCase() + t.slice(1);
let o = null, tape = null, montre = 0; // la phrase d'en haut ; { texte, r, ids, vu } ; combien de cartes
const dureeDe = (c) => ({ minutes: 'jour', jour: 'jour', semaines: 'semaine', annees: 'mois' })[rythmeDe(c).id];
/** L'adresse de cet écran : « occasions/jour/usa/hausse ». */
export const versOccasions = (duree, marche = 'tout', sens = 0) => ['occasions', duree, marche, ...(sens ? [sens > 0 ? 'hausse' : 'baisse'] : [])].join('/');
const combien = (c) => (epure(c) ? 3 : 4), ici = () => versOccasions(o.duree, o.marche, o.sens);
function prendre(c, a, b, d) {
  const la = (c.vrai ? 'vrai ' : '') + c.pseudo; if (!o || o.qui !== la) { o = { qui: la, duree: dureeDe(c), marche: c.ici, sens: 0 }; tape = null; }
  if (DUREES.includes(a)) { const n = { ...o, duree: a, marche: b === 'tout' || MARCHES.includes(b) ? b : c.ici, sens: COTE[d] || 0 }; if (n.duree !== o.duree || n.marche !== o.marche || n.sens !== o.sens) montre = 0; o = n; } montre ||= combien(c);
}

/* ---------- les lignes à trier : les chiffres du tableau, et les titres du jour qui en parlent ---------- */
const lot = () => (o.marche === 'tout' ? 'tous' : o.marche);
// un titre n'est lu que pour les actifs qu'il nomme ou qu'il touche
function titres(c) { const ids = new Set(); for (const x of duJour(c)) if (!x.l.ecarte) for (const id of [...(x.l.actifs || []), ...Object.keys(x.l.touche)]) ids.add(id); return ids; }
const surLui = (c, id) => surActif(c, id).map((x) => ({ ...x, sens: penche(x, id), force: x.l.touche[id]?.[1] || 1, nomme: (x.l.actifs || []).includes(id) }));
const completer = (c, { a, l }, ids) => ({ a, l: l && { ...l, prix: prixIci(a, l), jour: jourIci(a, l), signes: l.signes || scoreIci(a.id)?.signes }, t: ids.has(a.id) ? surLui(c, a.id) : [], tard: enRetard(a, l) });
const lignes = (c) => { const ids = titres(c); return lignesDe(c, o.marche).map((x) => completer(c, x, ids)); };
const quandDe = (c, x) => (c.vrai ? seanceDe(x.l) || 'aujourd’hui' : seanceDite(x.a)), opts = (c, x) => ({ duree: o.duree, simple: epure(c), quand: quandDe(c, x) });
// entrer puis sortir, en % : deux ordres, et la taxe française sur un achat que l'on garde plus d'une journée
const couts = (id, sens) => { const t = sens > 0 && o.duree !== 'jour' ? taxe(id, 'j') : 0; return { cout: (2 * frais(id) + t) * 100, taxe: t > 0 }; };

/* ---------- la phrase à compléter ---------- */
const AIDE = { jour: ['soleil', 'Ouvrir et refermer le même jour'], semaine: ['calendrier', 'Garder quelques jours'], mois: ['sablier', 'Laisser le temps à une tendance'], 0: ['regles', 'Ce qui monte et ce qui baisse'], 1: ['monte', 'Position longue'], '-1': ['baisse', 'Position courte, ou « short »'], tout: ['grille', 'Tout le site, d’un coup'] };
const lesChoix = (c) => { const x = (T) => (k) => [k, grand(T[k]), { court: T[k], i: AIDE[k]?.[0] || (k === 'asie' ? 'monde' : k), d: AIDE[k]?.[1] || '' }]; return { duree: DUREES.map(x(DUREE)), marche: ['tout', ...MARCHES].filter((k) => c.vrai || k !== 'asie').map(x(OU)), sens: ['0', '1', '-1'].map(x(SENS)) }; };
const trou = (c, cle, nom, fin) => { const l = lesChoix(c)[cle], v = String(o[cle]); return `<span class="oc-bout"><span class="oc-trou"><b aria-hidden="true">${l.find(([k]) => k === v)[2].court}</b>${icone('bas')}${liste(`data-oc="${cle}"`, `oc-${cle}`, nom, l, v, { vivant: cle === 'marche' ? 'ouvert' : '' })}</span>${fin}</span>`; };
const phrase = (c) => `<p class="oc-phrase"><span>Je m’entraîne sur ${trou(c, 'duree', 'Durée', '.')}</span> <span>Je regarde ${trou(c, 'marche', 'Marché', ',')}</span> <span>${trou(c, 'sens', 'Sens', '.')}</span></p>`;
// deux envies, et une nouvelle : la vraie du jour chez soi, une supposition en visite
const ENVIES = ['Un trade sur une journée aux États-Unis', 'Ce qui baisse en Europe, sur une semaine'];
const uneNouvelle = (c) => (c.vrai ? meilleurs(c, 6).find((x) => !x.l.doute && Object.values(x.l.touche).some(([s]) => s))?.t : 'Et si Tesla annonçait des ventes record ?');
const puces = (c) => { const n = uneNouvelle(c); return [...ENVIES, ...(n ? [n] : [])].map((t) => `<button type="button" data-oc-dire="${esc(t)}">${icone(t === n ? 'presse' : 'loupe')}<span>${esc(t)}</span></button>`).join(''); };
const PLACE = 'Une envie, un nom, une nouvelle', PLACE_COURTE = 'Un nom, une envie…', champ = (c) => `<form class="oc-champ" role="search"><input type="text" name="envie" maxlength="180" autocomplete="off" spellcheck="false" enterkeyhint="go" aria-label="Ou dites-le avec vos mots : une envie, un nom, une nouvelle lue dans la presse" placeholder="${brut(c) && !tel() ? PLACE_COURTE : PLACE}" value="${esc(tape?.texte || '')}"><button type="submit" class="envoi" aria-label="Chercher">${icone('envoyer')}</button></form>`;
const compris = () => { const r = tape?.r; if (!r) return ''; if (tape.perdu) return `${tape.texte.split(' ').length < 4 ? `Je n’ai pas trouvé « ${esc(tape.texte)} »${tape.ici ? '' : ' parmi les actifs d’exemple. Sur le site, il y en a près de 800'}.` : 'Je n’ai pas compris.'} Dites-moi une durée, un marché, un nom, ou un titre de presse. <button type="button" class="lien-simple" data-vers="nord/${encodeURIComponent(tape.texte)}">Demander à Nord</button>`; if (r.titre || tape.ids.length) return `${r.conseil ? 'Je ne vous dirai pas quoi acheter. ' : ''}${r.titre ? 'J’ai lu votre nouvelle.' : `Voici ce que je vois sur ${bas(actif(tape.ids[0]))}.`}`; return `${r.conseil ? 'Je ne vous dirai pas quoi acheter, je montre ce qui sort de l’ordinaire. ' : ''}J’ai compris : ${direChoix(o).replace(/^./, (x) => x.toLowerCase())}${r.annees ? ' Sur des années, ce tri ne sert à rien : il regarde ce qui vient de bouger.' : ''}`; };

/* ---------- une carte : qui, ce que Nord a vu, ce qu'il faut savoir avant ---------- */
const SIGNE = { bouge: '', haut: '', bas: '', volume: 'eclair', score: 'boussole', rsi: 'egal', presse: 'presse' }, sensDe = (s) => (s > 0 ? 'hausse' : s < 0 ? 'baisse' : 'plat');
const pastille = (s, ic) => `<i class="sc-marque" data-sens="${sensDe(s)}" aria-hidden="true">${icone(ic || { hausse: 'monte', baisse: 'baisse', plat: 'egal' }[sensDe(s)])}</i>`;
const lien = (t) => `<q>${esc(citer(t.t))}</q><small>${t.source ? `${esc(t.source)}, ${t.h}` : 'Titre d’exemple'}${t.lien ? `. <a href="${esc(t.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article<span class="invisible">, nouvel onglet</span></a>` : ''}</small>`;
const unFait = (f, k) => `<li>${pastille(f.sens, SIGNE[f.cle])}<div><p>${esc(direFait(f, k))}</p>${f.cle === 'presse' ? lien(f.t) : ''}</div></li>`;
// ce que ce prix fait d'ordinaire, et ce qu'il vient de faire : la différence se voit avant de se lire
function barres(x, quand) {
  const p = mouvement(x.l, o.duree), m = dOrdinaire(x.l, o.duree); if (p === null) return ''; const max = Math.max(Math.abs(p), m) || 1, une = (nom, v, dit, k) => `<div class="${k}"><dt>${nom}</dt><dd><i style="--v:${Math.max(3, Math.abs(v) / max * 100).toFixed(1)}%"></i><span>${dit}</span></dd></div>`;
  return `<dl class="oc-barres">${une({ jour: grand(quand), semaine: 'En une semaine', mois: 'En un mois' }[o.duree], p, varDe(p), teint(p) || 'egal')}${une('D’ordinaire', m, `${nb(m, 1)}\u202f%`, 'dos')}</dl>`;
}
// Ses dernières clôtures : en couleur, la durée choisie. La place est gardée tant que ses jours ne sont pas là.
const VUE = { jour: 23, semaine: 46, mois: 92 }, leJour = (t) => new Date(t).toISOString().slice(0, 10);
function dessin(c, x) {
  const id = x.a.id, S = c.vrai ? recue(id, 'j') || recue(id, 'a') : bougies(id), p = mouvement(x.l, o.duree); if (!S || S.n < 30 || p === null) return '';
  const v = S.c.slice(), t = S.t.slice(), neuf = c.vrai && x.l.seance > leJour(t[S.n - 1]); if (neuf) { v.push(x.l.prix); t.push(Date.parse(x.l.seance)); } else v[S.n - 1] = x.l.prix; const n = v.length, de = Math.max(0, o.duree === 'jour' ? n - 2 : origine({ t, n }, o.duree === 'semaine' ? 's' : 'm'));
  const deb = Math.max(0, n - VUE[o.duree]), vus = v.slice(deb), mi = Math.min(...vus), e = Math.max(...vus) - mi || 1, L = 240, H = 84, X = (i) => (i - deb) * L / (n - 1 - deb), Y = (i) => 7 + (H - 14) * (1 - (v[i] - mi) / e), bout = (a, b) => { let d = ''; for (let i = a; i <= b; i++) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(i).toFixed(1)}`; return d; }, fin = bout(de, n - 1);
  return `<svg viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="oc-aire" d="${fin}L${L} ${H}L${X(de).toFixed(1)} ${H}Z"/><path class="oc-avantlui" d="${bout(deb, de)}"/><path class="oc-lui" d="${fin}"/></svg><i style="top:${(Y(n - 1) / H * 100).toFixed(1)}%"></i>`;
}
const cadre = (c, x) => `<div class="oc-dessin ${teint(mouvement(x.l, o.duree) || 0)}" data-oc-trait="${esc(x.a.id)}">${dessin(c, x)}</div>`;
const gestes = (a, sens, plus) => `<div class="oc-gestes">${(plus ? [sens || 1, -(sens || 1)] : [sens]).map((s, i) => `<button type="button" class="bouton petit${i ? ' encre' : ''}" data-vers="actif/${esc(a.id)}/ordre${s < 0 ? '/baisse' : ''}">M’entraîner à la ${sensDe(s)}</button>`).join('')}<button type="button" class="lien-simple" data-vers="actif/${esc(a.id)}">Voir l’analyse</button></div>`;
// « À la baisse », quand son prix baisse. Quand c'est la presse ou le score qui penche, et que le prix va ailleurs : « Côté baisse »
const coteDit = (r, x) => (Math.sign(mouvement(x.l, o.duree) || 0) === r.sens ? grand(SENS[r.sens]) : r.sens > 0 ? 'Côté hausse' : 'Côté baisse');
/** Qui, puis trois zones. plus : la personne a demandé cet actif elle-même, on lui montre tout, et les deux sens. */
function corps(c, r, plus, deja) {
  const { x } = r, { a } = x, k = opts(c, x), s = scoreIci(a.id), F = [...r.pour, ...r.sans, ...(plus ? r.contre : [])].sort((p, q) => q.points - p.points).slice(0, epure(c) ? 2 : 3);
  return `<div class="oc-tete"><h3 class="oc-nom"><button type="button" data-vers="actif/${esc(a.id)}">${tour(s, jeton(a))}<span class="oc-qui"><b>${esc(a.n)}</b>${s ? `<small>${ligneScore(s)}</small>` : ''}</span>${plus ? '' : `<span class="oc-cote" data-sens="${sensDe(r.sens)}">${icone(r.sens > 0 ? 'monte' : 'baisse')}${coteDit(r, x)}</span>`}</button></h3><p class="oc-prix">${prixDe(a, x.l.prix)}</p></div>
    <div class="oc-zones"><div class="oc-montre">${cadre(c, x)}${barres(x, k.quand)}</div><div class="oc-vu"><h4>Ce que j’ai vu</h4>${F.length ? `<ul>${F.map((f) => unFait(f, k)).join('')}</ul>` : `<p class="doux">Rien ne sort de l’ordinaire ${{ jour: 'sur une journée', semaine: 'sur une semaine', mois: 'sur un mois' }[o.duree]}.</p>`}</div>
    <div class="oc-avant"><h4>À savoir avant</h4><ul>${aSavoir(r, { ...k, ...couts(a.id, plus ? 1 : r.sens), s, deja, deux: plus, n: epure(c) ? 1 : 2 }).map((t) => `<li>${pastille(t.sens, t.sens ? '' : 'attention')}<div><p>${esc(t.t)}</p></div></li>`).join('')}</ul></div>${gestes(a, r.sens, plus)}</div>`;
}
const cartes = (c, R) => { let deja; return R.map((r, i) => { if (i % combien(c) === 0) deja = new Set(); return `<article class="carte oc-carte" aria-label="${esc(r.x.a.n)}, ${SENS[r.sens]}">${corps(c, r, false, deja)}</article>`; }).join(''); };

/* ---------- ce que la personne a tapé : une nouvelle, ou un nom ---------- */
const lui = (c, id) => { const a = actif(id); if (!a) return null; const x = lignesDe(c, 'tout').find((y) => y.a.id === id); return x?.l ? completer(c, x, titres(c)) : { a, l: null, t: [], tard: '' }; };
// la presse du jour en parle-t-elle aussi ? Elle dit la même chose, ou autre chose, ou rien
function retrouver(c, L, id) {
  if (tape.r.suppose) return 'C’est une supposition : on regarde ce qu’elle ferait, rien ne dit qu’elle arrivera.'; if (!c.vrai) return 'En visite, je n’ai pas la vraie presse. Sur le site, je compare votre nouvelle aux titres du jour.'; if (presseAttendue()) return 'Je cherche aussi dans la presse du jour.'; const l = surActif(c, id), m = l.find((x) => x.l.quoi && x.l.quoi === L.quoi) || l.find((x) => x.t === L.t);
  return m ? `La presse du jour le dit aussi : ${lien(m)}` : l.length ? `Je ne la retrouve pas dans la presse du jour, qui parle pourtant ${l.length > 1 ? 'de lui' : 'de lui aussi'} : ${lien(l[0])}` : 'Je ne la retrouve pas dans la presse du jour. Vérifiez-la avant de vous en servir.';
}
function demande(c) {
  if (!tape || !tape.ids.length || tape.perdu) return ''; const id = tape.vu, x = lui(c, id), L = tape.r.titre; if (!x) return ''; const a = x.a, N = L && direNouvelle(L, id, bas(a), x.l, { quand: quandDe(c, x), suppose: tape.r.suppose }), sens = N?.sens || o.sens;
  const autres = tape.ids.length > 1 ? `<div class="oc-eux" role="group" aria-label="Choisir l’actif à regarder">${tape.ids.slice(0, 5).map((y) => `<button type="button" data-oc-vu="${esc(y)}" aria-pressed="${y === id}">${jeton(actif(y))}<b>${esc(actif(y).n)}</b></button>`).join('')}</div>` : '';
  return `<section class="carte oc-demande" tabindex="-1"><div class="tete-bloc"><h2>${L ? 'Votre nouvelle' : 'Votre recherche'}</h2><button type="button" class="rond-clair" data-oc-oter aria-label="Retirer">${icone('croix')}</button></div>
    ${L ? `<blockquote>${esc(tape.texte)}</blockquote>${autres}<div class="oc-lu"><p>${N.quoi ? `<b>${esc(N.quoi)}</b> ` : ''}${esc(N.effet)}</p>${N.prix ? `<p>${esc(N.prix)}</p>` : ''}<p class="oc-verif">${retrouver(c, L, id)}</p></div>` : autres}
    ${x.l ? corps(c, peser(x, o.duree, sens), true) : `<p class="doux">Ses chiffres ne sont pas arrivés.</p>${gestes(a, sens, true)}`}</section>`;
}

/* ---------- ce que vaut la liste, et comment elle se fait ---------- */
const valeur = (c) => { const m = MESURE[o.duree]; return `<section class="carte oc-vaut"><div><h2>Ce que vaut cette liste</h2><p class="oc-vaut-dit">${VAUT}</p><button type="button" class="lien-simple" data-oc-tri aria-haspopup="dialog">Comment je trie</button></div><div class="oc-mesure"><p><b>${m.n}</b> fois sur 100, le prix a continué dans le même sens ${m.apres}.</p><div class="oc-jauge" aria-hidden="true"><i style="--v:${m.n}%"></i><span>Pile ou face</span></div><p class="doux">Vérifié sur 60 actifs depuis 2020, sans la presse. Et il reste les frais à payer.</p></div></section>`; };
const ouvrirTri = (ctx) => ctx.tiroir(`<div class="oc-tri"><h2 tabindex="-1">Comment je trie</h2><p>Je passe tous les actifs du marché. Chaque chose qui sort de l’ordinaire vaut des points, sur ${DUREE[o.duree]}.</p><ul>${((l) => l.map(([, nom, dit, p]) => `<li><b>${nom}</b><small>${dit}</small><i style="--v:${p / l[0][3] * 100}%"></i></li>`).join(''))(pointsDe(o.duree))}</ul><p>Ce qui va dans l’autre sens en retire. Je laisse de côté les actifs qui s’échangent à peine, et ceux dont les prix ne sont pas à jour. Ces points sont choisis à la main : rien n’est réglé sur le passé.</p><h3>Ce que ça vaut</h3><p>${VAUT} ${direMesure(o.duree)}</p><p class="doux">${AVERTIR}</p></div>`, { classe: 'tiroir-oc' });
// les grandes annonces d'ici la fin de la durée choisie : elles peuvent tout changer
const avantLa = { jour: 1, semaine: 7, mois: 7 }, annonces = (c) => { if (!c.vrai || epure(c)) return ''; const l = agendaDe(c).l, fin = Date.now() + avantLa[o.duree] * 864e5, p = l && unParNom(l).filter((x) => Date.parse(x.quand) < fin).slice(0, 3); return p?.length ? `<section class="carte oc-agenda"><h2>D’ici là</h2><ul>${p.map((x) => `<li><small>${jourDit(x)}, ${heureDite(x)}</small><b>${esc(x.titre)}</b></li>`).join('')}</ul><p class="doux">Une grande annonce peut tout changer en une minute.</p></section>` : ''; };

/* ---------- la liste ---------- */
const NOMBRE = ['', 'Un seul', 'Deux', 'Trois', 'Quatre'], vide = (n) => '<i></i>'.repeat(n), attente = `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${vide(5)}</div>`;
const rate = '<div class="t-rate" role="alert"><p>Les chiffres ne sont pas arrivés. Votre compte, lui, n’a pas bougé.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button></div>';
const etat = (c, l) => { if (!c.vrai) return `Parmi ${l.length} actifs d’exemple.`; const t = etatDuTableau(lot()), la = l.filter((x) => x.l).length; if (!t || !la) return ''; const m = o.marche === 'tout' || o.marche === 'crypto' ? '' : `${ouverture(monde(o.marche)).dit}. `; return m + (t.partiel && la < l.length * .97 ? `Le tableau se remplit : ${la} actifs sur ${l.length}.` : `${deQuand(o.marche)}, parmi ${la} actifs.`); };
const titreListe = (c, n) => (!n ? 'Rien ne sort de l’ordinaire' : brut(c) ? `${n} actif${n > 1 ? 's' : ''} retenu${n > 1 ? 's' : ''}` : `${NOMBRE[Math.min(n, combien(c))]} à regarder`);
const rien = () => { const l = [o.sens && ['sens:0', 'Voir les deux sens'], o.duree === 'jour' && ['duree:semaine', 'Sur une semaine'], o.marche !== 'tout' && ['marche:tout', 'Tous les marchés']].filter(Boolean); return `<div class="oc-rien"><p>C’est calme, et c’est aussi une information : on a le droit de ne rien faire.</p><div>${l.map(([v, t]) => `<button type="button" class="bouton encre petit" data-oc-mettre="${v}">${t}</button>`).join('')}</div></div>`; };
// le tableau du trader. Au téléphone, le sens se lit sous le nom, et le prix dans la ligne ouverte : il reste la place du mouvement, du score, et d'une colonne au choix
const cote = (s) => `<span class="oc-sens" data-sens="${sensDe(s)}">${icone(s > 0 ? 'monte' : 'baisse')}${s > 0 ? 'Hausse' : 'Baisse'}</span>`, tel = () => matchMedia('(max-width:820px)').matches;
const colonnes = () => [{ ...COLONNES[0], html: (x) => COLONNES[0].html(x).replace(/<\/small><\/span>$/, `</small>${cote(x.r.sens)}</span>`) }, ...(tel() ? [] : [COLONNES[1]]),
  ...(tel() ? [] : [{ id: 'cote', nom: 'Sens', dit: 'Le côté où va ce qui sort de l’ordinaire', v: (x) => x.r.sens, html: (x) => cote(x.r.sens) }]),
  { id: 'mv', nom: { jour: 'Jour', semaine: '1 sem.', mois: '1 mois' }[o.duree], tel: true, dit: 'Variation sur la durée choisie', v: (x) => mouvement(x.l, o.duree), html: (x) => enCouleur(mouvement(x.l, o.duree), 1) },
  { id: 'xatr', nom: '× ATR', dit: 'Ce mouvement, compté en amplitudes d’une journée ordinaire', v: (x) => Math.abs(mouvement(x.l, o.duree) ?? 0) / x.l.atr, html: (x) => nb(Math.abs(mouvement(x.l, o.duree) ?? 0) / x.l.atr, 1) },
  COLONNES.find((k) => k.id === 'vol'), COLONNES.find((k) => k.id === 'rsi'), SCORE,
  { id: 'presse', nom: 'Presse', dit: 'Titres du jour qui en parlent', v: (x) => x.t.length, html: (x) => (x.t.length ? String(x.t.length) : '<span class="tb-rien" aria-label="aucun titre">·</span>') },
  { id: 'pts', nom: 'Points', dit: 'Ce que la règle de tri lui donne. Elle range, elle ne prédit rien', v: (x) => x.r.total, html: (x) => nb(x.r.total, 1) }];
const optsOcc = (c, ctx, R) => optsActifs(ctx, { id: 'occasions', nom: 'Ce qui sort de l’ordinaire', colonnes: colonnes(), lignes: R.map((r) => ({ a: r.x.a, l: r.x.l, t: r.x.t, r })), tri: ['pts', -1], la: 'xatr', max: 15,
  plus: (d, x) => { const h = document.createElement('div'), g = document.createElement('div'), k = opts(c, x), F = [...x.r.pour, ...x.r.sans, ...x.r.contre]; h.className = 'oc-plus'; poser(h, `<ul aria-label="Ce que j’ai vu">${F.map((f) => unFait(f, k)).join('')}</ul><ul aria-label="À savoir avant">${aSavoir(x.r, { ...k, ...couts(x.a.id, x.r.sens), s: scoreIci(x.a.id) }).map((t) => `<li>${pastille(t.sens, t.sens ? '' : 'attention')}<div><p>${esc(t.t)}</p></div></li>`).join('')}</ul>`); d.append(h, g); return suiteDe(g, x.a, ctx, x.r.sens); } });
const scanner = (c) => (c.vrai && !epure(c) ? `<p class="oc-scanner">Vous voulez vos propres critères ? <a class="lien-simple" href="${pageDuSite('/scanner')}">Ouvrir le scanner complet</a></p>` : '');

export const occasions = {
  titre: 'Chercher une occasion',
  explique: (c) => (brut(c) ? 'Une durée, un marché, un sens. Je range ce qui sort de l’ordinaire.' : 'Dites sur combien de temps, et quel marché. Je montre ce qui sort de l’ordinaire. À vous de choisir.'),
  autour: () => [['.oc-carte', 'Regardez aussi\n« À savoir avant ».'], ['.oc-vaut', 'Je préfère vous le dire :\nje ne lis pas l’avenir.']],
  mode: (c) => (!o || o.marche === 'tout' ? c.ici : o.marche),
  bande(c, a, b, d) {
    prendre(c, a, b, d); const nord = !brut(c) && !matchMedia('(max-width:820px)').matches; // au téléphone, la phrase et les cartes passent avant Nord
    return `<div class="m-mots oc-mots"><button type="button" class="t-retour" data-vers="marches">${icone('retour')}<span>Marchés</span></button><h1 tabindex="-1">Chercher une occasion</h1>${phrase(c)}${champ(c)}<div class="oc-puces">${puces(c)}</div><p class="oc-compris" aria-live="polite">${compris()}</p></div>${nord ? '<div class="debout"><p class="mot-nord">Je cherche,\nvous décidez.</p><i class="place-nord" data-ry="-.2"></i></div>' : ''}`;
  },
  feuille: (c) => `<div class="oc-dit"></div><section class="oc-liste"><div class="liste-tete"><h2 class="oc-titre">Je cherche</h2><p class="t-quand"></p></div><div class="oc-zone">${attente}</div></section><div class="oc-bas">${valeur(c)}</div>${scanner(c)}<p class="pied-e">${c.vrai ? '' : 'Prix et titres d’exemple. '}${AVERTIR}</p>`,
  monter(z, ctx) {
    const c = ctx.c, changer = (neuf) => { montre = combien(c); Object.assign(o, neuf); for (const s of $$('[data-oc]', z)) remettre(s, String(o[s.dataset.oc])); ctx.situer(ici()); ctx.accorder(occasions.mode(c), $('[data-oc="marche"]', z)); };
    const dire = () => { poser($('.oc-compris', z), compris()); const f = $('.fe-occasions:not(.part)', ctx.racine); f?.dispatchEvent(new Event('occasions')); };
    z.addEventListener('change', (e) => { const s = e.target.dataset.oc; if (!s) return; changer({ [s]: s === 'sens' ? +e.target.value : e.target.value }); if (tape && !tape.ids.length) tape = null; dire(); });
    z.addEventListener('mettre', (e) => { const [k, v] = e.detail.split(':'); changer({ [k]: k === 'sens' ? +v : v }); dire(); $(`[data-ch="oc-${k}"]`, z).focus({ preventScroll: true }); });
    async function lire(texte) {
      const t = texte.trim(), i = $('.oc-champ input', z); if (!t) { tape = null; dire(); i.focus(); return; } i.value = t; const r = comprendre(t), n = tape = { texte: t, r, ids: r.ids.filter((id) => actif(id)), vu: null, perdu: false, ici: c.vrai };
      // « or », « total » : un nom tout seul se cherche comme dans la recherche du site
      if (r.rien || (r.titre && !n.ids.length)) { const m = await import('./recherche.js').catch(() => null); if (c.vrai) await tousLesActifs().catch(() => {}); if (tape !== n || !z.isConnected) return; const a = t.split(' ').length < 5 && m?.trouverActifs(t, c, 1)[0]; if (a) { n.ids = [a.id]; r.titre = null; } else n.perdu = true; }
      n.vu = n.ids[0] || null; if (!n.perdu) changer({ ...(r.duree && { duree: r.duree }), ...(r.marche && { marche: r.marche }), ...(r.sens !== null && { sens: r.sens }) }); dire(); if (n.perdu) ctx.humeur('cherche', 1, 1.4); else if (n.ids.length) { const f = $('.oc-demande', ctx.racine); if (f) { const y = f.getBoundingClientRect(); if (y.top > innerHeight * .35 || y.top < 70) scrollBy({ top: y.top - 90, behavior: calme.matches ? 'auto' : 'smooth' }); } }
    }
    z.addEventListener('submit', (e) => { e.preventDefault(); const i = $('.oc-champ input', z); lire(i.value); i.blur(); });
    z.addEventListener('click', (e) => { const b = e.target.closest('[data-oc-dire]'); if (b) lire(b.dataset.ocDire); });
    return c.vrai ? suivrePresse(z, () => { const h = $('.oc-puces', z); if (h && !h.contains(document.activeElement)) poser(h, puces(c)); }) : undefined;
  },
  monterFeuille(z, ctx) {
    const c = ctx.c; let T = null, fini = false, reprise = 0, tours = 0, enPanne = false, attendu = ''; const la = () => !fini && z.isConnected, sec = brut(c), H = $('.oc-zone', z);
    const montrer = (vite) => {
      const charge = !c.vrai || (actifsLus() && etatDuTableau(lot())); T?.fermer(); T = null; poser($('.oc-dit', z), demande(c)); ctx.garnir($('.oc-dit', z));
      if (!charge) { poser($('.oc-titre', z), enPanne ? 'Je n’ai pas pu chercher' : 'Je cherche'); $('.t-quand', z).textContent = ''; poser(H, enPanne ? rate : attente); return; }
      const L = lignes(c), R = chercher(L, { duree: o.duree, sens: o.sens, n: combien(c), parMarche: o.marche === 'tout' ? 2 : 0 }); attendu = '';
      poser($('.oc-titre', z), titreListe(c, R.length)); poser($('.t-quand', z), etat(c, L));
      if (!R.length) poser(H, rien()); else if (sec) { const x = optsOcc(c, ctx, R); poser(H, `<section class="carte oc-table">${table(x)}${piedScore()}</section>`); T = monterTable($('.oc-table', H), x); }
      else poser(H, `${cartes(c, R.slice(0, montre))}${R.length > montre ? `<button type="button" class="bouton encre t-suite" data-suite>Voir les suivants</button>` : ''}`);
      if (!vite && !calme.matches) $$('.oc-carte,.oc-table', H).slice(0, 4).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 70, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }));
      tracer(); if (R.length && !c.missions[2]) { c.missions[2] = 1; ctx.garder(); } // un marché passé en revue : c'est la mission du jour
    };
    // les courbes arrivent après les chiffres, à leur place : un an de jours, pour les seuls actifs montrés
    async function tracer() {
      if (!c.vrai) return; const de = () => $$('[data-oc-trait]', z), ids = [...new Set(de().map((x) => x.dataset.ocTrait))].filter((id) => manque(id, 'a')); if (ids.length) await lireBougies(ids.map((id) => [id, 'a'])).catch(() => {}); if (!la()) return;
      const L = new Map(lignes(c).map((x) => [x.a.id, x])); for (const x of de()) if (!x.childElementCount) { const y = L.get(x.dataset.ocTrait) || lui(c, x.dataset.ocTrait); if (y?.l) poser(x, dessin(c, y)); }
    }
    const basDePage = () => poser($('.oc-bas', z), annonces(c) + valeur(c));
    async function charger(vite) {
      clearTimeout(reprise); if (!c.vrai) { montrer(vite); return; } const l = lot(); if (actifsLus() && etatDuTableau(l)) montrer(vite); else montrer(true);
      const [noms, chiffres] = await Promise.allSettled([tousLesActifs(), lireTableau(l, tours > 0), Promise.race([lirePresse(), attendre(1600)])]); if (!la() || l !== lot()) return; enPanne = noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(l));
      if (z.contains(document.activeElement) && H.childElementCount && !$('.att-lignes,.t-rate', H)) attendu = 'plus tard'; else montrer(tours > 0); // jamais sous le doigt
      const vieux = chiffres.value && Date.now() - chiffres.value.maj > 12e5; reprise = setTimeout(() => la() && !document.hidden && charger(true), chiffres.status === 'rejected' ? 6e4 : chiffres.value.partiel ? 3e4 : vieux && tours < 4 ? 45e3 : 2e5); tours++;
    }
    z.addEventListener('occasions', () => { tours = 0; basDePage(); charger(); });
    z.addEventListener('focusout', () => { if (attendu) setTimeout(() => la() && attendu && !z.contains(document.activeElement) && montrer(true), 60); });
    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
      if ('encore' in d) { enPanne = false; oublierTableau(); charger(); }
      else if ('suite' in d) { const de = montre; montre += combien(c); montrer(true); const n = $$('.oc-carte', H)[de]; $('.oc-nom button', n)?.focus({ preventScroll: true }); if (!calme.matches) $$('.oc-carte', H).slice(de).forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(16px)' }, { opacity: 1, transform: 'none' }], { duration: 400, delay: i * 70, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' })); }
      else if ('ocTri' in d) ouvrirTri(ctx);
      else if (d.ocMettre) $('.e-occasions:not(.part)', ctx.racine)?.dispatchEvent(new CustomEvent('mettre', { detail: d.ocMettre }));
      else if ('ocOter' in d) { tape = null; poser($('.oc-dit', z), ''); const i = $('.oc-champ input', ctx.racine); if (i) { i.value = ''; i.focus({ preventScroll: true }); } poser($('.oc-compris', ctx.racine), ''); }
      else if (d.ocVu) { tape.vu = d.ocVu; poser($('.oc-dit', z), demande(c)); ctx.garnir($('.oc-dit', z)); tracer(); $(`[data-oc-vu="${CSS.escape(d.ocVu)}"]`, z)?.focus({ preventScroll: true }); }
    });
    charger(); if (c.vrai && !epure(c)) lireAgenda(c).then(() => la() && basDePage()); const presse = c.vrai ? suivrePresse(z, () => { if (!z.contains(document.activeElement)) montrer(true); else attendu = 'presse'; }) : null;
    return () => { fini = true; clearTimeout(reprise); presse?.(); T?.fermer(); };
  },
};
