import { ORDRE_MINIMUM, montantMaxi, montantPourRisque, type Frais } from "./frais";

/**
 * L'appétit pour le risque, traduit en ce qu'il veut dire concrètement : la
 * part du capital qu'on accepte de perdre si le stop est touché.
 *
 * Il règle la TAILLE de la position, jamais le stop ni l'objectif. Ceux-là
 * dépendent de l'horizon (le style de trading) et ont été mesurés : un stop
 * resserré « par prudence » se fait sortir par le bruit du marché et perd
 * plus souvent. Être prudent, c'est miser moins, pas placer le stop plus près.
 */
export const NIVEAUX_RISQUE = ["conservative", "moderate", "aggressive", "very_aggressive"] as const;
export type NiveauRisque = (typeof NIVEAUX_RISQUE)[number];

export const RISQUE: Record<NiveauRisque, { pct: number; label: string }> = {
  conservative: { pct: 0.5, label: "Prudent" },
  moderate: { pct: 1, label: "Modéré" },
  aggressive: { pct: 2, label: "Agressif" },
  very_aggressive: { pct: 5, label: "Très agressif" },
};

export function niveauRisque(v: string | null | undefined): NiveauRisque {
  return (NIVEAUX_RISQUE as readonly string[]).includes(v ?? "") ? (v as NiveauRisque) : "moderate";
}

export interface Taille {
  /** Ce que coûte le stop, frais compris. Absent quand il n'y a pas de position. */
  perte: number | null;
  position: number | null;
  plafonnee: boolean;
  /** Le budget de risque ne suffit pas au plus petit ordre : souvent les frais. */
  tropPetit: boolean;
}

/** Le montant perdu si le stop est touché, frais et taxe d'achat compris, et la taille de
 *  position qui y mène (sans levier). « Risquer 1 % » se compte sur TOUT le
 *  compte, positions comprises, comme sur la fiche d'un actif et dans l'ordre
 *  avancé ; la position, elle, ne dépasse jamais l'argent disponible. */
export function tailleSelonRisque(compte: number, disponible: number, pct: number, cours: number, stop: number, frais: Frais, taxe = 0): Taille {
  const perte = (compte * pct) / 100;
  const distance = Math.abs(cours - stop) / cours;
  const base = { plafonnee: false, tropPetit: false };
  if (!(distance > 0.0005)) return { ...base, perte, position: null };
  const brute = montantPourRisque(perte, distance, 1, frais, taxe);
  const maxi = montantMaxi(disponible, 1, frais, taxe);
  if (Math.min(brute, maxi) < ORDRE_MINIMUM) return { ...base, perte: null, position: null, tropPetit: true };
  // Plafonnée à l'argent disponible, la position perd moins que le budget au stop.
  if (brute > maxi) return { ...base, perte: maxi * (distance + 2 * frais.taux + taxe) + 2 * frais.fixe, position: maxi, plafonnee: true };
  return { ...base, perte, position: brute };
}

// Le seuil d'achat abaissé des profils agressifs (55 en journalier) est une
// règle du MOTEUR : voir web/backend/api/routes/_risque.py. L'écran lit
// `analysis.seuil_achat`, il ne la recalcule pas.
