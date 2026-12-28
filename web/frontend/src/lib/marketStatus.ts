/**
 * Les marchés de l'écran (Europe, États-Unis, Asie…) : ouverts ou fermés, et
 * jusqu'à quand. Les heures viennent de lib/seances.ts, la table commune.
 */

import { estOuvert, fraicheurDuGroupe, horairesEnClair, prochainChangement, type Place } from "@/lib/seances";
import { typo } from "@/lib/typo";

/** Les places dont chaque marché suit les heures. Aucune : il cote toujours. */
export const PLACES_DU_MARCHE: Record<string, Place[]> = {
  EUROPE: ["PARIS"],
  USA: ["NEWYORK"],
  // De Tokyo à Mumbai : l'Asie n'est fermée que lorsque toutes le sont.
  ASIA: ["TOKYO", "SEOUL", "HONGKONG", "SHANGHAI", "MUMBAI"],
  FOREX: ["DEVISES"],
  COMMODITIES: ["METAUX_ENERGIE"],
  CRYPTO: [],
};

/** Les places dont chaque marché montre des actifs : leurs cours n'ont pas tous le même retard. */
const PLACES_COTEES: Record<string, Place[]> = {
  ...PLACES_DU_MARCHE,
  EUROPE: ["PARIS", "FRANCFORT", "LONDRES", "AMSTERDAM", "BRUXELLES", "MILAN", "MADRID", "ZURICH", "LISBONNE", "DUBLIN"],
  COMMODITIES: ["METAUX_ENERGIE", "CEREALES", "BETAIL", "CAFE", "CACAO", "SUCRE", "COTON", "JUS_ORANGE"],
};

/** Check if a market is currently open */
export function isMarketOpen(marketKey: string): boolean {
  const places = PLACES_DU_MARCHE[marketKey];
  return places ? estOuvert(places) : false;
}

/** « De 9 h 00 à 17 h 30, heure de Paris, du lundi au vendredi » */
export function getMarketHoursDisplay(marketKey: string): string {
  const places = PLACES_DU_MARCHE[marketKey];
  return places ? typo(horairesEnClair(places)) : "Horaires inconnus";
}

/** « Ferme dans 2 h 05 », « Ouvre demain à 9 h 00 », ou rien. */
export function getTimeUntilChange(marketKey: string): string {
  const places = PLACES_DU_MARCHE[marketKey];
  return places ? typo(prochainChangement(places)) : "";
}

/** « en direct », « 15 à 30 min de retard », « à la dernière clôture » : de quand datent les cours de ce marché. */
export function fraicheurDuMarche(marketKey: string): string {
  if (!isMarketOpen(marketKey)) return "à la dernière clôture";
  // Le VIX et le Russell 2000 ont quinze minutes de retard, pas les actions qui les entourent.
  if (marketKey === "USA") return "en direct, sauf quelques indices";
  return fraicheurDuGroupe(PLACES_COTEES[marketKey] ?? []);
}
