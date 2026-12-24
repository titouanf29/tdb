// Les vrais prix du passé, chargés seulement quand on remonte le temps. Le site les demande à son serveur ; la page seule les a dans un petit fichier par marché (scripts/prix.py).
import { brancher } from './moteur.js';
import { seule } from '../adresses.js';
import { appeler } from '../donnees/reseau.js';

const SIGNES = Array.from({ length: 92 }, (_, i) => String.fromCharCode(35 + i)).filter((c) => c !== "'" && c !== '\\').join(''), RANG = new Map([...SIGNES].map((c, i) => [c, i])), JOUR = 864e5;
/* de : le premier an proposé. titre : ce que l'on dit de lui. source : d'où viennent les prix. dec : les décimales du prix, selon sa hauteur */
export const PASSES = {
  or: { de: 2007, source: 'Or à New York, contrat à terme, cours de clôture', dec: () => 0 },
  btc: { de: 2015, source: 'Bitcoin en dollars, à minuit, temps universel', dec: () => 0 },
  cac: { de: 2007, source: 'CAC 40 à la clôture de Paris, sans les dividendes', dec: () => 0 },
  aapl: { de: 2007, source: 'Apple à la clôture de New York, corrigé des divisions d’actions, sans les dividendes', dec: () => 2 },
  eurusd: { de: 2007, source: 'Euro en dollars, cours du jour de la Banque centrale européenne', dec: () => 4 },
};
// on relit l'écriture serrée : l'écart avec la veille, l'ouverture, puis ce qui dépasse en haut et en bas
export function deplier(d) {
  const t = [], o = [], h = [], l = [], c = [], p = d.p, zag = (v) => (v & 1 ? -(v + 1) / 2 : v / 2), trous = new Set(); let k = 0, avant = 0, u = 1, e = 0, s = 0; for (const x of d.trous) trous.add(s += x);
  const lire = () => { let v = 0, m = 1; for (;;) { const r = RANG.get(p[k++]); if (r < 45) return v + r * m; v += (r - 45) * m; m *= 45; } }; const j0 = Date.parse(d.de + 'T00:00:00Z');
  for (let j = 0, i = 0; k < p.length; j++) {
    const jour = j0 + j * JOUR; if ((!d.tous && [0, 6].includes(new Date(jour).getUTCDay())) || trous.has(j)) continue;
    if (e < d.ech.length && d.ech[e][0] === i) { const v = d.ech[e++][1]; avant = Math.round(avant * u / v); u = v; }
    const C = avant + zag(lire()), O = avant + zag(lire()), H = Math.max(O, C) + lire(), B = Math.min(O, C) - lire(), r = (x) => +(x * u).toFixed(4); t.push(jour); o.push(r(O)); h.push(r(H)); l.push(r(B)); c.push(r(C)); avant = C; i++;
  }
  return { o, h, l, c, v: null, t, n: c.length };
}
const lus = new Map(), fichier = (id) => './prix-' + id + '.js', chercher = (id) => (seule ? import(fichier(id)).then((m) => m.default) : appeler('/api/temps/' + id));
export function passe(id) { if (!lus.has(id)) lus.set(id, chercher(id).then(deplier, (e) => { lus.delete(id); throw e; })); return lus.get(id); }
// la place du premier jour de bourse d'une année, ou de n'importe quelle date
export const placeDe = (S, quand) => { let a = 0, b = S.n - 1; while (a < b) { const m = (a + b) >> 1; if (S.t[m] < quand) a = m + 1; else b = m; } return a; };
export const debutAn = (S, an) => placeDe(S, Date.UTC(an, 0, 1));
// un morceau de passé que le moteur peut lire comme n'importe quel actif : « or@… »
export function prete(id, S, fin) { const cle = `${id}@${fin}`, n = Math.min(S.n, fin); brancher(cle, { o: S.o.slice(0, n), h: S.h.slice(0, n), l: S.l.slice(0, n), c: S.c.slice(0, n), v: null, t: S.t.slice(0, n), n }); return cle; }
