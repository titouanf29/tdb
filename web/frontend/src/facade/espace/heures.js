// Quand chaque monde est ouvert. Les séances sont celles du site (lib/seances.ts), lues à l'heure de Paris : l'heure d'été américaine, le dimanche soir des devises, les jours fériés et les demi-journées compris.
import { placesDe, fermeture, prochaineOuverture, jourFerme, jourRaccourci } from '../../lib/seances.ts';
import { reel, actif, heureParis } from '../mondes.js';

const MIN = 6e4, HEURE = 36e5, JOUR = 864e5, // l'Asie, ce sont cinq places : elle cote dès que Tokyo ouvre, et jusqu'à ce que Bombay ferme
  TEMOINS = { europe: ['AI.PA'], usa: ['AAPL'], or: ['GC=F'], devises: ['EURUSD=X'], asie: ['7203.T', '0700.HK', '005930.KS', '600519.SS', 'RELIANCE.NS'] };
export const minuit = (t) => Math.floor((t - heureParis(t) * HEURE) / MIN + 1e-6) * MIN; const midi = (t) => minuit(t) + 12 * HEURE; // à midi, la séance du jour est la même pour toutes les places
export const places = (m) => (TEMOINS[m.id] || []).flatMap(placesDe);
/** La fête qui ferme toutes ces places ce jour-là, à midi : { nom }, ou null. Et celle qui raccourcit la journée, quand il n'y a qu'une place. */
export const feteDe = (p, la) => { const l = p.map((x) => jourFerme(x, la)); return l.length && l.every(Boolean) ? l[0] : null; }, courtDe = (p, la) => (p.length === 1 ? jourRaccourci(p[0], la) : null);
const duree = (ms) => { const m = Math.max(1, Math.round(ms / MIN)); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }), NOM = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' }), leJour = ((f) => (t) => f.format(t).replace(/^1 /, '1er '))(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: 'numeric', month: 'long' }));
/** Le numéro du jour, à Paris : la bougie d'un jour porte le même, une fois divisée par sa durée. */
export const quantieme = (t) => Date.parse(DATE.format(t)) / JOUR; const dans = (t, la) => quantieme(t) - quantieme(la); // en jours, à Paris

const reprise = (o, j) => (j <= 1 ? 'demain' : j < 7 ? NOM.format(o) : 'le ' + leJour(o)); // au-delà d'une semaine, « lundi » ferait revenir trop tôt
/** « aujourd'hui », « demain », « lundi », « le 4 janvier » : ce jour-là, vu d'aujourd'hui. */
export const jourVu = (t, la = Date.now()) => ((j) => (j ? reprise(t, j) : 'aujourd’hui'))(dans(t, la));

// Une fermeture que le calendrier ignore (deuil national, panne) : si, une demi-heure après l'ouverture, aucun prix du monde ne porte la date du jour, c'est que la Bourse dort.
function imprevu(m, t, depuis) {
  if (!reel.oui || !['europe', 'usa', 'asie'].includes(m.id) || t - depuis < 30 * MIN) return false;
  const l = m.actifs.map(actif).filter((a) => a.jour && a.lu > t - 10 * MIN); return l.length > 1 && l.every((a) => a.jour / JOUR < quantieme(t));
}
/** Ouvert, fermé, et dans combien de temps ça change : { oui, dit }. Un jour de fête : { fete, reprise } en plus, pour le dire en deux phrases. */
export function ouverture(m, t = Date.now()) {
  const p = places(m); if (!p.length) return { oui: true, dit: 'Ouvert, toujours' }; const f = fermeture(p, t);
  if (f && !imprevu(m, t, prochaineOuverture(p, t - 14 * HEURE))) { const pause = prochaineOuverture(p, f) - f; return { oui: true, dit: f - t > 12 * HEURE || pause <= 2 * HEURE ? 'Ouvert' : `Ouvert encore ${duree(f - t)}` }; } // l'heure de pause de la nuit n'est pas une fermeture
  const o = prochaineOuverture(p, f || t), j = dans(o, t); if (!f && (!j || o - t < 6 * HEURE)) return { oui: false, dit: `Ouvre dans ${duree(o - t)}` }; const fete = feteDe(p, midi(t)); return { oui: false, dit: `Fermé${fete ? ` aujourd’hui : ${fete.nom}` : ''}, reprise ${reprise(o, j)}`, ...(fete ? { fete: fete.nom, reprise: reprise(o, j) } : {}) };
}
/** Ce que ce jour a de particulier pour ces places, en une phrase : « Aujourd’hui, c’est fermé : Noël. » Vide un jour ordinaire. */
export function exceptionDe(p, t = Date.now()) {
  if (!p.length) return ''; const fete = feteDe(p, midi(t)), court = courtDe(p, midi(t)), l = court ? plagesDes(p, t) : [];
  if (fete) return `Aujourd’hui, c’est fermé : ${fete.nom}.`; return court && l.length ? `Aujourd’hui, de ${h(l[0][0])} à ${h(l[l.length - 1][1])} : ${court.nom}.` : '';
}
export const exception = (m, t = Date.now()) => exceptionDe(places(m), t);
// Les heures d'ouverture d'un jour, de 0 à 24, à Paris. Rien si tout est fermé ce jour-là.
function duJour(p, t0) { const l = [], fin = t0 + JOUR; for (let t = t0, n = 0; t < fin && n < 9; n++) { const f = fermeture(p, t); if (f) { l.push([t, Math.min(f, fin)]); t = f; } else { const o = prochaineOuverture(p, t); if (o >= fin) break; t = o; } } return l.map(([a, b]) => [(a - t0) / HEURE, (b - t0) / HEURE]); }
/** Les heures d'ouverture d'une ou de plusieurs places, ce jour-là. Aucune place : ouvert jour et nuit. */
export const plagesDes = (p, t = Date.now()) => (p.length ? duJour(p, minuit(t)) : [[0, 24]]);
export const plagesDe = (m, t = Date.now()) => plagesDes(places(m), t);
// un jour comme les autres : aujourd'hui, ou le prochain jour ni férié ni raccourci. C'est lui que montre le cadran.
export function journeeDe(m, t = Date.now()) { const p = places(m); if (!p.length) return [[0, 24]]; for (let k = 0, t0 = minuit(t); k < 20; k++, t0 = minuit(t0 + 36 * HEURE)) { // + 36 h : le lendemain midi, même la nuit où l'heure change
    const la = t0 + 12 * HEURE, j = new Date(la).getUTCDay(); if (j > 0 && j < 6 && !p.some((x) => jourFerme(x, la) || jourRaccourci(x, la))) { const l = duJour(p, t0); if (l.length) return l; } } return m.plages; }
// la dernière séance de cet actif est-elle celle d'aujourd'hui ? Le samedi, « aujourd'hui » serait faux. Et sinon, quel jour c'était.
export const duJourMeme = (a, t = Date.now()) => !reel.oui || !a.jour || a.jour / JOUR >= quantieme(t);
export const nomDuJour = (a) => (a.jour ? new Date(a.jour).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long' }) : '');
/** 15,5 : « 15 h 30 ». */
export const h = (x) => { const m = Math.round(x * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
// l'horaire en une ligne. Celui de New York change deux fois par an de ce côté-ci de l'océan : il se calcule.
export const horaireDuJour = (m, t = Date.now()) => { const p = places(m), court = courtDe(p, midi(t)), l = court ? plagesDes(p, t) : []; return l.length ? `${h(l[0][0])} à ${h(l[l.length - 1][1])}, ${court.nom}` : horaireDe(m); };
export const horaireDe = (m) => { if (!['europe', 'usa', 'asie'].includes(m.id)) return m.horaire; const l = journeeDe(m); return `${h(l[0][0])} à ${h(l[l.length - 1][1])}`; };
