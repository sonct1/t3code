import { useMemo, useState } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { RefreshCwIcon, SparklesIcon } from "lucide-react";

import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { useThreadProjection } from "../state/entities";
import { cn } from "../lib/utils";
import { formatCacheHit } from "./tokenCache";
import { useCustomThreadsData } from "./useCustomThreadsData";

interface NormalizedTokenStats {
  threadTitle: string;
  environmentLabel: string;
  branch: string | null;
  usedTokens: number;
  maxTokens: number | null;
  totalProcessedTokens: number | null;
  inputTokens: number | null;
  cachedInputTokens: number | null;
  uncachedInputTokens: number | null;
  outputTokens: number | null;
  reasoningOutputTokens: number | null;
  lastUsedTokens: number | null;
  lastInputTokens: number | null;
  lastCachedInputTokens: number | null;
  lastUncachedInputTokens: number | null;
  lastOutputTokens: number | null;
  lastReasoningOutputTokens: number | null;
  toolUses: number | null;
  durationMs: number | null;
  autoCompactThreshold: number | null;
  costLabel: string | null;
  isDemo: boolean;
}

function fmtTokens(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(Math.round(n));
}

function fmtDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return "—";
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(1)}s`;
}

type UsageTone = "warning" | "error" | null;

const RING_RADIUS = 5.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function contextTone(pct: number | null): UsageTone {
  if (pct == null) return null;
  if (pct >= 90) return "error";
  if (pct >= 80) return "warning";
  return null;
}

/** Row matching stock ThreadDetailsUsage UsageRow (3px bar, shared value column). */
function MetricRow({
  label,
  value,
  fill = null,
  tick = null,
  tone = null,
  muted = false,
}: {
  readonly label: string;
  readonly value: string;
  /** Bar fill 0–100. Null renders a text-only row. */
  readonly fill?: number | null;
  readonly tick?: number | null;
  readonly tone?: UsageTone;
  readonly muted?: boolean;
}) {
  const fillWidth = fill == null ? null : Math.min(100, Math.max(0, fill));
  return (
    <div className="col-span-3 grid h-6 grid-cols-subgrid items-center rounded-lg px-2.5">
      <span className="max-w-28 truncate text-muted-foreground">{label}</span>
      {fillWidth !== null ? (
        <span className="relative h-[3px] rounded-full bg-muted-foreground/20 forced-colors:outline">
          {fillWidth > 0 ? (
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full forced-colors:bg-[Highlight]",
                tone === "error"
                  ? "bg-error"
                  : tone === "warning"
                    ? "bg-warning"
                    : muted
                      ? "bg-muted-foreground"
                      : "bg-foreground/80",
              )}
              style={{ width: `max(${fillWidth}%, 6px)` }}
            />
          ) : null}
          {tick !== null ? (
            <span
              aria-hidden
              className="absolute -top-[3px] h-[9px] w-px -translate-x-1/2 bg-foreground/75"
              style={{ left: `clamp(0.5px, ${tick}%, calc(100% - 0.5px))` }}
            />
          ) : null}
        </span>
      ) : null}
      <span
        className={cn(
          "text-end font-medium whitespace-nowrap tabular-nums",
          fillWidth === null && "col-span-2",
          tone === "error"
            ? "text-error-foreground light:brightness-85"
            : tone === "warning"
              ? "text-warning-foreground light:brightness-85"
              : fillWidth === null
                ? "text-muted-foreground"
                : "text-foreground/80",
        )}
      >
        {value}
      </span>
    </div>
  );
}

export function ThreadTokenInspector({ threadRef }: { threadRef: ScopedThreadRef }) {
  const [open, setOpen] = useState(false);
  const [demoTurnBump, setDemoTurnBump] = useState(0);
  const [previewSample, setPreviewSample] = useState(false);

  const { allThreads } = useCustomThreadsData();
  const projection = useThreadProjection(threadRef);
  const key = `${threadRef.environmentId}:${threadRef.threadId}`;
  const activeItem = allThreads.find((thread) => thread.key === key);

  const stats: NormalizedTokenStats | null = useMemo(() => {
    if (!activeItem || (!projection && !activeItem.isDemo && !previewSample)) return null;

    // 1. Real thread projection with live contextUsage (unless user toggled sample preview)
    if (!activeItem.isDemo && !previewSample && projection) {
      const proj = projection.projection;
      const activeProviderThread =
        proj.providerThreads.find((pt) => pt.id === proj.thread.activeProviderThreadId) ??
        proj.providerThreads.at(-1) ??
        null;
      const u = activeProviderThread?.contextUsage ?? null;

      // Always compute turn-level aggregation so partial contextUsage (e.g. ACP reporting only
      // usedTokens/maxTokens) still falls back to turn.tokenUsage when available.
      const turns = proj.providerTurns ?? [];
      let sumIn = 0;
      let sumCached = 0;
      let hasInput = false;
      let cacheComplete = true;
      let sumOut = 0;
      let sumReason = 0;
      let turnLastIn: number | null = null;
      let turnLastCached: number | null = null;
      let turnLastOut: number | null = null;
      let turnLastReason: number | null = null;
      let hasAnyTurnUsage = false;
      for (const turn of turns) {
        const tu = turn.tokenUsage;
        if (tu) {
          hasAnyTurnUsage = true;
          if (tu.inputTokens != null) hasInput = true;
          if (tu.inputTokens == null || (tu.inputTokens > 0 && tu.cachedInputTokens == null)) {
            cacheComplete = false;
          }
          sumIn += tu.inputTokens ?? 0;
          sumCached += tu.cachedInputTokens ?? 0;
          sumOut += tu.outputTokens ?? 0;
          sumReason += tu.reasoningOutputTokens ?? 0;
          turnLastIn = tu.inputTokens ?? null;
          turnLastCached = tu.cachedInputTokens ?? null;
          turnLastOut = tu.outputTokens ?? null;
          turnLastReason = tu.reasoningOutputTokens ?? null;
        }
      }

      if (u || hasAnyTurnUsage) {
        // Keep both counts on the same basis. A context-only report can omit both.
        const input = u?.inputTokens ?? (hasInput ? sumIn : null);
        const cached = u?.inputTokens != null
          ? u.cachedInputTokens ?? null
          : hasInput && cacheComplete ? sumCached : null;
        const uncached =
          input != null && cached != null && input >= cached ? input - cached : null;
        const output = u?.outputTokens ?? (hasAnyTurnUsage ? sumOut : null);
        const reasoning =
          u?.reasoningOutputTokens ?? (hasAnyTurnUsage && sumReason > 0 ? sumReason : null);
        const totalProcessed =
          u?.totalProcessedTokens ??
          (input != null || output != null ? (input ?? 0) + (output ?? 0) : null);

        const lastInput = u?.lastInputTokens ?? (hasAnyTurnUsage ? turnLastIn : null);
        const lastCached = u?.lastInputTokens != null
          ? u.lastCachedInputTokens ?? null
          : turnLastCached;
        const lastUncached =
          lastInput != null && lastCached != null && lastInput >= lastCached
            ? lastInput - lastCached
            : null;
        const lastOutput = u?.lastOutputTokens ?? (hasAnyTurnUsage ? turnLastOut : null);
        const lastReasoning =
          u?.lastReasoningOutputTokens ?? (hasAnyTurnUsage ? turnLastReason : null);

        return {
          threadTitle: activeItem.title,
          environmentLabel: activeItem.environmentLabel,
          branch: activeItem.branch,
          usedTokens: u?.usedTokens ?? (hasAnyTurnUsage ? sumIn + sumOut : 0),
          maxTokens: u?.maxTokens ?? null,
          totalProcessedTokens: totalProcessed,
          inputTokens: input,
          cachedInputTokens: cached,
          uncachedInputTokens: uncached,
          outputTokens: output,
          reasoningOutputTokens: reasoning,
          lastUsedTokens:
            u?.lastUsedTokens ??
            (lastInput != null || lastOutput != null
              ? (lastInput ?? 0) + (lastOutput ?? 0)
              : null),
          lastInputTokens: lastInput,
          lastCachedInputTokens: lastCached,
          lastUncachedInputTokens: lastUncached,
          lastOutputTokens: lastOutput,
          lastReasoningOutputTokens: lastReasoning,
          toolUses: u?.toolUses ?? null,
          durationMs: u?.durationMs ?? null,
          autoCompactThreshold: u?.autoCompactThreshold ?? null,
          costLabel: u?.cost
            ? `${u.cost.currency === "USD" ? "$" : ""}${u.cost.amount.toFixed(4)}`
            : null,
          isDemo: false,
        };
      }
      return {
        threadTitle: activeItem.title,
        environmentLabel: activeItem.environmentLabel,
        branch: activeItem.branch,
        usedTokens: 0,
        maxTokens: null,
        totalProcessedTokens: null,
        inputTokens: null,
        cachedInputTokens: null,
        uncachedInputTokens: null,
        outputTokens: null,
        reasoningOutputTokens: null,
        lastUsedTokens: null,
        lastInputTokens: null,
        lastCachedInputTokens: null,
        lastUncachedInputTokens: null,
        lastOutputTokens: null,
        lastReasoningOutputTokens: null,
        toolUses: null,
        durationMs: null,
        autoCompactThreshold: null,
        costLabel: null,
        isDemo: false,
      };
    }

    // 2. Demo thread realistic telemetry (refreshes when simulating a turn)
    const seed = activeItem.key.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const bump = demoTurnBump * 6_400;
    const maxTokens = 200_000;
    const usedTokens = Math.min(maxTokens, 28_000 + (seed % 55) * 1_100 + bump);
    const cached = Math.round(usedTokens * 0.83);
    const uncached = Math.max(0, usedTokens - cached);
    const output = 4_200 + (seed % 19) * 320 + demoTurnBump * 1_150;
    const reasoning = Math.round(output * 0.35);
    const totalProcessed = usedTokens + output + demoTurnBump * 12_000;
    const lastCached = 18_400 + (seed % 9) * 900 + demoTurnBump * 2_200;
    const lastUncached = 2_100 + (seed % 7) * 240;
    const lastOutput = 980 + (seed % 5) * 180;
    const lastReasoning = Math.round(lastOutput * 0.32);

    return {
      threadTitle: activeItem.title,
      environmentLabel: activeItem.environmentLabel,
      branch: activeItem.branch,
      usedTokens,
      maxTokens,
      totalProcessedTokens: totalProcessed,
      inputTokens: usedTokens,
      cachedInputTokens: cached,
      uncachedInputTokens: uncached,
      outputTokens: output,
      reasoningOutputTokens: reasoning,
      lastUsedTokens: lastCached + lastUncached + lastOutput,
      lastInputTokens: lastCached + lastUncached,
      lastCachedInputTokens: lastCached,
      lastUncachedInputTokens: lastUncached,
      lastOutputTokens: lastOutput,
      lastReasoningOutputTokens: lastReasoning,
      toolUses: 4 + (seed % 8) + demoTurnBump * 2,
      durationMs: 3_400 + (seed % 6) * 850,
      autoCompactThreshold: 160_000,
      costLabel: `$${((uncached * 0.000003) + (cached * 0.0000003) + (output * 0.000015)).toFixed(4)}`,
      isDemo: true,
    };
  }, [activeItem, projection, demoTurnBump, previewSample]);

  if (!stats) return null;

  const cacheHit = formatCacheHit(stats.inputTokens, stats.cachedInputTokens);
  const lastHit = formatCacheHit(stats.lastInputTokens, stats.lastCachedInputTokens);
  const pct =
    stats.maxTokens && stats.maxTokens > 0
      ? Math.min(100, Math.round((stats.usedTokens / stats.maxTokens) * 100))
      : null;
  const tone = contextTone(pct);
  const ringOffset =
    RING_CIRCUMFERENCE * (1 - Math.min(100, Math.max(0, pct ?? 0)) / 100);
  const tick =
    stats.maxTokens != null &&
    stats.maxTokens > 0 &&
    stats.autoCompactThreshold != null &&
    stats.autoCompactThreshold > 0 &&
    stats.autoCompactThreshold < stats.maxTokens
      ? (stats.autoCompactThreshold / stats.maxTokens) * 100
      : null;
  const hasDetailedUsage =
    stats.totalProcessedTokens != null ||
    stats.inputTokens != null ||
    stats.outputTokens != null ||
    stats.lastInputTokens != null ||
    stats.lastOutputTokens != null;
  const lastTurnMeta = [
    lastHit ? `${lastHit} cached` : null,
    stats.toolUses != null ? `${stats.toolUses} tools` : null,
    stats.durationMs != null ? fmtDuration(stats.durationMs) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        openOnHover
        delay={0}
        closeDelay={120}
        render={<button type="button" data-composer-token-inspector />}
        className={cn(
          "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-md px-1.5 text-xs font-medium whitespace-nowrap tabular-nums transition-colors",
          open
            ? "bg-accent text-foreground"
            : "text-muted-foreground hover:bg-accent hover:text-foreground",
        )}
        aria-label={[
          `Thread tokens: ${fmtTokens(stats.usedTokens)}${stats.maxTokens ? ` / ${fmtTokens(stats.maxTokens)}` : ""}`,
          cacheHit ? `${cacheHit} cached` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <svg
          className="size-3.5 shrink-0 -rotate-90"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <circle
            cx="8"
            cy="8"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            className="text-muted-foreground/30"
          />
          <circle
            cx="8"
            cy="8"
            r={RING_RADIUS}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeDasharray={RING_CIRCUMFERENCE}
            strokeDashoffset={ringOffset}
            className={cn(
              tone === "error"
                ? "text-error"
                : tone === "warning"
                  ? "text-warning"
                  : "text-muted-foreground/80",
            )}
          />
        </svg>
        <span
          className={cn(
            "hidden @min-[34rem]/composer-footer:inline",
            tone === "error"
              ? "text-error-foreground light:brightness-85"
              : tone === "warning"
                ? "text-warning-foreground light:brightness-85"
                : "text-foreground/80",
          )}
        >
          {stats.usedTokens > 0
            ? `${fmtTokens(stats.usedTokens)}${stats.maxTokens ? ` / ${fmtTokens(stats.maxTokens)}` : ""}`
            : "Tokens"}
        </span>
      </PopoverTrigger>

      <PopoverPopup
        side="top"
        align="end"
        width="md"
        padding="none"
        initialFocus={false}
        aria-label="Thread Token Telemetry"
      >
        <div className="p-1.5 text-xs">
          <div className="px-2.5 pt-1.5 pb-1">
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate font-medium text-foreground">Context window</span>
              <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                {pct !== null ? `${pct}% used` : stats.usedTokens > 0 ? "No limit reported" : "No data"}
              </span>
            </div>
            <div className="mt-0.5 truncate text-2xs text-muted-foreground">
              {stats.threadTitle} · {stats.environmentLabel}
              {stats.branch ? ` (${stats.branch})` : ""}
            </div>
          </div>

          <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 gap-y-1 text-xs">
            <MetricRow
              label="Context"
              fill={pct}
              tick={tick}
              tone={tone}
              muted
              value={
                stats.maxTokens
                  ? `${fmtTokens(stats.usedTokens)} / ${fmtTokens(stats.maxTokens)}`
                  : fmtTokens(stats.usedTokens)
              }
            />
          </div>
          {stats.autoCompactThreshold ? (
            <div className="px-2.5 pt-0.5 pb-1 text-2xs text-muted-foreground">
              Auto-compact at {fmtTokens(stats.autoCompactThreshold)}
            </div>
          ) : null}

          {hasDetailedUsage ? (
            <>
              <div className="mx-2.5 my-1.5 h-px bg-border" />

              <div className="flex items-baseline justify-between gap-2 px-2.5 pb-1 text-2xs font-medium text-muted-foreground">
                <span>Thread totals</span>
                {stats.costLabel ? (
                  <span className="font-mono tabular-nums">{stats.costLabel}</span>
                ) : null}
              </div>
              <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 gap-y-1 text-xs">
                <MetricRow label="Cache hit" value={cacheHit ?? "—"} />
                <MetricRow
                  label="Total processed"
                  value={fmtTokens(stats.totalProcessedTokens)}
                />
                <MetricRow
                  label="Cached input"
                  value={fmtTokens(stats.cachedInputTokens)}
                />
                <MetricRow
                  label="Uncached input"
                  value={fmtTokens(stats.uncachedInputTokens)}
                />
                <MetricRow label="Output" value={fmtTokens(stats.outputTokens)} />
                <MetricRow
                  label="Reasoning"
                  value={fmtTokens(stats.reasoningOutputTokens)}
                />
              </div>

              <div className="mx-2.5 my-1.5 h-px bg-border" />

              <div className="flex items-baseline justify-between gap-2 px-2.5 pb-1 text-2xs font-medium text-muted-foreground">
                <span>Last turn</span>
                {lastTurnMeta ? (
                  <span className="truncate font-normal tabular-nums">{lastTurnMeta}</span>
                ) : null}
              </div>
              <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 gap-y-1 text-xs">
                <MetricRow
                  label="Uncached in"
                  value={fmtTokens(stats.lastUncachedInputTokens)}
                />
                <MetricRow
                  label="Cached in"
                  value={fmtTokens(stats.lastCachedInputTokens)}
                />
                <MetricRow
                  label="Output"
                  value={fmtTokens(stats.lastOutputTokens)}
                />
                <MetricRow
                  label="Reasoning"
                  value={fmtTokens(stats.lastReasoningOutputTokens)}
                />
              </div>
            </>
          ) : (
            <div className="px-2.5 py-1.5 text-2xs text-muted-foreground">
              Detailed input/output/cache breakdown is not reported by this provider
              (context window only).
            </div>
          )}

          {stats.isDemo ? (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border px-2.5 pt-1.5 text-2xs text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <SparklesIcon className="size-3" />
                {previewSample ? "Sample preview" : "Demo telemetry"}
              </span>
              <div className="flex items-center gap-1">
                {previewSample ? (
                  <button
                    type="button"
                    onClick={() => setPreviewSample(false)}
                    className="rounded-md border border-border px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  >
                    Live
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setDemoTurnBump((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-border px-1.5 py-0.5 text-foreground hover:bg-accent"
                >
                  <RefreshCwIcon className="size-2.5" />
                  Simulate turn
                </button>
              </div>
            </div>
          ) : stats.usedTokens === 0 ? (
            <div className="mt-1.5 flex items-center justify-between gap-2 border-t border-border px-2.5 pt-1.5 text-2xs text-muted-foreground">
              <span>No token data (Replay / new thread)</span>
              <button
                type="button"
                onClick={() => setPreviewSample(true)}
                className="rounded-md border border-border px-1.5 py-0.5 text-foreground hover:bg-accent"
              >
                Preview sample
              </button>
            </div>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
