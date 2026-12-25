import Link from "next/link";
import { estFacade } from "./nav";

type Props = React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; ref?: React.Ref<HTMLAnchorElement> };

/**
 * Un lien interne. Les écrans de la façade (/, /espace, /visite, /login, /register) sont servis à part, pas par React :
 * on y va par un vrai chargement. `Link` irait d'abord les demander pour rien, à chaque affichage du lien.
 */
export function Lien({ href, ...reste }: Props) {
  // eslint-disable-next-line @next/next/no-html-link-for-pages, jsx-a11y/anchor-has-content
  return estFacade(href) ? <a href={href} {...reste} /> : <Link href={href} {...reste} />;
}
