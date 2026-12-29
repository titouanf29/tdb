"use client";

import { Bande } from "@/components/design-system";

import { Fragment, useState, useRef } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Sparkles, RefreshCw, Copy, Download, Play, Loader2, TrendingUp, Newspaper, BarChart3, Gauge, ChevronDown, ChevronUp, Image, FileText, AlertTriangle, CheckCircle, Clock, Globe, Flame, Camera, Link2, BookOpen, LayoutDashboard, ScanLine, LineChart, Layers } from "lucide-react";
import { cn } from "@/lib/utils";
import { typo } from "@/lib/typo";
import { insightsAPI, InsightsSnapshot, InsightsGenerated, InsightsBriefing, InsightsBriefingData, InsightsScript } from "@/lib/api";

// ─── Types ────────────────────────────────────────────────────────────────────

type Period = "day" | "week" | "month";
type Mode = "A" | "B" | "BRIEF";

interface AssetCard {
  name: string;
  ticker: string;
  last_price: number;
  change_pct: number;
  rsi: number | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

const nombre = (v: number) => Math.abs(v).toFixed(1).replace(".", ",");
/** « +1,3 % », « −0,4 % », et « 0,0 % » tout court quand rien n'a bougé. */
const pct = (v: number) => `${nombre(v) === "0,0" ? "" : v > 0 ? "+" : "−"}${nombre(v)}\u00a0%`;

function pctColor(v: number) {
  return v >= 0 ? "text-[color:var(--cap-up)]" : "text-[color:var(--cap-down)]";
}
function pctBg(v: number) {
  return v >= 0 ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] border-[color:var(--cap-line)]" : "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border-[color:var(--cap-line)]";
}
function fgColor(v: number) {
  if (v <= 25) return "text-[color:var(--cap-down)]";
  if (v <= 55) return "text-[color:var(--cap-amber-ink)]";
  if (v <= 75) return "text-[color:var(--cap-up)]";
  return "text-[color:var(--cap-up)]";
}
function heatColor(v: number) {
  if (v >= 7) return "text-[color:var(--cap-down)]";
  if (v >= 3) return "text-[color:var(--cap-amber-ink)]";
  return "text-[color:var(--cap-up)]";
}
const EFFETS: Record<string, string> = { high: "Fort", medium: "Moyen", low: "Faible" };

function impactBadge(impact: string) {
  if (impact === "high") return "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)] border-[color:var(--cap-line)]";
  if (impact === "medium") return "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] text-[color:var(--cap-amber-ink)] border-[color:var(--cap-line)]";
  return "bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] border-[color:var(--cap-line)]";
}

// ─── Sub-components ──────────────────────────────────────────────────────────

function RegionCard({ region, data }: { region: string; data: any }) {
  const [expanded, setExpanded] = useState(false);
  const top: AssetCard = data.top;
  const flop: AssetCard = data.flop;

  return (
    <div className="glass-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h2 className="font-semibold flex items-center gap-2">
          {data.label}
        </h2>
        <button
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          aria-label={`Tous les prix, ${data.label}`}
          className="p-3 -my-3 -mr-3 text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
        >
          {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {top && (
          <div className={cn("p-2 rounded-[14px] border text-[0.9375rem]", pctBg(top.change_pct))}>
            <p className="text-[color:var(--cap-ink-3)] mb-0.5">En tête</p>
            <p className="font-semibold truncate">{top.name}</p>
            <p className={cn("font-bold text-[0.9375rem]", pctColor(top.change_pct))}>
              {pct(top.change_pct)}
            </p>
          </div>
        )}
        {flop && (
          <div className={cn("p-2 rounded-[14px] border text-[0.9375rem]", pctBg(flop.change_pct))}>
            <p className="text-[color:var(--cap-ink-3)] mb-0.5">En bas</p>
            <p className="font-semibold truncate">{flop.name}</p>
            <p className={cn("font-bold text-[0.9375rem]", pctColor(flop.change_pct))}>
              {pct(flop.change_pct)}
            </p>
          </div>
        )}
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="space-y-1 overflow-hidden"
          >
            {(data.assets || []).map((a: AssetCard) => (
              <div key={a.ticker} className="flex items-center justify-between text-[0.9375rem] py-1 border-b border-[color:var(--cap-line)]">
                <span className="text-[color:var(--cap-ink-3)] truncate max-w-[120px]">{a.name}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[color:var(--cap-ink-3)]">RSI {a.rsi == null ? "n.d." : a.rsi.toFixed(0)}</span>
                  <span className={cn("font-semibold", pctColor(a.change_pct))}>
                    {pct(a.change_pct)}
                  </span>
                </div>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// Les pages que les textes citent (services/script_generator.py, CAPTENTDB_TOOLS).
const TOOL_ICONS: Record<string, any> = {
  "captentdb.fr/espace":           LayoutDashboard,
  "captentdb.fr/espace/marches":   Layers,
  "captentdb.fr/actifs":           LineChart,
  "captentdb.fr/espace/occasions": ScanLine,
  "captentdb.fr/portfolio":        TrendingUp,
  "captentdb.fr/cours":            BookOpen,
};

/** Une longue adresse passe à la ligne après une barre, pas au milieu d'un mot. */
const adresse = (url: string) => url.split("/").map((m, i) => <Fragment key={i}>{i > 0 && <>/<wbr /></>}{m}</Fragment>);

/** Un texte à coller ailleurs : les espaces insécables restent, pas le signe invisible qui tient « États-Unis » sur une ligne. */
const aCopier = (lines: string[]) => typo(lines.join("\n")).replace(/\u2060/g, "");

const ACCROCHE_S = 5;   // le temps de dire l’accroche (services/script_generator.py)

/** La vidéo, ou celles de la série : chacune a son accroche, ses parties et sa durée. */
const videosDe = (script: InsightsScript) => (script.scripts?.length ? script.scripts : [script]);
const dureeDe = (v: InsightsScript) => v.total_duration_sec || ACCROCHE_S + (v.segments || []).reduce((t, s) => t + (s.duration_sec || 10), 0);
const titreDuTexte = (n: number) => (n === 1 ? "texte de la vidéo" : n === 3 ? "texte des trois vidéos" : "texte des vidéos");
const nomDeVideo = (v: InsightsScript, i: number, n: number) =>
  `Vidéo ${i + 1} sur ${n}${v.label ? `\u00a0: ${v.label[0].toLowerCase()}${v.label.slice(1)}` : ""}`;

function compter(videos: InsightsScript[]) {
  const dit = videos.flatMap((v) => [v.hook, ...(v.segments || []).map((s) => s.text)]).filter(Boolean).join(" ").trim();
  return {
    secondes: videos.reduce((t, v) => t + dureeDe(v), 0),
    mots: dit ? dit.split(/\s+/).length : 0,
    mentions: (dit.toLowerCase().match(/captentdb/g) || []).length,
    pages: new Set(videos.flatMap((v) => (v.segments || []).map((s: any) => s.tool_url)).filter(Boolean)).size,
  };
}

function ScriptSegment({ segment, index }: { segment: any; index: number }) {
  const ToolIcon = segment.tool_url ? (TOOL_ICONS[segment.tool_url] || Link2) : null;

  return (
    <div className="space-y-2 rounded-[18px] p-4 bg-[color:var(--cap-surface-2)]">
      <div className="flex items-center justify-between">
        <span className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink)]">
          {segment.label || segment.type}
        </span>
        {segment.duration_sec && (
          <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)] flex items-center gap-1">
            <Clock className="w-5 h-5" />
            {segment.duration_sec} s
          </span>
        )}
      </div>

      <p className="text-[0.9375rem] leading-relaxed">{typo(segment.text || "")}</p>

      {/* Geopolitical note */}
      {segment.geo_note && (
        <div className="flex items-start gap-2 p-3 rounded-[14px] bg-white">
          <Globe className="w-5 h-5 text-[color:var(--cap-ink)] mt-0.5 flex-shrink-0" />
          <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] leading-relaxed whitespace-pre-line">{typo(segment.geo_note || "")}</p>
        </div>
      )}

      {/* Visual instruction */}
      {segment.visual && (
        <div className="flex items-start gap-2 p-3 rounded-[14px] bg-white">
          <Camera className="w-5 h-5 text-[color:var(--cap-amber-ink)] mt-0.5 flex-shrink-0" />
          <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] leading-relaxed">{typo(segment.visual || "")}</p>
        </div>
      )}

      {/* Tool link */}
      {segment.tool_url && (
        <div className="flex items-center gap-2 p-3 rounded-[14px] bg-white">
          {ToolIcon && <ToolIcon className="w-5 h-5 text-[color:var(--cap-ink)] flex-shrink-0" />}
          <div className="min-w-0 flex flex-wrap gap-x-2">
            <span className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink)]">{typo(segment.tool_name || "CaptenTDB")}</span>
            <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">{adresse(segment.tool_url)}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function ChartImage({ title, b64, icon: Icon }: { title: string; b64: string; icon: any }) {
  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = `data:image/png;base64,${b64}`;
    link.download = `captentdb-${title.normalize("NFD").toLowerCase().replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-")}.png`;
    link.click();
  };

  if (!b64) return null;

  return (
    <div className="glass-card p-3 space-y-2">
      <div className="flex items-center justify-between">
        <h3 className="text-[0.9375rem] font-semibold flex items-center gap-2">
          <Icon className="w-4 h-4 text-[color:var(--cap-ink)]" />
          {title}
        </h3>
        <button
          onClick={handleDownload}
          aria-label={`Télécharger l’image « ${title} », PNG`}
          className="flex items-center gap-1 text-[0.9375rem] text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)] transition-colors"
        >
          <Download className="w-5 h-5" />
          PNG
        </button>
      </div>
      <img
        src={`data:image/png;base64,${b64}`}
        alt={title}
        className="w-full rounded-[14px] border border-[color:var(--cap-line)]"
      />
    </div>
  );
}

// ─── Briefing View ────────────────────────────────────────────────────────────

const RISK_COLORS: Record<string, string> = {
  low:      "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border-[color:var(--cap-line)]",
  moderate: "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] text-[color:var(--cap-amber-ink)] border-[color:var(--cap-line)]",
  elevated: "bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] text-[color:var(--cap-amber-ink)] border-[color:var(--cap-line)]",
  high:     "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)] border-[color:var(--cap-line)]",
  extreme:  "bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] text-[color:var(--cap-down)] border-[color:var(--cap-line)]",
};

const RISQUES: Record<string, string> = { low: "faible", moderate: "modéré", elevated: "élevé", high: "fort", extreme: "extrême" };

const REGION_META: Record<string, { label: string }> = {
  europe:      { label: "Europe" },
  usa:         { label: "États-Unis" },
  crypto:      { label: "Cryptos" },
  commodities: { label: "Matières premières" },
};

const SENTIMENT_COLORS: Record<string, string> = {
  "en hausse": "text-[color:var(--cap-up)]",
  "en baisse": "text-[color:var(--cap-down)]",
};

function BriefingView({ data, heatScore, fearGreed, news }: {
  data: InsightsBriefingData;
  heatScore: number;
  fearGreed: { value: number; label: string; lu: boolean };
  news: any[];
}) {
  const [copiedBrief, setCopiedBrief] = useState(false);

  const buildBriefText = () => {
    const sep = "─".repeat(24);
    const dblSep = "═".repeat(24);
    const lines: string[] = [];
    lines.push(dblSep);
    lines.push("  NOTE ÉCRITE, économie et marchés");
    lines.push(`  Période\u00a0: ${data.period} ,  Risque\u00a0: ${RISQUES[data.risk_level] || data.risk_level}`);
    lines.push(dblSep);
    lines.push("");
    lines.push(`${data.headline}`);
    lines.push("");
    lines.push("EN BREF");
    lines.push(sep);
    lines.push(data.executive_summary);
    lines.push("");
    lines.push("CE QUI SE PASSE");
    lines.push(sep);
    lines.push(`La nouvelle en tête\u00a0: ${data.geopolitical.dominant_event}`);
    if (data.geopolitical.mechanism) lines.push(`Pourquoi cela compte\u00a0: ${data.geopolitical.mechanism}`);
    if (data.geopolitical.signals?.length) lines.push(`Ce que montrent les prix\u00a0: ${data.geopolitical.signals.join(" ; ")}`);
    lines.push(`La suite\u00a0: ${data.geopolitical.outlook}`);
    if (data.geopolitical.themes?.length) {
      lines.push(`Thèmes\u00a0: ${data.geopolitical.themes.join(", ")}`);
    }
    lines.push("");
    for (const [key, meta] of Object.entries(REGION_META)) {
      const region = (data.regions as any)[key];
      if (!region) continue;
      lines.push(meta.label.toUpperCase());
      lines.push(sep);
      lines.push(region.summary);
      lines.push(`Tendance\u00a0: ${region.sentiment}. À savoir\u00a0: ${region.key_risk}`);
      if (region.top_assets?.length) lines.push(`Actifs clés\u00a0: ${region.top_assets.join(", ")}`);
      lines.push("");
    }
    lines.push("THÈMES CLÉS");
    lines.push(sep);
    (data.key_themes || []).forEach((t: string, i: number) => lines.push(`${i + 1}. ${t}`));
    lines.push("");
    lines.push("À REGARDER");
    lines.push(sep);
    lines.push(data.trade_implications);
    lines.push("");
    lines.push(dblSep);
    lines.push(`Tension des marchés\u00a0: ${nombre(heatScore)} sur 10`);
    if (fearGreed.lu) lines.push(`Peur et avidité\u00a0: ${fearGreed.value} sur 100 (${fearGreed.label})`);
    lines.push(data.generated_by === "gemini" ? "Texte rédigé par l’IA, à relire." : "Texte écrit sans IA.");
    lines.push(dblSep);
    return aCopier(lines);
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(buildBriefText());
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  return (
    <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
      {/* Header card */}
      <div className="glass-card p-5 space-y-4">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <Globe className="w-5 h-5 text-[color:var(--cap-ink)]" />
                Note écrite
              </h2>
              <span className={cn("text-[0.9375rem] whitespace-nowrap px-2 py-0.5 rounded-full border font-semibold", RISK_COLORS[data.risk_level] || RISK_COLORS.moderate)}>
                Risque {RISQUES[data.risk_level] || data.risk_level}
              </span>
              {data.generated_by === "gemini" && (
                <span className="text-[0.9375rem] whitespace-nowrap px-2 py-0.5 rounded-full bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border border-[color:var(--cap-line)]">Texte rédigé par l’IA</span>
              )}
              {data.generated_by === "template" && (
                <span className="text-[0.9375rem] whitespace-nowrap px-2 py-0.5 rounded-full bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] border border-[color:var(--cap-line)]">Écrit sans IA</span>
              )}
            </div>
            <p className="text-base font-semibold text-[color:var(--cap-ink)] leading-snug">{typo(data.headline || "")}</p>
          </div>
          <button
            onClick={handleCopy}
            className={cn(
              "flex items-center gap-1.5 px-3 py-1.5 rounded-[14px] text-[0.9375rem] transition-all flex-shrink-0",
              copiedBrief
                ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border border-[color:var(--cap-line)]"
                : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
            )}
          >
            {copiedBrief ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copiedBrief ? "Copié\u00a0!" : "Copier"}
          </button>
        </div>

        {/* Executive summary */}
        <div className="p-4 rounded-[18px] bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)]">
          <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink)] mb-1.5">En bref</p>
          <p className="text-[0.9375rem] leading-relaxed text-[color:var(--cap-ink)]">{typo(data.executive_summary || "")}</p>
        </div>

        {/* Sentiment metrics */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
          <div className="glass-card p-3 text-center">
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Tension des marchés</p>
            <p className={cn("text-2xl font-bold", heatColor(heatScore))}>{nombre(heatScore)}</p>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">/10</p>
          </div>
          <div className="glass-card p-3 text-center">
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Peur et avidité</p>
            <p className={cn("text-2xl font-bold", fearGreed.lu && fgColor(fearGreed.value))}>{fearGreed.lu ? fearGreed.value : "n.d."}</p>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">{fearGreed.label}</p>
          </div>
          <div className="glass-card p-3 col-span-2 md:col-span-1">
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1.5">Thèmes clés</p>
            <div className="flex flex-wrap gap-1">
              {(data.key_themes || []).slice(0, 4).map((theme: string, i: number) => (
                <span key={i} className="text-[0.9375rem] px-1.5 py-0.5 rounded bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border border-[color:var(--cap-line)]">
                  {typo(theme)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Geopolitical section */}
      <div className="glass-card p-5 space-y-3">
        <h3 className="font-semibold flex items-center gap-2 text-[0.9375rem]">
          <Globe className="w-4 h-4 text-[color:var(--cap-ink)]" />
          Ce qui se passe
        </h3>
        <div className="space-y-2 text-[0.9375rem]">
          <div className="flex flex-col sm:flex-row sm:items-start sm:gap-2">
            <span className="text-[color:var(--cap-ink-3)] text-[0.9375rem] sm:w-44 flex-shrink-0">La nouvelle en tête</span>
            <span className="font-semibold">{data.geopolitical.dominant_event}</span>
          </div>
          {data.geopolitical.mechanism && (
            <div className="flex flex-col sm:flex-row sm:items-start sm:gap-2">
              <span className="text-[color:var(--cap-ink-3)] text-[0.9375rem] sm:w-44 flex-shrink-0">Pourquoi cela compte</span>
              <span className="text-[color:var(--cap-ink)]">{typo(data.geopolitical.mechanism)}</span>
            </div>
          )}
          <div className="flex flex-col sm:flex-row sm:items-start sm:gap-2">
            <span className="text-[color:var(--cap-ink-3)] text-[0.9375rem] sm:w-44 flex-shrink-0">La suite</span>
            <span className="text-[color:var(--cap-ink)]">{typo(data.geopolitical.outlook || "")}</span>
          </div>
        </div>
        {(data.geopolitical.signals || []).length > 0 && (
          <div className="space-y-1">
            <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)]">Ce que montrent les prix</p>
            <ul className="space-y-1">
              {data.geopolitical.signals.map((s: string, i: number) => (
                <li key={i} className="flex items-start gap-2 text-[0.9375rem] text-[color:var(--cap-ink)]">
                  {typo(s)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {(data.geopolitical.themes || []).length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {data.geopolitical.themes.map((t: string, i: number) => (
              <span key={i} className="text-[0.9375rem] px-2 py-0.5 rounded bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border border-[color:var(--cap-line)]">
                {typo(t)}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Region breakdowns */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(REGION_META).map(([key, meta]) => {
          const region = (data.regions as any)[key];
          if (!region) return null;
          const sentimentKey = (region.sentiment || "").toLowerCase();
          return (
            <div key={key} className="glass-card p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-[0.9375rem] flex items-center gap-2">
                  {meta.label}
                </h4>
                <span className={cn("text-[0.9375rem] font-semibold first-letter:uppercase", SENTIMENT_COLORS[sentimentKey] || "text-[color:var(--cap-ink-3)]")}>
                  {region.sentiment}
                </span>
              </div>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink)] leading-relaxed">{typo(region.summary || "")}</p>
              {(region.top_assets || []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {region.top_assets.map((a: string, i: number) => (
                    <span key={i} className="text-[0.9375rem] px-1.5 py-0.5 rounded bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] border border-[color:var(--cap-line)]">
                      {a}
                    </span>
                  ))}
                </div>
              )}
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] flex items-start gap-1">
                <AlertTriangle className="w-5 h-5 flex-shrink-0 mt-0.5 text-[color:var(--cap-amber-ink)]" />
                {typo(region.key_risk || "")}
              </p>
            </div>
          );
        })}
      </div>

      {/* Trade implications */}
      <div className="glass-card p-5 space-y-2">
        <h3 className="font-semibold flex items-center gap-2 text-[0.9375rem]">
          <TrendingUp className="w-4 h-4 text-[color:var(--cap-up)]" />
          À regarder
        </h3>
        <p className="text-[0.9375rem] leading-relaxed text-[color:var(--cap-ink)]">{typo(data.trade_implications || "")}</p>
      </div>

      {/* News used */}
      {news?.length > 0 && (
        <div className="glass-card p-4 space-y-3">
          <h3 className="font-semibold flex items-center gap-2 text-[0.9375rem]">
            <Newspaper className="w-4 h-4 text-[color:var(--cap-ink)]" />
            Les nouvelles lues
          </h3>
          <div className="space-y-2">
            {news.slice(0, 6).map((n: any, i: number) => (
              <div key={i} className="flex items-start gap-3 py-2 border-b border-[color:var(--cap-line)] last:border-0">
                <span className={cn("text-[0.9375rem] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 mt-0.5", impactBadge(n.impact))}>
                  {EFFETS[n.impact] || "n.d."}
                </span>
                <div className="min-w-0">
                  <p className="text-[0.9375rem] font-semibold leading-snug">{n.title}</p>
                  <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-0.5">{n.source}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function InsightsPage() {
  const router = useRouter();

  const [period, setPeriod] = useState<Period>("week");
  const [mode, setMode] = useState<Mode>("A");
  const [customContext, setCustomContext] = useState("");
  const [includeCharts, setIncludeCharts] = useState(true);

  const [snapshot, setSnapshot] = useState<InsightsSnapshot | null>(null);
  const [generated, setGenerated] = useState<InsightsGenerated | null>(null);
  const [briefing, setBriefing] = useState<InsightsBriefing | null>(null);
  const [editedScript, setEditedScript] = useState("");

  const [loadingSnapshot, setLoadingSnapshot] = useState(false);
  const [loadingGenerate, setLoadingGenerate] = useState(false);
  const [loadingBrief, setLoadingBrief] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [scriptTab, setScriptTab] = useState<"doc" | "edit">("doc");

  const scriptRef = useRef<HTMLTextAreaElement>(null);

  // Load snapshot on mount / period change
  const loadSnapshot = async () => {
    setLoadingSnapshot(true);
    setError("");
    try {
      const data = await insightsAPI.snapshot(period);
      setSnapshot(data);
    } catch (e: any) {
      setError(e?.message || "Erreur lors du chargement du snapshot");
    } finally {
      setLoadingSnapshot(false);
    }
  };

  const buildRichScript = (script: InsightsScript, data: InsightsGenerated): string => {
    const videos = videosDe(script);
    const now = new Date().toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
    const modeLabel = videos.length > 1 ? `une série de ${videos.length === 3 ? "trois" : videos.length} vidéos` : `une vidéo de ${dureeDe(videos[0])} secondes`;
    const periodMap: Record<string, string> = { day: "un jour", week: "une semaine", month: "un mois" };
    const periodLabel = periodMap[data.period] || data.period;

    const sep = "─".repeat(24);
    const dblSep = "═".repeat(24);
    const lines: string[] = [];

    // Header
    lines.push(dblSep);
    lines.push(`  CaptenTDB, ${titreDuTexte(videos.length)}`);
    lines.push(`  ${now}, bilan sur ${periodLabel}, ${modeLabel}`);
    lines.push(dblSep);
    lines.push("");

    // Ce qui se passe : un titre et son texte, sans cadre (il ne s'alignait pas)
    if (script.geo_context) {
      lines.push("CE QUI SE PASSE");
      lines.push(sep);
      lines.push(script.geo_context);
      lines.push("");
    }

    videos.forEach((v, i) => {
      if (videos.length > 1) {
        lines.push(dblSep);
        lines.push(`  ${nomDeVideo(v, i, videos.length).toUpperCase()}`);
        lines.push(dblSep);
        lines.push("");
      }
      lines.push(`ACCROCHE  (0 à ${ACCROCHE_S} s)`);
      lines.push(sep);
      lines.push(v.hook || "");
      lines.push("");

      let cursor = ACCROCHE_S;   // chaque vidéo repart de zéro
      for (const seg of (v.segments || []) as any[]) {
        const dur = seg.duration_sec || 10;
        const heure = (t: number) => `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
        lines.push(`${(seg.label || seg.type || "Partie").toUpperCase()}  (${heure(cursor)} à ${heure(cursor + dur)})`);
        lines.push(sep);
        lines.push("");
        lines.push(seg.text || "");
        lines.push("");
        if (seg.geo_note) lines.push(`  Contexte\u00a0: ${seg.geo_note}`);
        if (seg.visual) lines.push(`  Réalisation\u00a0: ${seg.visual}`);
        if (seg.tool_url) lines.push(`  Page à filmer\u00a0: ${seg.tool_name ? seg.tool_name + ", " : ""}${seg.tool_url}`);
        lines.push("");
        cursor += dur;
      }
    });

    const total = compter(videos);
    lines.push(dblSep);
    lines.push(`Durée totale\u00a0: ~${total.secondes} secondes`);
    lines.push(`Mots\u00a0: ~${total.mots}`);
    lines.push(`Mentions de CaptenTDB\u00a0: ${total.mentions}`);
    lines.push("captentdb.fr");
    lines.push(dblSep);

    return aCopier(lines);
  };

  const handleGenerate = async () => {
    setLoadingGenerate(true);
    setError("");
    setBriefing(null);
    try {
      const data = await insightsAPI.generate({
        period,
        mode: mode as "A" | "B",
        custom_context: customContext,
        include_charts: includeCharts,
      });
      setGenerated(data);

      setEditedScript(buildRichScript(data.script, data));
    } catch (e: any) {
      setError(e?.message || "Erreur lors de la génération");
    } finally {
      setLoadingGenerate(false);
    }
  };

  const handleBrief = async () => {
    setLoadingBrief(true);
    setError("");
    try {
      const data = await insightsAPI.brief({ period, custom_context: customContext });
      setBriefing(data);
      setGenerated(null);
    } catch (e: any) {
      setError(e?.message || "Erreur lors de la génération du briefing");
    } finally {
      setLoadingBrief(false);
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(editedScript);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const videos = generated ? videosDe(generated.script) : [];
  const total = compter(videos);

  return (
    <><Bande titre="Scripts vidéo" />
    <div className="min-h-screen p-4 md:p-6 space-y-6">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="glass-card p-5 relative overflow-hidden"
      >
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-4">
          <p>Un texte et des images prêts à filmer, à partir des vrais prix.</p>
        </div>
      </motion.div>

      {/* Controls */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Period */}
        <div className="glass-card p-4 space-y-2">
          <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)]">Période</p>
          <div className="flex gap-2">
            {(["day", "week", "month"] as Period[]).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                aria-pressed={period === p}
                className={cn(
                  "flex-1 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
                  period === p
                    ? "bg-primary text-white"
                    : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
                )}
              >
                {p === "day" ? "Jour" : p === "week" ? "Semaine" : "Mois"}
              </button>
            ))}
          </div>
        </div>

        {/* Mode */}
        <div className="glass-card p-4 space-y-2">
          <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)]">Mode</p>
          <div className="flex gap-2">
            <button
              onClick={() => setMode("A")}
              aria-pressed={mode === "A"}
              className={cn(
                "flex-1 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
                mode === "A" ? "bg-primary text-white" : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
              )}
            >
              60 s
            </button>
            <button
              onClick={() => setMode("B")}
              aria-pressed={mode === "B"}
              className={cn(
                "flex-1 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
                mode === "B" ? "bg-primary text-white" : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
              )}
            >
              Série
            </button>
            <button
              onClick={() => setMode("BRIEF")}
              aria-pressed={mode === "BRIEF"}
              className={cn(
                "flex-1 py-2 rounded-[14px] text-[0.9375rem] font-semibold transition-all",
                mode === "BRIEF" ? "bg-primary text-white" : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
              )}
            >
              Note
            </button>
          </div>
          <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">
            {mode === "A" ? "Une vidéo d’environ 60 secondes" : mode === "B" ? "Trois vidéos qui se suivent" : "Une note à lire, sans consignes de tournage"}
          </p>
        </div>

        {/* Options */}
        <div className="glass-card p-4 space-y-3">
          <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)]">Options</p>
          {mode !== "BRIEF" && (
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeCharts}
                onChange={(e) => setIncludeCharts(e.target.checked)}
                className="rounded"
              />
              <span className="text-[0.9375rem]">Dessiner aussi les images</span>
            </label>
          )}
          {mode === "BRIEF" && (
            <p className="text-[0.9375rem] text-[color:var(--cap-ink)]">
              Seulement le texte, sans image.
            </p>
          )}
          <div className="flex gap-2">
            <button
              onClick={loadSnapshot}
              disabled={loadingSnapshot}
              className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[14px] bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[0.9375rem] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={cn("w-4 h-4", loadingSnapshot && "animate-spin")} />
              Lire les prix
            </button>
            {mode === "BRIEF" ? (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleBrief}
                disabled={loadingBrief}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[14px] bg-primary hover:bg-primary text-white font-bold text-[0.9375rem] transition-colors disabled:opacity-50"
              >
                {loadingBrief ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Globe className="w-4 h-4" />
                )}
                Écrire la note
              </motion.button>
            ) : (
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleGenerate}
                disabled={loadingGenerate}
                className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-[14px] bg-[color:var(--cap-ambre)] text-[color:var(--cap-ink)] font-bold text-[0.9375rem] transition-colors disabled:opacity-50"
              >
                {loadingGenerate ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                Écrire le texte
              </motion.button>
            )}
          </div>
        </div>
      </div>

      {/* Context input */}
      <div className="glass-card p-4">
        <label className="block text-[0.9375rem] font-semibold text-[color:var(--cap-ink-3)] mb-2">
          Une précision à ajouter (facultatif)
        </label>
        <textarea
          aria-label="Une précision à ajouter (facultatif)"
          value={customContext}
          onChange={(e) => setCustomContext(e.target.value)}
          placeholder="Par exemple : parler surtout de l’énergie cette semaine."
          className="w-full bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[14px] px-3 py-2 text-[0.9375rem] resize-none focus:outline-none focus:border-primary text-[color:var(--cap-ink)] placeholder:text-[color:var(--cap-ink-3)]"
          rows={2}
        />
      </div>

      {/* Error */}
      {error && (
        <div className="flex items-center gap-2 p-3 rounded-[18px] bg-[color:color-mix(in_srgb,var(--cap-down)_8%,white)] border border-[color:var(--cap-line)] text-[color:var(--cap-down)] text-[0.9375rem]">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Loading state */}
      {(loadingGenerate || loadingBrief) && (
        <div className="glass-card p-8 flex flex-col items-center gap-4">
          <Loader2 className={cn("w-10 h-10 animate-spin", loadingBrief ? "text-[color:var(--cap-ink)]" : "text-[color:var(--cap-amber-ink)]")} />
          <div className="text-center">
            <p className="font-semibold">Le texte s’écrit…</p>
            <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-1">
              {loadingBrief
                ? "Les prix et les nouvelles sont lus, puis la note s’écrit."
                : "Les prix et les nouvelles sont lus, puis le texte et les images se font."}
            </p>
          </div>
        </div>
      )}

      {/* Snapshot section */}
      {snapshot && !loadingGenerate && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
          {/* Sentiment bar */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="glass-card p-4 text-center">
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Tension des marchés</p>
              <p className={cn("text-3xl font-bold", heatColor(snapshot.heat_score))}>
                {nombre(snapshot.heat_score)}
              </p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">/10</p>
            </div>
            <div className="glass-card p-4 text-center">
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Peur et avidité</p>
              <p className={cn("text-3xl font-bold", snapshot.fear_greed.lu && fgColor(snapshot.fear_greed.value))}>
                {snapshot.fear_greed.lu ? snapshot.fear_greed.value : "n.d."}
              </p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">{snapshot.fear_greed.label}</p>
            </div>
            <div className="glass-card p-4 text-center">
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Actifs analysés</p>
              <p className="text-3xl font-bold text-[color:var(--cap-ink)]">
                {Object.values(snapshot.snapshot).reduce((acc: number, r: any) => acc + (r.assets?.length || 0), 0)}
              </p>
            </div>
            <div className="glass-card p-4 text-center">
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mb-1">Actualités</p>
              <p className="text-3xl font-bold text-[color:var(--cap-ink)]">{snapshot.news?.length || 0}</p>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">à lire</p>
            </div>
          </div>

          {/* Region cards */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
            {Object.entries(snapshot.snapshot).map(([key, data]: [string, any]) => (
              <RegionCard key={key} region={key} data={data} />
            ))}
          </div>

          {/* News */}
          {snapshot.news?.length > 0 && (
            <div className="glass-card p-4 space-y-3">
              <h2 className="font-semibold flex items-center gap-2 text-[0.9375rem]">
                <Newspaper className="w-4 h-4 text-[color:var(--cap-ink)]" />
                Les nouvelles
              </h2>
              <div className="space-y-2">
                {snapshot.news.slice(0, 6).map((n: any, i: number) => (
                  <div key={i} className="flex items-start gap-3 py-2 border-b border-[color:var(--cap-line)] last:border-0">
                    <span className={cn("text-[0.9375rem] font-bold px-1.5 py-0.5 rounded border flex-shrink-0 mt-0.5", impactBadge(n.impact))}>
                      {EFFETS[n.impact] || "n.d."}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[0.9375rem] font-semibold leading-snug">{n.title}</p>
                      <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] mt-0.5">{n.source}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* Generated content */}
      {generated && !loadingGenerate && (
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="space-y-4">
          {/* Script output */}
          <div className="glass-card p-5 space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-3">
              <h2 className="font-bold text-lg flex flex-wrap items-center gap-2">
                <FileText className="w-5 h-5 text-[color:var(--cap-amber-ink)]" />
                Le {titreDuTexte(videos.length)}
                {generated.script.generated_by === "gemini" && (
                  <span className="text-[0.9375rem] whitespace-nowrap px-2 py-0.5 rounded-full bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink)] border border-[color:var(--cap-line)]">
                    Texte rédigé par l’IA
                  </span>
                )}
                {generated.script.generated_by === "template" && (
                  <span className="text-[0.9375rem] whitespace-nowrap px-2 py-0.5 rounded-full bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)] border border-[color:var(--cap-line)]">
                    Écrit sans IA
                  </span>
                )}
              </h2>
              <div className="flex gap-2">
                <button
                  onClick={handleCopy}
                  className={cn(
                    "flex items-center gap-1.5 px-3 py-1.5 rounded-[14px] text-[0.9375rem] transition-all",
                    copied
                      ? "bg-[color:color-mix(in_srgb,var(--cap-up)_9%,white)] text-[color:var(--cap-up)] border border-[color:var(--cap-line)]"
                      : "bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[color:var(--cap-ink-3)]"
                  )}
                >
                  {copied ? <CheckCircle className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copied ? "Copié\u00a0!" : "Copier"}
                </button>
              </div>
            </div>

            {videos.map((v, n) => (
              <section key={n} aria-label={videos.length > 1 ? nomDeVideo(v, n, videos.length) : undefined}
                className={cn("space-y-4", n > 0 && "pt-6 border-t border-[color:var(--cap-line)]")}>
                {videos.length > 1 && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-bold text-lg">{typo(nomDeVideo(v, n, videos.length))}</h3>
                    <span className="flex items-center gap-1 text-[0.9375rem] text-[color:var(--cap-ink-3)]">
                      <Clock className="w-5 h-5" />
                      {dureeDe(v)} s
                    </span>
                  </div>
                )}
                {v.hook && (
                  <div className="p-4 rounded-[18px] bg-[color:color-mix(in_srgb,var(--cap-amber)_14%,white)] border border-[color:var(--cap-line)]">
                    <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-amber-ink)] mb-1">L’accroche</p>
                    <p className="text-[0.9375rem] font-semibold leading-relaxed">{typo(v.hook)}</p>
                  </div>
                )}
                <div className="space-y-5">
                  {(v.segments || []).map((seg: any, i: number) => (
                    <ScriptSegment key={i} segment={seg} index={i} />
                  ))}
                </div>
              </section>
            ))}

            {total.secondes > 0 && (
              <div className="flex items-center gap-2 text-[0.9375rem] text-[color:var(--cap-ink-3)] pt-2 border-t border-[color:var(--cap-line)]">
                <Clock className="w-5 h-5" />
                Durée totale estimée&nbsp;: {total.secondes} s
              </div>
            )}

            {/* ── Script brut enrichi ── */}
            <div className="space-y-3 pt-2 border-t border-[color:var(--cap-line)]">
              {/* Section header + tabs */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <p className="text-[0.9375rem] font-semibold flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[color:var(--cap-ink)]" />
                  Le texte à copier
                </p>
                <div className="flex items-center gap-1 bg-[color:var(--cap-surface-2)] rounded-[14px] p-1">
                  <button
                    onClick={() => setScriptTab("doc")}
                    aria-pressed={scriptTab === "doc"}
                    className={cn(
                      "px-3 py-1 rounded-md text-[0.9375rem] font-semibold transition-all",
                      scriptTab === "doc"
                        ? "bg-primary text-white"
                        : "text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
                    )}
                  >
                    Lire
                  </button>
                  <button
                    onClick={() => setScriptTab("edit")}
                    aria-pressed={scriptTab === "edit"}
                    className={cn(
                      "px-3 py-1 rounded-md text-[0.9375rem] font-semibold transition-all",
                      scriptTab === "edit"
                        ? "bg-primary text-white"
                        : "text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
                    )}
                  >
                    Modifier
                  </button>
                </div>
              </div>

              {/* Geopolitical context banner */}
              {generated.script.geo_context && (
                <div className="flex items-start gap-3 p-4 rounded-[18px] bg-[color:var(--cap-surface-2)]">
                  <Globe className="w-5 h-5 text-[color:var(--cap-ink)] flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[0.9375rem] font-semibold text-[color:var(--cap-ink)] mb-0.5">Ce qui se passe</p>
                    <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)] leading-relaxed">{typo(generated.script.geo_context || "")}</p>
                  </div>
                </div>
              )}

              {/* Document view */}
              {scriptTab === "doc" && (
                <div className="rounded-[18px] border border-[color:var(--cap-line)] bg-[color:var(--cap-surface-2)] overflow-hidden">
                  {/* Doc header */}
                  <div className="px-4 py-3 bg-[color:var(--cap-surface-2)] border-b border-[color:var(--cap-line)] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">
                        Environ {total.secondes} secondes
                      </span>
                    </div>
                    <button
                      onClick={handleCopy}
                      className={cn(
                        "flex items-center gap-1 text-[0.9375rem] px-2 py-1 rounded-md transition-all",
                        copied ? "text-[color:var(--cap-up)]" : "text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)]"
                      )}
                    >
                      {copied ? <CheckCircle className="w-5 h-5" /> : <Copy className="w-5 h-5" />}
                      {copied ? "Copié" : "Copier"}
                    </button>
                  </div>

                  {/* Content */}
                  <div tabIndex={0} role="region" aria-label="Le texte à copier" className="p-4 space-y-1 text-[0.9375rem] leading-relaxed text-[color:var(--cap-ink)] whitespace-pre-wrap max-h-[520px] overflow-y-auto">
                    {editedScript}
                  </div>

                  {/* Stats bar */}
                  <div className="px-4 py-2 border-t border-[color:var(--cap-line)] bg-[color:var(--cap-surface-2)] flex items-center gap-4 text-[0.9375rem] text-[color:var(--cap-ink-3)] flex-wrap">
                    <span className="flex items-center gap-1"><Clock className="w-5 h-5" /> {total.secondes} s</span>
                    <span className="flex items-center gap-1"><FileText className="w-5 h-5" /> ~{total.mots} mots</span>
                    <span className="flex items-center gap-1"><Sparkles className="w-5 h-5 text-[color:var(--cap-amber-ink)]" /> CaptenTDB cité {total.mentions} fois</span>
                    <span className="flex items-center gap-1"><Link2 className="w-5 h-5 text-[color:var(--cap-ink)]" /> {total.pages} {total.pages > 1 ? "pages" : "page"} à filmer</span>
                  </div>
                </div>
              )}

              {/* Edit view */}
              {scriptTab === "edit" && (
                <div className="space-y-2">
                  <textarea
                    ref={scriptRef}
                    aria-label="Le texte à copier"
                    value={editedScript}
                    onChange={(e) => setEditedScript(e.target.value)}
                    className="w-full bg-[color:var(--cap-surface-2)] border border-[color:var(--cap-line)] rounded-[14px] px-3 py-3 text-[0.9375rem] resize-none focus:outline-none focus:border-primary text-[color:var(--cap-ink)] leading-relaxed"
                    rows={22}
                    spellCheck={false}
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">
                      {editedScript.trim().split(/\s+/).length} mots, {editedScript.length} caractères
                    </span>
                    <button
                      onClick={() => setEditedScript(buildRichScript(generated.script, generated))}
                      className="text-[0.9375rem] text-[color:var(--cap-ink-3)] hover:text-[color:var(--cap-ink)] transition-colors"
                    >
                      Revenir au texte de départ
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Charts */}
          {generated.charts && Object.values(generated.charts).some(Boolean) && (
            <div className="space-y-3">
              <h2 className="font-bold text-lg flex items-center gap-2">
                <Image className="w-5 h-5 text-[color:var(--cap-amber-ink)]" />
                Les images
              </h2>
              <p className="text-[0.9375rem] text-[color:var(--cap-ink-3)]">
                Le bouton PNG télécharge chaque image. Votre logo et l’adresse du site y sont déjà.
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
                <ChartImage title="Hausses et baisses" b64={generated.charts.performance} icon={BarChart3} />
                <ChartImage title="La carte des marchés" b64={generated.charts.heatmap} icon={Flame} />
                <ChartImage title="L’humeur des cryptos" b64={generated.charts.fear_greed} icon={Gauge} />
                <ChartImage title="L’actif en tête" b64={generated.charts.top_asset} icon={TrendingUp} />
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* Briefing result */}
      {briefing && !loadingBrief && (
        <BriefingView
          data={briefing.briefing}
          heatScore={briefing.heat_score}
          fearGreed={briefing.fear_greed}
          news={briefing.news}
        />
      )}

      {/* Empty state */}
      {!snapshot && !generated && !briefing && !loadingSnapshot && !loadingGenerate && !loadingBrief && (
        <div className="glass-card p-12 text-center space-y-4">
          <Sparkles className="w-12 h-12 text-[color:var(--cap-amber-ink)] mx-auto" />
          <div>
            <p className="font-semibold text-lg">Que voulez-vous préparer&nbsp;?</p>
            <p className="text-[color:var(--cap-ink-3)] text-[0.9375rem] mt-2 max-w-md mx-auto">
              Lisez d’abord les prix, ou demandez tout de suite le texte de votre vidéo et ses images.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 flex-wrap pt-2">
            <button onClick={loadSnapshot} className="px-4 py-2 rounded-[14px] bg-[color:var(--cap-surface-2)] hover:bg-[color:var(--cap-surface-2)] text-[0.9375rem] transition-colors">
              Lire les prix
            </button>
            <button onClick={handleGenerate} className="px-4 py-2 rounded-[14px] bg-[color:var(--cap-ambre)] text-[color:var(--cap-ink)] font-bold text-[0.9375rem] transition-colors">
              Écrire le texte
            </button>
            <button onClick={handleBrief} className="px-4 py-2 rounded-[14px] bg-primary hover:bg-primary text-white font-bold text-[0.9375rem] transition-colors">
              Écrire la note
            </button>
          </div>
        </div>
      )}
    </div></>
  );
}
