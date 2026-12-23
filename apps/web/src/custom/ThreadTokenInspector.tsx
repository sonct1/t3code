import { useMemo, useState } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { RefreshCwIcon, SparklesIcon } from "lucide-react";

import { ThreadDetailsSection } from "../components/chat/ThreadDetailsSection";
import { UsageRow, type UsageTone } from "../components/chat/ThreadDetailsUsage";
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

const RING_RADIUS = 5.5;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function contextTone(pct: number | null): UsageTone {
  if (pct == null) return null;
  if (pct >= 90) return "error";
  if (pct >= 80) return "warning";
  return null;
}

function RowTooltip({ label, value }: { readonly label: string; readonly value: string }) {
  return (
    <span className="text-foreground">
      {label}: {value}
    </span>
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
        sideOffset={6}
        padding="none"
        initialFocus={false}
        aria-label="Thread Token Telemetry"
        className="w-[min(var(--thread-details-panel-width),calc(100vw-2rem))] rounded-2xl"
      >
        <div className="text-xs">
          <ThreadDetailsSection
            headingId="thread-token-context-heading"
            title="Context window"
            showHeading={false}
          >
            <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
              <UsageRow
                label="Context"
                fill={pct}
                tone={tone}
                tick={tick}
                muted
                value={
                  stats.maxTokens
                    ? `${fmtTokens(stats.usedTokens)} / ${fmtTokens(stats.maxTokens)}`
                    : fmtTokens(stats.usedTokens)
                }
                ariaValue={
                  pct !== null
                    ? `${pct}% used`
                    : `${fmtTokens(stats.usedTokens)} tokens used`
                }
                description={
                  pct !== null
                    ? [`${pct}% used`, stats.autoCompactThreshold ? `Auto-compact at ${fmtTokens(stats.autoCompactThreshold)}` : ""].filter(Boolean)
                    : []
                }
                tooltip={
                  <div className="flex flex-col gap-0.5">
                    <span className="text-foreground">
                      {pct !== null
                        ? `Context: ${pct}% used`
                        : `Context: ${fmtTokens(stats.usedTokens)} tokens used`}
                    </span>
                    {stats.maxTokens ? (
                      <span className="text-muted-foreground">
                        {stats.usedTokens.toLocaleString()} of{" "}
                        {stats.maxTokens.toLocaleString()} tokens
                      </span>
                    ) : null}
                    {stats.autoCompactThreshold ? (
                      <span className="text-muted-foreground">
                        Auto-compact at{" "}
                        {stats.autoCompactThreshold.toLocaleString()} tokens
                      </span>
                    ) : null}
                  </div>
                }
              />
            </div>
          </ThreadDetailsSection>

          {hasDetailedUsage ? (
            <>
              <ThreadDetailsSection
                headingId="thread-token-totals-heading"
                title="Thread totals"
                actions={
                  stats.costLabel ? (
                    <span className="font-mono text-2xs text-muted-foreground tabular-nums">
                      {stats.costLabel}
                    </span>
                  ) : undefined
                }
              >
                <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 gap-y-1 text-xs">
                  <UsageRow
                    label="Cache hit"
                    fill={null}
                    tone={null}
                    value={cacheHit ?? "—"}
                    tooltip={<RowTooltip label="Cache hit" value={cacheHit ?? "—"} />}
                  />
                  <UsageRow
                    label="Total processed"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.totalProcessedTokens)}
                    tooltip={
                      <RowTooltip
                        label="Total processed"
                        value={fmtTokens(stats.totalProcessedTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Cached input"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.cachedInputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Cached input"
                        value={fmtTokens(stats.cachedInputTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Uncached input"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.uncachedInputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Uncached input"
                        value={fmtTokens(stats.uncachedInputTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Output"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.outputTokens)}
                    tooltip={<RowTooltip label="Output" value={fmtTokens(stats.outputTokens)} />}
                  />
                  <UsageRow
                    label="Reasoning"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.reasoningOutputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Reasoning"
                        value={fmtTokens(stats.reasoningOutputTokens)}
                      />
                    }
                  />
                </div>
              </ThreadDetailsSection>

              <ThreadDetailsSection
                headingId="thread-token-last-turn-heading"
                title="Last turn"
                actions={
                  lastTurnMeta ? (
                    <span className="text-2xs font-normal text-muted-foreground tabular-nums">
                      {lastTurnMeta}
                    </span>
                  ) : undefined
                }
              >
                <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 gap-y-1 text-xs">
                  <UsageRow
                    label="Cache hit"
                    fill={null}
                    tone={null}
                    value={lastHit ?? "—"}
                    tooltip={<RowTooltip label="Last turn cache hit" value={lastHit ?? "—"} />}
                  />
                  <UsageRow
                    label="Uncached in"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.lastUncachedInputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Last turn uncached in"
                        value={fmtTokens(stats.lastUncachedInputTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Cached in"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.lastCachedInputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Last turn cached in"
                        value={fmtTokens(stats.lastCachedInputTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Output"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.lastOutputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Last turn output"
                        value={fmtTokens(stats.lastOutputTokens)}
                      />
                    }
                  />
                  <UsageRow
                    label="Reasoning"
                    fill={null}
                    tone={null}
                    value={fmtTokens(stats.lastReasoningOutputTokens)}
                    tooltip={
                      <RowTooltip
                        label="Last turn reasoning"
                        value={fmtTokens(stats.lastReasoningOutputTokens)}
                      />
                    }
                  />
                </div>
              </ThreadDetailsSection>
            </>
          ) : (
            <ThreadDetailsSection
              headingId="thread-token-note-heading"
              title="Token details"
              showHeading={false}
            >
              <div className="px-2.5 py-1 text-2xs text-muted-foreground">
                Detailed input/output/cache breakdown is not reported by this provider
                (context window only).
              </div>
            </ThreadDetailsSection>
          )}

          {stats.isDemo ? (
            <ThreadDetailsSection
              headingId="thread-token-demo-heading"
              title="Demo actions"
              showHeading={false}
            >
              <div className="flex items-center justify-between gap-2 px-2.5 text-2xs text-muted-foreground">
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
            </ThreadDetailsSection>
          ) : stats.usedTokens === 0 ? (
            <ThreadDetailsSection
              headingId="thread-token-empty-heading"
              title="Demo actions"
              showHeading={false}
            >
              <div className="flex items-center justify-between gap-2 px-2.5 text-2xs text-muted-foreground">
                <span>No token data (Replay / new thread)</span>
                <button
                  type="button"
                  onClick={() => setPreviewSample(true)}
                  className="rounded-md border border-border px-1.5 py-0.5 text-foreground hover:bg-accent"
                >
                  Preview sample
                </button>
              </div>
            </ThreadDetailsSection>
          ) : null}
        </div>
      </PopoverPopup>
    </Popover>
  );
}
