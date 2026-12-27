// Une erreur du site lui-même, et non une réponse du serveur. Son texte (« e.replace is not a function ») n'aide personne : on dit une phrase,
// et l'erreur remonte au navigateur, où la page la signale à l'équipe (tete.js) et où les essais la voient.
const MOTEUR = [TypeError, ReferenceError, RangeError, SyntaxError];
export const remonter = (e) => { setTimeout(() => { throw e; }); };
/** Ce que l'on peut montrer d'une erreur : la phrase du serveur ou la nôtre, jamais celle du navigateur. */
export const enPhrase = (e, autre = 'Quelque chose n’a pas marché. Réessayez dans un instant.') => { if (!MOTEUR.some((x) => e instanceof x)) return e.message; remonter(e); return autre; };
