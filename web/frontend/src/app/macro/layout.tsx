import type { Metadata } from "next";

export const metadata: Metadata = { title: "Agenda des annonces" };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
