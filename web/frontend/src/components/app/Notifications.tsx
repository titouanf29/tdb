"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, X } from "lucide-react";
import { communityAPI, type UserNotification } from "@/lib/api";
import { Lien } from "./Lien";

/** La cloche. Relue toutes les 90 secondes quand l'onglet est visible, et tout de suite quand l'appareil en reçoit une. */
const PERIODE_MS = 90_000;

function depuis(iso: string): string {
  const ms = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "";
  const min = ms / 60000;
  if (min < 1) return "à l’instant";
  if (min < 60) return `il y a ${Math.round(min)} min`;
  const h = min / 60;
  if (h < 24) return `il y a ${Math.round(h)} h`;
  return `il y a ${Math.round(h / 24)} j`;
}

export function Notifications() {
  const [items, setItems] = useState<UserNotification[]>([]);
  const [nonLus, setNonLus] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const boite = useRef<HTMLDivElement>(null);

  const charger = useCallback(async () => {
    try {
      const d = await communityAPI.getNotifications();
      setItems(d.notifications || []);
      setNonLus(d.unread_count || 0);
    } catch { /* l'écran garde ce qu'il affiche */ }
  }, []);

  useEffect(() => {
    charger();
    let id: ReturnType<typeof setInterval> | null = null;
    const demarrer = () => {
      if (id) clearInterval(id);
      id = setInterval(() => { if (!document.hidden) charger(); }, PERIODE_MS);
    };
    const visibilite = () => { if (!document.hidden) charger(); };
    demarrer();
    document.addEventListener("visibilitychange", visibilite);
    // Une notification vient d'arriver sur l'appareil (public/sw.js) : la
    // cloche le montre tout de suite, sans attendre son prochain passage.
    const message = (e: MessageEvent) => { if (e.data?.type === "tdb-notification") charger(); };
    navigator.serviceWorker?.addEventListener("message", message);
    return () => {
      if (id) clearInterval(id);
      document.removeEventListener("visibilitychange", visibilite);
      navigator.serviceWorker?.removeEventListener("message", message);
    };
  }, [charger]);

  // À l'ouverture, le fil est relu : ce qu'on voit est l'état du moment.
  useEffect(() => { if (ouvert) charger(); }, [ouvert, charger]);

  // Un clic ailleurs referme : un panneau qui reste ouvert pendant qu'on
  // navigue recouvre ce qu'on essaie de lire.
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      if (boite.current && !boite.current.contains(e.target as Node)) setOuvert(false);
    };
    const echap = (e: KeyboardEvent) => { if (e.key === "Escape") setOuvert(false); };
    document.addEventListener("mousedown", dehors);
    document.addEventListener("keydown", echap);
    return () => {
      document.removeEventListener("mousedown", dehors);
      document.removeEventListener("keydown", echap);
    };
  }, [ouvert]);

  const toutLire = async () => {
    // L'affichage change tout de suite ; l'appel suit. Attendre le serveur
    // pour effacer une pastille donne l'impression d'un bouton mort.
    setNonLus(0);
    setItems((l) => l.map((n) => ({ ...n, is_read: 1 })));
    try { await communityAPI.markAllNotificationsRead(); } catch { /* ignore */ }
  };

  const effacer = async (n: UserNotification) => {
    setItems((l) => l.filter((x) => x.id !== n.id));
    if (!n.is_read) setNonLus((c) => Math.max(0, c - 1));
    try { await communityAPI.deleteNotification(n.id); } catch { charger(); }
  };

  const effacerLues = async () => {
    setItems((l) => l.filter((x) => !x.is_read));
    try { await communityAPI.clearReadNotifications(); } catch { charger(); }
  };

  const lire = async (n: UserNotification) => {
    if (n.is_read) return;
    setNonLus((c) => Math.max(0, c - 1));
    setItems((l) => l.map((x) => (x.id === n.id ? { ...x, is_read: 1 } : x)));
    try { await communityAPI.markNotificationRead(n.id); } catch { /* ignore */ }
  };

  return (
    <div className="relative" ref={boite}>
      <button
        type="button"
        onClick={() => setOuvert((v) => !v)}
        aria-label={nonLus ? `Notifications, ${nonLus} non lue${nonLus > 1 ? "s" : ""}` : "Notifications"}
        aria-expanded={ouvert}
        className="rond"
      >
        <Bell aria-hidden />
        {nonLus > 0 && <span className="compte-nb" aria-hidden>{nonLus > 9 ? "9+" : nonLus}</span>}
      </button>

      {ouvert && (
        <div role="dialog" aria-label="Notifications" className="volet cap-apparait">
          <div className="flex items-center justify-between gap-3 px-5 pt-4">
            <h2 className="text-[1.375rem]">Notifications</h2>
            {nonLus > 0 && <button type="button" onClick={toutLire} className="cap-lien min-h-[44px]">Tout marquer comme lu</button>}
          </div>
          {items.length === 0 ? (
            <p className="px-5 pb-2 pt-3" style={{ color: "var(--cap-ink-2)" }}>
              Rien pour le moment. La cloche sonne quand une alerte de prix se déclenche, quand une position se ferme toute seule, ou quand l’équipe vous répond.
            </p>
          ) : (
            <ul className="mt-2">
              {items.map((n) => {
                const corps = (
                  <>
                    <span className="flex items-baseline gap-2">
                      {!n.is_read && <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: "var(--corail)" }} />}
                      <b>{n.title}{!n.is_read && <span className="sr-only"> (non lue)</span>}</b>
                    </span>
                    <span className="mt-0.5 block leading-snug" style={{ color: "var(--cap-ink-2)" }}>{n.message}</span>
                    <span className="mt-1 block text-[0.9375rem]" style={{ color: "var(--cap-ink-3)" }}>{depuis(n.created_at)}</span>
                  </>
                );
                const classe = "block w-full py-3 pl-5 pr-14 text-left transition-colors hover:bg-[color:var(--cap-surface-2)]";
                return (
                  <li key={n.id} className="relative" style={{ borderTop: "1px solid var(--cap-line)" }}>
                    {n.link
                      ? <Lien href={n.link} onClick={() => { lire(n); setOuvert(false); }} className={classe}>{corps}</Lien>
                      : <button type="button" onClick={() => lire(n)} className={classe}>{corps}</button>}
                    <button type="button" onClick={() => effacer(n)} aria-label={`Effacer\u00a0: ${n.title}`}
                      className="absolute right-1.5 top-1.5 grid h-11 w-11 place-items-center rounded-full transition-colors hover:bg-[color:var(--cap-surface-3)]" style={{ color: "var(--cap-ink-3)" }}>
                      <X aria-hidden className="h-5 w-5" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <div className="flex flex-wrap items-center gap-x-6 px-5 pb-3 pt-1" style={items.length ? { borderTop: "1px solid var(--cap-line)" } : undefined}>
            <Lien href="/settings?section=notifications" onClick={() => setOuvert(false)} className="cap-lien inline-flex min-h-[44px] items-center">Choisir ce que je reçois</Lien>
            {items.some((n) => n.is_read) && <button type="button" onClick={effacerLues} className="cap-lien min-h-[44px]">Effacer les lues</button>}
          </div>
        </div>
      )}
    </div>
  );
}
