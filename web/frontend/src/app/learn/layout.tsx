import type { Metadata } from "next";

export const metadata: Metadata = { title: { default: "Leçon · CaptenTDB", template: "%s · CaptenTDB" } };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
