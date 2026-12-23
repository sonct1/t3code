import {
  deriveLatestContextWindowSnapshot,
  keptProviderTurns,
  latestProviderTurnTokenUsage,
} from "@t3tools/client-runtime/state/context-window";
import type { ThreadStructure, ThreadStructureTurnItem } from "@t3tools/client-runtime/state/models";

export interface DerivedThreadTokenStats {
  readonly usedTokens: number;
  readonly maxTokens: number | null;
  readonly usedPercentage: number | null;
  readonly inputTokens: number | null;
  readonly cachedInputTokens: number | null;
  readonly uncachedInputTokens: number | null;
  readonly outputTokens: number | null;
  readonly reasoningOutputTokens: number | null;
  readonly activeTurnCount: number;
  readonly lastInputTokens: number | null;
  readonly lastCachedInputTokens: number | null;
  readonly lastUncachedInputTokens: number | null;
  readonly lastOutputTokens: number | null;
  readonly lastReasoningOutputTokens: number | null;
  readonly toolUses: number | null;
  readonly durationMs: number | null;
  readonly autoCompactThreshold: number | null;
  readonly costLabel: string | null;
}

export type ThreadTokenProjectionInput = Pick<
  ThreadStructure,
  "thread" | "contextTransfers" | "providerThreads" | "providerTurns" | "runs" | "attempts"
>;

export function deriveThreadTokenStats(
  projection: ThreadTokenProjectionInput,
  visibleTurnItems: ReadonlyArray<{ readonly item: ThreadStructureTurnItem }> = [],
): DerivedThreadTokenStats {
  const activeProviderThread =
    projection.providerThreads.find((pt) => pt.id === projection.thread.activeProviderThreadId) ??
    projection.providerThreads.at(-1) ??
    null;

  const keptTurns = keptProviderTurns(projection);
  const activeTurns = activeProviderThread
    ? keptTurns.filter((turn) => turn.providerThreadId === activeProviderThread.id)
    : keptTurns;

  const liveUsage = latestProviderTurnTokenUsage(keptTurns, projection, activeProviderThread);
  const contextWindow = deriveLatestContextWindowSnapshot(
    visibleTurnItems,
    liveUsage,
    activeProviderThread,
  );

  let sumIn = 0;
  let sumCached = 0;
  let hasInput = false;
  let cacheComplete = true;
  let sumOut = 0;
  let sumReason = 0;
  let activeTurnCount = 0;
  let hasAnyTurnUsage = false;
  let latestTurnUsage: NonNullable<(typeof activeTurns)[number]["tokenUsage"]> | null = null;
  let latestTurnMs = Number.NEGATIVE_INFINITY;

  for (const turn of activeTurns) {
    const tu = turn.tokenUsage;
    if (!tu) continue;
    hasAnyTurnUsage = true;
    activeTurnCount += 1;
    if (tu.inputTokens != null) hasInput = true;
    if (tu.inputTokens == null || (tu.inputTokens > 0 && tu.cachedInputTokens == null)) {
      cacheComplete = false;
    }
    sumIn += tu.inputTokens ?? 0;
    sumCached += tu.cachedInputTokens ?? 0;
    sumOut += tu.outputTokens ?? 0;
    sumReason += tu.reasoningOutputTokens ?? 0;

    const ms = Date.parse(tu.updatedAt);
    const normalizedMs = Number.isFinite(ms) ? ms : 0;
    if (latestTurnUsage === null || normalizedMs >= latestTurnMs) {
      latestTurnUsage = tu;
      latestTurnMs = normalizedMs;
    }
  }

  const u = activeProviderThread?.contextUsage ?? null;

  // Keep input and cached counts on the same basis so partial reports never fabricate cache ratios.
  const inputTokens = u?.inputTokens ?? (hasInput ? sumIn : null);
  const cachedInputTokens =
    u?.inputTokens != null
      ? (u.cachedInputTokens ?? null)
      : hasInput && cacheComplete
        ? sumCached
        : null;
  const uncachedInputTokens =
    inputTokens != null && cachedInputTokens != null && inputTokens >= cachedInputTokens
      ? inputTokens - cachedInputTokens
      : null;
  const outputTokens = u?.outputTokens ?? (hasAnyTurnUsage ? sumOut : null);
  const reasoningOutputTokens =
    u?.reasoningOutputTokens ?? (hasAnyTurnUsage && sumReason > 0 ? sumReason : null);

  // Prefer the newest active turn snapshot over providerThread.contextUsage, which can lag by a turn.
  const lastInputTokens = latestTurnUsage?.inputTokens ?? u?.lastInputTokens ?? null;
  const lastCachedInputTokens =
    latestTurnUsage != null
      ? (latestTurnUsage.cachedInputTokens ?? null)
      : u?.lastInputTokens != null
        ? (u.lastCachedInputTokens ?? null)
        : null;
  const lastUncachedInputTokens =
    lastInputTokens != null &&
    lastCachedInputTokens != null &&
    lastInputTokens >= lastCachedInputTokens
      ? lastInputTokens - lastCachedInputTokens
      : null;
  const lastOutputTokens = latestTurnUsage?.outputTokens ?? u?.lastOutputTokens ?? null;
  const lastReasoningOutputTokens =
    latestTurnUsage?.reasoningOutputTokens ?? u?.lastReasoningOutputTokens ?? null;

  const usedTokens = contextWindow?.usedTokens ?? 0;
  const maxTokens = contextWindow?.maxTokens ?? null;
  const usedPercentage =
    contextWindow?.usedPercentage != null
      ? Math.round(Math.max(0, Math.min(100, contextWindow.usedPercentage)))
      : maxTokens != null && maxTokens > 0
        ? Math.round(Math.max(0, Math.min(100, (usedTokens / maxTokens) * 100)))
        : null;

  const cost = contextWindow?.cost ?? u?.cost ?? null;

  return {
    usedTokens,
    maxTokens,
    usedPercentage,
    inputTokens,
    cachedInputTokens,
    uncachedInputTokens,
    outputTokens,
    reasoningOutputTokens,
    activeTurnCount,
    lastInputTokens,
    lastCachedInputTokens,
    lastUncachedInputTokens,
    lastOutputTokens,
    lastReasoningOutputTokens,
    toolUses: contextWindow?.toolUses ?? u?.toolUses ?? null,
    durationMs: contextWindow?.durationMs ?? u?.durationMs ?? null,
    autoCompactThreshold: contextWindow?.autoCompactThreshold ?? u?.autoCompactThreshold ?? null,
    costLabel: cost
      ? `${cost.currency === "USD" ? "$" : ""}${cost.amount.toFixed(4)}`
      : null,
  };
}
