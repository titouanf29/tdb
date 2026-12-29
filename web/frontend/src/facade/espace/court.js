// « actu Tesla », « score Apple », « RSI de l'or », « Apple long ou short ? » : un actif, et quelques mots. C'est ce que l'on écrit d'abord, quand on est pressé.
// On ne reconnaît que cela : dès qu'il reste un autre mot, la phrase suit le chemin des autres questions (personnel.js, puis guide.js). Les réponses sont dans court-dit.js ; celles qui se lisent sur le graphique, dans chiffre-dit.js.
import { lire } from '../nord.js';
import { actifsNommes, auClair, sansMots } from './ordres.js';
import { cEst } from './annees.js';
import { sigleDe } from './noms-courts.js';
import { symboleDe } from '../donnees/symboles.js';

const R = (s) => new RegExp(`(^| )(?:(?:l'|d'|le|la|les|un|une|des|du|ses|son|sa|ton|votre|vos|quelles?|quels?) )*(?:${s})(?= |$)`);

/* ---------- un chiffre de son graphique : [lequel, les mots qui le disent, ce qu'il faut savoir de plus] ---------- */
// le plus précis d'abord : « haut du jour » avant « haut », « sommets et creux » avant « sommet », « force relative » après le RSI, dont c'est aussi le nom
const UN_AN = "(?:d' un an|annuel(?:le)?s?|de l' annee|(?:sur|en|des?|depuis) (?:un an|1 an|l' annee|une annee|(?:les )?52 (?:dernieres )?semaines)|52 semaines)", AN = `(?: ${UN_AN})?`, DU_JOUR = "(?:du jour|de la (?:seance|journee)|d' aujourd'hui)", TOUJOURS = '(?:historiques?|absolus?|de tous les temps|depuis toujours)';
const moyenne = (n) => `(?:mm|ma|sma|moyennes?(?: mobiles?)?(?: simples?)?(?: a| de| sur| des)?) ?(?:les )?${n}(?: (?:derniers? )?(?:jours?|seances?|periodes?))?`, EXTREME = 'surachet\\w*|survendue?s?|surachats?|surventes?', GRAND = '(?:(?:prochaine?s?|premiere?s?|derniere?s?|principa(?:l|ux|les?)|grande?s?|niveaux?|zones?)(?: de)? )*';
const CHIFFRES = [
  ['sommets', '(?:derniers? )?sommets? et (?:(?:les|ses|derniers?) )*creux|creux et (?:(?:les|ses|derniers?) )*sommets?|structure(?: (?:de marche|du prix|de tendance))?'],
  ['record', `records?(?: ${TOUJOURS})?|(?:prix|cours) record|ath|all[ -]time[ -]high|(?:plus hauts?|sommets?|pic|max(?:imum)?) ${TOUJOURS}`, { cote: 'haut' }],
  ['record', `atl|all[ -]time[ -]low|(?:plus bas|creux|min(?:imum)?) ${TOUJOURS}`, { cote: 'bas' }],
  ['seance', `(?:plus )?(?:hauts?|bas)(?: et (?:le )?(?:plus )?(?:hauts?|bas))? ${DU_JOUR}|(?:extremes?|fourchettes?) ${DU_JOUR}|(?:prix|cours) d' ouverture(?: ${DU_JOUR})?|(?:prix|cours) de cloture|derniere cloture|cloture (?:d' hier|de la veille|precedente)`],
  ['croise', `croix (?:doree|de la mort)|(?:golden|death) cross|${moyenne(50)} (?:et|contre|vs) (?:(?:la|sa) )?${moyenne(200)}|mm ?50 ?/ ?(?:mm ?)?200`],
  ['m20', moyenne(20)], ['m50', moyenne(50)], ['m200', moyenne(200)], ['moyennes', moyenne('\\d+'), { autre: true }], ['moyennes', 'mm|moyennes? mobiles?(?: simples?)?'],
  ['rsi', `rsi(?: ?14)?(?: jours?)?|indice de force relative|(?:${EXTREME})(?: ou (?:${EXTREME}))?`], ['macd', 'macd'], ['sto', 'stochastiques?|stoch'], ['adx', 'adx(?: ?14)?|force de (?:(?:la|sa) )?tendance'],
  ['atr', 'atr(?: ?14)?|(?:jours?|mouvements?) ordinaires?|amplitude(?: moyenne)?'], ['hv', 'volatilites?|vola|agitation'], ['vol', "volumes?(?: (?:d' echanges?|echanges?))?"], ['bandes', '(?:bandes? )?(?:de )?bollinger|bandes'], ['force', 'force relative'],
  ['fibo', '(?:(?:niveaux?|retracements?|repères?|reperes?)(?: de)? )?fibo(?:nacci)?'],
  ['niveaux', `${GRAND}supports? (?:et|ou) (?:(?:les?|la|ses|sa|son|de) )*resistances?|${GRAND}resistances? (?:et|ou) (?:(?:les?|la|ses|sa|son|de) )*supports?|niveaux(?: (?:cles?|importants?|techniques?|de prix))?|niveau (?:cle|important|technique)|paliers?`],
  ['niveaux', `${GRAND}supports?|planchers?`, { cote: 'bas' }], ['niveaux', `${GRAND}resistances?|plafonds?`, { cote: 'haut' }],
  ['haut', `plus hauts?${AN}|hauts? ${UN_AN}|sommets?${AN}|pic${AN}|(?<!\\bun )max(?:imum)?${AN}|(?:prix|cours) (?:max(?:imum)?|le plus haut)${AN}`], ['bas', `plus bas${AN}|bas ${UN_AN}|creux${AN}|(?<!\\bun )min(?:imum)?${AN}|(?:prix|cours) (?:min(?:imum)?|le plus bas)${AN}`],
  ['perf', 'performances?|perfs?|rendements?|evolutions?|variations?|progression|historiques?(?: des? (?:(?:ses|son) )?(?:prix|cours))?'],
  // une durée toute seule : « Apple 5 ans ». « Apple sur un an » est déjà un geste (ordres.js), « acheter pour 5 ans » un projet
  ['perf', "cette annee|ytd|depuis (?:janvier|(?:le )?debut (?:de )?(?:l' annee|l' an)|le 1er janvier)", { duree: 'jan' }], ['perf', '(?<!\\b(?:sur|en|depuis|pour|dans) )(?:1|un) an', { duree: 'a' }], ['perf', '(?<!\\b(?:pour|dans|ici) )(?:(?:sur|en|depuis|les|ces) )*(?:6|six) (?:derniers )?mois', { duree: 'e' }],
  ...[['r', '3|trois'], ['c', '5|cinq'], ['d', '10|dix']].map(([k, n]) => ['perf', `(?<!\\b(?:pour|dans|ici) )(?:(?:sur|en|depuis|les|ces) )*(?:${n}) (?:dernieres )?(?:ans|annees)`, { duree: k }]),
];
// sur combien de temps : « performance d'Apple cette année », « variation de l'or sur 6 mois »
const DUREES = Object.entries({
  jan: "(?:depuis )?(?:(?:le )?(?:debut|1er janvier)(?: de)?(?: l' annee| l' an)?|janvier)|cette annee|annee en cours|ytd", jour: "journalier(?:e)?s?|quotidien(?:ne)?s?|du jour|de la (?:seance|journee)|aujourd'hui", r: '(?:3|trois) (?:dernieres )?(?:ans|annees)', c: '(?:5|cinq) (?:dernieres )?(?:ans|annees)', d: '(?:10|dix) (?:dernieres )?(?:ans|annees)',
  e: '(?:6|six) (?:derniers )?mois|semestre|semestriel(?:le)?s?', t: '(?:3|trois) (?:derniers )?mois|(?:ce )?trimestre|trimestriel(?:le)?s?', m: '(?:(?:1|un|le|ce|dernier) )*mois(?:-ci| ci| dernier)?|mensuel(?:le)?s?|30 (?:derniers )?jours', s: '(?:(?:1|une|la|cette) )*semaine(?: derniere)?|hebdo(?:madaire)?s?|7 (?:derniers )?jours', a: "(?:(?:1|un|une|l'|d') )*(?:an|annee)|annuel(?:le)?s?|12 (?:derniers )?mois",
}).map(([k, s]) => [k, R(`(?:(?:sur|en|depuis|pendant|ces|derniere?s?) )*(?:${s})`)]);
const AUTOUR = /^(?:indicateurs?|signa(?:l|ux)|valeur|actuel(?:le)?s?|combien|ou|vaut|donne|lire|regarde[rz]?|explique[rz]?|explique-moi|expliquez-moi|au-dessus|en-dessous|dessus|dessous|sous|loin|pres|proches?|ecart|deja|encore|vraiment|tres|trop|journalier)$/;
const DANS_L_ANNEE = R(UN_AN), DANS_LE_JOUR = R("du jour|aujourd'hui|de la (?:seance|journee)|ce (?:matin|midi|soir)|cet apres-midi|cette nuit");

/* ---------- le reste : [ce que l'on veut, les mots qui le disent, ceux qui peuvent rester à côté, ce qu'il faut savoir de plus] ---------- */
const METIER = /^(?:dans|comme|travaille|vie|exactement|precisement|au|juste|deja)$/;
const SORTES = [
  ['score', R('score(?: de nord)?')],
  ['nouvelles', R('quoi de (?:neuf|nouveau)|(?:neuf|nouveau)|revue de presse|(?:dernieres? )?(?:actus?|actualites?|news|nouvelles?|depeches?)|presse|journaux|articles?'), /^(?:lire|lu|parlent?|dernieres?|derniers?|fraiches?|importantes?|recente?s?)$/],
  ['avis', R('(?:positions? )?(?:longue|long|short|courte) ou (?:longue|long|short|courte)|(?:acheter|achat|buy) ou (?:vendre|vente|shorter|short|sell)|(?:vendre|vente|sell) ou (?:acheter|achat|buy)|tendances?(?: haussieres?| baissieres?)?|avis|signa(?:l|ux)|(?:bonnes? |belles? )?(?:opportunites?|occasions?)')],
  ['prevoir', R('(?:hausse|haussiere?) ou (?:a la )?(?:baisse|baissiere?)|(?:baisse|baissiere?) ou (?:a la )?(?:hausse|haussiere?)|demain|(?:semaine|annee) prochaine|mois prochain|previsions?|pronostics?|avenir')],
  ['resultats', R("(?:prochaine?s? |derniere?s? )?(?:publications? (?:des )?)?(?:resultats?|benefices?|chiffre d' affaires|comptes)(?: (?:trimestriels?|annuels?|financiers?))?"), /^(?:quand|date|dates|publie|publient|annonce|annoncent|prochaine?s?|derniere?s?|donne|donnent|sortent|tombent|combien|fait)$/],
  ['dividende', R('(?:prochaine?s? |derniere?s? )?dividendes?'), /^(?:quand|date|combien|verse|versent|verser|paie|paye|paient|donne|touche|distribue|rapporte|tombe|tombent|rendement|prochaine?s?|derniere?s?|annuel)$/],
  // ce que coûte un ordre sur lui, en plus de son prix
  ['frais', R("(?:combien de )?(?:frais|taxes?|commissions?)(?: (?:et|ou) (?:(?:de|la|les) )?(?:frais|taxes?|commissions?))?(?: (?:d' (?:achat|ordre)|de (?:vente|courtage)|a l' achat|a la vente))?"), /^(?:combien|paie|paye|payer|paient|faut|acheter|achete|vendre|vends|achat|vente|donne|coute|coutent|francaise|quand|si|on|j'achete|j'en achete|j'ai|je)$/, { somme: true }],
  ...[['vaut', "(?:capitalisations?|capi)(?: boursieres?)?|market[ -]?cap(?:italisation)?|val(?:eur|orisation) boursiere|combien vaut (?:(?:l'|la) )?(?:entreprise|societe|boite)"], ['beta', 'betas?'], ['marge', 'marges?(?: (?:nettes?|beneficiaires?))?'], ['dette', 'dettes?|endettements?|endettee?s?'], ['roe', 'roe|rentabilite des (?:fonds|capitaux) propres'], ['pbr', 'pbr|price to book|prix sur (?:(?:ses|les) )?(?:fonds|capitaux) propres']].map(([cle, mots]) => ['comptes', R(mots), AUTOUR, { cle }]),
  ['activite', R("(?:que|qu'est-ce que) (?:fait|vend|fabrique|produit)(?: (?:(?:l'|la|le) )?(?:entreprise|societe|boite|groupe))?|(?:fait|fabrique|vend|produit) quoi|secteurs?(?: d' activite)?|activites?|metiers?|qui est|c'est quoi comme (?:entreprise|societe|boite|secteur|activite)"), METIER],
  ...CHIFFRES.map(([cle, mots, plus]) => ['chiffre', R(mots), AUTOUR, { cle, ...plus }]),
  ['euros', R('(?:(?:convertie?|conversion) )?en euros?|en eur'), AUTOUR],
  ['cher', R('(?:(?:trop|pas|tres|plutot|vraiment|assez|si) )*(?:cheres?|chers?|surcotee?s?|surevaluee?s?|survalorisee?s?|sous-cotee?s?|sous-evaluee?s?)|per|valorisation'), /^(?:vaut|a)$/],
  ['haut', R(`(?:plus )?hauts?${AN} (?:et|ou) (?:(?:les?|ses|son) )*(?:plus )?bas${AN}|(?:plus )?bas${AN} (?:et|ou) (?:(?:les?|ses|son) )*(?:plus )?hauts?${AN}|fourchettes?${AN}|extremes?${AN}|bornes?${AN}|(?:(?:sur|les) )*52 semaines|(?:(?:trop|tres|plutot|vraiment|assez|encore|deja|si) )*(?:hautes?|hauts?|basses?|bas)(?: ou (?:basses?|bas))?`)],
  // en dernier : « c'est quoi le RSI d'Apple » demande son RSI. Et seulement quand on a écrit ce que c'est
  ['quoi', R("c'est quoi|qu'est-ce que(?: c'est(?: que)?)?|qu'est ce que(?: c'est(?: que)?)?")],
];
// le moment où l'on demande n'ajoute rien ; pour des nouvelles, une durée courte non plus
const LA = R("ce (?:matin|midi|soir)|cet apres-midi|cette nuit|en ce moment|en direct|en bourse|tout de suite|du (?:jour|moment)|aujourd'hui|maintenant|actuellement"), RECENT = R('hier|(?:de )?cette semaine|(?:de )?ces derniers jours|ces jours-ci|ce mois-ci');
const ARTICLES = /^(?:(?:le|la|les|l'|du|de|des|d'|sur|action|actions)\s?)*$/, VIDE = /^(?:un|une|en|au|a|et|pour|chez|par|avec|est|sont|c'est|il|elle|ils|elles|son|sa|ses|ce|cette|ca|quel|quelle|quels|quelles|quoi|que|qu'|qui|y|t-il|a-t-il|dit|disent|dis|dis-moi|donne|donnez|donne-moi|donnez-moi|montre|montre-moi|voir|affiche|je|veux|voudrais|titre|cours|prix|est-ce|est-il|est-elle|svp|stp|merci|nord|alors)$/;
// l'actif est dit par ses lettres, « WTI », « aapl », et non par son nom
// « rsi tte », « frais tte » : seul à côté du mot, un sigle se lit aussi en minuscules. Ces mots-là sont pourtant des mots
const PAS_UN_SIGLE = /^(?:bas|haut|bon|fort|fin|max|min|net|nul|top|cher|lent|vite|plus|tres|trop|est|ou|ma|mon|mes|ses|son|sa|moi|toi|lui|ici|la|oui|non|ok|jour|mois|an|ans|all|info|now|vs|en|on|un|le|les|de|du|des|et|ca|si|eux|nous|vous|tout|sans|avec|note|vrai|faux|quoi|cap|once|life|key|real|open|full|site|nord|stop|day|well|play|live|date|prix|cours|gain)$/;
const parSesLettres = (nom, a) => { const t = lire(nom).replace(/^(?:le |la |les |l')/, ''); return !!sigleDe(t) || /^[a-z]{3,4} ?\/ ?[a-z]{3,4}$/.test(t) || (t !== lire(a.n) && t === symboleDe(a.id).replace(/(?:-USD|=[FX]|\.[A-Z]+)$/, '').toLowerCase()); };
const enMots = (question) => question.replace(/[’ʼ‘`´]/g, "'").replace(/\b(long|achat|acheter|hausse)\s?\/\s?(short|vente|vendre|baisse)\b/gi, '$1 ou $2').replace(/[?!;:«»"(),…]+|\.(?=\s|$)/g, ' ').replace(/(^|\s)([dl])'(?=\S)/gi, "$1$2' ").split(/\s+/).filter(Boolean);
// « quels frais pour 1 000 € d'Accor » : la somme se compte, elle ne nomme rien
const SOMME = /(\d{1,3}(?:[\s.]\d{3})+|\d+)(?:,(\d{1,2}))?\s?(?:€|(?:euros?|eur)(?![a-z/]))/i;
// d'une séance, ce que l'on veut d'abord : sa clôture, ses deux bornes, une seule, ou son ouverture
const VISE = [['cloture', /\bcloture\b/], ['haut', /\b(?:plus )?hauts?\b/], ['bas', /\b(?:plus )?bas\b/], ['haut', /\b(?:extremes?|fourchettes?)\b/]];
/** { quoi, a (l'actif), score : on demande le chiffre ; cle : lequel, cote : 'haut' | 'bas', duree : sur combien de temps, vise : ce que l'on veut d'une séance } ou null. */
export function court(question) {
  const l = enMots(question);
  if (l.length < 2 || l.length > 14) return null; const crie = (m) => /^[A-Z][A-Z0-9.=^-]+$/.test(m) && question !== question.toUpperCase(); // « actu CA » : un sigle, pas « ça »
  for (const [quoi, r, autour, plus = {}] of SORTES) {
    const s = plus.somme && question.match(SOMME), v = s ? +`${s[1].replace(/\D/g, '')}.${s[2] || 0}` : 0, mise = v >= 1 && v <= 1e6 ? v : 0; let m = sansMots(s ? enMots(question.replace(s[0], ' ')) : l, r), { cle, duree } = plus; if (!m) continue; const bord = quoi === 'haut' || cle === 'haut' || cle === 'bas';
    if (cle === 'perf' && !duree) for (const [k, x] of DUREES) { const y = sansMots(m, x); if (y) { m = y; duree = k; break; } }
    // « plus haut d'Apple aujourd'hui » : celui de la séance ; « Apple est au plus haut aujourd'hui » : celui de l'année
    if (bord) { m = sansMots(m, DANS_L_ANNEE) || m; const y = cle && !m.some((x) => auClair(x) === 'au') && sansMots(m, DANS_LE_JOUR); if (y) { m = y; cle = 'seance'; } }
    const n = m.length; for (let i = 0; i < 3; i++) m = sansMots(m, LA) || (quoi === 'nouvelles' && sansMots(m, RECENT)) || m; if (quoi === 'activite' && m.length < n) continue; // « que fait Apple aujourd'hui » : son prix, pas son métier
    const nom = m.filter((x) => crie(x) || !(VIDE.test(auClair(x)) || autour?.test(auClair(x)))).join(' ').replace(/(^| )([dl])' /gi, "$1$2'"), par = actifsNommes(nom, quoi === 'chiffre' && /^(?:de )?(?:l')?argent$/.test(lire(nom)), true), { actifs, reste } = !par.actifs.length && /^[a-z][a-z0-9.]{1,5}$/.test(nom) && !PAS_UN_SIGLE.test(nom) ? actifsNommes(nom, true, true) : par; // à côté d'un indicateur, l'argent est le métal
    if (actifs.length !== 1 || !ARTICLES.test(reste) || (quoi === 'resultats' && lire(nom) === 'total' && nom !== 'Total')) continue; // « résultat total » : une somme, pas TotalEnergies
    if ((quoi === 'cher' || quoi === 'frais' || cle === 'niveaux') && /^(?:binance|coinbase|robinhood|revolut)$/.test(lire(nom))) continue; // ce que coûte un courtier, ou son service d'aide ; pas son action
    if (quoi === 'frais' && /^(?:bnp|bnp paribas|la societe generale|societe generale|socgen|le credit agricole|credit agricole|ing|hsbc|amundi)$/.test(lire(nom))) continue; // les tarifs de sa banque
    if (quoi === 'comptes' && cle !== 'vaut' && actifs[0].classe !== 'action') continue; // « marge bitcoin » : celle du levier, pas celle d'une entreprise
    if (quoi === 'euros' && actifs[0].classe === 'devise') continue; // « dollar en euros » : la carte de la paire le dit déjà
    if (quoi === 'quoi' && (!cEst(actifs[0].id) || parSesLettres(nom, actifs[0]) /* ce que veulent dire ces lettres : sens.js */ || (actifs[0].id === 'argent' && !/metal/.test(lire(question))))) continue; // « c'est quoi l'argent » : le vôtre, ou le métal ? guide.js répond aux deux
    return { quoi: { score: 'avis', quoi: 'activite' }[quoi] || quoi, a: actifs[0], ...(quoi === 'score' ? { score: true } : {}), ...plus, ...(cle ? { cle } : {}), ...(duree ? { duree } : {}), ...(mise ? { mise } : {}), ...(cle === 'seance' ? { vise: VISE.find(([, r]) => r.test(lire(question)))?.[0] } : {}) };
  }
  return null;
}
/** « et Nvidia ? », « pareil pour l'or » : l'actif sur lequel on repose la même question, ou null. */
export function pareil(question) {
  const m = enMots(question).join(' ').replace(/(^| )([dl])' /gi, "$1$2'").match(/^(?:et|pareil|idem|(?:la )?m[eê]me chose)(?: (?:pour|sur|avec|celui|celle|ceux|celles))* (.+)$/i); if (!m) return null;
  const { actifs, reste } = actifsNommes(m[1], false, true); return actifs.length === 1 && ARTICLES.test(reste) ? actifs[0] : null;
}
