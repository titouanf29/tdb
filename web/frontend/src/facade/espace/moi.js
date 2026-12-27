// Mon espace : la couleur, le foulard de Nord, les mondes, le profil, le confort de lecture. Ce qui se règle rarement se replie, pour qui débute.
import { $, $$, esc, poser, calme, typo } from './commun.js';
import { icone } from '../cases.js';
import { COULEURS, FOULARDS, palette, regler, garder } from './compte.js';
import { lignesMondes, majMondes, basculerMonde } from './vos-mondes.js';
import { NIVEAUX, BUTS, nomValable, MANQUE_NOM } from './entree.js';
import { seule } from '../adresses.js';
import { courrier } from '../donnees/avis.js';
import { MONDES, monde } from '../mondes.js';
import { recommencer } from '../donnees/actes.js';
import { RYTHMES, rythmeDe } from './rythme.js';
import { epure, brut, repli } from './simple.js';
import { mailDit, renvoyer, ligneAppareil, brancherAppareil, oublierAppareil } from './avis.js';
import { dejaInstalle, estIos, installationPossible, installer, surChangement } from '../../lib/installation.ts';

const AVIS = [['prix', 'Un prix que je surveille', 'Vérifié toutes les 3 minutes.'], ['regle', 'Ma stratégie se déclenche', 'Je décide, Nord prévient.'], ['bilan', 'Le résumé du vendredi soir', 'Ma semaine, en une minute.'], ['defi', 'Le défi du lundi', 'Pour s’entraîner autrement.']];
const TAILLES = [[100, 'Normale'], [115, 'Grande'], [130, 'Très grande']];
// sur une couleur claire, la coche s'écrit en foncé
const claire = (h) => { const [r, v, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)); return .299 * r + .587 * v + .114 * b > 170; };
const pastille = (nom, v, coul, oui, t) => `<label class="teinte${claire(coul) ? ' claire' : ''}" style="--t:${coul}"><input type="radio" name="${nom}" value="${v}"${oui ? ' checked' : ''}><i>${icone('coche')}</i><span>${t}</span></label>`;
const choix = (nom, cle, l, v) => `<div class="trois${l.length === 2 ? ' deux-choix' : ''}" role="group" aria-label="${nom}">${l.map(([x, t]) => `<button type="button" data-${cle}="${x}" aria-pressed="${String(v) === String(x)}">${cle === 'taille' ? '<b aria-hidden="true">Aa</b>' : ''}${t}</button>`).join('')}</div>`;
const lignes = (nom, l, v) => l.map(([x, t, d]) => `<label class="choix-ligne"><input type="radio" name="${nom}" value="${x}"${String(v) === String(x) ? ' checked' : ''}><span><b>${t}</b><small>${d}</small></span><i>${icone('coche')}</i></label>`).join('');
// les pastilles de couleur suivent le monde où l'on vient d'entrer ; le foulard « comme mon monde » aussi
const accorder = (ctx) => { const p = palette(ctx.c); for (const x of $$('[name="couleur"]', ctx.racine)) x.checked = x.value === p.id; for (const x of $$('[name="foulard"]', ctx.racine)) { x.checked = x.value === (ctx.c.foulard || ''); if (!x.value) x.closest('label').style.setProperty('--t', p.couleur); } };
const peser = (b, cle, f) => { for (const x of $$(`[data-${cle}]`, f)) x.setAttribute('aria-pressed', x === b); };

const lien = (h, i, t, d) => `<li><a href="${h}">${icone(i)}<span>${t}<small>${d}</small></span>${icone('fleche')}</a></li>`;
// l'installation : quand le navigateur la propose, ou à la main sur iPhone ; jamais si c'est déjà fait
const installable = () => !seule && !dejaInstalle() && (installationPossible() || estIos()), INSTALLE = () => (installationPossible() ? 'Une icône sur votre écran, sans rien télécharger d’autre.' : 'Sur iPhone : Partager, puis « Sur l’écran d’accueil ».');

const PARTIES = {
  mondes: (c) => `<section class="carte r-mondes"><h2>Vos mondes</h2><ul class="mes-mondes">${lignesMondes(c, true)}</ul></section>`,
  aise: (c) => `<section class="carte r-aise"><h2>La taille du texte</h2>${choix('Taille du texte', 'taille', TAILLES, c.taille || 100)}</section>`,
  niveau: (c) => `<section class="carte r-niveau"><h2>Votre profil</h2><p class="doux">Tout le site s’adapte : les mots, les écrans, les leçons.</p>${lignes('niveau', NIVEAUX.map(([t, d], i) => [i, t, d]), c.niveau)}</section>`,
  but: (c) => `<section class="carte r-but"><h2>Ce qui vous amène</h2><p class="doux">Votre accueil se range tout seul autour.</p>${lignes('but', BUTS.map(([v, t, d]) => [v, t, d.replace('Votre accueil s’ouvre sur', 'D’abord')]), c.but)}</section>`,
  rythme: (c) => `<section class="carte r-rythme"><h2>Votre rythme</h2><p class="doux">Le temps que vous laissez à un achat.</p><div class="w-rythmes" role="group" aria-label="Votre rythme">${RYTHMES.map((x) => `<button type="button" data-rythme="${x.id}" aria-pressed="${rythmeDe(c) === x}">${icone(x.icone)}<span>${x.court}</span></button>`).join('')}</div><p class="rythme-dit">${rythmeDe(c).dit}</p></section>`,
  avis: (c) => `<section class="carte r-avis"><h2>Quand vous prévenir</h2><ul class="avis">${AVIS.map(([k, t, d]) => `<li><span><b>${t}</b><small>${d}</small></span><label class="bascule"><input type="checkbox" data-avis="${k}"${c.avis[k] ? ' checked' : ''} aria-label="${esc(t)}"><i></i></label></li>`).join('')}${c.vrai ? ligneAppareil() : ''}</ul>${c.vrai && !epure(c) ? '<p class="r-suite"><a class="lien-simple" href="/settings?section=notifications">Tous les avis, et les heures calmes</a></p>' : ''}</section>`,
  // une vraie personne à qui parler : jamais caché, même quand le reste se replie
  equipe: (c) => `<section class="carte r-equipe"><h2>Une question, un souci ?</h2><p class="doux">${epure(c) ? 'Une vraie personne vous lit et vous répond.' : 'Une vraie personne vous répond, ici même.'}</p><button type="button" class="bouton encre petit" data-vers="equipe">${icone('bulle')}<span>${c.nonLus ? 'Lire la réponse de l’équipe' : 'Écrire à l’équipe'}</span>${c.nonLus ? `<i class="r-neuf">${c.nonLus}</i>` : ''}</button></section>`,
  ailleurs: (c) => `<section class="carte r-ailleurs"><h2>Aussi pour vous</h2><ul class="c-liens">${lien('/journal', 'livre', 'Mon journal', 'Mes achats, mes ventes, mes phrases.')}${lien('/community', 'monde', 'La communauté', 'Lire et répondre aux autres.')}${lien('/portfolio', 'journal', 'Mes placements hors du site', 'Les noter, les suivre au même endroit.')}${installable() ? `<li><button type="button" data-installer>${icone('accueil')}<span>Installer l’application<small>${INSTALLE()}</small></span>${icone('fleche')}</button></li>` : ''}</ul></section>`,
  vue: (c) => `<section class="carte r-vue"><h2>La couleur des chiffres</h2><p class="doux">Si le vert et le rouge se ressemblent pour vous, prenez l’autre paire.</p>${choix('Couleur des chiffres', 'vue', [['', 'Vert et rouge'], ['adaptee', 'Bleu et orange']], c.vue || '')}<p class="vue-essai"><b class="plus">${icone('monte')}+2,40 %</b><b class="moins">${icone('baisse')}−1,85 %</b></p></section>`,
  anim: () => `<section class="carte r-anim"><h2>Les animations</h2><p class="doux">En léger, Nord est dessiné au lieu d’être en 3D. C’est mieux pour un petit appareil ou une petite connexion.</p>${choix('Animations', 'anim', [['', 'Complètes'], ['1', 'Légères']], 'x')}</section>`,
  // le vrai compte : l'adresse, la sécurité, l'équipe, et la porte
  compte: (c) => `<section class="carte r-compte"><h2>Votre compte</h2><p class="c-mail">${mailDit(c)}</p>${c.verifie ? '' : '<div class="c-renvoi"><p class="doux">C’est là qu’arrive le lien si vous oubliez votre mot de passe. Vérifiez qu’elle est juste.</p><button type="button" class="bouton clair petit" data-renvoyer>Renvoyer l’e-mail</button></div>'}
    <ul class="c-liens">${lien('/settings', 'cadenas', 'Mot de passe et données', 'Changer, exporter, supprimer.')}${c.admin ? lien('/admin', 'reglages', 'Administration', 'Les comptes, les messages, le site.') : ''}</ul>
    <p class="gestes"><button type="button" class="bouton encre petit" data-deconnecter>Se déconnecter</button><button type="button" class="bouton clair petit" data-vers="accueil/visite">Refaire la visite</button><button type="button" class="lien-simple" data-repartir>Repartir de 10\u202f000 €</button></p></section>`,
  fin: () => `<section class="carte fin-maquette"><h2>${seule ? 'Cette maquette' : 'Cette visite'}</h2><p>${seule ? 'Vos choix restent dans ce navigateur, et nulle part ailleurs.' : 'Ce compte et ces prix sont des exemples. Vos essais restent dans ce navigateur.'}</p><p class="gestes">${seule ? '' : '<button type="button" class="bouton encre petit" data-vers="inscription">Créer mon compte</button>'}<button type="button" class="bouton clair petit" data-vers="accueil/visite">Refaire la visite</button><button type="button" class="bouton clair petit" data-quitter>Retour à la présentation</button><button type="button" class="lien-simple" data-zero>Recommencer à zéro</button></p></section>`,
};
const OU = { texte: ['.r-aise', '[data-taille][aria-pressed="true"]'], affichage: ['.r-niveau', 'input:checked'], chiffres: ['.r-vue', '[data-vue][aria-pressed="true"]'], animations: ['.r-anim', '[data-anim]'], avis: ['.r-avis', 'input'], niveau: ['.r-niveau', 'input:checked'], zero: ['.r-compte, .fin-maquette', '[data-repartir], [data-zero]'], compte: ['.r-compte, .fin-maquette', 'button'] };
/* ---------- qui trade déjà : une liste serrée, un réglage par ligne ---------- */
const rang = (cle, nom, html, plus = '') => `<div class="rg-l ${cle}"${plus}><span class="rg-n">${nom}</span>${html}</div>`;
const seg = (nom, l) => `<div class="seg" role="group" aria-label="${nom}">${l.map(([a, t, oui]) => `<button type="button" ${a} aria-pressed="${!!oui}">${t}</button>`).join('')}</div>`;
const segRadio = (nom, cle, l, v) => `<div class="seg" role="radiogroup" aria-label="${nom}">${l.map(([x, t]) => `<label><input type="radio" name="${cle}" value="${x}"${String(v) === String(x) ? ' checked' : ''}><span>${t}</span></label>`).join('')}</div>`;
const porte = (h, t, d = '') => `<a class="rg-l rg-a" href="${h}"><span class="rg-n">${t}</span><span class="rg-v">${d}</span>${icone('fleche')}</a>`;
const NOMS_AVIS = { prix: 'Alerte de prix', regle: 'Signal de stratégie', bilan: 'Bilan, vendredi soir', defi: 'Défi, lundi' };
const serree = (c) => { const p = palette(c), f = c.foulard || ''; return `<div class="rg">
  <section class="carte"><h2>Compte</h2>
    <div class="rg-l"><span class="rg-n">Prénom</span><span class="rg-v" data-nom>${esc(c.pseudo)}</span><button type="button" class="lien-simple" data-renommer>Changer</button></div>
    ${c.vrai ? `<div class="rg-l"><span class="rg-n">E-mail</span><span class="rg-v c-mail">${mailDit(c)}</span>${c.verifie ? '' : '<button type="button" class="lien-simple c-renvoi" data-renvoyer>Renvoyer</button>'}</div>
    <button type="button" class="rg-l rg-a" data-vers="equipe"><span class="rg-n">Écrire à l’équipe</span><span class="rg-v">${c.nonLus ? `${c.nonLus} non lu${c.nonLus > 1 ? 's' : ''}` : ''}</span>${icone('fleche')}</button>${porte('/settings', 'Mot de passe, export, suppression')}${porte('/journal', 'Journal')}${porte('/portfolio', 'Placements hors du site')}${porte('/community', 'Communauté')}${c.admin ? porte('/admin', 'Administration') : ''}` : ''}
    ${installable() ? `<button type="button" class="rg-l rg-a" data-installer><span class="rg-n">Installer l’application</span><span class="rg-v"></span>${icone('fleche')}</button>` : ''}</section>
  <section class="carte"><h2>Marchés</h2>
    ${rang('r-mondes', 'Affichés', `<div class="seg multi" role="group" aria-label="Marchés affichés">${MONDES.map((m) => { const oui = c.mondes.includes(m.id); return `<label><input type="checkbox" data-monde-oui="${m.id}"${oui ? ' checked' : ''}${oui && c.mondes.length === 1 ? ' disabled' : ''}><span>${m.court}</span></label>`; }).join('')}</div>`)}
    ${rang('', 'À l’ouverture', seg('Marché à l’ouverture', MONDES.filter((m) => c.mondes.includes(m.id)).map((m) => [`data-ici="${m.id}"`, m.court, c.ici === m.id])))}
    ${rang('r-rythme', 'Horizon', seg('Horizon', RYTHMES.map((x) => [`data-rythme="${x.id}"`, x.court, rythmeDe(c) === x])))}
    ${rang('r-but', 'Accueil rangé pour', segRadio('Accueil rangé pour', 'but', [['comprendre', 'Apprendre'], ['tester', 'Tester'], ['suivre', 'Suivre']], c.but))}</section>
  <section class="carte r-avis"><h2>Avis</h2><ul class="avis">${AVIS.map(([k]) => `<li><span><b>${NOMS_AVIS[k]}</b></span><label class="bascule"><input type="checkbox" data-avis="${k}"${c.avis[k] ? ' checked' : ''} aria-label="${NOMS_AVIS[k]}"><i></i></label></li>`).join('')}${c.vrai ? ligneAppareil() : ''}</ul>${c.vrai ? porte('/settings?section=notifications', 'Par catégorie, heures calmes') : ''}</section>
  <section class="carte"><h2>Affichage</h2>
    ${rang('r-niveau', 'Profil', segRadio('Profil', 'niveau', [[0, 'Débutant'], [1, 'Bases'], [2, 'Trader']], c.niveau))}
    ${rang('r-aise', 'Texte', seg('Taille du texte', TAILLES.map(([x]) => [`data-taille="${x}"`, `${x}\u202f%`, (c.taille || 100) === x])))}
    ${rang('r-vue', 'Hausse, baisse', seg('Couleur des chiffres', [['', 'Vert, rouge'], ['adaptee', 'Bleu, orange']].map(([x, t]) => [`data-vue="${x}"`, t, (c.vue || '') === x])))}
    ${rang('r-anim', 'Animations', seg('Animations', [['', 'Complètes'], ['1', 'Légères']].map(([x, t]) => [`data-anim="${x}"`, t, false])))}
    ${rang('r-couleur', 'Couleur', `<div class="teintes">${COULEURS.map((x) => pastille('couleur', x.id, x.fond[0], p.id === x.id, x.nom)).join('')}</div>`)}
    ${rang('r-foulard', 'Foulard de Nord', `<div class="teintes">${pastille('foulard', '', p.couleur, !f, 'Comme votre espace')}${FOULARDS.map(([h, t]) => pastille('foulard', h, h, f === h, t)).join('')}</div>`)}</section>
  </div>${c.vrai ? `<div class="r-compte rg-fin"><button type="button" class="bouton encre petit" data-deconnecter>Se déconnecter</button><button type="button" class="lien-simple" data-repartir>Repartir de 10\u202f000 €</button><button type="button" class="lien-simple" data-vers="accueil/visite">Refaire la visite</button></div>` : mettre(c, ['fin'])}`; };
const mettre = (c, l) => `<div class="reglages">${l.map((k) => PARTIES[k](c)).join('')}</div>`;

// les couleurs et le prénom : dans le bandeau, ou dans la liste de qui trade déjà
function teinter(z, ctx) {
  z.addEventListener('change', (e) => { const c = ctx.c, i = e.target; if (i.name === 'couleur') { c.couleur = i.value === c.ici ? null : i.value; ctx.garder(); ctx.teindre(monde(c.ici), i.closest('label')); accorder(ctx); ctx.humeur('joie'); ctx.mot('J’aime bien.'); } else if (i.name === 'foulard') { c.foulard = i.value || null; ctx.garder(); ctx.foulard(); ctx.humeur('fier'); ctx.mot('Tout de suite,\non se sent mieux.'); } });
  $('[data-renommer]', z)?.addEventListener('click', () => renommer(ctx, z));
}
export const moi = {
  titre: 'Mon espace',
  explique: () => 'Couleur, foulard, mondes : tout se change, quand vous voulez.',
  autour: () => [['.r-mondes', 'Un monde de plus,\net votre accueil suit.'], ['.r-aise', 'Vous voyez bien ?\nSinon, on agrandit.'], ['.r-avis', 'Je préviens,\nje ne harcèle pas.'], ['.r-but', 'Dites-moi pourquoi vous venez,\nje range.'], ['.r-niveau', 'Changez quand vous voulez,\nje m’adapte.'], ['.r-rythme', 'Vite ou lentement,\nje vous suis.'], ['.r-vue', 'Des chiffres lisibles,\npour tous les yeux.'], ['.r-anim', 'Léger ou complet,\nje danse pareil.'], ['.r-compte', 'Vous partez ?\nJe garde tout au chaud.'], ['.fin-maquette', 'Repartir de zéro ?\nJe ne serai pas vexé.']],
  bande(c) { if (brut(c)) return '<h1 tabindex="-1">Mon espace</h1>'; const p = palette(c), f = c.foulard || ''; return `<div class="o-mots"><h1 tabindex="-1">C’est chez\u00a0vous, <span data-nom>${esc(c.pseudo)}</span>.</h1><button type="button" class="lien-simple" data-renommer>Changer de prénom</button><fieldset><legend>Votre couleur</legend><div class="teintes">${COULEURS.map((x) => pastille('couleur', x.id, x.fond[0], p.id === x.id, x.nom)).join('')}</div></fieldset><fieldset><legend>Le foulard de Nord</legend><div class="teintes t-huit">${pastille('foulard', '', p.couleur, !f, 'Comme votre espace')}${FOULARDS.map(([h, t]) => pastille('foulard', h, h, f === h, t)).join('')}</div></fieldset></div><div class="o-lui"><p class="mot-nord">Ça me va bien ?</p><i class="place-nord" data-ry="-.16"></i></div>`; },
  feuille(c) {
    c.avis ||= { prix: true, regle: true, bilan: true, defi: false };
    if (brut(c)) return serree(c); const v = c.vrai, l = (...x) => x.filter(Boolean);
    return epure(c) ? `${mettre(c, l('niveau', 'mondes', v && 'equipe', 'aise', v ? 'compte' : 'fin'))}${repli(c, 'En voir plus', mettre(c, l('avis', 'rythme', v && 'ailleurs', 'but', 'vue', 'anim')), 'reglages')}` : mettre(c, l('niveau', 'mondes', 'rythme', 'avis', v && 'equipe', 'but', 'aise', 'vue', 'anim', v && 'ailleurs', v ? 'compte' : 'fin'));
  },
  monter(z, ctx) { teinter(z, ctx); },
  // « moi/texte », « moi/zero »… : on y va, on déplie s'il le faut, et l'on montre
  geste(ctx, quoi) {
    if (quoi === 'prenom') { $('.ecran-bande:not(.part) [data-renommer], .fe-moi:not(.part) [data-renommer]', ctx.racine)?.click(); return; }
    const [ou, sur] = OU[quoi] || OU.affichage, s = $(`.fe-moi:not(.part) ${ou}`, ctx.racine), b = s && $(sur, s); if (!b) return; s.closest('details')?.setAttribute('open', '');
    const r = s.getBoundingClientRect(); if (r.top < 84 || r.bottom > innerHeight - 96) scrollTo({ top: scrollY + r.top - 96, behavior: calme.matches ? 'auto' : 'smooth' }); b.focus({ preventScroll: true }); const g = b.closest('.trois, .avis, .gestes') || s; g.classList.remove('brille'); void g.offsetWidth; g.classList.add('brille'); setTimeout(() => g.classList.remove('brille'), 2800);
  },
  monterFeuille(f, ctx, quoi) {
    if (brut(ctx.c)) teinter(f, ctx); brancherAppareil(f, ctx); if (ctx.c.vrai && ctx.c.nonLus && !courrier.fils) courrier.relire().catch(() => {});
    const offrir = surChangement(() => { if (f.isConnected && ctx.c.vrai && installable() !== !!$('[data-installer]', f) && !$('dialog[open]')) ctx.rafraichir(); }); // le navigateur propose l'installation quand il veut
    const anim = () => { for (const x of $$('[data-anim]', f)) x.setAttribute('aria-pressed', !!x.dataset.anim === ctx.animations.legeres); }, page = document.documentElement, suivre = () => { if (f.isConnected) anim(); else page.removeEventListener('animations', suivre); }; anim(); page.addEventListener('animations', suivre); // la 3D arrive après l'écran : le bouton la suit
    if (quoi) setTimeout(() => f.isConnected && moi.geste(ctx, quoi), calme.matches ? 0 : 560);
    // l'écran se refait autour du réglage que l'on vient de toucher
    const refaire = (s) => { ctx.rafraichir(); const x = $(s, $('.fe-moi:not(.part)', ctx.racine)); if (!x) return; x.closest('details')?.setAttribute('open', ''); x.focus({ preventScroll: true }); const r = x.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 100) x.scrollIntoView({ block: 'center' }); };
    f.addEventListener('change', (e) => {
      const c = ctx.c, i = e.target; if (i.dataset.mondeOui) { const avant = c.ici; basculerMonde(ctx, i.dataset.mondeOui, i.checked, i.closest('label')); if (brut(c)) { refaire(`[data-monde-oui="${i.dataset.mondeOui}"]`); return; } majMondes($('.mes-mondes', f), c); if (c.ici !== avant) accorder(ctx); }
      else if (i.name === 'but') { const avant = [c.but, [...c.blocs]]; regler(c, { but: i.value }); ctx.garder(); ctx.dire(c.blocs.join() === avant[1].join() ? 'C’est noté. Votre accueil reste rangé comme vous l’aviez fait.' : 'Votre accueil s’est rangé autour de ça.', ['Annuler', () => { [c.but, c.blocs] = avant; ctx.garder(); const x = $(`.fe-moi [name="but"][value="${c.but}"]`, ctx.racine); if (x) x.checked = true; }]); }
      else if (i.name === 'niveau') { regler(c, { niveau: +i.value }); ctx.garder(); refaire(`[name="niveau"][value="${c.niveau}"]`); ctx.dire(['L’essentiel, sans jargon. Tout le site vient de changer.', 'Les vrais mots, avec leur explication. Tout le site vient de changer.', 'Des chiffres, peu de phrases. Tout le site vient de changer.'][c.niveau]); ctx.mot(['On ira doucement.', 'Parfait, on accélère.', 'Oh ! Un habitué.'][c.niveau]); ctx.humeur(['doux', 'fier', 'surprise'][c.niveau]); } else if (i.dataset.avis) { c.avis[i.dataset.avis] = i.checked; ctx.garder(); }
    });
    f.addEventListener('click', (e) => {
      const c = ctx.c, b = e.target.closest('button'); if (!b) return; const x = b.dataset; if (x.ici && brut(c)) { ctx.changerMonde(x.ici, b); peser(b, 'ici', f); accorder(ctx); } else if (x.ici) { ctx.changerMonde(x.ici, b); majMondes($('.mes-mondes', f), c); $(`[data-monde-oui="${c.ici}"]`, f).focus({ preventScroll: true }); ctx.mot(monde(c.ici).mot); accorder(ctx); }
      else if (x.taille) { c.taille = +x.taille; ctx.garder(); ctx.voir(); peser(b, 'taille', f); ctx.humeur('fier', 1, 1.4); ctx.mot(c.taille > 100 ? 'Plus facile\nà lire ?' : 'Retour à\nla normale.'); const r = b.getBoundingClientRect(); if (r.top < 90 || r.bottom > innerHeight - 100) b.scrollIntoView({ block: 'center' }); }
      else if (x.rythme) { const r = RYTHMES.find((y) => y.id === x.rythme); c.rythme = r.id; ctx.garder(); peser(b, 'rythme', f); if ($('.rythme-dit', f)) poser($('.rythme-dit', f), r.dit); ctx.humeur(r.humeur, 1, 1.6); ctx.mot(r.mot); }
      else if ('vue' in x) { c.vue = x.vue; ctx.garder(); ctx.voir(); peser(b, 'vue', f); ctx.humeur('fier', 1, 1.6); }
      else if ('anim' in x) { const leger = !!x.anim; if (leger === ctx.animations.legeres || $('.r-anim [aria-busy]', f)) return; b.setAttribute('aria-busy', 'true'); ctx.animations.mettre(leger).then((oui) => { b.removeAttribute('aria-busy'); if (!f.isConnected) return; anim(); ctx.humeur(oui ? 'fier' : 'doux'); ctx.dire(!oui ? 'Cet appareil n’affiche que la version légère.' : leger ? 'Voilà, je me fais tout léger.' : 'Me revoilà en 3D.'); }); }
      else if ('deconnecter' in x) { b.setAttribute('aria-busy', 'true'); ctx.humeur('salue'); oublierAppareil().then(() => ctx.deconnecter(b)); }
      else if ('installer' in x) { if (!installationPossible()) { ctx.dire('Touchez Partager, puis « Sur l’écran d’accueil ».'); return; } installer().then((r) => { if (r !== 'accepted') return; if (f.isConnected) ctx.rafraichir(); ctx.dire('CaptenTDB est installé sur cet appareil.'); }, () => {}); }
      else if ('repartir' in x) repartir(ctx);
      else if ('renvoyer' in x) renvoyer(ctx, b);
      else if ('zero' in x) effacer(ctx);
    });
    return offrir;
  },
};
// tout effacer ne se fait pas d'un doigt qui glisse : on demande
function effacer(ctx) {
  ctx.tiroir(`<h2 tabindex="-1">Tout effacer ?</h2><p>Votre compte, vos achats fictifs, vos stratégies et vos leçons lues disparaissent de ce navigateur. On ne pourra pas les retrouver.</p><div class="f-gestes"><button type="button" class="bouton encre" data-oui>Tout effacer</button><button type="button" class="bouton clair" data-fermer>Garder mon compte</button></div>`, { monter(d, clore) { $('[data-oui]', d).addEventListener('click', () => { clore('oui'); }); }, fermeture(r) { if (r === 'oui') ctx.effacer(); } });
}
// chez soi, seul l'argent fictif repart de zéro : les leçons, les stratégies et les réglages restent
function repartir(ctx) {
  ctx.tiroir(`<h2 tabindex="-1">Repartir de 10\u202f000 € ?</h2><p>Vos achats en cours et vos ventes passées s’effacent. Vos leçons, vos stratégies et vos réglages restent.</p><p class="erreur" role="alert" hidden></p><div class="f-gestes"><button type="button" class="bouton encre" data-oui>Repartir de zéro</button><button type="button" class="bouton clair" data-fermer>Garder mes achats</button></div>`, { monter(d, clore) { const b = $('[data-oui]', d), e = $('.erreur', d); b.addEventListener('click', async () => { if (b.hasAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true'); e.hidden = true; const r = await recommencer(ctx.c); b.removeAttribute('aria-busy'); if (!r.ok) { e.textContent = typo(r.motif); e.hidden = false; return; } clore(); ctx.humeur('joie'); ctx.dire('C’est fait. 10 000 € fictifs vous attendent.'); }); } });
}
function renommer(ctx, z) {
  const c = ctx.c; ctx.tiroir(`<h2 tabindex="-1">Comment vous appelle-t-on ?</h2><form class="f-nom" novalidate><label class="champ" for="m-nom"><span>Prénom ou pseudo</span><input id="m-nom" value="${esc(c.pseudo)}" maxlength="18" autocomplete="${ctx.c.vrai ? 'given-name' : 'off'}" autocapitalize="words" spellcheck="false" enterkeyhint="done" data-debut></label><p class="erreur" role="alert" hidden></p><button type="submit" class="bouton plein-large">C’est moi</button></form>`, { monter(d, clore) {
    const i = $('#m-nom', d), e = $('.erreur', d); i.select(); i.addEventListener('input', () => { e.hidden = true; });
    $('form', d).addEventListener('submit', (v) => { v.preventDefault(); const t = i.value.trim(); if (!nomValable(t)) { e.textContent = typo(MANQUE_NOM); e.hidden = false; i.focus(); return; } c.pseudo = t; garder(c); $('[data-nom]', z).textContent = t; $('.avatar', ctx.racine).textContent = t.charAt(0).toUpperCase(); clore(); ctx.humeur('salue'); ctx.mot([...t].length > 11 ? 'Enchanté !' : `Enchanté,\n${t} !`); });
  } });
}
