"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { analysisAPI, type ScanIntent } from "@/lib/api";
import { Text, DUR, EASE } from "@/components/design-system";

/**
 * Dire ce qu'on cherche, en français.
 *
 *   « J'ai 4 h devant moi, trouve-moi un trade en long ou short »
 *   « J'aimerais une opportunité sur 4 semaines »
 *
 * Ces deux phrases ne parlent pas de la même durée — l'une dit combien de
 * temps on peut surveiller, l'autre combien de temps on veut porter — et
 * c'est le serveur qui fait la différence (voir _intent.py).
 *
 * CE QUI A ÉTÉ COMPRIS EST AFFICHÉ, PAS APPLIQUÉ EN SILENCE. L'écran montre
 * ligne par ligne ce qu'il a lu, et les réglages restent modifiables à la
 * main juste en dessous. Un réglage posé sans qu'on sache d'où il sort est
 * pire qu'un réglage qu'on aurait mis soi-même : on ne peut ni le vérifier
 * ni le reprendre. C'est aussi ce qui rend la boîte honnête quand elle ne
 * comprend rien — elle le dit, au lieu de lancer un scan au hasard.
 *
 * La lecture est déclenchée à la frappe, avec un délai : analyser à chaque
 * caractère ferait clignoter l'interprétation pendant qu'on écrit encore.
 */

const EXEMPLES = [
  "J’ai 4 h devant moi, à l’achat ou à la vente",
  "Une opportunité sur 4 semaines en Europe et aux États-Unis",
  "À la vente sur la crypto cette semaine",
  "Les meilleures configurations sur 3 mois",
];

export function IntentBox({
  onApply,
}: {
  /** Appelé quand l'utilisateur valide ce qui a été compris. */
  onApply: (intent: ScanIntent) => void;
}) {
  const [texte, setTexte] = useState("");
  // La lecture, avec la phrase dont elle vient : le champ peut avoir changé
  // entre-temps, et appliquer la lecture d'avant poserait d'autres réglages.
  const [lecture, setLecture] = useState<{ phrase: string; intent: ScanIntent } | null>(null);
  const [applique, setApplique] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const derniere = useRef("");
  const lu = lecture?.intent ?? null;

  const lire = useCallback(async (phrase: string): Promise<ScanIntent | null> => {
    derniere.current = phrase;
    if (!phrase.trim()) { setLecture(null); return null; }
    const intent = await analysisAPI.readScanIntent(phrase).catch(() => null);
    // Une réponse arrivée en retard ne remplace pas celle d'une phrase plus récente.
    if (derniere.current !== phrase) return null;
    setLecture(intent ? { phrase, intent } : null);
    return intent;
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    setApplique(false);
    timer.current = setTimeout(() => lire(texte), 450);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [texte, lire]);

  const valider = async () => {
    let intent = lecture?.phrase === texte ? lecture.intent : null;
    if (!intent) {
      if (timer.current) clearTimeout(timer.current);
      intent = await lire(texte);
    }
    if (!intent?.recognised) return;
    onApply(intent);
    setApplique(true);
  };

  return (
    <div>
      <label htmlFor="scan-phrase" className="font-semibold">Dites-le en une phrase</label>

      <textarea
        id="scan-phrase"
        value={texte}
        onChange={(e) => setTexte(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); valider(); }
        }}
        rows={2}
        maxLength={400}
        placeholder="J’ai 4 h devant moi, à l’achat ou à la vente…"
        className="cap-champ mt-2 resize-y !py-3.5"
      />

      {/* Les exemples, tant que le champ est vide. Une boîte de texte libre
          sans exemple ne dit pas ce qu'elle sait lire. */}
      {!texte && (
        <div className="mt-3 flex flex-wrap gap-2">
          {EXEMPLES.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => setTexte(e)}
              className="cap-pastille"
            >
              {e}
            </button>
          ))}
        </div>
      )}

      <AnimatePresence initial={false}>
        {texte.trim() && lu && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: DUR.base, ease: EASE }}
            className="overflow-hidden"
          >
            <div className="pt-3">
              {lu.recognised ? (
                <>
                  <Text size="small">Voici ce que je comprends&nbsp;:</Text>
                  <ul className="mt-1.5 space-y-1">
                    {lu.understood.map((u, i) => (
                      <motion.li
                        key={u}
                        initial={{ opacity: 0, x: -6 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: DUR.quick, ease: EASE, delay: i * 0.06 }}
                        className="font-semibold"
                      >
                        {u}
                      </motion.li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    onClick={valider}
                    disabled={applique}
                    data-btn={applique ? "secondary" : "primary"} data-taille="sm" className="mt-3"
                  >
                    {applique ? <><Check className="h-5 w-5" /> Appliqué</> : "Appliquer ces réglages"}
                  </button>
                </>
              ) : (
                <Text size="small">
                  Je n’ai rien reconnu dans cette phrase. Précisez une durée
                  («&nbsp;sur 3 semaines&nbsp;»), un sens («&nbsp;à l’achat&nbsp;», «&nbsp;à la vente&nbsp;») ou une zone
                  («&nbsp;Europe&nbsp;», «&nbsp;crypto&nbsp;»), ou réglez directement ci-dessous.
                </Text>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
