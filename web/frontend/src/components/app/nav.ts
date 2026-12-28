/**
 * La carte du site : les cinq onglets de la façade, et les pages React rangées sous chacun.
 *
 * Les onglets mènent aux écrans de l'espace (src/facade). Une page React dit à quel onglet elle appartient : l'en-tête
 * l'allume, la rangée du dessous montre ses voisines, le pied les liste toutes.
 */
export type Onglet = "accueil" | "marches" | "nord" | "apprendre" | "jouer" | "moi";

export const ONGLETS: { id: Onglet; nom: string; href: string }[] = [
  { id: "accueil", nom: "Accueil", href: "/espace" },
  { id: "marches", nom: "Marchés", href: "/espace/marches" },
  { id: "nord", nom: "Nord", href: "/espace/nord" },
  { id: "apprendre", nom: "Apprendre", href: "/espace/apprendre" },
  { id: "jouer", nom: "S’entraîner", href: "/espace/jouer" },
];

export interface Page {
  href: string;
  nom: string;
  onglet: Onglet;
  /** Montrée aux débutants aussi. Sans ce mot, la page demande d'avoir les bases (niveau 1 ou 2). */
  tous?: boolean;
  /** Une page qu'on ouvre depuis une autre : elle a sa place, mais pas de lien dans les listes. */
  discrete?: boolean;
}

export const PAGES: Page[] = [
  { href: "/wallet", nom: "Compte d’entraînement", onglet: "accueil" },
  { href: "/trading?from=menu", nom: "Ordre avancé", onglet: "accueil" },
  { href: "/journal", nom: "Journal", onglet: "accueil" },
  { href: "/portfolio", nom: "Placements hors du site", onglet: "accueil" },
  { href: "/semaine", nom: "La semaine", onglet: "accueil", discrete: true },
  { href: "/analysis", nom: "Analyse complète", onglet: "marches" },
  { href: "/scanner", nom: "Scanner à critères", onglet: "marches" },
  { href: "/macro", nom: "Agenda", onglet: "marches" },
  { href: "/nimbo", nom: "Le bilan de Nord", onglet: "marches" },
  { href: "/actifs", nom: "Analyses du jour", onglet: "marches" },
  { href: "/actif", nom: "Analyse du jour", onglet: "marches", discrete: true },
  { href: "/cours", nom: "Toutes les leçons", onglet: "apprendre", tous: true },
  { href: "/learn/glossaire", nom: "Glossaire", onglet: "apprendre", tous: true },
  { href: "/learn/missions", nom: "Missions", onglet: "apprendre", tous: true },
  { href: "/lecon", nom: "Leçon", onglet: "apprendre", tous: true, discrete: true },
  { href: "/learn", nom: "Parcours", onglet: "apprendre", tous: true, discrete: true },
  { href: "/settings", nom: "Réglages", onglet: "moi", tous: true },
  { href: "/community", nom: "Communauté", onglet: "moi" },
  { href: "/espace/equipe", nom: "Écrire à l’équipe", onglet: "moi", tous: true },
  { href: "/premium", nom: "Premium", onglet: "moi" },
];

const chemin = (href: string) => href.split("?")[0];
const dessous = (p: string, base: string) => p === base || p.startsWith(`${base}/`);

/** La page de la carte où l'on se trouve : la plus précise gagne (/learn/missions avant /learn). */
export function pageCourante(pathname: string | null): Page | undefined {
  if (!pathname) return undefined;
  return PAGES.filter((p) => dessous(pathname, chemin(p.href))).sort((a, b) => b.href.length - a.href.length)[0];
}

/** Les pages à lister, selon le niveau (0 : débutant). */
export const pagesPour = (niveau: number, onglet?: Onglet) =>
  PAGES.filter((p) => !p.discrete && (niveau > 0 || p.tous) && (!onglet || p.onglet === onglet));

/** Servi par la façade (src/app/**\/route.ts), pas par React. */
export const estFacade = (href: string) => {
  const p = href.split(/[?#]/)[0];
  return p === "/" || ["/espace", "/visite", "/login", "/register"].some((b) => dessous(p, b));
};
