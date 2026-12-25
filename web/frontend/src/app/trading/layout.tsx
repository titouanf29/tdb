import type { Metadata } from "next";

export const metadata: Metadata = { title: "Ordre avancé" };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
