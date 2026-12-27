// Les titres de la presse, chez une vraie personne : ceux du serveur, tels quels, avec leur journal, leur heure et leur lien. Gardés dix minutes.
// Quand les journaux se taisent, on le dit : rien ne remplace un titre qui manque.
import { appeler } from './reseau.js';
import { catalogue } from './symboles.js';
import { apprendre } from '../espace/lecteur.js';
import { enPhrase } from '../imprevu.js';

const GARDE = 6e5, ENCORE = 6e4, AGE = 36 * 36e5, la = { l: null, luA: 0, jusqua: 0, rate: '', route: null, version: 0 }; let appris = false;
/** Où en est-on ? l : les titres, du plus récent au plus ancien, ou null. rate : ce qui a manqué, en une phrase. version : change quand le lecteur a appris des noms. */
export const presseRecue = () => ({ l: la.l && la.l.filter((x) => Date.now() - x.quand < AGE), luA: la.luA, rate: la.l && la.l.length ? '' : la.rate, version: la.version });
/** Faut-il encore attendre avant de montrer quelque chose ? */
export const presseAttendue = () => !la.rate && (!la.l || (Date.now() - la.luA > 2 * GARDE && Date.now() > la.jusqua));
// un titre arrive avec les guillemets et les apostrophes d'une machine : on lui rend ceux de l'imprimerie, sans toucher à un mot
const imprimer = (t) => t.replace(/["“”]([^"“”]+)["“”]/g, (_, d) => `«\u00a0${d.trim()}\u00a0»`).replace(/(?<=\p{L})'(?=\p{L})/gu, '’');
const propre = (x) => { const quand = Date.parse(x.heure); return /^https:\/\//.test(x.lien || '') && x.titre && quand ? { id: String(x.id), t: imprimer(String(x.titre)), source: String(x.source || ''), lien: x.lien, quand } : null; };
/** Relit la presse si elle a vieilli. encore : la personne le demande. */
export function lirePresse(encore) {
  if (Date.now() < la.jusqua && !(encore && la.rate)) return la.route || Promise.resolve();
  return la.route ||= Promise.all([appeler('/api/presse/matin'), appris ? null : catalogue().then((l) => { apprendre(l); appris = true; la.version++; }, () => { /* sans le catalogue, il lit les noms qu'il connaît déjà */ })]).then(([r]) => {
    const l = (r.titres || []).map(propre).filter(Boolean).sort((a, b) => b.quand - a.quand);
    Object.assign(la, { l, luA: Date.parse(r.lu_a) || Date.now(), jusqua: Date.now() + (l.length ? GARDE : ENCORE), rate: l.length ? '' : 'Aucun titre reçu. Les journaux ne répondent pas pour l’instant.' });
  }, (e) => { la.jusqua = Date.now() + ENCORE; if (!la.l) la.rate = enPhrase(e); }).finally(() => { la.route = null; });
}
const signe = () => `${la.l ? la.l.map((x) => x.id).join() : ''}|${la.rate}|${la.version}|${presseAttendue()}`;
/** Tant que l'écran est là et sous les yeux, la presse se relit ; f est appelée quand ce qu'il montre a changé. Rend le ménage. */
export function suivrePresse(el, f) { let vu = signe(); const aller = () => { if (document.hidden) return; lirePresse().then(() => { const s = signe(); if (s === vu || !el.isConnected) return; vu = s; f(); }); }, h = setInterval(() => (el.isConnected ? aller() : clearInterval(h)), ENCORE); aller(); return () => clearInterval(h); }
