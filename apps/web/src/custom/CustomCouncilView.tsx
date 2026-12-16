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
  type OrchestrationV2ThreadProjection,
  type ProjectId,
  type ThreadId,
} from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { useRouter } from "@tanstack/react-router";
import * as Option from "effect/Option";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowUpRightIcon,
  BotIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  CrownIcon,
  FastForwardIcon,
  LayersIcon,
  LayoutGridIcon,
  ListIcon,
  Loader2Icon,
  PauseIcon,
  PlayIcon,
  PlusIcon,
  SendIcon,
  SparklesIcon,
  SquareIcon,
  Trash2Icon,
  UsersIcon,
} from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import ChatMarkdown from "../components/ChatMarkdown";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { cn, newMessageId, randomUUID } from "../lib/utils";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import {
  environmentThreadDetails,
  threadEnvironment,
  useEnvironmentThread,
} from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import {
  buildChairmanPrompt,
  buildCritiquePrompt,
  buildDirectPrompt,
  buildOpeningPrompt,
  computeNextCouncilPhase,
  formatCouncilPhaseLabel,
  getAdvisorSeats,
  getChairmanSeat,
  parseConvergenceSignal,
  parseMentions,
  resolveSeatModelSelection,
  seatsRequiredForPhase,
  type CouncilActivePhase,
  type CouncilConvergence,
  type CouncilCycle,
  type CouncilRoom,
  type CouncilSeatBinding,
} from "./councilEngine";
import { NeedsYouCard } from "./NeedsYouCard";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const ACTIVE_RUN_STATUSES = new Set(["preparing", "queued", "starting", "running"]);
const TERMINAL_RUN_STATUSES = new Set(["completed", "interrupted", "failed", "cancelled"]);

function buildCouncilContext(
  room: CouncilRoom,
  excludeThreadId: string,
  includeSiblingThreads: boolean,
): OrchestrationMessageContext | undefined {
  const records = [];
  const seen = new Set<string>();
  for (const ref of room.attachedContextRefs) {
    const key = `${ref.environmentId}:${ref.threadId}`;
    if (seen.has(key) || ref.threadId === excludeThreadId) continue;
    seen.add(key);
    records.push(
      threadContextRecord(
        scopeThreadRef(ref.environmentId as EnvironmentId, ref.threadId as ThreadId),
        ref.title,
      ),
    );
  }
  if (includeSiblingThreads) {
    for (const seat of room.seats) {
      if (!seat.created || seat.threadId === excludeThreadId) continue;
      const key = `${room.environmentId}:${seat.threadId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      records.push(
        threadContextRecord(
          scopeThreadRef(room.environmentId as EnvironmentId, seat.threadId as ThreadId),
          `${room.title} — ${seat.name} (${seat.role === "chairman" ? "Chairman" : "Advisor"})`,
        ),
      );
    }
  }
  return records.length > 0 ? { version: 1, records } : undefined;
}

function extractRunAssistantSnapshot(
  projection: OrchestrationV2ThreadProjection | null,
  dispatchedMsgId: string | undefined,
  baselineAssistantCount: number,
): {
  runStatus: string | null;
  isRunning: boolean;
  isComplete: boolean;
  text: string;
  messageId: string | null;
  subagents: OrchestrationV2ThreadProjection["subagents"];
} {
  if (!projection) {
    return {
      runStatus: null,
      isRunning: false,
      isComplete: false,
      text: "",
      messageId: null,
      subagents: [],
    };
  }

  const matchedRun = dispatchedMsgId
    ? projection.runs.find((r) => String(r.userMessageId) === dispatchedMsgId) ?? null
    : null;

  const assistantMsgs = projection.messages.filter(
    (m) => m.role === "assistant" && m.text.trim().length > 0,
  );

  if (matchedRun) {
    const runMsgs = assistantMsgs.filter((m) => m.runId === matchedRun.id);
    const joined = runMsgs.map((m) => m.text.trim()).join("\n\n");
    const runSubagents = projection.subagents.filter((s) => s.runId === matchedRun.id);
    const hasRunningSubagent = runSubagents.some(
      (s) => s.status === "pending" || s.status === "running",
    );
    const isRunning = ACTIVE_RUN_STATUSES.has(matchedRun.status) || hasRunningSubagent;
    const isComplete = TERMINAL_RUN_STATUSES.has(matchedRun.status) && !hasRunningSubagent;
    const fallbackText =
      joined ||
      (isComplete && assistantMsgs.length > baselineAssistantCount
        ? assistantMsgs
            .slice(baselineAssistantCount)
            .map((m) => m.text.trim())
            .join("\n\n")
        : "");
    const lastMsg = runMsgs[runMsgs.length - 1] ?? assistantMsgs[assistantMsgs.length - 1] ?? null;
    return {
      runStatus: matchedRun.status,
      isRunning,
      isComplete,
      text: fallbackText,
      messageId: lastMsg ? String(lastMsg.id) : null,
      subagents: runSubagents,
    };
  }

  // Fallback before run projection matches by userMessageId
  const anyActiveRun = projection.runs.some((r) => ACTIVE_RUN_STATUSES.has(r.status));
  const newMsgs =
    assistantMsgs.length > baselineAssistantCount
      ? assistantMsgs.slice(baselineAssistantCount)
      : [];
  const lastMsg = newMsgs[newMsgs.length - 1] ?? null;
  return {
    runStatus: anyActiveRun ? "running" : null,
    isRunning: anyActiveRun,
    isComplete: !anyActiveRun && newMsgs.length > 0,
    text: newMsgs.map((m) => m.text.trim()).join("\n\n"),
    messageId: lastMsg ? String(lastMsg.id) : null,
    subagents: [],
  };
}

// ---------------------------------------------------------------------------
// Headless Background Orchestrator (mounted inside CustomOuterShell)
// Keeps autonomous council deliberation advancing even when viewing other surfaces.
// ---------------------------------------------------------------------------

function SeatPhaseMonitor({
  room,
  cycle,
  phase,
  seat,
}: {
  room: CouncilRoom;
  cycle: CouncilCycle;
  phase: CouncilActivePhase;
  seat: CouncilSeatBinding;
}) {
  const envId = room.environmentId as EnvironmentId;
  const threadId = seat.threadId as ThreadId;
  const detail = useEnvironmentThread(envId, threadId);
  const projection = Option.isSome(detail.data) ? detail.data.value : null;

  const updateCouncilRoom = useCustomWorkspaceStore((s) => s.updateCouncilRoom);

  const dispatchedMsgId = cycle.dispatchedMessageIdByPhase?.[phase]?.[seat.seatId];
  const baselineCount = cycle.baselineAssistantCountByPhase[phase]?.[seat.seatId] ?? 0;
  const alreadyRecorded = Boolean(cycle.completedResponses[seat.seatId]?.[phase]);
  const isDispatched = (cycle.dispatchedByPhase[phase] ?? []).includes(seat.seatId);

  const snapshot = useMemo(
    () => extractRunAssistantSnapshot(projection, dispatchedMsgId, baselineCount),
    [projection, dispatchedMsgId, baselineCount],
  );

  useEffect(() => {
    if (!isDispatched || alreadyRecorded) return;
    if (!snapshot.isComplete) return;
    const finalText =
      snapshot.text.trim() ||
      (snapshot.runStatus && snapshot.runStatus !== "completed"
        ? `_(Seat ended with status: ${snapshot.runStatus})_`
        : "");
    if (!finalText) return;

    const convergence: CouncilConvergence | null =
      phase === "critique_1" || phase === "critique_2"
        ? parseConvergenceSignal(finalText)
        : null;

    updateCouncilRoom(room.id, (cur) => {
      const nextCycles = cur.cycles.map((c) => {
        if (c.id !== cycle.id) return c;
        if (c.phase !== phase) return c;
        if (c.completedResponses[seat.seatId]?.[phase]) return c;

        const nextSeatResponses = {
          ...(c.completedResponses[seat.seatId] ?? {}),
          [phase]: {
            messageId: snapshot.messageId ?? `msg-${Date.now()}`,
            text: finalText,
            completedAtMs: Date.now(),
            convergence,
          },
        };
        const updatedCycle: CouncilCycle = {
          ...c,
          completedResponses: {
            ...c.completedResponses,
            [seat.seatId]: nextSeatResponses,
          },
        };
        const nextPhase = computeNextCouncilPhase(updatedCycle, cur.seats);
        return {
          ...updatedCycle,
          phase: nextPhase,
        };
      });
      return {
        ...cur,
        cycles: nextCycles,
        updatedAtMs: Date.now(),
      };
    });
  }, [
    isDispatched,
    alreadyRecorded,
    snapshot.isComplete,
    snapshot.text,
    snapshot.runStatus,
    snapshot.messageId,
    phase,
    room.id,
    cycle.id,
    seat.seatId,
    updateCouncilRoom,
  ]);

  return null;
}

function CouncilCycleDriver({ room, cycle }: { room: CouncilRoom; cycle: CouncilCycle }) {
  const envId = room.environmentId as EnvironmentId;
  const canOperate = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });
  const liveProviders =
    useAtomValue(serverEnvironment.providersValueAtom(envId)) ?? EMPTY_SERVER_PROVIDERS;
  const updateCouncilRoom = useCustomWorkspaceStore((s) => s.updateCouncilRoom);

  const inFlightDispatchesRef = useRef<Set<string>>(new Set());

  const activePhase: CouncilActivePhase | null =
    cycle.phase === "opening" ||
    cycle.phase === "critique_1" ||
    cycle.phase === "critique_2" ||
    cycle.phase === "chairman"
      ? cycle.phase
      : null;

  const requiredSeats = useMemo(
    () => (activePhase ? seatsRequiredForPhase(cycle, activePhase, room.seats) : []),
    [activePhase, cycle, room.seats],
  );

  // Dispatch any required seats for the active phase that haven't been dispatched yet.
  useEffect(() => {
    if (!activePhase || !canOperate) return;

    const alreadyDispatched = new Set(cycle.dispatchedByPhase[activePhase] ?? []);
    const toDispatch = requiredSeats.filter((seat) => {
      const guardKey = `${cycle.id}:${activePhase}:${seat.seatId}`;
      return !alreadyDispatched.has(seat.seatId) && !inFlightDispatchesRef.current.has(guardKey);
    });

    if (toDispatch.length === 0) return;

    // Synchronously mark dispatched in ref + store before firing async RPCs
    const generatedMsgIds: Record<string, string> = {};
    for (const seat of toDispatch) {
      inFlightDispatchesRef.current.add(`${cycle.id}:${activePhase}:${seat.seatId}`);
      generatedMsgIds[seat.seatId] = String(newMessageId());
    }

    // Count existing prior completed assistant responses per seat as fallback baseline
    const baselineCounts: Record<string, number> = {};
    for (const seat of toDispatch) {
      let count = 0;
      for (const prevCycle of room.cycles) {
        const seatResp = prevCycle.completedResponses[seat.seatId];
        if (!seatResp) continue;
        count += Object.keys(seatResp).length;
      }
      baselineCounts[seat.seatId] = count;
    }

    updateCouncilRoom(room.id, (cur) => ({
      ...cur,
      cycles: cur.cycles.map((c) => {
        if (c.id !== cycle.id) return c;
        const prevList = c.dispatchedByPhase[activePhase] ?? [];
        const merged = Array.from(new Set([...prevList, ...toDispatch.map((s) => s.seatId)]));
        return {
          ...c,
          dispatchedByPhase: {
            ...c.dispatchedByPhase,
            [activePhase]: merged,
          },
          dispatchedMessageIdByPhase: {
            ...(c.dispatchedMessageIdByPhase ?? {}),
            [activePhase]: {
              ...(c.dispatchedMessageIdByPhase?.[activePhase] ?? {}),
              ...generatedMsgIds,
            },
          },
          baselineAssistantCountByPhase: {
            ...c.baselineAssistantCountByPhase,
            [activePhase]: {
              ...(c.baselineAssistantCountByPhase[activePhase] ?? {}),
              ...baselineCounts,
            },
          },
        };
      }),
      updatedAtMs: Date.now(),
    }));

    void Promise.all(
      toDispatch.map(async (seat) => {
        const isFirstTurnForSeat = !seat.created;
        const msgId = generatedMsgIds[seat.seatId]!;

        const promptText =
          activePhase === "opening"
            ? cycle.directOnly
              ? buildDirectPrompt({
                  room,
                  seat,
                  userPrompt: cycle.userPrompt,
                  isFirstTurnForSeat,
                })
              : buildOpeningPrompt({
                  room,
                  seat,
                  userPrompt: cycle.userPrompt,
                  isFirstTurnForSeat,
                })
            : activePhase === "critique_1"
              ? buildCritiquePrompt({ room, cycle, seat, round: 1 })
              : activePhase === "critique_2"
                ? buildCritiquePrompt({ room, cycle, seat, round: 2 })
                : buildChairmanPrompt({
                    room,
                    cycle,
                    chairmanSeat: seat,
                    isFirstTurnForSeat,
                  });

        const { selection } = resolveSeatModelSelection(
          {
            providerInstanceId: seat.providerInstanceId,
            model: seat.model,
            effortHint: seat.effortHint,
            options: seat.options,
          },
          liveProviders,
        );

        const includeSiblingThreads = activePhase !== "opening";
        const context = buildCouncilContext(room, seat.threadId, includeSiblingThreads);
        const nowIso = new Date().toISOString();
        const threadTitle = `[Council · ${seat.name}] ${room.title}`;

        const result = await startTurn({
          environmentId: envId,
          input: {
            threadId: seat.threadId as ThreadId,
            message: {
              messageId: msgId as ReturnType<typeof newMessageId>,
              role: "user",
              text: promptText,
              attachments: [],
              ...(context ? { context } : {}),
            },
            modelSelection: selection,
            titleSeed: threadTitle,
            runtimeMode: "full-access",
            interactionMode: "default",
            ...(isFirstTurnForSeat
              ? {
                  bootstrap: {
                    createThread: {
                      projectId: room.projectId as ProjectId,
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
            createdAt: nowIso,
          },
        });

        if (result._tag === "Success") {
          if (isFirstTurnForSeat) {
            updateCouncilRoom(room.id, (cur) => ({
              ...cur,
              seats: cur.seats.map((s) =>
                s.seatId === seat.seatId ? { ...s, created: true } : s,
              ),
            }));
          }
        } else if (!isAtomCommandInterrupted(result)) {
          const failure = squashAtomCommandFailure(result);
          const errMsg =
            failure instanceof Error
              ? failure.message
              : `Failed to dispatch ${seat.name} (${activePhase}).`;
          updateCouncilRoom(room.id, (cur) => ({
            ...cur,
            cycles: cur.cycles.map((c) =>
              c.id === cycle.id
                ? {
                    ...c,
                    phase: "error",
                    errorMessage: `${seat.name}: ${errMsg}`,
                  }
                : c,
            ),
            updatedAtMs: Date.now(),
          }));
        }
      }),
    );
  }, [activePhase, canOperate, cycle, envId, liveProviders, requiredSeats, room, startTurn, updateCouncilRoom]);

  if (!activePhase) return null;

  return (
    <>
      {requiredSeats.map((seat) => (
        <SeatPhaseMonitor
          key={`${cycle.id}:${activePhase}:${seat.seatId}`}
          room={room}
          cycle={cycle}
          phase={activePhase}
          seat={seat}
        />
      ))}
    </>
  );
}

export function CouncilAutoRunner() {
  const councils = useCustomWorkspaceStore((s) => s.councils);
  const activeDrivers = useMemo(() => {
    const out: Array<{ room: CouncilRoom; cycle: CouncilCycle }> = [];
    for (const room of councils) {
      if (room.archived || !room.activeCycleId) continue;
      const cycle = room.cycles.find((c) => c.id === room.activeCycleId);
      if (!cycle) continue;
      if (
        cycle.phase === "opening" ||
        cycle.phase === "critique_1" ||
        cycle.phase === "critique_2" ||
        cycle.phase === "chairman"
      ) {
        out.push({ room, cycle });
      }
    }
    return out;
  }, [councils]);

  return (
    <>
      {activeDrivers.map(({ room, cycle }) => (
        <CouncilCycleDriver key={`${room.id}:${cycle.id}`} room={room} cycle={cycle} />
      ))}
    </>
  );
}

// ---------------------------------------------------------------------------
// Live Seat Components for Unified Timeline UI
// ---------------------------------------------------------------------------

function SeatStatusPill({
  room,
  seat,
  onOpenSeatThread,
}: {
  room: CouncilRoom;
  seat: CouncilSeatBinding;
  onOpenSeatThread: (seat: CouncilSeatBinding) => void;
}) {
  const envId = room.environmentId as EnvironmentId;
  const threadId = seat.threadId as ThreadId;
  const ref = useMemo(() => scopeThreadRef(envId, threadId), [envId, threadId]);
  const detail = useEnvironmentThread(seat.created ? envId : null, seat.created ? threadId : null);
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);

  const projection = Option.isSome(detail.data) ? detail.data.value : null;
  const isWorking =
    projection?.runs.some((r) => ACTIVE_RUN_STATUSES.has(r.status)) ||
    projection?.subagents.some((s) => s.status === "running" || s.status === "pending") ||
    false;
  const runningSubagents =
    projection?.subagents.filter((s) => s.status === "running" || s.status === "pending").length ??
    0;
  const needsInput =
    (pending?.approvals.length ?? 0) > 0 || (pending?.userInputs.length ?? 0) > 0;

  const providerEntry =
    providerEntriesByEnv.get(envId)?.get(seat.providerInstanceId as never) ?? null;

  return (
    <button
      type="button"
      onClick={() => onOpenSeatThread(seat)}
      className={cn(
        "group inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] transition-colors",
        needsInput
          ? "border-amber-500/50 bg-amber-500/10 text-amber-400"
          : isWorking
            ? "border-emerald-500/40 bg-emerald-500/10 text-foreground"
            : seat.role === "chairman"
              ? "border-violet-500/35 bg-violet-500/[0.07] text-foreground hover:bg-violet-500/15"
              : "border-border/70 bg-background/80 text-foreground hover:bg-accent",
      )}
      title={`Open ${seat.name}'s backing T3 thread (${seat.providerInstanceId}/${seat.model})`}
    >
      <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: seat.color }} />
      {providerEntry ? (
        <ProviderInstanceIcon
          driverKind={providerEntry.driverKind}
          displayName={providerEntry.displayName}
          accentColor={providerEntry.accentColor}
          acpRegistryAgentId={providerEntry.acpRegistryAgentId}
          acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
          iconClassName="size-3.5 shrink-0"
        />
      ) : null}
      <span className="font-semibold">{seat.name}</span>
      {seat.role === "chairman" ? <CrownIcon className="size-3 text-violet-400" /> : null}
      <span className="hidden md:inline text-[10px] text-muted-foreground">
        {seat.model}
        {seat.effortHint ? ` · ${seat.effortHint}` : ""}
      </span>
      {needsInput ? (
        <span className="rounded-full bg-amber-500/25 px-1.5 text-[9.5px] font-semibold text-amber-400">
          Needs you
        </span>
      ) : isWorking ? (
        <span className="inline-flex items-center gap-1 text-[10px] text-emerald-400">
          <Loader2Icon className="size-3 animate-spin" />
          {runningSubagents > 0 ? `${runningSubagents} sub` : "thinking"}
        </span>
      ) : null}
      <ArrowUpRightIcon className="size-3 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  );
}

const LiveSeatResponseCard = memo(function LiveSeatResponseCard({
  room,
  cycle,
  phase,
  seat,
  onOpenSeatThread,
  onOpenSubagentThread,
}: {
  room: CouncilRoom;
  cycle: CouncilCycle;
  phase: CouncilActivePhase;
  seat: CouncilSeatBinding;
  onOpenSeatThread: (seat: CouncilSeatBinding) => void;
  onOpenSubagentThread: (environmentId: string, threadId: string) => void;
}) {
  const envId = room.environmentId as EnvironmentId;
  const threadId = seat.threadId as ThreadId;
  const detail = useEnvironmentThread(seat.created ? envId : null, seat.created ? threadId : null);
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);
  const [subagentsExpanded, setSubagentsExpanded] = useState(false);

  const projection = Option.isSome(detail.data) ? detail.data.value : null;
  const dispatchedMsgId = cycle.dispatchedMessageIdByPhase?.[phase]?.[seat.seatId];
  const baselineCount = cycle.baselineAssistantCountByPhase[phase]?.[seat.seatId] ?? 0;
  const saved = cycle.completedResponses[seat.seatId]?.[phase] ?? null;

  const live = useMemo(
    () => extractRunAssistantSnapshot(projection, dispatchedMsgId, baselineCount),
    [projection, dispatchedMsgId, baselineCount],
  );

  const displayText = saved?.text || live.text;
  const isStreaming = !saved && live.isRunning;
  const isPendingStart = !saved && !live.text && !live.isComplete;
  const convergence = saved?.convergence ?? (displayText ? parseConvergenceSignal(displayText) : null);
  const providerEntry =
    providerEntriesByEnv.get(envId)?.get(seat.providerInstanceId as never) ?? null;
  const isChairman = seat.role === "chairman";

  const subagents = live.subagents;
  const runningSubCount = subagents.filter(
    (s) => s.status === "pending" || s.status === "running",
  ).length;

  return (
    <div
      className={cn(
        "rounded-xl border transition-colors",
        isChairman
          ? "border-violet-500/45 bg-gradient-to-b from-violet-500/[0.08] to-card shadow-sm"
          : "border-border/70 bg-card/85",
      )}
      style={{
        borderLeftWidth: "3px",
        borderLeftColor: seat.color,
      }}
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/50 px-3.5 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
            style={{ backgroundColor: seat.color }}
          >
            {isChairman ? <CrownIcon className="size-3" /> : seat.name.slice(0, 1).toUpperCase()}
          </span>
          {providerEntry ? (
            <ProviderInstanceIcon
              driverKind={providerEntry.driverKind}
              displayName={providerEntry.displayName}
              accentColor={providerEntry.accentColor}
              acpRegistryAgentId={providerEntry.acpRegistryAgentId}
              acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
              iconClassName="size-3.5 shrink-0"
            />
          ) : null}
          <span className="text-xs font-semibold text-foreground">{seat.name}</span>
          <span className="text-[10.5px] text-muted-foreground">@{seat.handle}</span>
          <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {seat.model}
            {seat.effortHint ? ` · ${seat.effortHint}` : ""}
          </span>
          {isChairman ? (
            <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10px] font-semibold text-violet-700 dark:text-violet-400">
              Evidence-Backed Verdict
            </span>
          ) : null}
          {(phase === "critique_1" || phase === "critique_2") && convergence ? (
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                convergence === "consensus"
                  ? "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : "bg-amber-500/15 text-amber-700 dark:text-amber-400",
              )}
            >
              {convergence === "consensus" ? "Consensus" : "Conflict"}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          {subagents.length > 0 ? (
            <button
              type="button"
              onClick={() => setSubagentsExpanded((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-background/70 px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:text-foreground"
            >
              <BotIcon className="size-3" />
              <span>
                {subagents.length} sub-agent{subagents.length === 1 ? "" : "s"}
                {runningSubCount > 0 ? ` (${runningSubCount} live)` : ""}
              </span>
              {subagentsExpanded ? (
                <ChevronDownIcon className="size-3" />
              ) : (
                <ChevronRightIcon className="size-3" />
              )}
            </button>
          ) : null}

          {isStreaming ? (
            <span className="inline-flex items-center gap-1 text-[10.5px] text-emerald-400">
              <Loader2Icon className="size-3 animate-spin" />
              {runningSubCount > 0 ? "Delegating…" : "Streaming…"}
            </span>
          ) : null}

          <button
            type="button"
            onClick={() => onOpenSeatThread(seat)}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Inspect full backing thread"
          >
            Thread
            <ArrowUpRightIcon className="size-3" />
          </button>
        </div>
      </div>

      {/* Collapsible Sub-Agents Strip */}
      {subagents.length > 0 && (subagentsExpanded || runningSubCount > 0) ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-border/40 bg-muted/25 px-3.5 py-1.5">
          {subagents.map((sub) => {
            const subRunning = sub.status === "pending" || sub.status === "running";
            return (
              <button
                key={String(sub.id)}
                type="button"
                disabled={!sub.childThreadId}
                onClick={() => {
                  if (sub.childThreadId) {
                    onOpenSubagentThread(room.environmentId, String(sub.childThreadId));
                  }
                }}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10.5px] transition-colors",
                  subRunning
                    ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                    : "border-border/60 bg-background/70 text-muted-foreground hover:text-foreground",
                )}
                title={sub.prompt}
              >
                {subRunning ? (
                  <Loader2Icon className="size-2.5 animate-spin" />
                ) : (
                  <CheckCircle2Icon className="size-2.5 text-emerald-500" />
                )}
                <span className="max-w-44 truncate font-medium text-foreground">
                  {sub.title || sub.model || String(sub.providerInstanceId)}
                </span>
                <span className="font-mono text-[9.5px] opacity-75">
                  {sub.executedModel || sub.model || String(sub.providerInstanceId)}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* Card Body */}
      <div className="px-3.5 py-2.5">
        {displayText ? (
          <ChatMarkdown
            text={displayText}
            cwd={room.projectCwd ?? undefined}
            environmentId={envId}
            threadRef={scopeThreadRef(envId, threadId)}
            isStreaming={isStreaming}
            streamingId={`${cycle.id}:${phase}:${seat.seatId}`}
          />
        ) : isPendingStart ? (
          <div className="flex items-center gap-2 py-2 text-xs text-muted-foreground">
            <Loader2Icon className="size-3.5 animate-spin text-primary" />
            <span>
              {isChairman
                ? "Chairman is auditing advisor evidence and synthesizing consensus…"
                : `${seat.name} is analyzing and deploying research sub-agents…`}
            </span>
          </div>
        ) : (
          <p className="text-xs italic text-muted-foreground">No response text returned.</p>
        )}
      </div>
    </div>
  );
});

// ---------------------------------------------------------------------------
// Main Unified Council Surface
// ---------------------------------------------------------------------------

export function CustomCouncilView({ councilId }: { councilId: string | null }) {
  const router = useRouter();
  const councils = useCustomWorkspaceStore((s) => s.councils);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const openCouncil = useCustomWorkspaceStore((s) => s.openCouncil);
  const openCouncilLaunchModal = useCustomWorkspaceStore((s) => s.openCouncilLaunchModal);
  const updateCouncilRoom = useCustomWorkspaceStore((s) => s.updateCouncilRoom);
  const archiveCouncilRoom = useCustomWorkspaceStore((s) => s.archiveCouncilRoom);
  const deleteCouncilRoom = useCustomWorkspaceStore((s) => s.deleteCouncilRoom);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);

  const { allThreads } = useCustomThreadsData();
  const interruptTurn = useAtomCommand(threadEnvironment.interruptTurn, { reportFailure: false });

  const visibleCouncils = useMemo(
    () => councils.filter((c) => !c.archived),
    [councils],
  );

  const activeRoom = useMemo(() => {
    if (councilId) {
      const exact = councils.find((c) => c.id === councilId);
      if (exact) return exact;
    }
    return visibleCouncils[0] ?? councils[0] ?? null;
  }, [councils, visibleCouncils, councilId]);

  const [composerText, setComposerText] = useState("");
  const [selectedTargetHandle, setSelectedTargetHandle] = useState<string>("all");
  const [layoutMode, setLayoutMode] = useState<"grid" | "stream">("grid");
  const timelineEndRef = useRef<HTMLDivElement | null>(null);

  const activeCycle = useMemo(() => {
    if (!activeRoom) return null;
    if (activeRoom.activeCycleId) {
      const found = activeRoom.cycles.find((c) => c.id === activeRoom.activeCycleId);
      if (found) return found;
    }
    return activeRoom.cycles[activeRoom.cycles.length - 1] ?? null;
  }, [activeRoom]);

  const isDeliberating =
    activeCycle !== null &&
    (activeCycle.phase === "opening" ||
      activeCycle.phase === "critique_1" ||
      activeCycle.phase === "critique_2" ||
      activeCycle.phase === "chairman");

  // Pending approvals across this council's backing threads + their delegated sub-agents
  const councilApprovalThreads = useMemo(() => {
    if (!activeRoom) return [];
    const seatKeys = new Set(activeRoom.seats.map((s) => s.threadKey));
    return allThreads.filter(
      (t) =>
        t.hasPendingApproval &&
        (seatKeys.has(t.key) || (t.nativeParentKey !== null && seatKeys.has(t.nativeParentKey))),
    );
  }, [activeRoom, allThreads]);

  const openThreadNative = (envId: string, threadId: string) => {
    closeSurface();
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: envId, threadId },
    });
  };

  const openThreadItem = (t: CustomThreadItem) => {
    openThreadNative(t.environmentId, t.id);
  };

  const handleSendFollowUp = () => {
    if (!activeRoom) return;
    const raw = composerText.trim();
    if (!raw) return;

    const effectivePrompt =
      selectedTargetHandle !== "all" && !raw.includes(`@${selectedTargetHandle}`)
        ? `@${selectedTargetHandle} ${raw}`
        : raw;

    const { targetSeatIds, directOnly } = parseMentions(effectivePrompt, activeRoom.seats);
    const now = Date.now();
    const cycleId = `cycle-${randomUUID().slice(0, 8)}`;

    const newCycle: CouncilCycle = {
      id: cycleId,
      userPrompt: effectivePrompt,
      startedAtMs: now,
      phase: "opening",
      maxCritiqueRounds: activeRoom.maxCritiqueRounds,
      chairmanEnabled: activeRoom.chairmanEnabled,
      targetSeatIds,
      directOnly,
      dispatchedByPhase: {},
      dispatchedMessageIdByPhase: {},
      completedResponses: {},
      baselineAssistantCountByPhase: {},
    };

    updateCouncilRoom(activeRoom.id, (cur) => ({
      ...cur,
      cycles: [...cur.cycles, newCycle],
      activeCycleId: cycleId,
      updatedAtMs: now,
    }));
    setComposerText("");
    setTimeout(() => timelineEndRef.current?.scrollIntoView({ behavior: "smooth" }), 60);
  };

  const handlePauseToggle = () => {
    if (!activeRoom || !activeCycle) return;
    updateCouncilRoom(activeRoom.id, (cur) => ({
      ...cur,
      cycles: cur.cycles.map((c) => {
        if (c.id !== activeCycle.id) return c;
        if (c.phase === "paused") {
          // Resume by computing next phase from completed responses
          const advisors = getAdvisorSeats(cur.seats);
          const openingDone = advisors.every((s) => Boolean(c.completedResponses[s.seatId]?.opening));
          const c1Done = advisors.every((s) => Boolean(c.completedResponses[s.seatId]?.critique_1));
          const c2Done = advisors.every((s) => Boolean(c.completedResponses[s.seatId]?.critique_2));
          const resumedPhase = !openingDone
            ? "opening"
            : !c1Done && c.maxCritiqueRounds >= 1
              ? "critique_1"
              : !c2Done && c.maxCritiqueRounds >= 2
                ? "critique_2"
                : c.chairmanEnabled && getChairmanSeat(cur.seats)
                  ? "chairman"
                  : "done";
          return { ...c, phase: resumedPhase };
        }
        return { ...c, phase: "paused" };
      }),
      updatedAtMs: Date.now(),
    }));
  };

  const handleSkipToChairman = () => {
    if (!activeRoom || !activeCycle) return;
    if (!getChairmanSeat(activeRoom.seats)) return;
    updateCouncilRoom(activeRoom.id, (cur) => ({
      ...cur,
      cycles: cur.cycles.map((c) =>
        c.id === activeCycle.id ? { ...c, phase: "chairman", errorMessage: undefined } : c,
      ),
      updatedAtMs: Date.now(),
    }));
  };

  const handleStopAllSeats = async () => {
    if (!activeRoom) return;
    const envId = activeRoom.environmentId as EnvironmentId;
    await Promise.all(
      activeRoom.seats
        .filter((s) => s.created)
        .map((s) =>
          interruptTurn({
            environmentId: envId,
            input: { threadId: s.threadId as ThreadId },
          }),
        ),
    );
    if (activeCycle && isDeliberating) {
      updateCouncilRoom(activeRoom.id, (cur) => ({
        ...cur,
        cycles: cur.cycles.map((c) =>
          c.id === activeCycle.id ? { ...c, phase: "paused" } : c,
        ),
      }));
    }
  };

  const activeGroup = activeRoom?.groupId
    ? groups.find((g) => g.id === activeRoom.groupId) ?? null
    : null;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
      {/* Top Council Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-card/50 px-3 sm:px-4 py-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-violet-500/15 text-violet-600 dark:text-violet-400">
            <UsersIcon className="size-4" />
          </span>

          {visibleCouncils.length > 1 ? (
            <select
              value={activeRoom?.id ?? ""}
              onChange={(e) => openCouncil(e.target.value)}
              className="max-w-56 sm:max-w-80 truncate rounded-md border border-border bg-background px-2 py-1 text-xs font-semibold text-foreground focus:border-primary focus:outline-none"
            >
              {visibleCouncils.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          ) : (
            <h1 className="truncate text-sm font-semibold text-foreground">
              {activeRoom ? activeRoom.title : "Advisory Council"}
            </h1>
          )}

          {activeRoom && activeCycle ? (
            <span
              className={cn(
                "shrink-0 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                isDeliberating
                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400"
                  : activeCycle.phase === "error"
                    ? "border-destructive/40 bg-destructive/15 text-destructive"
                    : activeCycle.phase === "paused"
                      ? "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-400"
                      : "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-400",
              )}
            >
              {formatCouncilPhaseLabel(activeCycle.phase)}
            </span>
          ) : null}

          {activeGroup ? (
            <span
              className="hidden sm:inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-[10.5px] text-muted-foreground"
            >
              <span
                className="size-2 rounded-full"
                style={{ backgroundColor: activeGroup.color }}
              />
              {activeGroup.name}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-1.5">
          {activeRoom && activeCycle && (isDeliberating || activeCycle.phase === "paused") ? (
            <>
              <button
                type="button"
                onClick={handlePauseToggle}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
                title={activeCycle.phase === "paused" ? "Resume autonomous deliberation" : "Pause autonomous advancement"}
              >
                {activeCycle.phase === "paused" ? (
                  <>
                    <PlayIcon className="size-3 text-emerald-400" />
                    Resume
                  </>
                ) : (
                  <>
                    <PauseIcon className="size-3 text-amber-400" />
                    Pause
                  </>
                )}
              </button>
              {activeCycle.phase !== "chairman" && getChairmanSeat(activeRoom.seats) ? (
                <button
                  type="button"
                  onClick={handleSkipToChairman}
                  className="inline-flex items-center gap-1 rounded-md border border-violet-500/40 bg-violet-500/10 px-2 py-1 text-[11px] font-medium text-violet-400 hover:bg-violet-500/20"
                  title="Send current advisor takes directly to Chairman for final verdict"
                >
                  <FastForwardIcon className="size-3" />
                  <span className="hidden sm:inline">Chairman Now</span>
                </button>
              ) : null}
              {isDeliberating ? (
                <button
                  type="button"
                  onClick={() => void handleStopAllSeats()}
                  className="inline-flex items-center gap-1 rounded-md border border-destructive/40 bg-destructive/10 px-2 py-1 text-[11px] font-medium text-destructive hover:bg-destructive/20"
                  title="Interrupt all running council seat turns"
                >
                  <SquareIcon className="size-3" />
                  Stop
                </button>
              ) : null}
            </>
          ) : null}

          {activeRoom ? (
            <div className="hidden lg:inline-flex items-center rounded-md border border-border bg-background p-0.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => setLayoutMode("grid")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors",
                  layoutMode === "grid"
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                title="Side-by-side advisor grid"
              >
                <LayoutGridIcon className="size-3" />
                Grid
              </button>
              <button
                type="button"
                onClick={() => setLayoutMode("stream")}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors",
                  layoutMode === "stream"
                    ? "bg-accent text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                title="Vertical stream"
              >
                <ListIcon className="size-3" />
                Stream
              </button>
            </div>
          ) : null}

          <button
            type="button"
            onClick={() => openCouncilLaunchModal({ groupId: activeRoom?.groupId ?? null })}
            className="inline-flex items-center gap-1 rounded-md bg-violet-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-violet-500"
          >
            <PlusIcon className="size-3.5" />
            New Council
          </button>

          {activeRoom ? (
            <>
              <button
                type="button"
                onClick={() => archiveCouncilRoom(activeRoom.id, !activeRoom.archived)}
                className="rounded-md border border-border/70 bg-background p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                title={activeRoom.archived ? "Unarchive council" : "Archive council"}
              >
                <ArchiveIcon className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => deleteCouncilRoom(activeRoom.id)}
                className="rounded-md border border-border/70 bg-background p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                title="Remove council view (backing threads remain in T3)"
              >
                <Trash2Icon className="size-3.5" />
              </button>
            </>
          ) : null}
        </div>
      </div>

      {/* Empty State */}
      {!activeRoom ? (
        <div className="flex flex-1 flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md space-y-4 rounded-2xl border border-border/70 bg-card/60 p-6 shadow-sm">
            <span className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-violet-500/15 text-violet-400">
              <UsersIcon className="size-6" />
            </span>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-foreground">
                Convene Your Advisory Council
              </h2>
              <p className="text-xs leading-relaxed text-muted-foreground">
                Ask multiple frontier models (Antigravity, Claude Code, Codex, or any custom roster)
                to brainstorm in one unified timeline. Advisors deploy their own research sub-agents,
                run up to 2 autonomous cross-critique rounds, and let the <strong>Chairman</strong>{" "}
                deliver an evidence-backed final verdict.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openCouncilLaunchModal()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-4 py-2 text-xs font-semibold text-white hover:bg-violet-500"
            >
              <SparklesIcon className="size-4" />
              Launch First Council
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Seat Roster Strip */}
          <div className="flex flex-wrap items-center gap-1.5 border-b border-border/50 bg-muted/20 px-3 sm:px-4 py-1.5">
            {activeRoom.seats.map((seat) => (
              <SeatStatusPill
                key={seat.seatId}
                room={activeRoom}
                seat={seat}
                onOpenSeatThread={(s) => openThreadNative(activeRoom.environmentId, s.threadId)}
              />
            ))}
            {activeRoom.attachedContextRefs.length > 0 ? (
              <span className="ml-auto inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
                <LayersIcon className="size-3" />
                {activeRoom.attachedContextRefs.length} context thread
                {activeRoom.attachedContextRefs.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          {/* Unified Timeline */}
          <div className="flex-1 overflow-y-auto px-3 sm:px-6 py-4">
            <div
              className={cn(
                "mx-auto space-y-6",
                layoutMode === "grid" ? "max-w-6xl" : "max-w-4xl",
              )}
            >
              {/* Inline Pending Approvals for any council seat or sub-agent */}
              {councilApprovalThreads.length > 0 ? (
                <div className="space-y-2 rounded-xl border border-amber-500/40 bg-amber-500/[0.06] p-3">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-400">
                    <AlertCircleIcon className="size-4" />
                    Council Needs Input ({councilApprovalThreads.length})
                  </div>
                  <div className="space-y-2">
                    {councilApprovalThreads.map((t) => (
                      <NeedsYouCard
                        key={t.key}
                        thread={t}
                        onOpenChat={openThreadItem}
                      />
                    ))}
                  </div>
                </div>
              ) : null}

              {/* Render Cycles Chronologically */}
              {activeRoom.cycles.map((cycle, cycleIdx) => {
                const phasesToRender: Array<{ key: CouncilActivePhase; label: string }> = [];
                if ((cycle.dispatchedByPhase.opening?.length ?? 0) > 0 || cycle.phase === "opening") {
                  phasesToRender.push({
                    key: "opening",
                    label: cycle.directOnly ? "Direct Reply" : "Round 1 · Independent Opening Takes",
                  });
                }
                if (
                  (cycle.dispatchedByPhase.critique_1?.length ?? 0) > 0 ||
                  cycle.phase === "critique_1"
                ) {
                  phasesToRender.push({
                    key: "critique_1",
                    label: "Round 2 · Cross-Critique 1",
                  });
                }
                if (
                  (cycle.dispatchedByPhase.critique_2?.length ?? 0) > 0 ||
                  cycle.phase === "critique_2"
                ) {
                  phasesToRender.push({
                    key: "critique_2",
                    label: "Round 3 · Cross-Critique 2 (Conflict Resolution)",
                  });
                }
                if (
                  (cycle.dispatchedByPhase.chairman?.length ?? 0) > 0 ||
                  cycle.phase === "chairman"
                ) {
                  phasesToRender.push({
                    key: "chairman",
                    label: "Chairman · Evidence-Backed Final Verdict",
                  });
                }

                return (
                  <div key={cycle.id} className="space-y-4">
                    {/* User Message Bubble */}
                    <div className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl border border-primary/30 bg-primary/10 px-4 py-2.5 text-sm text-foreground shadow-xs">
                        <div className="mb-1 flex items-center gap-2 text-[10.5px] font-medium text-muted-foreground">
                          <span>You</span>
                          <span>·</span>
                          <span>Cycle #{cycleIdx + 1}</span>
                          {cycle.directOnly ? (
                            <span className="rounded-full bg-primary/20 px-1.5 py-0 text-[9.5px] text-primary">
                              Direct
                            </span>
                          ) : null}
                        </div>
                        <div className="whitespace-pre-wrap break-words text-[13px] leading-relaxed">
                          {cycle.userPrompt}
                        </div>
                      </div>
                    </div>

                    {cycle.errorMessage ? (
                      <div className="flex items-center justify-between gap-2 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">
                        <span>{cycle.errorMessage}</span>
                        <button
                          type="button"
                          onClick={handlePauseToggle}
                          className="rounded border border-destructive/40 px-2 py-0.5 text-[11px] font-medium hover:bg-destructive/15"
                        >
                          Retry Phase
                        </button>
                      </div>
                    ) : null}

                    {/* Phase Sections in Unified Stream */}
                    {phasesToRender.map((p) => {
                      const phaseSeats = seatsRequiredForPhase(cycle, p.key, activeRoom.seats);
                      return (
                        <div key={p.key} className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <div className="h-px flex-1 bg-border/60" />
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-wide",
                                p.key === "chairman"
                                  ? "border-violet-500/40 bg-violet-500/15 text-violet-700 dark:text-violet-400"
                                  : "border-border/70 bg-muted/40 text-muted-foreground",
                              )}
                            >
                              {p.key === "chairman" ? <CrownIcon className="size-3" /> : null}
                              {p.label}
                            </span>
                            <div className="h-px flex-1 bg-border/60" />
                          </div>

                          <div
                            className={cn(
                              layoutMode === "grid" && p.key !== "chairman" && phaseSeats.length > 1
                                ? phaseSeats.length >= 3
                                  ? "grid grid-cols-1 gap-3 lg:grid-cols-3"
                                  : "grid grid-cols-1 gap-3 lg:grid-cols-2"
                                : "space-y-3",
                            )}
                          >
                            {phaseSeats.map((seat) => (
                              <LiveSeatResponseCard
                                key={`${cycle.id}:${p.key}:${seat.seatId}`}
                                room={activeRoom}
                                cycle={cycle}
                                phase={p.key}
                                seat={seat}
                                onOpenSeatThread={(s) =>
                                  openThreadNative(activeRoom.environmentId, s.threadId)
                                }
                                onOpenSubagentThread={openThreadNative}
                              />
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })}

              <div ref={timelineEndRef} />
            </div>
          </div>

          {/* Unified Composer Footer */}
          <div className="border-t border-border/70 bg-card/60 px-3 sm:px-6 py-2.5">
            <div className="mx-auto max-w-4xl space-y-2">
              {/* Target selector chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="text-muted-foreground">Address:</span>
                <button
                  type="button"
                  onClick={() => setSelectedTargetHandle("all")}
                  className={cn(
                    "rounded-full border px-2 py-0.5 font-medium transition-colors",
                    selectedTargetHandle === "all"
                      ? "border-violet-500/50 bg-violet-500/15 text-violet-400"
                      : "border-border/60 bg-background text-muted-foreground hover:text-foreground",
                  )}
                >
                  @all (Full Council Debate)
                </button>
                {activeRoom.seats.map((seat) => (
                  <button
                    key={seat.seatId}
                    type="button"
                    onClick={() => setSelectedTargetHandle(seat.handle)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition-colors",
                      selectedTargetHandle === seat.handle
                        ? "border-primary/50 bg-primary/15 text-foreground"
                        : "border-border/60 bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: seat.color }}
                    />
                    @{seat.handle}
                  </button>
                ))}
              </div>

              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={composerText}
                  onChange={(e) => setComposerText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      handleSendFollowUp();
                    }
                  }}
                  placeholder={
                    selectedTargetHandle === "all"
                      ? "Follow up with the full Council (Enter to send, Shift+Enter for newline, or type @handle for direct reply)…"
                      : `Message @${selectedTargetHandle} directly…`
                  }
                  className="flex-1 resize-none rounded-lg border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  disabled={!composerText.trim()}
                  onClick={handleSendFollowUp}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-45"
                >
                  <SendIcon className="size-3.5" />
                  Send
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
