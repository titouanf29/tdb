"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, LayoutGrid, LineChart, Mail, Settings2, Users as UsersIcon } from "lucide-react";
import { adminAPI, type Aujourdhui } from "@/lib/api";
import { convertCurrency, useSettings } from "@/lib/SettingsContext";
import { Attente, Bande, Text } from "@/components/design-system";
import { Overview } from "@/components/admin/Overview";
import { Users } from "@/components/admin/Users";
import { AssetRequests } from "@/components/admin/AssetRequests";
import { Endroit } from "@/components/admin/Endroit";
import { estFerme, Operations, SiteFerme, type Reglages } from "@/components/admin/Operations";
import { Messages } from "@/components/admin/Messages";
import { Retention } from "@/components/admin/Retention";
import { Usages } from "@/components/admin/Usages";
import { Moderation } from "@/components/admin/Moderation";

/**
 * L'administration, pour une seule personne, souvent au téléphone.
 *
 * Six endroits, tous visibles d'un coup. L'endroit, la personne ouverte et le
 * bloc visé (« voir ») vivent dans l'adresse : une notification y mène droit,
 * la touche Retour referme une fiche, et recharger ne ramène pas au début.
 */

type Section = "overview" | "users" | "support" | "retention" | "usages" | "operations";

const SECTIONS: { id: Section; label: string; icon: typeof LayoutGrid }[] = [
  { id: "overview", label: "Aujourd’hui", icon: CalendarDays },
  { id: "users", label: "Comptes", icon: UsersIcon },
  { id: "support", label: "Messages", icon: Mail },
  { id: "retention", label: "Qui revient", icon: LineChart },
  { id: "usages", label: "Ce qu’ils font", icon: LayoutGrid },
  { id: "operations", label: "Le site", icon: Settings2 },
];
// Les noms d'avant, encore dans des notifications et des favoris.
const ANCIENS: Record<string, Section> = { tickets: "support", positions: "operations", comms: "operations" };

function lireSection(v: string | null): Section {
  if (v && ANCIENS[v]) return ANCIENS[v];
  return SECTIONS.find((s) => s.id === v)?.id ?? "overview";
}

function Administration() {
  const router = useRouter();
  const params = useSearchParams();
  const { settings, eurUsd } = useSettings();

  const section = lireSection(params.get("section") ?? params.get("tab"));
  const n = Number(params.get("compte"));
  const compte = Number.isInteger(n) && n > 0 ? n : null;
  const voir = params.get("voir");

  const aller = useCallback((s: string, id: number | null = null, bloc = "") => {
    router.push(`/admin?section=${s}${id ? `&compte=${id}` : ""}${bloc ? `&voir=${bloc}` : ""}`, { scroll: false });
  }, [router]);

  const [autorise, setAutorise] = useState<boolean | null>(null);
  const [jour, setJour] = useState<Aujourdhui | null>(null);
  const [erreur, setErreur] = useState(false);
  const [reglages, setReglages] = useState<Reglages>(null);
  const [illisible, setIllisible] = useState(false);

  const money = useCallback(
    (v: number) => convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
      style: "currency", currency: settings.currency, maximumFractionDigits: 2,
    }), [settings.currency, eurUsd]);

  const chargerReglages = useCallback(async () => {
    try {
      const d = await adminAPI.getSettings();
      setReglages(Object.fromEntries((d.settings || []).map((s) => [s.key, s.value])));
      setIllisible(false);
    } catch { setIllisible(true); /* on garde ce qu’on a */ }
  }, []);
  const chargerJour = useCallback(() => {
    adminAPI.aujourdhui().then((d) => { setJour(d); setErreur(false); }).catch(() => setErreur(true));
  }, []);

  useEffect(() => {
    // Un compte ordinaire n'a rien à voir ici, pas même l'ossature de l'écran.
    adminAPI.checkAdmin()
      .then((r) => { setAutorise(r.is_admin); if (!r.is_admin) router.replace("/espace"); })
      .catch(() => { setAutorise(false); router.replace("/espace"); });
  }, [router]);

  // Relu à chaque changement de rubrique, et chaque minute ensuite.
  useEffect(() => {
    if (!autorise) return;
    const lire = () => { chargerJour(); chargerReglages(); };
    lire();
    const t = setInterval(lire, 60_000);
    return () => clearInterval(t);
  }, [autorise, section, chargerJour, chargerReglages]);

  const poserReglage = useCallback(async (cle: string, valeur: string) => {
    await adminAPI.updateSetting(cle, valeur);
    // On relit plutôt que de supposer : un réglage refusé par le serveur
    // laisserait sinon l'écran afficher un état qui n'existe pas.
    await chargerReglages();
    chargerJour();
  }, [chargerReglages, chargerJour]);

  if (autorise === null) return <Attente label="Vérification des droits" />;
  if (!autorise) return null;

  const attendent = jour?.messages.sans_reponse ?? 0;

  return (
    <>
      <Bande titre="Administration" />
      <div className="relative space-y-6">
        <div className="flex flex-col gap-6 lg:flex-row">
          {/* Une grille au téléphone : la rangée qui défilait cachait la moitié des endroits. Une seule colonne quand le
              texte est agrandi : à deux, le nombre passait sur le mot « Messages ». */}
          <nav aria-label="Administration" className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,9.75rem),1fr))] gap-1.5 sm:grid-cols-3 lg:flex lg:w-[13rem] lg:shrink-0 lg:flex-col">
            {SECTIONS.map((s) => {
              const actif = section === s.id;
              const Icone = s.icon;
              return (
                <button key={s.id} type="button" onClick={() => aller(s.id)} aria-current={actif ? "page" : undefined}
                  className="cap-pastille !gap-1.5 !px-3 text-left sm:!gap-2 sm:!px-4">
                  <Icone aria-hidden className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1">{s.label}</span>
                  {s.id === "support" && attendent > 0 && (
                    <strong className="cap-num grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[0.9375rem]"
                      style={{ backgroundColor: "var(--corail)", color: "var(--encre)" }}>
                      {attendent}<span className="sr-only"> sans réponse</span>
                    </strong>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="min-w-0 flex-1 space-y-6">
            {/* « Aujourd'hui » et « Le site » le disent déjà en premier. */}
            {section !== "overview" && section !== "operations" && estFerme(reglages, "maintenance_mode") && <SiteFerme onReglage={poserReglage} />}
            {section === "overview" && (erreur && !jour
              ? <Text>Les chiffres n’ont pas pu être chargés. Nouvel essai dans une minute.</Text>
              : <Overview d={jour} onGo={aller} />)}
            {section === "users" && (
              <Users key={voir} money={money} voir={voir} ouvrirId={compte} onOuvrir={(id) => aller("users", id, voir ?? "")} onEcrire={(id) => aller("support", id)} />
            )}
            {section === "support" && (
              <div className="space-y-6">
                <Messages avec={compte} onOuvrir={(id) => aller("support", id)} onFiche={(id) => aller("users", id)} onChange={chargerJour} />
                {!compte && (
                  <>
                    <Endroit nom="signalements" voir={voir}><Moderation /></Endroit>
                    <Endroit nom="actifs" voir={voir}><AssetRequests /></Endroit>
                  </>
                )}
              </div>
            )}
            {section === "retention" && <Retention />}
            {section === "usages" && <Usages />}
            {section === "operations" && (
              <Operations reglages={reglages} illisible={illisible} onReglage={poserReglage} voir={voir} money={money} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

export default function AdminPage() {
  return <Suspense fallback={null}><Administration /></Suspense>;
}
