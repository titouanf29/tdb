"use client";

import { Children } from "react";
import { cn } from "@/lib/utils";

/** L'espace devant « : ; ? ! » ne se coupe jamais ; l'apostrophe des phrases du serveur devient « ’ ». */
export function insecables(n: React.ReactNode): React.ReactNode {
  if (typeof n === "string") return n.replace(/ ([:;?!»%€])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/([a-zà-ÿA-Z])'(?=[a-zà-ÿA-Z])/g, "$1’");
  return Array.isArray(n) ? Children.map(n, (c) => (typeof c === "string" ? insecables(c) : c)) : n;
}

/**
 * Type scale.
 *
 * One family, Public Sans, for headings, prose and figures (see
 * app/layout.tsx); hierarchy comes from size and weight. Sizes are fluid so the hierarchy
 * survives from a phone to a large monitor without a stack of breakpoints.
 */

const HEADING = {
  display: "text-[clamp(2.4rem,5.2vw,4rem)] leading-[1]",
  1: "text-[clamp(2.125rem,3.7vw,3.375rem)] leading-[1.02]",
  2: "text-[clamp(1.5rem,2.1vw,2rem)] leading-[1.05]",
  3: "text-[1.3125rem] leading-[1.2]",
  4: "text-[1.0625rem] leading-[1.3]",
} as const;

export function Heading({
  children,
  level = 2,
  as,
  className,
  tone = "ink",
}: {
  children: React.ReactNode;
  level?: keyof typeof HEADING;
  as?: "h1" | "h2" | "h3" | "h4" | "p" | "div";
  className?: string;
  tone?: "ink" | "muted" | "accent";
}) {
  const Tag = as ?? (level === "display" ? "h1" : (`h${level}` as "h2"));
  return (
    <Tag
      className={cn("cap-titre", HEADING[level], className)}
      style={{
        color:
          tone === "muted" ? "var(--cap-ink-2)"
          : tone === "accent" ? "var(--cap-ocean)"
          : "var(--cap-ink)",
      }}
    >
      {insecables(children)}
    </Tag>
  );
}

const TEXT = {
  lead: "text-[1.125rem] leading-[1.5]",
  body: "text-[1.0625rem] leading-[1.55]",
  small: "text-[1rem] leading-[1.5]",
  caption: "text-[0.9375rem] leading-[1.45]",
} as const;

export function Text({
  children,
  size = "body",
  tone = "muted",
  className,
  as = "p",
}: {
  children: React.ReactNode;
  size?: keyof typeof TEXT;
  tone?: "ink" | "muted" | "faint" | "accent" | "up" | "down";
  className?: string;
  as?: "p" | "span" | "div" | "li";
}) {
  const Tag = as;
  const color = {
    ink: "var(--cap-ink)",
    muted: "var(--cap-ink-2)",
    faint: "var(--cap-ink-3)",
    accent: "var(--cap-ocean)",
    up: "var(--cap-up)",
    down: "var(--cap-down)",
  }[tone];

  return (
    <Tag className={cn(TEXT[size], "text-pretty", className)} style={{ color }}>
      {insecables(children)}
    </Tag>
  );
}

/**
 * The small label above a section title. Sentence case, letter-spaced, never
 * a monospace chip — that was the old terminal tic this rebuild drops.
 */
export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      data-eyebrow
      className={className}
    >
      {insecables(children)}
    </p>
  );
}

/** Un chiffre : toujours la même largeur, pour s'aligner et ne pas sauter. */
export function Num({
  children,
  className,
  tone = "ink",
}: {
  children: React.ReactNode;
  className?: string;
  tone?: "ink" | "muted" | "up" | "down" | "accent";
}) {
  const color = {
    ink: "var(--cap-ink)",
    muted: "var(--cap-ink-2)",
    up: "var(--cap-up)",
    down: "var(--cap-down)",
    accent: "var(--cap-ocean)",
  }[tone];
  return (
    <span className={cn("cap-num", className)} style={{ color }}>
      {insecables(children)}
    </span>
  );
}
