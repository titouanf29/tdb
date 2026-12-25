"use client";

import { useEffect, useId, useState } from "react";
import { Lien } from "@/components/app/Lien";
import { ArrowRight, ChevronDown } from "lucide-react";
import { insecables } from "./Text";
import { cn } from "@/lib/utils";

/** Une carte blanche, posée sur la feuille d'ivoire. `quiet` : un simple filet, pour ce qui compte moins. */
export function Panel({
  title,
  hint,
  aside,
  children,
  action,
  tone = "surface",
  className,
  repliable,
  ouvertParDefaut = false,
}: {
  title?: string;
  /** One line under the title. Says what the panel is for, when it is not obvious. */
  hint?: string;
  /** Top-right slot: a control, a figure, a timestamp. */
  aside?: React.ReactNode;
  children: React.ReactNode;
  action?: { label: string; href: string };
  tone?: "surface" | "quiet";
  className?: string;
  /** Un identifiant rend le panneau repliable : l'en-tête devient un bouton,
   *  le contenu ne s'affiche qu'une fois ouvert, et le choix est retenu
   *  (par navigateur) d'une visite à l'autre. */
  repliable?: string;
  ouvertParDefaut?: boolean;
}) {
  // LES COMPLÉMENTS SE DÉPLIENT, ILS NE S'IMPOSENT PAS. Une page d'analyse
  // qui montre tout d'un coup noie le verdict sous la presse, le climat et
  // les banques centrales. Les blocs secondaires se replient ; leur titre et
  // leur phrase restent visibles, pour qu'on sache ce qu'il y a dedans.
  const [ouvert, setOuvert] = useState(ouvertParDefaut);
  const idContenu = useId();
  const cle = repliable ? `tdb_pli_${repliable}` : null;
  useEffect(() => {
    if (!cle) return;
    try {
      const v = localStorage.getItem(cle);
      if (v != null) setOuvert(v === "1");
    } catch { /* navigation privée : on garde le défaut */ }
  }, [cle]);
  const basculer = () => {
    setOuvert((o) => {
      try { if (cle) localStorage.setItem(cle, o ? "0" : "1"); } catch { /* ignore */ }
      return !o;
    });
  };
  const visible = !repliable || ouvert;

  const titre = (title || aside) && (
    <>
      <div className="min-w-0">
        {title && (
          <h2
            className="text-[1.5rem] leading-tight"
          >
            {title}
          </h2>
        )}
        {hint && (
          <p data-explique className="mt-1.5 text-[1rem] leading-snug" style={{ color: "var(--cap-ink-3)" }}>
            {insecables(hint)}
          </p>
        )}
      </div>
      {(aside || repliable) && (
        <div className="flex max-w-full shrink-0 items-center gap-3">
          {aside && <span data-aside className="contents">{aside}</span>}
          {repliable && (
            <ChevronDown
              aria-hidden
              className="h-6 w-6 transition-transform duration-300"
              style={{ color: "var(--cap-ink-3)", transform: ouvert ? "rotate(180deg)" : "none" }}
            />
          )}
        </div>
      )}
    </>
  );

  return (
    <section
      data-panneau={tone}
      data-repliable={repliable ? "" : undefined}
      className={cn("flex flex-col overflow-hidden", className)}
    >
      {(title || aside) && (repliable ? (
        <button
          type="button"
          onClick={basculer}
          aria-expanded={ouvert}
          aria-controls={idContenu}
          className={cn(
            "flex min-h-[44px] w-full items-start justify-between gap-4 px-5 text-left transition-colors hover:bg-[color:var(--cap-surface-2)] sm:px-7",
            visible ? "pt-5 sm:pt-6" : "py-5 sm:py-6",
          )}
        >
          {titre}
        </button>
      ) : (
        // Sur un téléphone, un contrôle large (trois onglets) passe sous le
        // titre au lieu de l'écraser.
        <header className="flex flex-wrap items-start justify-between gap-x-4 gap-y-3 px-5 pt-6 sm:px-7 sm:pt-7">
          {titre}
        </header>
      ))}

      {visible && (
        <div id={idContenu} className={cn("flex-1 px-5 py-5 sm:px-7 sm:py-6", repliable && "cap-apparait")}>
          {children}
        </div>
      )}

      {visible && action && (
        <div className="px-5 pb-4 sm:px-7 sm:pb-5">
          <Lien href={action.href} className="cap-lien inline-flex min-h-[44px] items-center gap-2">
            {action.label}
            <ArrowRight aria-hidden className="cap-fleche h-5 w-5" />
          </Lien>
        </div>
      )}
    </section>
  );
}
