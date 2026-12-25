"use client";

import { useEffect } from "react";
import { MaintenanceScreen } from "@/components/layout/MaintenanceScreen";
import { useMaintenance } from "@/lib/useMaintenance";

/** Là où src/middleware.ts envoie toute demande pendant une maintenance. La décision est prise au serveur ; l'appel d'ici
 *  ne sert qu'au mot de l'équipe et à l'heure du retour. */
export default function MaintenancePage() {
  const { message, endTime, on, checked } = useMaintenance();
  // Un vrai rechargement : c'est au serveur de décider à nouveau.
  useEffect(() => { if (checked && !on) window.location.replace("/"); }, [checked, on]);
  return <MaintenanceScreen message={message} endTime={endTime} />;
}
