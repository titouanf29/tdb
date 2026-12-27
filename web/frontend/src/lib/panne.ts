/**
 * Une page React qui casse, signalée à l'équipe : l'endroit et le message de l'erreur, jamais qui.
 * Le signalement lui-même est en tête de chaque page (src/facade/tete.js) ; ce que React rattrape ne lui
 * parvient pas tout seul, d'où cet appel.
 */
export const signalerPanne = (e?: Error) => {
  if (e && typeof window !== "undefined") (window as Window & { tdbPanne?: (e: Error) => void }).tdbPanne?.(e);
};
