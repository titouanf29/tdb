// Vos stratégies, pour qui trade déjà : la courbe du compte et ses creux, seize chiffres, la grille du stop et de l'objectif, chaque essai. Presque pas de phrases.
import { $, $$, esc, poser, typo, calme } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, teintes } from '../mondes.js';
import { lireBougies } from '../donnees/cours.js';
import { monde, actif, euros, signe, pct, nb, teint } from './compte.js';
import { rejouer, auHasard, maintenant, manque, suite, vite, SANS, SansCours } from './moteur.js';
import { chandelles, quandCourt } from './bougies.js';
import { table, monterTable } from './table.js';
import { facteur } from './poste.js';
import { liste } from './choisir.js';
import { siennes, active, coursDe, presente, copie, temps, recul, enListe, enBref, TAILLE, tarifDe, veille, veiller, choisir, changer, libre, MAX } from './strategie.js';
import { enSerie, anciennes, monterAnciennes, monterListe, SOURCE } from './strategies.js';

const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', ATTEND = '<span class="tb-rien">…</span>', ou = (v, f) => (v === null || v === undefined || Number.isNaN(v) ? RIEN : f(v));
const ISSUES = { but: 'Objectif', stop: 'Stop', suivi: 'Stop suiveur', signal: 'Signal', duree: 'Durée', soir: 'Fin de séance', cours: 'Ouvert' };
const enR = (v, d = 2) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), d)}\u202fR`, taux = (v) => (v / 10000 - 1) * 100, couleur = (v, d = 1) => `<span class="${teint(v)}">${pct(v, d)}</span>`, moinsPct = (v) => (v > .05 ? `−${nb(v, 1)}\u202f%` : `0\u202f%`);
const nombre = (v) => nb(v, v % 1 ? (v * 10 % 1 ? 2 : 1) : 0), dire2 = (stop, but) => `stop ${nombre(stop)} ATR, ${but >= SANS ? 'sans objectif' : `objectif ${nombre(but)} R`}`;

/* ---------- les rejeux, gardés tant que ni la règle ni les cours n'ont changé ---------- */
const gardes = new Map();
/** Le rejeu d'une stratégie. attend : ses bougies arrivent ; r nul : aucun de ses actifs n'a ces bougies. */
export function jouee(s) {
  const l = coursDe(s); if (l.some(([id, b]) => manque(id, b))) return { attend: true, r: null };
  try { const cle = JSON.stringify({ ...s, n: 0, nom: '', versions: 0, veille: 0 }), S = presente(s).actifs.map((id) => suite(id, s.bougie)), g = gardes.get(cle); if (g && g.S.length === S.length && g.S.every((x, i) => x === S[i])) return g; const x = { S, r: rejouer(s) }; if (gardes.size > 160) gardes.clear(); gardes.set(cle, x); return x; } catch (e) { if (!(e instanceof SansCours)) throw e; return { r: null }; }
}

/* ---------- ce que disent la courbe et les essais ---------- */
const JOUR = 864e5, enDuree = (ms) => { const j = ms / JOUR; if (j < 1.5) return `${Math.max(1, Math.round(ms / 36e5))}\u00a0h`; if (j < 75) return `${Math.round(j)}\u00a0j`; const m = Math.round(j / 30.4); return m < 24 ? `${m}\u00a0mois` : `${nb(j / 365.25, 1)}\u00a0ans`; };
// sous le plus haut : la profondeur à chaque instant, le pire creux, et le temps le plus long sans nouveau sommet
function creux(r) {
  const l = r.courbe, n = l.length, sous = new Array(n); let haut = 0, h0 = 0, pire = 0, de = 0, a = 0, long = 0; for (let i = 0; i < n; i++) { if (l[i] >= haut) { long = Math.max(long, r.t[i] - r.t[h0]); haut = l[i]; h0 = i; } const d = (l[i] / haut - 1) * 100; sous[i] = d; if (d < pire) { pire = d; de = h0; a = i; } } long = Math.max(long, r.t[n - 1] - r.t[h0]);
  return { sous, pire: -pire, de, a, long };
}
const detail = new WeakMap();
export function mesurer(s, r) {
  let m = detail.get(r); if (m) return m; const f = r.essais.filter((e) => e.issue !== 'cours'), g = f.filter((e) => e.r > 0), p = f.filter((e) => e.r <= 0), moy = (l) => (l.length ? l.reduce((t, e) => t + e.r, 0) / l.length : null), n = r.courbe.length, ans = (r.t[n - 1] - r.t[0]) / (365.25 * JOUR), rapide = vite(s.bougie);
  let su = 0, su2 = 0; for (let i = 1; i < n; i++) { const x = r.courbe[i] / r.courbe[i - 1] - 1; su += x; su2 += x * x; } const mo = su / (n - 1), ec = Math.sqrt(Math.max(0, su2 / (n - 1) - mo * mo)), parAn = (n - 1) / Math.max(.05, ans);
  const pris = new Uint8Array(n); for (const e of r.essais) for (let k = Math.max(0, e.k0 - r.debut); k <= Math.min(n - 1, e.k1 - r.debut); k++) pris[k] = 1; let dedans = 0; for (const x of pris) dedans += x;
  const gm = moy(g), pm = moy(p); m = { faits: f.length, gm, pm, ans, tcam: rapide || ans < .9 ? null : ((r.fin / 10000) ** (1 / ans) - 1) * 100, sharpe: ec && !rapide && ans > .9 ? mo / ec * Math.sqrt(parAn) : null, exposition: dedans / n * 100, equilibre: gm && pm !== null && gm - pm > 0 ? -pm / (gm - pm) * 100 : null, creux: creux(r), hasard: undefined }; detail.set(r, m); return m;
}
const une = (t, v, dit = '', k = '') => `<div><dt>${t}</dt><dd class="${k}">${v}${dit ? `<small>${dit}</small>` : ''}</dd></div>`;
function chiffres(s, r) {
  const m = mesurer(s, r), T = taux(r.fin), G = taux(r.finGarde); if (m.hasard === undefined) m.hasard = auHasard(s, r); const h = m.hasard, seances = vite(s.bougie) ? new Set(r.t.map((t) => Math.floor(t / JOUR))).size : 0;
  return `<dl class="p-stats bc-stats">${une('Résultat', pct(T, 1), '', teint(T))}${une('Conserver', pct(G, 1))}
    ${vite(s.bougie) ? une('Séances', nb(seances, 0)) + une('Essais par séance', nb(r.faits / Math.max(1, seances), 1)) : une('Par an', ou(m.tcam, (v) => pct(v, 1))) + une('Sharpe', ou(m.sharpe, (v) => (v < 0 ? '−' : '') + nb(Math.abs(v), 2)))}
    ${une('Creux max', moinsPct(r.creux))}${une('Plus long creux', enDuree(m.creux.long))}
    ${une('Essais', nb(r.faits, 0), r.cours ? `${r.cours} ouvert${r.cours > 1 ? 's' : ''}` : '')}${une('Réussite', r.faits ? `${nb(r.gagnes / r.faits * 100, 0)}\u202f%` : RIEN, m.equilibre === null ? '' : `équilibre ${nb(m.equilibre, 0)}\u202f%`)}
    ${une('Facteur de profit', ou(facteur(r), (v) => nb(v, 2)))}${une('Espérance', r.faits ? enR(r.moy) : RIEN, r.faits > 1 ? `± ${nb(r.haut - r.moy, 2)}` : '', r.faits ? teint(r.moy) : '')}
    ${une('Gain moyen', ou(m.gm, enR))}${une('Perte moyenne', ou(m.pm, enR))}
    ${une('Pertes de suite', nb(r.serie, 0))}${une('Exposition', `${nb(m.exposition, 0)}\u202f%`)}
    ${une('Frais payés', euros(r.couts, 0))}${une('Mieux que le hasard', h ? `${nb(h.rang, 0)}<small>fois sur 100</small>` : RIEN)}</dl>`;
}

/* ---------- année par année, semaine par semaine, ou jour par jour ---------- */
const JJ = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }), beau = (t) => new Date(t).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', timeZone: 'UTC' }).replace(/^1 /, '1er ');
const PAS = { s: ['Par année', 'Année'], j: ['Par année', 'Année'], q: ['Par semaine', 'Semaine'], m: ['Par jour', 'Jour'] };
function tranches(s, r) {
  const l = [], cle = (t) => { if (!vite(s.bougie)) { const a = new Date(t).getUTCFullYear(); return [a, String(a)]; } const d = Date.parse(JJ.format(t) + 'T00:00:00Z'); if (s.bougie === 'm') return [d, beau(d)]; const lundi = d - (new Date(d).getUTCDay() + 6) % 7 * JOUR; return [lundi, `Du ${beau(lundi)}`]; };
  let la = null; r.t.forEach((t, i) => { const [k, nom] = cle(t); if (!la || la.k !== k) { la = { k, nom, i0: i, i1: i }; l.push(la); } la.i1 = i; });
  for (const x of l) { const a = Math.max(0, x.i0 - 1), c = r.courbe, g = r.garde; let haut = c[a], cr = 0; for (let i = x.i0; i <= x.i1; i++) { haut = Math.max(haut, c[i]); cr = Math.max(cr, 1 - c[i] / haut); } x.res = (c[x.i1] / (x.i0 ? c[a] : 10000) - 1) * 100; x.garde = (g[x.i1] / (x.i0 ? g[a] : 10000) - 1) * 100; x.creux = cr * 100; x.n = r.essais.filter((e) => e.k0 - r.debut >= x.i0 && e.k0 - r.debut <= x.i1).length; }
  return l;
}
const optsTranches = (s, r) => ({ id: 'bc-tranches', nom: PAS[s.bougie][0], la: 'garde', max: 7, colonnes: [{ id: 'nom', nom: PAS[s.bougie][1], sens: -1, v: (x) => x.k, html: (x) => `<b>${x.nom}</b>` }, { id: 'res', nom: 'Stratégie', tel: true, v: (x) => x.res, html: (x) => couleur(x.res) }, { id: 'garde', nom: 'Conserver', v: (x) => x.garde, html: (x) => pct(x.garde, 1) }, { id: 'creux', nom: 'Creux', v: (x) => x.creux, html: (x) => moinsPct(x.creux) }, { id: 'n', nom: 'Essais', v: (x) => x.n, html: (x) => nb(x.n, 0) }], lignes: tranches(s, r).reverse(), cle: (x) => String(x.k) });

/* ---------- actif par actif ---------- */
const parActif = (s, r) => presente(s).actifs.map((id) => { const l = r.essais.filter((e) => e.id === id), f = l.filter((e) => e.issue !== 'cours'); return { a: actif(id), l, f, somme: l.reduce((t, e) => t + e.euros, 0), m: maintenant({ ...s, actifs: [id] }, id), g: f.filter((e) => e.r > 0).length, moy: f.length ? f.reduce((t, e) => t + e.r, 0) / f.length : null }; });
const optsActifs = (s, r) => ({ id: 'bc-actifs', nom: 'Actif par actif', la: 'esp', colonnes: [
  { id: 'nom', nom: 'Actif', sens: 1, v: (x) => x.a.n, html: (x) => `${jeton(x.a)}<span><b>${esc(x.a.n)}</b><small data-px="${x.a.id}">${prixDe(x.a)}</small></span>` },
  { id: 'etat', nom: 'Maintenant', dit: 'Conditions réunies à la dernière bougie', sens: 1, v: (x) => x.m.manque, html: (x) => (x.m.ok ? '<span class="tb-fort">réunies</span>' : `${x.m.oui} sur ${x.m.l.length}`) },
  { id: 'n', nom: 'Essais', v: (x) => x.f.length, html: (x) => nb(x.f.length, 0) }, { id: 'ok', nom: 'Réussite', v: (x) => (x.f.length ? x.g / x.f.length : null), html: (x) => (x.f.length ? `${nb(x.g / x.f.length * 100, 0)}\u202f%` : RIEN) },
  { id: 'fp', nom: 'Facteur', dit: 'Gains divisés par pertes', v: (x) => facteur({ essais: x.l }), html: (x) => ou(facteur({ essais: x.l }), (v) => nb(v, 2)) }, { id: 'esp', nom: 'Espérance', dit: 'Gain moyen d’un essai, en fois le risque', v: (x) => x.moy, html: (x) => ou(x.moy, enR) },
  { id: 'somme', nom: 'Résultat', tel: true, v: (x) => x.somme, html: (x) => `<span class="${teint(x.somme)}">${signe(x.somme, 0)}</span>` },
], lignes: parActif(s, r), cle: (x) => x.a.id, vers: (x) => `actif/${x.a.id}/strategie` });

/* ---------- chaque essai, et son graphique dessous ---------- */
function deplierEssai(d, x, s) {
  const { e, a } = x, S = suite(e.id, s.bougie), fmt = (v) => prixDe(a, v), n = Math.max(d.offsetWidth > 720 ? 90 : 46, Math.round((e.i1 - e.i0) * 1.7)), de = Math.max(0, Math.min(S.n - n, Math.round((e.i0 + e.i1) / 2 - n / 2))), bout = Math.min(S.n, de + n), ligne = (t, v, dit = '') => `<div><dt>${t}</dt><dd>${v}${dit ? `<small>${dit}</small>` : ''}</dd></div>`, loin = (v) => pct((v / e.px - 1) * 100, 1);
  poser(d, `<div class="pk" style="${teintes(monde(a.monde))}"><div class="pk-g"><div class="pk-k"></div></div><div class="pk-d"><dl>${ligne('Entrée', fmt(e.px), quandCourt(S, e.i0, s.bougie))}${ligne(e.issue === 'cours' ? 'Dernier cours' : 'Sortie', fmt(e.sortie), quandCourt(S, e.i1, s.bougie))}${ligne('Stop', fmt(e.stop), loin(e.stop))}${Number.isFinite(e.but) && !libre(s) ? ligne('Objectif', fmt(e.but), loin(e.but)) : ''}${ligne('Montant', euros(e.mise || 0, 0))}</dl><div class="pk-gestes"><button type="button" class="bouton petit" data-vers="actif/${a.id}">Ouvrir la fiche${icone('fleche')}</button></div></div></div>`);
  const g = chandelles($('.pk-k', d), { S, b: s.bougie, de, a: bout, air: bout === S.n ? 2 : 0, axes: true, dec: a.dec, fmt, nom: `Essai sur ${a.n}, ${quandCourt(S, e.i0, s.bougie)}`, position: { i0: e.i0, i1: e.i1, px: e.px, stop: e.stop, but: e.but, sortie: e.sortie, r: e.r, vente: s.sens === 'vente' } });
  return { fermer: () => g.fermer() };
}
const optsEssais = (s, r) => ({ id: 'bc-essais', nom: 'Tous les essais', la: 'eur', max: 10, colonnes: [
  { id: 'nom', nom: 'Entrée', sens: -1, v: (x) => x.t, html: (x) => `<span><b>${x.quand}</b><small>${esc(x.a.n)}</small></span>` },
  { id: 'px', nom: 'Prix', html: (x) => prixDe(x.a, x.e.px) }, { id: 'sortie', nom: 'Sortie', html: (x) => prixDe(x.a, x.e.sortie) }, { id: 'motif', nom: 'Motif', sens: 1, v: (x) => ISSUES[x.e.issue], html: (x) => ISSUES[x.e.issue] },
  { id: 'duree', nom: 'Durée', v: (x) => x.e.i1 - x.e.i0, html: (x) => temps(s.bougie, Math.max(1, x.e.i1 - x.e.i0)) }, { id: 'r', nom: 'R', dit: 'Résultat en fois le risque', tel: true, v: (x) => x.e.r, html: (x) => `<span class="${teint(x.e.r)}">${enR(x.e.r)}</span>` }, { id: 'eur', nom: 'Euros', v: (x) => x.e.euros, html: (x) => signe(x.e.euros, 0) },
], lignes: r.essais.map((e, i) => { const S = suite(e.id, s.bougie); return { e, i, a: actif(e.id), t: S.t[e.i0], quand: `${s.bougie === 's' ? 'Sem. du ' : ''}${quandCourt(S, e.i0, s.bougie)}` }; }).reverse(), cle: (x) => String(x.i), plus: (d, x) => deplierEssai(d, x, s) });

/* ---------- toutes ses stratégies, côte à côte ---------- */
const col = (id, nom, dit, v, f, plus = {}) => ({ id, nom, dit, v: (x) => (x.r && x.r.faits ? v(x.r) : null), html: (x) => (x.attend ? ATTEND : ou(x.r && x.r.faits ? v(x.r) : null, f)), ...plus });
const optsToutes = (c) => { const la = active(c); return { id: 'bc-toutes', nom: 'Vos stratégies', la: 'fp', colonnes: [
  { id: 'nom', nom: 'Stratégie', sens: 1, v: (x) => x.s.nom, html: (x) => `<span><b>${esc(x.s.nom)}</b><small>${x.s === la ? '<em>À l’écran</em>, ' : ''}${monde(x.s.monde).court}, ${TAILLE[x.s.bougie]}${veille(c, x.s) ? ', surveillée' : ''}</small></span>` },
  col('res', 'Résultat', 'Résultat sur la période, frais compris', (r) => taux(r.fin), (v) => couleur(v), { tel: true }), col('garde', 'Conserver', 'Acheter une fois, et garder', (r) => taux(r.finGarde), (v) => pct(v, 1)), col('creux', 'Creux', 'Le plus grand recul du compte', (r) => r.creux, moinsPct),
  col('n', 'Essais', 'Nombre d’essais terminés', (r) => r.faits, (v) => nb(v, 0)), col('fp', 'Facteur', 'Gains divisés par pertes', facteur, (v) => nb(v, 2)), col('esp', 'Espérance', 'Gain moyen d’un essai, en fois le risque', (r) => r.moy, enR),
  { id: 'oter', nom: '<span class="invisible">Retirer</span>', tel: true, html: (x) => `<button type="button" class="rond-clair" data-oter="${x.i}" aria-label="Retirer ${esc(x.s.nom)}">${icone('croix')}</button>` },
], lignes: siennes(c).map((s, i) => ({ s, i, ...jouee(s) })), cle: (x) => String(x.i), vers: (x) => `regles/voir-${x.i}` }; };

/* ---------- la grille : le même rejeu, pour chaque couple stop et objectif ---------- */
const STOPS = { j: [1, 1.5, 2, 2.5, 3, 4], s: [2, 3, 4, 5, 6], q: [2, 3, 4, 5, 6], m: [2, 3, 4, 5, 6] }, BUTS = { j: [1, 1.5, 2, 3, 4, SANS], s: [2, 3, 4, 6, SANS], q: [1, 1.5, 2, 3, SANS], m: [1, 1.5, 2, 3, SANS] };
const avec = (l, v) => [...new Set([...l, v])].sort((x, y) => x - y), axes = (s) => [avec(STOPS[s.bougie], s.stop), avec(BUTS[s.bougie], libre(s) ? SANS : s.but)];
const MESURES = { res: ['Résultat', '%', (r) => taux(r.fin), (v) => (Math.abs(v) < .05 ? '0' : `${v < 0 ? '−' : '+'}${nb(Math.abs(v), Math.abs(v) < 9.95 ? 1 : 0)}`)], esp: ['Espérance', 'R', (r) => (r.faits ? r.moy : null), (v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 2)}`], creux: ['Creux', '%', (r) => -r.creux, (v) => (v > -.05 ? '0' : `−${nb(-v, Math.abs(v) < 9.95 ? 1 : 0)}`)] };
const grille = (s) => { const [L, C] = axes(s); return `<div class="tete-bloc"><h2>Stop et objectif</h2><div class="bc-mesures" role="group" aria-label="Ce que montre la grille">${Object.entries(MESURES).map(([k, [nom, u]], i) => `<button type="button" data-mesure="${k}" aria-pressed="${!i}">${nom}<small>${u}</small></button>`).join('')}</div></div>
  <table class="bc-grille"><caption class="invisible">Le même rejeu avec un autre stop et un autre objectif</caption><thead><tr><td>Stop</td>${C.map((b) => `<th scope="col">${b >= SANS ? 'sans' : `${nombre(b)}\u202fR`}</th>`).join('')}</tr></thead><tbody>${L.map((st, i) => `<tr><th scope="row">${nombre(st)}<small>ATR</small></th>${C.map((b, j) => `<td><button type="button" data-case="${i}-${j}" aria-pressed="false" aria-label="${dire2(st, b)}">…</button></td>`).join('')}</tr>`).join('')}</tbody></table><p class="bc-dit" aria-live="polite"></p>`; };

/* ---------- la page ---------- */
const regle = (c, s) => `<div class="tete-bloc"><h2>Règle</h2>${s.versions > 1 ? `<small>${s.versions} versions</small>` : ''}</div>${enBref(s)}
  <div class="bc-bas">${vite(s.bougie) ? '<p class="doux">Pas de surveillance en 5 ou 15 min.</p>' : s.sourde !== undefined ? `<p class="doux">Pas de surveillance. ${esc(s.sourde)}</p>` : `<label class="bascule"><input type="checkbox" data-veille${veille(c, s) ? ' checked' : ''}><i></i><span>${veille(c, s) ? 'Surveillée' : 'Surveillance en pause'}</span></label>`}</div>`;
export const banc = {
  bande(c) {
    const l = siennes(c), s = active(c), m = monde(s.monde), { r } = jouee(s), depuis = r ? `depuis le ${new Date(r.t[0]).toLocaleDateString('fr-FR', { day: 'numeric', month: vite(s.bougie) ? 'long' : 'short', ...(vite(s.bougie) ? {} : { year: 'numeric' }) }).replace(/^1 /, '1er ')}` : '';
    return `<div class="w-tete bc-tete"><span class="w-nom"><h1 tabindex="-1">${esc(s.nom)}</h1>${l.length > 1 ? `${icone('bas')}${liste('data-laquelle', 'laquelle', 'Stratégie', l.map((x, i) => [i, x.nom, { i: 'boussole', d: `${monde(x.monde).nom}, ${vite(x.bougie) ? `bougies de ${temps(x.bougie, 1)}` : recul(x.bougie)}` }]), l.indexOf(s))}` : ''}</span><small>${m.nom}, ${s.actifs.length} actif${s.actifs.length > 1 ? 's' : ''}, ${TAILLE[s.bougie]}, ${depuis || recul(s.bougie)}</small><span class="bc-gestes"><button type="button" class="bouton clair petit" data-vers="atelier">${icone('reglages')}<span>Modifier</span></button><button type="button" class="rond-clair" ${l.length >= MAX ? 'data-plein' : 'data-vers="atelier/neuve"'} aria-label="Nouvelle stratégie">${icone('plus')}</button></span></div>
    <p class="pk-lu bc-lu" id="bc-lu"></p><div class="bc-courbe" id="bc-courbe"></div>
    <div class="bc-fiche"><i class="place-nord" data-pose="derriere" data-ry="-.12"></i><section class="bc-carte" aria-label="Les chiffres">${r ? chiffres(s, r) : '<p class="doux">Pas de bougies pour ces actifs à cette taille.</p>'}</section></div>`;
  },
  feuille(c) {
    const s = active(c), { r } = jouee(s), l = siennes(c), toutes = `<section class="carte w-liste bc-toutes"><div class="tete-bloc"><h2>Vos stratégies</h2>${l.length < MAX ? '<button type="button" class="lien-simple" data-vers="atelier/neuve">Nouvelle</button>' : `<small>${MAX} sur ${MAX}</small>`}</div>${table(optsToutes(c))}</section>`, absents = s.actifs.filter((id) => !presente(s).actifs.includes(id));
    return `<div class="xp-bas bc-feuille"><section class="carte bc-regle">${regle(c, s)}</section>${l.length > 1 ? toutes : ''}
      ${r && r.essais.length ? `<section class="carte bc-couples">${grille(s)}</section><section class="carte bc-tranches"><h2>${PAS[s.bougie][0]}</h2>${table(optsTranches(s, r))}</section>
      <section class="carte bc-actifs"><div class="tete-bloc"><h2>Par actif</h2>${s.actifs.length > 1 ? '<small>Un seul compte pour tous</small>' : ''}</div>${table(optsActifs(s, r))}${absents.length ? `<p class="doux">Sans ${enListe(absents.map((id) => esc(actif(id).n)), 'ni')} : cours absents.</p>` : ''}</section>
      <section class="carte bc-essais"><h2>Essais</h2>${table(optsEssais(s, r))}</section>` : r ? '<section class="carte"><h2>Aucun essai</h2><p class="doux">Ces conditions n’ont jamais été vraies ensemble sur la période.</p></section>' : ''}
      ${l.length > 1 ? '' : toutes}${anciennes(c)}</div>
      <p class="pied-e">${SOURCE()} Frais comptés : ${tarifDe(s)}. Sans emprunt. Le passé ne dit pas la suite. Rien ici n’est un conseil d’investissement.</p>`;
  },
  monter(z, ctx) {
    const c = ctx.c, s = active(c), { r } = jouee(s); z.addEventListener('change', (e) => { if (!e.target.matches('[data-laquelle]')) return; prendre(ctx, +e.target.value); });
    if (!r) return () => {}; const m = mesurer(s, r), n = r.courbe.length, lu = $('#bc-lu', z), S = enSerie(r);
    const lire = (i) => { const k = i < 0 ? n - 1 : i; lu.innerHTML = typo(`<b>${quandCourt(S, k, s.bougie)}</b> <span class="xp-pt"><i class="l-compte"></i>Compte ${euros(r.courbe[k], 0)}</span> <span class="xp-pt"><i class="l-deux"></i>Conserver ${euros(r.garde[k], 0)}</span> <span class="xp-pt"><i class="l-trois"></i>Creux ${moinsPct(-m.creux.sous[k])}</span>`); };
    const g = chandelles($('#bc-courbe', z), { S, b: s.bougie, de: 0, a: n, trait: true, axes: true, air: Math.round(n * .01), nom: `Le compte avec « ${s.nom} », sur ${recul(s.bougie)}`, fmt: (v) => euros(v, 0), survol: lire, courbes: [{ vals: r.garde, classe: 'deux', nom: '' }], lignes: [{ v: 10000, nom: '', doux: true }], sous: { k: 'autre', vals: m.creux.sous, classe: 'trois plein', seuils: m.creux.pire > .5 ? [0, -Math.round(m.creux.pire * 10) / 10] : [0], fmt: (v) => (v ? `−${nb(-v, 1)}\u202f%` : '0'), nom: '' } });
    lire(-1); setTimeout(() => g.tracer(900), 60); return () => g.fermer();
  },
  monterFeuille(f, ctx) {
    const c = ctx.c, s = active(c), { r } = jouee(s), T = []; let fini = false;
    f.addEventListener('change', (e) => { if (!e.target.matches('[data-veille]')) return; veiller(c, s, e.target.checked); ctx.garder(); $('.bc-regle .bascule span', f).textContent = e.target.checked ? 'Surveillée' : 'Surveillance en pause'; ctx.humeur(e.target.checked ? 'guette' : 'calme', 1, 2); });
    monterAnciennes(f, ctx); monterListe(f, ctx); let toutes = monterTable($('.bc-toutes', f), optsToutes(c));
    // les autres stratégies arrivent après la page : leurs bougies ne sont pas forcément là
    const l = siennes(c).filter((x) => x !== s).flatMap((x) => coursDe(x)).filter(([id, b]) => manque(id, b)); if (l.length) lireBougies(l).then(() => { if (fini || !f.isConnected) return; toutes.fermer(); const k = $('.bc-toutes [data-tb]', f); if (!k) return; const neuf = document.createElement('div'); poser(neuf, table(optsToutes(c))); k.replaceWith(neuf.firstElementChild); toutes = monterTable($('.bc-toutes', f), optsToutes(c)); }, () => {});
    if (r && r.essais.length) { T.push(monterTable($('.bc-tranches', f), optsTranches(s, r)), monterTable($('.bc-actifs', f), optsActifs(s, r)), monterTable($('.bc-essais', f), optsEssais(s, r))); monterGrille($('.bc-couples', f), ctx, s, () => fini); }
    return () => { fini = true; toutes.fermer(); for (const x of T) x.fermer(); };
  },
  geste(ctx, g) { const k = /^voir-(\d+)$/.exec(g || ''); if (k) prendre(ctx, +k[1]); else if (g === 'liste') $('.bc-toutes', ctx.racine)?.scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' }); else scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); },
};
function prendre(ctx, i) { const c = ctx.c; if (i >= 0 && i < siennes(c).length && siennes(c)[i] !== active(c)) { choisir(c, i); ctx.garder(); } scrollTo({ top: 0, behavior: 'instant' }); ctx.rafraichir(); ctx.accorder(active(c).monde, $('.e-strategie:not(.part) h1', ctx.racine)); }

// les cases se remplissent une à une, sans bloquer la page
function monterGrille(r, ctx, s, fini) {
  const c = ctx.c, [L, C] = axes(s), R = L.map(() => C.map(() => null)), ici = [L.indexOf(s.stop), C.indexOf(libre(s) ? SANS : s.but)], dit = $('.bc-dit', r), caseDe = (i, j) => $(`[data-case="${i}-${j}"]`, r); let mesure = 'res', la = [...ici], pret = 0;
  const version = (i, j) => ({ ...copie(s), stop: L[i], but: C[j] }), cases = []; L.forEach((_, i) => C.forEach((__, j) => cases.push([i, j]))); cases.sort((p, q) => Math.hypot(p[0] - ici[0], p[1] - ici[1]) - Math.hypot(q[0] - ici[0], q[1] - ici[1]));
  const colorer = () => { const [, , f, dire] = MESURES[mesure], v = R.map((l) => l.map((x) => x && f(x))), max = Math.max(1e-9, ...v.flat().filter((x) => x !== null).map(Math.abs)); v.forEach((l, i) => l.forEach((x, j) => { const b = caseDe(i, j); if (!R[i][j]) return; b.innerHTML = x === null ? '·' : dire(x); b.style.setProperty('--v', x === null ? '0%' : `${Math.round(Math.min(1, Math.abs(x) / max) * 44)}%`); b.className = `${x === null ? '' : x < 0 ? 'moins' : 'plus'}${i === ici[0] && j === ici[1] ? ' ici' : ''}`; b.setAttribute('aria-label', typo(`${dire2(L[i], C[j])} : ${x === null ? 'aucun essai' : `${dire(x)} ${MESURES[mesure][1]}`}${i === ici[0] && j === ici[1] ? ', réglage actuel' : ''}`)); b.setAttribute('aria-pressed', i === la[0] && j === la[1]); })); };
  const direLa = () => { const x = R[la[0]][la[1]]; if (!x) return; const gagnent = R.flat().filter((y) => y && y.fin > 10000).length, moi = la[0] === ici[0] && la[1] === ici[1]; poser(dit, `<span><b>${moi ? 'Réglage actuel' : dire2(L[la[0]], C[la[1]]).replace(/^./, (y) => y.toUpperCase())}</b> : ${pct(taux(x.fin), 1)}, creux ${moinsPct(x.creux)}, ${x.faits} essai${x.faits > 1 ? 's' : ''}${x.faits ? `, ${nb(x.gagnes / x.faits * 100, 0)}\u202f% réussis, facteur ${ou(facteur(x), (v) => nb(v, 2))}, espérance ${enR(x.moy)}` : ''}.<small>${pret < cases.length ? `${pret} réglages sur ${cases.length} rejoués.` : `Au-dessus de zéro : ${gagnent} réglage${gagnent > 1 ? 's' : ''} sur ${cases.length}.`}</small></span>${moi ? '' : '<button type="button" class="bouton encre petit" data-appliquer>Appliquer</button>'}`); };
  const suivant = () => { if (fini() || !r.isConnected) return; const t0 = performance.now(); while (pret < cases.length && performance.now() - t0 < 14) { const [i, j] = cases[pret++]; const x = jouee(version(i, j)); R[i][j] = x.r; } if (pret < cases.length) setTimeout(suivant, 6); if (pret === cases.length || pret % 8 < 2) { colorer(); direLa(); } }; setTimeout(suivant, calme.matches ? 60 : 700);
  r.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mesure) { mesure = b.dataset.mesure; for (const x of $$('[data-mesure]', r)) x.setAttribute('aria-pressed', x === b); colorer(); }
    else if (b.dataset.case) { const [i, j] = b.dataset.case.split('-').map(Number); if (!R[i][j]) return; la = [i, j]; for (const x of $$('[data-case]', r)) x.setAttribute('aria-pressed', x === b); direLa(); }
    else if ('appliquer' in b.dataset) { const avant = copie(s), v = version(...la); changer(c, v); ctx.garder(); ctx.rafraichir(); ctx.dire(`Appliqué : ${dire2(v.stop, v.but)}.`, ['Annuler', () => { changer(c, avant); ctx.garder(); if (ctx.racine.dataset.ecran === 'regles') ctx.rafraichir(); }]); }
  });
}
