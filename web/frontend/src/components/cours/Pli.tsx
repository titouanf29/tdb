"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/design-system";

/**
 * LA LEÇON, PARTIE PAR PARTIE.
 *
 * Une leçon entière prend dix à vingt minutes. D’un seul tenant, un débutant y voit un mur : dix-sept écrans de téléphone
 * pour la première. Chez lui, seule la première partie est ouverte ; les autres attendent, avec leur titre et leur durée,
 * et « Continuer » passe à la suivante.
 *
 * Le serveur, lui, envoie toujours tout le texte, ouvert : c’est ce que lisent Google et qui n’a pas de compte. On ne
 * replie qu’ensuite, dans le navigateur.
 */
export function usePlis(ids: string[], actif: boolean) {
  const [ouverts, setOuverts] = useState<Set<string> | null>(null); // null : rien n’est replié
  const [lues, setLues] = useState<Set<string>>(() => new Set());
  // Ce qu’il faut montrer après un changement : en haut de l’écran, ou à la hauteur `y` où il était déjà.
  const cible = useRef<{ id: string; suivre?: boolean; y?: number } | null>(null);

  // Le niveau n’arrive parfois qu’après le début de la lecture. Replier ne bouge alors rien sous les yeux : ce qui est
  // déjà passé à l’écran reste ouvert, et ce que l’on lisait garde sa place. Une ancre aussi.
  useLayoutEffect(() => {
    if (!actif) { setOuverts(null); return; }
    const ancre = decodeURIComponent(window.location.hash.slice(1));
    const haut = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? Infinity;
    const passees = ancre || window.scrollY < 40 ? [] : ids.filter((id) => haut(id) < window.innerHeight);
    const enCours = passees.filter((id) => haut(id) < window.innerHeight / 2).pop();
    if (ancre) cible.current = { id: ancre };
    else if (enCours) cible.current = { id: enCours, y: haut(enCours) };
    setOuverts(new Set([ids[0], ...passees, ancre]));
  }, [actif, ids]);

  // Un lien du sommaire ouvre la partie qu’il montre.
  useEffect(() => {
    if (!actif) return;
    const suivre = () => { const id = decodeURIComponent(window.location.hash.slice(1)); setOuverts((x) => new Set(x).add(id)); };
    window.addEventListener("hashchange", suivre);
    return () => window.removeEventListener("hashchange", suivre);
  }, [actif]);

  useLayoutEffect(() => {
    const c = cible.current;
    if (!c || !ouverts) return;
    cible.current = null;
    const el = document.getElementById(c.id);
    if (!el) return;
    if (c.y != null) { window.scrollBy({ top: el.getBoundingClientRect().top - c.y, behavior: "instant" }); return; }
    // La première partie d’un chapitre se montre avec le titre du chapitre, et ce qu’il dit d’abord.
    const seuil = c.suivre && el.previousElementSibling?.tagName !== "SECTION" ? el.parentElement! : el;
    seuil.scrollIntoView({ block: "start", behavior: "instant" });
    if (c.suivre) el.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, [ouverts]);

  const basculer = (id: string) => setOuverts((x) => { const s = new Set(x); if (!s.delete(id)) s.add(id); return s; });
  /** La partie lue se replie, avec sa coche ; la suivante s’ouvre, en haut de l’écran. */
  const continuer = (id: string) => {
    const suivante = ids[ids.indexOf(id) + 1];
    cible.current = { id: suivante, suivre: true };
    setLues((x) => new Set(x).add(id));
    setOuverts((x) => { const s = new Set(x); s.delete(id); return s.add(suivante); });
  };

  return {
    pli: (id: string) => ({ id, pliable: !!ouverts, ouvert: !ouverts || ouverts.has(id), lue: lues.has(id), onBasculer: () => basculer(id) }),
    /** De quoi passer à la partie suivante, au bout d’une partie ouverte. */
    suite: (id: string) => (ouverts && ids.indexOf(id) < ids.length - 1 ? () => continuer(id) : undefined),
  };
}

/** Un sous-titre et ce qui le suit. Replié, il dit ce que la partie contient et ce qu’elle prend. */
export function Pli({ id, niveau, titre, className, detail, pliable, ouvert, lue, onBasculer, children }: Readonly<{
  id: string;
  niveau: 2 | 3;
  titre: string;
  /** Les classes du titre, quand rien ne se replie. */
  className: string;
  /** « 2 min », « 9 mots ». */
  detail: string;
  pliable: boolean;
  ouvert: boolean;
  lue?: boolean;
  onBasculer: () => void;
  children: React.ReactNode;
}>) {
  const Titre = `h${niveau}` as "h2" | "h3";
  return (
    <section id={id} className={`scroll-mt-16 lg:scroll-mt-24 ${pliable ? "border-t border-[color:var(--cap-line-strong)]" : ""}`}>
      <Titre className={pliable ? "" : className}>
        {pliable ? (
          <button type="button" aria-expanded={ouvert} aria-controls={`${id}-texte`} onClick={onBasculer} className="flex min-h-[64px] w-full items-center gap-3 py-3 text-left">
            {lue && <><Check aria-hidden className="h-5 w-5 flex-none" strokeWidth={3} style={{ color: "var(--cap-up)" }} /><span className="sr-only">Lue, </span></>}
            <span className="min-w-0 flex-1 text-[1.25rem] leading-snug tracking-tight">{titre}</span>
            <span className="flex-none text-[1rem] font-semibold tracking-normal" style={{ color: "var(--cap-ink-2)", fontFamily: "var(--texte)" }}>{detail}</span>
            <ChevronDown aria-hidden className={`h-5 w-5 flex-none motion-safe:transition-transform ${ouvert ? "rotate-180" : ""}`} strokeWidth={2.5} />
          </button>
        ) : titre}
      </Titre>
      <div id={`${id}-texte`} hidden={!ouvert} className={pliable ? "-mt-3 pb-8" : ""}>{children}</div>
    </section>
  );
}

/** Au bout d’une partie : la suivante, d’un geste. */
export function Continuer({ titre, onClick }: Readonly<{ titre: string; onClick: () => void }>) {
  return <Button className="mt-3" onClick={onClick} aria-label={`Continuer : ${titre}`}>Continuer</Button>;
}
