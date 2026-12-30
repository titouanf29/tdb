/**
 * CE QUI NE DÉPEND PAS DE L'ÉDITEUR.
 *
 * L'identité de l'éditeur, son statut, le prix et l'ouverture de la vente
 * viennent du serveur (backend api/legal.py, variables EDITEUR_*), lus par
 * `lib/legal-serveur.ts` pour les pages légales et par `/api/premium/status`
 * pour la page Premium. Une seule source : rien à changer à deux endroits.
 *
 * La règle : éditer un site à titre non professionnel autorise le pseudonyme
 * (LCEN, art. 6 III 2°) ; vendre un abonnement de façon habituelle demande une
 * immatriculation et l'identité complète. Le serveur garde la vente fermée
 * tant que tout n'est pas en place.
 */

/** La version des CGU affichée sur /cgu, et enregistrée avec l'accord donné à
 *  l'inscription. À changer ici quand le texte change. */
export const VERSION_CGU = "1.2";

/** L'hébergeur, à publier dans tous les cas — c'est la contrepartie du pseudonyme. */
export const HEBERGEUR = {
  societe: "Railway Corp.",
  adresse: "548 Market St, PMB 68956, San Francisco, CA 94104, États-Unis",
  site: "https://railway.app",
};

/**
 * La phrase qui explique l'état actuel, là où l'utilisateur la rencontre.
 * Dire « indisponible » sans dire pourquoi laisse croire à une panne.
 */
export const PHRASE_OFFRE_FERMEE =
  "L'abonnement Premium n'est pas encore ouvert : aucun paiement n'est " +
  "perçu et aucune donnée bancaire n'est collectée. En attendant, tous les " +
  "comptes ont gratuitement l'accès décrit ci-dessous.";
