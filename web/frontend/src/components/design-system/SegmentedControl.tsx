"use client";

import { cn } from "@/lib/utils";

/** Un choix parmi quelques-uns, tous visibles. Il choisit, il ne valide jamais : `type="button"`, même dans un formulaire. */
export function SegmentedControl<T extends string>({
  options, value, onChange, size = "md", className, "aria-label": ariaLabel,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className={cn("inline-flex max-w-full flex-wrap gap-1 rounded-[27px] bg-[rgba(6,34,38,.07)] p-1", className)}>
      {options.map((opt) => {
        const choisi = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={choisi}
            onClick={() => onChange(opt.value)}
            className={cn(
              "min-h-[44px] whitespace-nowrap rounded-full font-semibold transition-colors",
              size === "sm" ? "px-3.5 text-[1rem]" : "px-5 text-[1.0625rem]",
              choisi ? "bg-[color:var(--encre)] text-[color:var(--ivoire)]" : "text-[color:var(--encre)] hover:bg-[rgba(6,34,38,.08)]",
            )}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
