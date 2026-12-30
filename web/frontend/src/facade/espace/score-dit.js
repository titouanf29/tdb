// Le score de Nord, dit avec des mots. Il compte de quel côté penchent douze signes (signes.js) : 0, tous vers la baisse ; 100, tous vers la hausse. On montre le côté, et la force :
// 32 se lit « 68, vers la baisse ». Cette règle n'existe qu'ici : la fiche, les listes, l'analyse complète et Nord passent tous par ce fichier, et disent donc la même chose.
// C'est un constat sur des prix passés, jamais une consigne. Ce fichier ne touche pas à la page et n'en lit aucun autre : les pages React et un essai le lisent aussi.

/** Les douze signes, dans l'ordre des caractères que rend le serveur. */
export const CLES = ['m20', 'm50', 'm200', 'croise', 'semaines', 'sommets', 'rsi', 'macd', 'mois', 'volume', 'force', 'annee'];

const MINI = 8, compte = (g, s) => g.split(s).length - 1;
/** Ce que l'on montre d'un score. signes : « +++0-.… », un caractère par signe. null quand trop de signes manquent.
 *  @type {(signes?: string|null) => null | { n: number, v: number, sens: 'hausse'|'baisse'|'plat', net: boolean, haut: number, bas: number, neutre: number, total: number, mot: string, court: string, dit: string, signes: string }} */
export function scoreDe(signes) {
  if (!signes) return null; const haut = compte(signes, '+'), bas = compte(signes, '-'), neutre = compte(signes, '0'), total = haut + bas + neutre; if (total < MINI) return null;
  const e = haut - bas, m = Math.floor(50 * Math.abs(e) / total + .5), n = e > 0 ? 50 + m : 50 - m, v = 50 + m, sens = v < 60 ? 'plat' : e > 0 ? 'hausse' : 'baisse', net = v >= 80;
  const mot = sens === 'plat' ? 'Ne penche d’aucun côté' : `Penche ${net ? 'nettement ' : ''}vers la ${sens}`, court = sens === 'plat' ? 'partagé' : `vers la ${sens}`;
  return { n, v, sens, net, haut, bas, neutre, total, mot, court, dit: `${v} sur 100, ${court}`, signes };
}
/** Ce que la roue dit à qui ne la voit pas. */
export const direRoue = (s) => `Score de Nord : ${s.v} sur 100, ${s.sens === 'plat' ? 'ne penche d’aucun côté' : s.court}`;
/** « 9 signes sur 12 vont vers la hausse, 2 vers la baisse, 1 entre les deux. » Le côté qui l'emporte se dit d'abord. */
export function compteDit(s) {
  const bas = s.sens === 'baisse', un = bas ? s.bas : s.haut, autre = bas ? s.haut : s.bas, de = ['vers la hausse', 'vers la baisse']; if (bas) de.reverse();
  return `${un || 'Aucun'} signe${un > 1 ? 's' : ''} sur ${s.total} ${un > 1 ? 'vont' : 'va'} ${de[0]}, ${autre || 'aucun'} ${de[1]}${s.neutre ? `, ${s.neutre} entre les deux` : ''}.`;
}
/** Le même score, vu depuis le côté que l'on choisit : 100 quand tous les signes vont dans ce sens, 0 quand tous vont contre. */
export const dansCeSens = (s, sens) => (sens === 'baisse' ? 100 - s.n : s.n);
/** Ce qu'en dit le ticket, à qui prépare une position : un constat, jamais « achetez » ni « attendez ». */
export const direSens = (s, sens) => { const v = dansCeSens(s, sens); return v >= 60 ? 'Les signes vont plutôt dans ce sens.' : v <= 40 ? 'Les signes vont plutôt contre.' : 'Les signes se contredisent.'; };

/* ---------- ce que l'on dit toujours à côté ---------- */
export const AVERTIR = 'C’est le calcul du site, sur des prix passés. Il dit où en est le prix, pas où il va. Ne le prenez pas à la lettre : ce n’est pas un conseil.';
export const AVERTIR_COURT = 'Un calcul du site sur des prix passés. Pas un conseil.';
// Mesuré sur les vrais cours par scripts/mesurer_signes.py : 60 actifs, de janvier 2020 à décembre 2026, 18 326 lectures. À refaire quand un signe change.
export const MESURE = 'Nous l’avons vérifié sur 60 actifs, depuis 2020. Un mois après un score de 80 ou plus vers la hausse, le prix avait monté 55 fois sur 100. Après un score de 80 ou plus vers la baisse : 54 fois sur 100. Autant dire pareil : il décrit, il ne prédit pas.';

/* ---------- ce que l'on en demande ---------- */
// « il est fiable ? », « score 90, j'achète ? », « une preuve ? » : la présentation et l'espace lisent la question de la même façon. Elle arrive sans accents ni majuscules.
const PAS_LUI = '(?!.*\\b(?:credit|quiz|jeux?|parties?|defis?|foot\\w*|matchs?|bon score|mon score)\\b)', LUI = '\\bscores?\\b';
const autour = (mots, sauf = '') => `^${PAS_LUI}${sauf}(?:.*${LUI}.{0,44}\\b(?:${mots})|.*\\b(?:${mots}).{0,34}${LUI})`, FIN = '(?= ?(?:[?!.]|$|que\\b))';
/** [la façon de le demander, l'entrée en matière] : la première qui convient. La mesure suit toujours. */
export const DEMANDES_SCORE = [
  [new RegExp(`${autour('(?:pourcentages?|taux de|reussites?|combien de (?:fois|%|chances?|pour ?cent)|fois sur|stat(?:istique)?s?|teste\\w*|verifi\\w*|mesur\\w*|preuves?|prouv\\w*|backtest\\w*)(?![a-z])')}|\\btaux de (?:reussite|succes) (?:de nord|du site|de (?:vos|tes)|des (?:analyses|signaux))\\b`), ''],
  [new RegExp(autour("(?:tromp\\w*|tort|raison|faux|fausses?|erreurs?|n'importe quoi|nuls?|bidons?|pipeau|arnaque|fait perdre)\\b", '(?!.*\\b(?:quelles? raisons?|a tout prix)\\b)')), 'Il se trompe souvent, si l’on y cherche la suite.'],
  [new RegExp(`^${PAS_LUI}(?!.*\\bcomment\\b)(?:.*${LUI}(?: de nord)?,?(?: est-ce qu'il| il| ca| cela| ne)* (?:marche|fonctionne|sert (?:vraiment|a rien|a quelque chose)|est (?:vraiment )?utile|vaut (?:vraiment )?(?:quelque chose|rien|le coup))\\b|.*\\b(?:ca|il|est-ce que) (?:marche|fonctionne|sert (?:vraiment|a rien|a quelque chose))\\b.{0,14}${LUI}|.*\\ba quoi (?:ca |il )?sert\\b.{0,20}${LUI}.{0,30}\\b(?:predi\\w*|rien|pas)\\b)`), 'Pour lire où en est un prix, oui. Pour deviner la suite, non.'],
  [new RegExp(autour("(?:achete[rsz]?|achats?|vendre|vends?|vendez|ventes?|shorte[rz]?|short|investir|entrer|rentrer|sortir|suivre|ecouter|fais quoi|faire quoi|quoi faire|que faire)\\b", "(?!.*\\bj'ai (?:\\w+ )?(?:achete|vendu)\\b)")), 'Il ne dit ni d’acheter, ni de vendre.'],
  [new RegExp(autour(`(?:(?:fiables?|fiabilite|serieux|predi\\w*|prevoi\\w*|previsions?|anticipe\\w*|devine\\w*|confiance|fier|croire|garanti\\w*|chances?|avenir|futur|va (?:monter|baisser|exploser|grimper)|infaillible|a coup sur)\\b|(?:sur|certain|precis)${FIN})`)), 'Non.'],
];
export const demandeScore = (q) => DEMANDES_SCORE.find(([r]) => r.test(q));
