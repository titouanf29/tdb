import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** La connexion, avec Nord. « ?suite= » dit où aller ensuite. */
export const GET = () => facade({ titre: "Se connecter, CaptenTDB", adresse: "/login", espace: true });
