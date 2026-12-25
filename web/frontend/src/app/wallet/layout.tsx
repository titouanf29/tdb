import type { Metadata } from "next";

export const metadata: Metadata = { title: "Compte d’entraînement" };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
