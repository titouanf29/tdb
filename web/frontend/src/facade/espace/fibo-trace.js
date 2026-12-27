// Fibonacci sur le graphique : le dessin, les poignées que l'on tire, et la carte où Nord lit les niveaux. Chargé au premier toucher du bouton, jamais avant.
import { $, $$, poser, typo, esc } from './commun.js';
import { icone } from '../cases.js';
import { pct } from './compte.js';
import { OUTILS, marques, niveaux, lireFibo, mouvement, avecRecul, recaler, voisin, tirer, monteDe } from './fibo.js';

const f1 = (v) => (Math.round(v * 10) / 10).toString(), PREMIERS = [.618, .382, .5, 1, 0, .236, .786, 1.618], rang = (r) => PREMIERS.indexOf(r); // quand deux noms se gênent, le plus utile reste
// un segment, coupé aux bords des bougies ; rend aussi l'endroit où il sort, pour y écrire son nom
function couper(x0, y0, x1, y1, L, H) {
  let a = 0, b = 1; const dx = x1 - x0, dy = y1 - y0; for (const [p, q] of [[-dx, x0], [dx, L - x0], [-dy, y0], [dy, H - y0]]) { if (!p) { if (q < 0) return null; continue; } if (p < 0) a = Math.max(a, q / p); else b = Math.min(b, q / p); }
  return a < b ? { d: `M${f1(x0 + a * dx)} ${f1(y0 + a * dy)}L${f1(x0 + b * dx)} ${f1(y0 + b * dy)}`, x: x0 + b * dx, y: y0 + b * dy } : null;
}

/** o : { cadre, hote, boite, g() : le graphique, S() : la série, unite() : la taille des bougies, fenetre(), prix(), atr(), reperes(), fmt, jour(i), alerter(v), refaire(), finir() }
 *  Rend { calque : ce que le graphique dessine, choisir(outil), suivre() : la série a changé, dire(), fermer() }. */
export function poserFibo(o) {
  let outil = 'r', M = null, unite = null, main = false, neuf = true, tenu = null; const fil = new AbortController(), E = { signal: fil.signal, capture: true };
  const poserIci = () => { const { de, a } = o.fenetre(); M = mouvement(o.S(), Math.ceil(de) + 2, a); main = false; neuf = true; };
  // la série a une bougie de plus, ou une autre taille : ce que l'on a placé à la main reste à sa date, le reste se repose tout seul
  const suivre = () => { const b = o.unite(); if (!M || (b !== unite && !main)) poserIci(); else M = recaler(o.S(), M) || (poserIci(), M); unite = b; };

  /* ---------- le dessin ---------- */
  const calque = {
    // les prix que l'échelle de droite doit laisser voir, et ceux qui doivent tenir dans la hauteur
    prix: () => (M && outil !== 't' && outil !== 'e' ? niveaux(outil, M).map((n) => n.v) : []), voir: () => (M?.C && outil === 'x' ? niveaux('x', M).slice(0, 2).map((n) => n.v) : []),
    dessiner(plan, noms, { X, Y, L, HP, fin, prix }) {
      if (!M || (outil === 'x' && !M.C)) { plan.innerHTML = noms.innerHTML = ''; neuf = true; return; }
      const S = o.S(), N = outil === 't' ? marques(S, M).map((m) => ({ ...m, nom: String(m.n) })) : niveaux(outil, M, S.n - 1), bouts = outil === 'x' ? ['A', 'B', 'C'] : outil === 't' ? ['A'] : ['A', 'B'];
      if (neuf) {
        plan.innerHTML = `<rect class="fb-zone"/><path class="fb-avant"/><path class="fb-fin"/><path class="fb-fort"/><path class="fb-elan"/>`; const garde = tenu && $(`[data-bout="${tenu.bout}"]`, noms);
        if (!garde) noms.innerHTML = `<g>${N.map(() => '<text class="fb-nom"/><text class="fb-prix"/>').join('')}</g>${bouts.map((k) => `<g class="fb-prise" data-bout="${k}"><circle class="fb-vise" r="24"/><circle class="fb-rond" r="8"/></g>`).join('')}`; neuf = false;
      }
      const [zone, avant, minces, forts, elan] = plan.children, T = noms.firstElementChild.children, xB = X((outil === 'x' ? M.C : M.B).i), xA = X(M.A.i), ecrire = (t, x, y, mot) => { t.style.display = mot ? '' : 'none'; if (!mot) return; t.setAttribute('x', f1(x)); t.setAttribute('y', f1(y)); t.textContent = typo(mot); };
      let a = '', m = '', f = ''; zone.style.display = 'none'; const pris = [], prisP = [Y(prix)], libre = (l, y, d) => !l.some((v) => Math.abs(v - y) < d), ordre = N.map((n, k) => [n, k]).sort((p, q) => rang(p[0].r) - rang(q[0].r));
      if (outil === 't') { let dernier = Infinity; for (let k = N.length - 1; k >= 0; k--) { const x = X(N[k].i), la = x > 2 && x < L - 2, d = `M${f1(x)} 22V${f1(HP)}`; if (la && N[k].touche) f += d; else if (la) m += d; const ecrit = la && dernier - x >= 24; if (ecrit) dernier = x; ecrire(T[k * 2], x, 15, ecrit ? N[k].nom : ''); T[k * 2].setAttribute('text-anchor', 'middle'); ecrire(T[k * 2 + 1], 0, 0, ''); } }
      else if (outil === 'e') { const loin = fin, d = M.B.v - M.A.v; for (const [n, k] of ordre) { const v = M.A.v + d * (1 - n.r) * (loin - M.A.i) / (M.B.i - M.A.i), s = couper(xA, Y(M.A.v), X(loin), Y(v), L, HP); if (s) f += s.d; const dehors = s && s.x < L - 1, y = s && (dehors ? (s.y < HP / 2 ? 16 : HP - 8) : Math.max(16, Math.min(HP - 6, s.y - 7))), x = s && (dehors ? s.x - 10 : L - 6), ok = s && !pris.some((p) => Math.abs(p[0] - x) < 52 && Math.abs(p[1] - y) < 16); if (ok) pris.push([x, y]); ecrire(T[k * 2], x || 0, y || 0, ok ? n.nom : ''); ecrire(T[k * 2 + 1], 0, 0, ''); } }
      else {
        if (outil === 'r') { const y0 = Math.max(0, Math.min(HP, Math.min(Y(N[2].v), Y(N[4].v)))), y1 = Math.max(0, Math.min(HP, Math.max(Y(N[2].v), Y(N[4].v)))), x = Math.max(0, xB); if (y1 - y0 > 1 && x < L) { zone.style.display = ''; zone.setAttribute('x', f1(x)); zone.setAttribute('width', f1(L - x)); zone.setAttribute('y', f1(y0)); zone.setAttribute('height', f1(y1 - y0)); } }
        for (const [n, k] of ordre) {
          const y = Y(n.v), la = y > 2 && y < HP - 2, x = Math.max(0, Math.min(L, xB)), gros = outil === 'x' || (n.r >= .38 && n.r <= .62); if (la) { if (outil === 'r' && x > Math.max(0, xA)) a += `M${f1(Math.max(0, xA))} ${f1(y)}H${f1(x)}`; const s = `M${f1(x)} ${f1(y)}H${f1(L)}`; if (gros) f += s; else m += s; }
          const h = y < 20 ? y + 17 : y - 5, ok = la && libre(pris, h, 16), okP = la && libre(prisP, y, 19); if (ok) pris.push(h); if (okP) prisP.push(y); ecrire(T[k * 2], L - 6, h, ok ? n.nom : ''); ecrire(T[k * 2 + 1], L + 8, y + 4.8, okP ? o.chiffre(n.v) : '');
        }
      }
      avant.setAttribute('d', a); minces.setAttribute('d', m); forts.setAttribute('d', f); const l = [M.A, M.B, ...(outil === 'x' ? [M.C] : [])]; elan.setAttribute('d', outil === 't' ? '' : l.slice(1).map((p, k) => couper(X(l[k].i), Y(l[k].v), X(p.i), Y(p.v), L, HP)?.d || '').join(''));
      for (const g of $$('.fb-prise', noms)) { const p = M[g.dataset.bout], x = X(p.i), y = Y(p.v), la = x > -3 && x < L + 3 && y > -3 && y < HP + 3; g.style.display = la ? '' : 'none'; if (la) g.setAttribute('transform', `translate(${f1(x)} ${f1(y)})`); }
    },
  };

  /* ---------- la carte : l'outil, les deux bouts du mouvement, la lecture ---------- */
  const pas = (k, nom) => `<div class="fb-bout" role="group" aria-label="${nom} du mouvement"><span>${nom}</span><button type="button" data-fb-pas="${k}-" aria-label="${nom} : le retournement d’avant">${icone('retour')}</button><b data-fb-ici="${k}"></b><button type="button" data-fb-pas="${k}+" aria-label="${nom} : le retournement d’après">${icone('retour')}</button></div>`;
  poser(o.boite, `<div class="fb-haut"><div class="fb-outils" role="group" aria-label="Outil de Fibonacci">${Object.entries(OUTILS).map(([k, t]) => `<button type="button" data-fb-outil="${k}">${t}</button>`).join('')}</div><button type="button" class="rond-clair" data-fb-fin aria-label="Retirer Fibonacci">${icone('croix')}</button></div><div class="fb-dit" aria-live="polite"></div><div class="fb-bouts">${pas('A', 'Début')}${pas('B', 'Fin')}<button type="button" class="lien-simple" data-fb-ecran>Reposer sur ce que je vois</button></div><p class="fb-limite"></p>`); o.boite.hidden = false;
  const lire = () => lireFibo({ outil, S: o.S(), M, prix: o.prix(), atr: o.atr(), reperes: o.reperes(), fmt: o.fmt, jour: o.jour });
  function dire() {
    const S = o.S(), zone = $('.fb-dit', o.boite), fin = $('.fb-limite', o.boite); for (const x of $$('[data-fb-outil]', o.boite)) x.setAttribute('aria-pressed', x.dataset.fbOutil === outil);
    if (!M) { poser(zone, '<h2>Pas de mouvement à mesurer</h2><p>Il faut plus de bougies à l’écran. Éloignez le graphique, puis reposez l’outil.</p>'); fin.textContent = ''; for (const x of $$('.fb-bout', o.boite)) x.hidden = true; return; }
    const l = lire(), k = l.bornes.length; $$('.fb-bout', o.boite).forEach((x, i) => { x.hidden = i === 1 && outil === 't'; });
    poser(zone, `<h2>${esc(l.titre)}${l.amp === undefined ? '' : ` <span class="${l.amp > 0 ? 'plus' : 'moins'}">${pct(l.amp, 1)}</span>`}</h2><p>${esc(l.phrases.join(' '))}</p>${k ? `<ul class="fb-bornes">${l.bornes.map((b) => `<li><span>${b.cote === 'dessus' ? 'Au-dessus' : 'En dessous'}</span><b>${esc(b.nom)}</b><strong>${o.fmt(b.v)}</strong><small>${pct(b.ecart, 1)}${b.avec ? `, avec ${esc(b.avec)}` : ''}</small><button type="button" class="rond-clair" data-fb-alerte="${b.v}" aria-label="Créer une alerte à ${esc(o.fmt(b.v))}">${icone('cloche')}</button></li>`).join('')}</ul>` : ''}`); fin.textContent = typo(l.limite); fin.hidden = !l.limite;
    for (const x of $$('[data-fb-ici]', o.boite)) { const p = M[x.dataset.fbIci]; poser(x, `${esc(o.jour(p.i))} <i>${o.fmt(p.v)}</i>`); } for (const x of $$('[data-fb-pas]', o.boite)) x.disabled = !voisin(S, M, x.dataset.fbPas[0], x.dataset.fbPas[1] === '-' ? -1 : 1);
  }
  o.boite.addEventListener('click', (e) => {
    const x = e.target.closest('button'); if (!x) return; const d = x.dataset;
    if (d.fbOutil) { choisir(d.fbOutil); o.garder(outil); } else if ('fbFin' in d) o.finir(); else if (d.fbAlerte) o.alerter(+d.fbAlerte);
    else if ('fbEcran' in d) { poserIci(); o.refaire(); dire(); } else if (d.fbPas) { const N = voisin(o.S(), M, d.fbPas[0], d.fbPas[1] === '-' ? -1 : 1); if (!N) return; M = N; main = neuf = true; o.montrer(M[d.fbPas[0]].i); dire(); if (x.disabled) $(`[data-fb-pas="${d.fbPas[0]}${d.fbPas[1] === '-' ? '+' : '-'}"]`, o.boite).focus({ preventScroll: true }); }
  }, { signal: fil.signal });
  function choisir(k) { outil = OUTILS[k] ? k : 'r'; neuf = true; if (M && !M.C) M = avecRecul(o.S(), M); o.refaire(); dire(); }

  /* ---------- les bouts que l'on tire ---------- */
  // écoutés sur le cadre, avant le graphique : tirer un bout ne fait ni glisser les bougies, ni défiler la page
  const prise = (e) => e.target.closest?.('.fb-prise');
  o.cadre.addEventListener('pointerdown', (e) => { const x = prise(e); if (!x || e.button || tenu) return; e.stopPropagation(); tenu = { id: e.pointerId, bout: x.dataset.bout }; try { x.setPointerCapture(e.pointerId); } catch { /* tant pis */ } x.classList.add('tenue'); }, E);
  o.cadre.addEventListener('pointermove', (e) => { if (tenu?.id !== e.pointerId) return; e.stopPropagation(); const N = tirer(o.S(), M, tenu.bout, o.g().indice(e.clientX), o.g().valeur(e.clientY)); if (N === M || (N[tenu.bout]?.i === M[tenu.bout]?.i && N[tenu.bout]?.v === M[tenu.bout]?.v)) return; M = N; main = true; o.g().bouger({}); dire(); }, E);
  for (const n of ['pointerup', 'pointercancel']) o.cadre.addEventListener(n, (e) => { if (tenu?.id !== e.pointerId) return; e.stopPropagation(); $('.fb-prise.tenue', o.cadre)?.classList.remove('tenue'); tenu = null; neuf = true; o.refaire(); dire(); }, E);
  o.cadre.addEventListener('touchstart', (e) => { if (prise(e) && e.cancelable) e.preventDefault(); }, { signal: fil.signal, passive: false });

  return { calque, choisir, suivre, dire, get outil() { return outil; }, get monte() { return M && monteDe(M); }, fermer() { fil.abort(); poser(o.boite, ''); o.boite.hidden = true; } };
}
