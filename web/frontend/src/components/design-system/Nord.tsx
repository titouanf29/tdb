"use client";

import { useId, useMemo } from "react";
import { cn } from "@/lib/utils";
import { nordSvg, type NordHumeur } from "./nord";

export type { NordHumeur } from "./nord";

/**
 * Nord, la petite boussole qui explique. Une humeur par situation, jamais au hasard : il salue quand on arrive, montre
 * quand il explique, réfléchit quand ça charge, dort quand il n'y a encore rien.
 *
 * `label` vide (par défaut) : le dessin est décoratif, le texte à côté dit déjà tout.
 */
export function Nord({ humeur = "content", taille = 120, label = "", className }: {
  humeur?: NordHumeur;
  taille?: number;
  label?: string;
  className?: string;
}) {
  const id = useId();
  const html = useMemo(() => nordSvg(humeur, taille, { id: `n${id}`, label }), [humeur, taille, id, label]);
  // Un SVG construit à partir de valeurs internes ; `label`, seul texte libre, y est échappé.
  return <span className={cn("inline-flex shrink-0", className)} dangerouslySetInnerHTML={{ __html: html }} />;
}
