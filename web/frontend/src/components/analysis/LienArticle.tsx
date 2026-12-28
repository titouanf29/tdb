import { ArrowUpRight } from "lucide-react";
import type { ArticleCite } from "@/lib/api";

/** Un titre appartient à son journal : on mène à l'article. L'écran nomme déjà le journal juste au-dessus ; qui écoute la page l'entend ici. */
export function LienArticle({ article, className = "" }: { article?: ArticleCite | null; className?: string }) {
  if (!article?.lien) return null;
  return (
    <a href={article.lien} target="_blank" rel="noopener noreferrer"
      className={`cap-lien inline-flex min-h-[44px] items-center gap-1 ${className}`}>
      Lire l’article
      <span className="sr-only"> ({article.journal}{article.langue === "en" ? ", en anglais" : ""}, nouvelle fenêtre)</span>
      <ArrowUpRight size={18} aria-hidden className="shrink-0" />
    </a>
  );
}

/** « CNBC et 2 autres rédactions », « CNBC seulement » ; sans nom connu, le compte seul. */
export function quiLeDit(article: ArticleCite | null | undefined, voix: number): string {
  const n = Math.max(0, voix - 1);
  if (!article?.journal) return voix > 1 ? `${voix} rédactions indépendantes` : "une seule rédaction";
  return n ? `${article.journal} et ${n > 1 ? `${n} autres rédactions` : "une autre rédaction"}` : `${article.journal} seulement`;
}
