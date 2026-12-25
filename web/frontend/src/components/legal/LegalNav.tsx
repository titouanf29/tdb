import { Bande, Lien } from "@/components/design-system";

/**
 * Le cadre des quatre pages légales : leur bandeau, leur sommaire, leurs
 * titres et leurs encadrés. Le texte des documents reste dans les pages, et il
 * ne se retouche pas ici. Le reste passe par le pont CSS `.cap-legal`.
 */

const PAGES = [
  { href: "/mentions-legales", label: "Mentions légales" },
  { href: "/politique-de-confidentialite", label: "Confidentialité" },
  { href: "/cgu", label: "CGU" },
  { href: "/cgv", label: "CGV" },
] as const;

export function LegalEntete({ current, titre, sous, marques }: {
  current: (typeof PAGES)[number]["href"]; titre: React.ReactNode; sous: React.ReactNode;
  /** Le texte de référence, la version, la date. */
  marques: React.ReactNode[];
}) {
  return (
    <Bande
      fil={
        <nav aria-label="Documents légaux" className="contents">
          {PAGES.map((p) => <Lien key={p.href} href={p.href} aria-current={p.href === current ? "page" : undefined}>{p.label}</Lien>)}
        </nav>
      }
      titre={titre}
      sous={sous}
    >
      <p className="mt-3 flex flex-wrap gap-x-5 font-semibold">{marques.map((m, i) => <span key={i}>{m}</span>)}</p>
    </Bande>
  );
}

export function LegalSommaire({ titre, toc }: { titre: React.ReactNode; toc: { id: string; label: string }[] }) {
  return (
    <nav className="legal-sommaire" aria-labelledby="legal-sommaire">
      <h2 id="legal-sommaire" className="cap-encart-titre">{titre}</h2>
      <ol>
        {toc.map(({ id, label }, i) => (
          <li key={id}><a href={`#${id}`} className="flex"><span className="w-7 flex-none tabular-nums">{i + 1}.</span><span>{label}</span></a></li>
        ))}
      </ol>
    </nav>
  );
}

export function LegalSectionTitle({ num, title, id }: { num: string; title: string; id: string }) {
  return (
    <h2 id={id} className="flex scroll-mt-28 gap-3">
      <span className="flex-none tabular-nums" style={{ color: "var(--cap-amber-ink)" }}>{num}</span>
      <span>{title}</span>
    </h2>
  );
}

/** Un encadré : fond dilué, encre pleine. Il se lit en entier, sa couleur dit seulement de quoi il parle. */
const FONDS = { info: "#DDECEA", warning: "#FBE7C2", success: "#DDEFE4", danger: "#FBE3E5" };

export function InfoBox({ children, variant = "info" }: { children: React.ReactNode; variant?: keyof typeof FONDS }) {
  return <div className="rounded-[22px] px-5 py-4" style={{ backgroundColor: FONDS[variant], color: "var(--cap-ink)" }}>{children}</div>;
}

export function Dl({ items }: { items: { label: string; value: React.ReactNode }[] }) {
  return (
    <dl className="space-y-2">
      {items.map(({ label, value }) => (
        <div key={label} className="flex flex-col gap-0.5 text-[0.9rem] sm:flex-row sm:gap-3">
          <dt
            className="min-w-[160px] shrink-0 font-medium"
            style={{ color: "var(--cap-ink)" }}
          >
            {label}
          </dt>
          <dd style={{ color: "var(--cap-ink-2)" }}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
