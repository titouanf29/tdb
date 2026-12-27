import { TAXE, tauxMoyen, tauxTaxe } from "../facade/couts.js";
import type { Position } from "./api";

/**
 * Ce que coûte un ordre dans le simulateur, calculé avant de le passer.
 *
 * La règle est celle du serveur (backend/api/routes/_frais.py), qui tranche :
 * un essai vérifie que les deux disent la même chose. Un courtier choisi donne
 * un montant fixe par ordre ; sans lui, un coût moyen est compté sur
 * l'exposition, pour qu'un achat revendu aussitôt ne paraisse pas gratuit.
 * Les taux et la taxe française vivent dans facade/couts.js.
 */
export { TAXE, tauxMoyen, tauxTaxe };

/** Les choix de courtier qui ne disent pas ce que coûte un ordre. */
const SANS_TARIF = ["none", "cfd"];

/** Un montant fixe par ordre, ou une part de l'exposition. */
export interface Frais {
  fixe: number;
  taux: number;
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

/** La taxe française sur l'achat au comptant d'une grande action dont le siège est en
 *  France, en euros. Rendue si l'on revend le jour même ; ni levier, ni vente, ni turbo. */
export function taxeSur(symbol: string, mise: number, comptant = true): number {
  return comptant && mise > 0 ? enCentimes(mise * tauxTaxe(symbol)) / 100 : 0;
}

type Couts = { frais_ordre?: number | null; frais_entree?: number | null };

/** Ce que l'ouverture a coûté en plus de la mise, taxe comprise. Une position d'avant n'a que ses frais d'ordre. */
export function fraisEntree(p: Couts): number {
  return p.frais_entree ?? p.frais_ordre ?? 0;
}

/** Ce qu'une position a coûté à l'ouverture : la mise, plus les frais d'entrée.
 *  Un résultat en pour cent se rapporte à cette somme, comme sur le serveur. */
export function coutEntree(p: Couts & { amount: number }): number {
  return p.amount + fraisEntree(p);
}

/** Le résultat une fois l'entrée et la sortie payées. Comme sur le serveur, la perte
 *  s'arrête à la mise, et l'on ne facture jamais plus que ce que la clôture rend. */
export function resultatNet(brut: number, mise: number, entree: number, sortie = entree): number {
  const borne = Math.max(brut, -mise);
  return borne - entree - Math.min(sortie, mise + borne);
}

/** Ce que rapporterait ou coûterait une position ouverte, fermée à ce cours. */
export function resultatAuCours(p: Position, cours: number): number {
  const ecart = (depart: number) => (p.direction === "LONG" ? cours - depart : depart - cours);
  const brut = p.instrument === "turbo" && p.barriere
    ? Math.max(0, ecart(p.barriere)) * (p.parite ?? 0) * (p.unites ?? 0) - p.amount
    : ecart(p.entry_price) * p.quantity;
  return resultatNet(brut, p.amount, fraisEntree(p), p.frais_ordre ?? 0);
}

/** Ses frais suivent-ils le montant ? Sinon, c'est le montant fixe d'un courtier. Une position d'avant ne le dit pas : on compare. */
function suitLeMontant(p: Position): boolean {
  if (p.frais_taux != null) return p.frais_taux > 0;
  return Math.abs((p.frais_ordre ?? 0) - p.amount * p.leverage * tauxMoyen(p.symbol)) < 0.005;
}

/** Ce que donnerait la vente d'une part au prix du moment, comme le serveur la comptera
 *  (`_detacher` et `compte_de_vente` de wallet.py) : un turbo se vend par titres entiers, le
 *  montant fixe d'un courtier se paie en entier, la taxe d'un achat du jour revient. */
export function venteDe(p: Position, part = 1): { resultat: number; recu: number; frais: number; taxe: number; rendue: number; titres: number | null } | null {
  if (p.unrealized_pnl == null) return null;
  const n = p.instrument === "turbo" ? p.unites ?? 0 : 0;
  const vendus = Math.min(n - 1, Math.max(1, Math.floor(n * part + 0.5)));
  const g = part >= 1 ? 1 : n > 1 ? vendus / n : part;
  const valeur = Math.max(0, (p.current_value ?? 0) * g);
  const sortie = Math.min((p.frais_ordre ?? 0) * (suitLeMontant(p) ? g : 1), valeur);
  const rendue = (p.taxe_rendue ?? 0) * g;
  const taxe = (p.taxe ?? 0) * g - rendue;
  return {
    resultat: p.unrealized_pnl * g - sortie + rendue,
    recu: valeur - sortie + rendue,
    frais: ((p.frais_payes ?? 0) - (p.taxe ?? 0)) * g + sortie,
    taxe,
    rendue,
    titres: p.titres != null ? p.titres * g : null,
  };
}

/** Pourquoi le résultat d'une vente est ce qu'il est, en une ou deux phrases. Vide si rien n'a coûté. */
export function direCouts(p: Position, v: { resultat: number; frais: number; taxe: number; rendue: number }, money: (n: number) => string): string {
  const cout = v.frais + v.taxe;
  if (cout < 0.005) return "";
  const sommes = [v.frais >= 0.005 && `${money(v.frais)} de frais`, v.taxe >= 0.005 && `${money(v.taxe)} de taxe`].filter(Boolean).join(" et ");
  const rienQueFrais = v.resultat < -0.004 && v.resultat + cout > -0.005;
  const dont = rienQueFrais
    ? `Ce sont les frais, à l’entrée et à la sortie\u00a0: le cours, lui, n’a pas ${p.direction === "LONG" ? "baissé" : "monté"}.`
    : `Dont ${sommes}, à l’entrée et à la sortie.`;
  return v.rendue >= 0.005 ? `${dont} La taxe de l’achat vous est rendue\u00a0: ${money(v.rendue)}.` : dont;
}

/** Les frais d'un ordre, en euros. Les mêmes à l'ouverture et à la clôture. */
export function fraisParOrdre(f: Frais, exposition: number): number {
  if (f.taux <= 0) return f.fixe;
  return exposition > 0 ? Math.max(0.01, enCentimes(exposition * f.taux) / 100) : 0;
}

/** Le plus petit montant que le formulaire d'ordre accepte. */
export const ORDRE_MINIMUM = 10;

/** Le montant qui fait perdre `budget` au stop, frais d'entrée, de sortie et taxe (sa part du montant) compris. */
export function montantPourRisque(budget: number, distance: number, levier: number, f: Frais, taxe = 0): number {
  return (budget - 2 * f.fixe) / (levier * (distance + 2 * f.taux) + taxe);
}

/** Le plus gros montant que le solde permet, une fois les frais d'entrée et la taxe payés. */
export function montantMaxi(solde: number, levier: number, f: Frais, taxe = 0): number {
  return (solde - f.fixe) / (1 + levier * f.taux + taxe);
}
