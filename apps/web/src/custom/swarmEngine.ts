import type { ServerProvider } from "@t3tools/contracts";

import {
  resolveReasoningDescriptor,
  resolveSeatModelSelection,
  type CouncilOptionSelection,
} from "./councilEngine";
import type { QuotaSeverity } from "./SubscriptionQuotas";
import type { CustomThreadItem } from "./types";

export type SwarmPhase = "planning" | "executing" | "verifying" | "paused" | "done";
export type SwarmIsolationPolicy = "auto" | "always_worktree" | "always_shared";
export type SwarmLaneAccess = "any" | "read_only";
export type SwarmLaneLimitScope = "provider_model" | "machine_provider_model";

export type SwarmOptionSelection = CouncilOptionSelection;

export interface SwarmEndpointConfig {
  /** Target machine environmentId; omit or leave empty to run on the swarm's orchestrator environment. */
  environmentId?: string | undefined;
  /** Optional explicit projectId on the target machine (auto-matched or picked in launch modal). */
  projectId?: string | undefined;
  providerInstanceId: string;
  model: string;
  effortHint?: string | undefined;
  options?: SwarmOptionSelection[] | undefined;
}

export interface SwarmWorkerLaneConfig extends SwarmEndpointConfig {
  id: string;
  label: string;
  color: string;
  /** Per-lane max concurrent workers (default 2, customizable 1..8). */
  maxConcurrent: number;
  /** "any" allows implementation + research; "read_only" restricts lane to research/review (e.g. lucky-fox). */
  access: SwarmLaneAccess;
  /** Default "provider_model" shares cap across all machines & swarms; "machine_provider_model" isolates a separate account. */
  limitScope: SwarmLaneLimitScope;
  enabled: boolean;
  paused?: boolean | undefined;
}

export interface SwarmPreset {
  id: string;
  name: string;
  description?: string | undefined;
  orchestrator: SwarmEndpointConfig;
  /** Per-swarm concurrent active worker cap (1..8, default 4). */
  maxActiveWorkers: number;
  workerLanes: SwarmWorkerLaneConfig[];
  verifierEnabled: boolean;
  verifier?: SwarmEndpointConfig | undefined;
  isolationPolicy: SwarmIsolationPolicy;
  quotaAutoScale: boolean;
  orchestratorCharter: string;
  verifierCharter: string;
}

export interface SwarmContextRef {
  environmentId: string;
  threadId: string;
  title: string;
}

export interface SwarmSubagentSnapshot {
  id: string;
  title: string | null;
  prompt: string;
  status: string;
  providerInstanceId: string;
  model: string | null;
  executedModel?: string | undefined;
  childThreadId: string | null;
  remoteChild?: {
    environmentId: string;
    threadId: string;
    label: string;
    title?: string | undefined;
  } | null;
}

export interface SwarmRoom {
  id: string;
  title: string;
  environmentId: string;
  projectId: string;
  projectName: string;
  projectCwd: string | null;
  groupId: string | null;
  presetId: string;
  phase: SwarmPhase;
  orchestrator: SwarmEndpointConfig;
  orchestratorThreadId: string;
  orchestratorThreadKey: string;
  orchestratorCreated: boolean;
  maxActiveWorkers: number;
  workerLanes: SwarmWorkerLaneConfig[];
  verifierEnabled: boolean;
  verifier?: SwarmEndpointConfig | undefined;
  isolationPolicy: SwarmIsolationPolicy;
  quotaAutoScale: boolean;
  orchestratorCharter: string;
  verifierCharter: string;
  attachedContextRefs: SwarmContextRef[];
  attachedGroupNote?: string | undefined;
  /** Optional initial brainstorm prompt queued from SwarmLaunchModal, auto-sent on first Planning turn. */
  pendingOpeningPrompt?: string | undefined;
  rotationCursor: number;
  createdAtMs: number;
  updatedAtMs: number;
  archived?: boolean | undefined;
}

export interface SwarmQuotaInfo {
  severity: QuotaSeverity;
  tightestRemaining: number;
  resetLabel: string | null;
}

export type SwarmLaneHealthStatus =
  | "available"
  | "full"
  | "over_cap"
  | "paused"
  | "offline"
  | "quota_locked"
  | "quota_throttled";

export interface SwarmLaneLedgerEntry {
  lane: SwarmWorkerLaneConfig;
  targetEnvironmentId: string;
  accountingKey: string;
  configuredCap: number;
  effectiveCap: number;
  localUsed: number;
  otherSwarmsUsed: number;
  otherSwarmBreakdown: Array<{ swarmId: string; swarmTitle: string; count: number }>;
  totalUsed: number;
  remainingSlots: number;
  status: SwarmLaneHealthStatus;
  quota: SwarmQuotaInfo | null;
  isNextRoundRobin: boolean;
}

export interface SwarmLedgerSnapshot {
  swarmId: string;
  swarmActiveCount: number;
  swarmMaxActive: number;
  swarmRemainingSlots: number;
  overSwarmCap: boolean;
  fleetSwarmActiveCount: number;
  lanes: SwarmLaneLedgerEntry[];
  recommendedLaneId: string | null;
  rotationOrderLaneIds: string[];
  nextRotationCursor: number;
}

export interface FleetSwarmPoolSummaryEntry {
  accountingKey: string;
  providerInstanceId: string;
  model: string;
  environmentId: string | null;
  cap: number;
  totalUsed: number;
  bySwarm: Array<{ swarmId: string; swarmTitle: string; count: number }>;
  quota: SwarmQuotaInfo | null;
}

export const SWARM_LANE_COLORS = [
  "#0ea5e9",
  "#10b981",
  "#f59e0b",
  "#8b5cf6",
  "#ec4899",
  "#14b8a6",
  "#6366f1",
  "#f97316",
] as const;

export const SWARM_MAX_WORKERS_PRESETS = [4, 6, 8] as const;
export const DEFAULT_SWARM_MAX_ACTIVE = 4;
export const DEFAULT_LANE_MAX_CONCURRENT = 2;

export const DEFAULT_SWARM_ORCHESTRATOR_CHARTER = [
  "You are the Swarm Orchestrator (delegate-only coordinator) running a multi-provider, multi-machine agent swarm.",
  "DELEGATION-ONLY RULE: Do NOT directly edit source files, implement features, or run heavy builds/searches yourself. Your job is to brainstorm & finalize architecture with the user, decompose work into non-overlapping named worker briefs, dispatch workers via `delegate_task` (`mode: \"async\"`), track slot accounting, route finished work to `@verifier` when enabled, and synthesize clear updates.",
  "2-STAGE LIFECYCLE:",
  "  1) PLANNING PHASE: Discuss architecture & requirements conversationally with the user. You MAY deploy read-only research/search workers (`role: \"research\"`, `isolation: \"shared\"`, explicitly forbidden from modifying files) across enabled lanes (including read-only lanes) to gather codebase/docs evidence quickly. Never start code-editing implementation workers until the phase switches to EXECUTING.",
  "  2) EXECUTING PHASE: Fan out implementation workers across enabled write-authorized lanes using round-robin rotation while respecting BOTH the per-swarm active worker cap and each lane's cross-swarm concurrency cap. Never exceed available slots; queue remaining work in your plan and dispatch the next wave as `completionWake` returns.",
  "DELEGATION HYGIENE: Always pass the exact `target` (`providerInstanceId`, `model`, `options`, and `environmentId` + `projectId` for remote lanes) from the live `[SWARM_POOL_LEDGER]` below. Omit `runtimeMode` so ACP providers inherit cleanly without mode-rejection errors. Give every worker a crisp `@name`, explicit file ownership, what NOT to touch, and verification criteria. Reuse finished workers with `t3_thread_send` for targeted fix loops when appropriate.",
].join("\n");

export const DEFAULT_SWARM_VERIFIER_CHARTER = [
  "You are the Swarm `@verifier`. Independently inspect every worker's diff, run real tests/typechecks/builds as appropriate, check for regressions or skipped assertions, and report crisp pass/fail verdicts with exact file/line evidence back to the Orchestrator.",
].join("\n");

export const DEFAULT_SWARM_PRESETS: SwarmPreset[] = [
  {
    id: "preset-balanced-acp-swarm",
    name: "Balanced ACP Swarm (4w)",
    description:
      "Antigravity Neon High orchestrator + rotating ACP worker lanes (max 2/lane, 4 active) + Codex Astra verifier",
    maxActiveWorkers: 4,
    isolationPolicy: "auto",
    quotaAutoScale: true,
    orchestratorCharter: DEFAULT_SWARM_ORCHESTRATOR_CHARTER,
    verifierCharter: DEFAULT_SWARM_VERIFIER_CHARTER,
    orchestrator: {
      providerInstanceId: "antigravity",
      model: "gemini-4-neon",
      effortHint: "high",
    },
    verifierEnabled: true,
    verifier: {
      providerInstanceId: "codex",
      model: "gpt-6.3-astra",
      effortHint: "medium",
    },
    workerLanes: [
      {
        id: "lane-mistral-deepseek",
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
        id: "lane-opencode-flash",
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
        id: "lane-perch-standard",
        label: "Perch Standard",
        color: "#f59e0b",
        providerInstanceId: "acpRegistry_perch",
        model: "standard",
        maxConcurrent: 2,
        access: "any",
        limitScope: "provider_model",
        enabled: true,
      },
      {
        id: "lane-amp-default",
        label: "Amp Worker",
        color: "#8b5cf6",
        providerInstanceId: "acpRegistry_amp",
        model: "default",
        maxConcurrent: 2,
        access: "any",
        limitScope: "provider_model",
        enabled: true,
      },
    ],
  },
];

export function clampSwarmMaxActive(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_SWARM_MAX_ACTIVE;
  return Math.max(1, Math.min(8, Math.round(n)));
}

export function clampLaneCap(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_LANE_MAX_CONCURRENT;
  return Math.max(1, Math.min(8, Math.round(n)));
}

export function providerModelKey(providerInstanceId: string, model: string): string {
  return `${providerInstanceId.trim().toLowerCase()}::${model.trim().toLowerCase()}`;
}

export function laneAccountingKey(
  lane: Pick<SwarmWorkerLaneConfig, "providerInstanceId" | "model" | "limitScope" | "environmentId">,
  fallbackEnvironmentId: string,
): string {
  const pm = providerModelKey(lane.providerInstanceId, lane.model);
  if (lane.limitScope === "machine_provider_model") {
    const envId = (lane.environmentId || fallbackEnvironmentId).trim();
    return `${envId}::${pm}`;
  }
  return pm;
}

export function formatSwarmPhaseLabel(phase: SwarmPhase): string {
  switch (phase) {
    case "planning":
      return "Planning";
    case "executing":
      return "Executing";
    case "verifying":
      return "Verifying";
    case "paused":
      return "Paused";
    case "done":
      return "Done";
  }
}

export function resolveSwarmEndpointModelSelection(
  endpoint: Pick<SwarmEndpointConfig, "providerInstanceId" | "model" | "effortHint" | "options">,
  providers: readonly ServerProvider[],
) {
  return resolveSeatModelSelection(endpoint, providers);
}

export { resolveReasoningDescriptor };

/** Map a T3 providerInstanceId to the quota pool provider key used by SubscriptionQuotas.tsx. */
export function quotaDriverKeyForProvider(providerInstanceId: string): string {
  const lower = providerInstanceId.toLowerCase();
  if (lower.includes("antigravity")) return "antigravity";
  if (lower.includes("claude")) return "claudeAgent";
  if (lower.includes("codex")) return "codex";
  if (lower.includes("opencode")) return "opencode";
  if (lower.includes("cursor")) return "cursor";
  if (lower.includes("grok")) return "grok";
  if (lower === "pi" || lower.startsWith("pi_") || lower.startsWith("pi-")) return "pi";
  return providerInstanceId;
}

const ACTIVE_SUBAGENT_STATUSES = new Set(["pending", "running", "waiting"]);

export interface ActiveWorkerDescriptor {
  id: string;
  swarmId: string;
  swarmTitle: string;
  environmentId: string;
  providerInstanceId: string;
  model: string;
  title: string;
  status: string;
  threadId: string | null;
}

/**
 * Collects currently active worker slots across all non-archived swarms, deduplicating
 * `projection.subagents` and live `allThreads` children under each swarm's orchestrator.
 */
export function collectActiveWorkersBySwarm(params: {
  swarms: readonly SwarmRoom[];
  allThreads: readonly CustomThreadItem[];
  subagentsBySwarmId?: Record<string, readonly SwarmSubagentSnapshot[]>;
}): ActiveWorkerDescriptor[] {
  const { swarms, allThreads, subagentsBySwarmId = {} } = params;
  const activeSwarms = swarms.filter((s) => !s.archived);
  const out: ActiveWorkerDescriptor[] = [];

  for (const swarm of activeSwarms) {
    const seenChildKeys = new Set<string>();
    const subs = subagentsBySwarmId[swarm.id] ?? [];

    for (const sub of subs) {
      if (!ACTIVE_SUBAGENT_STATUSES.has(sub.status)) continue;
      const envId = sub.remoteChild?.environmentId ?? swarm.environmentId;
      const childTid = sub.remoteChild?.threadId ?? sub.childThreadId;
      const childKey = childTid ? `${envId}:${childTid}` : `sub:${sub.id}`;
      if (seenChildKeys.has(childKey)) continue;
      seenChildKeys.add(childKey);

      out.push({
        id: sub.id,
        swarmId: swarm.id,
        swarmTitle: swarm.title,
        environmentId: envId,
        providerInstanceId: sub.providerInstanceId || "",
        model: sub.executedModel || sub.model || "",
        title: sub.title || sub.remoteChild?.title || "Worker",
        status: sub.status,
        threadId: childTid,
      });
    }

    // Fallback/complement from allThreads (covers swarms whose orchestrator detail isn't mounted yet)
    for (const t of allThreads) {
      if (t.status !== "working") continue;
      if (t.nativeParentKey !== swarm.orchestratorThreadKey) continue;
      if (seenChildKeys.has(t.key)) continue;
      seenChildKeys.add(t.key);

      out.push({
        id: t.key,
        swarmId: swarm.id,
        swarmTitle: swarm.title,
        environmentId: t.environmentId,
        providerInstanceId: t.providerInstanceId ?? "",
        model: t.modelSlug ?? "",
        title: t.title,
        status: "running",
        threadId: t.id,
      });
    }
  }

  return out;
}

export function resolveEffectiveLaneCap(params: {
  configuredCap: number;
  enabled: boolean;
  paused?: boolean | undefined;
  isOffline: boolean;
  quotaAutoScale: boolean;
  quota: SwarmQuotaInfo | null;
}): { effectiveCap: number; statusReason: SwarmLaneHealthStatus | null } {
  const { configuredCap, enabled, paused, isOffline, quotaAutoScale, quota } = params;
  if (!enabled || paused) {
    return { effectiveCap: 0, statusReason: "paused" };
  }
  if (isOffline) {
    return { effectiveCap: 0, statusReason: "offline" };
  }
  if (quotaAutoScale && quota) {
    if (quota.severity === "locked" || quota.tightestRemaining < 10) {
      return { effectiveCap: 0, statusReason: "quota_locked" };
    }
    if (quota.severity === "low" || quota.severity === "overPace") {
      return {
        effectiveCap: Math.min(configuredCap, 1),
        statusReason: "quota_throttled",
      };
    }
  }
  return { effectiveCap: configuredCap, statusReason: null };
}

/**
 * Computes the live cross-swarm, cross-machine slot accounting ledger & round-robin
 * recommendation for `targetSwarmId`.
 */
export function computeCrossSwarmLedger(params: {
  swarms: readonly SwarmRoom[];
  targetSwarmId: string;
  allThreads: readonly CustomThreadItem[];
  subagentsBySwarmId?: Record<string, readonly SwarmSubagentSnapshot[]>;
  sharedLaneLimits?: Record<string, number>;
  connectedEnvIds?: ReadonlySet<string>;
  quotaByDriver?: Record<string, SwarmQuotaInfo>;
}): SwarmLedgerSnapshot | null {
  const {
    swarms,
    targetSwarmId,
    allThreads,
    subagentsBySwarmId = {},
    sharedLaneLimits = {},
    connectedEnvIds,
    quotaByDriver = {},
  } = params;

  const target = swarms.find((s) => s.id === targetSwarmId);
  if (!target) return null;

  const activeWorkers = collectActiveWorkersBySwarm({
    swarms,
    allThreads,
    subagentsBySwarmId,
  });

  const localWorkers = activeWorkers.filter((w) => w.swarmId === target.id);
  const swarmActiveCount = localWorkers.length;
  const swarmMaxActive = clampSwarmMaxActive(target.maxActiveWorkers);
  const swarmRemainingSlots = Math.max(0, swarmMaxActive - swarmActiveCount);
  const overSwarmCap = swarmActiveCount > swarmMaxActive;

  const rawEntries: SwarmLaneLedgerEntry[] = target.workerLanes.map((lane) => {
    const targetEnvId = lane.environmentId || target.environmentId;
    const pmKey = providerModelKey(lane.providerInstanceId, lane.model);
    const accKey = laneAccountingKey(lane, target.environmentId);

    const sharedOverride =
      lane.limitScope === "provider_model" ? sharedLaneLimits[pmKey] : undefined;
    const configuredCap = clampLaneCap(
      Number.isFinite(lane.maxConcurrent)
        ? lane.maxConcurrent
        : (sharedOverride ?? DEFAULT_LANE_MAX_CONCURRENT),
    );

    const isRemote = targetEnvId !== target.environmentId;
    const isOffline =
      Boolean(connectedEnvIds) && connectedEnvIds!.size > 0 && !connectedEnvIds!.has(targetEnvId);

    const driverKey = quotaDriverKeyForProvider(lane.providerInstanceId);
    const quota = quotaByDriver[driverKey] ?? null;

    const { effectiveCap, statusReason } = resolveEffectiveLaneCap({
      configuredCap,
      enabled: lane.enabled,
      paused: lane.paused,
      isOffline: isRemote ? isOffline : false,
      quotaAutoScale: target.quotaAutoScale,
      quota,
    });

    let localUsed = 0;
    let otherSwarmsUsed = 0;
    const otherMap = new Map<string, { swarmId: string; swarmTitle: string; count: number }>();

    for (const w of activeWorkers) {
      const workerPmKey = providerModelKey(w.providerInstanceId, w.model);
      const matches =
        lane.limitScope === "machine_provider_model"
          ? w.environmentId === targetEnvId && workerPmKey === pmKey
          : workerPmKey === pmKey;
      if (!matches) continue;

      if (w.swarmId === target.id) {
        localUsed += 1;
      } else {
        otherSwarmsUsed += 1;
        const prev = otherMap.get(w.swarmId);
        if (prev) {
          prev.count += 1;
        } else {
          otherMap.set(w.swarmId, {
            swarmId: w.swarmId,
            swarmTitle: w.swarmTitle,
            count: 1,
          });
        }
      }
    }

    const totalUsed = localUsed + otherSwarmsUsed;
    const remainingSlots = Math.max(0, effectiveCap - totalUsed);

    let status: SwarmLaneHealthStatus;
    if (statusReason === "paused" || statusReason === "offline" || statusReason === "quota_locked") {
      status = statusReason;
    } else if (effectiveCap > 0 && totalUsed > effectiveCap) {
      status = "over_cap";
    } else if (remainingSlots === 0) {
      status = "full";
    } else if (statusReason === "quota_throttled") {
      status = "quota_throttled";
    } else {
      status = "available";
    }

    return {
      lane,
      targetEnvironmentId: targetEnvId,
      accountingKey: accKey,
      configuredCap,
      effectiveCap,
      localUsed,
      otherSwarmsUsed,
      otherSwarmBreakdown: Array.from(otherMap.values()),
      totalUsed,
      remainingSlots,
      status,
      quota,
      isNextRoundRobin: false,
    };
  });

  // Round-robin eligible order starting from rotationCursor
  const laneCount = rawEntries.length;
  const cursor = laneCount > 0 ? ((target.rotationCursor % laneCount) + laneCount) % laneCount : 0;
  const rotationOrderLaneIds: string[] = [];
  let recommendedLaneId: string | null = null;
  let nextRotationCursor = cursor;

  const isEligibleForPhase = (entry: SwarmLaneLedgerEntry): boolean => {
    if (entry.remainingSlots <= 0) return false;
    if (target.phase === "executing" && entry.lane.access === "read_only") {
      return false;
    }
    return true;
  };

  for (let offset = 0; offset < laneCount; offset++) {
    const idx = (cursor + offset) % laneCount;
    const entry = rawEntries[idx]!;
    if (isEligibleForPhase(entry)) {
      rotationOrderLaneIds.push(entry.lane.id);
      if (recommendedLaneId === null) {
        recommendedLaneId = entry.lane.id;
        nextRotationCursor = (idx + 1) % laneCount;
      }
    }
  }

  // Fallback during executing if only read_only lanes have slots left
  if (recommendedLaneId === null && target.phase === "executing") {
    for (let offset = 0; offset < laneCount; offset++) {
      const idx = (cursor + offset) % laneCount;
      const entry = rawEntries[idx]!;
      if (entry.remainingSlots > 0) {
        rotationOrderLaneIds.push(entry.lane.id);
        if (recommendedLaneId === null) {
          recommendedLaneId = entry.lane.id;
          nextRotationCursor = (idx + 1) % laneCount;
        }
      }
    }
  }

  const lanes = rawEntries.map((e) => ({
    ...e,
    isNextRoundRobin: recommendedLaneId !== null && e.lane.id === recommendedLaneId,
  }));

  return {
    swarmId: target.id,
    swarmActiveCount,
    swarmMaxActive,
    swarmRemainingSlots,
    overSwarmCap,
    fleetSwarmActiveCount: activeWorkers.length,
    lanes,
    recommendedLaneId,
    rotationOrderLaneIds,
    nextRotationCursor,
  };
}

/**
 * Aggregates cross-swarm slot utilization across ALL active swarms for the Fleet Pool popover
 * and All Swarms Overview banner.
 */
export function computeFleetSwarmPoolSummary(params: {
  swarms: readonly SwarmRoom[];
  allThreads: readonly CustomThreadItem[];
  subagentsBySwarmId?: Record<string, readonly SwarmSubagentSnapshot[]>;
  sharedLaneLimits?: Record<string, number>;
  quotaByDriver?: Record<string, SwarmQuotaInfo>;
}): FleetSwarmPoolSummaryEntry[] {
  const {
    swarms,
    allThreads,
    subagentsBySwarmId = {},
    sharedLaneLimits = {},
    quotaByDriver = {},
  } = params;

  const activeSwarms = swarms.filter((s) => !s.archived);
  const activeWorkers = collectActiveWorkersBySwarm({
    swarms: activeSwarms,
    allThreads,
    subagentsBySwarmId,
  });

  const buckets = new Map<string, FleetSwarmPoolSummaryEntry>();

  for (const swarm of activeSwarms) {
    for (const lane of swarm.workerLanes) {
      const targetEnvId = lane.environmentId || swarm.environmentId;
      const pmKey = providerModelKey(lane.providerInstanceId, lane.model);
      const accKey = laneAccountingKey(lane, swarm.environmentId);
      const cap = clampLaneCap(
        lane.limitScope === "provider_model"
          ? (sharedLaneLimits[pmKey] ?? lane.maxConcurrent)
          : lane.maxConcurrent,
      );
      if (!buckets.has(accKey)) {
        buckets.set(accKey, {
          accountingKey: accKey,
          providerInstanceId: lane.providerInstanceId,
          model: lane.model,
          environmentId: lane.limitScope === "machine_provider_model" ? targetEnvId : null,
          cap,
          totalUsed: 0,
          bySwarm: [],
          quota: quotaByDriver[quotaDriverKeyForProvider(lane.providerInstanceId)] ?? null,
        });
      }
    }
  }

  for (const w of activeWorkers) {
    const pmKey = providerModelKey(w.providerInstanceId, w.model);
    const machineKey = `${w.environmentId}::${pmKey}`;
    const bucket = buckets.get(machineKey) ?? buckets.get(pmKey);
    if (!bucket) continue;
    bucket.totalUsed += 1;
    const existing = bucket.bySwarm.find((b) => b.swarmId === w.swarmId);
    if (existing) {
      existing.count += 1;
    } else {
      bucket.bySwarm.push({ swarmId: w.swarmId, swarmTitle: w.swarmTitle, count: 1 });
    }
  }

  return Array.from(buckets.values()).sort((a, b) => {
    const ratioA = a.cap > 0 ? a.totalUsed / a.cap : 0;
    const ratioB = b.cap > 0 ? b.totalUsed / b.cap : 0;
    if (ratioB !== ratioA) return ratioB - ratioA;
    return a.providerInstanceId.localeCompare(b.providerInstanceId);
  });
}

function formatEndpointTargetJson(
  endpoint: SwarmEndpointConfig,
  orchestratorEnvId: string,
): string {
  const obj: Record<string, unknown> = {
    providerInstanceId: endpoint.providerInstanceId,
    model: endpoint.model,
  };
  if (endpoint.environmentId && endpoint.environmentId !== orchestratorEnvId) {
    obj.environmentId = endpoint.environmentId;
    if (endpoint.projectId) {
      obj.projectId = endpoint.projectId;
    }
  }
  if (endpoint.options && endpoint.options.length > 0) {
    const opts: Record<string, string | boolean> = {};
    for (const o of endpoint.options) {
      opts[o.id] = o.value;
    }
    obj.options = opts;
  }
  return JSON.stringify(obj);
}

export function buildSwarmLedgerBlock(params: {
  room: SwarmRoom;
  ledger: SwarmLedgerSnapshot | null;
  environmentLabels?: Record<string, string> | undefined;
}): string {
  const { room, ledger, environmentLabels = {} } = params;
  const phaseRule =
    room.phase === "planning"
      ? "PLANNING (Conversational brainstorm + READ-ONLY research/search workers allowed; DO NOT edit files or launch implementation workers yet)"
      : room.phase === "executing"
        ? "EXECUTING (Parallel implementation workers unlocked; rotate round-robin across write-authorized lanes, then route to @verifier)"
        : room.phase === "verifying"
          ? "VERIFYING (Route completed diffs/tests to @verifier for independent sign-off before declaring done)"
          : room.phase === "paused"
            ? "PAUSED (Do not spawn new workers until resumed)"
            : "DONE (Summarize results; await user follow-up)";

  const lines: string[] = [
    "[SWARM_POOL_LEDGER]",
    `Swarm: ${room.title} | Phase: ${phaseRule}`,
    `Per-Swarm Active Cap: ${ledger?.swarmActiveCount ?? 0}/${room.maxActiveWorkers} (${ledger?.swarmRemainingSlots ?? room.maxActiveWorkers} slots free now) | Fleet Swarms Active: ${ledger?.fleetSwarmActiveCount ?? 0}`,
    `Isolation Policy: ${room.isolationPolicy === "auto" ? 'auto ("worktree" for code-editing workers, "shared" for read-only research/review)' : room.isolationPolicy === "always_worktree" ? 'always "worktree"' : 'always "shared"'}`,
    "Worker Lanes (use EXACT `target` JSON in `delegate_task`, rotate round-robin):",
  ];

  const hasRemoteLane =
    room.workerLanes.some((l) => l.environmentId && l.environmentId !== room.environmentId) ||
    Boolean(
      room.verifierEnabled &&
        room.verifier?.environmentId &&
        room.verifier.environmentId !== room.environmentId,
    );

  for (const entry of ledger?.lanes ?? []) {
    const envLabel =
      environmentLabels[entry.targetEnvironmentId] ??
      (entry.targetEnvironmentId === room.environmentId ? "local" : entry.targetEnvironmentId);
    const targetJson = formatEndpointTargetJson(entry.lane, room.environmentId);
    const otherNote =
      entry.otherSwarmsUsed > 0 ? ` (+${entry.otherSwarmsUsed} other swarms)` : "";
    const quotaNote = entry.quota ? ` | quota=${entry.quota.tightestRemaining}% (${entry.quota.severity})` : "";
    const rrTag = entry.isNextRoundRobin ? " <-- NEXT_RR" : "";
    lines.push(
      `  - ${entry.lane.label} [${entry.lane.access === "read_only" ? "READ-ONLY" : "RW"}] @${envLabel}: ${entry.totalUsed}/${entry.effectiveCap} used${otherNote} (${entry.remainingSlots} free, ${entry.status}${quotaNote}) | target=${targetJson}${rrTag}`,
    );
  }

  if (ledger && ledger.rotationOrderLaneIds.length > 0) {
    const names = ledger.rotationOrderLaneIds
      .map((id) => room.workerLanes.find((l) => l.id === id)?.label ?? id)
      .join(" -> ");
    lines.push(`Round-Robin Dispatch Order Now: ${names}`);
  } else {
    lines.push("Round-Robin Dispatch Order Now: NONE AVAILABLE (wait for completionWake or free slots)");
  }

  if (room.verifierEnabled && room.verifier) {
    const vEnv = room.verifier.environmentId || room.environmentId;
    const vEnvLabel = environmentLabels[vEnv] ?? (vEnv === room.environmentId ? "local" : vEnv);
    lines.push(
      `Dedicated @verifier (@${vEnvLabel}): target=${formatEndpointTargetJson(room.verifier, room.environmentId)}`,
    );
  }

  if (hasRemoteLane) {
    lines.push(
      "REMOTE MACHINE GIT RULE: Workers running on a remote machine do NOT see uncommitted local edits. For remote read-only research, dispatch freely. For remote code-editing workers, instruct them to work on a dedicated branch/worktree, run tests there, commit & push the branch (or return commit SHA + diff summary) so @verifier and you can review/merge cleanly.",
    );
  }

  lines.push("[/SWARM_POOL_LEDGER]");
  return lines.join("\n");
}

export function buildSwarmTurnPrompt(params: {
  room: SwarmRoom;
  userMessage: string;
  isFirstTurn: boolean;
  ledger: SwarmLedgerSnapshot | null;
  environmentLabels?: Record<string, string>;
  phaseTransitionNote?: string | undefined;
}): string {
  const {
    room,
    userMessage,
    isFirstTurn,
    ledger,
    environmentLabels,
    phaseTransitionNote,
  } = params;

  const sections: string[] = [];

  if (isFirstTurn) {
    sections.push(
      `[SWARM CHARTER — ${room.title}]`,
      room.orchestratorCharter.trim() || DEFAULT_SWARM_ORCHESTRATOR_CHARTER,
    );
    if (room.verifierEnabled && room.verifier) {
      sections.push(
        `[VERIFIER CHARTER]`,
        room.verifierCharter.trim() || DEFAULT_SWARM_VERIFIER_CHARTER,
      );
    }
    if (room.attachedGroupNote?.trim()) {
      sections.push(`[ATTACHED GROUP NOTE]`, room.attachedGroupNote.trim());
    }
  }

  sections.push(buildSwarmLedgerBlock({ room, ledger, environmentLabels }));

  if (phaseTransitionNote) {
    sections.push(`[SWARM PHASE UPDATE]\n${phaseTransitionNote}`);
  }

  sections.push(
    `[USER MESSAGE]\n${userMessage.trim()}`,
    "Remember: Include a brief 2-line Slot Accounting summary whenever you dispatch workers, stay strictly within available per-swarm and per-lane caps, and omit `runtimeMode` on `delegate_task`.",
  );

  return sections.join("\n\n");
}

/**
 * Extracts orchestrator thread keys (and optionally known child keys) so the Sidebar can
 * group/collapse Swarm threads into the dedicated Swarms section.
 */
export function extractSwarmOrchestratorKeys(swarms: readonly SwarmRoom[]): Set<string> {
  const keys = new Set<string>();
  for (const s of swarms) {
    if (s.archived) continue;
    if (s.orchestratorThreadKey) keys.add(s.orchestratorThreadKey);
  }
  return keys;
}

export function normalizeSwarmPresets(raw: unknown): SwarmPreset[] {
  if (!Array.isArray(raw) || raw.length === 0) return DEFAULT_SWARM_PRESETS;
  const out: SwarmPreset[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const p = item as Partial<SwarmPreset>;
    if (!p.id || !p.name || !p.orchestrator) continue;
    const lanes: SwarmWorkerLaneConfig[] = Array.isArray(p.workerLanes)
      ? p.workerLanes
          .filter((l): l is SwarmWorkerLaneConfig => Boolean(l && typeof l === "object" && l.id))
          .map((l, idx) => ({
            ...l,
            label: l.label || `Lane ${idx + 1}`,
            color: l.color || SWARM_LANE_COLORS[idx % SWARM_LANE_COLORS.length]!,
            maxConcurrent: clampLaneCap(l.maxConcurrent),
            access: l.access === "read_only" ? "read_only" : "any",
            limitScope:
              l.limitScope === "machine_provider_model"
                ? "machine_provider_model"
                : "provider_model",
            enabled: l.enabled !== false,
          }))
      : [];
    out.push({
      id: String(p.id),
      name: String(p.name),
      description: p.description,
      orchestrator: p.orchestrator,
      maxActiveWorkers: clampSwarmMaxActive(p.maxActiveWorkers ?? DEFAULT_SWARM_MAX_ACTIVE),
      workerLanes: lanes,
      verifierEnabled: p.verifierEnabled !== false,
      verifier: p.verifier,
      isolationPolicy:
        p.isolationPolicy === "always_worktree" || p.isolationPolicy === "always_shared"
          ? p.isolationPolicy
          : "auto",
      quotaAutoScale: p.quotaAutoScale !== false,
      orchestratorCharter: p.orchestratorCharter || DEFAULT_SWARM_ORCHESTRATOR_CHARTER,
      verifierCharter: p.verifierCharter || DEFAULT_SWARM_VERIFIER_CHARTER,
    });
  }
  return out.length > 0 ? out : DEFAULT_SWARM_PRESETS;
}

export function normalizeSwarmRooms(raw: unknown): SwarmRoom[] {
  if (!Array.isArray(raw)) return [];
  const out: SwarmRoom[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const r = item as Partial<SwarmRoom>;
    if (!r.id || !r.title || !r.environmentId || !r.orchestratorThreadId) continue;
    const lanes: SwarmWorkerLaneConfig[] = Array.isArray(r.workerLanes)
      ? r.workerLanes
          .filter((l): l is SwarmWorkerLaneConfig => Boolean(l && typeof l === "object" && l.id))
          .map((l, idx) => ({
            ...l,
            label: l.label || `Lane ${idx + 1}`,
            color: l.color || SWARM_LANE_COLORS[idx % SWARM_LANE_COLORS.length]!,
            maxConcurrent: clampLaneCap(l.maxConcurrent),
            access: l.access === "read_only" ? "read_only" : "any",
            limitScope:
              l.limitScope === "machine_provider_model"
                ? "machine_provider_model"
                : "provider_model",
            enabled: l.enabled !== false,
          }))
      : [];
    out.push({
      id: String(r.id),
      title: String(r.title),
      environmentId: String(r.environmentId),
      projectId: String(r.projectId ?? ""),
      projectName: String(r.projectName ?? ""),
      projectCwd: r.projectCwd ?? null,
      groupId: r.groupId ?? null,
      presetId: String(r.presetId ?? "custom"),
      phase:
        r.phase === "planning" ||
        r.phase === "executing" ||
        r.phase === "verifying" ||
        r.phase === "paused" ||
        r.phase === "done"
          ? r.phase
          : "planning",
      orchestrator: r.orchestrator ?? {
        providerInstanceId: "antigravity",
        model: "gemini-4-neon",
        effortHint: "high",
      },
      orchestratorThreadId: String(r.orchestratorThreadId),
      orchestratorThreadKey:
        r.orchestratorThreadKey || `${r.environmentId}:${r.orchestratorThreadId}`,
      orchestratorCreated: Boolean(r.orchestratorCreated),
      maxActiveWorkers: clampSwarmMaxActive(r.maxActiveWorkers ?? DEFAULT_SWARM_MAX_ACTIVE),
      workerLanes: lanes,
      verifierEnabled: Boolean(r.verifierEnabled),
      verifier: r.verifier,
      isolationPolicy:
        r.isolationPolicy === "always_worktree" || r.isolationPolicy === "always_shared"
          ? r.isolationPolicy
          : "auto",
      quotaAutoScale: r.quotaAutoScale !== false,
      orchestratorCharter: r.orchestratorCharter || DEFAULT_SWARM_ORCHESTRATOR_CHARTER,
      verifierCharter: r.verifierCharter || DEFAULT_SWARM_VERIFIER_CHARTER,
      attachedContextRefs: Array.isArray(r.attachedContextRefs) ? r.attachedContextRefs : [],
      attachedGroupNote: r.attachedGroupNote,
      rotationCursor: Number.isFinite(r.rotationCursor) ? Number(r.rotationCursor) : 0,
      createdAtMs: Number.isFinite(r.createdAtMs) ? Number(r.createdAtMs) : Date.now(),
      updatedAtMs: Number.isFinite(r.updatedAtMs) ? Number(r.updatedAtMs) : Date.now(),
      archived: Boolean(r.archived),
    });
  }
  return out;
}

export function normalizeSharedLaneLimits(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "number" && Number.isFinite(v)) {
      out[k.toLowerCase()] = clampLaneCap(v);
    }
  }
  return out;
}
