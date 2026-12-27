// node ferme.mjs : un achat demandé quand le marché dort, et « c'est ouvert ? », sur un vrai compte et à plusieurs moments (l'horloge de la page est changée).
import { compte, demander, serveur, lu, N } from './compte-vrai.mjs';
let bonnes = 0, ratees = 0; const net = (t) => t.replace(/[\u00a0\u202f\u2060]/g, ' '), voir = (quoi, t, veut, jamais) => { if ((!veut || veut.test(t)) && !(jamais && jamais.test(t))) bonnes++; else { ratees++; console.log(`RATÉ  ${quoi}\n   eu     ${t}\n   voulu  ${veut || ''}${jamais ? ` et pas ${jamais}` : ''}`); } };
const C = [0, 1, 2].map((niveau) => compte({ niveau, lignes: [['aapl', 1500, 200, 204, 1.5]] })), dit = async (n, q) => net((await demander(C[n], q)).dit), vrai = Date.now;
/** L'heure qu'il est, à Paris, et la date de la dernière séance de chacun : un prix lu à l'instant. */
function poser(quand, seance) { const t = Date.parse(quand); Date.now = () => t; for (const id of ['aapl', 'or', 'lvmh', 'cafe', 'eurusd', 'btc']) lu(id, { prix: N.actif(id).prix ?? 100, v: .5, jour: Date.parse(id === 'btc' ? quand.slice(0, 10) : seance) }); }

// un achat, le jour de Noël : le prix de jeudi, et quand ça rouvre. Aux trois niveaux, et pour une vente aussi
poser('2026-12-25T12:45:00+01:00', '2026-12-24');
const NOEL = /Apple vaut 204,00 \$\. Ce prix est celui de la dernière séance, jeudi : le marché est fermé aujourd’hui \(Noël\), et il rouvre lundi à 15 h 30\./;
for (const n of [0, 1]) { for (const q of ['achete apple', 'je veux acheter apple', 'acheter 100 euros d\'apple', 'j\'achète apple maintenant', 'comment acheter apple', 'je veux mettre 200 euros sur apple']) voir(`niveau ${n}, « ${q} », à Noël`, await dit(n, q), NOEL); voir(`niveau ${n}, une vente`, await dit(n, 'vends mon apple'), NOEL); }
voir('niveau 2, un achat à Noël', await dit(2, 'achat aapl'), /^Ordre sur Apple, à 204,00 \$\. Prix de jeudi, marché fermé aujourd’hui \(Noël\), réouverture lundi à 15 h 30\.$/); voir('niveau 2, une vente', await dit(2, 'vendre aapl'), /Prix de jeudi, marché fermé aujourd’hui \(Noël\)/);
voir('l’or a ses heures à lui', await dit(0, 'achete de l\'or'), /dernière séance, jeudi : le marché est fermé aujourd’hui \(Noël\), et il rouvre dimanche à minuit/); for (const n of [0, 1, 2]) voir(`niveau ${n}, une crypto ne ferme jamais`, await dit(n, 'achete du bitcoin'), /bitcoin/i, /fermé|séance/);
// sans la date du prix, on ne donne pas de jour
lu('aapl', { jour: undefined }); serveur['/api/market/prices'] = undefined; voir('un prix sans date', await dit(0, 'achete apple'), /celui de la dernière séance : le marché est fermé/, /jeudi/);

// le week-end, le matin, le soir ; et rien à dire quand ça cote
poser('2026-12-26T11:00:00+01:00', '2026-12-24'); voir('le samedi', await dit(0, 'achete apple'), /dernière séance, jeudi : le marché est fermé le week-end, et il rouvre lundi à 15 h 30\./);
poser('2026-12-29T08:10:00+01:00', '2026-12-28'); voir('le matin, avant l’ouverture', await dit(0, 'achete lvmh'), /dernière séance, lundi : le marché est fermé en ce moment, et il rouvre dans 50 min\./);
poser('2026-12-28T22:40:00+01:00', '2026-12-28'); voir('le soir, après la clôture', await dit(0, 'achete apple'), /Ce prix est le dernier de la journée : le marché est fermé en ce moment, et il rouvre demain à 15 h 30\./); voir('le soir, niveau 2', await dit(2, 'achete apple'), /Prix de clôture, marché fermé en ce moment, réouverture demain à 15 h 30\./);
poser('2026-12-28T16:20:00+01:00', '2026-12-28'); for (const n of [0, 1, 2]) voir(`niveau ${n}, en pleine séance`, await dit(n, 'achete apple'), /Apple/, /fermé|séance|rouvre/);

// « c'est ouvert ? » : le vrai calendrier, fêtes comprises
const H = async (quand, L) => { poser(quand, '2026-12-24'); for (const [q, veut, jamais] of L) voir(`${quand.slice(5, 16)}, « ${q} »`, await dit(0, q), veut, jamais); };
await H('2026-12-25T12:45:00+01:00', [['la bourse est ouverte ?', /^Non, pas en ce moment\. Ça rouvre lundi à 9 h\. Aujourd’hui, c’est fermé : Noël\./], ['paris est ouvert ?', /^Non/], ['wall street est fermé ?', /^Oui\. Ça rouvre lundi à 15 h 30\./], ['l\'or est ouvert ?', /^Non.*dimanche à minuit/], ['le bitcoin est ouvert ?', /^Oui/, /Noël|rouvre/], ['le café est ouvert ?', /^Non.*de 10 h 15 à 19 h 30/],
  ['la bourse est ouverte ce soir ?', /^Non, pas ce soir\. Aujourd’hui, c’est fermé : Noël/], ['c\'est ouvert demain ?', /^Demain, c’est fermé : c’est le week-end\. La crypto, elle, ne ferme jamais\./], ['la bourse est ouverte lundi ?', /^Lundi, c’est ouvert\. Paris, de 9 h à 17 h 30 ; New York, de 15 h 30 à 22 h/], ['la bourse est ouverte le 1er janvier ?', /^Le 1er janvier, c’est fermé : jour de l’an/], ['paris ouvre le 31 décembre ?', /^Le 31 décembre, c’est ouvert de 9 h à 14 h seulement/], ['quand ouvre la bourse ?', /^Ça rouvre lundi à 9 h\./], ['apple c\'est ouvert le soir ?', /^Oui, jusqu’à 22 h/, /Noël/]]);
await H('2026-12-28T16:20:00+01:00', [['la bourse est ouverte ?', /^Oui, en ce moment\. Ça ferme dans 5 h 40\./], ['wall street est fermé ?', /^Non, c’est ouvert\. Ça ferme dans 5 h 40\./], ['la bourse est ouverte ce soir ?', /^Paris, non : elle ferme à 17 h 30\. New York, oui/], ['paris ferme à quelle heure ?', /^Ça ferme dans 1 h 10\./], ['l\'or est ouvert demain ?', /^Demain, c’est ouvert\./]]);
await H('2027-03-26T11:00:00+01:00', [['paris est ouvert ?', /^Non.*Vendredi saint/i], ['le forex est ouvert ?', /^Oui/, /saint/]]); await H('2028-05-01T11:00:00+02:00', [['la bourse est ouverte le 1er mai ?', /^Aujourd’hui|^Le 1er mai, Paris est fermée \(.+\)\. New York est ouverte, de 15 h 30 à 22 h/]]);
Date.now = vrai; console.log(ratees ? `${ratees} ratée${ratees > 1 ? 's' : ''}, ${bonnes} bonnes` : `${bonnes} bonnes, tout est bon`); process.exit(ratees ? 1 : 0);
