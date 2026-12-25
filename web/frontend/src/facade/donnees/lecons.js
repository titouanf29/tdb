// Les leçons chez la vraie personne : le texte entier et ses cinq questions, la note gardée, et la journée (points, niveau, missions).
// Le texte vient de src/lib/cours, comme la page /lecon/N (voir scripts/facade.mjs) : un petit fichier par leçon, lu quand on l'ouvre.
import { ENTIERES } from './_cours.js';
import { appeler, envoyer } from './reseau.js';

export const entiere = (n) => ENTIERES[n]().then((m) => m.default);

const cle = (n) => `serie/lecon-${n}`, connue = (c, n) => c.cles?.[cle(n)]?.quiz_score ?? null;
/** La meilleure note, de 0 à 100, ou rien si les questions n'ont jamais été faites. */
export const noteDe = (c, n) => { const a = connue(c, n), b = c.notees?.[n] ?? null; return a === null ? b : b === null ? a : Math.max(a, b); };
/** La même, dite comme sur une copie : « 4 sur 5 ». */
export const surCinq = (v) => Math.round(v / 20);
/** Quand la leçon a été lue, si on le sait. */
export const lueLe = (c, n) => { const t = c.cles?.[cle(n)]?.completed_at, d = t ? new Date(/Z|[+-]\d\d:?\d\d$/.test(t) ? t : t.replace(' ', 'T') + 'Z') : null; return d && !isNaN(d) ? d : null; };

/** Range une note. Une leçon pas encore lue le devient, et sa note part avec elle ; pour une leçon déjà lue, la note part seule : si elle ne passe pas, l'appel échoue et l'écran le dit. */
export async function garderNote(ctx, n, v) {
  const c = ctx.c, avant = noteDe(c, n); (c.notees ||= {})[n] = Math.max(v, avant ?? 0);
  if (!c.lues.includes(n)) { c.lues.push(n); c.missions[0] = 1; ctx.garder(); ctx.signaler?.('lecon'); return; }
  ctx.garder(); if (c.vrai && (avant === null || v > avant)) await envoyer('/api/learn/lessons/' + cle(n), { quiz_score: v }, { garde: true });
}

// La journée, telle que le serveur la compte. Ce que l'on vient de faire ici est peut-être encore en route : une mission cochée le reste.
const RANG = { daily_lesson: 0, daily_analysis: 1, daily_scan: 2 }; let vue = null;
export const journeeVue = () => vue;
export async function lireJournee(c) {
  const j = await appeler('/api/learn/aujourdhui'); for (const m of j.missions || []) if (m.fait && m.id in RANG) c.missions[RANG[m.id]] = 1;
  if (j.serie) c.serie = j.serie; if (Array.isArray(j.semaine)) c.semaine = j.semaine.map((x) => !!x.venu); return vue = { niveau: j.niveau, points: j.xp_niveau, sur: j.xp_par_niveau };
}
