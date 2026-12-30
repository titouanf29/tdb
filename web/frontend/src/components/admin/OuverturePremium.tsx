"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Copy, Loader2, RefreshCw, X } from "lucide-react";
import { legalAPI, type OuverturePremium as Etat } from "@/lib/api";
import { Panel, Text } from "@/components/design-system";
import { typo } from "@/lib/typo";

/**
 * L'ouverture du Premium : ce qui manque avant de pouvoir encaisser.
 *
 * Le serveur n'ouvre la vente que quand chaque ligne est cochée (backend
 * api/legal.py). Cet écran dit laquelle manque et quelle variable poser —
 * le jour de l'immatriculation, on suit la liste de haut en bas, et la
 * vente s'ouvre d'elle-même quand la dernière passe au vert.
 *
 * Le guide complet, avec la configuration Stripe pas à pas, est dans
 * web/docs/ouvrir-le-premium.md.
 */
export function OuverturePremium() {
  const [etat, setEtat] = useState<Etat | null>(null);
  const [charge, setCharge] = useState(false);
  const [copie, setCopie] = useState(false);

  const lire = useCallback(async () => {
    setCharge(true);
    try { setEtat(await legalAPI.ouverture()); } catch { setEtat(null); } finally { setCharge(false); }
  }, []);
  useEffect(() => { lire(); }, [lire]);

  const faits = etat?.liste.filter((i) => i.ok).length ?? 0;
  const total = etat?.liste.length ?? 0;

  return (
    <Panel
      title="Ouverture du Premium"
      hint={
        !etat ? "Lecture de l’état…"
          : etat.ouverte ? "Ouvert\u00a0: la vente est active, au public."
            : etat.mode_test ? "Mode test Stripe\u00a0: seuls les administrateurs peuvent essayer le paiement (page Premium)."
              : "Fermé\u00a0: tous les comptes ont gratuitement les limites du Premium. La vente s’ouvre quand toute la liste est verte."
      }
      aside={
        <button type="button" onClick={lire} disabled={charge}
          className="flex min-h-[44px] items-center gap-1.5 rounded-full px-2.5 hover:bg-[color:var(--cap-surface-2)] disabled:opacity-60">
          <RefreshCw className={`h-5 w-5 ${charge ? "animate-spin" : ""}`} style={{ color: "var(--cap-ink-3)" }} />
          <Text size="caption" as="span">Relire</Text>
        </button>
      }
    >
      {!etat ? (
        <div className="flex items-center gap-2">
          <Loader2 className="h-5 w-5 animate-spin" style={{ color: "var(--cap-ink-3)" }} />
          <Text size="caption" as="span">Lecture…</Text>
        </div>
      ) : (
        <>
          <div aria-hidden className="mb-4 h-[4px] overflow-hidden rounded-full" style={{ backgroundColor: "var(--cap-line)" }}>
            <div className="h-full rounded-full" style={{ width: `${total ? (faits / total) * 100 : 0}%`,
              backgroundColor: etat.ouverte ? "var(--cap-up)" : "var(--cap-ocean)" }} />
          </div>
          <ul className="cap-lignes">
            {etat.liste.map((i) => (
              <li key={i.cle} className="flex items-start gap-3 py-2.5">
                {i.ok
                  ? <Check className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--cap-up)" }} aria-label="fait" />
                  : <X className="mt-0.5 h-5 w-5 shrink-0" style={{ color: "var(--cap-down)" }} aria-label="à faire" />}
                <div className="min-w-0">
                  <span className="text-[0.9375rem] font-medium" style={{ color: i.ok ? "var(--cap-ink-3)" : "var(--cap-ink)" }}>{typo(i.libelle)}</span>
                  {!i.ok && <Text size="caption" className="mt-0.5">{typo(i.comment)}</Text>}
                </div>
              </li>
            ))}
          </ul>

          {etat.stripe && (
            <Text size="caption" className="mt-3">
              {etat.stripe.joignable
                ? `Stripe répond\u00a0: prix ${((etat.stripe.montant_centimes ?? 0) / 100).toLocaleString("fr-FR")} ${(etat.stripe.devise ?? "").toUpperCase()} par ${etat.stripe.intervalle === "month" ? "mois" : etat.stripe.intervalle}${etat.stripe.actif ? "" : " (inactif)"}.`
                : `Stripe ne répond pas\u00a0: ${etat.stripe.erreur}`}
            </Text>
          )}

          <div className="mt-4 rounded-[18px] p-3.5" style={{ backgroundColor: "var(--cap-surface-2)" }}>
            <Text size="caption" as="p">Webhook à déclarer dans Stripe (Développeurs → Webhooks)&nbsp;:</Text>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate text-[0.9375rem]" style={{ color: "var(--cap-ink)" }}>{etat.webhook_url}</code>
              <button type="button" aria-label="Copier l’adresse du webhook"
                onClick={() => { navigator.clipboard?.writeText(etat.webhook_url); setCopie(true); setTimeout(() => setCopie(false), 1500); }}
                className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-[color:var(--cap-surface-2)]">
                {copie ? <Check className="h-5 w-5" style={{ color: "var(--cap-up)" }} /> : <Copy className="h-5 w-5" style={{ color: "var(--cap-ink-3)" }} />}
              </button>
            </div>
            <Text size="caption" className="mt-1.5">Événements&nbsp;: {etat.evenements_webhook.join(", ")}.</Text>
          </div>
        </>
      )}
    </Panel>
  );
}
