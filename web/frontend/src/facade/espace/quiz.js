// « Se tester » : trois questions sur ce que la leçon courte vient de dire (questions.js), une par écran, dans la même mise en page qu'elle. La meilleure note reste.
// Les cinq questions de la leçon entière sont au bout de la leçon entière : sur /lecon/N, et dans la leçon en texte (lecon-texte.js).
import { $, $$, poser, calme, typo, relayer } from './commun.js';
import { icone } from '../cases.js';
import { seule } from '../adresses.js';
import { LECONS } from './compte.js';
import { aLire } from './missions.js';
import { garderNote, oublierNote, noteCourte, surTrois } from '../donnees/lecons.js';
import { nomCourt, versEntiere } from './lecons.js';

/* ---------- une leçon, ses questions : le même en-tête, la même sortie ---------- */
/** Une seule sortie, la croix, et où l'on en est. D'une page à l'autre, c'est la touche Retour. */
export const teteLecon = (n, pas, de, dit) => `<div class="lecon-tete"><button type="button" class="rond-clair" data-quitter-lecon aria-label="${dit}">${icone('croix')}</button><div class="lecon-ou"><div class="jauge" role="progressbar" aria-label="Avancement" aria-valuemin="${de}" aria-valuemax="${pas}" aria-valuenow="${de}">${'<i></i>'.repeat(pas)}</div><small>${nomCourt(LECONS[n])}</small></div></div>`;
/** D'où l'on vient : l'écran de l'espace qui attend juste avant, ou rien. Tant qu'un écran se monte, l'historique porte encore celui d'avant ; une leçon sait elle-même d'où elle vient, et le transmet à la suivante. */
export const dOuVient = (ctx) => { const e = history.state || {}; return (ctx.revient || /^lecon\//.test(e.espace) ? e.venu : e.espace) || ''; };
/** Lit-on sans compte ? En visite, toujours ; dans la page seule, quand on arrive de la présentation. Le compte d'exemple n'est celui de personne. */
export const sansCompte = (c, venu) => !c.vrai && !c.neuf && (!seule || !venu);

/** La note part ; si elle ne part pas, on le dit au même endroit, et l'on peut recommencer. */
export function rangerNote(ctx, n, bonnes, total, ou, toute = false) {
  const v = Math.round(bonnes / total * 100), partir = () => garderNote(ctx, n, v, toute).then(() => ou.isConnected && poser(ou, ''), () => { if (!ou.isConnected) return; poser(ou, 'Votre note n’est pas partie. <button type="button" class="lien-simple">Réessayer</button>'); $('button', ou).addEventListener('click', () => { poser(ou, 'Un instant…'); oublierNote(ctx.c, n, toute); partir(); }); }); return partir();
}
export const quizEcran = {
  bande(c, n) { return `${teteLecon(n, 3, 0, 'Quitter les questions')}<div class="lecon-zone"></div><div class="lecon-bas"><div class="debout"><i class="place-nord" data-ry=".22"></i><p class="mot-nord" aria-live="polite">${typo('Trois questions,\nsans piège.')}</p></div><button type="button" class="lien-simple qz-refaire" data-refaire hidden>Refaire les trois</button><button type="button" class="bouton pale" data-suite><span>Continuer</span></button></div>`; },
  monter(z, ctx, n) {
    const zone = $('.lecon-zone', z), suite = $('[data-suite]', z), jauge = $('.jauge', z), refaire = $('[data-refaire]', z), debout = $('.debout', z), venu = dOuVient(ctx); let Q = null, k = 0, reponses = [], fini = false;
    // la croix ramène là d'où l'on vient ; l'adresse s'écrit juste après ce montage : on attend qu'elle y soit pour le noter
    queueMicrotask(() => { if (z.isConnected) try { history.replaceState({ ...history.state, venu }, ''); } catch { /* tant pis */ } });
    $('[data-quitter-lecon]', z).addEventListener('click', (e) => { if (venu) history.back(); else if (sansCompte(ctx.c, venu)) ctx.sortir({ el: e.currentTarget }); else ctx.aller('apprendre', { sens: -1, remplace: true }); });
    const mettre = (classe, html, sens = 1) => { const vieux = zone.lastElementChild, neuf = document.createElement('div'); neuf.className = 'lecon-page l-deux ' + classe; poser(neuf, html); if (vieux && !vieux.matches('.qz-attend') && !calme.matches) { vieux.classList.add('part'); vieux.inert = true; zone.append(neuf); relayer([vieux], [neuf], sens, () => vieux.remove()); } else zone.replaceChildren(neuf); if (vieux) $('h1', neuf)?.focus({ preventScroll: true }); if (scrollY > 30) scrollTo({ top: 0, behavior: 'instant' }); return neuf; };
    const avancer = (i) => { jauge.setAttribute('aria-valuenow', i); [...jauge.children].forEach((x, j) => x.classList.toggle('on', j < i)); };
    function question(i, sens) {
      k = i; fini = false; refaire.hidden = true; debout.hidden = false; const q = Q[i]; avancer(i); if (i) ctx.mot(i === Q.length - 1 ? 'La dernière.' : 'Et celle-ci ?'); mettre('lp-question', `<h1 tabindex="-1"><span class="invisible">Question ${i + 1} sur ${Q.length}. </span>${q.q}</h1><div class="l-vue reponses">${q.r.map((r, j) => `<button type="button" data-r="${j}"><span>${r}</span><i></i></button>`).join('')}</div><p class="l-pourquoi l-mots" aria-live="polite"></p>`, sens); suite.classList.add('pale'); $('span', suite).textContent = typo('Continuer');
    }
    function corriger(r) {
      reponses[k] = r; const q = Q[k], bon = r === q.juste, page = zone.lastElementChild; avancer(k + 1);
      for (const x of $$('[data-r]', page)) { const oui = +x.dataset.r === q.juste, sien = +x.dataset.r === r; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }
      poser($('.l-pourquoi', page), `<b>${bon ? 'C’est ça.' : 'Pas tout à fait.'}</b> ${q.dit}`); ctx.humeur(bon ? 'joie' : 'doux'); ctx.mot(bon ? ['Bien vu !', 'Et voilà !', 'Tout juste.'][k] : 'On la retient,\nmaintenant.'); suite.classList.remove('pale'); if (k === Q.length - 1) $('span', suite).textContent = typo('Voir ma note'); suite.focus({ preventScroll: true }); const bas = suite.closest('.lecon-bas'); if (bas.getBoundingClientRect().bottom > innerHeight + 8) bas.scrollIntoView({ block: 'end', behavior: calme.matches ? 'auto' : 'smooth' });
    }
    function fin() {
      fini = true; const c = ctx.c, bonnes = reponses.filter((r, i) => r === Q[i].juste).length, avant = noteCourte(c, n), rates = Q.filter((q, i) => reponses[i] !== q.juste), l = aLire(c.lues.includes(n) ? c : { ...c, lues: [...c.lues, n] });
      const page = mettre('lp-fin qz-fin', `<div class="fin-mots"><h1 tabindex="-1">${bonnes} sur ${Q.length}</h1><p class="fin-etape">${avant === null ? 'Votre première note est gardée.' : surTrois(avant) >= bonnes ? `Votre meilleure note reste ${surTrois(avant)} sur 3.` : `Mieux que la dernière fois : ${surTrois(avant)} sur 3.`}</p><p class="qz-etat" role="status"></p>${rates.length ? `<h2>À revoir</h2><ul class="qz-revoir">${rates.map((q) => `<li><span>${q.q}</span><b>${q.r[q.juste]}</b></li>`).join('')}</ul>` : ''}<p class="doux">Pour aller plus loin, <a ${versEntiere(n)}>la leçon entière</a> : ${LECONS[n].m} minutes.</p></div><div class="l-vue fin-nord"><i class="place-nord" data-ry="-.16"></i></div>`);
      rangerNote(ctx, n, bonnes, Q.length, $('.qz-etat', page)); refaire.hidden = false; debout.hidden = true; ctx.loger($('.place-nord', page)); ctx.humeur(bonnes > 1 ? 'joie' : 'doux'); suite.dataset.va = l ? 'lecon/' + l.n : 'apprendre'; $('span', suite).textContent = typo(l ? 'Leçon suivante' : 'Mes leçons');
    }
    zone.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b && !fini && reponses[k] === undefined) corriger(+b.dataset.r); if (e.target.closest('[data-relire]')) ouvrir(); });
    suite.addEventListener('click', (e) => { if (!Q || e.detail > 1) return; if (fini) { ctx.aller(suite.dataset.va, { sens: 1, remplace: true }); return; } if (reponses[k] === undefined) { ctx.mot('Choisissez d’abord.'); ctx.humeur('montre', 1); return; } if (k + 1 < Q.length) question(k + 1); else fin(); });
    refaire.addEventListener('click', () => { reponses = []; ctx.loger($('.place-nord', debout)); question(0, -1); ctx.mot('On y retourne.'); });
    function ouvrir() { mettre('qz-attend', '<h1 tabindex="-1">Trois questions</h1><p class="grande l-mots" role="status">Un instant…</p>'); import('./questions.js').then(({ troisQuestions }) => { if (!z.isConnected) return; Q = troisQuestions(n); question(0); }, () => { if (z.isConnected) mettre('qz-attend', '<h1 tabindex="-1">Trois questions</h1><p class="grande l-mots" role="status">Les questions ne sont pas arrivées. Votre connexion a peut-être coupé.</p><p class="l-mots qz-encore"><button type="button" class="bouton" data-relire>Réessayer</button></p>'); }); }
    ouvrir();
  },
};
