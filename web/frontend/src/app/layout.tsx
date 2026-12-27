import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "@/styles/capten.css";
import "@/styles/cadre.css";
import "@/styles/nord.css";
import "flag-icons/css/flag-icons.min.css";
import { AuthProvider } from "@/lib/AuthContext";
import { SettingsProvider } from "@/lib/SettingsContext";
import { PremiumProvider } from "@/lib/PremiumContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ServiceWorker } from "@/components/app/ServiceWorker";
import { headers } from "next/headers";
import { NonceProvider } from "@/lib/nonce";
import { TETE } from "@/facade/_page.js";

/* Les deux polices du site, les fichiers mêmes de la façade (src/facade/polices, licence OFL) : hébergées ici, jamais
 * demandées à un tiers. Leurs chiffres sont tabulaires. */
const titre = localFont({ src: "../facade/polices/titre.woff2", variable: "--font-titre", display: "swap", weight: "300 900" });
const texte = localFont({ src: "../facade/polices/texte.woff2", variable: "--font-texte", display: "swap", weight: "300 700" });

/**
 * BORD À BORD. `viewport-fit=cover` laisse la page occuper tout l'écran de
 * l'iPhone, y compris sous l'indicateur d'accueil : c'est ce qui permet à la
 * barre de navigation du bas de descendre jusqu'au bord, comme dans une
 * application, au lieu de flotter au-dessus d'une bande vide. En échange,
 * chaque élément collé à un bord doit respecter les marges de sécurité
 * (`env(safe-area-inset-*)`) : la barre du bas, l'en-tête, les marges
 * latérales de la page et les alertes de prix le font.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // La barre du navigateur et celle de l'application installée prennent le
  // pétrole de la charte.
  themeColor: "#06282C",
};

const DESCRIPTION =
  "Apprendre le trading sans risquer un euro\u00a0: analyses expliquées, argent fictif, et Nord qui montre le chemin, sans jamais décider à votre place.";

/* L'IDENTITÉ, partout où le site apparaît hors de lui-même : l'onglet (Nord
 * sur fond sarcelle), l'écran d'accueil d'un téléphone, et
 * l'aperçu d'un lien partagé (image 1200 × 630 avec Nord). Sans
 * `metadataBase`, les réseaux recevaient une adresse d'image relative qu'ils
 * ne savent pas suivre : le lien partagé arrivait sans image. */
export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "https://captentdb.fr"),
  title: {
    default: "CaptenTDB · apprendre le trading, sans risquer un euro",
    template: "%s · CaptenTDB",
  },
  description: DESCRIPTION,
  applicationName: "CaptenTDB",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.svg", type: "image/svg+xml" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  appleWebApp: { capable: true, title: "CaptenTDB", statusBarStyle: "default" },
  openGraph: {
    type: "website",
    locale: "fr_FR",
    url: "/",
    siteName: "CaptenTDB",
    title: "CaptenTDB · apprendre le trading, sans risquer un euro",
    description: DESCRIPTION,
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "CaptenTDB\u00a0: avant d’investir, entraînez-vous. Nord, une petite boussole, est assis sur un téléphone." }],
  },
  twitter: {
    card: "summary_large_image",
    title: "CaptenTDB · apprendre le trading, sans risquer un euro",
    description: DESCRIPTION,
    images: ["/og-image.jpg"],
  },
};

// Les pages sont rendues à chaque visite : le jeton de la CSP change à chaque fois.
export const dynamic = "force-dynamic";

export default async function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    // suppressHydrationWarning : le script pose la couleur, le foulard et la taille du texte sur <html> avant React.
    <html lang="fr" suppressHydrationWarning className={`${titre.variable} ${texte.variable}`}>
      <head>
        {/* Avant tout le reste : les navigateurs un peu anciens, et les pannes signalées à l'équipe (src/facade/tete.js). */}
        <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: TETE }} />
        {/* Avant le premier affichage : la couleur du compte (lib/teinte.ts), la lecture confortable, les animations. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var l=localStorage,h=document.documentElement;
if(l.getItem("tdb_lecture")==="1")h.classList.add("lecture-confortable");
if(l.getItem("tdb_animations")==="off")h.classList.add("anim-off");
var t=l.getItem("tdb_token")&&JSON.parse(l.getItem("tdb_teinte")||"null");
if(t){if(/^[a-z]+$/.test(t.couleur))h.dataset.teinte=t.couleur;if(t.taille>100)h.dataset.taille=t.taille;
if(/^#[0-9a-f]{6}$/i.test(t.foulard||""))h.style.setProperty("--foulard",t.foulard)}}catch(e){}})();`,
          }}
        />
      </head>
      <body>
        <NonceProvider nonce={nonce}>
          <ServiceWorker />
          <ErrorBoundary>
            <AuthProvider>
              <PremiumProvider>
                <SettingsProvider>
                  <AppLayout>
                    <ErrorBoundary>{children}</ErrorBoundary>
                  </AppLayout>
                </SettingsProvider>
              </PremiumProvider>
            </AuthProvider>
          </ErrorBoundary>
        </NonceProvider>
      </body>
    </html>
  );
}
