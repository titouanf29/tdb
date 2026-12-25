/**
 * Ce que dit la dernière bougie d'un actif, selon que son marché cote ou non.
 *
 * Née d'une confusion réelle : un utilisateur a vu le graphique d'Apple
 * s'arrêter le vendredi 18 septembre à 22 h et en a conclu que les données
 * étaient cassées. Elles ne l'étaient pas — c'était le week-end. La preuve
 * tenait dans une autre ligne du même relevé : au même instant, la dernière
 * bougie de BTC-USD datait d'une heure, parce que la crypto cote le dimanche.
 *
 * Le pipeline allait bien. Ce qui manquait, c'est que l'écran ne disait rien.
 * Un graphique qui s'arrête deux jours plus tôt sans un mot se lit comme une
 * panne, et aucun « graphique plus précis » n'y changerait quoi que ce soit :
 * rien ne s'échange le samedi.
 *
 * Ce module répond donc à la question que l'utilisateur se posait vraiment :
 * est-ce normal, et quand est-ce que ça repart.
 *
 * Les heures et les retards viennent de lib/seances.ts, place par place : une
 * action de Tokyo n'a ni l'horaire ni le retard d'une action de Mumbai.
 */

import {
  dateA, dateDeBougie, dureeDuJour, estOuvert, heureDeParis, minutesDeCotation, placesDe,
  prochainChangement, retardAnnonce,
} from "@/lib/seances";
import { typo } from "@/lib/typo";

export interface QuoteState {
  /** Le marché est-il ouvert en ce moment ? */
  open: boolean;
  /** « Ouvre demain à 9 h 00 », « Ferme dans 2 h 05 », ou vide. */
  until: string;
  /** La dernière bougie, formulée en français. */
  lastQuote: string;
  /**
   * Vrai quand l'écart est anormal MÊME en tenant compte de la fermeture :
   * c'est le seul cas où il y a lieu de s'inquiéter.
   */
  suspicious: boolean;
  /** Une phrase complète, prête à afficher. */
  sentence: string;
}

/** Durée d'une bougie, en minutes. */
function intervalMinutes(interval: string): number {
  const m = /^(\d+)(m|h|d|wk|mo)$/.exec(interval);
  if (!m) return 1440;
  const n = Number(m[1]);
  return n * ({ m: 1, h: 60, d: 1440, wk: 10080, mo: 43200 }[m[2]] ?? 1440);
}

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet",
  "août", "septembre", "octobre", "novembre", "décembre"];

/**
 * Combien de minutes de cotation peuvent passer sans nouvelle bougie.
 *
 * Trois bougies, et le retard annoncé de la place. Comptées en minutes de
 * COTATION : lue le matin à 9 h 10, une bougie de la veille à 17 h 25 n'a que
 * quinze minutes de Bourse, et l'écran criait pourtant au retard chaque matin,
 * le lundi sur les bougies du jour, et pendant la pause de l'or.
 */
function tolerance(symbol: string, mins: number): number {
  if (mins < 1440) return Math.max(mins * 3, 20) + retardAnnonce(symbol);
  const seancesParBougie = mins < 10080 ? 1 : mins < 43200 ? 5 : 21;
  return 3 * seancesParBougie * dureeDuJour(placesDe(symbol));
}

export function quoteState(
  symbol: string,
  lastBarMs: number | null,
  interval: string
): QuoteState {
  const places = placesDe(symbol);
  const maintenant = Date.now();
  const open = estOuvert(places, maintenant);
  const until = typo(prochainChangement(places, maintenant));
  const suite = until ? ` ${until}.` : "";

  if (!lastBarMs) {
    return { open, until, lastQuote: "", suspicious: false,
      sentence: `Marché ${open ? "ouvert" : "fermé"}.${suite}` };
  }

  const mins = intervalMinutes(interval);

  /*
   * Ce que désigne l'horodatage d'une bougie dépend de son unité, et
   * l'ignorer produit une phrase fausse.
   *
   * Une bougie hebdomadaire porte la date de son PREMIER jour : en horizon
   * long, la dernière bougie de vendredi 18 s'annonçait « dernière cotation
   * lundi 14 septembre à 00:00 ». Littéralement exact, et trompeur — ça se
   * lit comme « plus rien ne cote depuis lundi » alors que la semaine
   * entière est dedans.
   *
   * L'heure n'est donc citée que pour les unités intrajournalières, les
   * seules où elle désigne un instant de cotation.
   */
  const { jour, quantieme, mois, annee } =
    mins < 1440 ? dateA("Europe/Paris", lastBarMs) : dateDeBougie(places, lastBarMs);
  const lastQuote =
    mins < 1440
      ? `dernière bougie ${jour} ${quantieme} ${MOIS[mois]} à ${heureDeParis(lastBarMs)}`
      : mins < 10080
        ? `dernière séance ${jour} ${quantieme} ${MOIS[mois]}`
        : mins < 43200
          ? `dernière bougie\u00a0: semaine du ${quantieme} ${MOIS[mois]}`
          : `dernière bougie\u00a0: ${MOIS[mois]} ${annee}`;

  const suspicious = open && minutesDeCotation(places, lastBarMs, maintenant) > tolerance(symbol, mins);

  const majuscule = lastQuote.charAt(0).toUpperCase() + lastQuote.slice(1);
  const attente = mins < 1440 ? retardAnnonce(symbol) : 0;
  const retard = attente ? ` Les cours ont jusqu’à ${attente} min de retard.` : "";
  const sentence = suspicious
    // Un jour férié n'est pas dans la table des séances : il se voit ici.
    ? `${majuscule}, alors que le marché devrait coter. Jour férié, actif peu échangé ou cours en retard.`
    : open
      ? `Marché ouvert, ${lastQuote}.${retard}${suite}`
      : `Marché fermé, ${lastQuote}.${suite} ` +
        `Le graphique s’arrête là tant que les échanges n’ont pas repris.`;

  return { open, until, lastQuote, suspicious, sentence };
}
