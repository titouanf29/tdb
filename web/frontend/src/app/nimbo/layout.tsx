import type { Metadata } from "next";

export const metadata: Metadata = { title: "Le bilan de Nord" };

export default function Cadre({ children }: { children: React.ReactNode }) {
  return children;
}
