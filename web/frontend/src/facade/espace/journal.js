// Le journal du jour : les titres des journaux chez une vraie personne, de vraies nouvelles récentes en visite (nouvelles.js), lus par le même lecteur (lecteur.js) ; et des faits vrais, datés, avec leur source, pour la question du jour.
import { lireTitre, compte4, poids, peser, tendanceDite, fait } from './lecteur.js';
import { actif, monde } from './compte.js';
import { presseRecue } from '../donnees/presse.js';
import { lignesDuCatalogue, ranger, symboleDe } from '../donnees/symboles.js';
import { suite, ordinaire, vite } from './moteur.js';
import { sujet, bas, face, chez, serree, ligneDoree } from './reperes.js';
import { rythmeDe } from './rythme.js';
import { quantieme } from './heures.js';
import { heureParis } from '../mondes.js';
import { RECENTES } from './nouvelles.js';

/* ---------- des titres d'exemple, avec leurs faux amis : ils apprennent à lire à Nord, et servent aux essais. Aucun écran ne les montre ---------- */
const LUI = ['7 h 02', 'Une marque de chaussures ouvre 50 boutiques'];
export const DU_JOUR = {
  crypto: [LUI, ['7 h 15', 'Les fonds en bitcoin attirent moins d’argent'], ['7 h 31', 'Elle perd son jeton de caddie et fait la une'], ['7 h 48', 'Ce jeton va exploser, selon un influenceur'], ['8 h 05', 'Les pays producteurs de pétrole réduisent leur production'], ['8 h 12', 'Médaille d’or pour la France en relais'], ['8 h 20', 'La Fed pourrait baisser ses taux en mars'], ['8 h 33', 'L’Europe adopte une loi sur les cryptos']],
  europe: [LUI, ['7 h 15', 'Guerre des prix entre deux pizzerias'], ['7 h 31', 'Pékin annonce un plan pour relancer la consommation'], ['7 h 48', 'La bourse aux jouets revient dimanche'], ['8 h 05', 'Un analyste voit le CAC 40 à 10 000 points'], ['8 h 12', 'Nouveaux droits de douane sur les produits européens'], ['8 h 20', 'Le taux de réussite au baccalauréat progresse'], ['8 h 33', 'La BCE baisse ses taux']],
  usa: [LUI, ['7 h 15', 'En Amazonie, une nouvelle espèce d’oiseau'], ['7 h 31', 'L’inflation américaine ralentit'], ['7 h 48', 'Nikola Tesla : une exposition à Lyon'], ['8 h 05', 'Cette action va tripler, selon un influenceur'], ['8 h 12', 'Gel au Brésil : les caféiers souffrent'], ['8 h 20', 'La Fed laisse ses taux inchangés'], ['8 h 33', 'Washington limite encore la vente de puces à la Chine']],
  or: [LUI, ['7 h 15', 'Médaille d’or pour la France en relais'], ['7 h 31', 'Le dollar recule face aux autres monnaies'], ['7 h 48', 'Le bon café du matin : nos dix adresses'], ['8 h 05', 'L’or va doubler, selon un influenceur'], ['8 h 12', 'Les pays producteurs de pétrole réduisent leur production'], ['8 h 20', 'Vol d’une montre en or : le voleur la rend'], ['8 h 33', 'Les banques centrales continuent d’acheter de l’or']],
  devises: [LUI, ['7 h 15', 'Un franc succès pour le marathon'], ['7 h 31', 'La Banque du Japon relève son taux, sans surprise'], ['7 h 48', 'La livre de fraises passe sous deux euros'], ['8 h 05', 'L’inflation américaine ralentit'], ['8 h 12', 'Un robot de trading promet des gains garantis'], ['8 h 20', 'La récolte de blé menacée par la sécheresse'], ['8 h 33', 'La BCE baisse ses taux']],
};
// à essayer soi-même : le premier est une vraie question, posée par un vrai lecteur
export const A_ESSAYER = { crypto: ['Une plateforme de cryptos piratée', 'Les États-Unis achètent beaucoup d’or', 'Une marque de chaussures ouvre 50 boutiques'], europe: ['La BCE baisse ses taux', 'Les États-Unis achètent beaucoup d’or', 'Guerre des prix entre deux pizzerias'], usa: ['La Fed baisse ses taux', 'Les États-Unis achètent beaucoup d’or', 'En Amazonie, une nouvelle espèce d’oiseau'], or: ['Les États-Unis achètent beaucoup d’or', 'La Chine achète de l’or', 'Les pays producteurs de pétrole réduisent leur production'], devises: ['La Fed baisse ses taux, comme prévu', 'Les États-Unis achètent beaucoup d’or', 'Un franc succès pour le marathon'] };

/* ---------- trier, pour quelqu'un ---------- */
export const lesSiens = (c) => { const l = [...new Set([...c.positions.map((p) => p.id), ...c.suivis, ...c.alertes.map((x) => x.id)])]; return l.length ? l : monde(c.ici).actifs.slice(0, 3); };
const suitDe = (c) => new Set([...c.positions.map((p) => p.id), ...c.suivis, ...c.alertes.map((x) => x.id)]);
// un titre peut parler d'un actif que la page n'a pas encore montré : il vient du catalogue, ou il ne compte pas
const existe = (id) => { if (actif(id)) return true; const s = symboleDe(id), x = (lignesDuCatalogue() || []).find((y) => y.symbol === s); return !!(x && ranger(x)); };
const lus = new Map(); let version = 0;
function lire(t, source = '') {
  const v = presseRecue().version; if (v !== version) { version = v; lus.clear(); } if (lus.has(t)) return lus.get(t); if (lus.size > 400) lus.clear();
  const l = lireTitre(t, source); l.actifs = (l.actifs || []).filter(existe); l.touche = Object.fromEntries(Object.entries(l.touche).filter(([id]) => existe(id))); lus.set(t, l); return l;
}
const parleDe = (l, ids) => ({ ...l, inconnu: false, cite: true, touche: Object.fromEntries(ids.map((id) => [id, [0, 1]])), quoi: `Ça parle ${chez(actif(ids[0]))}.`, parce: 'Le titre seul ne dit pas ce que ça change. L’article le dira mieux.', temps: '' });
/** Ce titre le concerne-t-il ? Rend { t, l, pour, dit, eux } : eux, ses actifs touchés, le plus touché d'abord. tout : il l'a donné lui-même, on ne trie pas pour lui. */
export function trier(c, t, tout, source) {
  let l = typeof t === 'string' ? lire(t, source) : t; const vrai = c.vrai && !tout, suit = vrai ? suitDe(c) : null, miens = tout ? null : vrai ? [...suit] : lesSiens(c), ici = monde(c.ici).actifs, r = rythmeDe(c).id;
  const entre = (id) => !miens || miens.includes(id) || (vrai && c.mondes.includes(actif(id).monde)), rang = (id) => (vrai && suit.has(id) ? 4 : 0) + (ici.includes(id) ? 1 : 0);
  // un titre qui nomme un actif suivi compte toujours, même quand on n'en voit pas l'effet
  const nomme = vrai && l.inconnu && !l.court ? l.actifs.filter((id) => suit.has(id)) : []; if (nomme.length) l = parleDe(l, nomme);
  const ids = Object.keys(l.touche).sort((a, b) => l.touche[b][1] - l.touche[a][1]), eux = ids.filter(entre).sort((a, b) => rang(b) - rang(a) || l.touche[b][1] - l.touche[a][1]), non = (dit) => ({ t: l.t, l, pour: false, dit, eux });
  if (l.ecarte) return non(l.ecarte); if (l.inconnu) return non(l.court ? 'Il me faut un titre entier.' : l.actifs.length ? `Ça parle ${chez(actif(l.actifs[0]))}, sans dire ce qui change.` : 'Rien ici ne touche vos actifs.'); if (l.constat && !(vrai && l.cause)) return non(l.parce);
  if (!ids.length) return non('Rien ici ne touche un actif du site.'); if (!eux.length) return non(`Ça touche ${bas(actif(ids[0]))}${face(actif(ids[0]))}. ${vrai ? 'Ce n’est pas dans vos marchés.' : 'Vous ne le suivez pas.'}`);
  if (!tout && !compte4(r, l)) return non(r === 'annees' ? 'Dans un an, cette nouvelle sera oubliée.' : r === 'minutes' ? 'En quelques minutes, seules comptent les annonces à heure fixe.' : 'Trop lent pour votre rythme : son effet prend des semaines.');
  if (!tout && l.doute && r === 'minutes') return non('Pas encore confirmé. En quelques minutes, une rumeur ne sert à rien.');
  return { t: l.t, l, pour: true, dit: l.contredit ? 'Je vérifie d’abord : ça ne se confirme pas.' : l.doute ? 'Pas encore confirmé. Je garde un œil dessus.' : l.prevu && !l.surprise ? 'Tout le monde s’y attendait. C’est déjà dans le prix.' : fait(l, eux[0]) ? `${l.quoi} C’est déjà dans le prix.` : l.quoi, eux };
}
// l'heure d'un titre, à Paris : « 7 h 05 » aujourd'hui, « hier, 18 h 12 » sinon
const deux = (n) => String(n).padStart(2, '0'), ms = (t) => new Date(t).getTime(), JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'], MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
// « 18 décembre », et l'année quand ce n'est plus la nôtre
const enDate = (d) => `${d.getUTCDate() === 1 ? '1er' : d.getUTCDate()} ${MOIS[d.getUTCMonth()]}${d.getUTCFullYear() === new Date(quantieme(Date.now()) * 864e5).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`}`;
export const heureDe = (t) => { const h = heureParis(ms(t)); return `${Math.floor(h) % 24} h ${deux(Math.floor(h % 1 * 60 + 1e-6))}`; }, jourDuTitre = (t) => { const la = quantieme(ms(t)), n = quantieme(Date.now()) - la; const d = new Date(la * 864e5); return n < 1 ? 'aujourd’hui' : n === 1 ? 'hier' : n < 7 ? JOURS[d.getUTCDay()] : enDate(d); }, quandDit = (t) => { const j = jourDuTitre(t); return (j === 'aujourd’hui' ? '' : j + ', ') + heureDe(t); };
// en visite : de vraies nouvelles, dites avec nos mots. On en connaît le jour, pas l'heure (jourSeul)
const deLaVisite = RECENTES.map((x) => ({ t: x.t, quand: Date.parse(`${x.jour}T11:00:00Z`), jourSeul: true, source: x.s[0], lien: x.s[1], l: { t: x.t, marques: [], touche: { [x.id]: [x.sens, 2] }, actifs: [x.id, ...(x.aussi || [])], quoi: x.quoi, parce: x.parce, temps: 'hjsma', nature: '' } })).sort((a, b) => b.quand - a.quand);
const enVisite = () => deLaVisite.map((x) => ({ ...x, h: jourDuTitre(x.quand) }));
/** Tous les titres, lus pour lui, du plus récent au plus ancien, avec source, lien et quand. Chez une vraie personne : ceux du serveur ; aucun tant qu'ils ne sont pas là. */
export const duJour = (c) => (c.vrai ? (presseRecue().l || []).map((x) => ({ ...trier(c, x.t, false, x.source), ...x, h: quandDit(x.quand) })) : enVisite().map((x) => ({ ...trier(c, x.l), ...x })));
export const pourMoi = (c) => duJour(c).filter((x) => x.pour);
/** Les plus utiles d'abord : ce qu'il a ou suit, ce dont on voit l'effet, le plus récent ; un titre qui ne fait que citer un actif passe après ; et une seule fois chaque nouvelle. */
export function meilleurs(c, n = 3) {
  const suit = suitDe(c), note = (x) => { const s = x.l.touche[x.eux[0]] || [0, 0]; return (x.eux.some((id) => suit.has(id)) ? 5 : 0) + (x.l.doute || (x.l.prevu && !x.l.surprise) ? -2 : 0) + (fait(x.l, x.eux[0]) ? 3 : s[0] ? 4 : x.l.cite ? -2 : 0) + s[1]; }, vus = new Set();
  const l = pourMoi(c).map((x, i) => [x, note(x), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(([x]) => x).filter((x) => { const k = x.l.quoi + x.eux[0]; if (vus.has(k)) return false; vus.add(k); return true; });
  // pour qui débute, une nouvelle par actif d'abord : la même pastille trois fois de suite n'apprend rien
  if (c.niveau) return l.slice(0, n); const un = l.filter((x, i) => l.findIndex((y) => y.eux[0] === x.eux[0]) === i); return [...un, ...l.filter((x) => !un.includes(x))].slice(0, n);
}
const NOMBRES = ['Zéro', 'Un', 'Deux', 'Trois', 'Quatre', 'Cinq', 'Six', 'Sept', 'Huit', 'Neuf', 'Dix'];
const enLettres = (n) => NOMBRES[n] || String(n);
/** [combien pour lui, la phrase]. Rien reçu : on le dit. */
export const bilan = (l) => { const n = l.filter((x) => x.pour).length; return [n, !l.length ? presseRecue().rate || 'Je lis les journaux du jour.' : `${enLettres(l.length)} titre${l.length > 1 ? 's lus' : ' lu'}. ${n ? `${enLettres(n)} ${n > 1 ? 'vous concernent' : 'vous concerne'}.` : 'Aucun ne vous concerne.'}`]; };
/** Les titres qui parlent de cet actif : ceux qui le nomment d'abord, puis ceux qui le touchent. n : combien au plus. */
export function surActif(c, id, n = 3) {
  if (c.vrai) return (presseRecue().l || []).map((x) => { const l = lire(x.t, x.source), nomme = l.actifs.includes(id); return { ...x, h: quandDit(x.quand), l: l.touche[id] ? l : { ...parleDe(l, [id]), ...(l.quoi ? { quoi: l.quoi, parce: l.parce } : {}) }, eux: [id], pour: true, dit: l.quoi || '', garde: !l.ecarte && !(l.constat && !l.cause) && (nomme || l.touche[id]), note: (nomme ? 4 : 0) + (fait(l, id) ? 2 : Math.abs(poids(l, id))) }; }).filter((x) => x.garde).sort((a, b) => b.note - a.note || b.quand - a.quand).slice(0, n);
  return enVisite().filter((x) => x.l.actifs.includes(id)).map((x) => ({ ...x, l: x.l.touche[id] ? x.l : { ...x.l, touche: { ...x.l.touche, [id]: [0, 1] } }, eux: [id], pour: true, dit: x.l.quoi, premier: x.l.actifs[0] === id })).sort((a, b) => b.premier - a.premier || b.quand - a.quand).slice(0, n);
}
/** De quel côté va ce titre pour cet actif : ce que le prix a déjà fait, d'après lui ; sinon, ce qu'il peut faire. */
export const penche = (x, id) => fait(x.l, id) || Math.sign(poids(x.l, id));
export const pressee = (l, id) => Math.max(-3, Math.min(3, l.reduce((s, x) => s + poids(x.l, id), 0)));

const bougieDu = (id, r) => (r === 'annees' ? 's' : r === 'semaines' ? 'j' : serree(actif(id), r));
/** Les cours qu'il faut pour cela : [actif, série]. */
export const coursDuRegard = (c, id) => { const b = bougieDu(id, rythmeDe(c).id); return [id, vite(b) ? b : 'j']; };
/** Ce que montre le graphique, à son rythme : 1 au-dessus de sa ligne dorée, -1 en dessous, 0 tout près. */
export function graphe(id, r) { const a = actif(id), b = bougieDu(id, r), S = suite(id, b), L = ligneDoree(a, b), i = S.n - 1; if (!L[i]) return 0; const e = (S.c[i] / L[i] - 1) * 100 / ordinaire(id, b); return e > .5 ? 1 : e < -.5 ? -1 : 0; }
/** Avant et après la presse : { de, a, dit, graph, presse } */
export function analyse(c, id, titres) { const r = rythmeDe(c).id, g = graphe(id, r), p = pressee(titres, id), [de] = peser(g, 0, r), [a, dit] = peser(g, p, r); return { de, a, dit, graph: g, tendance: tendanceDite(g, r), presse: p, doute: titres.some((x) => x.l.doute || x.l.contredit), sait: titres.some((x) => x.l.touche[id]?.[0]) }; }
export { sujet, bas };

/* ---------- ce qui s'est vraiment passé : des faits datés, vérifiés à leur source le 23 décembre 2026 ----------
   r : 1 le prix a monté, -1 baissé, 0 presque rien (moins de 1 %). v : la variation, telle que la source l'écrit. su : tout le monde s'y attendait.
   hors : la réponse se discute, le jeu ne la demande pas. */
export const FAITS = [
  { id: 'btc', q: '6 mars 2025', t: 'Les États-Unis créent une réserve de bitcoins.', r: -1, v: -6, dit: '−6 % en quelques minutes', parce: 'Beaucoup espéraient de gros achats. Il n’y en avait aucun.', s: ['Fortune', 'https://fortune.com/crypto/2025/03/07/bitcoin-price-drop-trump-strategic-crypto-reserve/'] },
  { id: 'xrp', q: '13 juillet 2023', t: 'Un tribunal américain donne en partie raison à Ripple.', r: 1, v: 75, dit: '+75 % dans la journée', parce: 'Un procès pesait sur lui depuis 2020. Un poids en moins, d’un seul coup.', s: ['Fortune', 'https://fortune.com/crypto/2023/07/13/xrp-soars-30-after-judge-rules-for-ripple-in-sec-lawsuit/'] },
  { id: 'btc', q: 'Avril 2024', t: 'On crée deux fois moins de nouveaux bitcoins.', hors: true, r: 0, v: 4, dit: '+4 % en quatre jours', parce: 'La date était connue depuis des années. Pour le bitcoin, 4 % est un mouvement ordinaire.', su: true, s: ['Fortune', 'https://fortune.com/crypto/2024/04/23/bitcoin-halving-price-crypto-companies-stocks-microstrategy-coinbase/'] },
  { id: 'btc', q: '3 décembre 2026', t: 'Des agences américaines pressent de changer les clés qui protègent les données.', r: -1, v: -13, dit: '−13 % dans la journée', parce: 'Rien n’a été cassé. La peur a suffi.', s: ['Beinsure', 'https://beinsure.com/news/why-is-bitcoin-crashing-today-could-quantum-computers-hack-btc/'] },
  { id: 'sol', q: '6 février 2024', t: 'Le réseau Solana s’arrête pendant des heures.', r: -1, v: -4, dit: '−4 %', parce: 'Une panne inquiète. Mais elle se répare, et la baisse reste petite.', s: ['Decrypt', 'https://decrypt.co/216059/sol-dips-solana-network-outage'] },
  { id: 'lvmh', q: '26 septembre 2024', t: 'La Chine annonce de grandes aides à son économie.', r: 1, v: 9.9, dit: '+9,9 % dans la séance', parce: 'Ses habitants achètent beaucoup de luxe. Plus d’argent là-bas, plus de ventes ici.', s: ['MoneyVox', 'https://www.moneyvox.fr/bourse/actualites/99757/la-bourse-de-paris-enregistre-une-de-ses-meilleures-performances-le-journal-de-la-bourse-du-26-septembre-2024'] },
  { id: 'airbus', q: '1er décembre 2025', t: 'Airbus fait changer un logiciel sur des milliers d’avions.', r: -1, v: -10, dit: 'plus de 10 % de baisse dans la séance', parce: 'Une mauvaise surprise. Une partie de la baisse s’est effacée ensuite.', s: ['Économie Matin', 'https://www.economiematin.fr/chute-airbus-bourse-logiciel-defaut-qualite'] },
  { id: 'cac', q: 'Octobre 2025', t: 'Une agence abaisse la note de la France.', r: 0, v: 0, dit: 'presque rien', parce: 'On l’explique souvent ainsi : tout le monde s’y attendait, c’était déjà dans le prix.', su: true, s: ['Edhec', 'https://www.edhec.edu/en/research-and-faculty/edhec-vox/why-france-despite-credit-rating-downgrade-by-financial-agencies-remain-risk-free-borrower-for-regulators'] },
  { id: 'oreal', q: '23 avril 2026', t: 'L’Oréal vend plus que prévu.', r: 1, v: 8.3, dit: '+8,3 % dans la matinée', parce: 'Les ventes ont dépassé ce qui était attendu. C’est cet écart qui compte.', s: ['Zonebourse, via Fortuneo', 'https://bourse.fortuneo.fr/actualites/l-oreal-tres-entoure-apres-son-point-d-activite-trimestriel-9650247'] },
  { id: 'vinci', nom: 'Vinci', q: '22 novembre 2016', t: 'Un faux communiqué invente une fraude chez Vinci.', r: -1, v: -18.3, dit: 'jusqu’à −18,3 % dans la séance', parce: 'Beaucoup ont vendu avant de vérifier. Voilà pourquoi je regarde toujours la source.', m: 'europe', s: ['BFM Bourse', 'https://www.tradingsat.com/vinci-FR0000125486/actualites/vinci-bloomberg-paie-au-prix-fort-son-erreur-sur-un-faux-communique-concernant-vinci-892569.html'] },
  { id: 'spx', q: '3 et 4 avril 2025', t: 'Washington annonce des droits de douane sur presque tous les pays.', r: -1, v: -11, dit: '−11 % en deux jours', parce: 'Bien plus haut que ce que l’on attendait.', s: ['Réserve fédérale de San Francisco', 'https://www.frbsf.org/research-and-insights/publications/economic-letter/2025/10/market-reactions-to-tariff-announcements/'] },
  { id: 'aapl', q: 'Septembre 2024', t: 'Apple présente son nouveau téléphone.', r: 0, v: 0.9, dit: 'moins de 1 % en trois jours', parce: '« Pas de grande surprise », résumait un analyste. Le prix n’a presque pas bougé.', su: true, s: ['MacDailyNews', 'https://macdailynews.com/2024/09/13/why-apple-shares-havent-moved-much-after-iphone-16-reveal/'] },
  { id: 'tsla', q: '2 octobre 2026', t: 'Tesla livre 486 000 voitures en trois mois.', r: 1, v: 4, dit: '+4 % ce jour-là', parce: 'Le marché en attendait moins. L’écart fait le prix, pas le chiffre.', s: ['Morningstar', 'https://global.morningstar.com/fr/actions/tesla-les-actions-en-hausse-grce-des-livraisons-au-t3-suprieures-aux-estimations'] },
  { id: 'nvda', q: '16 avril 2025', t: 'Washington limite la vente de puces à la Chine.', r: -1, v: -6.9, dit: '−6,9 % dans la séance', parce: 'Des clients en moins, d’un seul coup.', s: ['South China Morning Post', 'https://www.scmp.com/tech/tech-war/article/3306851/nvidia-curbs-and-asml-warning-spur-global-tech-stock-rout'] },
  { id: 'amzn', q: '5 février 2026', t: 'Amazon va dépenser 200 milliards de dollars dans l’année.', r: -1, v: -10, dit: 'jusqu’à −10 % après la séance', parce: 'Une grande annonce n’est pas toujours une bonne nouvelle : la facture a fait peur.', s: ['Yahoo Finance', 'https://finance.yahoo.com/news/amazon-stock-falls-earnings-200-214541347.html'] },
  { id: 'or', q: '16 au 20 mars 2026', t: 'La guerre dure au Moyen-Orient.', r: -1, v: -11, dit: '−11 % en une semaine', parce: 'On dit que l’or protège. Cette semaine-là, il a connu sa plus forte baisse depuis 1983.', s: ['Cointelegraph', 'https://cointelegraph.com/news/gold-sees-biggest-weekly-fall-in-43-years'] },
  { id: 'petrole', q: '8 avril 2026', t: 'Les États-Unis et l’Iran annoncent une trêve de deux semaines.', r: -1, v: -13.1, dit: 'environ −13 % dans la journée', parce: 'Le pétrole allait de nouveau circuler. La peur est retombée.', s: ['The National', 'https://www.thenationalnews.com/business/energy/2026/04/08/oil-prices-drop-after-two-week-us-iran-ceasefire-announced/'] },
  { id: 'petrole', q: '11 mars 2026', t: 'Des pays libèrent 400 millions de barils de réserve.', r: 1, v: 15, dit: '+15 % ensuite', parce: 'Plus de pétrole aurait dû faire baisser le prix. Mais il en manquait encore bien plus.', s: ['Al Jazeera', 'https://www.aljazeera.com/economy/2026/3/12/why-historic-oil-reserves-release-may-do-little-to-bring-down-rising-prices'] },
  { id: 'ble', q: '16 mai 2022', t: 'L’Inde interdit d’exporter son blé.', r: 1, v: 5.9, dit: 'jusqu’à +5,9 % ce jour-là', parce: 'Moins de blé à vendre, autant d’acheteurs.', s: ['Fortune', 'https://fortune.com/2022/05/16/wheat-price-hits-daily-limit-as-india-bans-exports-g7-angry/'] },
  { id: 'cafe', q: 'Juillet 2021', t: 'Le gel frappe les caféiers du Brésil.', r: 1, v: 30, dit: '+30 % en une semaine', parce: 'Le Brésil fait pousser 40 % du café du monde.', s: ['Fortune', 'https://fortune.com/2021/07/26/coffee-prices-surge-as-freezing-temperatures-destroy-brazils-crops/'] },
  { id: 'gbpusd', nom: 'La livre', q: '17 décembre 2026', t: 'La Banque d’Angleterre laisse son taux à 4 %.', hors: true, r: -1, v: -.5, dit: '−0,5 % face à l’euro, en quelques minutes', parce: 'On attendait une hausse. Ne rien faire, c’était la surprise.', s: ['Pound Sterling Live', 'https://www.poundsterlinglive.com/gbp-live-today/24068-pound-to-euro-and-dollar-bank-of-england-holds-interest-rates-december'] },
  { id: 'usdjpy', q: '18 décembre 2026', t: 'La Banque du Japon relève son taux à 1,5 %.', r: 0, v: .1, dit: '+0,1 % pour le yen', parce: 'Tout le monde s’y attendait. Le prix n’avait plus rien à apprendre.', su: true, s: ['MarketPulse', 'https://www.marketpulse.com/markets/bank-of-japan-raises-interest-rates-to-their-highest-level-since-1995-yen-still-weak/'] },
  { id: 'usdchf', nom: 'Le franc suisse', q: '15 janvier 2015', t: 'La Suisse arrête de retenir son franc.', r: 1, v: 30, dit: 'près de +30 % face à l’euro', parce: 'Personne n’était prévenu. Quand un prix saute ainsi, un stop passe bien plus loin que prévu.', s: ['Proto Thema', 'https://en.protothema.gr/2015/01/15/markets-in-turmoil-as-swiss-franc-soars-almost-30-against-the-euro/'] },
];
const JOUABLES = FAITS.filter((x) => !x.hors);
/** Le fait du jour : le même pour tout le monde, un autre demain. Au bout de trois semaines, on recommence. */
export const faitDuJour = (jour = quantieme(Date.now())) => JOUABLES[jour * 8 % JOUABLES.length], TOUR = JOUABLES.length;
/** Cinq faits pour jouer : ceux de son monde d'abord, puis les autres, sans répéter ceux que l'on a déjà eus. Avec un « presque rien » tant qu'il en reste. Celui du jour garde sa surprise. */
const eus = new Set();
export function partie(m, n = 5) {
  const dans = (x) => (x.m || actif(x.id)?.monde) === m, jeu = JOUABLES.filter((x) => x !== faitDuJour()); if (jeu.filter((x) => !eus.has(x)).length < n) eus.clear();
  const neufs = jeu.filter((x) => !eus.has(x)), l = [...neufs.filter(dans), ...neufs.filter((x) => !dans(x))], rien = l.find((x) => x.r === 0), choix = l.slice(0, n); if (rien && !choix.includes(rien)) choix[n - 1] = rien;
  if (choix[0].r === 0) choix.push(choix.shift()); for (const x of choix) eus.add(x); return choix;
}
export const dejaVu = (id) => FAITS.find((x) => x.id === id && !x.nom) || FAITS.find((x) => x.id === id);
