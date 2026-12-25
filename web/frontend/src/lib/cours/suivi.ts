import type { LessonRecord } from "@/lib/api";
import { MODULE_SERIE, cleLecon } from "./catalogue";

/** Les leçons vues par une personne, telles que le serveur les rend : une entrée par leçon. */
export type Suivi = Record<string, LessonRecord>;

/**
 * Une leçon se lit en deux fois : l’essentiel, dans l’espace, puis la leçon entière, sur sa page. « Terminée » ne se dit
 * que de la seconde : une lectrice avait trouvé « Terminée » sur une page qu’elle n’avait jamais ouverte.
 */
export type Etat = "essentiel" | "terminee";

export const etatDe = (r: LessonRecord | null | undefined): Etat | null => (!r ? null : r.entiere_le ? "terminee" : "essentiel");
export const etatLecon = (suivi: Suivi | undefined, n: number) => etatDe(suivi?.[`${MODULE_SERIE}/${cleLecon(n)}`]);
