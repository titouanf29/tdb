// Les Bourses que le site suit sans en faire un marché à part : leurs heures et leurs fêtes sont connues (lib/seances.ts). « la bourse de tokyo est ouverte ? », « londres ferme quand ? »
import { monde } from '../mondes.js';
import { places } from './heures.js';
const VILLES = [
  ['Tokyo', 'TOKYO', 'asie', /\btokyo\b|\bjapon(?:ais\w*)?\b|\bnikkei\b/], ['Hong Kong', 'HONGKONG', 'asie', /\bhong[- ]?kong\b|\bhang seng\b/], ['Shanghai', 'SHANGHAI', 'asie', /\bshangh?ai\b|\bshenzhen\b|\bchin(?:e|ois\w*)\b/],
  ['Séoul', 'SEOUL', 'asie', /\bseoul\b|\bcoree(?:nn?\w*)?\b|\bkospi\b/], ['Bombay', 'MUMBAI', 'asie', /\b(?:bombay|mumbai)\b|\binde\b|\bindien\w*\b/], ['Taipei', 'TAIPEI', 'asie', /\btaipei\b|\btaiwan(?:ais\w*)?\b/], ['Singapour', 'SINGAPOUR', 'asie', /\bsingapour\b/], ['Sydney', 'SYDNEY', 'asie', /\bsydney\b|\baustrali\w*\b/],
  ['Londres', 'LONDRES', 'europe', /\blondres\b|\blondonien\w*\b|\banglais\w*\b|\bangleterre\b|\broyaume-uni\b|\bbritanni\w*\b|\b(?:ftse|footsie)\b/], ['Francfort', 'FRANCFORT', 'europe', /\bfrancfort\b|\ballemand\w*\b|\ballemagne\b|\b(?:xetra|dax)\b/], ['Milan', 'MILAN', 'europe', /\bmilan\b|\bitalie(?:nn?\w*)?\b/], ['Madrid', 'MADRID', 'europe', /\bmadrid\b|\bespagn\w*\b/],
  ['Amsterdam', 'AMSTERDAM', 'europe', /\bamsterdam\b|\bpays-bas\b|\bholland\w*\b|\bneerlandais\w*\b/], ['Bruxelles', 'BRUXELLES', 'europe', /\bbruxelles\b|\bbelg(?:e|ique)s?\b/], ['Zurich', 'ZURICH', 'europe', /\bzurich\b|\bsuisses?\b/], ['Lisbonne', 'LISBONNE', 'europe', /\blisbonne\b|\bportug\w*\b/], ['Vienne', 'VIENNE', 'europe', /\bvienne\b|\bautrich\w*\b/],
  ['Stockholm', 'STOCKHOLM', 'europe', /\bstockholm\b|\bsued\w*\b/], ['Copenhague', 'COPENHAGUE', 'europe', /\bcopenhague\b|\bdan(?:ois\w*|emark)\b/], ['Oslo', 'OSLO', 'europe', /\boslo\b|\bnorveg\w*\b/], ['Helsinki', 'HELSINKI', 'europe', /\bhelsinki\b|\bfinland\w*\b/], ['Dublin', 'DUBLIN', 'europe', /\bdublin\b|\birland\w*\b/],
];
/** La ville nommée, comme un actif qui n'aurait que des heures : { nom: « La Bourse de Tokyo », dite, p, monde }. « L'Asie », ce sont ses cinq places. q sans accents. */
export function villeDe(q) {
  if (/\basi(?:e|atiques?)\b/.test(q)) return { nom: 'L’Asie', dite: 'l’asie', p: places(monde('asie')), monde: 'asie' };
  const v = VILLES.find((x) => x[3].test(q)); return v ? { nom: `La Bourse ${/^A/.test(v[0]) ? 'd’' : 'de '}${v[0]}`, dite: `la bourse de ${v[0].toLowerCase()}`, p: [v[1]], monde: v[2] } : null;
}
/** Une Bourse que le site ne suit pas : ses heures, on ne les invente pas. */
export const PAS_SUIVIE = /\bbourse (?:de |du |d'|des )?(?:la |l')?(?:casablanca|maroc\w*|tunis\w*|alger\w*|abidjan|dakar|senegal\w*|egypt\w*|johannesburg|afrique du sud|toronto|montreal|canad\w*|sao paulo|bresil\w*|mexi\w*|argentin\w*|buenos aires|moscou|rus\w*|istanbul|tur\w*|dubai|abu dhabi|arab\w*|riyad|qatar\w*|tel aviv|israel\w*|jakarta|indonesi\w*|bangkok|thailand\w*|manille|hanoi|vietnam\w*|kuala lumpur|varsovie|polo\w*|athenes|grec\w*|prague|budapest|luxembourg\w*)\b/;
