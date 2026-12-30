// Écrire à l'équipe : une vraie personne lit, une vraie personne répond. Une conversation se lit comme une messagerie, on répond en bas.
// Aucun délai n'est promis : on dit seulement où arrivera la réponse, et qui prévient.
import { $, $$, esc, poser, calme, typo } from './commun.js';
import { icone } from '../cases.js';
import { courrier } from '../donnees/avis.js';
import { epure, brut } from './simple.js';
import { depuis, bref, nomJour, heureDe, memeJour, dateDe } from './avis.js';
import { enPhrase } from '../imprevu.js';

const SUJETS = ['Un souci sur le site', 'Une question', 'Une idée'], EN_PLUS = ['Un actif qui manque', 'Mon compte'], SANS = "Message à l'équipe", MAX = 5000; // SANS : le sujet que le serveur donne lui-même
const brouillons = new Map(), bornes = new Map(); // ce qui est écrit et pas envoyé, et le premier message qui était neuf : rien ne se perd si l'on change d'écran
const large = matchMedia('(min-width:900px)');
// un lien écrit par l'équipe se touche ; tout le reste est du texte
const texteDe = (t) => esc(t).replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)»]/g, (u) => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https?:\/\/(www\.)?/, '')}</a>`);
const sujetDit = (f) => (f.sujet === SANS ? 'Votre message' : f.sujet === "Message de l'équipe" ? 'Un message de l’équipe' : f.sujet);
const champ = (cle, nom, rangs) => `<label class="eq-champ"><span class="invisible">${nom}</span><textarea data-texte="${cle}" rows="${rangs}" maxlength="${MAX}" placeholder="${nom}" enterkeyhint="enter">${esc(brouillons.get(cle) || '')}</textarea></label>`;

/* ---------- la liste ---------- */
const liste = (c, fils, la) => `<ul class="eq-l">${fils.map((f) => { const d = f.messages[f.messages.length - 1], t = dateDe(f.maj); return `<li><button type="button" data-vers="equipe/${f.id}"${f.id === la ? ' aria-current="true"' : ''} class="${f.non_lus ? 'neuf' : ''}"><span><b>${esc(sujetDit(f))}</b><small>${brut(c) ? bref(t) : depuis(t)}</small></span>${d ? `<span class="eq-bout">${d.de === 'moi' ? 'Vous : ' : ''}${esc(d.texte.replace(/\s+/g, ' ').slice(0, 90))}</span>` : ''}${f.non_lus ? `<i>${f.non_lus}<span class="invisible"> non lu${f.non_lus > 1 ? 's' : ''}</span></i>` : f.etat === 'fermee' ? '<small class="eq-regle">Réglé</small>' : ''}</button></li>`; }).join('')}</ul>`;

/* ---------- un nouveau message ---------- */
function nouveau(c, actif) {
  if (actif && !brouillons.has('nouveau')) brouillons.set('nouveau', `Il me manque cet actif : ${actif}`); const s = epure(c) ? SUJETS : [...SUJETS, ...EN_PLUS], pris = brouillons.get('sujet') || (actif ? EN_PLUS[0] : ''), l = pris && !s.includes(pris) && !brut(c) ? [...s, pris] : s;
  return `<form class="eq-neuf carte" novalidate><h2 tabindex="-1">${brut(c) ? 'Nouveau message' : 'Votre message'}</h2>${brut(c) ? `<label class="eq-sujet"><span>Sujet</span><input name="sujet" maxlength="120" value="${esc(pris)}" placeholder="Facultatif" autocomplete="off"></label>` : `<fieldset><legend>${epure(c) ? 'C’est à propos de quoi ?' : 'À propos de'}</legend><div class="eq-choix">${l.map((x) => `<label><input type="radio" name="sujet" value="${esc(x)}"${x === pris ? ' checked' : ''}><span>${esc(x)}</span></label>`).join('')}</div></fieldset>`}${champ('nouveau', epure(c) ? 'Écrivez comme ça vient.' : 'Votre message', 5)}<p class="erreur" role="alert" hidden></p><button type="submit" class="bouton"><span>Envoyer</span>${icone('envoyer')}</button></form>`;
}

/* ---------- une conversation ---------- */
function lignes(c, f) {
  const l = [], borne = bornes.get(f.id); let jour = null, qui = '';
  for (const m of f.messages) {
    const t = dateDe(m.le); if (m.id === borne) { l.push([`b${m.id}`, '<li class="eq-borne"><span>Nouveau</span></li>']); qui = ''; }
    if (brut(c)) { l.push([`m${m.id}`, `<li class="${m.de === 'moi' ? 'de-moi' : 'd-elle'}"><small>${memeJour(t, Date.now()) ? '' : bref(t) + ' '}${heureDe(t)}</small><b>${m.de === 'moi' ? 'Vous' : 'Équipe'}</b><p>${texteDe(m.texte)}</p></li>`]); continue; }
    if (!jour || !memeJour(jour, t)) { l.push([`j${m.id}`, `<li class="eq-jour"><span>${nomJour(t)}</span></li>`]); jour = t; qui = ''; }
    l.push([`m${m.id}`, `<li class="${m.de === 'moi' ? 'de-moi' : 'd-elle'}">${m.de === qui ? '' : `<b${m.de === 'moi' ? ' class="invisible"' : ''}>${m.de === 'moi' ? 'Vous' : 'L’équipe'}</b>`}<p>${texteDe(m.texte)}</p><small>${heureDe(t)}</small></li>`]); qui = m.de;
  }
  const d = f.messages[f.messages.length - 1]; if (f.etat === 'fermee') l.push(['fin', `<li class="eq-suite">${brut(c) ? 'Réglé.' : 'Cette conversation est réglée. Vous pouvez toujours répondre.'}</li>`]); else if (d?.de === 'moi') l.push([`e${d.id}`, `<li class="eq-suite">${brut(c) ? 'Envoyé. Réponse ici.' : 'C’est envoyé. La réponse arrivera ici, et la cloche vous préviendra.'}</li>`]);
  return l;
}
// le premier message neuf garde sa marque tant que l'on reste sur la conversation, même une fois lu
const borner = (f) => { if (!f.non_lus || bornes.has(f.id)) return; const n = f.messages.filter((m) => m.de === 'equipe').slice(-f.non_lus)[0]; if (n) bornes.set(f.id, n.id); };
const fil = (c, f, plusieurs) => (borner(f), `<div class="eq-conv${brut(c) ? ' serre' : ''}" data-fil="${f.id}"><div class="eq-tete">${plusieurs ? `<button type="button" class="rond-clair eq-retour retour-p" data-vers="equipe" aria-label="Toutes vos conversations">${icone('retour')}</button>` : ''}<h2 tabindex="-1">${esc(sujetDit(f))}</h2><button type="button" class="lien-simple" data-vers="equipe/nouveau">${epure(c) ? 'Parler d’autre chose' : 'Nouveau sujet'}</button></div><div role="log" aria-label="Messages"><ol class="eq-m">${lignes(c, f).map(([k, h]) => h.replace('<li', `<li data-k="${k}"`)).join('')}</ol></div><button type="button" class="eq-bas" data-descendre hidden>Nouveau message${icone('bas')}</button><form class="eq-ecrire" novalidate>${champ(String(f.id), epure(c) ? 'Écrivez ici' : 'Votre message', 1)}<button type="submit" class="rond-fort" aria-label="Envoyer">${icone('envoyer')}</button><p class="erreur" role="alert" hidden></p></form></div>`);

const visiteur = () => '<div class="carte eq-visite"><h2>Une vraie personne vous répond.</h2><p>Avec un compte, vous écrivez à l’équipe d’ici, et la réponse arrive au même endroit. En visite, rien n’est envoyé.</p><button type="button" class="bouton" data-vers="inscription">Créer mon compte</button></div>';
// ce que montre l'écran : la conversation demandée, la seule qu'il y ait, ou la dernière à côté de la liste quand il y a la place
function choisie(id) { const l = courrier.fils || []; return id === 'nouveau' ? null : id ? l.find((f) => f.id === +id) || null : l.length === 1 || (l.length && large.matches) ? l[0] : null; }
function interieur(c, id, plus) {
  if (!c.vrai) return visiteur(); const l = courrier.fils; if (!l) return '<div class="eq-attend" aria-hidden="true"><i></i><i></i></div>'; let x = ''; try { x = plus ? decodeURIComponent(plus) : ''; } catch { /* une adresse abîmée */ }
  if (!l.length || id === 'nouveau') return deux(c, l, null, `${l.length ? `<button type="button" class="lien-simple eq-tout" data-vers="equipe">Toutes vos conversations</button>` : ''}${nouveau(c, x)}`);
  const f = choisie(id); if (!f && id) return deux(c, l, null, '<div class="carte"><h2 tabindex="-1">Cette conversation n’existe pas.</h2><p>Les vôtres sont dans la liste.</p><button type="button" class="bouton encre petit" data-vers="equipe">Voir mes conversations</button></div>');
  return f ? deux(c, l, f.id, fil(c, f, l.length > 1)) : `<div class="eq-seule">${liste(c, l)}<button type="button" class="bouton" data-vers="equipe/nouveau">Nouveau message</button></div>`;
}
const deux = (c, l, la, droite) => (l.length > 1 || (l.length && !la) ? `<div class="eq-deux"><aside class="eq-cote"><h2 class="invisible">Vos conversations</h2>${liste(c, l, la)}</aside><section class="eq-fil">${droite}</section></div>` : `<section class="eq-fil eq-un">${droite}</section>`);

export const equipe = {
  titre: (c) => (brut(c) ? 'Messages' : 'Écrire à l’équipe'), classe: 'e-equipe',
  explique: () => 'Ici, ce n’est pas moi qui réponds :\nc’est une vraie personne.',
  bande: (c) => (brut(c) ? '<h1 tabindex="-1">Messages avec l’équipe</h1>' : `<div class="eq-mots"><h1 tabindex="-1">Écrire à l’équipe</h1><p class="sous">Une vraie personne vous lit, et vous répond ici.</p></div><div class="eq-lui"><p class="mot-nord">${epure(c) ? 'Un souci, une question ?\nDites tout.' : 'Je porte le courrier.\nEux, ils répondent.'}</p><i class="place-nord" data-pose="derriere"></i></div>`),
  feuille: (c, id, plus) => `<div class="eq" data-eq>${interieur(c, id, plus)}</div>`,
  monterFeuille(f, ctx, id, plus) {
    const c = ctx.c, zone = $('[data-eq]', f); if (!c.vrai) return undefined; let arret = false, envoi = false;
    const erreur = (r, t) => { const p = $('.erreur', r); if (!p) return; p.hidden = !t; p.textContent = typo(t || ''); };
    const grandir = (x) => { x.style.height = 'auto'; x.style.height = Math.min(x.scrollHeight + 4, innerHeight * .36) + 'px'; };
    const le = () => { const n = $('[data-fil]', zone); return n && (courrier.fils || []).find((x) => x.id === +n.dataset.fil); };
    // la fin de la conversation est-elle sous les yeux, au-dessus du champ ?
    const enBas = () => { const d = $('.eq-m', zone)?.lastElementChild, e = $('.eq-ecrire', zone); return !d || d.getBoundingClientRect().bottom < (e?.getBoundingClientRect().top ?? innerHeight) + 30; };
    const descendre = (doux) => { const d = $('.eq-m', zone)?.lastElementChild; if (d) { const trop = d.getBoundingClientRect().bottom - $('.eq-ecrire', zone).getBoundingClientRect().top + 14; if (trop > 0) scrollTo({ top: scrollY + trop, behavior: doux && !calme.matches ? 'smooth' : 'instant' }); } };
    const vu = () => { const x = le(), b = $('[data-descendre]', zone); if (!x || document.hidden || !enBas()) return; b.hidden = true; if (x.non_lus) courrier.lire(x); };
    const placer = () => { const l = $('.eq-borne', zone); if (ctx.revient && scrollY > 40) return; if (l && l.getBoundingClientRect().top > innerHeight * .6) scrollTo({ top: scrollY + l.getBoundingClientRect().top - 120, behavior: 'instant' }); else if (!l) descendre(); vu(); };
    const mettre = () => { const avait = zone.contains(document.activeElement); poser(zone, interieur(c, id, plus)); ctx.garnir(zone); for (const x of $$('textarea', zone)) if (x.value) grandir(x); if (avait) $('h2', zone)?.focus({ preventScroll: true }); setTimeout(() => !arret && placer(), 30); };
    // ce qui change pendant qu'on lit : on ajoute les lignes neuves, sans toucher à ce qui est écrit dans le champ
    function suivre() {
      if (arret) return; const x = le(), cote = $('.eq-cote', zone); if (!x) return; const o = $('.eq-m', zone), l = lignes(c, x), bas = enBas(); let i = 0; while (i < o.children.length && l[i] && o.children[i].dataset.k === l[i][0]) i++;
      if (i < o.children.length || i < l.length) { while (o.children.length > i) o.lastElementChild.remove(); for (const [k, h] of l.slice(i)) { const m = document.createElement('div'); poser(m, h); const li = m.firstElementChild; li.dataset.k = k; o.append(li); if (!calme.matches) li.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1)' }); } if (bas) descendre(true); else if (x.non_lus) $('[data-descendre]', zone).hidden = false; }
      if (cote) { const avait = cote.contains(document.activeElement) && document.activeElement.dataset.vers; poser(cote, `<h2 class="invisible">Vos conversations</h2>${liste(c, courrier.fils, x.id)}`); if (avait) $(`[data-vers="${avait}"]`, cote)?.focus({ preventScroll: true }); } setTimeout(vu, 360);
    }
    const rater = (e) => { if (arret || courrier.fils) return; poser(zone, `<div class="carte"><h2 tabindex="-1">Vos messages ne sont pas arrivés.</h2><p>${esc(enPhrase(e))}</p><button type="button" class="bouton encre petit" data-relire>Réessayer</button></div>`); };
    const demander = () => { const avant = courrier.fils, n = avant?.length; return courrier.relire().then((l) => { if (arret) return; if (!avant || (!$('[data-fil]', zone) && !$('.eq-neuf', zone) && l.length !== n)) mettre(); else if ($('[data-fil]', zone)) suivre(); else if ($('.eq-seule', zone)) poser($('.eq-seule .eq-l', zone), liste(c, l).replace(/^<ul[^>]*>|<\/ul>$/g, '')); }); };
    setTimeout(() => !arret && placer(), 30); demander().catch(rater); for (const x of $$('textarea', zone)) if (x.value) grandir(x);
    const horloge = setInterval(() => { if (!document.hidden) demander().catch(() => {}); }, 1e4), revenir = () => { if (!document.hidden) demander().catch(() => {}); };
    document.addEventListener('visibilitychange', revenir); addEventListener('scroll', vu, { passive: true });

    zone.addEventListener('input', (e) => { const x = e.target; if (x.matches('textarea')) { brouillons.set(x.dataset.texte, x.value); grandir(x); } else if (x.name === 'sujet') brouillons.set('sujet', x.value); erreur(x.closest('form')); });
    zone.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && e.target.matches('textarea')) { e.preventDefault(); e.target.form.requestSubmit(); } });
    zone.addEventListener('click', (e) => { if (e.target.closest('[data-descendre]')) { descendre(true); setTimeout(vu, 500); } else if (e.target.closest('[data-relire]')) demander().catch(rater); });
    zone.addEventListener('submit', async (e) => {
      e.preventDefault(); const r = e.target, x = $('textarea', r), t = x.value.trim(), b = $('[type="submit"]', r), neuf = r.matches('.eq-neuf'); if (envoi) return; if (!t) { erreur(r, 'Écrivez d’abord votre message.'); x.focus(); return; }
      envoi = true; b.setAttribute('aria-busy', 'true'); erreur(r); const cle = x.dataset.texte, sujet = neuf ? (brut(c) ? r.elements.sujet.value.trim() : $('[name="sujet"]:checked', r)?.value) || SANS : '';
      try {
        const y = await courrier.ecrire(t, neuf ? { sujet } : { id: +cle }); brouillons.delete(cle); if (neuf) brouillons.delete('sujet'); bornes.delete(y.id); if (!brut(c)) ctx.humeur('joie');
        if (arret) return; if (neuf) { ctx.aller('equipe/' + y.id, { remplace: true }); if (!brut(c)) ctx.mot('C’est parti !'); } else { x.value = ''; x.style.height = ''; suivre(); descendre(true); x.focus({ preventScroll: true }); }
      } catch (y) { erreur(r, y.message); if (y.code === 'suspendu') ctx.suspendre(y); } finally { envoi = false; b.removeAttribute('aria-busy'); }
    });
    return () => { arret = true; clearInterval(horloge); document.removeEventListener('visibilitychange', revenir); removeEventListener('scroll', vu); if (!document.hidden) { const x = le(); if (x) bornes.delete(x.id); } };
  },
};
