import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** Mon espace, une fois connecté : /espace, /espace/marches, /espace/actif/or… Sans session, la page mène à la connexion. */
export const GET = () => facade({ titre: "Mon espace, CaptenTDB", adresse: "/espace", espace: true });
