// score.mjs : le score de Nord, relu dans Node : le chiffre, les mots, et les phrases de ses douze signes. node essais/score.mjs [phrases]
import { AVERTIR, AVERTIR_COURT, CLES, MESURE, compteDit, dansCeSens, direRoue, direSens, scoreDe } from '../src/facade/espace/score-dit.js';
import { COMMENT, FAMILLES, QUESTIONS, direFamilles, direSignes } from '../src/facade/espace/score-mots.js';

let bonnes = 0, ratees = 0; const voir = (quoi, vrai, vu) => { if (vrai) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n   vu  ${vu}`); } return vrai; };
const FAUX = /undefined|null|NaN|Infinity|\[object|[\u2013\u2014]|  |\bEUR\b|[?!]{2}|, ,|\.\./, CONSEIL = /\b(achetez|vendez|il faut|opportunité|à coup sûr|garanti|va monter|va baisser|montera|baissera)\b/i, dites = new Set();
const lire = (ou, t) => { dites.add(t); voir(`${ou} : une phrase`, typeof t === 'string' && t.length > 8 && /^[A-ZÀÉÊÎ«+−\d]/.test(t) && /[.»]$/.test(t) && !FAUX.test(t) && !CONSEIL.test(t), t); };

/* 1. le chiffre : 50 quand tout s'annule, 100 quand tout va du même côté, et le même des deux côtés */
const S = (h, b, n, r = 0) => '+'.repeat(h) + '-'.repeat(b) + '0'.repeat(n) + '.'.repeat(r), T = (s) => scoreDe(s);
voir('douze vers la hausse : 100', T(S(12, 0, 0)).v === 100 && T(S(12, 0, 0)).sens === 'hausse', JSON.stringify(T(S(12, 0, 0)))); voir('douze vers la baisse : 100', T(S(0, 12, 0)).v === 100 && T(S(0, 12, 0)).sens === 'baisse', JSON.stringify(T(S(0, 12, 0))));
for (const [h, b] of [[0, 0], [3, 3], [6, 6]]) voir(`${h} de chaque côté : 50, partagé`, T(S(h, b, 12 - h - b)).v === 50 && T(S(h, b, 12 - h - b)).sens === 'plat', JSON.stringify(T(S(h, b, 12 - h - b))));
for (const s of ['', null, undefined, S(3, 2, 2, 5)]) voir(`trop peu de signes (${s}) : pas de score`, T(s) === null, JSON.stringify(T(s)));
for (let h = 0; h <= 12; h++) for (let b = 0; h + b <= 12; b++) for (let r = 0; r <= Math.min(4, 12 - h - b); r++) {
  const s = T(S(h, b, 12 - h - b - r, r)), e = T(S(b, h, 12 - h - b - r, r)), ou = `${h} hausse, ${b} baisse, ${r} inconnus`;
  if (!voir(`${ou} : un score`, s && e, String(s))) continue;
  voir(`${ou} : de 50 à 100, entier`, s.v >= 50 && s.v <= 100 && Number.isInteger(s.v), s.v); voir(`${ou} : le miroir a le même chiffre`, s.v === e.v, `${s.v} et ${e.v}`); voir(`${ou} : le sens suit les signes`, s.sens === 'plat' ? s.v < 60 : (s.sens === 'hausse') === (h > b), s.sens);
  for (const x of [compteDit(s), direRoue(s), direSens(s, 'hausse'), direSens(s, 'baisse'), s.mot, s.court, s.dit]) voir(`${ou} : des mots justes`, typeof x === 'string' && x.length > 3 && !FAUX.test(x) && !CONSEIL.test(x), x);
  voir(`${ou} : dans un sens et dans l’autre, ça fait 100`, dansCeSens(s, 'hausse') + dansCeSens(s, 'baisse') === 100, `${dansCeSens(s, 'hausse')} et ${dansCeSens(s, 'baisse')}`);
}

/* 2. les phrases : chaque signe, chaque réponse, avec sa mesure et sans (la page publique ne reçoit que les signes), dans les deux calendriers */
const VALEURS = { m20: 2.71, m50: 4.4, m200: 15.52, croise: 11.6, semaines: 3.2, sommets: 1, rsi: 57.4, macd: .234, mois: 3.24, volume: 58.3, force: 6.4, annee: 81.6 };
for (const monde of ['usa', 'crypto']) for (const repere of ['le S&P 500', null]) for (const m of ['+', '-', '0', '.']) for (const avec of [true, false]) {
  const signe = m === '-' ? -1 : 1, d = { signes: m.repeat(12), valeurs: avec ? Object.fromEntries(Object.entries(VALEURS).map(([k, v]) => [k, ['rsi', 'volume', 'annee'].includes(k) ? (m === '-' ? 100 - v : v) : signe * v])) : {} }, L = direSignes(d, { monde, repere });
  voir('douze signes, dans l’ordre', L.map((x) => x.cle).join() === CLES.join(), L.map((x) => x.cle).join());
  for (const x of L) { const ou = `${x.cle} « ${m} »${avec ? '' : ', sans mesure'}`; lire(ou, x.simple); lire(`${ou}, les bases`, x.base); voir(`${ou} : une valeur courte`, x.valeur.length < 13 && !FAUX.test(x.valeur) && (avec || m === '.' || x.cle === 'sommets' || x.valeur === ''), x.valeur); if (!avec) voir(`${ou} : pas de chiffre inventé`, !/\d %|\d points/.test(x.simple), x.simple); }
}
/* 3. les quatre familles : toutes les façons de répondre à trois questions */
const M = ['+', '-', '0', '.'];
for (const monde of ['europe', 'crypto']) for (const a of M) for (const b of M) for (const c of M) { const F = direFamilles({ signes: (a + b + c).repeat(4), valeurs: {} }, { monde, repere: 'l’Euro Stoxx 50' }); voir('quatre familles', F.length === 4 && F.every((f) => f.signes.length === 3 && ['hausse', 'baisse', 'plat'].includes(f.sens)), JSON.stringify(F.map((f) => [f.id, f.sens]))); for (const f of F) lire(`${f.id} « ${a}${b}${c} »`, f.dit); }
/* 4. ce qui l'entoure : la règle, la mesure, l'avertissement */
voir('douze questions, une par signe', FAMILLES.flatMap((f) => f[2]).join() === CLES.join(), FAMILLES.flatMap((f) => f[2]).join()); for (const [id] of FAMILLES) voir(`${id} : ses questions`, /\?$/.test(QUESTIONS[id]) && !FAUX.test(QUESTIONS[id]), QUESTIONS[id]);
for (const t of [COMMENT.tete, COMMENT.roue, AVERTIR, AVERTIR_COURT, MESURE]) voir('la règle et l’avertissement', t.length > 30 && /\.$/.test(t) && !FAUX.test(t), t); voir('l’avertissement dit que ce n’est pas un conseil', /pas un conseil/i.test(AVERTIR) && /pas un conseil/i.test(AVERTIR_COURT), AVERTIR); voir('la mesure dit qu’il ne prédit pas', /ne prédit pas/.test(MESURE), MESURE);

if (process.argv[2] === 'phrases') console.log([...dites].join('\n'));
console.log(ratees ? `${ratees} RATÉES, ${bonnes} bonnes` : `tout est bon : ${bonnes} vérifications, ${dites.size} phrases relues`); process.exitCode = ratees ? 1 : 0;
