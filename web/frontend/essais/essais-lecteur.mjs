// node essais-lecteur.mjs [voir] : le sens d'un titre, sans navigateur. Phrases écrites pour l'essai, sur le modèle des titres de presse : aucun titre d'un journal n'est gardé ici.
// À droite, ce qui doit être lu : actif et sens (1 aide, -1 pèse, 0 on ne sait pas), « déjà » quand le prix a déjà bougé, « pas C » quand un nom ne doit pas être pris pour un actif, ou « rien » quand le titre ne parle d'aucun de nos actifs.
import { mkdtempSync, rmSync } from 'fs'; import { dirname, join } from 'path'; import { fileURLToPath } from 'url'; import { tmpdir } from 'os'; import { execFileSync } from 'child_process';
const ICI = dirname(fileURLToPath(import.meta.url)), d = mkdtempSync(join(tmpdir(), 'el-')), s = join(d, 'l.mjs');
execFileSync('npx', ['esbuild', join(ICI, '../src/facade/espace/lecteur.js'), '--bundle', '--format=esm', '--platform=node', '--outfile=' + s, '--log-level=error'], { cwd: join(ICI, '..') });
const { lireTitre, apprendre, fait, poids } = await import(s); rmSync(d, { recursive: true, force: true });
apprendre([['ORA.PA', 'Orange'], ['STLAM.MI', 'Stellantis'], ['C', 'Citigroup'], ['CELH', 'Celsius'], ['ALO.PA', 'Alstom'], ['RNO.PA', 'Renault'], ['MC.PA', 'LVMH'], ['NVDA', 'NVIDIA'], ['ASML.AS', 'ASML'], ['AAPL', 'Apple'], ['TSLA', 'Tesla'], ['AIR.PA', 'Airbus'], ['MSFT', 'Microsoft'], ['BTC-USD', 'Bitcoin', 'crypto']].map(([symbol, nom, classe = 'action']) => ({ symbol, nom, classe }))); // le reste vient du catalogue du serveur
const T = [
  ['La Fed baisse ses taux d’un quart de point', 'spx 1'],
  ['La Fed relève ses taux d’un quart de point', 'spx -1'],
  ['Tensions à Cuba, hausse du pétrole et paris sur les taux de la Fed', 'spx 0'],
  ['Wall Street hésite, les marchés parient sur une baisse des taux de la Fed', 'spx 0'],
  ['Les espoirs de baisse des taux de la BCE s’éloignent', 'eurusd 0'],
  ['Les craintes de récession poussent la Fed à baisser ses taux', 'spx 1'],
  ['La Fed baisse ses taux malgré les craintes sur l’inflation', 'spx 1'],
  ['Baisse des rendements et des taux de la Fed', 'spx 1'],
  ['La BCE devrait suspendre ses hausses de taux au printemps', 'eurusd 0'],
  ['Le Nikkei recule, plombé par les valeurs technologiques', '^N225 déjà -1'],
  ['Le bitcoin grimpe à 52 000 dollars, porté par les fonds', 'btc déjà 1'],
  ['Le CAC 40 termine en baisse de 0,4 %', 'cac déjà -1'],
  ['Les prix de l’or progressent, le dollar faiblit', 'or déjà 1'],
  ['Le pétrole prolonge ses pertes malgré les tensions', 'petrole déjà -1'],
  ['L’argent du livret A rapporte moins cette année', 'rien'],
  ['Un maire veut de l’argent pour rénover son école', 'rien'],
  ['Orange signe un accord dans les centres de données', 'ORA.PA 0'],
  ['Une alerte orange est levée dans trois départements', 'rien'],
  ['Citi relève l’objectif de cours de Nvidia', 'nvda'],
  ['Citi relève l’objectif de cours de Celsius', 'pas C'],
  ['Pourquoi cette banque croit encore à Nvidia', 'nvda'],
  ['Washington limite la vente de puces à la Chine', 'nvda -1'],
  ['Washington et Pékin prolongent leur trêve commerciale', 'spx 1'],
  ['Stellantis ferme une usine, faute de ventes', 'STLAM.MI 0'],
  ['Le Zimbabwe achète de l’or pour ses réserves', 'or'],
  ['Une médaille d’or pour la nageuse de seize ans', 'rien'],
  ['Des cartes à jouer vendues à prix d’or', 'rien'],
  ['L’or noir recule à Londres', 'pas or'],
  ['Le bitcoin va atteindre un million, promet un influenceur', 'btc 0'],
  ['Une météorite traverse le ciel de Bretagne', 'rien'],
  ['Apple dévoile un nouveau téléphone', 'aapl'],
  ['Une tarte aux pommes pour douze personnes', 'rien'],
  // ce qu'une personne lit et vient taper : des ventes, des clients, une usine, un rappel
  ['Tesla a des records de vente, il prévoit d’agrandir l’usine', 'tsla 1'],
  ['Tesla vend un nombre record de voitures au troisième trimestre', 'tsla 1'],
  ['Les ventes de Tesla bondissent de 12 % en Europe', 'tsla 1'],
  ['Les livraisons de Tesla reculent pour le deuxième trimestre de suite', 'tsla -1'],
  ['Les ventes de Tesla ne progressent plus en Europe', 'tsla 0'],
  ['Airbus annonce un bénéfice record', 'airbus 1'],
  ['Nvidia vend moins de puces que prévu', 'nvda -1'],
  ['Renault rappelle des milliers de voitures', 'RNO.PA -1'],
  ['Une grève chez Airbus bloque la production', 'airbus -1'],
  ['Airbus va ouvrir une deuxième usine en Allemagne', 'airbus 0'],
  ['Tesla baisse ses prix en Chine', 'tsla 0'],
  ['Apple présente son nouvel iPhone', 'aapl 0'],
  ['Microsoft embauche mille ingénieurs en France', 'msft 0'],
  ['Nvidia déçoit, ses ventes reculent', 'nvda -1'],
  ['LVMH annonce des résultats décevants', 'lvmh -1'], ['Apple : des ventes décevantes en Chine', 'aapl -1'], ['Airbus publie des résultats trimestriels jugés décevants', 'airbus -1'], ['Apple : des ventes moins décevantes que prévu', 'aapl 0'],
  ['LVMH : les ventes baissent au troisième trimestre', 'lvmh -1'],
  ['LVMH : les ventes progressent au troisième trimestre', 'lvmh 1'],
  ['LVMH : les ventes reculent moins que prévu', 'lvmh 1'],
  ['LVMH : les ventes reculent plus que prévu', 'lvmh -1'],
  ['Airbus livre moins d’avions que prévu', 'airbus -1'],
  ['Airbus livre plus d’avions qu’en 2025', 'airbus 1'],
  ['Apple perd son procès contre un éditeur de jeux', 'aapl -1'],
  ['Apple gagne son procès contre un éditeur de jeux', 'aapl 1'],
  ['Microsoft : une panne géante touche ses clients', 'msft -1'],
  ['LVMH rassure avec de bons résultats', 'lvmh 1'],
  ['Apple ne déçoit pas', 'aapl 0'],
  ['Renault victime d’un piratage massif', 'RNO.PA -1'],
  ['Renault rappelle des voitures', 'RNO.PA -1'],
  ['Orange cède sa filiale en Belgique', 'ORA.PA 0'],
  ['Microsoft écope en France d’une sanction de 200 millions d’euros', 'msft -1'],
  ['Nvidia acquiert une jeune société française', 'nvda 0'],
  ['Nvidia : le directeur financier démissionne', 'nvda 0'],
  ['Stellantis suspend la production dans une usine italienne', 'STLAM.MI 0'],
  ['Le bitcoin accepté par une grande banque', 'btc 1'],
  ['Une panne d’électricité plonge un village dans le noir', 'rien'],
  ['Le record du monde du marathon est battu', 'rien'],
  ['Les ventes de voitures d’occasion bondissent', 'rien'],
];
let ko = 0; const voir = process.argv[2] === 'voir';
for (const [t, veut] of T) {
  const l = lireTitre(t), tous = [...new Set([...(l.actifs || []), ...(l.ecarte ? [] : Object.keys(l.touche || {}))])]; if (voir) { console.log(t, '=>', tous.map((i) => `${i} ${l.touche?.[i]?.[0] ?? '·'}`).join(', ') || 'rien', l.constat ? '(déjà)' : '', l.doute ? '(doute)' : '', l.quoi || l.ecarte || ''); continue; }
  const [id, a, b] = veut.split(' '), deja = a === 'déjà', sens = deja ? +b : a === undefined ? null : +a, vu = l.touche?.[id]?.[0] || 0;
  const bon = veut === 'rien' ? !tous.length : id === 'pas' ? !tous.includes(a) : tous.includes(id) && (sens === null || vu === sens) && (!deja || !!l.constat); if (!bon) { ko++; console.log('NON', t, '| attendu :', veut, '| lu :', tous.map((i) => `${i} ${l.touche?.[i]?.[0] ?? 0}`).join(', ') || 'rien', l.constat ? '(déjà)' : ''); }
}
// un prix qui a déjà bougé d'après le titre : il ne « peut » plus monter, et il ne pèse plus rien dans l'analyse
const FAITS = [
  ['Bourse de Paris : porté par la baisse des taux de la BCE, le CAC 40 termine en hausse', 'cac', 1], ['Bourse de Paris : le CAC 40 finit la semaine en hausse', 'cac', 1], ['Le CAC 40 signe une hausse de 1 % sur la semaine', 'cac', 1], ['Le CAC 40 finit l’année en baisse', 'cac', -1],
  ['Le pétrole grimpe en raison de l’escalade des attaques au Moyen-Orient', 'petrole', 1], ['LVMH chute après avoir abaissé ses objectifs', 'lvmh', -1], ['Alstom progresse après un contrat au Brésil', 'ALO.PA', 1],
  ['La BCE baisse ses taux', 'cac', 0], ['Alstom décroche un contrat au Brésil', 'ALO.PA', 0], ['Renault affiche une baisse de 5 % de ses ventes', 'RNO.PA', 0], ['Le bitcoin affiche une baisse de la volatilité', 'btc', 0],
];
for (const [t, id, v] of FAITS) { const l = lireTitre(t); if (fait(l, id) !== v || (v && poids(l, id))) { ko++; console.log('NON', t, '| déjà attendu :', v, '| lu :', fait(l, id), 'poids', poids(l, id)); } }
if (!voir) { console.log(`lecteur : ${T.length + FAITS.length - ko} oui, ${ko} non`); process.exit(ko ? 1 : 0); }
