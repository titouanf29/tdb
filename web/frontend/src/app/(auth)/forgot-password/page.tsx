"use client";

import { useState } from "react";
import { passwordResetAPI } from "@/lib/api";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { Button, Field, FormError, TextInput } from "@/components/design-system";

/**
 * Mot de passe oublié — la demande de lien.
 *
 * La réponse est LA MÊME que l'adresse corresponde à un compte ou non : le
 * serveur le garantit, et l'écran ne doit pas le trahir non plus. D'où une
 * confirmation au conditionnel (« si un compte existe… »), qui peut sembler
 * prudente à l'excès mais qui empêche ce formulaire de servir à vérifier qui
 * est inscrit.
 */
export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState<string | null>(null);

  const envoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur("");
    if (!email.trim()) {
      setErreur("Indiquez l’adresse e-mail de votre compte.");
      return;
    }
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      setErreur("Cette adresse e-mail n’est pas valide (exemple\u00a0: vous@exemple.com).");
      return;
    }
    setEnvoi(true);
    try {
      const r = await passwordResetAPI.request(email.trim());
      setMessage(r.message);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "La demande n’a pas pu partir. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AuthScreen titre={message ? "Regardez vos e-mails." : "Mot de passe oublié\u00a0?"} humeur={message ? "fete" : "content"}>
      {message ? (
        <>
          <p className="mt-3 text-[1.0625rem]" role="status">{message}</p>
          <p className="mt-4">
            Rien reçu après quelques minutes&nbsp;? Regardez dans les indésirables, ou vérifiez l’adresse&nbsp;: <b className="break-words">{email.trim()}</b>.
          </p>
          <Button variant="secondary" className="mt-5 w-full" onClick={() => setMessage(null)}>Corriger l’adresse</Button>
        </>
      ) : (
        <>
          <p className="mt-3 text-[1.0625rem]">Nous vous envoyons un lien, valable une heure, pour en choisir un autre. Votre compte ne bouge pas.</p>
          <form onSubmit={envoyer} className="mt-5 space-y-4" noValidate>
            {erreur && <FormError>{erreur}</FormError>}
            <Field label="E-mail du compte" htmlFor="fp-email">
              <TextInput id="fp-email" type="email" value={email} onChange={setEmail} placeholder="vous@exemple.com" autoComplete="email" required invalid={!!erreur} />
            </Field>
            <Button type="submit" size="lg" disabled={envoi} className="w-full">{envoi ? "Un instant…" : "Recevoir le lien"}</Button>
          </form>
        </>
      )}
    </AuthScreen>
  );
}
