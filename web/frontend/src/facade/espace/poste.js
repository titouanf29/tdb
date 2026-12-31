// L'accueil de qui trade déjà : un poste de travail. Des chiffres, des tableaux, un graphique sous chaque ligne ; presque pas de phrases.
import { $, coupable, esc, poser, typo } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, prixVoulu, teintes, trace } from '../mondes.js';
import { codeDit } from '../donnees/symboles.js';
import { lireBougies, redemander } from '../donnees/cours.js';
import { euros, signe, pct, nb, total, valeur, gain, vendue, quantite, teint, actif, monde, sensDe, dIci } from './compte.js';
import { suite, ind, manque, recue, rejouer, origine, VRAI_ICI } from './moteur.js';
import { active, coursDe, enBref, veiller } from './strategie.js';
import { chandelles, quandEst } from './bougies.js';
import { table, monterTable } from './table.js';
import { boutonTouches, ouvrirTouches } from './touches.js';
import { traits, poserAlerte, retirerAlerte } from './marches.js';
import { vendreActif } from './vendre.js';
import { changerSorties } from './sorties.js';
import { refermer } from './decouvert.js';
import { variations, monterVariations, variationsSues, connusDe } from './variations.js';
import { pageDuSite } from '../adresses.js';
import { filCourt } from './fil.js';
import { vivreBloc } from './presse.js';
import { instant, monterInstant } from './instant.js';
import { douze, mini, piedScore, roue } from './score.js';
import { scoreIci, lireScores } from '../donnees/signes.js';
import { agendaDe, lireAgenda, oublierAgenda, heureDite, jourDit, dateDite, suiteDite } from './agenda.js';
import { finCourte } from './a-l-heure.js';
import { versOrdre } from './plage.js';

/* ---------- ce que dit un an de journées, actif par actif ---------- */
const lues = new Map(), sansAn = (id) => VRAI_ICI(id) && !recue(id, 'j') && !recue(id, 'a');
/** null : les cours d'un an ne sont pas là. En %, sauf le RSI (sur 100), le volume (en fois l'habitude), et les prix. Une crypto cote tous les jours : ses durées se comptent en jours, les autres en séances, comme dans services/dossier_actif.py. */
export function mesures(id) {
  if (sansAn(id)) return null; const a = actif(id), S = suite(id, 'j'); let m = lues.get(id); if (m && m.S === S) return m;
  const n = S.n - 1, p = a.prix ?? S.c[n], il = (k) => { const r = origine(S, k); return r < 0 ? null : (p / S.c[r] - 1) * 100; }, ecart = (k) => { const v = ind.moyenne(id, k, 'j')[n]; return v ? (p / v - 1) * 100 : null; }, de = origine(S, 'a') + 1, J = recue(id, 'j') || recue(id, 'a'), fini = S.clos && !(J && J.n < S.n) ? n : n - 1, mv = ind.volume(id, 'j'), amp = ind.amplitude(id, 'j')[n];
  m = { S, p5: il('s'), p21: il('m'), p63: il('t'), an: il('a'), rsi: ind.rsi(id, 'j')[n], atr: amp ? amp / p * 100 : null, m20: ecart(20), m50: ecart(50), m200: ecart(200), vol: mv && S.v[fini] && mv[fini - 1] ? S.v[fini] / mv[fini - 1] : null, haut: Math.max(p, ...S.h.slice(de)), bas: Math.min(p, ...S.l.slice(de)) }; lues.set(id, m); return m;
}

/* ---------- les colonnes ---------- */
// au téléphone, les cases sont étroites : au-delà de mille, les centimes n'y tiennent plus, et n'y apprennent rien
const TEL = () => matchMedia('(max-width:820px)').matches, bref = (v) => (Math.abs(v) >= 1000 && TEL() ? 0 : undefined);
const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', M = (x, k) => mesures(x.a.id)?.[k] ?? null, chiffre = (v, f) => (v === null || v === undefined ? RIEN : f(v));
export const enCouleur = (v, d = 1) => chiffre(v, (x) => `<span class="${teint(x)}">${pct(x, d)}</span>`);
const colonne = (id, nom, dit, f, g) => ({ id, nom, dit, g, v: (x) => M(x, id), html: (x) => (manque(x.a.id, 'a') ? '<span class="tb-rien">…</span>' : f(M(x, id), x)) });
// une variation se lit d'abord à sa teinte : d'autant plus soutenue que le mouvement est grand pour cet actif-là. Un jour ordinaire se mesure à son ATR ; sur n jours, à la racine de n.
const SEANCES = { jour: 1, p5: 5, p21: 21, p63: 63, an: 252 }, chaud = (x, k, v, d = 1) => chiffre(v, () => { const o = M(x, 'atr'); return `<span class="tb-chaud ${teint(v)}" style="--f:${o ? Math.min(1, Math.abs(v) / (o * Math.sqrt(SEANCES[k]) * 1.3)).toFixed(2) : 0}">${pct(v, d)}</span>`; }), duree = (id, nom, dit) => colonne(id, nom, dit, (v, x) => chaud(x, id, v, Math.abs(v) < 99.95 ? 1 : 0), 'Variations');
const sousNom = ({ a, p }) => { const quoi = p?.decouvert ? 'À découvert' : esc(codeDit(a.id)); return p?.fin ? `<small class="tb-suite"><span${p.decouvert ? '' : ' class="tb-code"'}>${quoi}</span><span class="tb-virgule">, </span><span class="tb-fin">${finCourte(p)}</span></small>` : `<small>${quoi}</small>`; };
export const NOM = { id: 'nom', nom: 'Actif', sens: 1, v: (x) => x.a.n, html: (x) => `${jeton(x.a)}<span><b>${coupable(x.a.n)}</b>${sousNom(x)}</span>` };
export const DERNIER = { id: 'der', nom: 'Dernier', tel: true, vif: (x) => x.a.prix, html: (x) => prixDe(x.a) }, JOUR = { id: 'jour', nom: 'Jour', dit: 'Variation de la séance', v: (x) => x.a.v, html: (x) => enCouleur(x.a.v, 2) };
// le même que dans « Tous les actifs » (tous.js importe ce fichier-ci)
const SCORE = { id: 'score', nom: 'Score', dit: 'Score de Nord : de quel côté penchent douze signes', tel: true, v: (x) => scoreIci(x.a.id)?.n ?? null, html: (x) => mini(scoreIci(x.a.id)) };
// son mois, d'un coup d'œil
const COURBE = { id: 'courbe', nom: 'Un mois', tel: true, html(x) { const m = mesures(x.a.id); if (!m) return ''; const r = origine(m.S, 'm'), v = [...m.S.c.slice(Math.max(0, r), m.S.n)]; if (x.a.prix) v[v.length - 1] = x.a.prix; return v.length > 2 ? `<svg class="tb-courbe ${teint(m.p21 ?? 0)}" viewBox="0 0 64 28" aria-hidden="true"><path d="${trace(v, 64, 28)}"/></svg>` : ''; } };
const DUREES = [{ ...JOUR, g: 'Variations', html: (x) => chaud(x, 'jour', x.a.v, 2) }, duree('p5', '1 sem.', 'Depuis la clôture d’il y a sept jours'), duree('p21', '1 mois', 'Depuis la clôture du même jour, un mois plus tôt'), duree('p63', '3 mois', 'Depuis la clôture du même jour, trois mois plus tôt'), duree('an', '1 an', 'Depuis la clôture du même jour, un an plus tôt')];
const INDICATEURS = [
  colonne('rsi', 'RSI', 'RSI sur 14 jours', (v) => chiffre(v, (x) => `<span class="${x >= 70 ? 'tb-fort' : x <= 30 ? 'tb-faible' : ''}">${nb(x, 0)}</span>`)),
  colonne('atr', 'ATR', 'Amplitude moyenne d’une journée, en % du prix', (v) => chiffre(v, (x) => `${nb(x, 1)}\u202f%`)),
  colonne('m50', 'MM50', 'Écart à la moyenne de 50 jours', (v) => chiffre(v, (x) => pct(x, 1))), colonne('m200', 'MM200', 'Écart à la moyenne de 200 jours', (v) => chiffre(v, (x) => pct(x, 1))),
  colonne('vol', 'Volume', 'Dernière séance finie, rapportée à la moyenne de 20 séances', (v) => chiffre(v !== null && v < .05 ? null : v, (x) => `× ${nb(x, 1)}`)),
].map((k) => ({ ...k, g: 'Indicateurs' }));

/* ---------- la suite d'une ligne : le graphique, les niveaux, les gestes ---------- */
const niveau = (t, v, a) => `<div><dt>${t}</dt><dd>${prixDe(a, v)}<small>${a.prix ? pct((v / a.prix - 1) * 100, 1) : ''}</small></dd></div>`;
// la porte de la fiche : en haut de la suite, grande, et visible dès que la ligne s'ouvre
const porte = (a) => `<button type="button" class="bouton pk-ouvrir" data-vers="actif/${a.id}">Ouvrir la fiche<span class="invisible"> : ${esc(a.n)}</span>${icone('fleche')}</button>`;
export function deplier(d, a, ctx, p, cote = 1, plein = false, plage = null) { // cote : de quel côté la personne regarde ; -1, le premier bouton vend à découvert. plein : avec le score, et tous les chiffres que le tableau n'a pas la place de montrer
  const c = ctx.c, gestes = `<div class="pk-gestes">${p && !dIci(p) ? `<a class="bouton encre petit" href="${pageDuSite('/trading?from=espace')}">Gérer cet ordre</a>` : p ? `<button type="button" class="bouton encre petit" data-vendre="${a.id}" data-sens="${sensDe(p)}">${refermer(sensDe(p))}</button><button type="button" class="bouton clair petit" data-sorties="${a.id}" data-sens="${sensDe(p)}">Stop, objectif</button>` : `<button type="button" class="bouton encre petit" data-vers="${versOrdre(a.id, cote, plage)}">${cote < 0 ? 'Vendre à découvert' : 'Acheter'}</button><button type="button" class="bouton clair petit" data-alerter="${a.id}">Alerte</button>`}</div>`;
  if (!mesures(a.id)) { poser(d, `<div class="pk"><p class="pk-rien">${manque(a.id, 'a') ? 'Un instant…' : 'Pas de cours sur un an pour cet actif.'}</p>${porte(a)}${gestes}</div>`); return null; }
  const niveaux = (m) => `${p && p.stop ? niveau('Stop', p.stop, a) : ''}${p && p.but ? niveau('Objectif', p.but, a) : ''}${niveau('Plus haut, 1 an', m.haut, a)}${niveau('Plus bas, 1 an', m.bas, a)}${p ? '' : `<div class="pk-an"><dt>Depuis un an</dt><dd>${m.an === null ? RIEN : pct(m.an, 1)}</dd></div>`}`, tout = () => plein ? [...DUREES, ...INDICATEURS].map((k) => `<div><dt>${k.nom}</dt><dd>${k.html({ a })}</dd></div>`).join('') : '', score = () => { const s = scoreIci(a.id); return s ? `${plein ? roue(s, 'sc-m') : douze(s)}<p><b>${s.mot}</b>${plein ? douze(s) : ''}<small>Pourquoi ? La fiche le dit, signe par signe.</small></p>` : '<p><small>Le score, les indicateurs, la presse : tout est dans la fiche.</small></p>'; };
  poser(d, `<div class="pk" style="${teintes(monde(a.monde))}"><div class="pk-tete${plein ? ' plein' : ''}"><div class="pk-score">${score()}</div>${porte(a)}</div><div class="pk-g"><p class="pk-lu"></p><div class="pk-k"></div></div>${plein ? `<dl class="pk-tout">${tout()}</dl>` : ''}<div class="pk-d"><dl class="pk-niv">${niveaux(mesures(a.id))}</dl>${gestes}</div></div>`);
  const lu = $('.pk-lu', d), fmt = (v) => prixDe(a, v), L = d.offsetWidth > 720 ? 130 : 62; let ici = -1;
  const dire = (i) => { ici = i; const S = mesures(a.id).S, k = i < 0 ? S.n - 1 : i; lu.innerHTML = typo(`<b>${quandEst(S, k, 'j')}</b> <span>O ${fmt(S.o[k])}</span> <span>H ${fmt(S.h[k])}</span> <span>B ${fmt(S.l[k])}</span> <span>C ${fmt(S.c[k])}</span>`); };
  const options = () => { const S = mesures(a.id).S; return { S, b: 'j', de: Math.max(0, S.n - L), a: S.n, volume: true, moyenneVolume: ind.volume(a.id, 'j'), courbes: [{ vals: ind.moyenne(a.id, 200, 'j'), classe: 'un', nom: '200 jours' }, { vals: ind.moyenne(a.id, 50, 'j'), classe: 'deux', nom: '50 jours' }],
    lignes: [...(p ? [{ v: p.px, classe: 'k-revient', nom: p.decouvert ? 'Vendu à découvert' : 'Prix de revient' }, ...(p.stop ? [{ v: p.stop, classe: 'k-stop', nom: 'Stop', doux: true }] : []), ...(p.but ? [{ v: p.but, classe: 'k-but', nom: 'Objectif', doux: true }] : [])] : []), ...traits(c, a)] }; };
  const g = chandelles($('.pk-k', d), { ...options(), axes: true, air: 2, dec: a.dec, nomsLibres: true, fmt, nom: `Prix, ${a.n}, en journées`, survol: dire }); dire(-1);
  return { fermer: () => g.fermer(), relire: () => { g.changer(options(), 0); if (ici < 0) dire(-1); $('.pk-niv', d).innerHTML = typo(niveaux(mesures(a.id))); if (plein) poser($('.pk-tout', d), tout()); const s = score(), z = $('.pk-score', d); if (z._dit !== s) { z._dit = s; poser(z, s); } } };
}
const gestesDe = (r, ctx) => r.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.vendre) { e.stopPropagation(); vendreActif(ctx, b.dataset.vendre, null, b.dataset.sens); } else if (b.dataset.sorties) changerSorties(ctx, b.dataset.sorties, b.dataset.sens); else if (b.dataset.alerter) poserAlerte(ctx, b.dataset.alerter, () => ctx.rafraichir()); });
// un bloc fait d'un tableau : il se relit quand les prix bougent, et demande ce qui lui manque
function vivre(r, ctx, opts, ids) {
  let o = null, T = null; const monter = () => { T?.fermer(); o = opts(ctx.c, ctx); T = o.lignes.length ? monterTable(r, o) : null; }; monter(); gestesDe(r, ctx);
  const chercher = () => { const l = ids(ctx.c).map((id) => [id, 'a']).filter(([id, b]) => manque(id, b)); if (l.length) lireBougies(l).then(() => r.isConnected && T?.refaire(), () => { if (r.isConnected) ctx.dire('Les cours d’un an ne sont pas arrivés.', ['Réessayer', () => { for (const [id, b] of l) redemander(id, b); chercher(); }]); }); };
  const noter = () => { if (ctx.c.vrai && o.colonnes.includes(SCORE)) lireScores(o.lignes.map((x) => x.a.id)).then((neuf) => { if (!neuf || !r.isConnected) return; T?.relire(new Set(o.lignes.map(o.cle))); o.noter?.(r); }); }; noter();
  chercher(); if (ctx.c.vrai) ctx.auCours((lus) => { T?.relire(new Set(o.lignes.filter((x) => lus.has(x.a.id)).map(o.cle))); o.auPrix?.(r); });
  return () => { monter(); chercher(); noter(); };
}

/* ---------- la liste suivie ---------- */
const suivis = (c) => { const l = c.suivis.map(actif).filter(Boolean); return l.length ? l : monde(c.ici).actifs.map(actif); }, large = () => matchMedia('(min-width:821px)').matches;
// combien de ses actifs penchent, et de quel côté : le score de chacun est au bout de sa ligne
const penchent = (c) => { const l = suivis(c).map((a) => scoreIci(a.id)).filter(Boolean), T = [['hausse', 'haussier'], ['plat', 'partagé'], ['baisse', 'baissier']].map(([s, mot]) => [s, mot, l.filter((x) => x.sens === s).length]).filter((x) => x[2]); return l.length > 1 ? `<span class="v-barre" aria-hidden="true">${T.map(([s, , k]) => `<i data-sens="${s}" style="flex:${k}"></i>`).join('')}</span><span>Score : ${T.map(([, mot, k]) => `<b>${k}</b> ${mot}${k > 1 ? 's' : ''}`).join(', ')}</span>` : ''; };
// une liste courte laisse la place d'un graphique : le premier est ouvert. Une longue se lit d'abord en entier
const optsVeille = (c, ctx) => { const l = suivis(c); return { id: 'veille', nom: 'Votre liste suivie', colonnes: [NOM, COURBE, { ...DERNIER, tel: false, large: true }, ...DUREES, ...INDICATEURS, SCORE], lignes: l.map((a) => ({ a })), cle: (x) => x.a.id, la: 'jour', sur: (x) => prixDe(x.a), max: 12, apres: l.length < 6, ouvert: large() && l.length < 6 ? l[0]?.id : null, plus: (d, x) => deplier(d, x.a, ctx, null, 1, true), noter: (r) => { const z = $('.v-penche', r); if (z) poser(z, penchent(c)); } }; };
/* ---------- les positions ---------- */
const auStop = (p, c) => (p.stop ? vendue(p, p.stop, c) : null), sansPrix = (x) => x.a.prix === null, loin = (x, v) => (x.a.prix ? `<small>${pct((v / x.a.prix - 1) * 100, 1)}</small>` : '');
const COLS_POSITIONS = [
  NOM, { id: 'valeur', nom: 'Valeur', tel: true, v: (x) => valeur(x.p), html: (x) => euros(valeur(x.p), bref(valeur(x.p))) },
  { id: 'gain', nom: 'Gain', dit: 'Gain ou perte, frais d’entrée compris', v: (x) => (sansPrix(x) ? null : gain(x.p)), html: (x) => (sansPrix(x) ? RIEN : `<span class="${teint(gain(x.p))}">${signe(gain(x.p))}</span><small>${pct(gain(x.p) / x.p.mise * 100, 1)}</small>`) }, { ...JOUR },
  { id: 'qte', nom: 'Quantité', html: (x) => (x.p.decouvert ? '−' : '') + quantite(x.p).replace(/ engagés| à découvert/, '') }, { id: 'px', nom: 'Entrée', dit: 'Prix de revient d’un achat, prix de vente d’une position à découvert', html: (x) => prixDe(x.a, x.p.px) }, { ...DERNIER, tel: false },
  { id: 'stop', nom: 'Stop', dit: 'Distance du stop au dernier prix', v: (x) => (x.p.stop && x.a.prix ? Math.abs(x.p.stop / x.a.prix - 1) : null), html: (x) => (x.p.stop ? prixDe(x.a, x.p.stop) + loin(x, x.p.stop) : '<span class="tb-fort">sans</span>') },
  { id: 'but', nom: 'Objectif', dit: 'Distance de l’objectif au dernier prix', v: (x) => (x.p.but && x.a.prix ? Math.abs(x.p.but / x.a.prix - 1) : null), html: (x) => (x.p.but ? prixDe(x.a, x.p.but) + loin(x, x.p.but) : RIEN) },
  { id: 'risque', nom: 'Au stop', dit: 'Résultat si le stop est touché, tous frais compris', v: (x) => auStop(x.p, x.c), html: (x) => { const v = auStop(x.p, x.c); return v === null ? RIEN : signe(v); } },
];
const optsPositions = (c, ctx) => ({ id: 'positions', nom: 'Vos positions', colonnes: COLS_POSITIONS, la: 'gain', apres: c.positions.length < 6, lignes: c.positions.map((p, i) => ({ p, a: actif(p.id), i, c })), cle: (x) => `${x.a.id}${x.p.simple === false ? '#' + x.i : ''}`, plus: (d, x) => deplier(d, x.a, ctx, x.p), auPrix: (r) => { const z = $('.p-reste', r); if (z) poserChiffres(z, c, comptesPositions); } });

/* ---------- les alertes ---------- */
const COLS_ALERTES = [NOM, { id: 'px', nom: 'Niveau', tel: true, html: (x) => `${x.x.sens === 'sous' ? '≤' : '≥'}\u202f${prixVoulu(x.a, x.x.px)}` }, { id: 'loin', nom: 'Reste', dit: 'Ce qu’il reste à parcourir', tel: true, sens: 1, v: (x) => (x.a.prix ? Math.abs(x.x.px / x.a.prix - 1) : null), html: (x) => (x.a.prix ? pct((x.x.px / x.a.prix - 1) * 100, 1) : RIEN) }, { id: 'oter', nom: '<span class="invisible">Retirer</span>', tel: true, html: (x) => `<button type="button" class="rond-clair" data-oter="${x.i}" aria-label="Retirer l’alerte sur ${esc(x.a.n)}">${icone('croix')}</button>` }];
const optsAlertes = (c) => ({ id: 'alertes', nom: 'Vos alertes', colonnes: COLS_ALERTES, tri: ['loin', 1], lignes: c.alertes.map((x, i) => ({ x, a: actif(x.id), i })), cle: (x) => `${x.a.id}#${x.i}`, vers: (x) => `actif/${x.a.id}`, vide: 'Aucune alerte.' });

/** Les prix à tenir à jour sur le poste : tout ce qu'un tableau montre. */
export const aSuivre = (c) => [...suivis(c).map((a) => a.id), ...c.alertes.map((x) => x.id), ...(c.blocs || []).includes('bouge') && !variationsSues(c, c.mondes) ? connusDe(c.mondes) : []];

/* ---------- l'agenda, avec le chiffre d'avant et celui qui est attendu ---------- */
const chiffres = (x) => [x.pays_nom, x.periode, x.precedent && `préc. ${esc(x.precedent)}`, x.prevision && `prév. ${esc(x.prevision)}`].filter(Boolean).join(', ');
const lignesAgenda = (c, l, dire = jourDit) => l.slice(0, 8).map((x, i, t) => { const cle = `macro:${x.id}`, fixe = x.heure === 'journée', j = dire(x); return `${i && dire(t[i - 1]) === j ? '' : `<li class="jour"><h4>${esc(j)}</h4></li>`}<li><span class="quand">${fixe ? 'journée' : esc(heureDite(x))}</span><span class="quoi">${esc(x.titre)}<small>${chiffres(x)}</small></span>${fixe ? '' : `<button type="button" class="rappel" data-rappel="${cle}" aria-pressed="${(c.rappels || []).includes(cle)}" aria-label="Me prévenir, ${esc(x.titre)}">${icone('cloche')}</button>`}</li>`; }).join('');

/* ---------- sa stratégie, en chiffres ---------- */
export const facteur = (r) => { let g = 0, p = 0; for (const e of r.essais) if (e.issue !== 'cours') { if (e.euros > 0) g += e.euros; else p -= e.euros; } return p ? g / p : null; };
/** Huit chiffres, toujours : ils remplissent deux lignes de quatre, ou quatre lignes de deux. */
export const statistiques = (r) => { const T = (r.fin / 10000 - 1) * 100, G = (r.finGarde / 10000 - 1) * 100, une = (t, v, k = '') => `<div><dt>${t}</dt><dd class="${k}">${v}</dd></div>`; return `<dl class="p-stats">${une('Résultat', pct(T, 1), teint(T))}${une('Achat conservé', pct(G, 1))}${une('Creux max', `−${nb(r.creux, 1)}\u202f%`)}${une('Essais', r.faits)}${une('Réussite', r.faits ? `${nb(r.gagnes / r.faits * 100, 0)}\u202f%` : RIEN)}${une('Facteur de profit', chiffre(facteur(r), (x) => nb(x, 2)))}${une('Espérance', r.faits ? `${r.moy < 0 ? '−' : '+'}${nb(Math.abs(r.moy), 2)} R` : RIEN)}${une('Frais payés', euros(r.couts, 0))}</dl>`; };

/** Les blocs de l'accueil, version poste : ils remplacent ceux du même nom. */
export const POSTES = {
  instant: { nom: 'En ce moment', large: true, html: instant, monter(r, ctx) { let fin = monterInstant(r, ctx); return () => { fin(); fin = monterInstant(r, ctx); }; } },
  veille: { nom: 'Liste suivie', large: true, html: (c) => `<div class="tete-bloc"><h3>${c.suivis.length ? 'Liste suivie' : `Liste, côté ${monde(c.ici).cote}`}</h3><p class="v-penche">${penchent(c)}</p><span class="b-cote">${boutonTouches}<button type="button" class="lien-simple" data-vers="tous">Tous les actifs</button></span></div>${table(optsVeille(c))}${piedScore()}`, monter(r, ctx) { r.addEventListener('click', (e) => { if (e.target.closest('[data-touches]')) ouvrirTouches(ctx); }); return vivre(r, ctx, optsVeille, (c) => suivis(c).map((a) => a.id)); } },
  actifs: { nom: 'Positions', large: true, html: (c) => `<div class="tete-bloc"><h3>Positions</h3>${c.positions.length ? `<small>${c.positions.length} ouverte${c.positions.length > 1 ? 's' : ''}</small>` : ''}</div>${c.positions.length ? table(optsPositions(c)) : `<div class="p-vide"><p>Aucune position. ${euros(c.especes)} fictifs disponibles.</p><button type="button" class="bouton encre petit" data-acheter>Passer un ordre</button></div>`}${reste(c)}`, monter: (r, ctx) => vivre(r, ctx, optsPositions, (c) => c.positions.map((p) => p.id)) },
  alertes: { nom: 'Alertes', html: (c) => `<div class="tete-bloc"><h3>Alertes</h3><button type="button" class="lien-simple" data-alerte="neuve">Nouvelle</button></div>${table(optsAlertes(c))}`,
    monter(r, ctx) { const refaire = vivre(r, ctx, optsAlertes, () => []); r.addEventListener('click', (e) => { const b = e.target.closest('[data-oter]'); if (!b) return; retirerAlerte(ctx, +b.dataset.oter, () => { if (!r.isConnected) return; poser(r, POSTES.alertes.html(ctx.c)); refaire(); }); $('button', r).focus({ preventScroll: true }); }); return refaire; } },
  bouge: { nom: 'Plus fortes variations', large: true, html: (c) => variations(c, { mondes: c.mondes, mes: mesures }), monter: (r, ctx) => monterVariations(r, ctx, () => ({ mondes: ctx.c.mondes, mes: mesures })).demander },
  presse: { nom: 'Actualités', large: true, html: (c) => `<div class="tete-bloc"><h3>Actualités</h3><button type="button" class="lien-simple" data-vers="presse">Tout voir</button></div>${filCourt(c)}`, monter: (r, ctx) => vivreBloc(r, ctx, POSTES.presse.html) },
  semaine: { nom: 'Agenda', html(c) { const { l, loin, rate } = agendaDe(c, 'Medium'), rien = l && !l.length && loin.length > 0; return `<div class="tete-bloc"><h3>Agenda</h3>${rien ? '' : `<small>${suiteDite() ? 'jusqu’à samedi' : '7 jours'}</small>`}</div>${rate ? '<p class="doux">L’agenda n’est pas arrivé.</p><button type="button" class="lien-simple" data-relire-agenda>Réessayer</button>' : !l ? `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${'<i></i>'.repeat(5)}</div>` : l.length ? `<ul class="agenda p-agenda">${lignesAgenda(c, l)}</ul>` : rien ? `<ul class="agenda p-agenda">${lignesAgenda(c, loin, (x) => dateDite(x, true))}</ul><p class="doux">${suiteDite()}</p>` : `<p class="doux">Aucune annonce. ${suiteDite()}</p>`}`; },
    monter(r, ctx) { const c = ctx.c, dire = () => { if (r.isConnected) poser(r, POSTES.semaine.html(c)); }, demander = () => lireAgenda(c, 'Medium').then((neuf) => neuf && dire()); demander(); r.addEventListener('click', (e) => { if (e.target.closest('[data-relire-agenda]')) { oublierAgenda(); dire(); demander(); return; } const b = e.target.closest('[data-rappel]'); if (!b) return; const k = b.dataset.rappel, l = c.rappels ||= [], oui = !l.includes(k); if (oui) l.push(k); else l.splice(l.indexOf(k), 1); ctx.garder(); b.setAttribute('aria-pressed', oui); if (oui) ctx.dire('Rappel posé, une heure avant.'); }); } },
  regle: { nom: 'Ma stratégie', large: (c) => !!active(c), besoins: (c) => { const s = active(c); return s ? coursDe(s) : []; }, html(c) { const s = active(c); if (!s) return '<div class="tete-bloc"><h3>Ma stratégie</h3></div><p class="doux">Aucune stratégie.</p><button type="button" class="bouton encre petit" data-vers="atelier">Ouvrir l’atelier</button>'; let r = null; try { r = rejouer(s); } catch { /* pas assez de prix pour la rejouer : on montre la règle seule */ } return `<div class="tete-bloc"><h3>${esc(s.nom)}</h3><label class="bascule"><input type="checkbox" data-veille${c.regleOn ? ' checked' : ''}><i></i><span>${c.regleOn ? 'Surveillée' : 'En pause'}</span></label></div>${enBref(s)}${r && r.faits ? statistiques(r) : '<p class="doux">Aucun essai sur les prix passés.</p>'}<p class="p-liens"><button type="button" class="lien-simple" data-vers="regles">Tous les essais</button><button type="button" class="lien-simple" data-vers="atelier">Modifier</button></p>`; },
    monter(r, ctx) { r.addEventListener('change', (e) => { if (!e.target.matches('[data-veille]')) return; veiller(ctx.c, active(ctx.c), e.target.checked); ctx.garder(); $('.bascule span', r).textContent = e.target.checked ? 'Surveillée' : 'En pause'; }); } },
};

/* ---------- la bande : l'argent, le risque, et rien d'autre ---------- */
const une = (t, v, k = '', de = '') => `<div class="p-un${de ? ' p-trois' : ''}${de.startsWith('<a') ? ' p-lien' : ''}"><dt>${t}</dt><dd class="${k}">${v}</dd>${de ? `<dd class="p-de">${de}</dd>` : ''}</div>`, latent = (c) => c.positions.reduce((s, p) => s + gain(p), 0);
/** Ce qui est gagné ou perdu pour de bon, frais compris. Chez soi, le serveur en tient la somme, celle de l'historique ; dans le compte d'exemple, c'est ce qui n'est ni le départ, ni le gain des lignes ouvertes. */
const realise = (c) => (c.vrai ? c.realise ?? null : Math.round((total(c) - 10000 - latent(c)) * 100) / 100), gagne = (v) => [v ? signe(v, bref(v)) : euros(0), v ? teint(v) : ''];
export function chiffresPoste(c) {
  const L = c.positions, avec = L.filter((p) => p.stop), r = avec.reduce((s, p) => s + auStop(p, c), 0), sans = L.length - avec.length;
  return une('Disponible', euros(c.especes, bref(c.especes))) + une('Gain latent', ...gagne(latent(c))) + une('Au stop', avec.length ? signe(r, bref(r)) : L.length ? 'aucun' : euros(0), '', avec.length && sans ? `${sans} sans stop` : '');
}
/** Sous les positions : ce qui est placé, et ce qui est gagné ou perdu pour de bon. */
function comptesPositions(c) {
  const T = total(c), place = T - c.especes, vendu = realise(c), k = T ? place / T * 100 : 0;
  return (c.positions.length ? une('Investi', euros(place, bref(place)), '', `${nb(k, k && k < 10 ? 1 : 0)}\u202f% du compte`) : '') + (vendu || (c.vrai && c.fermees.length) ? une('Réalisé', ...(vendu === null ? [RIEN, ''] : gagne(vendu)), c.vrai && c.fermees.length ? `<a class="lien-simple" href="${pageDuSite('/wallet#historique')}">Historique</a>` : '') : '');
}
const reste = (c) => { const t = comptesPositions(c); return t && `<dl class="p-reste">${t}</dl>`; };
/** Un prix bouge : seules les cases qui changent se redessinent. Le lien vers l'historique reste sous le doigt, et sous le clavier. */
export function poserChiffres(dl, c, de = chiffresPoste) { const t = document.createElement('dl'); t.innerHTML = typo(de(c)); [...t.children].forEach((n, i) => { const x = dl.children[i]; if (!x) dl.append(n); else if (x.innerHTML !== n.innerHTML) x.replaceWith(n); }); }
// tant que rien n'est ouvert, ni courbe ni zéros : le montant, les gestes, et la suite tout de suite
export const bandePoste = (c, { pastilles, periodes, gestes, plate, chiffres }) => `<div class="a-mots"><h1 class="a-bonjour" tabindex="-1">Portefeuille fictif</h1><div class="pastilles" role="group" aria-label="Vos marchés">${pastilles}</div>
      <p class="a-solde"><b class="chiffres" id="a-total">${euros(total(c))}</b><span class="a-gain" id="a-gain"></span></p></div>
    ${plate ? '' : `<div class="a-courbe" id="a-courbe"></div>${periodes}`}${chiffres ? `<dl class="p-chiffres p-ici">${typo(chiffresPoste(c))}</dl>` : ''}
    <div class="p-bas"><div class="a-gestes g${gestes.length}">${gestes.join('')}</div><i class="place-nord" data-pose="derriere" data-ry="-.14"></i></div>`;
