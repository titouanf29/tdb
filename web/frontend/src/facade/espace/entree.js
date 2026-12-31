// Se connecter, ou créer son compte en quelques petites questions.
// Sur la page seule, rien n'est envoyé : c'est une maquette, et elle le dit. Sur le site, c'est la vraie porte.
import { $, $$, esc, poser, calme, attendre, typo, borne, relayer } from './commun.js';
import { horloge } from '../moment.js';
import { icone } from '../cases.js';
import { MONDES, monde } from '../mondes.js';
import { nouveau, ancien, relire, garder, regler, rangement } from './compte.js';
import { rythmeDe } from './rythme.js';
import { SITE, seule, connecte, choisirBase, pageDuSite } from '../adresses.js';
import { login, register, logout } from '../../lib/auth.ts';
import { VERSION_CGU } from '../../lib/legal.ts';
import { appeler, envoyer } from '../donnees/reseau.js';
import { compte } from '../donnees/compte.js';
import { oublierAppareil } from './avis.js';

// Les réponses déjà données, gardées jusqu'à la création du compte. Jamais l'e-mail, le mot de passe ni les deux cases : on reprend au plus loin à « Votre compte ».
const CLE = 'captentdb-inscription', LOIN = 2; let brouillon = null, courante = 0;
const garderBrouillon = (q, k) => { brouillon = { k: Math.min(k, LOIN), mondes: [...q.mondes], pseudo: q.pseudo, niveau: q.niveau, rythme: q.rythme, but: q.but }; try { sessionStorage.setItem(CLE, JSON.stringify(brouillon)); } catch { /* tant pis */ } };
const jeterBrouillon = () => { brouillon = null; try { sessionStorage.removeItem(CLE); } catch { /* tant pis */ } };
function reprendre() {
  if (brouillon) return brouillon; try { const b = JSON.parse(sessionStorage.getItem(CLE)); if (b && Array.isArray(b.mondes)) brouillon = { k: borne(b.k | 0, 0, LOIN), mondes: b.mondes.filter((x) => MONDES.some((m) => m.id === x)), pseudo: String(b.pseudo ?? '').slice(0, 18), niveau: b.niveau === null ? null : borne(b.niveau | 0, 0, 2), rythme: rythmeDe(b).id, but: BUTS.some(([v]) => v === b.but) ? b.but : '' }; } catch { /* tant pis */ } return brouillon;
}
const NOTE = '<p class="maquette-note">Ceci est une maquette : e-mail et mot de passe ne sont ni envoyés ni gardés. N’écrivez pas les vrais.</p>';
// les mêmes règles que le serveur : une lettre sans accent, un chiffre, huit caractères, et pas plus de 72 octets
const SEUILS = [['8 caractères', (m) => m.length >= 8 && new Blob([m]).size <= 72], ['1 lettre', (m) => /[a-z]/i.test(m)], ['1 chiffre', (m) => /\d/.test(m)]], MAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const reproche = (id) => `<p class="erreur du-champ" id="${id}-dit" role="alert" hidden></p>`;
const champ = (id, nom, val, plus = '') => `<label class="champ" for="${id}"><span>${nom}</span><input id="${id}" value="${esc(val)}" autocapitalize="off" autocorrect="off" spellcheck="false" aria-describedby="${id}-dit" ${plus}${/autocomplete=/.test(plus) ? '' : ' autocomplete="off" data-1p-ignore data-lpignore="true"'}></label>`;
const adresse = (id, val, sorte) => champ(id, 'E-mail', val, `type="email" inputmode="email" enterkeyhint="next" maxlength="${seule ? 80 : 254}"${seule ? '' : ` name="email" autocomplete="${sorte}"`}`) + reproche(id);
const secret = (id, val, sorte) => `<div class="champ-secret">${champ(id, 'Mot de passe', val, 'enterkeyhint="go" ' + (seule ? 'class="secret" maxlength="40"' : `type="password" name="password" maxlength="72" autocomplete="${sorte}"`))}<button type="button" class="voir" aria-pressed="false" aria-controls="${id}">Voir</button></div>${reproche(id)}`;
const tete = (mot) => `<div class="entree-tete"><i class="place-nord" data-pose="derriere"></i><p class="mot-nord" aria-live="polite">${mot}</p></div>`;

const accordee = (nom, oui, texte) => `<label class="case-accord"><input type="checkbox" name="${nom}"${oui ? ' checked' : ''}><i>${icone('coche')}</i><span>${texte}</span></label>`, RESTE = 'Rester connecté sur cet appareil';
// un refus du serveur porte sa phrase ; tout le reste, c'est la connexion qui a coupé
const phraseDe = (e) => (typeof e.code === 'string' || typeof e.status === 'number' || typeof e.statut === 'number' ? String(e.message).replace(/(\p{L})'(?=\p{L})/gu, '$1’') : 'La connexion a coupé. Réessayez dans un instant.');
// Un reproche se lit en entier : au-dessus du bouton resté sous le pouce, et au-dessus du clavier, qui met un instant à s'ouvrir.
// Clavier ouvert, la page gagne sa hauteur en bas : sans cela, sur un petit écran, il n'y a plus rien à faire défiler.
const clavier = () => { const v = window.visualViewport, h = v && v.scale < 1.02 ? document.documentElement.clientHeight - v.height : 0; return h > 120 ? h : 0; };
const placer = (f) => { const e = f.closest('.entree'); if (e) e.style.paddingBottom = clavier() ? `${Math.ceil(clavier()) + 24}px` : ''; };
window.visualViewport?.addEventListener('resize', () => { const e = $('#espace .entree'); if (e && e.style.paddingBottom) placer(e); }); // il se referme : la page reprend sa taille
const decouvrir = (p) => { const voir = () => { if (!p.isConnected || p.hidden) return; placer(p); const v = window.visualViewport, bas = v ? v.offsetTop + v.height : innerHeight, r = p.getBoundingClientRect(), s = $('.bouton[type="submit"]', p.closest('form'))?.getBoundingClientRect(), mur = s && s.top > r.top && s.bottom < bas + 4 ? s.top - 18 : bas - 14, haut = (p.previousElementSibling || p).getBoundingClientRect().top - Math.max(0, $('#espace .tete')?.getBoundingClientRect().bottom || 0); const y = Math.min(r.bottom - mur, haut - 10); if (y > 1) scrollBy({ top: Math.ceil(y), behavior: calme.matches ? 'instant' : 'smooth' }); }; requestAnimationFrame(voir); setTimeout(voir, 420); };
// où le dire : sous le champ fautif, ou, sans champ, au-dessus du bouton. Un seul reproche à la fois
function dire(f, texte, c, plus = '') { taire(f); const p = (c && $(`#${c.id}-dit`, f)) || $('.erreur:not(.du-champ)', f); poser(p, esc(typo(texte)) + plus); p.hidden = false; if (c) { c.setAttribute('aria-invalid', 'true'); c.focus({ preventScroll: true }); } decouvrir(p); return p; }
function taire(f) { for (const p of $$('.erreur', f)) { p.hidden = true; p.textContent = ''; } for (const c of $$('[aria-invalid]', f)) c.removeAttribute('aria-invalid'); }
const motMail = (t) => (!t.trim() ? 'Il manque votre adresse e-mail.' : 'Cette adresse n’est pas complète. Exemple : prenom@exemple.fr'), motSecret = (m) => (!m ? 'Choisissez un mot de passe : 8 caractères au moins, avec une lettre et un chiffre.' : m.length < 8 ? 'Mot de passe trop court : 8 caractères au moins.' : new Blob([m]).size > 72 ? 'Mot de passe trop long : 72 caractères au plus.' : /[a-z]/i.test(m) ? 'Ajoutez un chiffre à votre mot de passe.' : 'Ajoutez une lettre sans accent à votre mot de passe.');
const OUBLI = '<a class="lien-simple" href="/forgot-password">Mot de passe oublié</a>';
let deja = ''; // l'adresse d'un compte qui existe déjà : elle suit la personne jusqu'à la connexion
const occuper = (f, oui) => { const b = $('.bouton[type="submit"]', f); if (!b) return; if (oui) b.setAttribute('aria-busy', 'true'); else b.removeAttribute('aria-busy'); f.classList.toggle('occupe', oui); };

// Entrée passe au champ suivant tant qu'il en reste un de vide. Au dernier, elle envoie.
const enchainer = (f) => f.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || e.isComposing || !e.target.matches('.champ input') || !e.target.value.trim()) return; const l = $$('.champ input', f).filter((x) => !x.closest('.part')), vide = l.slice(l.indexOf(e.target) + 1).find((x) => !x.value); if (vide) { e.preventDefault(); vide.focus(); } });
// Nord ne regarde pas le mot de passe. Enfin, presque.
function brancherSecret(r, ctx, id) {
  const c = $('#' + id, r), v = $('.voir', r); let vu = false;
  c.addEventListener('focus', () => { if (!vu) { ctx.humeur('cache', 1, 1e9); ctx.mot('Je ne regarde pas.'); } });
  c.addEventListener('blur', () => { if (!vu) { ctx.humeur('calme'); } });
  v.addEventListener('click', () => { vu = !vu; v.setAttribute('aria-pressed', vu); v.textContent = vu ? 'Cacher' : 'Voir'; if (seule) c.classList.toggle('secret', !vu); else c.type = vu ? 'text' : 'password'; ctx.humeur(vu ? 'guette' : 'cache', 1, 1e9); ctx.mot(vu ? 'Oh, pardon.' : 'Je ne regarde pas.'); c.focus({ preventScroll: true }); });
}
// où est le curseur dans le champ ? Nord le suit des yeux
const mesure = document.createElement('canvas').getContext('2d');
function suivreFrappe(r, ctx) {
  const vise = (c) => { if (!c.matches('input:not([type="checkbox"]),textarea')) return; if (c.matches('textarea')) { const b = c.getBoundingClientRect(); ctx.viser([b.left + b.width / 2, b.top + b.height / 2]); return; } const b = c.getBoundingClientRect(), st = getComputedStyle(c); mesure.font = st.font; ctx.viser([b.left + parseFloat(st.paddingLeft) + Math.min(b.width - 30, mesure.measureText((c.type === 'password' ? '•'.repeat(c.value.length) : c.value).slice(0, c.selectionStart ?? c.value.length)).width), b.top + b.height / 2]); };
  r.addEventListener('focusin', (e) => vise(e.target)); r.addEventListener('input', (e) => vise(e.target)); r.addEventListener('focusout', () => ctx.viser(null));
}
const refuser = (el, ctx) => { ctx.humeur('peine', 1, 1.4); if (!calme.matches) el.animate([0, -9, 8, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 380 }); };

// Le compte arrive du serveur, puis la porte s'ouvre. Où l'on voulait aller : un endroit de l'espace, ou une autre page du site.
async function entrerChezSoi(ctx, vers) { if (compte.la() && !compte.sien()) compte.oublier(); await (compte.la() ? compte.relire() : compte.charger()); const page = pageDuSite(vers); if (page) { location.assign(page); return; } choisirBase(true); ctx.ouvrir(compte.c); ctx.aller(vers || 'accueil', { arrivee: true, remplace: true }); }
const carte = (h, corps, plus = '') => `<div class="entree-pile">${tete(h[1])}<form class="carte-entree" novalidate><h1 tabindex="-1">${h[0]}</h1>${corps}</form>${plus}</div>`;
// la session est déjà ouverte : on ne redemande rien
const DEJA = () => carte(['Vous êtes déjà connecté.', 'Je vous reconnais.'], '<p class="entree-dit">Votre espace vous attend.</p><p class="erreur" role="alert" hidden></p><button class="bouton plein-large" type="submit"><span>Ouvrir mon espace</span></button><p class="entree-bas seul"><button type="button" class="lien-simple" data-changer-compte>Changer de compte</button></p>');
function monterDeja(r, ctx, vers) {
  const f = $('form', r), err = $('.erreur', r); let ecrire1 = null; const fermer = (x) => { ecrire1 = suspendu(f, ctx, x.message, null); }; setTimeout(() => ecrire1 || ctx.humeur('salue'), calme.matches ? 0 : 520);
  if (!compte.la()) { if (ctx.ferme) { const x = ctx.ferme; ctx.ferme = null; fermer(x); } else appeler('/api/auth/me').catch((x) => { if (x.code === 'suspendu' && f.isConnected && !ecrire1) fermer(x); else if (!connecte() && f.isConnected) ctx.rafraichir(); }); } // la session tient encore, mais le compte est peut-être fermé
  f.addEventListener('submit', async (e) => { e.preventDefault(); if (f.classList.contains('occupe')) return; if (ecrire1) { ecrire1(); return; } err.hidden = true; occuper(f, true); try { await entrerChezSoi(ctx, vers); } catch (x) { occuper(f, false); if (!connecte()) { ctx.rafraichir(); ctx.mot('Reconnectez-vous,\nça faisait longtemps.'); return; } if (x.code === 'suspendu') { occuper(f, false); fermer(x); return; } err.textContent = typo(phraseDe(x)); err.hidden = false; refuser(f, ctx); } });
  $('[data-changer-compte]', r)?.addEventListener('click', async () => { await compte.vider().catch(() => {}); await oublierAppareil(); await logout(); compte.oublier(); ctx.rafraichir(); });
}
// Un compte suspendu n'ouvre plus rien, sauf une chose : écrire à l'équipe, et lire ce qu'elle répond.
// `clefs` : l'adresse et le mot de passe que l'on vient de taper ; sans eux, la session encore ouverte dans ce navigateur.
function suspendu(f, ctx, phrase, clefs) {
  const quand = (t) => new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Paris' }).format(new Date(/([zZ]|[+-]\d\d:?\d\d)$/.test(t) ? t : t + 'Z')).replace(/^1 (?=\D)/, '1er ').replace(/(\d\d):(\d\d)/, (_, h, m) => `${+h} h ${m}`);
  let passe = '', fil = null, dernier = ''; const [, motif, fin] = /^Ce compte est suspendu\.\s*(?:Motif : (.*?))?\s*(?:Il rouvrira le ([^.]*)\.)?$/s.exec(phrase) || [];
  // la clé donnée à la porte dure une heure : passé ce temps, on la redemande une fois
  const avec1 = async (g) => { for (let i = 0; ; i++) { if (clefs && !passe) passe = (await envoyer('/api/community/messages-equipe/acces', { email: clefs.mail, password: clefs.mdp })).access_token; try { return await g({ passe }); } catch (x) { if (x.statut !== 401 || !clefs || i) throw x; passe = ''; } } };
  const lire = async () => { const l = (await avec1((o) => appeler('/api/community/messages-equipe', o))).conversations; fil = l.find((x) => x.etat === 'ouverte') || l.find((x) => x.sujet === 'Compte suspendu') || null; };
  poser(f, `<h1 tabindex="-1">Votre compte est suspendu.</h1><p class="entree-dit">${motif ? `<b>Motif :</b> ${esc(motif)}` : 'L’équipe a fermé ce compte pour le moment.'}</p>${fin ? `<p class="entree-dit">Il rouvre tout seul le <b>${esc(fin)}</b>.</p>` : ''}<ol class="entree-fil" role="log" aria-label="Vos messages avec l’équipe" hidden></ol><label class="champ long" for="s-texte"><span>Votre message à l’équipe</span><textarea id="s-texte" rows="4" maxlength="5000"></textarea></label><p class="erreur" role="alert" hidden></p><p class="entree-ok" role="status" hidden></p><button class="bouton plein-large" type="submit"><span>Écrire à l’équipe</span></button><p class="entree-bas seul"><button type="button" class="lien-simple" data-retour-connexion>${clefs ? 'Retour à la connexion' : 'Se déconnecter'}</button></p>`);
  const champ1 = $('textarea', f), err = $('.erreur', f), ok = $('.entree-ok', f), montrer = () => { if (!f.isConnected) return; const l = $('.entree-fil', f), m = fil ? fil.messages.slice(-8) : [], d = m[m.length - 1], cle = d ? fil.id + '/' + d.id : ''; if (cle === dernier) return; dernier = cle; l.hidden = !m.length; poser(l, m.map((x) => `<li class="${x.de === 'moi' ? 'moi' : 'equipe'}"><b>${x.de === 'moi' ? 'Vous' : 'L’équipe'}</b><small>${quand(x.le)}</small><p>${esc(x.texte)}</p></li>`).join('')); l.scrollTop = l.scrollHeight; if (d?.de === 'equipe') { ok.hidden = true; if (fil.non_lus) avec1((o) => envoyer(`/api/community/messages-equipe/${fil.id}/lu`, { jusqu_a: d.id }, o)).catch(() => {}); } };
  ctx.humeur('peine', 1, 2); ctx.mot('On peut en parler.'); $('h1', f).focus({ preventScroll: true }); lire().then(montrer, () => { /* on réessaiera au moment d'écrire */ });
  const guet = setInterval(() => { if (!f.isConnected) clearInterval(guet); else if (!document.hidden && !f.classList.contains('occupe')) lire().then(montrer, () => {}); }, 15e3); // la réponse arrive pendant qu'on est là
  $('[data-retour-connexion]', f).addEventListener('click', async () => { clearInterval(guet); if (!clefs) { await oublierAppareil(); await logout(); } ctx.rafraichir(); });
  return async () => { const texte = champ1.value.trim(); ok.hidden = err.hidden = true; if (!texte) { err.textContent = 'Écrivez d’abord votre message.'; err.hidden = false; champ1.focus(); return; } occuper(f, true); try { if (!dernier) await lire(); await avec1((o) => envoyer('/api/community/messages-equipe', { texte, ...(fil ? { id: fil.id } : { sujet: 'Compte suspendu' }) }, o)); champ1.value = ''; poser(ok, 'C’est envoyé. La réponse s’affichera ici. Pour la lire plus tard, revenez vous connecter.'); ok.hidden = false; ctx.humeur('joie'); await lire().then(montrer, () => {}); } catch (x) { err.textContent = typo(phraseDe(x)); err.hidden = false; refuser(f, ctx); } occuper(f, false); };
}

export const connexion = {
  explique: () => (seule ? 'C’est une maquette : rien n’est envoyé, rien n’est gardé.' : 'Votre e-mail, votre mot de passe,\net c’est ouvert.'),
  titre: 'Se connecter', sortie: ['Retour à la présentation', 'Retour'], plein: true, nu: true, classe: 'entree', monde: () => null,
  bande: (c, ...ou) => (!seule && connecte() ? DEJA() : carte(ou[0] === 'equipe' ? ['Écrire à l’équipe', 'Connectez-vous, je vous y emmène.'] : ['Vous revoilà !', 'Vous m’avez manqué.'], `${adresse('c-mail', seule ? 'camille@exemple.fr' : deja, 'username')}${secret('c-mdp', seule ? 'maquette1' : '', 'current-password')}
      ${seule ? '' : accordee('reste', false, RESTE)}<p class="erreur" role="alert" hidden></p>
      <button class="bouton plein-large" type="submit"><span>Me connecter</span></button>
      <p class="entree-bas">${seule ? '<button type="button" class="lien-simple" data-oubli>Mot de passe oublié ?</button>' : '<a class="lien-simple" href="/forgot-password">Mot de passe oublié ?</a>'}<button type="button" class="lien-simple" data-vers="inscription">Créer mon compte</button></p>
      ${seule ? NOTE : ''}`)),
  monter(r, ctx, ...ou) { // connexion/regles : une fois entré, on arrive là où l'on voulait aller
    const vers = ou.join('/'); if (!seule && connecte()) { monterDeja(r, ctx, vers); return; }
    const f = $('form', r), mail = $('#c-mail', r), mdp = $('#c-mdp', r); let ecrire1 = null; if (deja) { deja = ''; if (matchMedia('(hover:hover)').matches) setTimeout(() => mdp.focus({ preventScroll: true }), 60); } brancherSecret(r, ctx, 'c-mdp'); suivreFrappe(r, ctx); enchainer(f); setTimeout(() => ctx.humeur('salue'), calme.matches ? 0 : 520);
    $('[data-oubli]', r)?.addEventListener('click', () => { ctx.mot('Un lien par e-mail, et c’est réparé.'); ctx.humeur('montre', -1); });
    const reprocher = (dit, el, plus) => { dire(f, dit, el, plus); refuser(f, ctx); };
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); if (f.dataset.va || f.classList.contains('occupe')) return; if (ecrire1) { ecrire1(); return; } taire(f);
      if (!MAIL.test(mail.value.trim())) { reprocher(motMail(mail.value), mail); return; } if (seule ? mdp.value.length < 8 : !mdp.value) { reprocher(seule ? 'Le mot de passe fait au moins 8 caractères.' : 'Il manque votre mot de passe.', mdp); return; }
      if (!seule) {
        occuper(f, true); try { compte.oublier(); await login(mail.value.trim(), mdp.value, !!$('[name="reste"]', f)?.checked); } catch (x) { occuper(f, false); if (x.code === 'suspendu') { ecrire1 = suspendu(f, ctx, x.message, { mail: mail.value.trim(), mdp: mdp.value }); return; } if (x.code === 'identifiants') reprocher('Adresse e-mail ou mot de passe incorrect.', mdp, `<span class="erreur-liens">${OUBLI}</span>`); else reprocher(phraseDe(x)); return; }
        try { await compte.charger(); } catch (x) { occuper(f, false); reprocher(phraseDe(x)); return; } occuper(f, false);
      }
      f.dataset.va = 1; mdp.blur(); const b = $('.bouton', f); b.classList.add('fait'); b.innerHTML = icone('coche') + '<span class="invisible">C’est bon</span>'; ctx.humeur('joie'); ctx.mot('On y va !'); await attendre(calme.matches ? 0 : seule ? 760 : 420);
      if (!seule) { await entrerChezSoi(ctx, vers).catch((x) => { delete f.dataset.va; b.classList.remove('fait'); poser(b, '<span>Me connecter</span>'); reprocher(phraseDe(x)); }); return; }
      ctx.ouvrir(relire() || ancien(ctx.mondeChoisi() || 'crypto')); ctx.aller(vers || 'accueil', { arrivee: true, remplace: true }); // Retour ne repasse pas par la connexion
    });
    f.addEventListener('input', () => taire(f));
  },
};

const NIVEAUX = [['Je débute', 'L’essentiel, sans jargon. Nord vous guide.'], ['J’ai les bases', 'Les vrais mots, expliqués quand il faut.'], ['Je trade déjà', 'Des chiffres et des tableaux. Peu de phrases.']];
const BUTS = [['comprendre', 'Comprendre comment ça marche', 'Votre accueil s’ouvre sur votre parcours.'], ['tester', 'Tester mes idées sans risque', 'Votre accueil s’ouvre sur votre stratégie et vos actifs.'], ['suivre', 'Suivre ce qui m’intéresse', 'Votre accueil s’ouvre sur ce qui bouge.']];
export { NIVEAUX, BUTS };
const bonjour = horloge.bonjour;
// un prénom : de deux à dix-huit caractères, comme « Jo » ou « L’ami »
export const nomValable = (t) => /^[A-Za-zÀ-ÿ0-9_.\-'’ ]{2,18}$/.test(t.trim()) && /[A-Za-zÀ-ÿ0-9]/.test(t), MANQUE_NOM = 'De 2 à 18 lettres ou chiffres.';
const nom = (q) => champ('i-pseudo', 'Prénom ou pseudo', q.pseudo, 'maxlength="18" enterkeyhint="next"') + reproche('i-pseudo'), motNom = (q) => ['i-pseudo', q.pseudo.trim() ? MANQUE_NOM : 'Écrivez un prénom, ou le nom que vous voulez.'];
const apercu = (salut, q, plus = '') => `<div class="apercu" aria-hidden="true"><span>${salut}</span><b></b><p>${q.mondes.map((x) => `<i>${icone(x)}</i>`).join('')}${plus}</p></div>`;
// Ce que l'on ne demande plus : ce qui amène la personne, et son rythme. Qui débute arrive sur son parcours ; les autres, sur ce qui bouge et sur leurs actifs.
// Le rythme est celui choisi dans la présentation, sinon quelques semaines : des bougies d'un jour, que tous les actifs ont. Les deux se changent dans Mon espace.
const SAGES = ['comprendre', 'suivre', 'suivre'], butDe = (q) => q.but || SAGES[q.niveau];
const ETAPES = {
  monde: { id: 'monde', mot: (q) => (q.mondes.length ? monde(q.mondes[q.mondes.length - 1]).mot : 'Touchez ce\nqui vous plaît.'), h: 'Qu’est-ce qui vous attire ?', d: 'Un seul ou plusieurs. Tout se change plus tard.',
    corps: (q) => `<div class="tuiles-monde">${MONDES.map((m) => `<label style="--c:${m.couleur};--cc:${m.clair}"><input type="checkbox" name="monde" value="${m.id}"${q.mondes.includes(m.id) ? ' checked' : ''}><i>${icone(m.id)}</i><b>${m.id === 'or' ? 'Or et matières' : m.nom}</b></label>`).join('')}<button type="button" class="tuile-hesite">Je ne sais pas encore</button></div>`,
    pret: (q) => q.mondes.length > 0, manque: 'Touchez au moins un marché.' },
  // une touche suffit : elle répond, et passe à la suite
  niveau: { id: 'niveau', mot: () => 'On a tous\ncommencé.', h: 'Où en êtes-vous ?', d: 'Tout le site s’adapte : les mots, les écrans, les leçons.',
    corps: (q) => NIVEAUX.map(([t, d], i) => `<button type="button" class="choix-ligne" data-niveau="${i}" aria-pressed="${q.niveau === i}"><span><b>${t}</b><small>${d}</small></span><i>${icone('fleche')}${icone('coche')}</i></button>`).join(''), pret: () => true },
  compte: { id: 'compte', mot: (q) => ['On ira doucement.', 'Parfait,\non accélère.', 'Oh !\nUn habitué.'][q.niveau] || 'Enchanté !\nMoi, c’est Nord.', h: 'Votre compte', d: 'Votre e-mail et votre mot de passe le rouvrent sur tous vos appareils.',
    corps: (q) => `${nom(q)}${adresse('i-mail', q.mail, 'email')}${secret('i-mdp', q.mdp, 'new-password')}<ul class="seuils">${SEUILS.map(([t]) => `<li>${icone('coche')}${t}</li>`).join('')}</ul>${seule ? NOTE : accordee('reste', q.reste, RESTE)}`,
    pret: (q) => nomValable(q.pseudo) && MAIL.test(q.mail.trim()) && SEUILS.every(([, f]) => f(q.mdp)), fautif: (q) => (!nomValable(q.pseudo) ? motNom(q) : MAIL.test(q.mail.trim()) ? ['i-mdp', motSecret(q.mdp)] : ['i-mail', motMail(q.mail)]) },
  accord: { id: 'accord', mot: () => 'Dernière chose.', h: 'On se met d’accord', d: 'Gratuit, sans carte bancaire. Ici, l’argent est fictif et rien n’est un conseil d’investissement.',
    corps: (q) => `${accordee('age', q.age, 'J’ai 18 ans ou plus.')}${accordee('cgu', q.cgu, seule ? 'J’accepte les conditions d’utilisation.' : 'J’accepte les conditions d’utilisation et la politique de confidentialité.')}<p class="lire-deux"><a class="lien-simple lire-cgu" href="${SITE}/cgu" target="_blank" rel="noopener">${seule ? 'Lire les conditions d’utilisation' : 'Lire les conditions'}</a>${seule ? '' : '<a class="lien-simple lire-cgu" href="/politique-de-confidentialite" target="_blank" rel="noopener">Lire la confidentialité</a>'}</p>`, pret: (q) => q.age && q.cgu, manque: 'Il reste une case à cocher.', manquent: 'Les deux cases sont à cocher, par vous.' },
  prenom: { id: 'prenom', mot: () => 'Enchanté !\nMoi, c’est Nord.', h: 'Comment vous appelle-t-on ?', d: 'Un prénom ou un pseudo.', corps: (q) => nom(q) + apercu(bonjour(), q), pret: (q) => nomValable(q.pseudo), fautif: motNom },
};
// Les leçons lues sans compte suivent dans celui que l'on crée : la fin d'une leçon le promet. Une seule fois : elles sont à lui, pas au suivant qui s'inscrirait ici.
const luesSansCompte = () => { const v = relire(); return v && !v.vrai && !v.neuf && v.luesLe ? v : null; };
const reprendreLues = (c, v) => { if (!v) return; for (const n of Object.keys(v.luesLe).map(Number)) { if (!c.lues.includes(n)) c.lues.push(n); (c.luesLe ||= {})[n] = v.luesLe[n]; if (v.courtes?.[n] >= 0) (c.courtes ||= {})[n] = v.courtes[n]; } delete v.luesLe; delete v.courtes; garder(v); };
// Trois questions et deux accords pour un compte neuf. Un compte d'avant ne dit que ce qui manque, sans redonner ses clés : « Plus tard » ne revient pas à chaque visite.
const NEUF = [ETAPES.monde, ETAPES.niveau, ETAPES.compte, ETAPES.accord], CONNAITRE = [ETAPES.monde, ETAPES.niveau, ETAPES.prenom];
const PLUS_TARD = (c) => 'tdb_questions_' + c.id; let reportee = 0; export const dejaDit = (c) => { try { return reportee === c.id || !!localStorage.getItem(PLUS_TARD(c)); } catch { return false; } };
const reporter = (c) => { reportee = c.id; try { localStorage.setItem(PLUS_TARD(c), '1'); } catch { /* tant pis */ } };
const questionner = (complete, L, fin = L.length - 1) => ({
  titre: complete ? 'Faisons connaissance' : 'Créer mon compte', sortie: complete ? ['Retour à la présentation', 'Retour'] : ['Quitter l’inscription', 'Quitter'], question: () => courante, plein: true, nu: true, classe: 'entree', monde: () => null,
  bande: () => (!complete && !seule && connecte() ? DEJA() : `<div class="entree-pile">${tete(`${bonjour()} !`)}<form class="carte-entree suite" novalidate><div class="etapes"><button type="button" class="rond-clair" data-recul aria-label="Question précédente">${icone('retour')}</button><div class="jauge" role="progressbar" aria-label="Avancement" aria-valuemin="1" aria-valuemax="${L.length}">${'<i></i>'.repeat(L.length)}</div></div><div class="etape-cadre"><div class="etape-zone"></div><p class="erreur" role="alert" hidden></p></div><button class="bouton plein-large" type="submit"><span>Continuer</span></button>${complete ? '<p class="entree-bas seul"><button type="button" class="lien-simple" data-plus-tard>Plus tard</button></p>' : ''}</form></div>`),
  monter(r, ctx, ...ou) {
    const vers = ou.join('/') || 'accueil'; if (!complete && !seule && connecte()) { monterDeja(r, ctx, ''); return; }
    const b = complete ? null : reprendre(), s = (ctx.revient && history.state) || {}, debut = b ? borne(s.question ?? b.k, 0, b.k) : 0; // on revient : la même question, les mêmes réponses
    const q = { mondes: b ? [...b.mondes] : ctx.mondeChoisi() ? [ctx.mondeChoisi()] : [], pseudo: b ? b.pseudo : complete ? (ctx.c.pseudo === 'Vous' ? '' : ctx.c.pseudo) : seule ? 'Camille' : '', niveau: b ? b.niveau : null, rythme: b ? b.rythme : ctx.rythmeChoisi() || 'semaines', but: b ? b.but : '', mail: seule ? 'camille@exemple.fr' : '', mdp: seule ? 'maquette1' : '', age: false, cgu: false, reste: false, temps: 'court' }, noterEtape = (n) => { if (!complete) garderBrouillon(q, n); }; let k = 0, bouge = false, attend = 0, salut = 0;
    const f = $('form', r), zone = $('.etape-zone', r), jauge = $('.jauge', r), suite = $('.bouton', f), recul = $('[data-recul]', r); suivreFrappe(r, ctx); enchainer(f);
    const seuils = () => { const li = $$('.seuils li', zone); SEUILS.forEach(([, t], i) => li[i] && li[i].classList.toggle('oui', t(q.mdp))); }, pret = () => suite.classList.toggle('pale', !L[k].pret(q));
    const page = (e) => `<h1 tabindex="-1">${e.h}</h1><p class="etape-dit">${e.d}</p><div class="etape-corps">${e.corps(q)}</div>`, cadre = $('.etape-cadre', r);
    // la carte garde une seule hauteur, celle de la question la plus longue : le bouton ne bouge plus d'une question à l'autre. Là où une touche suffit, les réponses prennent sa place
    const caler = () => { if (!f.isConnected || !f.contains(cadre)) return; const touche = f.classList.contains('touche'), x = document.createElement('div'); f.classList.remove('touche'); x.className = 'carte-entree mesure'; x.style.width = f.offsetWidth + 'px'; x.setAttribute('aria-hidden', 'true'); x.inert = true; f.parentNode.append(x); let h = 0; for (const e of L) { poser(x, `<div class="etape q-${e.id}">${page(e).replace(/ (id|for|aria-controls|name)="/g, ' data-$1="')}</div>`); h = Math.max(h, x.firstElementChild.offsetHeight); } x.remove(); h = Math.ceil(h); f.style.setProperty('--h', h + 'px'); f.style.setProperty('--b', suite.offsetHeight + parseFloat(getComputedStyle(suite).marginTop) + 'px'); const trop = Math.ceil(f.getBoundingClientRect().bottom + scrollY + parseFloat(getComputedStyle(f.closest('.entree')).paddingBottom) - innerHeight); if (trop > 0) f.style.setProperty('--h', Math.max(0, h - trop) + 'px'); f.classList.toggle('touche', touche); }; // sur un tout petit écran, le bouton reste visible quand la question le permet
    // le prénom s'écrit en grand, tel qu'il accueillera la personne chez elle
    const ecrireNom = (ou, depart) => { const b = $('.apercu b', ou); if (!b) return; const l = [...q.pseudo.trim()], la = [...b.children]; let i = 0; while (i < l.length && la[i] && la[i].dataset.l === l[i]) i++; la.slice(i).forEach((x) => x.remove()); l.slice(i).forEach((c, j) => { const s = document.createElement('i'); s.dataset.l = c; s.textContent = c === ' ' ? '\u00a0' : c; b.append(s); if (!calme.matches) s.animate([{ transform: 'translateY(60%) rotate(9deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 360, delay: depart ? 200 + j * 50 : j * 28, easing: 'cubic-bezier(.3,1.6,.5,1)', fill: 'backwards' }); }); b.style.fontSize = ''; const place = b.parentNode.clientWidth - 2 * parseFloat(getComputedStyle(b.parentNode).paddingLeft), r = place / b.offsetWidth; if (r < 1) b.style.fontSize = parseFloat(getComputedStyle(b).fontSize) * r * .98 + 'px'; };
    function montrer(n, sens) {
      const e = L[n]; k = courante = n; noterEtape(n); const vieux = zone.firstElementChild, neuf = document.createElement('div'); neuf.className = 'etape q-' + e.id; poser(neuf, page(e)); f.classList.toggle('touche', e.id === 'niveau');
      jauge.setAttribute('aria-valuenow', n + 1); [...jauge.children].forEach((x, i) => x.classList.toggle('on', i <= n)); $('span', suite).textContent = n < fin ? 'Continuer' : complete ? 'Ouvrir mon espace' : 'Créer mon compte'; taire(f); recul.setAttribute('aria-label', n ? 'Question précédente' : 'Revenir à la présentation'); recul.hidden = complete && !n;
      if (vieux && !calme.matches) { vieux.classList.add('part'); vieux.inert = true; zone.append(neuf); relayer([vieux], [neuf], sens, () => vieux.remove()); } else zone.replaceChildren(neuf);
      ecrireNom(neuf, true); if (e.id === 'compte') { brancherSecret(neuf, ctx, 'i-mdp'); seuils(); } pret(); ctx.mot(e.mot(q)); if (sens) { const p = $('.champ input', neuf); (p && matchMedia('(hover:hover)').matches ? p : $('h1', neuf)).focus({ preventScroll: true }); if (scrollY > 40) scrollTo({ top: 0, behavior: 'instant' }); }
    }
    const avancer = () => { montrer(k + 1, 1); ctx.etape(k, true); };
    zone.addEventListener('input', (e) => {
      const c = e.target; if (c.id === 'i-pseudo') { q.pseudo = c.value; ecrireNom(zone); clearTimeout(salut); salut = setTimeout(() => { if ($('#i-pseudo', zone) && nomValable(q.pseudo) && !bouge && document.activeElement?.id !== 'i-mdp') { const nom = q.pseudo.trim(); ctx.mot([...nom].length > 11 ? 'Enchanté !' : `Enchanté,\n${nom} !`); ctx.humeur('salue'); } }, 750); } else if (c.id === 'i-mail') q.mail = c.value; else if (c.id === 'i-mdp') { q.mdp = c.value; seuils(); }
      else if (c.name === 'reste') q.reste = c.checked; else if (c.name === 'age' || c.name === 'cgu') { q[c.name] = c.checked; if (q.age && q.cgu) { ctx.humeur('joie'); ctx.mot('Tout est prêt.'); } }
      else if (c.name === 'monde') { q.mondes = c.checked ? [...q.mondes, c.value] : q.mondes.filter((x) => x !== c.value); const v = c.checked ? c.value : q.mondes[q.mondes.length - 1]; if (v) { ctx.teindre(monde(v), c.closest('label')); ctx.humeur('joie'); ctx.mot(monde(v).mot); } }
      noterEtape(k); pret(); taire(f);
    });
    zone.addEventListener('click', (e) => {
      const n = e.target.closest('[data-niveau]'); if (n) { if (attend || n.closest('.part')) return; q.niveau = +n.dataset.niveau; for (const x of $$('[data-niveau]', zone)) x.setAttribute('aria-pressed', x === n); ctx.humeur(['doux', 'fier', 'surprise'][q.niveau]); noterEtape(k); attend = setTimeout(() => { attend = 0; avancer(); }, calme.matches ? 0 : 240); return; } // le temps de voir sa réponse se cocher
      if (!e.target.closest('.tuile-hesite')) return; q.mondes = ['europe']; for (const c of $$('[name="monde"]', zone)) c.checked = c.value === 'europe'; ctx.teindre(monde('europe'), e.target); ctx.humeur('montre', -1); ctx.mot('Commençons par l’Europe.'); noterEtape(k); pret(); taire(f);
    });
    // la flèche et la touche Retour font la même chose : une question en arrière, sans rien perdre
    recul.addEventListener('click', () => { if (bouge || attend) return; if (!k) { ctx.sortir(); return; } const seul = () => { attend = 0; montrer(k - 1, -1); ctx.etape(k); }; if (history.state && history.state.pousse) { attend = setTimeout(seul, 450); history.back(); } else seul(); });
    ctx.auRetour((e) => { clearTimeout(attend); attend = 0; if (bouge) return; const vers = borne(e.question | 0, 0, fin), trou = L.slice(0, vers).findIndex((x) => !x.pret(q)), n = trou < 0 ? vers : trou; if (n !== vers) ctx.etape(n); if (n !== k) montrer(n, Math.sign(n - k)); });
    f.addEventListener('submit', async (e) => {
      e.preventDefault(); if (bouge || attend || f.classList.contains('occupe')) return; const et = L[k]; if (!et.pret(q)) { const [ou, mot] = et.fautif ? et.fautif(q) : [null, et.manquent && !q.age && !q.cgu ? et.manquent : et.manque]; dire(f, mot, ou && $('#' + ou, zone)); refuser(f, ctx); return; }
      if (k < fin) { avancer(); return; } q.niveau ??= 0; const dit = { mondes: [...q.mondes], ici: q.mondes[0], niveau: q.niveau, rythme: q.rythme, but: butDe(q) };
      if (complete) { Object.assign(ctx.c, dit, { pseudo: q.pseudo.trim(), inconnu: false }); ctx.c.blocs = rangement(ctx.c); garder(ctx.c); ctx.inscrit(); ctx.ouvrir(ctx.c); ctx.aller(vers, { arrivee: true, remplace: true }); ctx.dire('Votre espace est prêt. Je vous fais visiter ?', ['Visiter', () => ctx.aller('accueil/visite')]); return; }
      if (!seule && !connecte()) { // le compte se crée d'abord : on n'installe rien pour un compte refusé
        occuper(f, true); try { compte.oublier(); await register(q.mail.trim(), q.mdp, undefined, q.pseudo.trim(), { majeur: true, cguVersion: VERSION_CGU, rememberMe: q.reste }); } catch (x) { occuper(f, false); const ou = { email_pris: 'i-mail', email_invalide: 'i-mail', mdp_faible: 'i-mdp', prenom_invalide: 'i-pseudo' }[x.code], pris = x.code === 'email_pris'; if (ou) { const n = L.indexOf(ETAPES.compte), de = k; montrer(n, -1); if (history.state?.pousse && n < de) history.go(n - de); else ctx.etape(n); } if (pris) deja = q.mail.trim();
          dire(f, pris ? 'Cette adresse a déjà un compte.' : phraseDe(x), ou && $('.etape:not(.part) #' + ou, zone), pris ? '<span class="erreur-liens"><button type="button" class="lien-simple" data-vers="connexion">Me connecter</button>' + OUBLI + '</span>' : ''); refuser(f, ctx); return; }
        occuper(f, false);
      }
      // Nord ouvre la porte : le prénom en grand, et trois choses qui se cochent l'une après l'autre
      bouge = true; ctx.teindre(monde(q.mondes[0])); ctx.mot('J’installe\nvos affaires.'); ctx.humeur('cherche', 1, 1.5); const n = q.pseudo.trim();
      f.classList.add('installe'); f.style.minHeight = f.offsetHeight + 'px'; poser(f, `<h1 tabindex="-1">Votre compte est créé.</h1>${apercu('Bienvenue', q, '<em>10 000 €</em>')}<ul class="installe-liste">${[`Vos marchés : ${q.mondes.map((x) => monde(x).court).join(', ')}`, ['Vos leçons, depuis le début', 'Vos leçons, à votre niveau', 'Vos leçons, droit au but'][q.niveau], '10 000 € fictifs pour essayer'].map((x) => `<li>${icone('coche')}${x}</li>`).join('')}</ul>`); ecrireNom(f, true); $('h1', f).focus({ preventScroll: true });
      if (!calme.matches) { relayer([], [...f.children], 1); for (const li of $$('li', f)) { await attendre(330); li.classList.add('oui'); } ctx.humeur('joie'); await attendre(520); } else for (const li of $$('li', f)) li.classList.add('oui');
      if (!seule) { // le compte existe ; s'il tarde à arriver, on le redemande, sans rien refaire
        const suite1 = async () => { await compte.charger(); const c = compte.c; regler(c, { ...dit, inconnu: false }); c.blocs = rangement(c); reprendreLues(c, luesSansCompte()); garder(c); jeterBrouillon(); ctx.inscrit(); choisirBase(true); ctx.ouvrir(c); ctx.visiter(); ctx.aller('accueil', { arrivee: true, remplace: true }); };
        const essayer = () => suite1().catch((x) => { poser(f, `<h1 tabindex="-1">Votre compte est créé.</h1><p class="entree-dit">${esc(typo(phraseDe(x)))}</p><button type="button" class="bouton plein-large" data-encore>Ouvrir mon espace</button>`); $('h1', f).focus({ preventScroll: true }); $('[data-encore]', f).addEventListener('click', (y) => { y.currentTarget.setAttribute('aria-busy', 'true'); essayer(); }); }); await essayer(); return;
      }
      const c = nouveau({ ...q, ...dit, pseudo: n }); reprendreLues(c, luesSansCompte()); jeterBrouillon(); ctx.inscrit(); ctx.ouvrir(c); garder(c); ctx.visiter(); ctx.aller('accueil', { arrivee: true, remplace: true }); // et Nord fait visiter, cette fois seulement
    });
    if (b && q.mondes.length) ctx.teindre(monde(q.mondes[q.mondes.length - 1])); montrer(debut, 0); caler(); document.fonts?.ready.then(caler); addEventListener('resize', caler); if (debut) ctx.mot('On reprend\noù vous en étiez.'); setTimeout(() => ctx.humeur('salue'), calme.matches ? 0 : 900);
    $('[data-plus-tard]', r)?.addEventListener('click', () => { reporter(ctx.c); ctx.aller(vers, { arrivee: true, remplace: true }); });
    return () => { removeEventListener('resize', caler); clearTimeout(salut); clearTimeout(attend); };
  },
});
export const inscription = questionner(false, NEUF), connaissance = questionner(true, CONNAITRE);
