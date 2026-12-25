"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { verificationAPI } from "@/lib/api";

const CLE = "tdb_bandeau_verif_ferme";

/**
 * Le rappel, tant que l'adresse e-mail n'est pas confirmée. L'espace marche
 * sans : c'est la récupération du mot de passe qui en dépend, et c'est ce
 * que le bandeau dit. Il se ferme pour la session, et disparaît pour de bon
 * une fois l'adresse confirmée.
 */
export function BandeauVerification() {
  const { user } = useAuth();
  const [ferme, setFerme] = useState(true);
  const [etat, setEtat] = useState<"" | "envoi" | "envoye" | "erreur">("");

  useEffect(() => {
    try { setFerme(sessionStorage.getItem(CLE) === "1"); } catch { setFerme(false); }
  }, []);

  if (!user || user.email_verified !== false || ferme || !user.email) return null;

  const renvoyer = async () => {
    setEtat("envoi");
    try { await verificationAPI.renvoyer(user.email!); setEtat("envoye"); } catch { setEtat("erreur"); }
  };
  const fermer = () => {
    setFerme(true);
    try { sessionStorage.setItem(CLE, "1"); } catch { /* navigation privée */ }
  };

  return (
    <div className="cap-avis" role="status">
      <p className="min-w-0 flex-1">
        <b>Confirmez votre adresse e-mail.</b>{" "}
        {etat === "envoye" ? "Un nouveau lien est parti vers " : "Un lien vous attend sur "}<span className="break-words">{user.email}</span>
        {etat === "envoye" ? ". Regardez aussi dans les indésirables." : ". Sans elle, impossible de récupérer un mot de passe oublié."}{" "}
        {etat !== "envoye" && (
          <button type="button" onClick={renvoyer} disabled={etat === "envoi"} className="cap-lien whitespace-nowrap">
            {etat === "envoi" ? "Un instant…" : etat === "erreur" ? "Réessayer" : "Renvoyer l’e-mail"}
          </button>
        )}
      </p>
      <button type="button" onClick={fermer} aria-label="Masquer ce rappel" className="cap-avis-fermer"><X aria-hidden className="h-5 w-5" /></button>
    </div>
  );
}
