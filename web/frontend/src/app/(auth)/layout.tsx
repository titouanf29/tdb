import type { Metadata } from "next";

export const metadata: Metadata = { title: "Votre compte", robots: { index: false } };

export default function PorteLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
