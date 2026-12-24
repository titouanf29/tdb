// Changer de rythme sans quitter l'écran : le levier dans un panneau. Et pour qui hésite, cinq questions d'un seul geste ; le levier se place alors tout seul.
import { $, $$, poser, calme, attendre } from './commun.js';
import { icone } from '../cases.js';
import { monde } from './compte.js';
import { RYTHMES, rythmeDe, levier, monterLevier } from './rythme.js';
import { epure } from './simple.js';

/* Chaque réponse vaut un cran, de 0 (minutes) à 3 (années). On ne demande que du temps et des habitudes : jamais l'âge, l'argent ni la famille. */
const HEURES = { crypto: 'la crypto ne ferme jamais', europe: 'Paris ferme à 17 h 30', usa: 'New York ouvre l’après-midi', or: 'l’or bouge surtout l’après-midi', devises: 'les devises bougent surtout l’après-midi' };
export const questions = (m) => { const soir = m === 'usa' || m === 'crypto' ? 1 : 2; return [
  { id: 'temps', q: 'Combien de temps voulez-vous y passer ?', r: [['Deux heures de suite, souvent', 0, 'deux heures devant vous'], ['Une petite heure par jour', 1, 'une petite heure par jour'], ['Dix minutes par jour', 2, 'dix minutes par jour'], ['Une demi-heure par mois', 3, 'une demi-heure par mois']] },
  { id: 'heures', q: 'Quand êtes-vous vraiment libre ?', r: [['En journée, sans être dérangé', 0], ['En journée, par petits moments', 1], ['Le soir', soir], ['Le week-end, ou ça change', 2]] },
  { id: 'quand', q: 'Quand voulez-vous savoir si c’était bon ?', r: [['Dans l’heure', 0, 'dans l’heure'], ['Ce soir', 1, 'ce soir'], ['Dans quelques semaines', 2, 'dans quelques semaines'], ['Dans quelques années', 3, 'dans quelques années']] },
  { id: 'regards', q: 'Combien de fois voulez-vous regarder ?', r: [['Toutes les cinq minutes', 0], ['Plusieurs fois par jour', 1], ['Une fois par jour', 2], ['Une fois par mois', 3]] },
  { id: 'baisse', q: 'Votre achat d’exercice perd. Et vous ?', r: [['Je continue ma règle', 0], ['Je ferme tout le soir, pour dormir', 1], ['J’ai envie de me refaire, vite', 2, 1], ['Je préfère ne pas regarder', 3]] },
]; };
/* La réponse du milieu donne le rythme. Le temps, les heures et l'envie de se refaire ne peuvent que ralentir. */
export function menerA(rep, m) {
  const Q = questions(m), v = (k) => Q.find((x) => x.id === k).r[rep[k]], milieu = Q.map((x) => v(x.id)[1]).sort((a, b) => a - b)[2], temps = v('temps')[1], heures = v('heures')[1], baisse = v('baisse')[1] >= 2 ? 2 : 0, r = Math.max(milieu, temps, heures, baisse), veut = v('quand')[2]; let dit = '';
  if (r > milieu && r === temps) dit = `Vous vouliez savoir ${veut}. Mais avec ${v('temps')[2]}, il faut aller moins vite.`;
  else if (r > milieu && r === heures) dit = `Vous vouliez savoir ${veut}. Mais ${HEURES[m]}, et vous n’êtes pas toujours là.`;
  else if (r > milieu) dit = v('baisse')[2] ? 'L’envie de se refaire coûte cher quand tout va vite. On ralentit un peu.' : 'Ne pas regarder, ça ne va pas avec un rythme rapide.';
  else dit = `Vous avez ${v('temps')[2]}, et vous voulez savoir ${veut}.`;
  return { r: RYTHMES[r], dit };
}

export function ouvrirRythme(ctx, id, fini) {
  const c = ctx.c, avant = c.rythme, m = c.ici, un = id || monde(m).actifs[0]; let lv = null, rep = {}, k = 0;
  const garder = (r) => { c.rythme = r.id; ctx.garder(); };
  ctx.tiroir(`<div class="c-corps"></div>`, {
    classe: 't-rythme',
    monter(d, clore) {
      const corps = $('.c-corps', d), Q = questions(m); let n = 0;
      const vueLevier = (mene) => {
        lv?.fermer(); poser(corps, `<h2 tabindex="-1">${mene ? 'Vos réponses donnent ce rythme.' : 'À quel rythme ?'}</h2>${mene ? `<p class="c-dit">${mene.dit} Les trois autres restent ouverts.</p>` : ''}${levier(rythmeDe(c), un, { simple: epure(c) })}<p class="c-vrai" aria-live="polite"></p><div class="c-pied"><button type="button" class="bouton plein-large" data-ok>Garder ce rythme</button><button type="button" class="lien-simple" data-aide>${mene ? 'Reprendre les questions' : 'Je ne sais pas, aidez-moi'}</button></div>`); const vrai = (r) => { const p = $('.c-vrai', corps); poser(p, r.vrai || ''); p.hidden = !r.vrai; }; vrai(rythmeDe(c));
        lv = monterLevier(corps, { passer: vrai, choisir: garder }); if (mene && mene.r.id !== c.rythme) setTimeout(() => corps.isConnected && lv.mettre(mene.r.id), calme.matches ? 0 : 520);
      };
      const question = (neuf, sens = 1) => {
        k = neuf; const x = Q[k], ici = ++n; lv?.fermer(); lv = null;
        const mettre = () => { if (ici !== n) return; poser(corps, `<div class="c-haut"><button type="button" class="rond-clair" data-recule aria-label="${k ? 'Question précédente' : 'Revenir au levier'}">${icone('retour')}</button><span class="c-rang" aria-label="Question ${k + 1} sur ${Q.length}">${Q.map((_, i) => `<i class="${i <= k ? 'vu' : ''}"></i>`).join('')}</span></div><h2 tabindex="-1">${x.q}</h2><div class="c-choix">${x.r.map(([t], i) => `<button type="button" data-choix="${i}"${rep[x.id] === i ? ' aria-pressed="true"' : ''}>${t}</button>`).join('')}</div>`); $('h2', corps).focus({ preventScroll: true }); if (!calme.matches) corps.animate([{ opacity: 0, transform: `translateX(${28 * sens}px)` }, { opacity: 1, transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.9,.25,1)' }); };
        if (calme.matches || !corps.firstChild) mettre(); else corps.animate([{ opacity: 1 }, { opacity: 0, transform: `translateX(${-20 * sens}px)` }], { duration: 130, easing: 'ease-in' }).finished.then(mettre, mettre);
      };
      vueLevier();
      corps.addEventListener('click', async (e) => {
        const b = e.target.closest('button'); if (!b) return; const x = b.dataset;
        if ('ok' in x) clore(); else if ('aide' in x) { rep = {}; question(0); } else if ('recule' in x) { if (k) question(k - 1, -1); else { n++; vueLevier(); } }
        else if (x.choix !== undefined) { if ($('[data-pris]', corps)) return; b.dataset.pris = ''; rep[Q[k].id] = +x.choix; for (const y of $$('.c-choix button', corps)) y.setAttribute('aria-pressed', String(y === b)); const ici = n; await attendre(calme.matches ? 0 : 260); if (ici !== n || !corps.isConnected) return; if (k + 1 < Q.length) question(k + 1); else { n++; vueLevier(menerA(rep, m)); $('h2', corps).focus({ preventScroll: true }); } }
      });
      return () => lv?.fermer();
    },
    fermeture() { if (c.rythme !== avant) { ctx.rafraichir(); const r = rythmeDe(c); ctx.humeur(r.humeur, 1, 1.8); ctx.mot(r.mot.replace('\n', ' ')); } fini?.(c.rythme !== avant); },
  });
}
