// Le dessin d'une réponse personnelle : les choses à faire, le pour et le contre, le compte en barres, chaque ligne entre son stop et son objectif.
// Le texte est dans personnel.js, et se suffit : si ce fichier n'arrive pas, la réponse reste entière, avec ses liens.
import { $, esc, poser, attendre } from './commun.js';
import { prixDe, jeton } from '../mondes.js';
import { actif, euros, signe, pct, nb, teint, total, valeur, gain, dIci } from './compte.js';
import { lireDossier } from '../donnees/analyse.js';
import { direSignes } from './score-mots.js';
import { AVERTIR_COURT } from './score-dit.js';
import { roue, douze, piedScore, marque } from './score.js';
import { changerSorties } from './sorties.js';
import { sur, chez } from './reperes.js';
import { jours, enJours } from './personnel.js';
import { epure, brut } from './simple.js';
import { barres } from './dessins-nord.js';
import { icone } from '../cases.js';
import { boutonScan, phrase, vivrePhrase } from './scan.js';
import { lien } from './presse-sur.js';
import { regle } from './regarder.js';

/** Y a-t-il quelque chose à dessiner pour cette réponse ? */
export const dessine = (r) => !!(r.pas?.length || r.occasion || r.avis || r.compte || r.sorties || r.mouvements || r.calmes?.length > 1 || r.score || r.nouvelles?.length || r.annee || (r.chiffre && r.tracer));
const vers = (lien) => `data-vers="${esc(lien.replace(/^#\/?/, ''))}"`;

/* ---------- les choses à faire : la première d'abord ---------- */
const poserStop = (id, sens) => `data-n-stop="${id}"${sens === 'SHORT' ? ' data-sens="SHORT"' : ''}`;
const etapes = (l) => `<ol class="n-pas">${l.map((x) => `<li><button type="button" ${x.stop ? poserStop(x.stop, x.sens) : vers(x.lien)}><span><b>${esc(x.nom)}</b><small>${x.dit}</small></span>${icone('fleche')}</button></li>`).join('')}</ol>`;
const occasion = (c, mots) => `<div class="n-occasion">${phrase(c, { sens: !epure(c) || !!mots?.sens, avec: mots })}${boutonScan()}<p>${brut(c) ? 'Le choix, la taille et le stop restent les vôtres.' : 'Vous regardez, vous choisissez, vous fixez votre stop. Se tromper ne coûte rien.'}</p></div>`;

/* ---------- le pour et le contre ---------- */
const SANS = { action: 'ce que donneront ses prochains résultats, ce que l’entreprise vaut vraiment', fonds: 'ce que gagneront les entreprises qu’il contient', indice: 'ce que gagneront les entreprises qu’il suit', devise: 'ce que décideront les banques centrales' };
const colonne = (titre, sens, l, c) => `<section${l.length ? '' : ' class="vide"'}><h3>${marque(sens)}${titre}</h3>${l.length ? `<ul>${l.map((x) => `<li>${brut(c) ? `${esc(x.nom)}${x.valeur ? ` <b>${x.valeur}</b>` : ''}` : esc(epure(c) ? x.simple : x.base)}</li>`).join('')}</ul>` : '<p>Rien, en ce moment.</p>'}</section>`;
async function avis(d, { a, s }, ctx) {
  const c = ctx.c, zone = () => $('.av-cotes', d); poser(d, `<div class="n-avis">${s ? `<div class="av-tete">${roue(s, 'sc-m')}<p><b data-sens="${s.sens}">${s.mot}</b>${douze(s)}</p></div><div class="av-cotes"><p class="doux">Je relis les douze signes.</p></div>` : ''}<p class="av-non"><b>Ce que je ne sais pas.</b> Où ira le prix, ${SANS[a.classe] || 'quelle nouvelle fera bouger son prix'}.</p>${s ? piedScore(epure(c)) : ''}</div>`);
  if (!s) return; let x = null; try { x = await Promise.race([lireDossier(a.id), attendre(6000)]); } catch { /* le détail n'arrive pas : la roue et le compte suffisent */ } if (!zone()) return;
  if (!x?.score) { poser(zone(), `<p class="doux">Le détail des douze signes n’arrive pas. Il est sur la page ${chez(a)}.</p>`); return; }
  const L = direSignes(x.score, { monde: a.monde, repere: x.force?.repere?.nom }), max = epure(c) ? 3 : brut(c) ? 12 : 4, de = (m) => L.filter((y) => y.marque === m), P = de('+'), M = de('-'), reste = Math.max(0, P.length - max) + Math.max(0, M.length - max);
  const nuls = brut(c) ? L.filter((y) => y.marque === '0').map((y) => y.nom) : []; if (!P.length !== !M.length) zone().classList.add('seul'); // tout penche du même côté : la liste prend la place, l'autre côté tient en une ligne
  poser(zone(), colonne('Vers la hausse', 'hausse', P.slice(0, max), c) + colonne('Vers la baisse', 'baisse', M.slice(0, max), c) + (nuls.length ? `<p class="av-entre">Entre les deux : ${nuls.map(esc).join(' ; ')}.</p>` : '') + (reste ? `<button type="button" class="lien-simple" data-vers="actif/${a.id}">Les douze signes, sur sa page</button>` : ''));
}

/* ---------- le compte, d'un coup d'œil ---------- */
function compte(c) {
  const T = total(c), part = (v) => (T > 0 ? Math.max(0, v / T * 100) : 0), L = [...c.positions].sort((x, y) => valeur(y) - valeur(x)), rang = (qui, v, bout, cle) => `${cle ? `<li><button type="button" data-vers="actif/${cle}">` : '<li class="libre"><span class="np-ligne">'}${qui}<span class="np-barre"><i style="width:${part(v).toFixed(2)}%"></i></span><span class="n-prix"><b>${euros(v)}</b>${bout}</span>${cle ? '</button>' : '</span>'}</li>`;
  return `<ul class="n-parts" aria-label="La part de chaque ligne">${L.map((p) => { const a = actif(p.id), g = gain(p); return rang(`${jeton(a)}<span class="np-nom"><b>${esc(a.n)}</b><small>${nb(part(valeur(p)), 0)} % du compte</small></span>`, valeur(p), `<small class="${teint(g)}">${a.prix === null ? 'prix attendu' : signe(g)}</small>`, a.id); }).join('')}${rang(`<span class="jeton np-libre">€</span><span class="np-nom"><b>Disponible</b><small>${nb(part(c.especes), 0)} % du compte</small></span>`, c.especes, '')}</ul>`;
}

/* ---------- chaque ligne, entre son stop et son objectif ---------- */
// à découvert, le stop est au-dessus du prix et l'objectif en dessous : la piste garde le bas à gauche, les deux textes suivent
const loin = (a, x) => `${nb(Math.abs(x / a.prix - 1) * 100, 1)} % plus ${x < a.prix ? 'bas' : 'haut'}`;
function ligneDeSorties(p, c) {
  const a = actif(p.id), sec = brut(c), tete = `<div class="ns-tete">${jeton(a)}<b>${esc(a.n)}</b><span>${prixDe(a)}</span></div>`; if (a.prix === null) return `<li>${tete}<p class="doux">Son prix n’arrive pas en ce moment.</p></li>`;
  const v = [p.stop, p.but, p.px, a.prix].filter(Boolean), m = Math.min(...v), M = Math.max(...v), marge = (M - m || a.prix * .02) * .04, X = (x) => `${((x - m + marge) / (M - m + 2 * marge) * 100).toFixed(2)}%`, j = jours(p), jb = p.but ? jours(p, p.but) : null, combien = (n) => (n === null ? '' : `, ${sec ? `${nb(n, 1)} ATR` : enJours(n)}`), ici = valeur(p);
  // ce que la ligne perdrait ou gagnerait à partir de maintenant : la même façon de compter que la phrase au-dessus
  const bout = (nom, x, n, va = valeur(p, x) - ici) => `<p><b>${nom}, ${prixDe(a, x)}</b><small>${loin(a, x)}${combien(n)}</small><small>${va < 0 ? 'perte' : 'gain'} d’ici là : ${euros(Math.abs(Math.round(va)))}</small></p>`;
  const auStop = p.stop ? bout('Stop', p.stop, j) : `<p><b>Pas de stop</b><small>Rien n’arrête la perte.</small><button type="button" class="bouton clair" ${poserStop(a.id, p.sens)} aria-label="Poser un stop ${sur(a)}">Poser un stop</button></p>`;
  const auBut = p.but ? bout('Objectif', p.but, jb) : `<p><b>Pas d’objectif</b><small>La sortie du ${p.sens === 'SHORT' ? 'bas' : 'haut'} reste à décider.</small></p>`;
  return `<li>${tete}<div class="ns-piste" aria-hidden="true">${p.stop ? `<i class="ns-rouge" style="left:${X(Math.min(p.stop, a.prix))};width:${(Math.abs(a.prix - p.stop) / (M - m + 2 * marge) * 100).toFixed(2)}%"></i>` : ''}<s style="left:${X(p.px)}"></s><em style="left:${X(a.prix)}"></em></div>
    <div class="ns-bouts">${p.sens === 'SHORT' ? auBut + auStop : auStop + auBut}</div></li>`;
}
function sorties(c, a) {
  const S = c.positions.filter(dIci), siennes = S.filter((p) => a && p.id === a.id), l = siennes.length ? siennes : S; // un actif nommé qu'elle n'a pas : on montre ce qu'elle a
  return `<ul class="n-sorties">${l.map((p) => ligneDeSorties(p, c)).join('')}</ul><p class="n-cle"><i class="ns-point"></i>le prix du moment <s></s>votre prix d’${l.some((p) => p.sens === 'SHORT') ? 'entrée' : 'achat'}</p>`;
}

/* ---------- qui bouge, et de combien ---------- */
function mouvements(l, c) {
  const f = barres(l.map((x) => x.a.v)); return `<ul class="n-mouv">${l.map((x) => `<li><button type="button" data-vers="actif/${x.a.id}">${jeton(x.a)}<span class="np-nom"><b>${esc(x.a.n)}</b><small>${x.j === null ? prixDe(x.a) : brut(c) ? `${nb(x.j, 1)} ATR` : enJours(x.j)}</small></span><span class="${x.a.v < 0 ? 'bais' : 'haus'}">${f(x.a.v)}</span><b class="${teint(x.a.v)}">${pct(x.a.v)}</b></button></li>`).join('')}</ul>`;
}

/** Ses nouvelles, de la plus récente à la plus ancienne : de quel côté chacune penche, et où elle est parue. */
const presse = (l, dire) => `<ul class="n-presse">${l.map((t) => `<li>${marque(t.sens > 0 ? 'hausse' : t.sens < 0 ? 'baisse' : 'plat')}<div>${lien(t, dire)}</div></li>`).join('')}</ul>`;
/** Du plus calme au plus remuant, sur la même échelle : de combien chacun bouge un jour ordinaire. */
function agites(l, c) {
  const f = barres(l.map((x) => x.o)); return `<ul class="n-mouv">${l.map((x) => `<li><button type="button" data-vers="actif/${x.a.id}">${jeton(x.a)}<span class="np-nom"><b>${esc(x.a.n)}</b><small>${brut(c) ? 'ATR 14, en % du prix' : 'un jour ordinaire'}</small></span><span>${f(x.o)}</span><b>${nb(x.o, 1)} %</b></button></li>`).join('')}</ul>`;
}

/** Pose le dessin sous la réponse. r : ce que rend repondrePour, avec les mouvements déjà comptés. */
export function dessiner(d, r, ctx) {
  const c = ctx.c; if (r.avis) { avis(d, r.avis, ctx); return; }
  poser(d, [r.compte && compte(c), r.sorties && sorties(c, r.a), r.mouvements?.length && mouvements(r.mouvements, c), r.calmes?.length > 1 && agites(r.calmes, c), r.nouvelles?.length && presse(r.nouvelles, !brut(c)), r.annee && regle(r.a, r.annee), r.pas?.length && etapes(r.pas), r.occasion && occasion(c, r.mots), r.score && `<p class="n-cle">${AVERTIR_COURT} <button type="button" class="lien-simple" data-sc-comment aria-haspopup="dialog">Comment il se calcule</button></p>`].filter(Boolean).join(''));
  if (r.chiffre) r.tracer(d, r.chiffre); if (r.occasion) vivrePhrase(d, ctx);
  d.addEventListener('click', (e) => { const b = e.target.closest('[data-n-stop]'); if (b) changerSorties(ctx, b.dataset.nStop, b.dataset.sens || null); });
}
