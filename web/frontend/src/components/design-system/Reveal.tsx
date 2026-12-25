"use client";

import { motion } from "framer-motion";
import { reveal, transition, VIEWPORT, DUR } from "./motion";
import { useAnimationsEnabled } from "./useAnimationsEnabled";
import { useMouvementReduit } from "./useMouvementReduit";

/** Un bloc qui paraît quand on arrive dessus, une seule fois. */
export function Reveal({
  children,
  delay = 0,
  className,
  as = "div",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
  as?: "div" | "li" | "span";
}) {
  const reduce = useMouvementReduit();
  // The same switch the weather reads. A control named "couper les
  // animations" has to cut the entrances too, or it is lying.
  const [anim] = useAnimationsEnabled();
  const Comp = motion[as];

  // L'état final, posé explicitement. Le premier rendu se fait toujours avec
  // effets (le réglage n'est lu qu'ensuite) ; rendre simplement <Comp> sans
  // animation laissait l'élément figé à son état caché — des écrans entiers
  // restaient vides pour qui avait coupé les animations.
  if (reduce || !anim) return <Comp className={className} variants={reveal} initial={false} animate="shown" transition={{ duration: 0 }}>{children}</Comp>;

  return (
    <Comp
      className={className}
      variants={reveal}
      initial="hidden"
      whileInView="shown"
      viewport={VIEWPORT}
      transition={transition(DUR.base, delay)}
    >
      {children}
    </Comp>
  );
}
