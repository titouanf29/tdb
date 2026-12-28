// « cours du cacao », « acheter OpenAI » : ce que l'on cherche souvent, et que le site n'a pas. Le dire tout de suite vaut mieux qu'une réponse à côté, et l'on dit comment le demander.
// Un nom entré depuis dans la liste des actifs est reconnu avant (ordres.js) : il n'arrive jamais jusqu'ici. Pourquoi il manque, on ne le suppose pas.
import { lire } from '../nord.js';
import { actifsNommes } from './ordres.js';
import { brut } from './simple.js';

const MATIERES = { cacao: 'Le cacao', uranium: 'L’uranium', lithium: 'Le lithium', nickel: 'Le nickel', charbon: 'Le charbon', riz: 'Le riz', the: 'Le thé', cobalt: 'Le cobalt', zinc: 'Le zinc', plomb: 'Le plomb', etain: 'L’étain', avoine: 'L’avoine', caoutchouc: 'Le caoutchouc', 'huile palme': 'L’huile de palme' }; // sans ses petits mots, que AUTOUR retire
const NOMS = ['OpenAI', 'Anthropic', 'Mistral', 'Stripe', 'Revolut', 'Lego', 'Ikea', 'Rolex', 'Chanel', 'Leclerc', 'Decathlon', 'Ledger', 'Shein', 'Temu', 'TikTok', 'ByteDance', 'Huawei', 'EDF', 'SNCF', 'Palantir', 'Accor', 'Ryanair', 'Deezer', 'Bolloré', 'Worldline', 'Eutelsat', 'Valneva', 'Genfit', 'Nacon', 'Vallourec', 'BYD', 'Baidu', 'GameStop', 'Figma', 'Klarna', 'CoreWeave', 'Robinhood', 'Shopify', 'Spotify', 'Shiba Inu', 'Pepe', 'Hyperliquid',
  'Fnac Darty', 'Fnac', 'Darty', 'Lagardère', 'Verallia', 'Voltalia', 'Robertet', 'Peugeot Invest', 'LDC', 'Roku', 'Carbios', 'McPhy', 'Waga Energy', 'Europlasma', 'Atari', 'Kalray', 'Drone Volt', 'Believe'];
const PAR_MOT = new Map(NOMS.map((n) => [lire(n), n]));
// ce qui entoure le nom, et rien d'autre : au premier mot inconnu, la phrase suit son chemin
const AUTOUR = /\b(?:prix|cours|cotations?|valeur|titres?|actions?|graphique|courbe|bourse|marche|combien|vaut|coute|quel(?:le)?|est|c'est|quoi|ou|comment|je|on|tu|veux|voudrais|peux|peut|puis-je|voir|avoir|trouver?|montre[rz]?|donne[rz]?|affiche[rz]?|analyse[rz]?|moi|acheter?|achetes?|vendre|vends|trader?|investir|miser|parle[rz]?|aujourd'hui|maintenant|le|la|les|un|une|du|de|des|dans|sur|en|et|nord|stp|svp)\b|\b[dl]'|[?!.,;:«»"()-]/g;

/** [ce que l'on dit, les liens], ou null si la phrase parle d'autre chose, ou d'un actif que l'on a. */
export function absent(c, question) {
  const q = lire(question).replace(AUTOUR, ' ').replace(/\s+/g, ' ').trim(), matiere = MATIERES[q], nom = matiere || PAR_MOT.get(q) || PAR_MOT.get({ shiba: 'shiba inu', 'mistral ai': 'mistral' }[q]); if (!nom || actifsNommes(question, false, true).actifs.length) return null;
  const non = `${nom} n’est pas ${c.vrai ? 'sur le site' : 'parmi les actifs d’exemple'}${brut(c) ? '.' : c.vrai ? ' pour l’instant.' : '.'}`, demander = c.vrai ? ['Demander cet actif', `#/equipe/nouveau/${encodeURIComponent(nom.replace(/^L[ea] |^L’/, ''))}`] : null;
  if (matiere) return [`${non} En matières premières, il y a l’or, l’argent, le pétrole, le gaz, le blé, le café${c.vrai ? ', le cuivre, et d’autres' : ''}.`, [['Voir les matières premières', '#/tous/or'], demander].filter(Boolean)];
  return [`${non}${c.vrai ? ' Dites-le à l’équipe : elle regardera s’il peut s’ajouter.' : ''}`, [demander, ['Voir les marchés', '#/marches']].filter(Boolean)];
}
