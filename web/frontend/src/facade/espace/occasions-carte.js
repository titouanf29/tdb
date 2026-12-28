// Ce que le scanner montre d'un actif : de quel côté une position est possible, pourquoi (la tendance, l'actualité, le score), et ce qu'il faut savoir avant. Une carte par actif, ou une ligne du tableau pour qui trade déjà.
// Les phrases viennent de occasions-dit.js, le tri de occasions-tri.js. E : ce que l'on regarde, { c, o : la demande (scan.js), J : le jour choisi (plage.js), ou null }.
import { citer, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe } from '../mondes.js';
import { placesDe, retardAnnonce } from '../../lib/seances.ts';
import { nb, pct, teint } from './compte.js';
import { bougies, frais, origine, recue, taxe } from './moteur.js';
import { seanceDite } from './reperes.js';
import { epure } from './simple.js';
import { seanceDe } from '../donnees/tableau.js';
import { symboleDe } from '../donnees/symboles.js';
import { scoreIci } from '../donnees/signes.js';
import { tour } from './score.js';
import { COLONNES, SCORE, optsActifs, suiteDe } from './tous.js';
import { enCouleur } from './poste.js';
import { dOrdinaire, mouvement } from './occasions-tri.js';
import { direDans, direPlage, direSaBourse, ecrirePlage, versOrdre } from './plage.js';
import { POSITION, aSavoir, direRaisons, raisons } from './occasions-dit.js';

const grand = (t) => t.charAt(0).toUpperCase() + t.slice(1), sensDe = (s) => (s > 0 ? 'hausse' : s < 0 ? 'baisse' : 'plat'), FLECHE = { hausse: 'monte', baisse: 'baisse', plat: 'egal' };
export const quandDe = (c, x) => (c.vrai ? seanceDe(x.l) || 'aujourd’hui' : seanceDite(x.a));
const optsDe = ({ c, o }, x) => ({ duree: o.duree, simple: epure(c), quand: quandDe(c, x) });
// entrer puis sortir, en % : deux ordres, et la taxe française sur un achat que l'on garde plus d'une journée
const couts = (id, sens, duree) => { const t = sens > 0 && duree !== 'jour' ? taxe(id, 'j') : 0; return { cout: (2 * frais(id) + t) * 100, taxe: t > 0 }; };
// de combien il bouge d'ordinaire : entre les deux heures choisies, ou sur la durée
const plageDe = ({ J }, x) => (J && x.o ? { dit: grand(direDans(J)), o: x.o } : null), ordinaireDe = (E, x) => plageDe(E, x)?.o ?? dOrdinaire(x.l, E.o.duree);

const pastille = (s, ic) => `<i class="sc-marque" data-sens="${sensDe(s)}" aria-hidden="true">${icone(ic || FLECHE[sensDe(s)])}</i>`;
const article = (t) => (t.lien ? ` <a href="${esc(t.lien)}" target="_blank" rel="noopener noreferrer">Lire l’article<span class="invisible">, nouvel onglet</span></a>` : ''), dOu = (t) => (t.source ? `${esc(t.source)}, ${t.h}.` : 'Titre d’exemple.');
/** Où un titre est paru : son journal, son heure, son lien. */
export const paru = (t) => `<small>${dOu(t)}${article(t)}</small>`;
/** Un titre de la page Presse se cite. Une dépêche lue pour ce seul actif se dit avec nos mots : le titre reste chez celui qui l'a écrit. */
export const lien = (t) => `${t.depeche ? `<p>${esc(t.quoi)}</p>` : `<q>${esc(citer(t.t))}</q>`}${paru(t)}`;

/* ---------- les raisons, et ce qu'il faut savoir avant ---------- */
const uneRaison = (f) => `<li>${pastille(f.sens)}<div><p class="oc-r"><span>${f.nom}</span> <b>${esc(f.dit)}</b></p>${f.t ? `<p>${esc(f.t)}</p>` : ''}${(f.titres || []).map(lien).join('')}</div></li>`;
// sa Bourse et le retard de ses prix ne comptent que sur une journée ; la carte du jour dit déjà les heures du marché que l'on regarde
// un nom que l'on a tapé peut dormir ces jours-ci : la carte dit alors de quel jour elle parle
const saBourse = ({ c, o, J }, { a }, deux) => {
  if (o.duree !== 'jour') return {}; const s = symboleDe(a.id), p = placesDe(s), qui = a.monde === 'or' || a.monde === 'devises' ? 'Son marché est fermé' : 'Sa Bourse est fermée'; if (!J) return deux && p.length ? { place: `${qui} à ces heures-là.` } : {};
  const dit = deux || o.marche !== a.monde ? direSaBourse(a.monde, p, J) : ''; return { place: deux && J.k && p.length ? `${qui} d’ici là : ces chiffres sont pour ${J.nom}. ${dit}`.trim() : dit, retard: c.vrai ? retardAnnonce(s) : 0 };
};
const avant = (E, r, x, k, plus) => `<ul>${aSavoir(r, { ...k, ...couts(x.a.id, plus.deux ? 1 : r.sens, E.o.duree), plage: plageDe(E, x), ...saBourse(E, x, plus.deux), ...plus }).map((t) => `<li>${pastille(t.sens, t.sens ? '' : 'attention')}<div><p>${esc(t.t)}</p></div></li>`).join('')}</ul>`;

/* ---------- ce que le prix vient de faire, ce qu'il fait d'ordinaire, et ce que coûte l'aller-retour : trois barres, une seule échelle ---------- */
function barres(E, r, x, quand) {
  const { duree, plage } = E.o, p = mouvement(x.l, duree), m = ordinaireDe(E, x), { cout, taxe: t } = couts(x.a.id, r.sens || 1, duree), max = Math.max(Math.abs(p || 0), m, cout) || 1, chiffre = (v) => `${nb(v, v < 1 ? 2 : 1)}\u202f%`;
  const une = (nom, v, dit, k) => `<div class="${k}"><dt>${nom}</dt><dd><i style="--v:${Math.max(2.5, Math.abs(v) / max * 100).toFixed(1)}%"></i><span>${dit}</span></dd></div>`;
  return `<dl class="oc-barres">${p === null ? '' : une({ jour: grand(quand), semaine: 'En une semaine', mois: 'En un mois' }[duree], p, pct(p, 1), teint(p))}${une(`D’ordinaire${E.J ? `, ${E.J.encours ? direDans(E.J) : direPlage(plage)}` : ''}`, m, chiffre(m), 'dos')}${une(t ? 'Les frais et la taxe' : 'Les frais, aller et retour', cout, chiffre(cout), 'prix')}</dl>`;
}
// Ses dernières clôtures : en couleur, la durée choisie. La place est gardée tant que ses jours ne sont pas là.
const VUE = { jour: 23, semaine: 46, mois: 92 }, leJour = (t) => new Date(t).toISOString().slice(0, 10);
export function dessin({ c, o }, x) {
  const id = x.a.id, S = c.vrai ? recue(id, 'j') || recue(id, 'a') : bougies(id), p = mouvement(x.l, o.duree); if (!S || S.n < 30 || p === null) return '';
  const v = S.c.slice(), t = S.t.slice(), neuf = c.vrai && x.l.seance && leJour(x.l.seance) > leJour(t[S.n - 1]); if (neuf) { v.push(x.l.prix); t.push(x.l.seance); } else v[S.n - 1] = x.l.prix; const n = v.length, de = Math.max(0, o.duree === 'jour' ? n - 2 : origine({ t, n }, o.duree === 'semaine' ? 's' : 'm'));
  const deb = Math.max(0, n - VUE[o.duree]), vus = v.slice(deb), mi = Math.min(...vus), e = Math.max(...vus) - mi || 1, L = 240, H = 84, X = (i) => (i - deb) * L / (n - 1 - deb), Y = (i) => 7 + (H - 14) * (1 - (v[i] - mi) / e), bout = (a, b) => { let d = ''; for (let i = a; i <= b; i++) d += `${d ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(i).toFixed(1)}`; return d; }, fin = bout(de, n - 1);
  return `<svg viewBox="0 0 ${L} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="oc-aire" d="${fin}L${L} ${H}L${X(de).toFixed(1)} ${H}Z"/><path class="oc-avantlui" d="${bout(deb, de)}"/><path class="oc-lui" d="${fin}"/></svg><i style="top:${(Y(n - 1) / H * 100).toFixed(1)}%"></i>`;
}
// sur une journée, l'ordre part avec les heures choisies : la position se referme à la fin (a-l-heure.js)
const heuresDe = (o) => (o.duree === 'jour' ? o.plage : null);
export const gestes = (a, sens, o, plus) => `<div class="oc-gestes">${(plus ? [sens || 1, -(sens || 1)] : [sens]).map((s, i) => `<button type="button" class="bouton petit${i ? ' encre' : ''}" data-vers="${esc(versOrdre(a.id, s, heuresDe(o)))}">M’entraîner à la ${sensDe(s)}</button>`).join('')}<button type="button" class="lien-simple" data-vers="actif/${esc(a.id)}">Voir l’analyse</button></div>`;

/** Une carte. plus : la personne a demandé cet actif elle-même ; on ne choisit pas son côté, et les deux boutons sont là. deja : ce qui a été dit plus haut et vaut pour toute la liste. */
export function corps(E, r, plus, deja) {
  const { x } = r, { a } = x, k = optsDe(E, x), s = scoreIci(a.id), R = raisons(r, { ...k, s, exemple: !E.c.vrai });
  return `<div class="oc-tete"><h3 class="oc-nom"><button type="button" data-vers="actif/${esc(a.id)}">${tour(s, jeton(a))}<b>${esc(a.n)}</b></button></h3>${plus ? '' : `<p class="oc-cote" data-sens="${sensDe(r.sens)}">${icone(r.sens > 0 ? 'monte' : 'baisse')}${POSITION[r.sens][0]}</p>`}<p class="oc-prix"><b>${prixDe(a, x.l.prix)}</b></p></div>
    <div class="oc-zones"><div class="oc-montre"><div class="oc-dessin ${teint(mouvement(x.l, E.o.duree) || 0)}" data-oc-trait="${esc(a.id)}">${dessin(E, x)}</div>${barres(E, r, x, k.quand)}</div>
    <div class="oc-vu"><h4>${plus ? 'Ce que j’ai vu' : direRaisons(R)}</h4><ul>${R.l.map(uneRaison).join('')}</ul></div>
    <div class="oc-avant"><h4>À savoir avant</h4>${avant(E, r, x, k, { deja, deux: !!plus, n: epure(E.c) ? 1 : 2 })}</div>${gestes(a, r.sens, E.o, plus)}</div>`;
}
/** Les cartes de la liste. par : combien s'ouvrent à la fois ; ce qui vaut pour tous se redit dans chaque lot. */
export const cartes = (E, R, par) => { let deja; return R.map((r, i) => { if (i % par === 0) deja = new Set(); return `<article class="carte oc-carte" aria-label="${esc(r.x.a.n)}, ${POSITION[r.sens][0].toLowerCase()}">${corps(E, r, false, deja)}</article>`; }).join(''); };

/* ---------- le tableau de qui trade déjà ----------
   Au téléphone, le côté se lit sous le nom, et le prix dans la ligne ouverte : il reste la place du mouvement, du score, et d'une colonne au choix. */
const cote = (s) => `<span class="oc-sens" data-sens="${sensDe(s)}">${icone(s > 0 ? 'monte' : 'baisse')}${POSITION[s][1]}</span>`, tel = () => matchMedia('(max-width:820px)').matches, absolu = (x, o) => Math.abs(mouvement(x.l, o.duree) ?? 0) / x.l.atr;
const colonnes = ({ o, J }) => [{ ...COLONNES[0], html: (x) => COLONNES[0].html(x).replace(/<\/small><\/span>$/, `</small>${cote(x.r.sens)}</span>`) }, ...(tel() ? [] : [COLONNES[1], { id: 'cote', nom: 'Position', dit: 'Le côté où va ce qui sort de l’ordinaire', v: (x) => x.r.sens, html: (x) => cote(x.r.sens) }]),
  { id: 'mv', nom: { jour: 'Jour', semaine: '1 sem.', mois: '1 mois' }[o.duree], tel: true, dit: 'Variation sur la durée choisie', v: (x) => mouvement(x.l, o.duree), html: (x) => enCouleur(mouvement(x.l, o.duree), 1) },
  { id: 'xatr', nom: '× ATR', dit: 'Ce mouvement, compté en amplitudes d’une journée ordinaire', v: (x) => absolu(x, o), html: (x) => nb(absolu(x, o), 1) },
  ...(J ? [{ id: 'fen', nom: `${ecrirePlage(o.plage)} h`, dit: 'Ce qu’il bouge d’ordinaire entre ces deux heures, dans un sens ou dans l’autre', v: (x) => x.r.x.o, html: (x) => `${nb(x.r.x.o, x.r.x.o < 1 ? 2 : 1)}\u202f%` }] : []),
  COLONNES.find((k) => k.id === 'vol'), COLONNES.find((k) => k.id === 'rsi'), SCORE,
  { id: 'presse', nom: 'Presse', dit: 'Titres récents qui en parlent, et de quel côté ils penchent', v: (x) => x.t.length, html: (x) => { const s = Math.sign(x.t.reduce((n, t) => n + t.sens * t.force, 0)); return x.t.length ? `<span class="oc-titres" data-sens="${sensDe(s)}">${x.t.length}${icone(FLECHE[sensDe(s)])}</span>` : x.r.x.lue === false ? '<span class="tb-rien" aria-label="pas encore lue">…</span>' : '<span class="tb-rien" aria-label="aucun titre">·</span>'; } },
  { id: 'pts', nom: 'Points', dit: 'Ce que la règle de tri lui donne. Elle range, elle ne prédit rien', v: (x) => x.r.total, html: (x) => nb(x.r.total, 1) }];
export const optsOcc = (E, ctx, R) => optsActifs(ctx, { id: 'occasions', nom: 'Ce qui sort de l’ordinaire', colonnes: colonnes(E), lignes: R.map((r) => ({ a: r.x.a, l: r.x.l, t: r.x.t, r })), tri: ['pts', -1], la: 'xatr', max: 15,
  plus: (d, x) => {
    const h = document.createElement('div'), g = document.createElement('div'), k = optsDe(E, x), dire = () => { const R1 = raisons(x.r, { ...k, s: scoreIci(x.a.id), exemple: !E.c.vrai }); poser(h, `<div><h4>${direRaisons(R1)}</h4><ul>${R1.l.map(uneRaison).join('')}</ul></div><div><h4>À savoir avant</h4>${avant(E, x.r, x.r.x, k, {})}</div>`); };
    h.className = 'oc-plus'; dire(); d.append(h, g); if (x.r.x.lue === false) E.lire?.(x).then((neuf) => { if (neuf && h.isConnected) dire(); }); // ses nouvelles n'avaient pas été demandées
    return suiteDe(g, x.a, ctx, x.r.sens, heuresDe(E.o));
  } });
