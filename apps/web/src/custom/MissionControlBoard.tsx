import { useMemo } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  ClockIcon,
  CornerDownRightIcon,
  LayoutGridIcon,
  MonitorIcon,
  PinIcon,
  XIcon,
} from "lucide-react";

import { cn } from "../lib/utils";
import type { CustomThreadItem, TimeWindowFilter } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const TIME_WINDOW_MS: Record<Exclude<TimeWindowFilter, "all">, number> = {
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

function formatRel(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function MissionControlBoard() {
  const router = useRouter();
  const open = useCustomWorkspaceStore((s) => s.missionControlOpen);
  const setOpen = useCustomWorkspaceStore((s) => s.setMissionControlOpen);
  const filters = useCustomWorkspaceStore((s) => s.filters);
  const setFilter = useCustomWorkspaceStore((s) => s.setFilter);
  const resetFilters = useCustomWorkspaceStore((s) => s.resetFilters);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const labels = useCustomWorkspaceStore((s) => s.labels);
  const threadLabels = useCustomWorkspaceStore((s) => s.threadLabels);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);
  const cycleDemoThreadStatus = useCustomWorkspaceStore((s) => s.cycleDemoThreadStatus);

  const { environments, allThreads, groupOfThread, childCountByParent } = useCustomThreadsData();

  const labelById = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const visibleThreads = useMemo(() => {
    return allThreads.filter((t) => {
      if (t.status === "archived" && filters.status !== "archived") return false;
      if (filters.environmentId !== "all" && t.environmentId !== filters.environmentId) return false;
      if (filters.groupId !== "all") {
        const gid = groupOfThread.get(t.key) ?? null;
        if (filters.groupId === "ungrouped" && gid !== null) return false;
        if (filters.groupId !== "ungrouped" && gid !== filters.groupId) return false;
      }
      if (filters.labelId !== "all" && !(threadLabels[t.key] ?? []).includes(filters.labelId)) {
        return false;
      }
      if (filters.timeWindow !== "all") {
        const cutoff = Date.now() - TIME_WINDOW_MS[filters.timeWindow];
        if (t.updatedAtMs < cutoff) return false;
      }
      return true;
    });
  }, [allThreads, filters, groupOfThread, threadLabels]);

  const columns = useMemo(() => {
    const needsApproval = visibleThreads.filter((t) => t.hasPendingApproval);
    const working = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "working");
    const idle = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "idle");
    const settled = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "settled");
    return [
      {
        id: "approval",
        title: "Needs Approval",
        accent: "text-amber-400",
        dot: "bg-amber-400",
        items: needsApproval,
      },
      {
        id: "working",
        title: "Working",
        accent: "text-emerald-400",
        dot: "bg-emerald-400",
        items: working,
      },
      {
        id: "idle",
        title: "Idle / Ready",
        accent: "text-sky-400",
        dot: "bg-sky-400",
        items: idle,
      },
      {
        id: "settled",
        title: "Settled",
        accent: "text-muted-foreground",
        dot: "bg-muted-foreground/50",
        items: settled,
      },
    ];
  }, [visibleThreads]);

  if (!open) return null;

  const jumpToThread = (t: CustomThreadItem) => {
    if (t.isDemo) {
      setSelectedDemoThreadKey(t.key);
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: t.environmentId, threadId: t.id },
      });
    }
    setOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background/95 backdrop-blur-md"
      role="dialog"
      aria-label="Mission Control Board"
    >
      {/* Top bar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border/60 px-5 py-3">
        <div className="flex items-center gap-2">
          <LayoutGridIcon className="size-4 text-primary" />
          <h2 className="text-sm font-semibold tracking-tight">Mission Control</h2>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
            {visibleThreads.length} threads
          </span>
        </div>

        {/* Quick cross-env & group & time filters */}
        <div className="ml-auto flex flex-wrap items-center gap-1.5 text-[11px]">
          <select
            value={filters.groupId}
            onChange={(e) => setFilter("groupId", e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1 text-[11px]"
          >
            <option value="all">All groups</option>
            <option value="ungrouped">Ungrouped</option>
            {groups.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>

          <select
            value={filters.environmentId}
            onChange={(e) => setFilter("environmentId", e.target.value)}
            className="rounded-md border border-border bg-background px-2 py-1 text-[11px]"
          >
            <option value="all">All environments</option>
            {environments.map((e) => (
              <option key={e.id} value={e.id}>
                {e.label}
              </option>
            ))}
          </select>

          <div className="flex items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5">
            <ClockIcon className="mx-1 size-3 text-muted-foreground" />
            {(["all", "1h", "6h", "24h", "7d"] as const).map((tw) => (
              <button
                key={tw}
                type="button"
                onClick={() => setFilter("timeWindow", tw)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10.5px] font-medium",
                  filters.timeWindow === tw
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {tw === "all" ? "Any" : tw}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="rounded-md border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Reset
          </button>

          <button
            type="button"
            onClick={() => setOpen(false)}
            className="ml-1 inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-[11px] font-medium hover:bg-accent"
            title="Close (Esc or Alt+B)"
          >
            <XIcon className="size-3.5" />
            Esc
          </button>
        </div>
      </div>

      {/* Kanban Columns */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-auto p-4 md:grid-cols-2 xl:grid-cols-4">
        {columns.map((col) => (
          <div
            key={col.id}
            className="flex min-h-0 flex-col rounded-xl border border-border/60 bg-muted/20"
          >
            <div className="flex items-center justify-between border-b border-border/50 px-3 py-2.5">
              <div className="flex items-center gap-2">
                <span className={cn("size-2 rounded-full", col.dot)} />
                <span className={cn("text-xs font-semibold", col.accent)}>{col.title}</span>
              </div>
              <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                {col.items.length}
              </span>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-2.5">
              {col.items.length === 0 ? (
                <div className="py-8 text-center text-[11.5px] text-muted-foreground/60">
                  Nothing here
                </div>
              ) : (
                col.items.map((t) => {
                  const grp = groupById.get(groupOfThread.get(t.key) ?? "");
                  const childCount = childCountByParent.get(t.key) ?? 0;
                  const tLabels = (threadLabels[t.key] ?? [])
                    .map((id) => labelById.get(id))
                    .filter((x): x is NonNullable<typeof x> => Boolean(x));
                  return (
                    <div
                      key={t.key}
                      onClick={() => jumpToThread(t)}
                      className="group cursor-pointer rounded-lg border border-border/60 bg-card p-3 transition-all hover:border-primary/50 hover:shadow-sm"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          {t.pinned ? <PinIcon className="size-3 text-amber-400" /> : null}
                          {t.hasPendingApproval ? (
                            <AlertCircleIcon className="size-3.5 text-amber-400" />
                          ) : t.status === "settled" ? (
                            <CheckCircle2Icon className="size-3.5 text-muted-foreground" />
                          ) : null}
                          <span className="text-[12.5px] font-medium leading-snug">
                            {t.title}
                          </span>
                        </div>
                        <span className="shrink-0 text-[10px] tabular-nums text-muted-foreground">
                          {formatRel(t.updatedAtMs)}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                          <MonitorIcon className="size-2.5" />
                          {t.environmentLabel}
                        </span>
                        <span className="text-[10px] text-muted-foreground/80">
                          {t.projectName}
                        </span>
                        {grp ? (
                          <span className="inline-flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 text-[10px] text-foreground/80">
                            <span
                              className="size-1.5 rounded-full"
                              style={{ backgroundColor: grp.color }}
                            />
                            {grp.name}
                          </span>
                        ) : null}
                        {childCount > 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-[10px] text-muted-foreground">
                            <CornerDownRightIcon className="size-2.5" />
                            {childCount}
                          </span>
                        ) : null}
                      </div>

                      {tLabels.length > 0 || t.isDemo ? (
                        <div className="mt-2 flex items-center justify-between gap-1">
                          <div className="flex flex-wrap gap-1">
                            {tLabels.map((lbl) => (
                              <span
                                key={lbl.id}
                                className="rounded-full px-1.5 py-0.25 text-[9.5px] font-medium"
                                style={{
                                  backgroundColor: `${lbl.color}22`,
                                  color: lbl.color,
                                }}
                              >
                                {lbl.name}
                              </span>
                            ))}
                          </div>
                          {t.isDemo ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                cycleDemoThreadStatus(t.key);
                              }}
                              className="rounded border border-border px-1.5 py-0.5 text-[9.5px] text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 hover:bg-accent hover:text-foreground"
                            >
                              Move →
                            </button>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
