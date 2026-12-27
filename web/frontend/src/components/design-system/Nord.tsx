import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";

export type NordHumeur =
  | "content" | "salue" | "pointe" | "cap" | "reflechit"
  | "fete" | "surpris" | "prudent" | "triste" | "dort";

const eclat = (x: number, y: number, r: number, c: string, quand: string) => (
  <path className="n-eclat" style={{ animationDelay: quand }} fill={c} d={`M${x} ${y - r}l${r * 0.3} ${r * 0.7} ${r * 0.7} ${r * 0.3} ${-r * 0.7} ${r * 0.3} ${-r * 0.3} ${r * 0.7} ${-r * 0.3} ${-r * 0.7} ${-r * 0.7} ${-r * 0.3} ${r * 0.7} ${-r * 0.3}z`} />
);
/** Ce qui flotte autour de lui, dessiné par-dessus l'image. */
const AUTOUR: Partial<Record<NordHumeur, React.ReactNode>> = {
  fete: <>{eclat(-92, -84, 15, "var(--corail,#FF6B45)", "0s")}{eclat(74, -108, 12, "#EBC078", ".35s")}{eclat(103, -58, 10, "var(--foulard,#0F6A70)", ".7s")}</>,
  prudent: <path className="n-goutte" d="M66 -56q9 13 0 19q-9 -6 0 -19z" fill="#7FC4D6" />,
  dort: (
    <g fill="currentColor" fontFamily="var(--titre,sans-serif)" fontWeight={800}>
      <text className="n-z" x={64} y={-70} fontSize={30}>z</text>
      <text className="n-z n-z2" x={88} y={-96} fontSize={22}>z</text>
    </g>
  ),
};

/**
 * Nord, la petite boussole qui explique, en relief comme dans l'espace. Une humeur par situation, jamais au hasard : il
 * salue quand on arrive, montre quand il explique, réfléchit quand ça charge, dort quand il n'y a encore rien.
 *
 * Les images viennent de scripts/nord-images.mjs ; styles/nord.css les assemble, peint le foulard de la couleur de la
 * personne et le fait respirer. `label` vide (par défaut) : décoratif, le texte à côté dit déjà tout.
 */
export function Nord({ humeur = "content", taille = 120, label = "", className }: {
  humeur?: NordHumeur;
  taille?: number;
  label?: string;
  className?: string;
}) {
  return (
    <span
      className={cn("nord-r", className)}
      data-humeur={humeur}
      data-petit={taille <= 66 ? "" : undefined}
      style={{ "--t": `${taille}px` } as CSSProperties}
      {...(label ? { role: "img", "aria-label": label } : { "aria-hidden": true })}
    >
      <i />
      {AUTOUR[humeur] && <svg viewBox="-117 -134 234 234" focusable="false" aria-hidden>{AUTOUR[humeur]}</svg>}
    </span>
  );
}
