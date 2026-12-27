"use client";

import { useEffect, useRef } from "react";
import { Button, FormError, Modal } from "@/components/design-system";

/**
 * Une fenêtre qui s'ouvre prend la main : le curseur y entre, la touche Tab n'en sort pas, et il revient où il était
 * quand elle se ferme. Rend l'élément où le poser.
 */
export function useFenetre<T extends HTMLElement>() {
  const entree = useRef<T>(null);
  useEffect(() => {
    const avant = document.activeElement as HTMLElement | null;
    const boite = entree.current?.closest<HTMLElement>('[role="dialog"]');
    entree.current?.focus({ preventScroll: true });
    const tab = (e: KeyboardEvent) => {
      if (e.key !== "Tab" || !boite) return;
      const l = Array.from(boite.querySelectorAll<HTMLElement>("a[href], button, input, textarea, select, summary"))
        .filter((x) => !x.matches(":disabled") && x.getClientRects().length > 0);
      const [bord, autre] = e.shiftKey ? [l[0], l[l.length - 1]] : [l[l.length - 1], l[0]];
      if (document.activeElement !== bord && boite.contains(document.activeElement)) return;
      e.preventDefault();
      autre?.focus();
    };
    document.addEventListener("keydown", tab);
    return () => { document.removeEventListener("keydown", tab); avant?.focus({ preventScroll: true }); };
  }, []);
  return entree;
}

type Demande = Readonly<{
  /** Ce qu'on demande, en toutes lettres : « Fermer le site ? ». null : rien à demander, la fenêtre est fermée. */
  question: string | null;
  /** Ce qui va se passer. */
  children?: React.ReactNode;
  oui: string;
  occupe?: boolean;
  erreur?: string;
  onOui: () => void;
  onNon: () => void;
}>;

/** La question avant un geste qui compte. « Annuler », la croix et Échap ne font rien d'autre que fermer. */
export function Confirmer(p: Demande) {
  return (
    <Modal open={p.question !== null} onClose={() => { if (!p.occupe) p.onNon(); }} title={p.question ?? ""}>
      {p.question !== null && <Contenu {...p} />}
    </Modal>
  );
}

function Contenu({ question, children, oui, occupe, erreur, onOui, onNon }: Demande) {
  const titre = useFenetre<HTMLHeadingElement>();
  return (
    <>
      <h2 ref={titre} tabIndex={-1} className="cap-titre pr-12 text-[1.5rem] leading-tight">{question}</h2>
      <div className="mt-3 space-y-3 text-[1rem] leading-[1.5]" style={{ color: "var(--cap-ink)" }}>{children}</div>
      {erreur && <div className="mt-4"><FormError>{erreur}</FormError></div>}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <Button onClick={onOui} disabled={occupe}>{occupe ? "Un instant…" : oui}</Button>
        <Button variant="secondary" onClick={onNon} disabled={occupe}>Annuler</Button>
      </div>
    </>
  );
}
