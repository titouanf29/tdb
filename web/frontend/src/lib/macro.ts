/** Les lignes du calendrier économique, telles que les pages les écrivent. */
interface Annonce { titre: string; titre_origine: string; periode?: string | null; prevision: string | null; precedent: string | null }

/** « Sur un mois : attendu 0,2 %, précédent 0,3 % ». Qui trade déjà lit le titre du calendrier (« Core CPI m/m ») à la place. */
export function chiffresDe(a: Annonce, brut = false): string {
  const tete = brut && a.titre_origine !== a.titre ? a.titre_origine : a.periode ?? "";
  const suite = [a.prevision && `attendu ${a.prevision}`, a.precedent && `précédent ${a.precedent}`].filter(Boolean).join(", ");
  return [tete, suite].filter(Boolean).join("\u00a0: ").replace(/^./, (l) => l.toUpperCase());
}

/** Deux chiffres du même rapport portent le même nom à la même heure : quand on ne montre pas les chiffres, une ligne suffit. */
export function unParNom<T extends { titre: string; quand: string }>(l: T[]): T[] {
  return l.filter((x, i) => l.findIndex((y) => y.titre === x.titre && y.quand === x.quand) === i);
}
