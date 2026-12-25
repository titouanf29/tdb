"use client";

import { useEffect } from "react";
import { usePathname, useSelectedLayoutSegment } from "next/navigation";
import { AppChrome, CadrePublic } from "@/components/app/AppChrome";
import { Attente } from "@/components/app/Attente";
import { TransitionsDePage } from "@/components/app/TransitionsDePage";
import { useAuth } from "@/lib/AuthContext";
import { usePremium } from "@/lib/PremiumContext";
import { useMaintenance } from "@/lib/useMaintenance";
import { MaintenanceScreen } from "./MaintenanceScreen";

/* Quel cadre autour de quelle page React. Les écrans de la façade (/, /espace, /visite, /login, /register) sont servis à
   part et ne passent jamais ici. */

const commence = (chemin: string, liste: string[]) => liste.some((p) => chemin === p || chemin.startsWith(`${p}/`));
/** Le droit : à lire sans compte, et même pendant une maintenance. */
const LEGALES = ["/mentions-legales", "/politique-de-confidentialite", "/cgu", "/cgv"];
/** À lire sans compte : les leçons et les analyses du jour. */
const PUBLIQUES = ["/lecon", "/cours", "/actif", "/actifs"];
/** Ouvertes par un lien reçu par e-mail. Les deux premières restent ouvertes pendant une maintenance : c'est la seule
    porte d'un administrateur qui a oublié son mot de passe. */
const PORTES = ["/forgot-password", "/reset-password", "/verify-email"];

/**
 * Une page publique : le cadre du compte si la personne en a un, celui d'un visiteur sinon. Pendant que la session se
 * lit, la page s'affiche quand même : c'est ce rendu-là que reçoivent Google et les aperçus de liens.
 */
function Publique({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const Cadre = !isLoading && isAuthenticated ? AppChrome : CadrePublic;
  return <Cadre>{children}</Cadre>;
}

function SelonMaintenance({ children }: { children: React.ReactNode }) {
  const m = useMaintenance();
  return m.checked && m.locked ? <MaintenanceScreen {...m} /> : <>{children}</>;
}

/** Une page du compte. Sans session, on part se connecter. */
function Protegee({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const { isAdmin } = usePremium();
  const m = useMaintenance();
  const dehors = !isLoading && !isAuthenticated;
  useEffect(() => { if (dehors) window.location.assign("/login"); }, [dehors]);

  // On attend de savoir : ni une page vide, ni l'écran de maintenance ne doivent passer un instant.
  if (!isAuthenticated || isLoading || !m.checked) {
    return <div className="cap cadre"><div className="cadre-haut" /><main className="feuille"><Attente /></main></div>;
  }
  if (m.on && !isAdmin && !m.isAdmin) return <MaintenanceScreen {...m} />;
  return <AppChrome>{children}</AppChrome>;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  return <><TransitionsDePage /><Cadre>{children}</Cadre></>;
}

function Cadre({ children }: { children: React.ReactNode }) {
  const chemin = usePathname() ?? "/";
  // Une adresse qui n'existe pas : à dire à tout le monde, au lieu d'envoyer un visiteur se connecter.
  const introuvable = useSelectedLayoutSegment()?.includes("_not-found");
  if (chemin === "/maintenance") return <>{children}</>;
  if (commence(chemin, LEGALES)) return <Publique><div className="cap-legal">{children}</div></Publique>;
  if (introuvable || commence(chemin, PUBLIQUES)) return <SelonMaintenance><Publique>{children}</Publique></SelonMaintenance>;
  if (commence(chemin, PORTES)) return chemin === "/verify-email" ? <SelonMaintenance>{children}</SelonMaintenance> : <>{children}</>;
  return <Protegee>{children}</Protegee>;
}
