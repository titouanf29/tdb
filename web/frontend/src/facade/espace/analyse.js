// L'analyse d'un actif, dans ses trois versions, toujours ouverte : le score et cinq choses à regarder pour qui débute ; le score, le mot juste et ce qu'il veut dire pour qui a les bases ; une lecture et des tableaux pour qui trade déjà.
// Les nombres viennent tous du même dossier, calculé par le serveur : les trois versions ne peuvent pas se contredire. Dans la visite, le même calcul se fait sur les prix d'exemple, et la page le dit.
import { ouvrirPartieDe } from './ancres.js';
import { $, $$, esc, poser, borne, calme } from './commun.js';
import { icone } from '../cases.js';
import { actif, prixDe } from '../mondes.js';
import { nb, pct, teint } from './compte.js';
import { enGros as argent } from './nombres.js';
import { epure, brut } from './simple.js';
import { dossierDe, lireDossier, socleDe } from '../donnees/analyse.js';
import { points, titreDe, le, bientot, avecArticle } from './lecture.js';
import { scoreDe, AVERTIR } from './score-dit.js';
import { direSignes, FAMILLES } from './score-mots.js';
import { carteScore, scoreAttendu, roue, douze, compteDit, marqueDe, remplir } from './score.js';
import { carteRegarder } from './regarder.js';
import { enPhrase } from '../imprevu.js';

const repereDe = (d) => (d.force ? avecArticle(d.force.repere.nom) : null), DATES = 'Résultats, dividende, décisions de taux : avec un compte, ses vraies dates s’affichent ici.';
const court = (iso) => { const [y, m, j] = iso.split('-'); return `${j}/${m}/${y.slice(2)}`; }, prix = (a) => (v) => esc(prixDe(a, v));

/* ---------- 1 : le mot, le chiffre, et ce qu'il veut dire ---------- */
const barres = (l) => { const M = Math.max(...l.map(([, v]) => Math.abs(v)), 1); return `<dl class="an-barres">${l.map(([n, v]) => `<div><dt>${esc(n)}</dt><dd class="${teint(v)}"><i style="--k:${(Math.abs(v) / M).toFixed(3)}"></i>${pct(v, 1)}</dd></div>`).join('')}</dl>`; };
const part = ([p, o, m]) => `<div class="an-part" style="--p:${p};--o:${o};--m:${m}" role="img" aria-label="${p} %, contre ${o} % d’ordinaire"><i class="marge"></i><i class="ici"></i><i class="ord"></i></div><p class="an-legende"><span class="ici">cette situation, et sa marge</span><span class="ord">d’ordinaire</span></p>`;
const plus = (x) => (x.barres ? barres(x.barres) : x.part ? part(x.part) : '');
// les quatre chiffres que tout le monde cite, écrits en clair, sans rien à déplier ; on en touche un, il s'explique (expliquer.js). Un chiffre que le dossier n'a pas n'a pas de ligne
const hautBas = (r) => (r >= 70 ? 'haut' : r > 55 ? 'plutôt haut' : r >= 45 ? 'ni haut ni bas' : r > 30 ? 'plutôt bas' : 'bas');
function cites(d) {
  const t = d.temps.find((x) => x.unite === 'jour') || { moyennes: {} }, moy = (n) => { const x = t.moyennes[n]; return x && [`m${n}`, `Moyenne ${n} jours`, Math.abs(x.ecart) < .05 ? 'au même prix' : `${nb(Math.abs(x.ecart), 1)} % ${x.ecart > 0 ? 'au-dessus' : 'en dessous'}`]; };
  const l = [moy(50), moy(200), t.rsi !== null && t.rsi !== undefined && ['rsi', 'RSI', `${nb(t.rsi, 0)}, ${hautBas(Math.round(t.rsi))}`], d.volume && ['vol', 'Volume', `${nb(d.volume.fois, 1)} fois l’habitude`]].filter(Boolean);
  return l.length ? `<h3>En chiffres</h3><div class="an-cites">${l.map(([cle, nom, dit]) => `<button type="button" data-expliquer="${cle}" aria-haspopup="dialog"><span>${nom}</span><b>${dit}</b></button>`).join('')}</div>` : '';
}
function bases(a, d) {
  const l = points(d, { nom: a.n, px: (v) => prixDe(a, v), argent }), rdv = d.rendez_vous.slice(0, 3);
  return `<section class="carte"><div class="tete-bloc"><h2>L’analyse</h2><small class="an-aide">Touchez une ligne : elle s’explique.</small></div><div class="an-points">${l.map((x) => `<details data-pt="${x.id}"><summary><span class="an-dit"><b>${x.nom}</b><span>${esc(x.dit)}</span></span><span class="an-chiffre ${x.teinte ? (x.teinte === 'hausse' ? 'plus' : 'moins') : ''}"><b>${esc(x.chiffre)}</b><small>${x.sous}</small></span>${icone('bas')}</summary><div class="an-veut">${plus(x)}<p>${esc(x.veut)}</p></div></details>`).join('')}</div>${cites(d)}${rdv.length || d.attend.length ? `<h3>À venir</h3><ul class="an-rdv">${rdv.map((x) => `<li><b>${x.jours === 0 ? 'Aujourd’hui' : x.jours === 1 ? 'Demain' : `${x.estime ? 'Vers le ' : 'Le '}${le(x.quand)}`}</b><span>${esc(titreDe(x))}${x.heure ? `, ${x.heure.replace(':', '\u202fh\u202f').replace(/\u202f00$/, '')}` : ''}</span></li>`).join('') || '<li><span>Je regarde son agenda…</span></li>'}</ul>` : d.exemple ? `<h3>À venir</h3><p class="doux an-pied">${DATES}</p>` : ''}<p class="doux an-pied">Des constats sur le passé, pas une prévision.</p></section>`;
}

/* ---------- 2 : une lecture d'un coup d'œil, puis des tableaux ---------- */
// de part et d'autre du prix : le premier niveau à plus d'un tiers de jour ordinaire ; sinon, jusqu'où il est allé dans l'année. ici : le niveau sur lequel il est posé en ce moment
const POSE = .33;
export function couloir(d) {
  const an = d.annee, o = d.agitation?.ordinaire, q = an && an.entiere ? 'de l’année' : 'connu', loin = (prix) => { const e = Math.abs(prix / d.prix - 1) * 100; return { prix, e, atr: o ? e / o : null }; };
  const bord = (cote, v, nom, bout) => { const l = d.niveaux.filter((x) => x.cote === cote && x.jours >= POSE).sort((x, y) => x.jours - y.jours)[0]; if (l) return { ...loin(l.prix), nom }; const x = v > 0 && (cote === 'dessus' ? v > d.prix : v < d.prix) ? loin(v) : null; return x && (x.atr === null || x.atr >= POSE) ? { ...x, nom: `${bout} ${q}` } : null; };
  return { h: bord('dessus', an && an.haut, 'Résistance', 'Plus haut'), b: bord('dessous', an && an.bas, 'Support', 'Plus bas'), ici: d.niveaux.filter((x) => x.jours < POSE).sort((x, y) => x.jours - y.jours)[0] || null };
}
const pourUn = (x) => `${nb(x, x >= 10 ? 0 : 1)} pour 1`;
function lecture(a, d) {
  const s = d.score && scoreDe(d.score.signes), px = prix(a), L = d.score ? direSignes(d.score, { monde: a.monde, repere: repereDe(d) }) : [], { h, b, ici: sur } = couloir(d), x = bientot(d), bord = (y, sens) => (y ? `<div><dt>${y.nom}</dt><dd><b>${px(y.prix)}</b><small>${sens}${nb(y.e, 1)}\u202f%${y.atr === null ? '' : `, ${nb(y.atr, 1)} ATR`}</small></dd></div>` : `<div><dt>${sens === '+' ? 'Au-dessus' : 'En dessous'}</dt><dd><b>Rien</b><small>${sens === '+' ? 'il est à son plus haut' : 'il est à son plus bas'}</small></dd></div>`);
  const cellule = (cle) => { const y = L.find((z) => z.cle === cle); return `<button type="button" class="an-signe" data-expliquer="${cle}" aria-haspopup="dialog" aria-label="${esc(`${y.nom} : ${y.valeur || 'pas de chiffre'}. Expliquer`)}">${marqueDe(y.marque)}<span>${y.nom}</span><b>${y.valeur || '<small>pas de chiffre</small>'}</b></button>`; };
  const tete = s ? `<div class="an-verdict">${roue(s)}<div><p class="sc-grand" data-sens="${s.sens}">${s.mot}</p>${douze(s)}<p class="sc-compte">${compteDit(s)}</p></div></div>` : '<p class="doux">Pas assez de jours connus pour un score.</p>';
  const place = h || b ? `<div class="an-place"><h3>La place, de chaque côté</h3>${h && b ? `<div class="an-couloir" style="--k:${borne(b.e / (b.e + h.e), .03, .97).toFixed(3)}" aria-hidden="true"><i></i></div>` : ''}<dl class="an-bords">${bord(b, '−')}${bord(h, '+')}</dl>${sur ? `<p>Le prix est sur un niveau : <b>${px(sur.prix)}</b>, touché ${sur.touches} fois en un an.</p>` : ''}${h && b ? `<p>D’un bord à l’autre : <b>${pourUn(h.e / b.e)}</b> à l’achat, <b>${pourUn(b.e / h.e)}</b> à la vente. Frais non compris.</p>` : ''}${x ? `<p>${esc(titreDe(x))} : ${x.jours === 0 ? 'aujourd’hui' : x.jours === 1 ? 'demain' : `${x.estime ? 'vers le' : 'le'} ${le(x.quand)}`}.</p>` : ''}</div>` : '';
  return `<section class="carte an-lecture" data-score tabindex="-1" aria-label="Analyse"><div class="tete-bloc"><h2>Analyse</h2>${d.exemple ? '<small>Prix d’exemple, vrais calculs</small>' : ''}</div><div class="an-lue"><div>${tete}${place}</div>${L.length ? `<div class="an-matrice">${FAMILLES.map(([, nom, cles]) => `<div role="group" aria-label="${nom}"><h3>${nom}</h3>${cles.map(cellule).join('')}</div>`).join('')}</div>` : ''}</div><p class="sc-avis">${AVERTIR} <button type="button" class="lien-simple" data-sc-comment aria-haspopup="dialog">Comment il se calcule</button></p></section>`;
}

/* les tableaux */
const RIEN = '<span class="tb-rien" role="img" aria-label="pas de chiffre">·</span>', ou = (v, f) => (v === null || v === undefined ? RIEN : f(v)), col = (v, n = 1) => ou(v, (x) => `<span class="${teint(x)}">${pct(x, n)}</span>`), stat = (t, v, dit = '') => `<div><dt>${t}</dt><dd>${v}${dit ? ` <small>${dit}</small>` : ''}</dd></div>`;
const tab = (nom, tetes, lignes, classe = '') => `<div class="an-tour"><table class="an-t ${classe}"><caption class="invisible">${nom}</caption><thead><tr>${tetes.map((t, i) => `<th scope="col"${i && t !== 'Événement' ? '' : ' class="g"'}>${t || '<span class="invisible">Mesure</span>'}</th>`).join('')}</tr></thead><tbody>${lignes.join('')}</tbody></table></div>`, rang = (t, ...v) => `<tr><th scope="row">${t}</th>${v.map((x) => `<td>${x}</td>`).join('')}</tr>`;
const carte = (titre, html, dit = '', large = false) => (html ? `<section class="carte${large ? ' an-large' : ''}"><div class="tete-bloc"><h2>${titre}</h2>${dit ? `<small>${dit}</small>` : ''}</div>${html}</section>` : '');
// le nom d'une mesure s'ouvre : d'où elle vient, comment la lire, ce qu'elle a valu
const mesure = (cle, nom) => `<button type="button" class="an-mesure" data-expliquer="${cle}" aria-haspopup="dialog">${nom}</button>`;
const NOMS = { jour: 'Jour', semaine: 'Semaine', mois: 'Mois' }, SUR = { dessus: '> MM200', dessous: '< MM200' }, SENS = { hausse: 'mois +', baisse: 'mois −', plat: 'mois plat' };
function tableaux(a, d) {
  const px = prix(a), T = d.temps, dec = (v) => nb(v, Math.min(4, Math.abs(v) >= 100 ? 0 : Math.abs(v) >= 1 ? 2 : Math.abs(v) >= .01 ? 3 : 4)).replace('-', '−'), crypto = a.monde === 'crypto', u = crypto ? 'j' : 'séances';
  const lire = (f) => T.map(f), unites = T.length ? tab('Indicateurs par unité de temps', ['', ...lire((t) => NOMS[t.unite])], [rang(mesure('rsi', 'RSI 14'), ...lire((t) => ou(t.rsi, (v) => nb(v, 0)))), rang(mesure('macd', 'MACD'), ...lire((t) => ou(t.macd, dec))), rang('Signal', ...lire((t) => ou(t.signal, dec))), rang(mesure('adx', 'ADX 14'), ...lire((t) => ou(t.adx, (v) => nb(v, 0)))), rang('DI+ / DI−', ...lire((t) => (t.adx === null ? RIEN : `${nb(t.plus, 0)} / ${nb(t.moins, 0)}`))), rang(mesure('atr', 'ATR 14'), ...lire((t) => ou(t.atr_pct, (v) => `${nb(v, v < 1 ? 2 : 1)}\u202f%`))), ...['20', '50', '200'].map((n) => rang(mesure(`m${n}`, `Écart MM${n}`), ...lire((t) => col(t.moyennes[n] && t.moyennes[n].ecart))))]) : '';
  const ici = `<tr class="ici"><th scope="row"><span data-px="${esc(a.id)}">${px(d.prix)}</span></th><td colspan="4">Prix</td></tr>`, h = d.niveaux.filter((x) => x.cote === 'dessus'), b = d.niveaux.filter((x) => x.cote === 'dessous'), niv = (x) => rang(px(x.prix), nb(x.touches, 0), court(x.dernier).slice(0, 5), pct(x.ecart, 1), nb(x.jours, 1)), niveaux = d.niveaux.length ? tab('Niveaux', ['Prix', 'Touches', 'Dernière', 'Écart', 'ATR'], [...h.map(niv), ici, ...b.map(niv)], 'an-niv') : '<p class="doux">Aucun prix touché deux fois à moins de quinze ATR.</p>';
  const f = d.force, P = d.performances, L = [['semaine', '1 sem.'], ['mois', '1 mois'], ['trois_mois', '3 mois'], ['an', '1 an']], force = f ? tab('Force relative', ['', esc(f.repere.nom), 'Écart'], L.map(([k, t]) => rang(t, col(f[k] && f[k].autre), ou(f[k] && f[k].ecart, (v) => `<span class="${teint(v)}">${v < 0 ? '−' : '+'}${nb(Math.abs(v), 1)}</span>`)))) : '';
  const perf = `<dl class="p-stats an-st">${stat('6 mois', col(P.six_mois))}${stat('Depuis janvier', col(P.janvier))}${stat('3 ans', col(P.trois_ans))}${stat('5 ans', col(P.cinq_ans))}</dl>`;
  const p = d.passe, passe = p.raison ? '' : `<dl class="p-stats an-st">${stat('Cas', p.cas, `depuis ${p.depuis.slice(0, 4)}`)}${p.assez ? `${stat(`En hausse à ${p.bougies} ${u}`, `${nb(p.hausse, 0)}\u202f%`, `±\u202f${nb(p.marge, 0)}`)}${stat('D’ordinaire', `${nb(p.ordinaire, 0)}\u202f%`)}${stat('Médiane', col(p.milieu), `ord. ${pct(p.ordinaire_milieu, 1)}`)}${stat('Quartile bas', col(p.quart_bas))}${stat('Quartile haut', col(p.quart_haut))}` : `${stat('En hausse', RIEN, 'moins de 30 cas')}${stat('D’ordinaire', `${nb(p.ordinaire, 0)}\u202f%`)}`}</dl>`;
  const e = d.entreprise, k = e && e.devise, cases = e ? [stat('Capitalisation', ou(e.vaut, (v) => argent(v, k))), stat('PER', ou(e.per, (v) => nb(v, 1))), stat('Prix / fonds propres', ou(e.prix_sur_fonds, (v) => nb(v, 1))), stat('Dividende', ou(e.dividende, (v) => `${nb(v, 2)}\u202f%`)), stat('Ventes, 12 mois', ou(e.ventes, (v) => argent(v, e.devise_comptes)), e.croissance_ventes === null ? '' : `derniers comptes : ${pct(e.croissance_ventes, 1)} sur un an`), stat('Bénéfice, 12 mois', ou(e.benefice, (v) => argent(v, e.devise_comptes).replace('-', '−')), e.croissance_benefice === null ? '' : `par action, derniers comptes : ${pct(e.croissance_benefice, 1)} sur un an`), stat('Marge nette', ou(e.marge, (v) => `${nb(v, 1).replace('-', '−')}\u202f%`)), stat('Dette / fonds propres', ou(e.dette_sur_fonds, (v) => `${nb(v, 0)}\u202f%`))].filter((x) => !x.includes('tb-rien')) : [], boite = cases.length ? `<dl class="p-stats an-st">${cases.join('')}</dl>` : ''; // la source tait parfois les comptes : une case vide n'apprend rien
  const g = d.agitation, V = d.volume, q = d.qualite, etat = `<dl class="p-stats an-st">${g ? stat('ATR, rang 1 an', ou(g.rang, (v) => nb(v, 0)), 'sur 100') : ''}${V ? stat('Volume, rang 1 an', ou(V.rang, (v) => nb(v, 0)), `le ${court(V.le).slice(0, 5)}`) : ''}${f ? stat(`Corrélation ${esc(f.repere.nom)}`, ou(f.ensemble, (v) => nb(v, 2).replace('-', '−')), '52 sem.') : ''}${e && e.beta !== null ? stat('Bêta', nb(e.beta, 2)) : d.contrat ? stat('Sauts de contrat', nb(d.contrat.sauts, 0), '1 an') : ''}</dl>`;
  const doute = q && (q.source !== 'yahoo' || (q.niveau && q.niveau !== 'ok') || q.trous) ? [q.source === 'cache_expire' ? 'cours périmés' : q.source !== 'yahoo' ? 'source de secours' : '', q.douteuses ? `${q.douteuses} bougies douteuses` : '', q.trous ? `${q.trous} trou${q.trous > 1 ? 's' : ''} dans l’année` : ''].filter(Boolean).join(', ') : '';
  const rdv = d.rendez_vous.length ? tab('Rendez-vous', ['Date', 'Événement', 'Jours'], d.rendez_vous.map((x) => `<tr><th scope="row">${x.estime ? '≈ ' : ''}${court(x.quand)}${x.heure ? ` <small>${x.heure}</small>` : ''}</th><td class="g">${esc({ resultats: 'Résultats', dividende: 'Dividende détaché' }[x.genre] || x.titre)}</td><td>${x.jours}</td></tr>`), 'an-ag') : d.exemple ? `<p class="doux an-pied">${DATES}</p>` : '';
  const g1 = [carte('Indicateurs', unites, doute || 'Touchez un nom : il s’explique.'), carte('Force relative', force ? force + perf : perf)], g2 = [carte('Niveaux', niveaux, '1 an'), carte('Contexte', etat + rdv), carte('Cas semblables', passe, p.raison ? '' : `${SUR[p.moyenne]}, ${SENS[p.mois]}`)];
  return `<div class="an-brut"><div>${g1.join('')}</div><div>${g2.join('')}</div>${carte('Entreprise', boite, e && e.arretes_au ? `Comptes au ${court(e.arretes_au)}` : '', true)}</div>`;
}

/* ---------- le bloc, dans la page ---------- */
// deux morceaux : le score, en tête et sur toute la largeur, et le reste. Pour qui trade déjà, le premier est toute la lecture, le second les tableaux
const versions = (c, a, d) => (brut(c) ? [lecture(a, d), tableaux(a, d)] : [carteScore(d, { monde: a.monde, repere: repereDe(d), simple: epure(c), exemple: d.exemple }), epure(c) ? carteRegarder(a, d) : bases(a, d)]);
const titre = (c) => (brut(c) ? 'Analyse' : epure(c) ? 'Ce qu’il faut regarder' : 'L’analyse'), cadre = (c, html) => (brut(c) ? `<div class="an-brut"><section class="carte an-large">${html}</section></div>` : `<section class="carte">${html}</section>`);
const attente = (c) => [scoreAttendu, cadre(c, `<h2>${titre(c)}</h2><p class="doux an-attend" role="status">${brut(c) ? 'Calcul en cours…' : 'Un instant, je lis ses dix dernières années.'}</p>`)];
const muet = (c, dit) => ['', cadre(c, `<h2>${titre(c)}</h2><p class="doux">${dit}</p><button type="button" class="lien-simple" data-an-encore>Réessayer</button>`)];
const courte = (c) => ['', epure(c) ? '' : cadre(c, `<h2>${titre(c)}</h2><p class="doux">Trop peu de jours connus pour en dire quelque chose.</p>`)];
/** Les séries dont ce bloc a besoin : aucune, le serveur lit les siennes. */
export const besoinsAnalyse = () => [];
const ici = (c, id) => { const a = actif(id); if (!a) return ['', '']; const d = dossierDe(a.id); return d ? versions(c, a, d) : attente(c); };
/** Le score, en tête de page ; pour qui trade déjà, avec sa lecture. */
export const blocScore = (c, id) => (!actif(id) ? '' : `<div class="an-bloc" data-analyse-score="${esc(id)}">${ici(c, id)[0]}</div>`);
/** L'analyse, tout de suite : le dossier s'il est déjà là, une attente sinon. */
export const blocAnalyse = (c, id) => (actif(id) ? `<div class="an-bloc" data-analyse="${esc(id)}">${ici(c, id)[1]}</div>` : '');
/** Va chercher le dossier, le pose, le tient à jour. Rend de quoi tout arrêter. */
// un tableau plus large que l'écran se fait défiler, au doigt et au clavier
const tourner = (o) => { for (const x of $$('.an-tour', o)) { const large = x.scrollWidth > x.clientWidth + 1; if (large) { x.tabIndex = 0; x.setAttribute('role', 'group'); x.setAttribute('aria-label', $('caption', x).textContent); } else { x.removeAttribute('tabindex'); x.removeAttribute('role'); x.removeAttribute('aria-label'); } } };
export function monterAnalyse(r, ctx, id) {
  const c = ctx.c, a = actif(id), z = a && $(`[data-analyse="${CSS.escape(a.id)}"]`, r), y = a && $(`[data-analyse-score="${CSS.escape(a.id)}"]`, r); if (!z) return () => {}; let fin = false, minuterie = 0, reste = 3, montre = socleDe(a.id), pose = Date.now(); const fil = new AbortController();
  // ce que la personne avait ouvert le reste ; ce qui n'a pas changé n'est pas réécrit
  const mettre = (o, html) => { if (!o || o.dit === html) return; o.dit = html; const ouverts = $$('details[open]', o).map((x) => x.dataset.pt), ou = o.contains(document.activeElement) ? document.activeElement.closest('[data-pt]')?.dataset.pt : null, vues = !!$('.sc-roue[data-vu]', o); poser(o, html); for (const k of ouverts) { const x = $(`[data-pt="${k}"]`, o); if (x) x.open = true; } if (ou) $(`[data-pt="${ou}"] summary`, o)?.focus({ preventScroll: true }); if (vues) for (const x of $$('.sc-roue', o)) x.dataset.vu = 1; remplir(o); tourner(o); };
  const dire = ([haut, bas]) => { mettre(y, haut); mettre(z, bas); };
  let dit = dossierDe(a.id);
  const lire = async () => {
    clearTimeout(minuterie); let d; const avant = dossierDe(a.id);
    try { d = await lireDossier(a.id); } catch (e) { if (!fin && !avant) dire(muet(c, esc(enPhrase(e)))); return; }
    if (fin) return; if (!d) { dire(courte(c)); return; }
    // un dossier neuf se montre tout de suite ; un prix qui bouge refait les écarts une fois par minute au plus, le prix lui-même suit à part (data-px)
    const neuf = socleDe(a.id) !== montre || $('.an-attend', z); if (neuf || (d !== dit && Date.now() - pose > 6e4)) { montre = socleDe(a.id); dit = d; pose = Date.now(); dire(versions(c, a, d)); if (neuf) ctx.racine.dispatchEvent(new CustomEvent('dossier', { detail: a.id })); }
    if (d.attend.length && reste-- > 0) minuterie = setTimeout(lire, 4500); // l'agenda ou les comptes arrivent après
  };
  r.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if ('anEncore' in b.dataset) { dire(attente(c)); z.tabIndex = -1; z.focus({ preventScroll: true }); lire(); } }, { signal: fil.signal });
  const veille = c.vrai ? ctx.auCours((ids) => { if (ids.has(a.id) && !document.hidden) lire(); }) : null; const taille = new ResizeObserver(() => tourner(z)); taille.observe(z); remplir(z); if (y) remplir(y); lire();
  return () => { fin = true; clearTimeout(minuterie); fil.abort(); taille.disconnect(); veille?.(); };
}
/** Toucher la pastille mène au score, là où il s'explique. */
export function allerAuScore(ctx) { const k = $('.feuille-e [data-score]', ctx.racine); if (!k) return; ouvrirPartieDe(k); k.focus({ preventScroll: true }); k.scrollIntoView({ block: 'start', behavior: calme.matches ? 'auto' : 'smooth' }); }
