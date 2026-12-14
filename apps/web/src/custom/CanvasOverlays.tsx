import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  settlePromise,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { refreshUsageLimits } from "@t3tools/client-runtime/state/usage";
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
  CpuIcon,
  ExternalLinkIcon,
  FileDiffIcon,
  GaugeIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  HardDriveIcon,
  HelpCircleIcon,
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
import { UsageLimitsSection } from "../components/usage/UsageLimitsPooled";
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
  CanvasLayoutResult,
  CanvasStickyNote,
  CanvasWebPreview,
  Point,
} from "./canvasLayout";
import type { CustomEnvironmentItem, CustomThreadItem } from "./types";
import { useOptInGpuMonitor } from "./CanvasPanels";

const IDLE_HOST_RESOURCES_ATOM = Atom.make(
  AsyncResult.initial<HostResourcesSnapshot, never>(),
).pipe(Atom.withLabel("custom-canvas:host-resources:idle"));

const EMPTY_HIDDEN_PROVIDERS: ReadonlySet<UsageProviderKind> = new Set();
const EMPTY_ACCESS_PROMPTS: ReadonlyArray<never> = [];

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
}: {
  environments: readonly CustomEnvironmentItem[];
  allThreads: readonly CustomThreadItem[];
  filteredEnvIds: readonly string[];
  onToggleEnvFilter: (envId: string) => void;
  onClose: () => void;
}) {
  return (
    <div
      data-canvas-interactive
      className="absolute right-0 top-9 z-40 w-80 rounded-xl border border-border bg-popover p-2.5 shadow-2xl"
    >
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
      <div className="max-h-80 space-y-1.5 overflow-y-auto [scrollbar-width:thin]">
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
  onOpenFullUsage,
  onClose,
}: {
  onOpenFullUsage: () => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"limits" | "activity">("limits");
  const [activityDays, setActivityDays] = useState<1 | 7 | 30>(7);
  const [limitsNow, setLimitsNow] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  const presentations = useAtomValue(environmentPresentations.presentationsAtom);
  const refreshProviders = useAtomCommand(serverEnvironment.refreshProviders, {
    reportFailure: false,
  });

  const handleRefreshLimits = async () => {
    if (refreshing) return;
    setRefreshing(true);
    await settlePromise(() =>
      Promise.all(
        Array.from(presentations, ([environmentId, presentation]) => {
          if (presentation.connection.phase === "connected" && presentation.serverConfig !== null) {
            return refreshUsageLimits(
              environmentId,
              () =>
                refreshProviders({
                  environmentId,
                  input: { limitsOnly: true, fresh: true },
                }),
              false,
            );
          }
          return undefined;
        }),
      ),
    );
    setLimitsNow(Date.now());
    setRefreshing(false);
  };

  return (
    <div
      data-canvas-interactive
      className="absolute right-0 top-9 z-40 w-[390px] max-w-[92vw] rounded-xl border border-border bg-popover p-3 shadow-2xl"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold">
          <GaugeIcon className="size-3.5 text-primary" />
          <span>Usage &amp; Quotas</span>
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
          {tab === "limits" ? (
            <button
              type="button"
              onClick={() => void handleRefreshLimits()}
              disabled={refreshing}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-50"
              title="Refresh provider quotas"
            >
              <RefreshCwIcon className={cn("size-3", refreshing && "animate-spin")} />
            </button>
          ) : null}
          <button
            type="button"
            onClick={onClose}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </div>

      {tab === "limits" ? (
        <div className="max-h-80 overflow-y-auto pr-0.5 [scrollbar-width:thin]">
          <UsageLimitsSection
            now={limitsNow}
            accessPrompts={EMPTY_ACCESS_PROMPTS}
          />
        </div>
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

      <div className="mt-2.5 flex items-center justify-end border-t border-border/60 pt-2">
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
  camera,
  viewportSize,
  focusedKey,
  onPanToWorldPoint,
}: {
  layout: CanvasLayoutResult;
  notes: readonly CanvasStickyNote[];
  previews: readonly CanvasWebPreview[];
  camera: { x: number; y: number; zoom: number };
  viewportSize: { w: number; h: number };
  focusedKey: string | null;
  onPanToWorldPoint: (worldPt: Point) => void;
}) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  const MAP_W = 168;
  const MAP_H = 104;
  const PAD = 10;

  // Compute full world bounding box covering frames, nodes, notes, previews, and current viewport
  const viewWorldX = -camera.x / camera.zoom;
  const viewWorldY = -camera.y / camera.zoom;
  const viewWorldW = viewportSize.w / camera.zoom;
  const viewWorldH = viewportSize.h / camera.zoom;

  const worldBox = useMemo(() => {
    let minX = layout.bounds.x;
    let minY = layout.bounds.y;
    let maxX = layout.bounds.x + layout.bounds.w;
    let maxY = layout.bounds.y + layout.bounds.h;
    for (const n of notes) {
      minX = Math.min(minX, n.x);
      minY = Math.min(minY, n.y);
      maxX = Math.max(maxX, n.x + n.w);
      maxY = Math.max(maxY, n.y + n.h);
    }
    for (const p of previews) {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x + p.w);
      maxY = Math.max(maxY, p.y + p.h);
    }
    // Include current viewport gently so the indicator stays visible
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
  }, [layout.bounds, notes, previews, viewWorldX, viewWorldY, viewWorldW, viewWorldH]);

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

  return (
    <div
      ref={mapRef}
      data-canvas-interactive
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
      className="relative overflow-hidden rounded-xl border border-border/70 bg-popover/88 shadow-lg backdrop-blur cursor-crosshair"
      style={{ width: MAP_W, height: MAP_H }}
      title="Minimap — click or drag to jump (m to hide)"
    >
      <svg width={MAP_W} height={MAP_H} className="block">
        {/* Frames */}
        {layout.frames.map((f) => (
          <rect
            key={f.id}
            x={toMapX(f.rect.x)}
            y={toMapY(f.rect.y)}
            width={Math.max(4, f.rect.w * worldBox.scale)}
            height={Math.max(4, f.rect.h * worldBox.scale)}
            rx={2}
            fill={f.color}
            fillOpacity={0.12}
            stroke={f.color}
            strokeOpacity={0.45}
            strokeWidth={0.8}
          />
        ))}
        {/* Thread nodes */}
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
        {/* Sticky notes */}
        {notes.map((n) => (
          <rect
            key={n.id}
            x={toMapX(n.x)}
            y={toMapY(n.y)}
            width={Math.max(3, n.w * worldBox.scale)}
            height={Math.max(2, n.h * worldBox.scale)}
            rx={1}
            fill="#f59e0b"
            fillOpacity={0.65}
          />
        ))}
        {/* Web previews */}
        {previews.map((p) => (
          <rect
            key={p.id}
            x={toMapX(p.x)}
            y={toMapY(p.y)}
            width={Math.max(3, p.w * worldBox.scale)}
            height={Math.max(2, p.h * worldBox.scale)}
            rx={1}
            fill="#38bdf8"
            fillOpacity={0.55}
          />
        ))}
        {/* Current viewport rectangle */}
        <rect
          x={toMapX(viewWorldX)}
          y={toMapY(viewWorldY)}
          width={Math.max(8, viewWorldW * worldBox.scale)}
          height={Math.max(6, viewWorldH * worldBox.scale)}
          rx={2}
          fill="rgba(56,189,248,0.12)"
          stroke="rgba(56,189,248,0.9)"
          strokeWidth={1.2}
        />
      </svg>
    </div>
  );
}
