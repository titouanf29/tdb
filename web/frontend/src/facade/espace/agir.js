// Nord fait ce qu'on lui demande, et le montre : une carte pour qui débute, des mesures nommées pour qui a les bases, un tableau de chiffres pour qui trade déjà.
import { $, esc, poser, typo, attendre } from './commun.js';
import { icone } from '../cases.js';
import { actif, prixDe, prixVoulu, varDe, jeton, mini, reel } from '../mondes.js';
import { euros, signe, pct, nb, teint, valeur, gain, vendue, total, position, laLigne, sensDe, dIci, enEuros, TAUX, avecAlertes } from './compte.js';
import { enBaisse, vers, motsDe, refermer } from './decouvert.js';
import { lirePrix, lireActif, lireBougies } from '../donnees/cours.js';
import { catalogue, symboleDe, codeDit } from '../donnees/symboles.js';
import { sorties, maximum, MINIMUM } from '../donnees/actes.js';
import { manque, depassee, recue, bougies, ind, SansCours } from './moteur.js';
import { lireScores } from '../donnees/signes.js';
import { duJourMeme, nomDuJour, quantieme } from './heures.js';
import { prixDort } from './ferme.js';
import { mesures, deplier, POSTES } from './poste.js';
import { poserAlerte, filtrer, ouvrirTicket } from './marches.js';
import { vendreActif } from './vendre.js';
import { changerSorties } from './sorties.js';
import { sujet, bas, sur, chez, face } from './reperes.js';
import { epure, brut } from './simple.js';
import { aLEnvers, direEnvers, entendre, enPrix } from './ordres.js';
import { rienAVendre, ouAlerte } from './guide.js';
import { aQuand, finCourte } from './a-l-heure.js';
import { enListe } from './strategie.js';
import { lire, enClair } from '../nord.js';

/* ---------- ce qu'il faut avoir lu avant de répondre ---------- */
/** Chez soi, le catalogue entier : sans lui, Nord ne connaît que ce que l'écran a déjà montré. */
export const preparer = (c) => (c.vrai ? Promise.race([catalogue().catch(() => null), new Promise((f) => setTimeout(f, 5000))]) : null);
/** Le prix du moment, et le jour de sa séance. Celui venu avec le compte n'a pas encore de date, celui d'il y a une minute se relit ; si le serveur tarde, on garde le prix que l'on a. */
/** Le bouton qui ouvre ses suivis, sur l'écran des marchés. */
export const mesSuivis = (ctx) => ['Voir mes suivis', () => { filtrer('suivis'); ctx.aller('marches'); }];
export const lirePrixDe = async (l) => {
  const vieux = reel.oui ? l.filter((a) => a.prix === null || !a.lu || Date.now() - a.lu > 6e4) : [], sans = vieux.filter((a) => a.prix === null); if (!vieux.length) return;
  const lire = lirePrix(vieux.map((a) => a.id), 6000).catch(() => {}); await (sans.length ? lire : Promise.race([lire, new Promise((f) => setTimeout(f, 3000))]));
  await Promise.all(sans.filter((a) => a.prix === null).map((a) => lireBougies([[a.id, 'a']]).then(() => lireActif(a.id)).catch(() => {})));
};
/** Leur dernière année de bougies, s'il en manque : sans elle, ni jour ordinaire, ni plus haut. */
// les dix ans, quand la réponse remonte loin : un an déjà là ne suffit pas, et l'on se croirait au bout de ce que l'on connaît
// celles qui s'arrêtent à la veille, juste après une ouverture, se redemandent aussi (depassee) ; lireBougies sait si c'est trop tôt
export const lireDix = (l) => { const m = l.filter((a) => manque(a.id, 'j') || depassee(a.id, 'j')); return m.length ? lireBougies(m.map((a) => [a.id, 'j'])).catch(() => {}) : null; };
export const lireAn = (l) => { const m = l.filter((a) => manque(a.id, 'a') || depassee(a.id, 'j') || depassee(a.id, 'a')); return m.length ? lireBougies(m.map((a) => [a.id, depassee(a.id, 'j') ? 'j' : 'a'])).catch(() => {}) : null; };

/* ---------- des phrases vraies ---------- */
/** « aujourd'hui », « jeudi » : le jour de sa dernière séance. Sans date reçue, on ne dit pas « aujourd'hui » : la Bourse est peut-être fermée. */
export const quandDit = (a) => (reel.oui && !a.jour ? 'à son dernier prix' : duJourMeme(a) ? 'aujourd’hui' : nomDuJour(a));
const deN = (a) => chez(a), abs = (v) => varDe(Math.abs(v)).replace(/^\+/, '');
/** « gagne 1,20 % aujourd'hui », « a perdu 0,40 % vendredi » */
export const mouvement = (a) => { if (a.v === null || a.v === undefined) return ''; const la = duJourMeme(a), v = +a.v.toFixed(2); if (!v) return `n’a pas bougé ${quandDit(a)}`; return `${la ? (v < 0 ? 'perd' : 'gagne') : v < 0 ? 'a perdu' : 'a gagné'} ${abs(v)} ${quandDit(a)}`; };
const exemple = () => (reel.oui ? '' : ', en prix d’exemple'), vaut = (a) => (a.prix === null ? `Le prix ${deN(a)} n’arrive pas en ce moment.` : a.ancien ? `${sujet(a)} : ${prixDe(a)}, à sa dernière clôture connue.` : `${sujet(a)}${face(a)} vaut ${prixDe(a)}${exemple()}. ${a.v === null ? '' : `Son prix ${mouvement(a)}.`}`);
const lignesDe = (c, id) => c.positions.filter((p) => p.id === id), court = (p) => enBaisse(sensDe(p)), maj = (t) => t[0].toUpperCase() + t.slice(1);
/** La ligne dont on parle en nommant un actif : l'achat, sinon la vente à découvert. */
const tenue = (c, a, sens) => (sens === 'SHORT' ? null : position(c, a.id)) || laLigne(c, a.id, 'SHORT'), nomDe = (p) => `${actif(p.id).n}${court(p) ? ', à découvert' : ''}`;
/** La somme demandée, en euros ; 0 : aucune, ou l'on ne sait pas la compter. */
const enSomme = (a, s) => { const v = !s ? 0 : s.euros || (s.dollars ? s.dollars / (TAUX.USD || 0) : ['action', 'fonds', 'crypto'].includes(a.classe) ? s.titres * (enEuros(a) || 0) : 0); return v > 0 && v < 1e7 ? Math.round(v * 100) / 100 : 0; };
const sienne = (c, a) => [false, true].map((bas0) => { const l = lignesDe(c, a.id).filter((p) => court(p) === bas0); if (!l.length) return ''; const v = l.reduce((s, p) => s + (bas0 ? p.mise : valeur(p)), 0), g = l.reduce((s, p) => s + gain(p), 0); return ` ${bas0 ? `Vous misez sur sa baisse : ${euros(v)} engagés` : `Vous en avez pour ${euros(v)}`}${a.prix === null ? '' : bas0 ? `, ${signe(g)} depuis l’entrée` : `, soit ${signe(g)} depuis l’achat`}.`; }).join('');
/** Ce qui referme une ligne sans que l'on touche à rien : son stop, son objectif, son heure. */
function seule(p, a, nom = 'Votre ligne') {
  const d = court(p), verbe = d ? 'referme' : 'vend', partie = p.miseFin < p.mise - .005, tard = p.fin > Date.now() ? `au plus tard ${aQuand(p.fin)}` : '', prix = [p.stop && `${d ? 'monte' : 'descend'} à ${prixDe(a, p.stop)}`, p.but && `${d ? 'descend' : 'monte'} à ${prixDe(a, p.but)}`].filter(Boolean).map((x, i) => `${i ? 's’il' : 'si le prix'} ${x}`);
  const quand = [enListe(prix, 'ou'), !partie && tard].filter(Boolean).join(', et '), qui = quand ? 'Elle' : nom, sans = p.stop ? '' : d ? `${qui} n’a pas de stop : à ${prixDe(a, p.liquidation)}, tout se referme et la mise est perdue.` : tard && !partie ? '' : `${qui} n’a pas de stop : rien n’arrête la perte.`;
  return `${quand ? ` ${nom} se ${verbe} toute seule ${quand}.` : ''}${partie && tard ? ` Dont ${euros(p.miseFin)} ${tard}.` : ''}${sans && ` ${sans}`}`;
}
const AVANCEE = (a) => ({ dit: `Cette ligne ${sur(a)} est un ordre avancé : elle se règle sur sa propre page.`, liens: [['Ouvrir les ordres avancés', '/trading']] });

/* ---------- les cartes et les tableaux ---------- */
const carte = (a) => `<div class="n-carte">${jeton(a)}<span class="n-qui"><b>${esc(a.n)}</b><small>${esc(a.ou || '')}</small></span>${mini(a, 84, 32)}<span class="n-prix"><b${a.prix === null ? ` data-px="${a.id}"` : ''}>${prixDe(a)}</b><small class="signee ${teint(a.v || 0)}"${a.v === null ? ` data-vr="${a.id}"` : ''}>${varDe(a.v)}</small></span></div>`; // le prix de la réponse, tel que la phrase le dit : il ne bouge plus ensuite
const RIEN = '<span aria-label="pas de chiffre">·</span>', ou = (v, f) => (v === null || v === undefined || Number.isNaN(v) ? RIEN : f(v)), col = (v, d = 1) => ou(v, (x) => `<span class="${teint(x)}">${pct(x, d)}</span>`);
const MES = [['rsi', 'RSI 14', (m) => ou(m.rsi, (v) => nb(v, 0))], ['atr', 'ATR 14', (m) => ou(m.atr, (v) => `${nb(v, 1)}\u202f%`)], ['m50', 'Écart MM50', (m) => ou(m.m50, (v) => pct(v, 1))], ['m200', 'Écart MM200', (m) => ou(m.m200, (v) => pct(v, 1))], ['p5', '5 jours', (m) => col(m.p5)], ['p21', '1 mois', (m) => col(m.p21)], ['an', '1 an', (m) => col(m.an)], ['vol', 'Volume relatif', (m) => ou(m.vol !== null && m.vol < .05 ? null : m.vol, (v) => `× ${nb(v, 1)}`)]];
const mes = (a) => { try { return mesures(a.id); } catch { return null; } };
// « apple cette semaine », « apple hier » : ce que son prix a fait sur cette durée-là
const DUREES = { s: ['p5', 'En une semaine'], m: ['p21', 'En un mois'], t: ['p63', 'En trois mois'], a: ['an', 'En un an'] }, varie = (v, avait) => (Math.abs(v) < .005 ? `${avait ? 'n’avait' : 'n’a'} pas bougé` : `${avait ? 'avait' : 'a'} ${v < 0 ? 'perdu' : 'gagné'} ${abs(v)}`);
function depuisLa(a, d) {
  if (!d) return ''; if (d !== 'hier') { const [cle, dit] = DUREES[d], v = mes(a)?.[cle]; return v === null || v === undefined ? ' Je n’ai pas assez de jours de prix pour remonter plus loin.' : ` ${dit}, il ${varie(v)}.`; }
  try { const S = bougies(a.id), auj = quantieme(Date.now()), jour = (i) => Math.round(S.t[i] / 864e5), i = !reel.oui || jour(S.n - 1) >= auj ? S.n - 2 : S.n - 1, veille = !reel.oui || jour(i) === auj - 1, qui = !reel.oui ? 'La veille' : veille ? 'Hier' : maj(nomDuJour({ jour: S.t[i] })); return `${veille ? '' : ' Hier, pas de séance.'}${i === S.n - 1 && !veille ? '' : ` ${qui}, il ${varie((S.c[i] / S.c[i - 1] - 1) * 100, true)}.`}`; } catch { return ''; } // le jour de la dernière séance est déjà dans la phrase d'avant
}
/** La fiche de chiffres de qui trade déjà : tout sur une vue, puis le graphique et les gestes. */
function fiche(d, a, ctx) {
  const m = mes(a), L = lignesDe(ctx.c, a.id).filter(dIci), p = tenue(ctx.c, a); d.classList.add('pu-fiche');
  poser(d, `<div class="pu-tete">${jeton(a)}<p><b>${esc(a.n)}</b><small>${esc(codeDit(a.id))}${a.place || a.ou ? `, ${esc(a.place || a.ou)}` : ''}</small></p><p class="pu-cours"><b data-px="${a.id}">${prixDe(a)}</b><small class="signee ${teint(a.v || 0)}" data-vr="${a.id}">${varDe(a.v)}</small>${a.v === null || duJourMeme(a) ? '' : ` <small class="pu-jour">${nomDuJour(a)}</small>`}</p></div>${m ? `<dl class="pu-mes">${MES.map(([, t, f]) => `<div><dt>${t}</dt><dd>${f(m)}</dd></div>`).join('')}</dl>` : ''}${L.map((x) => `<p class="pu-ligne">${court(x) ? 'À découvert' : 'En position'} : ${euros(valeur(x))}, <span class="${teint(gain(x))}">${signe(gain(x))}</span>, ${court(x) ? 'vendu à' : 'revient'} ${prixDe(a, x.px)}, ${x.stop ? `stop ${prixDe(a, x.stop)}` : '<b>sans stop</b>'}${x.but ? `, objectif ${prixDe(a, x.but)}` : ''}.</p>`).join('')}<div class="pu-pk"></div>`);
  try { deplier($('.pu-pk', d), a, ctx, p); } catch { $('.pu-pk', d).remove(); }
}
const rangs = (c, l) => `<ul class="n-rangs">${l.join('')}</ul>`, rangLigne = (c) => (p) => { const a = actif(p.id); return `<li><button type="button" data-vers="actif/${a.id}">${jeton(a)}<span><b>${esc(a.n)}</b><small>${court(p) ? 'à la baisse, ' : ''}${p.fin ? finCourte(p) : p.stop ? `stop à ${prixDe(a, p.stop)}` : p.but ? `objectif à ${prixDe(a, p.but)}` : epure(c) && !court(p) ? 'rien ne le vend tout seul' : 'sans stop'}</small></span><span class="n-prix"><b>${euros(valeur(p))}</b><small class="signee ${teint(gain(p))}">${a.prix === null ? 'prix attendu' : signe(gain(p))}</small></span></button></li>`; };
const rangAlerte = (x, i) => { const a = actif(x.id); return `<li class="n-al">${jeton(a)}<span><b>${esc(a.n)}</b><small>${x.sens === 'sous' ? 'passe sous' : 'dépasse'} ${prixVoulu(a, x.px)}</small></span><button type="button" class="n-oter" data-n-oter="${i}" aria-label="Retirer l’alerte sur ${esc(a.n)}">${icone('croix')}</button></li>`; };

/* ---------- les gestes ---------- */
// une fois fait, un geste se défait d'un toucher, et le bouton dit que c'est défait
const defaire = (f, fini) => ['Annuler', async (b) => { b.disabled = true; const r = await f(); const p = document.createElement('p'); p.className = 'n-fait'; p.setAttribute('role', 'status'); p.textContent = r === false ? 'Impossible de revenir en arrière. Regardez sur votre accueil.' : fini; b.replaceWith(p); }];
const USAGE = { alerte: 'Un actif, puis un prix : alerte or 3500, ou alerte btc -5 %.', stop: 'Un actif, puis un prix : stop or 3400. « stop or aucun » le retire.', but: 'Un actif, puis un prix : objectif or 4000. « objectif or aucun » le retire.', comparer: 'Deux à quatre actifs : comparer nvda amd.' };

// « 500 € de bitcoin » : la part se compte sur ce que la ligne vaut maintenant ; plus que la ligne, c'est toute la ligne
const dite = (p, part) => { const g = part?.euros ? part.euros / valeur(p) : 0, d = !part?.euros ? part : g > 0 && g < .995 ? [g, euros(part.euros), `${euros(part.euros)} vendus`] : null; return d?.[2] && court(p) ? [d[0], d[1], d[2].replace('vendu', 'racheté')] : d; };

/* ---------- une alerte ---------- */
const plafond = (c) => c.limites?.alertes || 30;
/** Pourquoi une alerte ne peut pas se poser à ce prix ; '' si elle le peut. k : le sens demandé (-1, 1), 0 s'il se déduit du prix. sauf : l'alerte que l'on est en train de changer. */
export function refus(c, a, px, k = 0, sauf = null) {
  const s = (k || (px < a.prix ? -1 : 1)) < 0 ? 'sous' : 'sur', ici = `${bas(a)} est à ${prixDe(a)}${exemple()}`;
  if (px === a.prix && !k) return 'C’est le prix du moment. Choisissez-en un autre.';
  if (s === 'sous' ? px >= a.prix : px <= a.prix) return `C’est déjà fait : ${ici}. Choisissez un prix ${s === 'sous' ? 'plus bas' : 'plus haut'}.`;
  if (px > a.prix * 5 || px < a.prix / 5) return `${prixDe(a, px)}, c’est très loin : ${ici}. Vérifiez le prix, ou choisissez-le ici.`;
  if (c.alertes.some((y) => y !== sauf && y.id === a.id && y.sens === s && Math.abs(y.px / px - 1) < 1e-6)) return 'Celle-ci est déjà posée.';
  return !sauf && c.alertes.length >= plafond(c) ? `Vous avez déjà ${c.alertes.length} alertes, c’est le maximum. Retirez-en une, et je pose celle-ci.` : '';
}
/** L'alerte entre dans le compte, en tête de liste ou à la place d'une autre. L'accueil lui garde un bloc. */
export function inscrire(ctx, a, px, sens, i = 0) {
  const c = ctx.c, y = { id: a.id, px, sens }; c.alertes.splice(i, 0, y); avecAlertes(c); ctx.garder(); ctx.racine?.dispatchEvent(new CustomEvent('alertes')); return y;
}

/** « Me prévenir à 140 $ » : l'alerte se pose d'un toucher, et le bouton dit que c'est fait. */
const prevenirA = (ctx, a, px, s) => [`Me prévenir à ${prixVoulu(a, px)}`, (b) => {
  const non = refus(ctx.c, a, px, s === 'sous' ? -1 : 1); if (!non) inscrire(ctx, a, px, s); const p = document.createElement('p'); p.className = 'n-fait'; p.setAttribute('role', 'status');
  p.textContent = typo(non || `C’est noté : je vous préviens quand ${bas(a)} ${s === 'sous' ? 'passe sous' : 'dépasse'} ${prixVoulu(a, px)}.${ctx.c.vrai ? '' : ' Dans cette visite, rien ne part vraiment.'}`); b.replaceWith(p);
}];

/** L'ordre demandé, prêt : la fiche ouverte avec sa somme, ou de quoi la choisir. dejaDit : la phrase d'avant a nommé l'actif et dit dans quel sens on mise. stop, but : les sorties écrites avec l'ordre. */
async function preparerOrdre(ctx, { actifs: [a], somme, sens = 'LONG', dejaDit = false, stop, but }) {
  const dec = enBaisse(sens), lien = `#/actif/${a.id}/ordre${dec ? '/baisse' : ''}`;
  await lirePrixDe([a]); if (a.prix === null || a.ancien) return { dit: `Le prix ${deN(a)} n’arrive pas : impossible ${dec ? 'de passer un ordre' : 'd’acheter'} pour l’instant.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
  const dort = prixDort(a, brut(ctx.c)), m = enSomme(a, somme), dite = m && `${nb(m, m % 1 ? 2 : 0)}\u00a0€${somme.titres ? `, soit ${String(+somme.titres.toFixed(6)).replace('.', ',')} ${a.classe === 'crypto' ? symboleDe(a.id).split('-')[0] : somme.titres > 1 ? 'titres' : 'titre'}` : ''}`;
  // la somme demandée ne passe pas : on le dit tout de suite, sans ouvrir une fiche qui refuserait
  const non = m > maximum(ctx.c, a, sens) + .005 ? `Il vous reste ${euros(ctx.c.especes)}${brut(ctx.c) ? '' : ' fictifs'} : pas assez pour ${dite}.` : m && m < MINIMUM ? `Un ${dec ? 'ordre' : 'achat'} commence à ${MINIMUM}\u00a0€.` : ''; if (non) return { dit: non, liens: [['Choisir la somme', lien]] };
  // « stop 3 % », « objectif 160 » : gardés s'ils sont du bon côté du prix, sinon on dit pourquoi
  const voulu = {}, tort = []; for (const [k, x] of [['stop', stop], ['but', but]]) { if (!x) continue; const cote = vers(sens) * (k === 'stop' ? -1 : 1), v = enPrix(a, x, cote); if (cote * (v - a.prix) > 0) voulu[k] = v; else tort.push(`${k === 'stop' ? 'Le stop' : 'L’objectif'} se place ${cote < 0 ? 'sous' : 'au-dessus du'} prix du moment : je n’ai pas gardé ${prixVoulu(a, v)}.`.replace('sous prix', 'sous le prix')); }
  const avec = [voulu.stop && `stop à ${prixVoulu(a, voulu.stop)}`, voulu.but && `objectif à ${prixVoulu(a, voulu.but)}`].filter(Boolean).join(brut(ctx.c) ? ', ' : ' et un '), non2 = tort.length ? ` ${tort.join(' ')}` : '';
  if (brut(ctx.c)) { // le même ordre que sur la page de l'actif. Ses bougies d'abord : le stop se propose en ATR
    let ouvrir; try { [{ ouvrirOrdre: ouvrir }] = await Promise.all([import('./pro.js'), ctx.c.vrai && lireBougies([[a.id, 'j']]).catch(() => {})]); } catch { return { dit: 'L’ordre ne s’ouvre pas d’ici. Passez par sa page.', liens: [[`Voir ${bas(a)}`, lien]] }; }
    ouvrir(ctx, a, m, sens, null, voulu); return { dit: `${dec ? 'Vente à découvert' : 'Ordre'} ${sur(a)}, à ${prixDe(a)}${m ? ` : ${dite}` : ''}${avec && `${m ? ', ' : ' : '}${avec}`}.${non2}${dort && ` ${dort}`}`, liens: [['Rouvrir l’ordre', () => ouvrir(ctx, a, m, sens, null, voulu)]] };
  }
  if (m) { // la somme est dite : la fiche s'ouvre avec elle. Sans ses bougies, elle ne saurait pas où placer le stop
    if (ctx.c.vrai && !recue(a.id, 'j')) await lireBougies([[a.id, 'j']]).catch(() => {});
    if (!ctx.c.vrai || recue(a.id, 'j')) { ouvrirTicket(ctx, a, m, sens, null, voulu); return { dit: `${dec ? `La vente à découvert est prête : ${dite}${avec && `, avec un ${avec}`}. Vous gagnez si le prix baisse, vous perdez s’il monte.` : `L’achat est prêt : ${dite}${avec && `, avec un ${avec}`}.`}${non2}${dejaDit ? '' : ` ${sujet(a)} vaut ${prixDe(a)}${exemple()}.`}${dort && ` ${dort}`} Rien ne part avant que vous validiez, avec votre argent fictif.`, liens: [[dec ? 'La rouvrir' : 'Le rouvrir', () => ouvrirTicket(ctx, a, m, sens, null, voulu)]] }; }
  }
  return { dit: `${dejaDit ? 'Il' : sujet(a)} vaut ${prixDe(a)}${exemple()}.${dort && ` ${dort}`} ${dec ? `${dejaDit ? 'C’est une vente à découvert' : 'Vendre à découvert, c’est miser sur la baisse'} : vous gagnez si le prix descend, vous perdez s’il monte. Vous choisissez la somme, puis le stop, cette fois au-dessus du prix.` : 'Vous choisissez la somme, puis le stop, le prix où l’on sort si l’on s’est trompé.'} C’est vous qui validez, avec votre argent fictif.`, liens: [['Choisir la somme', lien], [`Voir ${bas(a)} d’abord`, `#/actif/${a.id}`]] };
}

const FAIRE = {
  async montrer(ctx, { actifs: [a], depuis, envers }) {
    const c = ctx.c; await lirePrixDe([a]); if (!epure(c) || depuis) await lireAn([a]); const p = lignesDe(c, a.id).find(dIci) || lignesDe(c, a.id)[0], m = epure(c) ? null : mes(a); if (a.prix === null) return { dit: `Le prix ${deN(a)} n’arrive pas en ce moment. Réessayez dans un instant.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    if (brut(c)) return { dit: `${a.n} : ${prixDe(a)}${a.v === null ? '' : `, ${varDe(a.v)}`}.${depuisLa(a, depuis)}`, nu: !depuis, liens: [], apres: (d) => fiche(d, a, ctx) };
    const plus = m && m.rsi !== null ? ` RSI à ${nb(m.rsi, 0)}${m.m50 === null ? '' : Math.abs(m.m50) < .05 ? ', juste sur sa moyenne de 50 jours' : `, ${nb(Math.abs(m.m50), 1)} % ${m.m50 < 0 ? 'sous' : 'au-dessus de'} sa moyenne de 50 jours`}${!a.prix ? '' : a.prix / m.haut > .9995 ? ', à son plus haut d’un an' : `, ${nb((1 - a.prix / m.haut) * 100, 1)} % sous son plus haut d’un an`}.` : '';
    return { dit: `${vaut(a)}${envers ? ` Quand ce prix monte, ${envers.nom} baisse.` : ''}${depuisLa(a, depuis)}${plus}${sienne(c, a)}`, apres: (d) => { poser(d, carte(a)); ctx.surveiller?.(); }, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`], p ? [refermer(sensDe(p)), () => vendreActif(ctx, a.id, null, dIci(p) ? sensDe(p) : null)] : envers ? null : ['Acheter, en fictif', `#/actif/${a.id}/ordre`], ['Me prévenir d’un prix', () => poserAlerte(ctx, a.id)]].filter(Boolean) }; // « le yen » : un achat ici miserait contre lui
  },
  async comparer(ctx, { actifs, lequel, envers }) {
    const c = ctx.c; await lirePrixDe(actifs); await lireAn(actifs); if (actifs.every((a) => a.prix === null)) return { dit: 'Leurs prix n’arrivent pas en ce moment. Réessayez dans un instant.', liens: [] };
    await Promise.race([lireScores(actifs.map((a) => a.id)), attendre(4000)]); let V; try { V = await import('./comparer.js'); } catch { return { dit: 'La comparaison ne s’ouvre pas d’ici. Rechargez la page, ou passez par la leur.', liens: actifs.slice(0, 3).map((a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`]) }; }
    return { dit: `${envers ? `${direEnvers(envers)} ` : ''}${V.enPhrases(actifs, c, lequel)}`, apres: (d) => V.dessiner(d, actifs, c), liens: [] };
  },
  async positions(ctx) {
    const c = ctx.c, L = c.positions; if (!L.length) return { dit: brut(c) ? `Aucune position. ${euros(c.especes)} disponibles.` : `Vous n’avez rien en ce moment : vos ${euros(c.especes)} fictifs sont disponibles.`, liens: [['Choisir quoi acheter', '#/accueil/acheter']] };
    await lirePrixDe(L.map((p) => actif(p.id))); if (brut(c)) return { dit: `${L.length} position${L.length > 1 ? 's' : ''}, ${signe(L.reduce((s, p) => s + gain(p), 0))}.`, nu: true, liens: [], apres: (d) => { poser(d, POSTES.actifs.html(c)); POSTES.actifs.monter(d, ctx); } };
    const g = L.reduce((s, p) => s + gain(p), 0), sans = L.filter((p) => !p.stop && dIci(p)), deux = L.some(court); return { dit: `${deux ? `${L.length > 1 ? `Vos ${L.length} positions valent` : 'Votre position vaut'} ${euros(total(c) - c.especes)}` : `Vous avez placé ${euros(total(c) - c.especes)} sur ${L.length > 1 ? `${L.length} actifs` : 'un actif'}`}, et il vous reste ${euros(c.especes)}. En tout, ${Math.abs(g) < .005 ? 'vous en êtes au même point qu’au départ' : `${signe(g)} depuis ${deux ? (L.length > 1 ? 'leur ouverture' : 'son ouverture') : 'vos achats'}`}.${sans.length && L.length > 1 ? ` ${sans.length > 1 ? `${sans.length} lignes n’ont` : `${sujet(actif(sans[0].id))} n’a`} pas de stop.` : ''}`, apres: (d) => poser(d, rangs(c, L.map(rangLigne(c)))), liens: [['Voir sur mon accueil', '#/accueil/actifs']], questions: sans.length ? [`Mettre un stop ${sur(actif(sans[0].id))}`] : [] };
  },
  /** « ma position sur Apple » : ce que l'on y a, ou que l'on n'y a rien. */
  async ligne(ctx, { actifs: [a], envers }) {
    const c = ctx.c, sec = brut(c), L = lignesDe(c, a.id), ici = L.filter(dIci).sort((x, y) => court(x) - court(y)), deux = ici.length > 1, voir = [`Voir ${bas(a)}`, `#/actif/${a.id}`]; await lirePrixDe([a]); // deux : un achat et une vente à découvert du même actif
    if (!L.length) { const f = (c.fermees || []).find((x) => x.id === a.id && Math.abs(x.gain) >= .005); const la = `${sur(a)}${envers ? face(a) : ''}`; return { dit: `${sec ? `Pas de position ${la}.` : `Votre compte fictif n’a rien ${la} en ce moment.`}${f ? sec ? ` Dernière fermée : ${signe(f.gain)}.` : ` La dernière fois, vous y avez ${f.gain < 0 ? 'perdu' : 'gagné'} ${euros(Math.abs(f.gain))}.` : ''}`, liens: envers ? [voir] : [voir, ['Acheter, en fictif', `#/actif/${a.id}/ordre`]] }; }
    if (!ici.length) return AVANCEE(a);
    const p = ici[0], sens = sensDe(p), liens = deux ? [voir, ...ici.map((x) => [court(x) ? 'Refermer la baisse' : `Vendre ${bas(a)}`, () => vendreActif(ctx, a.id, null, sensDe(x))])] : [voir, [refermer(sens), () => vendreActif(ctx, a.id, null, sens)], ['Stop et objectif', () => changerSorties(ctx, a.id, sens)]], res = (x) => (a.prix === null ? 'prix attendu' : signe(gain(x))), part = (x) => (a.prix === null || !x.mise ? '' : pct(gain(x) / x.mise * 100, 1));
    if (sec) return { dit: ici.map((x) => `${nomDe(x)} : ${euros(valeur(x))}, ${res(x)}${part(x) && ` (${part(x)})`}. ${court(x) ? 'Vendu à' : 'Revient'} ${prixDe(a, x.px)}, ${x.stop ? `stop ${prixDe(a, x.stop)}` : 'sans stop'}${x.but ? `, objectif ${prixDe(a, x.but)}` : ''}${x.fin ? `, ${x.miseFin < x.mise - .005 ? `${euros(x.miseFin)} ` : ''}${finCourte(x)}` : ''}.`).join(' '), liens };
    const dite = (x) => (court(x) ? `Vous avez engagé ${euros(x.mise)} sur la baisse ${deN(a)} : ${a.prix === null ? 'son prix n’arrive pas en ce moment' : `vous en êtes à ${res(x)}`}.` : `Vous avez placé ${euros(x.mise)} ${sur(a)}${epure(c) ? '' : `, à ${prixDe(a, x.px)}`}${a.prix === null ? '. Son prix n’arrive pas en ce moment' : ` : cela vaut ${euros(valeur(x))}, soit ${res(x)}${epure(c) ? '' : ` (${part(x)})`}`}.`) + seule(x, a, deux ? 'Cette ligne' : undefined);
    return { dit: `${envers ? `${direEnvers(envers)} ` : ''}${ici.map(dite).join(' ')}`, apres: (d) => poser(d, rangs(c, ici.map(rangLigne(c)))), liens };
  },
  async alertes(ctx) {
    const c = ctx.c; if (!c.alertes.length) return { dit: brut(c) ? 'Aucune alerte.' : 'Vous n’en avez pas encore. Choisissez un actif, puis un prix : je vous préviens, même site fermé.', liens: [['Poser une alerte', '#/accueil/alerte']] }; const n = c.alertes.length; await lirePrixDe(c.alertes.map((x) => actif(x.id)));
    if (brut(c)) return { dit: `${n} alerte${n > 1 ? 's' : ''}.`, nu: true, liens: [], apres: (d) => { poser(d, POSTES.alertes.html(c)); POSTES.alertes.monter(d, ctx); } };
    return { dit: n > 1 ? `Vous en avez ${n}. Je vérifie ces prix toutes les trois minutes.` : 'Vous en avez une. Je vérifie ce prix toutes les trois minutes.', liens: [['En poser une autre', '#/accueil/alerte'], ['Voir sur mon accueil', '#/accueil/alertes']], apres: (d) => { const refaire = () => poser(d, c.alertes.length ? rangs(c, c.alertes.map(rangAlerte)) : '<p class="n-fait">Plus aucune alerte.</p>'); refaire(); d.addEventListener('click', (e) => { const b = e.target.closest('[data-n-oter]'); if (!b) return; e.stopPropagation(); c.alertes.splice(+b.dataset.nOter, 1); ctx.garder(); refaire(); ($('button', d) || d.closest('.fil'))?.focus({ preventScroll: true }); ctx.annoncer?.('Alerte retirée.'); }); } };
  },
  suivis: async (ctx) => { const c = ctx.c; await lirePrixDe(c.suivis.map(actif).filter(Boolean)); return { dit: `${c.suivis.length} suivi${c.suivis.length > 1 ? 's' : ''}.`, nu: true, liens: [], apres: (d) => { poser(d, POSTES.veille.html(c)); POSTES.veille.monter(d, ctx); } }; },
  async alerte(ctx, { actifs: [a], x, sens }) {
    const c = ctx.c; await lirePrixDe([a]); if (a.prix === null) return { dit: `Le prix ${deN(a)} n’arrive pas : je ne peux pas poser d’alerte dessus. Réessayez dans un instant.`, liens: [] };
    if (c.vrai) await lireAn([a]); const V = await import('./alerte-carte.js').catch(() => null), CHOISIR = ['Choisir le prix', () => poserAlerte(ctx, a.id)], MIENNES = ['Voir mes alertes', '#/accueil/alertes'];
    if (!x) return V ? { dit: V.demander(c, a), apres: (d) => V.choisir(d, ctx, a), liens: [] } : { dit: `À quel prix ? ${sujet(a)} vaut ${prixDe(a)}${exemple()}. Écrivez-le-moi, ou choisissez-le.`, liens: [CHOISIR] };
    const px = enPrix(a, x, sens), k = sens || (px < a.prix ? -1 : 1), s = k < 0 ? 'sous' : 'sur', deja = c.alertes.find((y) => y.id === a.id && y.sens === s && Math.abs(y.px / px - 1) < 1e-6);
    if (deja) return { dit: `Elle est déjà posée : je vous préviens quand ${bas(a)} ${s === 'sous' ? 'passe sous' : 'dépasse'} ${prixDe(a, px)}.`, ...(V ? { apres: (d) => V.montrer(d, ctx, a, deja), liens: [] } : { liens: [MIENNES] }) };
    const non = refus(c, a, px, k); if (non) return { dit: non, liens: [c.alertes.length >= plafond(c) ? MIENNES : CHOISIR] };
    const y = inscrire(ctx, a, px, s); if (V) return { dit: V.annoncer(c, a, y), humeur: 'joie', apres: (d) => V.montrer(d, ctx, a, y), liens: [] };
    return { dit: `C’est noté. Je vous préviens quand ${bas(a)} ${s === 'sous' ? 'passe sous' : 'dépasse'} ${prixDe(a, px)}${c.vrai ? '' : '. Dans cette visite, rien ne part vraiment'}.`, humeur: 'joie', liens: [defaire(() => { const i = c.alertes.indexOf(y); if (i >= 0) { c.alertes.splice(i, 1); ctx.garder(); } }, 'Alerte retirée.'), MIENNES] };
  },
  /** « acheter LVMH si ça descend à 350 », « vends Apple à 420 » : aucun ordre n'attend un prix sur le site. Une alerte guette à sa place ; et pour une ligne que l'on tient, c'est son objectif, ou son stop. */
  async attendre(ctx, { actifs: [a], x, nu, casse, sens, somme, siSomme, vend, cote = 'LONG' }) {
    const c = ctx.c, sec = brut(c), dec = enBaisse(cote); await lirePrixDe([a]); if (a.prix === null) return { dit: `Le prix ${deN(a)} n’arrive pas en ce moment. Réessayez dans un instant.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    if (!vend && nu && !(x.v > a.prix / 3 && x.v < a.prix * 3)) return preparerOrdre(ctx, { actifs: [a], somme: siSomme, sens: cote }); // « acheter du bitcoin à 100 € » : cent euros, pas un prix
    const px = enPrix(a, x, sens || (vend ? 1 : -1)), la = prixVoulu(a, px);
    if (vend) { const p = tenue(c, a); return !p || Math.abs(px / a.prix - 1) < .003 ? FAIRE.vendre(ctx, { actifs: [a] }) : FAIRE.sorties(ctx, { actifs: [a], x: { v: px }, quoi: (px > a.prix) === !court(p) ? 'but' : 'stop' }); }
    const k = sens || (casse ? (dec ? -1 : 1) : px < a.prix ? -1 : 1), s = k < 0 ? 'sous' : 'sur', deja = k < 0 ? px >= a.prix : px <= a.prix, lien = `#/actif/${a.id}/ordre${dec ? '/baisse' : ''}`, quoi = dec ? 'une vente à découvert' : 'un achat', e = enSomme(a, somme) * (a.prix ? px / a.prix : 1);
    const dits = somme?.titres && e ? ` ${nb(somme.titres, somme.titres % 1 ? 2 : 0)} ${a.classe === 'crypto' ? symboleDe(a.id).split('-')[0] : somme.titres > 1 ? 'titres' : 'titre'} à ce prix-là, c’est environ ${euros(Math.round(e))}.` : '';
    if (deja) return { dit: sec ? `Déjà ${k < 0 ? 'sous' : 'au-dessus de'} ${la} : ${a.n} est à ${prixDe(a)}. Un ordre part au prix du moment.` : `C’est déjà fait : ${bas(a)} est à ${prixDe(a)}${exemple()}, ${k < 0 ? 'sous' : 'au-dessus de'} ${la}. Ici, ${quoi} passe tout de suite, au prix du moment. C’est vous qui validez.`, liens: [['Préparer l’ordre', lien], [`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    const non = refus(c, a, px, k), voir = [`Voir ${bas(a)}`, `#/actif/${a.id}`]; if (non) return { dit: `${sec ? 'Pas d’ordre en attente ici, une alerte à la place.' : 'Ici, aucun ordre n’attend un prix. Une alerte peut guetter à sa place.'} ${non}`, liens: [['Mes alertes', '#/accueil/alertes'], voir] };
    return { dit: sec ? `Pas d’ordre en attente ici. ${a.n} : ${prixDe(a)}. Une alerte à ${la} (${pct((px / a.prix - 1) * 100, 1)}) vous prévient.${dits}` : epure(c) ? `Ici, ${quoi} passe tout de suite : aucun ordre n’attend un prix. Mais je peux guetter pour vous. ${sujet(a)} est à ${prixDe(a)}${exemple()} : je vous préviens s’il ${k < 0 ? 'descend' : 'monte'} à ${la}, et vous déciderez à ce moment-là.${dits}` : `Le site ne garde pas d’ordre en attente : ${quoi} passe tout de suite, au prix du moment. ${sujet(a)} est à ${prixDe(a)}${exemple()}. Posez une alerte à ${la} : je vous préviens${c.vrai ? ', même site fermé' : ''}, et vous décidez.${dits}`, liens: [prevenirA(ctx, a, px, s), voir] };
  },
  /** « alerte rsi btc 30 », « alerte mm200 lvmh » : une alerte se pose sur un prix. On dit lequel ferait bouger l'indicateur, et ce qu'une règle, elle, sait attendre. */
  async indicateur(ctx, { actifs: [a], de, seuil, sens }) {
    const c = ctx.c, sec = brut(c), mm = /^(?:mm|moyenne)/.test(de) ? +(de.match(/\d+/) || [50])[0] : 0, voir = [`Voir ${bas(a)}`, `#/actif/${a.id}`], regle = (t) => `#/creer/mots/${encodeURIComponent(t)}`, debut = sec ? 'Une alerte se pose sur un prix.' : 'Une alerte se pose sur un prix, pas sur un indicateur.'; await lirePrixDe([a]); if (c.vrai) await lireAn([a]);
    try {
      if ([20, 50, 200].includes(mm) && a.prix !== null) {
        const l = ind.moyenne(a.id, mm, 'j'), v = l[l.length - 1]; if (v > 0) { const e = (v / a.prix - 1) * 100, dite = `La moyenne de ${mm} jours ${deN(a)} est à ${prixDe(a, v)}, ${nb(Math.abs(e), 1)} % ${e > 0 ? 'au-dessus' : 'sous'} ${e > 0 ? 'du' : 'le'} prix.`; return { dit: `${debut} ${dite} ${sec ? 'Elle bouge un peu chaque jour.' : 'Une alerte à ce prix vous prévient quand il la touche. La moyenne, elle, bouge un peu chaque jour : pensez à la revoir.'}`, liens: [prevenirA(ctx, a, enPrix(a, { v }), e < 0 ? 'sous' : 'sur'), voir] }; }
      }
      if (de === 'rsi' && a.prix !== null) {
        const V = await import('./expliquer-dit.js'), n = seuil > 0 && seuil < 100 ? seuil : sens > 0 ? 70 : 30, x = V.lecteur(a, { vrai: c.vrai }), r = V.cas(x, 'rsi')?.v, v = V.prixDuRsi(x, n), monte = n > r, passe = `passe ${monte ? 'au-dessus de' : 'sous'} ${nb(n, 0)}`;
        if (r) return { dit: `${debut} Le RSI ${deN(a)} est à ${nb(r, 0)}${v ? ` : il passerait ${monte ? 'au-dessus de' : 'sous'} ${nb(n, 0)} avec une clôture vers ${prixDe(a, v)}` : ''}.${v ? ' Ce prix change un peu chaque jour.' : ''} ${sec ? 'Une règle, elle, le suit.' : 'Une règle, elle, sait suivre le RSI : je la rejoue sur les prix passés, puis je vous préviens quand ses conditions sont réunies.'}`, liens: [v && prevenirA(ctx, a, enPrix(a, { v }), monte ? 'sur' : 'sous'), [`Règle : RSI ${monte ? 'au-dessus de' : 'sous'} ${nb(n, 0)}`, regle(`J’achète ${a.n} quand le RSI ${passe}`)], voir].filter(Boolean) };
      }
    } catch (e) { if (!(e instanceof SansCours)) throw e; }
    return { dit: `${debut} ${sec ? 'Pour un indicateur : une règle, dans « Créer ma stratégie ».' : 'Pour un indicateur, écrivez une règle : je la rejoue sur les prix passés, puis je vous préviens quand ses conditions sont réunies.'}`, liens: [['Créer ma stratégie', '#/creer'], ['Choisir un prix', () => poserAlerte(ctx, a.id)]] };
  },
  async sorties(ctx, { actifs: [a], x, quoi, oter }) {
    const c = ctx.c, sec = brut(c), nom = quoi === 'stop' ? 'stop' : 'objectif'; if (!a) { const l = c.positions.filter(dIci).slice(0, 3); return l.length ? { dit: l.length > 1 ? 'Sur quelle ligne ?' : `Le voici : vous réglez le stop et l’objectif, ${sur(actif(l[0].id))}.`, liens: l.map((p) => [nomDe(p), () => changerSorties(ctx, p.id, sensDe(p))]) } : { dit: `Vous n’avez rien en ce moment. Le ${nom === 'stop' ? 'stop' : 'prix visé'} se choisit au moment d’acheter.`, liens: [['Choisir quoi acheter', '#/accueil/acheter']] }; }
    const L = [position(c, a.id), laLigne(c, a.id, 'SHORT')].filter(Boolean); if (!L.length) return lignesDe(c, a.id).length ? AVANCEE(a) : { dit: sec ? `Pas de position ${sur(a)}.` : `Vous n’avez rien ${sur(a)} en ce moment. ${quoi === 'stop' ? 'Le stop' : 'L’objectif'} se choisit au moment d’acheter.`, liens: [[`Voir ${bas(a)}`, `#/actif/${a.id}`]] };
    // un achat a son stop sous le prix, une vente à découvert au-dessus : quand l'actif a les deux, le prix écrit dit de laquelle on parle
    await lirePrixDe([a]); const cote = (y) => vers(sensDe(y)) * (quoi === 'stop' ? -1 : 1), prix = (y) => (oter || !x ? null : enPrix(a, x, cote(y))), bon = (y) => { const v = prix(y); return v === null || a.prix === null || cote(y) * (v - a.prix) > 0; };
    const p = L.find(bon) || L[0], v = prix(p), sens = sensDe(p), aBas = cote(p) < 0, fait = motsDe(sens).nord, regler = () => changerSorties(ctx, a.id, sens);
    if (!x && !oter) { regler(); return { dit: sec ? `Stop et objectif, ${bas(a)}${court(p) ? ', à découvert' : ''}.` : `Voici les deux prix où Nord ${fait} pour vous, ${sur(a)}. À vous de les placer.`, liens: [['Les rouvrir', regler]] }; }
    if (!bon(p)) return { dit: `Pas possible : ${court(p) ? 'à découvert, ' : ''}un ${nom} se place ${aBas ? 'sous le' : 'au-dessus du'} prix du moment, ${prixDe(a)}.`, liens: [['Choisir ici', regler]] };
    if (court(p) && quoi === 'stop' && v !== null && v >= p.liquidation) return { dit: `Pas possible : à ${prixDe(a, p.liquidation)}, tout se referme d’office et la mise est perdue. Le stop se place avant.`, liens: [['Choisir ici', regler]] };
    const avant = { stop: p.stop, but: p.but }, r = await sorties(c, a.id, quoi === 'stop' ? v : p.stop, quoi === 'but' ? v : p.but, sens); if (!r.ok) return { dit: r.motif || 'Le changement n’est pas passé. Réessayez.', liens: [['Choisir ici', regler]] }; ctx.garder();
    const g = v === null ? 0 : vendue(p, v, c), retour = defaire(async () => { const q = await sorties(c, a.id, avant.stop, avant.but, sens); ctx.garder(); return q.ok; }, `C’est comme avant${avant[quoi] ? ` : ${nom} à ${prixDe(a, avant[quoi])}` : ''}.`);
    const nu = quoi !== 'stop' ? 'd’objectif : la ligne reste ouverte' : court(p) ? `de stop : à ${prixDe(a, p.liquidation)}, tout se referme et la mise est perdue` : 'de stop : rien n’arrête la perte';
    return { dit: v === null ? `${sec ? '' : 'C’est fait. '}${sujet(a)} n’a plus ${nu}.` : sec ? `${nomDe(p)}, ${nom} à ${prixDe(a, v)} (${pct((v / a.prix - 1) * 100, 1)}). Résultat s’il est touché : ${signe(g)}.` : `C’est fait. Si ${bas(a)} ${aBas ? 'descend' : 'monte'} à ${prixDe(a, v)}, je ${court(p) ? 'rachète' : 'vends'} pour vous. Vous ${g < 0 ? 'perdriez' : 'gagneriez'} alors environ ${euros(Math.abs(g))}.`, humeur: 'joie', liens: [retour] };
  },
  async suivre(ctx, { actifs }) {
    const c = ctx.c, avant = c.suivis, neufs = actifs.filter((x) => !avant.includes(x.id)).slice(0, 6), deja = actifs.filter((x) => avant.includes(x.id)), un = neufs.length === 1, MIENS = mesSuivis(ctx);
    if (!neufs.length) return { dit: `Vous suivez déjà ${enListe(deja.map(bas))}.`, liens: [MIENS] }; c.suivis = [...neufs.map((x) => x.id), ...avant]; ctx.garder();
    return { dit: `${un ? `${sujet(neufs[0])} est` : `${enListe(neufs.map((x) => x.n))} sont`} dans vos suivis.${deja.length ? ` Vous suiviez déjà ${enListe(deja.map(bas))}.` : ''}`, humeur: 'joie', liens: [defaire(() => { c.suivis = c.suivis.filter((x) => !neufs.some((y) => y.id === x)); ctx.garder(); }, un ? 'Retiré de vos suivis.' : 'Retirés de vos suivis.'), un ? [`Voir ${bas(neufs[0])}`, `#/actif/${neufs[0].id}`] : MIENS] };
  },
  lacher: async (ctx, { actifs: [a] }) => { const c = ctx.c; if (!c.suivis.includes(a.id)) return { dit: `${sujet(a)} n’est pas dans vos suivis.`, liens: [] }; c.suivis = c.suivis.filter((x) => x !== a.id); ctx.garder(); return { dit: `${sujet(a)} n’est plus dans vos suivis.`, liens: [defaire(() => { c.suivis = [a.id, ...c.suivis]; ctx.garder(); }, 'Remis dans vos suivis.')] }; },
  // sens SHORT : une vente à découvert. Le même ordre, de l'autre côté du prix
  // « achète du yen » : dans dollar/yen, c'est miser sur la baisse ; « short dollar », dans euro/dollar, c'est acheter. L'ordre se prépare du bon côté, et on le dit
  async acheter(ctx, { envers, ...o }) {
    if (!envers) return preparerOrdre(ctx, o); const a = o.actifs[0], vend = !enBaisse(o.sens || 'LONG'), r = await preparerOrdre(ctx, { ...o, sens: vend ? 'SHORT' : 'LONG', dejaDit: true });
    return { ...r, dit: `${direEnvers(envers)} Miser ${vend ? 'sur' : 'contre'} ${envers.nom}, c’est donc ${vend ? 'miser sur la baisse' : 'miser sur la hausse'} ${deN(a)}. ${r.dit}` };
  },
  // sens SHORT : « rachète », « referme ». Sinon l'achat d'abord ; et s'il n'y a qu'une vente à découvert, c'est elle que l'on referme
  async vendre(ctx, { actifs: [nomme], part, sens, tout, envers }) {
    const c = ctx.c, S = c.positions.filter((p) => dIci(p) && (sens !== 'SHORT' || court(p))), a = nomme || (S.length === 1 ? actif(S[0].id) : null); if (!a) return S.length ? { dit: tout && S.length > 1 ? 'Une ligne à la fois. Laquelle ?' : 'Quelle ligne ?', liens: [...S.slice(0, S.length > 3 ? 2 : 3).map((p) => [nomDe(p), () => vendreActif(ctx, p.id, dite(p, part), sensDe(p))]), ...(S.length > 3 ? [[`Voir mes ${S.length} lignes`, '#/accueil/actifs']] : [])] } : sens === 'SHORT' ? { dit: 'Vous n’avez aucune vente à découvert en cours.', liens: c.positions.length ? [['Voir mes actifs', '#/accueil/actifs']] : [] } : tout && !c.positions.length ? { dit: rienAVendre(c), liens: [['Choisir quoi acheter', '#/accueil/acheter']] } : null;
    const p = tenue(c, a, sens); if (p && envers) return { dit: `${direEnvers(envers)} Votre ligne ${sur(a)} mise sur la ${court(p) ? 'hausse' : 'baisse'} de cette monnaie.`, liens: [[refermer(sensDe(p)), () => vendreActif(ctx, a.id, dite(p, part), sensDe(p))], [`Voir ${bas(a)}`, `#/actif/${a.id}`]] }; if (!p) return lignesDe(c, a.id).some((x) => !dIci(x)) ? AVANCEE(a) : { dit: sens === 'SHORT' ? `Vous n’avez pas de vente à découvert ${sur(a)}.` : `Rien à vendre ${sur(a)}${envers ? face(a) : ''} : vous n’en avez pas.`, liens: c.positions.length ? [['Voir mes actifs', '#/accueil/actifs']] : [] };
    await lirePrixDe([a]); const m = dite(p, part), dort = prixDort(a, brut(c)), ouvrir = () => vendreActif(ctx, a.id, m, sensDe(p)), combien = m && !m[0], ferme = dort && ` ${brut(c) ? '' : `${sujet(a)} vaut ${prixDe(a)}. `}${dort}`; ouvrir();
    if (court(p)) return { dit: `${sens ? `Voici de quoi refermer votre vente à découvert ${sur(a)}` : `${maj(sur(a))}, vous avez une vente à découvert. Voici de quoi la refermer`}${combien ? ', à vous de dire combien' : ''} : rien ne part avant que vous validiez.${ferme}`, liens: [['Rouvrir', ouvrir]] };
    return { dit: `${combien ? 'La vente est prête. Choisissez combien :' : 'La vente est prête :'} rien ne part avant que vous validiez.${ferme}`, liens: [['La rouvrir', ouvrir]] };
  },
  ouvrir: async (ctx, { actifs: [a] }) => { setTimeout(() => ctx.aller(`actif/${a.id}`), 260); return { dit: `J’ouvre ${bas(a)}.`, liens: [] }; },
  usage: async (ctx, { de }) => ({ dit: USAGE[de], liens: [] }),
};
/* ---------- miser sur la baisse, et en sortir ---------- */
// « vends Nvidia à découvert », « short nvda 500 », « je mise 100 € sur la baisse de l'or » : la phrase se relit comme un achat, de l'autre côté. Les mots de la baisse s'enlèvent, l'actif et la somme restent
const BAISSE = /\ba decouvert\b|\bshort(?:e[rz]?)?\b|\b(?:mise|parie|joue|specule)[rz]?\b.*\b(?:sur|a) (?:la|une|sa) baisse\b|\bparie[rz]? contre\b(?! (?:toi|vous|moi|nous|nord|lui|eux)\b)/, PAS_UN_ORDRE = /^(?:pourquoi|comment|quand|c'est quoi|qu'est-ce|a quoi|faut-il|dois-je|je dois|est-ce|explique|qui|et si|si)\b|\b(?:long|squeeze|big short|banque|veut dire|signifie|page|fenetre|onglet|conversation|discussion|menu|site)\b/;
const mots = (l, fin = '(?![\\wÀ-ÿ])') => new RegExp(`(?<![\\wÀ-ÿ])(?:${l})${fin}`, 'gi'), EN_TROP = mots("[àa] d[ée]couvert|(?:à|a|sur) (?:la|une|sa) baisse|vend(?:s|re|ez)?|ventes?|shorte?[rz]?|mise[rz]?|parie[rz]?|joue[rz]?|sp[ée]cule[rz]?|contre|passe[rz]?|prends?|prendre|ouvre|ouvrir|ordre|une?|je|nord|veux|voudrais|aimerais|souhaite|peux|pouvez|vous|tu|on|moi"), J = mots("j'", '');
const SORTIR = /^(?:je (?:veux |voudrais |peux )?|tu peux |peux-tu )?(rachete[rz]?|referme[rz]?|couvre|couvrir|(?:ferme|cloture|solde)[rz]?(?= .*\b(?:decouvert|short|vente)\b))\b/;
/** Un ordre à la baisse, ou de quoi en sortir : { geste, actifs, somme ou part, sens: 'SHORT' }, ou null. « rachète Apple », sans vente à découvert sur Apple, reste un achat. */
function deLaBaisse(c, question) {
  const q = enClair(lire(question)), t = question.replace(/[’ʼ‘`´]/g, "'").replace(/[?!.\s]+$/, ''), sec = brut(c); if (PAS_UN_ORDRE.test(q)) return null;
  const sortie = q.match(SORTIR); if (sortie && /\btoute?s?\b/.test(q)) return entendre('vends tout', sec); if (sortie) { const reste = t.trim().split(/\s+/).slice(sortie[0].split(' ').length).join(' ').replace(mots('(?:ma |la |une )?(?:vente|position|ligne)(?: [àa] d[ée]couvert)?|short'), ' '), o = entendre(`vends ${reste}`, sec), a = o?.actifs?.[0]; return o?.geste === 'vendre' && (/\b(?:decouvert|short)\b/.test(q) || (a ? laLigne(c, a.id, 'SHORT') : c.positions.some(court))) ? { ...o, sens: 'SHORT' } : entendre(`${/^rach/.test(sortie[1]) ? 'achète' : 'vends'} ${reste}`, sec); }
  if (!BAISSE.test(q)) return null; const reste = t.replace(EN_TROP, ' ').replace(J, ' ').replace(/\s+/g, ' ').trim(), o = reste && entendre(`achète ${reste}`, sec); return o?.geste === 'acheter' ? { ...o, sens: 'SHORT' } : o?.geste === 'attendre' ? { ...o, cote: 'SHORT' } : null;
}
// « où sont mes achats ? » : l'endroit d'abord, puis ce qu'il y a dedans
const OU = /^(?:je (?:sais|trouve|vois) (?:pas|plus) )?(?:c'est )?ou\b(?!.{0,8}\ben\b)|\bc'est ou[ ?!.]*$/, C_EST_LA = { positions: () => 'Sur votre accueil, dans « Vos actifs ».', alertes: (c) => (c.alertes.length && epure(c) && c.positions.length ? 'Les voici.' : `${ouAlerte(c)}.`) };
/** Ce que la phrase demande de faire, fait et montré ; null si ce n'est pas un ordre. */
export async function agir(ctx, question) {
  const o = deLaBaisse(ctx.c, question) || entendre(question, brut(ctx.c)); if (!o || !FAIRE[o.geste]) return o && (o.geste === 'aide' || o.geste === 'effacer') ? o : null;
  const envers = (o.actifs || []).map((a) => aLEnvers(a, question)).find(Boolean), r = await FAIRE[o.geste](ctx, { ...o, envers }); return r && { ...r, dit: C_EST_LA[o.geste] && OU.test(enClair(lire(question))) ? `${C_EST_LA[o.geste](ctx.c)} ${r.dit}` : r.dit, geste: o.geste, part: false };
}
