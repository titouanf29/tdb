import { analyseActif } from "@/lib/actifs-serveur";
import { imagePartage } from "@/lib/partage";

/*
 * L'aperçu d'un lien vers une page d'actif : le nom de l'actif et l'annonce
 * de l'analyse du jour. Pas de cours ni de verdict dans l'image : un aperçu
 * reste en cache chez les réseaux bien après que le marché a bougé.
 */

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "L’analyse du jour sur CaptenTDB";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await analyseActif(slug);
  const connu = a && a !== "indisponible";

  return imagePartage({
    surtitre: connu ? a.categorie : "Analyses du jour",
    titre: connu ? a.name : "Les marchés",
    sousTitre: "L’analyse du jour, expliquée simplement",
    pied: "Gratuit, sans compte",
  });
}
