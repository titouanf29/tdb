// L'analyse d'un actif, dans ses trois versions : trois phrases et un dessin pour qui débute ; le mot juste, son chiffre et ce qu'il veut dire pour qui a les bases ; des tableaux pour qui trade déjà.
// Les nombres viennent tous du même dossier, calculé par le serveur : les trois versions ne peuvent pas se contredire. Dans la visite, rien : ses prix sont inventés, une analyse le serait aussi.
import { $, $$, esc, poser, borne } from './commun.js';
import { icone } from '../cases.js';
import { actif, prixDe } from '../mondes.js';
import { nb, pct, teint } from './compte.js';
import { epure, brut } from './simple.js';
import { sujet } from './reperes.js';
import { dossierDe, lireDossier } from '../donnees/analyse.js';
import { ouIlEnEst, agite, enArgent, bientot, direRendezVous, points, titreDe, le } from './lecture.js';

const petit = (s) => (/^(Le |La |L’(?!Oréal))/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s), nomDe = (a) => petit(sujet(a));
const SIGNES = { EUR: '€', USD: '$', GBP: '£', JPY: '¥' }, argent = (v, devise) => { const [d, u] = Math.abs(v) >= 1e12 ? [1e9, 'Md'] : Math.abs(v) >= 1e9 ? [1e9, 'Md'] : [1e6, 'M'], x = v / d; return `${nb(x, Math.abs(x) >= 100 ? 0 : 1)}\u00a0${u}\u202f${SIGNES[devise] || devise || ''}`.trim(); };
const court = (iso) => { const [y, m, j] = iso.split('-'); return `${j}/${m}/${y.slice(2)}`; }, prix = (a) => (v) => esc(prixDe(a, v));

/* ---------- 0 : trois phrases, un dessin ---------- */
const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juill.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const feuillet = (iso) => { const [, m, j] = iso.split('-').map(Number); return `<span class="an-date" aria-hidden="true"><small>${MOIS[m - 1]}</small><b>${j}</b></span>`; };
function simple(a, d) {
  const n = nomDe(a), ou = ouIlEnEst(d, n), an = d.annee, etat = agite(d), x = bientot(d), r = direRendezVous(x), px = prix(a), attend = d.attend.includes('rendez_vous') && !x;
  const regle = an ? `<div class="an-annee" style="--k:${borne(an.place / 100, .02, .98)}" role="img" aria-label="${esc(`Le prix entre son plus bas et son plus haut ${an.entiere ? 'd’un an' : 'connus'}`)}"><i></i><dl><div><dt>Au plus bas${an.entiere ? ' de l’année' : ''}</dt><dd>${px(an.bas)}</dd></div><div><dt>Au plus haut</dt><dd>${px(an.haut)}</dd></div></dl></div>` : '';
  const jauge = etat && d.agitation.rang !== null ? `<span class="an-onde" data-etat="${d.agitation.etat}" aria-hidden="true">${onde(d.agitation.rang)}</span>` : '';
  return `<h2>${esc(sujet(a))} en ce moment</h2><div class="an-simple">${ou ? `<div class="an-ou"><p class="an-grand">${esc(ou)}</p>${regle}</div>` : ''}<ul>${etat ? `<li>${jauge}<p><b>${etat}</b>${enArgent(d)}</p></li>` : ''}<li>${x ? feuillet(x.quand) : `<span class="an-date vide" aria-hidden="true">${icone('calendrier')}</span>`}<p><b>${attend ? 'Je regarde son agenda…' : esc(r.t)}</b>${attend ? '' : esc(r.s)}</p></li></ul></div>`;
}
// une ligne qui tremble d'autant plus que l'actif s'agite, par rapport à son année
function onde(rang) { const k = 3 + rang / 100 * 19, F = [0, .55, -.4, .9, -.75, .35, -1, .8, -.3, .6, -.5, 0]; return `<svg viewBox="0 0 64 52"><path d="M${F.map((v, i) => `${(3 + i * 58 / 11).toFixed(1)} ${(26 - v * k).toFixed(1)}`).join('L')}"/></svg>`; }

/* ---------- 1 : le mot, le chiffre, et ce qu'il veut dire ---------- */
const barres = (l) => { const M = Math.max(...l.map(([, v]) => Math.abs(v)), 1); return `<dl class="an-barres">${l.map(([n, v]) => `<div><dt>${esc(n)}</dt><dd class="${teint(v)}"><i style="--k:${(Math.abs(v) / M).toFixed(3)}"></i>${pct(v, 1)}</dd></div>`).join('')}</dl>`; };
const part = ([p, o, m]) => `<div class="an-part" style="--p:${p};--o:${o};--m:${m}" role="img" aria-label="${p} %, contre ${o} % d’ordinaire"><i class="marge"></i><i class="ici"></i><i class="ord"></i></div><p class="an-legende"><span class="ici">cette situation, et sa marge</span><span class="ord">d’ordinaire</span></p>`;
const plus = (x) => (x.barres ? barres(x.barres) : x.part ? part(x.part) : '');
function bases(a, d) {
  const l = points(d, { nom: a.n, px: (v) => prixDe(a, v), argent }), rdv = d.rendez_vous.slice(0, 3);
  return `<div class="tete-bloc"><h2>L’analyse</h2><small class="an-aide">Touchez une ligne : elle s’explique.</small></div><div class="an-points">${l.map((x) => `<details data-pt="${x.id}"><summary><span class="an-dit"><b>${x.nom}</b><span>${esc(x.dit)}</span></span><span class="an-chiffre ${x.teinte ? (x.teinte === 'hausse' ? 'plus' : 'moins') : ''}"><b>${esc(x.chiffre)}</b><small>${x.sous}</small></span>${icone('bas')}</summary><div class="an-veut">${plus(x)}<p>${esc(x.veut)}</p></div></details>`).join('')}</div>${rdv.length || d.attend.length ? `<h3>À venir</h3><ul class="an-rdv">${rdv.map((x) => `<li><b>${x.jours === 0 ? 'Aujourd’hui' : x.jours === 1 ? 'Demain' : `${x.estime ? 'Vers le ' : 'Le '}${le(x.quand)}`}</b><span>${esc(titreDe(x))}${x.heure ? `, ${x.heure.replace(':', '\u202fh\u202f').replace(/\u202f00$/, '')}` : ''}</span></li>`).join('') || '<li><span>Je regarde son agenda…</span></li>'}</ul>` : ''}<p class="doux an-pied">Des constats sur le passé, pas une prévision.</p>`;
}

/* ---------- 2 : des tableaux ---------- */
const RIEN = '<span class="tb-rien" role="img" aria-label="pas de chiffre">·</span>', ou = (v, f) => (v === null || v === undefined ? RIEN : f(v)), col = (v, n = 1) => ou(v, (x) => `<span class="${teint(x)}">${pct(x, n)}</span>`), stat = (t, v, dit = '') => `<div><dt>${t}</dt><dd>${v}${dit ? ` <small>${dit}</small>` : ''}</dd></div>`;
const tab = (nom, tetes, lignes, classe = '') => `<div class="an-tour"><table class="an-t ${classe}"><caption class="invisible">${nom}</caption><thead><tr>${tetes.map((t, i) => `<th scope="col"${i && t !== 'Événement' ? '' : ' class="g"'}>${t}</th>`).join('')}</tr></thead><tbody>${lignes.join('')}</tbody></table></div>`, rang = (t, ...v) => `<tr><th scope="row">${t}</th>${v.map((x) => `<td>${x}</td>`).join('')}</tr>`;
const carte = (titre, html, dit = '', large = false) => (html ? `<section class="carte${large ? ' an-large' : ''}"><div class="tete-bloc"><h2>${titre}</h2>${dit ? `<small>${dit}</small>` : ''}</div>${html}</section>` : '');
const NOMS = { jour: 'Jour', semaine: 'Semaine', mois: 'Mois' }, FLECHE = { hausse: '<span class="plus" role="img" aria-label="hausse">▲</span>', baisse: '<span class="moins" role="img" aria-label="baisse">▼</span>', plat: '<span role="img" aria-label="sans direction">■</span>' }, SUR = { dessus: '> MM200', dessous: '< MM200' }, SENS = { hausse: 'mois +', baisse: 'mois −', plat: 'mois plat' };
function tableaux(a, d) {
  const px = prix(a), T = d.temps, dec = (v) => nb(v, Math.min(4, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : Math.abs(v) >= .01 ? 3 : 4)).replace('-', '−'), crypto = a.monde === 'crypto', u = crypto ? 'j' : 'séances';
  const lire = (f) => T.map(f), unites = T.length ? tab('Indicateurs par unité de temps', ['', ...lire((t) => NOMS[t.unite])], [rang('RSI 14', ...lire((t) => ou(t.rsi, (v) => nb(v, 0)))), rang('MACD', ...lire((t) => ou(t.macd, dec))), rang('Signal', ...lire((t) => ou(t.signal, dec))), rang('ADX 14', ...lire((t) => ou(t.adx, (v) => nb(v, 0)))), rang('DI+ / DI−', ...lire((t) => (t.adx === null ? RIEN : `${nb(t.plus, 0)} / ${nb(t.moins, 0)}`))), rang('ATR 14', ...lire((t) => ou(t.atr_pct, (v) => `${nb(v, v < 1 ? 2 : 1)}\u202f%`))), ...['20', '50', '200'].map((n) => rang(`Écart MM${n}`, ...lire((t) => col(t.moyennes[n] && t.moyennes[n].ecart))))]) : '';
  const ici = `<tr class="ici"><th scope="row">${px(d.prix)}</th><td colspan="4">Prix</td></tr>`, h = d.niveaux.filter((x) => x.cote === 'dessus'), b = d.niveaux.filter((x) => x.cote === 'dessous'), niv = (x) => rang(px(x.prix), nb(x.touches, 0), court(x.dernier).slice(0, 5), pct(x.ecart, 1), nb(x.jours, 1)), niveaux = d.niveaux.length ? tab('Niveaux', ['Prix', 'Touches', 'Dernière', 'Écart', 'ATR'], [...h.map(niv), ici, ...b.map(niv)], 'an-niv') : '<p class="doux">Aucun prix touché deux fois à moins de quinze ATR.</p>';
  const f = d.force, P = d.performances, L = [['semaine', crypto ? '7 j' : '1 sem.'], ['mois', crypto ? '30 j' : '1 mois'], ['trois_mois', crypto ? '90 j' : '3 mois'], ['an', '1 an']], force = f ? tab('Force relative', ['', esc(f.repere.nom), 'Écart'], L.map(([k, t]) => rang(t, col(f[k] && f[k].autre), ou(f[k] && f[k].ecart, (v) => `<span class="${teint(v)}">${v < 0 ? '−' : '+'}${nb(Math.abs(v), 1)}</span>`)))) : '';
  const perf = `<dl class="p-stats an-st">${stat('6 mois', col(P.six_mois))}${stat('Depuis janvier', col(P.janvier))}${stat('3 ans', col(P.trois_ans))}${stat('5 ans', col(P.cinq_ans))}</dl>`;
  const n = d.note, C = n && [['Technique', 'technique'], ['Tendance', 'tendance'], ['Volume', 'volume'], ['Élan', 'elan'], ['Stabilité', 'stabilite'], ['Écart à la MM200', 'etirement']].filter(([, k]) => k in n.poids).sort((x, y) => n.poids[y[1]] - n.poids[x[1]]), signe = (v) => (v ? `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 0)}` : '0'), moteur = n ? `${tab('Composantes de la note', ['', 'Poids', 'Note'], C.map(([t, k]) => rang(t, `${nb(n.poids[k], 0)}\u202f%`, `<span class="an-jauge"><i style="--k:${n.composantes[k] / 100}"></i>${n.composantes[k]}</span>`)))}<dl class="p-stats an-st">${stat('Avant les portes', n.brut)}${stat(`Semaine ${FLECHE[n.fond] || ''}`, signe(n.portes.fond))}${stat(n.repere ? `${esc(n.repere)} ${FLECHE[n.marche] || ''}` : 'Marché', n.repere ? signe(n.portes.marche) : RIEN)}${stat('Écart à la MM200', ou(n.etirement, (v) => `${v < 0 ? '−' : '+'}${nb(Math.abs(v), 1)} <small>ATR</small>`))}</dl>` : '';
  const p = d.passe, passe = p.raison ? '' : `<dl class="p-stats an-st">${stat('Cas', p.cas, `depuis ${p.depuis.slice(0, 4)}`)}${p.assez ? `${stat(`En hausse à ${p.bougies} ${u}`, `${nb(p.hausse, 0)}\u202f%`, `±\u202f${nb(p.marge, 0)}`)}${stat('D’ordinaire', `${nb(p.ordinaire, 0)}\u202f%`)}${stat('Médiane', col(p.milieu), `ord. ${pct(p.ordinaire_milieu, 1)}`)}${stat('Quartile bas', col(p.quart_bas))}${stat('Quartile haut', col(p.quart_haut))}` : `${stat('En hausse', RIEN, 'moins de 30 cas')}${stat('D’ordinaire', `${nb(p.ordinaire, 0)}\u202f%`)}`}</dl>`;
  const e = d.entreprise, k = e && e.devise, cases = e ? [stat('Capitalisation', ou(e.vaut, (v) => argent(v, k))), stat('PER', ou(e.per, (v) => nb(v, 1))), stat('Prix / fonds propres', ou(e.prix_sur_fonds, (v) => nb(v, 1))), stat('Dividende', ou(e.dividende, (v) => `${nb(v, 2)}\u202f%`)), stat('Ventes, 12 mois', ou(e.ventes, (v) => argent(v, e.devise_comptes)), e.croissance_ventes === null ? '' : pct(e.croissance_ventes, 1)), stat('Bénéfice, 12 mois', ou(e.benefice, (v) => argent(v, e.devise_comptes).replace('-', '−')), e.croissance_benefice === null ? '' : pct(e.croissance_benefice, 1)), stat('Marge nette', ou(e.marge, (v) => `${nb(v, 1).replace('-', '−')}\u202f%`)), stat('Dette / fonds propres', ou(e.dette_sur_fonds, (v) => `${nb(v, 0)}\u202f%`))].filter((x) => !x.includes('tb-rien')) : [], boite = cases.length ? `<dl class="p-stats an-st">${cases.join('')}</dl>` : ''; // la source tait parfois les comptes : une case vide n'apprend rien
  const g = d.agitation, V = d.volume, q = d.qualite, etat = `<dl class="p-stats an-st">${g ? stat('ATR, rang 1 an', ou(g.rang, (v) => nb(v, 0)), 'sur 100') : ''}${V ? stat('Volume, rang 1 an', ou(V.rang, (v) => nb(v, 0)), `le ${court(V.le).slice(0, 5)}`) : ''}${f ? stat(`Corrélation ${esc(f.repere.nom)}`, ou(f.ensemble, (v) => nb(v, 2).replace('-', '−')), '52 sem.') : ''}${e && e.beta !== null ? stat('Bêta', nb(e.beta, 2)) : d.contrat ? stat('Sauts de contrat', nb(d.contrat.sauts, 0), '1 an') : ''}</dl>`;
  const doute = q && (q.source !== 'yahoo' || (q.niveau && q.niveau !== 'ok') || q.trous) ? [q.source === 'cache_expire' ? 'cours périmés' : q.source !== 'yahoo' ? 'source de secours' : '', q.douteuses ? `${q.douteuses} bougies douteuses` : '', q.trous ? `${q.trous} trou${q.trous > 1 ? 's' : ''} dans l’année` : ''].filter(Boolean).join(', ') : '';
  const rdv = d.rendez_vous.length ? tab('Rendez-vous', ['Date', 'Événement', 'Jours'], d.rendez_vous.map((x) => `<tr><th scope="row">${x.estime ? '≈ ' : ''}${court(x.quand)}${x.heure ? ` <small>${x.heure}</small>` : ''}</th><td class="g">${esc({ resultats: 'Résultats', dividende: 'Dividende détaché' }[x.genre] || x.titre)}</td><td>${x.jours}</td></tr>`), 'an-ag') : '';
  const g1 = [carte('Indicateurs', unites, doute), carte('Force relative', force ? force + perf : perf), carte('Cas semblables', passe, p.raison ? '' : `${SUR[p.moyenne]}, ${SENS[p.mois]}`)], g2 = [carte('Niveaux', niveaux, '1 an'), carte('Note du moteur', moteur, n ? `<b class="an-note">${n.note}</b> sur 100, v${n.version}` : ''), carte('Contexte', etat + rdv)];
  return `<div class="an-brut"><div>${g1.join('')}</div><div>${g2.join('')}</div>${carte('Entreprise', boite, e && e.arretes_au ? `Comptes au ${court(e.arretes_au)}` : '', true)}</div>`;
}

/* ---------- le bloc, dans la page ---------- */
const VERSIONS = (c, a, d) => (epure(c) ? simple(a, d) : brut(c) ? tableaux(a, d) : bases(a, d));
const attente = (c) => (brut(c) ? '<div class="an-brut"><div class="carte an-attend" role="status"><h2>Analyse</h2><p class="doux">Calcul en cours…</p></div></div>' : `<h2>${epure(c) ? 'En ce moment' : 'L’analyse'}</h2><p class="doux an-attend" role="status">Un instant, je lis ses dix dernières années.</p>`);
const muet = (c, dit) => { const x = `<h2>${brut(c) ? 'Analyse' : epure(c) ? 'En ce moment' : 'L’analyse'}</h2><p class="doux">${dit}</p><button type="button" class="lien-simple" data-an-encore>Réessayer</button>`; return brut(c) ? `<div class="an-brut"><div class="carte an-large">${x}</div></div>` : x; };
/** Les séries dont ce bloc a besoin : aucune, le serveur lit les siennes. */
export const besoinsAnalyse = () => [];
/** Le bloc, tout de suite : le dossier s'il est déjà là, une attente sinon. Dans la visite : rien. */
export function blocAnalyse(c, id) { const a = actif(id); if (!c.vrai || !a) return ''; const d = dossierDe(a.id); return `<section class="${brut(c) ? '' : 'carte '}an-bloc" data-analyse="${esc(a.id)}"${brut(c) ? ' aria-label="Analyse"' : ''}>${d ? VERSIONS(c, a, d) : attente(c)}</section>`; }
/** Va chercher le dossier, le pose, le tient à jour. Rend de quoi tout arrêter. */
export function monterAnalyse(r, ctx, id) {
  const c = ctx.c, a = actif(id), z = a && $(`[data-analyse="${CSS.escape(a.id)}"]`, r); if (!z) return () => {}; let fin = false, minuterie = 0, reste = 3; const fil = new AbortController();
  // ce que la personne avait ouvert le reste
  const dire = (html) => { const ouverts = $$('details[open]', z).map((x) => x.dataset.pt), ou = document.activeElement?.closest?.('[data-pt]')?.dataset.pt; poser(z, html); for (const k of ouverts) { const x = $(`[data-pt="${k}"]`, z); if (x) x.open = true; } if (ou && z !== document.activeElement) $(`[data-pt="${ou}"] summary`, z)?.focus({ preventScroll: true }); };
  const lire = async () => {
    clearTimeout(minuterie); let d; const avant = dossierDe(a.id);
    try { d = await lireDossier(a.id); } catch (e) { if (!fin && !avant) dire(muet(c, esc(e.message))); return; }
    if (fin) return; if (!d) { if (epure(c)) z.hidden = true; else dire(brut(c) ? '<div class="an-brut"><div class="carte an-large"><h2>Analyse</h2><p class="doux">Moins de trente séances connues.</p></div></div>' : '<h2>L’analyse</h2><p class="doux">Trop peu de jours connus pour en dire quelque chose.</p>'); return; }
    if (d !== avant || $('.an-attend', z)) dire(VERSIONS(c, a, d));
    if (d.attend.length && reste-- > 0) minuterie = setTimeout(lire, 4500); // l'agenda ou les comptes arrivent après
  };
  z.addEventListener('click', (e) => { if (!e.target.closest('[data-an-encore]')) return; dire(attente(c)); z.tabIndex = -1; z.focus({ preventScroll: true }); lire(); }, { signal: fil.signal });
  const veille = ctx.auCours((ids) => { if (ids.has(a.id) && !document.hidden) lire(); }); lire();
  return () => { fin = true; clearTimeout(minuterie); fil.abort(); veille?.(); };
}
