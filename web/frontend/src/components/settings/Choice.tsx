"use client";

import { Check } from "lucide-react";
import { Text } from "@/components/design-system";

/**
 * Un réglage, et ce qu'il change.
 *
 * L'ancien écran proposait « Modéré », « Agressif », « Très agressif » sans
 * dire ce que le mot déclenchait. Un réglage dont on ne voit pas l'effet n'est
 * pas un réglage, c'est un pari : l'utilisateur clique, ne constate rien, et
 * ne revient plus. Chaque option porte donc une ligne qui décrit une
 * conséquence réelle, et ces lignes sont tenues d'être vraies — quand le code
 * ne fait rien de la valeur, l'option n'a pas sa place ici.
 */

export interface Option<T extends string> {
  value: T;
  label: string;
  /** Ce que ce choix change, concrètement. */
  detail: string;
}

export function Choice<T extends string>({
  options,
  value,
  onChange,
  disabled,
  name,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  disabled?: boolean;
  /** Pour le groupe radio — l'accessibilité, pas la décoration. */
  name: string;
}) {
  return (
    <div role="radiogroup" aria-label={name} className="-mx-2 space-y-1.5">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className="cap-choix"
          >
            <span aria-hidden className="cap-rond">{active && <Check className="h-4 w-4" strokeWidth={3.5} />}</span>
            <span className="min-w-0">
              <span className="nom">{o.label}</span>
              <span className="suite">{o.detail}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

/**
 * Un interrupteur, avec son explication à gauche.
 *
 * Le libellé dit ce qui se passe quand c'est actif, jamais « activer ceci » :
 * un interrupteur intitulé « Notifications » ne dit pas si l'état courant est
 * l'envoi ou le silence.
 */
export function Toggle({
  label,
  detail,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  detail: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-start justify-between gap-5 py-1">
      <div className="min-w-0">
        <span className="block font-bold">
          {label}
        </span>
        <Text size="small" className="mt-1">{detail}</Text>
      </div>
      <button
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className="cap-interrupteur"
      />
    </div>
  );
}
