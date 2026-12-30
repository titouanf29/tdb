// Ce que Nord dit d'un actif quand on le demande en deux mots : ses nouvelles, ses comptes, son dividende, son métier, s'il est cher, s'il est haut. La demande se lit dans court.js ; ce qui se lit sur le graphique est dans chiffre-dit.js.
// Des dates et des chiffres, jamais un verdict. Ce qui manque se dit : en visite, ni comptes ni vraie presse ; chez soi, ce qui n'arrive pas.
import { prixDe, reel, LECONS } from '../mondes.js';
import { titreDe } from '../nord.js';
import { symboleDe } from '../donnees/symboles.js';
import { depechesDe } from '../donnees/presse.js';
import { dossierDe } from '../donnees/analyse.js';
import { enGros, nb, pct } from './nombres.js';
import { epure, brut } from './simple.js';
import { sujet, bas, sur, chez } from './reperes.js';
import { mouvement } from './agir.js';
import { presseSur } from './presse-sur.js';
import { direRendezVous, quand } from './lecture.js';
import { mesures } from './poste.js';
import { origine } from './moteur.js';
import { monnaie, enEuros } from './compte.js';
import { place } from './regarder.js';
import { cEst } from './annees.js';
import { genre } from './guide.js';
import { facture, sansFrais, tarifDit } from '../donnees/actes.js';
import { tauxTaxe } from '../couts.js';

const uni = (...l) => l.filter(Boolean).join(' '), voir = (a) => [`Voir ${bas(a)}`, `#/actif/${a.id}`], connu = (v) => v !== null && v !== undefined;
const PRESSE = ['Voir les actualités', '#/presse'], ANNONCES = ['Leçon : Les annonces économiques', '#/lecon/13'], MARCHE = ['Leçon : Quel marché choisir ?', '#/lecon/2'], PALIERS = ['Leçon : Les supports et les résistances, en détail', '#/lecon/33'];
const LETTRES = ['', 'une', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix'], maj = (t) => t[0].toUpperCase() + t.slice(1);
const sonPrix = (a) => { const m = a.prix === null ? '' : mouvement(a); return m && `Son prix ${m}${reel.oui ? '' : ', en prix d’exemple'}.`; };
const PLUS_TARD = 'Réessayez dans un instant.', attendus = (a, quoi) => `${quoi} ${chez(a)} n’arrivent pas en ce moment. ${PLUS_TARD}`;

/* ---------- une grosse somme : en toutes lettres pour qui débute ---------- */
const MONNAIE = { USD: 'de dollars', EUR: 'd’euros', GBP: 'de livres', JPY: 'de yens', CHF: 'de francs suisses', SEK: 'de couronnes suédoises', NOK: 'de couronnes norvégiennes', DKK: 'de couronnes danoises', KRW: 'de wons', CNY: 'de yuans', INR: 'de roupies', HKD: 'de dollars de Hong Kong', TWD: 'de dollars de Taïwan' };
const enMots = (v, d) => { const [k, mot] = v >= 1e9 ? [1e9, 'milliard'] : [1e6, 'million'], x = v / k, n = x >= 10 ? Math.round(x) : Math.round(x * 10) / 10; return `${nb(n, Number.isInteger(n) ? 0 : 1)} ${mot}${n >= 2 ? 's' : ''} ${MONNAIE[d]}`; };
const somme = (c, v, d) => (epure(c) && MONNAIE[d] && v >= 1e6 ? enMots(v, d) : enGros(v, d));

/* ---------- où en est son prix, entre le plus bas et le plus haut de l'année ---------- */
function anneeDe(a) {
  try { const m = a.prix === null ? null : mesures(a.id); if (!m || !(m.haut > m.bas)) return null; const haut = Math.max(m.haut, a.prix), bas0 = Math.min(m.bas, a.prix); return { haut, bas: bas0, place: (a.prix - bas0) / (haut - bas0) * 100, entiere: origine(m.S, 'a') >= 0 }; } catch { return null; }
}
const HAUT = 'Haut ne veut pas dire trop haut : il peut monter encore, ou redescendre.', BAS = 'Bas ne veut pas dire bon marché : il peut baisser encore, ou remonter.', ENTRE = 'Cela ne dit pas où il ira.';
function situer(c, a, avant) {
  const an = anneeDe(a); if (!an) return { dit: uni(avant, a.prix === null ? attendus(a, 'Les prix') : `Je n’ai pas assez de jours de prix pour situer celui ${chez(a)}.`), liens: [voir(a), PALIERS] };
  const k = an.place, ou = k > 99.5 ? 'à son plus haut' : k < .5 ? 'à son plus bas' : place(k), px = (v) => prixDe(a, v), annee = an, liens = [voir(a), PALIERS];
  if (brut(c)) return { dit: uni(avant, `${avant ? 'Prix' : a.n} : ${px(a.prix)}, à ${nb(k, 0)}\u202f% de sa fourchette${an.entiere ? ' d’un an' : ''}, entre ${px(an.bas)} et ${px(an.haut)}.`), annee, liens };
  return { dit: uni(avant, `${an.entiere ? 'En un an' : 'Depuis qu’il est coté'}, le prix ${chez(a)} est allé de ${px(an.bas)} à ${px(an.haut)}. Il est ${ou}.`, k >= 200 / 3 ? HAUT : k <= 100 / 3 ? BAS : ENTRE), annee, liens };
}

/* ---------- un chiffre de ses comptes : [pour qui débute, pour qui a les bases, pour qui trade déjà] ---------- */
const MEME_METIER = 'Cela se compare entre entreprises du même métier.', c100 = (v) => nb(Math.abs(v), Math.abs(v) < 10 ? 1 : 0);
const COMPTES = {
  vaut: ['vaut', (v, a, c, e) => { const s = somme(c, v, e.devise); return [`Pour acheter toutes les actions ${chez(a)} d’un coup, il faudrait environ ${s}. C’est ce que l’on appelle sa capitalisation.`, `Toutes les actions ${chez(a)} réunies valent ${s} : c’est sa capitalisation. Elle change chaque jour, avec le prix.`, `Capitalisation ${chez(a)} : ${s}.`]; }],
  beta: ['beta', (v, a) => { const t = `Quand toute sa Bourse bouge de 1 %, ${bas(a)} bouge en moyenne de ${nb(Math.abs(v), 1)} %${v < 0 ? ', dans l’autre sens' : ''} : c’est son bêta. Il est mesuré sur le passé, et il change avec le temps.`; return [t, t, `Bêta ${chez(a)} : ${v < 0 ? '−' : ''}${nb(Math.abs(v), 2)}.`]; }],
  marge: ['marge', (v, a) => { const t = v < 0 ? `Quand ${bas(a)} vend pour 100 €, l’entreprise en perd ${c100(v)}, une fois tout payé : sa marge nette est négative.` : `Quand ${bas(a)} vend pour 100 €, il lui en reste ${c100(v)}, une fois tout payé : c’est sa marge nette.`; return [t, `${t} ${MEME_METIER}`, `Marge nette ${chez(a)} : ${pct(v, 1).replace('+', '')}.`]; }],
  dette: ['dette_sur_fonds', (v, a) => { const t = `Pour 100 € qui sont vraiment à elle, l’entreprise en a emprunté ${nb(v, 0)}. C’est sa dette, comparée à ses fonds propres.`; return [t, `${t} ${MEME_METIER}`, `Dette ${chez(a)} : ${nb(v, 0)}\u202f% des fonds propres.`]; }],
  roe: ['roe', (v, a) => { const t = `Pour 100 € confiés par ses actionnaires, l’entreprise en a ${v < 0 ? 'perdu' : 'gagné'} ${c100(v)} en un an : c’est son ROE.`; return [t, `${t} Il se lit avec sa dette : emprunter le gonfle.`, `ROE ${chez(a)} : ${pct(v, 1).replace('+', '')}.`]; }],
  pbr: ['prix_sur_fonds', (v, a) => { const t = `La Bourse paie ${bas(a)} ${nb(v, 1)} fois ses fonds propres : ce qui appartient à l’entreprise, une fois ses dettes retirées.`; return [t, `${t} ${MEME_METIER}`, `Prix sur fonds propres ${chez(a)} : ${nb(v, 1)}.`]; }],
};

/** Quand la place manque : d'abord les titres qui le nomment et que l'on sait lire. Ils se montrent ensuite du plus récent au plus ancien. */
const PESE = (t) => (t.nomme ? 2 : 0) + (t.sens ? 1 : 0) - (t.vague ? 3 : 0), recents = (x, y) => (y.quand || 0) - (x.quand || 0);
/** Une réponse par demande : { dit, liens }, et ce qui se dessine dessous : nouvelles (les titres), annee (sa place dans l'année). */
export const SUR_LUI = {
  // de la plus récente à la plus ancienne ; aucune n'est donnée pour la cause de ce que fait le prix
  nouvelles(c, { a }) {
    const sec = brut(c), l0 = presseSur(c, a.id, 6), l = l0.sort((x, y) => PESE(y) - PESE(x) || recents(x, y)).slice(0, sec ? 5 : epure(c) ? 2 : 3).sort(recents), n = l0.length, liens = [voir(a), PRESSE];
    if (!n) return { dit: uni(!c.vrai ? `Je n’ai rien lu ${sur(a)} dans les nouvelles de cette visite. Avec un compte, la liste se renouvelle toute la journée.` : depechesDe(symboleDe(a.id)) === null ? attendus(a, 'Les nouvelles') : `Je n’ai rien lu ${sur(a)} dans la presse de ces derniers jours.`, sonPrix(a)), liens };
    const deja = !c.vrai || sec ? '' : n > 1 ? 'Tout le monde les a déjà lues : le prix en tient sans doute compte.' : 'Tout le monde l’a déjà lue : le prix en tient sans doute compte.';
    const combien = !c.vrai ? `${maj(LETTRES[n] || String(n))} nouvelle${n > 1 ? 's parlent' : ' parle'} ${chez(a)}.` : `${maj(LETTRES[n] || String(n))} nouvelle${n > 1 ? 's' : ''} autour ${chez(a)}, ces derniers jours.${n > l.length ? ` En voici ${LETTRES[l.length]}.` : ''}`;
    return { dit: uni(combien, sonPrix(a), deja), nouvelles: l, liens };
  },
  resultats(c, { a }) {
    const sec = brut(c), liens = [voir(a), ANNONCES], nom = sujet(a);
    if (a.classe !== 'action') return { dit: a.classe === 'indice' ? `${nom} ne publie pas de résultats : il suit des entreprises, et chacune publie les siens.` : `${nom} ne publie pas de résultats : ${a.classe === 'fonds' ? 'c’est un fonds' : 'ce n’est pas une entreprise'}.`, liens };
    if (!c.vrai) return { dit: `Les comptes des entreprises manquent aux exemples. Sur le site, vous verrez quand ${bas(a)} publie ses résultats, et combien l’entreprise a gagné.`, liens };
    const d = dossierDe(a.id); if (!d) return { dit: attendus(a, 'Les comptes'), liens };
    const x = d.rendez_vous.find((y) => y.genre === 'resultats'), e = d.entreprise, date = x ? `${nom} publie ses prochains résultats ${quand(x)}.` : `Je n’ai pas encore la date des prochains résultats ${chez(a)}.`; if (!e || !connu(e.ventes) || !connu(e.benefice)) return { dit: uni(date, !sec && x && direRendezVous(x).s), liens };
    const perte = e.benefice < 0, V = somme(c, e.ventes, e.devise_comptes), B = somme(c, Math.abs(e.benefice), e.devise_comptes), plus = [['ventes', e.croissance_ventes], ['bénéfice par action', e.croissance_benefice]].filter(([, v]) => connu(v)).map(([t, v]) => `${t} ${pct(v, 1)}`);
    if (sec) return { dit: uni(date, `Sur douze mois : ventes ${V}, ${perte ? 'perte' : 'bénéfice'} ${B}.`, plus.length && `Derniers comptes, sur un an : ${plus.join(', ')}.`), liens };
    return { dit: uni(date, x && direRendezVous(x).s, `Sur douze mois, l’entreprise a vendu pour ${V}, et ${perte ? 'perdu' : 'gagné'} ${B}.`), liens };
  },
  dividende(c, { a }) {
    const sec = brut(c), liens = [voir(a), ANNONCES], nom = sujet(a);
    if (a.classe === 'indice') return { dit: 'Un indice ne verse rien : ce sont les entreprises qu’il suit qui versent un dividende, ou pas.', liens };
    if (a.classe === 'fonds') return { dit: `Je n’ai pas le dividende ${chez(a)} : certains fonds en versent un, d’autres le replacent.`, liens };
    if (a.classe !== 'action') return { dit: `${nom} ne verse pas de dividende : ce n’est pas une entreprise.`, liens };
    if (!c.vrai) return { dit: 'Les dividendes manquent aux exemples. Sur le site, vous verrez celui de chaque entreprise, et le jour où il se détache.', liens };
    const d = dossierDe(a.id); if (!d) return { dit: attendus(a, 'Les comptes'), liens }; const x = d.rendez_vous.find((y) => y.genre === 'dividende'), v = d.entreprise?.dividende;
    if (!v) return { dit: uni(`Je n’ai pas de dividende noté pour ${bas(a)}.`, x ? direRendezVous(x).t : !sec && 'Beaucoup d’entreprises n’en versent pas : elles gardent leurs gains pour grandir.'), liens };
    const taux = `${nb(v, 2)}\u202f%`, pour = Math.round(v * 10), soit = pour < 1 ? 'moins d’un euro' : `environ ${nb(pour, 0)} €`; // de 1 000 €
    if (sec) return { dit: uni(`${a.n} : rendement ${taux} par an.`, x && direRendezVous(x).t, 'Non versé sur le compte fictif.'), liens };
    return { dit: uni(`${nom} verse chaque année environ ${taux} de son prix : pour 1 000 € d’actions, ${soit}.`, x && uni(direRendezVous(x).t, 'Ce jour-là, le prix baisse souvent d’autant.'), 'Votre compte fictif n’en reçoit pas.'), liens };
  },
  // « frais Accor », « taxe sur LVMH » : sur 100 €, au tarif de cette personne. La taxe ne touche que l'achat d'une grande action française, jamais une vente à découvert
  frais(c, { a, q, mise = 100 }) {
    const taxee = tauxTaxe(symboleDe(a.id)) > 0, liens = [voir(a), ['Leçon : ' + titreDe(21), '#/lecon/21']], e = (v) => `${nb(v, 2)} €`, rien = !taxee && (a.classe === 'action' || /\btaxe/.test(q || '')) ? 'Pas de taxe : elle ne touche que les grandes entreprises françaises.' : '', fonds = a.classe === 'fonds' ? 'Un fonds prend aussi ses propres frais, déjà comptés dans son prix.' : '';
    if (!c.vrai) return { dit: uni('En visite, aucun frais n’est compté.', `Sur le site, ce sera ${/^(?:indice|matiere|devise)$/.test(a.classe) ? '0,02' : '0,1'} % à l’achat, puis à la vente${taxee ? '. Et 0,4 % de taxe à l’achat, parce que c’est une grande entreprise française' : ''}.`, rien, fonds), liens };
    const f = facture(c, a, mise), gratuit = sansFrais(c), pour = `${nb(mise, Number.isInteger(mise) ? 0 : 2)} €`, francaise = 'c’est une grande entreprise française', rendue = taxee && 'Si vous revendez le jour même, la taxe est rendue.';
    if (brut(c)) return { dit: uni(`${a.n} : ${gratuit ? 'aucuns frais' : `frais ${tarifDit(c, a)}`}${taxee ? `, ${gratuit ? 'mais' : 'plus'} 0,4 % de taxe à l’achat` : ''}.${mise !== 100 && f.achat + f.taxe ? ` Pour ${pour} : ${e(f.achat + f.taxe)} à l’achat${f.vente ? `, ${e(f.vente)} à la vente` : ''}.` : ''}`, taxee && 'La taxe est rendue en cas de revente le jour même. Rien à découvert.', rien && 'Pas de taxe à l’achat.', fonds), liens };
    if (gratuit) return { dit: uni(`Un achat ${sur(a)} est sans frais ici : c’est le tarif choisi dans vos réglages.`, taxee && `Il reste la taxe, ${e(f.taxe)} pour ${pour} : ${francaise}.`, rendue, rien, fonds), liens };
    return { dit: uni(`Un achat de ${pour} ${sur(a)} coûte ${e(f.achat)} de frais${taxee ? `, plus ${e(f.taxe)} de taxe : ${francaise}` : ''}. À la vente, comptez ${e(f.vente)} encore.`, rendue, rien, fonds), liens };
  },
  // « cher » se compare à ce que l'entreprise gagne ; sans entreprise, il ne reste que la place du prix dans son année
  cher(c, { a }) {
    const sec = brut(c), nom = sujet(a); if (a.classe !== 'action') return situer(c, a, sec ? '' : a.classe === 'indice' || a.classe === 'fonds' ? 'Je n’ai pas de quoi dire s’il est cher. Voici où en est son prix.' : `${nom} ne fait pas de bénéfices : « cher » ne s’y mesure pas. Voici où en est son prix.`);
    if (!c.vrai) return situer(c, a, 'Les comptes des entreprises manquent aux exemples : sans eux, « cher » ne se mesure pas. Voici où en est son prix.');
    const d = dossierDe(a.id), e = d?.entreprise; if (!d) return situer(c, a, attendus(a, 'Les comptes')); if (!e?.per) return situer(c, a, connu(e?.benefice) && e.benefice < 0 ? 'L’entreprise perd de l’argent : son prix ne se compare pas à ses bénéfices.' : `Je n’ai pas le bénéfice ${chez(a)}.`);
    const fois = nb(e.per, e.per < 100 ? 1 : 0), liens = [voir(a), MARCHE];
    if (sec) return { dit: uni(`${a.n} : PER ${fois}${e.prix_sur_fonds ? `, prix sur fonds propres ${nb(e.prix_sur_fonds, 1)}` : ''}.`, 'Se compare entre entreprises du même métier.'), liens };
    return { dit: epure(c) ? `Un prix seul ne le dit pas : on le compare à ce que l’entreprise gagne. ${nom} vaut ${fois} années de ses bénéfices. Beaucoup, ou peu ? Cela se juge entre entreprises du même métier.` : `Cher par rapport à quoi ? ${nom} vaut ${fois} années de bénéfice : c’est son PER. Haut, les acheteurs paient d’avance une croissance qu’ils espèrent. Il se compare entre entreprises du même métier.`, liens };
  },
  haut: (c, { a }) => situer(c, a, ''),
  // « dette Apple », « capitalisation LVMH » : un chiffre, et ce qu'il veut dire
  comptes(c, { a, cle }) {
    const nom = sujet(a), liens = [voir(a), MARCHE]; if (a.classe !== 'action') return { dit: a.classe === 'indice' ? `${nom} n’a pas de comptes à lui : il suit des entreprises, et chacune a les siens.` : a.classe === 'fonds' ? `${nom} est un fonds, pas une entreprise : il n’a ni ventes, ni bénéfices à lui.` : a.classe === 'crypto' && cle === 'vaut' ? `Je n’ai pas la capitalisation ${chez(a)}. C’est son prix, multiplié par toutes les pièces déjà en circulation.` : `${nom} n’a pas de comptes : ce n’est pas une entreprise.`, liens };
    if (!c.vrai) return { dit: 'Les comptes des entreprises manquent aux exemples. Sur le site, vous verrez ce que vaut chaque entreprise, ce qu’elle vend et ce qu’elle gagne.', liens };
    const d = dossierDe(a.id); if (!d) return { dit: attendus(a, 'Les comptes'), liens }; const [champ, dire] = COMPTES[cle], v = d.entreprise?.[champ];
    return { dit: connu(v) ? dire(v, a, c, d.entreprise)[brut(c) ? 2 : epure(c) ? 0 : 1] : `Je n’ai pas ce chiffre pour ${bas(a)}.`, liens };
  },
  // « Apple en euros » : son prix, et ce qu'il fait au taux du moment
  euros(c, { a }) {
    const liens = [voir(a)], prix = prixDe(a); if (a.prix === null) return { dit: attendus(a, 'Les prix'), liens };
    if (a.classe === 'indice') return { dit: uni(`${sujet(a)} se compte en points, pas en euros : ${prix}.`, 'Ce qui se lit, c’est sa hausse ou sa baisse, en %.', sonPrix(a)), liens };
    if (monnaie(a) === 'EUR') return { dit: uni(`Ici, le prix ${chez(a)} est déjà en euros : ${prix}.`, sonPrix(a)), liens };
    const e = enEuros(a), v = e !== null && `${nb(e, e >= 1e4 ? 0 : e >= 1 ? 2 : e >= .01 ? 4 : 6)} €`;
    return { dit: !v ? `${sujet(a)} vaut ${prix}. Le taux de change n’est pas arrivé : je ne peux pas encore le dire en euros.` : brut(c) ? `${a.n} : ${prix}, soit ${v} au taux du moment.` : `${sujet(a)} vaut ${prix}, soit environ ${v} au taux du moment. Quand vous achetez ici, la conversion se fait toute seule.`, liens };
  },
  // « que fait Nvidia ? » : son métier, quand on l'a écrit. Sinon on le dit, et l'IA complète si elle est là (demander, dans parler.js)
  activite(c, { a }) {
    const metier = cEst(a.id), g = genre(a), nom = a.classe === 'devise' ? a.n : sujet(a), n = a.id === 'or' ? 5 : a.classe === 'devise' ? 17 : 0, liens = [voir(a), LECONS[n] ? [`Leçon : ${titreDe(n)}`, `#/lecon/${n}`] : MARCHE], [m0, ...reste] = metier, dit = /^Windows/.test(metier) ? metier : m0 && m0.toLowerCase() + reste.join('');
    if (!metier) return { dit: uni(`${brut(c) ? `${a.n} : ${g}` : `${nom}, c’est ${g}`}.`, a.classe === 'action' ? 'Son métier n’est pas encore écrit ici.' : '', sonPrix(a)), liens, demander: true };
    // « une crypto : une crypto pour les virements » se dirait deux fois
    return { dit: uni(a.classe !== 'action' ? `${nom}, c’est ${/^(?:Une|La) crypto /.test(metier) ? '' : `${g} : `}${dit}` : brut(c) ? `${a.n}, ${g} : ${dit}` : `${nom}, c’est ${g}. Son métier : ${dit}`, sonPrix(a)), liens };
  },
};
