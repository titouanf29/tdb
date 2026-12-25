"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/AuthContext";
import { missionsAPI } from "@/lib/api";
import { useSignalDepart } from "@/lib/useSignalDepart";
import { useTeinte } from "@/lib/teinte";
import { cn } from "@/lib/utils";
import { BandeauVerification } from "./BandeauVerification";
import { EnTete, EnTeteVisiteur, PagesSoeurs } from "./EnTete";
import { MessagesEquipe } from "./MessagesEquipe";
import { Pied } from "./Pied";
import { ReussiteNimbo } from "./ReussiteNimbo";

/**
 * La visite du jour, pour les missions et la série de jours d'affilée. La clé est propre à chaque compte, et les deux
 * signaux partent l'un APRÈS l'autre : ensemble, ils liraient le même total de points et le second écraserait le premier.
 */
function useVisiteDuJour() {
  const { user } = useAuth();
  useEffect(() => {
    if (!user?.id) return;
    // Le jour à Paris, comme le serveur (backend api/temps.py), pas en UTC.
    const jour = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date());
    const cle = `tdb_visite_du_jour_${user.id}`;
    try {
      if (localStorage.getItem(cle) === jour) return;
      localStorage.setItem(cle, jour);
    } catch { /* navigation privée : on signale quand même */ }
    missionsAPI.recordAction("daily_login")
      .then(() => missionsAPI.recordAction("login"))
      .catch(() => {});
  }, [user?.id]);
}

/** Le cadre d'une page pour une personne connectée : le même site que l'espace (src/facade/espace). */
export function AppChrome({ children }: { children: React.ReactNode }) {
  useVisiteDuJour();
  const { user } = useAuth();
  useSignalDepart(!!user);
  const teinte = useTeinte();
  // Les outils de l'administration gardent leurs classes anciennes (styles/capten.css, .cap-ancien).
  const ancien = usePathname()?.startsWith("/admin/");

  return (
    <div className="cap cadre">
      <a href="#contenu" className="passer">Aller au contenu</a>
      <EnTete />
      <div className="cadre-haut">
        <PagesSoeurs />
        <BandeauVerification />
        <MessagesEquipe />
      </div>
      <main id="contenu" tabIndex={-1} className={cn("feuille cap-app-main", ancien && "cap-ancien")}>{children}</main>
      <Pied niveau={teinte?.niveau ?? 0} />
      <ReussiteNimbo />
    </div>
  );
}

/** Le cadre d'une page publique pour un visiteur sans compte : c'est souvent la première du site qu'il voit. */
export function CadrePublic({ children }: { children: React.ReactNode }) {
  return (
    <div className="cap cadre">
      <a href="#contenu" className="passer">Aller au contenu</a>
      <EnTeteVisiteur />
      <div className="cadre-haut" />
      <main id="contenu" tabIndex={-1} className="feuille cap-app-main">{children}</main>
      <Pied />
    </div>
  );
}
