import { cn } from "@/lib/utils";
import { Nord, type NordHumeur } from "@/components/design-system/Nord";

/**
 * Le haut d'une page, posé sur la couleur du compte : son titre, une phrase, ce qu'on y fait. La feuille d'ivoire
 * commence juste dessous. À placer en premier dans la page ; il prend toute la largeur tout seul.
 *
 * `nord` : une humeur, et Nord se tient à droite, les pieds sur la feuille (sur ordinateur).
 */
export function Bande({ fil, titre, sous, nord, children, className }: {
  /** Au-dessus du titre : d'où l'on vient (« Les analyses du jour, Indices »). */
  fil?: React.ReactNode;
  titre: React.ReactNode;
  sous?: React.ReactNode;
  nord?: NordHumeur;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <header className={cn("bande", nord && "bande-deux", className)}>
      <div className="min-w-0">
        {fil && <div className="fil">{fil}</div>}
        <h1>{titre}</h1>
        {sous && <p className="sous">{sous}</p>}
        {children}
      </div>
      {nord && <Nord humeur={nord} taille={210} className="bande-nord" />}
    </header>
  );
}
