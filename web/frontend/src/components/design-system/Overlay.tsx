"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { DUR, EASE } from "./motion";
import { useMouvementReduit } from "./useMouvementReduit";

/* Shared plumbing: escape to close, and the body does not scroll behind. */
function useDismiss(open: boolean, onClose: () => void) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);
}

/**
 * Au-dessus de tout, dans <body> : rendu dans la page, un dialogue restait sous l'en-tête et sous les onglets, qui sont
 * dans une couche à part.
 */
function ParDessus({ children }: { children: React.ReactNode }) {
  const [la, setLa] = useState(false);
  useEffect(() => setLa(true), []);
  return la ? createPortal(<div className="cap relative z-[60]">{children}</div>, document.body) : null;
}

function Scrim({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      className="fixed inset-0 z-40"
      style={{ backgroundColor: "rgba(6,34,38,.55)" }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: DUR.quick }}
      onClick={onClose}
    />
  );
}

function CloseButton({ onClose, label }: { onClose: () => void; label: string }) {
  return (
    <button
      // Même raison que dans SegmentedControl : fermer n'est pas valider.
      type="button"
      onClick={onClose}
      aria-label={label}
      className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-[color:var(--cap-surface-2)] transition-colors hover:bg-[color:var(--cap-surface-3)]"
    >
      <X aria-hidden className="h-5 w-5" />
    </button>
  );
}

/** Centred dialog. For a decision, not for browsing. */
export function Modal({
  open,
  onClose,
  title,
  children,
  closeLabel = "Fermer",
  className,
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  closeLabel?: string;
  className?: string;
}) {
  const reduce = useMouvementReduit();
  useDismiss(open, onClose);
  // UNE SEULE VOIX À LA FOIS. Pendant qu'un dialogue est ouvert (Nord qui se
  // présente, les questions), les cartes de réussite attendent : à
  // l'arrivée, la fenêtre de Nord, un badge et une bulle d'aide parlaient
  // ensemble, et trois visiteurs sur quatre l'ont relevé.
  useEffect(() => {
    if (!open) return;
    const d = document.documentElement;
    const avant = Number(d.dataset.modalOuverte || 0);
    d.dataset.modalOuverte = String(avant + 1);
    return () => {
      const n = Number(d.dataset.modalOuverte || 1) - 1;
      if (n > 0) d.dataset.modalOuverte = String(n);
      else delete d.dataset.modalOuverte;
    };
  }, [open]);

  return (
    <ParDessus><AnimatePresence>
      {open && (
        <>
          <Scrim onClose={onClose} />
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={title}
              className={cn("relative max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto p-6 sm:p-8", className)}
              style={{
                borderRadius: "var(--cap-r-xl)",
                backgroundColor: "var(--cap-surface)",
              }}
              initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.99 }}
              transition={{ duration: DUR.base, ease: EASE }}
            >
              <CloseButton onClose={onClose} label={closeLabel} />
              {children}
            </motion.div>
          </div>
        </>
      )}
    </AnimatePresence></ParDessus>
  );
}

/**
 * Side panel. This is where secondary depth goes — the advanced numbers that
 * should be one gesture away but never on screen by default.
 */
export function Drawer({
  open,
  onClose,
  title,
  children,
  closeLabel = "Fermer",
}: {
  open: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  closeLabel?: string;
}) {
  const reduce = useMouvementReduit();
  useDismiss(open, onClose);

  return (
    <ParDessus><AnimatePresence>
      {open && (
        <>
          <Scrim onClose={onClose} />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className="fixed inset-y-0 right-0 z-50 w-full max-w-md overflow-y-auto p-6 sm:p-8"
            style={{
              backgroundColor: "var(--cap-surface)",
            }}
            initial={reduce ? { opacity: 0 } : { x: "100%" }}
            animate={reduce ? { opacity: 1 } : { x: 0 }}
            exit={reduce ? { opacity: 0 } : { x: "100%" }}
            transition={{ duration: DUR.base, ease: EASE }}
          >
            <CloseButton onClose={onClose} label={closeLabel} />
            {children}
          </motion.aside>
        </>
      )}
    </AnimatePresence></ParDessus>
  );
}
