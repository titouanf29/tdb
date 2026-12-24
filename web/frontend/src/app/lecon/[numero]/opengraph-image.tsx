import { fiche } from "@/lib/cours/catalogue";
import { place } from "@/lib/cours/liens";
import { imagePartage } from "@/lib/partage";

/*
 * L'aperçu d'un lien vers une leçon (TikTok, WhatsApp, réseaux) : le titre de
 * LA leçon, son chapitre et sa durée, au lieu de la même image générique
 * pour les 37.
 */

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Une leçon de bourse gratuite sur CaptenTDB";

export default async function Image({ params }: { params: Promise<{ numero: string }> }) {
  const { numero } = await params;
  const f = fiche(Number(numero));
  const p = f ? place(f.numero) : null;

  return imagePartage({
    surtitre: p ? `${p.titreChapitre}, leçon ${p.rang} sur ${p.total}` : undefined,
    titre: f?.titre ?? "Apprendre la bourse, sans risquer un euro",
    pied: `Leçon gratuite, sans compte${f?.duree ? `, ${f.duree}` : ""}`,
  });
}
