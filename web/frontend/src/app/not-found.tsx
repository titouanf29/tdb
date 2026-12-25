"use client";

import { ArrowLeft } from "lucide-react";
import { Bande, Button, Text } from "@/components/design-system";
import { useAuth } from "@/lib/AuthContext";

/** Page introuvable. Les sorties dépendent de la personne : un visiteur ne repart pas vers un espace qui lui demanderait
 *  de se connecter. Le cadre est choisi par components/layout/AppLayout. */
export default function NotFound() {
  const { isAuthenticated } = useAuth();
  const sorties = isAuthenticated
    ? [["/espace", "Mon accueil"], ["/espace/marches", "Les marchés"], ["/cours", "Les leçons"]]
    : [["/", "L’accueil"], ["/cours", "Les leçons"], ["/actifs", "Les analyses du jour"]];
  return (
    <>
      <Bande titre="Cette page n’existe pas." nord="surpris" sous="Le lien est peut-être ancien, ou la page a changé d’adresse." />
      <Text size="lead" tone="ink">Voici par où repartir.</Text>
      <div className="mt-6 flex flex-wrap gap-3">
        {sorties.map(([href, nom], i) => <Button key={href} href={href} variant={i ? "secondary" : "primary"}>{nom}</Button>)}
      </div>
      <button type="button" onClick={() => window.history.back()} className="cap-lien mt-6 inline-flex min-h-[44px] items-center gap-2">
        <ArrowLeft className="h-5 w-5" aria-hidden />Revenir à la page précédente
      </button>
    </>
  );
}
