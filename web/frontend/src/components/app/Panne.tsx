"use client";

import { useEffect } from "react";
import { Button } from "@/components/design-system/Button";
import { Nord } from "@/components/design-system/Nord";
import { signalerPanne } from "@/lib/panne";

/** Le site vient d'être remplacé par une version neuve : les morceaux de l'ancienne n'existent plus. */
export const versionNeuve = (e?: Error) =>
  !!e && (e.name === "ChunkLoadError" || /Loading chunk|dynamically imported module|Importing a module script failed/.test(e.message));

/**
 * Une page qui casse, dite simplement. Le détail technique part dans la console, pas à
 * l'écran. Une version neuve du site : on recharge tout seul.
 */
export function Panne({ erreur, reessayer }: { erreur?: Error; reessayer: () => void }) {
  const neuve = versionNeuve(erreur);
  useEffect(() => {
    if (!neuve) { signalerPanne(erreur); return; }
    const t = setTimeout(() => window.location.reload(), 1500);
    return () => clearTimeout(t);
  }, [neuve, erreur]);
  return (
    <div className="cap mx-auto flex min-h-[50vh] max-w-xl flex-col items-center justify-center gap-4 p-6 text-center" role="alert">
      <Nord humeur={neuve ? "content" : "triste"} taille={132} />
      <h1 className="text-[clamp(1.75rem,3vw,2.5rem)]">{neuve ? "Le site vient d’être mis à jour." : "Cette page ne répond plus."}</h1>
      <p className="text-[1.0625rem]">{neuve ? "Je la rouvre avec la nouvelle version." : "Votre compte n’a pas changé. Réessayez\u00a0; si cela recommence, écrivez-nous."}</p>
      {!neuve && (
        <div className="mt-2 flex flex-wrap justify-center gap-3">
          <Button onClick={reessayer}>Réessayer</Button>
          <Button href="/espace/equipe" variant="secondary">Écrire à l’équipe</Button>
        </div>
      )}
    </div>
  );
}
