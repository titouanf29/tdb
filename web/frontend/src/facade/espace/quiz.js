// « Se tester » : les cinq questions de la leçon entière, une par écran, dans la même mise en page qu'une leçon. La meilleure note reste.
import { $, $$, poser, calme, typo, relayer } from './commun.js';
import { icone } from '../cases.js';
import { LECONS } from './compte.js';
import { aLire } from './missions.js';
import { entiere, garderNote, noteDe, surCinq } from '../donnees/lecons.js';

/** La note part ; si elle ne part pas, on le dit au même endroit, et l'on peut recommencer. */
export function rangerNote(ctx, n, bonnes, total, ou) {
  const v = Math.round(bonnes / total * 100), partir = () => garderNote(ctx, n, v).then(() => ou.isConnected && poser(ou, ''), () => { if (!ou.isConnected) return; poser(ou, 'Votre note n’est pas partie. <button type="button" class="lien-simple">Réessayer</button>'); $('button', ou).addEventListener('click', () => { poser(ou, 'Un instant…'); if (ctx.c.notees) delete ctx.c.notees[n]; partir(); }); }); return partir();
}
export const quizEcran = {
  bande(c, n) { const l = LECONS[n]; return `<div class="lecon-tete"><button type="button" class="rond-clair" data-vers="lecon/${n}" aria-label="Revenir à la leçon">${icone('retour')}</button><div class="lecon-ou"><div class="jauge" role="progressbar" aria-label="Avancement" aria-valuemin="0" aria-valuemax="5" aria-valuenow="0">${'<i></i>'.repeat(5)}</div><small>${l.t}</small></div><button type="button" class="rond-clair" data-vers="apprendre" aria-label="Quitter les questions">${icone('croix')}</button></div><div class="lecon-zone"></div><div class="lecon-bas"><div class="debout"><i class="place-nord" data-ry=".22"></i><p class="mot-nord" aria-live="polite">${typo('Cinq questions.\nPrenez votre temps.')}</p></div><button type="button" class="lien-simple qz-refaire" data-refaire hidden>Refaire les cinq</button><button type="button" class="bouton pale" data-suite><span>Continuer</span></button></div>`; },
  monter(z, ctx, n) {
    const zone = $('.lecon-zone', z), suite = $('[data-suite]', z), jauge = $('.jauge', z), refaire = $('[data-refaire]', z), debout = $('.debout', z); let Q = null, k = 0, reponses = [], fini = false;
    const mettre = (classe, html, sens = 1) => { const vieux = zone.lastElementChild, neuf = document.createElement('div'); neuf.className = 'lecon-page l-deux ' + classe; poser(neuf, html); if (vieux && !vieux.matches('.qz-attend') && !calme.matches) { vieux.classList.add('part'); vieux.inert = true; zone.append(neuf); relayer([vieux], [neuf], sens, () => vieux.remove()); } else zone.replaceChildren(neuf); if (vieux) $('h1', neuf)?.focus({ preventScroll: true }); if (scrollY > 30) scrollTo({ top: 0, behavior: 'instant' }); return neuf; };
    const avancer = (i) => { jauge.setAttribute('aria-valuenow', i); [...jauge.children].forEach((x, j) => x.classList.toggle('on', j < i)); };
    function question(i, sens) {
      k = i; fini = false; refaire.hidden = true; debout.hidden = false; const q = Q[i]; avancer(i); mettre('lp-question', `<h1 tabindex="-1"><small class="qz-rang">Question ${i + 1} sur ${Q.length}</small>${q.q}</h1><div class="l-vue reponses">${q.r.map((r, j) => `<button type="button" data-r="${j}"><span>${r}</span><i></i></button>`).join('')}</div><p class="l-pourquoi l-mots" aria-live="polite"></p>`, sens); suite.classList.add('pale'); $('span', suite).textContent = typo('Continuer');
    }
    function corriger(r) {
      reponses[k] = r; const q = Q[k], bon = r === q.juste, page = zone.lastElementChild; avancer(k + 1);
      for (const x of $$('[data-r]', page)) { const oui = +x.dataset.r === q.juste, sien = +x.dataset.r === r; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }
      poser($('.l-pourquoi', page), `<b>${bon ? 'C’est ça.' : 'Pas tout à fait.'}</b> ${q.dit}`); ctx.humeur(bon ? 'joie' : 'doux'); ctx.mot(bon ? ['Bien vu !', 'Et voilà !', 'Tout juste.', 'Joli !', 'Exactement.'][k] : 'On la retient,\nmaintenant.'); suite.classList.remove('pale'); if (k === Q.length - 1) $('span', suite).textContent = typo('Voir ma note'); suite.focus({ preventScroll: true }); const bas = suite.closest('.lecon-bas'); if (bas.getBoundingClientRect().bottom > innerHeight + 8) bas.scrollIntoView({ block: 'end', behavior: calme.matches ? 'auto' : 'smooth' });
    }
    function fin() {
      fini = true; const c = ctx.c, bonnes = reponses.filter((r, i) => r === Q[i].juste).length, avant = noteDe(c, n), rates = Q.filter((q, i) => reponses[i] !== q.juste), l = aLire(c.lues.includes(n) ? c : { ...c, lues: [...c.lues, n] });
      const page = mettre('lp-fin qz-fin', `<div class="fin-mots"><h1 tabindex="-1">${bonnes} sur ${Q.length}</h1><p class="fin-etape">${avant === null ? 'Votre première note, elle est gardée.' : surCinq(avant) >= bonnes ? `Votre meilleure note reste ${surCinq(avant)} sur 5.` : `Mieux que la dernière fois : ${surCinq(avant)} sur 5.`}</p><p class="qz-etat" role="status"></p>${rates.length ? `<h2>À revoir</h2><ul class="qz-revoir">${rates.map((q) => `<li><span>${q.q}</span><b>${q.r[q.juste]}</b></li>`).join('')}</ul>` : ''}</div><div class="l-vue fin-nord"><i class="place-nord" data-ry="-.16"></i></div>`);
      rangerNote(ctx, n, bonnes, Q.length, $('.qz-etat', page)); refaire.hidden = false; debout.hidden = true; ctx.loger($('.place-nord', page)); ctx.humeur(bonnes > 2 ? 'joie' : 'doux'); suite.dataset.va = l ? 'lecon/' + l.n : 'apprendre'; $('span', suite).textContent = typo(l ? 'Leçon suivante' : 'Mes leçons');
    }
    zone.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b && !fini && reponses[k] === undefined) corriger(+b.dataset.r); if (e.target.closest('[data-relire]')) ouvrir(); });
    suite.addEventListener('click', (e) => { if (!Q || e.detail > 1) return; if (fini) { ctx.aller(suite.dataset.va, { sens: 1, remplace: true }); return; } if (reponses[k] === undefined) { ctx.mot('Choisissez d’abord.'); ctx.humeur('montre', 1); return; } if (k + 1 < Q.length) question(k + 1); else fin(); });
    refaire.addEventListener('click', () => { reponses = []; ctx.loger($('.place-nord', debout)); question(0, -1); ctx.mot('On y retourne.'); });
    function ouvrir() { mettre('qz-attend', '<h1 tabindex="-1">Cinq questions</h1><p class="grande l-mots" role="status">Un instant…</p>'); entiere(n).then((l) => { if (!z.isConnected) return; Q = l.quiz; question(0); }, () => { if (z.isConnected) mettre('qz-attend', '<h1 tabindex="-1">Cinq questions</h1><p class="grande l-mots" role="status">Les questions ne sont pas arrivées. Votre connexion a peut-être coupé.</p><p class="l-mots qz-encore"><button type="button" class="bouton" data-relire>Réessayer</button></p>'); }); }
    ouvrir();
  },
};
