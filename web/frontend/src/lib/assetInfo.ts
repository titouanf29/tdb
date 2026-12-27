import { NOMS } from "./nomsActifs";

/**
 * Le nom d'un actif, le même que dans l'espace et dans la recherche : la liste vient du serveur (nomsActifs.ts).
 * Un symbole inconnu se rend tel quel, et une devise sans nom « EURUSD=X » se lit « EUR/USD ».
 */
export function getAssetName(symbol: string): string {
  return NOMS[symbol] || symbol.replace(/^([A-Z]{3})([A-Z]{3})=X$/, "$1/$2");
}
