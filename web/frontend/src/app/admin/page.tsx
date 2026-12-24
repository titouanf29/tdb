"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { CalendarDays, LayoutGrid, LineChart, Mail, Settings2, Users as UsersIcon } from "lucide-react";
import { adminAPI, type Aujourdhui } from "@/lib/api";
import { convertCurrency, useSettings } from "@/lib/SettingsContext";
import { CloudCurtain, Heading, Text, WeatherBackdrop, useAnimationsEnabled } from "@/components/design-system";
import { Overview } from "@/components/admin/Overview";
import { Users } from "@/components/admin/Users";
import { Positions } from "@/components/admin/Positions";
import { AssetRequests } from "@/components/admin/AssetRequests";
import { Comms } from "@/components/admin/Comms";
import { Operations } from "@/components/admin/Operations";
import { Messages } from "@/components/admin/Messages";
import { PontTiktok } from "@/components/admin/PontTiktok";
import { Retention } from "@/components/admin/Retention";
import { Usages } from "@/components/admin/Usages";
import { ErreursRecentes } from "@/components/admin/ErreursRecentes";
import { Moderation } from "@/components/admin/Moderation";

/**
 * L'administration, pour une seule personne, souvent au téléphone.
 *
 * Six endroits, tous visibles d'un coup. L'endroit et la personne ouverte
 * vivent dans l'adresse : une notification y mène droit, la touche Retour
 * referme une fiche, et recharger la page ne ramène pas au début.
 */

type Section = "overview" | "users" | "support" | "retention" | "usages" | "operations";

const SECTIONS: { id: Section; label: string; icon: typeof LayoutGrid }[] = [
  { id: "overview", label: "Aujourd'hui", icon: CalendarDays },
  { id: "users", label: "Comptes", icon: UsersIcon },
  { id: "support", label: "Messages", icon: Mail },
  { id: "retention", label: "Qui revient", icon: LineChart },
  { id: "usages", label: "Ce qu'ils font", icon: LayoutGrid },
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
  const [animOn] = useAnimationsEnabled();
  const { settings, eurUsd } = useSettings();

  const section = lireSection(params.get("section") ?? params.get("tab"));
  const n = Number(params.get("compte"));
  const compte = Number.isInteger(n) && n > 0 ? n : null;

  const aller = useCallback((s: string, id: number | null = null) => {
    router.push(`/admin?section=${s}${id ? `&compte=${id}` : ""}`, { scroll: false });
  }, [router]);

  const [autorise, setAutorise] = useState<boolean | null>(null);
  const [jour, setJour] = useState<Aujourdhui | null>(null);
  const [erreur, setErreur] = useState(false);
  const [reglages, setReglages] = useState<Record<string, string>>({});

  const money = useCallback(
    (v: number) => convertCurrency(v, "EUR", settings.currency, eurUsd).toLocaleString("fr-FR", {
      style: "currency", currency: settings.currency, maximumFractionDigits: 2,
    }), [settings.currency, eurUsd]);

  const chargerReglages = useCallback(async () => {
    try {
      const d = await adminAPI.getSettings();
      setReglages(Object.fromEntries((d.settings || []).map((s) => [s.key, s.value])));
    } catch { /* on garde ce qu'on a */ }
  }, []);
  const chargerJour = useCallback(() => {
    adminAPI.aujourdhui().then((d) => { setJour(d); setErreur(false); }).catch(() => setErreur(true));
  }, []);

  useEffect(() => {
    // Un compte ordinaire n'a rien à voir ici, pas même l'ossature de l'écran.
    adminAPI.checkAdmin()
      .then((r) => { setAutorise(r.is_admin); if (!r.is_admin) router.replace("/dashboard"); })
      .catch(() => { setAutorise(false); router.replace("/dashboard"); });
  }, [router]);

  useEffect(() => { if (autorise) chargerReglages(); }, [autorise, chargerReglages]);
  // Relu à chaque retour sur « Aujourd'hui », et chaque minute ensuite.
  useEffect(() => {
    if (!autorise) return;
    chargerJour();
    const t = setInterval(chargerJour, 60_000);
    return () => clearInterval(t);
  }, [autorise, section, chargerJour]);

  const poserReglage = useCallback(async (cle: string, valeur: string) => {
    await adminAPI.updateSetting(cle, valeur);
    // On relit plutôt que de supposer : un réglage refusé par le serveur
    // laisserait sinon l'écran afficher un état qui n'existe pas.
    await chargerReglages();
    chargerJour();
  }, [chargerReglages, chargerJour]);

  if (autorise === null) return <CloudCurtain active label="Vérification des droits" />;
  if (!autorise) return null;

  const attendent = jour?.messages.sans_reponse ?? 0;

  return (
    <>
      <WeatherBackdrop condition="fair" enabled={animOn} />
      <div className="relative space-y-6">
        <header className="pt-2"><Heading level={1}>Administration</Heading></header>

        <div className="flex flex-col gap-6 lg:flex-row">
          {/* Une grille au téléphone : la rangée qui défilait cachait la
              moitié des endroits. */}
          <nav aria-label="Administration" className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:flex lg:w-[13rem] lg:shrink-0 lg:flex-col">
            {SECTIONS.map((s) => {
              const actif = section === s.id;
              const Icone = s.icon;
              return (
                <button key={s.id} type="button" onClick={() => aller(s.id)} aria-current={actif ? "page" : undefined}
                  className="flex min-h-[44px] items-center gap-2 rounded-[10px] px-3 text-left text-[0.95rem]"
                  style={{
                    backgroundColor: "var(--cap-surface)", color: "var(--cap-ink)", fontWeight: actif ? 650 : 450,
                    boxShadow: actif ? "inset 0 0 0 1px var(--cap-line-strong), inset 0 -3px 0 var(--cap-ambre)" : "inset 0 0 0 1px var(--cap-line)",
                  }}>
                  <Icone aria-hidden className="h-4 w-4 shrink-0" style={{ color: "var(--cap-ocean)" }} />
                  <span className="min-w-0 flex-1">{s.label}</span>
                  {s.id === "support" && attendent > 0 && (
                    <span className="cap-num grid h-6 min-w-6 place-items-center rounded-full px-1.5 text-[0.85rem] font-semibold"
                      style={{ backgroundColor: "var(--cap-ambre)", color: "var(--cap-navy)" }}>
                      {attendent}<span className="sr-only"> sans réponse</span>
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="min-w-0 flex-1">
            {section === "overview" && (erreur && !jour
              ? <Text>Les chiffres n&apos;ont pas pu être chargés. Nouvel essai dans une minute.</Text>
              : <Overview d={jour} onGo={aller} />)}
            {section === "users" && (
              <Users money={money} ouvrirId={compte} onOuvrir={(id) => aller("users", id)} onEcrire={(id) => aller("support", id)} />
            )}
            {section === "support" && (
              <div className="space-y-6">
                <Messages avec={compte} onOuvrir={(id) => aller("support", id)} onFiche={(id) => aller("users", id)} onChange={chargerJour} />
                {!compte && <><Moderation /><AssetRequests /></>}
              </div>
            )}
            {section === "retention" && <Retention />}
            {section === "usages" && <Usages />}
            {section === "operations" && (
              <Operations reglages={reglages} onReglage={poserReglage} techniques={<><PontTiktok /><Positions money={money} /></>}>
                <ErreursRecentes />
                <Comms />
              </Operations>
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
