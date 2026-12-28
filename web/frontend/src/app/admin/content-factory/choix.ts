import type { ChoixDeListe } from "@/components/design-system";

/** Les choix que partagent la création et la modification d'un contenu. */
export const CATEGORIES: ChoixDeListe<string>[] = [
  { valeur: "indicator", texte: "Indicateur" },
  { valeur: "concept", texte: "Concept" },
  { valeur: "strategy", texte: "Stratégie" },
  { valeur: "tip", texte: "Conseil" },
];

export const STATUTS: ChoixDeListe<"draft" | "ready" | "published">[] = [
  { valeur: "draft", texte: "Brouillon" },
  { valeur: "ready", texte: "Prêt" },
  { valeur: "published", texte: "Publié" },
];
