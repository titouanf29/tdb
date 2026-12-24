import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** La visite sans compte : le même espace, avec un compte et des prix d'exemple. */
export const GET = () => facade({ titre: "Visiter CaptenTDB", adresse: "/visite", espace: true });
