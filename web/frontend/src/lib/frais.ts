import type { Position } from "./api";

/**
 * Ce que coûte un ordre dans le simulateur, calculé avant de le passer.
 *
 * La règle est celle du serveur (backend/api/routes/_frais.py), qui tranche :
 * un essai vérifie que les deux disent la même chose. Un courtier choisi donne
 * un montant fixe par ordre ; sans lui, un coût moyen est compté sur
 * l'exposition, pour qu'un achat revendu aussitôt ne paraisse pas gratuit.
 */

/** Actions, fonds, crypto : 0,1 % par ordre. */
export const TAUX_MOYEN = 0.001;
/** Devises, indices, matières premières : 0,02 %. */
export const TAUX_MOYEN_SERRE = 0.0002;

/** Les choix de courtier qui ne disent pas ce que coûte un ordre. */
const SANS_TARIF = ["none", "cfd"];

/** Un montant fixe par ordre, ou une part de l'exposition. */
export interface Frais {
  fixe: number;
  taux: number;
}

export function tauxMoyen(symbol: string): number {
  return /^\^|=[XF]$/.test(symbol.toUpperCase()) ? TAUX_MOYEN_SERRE : TAUX_MOYEN;
}

/** Vrai si, sans montant saisi, ce choix de courtier fait compter le coût moyen. */
export function coutMoyenApplique(courtier: string, tarif: string): boolean {
  return !(Number(tarif) > 0) && SANS_TARIF.includes(courtier);
}

export function fraisDe(courtier: string, tarif: string, symbol: string, turbo: boolean): Frais {
  // Le prix d'un turbo contient déjà son écart : seul un montant fixe s'y ajoute.
  if (!turbo && coutMoyenApplique(courtier, tarif)) return { fixe: 0, taux: tauxMoyen(symbol) };
  return { fixe: Number(tarif) || 0, taux: 0 };
}

/** Deux sommes se comparent au centime : 55,10 + 0,06 vaut 55,160000000000004. */
export const enCentimes = (euros: number): number => Math.round(euros * 100);

/** Ce qu'une position a coûté à l'ouverture : la mise, plus les frais d'entrée.
 *  Un résultat en pour cent se rapporte à cette somme, comme sur le serveur. */
export function coutEntree(p: { amount: number; frais_ordre?: number | null }): number {
  return p.amount + (p.frais_ordre ?? 0);
}

/** Le résultat une fois les deux ordres payés. Comme sur le serveur, la perte
 *  s'arrête à la mise, et l'on ne facture jamais plus que ce que la clôture rend. */
export function resultatNet(brut: number, mise: number, parOrdre: number): number {
  const borne = Math.max(brut, -mise);
  return borne - parOrdre - Math.min(parOrdre, mise + borne);
}

/** Ce que rapporterait ou coûterait une position ouverte, fermée à ce cours. */
export function resultatAuCours(p: Position, cours: number): number {
  const ecart = (depart: number) => (p.direction === "LONG" ? cours - depart : depart - cours);
  const brut = p.instrument === "turbo" && p.barriere
    ? Math.max(0, ecart(p.barriere)) * (p.parite ?? 0) * (p.unites ?? 0) - p.amount
    : ecart(p.entry_price) * p.quantity;
  return resultatNet(brut, p.amount, p.frais_ordre ?? 0);
}

/** Ce que rend une position clôturée maintenant, sortie payée. Jamais moins que rien. */
export function valeurRendue(p: Position): number | null {
  return p.unrealized_pnl != null ? Math.max(0, p.amount + p.unrealized_pnl) : null;
}

/** Les frais d'un ordre, en euros. Les mêmes à l'ouverture et à la clôture. */
export function fraisParOrdre(f: Frais, exposition: number): number {
  if (f.taux <= 0) return f.fixe;
  return exposition > 0 ? Math.max(0.01, enCentimes(exposition * f.taux) / 100) : 0;
}

/** Le plus petit montant que le formulaire d'ordre accepte. */
export const ORDRE_MINIMUM = 10;

/** Le montant qui fait perdre `budget` au stop, frais d'entrée et de sortie compris. */
export function montantPourRisque(budget: number, distance: number, levier: number, f: Frais): number {
  return (budget - 2 * f.fixe) / (levier * (distance + 2 * f.taux));
}

/** Le plus gros montant que le solde permet, une fois les frais d'entrée payés. */
export function montantMaxi(solde: number, levier: number, f: Frais): number {
  return (solde - f.fixe) / (1 + levier * f.taux);
}
