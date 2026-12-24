import { cn } from "@/lib/utils";
import { CADRE, VERSIONS, nord, petit } from "@/marque/logo";

/**
 * Le logo de CaptenTDB : Nord, son foulard et l'aiguille d'une vraie boussole.
 *
 * Le dessin vit dans `src/marque/logo.js`, le même que l'en-tête de la page de
 * présentation, les icônes et la photo de profil. Ici, on choisit seulement la
 * taille : sous 32 pixels de haut, la version simplifiée, sans nœud ni sourire.
 *
 * Le foulard prend sa couleur du fond (variables `--l-*` dans capten.css) :
 * sarcelle sur un écran clair, ivoire sur un écran sombre.
 */
export function CaptenMark({
  size = 24,
  className,
}: {
  size?: number;
  className?: string;
}) {
  const haut = Math.round(size * 1.6);
  const dessin = haut < 32 ? petit(VERSIONS.souple) : nord(VERSIONS.souple);
  return (
    <svg
      width={Math.round((haut * CADRE[2]) / CADRE[3])}
      height={haut}
      viewBox={CADRE.join(" ")}
      aria-hidden
      className={cn("shrink-0", className)}
      // l'aiguille dépasse vers le haut : c'est le corps de Nord qui s'aligne sur le nom
      style={{ marginTop: -Math.round(haut * 0.14) }}
      dangerouslySetInnerHTML={{ __html: dessin }}
    />
  );
}

/** Le logo avec le nom à côté. */
export function CaptenLogo({
  size = 22,
  className,
  showName = true,
}: {
  size?: number;
  className?: string;
  showName?: boolean;
}) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <CaptenMark size={size} />
      {showName && (
        <span
          className="font-extrabold tracking-[-0.02em]"
          style={{
            fontFamily: "var(--cap-font-display)",
            fontSize: `${size * 0.9}px`,
            lineHeight: 1,
          }}
        >
          CaptenTDB
        </span>
      )}
    </span>
  );
}
