// Le rythme : quelques minutes, la journée, quelques semaines, des années. Un levier, et le site s'accorde : bougies, repères, règles, nouvelles.
import { $, $$, poser, calme, borne } from './commun.js';
import { icone } from '../cases.js';
import { actif, monde, nb, pct } from './compte.js';
import { varDe } from '../mondes.js';
import { suite, VITE, frais, ordinaire, manque } from './moteur.js';
import { RYTHMES } from '../rythmes.js';
import { active } from './strategie.js';
import { poserRail } from '../rail.js';

export { RYTHMES };
export const rythmeDe = (c) => RYTHMES.find((x) => x.id === c.rythme) || RYTHMES[2], rapide = (r) => r.id === 'minutes' || r.id === 'jour';
// ce que pèsent les frais d'un aller-retour, à côté du mouvement d'une bougie ordinaire
export const poidsFrais = (id, r) => 2 * frais(id) * 100 / ordinaire(id, r.bougie);
const PEINE = [['presque rien', 1], ['légers', 2], ['lourds', 3], ['énormes', 4]];
export const fraisDits = (id, r) => PEINE[((p) => (p > .9 ? 3 : p > .35 ? 2 : p > .05 ? 1 : 0))(poidsFrais(id, r))];

/* ---------- la loupe : le même prix, de deux heures à dix ans ---------- */
export function loupe(id) {
  const a = actif(id), J = suite(id, 'j'), M = suite(id, 'm'), Q = suite(id, 'q'), pM = M.n / VITE.m.jours, deux = 24 / pM, T = a.monde === 'crypto' ? 90 : 64, L = [deux, Math.max((M.n - M.debuts[M.debuts.length - 1]) / pM, deux * 1.6), Math.min(T, J.n - 1), J.n - 1].map(Math.log); // les mêmes durées que sur la page de l'actif
  // le prix d'où l'on part, à chaque cran : le même que sur la page de l'actif. Le chiffre du levier et celui de la page sont alors les mêmes
  const DEPARTS = [M.c[Math.max(0, M.n - 25)], J.c[Math.max(0, J.n - 2)], J.c[Math.max(0, J.n - 1 - T)], J.c[0]]; let justes = null;
  const long = (u) => { const i = Math.min(2, Math.floor(u)), f = u - i; return Math.exp(L[i] * (1 - f) + L[i + 1] * f); };
  // u va de 0 (deux heures) à 3 (dix ans). Les points restent accrochés aux dates : rien ne scintille quand la fenêtre s'ouvre
  const voir = (u) => {
    const w = long(borne(u, 0, 3)), [S, p] = w <= 3 ? [M, M.n / VITE.m.jours] : w <= 24 ? [Q, Q.n / VITE.q.jours] : [J, 1], n = w * p, fin = S.n - 1, de = fin - n, pas = Math.max(1, 2 ** Math.floor(Math.log2(n / 56))), l = [], i0 = Math.max(0, Math.floor(de)); let mi = Infinity, ma = -Infinity;
    const lu = (i) => { const k = Math.floor(i), f = i - k; return S.c[k] + (S.c[Math.min(fin, k + 1)] - S.c[k]) * f; }, mettre = (i, v) => { l.push([(i - de) / n, v]); if (v < mi) mi = v; if (v > ma) ma = v; };
    mettre(Math.max(0, de), lu(Math.max(0, de))); for (let i = Math.ceil((i0 + 1) / pas) * pas; i < fin; i += pas) mettre(i, S.c[i]); mettre(fin, S.c[fin]);
    const e = ma - mi || 1; return { points: l.map(([x, v]) => [x, 1 - (v - mi) / e]), de: l[0][1], fin: S.c[fin], w };
  };
  return (u) => { justes ||= DEPARTS.map((d, i) => d / voir(i).de); const x = voir(u), i = Math.min(2, Math.floor(u)), f = u - i; return { points: x.points, w: x.w, v: (x.fin / (x.de * (justes[i] * (1 - f) + justes[i + 1] * f)) - 1) * 100 }; };
}
const SUR = { minutes: 'sur deux heures', jour: 'sur une journée', semaines: 'sur trois mois', annees: 'sur dix ans' };

/* ---------- le levier ---------- */
// chez soi, tant que les cours ne sont pas arrivés, le levier se lit sans sa courbe
const sansCours = (id) => ['j', 'm', 'q'].some((b) => manque(id, b));
const faits = (r, id) => { const nu = sansCours(id), [t, k] = nu ? ['', 0] : fraisDits(id, r); return [['Une bougie', r.une], ['On regarde', r.regarde], ...(nu ? [] : [['Les frais', `${t}<i class="lv-poids" aria-hidden="true">${[1, 2, 3, 4].map((x) => `<u${x <= k ? ' class="oui"' : ''}></u>`).join('')}</i>`]])].map(([a, b]) => `<div><dt>${a}</dt><dd>${b}</dd></div>`).join(''); };
const dit = (r, simple) => `<h4>${r.nom}</h4>${simple ? '' : `<small>${r.jargon}</small>`}<p>${r.dit}</p>`;
export function levier(r, id, { bref, simple } = {}) {
  const k = RYTHMES.indexOf(r); return `<div class="levier${bref ? ' bref' : ''}${sansCours(id) ? ' sans-vue' : ''}" style="--u:${k}" data-levier="${id}">
    <div class="lv-vue" aria-hidden="true"><svg viewBox="0 0 100 100" preserveAspectRatio="none"><path class="lv-aire"/><path class="lv-ligne"/></svg><i class="lv-point"></i><div class="lv-tete"><p class="lv-ou"><b>${actif(id).n}</b> <span>${SUR[r.id]}</span></p><p class="lv-v"></p></div></div>
    <div class="lv-dit${simple ? ' sans-jargon' : ''}" aria-live="polite">${dit(r, simple)}</div>
    <div class="lv-rail"><input type="range" min="0" max="3" step="1" value="${k}" aria-label="Votre rythme" aria-valuetext="${r.nom}"><i class="lv-trait"></i>${RYTHMES.map((_, i) => `<i class="lv-cran" style="--i:${i}"></i>`).join('')}<span class="lv-bouton">${icone(r.icone)}</span></div>
    <div class="lv-noms" aria-hidden="true">${RYTHMES.map((x, i) => `<button type="button" tabindex="-1" data-cran="${i}" class="${i === k ? 'ici' : ''}">${x.court}</button>`).join('')}</div>
    <dl class="lv-faits">${faits(r, id)}</dl></div>`;
}
/* passer(r) : on vient de franchir un cran. choisir(r) : on l'a lâché dessus. Rend { mettre(id), fermer } */
export function monterLevier(h, { passer, choisir } = {}) {
  const z = h.matches('.levier') ? h : $('.levier', h), id = z.dataset.levier, rail = $('.lv-rail', z), inp = $('input', rail), bouton = $('.lv-bouton', rail), ligne = $('.lv-ligne', z), aire = $('.lv-aire', z), point = $('.lv-point', z), v = $('.lv-v', z), voir = z.classList.contains('sans-vue') ? null : loupe(id);
  let haut = 0; const f = (x) => x.toFixed(2), H = (y) => { const d = haut ? Math.max(32, 4200 / haut) : 32; return d + y * (87 - d); }; // la courbe commence toujours sous le nom
  const dessiner = (u) => { if (!voir) { z.style.setProperty('--u', u.toFixed(3)); return; } haut ||= $('.lv-vue', z).clientHeight; const { points: p, v: d } = voir(u), l = p.map(([x, y], i) => `${i ? 'L' : 'M'}${f(x * 94)} ${f(H(y))}`).join(''); ligne.setAttribute('d', l); aire.setAttribute('d', `${l}V100H0Z`); point.style.top = H(p[p.length - 1][1]) + '%'; const pose = Math.abs(u - Math.round(u)) < .001, e = pose ? +d.toFixed(2) : +d.toFixed(Math.abs(d) < 10 ? 1 : 0); v.textContent = pose ? varDe(d) : pct(d, Math.abs(d) < 10 ? 1 : 0); /* posé sur un cran : écrit comme sur la page de l'actif */ v.className = 'lv-v' + (e < 0 ? ' moins' : e > 0 ? ' plus' : ''); z.style.setProperty('--u', u.toFixed(3)); };
  const cran = (k) => {
    const r = RYTHMES[k]; inp.setAttribute('aria-valuetext', r.nom); $$('.lv-noms button', z).forEach((b, i) => b.classList.toggle('ici', i === k)); bouton.innerHTML = icone(r.icone); $('.lv-ou span', z).textContent = SUR[r.id]; poser($('.lv-faits', z), faits(r, id)); const d = $('.lv-dit', z); poser(d, dit(r, d.classList.contains('sans-jargon')));
    if (!calme.matches) { for (const x of d.children) x.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1)' }); bouton.firstElementChild.animate([{ transform: 'scale(.4) rotate(-40deg)' }, { transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.3,1.7,.5,1)' }); } passer?.(r);
  };
  const c = poserRail(rail, { calme, dessiner, cran, choisir: (k) => choisir?.(RYTHMES[k]) }); for (const b of $$('[data-cran]', z)) b.addEventListener('click', () => c.mettre(+b.dataset.cran));
  return { mettre: (r, vrai) => c.mettre(RYTHMES.findIndex((x) => x.id === r), vrai), fermer: c.fermer, get ici() { return RYTHMES[c.ici]; } };
}
export { monde, nb };
// ce que l'on fait, à ce rythme : un bouton, un seul
export const gesteDe = (r, id, c) => ({ minutes: ['Rejouer une séance', `seance/${id}`], jour: ['Rejouer une journée', `seance/${id}`], semaines: active(c) ? ['Voir ma stratégie', 'regles'] : ['Créer ma stratégie', 'creer'], annees: [`${actif(id).n}, sur dix ans`, `actif/${id}`] }[r.id]);
export const boutonRythme = (r, id, c) => ((g) => `<button type="button" class="bouton petit encre lv-geste" data-vers="${g[1]}">${g[0]}</button>`)(gesteDe(r, id, c));
