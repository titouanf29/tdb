// Remonter le temps, pour qui trade déjà : les réglages d'abord, puis le marché jour après jour, au clavier. Une taille, un stop en ATR, et à la fin un tableau face à « garder ».
import { $, borne, poser, esc, typo } from './commun.js';
import { icone } from '../cases.js';
import { teintes, monde, jeton, prixDe } from '../mondes.js';
import { actif, euros, signe, nb, pct, teint } from './compte.js';
import { amplitude, moyenne, frais, parAn, suite } from './moteur.js';
import { active } from './strategie.js';
import { chandelles, lHeure, quandCourt, leJour as jourDit } from './bougies.js';
import { plan, auHasard } from './seance.js';
import { table, monterTable } from './table.js';
import { liste } from './choisir.js';
import { PASSES, passe, debutAn } from './passe.js';
import { MARCHES, DIT, ouAller, laissee, retenir } from './epoques.js';
import { depuisCent, jouerStrategie } from './temps.js';

const DEPART = 10000, JOUR = 864e5, MAX = 300, COURT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' }), leJour = (t) => COURT.format(t).replace(/^1 /, '1er '), lAn = (t) => new Date(t).getUTCFullYear();
const PAS = [['j', '1 jour'], ['s', '1 semaine'], ['m', '1 mois']], RISQUES = [[.5, '0,5 %'], [1, '1 %'], [2, '2 %'], [5, '5 %'], [0, 'Tout']], STOPS = [[1, '1'], [1.5, '1,5'], [2, '2'], [3, '3']], BUTS = [[0, 'Aucun'], [2, '2 R'], [3, '3 R']];
const PETITS = { m: [['j', '5 min'], ['s', '15 min'], ['m', '1 h']], q: [['j', '15 min'], ['s', '1 h'], ['m', '3 h']] }, COMBIEN = { m: { j: 1, s: 3, m: 12 }, q: { j: 1, s: 4, m: 12 } };
const seances = (pas, id) => (parAn(id) > 300 ? { j: 1, s: 7, m: 30 } : { j: 1, s: 5, m: 21 })[pas], erre = (v, d = 2) => `${Math.abs(v) < .5 / 10 ** d ? '' : v < 0 ? '−' : '+'}${nb(Math.abs(v), d)} R`, MOTIF = { stop: 'Stop', but: 'Objectif', main: 'Sortie', fin: 'Fin', suivi: 'Stop suiveur', signal: 'Signal', duree: 'Durée', cours: 'En cours' }, RIEN = '<span class="tb-rien" aria-label="pas de chiffre">·</span>';
const regl = { an: 0, pas: 'j', risque: 1, stop: 2, but: 0, jour: null }; // les derniers réglages restent, d'une partie à l'autre

/* ---------- la partie, sans rien d'affiché ---------- */
/* J : { S, id, f, amp, i0, k : le dernier jour terminé, cash, pos, l : les essais finis, R : les réglages }. On entre et l'on sort à la clôture ; le stop et l'objectif, eux, partent en séance. */
export const partieNeuve = (S, id, i0, R) => ({ S, id, f: frais(id), amp: amplitude(S), i0, k: i0, cash: DEPART, pos: null, l: [], R: { ...R } });
const tenu = (p, px, f) => p.px * p.q + p.v * (px - p.px) * p.q - px * p.q * f; // ce que rendrait la position, frais de sortie compris
export const vautA = (J, px = J.S.c[J.k]) => Math.max(0, J.cash + (J.pos ? tenu(J.pos, px, J.f) : 0));
/** Ce que serait un ordre passé à cette clôture. */
export function ordre(J, v) { const px = J.S.c[J.k], d = J.R.stop * J.amp[J.k], plein = J.cash / (1 + J.f) / px, q = J.R.risque ? Math.min(J.cash * J.R.risque / 100 / d, plein) : plein; return { v, i: J.k, px, d, q, plafond: !J.R.risque || q === plein, f0: q * px * J.f, stop: px - v * d, but: J.R.but ? px + v * d * J.R.but : null }; }
export function entrer(J, v) { if (J.pos || !(J.cash > 1) || !J.amp[J.k]) return null; const o = ordre(J, v); J.cash -= o.q * o.px + o.f0; return J.pos = o; }
export function sortir(J, px, issue) {
  const p = J.pos, x = { i0: p.i, i1: J.k, px: p.px, sortie: px, v: p.v, q: p.q, d: p.d, f0: p.f0, issue }; x.euros = p.v * (px - p.px) * p.q - p.f0 - px * p.q * J.f; x.r = p.sans ? null : x.euros / (p.q * p.d); J.cash = Math.max(0, J.cash + tenu(p, px, J.f)); J.pos = null; J.l.push(x); return x;
}
/** Un jour passe. Rend l'essai que le stop ou l'objectif vient de fermer, ou rien. Une ouverture au-delà du stop sort à l'ouverture. */
export function avancer(J) {
  const { S } = J, i = ++J.k, p = J.pos; if (!p) return null; const v = p.v, o = S.o[i], pire = v > 0 ? S.l[i] : S.h[i], mieux = v > 0 ? S.h[i] : S.l[i];
  if (p.stop !== null && v * (o - p.stop) <= 0) return sortir(J, o, 'stop'); if (p.but !== null && v * (o - p.but) >= 0) return sortir(J, o, 'but');
  if (p.stop !== null && v * (pire - p.stop) <= 0) return sortir(J, p.stop, 'stop'); if (p.but !== null && v * (mieux - p.but) >= 0) return sortir(J, p.but, 'but'); return null;
}
/* La courbe du compte, clôture après clôture, puis ce que l'on en retient. l : les essais dans l'ordre ; vaut(i) : le compte ce soir-là. */
export const chemin = (J) => { let j = 0, base = DEPART; const l = J.pos ? [...J.l, { ...J.pos, i0: J.pos.i, i1: Infinity }] : J.l; return (i) => { while (j < l.length && i >= l[j].i1) base += l[j++].euros; const e = l[j]; return e && i >= e.i0 ? base - e.f0 - e.px * e.q + tenu(e, J.S.c[i], J.f) : base; }; };
export function creuser(vaut, i0, k) { let haut = DEPART, creux = 0, fin = DEPART; for (let i = i0; i <= k; i++) { fin = vaut(i); haut = Math.max(haut, fin); creux = Math.max(creux, (haut - fin) / haut); } return { fin, creux: creux * 100 }; }
export const garder = (S, f, i0) => (i) => DEPART / (1 + f) / S.c[i0] * S.c[i] * (1 - f);
export function resumer(l) { const n = l.length, g = l.filter((x) => x.euros > 0), r = l.map((x) => x.r).filter((x) => x !== null && Number.isFinite(x)), plus = g.reduce((t, x) => t + x.euros, 0), moins = l.reduce((t, x) => t - Math.min(0, x.euros), 0); return { n, g: n ? g.length / n * 100 : null, r: r.length ? r.reduce((t, x) => t + x, 0) / r.length : null, f: moins ? plus / moins : null }; }

/* ---------- l'écran ---------- */
const puces = (nom, cle, l, ici) => `<div class="tq-regl r-${cle}"><p id="tq-${cle}">${nom}</p><div class="tq-puces" role="group" aria-labelledby="tq-${cle}">${l.map(([v, t]) => `<button type="button" data-regl="${cle}" data-v="${v}" aria-pressed="${String(v) === String(ici)}">${t}</button>`).join('')}</div></div>`;
const ligne = (t, v, k = '') => `<div><dt>${t}</dt><dd class="${k}">${v}</dd></div>`;
export const tempsBrut = {
  bande: (c, id) => `<div class="lt-tete"><button type="button" class="rond-clair retour-p" data-vers="jouer" aria-label="S’entraîner">${icone('retour')}</button><div><h1 tabindex="-1">Remonter le temps</h1><p class="lt-etat"><span>Vrais prix, ${ouAller(c, id) === 'btc' ? 'depuis 2015' : 'depuis 2007'}</span><span>${euros(DEPART)} fictifs</span></p></div></div><dl class="p-chiffres tq-chiffres" hidden></dl>`,
  feuille: (c, id) => { const k = ouAller(c, id); return `<div class="tq" style="${teintes(monde(k === 'mystere' ? c.ici : actif(k).monde))}"><section class="pk-g tq-graphe" aria-label="Le graphique"><p class="pk-lu"></p><div class="pk-k"></div><p class="tq-dit" role="status"></p></section><section class="carte tq-bord" aria-label="Vos commandes"><p class="doux" role="status">Un instant…</p></section></div><div class="tq-fin"></div>`; },
  monterFeuille: (f, ctx, id0, an0, mode0) => monterPartie(f, ctx, id0, an0, mode0),
};
/* Une séance rejouée, avec les mêmes commandes : des bougies de 5 ou 15 minutes, et la clôture au bout. */
const lesSeances = (S) => S.debuts.slice(1, -1).map((_, i) => i + 1).filter((j) => S.debuts[j + 1] - S.debuts[j] > 8);
export const seanceBrut = {
  bande: (c, a, retour) => `<div class="lt-tete"><button type="button" class="rond-clair retour-p" data-vers="${retour}" aria-label="Quitter la séance">${icone('retour')}</button>${jeton(a, 'grand')}<div><h1 tabindex="-1">${esc(a.n)}, une séance</h1><p class="lt-etat"></p></div></div><dl class="p-chiffres tq-chiffres" hidden></dl>`,
  feuille: (c, a) => tempsBrut.feuille(c, 'mystere').replace(/style="[^"]*"/, `style="${teintes(monde(a.monde))}"`),
  monterFeuille: (f, ctx, a, b) => { regl.jour = null; return monterPartie(f, ctx, a.id, null, null, { a, b }); },
};
function monterPartie(f, ctx, id0, an0, mode0, sc) { // sc : une séance, et non une époque
    const c = ctx.c, bande = $('.ecran-bande:not(.part)', ctx.racine), chiffres = $('.tq-chiffres', bande), entete = $('.lt-etat', bande), hote = $('.pk-k', f), lu = $('.pk-lu', f), bord = $('.tq-bord', f), dit = $('.tq-dit', f), bas = $('.tq-fin', f), fil = new AbortController(), oui = { signal: fil.signal };
    let choisi = sc ? id0 : ouAller(c, id0), id = choisi, vrai = null, S = null, J = null, g = null, etat = 'charge', tour = 0, lecture = 0, partie = 0, T = null, mm = []; if (+an0) regl.an = +an0;
    const mystere = () => choisi === 'mystere', prix = (v) => (sc ? prixDe(sc.a, v) : `${nb(v, mystere() ? 1 : PASSES[id].dec())}${mystere() ? '' : DIT[id][2].replace(' ', '\u00a0')}`), au = (i) => (sc ? quandCourt(S, i, sc.b) : leJour(S.t[i])), dernier = () => (sc ? sc.i1 : S.n - 1), unPas = (pas) => (sc ? COMBIEN[sc.b][pas] : seances(pas, id)), lesPas = () => (sc ? PETITS[sc.b] : PAS), date = (i) => (mystere() && etat !== 'fin' ? `Jour ${i - (J ? J.i0 : S.de)}` : au(i)), nomMarche = () => (mystere() ? 'Marché mystère' : actif(id).n), vue = () => (innerWidth > 1000 ? 130 : innerWidth > 620 ? 90 : 56);
    const direLu = (i) => { if (!S) return; const k = i < 0 ? (J ? J.k : cadre().k) : i; lu.innerHTML = typo(`<b>${date(k)}</b> <span>O ${prix(S.o[k])}</span> <span>H ${prix(S.h[k])}</span> <span>B ${prix(S.l[k])}</span> <span>C ${prix(S.c[k])}</span>`); };
    const cadre = () => { const k = J ? J.k : sc ? sc.i0 : mystere() ? S.de : debutAn(S, regl.an); return { k, de: Math.max(0, k + 1 - vue()), a: k + 1, vu: k + 1 }; };
    const traits = () => { const p = J?.pos; const veille = sc ? [{ v: sc.hier.h, classe: 'hier', nom: 'Haut de la veille', doux: true }, { v: sc.hier.l, classe: 'hier', nom: 'Bas de la veille', doux: true }] : []; return { lignes: !p ? veille : [...veille, { v: p.px, classe: 'k-revient', nom: p.v > 0 ? 'Achat' : 'Vente' }, ...(p.stop !== null ? [{ v: p.stop, classe: 'k-stop', nom: 'Stop', doux: true }] : []), ...(p.but !== null ? [{ v: p.but, classe: 'k-but', nom: 'Objectif', doux: true }] : [])], essais: J ? J.l.map((x) => ({ i0: x.i0, i1: x.i1, px: x.px, sortie: x.sortie, r: x.euros, vente: x.v < 0 })) : [] }; };
    const dessiner = (net = true) => { const { k: _k, ...o } = cadre(), t = { S, b: sc ? sc.b : 'j', trait: false, courbes: [{ vals: mm[0], classe: 'un', nom: sc ? 'MM200' : '200 jours' }, { vals: mm[1], classe: 'deux', nom: sc ? 'MM50' : '50 jours' }], sansDates: mystere() && etat !== 'fin', nom: `Prix, ${nomMarche()}, ${sc ? 'une séance' : 'en journées'}`, fmt: prix, ...o, ...traits() }; if (g) g.changer(t, net ? 0 : 420); else g = chandelles(hote, { ...t, axes: true, air: 3, marge: 20, nomsLibres: true, survol: direLu }); direLu(-1); };
    let mot = ''; const annoncer = (t) => { mot = t; poser(dit, t); };

    /* --- les réglages --- */
    async function charger() {
      if (sc) { Object.assign(sc, plan(id, { bougie: sc.b }, regl.jour ?? undefined, true)); regl.jour = sc.jour; S = vrai = sc.S; J = null; mm = [moyenne(S.c, 200), moyenne(S.c, 50)]; etat = 'pret'; return true; } const moi = ++tour; etat = 'charge'; id = mystere() ? MARCHES[Math.floor(Math.random() * MARCHES.length)] : choisi; $('[data-depart]', bord)?.setAttribute('disabled', '');
      try { vrai = await passe(id); } catch { if (f.isConnected && moi === tour) { etat = 'panne'; poser(bord, '<h2>Les prix ne sont pas arrivés</h2><p class="doux">La connexion a coupé, ou le site n’a pas répondu.</p><button type="button" class="bouton encre" data-relire>Réessayer</button>'); } return false; }
      if (!f.isConnected || moi !== tour) return false; J = null; if (mystere()) { const de = 220 + Math.floor(Math.random() * (vrai.n - 220 - parAn(id) * 1.6)); S = depuisCent(vrai, de); S.de = de; } else S = vrai; mm = [moyenne(S.c, 200), moyenne(S.c, 50)]; if (!mystere()) ctx.accorder(actif(id).monde); $('.tq', f).style.cssText = teintes(monde(mystere() ? c.ici : actif(id).monde)); etat = 'pret'; return true;
    }
    const annees = () => { const l = [], fin = lAn(S.t[S.n - 100]); for (let y = PASSES[id].de; y <= fin; y++) l.push(y); return l; };
    function regler(garderFocus) {
      const actifF = garderFocus && document.activeElement?.dataset, l = mystere() || sc ? [] : annees(); if (!mystere() && !sc) regl.an = borne(regl.an || 2020, l[0], l[l.length - 1]); chiffres.hidden = true; bas.innerHTML = ''; const s = !sc && active(c), x = !sc && laissee(c);
      poser(bord, `${x && !x.elle ? `<div class="tq-attend"><p><b>Partie en cours</b><span>${esc(x.mystere ? 'marché mystère' : actif(x.id).n)}${x.quand ? `, ${x.quand.replace('le ', '')}` : ''}, ${x.moi}</span></p><button type="button" class="bouton encre petit" data-reprendre>Reprendre</button></div>` : ''}<h2>Réglages</h2>
        ${sc ? `${puces('Bougies', 'b', [['m', '5 min'], ['q', '15 min']], sc.b)}<div class="tq-regl tq-an"><span aria-hidden="true">Séance</span><span class="tq-ch"><b aria-hidden="true">${jourDit(S.jours[sc.jour])}</b>${icone('bas')}${liste('data-jour', 'jour', 'Séance', lesSeances(S).reverse().map((j) => [j, jourDit(S.jours[j])]), sc.jour)}</span></div>` : puces('Marché', 'marche', [...MARCHES.map((k) => [k, k === 'eurusd' ? 'EUR/USD' : actif(k).n]), ['mystere', 'Mystère']], choisi)}
        ${sc ? '' : mystere() ? '<p class="doux tq-secret">Ni nom, ni date. Le prix part de 100.</p>' : `<div class="tq-regl tq-an"><span aria-hidden="true">Départ</span><span class="tq-ch"><b aria-hidden="true">${regl.an}</b>${icone('bas')}${liste('data-an', 'an', 'Année de départ', l.map((y) => [y, String(y)]), regl.an, { en: 4 })}</span></div>`}
        ${puces('Un pas', 'pas', lesPas(), regl.pas)}${puces('Risque', 'risque', RISQUES, regl.risque)}${puces('Stop, en ATR', 'stop', STOPS, regl.stop)}${puces('Objectif', 'but', BUTS, regl.but)}
        <button type="button" class="bouton plein-large" data-depart>Commencer</button>${s && !mystere() ? `<button type="button" class="lien-simple" data-sienne>Y passer « ${esc(s.nom)} »</button>` : ''}`);
      poser(entete, `<span>${sc ? `Vraie séance du ${jourDit(S.jours[sc.jour])}` : mystere() ? 'Marché mystère' : `${actif(id).n}, vrais prix`}</span><span>${euros(DEPART)} fictifs</span>${mystere() ? '' : `<span>Frais ${nb(frais(id) * 100, 2)} % par ordre</span>`}`); if (actifF?.regl) $(`[data-regl="${actifF.regl}"][data-v="${actifF.v}"]`, bord)?.focus({ preventScroll: true }); dessiner(false);
    }
    const pret = async (focus) => { if (await charger()) regler(focus); };

    /* --- la partie --- */
    function partir() {
      const i0 = sc ? sc.i0 : mystere() ? S.de : debutAn(S, regl.an); J = partieNeuve(S, id, i0, regl); partie = Date.now(); etat = 'joue'; signer(); ctx.signaler('jeu'); retenir(); jouer1(); annoncer(''); if (innerWidth < 1000) scrollTo({ top: f.getBoundingClientRect().top + scrollY - 50, behavior: 'instant' });
    }
    function jouer1() { chiffres.hidden = false; commander(true); montrer(); }
    function commander(focus) {
      const p = J.pos, cle = document.activeElement?.closest?.('.tq-bord') && document.activeElement.dataset.fait, b = (k, t, touche, cl) => `<button type="button" class="bouton ${cl}" data-fait="${k}"><span>${t}</span><kbd>${touche}</kbd></button>`;
      poser(bord, `<div class="tq-ordres">${p ? b('s', 'Sortir', 'S', 'encre') + b('e', 'Stop à l’entrée', 'E', 'clair') : b('a', 'Acheter', 'A', 'tp-achat') + b('v', 'Vendre', 'V', 'tp-vente')}</div><div class="tq-ordres tq-temps">${b('n', 'Avancer', '→', 'clair')}${b('l', lecture ? 'Pause' : 'Lecture', 'Espace', 'clair')}</div>${puces('Un pas', 'pas', lesPas(), J.R.pas)}<dl class="tq-lignes"></dl><button type="button" class="lien-simple" data-fait="fin">Terminer, voir le tableau</button>`);
      if (focus || cle) ($(`[data-fait="${cle}"]`, bord) || $('[data-fait]', bord)).focus({ preventScroll: true });
    }
    function montrer() { // les chiffres du jour, dans la bande et sous les ordres
      const p = J.pos, px = S.c[J.k], T1 = vautA(J), G = garder(S, J.f, J.i0)(J.k), cr = creuser(chemin(J), J.i0, J.k).creux, lat = p ? T1 - J.cash - p.q * p.px - p.f0 : 0, un = (t, v, k) => ligne(t, v, k);
      poser(chiffres, un('Compte', `${euros(T1, 0)} <small>${pct((T1 / DEPART - 1) * 100, 1)}</small>`, T1 >= DEPART ? 'plus' : 'moins') + un('Garder', `${euros(G, 0)} <small>${pct((G / DEPART - 1) * 100, 1)}</small>`) + un('Latent', p ? `${signe(lat, 0)}${p.sans ? '' : ` <small>${erre(lat / (p.q * p.d))}</small>`}` : 'Aucune position', p ? teint(lat) : 'tb-rien') + un('Essais', `${J.l.length} <small>${J.l.filter((x) => x.euros > 0).length} gagnant${J.l.filter((x) => x.euros > 0).length > 1 ? 's' : ''}</small>`) + un('Plus grand creux', cr ? `−${nb(cr, 1)} %` : '0 %'));
      poser(entete, `${sc ? '' : `<span>${nomMarche()}</span>`}<span class="tq-date">${date(J.k)}</span>${mystere() ? '' : sc ? `<span>${S.c[J.k] >= S.o[S.debuts[sc.jour]] ? '+' : '−'}${nb(Math.abs(S.c[J.k] / S.o[S.debuts[sc.jour]] - 1) * 100, 2)} % depuis l’ouverture</span><span>encore ${sc.i1 - J.k} bougie${sc.i1 - J.k > 1 ? 's' : ''}</span>` : `<span>départ le ${leJour(S.t[J.i0])}</span>`}`);
      const h = $('.tq-lignes', bord); if (h) { const o = p || ordre(J, 1), v = !p && ordre(J, -1), valeur = o.q * o.px; poser(h, p ? un('Entrée', prix(p.px)) + (p.stop === null ? '' : un('Stop', prix(p.stop))) + (p.but === null ? '' : un('Objectif', prix(p.but))) + un('Investi', euros(valeur, 0)) + un('Depuis', `${J.k - p.i} ${sc ? 'bougie' : 'séance'}${J.k - p.i > 1 ? 's' : ''}`) : J.amp[J.k] ? un('Stop si achat', prix(o.stop)) + un('Stop si vente', prix(v.stop)) + un('Risque', J.R.risque ? `${euros(o.q * o.d, 0)}${o.plafond ? ' <small>limité par le compte</small>' : ''}` : euros(o.q * o.d, 0)) + un('Investi', euros(valeur, 0)) + (mystere() ? '' : un('Frais, aller-retour', euros(o.f0 * 2, 0))) : ''); const e = $('[data-fait="e"]', bord); if (e) e.disabled = p.stop === null || p.v * (px - p.px) <= 0 || p.v * (p.stop - p.px) >= 0; }
      if (!mot) dit.innerHTML = typo(`Compte <b>${euros(T1, 0)}</b>, garder ${euros(G, 0)}`); dessiner();
    }
    const raconter = (x) => annoncer(`<b>${MOTIF[x.issue]}</b> le ${mystere() ? date(x.i1).toLowerCase() : date(x.i1)}, à ${prix(x.sortie)} : <b class="${teint(x.euros)}">${signe(x.euros, 0)}</b>${x.r === null ? '' : `, ${erre(x.r)}`}.`);
    function passer(n) { // on s'arrête le jour où une position se ferme : la suite se décide
      if (etat !== 'joue') return; mot = ''; for (let j = 0; j < n; j++) { if (J.k >= dernier()) { finir(); return; } const x = avancer(J); if (x) { arreter(); raconter(x); if (J.l.length >= MAX || J.cash < 1) { finir(); return; } commander(); break; } } if (J.k >= dernier()) finir(); else montrer();
    }
    const lire = () => { lecture = setTimeout(() => { if (!f.isConnected || etat !== 'joue') return; passer(unPas(J.R.pas)); if (lecture && etat === 'joue') lire(); }, 420); }, bouton = () => { const b = $('[data-fait="l"] span', bord); if (b) b.textContent = lecture ? 'Pause' : 'Lecture'; }, arreter = () => { clearTimeout(lecture); lecture = 0; bouton(); };
    function faire(quoi) {
      if (etat !== 'joue') return; if (quoi === 'a' || quoi === 'v') { const p = entrer(J, quoi === 'a' ? 1 : -1); if (!p) return; annoncer(`<b>${p.v > 0 ? 'Achat' : 'Vente'}</b> le ${mystere() ? date(J.k).toLowerCase() : date(J.k)}, à ${prix(p.px)}. Stop à ${prix(p.stop)}.`); commander(); montrer(); }
      else if (quoi === 's') { if (!J.pos) return; raconter(sortir(J, S.c[J.k], 'main')); if (J.l.length >= MAX) { finir(); return; } commander(); montrer(); } else if (quoi === 'e') { const p = J.pos; if (p && p.stop !== null && p.v * (S.c[J.k] - p.px) > 0 && p.v * (p.stop - p.px) < 0) { p.stop = p.px; annoncer(`Stop remonté à l’entrée, ${prix(p.px)}.`.replace('remonté', p.v > 0 ? 'remonté' : 'descendu')); montrer(); } }
      else if (quoi === 'n') { arreter(); passer(unPas(J.R.pas)); } else if (quoi === 'l') { if (lecture) arreter(); else { lire(); bouton(); } } else if (quoi === 'fin') finir();
    }

    /* --- le tableau --- */
    const COLONNES = [
      { id: 'nom', nom: 'Entrée', sens: 1, v: (x) => x.i0, html: (x) => `<span><b>${au(x.i0)}</b><small>${x.v > 0 ? 'Achat' : 'Vente'} à ${prix(x.px)}</small></span>` }, { id: 'sortie', nom: 'Sortie', sens: 1, v: (x) => x.i1, html: (x) => au(x.i1) }, { id: 'a', nom: 'À', v: (x) => x.sortie, html: (x) => prix(x.sortie) },
      { id: 'duree', nom: sc ? 'Bougies' : 'Séances', v: (x) => x.i1 - x.i0, html: (x) => String(x.i1 - x.i0) }, { id: 'motif', nom: 'Motif', sens: 1, v: (x) => MOTIF[x.issue], html: (x) => MOTIF[x.issue] }, { id: 'r', nom: 'R', dit: 'Le résultat, en fois ce qui était risqué', v: (x) => x.r, html: (x) => (x.r === null ? RIEN : `<span class="${teint(Math.round(x.euros))}">${erre(x.r)}</span>`) }, { id: 'euros', nom: 'Résultat', tel: true, v: (x) => x.euros, html: (x) => `<span class="${teint(Math.round(x.euros))}">${signe(x.euros, 0)}</span>` },
    ];
    function tableauFin(l, vaut, k, i0, qui, nomQui) {
      const an = (S.t[k] - S.t[i0]) / JOUR / 365.25, m = creuser(vaut, i0, k), G = creuser(garder(S, frais(id), i0), i0, k), s = active(c), st = !sc && qui === 'moi' && s && !mystere() ? jouerStrategie(s, id, S, i0) : null, sv = st && st.autre !== 'vide' ? creuser((i) => st.vaut(i, S.c[i]), i0, k) : null, R = resumer(l), dedans = l.reduce((t, x) => t + Math.min(x.i1, k) - x.i0, 0) / Math.max(1, k - i0) * 100;
      const col = [[nomQui, m, dedans, l.reduce((t, x) => t + x.f0 + (x.issue === 'cours' ? 0 : x.sortie * x.q * frais(id)), 0)], ['Garder', G, 100, DEPART * frais(id) * 2], ...(sv ? [[esc(s.nom), sv, st.l.filter((x) => x.i0 < k).reduce((t, x) => t + Math.min(x.i1, k) - x.i0, 0) / Math.max(1, k - i0) * 100, null]] : [])], annuel = (x) => (an < 1 ? RIEN : `<span class="${teint(x.fin - DEPART)}">${pct(((Math.max(x.fin, 1) / DEPART) ** (1 / an) - 1) * 100, 1)}</span>`), rang = (t, h) => `<tr><th scope="row">${t}</th>${col.map((x) => `<td>${h(x)}</td>`).join('')}</tr>`;
      const compare = `<table class="tq-duel"><caption class="invisible">${nomQui}, face à garder</caption><thead><tr><td></td>${col.map((x) => `<th scope="col">${x[0]}</th>`).join('')}</tr></thead><tbody>${rang('Compte à la fin', (x) => euros(x[1].fin, 0))}${rang('Résultat', (x) => `<span class="${teint(x[1].fin - DEPART)}">${pct((x[1].fin / DEPART - 1) * 100, 1)}</span>`)}${an < 1 ? '' : rang('Par an', (x) => annuel(x[1]))}${rang('Plus grand creux', (x) => `−${nb(x[1].creux, 1)} %`)}${rang('Temps en position', (x) => `${nb(x[2], 0)} %`)}${rang('Frais payés', (x) => (x[3] === null ? RIEN : euros(x[3], 0)))}</tbody></table>`;
      poser(bas, `<section class="carte"><div class="tete-bloc"><h2>${sc ? `${esc(sc.a.n)}, ${au(i0)} à ${lHeure(S.t[k])}` : `${mystere() ? `C’était ${DIT[id][0]}` : actif(id).n}, ${leJour(S.t[i0])} au ${leJour(S.t[k])}`}</h2></div><dl class="p-stats">${ligne('Essais', R.n)}${ligne('Gagnants', R.g === null ? RIEN : `${nb(R.g, 0)} %`)}${ligne('R moyen', R.r === null ? RIEN : erre(R.r), R.r === null ? '' : teint(R.r))}${ligne('Facteur de gain', R.f === null ? RIEN : nb(R.f, 2))}${ligne('Meilleur', l.length ? signe(Math.max(...l.map((x) => x.euros)), 0) : RIEN)}${ligne('Pire', l.length ? signe(Math.min(...l.map((x) => x.euros)), 0) : RIEN)}</dl>${R.n && R.n < 30 ? `<p class="doux">${R.n} essai${R.n > 1 ? 's' : ''} : trop peu pour conclure. Il en faut une trentaine.</p>` : ''}</section>${l.length ? `<section class="carte tq-essais"><h2>Essais</h2>${table(O(l))}</section>` : ''}<p class="tq-source">${sc ? `Vraies bougies de ${sc.b === 'm' ? 5 : 15} minutes` : PASSES[id].source}. Entrées et sorties à la clôture, stop et objectif en séance, creux mesuré aux clôtures. Le passé ne dit pas la suite.</p>`); T?.fermer(); T = l.length ? monterTable(bas, O(l)) : null; return { R, m, G, compare };
    }
    const O = (l) => ({ id: 'essais-jeu', nom: 'Les essais de la partie', colonnes: COLONNES, lignes: l, cle: (x) => String(x.i0), la: 'r', max: 14, plus: (d, x) => { poser(d, `<p>${x.v > 0 ? 'Achat' : 'Vente'} le ${au(x.i0)} à ${prix(x.px)}, sortie le ${au(x.i1)} à ${prix(x.sortie)}. ${euros(x.q * x.px, 0)} investis, ${euros(x.f0 + (x.issue === 'cours' ? 0 : x.sortie * x.q * frais(id)), 0)} de frais.</p>`); } });
    function terminer(l, vaut, k, i0, qui, nomQui) {
      etat = 'fin'; const { R, m, G, compare } = tableauFin(l, vaut, k, i0, qui, nomQui), long = k - i0 > 420;
      chiffres.hidden = false; poser(chiffres, ligne(nomQui, `${euros(m.fin, 0)} <small>${pct((m.fin / DEPART - 1) * 100, 1)}</small>`, m.fin >= DEPART ? 'plus' : 'moins') + ligne('Garder', `${euros(G.fin, 0)} <small>${pct((G.fin / DEPART - 1) * 100, 1)}</small>`) + ligne('Essais', `${R.n} <small>${R.g === null ? '' : `${nb(R.g, 0)} % gagnants`}</small>`) + ligne('R moyen', R.r === null ? '0' : erre(R.r)) + ligne('Plus grand creux', m.creux ? `−${nb(m.creux, 1)} %` : '0 %'));
      poser(entete, sc ? `<span>Vraie séance du ${jourDit(S.jours[sc.jour])}</span>` : `<span>${mystere() ? `C’était ${DIT[id][0]}` : actif(id).n}</span><span>${leJour(S.t[i0])} au ${leJour(S.t[k])}</span>`); poser(bord, `<h2>Face à garder</h2><div class="tq-large" tabindex="0" role="region" aria-label="Face à garder">${compare}</div><div class="tq-suite">${sc ? '<button type="button" class="bouton encre" data-autre>Une autre séance</button>' : ''}<button type="button" class="bouton ${sc ? 'clair' : 'encre'}" data-neuve>Changer les réglages</button>${mystere() ? '' : `<button type="button" class="bouton clair" data-meme>La même ${sc ? 'séance' : 'période'}</button>`}</div>`);
      g.changer({ de: Math.max(0, i0 - 4), a: k + 1, vu: k + 1, trait: long, sansDates: false, courbes: long || sc ? [] : [{ vals: mm[0], classe: 'un', nom: '200 jours' }, { vals: mm[1], classe: 'deux', nom: '50 jours' }], lignes: [], essais: l.map((x) => ({ i0: x.i0, i1: x.i1, px: x.px, sortie: x.sortie, r: x.euros, vente: x.v < 0 })) }, 600); direLu(-1);
      const rendre = () => { ctx.garder(); $('h2', bord).tabIndex = -1; $('h2', bord).focus({ preventScroll: true }); }; if (sc) { if (l.length) { const m0 = c.seances || { n: 0, tout: 0, frais: 0 }, d = l.reduce((t, x) => t + x.euros, 0), fr = l.reduce((t, x) => t + x.f0 + x.sortie * x.q * frais(id), 0); c.seances = { n: m0.n + 1, tout: +(m0.tout + d).toFixed(2), frais: +(m0.frais + fr).toFixed(2) }; } rendre(); return; }
      const reste = c.temps?.cours; c.temps = { ...(reste && reste.n !== partie ? { cours: reste } : {}), n: (c.temps?.n || 0) + 1, l: [{ id, de: S.t[i0], a: S.t[k], moi: Math.round(m.fin), lui: Math.round(G.fin), qui, x: mystere() ? 1 : 0, s: { n: R.n, g: R.g === null ? null : Math.round(R.g), r: R.r === null ? null : +R.r.toFixed(2), f: R.f === null ? null : +R.f.toFixed(2), c: +m.creux.toFixed(1), cg: +G.creux.toFixed(1) } }, ...(c.temps?.l || [])].slice(0, 8) }; rendre();
    }
    function finir() { if (etat !== 'joue') return; arreter(); if (J.pos) { if (J.k > J.pos.i) sortir(J, S.c[J.k], 'fin'); else { J.cash += J.pos.q * J.pos.px + J.pos.f0; J.pos = null; } } /* un ordre passé le dernier jour n'a rien vécu : il s'annule */ annoncer(''); terminer(J.l, chemin(J), J.k, J.i0, 'moi', 'Vous'); }
    function sienne() { // sa stratégie sur toute la période, d'un coup : elle n'attend pas de touche
      const s = active(c); if (!s || mystere()) return; const i0 = debutAn(S, regl.an), k = S.n - 1, x = jouerStrategie(s, id, S, i0); if (x.autre === 'vide') { annoncer('Cette stratégie ne regarde que les volumes. Ici, il n’y a que les prix.'); return; } J = partieNeuve(S, id, i0, regl); J.k = k; partie = -1; ctx.signaler('jeu');
      const l = x.l.map((e) => ({ i0: e.i0, i1: e.i1, px: e.px, sortie: e.sortie, v: e.sens, q: e.q, d: Math.abs(e.px - e.stop), f0: e.f0, issue: e.issue, euros: e.euros, r: e.euros / (e.q * Math.abs(e.px - e.stop)) })); terminer(l, (i) => x.vaut(i, S.c[i]), k, i0, 'strategie', esc(s.nom)); if (x.autre) annoncer(x.autre === 'jours' ? 'Elle est réglée sur des bougies plus courtes. Ici, elle joue sur des journées.' : 'Sa condition sur les volumes est mise de côté : il n’y a que les prix.');
    }

    /* --- garder, reprendre --- */
    const signer = () => { if (!sc) try { history.replaceState({ ...history.state, partie }, ''); } catch { /* tant pis */ } };
    const tenir = () => { if (sc || etat !== 'joue' || (J.k - J.i0 < 3 && !J.pos && !J.l.length)) return; c.temps = { ...c.temps, cours: { n: partie, brut: 1, id, x: mystere() ? 1 : 0, i0: J.i0, de: S.t[J.i0], p: J.k + 1, jour: S.t[J.k], moi: Math.round(vautA(J)), R: J.R, cash: J.cash, pos: J.pos, coups: J.l.map((x) => [x.i0, x.i1, x.px, x.sortie, x.v, +x.q.toPrecision(9), x.d, x.issue]) } }; ctx.garder(); };
    async function reprendre(r) {
      choisi = r.x ? 'mystere' : r.id; const moi = ++tour; let v = null; try { v = await passe(r.id); } catch { /* pas de réseau : le bouton Réessayer le redemande */ } if (!f.isConnected || moi !== tour) return; if (!v) { await pret(); return; } if (v.t[r.i0] !== r.de || !(r.p > r.i0 && r.p < v.n)) { await pret(); annoncer('Les prix ont changé depuis : cette partie ne peut plus reprendre.'); return; }
      vrai = v; id = r.id; S = r.x ? { ...depuisCent(v, r.i0), de: r.i0 } : v; mm = [moyenne(S.c, 200), moyenne(S.c, 50)]; if (!r.x) ctx.accorder(actif(id).monde); $('.tq', f).style.cssText = teintes(monde(r.x ? c.ici : actif(id).monde)); partie = r.n; J = partieNeuve(S, id, r.i0, r.R || regl); J.k = Math.min(S.n - 1, Math.floor(r.p) - 1); J.cash = r.cash;
      const essai = ([i0, i1, px, sortie, v1, q, d, issue]) => { const x = { i0, i1, px, sortie, v: v1, q, d: d || 0, f0: q * px * J.f, issue }; x.euros = v1 * (sortie - px) * q - x.f0 - sortie * q * J.f; x.r = d ? x.euros / (q * d) : null; return x; };
      if (r.brut) { J.l = r.coups.map(essai); J.pos = r.pos; } else { J.l = r.coups.map((x) => essai([Math.floor(x.e.i0), Math.min(J.k, Math.floor(x.e.i1)), x.px, x.sortie, x.sens, x.q, 0, 'main'])); const p = r.pos; if (p) J.pos = { v: p.sens, i: Math.min(J.k, Math.floor(p.i)), px: p.px, q: p.q, d: 0, sans: 1, f0: p.mise * J.f, stop: null, but: null }; } // une partie commencée à main levée continue, sans stop
      etat = 'joue'; signer(); jouer1(); annoncer(`Partie reprise, ${mystere() ? date(J.k).toLowerCase() : `le ${date(J.k)}`}.`);
    }

    /* --- les gestes --- */
    f.addEventListener('click', (e) => {
      const b = e.target.closest('button'), d = b?.dataset; if (!d) return; if (d.fait) { faire(d.fait); return; }
      if (d.regl) { if (d.regl === 'b') { if (d.v === sc.b) return; ctx.avec([[id, d.v]], () => { if (etat === 'joue' || !f.isConnected) return; const la = S.jours[sc.jour]; sc.b = d.v; const j = suite(id, d.v)?.jours.indexOf(la) ?? -1; regl.jour = j > 0 ? j : null; pret(true); }); return; } const v = d.regl === 'marche' ? d.v : d.regl === 'pas' ? d.v : +d.v; if (d.regl === 'marche') { if (v === choisi && v !== 'mystere') return; choisi = v; pret(true); return; } regl[d.regl] = v; if (J && etat === 'joue') J.R[d.regl] = v; for (const x of b.parentNode.children) x.setAttribute('aria-pressed', x === b); return; }
      if ('depart' in d) partir(); else if ('relire' in d) { poser(bord, '<p class="doux" role="status">Un instant…</p>'); pret(); } else if ('reprendre' in d) reprendre(c.temps.cours); else if ('sienne' in d) sienne(); else if ('neuve' in d) { J = null; annoncer(''); etat = 'pret'; if (mystere()) pret(); else regler(); $('h2', bord)?.focus?.(); } else if ('autre' in d) { annoncer(''); regl.jour = auHasard(S); pret(); } else if ('meme' in d) { annoncer(''); bas.innerHTML = ''; if (!sc) regl.an = lAn(S.t[J.i0]); partir(); }
    }, oui);
    f.addEventListener('change', (e) => { if (e.target.matches('[data-an]')) { regl.an = +e.target.value; dessiner(false); } else if (e.target.matches('[data-jour]')) { regl.jour = +e.target.value; pret(); } }, oui);
    addEventListener('keydown', (e) => {
      if (etat !== 'joue' || e.ctrlKey || e.metaKey || e.altKey || !f.isConnected || e.target.closest?.('input,select,textarea,[role="slider"],dialog')) return; const k = e.key.toLowerCase();
      if (k === 'arrowright') { e.preventDefault(); faire('n'); } else if (k === ' ') { if (e.target.closest?.('button') && !e.target.closest('.tq-bord')) return; e.preventDefault(); if (!e.repeat) faire('l'); } else if ('avse'.includes(k) && k.length === 1 && !e.repeat) { e.preventDefault(); faire(k); }
    }, oui);
    const cache = () => { if (document.hidden) { arreter(); tenir(); } }; document.addEventListener('visibilitychange', cache, oui); addEventListener('pagehide', tenir, oui); addEventListener('resize', () => S && etat !== 'fin' && etat !== 'charge' && dessiner(), oui);
    const garde = !sc && c.temps?.cours; if (garde && !garde.regle && (mode0 === 'reprendre' || (ctx.revient && history.state?.partie === garde.n))) reprendre(garde); else if (!sc && mode0 === 'strategie' && active(c)) charger().then((x) => { if (!x) return; regl.an ||= 2020; regler(); sienne(); }); else pret();
    return () => { tenir(); tour++; arreter(); fil.abort(); T?.fermer(); g?.fermer(); };
}
