import { CADRE_NOM, CADRE_SIGNE, VERSIONS, nom, signe } from "@/marque/logo";

/**
 * Le logo de CaptenTDB : le C de Capten est une boussole, et l'aiguille de Nord
 * en sort pour donner le cap.
 *
 * Le dessin vit dans `src/marque/logo.js`, le même que la façade et les icônes.
 * Les deux formes sont là, le nom entier et le C seul : la feuille de style
 * montre celle qui tient (« .logo-nom » et « .logo-signe » dans cadre.css). Les
 * lettres prennent la couleur du texte ; l'aiguille s'accorde au fond par
 * `--l-queue` et `--l-pointe` (nord.css).
 *
 * Il ne porte pas de nom pour les lecteurs d'écran : c'est au lien qui le
 * contient de le dire.
 */
export function CaptenLogo() {
  return (
    <>
      <svg className="logo-nom" viewBox={CADRE_NOM} aria-hidden dangerouslySetInnerHTML={{ __html: nom(VERSIONS.souple) }} />
      <svg className="logo-signe" viewBox={CADRE_SIGNE} aria-hidden dangerouslySetInnerHTML={{ __html: signe(VERSIONS.souple, true) }} />
    </>
  );
}
