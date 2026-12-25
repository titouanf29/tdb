"use client";

import { Bande } from "@/components/design-system";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, RefreshCw, Save, Eye, Code2, Loader2, AlertTriangle, CheckCircle, ChevronRight, ChevronDown, TrendingUp, TrendingDown, Minus, Calendar, BarChart2, Globe, Clock, Zap, Shield, Upload, Target, BookOpen, Lightbulb, ArrowRight, BellOff, Bell } from "lucide-react";
import { cn } from "@/lib/utils";
import { weeklyPrepAPI, WeeklyBriefing, WeeklyTradingIdea } from "@/lib/api";

// ── helpers ───────────────────────────────────────────────────────────────────

function KeyZones({ zones }: { zones: string }) {
  if (!zones || zones === "n.d." || zones === "Données non disponibles") return (
    <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">n.d.</span>
  );
  const parts = zones.split(/,\s*/).filter(Boolean);
  return (
    <div className="flex flex-wrap gap-1.5 mt-1">
      {parts.map((part, i) => {
        const lower = part.toLowerCase();
        const isRes = lower.includes("résistance") || lower.includes("resistance");
        const isSup = lower.includes("support");
        const cls = isRes
          ? "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)] border-[color:var(--cap-line)]"
          : isSup
          ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)]"
          : "bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border-[color:var(--cap-line)]";
        const dot = isRes ? "bg-red-400" : isSup ? "bg-emerald-400" : "bg-primary";
        return (
          <span key={i} className={`inline-flex items-center gap-1 text-[0.9375rem] font-semibold px-2 py-0.5 rounded-full border ${cls}`}>
            <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dot}`} />
            {part.trim()}
          </span>
        );
      })}
    </div>
  );
}

const TREND = {
  bullish: { color: "text-[color:var(--cap-up)]", bg: "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border-[color:var(--cap-line)]", label: "Haussier", icon: TrendingUp },
  bearish: { color: "text-[color:var(--cap-down)]",     bg: "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border-[color:var(--cap-line)]",         label: "Baissier", icon: TrendingDown },
  neutral: { color: "text-[color:var(--cap-amber-ink)]",  bg: "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border-[color:var(--cap-line)]",   label: "Neutre",   icon: Minus },
};

function TrendBadge({ trend }: { trend: "bullish" | "bearish" | "neutral" }) {
  const { color, bg, label, icon: Icon } = TREND[trend] ?? TREND.neutral;
  return (
    <span className={cn("inline-flex items-center gap-1 px-2 py-0.5 rounded-[14px] border text-[0.9375rem] font-semibold", bg, color)}>
      <Icon className="w-5 h-5" />
      {label}
    </span>
  );
}

function Collapsible({ title, icon: Icon, children, defaultOpen = false }: {
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border border-[color:var(--cap-line)] rounded-[18px] overflow-hidden">
      <button
        onClick={() => setOpen(v => !v)}
        className="w-full flex items-center justify-between px-4 py-3 hover:bg-[color:var(--cap-surface-2)] transition-colors"
      >
        <span className="flex items-center gap-2 font-semibold text-[0.9375rem]">
          <Icon className="w-4 h-4 text-[color:var(--cap-ink)]" />
          {title}
        </span>
        <motion.div animate={{ rotate: open ? 180 : 0 }} transition={{ duration: 0.2 }}>
          <ChevronDown className="w-4 h-4 text-[color:var(--cap-ink-3)]" />
        </motion.div>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 pt-1 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

const MARKET_NAME_TO_KEY: Record<string, string> = {
  "Actions US":         "US",
  "Actions Europe":     "EU",
  "Crypto":             "Crypto",
  "Matières premières": "Matières premières",
  "Forex":              "Forex",
};

const WATCHLIST_TABS = [
  { key: "US",                 label: "Actions US",         icon: "" },
  { key: "EU",                 label: "Actions Europe",     icon: "" },
  { key: "Crypto",             label: "Crypto",             icon: "₿"   },
  { key: "Matières premières", label: "Matières",           icon: "" },
  { key: "Forex",              label: "Forex",              icon: ""  },
];

function AdminWatchlistByMarket({ watchlist }: { watchlist: WeeklyBriefing["watchlist"] }) {
  const [active, setActive] = useState("tous");
  // Deduplicate by symbol
  const unique = watchlist.filter((item, idx, arr) =>
    arr.findIndex(i => i.symbol === item.symbol) === idx
  );
  const hasMarket = unique.some(w => !!w.market);
  const activeTabs = hasMarket
    ? WATCHLIST_TABS.filter(t => unique.some(w => w.market === t.key))
    : [];
  const displayed = active === "tous" ? unique : unique.filter(w => w.market === active);

  return (
    <Collapsible title={`Watchlist (${unique.length})`} icon={TrendingUp}>
      <div className="flex gap-1.5 flex-wrap mb-3">
        <button onClick={() => setActive("tous")}
          className={cn("px-2.5 py-1 rounded-[14px] text-[0.9375rem] font-semibold transition-all border",
            active === "tous" ? "bg-[color:var(--encre)] text-white border-transparent" : "bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)] hover:border-[color:var(--cap-line)]")}>
          Tous ({unique.length})
        </button>
        {activeTabs.map(tab => {
          const count = unique.filter(w => w.market === tab.key).length;
          return (
            <button key={tab.key} onClick={() => setActive(tab.key)}
              className={cn("px-2.5 py-1 rounded-[14px] text-[0.9375rem] font-semibold transition-all border",
                active === tab.key ? "bg-[color:var(--encre)] text-white border-transparent" : "bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)] hover:border-[color:var(--cap-line)]")}>
              {tab.icon} {tab.label}
              <span className={cn("ml-1 text-[0.9375rem] font-bold px-1 py-0.5 rounded-full",
                active === tab.key ? "bg-[color:var(--encre)] text-white border-transparent" : "bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
              )}>{count}</span>
            </button>
          );
        })}
      </div>
      <div className="space-y-3">
        {displayed.map((item, i) => {
          const meta = TREND[item.direction] ?? TREND.neutral;
          return (
            <div key={i} className="bg-[color:var(--cap-surface-2)] rounded-[18px] overflow-hidden">
              <div className="flex items-center justify-between px-3 pt-3 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={cn("px-2 py-0.5 rounded-[14px] text-[0.9375rem] font-bold border shrink-0", meta.bg, meta.color)}>{item.symbol}</span>
                  <span className="text-[0.9375rem] font-semibold truncate">{item.name}</span>
                  {item.market && <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)] bg-[color:var(--cap-surface-2)] px-1.5 py-0.5 rounded shrink-0">{item.market}</span>}
                </div>
                <TrendBadge trend={item.direction} />
              </div>
              <div className="px-3 pb-3 space-y-2">
                <div className="bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[14px] p-2.5">
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold mb-1">Pourquoi cette semaine ?</p>
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{item.why}</p>
                </div>
                <div className="bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-2.5">
                  <p className="text-[0.9375rem] text-[color:var(--cap-amber-ink)] font-semibold mb-1">Scénario anticipé</p>
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{item.scenario}</p>
                </div>
                {item.technical_setup && (
                  <div className="bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[14px] p-2.5">
                    <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold mb-1">Setup technique</p>
                    <p className="text-[0.9375rem] text-[color:var(--cap-ink)]">{item.technical_setup}</p>
                  </div>
                )}
                {(item.entry_zone || item.target || item.stop_loss) && (
                  <div className="grid grid-cols-3 gap-1.5">
                    {item.entry_zone && <div className="bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold mb-0.5">Zone entrée</p>
                      <p className="text-[0.9375rem] font-bold text-[color:var(--cap-ink)]">{item.entry_zone}</p>
                    </div>}
                    {item.target && <div className="bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-up)] font-semibold mb-0.5">Objectif</p>
                      <p className="text-[0.9375rem] font-bold text-[color:var(--cap-up)]">{item.target}</p>
                    </div>}
                    {item.stop_loss && <div className="bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-down)] font-semibold mb-0.5">Stop-loss</p>
                      <p className="text-[0.9375rem] font-bold text-[color:var(--cap-down)]">{item.stop_loss}</p>
                    </div>}
                  </div>
                )}
              </div>
            </div>
          );
        })}
        {displayed.length === 0 && (
          <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] text-center py-4">Aucun actif dans cette catégorie.</p>
        )}
      </div>
    </Collapsible>
  );
}

// ── Preview renderer ──────────────────────────────────────────────────────────

function BriefingPreview({ briefing }: { briefing: WeeklyBriefing }) {
  const [activeMarket, setActiveMarket] = useState(0);
  const macroMeta = TREND[briefing.macro?.trend] ?? TREND.neutral;
  const MacroIcon = macroMeta.icon;

  return (
    <div className="space-y-4">
      {/* Admin note */}
      {briefing.admin_note && (
        <div className="flex items-start gap-2.5 px-3.5 py-3 bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)] rounded-[18px]">
          <div>
            <p className="text-[0.9375rem] text-[color:var(--cap-amber-ink)] font-semibold mb-1">Note de la semaine</p>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed whitespace-pre-wrap">{briefing.admin_note}</p>
          </div>
        </div>
      )}

      {/* Macro */}
      <div className={cn("p-4 rounded-[18px] border", macroMeta.bg)}>
        <div className="flex items-center gap-2 mb-2">
          <MacroIcon className={cn("w-4 h-4", macroMeta.color)} />
          <span className={cn("text-[0.9375rem] font-semibold", macroMeta.color)}>
            Sentiment macro, {macroMeta.label}
          </span>
        </div>
        <p className="text-[0.9375rem] leading-relaxed font-semibold">{briefing.macro?.summary}</p>
        {briefing.macro?.detailed_analysis && (
          <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed mt-2 border-t border-[color:var(--cap-line)] pt-2">
            {briefing.macro.detailed_analysis}
          </p>
        )}
        <ul className="mt-3 space-y-1">
          {(briefing.macro?.key_points ?? []).map((pt, i) => (
            <li key={i} className="text-[0.9375rem] text-[color:var(--cap-ink)] flex items-start gap-2">
              <ChevronRight className="w-5 h-5 mt-0.5 shrink-0 text-[color:var(--cap-ink)]" />
              {pt}
            </li>
          ))}
        </ul>
      </div>

      {/* Markets, analysis only */}
      <Collapsible title={`Marchés (${briefing.markets?.length ?? 0})`} icon={BarChart2} defaultOpen>
        <div className="flex gap-1.5 flex-wrap mb-3">
          {(briefing.markets ?? []).map((m, i) => (
            <button key={i} onClick={() => setActiveMarket(i)}
              className={cn("px-2.5 py-1 rounded-[14px] text-[0.9375rem] font-semibold transition-all border",
                activeMarket === i ? "bg-[color:var(--encre)] text-white border-transparent" : "bg-[color:var(--cap-surface-2)] border-[color:var(--cap-line)] hover:border-[color:var(--cap-line)]"
              )}>
              {m.icon} {m.name}
            </button>
          ))}
        </div>
        {briefing.markets?.[activeMarket] && (() => {
          const m = briefing.markets[activeMarket];
          return (
            <div className="bg-[color:var(--cap-surface-2)] rounded-[18px] p-3 space-y-3">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[0.9375rem]">{m.icon} {m.name}</span>
                <TrendBadge trend={m.trend} />
              </div>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink)]">{m.summary}</p>
              {m.detailed_analysis && (
                <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed ">{m.detailed_analysis}</p>
              )}
              <div className="space-y-2">
                <div className="bg-[color:var(--cap-surface-2)] rounded-[14px] p-2.5">
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1 font-semibold">Zones clés</p>
                  <KeyZones zones={m.key_zones} />
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-1.5">Support = plancher d’achat, Résistance = plafond de vente</p>
                </div>
                <div className="bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-2.5">
                  <p className="text-[0.9375rem] text-[color:var(--cap-down)] mb-0.5 flex items-center gap-1 font-semibold">
                    <AlertTriangle className="w-5 h-5" /> Risque
                  </p>
                  <p className="text-[0.9375rem]">{m.risk}</p>
                </div>
              </div>
              {m.opportunities && m.opportunities.length > 0 && (
                <div className="bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-2 space-y-1">
                  <p className="text-[0.9375rem] text-[color:var(--cap-up)] font-semibold mb-1">Opportunités</p>
                  {m.opportunities.map((op, i) => (
                    <p key={i} className="text-[0.9375rem] text-[color:var(--cap-ink)] flex items-start gap-1.5">
                      <ArrowRight className="w-5 h-5 mt-0.5 shrink-0 text-[color:var(--cap-up)]" />{op}
                    </p>
                  ))}
                </div>
              )}
              {m.sectors_watch && m.sectors_watch.length > 0 && (
                <div className="space-y-1">
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] font-semibold">Secteurs à surveiller</p>
                  {m.sectors_watch.map((s, i) => (
                    <p key={i} className="text-[0.9375rem] text-[color:var(--cap-ink)] flex items-start gap-1.5">
                      <ChevronRight className="w-5 h-5 mt-0.5 shrink-0 text-[color:var(--cap-ink)]" />{s}
                    </p>
                  ))}
                </div>
              )}
            </div>
          );
        })()}
      </Collapsible>

      {/* Watchlist, separate section with market tabs */}
      <AdminWatchlistByMarket watchlist={briefing.watchlist ?? []} />

      {/* Events */}
      <Collapsible title={`Événements (${briefing.events?.length ?? 0})`} icon={Calendar}>
        <div>
          {(briefing.events ?? []).map((ev, i) => (
            <div key={i} className="flex items-start gap-3 py-2 border-b border-[color:var(--cap-line)] last:border-0">
              <div className={cn("w-2 h-2 rounded-full mt-1.5 shrink-0",
                ev.importance === "high" ? "bg-red-400" : ev.importance === "medium" ? "bg-yellow-400" : "bg-emerald-400"
              )} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">{ev.country} {ev.day}</span>
                  <span className="text-[0.9375rem] bg-[color:var(--cap-surface-2)] px-1.5 py-0.5 rounded font-mono">{ev.time}</span>
                </div>
                <p className="text-[0.9375rem] font-semibold mt-0.5">{ev.event}</p>
                <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-0.5">{ev.impact}</p>
              </div>
              <span className={cn("text-[0.9375rem] px-1.5 py-0.5 rounded shrink-0",
                ev.importance === "high"   ? "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)]" :
                ev.importance === "medium" ? "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] text-[color:var(--cap-amber-ink)]" :
                "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)]"
              )}>
                {ev.importance === "high" ? "Élevé" : ev.importance === "medium" ? "Moyen" : "Faible"}
              </span>
            </div>
          ))}
        </div>
      </Collapsible>

      {/* Trading Ideas */}
      {briefing.trading_ideas && briefing.trading_ideas.length > 0 && (
        <Collapsible title={`Idées de trade (${briefing.trading_ideas.length})`} icon={Target}>
          <div className="space-y-3">
            {briefing.trading_ideas.map((idea, i) => {
              const meta = TREND[idea.direction] ?? TREND.neutral;
              return (
                <div key={i} className={cn("rounded-[18px] p-3 space-y-2.5 border", meta.bg)}>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold text-[0.9375rem]">{idea.title}</p>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className={cn("text-[0.9375rem] font-bold px-1.5 py-0.5 rounded border", meta.bg, meta.color)}>
                          {idea.symbol}
                        </span>
                        {idea.timeframe && (
                          <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)] bg-[color:var(--cap-surface-2)] px-1.5 py-0.5 rounded capitalize">{idea.timeframe}</span>
                        )}
                      </div>
                    </div>
                    <span className={cn("text-[0.9375rem] font-semibold shrink-0", meta.color)}>R/R {idea.rr}</span>
                  </div>
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{idea.setup}</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    <div className="bg-black/20 rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold mb-0.5">Entrée</p>
                      <p className="text-[0.9375rem] text-[color:var(--cap-ink)] break-all">{idea.entry}</p>
                    </div>
                    <div className="bg-black/20 rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-up)] font-semibold mb-0.5">Cible</p>
                      <p className="text-[0.9375rem] text-[color:var(--cap-up)] break-all">{idea.target}</p>
                    </div>
                    <div className="bg-black/20 rounded-[14px] p-1.5 text-center">
                      <p className="text-[0.9375rem] text-[color:var(--cap-down)] font-semibold mb-0.5">Stop</p>
                      <p className="text-[0.9375rem] text-[color:var(--cap-down)] break-all">{idea.stop}</p>
                    </div>
                  </div>
                  {idea.conditions && (
                    <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] flex items-start gap-1.5 border-t border-[color:var(--cap-line)] pt-2">
                      <AlertTriangle className="w-5 h-5 mt-0.5 shrink-0 text-[color:var(--cap-amber-ink)]" />
                      {idea.conditions}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </Collapsible>
      )}

      {/* Educational Tip */}
      {briefing.educational_tip && (
        <Collapsible title="Conseil de la semaine" icon={BookOpen}>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[18px] bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] flex items-center justify-center shrink-0">
                <Lightbulb className="w-4 h-4 text-[color:var(--cap-amber-ink)]" />
              </div>
              <p className="font-semibold text-[0.9375rem] text-[color:var(--cap-amber-ink)]">{briefing.educational_tip.concept}</p>
            </div>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{briefing.educational_tip.explanation}</p>
            <div className="bg-[color:var(--cap-surface-2)] rounded-[14px] p-3 border border-[color:var(--cap-line)]">
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] font-semibold mb-1">Exemple concret</p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{briefing.educational_tip.example}</p>
            </div>
            <div className="bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)] rounded-[14px] p-3">
              <p className="text-[0.9375rem] text-[color:var(--cap-amber-ink)] font-semibold mb-1">À retenir</p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold">{briefing.educational_tip.takeaway}</p>
            </div>
          </div>
        </Collapsible>
      )}

      {/* Conclusion */}
      <div className="p-4 bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[18px]">
        <p className="text-[0.9375rem] text-[color:var(--cap-ink)] font-semibold mb-1.5 flex items-center gap-1.5">
          <Sparkles className="w-5 h-5" /> Conclusion stratégique
        </p>
        <p className="text-[0.9375rem] leading-relaxed text-[color:var(--cap-ink)]">{briefing.conclusion}</p>
      </div>

      <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] text-center">
        Informations à titre éducatif uniquement. Pas de conseil en investissement.
      </p>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function AdminWeeklyPrepPage() {
  const router = useRouter();

  const [briefing, setBriefing]         = useState<WeeklyBriefing | null>(null);
  const [meta, setMeta]                 = useState<{ cached: boolean; generated_at: string; week_key: string; visible: boolean } | null>(null);
  const [jsonText, setJsonText]         = useState("");
  const [jsonError, setJsonError]       = useState("");

  const [tab, setTab]                   = useState<"preview" | "edit">("preview");
  const [loading, setLoading]           = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [saving, setSaving]             = useState(false);
  const [publishing, setPublishing]     = useState(false);
  const [error, setError]               = useState("");
  const [saveOk, setSaveOk]             = useState(false);
  const [publishOk, setPublishOk]       = useState(false);
  const [draftSaved, setDraftSaved]     = useState(false);
  const [noteText, setNoteText]         = useState("");
  const [noteSaving, setNoteSaving]     = useState(false);
  const [noteSaved, setNoteSaved]       = useState(false);
  const [skipSend, setSkipSend]         = useState(false);
  const [skipToggling, setSkipToggling] = useState(false);

  useEffect(() => { load(); }, []);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      // Load auto-send flag
      try {
        const autoSend = await weeklyPrepAPI.adminGetAutoSend();
        setSkipSend(autoSend.skip);
      } catch { /* not critical */ }

      // Try admin endpoint first (available once new backend is deployed)
      try {
        const data = await weeklyPrepAPI.adminPreview();
        applyFull(data);
        return;
      } catch (adminErr: any) {
        if (adminErr?.status === 403) { router.push("/admin"); return; }
        // Endpoint not deployed yet, fallback
      }

      // Fallback: status only, do NOT auto-generate via get()
      // (get() triggers Groq generation if no cache → 429)
      const statusData = await weeklyPrepAPI.status();
      setMeta({ cached: false, generated_at: "", week_key: statusData.week, visible: statusData.visible });
      // Try to load existing cache silently; if Groq 429 fires, just show empty state
      try {
        const briefingData = await weeklyPrepAPI.get();
        applyBasic(briefingData.briefing, statusData);
      } catch {
        // No cache this week, user can click Régénérer to create one
      }
    } catch (e: any) {
      if (e?.status === 403) {
        router.push("/admin");
      } else {
        setError(e?.message || "Erreur de chargement");
      }
    } finally {
      setLoading(false);
    }
  };

  const applyFull = (data: { briefing: WeeklyBriefing; cached: boolean; generated_at: string; week_key: string; visible: boolean }) => {
    setBriefing(data.briefing);
    setMeta({ cached: data.cached, generated_at: data.generated_at, week_key: data.week_key, visible: data.visible });
    setJsonText(JSON.stringify(data.briefing, null, 2));
    setNoteText(data.briefing.admin_note ?? "");
    setJsonError("");
  };

  const applyBasic = (b: WeeklyBriefing, status: { visible: boolean; week: string }) => {
    setBriefing(b);
    setMeta({ cached: true, generated_at: "", week_key: status.week, visible: status.visible });
    setJsonText(JSON.stringify(b, null, 2));
    setNoteText(b.admin_note ?? "");
    setJsonError("");
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    setError("");
    try {
      const refreshed = await weeklyPrepAPI.refresh();
      const status = await weeklyPrepAPI.status();
      applyBasic(refreshed.briefing, status);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de la régénération");
    } finally {
      setRegenerating(false);
    }
  };

  const handleSaveNote = async () => {
    if (!briefing) return;
    setNoteSaving(true);
    try {
      const updated = { ...briefing, admin_note: noteText.trim() || undefined };
      await weeklyPrepAPI.adminSave(updated);
      setBriefing(updated);
      setJsonText(JSON.stringify(updated, null, 2));
      setNoteSaved(true);
      setTimeout(() => setNoteSaved(false), 2500);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de la sauvegarde de la note");
    } finally {
      setNoteSaving(false);
    }
  };

  const handleSaveDraft = () => {
    setJsonError("");
    let parsed: WeeklyBriefing;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setJsonError("JSON invalide, corrigez la syntaxe avant de sauvegarder.");
      return;
    }
    setBriefing(parsed);
    setDraftSaved(true);
    setTimeout(() => setDraftSaved(false), 2500);
  };

  const handlePublish = async () => {
    setJsonError("");
    let parsed: WeeklyBriefing;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      setJsonError("JSON invalide, corrigez la syntaxe avant de publier.");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      await weeklyPrepAPI.adminSave(parsed);
      setBriefing(parsed);
      setPublishOk(true);
      setTimeout(() => setPublishOk(false), 3000);
    } catch (e: any) {
      if (e?.status === 404) {
        setError("Endpoint de publication non disponible, re-deploy le backend.");
      } else {
        setError(e?.message || "Erreur lors de la publication");
      }
    } finally {
      setPublishing(false);
    }
  };

  const handleToggleSkip = async () => {
    setSkipToggling(true);
    try {
      const res = await weeklyPrepAPI.adminSetAutoSend(!skipSend);
      setSkipSend(res.skip);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de la mise à jour");
    } finally {
      setSkipToggling(false);
    }
  };

  const handleJsonChange = (val: string) => {
    setJsonText(val);
    setJsonError("");
    try {
      JSON.parse(val);
    } catch {
      setJsonError("JSON invalide");
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center min-h-[50vh]">
      <Loader2 className="w-8 h-8 animate-spin text-[color:var(--cap-ink)]" />
    </div>
  );

  return (
    <><Bande titre="Préparation de la semaine" />
    <div className="min-h-screen p-4 md:p-6 space-y-6">
      {/* Header */}
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-5 relative overflow-hidden">
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-3 flex-wrap text-[0.9375rem] text-[color:var(--cap-ink-3)]">
              {meta && (
                <>
                  <span className="flex items-center gap-1">
                    <Clock className="w-5 h-5" />
                    {meta.week_key}
                  </span>
                  <span className={cn(
                    "flex items-center gap-1 px-2 py-0.5 rounded-full border text-[0.9375rem] font-semibold",
                    meta.visible
                      ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)]"
                      : "bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] border-[color:var(--cap-line)]"
                  )}>
                    <Globe className="w-5 h-5" />
                    {meta.visible ? "Visible utilisateurs" : "Masqué (hors fenêtre)"}
                  </span>
                  {meta.cached && (
                    <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">
                      Généré le {new Date(meta.generated_at).toLocaleString("fr-FR")}
                    </span>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {/* Auto-send toggle */}
            <button
              onClick={handleToggleSkip}
              disabled={skipToggling}
              className={cn(
                "flex items-center gap-2 px-4 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all border disabled:opacity-50",
                skipSend
                  ? "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)] border-[color:var(--cap-line)] hover:bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)]"
                  : "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)] hover:bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)]"
              )}
              title={skipSend ? "Réactiver l’envoi automatique du dimanche" : "Désactiver l’envoi automatique de cette semaine"}
            >
              {skipToggling
                ? <Loader2 className="w-4 h-4 animate-spin" />
                : skipSend ? <BellOff className="w-4 h-4" /> : <Bell className="w-4 h-4" />
              }
              {skipSend ? "Envoi désactivé" : "Envoi auto activé"}
            </button>

            <button
              onClick={handleRegenerate}
              disabled={regenerating}
              className="flex items-center gap-2 px-4 py-2 rounded-[14px] bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[0.9375rem] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={cn("w-4 h-4", regenerating && "animate-spin")} />
              Régénérer IA
            </button>
            {tab === "edit" && (
              <>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleSaveDraft}
                  disabled={!!jsonError}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-[14px] text-[0.9375rem] transition-all disabled:opacity-50 border",
                    draftSaved
                      ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)]"
                      : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border-[color:var(--cap-line)]"
                  )}
                >
                  {draftSaved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                  {draftSaved ? "Brouillon OK" : "Sauvegarder brouillon"}
                </motion.button>
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handlePublish}
                  disabled={publishing || !!jsonError}
                  className={cn(
                    "flex items-center gap-2 px-4 py-2 rounded-[14px] font-semibold text-[0.9375rem] transition-all disabled:opacity-50",
                    publishOk
                      ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border border-[color:var(--cap-line)]"
                      : "bg-primary text-white hover:bg-[color:var(--cap-surface-2)]"
                  )}
                >
                  {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : publishOk ? <CheckCircle className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
                  {publishing ? "Publication..." : publishOk ? "Publié !" : "Publier"}
                </motion.button>
              </>
            )}
          </div>
        </div>
      </motion.div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-[18px] bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border border-[color:var(--cap-line)] text-[color:var(--cap-down)] text-[0.9375rem]">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Visibility info */}
      {meta && !meta.visible && (
        <div className="flex items-start gap-3 p-4 rounded-[18px] bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)] text-[0.9375rem]">
          <Shield className="w-4 h-4 text-[color:var(--cap-amber-ink)] flex-shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold text-[color:var(--cap-amber-ink)]">Contenu non visible pour les utilisateurs</p>
            <p className="text-[color:var(--cap-ink-3)] text-[0.9375rem] mt-0.5">
              Le widget s’affiche uniquement du dimanche 13h00 UTC au lundi 14h30 UTC.
              Vous pouvez prévisualiser et modifier ici à tout moment.
            </p>
          </div>
        </div>
      )}

      {/* Note editor */}
      {briefing && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="glass-card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <p className="text-[0.9375rem] font-semibold flex flex-wrap items-center gap-2">
              Note de la semaine
              <span className="text-[0.9375rem] font-normal text-[color:var(--cap-ink-3)] bg-[color:var(--cap-surface-2)] px-2 py-0.5 rounded-full border border-[color:var(--cap-line)]">
                visible par tous les utilisateurs
              </span>
            </p>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleSaveNote}
              disabled={noteSaving}
              className={cn(
                "flex items-center gap-2 px-3 py-1.5 rounded-[14px] text-[0.9375rem] font-semibold transition-all disabled:opacity-50",
                noteSaved
                  ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border border-[color:var(--cap-line)]"
                  : "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] text-[color:var(--cap-amber-ink)] border border-[color:var(--cap-line)] hover:bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)]"
              )}
            >
              {noteSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : noteSaved ? <CheckCircle className="w-5 h-5" /> : <Save className="w-5 h-5" />}
              {noteSaved ? "Sauvegardée !" : "Sauvegarder la note"}
            </motion.button>
          </div>
          <textarea
            value={noteText}
            onChange={e => setNoteText(e.target.value)}
            placeholder="Votre note pour la semaine. Elle s’affichera en haut de l’encart pour tous les utilisateurs."
            maxLength={600}
            rows={3}
            className="w-full bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)] rounded-[14px] px-3 py-2.5 text-[0.9375rem] text-[color:var(--cap-ink)] placeholder:text-[color:var(--cap-ink-3)] focus:outline-none focus:border-[color:var(--cap-line)] resize-none leading-relaxed"
          />
          <div className="flex items-center justify-between text-[0.9375rem] text-[color:var(--cap-ink-3)]">
            <span>{noteText.length}/600 caractères</span>
            {!noteText && <span>Laissez vide pour ne rien afficher</span>}
          </div>
        </motion.div>
      )}

      {/* Tabs */}
      <div className="flex gap-2 bg-[color:var(--cap-surface-2)] rounded-[18px] p-1 w-fit">
        <button
          onClick={() => setTab("preview")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
            tab === "preview" ? "bg-primary text-white shadow-glow-sm" : "text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
          )}
        >
          <Eye className="w-4 h-4" />
          Aperçu
        </button>
        <button
          onClick={() => setTab("edit")}
          className={cn(
            "flex items-center gap-2 px-4 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
            tab === "edit" ? "bg-primary text-white shadow-glow-sm" : "text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
          )}
        >
          <Code2 className="w-4 h-4" />
          Éditer JSON
        </button>
      </div>

      {/* Preview tab */}
      {tab === "preview" && briefing && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="glass-card p-5">
          <BriefingPreview briefing={briefing} />
        </motion.div>
      )}

      {/* Edit tab */}
      {tab === "edit" && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-3">
          <div className="glass-card p-4 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="text-[0.9375rem] font-semibold flex items-center gap-2">
                <Code2 className="w-4 h-4 text-[color:var(--cap-ink)]" />
                Édition JSON du briefing
              </p>
              <div className="flex items-center gap-2">
                {jsonError ? (
                  <span className="text-[0.9375rem] text-[color:var(--cap-down)] flex items-center gap-1">
                    <AlertTriangle className="w-5 h-5" /> {jsonError}
                  </span>
                ) : (
                  <span className="text-[0.9375rem] text-[color:var(--cap-up)] flex items-center gap-1">
                    <CheckCircle className="w-5 h-5" /> JSON valide
                  </span>
                )}
                <button
                  onClick={() => briefing && setJsonText(JSON.stringify(briefing, null, 2))}
                  className="text-[0.9375rem] text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)] transition-colors"
                >
                  ↺ Réinitialiser
                </button>
              </div>
            </div>
            <textarea
              value={jsonText}
              onChange={(e) => handleJsonChange(e.target.value)}
              className={cn(
                "w-full bg-[color:var(--cap-surface-2)] border rounded-[14px] px-3 py-3 text-[0.9375rem] resize-none focus:outline-none text-[color:var(--cap-ink)] leading-relaxed",
                jsonError ? "border-[color:var(--cap-line)] focus:border-[color:var(--cap-line)]" : "border-[color:var(--cap-line)] focus:border-primary"
              )}
              rows={32}
              spellCheck={false}
            />
            <div className="flex items-center justify-between text-[0.9375rem] text-[color:var(--cap-ink-3)]">
              <span>{jsonText.split("\n").length} lignes, {jsonText.length} caractères</span>
              <span className="flex items-center gap-1">
                <Zap className="w-5 h-5 text-[color:var(--cap-amber-ink)]" />
                Brouillon = local uniquement, Publier = sauvegarde en base
              </span>
            </div>
          </div>

          {/* Action buttons at bottom for long editor */}
          <div className="flex justify-end gap-2">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleSaveDraft}
              disabled={!!jsonError}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-[14px] text-[0.9375rem] transition-all disabled:opacity-50 border",
                draftSaved
                  ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)]"
                  : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border-[color:var(--cap-line)]"
              )}
            >
              {draftSaved ? <CheckCircle className="w-4 h-4" /> : <Save className="w-4 h-4" />}
              {draftSaved ? "Brouillon OK" : "Sauvegarder brouillon"}
            </motion.button>
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handlePublish}
              disabled={publishing || !!jsonError}
              className={cn(
                "flex items-center gap-2 px-5 py-2.5 rounded-[14px] font-semibold text-[0.9375rem] transition-all disabled:opacity-50",
                publishOk
                  ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border border-[color:var(--cap-line)]"
                  : "bg-primary text-white hover:bg-[color:var(--cap-surface-2)]"
              )}
            >
              {publishing ? <Loader2 className="w-4 h-4 animate-spin" /> : publishOk ? <CheckCircle className="w-4 h-4" /> : <Upload className="w-4 h-4" />}
              {publishing ? "Publication..." : publishOk ? "Publié !" : "Publier le briefing"}
            </motion.button>
          </div>
        </motion.div>
      )}

      {/* Empty */}
      {!briefing && !loading && !error && (
        <div className="glass-card p-12 text-center space-y-4">
          <Sparkles className="w-12 h-12 text-[color:var(--cap-ink)] mx-auto" />
          <div>
            <p className="font-semibold text-lg">Aucun briefing pour cette semaine</p>
            <p className="text-[color:var(--cap-ink-3)] text-[0.9375rem] mt-2">
              Cliquez sur <strong>Régénérer IA</strong> pour créer le briefing de la semaine.
            </p>
          </div>
        </div>
      )}
    </div></>
  );
}
