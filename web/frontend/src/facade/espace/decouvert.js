// Prendre position d'un côté ou de l'autre : le choix en tête du ticket, et ce qu'il faut savoir avant de vendre à découvert.
// Les risques se disent ici, une seule fois : la perte sans plafond, ce que la vraie vie ferait payer, et ce que nos mesures ont trouvé.
import { icone } from '../cases.js';
import { epure, brut } from './simple.js';
import { euros } from './nombres.js';
import { valeur, laLigne, monde } from './compte.js';
import { sur, bas } from './reperes.js';

/** LONG : un achat, on gagne si le prix monte. SHORT : une vente à découvert, on gagne s'il baisse. */
export const enBaisse = (sens) => sens === 'SHORT', vers = (sens) => (enBaisse(sens) ? -1 : 1), penche = (sens) => (enBaisse(sens) ? 'baisse' : 'hausse'), autre = (sens) => (enBaisse(sens) ? 'LONG' : 'SHORT');

/* ---------- en tête du ticket ---------- */
// qui débute dit ce qu'il pense du prix ; les autres, l'ordre qu'ils passent
const COTES = (c) => (epure(c) ? ['Monter', 'Baisser'] : brut(c) ? ['Achat', 'Vente à découvert'] : ['Acheter', 'Vendre à découvert']);
export const choixCote = (c, sens) => { const t = COTES(c), dit = epure(c) ? 'Selon vous, le prix va' : 'Sens de la position'; return `${epure(c) ? `<p class="t-selon" aria-hidden="true">${dit}</p>` : ''}<div class="t-sens" data-la="${sens}" role="group" aria-label="${dit}" style="--k:${epure(c) ? .5 : .4}">${[['LONG', 'monte'], ['SHORT', 'baisse']].map(([k, i], n) => `<button type="button" data-cote="${k}" aria-pressed="${k === sens}">${icone(i)}<span>${t[n]}</span></button>`).join('')}</div>`; };
/** L'autre côté est pressé : la pastille glisse, rien ne se redessine. */
export function presserCote(el, sens) { const g = el.querySelector('.t-sens'); g.dataset.la = sens; for (const b of g.children) b.setAttribute('aria-pressed', b.dataset.cote === sens); }

/** Une ligne dans l'autre sens est déjà ouverte : le plus simple est souvent de la refermer. */
export function dejaEnFace(c, a, sens) {
  const p = laLigne(c, a.id, autre(sens)); if (!p) return ''; const court = enBaisse(autre(sens)), combien = euros(valeur(p));
  const dit = brut(c) ? `${court ? 'Vente à découvert ouverte' : 'Achat ouvert'} : ${combien}. Les deux se compensent, frais en plus.`
    : court ? `Vous avez déjà une vente à découvert ${sur(a)} : ${combien}. Pour arrêter de miser sur la baisse, le plus simple est de la refermer.` : `Vous avez déjà ${combien} ${sur(a)}. Si vous pensez que le prix va baisser, le plus simple est de vendre ce que vous avez.`;
  return `<div class="t-face"><p>${dit}</p><button type="button" class="lien-simple" data-fermer-face="${autre(sens)}">${brut(c) ? refermer(autre(sens)) : court ? 'La refermer' : 'Vendre ce que j’ai'}</button></div>`;
}
/** Sous le choix : ce que ce côté fait gagner, et ce qu'il fait risquer. Qui trade déjà ne lit que le risque. */
export const coteDit = (c, sens) => { const plus = `<button type="button" class="lien-simple" data-dec aria-haspopup="dialog">${brut(c) ? 'Ce qui change' : 'Comment ça marche'}</button>`; return !enBaisse(sens) ? (brut(c) ? '' : 'Vous gagnez si le prix monte, vous perdez s’il baisse. Au pire, vous perdez votre mise.') : `${brut(c) ? 'En réel, on peut perdre plus.' : 'Vous gagnez si le prix baisse. S’il monte, on peut perdre, en vrai, plus que sa mise.'} ${plus}`; };

/* ---------- comment ça marche ---------- */
// Les mesures : scripts/mesurer_indicateurs.py (138 585 journées, 60 actifs, de septembre 2017 à décembre 2026), et l'étude des ventes du moteur (VENTE_ETUDE, dans api/routes/analysis.py). À refaire ensemble.
const FAITS = [
  ['La perte n’a pas de plafond', 'Un prix peut doubler, ou tripler. Ici, tout se referme quand il a doublé : vous ne perdez jamais plus que votre mise. Dans la vraie vie, la perte peut la dépasser.'],
  ['Attendre coûte', 'Dans la vraie vie, on passe par un produit à part, souvent un CFD, avec des frais pour chaque nuit. Ici, ils ne sont pas comptés : vos résultats sont donc un peu trop beaux.'],
  ['Le temps joue plutôt contre vous', 'Sur 60 actifs, depuis 2017, le prix était plus haut un mois plus tard un peu plus d’une fois sur deux : 54,5\u202f%.'],
  ['Nos propres essais ont perdu', 'Nous avons rejoué plus de 4 000 ventes à découvert choisies par notre moteur d’analyse, sur cinq ans. En moyenne, elles ont perdu de l’argent.'],
], SECS = [
  ['Fermeture d’office', 'Au double du prix d’entrée, toute la mise est perdue. En réel, la perte peut la dépasser.'],
  ['Portage', 'Non compté ici. En réel : le financement du CFD, la commission du SRD ou le coût d’un turbo.'],
  ['Le penchant du marché', 'Un mois plus tard, le prix était plus haut 54,5\u202f% du temps (60 actifs, 138 585 journées, depuis 2017).'],
  ['Les ventes du moteur', '−0,16 R par trade, frais compris, sur plus de 4 000 ventes (40 actifs, 5 ans).'],
];
// vendre haut, racheter plus bas : la différence est le gain. Le même prix, s'il monte, donne la perte
const cote = (x0, pts, sens, haut, bas1) => { const [de, a] = [pts[0], pts[pts.length - 1]], y0 = Math.min(de, a), fin = x0 + 118; return `<rect class="d-${sens}" x="${fin}" y="${y0}" width="20" height="${Math.abs(a - de)}" rx="4"/><path class="d-niveau" d="M${x0} ${de}H${fin + 20}"/><path class="d-prix" d="${pts.map((y, i) => `${i ? 'L' : 'M'}${(x0 + i * 118 / (pts.length - 1)).toFixed(1)} ${y}`).join('')}"/><circle cx="${x0}" cy="${de}" r="6"/><circle cx="${fin}" cy="${a}" r="6"/><text x="${x0}" y="${haut}">Vous vendez</text><text x="${fin + 20}" y="${bas1}" text-anchor="end">Vous rachetez</text>`; };
const DESSIN = `<div class="d-deux"><figure><svg viewBox="0 0 156 136" aria-hidden="true">${cote(8, [42, 52, 38, 60, 72, 66, 92], 'gain', 24, 122)}</svg><figcaption><b class="plus">Le prix baisse</b> : la différence est pour vous.</figcaption></figure><figure><svg viewBox="0 0 156 136" aria-hidden="true">${cote(8, [92, 84, 96, 70, 76, 58, 42], 'perte', 122, 24)}</svg><figcaption><b class="moins">Il monte</b> : la différence est à votre charge.</figcaption></figure></div>`;
export const ouvrirDecouvert = (ctx, a) => { const c = ctx.c, sec = brut(c), l = sec ? SECS : FAITS; return ctx.tiroir(`<div class="d-boite" style="--mc:${a ? monde(a.monde).couleur : 'var(--encre)'}"><h2 tabindex="-1">Vendre à découvert</h2>${sec ? '' : `<p>D’habitude, on achète d’abord et on vend ensuite. Ici, c’est l’inverse : vous vendez d’abord, vous rachetez plus tard.</p>${DESSIN}<p class="d-exemple">Avec 250\u00a0€ ${a ? sur(a) : ''} : si le prix baisse de 10\u202f%, vous gagnez 25\u00a0€. S’il monte de 10\u202f%, vous perdez 25\u00a0€. Les frais sont en plus.</p><h3>Ce qui change, par rapport à un achat</h3>`}<dl>${l.map(([t, d]) => `<div><dt>${t}</dt><dd>${d}</dd></div>`).join('')}</dl><button type="button" class="bouton encre plein-large" data-vers="lecon/15">${icone('livre')}Lire la leçon</button></div>`, { classe: 'tiroir-dec' }); };
/** Le geste qui referme une ligne, et ses mots : on vend ce que l'on a acheté, on rachète ce que l'on a vendu à découvert.
    Sur un bouton, à côté de « Acheter », « Racheter » se lirait « acheter encore » : on y dit « Refermer ». */
export const refermer = (sens) => (enBaisse(sens) ? 'Refermer' : 'Vendre');
const FERMER = { LONG: { demande: (a) => `Vendre ${bas(a)} ?`, titre: 'Vendre', fait: 'Vendu', faite: 'vendue', fais: 'vendu', verbe: 'vendez', nord: 'vend', aller: 'à l’achat et à la vente', payes: 'à l’achat', bouge: 'baissé', cout: 'l’achat' }, SHORT: { demande: (a) => `Refermer la vente ${sur(a)} ?`, titre: 'Racheter', fait: 'Racheté', faite: 'rachetée', fais: 'racheté', verbe: 'rachetez', nord: 'rachète', aller: 'à la vente et au rachat', payes: 'à la vente', bouge: 'monté', cout: 'la vente' } };
export const motsDe = (sens) => FERMER[enBaisse(sens) ? 'SHORT' : 'LONG'];
/** Ce que font le stop et l'objectif, dans l'ordre où on les lit : « descend » puis « monte » pour un achat. */
export const versOu = (sens) => (enBaisse(sens) ? ['monte', 'descend'] : ['descend', 'monte']);
