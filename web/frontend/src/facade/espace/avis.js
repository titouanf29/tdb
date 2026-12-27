// Autour des avis : où mène un avis, l'heure qu'on lui donne, l'adresse à confirmer, prévenir sur cet appareil, et les félicitations de Nord.
import { $, esc, typo, poser } from './commun.js';
import { icone } from '../cases.js';
import { filtrer } from './marches.js';
import { epure, brut } from './simple.js';
import { compte } from '../donnees/compte.js';
import { appeler, envoyer } from '../donnees/reseau.js';
import { dateDe } from '../donnees/avis.js';
import { adresseDe, seule } from '../adresses.js';
import { estIos } from '../../lib/installation.ts';

/* ---------- où mène un avis ---------- */
// Les avis gardés en base portent les adresses d'avant : on les traduit vers l'écran neuf quand il existe, vers la page du site sinon.
const ECRAN = { '/dashboard': 'accueil', '/': 'accueil', '/markets': 'marches', '/assistant': 'nord', '/strategie': 'regles', '/wallet': 'accueil/actifs', '/learn/missions': 'accueil/missions', '/actifs': 'marches', '/cours': 'apprendre' };
/** { vers } : un écran de l'espace ; { page } : une page du site ; null : nulle part. */
export function versDe(lien, n) {
  let u; try { u = new URL(lien, location.origin); } catch { return null; } if (!lien || u.origin !== location.origin) return null;
  const p = u.pathname.replace(/(.)\/+$/, '$1'), q = (k) => u.searchParams.get(k), page = { page: p + u.search }, m = /^\/espace(?:\/(.*))?$/.exec(p); if (m) return { vers: m[1] || 'accueil' };
  // une ligne fermée par son stop : l'actif, où l'on voit ce qu'elle a donné
  const f = n && /^position:(\d+)$/.exec(n.cle), l = f && compte.c?.fermees.find((x) => String(x.n) === f[1] || x.ids?.some((y) => String(y) === f[1])); if (l) return { vers: 'actif/' + l.id };
  if (p === '/analysis') return { vers: q('symbol') ? 'actif/' + encodeURIComponent(q('symbol')) : 'marches' };
  if (p === '/favorites') return { vers: 'marches', avant: () => filtrer('suivis') };
  if (p === '/support') return { vers: +q('ticket') ? 'equipe/' + +q('ticket') : q('nouveau') || q('actif') ? 'equipe/nouveau' + (q('actif') ? '/' + encodeURIComponent(q('actif')) : '') : 'equipe' };
  if (p === '/settings' && q('section') === 'notifications') return { vers: 'moi/avis' };
  if (p === '/trading' && !u.search) return { vers: 'jouer' };
  if (p === '/learn') { const k = q('lecon'), x = /^serie\/lecon-(\d+)$/.exec(k || ''); return x ? { vers: 'lecon/' + x[1] } : k ? page : { vers: 'apprendre' }; }
  return Object.hasOwn(ECRAN, p) && !u.search ? { vers: ECRAN[p] } : page;
}
/** L'adresse vraie d'un avis, pour un lien que l'on peut ouvrir dans un autre onglet. */
export const hrefDe = (lien, n) => { const v = versDe(lien, n); return v && (v.page || adresseDe(v.vers)); };
export function ouvrirLien(ctx, lien, n) { const v = versDe(lien, n); if (!v) return false; if (v.page) { location.assign(v.page); return true; } v.avant?.(); ctx.aller(v.vers); return true; }

/* ---------- l'heure ---------- */
const paris = (o) => { const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', ...o }); return { format: (t) => f.format(t).replace(/(^| )1 (?=\D)/, (_, a) => `${a}1er `) }; }, HEURE = paris({ hour: '2-digit', minute: '2-digit' }), JOUR = paris({ day: 'numeric', month: 'long' }), COURT = paris({ day: 'numeric', month: 'short' }), LONG = paris({ weekday: 'long', day: 'numeric', month: 'long' }), CLE = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' });
export const heureDe = (t) => { const [h, m] = HEURE.format(t).split(':'); return `${+h} h ${m}`; }, memeJour = (a, b) => CLE.format(a) === CLE.format(b);
export const depuis = (t, la = Date.now()) => { const m = (la - t) / 6e4; return !Number.isFinite(m) ? '' : m < 1 ? 'à l’instant' : m < 60 ? `il y a ${Math.floor(m)} min` : m < 1440 && memeJour(t, la) ? `il y a ${Math.floor(m / 60)} h` : memeJour(t, la - 864e5) ? `hier, ${heureDe(t)}` : `le ${JOUR.format(t)}`; };
export const bref = (t, la = Date.now()) => (memeJour(t, la) ? heureDe(t) : COURT.format(t));
export const nomJour = (t, la = Date.now()) => (memeJour(t, la) ? 'Aujourd’hui' : memeJour(t, la - 864e5) ? 'Hier' : LONG.format(t).replace(/^./, (x) => x.toUpperCase()));
export { dateDe };

/* ---------- l'adresse à confirmer ---------- */
const TUE = 'tdb_bandeau_verif_ferme', tue = () => { try { return sessionStorage.getItem(TUE) === '1'; } catch { return false; } }; // la même clé que les autres pages : on ne le redit pas deux fois dans une visite
/** Une ligne en haut de l'accueil, tant que l'adresse n'est pas confirmée. Rien n'est bloqué. */
export const ligneAdresse = (c) => (!c.vrai || c.verifie || tue() ? '' : `<div class="a-confirmer" data-adresse><p><b>${brut(c) ? 'E-mail à confirmer' : 'Confirmez votre adresse e\u2060-\u2060mail.'}</b> <span>${brut(c) ? esc(c.email) : epure(c) ? 'Touchez le lien que nous vous avons envoyé.' : 'Elle sert à retrouver un mot de passe oublié.'}</span></p><button type="button" class="lien-simple" data-renvoyer>Renvoyer l’e-mail</button><button type="button" class="a-taire" data-taire aria-label="Masquer ce rappel">${icone('croix')}</button></div>`);
/** Le bouton « Renvoyer l'e-mail », ici et dans Mon espace. */
export function renvoyer(ctx, b) {
  if (b.hasAttribute('aria-busy')) return; b.setAttribute('aria-busy', 'true');
  envoyer('/api/auth/resend-verification', { email: ctx.c.email }).then(() => { b.textContent = 'E-mail envoyé'; b.disabled = true; ctx.dire('C’est parti. Regardez aussi dans les indésirables.'); }, (x) => ctx.dire(x.message)).finally(() => b.removeAttribute('aria-busy'));
}
export function brancherAdresse(r, ctx) { const l = $('[data-adresse]', r); if (!l) return; l.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if ('renvoyer' in b.dataset) renvoyer(ctx, b); else { try { sessionStorage.setItem(TUE, '1'); } catch { /* tant pis */ } l.remove(); $('h1', ctx.racine)?.focus({ preventScroll: true }); } }); }
/** On revient de sa boîte aux lettres : l'adresse est peut-être confirmée. */
export async function relireAdresse(ctx) {
  const c = ctx.c; if (!c?.vrai || c.verifie) return; const m = await appeler('/api/auth/me'); if (!m.email_verified || ctx.c !== c || c.verifie) return; c.verifie = true;
  for (const l of ctx.racine.querySelectorAll('[data-adresse]')) l.remove(); const p = $('.fe-moi:not(.part) .c-mail', ctx.racine); if (p) { poser(p, mailDit(c)); $('.c-renvoi', p.parentNode)?.remove(); } if (!brut(c)) ctx.humeur('joie'); ctx.dire('Votre adresse est confirmée.');
}
export const mailDit = (c) => `<b>${esc(c.email)}</b><small class="${c.verifie ? 'oui' : 'non'}">${c.verifie ? `${icone('coche')}Adresse confirmée` : 'Adresse à confirmer'}</small>`;

/* ---------- prévenir sur cet appareil, installer ---------- */
// Un site sans clés d'envoi ne propose rien : la ligne s'en va.
// Le module du site, chargé seulement quand on en a besoin : il traîne le reste de l'ancien client avec lui.
const pousse = () => import('../../lib/push.ts');
const DITS = {
  attend: ['…', ''], indisponible: ['Ce navigateur ne sait pas prévenir.', estIos() ? 'Sur iPhone, installez d’abord CaptenTDB sur l’écran d’accueil, puis ouvrez-le de là.' : ''],
  refuse: ['Refusé dans ce navigateur.', 'Pour changer d’avis, autorisez les notifications de CaptenTDB dans les réglages du navigateur.'], inactif: ['Même quand le site est fermé.', ''], actif: ['Oui, même quand le site est fermé.', ''],
};
export const ligneAppareil = () => (seule ? '' : `<li class="r-appareil" data-appareil="attend"><span><b>Sur cet appareil</b><small>…</small></span><label class="bascule"><input type="checkbox" data-pousser disabled aria-label="Me prévenir sur cet appareil"><i></i></label></li>`);
export function brancherAppareil(f, ctx) {
  const li = $('[data-appareil]', f); if (!li) return; const i = $('input', li), dit = $('small', li);
  const montrer = (etat) => { if (etat === 'non_configure') { li.remove(); return; } li.dataset.appareil = etat; const [a, b] = DITS[etat] || DITS.indisponible; dit.textContent = typo(brut(ctx.c) && etat !== 'refuse' ? ({ actif: 'Activé', inactif: 'Coupé', indisponible: 'Impossible dans ce navigateur' })[etat] || a : `${a} ${b}`.trim()); i.checked = etat === 'actif'; i.disabled = !['actif', 'inactif'].includes(etat); $('.bascule', li).hidden = i.disabled && etat !== 'attend'; };
  pousse().then((m) => m.etatPush()).then((x) => li.isConnected && montrer(x), () => montrer('indisponible'));
  i.addEventListener('change', async () => { const oui = i.checked; i.disabled = true; try { const m = await pousse(), x = oui ? await m.activerPush() : await m.desactiverPush(); montrer(x); if (oui) { ctx.dire(x === 'actif' ? 'C’est réglé. Je vous préviens ici, même site fermé.' : 'Votre navigateur n’a pas donné son accord.'); if (x === 'actif') ctx.humeur('joie'); } } catch { montrer(oui ? 'inactif' : 'actif'); ctx.dire('Cela n’a pas marché. Réessayez dans un instant.'); } });
}
/** En partant : cet appareil n'est plus prévenu pour ce compte. Deux secondes au plus, puis on part quand même. */
export const oublierAppareil = () => (seule || !('Notification' in window) || Notification.permission !== 'granted' ? Promise.resolve() : Promise.race([pousse().then((m) => m.oublierCetAppareil()).catch(() => {}), new Promise((f) => setTimeout(f, 2000))]));
/** En arrivant : redire au serveur que cet appareil est abonné. Jamais de demande d'accord ici. */
export const redireAppareil = () => { if (!seule && 'Notification' in window && Notification.permission === 'granted') pousse().then((m) => m.resynchroniserPush()).catch(() => {}); };

/* ---------- les félicitations ---------- */
// Nord les dit, une fois : les missions du jour finies, une série de jours. Que du vrai, venu du compte. Qui trade déjà n'en reçoit pas.
const PALIERS = [3, 7, 14, 30, 60, 100, 200, 365], COUPE = 'tdb_felicitations';
export function feliciter(ctx) {
  const c = ctx.c; if (!c?.vrai || brut(c)) return; try {
    if (localStorage.getItem(COUPE) === 'off') return; const jour = CLE.format(Date.now()), k = 'tdb_bravos_' + c.id, d = JSON.parse(localStorage.getItem(k) || '{}'), deja = d.jour === jour ? d.dits || [] : [], n = c.missions?.length || 0;
    const quoi = n && c.missions.every(Boolean) && !deja.includes('m') ? 'm' : PALIERS.includes(c.serie) && !deja.includes('s') ? 's' : ''; if (!quoi) return; const dit = quoi === 'm' ? `Vos ${n} missions du jour sont faites.\nBravo.` : `${c.serie} jours de suite.\nÇa devient une habitude.`;
    localStorage.setItem(k, JSON.stringify({ jour, dits: [...deja, quoi] })); ctx.humeur('applaudit', 1, 2.4); ctx.mot(dit); ctx.annoncer(dit);
  } catch { /* sans mémoire, on se tait plutôt que de se répéter */ }
}
