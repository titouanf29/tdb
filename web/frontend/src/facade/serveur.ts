// Le document de la façade : la page de présentation, et l'espace. Du HTML complet, sans React : c'est ce que lisent
// Google, un aperçu de lien et un téléphone lent. Les modules (public/facade) l'animent ensuite.
import { headers } from "next/headers";
import { CORPS, FICHIERS, STYLE, TETE } from "./_page.js";

const SITE = process.env.NEXT_PUBLIC_SITE_URL || "https://captentdb.fr";
export const TITRE = "CaptenTDB, apprendre le trading sans risquer un euro";
const DESCRIPTION = "Apprenez le trading gratuitement avec Nord : des leçons de trois minutes, 10 000 € fictifs et votre stratégie testée sur les vrais prix du passé.";
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c] as string);

// L'heure qu'il est chez le visiteur, avant le premier affichage : la lumière de la page en dépend.
const MOMENT = "(function(){var d=new Date(),h=d.getHours()+d.getMinutes()/60;document.documentElement.dataset.moment=h>=22||h<5.5?'nuit':h<11?'matin':h<18?'jour':'soir'})()";
const BASE = ":root{color-scheme:light}body{margin:0;font:14px system-ui}img{max-width:100%}[hidden]{display:none!important}";
const ATTENTE = '<div class="espace" id="espace"><p class="attente"><span class="mini" data-mini aria-hidden="true"></span>J’ouvre la porte…</p></div>';

type Page = { titre?: string; description?: string; adresse?: string; espace?: boolean; ecran?: string; indexer?: boolean };
// l'écran d'une adresse, et le module qui le porte quand il n'a pas le même nom (espace/index.js)
const MODULE: Record<string, string> = { actif: "fiche", nord: "parler", regles: "strategies", lecon: "apprendre" };

/** La page, prête à partir. `espace` : on arrive droit dans l'espace (ou à la connexion), la présentation reste cachée. `ecran` : celui que l'adresse demande, dont les fichiers partent en même temps que le reste. */
export async function facade({ titre = TITRE, description = DESCRIPTION, adresse = "/", espace = false, ecran = "", indexer = false }: Page = {}) {
  const nonce = esc((await headers()).get("x-nonce") ?? ""), url = SITE + adresse;
  const tot = Array.from(new Set([FICHIERS.app, ...FICHIERS.avant, ...(espace ? [FICHIERS.espace, ...FICHIERS.avantEspace, ...(FICHIERS.ecrans[MODULE[ecran] ?? ecran] ?? [])] : [])]));
  const donnees = indexer ? `<script type="application/ld+json" nonce="${nonce}">${JSON.stringify([
    { "@context": "https://schema.org", "@type": "WebSite", name: "CaptenTDB", url: SITE, inLanguage: "fr" },
    { "@context": "https://schema.org", "@type": "Organization", name: "CaptenTDB", url: SITE, logo: SITE + "/icons/icon-512.png" },
  ]).replace(/</g, "\\u003c")}</script>` : "";
  const html = `<!doctype html><html lang="fr" data-titre="${esc(TITRE)}" data-espace="${FICHIERS.espace}"${espace ? ' data-attend' : ""}><head><meta charset="utf-8">`
    + `<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>${esc(titre)}</title><meta name="description" content="${esc(description)}">`
    + (indexer ? `<link rel="canonical" href="${esc(url)}">` : '<meta name="robots" content="noindex">')
    + `<meta name="theme-color" content="#06282C"><meta name="application-name" content="CaptenTDB"><link rel="manifest" href="/manifest.webmanifest"><link rel="icon" href="/favicon.svg" type="image/svg+xml"><link rel="icon" href="/icons/icon-192.png" sizes="192x192" type="image/png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">`
    + `<meta property="og:type" content="website"><meta property="og:locale" content="fr_FR"><meta property="og:site_name" content="CaptenTDB"><meta property="og:url" content="${esc(url)}"><meta property="og:title" content="${esc(titre)}"><meta property="og:description" content="${esc(description)}"><meta property="og:image" content="${SITE}/og-image.jpg"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630"><meta property="og:image:alt" content="CaptenTDB, avec Nord, une petite boussole qui sourit"><meta name="twitter:card" content="summary_large_image">`
    + `<script nonce="${nonce}">${TETE}${MOMENT}</script><link rel="preload" href="${FICHIERS.titre}" as="font" type="font/woff2" crossorigin>`
    + tot.map((f) => `<link rel="modulepreload" href="${f}" nonce="${nonce}">`).join("")
    + `<style id="style-page">${BASE}${STYLE}</style>${donnees}</head><body>${espace ? CORPS.replace('<div class="espace" id="espace" hidden></div>', ATTENTE) : CORPS}<script type="module" src="${FICHIERS.app}" nonce="${nonce}"></script></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "private, no-cache" } });
}
