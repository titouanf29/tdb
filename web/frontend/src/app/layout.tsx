import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import "./globals.css";
import "@/styles/capten.css";
import "flag-icons/css/flag-icons.min.css";
import { AuthProvider } from "@/lib/AuthContext";
import { SettingsProvider } from "@/lib/SettingsContext";
import { PremiumProvider } from "@/lib/PremiumContext";
import { LanguageProvider } from "@/lib/LanguageContext";
import { AppLayout } from "@/components/layout/AppLayout";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ServiceWorker } from "@/components/app/ServiceWorker";
import { headers } from "next/headers";
import { NonceProvider } from "@/lib/nonce";

/*
 * POLICES HÉBERGÉES DANS LE PROJET, pas téléchargées au build.
 *
 * `next/font/google` va chercher les fichiers chez Google à chaque build.
 * Le jour où Google a répondu autrement que prévu, le déploiement entier a
 * échoué (« Cannot read properties of null (reading '1') » dans le loader)
 * pour une question de typographie. Les fichiers sont donc dans src/fonts :
 * polices variables, sous-ensemble latin (accents français, œ, € compris),
 * reprises telles quelles de Google Fonts (licence SIL Open Font).
 */
const jetbrainsMono = localFont({
  src: "../fonts/JetBrainsMono.woff2",
  variable: "--font-mono",
  display: "swap",
  weight: "400 700",
});

/*
 * UNE SEULE POLICE, PUBLIC SANS, POUR TOUT LE SITE : TITRES, TEXTE ET CHIFFRES.
 *
 * Le site a d'abord eu une serif de presse pour les titres (Bodoni Moda,
 * puis IBM Plex Serif) et une grotesque pour le texte (Schibsted Grotesk).
 * Retour des utilisateurs : trop difficile à lire, et pas l'envie de rester.
 * Public Sans est simple, ouverte, très lisible à petite taille, avec des
 * chiffres nets ; elle n'est pas de celles qu'on retrouve sur tous les sites
 * générés (Inter, Geist, DM Sans…).
 *
 * Les fichiers sont retouchés sur un point : sa fonction « chiffres
 * tabulaires » élargissait aussi la virgule, le point et les symboles
 * monétaires, ce qui espaçait « 343,92 $ ». Seuls les chiffres sont
 * tabulaires : les cours s'alignent et ne sautent pas, la ponctuation garde
 * sa largeur.
 */
const publicSans = localFont({
  src: [
    { path: "../fonts/PublicSans-normal.woff2", style: "normal" },
    { path: "../fonts/PublicSans-italic.woff2", style: "italic" },
  ],
  variable: "--font-public-sans",
  display: "swap",
  weight: "100 900",
});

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
  "Apprendre le trading sans risquer un euro : analyses expliquées, argent fictif, et Nord qui montre le chemin, sans jamais décider à votre place.";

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
    images: [{ url: "/og-image.jpg", width: 1200, height: 630, alt: "CaptenTDB : avant d'investir, entraînez-vous. Nord, une petite boussole, est assis sur un téléphone." }],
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
    // suppressHydrationWarning : le script ci-dessous pose data-theme, style
    // et lang sur <html> AVANT que React n'hydrate, pour éviter un premier
    // rendu sombre chez un utilisateur en thème clair. React voyait donc des
    // attributs qu'il n'avait pas produits et avertissait « Extra attributes
    // from the server » dans la console de chaque page. C'est le remède prévu
    // pour ce motif précis, et il ne porte que sur cet élément.
    <html
      lang="fr"
      suppressHydrationWarning
      className={`dark ${jetbrainsMono.variable} ${publicSans.variable}`}
    >
      <head>
        {/* Applies the cached theme / accent / language BEFORE first paint.
            Without this, a light-theme user gets a full dark first paint on
            every navigation while the settings GET is in flight. */}
        <script
          nonce={nonce}
          suppressHydrationWarning
          dangerouslySetInnerHTML={{
            __html: `
(function(){try{
  var s=JSON.parse(localStorage.getItem("tdb_settings")||"{}");
  if(s.theme==="light"||s.theme==="dark")document.documentElement.setAttribute("data-theme",s.theme);
  var l=localStorage.getItem("tdb_lang");if(l==="fr"||l==="en")document.documentElement.lang=l;
  // La lecture confortable (lib/lecture.ts), avant le premier affichage.
  if(localStorage.getItem("tdb_lecture")==="1")document.documentElement.classList.add("lecture-confortable");
  // Le mode de l'interface reconstruite, posé avant le premier rendu. Sans
  // cela, un utilisateur en sombre reçoit un éclair blanc pleine page à
  // chaque navigation, le temps que React monte.
  var m=localStorage.getItem("tdb_cap_theme")||"light";
  var d=m==="dark"||(m==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-cap-theme",d?"dark":"light");
  document.documentElement.style.colorScheme=d?"dark":"light";
}catch(e){}})();`,
          }}
        />
      </head>
      <body className="min-h-screen bg-background font-sans">
       <NonceProvider nonce={nonce}>
        <ServiceWorker />
        {/* Background effects — GPU-composited layer, no blur filters */}
        <div className="fixed inset-0 -z-10 overflow-hidden" style={{ contain: "strict", willChange: "transform" }}>
          {/* Grid */}
          <div className="absolute inset-0 opacity-[0.035]"
            style={{backgroundImage: "linear-gradient(rgba(232,168,32,0.35) 1px, transparent 1px), linear-gradient(90deg, rgba(232,168,32,0.35) 1px, transparent 1px)", backgroundSize: "48px 48px"}} />
          {/* Three static radial gradients — no blur, no animation, zero GPU cost */}
          <div className="absolute inset-0" style={{
            background: "radial-gradient(ellipse 70% 50% at 50% -5%, rgba(232,168,32,0.06) 0%, transparent 60%)"
          }} />
        </div>

        <ErrorBoundary>
          <LanguageProvider>
            <AuthProvider>
              <PremiumProvider>
                <SettingsProvider>
                  <AppLayout>
                    <ErrorBoundary>{children}</ErrorBoundary>
                  </AppLayout>
                </SettingsProvider>
              </PremiumProvider>
            </AuthProvider>
          </LanguageProvider>
        </ErrorBoundary>
       </NonceProvider>
      </body>
    </html>
  );
}
