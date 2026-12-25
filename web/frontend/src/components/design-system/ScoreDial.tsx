import { cn } from "@/lib/utils";

/** Une note sur 100 : un demi-cadran et sa valeur. L'arc est décoratif, le nom dit le chiffre. */
export function ScoreDial({ score, size = 132, label = "sur 100", className }: {
  score: number;
  size?: number;
  label?: string;
  className?: string;
}) {
  const part = Math.max(0, Math.min(100, score));
  return (
    <div className={cn("relative", className)} style={{ width: size, height: size }} role="img" aria-label={`Note\u00a0: ${score} sur 100`}>
      <svg viewBox="0 0 128 128" className="h-full w-full" fill="none" strokeWidth={11} strokeLinecap="round" aria-hidden>
        <path d="M25.800 102.200A54 54 0 1 1 102.200 102.200" pathLength={100} stroke="var(--cap-surface-3)" />
        {part > 0 && <path d="M25.800 102.200A54 54 0 1 1 102.200 102.200" pathLength={100} strokeDasharray={`${part} 200`} stroke="var(--petrole-3)" />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center" aria-hidden>
        <span className="cap-num text-[2.1rem] leading-none">{score}</span>
        <span className="mt-1 text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{label}</span>
      </div>
    </div>
  );
}
