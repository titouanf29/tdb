import { Nord } from "@/components/design-system/Nord";

/** L'écran d'attente d'une page ou d'un bloc : Nord réfléchit, et une phrase dit ce qu'on attend. */
export function Attente({ label = "Un instant" }: { label?: string }) {
  return (
    <div className="attente" role="status">
      <Nord humeur="reflechit" taille={112} />
      <p>{label}…</p>
    </div>
  );
}
