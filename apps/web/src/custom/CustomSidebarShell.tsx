import { useAtomValue } from "@effect/atom-react";
import { type ReactNode, useEffect, useMemo, useState, type WheelEvent } from "react";
import { createPortal } from "react-dom";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  ActivityIcon,
  ArchiveIcon,
  ArrowDownIcon,
  ArrowUpIcon,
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
  Trash2Icon,
  ChartNoAxesColumnIcon,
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
  GitPullRequestIcon,
  LayersIcon,
  LayoutGridIcon,
  ListIcon,
  ListTreeIcon,
  type LucideIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SettingsIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  SquarePenIcon,
  SwatchBookIcon,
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
import { useThreadActions } from "../hooks/useThreadActions";
import { popOutThread } from "../threadPopoutActions";
import { useMessages } from "gt-react";
import { openThreadHandoffDialog } from "../state/threadHandoff";
import { openThreadWorkspaceDialog } from "../state/threadWorkspace";
import { environmentThreadShells, threadEnvironment } from "../state/threads";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { useProjects } from "../state/entities";
import { getDisplayModelName } from "../components/chat/providerIconUtils";
import ThreadSidebar, { sidebarProviderEntriesAtom } from "../components/Sidebar";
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
import { SummitTooltip } from "./SummitTooltip";
import { useCustomViewSignals } from "./customViews";
import { extractCouncilThreadKeys, formatCouncilPhaseLabel } from "./councilEngine";
import { extractSwarmOrchestratorKeys, formatSwarmPhaseLabel } from "./swarmEngine";
import { GroupIcon } from "./GroupIconBadge";
import { MultiSelectDropdown } from "./MultiSelectDropdown";
import {
  SidebarIconButton,
  SidebarViewList,
  SidebarViewRail,
  SidebarViewStrip,
  useAnchor,
} from "./SidebarViews";
import {
  ListColumn,
  RepositoryHeader,
  type SidebarRepository,
  SidebarQuotaMeter,
} from "./SidebarPanels";
import { useStartNewThread } from "./useStartNewThread";
import { routeSegments } from "./threadRoute";
import { shouldShowInstanceBadge } from "../providerInstances";
import { ThreadMark, ThreadStateBadge, threadStateLabel } from "./ThreadMark";
import { SummitAppearanceMenu } from "./SummitAppearanceMenu";
import { SummitMenu, type SummitMenuItem } from "./SummitPopover";
import { createInitialDemoEnvironments } from "./demoData";
import {
  type BulkEligibilityResult,
  buildHierarchicalGroupOptions,
  collectVisibleSidebarThreadKeys,
  deriveCustomThreadStatus,
  expandGroupFilterIds,
  filterBulkEligibleThreads,
  formatTimeFilterChip,
  getLabelBadgeStyle,
  isVisibleSidebarRoot,
  matchesTimeWindow,
  passesStatusConstraint,
  resolveAutoGroupId,
  resolveThreadActivityMs,
  resolveTimeWindowMs,
} from "./filterUtils";
import type {
  CustomEnvironmentItem,
  CustomThreadItem,
  CustomThreadStatus,
} from "./types";
import { DEFAULT_SIDEBAR_MODE, useCustomWorkspaceStore } from "./workspaceStore";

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

/** Group header actions take no width until the header is hovered or focused. */
/** Rows each Horizon section shows before "Show more". */
const PROGRESSIVE_ROWS = 5;

const GROUP_ACTION_CLASS =
  "hidden size-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-foreground/8 hover:text-foreground disabled:opacity-30 group-hover/hdr:flex group-has-[:focus-visible]/hdr:flex group-hover/subhdr:flex group-has-[:focus-visible]/subhdr:flex";

/** Turns a vertical wheel into sideways scrolling, for one-line chip rows. */
function scrollSideways(event: WheelEvent<HTMLDivElement>) {
  if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) {
    event.currentTarget.scrollLeft += event.deltaY;
  }
}

function LensTab({
  label,
  active,
  onSelect,
  onDelete,
}: {
  label: string;
  active: boolean;
  onSelect: () => void;
  onDelete?: () => void;
}) {
  return (
    <span
      className={cn(
        "group/lens relative flex shrink-0 items-center border-b-2 max-sm:h-10",
        active ? "border-(--summit-accent)" : "border-transparent",
      )}
    >
      <button
        type="button"
        aria-pressed={active}
        onClick={onSelect}
        className={cn(
          "h-full rounded-md px-1.5 py-1.5 whitespace-nowrap transition-colors",
          active
            ? "font-semibold text-(--summit-accent)"
            : "font-medium text-muted-foreground hover:text-foreground",
        )}
      >
        {label}
      </button>
      {onDelete ? (
        <button
          type="button"
          onClick={onDelete}
          title={`Delete the "${label}" lens`}
          aria-label={`Delete the ${label} lens`}
          className={cn(
            "flex items-center justify-center rounded text-muted-foreground transition-opacity hover:text-foreground",
            active
              ? "size-4"
              : "absolute top-1/2 -right-1 size-4 -translate-y-1/2 border border-border bg-popover opacity-0 group-hover/lens:opacity-100 focus-visible:opacity-100",
          )}
        >
          <XIcon className="size-2.75" />
        </button>
      ) : null}
    </span>
  );
}

function SectionHeading({
  label,
  count,
  collapsed,
  onToggle,
  Icon,
  iconClass,
  children,
}: {
  label: string;
  count: number;
  collapsed: boolean;
  onToggle: () => void;
  Icon?: LucideIcon;
  iconClass?: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-7 items-center gap-0.5 pr-1">
      <button
        type="button"
        aria-expanded={!collapsed}
        onClick={onToggle}
        className="flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-lg px-2 text-left text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronRightIcon
          className={cn("size-3 shrink-0 transition-transform", !collapsed && "rotate-90")}
        />
        {Icon ? <Icon className={cn("size-3.5 shrink-0", iconClass)} /> : null}
        <span className="truncate">{label}</span>
        <span className="summit-num text-2xs font-normal">{count}</span>
      </button>
      {children}
    </div>
  );
}

export function CustomSidebarShell({ routeReveal }: { routeReveal: SidebarRouteReveal }) {
  const router = useRouter();
  const m = useMessages();
  const { isMobile, setOpenMobile } = useSidebar();
  // Vista keeps only its icon rail on screen, so the full list opens over the page.
  const [threadsFlyoutOpen, setThreadsFlyoutOpen] = useState(false);
  const closeMobileIfOpen = () => {
    if (isMobile) setOpenMobile(false);
    setThreadsFlyoutOpen(false);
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
  const startNewThread = useStartNewThread();

  const {
    sidebarMode,
    demoMode,
    filtersExpanded,
    activeSurface,
    summitLayout,
    summitDensity,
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
    deleteGroup,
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

  const [expandedLists, setExpandedLists] = useState<ReadonlySet<string>>(new Set());
  const newMenu = useAnchor();
  const appearanceMenu = useAnchor();
  const moreMenu = useAnchor();
  const compact = summitDensity === "compact";
  const asNode = summitLayout === "drift";
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);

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

  const isHorizon = summitLayout === "horizon";
  const isVistaRail = summitLayout === "vista" && !isMobile;
  // Horizon and Vista show one repository at a time as their working context.
  const focusedProject =
    (isHorizon || isVistaRail) && filters.projectIds.length === 1
      ? (realProjects.find((p) => String(p.id) === filters.projectIds[0]) ?? null)
      : null;

  const startNativeNewThread = () => {
    closeMobileIfOpen();
    startNewThread(
      focusedProject && focusedProject.archivedAt == null
        ? scopeProjectRef(focusedProject.environmentId, focusedProject.id)
        : null,
    );
  };

  const startNewThreadForProject = (projectId: string) => {
    closeMobileIfOpen();
    const matched =
      realProjects.find((p) => String(p.id) === projectId && p.archivedAt == null) ?? null;
    startNewThread(matched ? scopeProjectRef(matched.environmentId, matched.id) : null);
  };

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
        const status = deriveCustomThreadStatus(s);
        const isWaiting =
          status !== "archived" &&
          status !== "settled" &&
          Boolean(
            (s.runtime?.status === "running" && s.blockedOnThreadWait === true) ||
              s.runtime?.status === "idle",
          );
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
          status,
          isWaiting,
          hasPendingApproval: s.hasPendingApprovals || s.hasPendingUserInput,
          pinned,
          updatedAtMs: resolveThreadActivityMs(s),
          nativeParentKey,
          providerInstanceId: String(s.runtime?.providerInstanceId ?? s.modelSelection.instanceId),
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

  const viewSignals = useCustomViewSignals(allThreads);
  const [routeEnvironmentId, routeThreadId] = routeSegments(location.pathname);
  const routeThreadKey = `${routeEnvironmentId}:${routeThreadId}`;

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
    if (!passesStatusConstraint(t.status, filters.statuses)) {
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
    const excludedKeys = new Set<string>();
    for (const t of allThreads) {
      if (isCollapsedIntoSurface(t)) excludedKeys.add(t.key);
    }
    const visible = collectVisibleSidebarThreadKeys({
      allThreads,
      statuses: filters.statuses,
      effectiveParentOf,
      excludedKeys,
      matchesFilter,
    });
    return allThreads
      .filter((t) => !excludedKeys.has(t.key) && visible.has(t.key))
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [
    allThreads,
    councilThreadKeys,
    swarmOrchKeys,
    filters,
    groupOfThread,
    effectiveLabelsOfThread,
    labelById,
    groups,
    effectiveParentOf,
  ]);

  const filteredKeySet = useMemo(
    () => new Set(filteredThreads.map((t) => t.key)),
    [filteredThreads],
  );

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
        .filter((t) => t.pinned && isVisibleSidebarRoot(t.key, effectiveParentOf, filteredKeySet))
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [filteredThreads, effectiveParentOf, filteredKeySet],
  );

  const hoistWorkingThreads = useCustomWorkspaceStore((s) => s.hoistWorkingThreads);
  const projectsViewMode = useCustomWorkspaceStore((s) => s.projectsViewMode);
  const setProjectsViewMode = useCustomWorkspaceStore((s) => s.setProjectsViewMode);

  const workingThreads = useMemo(() => {
    if (!hoistWorkingThreads) return [];
    const rawWorking = filteredThreads.filter((t) => !t.pinned && t.status === "working");
    const rawSet = new Set(rawWorking.map((t) => t.key));
    return rawWorking
      .filter((t) => {
        const parent = effectiveParentOf.get(t.key);
        return !parent || !rawSet.has(parent);
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [hoistWorkingThreads, filteredThreads, effectiveParentOf]);

  const workingKeySet = useMemo(() => new Set(workingThreads.map((t) => t.key)), [workingThreads]);
  const pinnedKeySet = useMemo(() => new Set(pinnedThreads.map((t) => t.key)), [pinnedThreads]);

  const remainingRootThreads = useMemo(
    () =>
      filteredThreads.filter(
        (t) =>
          !pinnedKeySet.has(t.key) &&
          !workingKeySet.has(t.key) &&
          isVisibleSidebarRoot(t.key, effectiveParentOf, filteredKeySet),
      ),
    [filteredThreads, pinnedKeySet, workingKeySet, effectiveParentOf, filteredKeySet],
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
    const source =
      projectsViewMode === "flat"
        ? filteredThreads.filter((t) => !pinnedKeySet.has(t.key) && !workingKeySet.has(t.key))
        : remainingRootThreads;
    return distinctProjects
      .map((proj) => {
        const roots = source.filter((t) => t.projectId === proj.id);
        const latestMs = roots.reduce((max, t) => Math.max(max, t.updatedAtMs), 0);
        const envLabels = Array.from(new Set(roots.map((t) => t.environmentLabel)));
        return { proj, roots, latestMs, envLabels };
      })
      .filter((s) => s.roots.length > 0 || activeFilterCount === 0)
      .sort((a, b) => b.latestMs - a.latestMs);
  }, [
    distinctProjects,
    filteredThreads,
    pinnedKeySet,
    workingKeySet,
    remainingRootThreads,
    projectsViewMode,
    activeFilterCount,
  ]);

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
      filteredKeySet.has(c.key),
    );
    const hasChildren = showChildren && children.length > 0;
    const isCollapsed = collapsedParents[t.key] ?? true;
    const isSelected = t.isDemo
      ? selectedDemoThreadKey === t.key
      : t.key === routeThreadKey;
    const tLabelIds = effectiveLabelsOfThread.get(t.key) ?? [];
    const currentGroupId = groupOfThread.get(t.key) ?? null;
    const currentParentKey = effectiveParentOf.get(t.key) ?? null;
    const isMenuOpen = menuThreadKey === t.key;
    const envProviderMap = providerEntriesByEnv.get(t.environmentId);
    const provider =
      (t.providerInstanceId ? envProviderMap?.get(t.providerInstanceId as never) : null) ?? null;
    const showProviderBadge = Boolean(
      provider && envProviderMap && shouldShowInstanceBadge(provider, envProviderMap.values()),
    );
    const state = threadStateLabel(t);
    // Skip what the surrounding section, or a single machine, already says.
    const place = [
      environments.length > 1 && sidebarMode !== "environments" ? t.environmentLabel : null,
      sidebarMode !== "projects" ? t.projectName : null,
    ]
      .filter(Boolean)
      .join(" · ");
    const threadLabelItems = tLabelIds
      .map((id) => labelById.get(id))
      .filter((label): label is NonNullable<typeof label> => Boolean(label));
    const resolvedModel = t.modelSlug
      ? provider?.models.find((m) => m.slug === t.modelSlug)
      : undefined;
    const modelLabel =
      (resolvedModel
        ? getDisplayModelName(resolvedModel, { preferShortName: true })
        : t.modelSlug) ??
      provider?.displayName ??
      t.branch ??
      null;
    const secondaryMeta = place || modelLabel || t.projectName || "";
    const handleActivateRow = (opts?: { asTab?: boolean }) => {
      if (selectMode) {
        toggleSelectKey(t.key);
        return;
      }
      openThread(t, opts);
    };

    return (
      <div key={`${depth}-${t.key}`} className="summit-item relative">
        <div
          draggable
          onClick={(e) => {
            handleActivateRow({ asTab: e.ctrlKey || e.metaKey });
          }}
          onAuxClick={(e) => {
            if (e.button === 1) {
              e.preventDefault();
              openThread(t, { asTab: true });
            }
          }}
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
            "group/row relative flex cursor-pointer items-start gap-2.5 rounded-lg px-2 text-left transition-colors",
            compact ? "min-h-8.5 items-center py-1.5 max-sm:py-2" : "min-h-12.5 py-2 max-sm:py-2.5",
            // Drift reads as a timeline, so its nodes are joined.
            asNode &&
              "before:absolute before:top-6 before:-bottom-2 before:left-4 before:w-px before:bg-border [.summit-item:last-child>&]:before:hidden",
            draggingKey === t.key && "cursor-grabbing opacity-45",
            dropTarget === `thread:${t.key}` && "bg-(--summit-soft) ring-1 ring-(--summit-accent)",
            isSelected
              ? "bg-sidebar-row-active text-foreground"
              : "text-foreground/90 hover:bg-sidebar-row-hover hover:text-foreground",
          )}
        >
          <span className={cn("relative z-1", !compact && "mt-0.5")}>
            <ThreadMark
              thread={t}
              provider={provider}
              showBadge={showProviderBadge}
              asNode={asNode}
            />
          </span>

          {selectMode ? (
            <input
              type="checkbox"
              checked={selectedKeys.has(t.key)}
              onChange={() => toggleSelectKey(t.key)}
              onClick={(e) => e.stopPropagation()}
              className="mt-0.5 size-4 shrink-0 cursor-pointer rounded accent-primary"
              aria-label={`Select ${t.title}`}
            />
          ) : null}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              handleActivateRow({ asTab: e.ctrlKey || e.metaKey });
            }}
            onAuxClick={(e) => {
              if (e.button === 1) {
                e.preventDefault();
                e.stopPropagation();
                openThread(t, { asTab: true });
              }
            }}
            className="min-w-0 flex-1 cursor-pointer text-left"
          >
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "min-w-0 flex-1 truncate text-[0.8125rem] leading-5",
                  isSelected ? "font-semibold text-(--summit-accent)" : "font-medium",
                )}
              >
                {t.title}
              </span>
              {compact && state ? (
                <span className={cn("sr-only", state.className)}>{state.text}</span>
              ) : null}
              {compact
                ? threadLabelItems.map((label) => (
                    <span
                      key={label.id}
                      title={label.name}
                      className="size-2 shrink-0 rounded-[3px]"
                      style={{ backgroundColor: label.color }}
                    />
                  ))
                : null}
              <time className="shrink-0 text-2xs text-muted-foreground">
                {formatRelativeTime(t.updatedAtMs)}
              </time>
            </div>

            {compact ? null : (
              <div
                className={cn(
                  "mt-0.5 flex min-h-4 min-w-0 items-center gap-1.5 overflow-hidden text-2xs leading-4 text-muted-foreground",
                  hasChildren && "pr-9",
                )}
              >
                {state ? <ThreadStateBadge state={state} /> : null}
                {secondaryMeta ? <span className="min-w-0 truncate">{secondaryMeta}</span> : null}
                {threadLabelItems.map((label) => (
                  <span
                    key={label.id}
                    className="shrink-0 rounded-[5px] border px-1.25 text-3xs leading-3.5 font-semibold"
                    style={getLabelBadgeStyle(label.color)}
                  >
                    {label.name}
                  </span>
                ))}
              </div>
            )}
          </button>

          {hasChildren ? (
            <SummitTooltip content={isCollapsed ? "Expand child threads" : "Collapse child threads"}>
              <button
                type="button"
                aria-expanded={!isCollapsed}
                onClick={(e) => {
                  e.stopPropagation();
                  toggleParentCollapsed(t.key);
                }}
                className={cn(
                  "summit-num z-3 flex h-4.5 shrink-0 cursor-pointer items-center gap-0.5 rounded-[5px] bg-muted pr-1 pl-0.5 text-3xs font-semibold text-muted-foreground transition-colors hover:text-foreground",
                  compact
                    ? "relative"
                    : "absolute right-2 bottom-2 pointer-coarse:right-11",
                )}
              >
                <ChevronRightIcon
                  className={cn("size-3 transition-transform", !isCollapsed && "rotate-90")}
                />
                {children.length}
              </button>
            </SummitTooltip>
          ) : null}

          {/* Quick actions float over the right side, so a row at rest gives its title the full width. */}
          <div
            className={cn(
              "absolute top-1/2 z-2 flex -translate-y-1/2 items-center rounded-lg border border-border bg-popover shadow-sm transition-opacity pointer-coarse:hidden",
              compact ? "p-0.5" : "gap-0.5 p-1",
              hasChildren ? "right-11" : "right-1.5",
              isMenuOpen
                ? "opacity-100"
                : "pointer-events-none opacity-0 group-hover/row:pointer-events-auto group-hover/row:opacity-100 group-has-[:focus-visible]/row:pointer-events-auto group-has-[:focus-visible]/row:opacity-100",
            )}
          >
            <SummitTooltip content="Open in Tab (or Ctrl+Click / Middle-click)">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  openThread(t, { asTab: true });
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground",
                  compact ? "size-5.5" : "size-7",
                )}
              >
                <PanelTopIcon className={compact ? "size-3" : "size-3.5"} />
              </button>
            </SummitTooltip>
            <SummitTooltip content="New nested child thread">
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
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground",
                  compact ? "size-5.5" : "size-7",
                )}
              >
                <PlusIcon className={compact ? "size-3" : "size-3.5"} />
              </button>
            </SummitTooltip>
            {t.status !== "archived" ? (
              <SummitTooltip content="Archive thread">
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
                  className={cn(
                    "flex cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-amber-500",
                    compact ? "size-5.5" : "size-7",
                  )}
                >
                  <ArchiveIcon className={compact ? "size-3" : "size-3.5"} />
                </button>
              </SummitTooltip>
            ) : null}
            <SummitTooltip content="Organize thread (group, label, nest, pin)">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setMenuThreadKey(isMenuOpen ? null : t.key);
                }}
                className={cn(
                  "flex cursor-pointer items-center justify-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground",
                  compact ? "size-5.5" : "size-7",
                )}
              >
                <MoreHorizontalIcon className={compact ? "size-3.5" : "size-4"} />
              </button>
            </SummitTooltip>
          </div>
          <button
            type="button"
            aria-label={`Organize ${t.title}`}
            onClick={(e) => {
              e.stopPropagation();
              setMenuThreadKey(isMenuOpen ? null : t.key);
            }}
            className="hidden size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground pointer-coarse:flex"
          >
            <MoreHorizontalIcon className="size-4" />
          </button>
        </div>

        {/* Inline Organize Popover */}
        {isMenuOpen ? (
          <div className="mx-2 my-1 rounded-lg border border-border bg-popover p-2 text-xs shadow-md">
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
              <div className="mb-1 text-2xs font-medium text-muted-foreground">
                Group
              </div>
              <select
                value={currentGroupId ?? ""}
                onChange={(e) => assignThreadToGroup(t.key, e.target.value || null)}
                className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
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
              <div className="mb-1 text-2xs font-medium text-muted-foreground">
                Nest under thread
              </div>
              <select
                value={currentParentKey ?? ""}
                onChange={(e) => setThreadParent(t.key, e.target.value || null)}
                className="w-full rounded border border-border bg-background px-1.5 py-1 text-xs"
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
              <div className="mb-1 text-2xs font-medium text-muted-foreground">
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
                        "rounded-full px-2 py-0.5 text-2xs font-medium transition-opacity",
                        active ? "" : "bg-muted text-muted-foreground hover:text-foreground",
                      )}
                      style={active ? getLabelBadgeStyle(lbl.color) : undefined}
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
                  className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 text-xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLabelInput.trim()) return;
                    const lid = createLabel(newLabelInput);
                    if (lid) toggleThreadLabel(t.key, lid);
                    setNewLabelInput("");
                  }}
                  className="rounded bg-primary px-2 py-0.5 text-2xs text-primary-foreground"
                >
                  Add
                </button>
              </div>
            </div>
          </div>
        ) : null}

        {/* Nested Children */}
        {hasChildren && !isCollapsed ? (
          <div className="ml-3.75 space-y-px border-l border-border pl-1.5">
            {children.map((child) => renderThreadRow(child, depth + 1, true))}
          </div>
        ) : null}
      </div>
    );
  };

  if (sidebarMode === "stock") {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex h-[var(--workspace-topbar-height)] shrink-0 items-center justify-between border-b border-border pr-2.5 pl-[calc(var(--workspace-controls-left,0.75rem)+2.25rem)]">
          <span className="text-xs font-medium text-muted-foreground">Stock Sidebar</span>
          <button
            type="button"
            onClick={() => setSidebarMode(DEFAULT_SIDEBAR_MODE)}
            className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-2 py-0.5 text-xs font-medium text-primary hover:bg-primary/25"
          >
            <SparklesIcon className="size-3" />
            Custom View
          </button>
        </div>
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
          <ThreadSidebar routeReveal={routeReveal} />
        </div>
      </div>
    );
  }

  // With a rail beside it, the list column drops the title, New thread and the views.
  const isRail = summitLayout === "traverse" || isVistaRail;
  const isDrift = summitLayout === "drift";

  const beginNewThread = () => {
    if (showDemo) {
      // The demo form sits in the thread list, so the list has to be on screen.
      setThreadsFlyoutOpen(isVistaRail);
      setNewThreadModal({ open: true, parentKey: null, groupId: null });
      return;
    }
    setPendingNewChildParentKey(null);
    startNativeNewThread();
  };

  const newMenuItems: SummitMenuItem[] = [
    { label: "New thread", Icon: SquarePenIcon, onSelect: beginNewThread },
    {
      label: "Launch swarm",
      Icon: WorkflowIcon,
      iconClass: "text-sky-500",
      onSelect: () => {
        closeMobileIfOpen();
        openSwarmLaunchModal();
      },
    },
    {
      label: "Convene council",
      Icon: UsersIcon,
      iconClass: "text-violet-500",
      onSelect: () => {
        closeMobileIfOpen();
        openCouncilLaunchModal();
      },
    },
    {
      label: "New group",
      Icon: FolderKanbanIcon,
      separated: true,
      onSelect: () => {
        setSidebarMode("groups");
        setNewGroupOpen(true);
      },
    },
    {
      label: "Add project",
      Icon: FolderPlusIcon,
      onSelect: () => {
        closeMobileIfOpen();
        openCommandPalette({ open: "add-project" });
      },
    },
    {
      label: "Attach group context",
      Icon: LayersIcon,
      hint: "Alt+G",
      separated: true,
      onSelect: () => {
        openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null);
        closeMobileIfOpen();
      },
    },
  ];

  const openSettings = () => {
    closeSurface();
    closeMobileIfOpen();
    void router.navigate({ to: "/settings/general" });
  };

  const moreMenuItems: SummitMenuItem[] = [
    ...(
      [
        ["Pull requests", "/pull-requests", GitPullRequestIcon],
        ["Issues", "/issues", CircleDotIcon],
        ["Workflows", "/workflows", WorkflowIcon],
        ["Usage", "/usage", ChartNoAxesColumnIcon],
        ["Archived threads", "/settings/archived", ArchiveIcon],
        ["Project settings", "/settings/projects", FolderIcon],
      ] as const
    ).map(([label, to, Icon]) => ({
      label,
      Icon,
      onSelect: () => {
        // These are routes, so an open custom view would keep covering them.
        closeSurface();
        closeMobileIfOpen();
        void router.navigate({ to });
      },
    })),
    {
      label: "Copy workspace JSON",
      Icon: DownloadIcon,
      separated: true,
      onSelect: handleExport,
    },
    { label: "Import workspace JSON", Icon: UploadIcon, onSelect: handleImport },
  ];

  const latestByProject = new Map<string, CustomThreadItem>();
  const threadsByProject = new Map<string, number>();
  for (const t of allThreads) {
    if (t.status === "archived") continue;
    threadsByProject.set(t.projectId, (threadsByProject.get(t.projectId) ?? 0) + 1);
    const latest = latestByProject.get(t.projectId);
    if (!latest || t.updatedAtMs > latest.updatedAtMs) latestByProject.set(t.projectId, t);
  }
  const repositories: SidebarRepository[] = realProjects
    .filter((project) => project.archivedAt == null)
    .map((project) => ({
      project,
      id: String(project.id),
      branch: latestByProject.get(String(project.id))?.branch ?? null,
      threadCount: threadsByProject.get(String(project.id)) ?? 0,
      machine: environments.length > 1 ? (envMap.get(String(project.environmentId))?.label ?? null) : null,
      updatedAtMs: latestByProject.get(String(project.id))?.updatedAtMs ?? 0,
    }))
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  const focusRepository = (id: string | null) => setFilter("projectIds", id ? [id] : []);

  // Horizon keeps every section short and opens the rest on request.
  const renderThreadList = (
    key: string,
    threads: readonly CustomThreadItem[],
    opts?: { flat?: boolean },
  ) => {
    const expanded = !isHorizon || expandedLists.has(key) || filters.query.trim() !== "";
    const hidden = expanded ? 0 : Math.max(0, threads.length - PROGRESSIVE_ROWS);
    return (
      <>
        {(hidden > 0 ? threads.slice(0, PROGRESSIVE_ROWS) : threads).map((t) =>
          renderThreadRow(t, 0, !opts?.flat),
        )}
        {hidden > 0 || (isHorizon && expandedLists.has(key)) ? (
          <button
            type="button"
            aria-expanded={hidden === 0}
            onClick={() =>
              setExpandedLists((current) => {
                const next = new Set(current);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
            className="flex h-7 items-center gap-1 rounded-lg px-2 pl-10 text-2xs font-medium text-muted-foreground transition-colors hover:text-(--summit-accent) max-sm:h-10"
          >
            {hidden > 0 ? `Show ${hidden} more` : "Show fewer"}
            <ChevronDownIcon className={cn("size-3", hidden === 0 && "rotate-180")} />
          </button>
        ) : null}
      </>
    );
  };

  const primaryEnvironment = environments.find((env) => env.isPrimary) ?? environments[0] ?? null;
  const onlineCount = environments.filter((env) => env.connected).length;

  return (
    <div
      className={cn(
        "summit-shell flex min-h-0 overflow-hidden bg-sidebar text-sidebar-foreground select-none",
        isDrift && !isMobile
          ? "m-2 mr-1 h-[calc(100%-1rem)] rounded-2xl border border-border shadow-[0_12px_32px_rgb(39_79_150/8%),0_2px_6px_rgb(22_52_115/4%)]"
          : "h-full",
      )}
    >
      {isRail ? (
        <SidebarViewRail
          tone={isVistaRail ? "quiet" : "accent"}
          signals={viewSignals}
          onNavigate={closeMobileIfOpen}
          onNewThread={beginNewThread}
          onAttachContext={() => {
            openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null);
            closeMobileIfOpen();
          }}
          onOpenSettings={openSettings}
          {...(isVistaRail
            ? {
                threadsOpen: threadsFlyoutOpen,
                onToggleThreads: () => setThreadsFlyoutOpen((open) => !open),
                onOpenLayout: appearanceMenu.toggle,
                repositories,
                focusedRepositoryId: focusedProject ? String(focusedProject.id) : null,
                onOpenRepository: (id: string) => {
                  const alreadyOpen = threadsFlyoutOpen && filters.projectIds[0] === id;
                  focusRepository(alreadyOpen ? null : id);
                  setThreadsFlyoutOpen(!alreadyOpen);
                },
              }
            : {})}
        />
      ) : null}

      <ListColumn
        flyout={isVistaRail}
        open={threadsFlyoutOpen}
        onClose={() => setThreadsFlyoutOpen(false)}
      >
        {/* Title row. The stock sidebar toggle floats over its left end, or over the rail. */}
        <div
          className={cn(
            "drag-region flex shrink-0 items-center gap-0.5 pr-2",
            isDrift && !isMobile
              ? "h-[calc(var(--workspace-topbar-height)-1rem)]"
              : "h-[var(--workspace-topbar-height)]",
            isMobile || isRail
              ? "pl-4"
              : "pl-[calc(var(--workspace-controls-left)+var(--workspace-titlebar-control-size)+0.5rem)]",
            isDrift && !isMobile && "-ml-2",
          )}
        >
          <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold tracking-[-0.02em]">
            {isRail ? (
              "Threads"
            ) : (
              <>
                <span className="font-extrabold text-primary">T3</span> Code
              </>
            )}
          </span>
          {isRail ? (
            <SidebarIconButton
              label="New…"
              active={newMenu.anchor !== null}
              onClick={newMenu.toggle}
            >
              <SquarePenIcon />
            </SidebarIconButton>
          ) : null}
          <SidebarIconButton
            label={selectMode ? "Exit multi-select (Esc)" : "Select threads for bulk actions"}
            active={selectMode}
            onClick={() => {
              const next = !selectMode;
              setSelectMode(next);
              if (!next) setSelectedKeys(new Set());
            }}
          >
            <CheckSquareIcon />
          </SidebarIconButton>
          <SidebarIconButton
            label={anyExpanded ? "Collapse all sections" : "Expand all sections"}
            onClick={() => setAllSectionsCollapsed(allCollapsibleKeys, anyExpanded)}
          >
            <ChevronsUpDownIcon />
          </SidebarIconButton>
          {isMobile || isVistaRail ? (
            <SidebarIconButton
              label={isMobile ? "Close sidebar" : "Close threads"}
              onClick={closeMobileIfOpen}
            >
              <XIcon />
            </SidebarIconButton>
          ) : null}
        </div>

        {isRail ? null : (
          <div className="shrink-0 space-y-2 border-b border-border px-2.5 pt-1 pb-2">
            {isHorizon ? (
              <RepositoryHeader
                repositories={repositories}
                focusedId={focusedProject ? String(focusedProject.id) : null}
                onFocus={focusRepository}
              />
            ) : null}
            <div
              className={cn(
                "flex h-8.5 overflow-hidden rounded-[10px] text-[0.8125rem] font-semibold max-sm:h-10",
                isDrift || isHorizon
                  ? "bg-(--summit-soft) text-(--summit-accent)"
                  : "bg-primary text-primary-foreground shadow-[inset_0_1px_rgb(255_255_255/15%),0_2px_4px_rgb(22_77_203/12%)]",
              )}
            >
              <SummitTooltip content="New thread" side="bottom">
                <button
                  type="button"
                  onClick={beginNewThread}
                  className="flex min-w-0 flex-1 items-center gap-2.5 px-3 text-left transition-colors hover:bg-black/8 focus-visible:outline-offset-[-2px]!"
                >
                  <SquarePenIcon className="size-4 shrink-0" />
                  New thread
                </button>
              </SummitTooltip>
              <SummitTooltip content="Launch a swarm or council, add a group or project" side="bottom">
                <button
                  type="button"
                  aria-label="More ways to start"
                  aria-haspopup="menu"
                  aria-expanded={newMenu.anchor !== null}
                  onClick={(event) => newMenu.toggle(event.currentTarget)}
                  className={cn(
                    "flex w-8.5 items-center justify-center border-l transition-colors hover:bg-black/8 focus-visible:outline-offset-[-2px]! max-sm:w-11",
                    isDrift || isHorizon ? "border-(--summit-accent)/18" : "border-white/20",
                  )}
                >
                  <ChevronDownIcon className="size-4" />
                </button>
              </SummitTooltip>
            </div>
            {isDrift || isHorizon || compact || isMobile ? (
              <SidebarViewStrip signals={viewSignals} onNavigate={closeMobileIfOpen} />
            ) : (
              <SidebarViewList signals={viewSignals} onNavigate={closeMobileIfOpen} />
            )}
          </div>
        )}

        <div className="shrink-0 space-y-2 px-2.5 pt-2">
          <div className="flex items-center gap-1">
            <label className="relative min-w-0 flex-1">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={filters.query}
                onChange={(e) => setFilter("query", e.target.value)}
                onKeyDown={(e) => {
                  if (e.key !== "Escape" || !filters.query) return;
                  e.stopPropagation();
                  setFilter("query", "");
                }}
                placeholder="Search threads"
                aria-label="Search threads, groups, labels and machines"
                className="h-8 w-full rounded-lg border border-border bg-(--summit-field) pr-7 pl-8 text-[0.8125rem] text-foreground transition-shadow outline-none placeholder:text-muted-foreground focus:border-(--summit-accent) focus:ring-3 focus:ring-(--summit-accent)/12 max-sm:h-10 max-sm:text-base"
              />
              {filters.query ? (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => setFilter("query", "")}
                  className="absolute top-1/2 right-1.5 flex size-5 -translate-y-1/2 items-center justify-center rounded text-muted-foreground hover:text-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              ) : null}
            </label>
            <SummitTooltip content="Toggle filters" side="bottom">
              <button
                type="button"
                aria-label="Filters"
                aria-expanded={filtersExpanded}
                onClick={() => setFiltersExpanded(!filtersExpanded)}
                className={cn(
                  "relative flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors max-sm:size-10",
                  filtersExpanded || activeFilterCount > 0
                    ? "bg-(--summit-soft) text-(--summit-accent)"
                    : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
                )}
              >
                <SlidersHorizontalIcon className="size-4" />
                {activeFilterCount > 0 ? (
                  <span className="summit-num absolute -top-1 -right-1 min-w-4 rounded-full bg-primary px-1 text-center text-3xs leading-4 font-semibold text-primary-foreground">
                    {activeFilterCount}
                  </span>
                ) : null}
              </button>
            </SummitTooltip>
          </div>

          <div
            role="group"
            aria-label="Organize threads by"
            className="flex rounded-lg bg-muted p-0.5 text-xs font-medium"
          >
            {(
              [
                ["projects", "Projects", "Repositories and folders"],
                ["groups", "Groups", "Custom groups across machines"],
                ["environments", "Envs", "Machines and servers"],
                ["stock", "Stock", "Switch back to the stock T3 Code sidebar"],
              ] as const
            ).map(([mode, label, title]) => (
              <SummitTooltip key={mode} content={title} side="bottom">
                <button
                  type="button"
                  aria-pressed={sidebarMode === mode}
                  onClick={() => setSidebarMode(mode)}
                  className={cn(
                    "min-w-0 flex-auto rounded-md px-1 py-1 transition-colors max-sm:py-2",
                    sidebarMode === mode
                      ? "bg-(--summit-field) text-foreground shadow-[0_1px_3px_rgb(23_48_99/12%)] dark:bg-(--summit-soft)"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {label}
                </button>
              </SummitTooltip>
            ))}
          </div>
        </div>

        {/* Machines. One machine needs no picker. */}
        {environments.length > 1 ? (
          <div
            onWheel={scrollSideways}
            className="mt-1.5 flex shrink-0 items-center gap-0.5 overflow-x-auto px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                  aria-pressed={active}
                  onClick={() => toggleArrayFilter("environmentIds", env.id)}
                  className={cn(
                    "inline-flex h-6.5 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors max-sm:h-9",
                    active
                      ? "bg-(--summit-soft) text-(--summit-accent)"
                      : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
                  )}
                  title={`${env.device}${env.isPrimary ? " (this machine)" : ""}: click to filter`}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      env.connected ? "bg-emerald-500" : "bg-muted-foreground/40",
                    )}
                  />
                  {env.label}
                  {workingCount > 0 ? (
                    <span className="summit-num text-2xs font-semibold text-(--summit-live)">
                      {workingCount}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}

        {/* Saved lenses read as tabs over the list, because that is how they behave. */}
        {savedLenses.length > 0 ? (
          <div
            onWheel={scrollSideways}
            className="mt-1 flex shrink-0 items-stretch overflow-x-auto overflow-y-hidden border-b border-border px-1.5 text-xs [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            <LensTab
              label="All"
              active={activeFilterCount === 0 && !filters.query}
              onSelect={resetFilters}
            />
            {savedLenses.map((lens) => {
              const isMatch = JSON.stringify(lens.filters) === JSON.stringify(filters);
              return (
                <LensTab
                  key={lens.id}
                  label={lens.name}
                  active={isMatch}
                  onSelect={() => (isMatch ? resetFilters() : applyLens(lens.id))}
                  onDelete={() => deleteLens(lens.id)}
                />
              );
            })}
          </div>
        ) : (
          <div className="mt-2 shrink-0 border-b border-border" />
        )}

      {/* Collapsible Multi-Filter Panel */}
      {filtersExpanded ? (
        <div className="space-y-2 border-b border-border px-2.5 py-2 text-xs">
          {/* Multi-select Status filter (All resets; individual chips toggle) */}
          <div className="flex flex-wrap gap-1">
            <button
              type="button"
              onClick={() => setFilter("statuses", [])}
              className={cn(
                "rounded-md px-1.75 py-1 text-2xs font-medium transition-colors",
                filters.statuses.length === 0
                  ? "bg-(--summit-soft) font-semibold text-(--summit-accent)"
                  : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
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
                    "rounded-md px-1.75 py-1 text-2xs font-medium capitalize transition-colors",
                    selected
                      ? "bg-(--summit-soft) font-semibold text-(--summit-accent)"
                      : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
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
                  "inline-flex rounded border border-border bg-background/80 p-0.5 text-2xs transition-opacity",
                  filters.timeWindow === "all" && "opacity-60",
                )}
              >
                <button
                  type="button"
                  onClick={() => setFilter("timeDirection", "within")}
                  className={cn(
                    "rounded px-1.5 py-0.25 font-medium transition-colors",
                    filters.timeDirection === "within"
                      ? "bg-(--summit-soft) font-semibold text-(--summit-accent)"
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
                      ? "bg-(--summit-soft) font-semibold text-(--summit-accent)"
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
                  "ml-auto w-14 rounded border px-1.5 py-0.5 text-2xs tabular-nums focus:border-primary focus:outline-none",
                  filters.timeWindow === "custom" && filters.customHours.trim()
                    ? "border-primary bg-primary/15 text-primary font-medium"
                    : "border-border bg-background/80 text-foreground",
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
                    "rounded px-1.5 py-0.5 text-2xs font-medium transition-colors",
                    filters.timeWindow === tw
                      ? "bg-(--summit-soft) font-semibold text-(--summit-accent)"
                      : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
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
                  className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-0.5 text-2xs"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (!newLensName.trim()) return;
                    saveCurrentAsLens(newLensName);
                    setNewLensName("");
                  }}
                  className="rounded bg-primary px-2 py-0.5 text-2xs font-medium text-primary-foreground"
                >
                  Save
                </button>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="text-2xs font-medium text-muted-foreground hover:text-foreground"
                >
                  Reset
                </button>
              </div>
              {bulkFilterSettle.eligible.length > 0 || bulkFilterArchive.eligible.length > 0 ? (
                <div className="flex items-center gap-1.5 border-t border-border pt-1.5">
                  {bulkFilterSettle.eligible.length > 0 ? (
                    <button
                      type="button"
                      onClick={() =>
                        setBulkConfirm({ action: "settle", result: bulkFilterSettle })
                      }
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border bg-background/80 px-2 py-0.5 text-2xs font-medium text-foreground hover:bg-accent"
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
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border bg-background/80 px-2 py-0.5 text-2xs font-medium text-foreground hover:bg-accent"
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
        <div className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/20 px-2.5 py-1 text-2xs">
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
              className="rounded border border-border bg-background/80 px-1.5 py-0.5 font-medium text-foreground hover:bg-accent"
              title="Settle matching threads (excludes pinned & working)"
            >
              Settle {bulkFilterSettle.eligible.length}
            </button>
          ) : null}
          {bulkFilterArchive.eligible.length > 0 ? (
            <button
              type="button"
              onClick={() => setBulkConfirm({ action: "archive", result: bulkFilterArchive })}
              className="rounded border border-border bg-background/80 px-1.5 py-0.5 font-medium text-foreground hover:bg-accent"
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
        <div className="border-b border-border bg-muted/35 p-2.5 text-xs">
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
            className="mb-1.5 w-full rounded border border-border bg-background px-2 py-1 text-xs"
          />
          <div className="flex items-center gap-1.5">
            <select
              value={newThreadEnvId}
              onChange={(e) => setNewThreadEnvId(e.target.value)}
              className="min-w-0 flex-1 rounded border border-border bg-background px-1.5 py-1 text-2xs"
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
              className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
            >
              Create
            </button>
          </div>
        </div>
      ) : null}

      {/* Main Scrollable Area */}
      <div className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-1.5 pt-1.5 pb-4">
        {/* 0a. SWARMS (collapsible, shows active multi-provider agent swarms) */}
        {activeSwarms.length > 0 ? (
          <section>
            <SectionHeading
              label="Swarms"
              count={activeSwarms.length}
              collapsed={Boolean(collapsedSections["swarms"])}
              onToggle={() => toggleSectionCollapsed("swarms")}
              Icon={WorkflowIcon}
              iconClass="text-sky-500"
            >
              <button
                type="button"
                onClick={() => {
                  closeMobileIfOpen();
                  openSwarmOverview();
                }}
                className="rounded-md px-1.5 py-0.5 text-2xs font-medium text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground"
                title="Open the swarm overview"
              >
                All
              </button>
              <SidebarIconButton
                label="Launch a swarm"
                className="size-6"
                onClick={() => {
                  closeMobileIfOpen();
                  openSwarmLaunchModal();
                }}
              >
                <PlusIcon />
              </SidebarIconButton>
            </SectionHeading>
            {!collapsedSections["swarms"] ? (
              <div className="space-y-px">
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
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition-colors",
                        isActive
                          ? "bg-sidebar-row-active text-foreground"
                          : "text-foreground/85 hover:bg-sidebar-row-hover hover:text-foreground",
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
                      <span className="shrink-0 font-mono text-3xs text-muted-foreground">
                        {activeWorkerCount}/{room.maxActiveWorkers}
                      </span>
                      <span className="shrink-0 text-3xs text-muted-foreground">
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
            <SectionHeading
              label="Councils"
              count={activeCouncils.length}
              collapsed={Boolean(collapsedSections["councils"])}
              onToggle={() => toggleSectionCollapsed("councils")}
              Icon={UsersIcon}
              iconClass="text-violet-500"
            >
              <SidebarIconButton
                label="Convene a council"
                className="size-6"
                onClick={() => {
                  closeMobileIfOpen();
                  openCouncilLaunchModal();
                }}
              >
                <PlusIcon />
              </SidebarIconButton>
            </SectionHeading>
            {!collapsedSections["councils"] ? (
              <div className="space-y-px">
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
                        "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[0.8125rem] transition-colors",
                        isActive
                          ? "bg-sidebar-row-active text-foreground"
                          : "text-foreground/85 hover:bg-sidebar-row-hover hover:text-foreground",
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
                        <span className="shrink-0 text-3xs text-muted-foreground">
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
            <div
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
                "rounded-lg",
                dropTarget === "pinned" && "bg-(--summit-soft) ring-1 ring-(--summit-accent)",
              )}
            >
              <SectionHeading
                label="Pinned"
                count={pinnedThreads.length}
                collapsed={Boolean(collapsedSections["pinned"])}
                onToggle={() => toggleSectionCollapsed("pinned")}
                Icon={PinIcon}
              />
            </div>
            {!collapsedSections["pinned"] ? (
              <div className="space-y-px">
                {renderThreadList("pinned", pinnedThreads)}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 2. WORKING NOW (collapsible, remembers state, sorted by most recent) */}
        {workingThreads.length > 0 ? (
          <section>
            <SectionHeading
              label="Working"
              count={workingThreads.length}
              collapsed={Boolean(collapsedSections["working"])}
              onToggle={() => toggleSectionCollapsed("working")}
              Icon={ActivityIcon}
              iconClass="text-(--summit-live)"
            />
            {!collapsedSections["working"] ? (
              <div className="space-y-px">
                {renderThreadList("working", workingThreads)}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 3. GROUPS VIEW (sorted by recency) */}
        {sidebarMode === "groups" ? (
          <section className="space-y-1">
            <div className="flex h-7 items-center justify-between pr-1 pl-2">
              <h2 className="text-xs font-medium text-muted-foreground">Groups</h2>
              <button
                type="button"
                onClick={() => setNewGroupOpen(!newGroupOpen)}
                className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-2xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground"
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
                    className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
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
                    className="rounded bg-primary px-2 py-1 text-2xs font-medium text-primary-foreground"
                  >
                    Add
                  </button>
                </div>
                {topLevelGroups.length > 0 ? (
                  <select
                    value={newGroupParentId}
                    onChange={(e) => setNewGroupParentId(e.target.value)}
                    className="w-full rounded border border-border bg-background px-1.5 py-0.5 text-2xs text-muted-foreground"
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
                className={cn(
                  "rounded-lg transition-colors",
                  dropTarget === `group:${group.id}` &&
                    "bg-(--summit-soft) ring-1 ring-(--summit-accent)",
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
                  className="group/hdr flex h-7.5 cursor-grab items-center gap-1 rounded-lg pr-1.5 pl-2 transition-colors hover:bg-sidebar-row-hover active:cursor-grabbing max-sm:h-10"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroupCollapsed(group.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <ChevronRightIcon
                      className={cn(
                        "size-3 shrink-0 text-muted-foreground transition-transform",
                        !group.collapsed && "rotate-90",
                      )}
                    />
                    {group.icon ? (
                      <span className="shrink-0" style={{ color: group.color }}>
                        <GroupIcon icon={group.icon} className="size-3.5" />
                      </span>
                    ) : (
                      <span
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: group.color }}
                      />
                    )}
                    <span className="truncate text-[0.8125rem] font-semibold text-foreground">
                      {group.name}
                    </span>
                    <span className="summit-num text-2xs text-muted-foreground">
                      {totalCount}
                    </span>
                  </button>
                  <SummitTooltip content="Move group up">
                    <button
                      type="button"
                      onClick={() => moveGroup(group.id, -1)}
                      disabled={groupIndex === 0}
                      className={GROUP_ACTION_CLASS}
                    >
                      <ArrowUpIcon className="size-3" />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content="Move group down">
                    <button
                      type="button"
                      onClick={() => moveGroup(group.id, 1)}
                      disabled={groupIndex === sortedGroupSections.length - 1}
                      className={GROUP_ACTION_CLASS}
                    >
                      <ArrowDownIcon className="size-3" />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content={`Notes, auto-routing & parent settings for ${group.name}`}>
                    <button
                      type="button"
                      onClick={() => toggleGroupNoteOpen(group.id)}
                      className={cn(
                        groupNotes[group.id]?.trim() || openGroupNotes[group.id]
                          ? "flex size-5 shrink-0 items-center justify-center rounded text-amber-500 hover:bg-foreground/8"
                          : GROUP_ACTION_CLASS,
                      )}
                    >
                      <StickyNoteIcon className="size-3" />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content={`Open ${group.name} Space overview`}>
                    <button
                      type="button"
                      onClick={() => {
                        openSpace(group.id);
                        closeMobileIfOpen();
                      }}
                      className={cn(
                        activeSurface.kind === "space" && activeSurface.groupId === group.id
                          ? "flex size-5 shrink-0 items-center justify-center rounded text-(--summit-accent)"
                          : GROUP_ACTION_CLASS,
                        "pointer-coarse:flex pointer-coarse:size-8",
                      )}
                    >
                      <LayoutGridIcon className="size-3" />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content={`New thread in ${group.name}`}>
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
                      className={cn(GROUP_ACTION_CLASS, "pointer-coarse:flex pointer-coarse:size-8")}
                    >
                      <PlusIcon className="size-3" />
                    </button>
                  </SummitTooltip>
                  <SummitTooltip content={`Delete group ${group.name}`}>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          totalCount > 0 &&
                          !window.confirm(
                            `Delete group "${group.name}"? Its ${totalCount} thread(s) will move back to Ungrouped.`,
                          )
                        ) {
                          return;
                        }
                        deleteGroup(group.id);
                        setStatusNotice(`Deleted group "${group.name}"`);
                        setTimeout(() => setStatusNotice(null), 2200);
                      }}
                      className={cn(
                        GROUP_ACTION_CLASS,
                        "hover:text-destructive pointer-coarse:flex pointer-coarse:size-8",
                      )}
                    >
                      <Trash2Icon className="size-3" />
                    </button>
                  </SummitTooltip>
                </div>

                {openGroupNotes[group.id] ? (
                  <div className="mx-2 my-1 space-y-1.5">
                    <textarea
                      value={groupNotes[group.id] ?? ""}
                      onChange={(e) => setGroupNote(group.id, e.target.value)}
                      rows={2}
                      placeholder={`Notes / handoff context for ${group.name}…`}
                      className="w-full resize-y rounded-md border border-border bg-background/80 p-1.5 text-2xs leading-relaxed text-foreground/90 focus:border-primary focus:outline-none"
                    />
                    <div>
                      <div className="mb-0.5 text-3xs font-medium text-muted-foreground">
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
                        className="w-full rounded-md border border-border bg-background/80 px-1.5 py-1 text-2xs text-foreground/90 focus:border-primary focus:outline-none"
                      />
                    </div>
                    {subgroups.length === 0 ? (
                      <div>
                        <div className="mb-0.5 text-3xs font-medium text-muted-foreground">
                          Parent group (nest inside another group):
                        </div>
                        <select
                          value={group.parentGroupId ?? ""}
                          onChange={(e) => setGroupParent(group.id, e.target.value || null)}
                          className="w-full rounded-md border border-border bg-background/80 px-1.5 py-1 text-2xs text-foreground/90"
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
                  <div
                    style={{ borderColor: `color-mix(in srgb, ${group.color} 42%, transparent)` }}
                    className="ml-3.25 space-y-px border-l-[1.5px] pt-0.5 pl-1"
                  >
                    {roots.length > 0 ? (
                      <div className="space-y-px">
                        {renderThreadList(group.id, roots)}
                      </div>
                    ) : subgroups.length === 0 ? (
                      <div className="px-6 py-1 text-2xs text-muted-foreground">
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
                        className={cn(
                          "ml-1 rounded-lg transition-colors",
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
                          className="group/subhdr flex h-7 cursor-grab items-center gap-1 rounded-lg px-1.5 transition-colors hover:bg-sidebar-row-hover active:cursor-grabbing max-sm:h-9"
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
                            <span className="truncate text-2xs font-semibold text-foreground">
                              {sub.name}
                            </span>
                            <span className="text-3xs font-medium text-foreground/65">
                              {subRoots.length}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => moveGroup(sub.id, -1)}
                            disabled={subIndex === 0}
                            className={GROUP_ACTION_CLASS}
                            title="Move subgroup up"
                          >
                            <ArrowUpIcon className="size-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveGroup(sub.id, 1)}
                            disabled={subIndex === subgroups.length - 1}
                            className={GROUP_ACTION_CLASS}
                            title="Move subgroup down"
                          >
                            <ArrowDownIcon className="size-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleGroupNoteOpen(sub.id)}
                            className={cn(
                              groupNotes[sub.id]?.trim() || openGroupNotes[sub.id]
                                ? "flex size-5 shrink-0 items-center justify-center rounded text-amber-500 hover:bg-foreground/8"
                                : GROUP_ACTION_CLASS,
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
                              className="w-full resize-y rounded-md border border-border bg-background/80 p-1 text-2xs text-foreground/90 focus:border-primary focus:outline-none"
                            />
                            <div>
                              <div className="mb-0.5 text-3xs font-medium text-muted-foreground">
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
                                className="w-full rounded-md border border-border bg-background/80 px-1.5 py-0.5 text-2xs text-foreground/90 focus:border-primary focus:outline-none"
                              />
                            </div>
                            <div>
                              <div className="mb-0.5 text-3xs font-medium text-muted-foreground">
                                Parent group (or promote to top-level):
                              </div>
                              <select
                                value={sub.parentGroupId ?? ""}
                                onChange={(e) => setGroupParent(sub.id, e.target.value || null)}
                                className="w-full rounded-md border border-border bg-background/80 px-1.5 py-0.5 text-2xs text-foreground/90"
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
                          <div
                            style={{
                              borderColor: `color-mix(in srgb, ${sub.color} 42%, transparent)`,
                            }}
                            className="ml-2.75 space-y-px border-l-[1.5px] pl-1"
                          >
                            {subRoots.length > 0 ? (
                              renderThreadList(sub.id, subRoots)
                            ) : (
                              <div className="px-4 py-1 text-2xs text-muted-foreground">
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
              <div className="space-y-px pt-1">
                <div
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
                    "rounded-lg",
                    dropTarget === "ungrouped" &&
                      "bg-(--summit-soft) ring-1 ring-(--summit-accent)",
                  )}
                >
                  <SectionHeading
                    label="Ungrouped"
                    count={ungroupedRoots.length}
                    collapsed={Boolean(collapsedSections["ungrouped"])}
                    onToggle={() => toggleSectionCollapsed("ungrouped")}
                  />
                </div>
                {!collapsedSections["ungrouped"]
                  ? renderThreadList("ungrouped", ungroupedRoots)
                  : null}
              </div>
            ) : null}
          </section>
        ) : null}

        {/* 3b. PROJECTS VIEW (repos/folders across environments, collapsible + sorted by recency) */}
        {sidebarMode === "projects" ? (
          <section className="space-y-1">
            <div className="flex h-7 items-center justify-between pr-1 pl-2">
              <h2 className="text-xs font-medium text-muted-foreground">Projects</h2>
              <div className="flex items-center gap-0.5">
                <SummitTooltip
                  content={
                    projectsViewMode === "flat"
                      ? "Flat view (all threads in project) — click to switch to Tree"
                      : "Tree view (grouped by parent/child) — click to switch to Flat"
                  }
                  side="bottom"
                >
                  <button
                    type="button"
                    aria-pressed={projectsViewMode === "flat"}
                    onClick={() =>
                      setProjectsViewMode(projectsViewMode === "flat" ? "tree" : "flat")
                    }
                    className={cn(
                      "inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-2xs font-medium transition-colors",
                      projectsViewMode === "flat"
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
                    )}
                  >
                    {projectsViewMode === "flat" ? (
                      <>
                        <ListIcon className="size-3" />
                        Flat
                      </>
                    ) : (
                      <>
                        <ListTreeIcon className="size-3" />
                        Tree
                      </>
                    )}
                  </button>
                </SummitTooltip>
                <SummitTooltip content="Add a project or repository" side="bottom">
                  <button
                    type="button"
                    onClick={() => {
                      closeMobileIfOpen();
                      openCommandPalette({ open: "add-project" });
                    }}
                    className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-2xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground"
                  >
                    <PlusIcon className="size-3" />
                    Project
                  </button>
                </SummitTooltip>
              </div>
            </div>
            {sortedProjectSections.map(({ proj, roots, envLabels }) => {
              const secKey = `proj:${proj.id}`;
              const isCollapsed = Boolean(collapsedSections[secKey]);
              return (
                <div key={proj.id} className="space-y-px">
                  <div className="group/project-row flex h-7.5 items-center gap-1 rounded-lg px-2 transition-colors hover:bg-sidebar-row-hover max-sm:h-10">
                    <button
                      type="button"
                      onClick={() => toggleSectionCollapsed(secKey)}
                      aria-expanded={!isCollapsed}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <ChevronRightIcon
                        className={cn(
                          "size-3 shrink-0 text-muted-foreground transition-transform",
                          !isCollapsed && "rotate-90",
                        )}
                      />
                      <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate text-[0.8125rem] font-semibold text-foreground">
                        {proj.name}
                      </span>
                    </button>
                    <span className="summit-num shrink-0 text-2xs text-muted-foreground">
                      {roots.length}
                    </span>
                    <SummitTooltip content={`New thread in ${proj.name}`} side="right">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          startNewThreadForProject(proj.id);
                        }}
                        aria-label={`New thread in ${proj.name}`}
                        className="inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground opacity-60 transition-opacity hover:bg-accent hover:text-foreground group-hover/project-row:opacity-100 focus-visible:opacity-100"
                      >
                        <SquarePenIcon className="size-3.5" />
                      </button>
                    </SummitTooltip>
                  </div>
                  {!isCollapsed ? (
                    <div className="ml-3.25 space-y-px border-l border-border pl-1">
                      {roots.length > 0 ? (
                        renderThreadList(secKey, roots, { flat: projectsViewMode === "flat" })
                      ) : (
                        <div className="px-6 py-1 text-2xs text-muted-foreground">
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
          <section className="space-y-1">
            <div className="flex h-7 items-center justify-between pr-1 pl-2">
              <h2 className="text-xs font-medium text-muted-foreground">Machines</h2>
              <SummitTooltip content="Add a project to a machine" side="bottom">
                <button
                  type="button"
                  onClick={() => {
                    closeMobileIfOpen();
                    openCommandPalette({ open: "add-project" });
                  }}
                  className="inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-2xs font-medium text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground"
                >
                  <PlusIcon className="size-3" />
                  Project
                </button>
              </SummitTooltip>
            </div>
            {sortedEnvSections.map(({ env, roots }) => {
              const secKey = `env:${env.id}`;
              const isCollapsed = Boolean(collapsedSections[secKey]);
              return (
                <div key={env.id} className="space-y-px">
                  <button
                    type="button"
                    onClick={() => toggleSectionCollapsed(secKey)}
                    aria-expanded={!isCollapsed}
                    className="flex h-7.5 w-full items-center gap-1.5 rounded-lg px-2 text-left transition-colors hover:bg-sidebar-row-hover max-sm:h-10"
                  >
                    <ChevronRightIcon
                      className={cn(
                        "size-3 shrink-0 text-muted-foreground transition-transform",
                        !isCollapsed && "rotate-90",
                      )}
                    />
                    <span
                      className={cn(
                        "size-2 shrink-0 rounded-full",
                        env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="truncate text-[0.8125rem] font-semibold text-foreground">
                      {env.label}
                    </span>
                    <span className="summit-num ml-auto text-2xs text-muted-foreground">
                      {roots.length}
                    </span>
                  </button>
                  {!isCollapsed ? (
                    <div className="ml-3.25 space-y-px border-l border-border pl-1">
                      {roots.length > 0 ? (
                        renderThreadList(secKey, roots)
                      ) : (
                        <div className="px-6 py-1 text-2xs text-muted-foreground">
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
          <div className="px-3 py-6 text-center text-xs text-muted-foreground">
            No threads match your filters.
          </div>
        ) : null}
      </div>

      {/* Multi-Select Bulk Action Bar */}
      {selectMode ? (
        <div className="space-y-1.5 border-t border-primary/30 bg-primary/8 px-2.5 py-2 text-2xs">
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
                className="rounded bg-muted px-1.5 py-0.5 text-2xs text-foreground hover:bg-accent"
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
                  className="rounded border border-border bg-background px-1.5 py-1 text-2xs"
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
                  className="rounded border border-border bg-background px-1.5 py-1 text-2xs"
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
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border bg-background px-1.5 py-1 text-2xs font-medium hover:bg-accent"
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
                  className="inline-flex flex-1 items-center justify-center gap-1 rounded border border-border bg-background px-1.5 py-1 text-2xs font-medium hover:bg-accent"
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
                  className="inline-flex items-center justify-center gap-1 rounded border border-border bg-background px-2 py-1 text-2xs font-medium hover:bg-accent"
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
        <div className="mx-2 mb-1 rounded-md border border-border bg-popover px-2 py-1 text-2xs text-muted-foreground">
          {statusNotice}
        </div>
      ) : null}

      {/* Quiet Footer */}
      <div className="flex shrink-0 flex-col border-t border-border">
        <div className="flex flex-col gap-2 px-1 pt-2 empty:hidden">
          <SidebarHostPressureWarning />
          <SidebarProviderUpdatePill />
          <SidebarUpdateArchitectureWarning />
        </div>
        {isHorizon ? <SidebarQuotaMeter onNavigate={closeMobileIfOpen} /> : null}
        <div className="flex h-12 items-center gap-1 pr-2 pl-3">
          <button
            type="button"
            onClick={() => setSidebarMode("environments")}
            title="Show threads by machine"
            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg py-1 text-left"
          >
            <span className="relative flex size-7 shrink-0 items-center justify-center rounded-full bg-(--summit-soft) text-(--summit-accent)">
              <MonitorIcon className="size-3.5" />
              <span
                className={cn(
                  "absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full border-2 border-sidebar",
                  primaryEnvironment?.connected ? "bg-emerald-500" : "bg-muted-foreground",
                )}
              />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-xs leading-4 font-semibold">
                {primaryEnvironment?.label ?? "No machine"}
              </span>
              <span className="summit-num block truncate text-2xs leading-3.5 text-muted-foreground">
                {environments.length > 1
                  ? `${onlineCount} of ${environments.length} online`
                  : primaryEnvironment?.connected
                    ? "Connected"
                    : "Offline"}
              </span>
            </span>
          </button>
          <SidebarMenu className="w-auto shrink-0 flex-row items-center empty:hidden">
            <SidebarUpdatePill />
          </SidebarMenu>
          <SidebarIconButton
            label="Layout and appearance"
            active={appearanceMenu.anchor !== null}
            onClick={appearanceMenu.toggle}
          >
            <SwatchBookIcon />
          </SidebarIconButton>
          <SidebarIconButton
            label="More: pull requests, usage, import and export"
            active={moreMenu.anchor !== null}
            onClick={moreMenu.toggle}
          >
            <MoreHorizontalIcon />
          </SidebarIconButton>
          {isRail ? null : (
            <SidebarIconButton label="Settings" onClick={openSettings}>
              <SettingsIcon />
            </SidebarIconButton>
          )}
        </div>
      </div>
      </ListColumn>

      {newMenu.anchor ? (
        <SummitMenu
          anchor={newMenu.anchor}
          label="Start something new"
          items={newMenuItems}
          onClose={newMenu.close}
        />
      ) : null}
      {moreMenu.anchor ? (
        <SummitMenu
          anchor={moreMenu.anchor}
          label="More pages"
          items={moreMenuItems}
          onClose={moreMenu.close}
        />
      ) : null}
      {appearanceMenu.anchor ? (
        <SummitAppearanceMenu anchor={appearanceMenu.anchor} onClose={appearanceMenu.close} />
      ) : null}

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
            className="fixed z-[9999] w-60 overflow-y-auto overscroll-contain rounded-lg border border-border bg-popover p-1.5 text-xs text-popover-foreground shadow-2xl [scrollbar-width:thin]"
          >
            <div className="truncate border-b border-border px-2 py-1 text-2xs font-semibold text-muted-foreground">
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
                    className="rounded bg-muted/70 px-1.5 py-0.5 text-2xs hover:bg-accent"
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>

            {/* Section 2: Thread Management (matches stock T3 Code) */}
            <div className="border-t border-border py-1">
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
            <div className="border-t border-border py-1">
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
                <div className="mb-1 text-3xs font-medium text-muted-foreground">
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
                        "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-2xs",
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
                      className="rounded bg-muted/70 px-1.5 py-0.5 text-2xs text-muted-foreground hover:bg-accent"
                    >
                      Ungroup
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="px-2 pt-1 pb-1">
                <div className="mb-1 text-3xs font-medium text-muted-foreground">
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
                          "rounded-full px-1.5 py-0.5 text-2xs font-medium",
                          active ? "" : "bg-muted text-muted-foreground hover:text-foreground",
                        )}
                        style={active ? getLabelBadgeStyle(lbl.color) : undefined}
                      >
                        {lbl.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Section 4: Copy & Settings */}
            <div className="border-t border-border py-1">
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
            <div className="border-t border-border py-1">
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
                className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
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
                className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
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
              className="w-full rounded-md border border-border bg-background p-2 font-mono text-xs focus:border-primary focus:outline-none"
            />
            <div className="mt-3 flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                className="rounded-md border border-border px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground"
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
                className="rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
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