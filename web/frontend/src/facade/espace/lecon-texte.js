// La leçon pour qui trade déjà : tout le texte, d'un seul tenant, avec ses dessins ; puis ce qu'il faut retenir, les cinq questions, les mots. Pas de mise en scène.
// C'est tout le texte de la leçon entière : la lire ici, ou répondre à ses questions, compte comme la leçon entière, pas seulement l'essentiel.
import { $, $$, borne, poser, calme, typo } from './commun.js';
import { icone } from '../cases.js';
import { SITE } from '../adresses.js';
import { LECONS, estLue } from './compte.js';
import { lecon, versEntiere } from './lecons.js';
import { TOUTES } from './missions.js';
import { entiere, entiereLue, garderEntiere, oublierNote, noteDe, surCinq } from '../donnees/lecons.js';
import { rangerNote } from './quiz.js';
import { mainDe } from './mains.js';
import { monde } from '../mondes.js';

const majuscule = (t) => t[0].toUpperCase() + t.slice(1), total = (L) => L.reduce((a, x) => a + x, 0);
// Dans un tableau, une case de deux ou trois petits mots (« 1 pour 1,5 ») reste d'un seul tenant.
const nu = (x) => x.replace(/<[^>]*>/g, ''), tenir = (x) => (nu(x).length > 10 || /<\w+ /.test(x) ? x : x.replace(/ /g, '\u00a0'));
// Ce qu'une colonne demande, en signes : son plus long mot (un nombre et son unité ne se coupent pas ; en gras, un dixième de plus), ou le tiers de sa plus longue phrase.
const place = (C) => { const X = C.map(nu), mot = 1.1 * Math.max(...X.flatMap((x) => x.split(/ (?![€$%])(?!(?<=\d )\d)/).map((m) => m.length))), tout = Math.max(...X.map((x) => x.length)); return { mot, veut: tout > mot ? Math.max(mot, Math.ceil(tout / 3) + 2) : mot }; };
// Un tableau garde ses colonnes tant que la largeur le permet. Sinon le nom de la ligne passe au-dessus de ses cases (« haut ») ; s'il manque encore de la place, chaque case dit le nom de sa colonne (« fiches »).
const former = (t, large) => { const n = large / parseFloat(getComputedStyle(t).fontSize) / .49, f = n >= +t.dataset.l ? '' : n >= +t.dataset.h ? 'haut' : 'fiches', coin = t.querySelector('.coin'); t.dataset.forme = f;
  // un titre de colonne répété dans chaque case ne se montre plus : la voix, elle, le dit toujours
  for (const e of $$('thead,thead tr>*', t)) e.classList.toggle('invisible', f === 'haut' ? e.matches('tr>:first-child:not(.coin)') : f === 'fiches' && e.matches(coin ? 'tr>:not(.coin)' : 'thead')); };
// un exemple se calcule ligne à ligne : chaque ligne a sa place
const lignes = (h) => h.split(/<br ?\/?>/).map((x) => `<p>${x}</p>`).join('');
const encart = (sorte, nom, titre, h) => `<div class="lt-encart ${sorte}"><p class="lt-encart-t">${sorte === 'piege' ? icone('attention') : ''}<span>${nom}</span>${titre ? `<b>${titre}</b>` : ''}</p>${lignes(h)}</div>`;
const BLOC = {
  h: (b) => `<h3>${b.texte}</h3>`, p: (b) => `<p>${b.html}</p>`, liste: (b) => `<${b.numerotee ? 'ol' : 'ul'}>${b.items.map((x) => `<li>${x}</li>`).join('')}</${b.numerotee ? 'ol' : 'ul'}>`,
  exemple: (b) => encart('exemple', 'Exemple', b.titre && majuscule(b.titre.replace(/^L’exemple\s:\s/, '')), b.html), piege: (b) => encart('piege', 'Le piège', '', b.html),
  tableau(b) {
    const T = b.entetes.map(tenir), L = b.lignes.map((l) => l.map(tenir)), P = T.map((_, j) => place([T, ...L].map((l) => l[j]))), V = P.slice(1), veut = total(V.map((x) => x.veut)), entre = 2 * (V.length - 1), grand = Math.max(...V.map((x) => x.veut));
    // en « haut », chaque mot tient dans la part de sa colonne ; au-delà de deux colonnes, les phrases ne passent guère trois lignes
    const haut = Math.max(veut * Math.max(...V.map((x) => x.mot / x.veut)) + entre, V.length > 2 ? veut + entre - 6 : 0);
    // « 170 000 » seul au-dessus de ses cases ne dit rien : le nom de sa colonne l'accompagne
    const seul = T[0] && L.every((l) => /^\d/.test(l[0])), tete = (x, j) => (x ? `<th scope="col" role="columnheader"${j || seul ? '' : ' class="coin"'}>${x}</th>` : '<td role="cell"></td>'); // un coin vide n'est pas un titre de colonne
    const ligne = (l) => `<tr role="row"><th scope="row" role="rowheader">${seul ? `<small>${T[0]} </small>` : ''}${l[0]}</th>${l.slice(1).map((x, j) => `<td role="cell" data-de="${T[j + 1].replace(/"/g, '&quot;')}">${x}</td>`).join('')}</tr>`;
    return `<figure class="lt-tableau" data-l="${Math.ceil(total(P.map((x) => x.veut)) + entre + 2)}" data-h="${Math.ceil(haut)}" style="--c:${V.map((x) => `minmax(0,${Math.max(x.veut, grand * .6).toFixed(1)}fr)`).join(' ')};--k:${V.length > 4 ? 3 : Math.min(2, V.length)}"><table role="table"><thead role="rowgroup"><tr role="row">${T.map(tete).join('')}</tr></thead><tbody role="rowgroup">${L.map(ligne).join('')}</tbody></table>${b.legende ? `<figcaption>${b.legende}</figcaption>` : ''}</figure>`;
  },
  qr: (b) => `<dl class="lt-qr">${b.items.map((x) => `<div><dt>${x.q}</dt><dd>${x.r}</dd></div>`).join('')}</dl>`,
};

// Les parties. Une leçon à deux niveaux de titres est numérotée au premier. Un titre qui porte déjà son numéro (« 1. Sur quoi, et quand ? », « Étape 2 : … ») garde le sien, et les autres n'en ont pas.
const PROPRE = /^(?:(\d+)\.|((?:Étape|Erreur)\s\d+)\s?:)\s/;
function parties(texte) {
  const grand = texte.some((b) => b.t === 'H') ? 'H' : 'h', L = [{ blocs: [] }]; let g = 0, p = 0;
  for (const b of texte) {
    if (b.t === 'H') { g++; p = 0; } else if (b.t === 'h') p++;
    if (b.t === grand) L.push({ titre: b.texte, blocs: [] }); else L[L.length - 1].blocs.push(b.t === 'outil' ? { ...b, ou: `#partie-${g || 1}${p ? `-${p}` : ''}` } : b); // l'ancre de la page de la leçon (lib/cours/morceaux.ts)
  }
  const P = L.filter((x) => x.titre || x.blocs.length), propres = P.some((x) => PROPRE.test(x.titre || '')); let k = 0;
  return P.map((x) => { if (!x.titre) return x; const m = PROPRE.exec(x.titre), nom = m ? majuscule(x.titre.slice(m[0].length)) : x.titre; return { ...x, nom, n: propres ? m?.[1] || '' : String(++k), sur: m?.[2] || '' }; });
}

/* ---------- à vous : le geste de la leçon, avant de lire ---------- */
// Le même que dans la leçon pas à pas (espace/mains.js) : toucher une bougie, tirer une ligne, parier puis voir la suite. Nord, en petit, dit ce qu'il en pense.
const jeu = (n, m) => { const j = mainDe(n); return j ? `<section class="lt-main" aria-labelledby="lt-m"><div class="lt-main-d"><h2 id="lt-m" class="main-h" tabindex="-1">${j.h}</h2><p class="main-dit" aria-live="polite"></p>${j.html(m)}<div class="lt-main-nord"><i class="photo" data-humeur="calme" aria-hidden="true"></i><p aria-live="polite"></p></div></div></section>` : ''; };
function jouer(z, ctx, n, m) {
  if (!z) return () => {}; const photo = $('.photo', z), bulle = $('.lt-main-nord p', z); let retour = 0; const mine = (h) => { if (photo.dataset.humeur === h) return; photo.dataset.humeur = h; photo.innerHTML = ''; ctx.garnir(photo.parentNode); };
  const ici = Object.assign(Object.create(ctx), { mot: (t) => poser(bulle, t.replace(/\n/g, ' ')), humeur(h, _, duree = 2.2) { clearTimeout(retour); mine(h); if (h !== 'joie') retour = setTimeout(() => mine('calme'), duree * 1000); }, viser() {} });
  const fin = mainDe(n).monter(z, ici, m); ici.mot(mainDe(n).mot || ($('input', z) ? 'À vous : faites glisser.' : 'À vous : touchez le graphique.')); return () => { clearTimeout(retour); fin?.(); };
}

const voisine = (n, de) => LECONS[TOUTES[TOUTES.indexOf(n) + de]], etat = (c, n) => { const v = noteDe(c, n); return [`Leçon ${n}`, lecon(n).chapitre, `${LECONS[n].m} minutes`, entiereLue(c, n) ? 'lue' : estLue(c, n) ? 'essentiel lu' : 'pas encore lue', v === null ? '' : `quiz ${surCinq(v)} sur 5`].filter(Boolean).map((x) => `<span>${x}</span>`).join(''); };
export const texteEcran = {
  bande: (c, n) => `<div class="lt-tete"><button type="button" class="rond-clair retour-p" data-dou aria-label="Retour">${icone('retour')}</button><div><h1 tabindex="-1">${LECONS[n].t}</h1><p class="lt-etat">${etat(c, n)}</p></div></div>`,
  // la flèche fait ce que fait la touche Retour : l'écran d'avant. Venu d'ailleurs, il n'y en a pas : la liste des leçons. L'adresse s'écrit juste après ce montage, on attend qu'elle y soit pour le noter
  monter(z, ctx) {
    const e = history.state || {}, venu = (ctx.revient ? e.venu : e.espace) || ''; queueMicrotask(() => { if (z.isConnected) try { history.replaceState({ ...history.state, venu }, ''); } catch { /* tant pis */ } });
    $('[data-dou]', z).addEventListener('click', () => { if (venu) history.back(); else ctx.aller('apprendre', { sens: -1 }); });
  },
  feuille(c, n) {
    const a = voisine(n, -1), b = voisine(n, 1), lien = (x, t) => (x ? `<button type="button" data-vers="lecon/${x.n}"><small>${t}</small><b>${x.t}</b></button>` : '<span></span>');
    return `<div class="lt"><p class="lt-idee">${lecon(n).idee}</p><div class="lt-cote"></div><div class="lt-texte" aria-live="polite" aria-busy="true"><p class="doux">Un instant…</p></div><nav class="lt-voisines" aria-label="Leçons voisines">${lien(a, 'Précédente')}${lien(b, 'Suivante')}</nav></div><i class="lt-fil" aria-hidden="true"></i>`;
  },
  monterFeuille(f, ctx, n) {
    const c = ctx.c, corps = $('.lt-texte', f), cote = $('.lt-cote', f), redire = () => { const e = $('.lt-etat', ctx.racine); if (e) poser(e, etat(c, n)); };
    const lue = () => (entiereLue(c, n) ? `<p class="lt-lue">${icone('coche')}Leçon lue</p>` : '<button type="button" class="bouton" data-lue>Marquer comme lue</button><p class="lt-perdu" role="status"></p>');
    // Un outil se manipule sur la page de la leçon : on le dit à sa place, avec la porte qui y mène. En visite, cette porte sort de la visite ; dans la page seule, elle ouvre le site.
    const ou = SITE ? 'Ouvrir sur captentdb.fr' : c.vrai ? 'Ouvrir la page de la leçon' : 'Ouvrir, hors de la visite', outil = (b) => `<p class="lt-outil"><span>À manipuler\u00a0: ${b.titre}</span><a class="lien-simple" ${versEntiere(n, b.ou)} aria-label="${ou}\u00a0: ${b.titre.replace(/"/g, '&quot;')}">${ou}</a></p>`;
    function montrer(l, D) {
      let faites = 0, bonnes = 0, k = 0; const m = monde(c.ici); corps.removeAttribute('aria-live'); corps.removeAttribute('aria-busy');
      const P = parties(l.texte), bloc = (b) => (b.t === 'fig' ? D?.figure(b, k++) || '' : b.t === 'outil' ? outil(b) : BLOC[b.t]?.(b) || '');
      poser(corps, `<p class="lt-promesse">${l.promesse}</p>${jeu(n, m)}${P.map((x, i) => (x.nom ? `<section class="lt-part" aria-labelledby="lt-p${i}"><h2 id="lt-p${i}" tabindex="-1">${x.n ? `<span class="lt-n">${x.n}</span>` : ''}<span>${x.sur ? `<small>${x.sur}</small>` : ''}${x.nom}</span></h2>${x.blocs.map(bloc).join('')}</section>` : x.blocs.map(bloc).join(''))).join('')}`
        + `<section class="lt-retenir" aria-labelledby="lt-r"><h2 id="lt-r" tabindex="-1">À retenir</h2><ul>${l.retenir.map((x) => `<li>${x}</li>`).join('')}</ul><div class="lt-geste">${lue()}</div></section>`
        + `<section class="lt-quiz" aria-labelledby="lt-q"><h2 id="lt-q" tabindex="-1">Cinq questions</h2><ol>${l.quiz.map((q, i) => `<li data-q="${i}"><p>${q.q}</p><div class="lt-reponses">${q.r.map((r, j) => `<button type="button" data-r="${j}"><span>${r}</span><i></i></button>`).join('')}</div><p class="lt-dit" aria-live="polite"></p></li>`).join('')}</ol><p class="lt-note" role="status"></p></section>`
        + `<section class="lt-vocabulaire" aria-labelledby="lt-v"><h2 id="lt-v" tabindex="-1">Vocabulaire</h2><dl class="lt-mots">${l.mots.map((m) => `<div><dt>${m.terme}${m.en ? ` <small lang="en">${m.en}</small>` : ''}</dt><dd>${m.def}</dd></div>`).join('')}</dl></section>`);
      const large = new ResizeObserver((E) => { for (const e of E) former(e.target, e.contentRect.width); }); for (const t of $$('.lt-tableau', corps)) large.observe(t); fil.signal.addEventListener('abort', () => large.disconnect());
      const z = $('.lt-main', corps), ranger = jouer(z, ctx, n, m); if (z) ctx.garnir(z); fil.signal.addEventListener('abort', ranger);
      D?.monterFigures(corps, l, fil.signal, { la: !c.vus?.lire, lu() { (c.vus ||= {}).lire = true; ctx.garder(); } }); suivre([...(z ? [['lt-m', '', 'À vous de jouer']] : []), ...P.flatMap((x, i) => (x.nom ? [[`lt-p${i}`, x.n, x.sur ? `${x.sur}\u00a0: ${x.nom[0].toLowerCase()}${x.nom.slice(1)}` : x.nom]] : [])), ['lt-r', '', 'À retenir'], ['lt-q', '', 'Cinq questions'], ['lt-v', '', 'Vocabulaire']]);
      corps.addEventListener('click', (e) => {
        const b = e.target.closest('[data-r]'), li = b?.closest('[data-q]'); if (!b || li.dataset.faite) return; li.dataset.faite = 1; const q = l.quiz[+li.dataset.q], r = +b.dataset.r, bon = r === q.juste; faites++; if (bon) bonnes++;
        for (const x of $$('[data-r]', li)) { const oui = +x.dataset.r === q.juste, sien = x === b; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }
        poser($('.lt-dit', li), q.dit); if (faites < l.quiz.length) return;
        const avant = noteDe(c, n), z = $('.lt-note', corps); poser(z, `<b>${bonnes} sur ${l.quiz.length}</b><span>${avant !== null && surCinq(avant) > bonnes ? `Meilleure note : ${surCinq(avant)} sur 5.` : 'Note gardée.'}</span><span class="lt-envoi"></span><button type="button" class="lien-simple" data-refaire>Refaire</button>`); rangerNote(ctx, n, bonnes, l.quiz.length, $('.lt-envoi', z), true); poser($('.lt-geste', corps), lue()); redire();
      }, { signal: fil.signal });
      corps.addEventListener('click', (e) => { if (!e.target.closest('[data-refaire]')) return; faites = bonnes = 0; for (const li of $$('[data-q]', corps)) { delete li.dataset.faite; $('.lt-dit', li).textContent = ''; for (const x of $$('[data-r]', li)) { x.className = ''; x.removeAttribute('aria-disabled'); x.removeAttribute('aria-label'); $('i', x).innerHTML = ''; } } $('.lt-note', corps).textContent = ''; $('[data-r]', corps).focus({ preventScroll: true }); $('.lt-quiz', corps).scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' }); }, { signal: fil.signal });
    }
    // Le sommaire : à côté du texte sur un grand écran, où il suit la lecture ; replié au-dessus sur un petit, où un trait fin sous la barre dit où l'on en est.
    function suivre(L) {
      const etroit = matchMedia('(max-width:1000px)'), trait = $('.lt-fil', f), nb = L.filter((x) => /^lt-p/.test(x[0])).length, liste = `<ol>${L.map(([id, k, t]) => `<li><button type="button" data-partie="${id}">${k ? `<b>${k}</b>` : ''}<span>${t}</span></button></li>`).join('')}</ol>`; let attend = 0, ici = '';
      const placer = () => { poser(cote, etroit.matches ? `<details class="lt-plan"><summary><b>Dans cette leçon</b><span>${nb} parties</span></summary><nav aria-label="Dans cette leçon">${liste}</nav></details>` : `<nav class="lt-plan" aria-labelledby="lt-plan"><p id="lt-plan"><b>Dans cette leçon</b></p><i class="lt-avance"></i>${liste}</nav>`); ici = ''; lire(); };
      const lire = () => {
        attend = 0; if (!f.isConnected) return; const tete = $('.tete', ctx.racine)?.getBoundingClientRect().bottom || 0, r = corps.getBoundingClientRect(), part = borne((innerHeight * .8 - r.top) / Math.max(1, r.height)); let la = '';
        for (const [id] of L) { const h = document.getElementById(id); if (h && h.getBoundingClientRect().top < Math.max(tete + 60, innerHeight * .4)) la = id; } f.style.setProperty('--lu', part.toFixed(3)); trait.style.top = `${tete}px`;
        if (la !== ici) { ici = la; for (const b of $$('[data-partie]', cote)) { if (b.dataset.partie === la) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); } }
      };
      placer(); etroit.addEventListener('change', placer, { signal: fil.signal }); for (const q of ['scroll', 'resize']) addEventListener(q, () => { attend ||= requestAnimationFrame(lire); }, { signal: fil.signal, passive: true });
      cote.addEventListener('click', (e) => { const b = e.target.closest('[data-partie]'), h = b && document.getElementById(b.dataset.partie); if (!h) return; $('details', cote)?.removeAttribute('open'); h.focus({ preventScroll: true }); h.scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' }); }, { signal: fil.signal });
    }
    // le texte et le module qui dessine arrivent ensemble ; si le second manque, la leçon se lit quand même
    const fil = new AbortController(), ouvrir = () => Promise.all([entiere(n), import('./figures.js').catch(() => null)]).then(([l, D]) => f.isConnected && montrer(l, D), () => { if (f.isConnected) poser(corps, '<p class="doux">Le texte n’est pas arrivé. Votre connexion a peut-être coupé.</p><p><button type="button" class="bouton encre petit" data-relire>Réessayer</button></p>'); });
    f.addEventListener('click', (e) => { if (e.target.closest('[data-relire]')) { poser(corps, '<p class="doux">Un instant…</p>'); ouvrir(); } if (e.target.closest('[data-lue]')) { const z = $('.lt-geste', corps), b = e.target.closest('[data-lue]'); if (b.disabled) return; b.disabled = true; garderEntiere(ctx, n).then(() => { if (!f.isConnected) return; poser(z, lue()); redire(); ctx.dire('Leçon lue, c’est noté.'); }, () => { oublierNote(c, n, true); if (f.isConnected) { b.disabled = false; poser($('.lt-perdu', z), 'Ce n’est pas parti. Réessayez dans un instant.'); } }); } }, { signal: fil.signal });
    ouvrir(); return () => fil.abort();
  },
};
