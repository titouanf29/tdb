// Nord guide : quoi regarder sur un actif, et dans quel ordre. Cinq arrêts, puis le score. Les mêmes arrêts s'écrivent sous la courbe, avec un dessin, et se montrent sur la courbe, où Nord marche.
// Les nombres viennent du dossier (backend/api/services/dossier_actif.py) et des bougies d'un jour. On dit ce qui est et ce qui a été ; jamais ce qui va arriver, jamais quoi faire.
import { esc, borne } from './commun.js';
import { prixDe } from '../mondes.js';
import { nb, pct } from './nombres.js';
import { bougies, origine } from './moteur.js';
import { INDICS, reperesDe, ligneDoree, sujet, visite } from './reperes.js';
import { ouIlEnEst, agite, enArgent, bientot, direRendezVous, voisins, demiTour, le } from './lecture.js';
import { scoreDe } from './score-dit.js';
import { compteDit } from './score.js';

const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'], fois = (n) => `${['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'][n] || n} fois`, maj = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const petit = (s) => (/^(Le |La |L’(?!Oréal))/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s), EXEMPLE = 'Avec un compte, ses vraies dates s’affichent ici : résultats, dividende, décisions de taux.';
const FAIT = { haut: ['la hausse a calé', 'La hausse a calé ici'], bas: ['la baisse s’est arrêtée', 'La baisse s’est arrêtée ici'], deux: ['le prix a fait demi-tour', 'Déjà fait demi-tour ici'] };
const jourCourt = (iso) => { const [, m, j] = iso.split('-').map(Number); return `${j === 1 ? '1er' : j} ${MOIS[m - 1]}`; };

/* ---------- les dessins : les vraies bougies de l'actif, en petit ---------- */
const L = 260, H = 104, f1 = (v) => v.toFixed(1), chemin = (l, x, y) => { let d = '', la = false; for (let i = 0; i < l.length; i++) { if (l[i] === null || l[i] === undefined) { la = false; continue; } d += `${la ? 'L' : 'M'}${f1(x(i))} ${f1(y(l[i]))}`; la = true; } return d; };
const cadreDe = (l, bas = 10, haut = 10) => { const mi = Math.min(...l), ma = Math.max(...l); return (v) => haut + (ma - v) / (ma - mi || 1) * (H - haut - bas); };
function direction(S, de, M) { const c = S.c.slice(de), m = M.slice(de), y = cadreDe([...c, ...m.filter((v) => v !== null)]), x = (i) => 4 + i / (c.length - 1) * (L - 14); return `<svg class="rg-dessin" viewBox="0 0 ${L} ${H}" aria-hidden="true"><path class="rg-moy" d="${chemin(m, x, y)}"/><path class="rg-prix" d="${chemin(c, x, y)}"/><circle class="rg-ici" cx="${f1(x(c.length - 1))}" cy="${f1(y(c[c.length - 1]))}" r="6"/></svg>`; }
// chaque barre : ce que le prix a parcouru ce jour-là, du plus bas au plus haut
function secousses(S, d) { const n = 24, l = []; for (let i = S.n - n; i < S.n; i++) l.push((S.h[i] - S.l[i]) / S.c[i] * 100); const o = d.agitation.ordinaire, M = Math.max(...l, o * 1.3), y = (v) => H - 4 - v / M * (H - 12), p = L / n; return `<svg class="rg-dessin" viewBox="0 0 ${L} ${H}" aria-hidden="true">${l.map((v, i) => `<rect class="${v > o * 1.25 ? 'rg-fort' : 'rg-barre'}" x="${f1(i * p + 1.5)}" width="${f1(p - 3)}" y="${f1(y(v))}" height="${f1(H - 4 - y(v))}" rx="2.5"/>`).join('')}<path class="rg-seuil" d="M0 ${f1(y(o))}H${L}"/></svg>`; }
function paliers(S, de, P, a) { const c = S.c.slice(de), l = [P.haut, P.bas].filter(Boolean), y = cadreDe([...c, ...l.map((x) => x.prix)], 14, 20), x = (i) => 4 + i / (c.length - 1) * (L - 14); return `<svg class="rg-dessin" viewBox="0 0 ${L} ${H}" aria-hidden="true"><path class="rg-fond" d="${chemin(c, x, y)}"/>${l.map((v) => `<path class="rg-palier" d="M0 ${f1(y(v.prix))}H${L}"/><text x="2" y="${f1(v === P.haut ? y(v.prix) - 6 : y(v.prix) + 16)}">${esc(prixDe(a, v.prix))}</text>`).join('')}<circle class="rg-ici" cx="${f1(x(c.length - 1))}" cy="${f1(y(c[c.length - 1]))}" r="6"/></svg>`; }
// avant un rendez-vous, le prix attend ; après, il part d'un côté ou de l'autre, et personne ne sait lequel
const rendezVous = (mot) => `<svg class="rg-dessin" viewBox="0 0 ${L} ${H}" aria-hidden="true"><path class="rg-seuil" d="M126 24V100"/><path class="rg-fond" d="M126 63L148 44L160 52L186 26L202 35L252 10"/><path class="rg-fond" d="M126 63L148 80L160 71L186 92L202 84L252 101"/><path class="rg-prix" d="M4 61L22 67L38 58L56 65L74 57L92 66L110 59L126 63"/><circle class="rg-ici" cx="126" cy="63" r="6"/><text x="126" y="13" text-anchor="middle">${mot}</text></svg>`;
/** Du plus bas au plus haut, et où l'on en est. an : { haut, bas, place, entiere }. */
export const regle = (a, an) => `<div class="an-annee" style="--k:${borne(an.place / 100, .02, .98)}"><i></i><dl><div><dt>Au plus bas${an.entiere ? ' de l’année' : ''}</dt><dd>${esc(prixDe(a, an.bas))}</dd></div><div><dt>Au plus haut</dt><dd>${esc(prixDe(a, an.haut))}</dd></div></dl></div>`;

/* ---------- les arrêts ---------- */
export const place = (k) => (k >= 200 / 3 ? 'plutôt vers le haut' : k <= 100 / 3 ? 'plutôt vers le bas' : 'à peu près au milieu');
const jourDe = (S, iso) => { const t = Date.parse(iso); let i = S.n - 1; while (i > 0 && S.t[i] > t + 432e5) i--; return i; };
/** Les arrêts de cet actif, dans l'ordre : { id, titre, dit, dessin, surLaCourbe, montre: { de, i0, i1, zones, courbes, lignes, humeur } }. simple : les mots de tous les jours, ou ceux du métier. */
export function arrets(a, d, simple) {
  const S = bougies(a.id), n = S.n, px = (v) => prixDe(a, v), nom = petit(sujet(a)), an = d.annee, unAn = Math.max(0, origine(S, 'a') + 1), trois = Math.max(0, n - (a.monde === 'crypto' ? 90 : 64)), M = ligneDoree(a, 'j'), l = [], signe = d.score?.signes[1];
  if (an) { const iB = jourDe(S, an.bas_le), iH = jourDe(S, an.haut_le); l.push({ id: 'prix', titre: 'Le prix', dit: ouIlEnEst(d, nom) || `Le prix est ${place(an.place)} de ce qu’on lui connaît.`, dessin: regle(a, an),
    surLaCourbe: `D’abord, où en est le prix. ${an.entiere ? 'En un an' : 'Depuis qu’il est coté'}, il est allé de ${px(an.bas)} à ${px(an.haut)}. Il est à ${px(d.prix)} : ${place(an.place)}.`, montre: { de: unAn, i0: Math.min(iB, iH), i1: n - 1, lignes: [{ v: an.haut, classe: 'k-palier', nom: 'Plus haut' }, { v: an.bas, classe: 'k-palier', nom: 'Plus bas' }], humeur: 'montre' } }); }
  const m = M[n - 1]; if (m) { const e = (d.prix / m - 1) * 100, sens = signe === '+' ? 1 : signe === '-' ? -1 : signe === '0' ? 0 : Math.sign(e), pas = visite(a).filter((x) => x.i1 !== undefined), loin = `${nb(Math.abs(e), 1)} % ${e >= 0 ? 'au-dessus' : 'en dessous'}`, MM = simple ? 'sa moyenne de 50 jours' : 'la MM50';
    l.push({ id: 'direction', titre: simple ? 'La direction' : 'La tendance', dit: sens ? `Plutôt vers le ${sens > 0 ? 'haut' : 'bas'} : le prix est ${loin} de ${MM}, la ligne ${'bleue'}.` : `Pas de direction nette : le prix colle à ${MM}, la ligne bleue.`, dessin: direction(S, trois, M),
      surLaCourbe: `${pas.map((x, i) => `${i ? 'Là' : 'Ici'}, ça ${x.sens === 'baisse' ? 'descend' : i ? 'remonte' : 'monte'} : ${pct((S.c[x.i1] / S.c[x.i0] - 1) * 100, 1)}. `).join('')}${pas.length ? 'Et maintenant, le' : 'Le'} prix est ${loin} de ${MM}, la ligne dorée. ${sens ? `Plutôt une ${sens > 0 ? 'hausse' : 'baisse'}.` : 'Pas de direction nette.'}`, montre: { de: trois, i0: pas[0]?.i0 ?? trois, i1: n - 1, zones: pas.map((x) => ({ i0: x.i0, i1: x.i1, classe: x.sens })), courbes: [{ vals: M, classe: 'deux' }], humeur: sens < 0 ? 'glisse' : 'grimpe' } }); }
  if (d.agitation?.etat) { const o = d.agitation.ordinaire; l.push({ id: 'agitation', titre: simple ? 'L’agitation' : 'La volatilité', dit: simple ? `${agite(d)} ${enArgent(d)}` : `${nb(o, o < 1 ? 2 : 1)} % un jour ordinaire, du plus bas au plus haut : c’est l’ATR. ${agite(d)}`, dessin: secousses(S, d),
    surLaCourbe: `Un jour ordinaire, le prix parcourt ${nb(o, o < 1 ? 2 : 1)} %, soit ${px(d.prix * o / 100)}. Entre ces deux lignes, c’est son va-et-vient normal${simple ? '' : ' : un stop posé dedans saute souvent pour rien'}.`, montre: { de: Math.max(0, n - 24), i0: Math.max(0, n - 8), i1: n - 1, lignes: INDICS.jour.pose(a).lignes, humeur: d.agitation.etat === 'agite' ? 'surprise' : 'montre' } }); }
  const P = voisins(d), b = P.bas, h = P.haut; { const un = (x, haut) => `${haut ? 'au-dessus' : 'en dessous'}, ${FAIT[demiTour(x)][0]} ${fois(x.touches)} près de ${px(x.prix)}`, dit = b && h ? `${maj(un(b))}. ${maj(un(h, true))}.` : b || h ? `${maj(un(b || h, !b))}. ${b ? 'Au-dessus' : 'En dessous'}, rien de net.` : 'Rien de net : en un an, le prix n’a pas fait demi-tour deux fois au même endroit.', metier = b && h ? `Support à ${px(b.prix)}, touché ${fois(b.touches)}. Résistance à ${px(h.prix)}, touchée ${fois(h.touches)}.` : dit;
    l.push({ id: 'paliers', titre: simple ? 'Les paliers' : 'Support et résistance', dit: simple ? dit : metier, dessin: paliers(S, unAn, P, a), surLaCourbe: `${b || h ? 'Des prix où il a déjà fait demi-tour. ' : ''}${simple ? dit : metier}${b || h ? ' Rien ne l’oblige à recommencer.' : ''}`,
      montre: { de: unAn, i0: Math.min(...[b, h].filter(Boolean).map((x) => jourDe(S, x.dernier)), n - 20), i1: n - 1, lignes: [h && { v: h.prix, classe: 'k-palier', nom: simple ? FAIT[demiTour(h)][1] : 'Résistance' }, b && { v: b.prix, classe: 'k-palier', nom: simple ? FAIT[demiTour(b)][1] : 'Support' }].filter(Boolean), humeur: 'montre' } }); }
  const r = reperesDe(a), x = bientot(d), rdv = direRendezVous(x), attend = d.attend.includes('rendez_vous') && !x;
  l.push({ id: 'suite', titre: 'Ce qui peut le secouer', dit: d.exemple ? `D’habitude : ${r.bouge}.` : attend ? 'Je regarde son agenda…' : `${rdv.t} ${rdv.s}`, piege: r.piege, dessin: rendezVous(x && !d.exemple ? jourCourt(x.quand) : 'L’annonce'), note: d.exemple ? EXEMPLE : '',
    surLaCourbe: `Ce qui le secoue d’habitude : ${r.bouge}. ${x && !d.exemple ? `Prochaine date : ${x.jours === 0 ? 'aujourd’hui' : x.jours === 1 ? 'demain' : `le ${le(x.quand)}`}.` : 'Ça se lit dans la presse et dans l’agenda.'}`, montre: { de: trois, i0: n - 1, i1: n - 1, humeur: 'cherche' } });
  return l;
}
/** Le dernier arrêt, sur la courbe seulement : le tout ensemble. */
export function conclusion(a, d) {
  const s = d.score && scoreDe(d.score.signes), S = bougies(a.id), montre = { de: Math.max(0, S.n - (a.monde === 'crypto' ? 90 : 64)), i0: S.n - 1, i1: S.n - 1, courbes: [{ vals: ligneDoree(a, 'j'), classe: 'deux' }], humeur: 'fier' };
  return { id: 'score', titre: 'Et le tout ensemble', score: s, surLaCourbe: s ? `${compteDit(s)} Ça dit où il en est. Pas où il va : demain, personne ne le sait.` : 'Trop peu de jours connus pour un score. Et demain ? Personne ne le sait.', montre, fin: 1 };
}

/** Les arrêts, écrits sous la courbe : un dessin, une phrase, et « Montrez-moi ». */
export function carteRegarder(a, d) {
  return `<section class="carte rg-carte"><div class="rg-tete"><h2>Ce qu’il faut regarder</h2><p>Dans cet ordre. Touchez un bouton, et je vous le montre sur la courbe.</p></div><ol class="rg-l">${arrets(a, d, true).map((x) => `<li data-arret="${x.id}"><div class="rg-vue">${x.dessin}</div><div class="rg-mots"><h3>${x.titre}</h3><p>${esc(x.dit)}</p>${x.piege ? `<p class="rg-piege"><b>Le piège.</b> ${esc(x.piege)}</p>` : ''}${x.note ? `<p class="doux">${x.note}</p>` : ''}</div><button type="button" class="bouton encre petit" data-montre="${x.id}" aria-label="Montrez-moi : ${x.titre}">Montrez-moi</button></li>`).join('')}</ol></section>`;
}
