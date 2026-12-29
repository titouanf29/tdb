// La courbe du portefeuille, en vrais points. La journée se calcule ici, avec les cours de cinq minutes de ce que l'on possède ; le reste vient du serveur, un point par soir.
import { actif } from '../mondes.js';
import { recue } from '../espace/moteur.js';
import { appeler } from './reseau.js';
import { lireBougies } from './cours.js';

const PARIS = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }), jourDe = (t) => PARIS.format(t);
// minuit à Paris, ce jour-ci
const minuit = () => { const n = Date.now(), p = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(n), v = (k) => +p.find((x) => x.type === k).value; return n - ((v('hour') % 24) * 3600 + v('minute') * 60 + v('second')) * 1000 - (n % 1000); };
async function laJournee(c) {
  const t0 = minuit(), l = c.positions; if (!l.length || c.fermees.some((f) => f.le && Date.parse(f.le) >= t0)) return { v: [c.matin], t: [t0] }; // une vente aujourd'hui : on ne connaît que ce matin et maintenant
  await lireBougies(l.map((p) => [p.id, 'f'])); const S = l.map((p) => recue(p.id, 'f')); if (S.some((s) => !s)) return { v: [c.matin], t: [t0] };
  let T = [...new Set(S.flatMap((s) => s.t.filter((t) => t >= t0)))].sort((a, b) => a - b); if (T.length > 120) { const k = Math.ceil(T.length / 120); T = T.filter((_, i) => i % k === 0); }
  const ou = S.map(() => 0), depuis = l.map((p) => Date.parse(p.depuis) || 0), v = T.map((t) => c.especes + l.reduce((s, p, k) => { const x = S[k]; while (ou[k] < x.n - 1 && x.t[ou[k] + 1] <= t) ou[k]++; if (depuis[k] > t || x.t[ou[k]] > t || !(p.px > 0)) return s + p.mise; const r = x.c[ou[k]] / p.px; return s + (p.simple === false ? Math.max(0, p.mise * (1 + (p.sens === 'SHORT' ? -1 : 1) * (p.levier || 1) * (r - 1))) : p.mise * r); }, 0));
  return { v: [c.matin, ...v], t: [t0, ...T.map((t) => t + 3e5)] };
}
const DE = { s: 's', m: 'm', t: 'tout' }, VIE = { j: 12e4, s: 6e5, m: 6e5, t: 6e5 };
// rend true si de nouveaux points sont arrivés
export async function lireCourbe(c, k) {
  const deja = c.courbes[k]; if (deja && Date.now() - deja.lu < VIE[k]) return false; const ou = c.courbes; let r;
  if (k === 'j') r = await laJournee(c); else { const x = await appeler('/api/espace/valeur?periode=' + DE[k]), p = x.points.slice(0, -1); r = { v: p.map((y) => y.v), t: p.map((y) => Date.parse(y.j + 'T17:00:00Z')), sans: (x.sans_cours || []).map((s) => actif(s)?.n || s) }; if (x.depuis && p.length && p[0].j <= x.depuis && Math.abs(p[0].v - x.depart) > .004) { r.v.unshift(x.depart); r.t.unshift(r.t[0] - 36e6); } } // l'histoire entière commence avec l'argent de départ : le premier soir, les premiers frais étaient déjà passés
  if (c.courbes !== ou) return false; r.lu = Date.now(); c.courbes[k] = r; return true; // un achat est passé entre-temps : ces points ne valent plus
}
export { jourDe };
