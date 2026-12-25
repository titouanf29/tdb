"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { ChevronLeft, Shield } from "lucide-react";
import { CaptenLogo } from "@/components/design-system/Logo";
import { Nord } from "@/components/design-system/Nord";
import { useAuth } from "@/lib/AuthContext";
import { usePremium } from "@/lib/PremiumContext";
import { useTeinte } from "@/lib/teinte";
import { Lien } from "./Lien";
import { Notifications } from "./Notifications";
import { Recherche } from "./Recherche";
import { ONGLETS, pageCourante, pagesPour, type Onglet } from "./nav";

/* Les dessins des onglets de la façade (src/facade/page.html, i-accueil, i-courbe, i-livre, i-rejouer). */
const DESSINS: Partial<Record<Onglet, string[]>> = {
  accueil: ["M3.500 11L12 4l8.500 7", "M5.500 9.500V20h13V9.500"],
  marches: ["M3 3v16.500A1.500 1.500 0 0 0 4.500 21H21", "M7 14.500l4-4.500 3.500 3L21 6.500"],
  apprendre: ["M2.500 5.200C5 4 8.600 4 12 6v14c-3.400-2-7-2-9.500-.800z", "M21.500 5.200C19 4 15.400 4 12 6v14c3.400-2 7-2 9.500-.800z"],
  jouer: ["M4.600 9.500A8 8 0 1 1 4 13", "M4 4.500v5h5"],
};

/** L'en-tête prend la couleur du compte dès que la page défile dessous. */
function usePosee(ref: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const lire = () => ref.current?.toggleAttribute("data-posee", window.scrollY > 8);
    lire();
    window.addEventListener("scroll", lire, { passive: true });
    return () => window.removeEventListener("scroll", lire);
  }, [ref]);
}

/** L'en-tête d'une personne connectée, le même que dans l'espace : le logo, les cinq onglets, la loupe, la cloche, son initiale. */
export function EnTete() {
  const ref = useRef<HTMLElement>(null);
  usePosee(ref);
  const { user } = useAuth();
  const { isAdmin } = usePremium();
  const teinte = useTeinte();
  const page = pageCourante(usePathname());
  const initiale = (teinte?.nom || user?.first_name || user?.username || "?").charAt(0).toUpperCase();

  return (
    <header ref={ref} className="tete" data-vt-nom="entete">
      <Lien href="/espace" className="logo" aria-label="CaptenTDB, accueil"><CaptenLogo /></Lien>
      <nav className="onglets" aria-label="Le site" data-vt-nom="onglets">
        {ONGLETS.map((o) => (
          <Lien key={o.id} href={o.href} className={`o-${o.id}`} aria-current={page?.onglet === o.id ? "true" : undefined}>
            {DESSINS[o.id] ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {DESSINS[o.id]!.map((d) => <path key={d} d={d} />)}
              </svg>
            ) : <Nord taille={42} />}
            <span>{o.nom}</span>
          </Lien>
        ))}
      </nav>
      <div className="tete-fin">
        <Recherche />
        <Notifications />
        {isAdmin && <Lien href="/admin" className="rond" aria-label="Administration"><Shield aria-hidden /></Lien>}
        <Lien href="/espace/moi" className="avatar" aria-label="Mon espace">{initiale}</Lien>
      </div>
    </header>
  );
}

/**
 * Sous l'en-tête : le retour à l'onglet, puis les pages voisines. Un débutant ne voit que le retour, et ce qui est fait
 * pour lui.
 */
export function PagesSoeurs() {
  const niveau = useTeinte()?.niveau ?? 0;
  const page = pageCourante(usePathname());
  const actuelle = useRef<HTMLAnchorElement>(null);
  useEffect(() => { actuelle.current?.scrollIntoView({ block: "nearest", inline: "center" }); }, [page?.href, niveau]);
  if (!page) return <nav className="soeurs no-scrollbar" aria-label="Pages voisines"><Lien href="/espace" className="retour"><ChevronLeft aria-hidden />Accueil</Lien></nav>;
  const onglet = ONGLETS.find((o) => o.id === page.onglet);
  const soeurs = pagesPour(niveau, page.onglet);
  return (
    <nav className="soeurs no-scrollbar" aria-label="Pages voisines">
      <Lien href={onglet?.href ?? "/espace/moi"} className="retour"><ChevronLeft aria-hidden />{onglet?.nom ?? "Mon espace"}</Lien>
      {soeurs.length > 1 && soeurs.map((p) => {
        const ici = p.href === page.href;
        return <Lien key={p.href} href={p.href} ref={ici ? actuelle : undefined} aria-current={ici ? "page" : undefined}>{p.nom}</Lien>;
      })}
    </nav>
  );
}

/** L'en-tête d'un visiteur : le logo, et les deux portes. */
export function EnTeteVisiteur() {
  const ref = useRef<HTMLElement>(null);
  usePosee(ref);
  return (
    <header ref={ref} className="tete" data-visiteur="" data-vt-nom="entete">
      <Lien href="/" className="logo" aria-label="CaptenTDB, accueil"><CaptenLogo /></Lien>
      <nav className="tete-fin ml-auto" aria-label="Le site">
        <Lien href="/cours" className="porte longue">Les leçons</Lien>
        <Lien href="/actifs" className="porte longue">Analyses du jour</Lien>
        <Lien href="/login" className="porte longue">Se connecter</Lien>
        <Lien href="/register" className="porte forte">Commencer</Lien>
      </nav>
    </header>
  );
}
