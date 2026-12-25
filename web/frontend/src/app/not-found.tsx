import type { Metadata } from "next";
import { Introuvable } from "@/components/app/Introuvable";

/** Rendu par le serveur : c'est lui qui écrit le titre de l'onglet, sans quoi il restait celui de l'accueil. */
export const metadata: Metadata = { title: "Page introuvable" };

export default function NotFound() {
  return <Introuvable />;
}
