// positions.mjs : les positions dessinées dans les leçons, dont on déplace le stop et l'objectif. Sans navigateur. DIST=<dossier de la page seule> node essais/positions.mjs [phrases]
import { readdirSync, readFileSync } from 'node:fs'; import path from 'node:path'; import { fileURLToPath, pathToFileURL } from 'node:url';
const ICI = path.dirname(fileURLToPath(import.meta.url)), DIST = path.resolve(process.env.DIST || path.join(ICI, '../seule')), { positionDe, issueDe, bilan, deplacer, distance } = await import(pathToFileURL(path.join(ICI, '../src/facade/espace/figures-position.js')));
let rates = 0; const voir = (quoi, vrai, vu = '') => { if (!vrai) rates++; console.log(`${vrai ? 'ok  ' : 'RATÉ'} ${quoi}${vrai || vu === '' ? '' : ` : ${vu}`}`); }, nu = (t) => t.replace(/<[^>]*>/g, ''), net = (t) => String(t || '').replace(/[\s\u00a0\u202f]+/g, ' ');
const lire = ({ dec: k, d }) => { const l = [], u = 10 ** k; let c = 0; for (let i = 0; i < d.length; i += 4) { const o = c + d[i], f = o + d[i + 1]; l.push({ o: o / u, h: (Math.max(o, f) + d[i + 2]) / u, l: (Math.min(o, f) - d[i + 3]) / u, c: f / u }); c = f; } return l; };

// les règles, sur une suite de bougies toute simple : on achète à 100
const S = [[100, 101, 99, 100], [100, 103, 99.5, 102], [102, 103, 97, 98], [94, 95, 92, 93], [93, 112, 92.5, 111]].map(([o, h, l, c]) => ({ o, h, l, c })), P = { i: 0, e: 100, sens: 1, pas: .1, unite: '' }, quoi = (stop, but, p = P) => { const x = issueDe(p, S, stop, but); return [x.quoi, x.i, x.prix, x.saut, x.ensuite].join(' '); };
voir('le stop touché le premier', quoi(98, 110) === 'stop 2 98 false true', quoi(98, 110)); voir('l’objectif touché le premier', quoi(98, 102.5) === 'but 1 102.5 false false', quoi(98, 102.5)); voir('la même bougie touche les deux : on compte le stop', quoi(99.5, 103) === 'stop 1 99.5 false true', quoi(99.5, 103));
voir('un prix qui rouvre sous le stop se paie à ce prix', quoi(96, 200) === 'stop 3 94 true false', quoi(96, 200)); voir('rien de touché : la dernière clôture', quoi(80, 200) === ' 4 111 false false', quoi(80, 200)); voir('vendre d’abord : tout s’inverse', quoi(104, 92.8, { ...P, sens: -1 }) === 'but 3 92.8 false false', quoi(104, 92.8, { ...P, sens: -1 }));
voir('les distances', [distance({ unite: 'pips', pas: 1e-4 }, .002), distance({ unite: 'pips', pas: 1e-4 }, .0001), distance({ unite: '$', pas: 1 }, 1240), distance({ unite: '', pas: .1 }, 1.5)].map(net).join(' | ') === '20 pips | 1 pip | 1 240 $ | 1,5');

// celles des leçons : ce qui arrive est ce que la leçon raconte
const toutes = new Set(); let combien = 0, mouvements = 0, sales = [], faux = [];
for (const f of readdirSync(DIST).filter((x) => /^commun-.*\.js$/.test(x))) {
  const t = readFileSync(path.join(DIST, f), 'utf8'); if (!/series:\[/.test(t) || !/promesse:/.test(t)) continue; const l = (await import(pathToFileURL(path.join(DIST, f)))).default; if (!l?.series || !l.texte) continue; const cours = l.series.map(lire);
  for (const b of l.texte.filter((x) => x.t === 'fig' && !x.cas)) {
    const vues = b.vues.map((v) => ({ ...v, S: v.s === undefined ? null : v.n ? cours[v.s].slice(0, v.n) : cours[v.s] })), p = positionDe(vues); if (!p) continue; combien++; const v = vues[vues.length - 1], x = issueDe(p, v.S, p.stop, p.but), nom = `« ${net(b.titre || 'sans titre')} »`;
    const croix = (v.marques || []).find((m) => m.i > p.i && m.type === 'croix'), point = (v.marques || []).find((m) => m.i > p.i && m.type === 'point' && m.prix === p.but); // la leçon marque d'une croix le stop, d'un point l'objectif
    if (croix) voir(`${nom} : la croix est sur la bougie qui touche le stop`, x.quoi === 'stop' && x.i === croix.i, `${croix.i}, et non ${x.i}`); if (point) voir(`${nom} : le point est sur celle qui touche l’objectif`, x.quoi === 'but' && x.i === point.i, `${point.i}, et non ${x.i}`); if (!croix && !point && p.but !== undefined) voir(`${nom} : le prix va à l’objectif`, x.quoi === 'but', x.quoi);
    const larg = Math.abs(p.e - p.stop); for (let k = 1; k <= 12; k++) for (let j = 0; j <= (p.but === undefined ? 0 : 6); j++) {
      const stop = p.e - p.sens * larg * k / 6, but = p.but === undefined ? undefined : p.e + (p.but - p.e) * (j + 1) / 5, q = bilan(p, v.S, stop, but), w = deplacer(v, p, { stop, but, bouge: true }), i = q.issue; mouvements++; for (const t of [q.risque, q.gain, q.rapport, q.dit].filter(Boolean)) { toutes.add(nu(t)); if (/undefined|NaN|Infinity|  | \.|\.\.|—|–/.test(t)) sales.push(t); }
      // rien n'a été touché avant ; ce qui est touché l'est vraiment ; et le dessin le montre là où il faut
      const avant = v.S.slice(p.i + 1, i.i).every((c) => (p.sens > 0 ? c.l > stop && (but === undefined || c.h < but) : c.h < stop && (but === undefined || c.l > but))), c = v.S[i.i], la = i.quoi === 'stop' ? (p.sens > 0 ? c.l <= stop : c.h >= stop) : i.quoi === 'but' ? (p.sens > 0 ? c.h >= but : c.l <= but) : true, marque = w.marques.filter((m) => m.i > p.i && (m.type === 'croix' || m.type === 'point') && m.i === i.i).length === (i.quoi ? 1 : 0), noms = w.niveaux.filter((n) => n.tire).map((n) => n.label).join('+');
      if (!avant || !la || !marque || noms.split('+').sort().join('+') !== (but === undefined ? 'Stop' : 'Objectif+Stop') || !(Math.abs(w.niveaux.find((n) => n.tire === 'stop').prix - stop) < 1e-9)) faux.push(`${nom} stop ${stop} objectif ${but} : ${[avant, la, marque, noms]}`);
    }
  }
}
voir('quinze dessins au moins portent une position', combien >= 15, combien); voir(`${mouvements} placements : la fin de chacun est juste, et dessinée`, !faux.length, faux.slice(0, 4).join(' ; ')); voir('et toutes les phrases sont propres', !sales.length, sales.slice(0, 4).join(' ; '));
if (process.argv[2] === 'phrases') { const deja = new Set(); for (const t of toutes) { const c = t.replace(/[\d\s,]+/g, '#'); if (!deja.has(c)) { deja.add(c); console.log('  ' + t); } } }
console.log(rates ? `${rates} RATÉS` : 'tout est bon'); process.exit(rates ? 1 : 0);
