// Ce que le scanner montre d'un actif : une ligne courte (son nom, de quel côté, de combien, combien de raisons), qui s'ouvre sur la porte de sa fiche, ses trois raisons, puis ce qu'il faut savoir avant. Chez qui trade déjà, la ligne est celle du tableau, et le détail reste le même.
// Les phrases viennent de occasions-dit.js, le tri de occasions-tri.js. E : ce que l'on regarde, { c, o : la demande (scan.js), J : le jour choisi (plage.js), ou null }.
import { esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe } from '../mondes.js';
import { placesDe, retardAnnonce } from '../../lib/seances.ts';
import { nb, pct, teint } from './compte.js';
import { bougies, frais, origine, recue, taxe } from './moteur.js';
import { seanceDite } from './reperes.js';
import { brut, epure } from './simple.js';
import { seanceDe } from '../donnees/tableau.js';
import { symboleDe } from '../donnees/symboles.js';
import { scoreIci } from '../donnees/signes.js';
import { mini } from './score.js';
import { COLONNES, optsActifs, suiteDe } from './tous.js';
import { enCouleur } from './poste.js';
import { dOrdinaire, mouvement } from './occasions-tri.js';
import { direDans, direPlage, direSaBourse, ecrirePlage, versOrdre } from './plage.js';
import { POSITION, aSavoir, brefRaisons, direCote, direRaisons, raisons } from './occasions-dit.js';
import { lien } from './presse-sur.js';

const grand = (t) => t.charAt(0).toUpperCase() + t.slice(1), sensDe = (s) => (s > 0 ? 'hausse' : s < 0 ? 'baisse' : 'plat'), FLECHE = { hausse: 'monte', baisse: 'baisse', plat: 'egal' };
export const quandDe = (c, x) => (c.vrai ? seanceDe(x.l) || 'aujourd’hui' : seanceDite(x.a));
const optsDe = ({ c, o }, x) => ({ duree: o.duree, simple: epure(c), quand: quandDe(c, x) });
/** Ses trois raisons, et combien vont dans son sens. */
export const raisonsDe = (E, r) => raisons(r, { ...optsDe(E, r.x), s: scoreIci(r.x.a.id), exemple: !E.c.vrai });
// entrer puis sortir, en % : deux ordres, et la taxe française sur un achat que l'on garde plus d'une journée
const couts = (id, sens, duree) => { const t = sens > 0 && duree !== 'jour' ? taxe(id, 'j') : 0; return { cout: (2 * frais(id) + t) * 100, taxe: t > 0 }; };
// de combien il bouge d'ordinaire : entre les deux heures choisies, ou sur la durée
const plageDe = ({ J }, x) => (J && x.o ? { dit: grand(direDans(J)), o: x.o } : null), ordinaireDe = (E, x) => plageDe(E, x)?.o ?? dOrdinaire(x.l, E.o.duree);

const pastille = (s, ic) => `<i class="sc-marque" data-sens="${sensDe(s)}" aria-hidden="true">${icone(ic || FLECHE[sensDe(s)])}</i>`;

/* ---------- les raisons, et ce qu'il faut savoir avant ---------- */
// une raison tient sur une ligne : la pastille de son côté (pour le score, sa roue), son nom, et deux mots. Ce qui la prouve se lit à côté quand il y a la place ; au téléphone et dans un panneau, il se déplie dessous
function uneRaison(f, { id, plie, ouvertes, dire, avant = '' }) {
  const cle = `${id} ${f.cle}`, tete = `${f.cle === 'score' ? mini(scoreIci(id)) : pastille(f.sens)}<span class="oc-r"><span>${f.nom}</span> <b>${esc(f.dit)}</b></span>`, preuve = `<div class="oc-preuve">${avant}${[f.t, ...(f.aussi || [])].filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join('')}${(f.titres || []).map((t) => lien(t, dire)).join('')}</div>`;
  return `<li>${plie ? `<details data-oc-preuve="${esc(cle)}"${ouvertes.has(cle) ? ' open' : ''}><summary>${tete}${icone('bas')}</summary>${preuve}</details>` : tete + preuve}${f.ecart ? `<p class="oc-ecart">${esc(f.ecart)}</p>` : ''}</li>`;
}
// sa Bourse et le retard de ses prix ne comptent que sur une journée ; la carte du jour dit déjà les heures du marché que l'on regarde
// un nom que l'on a tapé peut dormir ces jours-ci : la carte dit alors de quel jour elle parle
const saBourse = ({ c, o, J }, { a }, deux) => {
  if (o.duree !== 'jour') return {}; const s = symboleDe(a.id), p = placesDe(s), qui = a.monde === 'or' || a.monde === 'devises' ? 'Son marché est fermé' : 'Sa Bourse est fermée'; if (!J) return deux && p.length ? { place: `${qui} à ces heures-là.` } : {};
  const dit = deux || o.marche !== a.monde ? direSaBourse(a.monde, p, J) : ''; return { place: deux && J.k && p.length ? `${qui} d’ici là : ces chiffres sont pour ${J.nom}. ${dit}`.trim() : dit, retard: c.vrai ? retardAnnonce(s) : 0 };
};
const avant = (E, r, x, k, deux) => `<ul>${aSavoir(r, { ...k, ...couts(x.a.id, deux ? 1 : r.sens, E.o.duree), plage: plageDe(E, x), ...saBourse(E, x, deux), deux, n: k.simple ? 1 : 2 }).map((t) => `<li>${pastille(t.sens, t.sens ? '' : 'attention')}<div><p>${esc(t.t)}</p></div></li>`).join('')}</ul>`;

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
export const gestes = (a, sens, o, deux) => `<div class="oc-gestes">${(deux ? [sens || 1, -(sens || 1)] : [sens]).map((s) => `<button type="button" class="bouton encre petit" data-vers="${esc(versOrdre(a.id, s, heuresDe(o)))}">M’entraîner à la ${sensDe(s)}</button>`).join('')}</div>`;
/** La porte de sa fiche : la première chose du détail, grande, et la seule de cette couleur à l'écran. */
export const porte = (a) => `<button type="button" class="bouton oc-ouvrir" data-vers="actif/${esc(a.id)}">Ouvrir la fiche<span class="invisible"> : ${esc(a.n)}</span>${icone('fleche')}</button>`;
const tel = () => matchMedia('(max-width:820px)').matches;

/** Ce qui s'ouvre sous une ligne : la porte de la fiche, les trois raisons, ce qu'il faut savoir avant, puis de quoi s'entraîner. Le même partout.
    deux : la personne a demandé cet actif elle-même, dans un panneau ; on ne choisit pas son côté, et les deux boutons sont là. ouvertes : les preuves qu'elle a dépliées. Chez qui trade déjà, le graphique et les ordres viennent dessous (suiteDe). */
export function detail(E, r, R, { deux = false, ouvertes = new Set() } = {}) {
  const { x } = r, { a } = x, k = optsDe(E, x), sec = brut(E.c) && !deux, plie = deux || tel(), k2 = { id: a.id, plie, ouvertes, dire: !brut(E.c) }, h = sec || deux ? 'h3' : 'h4'; // sous une ligne de la liste, qui est déjà un titre : un cran plus bas
  const montre = sec ? '' : `<div class="oc-montre"><div class="oc-dessin ${teint(mouvement(x.l, E.o.duree) || 0)}" data-oc-trait="${esc(a.id)}">${dessin(E, x)}</div>${barres(E, r, x, k.quand)}</div>`, prix = plie && !sec ? `<p class="oc-prix">Son prix : <b>${prixDe(a, x.l.prix)}</b></p>` : '';
  return `<div class="oc-detail${plie ? ' plie' : ''}${sec ? ' sec' : ''}">${porte(a)}<ul class="oc-raisons" aria-label="${deux ? 'Ce que j’ai vu' : direRaisons(R)}">${R.l.map((f) => uneRaison(f, { ...k2, avant: f.cle === 'prix' && plie ? prix + montre : '' })).join('')}</ul>${plie ? '' : montre}<div class="oc-avant"><${h}>À savoir avant</${h}>${avant(E, r, x, k, deux)}</div>${sec ? '' : gestes(a, r.sens, E.o, deux)}</div>`;
}
/** Une ligne de la liste. ici : elle est ouverte. */
export function rangee(E, { id, r, R }, ici, ouvertes) {
  const { a, l } = r.x, p = mouvement(l, E.o.duree), quand = { jour: quandDe(E.c, r.x), semaine: 'en une semaine', mois: 'en un mois' }[E.o.duree];
  return `<li class="oc-ligne${ici ? ' ici' : ''}" data-oc-ligne="${esc(id)}"><h3><button type="button" data-oc-plus aria-expanded="${ici}">${jeton(a)}<span class="oc-qui"><span class="oc-h"><b>${esc(a.n)}</b> <small>${brefRaisons(R)}</small>${icone('bas')}</span> <span class="oc-b"><span class="oc-cote" data-sens="${sensDe(r.sens)}">${icone(r.sens > 0 ? 'monte' : 'baisse')}${direCote(r.sens, epure(E.c))}</span> <span class="oc-px">${prixDe(a, l.prix)}</span> <b class="oc-mv ${teint(p || 0)}">${p === null ? 'n.d.' : pct(p, 1)}<span class="invisible"> ${quand}</span></b></span></span></button></h3>${ici ? detail(E, r, R, { ouvertes }) : ''}</li>`;
}

/* ---------- le tableau de qui trade déjà ----------
   Au téléphone, le côté se lit sous le nom : il reste la place du mouvement, des raisons, et d'une colonne au choix. */
const cote = (s) => `<span class="oc-sens" data-sens="${sensDe(s)}">${icone(s > 0 ? 'monte' : 'baisse')}${POSITION[s][1]}</span>`, absolu = (x, o) => Math.abs(mouvement(x.l, o.duree) ?? 0) / x.l.atr;
// ce que dit l'actualité, en un mot : le même côté que dans ses raisons
const nouvelles = ({ R, r, t }) => { const { sens, dit } = R.l.find((f) => f.cle === 'presse'); return t.length ? `<span class="oc-titres" data-sens="${sensDe(sens)}">${sens ? icone(FLECHE[sensDe(sens)]) : ''}${sens > 0 ? 'Bonne' : sens < 0 ? 'Mauvaise' : dit === 'Partagée' ? dit : 'Neutre'}</span>` : r.x.lue === false ? '<span class="tb-rien" aria-label="pas encore lue">…</span>' : '<span class="tb-rien" aria-label="rien de neuf">·</span>'; };
const colonnes = ({ o, J }) => [{ ...COLONNES[0], html: (x) => COLONNES[0].html(x).replace(/<\/small><\/span>$/, `</small>${cote(x.r.sens)}</span>`) }, ...(tel() ? [] : [COLONNES[1], { id: 'cote', nom: 'Position', dit: 'Le côté où va ce qui sort de l’ordinaire', v: (x) => x.r.sens, html: (x) => cote(x.r.sens) }]),
  { id: 'mv', nom: { jour: 'Jour', semaine: '1 sem.', mois: '1 mois' }[o.duree], tel: true, dit: 'Variation sur la durée choisie', v: (x) => mouvement(x.l, o.duree), html: (x) => enCouleur(mouvement(x.l, o.duree), 1) },
  { id: 'raisons', nom: 'Raisons', tel: true, dit: 'Le prix, l’actualité, le score : combien vont de ce côté', v: (x) => x.R.pour, html: (x) => `<span class="oc-sur">${x.R.pour} sur ${x.R.sur}</span>` },
  { id: 'pts', nom: 'Points', dit: 'Ce que la règle de tri lui donne. Elle range, elle ne prédit rien', v: (x) => x.r.total, html: (x) => nb(x.r.total, 1) },
  { id: 'xatr', nom: '× ATR', dit: 'Ce mouvement, compté en amplitudes d’une journée ordinaire', v: (x) => absolu(x, o), html: (x) => nb(absolu(x, o), 1) },
  ...(J ? [{ id: 'fen', nom: `${ecrirePlage(o.plage)} h`, dit: 'Ce qu’il bouge d’ordinaire entre ces deux heures, dans un sens ou dans l’autre', v: (x) => x.r.x.o, html: (x) => `${nb(x.r.x.o, x.r.x.o < 1 ? 2 : 1)}\u202f%` }] : []),
  COLONNES.find((k) => k.id === 'vol'), COLONNES.find((k) => k.id === 'rsi'),
  { id: 'presse', nom: 'Actualité', dit: 'De quel côté vont ses nouvelles récentes', v: (x) => (x.t.length ? x.R.l.find((f) => f.cle === 'presse').sens : null), html: nouvelles }];
/** id : un tableau par passage du scanner ; il garde ainsi son ordre et sa ligne ouverte quand on revient d'une fiche. seul : au téléphone, lui seul porte les pastilles qui choisissent une colonne. */
export const optsOcc = (E, ctx, L, { id, nom, seul = true, max = 15, ouvert = null, ouvertes }) => optsActifs(ctx, { id, nom, colonnes: colonnes(E).map((k) => (seul || k.tel ? k : { ...k, large: true })), lignes: L.map(({ r, R }) => ({ a: r.x.a, l: r.x.l, t: r.x.t, r, R })), tri: ['pts', -1], la: 'pts', max, ouvert,
  plus: (d, x) => {
    const h = document.createElement('div'), g = document.createElement('div'), dire = () => poser(h, detail(E, x.r, x.R, { ouvertes })); dire(); d.append(h, g);
    if (x.r.x.lue === false) E.lire?.(x).then((neuf) => { if (neuf && h.isConnected) dire(); }); // ses nouvelles n'avaient pas été demandées
    return suiteDe(g, x.a, ctx, x.r.sens, heuresDe(E.o));
  } });
