"use client";

import { useCallback, useEffect, useState } from "react";
import { communityAPI, type Signalement } from "@/lib/api";
import { Button, Panel, Text } from "@/components/design-system";
import { pluriel } from "./outils";

/**
 * Les messages signalés dans la Communauté. Au troisième signalement, un
 * message est masqué en attendant la décision ; ici on le garde (il
 * réapparaît), on le masque, ou on le supprime.
 */
export function Moderation() {
  const [liste, setListe] = useState<Signalement[] | null>(null);
  const [occupe, setOccupe] = useState<number | null>(null);
  const [erreur, setErreur] = useState("");

  const charger = useCallback(() => {
    communityAPI.signalements().then((d) => setListe(d.signalements || [])).catch(() => setErreur("La liste n’a pas pu être lue. Réessayez dans un instant."));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const trancher = async (s: Signalement, action: "garder" | "masquer" | "supprimer") => {
    setOccupe(s.message_id); setErreur("");
    try { await communityAPI.trancher(s.message_id, action); setListe((l) => (l || []).filter((x) => x.message_id !== s.message_id)); }
    catch { setErreur("Cela n’a pas marché, rien n’a changé. Réessayez dans un instant."); }
    finally { setOccupe(null); }
  };

  return (
    <Panel title="Messages signalés" hint="Dans la Communauté. Au troisième signalement, un message se cache tout seul en attendant votre choix.">
      {erreur && <Text size="small" tone="ink" className="mb-3">{erreur}</Text>}
      {liste === null ? !erreur && <Text size="small">Chargement…</Text>
        : liste.length === 0 ? <Text size="small">Aucun message signalé en ce moment.</Text> : (
        <ul className="cap-lignes">
          {liste.map((s) => (
            <li key={s.message_id} className="py-4">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                <span className="text-[0.9375rem] font-semibold" style={{ color: "var(--cap-ink)" }}>{s.username || "Compte supprimé"}</span>
                <span className="text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>{s.email}</span>
                <span className="text-[0.9375rem]" style={{ color: s.masque ? "var(--cap-down)" : "var(--cap-ink-2)" }}>
                  {pluriel(s.nb, "signalement")}{s.masque ? ", masqué en attendant" : ""}
                </span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-[1rem]" style={{ color: "var(--cap-ink)" }}>{s.content}</p>
              {s.motifs.length > 0 && (
                <p className="mt-1 text-[0.9375rem]" style={{ color: "var(--cap-ink-2)" }}>Motifs&nbsp;: {s.motifs.join(", ")}</p>
              )}
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="md" variant="secondary" onClick={() => trancher(s, "garder")} disabled={occupe === s.message_id}>Garder</Button>
                <Button size="md" variant="secondary" onClick={() => trancher(s, "masquer")} disabled={occupe === s.message_id}>Masquer</Button>
                <Button size="md" variant="quiet" onClick={() => trancher(s, "supprimer")} disabled={occupe === s.message_id}>Supprimer</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
