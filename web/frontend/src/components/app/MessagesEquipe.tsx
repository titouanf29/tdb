"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { equipeAPI, type AnnonceEquipe, type NouveauteEquipe } from "@/lib/api";
import { tenir } from "@/lib/typo";
import { pageCourante } from "./nav";

/**
 * Un mot de l'équipe : la nouveauté pas encore lue, sinon une annonce de moins de 30 jours pas encore masquée. Un seul à la
 * fois, et seulement sur les pages de « Mon espace » : il occuperait sinon le haut de chaque outil. (L'accueil est dans la
 * façade : c'est là qu'il doit revenir.)
 */

const MASQUEES = "tdb_annonces_masquees";
const FRAICHEUR = 30 * 86_400_000;

type Message =
  | { genre: "nouveaute"; n: NouveauteEquipe }
  | { genre: "annonce"; a: AnnonceEquipe };

function lireMasquees(uid: number): number[] {
  try { return JSON.parse(localStorage.getItem(`${MASQUEES}_${uid}`) || "[]"); } catch { return []; }
}

export function MessagesEquipe() {
  const { user } = useAuth();
  const ici = pageCourante(usePathname())?.onglet === "moi";
  const [message, setMessage] = useState<Message | null>(null);
  const [deplie, setDeplie] = useState(false);

  useEffect(() => {
    if (!user?.id) return;
    let fini = false;
    (async () => {
      const n = await equipeAPI.nouveaute().then((r) => r.changelog).catch(() => null);
      if (fini) return;
      if (n) { setMessage({ genre: "nouveaute", n }); return; }
      const masquees = lireMasquees(user.id);
      const liste = await equipeAPI.annonces().then((r) => r.broadcasts || []).catch(() => []);
      const a = liste.find((x) => !masquees.includes(x.id) && Date.now() - new Date(x.created_at).getTime() < FRAICHEUR);
      if (!fini && a) setMessage({ genre: "annonce", a });
    })();
    return () => { fini = true; };
  }, [user?.id]);

  if (!message || !user || !ici) return null;

  const fermer = () => {
    if (message.genre === "nouveaute") equipeAPI.nouveauteLue(message.n.id).catch(() => {});
    else {
      try { localStorage.setItem(`${MASQUEES}_${user.id}`, JSON.stringify([...lireMasquees(user.id), message.a.id].slice(-50))); } catch { /* */ }
    }
    setMessage(null);
  };

  const titre = message.genre === "nouveaute" ? message.n.title : message.a.title;
  const texte = tenir(message.genre === "nouveaute" ? message.n.content : message.a.message);
  const etiquette = message.genre === "nouveaute"
    ? `Nouveau sur CaptenTDB${message.n.version ? `, version ${message.n.version}` : ""}`
    : message.a.type === "warning" ? "À savoir" : message.a.type === "success" ? "Bonne nouvelle" : "Un mot de l’équipe";
  const long = texte.length > 260;

  return (
    <section className="cap-avis" aria-labelledby="message-equipe">
      <div className="min-w-0 flex-1">
        <p>{etiquette}</p>
        <h2 id="message-equipe" className="mt-1 text-[1.3125rem]">{titre}</h2>
        <p className="mt-1.5 max-w-[46rem] whitespace-pre-line">{long && !deplie ? `${texte.slice(0, 240).trimEnd()}…` : texte}</p>
        <div className="flex flex-wrap gap-x-6">
          {long && <button type="button" onClick={() => setDeplie((v) => !v)} className="cap-lien min-h-[44px]">{deplie ? "Réduire" : "Lire la suite"}</button>}
          <button type="button" onClick={fermer} className="cap-lien min-h-[44px]">J’ai lu</button>
        </div>
      </div>
      <button type="button" onClick={fermer} aria-label="Masquer ce message" className="cap-avis-fermer"><X aria-hidden className="h-5 w-5" /></button>
    </section>
  );
}
