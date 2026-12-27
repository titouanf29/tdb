// Vendre, tout ou une partie. Qui débute vend toute la ligne, en deux gestes ; les autres choisissent d'abord combien.
// Avant de valider, on lit ce qui revient sur le compte, ce que l'on gagne ou perd, et ce que les frais y prennent.
import { $, $$, poser, typo, calme, attendre } from './commun.js';
import { icone } from '../cases.js';
import { jeton } from '../mondes.js';
import { euros, signe, position, valeur, gain, quantite, vente, desFrais, actif, teint, flecheDe } from './compte.js';
import { vendre } from '../donnees/actes.js';
import { pageDuSite } from '../adresses.js';
import { epure, brut } from './simple.js';
import { bas } from './reperes.js';
import { ordreFerme } from './ferme.js';
import { ligneActif } from './accueil.js';
import { choisirActif } from './marches.js';

/** Les parts que l'on peut vendre : le bouton, puis ce qui est dit après. */
const PARTS = [[1, 'Tout'], [.5, 'La moitié', 'La moitié est vendue'], [.25, 'Un quart', 'Un quart est vendu']];
const CENTIEMES = [.25, .5, .75, 1].map((v) => [v, `${v * 100}\u202f%`, `${v * 100}\u202f% vendus`]);
const partDe = (p, g) => ({ ...p, mise: p.mise * g, ...(p.quantite ? { quantite: p.quantite * g } : {}) });

// une perte où le prix n'est pour rien : tout vient de ce que les ordres ont coûté
const rienQueFrais = (v) => v.gain < -.004 && v.gain + v.frais + v.taxe > -.005;
/** Ce que l'on lit avant de vendre cette part. Qui trade déjà n'a que les chiffres. */
function bilan(c, p, part) {
  const v = vente(p, part), avant = epure(c) ? 'Vous récupérez' : `${quantite(partDe(p, part))}, pour`, fictifs = epure(c) ? ' fictifs' : '', cout = v.frais + v.taxe >= .005;
  const dont = !cout ? '' : brut(c) ? `Dont ${desFrais(v.frais, v.taxe)}, aller et retour.` : rienQueFrais(v) ? 'Ce sont les frais, à l’achat et à la vente : le prix, lui, n’a pas baissé.' : `Dont ${desFrais(v.frais, v.taxe)}, à l’achat et à la vente.`;
  return `<p>${avant} <b>${euros(v.recu)}</b>${fictifs}.</p><p class="vendre-gain ${teint(v.gain)}">${icone(flecheDe(v.gain))}${signe(v.gain)}</p>${dont ? `<p class="vendre-frais">${dont}${v.rendue ? ` ${brut(c) ? 'Taxe rendue' : 'La taxe de l’achat vous est rendue'} : ${euros(v.rendue, 2)}.` : ''}</p>` : ''}`;
}
/** Ce que Nord dit une fois la vente faite. */
function apres(c, p, part, g, nom, frais) {
  if (part < 1) return `${nom} : ${signe(g)} fictifs.${p.stop || p.but ? ` Le reste garde ${p.stop && p.but ? 'son stop et son objectif' : p.stop ? 'son stop' : 'son objectif'}.` : ''}`;
  if (frais && !brut(c)) return `Vendu. ${signe(g)} fictifs : ce sont les frais, le prix n’a pas baissé.`;
  return { plus: `Vendu. ${signe(g)} fictifs.`, nul: 'Vendu, au même prix. Ni gain, ni perte.', moins: `Vendu. ${signe(g)} fictifs. Sortir à temps, ça compte aussi.` }[teint(g)];
}

function confirmer(ctx, d, id, clore, dite) {
  const c = ctx.c, a = actif(id), sec = brut(c), p = () => position(c, id), dort = ordreFerme(a, { sec, vente: true }); let choix = epure(c) && !dite ? [] : sec ? CENTIEMES : PARTS, part = dite ? dite[0] || .5 : 1;
  if (dite?.[0] && !choix.some(([v]) => Math.abs(v - part) < 1e-6)) choix = [dite, ...choix]; // une part dite à Nord : « 30 % », « 500 € »
  poser($('.tiroir-dedans > div:last-child', d), `<div class="vendre">${jeton(a, 'grand')}<h2 tabindex="-1">Vendre ${bas(a)} ?</h2>
    ${choix.length ? `<div class="t-puces v-parts" role="group" aria-label="Combien vendre">${choix.map(([v, t]) => `<button type="button" data-part="${v}" aria-pressed="${v === part}">${t}</button>`).join('')}</div>` : ''}
    <div class="vendre-dit" id="v-dit"></div>${dort ? `<p class="t-ferme">${icone('sablier')}<span>${dort}</span></p>` : ''}<p class="t-avis" role="status"></p><button type="button" class="bouton plein-large" data-oui aria-describedby="v-dit"></button></div>`);
  const ok = $('[data-oui]', d), avis = $('.t-avis', d), dit = $('.vendre-dit', d), nom = () => choix.find((x) => x[0] === part) || [1, 'Tout'];
  const dire = () => { const l = p(); if (!l) return; poser(dit, bilan(c, l, part)); if (!ok.dataset.va) ok.textContent = part < 1 ? `Vendre ${nom()[1].toLowerCase()}` : 'Vendre'; };
  dire(); $('h2', d).focus({ preventScroll: true });
  if (c.vrai) { const la = ctx.auCours((ids) => { if (!d.isConnected || !ok.isConnected) { la(); return; } if (ids.has(id) && !ok.dataset.va) dire(); }); ctx.surveiller(); }
  $('.v-parts', d)?.addEventListener('click', (e) => { const b = e.target.closest('[data-part]'); if (!b || ok.dataset.va) return; part = +b.dataset.part; for (const x of $$('[data-part]', d)) x.setAttribute('aria-pressed', x === b); avis.textContent = ''; dire(); });
  ok.addEventListener('click', async () => {
    const l = p(); if (ok.dataset.va || !l) return; ok.dataset.va = 1; if (c.vrai) { ok.setAttribute('aria-busy', 'true'); ok.textContent = 'Un instant…'; }
    const v = vente(l, part), prevu = v.gain, sorties = { stop: l.stop, but: l.but }, r = await vendre(c, id, part); ok.removeAttribute('aria-busy');
    if (!r.ok) { delete ok.dataset.va; if (!d.isConnected) { ctx.dire(r.motif); return; } dire(); avis.textContent = typo(r.motif); avis.className = 't-avis gros'; ctx.humeur('peine', 1, 1.8); return; }
    const g = c.vrai ? r.gain : prevu, mot = apres(c, sorties, part, g, nom()[2], rienQueFrais(v) && Math.abs(g - prevu) < .02); ctx.garder(); if (!d.isConnected) { ctx.dire(mot); ctx.rafraichir(); return; }
    ok.classList.add('fait'); ok.innerHTML = icone('coche') + '<span class="invisible">Vendu</span>'; ctx.humeur(teint(g) === 'plus' ? 'joie' : 'doux'); await attendre(calme.matches ? 0 : 620); clore(); ctx.dire(mot); ctx.rafraichir();
  });
}

/** Vendre une ligne. Sans nom, on demande d'abord laquelle. dite : la part demandée à Nord, [nombre, bouton, ce qui est dit après]. */
export function vendreActif(ctx, id, dite = null) {
  const c = ctx.c, miennes = c.positions.filter((p) => p.simple !== false), tient = (l) => (id ? l.some((p) => p.id === id) : l.length > 0);
  if (!tient(miennes) && tient(c.positions)) { ctx.dire('Vos ordres avancés se referment sur leur page.', ['Y aller', () => location.assign(pageDuSite('/trading?from=espace'))]); return; }
  if (!miennes.length) { ctx.dire('Rien à vendre pour l’instant. On commence par acheter ?', ['Acheter', () => choisirActif(ctx, 'Que voulez-vous acheter ?', (x) => ctx.aller(`actif/${x}/ordre`))]); ctx.humeur('cherche'); return; }
  const ligne = (p) => { const a = actif(p.id), g = gain(p); return ligneActif(a, epure(c) ? `${euros(p.mise)} placés` : quantite(p), `<b>${euros(valeur(p))}</b><small class="${teint(g)}">${signe(g)}</small>`).replace(`data-vers="actif/${a.id}"`, `data-choix="${a.id}"`); };
  ctx.tiroir(id ? '<div></div>' : `<div><h2 tabindex="-1">Que voulez-vous vendre ?</h2><div class="lignes">${miennes.map(ligne).join('')}</div></div>`, { monter: (d, clore) => {
    if (id) confirmer(ctx, d, id, clore, dite); d.addEventListener('click', (e) => { const b = e.target.closest('[data-choix]'); if (b) confirmer(ctx, d, b.dataset.choix, clore, dite); });
  } });
}
