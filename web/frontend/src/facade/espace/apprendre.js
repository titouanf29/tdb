// Apprendre : la route de son monde, toutes les leçons, et une leçon en court que l'on manipule.
import { $, $$, poser, calme, typo, borne, relayer, centrer } from './commun.js';
import { icone } from '../cases.js';
import { LECONS, monde, route, prochaine, etape, estLue, nb } from './compte.js';
import { prixDe, COURT } from '../mondes.js';
import { epure, brut, repli } from './simple.js';
import { table, monterTable } from './table.js';
import { TOUTES, aLire, missions, listeMissions, titreMissions, serieHtml } from './missions.js';
import { noteDe, surCinq, lueLe, lireJournee, journeeVue } from '../donnees/lecons.js';
import { CHAPITRES, lecon, MOTS } from './lecons.js';
import { dessin } from './dessins.js';
import { chandelles } from './bougies.js';
import { promeneur } from './recit.js';
import { tableau } from './tableaux.js';
import { mainDe, nomDe } from './mains.js';
import { SITE } from '../adresses.js';
import { quizEcran } from './quiz.js';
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
let deplie = false, theme = '', nonLues = false; // « Toutes les leçons » reste ouvert quand on revient d'une leçon ; le tableau garde ses filtres
const PARTOUT = '37 leçons', reprise = (c) => (c.encours && LECONS[c.encours.n] && c.encours.k ? LECONS[c.encours.n] : null);
// un seul grand bouton : reprendre ce que l'on a laissé au milieu, sinon la première leçon pas encore lue
const suite = (c) => { const r = reprise(c), l = r || aLire(c); return l ? `<button type="button" class="bouton ap-suite" data-vers="lecon/${l.n}"><span><b>${r ? 'Reprendre' : c.lues.length ? 'Continuer' : 'Commencer'}</b><small>${l.t}, ${brut(c) ? l.m : COURT} min</small></span>${icone('fleche')}</button>` : `<button type="button" class="bouton ap-suite" data-vers="jouer"><span><b>S’entraîner</b><small>Les ${PARTOUT} sont lues</small></span>${icone('fleche')}</button>`; };
const noteDite = (c, n) => { const v = noteDe(c, n); return v === null ? '' : `${surCinq(v)} sur 5`; };
const teste = (c, n) => (estLue(c, n) ? `<button type="button" class="ap-quiz" data-vers="lecon/${n}/quiz" aria-label="${noteDite(c, n) ? `Quiz, ${noteDite(c, n)}. Le refaire` : 'Se tester en cinq questions'}, ${LECONS[n].t}">${noteDite(c, n) || 'Se tester'}</button>` : '');

/* --- qui trade déjà : des chiffres, un tableau, deux filtres --- */
const RIEN = '<span class="tb-rien" aria-label="non">·</span>', COURTE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'short', timeZone: 'Europe/Paris' }), themeDe = (n) => CHAPITRES.find(([, l]) => l.includes(n));
const COLONNES = (c) => [
  { id: 'nom', nom: 'Titre', sens: 1, v: (l) => l.t, html: (l) => `<span><b>${l.t}</b></span>` },
  { id: 'n', nom: 'N°', dit: 'Le numéro de la leçon, le même que sur la vidéo', sens: 1, v: (l) => l.n, html: (l) => String(l.n) },
  { id: 'theme', nom: 'Thème', sens: 1, v: (l) => themeDe(l.n)[2], html: (l) => themeDe(l.n)[2] },
  { id: 'min', nom: 'Minutes', sens: 1, v: (l) => l.m, html: (l) => String(l.m) },
  { id: 'lue', nom: 'Lue', tel: true, v: (l) => (estLue(c, l.n) ? lueLe(c, l.n)?.getTime() || Date.now() : null), html: (l) => (estLue(c, l.n) ? `<span class="ap-lue">${icone('coche')}${lueLe(c, l.n) ? COURTE.format(lueLe(c, l.n)) : 'Oui'}</span>` : RIEN) },
  { id: 'quiz', nom: 'Quiz', dit: 'La meilleure note aux cinq questions', v: (l) => noteDe(c, l.n), html: (l) => { const v = noteDe(c, l.n); return v === null ? RIEN : `${surCinq(v)}/5`; } },
];
const choisies = (c) => TOUTES.filter((n) => (!theme || themeDe(n)[2] === theme) && (!nonLues || !estLue(c, n))).map((n) => LECONS[n]);
const tableau37 = (c) => ({ id: 'lecons', nom: 'Les leçons', colonnes: COLONNES(c), lignes: choisies(c), cle: (l) => String(l.n), la: 'quiz', vers: (l) => 'lecon/' + l.n, vide: nonLues ? 'Tout est lu dans ce thème.' : '' });
const chiffre = (t, v, plus = '') => `<div><dt>${t}</dt><dd>${v}${plus ? ` <small>${plus}</small>` : ''}</dd></div>`;
function chiffresDe(c) { const q = TOUTES.map((n) => noteDe(c, n)).filter((v) => v !== null), j = c.vrai && journeeVue(), m = missions(c); return `<dl class="p-chiffres ap-chiffres">${chiffre('Leçons lues', c.lues.length, 'sur 37')}${chiffre('Quiz, moyenne', q.length ? `${nb(q.reduce((a, b) => a + b, 0) / q.length, 0)} %` : '0', q.length ? `sur ${q.length} fait${q.length > 1 ? 's' : ''}` : 'fait')}${chiffre('Jours de suite', c.serie)}${c.vrai ? chiffre(j ? `Points, niveau ${j.niveau}` : 'Points', j ? j.points : '…', j ? `sur ${j.sur}` : '') : ''}${chiffre('Missions du jour', `${m.filter((x) => x.fait).length}`, `sur ${m.length}`)}</dl>`; }
const filtresDe = () => `<div class="ap-filtres" role="group" aria-label="Filtrer les leçons">${['', ...CHAPITRES.map((x) => x[2])].map((x) => `<button type="button" data-theme="${x}" aria-pressed="${x === theme}">${x || 'Tous les thèmes'}</button>`).join('')}</div>`;

/* --- le niveau et les missions : le serveur les compte, l'écran les attend sans se bloquer --- */
const niveauHtml = (c) => { const j = c.vrai && journeeVue(); return j ? `<div class="ap-niveau"><p><b>Niveau ${j.niveau}</b><span>${j.points} points sur ${j.sur}</span></p><div class="ap-barre" aria-hidden="true"><i style="width:${Math.min(100, j.points / j.sur * 100).toFixed(1)}%"></i></div></div>` : ''; };
const aujourdhui = (c) => `<div class="ap-missions"><h2>${titreMissions(c)}</h2>${listeMissions(c)}</div><div class="ap-elan">${serieHtml(c)}${niveauHtml(c)}</div>`;

export const apprendre = {
  titre: 'Apprendre',
  explique(c) { if (brut(c)) return 'Les 37 leçons.\nTriez, filtrez, ouvrez.'; const e = etape(c), n = e.r.filter((l) => !estLue(c, l.n)).length; return e.fini ? 'Sept étapes, bouclées.\nOn essaie un autre monde ?' : n === 1 ? `Plus qu’une étape.\n${COURT} minutes, et c’est bouclé.` : `Encore ${n} étapes.\nLa prochaine : ${COURT} minutes.`; },
  autour: (c) => (brut(c) ? [] : [['.repli:not([open])', 'Les 37 leçons\nsont là-dedans.'], ['.chapitres section', (x) => { const l = $$('li', x), n = l.filter((i) => i.classList.contains('faite')).length; return !n ? 'Piochez.\nL’ordre n’est qu’une idée.' : n === l.length ? 'Tout lu, ici.\nBravo.' : `${n} sur ${l.length}, ici.\nÇa avance.`; }]]),
  bande(c) {
    if (brut(c)) return `<div class="ap-tete"><h1 tabindex="-1">Leçons</h1>${suite(c)}</div>${chiffresDe(c)}`;
    const r = route(c), p = prochaine(c), k = r.indexOf(p), n = r.length, fait = r.filter((l) => estLue(c, l.n)).length, m = monde(c.ici), [x, y] = onde(k, n), [xv, yv] = lacet(k, n), loin = Math.max(0, k - 2), svg = (haut, plus = '') => `<svg class="${haut ? 'r-haute' : 'r-large'}${plus}" viewBox="${haut ? '0 0 300 1000' : '0 0 1000 300'}" preserveAspectRatio="none" aria-hidden="true"><path d="${ligneRoute(n, haut)}"/></svg>`;
    return `<div class="ap-tete"><div class="r-mots"><h1 tabindex="-1">Votre parcours, côté ${m.cote}</h1><p class="sous">${pourquoi(c, m)}</p></div>${suite(c)}</div><div class="route" style="--n:${n};--s:${loin};--fx:${fait ? x.toFixed(1) : 0}%;--fy:${fait ? yv.toFixed(1) : 0}%">${svg(0) + svg(0, ' faite') + svg(1) + svg(1, ' faite')}<ol>${r.map((l, i) => { const [a, b] = onde(i, n), [av, bv] = lacet(i, n), lue = estLue(c, l.n); return `<li style="--x:${a.toFixed(1)}%;--y:${b.toFixed(1)}%;--xv:${av.toFixed(1)}%;--yv:${bv.toFixed(1)}%;--l:${(av > 50 ? av : 100 - av).toFixed(1)};--dy:${((av > 50 ? .5 : -.5) * (lacet(i + 1, n)[0] - lacet(i - 1, n)[0])).toFixed(0)}px" class="${lue ? 'faite' : ''}${i < loin ? ' loin' : ''}${l === p ? ' ici' : ''}${av > 50 ? ' a-gauche' : ''}"><button type="button" data-vers="lecon/${l.n}"><i>${lue ? icone('coche') : i + 1}</i><span><b>${l.t}</b><small>${l === p && !lue ? `${c.encours?.n === l.n ? 'On reprend ici.' : fait ? 'Vous en êtes là.' : 'On commence ici.'} ${COURT}\u00a0min` : ''}</small>${lue ? '<span class="invisible">, leçon lue</span>' : ''}</span></button></li>`; }).join('')}</ol>${loin ? `<button type="button" class="deja" style="--xv:${((lacet(loin - 1, n)[0] + lacet(loin, n)[0]) / 2).toFixed(1)}%">${icone('coche')}${loin > 1 ? `Étapes 1 à ${loin} faites` : 'Étape 1 faite'}</button>` : ''}<i class="place-nord${xv > 50 ? ' a-droite' : ''}" style="--x:${x.toFixed(1)}%;--y:${y.toFixed(1)}%;--xv:${xv.toFixed(1)}%;--yv:${yv.toFixed(1)}%"></i></div>`;
  },
  feuille(c) {
    if (brut(c)) return `<section class="carte ap-table"><div class="tete-bloc"><h2>Les ${PARTOUT}</h2><label class="bascule"><input type="checkbox" data-non-lues${nonLues ? ' checked' : ''}><i></i><span>À lire</span></label></div>${filtresDe()}<div class="ap-lignes">${table(tableau37(c))}</div></section>`;
    const simple = epure(c), lues = c.lues.length ? `Vous en avez lu ${c.lues.length}.` : 'Dans l’ordre, ou en piochant.', liste = `<div class="chapitres">${CHAPITRES.map(([t, l]) => { const f = l.filter((n) => estLue(c, n)).length; return `<section><h3>${t}</h3>${simple ? '' : `<p class="ap-ou"><span class="ap-barre" aria-hidden="true"><i style="width:${(f / l.length * 100).toFixed(0)}%"></i></span>${f} sur ${l.length}</p>`}<ul>${l.map((n) => { const lue = estLue(c, n); return `<li class="${lue ? 'faite' : ''}"><button type="button" data-vers="lecon/${n}"><b aria-hidden="true">${lue ? icone('coche') : ''}</b><span>${LECONS[n].t}${lue ? '<span class="invisible">, leçon lue</span>' : ''}</span></button>${simple ? '' : teste(c, n)}</li>`; }).join('')}</ul></section>`; }).join('')}</div>`;
    if (simple) return `${c.lues.length ? `<p class="ap-ligne"><b>${c.lues.length}</b> leçon${c.lues.length > 1 ? 's' : ''} sur 37${c.serie > 1 ? `, et ${c.serie} jours de suite` : ''}.</p>` : ''}${repli(c, 'Toutes les leçons', `<h2 class="invisible">Les ${PARTOUT}</h2><p class="doux lecons-lues">${lues}</p>${liste}`, 'lecons')}`;
    return `<section class="carte ap-jour">${aujourdhui(c)}</section><div class="f-tete ap-themes"><h2>Les ${PARTOUT}, par thème</h2><p class="doux">${lues}</p></div>${liste}`;
  },
  monterFeuille(f, ctx) {
    const c = ctx.c, d = $('[data-repli="lecons"]', f); if (d) { d.open = deplie = deplie && ctx.revient; d.addEventListener('toggle', () => { deplie = d.open; }); }
    if (c.vrai && !epure(c)) lireJournee(c).then(() => { if (!f.isConnected || f.closest('.part')) return; const j = $('.ap-jour', f), h = $('.ap-chiffres', ctx.racine); if (j && !j.contains(document.activeElement)) poser(j, aujourdhui(c)); if (h) { const x = document.createElement('div'); poser(x, chiffresDe(c)); h.replaceWith(x.firstElementChild); } }, () => {}); // sans réponse, l'écran garde ce que le compte savait déjà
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
const ouDans = (c, l) => { const r = route(c), i = r.findIndex((x) => x.n === l.n); return i < 0 ? l.chapitre.split(',')[0] : `Étape ${i + 1} sur ${r.length}`; }; // un seul repère : le rang dans le parcours, ou le nom du chapitre
const pasAPas = {
  bande(c, n) { const l = lecon(LECONS[n] ? +n : 1), des = (n) => '<i></i>'.repeat(n); return `<div class="lecon-tete"><button type="button" class="rond-clair" data-recul-lecon aria-label="Écran précédent">${icone('retour')}</button><div class="lecon-ou"><div class="jauge" role="progressbar" aria-label="Avancement" aria-valuemin="1" aria-valuemax="4">${des(4)}</div><small>${ouDans(c, l)}</small></div><button type="button" class="rond-clair" data-quitter-lecon aria-label="Quitter la leçon">${icone('croix')}</button></div><div class="lecon-zone"></div><div class="lecon-bas"><div class="debout"><i class="place-nord" data-ry=".22"></i><p class="mot-nord" aria-live="polite">${typo(MOTS[l.n])}</p></div><button type="button" class="lien-simple lecon-retour" data-chez hidden>Retour à l’accueil</button><button type="button" class="bouton" data-suite><span>Continuer</span></button></div>`; },
  monter(z, ctx, n) {
    const l = lecon(LECONS[n] ? +n : 1), c = ctx.c, m = monde(c.ici), main = mainDe(l.n), zone = $('.lecon-zone', z), suite = $('[data-suite]', z), jauge = $('.jauge', z), pas = ['idee', 'main', 'question', 'fin'], premiere = !estLue(c, l.n), rang = (e) => Math.min(1, e.i / (e.r.length - 1)); const s = (ctx.revient && history.state) || {}, garde = c.encours?.n === l.n ? c.encours : null, debut = borne(s.question ?? garde?.k ?? 0, 0, premiere ? 2 : 3); let k = -1, reponse = garde?.r ?? -1, finie = false, suivante = null, avant = 0, ranger = null, attend = 0, repliee = null; const T = tableau(l.n, m), coin = $('.lecon-bas .place-nord', z), recul = $('[data-recul-lecon]', z);
    const PAGES = {
      idee: () => `<h1 tabindex="-1">${l.t.replace(/([ \u00a0\u202f]:) (.+)$/, '$1 <span class="suite-titre">$2</span>')}</h1><p class="grande l-mots">${l.idee}</p>${T ? `<div class="l-vue l-graphe">${nomDe(T.x, T.dit)}<div class="l-k"></div></div>` : `<div class="l-vue l-image">${dessin(l.n, m)}</div>`}`,
      main: () => `<h1 tabindex="-1">${main.h}</h1><p class="main-dit l-mots" aria-live="polite"></p>${main.html(m)}`,
      question: () => `<h1 tabindex="-1">${l.q}</h1><div class="l-vue reponses">${l.r.map((r, i) => `<button type="button" data-r="${i}"><span>${r}</span><i></i></button>`).join('')}</div><p class="l-pourquoi l-mots" aria-live="polite"></p>`,
      // la récompense : Nord en grand, et le parcours qui avance d'un point
      fin: () => { const e = etape(c), { r, i, fini, ici } = e, faits = r.filter((x) => estLue(c, x.n)).length; suivante = ici; return `<div class="fin-mots"><h1 tabindex="-1">${premiere ? 'Une de plus.' : 'Toujours là.'}</h1><p class="fin-etape">${fini ? 'Sept étapes, bouclées' : faits ? `${faits} étape${faits > 1 ? 's' : ''} sur ${r.length}` : 'Sept étapes vous attendent'}</p><ol class="chemin-fin" aria-hidden="true" style="--fait:${rang(e).toFixed(3)};--avant:${avant.toFixed(3)}">${r.map((x, j) => { const lue = estLue(c, x.n), neuve = premiere && x.n === l.n; return `<li class="${lue ? 'faite' : j === i ? 'ici' : ''}${neuve ? ' neuve' : ''}"><i>${neuve ? '<b></b>' : ''}${lue ? icone('coche') : j + 1}</i></li>`; }).join('')}</ol><p class="grande">${fini ? `Votre parcours ${m.cote} est terminé. Il vous reste un autre monde à ouvrir.` : `La suite de votre parcours<b>${ici.t}</b>`}</p><p class="doux">C’était l’essentiel. <a href="${SITE}/lecon/${l.n}" target="_blank" rel="noopener">Lire la leçon entière</a> : ${l.m} minutes.</p><button type="button" class="bouton clair fin-quiz" data-tester>${noteDite(c, l.n) ? `Refaire les cinq questions, ${noteDite(c, l.n)}` : 'Se tester en cinq questions'}</button></div><div class="l-vue fin-nord"><p class="mot-nord" aria-live="polite">Bravo !</p><i class="place-nord" data-ry="-.16"></i></div>`; },
    };
    // où l'on en est : gardé dans le compte tant que la leçon n'est pas finie, pour reprendre au même écran
    const retenir = () => { if (finie) delete c.encours; else if (k) c.encours = { n: l.n, k, r: reponse }; else if (c.encours?.n === l.n) delete c.encours; ctx.garder(); };
    function montrer(i, sens = 1) {
      ranger?.(); ranger = null; k = i; const e = pas[i], vieux = zone.firstElementChild, neuf = document.createElement('div'); neuf.className = `lecon-page l-deux lp-${e}`; if (e === 'fin') { avant = rang(etape(c)); finie = true; if (!estLue(c, l.n)) { c.lues.push(l.n); c.missions[0] = 1; ctx.signaler('lecon'); } } retenir();
      poser(neuf, PAGES[e]()); jauge.setAttribute('aria-valuenow', i + 1); jauge.setAttribute('aria-valuetext', `Écran ${i + 1} sur 4`); recul.setAttribute('aria-label', i ? 'Écran précédent' : 'Sortir de la leçon'); [...jauge.children].forEach((x, j) => x.classList.toggle('on', j <= i)); if (vieux && !calme.matches && !vieux.matches('.lp-fin')) { vieux.classList.add('part'); vieux.inert = true; zone.append(neuf); relayer([vieux], [neuf], sens, () => vieux.remove()); } else zone.replaceChildren(neuf);
      if (vieux) $('h1', neuf).focus({ preventScroll: true }); if (scrollY > 30) scrollTo({ top: 0, behavior: 'instant' }); suite.classList.remove('pale'); $('span', suite).textContent = typo(e !== 'fin' ? 'Continuer' : suivante ? `Enchaîner, ${COURT} min` : 'Un autre monde');
      const debout = $('.debout', z); if (debout.hidden && e !== 'fin') { debout.hidden = false; $('.lecon-retour', z).hidden = true; ctx.loger(coin); } // on revient de la fin : Nord reprend son coin
      if (e === 'idee' && vieux) ctx.mot(MOTS[l.n]); if (e === 'idee' && T) ranger = promener(neuf);
      if (e === 'main') { ranger = main.monter(neuf, ctx, m); const c = $('input', neuf); ctx.mot(main.mot || (c ? 'À vous de jouer :\nfaites glisser.' : 'À vous :\ntouchez le graphique.')); ctx.humeur('montre', 1); ctx.viser(c || $('.l-k,.louche', neuf), 2400); }
      if (e === 'question') { if (reponse >= 0) { corriger(); ctx.mot('Déjà répondu.\nOn continue ?'); } else { suite.classList.add('pale'); ctx.mot('Une question,\nsans piège.'); ctx.humeur('cherche', 1, 1.8); } }
      if (e === 'fin') { $('.debout', z).hidden = true; $('.lecon-retour', z).hidden = false; ctx.loger($('.place-nord', neuf)); setTimeout(() => { if (!neuf.isConnected || neuf.closest('.part')) return; ctx.humeur('joie'); ctx.viser(suite, 6000); }, calme.matches ? 0 : 430); }
    }
    // Le graphique se trace, puis Nord quitte son coin, monte dessus et marche jusqu'à ce dont parle la leçon.
    function promener(page) {
      const hote = $('.l-k', page), { x, pts, marche } = T, g = chandelles(hote, { ...T.o, muet: false, marge: calme.matches ? 0 : 46, epingles: calme.matches ? pts : [], nom: `${l.t}. ${x.A.n}`, fmt: (v) => prixDe(x.A, v) }), attentes = [], dans = (ms, f) => attentes.push(setTimeout(f, ms)), bulle = $('.lecon-bas .mot-nord', z); let P = null; if (calme.matches) return () => g.fermer(); g.tracer(1000);
      const rentrer = () => { if (!P) return; P.descendre(coin); P = null; bulle.classList.remove('partie'); ctx.humeur('calme'); };
      dans(1150, () => { const l2 = marche || pts.map((p) => p.i), pas2 = 900; P = promeneur(ctx, hote, g); P.cadrer(); P.aller(l2[0], 1, { trait: T.trait || T.o.trait }); P.monter(); bulle.classList.add('partie');
        l2.forEach((i, n) => { dans(520 + n * (pas2 + 560), () => { if (!P) return; if (n) P.aller(i, pas2, { trait: T.trait || T.o.trait }); dans(n ? pas2 : 60, () => { if (!P) return; if (pts[n]) { g.changer({ epingles: pts.slice(0, n + 1) }, 0); ctx.humeur('montre', 1, .8); } else if (n === l2.length - 1) ctx.humeur('montre', T.sens || (i > (T.o.de + T.o.a) / 2 ? -1 : 1), 1.4); }); }); }); dans(520 + l2.length * (pas2 + 560) + 700, rentrer); });
      return () => { attentes.forEach(clearTimeout); rentrer(); g.fermer(); };
    }
    // la réponse donnée reste affichée : on peut revenir la relire, elle ne se rejoue pas
    function corriger() { const bon = reponse === l.juste; $$('[data-r]', zone.lastElementChild).forEach((x) => { const oui = +x.dataset.r === l.juste, sien = +x.dataset.r === reponse; x.classList.add(oui ? 'juste' : sien ? 'faux' : 'autre'); $('i', x).innerHTML = oui ? icone('coche') : sien ? icone('croix') : ''; x.setAttribute('aria-disabled', 'true'); if (oui || sien) x.setAttribute('aria-label', typo(`${x.textContent}, ${oui ? 'bonne réponse' : 'votre réponse, ce n’est pas ça'}`)); }); poser($('.l-pourquoi', zone.lastElementChild), `<b>${bon ? 'C’est ça.' : 'Pas tout à fait.'}</b> ${l.pourquoi}`); return bon; }
    zone.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (!b || reponse >= 0) return; reponse = +b.dataset.r; const bon = corriger(); retenir(); ctx.humeur(bon ? 'joie' : 'doux'); ctx.mot(bon ? ['Bien vu !', 'Et voilà !', 'Tout juste.', 'Joli !'][l.n % 4] : ['On apprend\nmieux comme ça.', 'Ça arrive à\ntout le monde.', 'Celle-là, on\nla retient.'][l.n % 3]); suite.classList.remove('pale'); suite.focus({ preventScroll: true }); const bas = suite.closest('.lecon-bas'); if (bas.getBoundingClientRect().bottom > innerHeight + 8) bas.scrollIntoView({ block: 'end', behavior: calme.matches ? 'auto' : 'smooth' }); if (!calme.matches && !bon) b.animate([0, -8, 7, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), { duration: 340 }); });

    /* la touche Retour et la flèche : chaque écran a son entrée dans l'historique, comme les questions de l'inscription */
    // venu : une page de l'espace attend juste avant la leçon. Le savoir permet d'y revenir pour de bon, sans empiler une page de plus
    const etat = () => history.state || {}, noter = (i, neuve) => { const { venu } = etat(); ctx.etape(i, neuve); try { history.replaceState({ ...etat(), venu }, ''); } catch { /* tant pis */ } };
    const avantElle = etat(), venu = s.venu || (ctx.revient ? 0 : /^lecon\//.test(avantElle.espace) ? avantElle.venu : avantElle.espace ? 1 : 0);
    // l'adresse de la leçon s'écrit juste après ce montage : on attend qu'elle y soit
    queueMicrotask(() => { if (!z.isConnected) return; try { history.replaceState(s.question === undefined ? { ...etat(), venu } : { ...etat(), ...s, question: debut }, ''); } catch { return; } if (s.question === undefined) { noter(0); for (let i = 1; i <= debut; i++) noter(i, true); } });
    // quitter la leçon : on replie ses écrans d'abord, pour que Retour n'y ramène jamais en boucle
    const reculer = (n, secours) => { attend = setTimeout(() => { attend = 0; if (z.isConnected && !z.classList.contains('part')) secours(); }, 700); history.go(-n); };
    const replier = (f) => { if (attend) return; const n = etat().rang || 0; if (!n) { f(); return; } repliee = f; reculer(n, () => { repliee = null; f(); }); };
    const sortir = (el) => { if (attend) return; const { venu: v, rang: n = 0 } = etat(), f = () => ctx.aller('apprendre', { sens: -1, remplace: true }); if (ctx.porte) replier(() => ctx.sortir({ el })); else if (v) reculer(n + 1, f); else replier(f); };
    ctx.auRetour((e) => { clearTimeout(attend); attend = 0; if (repliee) { const f = repliee; repliee = null; f(); return; } const vers = borne(e.question | 0, 0, 3), i = vers === 3 && !estLue(c, l.n) ? 2 : vers; if (i !== vers) noter(i); if (i !== k) montrer(i, Math.sign(i - k)); });
    recul.addEventListener('click', (e) => { if (attend) return; if (!k) { sortir(e.currentTarget); return; } const seul = () => { montrer(k - 1, -1); noter(k); }; if (etat().pousse && etat().rang) reculer(1, seul); else seul(); });
    zone.addEventListener('click', (e) => { if (e.target.closest('[data-tester]')) replier(() => ctx.aller(`lecon/${l.n}/quiz`, { sens: 1, remplace: true })); }); $('[data-quitter-lecon]', z).addEventListener('click', (e) => sortir(e.currentTarget)); $('[data-chez]', z).addEventListener('click', () => replier(() => ctx.aller('accueil', { remplace: true })));
    suite.addEventListener('click', (e) => { if ((e.detail > 1 && !k) || attend) return; /* le double clic sur « Enchaîner » ne saute pas la première page */ if (pas[k] === 'fin') { const s2 = suivante; replier(() => ctx.aller(s2 ? 'lecon/' + s2.n : 'accueil/mondes', { sens: 1, remplace: true })); return; } if (pas[k] === 'question' && reponse < 0) { ctx.mot('Choisissez d’abord.'); ctx.humeur('montre', 1); return; } montrer(k + 1); noter(k, true); });
    montrer(debut); if (garde && debut) ctx.mot('On reprend ici.'); setTimeout(() => k === 0 && ctx.humeur('montre', 1), 700); return () => { clearTimeout(attend); ranger?.(); };
  },
};
// Une adresse, trois écrans : la leçon pas à pas, ses cinq questions (« lecon/7/quiz »), ou, pour qui trade déjà, la leçon en texte, avec les questions au bout.
const enTexte = () => !!document.querySelector('#espace.brut'), num = (n) => (LECONS[n] ? +n : 1), celui = (quoi) => (enTexte() ? texteEcran : quoi === 'quiz' ? quizEcran : pasAPas);
export const leconEcran = {
  explique: () => (enTexte() ? null : 'Prenez votre temps. Je ne mets pas de note.'), titre: (c, n, quoi) => (quoi === 'quiz' && !enTexte() ? 'Cinq questions, ' : '') + LECONS[num(n)].t,
  get plein() { return !enTexte(); }, get nu() { return !enTexte(); }, get nuit() { return !enTexte(); }, get classe() { return enTexte() ? 'e-lecon-texte' : 'e-lecon'; },
  bande: (c, n, quoi) => celui(quoi).bande(c, num(n)), feuille: (c, n) => (enTexte() ? texteEcran.feuille(c, num(n)) : ''),
  monter: (z, ctx, n, quoi) => celui(quoi).monter?.(z, ctx, num(n)), monterFeuille: (f, ctx, n) => (enTexte() ? texteEcran.monterFeuille(f, ctx, num(n)) : undefined),
};
