import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type OrchestrationMessageContext,
  type OrchestrationV2Subagent,
  type OrchestrationV2ThreadProjection,
  type ProjectId,
  type ThreadId,
} from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { useRouter } from "@tanstack/react-router";
import * as Option from "effect/Option";
import {
  ActivityIcon,
  AlertCircleIcon,
  ArchiveIcon,
  ArrowUpRightIcon,
  BotIcon,
  CheckCircle2Icon,
  CpuIcon,
  GitBranchIcon,
  LayoutGridIcon,
  Loader2Icon,
  MessageSquareIcon,
  MinusIcon,
  MonitorIcon,
  NetworkIcon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  RocketIcon,
  SendIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SquareIcon,
  Trash2Icon,
  WorkflowIcon,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import ChatMarkdown from "../components/ChatMarkdown";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { cn, newMessageId } from "../lib/utils";
import { useConnectedEnvironmentIds, useEnvironmentProviders } from "../state/environments";
import { environmentHostPressureAtom } from "../state/presentation";
import { EMPTY_SERVER_PROVIDERS } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import { threadEnvironment, useEnvironmentThread } from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import { NeedsYouCard } from "./NeedsYouCard";
import { useSubscriptionQuotas } from "./SubscriptionQuotas";
import {
  buildSwarmTurnPrompt,
  clampLaneCap,
  clampSwarmMaxActive,
  computeCrossSwarmLedger,
  computeFleetSwarmPoolSummary,
  formatSwarmPhaseLabel,
  resolveSwarmEndpointModelSelection,
  SWARM_MAX_WORKERS_PRESETS,
  type SwarmLedgerSnapshot,
  type SwarmPhase,
  type SwarmQuotaInfo,
  type SwarmRoom,
  type SwarmSubagentSnapshot,
} from "./swarmEngine";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const ACTIVE_RUN_STATUSES = new Set(["preparing", "queued", "starting", "running"]);
const ACTIVE_SUB_STATUSES = new Set(["pending", "running", "waiting"]);

type SwarmDeckTab = "pool" | "workers" | "board" | "graph";
type SwarmMobilePane = "orchestrator" | "deck";

function toSubagentSnapshot(sub: OrchestrationV2Subagent): SwarmSubagentSnapshot {
  return {
    id: String(sub.id),
    title: sub.title,
    prompt: sub.prompt,
    status: sub.status,
    providerInstanceId: String(sub.providerInstanceId),
    model: sub.model,
    executedModel: sub.executedModel,
    childThreadId: sub.childThreadId ? String(sub.childThreadId) : null,
    remoteChild: sub.remoteChild
      ? {
          environmentId: String(sub.remoteChild.environmentId),
          threadId: String(sub.remoteChild.threadId),
          label: sub.remoteChild.label,
          title: sub.remoteChild.title,
        }
      : null,
  };
}

/**
 * Strips the auto-injected `[SWARM CHARTER]` / `[SWARM_POOL_LEDGER]` wrapper when rendering
 * user messages inside the Swarm chat timeline so conversation stays clean & readable.
 */
function extractDisplayUserMessage(rawText: string): {
  text: string;
  hadLedger: boolean;
  phaseNote: string | null;
} {
  const hadLedger = rawText.includes("[SWARM_POOL_LEDGER]");
  let phaseNote: string | null = null;
  const phaseMatch = rawText.match(/\[SWARM PHASE UPDATE\]\n([^\n]+)/);
  if (phaseMatch?.[1]) {
    phaseNote = phaseMatch[1].trim();
  }
  const marker = "[USER MESSAGE]\n";
  const idx = rawText.indexOf(marker);
  if (idx >= 0) {
    let body = rawText.slice(idx + marker.length);
    const footerIdx = body.lastIndexOf("\n\nRemember: Include a brief 2-line Slot Accounting");
    if (footerIdx >= 0) body = body.slice(0, footerIdx);
    return { text: body.trim(), hadLedger, phaseNote };
  }
  return { text: rawText.trim(), hadLedger, phaseNote };
}

function buildSwarmMessageContext(room: SwarmRoom): OrchestrationMessageContext | undefined {
  if (room.attachedContextRefs.length === 0) return undefined;
  const records = [];
  const seen = new Set<string>();
  for (const ref of room.attachedContextRefs) {
    const key = `${ref.environmentId}:${ref.threadId}`;
    if (seen.has(key) || ref.threadId === room.orchestratorThreadId) continue;
    seen.add(key);
    records.push(
      threadContextRecord(
        scopeThreadRef(ref.environmentId as EnvironmentId, ref.threadId as ThreadId),
        ref.title,
      ),
    );
  }
  return records.length > 0 ? { version: 1, records } : undefined;
}

/**
 * Lightweight invisible observer that subscribes to one active swarm's orchestrator thread
 * projection and reports its live `subagents` list up into the cross-swarm ledger map.
 */
const SwarmSubagentObserver = memo(function SwarmSubagentObserver({
  room,
  onReport,
}: {
  room: SwarmRoom;
  onReport: (swarmId: string, subagents: SwarmSubagentSnapshot[], isOrchWorking: boolean) => void;
}) {
  const detail = useEnvironmentThread(
    room.environmentId as EnvironmentId,
    room.orchestratorThreadId as ThreadId,
  );
  const projection = Option.isSome(detail.data) ? detail.data.value : null;

  useEffect(() => {
    if (!projection) {
      onReport(room.id, [], false);
      return;
    }
    const snaps = projection.subagents.map(toSubagentSnapshot);
    const orchWorking = projection.runs.some((r) => ACTIVE_RUN_STATUSES.has(r.status));
    onReport(room.id, snaps, orchWorking);
  }, [room.id, projection, onReport]);

  return null;
});

function phaseBadgeStyle(phase: SwarmPhase): string {
  switch (phase) {
    case "planning":
      return "border-sky-500/40 bg-sky-500/15 text-sky-400";
    case "executing":
      return "border-emerald-500/40 bg-emerald-500/15 text-emerald-400";
    case "verifying":
      return "border-violet-500/40 bg-violet-500/15 text-violet-400";
    case "paused":
      return "border-amber-500/40 bg-amber-500/15 text-amber-400";
    case "done":
      return "border-border bg-muted/60 text-muted-foreground";
  }
}

function laneStatusBadge(status: SwarmLedgerSnapshot["lanes"][number]["status"]): {
  label: string;
  className: string;
} {
  switch (status) {
    case "available":
      return {
        label: "Ready",
        className: "border-emerald-500/35 bg-emerald-500/10 text-emerald-400",
      };
    case "full":
      return {
        label: "Full",
        className: "border-amber-500/35 bg-amber-500/10 text-amber-400",
      };
    case "over_cap":
      return {
        label: "Over cap",
        className: "border-destructive/50 bg-destructive/15 text-destructive",
      };
    case "paused":
      return {
        label: "Paused",
        className: "border-border bg-muted/60 text-muted-foreground",
      };
    case "offline":
      return {
        label: "Offline",
        className: "border-destructive/40 bg-destructive/10 text-destructive",
      };
    case "quota_locked":
      return {
        label: "Quota locked",
        className: "border-destructive/50 bg-destructive/15 text-destructive",
      };
    case "quota_throttled":
      return {
        label: "Throttled · 1",
        className: "border-amber-500/45 bg-amber-500/15 text-amber-400",
      };
  }
}

function MachineHeadroomPill({
  envId,
  label,
}: {
  envId: string;
  label: string;
}) {
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    pressures.get(envId as EnvironmentId),
  );
  const level =
    pressure?.memory === "severe" || pressure?.cpu === "severe" || pressure?.disk === "severe"
      ? "severe"
      : pressure?.memory === "elevated" ||
          pressure?.cpu === "elevated" ||
          pressure?.disk === "elevated"
        ? "elevated"
        : null;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px]",
        level === "severe"
          ? "border-destructive/40 bg-destructive/10 text-destructive"
          : level === "elevated"
            ? "border-amber-500/40 bg-amber-500/10 text-amber-400"
            : "border-border/60 bg-background/60 text-muted-foreground",
      )}
    >
      <MonitorIcon className="size-2.5 opacity-75" />
      {label}
      {level ? ` · ${level}` : ""}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Companion Right Deck (Pool & Slots, Workers, Board, Graph)
// ---------------------------------------------------------------------------

function SwarmCompanionDeck({
  room,
  ledger,
  projection,
  subagents,
  approvalThreads,
  envLabels,
  deckTab,
  onDeckTabChange,
  onOpenThread,
  onStopWorker,
}: {
  room: SwarmRoom;
  ledger: SwarmLedgerSnapshot | null;
  projection: OrchestrationV2ThreadProjection | null;
  subagents: readonly SwarmSubagentSnapshot[];
  approvalThreads: readonly CustomThreadItem[];
  envLabels: Record<string, string>;
  deckTab: SwarmDeckTab;
  onDeckTabChange: (tab: SwarmDeckTab) => void;
  onOpenThread: (envId: string, threadId: string) => void;
  onStopWorker: (envId: string, threadId: string) => void;
}) {
  const updateSwarmRoom = useCustomWorkspaceStore((s) => s.updateSwarmRoom);
  const setSharedSwarmLaneLimit = useCustomWorkspaceStore((s) => s.setSharedSwarmLaneLimit);
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);
  const [boardFilter, setBoardFilter] = useState("");

  const activeSubs = useMemo(
    () => subagents.filter((s) => ACTIVE_SUB_STATUSES.has(s.status)),
    [subagents],
  );
  const finishedSubs = useMemo(
    () => subagents.filter((s) => !ACTIVE_SUB_STATUSES.has(s.status)),
    [subagents],
  );

  const uniqueMachineIds = useMemo(() => {
    const ids = new Set<string>([room.environmentId]);
    for (const l of room.workerLanes) {
      if (l.environmentId) ids.add(l.environmentId);
    }
    if (room.verifierEnabled && room.verifier?.environmentId) {
      ids.add(room.verifier.environmentId);
    }
    return Array.from(ids);
  }, [room]);

  // Build Board timeline items combining Orchestrator messages + Worker briefs/states
  const boardEntries = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "orchestrator" | "worker" | "verifier";
      author: string;
      status: string;
      machine: string;
      body: string;
      threadTarget?: { envId: string; threadId: string };
      accentColor: string;
    }> = [];

    for (const msg of projection?.messages ?? []) {
      if (msg.role !== "assistant" || !msg.text.trim()) continue;
      items.push({
        id: `orch-${String(msg.id)}`,
        kind: "orchestrator",
        author: "Orchestrator",
        status: "posted",
        machine: envLabels[room.environmentId] ?? "local",
        body: msg.text.trim(),
        threadTarget: { envId: room.environmentId, threadId: room.orchestratorThreadId },
        accentColor: "#0ea5e9",
      });
    }

    for (const sub of subagents) {
      const envId = sub.remoteChild?.environmentId ?? room.environmentId;
      const tid = sub.remoteChild?.threadId ?? sub.childThreadId;
      const isVerifier =
        (sub.title ?? "").toLowerCase().includes("verifier") ||
        (room.verifierEnabled &&
          room.verifier &&
          sub.providerInstanceId === room.verifier.providerInstanceId &&
          (sub.model === room.verifier.model || sub.executedModel === room.verifier.model));
      items.push({
        id: `sub-${sub.id}`,
        kind: isVerifier ? "verifier" : "worker",
        author: sub.title || sub.remoteChild?.title || `${sub.providerInstanceId}/${sub.model ?? ""}`,
        status: sub.status,
        machine: envLabels[envId] ?? (envId === room.environmentId ? "local" : envId),
        body: sub.prompt.slice(0, 420) + (sub.prompt.length > 420 ? "…" : ""),
        ...(tid ? { threadTarget: { envId, threadId: tid } } : {}),
        accentColor: isVerifier ? "#8b5cf6" : "#10b981",
      });
    }

    const q = boardFilter.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (i) =>
        i.author.toLowerCase().includes(q) ||
        i.body.toLowerCase().includes(q) ||
        i.machine.toLowerCase().includes(q) ||
        i.status.toLowerCase().includes(q),
    );
  }, [projection?.messages, subagents, envLabels, room, boardFilter]);

  return (
    <div className="flex h-full min-h-0 flex-col bg-card/30">
      {/* Deck Tab Bar */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border/60 px-2.5 py-1.5">
        {(
          [
            { id: "pool", label: "Pool & Slots", icon: SlidersHorizontalIcon },
            { id: "workers", label: `Workers (${subagents.length})`, icon: BotIcon },
            { id: "board", label: "Board", icon: ActivityIcon },
            { id: "graph", label: "Graph", icon: NetworkIcon },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onDeckTabChange(id)}
            className={cn(
              "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors",
              deckTab === id
                ? "bg-sky-500/15 text-sky-400"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <Icon className="size-3" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Deck Body */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {/* TAB 1: POOL & SLOTS */}
        {deckTab === "pool" ? (
          <>
            {/* Per-Swarm Active Cap Card */}
            <div className="rounded-xl border border-border/70 bg-background/70 p-2.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-foreground">
                  Swarm Concurrency Cap
                </span>
                <span
                  className={cn(
                    "font-mono text-[11.5px] font-bold",
                    ledger?.overSwarmCap
                      ? "text-destructive"
                      : (ledger?.swarmActiveCount ?? 0) >= room.maxActiveWorkers
                        ? "text-amber-400"
                        : "text-emerald-400",
                  )}
                >
                  {ledger?.swarmActiveCount ?? 0} / {room.maxActiveWorkers} active
                </span>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full transition-all",
                    ledger?.overSwarmCap
                      ? "bg-destructive"
                      : (ledger?.swarmActiveCount ?? 0) >= room.maxActiveWorkers
                        ? "bg-amber-400"
                        : "bg-sky-400",
                  )}
                  style={{
                    width: `${Math.min(
                      100,
                      Math.round(((ledger?.swarmActiveCount ?? 0) / Math.max(1, room.maxActiveWorkers)) * 100),
                    )}%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px]">
                <div className="flex items-center gap-1">
                  <span className="text-muted-foreground">Live cap:</span>
                  {SWARM_MAX_WORKERS_PRESETS.map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() =>
                        updateSwarmRoom(room.id, (cur) => ({
                          ...cur,
                          maxActiveWorkers: n,
                          updatedAtMs: Date.now(),
                        }))
                      }
                      className={cn(
                        "rounded border px-1.5 py-0.5 text-[10px] font-semibold",
                        room.maxActiveWorkers === n
                          ? "border-sky-500/60 bg-sky-500/15 text-sky-400"
                          : "border-border/60 bg-background text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {n}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      updateSwarmRoom(room.id, (cur) => ({
                        ...cur,
                        maxActiveWorkers: clampSwarmMaxActive(cur.maxActiveWorkers - 1),
                        updatedAtMs: Date.now(),
                      }))
                    }
                    className="rounded border border-border/60 p-0.5 text-muted-foreground hover:bg-accent"
                    title="Decrease cap"
                  >
                    <MinusIcon className="size-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateSwarmRoom(room.id, (cur) => ({
                        ...cur,
                        maxActiveWorkers: clampSwarmMaxActive(cur.maxActiveWorkers + 1),
                        updatedAtMs: Date.now(),
                      }))
                    }
                    className="rounded border border-border/60 p-0.5 text-muted-foreground hover:bg-accent"
                    title="Increase cap"
                  >
                    <PlusIcon className="size-2.5" />
                  </button>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={room.quotaAutoScale}
                    onChange={(e) =>
                      updateSwarmRoom(room.id, (cur) => ({
                        ...cur,
                        quotaAutoScale: e.target.checked,
                        updatedAtMs: Date.now(),
                      }))
                    }
                    className="accent-sky-500"
                  />
                  Quota auto-scale
                </label>
              </div>
            </div>

            {/* Per-Lane Live Meters */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Worker Lanes (Round-Robin)</span>
                <span>Cross-swarm slots</span>
              </div>

              {(ledger?.lanes ?? []).map((entry) => {
                const badge = laneStatusBadge(entry.status);
                const envLabel =
                  envLabels[entry.targetEnvironmentId] ??
                  (entry.targetEnvironmentId === room.environmentId
                    ? "local"
                    : entry.targetEnvironmentId);
                const provEntry = providerEntriesByEnv
                  .get(entry.targetEnvironmentId)
                  ?.get(entry.lane.providerInstanceId);
                const pct =
                  entry.effectiveCap > 0
                    ? Math.min(100, Math.round((entry.totalUsed / entry.effectiveCap) * 100))
                    : 100;

                return (
                  <div
                    key={entry.lane.id}
                    className={cn(
                      "rounded-xl border p-2.5 space-y-1.5 transition-colors",
                      entry.isNextRoundRobin
                        ? "border-sky-500/50 bg-sky-500/[0.06]"
                        : entry.status === "over_cap" || entry.status === "quota_locked"
                          ? "border-destructive/40 bg-destructive/[0.04]"
                          : "border-border/70 bg-background/60",
                    )}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: entry.lane.color }}
                        />
                        {provEntry ? (
                          <ProviderInstanceIcon
                            driverKind={provEntry.driverKind}
                            displayName={provEntry.displayName}
                            accentColor={provEntry.accentColor}
                            acpRegistryAgentId={provEntry.acpRegistryAgentId}
                            acpRegistryIconUrl={provEntry.acpRegistryIconUrl}
                            className="size-3.5 shrink-0"
                          />
                        ) : null}
                        <span className="truncate font-semibold text-foreground">
                          {entry.lane.label}
                        </span>
                        {entry.isNextRoundRobin ? (
                          <span className="shrink-0 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[9.5px] font-bold text-sky-400">
                            NEXT →
                          </span>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <span
                          className={cn(
                            "rounded-full border px-1.5 py-0.5 text-[9.5px] font-medium",
                            badge.className,
                          )}
                        >
                          {badge.label}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateSwarmRoom(room.id, (cur) => ({
                              ...cur,
                              workerLanes: cur.workerLanes.map((l) =>
                                l.id === entry.lane.id ? { ...l, paused: !l.paused } : l,
                              ),
                              updatedAtMs: Date.now(),
                            }))
                          }
                          className="rounded border border-border/60 p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title={entry.lane.paused ? "Resume lane" : "Pause lane"}
                        >
                          {entry.lane.paused ? (
                            <PlayIcon className="size-2.5 text-emerald-400" />
                          ) : (
                            <PauseIcon className="size-2.5 text-amber-400" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                      <span className="font-mono truncate max-w-44">
                        {entry.lane.providerInstanceId}/{entry.lane.model}
                      </span>
                      <span className="rounded bg-muted px-1.5 py-0.5">@{envLabel}</span>
                      {entry.lane.access === "read_only" ? (
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-400">
                          Read-Only
                        </span>
                      ) : null}
                      {entry.lane.limitScope === "machine_provider_model" ? (
                        <span className="rounded bg-sky-500/15 px-1.5 py-0.5 text-sky-400">
                          Sep acct
                        </span>
                      ) : null}
                      {entry.quota ? (
                        <span
                          className={cn(
                            "rounded px-1.5 py-0.5",
                            entry.quota.severity === "locked"
                              ? "bg-destructive/15 text-destructive"
                              : entry.quota.severity === "low" || entry.quota.severity === "overPace"
                                ? "bg-amber-500/15 text-amber-400"
                                : "bg-muted text-muted-foreground",
                          )}
                        >
                          Quota {entry.quota.tightestRemaining}%
                        </span>
                      ) : null}
                    </div>

                    {/* Slot Bar + Live Cap Adjust */}
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            entry.status === "over_cap" || entry.status === "quota_locked"
                              ? "bg-destructive"
                              : entry.remainingSlots === 0
                                ? "bg-amber-400"
                                : "bg-emerald-400",
                          )}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="font-mono text-[10.5px] font-semibold text-foreground">
                        {entry.totalUsed}/{entry.effectiveCap}
                      </span>
                      <div className="flex items-center gap-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextCap = clampLaneCap(entry.configuredCap - 1);
                            updateSwarmRoom(room.id, (cur) => ({
                              ...cur,
                              workerLanes: cur.workerLanes.map((l) =>
                                l.id === entry.lane.id ? { ...l, maxConcurrent: nextCap } : l,
                              ),
                              updatedAtMs: Date.now(),
                            }));
                            if (entry.lane.limitScope === "provider_model") {
                              setSharedSwarmLaneLimit(
                                entry.lane.providerInstanceId,
                                entry.lane.model,
                                nextCap,
                              );
                            }
                          }}
                          className="rounded border border-border/60 p-0.5 text-muted-foreground hover:bg-accent"
                          title="Decrease lane cap"
                        >
                          <MinusIcon className="size-2.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const nextCap = clampLaneCap(entry.configuredCap + 1);
                            updateSwarmRoom(room.id, (cur) => ({
                              ...cur,
                              workerLanes: cur.workerLanes.map((l) =>
                                l.id === entry.lane.id ? { ...l, maxConcurrent: nextCap } : l,
                              ),
                              updatedAtMs: Date.now(),
                            }));
                            if (entry.lane.limitScope === "provider_model") {
                              setSharedSwarmLaneLimit(
                                entry.lane.providerInstanceId,
                                entry.lane.model,
                                nextCap,
                              );
                            }
                          }}
                          className="rounded border border-border/60 p-0.5 text-muted-foreground hover:bg-accent"
                          title="Increase lane cap"
                        >
                          <PlusIcon className="size-2.5" />
                        </button>
                      </div>
                    </div>

                    {entry.otherSwarmsUsed > 0 ? (
                      <div className="text-[10px] text-amber-400/90">
                        Shared slots used by other swarms:{" "}
                        {entry.otherSwarmBreakdown
                          .map((b) => `${b.swarmTitle} (${b.count})`)
                          .join(", ")}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Dedicated Verifier Card */}
            {room.verifierEnabled && room.verifier ? (
              <div className="rounded-xl border border-violet-500/35 bg-violet-500/[0.05] p-2.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-semibold text-violet-300">
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheckIcon className="size-3.5" />
                    Pinned `@verifier`
                  </span>
                  <span className="rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px]">
                    @
                    {envLabels[room.verifier.environmentId || room.environmentId] ??
                      (room.verifier.environmentId ? room.verifier.environmentId : "local")}
                  </span>
                </div>
                <div className="font-mono text-[10.5px] text-muted-foreground">
                  {room.verifier.providerInstanceId} / {room.verifier.model}
                  {room.verifier.effortHint ? ` (${room.verifier.effortHint})` : ""}
                </div>
              </div>
            ) : null}

            {/* Machine Headroom Strip */}
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Connected Machines
              </div>
              <div className="flex flex-wrap gap-1">
                {uniqueMachineIds.map((envId) => (
                  <MachineHeadroomPill
                    key={envId}
                    envId={envId}
                    label={envLabels[envId] ?? (envId === room.environmentId ? "local" : envId)}
                  />
                ))}
              </div>
            </div>
          </>
        ) : null}

        {/* TAB 2: WORKERS ROSTER */}
        {deckTab === "workers" ? (
          <div className="space-y-3">
            {approvalThreads.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-400">
                  Needs You ({approvalThreads.length})
                </div>
                {approvalThreads.map((t) => (
                  <NeedsYouCard
                    key={t.key}
                    thread={t}
                    onOpenChat={(th) => onOpenThread(th.environmentId, th.id)}
                  />
                ))}
              </div>
            ) : null}

            <div className="space-y-1.5">
              <div className="text-[10.5px] font-semibold uppercase tracking-wider text-emerald-400">
                Active Workers ({activeSubs.length})
              </div>
              {activeSubs.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/60 p-3 text-center text-[11px] text-muted-foreground">
                  No workers currently running. Ask the Orchestrator to research or execute!
                </div>
              ) : (
                activeSubs.map((sub) => {
                  const envId = sub.remoteChild?.environmentId ?? room.environmentId;
                  const tid = sub.remoteChild?.threadId ?? sub.childThreadId;
                  const envLabel =
                    envLabels[envId] ?? (envId === room.environmentId ? "local" : envId);
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-emerald-500/35 bg-emerald-500/[0.04] p-2.5 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <Loader2Icon className="size-3 shrink-0 animate-spin text-emerald-400" />
                          <span className="truncate font-semibold text-foreground">
                            {sub.title || sub.remoteChild?.title || "Worker"}
                          </span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1">
                          {tid ? (
                            <>
                              <button
                                type="button"
                                onClick={() => onOpenThread(envId, tid)}
                                className="inline-flex items-center gap-0.5 rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] hover:bg-accent"
                              >
                                Open
                                <ArrowUpRightIcon className="size-2.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onStopWorker(envId, tid)}
                                className="rounded border border-destructive/40 bg-destructive/10 p-0.5 text-destructive hover:bg-destructive/20"
                                title="Interrupt worker"
                              >
                                <SquareIcon className="size-2.5" />
                              </button>
                            </>
                          ) : null}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span className="font-mono">
                          {sub.providerInstanceId}/{sub.executedModel || sub.model || "default"}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5">@{envLabel}</span>
                        <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-emerald-400">
                          {sub.status}
                        </span>
                      </div>
                      <p className="line-clamp-2 text-[10.5px] text-muted-foreground">
                        {sub.prompt}
                      </p>
                    </div>
                  );
                })
              )}
            </div>

            {finishedSubs.length > 0 ? (
              <div className="space-y-1.5">
                <div className="text-[10.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Completed / Wakeable ({finishedSubs.length})
                </div>
                {finishedSubs.map((sub) => {
                  const envId = sub.remoteChild?.environmentId ?? room.environmentId;
                  const tid = sub.remoteChild?.threadId ?? sub.childThreadId;
                  const envLabel =
                    envLabels[envId] ?? (envId === room.environmentId ? "local" : envId);
                  return (
                    <div
                      key={sub.id}
                      className="rounded-xl border border-border/60 bg-background/50 p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-1.5">
                          <CheckCircle2Icon
                            className={cn(
                              "size-3 shrink-0",
                              sub.status === "failed" || sub.status === "cancelled"
                                ? "text-destructive"
                                : "text-muted-foreground",
                            )}
                          />
                          <span className="truncate font-medium text-foreground">
                            {sub.title || sub.remoteChild?.title || "Worker"}
                          </span>
                        </div>
                        {tid ? (
                          <button
                            type="button"
                            onClick={() => onOpenThread(envId, tid)}
                            className="inline-flex shrink-0 items-center gap-0.5 rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] hover:bg-accent"
                          >
                            Open
                            <ArrowUpRightIcon className="size-2.5" />
                          </button>
                        ) : null}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                        <span className="font-mono">
                          {sub.providerInstanceId}/{sub.executedModel || sub.model || "default"}
                        </span>
                        <span className="rounded bg-muted px-1.5 py-0.5">@{envLabel}</span>
                        <span>{sub.status}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* TAB 3: BOARD (Synthesized Feed) */}
        {deckTab === "board" ? (
          <div className="space-y-2.5">
            <input
              type="text"
              value={boardFilter}
              onChange={(e) => setBoardFilter(e.target.value)}
              placeholder="Filter board by worker, machine, or text..."
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-[11px] focus:border-primary focus:outline-none"
            />
            {boardEntries.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/60 p-4 text-center text-[11px] text-muted-foreground">
                Board posts appear here as the Orchestrator briefs workers and synthesizes results.
              </div>
            ) : (
              boardEntries.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-border/70 bg-background/70 p-2.5 space-y-1"
                  style={{ borderLeftWidth: 3, borderLeftColor: item.accentColor }}
                >
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="truncate font-semibold text-foreground">{item.author}</span>
                      <span className="rounded bg-muted px-1.5 py-0.5 text-[9.5px] text-muted-foreground">
                        @{item.machine}
                      </span>
                      <span className="text-[9.5px] text-muted-foreground">{item.status}</span>
                    </div>
                    {item.threadTarget ? (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenThread(item.threadTarget!.envId, item.threadTarget!.threadId)
                        }
                        className="shrink-0 text-muted-foreground hover:text-foreground"
                        title="Open thread"
                      >
                        <ArrowUpRightIcon className="size-3" />
                      </button>
                    ) : null}
                  </div>
                  <p className="whitespace-pre-wrap text-[11px] text-muted-foreground line-clamp-5">
                    {item.body}
                  </p>
                </div>
              ))
            )}
          </div>
        ) : null}

        {/* TAB 4: GRAPH (Hub & Spoke Topology) */}
        {deckTab === "graph" ? (
          <div className="space-y-3">
            {/* Orchestrator Root Node */}
            <div className="rounded-xl border-2 border-sky-500/50 bg-sky-500/[0.08] p-3 text-center">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-700 dark:text-sky-400">
                <CpuIcon className="size-3.5" />
                Orchestrator · {room.orchestrator.providerInstanceId}/{room.orchestrator.model}
              </div>
              <div className="mt-0.5 text-[10.5px] text-muted-foreground">
                @{envLabels[room.environmentId] ?? "local"} · {formatSwarmPhaseLabel(room.phase)} ·{" "}
                {ledger?.swarmActiveCount ?? 0}/{room.maxActiveWorkers} active
              </div>
            </div>

            {/* Connector stem */}
            <div className="flex justify-center">
              <div className="h-4 w-px bg-border" />
            </div>

            {/* Lane Spokes */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {(ledger?.lanes ?? []).map((entry) => {
                const envLabel =
                  envLabels[entry.targetEnvironmentId] ??
                  (entry.targetEnvironmentId === room.environmentId
                    ? "local"
                    : entry.targetEnvironmentId);
                const matchingSubs = subagents.filter(
                  (s) =>
                    s.providerInstanceId === entry.lane.providerInstanceId &&
                    (s.executedModel === entry.lane.model || s.model === entry.lane.model),
                );
                return (
                  <div
                    key={entry.lane.id}
                    className="rounded-xl border border-border/75 bg-background/70 p-2.5 space-y-1.5"
                    style={{ borderTopWidth: 2, borderTopColor: entry.lane.color }}
                  >
                    <div className="flex items-center justify-between text-[11px] font-semibold">
                      <span className="truncate">{entry.lane.label}</span>
                      <span className="font-mono text-[10px] text-muted-foreground">
                        {entry.totalUsed}/{entry.effectiveCap}
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground">
                      @{envLabel} · {entry.lane.access === "read_only" ? "Read-Only" : "RW"}
                    </div>
                    {matchingSubs.length > 0 ? (
                      <div className="space-y-1 pt-1 border-t border-border/50">
                        {matchingSubs.slice(0, 4).map((sub) => {
                          const envId = sub.remoteChild?.environmentId ?? room.environmentId;
                          const tid = sub.remoteChild?.threadId ?? sub.childThreadId;
                          const isRun = ACTIVE_SUB_STATUSES.has(sub.status);
                          return (
                            <button
                              key={sub.id}
                              type="button"
                              disabled={!tid}
                              onClick={() => tid && onOpenThread(envId, tid)}
                              className="flex w-full items-center justify-between gap-1 rounded bg-muted/50 px-1.5 py-0.5 text-left text-[10px] hover:bg-accent disabled:opacity-60"
                            >
                              <span className="flex min-w-0 items-center gap-1">
                                <span
                                  className={cn(
                                    "size-1.5 shrink-0 rounded-full",
                                    isRun ? "animate-pulse bg-emerald-400" : "bg-muted-foreground/50",
                                  )}
                                />
                                <span className="truncate">{sub.title || "Worker"}</span>
                              </span>
                              <span className="shrink-0 text-[9px] text-muted-foreground">
                                {sub.status}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <div className="text-[10px] italic text-muted-foreground/70">Idle lane</div>
                    )}
                  </div>
                );
              })}
            </div>

            {room.verifierEnabled && room.verifier ? (
              <>
                <div className="flex justify-center">
                  <div className="h-4 w-px bg-violet-500/40" />
                </div>
                <div className="rounded-xl border border-violet-500/45 bg-violet-500/[0.06] p-2.5 text-center">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-violet-700 dark:text-violet-300">
                    <ShieldCheckIcon className="size-3.5" />
                    `@verifier` · {room.verifier.providerInstanceId}/{room.verifier.model}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Active Single-Swarm Split View
// ---------------------------------------------------------------------------

function SwarmRoomWorkspace({
  room,
  ledger,
  subagents,
  envLabels,
  allThreads,
  onOpenThread,
}: {
  room: SwarmRoom;
  ledger: SwarmLedgerSnapshot | null;
  subagents: readonly SwarmSubagentSnapshot[];
  envLabels: Record<string, string>;
  allThreads: readonly CustomThreadItem[];
  onOpenThread: (envId: string, threadId: string) => void;
}) {
  const envId = room.environmentId as EnvironmentId;
  const threadId = room.orchestratorThreadId as ThreadId;
  const canOperate = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const detail = useEnvironmentThread(envId, threadId);
  const projection = Option.isSome(detail.data) ? detail.data.value : null;

  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });
  const interruptTurn = useAtomCommand(threadEnvironment.interruptTurn, { reportFailure: false });
  const providersByEnv = useEnvironmentProviders();

  const updateSwarmRoom = useCustomWorkspaceStore((s) => s.updateSwarmRoom);
  const archiveSwarmRoom = useCustomWorkspaceStore((s) => s.archiveSwarmRoom);
  const deleteSwarmRoom = useCustomWorkspaceStore((s) => s.deleteSwarmRoom);
  const openGroupContextPicker = useCustomWorkspaceStore((s) => s.openGroupContextPicker);
  const groups = useCustomWorkspaceStore((s) => s.groups);

  const [composerText, setComposerText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [deckTab, setDeckTab] = useState<SwarmDeckTab>("pool");
  const [mobilePane, setMobilePane] = useState<SwarmMobilePane>("orchestrator");
  const timelineEndRef = useRef<HTMLDivElement | null>(null);
  const openingDispatchedRef = useRef<Set<string>>(new Set());

  const activeGroup = useMemo(
    () => (room.groupId ? groups.find((g) => g.id === room.groupId) ?? null : null),
    [groups, room.groupId],
  );

  const isOrchRunning = useMemo(
    () => Boolean(projection?.runs.some((r) => ACTIVE_RUN_STATUSES.has(r.status))),
    [projection?.runs],
  );

  // Pending approvals across orchestrator + any local/remote worker child
  const approvalThreads = useMemo(() => {
    const childKeys = new Set<string>([room.orchestratorThreadKey]);
    for (const sub of subagents) {
      const e = sub.remoteChild?.environmentId ?? room.environmentId;
      const t = sub.remoteChild?.threadId ?? sub.childThreadId;
      if (t) childKeys.add(`${e}:${t}`);
    }
    return allThreads.filter(
      (t) =>
        t.hasPendingApproval &&
        (childKeys.has(t.key) || t.nativeParentKey === room.orchestratorThreadKey),
    );
  }, [allThreads, room.orchestratorThreadKey, room.environmentId, subagents]);

  const dispatchOrchestratorTurn = useCallback(
    async (
      userMessage: string,
      opts?: { phaseOverride?: SwarmPhase; phaseTransitionNote?: string },
    ) => {
      if (!canOperate) return;
      const trimmed = userMessage.trim();
      if (!trimmed) return;

      const effectiveRoom: SwarmRoom = opts?.phaseOverride
        ? { ...room, phase: opts.phaseOverride }
        : room;

      setSending(true);
      setSendError(null);
      try {
        const isFirstTurn = !effectiveRoom.orchestratorCreated;
        const promptText = buildSwarmTurnPrompt({
          room: effectiveRoom,
          userMessage: trimmed,
          isFirstTurn,
          ledger,
          environmentLabels: envLabels,
          phaseTransitionNote: opts?.phaseTransitionNote,
        });

        const orchProviders = providersByEnv.get(envId) ?? EMPTY_SERVER_PROVIDERS;
        const { selection } = resolveSwarmEndpointModelSelection(
          effectiveRoom.orchestrator,
          orchProviders,
        );
        const context = buildSwarmMessageContext(effectiveRoom);
        const msgId = newMessageId();
        const nowIso = new Date().toISOString();
        const threadTitle = `[Swarm] ${effectiveRoom.title}`;

        const res = await startTurn({
          environmentId: envId,
          input: {
            threadId,
            message: {
              messageId: msgId,
              role: "user",
              text: promptText,
              attachments: [],
              ...(context ? { context } : {}),
            },
            modelSelection: selection,
            titleSeed: threadTitle,
            runtimeMode: "full-access",
            interactionMode: "default",
            ...(isFirstTurn
              ? {
                  bootstrap: {
                    createThread: {
                      projectId: effectiveRoom.projectId as ProjectId,
                      title: threadTitle,
                      modelSelection: selection,
                      runtimeMode: "full-access",
                      interactionMode: "default",
                      branch: null,
                      worktreePath: null,
                      createdAt: nowIso,
                    },
                  },
                }
              : {}),
          },
        });

        if (res._tag === "Failure") {
          if (!isAtomCommandInterrupted(res)) {
            const err = squashAtomCommandFailure(res);
            setSendError(err instanceof Error ? err.message : String(err));
          }
          return;
        }

        updateSwarmRoom(room.id, (cur) => ({
          ...cur,
          orchestratorCreated: true,
          ...(opts?.phaseOverride ? { phase: opts.phaseOverride } : {}),
          pendingOpeningPrompt: undefined,
          rotationCursor: ledger?.nextRotationCursor ?? cur.rotationCursor,
          updatedAtMs: Date.now(),
        }));
        setTimeout(() => timelineEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
      } finally {
        setSending(false);
      }
    },
    [canOperate, room, ledger, envLabels, providersByEnv, envId, startTurn, threadId, updateSwarmRoom],
  );

  // Auto-dispatch optional opening brainstorm prompt from SwarmLaunchModal once
  useEffect(() => {
    if (!room.pendingOpeningPrompt || !canOperate) return;
    if (openingDispatchedRef.current.has(room.id)) return;
    openingDispatchedRef.current.add(room.id);
    void dispatchOrchestratorTurn(room.pendingOpeningPrompt);
  }, [room.id, room.pendingOpeningPrompt, canOperate, dispatchOrchestratorTurn]);

  const handleApproveAndExecute = () => {
    updateSwarmRoom(room.id, (cur) => ({
      ...cur,
      phase: "executing",
      updatedAtMs: Date.now(),
    }));
    void dispatchOrchestratorTurn(
      "Plan approved — switch to EXECUTING phase now. Decompose the agreed plan into non-overlapping worker briefs, dispatch workers round-robin across the available write-authorized lanes while honoring per-swarm and cross-swarm lane caps, and route finished work to @verifier before declaring done.",
      {
        phaseOverride: "executing",
        phaseTransitionNote:
          "USER APPROVED EXECUTION: Phase is now EXECUTING. Implementation workers and worktree edits are unlocked.",
      },
    );
  };

  const handleSendToVerifier = () => {
    updateSwarmRoom(room.id, (cur) => ({
      ...cur,
      phase: "verifying",
      updatedAtMs: Date.now(),
    }));
    void dispatchOrchestratorTurn(
      "Move to VERIFYING phase: dispatch `@verifier` using the pinned verifier target to audit all worker diffs, run real tests/checks, and report pass/fail findings.",
      {
        phaseOverride: "verifying",
        phaseTransitionNote:
          "Phase is now VERIFYING. Route completed work to the dedicated @verifier target.",
      },
    );
  };

  const handleStopOrchestrator = async () => {
    await interruptTurn({ environmentId: envId, input: { threadId } });
  };

  const handleStopWorker = (workerEnvId: string, workerThreadId: string) => {
    void interruptTurn({
      environmentId: workerEnvId as EnvironmentId,
      input: { threadId: workerThreadId as ThreadId },
    });
  };

  const visibleMessages = useMemo(
    () => (projection?.messages ?? []).filter((m) => m.text.trim().length > 0),
    [projection?.messages],
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
      {/* Room Sub-Header */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/60 bg-background/85 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs sm:text-sm font-semibold text-foreground">
            {room.title}
          </h2>
          <span
            className={cn(
              "shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold",
              phaseBadgeStyle(room.phase),
            )}
          >
            {formatSwarmPhaseLabel(room.phase)}
          </span>
          {activeGroup ? (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full border border-border/60 bg-background px-2 py-0.5 text-[10px] text-muted-foreground">
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: activeGroup.color }}
              />
              {activeGroup.name}
            </span>
          ) : null}
          <span className="hidden lg:inline-flex items-center gap-1 rounded-full border border-border/60 bg-muted/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
            <GitBranchIcon className="size-2.5" />
            {room.projectName}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {room.phase === "planning" ? (
            <button
              type="button"
              disabled={sending || !canOperate}
              onClick={handleApproveAndExecute}
              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              title="Unlock Executing phase and let Orchestrator fan out implementation workers"
            >
              <RocketIcon className="size-3" />
              Approve & Execute
            </button>
          ) : room.phase === "executing" ? (
            <>
              {room.verifierEnabled ? (
                <button
                  type="button"
                  disabled={sending || !canOperate}
                  onClick={handleSendToVerifier}
                  className="inline-flex items-center gap-1 rounded-md border border-violet-500/45 bg-violet-500/15 px-2 py-1 text-[11px] font-medium text-violet-700 dark:text-violet-300 hover:bg-violet-500/25"
                >
                  <ShieldCheckIcon className="size-3" />
                  Verify Now
                </button>
              ) : null}
              <button
                type="button"
                onClick={() =>
                  updateSwarmRoom(room.id, (cur) => ({
                    ...cur,
                    phase: "planning",
                    updatedAtMs: Date.now(),
                  }))
                }
                className="rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Back to Plan
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() =>
                updateSwarmRoom(room.id, (cur) => ({
                  ...cur,
                  phase: cur.phase === "paused" ? "executing" : "planning",
                  updatedAtMs: Date.now(),
                }))
              }
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
            >
              <PlayIcon className="size-3 text-emerald-400" />
              {room.phase === "paused" ? "Resume" : "Re-open Plan"}
            </button>
          )}

          {room.phase !== "paused" && room.phase !== "done" ? (
            <button
              type="button"
              onClick={() =>
                updateSwarmRoom(room.id, (cur) => ({
                  ...cur,
                  phase: "paused",
                  updatedAtMs: Date.now(),
                }))
              }
              className="rounded-md border border-border bg-background p-1 text-amber-400 hover:bg-accent"
              title="Pause swarm"
            >
              <PauseIcon className="size-3.5" />
            </button>
          ) : null}

          {isOrchRunning ? (
            <button
              type="button"
              onClick={() => void handleStopOrchestrator()}
              className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/20"
              title="Interrupt Orchestrator turn"
            >
              <SquareIcon className="size-3" />
              Stop
            </button>
          ) : null}

          {room.orchestratorCreated ? (
            <button
              type="button"
              onClick={() => onOpenThread(room.environmentId, room.orchestratorThreadId)}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Open Orchestrator's native T3 thread"
            >
              Thread
              <ArrowUpRightIcon className="size-3" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => archiveSwarmRoom(room.id, !room.archived)}
            className="rounded-md border border-border/70 bg-background p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title={room.archived ? "Unarchive swarm" : "Archive swarm"}
          >
            <ArchiveIcon className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={() => deleteSwarmRoom(room.id)}
            className="rounded-md border border-border/70 bg-background p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
            title="Remove swarm view (backing threads remain in T3)"
          >
            <Trash2Icon className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile Pane Toggle (< md) */}
      <div className="flex shrink-0 items-center gap-1 border-b border-border/60 bg-muted/20 px-3 py-1.5 md:hidden">
        <button
          type="button"
          onClick={() => setMobilePane("orchestrator")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium",
            mobilePane === "orchestrator"
              ? "bg-background text-foreground shadow-xs border border-border/70"
              : "text-muted-foreground",
          )}
        >
          <MessageSquareIcon className="size-3.5" />
          Orchestrator
          {isOrchRunning ? <Loader2Icon className="size-3 animate-spin text-sky-400" /> : null}
        </button>
        <button
          type="button"
          onClick={() => setMobilePane("deck")}
          className={cn(
            "flex-1 inline-flex items-center justify-center gap-1.5 rounded-md py-1 text-xs font-medium",
            mobilePane === "deck"
              ? "bg-background text-foreground shadow-xs border border-border/70"
              : "text-muted-foreground",
          )}
        >
          <SlidersHorizontalIcon className="size-3.5" />
          Deck ({ledger?.swarmActiveCount ?? 0}/{room.maxActiveWorkers})
          {approvalThreads.length > 0 ? (
            <span className="rounded-full bg-amber-500/20 px-1.5 text-[10px] font-bold text-amber-400">
              {approvalThreads.length}
            </span>
          ) : null}
        </button>
      </div>

      {/* Main Split: Left Orchestrator Chat | Right Companion Deck */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT: Orchestrator Chat */}
        <div
          className={cn(
            "flex min-h-0 flex-1 flex-col overflow-hidden md:border-r md:border-border/60",
            mobilePane === "deck" ? "hidden md:flex" : "flex",
          )}
        >
          {/* Pending Approvals Banner */}
          {approvalThreads.length > 0 ? (
            <div className="shrink-0 space-y-1.5 border-b border-amber-500/30 bg-amber-500/[0.06] px-3 py-2">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                <AlertCircleIcon className="size-3.5" />
                {approvalThreads.length} swarm {approvalThreads.length === 1 ? "thread" : "threads"}{" "}
                awaiting approval
              </div>
              {approvalThreads.slice(0, 2).map((t) => (
                <NeedsYouCard
                  key={t.key}
                  thread={t}
                  onOpenChat={(th) => onOpenThread(th.environmentId, th.id)}
                />
              ))}
            </div>
          ) : null}

          {/* Messages Stream */}
          <div className="min-h-0 flex-1 overflow-y-auto px-3 sm:px-5 py-4 space-y-4">
            {visibleMessages.length === 0 ? (
              <div className="mx-auto max-w-lg rounded-2xl border border-dashed border-sky-500/35 bg-sky-500/[0.04] p-5 text-center space-y-2">
                <div className="inline-flex items-center gap-1.5 rounded-full border border-sky-500/35 bg-sky-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-sky-400">
                  <WorkflowIcon className="size-3" />
                  Planning Mode Active
                </div>
                <h3 className="text-sm font-semibold text-foreground">
                  Brainstorm & architect with your Orchestrator
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Chat normally to lock down scope and design. Your Orchestrator stays delegate-only
                  and can dispatch <strong>read-only research workers</strong> round-robin across
                  your {room.workerLanes.filter((l) => l.enabled).length} enabled lanes right now.
                  Hit <strong>Approve & Execute</strong> whenever you’re ready to fan out
                  implementation workers.
                </p>
              </div>
            ) : (
              visibleMessages.map((msg) => {
                const isUser = msg.role === "user";
                if (isUser) {
                  const parsed = extractDisplayUserMessage(msg.text);
                  return (
                    <div key={String(msg.id)} className="flex justify-end">
                      <div className="max-w-[88%] rounded-2xl border border-sky-500/30 bg-sky-500/10 px-3.5 py-2.5 text-xs text-foreground space-y-1">
                        {parsed.phaseNote ? (
                          <div className="rounded bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                            {parsed.phaseNote}
                          </div>
                        ) : null}
                        <p className="whitespace-pre-wrap leading-relaxed">{parsed.text}</p>
                        {parsed.hadLedger ? (
                          <div className="text-[9.5px] text-muted-foreground/80">
                            Synced cross-swarm ledger injected
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={String(msg.id)}
                    className="rounded-2xl border border-border/70 bg-card/70 px-4 py-3 space-y-2"
                  >
                    <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 font-semibold text-sky-400">
                        <CpuIcon className="size-3" />
                        Orchestrator ({room.orchestrator.providerInstanceId}/{room.orchestrator.model})
                      </span>
                    </div>
                    <div className="prose prose-sm dark:prose-invert max-w-none text-xs">
                      <ChatMarkdown text={msg.text} cwd={room.projectCwd ?? undefined} />
                    </div>
                  </div>
                );
              })
            )}

            {isOrchRunning ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-sky-500/35 bg-sky-500/10 px-3 py-1 text-[11px] font-medium text-sky-400">
                <Loader2Icon className="size-3 animate-spin" />
                Orchestrator thinking / dispatching…
              </div>
            ) : null}

            {sendError ? (
              <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                {sendError}
              </div>
            ) : null}
            <div ref={timelineEndRef} />
          </div>

          {/* Orchestrator Composer */}
          <div className="shrink-0 border-t border-border/60 bg-background/85 px-3 py-2.5 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span className="font-medium text-foreground">
                  {room.phase === "planning"
                    ? "Planning (read-only research workers allowed)"
                    : room.phase === "executing"
                      ? "Executing (RW lanes + worktrees unlocked)"
                      : formatSwarmPhaseLabel(room.phase)}
                </span>
                {ledger?.recommendedLaneId ? (
                  <span className="hidden sm:inline rounded-full border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-400">
                    Next RR:{" "}
                    {room.workerLanes.find((l) => l.id === ledger.recommendedLaneId)?.label}
                  </span>
                ) : (
                  <span className="hidden sm:inline rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-400">
                    All lanes full / paused
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openGroupContextPicker(room.groupId)}
                  className="rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] hover:bg-accent hover:text-foreground"
                  title="Attach Group Context (Alt+G)"
                >
                  Group Ctx
                </button>
                <button
                  type="button"
                  disabled={sending || !canOperate}
                  onClick={() =>
                    void dispatchOrchestratorTurn(
                      "Sync check: here is the updated live cross-swarm pool ledger. Adjust any pending dispatches according to the current free slots and report current worker status.",
                    )
                  }
                  className="inline-flex items-center gap-1 rounded border border-border/60 bg-background px-1.5 py-0.5 text-[10px] hover:bg-accent hover:text-foreground disabled:opacity-50"
                  title="Send a fresh live cross-swarm slot ledger update to the Orchestrator"
                >
                  <RefreshCwIcon className="size-2.5" />
                  Sync Ledger
                </button>
              </div>
            </div>

            <div className="flex items-end gap-2">
              <textarea
                rows={2}
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    if (!sending && composerText.trim()) {
                      const text = composerText;
                      setComposerText("");
                      void dispatchOrchestratorTurn(text);
                    }
                  }
                }}
                placeholder={
                  room.phase === "planning"
                    ? "Brainstorm architecture, ask for read-only research workers, or refine the plan…"
                    : "Steer the swarm, reprioritize tasks, or ask for status…"
                }
                className="min-h-[44px] max-h-36 flex-1 resize-y rounded-xl border border-border bg-background px-3 py-2 text-xs leading-relaxed focus:border-primary focus:outline-none"
              />
              <button
                type="button"
                disabled={sending || !canOperate || !composerText.trim()}
                onClick={() => {
                  const text = composerText;
                  setComposerText("");
                  void dispatchOrchestratorTurn(text);
                }}
                className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl bg-sky-600 px-3.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
              >
                {sending ? (
                  <Loader2Icon className="size-3.5 animate-spin" />
                ) : (
                  <SendIcon className="size-3.5" />
                )}
                Send
              </button>
            </div>
          </div>
        </div>

        {/* RIGHT: Companion Swarm Deck */}
        <div
          className={cn(
            "min-h-0 w-full md:w-[360px] lg:w-[410px] shrink-0 overflow-hidden",
            mobilePane === "orchestrator" ? "hidden md:block" : "block",
          )}
        >
          <SwarmCompanionDeck
            room={room}
            ledger={ledger}
            projection={projection}
            subagents={subagents}
            approvalThreads={approvalThreads}
            envLabels={envLabels}
            deckTab={deckTab}
            onDeckTabChange={setDeckTab}
            onOpenThread={onOpenThread}
            onStopWorker={handleStopWorker}
          />
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main CustomSwarmView Surface (Top Switcher Strip + Overview Grid + Split View)
// ---------------------------------------------------------------------------

export function CustomSwarmView({ swarmId }: { swarmId: string | null }) {
  const router = useRouter();
  const swarms = useCustomWorkspaceStore((s) => s.swarms);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const sharedLaneLimits = useCustomWorkspaceStore((s) => s.sharedSwarmLaneLimits);
  const openSwarm = useCustomWorkspaceStore((s) => s.openSwarm);
  const openSwarmOverview = useCustomWorkspaceStore((s) => s.openSwarmOverview);
  const openSwarmLaunchModal = useCustomWorkspaceStore((s) => s.openSwarmLaunchModal);
  const archiveSwarmRoom = useCustomWorkspaceStore((s) => s.archiveSwarmRoom);
  const updateSwarmRoom = useCustomWorkspaceStore((s) => s.updateSwarmRoom);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);

  const { environments, allThreads } = useCustomThreadsData();
  const connectedEnvIdsList = useConnectedEnvironmentIds();
  const connectedEnvIds = useMemo(
    () => new Set(connectedEnvIdsList.map((id) => String(id))),
    [connectedEnvIdsList],
  );
  const { providers: quotaProviders } = useSubscriptionQuotas({ autoRefreshWhenStale: true });

  const [subagentsBySwarmId, setSubagentsBySwarmId] = useState<
    Record<string, SwarmSubagentSnapshot[]>
  >({});
  const [orchWorkingBySwarmId, setOrchWorkingBySwarmId] = useState<Record<string, boolean>>({});
  const [fleetPoolOpen, setFleetPoolOpen] = useState(false);

  const handleReportSubagents = useCallback(
    (id: string, subs: SwarmSubagentSnapshot[], isOrchWorking: boolean) => {
      setSubagentsBySwarmId((prev) => {
        const existing = prev[id];
        if (
          existing &&
          existing.length === subs.length &&
          existing.every(
            (e, i) =>
              e.id === subs[i]?.id &&
              e.status === subs[i]?.status &&
              e.providerInstanceId === subs[i]?.providerInstanceId &&
              e.model === subs[i]?.model,
          )
        ) {
          return prev;
        }
        return { ...prev, [id]: subs };
      });
      setOrchWorkingBySwarmId((prev) =>
        prev[id] === isOrchWorking ? prev : { ...prev, [id]: isOrchWorking },
      );
    },
    [],
  );

  const envLabels = useMemo(() => {
    const map: Record<string, string> = {};
    for (const env of environments) map[env.id] = env.label;
    return map;
  }, [environments]);

  const quotaByDriver = useMemo(() => {
    const map: Record<string, SwarmQuotaInfo> = {};
    for (const qp of quotaProviders) {
      if (qp.id.startsWith("pool:")) {
        const driver = qp.id.slice("pool:".length);
        map[driver] = {
          severity: qp.severity,
          tightestRemaining: qp.tightestRemaining,
          resetLabel: qp.tightestResetLabel,
        };
      }
    }
    return map;
  }, [quotaProviders]);

  const visibleSwarms = useMemo(() => swarms.filter((s) => !s.archived), [swarms]);

  const activeRoom = useMemo(() => {
    if (swarmId === null) return null;
    return swarms.find((s) => s.id === swarmId) ?? null;
  }, [swarms, swarmId]);

  const ledgersBySwarmId = useMemo(() => {
    const map: Record<string, SwarmLedgerSnapshot> = {};
    for (const s of visibleSwarms) {
      const l = computeCrossSwarmLedger({
        swarms: visibleSwarms,
        targetSwarmId: s.id,
        allThreads,
        subagentsBySwarmId,
        sharedLaneLimits,
        connectedEnvIds,
        quotaByDriver,
      });
      if (l) map[s.id] = l;
    }
    return map;
  }, [visibleSwarms, allThreads, subagentsBySwarmId, sharedLaneLimits, connectedEnvIds, quotaByDriver]);

  const fleetPoolSummary = useMemo(
    () =>
      computeFleetSwarmPoolSummary({
        swarms: visibleSwarms,
        allThreads,
        subagentsBySwarmId,
        sharedLaneLimits,
        quotaByDriver,
      }),
    [visibleSwarms, allThreads, subagentsBySwarmId, sharedLaneLimits, quotaByDriver],
  );

  const totalFleetActiveWorkers = useMemo(
    () =>
      Object.values(ledgersBySwarmId).reduce((sum, l) => sum + l.swarmActiveCount, 0),
    [ledgersBySwarmId],
  );

  const openThreadNative = useCallback(
    (envId: string, tid: string) => {
      closeSurface();
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: envId, threadId: tid },
      });
    },
    [closeSurface, router],
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Mount live subagent observers for every active swarm */}
      {visibleSwarms.map((s) => (
        <SwarmSubagentObserver key={s.id} room={s} onReport={handleReportSubagents} />
      ))}

      {/* TOP MULTI-SWARM SWITCHER STRIP */}
      <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-sidebar/70 pl-10 sm:pl-3 pr-3 py-1.5">
        <div
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {/* All Swarms Overview Pill */}
          <button
            type="button"
            onClick={openSwarmOverview}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors",
              activeRoom === null
                ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                : "border-border/60 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title="All Swarms Overview"
          >
            <LayoutGridIcon className="size-3" />
            All Swarms ({visibleSwarms.length})
          </button>

          <span className="h-4 w-px shrink-0 bg-border/60" />

          {/* Individual Swarm Switcher Pills */}
          {visibleSwarms.map((s) => {
            const l = ledgersBySwarmId[s.id];
            const activeCount = l?.swarmActiveCount ?? 0;
            const isSelected = activeRoom?.id === s.id;
            const isOrchWorking = Boolean(orchWorkingBySwarmId[s.id]);
            const pendingCount = allThreads.filter(
              (t) =>
                t.hasPendingApproval &&
                (t.key === s.orchestratorThreadKey ||
                  t.nativeParentKey === s.orchestratorThreadKey),
            ).length;

            return (
              <button
                key={s.id}
                type="button"
                onClick={() => openSwarm(s.id)}
                className={cn(
                  "inline-flex max-w-52 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors",
                  isSelected
                    ? "border-sky-500/55 bg-sky-500/15 text-foreground"
                    : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    pendingCount > 0
                      ? "bg-amber-400"
                      : activeCount > 0 || isOrchWorking
                        ? "animate-pulse bg-emerald-400"
                        : s.phase === "planning"
                          ? "bg-sky-400"
                          : "bg-muted-foreground/50",
                  )}
                />
                <span className="truncate">{s.title}</span>
                <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                  {activeCount}/{s.maxActiveWorkers}
                </span>
                {pendingCount > 0 ? (
                  <span className="shrink-0 rounded-full bg-amber-500/20 px-1 text-[9.5px] font-bold text-amber-400">
                    !{pendingCount}
                  </span>
                ) : null}
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => openSwarmLaunchModal({ groupId: activeRoom?.groupId ?? null })}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500"
          >
            <PlusIcon className="size-3" />
            New Swarm
          </button>
        </div>

        {/* Right: Cross-Swarm Fleet Pool Popover Trigger */}
        <div className="relative shrink-0">
          <button
            type="button"
            onClick={() => setFleetPoolOpen((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
              fleetPoolOpen
                ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                : "border-border/70 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title="Shared cross-swarm lane utilization across all active swarms"
          >
            <WorkflowIcon className="size-3 text-sky-400" />
            <span className="hidden sm:inline">Fleet Pool:</span>
            <span className="font-mono font-semibold text-foreground">
              {totalFleetActiveWorkers}
            </span>
          </button>

          {fleetPoolOpen ? (
            <div className="absolute right-0 top-full mt-1.5 z-50 w-80 max-w-[90vw] rounded-xl border border-border bg-popover p-3 text-xs shadow-2xl space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-foreground">Cross-Swarm Lane Pool</span>
                <span className="text-[10.5px] text-muted-foreground">
                  {totalFleetActiveWorkers} active across {visibleSwarms.length} swarms
                </span>
              </div>
              {fleetPoolSummary.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No active swarm lanes yet.</p>
              ) : (
                <div className="space-y-1.5 max-h-64 overflow-y-auto">
                  {fleetPoolSummary.map((item) => (
                    <div
                      key={item.accountingKey}
                      className="rounded-lg border border-border/60 bg-muted/20 p-2 space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span className="truncate font-mono text-foreground">
                          {item.providerInstanceId}/{item.model}
                        </span>
                        <span
                          className={cn(
                            "shrink-0 font-mono font-semibold",
                            item.totalUsed > item.cap
                              ? "text-destructive"
                              : item.totalUsed === item.cap
                                ? "text-amber-400"
                                : "text-emerald-400",
                          )}
                        >
                          {item.totalUsed}/{item.cap}
                        </span>
                      </div>
                      {item.bySwarm.length > 0 ? (
                        <div className="text-[10px] text-muted-foreground">
                          {item.bySwarm.map((b) => `${b.swarmTitle}: ${b.count}`).join(" · ")}
                        </div>
                      ) : (
                        <div className="text-[10px] text-muted-foreground/70">Idle</div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {/* BODY: Single Swarm Split View OR All Swarms Overview Grid */}
      {activeRoom ? (
        <SwarmRoomWorkspace
          key={activeRoom.id}
          room={activeRoom}
          ledger={ledgersBySwarmId[activeRoom.id] ?? null}
          subagents={subagentsBySwarmId[activeRoom.id] ?? []}
          envLabels={envLabels}
          allThreads={allThreads}
          onOpenThread={openThreadNative}
        />
      ) : visibleSwarms.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-4 rounded-2xl border border-border/70 bg-card/60 p-6 shadow-sm">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-sky-500/15 text-sky-400">
              <WorkflowIcon className="size-6" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-foreground">
                Multi-Provider Agent Swarms
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Start in conversational <strong>Planning</strong> mode with a delegate-only
                Orchestrator, rotate read-only research & implementation workers across local and
                remote ACP/provider lanes with cross-swarm concurrency caps, and verify with a
                pinned <strong>@verifier</strong>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openSwarmLaunchModal()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-500"
            >
              <PlusIcon className="size-4" />
              Launch Your First Swarm
            </button>
          </div>
        </div>
      ) : (
        /* ALL SWARMS OVERVIEW GRID */
        <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
          {/* Shared Fleet Lane Capacity Strip */}
          {fleetPoolSummary.length > 0 ? (
            <div className="rounded-2xl border border-border/70 bg-card/50 p-3.5 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-foreground">
                  Shared Cross-Swarm Lane Capacity
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {totalFleetActiveWorkers} active workers across {visibleSwarms.length} swarms
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                {fleetPoolSummary.map((item) => (
                  <div
                    key={item.accountingKey}
                    className="inline-flex items-center gap-2 rounded-lg border border-border/70 bg-background/80 px-2.5 py-1 text-[11px]"
                  >
                    <span className="font-mono text-foreground">
                      {item.providerInstanceId}/{item.model}
                    </span>
                    <span
                      className={cn(
                        "rounded px-1.5 py-0.5 font-mono text-[10px] font-bold",
                        item.totalUsed > item.cap
                          ? "bg-destructive/15 text-destructive"
                          : item.totalUsed === item.cap
                            ? "bg-amber-500/15 text-amber-400"
                            : "bg-emerald-500/15 text-emerald-400",
                      )}
                    >
                      {item.totalUsed}/{item.cap}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Swarm Cards Grid */}
          <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
            {visibleSwarms.map((s) => {
              const l = ledgersBySwarmId[s.id];
              const grp = s.groupId ? groups.find((g) => g.id === s.groupId) : null;
              const pendingCount = allThreads.filter(
                (t) =>
                  t.hasPendingApproval &&
                  (t.key === s.orchestratorThreadKey ||
                    t.nativeParentKey === s.orchestratorThreadKey),
              ).length;

              return (
                <div
                  key={s.id}
                  onClick={() => openSwarm(s.id)}
                  className="group cursor-pointer rounded-2xl border border-border/75 bg-card/60 p-4 space-y-3 transition-all hover:border-sky-500/50 hover:bg-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-[10px] font-semibold",
                            phaseBadgeStyle(s.phase),
                          )}
                        >
                          {formatSwarmPhaseLabel(s.phase)}
                        </span>
                        {pendingCount > 0 ? (
                          <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-400">
                            {pendingCount} approval
                          </span>
                        ) : null}
                      </div>
                      <h3 className="truncate text-sm font-semibold text-foreground">{s.title}</h3>
                      <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-muted-foreground">
                        <span>@{envLabels[s.environmentId] ?? "local"}</span>
                        <span>·</span>
                        <span>{s.projectName}</span>
                        {grp ? (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1">
                              <span
                                className="size-1.5 rounded-full"
                                style={{ backgroundColor: grp.color }}
                              />
                              {grp.name}
                            </span>
                          </>
                        ) : null}
                      </div>
                    </div>

                    <div className="text-right font-mono text-xs font-bold text-sky-400">
                      {l?.swarmActiveCount ?? 0}/{s.maxActiveWorkers}
                    </div>
                  </div>

                  {/* Mini per-lane pills */}
                  <div className="flex flex-wrap gap-1">
                    {(l?.lanes ?? []).map((entry) => (
                      <span
                        key={entry.lane.id}
                        className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-[10px]"
                      >
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: entry.lane.color }}
                        />
                        <span className="max-w-24 truncate">{entry.lane.label}</span>
                        <span className="font-mono text-muted-foreground">
                          {entry.totalUsed}/{entry.effectiveCap}
                        </span>
                      </span>
                    ))}
                  </div>

                  <div
                    className="flex items-center justify-between border-t border-border/50 pt-2.5 text-[11px]"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="truncate font-mono text-[10px] text-muted-foreground">
                      Orch: {s.orchestrator.providerInstanceId}/{s.orchestrator.model}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          updateSwarmRoom(s.id, (cur) => ({
                            ...cur,
                            phase: cur.phase === "paused" ? "executing" : "paused",
                            updatedAtMs: Date.now(),
                          }))
                        }
                        className="rounded border border-border/60 bg-background px-2 py-0.5 text-[10.5px] hover:bg-accent"
                      >
                        {s.phase === "paused" ? "Resume" : "Pause"}
                      </button>
                      <button
                        type="button"
                        onClick={() => archiveSwarmRoom(s.id, true)}
                        className="rounded border border-border/60 bg-background p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Archive swarm"
                      >
                        <ArchiveIcon className="size-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
