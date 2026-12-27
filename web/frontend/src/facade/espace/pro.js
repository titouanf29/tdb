// La page d'un actif pour qui trade déjà : un graphique à plusieurs échelles, des repères que l'on empile, un ordre où tout se tape.
// Des chiffres, presque pas de phrases. Les deux autres profils ont leur propre page (fiche.js).
import { $, $$, esc, poser, typo, calme, borne, attendre, centrer } from './commun.js';
import { icone } from '../cases.js';
import { jeton, prixDe, varDe } from '../mondes.js';
import { symboleDe } from '../donnees/symboles.js';
import { lireBougies, ouvert } from '../donnees/cours.js';
import { acheter, maximum, facture, pourRisque, tarifDit, MINIMUM } from '../donnees/actes.js';
import { fraicheur } from '../../lib/seances.ts';
import { pageDuSite } from '../adresses.js';
import { euros, signe, pct, nb, total, position, valeur, gain, vendue, quantite, teint, flecheDe } from './compte.js';
import { suite, ind, recue, exiger, exigerPrix, ordinaire, vite, SansCours } from './moteur.js';
import { ordreFerme } from './ferme.js';
import { rythmeDe } from './rythme.js';
import { chandelles, quandEst, quandCourt, leJour } from './bougies.js';
import { etiquettes, traits, clocheDit, alertee, grand, lieu, etoile, basculerSuivi, poserAlerte, alerteA } from './marches.js';
import { vendreActif } from './vendre.js';
import { lirePrixEcrit, lireMontantEcrit, changerSorties } from './sorties.js';
import { mesures } from './poste.js';
import { enGrand } from './plein.js';
import { auDoigt, bords } from './doigts.js';
import { boutonTouches, ouvrirTouches } from './touches.js';
import { blocEssais, monterEssais, poserEssais } from './essais.js';
import { blocScore, blocAnalyse, monterAnalyse, allerAuScore } from './analyse.js';
import { mini, scoreTicket, remplir } from './score.js';
import { scoreIci } from '../donnees/signes.js';
import { cartePourquoi, suivrePourquoi } from './presse.js';

/* ---------- les réglages du graphique : ils suivent la personne d'un actif à l'autre, et d'un appareil à l'autre ---------- */
// la lettre du moteur, le nom, et la série que l'on demande au serveur
const TAILLES = [['m', '5 min', 'm', 'Bougies de cinq minutes'], ['q', '15 min', 'q', 'Bougies de quinze minutes'], ['u', '1 h', 'u', 'Bougies d’une heure'], ['U', '4 h', 'u', 'Bougies de quatre heures'], ['j', '1 j', 'j', 'Bougies d’un jour'], ['s', '1 sem.', 'j', 'Bougies d’une semaine'], ['M', '1 mois', 'j', 'Bougies d’un mois']];
const DEPART = { minutes: 'm', jour: 'q', semaines: 'j', annees: 's' }, brute = (b) => TAILLES.find((x) => x[0] === b)[2], minute = (b) => 'mqu'.includes(brute(b));
const SUR = [['m20', 'MM20', 'trois'], ['m50', 'MM50', 'deux'], ['m200', 'MM200', 'un'], ['bandes', 'Bandes'], ['juste', 'VWAP', 'quatre'], ['vol', 'Volume']], SOUS = [['rsi', 'RSI'], ['macd', 'MACD'], ['atr', 'ATR']];
const pro = (c) => (c.pro ||= {}), surDe = (c) => { const v = Array.isArray(pro(c).sur) ? pro(c).sur : ['m50', 'm200', 'vol']; return SUR.map((x) => x[0]).filter((k) => v.includes(k)); };
// les panneaux du dessous, toujours dans le même ordre : deux au plus sur un téléphone, trois ailleurs. Un compte d'avant n'en gardait qu'un, écrit en un mot
const PLACES = () => (matchMedia('(max-width:820px)').matches ? 2 : SOUS.length), choisis = (c) => { const v = pro(c).sous ?? 'rsi'; return SOUS.map((x) => x[0]).filter((k) => (Array.isArray(v) ? v.includes(k) : v === k)); }, sousDe = (c) => choisis(c).slice(0, PLACES());
const aLa = (a, b) => recue(a.id, brute(b)) !== null, taille = (c, a) => { const b = TAILLES.some((x) => x[0] === pro(c).b) ? pro(c).b : DEPART[c.rythme] || 'j'; return !c.vrai || aLa(a, b) ? b : 'j'; };
const avecVolume = (a) => a.classe !== 'indice' && a.monde !== 'devises';
// le VWAP repart de zéro à chaque séance : au-delà de quatre heures, il n'y a rien à tracer. Son bouton le dit, et ne reste pas allumé pour rien
const enSeance = (c, a) => TAILLES.filter(([k]) => minute(k) && (!c.vrai || aLa(a, k))).map((x) => x[1]), sansVwap = (c, a) => { const l = enSeance(c, a); return l.length ? `Le VWAP se lit en ${l.slice(0, -1).join(', ')}${l.length > 1 ? ' ou ' : ''}${l[l.length - 1]}.` : 'Pas de VWAP pour cet actif : ses bougies les plus courtes durent un jour.'; };
// combien de bougies il faut à chaque repère pour qu'il trace quelque chose ; en dessous, même règle. Rend la raison, ou rien
const BESOIN = { m20: 20, m50: 50, m200: 200, bandes: 20, rsi: 15, macd: 26, atr: 15 };
const manque = (c, a, b, k) => { if (k === 'juste') return minute(b) ? '' : sansVwap(c, a); const n = suite(a.id, b).n; return n >= (BESOIN[k] || 0) ? '' : `${[...SUR, ...SOUS].find((x) => x[0] === k)[1]} : il faut ${BESOIN[k]} bougies, cet actif n’en a que ${n} à cette unité de temps.`; };

/* ---------- petits morceaux ---------- */
const signeDe = (v, d) => { const r = +v.toFixed(d); return `${r > 0 ? '+' : r < 0 ? '−' : ''}${nb(Math.abs(r), d)}`; }; // le MACD se lit d'abord à son signe
const RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>', une = (t, v, k = '', dit = '') => `<div><dt>${t}</dt><dd class="${k}">${v}${dit ? ` <small>${dit}</small>` : ''}</dd></div>`, ou = (v, f) => (v === null || v === undefined || Number.isNaN(v) ? RIEN : f(v)), couleur = (v, d = 1) => ou(v, (x) => `<span class="${teint(x)}">${pct(x, d)}</span>`);
const abrege = (v) => (v >= 1e9 ? `${nb(v / 1e9, 2)} Md` : v >= 1e6 ? `${nb(v / 1e6, v >= 1e8 ? 0 : 1)} M` : v >= 1e4 ? `${nb(v / 1e3, 0)} k` : nb(v, 0));
const avances = (c, a) => c.positions.filter((p) => p.id === a.id && p.simple === false), auBut = (p) => (p.but ? vendue(p, p.but) : null), auStop = (p) => (p.stop ? vendue(p, p.stop) : null); // la vente payée

/* ---------- l'ordre ---------- */
/** Un montant, un stop, un objectif : tout se tape, et chaque chiffre se voit avant de valider. prevu({ stop, but }) : ce que l'on prépare, pour le graphique. */
export function ticketPro(el, ctx, a, { fermer = null, prevu = () => {}, somme = 0 } = {}) {
  const c = ctx.c, sans = () => c.vrai && (a.prix === null || a.ancien);
  // sans prix du moment, pas d'ordre : on attend qu'il arrive, et on le dit
  if (sans()) { let fin = null; const dire = () => poser(el, `<div class="t-boite t-sans"><div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small>${prixDe(a)}</small></p></div><p class="doux" role="status">${a.muet ? 'Pas de prix en ce moment. Aucun ordre possible.' : 'Le prix arrive…'}</p></div>`); dire(); const la = ctx.auCours((ids) => { if (!ids.has(a.id) || fin) return; if (sans()) { dire(); return; } la(); fin = ticketPro(el, ctx, a, { fermer, prevu, somme }); }); return () => { la(); fin?.(); }; }
  const p0 = position(c, a.id), atr = () => { try { return ordinaire(a.id, taille(c, a)); } catch (e) { if (!(e instanceof SansCours)) throw e; return 0; } }, net = (v) => +v.toFixed(a.dec), ecrire = (v) => (v ? nb(v, a.dec) : ''), u0 = atr(), id = `o${Date.now().toString(36)}`, dort = ordreFerme(a, { sec: true }), taxee = !vite(rythmeDe(c).bougie); // revendu le jour même, un achat ne garde pas de taxe
  const puce = (de, v, t, dit) => `<button type="button" data-puce="${v}" data-de="${de}" aria-label="${dit}">${t}</button>`, champ = (k, nom, v) => `<label class="champ"><span>${nom}</span><input type="text" inputmode="decimal" autocomplete="off" maxlength="14" data-champ="${k}" value="${v}" placeholder="aucun" aria-describedby="${id}"></label>`;
  poser(el, `<div class="t-boite o-pro"><div class="t-tete">${jeton(a)}<p><b>${a.n}</b><small data-px="${a.id}">${prixDe(a)}</small></p><small>Disponible<b data-dispo>${euros(c.especes)}</b></small></div>${dort ? `<p class="t-ferme">${icone('sablier')}<span>${dort}</span></p>` : ''}
    <div class="o-ligne">${champ('mise', 'Montant, en €', somme ? nb(somme, somme % 1 ? 2 : 0) : nb(Math.max(0, Math.min(250, Math.floor(maximum(c, a)))), 0))}<div class="t-puces" role="group" aria-label="Part du disponible">${[10, 25, 50, 100].map((v) => puce('part', v, v === 100 ? '<b>Max</b>' : `<b>${v}</b><i>%</i>`, v === 100 ? 'Tout le disponible' : `${v} % du disponible`)).join('')}</div></div>
    <div class="o-ligne">${champ('stop', 'Stop', ecrire(p0 ? p0.stop : u0 ? net(a.prix * (1 - 2 * u0 / 100)) : null))}<div class="t-puces" role="group" aria-label="Distance du stop">${[1, 2, 3].map((v) => puce('stop', v, `<b>${v}</b><i>ATR</i>`, `Stop à ${v} ATR`)).join('')}${puce('stop', 0, icone('croix'), 'Sans stop')}</div></div>
    <div class="o-ligne">${champ('but', 'Objectif', ecrire(p0 ? p0.but : u0 ? net(a.prix * (1 + 4 * u0 / 100)) : null))}<div class="t-puces" role="group" aria-label="Distance de l’objectif">${[1, 2, 3].map((v) => puce('but', v, `<b>${v}</b><i>R</i>`, `Objectif à ${v} fois le risque`)).join('')}${puce('but', 0, icone('croix'), 'Sans objectif')}</div></div>
    <div class="o-risque" role="group" aria-label="Montant calculé d’après le risque"><span>Risquer</span>${[.5, 1, 2].map((v) => puce('risque', v, `${nb(v, v % 1 ? 1 : 0)}\u202f%`, `Risquer ${nb(v, v % 1 ? 1 : 0)} % du compte`)).join('')}</div>
    <dl class="o-bilan"></dl><p class="t-avis" id="${id}" role="status"></p><button type="button" class="bouton plein-large" data-valider></button>${c.vrai ? `<a class="lien-simple" href="${pageDuSite(`/trading?symbol=${encodeURIComponent(symboleDe(a.id))}`)}">Ordre avancé : levier, vente à découvert</a>` : ''}</div>`);
  const F = Object.fromEntries($$('[data-champ]', el).map((x) => [x.dataset.champ, x])), ok = $('[data-valider]', el), avis = $('.t-avis', el), bilan = $('.o-bilan', el), fil = new AbortController(); let touche = false, encore = null;
  const lu = () => ({ mise: lireMontantEcrit(F.mise.value), stop: lirePrixEcrit(F.stop.value), but: lirePrixEcrit(F.but.value) });
  // ce que le serveur refuserait, dit avant de l'envoyer
  const faux = (v) => (v.mise === null || Number.isNaN(v.mise) ? ['mise', 'Écrivez un montant.'] : v.mise < MINIMUM ? ['mise', `Au moins ${MINIMUM} €.`] : v.mise > maximum(c, a) + .005 ? ['mise', `Au plus ${euros(maximum(c, a))}, frais${facture(c, a, 1000).taxe ? ' et taxe' : ''} compris.`] : Number.isNaN(v.stop) ? ['stop', 'Stop : ce n’est pas un prix.'] : v.stop !== null && v.stop >= a.prix ? ['stop', `Le stop se place sous ${prixDe(a)}.`] : Number.isNaN(v.but) ? ['but', 'Objectif : ce n’est pas un prix.'] : v.but !== null && v.but <= a.prix ? ['but', `L’objectif se place au-dessus de ${prixDe(a)}.`] : null);
  function dire() {
    const v = lu(), f = faux(v), m = v.mise > 0 ? v.mise : 0, B = facture(c, a, m, p0), couts = B.achat + B.vente + (taxee ? B.taxe : 0), tout = (x) => m * (x / a.prix - 1) - couts + (p0 ? valeur(p0, x) - p0.mise - (p0.frais || 0) : 0), bon = (k) => v[k] > 0 && f?.[0] !== k, tort = bon('stop') ? tout(v.stop) : null, raison = bon('but') ? tout(v.but) : null, R = bon('stop') && bon('but') ? (v.but - a.prix) / (a.prix - v.stop) : null;
    for (const k in F) if (f && f[0] === k) F[k].setAttribute('aria-invalid', 'true'); else F[k].removeAttribute('aria-invalid');
    poser(bilan, une('Quantité', m ? quantite({ id: a.id, mise: m, px: a.prix }) : RIEN) + une(p0 ? 'Au stop, en tout' : 'Au stop', ou(tort, (x) => signe(x)), tort === null ? '' : teint(tort), tort === null ? '' : `${nb(Math.abs(tort) / total(c) * 100, 2)}\u202f% du compte`) + une(p0 ? 'À l’objectif, en tout' : 'À l’objectif', ou(raison, (x) => signe(x)), raison === null ? '' : teint(raison)) + une('Gain / risque', ou(R, (x) => nb(x, 1))) + (c.vrai ? une('Frais, aller et retour', euros(B.achat + B.vente, 2), '', tarifDit(c, a)) : '') + (B.taxe ? une('Taxe à l’achat', euros(B.taxe, 2), '', 'rendue si revendu ce jour') : ''));
    avis.textContent = f && touche ? typo(f[1]) : ''; avis.className = 't-avis' + (f && touche ? ' gros' : ''); ok.classList.toggle('pale', !!f); if (!ok.dataset.va) ok.textContent = typo(m && !f ? `Acheter ${nb(m, m % 1 ? 2 : 0)} €` : 'Acheter');
    if (touche) prevu({ stop: bon('stop') ? v.stop : null, but: bon('but') ? v.but : null }); return f;
  }
  const poserMise = (x) => { F.mise.value = x >= 1 ? nb(Math.floor(x * 100) / 100, x % 1 ? 2 : 0) : ''; };
  el.addEventListener('input', () => { touche = true; dire(); }, { signal: fil.signal });
  el.addEventListener('keydown', (e) => { if (e.key !== 'Enter' || !e.target.dataset.champ) return; e.preventDefault(); const l = Object.values(F), i = l.indexOf(e.target); (l[i + 1] || ok).focus(); l[i + 1]?.select(); }, { signal: fil.signal });
  el.addEventListener('focusin', (e) => { if (e.target.dataset?.champ) e.target.select(); }, { signal: fil.signal });
  el.addEventListener('click', async (e) => {
    const p = e.target.closest('[data-puce]'); if (p) {
      const n = +p.dataset.puce, de = p.dataset.de, v = lu(); touche = true;
      if (de === 'part') poserMise(maximum(c, a) * n / 100);
      else if (de === 'stop') F.stop.value = n ? ecrire(net(a.prix * (1 - n * (atr() || 2) / 100))) : '';
      else if (de === 'but') F.but.value = n ? ecrire(net(a.prix + n * (v.stop && v.stop < a.prix ? a.prix - v.stop : a.prix * 2 * (atr() || 2) / 100))) : '';
      else if (!v.stop || v.stop >= a.prix) { avis.textContent = typo('Le risque se calcule depuis le stop : posez-en un.'); avis.className = 't-avis gros'; F.stop.focus(); return; }
      else { const ecart = 1 - v.stop / a.prix, veut = pourRisque(c, a, total(c) * n / 100, ecart, taxee), maxi = maximum(c, a); poserMise(Math.min(veut, maxi)); dire(); if (veut > maxi) { const f = facture(c, a, maxi); avis.textContent = typo(`Plafonné au disponible, soit ${nb((maxi * ecart + f.achat + f.vente + (taxee ? f.taxe : 0)) / total(c) * 100, 2)} % du compte.`); avis.className = 't-avis'; } return; }
      dire(); return;
    }
    if (!e.target.closest('[data-valider]') || ok.dataset.va) return; touche = true; const f = dire(); if (f) { F[f[0]].focus(); return; }
    const v = lu(); ok.dataset.va = 1; ok.setAttribute('aria-busy', 'true'); if (c.vrai) ok.textContent = 'Un instant…'; const r = await acheter(c, a.id, v.mise, v.stop, v.but); ok.removeAttribute('aria-busy'); delete ok.dataset.va;
    if (!r.ok) { if (!el.isConnected) { ctx.dire(r.motif); return; } dire(); avis.textContent = typo(r.motif); avis.className = 't-avis gros'; ctx.humeur('peine', 1, 1.8); ctx.surveiller(); return; }
    ctx.garder(); prevu(null); ctx.racine.dispatchEvent(new CustomEvent('achat')); ctx.humeur('joie'); ctx.dire(`Acheté : ${a.n}, ${euros(v.mise)} à ${prixDe(a, r.prix || a.prix)}${r.frais > .004 ? `, frais ${euros(r.frais, 2)}` : ''}${r.taxe > .004 ? `, taxe ${euros(r.taxe, 2)}` : ''}.`, ['Noter pourquoi', () => noter(ctx, a)]);
    if (!el.isConnected) return; ok.classList.add('fait'); ok.textContent = 'Acheté'; await attendre(calme.matches ? 0 : 620); if (!el.isConnected) return; if (fermer) { fermer(); return; } fil.abort(); veille?.(); encore = ticketPro(el, ctx, a, { prevu });
  }, { signal: fil.signal });
  const veille = c.vrai ? ctx.auCours((ids) => { if (ids.has(a.id) && !ok.dataset.va && el.isConnected && !fil.signal.aborted) dire(); }) : null;
  dire(); return () => { fil.abort(); veille?.(); encore?.(); };
}
export const ouvrirOrdre = (ctx, a, somme) => ctx.tiroir(`<h2 tabindex="-1" class="invisible">Acheter ${esc(a.n)}</h2><div data-ticket></div>`, { classe: 'tiroir-ticket', monter: (d, clore) => { ctx.surveiller(); return ticketPro($('[data-ticket]', d), ctx, a, { fermer: clore, somme }); } });

// une phrase dans le journal, rangée sous le nom de l'actif
export const noter = (ctx, a) => ctx.tiroir(`<form class="n-boite"><h2 tabindex="-1">Noter, ${esc(a.n)}</h2><label class="champ"><span>Raison, plan, contexte</span><textarea maxlength="2000" rows="4" data-debut></textarea></label><button type="submit" class="bouton plein-large">Ajouter au journal</button></form>`, { monter: (d, clore) => { $('form', d).addEventListener('submit', (e) => { e.preventDefault(); const z = $('textarea', d), t = z.value.trim(); if (!t) { z.focus(); return; } ctx.c.notes.unshift({ q: a.n, t, j: Date.now(), s: symboleDe(a.id) }); ctx.garder(); clore(); ctx.dire('Noté dans votre journal.'); ctx.racine.dispatchEvent(new CustomEvent('note')); }); } });

// un contrat à terme dit son échéance : « NG=F, févr. 2027 »
const code = (a) => `${esc(symboleDe(a.id))}${a.echeance ? `, ${new Date(a.echeance + '-15').toLocaleDateString('fr-FR', { month: 'short', year: 'numeric' })}` : ''}${a.ou === 'Crypto' ? '' : `, ${lieu(a)}`}`;

// quatre coins : ils s'écartent pour agrandir, ils rentrent pour réduire
const COINS = (grand) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${grand ? 'M9.500 4.500V9.500H4.500M19.500 9.500H14.500V4.500M14.500 19.500V14.500H19.500M4.500 14.500H9.500V19.500' : 'M4.500 9.500V4.500H9.500M14.500 4.500H19.500V9.500M19.500 14.500V19.500H14.500M9.500 19.500H4.500V14.500'}"/></svg>`;

const NIVEAUX = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4H21M3 10H21M3 14H21M3 20H21"/></svg>'; // quatre niveaux, serrés au milieu

/* ---------- la page ---------- */
export const page = {
  besoins: (c, a) => [...new Set(['j', brute(taille(c, a))])].map((x) => [a.id, x]),
  bande(c, a) {
    exiger(a.id); exigerPrix(a.id); const b = taille(c, a), sur = surDe(c), sous = sousDe(c), non = (k) => !!manque(c, a, b, k), bouton = (de, k, t, on, dit = '', muet = false) => `<button type="button" data-${de}="${k}" aria-pressed="${on && !muet}"${muet ? ' aria-disabled="true"' : ''}${dit ? ` aria-label="${dit}"` : ''}>${t}</button>`;
    return `<div class="x-tete"><button type="button" class="rond-clair" data-vers="marches" aria-label="Retour aux marchés">${icone('retour')}</button>${jeton(a, 'grand')}<div><h1 tabindex="-1">${a.n}</h1><small id="x-code">${code(a)}</small></div><p class="x-prix"><b class="chiffres" id="x-prix">${prixDe(a)}</b><span class="a-gain" id="x-var"></span></p>${etoile(c, a)}<button type="button" class="rond-clair cloche${alertee(c, a) ? ' posee' : ''}" data-alerter aria-label="${esc(clocheDit(c, a))}">${icone('cloche')}</button></div>
    <div class="x-alertes" id="x-alertes">${etiquettes(c, a)}</div>
    <div class="xp-poste"><div class="xp-barre"><p class="xp-titre"></p><div class="periodes" role="group" aria-label="Taille des bougies">${TAILLES.filter(([k]) => !c.vrai || aLa(a, k)).map(([k, t, , dit]) => bouton('taille', k, t, k === b, dit)).join('')}</div><div class="xp-zoom" role="group" aria-label="Fenêtre du graphique"><button type="button" data-fen="avant" aria-label="Plus tôt">${icone('retour')}</button><button type="button" data-fen="apres" aria-label="Plus tard">${icone('retour')}</button><span class="xp-loupe"><button type="button" data-fen="loin" data-touche="-" aria-label="Dézoomer, voir plus de bougies">−</button><i aria-hidden="true">Zoom</i><button type="button" data-fen="pres" data-touche="+" aria-label="Zoomer, voir moins de bougies">+</button></span><button type="button" data-grand data-touche="f" aria-label="Agrandir le graphique">${COINS(false)}</button></div></div>
    <div class="xp-cadre"><button type="button" class="xp-roue" id="xp-roue" data-sc-voir hidden></button><div class="xp-lu"><p class="pk-lu" id="xp-lu"></p><p class="pk-lu xp-reperes" id="xp-reperes"></p></div><div class="x-courbe" id="x-courbe" data-etages="${sous.filter((k) => !non(k)).length}"></div><button type="button" class="xp-fin" data-fen="fin" hidden></button><p class="xp-mot" role="status" hidden></p></div>
    <div class="xp-indics" role="group" aria-label="Repères sur le graphique"><button type="button" class="xp-fib" data-fibo aria-pressed="false">${NIVEAUX}Fibonacci</button><i class="xp-trait" aria-hidden="true"></i>${SUR.filter(([k]) => (k !== 'vol' && k !== 'juste') || avecVolume(a)).map(([k, t]) => bouton('sur', k, t, sur.includes(k), '', non(k))).join('')}<i class="xp-trait" aria-hidden="true"></i>${SOUS.map(([k, t]) => bouton('sous', k, t, sous.includes(k), '', non(k) || (!sous.includes(k) && sous.length >= PLACES()))).join('')}<button type="button" class="xp-essai" data-sans-essais aria-label="Retirer les essais du graphique" hidden></button>${boutonTouches}</div><section class="xp-fibo" id="xp-fibo" aria-label="Fibonacci" hidden></section></div>
    <div class="x-ordre"><div class="x-dessus"><i class="place-nord" data-pose="derriere" data-ry="-.12"></i></div><div class="ticket-carte" data-ticket></div><div class="xp-score" id="xp-score"></div></div>`;
  },
  feuille(c, a) {
    const p = position(c, a.id), autres = avances(c, a), notes = c.notes.filter((n) => n.q === a.n).slice(0, 4);
    const tenue = p ? `<section class="carte xp-tenue"><div class="tete-bloc"><h2>Position</h2><span class="xp-gestes"><button type="button" class="bouton petit" data-vendre="${a.id}">Vendre</button><button type="button" class="bouton encre petit" data-sorties>Stop, objectif</button></span></div><dl class="p-stats" data-tenue>${chiffresTenue(p, a)}</dl></section>` : '';
    const levier = autres.length ? `<section class="carte"><div class="tete-bloc"><h2>Ordres avancés</h2><a class="lien-simple" href="${pageDuSite('/trading?from=espace')}">Gérer</a></div>${autres.map((x) => `<dl class="p-stats">${une('Sens', esc(quantite(x)))}${une('Valeur', euros(valeur(x)))}${une('Gain', signe(gain(x)), teint(gain(x)))}${une('Entrée', prixDe(a, x.px))}</dl>`).join('')}</section>` : '';
    return `<div class="xp-bas">${tenue}${levier}${blocScore(c, a.id)}<section class="carte xp-chiffres"><h2>Chiffres</h2>${chiffres(a)}</section>${blocAnalyse(c, a.id)}${cartePourquoi(c, a)}${blocEssais(c, a)}
      <section class="carte xp-notes"><div class="tete-bloc"><h2>Notes</h2><button type="button" class="lien-simple" data-noter>Ajouter</button></div>${notes.length ? `<ul>${notes.map((n) => `<li><p>${esc(n.t)}</p>${n.j ? `<small>${leJour(n.j)}</small>` : ''}</li>`).join('')}</ul>` : '<p class="doux">Aucune note sur cet actif.</p>'}</section></div>
      <p class="pied-e">${!c.vrai ? 'Prix d’exemple.' : a.ancien ? `Dernier cours connu, celui du ${leJour(a.jour)}.` : `Vrai prix, ${fraicheur(symboleDe(a.id)).replace(/'/g, '’')}.`} Rien ici n’est un conseil d’investissement.</p>`;
  },
};
const chiffresTenue = (p, a) => `${une('Valeur', euros(valeur(p)))}${une('Gain', signe(gain(p)), teint(gain(p)), pct(gain(p) / p.mise * 100, 1))}${une('Quantité', quantite(p))}${une('Revient', prixDe(a, p.px))}${une('Stop', p.stop ? prixDe(a, p.stop) : 'sans', '', p.stop && a.prix ? pct((p.stop / a.prix - 1) * 100, 1) : '')}${une('Objectif', p.but ? prixDe(a, p.but) : 'sans', '', p.but && a.prix ? pct((p.but / a.prix - 1) * 100, 1) : '')}${une('Au stop', ou(auStop(p), (v) => signe(v)), p.stop ? teint(auStop(p)) : '')}${une('À l’objectif', ou(auBut(p), (v) => signe(v)), p.but ? teint(auBut(p)) : '')}`;
const chiffres = (a) => { const m = mesures(a.id); if (!m) return '<p class="doux">Pas de cours sur un an.</p>'; const loin = (v) => (a.prix ? pct((v / a.prix - 1) * 100, 1) : ''); return `<dl class="p-stats douze">${une('Jour', couleur(a.v, 2))}${une('1 semaine', couleur(m.p5))}${une('1 mois', couleur(m.p21))}${une('3 mois', couleur(m.p63))}${une('1 an', couleur(m.an))}${une('RSI 14', ou(m.rsi, (v) => nb(v, 0)))}${une('ATR 14', ou(m.atr, (v) => `${nb(v, 1)}\u202f%`))}${une('Écart à la MM50', ou(m.m50, (v) => pct(v, 1)))}${une('Écart à la MM200', ou(m.m200, (v) => pct(v, 1)))}${avecVolume(a) ? une('Volume', ou(m.vol !== null && m.vol < .05 ? null : m.vol, (v) => `× ${nb(v, 1)}`)) : une('Écart à la MM20', ou(m.m20, (v) => pct(v, 1)))}${une('Plus haut, 1 an', prixDe(a, m.haut), '', loin(m.haut))}${une('Plus bas, 1 an', prixDe(a, m.bas), '', loin(m.bas))}</dl>`; };

export function monter(z, ctx, a, geste) {
  const c = ctx.c, hote = $('#x-courbe', z), lu = $('#xp-lu', z), reperes = $('#xp-reperes', z), fmt = (v) => prixDe(a, v), chiffre = (v) => nb(v, a.dec); let fibo = null, g = null, b = taille(c, a), vues = grand() ? 120 : 52, recul = 0, doigt = -1, prevu = null, relues = Date.now(), tire = null, montre = null, large = false; const couche = matchMedia('(max-height:500px) and (orientation:landscape)'); // en grand sur un téléphone couché, un seul panneau tient sous les bougies
  c.missions[1] = 1; ctx.garder();
  const serie = () => suite(a.id, b), la = (k) => !manque(c, a, b, k), dessous = () => sousDe(c).filter(la).slice(0, large && couche.matches ? 1 : 3), courbes = () => surDe(c).filter((k) => 'm20m50m200juste'.includes(k) && la(k)).map((k) => { const [, nom, classe] = SUR.find((x) => x[0] === k); if (k === 'juste') return avecVolume(a) ? { k: nom, vals: ind.juste(a.id, b), classe } : null; return { k: nom, vals: ind.moyenne(a.id, +k.slice(1), b), classe }; }).filter(Boolean);
  const lignes = () => { const p = position(c, a.id), l = []; if (p) { l.push({ v: p.px, classe: 'k-revient', nom: 'Prix de revient', doux: true, libre: true }); if (p.stop && !prevu) l.push({ v: p.stop, classe: 'k-stop', nom: 'Stop', doux: true, libre: true }); if (p.but && !prevu) l.push({ v: p.but, classe: 'k-but', nom: 'Objectif', doux: true, libre: true }); } if (prevu?.stop) l.push({ v: prevu.stop, classe: 'k-stop k-prevu', nom: 'Stop', libre: true }); if (prevu?.but) l.push({ v: prevu.but, classe: 'k-but k-prevu', nom: 'Objectif', libre: true }); return [...l, ...traits(c, a)]; };
  // le vide après la dernière bougie : de quoi respirer, ou de quoi écrire le nom des niveaux
  const vide = (N) => { const w = fibo && fibo.outil !== 't' ? 62 : 0, L = g?.bord || 300; return Math.max(2, N * .03, N * w / (L - w)); }, large1 = (N) => N + vide(N);
  const fenetre = () => { const n = serie().n, N = borne(vues, Math.min(12, n), n), bout = n + vide(N) - borne(recul, 0, n - N), a1 = Math.min(n, bout); return { de: Math.max(0, bout - large1(N)), a: a1, air: bout - a1 }; };
  const options = () => { const sur = surDe(c).filter(la), s = dessous(); return { S: serie(), b, ...fenetre(), volume: sur.includes('vol') && avecVolume(a), moyenneVolume: sur.includes('vol') && avecVolume(a) ? ind.volume(a.id, b) : null, nappe: sur.includes('bandes') ? ind.bandes(a.id, b) : null, courbes: courbes(), sous: s.map(panneau), lignes: lignes(), calque: fibo?.calque || null, ...essaisIci() }; };
  const panneau = (k) => { if (k === 'rsi') return { k, vals: ind.rsi(a.id, b), seuils: [30, 70], nom: 'RSI 14' }; if (k === 'macd') return { k, ...ind.macd(a.id, b), seuils: [0], nom: 'MACD 12, 26, 9' }; const S = serie(); return { k: 'autre', vals: ind.amplitude(a.id, b).map((v, i) => (v === null ? null : v / S.c[i] * 100)), echelle: true, fmt: (v) => nb(v, [0, 1, 2].find((d) => Math.abs(v - +v.toFixed(d)) < 1e-9) ?? 3), nom: 'ATR 14, en %' }; };
  const essaisIci = () => { if (!montre || montre.b !== b) return { essais: [], position: null }; const e = montre.k === null ? null : montre.l[montre.k]; return { essais: e ? [] : montre.l.map((x) => ({ i0: x.i0, i1: x.i1, px: x.px, sortie: x.sortie, r: x.r, vente: montre.vente })), position: e ? { i0: e.i0, i1: e.i1, px: e.px, stop: e.stop, but: e.but, sortie: e.sortie, r: e.r, vente: montre.vente } : null }; };
  // les chiffres de la bougie sous le doigt, sinon de la dernière
  const lire = (i) => { doigt = i; const S = serie(), k = i < 0 ? S.n - 1 : i, v = k ? (S.c[k] / S.c[k - 1] - 1) * 100 : null, r = ind.rsi(a.id, b)[k], amp = ind.amplitude(a.id, b)[k]; lu.innerHTML = typo(`<b>${quandEst(S, k, b)}</b> <span>O ${chiffre(S.o[k])}</span> <span>H ${chiffre(S.h[k])}</span> <span>B ${chiffre(S.l[k])}</span> <span>C ${chiffre(S.c[k])}</span>${v === null ? '' : ` <span class="${teint(v)}">${pct(v, 2)}</span>`}${c.vrai && S.v && S.v[k] ? ` <span>Vol. ${abrege(S.v[k])}</span>` : ''}`); const l = courbes(), s = dessous(), M = s.includes('macd') ? ind.macd(a.id, b) : null, dm = borne(Math.ceil(2 - Math.log10(amp || S.c[k] / 100)), 0, 9), de = (t) => { const v = M[t][k]; return v === null || v === undefined ? '·' : signeDe(v, dm); };
    reperes.innerHTML = typo([...l.map((x) => `<span class="xp-pt"><i class="l-${x.classe}"></i>${x.k} ${x.vals[k] ? chiffre(x.vals[k]) : '·'}</span>`), ...(l.length > 2 ? ['<i class="xp-saut"></i>'] : []), `<span>RSI ${r === null || r === undefined ? '·' : nb(r, 0)}</span>`, ...(M ? [`<span class="xp-pt xp-macd"><i class="l-un"></i>MACD ${de('m')}</span>`, `<span class="xp-pt xp-macd"><i class="l-deux"></i>signal ${de('s')}</span>`, `<span class="xp-macd">hist. ${de('h')}</span>`] : []), `<span class="xp-atr${s.includes('atr') ? ' la' : ''}">ATR ${amp ? `${nb(amp / S.c[k] * 100, 2)} %` : '·'}</span>`].join(' ')); tenir(); };
  // un chiffre plus long passe à la ligne : le graphique ne doit pas descendre et remonter sous le doigt
  let tenue = 0; const tenir = () => { const e = lu.parentNode; if (doigt < 0) { tenue = 0; e.style.minHeight = ''; return; } const h = e.offsetHeight; if (h > tenue) { tenue = h; e.style.minHeight = h + 'px'; } };
  const entete = () => { $('#x-code', z).innerHTML = code(a); $('#x-prix', z).textContent = fmt(a.prix); const v = $('#x-var', z); v.className = 'a-gain ' + (a.v === null ? '' : teint(a.v)); v.innerHTML = a.v === null ? '' : typo(`${icone(flecheDe(a.v))}${varDe(a.v)}`); poser($('.xp-titre', z), `<b>${esc(a.n)}</b> <span>${fmt(a.prix)}</span>${a.v === null ? '' : ` <span class="${teint(a.v)}">${varDe(a.v)}</span>`}`); };
  g = chandelles(hote, { ...options(), axes: true, dec: a.dec, fmt, nom: `Prix, ${a.n}`, survol: (i) => { if (!tire) lire(i); }, clavier: (e) => { const k = { '+': 'pres', '-': 'loin', PageUp: 'avant', PageDown: 'apres' }[e.key]; if (k) glisserVers(k); return !!k; } }); entete(); lire(-1); setTimeout(() => g.tracer(700), 60);
  const boutons = () => { const n = serie().n; for (const x of $$('[data-fen]', z)) x.disabled = { avant: n - recul - vues <= 0, apres: recul < .5, loin: vues >= n, pres: vues <= 16, fin: false }[x.dataset.fen]; const f = $('.xp-fin', z); f.hidden = recul < Math.max(3, vues * .1); f.textContent = minute(b) ? 'Maintenant' : 'Aujourd’hui'; }; boutons();
  function glisserVers(k) { arreter(); const n = serie().n; if (k === 'fin') recul = 0; else if (k === 'pres') vues = Math.max(16, Math.round(vues / 1.6)); else if (k === 'loin') vues = Math.min(n, Math.round(vues * 1.6)); else recul = borne(recul + (k === 'avant' ? 1 : -1) * Math.round(vues * .6), 0, Math.max(0, n - vues)); recul = borne(recul, 0, Math.max(0, n - vues)); g.changer(fenetre(), 320); boutons(); }
  const refaire = (ms = 420) => { fibo?.suivre(); g.changer(options(), ms); if (doigt < 0) lire(-1); boutons(); };
  // la bougie sous le doigt, ou sous la souris, y reste quand on se rapproche ou que l'on s'éloigne
  const maxi = () => Math.max(0, serie().n - vues), sousLeDoigt = (x) => ({ i: g.indice(x) + .5, part: (x - hote.getBoundingClientRect().left) / g.bord }), cadrer = (v, { i, part }) => { const n = serie().n; vues = borne(v, Math.min(16, n), n); recul = borne(n - vues - (i - part * large1(vues)), 0, maxi()); };
  const arrondir = () => { vues = Math.round(vues); recul = Math.round(recul); g.changer(fenetre(), 160); boutons(); }, rapprocher = (f, x) => { arreter(); cadrer(vues / f, sousLeDoigt(x)); vues = Math.round(vues); recul = Math.round(recul); g.changer(fenetre(), 280); boutons(); };
  // un geste vif : le graphique continue un peu sur sa lancée, puis s'arrête
  let elan = 0; function arreter() { cancelAnimationFrame(elan); elan = 0; }
  const lancer = (v) => { if (calme.matches || Math.abs(v) * g.pas() < .12) { arrondir(); return; } let t = performance.now(); (function suite(m) { const d = borne(m - t, 0, 40), r = recul; t = m; recul = borne(recul + v * d, 0, maxi()); v *= Math.exp(-d / 300); g.changer(fenetre(), 0); if (Math.abs(v) * g.pas() < .03 || (d && recul === r)) { arreter(); arrondir(); } else elan = requestAnimationFrame(suite); })(t); };

  // à la souris : on l'attrape pour remonter le temps, deux clics rapprochent, et la molette zoome dès que l'on a cliqué dessus. Sans clic, elle fait défiler la page, comme partout
  const fil = new AbortController(), S1 = { signal: fil.signal }; let pris = false, doigts = false;
  hote.addEventListener('pointerdown', (e) => { arreter(); doigts = e.pointerType !== 'mouse'; motVu(); if (doigts || e.button) return; pris = true; tire = { i: g.indice(e.clientX), id: e.pointerId }; }, { ...S1, capture: true });
  hote.addEventListener('pointermove', (e) => { if (!tire || e.pointerId !== tire.id) return; const d = g.indice(e.clientX) - tire.i; if (!tire.va && Math.abs(d) * g.pas() < 5) return; if (!tire.va) { tire.va = true; hote.classList.add('tenu'); try { hote.setPointerCapture(e.pointerId); } catch { /* tant pis */ } } recul = borne(recul + d, 0, maxi()); g.changer(fenetre(), 0); }, S1);
  for (const n of ['pointerup', 'pointercancel']) hote.addEventListener(n, () => { if (!tire) return; const va = tire.va; tire = null; hote.classList.remove('tenu'); if (va) arrondir(); }, S1);
  hote.addEventListener('pointerleave', () => { pris = false; }, S1); hote.addEventListener('dblclick', (e) => { if (!doigts) rapprocher(e.shiftKey ? 1 / 1.7 : 1.7, e.clientX); }, S1);
  hote.addEventListener('wheel', (e) => { const cote = !e.ctrlKey && Math.abs(e.deltaX) > Math.abs(e.deltaY); if (!cote && !e.ctrlKey && !pris && !large) return; e.preventDefault(); arreter(); if (cote) recul = borne(recul - e.deltaX * .12 * vues / 100, 0, maxi()); else cadrer(vues * (1 + borne(e.deltaY, -60, 60) / 240), sousLeDoigt(e.clientX)); g.changer(fenetre(), 0); if (!cote) g.montrer(g.indice(e.clientX)); boutons(); }, { ...S1, passive: false });

  // au doigt : un seul fait glisser, deux zooment, et un doigt posé lit les bougies
  let tenu1 = 0, pince = null; auDoigt(hote, {
    prend(x) { g.montrer(-1); tenu1 = g.indice(x); hote.classList.add('tenu'); }, glisse(x) { recul = borne(recul + g.indice(x) - tenu1, 0, maxi()); g.changer(fenetre(), 0); }, lache(v) { hote.classList.remove('tenu'); lancer(v / g.pas()); },
    lit: (x) => g.montrer(x === null ? -1 : g.indice(x)), touche(x) { const i = Math.round(g.indice(x)); g.montrer(i === doigt ? -1 : i); }, double(x) { g.montrer(-1); rapprocher(1.7, x); },
    debut(m) { g.montrer(-1); pince = { vues, d: m.d, i: g.indice(m.x) + .5 }; }, bouge(m) { cadrer(pince.vues * pince.d / m.d, { i: pince.i, part: sousLeDoigt(m.x).part }); g.changer(fenetre(), 0); }, fin: arrondir,
  }, fil.signal);
  // la première fois, un mot dit les gestes ; il s'en va au premier
  const mot = $('.xp-mot', z); function motVu() { if (mot.hidden) return; mot.hidden = true; (c.vus ||= {}).graphe = true; ctx.garder(); }
  if (!c.vus?.graphe) { mot.textContent = typo(matchMedia('(hover:none)').matches ? 'Glissez pour remonter le temps. Écartez deux doigts pour zoomer.' : 'Glissez pour remonter le temps. Cliquez, puis tournez la molette pour zoomer.'); mot.hidden = false; setTimeout(motVu, 9000); }

  // Fibonacci : le module arrive au premier toucher. L'outil choisi suit la personne d'un actif à l'autre
  const marques = () => { const S = serie(), k = S.n - 1, p = position(c, a.id), m = mesures(a.id), l = [20, 50, 200].map((n) => ({ nom: `la MM${n}`, de: `de la MM${n}`, v: S.n >= n ? ind.moyenne(a.id, n, b)[k] : null })); if (la('juste') && avecVolume(a)) l.push({ nom: 'le VWAP', de: 'du VWAP', v: ind.juste(a.id, b)[k] }); if (m) l.push({ nom: 'le plus haut sur un an', de: 'du plus haut sur un an', v: m.haut }, { nom: 'le plus bas sur un an', de: 'du plus bas sur un an', v: m.bas }); if (p) l.push({ nom: 'votre prix de revient', de: 'de votre prix de revient', v: p.px }); return l.filter((x) => x.v); };
  const chipFibo = $('[data-fibo]', z), garderFibo = (k) => { if (k) pro(c).fibo = k; else delete pro(c).fibo; ctx.garder(); }, montrerBougie = (i) => { const n = serie().n; if (i < n - recul - vues + 2) vues = borne(n - recul - i + 6, 16, n); else if (i > n - recul - 1) recul = Math.max(0, n - i - 4); recul = borne(recul, 0, maxi()); refaire(320); };
  const eteindreFibo = () => { if (!fibo) return; fibo.fermer(); fibo = null; chipFibo.setAttribute('aria-pressed', false); garderFibo(null); refaire(320); chipFibo.focus({ preventScroll: true }); };
  const allumerFibo = async (k) => { chipFibo.setAttribute('aria-pressed', true); const { poserFibo } = await import('./fibo-trace.js'); if (!z.isConnected || fibo) return; fibo = poserFibo({ cadre: $('.xp-cadre', z), boite: $('#xp-fibo', z), g: () => g, S: serie, unite: () => b, fenetre, prix: () => serie().c[serie().n - 1], atr: () => ind.amplitude(a.id, b)[serie().n - 1] || 0, reperes: marques, fmt, chiffre, jour: (i) => (b === 'M' ? quandEst : quandCourt)(serie(), i, b).replace(/ /g, '\u00a0'), alerter: (v) => alerteA(ctx, a, v), montrer: montrerBougie, refaire: () => refaire(320), garder: garderFibo, finir: eteindreFibo }); fibo.suivre(); fibo.choisir(k); };
  if (pro(c).fibo) allumerFibo(pro(c).fibo);

  const unites = $('.periodes', z), auMilieu = (doux) => centrer(unites, $('[aria-pressed="true"]', unites), doux); for (const r of [unites, $('.xp-indics', z)]) bords(r, fil.signal); auMilieu();
  couche.addEventListener('change', () => { if (large) refaire(0); }, S1);
  // en grand, l'écran ne se redessine pas tout seul : si un stop a vendu pendant ce temps, la page se met à jour en sortant
  const tenu = () => JSON.stringify([c.positions.filter((p) => p.id === a.id).map((p) => [p.mise, p.stop, p.but]), c.alertes.length]); let avant = '';
  const grandir = $('[data-grand]', z), plein = enGrand($('.xp-poste', z), ctx, (oui) => { if (oui) avant = tenu(); else if (avant !== tenu()) setTimeout(() => { if (z.isConnected) ctx.rafraichir(); }); large = oui; grandir.innerHTML = COINS(oui); grandir.setAttribute('aria-label', oui ? 'Réduire le graphique' : 'Agrandir le graphique'); refaire(0); auMilieu(); if (oui && !$('.xp-poste', z).contains(document.activeElement)) grandir.focus({ preventScroll: true }); });

  const changer = (k, suite) => ctx.avec([[a.id, brute(k)]], () => { if (!z.isConnected) return; if (c.vrai && !aLa(a, k)) { const x = $(`[data-taille="${k}"]`, z); if (x) x.hidden = true; ctx.dire(`Pas de bougies de ${TAILLES.find((y) => y[0] === k)[1]} pour cet actif.`); return; } b = pro(c).b = k; recul = 0; ctx.garder(); presser('taille', (y) => y === b); auMilieu(true); dits(); suite?.(); refaire(); fibo?.dire(); });
  const presser = (de, on) => { for (const y of $$(`[data-${de}]`, z)) y.setAttribute('aria-pressed', on(y.dataset[de])); };
  // allumé : on le voit. Grisé : il n'a rien à montrer à cette unité, ou il n'y a plus de place ; un toucher dit pourquoi
  const dits = () => {
    const s = sousDe(c), sur = surDe(c), muet = (d) => !la(d.sur || d.sous) || (!!d.sous && !s.includes(d.sous) && s.length >= PLACES());
    for (const x of $$('.xp-indics [data-sur],.xp-indics [data-sous]', z)) { const d = x.dataset, non = muet(d); x.setAttribute('aria-pressed', !non && (d.sur ? sur.includes(d.sur) : s.includes(d.sous))); if (non) x.setAttribute('aria-disabled', 'true'); else x.removeAttribute('aria-disabled'); }
    hote.dataset.etages = dessous().length;
  };
  // une stratégie rejouée plus bas : ses entrées et ses sorties viennent sur le graphique, ou un seul essai, avec son stop et son objectif
  const dire = () => { const x = $('[data-sans-essais]', z); x.hidden = !montre || montre.b !== b; if (!x.hidden) poser(x, `${esc(montre.nom)}${icone('croix')}`); };
  const essais = (e) => { const d = e.detail; if (d.id !== a.id || !d.l.length) return; changer(d.b, () => { montre = d; const n = serie().n, x = d.k === null ? null : d.l[d.k]; if (x) { const long = x.i1 - x.i0; vues = borne(Math.max(vues, Math.round(long * 1.9)), 16, n); recul = borne(n - Math.min(n, x.i1 + Math.max(6, Math.round((vues - long) * .4))), 0, Math.max(0, n - vues)); } else { vues = borne(n - d.l[0].i0 + 12, 16, n); recul = 0; } dire(); }); scrollTo({ top: 0, behavior: calme.matches ? 'auto' : 'smooth' }); };
  const alertes = () => { poser($('#x-alertes', z), etiquettes(c, a)); const k = $('.cloche', z); k.classList.toggle('posee', alertee(c, a)); k.setAttribute('aria-label', typo(clocheDit(c, a))); g.changer({ lignes: lignes() }, 0); };
  z.addEventListener('click', (e) => {
    const x = e.target.closest('button'); if (!x) return; const d = x.dataset;
    if (x.getAttribute('aria-disabled') === 'true') { ctx.dire(manque(c, a, b, d.sur || d.sous) || 'Deux panneaux au plus sur un téléphone. Éteignez-en un d’abord.'); return; }
    if ('fibo' in d) { if (fibo) eteindreFibo(); else { garderFibo('r'); allumerFibo('r'); } } else if (d.taille) changer(d.taille, dire); else if ('sansEssais' in d) { montre = null; dire(); refaire(); $(`[data-taille="${b}"]`, z).focus({ preventScroll: true }); }
    else if (d.sur) { const l = surDe(c), i = l.indexOf(d.sur); if (i < 0) l.push(d.sur); else l.splice(i, 1); pro(c).sur = l; ctx.garder(); dits(); refaire(); }
    else if (d.sous) { const l = sousDe(c), i = l.indexOf(d.sous); if (i < 0) l.push(d.sous); else l.splice(i, 1); pro(c).sous = l; ctx.garder(); dits(); refaire(); }
    else if (d.fen) glisserVers(d.fen); else if ('grand' in d) plein.basculer(); else if ('touches' in d) ouvrirTouches(ctx); else if ('scVoir' in d) { if (large) plein.basculer(); allerAuScore(ctx); } else if (d.suivre) basculerSuivi(ctx, x); else if ('alerter' in d) poserAlerte(ctx, a.id);
    else if (d.oter) { const l = c.alertes, i = +d.oter, [y] = l.splice(i, 1); ctx.garder(); alertes(); $('.cloche', z).focus({ preventScroll: true }); ctx.dire('Alerte retirée.', ['Annuler', () => { l.splice(i, 0, y); ctx.garder(); if (z.isConnected) alertes(); }]); }
  }, S1);
  // le score : dans un coin du graphique, et sous l'ordre. Il arrive avec le dossier, puis le suit
  const noter = () => { const s = scoreIci(a.id), o = $('#xp-roue', z), t = $('#xp-score', z), h = s ? mini(s) : ''; if (o.dit === h) return; o.dit = h; o.hidden = !s; poser(o, h); poser(t, s ? scoreTicket(s) : ''); remplir(t); }; noter(); ctx.racine.addEventListener('dossier', noter);
  const achat = () => { prevu = null; if (z.isConnected) refaire(0); }; ctx.racine.addEventListener('alertes', alertes); ctx.racine.addEventListener('achat', achat); ctx.racine.addEventListener('essais', essais);
  // le prix bouge : la dernière bougie le suit, et la série se relit de temps en temps. Rien ne change sous le doigt
  const suivre = () => { if (!z.isConnected || tire) return; try { entete(); if (!elan && (doigt < 0 || doigts)) { const lue = doigt; refaire(0); if (lue >= 0) g.montrer(lue); fibo?.dire(); } } catch (e) { if (!(e instanceof SansCours)) throw e; } }, veille = c.vrai ? ctx.auCours((ids) => { if (!ids.has(a.id)) return; suivre(); if (Date.now() - relues > 95e3 && ouvert(a)) { relues = Date.now(); lireBougies([[a.id, brute(b)]]).then(suivre, () => {}); } }) : null;
  let clore = null; if (grand()) { clore = ticketPro($('[data-ticket]', z), ctx, a, { prevu: (v) => { prevu = v; if (z.isConnected) g.changer({ lignes: lignes() }, 0); } }); if (geste === 'ordre') setTimeout(() => $('[data-champ="mise"]', z)?.focus({ preventScroll: true }), 620); } else if (geste === 'ordre') setTimeout(() => ouvrirOrdre(ctx, a), calme.matches ? 0 : 520);
  if (geste === 'strategie') setTimeout(() => z.isConnected && poserEssais(ctx, a), calme.matches ? 0 : 560);
  return () => { fil.abort(); arreter(); fibo?.fermer(); plein.fermer(); veille?.(); g.fermer(); clore?.(); ctx.racine.removeEventListener('alertes', alertes); ctx.racine.removeEventListener('achat', achat); ctx.racine.removeEventListener('essais', essais); ctx.racine.removeEventListener('dossier', noter); };
}

export function monterFeuille(f, ctx, a) {
  let essais = monterEssais(f, ctx, a), analyse = monterAnalyse(f, ctx, a.id); const dessiner = () => { essais?.(); analyse(); poser(f, page.feuille(ctx.c, a)); ctx.garnir(f); essais = monterEssais(f, ctx, a); analyse = monterAnalyse(f, ctx, a.id); ctx.barrer(); };
  ctx.racine.addEventListener('achat', dessiner); ctx.racine.addEventListener('note', dessiner); const presse = suivrePourquoi(f, ctx, a, dessiner);
  const suivre = ctx.c.vrai ? ctx.auCours((ids) => { const p = position(ctx.c, a.id), t = $('[data-tenue]', f), k = $('.xp-chiffres', f); if (!ids.has(a.id) || a.prix === null) return; if (p && t) { poser(t, chiffresTenue(p, a)); if ([p.stop, p.but].some((v) => v && (a.prix - v) * (p.px - v) <= 0)) ctx.revoir(2e4); } if (k) poser(k, `<h2>Chiffres</h2>${chiffres(a)}`); }) : null;
  f.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; if (b.dataset.vendre) vendreActif(ctx, b.dataset.vendre); else if ('sorties' in b.dataset) changerSorties(ctx, a.id); else if ('noter' in b.dataset) noter(ctx, a); });
  return () => { presse?.(); suivre?.(); essais?.(); analyse(); ctx.racine.removeEventListener('achat', dessiner); ctx.racine.removeEventListener('note', dessiner); };
}
