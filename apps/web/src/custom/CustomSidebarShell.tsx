import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentThreadShell } from "@t3tools/client-runtime/state/shell";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
  BookmarkIcon,
  StickyNoteIcon,
  ArrowRightLeftIcon,
  CopyIcon,
  ExternalLinkIcon,
  BellOffIcon,
  FolderInputIcon,
  MailOpenIcon,
  PanelTopIcon,
  PencilIcon,
  RefreshCwIcon,
  Rows3Icon,
  Trash2Icon,
  CheckCircle2Icon,
  CheckSquareIcon,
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
  FolderPlusIcon,
  HomeIcon,
  LayersIcon,
  LayoutGridIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  NetworkIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  UploadIcon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";

import {
  useConnectedEnvironmentIds,
  useEnvironments,
  usePrimaryEnvironmentId,
} from "../state/environments";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { openCommandPalette } from "../commandPaletteBus";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { useThreadActions } from "../hooks/useThreadActions";
import { popOutThread } from "../threadPopoutActions";
import { useMessages } from "gt-react";
import { openThreadHandoffDialog } from "../state/threadHandoff";
import { openThreadWorkspaceDialog } from "../state/threadWorkspace";
import { environmentThreadShells, threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { useProjects } from "../state/entities";
import ThreadSidebar from "../components/Sidebar";
import { useSidebar } from "../components/ui/sidebar";
import { SidebarHostPressureWarning } from "../components/sidebar/SidebarHostPressureWarning";
import { SidebarProviderUpdatePill } from "../components/sidebar/SidebarProviderUpdatePill";
import {
  SidebarUpdateArchitectureWarning,
  SidebarUpdatePill,
} from "../components/sidebar/SidebarUpdatePill";
import { SidebarMenu } from "../components/ui/sidebar";
import type { SidebarRouteReveal } from "../components/sidebar/routeReveal";
import { cn } from "../lib/utils";
import { BulkActionConfirmModal } from "./BulkActionConfirmModal";
import { extractCouncilThreadKeys, formatCouncilPhaseLabel } from "./councilEngine";
import { extractSwarmOrchestratorKeys, formatSwarmPhaseLabel } from "./swarmEngine";
import { GroupIcon } from "./GroupIconBadge";
import { MultiSelectDropdown } from "./MultiSelectDropdown";
import { createInitialDemoEnvironments } from "./demoData";
import {
  type BulkEligibilityResult,
  buildHierarchicalGroupOptions,
  expandGroupFilterIds,
  filterBulkEligibleThreads,
  formatTimeFilterChip,
  getGroupContainerStyle,
  getGroupHeaderStyle,
  getLabelBadgeStyle,
  matchesStatusFilter,
  matchesTimeWindow,
  resolveAutoGroupId,
  resolveThreadActivityMs,
  resolveTimeWindowMs,
} from "./filterUtils";
import type {
  CustomEnvironmentItem,
  CustomThreadItem,
  CustomThreadStatus,
} from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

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

function deriveRealStatus(shell: EnvironmentThreadShell): CustomThreadStatus {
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
  const m = useMessages();
  const { isMobile, setOpenMobile } = useSidebar();
  const closeMobileIfOpen = () => {
    if (isMobile) setOpenMobile(false);
  };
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
    activeDraftThread,
    activeThread,
    defaultProjectRef,
    handleNewThread,
  } = useHandleNewThread();

  const startNativeNewThread = () => {
    const targetRef =
      (activeThread ? scopeProjectRef(activeThread.environmentId, activeThread.projectId) : null) ??
      (activeDraftThread
        ? scopeProjectRef(activeDraftThread.environmentId, activeDraftThread.projectId)
        : null) ??
      defaultProjectRef;
    if (targetRef) {
      void handleNewThread(targetRef);
    } else {
      setStatusNotice("No project available for new thread");
      setTimeout(() => setStatusNotice(null), 2400);
    }
  };

  const {
    sidebarMode,
    demoMode,
    filtersExpanded,
    activeSurface,
    openHome,
    openFeed,
    openCanvas,
    openSpace,
    openCouncil,
    openCouncilLaunchModal,
    councils,
    openSwarm,
    openSwarmOverview,
    openSwarmLaunchModal,
    swarms,
    closeSurface,
    openGroupContextPicker,
    setPendingNewGroup,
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
    toggleArrayFilter,
    toggleStatusFilter,
    setCustomHours,
    resetFilters,
    createGroup,
    toggleGroupCollapsed,
    reorderGroup,
    moveGroup,
    setGroupParent,
    setGroupAutoPatterns,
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
  const [newGroupParentId, setNewGroupParentId] = useState<string>("");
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
  const [draggingGroupId, setDraggingGroupId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importJsonText, setImportJsonText] = useState("");
  const [renameModal, setRenameModal] = useState<{
    threadKey: string;
    environmentId: string;
    threadId: string;
    isDemo: boolean;
    value: string;
  } | null>(null);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedKeys, setSelectedKeys] = useState<Set<string>>(new Set());
  const [bulkConfirm, setBulkConfirm] = useState<{
    action: "settle" | "archive";
    result: BulkEligibilityResult;
  } | null>(null);

  useEffect(() => {
    if (!selectMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSelectMode(false);
        setSelectedKeys(new Set());
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode]);

  const toggleSelectKey = (key: string) => {
    setSelectedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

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
  const primaryEnvironmentId = usePrimaryEnvironmentId();
  const connectedEnvIds = useConnectedEnvironmentIds();
  const realProjects = useProjects();
  const realShells = useAtomValue(environmentThreadShells.threadShellsAtom);

  const showDemo = demoMode;

  const environments: CustomEnvironmentItem[] = useMemo(() => {
    const primaryId = primaryEnvironmentId ? String(primaryEnvironmentId) : null;
    const real: CustomEnvironmentItem[] = realEnvironments.environments.map((env) => {
      const id = String(env.environmentId);
      return {
        id,
        label: env.label || id,
        device: env.displayUrl || env.label || id,
        connected: connectedEnvIds.includes(env.environmentId),
        isPrimary: primaryId !== null && id === primaryId,
      };
    });
    real.sort((a, b) => {
      if (a.isPrimary && !b.isPrimary) return -1;
      if (!a.isPrimary && b.isPrimary) return 1;
      if (a.connected && !b.connected) return -1;
      if (!a.connected && b.connected) return 1;
      return a.label.localeCompare(b.label);
    });
    if (showDemo) {
      return [...real, ...createInitialDemoEnvironments()];
    }
    return real;
  }, [realEnvironments, primaryEnvironmentId, connectedEnvIds, showDemo]);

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
          : s.lineage?.parentThreadId
            ? `${envId}:${s.lineage.parentThreadId}`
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
          updatedAtMs: resolveThreadActivityMs(s),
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

  // Direct + inherited + auto-matched group membership
  const groupOfThread = useMemo(() => {
    const direct = new Map<string, string>();
    for (const g of groups) {
      for (const k of g.memberThreadKeys) {
        direct.set(k, g.id);
      }
    }
    const resolved = new Map<string, string>(direct);
    for (const t of allThreads) {
      if (resolved.has(t.key)) continue;
      let cur = effectiveParentOf.get(t.key);
      const seen = new Set<string>([t.key]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const gid = direct.get(cur);
        if (gid) {
          resolved.set(t.key, gid);
          break;
        }
        cur = effectiveParentOf.get(cur);
      }
      if (!resolved.has(t.key)) {
        const autoId = resolveAutoGroupId(t, groups);
        if (autoId) resolved.set(t.key, autoId);
      }
    }
    return resolved;
  }, [groups, allThreads, effectiveParentOf]);

  // Direct + inherited labels for nested child threads
  const effectiveLabelsOfThread = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const t of allThreads) {
      const own = threadLabels[t.key] ?? [];
      if (own.length > 0) {
        map.set(t.key, own);
        continue;
      }
      let cur = effectiveParentOf.get(t.key);
      const seen = new Set<string>([t.key]);
      while (cur && !seen.has(cur)) {
        seen.add(cur);
        const pLabels = threadLabels[cur];
        if (pLabels && pLabels.length > 0) {
          map.set(t.key, pLabels);
          break;
        }
        cur = effectiveParentOf.get(cur);
      }
    }
    return map;
  }, [allThreads, threadLabels, effectiveParentOf]);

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
    if (filters.environmentIds.length > 0) n++;
    if (filters.projectIds.length > 0) n++;
    if (filters.groupIds.length > 0) n++;
    if (filters.labelIds.length > 0) n++;
    if (filters.statuses.length > 0) n++;
    if (resolveTimeWindowMs(filters.timeWindow, filters.customHours) !== null) n++;
    return n;
  }, [filters]);

  const matchesFilter = (t: CustomThreadItem): boolean => {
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
    if (filters.labelIds.length > 0) {
      const tLabels = effectiveLabelsOfThread.get(t.key) ?? [];
      if (!filters.labelIds.some((lid) => tLabels.includes(lid))) return false;
    }
    if (
      !matchesTimeWindow(
        t.updatedAtMs,
        filters.timeWindow,
        filters.customHours,
        filters.timeDirection,
        Date.now(),
        t.status === "working",
      )
    ) {
      return false;
    }
    if (filters.query.trim()) {
      const q = filters.query.trim().toLowerCase();
      const tLabels = (effectiveLabelsOfThread.get(t.key) ?? [])
        .map((id) => labelById.get(id)?.name ?? "")
        .join(" ");
      const grpName = groups.find((g) => g.id === groupOfThread.get(t.key))?.name ?? "";
      const hay = `${t.title} ${t.environmentLabel} ${t.deviceLabel} ${t.projectName} ${t.branch ?? ""} ${tLabels} ${grpName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  };

  const councilThreadKeys = useMemo(() => extractCouncilThreadKeys(councils), [councils]);
  const activeCouncils = useMemo(() => councils.filter((c) => !c.archived), [councils]);
  const swarmOrchKeys = useMemo(() => extractSwarmOrchestratorKeys(swarms), [swarms]);
  const activeSwarms = useMemo(() => swarms.filter((s) => !s.archived), [swarms]);

  const isCollapsedIntoSurface = (t: CustomThreadItem): boolean =>
    councilThreadKeys.has(t.key) ||
    swarmOrchKeys.has(t.key) ||
    (t.nativeParentKey !== null && swarmOrchKeys.has(t.nativeParentKey));

  const filteredThreads = useMemo(() => {
    const directlyMatching = new Set(
      allThreads
        .filter((t) => !isCollapsedIntoSurface(t) && matchesFilter(t))
        .map((t) => t.key),
    );
    // Keep parent visible if any child matches so nested hierarchy stays intact
    const visible = new Set(directlyMatching);
    for (const k of directlyMatching) {
      let cur = effectiveParentOf.get(k);
      while (cur) {
        if (!councilThreadKeys.has(cur) && !swarmOrchKeys.has(cur)) visible.add(cur);
        cur = effectiveParentOf.get(cur);
      }
    }
    return allThreads
      .filter((t) => !councilThreadKeys.has(t.key) && visible.has(t.key))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [allThreads, councilThreadKeys, filters, groupOfThread, threadLabels, labelById, groups, effectiveParentOf]);

  const parentsWithWorkingChild = useMemo(() => {
    const s = new Set<string>();
    for (const [parentKey, kids] of childrenByParent) {
      if (kids.some((c) => c.status === "working" || c.hasPendingApproval)) {
        s.add(parentKey);
      }
    }
    return s;
  }, [childrenByParent]);

  const bulkFilterSettle = useMemo(
    () => filterBulkEligibleThreads(filteredThreads, "settle", parentsWithWorkingChild),
    [filteredThreads, parentsWithWorkingChild],
  );
  const bulkFilterArchive = useMemo(
    () => filterBulkEligibleThreads(filteredThreads, "archive", parentsWithWorkingChild),
    [filteredThreads, parentsWithWorkingChild],
  );

  const pinnedThreads = useMemo(
    () =>
      filteredThreads
        .filter((t) => t.pinned && !effectiveParentOf.has(t.key))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [filteredThreads, effectiveParentOf],
  );

  const workingThreads = useMemo(() => {
    const rawWorking = filteredThreads.filter((t) => !t.pinned && t.status === "working");
    const rawSet = new Set(rawWorking.map((t) => t.key));
    return rawWorking
      .filter((t) => {
        const parent = effectiveParentOf.get(t.key);
        return !parent || !rawSet.has(parent);
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [filteredThreads, effectiveParentOf]);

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

  const topLevelGroups = useMemo(
    () => groups.filter((g) => !g.parentGroupId),
    [groups],
  );

  const hierarchicalGroupOptions = useMemo(
    () => buildHierarchicalGroupOptions(groups),
    [groups],
  );

  // Top-level groups with nested 1-level subgroups (preserving user-defined order)
  const sortedGroupSections = useMemo(() => {
    const topIds = new Set(topLevelGroups.map((g) => g.id));
    const subsByParent = new Map<string, typeof groups>();
    const orphans: typeof groups = [];
    for (const g of groups) {
      if (!g.parentGroupId) continue;
      if (topIds.has(g.parentGroupId)) {
        const list = subsByParent.get(g.parentGroupId) ?? [];
        list.push(g);
        subsByParent.set(g.parentGroupId, list);
      } else {
        orphans.push(g);
      }
    }
    return [...topLevelGroups, ...orphans]
      .map((g) => {
        const roots = remainingRootThreads.filter((t) => groupOfThread.get(t.key) === g.id);
        const subgroups = (subsByParent.get(g.id) ?? [])
          .map((sub) => {
            const subRoots = remainingRootThreads.filter(
              (t) => groupOfThread.get(t.key) === sub.id,
            );
            return { group: sub, roots: subRoots };
          })
          .filter((s) => s.roots.length > 0 || activeFilterCount === 0);
        const totalCount =
          roots.length + subgroups.reduce((sum, s) => sum + s.roots.length, 0);
        return { group: g, roots, subgroups, totalCount };
      })
      .filter((s) => s.totalCount > 0 || activeFilterCount === 0);
  }, [groups, topLevelGroups, remainingRootThreads, groupOfThread, activeFilterCount]);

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

  const openThread = (t: CustomThreadItem, opts?: { asTab?: boolean }) => {
    closeSurface();
    closeMobileIfOpen();
    if (opts?.asTab) {
      openTab(t.key);
    }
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
      startNativeNewThread();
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
    setImportJsonText("");
    setImportModalOpen(true);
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
    const tLabelIds = effectiveLabelsOfThread.get(t.key) ?? [];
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
            const x = Math.min(e.clientX, window.innerWidth - 252);
            const desiredH = Math.min(window.innerHeight - 24, 560);
            const y = Math.min(e.clientY, window.innerHeight - desiredH - 12);
            setContextMenu({ threadKey: t.key, x: Math.max(8, x), y: Math.max(12, y) });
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

          {selectMode ? (
            <input
              type="checkbox"
              checked={selectedKeys.has(t.key)}
              onChange={() => toggleSelectKey(t.key)}
              onClick={(e) => e.stopPropagation()}
              className="mt-1 size-3.5 shrink-0 cursor-pointer rounded accent-primary"
              aria-label={`Select ${t.title}`}
            />
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              if (selectMode) {
                toggleSelectKey(t.key);
                return;
              }
              openThread(t, { asTab: e.ctrlKey || e.metaKey });
            }}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                openThread(t, { asTab: true });
              }
            }}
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
                    className="inline-flex items-center gap-1 rounded-full border px-1.5 py-0.25 text-[9.5px] font-semibold shadow-2xs"
                    style={getLabelBadgeStyle(lbl.color)}
                  >
                    {lbl.name}
                  </span>
                );
              })}
            </div>
          </button>

          {/* Hover quick actions: Open in Tab, + Child, Archive & More */}
          <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                openThread(t, { asTab: true });
              }}
              className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-foreground"
              title="Open in Tab (or Ctrl+Click / Middle-click)"
            >
              <PanelTopIcon className="size-3" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!t.isDemo) {
                  setPendingNewChildParentKey(t.key);
                  startNativeNewThread();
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
            {t.status !== "archived" ? (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  if (!t.isDemo) {
                    const ref = scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId);
                    void archiveThread(ref);
                  }
                  setStatusNotice(`Archived "${t.title}"`);
                  setTimeout(() => setStatusNotice(null), 2200);
                }}
                className="flex size-5 items-center justify-center rounded text-muted-foreground hover:bg-background hover:text-amber-500"
                title="Archive thread"
              >
                <ArchiveIcon className="size-3" />
              </button>
            ) : null}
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
        <div className="flex h-[var(--workspace-topbar-height)] shrink-0 items-center justify-between border-b border-border/60 pr-2.5 pl-[calc(var(--workspace-controls-left,0.75rem)+2.25rem)]">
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
      {/* Header: clears native top-left [|<] sidebar toggle cleanly */}
      <div className="space-y-1.5 border-b border-border/50 px-2.5 pt-[calc(var(--workspace-topbar-height,2.25rem)+0.15rem)] pb-2">
        {/* Quick Home + Feed + Attach Group strip */}
        <div className="flex items-center gap-1 text-[11px]">
          <button
            type="button"
            onClick={() => {
              if (activeSurface.kind === "home") closeSurface();
              else openHome();
              closeMobileIfOpen();
            }}
            className={cn(
              "flex flex-1 items-center justify-between gap-1 rounded-full border px-2.5 py-1 font-medium transition-colors",
              activeSurface.kind === "home"
                ? "border-border bg-foreground/10 text-foreground"
                : "border-border/50 bg-background/50 text-foreground/80 hover:border-border hover:bg-accent hover:text-foreground",
            )}
            title="Home overview (Alt+H)"
          >
            <span className="inline-flex items-center gap-1">
              <HomeIcon className="size-3.5" />
              Home
            </span>
            {allThreads.filter((t) => t.status !== "archived" && t.hasPendingApproval).length > 0 ? (
              <span className="rounded-full bg-amber-500/20 px-1.5 py-0 text-[10px] font-semibold text-amber-500">
                {allThreads.filter((t) => t.status !== "archived" && t.hasPendingApproval).length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeSurface.kind === "feed") closeSurface();
              else openFeed();
              closeMobileIfOpen();
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[10.5px] font-medium transition-colors",
              activeSurface.kind === "feed"
                ? "border-border bg-foreground/10 text-foreground"
                : "border-border/50 bg-background/50 text-foreground/80 hover:border-border hover:bg-accent hover:text-foreground",
            )}
            title="Agent Feed (Alt+F)"
          >
            <Rows3Icon className="size-3" />
            Feed
          </button>
          <button
            type="button"
            onClick={() => {
              if (activeSurface.kind === "canvas") closeSurface();
              else openCanvas();
              closeMobileIfOpen();
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10.5px] font-medium transition-colors",
              activeSurface.kind === "canvas"
                ? "border-border bg-foreground/10 text-foreground"
                : "border-border/50 bg-background/50 text-foreground/80 hover:border-border hover:bg-accent hover:text-foreground",
            )}
            title="Fleet Canvas (Alt+C)"
          >
            <NetworkIcon className="size-3" />
            Canvas
          </button>
          <button
            type="button"
            onClick={() => {
              openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null);
              closeMobileIfOpen();
            }}
            className="inline-flex items-center gap-1 rounded-full border border-border/50 bg-background/50 px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground transition-colors hover:border-border hover:bg-accent hover:text-foreground"
            title="Attach Group Context to composer (Alt+G)"
          >
            <LayersIcon className="size-3" />
            Ref
          </button>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setOpenMobile(false)}
              className="flex size-7 shrink-0 items-center justify-center rounded-md border border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Close sidebar"
              title="Close sidebar"
            >
              <XIcon className="size-3.5" />
            </button>
          ) : null}
        </div>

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
                startNativeNewThread();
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
            onClick={() => {
              closeMobileIfOpen();
              openSwarmLaunchModal();
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors",
              activeSurface.kind === "swarm"
                ? "border-sky-500/50 bg-sky-500/15 text-sky-400"
                : "border-sky-500/35 bg-sky-500/[0.07] text-sky-400 hover:bg-sky-500/15",
            )}
            title="Launch Agent Swarm (Alt+S to view Swarms)"
          >
            <WorkflowIcon className="size-3" />
            Swarm
          </button>

          <button
            type="button"
            onClick={() => {
              closeMobileIfOpen();
              openCouncilLaunchModal();
            }}
            className={cn(
              "inline-flex items-center justify-center gap-1 rounded-md border px-2 py-1 font-medium transition-colors",
              activeSurface.kind === "council"
                ? "border-violet-500/50 bg-violet-500/15 text-violet-400"
                : "border-violet-500/35 bg-violet-500/[0.07] text-violet-400 hover:bg-violet-500/15",
            )}
            title="Convene Advisory Council (Alt+K to view Councils)"
          >
            <UsersIcon className="size-3" />
            Council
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
            onClick={() => {
              closeMobileIfOpen();
              openCommandPalette({ open: "add-project" });
            }}
            className="flex size-6.5 shrink-0 items-center justify-center rounded-md border border-border/70 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Add project / repository…"
          >
            <FolderPlusIcon className="size-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !selectMode;
              setSelectMode(next);
              if (!next) setSelectedKeys(new Set());
            }}
            className={cn(
              "flex size-6.5 shrink-0 items-center justify-center rounded-md border transition-colors",
              selectMode
                ? "border-primary/60 bg-primary/15 text-primary"
                : "border-border/70 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title={selectMode ? "Exit multi-select mode (Esc)" : "Select multiple threads for bulk actions"}
          >
            <CheckSquareIcon className="size-3" />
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

      {/* Quiet Environment Visibility Strip (local primary pinned first; wheel-scrollable) */}
      <div
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
        className="flex items-center gap-1 overflow-x-auto border-b border-border/40 px-2.5 py-1.5 [scrollbar-width:thin]"
      >
        {environments.map((env) => {
          const workingCount = allThreads.filter(
            (t) => t.environmentId === env.id && t.status === "working",
          ).length;
          const active = filters.environmentIds.includes(env.id);
          return (
            <button
              key={env.id}
              type="button"
              onClick={() => toggleArrayFilter("environmentIds", env.id)}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                active
                  ? "border-primary/60 bg-primary/15 text-primary"
                  : "border-border/60 bg-background/50 text-muted-foreground hover:text-foreground",
              )}
              title={`${env.device}${env.isPrimary ? " (this machine)" : ""} — click to filter, scroll horizontally for more`}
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

      {/* Saved Filter Lenses (1-click views; wheel-scrollable with hover × delete) */}
      {savedLenses.length > 0 ? (
        <div
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="flex items-center gap-1 overflow-x-auto border-b border-border/40 bg-muted/15 px-2.5 py-1 text-[10px] [scrollbar-width:thin]"
        >
          <BookmarkIcon className="size-2.5 shrink-0 text-muted-foreground/70" />
          {savedLenses.map((lens) => {
            const isMatch =
              JSON.stringify(lens.filters) === JSON.stringify(filters);
            return (
              <div
                key={lens.id}
                className={cn(
                  "group/lens inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition-colors",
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
                  className="inline-flex opacity-50 transition-opacity hover:opacity-100"
                  title={`Delete "${lens.name}" preset`}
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

          {/* Multi-select Status filter (All resets; individual chips toggle) */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setFilter("statuses", [])}
              className={cn(
                "rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors",
                filters.statuses.length === 0
                  ? "bg-primary text-primary-foreground"
                  : "bg-background/80 text-muted-foreground hover:text-foreground",
              )}
              title="Show all active statuses (click individual statuses to multi-select)"
            >
              All
            </button>
            {(["working", "idle", "settled", "archived"] as const).map((st) => {
              const selected = filters.statuses.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => toggleStatusFilter(st)}
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-medium capitalize transition-colors",
                    selected
                      ? "bg-primary text-primary-foreground"
                      : "bg-background/80 text-muted-foreground hover:text-foreground",
                  )}
                  title={`Toggle ${st} (multi-select supported)`}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {/* Time window filter: Row 1 (Last | Older than + custom hrs), Row 2 (quick presets) */}
          <div className="space-y-1">
            <div className="flex items-center gap-1">
              <ClockIcon className="size-3 shrink-0 text-muted-foreground" />
              <div
                className={cn(
                  "inline-flex rounded border border-border/70 bg-background/80 p-0.5 text-[10px] transition-opacity",
                  filters.timeWindow === "all" && "opacity-60",
                )}
              >
                <button
                  type="button"
                  onClick={() => setFilter("timeDirection", "within")}
                  className={cn(
                    "rounded px-1.5 py-0.25 font-medium transition-colors",
                    filters.timeDirection === "within"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  title="Threads updated within the last N hours"
                >
                  Last
                </button>
                <button
                  type="button"
                  onClick={() => setFilter("timeDirection", "older")}
                  className={cn(
                    "rounded px-1.5 py-0.25 font-medium transition-colors",
                    filters.timeDirection === "older"
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                  title="Threads older than N hours (great for cleanup sweeps)"
                >
                  Older than
                </button>
              </div>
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
                  "ml-auto w-14 rounded border px-1.5 py-0.5 text-[10px] tabular-nums focus:border-primary focus:outline-none",
                  filters.timeWindow === "custom" && filters.customHours.trim()
                    ? "border-primary bg-primary/15 text-primary font-medium"
                    : "border-border/70 bg-background/80 text-foreground",
                )}
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 pl-4">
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
                  {tw === "all" ? "Any" : tw}
                </button>
              ))}
            </div>
          </div>

          {/* Multi-select Environment / Project / Group / Label dropdowns (2×2 grid) */}
          <div className="grid grid-cols-2 gap-1.5">
            <MultiSelectDropdown
              placeholder="All envs"
              pluralNoun="envs"
              options={environments.map((e) => ({
                id: e.id,
                label: e.label,
                dotColor: e.connected ? "#34d399" : "#94a3b8",
              }))}
              selectedIds={filters.environmentIds}
              onToggle={(id) => toggleArrayFilter("environmentIds", id)}
              onClear={() => setFilter("environmentIds", [])}
            />

            <MultiSelectDropdown
              placeholder="All projects"
              pluralNoun="projects"
              options={distinctProjects.map((p) => ({ id: p.id, label: p.name }))}
              selectedIds={filters.projectIds}
              onToggle={(id) => toggleArrayFilter("projectIds", id)}
              onClear={() => setFilter("projectIds", [])}
            />

            <MultiSelectDropdown
              placeholder="All groups"
              pluralNoun="groups"
              options={[
                { id: "ungrouped", label: "Ungrouped" },
                ...hierarchicalGroupOptions,
              ]}
              selectedIds={filters.groupIds}
              onToggle={(id) => toggleArrayFilter("groupIds", id)}
              onClear={() => setFilter("groupIds", [])}
            />

            <MultiSelectDropdown
              placeholder="All labels"
              pluralNoun="labels"
              options={labels.map((l) => ({ id: l.id, label: `#${l.name}`, dotColor: l.color }))}
              selectedIds={filters.labelIds}
              onToggle={(id) => toggleArrayFilter("labelIds", id)}
              onClear={() => setFilter("labelIds", [])}
            />
          </div>

          {activeFilterCount > 0 ? (
            <div className="space-y-1.5 pt-0.5">
              <div className="flex items-center gap-1.5">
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
              {bulkFilterSettle.eligible.length > 0 || bulkFilterArchive.eligible.length > 0 ? (
                <div className="flex items-center gap-1.5 border-t border-border/40 pt-1.5">
                  {bulkFilterSettle.eligible.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkConfirm({ action: "settle", result: bulkFilterSettle })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border/70 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-accent"
                      title="Review and settle matching non-pinned, non-working threads"
                    >
                      <CheckCircle2Icon className="size-3 text-primary" />
                      Settle {bulkFilterSettle.eligible.length}
                    </button>
                  ) : null}
                  {bulkFilterArchive.eligible.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkConfirm({ action: "archive", result: bulkFilterArchive })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border/70 bg-background/80 px-2 py-0.5 text-[10px] font-medium text-foreground hover:bg-accent"
                      title="Review and archive matching non-pinned, non-working threads"
                    >
                      <ArchiveIcon className="size-3 text-amber-500" />
                      Archive {bulkFilterArchive.eligible.length}
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : activeFilterCount > 0 ? (
        <div className="flex flex-wrap items-center gap-1 border-b border-border/40 bg-muted/20 px-2.5 py-1 text-[10px]">
          <FilterIcon className="size-2.5 text-primary" />
          {filters.statuses.length > 0 ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.statuses.join(" + ")}
            </span>
          ) : null}
          {resolveTimeWindowMs(filters.timeWindow, filters.customHours) !== null ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {formatTimeFilterChip(filters.timeWindow, filters.customHours, filters.timeDirection)}
            </span>
          ) : null}
          {filters.environmentIds.length > 0 ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.environmentIds.length === 1
                ? environments.find((e) => e.id === filters.environmentIds[0])?.label ?? "1 env"
                : `${filters.environmentIds.length} envs`}
            </span>
          ) : null}
          {filters.projectIds.length > 0 ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.projectIds.length === 1
                ? distinctProjects.find((p) => p.id === filters.projectIds[0])?.name ?? "1 project"
                : `${filters.projectIds.length} projects`}
            </span>
          ) : null}
          {filters.groupIds.length > 0 ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.groupIds.length === 1
                ? filters.groupIds[0] === "ungrouped"
                  ? "Ungrouped"
                  : groups.find((g) => g.id === filters.groupIds[0])?.name ?? "1 group"
                : `${filters.groupIds.length} groups`}
            </span>
          ) : null}
          {filters.labelIds.length > 0 ? (
            <span className="rounded bg-primary/15 px-1.5 py-0.5 text-primary">
              {filters.labelIds.length === 1
                ? `#${labelById.get(filters.labelIds[0]!)?.name ?? "label"}`
                : `${filters.labelIds.length} labels`}
            </span>
          ) : null}
          {bulkFilterSettle.eligible.length > 0 ? (
            <button
              type="button"
              onClick={() => setBulkConfirm({ action: "settle", result: bulkFilterSettle })}
              className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-medium text-foreground hover:bg-accent"
              title="Settle matching threads (excludes pinned & working)"
            >
              Settle {bulkFilterSettle.eligible.length}
            </button>
          ) : null}
          {bulkFilterArchive.eligible.length > 0 ? (
            <button
              type="button"
              onClick={() => setBulkConfirm({ action: "archive", result: bulkFilterArchive })}
              className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-medium text-foreground hover:bg-accent"
              title="Archive matching threads (excludes pinned & working)"
            >
              Archive {bulkFilterArchive.eligible.length}
            </button>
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
        {/* 0a. SWARMS (collapsible, shows active multi-provider agent swarms) */}
        {activeSwarms.length > 0 ? (
          <section>
            <div className="mb-1 flex items-center gap-1 px-2 py-0.5">
              <button
                type="button"
                onClick={() => toggleSectionCollapsed("swarms")}
                className="flex flex-1 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-400/90 hover:text-sky-300"
              >
                {collapsedSections["swarms"] ? (
                  <ChevronRightIcon className="size-3" />
                ) : (
                  <ChevronDownIcon className="size-3" />
                )}
                <WorkflowIcon className="size-2.5" />
                <span>Swarms</span>
                <span className="ml-auto text-[10px] font-normal">{activeSwarms.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openSwarmOverview();
                }}
                className="rounded px-1 py-0.5 text-[9.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                title="Open All Swarms Overview"
              >
                All
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openSwarmLaunchModal();
                }}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                title="Launch new Swarm"
              >
                <PlusIcon className="size-3" />
              </button>
            </div>
            {!collapsedSections["swarms"] ? (
              <div className="space-y-0.5">
                {activeSwarms.map((room) => {
                  const activeWorkerCount = allThreads.filter(
                    (t) =>
                      t.status === "working" && t.nativeParentKey === room.orchestratorThreadKey,
                  ).length;
                  const needsApproval = allThreads.some(
                    (t) =>
                      t.hasPendingApproval &&
                      (t.key === room.orchestratorThreadKey ||
                        t.nativeParentKey === room.orchestratorThreadKey),
                  );
                  const isActive =
                    activeSurface.kind === "swarm" && activeSurface.swarmId === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        openSwarm(room.id);
                        closeMobileIfOpen();
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors",
                        isActive
                          ? "bg-sky-500/15 text-foreground ring-1 ring-sky-500/35"
                          : "text-foreground/85 hover:bg-accent/70 hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          needsApproval
                            ? "bg-amber-400"
                            : activeWorkerCount > 0
                              ? "animate-pulse bg-emerald-400"
                              : "bg-sky-400/80",
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">{room.title}</span>
                      <span className="shrink-0 font-mono text-[9.5px] text-muted-foreground">
                        {activeWorkerCount}/{room.maxActiveWorkers}
                      </span>
                      <span className="shrink-0 text-[9.5px] text-muted-foreground">
                        {formatSwarmPhaseLabel(room.phase)}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 0. COUNCILS (collapsible, shows active multi-model advisory councils) */}
        {activeCouncils.length > 0 ? (
          <section>
            <div className="mb-1 flex items-center gap-1 px-2 py-0.5">
              <button
                type="button"
                onClick={() => toggleSectionCollapsed("councils")}
                className="flex flex-1 items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-violet-400/90 hover:text-violet-300"
              >
                {collapsedSections["councils"] ? (
                  <ChevronRightIcon className="size-3" />
                ) : (
                  <ChevronDownIcon className="size-3" />
                )}
                <UsersIcon className="size-2.5" />
                <span>Councils</span>
                <span className="ml-auto text-[10px] font-normal">{activeCouncils.length}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openCouncilLaunchModal();
                }}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                title="Launch new Council"
              >
                <PlusIcon className="size-3" />
              </button>
            </div>
            {!collapsedSections["councils"] ? (
              <div className="space-y-0.5">
                {activeCouncils.map((room) => {
                  const latestCycle =
                    (room.activeCycleId
                      ? room.cycles.find((c) => c.id === room.activeCycleId)
                      : null) ?? room.cycles[room.cycles.length - 1];
                  const isWorking =
                    latestCycle?.phase === "opening" ||
                    latestCycle?.phase === "critique_1" ||
                    latestCycle?.phase === "critique_2" ||
                    latestCycle?.phase === "chairman";
                  const isActive =
                    activeSurface.kind === "council" && activeSurface.councilId === room.id;
                  return (
                    <button
                      key={room.id}
                      type="button"
                      onClick={() => {
                        openCouncil(room.id);
                        closeMobileIfOpen();
                      }}
                      className={cn(
                        "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] transition-colors",
                        isActive
                          ? "bg-violet-500/15 text-foreground ring-1 ring-violet-500/35"
                          : "text-foreground/85 hover:bg-accent/70 hover:text-foreground",
                      )}
                    >
                      <span
                        className={cn(
                          "size-2 shrink-0 rounded-full",
                          isWorking ? "animate-pulse bg-emerald-400" : "bg-violet-400/80",
                        )}
                      />
                      <span className="min-w-0 flex-1 truncate font-medium">{room.title}</span>
                      <span className="flex shrink-0 items-center -space-x-1">
                        {room.seats.slice(0, 4).map((s) => (
                          <span
                            key={s.seatId}
                            className="size-2 rounded-full ring-1 ring-background"
                            style={{ backgroundColor: s.color }}
                          />
                        ))}
                      </span>
                      {latestCycle ? (
                        <span className="shrink-0 text-[9.5px] text-muted-foreground">
                          {formatCouncilPhaseLabel(latestCycle.phase)}
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ) : null}
          </section>
        ) : null}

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
                {workingThreads.map((t) => renderThreadRow(t, 0, true))}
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
              <div className="mx-1.5 space-y-1">
                <div className="flex gap-1">
                  <input
                    type="text"
                    autoFocus
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && newGroupName.trim()) {
                        createGroup(newGroupName, newGroupParentId || null);
                        setNewGroupName("");
                        setNewGroupParentId("");
                        setNewGroupOpen(false);
                      }
                    }}
                    placeholder={newGroupParentId ? "Subgroup name…" : "Group name…"}
                    className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (!newGroupName.trim()) return;
                      createGroup(newGroupName, newGroupParentId || null);
                      setNewGroupName("");
                      setNewGroupParentId("");
                      setNewGroupOpen(false);
                    }}
                    className="rounded bg-primary px-2 py-1 text-[10.5px] font-medium text-primary-foreground"
                  >
                    Add
                  </button>
                </div>
                {topLevelGroups.length > 0 ? (
                  <select
                    value={newGroupParentId}
                    onChange={(e) => setNewGroupParentId(e.target.value)}
                    className="w-full rounded border border-border/70 bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground"
                  >
                    <option value="">Top-level group</option>
                    {topLevelGroups.map((pg) => (
                      <option key={pg.id} value={pg.id}>
                        Subgroup inside {pg.name}
                      </option>
                    ))}
                  </select>
                ) : null}
              </div>
            ) : null}

            {sortedGroupSections.map(({ group, roots, subgroups, totalCount }, groupIndex) => (
              <div
                key={group.id}
                onDragOver={(e) => {
                  if (!draggingKey && !draggingGroupId) return;
                  e.preventDefault();
                  setDropTarget(draggingGroupId ? `reorder-group:${group.id}` : `group:${group.id}`);
                }}
                onDragLeave={() => {
                  if (
                    dropTarget === `group:${group.id}` ||
                    dropTarget === `reorder-group:${group.id}`
                  ) {
                    setDropTarget(null);
                  }
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const draggedGrp = e.dataTransfer.getData("text/t3-group-id") || draggingGroupId;
                  if (draggedGrp) {
                    setDraggingGroupId(null);
                    setDropTarget(null);
                    if (draggedGrp !== group.id) {
                      const draggedObj = groups.find((g) => g.id === draggedGrp);
                      if (draggedObj?.parentGroupId && draggedObj.parentGroupId !== group.id) {
                        // Dragging a subgroup onto another top-level group moves it into that parent
                        setGroupParent(draggedGrp, group.id);
                        setStatusNotice(`Moved "${draggedObj.name}" into "${group.name}"`);
                        setTimeout(() => setStatusNotice(null), 2200);
                      } else if (!draggedObj?.parentGroupId) {
                        reorderGroup(draggedGrp, group.id);
                      }
                    }
                    return;
                  }
                  const dragged = e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
                  setDraggingKey(null);
                  setDropTarget(null);
                  if (!dragged) return;
                  assignThreadToGroup(dragged, group.id);
                  setStatusNotice(`Moved to "${group.name}"`);
                  setTimeout(() => setStatusNotice(null), 2200);
                }}
                style={getGroupContainerStyle(group.color)}
                className={cn(
                  "overflow-hidden rounded-lg border border-border/40 bg-background/25 transition-colors",
                  dropTarget === `group:${group.id}` && "bg-primary/10 ring-1 ring-primary/60",
                  dropTarget === `reorder-group:${group.id}` && "border-t-2 border-t-primary",
                )}
              >
                <div
                  draggable
                  onDragStart={(e) => {
                    e.stopPropagation();
                    setDraggingGroupId(group.id);
                    e.dataTransfer.setData("text/t3-group-id", group.id);
                    e.dataTransfer.effectAllowed = "move";
                  }}
                  onDragEnd={() => {
                    setDraggingGroupId(null);
                    setDropTarget(null);
                  }}
                  style={getGroupHeaderStyle(group.color)}
                  className="group/hdr flex cursor-grab items-center gap-1.5 px-2 py-1 active:cursor-grabbing"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    {group.collapsed ? (
                      <ChevronRightIcon className="size-3 text-foreground/70" />
                    ) : (
                      <ChevronDownIcon className="size-3 text-foreground/70" />
                    )}
                    {group.icon ? (
                      <span className="shrink-0" style={{ color: group.color }}>
                        <GroupIcon icon={group.icon} className="size-3" />
                      </span>
                    ) : (
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: group.color }}
                      />
                    )}
                    <span className="truncate text-[11.5px] font-semibold text-foreground">
                      {group.name}
                    </span>
                    <span className="text-[10px] font-medium text-foreground/65">
                      {totalCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => moveGroup(group.id, -1)}
                    disabled={groupIndex === 0}
                    className="opacity-0 transition-opacity group-hover/hdr:opacity-100 text-foreground/65 hover:text-foreground disabled:opacity-20"
                    title="Move group up"
                  >
                    <ArrowUpIcon className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveGroup(group.id, 1)}
                    disabled={groupIndex === sortedGroupSections.length - 1}
                    className="opacity-0 transition-opacity group-hover/hdr:opacity-100 text-foreground/65 hover:text-foreground disabled:opacity-20"
                    title="Move group down"
                  >
                    <ArrowDownIcon className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleGroupNoteOpen(group.id)}
                    className={cn(
                      "transition-opacity",
                      groupNotes[group.id]?.trim() || openGroupNotes[group.id]
                        ? "text-amber-500 opacity-95 hover:opacity-100"
                        : "opacity-0 group-hover/hdr:opacity-100 text-foreground/65 hover:text-foreground",
                    )}
                    title={`Notes, auto-routing & parent settings for ${group.name}`}
                  >
                    <StickyNoteIcon className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      openSpace(group.id);
                      closeMobileIfOpen();
                    }}
                    className={cn(
                      "transition-opacity",
                      activeSurface.kind === "space" && activeSurface.groupId === group.id
                        ? "text-primary opacity-100"
                        : "opacity-70 sm:opacity-0 sm:group-hover/hdr:opacity-100 text-foreground/65 hover:text-foreground",
                    )}
                    title={`Open ${group.name} Space overview`}
                  >
                    <LayoutGridIcon className="size-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (showDemo) {
                        setNewThreadModal({
                          open: true,
                          parentKey: null,
                          groupId: group.id,
                        });
                      } else {
                        setPendingNewGroup(group.id, false);
                        closeSurface();
                        closeMobileIfOpen();
                        startNativeNewThread();
                      }
                    }}
                    className="opacity-70 sm:opacity-0 transition-opacity sm:group-hover/hdr:opacity-100 text-foreground/65 hover:text-foreground"
                    title={`New thread in ${group.name}`}
                  >
                    <PlusIcon className="size-3" />
                  </button>
                </div>

                {openGroupNotes[group.id] ? (
                  <div className="mx-2 my-1 space-y-1.5">
                    <textarea
                      value={groupNotes[group.id] ?? ""}
                      onChange={(e) => setGroupNote(group.id, e.target.value)}
                      rows={2}
                      placeholder={`Notes / handoff context for ${group.name}…`}
                      className="w-full resize-y rounded-md border border-border/60 bg-background/80 p-1.5 text-[10.5px] leading-relaxed text-foreground/90 focus:border-primary focus:outline-none"
                    />
                    <div>
                      <div className="mb-0.5 text-[9.5px] font-medium text-muted-foreground">
                        Auto-route titles containing (comma-separated):
                      </div>
                      <input
                        type="text"
                        value={(group.autoMatchPatterns ?? []).join(", ")}
                        onChange={(e) =>
                          setGroupAutoPatterns(
                            group.id,
                            e.target.value
                              .split(",")
                              .map((s) => s.trim())
                              .filter(Boolean),
                          )
                        }
                        placeholder="e.g. OmaFeed Daily Digest, Daily Bifrost"
                        className="w-full rounded-md border border-border/60 bg-background/80 px-1.5 py-1 text-[10px] text-foreground/90 focus:border-primary focus:outline-none"
                      />
                    </div>
                    {subgroups.length === 0 ? (
                      <div>
                        <div className="mb-0.5 text-[9.5px] font-medium text-muted-foreground">
                          Parent group (nest inside another group):
                        </div>
                        <select
                          value={group.parentGroupId ?? ""}
                          onChange={(e) => setGroupParent(group.id, e.target.value || null)}
                          className="w-full rounded-md border border-border/60 bg-background/80 px-1.5 py-1 text-[10px] text-foreground/90"
                        >
                          <option value="">Top-level (standalone)</option>
                          {topLevelGroups
                            .filter((pg) => pg.id !== group.id)
                            .map((pg) => (
                              <option key={pg.id} value={pg.id}>
                                Inside {pg.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {!group.collapsed ? (
                  <div className="space-y-1 py-0.5">
                    {roots.length > 0 ? (
                      <div className="space-y-0.5">
                        {roots.map((t) => renderThreadRow(t, 0, true))}
                      </div>
                    ) : subgroups.length === 0 ? (
                      <div className="px-6 py-1 text-[10.5px] text-muted-foreground/60">
                        No idle threads in this group
                      </div>
                    ) : null}

                    {/* Nested 1-level Subgroups */}
                    {subgroups.map(({ group: sub, roots: subRoots }, subIndex) => (
                      <div
                        key={sub.id}
                        onDragOver={(e) => {
                          if (!draggingKey && !draggingGroupId) return;
                          e.preventDefault();
                          e.stopPropagation();
                          setDropTarget(
                            draggingGroupId ? `reorder-group:${sub.id}` : `group:${sub.id}`,
                          );
                        }}
                        onDragLeave={(e) => {
                          e.stopPropagation();
                          if (
                            dropTarget === `group:${sub.id}` ||
                            dropTarget === `reorder-group:${sub.id}`
                          ) {
                            setDropTarget(null);
                          }
                        }}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          const draggedGrp =
                            e.dataTransfer.getData("text/t3-group-id") || draggingGroupId;
                          if (draggedGrp) {
                            setDraggingGroupId(null);
                            setDropTarget(null);
                            if (draggedGrp !== sub.id) {
                              const draggedObj = groups.find((g) => g.id === draggedGrp);
                              if (draggedObj && draggedObj.parentGroupId !== group.id) {
                                setGroupParent(draggedGrp, group.id);
                              }
                              reorderGroup(draggedGrp, sub.id);
                            }
                            return;
                          }
                          const dragged =
                            e.dataTransfer.getData("text/t3-thread-key") || draggingKey;
                          setDraggingKey(null);
                          setDropTarget(null);
                          if (!dragged) return;
                          assignThreadToGroup(dragged, sub.id);
                          setStatusNotice(`Moved to "${sub.name}"`);
                          setTimeout(() => setStatusNotice(null), 2200);
                        }}
                        style={getGroupContainerStyle(sub.color)}
                        className={cn(
                          "mx-1.5 overflow-hidden rounded-md border border-border/40 bg-background/40 transition-colors",
                          dropTarget === `group:${sub.id}` &&
                            "bg-primary/10 ring-1 ring-primary/60",
                          dropTarget === `reorder-group:${sub.id}` &&
                            "border-t-2 border-t-primary",
                        )}
                      >
                        <div
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDraggingGroupId(sub.id);
                            e.dataTransfer.setData("text/t3-group-id", sub.id);
                            e.dataTransfer.effectAllowed = "move";
                          }}
                          onDragEnd={() => {
                            setDraggingGroupId(null);
                            setDropTarget(null);
                          }}
                          style={getGroupHeaderStyle(sub.color)}
                          className="group/subhdr flex cursor-grab items-center gap-1 px-1.5 py-0.5 active:cursor-grabbing"
                        >
                          <button
                            type="button"
                            onClick={() => toggleGroupCollapsed(sub.id)}
                            className="flex min-w-0 flex-1 items-center gap-1 text-left"
                          >
                            {sub.collapsed ? (
                              <ChevronRightIcon className="size-2.5 text-foreground/70" />
                            ) : (
                              <ChevronDownIcon className="size-2.5 text-foreground/70" />
                            )}
                            <span
                              className="size-1.5 shrink-0 rounded-full"
                              style={{ backgroundColor: sub.color }}
                            />
                            <span className="truncate text-[10.5px] font-semibold text-foreground">
                              {sub.name}
                            </span>
                            <span className="text-[9.5px] font-medium text-foreground/65">
                              {subRoots.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveGroup(sub.id, -1)}
                            disabled={subIndex === 0}
                            className="opacity-0 transition-opacity group-hover/subhdr:opacity-100 text-foreground/65 hover:text-foreground disabled:opacity-20"
                            title="Move subgroup up"
                          >
                            <ArrowUpIcon className="size-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveGroup(sub.id, 1)}
                            disabled={subIndex === subgroups.length - 1}
                            className="opacity-0 transition-opacity group-hover/subhdr:opacity-100 text-foreground/65 hover:text-foreground disabled:opacity-20"
                            title="Move subgroup down"
                          >
                            <ArrowDownIcon className="size-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleGroupNoteOpen(sub.id)}
                            className={cn(
                              "transition-opacity",
                              groupNotes[sub.id]?.trim() || openGroupNotes[sub.id]
                                ? "text-amber-500 opacity-95 hover:opacity-100"
                                : "opacity-0 group-hover/subhdr:opacity-100 text-foreground/65 hover:text-foreground",
                            )}
                            title={`Notes, auto-routing & promote/move settings for ${sub.name}`}
                          >
                            <StickyNoteIcon className="size-2.5" />
                          </button>
                        </div>

                        {openGroupNotes[sub.id] ? (
                          <div className="mx-1.5 my-1 space-y-1.5">
                            <textarea
                              value={groupNotes[sub.id] ?? ""}
                              onChange={(e) => setGroupNote(sub.id, e.target.value)}
                              rows={2}
                              placeholder={`Notes for ${sub.name}…`}
                              className="w-full resize-y rounded-md border border-border/60 bg-background/80 p-1 text-[10px] text-foreground/90 focus:border-primary focus:outline-none"
                            />
                            <div>
                              <div className="mb-0.5 text-[9.5px] font-medium text-muted-foreground">
                                Auto-route titles containing (comma-separated):
                              </div>
                              <input
                                type="text"
                                value={(sub.autoMatchPatterns ?? []).join(", ")}
                                onChange={(e) =>
                                  setGroupAutoPatterns(
                                    sub.id,
                                    e.target.value
                                      .split(",")
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  )
                                }
                                placeholder="e.g. OmaFeed Daily Digest"
                                className="w-full rounded-md border border-border/60 bg-background/80 px-1.5 py-0.5 text-[10px] text-foreground/90 focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <div className="mb-0.5 text-[9.5px] font-medium text-muted-foreground">
                                Parent group (or promote to top-level):
                              </div>
                              <select
                                value={sub.parentGroupId ?? ""}
                                onChange={(e) => setGroupParent(sub.id, e.target.value || null)}
                                className="w-full rounded-md border border-border/60 bg-background/80 px-1.5 py-0.5 text-[10px] text-foreground/90"
                              >
                                <option value="">Top-level (promote to parent group)</option>
                                {topLevelGroups.map((pg) => (
                                  <option key={pg.id} value={pg.id}>
                                    Inside {pg.name}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ) : null}

                        {!sub.collapsed ? (
                          <div className="space-y-0.5 py-0.5">
                            {subRoots.length > 0 ? (
                              subRoots.map((t) => renderThreadRow(t, 0, true))
                            ) : (
                              <div className="px-4 py-1 text-[10px] text-muted-foreground/60">
                                No threads in {sub.name}
                              </div>
                            )}
                          </div>
                        ) : null}
                      </div>
                    ))}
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
            <div className="flex items-center justify-between px-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                Projects
              </span>
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openCommandPalette({ open: "add-project" });
                }}
                className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                title="Add a project or repository"
              >
                <PlusIcon className="size-3" />
                Project
              </button>
            </div>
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
            <div className="flex items-center justify-between px-2">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                Environments
              </span>
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openCommandPalette({ open: "add-project" });
                }}
                className="inline-flex items-center gap-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
                title="Add a project to a machine"
              >
                <PlusIcon className="size-3" />
                Project
              </button>
            </div>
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

      {/* Multi-Select Bulk Action Bar */}
      {selectMode ? (
        <div className="space-y-1.5 border-t border-primary/30 bg-primary/8 px-2.5 py-2 text-[10.5px]">
          <div className="flex items-center justify-between gap-1">
            <span className="font-semibold text-foreground">
              {selectedKeys.size} selected
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set(filteredThreads.map((t) => t.key)))}
                className="text-primary hover:underline"
              >
                All ({filteredThreads.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedKeys(new Set())}
                className="text-muted-foreground hover:text-foreground"
              >
                None
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectMode(false);
                  setSelectedKeys(new Set());
                }}
                className="rounded bg-muted px-1.5 py-0.5 text-[10px] text-foreground hover:bg-accent"
              >
                Done
              </button>
            </div>
          </div>

          {selectedKeys.size > 0 ? (
            <>
              <div className="grid grid-cols-2 gap-1">
                <select
                  value=""
                  onChange={(e) => {
                    const val = e.target.value;
                    if (!val) return;
                    const targetGroup = val === "__ungrouped__" ? null : val;
                    for (const k of selectedKeys) assignThreadToGroup(k, targetGroup);
                    const gName =
                      targetGroup === null
                        ? "Ungrouped"
                        : groups.find((g) => g.id === targetGroup)?.name ?? "group";
                    setStatusNotice(`Moved ${selectedKeys.size} threads to ${gName}`);
                    setTimeout(() => setStatusNotice(null), 2400);
                  }}
                  className="rounded border border-border/70 bg-background px-1.5 py-1 text-[10px]"
                >
                  <option value="">Move to group…</option>
                  <option value="__ungrouped__">Ungrouped</option>
                  {hierarchicalGroupOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>

                <select
                  value=""
                  onChange={(e) => {
                    const lid = e.target.value;
                    if (!lid) return;
                    for (const k of selectedKeys) {
                      if (!(threadLabels[k] ?? []).includes(lid)) {
                        toggleThreadLabel(k, lid);
                      }
                    }
                    const lName = labelById.get(lid)?.name ?? "label";
                    setStatusNotice(`Added #${lName} to ${selectedKeys.size} threads`);
                    setTimeout(() => setStatusNotice(null), 2400);
                  }}
                  className="rounded border border-border/70 bg-background px-1.5 py-1 text-[10px]"
                >
                  <option value="">Add label…</option>
                  {labels.map((l) => (
                    <option key={l.id} value={l.id}>
                      #{l.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    const picked = allThreads.filter((t) => selectedKeys.has(t.key));
                    const res = filterBulkEligibleThreads(picked, "settle", parentsWithWorkingChild);
                    setBulkConfirm({ action: "settle", result: res });
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border/70 bg-background px-1.5 py-1 text-[10px] font-medium hover:bg-accent"
                >
                  <CheckCircle2Icon className="size-3 text-primary" />
                  Settle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const picked = allThreads.filter((t) => selectedKeys.has(t.key));
                    const res = filterBulkEligibleThreads(picked, "archive", parentsWithWorkingChild);
                    setBulkConfirm({ action: "archive", result: res });
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border/70 bg-background px-1.5 py-1 text-[10px] font-medium hover:bg-accent"
                >
                  <ArchiveIcon className="size-3 text-amber-500" />
                  Archive
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const picked = allThreads.filter((t) => selectedKeys.has(t.key));
                    const allPinned = picked.every((t) => t.pinned);
                    for (const t of picked) {
                      if (allPinned ? t.pinned : !t.pinned) {
                        togglePinOverride(t.key, t.pinned);
                      }
                    }
                    setStatusNotice(`${allPinned ? "Unpinned" : "Pinned"} ${picked.length} threads`);
                    setTimeout(() => setStatusNotice(null), 2200);
                  }}
                  className="inline-flex items-center justify-center gap-1 rounded border border-border/70 bg-background px-2 py-1 text-[10px] font-medium hover:bg-accent"
                  title="Pin or unpin selected threads"
                >
                  <PinIcon className="size-3" />
                </button>
              </div>
            </>
          ) : null}
        </div>
      ) : null}

      {/* Status Toast */}
      {statusNotice ? (
        <div className="mx-2 mb-1 rounded-md border border-border/60 bg-popover px-2 py-1 text-[10.5px] text-muted-foreground">
          {statusNotice}
        </div>
      ) : null}

      {/* Quiet Footer */}
      <div className="flex flex-col border-t border-border/50">
        <div className="flex flex-col gap-2 px-1 pt-2 empty:hidden">
          <SidebarHostPressureWarning />
          <SidebarProviderUpdatePill />
          <SidebarUpdateArchitectureWarning />
        </div>
        <div className="flex items-center justify-between gap-1 px-2.5 py-1.5 text-[10.5px] text-muted-foreground">
          <div className="relative flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                closeSurface();
                closeMobileIfOpen();
                void router.navigate({ to: "/settings/general" });
              }}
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
          </div>
          <SidebarMenu className="min-w-0 flex-1 flex-row items-center justify-end gap-1">
            <SidebarUpdatePill />
          </SidebarMenu>
          <div className="flex shrink-0 items-center gap-1">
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
        return createPortal(
          <div
            style={{
              left: contextMenu.x,
              top: contextMenu.y,
              maxHeight: `calc(100vh - ${contextMenu.y}px - 12px)`,
            }}
            onClick={(e) => e.stopPropagation()}
            className="fixed z-[9999] w-60 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1.5 text-[11.5px] text-popover-foreground shadow-2xl [scrollbar-width:thin]"
          >
            <div className="truncate border-b border-border/60 px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
              {ct.title}
            </div>

            {/* Section 1: Window & Triage (matches stock T3 Code) */}
            <div className="py-1">
              <button
                type="button"
                onClick={() => {
                  openThread(ct, { asTab: true });
                  setContextMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded px-2 py-1 text-left hover:bg-accent"
              >
                <PanelTopIcon className="size-3.5 text-muted-foreground" />
                Open in Tab
              </button>
              <button
                type="button"
                onClick={() => {
                  if (realRef) {
                    popOutThread(realRef, m);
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
                  setRenameModal({
                    threadKey: ct.key,
                    environmentId: ct.environmentId,
                    threadId: ct.id,
                    isDemo: Boolean(ct.isDemo),
                    value: ct.title,
                  });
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
                  setFilter("environmentIds", [ct.environmentId]);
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
                    startNativeNewThread();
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
                  {hierarchicalGroupOptions.map((g) => (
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
                        style={{ backgroundColor: g.dotColor }}
                      />
                      {g.label}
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
                  closeSurface();
                  closeMobileIfOpen();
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
          </div>,
          document.body,
        );
      })() : null}

      {/* Electron-safe Rename Thread Modal (portaled above all chrome) */}
      {renameModal
        ? createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setRenameModal(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 text-xs font-semibold">Rename thread</div>
            <input
              type="text"
              autoFocus
              value={renameModal.value}
              onChange={(e) => setRenameModal({ ...renameModal, value: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === "Escape") setRenameModal(null);
                if (e.key === "Enter" && renameModal.value.trim()) {
                  const trimmed = renameModal.value.trim();
                  if (!renameModal.isDemo) {
                    void updateThreadMetadata({
                      environmentId: renameModal.environmentId as EnvironmentId,
                      input: {
                        threadId: renameModal.threadId as ThreadId,
                        title: trimmed,
                      },
                    });
                  } else {
                    setStatusNotice(`Renamed to "${trimmed}"`);
                    setTimeout(() => setStatusNotice(null), 2200);
                  }
                  setRenameModal(null);
                }
              }}
              className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setRenameModal(null)}
                className="rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const trimmed = renameModal.value.trim();
                  if (!trimmed) return;
                  if (!renameModal.isDemo) {
                    void updateThreadMetadata({
                      environmentId: renameModal.environmentId as EnvironmentId,
                      input: {
                        threadId: renameModal.threadId as ThreadId,
                        title: trimmed,
                      },
                    });
                  } else {
                    setStatusNotice(`Renamed to "${trimmed}"`);
                    setTimeout(() => setStatusNotice(null), 2200);
                  }
                  setRenameModal(null);
                }}
                className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
              >
                Save
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      {/* Electron-safe Import Config JSON Modal (portaled above all chrome) */}
      {importModalOpen
        ? createPortal(
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setImportModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-border bg-popover p-3.5 text-popover-foreground shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-2 text-xs font-semibold">Import Custom Workspace JSON</div>
            <textarea
              autoFocus
              rows={6}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='Paste exported JSON here…'
              className="w-full rounded-md border border-border bg-background p-2 font-mono text-[11px] focus:border-primary focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-md border border-border px-2.5 py-1 text-[11px] text-muted-foreground hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const ok = importConfigJson(importJsonText);
                  setStatusNotice(ok ? "Imported workspace config" : "Invalid JSON");
                  setTimeout(() => setStatusNotice(null), 2600);
                  if (ok) setImportModalOpen(false);
                }}
                className="rounded-md bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground"
              >
                Import
              </button>
            </div>
          </div>
        </div>,
        document.body,
      ) : null}

      <BulkActionConfirmModal
        action={bulkConfirm?.action ?? null}
        result={bulkConfirm?.result ?? null}
        onClose={() => setBulkConfirm(null)}
        onComplete={(summary) => {
          setStatusNotice(summary);
          setTimeout(() => setStatusNotice(null), 3200);
          if (selectMode) {
            setSelectMode(false);
            setSelectedKeys(new Set());
          }
        }}
      />
    </div>
  );
}