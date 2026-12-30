import { RATIO_TEL, PIXEL_ECRAN, TEL } from './mesures.js';
import { creerScenePlate } from './scene-plate.js';
import { dessinSocle } from './socles.js';
import { creerVie, DESCENTE } from './vie.js';
import { APPUI } from './ame.js';
import { horloge, course, FATIGUE, ACCUEIL } from './moment.js';
import { MANCHES, creerGraphe } from './jeu.js';
import { creerNord, typo } from './nord.js';
import { CASES, INSCRIPTION, icone } from './cases.js';
import { nordPlat } from './plate.js';
import { ECRANS } from './fiches.js';
import { creerVives } from './vives.js';
import { MONDES, monde, actif as unActif, ecranMonde, teintes } from './mondes.js';
import { ecranAccueil, bilan } from './ecran-accueil.js';
import { ancien, total } from './espace/compte.js';
import { seule, situer, relier, lienEspace, cheminDe, adresseDe, adresseVitrine, chezSoi, connecte } from './adresses.js';
import { enPhrase } from './imprevu.js';

// un navigateur d'avant 2023 reçoit les mêmes feuilles de style, traduites
if (typeof CSSPropertyRule === 'undefined' || ![['container-type', 'inline-size'], ['overflow', 'clip'], ['color', 'color-mix(in srgb,red,blue)']].every(([quoi, comment]) => CSS.supports(quoi, comment))) import('./anciens.js');

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const calme = matchMedia('(prefers-reduced-motion: reduce)'), survol = matchMedia('(hover:hover) and (pointer:fine)');
let vue = 'vitrine'; // ou 'espace', une fois la connexion passée
const TAU = Math.PI * 2, borne = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), doux = (u) => u * u * (3 - 2 * u);
const eur = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '\u00a0€';
const nombre = (v) => v.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const pourcent = (v) => { const r = +v.toFixed(1); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${Math.abs(r).toFixed(1).replace('.', ',')}\u202f%`; };
const typoDans = (el) => { const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); while (w.nextNode()) w.currentNode.data = typo(w.currentNode.data); };
const etroit = () => innerWidth <= 820 && !(innerHeight <= 500 && innerWidth >= 600);
// Nord dessiné, partout où sa photo n'est pas encore prête.
const platDans = (r) => { for (const x of $$('[data-mini], [data-plat]', r)) if (!x.firstChild) x.innerHTML = nordPlat(); }; platDans(document);

// Aller à une section : la page glisse, et le clavier suit.
function allerA(id) {
  const s = document.getElementById(id); if (!s) return;
  s.scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth', block: 'start' });
  if (s.tabIndex < 0) s.tabIndex = -1; s.focus({ preventScroll: true });
  if (id === 'nord' && survol.matches) setTimeout(() => { if (document.activeElement === s) $('#question').focus({ preventScroll: true }); }, calme.matches ? 0 : 900);
}
document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#"]'); if (!a) return; const id = a.getAttribute('href').slice(1); if (!document.getElementById(id)) return; e.preventDefault(); allerA(id); });

// Un nombre qui monte jusqu'à sa valeur, une seule fois, quand il arrive à l'écran.
function compterVers(el) {
  const fin = +el.dataset.compte, unite = el.dataset.unite || '', modele = el.textContent; if (calme.matches) return;
  const t0 = performance.now(); (function pas(n) { const u = borne((n - t0) / 1300), v = Math.round(fin * (1 - Math.pow(1 - u, 4))); el.textContent = u < 1 ? v.toLocaleString('fr-FR') + unite : modele; if (u < 1) requestAnimationFrame(pas); })(t0);
}
const guetteur = new IntersectionObserver((tous) => { for (const e of tous) if (e.isIntersecting) { guetteur.unobserve(e.target); if (e.target.matches('.case')) envoler(e.target); e.target.classList.add('vu'); const c = e.target.matches('[data-compte]') ? e.target : $('[data-compte]', e.target); if (c) compterVers(c); } }, { threshold: .18 });
guetteur.observe($('.zero-geant'));

/* ---------- les cases ---------- */
let rythmeChoisi = null; const zoneVives = $('#vives'), vives = creerVives({ z: zoneVives, calme, typoDans, garnir: (r) => garnir(r), choisir: (id) => { rythmeChoisi = id; } });
for (const v of zoneVives.children) { guetteur.observe(v); v.addEventListener('animationend', (e) => { if (e.animationName === 'entree') v.classList.remove('entre', 'vu'); }); }
const grille = $('#cases');
grille.innerHTML = CASES.map((c, i) => `<button type="button" class="case entre ${c.c}" data-id="${c.id}" data-i="${i}" style="--i:${i % 4}" aria-haspopup="dialog"><span class="plus-rond" aria-hidden="true">${icone('plus')}</span><span class="tete">${c.geant ? `<b class="geant" data-compte="${c.geant}">${c.geant}</b>` : ''}<span><span class="nom">${c.nom}</span>${c.dit ? `<span class="dit">${c.dit}</span>` : ''}</span></span><span class="image" aria-hidden="true">${c.img}</span></button>`).join(''); typoDans(grille);
for (const b of $$('.case')) { guetteur.observe(b); b.addEventListener('animationend', (e) => { if (e.animationName === 'entree' || e.animationName === 'envol') b.classList.remove('entre', 'vu', 'vole'); }); }
// Tant que le téléphone est là, les cases sortent de son écran.
function envoler(b) {
  const t = cadreTelephone(); if (!t || calme.matches) return; const r = b.getBoundingClientRect(), z = b.currentCSSZoom || 1;
  b.style.setProperty('--dx', (((t.left + t.right) / 2 - r.left - r.width / 2) / z).toFixed(0) + 'px'); b.style.setProperty('--dy', (((t.top + t.bottom) / 2 - r.top - r.height / 2) / z).toFixed(0) + 'px'); b.style.setProperty('--ds', Math.min(.5, (t.right - t.left) * .8 / r.width).toFixed(3)); b.classList.add('vole');
}

// Au survol, la case penche vers la souris, et Nord court dessous.
let caseVisee = null; const viserCase = (b) => { caseVisee = b; };
if (survol.matches) {
  grille.addEventListener('pointermove', (e) => { const b = e.target.closest('.case'); if (!b) return; viserCase(b); if (calme.matches) return; const r = b.getBoundingClientRect(); b.style.setProperty('--ry', ((e.clientX - r.left) / r.width - .5) * 5 + 'deg'); b.style.setProperty('--rx', (.5 - (e.clientY - r.top) / r.height) * 5 + 'deg'); });
  grille.addEventListener('pointerout', (e) => { const b = e.target.closest('.case'); if (b && !b.contains(e.relatedTarget)) { b.style.removeProperty('--rx'); b.style.removeProperty('--ry'); } });
  grille.addEventListener('pointerleave', () => viserCase(null));
}
// au clavier, les cases sont tout de suite à leur place
grille.addEventListener('focusin', (e) => { const b = e.target.closest('.case'); if (!b || !b.matches(':focus-visible')) return; for (const c of $$('.case')) c.classList.remove('entre', 'vu', 'vole'); viserCase(b); });

/* ---------- la fiche d'une case ---------- */
const fiche = $('#fiche'), racine = document.documentElement; let caseOuverte = null;
// un clic fait pendant le passage n'est pas perdu : il compte dès que la page répond de nouveau
let passage = null, touche = null; addEventListener('pointerdown', (e) => { if (passage && e.target === racine) touche = [e.clientX, e.clientY]; }, true);
const transition = (fn) => {
  if (!document.startViewTransition || calme.matches || (rythme > .07 && !navigator.webdriver)) { fn(); return Promise.resolve(); }
  const v = document.startViewTransition(fn); passage = v; v.ready.catch(() => {}); v.updateCallbackDone.catch(() => {});
  return v.finished.catch(() => {}).then(() => { if (passage !== v) return; passage = null; if (!touche) return; const c = document.elementFromPoint(...touche)?.closest('.case,a,button'); touche = null; if (c) setTimeout(() => c.click(), 0); });
};
let enCours = false; // un seul geste à la fois : un double clic ne casse pas la transition
const denommer = () => { fiche.style.viewTransitionName = ''; for (const c of $$('.case')) c.style.viewTransitionName = ''; };
function ouvrirFiche(bouton) {
  if (enCours || fiche.open) return; enCours = true; const c = CASES[+bouton.dataset.i]; caseOuverte = bouton;
  $('#fiche-titre').textContent = c.titre || (c.geant ? `${c.geant} ${c.nom}` : c.nom); $('#fiche-texte').textContent = typo(c.t);
  $('#fiche-points').replaceChildren(...c.p.map((x) => { const li = document.createElement('li'); li.innerHTML = icone('coche'); const s = document.createElement('span'); s.textContent = typo(x); li.append(s); return li; }));
  const a = $('#fiche-lien'), deja = $('#fiche-deja'); a.textContent = c.l[0]; a.href = c.l[1]; deja.hidden = !c.deja; if (c.deja) deja.href = c.deja; delete a.dataset.chemin; delete deja.dataset.chemin; relier(fiche);
  const img = $('#fiche-image'); img.className = 'fiche-image ' + (c.fond || c.c.replace(/\b[lh]2\b/g, '').trim()); img.innerHTML = `<div class="tel-fiche"><div class="ecran dessine">${ECRANS[c.id]}</div></div>`; typoDans(img);
  $('#fiche-nord').onclick = () => fermerFiche(false, () => { allerA('nord'); setTimeout(() => nordParle.demander(c.q, c.id), calme.matches ? 60 : 800); });
  bouton.classList.remove('entre', 'vu', 'vole'); racine.style.setProperty('--fond-fiche', getComputedStyle(bouton).backgroundColor);
  denommer(); bouton.style.viewTransitionName = 'case';
  transition(() => { enCours = false; bouton.style.viewTransitionName = ''; fiche.style.viewTransitionName = 'case'; fiche.showModal(); $('#fiche-titre').focus({ preventScroll: true }); $('#fiche-dedans').scrollTop = 0; });
}
function fermerFiche(rendre = true, ensuite = null) {
  if (enCours || !fiche.open) return; enCours = true; const b = caseOuverte; denommer(); fiche.style.viewTransitionName = 'case';
  transition(() => { enCours = false; fiche.style.viewTransitionName = ''; if (b && rendre) b.style.viewTransitionName = 'case'; fiche.close(); if (ensuite) ensuite(); else if (b && rendre) b.focus({ preventScroll: true }); }).then(() => { if (!fiche.open) denommer(); });
}
grille.addEventListener('click', (e) => { const b = e.target.closest('.case'); if (b) ouvrirFiche(b); });
$('#fiche-fermer').addEventListener('click', () => fermerFiche());
fiche.addEventListener('cancel', (e) => { e.preventDefault(); fermerFiche(); });
let presse = null; fiche.addEventListener('pointerdown', (e) => { presse = e.target; });
fiche.addEventListener('click', (e) => { if (e.target === fiche && presse === fiche) fermerFiche(); });

/* ---------- la scène : en version légère tout de suite, puis en 3D dès qu'elle est prête ---------- */
const ecran = $('#ecran'), film = $('#film'), plateau = $('#plateau'), coucheDom = $('#couche-dom'), hotes = { scene: $('#hote-scene'), tout: $('#hote-tout'), nord: $('#hote-nord'), zero: $('#hote-zero'), fin: $('#hote-fin') };
const souvenir = { lire(k) { try { return localStorage.getItem('captentdb-' + k); } catch { return null; } }, garder(k, v) { try { if (v === null) localStorage.removeItem('captentdb-' + k); else localStorage.setItem('captentdb-' + k, v); } catch { /* tant pis */ } } };
const legere = () => { const s = creerScenePlate({ ecran, dessinSocle }); s.installer(); return s; };
let scene = legere(); hotes.scene.append(scene.toile); racine.classList.add('sans-3d');
const laScene = new Proxy({}, { get: (_, k) => { const v = scene[k]; return typeof v === 'function' ? v.bind(scene) : v; } }); // le site suit la scène en cours, sans savoir laquelle
// Un appareil modeste, une connexion lente, pas de carte graphique : la version légère suffit. Le choix de l'utilisateur passe avant tout.
const reseau = navigator.connection || {}, petiteLigne = () => !!reseau.saveData || /2g|3g/.test(reseau.effectiveType || ''), faible = () => !!(petiteLigne() || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2 || Date.now() - (+souvenir.lire('lent') || 0) < 2592e6);
function carteGraphique() { try { const g = document.createElement('canvas').getContext('webgl2'); if (!g) return false; const i = g.getExtension('WEBGL_debug_renderer_info'), nom = String(g.getParameter(i ? i.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext(); return navigator.webdriver || !/swiftshader|llvmpipe|software|basic render/i.test(nom); } catch { return false; } }
const veut3D = () => { const v = souvenir.lire('animations'); return v !== 'legeres' && (v === 'completes' || !faible()) && carteGraphique(); };
let trois = null; // la 3D, en route
const chercherTrois = () => (trois ||= (async () => { const { creerScene } = await import('./trois.js'), s = creerScene({ canvas: document.createElement('canvas'), coucheDom, ecran }); if (!s) return null; s.monde(scene.mondeCourant || choisi, 0, true); await s.prechauffer(); return s; })().catch((e) => { console.warn(e); return null; }));
// l'une prend la place de l'autre, au même endroit et dans la même humeur
function relayer(neuve) {
  const avant = scene, ou = avant.toile.parentNode, vus = avant.visible, m = avant.mondeCourant, f = avant.foulard; neuve.installer(); neuve.reprendre(avant); if (ou) ou.append(neuve.toile); scene = neuve; if (m) neuve.monde(m, maintenant(), true); if (f) neuve.nouer(f); neuve.montrer(vus); avant.fermer();
  racine.classList.toggle('avec-3d', neuve.sorte === '3d'); racine.classList.toggle('sans-3d', neuve.sorte !== '3d'); dessiner(performance.now());
  if (avant.sorte === '3d') trois = null; if (neuve.sorte === '3d') { if (acte > 0) prevoirMondes(); let perdu = 0; neuve.toile.addEventListener('webglcontextlost', (e) => { e.preventDefault(); clearTimeout(perdu); perdu = setTimeout(() => { if (scene === neuve) relayer(legere()); }, 2500); }); neuve.toile.addEventListener('webglcontextrestored', () => { clearTimeout(perdu); if (scene === neuve) neuve.refaire(); }); album = pret = ''; setTimeout(() => photographier(cleCouleur(), foulard), 700); }
}
// Le cadran géant, gravé derrière le téléphone.
const cadranFond = $('#cadran-fond');
cadranFond.innerHTML = `<svg viewBox="-500 -500 1000 1000"><path stroke-width="1.6" d="${Array.from({ length: 360 }, (_, i) => { if (i % 15 === 0) return ''; const a = i * TAU / 360, r = i % 5 ? 482 : 470, s = Math.sin(a), c = -Math.cos(a); return `M${(s * 500).toFixed(1)} ${(c * 500).toFixed(1)}L${(s * r).toFixed(1)} ${(c * r).toFixed(1)}`; }).join('')}"/><path stroke-width="4" d="${Array.from({ length: 24 }, (_, i) => { const a = i * TAU / 24, s = Math.sin(a), c = -Math.cos(a); return `M${(s * 500).toFixed(1)} ${(c * 500).toFixed(1)}L${(s * 456).toFixed(1)} ${(c * 456).toFixed(1)}`; }).join('')}"/>${Array.from({ length: 12 }, (_, i) => `<g transform="rotate(${i * 30})">${i % 3 ? `<text y="-432">${i * 30}</text>` : `<text class="cap" y="-418">${'NESO'[i / 3]}</text>`}</g>`).join('')}</svg>`;

const ACTES = ['haut', 'monde', 'apprendre', 'jouer', 'strategie'], DERNIER = ACTES.length - 1, CLAIR = ACTES.map((id) => 'clair' in document.getElementById(id).dataset);
const SENS = { haut: -1, monde: -1, apprendre: 1, jouer: -1, strategie: 1 }; // de quel côté du téléphone se tient Nord ; le texte est toujours de ce côté-là
// Ce qui ne dépend pas de la fenêtre : l'angle des objets. Le reste est calculé par disposer().
const ALLURE = {
  large: { haut: { x: .57, rx: .06, ry: -.42, rz: .045 }, monde: { x: .66, y: .03, rx: .03, ry: -.34 - TAU, rz: .035, h: .8 }, apprendre: { x: -.47, y: .02, rx: .02, ry: .42 - TAU, rz: -.03, h: .8 }, jouer: { x: .5, y: .02, rx: .02, ry: -.32 - 2 * TAU, rz: .025, h: .8 }, strategie: { x: -.47, y: .02, rx: -.02, ry: .38 - 2 * TAU, rz: -.03, h: .8 } },
  etroit: { haut: { rx: .06, ry: -.2, rz: .035 }, monde: { rx: .05, ry: -.2 - TAU, rz: .03 }, apprendre: { rx: .04, ry: .24 - TAU, rz: -.03 }, jouer: { rx: .03, ry: -.16 - 2 * TAU, rz: .02 }, strategie: { rx: .04, ry: .22 - 2 * TAU, rz: -.03 } },
};
const COTE = { large: -1, etroit: 1 }; // de quel côté du téléphone il descend : celui où l'attend son petit monde
const TOUR_NORD = { haut: .16, monde: 0, apprendre: .22, jouer: -.12, strategie: .22 }; // vers qui il se tourne
const POSES = {}, TERRAINS = {}, SOCLE_CACHE = { y: -1.8, z: 3, rx: .24, ry: 0, rz: 0 };
const POSE_NORD = { large: { x: -.5, y: -.05, z: 3, rx: .02, ry: .22, rz: 0, h: .62 }, etroit: { x: 0, y: -.12, z: 3, rx: .02, ry: .06, rz: 0, h: .7 } };
const POSE_FIN = { large: { x: .6, y: .02, z: 3, rx: .02, ry: -.26, rz: 0, h: .7 }, etroit: { x: .22, y: -.4, z: 3, rx: .02, ry: -.2, rz: 0, h: .4 } };
const POSE_ZERO = { x: .5, y: 0, z: 3, rx: -.04, ry: 0, rz: 0, h: .6 }; // la pièce « 0 € », sur laquelle Nord arrive en équilibre
const TEL_CACHE = { x: 0, y: -3, z: 0, rx: 0, ry: -2 * TAU, rz: 0, h: .6 };
const mele = (a, b, w) => { const r = {}; for (const k in a) r[k] = a[k] + (b[k] - a[k]) * w; return r; };

const plage = document.createRange(), cadre = (el) => { if (el.offsetWidth < 2) return { width: 0 }; if (/^(A|OL|DIV|BUTTON)$/.test(el.tagName)) return el.getBoundingClientRect(); plage.selectNodeContents(el); return plage.getBoundingClientRect(); };
const genes = Object.fromEntries(ACTES.map((id) => [id, $$(`#${id} .ligne, #${id} h2, #${id} .texte > p:not(.gestes), #${id} .bouton, #${id} .lien-fort, #${id} .mondes, #${id} .tete-jeu, #${id} .propos, #${id} .actions-jeu`)]));
const lignesHaut = $$('#haut .ligne'), chapo = $('#haut .chapo'), gestesHaut = $('#haut .gestes'), boutonHaut = $('#haut .bouton'), boutonEntrer = $('#haut .entrer');
const graphe = creerGraphe($('#j-graphe')), textes = ACTES.map((id) => $(`#${id} .texte`));

// Deux hauteurs : celle de la scène, et celle qu'on voit quand les barres du navigateur sont là. Elles ne diffèrent que sur un téléphone.
const sonde = document.createElement('i'); sonde.className = 'sonde'; plateau.append(sonde);
const hScene = () => plateau.clientHeight || innerHeight, hVue = () => sonde.offsetHeight || innerHeight, epingle = () => racine.classList.contains('epingle');
const feuilles = [...ACTES.slice(1), 'tout'].map((id) => document.getElementById(id)), feuilleTout = feuilles[DERNIER], rebord = () => -parseFloat(getComputedStyle($('#nord')).marginTop) || 0; let bord = 0;
// Où poser le téléphone et Nord, acte par acte, pour ne jamais couvrir un mot ni un bouton.
let centres = [];
function disposer(glisse) {
  if (vue !== 'vitrine') return;
  const W = racine.clientWidth, H = hScene(), V = hVue(), m = etroit() ? 'etroit' : 'large'; let place = 1e9; bord = rebord();
  // sur un téléphone, les textes restent en place si l'écran a la hauteur qu'il faut
  racine.classList.toggle('epingle', m === 'etroit' && textes.every((x, i) => (i ? Math.max(x.offsetHeight, ACTES[i] === 'jouer' ? 404 : 0) : chapo.offsetTop + chapo.offsetHeight + 178) + 84 + 82 < V)); const fixe = epingle();
  for (const id of ACTES) {
    const s = document.getElementById(id).getBoundingClientRect(), dy = fixe ? 0 : (V - s.height) / 2 - s.top, base = ALLURE[m][id];
    const mots = genes[id].map(cadre).filter((q) => q.width).map((q) => ({ g: q.left, d: q.right, h: q.top + dy, b: q.bottom + dy })); if (!mots.length) return;
    let tel, nord, sol, R, texte = 0, socle = { ...SOCLE_CACHE, x: 0, h: .4 }; const gauche = SENS[id] < 0, places = {};
    if (id === 'haut') { // l'ouverture : le téléphone tient toute la place, et Nord est assis dessus
      const b = gestesHaut.getBoundingClientRect(), t = [...lignesHaut, chapo].map(cadre), basTexte = texte = Math.max(...t.map((q) => q.bottom)) + dy; let haut, hp, lp, cx;
      if (m === 'etroit') { const fond = b.top + dy; R = borne(Math.min(W * .122, (fond - basTexte) * .155), 22, 74); haut = basTexte + 6 + R * 2.12; lp = Math.min(W * .76, 430, Math.max(150, (fond - haut) * 1.9)); hp = lp / RATIO_TEL; cx = W / 2; sol = fond - 1; }
      else { const g = Math.max(...mots.map((q) => q.d)) + 40; R = Math.min(.098 * V, .064 * W); haut = 24 + R * 2.12; hp = Math.min(V * (V < 560 ? 1.3 : .96), (W - 24 - g) / RATIO_TEL); lp = hp * RATIO_TEL; cx = borne((1 + base.x) / 2 * W, g + lp / 2, W - 24 - lp / 2); sol = V - 16; const bb = boutonHaut.getBoundingClientRect(), bx = bb.left + bb.width / 2; if (b.bottom + dy - 16 < sol - R * 2.3) places.bouton = [bx + bb.width / 2 + R * .4, sol, -1]; }
      tel = { ...base, x: cx / W * 2 - 1, y: 1 - (haut + hp / 2) / H * 2, z: 0, h: hp / H }; nord = { x: (cx - .42 * lp / 2) / W * 2 - 1, y: 1 - (haut - R * .7) / H * 2, h: R * 2 / H }; astre.place = m === 'etroit' ? { g: cx - .42 * lp / 2 + R * 1.5, d: W - 40, bas: haut - 26, monte: Math.min(R * .9, 40) } : { g: cx + R * .35, d: Math.min(W - 50, cx + lp * .66), bas: haut + 6, monte: R * .75 };
    } else if (m === 'etroit') {
      const hp = Math.min(.64 * V, (W - 100) / RATIO_TEL), lp = hp * RATIO_TEL, bas = Math.max(...mots.map((q) => q.b)), s0 = V - (id === 'jouer' && V < 620 ? 18 : 80), r = borne(Math.min(W * .148, (s0 - bas - 4) / 2.24), 26, 96), cote = Math.max(12, (W - lp - r * 1.9) / 2), haut = Math.max(bas + (id === 'jouer' ? 18 : 22), V * .38), cx = cote + lp / 2;
      tel = { ...base, x: cx / W * 2 - 1, y: 1 - (haut + hp / 2) / H * 2, z: 0, h: hp / H };
      nord = { x: Math.min(W - r - 6, cote + lp + r * .86) / W * 2 - 1, y: 1 - (s0 - r * .955) / H * 2, h: r * 2 / H }; R = r; sol = s0; // debout, les pieds sur la barre du bas
      if (id === 'monde') { const D = borne((V - 84 - bas) / .94, 88, Math.min(W * .51, V * .25)), x = W - D * .5 + 5, y = V - 84 - D * .23; socle = { ...SOCLE_CACHE, rx: .3, x: x / W * 2 - 1, y: 1 - y / H * 2, h: D / H }; }
      if (id === 'jouer') graphe.cadrer((V - (V < 620 ? 6 : 78) - haut) / (hp * PIXEL_ECRAN) - 10 - 118 - 24, glisse === true && !calme.matches);
    } else {
      const bord = gauche ? Math.max(...mots.map((q) => q.d)) + 44 : 24, fin = gauche ? W - 24 : Math.min(...mots.map((q) => q.g)) - 44;
      const lp = Math.min(base.h * V * RATIO_TEL, fin - bord), hp = lp / RATIO_TEL, by = base.y, cx = borne((1 + base.x) / 2 * W, bord + lp / 2, fin - lp / 2), sens = gauche ? -1 : 1, arete = cx + sens * lp * .46;
      tel = { ...base, x: cx / W * 2 - 1, y: 1 - (1 - by) * V / H, z: 0, h: hp / H };
      // debout, les pieds sur la barre du bas ; un peu plus petit s'il n'a pas la place
      R = Math.min(.128 * V, W * .085); sol = V - 82; const libre = (x, y, r) => x - r > 10 && x + r < W - 10 && y - r * 1.34 > 14 && !mots.some((q) => x + r + 14 > q.g && x - r - 14 < q.d && y + r + 8 > q.h && y - r * 1.34 - 6 < q.b);
      for (const k of [1, .86, .72, .6, .5]) { const r = R * k, x = arete + sens * r * (gauche ? .72 : .94), y = sol - r * .955; if (nord || r < 30) break; if (libre(x, y, r)) { nord = { x: x / W * 2 - 1, y: 1 - y / H * 2, h: r * 2 / H }; R = r; } }
      if (!nord) nord = { x: tel.x, y: tel.y, h: .1, z: -4 }; // pas de place : il attend derrière le téléphone
      if (id === 'monde') { // le petit monde : entre le texte et le téléphone, il déborde un peu devant l'écran
        const g = Math.max(...mots.map((q) => q.d)) + 24, d = cx - lp * .5 + lp * .2, D = Math.min(d - g, .54 * V), x = d - D / 2, y = V - 96 - D * .22; socle = { ...SOCLE_CACHE, x: x / W * 2 - 1, y: 1 - y / H * 2, h: D / H };
      }
      if (id !== 'monde') place = Math.min(place, gauche ? cx - bord + 44 : fin + 44 - cx);
      if (id === 'jouer') graphe.cadrer(544);
    }
    TERRAINS[id] = { R, sol, texte, petit: m === 'etroit', cotes: true, places, calme: id === 'jouer', W, V, bordMots: Math.max(...mots.map((q) => q.d)) };
    POSES[id] = { tel, nord: { z: 3, rx: .03, ry: TOUR_NORD[id], rz: 0, ...nord }, socle, sur: id === 'monde' ? 1 : 0 };
  }
  // il lâche sa corde un peu au-dessus de son petit monde
  TERRAINS.haut.lache = (1 - POSES.monde.socle.y) / 2 * H - TERRAINS.haut.R * (m === 'large' ? 1.6 : 2.1);
  // hors de son acte, le socle attend sous l'écran, à l'aplomb de sa place
  for (const id of ACTES) if (id !== 'monde') Object.assign(POSES[id].socle, { x: POSES.monde.socle.x, h: POSES.monde.socle.h, rx: POSES.monde.socle.rx });
  racine.style.setProperty('--dc', Math.round(2 * (m === 'etroit' ? .34 * V : borne(place - 18, .43 * V, .58 * V))) + 'px');
  // Nord en grand, dans ses deux sections : à côté des mots, jamais dessus
  const bn = hotes.nord.getBoundingClientRect(), bf = hotes.fin.getBoundingClientRect(), motsFin = $$('#commencer>.large h2, #commencer>.large p').map(cadre);
  if (m === 'large') {
    const g = $('.causer').getBoundingClientRect().left, r = Math.min(.31 * V, (g - 44) / 2), cx = Math.min(W * .25, g - 24 - r);
    Object.assign(POSE_NORD.large, { x: cx / W * 2 - 1, y: 1 - (bn.height * .5 + r * .22) / bn.height * 2, h: r * 2 / bn.height });
    const df = Math.max(...motsFin.map((q) => q.right)), rf = Math.min(.33 * V, (W - df - 64) / 2.2); Object.assign(POSE_FIN.large, { x: Math.min(W - rf * 1.1 - 34, Math.max(.8 * W, df + 30 + rf * 1.1)) / W * 2 - 1, y: 1 - Math.min(bf.height * .5 + rf * .2, V - 92 - rf * .98) / bf.height * 2, h: rf * 2 / bf.height });
  } else {
    const haut = Math.max(...motsFin.map((q) => q.bottom)) - bf.top + 20, r = Math.min(.43 * W, .24 * V, (bf.height - 62 - haut) / 2.45);
    Object.assign(POSE_FIN.etroit, { x: (W * .98 - r) / W * 2 - 1, y: 1 - (haut + r * 1.4) / bf.height * 2, h: r * 2 / bf.height });
    { const h = bn.height, rn = Math.min(h * .375, W * .4); Object.assign(POSE_NORD.etroit, { y: 1 - (h * .5 + rn * .17) / h * 2, h: rn * 2 / h }); }
  }
  // la pièce « 0 € » se pose dans la case que la page lui garde
  const bz = hotes.zero.getBoundingClientRect(), pz = $('#piece').getBoundingClientRect(); Object.assign(POSE_ZERO, { x: (pz.left + pz.width / 2 - bz.left) / bz.width * 2 - 1, y: 1 - (pz.top + pz.height * .62 - bz.top) / bz.height * 2, h: pz.width / bz.height });
  // la feuille suivante passe devant eux : ils montent un peu moins vite qu'elle
  const { tel: t, nord: n, socle: o } = POSES.strategie; POSES.sortie = { tel: m === 'large' ? { ...t, y: t.y + .2, rx: .1, ry: .16 - 2 * TAU } : { ...t, y: t.y + .08, rx: .1 }, nord: { ...n, y: n.y + (m === 'large' ? .2 : .08) }, socle: o, sur: 0 };
}
function mesurer() {
  if (vue !== 'vitrine') return;
  const y0 = scrollY; centres = ACTES.map((id) => { const r = document.getElementById(id).getBoundingClientRect(); return r.top + y0 + r.height / 2; });
  const r = feuilles[DERNIER - 1].getBoundingClientRect(); centres.push(r.bottom + y0 + hVue() / 2);
  disposer();
}
// La partie de l'écran du téléphone que la feuille « Tout » laisse encore voir.
function cadreTelephone() {
  const bas = feuilleTout.getBoundingClientRect().top; let r;
  if (hote !== 'scene') return null; const [g, h, d, b] = scene.cadreTel(), y = hotes.scene.getBoundingClientRect().top; r = { left: g, right: d, top: Math.max(0, h + y), bottom: Math.min(b + y, bas, innerHeight) };
  return r.bottom - r.top > 60 ? r : null;
}
let acte = -1, vueCourante = 0;
// les autres petits mondes arrivent dès qu'on approche du choix, jamais sur une petite ligne
const prevoirMondes = () => { if (!petiteLigne()) scene.prevoir?.(MONDES.map((m) => m.id)); };
function changerActe(i) {
  if (i === acte) return; acte = i; if (i) prevoirMondes();
  const id = ACTES[i], retourne = Math.cos(scene.etat.tel.ry) < 0; plateau.dataset.acte = id;
  film.style.transition = retourne || calme.matches ? 'none' : '';
  if (i !== vueCourante) { film.style.transform = `translateX(${-390 * i}px)`; vueCourante = i; const v = film.children[i]; v.classList.remove('dessine'); void v.offsetWidth; v.classList.add('dessine'); }
  cadranFond.classList.toggle('sur-clair', CLAIR[i]);
  if (id === 'jouer' && jeu.i < 0) lancer(0);
  $('#s-notif').classList.remove('la'); clearTimeout(changerActe.notif);
  if (id === 'strategie') changerActe.notif = setTimeout(() => $('#s-notif').classList.add('la'), 1100);
  // en arrivant, Nord montre ce qu'il y a à lire
  clearTimeout(changerActe.geste); if (!calme.matches && (id === 'apprendre' || id === 'strategie')) changerActe.geste = setTimeout(() => { if (acte === i && hote === 'scene' && !vie.occupe && !endormi) scene.humeur('montre', maintenant(), SENS[id], 2.4); }, 700);
}
film.children[0].classList.add('dessine');

let rythme = .016, ajuste = 0, troisA = 0, derniere = 0, pas = 0, pasNord = 0, entree = 0, hote = 'scene', etape = '', tourMonde = 0, viseSouris = -1e9, sourisXY = null, cleVisee = '', arrivee = 0, acteCalme = -1;
addEventListener('pointermove', (e) => { eveiller(); if (e.pointerType === 'touch') return; scene.pointeur.tx = e.clientX / innerWidth * 2 - 1; scene.pointeur.ty = e.clientY / innerHeight * 2 - 1; sourisXY = [e.clientX, e.clientY]; viseSouris = performance.now(); }, { passive: true });
const centre = (el, base) => { const r = el.getBoundingClientRect(), b = base.getBoundingClientRect(); return [r.left + r.width / 2 - b.left, r.top + r.height / 2 - b.top]; };
const cibles = { haut: boutonHaut, monde: $('#mondes'), apprendre: $('#apprendre .lien-fort'), jouer: $('#actions-jeu'), strategie: $('#strategie .lien-fort'), nord: $('#question'), fin: $('#cible-fin') };

// La pièce arrive en roulant, Nord en équilibre dessus : e va de 0 (hors de l'écran, à droite) à 1 (dans sa case).
function poseZero(e, l, h, page = 0) {
  const R = POSE_ZERO.h * h / 2, dx = (1 - e) * (l * (1 - (POSE_ZERO.x + 1) / 2) + R * 1.25), hn = POSE_ZERO.h * .34, x = POSE_ZERO.x + dx / l * 2;
  return { tel: TEL_CACHE, piece: { ...POSE_ZERO, x, rz: -dx / R, ry: -.2 * e + .34 * page }, nord: { x, y: POSE_ZERO.y + POSE_ZERO.h * .995 + hn * .948, z: 3, rx: .03, ry: -.12, rz: 0, h: hn } };
}
// La dernière section monte : Nord entre par la droite, et vient saluer.
const poseFin = (m) => { const petit = m === 'etroit', e = calme.matches ? 1 : doux(borne((1 - hotes.fin.getBoundingClientRect().top / innerHeight - (petit ? .42 : .24)) / (petit ? .5 : .56))); return { ...POSE_FIN[m], x: POSE_FIN[m].x + (petit ? 1.1 : .95) * (1 - e) }; };

/* ---------- la vie de Nord ---------- */
let vieA = performance.now(), endormi = false, eveilA = 0, gesteA = performance.now() + 9000, motBref = null, telLa = true, plonge = null, touches = []; const maintenant = () => performance.now() / 1000, nuit = () => horloge.moment() === 'nuit';
const direBref = (texte, ms = 2600) => { motBref = { texte, fin: performance.now() + ms }; }, taire = () => { motBref = null; };
const vie = creerVie({ humeur: (h, sens, duree) => scene.humeur(h, maintenant(), sens, duree), secouer: (o) => scene.secouer(o), tourner: () => scene.tour(maintenant()), dire: (t, ms) => direBref(/^Touchez/.test(t) ? VENEZ : t, ms), evenement: (e) => { if (e === 'fin' && !telLa) monter(); } });
// ses mouvements parlent aussi quand la page est ailleurs : une onde là où il toque, là où il entre dans l'écran
const VENEZ = survol.matches ? 'Cliquez sur l’écran,\non entre.' : 'Touchez l’écran,\non entre.', invite = $('#invite'), astre = Object.assign($('#astre'), { place: null, pousse: 0, but: 0, finA: 0, c: course(), lune: nuit() });
function onde(x, y, grande) { if (calme.matches) return; const o = document.createElement('i'); o.className = 'onde' + (grande ? ' grande' : ''); o.style.left = x + 'px'; o.style.top = y + 'px'; plateau.append(o); o.addEventListener('animationend', () => o.remove()); }
function eveiller() { vieA = performance.now(); if (vue === 'espace' && !endormi && nuit()) eveilA = Math.max(eveilA, vieA + 14000); } // la nuit, il tient bon tant que l'on travaille, puis pique du nez
const tenir = (s = 14) => { vieA = performance.now(); endormi = false; if (nuit()) eveilA = Math.max(eveilA, vieA + s * 1000); }, dort = () => endormi || /^(dort|somnole)$/.test(scene.humeurDeNord());
for (const n of ['scroll', 'keydown', 'pointerdown', 'touchstart']) addEventListener(n, eveiller, { passive: true });
// à chaque image, partout dans le site : dort-il, est-il fatigué, a-t-il envie de bouger, et où est-il sous le doigt ?
const autour = $('#autour'), prise = $('#touche-nord'), ronfle = $('#ronfle');
function veiller(ms, chez, enScene = false) {
  if (autour.parentNode !== chez) chez.append(autour); const cadreHote = chez.getBoundingClientRect();
  const t = ms / 1000, h = scene.humeurDeNord(), m = horloge.moment(), n = m === 'nuit', ame = scene.ame, avant = endormi; ame.nuit = n; ame.fatigue = n ? .8 : FATIGUE[m];
  endormi = n ? ms > eveilA : !calme.matches && ms - vieA > 42000 && ms > eveilA; const occupe = enScene && vie.occupe;
  if (endormi && h === 'calme' && !occupe) scene.humeur('dort', t); else if (!endormi && h === 'dort') scene.humeur(avant && !n ? 'surprise' : 'calme', t);
  // là où rien ne le mène, il s'occupe tout seul
  if (!endormi && !calme.matches && !enScene && ms > gesteA) { gesteA = ms + 7000 + Math.random() * 6000; if (h === 'calme') { const e = n || m === 'soir' ? ['baille', 'etire', 'somnole'] : ['danse', 'etire', 'clin', 'salue', 'baille'], g = e[Math.floor(Math.random() * (m === 'jour' || m === 'matin' ? 4 : 3))]; scene.humeur(g, t, 1, { danse: 2.4, somnole: 7.6 }[g]); } } else if (h !== 'calme' || endormi) gesteA = Math.max(gesteA, ms + 4000);
  // la peau : ce qu'on touche, et les « z » quand il dort
  const [x, y] = scene.ou(scene.nord), r = scene.rayon(), X = cadreHote.left + x, Y = cadreHote.top + y, la = scene.nordVisible && r > 9 && Y > -r && Y < innerHeight + r && X > -r && X < innerWidth + r && cadreHote.width > 0; if (autour.hidden !== !la) autour.hidden = !la;
  if (la) { const tr = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; if (autour.dataset.t !== tr) { autour.dataset.t = tr; autour.style.transform = tr; autour.style.setProperty('--r', r.toFixed(1) + 'px'); } const z = scene.humeurDeNord() === 'dort'; ronfle.classList.toggle('la', z); if (z) { const haut = enScene && TERRAINS.haut?.petit && scrollY < 40 ? TERRAINS.haut.texte : 78, d = Math.max(-.86, (haut - Y) / r), cle = d.toFixed(2) + ' ' + borne(d + (Y - haut) / r, 0, 1.35).toFixed(2); if (ronfle.dataset.z !== cle) { ronfle.dataset.z = cle; const [a, b] = cle.split(' '); ronfle.style.setProperty('--z', a); ronfle.style.setProperty('--m', b); } } }
  autour.classList.toggle('libre', enScene);
}
// on le touche : il se réveille, il rit, il a le tournis ; jamais deux fois pareil
function toucherNord(parler = direBref) {
  const ms = performance.now(), t = ms / 1000, h = scene.humeurDeNord(); eveiller(); gesteA = ms + 6000;
  if (endormi || h === 'dort' || h === 'somnole') { const n = nuit(); eveilA = ms + (n ? 16000 : 0); endormi = false; vie.occupe && vie.arreter(); vie.attendre(n ? 60 : 8); scene.humeur('reveil', t); setTimeout(() => parler(n ? 'Il est tard…\nMais je suis là.' : 'Je ne dormais\npas !', 3000), 1500); return; }
  if (nuit()) eveilA = ms + 16000; touches = touches.filter((x) => ms - x < 4200); touches.push(ms); const n = touches.length; if (hote === 'scene' && vue === 'vitrine') { if (vie.occupe && vie.nom !== 'ouverture' && !vie.tenu) vie.arreter(); vie.attendre(5); }
  if (n >= 5) { touches = []; scene.humeur('tourni', t); parler('Ouh là,\nça tourne…', 2600); } else if (vue === 'vitrine' && hote === 'scene' && /^(descente|passage)$/.test(vie.mode)) { scene.humeur('chatouille', t); parler(vie.mode === 'descente' ? 'Je descends,\nje descends !' : 'Attention,\nje pousse !', 2000); } // il a les mains prises
  else if (n === 1) { scene.humeur('joie', t); if (vue === 'vitrine' && hote === 'tout' && promenade.case) parler(guideDe(promenade.case), 3400); } else { scene.humeur(n % 2 ? 'joie' : 'chatouille', t); if (n === 2) parler('Ça chatouille !', 1800); }
}
// on l'attrape, on le promène, on le lâche : il retombe toujours sur ses pieds
let saisi = null; const libreDeBouger = () => vue === 'vitrine' && hote === 'scene' && !calme.matches && !/^(non|descente|passage)$/.test(vie.mode) && vie.nom !== 'ouverture' && !plonge;
prise.addEventListener('pointerdown', (e) => { if (e.button) return; saisi = { x: e.clientX, y: e.clientY, tire: false }; try { prise.setPointerCapture(e.pointerId); } catch { /* tant pis */ } });
prise.addEventListener('pointermove', (e) => { if (!saisi) return; if (!saisi.tire && Math.hypot(e.clientX - saisi.x, e.clientY - saisi.y) > 9 && libreDeBouger()) { saisi.tire = true; if (nuit()) eveilA = performance.now() + 16000; const b = hotes.scene.getBoundingClientRect(); vie.prendre(e.clientX - b.left, e.clientY - b.top); prise.classList.add('tenu'); direBref('Hé, doucement !', 1700); } if (saisi.tire) { const b = hotes.scene.getBoundingClientRect(); vie.bouger(e.clientX - b.left, e.clientY - b.top); } });
const lacherNord = (e) => { if (!saisi) return; const { tire } = saisi; saisi = null; prise.classList.remove('tenu'); if (tire) vie.lacher(); else if (e.type === 'pointerup') { if (vue === 'espace') espace?.toucher(e.clientX, e.clientY); else toucherNord(); } }; prise.addEventListener('pointerup', lacherNord); prise.addEventListener('pointercancel', lacherNord);

/* ---------- l'arrivée ---------- */
// Nord surgit, toque à la vitre, puis le téléphone monte sous lui et l'emporte.
const SOUS = () => ({ y: -1.12 - POSES.haut.tel.h, ry: -1.5, rx: .5, rz: .2 });
function monter() { if (telLa) return; telLa = true; entree = performance.now(); racine.classList.remove('arrive'); }
function ouvrirScene(court) {
  if (telLa || hote !== 'scene') { monter(); return; } const o = vie.outils, T = TERRAINS.haut, { W, V } = T, G = T.petit ? Math.min(W * .37, V * .23, (T.sol - T.texte - 8) / 1.98) : Math.min(V * .25, W * .15), cx = T.petit ? W / 2 : (POSES.haut.tel.x + 1) / 2 * W, yG = T.petit ? T.sol - G * .62 : V - G * .42, m = horloge.moment(), n = m === 'nuit', [salut] = ACCUEIL[m];
  scene.montrer({ tel: true, nord: true, socle: true }); vie.asseoir(-.42); vie.entier(); const face = (d, x) => ({ d, posture: 'debout', va: () => ({ x: cx, y: yG, R: G }), ...x });
  const installe = [o.assis(1.1, { humeur: 'joie' }), o.assis(2.4, { humeur: 'salue', debut: () => direBref(salut, 2800) }), o.assis(.5), o.assis(3.6, { humeur: 'dessous', vise: 'ecran', debut: () => { direBref(VENEZ, 6500); inviter(); } })];
  if (n) { monter(); vie.suite('ouverture', [o.assis(.1)]); direBref('Chut…\nTouchez-moi.', 7000); return; }
  if (court) { monter(); vie.suite('ouverture', [{ d: .75, posture: 'assis', va() { const [x, y] = o.pose(o.crete(), 'assis', 0); return { x, y, R: T.R }; } }, o.atterrit(.7), ...installe.slice(1)]); return; }
  const toc = (q) => setTimeout(() => { if (vie.nom !== 'ouverture') return; onde(cx + G * .5, yG - G * .1); if (!calme.matches) $('#haut h1').animate([{ transform: 'none' }, { transform: 'translateY(4px)' }, { transform: 'none' }], { duration: 130 }); }, q);
  vie.suite('ouverture', [{ d: .55, posture: 'debout', va(u) { const e = 1 - Math.pow(1 - u, 3) * Math.cos(u * 3.4); return { x: cx, y: yG + G * 2.6 * (1 - e), R: G }; } }, face(.5), face(1.15, { humeur: 'toque', debut: () => { toc(160); toc(490); toc(820); } }), face(.42, { humeur: 'fier' }), { d: 0, debut: monter },
    { d: .24, posture: 'debout', va: (u) => ({ x: cx, y: yG + G * .22 * u, R: G }) }, { ...o.bond(o.crete, { h: 2.4, d: .86, arrivee: 'assis', rz: () => 0, tour: 1, humeur: 'glisse', taille: T.R }) }, o.atterrit(1.3), ...installe]);
}
// l'écran respire : c'est là qu'on entre
function inviter(ms = 6500) { invite.classList.add('la'); clearTimeout(inviter.t); inviter.t = setTimeout(() => invite.classList.remove('la'), ms); }

/* ---------- la plongée ---------- */
// On touche le téléphone : Nord saute dans l'écran, le téléphone grandit jusqu'à devenir le site.
const pleinEcran = (l, h, ry) => { const lp = l * TEL.w / TEL.sw, hp = lp / RATIO_TEL, cy = hp / 2 - TEL.cadre / TEL.h * hp; return { x: 0, y: 1 - cy / h * 2, z: 0, rx: 0, ry: Math.round(ry / TAU) * TAU, rz: 0, h: hp / h }; };
function plonger(chemin, el) {
  if (vue !== 'vitrine' || enCours || plonge) return; if (!creerEspace || (sansCompte(chemin) && connecte()) || !pieces.pret(chemin)) { patienter(() => plonger(chemin, el), el, false, chemin); return; } if (calme.matches || hote !== 'scene' || !cadreTelephone()) { entrer(chemin, el); return; }
  monter(); taire(); invite.classList.remove('la'); racine.classList.add('plonge'); const o = vie.outils, t = maintenant(), but = () => scene.pt(0, .3), saute = !/^(non|passage)$/.test(vie.mode) && !(vie.mode === 'descente' && pasNord > .5); plonge = { t, chemin, el, attente: saute ? .3 : .05, de: null };
  if (saute) vie.suite('plongeon', [o.bond(but, { h: 1.5, d: .5, arrivee: 'grimpe', rz: Math.PI, taille: TERRAINS[ACTES[acte]].R * .14, humeur: 'glisse' }), { d: 0, debut: () => { const [x, y] = but(); onde(x, y, true); } }, { d: 60, posture: 'grimpe', va: () => { const [x, y] = but(); return { x, y, rz: Math.PI, R: .4 }; } }]);
}

/* ---------- le soleil, la lune, et ce que l'heure change ---------- */
// L'astre suit l'heure qu'il est chez vous. En le touchant, la journée avance : la lumière change, et Nord avec.
const MOTS_HEURE = { matin: 'Bien dormi !', jour: 'En pleine\nforme.', soir: 'Longue journée,\nhein ?', nuit: 'Bonne nuit…' };
function poserAstre(dt, p) {
  const P = astre.place, n = nuit(); if (!P) return; const vite = (k) => (calme.matches ? 1 : 1 - Math.exp(-dt * k));
  if (n !== astre.lune) { astre.c += (1.14 - astre.c) * vite(5); if (astre.c > 1.08) { astre.lune = n; astre.c = -.1; } } else astre.c += (course() - astre.c) * vite(2.6);
  astre.classList.toggle('lune', astre.lune); const u = borne(astre.c, -.1, 1.1), o = borne(1.3 - Math.abs(p) * 5) * borne((u + .1) / .1) * borne((1.1 - u) / .1);
  // Nord parle : l'astre s'écarte, il ne passe ni devant ni derrière la bulle
  const x = P.g + (P.d - P.g) * u, y = P.bas - Math.sin(Math.PI * borne(u)) * P.monte, [bx, by, bl, bh] = parole.cadre || [0, 0, 0, 0], gene = motCourant && !acte && bl && y + 24 > by && y - 24 < by + bh && x + 26 > bx && x - 26 < bx + bl, t = performance.now(); if (gene) { astre.but = Math.max(0, Math.min(bx + bl + 27, hotes.scene.clientWidth - 16) - x); astre.finA = t + 380; } else if (t > astre.finA) astre.but = 0; astre.pousse += (astre.but - astre.pousse) * vite(astre.but ? 9 : 3);
  astre.style.transform = `translate(${(x + astre.pousse).toFixed(1)}px,${y.toFixed(1)}px)`; astre.style.opacity = o.toFixed(2); astre.style.visibility = o < .05 ? 'hidden' : '';
}
function changerHeure(m) {
  racine.dataset.moment = m; const ms = performance.now(); eveiller(); eveilA = m === 'nuit' ? ms + 2600 : 0; if (vue !== 'vitrine' || hote !== 'scene' || acte || !telLa) return;
  if (vie.occupe && !vie.tenu) vie.arreter(); vie.attendre(6); scene.humeur({ matin: 'etire', jour: 'joie', soir: 'baille', nuit: 'baille' }[m], ms / 1000); direBref(MOTS_HEURE[m], 2500);
}
racine.dataset.moment = horloge.moment(); horloge.ecouter(changerHeure); astre.addEventListener('click', () => { eveiller(); horloge.avancer(); });

/* ---------- animations : complètes ou légères, au choix ---------- */
const reglage = $('#reglage-anim'), animations = {
  get legeres() { return scene.sorte !== '3d'; }, dire() { reglage.textContent = typo(`Animations : ${animations.legeres ? 'légères' : 'complètes'}`); racine.dispatchEvent(new Event('animations')); },
  async mettre(legeres) {
    if (legeres) { souvenir.garder('animations', 'legeres'); if (scene.sorte === '3d') relayer(legere()); animations.dire(); return true; }
    souvenir.garder('animations', 'completes'); souvenir.garder('lent', null); if (scene.sorte === '3d') return true; if (!carteGraphique()) { souvenir.garder('animations', null); return false; }
    const neuve = await chercherTrois(); if (!neuve || scene === neuve) { animations.dire(); return !!neuve; } while (vie.occupe || enCours || passage || plonge) await attendreUnPeu(120); troisA = performance.now(); relayer(neuve); animations.dire(); return true;
  },
};
reglage.addEventListener('click', async () => { reglage.disabled = true; if (!(await animations.mettre(!animations.legeres))) reglage.textContent = typo('Votre appareil n’affiche que la version légère'); reglage.disabled = false; });

const boucle = (ms) => { requestAnimationFrame(boucle); if (scene.sorte === 'plat' && lent30 && ms - dessineA < 30) return; dessiner(ms); };
// Un appareil lent dessine un peu moins fin, mais seulement si ça l'aide. Beaucoup de téléphones se limitent d'eux-mêmes à trente images par seconde (batterie faible, page ouverte dans une autre) : moins fin n'y change rien, et Nord y perdait sa netteté pour toujours. S'il peine vraiment, la version légère prend le relais : elle est dessinée au trait, nette sur tous les écrans.
let essaye = 0, inutile = false;
function soulager(ms) {
  if (ms - ajuste < 1800 || ms - troisA < 2600) return; if (rythme < .026) { essaye = 0; return; } ajuste = ms;
  if (essaye && rythme > essaye * .86) { inutile = true; essaye = 0; scene.pleineFinesse(); return; } // aucun gain : on lui rend toute sa netteté
  if (!inutile && scene.alleger()) { essaye = rythme; return; } essaye = 0;
  if (rythme > .042) { souvenir.garder('lent', String(Date.now())); relayer(legere()); animations.dire(); }
}
let dessineA = 0; const lent30 = navigator.hardwareConcurrency <= 2 || navigator.deviceMemory <= 2; // un appareil modeste : trente images par seconde suffisent
function dessiner(ms) {
  dessineA = ms;
  const t = ms / 1000, dt = borne(t - derniere, .001, .1); derniere = t;
  rythme += (dt - rythme) * .03; if (scene.sorte === '3d' && !navigator.webdriver && !document.hidden) soulager(ms);
  if (vue === 'espace') { if (espace) espace.image(ms, dt, sourisXY, viseSouris); return; }
  if (hote === 'scene' && acte === ACTES.indexOf('jouer') || jeu.phase === 'revele') jeuImage(t);
  // quel endroit est à l'écran ?
  let choix = null, meilleur = 0; const leve = borne(1 - hotes.zero.getBoundingClientRect().top / innerHeight); // la feuille blanche monte : 0 en bas, 1 en haut
  for (const n in hotes) { if (n === (leve > .38 ? 'nord' : 'zero')) continue; const r = (n === 'tout' ? feuilleTout : hotes[n]).getBoundingClientRect(), v = Math.max(0, Math.min(r.bottom, innerHeight, n === 'scene' ? feuilleTout.getBoundingClientRect().top + bord : 1e9) - Math.max(r.top, 0)); if (v > meilleur + 1) { meilleur = v; choix = n; } }
  if (choix !== 'scene' && choix !== 'tout' && motCourant) { motCourant = ''; parole.classList.remove('la'); }
  if (!choix || document.hidden) { if (!autour.hidden) autour.hidden = true; return; }
  const m = etroit() ? 'etroit' : 'large';
  if (choix !== hote) {
    if (hote === 'tout') { dock.classList.remove('sorti'); motCourant = ''; parole.classList.remove('la'); chezParole.append(parole); } else if (choix === 'tout') { taire(); motCourant = ''; parole.classList.remove('la'); hotes.tout.append(parole); }
    hotes[choix].append(scene.toile); hote = choix; entree = ms; pas = progression(); pasNord = Math.min(1, pas); scene.montrer({ tel: choix === 'scene', socle: choix === 'scene', nord: true, piece: choix === 'zero' }); etape = ''; if (choix !== 'scene') { telLa = true; vie.arreter(); }
    if (choix === 'tout') { promenade.cache = 1; promenade.x = null; scene.poser({ nord: { x: 0, y: -3, z: 3, rx: .03, ry: 0, rz: 0, h: .4 } }); }
    else if (choix === 'nord') scene.poser({ nord: { ...POSE_NORD[m], y: leve > .1 ? 2 : -2.2 } });
    else if (choix === 'zero') { const c = hotes.zero; scene.poser(poseZero(leve > .7 || calme.matches ? 1 : 0, c.clientWidth, c.clientHeight)); }
    else if (choix === 'fin') scene.poser({ nord: poseFin(m) });
    if (choix !== 'zero') scene.ombrer(1);
  }
  const b = hotes[choix], l = b.clientWidth, h = b.clientHeight; if (!l || !h) return;
  scene.taille(l, h);
  let cible, but = choix, roule = false, saVie = null, plein = 0, vif = 0;
  if (choix === 'scene') {
    // les objets suivent la page avec un léger retard, mais toujours sur leur chemin : rien ne coupe jamais à travers le téléphone
    const vrai = progression(); pas += (vrai - pas) * (calme.matches ? 1 : 1 - Math.exp(-dt * (m === 'large' ? 6.5 : 26))); if (Math.abs(vrai - pas) < 1e-4) pas = vrai;
    const p = pas, i = Math.floor(p), f = p - i, de = POSES[ACTES[i]], vers = POSES[ACTES[i + 1] || 'sortie'], fixe = epingle(), w = doux(borne(fixe ? (f - .3) / .5 : m === 'large' && i ? (f - .26) / .52 : (f - .22) / .56)), k0 = Math.min(DERNIER, fixe ? i + (w > .36) : Math.round(p));
    // le premier passage est à Nord : il descend du téléphone à son pas, même quand on défile d'un coup
    // une fois lancé, son saut va au bout : on ne le laisse jamais la tête en bas au milieu de la page
    const seuil = fixe ? bord / hVue() : 0, net = (v) => (v < 1 ? Math.max(0, (v - seuil) / (1 - seuil)) : v), la = net(vrai), reste = (la > DESCENTE.lache ? Math.max(1, la) : la) - pasNord, saute = pasNord > DESCENTE.lache - .001 && pasNord < DESCENTE.pose, allure = (saute ? .4 : reste < 0 ? .95 : .62) + 2.4 * Math.max(0, Math.abs(reste) - 1.05); pasNord = calme.matches ? Math.min(1, net(pas)) : borne(pasNord + borne(reste * (1 - Math.exp(-dt * (m === 'large' ? 6.5 : 26))), -allure * dt, allure * dt)); if (Math.abs(reste) < 1e-3) pasNord = Math.min(1, pasNord + reste); if (p >= 1.25) pasNord = 1;
    const c = pasNord, passe = !calme.matches && (c < 1 || !i), elance = (u) => 1 - Math.pow(1 - borne(u), 2.6), tourne = elance((c - DESCENTE.lache) / .48), k = passe ? +(tourne > .3) : k0; but = ACTES[k];
    const descend = passe && c > .02 && c < 1 && !plonge && scene.nordVisible, repos = Math.abs(vrai - k) < .11, mene = !calme.matches && !descend && !plonge && scene.nordVisible && i > 0 && (m === 'large' || fixe) && f > (fixe ? .06 : .03) && (i < DERNIER ? f < .96 : f < .9), ici = descend ? 'descente' : mene ? 'passage' : !k && c <= .02 ? 'assis' : repos && k > 1 ? 'poste' : 'non';
    if (calme.matches) { cible = POSES[but]; if (acteCalme !== k) { if (acteCalme >= 0) plateau.animate([{ opacity: 0 }, { opacity: 1 }], 240); acteCalme = k; } scene.poser(cible); }
    else {
      const wn = m === 'large' ? doux(borne((f - .24) / .52)) : w, monte = ACTES[i + 1] === 'monde', quitte = ACTES[i] === 'monde';
      cible = { tel: mele(de.tel, vers.tel, w), nord: mele(de.nord, vers.nord, wn), socle: de.socle, sur: de.sur };
      // le petit monde monte, et Nord saute dessus ; puis il en redescend avant de partir
      if (monte) { cible.socle = mele(de.socle, vers.socle, doux(borne(fixe ? (f - .5) / .34 : (f - .24) / .46))); cible.sur = doux(borne(fixe ? (f - .66) / .28 : (f - .46) / .36)); }
      if (quitte) { cible.socle = mele(de.socle, vers.socle, doux(borne(fixe ? (f - .14) / .32 : (f - .26) / .4))); cible.sur = 1 - doux(borne(fixe ? (f - .02) / .2 : m === 'large' ? (f - .01) / .1 : (f - .06) / .26)); }
      // textes en place : le téléphone descend avant que le nouveau texte n'arrive, ou remonte une fois l'ancien couvert
      if (fixe) { const baisse = vers.tel.y + vers.tel.h < de.tel.y + de.tel.h, v = doux(borne(baisse ? (f - .06) / .4 : (f - .54) / .38)); for (const o of ['tel', 'nord']) for (const c of ['x', 'y', 'h']) cible[o][c] = de[o][c] + (vers[o][c] - de[o][c]) * v; }
      // sur ordinateur, Nord s'écarte, passe derrière le téléphone, puis revient devant de l'autre côté
      if (m === 'large' && i < DERNIER && SENS[ACTES[i]] !== SENS[ACTES[i + 1]]) { const c = doux(borne(Math.min(f - .08, .92 - f) / .15)); cible.nord.x += SENS[ACTES[f < .5 ? i : i + 1]] * Math.sin(Math.PI * c) * .66 * cible.nord.h * h / l; cible.nord.z -= 5.5 * c; }
      // sur un téléphone, tous plongent, puis remontent posés sur la feuille suivante
      if (m === 'etroit' && !fixe && i < DERNIER) { const D = (centres[i + 1] - centres[i]) / h, creux = f < .5 ? D * doux(borne(f / .42)) : 2 * D * (1 - f); cible.tel.y -= creux; cible.nord.y -= creux; cible.socle = { ...cible.socle, y: cible.socle.y - creux }; }
      // il pèse sur sa corde, puis repousse le téléphone des deux pieds : c'est lui qui le fait tourner
      if (passe) { const a = POSES.haut, z = POSES.monde, D = DESCENTE, poids = doux(borne((c - D.coin) / .06)) * (1 - doux(borne((c - D.lache) / .05))); cible.tel.ry = a.tel.ry + (z.tel.ry - a.tel.ry) * tourne; cible.tel.rz += COTE[m] * -.03 * poids;
        // et le téléphone lui fait de la place : il ne passe ni sur le titre, ni hors de l'écran
        const { R, bordMots } = TERRAINS.haut, cx = (cible.tel.x + 1) / 2 * l, demi = cible.tel.h * h * RATIO_TEL / 2, la = m === 'large' ? Math.max(cx, Math.min(bordMots + 10 + 1.7 * R + demi, l - 8 - demi)) : Math.min(cx, Math.max(l - 6 - 1.72 * R - demi, 4 + demi)); cible.tel.x += (la - cx) / l * 2 * doux(borne((c - .03) / .08)) * (1 - doux(borne((c - D.lache) / .2))); if (m === 'large' || fixe) cible.socle = mele(a.socle, z.socle, doux(borne((c - .26) / .3))); cible.sur = borne((c - D.lache) / (D.pose - D.lache)); }
      if (tourMonde) cible.tel.ry -= tourner(ms);
      if (!telLa) { if (k || descend) monter(); else Object.assign(cible.tel, SOUS()); }
      if (plonge) { plonge.de ||= { ...scene.etat.tel }; const u = borne((t - plonge.t - plonge.attente) / .6), e = u * u * (3 - 2 * u); plein = borne(u * 3); cible.tel = mele(plonge.de, pleinEcran(l, h, plonge.de.ry), e); scene.poser({ tel: cible.tel }); if (u >= 1 && !plonge.va) { plonge.va = true; const { chemin, el } = plonge; setTimeout(() => entrer(chemin, el, { plonge: true }), 0); } }
    }
    // sa petite vie, au pixel près, une fois le téléphone à sa place
    if ((descend || mene) && endormi) tenir(20);
    const passage = mene && passageDe(i, f, fixe, l, h);
    const T = TERRAINS[descend ? 'haut' : but], xy = scene.etat.nord, telDroit = { ...scene.etat.tel, ry: POSES.haut.tel.ry }; saVie = () => vie.image({ ...T, pt: scene.pt, rz: scene.inclinaison, H: h, poste: [(xy.x + 1) / 2 * l, (1 - xy.y) / 2 * h] }, t, ici, { lasse: scene.ame.fatigue, dort: endormi, libre: !calme.matches && !plonge && !fiche.open, ame: scene.ame, humeurVue: scene.humeurDeNord(), descente: descend ? { c, s: COTE[m], bord: m === 'large' ? T.bordMots + 10 : l - 4, v1: borne(((1 - telDroit.y) / 2 * h - T.lache) / (telDroit.h * h / 2), -.6, .9), fixe: (u, v) => scene.ptDe(telDroit, u, v) } : null, passage });
    changerActe(k); parler(passe ? c : p); estomper(vrai, p, m); poserAstre(dt, vrai); if (invite.classList.contains('la')) { const [ix, iy] = scene.pt(0, T.petit ? .5 : .34); invite.style.transform = `translate(${ix.toFixed(1)}px,${iy.toFixed(1)}px)`; if (vrai > .06) invite.classList.remove('la'); }
    const e = scene.etat.tel; cadranFond.style.transform = `translate(${((e.x + 1) / 2 * l).toFixed(1)}px,${((1 - e.y) / 2 * h).toFixed(1)}px) rotate(${(-e.x * 46 + p * 30).toFixed(2)}deg)`;
  } else if (choix === 'tout') { cible = { nord: promener(ms, dt, l, h, meilleur / innerHeight) }; vif = 60; }
  else if (choix === 'zero') {
    const e = calme.matches ? 1 : doux(borne((leve - .38) / .5)); cible = poseZero(scene.sorte === '3d' ? e : 1, l, h, borne(-b.getBoundingClientRect().top / b.clientHeight, -.2, 1)); if (scene.sorte !== '3d') cible.nord.y += (1 - e) * 1.5; roule = Math.abs(cible.piece.x - scene.etat.piece.x) > .004;
    if (!calme.matches) { if (e < .985 || roule) { if (etape !== 'roule') { etape = 'roule'; scene.humeur('fier', t); } } else if (etape === 'roule') { etape = 'pose'; scene.humeur('joie', t); } }
  }
  // Nord quitte sa section par le haut avant que la pièce n'arrive : c'est lui qui se retourne (plus tard si, sur un téléphone, on est en train de lui parler)
  else { const parle = m === 'etroit' && hotes.nord.parentNode.classList.contains('parle'), part = parle ? 3.7 * Math.max(0, leve - .24) : Math.max(0, leve - .1); cible = { nord: choix === 'fin' ? poseFin(m) : calme.matches ? POSE_NORD[m] : { ...POSE_NORD[m], y: POSE_NORD[m].y + 4.6 * part } };
    if (choix === 'fin' && etape !== 'salue' && Math.abs(cible.nord.x - scene.etat.nord.x) < .02 && Math.abs(cible.nord.x - POSE_FIN[m].x) < .02) { etape = 'salue'; scene.humeur('salue', t); } }
  // Nord suit la souris, regarde le bouton utile en arrivant, puis se remet au nord.
  if (but !== cleVisee) { cleVisee = but; arrivee = ms; }
  const depuis = ms - arrivee; let vise = null;
  if (vie.p.vise === 'ecran' && choix === 'scene' && vie.occupe) vise = scene.pt(0, .15); else if (choix === 'scene' && vie.nom === 'ouverture') vise = null;
  else if (choix === 'tout') { const r = promenade.case && !endormi && promenade.case.getBoundingClientRect(), q = b.getBoundingClientRect(); vise = r ? [r.left + r.width / 2 - q.left, r.top + r.height * .55 - q.top] : null; }
  else if (sourisXY && ms - viseSouris < 1600) { const r = b.getBoundingClientRect(); vise = [sourisXY[0] - r.left, sourisXY[1] - r.top]; }
  else if (depuis > 500 && (depuis < 3600 || depuis % 9000 < 1600)) vise = cibles[but] ? centre(cibles[but], b) : null;
  scene.image(dt, t, cible, { calme: calme.matches, vise, roule, plein, vie: saVie, vif: calme.matches ? 60 : vif || 4.6 + (choix === 'scene' ? (m === 'etroit' ? 40 : 16) * borne((ms - entree - 700) / 900) : 0) });
  veiller(ms, b, choix === 'scene' && ACTES[acte] !== 'monde');
}

// D'une section à l'autre, c'est Nord qui mène : où il part, où il arrive, et de quel côté du téléphone il se met.
let elanLa = null; // là où le téléphone lui a échappé
function passageDe(i, f, fixe, l, h) {
  const pied = (id) => { const n = POSES[id].nord, R = n.h * h / 2; return [(n.x + 1) / 2 * l, (1 - n.y) / 2 * h + R * APPUI.debout, R]; }, id = ACTES[i], suite = ACTES[i + 1], tour = Math.abs(POSES[id].tel.ry - (POSES[suite] || POSES[id]).tel.ry) > 3; if (!tour || f < .3) elanLa = null;
  if (!suite) { const de = pied(id); return { f, genre: 'feuille', s0: SENS[id], s1: SENS[id], de, vers: de, cadre: scene.cadreTel(), feuille: feuilleTout.getBoundingClientRect().top - hotes.scene.getBoundingClientRect().top, saute: .3 }; }
  return { f, genre: fixe ? 'tourne' : 'pousse', s0: fixe ? 1 : SENS[id], s1: fixe ? 1 : SENS[suite], de: pied(id), vers: pied(suite), cadre: scene.cadreTel(), tour, saut: id === 'monde', la: elanLa, lacher: (x) => { elanLa = x; } };
}

// Dans « Tout », il marche sur la barre du bas : il court sous la case que l'on regarde, et en dit un mot.
const promenade = { x: null, cache: 1, case: null, vuA: 0 }, guideDe = (c) => c.dataset.guide || CASES[+c.dataset.i].guide;
function caseDuMoment() { // celle que la souris touche, sinon celle qui passe au milieu de l'écran, la gauche avant la droite
  if (caseVisee) return caseVisee; let mieux = null, d0 = 1e9; for (const c of [...zoneVives.children, ...grille.children]) { const r = c.getBoundingClientRect(); if (r.bottom < 70 || r.top > innerHeight - 130) continue; const d = Math.abs((r.top + r.bottom) / 2 + (r.left + r.width / 2 > innerWidth * .52 ? 50 : -50) - innerHeight * .44); if (d < d0) { d0 = d; mieux = c; } } return mieux;
}
function promener(ms, dt, l, h, part) {
  const petit = etroit(), P = promenade, d = dock.getBoundingClientRect(), haut = innerHeight - h, barre = dock.classList.contains('la') && d.width && d.top < innerHeight, sol = (barre ? d.top : innerHeight) - haut + 2, R = petit ? 27 : innerWidth > 2100 ? 56 : 42, g = (barre ? d.left : 0) + R * 1.5, dr = (barre ? d.right : l) - R * 1.5;
  if (ms - P.vuA > 160) { P.vuA = ms; P.case = caseDuMoment(); } const r = P.case && P.case.getBoundingClientRect(), but = calme.matches || !r ? dr : borne(r.left + r.width * (petit ? (r.width > innerWidth * .6 ? .76 : .62) : .5), g, dr);
  if (P.x === null) { const o = dockMini.getBoundingClientRect(); P.x = barre && o.width && !calme.matches ? o.left + o.width / 2 : but; } else if (!endormi) { const v = 7.5 * R * (1 - .45 * scene.ame.fatigue) * dt; P.x += borne(but - P.x, -v, v); } P.x = borne(P.x, g, dr);
  // il monte de derrière la barre quand la section est là, et s'y laisse glisser quand elle s'en va
  const ailleurs = vives.nordLa; P.cache += ((part < .64 || ailleurs ? 1 : 0) - P.cache) * (calme.matches ? 1 : 1 - Math.exp(-dt * 9)); dock.classList.toggle('sorti', P.cache < .86 || ailleurs); // il saute dans la case de la presse : jamais deux Nord à l'écran
  const y0 = sol - R * .955, y = y0 + (Math.max(y0 + R * 3, h + R * 1.6) - y0) * P.cache;
  const bref = motBref && performance.now() < motBref.fin ? motBref.texte : '', texte = P.cache > .2 || endormi || fiche.open ? '' : bref || (petit || Math.abs(but - P.x) > R * 2 || !P.case ? '' : guideDe(P.case));
  if (!texte) { if (motCourant) { motCourant = ''; parole.classList.remove('la'); } } else {
    dire(texte); parole.classList.remove('une'); parole.classList.add('sur-clair'); parole.style.visibility = ''; const L = parole.offsetWidth, H = parole.offsetHeight, droite = P.x + R * 1.1 + L < l - 10; parole.style.transform = `translate(${(droite ? P.x + R * 1.1 : Math.max(10, P.x - R * 1.1 - L)).toFixed(1)}px, ${(haut + y - R * .5 - H).toFixed(1)}px)`;
  }
  return { x: P.x / l * 2 - 1, y: 1 - y / h * 2, z: 3, rx: .03, ry: 0, rz: 0, h: R * 2 / h };
}
// Le mot de Nord : à côté de lui, jamais sur un texte ni sous la barre du bas.
const parole = $('#parole'), chezParole = parole.parentNode, MOTS = { get monde() { return choisi.mot; }, apprendre: 'Un mot vous échappe ?\nDemandez-moi.', jouer: 'Alors, votre avis ?', strategie: 'Je surveille,\nvous décidez.' };
let motCourant = '', coin = 0, coinDe = '', deuxLignes = 0;
function dire(texte) { if (texte === motCourant) return; motCourant = texte; parole.classList.remove('la'); setTimeout(() => { if (motCourant === texte) { parole.textContent = typo(texte); parole.classList.add('la'); } }, parole.textContent ? 200 : 0); }
function parler(p) {
  const i = Math.round(p), petit = etroit(), bref = motBref && performance.now() < motBref.fin ? motBref.texte : '', texte = plonge ? '' : bref || (petit || !i || endormi ? '' : ACTES[i] === 'jouer' && jeu.dernier ? jeu.dernier : MOTS[ACTES[i]]);
  if (!texte || (Math.abs(p - i) > .13 && !(bref && /^(descente|passage)$/.test(vie.mode))) || i > DERNIER) { motCourant = ''; parole.classList.remove('la'); return; }
  dire(texte);
  const b = hotes.scene.getBoundingClientRect(), W = b.width, H = b.height, [x, y] = scene.ou(scene.nord), r = scene.rayon(), obstacles = genes[ACTES[i]].map(cadre).filter((q) => q.width), sol = Math.max(0, ...obstacles.map((q) => q.bottom)) - b.top + 7;
  // sur un petit téléphone, les boutons descendent jusqu'à lui : une seule ligne, à gauche de son aiguille
  if (petit && !parole.classList.contains('une')) deuxLignes = parole.offsetHeight; const une = petit && i > 0 && y - r * 1.38 - deuxLignes < sol; parole.classList.toggle('une', une); const L = parole.offsetWidth, h = parole.offsetHeight;
  const plafond = Math.max(dock.classList.contains('la') ? 88 : 12, i ? bord + 8 : 0) + Math.max(0, H - innerHeight), [tg, th, td, tb] = scene.cadreTel(); if (i) obstacles.push({ tel: true, left: tg + 4, right: td - 4, top: th + b.top, bottom: tb + b.top });
  const dessus = y - r * 1.38 - h, cote = y - r * .55 - h / 2, places = une ? [[x - L - 9, sol]] : petit && i ? [[Math.min(x - L / 2, W - L - 8), dessus]] : !i ? [[x + r * 1.04, cote], [x - r * 1.04 - L, cote], [x + r * 1.04, y - r * 1.3 - h / 2], [x - r * 1.04 - L, y - r * 1.3 - h / 2], [borne(x - L / 2, 10, W - L - 10), dessus], [borne(x - L / 2, 10, W - L - 10), y + r * 1.15]] : [[x - L / 2, dessus], [x + 34 - L, dessus], [x - 34, dessus], [x - r * 1.02 - L, cote], [x + r * 1.02, cote], [x - r * 1.02 - L, y - h / 2], [x + r * 1.02, y - h / 2]];
  const libre = ([px, py], m) => px >= 10 && px + L <= W - 6 && py >= 8 && py + h <= H - plafond && !obstacles.some((q) => { const e = petit && q.tel ? -40 : m; return px + L > q.left - e && px < q.right + e && py + h + b.top > q.top - e && py + b.top < q.bottom + e; });
  if (coinDe !== i + texte || !places[coin] || !libre(places[coin], 2)) { coinDe = i + texte; const k = places.findIndex((q) => libre(q, petit ? 0 : 10)); coin = k >= 0 ? k : 0; }
  const [px, py] = places[coin]; parole.style.visibility = scene.etat.nord.h > .09 && libre(places[coin], petit ? 0 : 2) && (!une || py + h < y - r * .8) ? '' : 'hidden';
  parole.classList.toggle('sur-clair', CLAIR[i]);
  parole.style.transform = `translate(${px.toFixed(1)}px, ${(py + b.top).toFixed(1)}px)`; parole.cadre = [px, py, L, h];
}
// Le texte s'efface quand le téléphone traverse la page : les deux ne se marchent jamais dessus.
function estomper(vrai, suivi, m) {
  const net = (d) => (d < 0 && m === 'etroit' ? borne((.74 + d) / .16) : borne((m === 'etroit' ? .52 - d : (d < 0 && vrai > 1 ? .37 : .43) - Math.abs(d)) / .14));
  textes.forEach((el, i) => {
    const o = calme.matches || epingle() ? 1 : m === 'etroit' ? net(vrai - i) : Math.min(net(vrai - i), net(suivi - i)), v = o.toFixed(2);
    if (el.dataset.o !== v) { el.dataset.o = v; el.style.opacity = v; el.style.pointerEvents = o < .3 ? 'none' : ''; }
  });
}
function progression() {
  if (epingle()) { const H = hVue(); return Math.min(ACTES.length - .0001, feuilles.reduce((p, el) => p + borne(1 - (el.getBoundingClientRect().top - (el.id === 'tout' ? 0 : bord)) / H), 0)); }
  const y = scrollY + hVue() / 2; if (!centres.length || y <= centres[0]) return 0;
  for (let i = 0; i < centres.length - 1; i++) if (y <= centres[i + 1]) return i + (y - centres[i]) / (centres[i + 1] - centres[i]);
  return centres.length - 1.0001;
}

/* ---------- l'accueil, dans le téléphone : le compte que l'on retrouve derrière « Se connecter » ---------- */
const vueAccueil = $('#vue-accueil'), PAS = 61; let compteVu = null, courbeVue = null, portraits = platDans; // une fois ses photos prêtes, Nord en petit devient le vrai
const reduire = (v) => { const a = Math.min(...v), e = Math.max(...v) - a || 1; return Array.from({ length: PAS }, (_, i) => { const x = i * (v.length - 1) / (PAS - 1), k = Math.floor(x); return (v[k] + ((v[k + 1] ?? v[k]) - v[k]) * (x - k) - a) / e; }); };
function tracer(g) { courbeVue = g; const y = (v) => (100 - v * 88).toFixed(1), d = g.map((v, i) => `${i ? 'L' : 'M'}${(i * 336 / (PAS - 1)).toFixed(1)} ${y(v)}`).join(''), f = $('#e-fin'); $('#e-trait').setAttribute('d', d); $('#e-aire').setAttribute('d', d + 'V108H0Z'); f.setAttribute('cx', 336); f.setAttribute('cy', y(g[PAS - 1])); }
function direPeriode(b) { const g = $('#e-gain'); g.className = 'e-gain ' + b.sens; g.innerHTML = b.dit; typoDans(g); }
function peindreAccueil(m) { compteVu = ancien(m.id); vueAccueil.style.cssText = teintes(m); vueAccueil.innerHTML = ecranAccueil(compteVu); typoDans(vueAccueil); portraits(vueAccueil); const b = bilan(compteVu, 'j'); direPeriode(b); tracer(reduire(b.vals)); }
vueAccueil.addEventListener('click', (e) => {
  const b = e.target.closest('[data-k]'); if (!b) return; for (const x of $$('[data-k]', vueAccueil)) x.classList.toggle('on', x === b); const n = bilan(compteVu, b.dataset.k), de = courbeVue, vers = reduire(n.vals), t0 = performance.now(); direPeriode(n);
  (function pas(t) { const u = calme.matches ? 1 : borne((t - t0) / 520), k = 1 - Math.pow(1 - u, 3); if (!b.isConnected || !b.classList.contains('on')) return; tracer(de.map((v, i) => v + (vers[i] - v) * k)); if (u < 1) requestAnimationFrame(pas); })(t0);
});

/* ---------- votre monde ---------- */
const zoneMonde = $('#monde'), pastilles = $('#mondes'), nappe = $('#nappe'), mondeDit = $('#monde-dit'), vueMonde = $('#vue-monde');
let aChoisi = (() => { try { return !!localStorage.getItem('captentdb-monde'); } catch { return false; } })(), choisi = monde((() => { try { return localStorage.getItem('captentdb-monde'); } catch { return null; } })() || 'crypto'), affiche = null, nappeEnCours = null;
pastilles.innerHTML = MONDES.map((m) => `<button type="button" data-monde="${m.id}" style="--c:${m.couleur}"><i>${icone(m.id)}</i><span class="long">${m.nom}</span><span class="court">${m.court}</span></button>`).join('') + '<button type="button" class="hesite">Je ne sais pas encore</button>';
const teindreMonde = (m) => { zoneMonde.style.cssText = teintes(m); vives.teindre(teintes(m)); };
function montrerMonde() { if (affiche === choisi) return; affiche = choisi; vueMonde.style.cssText = teintes(choisi); vueMonde.innerHTML = ecranMonde(choisi); typoDans(vueMonde); portraits(vueMonde); peindreAccueil(choisi); }
function habiller(m) { // les mots de ce monde, partout dans la page
  for (const b of $$('[data-monde]', pastilles)) b.setAttribute('aria-pressed', b.dataset.monde === m.id);
  racine.style.setProperty('--foulard', m.couleur); mondeDit.textContent = typo(m.dit); zoneMonde.dataset.barre = m.barre;
  const trois = m.actifs.slice(0, 3).map(unActif); $('#s-actifs').innerHTML = trois.map((a, i) => `<div${i ? '' : ' class="ici"'}><span>${a.n}</span><span>${['Repart après une baisse', 'Baisse encore', 'Monte déjà'][i]}</span></div>`).join(''); $('#s-notif-mot').textContent = typo(`${trois[0].n} repart après une baisse. À vous de décider.`);
}
function choisirMonde(id, bouton) {
  const m = monde(id), t = maintenant(); if (nuit()) eveilA = performance.now() + 9000; if (m === choisi) { scene.humeur('joie', t); return; }
  const avant = choisi, ici = bouton && acte === ACTES.indexOf('monde') && hote === 'scene'; choisi = m; aChoisi = true; habiller(m); try { localStorage.setItem('captentdb-monde', id); } catch { /* tant pis */ }
  if (nappeEnCours) { nappeEnCours.cancel(); nappeEnCours = null; teindreMonde(avant); }
  { scene.monde(m, t); scene.humeur('joie', t + .2); clearTimeout(choisirMonde.photo); choisirMonde.photo = setTimeout(photographier, 1900); }
  if (calme.matches || !ici) { teindreMonde(m); montrerMonde(); naviguer(); return; }
  // la couleur part du bouton et gagne toute la page, pendant que le téléphone fait un tour
  const z = nappe.getBoundingClientRect(), b = bouton.getBoundingClientRect(), x = b.left + 28 - z.left, y = b.top + b.height / 2 - z.top, rayon = Math.hypot(Math.max(x, z.width - x), Math.max(y, z.height - y));
  nappe.style.cssText = teintes(m) + ';visibility:visible'; const a = nappeEnCours = nappe.animate([{ clipPath: `circle(26px at ${x}px ${y}px)` }, { clipPath: `circle(${rayon}px at ${x}px ${y}px)` }], { duration: 760, easing: 'cubic-bezier(.45,0,.2,1)' });
  a.onfinish = () => { nappeEnCours = null; teindreMonde(m); nappe.style.visibility = ''; }; a.oncancel = () => { nappe.style.visibility = ''; };
  tourMonde ||= performance.now(); naviguer();
}
// le tour du téléphone : son écran change pendant qu'on en voit le dos
function tourner(ms) {
  const u = borne((ms - tourMonde) / 1050), e = u * u * u * (u * (u * 6 - 15) + 10); if (Math.cos(scene.etat.tel.ry) < -.1 || u > .7) montrerMonde();
  if (u < 1) return TAU * e; scene.etat.tel.ry += TAU; tourMonde = affiche === choisi ? 0 : ms; return 0;
}
pastilles.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.monde) { choisirMonde(b.dataset.monde, b); return; } allerA('nord'); setTimeout(() => nordParle.demander('Je ne sais pas quel marché choisir. Vous m’aidez ?', 'mondes'), calme.matches ? 60 : 800); });
habiller(choisi); teindreMonde(choisi); montrerMonde(); scene.monde(choisi, 0, true);

/* ---------- le montant qui compte, le téléphone qui répond ---------- */
if (!calme.matches) { const d = performance.now() + 700, fin = total(compteVu); (function compter(n) { const u = borne((n - d) / 1400); $('#e-montant').textContent = typo(eur(10000 + (fin - 10000) * (1 - Math.pow(1 - u, 4)))); if (u < 1) requestAnimationFrame(compter); })(performance.now()); }
// toucher le téléphone, c'est entrer dans le site : droit sur ce que l'on touche
const PORTES = { haut: 'accueil', monde: 'accueil', apprendre: 'lecon/7', strategie: 'regles' };
ecran.addEventListener('click', (e) => { if (e.target.closest('[data-k]') && acte) return; const v = e.target.closest('[data-vers]'), id = v ? { jouer: 'marches', apprendre: 'apprendre', strategie: 'regles', nord: 'nord', haut: 'accueil' }[v.dataset.vers] : PORTES[ACTES[acte]]; if (id) plonger(id, boutonEntrer); });

/* ---------- le jeu ---------- */
const zoneJeu = $('#jeu'), manches = $('#manches'), propos = $('#propos'), choixJeu = $('#choix'), suiteJeu = $('#suite-jeu'), rejouer = $('#rejouer'), paris = $$('.pari'), jp = $('#j-prix'), jv = $('#j-var'), jt = $('#j-titre'), ji = $('#j-indice');
const jeu = { i: -1, phase: 'repos', t0: 0, reponses: [], pari: null, dernier: null };
manches.innerHTML = MANCHES.map((_, i) => `<li>${i + 1}</li>`).join('');
const activer = (oui) => { for (const b of paris) { b.setAttribute('aria-disabled', !oui); if (oui) b.classList.remove('choisi'); } };
const dansLeJeu = () => zoneJeu.contains(document.activeElement);
function dit(titre, texte) { const b = document.createElement('b'); b.textContent = typo(titre); propos.replaceChildren(b, typo(texte)); propos.classList.remove('arrive'); void propos.offsetWidth; propos.classList.add('arrive'); }
// le texte du jeu change de hauteur : le téléphone et Nord se décalent pour ne rien couvrir
function montrerChoix(oui, focus) { choixJeu.hidden = !oui; suiteJeu.hidden = oui; if (centres.length) requestAnimationFrame(() => disposer(true)); if (focus) (oui ? $('.pari', choixJeu) : suiteJeu.firstElementChild).focus({ preventScroll: true }); }
function lancer(i) {
  const f = dansLeJeu(), m = MANCHES[i]; Object.assign(jeu, { i, phase: 'trace', t0: performance.now(), pari: null, dernier: null }); graphe.preparer(m); rejouer.hidden = true;
  [...manches.children].forEach((li, k) => { const fait = k < jeu.reponses.length; li.className = fait ? (jeu.reponses[k] ? 'juste' : 'faux') : k === i ? 'ici' : ''; li.innerHTML = fait ? icone(jeu.reponses[k] ? 'coche' : 'croix') : k + 1; li.setAttribute('aria-label', `Courbe ${k + 1}${fait ? (jeu.reponses[k] ? ', bien vu' : ', raté') : ''}`); });
  jt.textContent = `Courbe ${i + 1} sur 5`; jv.innerHTML = '&nbsp;'; ji.textContent = typo(m.indice); activer(false); montrerChoix(true, f);
  dit(i ? `Courbe ${i + 1} sur 5.` : 'Regardez la courbe, puis choisissez.', i ? `Un indice : ${m.indice.charAt(0).toLowerCase()}${m.indice.slice(1)}` : 'Cinq courbes d’exemple, sans argent en jeu. Un indice : regardez les creux, un par un.');
}
function parier(p) {
  if (jeu.phase !== 'attente') return; jeu.pari = p; jeu.phase = 'revele'; jeu.t0 = performance.now(); for (const b of paris) b.classList.toggle('choisi', b.dataset.pari === p); activer(false); jt.textContent = p === 'hausse' ? 'Vous avez dit hausse' : 'Vous avez dit baisse';
}
for (const b of paris) b.addEventListener('click', () => parier(b.dataset.pari));
const bouton = (texte, classe, fn) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'bouton ' + classe; b.textContent = texte; b.addEventListener('click', fn); return b; };
function finir() {
  const m = MANCHES[jeu.i], bon = jeu.pari === m.juste, d = graphe.depart(), pct = (m.suite[m.suite.length - 1] - d) / d * 100, f = dansLeJeu(), dernier = jeu.i === MANCHES.length - 1;
  jeu.phase = 'fini'; jeu.reponses.push(bon); const li = manches.children[jeu.i]; li.className = bon ? 'juste' : 'faux'; li.innerHTML = icone(bon ? 'coche' : 'croix'); li.setAttribute('aria-label', `Courbe ${jeu.i + 1}, ${bon ? 'bien vu' : 'raté'}`);
  jt.textContent = bon ? 'Bien vu.' : 'Raté, et c’est normal.'; jeu.dernier = bon ? 'Bien vu !' : 'C’est là qu’on apprend.'; if (nuit()) eveilA = performance.now() + 9000; scene.humeur(bon ? 'joie' : 'peine', performance.now() / 1000);
  dit(bon ? 'Bien vu.' : 'Raté, et c’est normal.', `Le prix a fait ${pourcent(pct)}. ${m.lecon}`);
  suiteJeu.replaceChildren(bouton(dernier ? 'Voir mon score' : 'Courbe suivante', 'ivoire', () => (dernier ? score() : lancer(jeu.i + 1)))); montrerChoix(false, f);
}
function score() {
  const n = jeu.reponses.filter(Boolean).length, f = dansLeJeu(), lien = (texte, href, classe) => { const a = document.createElement('a'); a.className = 'bouton ' + classe; a.href = href; a.textContent = typo(texte); return a; }; jeu.dernier = 'Et si on\ncontinuait ?';
  dit(`${n} sur 5.`, 'Personne ne devine à tous les coups. Ce qui s’apprend, c’est à perdre peu quand on se trompe. Continuez sur les vrais prix du passé, avec 10 000 € fictifs.');
  suiteJeu.replaceChildren(lien(...INSCRIPTION, 'premier'), lien('Remonter le temps', '#/temps/or/2020', 'clair')); relier(suiteJeu); rejouer.hidden = false; montrerChoix(false, f);
}
function jeuImage(t) {
  if (jeu.i < 0) return; const n = performance.now();
  if (jeu.phase === 'trace') { const u = calme.matches ? 1 : borne((n - jeu.t0) / 1700); jp.textContent = nombre(graphe.dessiner(u)); if (u >= 1) { jeu.phase = 'attente'; activer(true); jt.textContent = 'Et maintenant\u00a0?'; } }
  else if (jeu.phase === 'attente') graphe.battre(t);
  else if (jeu.phase === 'revele') {
    const u = calme.matches ? 1 : borne((n - jeu.t0) / 1500), v = graphe.reveler(u), d = graphe.depart(), pct = (v - d) / d * 100;
    jp.textContent = nombre(v); jv.textContent = pourcent(pct); jv.style.color = pct >= 0 ? '#95F2C5' : '#FF9AA4'; if (u >= 1) finir();
  }
}
activer(false); rejouer.addEventListener('click', () => { jeu.reponses = []; lancer(0); });

/* ---------- Nord ---------- */
const nordParle = creerNord({
  fil: $('#fil'), annonce: $('#annonce'), formulaire: $('#demande'), champ: $('#question'), idees: $('#idees'), mention: $('#mention-nord'),
  humeur: (h) => { eveiller(); if (nuit()) eveilA = performance.now() + 24000; endormi = false; scene.humeur(h, maintenant()); },
  viser: (el) => { cibles.nord = el; arrivee = performance.now() - 400; },
  commence: () => { $('#nord').classList.add('parle'); },
  suivre: (el) => { if (etroit()) requestAnimationFrame(() => el.scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' })); },
});

// Au clavier : un lien encore caché sous une feuille amène sa section.
$('.actes').addEventListener('focusin', (e) => { const s = e.target.closest('.acte'); if (s && epingle() && e.target.matches(':focus-visible') && Math.abs(progression() - ACTES.indexOf(s.id)) > .3) s.scrollIntoView({ behavior: calme.matches ? 'auto' : 'smooth', block: 'start' }); });

/* ---------- la barre du bas et l'en-tête ---------- */
const dock = $('#dock'), marque = $('#dock-marque'), liens = $$('a[data-cible]', dock), barre = $('#barre'), dockMini = $('.mini', dock);
const zones = ['apprendre', 'jouer', 'strategie', 'tout', 'nord'].map((id) => document.getElementById(id)), bandes = $$('[data-barre]'), COTES = { apprendre: 'gauche', jouer: 'gauche', strategie: 'droite', tout: 'droite' }, regarder = (id) => { if (COTES[id]) dockMini.dataset.regard = COTES[id]; else delete dockMini.dataset.regard; };
let actif = null;
function naviguer() {
  if (vue !== 'vitrine') return;
  const h = innerHeight; dock.classList.toggle('la', scrollY > h * .35);
  const sous = bandes.filter((x) => x.getBoundingClientRect().top <= 40).pop() || bandes[0];
  barre.classList.toggle('sur-corail', 'corail' in sous.dataset); barre.classList.toggle('sur-clair', 'clair' in sous.dataset); barre.style.setProperty('--barre', `rgba(${sous.dataset.barre},.97)`); barre.classList.toggle('posee', scrollY > 50);
  const dy = scrollY - (naviguer.y || 0); naviguer.y = scrollY; if (actif === 'nord' && zones[4].classList.contains('parle')) barre.classList.add('cache'); else if (scrollY < h * .5 || dy < -4) barre.classList.remove('cache'); else if (dy > 4) barre.classList.add('cache');
  let id = null; for (const z of zones) { const r = z.getBoundingClientRect(); if (r.top < h * .5 && r.bottom > h * .5) id = z.id; }
  if (id === actif) return; actif = id; racine.classList.toggle('au-jeu', id === 'jouer');
  const a = liens.find((x) => x.dataset.cible === id); marque.style.opacity = a ? 1 : 0; if (a) { marque.style.width = a.offsetWidth + 'px'; marque.style.transform = `translateX(${a.offsetLeft}px)`; }
  for (const x of liens) { if (x === a) x.setAttribute('aria-current', 'true'); else x.removeAttribute('aria-current'); } regarder(id);
}
if (survol.matches) for (const x of liens) { x.addEventListener('pointerenter', () => regarder(x.dataset.cible)); x.addEventListener('pointerleave', () => regarder(actif)); }
$('#cible-fin').addEventListener('pointerenter', () => { if (hote === 'fin' && !endormi) scene.humeur('joie', maintenant()); });

/* ---------- garder sa place ---------- */
// Un téléphone qu'on tourne, une page rechargée : on retrouve la même section, au même endroit.
const reperes = [...ACTES, 'tout', 'nord', 'questions', 'commencer'].map((id) => document.getElementById(id)); let place = null, largeurPlace = innerWidth, renduA = -1, memoire = null;
function noterPlace() {
  if (vue !== 'vitrine') return;
  if (innerWidth !== largeurPlace || Math.abs(scrollY - renduA) < 2) return; renduA = -1;
  const s = reperes.filter((x) => x.getBoundingClientRect().top <= 4).pop() || reperes[0], r = s.getBoundingClientRect(); place = [s.id, -r.top / r.height];
}
function rendrePlace() {
  if (vue !== 'vitrine') return;
  largeurPlace = innerWidth; const s = place && document.getElementById(place[0]); if (!s || document.activeElement === $('#question')) return;
  const r = s.getBoundingClientRect(), y = Math.max(0, Math.round(scrollY + r.top + place[1] * r.height)); if (Math.abs(y - scrollY) > 2) { scrollTo({ top: y, behavior: 'instant' }); renduA = scrollY; }
}
try {
  memoire = sessionStorage; memoire.setItem('captentdb-essai', '1'); memoire.removeItem('captentdb-essai'); history.scrollRestoration = 'manual';
  const lu = memoire.getItem('captentdb-place'), sorte = (performance.getEntriesByType('navigation')[0] || {}).type; if (lu && (sorte === 'reload' || sorte === 'back_forward')) place = JSON.parse(lu);
  addEventListener('pagehide', () => { try { memoire.setItem('captentdb-place', JSON.stringify(place)); } catch { /* tant pis */ } });
} catch { memoire = null; }

/* ---------- la connexion, puis le site ---------- */
// La même page, une autre scène : un cercle part du bouton touché et découvre l'espace.
// Le site est dans un second fichier. On le prépare quand la page est tranquille et que la connexion suit, ou dès qu'un doigt approche d'une porte.
let creerEspace = null, compte = null, pieces = null, chambre = null, coupures = 0, attend = null; const PORTE = /^(connexion|inscription)\b/, sansCompte = (chemin) => chezSoi() && !PORTE.test(chemin) && !(compte && compte.la()); // chez soi, on n'entre qu'avec son compte, venu du serveur
const chercherEspace = () => (chambre ||= (coupures ? import(new URL((racine.dataset.espace || './espace.js') + '?' + coupures, import.meta.url).href) : import('./espace.js')).then((m) => { pieces = m; creerEspace = m.creerEspace; compte = m.compte; }, (e) => { chambre = null; coupures++; throw e; }));
const approcher = (e) => { if (!creerEspace && e.target.closest && e.target.closest('a[href^="#/"],a[data-chemin],.ecran')) chercherEspace().catch(() => {}); };
for (const n of ['pointerover', 'touchstart', 'focusin']) document.addEventListener(n, approcher, { passive: true });
// la porte n'est pas encore là : le bouton tourne, Nord prévient si cela dure, et l'on entre dès qu'elle arrive
function patienter(suite, el, direct, chemin) {
  if (attend) return; attend = el || lieu; if (el) el.setAttribute('aria-busy', 'true'); const long = direct ? 0 : setTimeout(() => direBref('J’ouvre la porte,\nune seconde.', 4000), 900);
  if (direct) { delete racine.dataset.attend; racine.dataset.vue = 'espace'; lieu.hidden = false; if (!$('.attente', lieu)) lieu.innerHTML = '<p class="attente"><span class="mini" data-mini aria-hidden="true"></span>J’ouvre votre espace…</p>'; portraits(lieu); }
  const fin = () => { clearTimeout(long); attend = null; if (el) el.removeAttribute('aria-busy'); };
  chercherEspace().then(() => Promise.all([sansCompte(chemin) && connecte() ? compte.charger() : null, pieces.preparer(chemin)])).then(() => { fin(); suite(); }, (e) => { fin(); if (e.code === 'suspendu') { entrer('connexion', el, { direct }); return; } if (direct && creerEspace) { lieu.innerHTML = '<p class="attente"><span class="mini" data-mini aria-hidden="true"></span><span></span><button type="button" class="bouton">Réessayer</button></p>'; $('.attente span:nth-child(2)', lieu).textContent = typo(enPhrase(e)); portraits(lieu); $('button', lieu).addEventListener('click', () => { lieu.replaceChildren(); patienter(suite, el, direct, chemin); }); return; }
    if (!seule && coupures > 1 && navigator.onLine) { location.assign(adresseDe(chemin)); return; } // le site a été mis à jour pendant la visite : la vraie adresse apporte la nouvelle version
    if (direct) { racine.dataset.vue = vue; lieu.hidden = true; lieu.replaceChildren(); history.replaceState(null, '', adresseVitrine()); mesurer(); naviguer(); } direBref('La connexion a coupé.\nOn réessaie ?', 6000); });
}
const lieu = $('#espace'); let espace = null, yVitrine = 0, porte = null; // porte : le lien par lequel on est entré
function basculer(avance, faire, el) {
  const r = el && el.isConnected && el.getBoundingClientRect(), la = r && r.width, x = la ? r.left + r.width / 2 : innerWidth / 2, y = la ? r.top + r.height / 2 : innerHeight / 2, p = racine.style; p.setProperty('--cx', x.toFixed(0) + 'px'); p.setProperty('--cy', y.toFixed(0) + 'px'); p.setProperty('--cr', Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 'px');
  const sens = avance ? 'avance' : 'recule'; racine.classList.add('cercle', sens); denommer(); transition(() => { racine.classList.remove('file'); faire(); }).then(() => { racine.classList.remove('cercle', sens); }); if (!passage && !calme.matches) (avance ? lieu : $('#contenu')).animate([{ opacity: 0 }, { opacity: 1 }], 260);
}
// Nord file le premier : il s'éclipse en un clin d'œil, puis la page change, puis on le retrouve de l'autre côté. Il n'est jamais deux fois à l'écran.
function filer(suite) { const r = !calme.matches && scene.toile.parentNode && scene.toile.getBoundingClientRect(); if (!r || !scene.nordVisible || r.bottom < 0 || r.top > innerHeight) { suite(); return; } enCours = true; racine.classList.add('file'); const debut = performance.now(); scene.eclipser(maintenant()); (function guetter() { if (scene.parti() || performance.now() - debut > 340) { enCours = false; suite(); } else setTimeout(guetter, 16); })(); }
function entrer(chemin, el, o = {}) {
  if (vue === 'espace' || enCours) return; if (sansCompte(chemin) && !connecte()) chemin = 'connexion/' + chemin; if (!creerEspace || sansCompte(chemin) || !pieces.pret(chemin)) { patienter(() => entrer(chemin, el, o), el, o.direct, chemin); return; } yVitrine = scrollY; porte = el;
  (o.direct ? (f) => f() : o.plonge ? (f) => { racine.classList.add('fondu'); transition(f).then(() => racine.classList.remove('fondu')); } : (f) => filer(() => basculer(true, f, el)))(() => {
    if (fiche.open) fiche.close(); vue = 'espace'; delete racine.dataset.attend; racine.dataset.vue = vue; monter(); vie.arreter(); taire(); parole.classList.remove('la'); motCourant = ''; plonge = null; racine.classList.remove('plonge'); clearTimeout(choisirMonde.photo); clearTimeout(changerActe.geste);
    espace ||= creerEspace({ racine: lieu, scene: laScene, garnir, photographier, veiller, animations, toucher: toucherNord, tenir, dort, mondeVitrine: () => (aChoisi ? choisi.id : null), rythmeVitrine: () => rythmeChoisi, petiteLigne, sortir }); espace.ouvrir(chemin, o);
  });
}
function sortir(id, vider, el) {
  filer(() => basculer(false, () => {
    vider(); vue = 'vitrine'; racine.dataset.vue = vue; lieu.hidden = true; hote = ''; etape = ''; cleVisee = '';
    if (id && id !== choisi.id) { choisi = monde(id); aChoisi = true; try { localStorage.setItem('captentdb-monde', id); } catch { /* tant pis */ } }
    habiller(choisi); teindreMonde(choisi); montrerMonde(); scene.monde(choisi, maintenant(), true); photographier(choisi.id, choisi.couleur, 900);
    mesurer(); relier(); scrollTo({ top: yVitrine, behavior: 'instant' }); pas = progression(); actif = undefined; naviguer();
    scene.revenir(maintenant() + .3, .45); const rendre = porte && porte.getClientRects().length ? porte : porte && caseOuverte; porte = null; if (rendre) rendre.focus({ preventScroll: true });
  }, el));
}
document.addEventListener('click', (e) => { const a = e.target.closest('a[href]'); if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return; const ou = lienEspace(a); if (!ou) return; e.preventDefault(); if (vue === 'espace') { espace.ctx.aller(ou); return; } if (a === boutonEntrer) { plonger(ou, a); return; } entrer(ou, a, { neuf: ou === 'inscription' }); });
addEventListener('popstate', (e) => { if (vue !== 'vitrine') return; const v = (e.state && e.state.espace) || cheminDe(); if (v) { situer(); entrer(v, null, { retour: true }); } });
addEventListener('storage', (e) => { if (e.key === 'tdb_token') { situer(); relier(); } }); // connecté ou déconnecté dans un autre onglet

/* ---------- en route ---------- */
const recaler = () => $('#demande').scrollIntoView({ block: 'center', behavior: 'instant' });
const doigt = matchMedia('(pointer:coarse)'); let largeurVue = innerWidth;
new ResizeObserver(mesurer).observe(document.body); addEventListener('resize', () => {
  // sur un écran tactile, seule la largeur compte : la barre du navigateur qui se replie ne doit rien faire bouger
  const tourne = innerWidth !== largeurVue; largeurVue = innerWidth; mesurer(); if (tourne || !doigt.matches) rendrePlace(); else if (document.activeElement === $('#question')) { recaler(); setTimeout(recaler, 240); }
  actif = undefined; naviguer();
});addEventListener('scroll', () => { noterPlace(); naviguer(); }, { passive: true });
mesurer(); if (place) { rendrePlace(); pas = progression(); } setTimeout(mesurer, 1350);
// L'arrivée : le titre d'abord, puis Nord dès que la 3D est là, ou sans elle si elle tarde. Une version courte si l'on revient dans la même visite.
const attendreUnPeu = (ms) => new Promise((r) => setTimeout(r, ms)), enHaut = !place && !cheminDe() && scrollY < innerHeight * .3, deja = (() => { try { const v = memoire.getItem('captentdb-vu'); memoire.setItem('captentdb-vu', '1'); return !!v; } catch { return false; } })();
scene.poser(POSES.haut); if (!enHaut || calme.matches) scene.montrer({ tel: true, nord: true, socle: true }); else { telLa = false; racine.classList.add('arrive'); scene.montrer({ tel: false, nord: false, socle: false }); scene.poser({ tel: { ...POSES.haut.tel, ...SOUS() } }); }
(async () => {
  const oui = veut3D(); await attendreUnPeu(60);
  // la page a mis du temps à venir : Nord arrive sans attendre la 3D, qui prendra le relais une fois qu'il sera assis
  if (oui && !telLa && performance.now() > 1500) { ouvrirScene(deja); await attendreUnPeu(2500); while (vie.occupe) await attendreUnPeu(200); }
  const arrivee3D = oui ? chercherTrois() : Promise.resolve(null);
  if (!telLa) { const neuve = await Promise.race([arrivee3D, attendreUnPeu(oui ? 1500 : 260)]); if (neuve) { troisA = performance.now(); relayer(neuve); } if (!telLa) ouvrirScene(deja); }
  const neuve = await arrivee3D; if (!neuve || scene === neuve) return;
  while (vie.occupe || enCours || passage || plonge || document.hidden) await attendreUnPeu(150); if (scene.sorte !== '3d' && veut3D()) { troisA = performance.now(); relayer(neuve); } else if (scene !== neuve) { neuve.fermer(); trois = null; }
})().then(() => { animations.dire(); setTimeout(() => { if (!petiteLigne()) (window.requestIdleCallback || setTimeout)(() => chercherEspace().then(() => { if (chezSoi() && connecte() && !compte.la()) return compte.charger(); }).catch(() => {}), { timeout: 4000 }); }, 1500); }); if (enHaut && calme.matches) direBref(VENEZ, 9000);
changerActe(Math.min(DERNIER, Math.round(pas))); naviguer();
// Nord en petit : des photos du vrai personnage, prises une par une quand rien ne presse.
const PHOTOS = { calme: {}, clos: { ferme: true }, rieur: { humeur: 'fier' }, gauche: { regard: [-1, -.7] }, droite: { regard: [1, -.7] }, bas: { regard: [0, -1] } }, albums = {}, humeurs = {}, pause = (d) => new Promise((f) => setTimeout(f, d)); let album = '', pret = '', foulard = choisi.couleur;
function coller(n, src, r) { for (const x of $$('[data-mini]', r)) { if (/gauche|droite|bas/.test(n) && !x.closest('.dock')) continue; let i = $('.n-' + n, x); if (!i) { i = new Image(); i.alt = ''; i.className = 'n-' + n; x.append(i); if (n === 'rieur') x.classList.add('rit'); } if (i.src !== src) i.src = src; if (n === 'calme') { const v = $('svg', x); if (v) v.remove(); } } }
const cleCouleur = () => cleVoulue; let cleVoulue = choisi.id;
async function photographier(cle = choisi.id, couleur = choisi.couleur, delai = 0) {
  foulard = couleur; cleVoulue = cle; if (scene.sorte !== '3d' || album === cle) return; album = cle; if (delai) await pause(delai); const a = albums[cle] ||= {};
  for (const n in PHOTOS) { if (!a[n]) { await pause(80); if (album !== cle) return; try { a[n] = scene.portrait(240, { couleur, ...PHOTOS[n] }); } catch (e) { console.warn(e); return; } } if (album !== cle) return; coller(n, a[n], document); if (n === 'calme') pret = cle; }
}
// une photo dans une humeur précise, pour un bloc vide ou une bonne nouvelle
async function portraiturer(x) {
  const h = x.dataset.humeur, n = Math.max(400, Math.min(800, Math.ceil((x.clientWidth || 130) * Math.min(3, devicePixelRatio || 1) / 100) * 100)), cle = h + foulard + n; if (scene.sorte === '3d' && !humeurs[cle]) { const c = foulard; await pause(40); if (!x.isConnected) return; try { humeurs[cle] ||= scene.portrait(n, { humeur: h, couleur: c, ry: .14 }); } catch (e) { console.warn(e); } }
  if (humeurs[cle]) { const i = new Image(); i.alt = ''; i.src = humeurs[cle]; x.replaceChildren(i); } else x.innerHTML = nordPlat();
}
function garnir(r = document) { const a = (albums[album] && albums[album].calme && albums[album]) || albums[pret]; if (a) for (const n in a) coller(n, a[n], r); platDans(r); for (const x of $$('[data-humeur]', r)) if (!x.firstChild) portraiturer(x); }
portraits = garnir;
Promise.race([document.fonts ? document.fonts.load("900 60px 'Red Hat Display'") : 0, new Promise((r) => setTimeout(r, 2500))]).catch(() => {}).then(() => { mesurer(); if (place && renduA >= 0 && Math.abs(scrollY - renduA) < 2) rendrePlace(); setTimeout(() => { if (!espace || !espace.ouvert) photographier(); }, 60); });
requestAnimationFrame((ms) => { derniere = ms / 1000; boucle(ms); });
situer(); relier(); if (cheminDe()) entrer(cheminDe(), null, { retour: true, direct: true });
if (navigator.webdriver) window.nordEssai = { vie, scene: laScene, horloge, tout: () => chercherEspace().then(() => pieces.toutPreparer()).then(() => true), get etat() { return { endormi, hote, acte, telLa, vue, sorte: scene.sorte }; }, get espace() { return espace; }, monter }; // pour les essais automatiques
