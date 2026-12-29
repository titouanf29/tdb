// Deux à quatre actifs côte à côte : leurs courbes ramenées au même départ, les chiffres qui comptent dessinés sur la même échelle, et ce qui les distingue, dit en clair.
// Une couleur par actif, dans l'ordre où on les a nommés, la même partout ; et comme une couleur ne parle jamais seule, un trait différent et un nom au bout de la ligne.
// Chargé à la demande par agir.js : tant que l'on ne compare rien, ce fichier ne pèse rien.
import { $, $$, esc, poser, typo, borne } from './commun.js';
import { prixDe, jeton, reel } from '../mondes.js';
import { euros, pct, nb } from './compte.js';
import { origine } from './moteur.js';
import { mesures } from './poste.js';
import { scoreIci } from '../donnees/signes.js';
import { mini, compteDit } from './score.js';
import { AVERTIR_COURT } from './score-dit.js';
import { sujet, bas, chez } from './reperes.js';
import { enListe } from './strategie.js';
import { epure, brut } from './simple.js';
import { icone } from '../cases.js';
import { sait, barres, piste, ligne, ecarter, lettre } from './dessins-nord.js';

const abs = (v, d = 1) => `${nb(Math.abs(v), d)} %`, P = (v) => pct(v, 1), petit = (t) => t[0].toLowerCase() + t.slice(1), maj = (t) => t && t[0].toUpperCase() + t.slice(1);
/** Ce que l'on a sur chacun : ses mesures, son score. Sans un an de bougies, il reste nommé, sans chiffre inventé. */
export const reunir = (actifs) => actifs.map((a, i) => { let m = null; try { m = mesures(a.id); } catch { /* ses cours ne sont pas là */ } return { a, i, m, s: scoreIci(a.id) }; });
const tries = (X, k) => X.filter((x) => sait(x.m?.[k])).sort((x, y) => y.m[k] - x.m[k]), loin = (x) => (x.m && x.a.prix ? Math.max(0, (1 - x.a.prix / x.m.haut) * 100) : null);
/** Sur cent jours où les deux cotaient, combien sont allés dans le même sens. */
export function ensemble([x, y]) {
  if (!x?.m || !y?.m) return null; const f = ({ S }) => { const l = new Map(); for (let i = Math.max(0, origine(S, 'a')); i < S.n; i++) l.set(Math.floor(S.t[i] / 864e5), S.c[i]); return l; }, A = f(x.m), B = f(y.m), J = [...A.keys()].filter((j) => B.has(j)); let n = 0, oui = 0;
  for (let i = 1; i < J.length; i++) { const u = A.get(J[i]) - A.get(J[i - 1]), v = B.get(J[i]) - B.get(J[i - 1]); if (!u || !v) continue; n++; if (u > 0 === v > 0) oui++; } return n > 60 ? { part: oui / n * 100, n } : null;
}

/* ---------- ce qui les distingue, en phrases ---------- */
function annee(X) {
  const l = tries(X, 'an'), h = l[0], b = l[l.length - 1]; if (l.length < 2) return ''; const H = h.m.an, B = b.m.an;
  if (l.length > 2) return H <= 0 ? `En un an, tous ont baissé : ${bas(h.a)} de ${abs(H)}, ${bas(b.a)} de ${abs(B)}.` : `En un an, c’est ${bas(h.a)} qui a le plus monté : ${P(H)}. ${B < 0 ? `${sujet(b.a)} a le plus baissé : ${P(B)}.` : `${sujet(b.a)} a le moins monté : ${P(B)}.`}`;
  if (H - B < 3) return `En un an, ils ont fait presque pareil : ${P(H)} pour ${bas(h.a)}, ${P(B)} pour ${bas(b.a)}.`;
  return H > 0 && B >= 0 ? `En un an, c’est ${bas(h.a)} qui a le plus monté : ${P(H)}, contre ${P(B)} pour ${bas(b.a)}.` : H > 0 ? `En un an, ${bas(h.a)} a gagné ${abs(H)}, et ${bas(b.a)} a perdu ${abs(B)}.` : `En un an, les deux ont baissé : ${bas(b.a)} de ${abs(B)}, ${bas(h.a)} de ${abs(H)}.`;
}
function remous(X, premier) {
  const l = tries(X, 'atr'), h = l[0], b = l[l.length - 1]; if (l.length < 2) return ''; if (h.m.atr <= b.m.atr * 1.15) return `Ces dernières semaines, ils bougent ${l.length > 2 ? 'à peu près autant' : 'autant l’un que l’autre'} : autour de ${nb((h.m.atr + b.m.atr) / 2, 1)} % par jour.`;
  return `C’est ${premier === h ? 'aussi ' : ''}${bas(h.a)} qui bouge le plus : ${nb(h.m.atr, 1)} % par jour ces dernières semaines, contre ${nb(b.m.atr, 1)} % pour ${bas(b.a)}.`;
}
// ce que l'année ne montre pas : le mois qui la contredit, sinon la place de chacun sous son plus haut
function nuance(X, premier) {
  const m = tries(X, 'p21'), h = m[0]; if (premier && h && h !== premier && sait(premier.m.p21) && h.m.p21 - premier.m.p21 > 3) return `Depuis un mois, l’ordre change : ${P(h.m.p21)} pour ${bas(h.a)}, ${P(premier.m.p21)} pour ${bas(premier.a)}.`;
  const d = X.filter((x) => loin(x) !== null).sort((x, y) => loin(x) - loin(y)), p = d[0], q = d[d.length - 1]; return d.length > 1 && loin(q) - loin(p) > 5 ? `${sujet(p.a)} est ${loin(p) < .05 ? 'à son plus haut d’un an' : `${abs(loin(p))} sous son plus haut d’un an`}, ${bas(q.a)} ${abs(loin(q))} sous le sien.` : '';
}
/** La réponse de Nord avant la carte : trois phrases calculées sur ces actifs-là. */
export function enPhrases(actifs, c, lequel) {
  const X = reunir(actifs), debut = lequel && !brut(c) ? 'Lequel choisir, c’est à vous de le dire. ' : '', an = tries(X, 'an')[0], premier = an?.m.an > 0 ? an : null, l = [annee(X), remous(X, premier), epure(c) ? 'Plus un prix bouge, plus on peut gagner ou perdre vite.' : nuance(X, an)].filter(Boolean);
  const sans = X.filter((x) => !x.m); return debut + (tries(X, 'an').length + tries(X, 'atr').length ? l.join(' ') : 'Je n’ai pas assez de jours de prix pour les mettre côte à côte.') + (sans.length && sans.length < X.length ? ` Il me manque les prix passés ${enListe(sans.map((x) => chez(x.a)))}.` : '');
}
/** Ce qu'une comparaison de prix passés ne dit pas, d'après ce qui sépare vraiment ces actifs-là. */
function neDitPas(X, c) {
  const U = [...new Set(X.map((x) => (/€/.test(x.a.unite) ? 'euros' : /\$/.test(x.a.unite) ? 'dollars' : '')).filter(Boolean))], jour = X.find((x) => x.a.classe === 'crypto'), autre = X.find((x) => x.a.classe !== 'crypto' && x.a.monde !== 'crypto'), action = X.every((x) => x.a.classe === 'action');
  return [`${X.length > 2 ? 'Laquelle de ces courbes' : 'Laquelle des deux courbes'} ira le plus loin : tout cela est passé, et l’ordre peut changer demain.`, U.length > 1 ? 'Ils ne se paient pas dans la même monnaie : en vrai, le cours du dollar compte aussi dans le résultat. Ici, seul le prix compte.' : '', jour && autre ? `${sujet(jour.a)} cote jour et nuit, ${bas(autre.a)} non : un week-end ne les touche pas pareil.` : '', action && !epure(c) ? 'Ni ce que gagnent ces entreprises, ni si leur prix est cher : cela se lit sur leur page.' : ''].filter(Boolean).slice(0, 3).join(' ');
}

/* ---------- les chiffres, sur la même échelle ---------- */
const de100 = (v) => euros(Math.round((100 + v) * 100) / 100);
// la même échelle pour toute la ligne : c'est elle qui permet de comparer d'un coup d'œil
const ECHELLE = (l) => { const f = barres(l.map((x) => x.v)); return (x) => f(x.v); };
const chacun = (X, k, f) => enListe(X.filter((x) => sait(typeof k === 'function' ? k(x) : x.m?.[k])).map(f));
// [clé, noms par profil (vide : pas pour lui), valeur, écriture, dessin, explication]
const LIGNES = [
  ['jour', ['', '', 'Séance'], (x) => x.a.v, (v) => pct(v, 2), ECHELLE, () => 'La variation de la dernière séance. Seule, elle ne dit presque rien.'],
  ['p5', ['', '', '5 jours'], (x) => x.m?.p5, P, ECHELLE, () => 'Sept jours de calendrier.'],
  ['p21', ['En un mois', 'En un mois', '1 mois'], (x) => x.m?.p21, P, ECHELLE, () => 'Un mois, c’est court : une nouvelle ou trois mauvais jours suffisent à changer ce chiffre. L’année donne le fond, le mois dit seulement où l’on en est.'],
  ['p63', ['', '', '3 mois'], (x) => x.m?.p63, P, ECHELLE, () => 'Trois mois, à peu près le temps entre deux publications de résultats.'],
  ['an', ['En un an', 'En un an', '1 an'], (x) => x.m?.an, P, ECHELLE, (X) => `100 € placés il y a un an vaudraient aujourd’hui ${chacun(X, 'an', (x) => `${de100(x.m.an)} pour ${bas(x.a)}`)}, sans les frais. C’est du passé : rien ne dit que l’écart continue.`],
  ['atr', ['Un jour ordinaire', 'Un jour ordinaire', 'ATR 14'], (x) => x.m?.atr, (v) => abs(v), ECHELLE, (X) => `Ce que le prix fait un jour sans histoire, dans un sens ou dans l’autre. Pour 100 € placés : ${chacun(X, 'atr', (x) => `${euros(Math.round(x.m.atr * 100) / 100)} pour ${bas(x.a)}`)}. Plus c’est grand, plus on gagne ou l’on perd vite, et plus le stop doit être loin.`],
  ['rsi', ['', 'RSI, sur 14 jours', 'RSI 14'], (x) => x.m?.rsi, (v) => nb(v, 0), () => (x) => piste(x.v, [30, 70]), (X) => `De 0 à 100, il pèse les hausses contre les baisses, sur 14 jours. Au-dessus de 70, le prix a beaucoup monté en peu de temps ; sous 30, beaucoup baissé. ${maj(chacun(X, 'rsi', (x) => `${bas(x.a)} est ${x.m.rsi >= 70 ? 'au-dessus de 70' : x.m.rsi <= 30 ? 'sous 30' : 'entre les deux'}`))}. Ce n’est ni un signal d’achat, ni un signal de vente.`],
  ['m50', ['', '', 'Écart MM50'], (x) => x.m?.m50, P, ECHELLE, () => 'L’écart entre le prix et sa moyenne de 50 jours : au-dessus, les deux derniers mois ont surtout monté.'],
  ['m200', ['', '', 'Écart MM200'], (x) => x.m?.m200, P, ECHELLE, () => 'L’écart avec la moyenne de 200 jours, le fond de l’année. Un grand écart dit que le mouvement a été fort, pas ce qui vient.'],
  ['vol', ['', '', 'Volume relatif'], (x) => (x.m && x.m.vol >= .05 ? x.m.vol : null), (v) => `× ${nb(v, 1)}`, ECHELLE, () => 'Le volume de la dernière séance finie, comparé à sa moyenne de vingt jours. Au-dessus de 1, on s’échange plus que d’habitude.'],
  ['haut', ['', 'Sous le plus haut d’un an', 'Sous le plus haut'], (x) => (loin(x) === null ? null : -loin(x)), (v) => (v > -.05 ? 'au plus haut' : P(v)), ECHELLE, (X) => `Le trait de droite, c’est le plus haut prix d’un an. Plus la barre est longue, plus le prix en est loin. ${maj(chacun(X, (x) => (loin(x) >= .05 ? 1 : null), (x) => `${bas(x.a)} devrait monter de ${abs(100 / (1 - loin(x) / 100) - 100)} pour y revenir`) || 'tous y sont')}.`],
  ['duo', ['', 'Ils vont dans le même sens', 'Même sens, 1 an'], null, null, null, (X, D) => `Sur les ${D.n} derniers jours où les deux cotaient, ils sont allés du même côté ${nb(D.part, 0)} fois sur 100. Vers 50, chacun vit sa vie. Vers 100, avoir les deux revient presque à avoir deux fois le même.`],
  ['score', ['Le score de Nord', 'Le score de Nord', 'Score de Nord'], null, null, null, (X) => `${X.filter((x) => x.s).map((x) => `${sujet(x.a)} : ${petit(compteDit(x.s))}`).join(' ')} ${AVERTIR_COURT}`],
];
function rangees(X, c) {
  const n = +c.niveau, D = X.length === 2 && n ? ensemble(X) : null;
  return LIGNES.filter(([k, noms]) => noms[n] && (k !== 'duo' || D) && (k !== 'score' || X.some((x) => x.s))).map(([k, noms, val, ecrire, dessin, dit]) => {
    const corps = k === 'score' ? X.map((x) => `<span class="cmp-s" data-i="${x.i}"><em>${esc(x.a.n)}</em>${mini(x.s)}</span>`).join('') : k === 'duo' ? `<span class="cmp-l cmp-duo">${piste(D.part, [50])}<b>${nb(D.part, 0)} %</b></span>`
      : (() => { const l = X.map((x) => ({ ...x, v: val(x) })); if (!l.some((x) => sait(x.v))) return ''; const f = dessin(l); return l.map((x) => `<span class="cmp-l" data-i="${x.i}"><em>${esc(x.a.n)}</em>${f(x)}<b>${sait(x.v) ? ecrire(x.v) : 'n.d.'}</b></span>`).join(''); })();
    return corps && `<details class="cmp-rang${k === 'score' ? ' cmp-scores' : ''}"><summary><span class="cmp-nom">${noms[n]}</span><span class="cmp-chiffres">${corps}</span>${icone('bas')}</summary><p>${dit(X, D)}${k === 'score' ? ' <button type="button" class="lien-simple" data-sc-comment aria-haspopup="dialog">Comment il se calcule</button>' : ''}</p></details>`;
  }).join('');
}

/* ---------- les courbes, au même départ ---------- */
const PERIODES = [['m', '1 mois', 'il y a un mois'], ['t', '3 mois', 'il y a trois mois'], ['a', '1 an', 'il y a un an']], PAS = [.5, 1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000, 5000], JOUR = 864e5;
const utc = (t, o) => new Date(t).toLocaleDateString('fr-FR', { timeZone: 'UTC', ...o }).replace(/^1 (?=\D)/, '1er '), enJour = (t, an) => utc(t, { day: 'numeric', month: 'long', ...(an ? { year: 'numeric' } : {}) }), enMois = (t, court) => utc(t, court ? { day: 'numeric', month: 'short' } : { month: 'short', year: '2-digit' });
// chacun vaut 100 au même moment : le dernier point est le prix du moment, celui que l'on lit partout ailleurs
const fil = (x, k) => { const S = x.m?.S, r = S ? origine(S, k) : -1; if (r < 0) return null; const t = S.t.slice(r), y = S.c.slice(r).map((v) => v / S.c[r] * 100); if (x.a.prix) y[y.length - 1] = x.a.prix / S.c[r] * 100; return { ...x, t, y, fin: y[y.length - 1] }; };
function grapher(d, X, k, sec) {
  const zone = $('.cmp-graphe', d), F = X.map((x) => fil(x, k)).filter(Boolean); if (!F.length) { poser(zone, '<p class="cmp-vide">Pas assez de jours de prix pour cette période.</p>'); return; }
  const t0 = Math.min(...F.map((x) => x.t[0])), t1 = Math.max(...F.map((x) => x.t[x.t.length - 1])), toutes = F.flatMap((x) => x.y), mn = Math.min(100, ...toutes), mx = Math.max(100, ...toutes), marge = (mx - mn || 1) * .07, y0 = mn - marge, y1 = mx + marge, X_ = (t) => (t - t0) / (t1 - t0 || 1) * 100, Y = (v) => (y1 - v) / (y1 - y0) * 100;
  const pas = PAS.find((p) => (y1 - y0) / p <= 5) || 1e4, traits = []; for (let v = Math.ceil(y0 / pas) * pas; v <= y1; v += pas) traits.push(+v.toFixed(2)); if (!traits.includes(100)) traits.push(100);
  const ecrit = (v) => (sec ? nb(v, v % 1 ? 1 : 0) : v === 100 ? '0 %' : pct(v - 100, (v - 100) % 1 ? 1 : 0)), entre = 42 * lettre(), haut = Math.max(zone.clientWidth && zone.clientWidth < 480 ? 210 : 250, Math.round(entre * (F.length + .5))), ecartMin = entre / haut * 100;
  // les noms au bout des lignes ne se marchent pas dessus : on les écarte en gardant leur ordre, et leur trait dit à quelle courbe ils vont
  const bouts = ecarter([...F].sort((x, y) => y.fin - x.fin).map((x) => ({ x, y: Y(x.fin) })), ecartMin);
  const dates = [0, .5, 1].map((u) => [u * 100, enMois(t0 + u * (t1 - t0), k !== 'a')]), quand = PERIODES.find((p) => p[0] === k)[2], depart = sec ? `Base 100 ${quand}${reel.oui ? '' : ', en prix d’exemple'}.` : `Même départ ${quand}, sur la ligne grise${reel.oui ? '' : '. Prix d’exemple'}.`;
  poser(zone, `<p class="cmp-lu">${depart}</p><div class="d-champ" style="height:${haut}px" tabindex="0" role="slider" aria-label="Lire les courbes, jour par jour" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100" aria-valuetext="${esc(F.map((x) => `${x.a.n} ${pct(x.fin - 100, 1)}`).join(', '))}">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${traits.map((v) => `<path class="d-grille${v === 100 ? ' zero' : ''}" d="M0 ${Y(v).toFixed(2)}H100"/>`).join('')}${F.map((x) => `<path class="d-ligne" data-i="${x.i}" d="${ligne(x.y.map((v, i) => [X_(x.t[i]), Y(v)]))}"/>`).join('')}</svg>
    ${traits.filter((v) => v !== 100).map((v) => `<span class="d-axe" style="top:${Y(v).toFixed(2)}%">${ecrit(v)}</span>`).join('')}<i class="d-fil" hidden></i>${F.map((x) => `<i class="d-rond" data-i="${x.i}" style="left:100%;top:${Y(x.fin).toFixed(2)}%"></i>`).join('')}</div>
    <div class="d-bouts" style="height:${haut}px">${bouts.map(({ x, y }) => `<span data-i="${x.i}" style="top:${y.toFixed(2)}%"><b>${sec ? nb(x.fin, 1) : pct(x.fin - 100, 1)}</b><small><i class="cmp-trait"></i>${esc(x.a.n)}</small></span>`).join('')}</div><div class="d-dates" aria-hidden="true">${dates.map(([g, t]) => `<span style="left:${g}%">${t}</span>`).join('')}</div>`);
  // un doigt, une souris ou les flèches : la date, et où en était chacun
  const champ = $('.d-champ', zone), trait = $('.d-fil', zone), lu = $('.cmp-lu', zone); let u = 1;
  const lire = (v) => {
    u = borne(v); const t = t0 + u * (t1 - t0), l = F.map((x) => { let g = 0, h = x.t.length; while (g < h) { const m = (g + h) >> 1; if (x.t[m] <= t + JOUR / 2) g = m + 1; else h = m; } const i = Math.max(0, g - 1); return { x, i }; }), texte = `${enJour(t, k === 'a')} : ${l.map(({ x, i }) => `${x.a.n} ${sec ? nb(x.y[i], 1) : pct(x.y[i] - 100, 1)}`).join(', ')}.`;
    trait.hidden = false; trait.style.left = `${u * 100}%`; lu.textContent = typo(texte); for (const { x, i } of l) { const r = $(`.d-rond[data-i="${x.i}"]`, zone); r.style.left = `${X_(x.t[i])}%`; r.style.top = `${Y(x.y[i])}%`; } champ.setAttribute('aria-valuenow', Math.round(u * 100)); champ.setAttribute('aria-valuetext', lu.textContent);
  };
  const lacher = () => { trait.hidden = true; lu.textContent = typo(depart); u = 1; for (const x of F) { const r = $(`.d-rond[data-i="${x.i}"]`, zone); r.style.left = '100%'; r.style.top = `${Y(x.fin)}%`; } };
  const auDoigt = (e) => { const b = champ.getBoundingClientRect(); lire((e.clientX - b.left) / b.width); };
  champ.addEventListener('pointermove', auDoigt); champ.addEventListener('pointerdown', auDoigt); champ.addEventListener('pointerleave', lacher); champ.addEventListener('blur', lacher);
  champ.addEventListener('keydown', (e) => { const s = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key], n = Math.max(...F.map((x) => x.t.length)) - 1; if (s) lire(u + s * Math.max(1, Math.round(n / 60)) / n); else if (e.key === 'Home') lire(0); else if (e.key === 'End') lire(1); else if (e.key === 'Escape') lacher(); else return; e.preventDefault(); e.stopPropagation(); });
}

/** La carte entière, posée sous la réponse. */
export function dessiner(d, actifs, c) {
  const X = reunir(actifs), sec = brut(c), n = X.length; let k = 'a';
  poser(d, `<div class="n-cmp" data-n="${n}" data-niveau="${+c.niveau}"><div class="cmp-tete"><ul class="cmp-qui">${X.map((x) => `<li data-i="${x.i}"><button type="button" data-vers="actif/${x.a.id}">${jeton(x.a)}<span><b>${esc(x.a.n)}</b><small><i class="cmp-trait"></i>${prixDe(x.a)}</small></span></button></li>`).join('')}</ul><div class="seg" role="group" aria-label="Période des courbes">${PERIODES.map(([id, nom]) => `<button type="button" data-cmp-k="${id}" aria-pressed="${id === k}">${nom}</button>`).join('')}</div></div><div class="cmp-graphe"></div><p class="cmp-guide">Touchez une ligne : elle s’explique.</p><div class="cmp-rangs">${rangees(X, c)}</div><p class="cmp-non"><b>Ce que ça ne dit pas.</b> ${neDitPas(X, c)}</p></div>`);
  const carte = $('.n-cmp', d), tracer = () => grapher(carte, X, k, sec); requestAnimationFrame(tracer);
  carte.addEventListener('click', (e) => { const b = e.target.closest('[data-cmp-k]'); if (!b) return; k = b.dataset.cmpK; for (const x of $$('[data-cmp-k]', carte)) x.setAttribute('aria-pressed', x === b); tracer(); });
}
