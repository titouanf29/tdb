"use client";

import { useEffect, useRef } from "react";
import { Text } from "@/components/design-system";

/** « C'est fait… » : annoncé à qui écoute l'écran et, si la liste s'est refermée entre-temps, ramené sous les yeux. */
export function Fait({ children, className }: Readonly<{ children: string; className?: string }>) {
  const ici = useRef<HTMLDivElement>(null);
  useEffect(() => { if (children) ici.current?.scrollIntoView({ block: "nearest" }); }, [children]);
  return (
    <div ref={ici} role="status" className="scroll-mb-32 scroll-mt-24">
      {children && <Text size="small" tone="ink" className={`font-semibold ${className ?? ""}`}>{children}</Text>}
    </div>
  );
}
