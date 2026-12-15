import type { ServerProvider } from "@t3tools/contracts";
import { describe, expect, it } from "vite-plus/test";
import {
  DEFAULT_ADVISOR_CHARTER,
  DEFAULT_CHAIRMAN_CHARTER,
  DEFAULT_COUNCIL_PRESETS,
  DEFAULT_PREFERRED_SUBAGENTS,
  buildChairmanPrompt,
  buildCritiquePrompt,
  buildOpeningPrompt,
  computeNextCouncilPhase,
  extractCouncilThreadKeys,
  parseConvergenceSignal,
  parseMentions,
  resolveSeatModelSelection,
  type CouncilCycle,
  type CouncilRoom,
  type CouncilSeatBinding,
} from "./councilEngine";

function makeSeats(): CouncilSeatBinding[] {
  return [
    {
      seatId: "seat-agy",
      name: "Antigravity",
      handle: "agy",
      role: "advisor",
      color: "#0284c7",
      providerInstanceId: "antigravity",
      model: "gemini-4-neon",
      effortHint: "high",
      threadId: "thr-agy",
      threadKey: "env-1:thr-agy",
      created: true,
    },
    {
      seatId: "seat-claude",
      name: "Claude",
      handle: "claude",
      role: "advisor",
      color: "#d97706",
      providerInstanceId: "claudeAgent",
      model: "claude-opus-5-5",
      effortHint: "medium",
      threadId: "thr-claude",
      threadKey: "env-1:thr-claude",
      created: true,
    },
    {
      seatId: "seat-codex",
      name: "Codex",
      handle: "codex",
      role: "advisor",
      color: "#059669",
      providerInstanceId: "codex",
      model: "gpt-6.3-astra",
      effortHint: "medium",
      threadId: "thr-codex",
      threadKey: "env-1:thr-codex",
      created: true,
    },
    {
      seatId: "seat-chairman",
      name: "Chairman",
      handle: "chairman",
      role: "chairman",
      color: "#7c3aed",
      providerInstanceId: "claudeAgent",
      model: "claude-opus-5-5",
      effortHint: "medium",
      threadId: "thr-chair",
      threadKey: "env-1:thr-chair",
      created: false,
    },
  ];
}

function makeRoom(seats = makeSeats()): CouncilRoom {
  return {
    id: "council-1",
    title: "Architecture Decision",
    environmentId: "env-1",
    projectId: "proj-1",
    projectName: "t3code",
    projectCwd: "/home/user/Work/t3code",
    groupId: "grp-custom-frontend",
    presetId: "preset-core-advisory",
    maxCritiqueRounds: 2,
    chairmanEnabled: true,
    preferredSubagents: DEFAULT_PREFERRED_SUBAGENTS,
    advisorCharter: DEFAULT_ADVISOR_CHARTER,
    chairmanCharter: DEFAULT_CHAIRMAN_CHARTER,
    attachedContextRefs: [],
    attachedGroupNote: "Keep upstream diff at 1 file.",
    seats,
    cycles: [],
    activeCycleId: null,
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };
}

describe("resolveSeatModelSelection", () => {
  it("resolves provider-specific reasoning option IDs dynamically without hardcoding", () => {
    const providers = [
      {
        instanceId: "antigravity",
        driver: "antigravity",
        enabled: true,
        models: [
          {
            slug: "gemini-4-neon",
            name: "Gemini 4 Neon",
            isCustom: false,
            capabilities: {
              optionDescriptors: [
                {
                  id: "thought_level",
                  label: "Thinking",
                  type: "select",
                  role: "reasoning",
                  options: [
                    { id: "medium", label: "Medium" },
                    { id: "high", label: "High" },
                  ],
                },
              ],
            },
          },
        ],
      },
      {
        instanceId: "claudeAgent",
        driver: "claudeAgent",
        enabled: true,
        models: [
          {
            slug: "claude-opus-5-5",
            name: "Claude Opus 5.5",
            isCustom: false,
            capabilities: {
              optionDescriptors: [
                {
                  id: "effort",
                  label: "Effort",
                  type: "select",
                  options: [
                    { id: "low", label: "Low" },
                    { id: "medium", label: "Medium" },
                    { id: "high", label: "High" },
                  ],
                },
              ],
            },
          },
        ],
      },
      {
        instanceId: "codex",
        driver: "codex",
        enabled: true,
        models: [
          {
            slug: "gpt-6.3-astra",
            name: "GPT-6.3 Astra",
            isCustom: false,
            capabilities: {
              optionDescriptors: [
                {
                  id: "reasoningEffort",
                  label: "Reasoning",
                  type: "select",
                  options: [
                    { id: "medium", label: "Medium" },
                    { id: "high", label: "High" },
                  ],
                },
              ],
            },
          },
        ],
      },
    ] as unknown as ServerProvider[];

    const preset = DEFAULT_COUNCIL_PRESETS[0]!;
    const agy = resolveSeatModelSelection(preset.seats[0]!, providers);
    const claude = resolveSeatModelSelection(preset.seats[1]!, providers);
    const codex = resolveSeatModelSelection(preset.seats[2]!, providers);

    expect(agy.selection.options).toEqual([{ id: "thought_level", value: "high" }]);
    expect(claude.selection.options).toEqual([{ id: "effort", value: "medium" }]);
    expect(codex.selection.options).toEqual([{ id: "reasoningEffort", value: "medium" }]);
  });
});

describe("parseMentions & parseConvergenceSignal", () => {
  it("routes @mentions to specific seats and defaults to all advisors", () => {
    const seats = makeSeats();
    const full = parseMentions("What architecture should we use?", seats);
    expect(full.directOnly).toBe(false);
    expect(full.targetSeatIds).toEqual(["seat-agy", "seat-claude", "seat-codex"]);

    const direct = parseMentions("@claude @chairman verify this claim", seats);
    expect(direct.directOnly).toBe(true);
    expect(direct.targetSeatIds).toEqual(["seat-claude", "seat-chairman"]);

    const explicitAll = parseMentions("@all @claude reconsider", seats);
    expect(explicitAll.directOnly).toBe(false);
    expect(explicitAll.targetSeatIds).toEqual(["seat-agy", "seat-claude", "seat-codex"]);
  });

  it("parses plain and bolded COUNCIL_STATUS convergence markers", () => {
    expect(parseConvergenceSignal("Good points.\n\nCOUNCIL_STATUS: CONSENSUS")).toBe("consensus");
    expect(parseConvergenceSignal("Still disagree.\n**COUNCIL_STATUS:** `CONFLICT`")).toBe(
      "conflict",
    );
    expect(parseConvergenceSignal("No status tag included.")).toBeNull();
  });
});

describe("computeNextCouncilPhase", () => {
  it("runs Opening -> Critique 1 -> Chairman directly when all advisors reach consensus", () => {
    const seats = makeSeats();
    const baseCycle: CouncilCycle = {
      id: "c1",
      userPrompt: "Should we use approach A or B?",
      startedAtMs: 1000,
      phase: "opening",
      maxCritiqueRounds: 2,
      chairmanEnabled: true,
      targetSeatIds: ["seat-agy", "seat-claude", "seat-codex"],
      directOnly: false,
      dispatchedByPhase: {},
      completedResponses: {
        "seat-agy": { opening: { messageId: "m1", text: "A", completedAtMs: 1, convergence: null } },
        "seat-claude": { opening: { messageId: "m2", text: "A", completedAtMs: 1, convergence: null } },
        "seat-codex": { opening: { messageId: "m3", text: "A", completedAtMs: 1, convergence: null } },
      },
      baselineAssistantCountByPhase: {},
    };

    expect(computeNextCouncilPhase(baseCycle, seats)).toBe("critique_1");

    const afterC1Consensus: CouncilCycle = {
      ...baseCycle,
      phase: "critique_1",
      completedResponses: {
        "seat-agy": {
          ...baseCycle.completedResponses["seat-agy"],
          critique_1: { messageId: "m4", text: "Agreed", completedAtMs: 2, convergence: "consensus" },
        },
        "seat-claude": {
          ...baseCycle.completedResponses["seat-claude"],
          critique_1: { messageId: "m5", text: "Agreed", completedAtMs: 2, convergence: "consensus" },
        },
        "seat-codex": {
          ...baseCycle.completedResponses["seat-codex"],
          critique_1: { messageId: "m6", text: "Agreed", completedAtMs: 2, convergence: "consensus" },
        },
      },
    };
    expect(computeNextCouncilPhase(afterC1Consensus, seats)).toBe("chairman");
  });

  it("triggers Critique 2 when conflict remains after Critique 1, then advances to Chairman -> Done", () => {
    const seats = makeSeats();
    const afterC1Conflict: CouncilCycle = {
      id: "c2",
      userPrompt: "Redis vs Postgres queue?",
      startedAtMs: 1000,
      phase: "critique_1",
      maxCritiqueRounds: 2,
      chairmanEnabled: true,
      targetSeatIds: ["seat-agy", "seat-claude", "seat-codex"],
      directOnly: false,
      dispatchedByPhase: {},
      completedResponses: {
        "seat-agy": {
          critique_1: { messageId: "m1", text: "Disagree", completedAtMs: 2, convergence: "conflict" },
        },
        "seat-claude": {
          critique_1: { messageId: "m2", text: "Consensus", completedAtMs: 2, convergence: "consensus" },
        },
        "seat-codex": {
          critique_1: { messageId: "m3", text: "Consensus", completedAtMs: 2, convergence: "consensus" },
        },
      },
      baselineAssistantCountByPhase: {},
    };

    expect(computeNextCouncilPhase(afterC1Conflict, seats)).toBe("critique_2");

    const afterC2: CouncilCycle = {
      ...afterC1Conflict,
      phase: "critique_2",
      completedResponses: {
        "seat-agy": {
          ...afterC1Conflict.completedResponses["seat-agy"],
          critique_2: { messageId: "m4", text: "Final A", completedAtMs: 3, convergence: "conflict" },
        },
        "seat-claude": {
          ...afterC1Conflict.completedResponses["seat-claude"],
          critique_2: { messageId: "m5", text: "Final B", completedAtMs: 3, convergence: "consensus" },
        },
        "seat-codex": {
          ...afterC1Conflict.completedResponses["seat-codex"],
          critique_2: { messageId: "m6", text: "Final B", completedAtMs: 3, convergence: "consensus" },
        },
      },
    };
    expect(computeNextCouncilPhase(afterC2, seats)).toBe("chairman");

    const afterChairman: CouncilCycle = {
      ...afterC2,
      phase: "chairman",
      completedResponses: {
        ...afterC2.completedResponses,
        "seat-chairman": {
          chairman: { messageId: "m7", text: "Verdict", completedAtMs: 4, convergence: null },
        },
      },
    };
    expect(computeNextCouncilPhase(afterChairman, seats)).toBe("done");
  });

  it("finishes immediately after opening for direct @mention turns", () => {
    const seats = makeSeats();
    const directCycle: CouncilCycle = {
      id: "c3",
      userPrompt: "@claude explain this",
      startedAtMs: 1000,
      phase: "opening",
      maxCritiqueRounds: 2,
      chairmanEnabled: true,
      targetSeatIds: ["seat-claude"],
      directOnly: true,
      dispatchedByPhase: {},
      completedResponses: {
        "seat-claude": {
          opening: { messageId: "m1", text: "Explanation", completedAtMs: 2, convergence: null },
        },
      },
      baselineAssistantCountByPhase: {},
    };
    expect(computeNextCouncilPhase(directCycle, seats)).toBe("done");
  });
});

describe("prompt builders & backing thread keys", () => {
  it("enforces delegation-only charter for both Advisors and Chairman and exposes sibling threads", () => {
    const seats = makeSeats();
    const room = makeRoom(seats);
    const opening = buildOpeningPrompt({
      room,
      seat: seats[0]!,
      userPrompt: "Evaluate council architecture",
      isFirstTurnForSeat: true,
    });
    expect(opening).toContain("DELEGATION-ONLY RULE");
    expect(opening).toContain("thr-claude");
    expect(opening).toContain("Keep upstream diff at 1 file.");

    const cycle: CouncilCycle = {
      id: "c1",
      userPrompt: "Evaluate council architecture",
      startedAtMs: 1000,
      phase: "critique_1",
      maxCritiqueRounds: 2,
      chairmanEnabled: true,
      targetSeatIds: ["seat-agy", "seat-claude", "seat-codex"],
      directOnly: false,
      dispatchedByPhase: {},
      completedResponses: {
        "seat-agy": {
          opening: { messageId: "m1", text: "Agy take", completedAtMs: 1, convergence: null },
        },
        "seat-claude": {
          opening: { messageId: "m2", text: "Claude take", completedAtMs: 1, convergence: null },
        },
        "seat-codex": {
          opening: { messageId: "m3", text: "Codex take", completedAtMs: 1, convergence: null },
        },
      },
      baselineAssistantCountByPhase: {},
    };

    const critique = buildCritiquePrompt({ room, cycle, seat: seats[0]!, round: 1 });
    expect(critique).toContain("Claude take");
    expect(critique).toContain("Codex take");
    expect(critique).not.toContain("Agy take");
    expect(critique).toContain("COUNCIL_STATUS: CONSENSUS");

    const chairman = buildChairmanPrompt({
      room,
      cycle,
      chairmanSeat: seats[3]!,
      isFirstTurnForSeat: true,
    });
    expect(chairman).toContain("Council Chairman");
    expect(chairman).toContain("DELEGATION-ONLY RULE");
    expect(chairman).toContain("Agy take");
    expect(chairman).toContain("Claude take");
    expect(chairman).toContain("Evidence-Backed Verdict");

    expect(extractCouncilThreadKeys([room])).toEqual(
      new Set(["env-1:thr-agy", "env-1:thr-claude", "env-1:thr-codex", "env-1:thr-chair"]),
    );
  });
});
