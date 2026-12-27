// Les leçons chez la vraie personne : le texte entier et ses cinq questions, les deux notes gardées, et la journée (points, niveau, missions).
// Le texte vient de src/lib/cours, comme la page /lecon/N (voir scripts/facade.mjs) : un petit fichier par leçon, lu quand on l'ouvre.
//
// Une leçon se lit en deux fois : l'essentiel, ici (trois questions), puis la leçon entière (cinq questions, sur /lecon/N ou dans la leçon en texte).
// Chacune a sa note. « lue » veut dire que l'essentiel l'est ; « entière », que tout le texte l'a été.
import { ENTIERES } from './_cours.js';
import { appeler, envoyer } from './reseau.js';

export const entiere = (n) => ENTIERES[n]().then((m) => m.default);

const cle = (n) => `serie/lecon-${n}`, su = (c, n, quoi) => c.cles?.[cle(n)]?.[quoi] ?? null, mieux = (a, b) => (a === null ? b : b === null ? a : Math.max(a, b));
/** La meilleure note aux cinq questions de la leçon entière, de 0 à 100, ou rien si elles n'ont jamais été faites. */
export const noteDe = (c, n) => mieux(su(c, n, 'quiz_score'), c.notees?.[n] ?? null);
/** La même, dite comme sur une copie : « 4 sur 5 ». */
export const surCinq = (v) => Math.round(v / 20);
/** La meilleure note aux trois questions de l'essentiel, et la même, sur trois. */
export const noteCourte = (c, n) => mieux(su(c, n, 'note_courte'), c.courtes?.[n] ?? null);
export const surTrois = (v) => Math.round(v * 3 / 100);
/** La leçon entière a-t-elle été lue ? */
export const entiereLue = (c, n) => !!su(c, n, 'entiere_le') || !!c.entieres?.includes(n);
/** Quand la leçon a été lue, si on le sait. */
export const lueLe = (c, n) => { const t = c.cles?.[cle(n)]?.completed_at, d = t ? new Date(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : t.replace(' ', 'T') + 'Z') : null; return d && !isNaN(d) ? d : null; };

// Une leçon pas encore lue le devient, et ce que l'on en sait part avec elle (compte.js). Pour une leçon déjà lue, l'envoi part seul : s'il ne passe pas, l'appel échoue et l'écran le dit.
async function garder(ctx, n, corps) {
  const c = ctx.c; if (!c.lues.includes(n)) { c.lues.push(n); c.missions[0] = 1; ctx.garder(); ctx.signaler?.('lecon'); return; }
  ctx.garder(); if (c.vrai && corps) await envoyer('/api/learn/lessons/' + cle(n), corps, { garde: true });
}
const cocher = (c, n) => { const deja = entiereLue(c, n); if (!deja) (c.entieres ||= []).push(n); return deja; };
/** Range une note, de 0 à 100 : celle de l'essentiel, ou celle de la leçon entière, qui la dit lue du même coup. */
export function garderNote(ctx, n, v, toute = false) {
  const c = ctx.c, avant = toute ? noteDe(c, n) : noteCourte(c, n), neuve = avant === null || v > avant, sac = toute ? 'notees' : 'courtes', deja = toute ? cocher(c, n) : true; (c[sac] ||= {})[n] = Math.max(v, avant ?? 0);
  return garder(ctx, n, !neuve && deja ? null : toute ? { quiz_score: v, entiere: true } : { note_courte: v, entiere: false });
}
/** La leçon entière est lue, sans ses questions. */
export function garderEntiere(ctx, n) { return cocher(ctx.c, n) ? Promise.resolve() : garder(ctx, n, { entiere: true }); }
/** L'envoi n'est pas parti : on oublie ce qui n'a pas été gardé, pour pouvoir recommencer. */
export function oublierNote(c, n, toute) { const sac = toute ? 'notees' : 'courtes'; if (c[sac]) delete c[sac][n]; if (toute && c.entieres) c.entieres = c.entieres.filter((x) => x !== n); }

// La journée, telle que le serveur la compte. Ce que l'on vient de faire ici est peut-être encore en route : une mission cochée le reste.
const RANG = { daily_lesson: 0, daily_analysis: 1, daily_scan: 2 }; let vue = null;
export const journeeVue = () => vue;
export async function lireJournee(c) {
  const j = await appeler('/api/learn/aujourdhui'); for (const m of j.missions || []) if (m.fait && m.id in RANG) c.missions[RANG[m.id]] = 1;
  if (j.serie) c.serie = j.serie; if (Array.isArray(j.semaine)) c.semaine = j.semaine.map((x) => !!x.venu); return vue = { niveau: j.niveau, points: j.xp_niveau, sur: j.xp_par_niveau };
}
