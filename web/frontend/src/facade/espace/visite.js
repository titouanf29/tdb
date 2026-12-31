// La visite : une seule fois, juste après la création du compte. Cinq cartes, une par onglet, dans l'ordre de la barre.
// La carte ne bouge pas : en bas, « Suivant » toujours sous le même pouce. Ce dont elle parle n'est jamais dessous : l'onglet cerclé, et le haut de l'écran qui vient de s'ouvrir, en pleine lumière.
// Elle attend : rien ne s'en va avant d'avoir été lu. « Suivant » avance, la flèche revient, « Passer » arrête tout ; le clavier fait pareil.
import { $, $$, borne, calme, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { total } from './compte.js';
import { epure } from './simple.js';
import { aLire } from './missions.js';

const PI = Math.PI, doux = (u) => u * u * (3 - 2 * u), lent = (u) => 1 - (1 - u) ** 3, mele = (a, b, u) => a + (b - a) * u;
const QUESTIONS = { crypto: 'Pourquoi ça bouge autant ?', europe: 'C’est quoi, un dividende ?', usa: 'C’est quoi, un ETF ?', or: 'Pourquoi l’or bouge-t-il ?', devises: 'C’est quoi, le forex ?' };

// Les arrêts. Rien ici ne dépend de ce que les écrans contiennent : ils changent, les cinq onglets restent. humeur : ce qu'il fait en arrivant ; chez : il y est à sa place, pas sur la carte
const ARRETS = [
  { ecran: 'accueil', t: (c) => `Bienvenue, ${c.pseudo}.`, d: (c) => `Votre accueil : ${total(c) === 10000 ? 'vos 10 000 € fictifs' : 'votre argent fictif'}, et la prochaine chose à faire.`, humeur: 'salue' },
  { ecran: 'marches', t: 'Marchés', d: 'Vos actifs, le Scanner et les actualités.', humeur: 'montre' },
  { ecran: 'nord', t: 'Nord, c’est moi', d: 'Une question ? Je réponds, sur les marchés comme sur le site.', humeur: 'salue', chez: true },
  { ecran: 'apprendre', t: 'Apprendre', d: 'Des leçons courtes, une à la suite de l’autre.', humeur: 'fier' },
  { ecran: 'jouer', t: 'S’entraîner', d: 'Une question chaque jour. Ou remontez le temps, avec de l’argent fictif.', humeur: 'joie' },
];

// logis(p, r, cadre, L, H) : où se tient Nord dans la place que l'écran lui garde ; place() : cette place ; fini() : la visite est finie, à lui de rentrer
export function creerVisite({ ctx, racine, scene, veiller, onglets, logis, place, fini }) {
  const d = document.createElement('dialog'); d.className = 'visite'; d.setAttribute('aria-label', 'Nord vous fait visiter le site');
  d.innerHTML = `<div class="v-voile" aria-hidden="true"><i class="v-lumiere"></i></div><i class="v-anneau" aria-hidden="true"><i></i></i><section class="v-carte"><span class="v-rang" aria-hidden="true">${ARRETS.map(() => '<i></i>').join('')}</span><p class="v-mot" aria-live="polite" aria-atomic="true"></p><div class="v-bas"><button type="button" class="v-passer">Passer</button><button type="button" class="v-avant" aria-label="Revenir">${icone('retour')}</button><button type="button" class="v-suite"></button></div></section><div class="hote-3d v-hote"></div>`;
  racine.append(d); racine.classList.add('en-visite'); onglets.classList.remove('sorti'); const lum = $('.v-lumiere', d), anneau = $('.v-anneau', d), carte = $('.v-carte', d), mot = $('.v-mot', d), rang = $$('.v-rang i', d), suite = $('.v-suite', d), avant = $('.v-avant', d), hote = $('.v-hote', d);
  let W = innerWidth, H = innerHeight, R = 30, k = 0, film = null, vite = 1, lit = false, presse = false, ecran = 'accueil', jeu = null, ouverte = false, finie = false, partie = false;
  let vise = null, poste = null, vol = null, eclat = null, dite = '', cadre = null, socle = null; const N = { x: 0, y: 0, R: 30, rz: 0, ry: 0, sur: 1 }, L = { x: 0, y: 0, w: 0, h: 0, r: 0 };
  const onglet = (i) => $(`[data-vers="${ARRETS[i].ecran}"]`, onglets), dire = (h, sens = 1, duree) => ctx.humeur(h, sens, duree);

  /* ---------- les mesures ---------- */
  // au-dessus de la barre quand elle est en bas ; dans la moitié droite, tout en bas, quand les onglets sont en haut. Elle grandit vers le haut : ses boutons ne bougent pas
  function cadrer() {
    W = hote.clientWidth || innerWidth; H = hote.clientHeight || innerHeight; const o = onglets.getBoundingClientRect(), haut = o.top < H / 2, bord = W <= 820 || H <= 500 ? 12 : 24, sol = haut ? H - bord : o.top - 14; R = borne(H * .043, 24, 42);
    carte.style.width = Math.min(haut ? W / 2 - bord : W - 2 * bord, 460) + 'px'; const cw = carte.offsetWidth, ch = carte.offsetHeight; cadre = { x: Math.round(haut ? W / 2 : (W - cw) / 2), y: Math.round(sol - ch), cw, ch, haut };
    carte.style.left = cadre.x + 'px'; carte.style.top = cadre.y + 'px'; carte.style.setProperty('--vers', pied() + 'px'); d.classList.toggle('en-haut', haut); for (const [n, v] of [['y', cadre.y], ['cx', cadre.x + cw / 2], ['cy', cadre.y + ch / 2], ['cl', cw], ['ch', ch]]) d.style.setProperty('--' + n, v + 'px');
  }
  // il avance d'onglet en onglet, sur le bord de la carte
  const pied = () => { const r = !cadre.haut && onglet(k)?.getBoundingClientRect(); return borne(r ? r.left + r.width / 2 - cadre.x : (k + .5) / ARRETS.length * cadre.cw, 34, cadre.cw - 34); };
  const surCarte = () => ({ x: cadre.x + pied(), y: cadre.y - R * .955 + 2, R, ry: 0 }), chezLui = () => { const p = place(), r = p && p.getBoundingClientRect(); if (!r || r.width < 3) return { x: W / 2, y: H + R * 2, R }; const c = logis(p, r, { left: 0, top: 0 }, W, H); return { x: (c.nord.x + 1) / 2 * W, y: (1 - c.nord.y) / 2 * H, R: c.nord.h * H / 2, ry: c.nord.ry || 0, sur: c.sur, socle: c.sur ? c.socle : null }; };
  // l'écran arrive encore : on le mesure comme s'il était en place, puis on le laisse finir
  function enPlace(f) { const l = racine.getAnimations({ subtree: true }).filter((x) => x.playState === 'running' && x.effect?.target && !d.contains(x.effect.target) && Number.isFinite(x.effect.getComputedTiming().endTime)), t = l.map((x) => x.currentTime); for (const x of l) x.currentTime = x.effect.getComputedTiming().endTime - .01; try { return f(); } finally { l.forEach((x, i) => { x.currentTime = t[i]; }); } }
  const libre = () => { const p = place(), r = p && enPlace(() => p.getBoundingClientRect()); return !!r && r.width > 3 && r.top > 0 && (r.bottom < cadre.y + 6 || r.right < cadre.x + 6); }; // sa place se voit, à côté de la carte ; sinon il reste dessus
  const cercle = () => { const r = onglet(k)?.getBoundingClientRect(); return r && r.width > 2 ? { x: r.left - 3, y: r.top - 3, w: r.width + 6, h: r.height + 6, r: Math.min(26, r.height / 2 + 3) } : null; };

  /* ---------- la lumière et Nord : chacun avance à chaque image ---------- */
  const eclairer = (duree) => { eclat = { de: { ...L }, t: 0, d: calme.matches ? 1 : duree }; };
  const sauterVers = (f, duree = 520, haut = 1, o = {}) => { poste = f; vol = calme.matches ? null : { de: { ...N }, t: 0, d: duree, haut }; if (o.humeur && !calme.matches) dire(o.humeur, o.sens || 1); };
  function avancerNord(ms) {
    const v = poste(), sur = v.sur || 0; if (!vol) { Object.assign(N, { x: v.x, y: v.y, R: v.R, ry: v.ry || 0, rz: 0, sur }); return v; } vol.t += ms; const u = borne(vol.t / vol.d), a = vol.de;
    N.x = mele(a.x, v.x, u); N.R = mele(a.R, v.R, doux(u)); N.y = mele(a.y, v.y, u) - Math.sin(PI * u) * vol.haut * Math.max(R, 30) * 1.1; N.ry = mele(a.ry, v.ry || 0, u); N.sur = a.sur > sur ? mele(a.sur, sur, doux(borne(u / .62))) : mele(a.sur, sur, doux(borne((u - .3) / .7))); if (u >= 1) vol = null; return v;
  }
  function image(temps, dt) {
    if (partie) return; const ms = Math.min(dt, .1) * 1000; W = hote.clientWidth || innerWidth; H = hote.clientHeight || innerHeight; scene.taille(W, H);
    if (film) { const r = film.next(ms * vite); if (r.done) film = null; if (partie) return; }
    if (eclat) { eclat.t += ms * vite; const u = lent(borne(eclat.t / eclat.d)), c = cercle(); if (c) for (const n in L) L[n] = mele(eclat.de[n], c[n], u); const pose = `transform:translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px);width:${L.w.toFixed(1)}px;height:${L.h.toFixed(1)}px;border-radius:${L.r.toFixed(1)}px`; if (pose !== dite) lum.style.cssText = anneau.style.cssText = dite = pose; }
    const p = avancerNord(ms * vite), px = { x: N.x / W * 2 - 1, y: 1 - N.y / H * 2, h: N.R * 2 / H };
    // son petit monde monte sous lui quand il rentre, et redescend dès qu'il le quitte
    if (p.socle) { const y = socle ? socle.y : -1.8; socle = { ...p.socle, y: vol ? mele(y, p.socle.y, 1 - Math.exp(-dt * 11)) : calme.matches ? p.socle.y : mele(y, p.socle.y, 1 - Math.exp(-dt * 24)) }; } else if (socle) socle = { ...socle, y: N.sur > .35 ? socle.y : mele(socle.y, -1.95, 1 - Math.exp(-dt * 6)) };
    const loin = { x: 0, y: -1.8, z: 3, rx: .24, ry: 0, rz: 0, h: .3 }; scene.image(dt, temps / 1000, { nord: { z: 3, rx: .03, ry: N.ry, rz: N.rz, ...px }, socle: { ...loin, ...(socle || {}) }, sur: N.sur }, { calme: calme.matches, vise: vise ? vise() : null, vif: 90 }); veiller(temps, hote);
  }

  /* ---------- la carte ---------- */
  // la dernière ouvre sur l'essentiel : sa première leçon pour qui débute, l'accueil pour les autres
  const porte = () => { const l = epure(ctx.c) && !ctx.c.lues.length && aLire(ctx.c); return l ? 'lecon/' + l.n : 'accueil'; }, lu = (x) => (typeof x === 'function' ? x(ctx.c) : x), longueur = (a) => lu(a.t).length + lu(a.d).length;
  function remplir(a) {
    poser(mot, `<b>${esc(lu(a.t))}</b> <span>${lu(a.d)}</span>`); poser(suite, `<span>${k < ARRETS.length - 1 ? 'Suivant' : porte() === 'accueil' ? 'C’est parti' : 'Ma première leçon'}</span>`);
    rang.forEach((x, i) => x.classList.toggle('oui', i <= k)); if (!k && document.activeElement === avant) suite.focus({ preventScroll: true }); avant.hidden = !k;
  }
  function deplier() { ouverte = true; carte.classList.add('la'); suite.focus({ preventScroll: true }); if (calme.matches) return; carte.style.transformOrigin = `${pied()}px 0`; carte.animate([{ transform: 'scale(.22,.05)', opacity: .4 }, { transform: 'scale(1.015,1.04)', opacity: 1, offset: .62 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.25,.9,.3,1)' }); [...carte.children].forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 130 + i * 60, easing: 'ease-out', fill: 'backwards' })); }
  function replier() { if (!ouverte) return; ouverte = false; if (calme.matches) { carte.classList.remove('la'); return; } carte.style.transformOrigin = `${pied()}px 0`; carte.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.3,.04)', opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.then((x) => { carte.classList.remove('la'); x.cancel(); }, () => {}); }
  // « Suivant » se rappelle à vous, sans bruit
  const rappeler = () => { if (!calme.matches && !finie) suite.animate([{ transform: 'none' }, { transform: 'translateX(5px) scale(1.06)', offset: .3 }, { transform: 'none', offset: .55 }, { transform: 'translateX(3px) scale(1.03)', offset: .75 }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' }); };
  const battre = () => { if (!calme.matches) $('i', anneau).animate([{ opacity: 0, transform: 'scale(1.16)' }, { opacity: 1, transform: 'none', offset: .45 }, { opacity: .45, offset: .7 }, { opacity: 1 }], { duration: 820, easing: 'ease-out' }); };
  const plier = (e, fort = 1) => { if (!calme.matches) e.animate([{ transform: 'none' }, { transform: `translateY(${3 * fort}px) scale(1.03,.93)`, offset: .28 }, { transform: `translateY(${-2 * fort}px) scale(.99,1.03)`, offset: .62 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };

  /* ---------- le film ---------- */
  function* attendre(ms) { let t = 0; while (t < ms) t += yield; }
  // à son arrêt, deux questions s'écrivent toutes seules dans le champ : une sur les marchés, une sur le site
  function* ecrire() { const e = $('.ecran-bande:not(.part) .demande input', racine); if (!e || e.getBoundingClientRect().bottom > cadre.y) return; const vide = e.placeholder; try { yield* attendre(700); for (const q of [QUESTIONS[ctx.c.ici] || QUESTIONS.europe, 'Comment poser une alerte ?']) { for (let i = 1; i <= q.length; i++) { e.placeholder = q.slice(0, i); yield* attendre(38); } yield* attendre(900); } } finally { e.placeholder = vide; } }
  const cesser = () => { if (jeu) jeu.return?.(); jeu = null; };
  function* arriver(a) {
    const premier = !ouverte, change = ecran !== a.ecran, b = onglet(k); remplir(a); cadrer(); eclairer(premier ? 640 : 380); battre(); if (b && change) plier(b, 1.4);
    if (change) { ecran = a.ecran; ctx.aller(a.ecran, { remplace: true }); } else if (scrollY > 0) scrollTo({ top: 0, behavior: calme.matches ? 'instant' : 'smooth' });
    if (premier) deplier(); else if (!calme.matches) [...mot.children].forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: i * 60, easing: 'ease-out', fill: 'backwards' }));
    const chez = a.chez && libre(), cible = chez ? chezLui : surCarte, long = Math.hypot(cible().x - N.x, cible().y - N.y) / R, D = borne(300 + long * 20, 360, 640); vise = () => [L.x + L.w / 2, L.y + L.h / 2];
    sauterVers(cible, D, chez ? .9 : borne(long * .2, .8, 1.7), { humeur: 'glisse' }); if (!calme.matches) yield* attendre(D - 30); if (!chez) plier(carte, .7); dire(a.humeur, 1, /^(montre|fier)$/.test(a.humeur) ? 30 : undefined); vise = null;
  }
  function* jouer(depuis) {
    for (k = depuis; ; k++) {
      const a = ARRETS[k]; lit = false; vite = 1; presse = false; ctx.tenir(); yield* arriver(a); lit = true; vite = 1; presse = false; let t = 0, appel = 1800 + longueur(a) * 45; jeu = a.chez && !calme.matches ? ecrire() : null; if (jeu) jeu.next(0);
      while (!presse) { const ms = yield; t += ms; if (jeu && jeu.next(ms).done) jeu = null; if (t > appel) { appel = t + 4200; rappeler(); } } cesser(); if (k >= ARRETS.length - 1) break;
    }
    yield* sortir(porte());
  }
  // la lumière s'ouvre, Nord plonge, et ressort là où l'on arrive. Une leçon garde sa place dans l'historique : Retour en ramène à l'accueil
  function* sortir(vers) {
    finie = true; lit = false; cesser(); d.classList.add('part'); replier(); if (vers !== 'accueil') moi.rentre = true; if (vers !== ecran) ctx.aller(vers, { remplace: true }); else if (scrollY > 0) scrollTo({ top: 0, behavior: calme.matches ? 'instant' : 'smooth' });
    if (!calme.matches) { sauterVers(() => ({ x: N.x, y: H + R * 3, R }), 420, 1.3, { humeur: 'tombe' }); yield* attendre(420); } clore();
  }

  /* ---------- ce que l'on peut faire ---------- */
  const rejouer = (n) => { cesser(); film = jouer(n); }, suivant = () => { if (finie) return; if (lit) presse = true; else vite = 2.6; }, precedent = () => { if (!finie && k) rejouer(Math.max(0, lit ? k - 1 : k)); }, arreter = () => { if (finie) return; finie = true; cesser(); film = sortir('accueil'); };
  function clore() { if (partie) return; cesser(); partie = finie = true; removeEventListener('resize', recadrer); d.close(); d.remove(); racine.classList.remove('en-visite'); fini(false); }
  const recadrer = () => { if (partie || finie || !cadre) return; cadrer(); vol = null; };
  // toucher un autre onglet y mène ; toucher la page ne fait rien partir : « Suivant » dit où toucher
  const sousDoigt = (e) => ARRETS.findIndex((a, i) => { const r = onglet(i)?.getBoundingClientRect(); return r && e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; });
  d.addEventListener('click', (e) => { if (e.target.closest('.v-passer')) { arreter(); return; } if (e.target.closest('.v-suite')) { suivant(); return; } if (e.target.closest('.v-avant')) { precedent(); return; } if (finie || e.target.closest('.v-carte,#autour')) return; const n = sousDoigt(e); if (n >= 0 && n !== k) rejouer(n); else rappeler(); });
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') suivant(); else if (e.key === 'ArrowLeft') precedent(); else if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) { e.preventDefault(); return; } else if (e.key === 'Escape') return; else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); suivant(); } }); d.addEventListener('cancel', (e) => { e.preventDefault(); arreter(); }); d.addEventListener('close', clore);
  for (const n of ['wheel', 'touchmove']) d.addEventListener(n, (e) => e.preventDefault(), { passive: false }); addEventListener('resize', recadrer);

  /* ---------- on commence : tout est éclairé, puis l'ombre monte derrière la carte ---------- */
  d.showModal(); hote.append(scene.toile); scene.montrer({ nord: true, socle: true }); remplir(ARRETS[0]); cadrer(); poste = chezLui; const v = chezLui(), g = Math.hypot(W, H) * 1.25; Object.assign(N, { x: v.x, y: v.y, R: v.R, sur: v.sur || 0 }); socle = v.socle; Object.assign(L, { x: W / 2 - g, y: H / 2 - g, w: 2 * g, h: 2 * g, r: g }); scene.taille(W, H);
  scene.poser({ nord: { x: v.x / W * 2 - 1, y: 1 - v.y / H * 2, z: 3, rx: .03, ry: v.ry || 0, rz: 0, h: v.R * 2 / H }, socle: { x: 0, y: -1.8, z: 3, rx: .24, ry: 0, rz: 0, h: .3, ...(socle || {}) }, sur: v.sur || 0 }); film = jouer(0);
  const moi = { image, arreter, jeter: clore, toucher() { if (!finie) dire('chatouille', 1, 1.3); }, get etat() { return { k, lit, ecran, ouverte, cadre: cadre && { ...cadre }, N: { ...N }, L: { ...L }, vol: !!vol, finie }; } }; return moi;
}
