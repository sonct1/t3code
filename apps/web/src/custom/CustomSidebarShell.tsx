import { useEffect, useMemo, useState } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  ArchiveIcon,
  BookmarkIcon,
  StickyNoteIcon,
  ArrowRightLeftIcon,
  CopyIcon,
  ExternalLinkIcon,
  BellOffIcon,
  FolderInputIcon,
  MailOpenIcon,
  PencilIcon,
  RefreshCwIcon,
  Trash2Icon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsUpDownIcon,
  FolderIcon,
  CircleDotIcon,
  ClockIcon,
  CornerDownRightIcon,
  DownloadIcon,
  FilterIcon,
  FolderKanbanIcon,
  LayersIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagIcon,
  UploadIcon,
  XIcon,
} from "lucide-react";

import { useConnectedEnvironmentIds, useEnvironments } from "../state/environments";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useThreadActions } from "../hooks/useThreadActions";
import { openThreadPopout } from "../threadPopoutStore";
import { openThreadHandoffDialog } from "../state/threadHandoff";
import { openThreadWorkspaceDialog } from "../state/threadWorkspace";
import { threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { useProjects, useThreadShells } from "../state/entities";
import ThreadSidebar from "../components/Sidebar";
import type { SidebarRouteReveal } from "../components/sidebar/routeReveal";
import { cn } from "../lib/utils";
import { createInitialDemoEnvironments } from "./demoData";
import type {
  CustomEnvironmentItem,
  CustomThreadItem,
  CustomThreadStatus,
  TimeWindowFilter,
} from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

const TIME_WINDOW_MS: Record<Exclude<TimeWindowFilter, "all">, number> = {
  "1h": 60 * 60_000,
  "6h": 6 * 60 * 60_000,
  "24h": 24 * 60 * 60_000,
  "7d": 7 * 24 * 60 * 60_000,
};

function formatRelativeTime(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  return `${days}d`;
}

function deriveRealStatus(shell: ReturnType<typeof useThreadShells>[number]): CustomThreadStatus {
  if (shell.archivedAt) return "archived";
  const runState = shell.latestRun?.status;
  const isWorking =
    shell.remoteWorking === true ||
    runState === "running" ||
    runState === "starting" ||
    (shell.runningSubagentCount ?? 0) > 0;
  if (isWorking) return "working";
  if (shell.settledOverride === "settled" || (shell.settledAt && shell.settledOverride !== "active")) {
    return "settled";
  }
  return "idle";
}

function StatusDot({
  status,
  hasPendingApproval,
}: {
  status: CustomThreadStatus;
  hasPendingApproval?: boolean;
}) {
  if (hasPendingApproval) {
    return (
      <span
        className="inline-block size-2 shrink-0 rounded-full bg-amber-400 ring-2 ring-amber-400/25"
        title="Waiting for approval"
      />
    );
  }
  if (status === "working") {
    return (
      <span className="relative flex size-2 shrink-0" title="Working">
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
        <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
      </span>
    );
  }
  if (status === "settled") {
    return <CheckCircle2Icon className="size-3 shrink-0 text-muted-foreground/60" />;
  }
  if (status === "archived") {
    return <ArchiveIcon className="size-3 shrink-0 text-muted-foreground/45" />;
  }
  return <span className="inline-block size-1.5 shrink-0 rounded-full bg-muted-foreground/45" />;
}

export function CustomSidebarShell({ routeReveal }: { routeReveal: SidebarRouteReveal }) {
  const router = useRouter();
  const {
    pinThread,
    unpinThread,
    settleThread,
    unsettleThread,
    snoozeThread,
    markThreadUnread,
    setThreadAutoSettle,
    archiveThread,
    deleteThread,
  } = useThreadActions();
  const updateThreadMetadata = useOrchestrationCommand(threadEnvironment.updateMetadata, {
    reportFailure: false,
  });
  const regenerateThreadTitle = useOrchestrationCommand(threadEnvironment.regenerateTitle, {
    reportFailure: false,
  });
  const location = useLocation();

  const {
    sidebarMode,
    demoMode,
    filtersExpanded,
    selectedDemoThreadKey,
    filters,
    groups,
    labels,
    threadLabels,
    parentByThreadKey,
    collapsedParents,
    collapsedSections,
    pinnedOverrides,
    demoThreads,
    setSidebarMode,
    setDemoMode,
    setFiltersExpanded,
    setSelectedDemoThreadKey,
    openTab,
    savedLenses,
    saveCurrentAsLens,
    applyLens,
    deleteLens,
    groupNotes,
    openGroupNotes,
    setGroupNote,
    toggleGroupNoteOpen,
    setFilter,
    resetFilters,
    createGroup,
    toggleGroupCollapsed,
    assignThreadToGroup,
    createLabel,
    toggleThreadLabel,
    setThreadParent,
    setPendingNewChildParentKey,
    toggleParentCollapsed,
    toggleSectionCollapsed,
    setAllSectionsCollapsed,
    togglePinOverride,
    createDemoThread,
    cycleDemoThreadStatus,
    exportConfigJson,
    importConfigJson,
  } = useCustomWorkspaceStore();

  const [newGroupOpen, setNewGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newThreadModal, setNewThreadModal] = useState<{
    open: boolean;
    parentKey: string | null;
    groupId: string | null;
  }>({ open: false, parentKey: null, groupId: null });
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [newThreadEnvId, setNewThreadEnvId] = useState("demo-omarchy");
  const [menuThreadKey, setMenuThreadKey] = useState<string | null>(null);
  const [newLabelInput, setNewLabelInput] = useState("");
  const [newLensName, setNewLensName] = useState("");
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [contextMenu, setContextMenu] = useState<{
    threadKey: string;
    x: number;
    y: number;
  } | null>(null);
  const [draggingKey, setDraggingKey] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);

  useEffect(() => {
    if (!contextMenu) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setContextMenu(null);
    };
    const onClick = () => setContextMenu(null);
    window.addEventListener("keydown", onKey);
    window.addEventListener("click", onClick);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("click", onClick);
    };
  }, [contextMenu]);

  const realEnvironments = useEnvironments();
  const connectedEnvIds = useConnectedEnvironmentIds();
  const realProjects = useProjects();
  const realShells = useThreadShells();

  const showDemo = demoMode;

  const environments: CustomEnvironmentItem[] = useMemo(() => {
    const real: CustomEnvironmentItem[] = realEnvironments.environments.map((env) => ({
      id: String(env.environmentId),
      label: env.label || String(env.environmentId),
      device: env.displayUrl || env.label || String(env.environmentId),
      connected: connectedEnvIds.includes(env.environmentId),
    }));
    if (showDemo) {
      return [...real, ...createInitialDemoEnvironments()];
    }
    return real;
  }, [realEnvironments, connectedEnvIds, showDemo]);

  const envMap = useMemo(
    () => new Map(environments.map((e) => [e.id, e])),
    [environments],
  );

  const projectMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of realProjects) {
      m.set(`${p.environmentId}:${p.id}`, p.title);
      m.set(String(p.id), p.title);
    }
    return m;
  }, [realProjects]);

  const allThreads: CustomThreadItem[] = useMemo(() => {
    const real: CustomThreadItem[] = realShells
      .filter((s) => !s.deletedAt)
      .map((s) => {
        const envId = String(s.environmentId);
        const key = `${envId}:${s.id}`;
        const env = envMap.get(envId);
        const nativeParentKey = s.delegatedFrom
          ? `${s.delegatedFrom.environmentId}:${s.delegatedFrom.threadId}`
          : s.forkedFrom && "threadId" in s.forkedFrom
            ? `${envId}:${s.forkedFrom.threadId}`
            : null;
        const basePinned = Boolean(s.pinnedAt);
        const pinned = key in pinnedOverrides ? Boolean(pinnedOverrides[key]) : basePinned;
        return {
          key,
          id: String(s.id),
          environmentId: envId,
          environmentLabel: env?.label ?? envId,
          deviceLabel: env?.device ?? envId,
          projectId: String(s.projectId),
          projectName:
            projectMap.get(`${envId}:${s.projectId}`) ??
            projectMap.get(String(s.projectId)) ??
            String(s.projectId),
          title: s.title || "Untitled thread",
          branch: s.branch,
          status: deriveRealStatus(s),
          hasPendingApproval: s.hasPendingApprovals || s.hasPendingUserInput,
          pinned,
          updatedAtMs: Date.parse(s.updatedAt) || Date.parse(s.createdAt) || Date.now(),
          nativeParentKey,
          isDemo: false,
        };
      });

    const demo: CustomThreadItem[] = showDemo
      ? demoThreads.map((t) => ({
          ...t,
          pinned: t.key in pinnedOverrides ? Boolean(pinnedOverrides[t.key]) : t.pinned,
        }))
      : [];

    return [...real, ...demo];
  }, [realShells, showDemo, demoThreads, envMap, projectMap, pinnedOverrides]);

  const threadByKey = useMemo(
    () => new Map(allThreads.map((t) => [t.key, t])),
    [allThreads],
  );

  // Effective parent map (manual override wins over native parent)
  const effectiveParentOf = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of allThreads) {
      const parent = parentByThreadKey[t.key] ?? t.nativeParentKey;
      if (parent && parent !== t.key && threadByKey.has(parent)) {
        map.set(t.key, parent);
      }
    }
    return map;
  }, [allThreads, parentByThreadKey, threadByKey]);

  const childrenByParent = useMemo(() => {
    const map = new Map<string, CustomThreadItem[]>();
    for (const t of allThreads) {
      const parentKey = effectiveParentOf.get(t.key);
      if (parentKey) {
        const list = map.get(parentKey) ?? [];
        list.push(t);
        map.set(parentKey, list);
      }
    }
    for (const list of map.values()) {
      list.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }
    return map;
  }, [allThreads, effectiveParentOf]);

  const groupOfThread = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of groups) {
      for (const k of g.memberThreadKeys) {
        map.set(k, g.id);
      }
    }
    return map;
  }, [groups]);

  const labelById = useMemo(() => new Map(labels.map((l) => [l.id, l])), [labels]);

  const distinctProjects = useMemo(() => {
    const map = new Map<string, string>();
    for (const t of allThreads) {
      map.set(t.projectId, t.projectName);
    }
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [allThreads]);

  const activeFilterCount = useMemo(() => {
    let n = 0;
    if (filters.query.trim()) n++;
    if (filters.environmentId !== "all") n++;
    if (filters.projectId !== "all") n++;
    if (filters.groupId !== "all") n++;
    if (filters.labelId !== "all") n++;
    if (filters.status !== "all") n++;
    if (filters.timeWindow !== "all") n++;
    return n;
  }, [filters]);

  const matchesFilter = (t: CustomThreadItem): boolean => {
    if (filters.status === "all") {
      if (t.status === "archived") return false;
    } else if (t.status !== filters.status) {
      return false;
    }
    if (filters.environmentId !== "all" && t.environmentId !== filters.environmentId) {
      return false;
    }
    if (filters.projectId !== "all" && t.projectId !== filters.projectId) {
      return false;
    }
    if (filters.groupId !== "all") {
      const gid = groupOfThread.get(t.key) ?? null;
      if (filters.groupId === "ungrouped" && gid !== null) return false;
      if (filters.groupId !== "ungrouped" && gid !== filters.groupId) return false;
    }
    if (filters.labelId !== "all") {
      const tLabels = threadLabels[t.key] ?? [];
      if (!tLabels.includes(filters.labelId)) return false;
    }
    if (filters.timeWindow !== "all") {
      const cutoff = Date.now() - TIME_WINDOW_MS[filters.timeWindow];
      if (t.updatedAtMs < cutoff) return false;
    }
    if (filters.query.trim()) {
      const q = filters.query.trim().toLowerCase();
      const tLabels = (threadLabels[t.key] ?? [])
        .map((id) => labelById.get(id)?.name ?? "")
        .join(" ");
      const grpName = groups.find((g) => g.id === groupOfThread.get(t.key))?.name ?? "";
      const hay = `${t.title} ${t.environmentLabel} ${t.deviceLabel} ${t.projectName} ${t.branch ?? ""} ${tLabels} ${grpName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const filteredThreads = useMemo(() => {
    const directlyMatching = new Set(allThreads.filter(matchesFilter).map((t) => t.key));
    // Keep parent visible if any child matches so nested hierarchy stays intact
    const visible = new Set(directlyMatching);
    for (const k of directlyMatching) {
      let cur = effectiveParentOf.get(k);
      while (cur) {
        visible.add(cur);
        cur = effectiveParentOf.get(cur);
      }
    }
    return allThreads
      .filter((t) => visible.has(t.key))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [allThreads, filters, groupOfThread, threadLabels, labelById, groups, effectiveParentOf]);

  const pinnedThreads = useMemo(
    () =>
      filteredThreads
        .filter((t) => t.pinned && !effectiveParentOf.has(t.key))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [filteredThreads, effectiveParentOf],
  );

  const workingThreads = useMemo(
    () =>
      filteredThreads
        .filter((t) => !t.pinned && t.status === "working")
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [filteredThreads],
  );

  const workingKeySet = useMemo(() => new Set(workingThreads.map((t) => t.key)), [workingThreads]);
  const pinnedKeySet = useMemo(() => new Set(pinnedThreads.map((t) => t.key)), [pinnedThreads]);

  const remainingRootThreads = useMemo(
    () =>
      filteredThreads.filter(
        (t) =>
          !pinnedKeySet.has(t.key) &&
          !workingKeySet.has(t.key) &&
          !effectiveParentOf.has(t.key),
      ),
    [filteredThreads, pinnedKeySet, workingKeySet, effectiveParentOf],
  );

  // Groups sorted by most recent activity across their member threads
  const sortedGroupSections = useMemo(() => {
    const sections = groups
      .map((g) => {
        const roots = remainingRootThreads.filter((t) => groupOfThread.get(t.key) === g.id);
        const latestMs = roots.reduce((max, t) => {
          const childMax = (childrenByParent.get(t.key) ?? []).reduce(
            (cm, c) => Math.max(cm, c.updatedAtMs),
            t.updatedAtMs,
          );
          return Math.max(max, childMax);
        }, 0);
        return { group: g, roots, latestMs };
      })
      .filter((s) => s.roots.length > 0 || activeFilterCount === 0)
      .sort((a, b) => b.latestMs - a.latestMs);
    return sections;
  }, [groups, remainingRootThreads, groupOfThread, childrenByParent, activeFilterCount]);

  const ungroupedRoots = useMemo(
    () => remainingRootThreads.filter((t) => !groupOfThread.has(t.key)),
    [remainingRootThreads, groupOfThread],
  );

  // Environments sorted by most recent activity
  const sortedEnvSections = useMemo(() => {
    return environments
      .map((env) => {
        const roots = remainingRootThreads.filter((t) => t.environmentId === env.id);
        const latestMs = roots.reduce((max, t) => Math.max(max, t.updatedAtMs), 0);
        return { env, roots, latestMs };
      })
      .filter((s) => s.roots.length > 0 || activeFilterCount === 0)
      .sort((a, b) => b.latestMs - a.latestMs);
  }, [environments, remainingRootThreads, activeFilterCount]);


  // Projects sorted by most recent activity (repos/folders across environments)
  const sortedProjectSections = useMemo(() => {
    return distinctProjects
      .map((proj) => {
        const roots = remainingRootThreads.filter((t) => t.projectId === proj.id);
        const latestMs = roots.reduce((max, t) => Math.max(max, t.updatedAtMs), 0);
        const envLabels = Array.from(new Set(roots.map((t) => t.environmentLabel)));
        return { proj, roots, latestMs, envLabels };
      })
      .filter((s) => s.roots.length > 0 || activeFilterCount === 0)
      .sort((a, b) => b.latestMs - a.latestMs);
  }, [distinctProjects, remainingRootThreads, activeFilterCount]);

  const allCollapsibleKeys = useMemo(
    () => [
      "pinned",
      "working",
      "ungrouped",
      ...environments.map((e) => `env:${e.id}`),
      ...distinctProjects.map((p) => `proj:${p.id}`),
    ],
    [environments, distinctProjects],
  );
  const anyExpanded =
    allCollapsibleKeys.some((k) => !collapsedSections[k]) ||
    groups.some((g) => !g.collapsed);

  const openThread = (t: CustomThreadItem) => {
    openTab(t.key);
    if (t.isDemo) {
      setSelectedDemoThreadKey(t.key);
      setStatusNotice(`Previewing "${t.title}" (${t.environmentLabel})`);
      return;
    }
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: t.environmentId, threadId: t.id },
    });
  };

  const handleCreateThread = () => {
    if (!newThreadTitle.trim()) return;
    if (showDemo) {
      createDemoThread({
        title: newThreadTitle,
        parentKey: newThreadModal.parentKey,
        groupId: newThreadModal.groupId,
        environmentId: newThreadEnvId,
      });
    } else {
      void router.navigate({ to: "/new" });
    }
    setNewThreadTitle("");
    setNewThreadModal({ open: false, parentKey: null, groupId: null });
  };

  const handleExport = () => {
    const json = exportConfigJson();
    void navigator.clipboard?.writeText(json);
    setStatusNotice("Workspace config copied to clipboard (JSON)");
    setTimeout(() => setStatusNotice(null), 2600);
  };

  const handleImport = () => {
    const raw = window.prompt("Paste exported Custom Workspace JSON:");
    if (!raw) return;
    const ok = importConfigJson(raw);
    setStatusNotice(ok ? "Imported workspace config" : "Invalid JSON");
    setTimeout(() => setStatusNotice(null), 2600);
  };

  const renderThreadRow = (t: CustomThreadItem, depth = 0, showChildren = true) => {
    const children = (childrenByParent.get(t.key) ?? []).filter((c) =>
      filteredThreads.some((f) => f.key === c.key),
    );
    const hasChildren = showChildren && children.length > 0;
    const isCollapsed = Boolean(collapsedParents[t.key]);
    const isSelected = t.isDemo
      ? selectedDemoThreadKey === t.key
      : location.pathname.includes(`/${t.id}`);
    const tLabelIds = threadLabels[t.key] ?? [];
    const currentGroupId = groupOfThread.get(t.key) ?? null;
    const currentParentKey = effectiveParentOf.get(t.key) ?? null;
    const isMenuOpen = menuThreadKey === t.key;

    return (
      <div key={`${depth}-${t.key}`} className="relative">
        <div
          draggable
          onDragStart={(e) => {
            setDraggingKey(t.key);
            e.dataTransfer.setData("text/t3-thread-key", t.key);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => {
            setDraggingKey(null);
            setDropTarget(null);
          }}
          onDragOver={(e) => {
            if (!draggingKey || draggingKey === t.key) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            setDropTarget(`thread:${t.key}`);
          }}
          onDragLeave={() => {
            if (dropTarget === `thread:${t.key}`) setDropTarget(null);
          }}
          onDrop={(e) => {
            e.preventDefault();
            const dragged = e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
            setDraggingKey(null);
            setDropTarget(null);
            if (!dragged || dragged === t.key) return;
            setThreadParent(dragged, t.key);
            const parentGroup = groupOfThread.get(t.key) ?? null;
            if (parentGroup) assignThreadToGroup(dragged, parentGroup);
            setStatusNotice(`Nested under "${t.title}"`);
            setTimeout(() => setStatusNotice(null), 2400);
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenuThreadKey(null);
            const x = Math.min(e.clientX, window.innerWidth - 240);
            const y = Math.min(e.clientY, window.innerHeight - 500);
            setContextMenu({ threadKey: t.key, x: Math.max(8, x), y: Math.max(8, y) });
          }}
          className={cn(
            "group relative flex items-start gap-1.5 rounded-md px-2 py-1.5 text-left transition-colors cursor-grab active:cursor-grabbing",
            depth > 0 && "ml-4 border-l border-border/60 pl-2.5",
            draggingKey === t.key && "opacity-45",
            dropTarget === `thread:${t.key}` && "ring-1 ring-primary bg-primary/15",
            isSelected
              ? "bg-accent/80 text-accent-foreground"
              : "hover:bg-accent/40 text-foreground/90",
          )}
        >
          {hasChildren ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                toggleParentCollapsed(t.key);
              }}
              className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/60 hover:text-foreground"
              title={isCollapsed ? "Expand child threads" : "Collapse child threads"}
            >
              {isCollapsed ? (
                <ChevronRightIcon className="size-3" />
              ) : (
                <ChevronDownIcon className="size-3" />
              )}
            </button>
          ) : depth > 0 ? (
            <CornerDownRightIcon className="mt-1 size-3 shrink-0 text-muted-foreground/50" />
          ) : (
            <span className="mt-1.5 flex size-3 shrink-0 items-center justify-center">
              <StatusDot status={t.status} hasPendingApproval={t.hasPendingApproval} />
            </span>
          )}

          <button
            type="button"
            onClick={() => openThread(t)}
            className="min-w-0 flex-1 text-left"
          >
            <div className="flex items-center gap-1.5">
              {hasChildren ? (
                <StatusDot status={t.status} hasPendingApproval={t.hasPendingApproval} />
              ) : null}
              <span className="truncate text-[12.5px] font-medium leading-tight">
                {t.title}
              </span>
              <span className="ml-auto shrink-0 text-[10px] tabular-nums text-muted-foreground/70">
                {formatRelativeTime(t.updatedAtMs)}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1">
              {/* Environment pill — always visible */}
              <span className="inline-flex items-center gap-1 rounded bg-background/70 px-1.5 py-0.5 text-[10px] text-muted-foreground ring-1 ring-border/50">
                <MonitorIcon className="size-2.5 opacity-70" />
                {t.environmentLabel}
              </span>
              <span className="truncate text-[10px] text-muted-foreground/70">
                {t.projectName}
              </span>
              {tLabelIds.map((lid) => {
                const lbl = labelById.get(lid);
                if (!lbl) return null;
                return (
                  <span
                    key={lid}
                    className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.25 text-[9.5px] font-medium"
                    style={{
                      backgroundColor: `${lbl.color}20`,
                      color: lbl.color,
                    }}
                  >
                    {lbl.name}
                  </span>
                );
              })}
            </div>
          </button>

          {/* Hover quick actions: + Child & More */}
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!t.isDemo) {
                  setPendingNewChildParentKey(t.key);
                  void router.navigate({ to: "/new" });
                } else {
                  setNewThreadEnvId(t.environmentId);
                  setNewThreadModal({
                    open: true,
                    parentKey: t.key,
                    groupId: currentGroupId,
                  });
                }
              }}
              className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
              title="New nested child thread"
            >
              <PlusIcon className="size-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setMenuThreadKey(isMenuOpen ? null : t.key);
              }}
              className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
              title="Organize thread (group, label, nest, pin)"
            >
              <MoreHorizontalIcon className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Inline Organize Popover */}
        {isMenuOpen ? (
          <div className="mx-2 my-1 rounded-lg border border-border bg-popover p-2 text-[11px] shadow-md">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="font-semibold text-foreground/90">Organize thread</span>
              <button
                type="button"
                onClick={() => setMenuThreadKey(null)}
                className="text-muted-foreground hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1 pb-2">
              <button
                type="button"
                onClick={() => togglePinOverride(t.key, t.pinned)}
                className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 hover:bg-accent"
              >
                <PinIcon className="size-3" />
                {t.pinned ? "Unpin" : "Pin"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setMenuThreadKey(null);
                  setNewThreadEnvId(t.environmentId);
                  setNewThreadModal({
                    open: true,
                    parentKey: t.key,
                    groupId: currentGroupId,
                  });
                }}
                className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 hover:bg-accent"
              >
                <CornerDownRightIcon className="size-3" />
                + Child
              </button>
              {t.isDemo ? (
                <button
                  type="button"
                  onClick={() => cycleDemoThreadStatus(t.key)}
                  className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 hover:bg-accent"
                >
                  <CircleDotIcon className="size-3" />
                  Status: {t.status}
                </button>
              ) : null}
            </div>

            {/* Assign Group */}
            <div className="mb-2">
              <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                Group
              </div>
              <select
                value={currentGroupId ?? ""}
                onChange={(e) => assignThreadToGroup(t.key, e.target.value || null)}
                className="w-full rounded border border-border bg-background px-1.5 py-1 text-[11px]"
              >
                <option value="">Ungrouped</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Nest under parent */}
            <div className="mb-2">
              <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                Nest under thread
              </div>
              <select
                value={currentParentKey ?? ""}
                onChange={(e) => setThreadParent(t.key, e.target.value || null)}
                className="w-full rounded border border-border bg-background px-1.5 py-1 text-[11px]"
              >
                <option value="">Top-level (not nested)</option>
                {allThreads
                  .filter((cand) => cand.key !== t.key)
                  .map((cand) => (
                    <option key={cand.key} value={cand.key}>
                      [{cand.environmentLabel}] {cand.title}
                    </option>
                  ))}
              </select>
            </div>

            {/* Labels */}
            <div>
              <div className="mb-1 text-[10px] uppercase tracking-wider text-muted-foreground">
                Labels
              </div>
              <div className="mb-1.5 flex flex-wrap gap-1">
                {labels.map((lbl) => {
                  const active = tLabelIds.includes(lbl.id);
                  return (
                    <button
                      key={lbl.id}
                      type="button"
                      onClick={() => toggleThreadLabel(t.key, lbl.id)}
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-medium transition-opacity",
                        active ? "ring-1 ring-foreground/40" : "opacity-55 hover:opacity-90",
                      )}
                      style={{
                        backgroundColor: `${lbl.color}25`,
                        color: lbl.color,
                      }}
                    >
                      {lbl.name}
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={newLabelInput}
                  onChange={(e) => setNewLabelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newLabelInput.trim()) {
                      const lid = createLabel(newLabelInput);
                      if (lid) toggleThreadLabel(t.key, lid);
                      setNewLabelInput("");
                    }
                  }}
                  placeholder="New label…"
                  className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLabelInput.trim()) return;
                    const lid = createLabel(newLabelInput);
                    if (lid) toggleThreadLabel(t.key, lid);
                    setNewLabelInput("");
                  }}
                  className="rounded bg-primary px-2 py-0.5 text-[10px] text-primary-foreground"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Nested Children */}
        {hasChildren && !isCollapsed ? (
          <div className="mt-0.5 space-y-0.5">
            {children.map((child) => renderThreadRow(child, depth + 1, true))}
          </div>
        ) : null}
      </div>
    );
  };

  if (sidebarMode === "stock") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex items-center justify-between border-b border-border/60 px-2.5 py-1.5">
          <span className="text-[11px] font-medium text-muted-foreground">Stock Sidebar</span>
          <button
            type="button"
            onClick={() => setSidebarMode("groups")}
            className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-2 py-0.5 text-[11px] font-medium text-primary hover:bg-primary/25"
          >
            <SparklesIcon className="size-3" />
            Custom View
          </button>
        </div>
        <div className="min-h-0 flex-1">
          <ThreadSidebar routeReveal={routeReveal} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar text-sidebar-foreground select-none">
      {/* Header: Row 1 Mode Switcher, Row 2 Clean Action Bar (never clips) */}
      <div className="space-y-1.5 border-b border-border/50 px-2.5 py-2">
        <div className="flex items-center rounded-lg bg-muted/60 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setSidebarMode("groups")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 font-medium transition-colors",
              sidebarMode === "groups"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Cross-environment custom groups"
          >
            <FolderKanbanIcon className="size-3" />
            Groups
          </button>
          <button
            type="button"
            onClick={() => setSidebarMode("projects")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 font-medium transition-colors",
              sidebarMode === "projects"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Git repositories / project folders"
          >
            <FolderIcon className="size-3" />
            Projects
          </button>
          <button
            type="button"
            onClick={() => setSidebarMode("environments")}
            className={cn(
              "flex flex-1 items-center justify-center gap-1 rounded-md px-1.5 py-1 font-medium transition-colors",
              sidebarMode === "environments"
                ? "bg-background text-foreground shadow-xs"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Machines / servers"
          >
            <MonitorIcon className="size-3" />
            Envs
          </button>
        </div>

        <div className="flex items-center gap-1 text-[10.5px]">
          <button
            type="button"
            onClick={() => {
              if (!showDemo) {
                setPendingNewChildParentKey(null);
                void router.navigate({ to: "/new" });
              } else {
                setNewThreadModal({ open: true, parentKey: null, groupId: null });
              }
            }}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-md border border-border/70 bg-background/70 px-2 py-1 font-medium text-foreground hover:bg-accent"
            title="New thread"
          >
            <PlusIcon className="size-3" />
            New
          </button>

          <button
            type="button"
            onClick={() => setFiltersExpanded(!filtersExpanded)}
            className={cn(
              "relative inline-flex flex-1 items-center justify-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors",
              filtersExpanded || activeFilterCount > 0
                ? "border-primary/50 bg-primary/15 text-primary"
                : "border-border/70 bg-background/70 text-foreground hover:bg-accent",
            )}
            title="Toggle filters"
          >
            <SlidersHorizontalIcon className="size-3" />
            Filter{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>

          <button
            type="button"
            onClick={() => setAllSectionsCollapsed(allCollapsibleKeys, anyExpanded)}
            className="flex size-6.5 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground"
            title={anyExpanded ? "Collapse all sections" : "Expand all sections"}
          >
            <ChevronsUpDownIcon className="size-3" />
          </button>

          <button
            type="button"
            onClick={() => setSidebarMode("stock")}
            className="flex size-6.5 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Switch to Stock Sidebar"
          >
            <LayersIcon className="size-3" />
          </button>
        </div>
      </div>

      {/* Quiet Environment Visibility Strip */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-border/40 px-2.5 py-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {environments.map((env) => {
          const workingCount = allThreads.filter(
            (t) => t.environmentId === env.id && t.status === "working",
          ).length;
          const active = filters.environmentId === env.id;
          return (
            <button
              key={env.id}
              type="button"
              onClick={() =>
                setFilter("environmentId", active ? "all" : env.id)
              }
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                active
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-border/60 bg-background/50 text-muted-foreground hover:text-foreground",
              )}
              title={`${env.device} — click to filter`}
            >
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                )}
              />
              <span>{env.label}</span>
              {workingCount > 0 ? (
                <span className="rounded-full bg-emerald-500/20 px-1 text-[9.5px] font-semibold text-emerald-400">
                  {workingCount}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {/* Saved Filter Lenses (1-click views) */}
      {savedLenses.length > 0 ? (
        <div className="flex items-center gap-1 overflow-x-auto border-b border-border/40 bg-muted/15 px-2.5 py-1 text-[10px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <BookmarkIcon className="size-2.5 shrink-0 text-muted-foreground/70" />
          {savedLenses.map((lens) => {
            const isMatch =
              JSON.stringify(lens.filters) === JSON.stringify(filters);
            return (
              <div
                key={lens.id}
                className={cn(
                  "group/lens inline-flex shrink-0 items-center gap-0.5 rounded-full border px-2 py-0.5 font-medium transition-colors",
                  isMatch
                    ? "border-primary/60 bg-primary/15 text-primary"
                    : "border-border/50 bg-background/60 text-muted-foreground hover:text-foreground",
                )}
              >
                <button
                  type="button"
                  onClick={() => (isMatch ? resetFilters() : applyLens(lens.id))}
                >
                  {lens.name}
                </button>
                <button
                  type="button"
                  onClick={() => deleteLens(lens.id)}
                  className="ml-0.5 hidden opacity-60 hover:opacity-100 group-hover/lens:inline-flex"
                  title="Remove lens"
                >
                  <XIcon className="size-2.5" />
                </button>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* Collapsible Multi-Filter Panel */}
      {filtersExpanded ? (
        <div className="space-y-2 border-b border-border/50 bg-muted/25 px-2.5 py-2 text-[11px]">
          <div className="relative">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-3 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              value={filters.query}
              onChange={(e) => setFilter("query", e.target.value)}
              placeholder="Search threads, groups, labels, envs…"
              className="w-full rounded-md border border-border/70 bg-background py-1 pr-2 pl-6.5 text-[11.5px] focus:border-primary focus:outline-none"
            />
          </div>

          {/* Status filter */}
          <div className="flex flex-wrap gap-1">
            {(["all", "working", "idle", "settled", "archived"] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setFilter("status", st)}
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10px] font-medium capitalize transition-colors",
                  filters.status === st
                    ? "bg-primary text-primary-foreground"
                    : "bg-background/80 text-muted-foreground hover:text-foreground",
                )}
              >
                {st}
              </button>
            ))}
          </div>

          {/* Time window filter */}
          <div className="flex items-center gap-1">
            <ClockIcon className="size-3 shrink-0 text-muted-foreground" />
            {(["all", "1h", "6h", "24h", "7d"] as const).map((tw) => (
              <button
                key={tw}
                type="button"
                onClick={() => setFilter("timeWindow", tw)}
                className={cn(
                  "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                  filters.timeWindow === tw
                    ? "bg-primary text-primary-foreground"
                    : "bg-background/80 text-muted-foreground hover:text-foreground",
                )}
              >
                {tw === "all" ? "Any time" : tw}
              </button>
            ))}
          </div>

          {/* Project / Group / Label selectors */}
          <div className="grid grid-cols-2 gap-1.5">
            <select
              value={filters.projectId}
              onChange={(e) => setFilter("projectId", e.target.value)}
              className="rounded border border-border/70 bg-background px-1.5 py-1 text-[10.5px]"
            >
              <option value="all">All projects</option>
              {distinctProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <select
              value={filters.groupId}
              onChange={(e) => setFilter("groupId", e.target.value)}
              className="rounded border border-border/70 bg-background px-1.5 py-1 text-[10.5px]"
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
              value={filters.labelId}
              onChange={(e) => setFilter("labelId", e.target.value)}
              className="col-span-2 rounded border border-border/70 bg-background px-1.5 py-1 text-[10.5px]"
            >
              <option value="all">All labels</option>
              {labels.map((l) => (
                <option key={l.id} value={l.id}>
                  #{l.name}
                </option>
              ))}
            </select>
          </div>

          {activeFilterCount > 0 ? (
            <div className="flex items-center gap-1.5 pt-0.5">
              <input
                type="text"
                value={newLensName}
                onChange={(e) => setNewLensName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && newLensName.trim()) {
                    saveCurrentAsLens(newLensName);
                    setNewLensName("");
                  }
                }}
                placeholder="Save filter as lens…"
                className="min-w-0 flex-1 rounded border border-border/70 bg-background px-1.5 py-0.5 text-[10.5px]"
              />
              <button
                type="button"
                onClick={() => {
                  if (!newLensName.trim()) return;
                  saveCurrentAsLens(newLensName);
                  setNewLensName("");
                }}
                className="rounded bg-primary px-2 py-0.5 text-[10px] font-medium text-primary-foreground"
              >
                Save
              </button>
              <button
                type="button"
                onClick={resetFilters}
                className="text-[10.5px] font-medium text-muted-foreground hover:text-foreground"
              >
                Reset
              </button>
            </div>
          ) : null}
        </div>
      ) : activeFilterCount > 0 ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-border/40 bg-muted/20 px-2.5 py-1 text-[10px]">
          <FilterIcon className="size-2.5 text-primary" />
          {filters.status !== "all" ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.status}
            </span>
          ) : null}
          {filters.timeWindow !== "all" ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              last {filters.timeWindow}
            </span>
          ) : null}
          {filters.groupId !== "all" ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {groups.find((g) => g.id === filters.groupId)?.name ?? filters.groupId}
            </span>
          ) : null}
          {filters.labelId !== "all" ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              #{labelById.get(filters.labelId)?.name}
            </span>
          ) : null}
          <button
            type="button"
            onClick={resetFilters}
            className="ml-auto text-muted-foreground hover:text-foreground"
          >
            Clear
          </button>
        </div>
      ) : null}

      {/* Inline New Thread / Child Thread Creator */}
      {newThreadModal.open ? (
        <div className="border-b border-border/60 bg-muted/35 p-2.5 text-[11px]">
          <div className="mb-1.5 flex items-center justify-between font-medium">
            <span className="flex items-center gap-1">
              {newThreadModal.parentKey ? (
                <>
                  <CornerDownRightIcon className="size-3 text-primary" />
                  New nested child thread
                </>
              ) : (
                <>
                  <PlusIcon className="size-3 text-primary" />
                  New thread
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() =>
                setNewThreadModal({ open: false, parentKey: null, groupId: null })
              }
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <input
            type="text"
            autoFocus
            value={newThreadTitle}
            onChange={(e) => setNewThreadTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleCreateThread();
            }}
            placeholder="Thread title…"
            className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1 text-[11.5px]"
          />
          <div className="flex items-center gap-1.5">
            <select
              value={newThreadEnvId}
              onChange={(e) => setNewThreadEnvId(e.target.value)}
              className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-1 text-[10.5px]"
            >
              {environments.map((env) => (
                <option key={env.id} value={env.id}>
                  {env.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleCreateThread}
              className="rounded bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
            >
              Create
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Scrollable Area */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-1.5 py-2">
        {/* 1. PINNED (collapsible, remembers state) */}
        {pinnedThreads.length > 0 ? (
          <section>
            <button
              type="button"
              onClick={() => toggleSectionCollapsed("pinned")}
              onDragOver={(e) => {
                if (!draggingKey) return;
                e.preventDefault();
                setDropTarget("pinned");
              }}
              onDragLeave={() => {
                if (dropTarget === "pinned") setDropTarget(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                const dragged = e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
                setDraggingKey(null);
                setDropTarget(null);
                if (!dragged) return;
                togglePinOverride(dragged, false);
                setStatusNotice("Pinned thread");
                setTimeout(() => setStatusNotice(null), 2000);
              }}
              className={cn(
                "mb-1 flex w-full items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80 hover:text-foreground",
                dropTarget === "pinned" && "bg-primary/15 text-primary ring-1 ring-primary",
              )}
            >
              {collapsedSections["pinned"] ? (
                <ChevronRightIcon className="size-3" />
              ) : (
                <ChevronDownIcon className="size-3" />
              )}
              <PinIcon className="size-2.5" />
              <span>Pinned</span>
              <span className="ml-auto text-[10px] font-normal">{pinnedThreads.length}</span>
            </button>
            {!collapsedSections["pinned"] ? (
              <div className="space-y-0.5">
                {pinnedThreads.map((t) => renderThreadRow(t, 0, true))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 2. WORKING NOW (collapsible, remembers state, sorted by most recent) */}
        {workingThreads.length > 0 ? (
          <section>
            <button
              type="button"
              onClick={() => toggleSectionCollapsed("working")}
              className="mb-1 flex w-full items-center gap-1.5 px-2 text-[10px] font-semibold uppercase tracking-wider text-emerald-400 hover:opacity-90"
            >
              {collapsedSections["working"] ? (
                <ChevronRightIcon className="size-3" />
              ) : (
                <ChevronDownIcon className="size-3" />
              )}
              <span className="size-1.5 rounded-full bg-emerald-400" />
              <span>Working</span>
              <span className="ml-auto text-[10px] font-normal">{workingThreads.length}</span>
            </button>
            {!collapsedSections["working"] ? (
              <div className="space-y-0.5">
                {workingThreads.map((t) => renderThreadRow(t, 0, false))}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 3. GROUPS VIEW (sorted by recency) */}
        {sidebarMode === "groups" ? (
          <section className="space-y-2.5">
            <div className="flex items-center justify-between px-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                Groups
              </span>
              <button
                type="button"
                onClick={() => setNewGroupOpen(!newGroupOpen)}
                className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
              >
                <PlusIcon className="size-3" />
                Group
              </button>
            </div>

            {newGroupOpen ? (
              <div className="mx-1.5 flex gap-1">
                <input
                  type="text"
                  autoFocus
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && newGroupName.trim()) {
                      createGroup(newGroupName);
                      setNewGroupName("");
                      setNewGroupOpen(false);
                    }
                  }}
                  placeholder="Group name…"
                  className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newGroupName.trim()) return;
                    createGroup(newGroupName);
                    setNewGroupName("");
                    setNewGroupOpen(false);
                  }}
                  className="rounded bg-primary px-2 py-1 text-[10.5px] font-medium text-primary-foreground"
                >
                  Add
                </button>
              </div>
            ) : null}

            {sortedGroupSections.map(({ group, roots }) => (
              <div
                key={group.id}
                onDragOver={(e) => {
                  if (!draggingKey) return;
                  e.preventDefault();
                  setDropTarget(`group:${group.id}`);
                }}
                onDragLeave={() => {
                  if (dropTarget === `group:${group.id}`) setDropTarget(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const dragged = e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
                  setDraggingKey(null);
                  setDropTarget(null);
                  if (!dragged) return;
                  assignThreadToGroup(dragged, group.id);
                  setStatusNotice(`Moved to "${group.name}"`);
                  setTimeout(() => setStatusNotice(null), 2200);
                }}
                className={cn(
                  "space-y-0.5 rounded-md transition-colors",
                  dropTarget === `group:${group.id}` && "bg-primary/10 ring-1 ring-primary/60",
                )}
              >
                <div className="group/hdr flex items-center gap-1.5 px-2 py-0.5">
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {group.collapsed ? (
                      <ChevronRightIcon className="size-3 text-muted-foreground" />
                    ) : (
                      <ChevronDownIcon className="size-3 text-muted-foreground" />
                    )}
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: group.color }}
                    />
                    <span className="truncate text-[11.5px] font-semibold text-foreground/90">
                      {group.name}
                    </span>
                    <span className="text-[10px] text-muted-foreground/70">
                      {roots.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGroupNoteOpen(group.id)}
                    className={cn(
                      "transition-opacity",
                      groupNotes[group.id]?.trim() || openGroupNotes[group.id]
                        ? "text-amber-400 opacity-90 hover:opacity-100"
                        : "opacity-0 group-hover/hdr:opacity-100 text-muted-foreground hover:text-foreground",
                    )}
                    title={`Group scratchpad notes for ${group.name}`}
                  >
                    <StickyNoteIcon className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setNewThreadModal({
                        open: true,
                        parentKey: null,
                        groupId: group.id,
                      })
                    }
                    className="opacity-0 transition-opacity group-hover/hdr:opacity-100 text-muted-foreground hover:text-foreground"
                    title={`New thread in ${group.name}`}
                  >
                    <PlusIcon className="size-3" />
                  </button>
                </div>

                {openGroupNotes[group.id] ? (
                  <div className="mx-2 mb-1">
                    <textarea
                      value={groupNotes[group.id] ?? ""}
                      onChange={(e) => setGroupNote(group.id, e.target.value)}
                      rows={2}
                      placeholder={`Notes / handoff context for ${group.name}…`}
                      className="w-full resize-y rounded-md border border-border/60 bg-background/80 p-1.5 text-[10.5px] leading-relaxed text-foreground/90 focus:border-primary focus:outline-none"
                    />
                  </div>
                ) : null}

                {!group.collapsed ? (
                  <div className="space-y-0.5">
                    {roots.length > 0 ? (
                      roots.map((t) => renderThreadRow(t, 0, true))
                    ) : (
                      <div className="px-6 py-1 text-[10.5px] text-muted-foreground/60">
                        No idle threads in this group
                      </div>
                    )}
                  </div>
                ) : null}
              </div>
            ))}

            {ungroupedRoots.length > 0 ? (
              <div className="space-y-0.5 pt-1">
                <button
                  type="button"
                  onClick={() => toggleSectionCollapsed("ungrouped")}
                  onDragOver={(e) => {
                    if (!draggingKey) return;
                    e.preventDefault();
                    setDropTarget("ungrouped");
                  }}
                  onDragLeave={() => {
                    if (dropTarget === "ungrouped") setDropTarget(null);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const dragged = e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
                    setDraggingKey(null);
                    setDropTarget(null);
                    if (!dragged) return;
                    assignThreadToGroup(dragged, null);
                    setStatusNotice("Removed from group");
                    setTimeout(() => setStatusNotice(null), 2000);
                  }}
                  className={cn(
                    "flex w-full items-center gap-1.5 rounded px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70 hover:text-foreground",
                    dropTarget === "ungrouped" && "bg-primary/15 text-primary ring-1 ring-primary",
                  )}
                >
                  {collapsedSections["ungrouped"] ? (
                    <ChevronRightIcon className="size-3" />
                  ) : (
                    <ChevronDownIcon className="size-3" />
                  )}
                  <span>Ungrouped</span>
                  <span className="ml-auto text-[10px] font-normal">{ungroupedRoots.length}</span>
                </button>
                {!collapsedSections["ungrouped"]
                  ? ungroupedRoots.map((t) => renderThreadRow(t, 0, true))
                  : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 3b. PROJECTS VIEW (repos/folders across environments, collapsible + sorted by recency) */}
        {sidebarMode === "projects" ? (
          <section className="space-y-2.5">
            {sortedProjectSections.map(({ proj, roots, envLabels }) => {
              const secKey = `proj:${proj.id}`;
              const isCollapsed = Boolean(collapsedSections[secKey]);
              return (
                <div key={proj.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleSectionCollapsed(secKey)}
                    className="flex w-full items-center gap-1.5 px-2 py-0.5 text-left hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <ChevronRightIcon className="size-3 text-muted-foreground" />
                    ) : (
                      <ChevronDownIcon className="size-3 text-muted-foreground" />
                    )}
                    <FolderIcon className="size-3 text-muted-foreground" />
                    <span className="truncate text-[11.5px] font-semibold text-foreground/90">
                      {proj.name}
                    </span>
                    <span className="ml-auto text-[10px] text-muted-foreground/65">
                      {roots.length}
                    </span>
                  </button>
                  {!isCollapsed ? (
                    <div className="space-y-0.5">
                      {roots.length > 0 ? (
                        roots.map((t) => renderThreadRow(t, 0, true))
                      ) : (
                        <div className="px-6 py-1 text-[10.5px] text-muted-foreground/60">
                          {envLabels.length > 0 ? envLabels.join(", ") : "No idle threads"}
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {/* 4. ENVIRONMENTS VIEW (machines/servers, collapsible + sorted by recency) */}
        {sidebarMode === "environments" ? (
          <section className="space-y-2.5">
            {sortedEnvSections.map(({ env, roots }) => {
              const secKey = `env:${env.id}`;
              const isCollapsed = Boolean(collapsedSections[secKey]);
              return (
                <div key={env.id} className="space-y-0.5">
                  <button
                    type="button"
                    onClick={() => toggleSectionCollapsed(secKey)}
                    className="flex w-full items-center gap-1.5 px-2 py-0.5 text-left hover:text-foreground"
                  >
                    {isCollapsed ? (
                      <ChevronRightIcon className="size-3 text-muted-foreground" />
                    ) : (
                      <ChevronDownIcon className="size-3 text-muted-foreground" />
                    )}
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="truncate text-[11.5px] font-semibold text-foreground/90">
                      {env.label}
                    </span>
                    <span className="ml-auto text-[10px] text-muted-foreground/65">
                      {roots.length}
                    </span>
                  </button>
                  {!isCollapsed ? (
                    <div className="space-y-0.5">
                      {roots.length > 0 ? (
                        roots.map((t) => renderThreadRow(t, 0, true))
                      ) : (
                        <div className="px-6 py-1 text-[10.5px] text-muted-foreground/60">
                          No other threads
                        </div>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {filteredThreads.length === 0 ? (
          <div className="px-3 py-6 text-center text-[11.5px] text-muted-foreground">
            No threads match your filters.
          </div>
        ) : null}
      </div>

      {/* Status Toast */}
      {statusNotice ? (
        <div className="mx-2 mb-1 rounded-md border border-border/60 bg-popover px-2 py-1 text-[10.5px] text-muted-foreground">
          {statusNotice}
        </div>
      ) : null}

      {/* Quiet Footer */}
      <div className="flex items-center justify-between border-t border-border/50 px-2.5 py-1.5 text-[10.5px] text-muted-foreground">
        <div className="relative flex items-center gap-1">
          <button
            type="button"
            onClick={() => void router.navigate({ to: "/settings/general" })}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground"
            title="Settings"
          >
            <SettingsIcon className="size-3" />
            Settings
          </button>
          <button
            type="button"
            onClick={() => setMoreMenuOpen(!moreMenuOpen)}
            className={cn(
              "inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 hover:bg-accent hover:text-foreground",
              moreMenuOpen && "bg-accent text-foreground",
            )}
            title="Issues, PRs, Workflows, Usage, Archived"
          >
            More
            <ChevronDownIcon className="size-2.5" />
          </button>
          {moreMenuOpen ? (
            <div className="absolute bottom-7 left-0 z-50 w-40 rounded-lg border border-border bg-popover p-1 text-[11px] text-popover-foreground shadow-xl">
              {(
                [
                  ["Pull Requests", "/pull-requests"],
                  ["Issues", "/issues"],
                  ["Workflows", "/workflows"],
                  ["Usage", "/usage"],
                  ["Archived", "/settings/archived"],
                  ["Projects", "/settings/projects"],
                ] as const
              ).map(([label, to]) => (
                <button
                  key={to}
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    void router.navigate({ to });
                  }}
                  className="flex w-full items-center rounded px-2 py-1 text-left hover:bg-accent"
                >
                  {label}
                </button>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setDemoMode(!demoMode)}
            className={cn(
              "inline-flex items-center gap-1 rounded px-1.5 py-0.5 transition-colors",
              demoMode
                ? "bg-amber-500/15 text-amber-400"
                : "hover:bg-accent hover:text-foreground",
            )}
            title="Toggle sample multi-environment threads"
          >
            <TagIcon className="size-2.5" />
            Demo {demoMode ? "On" : "Off"}
          </button>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={handleExport}
            className="rounded p-1 hover:bg-accent hover:text-foreground"
            title="Export groups/labels/nesting JSON"
          >
            <DownloadIcon className="size-3" />
          </button>
          <button
            type="button"
            onClick={handleImport}
            className="rounded p-1 hover:bg-accent hover:text-foreground"
            title="Import JSON config"
          >
            <UploadIcon className="size-3" />
          </button>
        </div>
      </div>

      {/* Floating Right-Click Context Menu (Full Native T3 Code + Custom Workspace) */}
      {contextMenu ? (() => {
        const ct = threadByKey.get(contextMenu.threadKey);
        if (!ct) return null;
        const ctGroupId = groupOfThread.get(ct.key) ?? null;
        const ctParentKey = effectiveParentOf.get(ct.key) ?? null;
        const ctLabels = threadLabels[ct.key] ?? [];
        const realRef = !ct.isDemo
          ? scopeThreadRef(ct.environmentId as EnvironmentId, ct.id as ThreadId)
          : null;
        const flash = (msg: string) => {
          setStatusNotice(msg);
          setTimeout(() => setStatusNotice(null), 2200);
        };
        return (
          <div
            style={{ left: contextMenu.x, top: contextMenu.y }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-50 max-h-[82vh] w-60 overflow-y-auto rounded-lg border border-border bg-popover p-1.5 text-[11.5px] text-popover-foreground shadow-2xl"
          >
            <div className="truncate border-b border-border/60 px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
              {ct.title}
            </div>

            {/* Section 1: Window & Triage (matches stock T3 Code) */}
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void openThreadPopout(realRef);
                  } else {
                    flash("Pop out into window (real threads on desktop)");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                Pop out into window
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void (ct.pinned ? unpinThread(realRef) : pinThread(realRef));
                  }
                  togglePinOverride(ct.key, ct.pinned);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <PinIcon className="size-3.5 text-muted-foreground" />
                {ct.pinned ? "Unpin thread" : "Pin thread"}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void (ct.status === "settled" ? unsettleThread(realRef) : settleThread(realRef));
                  } else {
                    cycleDemoThreadStatus(ct.key);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <CheckCircle2Icon className="size-3.5 text-muted-foreground" />
                {ct.status === "settled" ? "Unsettle thread" : "Settle thread"}
              </button>
              <div className="flex items-center gap-1 px-2 py-1">
                <BellOffIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <span className="text-muted-foreground">Snooze:</span>
                {(
                  [
                    ["1h", 60 * 60_000],
                    ["3h", 3 * 60 * 60_000],
                    ["1d", 24 * 60 * 60_000],
                  ] as const
                ).map(([lbl, ms]) => (
                  <button
                    key={lbl}
                    type="button"
                    onClick={() => {
                      if (realRef) {
                        void snoozeThread(realRef, new Date(Date.now() + ms).toISOString());
                      } else {
                        flash(`Snoozed for ${lbl}`);
                      }
                      setContextMenu(null);
                    }}
                    className="rounded bg-muted/70 px-1.5 py-0.5 text-[10px] hover:bg-accent"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 2: Thread Management (matches stock T3 Code) */}
            <div className="border-t border-border/60 py-1">
              <button
                type="button"
                onClick={() => {
                  const nextTitle = window.prompt("Rename thread:", ct.title);
                  if (nextTitle && nextTitle.trim() && realRef) {
                    void updateThreadMetadata({
                      environmentId: realRef.environmentId,
                      input: {
                        threadId: realRef.threadId,
                        title: nextTitle.trim(),
                      },
                    });
                  } else if (nextTitle && nextTitle.trim()) {
                    flash(`Renamed to "${nextTitle.trim()}"`);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <PencilIcon className="size-3.5 text-muted-foreground" />
                Rename thread
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void regenerateThreadTitle({
                      environmentId: realRef.environmentId,
                      input: { threadId: realRef.threadId },
                    });
                  } else {
                    flash("Regenerating title…");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <RefreshCwIcon className="size-3.5 text-muted-foreground" />
                Regenerate title
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void markThreadUnread(realRef);
                  } else {
                    flash("Marked unread");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <MailOpenIcon className="size-3.5 text-muted-foreground" />
                Mark unread
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    openThreadWorkspaceDialog(realRef, "project-directory");
                  } else {
                    flash("Move to project… (real threads)");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <FolderInputIcon className="size-3.5 text-muted-foreground" />
                Move to project…
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    openThreadHandoffDialog(realRef);
                  } else {
                    flash("Continue on another machine… (real threads)");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <ArrowRightLeftIcon className="size-3.5 text-muted-foreground" />
                Continue on another machine…
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilter("environmentId", ct.environmentId);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <FilterIcon className="size-3.5 text-muted-foreground" />
                Filter by {ct.environmentLabel}
              </button>
            </div>

            {/* Section 3: Custom Workspace (Nested Threads, Groups, Labels) */}
            <div className="border-t border-border/60 py-1">
              <button
                type="button"
                onClick={() => {
                  if (!ct.isDemo) {
                    setPendingNewChildParentKey(ct.key);
                    void router.navigate({ to: "/new" });
                  } else {
                    setNewThreadEnvId(ct.environmentId);
                    setNewThreadModal({ open: true, parentKey: ct.key, groupId: ctGroupId });
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-primary hover:bg-accent"
              >
                <CornerDownRightIcon className="size-3.5" />
                + New nested child thread
              </button>
              {ctParentKey ? (
                <button
                  type="button"
                  onClick={() => {
                    setThreadParent(ct.key, null);
                    setContextMenu(null);
                  }}
                  className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
                >
                  <ArrowRightLeftIcon className="size-3.5 text-muted-foreground" />
                  Unnest to top-level
                </button>
              ) : null}

              <div className="px-2 pt-1.5 pb-1">
                <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Move to group
                </div>
                <div className="flex flex-wrap gap-1">
                  {groups.map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        assignThreadToGroup(ct.key, g.id);
                        setContextMenu(null);
                      }}
                      className={cn(
                        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px]",
                        ctGroupId === g.id
                          ? "bg-primary/20 text-primary ring-1 ring-primary/50"
                          : "bg-muted/70 text-foreground/80 hover:bg-accent",
                      )}
                    >
                      <span
                        className="size-1.5 rounded-full"
                        style={{ backgroundColor: g.color }}
                      />
                      {g.name}
                    </button>
                  ))}
                  {ctGroupId ? (
                    <button
                      type="button"
                      onClick={() => {
                        assignThreadToGroup(ct.key, null);
                        setContextMenu(null);
                      }}
                      className="rounded bg-muted/70 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent"
                    >
                      Ungroup
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="px-2 pt-1 pb-1">
                <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Labels
                </div>
                <div className="flex flex-wrap gap-1">
                  {labels.map((lbl) => {
                    const active = ctLabels.includes(lbl.id);
                    return (
                      <button
                        key={lbl.id}
                        type="button"
                        onClick={() => toggleThreadLabel(ct.key, lbl.id)}
                        className={cn(
                          "rounded-full px-1.5 py-0.5 text-[10px] font-medium",
                          active ? "ring-1 ring-foreground/40" : "opacity-55 hover:opacity-90",
                        )}
                        style={{ backgroundColor: `${lbl.color}25`, color: lbl.color }}
                      >
                        {lbl.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 4: Copy & Settings */}
            <div className="border-t border-border/60 py-1">
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void setThreadAutoSettle(realRef, false);
                    flash("Disabled auto-settle for this thread");
                  } else {
                    flash("Auto-settle toggled");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <ClockIcon className="size-3.5 text-muted-foreground" />
                Disable auto-settle
              </button>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(ct.id);
                  flash(`Copied thread ID: ${ct.id}`);
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <CopyIcon className="size-3.5 text-muted-foreground" />
                Copy thread ID
              </button>
              <button
                type="button"
                onClick={() => {
                  const link = `${window.location.origin}/#/${ct.environmentId}/${ct.id}`;
                  void navigator.clipboard?.writeText(link);
                  flash("Copied thread link");
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                Copy thread link
              </button>
              <button
                type="button"
                onClick={() => {
                  void router.navigate({ to: "/settings/projects" });
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <SettingsIcon className="size-3.5 text-muted-foreground" />
                Project settings
              </button>
            </div>

            {/* Section 5: Archive & Delete */}
            <div className="border-t border-border/60 py-1">
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    void archiveThread(realRef);
                  } else {
                    cycleDemoThreadStatus(ct.key);
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <ArchiveIcon className="size-3.5 text-muted-foreground" />
                Archive thread
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef && window.confirm(`Delete "${ct.title}"?`)) {
                    void deleteThread(realRef);
                  } else if (!realRef) {
                    flash("Delete thread (disabled on demo data)");
                  }
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-destructive hover:bg-destructive/15"
              >
                <Trash2Icon className="size-3.5" />
                Delete
              </button>
            </div>
          </div>
        );
      })() : null}
    </div>
  );
}