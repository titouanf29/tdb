"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  Video, Plus, Pencil, Download, Trash2, CheckCircle,
  Clock, Send, ChevronLeft, Loader2, AlertCircle, BarChart3,
  Lightbulb, TrendingUp, Film,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { adminAPI, contentFactoryAPI, ContentPiece, LibraryItem } from "@/lib/api";

const CATEGORY_LABELS: Record<string, { label: string; color: string }> = {
  indicator: { label: "Indicateur",  color: "text-[color:var(--cap-ink)]   bg-[color:var(--cap-surface-2)]   border-[color:var(--cap-line)]"   },
  concept:   { label: "Concept",     color: "text-[color:var(--cap-ink)] bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)]" },
  strategy:  { label: "Stratégie",   color: "text-[color:var(--cap-amber-ink)]  bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)]  border-[color:var(--cap-line)]"  },
  tip:       { label: "Conseil",     color: "text-[color:var(--cap-up)] bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border-[color:var(--cap-line)]" },
};

const STATUS_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string }> = {
  draft:     { label: "Brouillon",  icon: Clock,         color: "text-[color:var(--cap-ink-3)] bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)]" },
  ready:     { label: "Prêt",       icon: CheckCircle,   color: "text-[color:var(--cap-up)] bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border-[color:var(--cap-line)]" },
  published: { label: "Publié",     icon: Send,          color: "text-[color:var(--cap-ink)] bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)]" },
};

export default function ContentFactoryPage() {
  const router = useRouter();
  const [isAdmin,    setIsAdmin]    = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [pieces,     setPieces]     = useState<ContentPiece[]>([]);
  const [library,    setLibrary]    = useState<LibraryItem[]>([]);
  const [isLoading,  setIsLoading]  = useState(true);
  const [error,      setError]      = useState<string | null>(null);
  const [exporting,  setExporting]  = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [filter,     setFilter]     = useState<string>("all");

  useEffect(() => {
    adminAPI.checkAdmin()
      .then(r => { if (!r.is_admin) router.push("/"); else setIsAdmin(true); })
      .catch(() => router.push("/"))
      .finally(() => setIsChecking(false));
  }, [router]);

  const load = useCallback(async () => {
    if (!isAdmin) return;
    setIsLoading(true);
    try {
      const [pRes, lRes] = await Promise.all([
        contentFactoryAPI.getPieces(),
        contentFactoryAPI.getLibrary(),
      ]);
      setPieces(pRes.pieces);
      setLibrary(lRes.library);
    } catch (e: any) {
      setError(e.message || "Erreur de chargement");
    } finally {
      setIsLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => { load(); }, [load]);

  const handleExport = async (piece: ContentPiece) => {
    setExporting(piece.id);
    try {
      const safe = piece.topic.replace(/[^a-zA-Z0-9]/g, "_");
      await contentFactoryAPI.exportPiece(piece.id, `captentdb_${safe}.zip`);
    } catch (e: any) {
      setError(e.message || "Erreur export");
    } finally {
      setExporting(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Supprimer ce contenu\u00a0?")) return;
    setDeletingId(id);
    try {
      await contentFactoryAPI.deletePiece(id);
      setPieces(prev => prev.filter(p => p.id !== id));
    } catch (e: any) {
      setError(e.message || "Erreur suppression");
    } finally {
      setDeletingId(null);
    }
  };

  if (isChecking) return (
    <div className="flex items-center justify-center min-h-screen">
      <Loader2 className="w-8 h-8 animate-spin text-[color:var(--cap-ink)]" />
    </div>
  );
  if (!isAdmin) return null;

  const piecesByTopic = Object.fromEntries(pieces.map(p => [p.topic, p]));
  const filteredLibrary = filter === "all" ? library : library.filter(l => l.category === filter);

  return (
    <div className="space-y-6 p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex items-center gap-3">
          <Link href="/admin" aria-label="Retour" className="p-3 rounded-[14px] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] transition-colors">
            <ChevronLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Film className="w-6 h-6 text-[color:var(--cap-ink)]" />
              Fabrique de contenus
            </h1>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">Des vidéos courtes pour TikTok, YouTube et Instagram</p>
          </div>
        </div>
        <Link href="/admin/content-factory/new">
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            className="flex items-center gap-2 px-4 py-2 rounded-[18px] font-semibold text-[0.9375rem] "
            style={{ backgroundColor: "var(--corail)", color: "var(--encre)" }}
          >
            <Plus className="w-4 h-4" />
            Nouveau contenu
          </motion.button>
        </Link>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: "Total créés",  value: pieces.length,                                       icon: Video,        color: "text-[color:var(--cap-ink)]"   },
          { label: "Prêts",        value: pieces.filter(p => p.status === "ready").length,     icon: CheckCircle,  color: "text-[color:var(--cap-up)]" },
          { label: "Publiés",      value: pieces.filter(p => p.status === "published").length, icon: Send,         color: "text-[color:var(--cap-ink)]"  },
          { label: "Sujets dispo", value: library.length,                                       icon: Lightbulb,    color: "text-[color:var(--cap-amber-ink)]" },
        ].map(stat => (
          <div key={stat.label} className="glass-card p-4 flex items-center gap-3">
            <stat.icon className={cn("w-5 h-5", stat.color)} />
            <div>
              <p className="text-xl font-bold">{stat.value}</p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">{stat.label}</p>
            </div>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-3 bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border border-loss/25 rounded-[18px] text-[0.9375rem] text-loss">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
          <button onClick={() => setError(null)} className="ml-auto text-[0.9375rem] underline">Fermer</button>
        </div>
      )}

      {/* Filter */}
      <div className="flex gap-2 flex-wrap">
        {["all", "indicator", "concept", "strategy"].map(f => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-3 py-1.5 rounded-full text-[0.9375rem] font-semibold border transition-colors",
              filter === f
                ? "bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)] text-[color:var(--cap-ink)]"
                : "bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)] text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
            )}
          >
            {f === "all" ? "Tous" : CATEGORY_LABELS[f]?.label ?? f}
          </button>
        ))}
      </div>

      {/* Existing pieces */}
      {pieces.length > 0 && (
        <div>
          <h2 className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)] mb-3">Contenus créés</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <AnimatePresence>
              {pieces.filter(p => filter === "all" || p.category === filter).map(piece => {
                const cat = CATEGORY_LABELS[piece.category];
                const st  = STATUS_CONFIG[piece.status] ?? STATUS_CONFIG.draft;
                const StIcon = st.icon;
                return (
                  <motion.div
                    key={piece.id}
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    className="glass-card p-4 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="font-semibold text-[0.9375rem]">{piece.title || piece.topic}</p>
                        <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-0.5">
                          {new Date(piece.created_at).toLocaleDateString("fr-FR")}
                        </p>
                      </div>
                      <span className={cn("text-[0.9375rem] px-2 py-0.5 rounded-full border font-semibold", cat?.color ?? "text-[color:var(--cap-ink-3)] bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)]")}>
                        {cat?.label ?? piece.category}
                      </span>
                    </div>
                    <div className={cn("flex items-center gap-1.5 text-[0.9375rem] px-2 py-1 rounded-[14px] border w-fit", st.color)}>
                      <StIcon className="w-5 h-5" />
                      {st.label}
                    </div>
                    <div className="flex gap-2 mt-auto">
                      <Link
                        href={`/admin/content-factory/${piece.id}`}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-[14px] bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[0.9375rem] transition-colors"
                      >
                        <Pencil className="w-5 h-5" />
                        Modifier
                      </Link>
                      <button
                        onClick={() => handleExport(piece)}
                        disabled={exporting === piece.id}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-[14px] bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] text-[0.9375rem] transition-colors disabled:opacity-50"
                      >
                        {exporting === piece.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Download className="w-5 h-5" />}
                        Dossier
                      </button>
                      <button
                        onClick={() => handleDelete(piece.id)}
                        aria-label={`Supprimer ${piece.title}`}
                        disabled={deletingId === piece.id}
                        className="p-3 rounded-[14px] bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] hover:bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-loss text-[0.9375rem] transition-colors disabled:opacity-50"
                      >
                        {deletingId === piece.id ? <Loader2 className="w-5 h-5 animate-spin" /> : <Trash2 className="w-5 h-5" />}
                      </button>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Library, topics not yet created */}
      <div>
        <h2 className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)] mb-3">
          Bibliothèque de sujets
        </h2>
        {isLoading ? (
          <div className="flex items-center gap-2 text-[color:var(--cap-ink-3)] text-[0.9375rem] py-8 justify-center">
            <Loader2 className="w-4 h-4 animate-spin" /> Chargement…
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
            {filteredLibrary.map(item => {
              const existing = piecesByTopic[item.topic];
              const cat = CATEGORY_LABELS[item.category];
              const CatIcon = item.category === "indicator" ? BarChart3 : item.category === "strategy" ? TrendingUp : Lightbulb;
              return (
                <motion.div
                  key={item.topic}
                  whileHover={{ y: -2 }}
                  className={cn(
                    "glass-card p-3 flex flex-col gap-2 cursor-pointer transition-all",
                    existing ? "opacity-60" : "hover:border-[color:var(--cap-line)]"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <CatIcon className={cn("w-4 h-4", cat?.color?.split(" ")[0] ?? "text-[color:var(--cap-ink-3)]")} />
                    <span className={cn("text-[0.9375rem] px-1.5 py-0.5 rounded-full border font-semibold", cat?.color ?? "")}>
                      {cat?.label ?? item.category}
                    </span>
                  </div>
                  <p className="font-semibold text-[0.9375rem] leading-tight">{item.topic}</p>
                  {existing ? (
                    <Link href={`/admin/content-factory/${existing.id}`}>
                      <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)] flex items-center gap-1 hover:text-[color:var(--cap-ink)] transition-colors">
                        <CheckCircle className="w-5 h-5 text-[color:var(--cap-up)]" /> Déjà créé
                      </span>
                    </Link>
                  ) : (
                    <Link href={`/admin/content-factory/new?topic=${encodeURIComponent(item.topic)}&category=${item.category}`}>
                      <span className="text-[0.9375rem] text-[color:var(--cap-ink)] flex items-center gap-1 hover:underline">
                        <Plus className="w-5 h-5" /> Créer
                      </span>
                    </Link>
                  )}
                </motion.div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
