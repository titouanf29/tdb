import type { MetadataRoute } from "next";

/**
 * L'application installable : ce qu'un téléphone affiche quand on ajoute
 * CaptenTDB à l'écran d'accueil : le nom, le logo sur fond pétrole, et
 * l'ouverture directement dans l'espace, sans barre de navigateur.
 *
 * `id` garde l'ancienne adresse d'ouverture : c'est elle qui dit au téléphone
 * qu'il s'agit de la même application, déjà installée.
 *
 * L'icône « maskable » a une marge plus large : Android la découpe en cercle
 * ou en goutte, et le C ne doit pas y perdre son aiguille.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/dashboard",
    name: "CaptenTDB · apprendre le trading",
    short_name: "CaptenTDB",
    description: "Apprendre le trading sans risquer un euro, avec Nord.",
    lang: "fr",
    start_url: "/espace",
    scope: "/",
    display: "standalone",
    background_color: "#F5F2EA",
    theme_color: "#06282C",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
