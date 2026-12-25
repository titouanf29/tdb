import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** La visite sans compte : le même espace, avec un compte et des prix d'exemple. */
export const GET = async (_: Request, { params }: { params: Promise<{ chemin?: string[] }> }) => facade({ titre: "Visiter CaptenTDB", adresse: "/visite", espace: true, ecran: (await params).chemin?.[0] });
