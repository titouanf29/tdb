import { serie } from "../marche";
import type { LeconSerie } from "../types";
import { PiegeShort, SpreadVivant } from "@/components/cours/outils/SpreadVivant";

// L’euro-dollar autour de 1,1000, vu de très près (quelques pips).
const pres = serie([[0, 1.0997], [6, 1.0999], [12, 1.0996], [18, 1.1], [24, 1.0998], [30, 1.1], [36, 1.1003], [42, 1.1008]], { graine: 161, bruit: 0.0001, meche: 0.8 });
const IA = 30; // l’achat

const lecon: LeconSerie = {
  numero: 16,
  accroche: "Vous ouvrez une position… et vous êtes déjà en perte. Pourquoi ?",
  promesse: "À la fin de cette leçon, vous saurez lire les deux prix d’un marché, ce que vous coûte l’écart entre eux, quand il s’élargit, pourquoi il peut faire sauter le stop d’une vente, et comment en payer moins.",
  parties: [{
    titre: "",
    blocs: [
      { t: "h", texte: "Un prix sur le graphique, deux sur la plateforme" },
      { t: "p", html: "Sur le graphique, vous voyez un seul prix. Sur la plateforme, au moment de cliquer, il y en a <b>deux</b>. Le <span class=\"mot\">prix pour vendre</span> (<em>bid</em>) est le plus bas : c’est ce que vous touchez si vous <b>vendez</b>. Le <span class=\"mot\">prix pour acheter</span> (<em>ask</em>) est un peu plus haut : c’est ce que vous payez si vous <b>achetez</b>. Les deux bougent ensemble, en permanence." },
      { t: "p", html: "Pourquoi deux prix ? Parce que, en face de vous, quelqu’un (le courtier, ou un grand intermédiaire qu’on appelle teneur de marché) est prêt à vous acheter un peu moins cher et à vous vendre un peu plus cher. C’est ainsi qu’il est payé. Le graphique, lui, montre en général <b>le prix pour vendre</b>." },
      { t: "p", html: "La différence entre les deux, c’est l’<span class=\"mot\">écart</span> (<em>spread</em>). Ce n’est pas un détail d’affichage : c’est <b>un coût, que vous payez à chaque position</b>, gagnante ou perdante." },
      {
        t: "outil",
        titre: "Les deux prix, en direct",
        consigne: "Choisissez un moment de la journée et regardez l’écart vivre. Puis réglez le nombre de positions par jour : c’est l’addition.",
        el: <SpreadVivant />,
      },

      { t: "h", texte: "Une position démarre toujours en perte" },
      { t: "p", html: "Vous achetez au plus haut des deux prix. Mais votre position se compte au prix auquel vous pourriez la revendre tout de suite, le plus bas. <b>Dès l’ouverture, vous êtes en perte de l’écart.</b> Pour revenir à zéro, le prix doit d’abord monter d’autant : c’est votre <span class=\"mot\">seuil de rentabilité</span>." },
      {
        t: "scenes",
        titre: "Acheté au prix du haut, compté au prix du bas",
        scenes: [
          { legende: "Le graphique affiche <b>1,1000</b> : c’est le prix pour vendre.", cfg: { bougies: pres, jusqua: IA, unite: "minute" } },
          { legende: "La plateforme propose d’acheter à <b>1,1001</b>, un pip plus haut (0,0001, le petit pas du prix). Ce pip, c’est l’écart.", cfg: { bougies: pres, jusqua: IA, niveaux: [{ prix: 1.1001, label: "Pour acheter : 1,1001", couleur: "var(--cap-up)" }, { prix: 1.1, label: "Pour vendre : 1,1000", couleur: "var(--cap-down)" }], unite: "minute" } },
          { legende: "Vous achetez à 1,1001. Votre position vaut ce que vous en tireriez en la revendant tout de suite : 1,1000. Avec 0,10 lot, vous êtes à <b>moins 1 $</b>.", cfg: { bougies: pres, jusqua: IA, niveaux: [{ prix: 1.1001, label: "Votre achat 1,1001", couleur: "var(--cap-up)" }, { prix: 1.1, label: "Pour vendre : 1,1000", couleur: "var(--cap-down)" }], marques: [{ i: IA, type: "achat", prix: 1.1, label: "Acheté" }], unite: "minute" } },
          { legende: "Le prix pour vendre doit monter jusqu’à <b>1,1001</b> pour que vous soyez à zéro : c’est le seuil de rentabilité. Au-delà seulement, vous gagnez.", cfg: { bougies: pres, niveaux: [{ prix: 1.1001, label: "Seuil de rentabilité 1,1001", couleur: "var(--cap-ink)" }], marques: [{ i: IA, type: "achat", prix: 1.1 }], unite: "minute" } },
        ],
      },
      { t: "exemple", html: "Un écart de <b>1 pip</b> sur l’euro-dollar, 0,10 lot (1 $ par pip, leçon 17). Chaque position coûte <b>1 $</b> d’entrée de jeu. Si vous visez 20 pips, le prix doit en faire 21 pour vous rapporter 20 $. À la vente, c’est pareil : vous vendez au prix du bas, et vous rachèterez au prix du haut." },

      { t: "h", texte: "L’écart n’est pas fixe" },
      { t: "p", html: "Il dépend du nombre de gens qui échangent à ce moment-là. Beaucoup d’acheteurs et de vendeurs : les deux prix se serrent. Peu de monde : ils s’éloignent." },
      {
        t: "tableau",
        entetes: ["Le moment", "L’écart (ordre d’idée, euro-dollar)", "Pourquoi"],
        lignes: [
          ["Londres et New York ouverts (en France, de 14 h à 17 h 30 environ)", "Serré, autour de 1 pip", "Le plus de monde de la journée"],
          ["La nuit en Europe", "Plus large, 2 à 3 pips", "Peu d’échanges sur l’euro"],
          ["L’ouverture du lundi (dimanche soir en France)", "Large, parfois 5 pips et plus", "Les premiers échanges après le week-end"],
          ["Une annonce forte (emploi américain, taux)", "Très large, imprévisible", "Les intermédiaires se protègent"],
        ],
        legende: "Des ordres d’idée pour un compte de particulier : chaque courtier a les siens, à lire sur la plateforme.",
      },

      { t: "h", texte: "Le piège de la vente à découvert" },
      { t: "p", html: "Rappel de la leçon 15 : vendre à découvert (<em>short</em>), c’est vendre d’abord et racheter plus tard. Vous vendez au prix du bas, et vous <b>rachetez au prix du haut</b>. Votre stop se déclenche donc quand <b>le prix pour acheter</b> touche son niveau." },
      { t: "p", html: "Or le graphique montre le prix pour vendre. Si l’écart s’élargit d’un coup, le prix pour acheter peut toucher votre stop <b>sans que le graphique y soit monté</b>. Vous voyez le prix sous votre stop, et pourtant votre position est fermée." },
      {
        t: "outil",
        titre: "Le stop touché, et le graphique n’y est pas monté",
        consigne: "Une vente à 1,1000, un stop à 1,1020. Réglez la largeur de l’écart pendant l’annonce, et comparez les deux prix : celui du graphique, pour vendre, et celui pour acheter.",
        el: <PiegeShort />,
      },
      { t: "piege", html: "<b>Placer le stop d’une vente pile au-dessus d’un sommet du graphique.</b> Le graphique montre le prix pour vendre : le prix pour acheter monte plus haut, de tout l’écart, et de beaucoup plus pendant une annonce. Laissez de la marge au-dessus du sommet, et évitez de garder une vente avec un stop serré au moment d’une annonce forte." },

      { t: "h", texte: "En payer moins" },
      {
        t: "liste", items: [
          "<b>Choisissez les heures actives</b> : quand Londres et New York sont ouverts, l’écart est le plus serré.",
          "<b>Évitez les minutes autour d’une annonce</b> : l’écart s’y élargit et les prix sautent. L’agenda économique vous dit quand elles tombent.",
          "<b>Regardez l’écart avant de cliquer</b> : les deux prix sont affichés sur la plateforme. S’il est anormalement large, attendez.",
        ],
      },
      { t: "h", texte: "Plus de positions, plus de frais" },
      { t: "p", html: "L’écart se paie à chaque position. Celui qui fait des <span class=\"mot\">allers-retours très courts</span> (<em>scalping</em>), des dizaines par jour, pour quelques pips, le paie des dizaines de fois. Viser 5 pips avec 1 pip d’écart, c’est laisser <b>un cinquième</b> de chaque gain en frais." },
      { t: "exemple", html: "Un compte de <b>2 000 $</b>, 0,10 lot, 1 pip d’écart : <b>1 $ par position</b>. À 20 positions par jour, c’est <b>20 $ par jour</b>, et <b>400 $ sur un mois</b> de 20 jours de bourse : 20 % du compte, perdus avant d’avoir gagné quoi que ce soit." },
      { t: "qr", items: [
        { q: "Un courtier « sans commission » est-il gratuit ?", r: "Non. Il se paie dans l’écart. Un écart plus large remplace la commission : vous payez quand même, simplement c’est moins visible." },
        { q: "Pourquoi l’écart est-il plus large sur l’or ou les cryptos ?", r: "Il se mesure en prix : quelques dizaines de centimes sur l’or, parfois bien plus sur une crypto. Ce qui compte, c’est son poids par rapport au mouvement que vous visez." },
        { q: "L’écart compte-t-il si je garde mes positions longtemps ?", r: "Il pèse moins : payé une fois, il est petit à côté d’un mouvement de 100 pips. Mais garder une position la nuit a d’autres frais, que la leçon 21 détaille." },
      ] },
      { t: "nimbo", texte: "L’agenda des annonces, sur le site, donne celles de la semaine, avec leur heure. Jetez-y un œil avant d’ouvrir une position : c’est là que l’écart s’envole.", humeur: "pointe" },
    ],
  }],
  mots: [
    { terme: "Prix pour vendre", en: "bid", def: "Le prix auquel vous pouvez vendre, le plus bas des deux. C’est souvent lui que montre le graphique." },
    { terme: "Prix pour acheter", en: "ask, offer", def: "Le prix auquel vous pouvez acheter, un peu plus haut que l’autre." },
    { terme: "Écart", en: "spread", def: "La différence entre les deux prix : un coût payé à chaque position." },
    { terme: "Seuil de rentabilité", en: "break-even", def: "Le prix où une position revient à zéro, écart compris." },
    { terme: "Allers-retours très courts", en: "scalping", def: "Ouvrir et fermer sans arrêt, pour quelques pips : l’écart s’y paie à chaque fois." },
  ],
  retenir: [
    "Deux prix : un pour <b>vendre</b>, un pour <b>acheter</b>, un peu plus haut. Le graphique montre le premier.",
    "L’<b>écart</b> entre les deux est un coût payé à chaque position.",
    "Acheté au prix du haut, compté au prix du bas : <b>une position démarre en perte</b>, et le prix doit d’abord couvrir l’écart.",
    "L’écart est <b>serré</b> aux heures actives, <b>large</b> la nuit, à l’ouverture du lundi et pendant les annonces.",
    "Une vente à découvert se rachète au prix du haut : son stop peut sauter <b>sans que le graphique l’ait touché</b>.",
    "Plus de positions, plus de frais : c’est le piège des allers-retours très courts.",
  ],
  quiz: [
    { question: "Vous voulez acheter. À quel prix êtes-vous servi ?", options: ["Au plus bas des deux prix", "Au plus haut des deux prix", "Au milieu des deux"], correct: 1, explanation: "On achète au plus haut des deux prix, et on vend au plus bas. La différence, c’est l’écart." },
    { question: "Pour vendre, 1,1000 ; pour acheter, 1,1002. Avec 0,10 lot, un pip vaut 1 $. Vous achetez. Où en êtes-vous à l’ouverture ?", options: ["À zéro", "En perte de 2 $", "En gain de 2 $"], correct: 1, explanation: "Acheté à 1,1002, revendable à 1,1000 : 2 pips d’écart, soit 2 $ de perte dès le départ." },
    { question: "Quand l’écart est-il le plus serré ?", options: ["La nuit", "À l’ouverture du lundi", "Quand Londres et New York sont ouverts"], correct: 2, explanation: "C’est le moment où le plus de monde échange : les prix d’achat et de vente se serrent." },
    { question: "Votre vente à découvert a été fermée à son stop, mais le graphique n’y est jamais monté. Pourquoi ?", options: ["Un bug de la plateforme", "L’écart s’est élargi : le prix pour acheter a touché le stop", "L’objectif a été touché"], correct: 1, explanation: "Une vente se rachète au prix pour acheter. Le graphique montre l’autre prix : si l’écart s’ouvre, le stop peut être touché alors que le graphique reste dessous." },
    { question: "Pourquoi les allers-retours très courts coûtent-ils si cher ?", options: ["Parce qu’ils paient l’écart à chaque fois, pour de petits gains", "Parce que le courtier les interdit", "Parce qu’ils durent trop longtemps"], correct: 0, explanation: "Viser quelques pips en payant un pip à chaque fois, des dizaines de fois par jour : l’écart mange une grosse part des gains." },
  ],
  pratique: [
    { texte: "Repérez les annonces de la semaine et leur heure, pour éviter les écarts qui s’envolent.", href: "/macro", bouton: "Ouvrir l’agenda" },
    { texte: "Retrouvez ces mots, et leur nom anglais, dans le glossaire.", href: "/learn/glossaire", bouton: "Ouvrir le glossaire" },
  ],
};

export default lecon;
