import { useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import {
  ArchiveIcon,
  CheckCircle2Icon,
  CheckIcon,
  FolderKanbanIcon,
  HomeIcon,
  LayersIcon,
  MonitorIcon,
  PanelLeftIcon,
  PlusIcon,
  SparklesIcon,
} from "lucide-react";

import { dispatchCommandPalette } from "../commandPaletteStore";
import { useSidebar } from "../components/ui/sidebar";
import { useThreadActions } from "../hooks/useThreadActions";
import { cn } from "../lib/utils";
import { BulkActionConfirmModal } from "./BulkActionConfirmModal";
import {
  type BulkEligibilityResult,
  expandGroupFilterIds,
  filterBulkEligibleThreads,
} from "./filterUtils";
import { NeedsYouCard } from "./NeedsYouCard";
import type { CustomThreadItem, HomeWindow } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const HOME_WINDOW_MS: Record<Exclude<HomeWindow, "all">, number> = {
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "3d": 3 * 24 * 60 * 60_000,
};

const HOME_WINDOWS: Array<{ value: HomeWindow; label: string }> = [
  { value: "6h", label: "6h" },
  { value: "24h", label: "24h" },
  { value: "3d", label: "3d" },
  { value: "all", label: "All" },
];

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

function formatAge(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function CustomHomeView() {
  const router = useRouter();
  const { isMobile, toggleSidebar } = useSidebar();
  const { settleThread, archiveThread } = useThreadActions();

  const homeWindow = useCustomWorkspaceStore((s) => s.homeWindow);
  const setHomeWindow = useCustomWorkspaceStore((s) => s.setHomeWindow);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const openSpace = useCustomWorkspaceStore((s) => s.openSpace);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openGroupContextPicker = useCustomWorkspaceStore((s) => s.openGroupContextPicker);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);

  const { environments, allThreads, groupOfThread, effectiveParentByKey } =
    useCustomThreadsData();

  const [showAllMoving, setShowAllMoving] = useState(false);
  const [showAllReview, setShowAllReview] = useState(false);
  const [showAllSpaces, setShowAllSpaces] = useState(false);
  const [sweepResult, setSweepResult] = useState<BulkEligibilityResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const nowMs = Date.now();
  const windowCutoffMs =
    homeWindow === "all" ? 0 : nowMs - HOME_WINDOW_MS[homeWindow];

  const needsYouThreads = useMemo(
    () =>
      allThreads
        .filter((t) => t.status !== "archived" && t.hasPendingApproval)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [allThreads],
  );

  const movingThreads = useMemo(
    () =>
      allThreads
        .filter((t) => t.status === "working" && !t.hasPendingApproval)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [allThreads],
  );

  const reviewThreads = useMemo(
    () =>
      allThreads
        .filter(
          (t) =>
            t.status === "idle" &&
            !t.hasPendingApproval &&
            (homeWindow === "all" || t.updatedAtMs >= windowCutoffMs),
        )
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [allThreads, homeWindow, windowCutoffMs],
  );

  const staleIdleThreads = useMemo(() => {
    if (homeWindow === "all") return [];
    return allThreads.filter(
      (t) =>
        t.status === "idle" &&
        !t.hasPendingApproval &&
        t.updatedAtMs < windowCutoffMs,
    );
  }, [allThreads, homeWindow, windowCutoffMs]);

  const parentsWithWorkingChild = useMemo(() => {
    const workingKeys = new Set(
      allThreads
        .filter((t) => t.status === "working" || t.hasPendingApproval)
        .map((t) => t.key),
    );
    const parents = new Set<string>();
    for (const [childKey, parentKey] of effectiveParentByKey) {
      if (workingKeys.has(childKey)) parents.add(parentKey);
    }
    return parents;
  }, [allThreads, effectiveParentByKey]);

  const topLevelGroups = useMemo(
    () => groups.filter((g) => !g.parentGroupId),
    [groups],
  );

  const spaceStats = useMemo(() => {
    return topLevelGroups.map((group) => {
      const allowed = new Set(expandGroupFilterIds([group.id], groups));
      const members = allThreads.filter((t) => {
        if (t.status === "archived") return false;
        const gid = groupOfThread.get(t.key);
        return gid ? allowed.has(gid) : false;
      });
      const needsCount = members.filter((t) => t.hasPendingApproval).length;
      const workingCount = members.filter((t) => t.status === "working").length;
      const recentCount = members.filter(
        (t) => homeWindow === "all" || t.updatedAtMs >= windowCutoffMs,
      ).length;
      const isActive = needsCount > 0 || workingCount > 0 || recentCount > 0;
      return {
        group,
        totalCount: members.length,
        needsCount,
        workingCount,
        recentCount,
        isActive,
      };
    });
  }, [topLevelGroups, groups, allThreads, groupOfThread, homeWindow, windowCutoffMs]);

  const visibleSpaces = useMemo(() => {
    if (showAllSpaces) return spaceStats;
    const active = spaceStats.filter((s) => s.isActive);
    return active.length > 0 ? active : spaceStats.slice(0, 4);
  }, [spaceStats, showAllSpaces]);

  const openChat = (thread: CustomThreadItem) => {
    closeSurface();
    if (thread.isDemo) {
      setSelectedDemoThreadKey(thread.key);
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: thread.environmentId, threadId: thread.id },
      });
    }
  };

  const quickSettle = async (thread: CustomThreadItem) => {
    if (thread.isDemo) return;
    await settleThread(scopeThreadRef(thread.environmentId as EnvironmentId, thread.id as ThreadId));
  };

  const quickArchive = async (thread: CustomThreadItem) => {
    if (thread.isDemo) return;
    await archiveThread(scopeThreadRef(thread.environmentId as EnvironmentId, thread.id as ThreadId));
  };

  const openStaleSweep = () => {
    const res = filterBulkEligibleThreads(staleIdleThreads, "settle", parentsWithWorkingChild);
    setSweepResult(res);
  };

  const connectedEnvs = environments.filter((e) => e.connected).length;
  const visibleMoving = showAllMoving ? movingThreads : movingThreads.slice(0, 6);
  const visibleReview = showAllReview ? reviewThreads : reviewThreads.slice(0, 6);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Top Bar — quiet hairline chrome */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/45 bg-background/80 px-3 sm:px-6 py-2.5 backdrop-blur-xs">
        <div className="flex items-center gap-2">
          {isMobile ? (
            <button
              type="button"
              onClick={() => toggleSidebar()}
              className="flex size-7 items-center justify-center rounded-full border border-border/60 bg-card/80 text-foreground hover:bg-accent"
              title="Open sidebar"
            >
              <PanelLeftIcon className="size-3.5" />
            </button>
          ) : null}
          <HomeIcon className="size-3.5 text-muted-foreground" />
          <span className="text-[12.5px] font-medium tracking-[-0.01em] text-foreground">Home</span>
          <div className="ml-1 sm:ml-2 inline-flex items-center rounded-full border border-border/55 bg-secondary/35 p-0.5">
            {HOME_WINDOWS.map((w) => (
              <button
                key={w.value}
                type="button"
                onClick={() => setHomeWindow(w.value)}
                className={cn(
                  "rounded-full px-2 py-0.5 font-mono text-[10.5px] tabular-nums transition-colors",
                  homeWindow === w.value
                    ? "bg-card text-foreground font-medium shadow-xs"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {w.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {toast ? (
            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-500">
              {toast}
            </span>
          ) : null}
          <button
            type="button"
            onClick={() => openGroupContextPicker(null)}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-card/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 transition-colors hover:border-border hover:bg-accent hover:text-foreground"
            title="Attach Group Context (Alt+G)"
          >
            <LayersIcon className="size-3 text-muted-foreground" />
            <span className="hidden sm:inline">Attach Group</span>
          </button>
          <button
            type="button"
            onClick={() => {
              closeSurface();
              dispatchCommandPalette({ _tag: "OpenNewThreadIn" });
            }}
            className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1 text-[11px] font-medium text-background transition-opacity hover:opacity-90"
          >
            <PlusIcon className="size-3" />
            <span>New</span>
          </button>
        </div>
      </div>

      {/* Scrollable Main Canvas */}
      <div className="flex-1 overflow-y-auto px-4 py-5 sm:px-8 sm:py-7">
        <div className="mx-auto flex max-w-5xl flex-col gap-6">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left Column: Greeting + Moving + Ready for Review + Active Spaces */}
            <div className="space-y-6 lg:col-span-6">
              <div className="space-y-1">
                <h1
                  className="text-[28px] sm:text-[32px] leading-[1.15] font-normal tracking-[-0.025em] text-foreground"
                  style={{ fontFamily: 'Georgia, "Iowan Old Style", "Newsreader", serif' }}
                >
                  {getGreeting()}
                </h1>
                <p className="text-[12.5px] text-muted-foreground tabular-nums">
                  {needsYouThreads.length} need you · {movingThreads.length} working ·{" "}
                  {reviewThreads.length} ready for review · {connectedEnvs} machine
                  {connectedEnvs === 1 ? "" : "s"} online
                </p>
              </div>

              {/* Moving now */}
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <span>Moving now</span>
                  <span>{movingThreads.length} active</span>
                </div>
                {movingThreads.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-3 py-2.5 text-[11.5px] text-muted-foreground">
                    No agents actively running right now.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {visibleMoving.map((t) => (
                      <button
                        key={t.key}
                        type="button"
                        onClick={() => openChat(t)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-border/45 bg-card/65 px-3 py-2 text-left transition-colors hover:border-border hover:bg-card"
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="size-1.5 shrink-0 animate-pulse rounded-full bg-emerald-400" />
                          <span className="truncate text-[12px] font-medium text-foreground">
                            {t.title}
                          </span>
                        </span>
                        <span className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[10.5px] text-muted-foreground tabular-nums">
                          <MonitorIcon className="size-2.5 opacity-60" />
                          <span>{t.environmentLabel}</span>
                          <span>· {formatAge(t.updatedAtMs)}</span>
                        </span>
                      </button>
                    ))}
                    {movingThreads.length > 6 ? (
                      <button
                        type="button"
                        onClick={() => setShowAllMoving((v) => !v)}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showAllMoving
                          ? "Show fewer"
                          : `Show all ${movingThreads.length} working`}
                      </button>
                    ) : null}
                  </div>
                )}
              </section>

              {/* Ready for review (idle within window) */}
              <section className="space-y-2">
                <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
                  <span>
                    Ready for review {homeWindow === "all" ? "" : `(last ${homeWindow})`}
                  </span>
                  <span>{reviewThreads.length} idle</span>
                </div>
                {reviewThreads.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-border/70 px-3 py-2.5 text-[11.5px] text-muted-foreground">
                    No idle threads in this window.
                  </p>
                ) : (
                  <div className="space-y-1.5">
                    {visibleReview.map((t) => (
                      <div
                        key={t.key}
                        className="group flex items-center justify-between gap-2 rounded-lg border border-border/45 bg-card/65 px-3 py-1.5 transition-colors hover:border-border hover:bg-card"
                      >
                        <button
                          type="button"
                          onClick={() => openChat(t)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left"
                        >
                          <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/50" />
                          <span className="truncate text-[12px] font-medium text-foreground">
                            {t.title}
                          </span>
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                            {t.environmentLabel} · {formatAge(t.updatedAtMs)}
                          </span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void quickSettle(t)}
                            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2 py-0.5 text-[10.5px] font-medium text-foreground/80 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/15 hover:text-emerald-500"
                            title="Mark settled"
                          >
                            <CheckIcon className="size-3" />
                            <span className="hidden sm:inline">Settle</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void quickArchive(t)}
                            className="inline-flex items-center rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                            title="Archive thread"
                          >
                            <ArchiveIcon className="size-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {reviewThreads.length > 6 ? (
                      <button
                        type="button"
                        onClick={() => setShowAllReview((v) => !v)}
                        className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                      >
                        {showAllReview
                          ? "Show fewer"
                          : `Show all ${reviewThreads.length} ready for review`}
                      </button>
                    ) : null}
                  </div>
                )}
              </section>

              {/* Active Spaces */}
              {spaceStats.length > 0 ? (
                <section className="space-y-2">
                  <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
                    <span>Active Spaces</span>
                    {spaceStats.length > visibleSpaces.length || showAllSpaces ? (
                      <button
                        type="button"
                        onClick={() => setShowAllSpaces((v) => !v)}
                        className="font-medium normal-case text-muted-foreground hover:text-foreground"
                      >
                        {showAllSpaces ? "Active only" : `All spaces (${spaceStats.length})`}
                      </button>
                    ) : null}
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {visibleSpaces.map((s) => (
                      <button
                        key={s.group.id}
                        type="button"
                        onClick={() => openSpace(s.group.id)}
                        className="flex flex-col gap-0.5 rounded-lg border border-border bg-card p-2.5 text-left transition-colors hover:border-ring/60 hover:bg-accent/30"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: s.group.color }}
                          />
                          <span className="truncate text-[12px] font-semibold text-foreground">
                            {s.group.name}
                          </span>
                        </div>
                        <span className="text-[10.5px] text-muted-foreground">
                          {s.needsCount > 0 ? `${s.needsCount} need you · ` : ""}
                          {s.workingCount > 0
                            ? `${s.workingCount} active`
                            : `${s.totalCount} thread${s.totalCount === 1 ? "" : "s"}`}
                        </span>
                      </button>
                    ))}
                  </div>
                </section>
              ) : null}
            </div>

            {/* Right Column: Needs You */}
            <div className="space-y-3 lg:col-span-6">
              <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
                <span>Needs you ({needsYouThreads.length})</span>
                <span>Inline actions</span>
              </div>

              {needsYouThreads.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border bg-card/40 px-5 py-10 text-center">
                  <CheckCircle2Icon className="size-6 text-emerald-500/80" />
                  <p className="text-[13px] font-medium text-foreground">
                    All clear — nothing blocked on you
                  </p>
                  <p className="max-w-xs text-[11.5px] text-muted-foreground">
                    Live approvals and agent questions across all linked machines will appear here
                    as soon as they need your input.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {needsYouThreads.map((t) => {
                    const gid = groupOfThread.get(t.key);
                    const grp = gid ? groupMap.get(gid) : null;
                    return (
                      <NeedsYouCard
                        key={t.key}
                        thread={t}
                        groupName={grp?.name ?? null}
                        groupColor={grp?.color ?? null}
                        onOpenChat={openChat}
                      />
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Quiet Stale-Idle Sweep Strip */}
          {staleIdleThreads.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/70 bg-secondary/40 px-4 py-2.5 text-[11.5px]">
              <span className="inline-flex items-center gap-2 text-muted-foreground">
                <SparklesIcon className="size-3.5 text-amber-400" />
                <span>
                  <strong className="font-medium text-foreground">
                    {staleIdleThreads.length}
                  </strong>{" "}
                  idle {staleIdleThreads.length === 1 ? "thread" : "threads"} older than{" "}
                  {homeWindow} (pinned & active threads are always protected)
                </span>
              </span>
              <button
                type="button"
                onClick={openStaleSweep}
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
              >
                <FolderKanbanIcon className="size-3" />
                Review & Settle…
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <BulkActionConfirmModal
        action={sweepResult ? "settle" : null}
        result={sweepResult}
        onClose={() => setSweepResult(null)}
        onComplete={(summary) => {
          setToast(summary);
          setTimeout(() => setToast(null), 3000);
        }}
      />
    </div>
  );
}
