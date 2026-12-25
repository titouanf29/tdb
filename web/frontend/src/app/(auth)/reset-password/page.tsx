"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Check, Circle } from "lucide-react";
import { passwordResetAPI } from "@/lib/api";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { Button, Field, FormError, TextInput, type NordHumeur } from "@/components/design-system";

/**
 * Le nouveau mot de passe, depuis le lien reçu par e-mail.
 *
 * Le lien est vérifié AVANT la saisie : découvrir qu'il a expiré après avoir
 * tapé deux fois un mot de passe est la frustration à éviter. La règle est
 * affichée pendant qu'on tape, point par point, plutôt que de refuser après
 * coup — la même règle que le serveur (8 caractères, une lettre, un chiffre).
 */
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <Reinitialiser />
    </Suspense>
  );
}

type Etat = "verification" | "invalide" | "saisie" | "fait";
const TITRES: Record<Etat, string> = { verification: "Un instant", invalide: "Ce lien ne marche plus.", saisie: "Choisissez un mot de passe.", fait: "C’est changé." };
const HUMEURS: Record<Etat, NordHumeur> = { verification: "reflechit", invalide: "surpris", saisie: "content", fait: "fete" };

function Reinitialiser() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [etat, setEtat] = useState<Etat>("verification");
  const [mdp, setMdp] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    if (!token) { setEtat("invalide"); return; }
    passwordResetAPI.check(token)
      .then((r) => setEtat(r.valid ? "saisie" : "invalide"))
      .catch(() => setEtat("invalide"));
  }, [token]);

  const regles = [
    { ok: mdp.length >= 8, texte: "8 caractères au moins" },
    { ok: /[A-Za-z]/.test(mdp), texte: "une lettre" },
    { ok: /\d/.test(mdp), texte: "un chiffre" },
  ];
  const conforme = regles.every((r) => r.ok);
  const identiques = mdp.length > 0 && mdp === confirmation;

  const valider = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    if (!conforme) { setErreur("Il manque encore quelque chose\u00a0: regardez la règle sous le champ."); return; }
    if (!identiques) { setErreur("Les deux mots de passe sont différents."); return; }
    setEnvoi(true);
    try {
      await passwordResetAPI.reset(token, mdp);
      setEtat("fait");
    } catch (err) {
      const m = err instanceof Error ? err.message : "";
      // Un lien devenu invalide entre la vérification et l'envoi (expiré,
      // ou utilisé depuis un autre onglet) : on bascule sur l'écran dédié.
      if (/plus valable/.test(m)) setEtat("invalide");
      else setErreur(m || "Le changement n’a pas pu être enregistré. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AuthScreen titre={TITRES[etat]} humeur={HUMEURS[etat]}>
      {etat === "verification" && <p className="mt-3 text-[1.0625rem]" role="status">Je vérifie le lien…</p>}

      {etat === "invalide" && (
        <>
          <p className="mt-3 text-[1.0625rem]">Il ne dure qu’une heure et ne sert qu’une fois. Si vous en avez demandé plusieurs, seul le dernier reçu fonctionne.</p>
          <Button href="/forgot-password" size="lg" className="mt-5 w-full">Recevoir un autre lien</Button>
        </>
      )}

      {etat === "saisie" && (
        <>
          <p className="mt-3 text-[1.0625rem]">Les appareils déjà connectés à votre compte seront déconnectés.</p>
          <form onSubmit={valider} className="mt-5 space-y-4" noValidate>
            {erreur && <FormError>{erreur}</FormError>}
            <Field label="Nouveau mot de passe" htmlFor="rp-mdp">
              <TextInput id="rp-mdp" type="password" value={mdp} onChange={setMdp} autoComplete="new-password" required describedBy="rp-regle" />
            </Field>
            <ul id="rp-regle" className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Règle du mot de passe">
              {regles.map((r) => (
                <li key={r.texte} className="flex items-center gap-1.5" style={{ color: r.ok ? "var(--cap-up)" : "var(--cap-ink-3)", fontWeight: r.ok ? 700 : 500 }}>
                  {r.ok ? <Check aria-hidden className="h-5 w-5" strokeWidth={3} /> : <Circle aria-hidden className="h-4 w-4" />}
                  {r.texte}{r.ok && <span className="sr-only">&nbsp;: c’est bon</span>}
                </li>
              ))}
            </ul>
            <Field label="Encore une fois" htmlFor="rp-conf" error={confirmation.length > 0 && !identiques ? "Les deux mots de passe sont différents." : undefined}>
              <TextInput id="rp-conf" type="password" value={confirmation} onChange={setConfirmation} autoComplete="new-password" required invalid={confirmation.length > 0 && !identiques} />
            </Field>
            <Button type="submit" size="lg" disabled={envoi} className="w-full">{envoi ? "Un instant…" : "Enregistrer"}</Button>
          </form>
        </>
      )}

      {etat === "fait" && (
        <>
          <p className="mt-3 text-[1.0625rem]" role="status">Connectez-vous avec le nouveau.</p>
          <Button href="/login" size="lg" className="mt-5 w-full">Se connecter</Button>
        </>
      )}
    </AuthScreen>
  );
}
