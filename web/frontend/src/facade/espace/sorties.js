// Le stop et l'objectif d'une position : deux prix que l'on tape, et ce que chacun vaut en euros.
import { $, typo, calme, attendre } from './commun.js';
import { jeton, prixDe } from '../mondes.js';
import { actif, signe, pct, nb, vendue, position, laLigne, sensDe, teint } from './compte.js';
import { ordinaire, manque } from './moteur.js';
import { sorties } from '../donnees/actes.js';
import { pageDuSite } from '../adresses.js';
import { brut } from './simple.js';
import { vers, enBaisse, motsDe } from './decouvert.js';

/** « 3 647,50 » se lit 3647.5 ; null si le champ est vide ; NaN si ce n'est pas un prix. */
/** Un montant : 1.000 y vaut mille, comme on l'écrit à la main. Un prix, lui, peut valoir 1.000. */
export const lireMontantEcrit = (t) => lirePrixEcrit(/^\s*\d{1,3}(\.\d{3})+(,\d*)?\s*€?\s*$/.test(t) ? t.replace(/\./g, '') : t);
export const lirePrixEcrit = (t) => { const s = t.replace(/[\s€$£¥]/g, '').replace(',', '.'); return s === '' ? null : /^(\d+\.?\d*|\.\d+)$/.test(s) && +s > 0 ? +s : NaN; };
const ecrire = (a, v) => (v ? nb(v, a.dec) : '');

/** sens : LONG ou SHORT ; sans lui, l'achat, ou la vente à découvert s'il n'y a qu'elle. */
export function changerSorties(ctx, id, sens = null) {
  const c = ctx.c, a = actif(id), p = sens ? laLigne(c, id, sens) : position(c, id) || laLigne(c, id, 'SHORT'); if (!p) { ctx.dire('Vos ordres avancés se règlent sur leur page.', ['Y aller', () => location.assign(pageDuSite('/trading?from=espace'))]); return; }
  const cote = sensDe(p), court = enBaisse(cote), s = vers(cote), m = motsDe(cote), signeDe = (k) => ((k === 'but') === (s > 0) ? '+' : '−'); // un achat : le stop dessous, l'objectif dessus ; à découvert, l'inverse
  const net = (v) => +v.toFixed(a.dec), pas = brut(c) && !manque(id, 'a') ? ordinaire(id) : 0; // qui trade déjà compte en ATR et en R ; les autres, en %
  const puces = (k) => (pas ? (k === 'stop' ? [1, 2, 3] : [1, 2, 3]).map((n) => `<button type="button" data-puce="${n}" data-de="${k}">${n} ${k === 'stop' ? 'ATR' : 'R'}</button>`) : (k === 'stop' ? [2, 5, 10] : [5, 10, 20]).map((n) => `<button type="button" data-puce="${n}" data-de="${k}">${signeDe(k)}${n}\u202f%</button>`)).join('');
  const champ = (k, nom) => `<div class="s-ligne ${k}"><label class="champ"><span>${nom}</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-prix="${k}" value="${ecrire(a, p[k])}" placeholder="aucun" aria-describedby="s-${k}"></label><div class="t-puces s-puces">${puces(k)}<button type="button" data-puce="0" data-de="${k}">Aucun</button></div><p class="s-dit" id="s-${k}" aria-live="polite"></p></div>`;
  ctx.tiroir(`<div class="s-boite"><h2 tabindex="-1">Stop et objectif${court ? ', à découvert' : ''}</h2><div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small data-px="${id}">${prixDe(a)}</small></p><small>${court ? 'Vendu à' : 'Prix de revient'}<b>${prixDe(a, p.px)}</b></small></div>${champ('stop', 'Stop')}${champ('but', 'Objectif')}<p class="t-avis" role="status"></p><button type="button" class="bouton plein-large" data-valider>Enregistrer</button></div>`, { classe: 's-sorties', monter: (d, clore) => {
    const champs = { stop: $('[data-prix="stop"]', d), but: $('[data-prix="but"]', d) }, ok = $('[data-valider]', d), avis = $('.t-avis', d), lu = () => ({ stop: lirePrixEcrit(champs.stop.value), but: lirePrixEcrit(champs.but.value) });
    const faux = (k, v) => (v === null || a.prix === null ? '' : Number.isNaN(v) ? 'Écrivez un prix, par exemple ' + ecrire(a, a.prix * (1 + (k === 'but' ? s : -s) * .05)) + '.' : k === 'stop' && s * (a.prix - v) <= 0 ? `Le stop se place ${court ? 'au-dessus du' : 'sous le'} prix du moment, ${prixDe(a)}.` : k === 'stop' && court && v >= p.liquidation ? `Le stop se place sous ${prixDe(a, p.liquidation)} : à ce prix, tout se referme et la mise est perdue.` : k === 'but' && s * (v - a.prix) <= 0 ? `L’objectif se place ${court ? 'sous le' : 'au-dessus du'} prix du moment, ${prixDe(a)}.` : '');
    const dire = () => { const v = lu(); let bon = true; for (const k of ['stop', 'but']) { const x = v[k], f = faux(k, x), z = $('#s-' + k, d), g = x && !f ? vendue(p, x, c) : 0; if (f) bon = false; champs[k].setAttribute('aria-invalid', !!f); if (!f) champs[k].removeAttribute('aria-invalid'); z.className = 's-dit' + (f ? ' faux' : ''); z.innerHTML = typo(f || (x === null ? (k === 'stop' ? (court ? `Sans stop, tout se referme à ${prixDe(a, p.liquidation)}, et la mise est perdue.` : 'Sans stop, rien n’arrête la perte.') : 'Sans objectif, la position reste ouverte.') : `${pct((x / a.prix - 1) * 100, 1)} du prix. Résultat : <b class="${teint(g)}">${signe(g)}</b>${k === 'but' && v.stop && !faux('stop', v.stop) && s * (a.prix - v.stop) > 0 ? `, soit ${nb((x - a.prix) / (a.prix - v.stop), 1)} fois le risque` : ''}`)); } ok.classList.toggle('pale', !bon); return bon; };
    d.addEventListener('input', () => { avis.textContent = ''; dire(); });
    d.addEventListener('click', (e) => { const b = e.target.closest('[data-puce]'); if (!b || a.prix === null) return; const k = b.dataset.de, n = +b.dataset.puce, st = lu().stop, ecart = st && s * (a.prix - st) > 0 ? Math.abs(a.prix - st) : a.prix * (pas || 5) / 100, x = pas ? (k === 'stop' ? a.prix * (1 - s * n * pas / 100) : a.prix + s * n * ecart) : a.prix * (1 + (k === 'stop' ? -s : s) * n / 100); if (n && net(x) <= 0) { avis.textContent = 'Un prix ne descend pas sous zéro.'; avis.className = 't-avis gros'; return; } champs[k].value = !n ? '' : ecrire(a, net(x)); avis.textContent = ''; dire(); });
    champs.stop.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); champs.but.focus(); champs.but.select(); } }); champs.but.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); ok.click(); } });
    ok.addEventListener('click', async () => { if (ok.dataset.va) return; if (!dire()) { const k = ['stop', 'but'].find((x) => faux(x, lu()[x])); champs[k]?.focus(); return; } const v = lu(); ok.dataset.va = 1; ok.setAttribute('aria-busy', 'true'); ok.textContent = 'Un instant…'; const r = await sorties(c, id, v.stop, v.but, cote); ok.removeAttribute('aria-busy'); delete ok.dataset.va;
      if (!r.ok) { if (!d.isConnected) { ctx.dire(r.motif); return; } ok.textContent = 'Enregistrer'; avis.textContent = typo(r.motif); avis.className = 't-avis gros'; ctx.humeur('peine', 1, 1.8); return; }
      ctx.garder(); if (d.isConnected) { ok.classList.add('fait'); ok.textContent = 'Enregistré'; await attendre(calme.matches ? 0 : 420); clore(); } ctx.dire(v.stop || v.but ? `${a.n} : ${[v.stop && `stop à ${prixDe(a, v.stop)}`, v.but && `objectif à ${prixDe(a, v.but)}`].filter(Boolean).join(', ')}.` : `${a.n} : ni stop, ni objectif. C’est vous qui ${m.verbe}.`); ctx.rafraichir(); });
    dire(); if (!c.vrai) return undefined; ctx.surveiller(); return ctx.auCours((ids) => { if (ids.has(id) && d.isConnected) dire(); });
  } });
}
