"use client";

import { useMemo, useState } from "react";
import { cn } from "@/lib/utils";

export interface Colonne<T> {
  cle: string;
  titre: string;
  /** Ce qu'affiche la case. */
  rendu: (l: T) => React.ReactNode;
  /** Ce qui sert à trier ; sans elle, la colonne ne se trie pas. Une valeur absente va toujours en bas. */
  valeur?: (l: T) => number | string | null | undefined;
  /** Un nombre : aligné à droite. */
  droite?: boolean;
  /** Utile, pas indispensable : la colonne attend un écran plus large qu'un téléphone. */
  large?: boolean;
  /** Une colonne de boutons : son titre n'est que pour les lecteurs d'écran. */
  muette?: boolean;
}

/**
 * Un tableau dense qui se trie, pour « je trade déjà ». La première colonne reste en vue quand le reste défile de côté
 * (téléphone). Un titre touché trie, touché encore il inverse.
 */
export function Tableau<T>({ colonnes, lignes, cleLigne, legende, tri, sens = "bas", onLigne, className, sansTetes = false }: {
  colonnes: Colonne<T>[];
  lignes: T[];
  cleLigne: (l: T) => string | number;
  /** Lue par les lecteurs d'écran. */
  legende: string;
  tri?: string;
  sens?: "haut" | "bas";
  onLigne?: (l: T) => void;
  className?: string;
  /** Deux colonnes, un nom et sa valeur : les titres ne sont que pour les lecteurs d'écran. */
  sansTetes?: boolean;
}) {
  const [par, setPar] = useState<{ cle?: string; monte: boolean }>({ cle: tri, monte: sens === "haut" });
  const rangees = useMemo(() => {
    const v = colonnes.find((c) => c.cle === par.cle)?.valeur;
    if (!v) return lignes;
    return [...lignes].sort((a, b) => {
      const x = v(a), y = v(b);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1;
      const d = typeof x === "string" ? x.localeCompare(String(y), "fr") : x - Number(y);
      return par.monte ? d : -d;
    });
  }, [colonnes, lignes, par]);

  return (
    <div className={cn("cap-tableau", className)} tabIndex={0} role="region" aria-label={legende}>
      <table>
        <caption className="sr-only">{legende}</caption>
        <thead data-cache={sansTetes ? "" : undefined}>
          <tr>
            {colonnes.map((c) => (
              <th key={c.cle} scope="col" data-droite={c.droite ? "" : undefined} data-large={c.large ? "" : undefined}
                aria-sort={par.cle === c.cle ? (par.monte ? "ascending" : "descending") : undefined}>
                {c.valeur ? (
                  <button type="button" onClick={() => setPar((p) => ({ cle: c.cle, monte: p.cle === c.cle ? !p.monte : !c.droite }))}>
                    {c.titre}<span aria-hidden>{par.cle === c.cle ? (par.monte ? " ▲" : " ▼") : ""}</span>
                  </button>
                ) : sansTetes || c.muette ? <span className="sr-only">{c.titre}</span> : c.titre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rangees.map((l) => (
            <tr key={cleLigne(l)} onClick={onLigne ? () => onLigne(l) : undefined} data-touche={onLigne ? "" : undefined}>
              {colonnes.map((c, i) => i === 0
                ? <th key={c.cle} scope="row">{/* Au clavier : le bouton n'a pas de geste à lui, son clic remonte à la ligne. */
                  onLigne ? <button type="button" className="min-h-[44px] text-left">{c.rendu(l)}</button> : c.rendu(l)}</th>
                : <td key={c.cle} data-droite={c.droite ? "" : undefined} data-large={c.large ? "" : undefined}>{c.rendu(l)}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
