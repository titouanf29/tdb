// Le score de Nord, dit avec des mots. Il compte de quel côté penchent douze signes (signes.js) : 0, tous vers la baisse ; 100, tous vers la hausse. On montre le côté, et la force :
// 32 se lit « 68, vers la baisse ». Cette règle n'existe qu'ici : la fiche, les listes, l'analyse complète et Nord passent tous par ce fichier, et disent donc la même chose.
// C'est un constat sur des prix passés, jamais une consigne. Ce fichier ne touche pas à la page : les pages React et un essai le lisent aussi.
import { nb } from './nombres.js';
import { CLES } from './signes.js';

const MINI = 8, compte = (g, s) => g.split(s).length - 1;
/** Ce que l'on montre d'un score. signes : « +++0-.… », un caractère par signe. null quand trop de signes manquent.
 *  @type {(signes?: string|null) => null | { n: number, v: number, sens: 'hausse'|'baisse'|'plat', net: boolean, haut: number, bas: number, neutre: number, total: number, mot: string, court: string, dit: string, signes: string }} */
export function scoreDe(signes) {
  if (!signes) return null; const haut = compte(signes, '+'), bas = compte(signes, '-'), neutre = compte(signes, '0'), total = haut + bas + neutre; if (total < MINI) return null;
  const e = haut - bas, m = Math.floor(50 * Math.abs(e) / total + .5), n = e > 0 ? 50 + m : 50 - m, v = 50 + m, sens = v < 60 ? 'plat' : e > 0 ? 'hausse' : 'baisse', net = v >= 80;
  const mot = sens === 'plat' ? 'Ne penche d’aucun côté' : `Penche ${net ? 'nettement ' : ''}vers la ${sens}`, court = sens === 'plat' ? 'partagé' : `vers la ${sens}`;
  return { n, v, sens, net, haut, bas, neutre, total, mot, court, dit: `${v} sur 100, ${court}`, signes };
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
