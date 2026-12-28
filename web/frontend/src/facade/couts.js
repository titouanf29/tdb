// couts.js : ce que coûte un ordre à un particulier, à l'achat comme à la vente. Une seule table pour tout le site : le simulateur, l'atelier des stratégies et le jeu.
// Le serveur a la même (backend/api/routes/_frais.py) et c'est lui qui tranche ; tests/test_frais.py compare les deux. Rien à importer ici : Node lit ce fichier seul.
export const TAUX_MOYEN = 0.001; // actions, fonds, crypto : 0,1 % par ordre
export const TAUX_MOYEN_SERRE = 0.0002; // devises, indices, matières premières : 0,02 %
// La taxe française, à l'achat au comptant d'une grande action dont le siège est en France. Revendue le jour même, elle est rendue. La liste officielle change chaque année.
export const TAXE = 0.004;
export const TAXEES = new Set('AI ALO CS BNP EN CAP CA SGO ACA BN DSY EDEN ENGI EL RMS KER LR OR MC ML ORA RI PUB RNO SAF SAN SU GLE HO TTE URW VIE DG VIV SW AF AM BIM BVI DEC FDJU GTT NK NEX RUI SK TFI TKO COFA SOI ARG ABVX AC ADP AKE ALTA ATE AMUN AYV BB BOL CARM CLARI COV DBG FGR ELIS EMEIS RF ETL EXA EXENS FRVIA GFC GET ICAD IDL ITP IPN IPS LI FII MMT MAU MEDCL NANO OPM OVH PLNW RCO RXL DIM SCR SOP SPIE TEP TRI FR VK VCT VIRP VU MF'.split(' ').map((s) => s + '.PA'));
const INDICES_NUS = new Set(['FTSEMIB.MI', '000001.SS']); // deux indices dont le symbole ressemble à celui d'une action
export const tauxMoyen = (symbol) => { const s = symbol.toUpperCase(); return /^\^|=[XF]$/.test(s) || INDICES_NUS.has(s) ? TAUX_MOYEN_SERRE : TAUX_MOYEN; };
export const tauxTaxe = (symbol) => (TAXEES.has(symbol.toUpperCase()) ? TAXE : 0);
