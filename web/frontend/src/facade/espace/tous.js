// Tous les actifs du site. Débutant : quelques noms connus et la recherche. Les bases : des listes par famille. Qui trade déjà : le tableau entier, et ses filtres.
import { $, $$, coupable, esc, nomDeLigne, poser, typo, calme, centrer, plusTard } from './commun.js';
import { icone } from '../cases.js';
import { ACTIFS, jeton, prixDe, varDe } from '../mondes.js';
import { pct, nb, nu, teint, actif, monde, MONDES } from './compte.js';
import { placesDe, fraicheurDuGroupe } from '../../lib/seances.ts';
import { lirePrix, lireBougies } from '../donnees/cours.js';
import { symboleDe, codeDit } from '../donnees/symboles.js';
import { MARCHES, actifsLus, etatDuTableau, familleDe, jourIci, deQuand, jourAPart, lireTableau, oublierTableau, placeDe, prixIci, rangDe, tousLesActifs } from '../donnees/tableau.js';
import { manque } from './moteur.js';
import { ouverture } from './heures.js';
import { epure, brut, repli } from './simple.js';
import { table, monterTable } from './table.js';
import { liste } from './choisir.js';
import { boutonTouches, ouvrirTouches } from './touches.js';
import { mesures, enCouleur, deplier } from './poste.js';
import { basculerSuivi, etoile } from './marches.js';
import { mini, tour, ligneScore, piedScore } from './score.js';
import { scoreIci } from '../donnees/signes.js';

/* ---------- ce qui est demandé : le marché, les filtres. Tout tient dans l'adresse ---------- */
const FAMILLES = [['action', 'Actions'], ['indice', 'Indices'], ['fonds', 'Fonds'], ['crypto', 'Cryptos'], ['matiere', 'Matières premières'], ['devise', 'Devises']];
const autour = (v, cote) => v !== null && v !== undefined && (cote === 'dessus' ? v > 0 : v < 0), loinDe = (x, k) => (x.l && x.l[k] ? (prixIci(x.a, x.l) / x.l[k] - 1) * 100 : null);
const FILTRES = [
  { id: 'famille', nom: 'Famille', tout: 'Toutes', choix: FAMILLES, oui: (x, v) => familleDe(x.a) === v },
  { id: 'place', nom: 'Place', tout: 'Toutes', oui: (x, v) => nu(placeDe(x.a)) === v },
  { id: 'jour', nom: 'Séance', tout: 'Toutes', choix: [['hausse', 'En hausse'], ['baisse', 'En baisse'], ['forte', '3 % et plus, dans un sens ou l’autre']], oui: (x, v) => { const j = jourIci(x.a, x.l); return j !== null && j !== undefined && (v === 'forte' ? Math.abs(j) >= 3 : v === 'hausse' ? j > 0 : j < 0); } },
  { id: 'rsi', nom: 'RSI', choix: [['haut', '70 et plus'], ['milieu', 'Entre 30 et 70'], ['bas', '30 et moins']], oui: (x, v) => { const r = x.l?.rsi ?? null; return r !== null && (v === 'haut' ? r >= 70 : v === 'bas' ? r <= 30 : r > 30 && r < 70); } },
  { id: 'm50', nom: 'MM50', choix: [['dessus', 'Au-dessus'], ['dessous', 'En dessous']], oui: (x, v) => autour(x.l?.m50, v) },
  { id: 'm200', nom: 'MM200', choix: [['dessus', 'Au-dessus'], ['dessous', 'En dessous']], oui: (x, v) => autour(x.l?.m200, v) },
  { id: 'vol', nom: 'Volume', choix: [['1.5', '× 1,5 et plus'], ['2', '× 2 et plus'], ['3', '× 3 et plus']], oui: (x, v) => (x.l?.vol ?? 0) >= +v },
  { id: 'an', nom: 'Sur un an', choix: [['haut', 'À 5 % du plus haut'], ['bas', 'À 5 % du plus bas']], oui: (x, v) => { const d = loinDe(x, v); return d !== null && Math.abs(d) <= 5; } },
];
const TRIS = [['monte', 'Ce qui monte'], ['baisse', 'Ce qui baisse'], ['az', 'De A à Z']], PAQUET = 30;
let m = 'tout', f = {}, montre = PAQUET; // le marché regardé ; les filtres posés ; combien de lignes, en listes
const lire = (t = '') => Object.fromEntries(String(t).split(',').map((x) => { const i = x.indexOf('-'); return i > 0 ? [x.slice(0, i), decodeURIComponent(x.slice(i + 1))] : null; }).filter((x) => x && x[1] && (x[0] === 'q' || x[0] === 'tri' || FILTRES.some((y) => y.id === x[0] && (!y.choix || y.choix.some((z) => z[0] === x[1]))))));
/** L'adresse de cet écran, avec ces filtres : « tous/usa/rsi-haut,m200-dessus ». */
export const versTous = (marche = 'tout', filtres = {}) => { const s = Object.entries(filtres).filter(([, v]) => v).map(([k, v]) => `${k}-${encodeURIComponent(v)}`).join(','); return 'tous' + (marche !== 'tout' || s ? '/' + marche : '') + (s ? '/' + s : ''); };
const prendre = (a, b) => { m = MARCHES.includes(a) ? a : 'tout'; f = lire(b); montre = PAQUET; };
const lotDe = () => (m === 'tout' ? 'tous' : m);

/* ---------- les lignes : l'actif, et ses chiffres. En visite, les actifs d'exemple, sans rien demander au serveur ---------- */
const exemple = (a) => { const x = mesures(a.id); return x && { ...x, prix: a.prix, jour: a.v }; };
export const lignesDe = (c, marche = m) => (c.vrai ? actifsLus() || [] : ACTIFS).filter((a) => marche === 'tout' || a.monde === marche).map((a) => ({ a, l: c.vrai ? rangDe(a) : exemple(a) }));
const passe = (x, sauf) => (!f.q || nu(x.a.n).includes(nu(f.q)) || nu(symboleDe(x.a.id)).includes(nu(f.q)) || nu(codeDit(x.a.id)).includes(nu(f.q))) && FILTRES.every((y) => y.id === sauf || !f[y.id] || y.oui(x, f[y.id]));
/** Combien de ces lignes passent ces filtres-là. */
export const compter = (l, voulu) => l.filter((x) => FILTRES.every((y) => !voulu[y.id] || y.oui(x, voulu[y.id]))).length;
const ou = (x) => (/crypto|matiere|devise/.test(x.a.classe) ? '' : placeDe(x.a)), lieu = (x) => [ou(x) || codeDit(x.a.id), jourAPart(x.a, x.l)].filter(Boolean).join(', ');
export const prix = (x) => { const v = prixIci(x.a, x.l); return v === null || v === undefined ? '<span class="tb-rien" aria-label="pas de prix">·</span>' : prixDe(x.a, v); };
// l'heure des chiffres, et ce qu'il manque encore
const quand = (c, l) => { if (!c.vrai) return 'Prix d’exemple.'; const t = etatDuTableau(lotDe()), la = l.filter((x) => x.l).length; if (!t || !la) return ''; const etat = m === 'tout' || m === 'crypto' ? '' : `${ouverture(monde(m)).dit}. `; return etat + (t.partiel && la < l.length * .97 ? `Le tableau se remplit : ${la} actifs sur ${l.length}.` : `${deQuand(m)}.`); };
const pied = (c) => { if (!c.vrai) return 'Prix d’exemple. Sur le site, plus de 900 actifs, avec leurs vrais prix.'; const l = lignesDe(c), p = [...new Set(l.flatMap((x) => placesDe(symboleDe(x.a.id))))], r = p.length ? fraicheurDuGroupe(p).replace(/'/g, '’') : 'en direct'; return `Vrais prix, ${m !== 'tout' && !ouverture(monde(m)).oui ? 'à la fin de la dernière séance' : r === 'en direct' ? 'en direct' : `avec ${r}`}. Rien ici n’est un conseil d’investissement.`; };
const vide = (l) => [...Array(l)].map(() => '<i></i>').join(''), attente = `<div class="att-lignes" role="status"><span class="invisible">Un instant…</span>${vide(6)}</div>`, rate = '<div class="t-rate" role="alert"><p>Les chiffres ne sont pas arrivés. Votre compte, lui, n’a pas bougé.</p><button type="button" class="bouton encre petit" data-encore>Réessayer</button></div>';

/* ---------- débutant : des noms connus, marché par marché ---------- */
const connus = (w) => `<section class="t-monde"><div class="liste-tete"><h2>${w.nom}</h2><span class="etat ${ouverture(w).oui ? 'ouvert' : ''}" data-ouvert="${w.id}">${ouverture(w).dit}</span></div><div class="t-noms">${w.actifs.map(actif).slice(0, 5).map((a) => `<button type="button" data-vers="actif/${a.id}">${jeton(a)}<b>${esc(a.n)}</b></button>`).join('')}</div></section>`;
const feuilleSimple = (c) => { const siens = MONDES.filter((w) => (m === 'tout' ? c.mondes.includes(w.id) : w.id === m)), reste = MONDES.filter((w) => !siens.includes(w)); return `<div class="carte t-simple">${(siens.length ? siens : [monde(c.ici)]).map(connus).join('')}</div>${reste.length ? repli(c, 'Les autres marchés', `<div class="carte t-simple">${reste.map(connus).join('')}</div>`, 't-autres') : ''}<p class="pied-e">Ces noms sont les plus connus, pas les meilleurs. Rien ici n’est un conseil d’investissement.</p>`; };

/* ---------- les bases : des listes ---------- */
const droite = (x) => { const j = jourIci(x.a, x.l); return `<b>${prix(x)}</b><small class="signee ${teint(j)}">${varDe(j)}</small>`; };
const rang = (c, x) => { const s = scoreIci(x.a.id); return `<div class="ligne-avec" data-l="${esc(x.a.id)}"><button type="button" class="ligne-actif" data-vers="actif/${esc(x.a.id)}">${tour(s, jeton(x.a))}<span class="qui">${nomDeLigne(x.a.n)}<small>${s ? ligneScore(s) + (jourAPart(x.a, x.l) ? `, ${jourAPart(x.a, x.l)}` : '') : esc(lieu(x))}</small></span><span class="combien">${droite(x)}</span></button>${etoile(c, x.a)}</div>`; };
const triees = (l) => { const t = f.tri || 'monte', j = (x) => jourIci(x.a, x.l); return t === 'az' ? [...l].sort((x, y) => x.a.n.localeCompare(y.a.n, 'fr')) : l.filter((x) => (t === 'monte' ? j(x) > 0 : j(x) < 0)).sort((x, y) => (t === 'monte' ? j(y) - j(x) : j(x) - j(y))); };
function listeHtml(c) {
  const l = lignesDe(c), F = FAMILLES.map(([id, t]) => [id, t, l.filter((x) => familleDe(x.a) === id).length]).filter((x) => x[2]), ici = triees(l.filter((x) => passe(x))), t = f.tri || 'monte';
  return `${F.length > 1 ? `<div class="t-choix" role="group" aria-label="Famille d’actifs"><button type="button" data-famille="" aria-pressed="${!f.famille}">Tout <small>${l.length}</small></button>${F.map(([id, n, k]) => `<button type="button" data-famille="${id}" aria-pressed="${f.famille === id}">${n} <small>${k}</small></button>`).join('')}</div>` : ''}
    <div class="t-haut"><div class="t-tris" role="group" aria-label="Ordre de la liste">${TRIS.map(([id, n]) => `<button type="button" data-tri="${id}" aria-pressed="${t === id}">${n}</button>`).join('')}</div><p class="t-quand">${quand(c, l)}</p></div>
    ${ici.length ? `<div class="lignes t-lignes">${ici.slice(0, montre).map((x) => rang(c, x)).join('')}</div>${ici.some((x) => scoreIci(x.a.id)) ? piedScore('chiffre') : ''}${ici.length > montre ? `<button type="button" class="bouton encre t-suite" data-suite>Voir la suite, ${nb(ici.length - montre, 0)} actifs</button>` : ''}` : `<p class="doux t-rien">${c.vrai && !l.some((x) => x.l) ? 'Les prix du jour arrivent. En attendant, la liste de A à Z est là.' : t === 'monte' ? 'Rien ne monte ici en ce moment.' : t === 'baisse' ? 'Rien ne baisse ici en ce moment.' : 'Aucun actif dans cette famille.'}</p>`}`;
}

/* ---------- qui trade déjà : le tableau ---------- */
const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', C = (id, nom, dit, dire) => ({ id, nom, dit, v: (x) => x.l?.[id] ?? null, html: (x) => { const v = x.l?.[id]; return v === null || v === undefined ? RIEN : dire(v); } });
/** Le score, dans tous les tableaux : trié, il va de ce qui penche le plus vers la hausse à ce qui penche le plus vers la baisse. */
export const SCORE = { id: 'score', nom: 'Score', dit: 'Score de Nord : de quel côté penchent douze signes', tel: true, v: (x) => scoreIci(x.a.id)?.n ?? null, html: (x) => mini(scoreIci(x.a.id)) };
export const COLONNES = [
  { id: 'nom', nom: 'Actif', sens: 1, v: (x) => x.a.n, html: (x) => `${jeton(x.a)}<span><b>${coupable(x.a.n)}</b><small>${esc(codeDit(x.a.id))}${ou(x) ? `<span class="t-ou">, ${esc(ou(x))}</span>` : ''}${jourAPart(x.a, x.l) ? `, ${jourAPart(x.a, x.l)}` : ''}</small></span>` },
  { id: 'der', nom: 'Dernier', tel: true, html: prix },
  { id: 'jour', nom: 'Jour', dit: 'Variation de la séance', v: (x) => jourIci(x.a, x.l), html: (x) => enCouleur(jourIci(x.a, x.l), 2) },
  C('p5', '1 sem.', 'Depuis la clôture d’il y a sept jours', (v) => enCouleur(v)), C('p21', '1 mois', 'Depuis la clôture du même jour, un mois plus tôt', (v) => enCouleur(v)), C('an', '1 an', 'Depuis la clôture du même jour, un an plus tôt', (v) => enCouleur(v, 0)),
  C('rsi', 'RSI', 'RSI sur 14 jours', (v) => `<span class="${v >= 70 ? 'tb-fort' : v <= 30 ? 'tb-faible' : ''}">${nb(v, 0)}</span>`),
  C('atr', 'ATR', 'Amplitude moyenne d’une journée, en % du prix', (v) => `${nb(v, 1)}\u202f%`),
  C('m50', 'MM50', 'Écart à la moyenne de 50 jours', (v) => pct(v, 1)), C('m200', 'MM200', 'Écart à la moyenne de 200 jours', (v) => pct(v, 1)),
  C('vol', 'Volume', 'Dernière séance finie, rapportée à la moyenne de 20 séances', (v) => (v < .05 ? RIEN : `× ${nb(v, 1)}`)),
  { id: 'haut', nom: 'Du haut', dit: 'Écart au plus haut d’un an', v: (x) => loinDe(x, 'haut'), html: (x) => { const v = loinDe(x, 'haut'); return v === null ? RIEN : pct(Math.min(0, v), 0); } },
  SCORE,
];
/** La suite d'une ligne : le graphique d'un an se lit au moment où l'on déplie. */
export function suiteDe(d, a, ctx, cote, plage) {
  let s = deplier(d, a, ctx, null, cote, false, plage); if (ctx.c.vrai) { const refaire = () => { if (d.isConnected && !d.contains(document.activeElement)) { s?.fermer?.(); s = deplier(d, a, ctx, null, cote, false, plage); } }; if (manque(a.id, 'a') || a.prix === null) Promise.allSettled([lireBougies([[a.id, 'a']]), lirePrix([a.id], 6000)]).then(refaire); }
  return { fermer: () => s?.fermer?.(), relire: () => s?.relire?.() };
}
/** Un tableau d'actifs avec les chiffres du serveur. Marchés s'en sert aussi. */
export const optsActifs = (ctx, o) => ({ colonnes: COLONNES, cle: (x) => x.a.id, plus: (d, x) => suiteDe(d, x.a, ctx), la: 'jour', ...o });
const optsTous = (c, ctx) => optsActifs(ctx, { id: 'tous', nom: 'Tous les actifs', tri: ['jour', -1], max: 100, lignes: lignesDe(c).filter((x) => passe(x)) });
const choixDe = (y, l) => y.choix || [...new Map(l.map((x) => placeDe(x.a)).filter(Boolean).map((x) => [nu(x), x]))].sort((a, b) => a[1].localeCompare(b[1], 'fr'));
function filtresHtml(c) {
  const l = lignesDe(c); return `<label class="t-nom"><span class="invisible">Nom ou symbole</span>${icone('loupe')}<input type="search" data-q value="${esc(f.q || '')}" placeholder="Nom ou symbole" autocomplete="off" spellcheck="false"></label>${FILTRES.map((y) => { const k = choixDe(y, l).map(([v, t]) => [v, t, l.filter((x) => passe(x, y.id) && y.oui(x, v)).length]).filter(([v, , n]) => n || f[y.id] === v || y.id !== 'famille'), un = (y.id === 'famille' || y.id === 'place') && k.length < 2 && !f[y.id]; const tous = y.tout || 'Tous'; return un ? '' : `<div class="t-f${f[y.id] ? ' mis' : ''}"><span aria-hidden="true">${y.nom}</span><b aria-hidden="true">${esc(k.find(([v]) => v === f[y.id])?.[1] || tous)}</b>${liste(`data-f="${y.id}"`, `f-${y.id}`, y.nom, [['', tous], ...k.map(([v, t, n]) => [v, t, { n: nb(n, 0) }])], f[y.id] || '')}</div>`; }).join('')}`;
}
const poses = () => Object.keys(f).filter((k) => k !== 'tri').length;
const compteHtml = (c) => { const l = lignesDe(c), n = l.filter((x) => passe(x)).length; return `<p class="t-n" role="status"><b>${n}</b>${n === l.length ? ` actif${n > 1 ? 's' : ''}` : ` sur ${l.length}`}</p><p class="t-quand">${quand(c, l)}</p><button type="button" class="lien-simple" data-effacer${poses() ? '' : ' hidden'}>Effacer les filtres</button>${boutonTouches}`; };
const feuilleBrute = (c) => `<section class="carte t-tout"><button type="button" class="t-ouvrir" data-filtres aria-expanded="false" aria-controls="t-filtres">${icone('regles')}<span>Filtres</span><b data-poses${poses() ? '' : ' hidden'}>${poses()}</b></button><div class="t-filtres" id="t-filtres">${filtresHtml(c)}</div><div class="t-haut">${compteHtml(c)}</div><div class="t-zone"></div>${piedScore()}</section><p class="pied-e">${pied(c)}</p>`;

/* ---------- l'écran ---------- */
const etoileI = '<svg width="24" height="24" aria-hidden="true"><use href="#i-grille"/></svg>', pastille = (id) => { const w = id === 'tout' ? null : monde(id); return `<button type="button" data-marche="${id}" aria-pressed="${id === m}"${w ? ` style="--c:${w.couleur}"` : ''}><i>${w ? icone(id === 'asie' ? 'monde' : id) : etoileI}</i><span>${w ? w.court : 'Tous'}</span></button>`; };
let zone = null; const zoneDe = () => (zone && zone.isConnected && !zone.closest('.part') ? zone : null);
/** Les actifs que l'on a sous les yeux : ce sont eux, et eux seuls, dont on relit le prix. */
export const enVue = () => { const z = zoneDe(); return z ? $$('[data-l],tr[data-ligne]', z).filter((x) => { const r = x.getBoundingClientRect(); return r.bottom > 60 && r.top < innerHeight; }).slice(0, 24).map((x) => x.dataset.l || x.dataset.ligne) : []; };
export const tous = {
  titre: 'Tous les actifs',
  explique: (c) => (epure(c) ? 'Tapez un nom dans la recherche. Même mal écrit, je le trouve.' : 'Choisissez une famille, puis un ordre. Touchez un nom pour ouvrir sa page.'),
  mode: (c) => (m === 'tout' ? c.ici : m),
  bande(c, a, b) {
    prendre(a, b); const s = epure(c), t = brut(c), n = c.vrai ? 'Plus de 900' : 'Ici, une trentaine d’exemples. Sur le site, plus de 900', nord = s || !matchMedia('(max-width:820px)').matches; // au téléphone, la liste vient avant Nord
    return `<div class="m-mots"><button type="button" class="t-retour retour-p" data-vers="marches">${icone('retour')}<span>Marchés</span></button><h1 tabindex="-1">${s ? 'Quel nom cherchez-vous ?' : 'Tous les actifs'}</h1>${t ? '' : `<p class="sous">${s ? 'Une entreprise, une crypto, l’or. Tapez son nom, même mal écrit.' : `${n} noms. Cherchez-en un, ou parcourez les listes.`}</p>`}${t ? '' : `<button type="button" class="t-chercher" data-chercher>${icone('loupe')}<span>${s ? 'Taper un nom' : 'Chercher un nom'}</span></button>`}</div>${s ? '' : `<div class="pastilles" role="group" aria-label="Choisir un marché">${['tout', ...MARCHES].filter((x) => c.vrai || x !== 'asie').map(pastille).join('')}</div>`}${t || !nord ? '' : `<div class="debout"><p class="mot-nord">${s ? 'Même avec une faute,\nje le trouve.' : 'Monter un jour ne dit\nrien du lendemain.'}</p><i class="place-nord" data-ry="-.2"></i></div>`}`;
  },
  feuille: (c) => (epure(c) ? feuilleSimple(c) : brut(c) ? feuilleBrute(c) : `<section class="carte t-listes">${attente}</section><p class="pied-e">${pied(c)}</p>`),
  monter(z, ctx) { z.addEventListener('click', (e) => { const b = e.target.closest('[data-marche]'); if (!b || b.dataset.marche === m) return; m = b.dataset.marche; delete f.place; if (!lignesDe(ctx.c).some((x) => familleDe(x.a) === f.famille)) delete f.famille; montre = PAQUET; for (const x of $$('[data-marche]', z)) x.setAttribute('aria-pressed', x === b); centrer(b.parentNode, b, true); ctx.accorder(tous.mode(ctx.c), b); zoneDe()?.dispatchEvent(new Event('marche')); }); },
  monterFeuille(z, ctx) {
    const c = ctx.c; if (epure(c)) return undefined; zone = z; let T = null, o = null, fini = false, reprise = () => {}, frappe = 0, enPanne = false, tours = 0, neuf = false; const plein = brut(c), dedans = () => $(plein ? '.t-zone' : '.t-listes', z), la = () => !fini && z.isConnected;
    const noter = () => ctx.situer(versTous(m, f));
    function peindre() { // tout ce qui dépend des filtres, d'un coup ; la case de recherche, elle, reste sous le doigt
      const h = dedans(), charge = !c.vrai || actifsLus(); if (!charge) { T?.fermer(); T = null; poser(h, enPanne ? rate : attente); return; }
      if (!plein) { const y = $('.t-choix', h)?.scrollLeft || 0; poser(h, (enPanne ? rate : '') + listeHtml(c)); const n = $('.t-choix', h); if (n) n.scrollLeft = y; return; }
      T?.fermer(); o = optsTous(c, ctx); poser($('.t-haut', z), compteHtml(c)); const n = $('[data-poses]', z); n.textContent = poses(); n.hidden = !poses();
      poser(h, (enPanne ? rate : '') + (o.lignes.length ? table(o) : '<p class="doux t-rien">Aucun actif ne passe tous ces filtres.</p>')); T = o.lignes.length ? monterTable(h, o) : null;
    }
    const filtres = () => { if (!plein) return; const s = document.activeElement?.dataset?.ch; const q = $('[data-q]', z); if (document.activeElement === q) { const r = document.createElement('div'); r.innerHTML = filtresHtml(c); for (const x of $$('.t-f', $('.t-filtres', z))) x.remove(); $('.t-filtres', z).append(...$$('.t-f', r)); } else poser($('.t-filtres', z), filtresHtml(c)); if (s) $(`[data-ch="${s}"]`, z)?.focus({ preventScroll: true }); };
    const tout = () => { filtres(); peindre(); };
    async function charger() {
      reprise(); if (!c.vrai) { tout(); return; } const lot = lotDe(); if (actifsLus()) tout();
      const [noms, chiffres] = await Promise.allSettled([tousLesActifs(), lireTableau(lot, tours > 0)]); if (!la() || lot !== lotDe()) return; enPanne = noms.status === 'rejected' || (chiffres.status === 'rejected' && !etatDuTableau(lot)); if (!plein || !z.contains(document.activeElement) || !T) tout(); else { o = optsTous(c, ctx); T.fermer(); peindre(); }
      neuf = true; ctx.surveiller(); const vieux = chiffres.value && Date.now() - chiffres.value.maj > 12e5; // notre visite fait relire ce marché : on revient chercher la suite sans attendre
      reprise = plusTard(() => la() && charger(), chiffres.status === 'rejected' ? 6e4 : chiffres.value.partiel ? 3e4 : vieux && tours < 4 ? 45e3 : 2e5); tours++;
    }
    z.addEventListener('marche', () => { tours = 0; noter(); charger(); });
    z.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return; if (b.dataset.suivre) { basculerSuivi(ctx, b); return; } if ('touches' in b.dataset) { ouvrirTouches(ctx); return; }
      if ('encore' in b.dataset) { enPanne = false; oublierTableau(); poser(dedans(), attente); charger(); }
      else if ('famille' in b.dataset || b.dataset.tri) { const s = 'famille' in b.dataset ? 'famille' : 'tri', v = b.dataset[s]; f[s] = v; if (!v || v === 'monte') delete f[s]; montre = PAQUET; neuf = true; noter(); peindre(); $(`[data-${s}="${v}"]`, z)?.focus({ preventScroll: true }); ctx.surveiller(); if (!calme.matches) $('.t-lignes', z)?.animate([{ opacity: .3, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'ease-out' }); }
      else if ('suite' in b.dataset) { const de = montre; montre += PAQUET; peindre(); $$('.t-lignes .ligne-actif', z)[de]?.focus({ preventScroll: true }); ctx.surveiller(); }
      else if ('filtres' in b.dataset) { const oui = b.getAttribute('aria-expanded') !== 'true'; b.setAttribute('aria-expanded', oui); $('.t-filtres', z).classList.toggle('la', oui); }
      else if ('effacer' in b.dataset) { f = {}; noter(); tout(); $('[data-q]', z).focus({ preventScroll: true }); }
    });
    z.addEventListener('change', (e) => { const k = e.target.dataset.f; if (!k) return; if (e.target.value) f[k] = e.target.value; else delete f[k]; noter(); tout(); ctx.surveiller(); });
    z.addEventListener('input', (e) => { if (!('q' in e.target.dataset)) return; clearTimeout(frappe); frappe = setTimeout(() => { if (!la()) return; const v = e.target.value.trim(); if (v) f.q = v; else delete f.q; noter(); tout(); ctx.surveiller(); }, 160); });
    let arret = 0; const glisse = () => { clearTimeout(arret); arret = setTimeout(() => la() && ctx.surveiller(), 900); }; if (c.vrai) addEventListener('scroll', glisse, { passive: true }); // on relit les prix là où l'on s'arrête
    // un prix tout frais peut contredire l'ordre : on remet la liste d'aplomb après chaque lecture, ou quand une baisse se retrouve dans « ce qui monte », et jamais sous le doigt
    const faux = () => !T && f.tri !== 'az' && $$('.t-lignes [data-l]', z).some((x) => { const a = actif(x.dataset.l), j = jourIci(a, rangDe(a)); return j !== null && (f.tri === 'baisse' ? j >= 0 : j <= 0); });
    const libre = () => !$('.t-zone,.t-lignes', z)?.contains(document.activeElement) && !$('.tb-plus', z);
    if (c.vrai) ctx.auCours((ids) => { if ((neuf || faux()) && libre()) { neuf = false; if (T) { T.refaire(); return; } if (f.tri !== 'az' && $('.t-lignes', z)) { peindre(); return; } } if (T) T.relire(ids); else for (const x of $$('[data-l]', z)) if (ids.has(x.dataset.l)) { const a = actif(x.dataset.l), h = typo(droite({ a, l: rangDe(a) })), d = $('.combien', x); if (d.innerHTML !== h) d.innerHTML = h; } });
    charger(); return () => { fini = true; reprise(); clearTimeout(frappe); clearTimeout(arret); removeEventListener('scroll', glisse); T?.fermer(); };
  },
};
