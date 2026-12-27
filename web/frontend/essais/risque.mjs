// « Risquer 1 % » : la même somme sur la fiche d'un actif, dans l'analyse et dans l'ordre avancé. Un pourcentage de tout le compte, frais et taxe comptés, sans dépasser l'argent disponible. Sans navigateur. Usage : node risque.mjs
import { build } from 'esbuild';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = join(dirname(fileURLToPath(import.meta.url)), '..', 'src'), dos = mkdtempSync(join(tmpdir(), 'risque-')), out = join(dos, 'r.mjs');
await build({ stdin: { contents: "export { tailleSelonRisque } from './lib/risque'; export { fraisDe, fraisParOrdre, tauxTaxe, montantPourRisque, montantMaxi, resultatNet } from './lib/frais';", resolveDir: src, loader: 'ts' }, bundle: true, format: 'esm', platform: 'node', outfile: out, logLevel: 'error' });
const { tailleSelonRisque, fraisDe, fraisParOrdre, tauxTaxe, montantPourRisque, montantMaxi, resultatNet } = await import(pathToFileURL(out)); rmSync(dos, { recursive: true, force: true });
let bons = 0, rates = 0; const voir = (quoi, ok, vu) => { if (ok) bons++; else { rates++; console.log(`RATÉ  ${quoi}\n   eu  ${vu}`); } }, pres = (a, b, e = .02) => Math.abs(a - b) <= e;

// ce que l'on perd vraiment si le stop est touché : le mouvement, les deux ordres, la taxe
const perdu = (symbole, position, cours, stop) => { const f = fraisDe('none', 0, symbole, false), o = fraisParOrdre(f, position); return -resultatNet(-position * Math.abs(cours - stop) / cours, position, o + position * tauxTaxe(symbole), o); };
for (const [symbole, cours, stop] of [['AAPL', 345.67, 330], ['BTC-USD', 49800, 44827], ['GC=F', 3651.5, 3590], ['EURUSD=X', 1.0704, 1.0604], ['AI.PA', 186, 178], ['MC.PA', 373.2, 356.41]]) for (const pct of [.5, 1, 2]) for (const [compte, disponible] of [[10000, 10000], [9993.41, 4242.18], [9993.41, 600]]) {
  const f = fraisDe('none', 0, symbole, false), taxe = tauxTaxe(symbole), t = tailleSelonRisque(compte, disponible, pct, cours, stop, f, taxe), dit = `${symbole}, ${pct} % de ${compte}, ${disponible} disponibles`;
  voir(`${dit} : la perte annoncée est la vraie`, pres(t.perte, perdu(symbole, t.position, cours, stop)), `${t.perte} pour ${perdu(symbole, t.position, cours, stop)}`);
  voir(`${dit} : la perte est ${pct} % du compte, ou moins si l'argent manque`, t.plafonnee ? t.perte < compte * pct / 100 : pres(t.perte, compte * pct / 100), `${t.perte}, limitée ${t.plafonnee}`);
  voir(`${dit} : l'achat se paie`, t.position + fraisParOrdre(f, t.position) + t.position * taxe <= disponible + .02, `${t.position} avec ses frais, pour ${disponible}`);
  // l'ordre avancé fait ce calcul avec les mêmes outils, arrondi à l'euro
  voir(`${dit} : l'ordre avancé propose la même taille`, pres(Math.min(montantMaxi(disponible, 1, f, taxe), montantPourRisque(compte * pct / 100, Math.abs(cours - stop) / cours, 1, f, taxe)), t.position, .001), t.position);
}
voir('une grande action de Paris paie la taxe', tauxTaxe('AI.PA') > 0 && tauxTaxe('AAPL') === 0, `${tauxTaxe('AI.PA')} et ${tauxTaxe('AAPL')}`);
voir('un compte vide ne propose rien', tailleSelonRisque(9000, 4, 1, 100, 95, fraisDe('none', 0, 'AAPL', false)).tropPetit, '');
voir('un stop au prix même ne donne pas de taille', tailleSelonRisque(9000, 9000, 1, 100, 100, fraisDe('none', 0, 'AAPL', false)).position === null, '');
console.log(`${bons} bons, ${rates} ratés`); process.exit(rates ? 1 : 0);
