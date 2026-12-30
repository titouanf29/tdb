// La journée en cours : la bougie que le prix apporte, la première heure d'une séance, le volume qui attend l'enchère de clôture, le mouvement du jour que Nord raconte, la taxe rendue à qui revend le jour même, et la courbe du compte qui part de l'argent de départ. Le serveur est imité, rien n'est dessiné. node essais/jour-meme.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { serveur } from './compte-vrai.mjs';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'jour-')), out = join(dos, 'j.mjs');
await build({ stdin: { contents: "export { alimenter, bougies, fil, seance, bouger, dehors } from './facade/espace/moteur.js'; export { actif, reel } from './facade/mondes.js'; export { vendue, nouveau } from './facade/espace/compte.js'; export { lireCourbe } from './facade/donnees/valeur.js'; export { raconte, description } from './facade/espace/reperes.js'; export { lirePrix, entrerVrai, vivant } from './facade/donnees/cours.js'; export { mesures } from './facade/espace/poste.js';", resolveDir: src }, bundle: true, format: 'esm', platform: 'node', outfile: out, external: ['./prix-*'], logLevel: 'error', define: { SEULE: 'false', IMAGES: '{}', 'process.env.NEXT_PUBLIC_API_URL': '""' } });
const N = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true }); let bonnes = 0, ratees = 0;
const voir = (quoi, vu, veut) => { const ok = JSON.stringify(vu) === JSON.stringify(veut); if (ok) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n      vu    ${JSON.stringify(vu)}\n      voulu ${JSON.stringify(veut)}`); } };
const JOUR = 864e5, AUJ = Math.floor(Date.now() / JOUR) * JOUR; N.entrerVrai();
// soixante jours de bougies, la dernière il y a `fin` jours
const serie = (fin, n = 60) => { const S = { o: [], h: [], l: [], c: [], v: [], t: [], n }; for (let i = 0; i < n; i++) { const p = 280 + i * .3; S.o.push(p - .5); S.h.push(p + 2); S.l.push(p - 2); S.c.push(p); S.v.push(5e7); S.t.push(AUJ - (n - 1 - i + fin) * JOUR); } return S; };
const lire = async (q) => { serveur['/api/market/prices'] = () => ({ prices: { AAPL: { change: 1, heure: '', ...q } } }); await N.lirePrix(['aapl']); N.bouger('aapl'); }, derniere = () => { const S = N.bougies('aapl'), k = S.n - 1; return [S.n, S.o[k], S.h[k], S.l[k], S.c[k], S.v[k]]; }, SEANCE = { o: 301, h: 309, l: 299, v: 12e6 };

/* ---------- la bougie du jour vient avec le prix ---------- */
N.alimenter('aapl', 'j', serie(1)); await lire({ price: 305, jour: AUJ, seance: SEANCE });
voir('les bougies s’arrêtent hier : celle du jour est entière', derniere(), [61, 301, 309, 299, 305, 12e6]);
N.alimenter('aapl', 'j', serie(1)); await lire({ price: 305, jour: AUJ });
voir('un prix sans sa séance : la bougie est un point', derniere(), [61, 305, 305, 305, 305, 0]);
N.alimenter('aapl', 'j', serie(0)); await lire({ price: 305, jour: AUJ, seance: SEANCE });
voir('la bougie du jour était déjà là : le plus haut et le volume suivent', derniere(), [60, 280 + 59 * .3 - .5, 309, 280 + 59 * .3 - 2, 305, 5e7]);
N.alimenter('aapl', 'j', serie(1)); await lire({ price: 305, jour: AUJ - JOUR, seance: SEANCE });
voir('le prix d’hier ne fait pas une bougie de plus', derniere().slice(0, 3), [60, 280 + 59 * .3 - .5, 309]);
// une bougie d'un autre jour que le prix ne sert à rien
N.alimenter('aapl', 'j', serie(1)); await lire({ price: 305, jour: AUJ, seance: SEANCE }); N.actif('aapl').bougie.jour = AUJ - JOUR; N.bouger('aapl'); voir('une bougie d’un autre jour est laissée de côté', derniere(), [61, 305, 305, 305, 305, 0]);

/* ---------- la première heure d'une séance garde la fin de la veille ---------- */
const cinq = (hier, auj) => { const S = { o: [], h: [], l: [], c: [], v: [], t: [], n: 0, pas: 5, debuts: [], jours: [] }; for (const [j, k] of [[1, hier], [0, auj]]) { if (!k) continue; S.debuts.push(S.n); S.jours.push(AUJ - j * JOUR); for (let i = 0; i < k; i++) { const p = 300 + i * .1 - j; S.o.push(p); S.h.push(p + .2); S.l.push(p - .2); S.c.push(p); S.v.push(1e5); S.t.push(AUJ - j * JOUR + 14.5 * 36e5 + i * 3e5); S.n++; } } return S; };
N.alimenter('aapl', 'f', cinq(78, 3)); { const S = N.seance('aapl'), t0 = AUJ + 14.5 * 36e5; voir('quinze minutes après l’ouverture : la dernière heure d’hier d’abord', [S.t[0], S.hier, S.t[S.hier]], [AUJ - JOUR + 14.5 * 36e5 + 66 * 3e5, 12, t0]); const F = N.fil('aapl', 'h'); voir('la courbe simple garde le même repère', [F.hier, F.t[F.hier]], [13, t0]); }
N.alimenter('aapl', 'f', cinq(78, 20)); { const S = N.seance('aapl'); voir('une heure et quarante minutes plus tard : la séance seule', [S.t[0], S.hier], [AUJ + 14.5 * 36e5, undefined]); }
N.alimenter('aapl', 'f', cinq(0, 3)); voir('aucune veille reçue : la séance seule', N.seance('aapl').hier, undefined);

/* ---------- après la fermeture, le volume du jour attend l'enchère de clôture et le retard de la place ---------- */
{ const horloge = Date.now, MARDI = Date.UTC(2026, 11, 22), S = serie(0); S.t = S.t.map((t) => t - AUJ + MARDI); S.v = S.v.map((v, i) => (i === 59 ? 1e7 : 5e7));
  for (const [id, avant, apres] of [['lvmh', [16, 55], [17, 0]], ['nvda', [21, 10], [21, 15]]]) for (const [[h, m], veut] of [[avant, [false, 1]], [apres, [true, .2]]]) {
    Date.now = () => MARDI + h * 36e5 + m * 6e4; N.alimenter(id, 'j', { ...S, t: [...S.t], v: [...S.v] }); N.bouger(id); voir(`${id}, à ${h} h ${m} UTC : complète, et son volume`, [N.bougies(id).clos, +N.mesures(id).vol.toFixed(2)], veut); }
  // la page laissée ouverte relit ses bougies jusqu'à la fin de la journée, pas seulement jusqu'à la cloche ; le lendemain matin, elle attend
  const l = N.actif('lvmh'); l.jour = MARDI; for (const [h, m, veut] of [[15, 0, true], [16, 40, true], [17, 5, false], [31, 30, false], [32, 5, true]]) { Date.now = () => MARDI + h * 36e5 + m * 6e4; voir(`les bougies de lvmh se relisent encore à ${h} h ${m} UTC`, N.vivant(l), veut); }
  // le dernier prix de Paris se fixe aux enchères, après la dernière bougie : la ligne du prix le suit, la bougie reste ce qu'elle est
  { const cinq = { o: [], h: [], l: [], c: [], v: [], t: [], n: 102, pas: 5, debuts: [0], jours: [MARDI] }; for (let i = 0; i < 102; i++) { cinq.o.push(373.2); cinq.h.push(373.5); cinq.l.push(372.8); cinq.c.push(373); cinq.v.push(1e4); cinq.t.push(MARDI + 8 * 36e5 + i * 3e5); }
    for (const [h, m, veut] of [[17, 5, [372.3, 373, 372.8]], [15, 0, [undefined, 372.3, 372.3]]]) { Date.now = () => MARDI + h * 36e5 + m * 6e4; l.prix = 372.3; l.jour = MARDI; N.alimenter('lvmh', 'f', { ...cinq, c: [...cinq.c], l: [...cinq.l], h: [...cinq.h] }); N.bouger('lvmh'); const S = N.seance('lvmh'), k = S.n - 1; voir(`la ligne du prix et la dernière bougie, à ${h} h ${m} UTC`, [S.prix, S.c[k], S.l[k]], veut); } }
  Date.now = horloge; }

/* ---------- Nord raconte le mouvement affiché en haut de la page, pas celui de ses bougies ---------- */
{ const net = (t) => t.replace(/[\u202f\u00a0]/g, ' '), a = N.actif('aapl'), dit = (t) => /(gagne|prend|perd) ([\d,]+) %/.exec(net(t))?.slice(1).join(' '); N.alimenter('aapl', 'j', serie(0)); await lire({ price: 305, change: -1.4, jour: AUJ, seance: SEANCE });
  voir('« 1 j » : la variation du prix', dit(N.raconte(a, 'j', 297.4)), 'perd 1,4'); voir('« 1 semaine » : la courbe, depuis son premier point', dit(N.raconte(a, 's', 290)), `prend ${((305 / 290 - 1) * 100).toFixed(1).replace('.', ',')}`);
  voir('un mois qui monte, un jour qui baisse', /^(Ça baisse aujourd’hui|\p{L}+, ça a baissé)\. Sur un mois, ça monte/u.test(N.description(a)), true); await lire({ price: 305, change: null, jour: AUJ, seance: SEANCE }); voir('le prix vient sans sa variation : les bougies parlent', dit(N.raconte(a, 'j', 297.4)), 'prend 2,6');
  { const L = serie(0, 420); for (const k of ['o', 'h', 'l', 'c']) L[k] = L[k].map((x) => x - 108); N.alimenter('aapl', 'j', L); } voir('avec un an de bougies : son année, puis son mois ; sa journée se lit à côté du prix', net(N.description(a)).replace(/[\d,]+ %/g, 'n %'), 'Sur un an, Apple a pris n %. Depuis un mois, ça monte de n %.'); }

/* ---------- la taxe rendue ---------- */
{ const p = { id: 'lvmh', mise: 500, px: 500, frais: 2.5, taxe: 2, fraisVente: .5, fraisFixe: 0, taxeRendue: 2 }, brutes = (x) => Math.round((500 * x / 500 - 500 - 2.5 - .5) * 100) / 100;
  for (const r of ['minutes', 'jour']) voir(`au stop, rythme « ${r} » : la taxe revient`, N.vendue({ ...p }, 480, { rythme: r }), brutes(480) + 2); for (const r of ['semaines', 'annees']) voir(`au stop, rythme « ${r} » : elle reste`, N.vendue({ ...p }, 480, { rythme: r }), brutes(480));
  voir('fermeture prévue aujourd’hui : elle revient', N.vendue({ ...p, fin: new Date().toISOString() }, 520, { rythme: 'annees' }), brutes(520) + 2); voir('fermeture dans deux jours : elle reste', N.vendue({ ...p, fin: new Date(Date.now() + 2 * JOUR).toISOString() }, 520, { rythme: 'jour' }), brutes(520)); voir('sans taxe, rien à rendre', N.vendue({ ...p, taxeRendue: 0 }, 480, { rythme: 'jour' }), brutes(480)); }

/* ---------- la courbe du compte ---------- */
const points = [{ j: '2026-12-20', v: 9988.4 }, { j: '2026-12-21', v: 10021 }, { j: '2026-12-22', v: 10040 }, { j: '2026-12-23', v: 10055 }], courbe = async (k, r) => { serveur['/api/espace/valeur'] = () => r; const c = { courbes: {}, positions: [], fermees: [], matin: 10000, especes: 10000 }; await N.lireCourbe(c, k); return c.courbes[k].v; };
voir('« Tout » part des 10 000 € du départ', await courbe('t', { points, depuis: '2026-12-20', depart: 10000 }), [10000, 9988.4, 10021, 10040]); voir('« 1 mois » d’un compte plus ancien : pas de point ajouté', await courbe('m', { points, depuis: '2026-10-02', depart: 10000 }), [9988.4, 10021, 10040]); voir('le premier soir vaut déjà 10 000 € : rien à ajouter', await courbe('t', { points: [{ j: '2026-12-20', v: 10000 }, ...points.slice(1)], depuis: '2026-12-20', depart: 10000 }), [10000, 10021, 10040]);
console.log(ratees ? `${ratees} RATÉS sur ${bonnes + ratees}` : `tout est bon : ${bonnes} vérifications`); process.exit(ratees ? 1 : 0);
