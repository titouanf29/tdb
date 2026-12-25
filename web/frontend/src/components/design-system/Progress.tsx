import { cn } from "@/lib/utils";
import { Num } from "./Text";

/** Une avance : la barre, son nom, et le chiffre quand il apprend quelque chose. */
export function Progress({ value, label, max = 100, showValue = true, className }: {
  value: number;
  label?: string;
  max?: number;
  showValue?: boolean;
  className?: string;
}) {
  const part = Math.max(0, Math.min(1, value / max));
  return (
    <div className={cn("w-full", className)}>
      {(label || showValue) && (
        <div className="mb-2 flex items-baseline justify-between gap-4 text-[1rem]">
          {label && <span style={{ color: "var(--cap-ink-2)" }}>{label}</span>}
          {showValue && <Num>{Math.round(value)}</Num>}
        </div>
      )}
      <div
        className="h-[10px] w-full overflow-hidden rounded-full bg-[color:var(--cap-surface-3)]"
        role="progressbar" aria-valuenow={Math.round(value)} aria-valuemin={0} aria-valuemax={max} aria-label={label || "Avancement"}
      >
        <div className="cap-barre h-full rounded-full bg-[color:var(--petrole-3)]" style={{ transform: `scaleX(${part})` }} />
      </div>
    </div>
  );
}
