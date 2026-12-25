import type { Metadata } from "next";

export const metadata: Metadata = { title: "La semaine" };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
