"use client";

import { useEffect, useState } from "react";
import { strategiesAPI, type SignalStrategie } from "@/lib/api";
import { Button, Lien, Nord, Panel, Text } from "@/components/design-system";

/**
 * La stratégie de l'utilisateur, appliquée à l'actif qu'il regarde.
 *
 * Nord dit, condition par condition, ce qui est réuni aujourd'hui. Si tout
 * l'est, il propose l'ordre fictif avec le stop et l'objectif de LA
 * stratégie (pas les siens), et il dit s'il est d'accord. Sans stratégie
 * active, une ligne invite à en composer une.
 */
export function MaStrategie({ symbol, assetPrice, nimboPropose, nimboSens, brut = false }: {
  symbol: string;
  /** « Je trade déjà » : sans stratégie surveillée, rien. */
  brut?: boolean;
  assetPrice: (v: number) => string;
  /** Ce que Nord propose de son côté sur cet actif, pour dire s'ils sont d'accord. */
  nimboPropose: boolean;
  nimboSens: "long" | "short" | null;
}) {
  const [d, setD] = useState<SignalStrategie | null>(null);
  useEffect(() => {
    let vivant = true;
    setD(null);
    strategiesAPI.signal(symbol).then((r) => { if (vivant) setD(r); }).catch(() => { if (vivant) setD({ strategie: null }); });
    return () => { vivant = false; };
  }, [symbol]);

  if (!d) return null;
  if (!d.strategie) {
    if (brut) return null;
    return (
      <Text size="small">
        {d.autres
          ? <>Aucune de vos stratégies n’est surveillée. <Lien href="/espace/regles" className="cap-lien">En surveiller une</Lien>&nbsp;: cette page dira si ses conditions sont réunies.</>
          : <>Vous avez vos propres règles&nbsp;? <Lien href="/espace/regles" className="cap-lien">Composez votre stratégie</Lien>&nbsp;: cette page dira si elle se déclenche sur chaque actif.</>}
      </Text>
    );
  }
  const s = d.signal;
  const st = d.strategie;
  if (!s?.possible) {
    return (
      <Panel title={`Votre stratégie «\u00a0${st.nom}\u00a0»`}>
        <Text size="small">{s?.raison ?? "Impossible de l’appliquer à cet actif."}</Text>
      </Panel>
    );
  }
  const plan = s.plan;
  const sens = plan?.direction === "SHORT" ? "short" : "long";
  const accord = s.reunies && nimboPropose && nimboSens === sens;
  const href = plan
    ? `/trading?symbol=${encodeURIComponent(symbol)}&direction=${plan.direction}&sl=${plan.stop}&tp=${plan.objectif}&from=strategie`
    : "/trading?from=analysis";
  const horsTest = st.testee_sur && st.testee_sur.length > 0 && !st.testee_sur.includes(symbol);

  return (
    <Panel
      title={`Votre stratégie «\u00a0${st.nom}\u00a0»`}
      hint={horsTest ? `Testée sur ${st.testee_sur!.join(", ")}\u00a0: sur cet actif, elle n’a pas encore été mise à l’épreuve.` : undefined}
      action={{ label: "Modifier ma stratégie", href: "/espace/regles" }}
    >
      <div className="flex items-start gap-3">
        <Nord humeur={s.reunies ? "cap" : "reflechit"} taille={56} label="" className="nord-explique -my-1 flex-none" />
        <div className="min-w-0">
          <p className="text-[1.1875rem] font-extrabold leading-snug">
            {s.reunies
              ? `Vos conditions sont réunies, ${sens === "long" ? "à l’achat" : "à la vente"}.`
              : `Pas aujourd’hui\u00a0: il manque ${s.manquantes} condition${(s.manquantes ?? 0) > 1 ? "s" : ""}.`}
          </p>
          {s.reunies && (
            <Text size="small" className="mt-1">
              {accord
                ? "Les vérifications du moteur passent aussi, dans le même sens."
                : nimboPropose
                  ? "Les vérifications du moteur passent dans l’autre sens\u00a0: comparez les deux raisonnements."
                  : "Les vérifications du moteur ne passent pas toutes\u00a0: c’est votre règle qui parle, pas la sienne."}
            </Text>
          )}
        </div>
      </div>

      <ul className="mt-4 flex flex-col gap-2">
        {(s.conditions ?? []).map((c, i) => (
          <li key={i} className="flex items-start gap-2.5 text-[1rem]" style={{ color: c.ok ? "var(--cap-ink)" : "var(--cap-ink-3)" }}>
            <span aria-hidden className="mt-[0.15rem] flex h-5 w-5 flex-none items-center justify-center rounded-full text-[0.9375rem] font-bold"
              style={{ backgroundColor: c.ok ? "var(--cap-up)" : "var(--cap-surface-2)", color: c.ok ? "#fff" : "var(--cap-ink-3)" }}>
              {c.ok ? "✓" : "·"}
            </span>
            <span>
              {c.texte.charAt(0).toUpperCase() + c.texte.slice(1)}
              {c.valeur != null ? ` (aujourd’hui\u00a0: ${c.valeur})` : ""}
              <span className="sr-only">{c.ok ? "\u00a0: réunie" : "\u00a0: pas réunie"}</span>
            </span>
          </li>
        ))}
      </ul>

      {s.reunies && plan && (
        <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3">
          <Text size="small" tone="ink">
            Selon vos règles&nbsp;: stop à {assetPrice(plan.stop)}, objectif à {assetPrice(plan.objectif)}, vous risquez 1 pour viser{" "}
            {plan.rr.toLocaleString("fr-FR")}.
          </Text>
          <Button href={href} size="md">Préparer cet ordre</Button>
        </div>
      )}
    </Panel>
  );
}
