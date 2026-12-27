import type { LeconSerie } from "../types";
import { CalculFrais } from "@/components/cours/outils/CalculFrais";
import { CompareComptes } from "@/components/cours/outils/CompareComptes";

const lecon: LeconSerie = {
  numero: 21,
  accroche: "L’écart entre achat et vente n’est pas votre seul coût. Deux autres frais se cachent sur votre ticket.",
  promesse: "À la fin de cette leçon, vous saurez lire la commission et les frais de nuit, compter les nuits d’une position, et calculer ce que coûte vraiment une position gardée plusieurs jours.",
  parties: [{
    titre: "",
    blocs: [
      { t: "h", texte: "Trois frais, pas un seul" },
      { t: "p", html: "Vous connaissez déjà l’écart entre le prix d’achat et le prix de vente, payé à chaque position (leçon 16). Mais sur le relevé d’une position, deux autres lignes apparaissent souvent : la <b>commission</b> et les <b>frais de nuit</b>. Pris un par un, ce sont de petits montants. Additionnés, sur une position de plusieurs jours, ils peuvent manger une bonne part de ce que vous risquez." },
      {
        t: "tableau",
        entetes: ["Le frais", "Quand on le paie", "Sur 0,10 lot, dans nos exemples"],
        lignes: [
          ["L’écart", "Une fois, à l’entrée", "0,30 $ (0,3 pip)"],
          ["La commission", "À l’entrée et à la sortie, sur certains comptes", "0,70 $ (7 $ par lot)"],
          ["Les frais de nuit", "Chaque nuit où la position reste ouverte", "0,80 $ par nuit"],
        ],
        legende: "Chiffres d’exemple pour l’euro-dollar, avec un compte en dollars. Chaque courtier a les siens.",
      },

      { t: "h", texte: "La commission" },
      { t: "p", html: "La <span class=\"mot\">commission</span> est un montant fixe prélevé à chaque position, en plus de l’écart. Tous les comptes n’en ont pas. Ceux qui en prennent offrent en échange <b>un écart plus serré</b>. C’est une autre façon de faire payer le même service." },
      {
        t: "exemple",
        html: "Une commission de <b>7 $ par lot</b>, aller-retour : la moitié en entrant (3,50 $), la moitié en sortant (3,50 $). Sur <b>0,10 lot</b>, un dixième : 0,35 $ à l’entrée, 0,35 $ à la sortie, <b>0,70 $</b> par position.",
      },
      { t: "p", html: "Alors, quel compte choisir ? Ça dépend des chiffres. L’astuce : <b>convertissez la commission en pips</b>. Sur l’euro-dollar, un lot gagne ou perd 10 $ par pip : 7 $ par lot, c’est donc 0,7 pip. Un compte à 0,3 pip d’écart plus 7 $ de commission coûte comme un écart de 1 pip." },
      {
        t: "outil",
        titre: "Standard ou à commission ?",
        consigne: "Changez l’écart du compte standard et votre nombre de positions par mois, et regardez lequel coûte le moins.",
        el: <CompareComptes />,
      },

      { t: "h", texte: "Les frais de nuit" },
      { t: "p", html: "Les <span class=\"mot\">frais de nuit</span> (<em>swap</em>), ou frais de financement, tombent chaque soir. Si votre position est encore ouverte vers <b>23 h</b>, heure de Paris, au moment où le marché passe d’une journée à la suivante, vous payez une nuit. Une position ouverte et fermée dans la journée n’en paie aucune." },
      { t: "p", html: "D’où viennent-ils ? De l’écart entre les <b>taux d’intérêt</b> des deux monnaies. Acheter l’euro-dollar, c’est en quelque sorte détenir des euros financés par des dollars empruntés : vous touchez le taux de l’euro, vous payez celui du dollar. Si le taux du dollar est plus haut, la différence vous coûte chaque nuit. À la vente, c’est l’inverse." },
      { t: "p", html: "Selon le sens de votre position, ces frais sont donc <b>un coût, ou parfois un petit gain</b>. Parfois seulement : le courtier garde aussi sa marge, si bien que le sens qui reçoit reçoit peu, et que souvent les deux sens paient. Votre plateforme affiche les deux valeurs, celle de l’achat et celle de la vente (« swap acheteur », « swap vendeur »), dans la fiche de chaque actif. Elles changent avec les taux." },

      { t: "h", texte: "Le mercredi, trois nuits d’un coup" },
      { t: "p", html: "Sur les devises, la nuit du mercredi compte souvent <b>trois fois</b>. La raison est technique : les échanges de devises se règlent deux jours ouvrés plus tard. Une position gardée le mercredi soir se règle le lundi suivant, par-dessus le week-end : trois jours d’intérêts. Le week-end est donc payé le mercredi, et une semaine entière compte <b>sept nuits</b> pour cinq soirs. D’autres marchés (certains indices, par exemple) comptent plutôt trois fois le vendredi : vérifiez sur votre plateforme." },
      {
        t: "tableau",
        entetes: ["Le soir du…", "Nuits comptées"],
        lignes: [["Lundi", "1"], ["Mardi", "1"], ["Mercredi", "<b>3</b>"], ["Jeudi", "1"], ["Vendredi", "1"]],
        legende: "Une semaine complète : 7 nuits payées.",
      },

      { t: "h", texte: "Un exemple complet" },
      {
        t: "exemple",
        html: "Vous achetez <b>0,10 lot</b> d’euro-dollar le lundi, et vous fermez le jeudi.<br/>L’écart : 0,3 pip × 1 $ = <b>0,30 $</b>.<br/>La commission : <b>0,70 $</b>.<br/>Les frais de nuit : les soirs du lundi (1 nuit), du mardi (1) et du mercredi (3), soit <b>cinq nuits</b> à 0,80 $ : <b>4 $</b>.<br/>Total : 0,30 + 0,70 + 4 = <b>5 $</b>. Sur un risque de 20 $ (1 % de 2 000 $), c’est <b>un quart</b>.",
      },
      { t: "p", html: "Un quart du risque, c’est beaucoup : une position qui atteint un objectif de 20 $ ne rapporte plus que 15 $, et une position perdante coûte 25 $ au lieu de 20 $. Ici, ce sont surtout les nuits qui pèsent : fermée le lundi soir avant 23 h, la même position n’aurait coûté qu’un dollar." },
      {
        t: "outil",
        titre: "Ce que coûte vraiment votre position",
        consigne: "Réglez la taille, les frais, le sens, le jour d’ouverture et celui de fermeture. Regardez les nuits s’additionner, et la part du risque que les frais emportent.",
        el: <CalculFrais />,
      },

      { t: "h", texte: "Le bon réflexe" },
      {
        t: "liste",
        items: [
          "<b>Avant de choisir un compte</b>, comparez ses frais : l’écart moyen, la commission convertie en pips, les frais de nuit des actifs que vous suivez.",
          "<b>Pour une position de plusieurs jours</b>, comptez les nuits, sans oublier le mercredi, et ajoutez-les au coût.",
          "<b>Comparez les frais à votre risque</b> : s’ils en mangent une grosse part, l’objectif doit être plus loin, ou la position plus courte.",
        ],
      },
      { t: "piege", html: "<b>Oublier les frais de nuit sur une position qui dure.</b> 0,80 $ par nuit semble négligeable. Sur trois semaines, c’est 21 nuits : 16,80 $, presque tout le risque de 20 $. Une position qui « attend que ça remonte » pendant des semaines coûte, même quand le prix ne bouge pas. Et méfiez-vous des comptes présentés comme « sans frais » : les frais sont souvent ailleurs, dans un écart plus large ou des frais fixes." },
      {
        t: "qr", items: [
          { q: "Les frais changent-ils le calcul de la taille ?", r: "Un peu. La taille se calcule sur le stop (leçon 19). Pour une position de quelques heures, les frais restent petits. Pour une position de plusieurs jours, gardez une marge : retirez du risque les frais que vous prévoyez, puis divisez." },
          { q: "Y a-t-il des frais de nuit sur l’or et la crypto ?", r: "Avec un contrat sur la différence (CFD), oui : toute position à levier gardée la nuit en paie. Sur l’or, l’acheteur paie le plus souvent. Le montant figure dans la fiche de l’actif." },
          { q: "Pourquoi 23 h ?", r: "C’est l’heure, à Paris, où le marché des devises passe d’une journée de règlement à la suivante (17 h à New York). Elle bouge d’une heure quelques semaines par an, quand l’Europe et les États-Unis ne changent pas d’heure le même jour." },
        ],
      },
      { t: "nimbo", texte: "Sur la page de votre compte d’entraînement, chaque position clôturée affiche les frais payés. Comparez-les à ce que vous aviez risqué : c’est souvent une surprise.", humeur: "reflechit" },
    ],
  }],
  mots: [
    { terme: "Commission", en: "commission", def: "Un montant fixe prélevé à chaque position, en entrant et en sortant, sur certains comptes, contre un écart plus serré." },
    { terme: "Frais de nuit", en: "swap, rollover fee", def: "Ce que coûte (ou rapporte un peu) une nuit de position ouverte, tirés de l’écart de taux d’intérêt entre les deux monnaies." },
    { terme: "Position gardée la nuit", en: "overnight", def: "Une position encore ouverte au passage de 23 h : elle paie une nuit." },
    { terme: "Nuit du mercredi", en: "triple swap", def: "Elle est comptée trois fois, parce qu’elle couvre le week-end." },
    { terme: "Taux d’intérêt", en: "interest rate", def: "Le prix de l’argent dans une monnaie, fixé en partie par sa banque centrale. L’écart entre deux taux fait les frais de nuit." },
    { terme: "Frais de financement", en: "financing cost", def: "Le nom général du coût de garder une position à levier ouverte la nuit." },
  ],
  retenir: [
    "Une position paie l’<b>écart</b>, parfois une <b>commission</b>, et des <b>frais</b> chaque nuit.",
    "La commission se paie à l’entrée et à la sortie : 7 $ par lot, c’est <b>0,70 $ sur 0,10 lot</b>, soit 0,7 pip.",
    "Les frais de nuit tombent vers <b>23 h</b> et viennent de l’écart de taux d’intérêt : un coût, ou parfois un petit gain, selon le sens.",
    "Le <b>mercredi</b>, il compte souvent <b>trois fois</b> : le week-end est payé ce jour-là.",
    "0,10 lot du lundi au jeudi : 0,30 + 0,70 + 4 = <b>5 $</b>, un quart d’un risque de 20 $.",
    "Comparez les frais <b>avant de choisir un compte</b>, et comptez les nuits d’une position de plusieurs jours.",
  ],
  quiz: [
    { question: "Une commission de 7 $ par lot, aller-retour. Combien payez-vous sur 0,10 lot ?", options: ["0,70 $", "7 $", "0,07 $"], correct: 0, explanation: "0,10 lot, c’est un dixième de lot : 7 $ ÷ 10 = 0,70 $, la moitié à l’entrée, la moitié à la sortie." },
    { question: "Votre position est fermée à 18 h, le jour même de son ouverture. Combien de nuits payées ?", options: ["Aucune", "Une", "Trois"], correct: 0, explanation: "Les frais de nuit tombent vers 23 h. Une position fermée avant n’en paie pas." },
    { question: "D’où viennent les frais de nuit ?", options: ["D’une taxe de l’État", "De l’écart entre les taux d’intérêt des deux monnaies", "De l’écart entre achat et vente"], correct: 1, explanation: "Garder une paire la nuit revient à détenir une monnaie financée par l’autre : l’écart de taux, plus la marge du courtier, fait les frais de nuit." },
    { question: "Ouvert le lundi, fermé le jeudi. Combien de nuits sont comptées ?", options: ["Trois", "Quatre", "Cinq"], correct: 2, explanation: "Lundi soir 1, mardi soir 1, mercredi soir 3 : cinq nuits. Le mercredi paie le week-end." },
    { question: "Écart 0,30 $, commission 0,70 $, nuits 4 $ : quelle part d’un risque de 20 $ ?", options: ["Un dixième", "Un quart", "La moitié"], correct: 1, explanation: "0,30 + 0,70 + 4 = 5 $. 5 sur 20, c’est un quart du risque." },
  ],
  pratique: [
    { texte: "Regardez les frais payés sur vos positions clôturées.", href: "/wallet", bouton: "Ouvrir le compte d’entraînement" },
    { texte: "Notez dans votre journal le coût de chaque position gardée plusieurs jours.", href: "/journal", bouton: "Ouvrir le journal" },
  ],
};

export default lecon;
