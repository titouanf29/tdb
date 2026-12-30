// « Combien j'ai gagné ? », « j'ai perdu 0,17 € », « pourquoi je perds, je viens d'acheter ? » : Nord répond avec le vrai résultat du compte, frais dits.
// Jamais une félicitation d'avance : il ne se réjouit que si le compte est en gain. Et une petite perte fictive n'a pas droit aux mots que l'on garde pour l'argent réel.
import { actif, euros, signe, pct, gain, total, histoire, PERIODES, dIci } from './compte.js';
import { reel } from '../mondes.js';
import { lire, enClair, debanque } from '../nord.js';
import { nommeActif } from './guide.js';
import { actifsNommes } from './ordres.js';
import { sujet, bas, sur, chez } from './reperes.js';
import { epure, brut } from './simple.js';
import { lireBilan } from '../donnees/nord.js';
import { lireCourbe } from '../donnees/valeur.js';
import { regleFrais, sansFrais } from '../donnees/actes.js';
import { symboleDe } from '../donnees/symboles.js';

const cent = (v) => Math.round(v * 100) / 100, somme = (l, f) => cent(l.reduce((s, x) => s + f(x), 0)), nul = (v) => Math.abs(v) < .005;

/* ---------- reconnaître la question ---------- */
// comme les gens l'écrivent : « g gagné cb », « jen suis a combien », « jai -0€17 », « tu peux me dire combien j'ai gagné »
const VOULOIR = /^(?:(?:je (?:veux|voudrais)|j'aimerais|tu peux|vous pouvez|peux-tu|pouvez-vous) (?:me |bien )*(?:voir|savoir|connaitre|dire|montrer|donner|calculer) |dis[- ]moi )/;
const nette = (question) => enClair(lire(question)).replace(/−/g, '-').replace(/(\d)€(\d\d)\b/g, '$1,$2 €').replace(/(\d)(€|cts?\b|centimes?|euros?)/g, '$1 $2').replace(/[?!;:«»"()]|[.,](?!\d)/g, ' ').replace(/\bcb\b/g, 'combien').replace(/\ben gros\b/g, ' ')
  .replace(/\bg (?=gagn|perd|fait|encore|deja|rien|-)/g, "j'ai ").replace(/\bj ai\b/g, "j'ai").replace(/(?<!-)\bje (?=(?:perdu|gagner)\b)/g, "j'ai ").replace(/\bj'ai (\w+ )?gagner\b/g, "j'ai $1gagne").replace(/\bjen\b/g, "j'en").replace(/\best ce que\b/g, 'est-ce que').replace(/\s+/g, ' ').trim().replace(/^(?:(?:bravo|super|youpi|yes|ouais|voila|cool|zut|mince|merde|oups|oh|ah|aie|bonjour|bonsoir|salut|coucou|hello) )+(?=.)/, '').replace(/^(?:je suis )?(?:(?:trop|tres|super|vraiment|si) )*(?:contente?|heureuse|heureux|ravie?|fiere?)(?: (?:car|parce que|et))? (?=j'ai )/, '').replace(/\bqu'est-ce qui me fait (?:autant |tant )?perdre\b/, 'pourquoi je perds').replace(VOULOIR, '');
// ce qui parle d'autre chose que du compte : une hypothèse, les gens en général, un jeu, les impôts, une stratégie, l'art de limiter une perte
const AILLEURS = /\b(si|peux|peut|puis-je|pourr\w+|possible|vais|va|vas|aurai\w*|aurait|gagnerai\w*|perdrai\w*|perdre|gagner|risqu\w+|gens|traders?|particuliers?|moyenne|par (jour|mois|semaine|an|trades?|heure)|vie|temps|jours|serie|kilos?|quiz|defis?|jeux?|parties?|dormeur|match|badges?|niveaux?|points?|xp|lecons?|impots?|taxes?|declar\w+|strategies?|regles?|backtest|loto|retir\w+|recuper\w+|encaiss\w+|toucher|garder|limiter|couper|reduire|rattraper|proteger|securiser|laisser|courir)\b/;
// l'argent de la vraie vie : ces phrases gardent la réponse grave (nord.js)
const VRAI = /\b(en vrai|pour de vrai|vrai argent|vrais? euros?|reel\w*|economies|epargne|livret|pel|salaire|loyer|banque|banquier|credit|dettes?|pret|emprunt\w*|courtier|broker|etoro|binance|coinbase|trade republic|bourso\w*|degiro|revolut|fortuneo|kraken|bitpanda|casino|paris sportifs?|pmu|poker|winamax|betclic|ma femme|mon mari|mes parents|ma famille|mes enfants)\b/;
// le découragement aussi : on ne répond pas « rien de grave » à qui n'en peut plus
const CHAGRIN = /\b(degout\w*|marre|abandonn\w*|arrete tout|j'arrete|deprim\w*|pleur\w*|honte|desesper\w*|nul|nulle|decourag\w*|triste|dors|stress\w*|angoiss\w*|foutue?|tout (mon|perdu|perdre)|perdu? tout|perds tout|tous mes|toujours|tout le temps|sans arret|trop|enorm\w*|beaucoup|refaire)\b/;
// des économies qui fondent, une perte que l'on veut rattraper : la même réponse grave que partout, et jamais un chiffre du compte fictif
const FOND = /\b(?:economies|epargne|livret|pel|salaire|loyer|credit|pret|heritage|retraite|(?:ma|mes|mon) (?:femme|mari|parents|enfants|famille|conjointe?))\b/, S_EN_VA = /\b(?:je perds?|on perd|ca (?:baisse|chute|fond|plonge|s'effondre|descend)|(?:a|ont) (?:fondu|disparu)|fond(?:ent)?|parties? en fumee)\b/;
const RATTRAPER = /\b(?:recuper|rattrap|regagn|refai|compens)\w* (?:toutes? )?(?:(?:mes|ma|les|la) pertes?|ce que j'ai perdu|(?:l'|mon )argent (?:que j'ai )?perdu)\b/, grave = () => debanque("j'ai perdu 500 euros");
// une question courte qui ne contient que ces mots-là parle du compte, et de rien d'autre : au premier mot inconnu (« quiz », « impôts », « mot de passe »), on passe
const COURTS = new Set("je j'ai j'en ai-je suis-je m'a m'ont moi me mon ma mes on a ai suis est es sont est-ce que qu'est-ce ce c'est ca cela fait font il y en dis dis-moi dites dites-moi fais donne donne-moi donnez-moi montre montre-moi montrez-moi affiche voir savoir calcule calcule-moi combien quoi quel quelle quels quelles ou de du des l'argent argent sous fric thune thunes le la les un une peu au aux total totale final finalement tout globalement global globale depuis debut maintenant actuellement actuel actuelle actuels actuelles moment aujourd'hui jour journee matin soir cette semaine mois mois-ci ci coup alors bon et nord stp svp pas non encore deja enfin vraiment bien juste fictif fictifs fictive euros euro € compte portefeuille capital trades trade achats achat ventes vente positions exactement environ dans sur avec par rapport plus moins dessus dessous au-dessus zero".split(' '));
const ARGENT = /^(gagnee?s?|perds?|perdue?s?|pert|pertes?|gains?|resultats?|bilan|benefices?|benefs?|profits?|perfs?|performances?|rendement|pnl|p&l|plus-values?|moins-values?|positi(f|ve)|negati(f|ve)|gagnante?|perdante?|rentable|beneficiaire|hausse|baisse|vert|rouge|rapporte|empoche|latente?s?|realisee?s?)$/, MOI = /^(je|j'ai|j'en|ai-je|suis-je|m'a|me|mon|ma|mes)$/;
const seulement = (q) => { const l = q.replace(/ (?:sur|avec) .+$/, '').split(' '); return l.length > 1 && l.length < 15 && l.some((x) => ARGENT.test(x)) && l.some((x) => MOI.test(x)) && l.every((x) => ARGENT.test(x) || COURTS.has(x)); };
// qui trade déjà tape une commande : « pnl », « latent », « perf du jour »
const COMMANDE = /^(?:pnl|p&l|perfs?|performances?|resultat|bilan|latent|realise)(?: (?:total|global|actuel|du jour|jour|aujourd'hui|de la semaine|semaine|cette semaine|du mois|mois|ce mois))*$/;
const COMBIEN = /\bcombien (?:est-ce que )?(?:j'ai|ai-je|je|on a|ca m'a|m'a) (?:\w+ ){0,2}?(?:gagnee?s?|perdue?s?|perds?|pert|rapporte|empoche|fait de (?:gains?|pertes?|benefices?|benefs?|profits?|plus-values?))\b|\b(?:j'ai|on a|ca m'a) (?:\w+ ){0,2}?(?:gagnee?|perdue?|rapporte|fait) (?:\w+ ){0,3}?combien\b|\bje (?:gagne|perds?|pert) (?:\w+ ){0,3}?combien\b/;
const OU_J_EN_SUIS = /^(?:[\w']+ ){0,3}(?:je suis|j'en suis|on en est|j'suis) (?:a|de) combien(?: (?:la|maintenant|en tout|au total|aujourd'hui|depuis .+|en ce moment|exactement|avec .+|sur .+))*$|^(?:et |alors |bon |du coup )*(?:j'en suis ou|ou j'en suis|ou en suis-je|ou est-ce que j'en suis)(?: (?:la|maintenant|exactement|en ce moment|avec .+|sur .+))*$/;
const VAUT = /\bcombien (?:(?:il )?y a (?:sur|dans) (?:mon|mes)|(?:vaut|valent) (?:mon|mes) (?:compte|portefeuille|capital|argent|actifs?|achats?|positions?|lignes?|placements?))\b|\b(?:y a|ya) combien (?:sur|dans) mon\b|\b(?:valeur|total|montant) (?:de |du )?mon (?:compte|portefeuille|capital|argent)\b|\bmon (?:compte|portefeuille|capital) (?:vaut|fait) combien\b|\b(?:ou en est|ou en sont) mon (?:compte|portefeuille|capital|argent)\b|\bmon (?:compte|portefeuille|capital|argent) (?:il )?en est ou\b/;
const POURQUOI = /\b(pourquoi|comment ca se fait|c'est normal|normal que|a cause de quoi|explique[rz]?(?:[ -]moi)? pourquoi)\b/, JE_PERDS = /\b(?:je (?:perds?|perdr?e|pert)|j'ai (?:\w+ )?perdue?|j'ai (?:\w+ )?(?:-|moins)|je suis (?:\w+ )?(?:en (?:pertes?|negatif|moins|rouge|baisse)|negati\w+|perdante?|dans le (?:rouge|negatif)|a -)|c'est (?:deja )?(?:en )?(?:rouge|negatif|moins)|mon (?:compte|argent|total|solde|achat|action|capital|portefeuille|resultat|gain) (?:\w+ ){0,2}?(?:baisse|baisser|descend|diminue|perd|perdu|negatif|rouge|moins)|j'ai (?:rien|pas) gagne|je gagne (?:rien|pas)|il (?:me )?manque|(?:on|vous) m'(?:a|avez|ont) (?:pris|preleve|enleve|retire))\b|(?:^| )-\d/;
const VIENT_D_ACHETER = /\b(viens? (?:juste |a peine )?d'acheter|a peine achete|tout juste achete|juste (?:apres|achete)|venais d'acheter|des que j'achete|quand j'achete|apres (?:mon |l'|un )?achat|apres avoir achete|j'ai (?:juste |a peine |rien fait )?achete|j'ai rien vendu|rien vendu)\b/;
const SES_FRAIS = /\b(?:combien|total|mes|quels?|j'ai paye|ai-je paye)\b.{0,24}\bfrais\b|\bfrais\b.{0,20}\b(?:combien|j'ai (?:deja )?paye)\b/;
const NOMBRE = /(-)? ?(\d{1,3}(?: \d{3})+(?:[.,]\d+)?|\d+(?:[.,]\d+)?)(?!\d|[.,]\d) ?(€|euros?|eur|balles|centimes?|cts?|%|pour ?cent|k\b)?(?! ?(?:jours?|heures?|semaines?|mois|ans?|minutes?|secondes?|kilos?|fois|trades?|points?|parties?|lecons?|actions?|alertes?|personnes?)\b)/;
/** Une somme dite en euros : « 0,17 € », « 17 centimes », « 1 200 balles » ; ou une part, « 2 % ». */
function montantDit(q) { const m = q.match(NOMBRE); if (!m) return null; const v = +m[2].replace(/ /g, '').replace(',', '.'); if (!(v > 0)) return null; const part = /%|pour/.test(m[3] || ''); return { v: /^c/.test(m[3] || '') ? v / 100 : m[3] === 'k' ? v * 1000 : v, part, moins: !!m[1] }; }
const PERIODE = [['j', /\b(aujourd'hui|ce matin|ce soir|la journee|ce jour)\b/], ['s', /\b(cette semaine|la semaine|7 jours|sept jours)\b/], ['m', /\b(ce mois(?:-ci| ci)?|le mois|30 jours|trente jours)\b/]], AVANT = /\b(hier|avant-hier|dernier|derniere|passee?|cette annee|en 20\d\d|en (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre))\b/;
// « mon taux de réussite », « combien de trades gagnants » : ses ventes, comptées
const REUSSITE = /^(?:(?:c'est quoi|quel(?:le)?s? (?:est|sont)|donne[- ]moi|dis[- ]moi|montre[- ]moi|calcule(?:[- ]moi)?|et|j'ai|quel) )*(?:mon|mes) (?:(?:taux|pourcentage|stats?|statistiques?) (?:de |d'|des )?(?:reussite|gains?|gagnants?|trades? gagnants?|ventes? gagnantes?)|win ?rate|hit ?rate|trades? gagnants?|ventes? gagnantes?)(?: .{0,24})?$|\bcombien (?:de |d')(?:mes )?(?:trades?|ventes?|achats?|positions?|coups?|fois)(?: (?:j'ai|ai-je|ont ete|sont|est-ce que j'ai))? (?:gagnee?s?|gagnante?s?|perdante?s?|perdue?s?|reussie?s?|en gain|en perte)(?: (?:j'ai|ai-je|en tout|au total|depuis le debut|sur (?:mon compte|le site)))*$/;
/** Ce que la phrase demande au compte : { quoi : 'resultat' | 'ouinon' | 'valeur' | 'pourquoi' | 'perte' | 'gain' | 'frais' | 'reussite', somme, k }, ou null si elle parle d'autre chose. */
export function demandeDeResultat(question, sec = false) {
  const q = nette(question); if (VRAI.test(q) || /\bmot de passe\b|\b(?:mon|ma|un|une|mes|des) (?:potes?|amie?s?|copains?|copines?|collegues?|voisine?s?|cousine?s?|freres?|soeurs?|beau-frere|oncle|tante|patron|boss)\b|\bsuis (?:\w+ )?perdue?s?\b|\bperdue?s? (?:mon|ma|mes|le|la|les) (?!argent|sous|thunes?|fric)|\b(?:je|on) (?:fais|fait|vends?|garde) quoi\b|\b(?:quoi|que) faire\b/.test(q)) return null; const k = PERIODE.find(([, r]) => r.test(q))?.[0] || (AVANT.test(q) && !/\bderniere? (achat|vente|trade)\b/.test(q) ? 'avant' : 't');
  if (REUSSITE.test(q)) return { quoi: 'reussite', k: 't' };
  if (/\bfrais\b/.test(q)) return SES_FRAIS.test(q) && /\b(j'ai|mes|m'ont|m'a|ai-je)\b/.test(q) && !AILLEURS.test(q) ? { quoi: 'frais', k: 't' } : null;
  const m = montantDit(q), demande = POURQUOI.test(q), pert = JE_PERDS.test(q), vient = VIENT_D_ACHETER.test(q);
  if (pert && (demande || vient || /\bje (?:perds?|pert) deja\b/.test(q)) && !/\b(toujours|tout le temps|sans arret|a chaque fois|encore)\b/.test(q) && !(CHAGRIN.test(q) && !vient)) return { quoi: 'pourquoi', k: 't', neuf: vient, somme: m, moins: /\bmoins d'argent\b/.test(q) };
  const moi = /\b(j'ai|j'avais|je|on a|m'a|mon|ma|il me)\b/.test(q) || q.split(' ').length < 5, perte = /\b(perds?|perdue?s?|pert|pertes?|manque|moins)\b/.test(q) || !!m?.moins, gagne = /\b(gagnee?s?|gains?|benefices?|benefs?)\b|\+ ?\d/.test(q);
  if (m && moi && !demande && (perte || gagne) && !/\b(jeu|partie|quiz|points?|dormeur|match|defi|temps)\b/.test(q) && (m.v <= 5 || !AILLEURS.test(q))) return CHAGRIN.test(q) ? null : { quoi: perte ? 'perte' : 'gain', somme: m, k, fictif: /\b(fictif\w*|virtuel\w*|pour de faux|demo)\b/.test(q) };
  if (demande || AILLEURS.test(q) || /\bcomment\b/.test(q)) return null;
  if (VAUT.test(q)) return { quoi: 'valeur', k }; if (COMBIEN.test(q) || OU_J_EN_SUIS.test(q)) return { quoi: 'resultat', k };
  if (sec && COMMANDE.test(q)) return { quoi: 'resultat', k: /\bmois\b/.test(q) ? 'm' : /\bsemaine\b/.test(q) ? 's' : /\bjour\b/.test(q) ? 'j' : k };
  if (CHAGRIN.test(q) || !seulement(q)) return null;
  // « j'ai gagné », dit sans question : on le croit, chiffre en main. « je perds ? », « je gagne ou je perds » : on répond oui ou non
  const dit = !/\?\s*$/.test(question) && /^(?:(?:bon|et|alors|la) )*(?:j'ai|on a|je) (?:deja |enfin |encore |bien |un peu |juste )*(gagne|perdu|perds?|pert)(?: (?:(?:de l'|mon |un peu d')argent|(?:des|mes) sous|un peu|encore))?$/.exec(q);
  if (dit) return dit[1] === 'gagne' ? { quoi: 'gain', somme: null, k } : { quoi: 'perte', somme: null, k };
  if (/\b(combien|quoi|quel\w*|montre\S*|donne\S*|affiche|voir|savoir|dis-moi|calcule\S*|mes|mon|ma)\b|\bou\b(?! (?:je|j'ai|pas|non|en|dans|perd|gagn|bien|moins|plus))/.test(q) && !/\bmon (compte|portefeuille|capital)\b/.test(q)) return { quoi: 'resultat', k };
  return { quoi: 'ouinon', k };
}

/* ---------- compter ---------- */
// ce que le serveur sait des ventes d'avant : la page n'en connaît que les dernières. Relu à chaque question, il ne ment pas après une vente.
let ventes = null, parActif = null; const RIEN = { ventes: 0, gagnantes: 0, gain: 0, frais: 0 };
export async function lireVentes(c, d, question) {
  ventes = parActif = null; if (!c.vrai) return; const a = surQuoi(question), vendu = c.fermees.length > 0;
  [ventes, parActif] = await Promise.all([vendu ? lireBilan() : RIEN, a ? (vendu ? lireBilan(symboleDe(a.id)) : RIEN) : null, d.k === 's' || d.k === 'm' ? lireCourbe(c, d.k).catch(() => {}) : null]);
}
/** Le compte depuis le début. tout : frais compris ; ouvert et vendu : ses deux parts ; frais : ce que les ordres ont coûté, null si l'on ne sait pas ; base : la somme de départ, null si de l'argent fictif a été ajouté ou retiré. */
export function bilan(c, v = c.vrai ? ventes : null) {
  const l = c.positions, depart = c.vrai ? c.depart : 10000, compte = cent(total(c) - depart), ouvert = somme(l, gain), sansPrix = l.map((p) => actif(p.id)).filter((a) => a.prix === null), n = l.length;
  if (!v) return { tout: compte, base: depart, ouvert, vendu: null, frais: c.vrai ? null : 0, ventes: null, n, sansPrix, rien: !n && nul(compte) && !(c.fermees || []).length };
  const tout = cent(ouvert + v.gain), juste = Math.abs(tout - compte) < .06 + .01 * n; // au centime près, c'est le chiffre que l'accueil affiche
  return { tout: juste ? compte : tout, base: juste ? depart : null, ouvert, vendu: v.gain, frais: cent(somme(l, (p) => p.frais || 0) + v.frais), ventes: v.ventes, gagnantes: v.gagnantes, n, sansPrix, rien: !n && !v.ventes };
}
const surQuoi = (question) => { const q = nette(question); return nommeActif(q) || (reel.oui && actifsNommes(question).actifs[0]) || null; };

/* ---------- le dire ---------- */
const COUTS = ['Leçon : Les autres frais', '#/lecon/21'], RISQUE = ['Leçon : Gérer son risque', '#/lecon/7'];
// la taxe sur l'achat d'une grande action française se nomme : ce n'est pas un frais du courtier
const taxee = (l) => somme(l, (p) => p.taxe || 0) >= .005, lesFrais = (l) => (taxee(l) ? 'les frais et la taxe' : 'les frais'), deFrais = (l) => (taxee(l) ? 'de frais et de taxe' : 'de frais');
const maj = (t) => t[0].toUpperCase() + t.slice(1), petit = (t) => t[0].toLowerCase() + t.slice(1), liens = (c, B) => (B.n ? [['Voir mes actifs', '#/accueil/actifs']] : [['Voir mon compte', '#/accueil']]);
// ce qu'il en coûterait de tout vendre maintenant
const sortie = (c) => somme(c.positions.filter(dIci), (p) => p.fraisVente || 0);
// qui mise sur la baisse perd quand le prix monte : les mots suivent le côté
const courte = (p) => p.sens === 'SHORT', cote = (l) => (l.every(courte) ? { bouge: 'monté', entree: 'l’entrée', refermer: 'Refermer' } : { bouge: 'baissé', entree: 'l’achat', refermer: 'Vendre' });
const sansEux = (B) => (B.sansPrix.length ? ` Sans compter ${B.sansPrix.length > 1 ? `${B.sansPrix.length} actifs dont le prix n’arrive pas` : `le mouvement ${chez(B.sansPrix[0])} : son prix n’arrive pas`}.` : ''), ajoute = (B) => (B.base === null ? ' L’argent fictif ajouté ou retiré n’y compte pas.' : '');
const etes = (B) => `Vous êtes à ${nul(B.tout) ? euros(0) : signe(B.tout)} depuis le début`, part = (B) => (B.base && Math.abs(B.tout / B.base) >= .00005 ? pct(B.tout / B.base * 100) : '');
/** « Vous êtes à −0,17 € depuis le début, sur 10 000 € fictifs. » Qui a les bases lit aussi la part, dès qu'elle se voit. */
const depuisLeDebut = (c, B) => `${etes(B)}${B.base === null ? '' : !epure(c) && part(B) ? `, soit ${part(B)} de vos ${euros(B.base)} fictifs` : `, sur ${euros(B.base)} fictifs`}.`;
const quandPris = (c, B) => (c.positions.some(courte) ? (B.n + (B.ventes || 0) < 2 ? 'à l’entrée' : 'à chaque ordre') : B.n + (B.ventes || 0) < 2 ? (B.ventes ? 'à l’achat, puis à la vente' : 'à l’achat') : B.ventes ? 'à chaque achat et à chaque vente' : 'à chaque achat');
// d'où vient le chiffre : ce que les prix ont fait, ce que les ordres ont coûté
function desFrais(c, B) {
  if (!c.vrai) return ' C’est un compte d’exemple.'; if (B.frais === null) return ' Le détail de vos frais n’arrive pas en ce moment.'; if (!B.frais) return '';
  const prix = cent(B.tout + B.frais); if (B.tout < -.005 && prix > -.005) return ` Ce sont ${lesFrais(c.positions)} : ${euros(B.frais)}, pris ${quandPris(c, B)}.${prix > .005 ? ` Sans eux, vous seriez à ${signe(prix)}.` : ''}`;
  return !epure(c) ? ` Sans les ${euros(B.frais)} ${deFrais(c.positions)}, vous seriez à ${nul(prix) ? 'zéro' : signe(prix)}.` : B.tout < -.005 ? ` Dont ${euros(B.frais)} ${deFrais(c.positions)}, pris ${quandPris(c, B)}.` : ` Les ${euros(B.frais)} ${deFrais(c.positions)} sont déjà comptés.`;
}
const encore = (B) => (B.n && B.ventes ? ` Vos ventes ont donné ${signe(B.vendu)} ; ce que vous avez encore, ${signe(B.ouvert)}.` : B.n ? ' Ce chiffre bouge encore avec les prix.' : ' Tout est vendu : ce chiffre ne bouge plus.');
// qui trade déjà lit deux phrases, chiffres d'abord
const ligne = (B) => `${nul(B.tout) ? euros(0) : signe(B.tout)} depuis le début${part(B) ? `, soit ${part(B)}` : ''}.`, combien = (B) => `${B.ventes} vente${B.ventes > 1 ? 's' : ''}, ${B.gagnantes || 'aucune'} gagnante${B.gagnantes > 1 ? 's' : ''}`;
const technique = (c, B) => { const f = B.frais ? `, ${euros(B.frais)} ${deFrais(c.positions)} compris` : ''; return `${ligne(B)} ${B.n ? `Latent ${signe(B.ouvert)}${B.ventes ? `, réalisé ${signe(B.vendu)} (${combien(B)})` : ''}${f}.` : `Tout est réalisé${B.ventes ? ` : ${combien(B)}` : ''}${f}.`}${!c.vrai ? ' Compte d’exemple.' : B.frais === null ? ' Le détail des frais n’arrive pas.' : ''}`; };
const VIDE = (c) => [brut(c) ? `Aucun trade : ni position, ni vente. ${euros(total(c))} disponibles.` : `Rien pour l’instant : ni achat en cours, ni vente. Vos ${euros(total(c))} fictifs sont entiers.`, [['Choisir quoi acheter', '#/accueil/acheter']]];

function resultat(c, d, B) {
  const vaut = d.quoi === 'valeur' ? `Votre compte vaut ${euros(total(c))}${brut(c) ? '' : ', en argent fictif'}. ` : '', h = d.k === 'j' ? c.matin : (d.k === 's' || d.k === 'm') && (!c.vrai || c.courbes[d.k]) ? histoire(c, d.k)[0] : null;
  if (d.k === 'avant') return [`Je n’ai que le résultat d’aujourd’hui, pas celui d’une période passée. ${brut(c) ? technique(c, B) : depuisLeDebut(c, B)}`, liens(c, B)];
  if (h) { const v = cent(total(c) - h), quand = maj(PERIODES.find((x) => x[0] === d.k)[2]); return [`${vaut}${quand}, ${vaut ? 'il' : 'votre compte'} ${nul(v) ? 'n’a pas bougé' : `${v > 0 ? 'a gagné' : 'a perdu'} ${euros(Math.abs(v))}`}. ${brut(c) ? ligne(B) : `${depuisLeDebut(c, B)}${sansEux(B)}`}`, liens(c, B)]; }
  if (brut(c)) return [vaut + technique(c, B) + sansEux(B), liens(c, B)];
  const oui = d.quoi === 'ouinon' && `${nul(B.tout) ? 'Ni l’un, ni l’autre' : `Vous ${B.tout > 0 ? 'gagnez' : 'perdez'}${Math.abs(B.tout) < 100 ? ' un peu' : ''}`} : `;
  return [`${vaut}${oui ? oui + petit(depuisLeDebut(c, B)) : depuisLeDebut(c, B)}${desFrais(c, B)}${encore(B)}${ajoute(B)}${sansEux(B)}`, liens(c, B)];
}
// un actif nommé : sa ligne d'abord, puis ce que ses ventes ont donné
function surUnActif(c, a, d) {
  const l = c.positions.filter((p) => p.id === a.id), g = somme(l, gain), f = somme(l, (p) => p.frais || 0), v = c.vrai ? parActif : null, page = [`Voir ${bas(a)}`, `#/actif/${a.id}`];
  if (!l.length && !v?.ventes) return [`Ni gain, ni perte ${sur(a)} : ${v ? 'vous n’en avez jamais acheté' : 'vous n’en avez pas en ce moment'}.`, [page]];
  if (!l.length) return [`${maj(sur(a))}, ${v.ventes > 1 ? `vos ${v.ventes} ventes ont` : 'votre vente a'} donné ${signe(v.gain)}${v.frais ? `, ${euros(v.frais)} de frais compris` : ''}. ${brut(c) ? 'Plus de position.' : 'Vous n’en avez plus.'}`, [page]];
  if (a.prix === null) return [`Le prix ${chez(a)} n’arrive pas : je ne peux pas vous dire où vous en êtes. Réessayez dans un instant.`, [page]];
  return [`${maj(sur(a))}, vous êtes à ${nul(g) ? euros(0) : signe(g)} depuis ${l.some(courte) ? 'l’entrée' : 'l’achat'}${f ? `, ${euros(f)} de frais compris` : ''}.${d.quoi === 'pourquoi' && g < -.005 ? ' ' + cause(c, l, g, f, a) : ''}${v?.ventes ? ` Vos ventes d’avant ont donné ${signe(v.gain)}.` : ''}`, [page, ['Voir mes actifs', '#/accueil/actifs']]];
}
// pourquoi cette ligne est rouge : les frais d'abord, puis le prix
function cause(c, l, g, f, a) {
  const prix = cent(-(g + f)), apres = somme(l.filter(dIci), (p) => p.fraisVente || 0), F = lesFrais(l), m = cote(l); if (l.some(courte) && !l.every(courte)) return 'Vous y avez un achat et une vente à découvert : ce que l’un gagne, l’autre le perd.';
  if (!f) return l.every(courte) ? `Vous misez sur sa baisse, et son prix a un peu monté depuis : ${euros(prix)} de moins pour vous.` : `Le prix ${chez(a)} a un peu baissé depuis : ${euros(prix)} de moins.`; if (prix > .005) return l.every(courte) ? `Vous misez sur sa baisse, et son prix a monté : cela vous coûte ${euros(prix)}, et ${F} de l’entrée ${euros(f)}.` : `${prix > f ? `Le prix a pris ${euros(prix)}, et ${F} de ${m.entree} ${euros(f)}.` : `${maj(F)} de ${m.entree} ont pris ${euros(f)}, et le prix ${euros(prix)}.`}`;
  return `Ce sont ${F}, comptés dès ${m.entree} : le prix, lui, n’a pas ${m.bouge}.${apres >= .01 ? ` ${m.refermer} coûterait encore ${euros(apres)}.` : ''}`;
}
const ACHAT = (c) => (sansFrais(c) ? 'Avec le tarif choisi dans vos réglages, vos ordres ne coûtent rien : une ligne dans le rouge, c’est le prix qui a baissé.' : `Un achat commence souvent un peu dans le rouge : les frais partent tout de suite, ${regleFrais(c)}. La vente en prendra à peu près autant.`);
/** Le dernier achat d'une ligne qui en compte plusieurs, comme une ligne à lui seul. */
const dernierAchat = (p) => { const D = p?.dernier; return D ? { ...p, mise: D.mise, px: D.px, frais: D.frais || 0, taxe: D.taxe || 0, fraisVente: (p.fraisVente || 0) * D.mise / p.mise, dernier: null } : p; }, achete = (p) => String(p.dernier?.le || p.depuis || '');
function pourquoi(c, d, B) {
  const sec = brut(c), l = [...c.positions].sort((x, y) => achete(y).localeCompare(achete(x))), toute = d.neuf && l[0], p = toute && dernierAchat(toute), a = p && actif(p.id), avant = p && p !== toute;
  // « je viens d'acheter » : on parle de ce dernier achat, pas du compte entier
  if (avant && a.prix !== null && gain(p) > -.005 && gain(toute) < -.005) return [sec ? `Dernier achat ${sur(a)} : ${signe(gain(p))}. Toute la ligne : ${signe(gain(toute))}.` : `Ce n’est pas ce dernier achat : il est à ${signe(gain(p))}. C’est ce que vous aviez déjà ${sur(a)} qui pèse : en tout, ${signe(gain(toute))}.`, [[`Voir ${bas(a)}`, `#/actif/${a.id}`], COUTS]];
  if (p && a.prix !== null && gain(p) < -.005) {
    const g = gain(p), f = p.frais || 0, prix = cent(-(g + f)), apres = dIci(p) ? p.fraisVente || 0 : 0, F = lesFrais([p]), m = cote([p]), aussi = courte(p) ? 'votre vente à découvert' : 'votre achat', cet = courte(p) ? 'cette vente' : 'cet achat', tout = avant ? ` Avec ce que vous aviez déjà ${sur(a)}, vous êtes à ${signe(gain(toute))}.` : '', ici = [[`Voir ${bas(a)}`, `#/actif/${a.id}`], COUTS];
    if (sec) return [`${sujet(a)} : ${signe(g)}, dont ${euros(f)} ${taxee([p]) ? 'de frais et de taxe à l’entrée' : 'de frais d’entrée'}. La sortie coûtera ${euros(apres)}.${avant ? ` Toute la ligne : ${signe(gain(toute))}.` : ''}`, ici];
    if (!f) return [`Le prix ${chez(a)} a un peu ${m.bouge} depuis ${aussi} : ${euros(prix)} de moins${courte(p) ? ' pour vous' : ''}.${c.vrai ? '' : ' Dans cette visite, un achat ne compte pas de frais. Avec un compte, si.'}${tout}`, ici];
    return [prix < .005 ? `Ce sont ${F} : ${euros(f)} pour ${cet}, comptés tout de suite. Le prix, lui, n’a pas ${m.bouge}. ${m.refermer} coûterait encore ${euros(apres)} : il faut donc que le prix ${courte(p) ? 'baisse' : 'monte'} un peu, rien que pour revenir à zéro.${tout}` : `Pour deux raisons. ${maj(F)} d’abord : ${euros(f)} pour ${cet}, comptés tout de suite. Et le prix ${chez(a)} a un peu ${m.bouge} depuis : ${euros(prix)} de moins${courte(p) ? ' pour vous' : ''}.${tout}`, ici];
  }
  if (B.rien || (d.neuf && B.tout > -.005)) return [`${sec ? `Les frais d’entrée sont comptés tout de suite : ${regleFrais(c)}.` : ACHAT(c)} ${B.rien ? `Ici, rien n’est encore acheté : vos ${euros(total(c))} fictifs sont entiers.` : sec ? ligne(B) : `Au total, vous ne perdez pas : ${petit(depuisLeDebut(c, B))}`}`, [...(B.rien ? [] : liens(c, B)), COUTS]];
  if (B.tout > -.005) return [`${nul(B.tout) ? 'Vous n’avez rien perdu' : 'Au total, vous ne perdez pas'} : ${sec ? technique(c, B) : `${petit(depuisLeDebut(c, B))}${desFrais(c, B)}`}${sansEux(B)}`, liens(c, B)];
  const f = B.frais || 0, prix = cent(-(B.tout + f)), reste = B.n && f ? sortie(c) : 0;
  if (sec) return [`${ligne(B)} ${B.frais === null ? 'Le détail des frais n’arrive pas' : f ? `${euros(f)} de frais, ${signe(-prix)} sur les prix` : c.positions.some(courte) ? 'Les prix sont allés contre vous' : 'Les prix ont baissé depuis vos achats'}${B.n && B.ventes ? ` ; latent ${signe(B.ouvert)}, réalisé ${signe(B.vendu)}` : ''}.`, liens(c, B)];
  const quoi = B.frais === null ? 'Je n’arrive pas à lire vos frais en ce moment, je ne peux donc pas dire ce qui vient d’eux et ce qui vient des prix.' : !f ? (c.positions.some(courte) ? 'Les prix sont allés dans l’autre sens depuis, voilà tout.' : 'Les prix ont baissé depuis vos achats, voilà tout.') : prix < .005 ? `Ce sont les frais : ${euros(f)}, pris ${quandPris(c, B)}. ${prix < -.005 ? `Sans eux, vous seriez à ${signe(-prix)}.` : 'Les prix, eux, ne vous ont rien fait perdre.'}` : f >= prix ? `Surtout à cause des frais : ${euros(f)}, pris ${quandPris(c, B)}. Les prix ont fait le reste : ${euros(prix)}.` : `Les prix vous ont pris ${euros(prix)}, et les frais ${euros(f)}.`;
  return [`${quoi} ${depuisLeDebut(c, B)}${d.moins && B.n ? ` Et ${euros(cent(total(c) - c.especes))} sont placés : cet argent vous revient quand vous ${c.positions.some(courte) ? 'refermez' : 'vendez'}.` : reste >= .01 && prix < f ? ` ${c.positions.some(courte) ? 'Tout refermer' : 'Vendre'} coûterait encore ${euros(reste)}.` : ''}${ajoute(B)}${sansEux(B)}`, [...liens(c, B), f >= prix ? COUTS : RISQUE]];
}
// une somme dite est-elle celle du compte ? le total, la journée, une vente récente, une ligne ouverte ; au centime, ou à peu près
const chiffres = (c, B) => [[B.tout, B.base], [B.ouvert, 0], [cent(total(c) - c.matin), c.matin], ...c.positions.map((p) => [gain(p), p.mise]), ...(c.fermees || []).map((f) => [f.gain, f.mise])];
const connue = (c, B, m, sens, large) => chiffres(c, B).some(([v, base]) => { const x = m.part ? (base ? v / base * 100 : 0) : v; return x * sens > 0 && Math.abs(m.v - Math.abs(x)) <= (large ? Math.max(m.part ? .15 : .5, m.v * .06) : .015); });
const AILLEURS_VRAI = ' Et si vous parliez d’argent réel, arrêtez-vous un moment, et parlez-en à un proche.';
function perte(c, d, B) {
  const m = d.somme, sue = m && connue(c, B, m, -1, true), petite = m && !m.part && m.v <= 5;
  if (B.rien) return petite || d.fictif ? [`Pas ici : ${brut(c) ? 'aucun trade' : 'vous n’avez encore rien acheté'}, et vos ${euros(total(c))} fictifs sont entiers. ${d.fictif ? 'Dans un autre compte d’essai, c’est sans conséquence' : 'Si c’est ailleurs, regardez d’abord les frais'} : ${d.fictif ? 'on s’y trompe justement pour apprendre' : 'sur une petite somme, ils expliquent souvent tout'}.`, [d.fictif ? RISQUE : COUTS]] : null;
  // une somme que ce compte n'a pas perdue, ou une perte dite sans chiffre alors qu'il gagne : ce n'est peut-être pas de l'argent fictif
  if (d.fictif ? false : m ? !sue && !petite : B.tout > -.005) return null; const sur = d.fictif || (m && (petite || (connue(c, B, m, -1) && m.v < 50))); // une grosse somme, ou une somme dite à peu près, garde un mot pour l'argent réel
  if (brut(c)) return [`En fictif : ${technique(c, B)}`, liens(c, B)];
  return [`C’est de l’argent fictif : en vrai, vous n’avez rien perdu. ${depuisLeDebut(c, B)}${desFrais(c, B)}${sur ? '' : AILLEURS_VRAI}`, [...liens(c, B), B.frais && B.frais >= -B.tout / 2 ? COUTS : RISQUE]];
}
// « pourquoi je perds ? », sans avoir rien acheté ici : on le dit, et l'on donne les trois choses à regarder. De l'argent dit perdu (« mon argent », « toujours », une somme) garde sa réponse à lui, dans nord.js
const AILLEURS_DIT = /argent|economies|\b(tout|toujours|encore|trop|beaucoup|euros?|balles)\b|€|\d/;
const pasIci = (c) => [brut(c) ? `Aucun trade ici : vos ${euros(total(c))} sont entiers. Ailleurs, regardez dans l’ordre la taille, le stop, les frais.` : `Ici, vous n’avez encore rien perdu : rien n’est acheté, et vos ${euros(total(c))} fictifs sont entiers. Si c’est ailleurs, avec du vrai argent, regardez trois choses : la somme mise à chaque fois, la sortie décidée avant d’acheter, et les frais, pris à l’achat comme à la vente.`, [RISQUE, COUTS]];
const JUGER = 'Un gain ne dit pas encore si la méthode est bonne : elle se juge sur beaucoup de trades, pertes comprises.';
function gagne(c, d, B) {
  if (B.rien) return [`Pas encore ici : ${brut(c) ? 'aucun trade' : `rien n’est acheté, et vos ${euros(total(c))} fictifs sont entiers`}. ${JUGER}`, [['Leçon : Le plan de trading', '#/lecon/24'], RISQUE]];
  if (brut(c)) return [technique(c, B), liens(c, B)]; const sue = !d.somme || connue(c, B, d.somme, 1, true), v = c.vrai && c.fermees[0];
  if (B.tout > .005) return [`${sue ? 'Oui.' : 'Je ne retrouve pas ce chiffre dans votre compte.'} ${depuisLeDebut(c, B)}${desFrais(c, B)} ${JUGER}`, [...liens(c, B), RISQUE]];
  return [`${v && v.gain > .005 ? `Sur votre dernière vente, ${v.nom}, oui : ${signe(v.gain)}. Mais au total, ${petit(depuisLeDebut(c, B))}` : `Pas encore, au total. ${depuisLeDebut(c, B)}`}${desFrais(c, B)}`, liens(c, B)];
}
const payes = (c, B) => (B.rien ? VIDE(c) : !c.vrai ? [`Aucun : dans cette visite, un achat ne compte pas de frais. Avec un compte, si, comme en vrai : ${regleFrais(c)}.`, [COUTS]] : B.frais === null ? null : [`${euros(B.frais)}${taxee(c.positions) ? ' de frais et de taxe' : ''} depuis le début${B.ventes ? ', achats et ventes compris' : ', pour vos achats'}. ${brut(c) ? ligne(B) : `Ils sont déjà comptés dans votre résultat : ${nul(B.tout) ? euros(0) : signe(B.tout)}.`}`, [...liens(c, B), COUTS]]);

/** Ses ventes gagnantes. Avec peu de ventes, on le dit : ce compte ne prouve encore rien. */
function reussite(c, B) {
  const l = [...(c.vrai && B.ventes ? [['Voir mon journal', '/journal']] : []), ['Leçon : Le backtest', '#/lecon/26']]; if (!c.vrai) return ['Dans cette visite, je ne garde pas le détail des ventes. Avec un compte, je vous le donne.', l];
  if (B.ventes === null) return ['Le détail de vos ventes n’arrive pas en ce moment. Reposez-moi la question dans un instant.', l]; if (!B.ventes) return [brut(c) ? 'Aucune vente : rien à compter.' : 'Rien à compter pour l’instant : un achat se juge une fois vendu, et vous n’avez encore rien vendu.', l];
  const n = B.ventes, g = B.gagnantes || 0; return [`${g || 'Aucune'} vente${g > 1 ? 's' : ''} gagnante${g > 1 ? 's' : ''} sur ${n}${g ? `, soit ${Math.round(g / n * 100)} %` : ''}. ${n > 1 ? 'Ensemble, elles ont' : 'Elle a'} donné ${signe(B.vendu)}. ${n < 20 ? 'Avec si peu de ventes, ce chiffre ne prouve encore rien.' : 'À lire avec le gain moyen et la perte moyenne : seul, il ne dit pas si la méthode est bonne.'}`, l];
}

/** La réponse de Nord sur l'argent du compte : [texte, liens], avec son humeur, ou null si la question parle d'autre chose. Il ne se réjouit que d'un vrai gain. */
export function surLeCompte(c, question) {
  const q = nette(question); if (RATTRAPER.test(q) || (FOND.test(q) && S_EN_VA.test(q) && !/\bsi\b/.test(q))) return grave();
  const d = demandeDeResultat(question, brut(c)); if (!d) return null; const B = bilan(c), a = surQuoi(question), dire = (r, content) => r && Object.assign(r, { humeur: content && B.tout > .005 ? 'joie' : 'calme' });
  if (d.quoi === 'reussite') return dire(reussite(c, B)); if (a && ['resultat', 'ouinon', 'pourquoi'].includes(d.quoi)) return dire(surUnActif(c, a, d)); if (d.quoi === 'perte') return dire(perte(c, d, B)); if (d.quoi === 'gain') return dire(gagne(c, d, B), true); if (d.quoi === 'frais') return dire(payes(c, B));
  if (d.quoi === 'pourquoi' && B.rien && !d.neuf && !d.somme && !d.moins && !AILLEURS_DIT.test(q)) return dire(pasIci(c));
  if (d.quoi === 'pourquoi') return (B.rien && !d.neuf) || (d.moins && B.tout > -.005) || (d.somme && !d.somme.part && d.somme.v > 5 && !connue(c, B, d.somme, -1, true)) ? null : dire(pourquoi(c, d, B));
  return B.rien ? dire(VIDE(c)) : dire(resultat(c, d, B), true);
}
