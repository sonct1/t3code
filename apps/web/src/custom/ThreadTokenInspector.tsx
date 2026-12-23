import { useMemo, useState } from "react";
import type { ScopedThreadRef } from "@t3tools/contracts";
import { RefreshCwIcon, SparklesIcon } from "lucide-react";

import { ComposerControl } from "../components/chat/ComposerControl";
import { ThreadDetailsSection } from "../components/chat/ThreadDetailsSection";
import { UsageRow, type UsageTone } from "../components/chat/ThreadDetailsUsage";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { useQuietThreadVisibleTurnItems, useThreadProjection } from "../state/entities";
import { cn } from "../lib/utils";
import { deriveThreadTokenStats, type DerivedThreadTokenStats } from "./threadTokenStats";
import { formatCacheHit } from "./tokenCache";
import { useCustomThreadsData } from "./useCustomThreadsData";

interface NormalizedTokenStats extends DerivedThreadTokenStats {
  readonly isDemo: boolean;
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
  const visibleTurnItems = useQuietThreadVisibleTurnItems(threadRef);
  const key = `${threadRef.environmentId}:${threadRef.threadId}`;
  const activeItem = allThreads.find((thread) => thread.key === key);

  const stats: NormalizedTokenStats | null = useMemo(() => {
    if (!activeItem || (!projection && !activeItem.isDemo && !previewSample)) return null;

    if (!activeItem.isDemo && !previewSample && projection) {
      return {
        ...deriveThreadTokenStats(projection.projection, visibleTurnItems ?? []),
        isDemo: false,
      };
    }

    // Demo thread / sample preview telemetry
    const seed = activeItem.key.split("").reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    const bump = demoTurnBump * 6_400;
    const maxTokens = 200_000;
    const usedTokens = Math.min(maxTokens, 28_000 + (seed % 55) * 1_100 + bump);
    const cached = Math.round(usedTokens * 0.83);
    const uncached = Math.max(0, usedTokens - cached);
    const output = 4_200 + (seed % 19) * 320 + demoTurnBump * 1_150;
    const reasoning = Math.round(output * 0.35);
    const lastCached = 18_400 + (seed % 9) * 900 + demoTurnBump * 2_200;
    const lastUncached = 2_100 + (seed % 7) * 240;
    const lastOutput = 980 + (seed % 5) * 180;
    const lastReasoning = Math.round(lastOutput * 0.32);

    return {
      usedTokens,
      maxTokens,
      usedPercentage: Math.round((usedTokens / maxTokens) * 100),
      inputTokens: usedTokens,
      cachedInputTokens: cached,
      uncachedInputTokens: uncached,
      outputTokens: output,
      reasoningOutputTokens: reasoning,
      activeTurnCount: 3 + (seed % 5) + demoTurnBump,
      lastInputTokens: lastCached + lastUncached,
      lastCachedInputTokens: lastCached,
      lastUncachedInputTokens: lastUncached,
      lastOutputTokens: lastOutput,
      lastReasoningOutputTokens: lastReasoning,
      toolUses: 4 + (seed % 8) + demoTurnBump * 2,
      durationMs: 3_400 + (seed % 6) * 850,
      autoCompactThreshold: 160_000,
      costLabel: `$${(uncached * 0.000003 + cached * 0.0000003 + output * 0.000015).toFixed(4)}`,
      isDemo: true,
    };
  }, [activeItem, projection, visibleTurnItems, demoTurnBump, previewSample]);

  if (!stats) return null;

  const cacheHit = formatCacheHit(stats.inputTokens, stats.cachedInputTokens);
  const lastHit = formatCacheHit(stats.lastInputTokens, stats.lastCachedInputTokens);
  const pct = stats.usedPercentage;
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
    stats.inputTokens != null ||
    stats.outputTokens != null ||
    stats.lastInputTokens != null ||
    stats.lastOutputTokens != null;
  const activeTurnsMeta = [
    stats.activeTurnCount > 0
      ? `${stats.activeTurnCount} ${stats.activeTurnCount === 1 ? "turn" : "turns"}`
      : null,
    stats.costLabel,
  ]
    .filter(Boolean)
    .join(" · ");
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
        render={
          <ComposerControl
            size="sm"
            data-composer-token-inspector=""
            className={cn(
              "gap-1.5 px-1.5 font-normal tabular-nums",
              open ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          />
        }
        aria-label={[
          `Thread tokens: ${fmtTokens(stats.usedTokens)}${stats.maxTokens ? ` / ${fmtTokens(stats.maxTokens)}` : ""}`,
          cacheHit ? `${cacheHit} cached` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <svg
          data-composer-control-icon=""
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
          data-composer-control-label=""
          className={cn(
            "hidden tabular-nums @min-[34rem]/composer-footer:inline",
            tone === "error"
              ? "text-error-foreground light:brightness-85"
              : tone === "warning"
                ? "text-warning-foreground light:brightness-85"
                : "text-muted-foreground",
          )}
        >
          {stats.usedTokens > 0
            ? `${fmtTokens(stats.usedTokens)}${stats.maxTokens ? ` / ${fmtTokens(stats.maxTokens)}` : ""}`
            : "Tokens"}
        </span>
        {cacheHit ? (
          <span
            data-composer-control-label=""
            className="hidden text-muted-foreground tabular-nums @min-[40rem]/composer-footer:inline"
          >
            · {cacheHit}
          </span>
        ) : null}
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
                    ? [
                        `${pct}% used`,
                        stats.autoCompactThreshold
                          ? `Auto-compact at ${fmtTokens(stats.autoCompactThreshold)}`
                          : "",
                      ].filter(Boolean)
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
            {pct !== null || stats.autoCompactThreshold !== null ? (
              <div className="flex items-center justify-between gap-2 px-2.5 pt-0.5 text-2xs text-muted-foreground tabular-nums">
                <span>{pct !== null ? `${pct}% used` : ""}</span>
                <span>
                  {stats.autoCompactThreshold
                    ? `Auto-compact at ${fmtTokens(stats.autoCompactThreshold)}`
                    : !hasDetailedUsage
                      ? "Context window only"
                      : ""}
                </span>
              </div>
            ) : null}
          </ThreadDetailsSection>

          {hasDetailedUsage ? (
            <>
              <section
                aria-labelledby="thread-token-totals-heading"
                className="border-t border-border/65 px-2 py-2"
              >
                <div className="mb-1 flex items-center justify-between gap-2 px-2.5">
                  <h3
                    id="thread-token-totals-heading"
                    className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
                  >
                    Active provider turns
                  </h3>
                  {activeTurnsMeta ? (
                    <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                      {activeTurnsMeta}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
                  <UsageRow
                    label="Cache hit"
                    fill={null}
                    tone={null}
                    value={cacheHit ?? "—"}
                    tooltip={<RowTooltip label="Cache hit" value={cacheHit ?? "—"} />}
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
                  {stats.reasoningOutputTokens != null && stats.reasoningOutputTokens > 0 ? (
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
                  ) : null}
                </div>
              </section>

              <section
                aria-labelledby="thread-token-last-turn-heading"
                className="border-t border-border/65 px-2 py-2"
              >
                <div className="mb-1 flex items-center justify-between gap-2 px-2.5">
                  <h3
                    id="thread-token-last-turn-heading"
                    className="min-w-0 truncate text-2xs font-medium text-muted-foreground select-none"
                  >
                    Last turn
                  </h3>
                  {lastTurnMeta ? (
                    <span className="shrink-0 text-2xs text-muted-foreground tabular-nums">
                      {lastTurnMeta}
                    </span>
                  ) : null}
                </div>
                <div className="grid grid-cols-[auto_minmax(3rem,1fr)_auto] gap-x-3 text-xs">
                  <UsageRow
                    label="Cache hit"
                    fill={null}
                    tone={null}
                    value={lastHit ?? "—"}
                    tooltip={<RowTooltip label="Last turn cache hit" value={lastHit ?? "—"} />}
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
                  {stats.lastReasoningOutputTokens != null &&
                  stats.lastReasoningOutputTokens > 0 ? (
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
                  ) : null}
                </div>
              </section>
            </>
          ) : (
            <ThreadDetailsSection
              headingId="thread-token-note-heading"
              title="Token details"
              showHeading={false}
            >
              <div className="px-2.5 py-1 text-2xs text-muted-foreground">
                Active provider reports context window usage only (no per-turn input/output/cache
                breakdown).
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
