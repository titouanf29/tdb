/** Les lettres, la queue de l'aiguille, sa pointe ; une seule couleur rend le dessin d'une pièce. */
export type Couleurs = string[];
export const TEINTES: Record<string, string>;
export const VERSIONS: { sombre: Couleurs; clair: Couleurs; souple: Couleurs };
export const CADRE_NOM: string;
export const CADRE_SIGNE: string;
export function nom(couleurs?: Couleurs): string;
export function signe(couleurs?: Couleurs, petit?: boolean): string;
export function svg(dedans: string, cadre?: string, plus?: string): string;
export function icone(o?: { petit?: boolean; rayon?: number; coins?: number; couleurs?: Couleurs; fond?: string }): string;
