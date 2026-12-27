"use client";

import { useState } from "react";
import { Button, Text } from "@/components/design-system";

/** Le message tout prêt pour la personne qui gère le serveur : le propriétaire n'a pas à recopier ce qu'il ne lit pas. */
export function Confier({ message }: Readonly<{ message: string }>) {
  const [etat, setEtat] = useState<"" | "copie" | "rate">("");
  const copier = async () => {
    try { await navigator.clipboard.writeText(message); setEtat("copie"); }
    catch { setEtat("rate"); }
  };
  return (
    <div className="mt-4">
      <Button variant="secondary" onClick={copier}>Copier le message à lui envoyer</Button>
      <div role="status">
        {etat === "copie" && <Text size="small" className="mt-2">{"Copié. Il ne reste qu’à le coller dans un e\u2060-\u2060mail ou un SMS."}</Text>}
        {etat === "rate" && <><Text size="small" className="mt-2">La copie n’a pas marché ici. Voici le message&nbsp;:</Text><Text size="small" tone="ink" className="mt-1 whitespace-pre-line break-words">{message}</Text></>}
      </div>
    </div>
  );
}
