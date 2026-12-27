// Ce que scripts/facade.mjs fabrique dans _page.js : la page, son style, et le nom de ses fichiers.
export const STYLE: string;
export const CORPS: string;
export const FICHIERS: { app: string; avant: string[]; espace: string; avantEspace: string[]; ecrans: Record<string, string[]>; trois: string; titre: string; texte: string };
/** Le script qui passe avant tout le reste, sur chaque page (tete.js, resserré). */
export const TETE: string;
