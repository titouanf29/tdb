"use client";

import { useEffect, useRef } from "react";

/**
 * Un bloc que l'adresse sait viser (« &voir=nord ») : on arrive dessus, la page et le clavier avec. Les blocs du dessus
 * se remplissent encore et le poussent plus bas : on le rattrape, le temps qu'ils arrivent ou jusqu'au premier geste.
 */
export function Endroit({ nom, voir, children }: Readonly<{ nom: string; voir: string | null; children: React.ReactNode }>) {
  const ici = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ici.current;
    if (voir !== nom || !el) return;
    const viser = () => el.scrollIntoView({ block: "start", behavior: "instant" });
    el.focus({ preventScroll: true });
    viser();
    const taille = new ResizeObserver(viser);
    taille.observe(document.body);
    const gestes = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const fini = () => { taille.disconnect(); clearTimeout(t); gestes.forEach((g) => window.removeEventListener(g, fini)); };
    const t = setTimeout(fini, 4000);
    gestes.forEach((g) => window.addEventListener(g, fini, { passive: true }));
    return fini;
  }, [voir, nom]);
  return <div ref={ici} tabIndex={-1} className="scroll-mt-24 !rounded-[26px]">{children}</div>;
}
