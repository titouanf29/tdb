import { facade } from "@/facade/serveur";

export const dynamic = "force-dynamic";

/** La page de présentation. */
export const GET = () => facade({ indexer: true });
