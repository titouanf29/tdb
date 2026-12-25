"use client";

import { useCallback, useEffect, useState } from "react";
import { adminAPI, type AdminAuditEntry } from "@/lib/api";
import { Lien } from "@/components/app/Lien";
import { Button, Panel, Text } from "@/components/design-system";
import { typo } from "@/lib/typo";
import { quand } from "./outils";

const DABORD = 8, DE_PLUS = 20, PAR_PAGE = 200;

/** Qui a fait quoi, et à qui. Les phrases et les noms viennent du serveur (backend/api/services/journal_admin.py). */
export function Journal() {
  const [lignes, setLignes] = useState<AdminAuditEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [vues, setVues] = useState(DABORD);
  const [rate, setRate] = useState(false);

  const lire = useCallback(async (n: number) => {
    try {
      const d = await adminAPI.getAuditLog(n, PAR_PAGE);
      setLignes((l) => (n === 1 ? d.logs : [...(l ?? []), ...d.logs]));
      setTotal(d.total); setPage(n); setRate(false);
    } catch { setRate(true); }
  }, []);
  useEffect(() => { lire(1); }, [lire]);

  const ailleurs = page * PAR_PAGE < total;
  const plus = () => {
    if (vues + DE_PLUS > (lignes?.length ?? 0) && ailleurs) lire(page + 1);
    setVues((v) => v + DE_PLUS);
  };
  // Une seule personne à l'administration : répéter son nom à chaque ligne n'apprend rien.
  const equipe = new Set(lignes?.map((l) => l.admin_id)).size > 1;

  return (
    <Panel title="Journal des actions" hint="Ce qui a été fait dans l’administration, du plus récent au plus ancien.">
      {lignes?.length ? (
        <ul className="cap-lignes">
          {lignes.slice(0, vues).map((l) => (
            <li key={l.id} className="py-3.5 text-[1rem] leading-[1.45] first:pt-0 last:pb-0" style={{ color: "var(--cap-ink)" }}>
              {l.personne?.nom && (
                <p className="break-words">
                  <Lien href={`/admin?section=users&compte=${l.personne.id}`} className="cap-lien py-1">{l.personne.nom}</Lien>
                  {l.personne.email !== l.personne.nom && <span style={{ color: "var(--cap-ink-2)" }}> ({l.personne.email})</span>}
                </p>
              )}
              {l.personne && !l.personne.nom && l.action !== "delete_user" && <p>Quelqu’un dont le compte a été supprimé depuis</p>}
              <p className="break-words">{typo(l.phrase)}</p>
              <Text size="caption" className="mt-0.5">{quand(l.created_at)}{equipe ? `, par ${l.admin_nom || l.admin_email || "un ancien de l’équipe"}` : ""}</Text>
            </li>
          ))}
        </ul>
      ) : !rate && <Text size="small">{lignes ? "Rien pour l’instant." : "Chargement…"}</Text>}
      {rate && <Text size="small" tone="ink">Le journal n’a pas pu être lu. Réessayez dans un instant.</Text>}
      {lignes && (vues < lignes.length || ailleurs) && <Button variant="secondary" className="mt-4" onClick={plus}>Voir les plus anciennes</Button>}
    </Panel>
  );
}
