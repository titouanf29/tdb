// « actu Tesla », « score Apple », « Apple long ou short ? » : un actif, et un ou deux mots. C'est ce que l'on écrit d'abord, quand on est pressé.
// On ne reconnaît que cela : dès qu'il reste un autre mot, la phrase suit le chemin des autres questions (personnel.js, puis guide.js). Les réponses sont dans court-dit.js.
import { lire } from '../nord.js';
import { actifsNommes, auClair, sansMots } from './ordres.js';

const R = (s) => new RegExp(`(^| )(?:(?:l'|d'|le|la|les|un|une|des|du|ses|son|sa|ton|votre|vos|quelles?|quels?) )*(?:${s})(?= |$)`);
// [ce que l'on veut, les mots qui le disent, ceux qui peuvent rester à côté]
const SORTES = [
  ['score', R('score(?: de nord)?')],
  ['nouvelles', R('quoi de (?:neuf|nouveau)|(?:neuf|nouveau)|revue de presse|(?:dernieres? )?(?:actus?|actualites?|news|nouvelles?|depeches?)|presse|journaux|articles?'), /^(?:lire|lu|parlent?|dernieres?|derniers?|fraiches?|importantes?|recente?s?)$/],
  ['avis', R('(?:positions? )?(?:longue|long|short|courte) ou (?:longue|long|short|courte)|(?:acheter|achat|buy) ou (?:vendre|vente|shorter|short|sell)|(?:vendre|vente|sell) ou (?:acheter|achat|buy)|tendances?(?: haussieres?| baissieres?)?|avis|signa(?:l|ux)|(?:bonnes? |belles? )?(?:opportunites?|occasions?)')],
  ['prevoir', R('(?:hausse|haussiere?) ou (?:a la )?(?:baisse|baissiere?)|(?:baisse|baissiere?) ou (?:a la )?(?:hausse|haussiere?)|demain|(?:semaine|annee) prochaine|mois prochain|previsions?|pronostics?|avenir')],
  ['resultats', R("(?:prochaine?s? |derniere?s? )?(?:publications? (?:des )?)?(?:resultats?|benefices?|chiffre d' affaires|comptes)(?: (?:trimestriels?|annuels?|financiers?))?"), /^(?:quand|date|dates|publie|publient|annonce|annoncent|prochaine?s?|derniere?s?|donne|donnent|sortent|tombent|combien|fait)$/],
  ['dividende', R('(?:prochaine?s? |derniere?s? )?dividendes?'), /^(?:quand|date|combien|verse|versent|verser|paie|paye|paient|donne|touche|distribue|rapporte|tombe|tombent|rendement|prochaine?s?|derniere?s?|annuel)$/],
  ['cher', R('(?:(?:trop|pas|tres|plutot|vraiment|assez|si) )*(?:cheres?|chers?|surcotee?s?|surevaluee?s?|survalorisee?s?|sous-cotee?s?|sous-evaluee?s?)|per|valorisation'), /^(?:vaut|a)$/],
  ['haut', R('(?:(?:trop|tres|plutot|vraiment|assez|encore|deja|si) )*(?:hautes?|hauts?|basses?|bas)(?: ou (?:basses?|bas))?')],
];
// le moment où l'on demande n'ajoute rien ; pour des nouvelles, une durée courte non plus
const LA = R("ce (?:matin|midi|soir)|cet apres-midi|cette nuit|en ce moment|en direct|en bourse|tout de suite|du (?:jour|moment)|aujourd'hui|maintenant|actuellement"), RECENT = R('hier|(?:de )?cette semaine|(?:de )?ces derniers jours|ces jours-ci|ce mois-ci');
const ARTICLES = /^(?:(?:le|la|les|l'|du|de|des|d'|sur|action|actions)\s?)*$/, VIDE = /^(?:un|une|en|au|a|et|pour|chez|par|avec|est|sont|c'est|il|elle|ils|elles|son|sa|ses|ce|cette|ca|quel|quelle|quels|quelles|quoi|que|qu'|qui|y|t-il|a-t-il|dit|disent|dis|dis-moi|donne|donnez|donne-moi|donnez-moi|montre|montre-moi|voir|affiche|je|veux|voudrais|titre|cours|prix|est-ce|est-il|est-elle|svp|stp|merci|nord|alors)$/;
/** { quoi, a (l'actif), score : on demande le chiffre, dollar : il se lit dans le prix de l'euro, à l'envers } ou null. */
export function court(question) {
  const l = question.replace(/[’ʼ‘`´]/g, "'").replace(/\b(long|achat|acheter|hausse)\s?\/\s?(short|vente|vendre|baisse)\b/gi, '$1 ou $2').replace(/[?!;:«»"(),…]+|\.(?=\s|$)/g, ' ').replace(/(^|\s)([dl])'(?=\S)/gi, "$1$2' ").split(/\s+/).filter(Boolean);
  if (l.length < 2 || l.length > 14) return null; const crie = (m) => /^[A-Z][A-Z0-9.=^-]+$/.test(m) && question !== question.toUpperCase(); // « actu CA » : un sigle, pas « ça »
  for (const [quoi, r, autour] of SORTES) {
    let m = sansMots(l, r); if (!m) continue; for (let i = 0; i < 3; i++) m = sansMots(m, LA) || (quoi === 'nouvelles' && sansMots(m, RECENT)) || m;
    const nom = m.filter((x) => crie(x) || !(VIDE.test(auClair(x)) || autour?.test(auClair(x)))).join(' ').replace(/(^| )([dl])' /gi, "$1$2'"), { actifs, reste } = actifsNommes(nom, false, true);
    if (actifs.length !== 1 || !ARTICLES.test(reste) || (quoi === 'resultats' && lire(nom) === 'total' && nom !== 'Total')) continue; // « résultat total » : une somme, pas TotalEnergies
    if (quoi === 'cher' && /^(?:binance|coinbase|robinhood|revolut)$/.test(lire(nom))) continue; // ce que coûte un courtier, pas son action
    return { quoi: quoi === 'score' ? 'avis' : quoi, a: actifs[0], ...(quoi === 'score' ? { score: true } : {}), ...(actifs[0].id === 'eurusd' && /\bdollars?\b/.test(lire(nom)) && !/\beur/.test(lire(nom)) ? { dollar: true } : {}) };
  }
  return null;
}
