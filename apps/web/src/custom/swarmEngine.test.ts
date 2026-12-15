import { describe, expect, it } from "vite-plus/test";

import {
  buildSwarmLedgerBlock,
  buildSwarmTurnPrompt,
  clampLaneCap,
  clampSwarmMaxActive,
  computeCrossSwarmLedger,
  computeFleetSwarmPoolSummary,
  DEFAULT_SWARM_PRESETS,
  providerModelKey,
  type SwarmRoom,
  type SwarmSubagentSnapshot,
} from "./swarmEngine";
import type { CustomThreadItem } from "./types";

function makeSwarm(overrides: Partial<SwarmRoom> = {}): SwarmRoom {
  const id = overrides.id ?? "swarm-1";
  const envId = overrides.environmentId ?? "env-local";
  const orchTid = overrides.orchestratorThreadId ?? `orch-${id}`;
  return {
    id,
    title: overrides.title ?? "Auth Refactor",
    environmentId: envId,
    projectId: "proj-1",
    projectName: "t3code",
    projectCwd: "/home/user/Work/t3code",
    groupId: null,
    presetId: DEFAULT_SWARM_PRESETS[0]!.id,
    phase: "planning",
    orchestrator: {
      providerInstanceId: "antigravity",
      model: "gemini-4-neon",
      effortHint: "high",
    },
    orchestratorThreadId: orchTid,
    orchestratorThreadKey: `${envId}:${orchTid}`,
    orchestratorCreated: true,
    maxActiveWorkers: 4,
    workerLanes: [
      {
        id: "lane-a",
        label: "Mistral DeepSeek",
        color: "#0ea5e9",
        providerInstanceId: "acpRegistry_mistral_vibe",
        model: "deepseek-v4-1-flash-1017",
        maxConcurrent: 2,
        access: "any",
        limitScope: "provider_model",
        enabled: true,
      },
      {
        id: "lane-b",
        label: "OpenCode Flash",
        color: "#10b981",
        providerInstanceId: "opencode",
        model: "bifrost/Coralbricks/deepseek-v4.1-flash",
        maxConcurrent: 2,
        access: "any",
        limitScope: "provider_model",
        enabled: true,
      },
      {
        id: "lane-c",
        label: "Lucky Fox Research",
        color: "#f59e0b",
        environmentId: "env-lucky-fox",
        projectId: "proj-fox",
        providerInstanceId: "acpRegistry_perch",
        model: "standard",
        maxConcurrent: 2,
        access: "read_only",
        limitScope: "provider_model",
        enabled: true,
      },
    ],
    verifierEnabled: true,
    verifier: {
      providerInstanceId: "codex",
      model: "gpt-6.3-astra",
      effortHint: "medium",
    },
    isolationPolicy: "auto",
    quotaAutoScale: true,
    orchestratorCharter: "Delegate only.",
    verifierCharter: "Verify everything.",
    attachedContextRefs: [],
    rotationCursor: 0,
    createdAtMs: 1000,
    updatedAtMs: 1000,
    ...overrides,
  };
}

function makeSubagent(overrides: Partial<SwarmSubagentSnapshot> = {}): SwarmSubagentSnapshot {
  return {
    id: overrides.id ?? "sub-1",
    title: overrides.title ?? "Worker 1",
    prompt: "Do task",
    status: "running",
    providerInstanceId: "acpRegistry_mistral_vibe",
    model: "deepseek-v4-1-flash-1017",
    childThreadId: overrides.childThreadId ?? "child-1",
    remoteChild: null,
    ...overrides,
  };
}

describe("swarmEngine", () => {
  it("clamps global worker cap and lane cap cleanly to 1..8", () => {
    expect(clampSwarmMaxActive(0)).toBe(1);
    expect(clampSwarmMaxActive(12)).toBe(8);
    expect(clampSwarmMaxActive(6)).toBe(6);
    expect(clampLaneCap(-2)).toBe(1);
    expect(clampLaneCap(99)).toBe(8);
  });

  it("accounts for cross-swarm utilization while ignoring unrelated T3 threads", () => {
    const swarmA = makeSwarm({ id: "swarm-a", title: "Swarm A", phase: "executing" });
    const swarmB = makeSwarm({ id: "swarm-b", title: "Swarm B", phase: "executing" });

    // Unrelated normal T3 thread using the same provider+model MUST NOT be counted
    const unrelatedThread: CustomThreadItem = {
      key: "env-local:normal-1",
      id: "normal-1",
      environmentId: "env-local",
      environmentLabel: "Local",
      deviceLabel: "Local",
      projectId: "proj-1",
      projectName: "t3code",
      title: "Regular user chat",
      branch: null,
      status: "working",
      hasPendingApproval: false,
      pinned: false,
      updatedAtMs: Date.now(),
      nativeParentKey: null,
      providerInstanceId: "acpRegistry_mistral_vibe",
      modelSlug: "deepseek-v4-1-flash-1017",
    };

    const ledgerB = computeCrossSwarmLedger({
      swarms: [swarmA, swarmB],
      targetSwarmId: "swarm-b",
      allThreads: [unrelatedThread],
      subagentsBySwarmId: {
        "swarm-a": [
          makeSubagent({ id: "a-1", childThreadId: "c-a1" }),
          makeSubagent({ id: "a-2", childThreadId: "c-a2" }),
        ],
        "swarm-b": [],
      },
    });

    expect(ledgerB).not.toBeNull();
    expect(ledgerB!.swarmActiveCount).toBe(0);
    expect(ledgerB!.fleetSwarmActiveCount).toBe(2);

    const laneA = ledgerB!.lanes.find((l) => l.lane.id === "lane-a")!;
    expect(laneA.localUsed).toBe(0);
    expect(laneA.otherSwarmsUsed).toBe(2);
    expect(laneA.totalUsed).toBe(2);
    expect(laneA.remainingSlots).toBe(0);
    expect(laneA.status).toBe("full");

    // Round-robin skips full lane-a and picks lane-b
    expect(ledgerB!.recommendedLaneId).toBe("lane-b");
  });

  it("respects separate-account machine_provider_model scope toggle", () => {
    const swarmA = makeSwarm({ id: "swarm-a", title: "Swarm A" });
    const swarmB = makeSwarm({
      id: "swarm-b",
      title: "Swarm B",
      workerLanes: [
        {
          id: "lane-remote-sep",
          label: "Legion Mistral (Sep Acct)",
          color: "#0ea5e9",
          environmentId: "env-legion",
          providerInstanceId: "acpRegistry_mistral_vibe",
          model: "deepseek-v4-1-flash-1017",
          maxConcurrent: 2,
          access: "any",
          limitScope: "machine_provider_model",
          enabled: true,
        },
      ],
    });

    const ledgerB = computeCrossSwarmLedger({
      swarms: [swarmA, swarmB],
      targetSwarmId: "swarm-b",
      allThreads: [],
      connectedEnvIds: new Set(["env-local", "env-legion"]),
      subagentsBySwarmId: {
        "swarm-a": [
          makeSubagent({ id: "a-1", childThreadId: "c-a1" }),
          makeSubagent({ id: "a-2", childThreadId: "c-a2" }),
        ],
      },
    });

    const lane = ledgerB!.lanes[0]!;
    expect(lane.otherSwarmsUsed).toBe(0);
    expect(lane.remainingSlots).toBe(2);
    expect(lane.status).toBe("available");
  });

  it("applies quota auto-scale (skip locked, throttle low/overPace) and offline remote skip", () => {
    const swarm = makeSwarm({
      phase: "planning",
      workerLanes: [
        {
          id: "lane-codex",
          label: "Codex",
          color: "#0ea5e9",
          providerInstanceId: "codex",
          model: "gpt-6.3-astra",
          maxConcurrent: 3,
          access: "any",
          limitScope: "provider_model",
          enabled: true,
        },
        {
          id: "lane-claude",
          label: "Claude",
          color: "#10b981",
          providerInstanceId: "claudeAgent",
          model: "claude-opus-5-5",
          maxConcurrent: 3,
          access: "any",
          limitScope: "provider_model",
          enabled: true,
        },
        {
          id: "lane-remote-down",
          label: "Offline Otter",
          color: "#f59e0b",
          environmentId: "env-otter",
          providerInstanceId: "opencode",
          model: "opencode/big-pickle",
          maxConcurrent: 2,
          access: "any",
          limitScope: "provider_model",
          enabled: true,
        },
      ],
    });

    const ledger = computeCrossSwarmLedger({
      swarms: [swarm],
      targetSwarmId: swarm.id,
      allThreads: [],
      connectedEnvIds: new Set(["env-local"]), // env-otter offline
      quotaByDriver: {
        codex: { severity: "locked", tightestRemaining: 0, resetLabel: "2h" },
        claudeAgent: { severity: "low", tightestRemaining: 15, resetLabel: "1h" },
      },
    })!;

    const codexLane = ledger.lanes.find((l) => l.lane.id === "lane-codex")!;
    const claudeLane = ledger.lanes.find((l) => l.lane.id === "lane-claude")!;
    const otterLane = ledger.lanes.find((l) => l.lane.id === "lane-remote-down")!;

    expect(codexLane.effectiveCap).toBe(0);
    expect(codexLane.status).toBe("quota_locked");
    expect(claudeLane.effectiveCap).toBe(1);
    expect(claudeLane.status).toBe("quota_throttled");
    expect(otterLane.effectiveCap).toBe(0);
    expect(otterLane.status).toBe("offline");
    expect(ledger.recommendedLaneId).toBe("lane-claude");
  });

  it("includes read-only lanes in Planning round-robin but excludes them in Executing round-robin", () => {
    const planningSwarm = makeSwarm({ phase: "planning", rotationCursor: 2 });
    const planLedger = computeCrossSwarmLedger({
      swarms: [planningSwarm],
      targetSwarmId: planningSwarm.id,
      allThreads: [],
      connectedEnvIds: new Set(["env-local", "env-lucky-fox"]),
    })!;
    expect(planLedger.recommendedLaneId).toBe("lane-c");

    const execSwarm = makeSwarm({ phase: "executing", rotationCursor: 2 });
    const execLedger = computeCrossSwarmLedger({
      swarms: [execSwarm],
      targetSwarmId: execSwarm.id,
      allThreads: [],
      connectedEnvIds: new Set(["env-local", "env-lucky-fox"]),
    })!;
    expect(execLedger.recommendedLaneId).toBe("lane-a");
    expect(execLedger.rotationOrderLaneIds).not.toContain("lane-c");
  });

  it("emits exact target JSON, remote Git rule, and phase instructions in ledger prompt", () => {
    const swarm = makeSwarm({ phase: "planning" });
    const ledger = computeCrossSwarmLedger({
      swarms: [swarm],
      targetSwarmId: swarm.id,
      allThreads: [],
      connectedEnvIds: new Set(["env-local", "env-lucky-fox"]),
    })!;

    const block = buildSwarmLedgerBlock({
      room: swarm,
      ledger,
      environmentLabels: { "env-local": "omarchy-yoga", "env-lucky-fox": "lucky-fox" },
    });
    expect(block).toContain("[SWARM_POOL_LEDGER]");
    expect(block).toContain("PLANNING");
    expect(block).toContain('"environmentId":"env-lucky-fox"');
    expect(block).toContain('"projectId":"proj-fox"');
    expect(block).toContain("REMOTE MACHINE GIT RULE");
    expect(block).toContain("Dedicated @verifier");

    const prompt = buildSwarmTurnPrompt({
      room: swarm,
      userMessage: "Let's plan the auth refactor.",
      isFirstTurn: true,
      ledger,
    });
    expect(prompt).toContain("[SWARM CHARTER");
    expect(prompt).toContain("[VERIFIER CHARTER]");
    expect(prompt).toContain("Let's plan the auth refactor.");
  });

  it("aggregates Fleet Pool summary across multiple swarms", () => {
    const swarmA = makeSwarm({ id: "swarm-a", title: "Alpha" });
    const swarmB = makeSwarm({ id: "swarm-b", title: "Beta" });
    const summary = computeFleetSwarmPoolSummary({
      swarms: [swarmA, swarmB],
      allThreads: [],
      subagentsBySwarmId: {
        "swarm-a": [makeSubagent({ id: "s1", childThreadId: "c1" })],
        "swarm-b": [makeSubagent({ id: "s2", childThreadId: "c2" })],
      },
      sharedLaneLimits: {
        [providerModelKey("acpRegistry_mistral_vibe", "deepseek-v4-1-flash-1017")]: 3,
      },
    });
    const mistral = summary.find((s) => s.providerInstanceId === "acpRegistry_mistral_vibe")!;
    expect(mistral.cap).toBe(3);
    expect(mistral.totalUsed).toBe(2);
    expect(mistral.bySwarm).toHaveLength(2);
  });
});
