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

interface NormalizedTurnUsage {
  readonly inputTokens: number | null;
  readonly cachedInputTokens: number | null;
  readonly outputTokens: number | null;
  readonly reasoningOutputTokens: number | null;
  readonly sortOrder: number;
}

function extractTurnUsage(
  turn: ThreadTokenProjectionInput["providerTurns"][number],
  index: number,
): NormalizedTurnUsage | null {
  const full = turn.turnTokenUsage;
  if (full && (full.inputTokens != null || full.outputTokens != null)) {
    return {
      inputTokens: full.inputTokens ?? null,
      cachedInputTokens: full.cachedInputTokens ?? null,
      outputTokens: full.outputTokens ?? null,
      reasoningOutputTokens: full.reasoningTokens ?? null,
      sortOrder: typeof turn.ordinal === "number" ? turn.ordinal : index,
    };
  }
  const snap = turn.tokenUsage;
  if (snap && (snap.inputTokens != null || snap.outputTokens != null)) {
    return {
      inputTokens: snap.inputTokens ?? null,
      cachedInputTokens: snap.cachedInputTokens ?? null,
      outputTokens: snap.outputTokens ?? null,
      reasoningOutputTokens: snap.reasoningOutputTokens ?? null,
      sortOrder: typeof turn.ordinal === "number" ? turn.ordinal : index,
    };
  }
  return null;
}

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
  let hasOutput = false;
  let sumReason = 0;
  let activeTurnCount = 0;
  let latestTurnUsage: NormalizedTurnUsage | null = null;

  for (let i = 0; i < activeTurns.length; i += 1) {
    const turn = activeTurns[i];
    if (!turn) continue;
    const tu = extractTurnUsage(turn, i);
    if (!tu) continue;

    activeTurnCount += 1;
    if (tu.inputTokens != null) {
      hasInput = true;
      sumIn += tu.inputTokens;
    }
    if (tu.inputTokens == null || (tu.inputTokens > 0 && tu.cachedInputTokens == null)) {
      cacheComplete = false;
    }
    if (tu.cachedInputTokens != null) {
      sumCached += tu.cachedInputTokens;
    }
    if (tu.outputTokens != null) {
      hasOutput = true;
      sumOut += tu.outputTokens;
    }
    if (tu.reasoningOutputTokens != null) {
      sumReason += tu.reasoningOutputTokens;
    }

    if (latestTurnUsage === null || tu.sortOrder >= latestTurnUsage.sortOrder) {
      latestTurnUsage = tu;
    }
  }

  const u = activeProviderThread?.contextUsage ?? null;

  // Prefer full per-turn accounting when present; fall back to providerThread.contextUsage.
  const inputTokens = hasInput ? sumIn : (u?.inputTokens ?? null);
  const cachedInputTokens = hasInput
    ? cacheComplete
      ? sumCached
      : null
    : u?.inputTokens != null
      ? (u.cachedInputTokens ?? null)
      : null;
  const uncachedInputTokens =
    inputTokens != null && cachedInputTokens != null && inputTokens >= cachedInputTokens
      ? inputTokens - cachedInputTokens
      : null;
  const outputTokens = hasOutput ? sumOut : (u?.outputTokens ?? null);
  const reasoningOutputTokens =
    activeTurnCount > 0 && sumReason > 0 ? sumReason : (u?.reasoningOutputTokens ?? null);

  // Prefer the newest active turn with usage over providerThread.contextUsage, which can lag by a turn.
  const lastInputTokens = latestTurnUsage?.inputTokens ?? u?.lastInputTokens ?? null;
  const lastCachedInputTokens =
    latestTurnUsage != null
      ? latestTurnUsage.cachedInputTokens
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
