import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ArchiveIcon,
  CheckCircle2Icon,
  ClockIcon,
  CornerDownRightIcon,
  LayoutGridIcon,
  MonitorIcon,
  PinIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";

import { cn } from "../lib/utils";
import { BulkActionConfirmModal } from "./BulkActionConfirmModal";
import { MultiSelectDropdown } from "./MultiSelectDropdown";
import {
  type BulkEligibilityResult,
  buildHierarchicalGroupOptions,
  expandGroupFilterIds,
  filterBulkEligibleThreads,
  getLabelBadgeStyle,
  matchesStatusFilter,
  matchesTimeWindow,
} from "./filterUtils";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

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
  const toggleArrayFilter = useCustomWorkspaceStore((s) => s.toggleArrayFilter);
  const toggleStatusFilter = useCustomWorkspaceStore((s) => s.toggleStatusFilter);
  const setCustomHours = useCustomWorkspaceStore((s) => s.setCustomHours);
  const resetFilters = useCustomWorkspaceStore((s) => s.resetFilters);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const labels = useCustomWorkspaceStore((s) => s.labels);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);
  const cycleDemoThreadStatus = useCustomWorkspaceStore((s) => s.cycleDemoThreadStatus);

  const {
    environments,
    allThreads,
    groupOfThread,
    effectiveParentByKey,
    effectiveLabelsOfThread,
    childCountByParent,
  } = useCustomThreadsData();

  const [bulkConfirm, setBulkConfirm] = useState<{
    action: "settle" | "archive";
    result: BulkEligibilityResult;
  } | null>(null);
  const [boardNotice, setBoardNotice] = useState<string | null>(null);

  const labelById = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const parentsWithWorkingChild = useMemo(() => {
    const s = new Set<string>();
    for (const t of allThreads) {
      if (t.status === "working" || t.hasPendingApproval) {
        const parent = effectiveParentByKey.get(t.key);
        if (parent) s.add(parent);
      }
    }
    return s;
  }, [allThreads, effectiveParentByKey]);

  const distinctProjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of allThreads) {
      map.set(t.projectId, t.projectName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allThreads]);

  const visibleThreads = useMemo(() => {
    const nowMs = Date.now();
    const q = filters.query.trim().toLowerCase();

    return allThreads.filter((t) => {
      if (filters.statuses.length === 0) {
        if (t.status === "archived") return false;
      } else if (!matchesStatusFilter(t.status, filters.statuses)) {
        return false;
      }
      if (filters.environmentIds.length > 0 && !filters.environmentIds.includes(t.environmentId)) {
        return false;
      }
      if (filters.projectIds.length > 0 && !filters.projectIds.includes(t.projectId)) {
        return false;
      }
      if (filters.groupIds.length > 0) {
        const expanded = expandGroupFilterIds(filters.groupIds, groups);
        const gid = groupOfThread.get(t.key) ?? null;
        const matchesUngrouped = gid === null && expanded.has("ungrouped");
        const matchesGroup = gid !== null && expanded.has(gid);
        if (!matchesUngrouped && !matchesGroup) return false;
      }
      const tLabelIds = effectiveLabelsOfThread.get(t.key) ?? [];
      if (
        filters.labelIds.length > 0 &&
        !filters.labelIds.some((lid) => tLabelIds.includes(lid))
      ) {
        return false;
      }
      if (
        !matchesTimeWindow(
          t.updatedAtMs,
          filters.timeWindow,
          filters.customHours,
          filters.timeDirection,
          nowMs,
          t.status === "working",
        )
      ) {
        return false;
      }
      if (q) {
        const lblText = tLabelIds.map((id) => labelById.get(id)?.name ?? "").join(" ");
        const grpName = groupById.get(groupOfThread.get(t.key) ?? "")?.name ?? "";
        const hay = `${t.title} ${t.environmentLabel} ${t.deviceLabel} ${t.projectName} ${t.branch ?? ""} ${lblText} ${grpName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allThreads, filters, groupOfThread, effectiveLabelsOfThread, labelById, groupById]);

  const bulkSettle = useMemo(
    () => filterBulkEligibleThreads(visibleThreads, "settle", parentsWithWorkingChild),
    [visibleThreads, parentsWithWorkingChild],
  );
  const bulkArchive = useMemo(
    () => filterBulkEligibleThreads(visibleThreads, "archive", parentsWithWorkingChild),
    [visibleThreads, parentsWithWorkingChild],
  );

  const columns = useMemo(() => {
    const needsApproval = visibleThreads.filter((t) => t.hasPendingApproval);
    const working = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "working");
    const idle = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "idle");
    const settled = visibleThreads.filter((t) => !t.hasPendingApproval && t.status === "settled");
    return [
      {
        id: "approval",
        title: "Needs Approval",
        accent: "text-amber-500",
        dot: "bg-amber-400",
        items: needsApproval,
      },
      {
        id: "working",
        title: "Working",
        accent: "text-emerald-500",
        dot: "bg-emerald-400",
        items: working,
      },
      {
        id: "idle",
        title: "Idle / Ready",
        accent: "text-sky-500",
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

  return createPortal(
    <div
      className="fixed inset-0 z-[9990] flex flex-col bg-background/95 backdrop-blur-md [-webkit-app-region:no-drag]"
      role="dialog"
      aria-label="Mission Control Board"
    >
      {/* Top bar — full filter parity with sidebar, wraps cleanly */}
      <div className="space-y-2 border-b border-border/60 px-5 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-2">
            <LayoutGridIcon className="size-4 text-primary" />
            <h2 className="text-sm font-semibold tracking-tight">Mission Control</h2>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground">
              {visibleThreads.length} threads
            </span>
          </div>

          <div className="relative ml-2 min-w-44 flex-1 max-w-xs">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilter("query", e.target.value)}
              placeholder="Search threads, labels, projects…"
              className="w-full rounded-md border border-border bg-background py-1 pr-2 pl-6.5 text-[11px] focus:border-primary focus:outline-none"
            />
          </div>

          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            {boardNotice ? (
              <span className="rounded-md bg-primary/15 px-2 py-1 text-[11px] font-medium text-primary">
                {boardNotice}
              </span>
            ) : null}
            {bulkSettle.eligible.length > 0 ? (
              <button
                type="button"
                onClick={() => setBulkConfirm({ action: "settle", result: bulkSettle })}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                title="Review and settle matching non-pinned, non-working threads"
              >
                <CheckCircle2Icon className="size-3 text-primary" />
                Settle {bulkSettle.eligible.length}
              </button>
            ) : null}
            {bulkArchive.eligible.length > 0 ? (
              <button
                type="button"
                onClick={() => setBulkConfirm({ action: "archive", result: bulkArchive })}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
                title="Review and archive matching non-pinned, non-working threads"
              >
                <ArchiveIcon className="size-3 text-amber-500" />
                Archive {bulkArchive.eligible.length}
              </button>
            ) : null}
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
              className="inline-flex items-center gap-1 rounded-md bg-muted px-2.5 py-1 text-[11px] font-medium hover:bg-accent"
              title="Close (Esc or Alt+B)"
            >
              <XIcon className="size-3.5" />
              Esc
            </button>
          </div>
        </div>

        {/* Filter controls row — all multi-select dropdowns */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <MultiSelectDropdown
            placeholder="All environments"
            pluralNoun="envs"
            options={environments.map((e) => ({
              id: e.id,
              label: e.label,
              dotColor: e.connected ? "#34d399" : "#94a3b8",
            }))}
            selectedIds={filters.environmentIds}
            onToggle={(id) => toggleArrayFilter("environmentIds", id)}
            onClear={() => setFilter("environmentIds", [])}
            className="min-w-32 px-2 py-1 text-[11px]"
          />

          <MultiSelectDropdown
            placeholder="All groups"
            pluralNoun="groups"
            options={[
              { id: "ungrouped", label: "Ungrouped" },
              ...buildHierarchicalGroupOptions(groups),
            ]}
            selectedIds={filters.groupIds}
            onToggle={(id) => toggleArrayFilter("groupIds", id)}
            onClear={() => setFilter("groupIds", [])}
            className="min-w-28 px-2 py-1 text-[11px]"
          />

          <MultiSelectDropdown
            placeholder="All projects"
            pluralNoun="projects"
            options={distinctProjects.map((p) => ({ id: p.id, label: p.name }))}
            selectedIds={filters.projectIds}
            onToggle={(id) => toggleArrayFilter("projectIds", id)}
            onClear={() => setFilter("projectIds", [])}
            className="min-w-28 px-2 py-1 text-[11px]"
          />

          <MultiSelectDropdown
            placeholder="All labels"
            pluralNoun="labels"
            options={labels.map((l) => ({ id: l.id, label: `#${l.name}`, dotColor: l.color }))}
            selectedIds={filters.labelIds}
            onToggle={(id) => toggleArrayFilter("labelIds", id)}
            onClear={() => setFilter("labelIds", [])}
            className="min-w-28 px-2 py-1 text-[11px]"
          />

          {/* Multi-select Status toggles */}
          <div className="flex items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5">
            <button
              type="button"
              onClick={() => setFilter("statuses", [])}
              className={cn(
                "rounded px-1.5 py-0.5 text-[10.5px] font-medium",
                filters.statuses.length === 0
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              All
            </button>
            {(["working", "idle", "settled", "archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => toggleStatusFilter(st)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10.5px] font-medium capitalize",
                  filters.statuses.includes(st)
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Time window + Last/Older than + Custom hours input */}
          <div className="flex flex-wrap items-center gap-0.5 rounded-md border border-border bg-muted/40 p-0.5">
            <ClockIcon className="mx-1 size-3 text-muted-foreground" />
            <div
              className={cn(
                "mr-1 inline-flex rounded border border-border/60 bg-background/80 p-0.5 text-[10px]",
                filters.timeWindow === "all" && "opacity-60",
              )}
            >
              <button
                type="button"
                onClick={() => setFilter("timeDirection", "within")}
                className={cn(
                  "rounded px-1.5 py-0.25 font-medium",
                  filters.timeDirection === "within"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Last
              </button>
              <button
                type="button"
                onClick={() => setFilter("timeDirection", "older")}
                className={cn(
                  "rounded px-1.5 py-0.25 font-medium",
                  filters.timeDirection === "older"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                Older than
              </button>
            </div>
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
            <input
              type="text"
              value={filters.customHours}
              onChange={(e) => setCustomHours(e.target.value)}
              onFocus={() => {
                if (filters.customHours.trim()) setFilter("timeWindow", "custom");
              }}
              placeholder="hrs…"
              title="Custom time window in hours (e.g. 3, 72, or 30m / 3d)"
              className={cn(
                "ml-0.5 w-14 rounded border px-1.5 py-0.5 text-[10.5px] tabular-nums focus:border-primary focus:outline-none",
                filters.timeWindow === "custom" && filters.customHours.trim()
                  ? "border-primary bg-primary/15 text-primary font-medium"
                  : "border-border/70 bg-background text-foreground",
              )}
            />
          </div>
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
                  const tLabels = (effectiveLabelsOfThread.get(t.key) ?? [])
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
                                className="rounded-full border px-1.5 py-0.25 text-[9.5px] font-semibold shadow-2xs"
                                style={getLabelBadgeStyle(lbl.color)}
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
      <BulkActionConfirmModal
        action={bulkConfirm?.action ?? null}
        result={bulkConfirm?.result ?? null}
        onClose={() => setBulkConfirm(null)}
        onComplete={(summary) => {
          setBoardNotice(summary);
          setTimeout(() => setBoardNotice(null), 3200);
        }}
      />
    </div>,
    document.body,
  );
}
