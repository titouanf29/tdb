"use client";

import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** Un détail replié. Souligné, avec une flèche : sans rien, « Autres gestes » passait pour un titre et personne ne l'ouvrait. */
export function Repli({ titre, className, children }: Readonly<{ titre: string; className?: string; children: React.ReactNode }>) {
  return (
    <details className={cn("group/repli", className)}>
      <summary className="flex min-h-[44px] w-fit max-w-full cursor-pointer items-center gap-1.5 text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>
        <span className="underline decoration-[color:var(--cap-ambre)] decoration-2 underline-offset-[6px]">{titre}</span>
        <ChevronDown aria-hidden className="h-5 w-5 shrink-0 transition-transform group-open/repli:rotate-180" />
      </summary>
      {children}
    </details>
  );
}
