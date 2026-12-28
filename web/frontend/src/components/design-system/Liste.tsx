"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Choisir dans une liste, avec une liste dessinée pour le site : ni celle de Windows, ni celle du téléphone. La même que
 * dans l'espace (src/facade/espace/choisir.js) : sous le bouton sur un ordinateur, dans un panneau qui monte du bas au
 * téléphone. Au clavier : flèches, Début, Fin, premières lettres, Entrée, Échap.
 */
export interface ChoixDeListe<T extends string> {
  valeur: T;
  texte: string;
  /** Une précision, sous le choix. */
  detail?: string;
}

const TELEPHONE = "(max-width: 820px)";
const simple = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

export function Liste<T extends string>({
  id, nom, valeur, choix, onChange, disabled, className, colonnes = 0, children,
}: {
  id?: string;
  /** Ce que la liste règle : lu à voix haute, et titre du panneau au téléphone. */
  nom: string;
  valeur: T;
  choix: readonly ChoixDeListe<T>[];
  onChange: (valeur: T) => void;
  disabled?: boolean;
  className?: string;
  /** Des nombres : rangés sur plusieurs colonnes, comme un petit calendrier. */
  colonnes?: number;
  /** Ce qui s'écrit dans le bouton, quand ce n'est pas le choix en toutes lettres. */
  children?: React.ReactNode;
}) {
  const bouton = useRef<HTMLButtonElement>(null);
  const [ouvert, setOuvert] = useState(false);
  const texte = choix.find((c) => c.valeur === valeur)?.texte ?? "";

  const finir = useCallback((v: T | null) => {
    setOuvert(false);
    bouton.current?.focus({ preventScroll: true });
    if (v !== null && v !== valeur) onChange(v);
  }, [onChange, valeur]);

  return (
    <>
      <button
        ref={bouton}
        id={id}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={ouvert}
        aria-label={`${nom}\u00a0: ${texte}`}
        onClick={() => setOuvert(true)}
        onKeyDown={(e) => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); setOuvert(true); } }}
        className={cn("cap-champ cap-choisir", className)}
      >
        <span className="min-w-0 truncate">{children ?? texte}</span>
        <ChevronDown aria-hidden />
      </button>
      {ouvert && <Panneau nom={nom} valeur={valeur} choix={choix} colonnes={colonnes} bouton={bouton} onFini={finir} />}
    </>
  );
}

function Panneau<T extends string>({ nom, valeur, choix, colonnes, bouton, onFini }: {
  nom: string;
  valeur: T;
  choix: readonly ChoixDeListe<T>[];
  colonnes: number;
  bouton: React.RefObject<HTMLButtonElement | null>;
  onFini: (v: T | null) => void;
}) {
  const boite = useRef<HTMLDialogElement>(null), liste = useRef<HTMLDivElement>(null);
  const [ici, setIci] = useState(() => Math.max(0, choix.findIndex((c) => c.valeur === valeur)));
  const [tel] = useState(() => window.matchMedia(TELEPHONE).matches);
  const frappe = useRef({ lettres: "", quand: 0 });

  // Sous le bouton dès qu'il y a de quoi lire ; sinon au-dessus, s'il y a plus de place ; jamais hors de l'écran.
  useLayoutEffect(() => {
    const d = boite.current, b = bouton.current;
    if (!d || !b) return;
    if (!d.open) d.showModal();
    if (!tel) {
      const a = b.getBoundingClientRect(), u = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16, bord = 12;
      const voulu = (colonnes ? Math.min(colonnes, choix.length) * 72 + 16 : choix.some((c) => c.detail) ? 440 : 250) * u;
      const large = Math.min(innerWidth - 2 * bord, Math.max(a.width + 16, voulu)), sous = innerHeight - a.bottom - 8 - bord, sur = a.top - 8 - bord;
      d.style.width = `${large}px`;
      d.style.left = `${Math.max(bord, Math.min(a.left - 8, innerWidth - large - bord))}px`;
      const h = Math.min(d.scrollHeight, 470 * u), dessous = h <= sous || sous >= Math.min(sur, 300 * u);
      d.style.maxHeight = `${Math.min(h, dessous ? sous : sur)}px`;
      if (dessous) d.style.top = `${a.bottom + 8}px`; else d.style.bottom = `${innerHeight - a.top + 8}px`;
    }
    const x = liste.current?.children[Math.max(0, choix.findIndex((c) => c.valeur === valeur))] as HTMLElement | undefined;
    x?.focus({ preventScroll: true });
    x?.scrollIntoView({ block: "center" });
    return () => { if (d.open) d.close(); };
    // Posée une fois, à l'ouverture.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // La page défile encore un peu : la liste suit son bouton. Elle défile pour de bon, ou la fenêtre change : elle se referme.
  useEffect(() => {
    const d = boite.current, haut = bouton.current?.getBoundingClientRect().top ?? 0;
    const change = () => onFini(null);
    const defile = (e: Event) => {
      if (tel || !d || d.contains(e.target as Node)) return;
      const y = (bouton.current?.getBoundingClientRect().top ?? haut + 999) - haut;
      if (Math.abs(y) > 48) onFini(null); else d.style.translate = `0 ${y}px`;
    };
    const avant = document.body.style.overflow;
    if (tel) document.body.style.overflow = "hidden"; else addEventListener("resize", change);
    addEventListener("scroll", defile, { capture: true, passive: true });
    return () => { document.body.style.overflow = avant; removeEventListener("resize", change); removeEventListener("scroll", defile, { capture: true }); };
  }, [bouton, onFini, tel]);

  const aller = (i: number) => {
    const x = liste.current?.children[i] as HTMLElement | undefined;
    if (!x) return;
    setIci(i);
    x.focus({ preventScroll: true });
    x.scrollIntoView({ block: "nearest" });
  };

  const touche = (e: React.KeyboardEvent) => {
    const n = choix.length - 1, pas = colonnes || 1, k = e.key;
    const va = ({ ArrowDown: ici + pas, ArrowUp: ici - pas, ArrowRight: colonnes ? ici + 1 : ici, ArrowLeft: colonnes ? ici - 1 : ici, Home: 0, End: n, PageDown: Math.min(n, ici + 6), PageUp: Math.max(0, ici - 6) } as Record<string, number>)[k];
    if (va !== undefined) { e.preventDefault(); aller(va); return; }
    if (k === "Enter" || k === " ") { e.preventDefault(); onFini(choix[ici].valeur); return; }
    if (k === "Tab" && !tel) { e.preventDefault(); onFini(null); return; }
    if (k.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    const f = frappe.current;
    f.lettres = e.timeStamp - f.quand > 900 ? k : f.lettres + k;
    f.quand = e.timeStamp;
    const dit = simple(f.lettres), de = f.lettres.length > 1 ? ici : ici + 1;
    for (let j = 0; j <= n; j++) {
      const i = (de + j) % (n + 1);
      if (simple(choix[i].texte).startsWith(dit)) { aller(i); return; }
    }
  };

  return createPortal(
    <div className="cap">
      {/* Le clic à côté de la liste tombe sur le dialogue lui-même, hors de son cadre. */}
      <dialog
        ref={boite}
        aria-label={nom}
        className={cn("cap-deroule", tel && "tel")}
        onCancel={(e) => { e.preventDefault(); onFini(null); }}
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          if (e.target === e.currentTarget && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) { e.preventDefault(); onFini(null); }
        }}
      >
        {tel && (
          <div className="cap-deroule-titre">
            <h2>{nom}</h2>
            <button type="button" aria-label="Fermer" onClick={() => onFini(null)}><X aria-hidden /></button>
          </div>
        )}
        <div ref={liste} role="listbox" aria-label={nom} className={cn("cap-options", colonnes > 0 && "cases")} style={colonnes ? { gridTemplateColumns: `repeat(${colonnes}, minmax(0, 1fr))` } : undefined} onKeyDown={touche}>
          {choix.map((c, i) => (
            <div
              key={c.valeur}
              role="option"
              tabIndex={i === ici ? 0 : -1}
              aria-selected={c.valeur === valeur}
              onClick={() => onFini(c.valeur)}
              onPointerMove={(e) => { if (e.pointerType === "mouse" && i !== ici) aller(i); }}
            >
              <span className="mot"><b>{c.texte}</b>{c.detail && <small>{c.detail}</small>}</span>
              <span aria-hidden className="coche"><Check strokeWidth={3} /></span>
            </div>
          ))}
        </div>
      </dialog>
    </div>,
    document.body,
  );
}
