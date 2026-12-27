"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BoutonTenir, ChiffreTenir, ChoixTenir, LienTenir, ResultatTenir, dollars, nombre, useAnimeTenir } from "./ElementsTenir";

/**
 * Une séance de trading, en quatre moments où l’émotion pousse à sortir du
 * plan : le FOMO, le bon trade qui perd, la revanche, l’ennui. On décide, la
 * séance répond honnêtement, et le journal se remplit au fur et à mesure.
 * Compte de 2 000 $, 1 % de risque (20 $), 0,10 lot sur l’euro-dollar
 * (1 pip = 1 $), un spread de 1 pip (1 $ par trade).
 */

type Choix = {
  texte: string;
  /** Gain ou perte, écart entre achat et vente compris. */
  resultat: number;
  trades: number;
  conforme: boolean;
  fait: string;
  ressenti: string;
  commentaire: string;
};
type Moment = { heure: string; situation: (perdu: boolean) => string; choix: Choix[] };

const MOMENTS: Moment[] = [
  {
    heure: "9 h 10",
    situation: () => "L’euro-dollar vient de s’envoler en dix minutes, sans vous. Sur les réseaux, tout le monde en parle. Votre plan dit\u00a0: acheter seulement sur un retour au support, avec un stop de 20 pips.",
    choix: [
      { texte: "J’achète tout de suite, avant qu’il soit trop tard.", resultat: -26, trades: 1, conforme: false, fait: "Acheté en pleine envolée, sans stop", ressenti: "Peur de rater le train", commentaire: "Vous achetez presque au sommet. Le prix redescend de 25 pips, vous paniquez et coupez\u00a0: −25 $, plus 1 $ d’écart entre achat et vente. C’est la peur de rater le train\u00a0: sauter dedans sans plan, juste avant qu’il ralentisse." },
      { texte: "Je le laisse partir. J’attends mon signal.", resultat: 0, trades: 0, conforme: true, fait: "Rien\u00a0: pas de signal", ressenti: "Un peu de frustration", commentaire: "C’est frustrant de regarder un train partir. Mais un train parti, on le laisse partir\u00a0: il y en aura d’autres. Et celui-ci redescend justement de 25 pips dans l’heure." },
    ],
  },
  {
    heure: "10 h 30",
    situation: () => "Le prix revient sur le support et une bougie le rejette\u00a0: c’est exactement votre signal. Votre plan\u00a0: acheter, stop 20 pips plus bas (20 $), objectif 40 pips plus haut.",
    choix: [
      { texte: "J’achète, comme prévu, avec le stop.", resultat: -21, trades: 1, conforme: true, fait: "Signal du plan, stop à 20 pips\u00a0: stop touché", ressenti: "Déçu, mais calme", commentaire: "Le stop est touché\u00a0: −20 $, plus 1 $ d’écart. C’était pourtant une bonne position\u00a0: elle suivait le plan, et la perte est celle que vous aviez décidée. Une bonne position peut perdre\u00a0; ce qui compte, c’est la somme de beaucoup d’entre elles." },
      { texte: "J’achète, mais sans stop, pour ne pas être sorti trop tôt.", resultat: -46, trades: 1, conforme: false, fait: "Signal du plan, mais sans stop", ressenti: "Espoir, puis angoisse", commentaire: "Le prix casse le support et descend de 45 pips avant que vous ne coupiez\u00a0: −45 $, plus 1 $ d’écart. Plus du double de la perte prévue, pour le même signal." },
      { texte: "Je n’ose pas\u00a0: et si je perdais\u00a0?", resultat: 0, trades: 0, conforme: false, fait: "Signal du plan, non pris", ressenti: "Peur de perdre", commentaire: "Cette fois, l’hésitation vous évite une perte. Mais un plan qu’on suit seulement quand on le sent n’est plus un plan\u00a0: la prochaine fois, ce sera peut-être le gain qui manque." },
    ],
  },
  {
    heure: "10 h 45",
    situation: (perdu) => perdu
      ? "Vous êtes dans le rouge sur la journée. Le prix repart, et une petite voix dit\u00a0: «\u00a0reprends une position, trois fois plus grosse (0,30 lot), et tu effaces tout\u00a0»."
      : "Vous n’avez rien gagné ce matin, et le prix bouge sans vous. Une petite voix dit\u00a0: «\u00a0prends une grosse position (0,30 lot), tu as assez attendu\u00a0».",
    choix: [
      { texte: "Je reprends tout de suite, en 0,30 lot.", resultat: -63, trades: 1, conforme: false, fait: "Position hors plan, 0,30 lot", ressenti: "Colère, envie de se refaire", commentaire: "Aucun signal, et trois fois la taille\u00a0: 1 pip vaut maintenant 3 $. Le prix recule de 20 pips\u00a0: −60 $, plus 3 $ d’écart. C’est la revanche\u00a0: vous suivez votre colère, pas votre plan, et la perte grandit." },
      { texte: "Je coupe l’écran dix minutes et j’écris dans mon journal.", resultat: 0, trades: 0, conforme: true, fait: "Pause, journal écrit", ressenti: "Agacé, puis plus calme", commentaire: "La colère retombe en quelques minutes, une perte ne se rattrape pas en une seule position. Après une perte, la règle la plus simple\u00a0: une pause, jamais une position plus grosse." },
    ],
  },
  {
    heure: "14 h 00",
    situation: () => "Rien ne se passe depuis deux heures. Le marché est calme, aucun signal en vue. Vous vous ennuyez.",
    choix: [
      { texte: "Je prends quelques petites positions pour m’occuper.", resultat: -26, trades: 6, conforme: false, fait: "6 petites positions sans signal", ressenti: "Ennui, puis fatigue", commentaire: "Six positions sans raison\u00a0: trois petits gains, trois petites pertes, à peu près rien… sauf l’écart entre achat et vente, payé six fois (6 $), et deux erreurs de fatigue\u00a0: −26 $ au total. En faire trop a un prix\u00a0: chaque position coûte, et la fatigue fait faire des erreurs." },
      { texte: "Je ferme la plateforme\u00a0: pas de signal, pas de position.", resultat: 0, trades: 0, conforme: true, fait: "Plateforme fermée", ressenti: "Soulagé", commentaire: "Ne rien faire est une décision de trader. Le marché sera encore là demain, avec d’autres signaux." },
    ],
  },
];

export function SeanceTrader() {
  const anime = useAnimeTenir();
  const [reponses, setReponses] = useState<number[]>([]);
  const etape = reponses.length;
  const choisis = reponses.map((r, i) => MOMENTS[i].choix[r]);
  const total = choisis.reduce((a, c) => a + c.resultat, 0);
  const trades = choisis.reduce((a, c) => a + c.trades, 0);
  const conformes = choisis.filter((c) => c.conforme).length;
  const [vu, setVu] = useState(true);
  const fini = etape >= MOMENTS.length && vu;
  const dernier = choisis[choisis.length - 1];

  const choisir = (j: number) => { setReponses((r) => [...r, j]); setVu(false); };

  return (
    <div>
      <div className="flex flex-wrap gap-x-8 gap-y-3 border-b pb-3" style={{ borderColor: "var(--cap-line)" }}>
        <ChiffreTenir valeur={`${nombre(2000 + total)} $`} legende="Votre compte (départ 2 000 $)" />
        <ChiffreTenir valeur={dollars(total)} legende="La séance" couleur={total < 0 ? "var(--cap-down)" : undefined} />
        <ChiffreTenir valeur={String(trades)} legende={trades > 1 ? "Positions" : "Position"} />
      </div>

      <div className="mt-4" aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          {!vu && dernier ? (
            <motion.div key={`c${etape}`} initial={anime ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} exit={anime ? { opacity: 0, y: -8 } : undefined} transition={{ duration: 0.25 }}>
              <p className="text-[0.95rem] italic" style={{ fontFamily: "var(--cap-font-display)", color: "var(--cap-amber-ink)" }}>{MOMENTS[etape - 1].heure}, ce qui se passe</p>
              <p className="mt-1 text-[1rem] leading-relaxed" style={{ color: "var(--cap-ink)" }}>
                <b style={{ color: dernier.resultat < 0 ? "var(--cap-down)" : "var(--cap-ink)" }}>{dernier.resultat === 0 ? "0 $." : `${dollars(dernier.resultat)}.`}</b>{" "}{dernier.commentaire}
              </p>
              <p className="mt-2 text-[0.92rem]" style={{ color: dernier.conforme ? "var(--cap-up)" : "var(--cap-down)" }}>
                {dernier.conforme ? "Conforme au plan." : "Hors du plan."}
              </p>
              <div className="mt-3">
                <BoutonTenir onClick={() => setVu(true)}>{etape < MOMENTS.length ? "Continuer la séance" : "Fin de la séance"}</BoutonTenir>
              </div>
            </motion.div>
          ) : !fini ? (
            <motion.div key={`m${etape}`} initial={anime ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} exit={anime ? { opacity: 0, y: -8 } : undefined} transition={{ duration: 0.25 }}>
              <p className="text-[0.95rem] italic" style={{ fontFamily: "var(--cap-font-display)", color: "var(--cap-amber-ink)" }}>{MOMENTS[etape].heure} ({etape + 1} sur {MOMENTS.length})</p>
              <p className="mt-1 text-[1rem] leading-relaxed" style={{ color: "var(--cap-ink)" }}>{MOMENTS[etape].situation(total < 0)}</p>
              <div role="group" aria-label="Votre décision" className="mt-3 grid gap-2">
                {MOMENTS[etape].choix.map((c, j) => <ChoixTenir key={j} onClick={() => choisir(j)}>{c.texte}</ChoixTenir>)}
              </div>
            </motion.div>
          ) : (
            <motion.div key="fin" initial={anime ? { opacity: 0, y: 8 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }}>
              <ResultatTenir>
                <p className="text-[1.1rem] font-semibold" style={{ fontFamily: "var(--cap-font-display)", color: "var(--cap-ink)" }}>
                  {conformes === MOMENTS.length ? "Une séance tenue de bout en bout." : `${conformes} décision${conformes > 1 ? "s" : ""} sur ${MOMENTS.length} conforme${conformes > 1 ? "s" : ""} au plan.`}
                </p>
                <p className="mt-1">
                  {conformes === MOMENTS.length
                    ? "Une seule perte, de 21 $, celle que le plan avait prévue\u00a0: c’est une bonne séance, même dans le rouge. Le résultat d’un jour ne juge pas un trader\u00a0; sa discipline, si."
                    : `La séance finit à ${dollars(total)}. Une séance où l’on suit tout le plan finit ici à −21 $\u00a0: tout le reste vient des émotions. Relisez la colonne «\u00a0ressenti\u00a0»\u00a0: c’est elle qui explique les pertes.`}
                </p>
              </ResultatTenir>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {choisis.length > 0 && (
        <div className="mt-6">
          <p className="mb-2 text-[1rem] font-semibold" style={{ fontFamily: "var(--cap-font-display)", color: "var(--cap-ink)" }}>Le journal de la séance</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] border-collapse text-[0.92rem]">
              <thead>
                <tr>{["Heure", "Ce que j’ai fait", "Ce que j’ai ressenti", "Résultat"].map((h) => (
                  <th key={h} className="border-b-2 px-2 py-1.5 text-left font-semibold" style={{ borderColor: "var(--cap-line-strong)", color: "var(--cap-ink)" }}>{h}</th>
                ))}</tr>
              </thead>
              <tbody>
                {choisis.map((c, i) => (
                  <motion.tr key={i} initial={anime ? { opacity: 0, x: -10 } : false} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3 }}>
                    <td className="whitespace-nowrap border-b px-2 py-2 align-top" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-3)" }}>{MOMENTS[i].heure}</td>
                    <td className="border-b px-2 py-2 align-top" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-2)" }}>{c.fait}</td>
                    <td className="border-b px-2 py-2 align-top italic" style={{ borderColor: "var(--cap-line)", color: "var(--cap-ink-2)" }}>{c.ressenti}</td>
                    <td className="border-b px-2 py-2 align-top tabular-nums" style={{ borderColor: "var(--cap-line)", color: c.resultat < 0 ? "var(--cap-down)" : "var(--cap-ink-2)" }}>{c.resultat === 0 ? "0 $" : dollars(c.resultat)}</td>
                  </motion.tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {etape > 0 && (
        <div className="mt-2">
          <LienTenir onClick={() => { setReponses([]); setVu(true); }}>Recommencer la séance</LienTenir>
        </div>
      )}
    </div>
  );
}
