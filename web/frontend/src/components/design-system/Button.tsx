"use client";

import { Lien } from "@/components/app/Lien";

/**
 * Le bouton de la façade : une pastille. `primary` est corail, un seul par écran, ce qu'on vient faire ; `secondary` est
 * à peine teinté ; `quiet` est un lien souligné ; `danger` efface ou ferme. L'habillage est dans styles/capten.css.
 */

type Variant = "primary" | "secondary" | "quiet" | "danger";
type Size = "sm" | "md" | "lg";

export function Button({
  children,
  variant = "primary",
  size = "md",
  href,
  onClick,
  type = "button",
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  href?: string;
  onClick?: () => void;
  type?: "button" | "submit";
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  if (href) {
    return (
      <Lien href={href} className={className} aria-label={ariaLabel} data-btn={variant} data-taille={size}>
        {children}
      </Lien>
    );
  }

  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={className}
      aria-label={ariaLabel}
      data-btn={variant}
      data-taille={size}
    >
      {children}
    </button>
  );
}
