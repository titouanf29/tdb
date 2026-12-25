"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { verificationAPI } from "@/lib/api";
import { setToken, setUser } from "@/lib/auth";
import { AuthScreen } from "@/components/auth/AuthScreen";
import { Button, Field, FormError, TextInput, type NordHumeur } from "@/components/design-system";

/**
 * La confirmation de l'adresse e-mail, depuis le lien reçu à l'inscription.
 *
 * Cette page se contentait de renvoyer vers l'espace, sans rien confirmer :
 * cliquer sur le lien n'avait aucun effet. Elle confirme maintenant l'adresse,
 * le dit, et propose un nouveau lien quand celui-ci a expiré ou déjà servi.
 */
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <Confirmer />
    </Suspense>
  );
}

type Etat = "verification" | "faite" | "invalide";
const TITRES: Record<Etat, string> = { verification: "Un instant", faite: "Adresse confirmée.", invalide: "Ce lien ne marche plus." };
const HUMEURS: Record<Etat, NordHumeur> = { verification: "reflechit", faite: "fete", invalide: "surpris" };

function Confirmer() {
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [etat, setEtat] = useState<Etat>("verification");
  const [raison, setRaison] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const fait = useRef(false);

  useEffect(() => {
    // Un seul appel : le lien ne sert qu'une fois (le double rendu du mode
    // strict de React l'aurait consommé, puis déclaré invalide).
    if (fait.current) return;
    fait.current = true;
    if (!token) { setEtat("invalide"); return; }
    verificationAPI.confirmer(token)
      .then((r) => {
        // Le lien prouve que l'adresse est la bonne : la session s'ouvre.
        setToken(r.access_token);
        setUser({ ...r.user, email_verified: true });
        setEtat("faite");
      })
      .catch((e) => { setRaison(e instanceof Error ? e.message : ""); setEtat("invalide"); });
  }, [token]);

  const renvoyer = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreur(""); setMessage("");
    const adresse = email.trim();
    if (!adresse) { setErreur("Indiquez l’adresse e-mail de votre compte."); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(adresse)) { setErreur("Cette adresse e-mail n’est pas valide (exemple\u00a0: vous@exemple.com)."); return; }
    setEnvoi(true);
    try {
      setMessage((await verificationAPI.renvoyer(adresse)).message);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "La demande n’a pas pu partir. Réessayez.");
    } finally {
      setEnvoi(false);
    }
  };

  return (
    <AuthScreen titre={TITRES[etat]} humeur={HUMEURS[etat]}>
      {etat === "verification" && <p className="mt-3 text-[1.0625rem]" role="status">Je confirme votre adresse…</p>}

      {etat === "faite" && (
        <>
          <p className="mt-3 text-[1.0625rem]" role="status">Si vous oubliez un jour votre mot de passe, le lien pour en changer arrivera là.</p>
          {/* Un vrai chargement : l'espace relit le compte, et le rappel disparaît. */}
          <Button onClick={() => window.location.assign("/espace")} size="lg" className="mt-5 w-full">Ouvrir mon espace</Button>
        </>
      )}

      {etat === "invalide" && (
        <>
          <p className="mt-3 text-[1.0625rem]">
            {raison || "Il dure 24 heures et ne sert qu’une fois. Si vous en avez reçu plusieurs, seul le dernier fonctionne."}{" "}
            Si votre adresse est déjà confirmée, il n’y a rien à faire.
          </p>
          {message ? <p className="cap-reussite mt-5" role="status">{message}</p> : (
            <form onSubmit={renvoyer} className="mt-5 space-y-4" noValidate>
              {erreur && <FormError>{erreur}</FormError>}
              <Field label="E-mail du compte" htmlFor="ve-email">
                <TextInput id="ve-email" type="email" value={email} onChange={setEmail} placeholder="vous@exemple.com" autoComplete="email" required invalid={!!erreur} />
              </Field>
              <Button type="submit" size="lg" disabled={envoi} className="w-full">{envoi ? "Un instant…" : "Recevoir un autre lien"}</Button>
            </form>
          )}
        </>
      )}
    </AuthScreen>
  );
}
