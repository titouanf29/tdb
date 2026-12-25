"use client";

import { Button, Nord } from "@/components/design-system";
import { useAuth } from "@/lib/AuthContext";

/**
 * De la lecture à la pratique. Un visiteur crée son compte, quelqu'un de
 * connecté ouvre l'analyse complète du même actif.
 */
export function AppelActif({ symbole, nom, dit }: Readonly<{ symbole: string; nom: string; /** « l’or », « Nvidia » */ dit: string }>) {
  const { isAuthenticated } = useAuth();
  return (
    <section className="mt-16 flex flex-wrap items-center gap-x-10 gap-y-5 rounded-[30px] bg-[color:var(--petrole)] p-6 text-[color:var(--ivoire)] sm:p-9" aria-labelledby="appel-titre">
      <Nord humeur={isAuthenticated ? "pointe" : "salue"} taille={132} className="flex-none" />
      <div className="min-w-[16rem] flex-1">
        <h2 id="appel-titre" className="text-[clamp(1.625rem,2.4vw,2.125rem)]">
          {isAuthenticated ? `${nom}\u00a0: l’analyse complète` : `Entraînez-vous sur ${dit}, sans risquer un euro`}
        </h2>
        <p className="mt-2 max-w-[40rem] text-[1.125rem]">
          {isAuthenticated
            ? "Votre horizon, votre risque, mon plan avec son stop et son objectif, et le graphique commenté."
            : "10\u00a0000\u00a0€ fictifs, les vrais cours, et je vous explique chaque décision. Gratuit, sans carte bancaire."}
        </p>
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Button href={isAuthenticated ? `/analysis?symbol=${encodeURIComponent(symbole)}` : "/register"}>
            {isAuthenticated ? "Ouvrir l’analyse complète" : "Créer mon compte"}
          </Button>
          {!isAuthenticated && <Button href="/cours" variant="quiet">Lire les leçons d’abord</Button>}
        </div>
      </div>
    </section>
  );
}
