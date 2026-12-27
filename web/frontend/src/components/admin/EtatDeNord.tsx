"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { adminAPI, type AdminAIHealth } from "@/lib/api";
import { Button, Panel, Text } from "@/components/design-system";
import { Confier } from "./Confier";
import { Repli } from "./Repli";
import { panneDeNord } from "./outils";

/** Le message à transmettre : ce qui manque, avec les mots que la personne du serveur attend. */
const aTransmettre = (ia: AdminAIHealth) =>
  `Bonjour, sur CaptenTDB, Nord ne répond plus aux questions libres.\n${ia.providers.map((p) => `${p.provider} : ${p.detail}`).join("\n")}`;

/**
 * Nord répond-il ? Sa panne ne se voit nulle part ailleurs : il dit poliment qu'il ne sait pas, et rien ne remonte.
 * Le serveur pose une vraie question à chaque fournisseur ; les noms de clés et les codes d'erreur restent repliés.
 */
export function EtatDeNord() {
  const [ia, setIa] = useState<AdminAIHealth | null>(null);
  const [etat, setEtat] = useState<"essai" | "pret" | "rate">("essai");

  const essayer = useCallback(async () => {
    setEtat("essai");
    try { setIa(await adminAPI.getAIHealth()); setEtat("pret"); }
    catch { setEtat("rate"); }
  }, []);
  useEffect(() => { essayer(); }, [essayer]);

  const Icone = ia?.ok ? Check : AlertTriangle;
  return (
    <Panel title="Nord et les questions libres">
      <div aria-live="polite">
        {etat === "essai" ? <Text size="small">On lui pose une question d’essai…</Text>
          : etat === "rate" || !ia ? <Text size="small" tone="ink">L’essai n’a pas pu se faire. Cela ne veut pas dire que Nord est en panne.</Text>
          : (
            <div className="flex items-start gap-3">
              <Icone aria-hidden className="mt-0.5 h-5 w-5 shrink-0" style={{ color: ia.ok ? "var(--cap-up)" : "var(--cap-amber-ink)" }} />
              <div className="min-w-0">
                <Text tone="ink" className="font-semibold">{ia.ok ? "Nord répond." : "Nord ne répond pas."}</Text>
                {!ia.ok && (
                  <>
                    <Text size="small" tone="ink" className="mt-1">{panneDeNord(ia)}</Text>
                    <Text size="small" className="mt-2 max-w-[42rem]">
                      En attendant, il répond encore sur les mots, les prix et les lignes de chacun. Le commentaire des analyses et la
                      préparation de la semaine attendent aussi.
                    </Text>
                  </>
                )}
              </div>
            </div>
          )}
      </div>
      {etat === "pret" && ia && !ia.ok && <Confier message={aTransmettre(ia)} />}
      {etat === "rate" && <Button variant="secondary" className="mt-4" onClick={essayer}>Réessayer</Button>}
      {etat === "pret" && ia && (
        <Repli titre="Le détail technique" className="mt-4">
          <ul className="cap-lignes mt-1">
            {ia.providers.map((p) => (
              <li key={p.provider} className="py-3 first:pt-0">
                <p className="text-[1rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{p.provider}{p.provider === ia.serving ? ", en service" : ""}</p>
                <Text size="caption" className="mt-0.5 break-words">{p.detail}{p.model ? ` (${p.model})` : ""}</Text>
              </li>
            ))}
          </ul>
          <Button variant="secondary" className="mt-3" onClick={essayer}>Refaire l’essai</Button>
        </Repli>
      )}
    </Panel>
  );
}
