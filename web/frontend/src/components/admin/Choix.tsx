"use client";

import { cn } from "@/lib/utils";

/** Un choix parmi quelques mots, en pastilles séparées : au téléphone, elles passent à la ligne sans avoir l'air cassées. */
export function Choix<T extends string>({ options, value, onChange, className, "aria-label": nom }: Readonly<{
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string; "aria-label": string;
}>) {
  return (
    <div role="group" aria-label={nom} className={cn("flex flex-wrap gap-2", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)} className="cap-pastille">{o.label}</button>
      ))}
    </div>
  );
}
