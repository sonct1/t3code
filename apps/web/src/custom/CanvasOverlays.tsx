import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type HostResourcesSnapshot,
  type ProviderApprovalDecision,
  type RuntimeRequestId,
  type ThreadId,
  type UsageProviderKind,
  worstHostPressureLevel,
} from "@t3tools/contracts";
import { formatTokens, formatUsd, makeWindow } from "@t3tools/shared/usageFormat";
import * as Option from "effect/Option";
import { AsyncResult, Atom } from "effect/reactivity";
import {
  AlertTriangleIcon,
  ArrowUpRightIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CpuIcon,
  ExternalLinkIcon,
  FileDiffIcon,
  GaugeIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  HardDriveIcon,
  HelpCircleIcon,
  Maximize2Icon,
  MemoryStickIcon,
  PinIcon,
  PinOffIcon,
  RefreshCwIcon,
  XIcon,
} from "lucide-react";
import { useMemo, useRef, useState } from "react";

import {
  percentOf,
  summarizeHostStorage,
} from "../components/chat/ThreadDetailsMachineLoad.logic";
import { PROVIDER_PRESENTATION } from "../components/usage/usageProviders";
import { formatBytes } from "../lib/formatBytes";
import { cn } from "../lib/utils";
import { environmentHostPressureAtom, environmentPresentations } from "../state/presentation";
import { serverEnvironment } from "../state/server";
import { useEnvironmentScope } from "../state/session";
import {
  environmentThreadDetails,
  threadEnvironment,
  useEnvironmentThread,
} from "../state/threads";
import { useUsage } from "../state/usage";
import { useAtomCommand } from "../state/use-atom-command";
import { vcsEnvironment } from "../state/vcs";
import type {
  CanvasFrame,
  CanvasLayoutResult,
  CanvasMapSpread,
  CanvasPinnedPanel,
  CanvasQuotasTile,
  CanvasStickyNote,
  CanvasTerminalTile,
  CanvasWebPreview,
  Point,
} from "./canvasLayout";
import type { CustomEnvironmentItem, CustomThreadItem } from "./types";
import { useOptInGpuMonitor } from "./CanvasPanels";
import { CompactSubscriptionQuotas, useSubscriptionQuotas } from "./SubscriptionQuotas";

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("custom-canvas:host-resources:idle"));

const EMPTY_HIDDEN_PROVIDERS: ReadonlySet<UsageProviderKind> = new Set();

function barFillColor(pct: number): string {
  if (pct >= 88) return "bg-rose-400";
  if (pct >= 72) return "bg-amber-400";
  return "bg-emerald-400";
}

function MachineMetricsRow({
  env,
  workingCount,
  totalCount,
  isFiltered,
  onToggleFilter,
}: {
  env: CustomEnvironmentItem;
  workingCount: number;
  totalCount: number;
  isFiltered: boolean;
  onToggleFilter: () => void;
}) {
  const envId = env.id as EnvironmentId;
  const shouldPoll = env.connected && !env.isDemo;
  const hostResult = useAtomValue(
    shouldPoll
      ? serverEnvironment.liveHostResources({ environmentId: envId, input: {} })
      : IDLE_HOST_RESOURCES_ATOM,
  );
  const pressure = useAtomValue(environmentHostPressureAtom, (pressures) =>
    shouldPoll ? pressures.get(envId) : undefined,
  );

  const snapshot = hostResult._tag === "Success" ? hostResult.value : null;
  const cpuPct =
    snapshot && snapshot.cpuUtilization !== null ? percentOf(snapshot.cpuUtilization) : null;
  const usedMemBytes =
    snapshot && snapshot.totalMemoryBytes > 0
      ? Math.max(0, snapshot.totalMemoryBytes - snapshot.availableMemoryBytes)
      : null;
  const memPct =
    snapshot && usedMemBytes !== null && snapshot.totalMemoryBytes > 0
      ? percentOf(usedMemBytes / snapshot.totalMemoryBytes)
      : null;
  const storage = snapshot ? summarizeHostStorage(snapshot) : null;
  const worstPressure = pressure ? worstHostPressureLevel(pressure) : "none";

  const [monitorGpu, setMonitorGpu] = useState(false);
  const gpu = useOptInGpuMonitor(
    env.id as EnvironmentId,
    monitorGpu && env.connected && !env.isDemo,
  );

  return (
    <div
      className={cn(
        "flex w-full flex-col gap-1.5 rounded-lg border px-2.5 py-2 text-left text-[11px] transition-colors",
        isFiltered
          ? "border-primary/60 bg-primary/10"
          : "border-border/50 bg-background/40 hover:bg-accent/70",
      )}
    >
      <button
        type="button"
        onClick={onToggleFilter}
        className="flex w-full flex-col gap-1 text-left"
      >
      <div className="flex w-full items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 font-medium">
          <span
            className={cn(
              "size-1.5 shrink-0 rounded-full",
              env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
            )}
          />
          <span className="truncate">{env.label}</span>
          {env.isPrimary ? (
            <span className="shrink-0 rounded bg-secondary px-1 py-0 text-[9px] text-muted-foreground">
              local
            </span>
          ) : null}
          {worstPressure !== "none" ? (
            <span
              className={cn(
                "inline-flex shrink-0 items-center gap-0.5 rounded px-1 py-0 text-[9px] font-semibold",
                worstPressure === "severe"
                  ? "bg-rose-500/20 text-rose-400"
                  : "bg-amber-500/20 text-amber-400",
              )}
              title="Host resource pressure detected"
            >
              <AlertTriangleIcon className="size-2.5" />
              {worstPressure}
            </span>
          ) : null}
        </div>
        <span className="shrink-0 text-[9.5px] text-muted-foreground">
          {isFiltered ? "Filtered" : `${workingCount}/${totalCount}`}
        </span>
      </div>

      <div className="flex items-center justify-between text-[10px] text-muted-foreground">
        <span>
          {workingCount} working · {totalCount} threads
        </span>
        {storage ? (
          <span className="inline-flex items-center gap-0.5 font-mono text-[9.5px] opacity-80">
            <HardDriveIcon className="size-2.5" />
            {formatBytes(storage.primary.freeBytes)} free
          </span>
        ) : null}
      </div>

      {snapshot ? (
        <div className="grid grid-cols-2 gap-2 pt-0.5">
          {/* CPU gauge */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between font-mono text-[9.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-0.5">
                <CpuIcon className="size-2.5" />
                CPU{snapshot.cpuCount ? ` (${snapshot.cpuCount})` : ""}
              </span>
              <span className="text-foreground/85">
                {cpuPct !== null ? `${cpuPct}%` : "—"}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  cpuPct !== null ? barFillColor(cpuPct) : "bg-muted-foreground/30",
                )}
                style={{ width: `${cpuPct ?? 0}%` }}
              />
            </div>
          </div>

          {/* RAM gauge */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between font-mono text-[9.5px] text-muted-foreground">
              <span className="inline-flex items-center gap-0.5">
                <MemoryStickIcon className="size-2.5" />
                RAM
              </span>
              <span className="text-foreground/85">
                {usedMemBytes !== null
                  ? `${formatBytes(usedMemBytes)}/${formatBytes(snapshot.totalMemoryBytes)}`
                  : "—"}
              </span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  memPct !== null ? barFillColor(memPct) : "bg-muted-foreground/30",
                )}
                style={{ width: `${memPct ?? 0}%` }}
              />
            </div>
          </div>
        </div>
      ) : env.connected && !env.isDemo ? (
        <div className="text-[9.5px] text-muted-foreground/70">Sampling CPU / RAM…</div>
      ) : null}
      </button>

      {env.connected && !env.isDemo ? (
        <div className="flex items-center justify-between gap-2 border-t border-border/40 pt-1 text-[9.5px]">
          <div className="flex min-w-0 items-center gap-1.5 font-mono text-muted-foreground">
            <span>GPU:</span>
            {monitorGpu ? (
              gpu.percent !== null ? (
                <span className="font-semibold text-foreground">{gpu.percent}%</span>
              ) : (
                <span>{gpu.status ?? "Sampling…"}</span>
              )
            ) : (
              <span className="opacity-70">Off</span>
            )}
          </div>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setMonitorGpu((v) => !v);
            }}
            className={cn(
              "rounded px-1.5 py-0.5 text-[9.5px] font-medium transition-colors",
              monitorGpu
                ? "bg-emerald-500/20 text-emerald-400 hover:bg-emerald-500/30"
                : "bg-muted text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title="Opt-in read-only GPU sampling (nvidia-smi / DRM / ioreg)"
          >
            {monitorGpu ? "Stop GPU" : "Monitor GPU"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function CanvasMachinesPopover({
  environments,
  allThreads,
  filteredEnvIds,
  onToggleEnvFilter,
  onClose,
  asSheet = false,
}: {
  environments: readonly CustomEnvironmentItem[];
  allThreads: readonly CustomThreadItem[];
  filteredEnvIds: readonly string[];
  onToggleEnvFilter: (envId: string) => void;
  onClose: () => void;
  asSheet?: boolean;
}) {
  return (
    <div
      data-canvas-interactive
      className={
        asSheet
          ? "w-full"
          : "absolute right-0 top-9 z-40 w-80 max-w-[92vw] rounded-xl border border-border bg-popover p-2.5 shadow-2xl"
      }
    >
      {!asSheet ? (
        <div className="mb-2 flex items-center justify-between text-[11px] font-semibold">
          <span>Machines &amp; Live Headroom</span>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}
      <div
        className={cn(
          "space-y-1.5 [scrollbar-width:thin]",
          asSheet ? "" : "max-h-80 overflow-y-auto",
        )}
      >
        {environments.map((env) => {
          const envThreads = allThreads.filter(
            (t) => t.environmentId === env.id && t.status !== "archived",
          );
          const envWorking = envThreads.filter((t) => t.status === "working").length;
          return (
            <MachineMetricsRow
              key={env.id}
              env={env}
              workingCount={envWorking}
              totalCount={envThreads.length}
              isFiltered={filteredEnvIds.includes(env.id)}
              onToggleFilter={() => onToggleEnvFilter(env.id)}
            />
          );
        })}
      </div>
    </div>
  );
}

function CanvasUsageActivityTab({ days }: { days: 1 | 7 | 30 }) {
  const window = useMemo(
    () => makeWindow(days, undefined, days === 1 ? "hour" : "day"),
    [days],
  );
  const { merged, shown, isPending, isPartial } = useUsage(window, null, EMPTY_HIDDEN_PROVIDERS);
  const data = shown?.merged ?? merged;

  const sortedProviders = useMemo(
    () =>
      [...data.providers]
        .filter((p) => p.totalTokens > 0 || p.costUsd > 0)
        .sort((a, b) => b.totalTokens - a.totalTokens),
    [data.providers],
  );

  const maxTokens = Math.max(1, ...sortedProviders.map((p) => p.totalTokens));

  if (isPending && data.totalTokens === 0) {
    return (
      <div className="py-6 text-center text-[11px] text-muted-foreground">
        Loading usage activity…
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded-lg border border-border/60 bg-background/50 px-2 py-1.5">
          <div className="text-[9.5px] text-muted-foreground">Est. cost</div>
          <div className="font-mono text-[12.5px] font-semibold text-foreground">
            {formatUsd(data.costUsd)}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 px-2 py-1.5">
          <div className="text-[9.5px] text-muted-foreground">Tokens</div>
          <div className="font-mono text-[12.5px] font-semibold text-foreground">
            {formatTokens(data.totalTokens)}
          </div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 px-2 py-1.5">
          <div className="text-[9.5px] text-muted-foreground">Sessions</div>
          <div className="font-mono text-[12.5px] font-semibold text-foreground">
            {data.sessions}
          </div>
        </div>
      </div>

      {sortedProviders.length === 0 ? (
        <div className="py-3 text-center text-[11px] text-muted-foreground">
          No recorded token activity in this window.
        </div>
      ) : (
        <div className="space-y-1.5">
          {sortedProviders.map((p) => {
            const meta = PROVIDER_PRESENTATION[p.provider];
            const widthPct = Math.max(4, Math.round((p.totalTokens / maxTokens) * 100));
            return (
              <div key={p.provider} className="space-y-0.5">
                <div className="flex items-center justify-between text-[10.5px]">
                  <span className="font-medium text-foreground">{meta?.label ?? p.provider}</span>
                  <span className="font-mono text-[10px] text-muted-foreground">
                    {formatTokens(p.totalTokens)} · {formatUsd(p.costUsd)}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${widthPct}%`,
                      backgroundColor: meta?.color ?? "var(--primary)",
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
      {isPartial ? (
        <div className="text-[9.5px] text-muted-foreground/80">
          Updating from connected machines…
        </div>
      ) : null}
    </div>
  );
}

export function CanvasUsagePopover({
  quotasPinned,
  onTogglePinQuotas,
  onOpenFullUsage,
  onClose,
  asSheet = false,
}: {
  quotasPinned?: boolean;
  onTogglePinQuotas?: () => void;
  onOpenFullUsage: () => void;
  onClose: () => void;
  asSheet?: boolean;
}) {
  const [tab, setTab] = useState<"limits" | "activity">("limits");
  const [activityDays, setActivityDays] = useState<1 | 7 | 30>(7);
  const {
    providers: quotaProviders,
    showUsed,
    refreshing,
    refreshNow: handleRefreshLimits,
  } = useSubscriptionQuotas({ autoRefreshWhenStale: true });

  return (
    <div
      data-canvas-interactive
      className={
        asSheet
          ? "w-full"
          : "absolute right-0 top-9 z-40 w-[390px] max-w-[92vw] rounded-xl border border-border bg-popover p-3 shadow-2xl"
      }
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
          <GaugeIcon className="size-3.5 text-primary" />
          <span>{asSheet ? "View" : "Usage & Quotas"}</span>
        </div>
        <div className="flex items-center gap-1">
          <div className="inline-flex rounded-full border border-border/60 bg-background/60 p-0.5 text-[10px]">
            <button
              type="button"
              onClick={() => setTab("limits")}
              className={cn(
                "rounded-full px-2 py-0.5 font-medium transition-colors",
                tab === "limits"
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Limits
            </button>
            <button
              type="button"
              onClick={() => setTab("activity")}
              className={cn(
                "rounded-full px-2 py-0.5 font-medium transition-colors",
                tab === "activity"
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              Activity
            </button>
          </div>
          {tab === "limits" && onTogglePinQuotas ? (
            <button
              type="button"
              onClick={onTogglePinQuotas}
              className={cn(
                "rounded p-1 transition-colors",
                quotasPinned
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-accent hover:text-foreground",
              )}
              title={
                quotasPinned
                  ? "Hide Subscriptions island from canvas"
                  : "Show Subscriptions island on canvas"
              }
            >
              {quotasPinned ? <PinOffIcon className="size-3" /> : <PinIcon className="size-3" />}
            </button>
          ) : null}
          {tab === "limits" ? (
            <button
              type="button"
              onClick={() => void handleRefreshLimits()}
              disabled={refreshing}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
              title="Refresh subscription quotas"
            >
              <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
            </button>
          ) : null}
          {!asSheet ? (
            <button
              type="button"
              onClick={onClose}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent"
            >
              <XIcon className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      {tab === "limits" ? (
        <CompactSubscriptionQuotas
          providers={quotaProviders}
          showUsed={showUsed}
          maxHeightClass={asSheet ? "max-h-none" : "max-h-80"}
        />
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-1 text-[10px]">
            {([1, 7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setActivityDays(d)}
                className={cn(
                  "rounded-full border px-2 py-0.5 font-medium transition-colors",
                  activityDays === d
                    ? "border-primary/60 bg-primary/15 text-foreground"
                    : "border-border/50 text-muted-foreground hover:text-foreground",
                )}
              >
                {d === 1 ? "24h" : `${d}d`}
              </button>
            ))}
          </div>
          <CanvasUsageActivityTab days={activityDays} />
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-border/60 pt-2">
        {onTogglePinQuotas ? (
          <button
            type="button"
            onClick={onTogglePinQuotas}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors",
              quotasPinned
                ? "border-primary/50 bg-primary/12 text-primary hover:bg-primary/20"
                : "border-border/70 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            {quotasPinned ? <PinIcon className="size-3" /> : <PinOffIcon className="size-3" />}
            <span>{quotasPinned ? "Canvas island: On" : "Canvas island: Hidden"}</span>
          </button>
        ) : (
          <span />
        )}
        <button
          type="button"
          onClick={onOpenFullUsage}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-medium text-primary hover:bg-accent"
        >
          Open full Usage
          <ArrowUpRightIcon className="size-3" />
        </button>
      </div>
    </div>
  );
}

/**
 * Mounted ONLY on cards with `thread.hasPendingApproval && !thread.isDemo`.
 * Lets the user Approve / Decline or answer a single-question prompt directly on the canvas card.
 */
export function CanvasCardInlineApproval({
  thread,
  onOpenQuickView,
}: {
  thread: CustomThreadItem;
  onOpenQuickView: () => void;
}) {
  const envId = thread.environmentId as EnvironmentId;
  const threadId = thread.id as ThreadId;
  const ref = useMemo(() => scopeThreadRef(envId, threadId), [envId, threadId]);
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const canRespond = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const respondApproval = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const respondUserInput = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });

  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const approval = pending?.approvals[0] ?? null;
  const userInput = !approval ? (pending?.userInputs[0] ?? null) : null;

  if (!approval && !userInput && !receipt) return null;

  const stop = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  const submitApproval = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => {
    if (!canRespond || busy) return;
    setBusy(true);
    setError(null);
    const res = await respondApproval({
      environmentId: envId,
      input: { threadId, requestId, decision },
    });
    if (res._tag === "Failure" && !isAtomCommandInterrupted(res)) {
      const f = squashAtomCommandFailure(res);
      setError(f instanceof Error ? f.message : "Failed");
    } else if (res._tag === "Success") {
      setReceipt(decision === "decline" ? "Declined" : "Approved");
    }
    setBusy(false);
  };

  const submitOption = async (requestId: RuntimeRequestId, questionId: string, answer: string) => {
    if (!canRespond || busy) return;
    setBusy(true);
    setError(null);
    const res = await respondUserInput({
      environmentId: envId,
      input: { threadId, requestId, answers: { [questionId]: answer } },
    });
    if (res._tag === "Failure" && !isAtomCommandInterrupted(res)) {
      const f = squashAtomCommandFailure(res);
      setError(f instanceof Error ? f.message : "Failed");
    } else if (res._tag === "Success") {
      setReceipt(`Answered: ${answer}`);
    }
    setBusy(false);
  };

  const firstQuestion = userInput?.questions[0] ?? null;
  const isSingleQuestion = userInput ? userInput.questions.length === 1 : false;

  return (
    <div
      data-canvas-interactive
      onPointerDown={stop}
      onClick={stop}
      className="mt-1.5 rounded-lg border border-amber-400/35 bg-amber-500/10 px-2 py-1.5 text-[10px]"
    >
      {receipt ? (
        <div className="flex items-center gap-1 font-medium text-emerald-400">
          <CheckCircle2Icon className="size-3 shrink-0" />
          <span className="truncate">{receipt}</span>
        </div>
      ) : approval ? (
        <div className="space-y-1.5">
          <div className="truncate font-mono text-[9.5px] text-amber-200/95" title={approval.detail || approval.requestKind}>
            {approval.detail || approval.requestKind}
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={!canRespond || busy || approval.responseCapability !== "live"}
              onClick={() => void submitApproval(approval.requestId, "accept")}
              className="inline-flex flex-1 items-center justify-center gap-1 rounded-md bg-emerald-500/85 px-1.5 py-0.5 text-[10px] font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
            >
              <CheckIcon className="size-2.5" />
              Approve
            </button>
            <button
              type="button"
              disabled={!canRespond || busy || approval.responseCapability !== "live"}
              onClick={() => void submitApproval(approval.requestId, "decline")}
              className="inline-flex items-center justify-center gap-0.5 rounded-md border border-border/70 bg-background/70 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-destructive/15 hover:text-destructive disabled:opacity-45"
            >
              Decline
            </button>
          </div>
        </div>
      ) : userInput && firstQuestion ? (
        <div className="space-y-1">
          <div className="flex items-start gap-1 text-sky-200/95">
            <HelpCircleIcon className="mt-0.5 size-3 shrink-0 text-sky-400" />
            <span className="line-clamp-1 leading-snug" title={firstQuestion.question}>
              {firstQuestion.question}
            </span>
          </div>
          {isSingleQuestion && firstQuestion.options.length > 0 && userInput.responseCapability !== "not_resumable" ? (
            <div className="flex flex-wrap items-center gap-1">
              {firstQuestion.options.slice(0, 2).map((opt) => (
                <button
                  key={opt.label}
                  type="button"
                  disabled={!canRespond || busy}
                  onClick={() => void submitOption(userInput.requestId, firstQuestion.id, opt.label)}
                  className="max-w-[108px] truncate rounded bg-sky-500/20 px-1.5 py-0.5 text-[9.5px] font-medium text-sky-200 hover:bg-sky-500/35 disabled:opacity-45"
                  title={opt.label}
                >
                  {opt.label}
                </button>
              ))}
              {firstQuestion.options.length > 2 ? (
                <button
                  type="button"
                  onClick={onOpenQuickView}
                  className="rounded px-1 py-0.5 text-[9.5px] text-muted-foreground hover:text-foreground"
                >
                  +{firstQuestion.options.length - 2}
                </button>
              ) : null}
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenQuickView}
              className="w-full rounded bg-sky-500/20 px-1.5 py-0.5 text-center text-[9.5px] font-medium text-sky-200 hover:bg-sky-500/35"
            >
              Answer in Quick View
            </button>
          )}
        </div>
      ) : null}
      {error ? <div className="mt-1 truncate text-[9.5px] text-destructive">{error}</div> : null}
    </div>
  );
}

/**
 * Floating preview card shown above an off-canvas shelf chip on hover.
 */
export function CanvasShelfChipPreview({
  thread,
  anchorX,
  onQuickView,
  onPinToCanvas,
  onMouseEnter,
  onMouseLeave,
}: {
  thread: CustomThreadItem;
  anchorX: number;
  onQuickView: () => void;
  onPinToCanvas: () => void;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
}) {
  const envId = thread.environmentId as EnvironmentId;
  const threadId = thread.id as ThreadId;
  const detail = useEnvironmentThread(
    thread.isDemo ? null : envId,
    thread.isDemo ? null : threadId,
  );
  const projection = Option.isSome(detail.data) ? detail.data.value : null;

  const snippet = useMemo(() => {
    if (!projection) return null;
    for (let i = projection.messages.length - 1; i >= 0; i--) {
      const m = projection.messages[i];
      if (m && m.text.trim()) {
        return {
          role: m.role,
          text: m.text.trim().replace(/\s+/g, " ").slice(0, 220),
        };
      }
    }
    return null;
  }, [projection]);

  const clampedLeft =
    typeof window !== "undefined" ? Math.min(window.innerWidth - 308, Math.max(12, anchorX - 140)) : 16;

  return (
    <div
      data-canvas-interactive
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      className="fixed bottom-24 z-40 w-72 rounded-xl border border-border bg-popover/98 p-2.5 text-[11px] shadow-2xl backdrop-blur"
      style={{ left: clampedLeft }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="line-clamp-2 font-semibold leading-snug text-foreground">
            {thread.title}
          </div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[9.5px] text-muted-foreground">
            <span className="rounded bg-secondary px-1 py-0 font-mono">
              {thread.environmentLabel}
            </span>
            <span className="truncate">{thread.projectName}</span>
            {thread.branch ? (
              <span className="inline-flex items-center gap-0.5 truncate font-mono opacity-80">
                <GitBranchIcon className="size-2.5" />
                {thread.branch}
              </span>
            ) : null}
          </div>
        </div>
        <span
          className={cn(
            "mt-1 size-2 shrink-0 rounded-full",
            thread.hasPendingApproval
              ? "bg-amber-400"
              : thread.status === "working"
                ? "animate-pulse bg-emerald-400"
                : "bg-muted-foreground/50",
          )}
        />
      </div>

      <div className="mt-2 rounded-lg border border-border/50 bg-background/60 px-2 py-1.5 text-[10.5px] leading-relaxed text-foreground/85">
        {snippet ? (
          <p className="line-clamp-3">
            <span className="mr-1 font-mono text-[9px] uppercase text-muted-foreground">
              {snippet.role === "assistant" ? "Agent:" : "You:"}
            </span>
            {snippet.text}
          </p>
        ) : (
          <p className="text-muted-foreground">
            {detail.status === "live" ? "No messages yet." : "Loading preview…"}
          </p>
        )}
      </div>

      <div className="mt-2 flex items-center justify-end gap-1.5">
        <button
          type="button"
          onClick={onPinToCanvas}
          className="inline-flex items-center gap-1 rounded-md border border-border/60 px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <PinIcon className="size-2.5" />
          Pin to canvas
        </button>
        <button
          type="button"
          onClick={onQuickView}
          className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground hover:opacity-90"
        >
          Quick View
        </button>
      </div>
    </div>
  );
}

/**
 * Floating (and optionally pinnable) Git changes popover for a thread card.
 */
export function CanvasGitDiffPopover({
  thread,
  anchor,
  pinned,
  onTogglePin,
  onOpenQuickView,
  onClose,
}: {
  thread: CustomThreadItem;
  anchor: Point;
  pinned: boolean;
  onTogglePin: () => void;
  onOpenQuickView: () => void;
  onClose: () => void;
}) {
  const envId = thread.environmentId as EnvironmentId;
  const cwd = thread.cwd ?? null;
  const statusAtom = useMemo(
    () =>
      cwd && !thread.isDemo
        ? vcsEnvironment.status({
            environmentId: envId,
            input: { cwd, omitWorkingTreeFiles: false },
          })
        : null,
    [envId, cwd, thread.isDemo],
  );
  const emptyAtom = useMemo(
    () => Atom.make(AsyncResult.initial<never, never>()),
    [],
  );
  const statusResult = useAtomValue(statusAtom ?? emptyAtom);
  const refreshStatus = useAtomCommand(vcsEnvironment.refreshStatus, { reportFailure: false });
  const [refreshing, setRefreshing] = useState(false);

  const status = statusResult._tag === "Success" ? statusResult.value : null;
  const isWaiting = statusResult._tag === "Initial" || AsyncResult.isWaiting(statusResult);

  const handleRefresh = async () => {
    if (!cwd || thread.isDemo || refreshing) return;
    setRefreshing(true);
    await refreshStatus({ environmentId: envId, input: { cwd } });
    setRefreshing(false);
  };

  const left =
    typeof window !== "undefined" ? Math.min(window.innerWidth - 356, Math.max(12, anchor.x)) : anchor.x;
  const top =
    typeof window !== "undefined" ? Math.min(window.innerHeight - 340, Math.max(56, anchor.y)) : anchor.y;

  return (
    <div
      data-canvas-interactive
      className="fixed z-40 flex w-[340px] max-w-[92vw] flex-col rounded-xl border border-border bg-popover/98 p-3 text-[11px] shadow-2xl backdrop-blur"
      style={{ left, top }}
    >
      <div className="flex items-start justify-between gap-2 border-b border-border/60 pb-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-semibold text-foreground">
            <FileDiffIcon className="size-3.5 shrink-0 text-sky-400" />
            <span className="truncate">{thread.title}</span>
          </div>
          <div className="mt-0.5 truncate font-mono text-[9.5px] text-muted-foreground">
            {thread.environmentLabel} · {cwd ?? thread.projectName}
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {cwd && !thread.isDemo ? (
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={refreshing}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Refresh git status"
            >
              <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onTogglePin}
            className={cn(
              "rounded p-1 transition-colors",
              pinned
                ? "bg-primary/15 text-primary"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title={pinned ? "Unpin popover" : "Keep popover open while clicking canvas"}
          >
            {pinned ? <PinOffIcon className="size-3" /> : <PinIcon className="size-3" />}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </div>

      {!cwd || thread.isDemo ? (
        <div className="py-5 text-center text-[11px] text-muted-foreground">
          No Git working directory available for this thread.
        </div>
      ) : status === null ? (
        <div className="py-5 text-center text-[11px] text-muted-foreground">
          {isWaiting ? "Inspecting working tree…" : "Unable to read Git status."}
        </div>
      ) : !status.isRepo ? (
        <div className="py-5 text-center text-[11px] text-muted-foreground">
          Not a Git repository.
        </div>
      ) : (
        <div className="mt-2 space-y-2">
          {/* Branch + ahead/behind + totals */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex max-w-40 items-center gap-1 truncate rounded-md bg-secondary px-1.5 py-0.5 font-mono text-[10px] font-medium text-foreground">
                <GitBranchIcon className="size-2.5 shrink-0 text-sky-400" />
                <span className="truncate">{status.refName ?? "detached"}</span>
              </span>
              {status.aheadCount > 0 ? (
                <span className="font-mono text-[10px] text-emerald-400">
                  ↑{status.aheadCount}
                </span>
              ) : null}
              {status.behindCount > 0 ? (
                <span className="font-mono text-[10px] text-amber-400">
                  ↓{status.behindCount}
                </span>
              ) : null}
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[10px]">
              <span className="text-emerald-400">+{status.workingTree.insertions}</span>
              <span className="text-rose-400">-{status.workingTree.deletions}</span>
            </div>
          </div>

          {/* Open / Merged PR pill */}
          {status.pr ? (
            <a
              href={status.pr.url}
              target="_blank"
              rel="noreferrer"
              className="flex items-center justify-between gap-2 rounded-lg border border-border/60 bg-background/60 px-2 py-1.5 text-[10.5px] hover:bg-accent"
            >
              <span className="flex min-w-0 items-center gap-1.5">
                <GitPullRequestIcon
                  className={cn(
                    "size-3 shrink-0",
                    status.pr.state === "merged"
                      ? "text-violet-400"
                      : status.pr.state === "open"
                        ? "text-emerald-400"
                        : "text-rose-400",
                  )}
                />
                <span className="font-mono text-muted-foreground">#{status.pr.number}</span>
                <span className="truncate font-medium text-foreground">{status.pr.title}</span>
              </span>
              <ExternalLinkIcon className="size-3 shrink-0 text-muted-foreground" />
            </a>
          ) : null}

          {/* Changed files list */}
          {status.workingTree.files.length === 0 ? (
            <div className="rounded-lg border border-border/50 bg-background/40 px-2.5 py-2 text-center text-[10.5px] text-muted-foreground">
              {status.hasWorkingTreeChanges
                ? `${status.workingTree.fileCount ?? "Some"} working tree changes`
                : "Working tree clean"}
            </div>
          ) : (
            <div className="max-h-48 space-y-0.5 overflow-y-auto rounded-lg border border-border/60 bg-background/50 p-1 [scrollbar-width:thin]">
              {status.workingTree.files.map((file) => (
                <div
                  key={file.path}
                  className="flex items-center justify-between gap-2 rounded px-1.5 py-0.5 font-mono text-[10px] hover:bg-accent/60"
                >
                  <span className="truncate text-foreground/90" title={file.path}>
                    {file.path}
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-[9.5px]">
                    {file.insertions > 0 ? (
                      <span className="text-emerald-400">+{file.insertions}</span>
                    ) : null}
                    {file.deletions > 0 ? (
                      <span className="text-rose-400">-{file.deletions}</span>
                    ) : null}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-end border-t border-border/60 pt-2">
        <button
          type="button"
          onClick={onOpenQuickView}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] font-medium text-primary hover:bg-accent"
        >
          Open thread in Quick View
          <ArrowUpRightIcon className="size-3" />
        </button>
      </div>
    </div>
  );
}

/**
 * Subtle auto-hiding corner minimap (Figma-style). Click or drag to jump the camera.
 */
export function CanvasMinimap({
  layout,
  notes,
  previews,
  terminals = [],
  pinnedPanels = [],
  quotasTile,
  camera,
  viewportSize,
  focusedKey,
  mapSpread = "compact",
  modeLabel,
  isFiltered = false,
  asSheet = false,
  mapWidth,
  mapHeight,
  onToggleMapSpread,
  onFocusFrame,
  onFitAll,
  onPanToWorldPoint,
}: {
  layout: CanvasLayoutResult;
  notes: readonly CanvasStickyNote[];
  previews: readonly CanvasWebPreview[];
  terminals?: readonly CanvasTerminalTile[];
  pinnedPanels?: readonly CanvasPinnedPanel[];
  quotasTile?: CanvasQuotasTile;
  camera: { x: number; y: number; zoom: number };
  viewportSize: { w: number; h: number };
  focusedKey: string | null;
  mapSpread?: CanvasMapSpread;
  modeLabel?: string;
  isFiltered?: boolean;
  asSheet?: boolean;
  mapWidth?: number;
  mapHeight?: number;
  onToggleMapSpread?: (next: CanvasMapSpread) => void;
  onFocusFrame?: (frame: CanvasFrame) => void;
  onFitAll?: () => void;
  onPanToWorldPoint: (worldPt: Point) => void;
}) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const [districtsExpanded, setDistrictsExpanded] = useState(true);

  const MAP_W = mapWidth ?? (asSheet ? 320 : 216);
  const MAP_H = mapHeight ?? (asSheet ? 150 : 126);
  const PAD = 10;

  const viewWorldX = -camera.x / camera.zoom;
  const viewWorldY = -camera.y / camera.zoom;
  const viewWorldW = viewportSize.w / camera.zoom;
  const viewWorldH = viewportSize.h / camera.zoom;

  const resolveOwnedWorldRect = (
    item: { x: number; y: number; w: number; h: number; ownerKey?: string },
  ) => {
    if (!item.ownerKey) return { x: item.x, y: item.y, w: item.w, h: item.h };
    const owner = layout.nodeByKey.get(item.ownerKey);
    if (!owner) return null;
    return { x: owner.rect.x + item.x, y: owner.rect.y + item.y, w: item.w, h: item.h };
  };

  const worldNotes = useMemo(
    () => notes.map(resolveOwnedWorldRect).filter((r): r is NonNullable<typeof r> => r !== null),
    [notes, layout.nodeByKey],
  );
  const worldPreviews = useMemo(
    () => previews.map(resolveOwnedWorldRect).filter((r): r is NonNullable<typeof r> => r !== null),
    [previews, layout.nodeByKey],
  );
  const worldTerminals = useMemo(
    () => terminals.map(resolveOwnedWorldRect).filter((r): r is NonNullable<typeof r> => r !== null),
    [terminals, layout.nodeByKey],
  );
  const worldPanels = useMemo(
    () => pinnedPanels.map(resolveOwnedWorldRect).filter((r): r is NonNullable<typeof r> => r !== null),
    [pinnedPanels, layout.nodeByKey],
  );

  const worldBox = useMemo(() => {
    let minX = layout.bounds.x;
    let minY = layout.bounds.y;
    let maxX = layout.bounds.x + layout.bounds.w;
    let maxY = layout.bounds.y + layout.bounds.h;
    for (const r of [...worldNotes, ...worldPreviews, ...worldTerminals, ...worldPanels]) {
      minX = Math.min(minX, r.x);
      minY = Math.min(minY, r.y);
      maxX = Math.max(maxX, r.x + r.w);
      maxY = Math.max(maxY, r.y + r.h);
    }
    if (quotasTile?.pinned) {
      minX = Math.min(minX, quotasTile.x);
      minY = Math.min(minY, quotasTile.y);
      maxX = Math.max(maxX, quotasTile.x + quotasTile.w);
      maxY = Math.max(maxY, quotasTile.y + quotasTile.h);
    }
    minX = Math.min(minX, viewWorldX);
    minY = Math.min(minY, viewWorldY);
    maxX = Math.max(maxX, viewWorldX + viewWorldW);
    maxY = Math.max(maxY, viewWorldY + viewWorldH);

    const w = Math.max(400, maxX - minX);
    const h = Math.max(300, maxY - minY);
    const scale = Math.min((MAP_W - PAD * 2) / w, (MAP_H - PAD * 2) / h);
    const offsetX = PAD + (MAP_W - PAD * 2 - w * scale) / 2;
    const offsetY = PAD + (MAP_H - PAD * 2 - h * scale) / 2;
    return { minX, minY, scale, offsetX, offsetY };
  }, [
    layout.bounds,
    worldNotes,
    worldPreviews,
    worldTerminals,
    worldPanels,
    quotasTile,
    viewWorldX,
    viewWorldY,
    viewWorldW,
    viewWorldH,
  ]);

  const toMapX = (wx: number) => worldBox.offsetX + (wx - worldBox.minX) * worldBox.scale;
  const toMapY = (wy: number) => worldBox.offsetY + (wy - worldBox.minY) * worldBox.scale;

  const jumpFromPointer = (clientX: number, clientY: number) => {
    const el = mapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const mx = clientX - rect.left;
    const my = clientY - rect.top;
    const wx = worldBox.minX + (mx - worldBox.offsetX) / worldBox.scale;
    const wy = worldBox.minY + (my - worldBox.offsetY) / worldBox.scale;
    onPanToWorldPoint({ x: wx, y: wy });
  };

  const viewCenterX = viewWorldX + viewWorldW / 2;
  const viewCenterY = viewWorldY + viewWorldH / 2;
  const activeFrameId = useMemo(() => {
    for (const f of layout.frames) {
      if (
        viewCenterX >= f.rect.x &&
        viewCenterX <= f.rect.x + f.rect.w &&
        viewCenterY >= f.rect.y &&
        viewCenterY <= f.rect.y + f.rect.h
      ) {
        return f.id;
      }
    }
    return null;
  }, [layout.frames, viewCenterX, viewCenterY]);

  return (
    <div
      data-canvas-interactive
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-border/75 bg-popover/92 backdrop-blur",
        asSheet ? "w-full" : "shadow-xl",
      )}
      style={asSheet ? undefined : { width: MAP_W + 2 }}
    >
      <div className="flex items-center justify-between gap-1 border-b border-border/50 px-2 py-1 text-[9.5px]">
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5">
          <button
            type="button"
            onClick={() => onToggleMapSpread?.("compact")}
            className={cn(
              "rounded-full px-1.5 py-0.5 font-medium transition-colors",
              mapSpread === "compact"
                ? "bg-foreground/12 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Compact overview — pack all frames tightly"
          >
            Compact
          </button>
          <button
            type="button"
            onClick={() => onToggleMapSpread?.("islands")}
            className={cn(
              "rounded-full px-1.5 py-0.5 font-medium transition-colors",
              mapSpread === "islands"
                ? "bg-primary/20 text-primary"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Islands Atlas — spread groups/projects/envs into spacious draggable districts"
          >
            Islands
          </button>
        </div>
        <div className="flex items-center gap-0.5">
          {onFitAll ? (
            <button
              type="button"
              onClick={onFitAll}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Zoom out to full map (F)"
            >
              <Maximize2Icon className="size-3" />
            </button>
          ) : null}
          {layout.frames.length > 0 ? (
            <button
              type="button"
              onClick={() => setDistrictsExpanded((v) => !v)}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              title={districtsExpanded ? "Hide district jump list" : "Show district jump list"}
            >
              {districtsExpanded ? (
                <ChevronDownIcon className="size-3" />
              ) : (
                <ChevronUpIcon className="size-3" />
              )}
            </button>
          ) : null}
        </div>
      </div>

      <div
        ref={mapRef}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          draggingRef.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
          jumpFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          e.stopPropagation();
          jumpFromPointer(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (!draggingRef.current) return;
          draggingRef.current = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        className={cn(
          "relative touch-none cursor-crosshair bg-background/35",
          asSheet ? "mx-auto my-1.5 rounded-lg border border-border/40" : "",
        )}
        style={{ width: MAP_W, height: MAP_H }}
        title="District Atlas — click or drag anywhere to pan (m to hide)"
      >
        <svg width={MAP_W} height={MAP_H} className="block">
          {layout.frames.map((f) => {
            const rx = toMapX(f.rect.x);
            const ry = toMapY(f.rect.y);
            const rw = Math.max(6, f.rect.w * worldBox.scale);
            const rh = Math.max(6, f.rect.h * worldBox.scale);
            const isCurrent = f.id === activeFrameId;
            return (
              <g key={f.id}>
                <rect
                  x={rx}
                  y={ry}
                  width={rw}
                  height={rh}
                  rx={3}
                  fill={f.color}
                  fillOpacity={isCurrent ? 0.24 : 0.14}
                  stroke={f.color}
                  strokeOpacity={isCurrent ? 0.95 : 0.55}
                  strokeWidth={isCurrent ? 1.3 : 0.9}
                />
                {rw >= 32 && rh >= 16 ? (
                  <text
                    x={rx + 3}
                    y={ry + 9}
                    fontSize={7.5}
                    fontWeight={600}
                    fill={f.color}
                    fillOpacity={0.9}
                    style={{ pointerEvents: "none", userSelect: "none" }}
                  >
                    {f.title.length > Math.floor(rw / 4.5)
                      ? `${f.title.slice(0, Math.max(2, Math.floor(rw / 4.5) - 1))}…`
                      : f.title}
                  </text>
                ) : null}
              </g>
            );
          })}
          {layout.nodes.map((n) => {
            const fill = n.thread.hasPendingApproval
              ? "#fbbf24"
              : n.thread.status === "working"
                ? "#34d399"
                : n.thread.key === focusedKey
                  ? "#38bdf8"
                  : "#94a3b8";
            return (
              <rect
                key={n.thread.key}
                x={toMapX(n.rect.x)}
                y={toMapY(n.rect.y)}
                width={Math.max(3, n.rect.w * worldBox.scale)}
                height={Math.max(2, n.rect.h * worldBox.scale)}
                rx={1}
                fill={fill}
                fillOpacity={n.thread.key === focusedKey ? 1 : 0.85}
              />
            );
          })}
          {worldTerminals.map((r, i) => (
            <rect
              key={`term:${i}`}
              x={toMapX(r.x)}
              y={toMapY(r.y)}
              width={Math.max(3, r.w * worldBox.scale)}
              height={Math.max(2.5, r.h * worldBox.scale)}
              rx={1}
              fill="#10b981"
              fillOpacity={0.75}
            />
          ))}
          {worldPreviews.map((r, i) => (
            <rect
              key={`prev:${i}`}
              x={toMapX(r.x)}
              y={toMapY(r.y)}
              width={Math.max(3, r.w * worldBox.scale)}
              height={Math.max(2.5, r.h * worldBox.scale)}
              rx={1}
              fill="#38bdf8"
              fillOpacity={0.7}
            />
          ))}
          {worldPanels.map((r, i) => (
            <rect
              key={`pnl:${i}`}
              x={toMapX(r.x)}
              y={toMapY(r.y)}
              width={Math.max(3, r.w * worldBox.scale)}
              height={Math.max(2.5, r.h * worldBox.scale)}
              rx={1}
              fill="#a78bfa"
              fillOpacity={0.7}
            />
          ))}
          {worldNotes.map((r, i) => (
            <rect
              key={`note:${i}`}
              x={toMapX(r.x)}
              y={toMapY(r.y)}
              width={Math.max(3, r.w * worldBox.scale)}
              height={Math.max(2, r.h * worldBox.scale)}
              rx={1}
              fill="#f59e0b"
              fillOpacity={0.65}
            />
          ))}
          {quotasTile?.pinned ? (
            <rect
              x={toMapX(quotasTile.x)}
              y={toMapY(quotasTile.y)}
              width={Math.max(4, quotasTile.w * worldBox.scale)}
              height={Math.max(3, quotasTile.h * worldBox.scale)}
              rx={1.5}
              fill="#f43f5e"
              fillOpacity={0.65}
            />
          ) : null}
          <rect
            x={toMapX(viewWorldX)}
            y={toMapY(viewWorldY)}
            width={Math.max(8, viewWorldW * worldBox.scale)}
            height={Math.max(6, viewWorldH * worldBox.scale)}
            rx={2}
            fill="rgba(56,189,248,0.12)"
            stroke="rgba(56,189,248,0.95)"
            strokeWidth={1.3}
          />
        </svg>
      </div>

      {districtsExpanded && layout.frames.length > 0 ? (
        <div className="border-t border-border/50">
          {modeLabel ? (
            <div className="flex items-center justify-between px-2 pt-1 text-[9px] font-semibold uppercase tracking-wider text-muted-foreground/80">
              <span>
                {modeLabel} ({layout.frames.length})
              </span>
              {isFiltered ? (
                <span className="rounded-full bg-primary/15 px-1.5 py-0 font-normal normal-case text-primary">
                  filtered
                </span>
              ) : null}
            </div>
          ) : null}
          <div
            className={cn(
              "space-y-0.5 overflow-y-auto p-1.5 [scrollbar-width:thin]",
              asSheet ? "max-h-60 text-[12px]" : "max-h-28 text-[10px]",
            )}
          >
          {layout.frames.map((frame) => {
            const isCurrent = frame.id === activeFrameId;
            return (
              <button
                key={frame.id}
                type="button"
                onClick={() =>
                  onFocusFrame
                    ? onFocusFrame(frame)
                    : onPanToWorldPoint({
                        x: frame.rect.x + frame.rect.w / 2,
                        y: frame.rect.y + frame.rect.h / 2,
                      })
                }
                className={cn(
                  "flex w-full items-center justify-between gap-1.5 rounded-md text-left transition-colors",
                  asSheet ? "px-2.5 py-2" : "px-1.5 py-1",
                  isCurrent
                    ? "bg-primary/15 font-semibold text-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                title={`Jump to ${frame.title}`}
              >
                <span className="flex min-w-0 items-center gap-1.5">
                  {frame.kind === "subscriptions" ? (
                    <GaugeIcon className="size-3 shrink-0" style={{ color: frame.color }} />
                  ) : (
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: frame.color }}
                    />
                  )}
                  <span className="truncate">{frame.title}</span>
                </span>
                <span className="shrink-0 font-mono text-[9px] opacity-75">
                  {frame.kind === "subscriptions" ? (
                    frame.subtitle ?? "Quotas"
                  ) : (
                    <>
                      {frame.threadKeys.length}
                      {(frame.attachedCount ?? 0) > 0 ? `+${frame.attachedCount}` : ""}
                    </>
                  )}
                </span>
              </button>
            );
          })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
