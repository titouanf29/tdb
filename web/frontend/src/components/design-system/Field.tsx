"use client";

import { useId, useState } from "react";
import { Check, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Form controls.
 *
 * Inputs are the one place where a border earns its keep: a field has to look
 * like somewhere you can type before you have typed in it. So they carry a
 * hairline, a surface a shade off the page, and a focus ring in ocean — and
 * nothing else. No floating labels, no icons inside the box.
 *
 * Errors attach to the field rather than piling up at the top of the form, and
 * are wired with aria-describedby so a screen reader reads the message with
 * the input instead of separately.
 */

export function Field({
  label,
  hint,
  error,
  children,
  htmlFor,
  className,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  htmlFor?: string;
  className?: string;
}) {
  return (
    <div data-champ className={cn("w-full", className)}>
      <label
        htmlFor={htmlFor}
        className="mb-1.5 block text-[1rem] font-semibold"
      >
        {label}
      </label>
      {children}
      {error ? (
        <p className="mt-1.5 text-[0.9375rem] font-semibold" style={{ color: "var(--cap-down)" }}>
          {error}
        </p>
      ) : hint ? (
        <p className="mt-1.5 text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextInput({
  id,
  type = "text",
  value,
  onChange,
  placeholder,
  required,
  autoComplete,
  invalid,
  describedBy,
  className,
  onBlur,
  inputMode,
  max,
}: {
  id?: string;
  type?: "text" | "email" | "password" | "date";
  /** Le clavier du téléphone : « decimal » pour un prix, qui propose la virgule. */
  inputMode?: "text" | "decimal" | "numeric";
  /** Pour une date : la plus tardive acceptée (AAAA-MM-JJ). */
  max?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  autoComplete?: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
  /** Quand on quitte le champ (pour n'y signaler un problème qu'à ce moment). */
  onBlur?: () => void;
}) {
  const [reveal, setReveal] = useState(false);
  const isPassword = type === "password";

  return (
    <div className="relative">
      <input
        id={id}
        type={isPassword && reveal ? "text" : type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        autoComplete={autoComplete}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        inputMode={inputMode}
        max={max}
        className={cn("cap-champ", isPassword && "pr-14", className)}
        onBlur={onBlur}
      />
      {isPassword && (
        <button
          type="button"
          onClick={() => setReveal((v) => !v)}
          aria-label={reveal ? "Masquer le mot de passe" : "Afficher le mot de passe"}
          className="absolute right-1.5 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full"
        >
          {reveal ? <EyeOff aria-hidden className="h-5 w-5" /> : <Eye aria-hidden className="h-5 w-5" />}
        </button>
      )}
    </div>
  );
}

export function Checkbox({
  checked,
  onChange,
  children,
  className,
  id: idDonne,
  invalid = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  className?: string;
  /** Un identifiant stable, pour y amener le focus depuis un message d'erreur. */
  id?: string;
  /** La case manque : son contour passe au rouge, comme un champ en erreur. */
  invalid?: boolean;
}) {
  const idGenere = useId();
  const id = idDonne ?? idGenere;
  let contour = "var(--cap-ink-4)";
  if (checked) contour = "var(--encre)";
  else if (invalid) contour = "var(--cap-down)";
  return (
    <div className={cn("flex items-start gap-3", className)}>
      {/* The native input stays in the tree — visually hidden, not replaced —
          so keyboard, form validation and assistive tech all keep working. */}
      <span className="relative flex shrink-0">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={invalid || undefined}
          className="peer sr-only"
        />
        <label
          htmlFor={id}
          className="flex h-[26px] w-[26px] cursor-pointer items-center justify-center transition-colors duration-150 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-[color:var(--encre)]"
          style={{
            borderRadius: "9px",
            backgroundColor: checked ? "var(--encre)" : "var(--craie)",
            boxShadow: `inset 0 0 0 2px ${contour}`,
          }}
        >
          {checked && <Check className="h-4 w-4 text-[color:var(--ivoire)]" strokeWidth={3.5} />}
        </label>
      </span>
      <label htmlFor={id} className="cursor-pointer text-[1rem] leading-[1.5]" style={{ color: "var(--cap-ink-2)" }}>
        {children}
      </label>
    </div>
  );
}

/** Ce qui n'a pas marché, pour tout le formulaire et non pour un seul champ. */
export function FormError({ children }: { children: React.ReactNode }) {
  return <div role="alert" className="cap-erreur">{children}</div>;
}
