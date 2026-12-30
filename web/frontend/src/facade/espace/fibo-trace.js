// Fibonacci sur le graphique : le dessin, les poignées que l'on tire, et la carte où Nord lit les niveaux. Chargé au premier toucher du bouton, jamais avant.
import { $, $$, borne, calme, centrer, poser, typo, esc } from './commun.js';
import { icone } from '../cases.js';
import { pct } from './compte.js';
import { bords } from './doigts.js';
import { OUTILS, SUR, marques, niveaux, lireFibo, mouvement, dernier, avecRecul, recaler, voisin, tirer, monteDe } from './fibo.js';

const f1 = (v) => (Math.round(v * 10) / 10).toString(), PREMIERS = [.618, .382, .5, 1, 0, .236, .786, 1.618, 2.618], rang = (r) => PREMIERS.indexOf(r); // quand deux noms se gênent, le plus utile reste
const ZONES = [[0, .382, 'fz-peu', 'court'], [.382, .618, 'fz-moitie', 'moyen'], [.618, 1, 'fz-fond', 'profond']]; // de ce que le prix a rendu : peu, la moitié, presque tout
// un segment, coupé aux bords des bougies ; rend aussi l'endroit où il sort, pour y écrire son nom
function couper(x0, y0, x1, y1, L, H) {
  let a = 0, b = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, q] of [[-dx, x0], [dx, L - x0], [-dy, y0], [dy, H - y0]]) { if (!p) { if (q < 0) return null; continue; } if (p < 0) a = Math.max(a, q / p); else b = Math.min(b, q / p); }
  return a < b ? { d: `M${f1(x0 + a * dx)} ${f1(y0 + a * dy)}L${f1(x0 + b * dx)} ${f1(y0 + b * dy)}`, x: x0 + b * dx, y: y0 + b * dy } : null;
}

/** o : { cadre, boite, sur : 'plage' ou 'moment', plie : la carte attend, en une ligne (au téléphone), g() : le graphique, S() : la série, unite() : la taille des bougies, fenetre(), prix(), atr(), reperes(), fmt, jour(i), alerter(v), montrer(i, j), refaire(), garder(outil, sur), finir(), ouvrir() : la carte vient de s'ouvrir, deplier() : tous les niveaux aussi }
 *  Rend { calque : ce que le graphique dessine, choisir(outil), suivre() : la série a changé, dire(), fermer() }. */
export function poserFibo(o) {
  let outil = 'r', sur = SUR[o.sur] ? o.sur : 'plage', M = null, unite = null, main = false, neuf = true, tenu = null, gros = 1; const fil = new AbortController(), E = { signal: fil.signal, capture: true };
  // la plage affichée, sans ses deux premières bougies : un bout posé sur le bord ne se verrait qu'à moitié
  const chercher = () => { if (sur === 'moment') return dernier(o.S(), outil); const { de, a } = o.fenetre(); return mouvement(o.S(), Math.ceil(de) + (de > 0 ? 2 : 0), a, outil); }, poserIci = () => { M = chercher(); main = false; neuf = true; };
  // la série a une bougie de plus, ou une autre taille : ce que l'on a placé à la main reste à sa date, le reste se repose tout seul
  const suivre = () => { const b = o.unite(); if (main && M) { M = recaler(o.S(), M); if (!M) poserIci(); } else poserIci(); if (b !== unite) arreter(); unite = b; };

  /* ---------- d'un mouvement à l'autre : les bouts et les niveaux glissent jusqu'à leur place ---------- */
  let course = 0, V = null; const arreter = () => { cancelAnimationFrame(course); course = 0; V = null; }, pareil = (x, y) => x === y || !!(x && y && ['A', 'B', 'C'].every((k) => x[k]?.i === y[k]?.i && x[k]?.v === y[k]?.v));
  function vers(N) {
    arreter(); const D = M; M = N; neuf = true; if (!D || !N || calme.matches || outil === 't' || (outil === 'x' && !(D.C && N.C))) { o.g().bouger({}); return; }
    const t0 = performance.now(), mi = (p, q, k) => ({ i: p.i + (q.i - p.i) * k, v: p.v + (q.v - p.v) * k }); (function pas(t) { const u = borne((t - t0) / 340, 0, 1), k = 1 - (1 - u) ** 3; V = u < 1 ? { A: mi(D.A, N.A, k), B: mi(D.B, N.B, k), C: N.C && D.C ? mi(D.C, N.C, k) : N.C } : null; if (V) course = requestAnimationFrame(pas); o.g().bouger({}); })(t0);
  }
  // on a fait glisser ou zoomé : la plage n'est plus la même, le mouvement non plus. On attend que le graphique soit posé
  let vue = '', pause = 0; const veiller = () => { const { de, a } = o.fenetre(), k = `${Math.ceil(de)} ${Math.ceil(a)}`; if (k === vue) return; vue = k; clearTimeout(pause); if (sur === 'plage' && !main) pause = setTimeout(reposer, 240); };
  function reposer() { if (fil.signal.aborted || main || tenu || sur !== 'plage') return; const N = chercher(); if (pareil(N, M)) return; if (outil === 'x') { arreter(); o.refaire(); } else vers(N); dire(); }

  /* ---------- le dessin ---------- */
  const calque = {
    // les prix que l'échelle de droite doit laisser voir, et ceux qui doivent tenir dans la hauteur
    prix: () => (M && outil !== 't' && outil !== 'e' ? niveaux(outil, V || M).map((n) => n.v) : []), voir: () => (M?.C && outil === 'x' ? niveaux('x', M).slice(0, 2).map((n) => n.v) : []), droite: () => (M && (outil === 'r' || outil === 'x') ? 60 * gros : 0),
    dessiner(plan, noms, { X, Y, L, HP, fin, prix, ecrits = [] }) {
      veiller(); if (!M || (outil === 'x' && !M.C)) { plan.innerHTML = noms.innerHTML = ''; neuf = true; return; }
      const D = V || M, S = o.S(), N = outil === 't' ? marques(S, M).map((m) => ({ ...m, nom: String(m.n) })) : niveaux(outil, D, S.n - 1), monte = monteDe(M), lesBouts = outil === 'x' ? ['A', 'B', 'C'] : outil === 't' ? ['A'] : ['A', 'B'], enHaut = (k) => (k === 'B' ? monte : !monte);
      if (neuf) {
        plan.innerHTML = `${ZONES.map(([, , k]) => `<rect class="fb-zone ${k}"/>`).join('')}<path class="fb-fin"/><path class="fb-fort"/><path class="fb-elan"/>`; const garde = tenu && $(`[data-bout="${tenu.bout}"]`, noms);
        if (!garde) noms.innerHTML = `<g>${N.map(() => '<text class="fb-nom"/><text class="fb-prix"/>').join('')}</g>${lesBouts.map((k) => `<g class="fb-prise" data-bout="${k}"><circle class="fb-vise" r="24"/><circle class="fb-rond" r="9"/><circle class="fb-coeur" r="3"/><text class="fb-mot"/></g>`).join('')}`; neuf = false; gros = parseFloat(getComputedStyle($('.fb-mot', noms)).fontSize) / 14 || 1; // la taille du texte choisie
      }
      const zones = $$('.fb-zone', plan), [minces, forts, elan] = $$('path', plan), T = noms.firstElementChild.children, xA = X(D.A.i), ecrire = (t, x, y, mot) => { t.style.display = mot ? '' : 'none'; if (!mot) return; t.setAttribute('x', f1(x)); t.setAttribute('y', f1(y)); const m = typo(mot); if (t.textContent !== m) t.textContent = m; };
      // chaque nom écrit devient un mur pour les suivants : ceux de la position d'abord, puis nos niveaux, puis nos bouts
      const boite = (x, y, w) => ({ g: x, d: x + w, h: y - 12 * gros, b: y + 3 * gros }), murs = ecrits.map((e) => boite(e.x, e.y, e.w)), heurte = (b) => murs.some((q) => q.g < b.d + 5 && b.g < q.d + 5 && q.h < b.b + 2 && b.h < q.b + 2), aDroite = (mot, x, y) => boite(x - mot.length * 8 * gros, y, mot.length * 8 * gros);
      let m = '', f = ''; for (const z of zones) z.style.display = 'none'; const pris = [], prisP = [Y(prix)], libre = (l, y, d) => !l.some((v) => Math.abs(v - y) < d), ordre = N.map((n, k) => [n, k]).sort((p, q) => rang(p[0].r) - rang(q[0].r));
      // les nombres tiennent sur une rangée, tout en haut ; un nom y est déjà (un objectif trop loin pour l'échelle) : ils passent dessous
      if (outil === 't') { let dernierX = Infinity, yN = 15; while (yN < HP / 2 && heurte(boite(0, yN, L))) yN += 19 * gros; for (let k = N.length - 1; k >= 0; k--) { const x = X(N[k].i), la = x > 2 && x < L - 2, d = `M${f1(x)} ${f1(yN + 7)}V${f1(HP)}`, w = N[k].nom.length * 8 * gros; if (la && N[k].touche) f += d; else if (la) m += d; const ecrit = la && dernierX - x >= 24 && !heurte(boite(x - w / 2, yN, w)); if (ecrit) dernierX = x; ecrire(T[k * 2], x, yN, ecrit ? N[k].nom : ''); T[k * 2].setAttribute('text-anchor', 'middle'); ecrire(T[k * 2 + 1], 0, 0, ''); } }
      else if (outil === 'e') { const loin = fin, d = D.B.v - D.A.v; for (const [n, k] of ordre) { const v = D.A.v + d * (1 - n.r) * (loin - D.A.i) / (D.B.i - D.A.i), s = couper(xA, Y(D.A.v), X(loin), Y(v), L, HP); if (s) f += s.d; const dehors = s && s.x < L - 1, y = s && (dehors ? (s.y < HP / 2 ? 16 : HP - 8) : Math.max(16, Math.min(HP - 6, s.y - 7))), x = s && (dehors ? s.x - 10 : L - 6), b = s && [0, -18 * gros, 18 * gros].map((d) => y + d).find((q) => q > 14 * gros && q < HP - 2 && !heurte(aDroite(n.nom, x, q))), ok = b !== undefined && b !== null; if (ok) murs.push(aDroite(n.nom, x, b)); ecrire(T[k * 2], x || 0, b || 0, ok ? n.nom : ''); ecrire(T[k * 2 + 1], 0, 0, ''); } }
      else {
        // du premier bout jusqu'au bord droit : les niveaux traversent tout le mouvement, et la suite
        const x = borne(xA, 0, L), aY = (r) => borne(Y(D.B.v - (D.B.v - D.A.v) * r), 0, HP);
        if (outil === 'r') ZONES.forEach(([p, q], k) => { const y0 = Math.min(aY(p), aY(q)), y1 = Math.max(aY(p), aY(q)), z = zones[k]; if (y1 - y0 < 1 || x >= L) return; z.style.display = ''; z.setAttribute('x', f1(x)); z.setAttribute('width', f1(L - x)); z.setAttribute('y', f1(y0)); z.setAttribute('height', f1(y1 - y0)); });
        for (const [n, k] of ordre) {
          const y = Y(n.v), la = y > 2 && y < HP - 2; if (la) { const s = `M${f1(x)} ${f1(y)}H${f1(L)}`; if (outil === 'x' || (n.r >= .38 && n.r <= .62)) f += s; else m += s; }
          const h = (y < 20 * gros ? [y + 17 * gros] : [y - 5, y + 17 * gros]).find((q) => q < HP - 2 && libre(pris, q, 16 * gros) && !heurte(aDroite(n.nom, L - 6, q))), ok = la && h !== undefined, okP = la && libre(prisP, y, 19 * gros); if (ok) { pris.push(h); murs.push(aDroite(n.nom, L - 6, h)); } if (okP) prisP.push(y); ecrire(T[k * 2], L - 6, h || 0, ok ? n.nom : ''); ecrire(T[k * 2 + 1], L + 8, y + 4.8, okP ? o.chiffre(n.v) : '');
        }
      }
      minces.setAttribute('d', m); forts.setAttribute('d', f); const l = [D.A, D.B, ...(outil === 'x' ? [D.C] : [])]; elan.setAttribute('d', outil === 't' ? '' : l.slice(1).map((p, k) => couper(X(l[k].i), Y(l[k].v), X(p.i), Y(p.v), L, HP)?.d || '').join(''));
      // les bouts, et leur nom : creux ou sommet, avec sa date. Au-dessus d'un sommet, au-dessous d'un creux ; à côté si la place est prise, un cran plus loin ensuite. Sinon il se tait : la carte, dessous, dit les deux dates
      for (const g of $$('.fb-prise', noms)) {
        const k = g.dataset.bout, p = D[k], x = X(p.i), y = Y(p.v), la = x > -3 && x < L + 3 && y > -3 && y < HP + 3; g.style.display = la ? '' : 'none'; if (!la) continue; g.setAttribute('transform', `translate(${f1(x)} ${f1(y)})`);
        const t = g.lastElementChild, haut = enHaut(k), mot = typo(`${haut ? 'Sommet' : 'Creux'}, ${o.jour(M[k].i)}`), w = mot.length * 7.6 * gros, dy = haut ? -16 : 15 + 12 * gros, cran = (haut ? -18 : 18) * gros, dansLesBords = (q) => borne(q, 4, Math.max(4, L - 4 - w)); let place = null;
        for (const my of [y + dy, y + dy + cran, y + dy + 2 * cran]) for (const mx of [x - w / 2, x - w * .8, x - w * .2, x - w - 4, x + 4, x - w - 40, x + 40].map(dansLesBords)) if (!place && my > 11 * gros && my < HP - 2 && !heurte(boite(mx, my, w))) place = [mx, my];
        t.style.display = place ? '' : 'none'; if (place) { murs.push(boite(...place, w)); t.setAttribute('x', f1(place[0] - x)); t.setAttribute('y', f1(place[1] - y)); if (t.textContent !== mot) t.textContent = mot; }
      }
    },
  };

  /* ---------- la carte : l'outil, le mouvement que l'on mesure, la lecture en deux phrases. Le reste s'ouvre d'un toucher : la suite, chaque niveau, les deux bouts, ce que ça vaut.
     Quand Fibonacci suit la personne d'un actif à l'autre, elle attend en une ligne au téléphone : les bougies d'abord ---------- */
  const pas = (k) => `<div class="fb-bout" role="group" data-fb-de="${k}"><span></span><button type="button" data-fb-pas="${k}-">${icone('retour')}</button><b data-fb-ici="${k}"></b><button type="button" data-fb-pas="${k}+">${icone('retour')}</button></div>`;
  o.boite.classList.toggle('plie', !!o.plie); poser(o.boite, `<button type="button" class="fb-ouvrir" data-fb-ouvrir aria-expanded="false" aria-controls="${o.boite.id}"><span></span>${icone('bas')}</button><div class="fb-haut"><div class="fb-outils" role="group" aria-label="Outil de Fibonacci">${Object.entries(OUTILS).map(([k, t]) => `<button type="button" data-fb-outil="${k}">${t}</button>`).join('')}</div><button type="button" class="rond-clair" data-fb-fin aria-label="Retirer Fibonacci">${icone('croix')}</button></div><div class="fb-sur" role="group" aria-label="Le mouvement à mesurer">${Object.entries(SUR).map(([k, t]) => `<button type="button" data-fb-sur="${k}">${t}</button>`).join('')}</div><div class="fb-dit" aria-live="polite"></div><button type="button" class="fb-plus" data-fb-plus aria-expanded="false" aria-controls="fb-reste"><span></span>${icone('bas')}</button><div class="fb-reste" id="fb-reste" hidden><p class="fb-suite"></p><div class="fb-tous"></div><div class="fb-bouts">${pas('A')}${pas('B')}<p>Les deux points se tirent aussi sur le graphique.</p></div><p class="fb-limite"></p></div>`); o.boite.hidden = false; const rangee = $('.fb-outils', o.boite); bords(rangee, fil.signal);
  const lire = () => lireFibo({ outil, S: o.S(), M, prix: o.prix(), atr: o.atr(), reperes: o.reperes(), fmt: o.fmt, jour: o.jour });
  // les trois couleurs du graphique ; celle où est le prix ressort, dès qu'il y a un recul à mesurer
  const cles = () => { const r = (M.B.v - o.prix()) / (M.B.v - M.A.v); return `<ul class="fb-cles" aria-label="Les couleurs du graphique">${ZONES.map(([p, q, k, nom], i) => `<li class="${k}${r >= .05 && r > p && r <= q ? ' ici' : ''}">${i ? nom[0].toUpperCase() + nom.slice(1) : `${monteDe(M) ? 'Recul' : 'Rebond'} ${nom}`}</li>`).join('')}</ul>`; };
  // chaque niveau, du plus haut au plus bas, et le prix à sa place entre eux
  const liste = (l) => { const p = o.prix(), k = l.filter((n) => n.v > p).length, h = l.map((n) => `<li><b>${esc(n.nom)}</b><strong>${o.fmt(n.v)}</strong><small>${pct(n.ecart, 1)}${n.avec ? `, avec ${esc(n.avec)}` : ''}</small><button type="button" class="rond-clair" data-fb-alerte="${n.v}" aria-label="Créer une alerte à ${esc(o.fmt(n.v))}">${icone('cloche')}</button></li>`); h.splice(k, 0, `<li class="ici"><b>Prix</b><strong>${o.fmt(p)}</strong></li>`); return `<ul class="fb-niveaux">${h.join('')}</ul>`; };
  function dire() {
    const S = o.S(), zone = $('.fb-dit', o.boite), fin = $('.fb-limite', o.boite); for (const x of $$('[data-fb-outil]', o.boite)) x.setAttribute('aria-pressed', x.dataset.fbOutil === outil); for (const x of $$('[data-fb-sur]', o.boite)) x.setAttribute('aria-pressed', !main && x.dataset.fbSur === sur);
    const plus = $('.fb-plus', o.boite), reste = $('.fb-reste', o.boite); plus.hidden = !M; reste.hidden = !M || plus.getAttribute('aria-expanded') !== 'true';
    const ouvre = $('.fb-ouvrir', o.boite).firstElementChild, titrer = (t) => poser(ouvre, t); if (!M) titrer(outil === 'x' ? 'Pas de recul à prolonger' : 'Pas de mouvement à mesurer');
    if (!M) { poser(zone, outil === 'x' ? `<h2>Pas de recul à prolonger</h2><p>L’extension part d’un mouvement, puis d’un recul qui tient. ${sur === 'plage' ? 'Il n’y en a pas dans ce que vous voyez : éloignez le graphique, ou prenez le dernier mouvement.' : 'Il n’y en a pas en ce moment.'}</p>` : '<h2>Pas de mouvement à mesurer</h2><p>Il faut plus de bougies à l’écran. Éloignez le graphique : l’outil se reposera tout seul.</p>'); return; }
    const l = lire(), suite = $('.fb-suite', o.boite), monte = monteDe(M); for (const x of $$('.fb-bout', o.boite)) { const q = x.dataset.fbDe, nom = (q === 'B') === monte ? 'Sommet' : 'Creux', [avant, apres] = $$('button', x); x.hidden = q === 'B' && outil === 't'; $('span', x).textContent = nom; x.setAttribute('aria-label', `${nom} du mouvement`); avant.setAttribute('aria-label', typo(`${nom} : celui d’avant`)); apres.setAttribute('aria-label', typo(`${nom} : celui d’après`)); }
    const titre = `${esc(l.titre)}${l.amp === undefined ? '' : ` <span class="${l.amp > 0 ? 'plus' : 'moins'}">${pct(l.amp, 1)}</span>`}`; titrer(titre); poser(zone, `<h2>${titre}</h2><p>${esc(l.dabord)}</p>`); poser(plus.firstElementChild, l.tous.length ? 'Tous les niveaux' : 'Le détail'); poser(suite, esc(l.suite)); suite.hidden = !l.suite;
    const tous = $('.fb-tous', o.boite), garde = tous.contains(document.activeElement) && document.activeElement.dataset.fbAlerte; poser(tous, `${outil === 'r' ? cles() : ''}${l.tous.length ? liste(l.tous) : ''}`); if (garde) $(`[data-fb-alerte="${garde}"]`, tous)?.focus({ preventScroll: true }); fin.textContent = typo(l.limite); fin.hidden = !l.limite;
    for (const x of $$('[data-fb-ici]', o.boite)) { const p = M[x.dataset.fbIci]; poser(x, `${esc(o.jour(p.i))} <i>${o.fmt(p.v)}</i>`); } for (const x of $$('[data-fb-pas]', o.boite)) x.disabled = !voisin(S, M, x.dataset.fbPas[0], x.dataset.fbPas[1] === '-' ? -1 : 1);
  }
  // le dernier mouvement est parfois hors de l'écran : le graphique y revient, et s'éloigne juste ce qu'il faut
  const viser = () => { const { de, a } = o.fenetre(); if (sur !== 'moment' || main || !M || (M.A.i > de + 1 && a >= o.S().n - 1)) o.refaire(); else o.montrer(M.A.i, o.S().n - 1); };
  o.boite.addEventListener('click', (e) => {
    const x = e.target.closest('button'); if (!x) return; const d = x.dataset;
    if ('fbOuvrir' in d) { o.boite.classList.remove('plie'); $('[aria-pressed="true"]', rangee)?.focus({ preventScroll: true }); centrer(rangee, $('[aria-pressed="true"]', rangee)); o.ouvrir?.(); }
    else if ('fbPlus' in d) { const oui = x.getAttribute('aria-expanded') !== 'true'; x.setAttribute('aria-expanded', oui); $('.fb-reste', o.boite).hidden = !oui; if (oui) o.deplier?.(); }
    else if (d.fbOutil) { choisir(d.fbOutil); o.garder(outil, sur); } else if (d.fbSur) { sur = d.fbSur; o.garder(outil, sur); const N = chercher(); main = false; if (outil !== 'x') vers(N); viser(); dire(); } else if ('fbFin' in d) o.finir(); else if (d.fbAlerte) o.alerter(+d.fbAlerte);
    else if (d.fbPas) { const N = voisin(o.S(), M, d.fbPas[0], d.fbPas[1] === '-' ? -1 : 1); if (!N) return; main = true; vers(N); o.montrer(M[d.fbPas[0]].i); dire(); if (x.disabled) $(`[data-fb-pas="${d.fbPas[0]}${d.fbPas[1] === '-' ? '+' : '-'}"]`, o.boite).focus({ preventScroll: true }); }
  }, { signal: fil.signal });
  function choisir(k) { arreter(); outil = OUTILS[k] ? k : 'r'; neuf = true; if (!main) poserIci(); else if (M && !M.C) M = avecRecul(o.S(), M); viser(); dire(); centrer(rangee, $('[aria-pressed="true"]', rangee), true); }

  /* ---------- les bouts que l'on tire ---------- */
  // écoutés sur le cadre, avant le graphique : tirer un bout ne fait ni glisser les bougies, ni défiler la page. À moins d'un doigt d'un vrai retournement, le bout s'y accroche
  const prise = (e) => e.target.closest?.('.fb-prise'), portee = () => borne(Math.round(16 / o.g().pas()), 0, 6);
  o.cadre.addEventListener('pointerdown', (e) => { const x = prise(e); if (!x || e.button || tenu) return; e.stopPropagation(); arreter(); tenu = { id: e.pointerId, bout: x.dataset.bout }; try { x.setPointerCapture(e.pointerId); } catch { /* tant pis */ } x.classList.add('tenue'); }, E);
  o.cadre.addEventListener('pointermove', (e) => { if (tenu?.id !== e.pointerId) return; e.stopPropagation(); const N = tirer(o.S(), M, tenu.bout, o.g().indice(e.clientX), o.g().valeur(e.clientY), portee()); if (N === M || (N[tenu.bout]?.i === M[tenu.bout]?.i && N[tenu.bout]?.v === M[tenu.bout]?.v)) return; M = N; main = true; o.g().bouger({}); dire(); }, E);
  for (const n of ['pointerup', 'pointercancel']) o.cadre.addEventListener(n, (e) => { if (tenu?.id !== e.pointerId) return; e.stopPropagation(); $('.fb-prise.tenue', o.cadre)?.classList.remove('tenue'); tenu = null; neuf = true; o.refaire(); dire(); }, E);
  o.cadre.addEventListener('touchstart', (e) => { if (prise(e) && e.cancelable) e.preventDefault(); }, { signal: fil.signal, passive: false });

  return { calque, choisir, suivre, dire, get outil() { return outil; }, get monte() { return M && monteDe(M); }, fermer() { fil.abort(); arreter(); clearTimeout(pause); poser(o.boite, ''); o.boite.hidden = true; } };
}
