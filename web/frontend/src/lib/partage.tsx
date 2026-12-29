import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { CADRE_NOM, VERSIONS, nom, svg } from "@/marque/logo";

/*
 * L'aperçu d'un lien partagé (TikTok, WhatsApp, réseaux) : le pétrole du
 * site, le logo, le titre en grand, et Nord qui tient compagnie. Une seule mise en
 * page pour les leçons et pour les actifs ; celle de l'accueil est une photo
 * de la vraie page (scripts/partage.mjs).
 */

export const TAILLE_PARTAGE = { width: 1200, height: 630 };

const lire = (fichier: string) => readFile(join(process.cwd(), "public", "marque", fichier));

type Pieces = { titre: Buffer; texte: Buffer; nord: string };
let pieces: Promise<Pieces | null> | undefined;

// Lues une seule fois, puis gardées. S'il en manque une, l'image se fait sans.
function charger() {
  pieces ??= Promise.all([lire("titre-800.ttf"), lire("texte-500.ttf"), lire("nord.png")])
    .then(([titre, texte, nord]) => ({ titre, texte, nord: `data:image/png;base64,${nord.toString("base64")}` }))
    .catch(() => null);
  return pieces;
}

const IVOIRE = "#F5F2EA";
const LOGO = `data:image/svg+xml;base64,${Buffer.from(svg(nom(VERSIONS.sombre), CADRE_NOM)).toString("base64")}`;
const DOUX = "rgba(245,242,234,0.78)";

export async function imagePartage({ surtitre, titre, sousTitre, pied }: { surtitre?: string; titre: string; sousTitre?: string; pied: string }) {
  const p = await charger();
  const corps = titre.length > 56 ? 58 : titre.length > 34 ? 68 : titre.length > 18 ? 80 : 96;
  const titres = { fontFamily: p ? "Titre" : undefined, fontWeight: 800 as const };

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", position: "relative", backgroundImage: "linear-gradient(105deg, #0A434A 0%, #0D5259 48%, #17706F 100%)", color: IVOIRE, fontFamily: p ? "Texte" : undefined, fontWeight: 500 }}>
        {p && <img src={p.nord} alt="" width={330} height={432} style={{ position: "absolute", right: 56, bottom: 46 }} />}
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: 800, height: "100%", padding: "58px 0 56px 64px" }}>
          <img src={LOGO} alt="" width={254} height={42} />
          <div style={{ display: "flex", flexDirection: "column" }}>
            {surtitre && <div style={{ display: "flex", fontSize: 28, color: "#FFB79F", marginBottom: 18 }}>{surtitre}</div>}
            <div style={{ display: "flex", fontSize: corps, lineHeight: 1.04, letterSpacing: corps * -0.026, ...titres }}>{titre}</div>
            {sousTitre && <div style={{ display: "flex", fontSize: 34, marginTop: 20, color: DOUX }}>{sousTitre}</div>}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: DOUX }}>{`${pied}  ·  captentdb.fr`}</div>
        </div>
      </div>
    ),
    {
      ...TAILLE_PARTAGE,
      fonts: p ? [{ name: "Titre", data: p.titre, weight: 800, style: "normal" }, { name: "Texte", data: p.texte, weight: 500, style: "normal" }] : undefined,
    },
  );
}
