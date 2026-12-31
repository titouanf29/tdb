// La question du jour : un fait vrai, sa date, sa source. Qu'a fait le prix ensuite ? On répond, on lit pourquoi, et c'est fini pour aujourd'hui.
// « question/cinq » : une série de cinq autres faits, pour qui en veut encore.
import { $, $$, poser, calme, borne } from './commun.js';
import { icone } from '../cases.js';
import { jeton, varDe } from '../mondes.js';
import { actif } from './compte.js';
import { partie } from './journal.js';
import { brut } from './simple.js';
import { faitDuJour, reponse, noter, dejaVue, pastillesDeLaSemaine, nomDuFait } from './rendezvous.js';

const REP = [[1, 'Monte', 'monte'], [-1, 'Baisse', 'baisse'], [0, 'Presque rien', 'egal', 'moins de 1 %']], teinte = (s) => (s > 0 ? 'plus' : s < 0 ? 'moins' : 'egal');
let serie = null; // cinq faits à la suite : { l, k, juste, su }
const fait = () => (serie ? serie.l[serie.k] : faitDuJour()), hauteur = (f) => (f.r ? Math.sign(f.r) * (8 + (f.r > 0 ? 17 : 20) * Math.sqrt(borne(Math.abs(f.v) / 30))) : 0);
const combien = (f) => (f.r ? varDe(f.v).replace(',00', '').replace(/(,\d)0/, '$1') : 'presque rien');
// la courbe s'arrête à la nouvelle, Nord au bout. La suite se trace quand on a répondu
const scene = (f, su) => `<div class="q-scene${su ? ` parti ${teinte(f.r)}` : ''}" aria-hidden="true"${su ? ` style="--h:${hauteur(f).toFixed(1)}"` : ''}><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="avant" d="M0 63L6 59 11 62 17 58 23 61.500 29 59 36 62 43 60"/></svg><svg class="q-suite" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="apres" d="M0 60L100 ${(60 - (su ? hauteur(f) : 0)).toFixed(1)}"/></svg><i class="q-quand"></i><small>la nouvelle</small><b>${su ? combien(f) : ''}</b><div class="q-socle"><i class="place-nord" data-pose="debout"></i></div></div>`;
const enonce = (f, su) => `<div class="q-mots"><p class="q-date">${f.q}</p><h2 tabindex="-1">${f.t}</h2><p class="q-qui">${actif(f.id) ? jeton(actif(f.id)) : ''}<span>${su ? '' : 'Qu’a fait le prix ensuite ?'}<b>${nomDuFait(f)}</b></span></p></div>`;
const choix = () => `<div class="q-rep" role="group" aria-label="Votre réponse">${REP.map(([r, t, i, n]) => `<button type="button" data-rep="${r}">${icone(i)}<span>${t}${n ? `<small>${n}</small>` : ''}</span></button>`).join('')}</div>`;
const source = (f) => `<a class="q-source" href="${f.s[1]}" target="_blank" rel="noopener">Source : ${f.s[0]}</a>`;
/** Ce qui s'est passé, et pourquoi. neuve : il vient de répondre. */
function dit(c, f, ok, neuve) {
  const sec = brut(c), mot = sec ? '' : ok ? 'La raison compte plus que la réponse.' : 'Moi aussi, ça m’avait surpris. Maintenant, on sait pourquoi.', fini = !serie;
  return `<div class="q-dit"><h2 tabindex="-1">${neuve ? (ok ? 'Bien vu' : 'Eh non') : 'La réponse'} : ${f.dit}.</h2><p>${f.parce}${neuve && mot ? ` ${mot}` : ''}</p>${source(f)}${fini ? `${pastillesDeLaSemaine(c)}<p class="q-demain">C’est fait pour aujourd’hui. Une autre question demain.</p>` : ''}<div class="q-suivre">${fini ? '<button type="button" class="bouton" data-fini>Terminé</button><button type="button" class="lien-simple" data-cinq>Encore cinq faits</button>' : `<button type="button" class="bouton" data-suite>${serie.k + 1 < serie.l.length ? 'Suivant' : 'Voir le résultat'}</button>`}</div></div>`;
}
const rang = () => `<p class="q-rang" role="img" aria-label="Fait ${serie.k + 1} sur ${serie.l.length}">${serie.l.map((_, i) => `<i class="${i < serie.k ? 'vu' : i === serie.k ? 'ici' : ''}"></i>`).join('')}</p>`;
const haut = (titre, plus = '') => `<div class="q-haut"><button type="button" class="rond-clair" data-fini aria-label="Fermer">${icone('croix')}</button><h1 tabindex="-1">${titre}</h1>${plus}</div>`;
const ouvrirSerie = (c) => { serie = { l: partie(c.ici), k: 0, juste: 0, su: 0 }; };

export const question = {
  titre: () => (serie ? 'Cinq faits' : 'La question du jour'), plein: true, nu: true, nuit: true, classe: 'e-question', neuf() { serie = null; },
  mode: (c) => fait().m || actif(fait().id)?.monde || c.ici,
  explique: () => 'Un fait, une date, un prix.\nSelon vous, il a fait quoi ?',
  bande(c, quoi) {
    if (quoi === 'cinq' && !serie) ouvrirSerie(c); const f = fait(), su = serie ? undefined : reponse(c);
    return `${haut(serie ? 'Cinq faits' : 'La question du jour', serie ? rang() : '')}<div class="q-corps${su === undefined ? '' : ' su'}">${enonce(f, su !== undefined)}${scene(f, su !== undefined)}<div class="q-bas">${su === undefined ? `${!serie && dejaVue(c) ? '<p class="q-encore">Vous l’aviez déjà vue. Vous vous souvenez ?</p>' : ''}${choix()}` : dit(c, f, !!su)}</div></div>`;
  },
  monter(z, ctx) {
    ctx.racine.classList.add('nord-devant'); const c = ctx.c, vue = fait(), corps = $('.q-corps', z), bas = () => $('.q-bas', z), entrer = (el, dx = 0, delai = 0) => { if (el && !calme.matches) el.animate([{ opacity: 0, transform: dx ? `translateX(${dx}px)` : 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: delai, easing: 'cubic-bezier(.2,.9,.25,1)', fill: 'backwards' }); };
    function repondre(r) {
      if (!serie && fait() !== vue) { ctx.rafraichir(); $('.q-corps h2', ctx.racine)?.focus({ preventScroll: true }); return; } // minuit est passé : c'est la question du jour neuf que l'on pose
      const f = fait(), ok = r === f.r, s = $('.q-scene', z), b = bas(); if (serie) { serie.juste += ok; serie.su += !!f.su; } else { noter(c, ok); ctx.garder(); }
      for (const x of $$('[data-rep]', b)) { const v = +x.dataset.rep; x.disabled = true; x.classList.toggle('bon', v === f.r); x.classList.toggle('faux', v === r && !ok); }
      s.style.setProperty('--h', hauteur(f).toFixed(1)); $('.apres', s).setAttribute('d', `M0 60L100 ${(60 - hauteur(f)).toFixed(1)}`); $('b', s).textContent = combien(f); s.classList.add('parti', teinte(f.r)); navigator.vibrate?.(ok ? 14 : [10, 40, 10]); ctx.humeur(f.r > 0 ? 'grimpe' : f.r < 0 ? 'glisse' : 'calme', 1, 1.1);
      const suite = () => { if (!b.isConnected) return; corps.classList.add('su'); $('.q-qui>span:last-child', z).firstChild.data = ''; poser(b, dit(c, f, ok, true)); ctx.garnir(b); entrer(b); $('h2', b).focus({ preventScroll: true }); ctx.humeur(ok ? 'joie' : 'doux', 1, 1.6); const y = b.getBoundingClientRect().bottom - innerHeight; if (y > 0) scrollBy({ top: y + 12, behavior: calme.matches ? 'auto' : 'smooth' }); }; setTimeout(suite, calme.matches ? 0 : 1150);
    }
    function poserFait() { const f = fait(); corps.classList.remove('su', 'q-fin'); poser(corps, `${enonce(f)}${scene(f)}<div class="q-bas">${choix()}</div>`); const r = $('.q-rang', z); if (r) r.outerHTML = rang(); ctx.accorder(question.mode(c)); ctx.garnir(corps); ctx.loger($('.place-nord', corps)); entrer($('.q-mots', z), 26); scrollTo({ top: 0, behavior: 'instant' }); $('h2', corps).focus({ preventScroll: true }); }
    function resultat() {
      const { juste, su, l } = serie, bien = juste >= 3; corps.classList.add('su', 'q-fin'); poser(corps, `<div class="q-mots"><p class="q-date">${juste} sur ${l.length}</p><h2 tabindex="-1">Ce n’est pas la nouvelle qui fait bouger le prix. C’est la surprise.</h2><p>${su ? 'Quand tout le monde s’y attendait, il n’a presque pas bougé.' : 'Plus la nouvelle étonne, plus le prix bouge.'} Et personne ne sait d’avance ce qui va étonner.</p></div><i class="place-nord q-nord"></i><div class="q-bas"><div class="q-suivre"><button type="button" class="bouton" data-fini>Terminé</button><button type="button" class="lien-simple" data-cinq>Cinq autres faits</button></div></div>`);
      ctx.garnir(corps); ctx.loger($('.place-nord', corps)); entrer($('.q-mots', z)); scrollTo({ top: 0, behavior: 'instant' }); $('h2', corps).focus({ preventScroll: true }); ctx.humeur(bien ? 'danse' : 'applaudit', 1, 2);
    }
    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; const d = b.dataset; if (d.rep !== undefined) repondre(+d.rep); else if ('fini' in d) ctx.reculer(); else if ('suite' in d) { serie.k++; if (serie.k < serie.l.length) poserFait(); else { serie.k--; resultat(); } } else if ('cinq' in d) { ouvrirSerie(c); ctx.rafraichir(); scrollTo({ top: 0, behavior: 'instant' }); $('.q-corps h2', ctx.racine)?.focus({ preventScroll: true }); }
    });
    return () => ctx.racine.classList.remove('nord-devant');
  },
  geste(ctx, quoi) { if (quoi === 'cinq') { ouvrirSerie(ctx.c); ctx.rafraichir(); } },
};
