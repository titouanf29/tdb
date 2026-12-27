// La visite : une seule fois, juste après la création du compte. Nord ouvre lui-même chaque onglet, la lumière suit ce qu'il montre.
// Elle attend : rien ne s'en va avant d'avoir été lu. La flèche avance, l'autre revient, « Passer » arrête tout ; le clavier fait pareil.
import { $, $$, borne, calme, esc, poser, typo, compter } from './commun.js';
import { icone } from '../cases.js';
import { euros, total } from './compte.js';
import { epure } from './simple.js';

const PI = Math.PI, doux = (u) => u * u * (3 - 2 * u), lent = (u) => 1 - (1 - u) ** 3, mele = (a, b, u) => a + (b - a) * u;
const QUESTIONS = { crypto: 'Pourquoi ça bouge autant ?', europe: 'C’est quoi, un dividende ?', usa: 'C’est quoi, un ETF ?', or: 'Pourquoi l’or bouge-t-il ?', devises: 'C’est quoi, le forex ?' };

/* Les arrêts. eclaire : ce que la lumière montre, et après la virgule ce qui en tient lieu chez qui trade déjà ; chez : Nord y est à sa place, pas sur sa carte ; cote : où poser la carte sur un grand écran, par ordre de préférence ;
   debut : ce qui s'anime à l'arrivée ; jeu : ce qu'il fait pendant qu'on lit ; plus : un peu plus de temps avant que la flèche se rappelle à vous */
const ARRETS = [
  { ecran: 'accueil', t: (c) => `Bienvenue chez vous, ${c.pseudo}.`, d: 'Touchez la flèche, je vous fais visiter.', eclaire: '.a-nord .place-nord,.p-bas .place-nord', rond: true, chez: true, cote: ['gauche', 'dessus'], humeur: 'salue' },
  { ecran: 'accueil', t: (c) => (total(c) === 10000 ? '10 000 € pour essayer' : 'Votre argent d’essai'), d: 'De l’argent fictif : ici, se tromper ne coûte rien.', eclaire: '.a-solde', cote: ['droite', 'dessous'], humeur: 'montre', debut: (o) => { const e = o.dans('#a-total')[0]; if (e) compter(e, 0, total(o.c), euros, 1200); } },
  { ecran: 'accueil', t: 'Tout part d’ici', d: (c) => (epure(c) ? 'Acheter un actif, ou vous entraîner d’abord.' : 'Acheter, vendre, être prévenu, vous entraîner.'), eclaire: '.a-gestes', marge: 12, cote: ['droite', 'dessus'], humeur: 'montre', jeu: (o) => o.sauter('.a-gestes button') },
  { ecran: 'marches', t: 'Vos marchés', d: 'Chaque nom s’ouvre d’un toucher, et je vous l’explique.', eclaire: '.carte.liste', marge: 0, cote: ['droite', 'gauche', 'dessus'], humeur: 'montre', jeu: (o) => o.toucher('.liste .ligne-avec') },
  { ecran: 'marches', t: 'Ce qui fait bouger les prix', d: 'Je lis la presse, et je garde ce qui vous concerne.', eclaire: '.m-presse', marge: 0, cote: ['gauche', 'droite', 'dessous'], humeur: 'cherche' },
  { ecran: 'apprendre', t: 'Apprendre, pas à pas', d: 'Des leçons courtes, une étape après l’autre.', eclaire: '.route,.ap-table', marge: 6, cote: ['coin', 'dessous'], jeu: (o) => o.sauter('.route li button', 255) },
  { ecran: 'jouer', t: 'Et si l’on remontait le temps ?', d: 'De vrais prix d’avant. Vous achetez, vous vendez, sans risque.', eclaire: '.tr-dit,.ap-suite', marge: 10, cote: ['dessus', 'gauche', 'dessous'], humeur: 'montre', jeu: (o) => o.cascade('.tr-gestes .bouton') },
  { ecran: 'nord', t: 'Posez-moi vos questions', d: 'Sur les marchés comme sur le site. Je suis là pour ça.', eclaire: '.causer-e .demande', marge: 8, chez: true, cote: ['dessous', 'dessus', 'gauche'], humeur: 'parle', jeu: (o) => o.ecrire('.causer-e .demande input', [QUESTIONS[o.c.ici] || QUESTIONS.europe, 'Comment poser une alerte ?']), plus: 900 },
  { ecran: 'accueil', t: 'À vous de découvrir !', d: 'Une question ? N’hésitez pas, je suis juste là.', eclaire: '.a-nord .place-nord,.p-bas .place-nord', rond: true, chez: true, cote: ['gauche', 'dessus'], humeur: 'joie', fin: true },
];
const CHAPITRES = [...new Set(ARRETS.map((a, i) => (a.fin ? null : a.ecran)).filter(Boolean))]; // un trait par onglet
const partDe = (k, u) => { const a = ARRETS[k], l = ARRETS.map((x, i) => [x, i]).filter(([x]) => x.ecran === a.ecran && !x.fin); return a.fin ? [CHAPITRES.length, 0] : [CHAPITRES.indexOf(a.ecran), (l.findIndex(([, i]) => i === k) + u) / l.length]; };

// logis(p, r, cadre, L, H) : où se tient Nord dans la place que l'écran lui garde ; place() : cette place ; fini(exact) : la visite est finie, exact s'il est déjà chez lui
export function creerVisite({ ctx, racine, scene, veiller, tete, onglets, logis, place, fini }) {
  const d = document.createElement('dialog'); d.className = 'visite'; d.setAttribute('aria-label', 'Nord vous fait visiter le site');
  d.innerHTML = `<i class="v-lumiere" aria-hidden="true"><i></i></i><section class="v-carte"><p class="v-mot" aria-live="polite" aria-atomic="true"></p><div class="v-bas"><button type="button" class="v-passer">Passer</button><span class="v-rang" aria-hidden="true">${CHAPITRES.map(() => '<i></i>').join('')}</span><button type="button" class="v-avant" aria-label="Revenir">${icone('retour')}</button><button type="button" class="v-suite" aria-label="Suivant">${icone('fleche')}</button></div></section><div class="hote-3d v-hote"></div>`;
  racine.append(d); racine.classList.add('en-visite'); onglets.classList.add('sorti'); const lum = $('.v-lumiere', d), anneau = $('i', lum), carte = $('.v-carte', d), mot = $('.v-mot', d), rang = $$('.v-rang i', d), suite = $('.v-suite', d), avant = $('.v-avant', d), hote = $('.v-hote', d);
  let W = innerWidth, H = innerHeight, R = 40, k = 0, film = null, vite = 1, lit = false, presse = false, ecran = 'accueil', jeu = null, finie = false, partie = false, etroit = false;
  let vise = null, poste = null, vol = null, eclat = null, defile = null, cadre = null, socle = null, ouverte = false; const N = { x: 0, y: 0, R: 40, rz: 0, ry: 0, sur: 1 }, L = { x: 0, y: 0, w: 0, h: 0, r: 0 };
  const dans = (s) => $$(s.split(',').map((x) => `.ecran-bande:not(.part) ${x},.ecran-feuille:not(.part) ${x}`).join(), racine), dire = (h, sens = 1, duree) => ctx.humeur(h, sens, duree);

  /* ---------- les mesures ---------- */
  const mesurer = () => { W = hote.clientWidth || innerWidth; H = hote.clientHeight || innerHeight; etroit = W <= 820 && H > 500; R = etroit ? borne(H * .043, 26, 38) : borne(H * .064, 30, 54); };
  const zone = () => { const o = onglets.getBoundingClientRect(), t = tete.getBoundingClientRect(), haut = o.top < H / 2; return { haut, y0: t.bottom + 6, y1: haut ? H - 18 : o.top - 12, bord: etroit || H <= 500 ? 12 : 24 }; };
  // l'écran arrive encore : on le mesure comme s'il était en place, puis on le laisse finir
  function enPlace(f) { const l = racine.getAnimations({ subtree: true }).filter((x) => x.playState === 'running' && x.effect?.target && !d.contains(x.effect.target) && Number.isFinite(x.effect.getComputedTiming().endTime)), t = l.map((x) => x.currentTime); for (const x of l) x.currentTime = x.effect.getComputedTiming().endTime - .01; try { return f(); } finally { l.forEach((x, i) => { x.currentTime = t[i]; }); } }
  function boite(a) { // ce qui est éclairé, en pixels de la fenêtre
    const l = dans(a.eclaire).map((e) => e.getBoundingClientRect()).filter((r) => r.width > 2); if (!l.length) return null; const m = a.marge ?? 14; let g = Math.min(...l.map((r) => r.left)) - m, h = Math.min(...l.map((r) => r.top)) - m, D = Math.max(...l.map((r) => r.right)) + m, b = Math.max(...l.map((r) => r.bottom)) + m;
    if (a.rond) { const c = Math.min(D - g, (b - h) * 1.12) * .53, x = (g + D) / 2, y = b - m - c * .93; return { g: x - c, h: y - c, d: x + c, b: y + c, r: c }; } g = Math.max(g, 5); D = Math.min(D, W - 5); return { g, h, d: D, b, r: Math.min(parseFloat(getComputedStyle(dans(a.eclaire)[0]).borderRadius) + m || 26, (b - h) / 2, 40) };
  }
  // où poser la carte, et de combien faire défiler la page, pour que rien ne se couvre
  function cadrer(a) {
    mesurer(); const z = zone(), g = etroit ? 12 : 20, hN = a.chez ? 0 : R * 1.98; carte.style.width = Math.min(W - 2 * z.bord, etroit ? 460 : H <= 500 ? 290 : 384) + 'px'; const cw = carte.offsetWidth, ch = carte.offsetHeight, [r, max] = enPlace(() => [boite(a) || { g: W / 2, d: W / 2, h: H / 2, b: H / 2, r: 0 }, Math.max(0, $('.feuille-e', racine).getBoundingClientRect().bottom + scrollY - innerHeight)]), couche = H <= 500;
    const bas = etroit && !(a.chez && a.rond), plafond = z.y0, plancher = bas || a.cote[0] === 'dessous' ? z.y1 - ch - hN - g : z.y1; let dy = 0; if (r.b > plancher) dy = r.b - plancher; if (r.h - dy < plafond) dy = r.h - plafond; const manque = Math.ceil(scrollY + dy - max); racine.style.paddingBottom = manque > 1 ? manque + 'px' : ''; // une page trop courte s'allonge, le temps de la montrer
    dy = borne(scrollY + dy, 0, Math.max(max, scrollY + dy)) - scrollY; if (Math.abs(dy) < 2) dy = 0;
    const h = r.h - dy, b = Math.min(r.b - dy, bas && h < plancher - 60 ? plancher : z.y1), mx = (r.g + r.d) / 2, X = (x) => borne(x, z.bord, W - z.bord - cw), Y = (y) => borne(y, z.y0 + hN, z.y1 - ch);
    const ici = { droite: [r.d + g, Y((h + b) / 2 - ch / 2 + hN / 2)], gauche: [r.g - g - cw, Y((h + b) / 2 - ch / 2 + hN / 2)], dessous: [X(mx - cw / 2), b + g + hN], dessus: [X(mx - cw / 2), h - g - ch], coin: [X(r.d - cw - 8), Y(b - ch * .55)] };
    let choix = bas ? [X(W / 2 - cw / 2), z.y1 - ch] : null; if (!choix) { // la première place, dans l'ordre voulu, où la carte ne couvre rien ; sinon celle qui couvre le moins
      let mieux = 1e9; for (const [i, n] of (etroit ? ['dessus', 'dessous'] : [...(couche ? ['coin'] : []), ...a.cote, 'droite', 'gauche', 'dessous', 'dessus']).entries()) { const x = X(ici[n][0]), y = Y(ici[n][1]), couvre = Math.max(0, Math.min(x + cw, r.d) - Math.max(x, r.g)) * Math.max(0, Math.min(y + ch, b) - Math.max(y - hN, h)) / (cw * ch), v = n !== 'coin' ? couvre * 100 + i * 1.5 : a.cote.includes('coin') ? -1 : couvre * 100 - 25; if (v < mieux) { mieux = v; choix = [x, y]; } }
    }
    const [x, y] = choix.map(Math.round), pareil = cadre && ouverte && Math.abs(cadre.x - x) < 5 && Math.abs(cadre.y + cadre.ch - y - ch) < 5, vers = (r.g + r.d) / 2 < x + cw / 2 ? -1 : 1; if (dy) defile = { de: scrollY, a: scrollY + dy, t: 0, d: calme.matches ? 1 : 420 };
    // sur la carte, Nord se tient du côté de ce qu'il montre ; sur un téléphone, du côté opposé, pour tendre le bras vers l'intérieur
    // la lumière s'arrête au-dessus de sa tête, sauf s'il ne manque que quelques pixels
    cadre = { x, y, cw, ch, fond: !bas ? (z.haut ? H - 8 : z.y1 + 6) : r.b - dy > y - 8 ? plancher : y - 4, vers, pied: etroit ? (vers < 0 ? cw - R * 1.5 : R * 1.5) : vers < 0 ? R * 1.35 : cw - R * 1.35 }; return pareil;
  }

  /* ---------- la lumière, la page, Nord : chacun avance à chaque image ---------- */
  const eclairer = (f, duree = 560) => { eclat = { de: { ...L }, f, t: 0, d: calme.matches ? 1 : duree }; };
  const surCarte = () => ({ x: cadre.x + cadre.pied, y: cadre.y - R * .955 + 2, R, ry: 0 }), chezLui = () => { const p = place(), r = p && p.getBoundingClientRect(); if (!r || r.width < 3) return { x: W / 2, y: H + R * 2, R }; const c = logis(p, r, { left: 0, top: 0 }, W, H); return { x: (c.nord.x + 1) / 2 * W, y: (1 - c.nord.y) / 2 * H, R: c.nord.h * H / 2, ry: c.nord.ry || 0, sur: c.sur, socle: c.sur ? c.socle : null }; };
  const sauterVers = (f, duree = 520, haut = 1, o = {}) => { poste = f; vol = calme.matches ? null : { de: { ...N }, t: 0, d: duree, haut, tour: 0, ...o }; if (o.humeur && !calme.matches) dire(o.humeur, o.sens || 1); };
  function avancerNord(ms) {
    const v = poste(), sur = v.sur || 0; if (!vol) { Object.assign(N, { x: v.x, y: v.y, R: v.R, ry: v.ry || 0, rz: 0, sur }); return v; } vol.t += ms; const u = borne(vol.t / vol.d), a = vol.de;
    N.x = mele(a.x, v.x, u); N.R = mele(a.R, v.R, doux(u)); N.y = mele(a.y, v.y, u) - Math.sin(PI * u) * vol.haut * Math.max(R, 30) * 1.1; N.rz = a.rz * (1 - u) + vol.tour * 2 * PI * doux(u); N.ry = mele(a.ry, v.ry || 0, u); N.sur = a.sur > sur ? mele(a.sur, sur, doux(borne(u / .62))) : mele(a.sur, sur, doux(borne((u - .3) / .7))); if (u >= 1) { N.rz = 0; vol = null; } return v;
  }
  function image(temps, dt) {
    if (partie) return; const ms = Math.min(dt, .1) * 1000; W = hote.clientWidth || innerWidth; H = hote.clientHeight || innerHeight; scene.taille(W, H);
    if (film) { const r = film.next(ms * vite); if (r.done) film = null; if (partie) return; }
    if (defile) { defile.t += ms; const u = borne(defile.t / defile.d); scrollTo({ top: mele(defile.de, defile.a, doux(u)), behavior: 'instant' }); if (u >= 1) defile = null; }
    if (eclat) { eclat.t += ms * vite; const u = lent(borne(eclat.t / eclat.d)), c = eclat.f(); if (c) for (const n in L) L[n] = mele(eclat.de[n], c[n], u); lum.style.cssText = `transform:translate(${L.x.toFixed(1)}px,${L.y.toFixed(1)}px);width:${L.w.toFixed(1)}px;height:${L.h.toFixed(1)}px;border-radius:${L.r.toFixed(1)}px`; }
    const p = avancerNord(ms * vite), px = { x: N.x / W * 2 - 1, y: 1 - N.y / H * 2, h: N.R * 2 / H };
    // son petit monde monte sous lui quand il rentre, et redescend dès qu'il le quitte
    if (p.socle) { const y = socle ? socle.y : -1.8; socle = { ...p.socle, y: vol ? mele(y, p.socle.y, 1 - Math.exp(-dt * 11)) : calme.matches ? p.socle.y : mele(y, p.socle.y, 1 - Math.exp(-dt * 24)) }; } else if (socle) socle = { ...socle, y: N.sur > .35 ? socle.y : mele(socle.y, -1.95, 1 - Math.exp(-dt * 6)) };
    const loin = { x: 0, y: -1.8, z: 3, rx: .24, ry: 0, rz: 0, h: .3 }; scene.image(dt, temps / 1000, { nord: { z: 3, rx: .03, ry: N.ry, rz: N.rz, ...px }, socle: { ...loin, ...(socle || {}) }, sur: N.sur }, { calme: calme.matches, vise: vise ? vise() : [L.x + L.w / 2, L.y + L.h / 2], vif: 90 }); veiller(temps, hote);
  }

  /* ---------- la carte ---------- */
  const lu = (x) => (typeof x === 'function' ? x(ctx.c) : x), texte = (a) => `<b>${esc(lu(a.t))}</b> <span>${lu(a.d)}</span>`, longueur = (a) => lu(a.t).length + lu(a.d).length;
  const remplir = (a) => { poser(mot, texte(a)); carte.classList.toggle('v-fin', !!a.fin); if (!k) { if (document.activeElement === avant) suite.focus({ preventScroll: true }); if (tient === avant) tient = suite; } avant.hidden = !k; suite.setAttribute('aria-label', a.fin ? 'Terminer la visite' : 'Suivant'); suite.innerHTML = a.fin ? `<span>${typo('C’est parti')}</span>` : icone('fleche'); };
  const placer = () => { carte.style.transform = ''; carte.style.left = cadre.x + 'px'; carte.style.top = cadre.y + 'px'; };
  let tient = suite; const garder = () => { if (carte.contains(document.activeElement)) tient = document.activeElement; };
  function deplier() { ouverte = true; carte.classList.add('la'); (carte.classList.contains('v-fin') ? suite : tient).focus({ preventScroll: true }); if (calme.matches) return; carte.style.transformOrigin = `${cadre.pied}px 0`; carte.animate([{ transform: 'scale(.22,.05)', opacity: .4 }, { transform: 'scale(1.015,1.04)', opacity: 1, offset: .62 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.25,.9,.3,1)' }); [...mot.children, $('.v-bas', carte)].forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(9px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 130 + i * 70, easing: 'ease-out', fill: 'backwards' })); }
  function replier() { if (!ouverte) return; garder(); ouverte = false; if (calme.matches) { carte.classList.remove('la'); return; } carte.style.transformOrigin = `${cadre ? cadre.pied : 0}px 0`; carte.animate([{ transform: 'none', opacity: 1 }, { transform: 'scale(.3,.04)', opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished.then((x) => { if (!ouverte) carte.classList.remove('la'); x.cancel(); }, () => {}); }
  const avancement = () => { const [i, p] = partDe(k, 1); rang.forEach((x, j) => x.style.setProperty('--p', (j < i ? 1 : j === i ? p : 0).toFixed(3))); };
  // la flèche se rappelle à vous, sans bruit
  const rappeler = () => { if (!calme.matches && !finie) suite.animate([{ transform: 'none' }, { transform: 'translateX(5px) scale(1.09)', offset: .3 }, { transform: 'none', offset: .55 }, { transform: 'translateX(3px) scale(1.04)', offset: .75 }, { transform: 'none' }], { duration: 900, easing: 'ease-in-out' }); };
  const battre = () => { if (!calme.matches) anneau.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none', offset: .3 }, { opacity: .85, offset: .7 }, { opacity: .55 }], { duration: 700, fill: 'forwards', easing: 'ease-out' }); };
  const plier = (e, fort = 1) => { if (!calme.matches) e.animate([{ transform: 'none' }, { transform: `translateY(${3 * fort}px) scale(1.03,.93)`, offset: .28 }, { transform: `translateY(${-2 * fort}px) scale(.99,1.03)`, offset: .62 }, { transform: 'none' }], { duration: 340, easing: 'ease-out' }); };
  function onde(x, y) { if (calme.matches) return; const o = document.createElement('i'); o.className = 'v-onde'; o.style.left = x + 'px'; o.style.top = y + 'px'; d.append(o); o.animate([{ transform: 'scale(.2)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }], { duration: 560, easing: 'ease-out' }).finished.then(() => o.remove(), () => o.remove()); }

  /* ---------- ce qu'il fait pendant qu'on lit ---------- */
  function* attendre(ms) { let t = 0; while (t < ms) t += yield; }
  const vus = (s) => dans(s).filter((e) => { const r = e.getBoundingClientRect(); return r.width > 2 && r.top > zone().y0 - 6 && r.bottom < cadre.fond + 8; });
  const outils = {
    get c() { return ctx.c; }, dans,
    // il saute sur chaque chose, qui plie sous ses pieds
    *sauter(s, pas = 330) { yield* attendre(420); const l = vus(s).map((x) => (etroit && x.querySelector('i')) || x); for (const e of l) { sauterVers(() => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top - R * .9, R: R * .92, ry: 0 }; }, pas, .95, { humeur: 'glisse' }); vise = () => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.bottom + 40]; }; yield* attendre(pas + 30); plier(e); } vise = null; yield* attendre(120); if (l.length) { sauterVers(surCarte, 460, 1.3, { humeur: 'tombe' }); yield* attendre(460); plier(carte, .7); } dire('fier', 1, 1.4); },
    // un doigt touche une ligne, puis une autre
    *toucher(s) { yield* attendre(620); for (const e of vus(s).slice(0, 3)) { const r = e.getBoundingClientRect(); onde(r.left + r.width * .3, r.top + r.height / 2); plier(e, .5); e.classList.add('v-touche'); vise = () => { const q = e.getBoundingClientRect(); return [q.left + q.width * .3, q.top + q.height / 2]; }; yield* attendre(640); e.classList.remove('v-touche'); } vise = null; },
    *cascade(s) { yield* attendre(480); for (const e of vus(s)) { plier(e, .8); vise = () => { const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }; yield* attendre(330); } vise = null; },
    // deux questions s'écrivent toutes seules : une sur les marchés, une sur le site
    *ecrire(s, l) { const e = dans(s)[0]; if (!e) return; const avant = e.dataset.avant ||= e.placeholder; try { yield* attendre(500); for (const q of l) { for (let i = 1; i <= q.length; i++) { e.placeholder = q.slice(0, i); yield* attendre(38); } yield* attendre(760); } } finally { e.placeholder = avant; } },
  };

  /* ---------- le film ---------- */
  const eclaireDe = (a) => () => { const r = boite(a); if (!r) return a.rond ? { x: -W, y: -H, w: 3 * W, h: 3 * H, r: 0 } : null; /* sans place à lui, toute la page est éclairée */ const b = Math.min(r.b, a.rond ? 1e9 : Math.max(cadre.fond, r.h + 60)); return { x: r.g, y: r.h, w: r.d - r.g, h: b - r.h, r: r.r }; };
  // il va toucher l'onglet : par-dessous s'il est en haut de l'écran, à pieds joints s'il est en bas
  function* ouvrir(a) {
    const b = $(`[data-vers="${a.ecran}"]`, onglets), h = zone().haut, au = () => { const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: h ? r.bottom + R * .98 : r.top - R * .9, R: R * .94, ry: 0 }; }; replier(); vise = () => { const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top]; };
    eclairer(() => { const r = b.getBoundingClientRect(); return { x: r.left - 5, y: r.top - 5, w: r.width + 10, h: r.height + 10, r: Math.min(30, r.height / 2 + 5) }; }, 380); if (!calme.matches) { yield* attendre(70); sauterVers(au, h ? 420 : 400, h ? .35 : 1.5, { humeur: 'glisse' }); yield* attendre(h ? 420 : 400); const r = b.getBoundingClientRect(); onde(r.left + r.width / 2, h ? r.bottom - 4 : r.top + 6); if (h) b.animate([{ transform: 'none' }, { transform: 'translateY(-8px) scale(1.05)', offset: .3 }, { transform: 'translateY(2px)', offset: .7 }, { transform: 'none' }], { duration: 380, easing: 'ease-out' }); else plier(b, 1.6); }
    ecran = a.ecran; vise = null; ctx.aller(a.ecran, { remplace: true }); yield* attendre(calme.matches ? 0 : 110);
  }
  const cesser = () => { if (jeu) jeu.return?.(); jeu = null; vise = null; };
  function* arriver(a) {
    const premier = !cadre, deplace = ecran !== a.ecran; if (deplace) yield* ouvrir(a); remplir(a); const pareil = cadrer(a); a.debut?.(outils); avancement(); eclairer(eclaireDe(a), deplace ? 620 : 480); const cible = a.chez ? chezLui : surCarte, long = Math.hypot(cible().x - N.x, cible().y - N.y) / R;
    if (!premier && !calme.matches) { if (!pareil) { if (ouverte) replier(); const D = borne(280 + long * 31, 390, 700); sauterVers(cible, D, a.chez ? .9 : borne(long * .16, .8, 1.9), { tour: !a.chez && long > 5 ? (cible().x < N.x ? 1 : -1) : 0, humeur: a.chez ? 'glisse' : 'tombe' }); yield* attendre(Math.max(D - 40, 200)); } else { sauterVers(cible, 340, .8, { humeur: 'glisse' }); [...mot.children].forEach((x, i) => x.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 280, delay: i * 60, easing: 'ease-out', fill: 'backwards' })); yield* attendre(300); } }
    else sauterVers(cible, 1, 0); placer(); if (!ouverte) deplier(); battre(); if (!a.chez) plier(carte, .7); dire(a.humeur || 'parle', a.chez ? 1 : cadre.vers, /^(montre|parle|cherche)$/.test(a.humeur || 'parle') ? 30 : undefined);
  }
  function* jouer(depuis) {
    for (k = depuis; k < ARRETS.length; k++) {
      const a = ARRETS[k]; lit = false; vite = 1; presse = false; jeu = null; ctx.tenir(); yield* arriver(a); lit = true; vite = 1; presse = false; let t = 0, appel = 1400 + longueur(a) * 45 + (a.plus || 0); jeu = a.jeu && !calme.matches ? a.jeu(outils) : null; if (jeu) jeu.next(0);
      while (!presse) { const ms = yield; t += ms; if (jeu && jeu.next(ms).done) jeu = null; if (t > appel) { appel = t + 4200; rappeler(); } } cesser();
    }
    k = ARRETS.length - 1; yield* ouvrirTout(); clore(true);
  }
  const remonter = () => { if (scrollY > 0) defile = { de: scrollY, a: 0, t: 0, d: calme.matches ? 1 : 460 }; }; // et l'on repart du haut de la page
  function* ouvrirTout() { lit = false; replier(); remonter(); anneau.getAnimations().forEach((x) => x.cancel()); if (calme.matches) { while (defile) yield; return; } const c = { x: L.x + L.w / 2, y: L.y + L.h / 2 }, r = Math.hypot(Math.max(c.x, W - c.x), Math.max(c.y, H - c.y)) + 30; eclairer(() => ({ x: c.x - r, y: c.y - r, w: r * 2, h: r * 2, r }), 620); d.classList.add('part'); yield* attendre(460); while (defile) yield; }

  /* ---------- ce que l'on peut faire ---------- */
  const suivant = () => { if (finie) return; if (lit) presse = true; else vite = 2.6; }, precedent = () => { if (finie || !k) return; const n = Math.max(0, lit ? k - 1 : k); cesser(); film = jouer(n); };
  function arreter() { // « Passer » : la lumière s'ouvre, Nord plonge et ressort chez lui
    if (finie) return; finie = true; cesser(); const chezSoi = ecran === 'accueil' && ARRETS[k].chez && !vol; if (!chezSoi) defile = null; film = (function* () { replier(); d.classList.add('part'); if (ecran !== 'accueil') ctx.aller('accueil', { remplace: true }); else remonter(); if (!calme.matches) { if (!chezSoi) sauterVers(() => ({ x: N.x, y: H + R * 3, R }), 420, 1.4, { humeur: 'tombe' }); yield* attendre(defile ? 480 : chezSoi ? 260 : 420); } clore(chezSoi); })();
  }
  function clore(exact) { if (partie) return; cesser(); partie = finie = true; racine.style.paddingBottom = ''; defile = null; if (scrollY > 0 && (!exact || calme.matches)) scrollTo({ top: 0, behavior: 'instant' }); removeEventListener('resize', recadrer); d.close(); d.remove(); racine.classList.remove('en-visite'); onglets.classList.remove('sorti'); for (const e of $$('.v-touche', racine)) e.classList.remove('v-touche'); fini(exact); }
  const recadrer = () => { if (partie || finie || !cadre) return; cadrer(ARRETS[k]); placer(); vol = null; };
  d.addEventListener('click', (e) => { if (e.target.closest('.v-passer')) { arreter(); return; } if (e.target.closest('.v-suite')) { suivant(); return; } if (e.target.closest('.v-avant')) { precedent(); return; } if (!e.target.closest('.v-carte,#autour')) rappeler(); }); // toucher la page ne fait rien partir : la flèche dit où toucher
  d.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight') suivant(); else if (e.key === 'ArrowLeft') precedent(); else if (/^(Arrow(Up|Down)|Page(Up|Down)|Home|End)$/.test(e.key)) { e.preventDefault(); return; } else if (e.key === 'Escape') return; else if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('button')) { e.preventDefault(); suivant(); } }); d.addEventListener('cancel', (e) => { e.preventDefault(); arreter(); });
  d.addEventListener('close', () => clore(false));
  for (const n of ['wheel', 'touchmove']) d.addEventListener(n, (e) => e.preventDefault(), { passive: false }); addEventListener('resize', recadrer);

  /* ---------- on commence : la lumière se resserre sur lui ---------- */
  mesurer(); d.showModal(); hote.append(scene.toile); scene.montrer({ nord: true, socle: true }); poste = chezLui; const v = chezLui(), g = Math.hypot(W, H) * 1.25; Object.assign(N, { x: v.x, y: v.y, R: v.R, sur: v.sur || 0 }); socle = v.socle; Object.assign(L, { x: v.x - g, y: v.y - g, w: 2 * g, h: 2 * g, r: g }); scene.taille(W, H);
  scene.poser({ nord: { x: v.x / W * 2 - 1, y: 1 - v.y / H * 2, z: 3, rx: .03, ry: v.ry || 0, rz: 0, h: v.R * 2 / H }, socle: { x: 0, y: -1.8, z: 3, rx: .24, ry: 0, rz: 0, h: .3, ...(socle || {}) }, sur: v.sur || 0 }); film = jouer(0);
  return { image, arreter, jeter: () => clore(false), toucher() { if (!finie) dire('chatouille', 1, 1.3); }, get etat() { return { k, lit, ecran, ouverte, cadre: cadre && { ...cadre }, N: { ...N }, L: { ...L }, vol: !!vol, finie }; } };
}
