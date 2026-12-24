import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** L'inscription : quelques questions, avec Nord. */
export const GET = () => facade({ titre: "Créer mon compte, CaptenTDB", adresse: "/register", espace: true });
