// Le compte réel, venu du serveur. (Le compte d'exemple de la visite reste dans espace/compte.js.)
// Les écrans changent l'objet c puis appellent garder(), comme dans la visite : ici, on compare avec ce que le serveur connaît, et seul ce qui a changé part.
// L'argent ne suit pas ce chemin : un achat, une vente, c'est le serveur qui les fait (donnees/actes.js).
import { actif, MONDES } from '../mondes.js';
import { rangement, confier } from '../espace/compte.js';
import { siennes, nette, saine } from '../espace/strategie.js';
import { appeler, envoyer, Refus } from './reseau.js';
import { getUser, refreshToken, sessionARenouveler } from '../../lib/auth.ts';
import { symboleDe, idDe, trouverTous } from './symboles.js';
import { poserConnus } from './cours.js';

let c = null, su = null, dire = () => {}, change = () => {}, minuteur = 0, marche = null, encore = false, rates = 0, refus = new Set(), lu = 0;
const dit = (x) => JSON.stringify(x ?? null), nombre = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const jourParis = (t = Date.now()) => new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(t);

/* ---------- du serveur vers la page ---------- */
const ech = (id) => actif(id)?.echelle || 1, divise = (v, e) => (nombre(v) === null ? null : v / e);
const ligne = (l) => { const id = idDe(l.symbol), e = ech(id); return { id, ids: l.ids, mise: l.mise, px: l.px / e, stop: divise(l.stop, e), but: divise(l.objectif, e), frais: l.frais || 0, taxe: l.taxe || 0, fraisVente: l.frais_vente || 0, fraisFixe: l.frais_fixe || 0, taxeRendue: l.taxe_rendue || 0, quantite: nombre(l.quantite), depuis: l.depuis, ...(l.dernier ? { dernier: { ...l.dernier, px: l.dernier.px / e } } : {}), ...(l.fin ? { fin: Date.parse(l.fin), miseFin: l.mise_fin } : {}), ...(l.echeance ? { echeance: l.echeance, vu: divise(l.prix, e) } : {}), ...(l.simple ? {} : { simple: false, sens: l.sens, levier: l.levier, liquidation: divise(l.liquidation, e), ...(l.decouvert ? { decouvert: true } : {}) }) }; };
// les espèces et les lignes changent ensemble : jamais l'une sans l'autre
export async function poserArgent(p) {
  await trouverTous([...p.lignes, ...p.fermees]); const cible = c; if (!cible) return; const lignes = p.lignes.filter((l) => l.symbol && l.mise > 0).map(ligne); // une ligne sans nom, ou sans un centime dedans, n'est pas une position
  cible.connus = p.lignes.filter((l) => l.symbol).map((l) => ({ id: idDe(l.symbol), prix: l.prix, jour: l.jour })); poserConnus(cible.connus);
  Object.assign(cible, { positions: lignes, especes: p.especes, matin: p.matin, achats: p.achats, realise: p.realise, depart: p.depart, fermees: p.fermees.filter((f) => f.symbol).map((f) => ({ ...f, id: idDe(f.symbol), n: f.id })), courbes: {} });
}
const MISSIONS = ['daily_lesson', 'daily_analysis', 'daily_scan'];
function traduire(e) {
  const p = e.profil, r = e.reglages, connus = MONDES.map((m) => m.id), mondes = (p.mondes || []).filter((x) => connus.includes(x)), jour = e.jour || { serie: 0, semaine: [], missions: [] };
  const l = [...(e.strategies || [])].reverse(), atelier = (s) => s.origine && !s.lecture_seule && saine(s.origine), miennes = l.filter(atelier), actives = miennes.findIndex((s) => s.active);
  const x = {
    v: 1, vrai: true, neuf: true, id: e.moi.id, pseudo: e.moi.prenom || 'Vous', email: e.moi.email, verifie: e.moi.email_verifie, admin: e.moi.admin, premium: e.moi.premium, cree: e.moi.cree_le,
    mondes: mondes.length ? mondes : ['europe'], ici: mondes[0] || 'europe', niveau: p.niveau ?? 0, but: p.but || 'comprendre', rythme: p.rythme || 'semaines', bienvenue: p.bienvenue_vue, inconnu: p.niveau === null || !mondes.length,
    positions: [], especes: 0, matin: 0, achats: 0, depart: 10000, fermees: [], courbes: {},
    lues: e.lecons ? [...e.lecons.lues] : [], cles: e.lecons ? e.lecons.cles : {}, suivis: (e.suivis || []).filter(Boolean).map(idDe), alertes: (e.alertes || []).filter((a) => a.symbol).map((a) => ({ id: idDe(a.symbol), n: a.id, px: a.prix / ech(idDe(a.symbol)), sens: a.sens })),
    missions: MISSIONS.map((id) => (jour.missions.some((m) => m.id === id && m.fait) ? 1 : 0)), serie: jour.serie || 0, semaine: jour.semaine, notes: (e.notes || []).map((n) => ({ n: n.id, q: n.q, t: n.t, j: n.j, s: n.s })),
    strategies: miennes.map((s) => ({ ...s.origine, nom: s.nom, veille: s.active, versions: s.origine.versions || 1, n: s.id, ...(s.surveillable === false ? { sourde: s.raison || '' } : {}) })), active: Math.max(0, actives >= 0 ? actives : miennes.length - 1), regleOn: actives >= 0, figees: l.filter((s) => !atelier(s)).map((s) => ({ n: s.id, nom: s.nom, active: s.active, raison: s.raison })),
    avis: e.avis || null, nonLues: e.notifications?.non_lues || 0, nonLus: e.messages?.non_lus || 0, limites: e.limites || {}, presse: 1, jeu: 1,
    taille: r.taille, vue: r.vue, couleur: r.couleur, foulard: r.foulard, larges: { ...r.larges }, graphe: r.graphe, rappels: [...r.rappels], vus: { ...r.vus }, seances: { ...r.seances }, connu: r.connu, pro: { ...r.profils }, gouts: { ...r.gouts },
    ...(r.marche ? { marche: r.marche } : {}), ...(r.motJour !== null ? { motJour: r.motJour } : {}), ...(r.encours ? { encours: r.encours } : {}), ...(r.jeu.n || r.jeu.cours ? { temps: r.jeu } : {}), brouillon: r.atelier.brouillon, reponses: r.atelier.reponses, phrase: r.atelier.phrase, blocs: r.blocs, questions: r.questions || [],
  };
  return x;
}

/* ---------- de la page vers le serveur ---------- */
const reglagesDe = (x) => ({ gouts: x.gouts || {}, taille: x.taille || 100, vue: x.vue || '', couleur: x.couleur || null, foulard: x.foulard || null, blocs: dit(x.blocs) === dit(rangement(x)) ? null : x.blocs, questions: (x.questions || []).slice(-60), larges: x.larges || {}, graphe: x.graphe || null, marche: x.marche || null, motJour: x.motJour ?? null, rappels: (x.rappels || []).slice(-30), encours: x.encours || null, vus: x.vus || {}, seances: x.seances || { n: 0, tout: 0, frais: 0 }, jeu: x.temps && typeof x.temps === 'object' ? { n: x.temps.n || 0, l: (x.temps.l || []).slice(0, 8), cours: x.temps.cours || null } : { n: 0, l: [], cours: null }, atelier: { brouillon: x.brouillon || null, reponses: x.reponses || null, phrase: x.phrase || null }, connu: !!x.connu, regleOn: !!x.regleOn, profils: x.pro || {} });
const profilDe = (x) => ({ niveau: x.niveau, rythme: x.rythme, but: x.but, mondes: [x.ici, ...x.mondes.filter((m) => m !== x.ici)], bienvenue_vue: !!x.bienvenue });
const regles = (s) => dit({ ...nette(s), veille: false }), parCle = (o) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, dit(v)]));
// ce que le serveur sait, relu dans c au moment où il l'apprend
const photo = () => ({ suivis: new Set(c.suivis), alertes: new Set(c.alertes.map((a) => a.n)), notes: new Set(c.notes.map((n) => n.n)), lues: new Set(c.lues), missions: [...c.missions], strategies: new Map(siennes(c).filter((s) => s.n).map((s) => [s.n, regles(s)])), veillee: siennes(c).find((s) => s.veille)?.n || null, reglages: parCle(reglagesDe(c)), profil: parCle(profilDe(c)), inconnu: c.inconnu, prenom: c.pseudo, avis: parCle(c.avis || {}) });

const passager = (e) => !(e instanceof Refus) || !e.statut || e.statut >= 500 || e.statut === 401 || (e.statut === 429 && !/^Limite/.test(e.message));
// Un envoi refusé pour de bon se défait à l'écran, et se dit ; un envoi perdu en route repartira.
async function tenter(f, defaire) { try { await f(); return true; } catch (e) { if (passager(e)) throw e; if (defaire) defaire(e); dire(e.message); change(); return false; } }
const garde = { garde: true };
const ETAPES = {
  suivis: () => { const la = new Set(c.suivis), s = su.suivis; return [
    ...[...la].filter((id) => !s.has(id)).reverse().map((id) => { s.add(id); return tenter(() => envoyer('/api/favorites', { symbol: symboleDe(id) }, garde).catch((e) => { if (e.statut !== 400 || !/Déjà/.test(e.message)) { s.delete(id); throw e; } }), () => { c.suivis = c.suivis.filter((x) => x !== id); }); }),
    ...[...s].filter((id) => !la.has(id)).map((id) => { s.delete(id); return tenter(() => appeler('/api/favorites/' + encodeURIComponent(symboleDe(id)), { methode: 'DELETE', ...garde }).catch((e) => { if (e.statut !== 404) { s.add(id); throw e; } })); })]; },
  alertes: () => { const la = new Set(c.alertes.map((a) => a.n)); return [
    ...c.alertes.filter((a) => !su.alertes.has(a.n) && !a.part).map((a) => { a.part = true; return tenter(() => envoyer('/api/alerts', { symbol: symboleDe(a.id), direction: a.sens === 'sur' ? 'above' : 'below', target: +(a.px * ech(a.id)).toPrecision(12) }, garde).then((r) => { a.n = r.id; su.alertes.add(r.id); }).finally(() => { delete a.part; }), () => { c.alertes = c.alertes.filter((x) => x !== a); }); }),
    ...[...su.alertes].filter((n) => n && !la.has(n)).map((n) => { su.alertes.delete(n); return tenter(() => appeler('/api/alerts/' + n, { methode: 'DELETE', ...garde }).catch((e) => { if (e.statut !== 404) { su.alertes.add(n); throw e; } })); })]; },
  notes: () => { const la = new Set(c.notes.map((n) => n.n)); return [
    ...c.notes.filter((n) => !su.notes.has(n.n) && !n.part).reverse().map((n) => { n.part = true; return tenter(() => envoyer('/api/espace/notes', { q: String(n.q || '').slice(0, 60), t: n.t, s: n.s || '' }, garde).then((r) => { n.n = r.note.id; su.notes.add(n.n); }).finally(() => { delete n.part; }), () => { c.notes = c.notes.filter((x) => x !== n); }); }),
    ...[...su.notes].filter((n) => n && !la.has(n)).map((n) => { su.notes.delete(n); return tenter(() => appeler('/api/espace/notes/' + n, { methode: 'DELETE', ...garde }).catch((e) => { if (e.statut !== 404) { su.notes.add(n); throw e; } })); })]; },
  lues: () => c.lues.filter((n) => !su.lues.has(n)).map((n) => { su.lues.add(n); return tenter(() => envoyer(`/api/learn/lessons/serie/lecon-${n}`, { quiz_score: c.notees?.[n] ?? null, note_courte: c.courtes?.[n] ?? null, entiere: !!c.entieres?.includes(n) }, garde).catch((e) => { su.lues.delete(n); throw e; })); }),
  missions: () => [[1, 'analysis_open'], [2, 'scanner_run']].filter(([i]) => c.missions[i] && !su.missions[i]).map(([i, action]) => { su.missions[i] = 1; return tenter(() => envoyer('/api/learn/progress/action', { action }, garde).catch((e) => { su.missions[i] = 0; throw e; })); }),
  // une stratégie part avant sa surveillance : on ne surveille que ce que le serveur connaît
  strategies: () => [(async () => {
    const l = siennes(c), gardees = new Set(l.map((s) => s.n).filter(Boolean));
    await Promise.all([...su.strategies.keys()].filter((n) => !gardees.has(n)).map((n) => { const avant = su.strategies.get(n); su.strategies.delete(n); if (su.veillee === n) su.veillee = null; return tenter(() => appeler('/api/strategies/' + n, { methode: 'DELETE', ...garde }).catch((e) => { if (e.statut !== 404) { su.strategies.set(n, avant); throw e; } })); }));
    for (const s of l) { const r = regles(s), connue = s.n && su.strategies.has(s.n); if ((connue && su.strategies.get(s.n) === r) || refus.has(r)) continue; await tenter(async () => { const x = await envoyer('/api/strategies', { origine: { ...nette(s), veille: false }, ...(connue ? { id: s.n } : {}) }, garde).catch((e) => { if (connue && e.code === 'introuvable') { su.strategies.delete(s.n); return envoyer('/api/strategies', { origine: { ...nette(s), veille: false } }, garde); } throw e; }); s.n = x.strategie.id; su.strategies.set(s.n, r); }, () => refus.add(r)); }
    const v = l.find((s) => s.veille && s.n), voulue = v ? v.n : null; if (voulue !== su.veillee && (voulue || su.strategies.has(su.veillee))) await tenter(async () => { await envoyer(`/api/strategies/${voulue || su.veillee}/activer`, { active: !!voulue }, garde); su.veillee = voulue; }, (e) => { if (v) { v.veille = false; if (l[c.active] === v) c.regleOn = false; if (e.code === 'non_surveillable') v.sourde = e.message; } });
  })()],
  reglages: () => { const r = parCle(reglagesDe(c)), p = parCle(profilDe(c)), a = parCle(c.avis || {}), neuf = (x, y) => Object.keys(x).filter((k) => x[k] !== y[k]), kr = neuf(r, su.reglages), ka = neuf(a, su.avis), nom = c.pseudo !== su.prenom; let kp = neuf(p, su.profil); if (su.inconnu && (kp.length || !c.inconnu)) { kp = Object.keys(p); su.inconnu = c.inconnu = false; } /* un compte qui n'avait pas répondu porte des valeurs de départ, inconnues du serveur : dès qu'il répond, tout part */ if (!kr.length && !kp.length && !ka.length && !nom) return [];
    const avant = { r: su.reglages, p: su.profil, a: su.avis, n: su.prenom }, lire = (x, k) => Object.fromEntries(k.map((y) => [y, JSON.parse(x[y])])), corps = { ...(kr.length ? { reglages: lire(r, kr) } : {}), ...(kp.length ? { profil: lire(p, kp) } : {}), ...(ka.length ? { avis: lire(a, ka) } : {}), ...(nom ? { prenom: c.pseudo } : {}) }; Object.assign(su, { reglages: r, profil: p, avis: a, prenom: c.pseudo });
    return [tenter(() => appeler('/api/espace', { methode: 'PUT', corps, garde: JSON.stringify(corps).length < 6e4 }).catch((e) => { if (passager(e)) Object.assign(su, { reglages: avant.r, profil: avant.p, avis: avant.a, prenom: avant.n }); throw e; }), (e) => { if (e.code === 'prenom_invalide') { c.pseudo = avant.n; su.prenom = avant.n; } })]; },
};
async function pousser() {
  clearTimeout(minuteur); minuteur = 0; if (!c || !su) return; if (marche) { encore = true; return marche; }
  marche = (async () => { let perdu = null; do { encore = false; const r = await Promise.allSettled(Object.values(ETAPES).flatMap((f) => (c && su ? f() : []))); perdu = r.find((x) => x.status === 'rejected')?.reason || null; } while (encore && !perdu && c); return perdu; })();
  const perdu = await marche; marche = null; if (!perdu) { if (rates > 1) dire('La connexion est revenue. Tout est enregistré.'); rates = 0; return; }
  if (!(perdu instanceof Refus)) console.error(perdu); if (perdu.statut === 401 || !c) return;
  rates++; if (rates === 2) dire('La connexion a coupé. Vos derniers changements partiront dès qu’elle revient.'); minuteur = setTimeout(pousser, Math.min(6e4, 1500 * 2 ** rates));
}
confier(() => { if (!minuteur) minuteur = setTimeout(pousser, 700); });
const partir = () => { if (minuteur) pousser(); };
if (typeof document !== 'undefined') { document.addEventListener('visibilitychange', () => { if (document.hidden) partir(); }); addEventListener('pagehide', partir); addEventListener('online', () => { if (rates) { rates = 1; pousser(); } }); }

/* ---------- la session ---------- */
// Une session ordinaire dure une heure : on la renouvelle tant que le site est ouvert, d'après l'âge du jeton. (Les autres pages du site font de même.)
let essai = 0; const renouveler = () => { if (!c || !sessionARenouveler() || Date.now() - essai < 3e5) return; essai = Date.now(); refreshToken(); }; // raté : on réessaie cinq minutes plus tard
if (typeof document !== 'undefined') { setInterval(renouveler, 6e4); document.addEventListener('visibilitychange', renouveler); }

/* ---------- venir, revenir ---------- */
// la venue du jour : comptée une fois, au jour de Paris ; la même clé que les autres pages du site
async function venir() { const jour = jourParis(), cle = `tdb_visite_du_jour_${c.id}`; try { if (localStorage.getItem(cle) === jour) return; localStorage.setItem(cle, jour); } catch { /* navigation privée : on signale quand même */ } const x = c; await envoyer('/api/learn/progress/action', { action: 'daily_login' }); await envoyer('/api/learn/progress/action', { action: 'login' }); const a = await appeler('/api/learn/aujourdhui'); if (c !== x) return; x.serie = a.serie; x.semaine = a.semaine.map((s) => !!s.venu); }
let jourLu = '';
async function lire() { const e = await appeler('/api/espace'); if (!e.moi || !e.profil || !e.reglages || !e.portefeuille) throw new Refus('Votre compte n’est pas arrivé en entier. Réessayez dans un instant.'); const l = [...(e.suivis || []), ...(e.alertes || []).map((a) => a.symbol), ...(e.strategies || []).flatMap((s) => s.origine?.actifs || []).map(symboleDe)].map((symbol) => ({ symbol })); await trouverTous([...l, ...e.portefeuille.lignes, ...e.portefeuille.fermees]); return e; }
async function prendre(e) { const x = traduire(e); if (c) { for (const k of Object.keys(c)) if (!(k in x)) delete c[k]; Object.assign(c, x); } else c = x; await poserArgent(e.portefeuille); c.blocs = Array.isArray(c.blocs) ? c.blocs : rangement(c); siennes(c); su = photo(); refus = new Set(); lu = Date.now(); jourLu = jourParis(); return c; }

export const compte = {
  la: () => !!c, get c() { return c; }, get lu() { return lu; },
  // la page qui parle et la page qui se redessine : posées par l'espace
  brancher(o) { if (o.dire) dire = o.dire; if (o.change) change = o.change; },
  charger: (() => { let enCours = null; return () => (enCours ||= (async () => { try { const e = await lire(); await prendre(e); renouveler(); venir().then(() => change('jour')).catch(() => {}); return c; } finally { enCours = null; } })()); })(),
  // relire le compte : ce qui attendait part d'abord, et ce qui change pendant la lecture n'est pas écrasé
  async relire() { if (!c) return null; if (minuteur || marche) await pousser(); if (minuteur || !c) return c; const e = await lire(); if (!c || minuteur || marche) return c; await prendre(e); return c; },
  // un onglet rouvert le lendemain, ou après une longue pause, se remet à jour
  vieux: (ms = 3e5) => !!c && (Date.now() - lu > ms || jourLu !== jourParis()),
  vider: () => pousser(),
  // la session ouverte dans ce navigateur est-elle encore la sienne ? Un autre onglet a pu en changer
  sien: () => !!c && getUser()?.id === c.id,
  oublier() { essai = 0; clearTimeout(minuteur); minuteur = 0; rates = 0; c = null; su = null; refus = new Set(); },
};
// une stratégie de l'ancien site, retirée pour de bon
export const retirerFigee = async (n) => { await appeler('/api/strategies/' + n, { methode: 'DELETE' }).catch((e) => { if (e.statut !== 404) throw e; }); if (c) c.figees = c.figees.filter((x) => x.n !== n); };
// un geste dont l'équipe compte le nombre, jamais le contenu
const faits = {}; export const signaler = (type) => { if (!c || faits[type] > Date.now() - 6e5) return; faits[type] = Date.now(); envoyer('/api/evenements', { type }, garde).catch(() => {}); };
