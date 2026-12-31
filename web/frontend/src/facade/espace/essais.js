// Ses stratégies, rejouées sur un seul actif : une ligne chacune, et ses essais juste dessous. Pour qui trade déjà.
import { $, $$, esc, poser } from './commun.js';
import { prixDe } from '../mondes.js';
import { lireBougies } from '../donnees/cours.js';
import { signe, pct, nb, teint } from './compte.js';
import { rejouer, maintenant, manque, suite, SansCours } from './moteur.js';
import { siennes, active, surLui, coursDe, depart, temps, veille, enBref, TAILLE } from './strategie.js';
import { statistiques, facteur } from './poste.js';
import { quandCourt } from './bougies.js';
import { table, monterTable } from './table.js';

const ISSUES = { but: 'Objectif', stop: 'Stop', suivi: 'Stop suiveur', signal: 'Signal', duree: 'Durée', soir: 'Fin de séance', cours: 'Encore ouvert' };
const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', ou = (v, f) => (v === null || v === undefined ? RIEN : f(v)), taux = (v) => (v / 10000 - 1) * 100;

// le rejeu d'une stratégie sur cet actif, gardé tant que ses cours n'ont pas bougé. attend : ses bougies arrivent ; r nul : il ne les a pas
const gardes = new Map();
function jouee(a, s) {
  const t = surLui(s, a.id); if (coursDe(t).some(([id, b]) => manque(id, b))) return { t, attend: true, r: null };
  try { const S = suite(a.id, t.bougie), cle = `${a.id}|${JSON.stringify(t)}`, g = gardes.get(cle); if (g?.S === S) return g; const x = { S, t, r: rejouer(t), m: maintenant(t, a.id) }; if (gardes.size > 40) gardes.clear(); gardes.set(cle, x); return x; } catch (e) { if (!(e instanceof SansCours)) throw e; return { t, r: null }; }
}
const lesSiennes = (c, a) => { const l = siennes(c); return l.length ? l : [{ ...depart(a.monde, c.rythme), prete: true }]; };
const chiffre = (id, nom, dit, v, f) => ({ id, nom, dit, v: (x) => (x.r && x.r.faits ? v(x.r) : null), html: (x) => (x.attend ? '<span class="tb-rien">…</span>' : ou(x.r && x.r.faits ? v(x.r) : null, f)) });
const couleur = (v) => `<span class="${teint(v)}">${pct(v, 1)}</span>`;
const COLONNES = [
  { id: 'nom', nom: 'Stratégie', sens: 1, v: (x) => x.s.nom, html: (x) => `<span><b>${esc(x.s.nom)}</b><small>${x.s.prete ? 'Réglage de départ, ' : ''}${TAILLE[x.t.bougie]}${x.surveillee ? ', surveillée' : ''}</small></span>` },
  { id: 'etat', nom: 'Maintenant', dit: 'Conditions réunies à cette bougie', v: (x) => (x.m ? x.m.manque : null), sens: 1, html: (x) => (x.attend ? '<span class="tb-rien">…</span>' : ou(x.m, (m) => (m.ok ? '<span class="tb-fort">réunies</span>' : `${m.oui} sur ${m.l.length}`))) },
  { ...chiffre('res', 'Résultat', 'Résultat sur la période, frais compris', (r) => taux(r.fin), couleur), tel: true },
  chiffre('garde', 'Conserver', 'Acheter une fois, et garder', (r) => taux(r.finGarde), (v) => pct(v, 1)), chiffre('creux', 'Creux', 'Le plus grand recul du compte', (r) => r.creux, (v) => `−${nb(v, 1)}\u202f%`),
  chiffre('n', 'Essais', 'Nombre d’essais terminés', (r) => r.faits, (v) => nb(v, 0)), chiffre('ok', 'Réussite', 'Part des essais gagnants', (r) => r.gagnes / r.faits * 100, (v) => `${nb(v, 0)}\u202f%`),
  chiffre('fp', 'Facteur', 'Gains divisés par pertes', facteur, (v) => nb(v, 2)), chiffre('esp', 'Espérance', 'Gain moyen d’un essai, en fois le risque', (r) => r.moy, (v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 2)}\u202fR`),
];
const coup = (e, S, a, b, k) => `<li><button type="button" data-coup="${k}"><span><b>${b === 's' ? 'Sem. du ' : ''}${quandCourt(S, e.i0, b)}</b><small>${ISSUES[e.issue]}, ${temps(b, Math.max(1, e.i1 - e.i0))}</small></span><span class="long">${prixDe(a, e.px)}<small>à ${prixDe(a, e.sortie)}</small></span><span class="${teint(e.r)}">${e.r < 0 ? '−' : '+'}${nb(Math.abs(e.r), 2)}\u202fR<small>${signe(e.euros, 0)}</small></span></button></li>`;
const montres = 6;
function deplier(d, x, a, ctx) {
  let tout = false;
  const dire = () => {
    const { t, r, S } = x, regle = enBref(t), l = r ? [...r.essais.keys()].reverse() : [];
    poser(d, `<div class="xp-coups">${regle}${x.attend ? '<p class="doux">Les bougies arrivent…</p>' : !r ? `<p class="doux">Pas de bougies de ${TAILLE[t.bougie]} pour cet actif.</p>` : !r.essais.length ? '<p class="doux">Aucun essai sur la période : ces conditions n’ont jamais été vraies ensemble.</p>' : `${statistiques(r)}<ul class="coups">${(tout ? l : l.slice(0, montres)).map((k) => coup(r.essais[k], S, a, t.bougie, k)).join('')}</ul>`}<p class="p-liens">${r?.essais.length ? '<button type="button" class="lien-simple" data-coup="tous">Tout voir sur le graphique</button>' : ''}${!tout && l.length > montres ? `<button type="button" class="lien-simple" data-tout>Les ${l.length} essais</button>` : ''}</p></div>`);
  };
  dire(); const fil = new AbortController();
  d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if ('tout' in b.dataset) { tout = true; dire(); $$('.coups button', d)[montres]?.focus({ preventScroll: true }); } else if (b.dataset.coup) ctx.racine.dispatchEvent(new CustomEvent('essais', { detail: { id: a.id, nom: x.s.nom, b: x.t.bougie, vente: x.t.sens === 'vente', l: x.r.essais, k: b.dataset.coup === 'tous' ? null : +b.dataset.coup } })); }, { signal: fil.signal });
  return { fermer: () => fil.abort() };
}
const opts = (c, a, ctx) => ({ id: `essais-${a.id}`, nom: `Vos stratégies sur ${a.n}`, colonnes: COLONNES, la: 'n', lignes: lesSiennes(c, a).map((s, i) => ({ ...jouee(a, s), s, i, surveillee: !s.prete && veille(c, s) })), cle: (x) => String(x.i), plus: (d, x) => deplier(d, x, a, ctx) });

const dedans = (c, a) => `<div class="tete-bloc"><h2>Stratégies<span class="xp-long"> sur cet actif</span></h2><button type="button" class="lien-simple" data-vers="${siennes(c).length ? 'regles' : 'creer'}">${siennes(c).length ? 'Toutes' : 'Créer ma stratégie'}</button></div>${table(opts(c, a))}`;
/** Les essais de sa stratégie en cours, posés sur le graphique de cet actif. */
export function poserEssais(ctx, a) {
  const s = active(ctx.c) || lesSiennes(ctx.c, a)[0]; ctx.avec(coursDe(surLui(s, a.id)), () => { const { t, r } = jouee(a, s); if (!r || !r.essais.length) { ctx.dire(r ? `Aucun essai de « ${s.nom} » sur cet actif.` : `Pas de bougies de ${TAILLE[t.bougie]} pour cet actif.`); return; } ctx.racine.dispatchEvent(new CustomEvent('essais', { detail: { id: a.id, nom: s.nom, b: t.bougie, vente: t.sens === 'vente', l: r.essais, k: null } })); });
}
export const blocEssais = (c, a) => `<section class="carte xp-essais">${dedans(c, a)}</section>`;
export function monterEssais(f, ctx, a) {
  const r = $('.xp-essais', f); if (!r) return null; let T = monterTable(r, opts(ctx.c, a, ctx));
  const l = lesSiennes(ctx.c, a).flatMap((s) => coursDe(surLui(s, a.id))).filter(([id, b]) => manque(id, b));
  // les petites bougies d'une stratégie rapide arrivent après la page
  if (l.length) lireBougies(l).then(() => { if (!r.isConnected || !T) return; T.fermer(); poser(r, dedans(ctx.c, a)); T = monterTable(r, opts(ctx.c, a, ctx)); }, () => {});
  return () => { T?.fermer(); T = null; };
}
