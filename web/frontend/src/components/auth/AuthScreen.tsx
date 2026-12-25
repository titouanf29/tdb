"use client";

import { Lien } from "@/components/app/Lien";
import { CaptenLogo } from "@/components/design-system/Logo";
import { Nord, type NordHumeur } from "@/components/design-system/Nord";

/** Une porte du compte (mot de passe oublié, adresse à confirmer) : la même que la connexion de la façade. Une carte
 *  blanche sur la couleur, Nord derrière elle, une seule chose à faire. */
export function AuthScreen({ titre, humeur = "content", children }: { titre: string; humeur?: NordHumeur; children: React.ReactNode }) {
  return (
    <div className="cap cadre">
      <header className="tete" data-visiteur="">
        <Lien href="/" className="logo" aria-label="CaptenTDB, accueil"><CaptenLogo /></Lien>
        <nav className="tete-fin ml-auto" aria-label="Le compte"><Lien href="/login" className="porte">Se connecter</Lien></nav>
      </header>
      <main className="porte-page">
        <Nord humeur={humeur} taille={178} className="porte-nord" />
        <div className="porte-carte">
          <h1>{titre}</h1>
          {children}
        </div>
      </main>
    </div>
  );
}
