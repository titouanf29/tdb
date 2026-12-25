// La leçon pour qui trade déjà : le texte, d'un seul tenant, les mots, ce qu'il faut retenir, les cinq questions. Pas de mise en scène.
// C'est tout le texte de la leçon entière : la lire ici, ou répondre à ses questions, compte comme la leçon entière, pas seulement l'essentiel.
import { $, $$, poser, calme, typo } from './commun.js';
import { icone } from '../cases.js';
import { LECONS, estLue } from './compte.js';
import { lecon, versEntiere } from './lecons.js';
import { TOUTES } from './missions.js';
import { entiere, entiereLue, garderEntiere, oublierNote, noteDe, surCinq } from '../donnees/lecons.js';
import { rangerNote } from './quiz.js';

const BLOC = {
  h: (b) => `<h3>${b.texte}</h3>`, p: (b) => `<p>${b.html}</p>`, liste: (b) => `<${b.numerotee ? 'ol' : 'ul'}>${b.items.map((x) => `<li>${x}</li>`).join('')}</${b.numerotee ? 'ol' : 'ul'}>`,
  exemple: (b) => `<div class="lt-exemple"><h4>${b.titre || 'Exemple'}</h4><p>${b.html}</p></div>`, piege: (b) => `<div class="lt-exemple lt-piege"><h4>Le piège</h4><p>${b.html}</p></div>`,
  tableau: (b) => `<div class="lt-tableau" tabindex="0" role="region" aria-label="Tableau"><table><thead><tr>${b.entetes.map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead><tbody>${b.lignes.map((l) => `<tr>${l.map((x) => `<td>${x}</td>`).join('')}</tr>`).join('')}</tbody></table></div>${b.legende ? `<p class="lt-legende">${b.legende}</p>` : ''}`,
  qr: (b) => `<dl class="lt-qr">${b.items.map((x) => `<dt>${x.q}</dt><dd>${x.r}</dd>`).join('')}</dl>`,
};
const voisine = (n, de) => LECONS[TOUTES[TOUTES.indexOf(n) + de]], etat = (c, n) => { const v = noteDe(c, n); return [`Leçon ${n}`, lecon(n).chapitre, `${LECONS[n].m} minutes`, entiereLue(c, n) ? 'lue' : estLue(c, n) ? 'essentiel lu' : 'pas encore lue', v === null ? '' : `quiz ${surCinq(v)} sur 5`].filter(Boolean).map((x) => `<span>${x}</span>`).join(''); };
export const texteEcran = {
  bande: (c, n) => `<div class="lt-tete"><button type="button" class="rond-clair" data-vers="apprendre" aria-label="Toutes les leçons">${icone('retour')}</button><div><h1 tabindex="-1">${LECONS[n].t}</h1><p class="lt-etat">${etat(c, n)}</p></div></div>`,
  feuille(c, n) {
    const l = lecon(n), a = voisine(n, -1), b = voisine(n, 1), lien = (x, t) => (x ? `<button type="button" data-vers="lecon/${x.n}"><small>${t}</small><b>${x.t}</b></button>` : '<span></span>');
    return `<div class="lt"><article class="carte lt-corps"><p class="lt-idee">${l.idee}</p><div class="lt-texte" aria-live="polite" aria-busy="true"><p class="doux">Un instant…</p></div></article><aside class="lt-cote"></aside><nav class="lt-voisines" aria-label="Leçons voisines">${lien(a, 'Précédente')}${lien(b, 'Suivante')}</nav></div>`;
  },
  monterFeuille(f, ctx, n) {
    const c = ctx.c, corps = $('.lt-texte', f), cote = $('.lt-cote', f), redire = () => { const e = $('.lt-etat', ctx.racine); if (e) poser(e, etat(c, n)); };
    const lue = () => (entiereLue(c, n) ? `<p class="lt-lue">${icone('coche')}Leçon lue</p>` : '<button type="button" class="bouton encre" data-lue>Marquer comme lue</button><p class="lt-perdu" role="status"></p>');
    function montrer(l) {
      let faites = 0, bonnes = 0; corps.removeAttribute('aria-live'); corps.removeAttribute('aria-busy');
      poser(corps, `${l.texte.map((b) => BLOC[b.t]?.(b) || '').join('')}<section class="lt-quiz" aria-labelledby="lt-q"><h3 id="lt-q">Cinq questions</h3><ol>${l.quiz.map((q, i) => `<li data-q="${i}"><p>${q.q}</p><div class="lt-reponses">${q.r.map((r, j) => `<button type="button" data-r="${j}"><span>${r}</span><i></i></button>`).join('')}</div><p class="lt-dit" aria-live="polite"></p></li>`).join('')}</ol><p class="lt-note" role="status"></p></section>`);
      poser(cote, `<section class="carte"><h2>À retenir</h2><ul class="lt-retenir">${l.retenir.map((x) => `<li>${x}</li>`).join('')}</ul><div class="lt-geste">${lue()}</div></section><section class="carte"><h2>Vocabulaire</h2><dl class="lt-mots">${l.mots.map((m) => `<div><dt>${m.terme}${m.en ? ` <small lang="en">${m.en}</small>` : ''}</dt><dd>${m.def}</dd></div>`).join('')}</dl></section><section class="carte lt-plus"><p>Ici, le texte seul. Les graphiques et les outils à manipuler sont sur sa page.</p><a class="lien-simple" ${versEntiere(n)}>Ouvrir la page de la leçon</a></section>`);
      corps.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]'), li = b?.closest('[data-q]'); if (!b || li.dataset.faite) return; li.dataset.faite = 1; const q = l.quiz[+li.dataset.q], r = +b.dataset.r, bon = r === q.juste; faites++; if (bon) bonnes++;
        for (const x of $$('[data-r]', li)) { const oui = +x.dataset.r === q.juste, sien = x === b; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }
        poser($('.lt-dit', li), q.dit); if (faites < l.quiz.length) return;
        const avant = noteDe(c, n), z = $('.lt-note', corps); poser(z, `<b>${bonnes} sur ${l.quiz.length}</b><span>${avant !== null && surCinq(avant) > bonnes ? `Meilleure note : ${surCinq(avant)} sur 5.` : 'Note gardée.'}</span><span class="lt-envoi"></span><button type="button" class="lien-simple" data-refaire>Refaire</button>`); rangerNote(ctx, n, bonnes, l.quiz.length, $('.lt-envoi', z), true); poser($('.lt-geste', cote), lue()); redire();
      }, { signal: fil.signal });
      corps.addEventListener('click', (e) => { if (!e.target.closest('[data-refaire]')) return; faites = bonnes = 0; for (const li of $$('[data-q]', corps)) { delete li.dataset.faite; $('.lt-dit', li).textContent = ''; for (const x of $$('[data-r]', li)) { x.className = ''; x.removeAttribute('aria-disabled'); x.removeAttribute('aria-label'); $('i', x).innerHTML = ''; } } $('.lt-note', corps).textContent = ''; $('[data-r]', corps).focus({ preventScroll: true }); $('.lt-quiz', corps).scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' }); }, { signal: fil.signal });
    }
    const fil = new AbortController(), ouvrir = () => entiere(n).then((l) => f.isConnected && montrer(l), () => { if (f.isConnected) poser(corps, '<p class="doux">Le texte n’est pas arrivé. Votre connexion a peut-être coupé.</p><p><button type="button" class="bouton encre petit" data-relire>Réessayer</button></p>'); });
    f.addEventListener('click', (e) => { if (e.target.closest('[data-relire]')) { poser(corps, '<p class="doux">Un instant…</p>'); ouvrir(); } if (e.target.closest('[data-lue]')) { const z = $('.lt-geste', cote), b = e.target.closest('[data-lue]'); if (b.disabled) return; b.disabled = true; garderEntiere(ctx, n).then(() => { if (!f.isConnected) return; poser(z, lue()); redire(); ctx.dire('Leçon lue, c’est noté.'); }, () => { oublierNote(c, n, true); if (f.isConnected) { b.disabled = false; poser($('.lt-perdu', z), 'Ce n’est pas parti. Réessayez dans un instant.'); } }); } }, { signal: fil.signal });
    ouvrir(); return () => fil.abort();
  },
};
