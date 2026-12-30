"use client";

import { useCallback, useEffect, useState } from "react";
import { communityAPI, type Signalement } from "@/lib/api";
import { Button, Panel, Text } from "@/components/design-system";
import { tenir } from "@/lib/typo";
import { Confirmer } from "./Confirmer";
import { Fait } from "./Fait";
import { pluriel } from "./outils";

/**
 * Les messages signalés dans la Communauté : on garde, ou on supprime. Au troisième signalement, un message se cache
 * tout seul en attendant ; le garder le fait réapparaître. « Masquer » n'est plus proposé : pour les gens, un message
 * masqué et un message supprimé disparaissent de la même façon, et le choix entre les deux n'apprenait rien. Un message
 * que son auteur a supprimé depuis ne revient pas : il reste à classer le signalement.
 */
export function Moderation() {
  const [liste, setListe] = useState<Signalement[] | null>(null);
  const [aSupprimer, setASupprimer] = useState<Signalement | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [illisible, setIllisible] = useState(false);
  const [erreur, setErreur] = useState("");
  const [fait, setFait] = useState("");

  const charger = useCallback(() => {
    communityAPI.signalements().then((d) => { setListe(d.signalements || []); setIllisible(false); }).catch(() => setIllisible(true));
  }, []);
  useEffect(() => { charger(); }, [charger]);

  const trancher = async (s: Signalement, action: "garder" | "supprimer") => {
    setOccupe(true); setErreur(""); setFait("");
    try {
      await communityAPI.trancher(s.message_id, action);
      setListe((l) => (l || []).filter((x) => x.message_id !== s.message_id));
      setASupprimer(null);
      if (action === "supprimer") setFait("C’est fait\u00a0: le message est supprimé.");
      else if (s.supprime) setFait("C’est fait\u00a0: le signalement est classé.");
      else setFait(s.masque ? "C’est fait\u00a0: le message est de nouveau visible." : "C’est fait\u00a0: le message reste visible.");
    } catch { setErreur("Cela n’a pas marché, rien n’a changé. Réessayez dans un instant."); }
    finally { setOccupe(false); }
  };

  return (
    <Panel title="Messages signalés" hint="Dans la Communauté. Au troisième signalement, un message se cache tout seul en attendant votre choix.">
      <Fait className="mb-3">{fait}</Fait>
      {illisible && <Text size="small" tone="ink" className="mb-3">La liste n’a pas pu être lue. Réessayez dans un instant.</Text>}
      {erreur && !aSupprimer && <div role="alert"><Text size="small" tone="ink" className="mb-3">{erreur}</Text></div>}
      {liste === null ? !illisible && <Text size="small">Chargement…</Text>
        : liste.length === 0 ? <Text size="small">Aucun message signalé en ce moment.</Text> : (
        <ul className="cap-lignes">
          {liste.map((s) => (
            <li key={s.message_id} className="py-4 first:pt-0 last:pb-0">
              <p className="break-words text-[1rem]" style={{ color: "var(--cap-ink-2)" }}>
                <strong className="font-semibold" style={{ color: "var(--cap-ink)" }}>{s.username || s.email || "Un compte supprimé"}</strong>
                {s.username && s.email ? ` (${s.email})` : ""}
              </p>
              <blockquote className="mt-2 whitespace-pre-wrap break-words rounded-[18px] px-4 py-3 text-[1rem] leading-[1.5]"
                style={{ color: "var(--cap-ink)", backgroundColor: "var(--ivoire)" }}>{tenir(s.content)}</blockquote>
              <Text size="small" className="mt-2">
                {`Signalé par ${pluriel(s.nb, "personne")}. ${s.supprime ? "Son auteur l’a supprimé depuis." : s.masque ? "Caché en attendant votre choix." : "Encore visible."}`}
                {s.motifs.length > 0 && ` ${s.motifs.length > 1 ? "Raisons données" : "Raison donnée"} : ${s.motifs.join(", ")}.`}
              </Text>
              <div className="mt-3 flex flex-wrap gap-2.5">
                <Button variant="secondary" onClick={() => trancher(s, "garder")} disabled={occupe}>{s.supprime ? "Classer" : "Le garder"}</Button>
                {!s.supprime && <Button variant="secondary" onClick={() => { setErreur(""); setFait(""); setASupprimer(s); }} disabled={occupe}>Le supprimer</Button>}
                {s.username && <Button variant="secondary" href={`/admin?section=users&compte=${s.user_id}`}>Voir sa fiche</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}

      <Confirmer question={aSupprimer ? "Supprimer ce message\u00a0?" : null} oui="Supprimer le message" occupe={occupe} erreur={erreur}
        onOui={() => aSupprimer && trancher(aSupprimer, "supprimer")} onNon={() => { setASupprimer(null); setErreur(""); }}>
        <p className="whitespace-pre-wrap break-words">«&nbsp;{tenir(aSupprimer?.content ?? "")}&nbsp;»</p>
        <p>Il disparaît de la Communauté pour tout le monde. On ne peut pas revenir en arrière.</p>
      </Confirmer>
    </Panel>
  );
}
