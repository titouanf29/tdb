// Nord fait ce qu'on lui demande, et le montre : une carte pour qui débute, des mesures nommées pour qui a les bases, un tableau de chiffres pour qui trade déjà.
import { $, esc, poser } from './commun.js';
import { icone } from '../cases.js';
import { actif, prixDe, prixVoulu, varDe, jeton, mini, reel } from '../mondes.js';
import { euros, signe, pct, nb, teint, valeur, gain, vendue, total, position, enEuros, TAUX } from './compte.js';
import { lirePrix, lireActif, lireBougies } from '../donnees/cours.js';
import { catalogue, symboleDe } from '../donnees/symboles.js';
import { sorties, maximum, MINIMUM } from '../donnees/actes.js';
import { manque, recue } from './moteur.js';
import { duJourMeme, nomDuJour } from './heures.js';
import { prixDort } from './ferme.js';
import { mesures, deplier, POSTES } from './poste.js';
import { poserAlerte, filtrer, ouvrirTicket } from './marches.js';
import { vendreActif } from './vendre.js';
import { changerSorties } from './sorties.js';
import { sujet, bas, sur, chez, face } from './reperes.js';
import { epure, brut } from './simple.js';
import { entendre, enPrix } from './ordres.js';

/* ---------- ce qu'il faut avoir lu avant de répondre ---------- */
/** Chez soi, le catalogue entier : sans lui, Nord ne connaît que ce que l'écran a déjà montré. */
export const preparer = (c) => (c.vrai ? Promise.race([catalogue().catch(() => null), new Promise((f) => setTimeout(f, 5000))]) : null);
/** Le prix du moment, et le jour de sa séance. Celui venu avec le compte n'a pas encore de date, celui d'il y a une minute se relit ; si le serveur tarde, on garde le prix que l'on a. */
export const lirePrixDe = async (l) => {
  const vieux = reel.oui ? l.filter((a) => a.prix === null || !a.lu || Date.now() - a.lu > 6e4) : [], sans = vieux.filter((a) => a.prix === null); if (!vieux.length) return;
  const lire = lirePrix(vieux.map((a) => a.id), 6000).catch(() => {}); await (sans.length ? lire : Promise.race([lire, new Promise((f) => setTimeout(f, 3000))]));
  await Promise.all(sans.filter((a) => a.prix === null).map((a) => lireBougies([[a.id, 'a']]).then(() => lireActif(a.id)).catch(() => {})));
};
const lireAn = (l) => { const m = l.filter((a) => manque(a.id, 'a')); return m.length ? lireBougies(m.map((a) => [a.id, 'a'])).catch(() => {}) : null; };

/* ---------- des phrases vraies ---------- */
/** « aujourd'hui », « jeudi » : le jour de sa dernière séance. Sans date reçue, on ne dit pas « aujourd'hui » : la Bourse est peut-être fermée. */
export const quandDit = (a) => (reel.oui && !a.jour ? 'à son dernier prix' : duJourMeme(a) ? 'aujourd’hui' : nomDuJour(a));
const deN = (a) => chez(a), abs = (v) => varDe(Math.abs(v)).replace(/^\+/, '');
/** « gagne 1,20 % aujourd'hui », « a perdu 0,40 % vendredi » */
export const mouvement = (a) => { if (a.v === null || a.v === undefined) return ''; const la = duJourMeme(a), v = +a.v.toFixed(2); if (!v) return `n’a pas bougé ${quandDit(a)}`; return `${la ? (v < 0 ? 'perd' : 'gagne') : v < 0 ? 'a perdu' : 'a gagné'} ${abs(v)} ${quandDit(a)}`; };
const exemple = () => (reel.oui ? '' : ', en prix d’exemple'), vaut = (a) => (a.prix === null ? `Le prix ${deN(a)} n’arrive pas en ce moment.` : a.ancien ? `${sujet(a)} : ${prixDe(a)}, à sa dernière clôture connue.` : `${sujet(a)}${face(a)} vaut ${prixDe(a)}${exemple()}. ${a.v === null ? '' : `Son prix ${mouvement(a)}.`}`);
const lignesDe = (c, id) => c.positions.filter((p) => p.id === id);
/** La somme demandée, en euros ; 0 : aucune, ou l'on ne sait pas la compter. */
const enSomme = (a, s) => { const v = !s ? 0 : s.euros || (s.dollars ? s.dollars / (TAUX.USD || 0) : ['action', 'fonds', 'crypto'].includes(a.classe) ? s.titres * (enEuros(a) || 0) : 0); return v > 0 && v < 1e7 ? Math.round(v * 100) / 100 : 0; };
const sienne = (c, a) => { const l = lignesDe(c, a.id); if (!l.length) return ''; const v = l.reduce((s, p) => s + valeur(p), 0), g = l.reduce((s, p) => s + gain(p), 0); return ` Vous en avez pour ${euros(v)}${a.prix === null ? '' : `, soit ${signe(g)} depuis l’achat`}.`; };
const AVANCEE = (a) => ({ dit: `Cette ligne ${sur(a)} est un ordre avancé : elle se règle sur sa propre page.`, liens: [['Ouvrir les ordres avancés', '/trading']] });

/* ---------- les cartes et les tableaux ---------- */
const carte = (a) => `<div class="n-carte">${jeton(a)}<span class="n-qui"><b>${esc(a.n)}</b><small>${esc(a.ou || '')}</small></span>${mini(a, 84, 32)}<span class="n-prix"><b data-px="${a.id}">${prixDe(a)}</b><small class="signee ${teint(a.v || 0)}" data-vr="${a.id}">${varDe(a.v)}</small></span></div>`;
const RIEN = '<span aria-label="pas de chiffre">·</span>', ou = (v, f) => (v === null || v === undefined || Number.isNaN(v) ? RIEN : f(v)), col = (v, d = 1) => ou(v, (x) => `<span class="${teint(x)}">${pct(x, d)}</span>`);
const MES = [['rsi', 'RSI 14', (m) => ou(m.rsi, (v) => nb(v, 0))], ['atr', 'ATR 14', (m) => ou(m.atr, (v) => `${nb(v, 1)}\u202f%`)], ['m50', 'Écart MM50', (m) => ou(m.m50, (v) => pct(v, 1))], ['m200', 'Écart MM200', (m) => ou(m.m200, (v) => pct(v, 1))], ['p5', '5 jours', (m) => col(m.p5)], ['p21', '1 mois', (m) => col(m.p21)], ['an', '1 an', (m) => col(m.an)], ['vol', 'Volume relatif', (m) => ou(m.vol !== null && m.vol < .05 ? null : m.vol, (v) => `× ${nb(v, 1)}`)]];
const mes = (a) => { try { return mesures(a.id); } catch { return null; } };
/** La fiche de chiffres de qui trade déjà : tout sur une vue, puis le graphique et les gestes. */
function fiche(d, a, ctx) {
  const m = mes(a), p = position(ctx.c, a.id); d.classList.add('pu-fiche');
  poser(d, `<div class="pu-tete">${jeton(a)}<p><b>${esc(a.n)}</b><small>${esc(symboleDe(a.id))}${a.place || a.ou ? `, ${esc(a.place || a.ou)}` : ''}</small></p><p class="pu-cours"><b data-px="${a.id}">${prixDe(a)}</b><small class="signee ${teint(a.v || 0)}" data-vr="${a.id}">${varDe(a.v)}</small>${a.v === null || duJourMeme(a) ? '' : ` <small class="pu-jour">${nomDuJour(a)}</small>`}</p></div>${m ? `<dl class="pu-mes">${MES.map(([, t, f]) => `<div><dt>${t}</dt><dd>${f(m)}</dd></div>`).join('')}</dl>` : ''}${p ? `<p class="pu-ligne">En position : ${euros(valeur(p))}, <span class="${teint(gain(p))}">${signe(gain(p))}</span>, revient ${prixDe(a, p.px)}, ${p.stop ? `stop ${prixDe(a, p.stop)}` : '<b>sans stop</b>'}${p.but ? `, objectif ${prixDe(a, p.but)}` : ''}.</p>` : ''}<div class="pu-pk"></div>`);
  try { deplier($('.pu-pk', d), a, ctx, p); } catch { $('.pu-pk', d).remove(); }
}
function comparaison(d, l, c) {
  const sec = brut(c), M = new Map(l.map((a) => [a, mes(a)])), n = (k, f) => (a) => { const m = M.get(a); return m ? f(m[k], m) : RIEN; }, L = sec ? [['Dernier', (a) => prixDe(a)], ['Séance', (a) => col(a.v, 2)], ...MES.map(([k, t, f]) => [t, n(k, (_, m) => f(m))]), ['Sous le plus haut 1 an', (a) => { const m = M.get(a); return m && a.prix ? pct((a.prix / m.haut - 1) * 100, 1) : RIEN; }]]
    : [['Prix', (a) => prixDe(a)], ['Dernière séance', (a) => col(a.v, 2)], ['Depuis un mois', n('p21', (v) => col(v))], ['Depuis un an', n('an', (v) => col(v))], [epure(c) ? 'Un jour ordinaire, il bouge de' : 'Amplitude d’un jour (ATR)', n('atr', (v) => ou(v, (x) => `${nb(x, 1)}\u202f%`))], ...(epure(c) ? [] : [['RSI, sur 14 jours', n('rsi', (v) => ou(v, (x) => nb(x, 0)))]])];
  poser(d, `<div class="n-table" tabindex="0" role="group" aria-label="Comparaison"><table class="n-comp"><thead><tr><td></td>${l.map((a) => `<th scope="col"><button type="button" data-vers="actif/${a.id}">${jeton(a)}<span>${esc(a.n)}</span></button></th>`).join('')}</tr></thead><tbody>${L.map(([t, f]) => `<tr><th scope="row">${t}</th>${l.map((a) => `<td>${f(a)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
}
const rangs = (c, l) => `<ul class="n-rangs">${l.join('')}</ul>`, rangLigne = (c) => (p) => { const a = actif(p.id); return `<li><button type="button" data-vers="actif/${a.id}">${jeton(a)}<span><b>${esc(a.n)}</b><small>${p.stop ? `stop à ${prixDe(a, p.stop)}` : epure(c) ? 'rien ne le vend tout seul' : 'sans stop'}</small></span><span class="n-prix"><b>${euros(valeur(p))}</b><small class="signee ${teint(gain(p))}">${a.prix === null ? 'prix attendu' : signe(gain(p))}</small></span></button></li>`; };
const rangAlerte = (x, i) => { const a = actif(x.id); return `<li class="n-al">${jeton(a)}<span><b>${esc(a.n)}</b><small>${x.sens === 'sous' ? 'passe sous' : 'dépasse'} ${prixVoulu(a, x.px)}</small></span><button type="button" class="n-oter" data-n-oter="${i}" aria-label="Retirer l’alerte sur ${esc(a.n)}">${icone('croix')}</button></li>`; };

/* ---------- les gestes ---------- */
// une fois fait, un geste se défait d'un toucher, et le bouton dit que c'est défait
const defaire = (f, fini) => ['Annuler', async (b) => { b.disabled = true; const r = await f(); const p = document.createElement('p'); p.className = 'n-fait'; p.setAttribute('role', 'status'); p.textContent = r === false ? 'Impossible de revenir en arrière. Regardez sur votre accueil.' : fini; b.replaceWith(p); }];
const USAGE = { alerte: 'Un actif, puis un prix : alerte or 3500, ou alerte btc -5 %.', stop: 'Un actif, puis un prix : stop or 3400. « stop or aucun » le retire.', but: 'Un actif, puis un prix : objectif or 4000. « objectif or aucun » le retire.', comparer: 'Deux à quatre actifs : comparer nvda amd.' };

// « 500 € de bitcoin » : la part se compte sur ce que la ligne vaut maintenant ; plus que la ligne, c'est toute la ligne
const dite = (p, part) => { if (!part?.euros) return part; const g = part.euros / valeur(p); return g > 0 && g < .995 ? [g, euros(part.euros), `${euros(part.euros)} vendus`] : null; };

const FAIRE = {
  async montrer(ctx, { actifs: [a] }) {
    const c = ctx.c; await lirePrixDe([a]); if (!epure(c)) await lireAn([a]); const p = lignesDe(c, a.id)[0], m = epure(c) ? null : mes(a); if (a.prix === null) return { dit: `Le prix ${deN(a)} n’arrive pas en ce moment. Réessayez dans un instant.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    if (brut(c)) return { dit: `${a.n} : ${prixDe(a)}${a.v === null ? '' : `, ${varDe(a.v)}`}.`, nu: true, liens: [], apres: (d) => fiche(d, a, ctx) };
    const plus = m && m.rsi !== null ? ` RSI à ${nb(m.rsi, 0)}${m.m50 === null ? '' : Math.abs(m.m50) < .05 ? ', juste sur sa moyenne de 50 jours' : `, ${nb(Math.abs(m.m50), 1)} % ${m.m50 < 0 ? 'sous' : 'au-dessus de'} sa moyenne de 50 jours`}${!a.prix ? '' : a.prix / m.haut > .9995 ? ', à son plus haut d’un an' : `, ${nb((1 - a.prix / m.haut) * 100, 1)} % sous son plus haut d’un an`}.` : '';
    return { dit: `${vaut(a)}${plus}${sienne(c, a)}`, apres: (d) => { poser(d, carte(a)); ctx.surveiller?.(); }, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`], p ? ['Vendre', () => vendreActif(ctx, a.id)] : ['Acheter, en fictif', `#/actif/${a.id}/ordre`], ['Me prévenir d’un prix', () => poserAlerte(ctx, a.id)]] };
  },
  async comparer(ctx, { actifs, lequel }) {
    const c = ctx.c; await lirePrixDe(actifs); await lireAn(actifs); if (actifs.every((a) => a.prix === null)) return { dit: 'Leurs prix n’arrivent pas en ce moment. Réessayez dans un instant.', liens: [] }; const l = actifs.map((a) => [a, mes(a)]).filter(([, m]) => m && m.atr !== null).sort((x, y) => y[1].atr - x[1].atr), [h] = l, b = l[l.length - 1];
    return { dit: brut(c) ? actifs.map((a) => a.n).join(', ') + '.' : (lequel ? 'Lequel choisir, c’est à vous de le dire. ' : '') + (l.length > 1 && h[1].atr > b[1].atr * 1.15 ? `${sujet(h[0])} bouge plus : ${nb(h[1].atr, 1)} % un jour ordinaire, contre ${nb(b[1].atr, 1)} % pour ${bas(b[0])}. Plus un prix bouge, plus on peut gagner ou perdre vite.` : 'Les voici côte à côte. Ces chiffres disent le passé, pas la suite.'), nu: brut(c), apres: (d) => comparaison(d, actifs, c), liens: [] };
  },
  async positions(ctx) {
    const c = ctx.c, L = c.positions; if (!L.length) return { dit: brut(c) ? `Aucune position. ${euros(c.especes)} disponibles.` : `Vous n’avez rien en ce moment : vos ${euros(c.especes)} fictifs sont disponibles.`, liens: [['Choisir quoi acheter', '#/accueil/acheter']] };
    await lirePrixDe(L.map((p) => actif(p.id))); if (brut(c)) return { dit: `${L.length} position${L.length > 1 ? 's' : ''}, ${signe(L.reduce((s, p) => s + gain(p), 0))}.`, nu: true, apres: (d) => { poser(d, POSTES.actifs.html(c)); POSTES.actifs.monter(d, ctx); } };
    const g = L.reduce((s, p) => s + gain(p), 0), sans = L.filter((p) => !p.stop && p.simple !== false); return { dit: `Vous avez placé ${euros(total(c) - c.especes)} sur ${L.length > 1 ? `${L.length} actifs` : 'un actif'}, et il vous reste ${euros(c.especes)}. En tout, ${Math.abs(g) < .005 ? 'vous en êtes au même point qu’au départ' : `${signe(g)} depuis vos achats`}.${sans.length && L.length > 1 ? ` ${sans.length > 1 ? `${sans.length} lignes n’ont` : `${sujet(actif(sans[0].id))} n’a`} pas de stop.` : ''}`, apres: (d) => poser(d, rangs(c, L.map(rangLigne(c)))), liens: [['Voir sur mon accueil', '#/accueil/actifs']], questions: sans.length ? [`Mettre un stop ${sur(actif(sans[0].id))}`] : [] };
  },
  async alertes(ctx) {
    const c = ctx.c; if (!c.alertes.length) return { dit: brut(c) ? 'Aucune alerte.' : 'Vous n’en avez pas encore. Choisissez un actif, puis un prix : je vous préviens, même site fermé.', liens: [['Poser une alerte', '#/accueil/alerte']] }; const n = c.alertes.length; await lirePrixDe(c.alertes.map((x) => actif(x.id)));
    if (brut(c)) return { dit: `${n} alerte${n > 1 ? 's' : ''}.`, nu: true, apres: (d) => { poser(d, POSTES.alertes.html(c)); POSTES.alertes.monter(d, ctx); } };
    return { dit: n > 1 ? `Vous en avez ${n}. Je vérifie ces prix toutes les trois minutes.` : 'Vous en avez une. Je vérifie ce prix toutes les trois minutes.', liens: [['En poser une autre', '#/accueil/alerte'], ['Voir sur mon accueil', '#/accueil/alertes']], apres: (d) => { const refaire = () => poser(d, c.alertes.length ? rangs(c, c.alertes.map(rangAlerte)) : '<p class="n-fait">Plus aucune alerte.</p>'); refaire(); d.addEventListener('click', (e) => { const b = e.target.closest('[data-n-oter]'); if (!b) return; e.stopPropagation(); c.alertes.splice(+b.dataset.nOter, 1); ctx.garder(); refaire(); ($('button', d) || d.closest('.fil'))?.focus({ preventScroll: true }); ctx.annoncer?.('Alerte retirée.'); }); } };
  },
  suivis: async (ctx) => { const c = ctx.c; await lirePrixDe(c.suivis.map(actif).filter(Boolean)); return { dit: `${c.suivis.length} suivi${c.suivis.length > 1 ? 's' : ''}.`, nu: true, apres: (d) => { poser(d, POSTES.veille.html(c)); POSTES.veille.monter(d, ctx); } }; },
  async alerte(ctx, { actifs: [a], x, sens }) {
    const c = ctx.c, sec = brut(c); await lirePrixDe([a]); if (a.prix === null) return { dit: `Le prix ${deN(a)} n’arrive pas : je ne peux pas poser d’alerte dessus. Réessayez dans un instant.`, liens: [] };
    if (!x) { if (sec) { poserAlerte(ctx, a.id); return { dit: `Alerte ${sur(a)} : choisissez le prix.`, liens: [] }; } return { dit: `À quel prix ? ${sujet(a)} vaut ${prixDe(a)}${exemple()}. Écrivez-le-moi, ou choisissez-le.`, liens: [['Choisir le prix', () => poserAlerte(ctx, a.id)]], questions: [`Alerte ${sur(a)} à ${prixDe(a, enPrix(a, { pour: -5, signe: true }))}`] }; }
    const px = enPrix(a, x, sens), k = sens || (px < a.prix ? -1 : 1), s = k < 0 ? 'sous' : 'sur', dit = `${s === 'sous' ? 'passe sous' : 'dépasse'} ${prixDe(a, px)}`, max = c.limites?.alertes || 30;
    if ((k < 0 && px >= a.prix) || (k > 0 && px <= a.prix)) return { dit: `C’est déjà fait : ${bas(a)} est à ${prixDe(a)}${exemple()}. Choisissez un prix ${k < 0 ? 'plus bas' : 'plus haut'}.`, liens: [['Choisir le prix', () => poserAlerte(ctx, a.id)]] };
    if (px > a.prix * 5 || px < a.prix / 5) return { dit: `${prixDe(a, px)}, c’est très loin : ${bas(a)} est à ${prixDe(a)}${exemple()}. Vérifiez le prix, ou choisissez-le ici.`, liens: [['Choisir le prix', () => poserAlerte(ctx, a.id)]] };
    if (c.alertes.some((y) => y.id === a.id && y.sens === s && Math.abs(y.px / px - 1) < 1e-6)) return { dit: `Elle est déjà posée : je vous préviens si ${bas(a)} ${dit}.`, liens: [['Voir mes alertes', '#/accueil/alertes']] };
    if (c.alertes.length >= max) return { dit: `Vous avez déjà ${c.alertes.length} alertes, c’est le maximum. Retirez-en une, et je pose celle-ci.`, liens: [['Voir mes alertes', '#/accueil/alertes']] };
    const y = { id: a.id, px, sens: s }; c.alertes.unshift(y); ctx.garder(); const oter = defaire(() => { const i = c.alertes.findIndex((z) => z.id === y.id && z.px === y.px && z.sens === y.sens); if (i >= 0) { c.alertes.splice(i, 1); ctx.garder(); } }, 'Alerte retirée.');
    const loin = pct((px / a.prix - 1) * 100, 1); return { dit: sec ? `Alerte posée. ${a.n} ${s === 'sous' ? '≤' : '≥'} ${prixDe(a, px)}, à ${loin} du dernier.` : `C’est noté. Je vous préviens si ${bas(a)} ${dit}. En ce moment : ${prixDe(a)}${exemple()}${c.vrai ? '' : '. Dans cette visite, rien ne part vraiment'}.`, humeur: 'joie', liens: [oter, ...(sec ? [] : [['Voir mes alertes', '#/accueil/alertes']])] };
  },
  async sorties(ctx, { actifs: [a], x, quoi, oter }) {
    const c = ctx.c, sec = brut(c), nom = quoi === 'stop' ? 'stop' : 'objectif'; if (!a) { const l = c.positions.filter((p) => p.simple !== false).slice(0, 3).map((p) => actif(p.id)); return l.length ? { dit: l.length > 1 ? 'Sur quelle ligne ?' : `Le voici : vous réglez le stop et l’objectif, ${sur(l[0])}.`, liens: l.map((b) => [b.n, () => changerSorties(ctx, b.id)]) } : { dit: `Vous n’avez rien en ce moment. Le ${nom === 'stop' ? 'stop' : 'prix visé'} se choisit au moment d’acheter.`, liens: [['Choisir quoi acheter', '#/accueil/acheter']] }; }
    const p = position(c, a.id); if (!p) return lignesDe(c, a.id).length ? AVANCEE(a) : { dit: sec ? `Pas de position ${sur(a)}.` : `Vous n’avez rien ${sur(a)} en ce moment. ${quoi === 'stop' ? 'Le stop' : 'L’objectif'} se choisit au moment d’acheter.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    await lirePrixDe([a]); if (!x && !oter) { changerSorties(ctx, a.id); return { dit: sec ? `Stop et objectif, ${bas(a)}.` : `Voici les deux prix où Nord vend pour vous, ${sur(a)}. À vous de les placer.`, liens: [['Les rouvrir', () => changerSorties(ctx, a.id)]] }; }
    const v = oter ? null : enPrix(a, x, quoi === 'stop' ? -1 : 1); if (v !== null && a.prix !== null && (quoi === 'stop' ? v >= a.prix : v <= a.prix)) return { dit: `Pas possible : ${quoi === 'stop' ? 'un stop se place sous le' : 'un objectif se place au-dessus du'} prix du moment, ${prixDe(a)}.`, liens: [['Choisir ici', () => changerSorties(ctx, a.id)]] };
    const avant = { stop: p.stop, but: p.but }, r = await sorties(c, a.id, quoi === 'stop' ? v : p.stop, quoi === 'but' ? v : p.but); if (!r.ok) return { dit: r.motif || 'Le changement n’est pas passé. Réessayez.', liens: [['Choisir ici', () => changerSorties(ctx, a.id)]] }; ctx.garder();
    const g = v === null ? 0 : vendue(p, v), retour = defaire(async () => { const q = await sorties(c, a.id, avant.stop, avant.but); ctx.garder(); return q.ok; }, `C’est comme avant${avant[quoi] ? ` : ${nom} à ${prixDe(a, avant[quoi])}` : ''}.`);
    return { dit: v === null ? `${sec ? '' : 'C’est fait. '}${sujet(a)} n’a plus ${quoi === 'stop' ? 'de stop : rien n’arrête la perte' : 'd’objectif : la ligne reste ouverte'}.` : sec ? `${a.n}, ${nom} à ${prixDe(a, v)} (${pct((v / a.prix - 1) * 100, 1)}). Résultat s’il est touché : ${signe(g)}.` : `C’est fait. Si ${bas(a)} ${quoi === 'stop' ? 'descend' : 'monte'} à ${prixDe(a, v)}, je vends pour vous. Vous ${g < 0 ? 'perdriez' : 'gagneriez'} alors environ ${euros(Math.abs(g))}.`, humeur: 'joie', liens: [retour] };
  },
  suivre: async (ctx, { actifs: [a] }) => { const c = ctx.c; if (c.suivis.includes(a.id)) return { dit: `Vous suivez déjà ${bas(a)}.`, liens: [['Voir mes suivis', () => { filtrer('suivis'); ctx.aller('marches'); }]] }; c.suivis = [a.id, ...c.suivis]; ctx.garder(); return { dit: `${sujet(a)} est dans vos suivis.`, humeur: 'joie', liens: [defaire(() => { c.suivis = c.suivis.filter((x) => x !== a.id); ctx.garder(); }, 'Retiré de vos suivis.'), [`Voir ${bas(a)}`, `#/actif/${a.id}`]] }; },
  lacher: async (ctx, { actifs: [a] }) => { const c = ctx.c; if (!c.suivis.includes(a.id)) return { dit: `${sujet(a)} n’est pas dans vos suivis.`, liens: [] }; c.suivis = c.suivis.filter((x) => x !== a.id); ctx.garder(); return { dit: `${sujet(a)} n’est plus dans vos suivis.`, liens: [defaire(() => { c.suivis = [a.id, ...c.suivis]; ctx.garder(); }, 'Remis dans vos suivis.')] }; },
  async acheter(ctx, { actifs: [a], somme }) {
    await lirePrixDe([a]); if (a.prix === null || a.ancien) return { dit: `Le prix ${deN(a)} n’arrive pas : impossible d’acheter pour l’instant.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    const dort = prixDort(a, brut(ctx.c)), m = enSomme(a, somme), dite = m && `${nb(m, m % 1 ? 2 : 0)}\u00a0€${somme.titres ? `, soit ${String(+somme.titres.toFixed(6)).replace('.', ',')} ${a.classe === 'crypto' ? symboleDe(a.id).split('-')[0] : somme.titres > 1 ? 'titres' : 'titre'}` : ''}`;
    // la somme demandée ne passe pas : on le dit tout de suite, sans ouvrir une fiche qui refuserait
    const non = m > maximum(ctx.c, a) + .005 ? `Il vous reste ${euros(ctx.c.especes)}${brut(ctx.c) ? '' : ' fictifs'} : pas assez pour ${dite}.` : m && m < MINIMUM ? `Un achat commence à ${MINIMUM}\u00a0€.` : ''; if (non) return { dit: non, liens: [['Choisir la somme', `#/actif/${a.id}/ordre`]] };
    if (brut(ctx.c)) { // le même ordre que sur la page de l'actif. Ses bougies d'abord : le stop se propose en ATR
      let ouvrir; try { [{ ouvrirOrdre: ouvrir }] = await Promise.all([import('./pro.js'), lireBougies([[a.id, 'j']]).catch(() => {})]); } catch { return { dit: 'L’ordre ne s’ouvre pas d’ici. Passez par sa page.', liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}/ordre`]] }; }
      ouvrir(ctx, a, m); return { dit: `Ordre ${sur(a)}, à ${prixDe(a)}${m ? ` : ${dite}` : ''}.${dort && ` ${dort}`}`, liens: [['Rouvrir l’ordre', () => ouvrir(ctx, a, m)]] };
    }
    if (m) { // la somme est dite : la fiche s'ouvre avec elle. Sans ses bougies, elle ne saurait pas où placer le stop
      if (ctx.c.vrai && !recue(a.id, 'j')) await lireBougies([[a.id, 'j']]).catch(() => {});
      if (!ctx.c.vrai || recue(a.id, 'j')) { ouvrirTicket(ctx, a, m); return { dit: `L’achat est prêt : ${dite}. ${sujet(a)} vaut ${prixDe(a)}${exemple()}.${dort && ` ${dort}`} Rien ne part avant que vous validiez, avec votre argent fictif.`, liens: [['Le rouvrir', () => ouvrirTicket(ctx, a, m)]] }; }
    }
    return { dit: `${sujet(a)} vaut ${prixDe(a)}${exemple()}.${dort && ` ${dort}`} Vous choisissez la somme, puis le stop, le prix où l’on sort si l’on s’est trompé. C’est vous qui validez, avec votre argent fictif.`, liens: [['Choisir la somme', `#/actif/${a.id}/ordre`], [`Voir ${bas(a)} d’abord`, `#/actif/${a.id}`]] };
  },
  async vendre(ctx, { actifs: [nomme], part }) {
    const c = ctx.c, L = c.positions, S = L.filter((p) => p.simple !== false), a = nomme || (part && S.length === 1 ? actif(S[0].id) : null); if (!a) return S.length ? { dit: 'Quelle ligne ?', liens: S.slice(0, 3).map((p) => [actif(p.id).n, () => vendreActif(ctx, p.id, dite(p, part))]) } : null; const p = position(c, a.id); if (!p) return lignesDe(c, a.id).length ? AVANCEE(a) : { dit: `Rien à vendre ${sur(a)} : vous n’en avez pas.`, liens: L.length ? [['Voir mes actifs', '#/accueil/actifs']] : [] };
    await lirePrixDe([a]); const m = dite(p, part), dort = prixDort(a, brut(c)); vendreActif(ctx, a.id, m); return { dit: `${m && !m[0] ? 'La vente est prête. Choisissez combien :' : 'La vente est prête :'} rien ne part avant que vous validiez.${dort && ` ${brut(c) ? '' : `${sujet(a)} vaut ${prixDe(a)}. `}${dort}`}`, liens: [['La rouvrir', () => vendreActif(ctx, a.id, m)]] };
  },
  ouvrir: async (ctx, { actifs: [a] }) => { setTimeout(() => ctx.aller(`actif/${a.id}`), 260); return { dit: `J’ouvre ${bas(a)}.`, liens: [] }; },
  usage: async (ctx, { de }) => ({ dit: USAGE[de], liens: [] }),
};
/** Ce que la phrase demande de faire, fait et montré ; null si ce n'est pas un ordre. */
export async function agir(ctx, question) {
  const o = entendre(question, brut(ctx.c)); if (!o || !FAIRE[o.geste]) return o && (o.geste === 'aide' || o.geste === 'effacer') ? o : null;
  const r = await FAIRE[o.geste](ctx, o); return r && { ...r, geste: o.geste, part: false };
}
