// « Expliquer », à l'écran : un tiroir, un chiffre à la fois, son dessin, ce qu'il a valu, et ce que l'on peut en faire. Ce qu'il dit vient d'expliquer-dit.js.
// Il se charge au premier toucher (index.js), depuis n'importe quel élément qui porte data-expliquer.
import { $, $$, esc, poser, typo, centrer, calme, borne } from './commun.js';
import { icone } from '../cases.js';
import { actif, jeton, LECONS } from '../mondes.js';
import { nb, pct } from './nombres.js';
import { suite } from './moteur.js';
import { dossierDe } from '../donnees/analyse.js';
import { lecteur, tous, expliquer, parlant } from './expliquer-dit.js';
import { alerteA, poserAlerte } from './marches.js';
import { brut } from './simple.js';
import { bords } from './doigts.js';

const f1 = (v) => v.toFixed(1);

/* ---------- le dessin ---------- */
// un écart rond entre deux repères : 1, 2, 5, 10, 20…
const rond = (v) => { const e = 10 ** Math.floor(Math.log10(v)), m = v / e; return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * e; };
/** Un petit graphique, à la largeur de la page. d : ce que dit expliquer-dit.js ; x : l'actif que l'on lit ; L : la largeur. */
export function dessin(d, x, L, nom = '') {
  const T = d.T || x.S, de = d.de, a = d.a ?? T.n - 1, H = L < 420 ? 186 : 214, haut = 14, bas = H - 28, dedans = (i) => i >= de && i <= a, V = [], met = (v) => { if (Number.isFinite(v) && v !== null) V.push(v); };
  for (let i = de; i <= a; i++) { for (const q of d.courbes || []) if (q.v[i] !== null) met(q.v[i]); if (d.barres && d.barres[i] !== null) met(d.barres[i]); if (d.nappe && d.nappe.h[i] !== null) { met(d.nappe.h[i]); met(d.nappe.b[i]); } } for (const q of [...(d.niveaux || []), ...(d.points || [])]) met(q.v); for (const q of d.traits || []) { met(q.v0); met(q.v1); }
  let mi = Math.min(...V), ma = Math.max(...V); if (d.bornes) [mi, ma] = d.bornes; else { if (d.zero) { mi = Math.min(mi, 0); ma = Math.max(ma, 0); } if (Array.isArray(d.seuils)) ma = Math.max(ma, ...d.seuils); const m = (ma - mi || Math.abs(ma) || 1) * .09; ma += m; mi -= m; if (d.sol !== undefined) mi = d.sol; }
  // à droite, la place des repères ; un écart y écrit son chiffre
  const seuils = d.seuils === 'auto' ? (() => { const e = rond((ma - mi) / 3), l = []; for (let v = Math.ceil(mi / e) * e; v < ma - e * .2; v += e) if (v > mi) l.push(v); return l; })() : d.seuils || [], dit = (v) => `${nb(v, [0, 1, 2].find((q) => Math.abs(v - +v.toFixed(q)) < 1e-9) ?? 3)}${d.unite || ''}`, droite = d.ecart ? 62 : seuils.length ? 14 + Math.max(...seuils.map((v) => dit(v).length)) * 7.4 : 8, W = L - droite;
  const n = a - de, X = (i) => (d.barres ? (i - de + .5) / (n + 1) : (i - de) / (n || 1)) * W, Y = (v) => haut + (ma - v) / (ma - mi || 1) * (bas - haut), tenir = (v) => borne(v, haut - 4, bas + 2), chemin = (v) => { let s = '', la = false; for (let i = de; i <= a; i++) { if (v[i] === null || v[i] === undefined) { la = false; continue; } s += `${la ? 'L' : 'M'}${f1(X(i))} ${f1(tenir(Y(v[i])))}`; la = true; } return s; };
  let s = ''; const mots = [], ecrire = (t, px, py, ou = 'start', k = '') => mots.push(`<text x="${f1(px)}" y="${f1(py)}" text-anchor="${ou}"${k ? ` class="${k}"` : ''}>${esc(typo(t))}</text>`);
  if (d.nappe) { let h = '', b = ''; for (let i = de; i <= a; i++) if (d.nappe.h[i] !== null) { h += `${h ? 'L' : 'M'}${f1(X(i))} ${f1(Y(d.nappe.h[i]))}`; b = `L${f1(X(i))} ${f1(Y(d.nappe.b[i]))}${b}`; } if (h) s += `<path class="ex-nappe" d="${h}${b}z"/>`; }
  for (const v of seuils) { s += `<path class="seuil" d="M0 ${f1(Y(v))}H${f1(W)}"/>`; ecrire(dit(v), W + 7, Y(v) + 4.5); } if (d.zero) s += `<path class="seuil" d="M0 ${f1(Y(0))}H${f1(W)}"/>`;
  if (d.barres) { const l = Math.max(1.5, W / (n + 1) * .64), sol = Y(Math.max(mi, 0)), c = { hausse: '', baisse: '', gris: '', vive: '' }; for (let i = de; i <= a; i++) { const v = d.barres[i]; if (v === null || v === undefined) continue; const k = d.gris ? 'gris' : d.sensBarres ? (d.sensBarres[i] >= (d.sensBarres[i - 1] ?? d.sensBarres[i]) ? 'hausse' : 'baisse') : v >= 0 ? 'hausse' : 'baisse'; c[k] += `M${f1(X(i) - l / 2)} ${f1(sol)}V${f1(Y(v))}h${f1(l)}V${f1(sol)}z`; } for (const k in c) if (c[k]) s += `<path class="barre ${k}" d="${c[k]}"/>`; if (d.vive !== undefined) s += `<path class="cadre" d="M${f1(X(d.vive) - l / 2 - 2.5)} ${f1(sol)}V${f1(Y(d.barres[d.vive]) - 3)}h${f1(l + 5)}V${f1(sol)}"/>`; }
  // deux noms ne se couvrent pas : celui qui vient après cherche une autre place, et faute de place libre, celle qui le touche le moins
  const boites = [], touche = (x0, l, y) => Math.max(0, ...boites.map(([u, v, w]) => (x0 < v + 6 && x0 + l > u - 6 ? 15 - Math.abs(w - y) : 0)));
  for (const q of d.niveaux || []) {
    const y = Y(q.v), t = q.seul ? q.nom : `${q.nom} ${x.px(q.v)}`, l = t.length * 7.6 + 6, courbe = d.courbes?.[0]?.v; s += `<path class="niveau" d="M0 ${f1(y)}H${f1(W)}"/>`;
    // quatre places possibles : celle dont la courbe reste la plus loin
    const libre = (x0, y0) => { let m = 99; if (courbe) for (let i = de; i <= a; i++) if (courbe[i] !== null && X(i) > x0 - 8 && X(i) < x0 + l + 8) m = Math.min(m, Math.abs(Y(courbe[i]) - y0)); return m; };
    const [ou, py] = [[0, -7], [1, -7], [0, 17], [1, 17]].map(([k, e]) => [k, y + e]).filter(([, v]) => v > 11 && v < bas - 3).map((v) => { const x0 = v[0] ? W - l : 0, k = touche(x0, l, v[1]); return [...v, k ? -k : libre(x0, v[1] - 4)]; }).sort((u, v) => Math.min(v[2], 26) - Math.min(u[2], 26))[0] || [0, y - 7]; boites.push([ou ? W - l : 0, ou ? W : l, py]); ecrire(t, ou ? W - 2 : 2, py, ou ? 'end' : 'start', 'fort');
  }
  for (const q of d.courbes || []) s += `<path class="trait ${q.cl}" d="${chemin(q.v)}"/>`;
  for (const q of d.traits || []) s += `<path class="trait ${q.cl}" d="M${f1(X(q.i0))} ${f1(Y(q.v0))}L${f1(X(q.i1))} ${f1(Y(q.v1))}"/>`;
  if (d.ecart) { const u = Y(d.ecart.de), v = Y(d.ecart.a), px = W + 8; s += `<path class="ecart" d="M${f1(px - 4)} ${f1(u)}h8M${f1(px - 4)} ${f1(v)}h8M${f1(px)} ${f1(u)}V${f1(v)}"/>`; ecrire(pct((d.ecart.a / d.ecart.de - 1) * 100, 1), px + 8, (u + v) / 2 + 4.5, 'start', 'fort'); }
  for (const q of d.points || []) if (dedans(q.i)) { s += `<circle class="${q.vif ? 'vif' : 'point'}" cx="${f1(X(q.i))}" cy="${f1(borne(Y(q.v), haut, bas))}" r="${q.vif ? 5.5 : 4.5}"/>`; if (q.nom) ecrire(q.nom, borne(X(q.i), 44, W - 44), Y(q.v) + (Y(q.v) < 60 ? 24 : -14), 'middle', 'fort'); }
  const jours = [x.le(de, T), x.le(a, T)]; ecrire(jours[0], 0, H - 6); ecrire(jours[1], W, H - 6, 'end');
  return `<svg viewBox="0 0 ${f1(L)} ${H}" width="${f1(L)}" height="${H}" role="img" aria-label="${esc(`${nom}, du ${jours[0]} au ${jours[1]}`)}">${s}<path class="pied" d="M0 ${bas}H${f1(W)}"/>${mots.join('')}</svg>`;
}

/* ---------- les barres couchées : ce que chaque chiffre a valu ---------- */
const rangee = (nom, k, mot, cl = '') => `<li><span>${nom}</span><i class="${cl}" style="--k:${k.toFixed(3)}"></i><b>${mot}</b></li>`;
const vaut = (e) => { const m = e.mesure; return `<h3>Et un mois plus tard ?</h3><p>Combien de fois sur 100 le prix était plus haut :</p><ul class="ex-barres">${rangee(e.cas, m.p / 100, m.p, 'un')}${rangee('Un jour quelconque', m.o / 100, m.o)}</ul><p><b>${m.vrai ? 'Un petit écart. ' : ''}</b>${m.dit}</p><p class="ex-source">60 actifs, chaque jour depuis 2017.</p>`; };
const stops = (e) => `<h3>Un stop à cette distance tient-il ?</h3><p>Combien de fois sur 100 il est touché dans le mois :</p><ul class="ex-barres">${e.stops.map((s) => rangee(`${s.nom}, ${s.prix}`, s.s / 100, s.s, 'un')).join('')}</ul><p>${e.note}</p><p class="ex-source">60 actifs, chaque jour depuis 2017.</p>`;
// lui contre son marché, durée par durée
const face = ({ nom, l }, a) => { const M = Math.max(1, ...l.flatMap((y) => [Math.abs(y.lui), Math.abs(y.autre)])), cl = (v) => (v >= 0 ? 'hausse' : 'baisse'); return `<div class="ex-face">${l.map((y) => `<div><h3>${y.t}</h3><ul class="ex-barres">${rangee(a.n, Math.abs(y.lui) / M, pct(y.lui, 1), cl(y.lui))}${rangee(nom, Math.abs(y.autre) / M, pct(y.autre, 1), `${cl(y.autre)} pale`)}</ul></div>`).join('')}</div>`; };

/** Un dessin et sa légende ; dessin() le remplit quand on connaît la largeur. */
const figure = (d) => `<figure class="ex-dessin"><div class="ex-toile"></div>${d.cles ? `<figcaption>${d.cles.map(([k, t]) => `<span><i class="${k === 'nappe' ? 'ex-nappe' : k}"></i>${t}</span>`).join('')}</figcaption>` : ''}</figure>`;
/** Le chiffre que l'on a demandé à Nord en deux mots (chiffre-dit.js), sous sa réponse : son dessin, et de quoi l'ouvrir en entier. q : { a, x, d, face, cle, nom }. */
export function poserChiffre(z, q) {
  const b = document.createElement('div'); b.className = 'n-chiffre'; b.dataset.de = q.a.id; poser(b, `${q.d ? figure(q.d) : ''}${q.face ? face(q.face, q.a) : ''}${q.cle ? `<button type="button" class="lien-simple" data-expliquer="${q.cle}" aria-haspopup="dialog">Expliquer ce chiffre</button>` : ''}`); z.append(b); if (!q.d) return;
  const t = $('.ex-toile', b); let large = 0; const tracer = () => { const w = b.clientWidth; if (w && Math.abs(w - large) > 1) { large = w; t.innerHTML = dessin(q.d, q.x, w, q.nom); } }; tracer();
  const oeil = new ResizeObserver(() => (b.isConnected ? tracer() : oeil.disconnect())); oeil.observe(b);
}

/* ---------- le tiroir ---------- */
function corps(e, x, ctx, trader) {
  const { a, vrai } = x, d = e.dessin, teinte = e.teinte === undefined ? '' : +e.teinte.toFixed(1) > 0 ? 'plus' : +e.teinte.toFixed(1) < 0 ? 'moins' : '';
  return `<p class="ex-qui">${jeton(a)}<span>${a.n}, ${e.nom.replace(/^(?!MACD|MM|RSI|ADX|ATR|Bollinger)./, (l) => l.toLowerCase())}</span></p><h2 tabindex="-1">${e.question}</h2><p class="ex-valeur"><b class="${teinte}">${e.valeur}</b>${e.mot ? `<span>${e.mot}</span>` : ''}</p>
    ${d ? figure(d) : ''}${d?.part ? `<p class="ex-part" style="--k:${d.part[0]}"><span><b>${d.part[0]}</b> ${d.part[1]}</span><span><b>${100 - d.part[0]}</b> ${d.part[2]}</span></p>` : ''}${e.face ? face(e.face, a) : ''}
    ${e.pourquoi.map((p) => `<p>${p}</p>`).join('')}<h3>Comment le lire</h3><p>${e.lire}</p>${e.mesure ? vaut(e) : e.stops ? stops(e) : ''}<h3>Ce que ça ne dit pas</h3><p>${e.piege}</p>
    <div class="ex-gestes">${trader && e.voir ? `<button type="button" class="bouton encre" data-voir>${icone('bougies')}Le voir sur le graphique</button>` : ''}${e.alertes.map((y) => `<button type="button" class="bouton ex-alerte" data-a="${y.v}">${icone('cloche')}<span>Alerte à ${x.px(y.v)}<small>${y.dit}</small></span></button>`).join('')}${e.alertes.length ? '' : `<button type="button" class="bouton" data-alerte>${icone('cloche')}Créer une alerte</button>`}${LECONS[e.lecon] ? `<button type="button" class="lien-simple" data-vers="lecon/${e.lecon}">La leçon : ${esc(LECONS[e.lecon].t)}</button>` : ''}</div>
    <p class="ex-source">${vrai ? '' : 'Prix d’exemple. '}Calculé sur ses prix passés : ce n’est pas un conseil.</p>`;
}
/** Le tiroir, ouvert sur un chiffre de l'actif ; sans clé, sur celui qui sort le plus de l'ordinaire. */
export function ouvrirExpliquer(ctx, id, cle) {
  return ctx.avec([[id, 'j']], () => {
    const a = actif(id), c = ctx.c, trader = brut(c) && ctx.racine.dataset.ecran === 'actif', x = lecteur(a, { dossier: dossierDe(id), vrai: c.vrai }), l = tous(x); if (!l.length) { ctx.dire(`Pas encore assez de jours connus sur ${a.n}.`); return; }
    let k = l.some((y) => y.cle === cle) ? cle : parlant(x), large = 0, e = null;
    ctx.tiroir(`<div class="ex"><div class="ex-haut"><button type="button" class="rond-clair" data-pas="-1" aria-label="Le chiffre d’avant">${icone('retour')}</button><div class="ex-choix" role="tablist" aria-label="Les chiffres de ${esc(a.n)}">${l.map((y) => `<button type="button" role="tab" id="ex-${y.cle}" data-k="${y.cle}" aria-controls="ex-corps" title="${esc(y.nom)}">${y.court}</button>`).join('')}</div><button type="button" class="rond-clair" data-pas="1" aria-label="Le chiffre suivant">${icone('retour')}</button></div><div class="ex-corps" id="ex-corps" role="tabpanel"></div></div>`, { classe: 'tiroir-ex', monter(d, clore) {
      const z = $('.ex-corps', d), rang = $('.ex-choix', d), dedans = $('.tiroir-dedans', d), fil = new AbortController();
      const tracer = () => { const t = $('.ex-toile', z); if (t) t.innerHTML = dessin(e.dessin, x, large, e.nom); };
      const montrer = (n, doux = true) => { k = n; e = expliquer(x, k); poser(z, corps(e, x, ctx, trader)); z.setAttribute('aria-labelledby', `ex-${k}`); large = z.clientWidth; tracer(); for (const b of $$('[data-k]', rang)) { const on = b.dataset.k === k; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; } centrer(rang, $(`[data-k="${k}"]`, rang), doux); dedans.scrollTop = 0; if (doux && !calme.matches) z.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' }); };
      const pas = (n) => { const i = l.findIndex((y) => y.cle === k); montrer(l[(i + n + l.length) % l.length].cle); }, apres = (f) => { clore(); setTimeout(f, calme.matches ? 0 : 180); };
      d.addEventListener('click', (v) => { const b = v.target.closest('button'); if (!b) return; if (b.dataset.k) montrer(b.dataset.k); else if (b.dataset.pas) pas(+b.dataset.pas); else if (b.dataset.a) { const px = +b.dataset.a; apres(() => alerteA(ctx, a, px)); } else if ('alerte' in b.dataset) apres(() => poserAlerte(ctx, a.id)); else if ('voir' in b.dataset) { const { voir } = e; apres(() => ctx.racine.dispatchEvent(new CustomEvent('reperer', { detail: voir }))); } });
      rang.addEventListener('keydown', (v) => { const n = { ArrowRight: 1, ArrowLeft: -1 }[v.key]; if (!n && v.key !== 'Home' && v.key !== 'End') return; v.preventDefault(); if (n) pas(n); else montrer(l[v.key === 'Home' ? 0 : l.length - 1].cle); $(`[data-k="${k}"]`, rang).focus({ preventScroll: true }); });
      montrer(k, false); bords(rang, fil.signal); requestAnimationFrame(() => centrer(rang, $(`[data-k="${k}"]`, rang)));
      const oeil = new ResizeObserver(() => { const w = z.clientWidth; if (w && Math.abs(w - large) > 1) { large = w; tracer(); } }); oeil.observe(z); return () => { fil.abort(); oeil.disconnect(); };
    } });
  });
}
/** Les bougies d'un jour sont-elles là ? Sinon, rien à expliquer pour l'instant. */
export const explicable = (id) => { try { return suite(id, 'j').n > 30; } catch { return false; } };
