import { describe, expect, it } from "vite-plus/test";
import * as DateTime from "effect/DateTime";
import { deriveThreadTokenStats, type ThreadTokenProjectionInput } from "./threadTokenStats";

function makeProjection(overrides: Record<string, unknown> = {}): ThreadTokenProjectionInput {
  return {
    thread: {
      id: "thread-1",
      activeProviderThreadId: "pt-active",
      forkedFrom: null,
      modelSelection: { instanceId: "inst-1", model: "model-1" },
    },
    contextTransfers: [],
    providerThreads: [],
    providerTurns: [],
    runs: [],
    attempts: [],
    ...overrides,
  } as unknown as ThreadTokenProjectionInput;
}

describe("deriveThreadTokenStats", () => {
  it("does not leak retired provider turns into a context-only active provider", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-codex",
          contextUsage: null,
          updatedAt: DateTime.makeUnsafe("2026-12-23T02:41:34.277Z"),
        },
        {
          id: "pt-opencode",
          contextUsage: null,
          updatedAt: DateTime.makeUnsafe("2026-12-23T02:58:57.558Z"),
        },
        {
          id: "pt-active",
          contextUsage: { usedTokens: 90_000, maxTokens: 1_048_576 },
          updatedAt: DateTime.makeUnsafe("2026-12-23T03:00:00.000Z"),
        },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-codex",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 201_821,
            maxTokens: 258_400,
            inputTokens: 201_677,
            cachedInputTokens: 10_496,
            outputTokens: 144,
            reasoningOutputTokens: 0,
            updatedAt: "2026-12-23T02:41:34.277Z",
          },
        },
        {
          providerThreadId: "pt-opencode",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 133_384,
            maxTokens: 200_000,
            inputTokens: 133_203,
            cachedInputTokens: 132_992,
            outputTokens: 181,
            reasoningOutputTokens: 113,
            updatedAt: "2026-12-23T02:58:57.558Z",
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(90_000);
    expect(stats.maxTokens).toBe(1_048_576);
    expect(stats.usedPercentage).toBe(9);
    expect(stats.activeTurnCount).toBe(0);
    expect(stats.inputTokens).toBeNull();
    expect(stats.cachedInputTokens).toBeNull();
    expect(stats.outputTokens).toBeNull();
    expect(stats.lastInputTokens).toBeNull();
  });

  it("prefers latest active turn usage over stale providerThread.contextUsage", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-active",
          contextUsage: { usedTokens: 40_014, maxTokens: 475_000 },
          updatedAt: DateTime.makeUnsafe("2026-12-05T15:50:32.214Z"),
        },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 40_014,
            maxTokens: 475_000,
            inputTokens: 39_779,
            cachedInputTokens: 0,
            outputTokens: 235,
            reasoningOutputTokens: 0,
            updatedAt: "2026-12-05T15:50:32.214Z",
          },
        },
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 71_775,
            maxTokens: 475_000,
            inputTokens: 71_407,
            cachedInputTokens: 67_200,
            outputTokens: 368,
            reasoningOutputTokens: 19,
            updatedAt: "2026-12-05T15:51:55.267Z",
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(71_775);
    expect(stats.maxTokens).toBe(475_000);
    expect(stats.usedPercentage).toBe(15);
    expect(stats.activeTurnCount).toBe(2);
    expect(stats.inputTokens).toBe(39_779 + 71_407);
    expect(stats.cachedInputTokens).toBe(67_200);
    expect(stats.uncachedInputTokens).toBe(39_779 + 71_407 - 67_200);
    expect(stats.outputTokens).toBe(235 + 368);
    expect(stats.reasoningOutputTokens).toBe(19);
    expect(stats.lastInputTokens).toBe(71_407);
    expect(stats.lastCachedInputTokens).toBe(67_200);
    expect(stats.lastUncachedInputTokens).toBe(4_207);
    expect(stats.lastOutputTokens).toBe(368);
    expect(stats.lastReasoningOutputTokens).toBe(19);
  });

  it("reads context window and maxTokens from turns when providerThread.contextUsage is null", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-active",
          contextUsage: null,
          updatedAt: DateTime.makeUnsafe("2026-12-23T02:58:57.558Z"),
        },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 60_870,
            maxTokens: 200_000,
            inputTokens: 60_716,
            cachedInputTokens: 59_776,
            outputTokens: 154,
            reasoningOutputTokens: 54,
            updatedAt: "2026-12-23T02:43:06.655Z",
          },
        },
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          tokenUsage: {
            usedTokens: 133_384,
            maxTokens: 200_000,
            inputTokens: 133_203,
            cachedInputTokens: 132_992,
            outputTokens: 181,
            reasoningOutputTokens: 113,
            updatedAt: "2026-12-23T02:58:57.558Z",
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(133_384);
    expect(stats.maxTokens).toBe(200_000);
    expect(stats.usedPercentage).toBe(67);
    expect(stats.activeTurnCount).toBe(2);
    expect(stats.lastInputTokens).toBe(133_203);
    expect(stats.lastCachedInputTokens).toBe(132_992);
  });

  it("excludes rolled-back runs from both context window and turn totals", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-active",
          contextUsage: null,
          updatedAt: DateTime.makeUnsafe("2026-12-23T02:58:57.558Z"),
        },
      ],
      runs: [
        { id: "run-1", status: "completed" },
        { id: "run-2", status: "rolled_back" },
      ],
      attempts: [
        { id: "att-1", runId: "run-1" },
        { id: "att-2", runId: "run-2" },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-active",
          runAttemptId: "att-1",
          tokenUsage: {
            usedTokens: 50_000,
            maxTokens: 200_000,
            inputTokens: 49_500,
            cachedInputTokens: 40_000,
            outputTokens: 500,
            reasoningOutputTokens: 0,
            updatedAt: "2026-12-23T02:43:06.655Z",
          },
        },
        {
          providerThreadId: "pt-active",
          runAttemptId: "att-2",
          tokenUsage: {
            usedTokens: 120_000,
            maxTokens: 200_000,
            inputTokens: 119_000,
            cachedInputTokens: 110_000,
            outputTokens: 1_000,
            reasoningOutputTokens: 50,
            updatedAt: "2026-12-23T02:58:57.558Z",
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(50_000);
    expect(stats.activeTurnCount).toBe(1);
    expect(stats.inputTokens).toBe(49_500);
    expect(stats.lastInputTokens).toBe(49_500);
  });

  it("reads Antigravity turnTokenUsage when per-turn context tokenUsage is absent", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-active",
          contextUsage: { usedTokens: 171_233, maxTokens: 1_048_576 },
          updatedAt: DateTime.makeUnsafe("2026-12-23T03:20:00.000Z"),
        },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          ordinal: 1,
          turnTokenUsage: {
            usageScope: "main_agent",
            usageStatus: "complete",
            inputTokens: 1_047_222,
            cachedInputTokens: 945_867,
            outputTokens: 13_887,
            reasoningTokens: 7_755,
            hasSubagents: false,
          },
        },
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          ordinal: 2,
          turnTokenUsage: {
            usageScope: "main_agent",
            usageStatus: "complete",
            inputTokens: 121_592,
            cachedInputTokens: 118_943,
            outputTokens: 659,
            reasoningTokens: 380,
            hasSubagents: false,
          },
        },
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          ordinal: 3,
          turnTokenUsage: {
            usageScope: "main_agent",
            usageStatus: "unavailable",
            hasSubagents: false,
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(171_233);
    expect(stats.maxTokens).toBe(1_048_576);
    expect(stats.usedPercentage).toBe(16);
    expect(stats.activeTurnCount).toBe(2);
    expect(stats.inputTokens).toBe(1_047_222 + 121_592);
    expect(stats.cachedInputTokens).toBe(945_867 + 118_943);
    expect(stats.uncachedInputTokens).toBe(1_047_222 + 121_592 - (945_867 + 118_943));
    expect(stats.outputTokens).toBe(13_887 + 659);
    expect(stats.reasoningOutputTokens).toBe(7_755 + 380);
    expect(stats.lastInputTokens).toBe(121_592);
    expect(stats.lastCachedInputTokens).toBe(118_943);
    expect(stats.lastUncachedInputTokens).toBe(2_649);
    expect(stats.lastOutputTokens).toBe(659);
    expect(stats.lastReasoningOutputTokens).toBe(380);
  });

  it("prefers full turnTokenUsage over last-step tokenUsage when both exist", () => {
    const projection = makeProjection({
      providerThreads: [
        {
          id: "pt-active",
          contextUsage: null,
          updatedAt: DateTime.makeUnsafe("2026-12-23T02:58:57.558Z"),
        },
      ],
      providerTurns: [
        {
          providerThreadId: "pt-active",
          runAttemptId: null,
          ordinal: 1,
          tokenUsage: {
            usedTokens: 113_596,
            maxTokens: 200_000,
            inputTokens: 113_324,
            cachedInputTokens: 112_896,
            outputTokens: 272,
            reasoningOutputTokens: 107,
            updatedAt: "2026-12-23T02:52:58.944Z",
          },
          turnTokenUsage: {
            usageScope: "main_agent",
            usageStatus: "complete",
            inputTokens: 2_342_298,
            cachedInputTokens: 2_298_240,
            outputTokens: 17_492,
            reasoningTokens: 9_953,
            hasSubagents: false,
          },
        },
      ],
    });

    const stats = deriveThreadTokenStats(projection);
    expect(stats.usedTokens).toBe(113_596);
    expect(stats.maxTokens).toBe(200_000);
    expect(stats.inputTokens).toBe(2_342_298);
    expect(stats.cachedInputTokens).toBe(2_298_240);
    expect(stats.outputTokens).toBe(17_492);
    expect(stats.reasoningOutputTokens).toBe(9_953);
  });
});
