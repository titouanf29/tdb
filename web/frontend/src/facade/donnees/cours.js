// Les vrais cours : les prix du moment, les petites courbes des listes, les bougies, les taux de change.
// La page ne demande que ce qu'elle montre. Rien n'est inventé : ce qui manque se dit.
import { oublierDossiers } from './analyse.js';
import { oublierScores } from './signes.js';
import { actif, reel, enReel, prixDe, varDe, trace } from '../mondes.js';
import { alimenter, recue, bouger, oublierCours, dehors, vite, etirer, depassee } from '../espace/moteur.js';
import { TAUX } from '../espace/compte.js';
import { placesDe, estOuvert, jourFerme, jourComplet } from '../../lib/seances.ts';
import { appeler } from './reseau.js';
import { symboleDe, idDe, decimales } from './symboles.js';

dehors.ouvert = (a) => estOuvert(placesDe(symboleDe(a.id)));
dehors.fini = (a, jour) => jourComplet(symboleDe(a.id), jour);
dehors.ferie = (a, jour) => { const [p] = placesDe(symboleDe(a.id)); return !!p && !!jourFerme(p, jour + 11 * 36e5); };
export const ouvert = (a) => dehors.ouvert(a);
// ouvert, ou fermé depuis si peu que ses derniers échanges arrivent encore : une page laissée ouverte finit sa journée
export const vivant = (a) => dehors.ouvert(a) || (!!a.jour && !dehors.fini(a, a.jour));
const fini = (v) => typeof v === 'number' && Number.isFinite(v), par = (l, n) => Array.from({ length: Math.ceil(l.length / n) }, (_, i) => l.slice(i * n, i * n + n));

/* ---------- les prix du moment ---------- */
function poserPrix(id, q) {
  const a = actif(id); if (!a || !q || !fini(q.price) || q.price <= 0) return false; const p = q.price / (a.echelle || 1); if (a.deplus || a.monde === 'crypto') a.dec = decimales(a, p);
  const change = a.prix !== p; a.prix = p; a.v = fini(q.change) ? q.change : null; a.contrat = q.contrat === true; if (a.lu && (a.echeance || null) !== (q.echeance || null)) { for (const b in SERIES) age.delete(cle(id, b)); setTimeout(() => dehors.contrat()); } /* un autre contrat : ses bougies et nos lignes sont à relire */ a.echeance = q.echeance || null; a.jour = q.jour; /* ce que cette séance a déjà fait, dit avec le prix : moteur.js en remplit la bougie du jour */ a.bougie = q.seance ? { jour: q.jour, v: q.seance.v, ...Object.fromEntries(['o', 'h', 'l'].map((k) => [k, q.seance[k] / (a.echelle || 1)])) } : null; a.heure = q.heure; a.muet = a.ancien = false; a.lu = Date.now(); if (!a.contrat) etirer(id, p, a.jour); return change;
}
// frais : ce que l'on a depuis moins de ms millisecondes ne se redemande pas
export async function lirePrix(ids, ms = 0) {
  const la = Date.now(), l = [...new Set(ids)].filter((id) => { const a = actif(id); return a && !a.fige && !(ms && a.lu && la - a.lu < ms); }); if (!l.length || !reel.oui) return [];
  const bouge = []; await Promise.all(par(l, 50).map(async (part) => { const r = await appeler('/api/market/prices?symbols=' + part.map((id) => encodeURIComponent(symboleDe(id))).join(',')); if (!reel.oui) return; for (const id of part) { const q = r.prices[symboleDe(id)], a = actif(id); if (q) { if (poserPrix(id, q)) bouge.push(id); } else if (a.prix === null) { a.muet = true; bouge.push(id); } } }));
  for (const id of bouge) bouger(id); return bouge; // la dernière bougie suit, sans redemander toute la série
}

/* ---------- les taux ---------- */
const EXEMPLE = { ...TAUX }, poserTaux = (t) => { for (const k of Object.keys(TAUX)) delete TAUX[k]; Object.assign(TAUX, t, { EUR: 1 }); }; let tauxLus = 0;
/** Les vrais taux de change, relus tous les quarts d'heure. Rend vrai quand ils viennent d'arriver. */
export async function lireTaux() { if (Date.now() - tauxLus < 9e5) return false; const r = await appeler('/api/market/taux'); if (!reel.oui || !r?.taux || !fini(r.taux.USD)) return false; poserTaux(r.taux); tauxLus = Date.now(); return true; }
// ce qui se lit en euros sur l'écran se redit dès qu'ils sont là ; une lecture ratée se refait au tour suivant
const suivreTaux = () => lireTaux().then((neufs) => { if (neufs) finir(vus()); }).catch(() => {});

/* ---------- les petites courbes ---------- */
export async function lireTraits(ids, ms = 12e4) {
  const la = Date.now(), l = [...new Set(ids)].filter((id) => { const a = actif(id); return a && !a.fige && !(a.traitLu && la - a.traitLu < ms); }); if (!l.length || !reel.oui) return []; const recus = [];
  await Promise.all(par(l, 60).map(async (part) => { const r = await appeler('/api/market/traits?symbols=' + part.map((id) => encodeURIComponent(symboleDe(id))).join(',')); if (!reel.oui) return; for (const id of part) { const t = r.traits[symboleDe(id)], a = actif(id); a.traitLu = la; if (t) { a.trait = t.map((v) => v / (a.echelle || 1)); recus.push(id); } } })); return recus;
}

/* ---------- les bougies ---------- */
// la lettre du moteur, et ce qu'elle veut dire ici : période, découpage, durée de vie
const SERIES = { j: ['10y', '1d', 18e5], a: ['13mo', '1d', 18e5], f: ['5d', '5m', 9e4], w: ['1mo', '1h', 3e5], q: ['3mo', '15m', 12e4], m: ['1mo', '5m', 9e4], u: ['3mo', '1h', 3e5] };
const enVol = new Map(), age = new Map(), cle = (id, b) => b + id;
// Une séance vient d'ouvrir, et nos bougies s'arrêtent à la veille : on les redemande au bout de deux minutes, puis de quatre, de huit, jusqu'à ce que celle du jour y soit.
const essais = new Map(), VEILLE = 12e4;
function vie(id, b) { if (!depassee(id, b)) { essais.delete(cle(id, b)); return SERIES[b][2]; } const e = essais.get(cle(id, b)), jour = actif(id).jour; return Math.min(SERIES[b][2], VEILLE * 2 ** (e?.jour === jour ? e.n : 0)); }
const compter = (id, b) => { if (!depassee(id, b)) return; const k = cle(id, b), e = essais.get(k), jour = actif(id).jour; essais.set(k, { jour, n: e?.jour === jour ? e.n + 1 : 0 }); };
function traduire(id, b, s) {
  const e = actif(id)?.echelle || 1, d = (l) => (e === 1 ? l : l.map((v) => v / e)); let { t, seances, jours, v } = s, o = d(s.o), h = d(s.h), l = d(s.l), c = d(s.c), pas = { '5m': 5, '15m': 15, '1h': 60 }[SERIES[b][1]];
  // les deux rythmes rapides se rejouent sur un nombre de séances fixe : on garde les dernières
  const garde = { m: 20, q: 60 }[b]; if (garde && seances.length > garde) { const de = seances[seances.length - garde]; [t, o, h, l, c] = [t, o, h, l, c].map((x) => x.slice(de)); v = v && v.slice(de); jours = jours.slice(-garde); seances = seances.slice(-garde).map((x) => x - de); }
  return { o, h, l, c, v: v && b !== 'f' && sansVolume(id) ? null : v, t, n: c.length, source: s.source, ...(s.contrats ? { contrats: s.contrats } : {}), ...(pas ? { pas, debuts: seances, jours } : {}) };
}
const sansVolume = (id) => { const a = actif(id); return a.classe === 'indice' || a.classe === 'devise'; };
export async function lireBougies(liste) {
  const la = Date.now(), attendre = [], parB = {}; for (const [id, b0] of liste) { const b = SERIES[b0] ? b0 : 'j', k = cle(id, b); if (enVol.has(k)) attendre.push(enVol.get(k)); else if (!(age.get(k) > la - vie(id, b)) || recue(id, b) === undefined) { compter(id, b); (parB[b] ||= new Set()).add(id); } }
  for (const [b, ids] of Object.entries(parB)) for (const part of par([...ids], SERIES[b][1] === '1d' ? 60 : 6)) {
    const [periode, pas] = SERIES[b], p = appeler(`/api/market/series?period=${periode}&interval=${pas}&symbols=${part.map((id) => encodeURIComponent(symboleDe(id))).join(',')}`).then((r) => { if (!reel.oui) return; for (const id of part) { const s = r.series[symboleDe(id)]; age.set(cle(id, b), Date.now()); if (s && s.t.length > 1) alimenter(id, b, traduire(id, b, s)); else if (recue(id, b) === undefined) alimenter(id, b, null); } }).finally(() => { for (const id of part) enVol.delete(cle(id, b)); });
    for (const id of part) enVol.set(cle(id, b), p); attendre.push(p);
  }
  await Promise.all(attendre);
}
// Un actif sans prix du moment, mais avec ses bougies : sa dernière clôture, dite comme telle (a.ancien). On ne peut pas l'acheter à ce prix-là.
export async function lireActif(id) { const a = actif(id); if (!a || a.prix !== null) return; if (!a.muet) await lirePrix([id], 4000); if (a.prix !== null) return; const S = recue(id, 'j') || recue(id, 'a'); if (!S || S.n < 2) return; a.prix = S.c[S.n - 1]; a.v = S.contrats?.includes(S.n - 1) ? null : (a.prix / S.c[S.n - 2] - 1) * 100; a.jour = S.t[S.n - 1]; a.ancien = true; a.muet = true; if (a.deplus || a.monde === 'crypto') a.dec = decimales(a, a.prix); bouger(id); }
// « rien reçu » n'est pas définitif : on peut redemander
export const redemander = (id, b) => { const x = SERIES[b] ? b : 'j', a = actif(id); if (a && a.muet) { a.muet = false; a.lu = 0; } age.delete(cle(id, x)); if (recue(id, x) === null) alimenter(id, x, undefined); };
// la série dont un rythme a besoin
export const serieDe = (b) => (vite(b) ? b : 'j');

/* ---------- la page se met à jour toute seule ---------- */
// Les prix affichés portent data-px (le prix), data-vr (la variation) ou data-trait (la petite courbe) : on ne touche qu'à eux.
// data-le : ce chiffre est celui d'une séance précise (un classement) ; un prix d'une autre séance ne l'écrase pas.
let minuterie = 0, racine = null, cadence = 6e4, encore = () => [], arrete = true; const ecouteurs = new Set();
const vus = () => { const l = new Set(encore()); if (racine) for (const x of racine.querySelectorAll('[data-px],[data-vr],[data-trait]')) { if (x.closest('.part')) continue; const id = x.dataset.px || x.dataset.vr || x.dataset.trait; if (id[0] !== '~') l.add(id); } return [...l]; };
function peindre(ids) {
  if (!racine) return; for (const x of racine.querySelectorAll('[data-px],[data-vr],[data-trait]')) {
    const { px, vr, trait, le } = x.dataset, id = px || vr || trait; if (!ids.has(id)) continue; const a = actif(id); if (le && a.jour && +le !== a.jour) continue;
    if (px) { const t = prixDe(a); if (x.textContent !== t) x.textContent = t; }
    else if (vr) { const t = varDe(a.v); if (x.textContent !== t) x.textContent = t; for (const [n, oui] of [['plus', a.v > .004], ['moins', a.v < -.004], ['nul', a.v !== null && Math.abs(a.v) <= .004]]) if (x.classList.contains('signee')) x.classList.toggle(n, !!oui); }
    else { x.classList.toggle('haus', a.v >= 0); x.classList.toggle('bais', a.v < 0); const { width: l, height: h } = x.viewBox.baseVal, p = a.trait; if (p && p.length > 1) x.firstElementChild.setAttribute('d', trace(p, l, h)); }
  }
}
const finir = (ids) => { if (!ids.length) return; const s = new Set(ids); peindre(s); for (const f of ecouteurs) f(s); };
let panne = 0;
async function tour(ms) { suivreTaux(); const l = vus(); if (!l.length) return; try { finir(await lirePrix(l, ms)); panne = 0; rattraper(l); } catch { panne++; } }
// les bougies du jour qui manquent à cet écran, sans le faire attendre : il se redessine quand elles arrivent
const rattraper = (l) => { const m = l.flatMap((id) => ['j', 'a'].filter((b) => depassee(id, b)).map((b) => [id, b])); if (m.length) lireBougies(m).then(() => finir([...new Set(m.filter(([id, b]) => !depassee(id, b)).map(([id]) => id))])).catch(() => {}); };
const suivant = () => { clearTimeout(minuterie); if (!arrete) minuterie = setTimeout(async () => { if (!document.hidden) await tour(cadence * .6); suivant(); }, Math.min(cadence * 2 ** panne, 3e5)); };
// un écran vient d'être dessiné : ses prix d'abord, puis ses petites courbes
export async function regarder(r, { rythme = 6e4, aussi = () => [] } = {}) {
  racine = r; cadence = rythme; encore = aussi; arrete = !reel.oui; if (arrete) { clearTimeout(minuterie); return; } suivant();
  await tour(8000); const l = [...r.querySelectorAll('[data-trait]')].filter((x) => !x.closest('.part')).map((x) => x.dataset.trait).filter((id) => id[0] !== '~'); if (l.length) try { peindre(new Set(await lireTraits(l))); } catch { /* la liste reste lisible sans ses courbes */ }
}
export const auCours = (f) => { ecouteurs.add(f); return () => ecouteurs.delete(f); }, neRienDire = () => ecouteurs.clear();
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && !arrete) { tour(5000); suivant(); } });

// entrer chez soi, ou en sortir : les prix d'exemple et les vrais ne se croisent jamais. connus : ceux que le portefeuille vient d'apporter
export function entrerVrai(connus = []) { if (!enReel(true)) return; oublierCours(); oublierDossiers(); oublierScores(); age.clear(); poserTaux({}); suivreTaux(); poserConnus(connus); }
export function poserConnus(l) { if (reel.oui) for (const { id, prix, jour } of l) { const a = actif(id); if (!a || !fini(prix) || (a.lu && Date.now() - a.lu < 2e4)) continue; const p = prix / (a.echelle || 1); if (a.deplus || a.monde === 'crypto') a.dec = decimales(a, p); if (a.prix !== p) { a.prix = p; bouger(id); } a.ancien = false; if (fini(jour)) a.v = jour; } }
export function sortirVrai() { arrete = true; clearTimeout(minuterie); if (enReel(false)) { oublierCours(); oublierDossiers(); oublierScores(); age.clear(); poserTaux(EXEMPLE); tauxLus = 0; } }
export { idDe, symboleDe };
