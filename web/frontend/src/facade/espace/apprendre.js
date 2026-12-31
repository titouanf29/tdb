// Apprendre : la route de son monde, toutes les leçons, et une leçon en court que l'on manipule.
import { $, $$, poser, calme, typo, borne, relayer, centrer } from './commun.js';
import { icone } from '../cases.js';
import { pointsSemaine } from './gouts.js';
import { LECONS, monde, route, prochaine, etape, estLue, nb } from './compte.js';
import { prixDe, COURT } from '../mondes.js';
import { connecte } from '../adresses.js';
import { epure, brut, repli } from './simple.js';
import { table, monterTable } from './table.js';
import { TOUTES, aLire } from './missions.js';
import { noteDe, surCinq, noteCourte, surTrois, entiereLue, lueLe } from '../donnees/lecons.js';
import { CHAPITRES, lecon, versEntiere, MOTS } from './lecons.js';
import { dessin } from './dessins.js';
import { chandelles } from './bougies.js';
import { promeneur } from './recit.js';
import { tableau } from './tableaux.js';
import { mainDe, nomDe } from './mains.js';
import { quizEcran, teteLecon, dOuVient, sansCompte } from './quiz.js';
import { texteEcran } from './lecon-texte.js';

// la route monte vers la droite ; au téléphone, elle descend en serpentant (en % de la bande)
const onde = (i, n) => [7 + i * 86 / (n - 1), 66 - 41 * i / (n - 1) + Math.sin(i * 1.9 + .6) * 8], lacet = (i, n) => [50 + 20 * Math.sin(i * 1.25 + .5), (i + .5) / n * 100];
const ligneRoute = (n, haut) => { const p = Array.from({ length: n }, (_, i) => (haut ? lacet : onde)(i, n)).map(([x, y]) => (haut ? [x * 3, y * 10] : [x * 10, y * 3])), q = haut ? [[p[0][0] - 26, -4], ...p, [p[n - 1][0] - 60, 1050]] : [[-60, p[0][1] + 20], ...p, [1060, p[n - 1][1] - 26]]; let d = `M${q[0].map((v) => v.toFixed(1)).join(' ')}`; for (let i = 0; i < q.length - 1; i++) { const a = q[Math.max(0, i - 1)], b = q[i], c = q[i + 1], e = q[Math.min(q.length - 1, i + 2)]; d += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map((v) => v.toFixed(1)).join(' ')}`; } return d; };
// ce que raconte le parcours, pour les étapes que l'on voit vraiment : depuis le début, ou sans la première leçon quand on a déjà les bases
const POURQUOI = {
  crypto: ['La crypto va vite. On apprend d’abord à lire un prix, puis à limiter la casse, puis à repérer les arnaques.', 'La crypto va vite. On choisit un marché, on lit ses bougies, puis on apprend à limiter la casse.'],
  europe: ['Des entreprises que vous connaissez. On lit leur prix, puis on passe un premier ordre, sans prendre trop de risque.', 'Des entreprises que vous connaissez. On passe un ordre, on limite son risque, puis on écrit un plan.'],
  usa: ['À New York, tout se passe l’après-midi. On apprend à lire un prix, puis à savoir quand il bouge.', 'À New York, tout se passe l’après-midi. On apprend quand le prix bouge, puis à passer un ordre.'],
  or: ['On apprend à lire un prix, puis ce qui fait bouger l’or. Ensuite, on limite son risque avant de passer un ordre.', 'On commence par ce qui fait bouger l’or. Ensuite, on limite son risque avant de passer un ordre.'],
  devises: ['On apprend à lire un prix, puis ce que coûte un achat. Ensuite, on regarde à quelles heures les devises bougent.', 'On commence par ce que coûte un achat. Ensuite, on regarde à quelles heures les devises bougent.'],
}, pourquoi = (c, m) => (c.niveau === 2 ? 'On commence par le risque : combien engager à chaque achat. Ensuite, on écrit ses règles et on les teste sur le passé.' : POURQUOI[m.id][c.niveau === 1 && c.neuf ? 1 : 0]);
let deplie = false, theme = '', nonLues = false; const ouverts = new Set(); // ce qui était déplié le reste quand on revient d'une leçon ; le tableau garde ses filtres
const PARTOUT = '37 leçons', reprise = (c) => (c.encours && LECONS[c.encours.n] && c.encours.k ? LECONS[c.encours.n] : null);
// un seul grand bouton : reprendre ce que l'on a laissé au milieu, sinon la première leçon pas encore lue. Son titre est déjà écrit sur le chemin ; dans le tableau de qui trade, il ne l'est pas
const geste = (c, r) => (r ? 'Reprendre' : c.lues.length ? 'Continuer' : 'Commencer');
const suite = (c) => { const r = reprise(c), l = r || aLire(c); return l ? `<button type="button" class="bouton ap-suite" data-vers="lecon/${l.n}"><span>${brut(c) ? `<b>${geste(c, r)}</b><small>${l.t}, ${l.m} min</small>` : `<b>${geste(c, r)}, ${COURT} min</b><span class="invisible"> : ${l.t}</span>`}</span>${icone('fleche')}</button>` : `<button type="button" class="bouton ap-suite" data-vers="jouer"><span><b>S’entraîner</b><small>Les ${PARTOUT} sont lues</small></span>${icone('fleche')}</button>`; };
// une leçon lue se teste en trois questions, sur l'essentiel. Qui a fait les cinq questions de la leçon entière voit cette note-là, et y retourne : une note mène toujours à ses questions
const surSes3 = (c, n) => { const v = noteCourte(c, n); return v === null ? '' : `${surTrois(v)} sur 3`; };
const teste = (c, n) => { if (!estLue(c, n)) return ''; const v = noteDe(c, n), w = surSes3(c, n), t = LECONS[n].t; return v !== null ? `<a class="ap-quiz" ${versEntiere(n, '#quiz')} aria-label="Leçon entière, ${surCinq(v)} sur 5. Refaire ses cinq questions, ${t}">${surCinq(v)} sur 5</a>` : `<button type="button" class="ap-quiz" data-vers="lecon/${n}/quiz" aria-label="${w ? `Essentiel, ${w}. Refaire les trois questions` : 'Se tester en trois questions'}, ${t}">${w || 'Se tester'}</button>`; };
// une leçon lue porte sa coche, se relit et se teste
const lignes = (c, l) => `<ul class="ap-liste">${l.map((n) => { const lue = estLue(c, n); return `<li class="${lue ? 'faite' : ''}"><button type="button" data-vers="lecon/${n}"><b aria-hidden="true">${lue ? icone('coche') : ''}</b><span>${LECONS[n].t}${lue ? '<span class="invisible">, leçon lue</span>' : ''}</span></button>${teste(c, n)}</li>`; }).join('')}</ul>`;
// un thème pas encore ouvert dit combien il a de leçons, jamais « 0 »
const combienLues = (c, l) => { const n = l.filter((x) => estLue(c, x)).length; return n ? `${n} sur ${l.length}` : `${l.length} leçon${l.length > 1 ? 's' : ''}`; };
// le glossaire : une autre page du site, qui demande un compte
const glossaire = (c, dit) => (c.vrai ? `<p class="ap-ailleurs"><span>${dit}<a class="lien-simple" href="/learn/glossaire">${dit ? 'Le glossaire' : 'Glossaire'}</a></span></p>` : ''), ECHAPPE = 'Un mot vous échappe ? ';

/* --- qui trade déjà : des chiffres, un tableau, deux filtres --- */
const RIEN = '<span class="tb-rien" aria-label="non">·</span>', courte = ((f) => (t) => f.format(t).replace(/^1 /, '1er '))(new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' })), themeDe = (n) => CHAPITRES.find(([, l]) => l.includes(n));
const COLONNES = (c) => [
  { id: 'nom', nom: 'Titre', sens: 1, v: (l) => l.t, html: (l) => `<span><b>${l.t}</b></span>` },
  { id: 'n', nom: 'N°', dit: 'Le numéro de la leçon, le même que sur la vidéo', sens: 1, v: (l) => l.n, html: (l) => String(l.n) },
  { id: 'theme', nom: 'Thème', sens: 1, v: (l) => themeDe(l.n)[2], html: (l) => themeDe(l.n)[2] },
  { id: 'min', nom: 'Minutes', sens: 1, v: (l) => l.m, html: (l) => String(l.m) },
  { id: 'lue', nom: 'Lue', tel: true, v: (l) => (estLue(c, l.n) ? lueLe(c, l.n)?.getTime() || Date.now() : null), html: (l) => (!estLue(c, l.n) ? RIEN : entiereLue(c, l.n) ? `<span class="ap-lue">${icone('coche')}${lueLe(c, l.n) ? courte(lueLe(c, l.n)) : 'Oui'}</span>` : '<span class="ap-moitie">Essentiel</span>') },
  { id: 'quiz', nom: 'Quiz', dit: 'La meilleure note aux cinq questions de la leçon entière', v: (l) => noteDe(c, l.n), html: (l) => { const v = noteDe(c, l.n); return v === null ? RIEN : `${surCinq(v)}/5`; } },
];
const choisies = (c) => TOUTES.filter((n) => (!theme || themeDe(n)[2] === theme) && (!nonLues || !estLue(c, n))).map((n) => LECONS[n]);
const tableau37 = (c) => ({ id: 'lecons', nom: 'Les leçons', colonnes: COLONNES(c), lignes: choisies(c), cle: (l) => String(l.n), la: 'quiz', vers: (l) => 'lecon/' + l.n, vide: nonLues ? 'Tout est lu dans ce thème.' : '' });
const chiffre = (t, v, plus = '') => `<div><dt>${t}</dt><dd>${v}${plus ? ` <small>${plus}</small>` : ''}</dd></div>`;
function chiffresDe(c) { const q = TOUTES.map((n) => noteDe(c, n)).filter((v) => v !== null); return `<dl class="p-chiffres ap-chiffres">${chiffre('Leçons lues', c.lues.length, 'sur 37')}${chiffre('Quiz, moyenne', q.length ? `${nb(q.reduce((a, b) => a + b, 0) / q.length, 0)} %` : '0', q.length ? `sur ${q.length} fait${q.length > 1 ? 's' : ''}` : 'fait')}</dl>`; }
const filtresDe = () => `<div class="ap-filtres" role="group" aria-label="Filtrer les leçons">${['', ...CHAPITRES.map((x) => x[2])].map((x) => `<button type="button" data-theme="${x}" aria-pressed="${x === theme}">${x || 'Tous les thèmes'}</button>`).join('')}</div>`;

// Le même écran pour qui débute et pour qui a les bases : un bouton, le chemin, puis tout le reste, replié. Rien sur ce que l'on n'a pas fait : ni missions, ni jours de suite.
export const apprendre = {
  titre: 'Apprendre',
  explique(c) { if (brut(c)) return 'Les 37 leçons.\nTriez, filtrez, ouvrez.'; const e = etape(c), n = e.r.filter((l) => !estLue(c, l.n)).length; return e.fini ? 'Sept étapes, bouclées.\nOn essaie un autre marché ?' : n === 1 ? `Plus qu’une étape.\n${COURT} minutes, et c’est bouclé.` : `Encore ${n} étapes.\nLa prochaine : ${COURT} minutes.`; },
  autour: (c) => (brut(c) ? [] : [['.repli:not([open])', 'Les 37 leçons\nsont là-dedans.'], ['.chapitres section,.ap-theme', (x) => { const l = $$('li', x), n = l.filter((i) => i.classList.contains('faite')).length; return !n ? 'Piochez.\nL’ordre n’est qu’une idée.' : n === l.length ? 'Tout lu, ici.\nBravo.' : `${n} sur ${l.length}, ici.\nÇa avance.`; }]]),
  bande(c) {
    if (brut(c)) return `<div class="ap-tete"><div><h1 tabindex="-1">Leçons</h1>${pointsSemaine(c)}</div>${suite(c)}</div>${chiffresDe(c)}`;
    const r = route(c), p = prochaine(c), k = r.indexOf(p), n = r.length, fait = r.filter((l) => estLue(c, l.n)).length, m = monde(c.ici), [x, y] = onde(k, n), [xv, yv] = lacet(k, n), loin = Math.max(0, k - 2), svg = (haut, plus = '') => `<svg class="${haut ? 'r-haute' : 'r-large'}${plus}" viewBox="${haut ? '0 0 300 1000' : '0 0 1000 300'}" preserveAspectRatio="none" aria-hidden="true"><path d="${ligneRoute(n, haut)}"/></svg>`;
    return `<div class="ap-tete"><div class="r-mots"><h1 tabindex="-1">Votre parcours, côté ${m.cote}</h1><p class="sous">${pourquoi(c, m)}</p>${pointsSemaine(c)}</div>${suite(c)}</div><div class="route" style="--n:${n};--s:${loin};--fx:${fait ? x.toFixed(1) : 0}%;--fy:${fait ? yv.toFixed(1) : 0}%">${svg(0) + svg(0, ' faite') + svg(1) + svg(1, ' faite')}<ol>${r.map((l, i) => { const [a, b] = onde(i, n), [av, bv] = lacet(i, n), lue = estLue(c, l.n); return `<li style="--x:${a.toFixed(1)}%;--y:${b.toFixed(1)}%;--xv:${av.toFixed(1)}%;--yv:${bv.toFixed(1)}%;--l:${(av > 50 ? av : 100 - av).toFixed(1)};--dy:${((av > 50 ? .5 : -.5) * (lacet(i + 1, n)[0] - lacet(i - 1, n)[0])).toFixed(0)}px" class="${lue ? 'faite' : ''}${i < loin ? ' loin' : ''}${l === p ? ' ici' : ''}${av > 50 ? ' a-gauche' : ''}"><button type="button" data-vers="lecon/${l.n}"><i>${lue ? icone('coche') : i + 1}</i><span><b>${l.t}</b><small>${l === p && !lue ? `${c.encours?.n === l.n ? 'On reprend ici.' : fait ? 'Vous en êtes là.' : 'On commence ici.'} ${COURT}\u00a0min` : ''}</small>${lue ? '<span class="invisible">, leçon lue</span>' : ''}</span></button></li>`; }).join('')}</ol>${loin ? `<button type="button" class="deja" style="--xv:${((lacet(loin - 1, n)[0] + lacet(loin, n)[0]) / 2).toFixed(1)}%">${icone('coche')}${loin > 1 ? `Étapes 1 à ${loin} faites` : 'Étape 1 faite'}</button>` : ''}<i class="place-nord${xv > 50 ? ' a-droite' : ''}" style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--xv:${xv.toFixed(1)}%;--yv:${yv.toFixed(1)}%"></i></div>`;
  },
  feuille(c) {
    if (brut(c)) return `<section class="carte ap-table"><div class="tete-bloc"><h2>Les ${PARTOUT}</h2>${glossaire(c, '')}<label class="bascule"><input type="checkbox" data-non-lues${nonLues ? ' checked' : ''}><i></i><span>À lire</span></label></div>${filtresDe()}<div class="ap-lignes">${table(tableau37(c))}</div></section>`;
    const n = c.lues.length, s = n > 1 ? 's' : '';
    if (epure(c)) return `${n ? `<p class="ap-ligne"><b>${n}</b> leçon${s} lue${s} sur 37.</p>` : ''}${repli(c, 'Toutes les leçons', `<h2 class="invisible">Les ${PARTOUT}</h2><div class="chapitres">${CHAPITRES.map(([t, l]) => `<section><h3>${t}</h3>${lignes(c, l)}</section>`).join('')}</div>`, 'lecons')}${glossaire(c, ECHAPPE)}`;
    return `<div class="f-tete ap-tout"><h2>Toutes les leçons</h2><p class="doux">${n ? `${n} lue${s} sur 37.` : 'Dans l’ordre, ou en piochant.'}</p></div><div class="ap-themes">${CHAPITRES.map(([t, l], i) => `<details class="ap-theme" data-i="${i}"><summary><b>${t}</b><small>${combienLues(c, l)}</small>${icone('bas')}</summary>${lignes(c, l)}</details>`).join('')}</div>${glossaire(c, ECHAPPE)}`;
  },
  monterFeuille(f, ctx) {
    const c = ctx.c, d = $('[data-repli="lecons"]', f); if (d) { d.open = deplie = deplie && ctx.revient; d.addEventListener('toggle', () => { deplie = d.open; }); }
    if (!ctx.revient) ouverts.clear(); for (const x of $$('.ap-theme', f)) { x.open = ouverts.has(x.dataset.i); x.addEventListener('toggle', () => ouverts[x.open ? 'add' : 'delete'](x.dataset.i)); }
    if (!brut(c)) return; const z = $('.ap-lignes', f); let T = null; const montrer = () => { T?.fermer(); const o = tableau37(c); poser(z, table(o)); T = o.lignes.length ? monterTable(z, o) : null; }; const o = tableau37(c); if (o.lignes.length) T = monterTable(z, o);
    f.addEventListener('click', (e) => { const b = e.target.closest('[data-theme]'); if (!b) return; theme = b.dataset.theme; for (const x of $$('[data-theme]', f)) x.setAttribute('aria-pressed', x === b); centrer(b.parentNode, b, true); montrer(); }); f.addEventListener('change', (e) => { if (!e.target.matches('[data-non-lues]')) return; nonLues = e.target.checked; montrer(); }); return () => T?.fermer();
  },
  monter(z, ctx) { if (brut(ctx.c)) return; const deja = $('.deja', z); if (deja) deja.addEventListener('click', () => { deja.closest('.route').classList.add('entiere'); $('.route li button', z).focus({ preventScroll: true }); }); // la route se déroule jusqu'à son début
    /* la route se colore jusqu'où l'on est */ if (!calme.matches) for (const p of $$('svg.faite', z)) p.animate([{ clipPath: p.classList.contains('r-haute') ? `inset(${getComputedStyle(p).clipPath.slice(6).split(' ')[0]} -20px 100% -20px)` : 'inset(-20px 100% -20px -20px)' }, { clipPath: getComputedStyle(p).clipPath }], { duration: 1000, delay: 200, easing: 'cubic-bezier(.3,.8,.2,1)', fill: 'backwards' }); const i = $('li.ici', z); if (i) ctx.viser(i, 2600);
    // la bande s'allonge juste ce qu'il faut pour que le nom le plus bas tienne au-dessus de la feuille, quelle que soit la fenêtre
    const r = $('.route', z), caler = () => { const bas = Math.max(...$$('li button>span', r).map((x) => (x.offsetParent && getComputedStyle(x).visibility !== 'hidden' ? x.getBoundingClientRect().bottom : 0))) - r.getBoundingClientRect().bottom; r.style.marginBottom = bas > 4 ? Math.ceil(bas - 4) + 'px' : ''; }, oeil = new ResizeObserver(caler); caler(); oeil.observe(r); return () => oeil.disconnect(); },
};

/* ---------- la leçon ---------- */
// Quatre pages, une seule mise en page : le titre ne bouge pas, les mots sont à gauche, ce que l'on regarde ou touche est à droite.
// Un seul compteur, les quatre traits ; dessous, le nom de la leçon. Une seule sortie, la croix (quiz.js) : elle ramène là d'où l'on vient.
// Sur ces leçons-là, tirer ne suffit pas : il y a un endroit à trouver, et c'est Nord, content, qui dit qu'on y est.
const CHERCHER = [25, 29, 33, 34];
const pasAPas = {
  bande: (c, n) => `${teteLecon(n, 4, 1, 'Quitter la leçon')}<div class="lecon-zone"></div><div class="lecon-bas"><div class="debout"><i class="place-nord" data-ry=".22"></i><p class="mot-nord" aria-live="polite">${typo(MOTS[n])}</p></div><button type="button" class="lien-simple lecon-retour" data-dou hidden></button><button type="button" class="bouton" data-suite><span>Continuer</span></button></div>`,
  monter(z, ctx, n) {
    const l = lecon(n), c = ctx.c, m = monde(c.ici), main = mainDe(l.n), zone = $('.lecon-zone', z), bas = $('.lecon-bas', z), suite = $('[data-suite]', z), retour = $('[data-dou]', z), jauge = $('.jauge', z), pas = ['idee', 'main', 'question', 'fin'];
    // venu : l'écran de l'espace qui attend juste avant. Sans compte, une leçon n'est lue que si l'on vient de la lire : celles du compte d'exemple ne comptent pas
    const s = (ctx.revient && history.state) || {}, venu = dOuVient(ctx), libre = sansCompte(c, venu), dehors = ctx.porte || (libre && !venu), lue = () => (libre ? !!c.luesLe?.[l.n] : estLue(c, l.n));
    const premiere = !lue(), garde = c.encours?.n === l.n ? c.encours : null, debut = borne(s.question ?? garde?.k ?? 0, 0, premiere ? 2 : 3); let k = -1, reponse = garde?.r ?? -1, finie = false, suivante = null, ranger = null, attend = 0, repliee = null, geste = debut > 1; const T = tableau(l.n, m), coin = $('.place-nord', bas);
    // déjà lue : aller plus loin, ou vérifier ce que l'on a retenu
    const plusLoin = () => { const w = surSes3(c, l.n); return `<p class="l-plus"><a class="lien-simple" ${versEntiere(l.n)}>Lire la leçon entière</a><button type="button" class="lien-simple" data-tester aria-label="Se tester en trois questions${w ? `, meilleure note : ${w}` : ''}">Se tester${w ? ` : ${w}` : ''}</button></p>`; };
    const PAGES = {
      idee: () => `<h1 tabindex="-1">${l.t.replace(/([ \u00a0\u202f]:) (.+)$/, '$1 <span class="suite-titre">$2</span>')}</h1><p class="grande l-mots">${l.idee}</p>${lue() ? plusLoin() : ''}${T ? `<div class="l-vue l-graphe">${nomDe(T.x, T.dit)}<div class="l-k"></div></div>` : `<div class="l-vue l-image">${dessin(l.n, m)}</div>`}`,
      main: () => `<h1 class="main-h" tabindex="-1">${main.h}</h1><p class="main-dit l-mots" aria-live="polite"></p>${main.html(m)}`,
      question: () => `<h1 tabindex="-1">${l.q}</h1>${T && l.regarde ? '<div class="l-rappel"></div>' : ''}<div class="l-vue reponses">${l.r.map((r, i) => `<button type="button" data-r="${i}"><span>${r}</span><i></i></button>`).join('')}</div><p class="l-pourquoi l-mots" aria-live="polite"></p>`,
      // la fin tient sans défiler : Nord, ce qui est fait, ce qui vient ensuite. Sans compte, ce qui vient ensuite, c'est le compte
      fin() {
        const page = (h, dit) => `<div class="fin-mots"><h1 tabindex="-1">${h}</h1><p class="grande">${dit}</p></div><div class="l-vue fin-nord"><p class="mot-nord" aria-live="polite">Bravo !</p><i class="place-nord" data-ry="-.16"></i></div>`;
        if (libre) return page(Object.keys(c.luesLe).length > 1 ? 'Leçon faite.' : 'Première leçon faite.', connecte() ? 'Vous êtes en visite. Dans votre espace, vos leçons comptent.' : 'Créez votre compte pour garder votre progression.');
        suivante = aLire(c); const boucle = premiere && etape(c).fini && route(c).some((x) => x.n === l.n); return page('Leçon terminée.', suivante ? `${boucle ? 'Votre parcours est fini. Pour continuer' : 'Ensuite'}<b>${suivante.t}</b>` : `Les ${PARTOUT} sont lues. Place à l’entraînement.`);
      },
    };
    // où l'on en est : gardé dans le compte tant que la leçon n'est pas finie, pour reprendre au même écran
    const retenir = () => { if (finie) delete c.encours; else if (k) c.encours = { n: l.n, k, r: reponse }; else if (c.encours?.n === l.n) delete c.encours; ctx.garder(); };
    // ce que dit le grand bouton. Un geste est demandé : « Passer » reste discret, et « Continuer » s'allume quand il est fait
    const direSuite = () => { const e = pas[k], passe = e === 'main' && !geste; suite.classList.toggle('lb-passe', passe); suite.classList.toggle('pale', e === 'question' && reponse < 0); $('span', suite).textContent = typo(e !== 'fin' ? (passe ? 'Passer' : 'Continuer') : libre ? (connecte() ? 'Ouvrir mon espace' : 'Créer mon compte gratuit') : suivante ? `Leçon suivante, ${COURT} min` : 'S’entraîner'); };
    // Les gestes (mains.js) se jouent sans savoir ce que ce bouton en fait : on les regarde faire. Rend le ctx qu'ils reçoivent, dont Nord dit, par sa joie, que c'est trouvé
    function guetter(page) {
      const fait = () => { if (geste) return; geste = true; if (pas[k] === 'main') direSuite(); }, tire = (e) => { if (!CHERCHER.includes(l.n) && e.target.closest('.l-k.tirable')) fait(); };
      page.addEventListener('input', fait); page.addEventListener('pointerup', tire); page.addEventListener('keydown', (e) => { if (/^(Arrow|Page)(Up|Down)$/.test(e.key)) tire(e); }); page.addEventListener('click', (e) => { if (e.target.closest('.l-gestes [data-g]')) fait(); }, true); // avant le geste lui-même, qui retire souvent ses boutons
      return Object.assign(Object.create(ctx), { humeur(h, ...x) { if (h === 'joie' || h === 'fier') fait(); ctx.humeur(h, ...x); } });
    }
    function montrer(i, sens = 1) {
      ranger?.(); ranger = null; k = i; const e = pas[i], fin = e === 'fin', vieux = zone.firstElementChild, neuf = document.createElement('div'); neuf.className = `lecon-page l-deux lp-${e}`; if (fin) { finie = true; if (premiere) (c.luesLe ||= {})[l.n] ||= Date.now(); if (!estLue(c, l.n)) { c.lues.push(l.n); c.missions[0] = 1; ctx.signaler('lecon'); } } retenir();
      poser(neuf, PAGES[e]()); jauge.setAttribute('aria-valuenow', i + 1); jauge.setAttribute('aria-valuetext', `Écran ${i + 1} sur 4`); [...jauge.children].forEach((x, j) => x.classList.toggle('on', j <= i)); if (vieux && !calme.matches && !vieux.matches('.lp-fin')) { vieux.classList.add('part'); vieux.inert = true; zone.append(neuf); relayer([vieux], [neuf], sens, () => vieux.remove()); } else zone.replaceChildren(neuf);
      if (vieux) $('h1', neuf).focus({ preventScroll: true }); if (scrollY > 30) scrollTo({ top: 0, behavior: 'instant' }); direSuite();
      const debout = $('.debout', bas), rentre = debout.hidden && !fin; bas.classList.toggle('lb-fin', fin); debout.hidden = fin; retour.hidden = !fin; if (rentre) ctx.loger(coin); // on revient de la fin : Nord reprend son coin
      if (e === 'idee' && vieux) ctx.mot(MOTS[l.n]); if (e === 'idee' && T) ranger = promener(neuf);
      if (e === 'main') { ranger = main.monter(neuf, guetter(neuf), m); const c = $('input', neuf); ctx.mot(main.mot || (c ? 'À vous de jouer :\nfaites glisser.' : 'À vous :\ntouchez le graphique.')); ctx.humeur('montre', 1); ctx.viser(c || $('.l-k,.louche', neuf), 2400); }
      if (e === 'question') { if (T && l.regarde) ranger = rappeler($('.l-rappel', neuf)); if (reponse >= 0) { corriger(); ctx.mot('Déjà répondu.\nOn continue ?'); } else { ctx.mot('Une question,\nsans piège.'); ctx.humeur('cherche', 1, 1.8); } }
      if (fin) { retour.textContent = typo(dehors ? 'Revenir à la présentation' : !venu || venu === 'apprendre' ? 'Retour à Apprendre' : 'Revenir'); ctx.loger($('.place-nord', neuf)); setTimeout(() => { if (!neuf.isConnected || neuf.closest('.part')) return; ctx.humeur('joie'); ctx.viser(suite, 6000); }, calme.matches ? 0 : 430); }
    }
    // Le graphique se trace, puis Nord quitte son coin, monte dessus et marche jusqu'à ce dont parle la leçon.
    function promener(page) {
      const hote = $('.l-k', page), { x, pts, marche } = T, g = chandelles(hote, { ...T.o, muet: false, marge: calme.matches ? 0 : 46, epingles: calme.matches ? pts : [], nom: `${l.t}. ${x.A.n}`, fmt: (v) => prixDe(x.A, v) }), attentes = [], dans = (ms, f) => attentes.push(setTimeout(f, ms)), bulle = $('.lecon-bas .mot-nord', z); let P = null; if (calme.matches) return () => g.fermer(); g.tracer(1000);
      const rentrer = () => { if (!P) return; P.descendre(coin); P = null; bulle.classList.remove('partie'); ctx.humeur('calme'); };
      dans(1150, () => { const l2 = marche || pts.map((p) => p.i), pas2 = 900; P = promeneur(ctx, hote, g); P.cadrer(); P.aller(l2[0], 1, { trait: T.trait || T.o.trait }); P.monter(); bulle.classList.add('partie');
        l2.forEach((i, n) => { dans(520 + n * (pas2 + 560), () => { if (!P) return; if (n) P.aller(i, pas2, { trait: T.trait || T.o.trait }); dans(n ? pas2 : 60, () => { if (!P) return; if (pts[n]) { g.changer({ epingles: pts.slice(0, n + 1) }, 0); ctx.humeur('montre', 1, .8); } else if (n === l2.length - 1) ctx.humeur('montre', T.sens || (i > (T.o.de + T.o.a) / 2 ? -1 : 1), 1.4); }); }); }); dans(520 + l2.length * (pas2 + 560) + 700, rentrer); });
      return () => { attentes.forEach(clearTimeout); rentrer(); g.fermer(); };
    }
    // le même graphique, en petit, à côté de la question : une image, que l'on ne parcourt plus. Trop bas pour ses prix et ses dates, il garde sa forme.
    function rappeler(hote) { const g = chandelles(hote, { ...T.o, axes: hote.clientHeight > 125, nom: `Le graphique que vous venez de voir : ${T.x.A.n}`, fmt: (v) => prixDe(T.x.A, v) }); hote.setAttribute('role', 'img'); for (const a of ['tabindex', 'aria-valuemin', 'aria-valuemax', 'aria-valuenow', 'aria-valuetext']) hote.removeAttribute(a); return () => g.fermer(); }
    // la réponse donnée reste affichée : on peut revenir la relire, elle ne se rejoue pas
    function corriger() { const bon = reponse === l.juste; $$('[data-r]', zone.lastElementChild).forEach((x) => { const oui = +x.dataset.r === l.juste, sien = +x.dataset.r === reponse; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }); poser($('.l-pourquoi', zone.lastElementChild), `<b>${bon ? 'C’est ça.' : 'Pas tout à fait.'}</b> ${l.pourquoi}`); return bon; }
    zone.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b || reponse >= 0) return; reponse = +b.dataset.r; const bon = corriger(); retenir(); direSuite(); ctx.humeur(bon ? 'joie' : 'doux'); ctx.mot(bon ? ['Bien vu !', 'Et voilà !', 'Tout juste.', 'Joli !'][l.n % 4] : ['On apprend\nmieux comme ça.', 'Ça arrive à\ntout le monde.', 'Celle-là, on\nla retient.'][l.n % 3]); suite.focus({ preventScroll: true }); if (bas.getBoundingClientRect().bottom > innerHeight + 8) bas.scrollIntoView({ block: 'end', behavior: calme.matches ? 'auto' : 'smooth' }); if (!calme.matches && !bon) b.animate([0, -8, 7, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340 }); });

    /* la touche Retour : chaque écran a son entrée dans l'historique, comme les questions de l'inscription. Chacune retient d'où l'on vient, pour y revenir pour de bon, sans empiler une page de plus */
    const etat = () => history.state || {}, noter = (i, neuve) => { ctx.etape(i, neuve); try { history.replaceState({ ...etat(), venu }, ''); } catch { /* tant pis */ } };
    // l'adresse de la leçon s'écrit juste après ce montage : on attend qu'elle y soit
    queueMicrotask(() => { if (!z.isConnected) return; try { history.replaceState(s.question === undefined ? { ...etat(), venu } : { ...etat(), ...s, question: debut }, ''); } catch { return; } if (s.question === undefined) { noter(0); for (let i = 1; i <= debut; i++) noter(i, true); } });
    // quitter la leçon : on replie ses écrans d'abord, pour que Retour n'y ramène jamais en boucle
    const reculer = (n, secours) => { attend = setTimeout(() => { attend = 0; if (z.isConnected && !z.classList.contains('part')) secours(); }, 700); history.go(-n); };
    const replier = (f) => { if (attend) return; const n = etat().rang || 0; if (!n) { f(); return; } repliee = f; reculer(n, () => { repliee = null; f(); }); };
    const sortir = (el) => { if (attend) return; const n = etat().rang || 0, f = () => ctx.aller('apprendre', { sens: -1, remplace: true }); if (dehors) replier(() => ctx.sortir({ el })); else if (venu) reculer(n + 1, f); else replier(f); };
    ctx.auRetour((e) => { clearTimeout(attend); attend = 0; if (repliee) { const f = repliee; repliee = null; f(); return; } const vers = borne(e.question | 0, 0, 3), i = vers === 3 && !estLue(c, l.n) ? 2 : vers; if (i !== vers) noter(i); if (i !== k) montrer(i, Math.sign(i - k)); });
    for (const b of [$('[data-quitter-lecon]', z), retour]) b.addEventListener('click', () => sortir(b));
    zone.addEventListener('click', (e) => { if (e.target.closest('[data-tester]')) replier(() => ctx.aller(`lecon/${l.n}/quiz`, { sens: 1, remplace: true })); });
    suite.addEventListener('click', (e) => { if ((e.detail > 1 && !k) || attend) return; /* le double clic sur « Leçon suivante » ne saute pas la première page */ if (pas[k] === 'fin') { if (libre && connecte()) { location.assign('/espace/apprendre'); return; } const vers = libre ? 'inscription' : suivante ? 'lecon/' + suivante.n : 'jouer'; replier(() => ctx.aller(vers, { sens: 1, remplace: true })); return; } if (pas[k] === 'question' && reponse < 0) { ctx.mot('Choisissez d’abord.'); ctx.humeur('montre', 1); return; } montrer(k + 1); noter(k, true); });
    montrer(debut); if (garde && debut) ctx.mot('On reprend ici.'); setTimeout(() => k === 0 && ctx.humeur('montre', 1), 700); return () => { clearTimeout(attend); ranger?.(); };
  },
};
// Une adresse, trois écrans : la leçon pas à pas, ses trois questions (« lecon/7/quiz »), ou, pour qui trade déjà, la leçon entière en texte, avec ses cinq questions au bout.
const enTexte = () => !!document.querySelector('#espace.brut'), num = (n) => (LECONS[n] ? +n : 1), celui = (quoi) => (enTexte() ? texteEcran : quoi === 'quiz' ? quizEcran : pasAPas);
export const leconEcran = {
  explique: (c, n, quoi) => (enTexte() ? null : quoi === 'quiz' ? 'Trois questions sur l’essentiel.\nOn peut les refaire.' : 'Prenez votre temps.\nIci, je ne mets pas de note.'), titre: (c, n, quoi) => (quoi === 'quiz' && !enTexte() ? 'Trois questions, ' : '') + LECONS[num(n)].t,
  get plein() { return !enTexte(); }, get nu() { return !enTexte(); }, get nuit() { return !enTexte(); }, get classe() { return enTexte() ? 'e-lecon-texte' : 'e-lecon'; },
  bande: (c, n, quoi) => celui(quoi).bande(c, num(n)), feuille: (c, n) => (enTexte() ? texteEcran.feuille(c, num(n)) : ''),
  monter: (z, ctx, n, quoi) => celui(quoi).monter?.(z, ctx, num(n)), monterFeuille: (f, ctx, n) => (enTexte() ? texteEcran.monterFeuille(f, ctx, num(n)) : undefined),
};
