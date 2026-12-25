"use client";

import { Panne } from "@/components/app/Panne";

export default function Erreur({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <Panne erreur={error} reessayer={reset} />;
}
