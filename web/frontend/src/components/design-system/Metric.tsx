import { cn } from "@/lib/utils";

/** Un chiffre et son nom dessous : c'est le chiffre qu'on lit d'abord. */
export function Metric({
  value,
  label,
  tone = "ink",
  size = "md",
  className,
}: {
  value: React.ReactNode;
  label: string;
  tone?: "ink" | "up" | "down" | "accent";
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const sizes = {
    sm: "text-[1.25rem] font-bold",
    md: "text-[1.6rem]",
    lg: "text-[clamp(2rem,4vw,2.75rem)]",
  }[size];

  const color = {
    ink: "var(--cap-ink)",
    up: "var(--cap-up)",
    down: "var(--cap-down)",
    accent: "var(--cap-ocean)",
  }[tone];

  return (
    <div className={className}>
      <div className={cn("cap-num leading-none", sizes)} style={{ color }}>
        {value}
      </div>
      <div className="mt-2 text-[1rem]" style={{ color: "var(--cap-ink-3)" }}>
        {label}
      </div>
    </div>
  );
}
