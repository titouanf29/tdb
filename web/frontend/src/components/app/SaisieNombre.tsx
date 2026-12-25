"use client";

import { useEffect, useRef, useState } from "react";
import { TextInput } from "@/components/design-system";

/**
 * Un champ numérique qui garde ce qu'on tape.
 *
 * Relié directement au nombre, le champ se réécrivait à chaque touche :
 * « 10, » redevenait « 10 » et la virgule disparaissait, si bien qu'on ne
 * pouvait pas saisir 10,02. Le texte vit donc à part ; le nombre suit dès
 * qu'il est lisible, et le champ n'est remis au propre qu'en le quittant.
 */
export function SaisieNombre({
  id,
  value,
  onChange,
  onCommit,
  decimales,
  negatif = false,
}: {
  id: string;
  /** null = champ vide (un stop pas encore saisi). */
  value: number | null;
  onChange: (n: number | null) => void;
  /** Appelé en quittant le champ ; rend la valeur retenue (bornée). */
  onCommit?: (n: number) => number;
  decimales: number;
  /** Accepter « −93,50 » : un résultat peut être une perte. */
  negatif?: boolean;
}) {
  const ecrire = (n: number | null) =>
    n == null ? "" : n.toLocaleString("fr-FR", { maximumFractionDigits: decimales, useGrouping: false });
  const [texte, setTexte] = useState(() => ecrire(value));
  const enSaisie = useRef(false);

  useEffect(() => {
    if (!enSaisie.current) setTexte(ecrire(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, decimales]);

  const lire = (t: string) => {
    const n = Number(t.replace(/\s/g, "").replace("−", "-").replace(",", "."));
    return t.trim() !== "" && Number.isFinite(n) && (negatif || n >= 0) ? n : null;
  };

  return (
    <div
      onFocus={() => { enSaisie.current = true; }}
      onBlur={() => {
        enSaisie.current = false;
        const n = lire(texte) ?? value;
        const retenu = onCommit && n != null ? onCommit(n) : n;
        setTexte(ecrire(retenu));
      }}
    >
      <TextInput
        id={id}
        value={texte}
        onChange={(t) => {
          // Chiffres, une virgule ou un point : le reste est ignoré.
          if (!(negatif ? /^[-−]?[\d\s]*[.,]?\d*$/ : /^[\d\s]*[.,]?\d*$/).test(t)) return;
          setTexte(t);
          const n = lire(t);
          if (n != null) onChange(n);
          else if (t.trim() === "") onChange(null);
        }}
      />
    </div>
  );
}
