// Quand chaque monde est ouvert. Les séances sont celles du site (lib/seances.ts), lues à l'heure de Paris : l'heure d'été américaine et le dimanche soir des devises compris.
import { placesDe, fermeture, prochaineOuverture } from '../../lib/seances.ts';
import { reel, actif, heureParis } from '../mondes.js';

const MIN = 6e4, HEURE = 36e5, JOUR = 864e5, TEMOINS = { europe: 'AI.PA', usa: 'AAPL', or: 'GC=F', devises: 'EURUSD=X', asie: '7203.T' };
export const places = (m) => (TEMOINS[m.id] ? placesDe(TEMOINS[m.id]) : []);
const duree = (ms) => { const m = Math.max(1, Math.round(ms / MIN)); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
const DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }), NOM = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', weekday: 'long' });
const quantieme = (t) => Date.parse(DATE.format(t)) / JOUR, dans = (t, la) => quantieme(t) - quantieme(la); // en jours, à Paris

// Un jour férié ne se lit pas dans l'horaire : si, une demi-heure après l'ouverture, aucun prix du monde ne porte la date du jour, c'est que la Bourse dort.
function ferie(m, t, depuis) {
  if (!reel.oui || !['europe', 'usa', 'asie'].includes(m.id) || t - depuis < 30 * MIN) return false;
  const l = m.actifs.map(actif).filter((a) => a.jour && a.lu > t - 10 * MIN); return l.length > 1 && l.every((a) => a.jour / JOUR < quantieme(t));
}
/** Ouvert, fermé, et dans combien de temps ça change : { oui, dit } */
export function ouverture(m, t = Date.now()) {
  const p = places(m); if (!p.length) return { oui: true, dit: 'Ouvert, toujours' }; const f = fermeture(p, t);
  if (f && !ferie(m, t, prochaineOuverture(p, t - 14 * HEURE))) { const pause = prochaineOuverture(p, f) - f; return { oui: true, dit: f - t > 12 * HEURE || pause <= 2 * HEURE ? 'Ouvert' : `Ouvert encore ${duree(f - t)}` }; } // l'heure de pause de la nuit n'est pas une fermeture
  const o = prochaineOuverture(p, f || t), j = dans(o, t); if (!f && (!j || o - t < 6 * HEURE)) return { oui: false, dit: `Ouvre dans ${duree(o - t)}` }; return { oui: false, dit: `Fermé, reprise ${j <= 1 ? 'demain' : NOM.format(o)}` };
}
// Les heures d'ouverture d'un jour, de 0 à 24, à Paris. Rien si tout est fermé ce jour-là.
function duJour(p, t0) { const l = [], fin = t0 + JOUR; for (let t = t0, n = 0; t < fin && n < 9; n++) { const f = fermeture(p, t); if (f) { l.push([t, Math.min(f, fin)]); t = f; } else { const o = prochaineOuverture(p, t); if (o >= fin) break; t = o; } } return l.map(([a, b]) => [(a - t0) / HEURE, (b - t0) / HEURE]); }
const minuit = (t) => Math.floor((t - heureParis(t) * HEURE) / MIN + 1e-6) * MIN;
export const plagesDe = (m, t = Date.now()) => { const p = places(m); return p.length ? duJour(p, minuit(t)) : [[0, 24]]; };
// un jour comme les autres : aujourd'hui, ou le prochain jour ouvert en entier. C'est lui que montre le cadran.
export function journeeDe(m, t = Date.now()) { const p = places(m); if (!p.length) return [[0, 24]]; for (let k = 0, t0 = minuit(t); k < 7; k++, t0 += JOUR) { const j = new Date(t0 + 12 * HEURE).getUTCDay(); if (j > 0 && j < 6) { const l = duJour(p, t0); if (l.length) return l; } } return m.plages; }
// la dernière séance de cet actif est-elle celle d'aujourd'hui ? Le samedi, « aujourd'hui » serait faux. Et sinon, quel jour c'était.
export const duJourMeme = (a, t = Date.now()) => !reel.oui || !a.jour || a.jour / JOUR >= quantieme(t);
export const nomDuJour = (a) => (a.jour ? new Date(a.jour).toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long' }) : '');
const h = (x) => { const m = Math.round(x * 60); return `${Math.floor(m / 60)} h${m % 60 ? ' ' + String(m % 60).padStart(2, '0') : ''}`; };
// l'horaire en une ligne. Celui de New York change deux fois par an de ce côté-ci de l'océan : il se calcule.
export const horaireDe = (m) => { if (m.id !== 'europe' && m.id !== 'usa') return m.horaire; const l = journeeDe(m); return `${h(l[0][0])} à ${h(l[l.length - 1][1])}`; };
