import { useAtomValue } from "@effect/atom-react";
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId, ThreadId } from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { usageLimitDisplayPercent } from "@t3tools/shared/usageLimits";
import { useLocation, useRouter } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowRightLeftIcon,
  ArrowUpRightIcon,
  BellOffIcon,
  BotIcon,
  BoxSelectIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileDiffIcon,
  FileTextIcon,
  FilterIcon,
  FolderIcon,
  FolderInputIcon,
  FolderPlusIcon,
  GaugeIcon,
  GitBranchIcon,
  GlobeIcon,
  HandIcon,
  KeyboardIcon,
  LayersIcon,
  LayoutGridIcon,
  Link2Icon,
  ListIcon,
  MailOpenIcon,
  MapIcon,
  Maximize2Icon,
  MinusIcon,
  MonitorIcon,
  MoreHorizontalIcon,
  MoveIcon,
  PaletteIcon,
  PanelTopIcon,
  PencilIcon,
  PinIcon,
  PinOffIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SmartphoneIcon,
  SparklesIcon,
  StickyNoteIcon,
  TerminalIcon,
  Trash2Icon,
  Unlink2Icon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { useNewThreadHandler } from "../hooks/useHandleNewThread";
import { useMediaQuery } from "../hooks/useMediaQuery";
import { useThreadActions } from "../hooks/useThreadActions";
import { cn } from "../lib/utils";
import { useProjects } from "../state/entities";
import { isCommandPaletteOpen, openCommandPalette } from "../commandPaletteBus";
import { useActivePreviewSessions } from "../previewStateStore";
import { openThreadHandoffDialog } from "../state/threadHandoff";
import { threadEnvironment } from "../state/threads";
import { openThreadWorkspaceDialog } from "../state/threadWorkspace";
import { useOrchestrationCommand } from "../state/use-orchestration-command";
import { popOutThread } from "../threadPopoutActions";
import {
  type CanvasArrangement,
  type CanvasEdge,
  type CanvasFrame,
  type CanvasLayoutMode,
  type CanvasMapSpread,
  type CanvasPersistedState,
  type CanvasPinnedPanel,
  type CanvasPinnedPanelKind,
  type CanvasSortOrder,
  type CanvasStickyNote,
  type CanvasTerminalTile,
  type CanvasWebPreview,
  CANVAS_MAX_ZOOM,
  CANVAS_MIN_ZOOM,
  CANVAS_MOBILE_MIN_ZOOM,
  CARD_H,
  CARD_W,
  FRAME_PAD_TOP,
  FRAME_PAD_X,
  type PinnedSpot,
  type Point,
  type Rect,
  type SnapGuide,
  type SpatialDirection,
  applyCanvasPinchCamera,
  applyCanvasWheelCamera,
  buildJumpHintMap,
  computeCanvasLayout,
  computeEdgePath,
  computeSmartSnap,
  findSpatialNeighbor,
  getLinkedNeighbors,
  loadCanvasState,
  pickPriorityFrame,
  pointInRect,
  rectsIntersect,
  resolveNonOverlappingRelPosition,
  saveCanvasState,
} from "./canvasLayout";
import {
  CanvasCardInlineApproval,
  CanvasGitDiffPopover,
  CanvasMachinesPopover,
  CanvasMinimap,
  CanvasShelfChipPreview,
  CanvasUsagePopover,
} from "./CanvasOverlays";
import { CanvasBottomSheet, CanvasMobileOutlineView } from "./CanvasMobileUI";
import {
  CanvasCardContextBadge,
  CanvasPinnedPanelCard,
  CanvasRichNoteCard,
  CanvasTerminalPanel,
  CanvasWebPreviewCard,
} from "./CanvasPanels";
import { CompactSubscriptionQuotas, useSubscriptionQuotas } from "./SubscriptionQuotas";
import { GROUP_COLOR_SWATCHES, GROUP_ICON_OPTIONS, GroupIcon } from "./GroupIconBadge";
import {
  buildHierarchicalGroupOptions,
  expandGroupFilterIds,
  formatTimeFilterChip,
  getLabelBadgeStyle,
  matchesStatusFilter,
  matchesTimeWindow,
} from "./filterUtils";
import { MultiSelectDropdown } from "./MultiSelectDropdown";
import type { CustomThreadItem, CustomThreadStatus, TimeWindowFilter } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const TIME_PRESETS: Array<{ value: Exclude<TimeWindowFilter, "custom">; label: string }> = [
  { value: "all", label: "Any" },
  { value: "1h", label: "1h" },
  { value: "6h", label: "6h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
];

function formatRelativeShort(ms: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

function parseLiveThreadKey(pathname: string): string | null {
  const parts = pathname.split("/").filter(Boolean);
  if (
    parts.length === 2 &&
    parts[0] &&
    parts[1] &&
    parts[0] !== "draft" &&
    parts[0] !== "settings" &&
    parts[0] !== "projects"
  ) {
    return `${parts[0]}:${parts[1]}`;
  }
  return null;
}

interface QuickViewSession {
  mode: "thread" | "draft";
  threadKey?: string;
  draftId?: DraftId;
  title: string;
  subtitle: string;
  groupId: string | null;
  sourceThreadKey?: string | null;
  sourceThreadTitle?: string | null;
  attachedContext?: boolean;
  spawnPoint?: Point | null;
}

interface ContextMenuState {
  clientX: number;
  clientY: number;
  worldPoint: Point;
  kind: "canvas" | "card" | "frame";
  threadKey?: string;
  frameId?: string;
}

interface PlusMenuState {
  threadKey: string;
  clientX: number;
  clientY: number;
}

export function CustomCanvasView({ children }: { children: ReactNode }) {
  const router = useRouter();
  const location = useLocation();
  const m = useMessages();
  const handleNewThread = useNewThreadHandler();
  const realProjects = useProjects();
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);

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

  const groups = useCustomWorkspaceStore((s) => s.groups);
  const labels = useCustomWorkspaceStore((s) => s.labels);
  const threadLabels = useCustomWorkspaceStore((s) => s.threadLabels);
  const parentByThreadKey = useCustomWorkspaceStore((s) => s.parentByThreadKey);
  const threadLinks = useCustomWorkspaceStore((s) => s.threadLinks);
  const addThreadLink = useCustomWorkspaceStore((s) => s.addThreadLink);
  const removeThreadLink = useCustomWorkspaceStore((s) => s.removeThreadLink);
  const createGroup = useCustomWorkspaceStore((s) => s.createGroup);
  const updateGroupAppearance = useCustomWorkspaceStore((s) => s.updateGroupAppearance);
  const assignThreadToGroup = useCustomWorkspaceStore((s) => s.assignThreadToGroup);
  const assignThreadsToGroup = useCustomWorkspaceStore((s) => s.assignThreadsToGroup);
  const toggleThreadLabel = useCustomWorkspaceStore((s) => s.toggleThreadLabel);
  const togglePinOverride = useCustomWorkspaceStore((s) => s.togglePinOverride);
  const cycleDemoThreadStatus = useCustomWorkspaceStore((s) => s.cycleDemoThreadStatus);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openCouncilLaunchModal = useCustomWorkspaceStore((s) => s.openCouncilLaunchModal);
  const openSwarmLaunchModal = useCustomWorkspaceStore((s) => s.openSwarmLaunchModal);
  const setReturnToCanvasAvailable = useCustomWorkspaceStore((s) => s.setReturnToCanvasAvailable);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);

  // Full sidebar filter parity state
  const sidebarFilters = useCustomWorkspaceStore((s) => s.filters);
  const canvasFilters = useCustomWorkspaceStore((s) => s.canvasFilters);
  const canvasSavedLenses = useCustomWorkspaceStore((s) => s.canvasSavedLenses);
  const canvasSyncSidebarFilters = useCustomWorkspaceStore((s) => s.canvasSyncSidebarFilters);
  const setCanvasFilter = useCustomWorkspaceStore((s) => s.setCanvasFilter);
  const toggleCanvasArrayFilter = useCustomWorkspaceStore((s) => s.toggleCanvasArrayFilter);
  const toggleCanvasStatusFilter = useCustomWorkspaceStore((s) => s.toggleCanvasStatusFilter);
  const setCanvasCustomHours = useCustomWorkspaceStore((s) => s.setCanvasCustomHours);
  const resetCanvasFilters = useCustomWorkspaceStore((s) => s.resetCanvasFilters);
  const saveCurrentAsCanvasLens = useCustomWorkspaceStore((s) => s.saveCurrentAsCanvasLens);
  const applyCanvasLens = useCustomWorkspaceStore((s) => s.applyCanvasLens);
  const deleteCanvasLens = useCustomWorkspaceStore((s) => s.deleteCanvasLens);
  const setCanvasSyncSidebarFilters = useCustomWorkspaceStore((s) => s.setCanvasSyncSidebarFilters);

  const { environments, allThreads, groupOfThread, effectiveLabelsOfThread } =
    useCustomThreadsData();
  const {
    providers: quotaProviders,
    bottleneck: quotaBottleneck,
    showUsed: quotaShowUsed,
    refreshing: quotasRefreshing,
    refreshNow: refreshQuotasNow,
  } = useSubscriptionQuotas({ autoRefreshWhenStale: true });

  const subscriptionsIslandSubtitle = quotaBottleneck
    ? `${Math.round(usageLimitDisplayPercent(quotaBottleneck.tightestRemaining, quotaShowUsed))}% ${quotaShowUsed ? "used" : "left"}`
    : "Quotas";
  const subscriptionsIslandColor =
    quotaBottleneck?.severity === "locked"
      ? "#f43f5e"
      : quotaBottleneck?.severity === "low" || quotaBottleneck?.severity === "overPace"
        ? "#f59e0b"
        : "#8b5cf6";

  const [persisted, setPersisted] = useState<CanvasPersistedState>(() => loadCanvasState());
  const isMobile = useMediaQuery("max-md");
  const isCoarsePointer = useMediaQuery({ pointer: "coarse" });
  const isTouchUi = isMobile || isCoarsePointer;
  const [mobileView, setMobileView] = useState<"map" | "list">("map");
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<
    null | "create" | "more" | "districts" | "shelf"
  >(null);
  const [mobileTouchDragMode, setMobileTouchDragMode] = useState(false);
  const [activeMobileFrameId, setActiveMobileFrameId] = useState<string | null>(null);
  const [foldedQuietFrameIds, setFoldedQuietFrameIds] = useState<Record<string, boolean>>({});
  const pendingRefocusFrameIdRef = useRef<string | null>(null);
  const cameraAnimRafRef = useRef<number | null>(null);
  const pagerTouchStartXRef = useRef<number | null>(null);
  const [liveOnly, setLiveOnly] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [newLensName, setNewLensName] = useState("");
  const [machinesOpen, setMachinesOpen] = useState(false);
  const [newThreadMenuOpen, setNewThreadMenuOpen] = useState(false);
  const [newThreadFilter, setNewThreadFilter] = useState("");
  const [newThreadGroupId, setNewThreadGroupId] = useState<string>("");
  const [shelfCollapsed, setShelfCollapsed] = useState(false);
  const [kbdHelpOpen, setKbdHelpOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [renameModal, setRenameModal] = useState<{
    threadKey: string;
    environmentId: string;
    threadId: string;
    isDemo: boolean;
    value: string;
  } | null>(null);

  // Spatial multi-select, marquee lasso, cross-frame drag-and-drop, and Assemble Group modal
  const [pointerTool, setPointerTool] = useState<"pan" | "select">("pan");
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [marqueeWorldRect, setMarqueeWorldRect] = useState<Rect | null>(null);
  const [draggingThreadKeys, setDraggingThreadKeys] = useState<string[]>([]);
  const [hoverDropFrameId, setHoverDropFrameId] = useState<string | null>(null);
  const [hoverNewGroupDrop, setHoverNewGroupDrop] = useState(false);
  const [moveSelectionDropdownOpen, setMoveSelectionDropdownOpen] = useState(false);
  const [groupModal, setGroupModal] = useState<{
    mode: "create" | "edit";
    editGroupId?: string;
    threadKeys: string[];
    name: string;
    color: string;
    icon: string;
    parentGroupId: string;
  } | null>(null);
  const [sessionEmptyGroupIds, setSessionEmptyGroupIds] = useState<string[]>([]);
  const newGroupDropRef = useRef<HTMLDivElement | null>(null);
  const selectedSet = useMemo(() => new Set(selectedKeys), [selectedKeys]);

  const flash = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((cur) => (cur === msg ? null : cur));
    }, 2200);
  }, []);

  // Camera transform: screen = world * zoom + pan
  const [camera, setCamera] = useState<{ x: number; y: number; zoom: number }>({
    x: 24,
    y: 24,
    zoom: 1,
  });
  const hasAutoFittedRef = useRef(false);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Focus, keyboard jump hints, connect mode, menus, Quick View
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const [hintMode, setHintMode] = useState(false);
  const [connectFromKey, setConnectFromKey] = useState<string | null>(null);
  const [connectLabel, setConnectLabel] = useState("");
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [plusMenu, setPlusMenu] = useState<PlusMenuState | null>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [ctxProjectFilter, setCtxProjectFilter] = useState("");
  const [quickView, setQuickView] = useState<QuickViewSession | null>(null);
  const [usageOpen, setUsageOpen] = useState(false);
  const [arrangeOpen, setArrangeOpen] = useState(false);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const spaceHeldRef = useRef(false);
  const [minimapOverride, setMinimapOverride] = useState<boolean | null>(null);
  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 1200, h: 760 });
  const [gitDiffState, setGitDiffState] = useState<{
    threadKey: string;
    anchor: Point;
    pinned: boolean;
  } | null>(null);
  const [hoveredShelfChip, setHoveredShelfChip] = useState<{
    threadKey: string;
    anchorX: number;
  } | null>(null);
  const [activePreviewDragId, setActivePreviewDragId] = useState<string | null>(null);
  const [liveDragPositions, setLiveDragPositions] = useState<Record<string, Point>>({});
  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [ctxTerminalEnvId, setCtxTerminalEnvId] = useState<string | null>(null);
  const liveDragPositionsRef = useRef<Record<string, Point>>({});
  const shelfHoverTimerRef = useRef<number | null>(null);
  const shelfLeaveTimerRef = useRef<number | null>(null);

  const activePreviewSessions = useActivePreviewSessions();

  const activeFilters = canvasSyncSidebarFilters ? sidebarFilters : canvasFilters;

  // Persist canvas layout state
  useEffect(() => {
    saveCanvasState(persisted);
  }, [persisted]);

  const updatePersisted = useCallback(
    (updater: (prev: CanvasPersistedState) => CanvasPersistedState) => {
      setPersisted((prev) => updater(prev));
    },
    [],
  );

  const hierarchicalGroupOptions = useMemo(() => buildHierarchicalGroupOptions(groups), [groups]);

  // Active projects grouped by environment for launching real threads & canvas terminals
  const projectsByEnv = useMemo(() => {
    const envLabelMap = new Map(environments.map((e) => [e.id, e]));
    const map = new Map<
      string,
      {
        environmentId: string;
        label: string;
        connected: boolean;
        projects: Array<{ id: string; title: string; workspaceRoot?: string }>;
      }
    >();
    for (const env of environments) {
      if (env.isDemo) continue;
      map.set(env.id, {
        environmentId: env.id,
        label: env.label,
        connected: env.connected,
        projects: [],
      });
    }
    for (const p of realProjects) {
      if (p.archivedAt != null) continue;
      const eid = String(p.environmentId);
      let bucket = map.get(eid);
      if (!bucket) {
        const meta = envLabelMap.get(eid);
        bucket = {
          environmentId: eid,
          label: meta?.label ?? eid,
          connected: meta?.connected ?? true,
          projects: [],
        };
        map.set(eid, bucket);
      }
      bucket.projects.push({
        id: String(p.id),
        title: p.title,
        ...(p.workspaceRoot ? { workspaceRoot: p.workspaceRoot } : {}),
      });
    }
    return [...map.values()].filter((b) => b.projects.length > 0);
  }, [environments, realProjects]);

  const projectFilterOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of allThreads) {
      if (!seen.has(t.projectId)) {
        seen.set(t.projectId, t.projectName);
      }
    }
    return [...seen.entries()]
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allThreads]);

  const defaultProjectTarget = useMemo(() => {
    const firstEnvFilter = activeFilters.environmentIds[0];
    const preferredEnv = firstEnvFilter
      ? projectsByEnv.find((e) => e.environmentId === firstEnvFilter)
      : projectsByEnv[0];
    const bucket = preferredEnv ?? projectsByEnv[0];
    const proj = bucket?.projects[0];
    if (!bucket || !proj) return null;
    return {
      environmentId: bucket.environmentId,
      projectId: proj.id,
      environmentLabel: bucket.label,
      projectName: proj.title,
    };
  }, [projectsByEnv, activeFilters.environmentIds]);

  const threadByKey = useMemo(
    () => new Map(allThreads.map((t) => [t.key, t])),
    [allThreads],
  );

  const activePinnedSpots = persisted.pinnedSpots[persisted.mode];

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (activeFilters.environmentIds.length > 0) count++;
    if (activeFilters.projectIds.length > 0) count++;
    if (activeFilters.groupIds.length > 0) count++;
    if (activeFilters.labelIds.length > 0) count++;
    if (activeFilters.statuses.length > 0) count++;
    if (activeFilters.timeWindow !== "all") count++;
    if (activeFilters.query.trim()) count++;
    return count;
  }, [activeFilters]);

  // Compute visible threads with FULL sidebar filter parity (retaining linked parents/spokes!)
  const { visibleThreads, shelfThreads } = useMemo(() => {
    const now = Date.now();
    const q = activeFilters.query.trim().toLowerCase();
    const includeArchived = activeFilters.statuses.includes("archived");
    const expandedGroupIds = expandGroupFilterIds(activeFilters.groupIds, groups);
    const groupNameById = new Map(groups.map((g) => [g.id, g.name.toLowerCase()]));

    const basePool = allThreads.filter((t) => includeArchived || t.status !== "archived");

    const matchesAllFilters = (t: CustomThreadItem): boolean => {
      if (activePinnedSpots[t.key] && !q) return true;
      if (
        activeFilters.environmentIds.length > 0 &&
        !activeFilters.environmentIds.includes(t.environmentId)
      ) {
        return false;
      }
      if (activeFilters.projectIds.length > 0 && !activeFilters.projectIds.includes(t.projectId)) {
        return false;
      }
      if (activeFilters.groupIds.length > 0) {
        const gid = groupOfThread.get(t.key);
        const matchUngrouped = !gid && expandedGroupIds.has("ungrouped");
        const matchGroup = Boolean(gid && expandedGroupIds.has(gid));
        if (!matchUngrouped && !matchGroup) return false;
      }
      if (activeFilters.labelIds.length > 0) {
        const tLabels = effectiveLabelsOfThread.get(t.key) ?? [];
        if (!activeFilters.labelIds.some((lid) => tLabels.includes(lid))) return false;
      }
      if (!matchesStatusFilter(t.status, activeFilters.statuses)) {
        return false;
      }
      if (liveOnly) {
        if (!(t.status === "working" || t.hasPendingApproval || t.pinned || activePinnedSpots[t.key])) {
          return false;
        }
      } else if (
        !matchesTimeWindow(
          t.updatedAtMs,
          activeFilters.timeWindow,
          activeFilters.customHours,
          activeFilters.timeDirection,
          now,
          t.status === "working",
        )
      ) {
        return false;
      }
      if (q) {
        const gid = groupOfThread.get(t.key);
        const gName = gid ? groupNameById.get(gid) ?? "" : "";
        const hit =
          t.title.toLowerCase().includes(q) ||
          t.projectName.toLowerCase().includes(q) ||
          t.environmentLabel.toLowerCase().includes(q) ||
          (t.branch?.toLowerCase().includes(q) ?? false) ||
          gName.includes(q);
        if (!hit) return false;
      }
      return true;
    };

    const pinnedShelfSet = new Set(persisted.pinnedShelfKeys);
    const attachedOwnerSet = new Set<string>([
      ...persisted.notes.map((n) => n.ownerKey).filter((k): k is string => Boolean(k)),
      ...persisted.previews.map((p) => p.ownerKey).filter((k): k is string => Boolean(k)),
      ...persisted.terminals.map((t) => t.ownerKey).filter((k): k is string => Boolean(k)),
      ...persisted.pinnedPanels.map((p) => p.ownerKey),
    ]);

    const seedSet = new Set<string>();
    for (const t of basePool) {
      if (matchesAllFilters(t) || pinnedShelfSet.has(t.key) || attachedOwnerSet.has(t.key)) {
        seedSet.add(t.key);
      }
    }

    // Pull in directly linked hubs/parents so conceptual & delegation edges stay connected
    const expanded = new Set<string>(seedSet);
    const poolMap = new Map(basePool.map((t) => [t.key, t]));
    for (const key of seedSet) {
      const t = poolMap.get(key);
      if (!t) continue;
      if (t.nativeParentKey && poolMap.has(t.nativeParentKey)) expanded.add(t.nativeParentKey);
      const mp = parentByThreadKey[key];
      if (mp && poolMap.has(mp)) expanded.add(mp);
    }
    for (const link of threadLinks) {
      if (seedSet.has(link.fromKey) && poolMap.has(link.toKey)) expanded.add(link.toKey);
      if (seedSet.has(link.toKey) && poolMap.has(link.fromKey)) expanded.add(link.fromKey);
    }

    const visible = basePool.filter((t) => expanded.has(t.key));
    const shelf = basePool.filter(
      (t) =>
        !expanded.has(t.key) &&
        t.status !== "settled" &&
        t.status !== "archived" &&
        (activeFilters.environmentIds.length === 0 ||
          activeFilters.environmentIds.includes(t.environmentId)),
    );
    return { visibleThreads: visible, shelfThreads: shelf };
  }, [
    allThreads,
    activeFilters,
    liveOnly,
    activePinnedSpots,
    groupOfThread,
    effectiveLabelsOfThread,
    groups,
    parentByThreadKey,
    threadLinks,
    persisted.pinnedShelfKeys,
    persisted.notes,
    persisted.previews,
    persisted.terminals,
    persisted.pinnedPanels,
  ]);

  const includeEmptyGroupIdSet = useMemo(() => {
    // Only show empty session groups when no narrowing filter (project/env/label/status/query) hides them,
    // or when explicitly chosen in the group filter.
    const narrowed =
      liveOnly ||
      activeFilters.projectIds.length > 0 ||
      activeFilters.environmentIds.length > 0 ||
      activeFilters.labelIds.length > 0 ||
      activeFilters.statuses.length > 0 ||
      activeFilters.query.trim().length > 0;
    if (narrowed) return new Set<string>();
    if (activeFilters.groupIds.length > 0) {
      return new Set(
        sessionEmptyGroupIds.filter((gid) => activeFilters.groupIds.includes(gid)),
      );
    }
    return new Set(sessionEmptyGroupIds);
  }, [
    sessionEmptyGroupIds,
    liveOnly,
    activeFilters.projectIds.length,
    activeFilters.environmentIds.length,
    activeFilters.labelIds.length,
    activeFilters.statuses.length,
    activeFilters.query,
    activeFilters.groupIds,
  ]);

  const activeFramePositions = useMemo(
    () => persisted.framePositions[persisted.mode] ?? {},
    [persisted.framePositions, persisted.mode],
  );
  const activeFrameSizes = useMemo(
    () => persisted.frameSizes[persisted.mode] ?? {},
    [persisted.frameSizes, persisted.mode],
  );
  const attachedFootprints = useMemo(() => {
    const map = new Map<string, Rect[]>();
    const add = (ownerKey: string | undefined, rect: Rect) => {
      if (!ownerKey) return;
      const list = map.get(ownerKey) ?? [];
      list.push(rect);
      map.set(ownerKey, list);
    };
    for (const n of persisted.notes) add(n.ownerKey, { x: n.x, y: n.y, w: n.w, h: n.h });
    for (const p of persisted.previews) add(p.ownerKey, { x: p.x, y: p.y, w: p.w, h: p.h });
    for (const t of persisted.terminals) add(t.ownerKey, { x: t.x, y: t.y, w: t.w, h: t.h });
    for (const p of persisted.pinnedPanels) add(p.ownerKey, { x: p.x, y: p.y, w: p.w, h: p.h });
    return map;
  }, [persisted.notes, persisted.previews, persisted.terminals, persisted.pinnedPanels]);

  const foldedQuietFrameSet = useMemo(() => {
    const set = new Set<string>();
    for (const [fid, folded] of Object.entries(foldedQuietFrameIds)) {
      if (folded) set.add(fid);
    }
    return set;
  }, [foldedQuietFrameIds]);

  const layout = useMemo(
    () =>
      computeCanvasLayout({
        mode: persisted.mode,
        arrangement: persisted.arrangement,
        sortOrder: persisted.sortOrder,
        mapSpread: persisted.mapSpread,
        visibleThreads,
        groups,
        labels,
        effectiveLabelsOfThread,
        environments,
        groupOfThread,
        parentByThreadKey,
        threadLinks,
        pinnedSpots: activePinnedSpots,
        collapsedFrames: persisted.collapsedFrames,
        cardSizes: persisted.cardSizes,
        framePositions: activeFramePositions,
        frameSizes: activeFrameSizes,
        attachedFootprints,
        includeEmptyGroupIds: includeEmptyGroupIdSet,
        mobileCompact: isMobile,
        foldedQuietFrames: foldedQuietFrameSet,
        includeSubscriptionsIsland: persisted.showSubscriptionsIsland,
        subscriptionsSubtitle: subscriptionsIslandSubtitle,
        subscriptionsColor: subscriptionsIslandColor,
      }),
    [
      persisted.mode,
      persisted.arrangement,
      persisted.sortOrder,
      persisted.mapSpread,
      visibleThreads,
      groups,
      labels,
      effectiveLabelsOfThread,
      environments,
      groupOfThread,
      parentByThreadKey,
      threadLinks,
      activePinnedSpots,
      persisted.collapsedFrames,
      persisted.cardSizes,
      activeFramePositions,
      activeFrameSizes,
      attachedFootprints,
      includeEmptyGroupIdSet,
      isMobile,
      foldedQuietFrameSet,
      persisted.showSubscriptionsIsland,
      subscriptionsIslandSubtitle,
      subscriptionsIslandColor,
    ],
  );

  // Subscribe to context % badges for up to 16 active / focused / recent threads (t3-grid parity)
  const contextSubscribedKeys = useMemo(() => {
    const scored = layout.nodes
      .filter((n) => !n.thread.isDemo)
      .sort((a, b) => {
        const score = (k: string, t: CustomThreadItem) =>
          (k === focusedKey ? 1000 : 0) +
          (t.hasPendingApproval ? 500 : 0) +
          (t.status === "working" ? 250 : 0) +
          t.updatedAtMs / 1e12;
        return score(b.thread.key, b.thread) - score(a.thread.key, a.thread);
      });
    return new Set(scored.slice(0, 16).map((n) => n.thread.key));
  }, [layout.nodes, focusedKey]);

  const noteByOwnerKey = useMemo(() => {
    const map = new Map<string, CanvasStickyNote>();
    for (const n of persisted.notes) {
      if (n.ownerKey) map.set(n.ownerKey, n);
    }
    return map;
  }, [persisted.notes]);

  const { keyToHint, hintToKey } = useMemo(() => buildJumpHintMap(layout.nodes), [layout.nodes]);

  const linkedCountByKey = useMemo(() => {
    const counts = new Map<string, number>();
    for (const e of layout.edges) {
      counts.set(e.fromKey, (counts.get(e.fromKey) ?? 0) + 1);
      counts.set(e.toKey, (counts.get(e.toKey) ?? 0) + 1);
    }
    return counts;
  }, [layout.edges]);

  // Keep focusedKey valid when visible threads change
  useEffect(() => {
    if (focusedKey && !layout.nodeByKey.has(focusedKey)) {
      setFocusedKey(layout.nodes[0]?.thread.key ?? null);
    } else if (!focusedKey && layout.nodes.length > 0) {
      setFocusedKey(layout.nodes[0]!.thread.key);
    }
  }, [focusedKey, layout.nodeByKey, layout.nodes]);

  const cancelCameraAnimation = useCallback(() => {
    if (cameraAnimRafRef.current !== null) {
      window.cancelAnimationFrame(cameraAnimRafRef.current);
      cameraAnimRafRef.current = null;
    }
  }, []);

  useEffect(() => () => cancelCameraAnimation(), [cancelCameraAnimation]);

  const animateCameraTo = useCallback(
    (target: { x: number; y: number; zoom: number }, durationMs = 240) => {
      cancelCameraAnimation();
      const start = { ...cameraRef.current };
      const startTime = performance.now();
      const step = (now: number) => {
        const rawT = Math.min(1, (now - startTime) / durationMs);
        const ease = 1 - Math.pow(1 - rawT, 3);
        setCamera({
          x: start.x + (target.x - start.x) * ease,
          y: start.y + (target.y - start.y) * ease,
          zoom: start.zoom + (target.zoom - start.zoom) * ease,
        });
        if (rawT < 1) {
          cameraAnimRafRef.current = window.requestAnimationFrame(step);
        } else {
          cameraAnimRafRef.current = null;
        }
      };
      cameraAnimRafRef.current = window.requestAnimationFrame(step);
    },
    [cancelCameraAnimation],
  );

  const runFitView = useCallback(
    (animated: boolean) => {
      const el = stageRef.current;
      if (!el) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      const pad = isMobile ? 24 : 72;
      const bw = layout.bounds.w + pad * 2;
      const bh = layout.bounds.h + pad * 2;
      const minFitZoom = isMobile ? CANVAS_MOBILE_MIN_ZOOM : 0.35;
      const maxFitZoom = isMobile ? 1.0 : 1.05;
      const zoom = Math.max(minFitZoom, Math.min(maxFitZoom, Math.min(vw / bw, vh / bh)));
      const x = (vw - layout.bounds.w * zoom) / 2 - layout.bounds.x * zoom;
      const y = (vh - layout.bounds.h * zoom) / 2 - layout.bounds.y * zoom;
      if (animated) {
        animateCameraTo({ x, y, zoom }, 240);
      } else {
        cancelCameraAnimation();
        setCamera({ x, y, zoom });
      }
    },
    [layout.bounds, isMobile, animateCameraTo, cancelCameraAnimation],
  );

  const fitView = useCallback(() => runFitView(false), [runFitView]);
  const fitViewAnimated = useCallback(() => runFitView(true), [runFitView]);

  const focusFrame = useCallback(
    (frame: CanvasFrame, opts?: { animated?: boolean }) => {
      const el = stageRef.current;
      if (!el) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      if (vw <= 0 || vh <= 0) return;
      let zoom: number;
      let x: number;
      let y: number;
      if (isMobile) {
        // Fit 1-col (~1.05x), 2-col (~0.64x), or 3-col (~0.44x) adaptive islands cleanly edge-to-edge
        const padX = 14;
        const bottomDockReserve = 72;
        const fitW = vw / (frame.rect.w + padX * 2);
        const fitH = (vh - bottomDockReserve - 16) / (frame.rect.h + 16);
        zoom = Math.max(0.38, Math.min(1.08, Math.min(fitW, Math.max(fitH, 0.44))));
        x = (vw - frame.rect.w * zoom) / 2 - frame.rect.x * zoom;
        const scaledH = frame.rect.h * zoom;
        if (scaledH <= vh - bottomDockReserve - 16) {
          y = (vh - bottomDockReserve - scaledH) / 2 - frame.rect.y * zoom;
        } else {
          y = 14 - frame.rect.y * zoom;
        }
      } else {
        const pad = 64;
        zoom = Math.max(
          0.42,
          Math.min(1.12, Math.min(vw / (frame.rect.w + pad * 2), vh / (frame.rect.h + pad * 2))),
        );
        x = (vw - frame.rect.w * zoom) / 2 - frame.rect.x * zoom;
        y = (vh - frame.rect.h * zoom) / 2 - frame.rect.y * zoom;
      }
      setActiveMobileFrameId(frame.id);
      if (opts?.animated) {
        animateCameraTo({ x, y, zoom }, 240);
      } else {
        cancelCameraAnimation();
        setCamera({ x, y, zoom });
      }
      if (frame.threadKeys[0]) setFocusedKey(frame.threadKeys[0]);
    },
    [isMobile, animateCameraTo, cancelCameraAnimation],
  );

  const toggleFoldQuietFrame = useCallback(
    (frameId: string) => {
      if (isMobile) pendingRefocusFrameIdRef.current = frameId;
      setFoldedQuietFrameIds((prev) => ({
        ...prev,
        [frameId]: !prev[frameId],
      }));
    },
    [isMobile],
  );

  useEffect(() => {
    const targetId = pendingRefocusFrameIdRef.current;
    if (!targetId) return;
    pendingRefocusFrameIdRef.current = null;
    const updated = layout.frames.find((f) => f.id === targetId);
    if (updated) {
      focusFrame(updated, { animated: true });
    }
  }, [layout.frames, focusFrame]);

  const stepMobileIsland = useCallback(
    (delta: -1 | 1) => {
      if (layout.frames.length === 0) return;
      const curIdx = layout.frames.findIndex((f) => f.id === activeMobileFrameId);
      const baseIdx = curIdx >= 0 ? curIdx : 0;
      const nextIdx = (baseIdx + delta + layout.frames.length) % layout.frames.length;
      const target = layout.frames[nextIdx];
      if (!target) return;
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(8);
      }
      focusFrame(target, { animated: true });
    },
    [layout.frames, activeMobileFrameId, focusFrame],
  );

  useEffect(() => {
    if (hasAutoFittedRef.current || layout.nodes.length === 0) return;
    hasAutoFittedRef.current = true;
    const id = requestAnimationFrame(() => {
      if (isMobile && layout.frames.length > 0) {
        const priority = pickPriorityFrame(layout.frames, layout.nodeByKey);
        if (priority) {
          focusFrame(priority, { animated: false });
          return;
        }
      }
      fitView();
    });
    return () => cancelAnimationFrame(id);
  }, [layout.nodes.length, layout.frames, layout.nodeByKey, isMobile, focusFrame, fitView]);

  const centerOnNode = useCallback(
    (key: string) => {
      const node = layout.nodeByKey.get(key);
      const el = stageRef.current;
      if (!node || !el) return;
      const vw = el.clientWidth;
      const vh = el.clientHeight;
      cancelCameraAnimation();
      setCamera((prev) => ({
        ...prev,
        x: vw / 2 - (node.rect.x + node.rect.w / 2) * prev.zoom,
        y: vh / 2 - (node.rect.y + node.rect.h / 2) * prev.zoom,
      }));
    },
    [layout.nodeByKey, cancelCameraAnimation],
  );

  const toggleSubscriptionsIsland = useCallback(() => {
    setContextMenu(null);
    const nextShown = !persisted.showSubscriptionsIsland;
    updatePersisted((prev) => ({
      ...prev,
      showSubscriptionsIsland: nextShown,
      quotasTile: { ...prev.quotasTile, pinned: false },
    }));
    flash(
      nextShown
        ? "Showing Subscriptions island on canvas"
        : "Hidden Subscriptions island (re-enable in Usage)",
    );
  }, [flash, persisted.showSubscriptionsIsland, updatePersisted]);

  // Draft -> Live Thread Promotion tracker while Quick View is open!
  useEffect(() => {
    if (!quickView || quickView.mode !== "draft") return;
    const liveKey = parseLiveThreadKey(location.pathname);
    if (!liveKey) return;

    if (quickView.groupId) {
      assignThreadToGroup(liveKey, quickView.groupId);
    }
    if (quickView.sourceThreadKey && quickView.sourceThreadKey !== liveKey) {
      addThreadLink(
        quickView.sourceThreadKey,
        liveKey,
        "branch",
        quickView.attachedContext ? "w/ context" : "branched",
      );
    }
    if (quickView.spawnPoint) {
      const pt = quickView.spawnPoint;
      updatePersisted((prev) => ({
        ...prev,
        pinnedSpots: {
          ...prev.pinnedSpots,
          [prev.mode]: {
            ...prev.pinnedSpots[prev.mode],
            [liveKey]: pt,
          },
        },
      }));
    }

    const promoted = threadByKey.get(liveKey);
    setFocusedKey(liveKey);
    setQuickView({
      mode: "thread",
      threadKey: liveKey,
      title: promoted?.title ?? "New thread",
      subtitle: quickView.subtitle,
      groupId: quickView.groupId,
      sourceThreadKey: quickView.sourceThreadKey ?? null,
      sourceThreadTitle: quickView.sourceThreadTitle ?? null,
    });
  }, [
    location.pathname,
    quickView,
    assignThreadToGroup,
    addThreadLink,
    updatePersisted,
    threadByKey,
  ]);

  const openThreadInQuickView = useCallback(
    (thread: CustomThreadItem) => {
      setFocusedKey(thread.key);
      setPlusMenu(null);
      setContextMenu(null);
      if (thread.isDemo) {
        setSelectedDemoThreadKey(thread.key);
        closeSurface();
        return;
      }
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: thread.environmentId, threadId: thread.id },
      });
      setQuickView({
        mode: "thread",
        threadKey: thread.key,
        title: thread.title,
        subtitle: `${thread.environmentLabel} · ${thread.projectName}`,
        groupId: groupOfThread.get(thread.key) ?? null,
      });
    },
    [router, groupOfThread, setSelectedDemoThreadKey, closeSurface],
  );

  const openThreadFull = useCallback(
    (thread: CustomThreadItem, asTab = false) => {
      if (asTab) openTab(thread.key);
      setQuickView(null);
      setReturnToCanvasAvailable(true);
      closeSurface();
      if (thread.isDemo) {
        setSelectedDemoThreadKey(thread.key);
      } else {
        void router.navigate({
          to: "/$environmentId/$threadId",
          params: { environmentId: thread.environmentId, threadId: thread.id },
        });
      }
    },
    [openTab, setReturnToCanvasAvailable, closeSurface, setSelectedDemoThreadKey, router],
  );

  const launchDraftInQuickView = useCallback(
    async (opts: {
      environmentId: string;
      projectId: string;
      environmentLabel: string;
      projectName: string;
      groupId?: string | null;
      sourceThread?: CustomThreadItem | null;
      attachSourceContext?: boolean;
      spawnPoint?: Point | null;
    }) => {
      setPlusMenu(null);
      setContextMenu(null);
      setNewThreadMenuOpen(false);
      const ref = scopeProjectRef(
        opts.environmentId as EnvironmentId,
        opts.projectId as ProjectId,
      );
      const opened = await handleNewThread(ref);
      if (!opened) return;
      if (opts.attachSourceContext && opts.sourceThread && !opts.sourceThread.isDemo) {
        const record = threadContextRecord(
          scopeThreadRef(
            opts.sourceThread.environmentId as EnvironmentId,
            opts.sourceThread.id as ThreadId,
          ),
          opts.sourceThread.title,
        );
        useComposerDraftStore
          .getState()
          .addThreadContexts(opened.draftId, [record], { insertAtCaret: false });
      }
      setQuickView({
        mode: "draft",
        draftId: opened.draftId,
        title: opts.sourceThread ? `Branch from "${opts.sourceThread.title}"` : "New thread",
        subtitle: `${opts.environmentLabel} · ${opts.projectName}`,
        groupId: opts.groupId ?? null,
        sourceThreadKey: opts.sourceThread?.key ?? null,
        sourceThreadTitle: opts.sourceThread?.title ?? null,
        attachedContext: Boolean(opts.attachSourceContext && opts.sourceThread),
        spawnPoint: opts.spawnPoint ?? null,
      });
    },
    [handleNewThread],
  );

  const branchFromThread = useCallback(
    (source: CustomThreadItem, attachContext: boolean) => {
      const sourceNode = layout.nodeByKey.get(source.key);
      const spawnPoint: Point | null = sourceNode
        ? {
            x: sourceNode.rect.x + CARD_W + 72,
            y: sourceNode.rect.y + 18,
          }
        : null;
      void launchDraftInQuickView({
        environmentId: source.environmentId,
        projectId: source.projectId,
        environmentLabel: source.environmentLabel,
        projectName: source.projectName,
        groupId: groupOfThread.get(source.key) ?? null,
        sourceThread: source,
        attachSourceContext: attachContext,
        spawnPoint,
      });
    },
    [layout.nodeByKey, launchDraftInQuickView, groupOfThread],
  );

  const completeConnection = useCallback(
    (targetKey: string) => {
      if (!connectFromKey || connectFromKey === targetKey) {
        setConnectFromKey(null);
        setConnectLabel("");
        return;
      }
      addThreadLink(connectFromKey, targetKey, "related", connectLabel || undefined);
      setConnectFromKey(null);
      setConnectLabel("");
      setHintMode(false);
      setFocusedKey(targetKey);
    },
    [connectFromKey, connectLabel, addThreadLink],
  );

  const addStickyNote = useCallback(
    (worldPt?: Point) => {
      const el = stageRef.current;
      const pt =
        worldPt ??
        (el
          ? {
              x: (el.clientWidth / 2 - camera.x) / camera.zoom - 130,
              y: (el.clientHeight / 2 - camera.y) / camera.zoom - 90,
            }
          : { x: 120, y: 120 });
      const note: CanvasStickyNote = {
        id: `note-${Date.now().toString(36)}`,
        x: pt.x,
        y: pt.y,
        w: 260,
        h: 180,
        title: "Note",
        text: "",
      };
      updatePersisted((prev) => ({ ...prev, notes: [...prev.notes, note] }));
      setContextMenu(null);
    },
    [camera, updatePersisted],
  );

  const addWebPreview = useCallback(
    (worldPt?: Point) => {
      const el = stageRef.current;
      const pt =
        worldPt ??
        (el
          ? {
              x: (el.clientWidth / 2 - camera.x) / camera.zoom - 220,
              y: (el.clientHeight / 2 - camera.y) / camera.zoom - 150,
            }
          : { x: 160, y: 160 });
      const preview: CanvasWebPreview = {
        id: `prev-${Date.now().toString(36)}`,
        x: pt.x,
        y: pt.y,
        w: 440,
        h: 320,
        url: "http://localhost:5173",
      };
      updatePersisted((prev) => ({ ...prev, previews: [...prev.previews, preview] }));
      setContextMenu(null);
    },
    [camera, updatePersisted],
  );

  const openTerminalOnCanvas = useCallback(
    (opts: {
      environmentId: string;
      cwd: string;
      label: string;
      worldPt?: Point;
      ownerKey?: string;
    }) => {
      const el = stageRef.current;
      const fallbackPt: Point = el
        ? {
            x: (el.clientWidth / 2 - camera.x) / camera.zoom - 280,
            y: (el.clientHeight / 2 - camera.y) / camera.zoom - 180,
          }
        : { x: 160, y: 160 };
      const x = opts.ownerKey ? CARD_W + 34 : (opts.worldPt?.x ?? fallbackPt.x);
      const y = opts.ownerKey ? -8 : (opts.worldPt?.y ?? fallbackPt.y);
      const id = `term-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      const tile: CanvasTerminalTile = {
        id,
        environmentId: opts.environmentId,
        cwd: opts.cwd,
        label: opts.label,
        threadId: `fleet-shell-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
        terminalId: "fleet",
        ...(opts.ownerKey ? { ownerKey: opts.ownerKey } : {}),
        x,
        y,
        w: 560,
        h: 340,
      };
      updatePersisted((prev) => ({ ...prev, terminals: [...prev.terminals, tile] }));
      setContextMenu(null);
      setPlusMenu(null);
      setCtxTerminalEnvId(null);
      flash(`Opened terminal · ${opts.label}`);
    },
    [camera, flash, updatePersisted],
  );

  const toggleAttachedNote = useCallback(
    (thread: CustomThreadItem) => {
      setContextMenu(null);
      setPlusMenu(null);
      const existing = persisted.notes.find((n) => n.ownerKey === thread.key);
      if (existing) {
        updatePersisted((prev) => ({
          ...prev,
          notes: prev.notes.filter((n) => n.id !== existing.id),
        }));
        flash("Removed thread note");
        return;
      }
      const note: CanvasStickyNote = {
        id: `note-${Date.now().toString(36)}`,
        ownerKey: thread.key,
        x: CARD_W + 30,
        y: 0,
        w: 280,
        h: 220,
        title: thread.title,
        text: "",
        tasks: [],
        photos: [],
      };
      updatePersisted((prev) => ({ ...prev, notes: [...prev.notes, note] }));
      flash(`Attached note to "${thread.title}"`);
    },
    [flash, persisted.notes, updatePersisted],
  );

  const toggleThreadWebPreview = useCallback(
    (thread: CustomThreadItem) => {
      setContextMenu(null);
      setPlusMenu(null);
      const existing = persisted.previews.find((p) => p.ownerKey === thread.key);
      if (existing) {
        updatePersisted((prev) => ({
          ...prev,
          previews: prev.previews.filter((p) => p.id !== existing.id),
        }));
        return;
      }
      const remembered = persisted.threadPreviewUrls[thread.key] ?? "http://localhost:5173";
      const preview: CanvasWebPreview = {
        id: `prev-${Date.now().toString(36)}`,
        ownerKey: thread.key,
        x: CARD_W + 34,
        y: 0,
        w: 480,
        h: 350,
        url: remembered,
      };
      updatePersisted((prev) => ({ ...prev, previews: [...prev.previews, preview] }));
    },
    [persisted.previews, persisted.threadPreviewUrls, updatePersisted],
  );

  const togglePinnedPanel = useCallback(
    (thread: CustomThreadItem, kind: CanvasPinnedPanelKind) => {
      setContextMenu(null);
      setPlusMenu(null);
      const existing = persisted.pinnedPanels.find(
        (p) => p.ownerKey === thread.key && p.kind === kind,
      );
      if (existing) {
        updatePersisted((prev) => ({
          ...prev,
          pinnedPanels: prev.pinnedPanels.filter((p) => p.id !== existing.id),
        }));
        return;
      }
      const defaults: Record<CanvasPinnedPanelKind, { w: number; h: number }> = {
        session: { w: 460, h: 320 },
        git: { w: 360, h: 300 },
        browser: { w: 520, h: 380 },
        device: { w: 340, h: 480 },
      };
      const sz = defaults[kind];
      const offsetIdx = persisted.pinnedPanels.filter((p) => p.ownerKey === thread.key).length;
      const panel: CanvasPinnedPanel = {
        id: `pnl-${kind}-${Date.now().toString(36)}`,
        kind,
        ownerKey: thread.key,
        x: CARD_W + 32 + offsetIdx * 24,
        y: offsetIdx * 22,
        w: sz.w,
        h: sz.h,
      };
      updatePersisted((prev) => ({ ...prev, pinnedPanels: [...prev.pinnedPanels, panel] }));
    },
    [persisted.pinnedPanels, updatePersisted],
  );

  const pinShelfThreadToCanvas = useCallback(
    (threadKey: string, worldPt?: Point) => {
      updatePersisted((prev) => ({
        ...prev,
        pinnedShelfKeys: prev.pinnedShelfKeys.includes(threadKey)
          ? prev.pinnedShelfKeys
          : [...prev.pinnedShelfKeys, threadKey],
        ...(worldPt
          ? {
              pinnedSpots: {
                ...prev.pinnedSpots,
                [prev.mode]: {
                  ...prev.pinnedSpots[prev.mode],
                  [threadKey]: worldPt,
                },
              },
            }
          : {}),
      }));
      setFocusedKey(threadKey);
      flash("Pinned thread onto canvas");
    },
    [flash, updatePersisted],
  );

  const pinThreadToSpot = useCallback(
    (threadKey: string, pt: PinnedSpot) => {
      updatePersisted((prev) => ({
        ...prev,
        pinnedSpots: {
          ...prev.pinnedSpots,
          [prev.mode]: {
            ...prev.pinnedSpots[prev.mode],
            [threadKey]: pt,
          },
        },
      }));
    },
    [updatePersisted],
  );

  const pinThreadsToSpots = useCallback(
    (updates: Record<string, PinnedSpot>) => {
      updatePersisted((prev) => ({
        ...prev,
        pinnedSpots: {
          ...prev.pinnedSpots,
          [prev.mode]: {
            ...prev.pinnedSpots[prev.mode],
            ...updates,
          },
        },
      }));
    },
    [updatePersisted],
  );

  const unpinThreadSpots = useCallback(
    (threadKeys: readonly string[]) => {
      updatePersisted((prev) => {
        const nextModeSpots = { ...prev.pinnedSpots[prev.mode] };
        for (const k of threadKeys) delete nextModeSpots[k];
        return {
          ...prev,
          pinnedSpots: {
            ...prev.pinnedSpots,
            [prev.mode]: nextModeSpots,
          },
        };
      });
    },
    [updatePersisted],
  );

  const unpinThreadSpot = useCallback(
    (threadKey: string) => unpinThreadSpots([threadKey]),
    [unpinThreadSpots],
  );

  // Measure stage dimensions for Minimap viewport indicator
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const sync = () => {
      setStageSize({ w: el.clientWidth || 1200, h: el.clientHeight || 760 });
    };
    sync();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(sync);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Cleanup shelf hover timers on unmount
  useEffect(() => {
    return () => {
      if (shelfHoverTimerRef.current !== null) window.clearTimeout(shelfHoverTimerRef.current);
      if (shelfLeaveTimerRef.current !== null) window.clearTimeout(shelfLeaveTimerRef.current);
    };
  }, []);

  // Figma-style Hold Space + Drag to pan from anywhere (even while in Select tool)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code !== "Space" || e.metaKey || e.ctrlKey || e.altKey) return;
      if (quickView || renameModal || groupModal || isCommandPaletteOpen()) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);
      if (isTyping) return;
      e.preventDefault();
      if (!spaceHeldRef.current) {
        spaceHeldRef.current = true;
        setSpaceHeld(true);
      }
    };
    const releaseSpace = () => {
      if (spaceHeldRef.current) {
        spaceHeldRef.current = false;
        setSpaceHeld(false);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === "Space") releaseSpace();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", releaseSpace);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", releaseSpace);
    };
  }, [quickView, renameModal, groupModal]);

  const panToWorldPoint = useCallback(
    (worldPt: Point) => {
      const el = stageRef.current;
      if (!el) return;
      setCamera((prev) => ({
        ...prev,
        x: el.clientWidth / 2 - worldPt.x * prev.zoom,
        y: el.clientHeight / 2 - worldPt.y * prev.zoom,
      }));
    },
    [],
  );

  const scheduleShelfHover = useCallback((threadKey: string, anchorX: number) => {
    if (shelfLeaveTimerRef.current !== null) {
      window.clearTimeout(shelfLeaveTimerRef.current);
      shelfLeaveTimerRef.current = null;
    }
    if (shelfHoverTimerRef.current !== null) {
      window.clearTimeout(shelfHoverTimerRef.current);
    }
    shelfHoverTimerRef.current = window.setTimeout(() => {
      setHoveredShelfChip({ threadKey, anchorX });
      shelfHoverTimerRef.current = null;
    }, 180);
  }, []);

  const scheduleShelfLeave = useCallback(() => {
    if (shelfHoverTimerRef.current !== null) {
      window.clearTimeout(shelfHoverTimerRef.current);
      shelfHoverTimerRef.current = null;
    }
    if (shelfLeaveTimerRef.current !== null) {
      window.clearTimeout(shelfLeaveTimerRef.current);
    }
    shelfLeaveTimerRef.current = window.setTimeout(() => {
      setHoveredShelfChip(null);
      shelfLeaveTimerRef.current = null;
    }, 150);
  }, []);

  const cancelShelfLeave = useCallback(() => {
    if (shelfLeaveTimerRef.current !== null) {
      window.clearTimeout(shelfLeaveTimerRef.current);
      shelfLeaveTimerRef.current = null;
    }
  }, []);

  const openAssembleGroupModal = useCallback(
    (keys: readonly string[]) => {
      const unique = [...new Set(keys)];
      const nextColor =
        GROUP_COLOR_SWATCHES[groups.length % GROUP_COLOR_SWATCHES.length] ?? "#0284c7";
      setContextMenu(null);
      setPlusMenu(null);
      setMoveSelectionDropdownOpen(false);
      setGroupModal({
        mode: "create",
        threadKeys: unique,
        name: "",
        color: nextColor,
        icon: "layers",
        parentGroupId: "",
      });
    },
    [groups.length],
  );

  const openEditGroupModal = useCallback(
    (groupId: string) => {
      const grp = groups.find((g) => g.id === groupId);
      if (!grp) return;
      setContextMenu(null);
      setGroupModal({
        mode: "edit",
        editGroupId: grp.id,
        threadKeys: grp.memberThreadKeys,
        name: grp.name,
        color: grp.color,
        icon: grp.icon ?? "layers",
        parentGroupId: grp.parentGroupId ?? "",
      });
    },
    [groups],
  );

  const moveThreadsToGroupAndSnap = useCallback(
    (keys: readonly string[], targetGroupId: string | null, label?: string) => {
      const unique = [...new Set(keys)];
      if (unique.length === 0) return;
      assignThreadsToGroup(unique, targetGroupId);
      // Clear loose pins in groups mode so moved cards arrange cleanly inside their target Group frame
      updatePersisted((prev) => {
        const nextGroupSpots = { ...prev.pinnedSpots.groups };
        for (const k of unique) delete nextGroupSpots[k];
        return {
          ...prev,
          pinnedSpots: { ...prev.pinnedSpots, groups: nextGroupSpots },
        };
      });
      setSelectedKeys([]);
      setMoveSelectionDropdownOpen(false);
      setContextMenu(null);
      const targetName =
        label ??
        (targetGroupId
          ? groups.find((g) => g.id === targetGroupId)?.name ?? "Group"
          : "Ungrouped");
      flash(`Moved ${unique.length} ${unique.length === 1 ? "thread" : "threads"} → ${targetName}`);
    },
    [assignThreadsToGroup, updatePersisted, groups, flash],
  );

  const interlinkThreadsHubSpoke = useCallback(
    (keys: readonly string[]) => {
      const unique = [...new Set(keys)];
      if (unique.length < 2) return;
      const hub = unique[0]!;
      for (let i = 1; i < unique.length; i++) {
        addThreadLink(hub, unique[i]!, "related");
      }
      setContextMenu(null);
      flash(`Linked ${unique.length} threads in hub-and-spoke`);
    },
    [addThreadLink, flash],
  );

  const lastNodeDragEndedAtRef = useRef(0);
  const lastTouchPanEndedAtRef = useRef(0);
  const lastLongPressAtRef = useRef(0);
  const touchPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStateRef = useRef<{ midX: number; midY: number; dist: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const longPressOriginRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapEmptyRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const cameraRef = useRef(camera);
  cameraRef.current = camera;

  const clearTouchLongPress = useCallback(() => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
    longPressOriginRef.current = null;
  }, []);

  useEffect(() => () => clearTouchLongPress(), [clearTouchLongPress]);

  // Panning, marquee box selection, multi-card drag-and-drop across frames, & wheel/touch zooming
  const dragRef = useRef<
    | {
        kind: "pan";
        startX: number;
        startY: number;
        origX: number;
        origY: number;
        startTime?: number;
        moved?: boolean;
        isTouch?: boolean;
        startedOnCardOrFrame?: boolean;
        captured?: boolean;
      }
    | {
        kind: "marquee";
        startWorldX: number;
        startWorldY: number;
        additive: boolean;
        baseSelection: string[];
      }
    | {
        kind: "node";
        threadKey: string;
        dragKeys: string[];
        originFrameId: string;
        origPositions: Record<string, Point>;
        wasPinned: Record<string, boolean>;
        startX: number;
        startY: number;
        moved: boolean;
      }
    | {
        kind: "note";
        id: string;
        ownerBaseX: number;
        ownerBaseY: number;
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | { kind: "note-resize"; id: string; startX: number; startY: number; origW: number; origH: number }
    | {
        kind: "preview";
        id: string;
        ownerBaseX: number;
        ownerBaseY: number;
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: "preview-resize";
        id: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: "terminal";
        id: string;
        ownerBaseX: number;
        ownerBaseY: number;
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: "terminal-resize";
        id: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: "panel";
        id: string;
        ownerBaseX: number;
        ownerBaseY: number;
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: "panel-resize";
        id: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: "card-resize";
        threadKey: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: "frame";
        frameId: string;
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: "frame-resize";
        frameId: string;
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | {
        kind: "quotas";
        w: number;
        h: number;
        startX: number;
        startY: number;
        origX: number;
        origY: number;
      }
    | {
        kind: "quotas-resize";
        startX: number;
        startY: number;
        origW: number;
        origH: number;
      }
    | null
  >(null);

  const clientToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const el = stageRef.current;
      if (!el) return { x: 0, y: 0 };
      const rect = el.getBoundingClientRect();
      return {
        x: (clientX - rect.left - camera.x) / camera.zoom,
        y: (clientY - rect.top - camera.y) / camera.zoom,
      };
    },
    [camera],
  );

  const scheduleTouchLongPress = (
    clientX: number,
    clientY: number,
    kind: "canvas" | "card" | "frame",
    extra?: { threadKey?: string; frameId?: string },
  ) => {
    clearTouchLongPress();
    longPressOriginRef.current = { x: clientX, y: clientY };
    longPressTimerRef.current = window.setTimeout(() => {
      longPressTimerRef.current = null;
      longPressOriginRef.current = null;
      if (pinchStateRef.current || touchPointersRef.current.size > 1) return;
      const el = stageRef.current;
      const rect = el?.getBoundingClientRect();
      const cam = cameraRef.current;
      const worldPoint: Point = rect
        ? {
            x: (clientX - rect.left - cam.x) / cam.zoom,
            y: (clientY - rect.top - cam.y) / cam.zoom,
          }
        : { x: 120, y: 120 };
      dragRef.current = null;
      lastLongPressAtRef.current = Date.now();
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
        navigator.vibrate(12);
      }
      setPlusMenu(null);
      setCtxProjectFilter("");
      setCtxTerminalEnvId(null);
      setContextMenu({
        clientX,
        clientY,
        worldPoint,
        kind,
        ...(extra?.threadKey ? { threadKey: extra.threadKey } : {}),
        ...(extra?.frameId ? { frameId: extra.frameId } : {}),
      });
    }, 420);
  };

  const computeTouchPinchMetrics = (el: HTMLDivElement) => {
    const pts = [...touchPointersRef.current.values()];
    if (pts.length < 2) return null;
    const p0 = pts[0]!;
    const p1 = pts[1]!;
    const rect = el.getBoundingClientRect();
    return {
      midX: (p0.x + p1.x) / 2 - rect.left,
      midY: (p0.y + p1.y) / 2 - rect.top,
      dist: Math.hypot(p1.x - p0.x, p1.y - p0.y),
    };
  };

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    cancelCameraAnimation();
    const isTouch = e.pointerType === "touch";
    if (!isTouch && e.button !== 0) return;
    const target = e.target as HTMLElement;
    const forcePan = spaceHeldRef.current;

    if (isTouch) {
      // Never intercept touch events inside interactive form inputs, buttons, terminals, or iframes
      if (target.closest("button, input, textarea, select, a, .xterm, iframe, [data-canvas-scroll]")) {
        return;
      }
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // Two fingers down -> immediate smooth pinch-to-zoom + 2-finger pan from anywhere on stage
      if (touchPointersRef.current.size >= 2) {
        clearTouchLongPress();
        dragRef.current = null;
        liveDragPositionsRef.current = {};
        setLiveDragPositions({});
        setSnapGuides([]);
        setDraggingThreadKeys([]);
        setHoverDropFrameId(null);
        setHoverNewGroupDrop(false);
        setMarqueeWorldRect(null);
        pinchStateRef.current = computeTouchPinchMetrics(e.currentTarget);
        setPlusMenu(null);
        setContextMenu(null);
        setMobileSheet(null);
        return;
      }

      const cardEl = target.closest("[data-canvas-card]") as HTMLElement | null;
      const frameEl = target.closest("[data-canvas-frame]") as HTMLElement | null;
      const onInteractiveOther =
        Boolean(target.closest("[data-canvas-interactive]")) && !cardEl && !frameEl;
      if (onInteractiveOther) {
        touchPointersRef.current.delete(e.pointerId);
        return;
      }

      setPlusMenu(null);
      setContextMenu(null);
      setSelectedEdgeId(null);
      setMachinesOpen(false);
      setUsageOpen(false);
      setArrangeOpen(false);
      setNewThreadMenuOpen(false);
      setMoveSelectionDropdownOpen(false);
      setMobileSheet(null);
      setGitDiffState((prev) => (prev && !prev.pinned ? null : prev));

      const cardKey = cardEl?.getAttribute("data-canvas-card") ?? undefined;
      const frameId = frameEl?.getAttribute("data-canvas-frame") ?? undefined;
      if (cardKey) {
        scheduleTouchLongPress(e.clientX, e.clientY, "card", { threadKey: cardKey });
      } else if (frameId) {
        scheduleTouchLongPress(e.clientX, e.clientY, "frame", { frameId });
      } else {
        scheduleTouchLongPress(e.clientX, e.clientY, "canvas");
      }

      dragRef.current = {
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        origX: camera.x,
        origY: camera.y,
        startTime: Date.now(),
        moved: false,
        isTouch: true,
        startedOnCardOrFrame: Boolean(cardKey || frameId),
        captured: false,
      };
      return;
    }

    if (!forcePan && target.closest("[data-canvas-interactive]")) return;
    if (forcePan && target.closest("input, textarea, select")) return;
    setPlusMenu(null);
    setContextMenu(null);
    setSelectedEdgeId(null);
    setMachinesOpen(false);
    setUsageOpen(false);
    setArrangeOpen(false);
    setNewThreadMenuOpen(false);
    setMoveSelectionDropdownOpen(false);
    setMobileSheet(null);
    setGitDiffState((prev) => (prev && !prev.pinned ? null : prev));

    // Hold Space + drag ALWAYS pans from anywhere (Figma-style)
    if (forcePan) {
      dragRef.current = {
        kind: "pan",
        startX: e.clientX,
        startY: e.clientY,
        origX: camera.x,
        origY: camera.y,
      };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // Marquee box selection when Select tool is active OR holding Shift on empty canvas
    const startMarquee = pointerTool === "select" || e.shiftKey;
    if (startMarquee) {
      const pt = clientToWorld(e.clientX, e.clientY);
      const additive = e.shiftKey && pointerTool === "select";
      if (!additive) setSelectedKeys([]);
      dragRef.current = {
        kind: "marquee",
        startWorldX: pt.x,
        startWorldY: pt.y,
        additive,
        baseSelection: additive ? selectedKeys : [],
      };
      setMarqueeWorldRect({ x: pt.x, y: pt.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    setSelectedKeys([]);
    dragRef.current = {
      kind: "pan",
      startX: e.clientX,
      startY: e.clientY,
      origX: camera.x,
      origY: camera.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch" && touchPointersRef.current.has(e.pointerId)) {
      touchPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (longPressOriginRef.current) {
        const dist = Math.hypot(
          e.clientX - longPressOriginRef.current.x,
          e.clientY - longPressOriginRef.current.y,
        );
        if (dist >= 10) clearTouchLongPress();
      }
      if (touchPointersRef.current.size >= 2) {
        const nextMetrics = computeTouchPinchMetrics(e.currentTarget);
        const prevMetrics = pinchStateRef.current;
        if (nextMetrics && prevMetrics) {
          setCamera((prev) =>
            applyCanvasPinchCamera(prev, {
              prevMidX: prevMetrics.midX,
              prevMidY: prevMetrics.midY,
              nextMidX: nextMetrics.midX,
              nextMidY: nextMetrics.midY,
              prevDistance: prevMetrics.dist,
              nextDistance: nextMetrics.dist,
              minZoom: isMobile ? CANVAS_MOBILE_MIN_ZOOM : CANVAS_MIN_ZOOM,
              maxZoom: CANVAS_MAX_ZOOM,
            }),
          );
        }
        pinchStateRef.current = nextMetrics;
        return;
      }
    }

    const drag = dragRef.current;
    if (!drag) return;
    if (drag.kind === "pan") {
      const moveDist = Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY);
      if (drag.isTouch && !drag.moved) {
        if (moveDist < 8) return;
        drag.moved = true;
        clearTouchLongPress();
        if (!drag.captured) {
          drag.captured = true;
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Pointer may already be released on rapid touch flick
          }
        }
      }
      setCamera((prev) => ({
        ...prev,
        x: drag.origX + (e.clientX - drag.startX),
        y: drag.origY + (e.clientY - drag.startY),
      }));
      return;
    }
    if (drag.kind === "marquee") {
      const cur = clientToWorld(e.clientX, e.clientY);
      const rect: Rect = {
        x: Math.min(drag.startWorldX, cur.x),
        y: Math.min(drag.startWorldY, cur.y),
        w: Math.abs(cur.x - drag.startWorldX),
        h: Math.abs(cur.y - drag.startWorldY),
      };
      setMarqueeWorldRect(rect);
      const hits = layout.nodes
        .filter((n) => rectsIntersect(rect, n.rect))
        .map((n) => n.thread.key);
      const next = drag.additive ? [...new Set([...drag.baseSelection, ...hits])] : hits;
      setSelectedKeys(next);
      return;
    }
    const dx = (e.clientX - drag.startX) / camera.zoom;
    const dy = (e.clientY - drag.startY) / camera.zoom;
    if (drag.kind === "node") {
      if (!drag.moved && Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 6) {
        return;
      }
      if (!drag.moved) {
        drag.moved = true;
        setDraggingThreadKeys(drag.dragKeys);
        stageRef.current?.setPointerCapture(e.pointerId);
      }

      // Detect hover over "+ Drop here to create new Group" zone
      let overNew = false;
      const dropEl = newGroupDropRef.current;
      if (dropEl) {
        const dr = dropEl.getBoundingClientRect();
        overNew =
          e.clientX >= dr.left &&
          e.clientX <= dr.right &&
          e.clientY >= dr.top &&
          e.clientY <= dr.bottom;
      }
      setHoverNewGroupDrop(overNew);

      // Detect hover over a different category frame (excluding Subscriptions system island)
      const worldPt = clientToWorld(e.clientX, e.clientY);
      const hitFrame = overNew
        ? undefined
        : layout.frames.find(
            (f) =>
              f.id !== drag.originFrameId &&
              f.kind !== "subscriptions" &&
              pointInRect(worldPt, f.rect),
          );
      setHoverDropFrameId(hitFrame ? hitFrame.id : null);

      const primaryOrig = drag.origPositions[drag.threadKey];
      const dragKeySet = new Set(drag.dragKeys);
      let appliedDx = dx;
      let appliedDy = dy;
      let nextGuides: SnapGuide[] = [];

      if (primaryOrig && !overNew && !hitFrame) {
        const originFrame = layout.frames.find((f) => f.id === drag.originFrameId) ?? null;
        const siblings = layout.nodes
          .filter((n) => n.frameId === drag.originFrameId && !dragKeySet.has(n.thread.key))
          .map((n) => n.rect);
        const snapped = computeSmartSnap({
          rawX: primaryOrig.x + dx,
          rawY: primaryOrig.y + dy,
          siblings,
          frameRect: originFrame?.rect ?? null,
          bypass: e.altKey,
        });
        appliedDx = snapped.x - primaryOrig.x;
        appliedDy = snapped.y - primaryOrig.y;
        nextGuides = snapped.guides;
      }

      const nextLive: Record<string, Point> = {};
      for (const k of drag.dragKeys) {
        const orig = drag.origPositions[k];
        if (orig) nextLive[k] = { x: orig.x + appliedDx, y: orig.y + appliedDy };
      }
      liveDragPositionsRef.current = nextLive;
      setLiveDragPositions(nextLive);
      setSnapGuides(nextGuides);
    } else if (drag.kind === "note") {
      const worldRawX = drag.ownerBaseX + drag.origX + dx;
      const worldRawY = drag.ownerBaseY + drag.origY + dy;
      const snapped = computeSmartSnap({
        rawX: worldRawX,
        rawY: worldRawY,
        w: drag.w,
        h: drag.h,
        siblings: layout.nodes.map((n) => n.rect),
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      const nx = snapped.x - drag.ownerBaseX;
      const ny = snapped.y - drag.ownerBaseY;
      updatePersisted((prev) => ({
        ...prev,
        notes: prev.notes.map((n) => (n.id === drag.id ? { ...n, x: nx, y: ny } : n)),
      }));
    } else if (drag.kind === "note-resize") {
      updatePersisted((prev) => ({
        ...prev,
        notes: prev.notes.map((n) =>
          n.id === drag.id
            ? {
                ...n,
                w: Math.round(Math.min(900, Math.max(200, drag.origW + dx))),
                h: Math.round(Math.min(760, Math.max(140, drag.origH + dy))),
              }
            : n,
        ),
      }));
    } else if (drag.kind === "preview") {
      const worldRawX = drag.ownerBaseX + drag.origX + dx;
      const worldRawY = drag.ownerBaseY + drag.origY + dy;
      const snapped = computeSmartSnap({
        rawX: worldRawX,
        rawY: worldRawY,
        w: drag.w,
        h: drag.h,
        siblings: layout.nodes.map((n) => n.rect),
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      const px = snapped.x - drag.ownerBaseX;
      const py = snapped.y - drag.ownerBaseY;
      updatePersisted((prev) => ({
        ...prev,
        previews: prev.previews.map((p) => (p.id === drag.id ? { ...p, x: px, y: py } : p)),
      }));
    } else if (drag.kind === "preview-resize") {
      updatePersisted((prev) => ({
        ...prev,
        previews: prev.previews.map((p) =>
          p.id === drag.id
            ? {
                ...p,
                w: Math.round(Math.min(1400, Math.max(280, drag.origW + dx))),
                h: Math.round(Math.min(1000, Math.max(200, drag.origH + dy))),
              }
            : p,
        ),
      }));
    } else if (drag.kind === "terminal") {
      const worldRawX = drag.ownerBaseX + drag.origX + dx;
      const worldRawY = drag.ownerBaseY + drag.origY + dy;
      const snapped = computeSmartSnap({
        rawX: worldRawX,
        rawY: worldRawY,
        w: drag.w,
        h: drag.h,
        siblings: layout.nodes.map((n) => n.rect),
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      const tx = snapped.x - drag.ownerBaseX;
      const ty = snapped.y - drag.ownerBaseY;
      updatePersisted((prev) => ({
        ...prev,
        terminals: prev.terminals.map((t) => (t.id === drag.id ? { ...t, x: tx, y: ty } : t)),
      }));
    } else if (drag.kind === "terminal-resize") {
      updatePersisted((prev) => ({
        ...prev,
        terminals: prev.terminals.map((t) =>
          t.id === drag.id
            ? {
                ...t,
                w: Math.round(Math.min(1300, Math.max(320, drag.origW + dx))),
                h: Math.round(Math.min(900, Math.max(200, drag.origH + dy))),
              }
            : t,
        ),
      }));
    } else if (drag.kind === "panel") {
      const worldRawX = drag.ownerBaseX + drag.origX + dx;
      const worldRawY = drag.ownerBaseY + drag.origY + dy;
      const snapped = computeSmartSnap({
        rawX: worldRawX,
        rawY: worldRawY,
        w: drag.w,
        h: drag.h,
        siblings: layout.nodes.map((n) => n.rect),
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      const px = snapped.x - drag.ownerBaseX;
      const py = snapped.y - drag.ownerBaseY;
      updatePersisted((prev) => ({
        ...prev,
        pinnedPanels: prev.pinnedPanels.map((p) => (p.id === drag.id ? { ...p, x: px, y: py } : p)),
      }));
    } else if (drag.kind === "panel-resize") {
      updatePersisted((prev) => ({
        ...prev,
        pinnedPanels: prev.pinnedPanels.map((p) =>
          p.id === drag.id
            ? {
                ...p,
                w: Math.round(Math.min(1200, Math.max(260, drag.origW + dx))),
                h: Math.round(Math.min(900, Math.max(180, drag.origH + dy))),
              }
            : p,
        ),
      }));
    } else if (drag.kind === "card-resize") {
      const nextW = Math.round(Math.min(540, Math.max(220, drag.origW + dx)));
      const nextH = Math.round(Math.min(340, Math.max(92, drag.origH + dy)));
      updatePersisted((prev) => ({
        ...prev,
        cardSizes: {
          ...prev.cardSizes,
          [drag.threadKey]: { w: nextW, h: nextH },
        },
      }));
    } else if (drag.kind === "frame") {
      const otherFrames = layout.frames
        .filter((f) => f.id !== drag.frameId)
        .map((f) => f.rect);
      const snapped = computeSmartSnap({
        rawX: drag.origX + dx,
        rawY: drag.origY + dy,
        w: drag.w,
        h: drag.h,
        siblings: otherFrames,
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      if (persisted.mapSpread !== "islands") {
        flash("Switched to Islands — click Compact anytime to snap back");
      }
      updatePersisted((prev) => ({
        ...prev,
        mapSpread: "islands",
        framePositions: {
          ...prev.framePositions,
          [prev.mode]: {
            ...(prev.framePositions[prev.mode] ?? {}),
            [drag.frameId]: { x: Math.round(snapped.x), y: Math.round(snapped.y) },
          },
        },
      }));
    } else if (drag.kind === "frame-resize") {
      const nextW = Math.round(Math.min(3600, Math.max(280, drag.origW + dx)));
      const nextH = Math.round(Math.min(2800, Math.max(160, drag.origH + dy)));
      if (persisted.mapSpread !== "islands") {
        flash("Switched to Islands — click Compact anytime to snap back");
      }
      updatePersisted((prev) => ({
        ...prev,
        mapSpread: "islands",
        frameSizes: {
          ...prev.frameSizes,
          [prev.mode]: {
            ...(prev.frameSizes[prev.mode] ?? {}),
            [drag.frameId]: { w: nextW, h: nextH },
          },
        },
      }));
    } else if (drag.kind === "quotas") {
      const snapped = computeSmartSnap({
        rawX: drag.origX + dx,
        rawY: drag.origY + dy,
        w: drag.w,
        h: drag.h,
        siblings: layout.frames.map((f) => f.rect),
        frameRect: null,
        bypass: e.altKey,
      });
      setSnapGuides(snapped.guides);
      updatePersisted((prev) => ({
        ...prev,
        quotasTile: {
          ...prev.quotasTile,
          x: Math.round(snapped.x),
          y: Math.round(snapped.y),
        },
      }));
    } else if (drag.kind === "quotas-resize") {
      updatePersisted((prev) => ({
        ...prev,
        quotasTile: {
          ...prev.quotasTile,
          w: Math.round(Math.min(560, Math.max(240, drag.origW + dx))),
          h: Math.round(Math.min(640, Math.max(160, drag.origH + dy))),
        },
      }));
    }
  };

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearTouchLongPress();
    if (e.pointerType === "touch") {
      touchPointersRef.current.delete(e.pointerId);
      if (pinchStateRef.current) {
        if (touchPointersRef.current.size >= 2) {
          pinchStateRef.current = computeTouchPinchMetrics(e.currentTarget);
          return;
        }
        pinchStateRef.current = null;
        lastTouchPanEndedAtRef.current = Date.now();
        // Smooth 2->1 finger handoff: continue panning from the remaining finger with zero jump
        if (touchPointersRef.current.size === 1) {
          const remaining = [...touchPointersRef.current.values()][0]!;
          dragRef.current = {
            kind: "pan",
            startX: remaining.x,
            startY: remaining.y,
            origX: cameraRef.current.x,
            origY: cameraRef.current.y,
            moved: true,
            isTouch: true,
            startedOnCardOrFrame: false,
            captured: false,
          };
          return;
        }
      }
    }

    const drag = dragRef.current;
    dragRef.current = null;
    if (activePreviewDragId !== null) setActivePreviewDragId(null);
    if (drag && drag.kind !== "node" && drag.kind !== "pan") setSnapGuides([]);
    if (drag && e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }

    if (drag?.kind === "pan" && drag.isTouch) {
      if (drag.moved) {
        lastTouchPanEndedAtRef.current = Date.now();
        // Crisp horizontal flick while focused on a mobile island glides smoothly to next/prev island
        if (
          isMobile &&
          !mobileTouchDragMode &&
          layout.frames.length >= 2 &&
          cameraRef.current.zoom >= 0.36 &&
          drag.startTime !== undefined
        ) {
          const dt = Date.now() - drag.startTime;
          const dx = e.clientX - drag.startX;
          const dy = e.clientY - drag.startY;
          if (dt < 380 && Math.abs(dx) >= 64 && Math.abs(dx) > Math.abs(dy) * 1.5) {
            stepMobileIsland(dx < 0 ? 1 : -1);
          }
        }
        return;
      }
      // Double-tap empty background on touch toggles Fit <-> 100% zoom centered on tap
      if (!drag.startedOnCardOrFrame && e.type === "pointerup") {
        const now = Date.now();
        const prevTap = lastTapEmptyRef.current;
        if (
          prevTap &&
          now - prevTap.time < 320 &&
          Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 32
        ) {
          lastTapEmptyRef.current = null;
          const rect = e.currentTarget.getBoundingClientRect();
          const tapX = e.clientX - rect.left;
          const tapY = e.clientY - rect.top;
          if (cameraRef.current.zoom < 0.85) {
            setCamera((prev) => {
              const targetZoom = 1;
              const scale = targetZoom / prev.zoom;
              return {
                zoom: targetZoom,
                x: tapX - (tapX - prev.x) * scale,
                y: tapY - (tapY - prev.y) * scale,
              };
            });
          } else {
            fitView();
          }
        } else {
          lastTapEmptyRef.current = { time: now, x: e.clientX, y: e.clientY };
        }
      }
      return;
    }

    if (drag?.kind === "marquee") {
      setMarqueeWorldRect(null);
      return;
    }

    if (drag?.kind === "node" && drag.moved) {
      lastNodeDragEndedAtRef.current = Date.now();
      const droppedOnNewGroup = hoverNewGroupDrop;
      const droppedFrameId = hoverDropFrameId;
      const finalPositions = { ...liveDragPositionsRef.current };
      liveDragPositionsRef.current = {};
      setLiveDragPositions({});
      setSnapGuides([]);
      setDraggingThreadKeys([]);
      setHoverDropFrameId(null);
      setHoverNewGroupDrop(false);

      if (droppedOnNewGroup) {
        openAssembleGroupModal(drag.dragKeys);
        return;
      }

      if (droppedFrameId) {
        const targetFrame = layout.frames.find((f) => f.id === droppedFrameId);
        if (targetFrame) {
          if (targetFrame.kind === "group") {
            moveThreadsToGroupAndSnap(drag.dragKeys, targetFrame.groupId ?? null, targetFrame.title);
            return;
          }
          if (targetFrame.kind === "project") {
            const first = threadByKey.get(drag.threadKey);
            if (first && !first.isDemo) {
              openThreadWorkspaceDialog(
                scopeThreadRef(first.environmentId as EnvironmentId, first.id as ThreadId),
                "project-directory",
              );
              flash(`Choose project folder to move "${first.title}"`);
            }
            return;
          }
          if (targetFrame.kind === "label" && targetFrame.labelId) {
            for (const k of drag.dragKeys) {
              const cur = threadLabels[k] ?? [];
              if (!cur.includes(targetFrame.labelId)) {
                toggleThreadLabel(k, targetFrame.labelId);
              }
            }
            setSelectedKeys([]);
            flash(
              `Labeled ${drag.dragKeys.length} ${drag.dragKeys.length === 1 ? "thread" : "threads"} → ${targetFrame.title}`,
            );
            return;
          }
          if (targetFrame.kind === "machine") {
            const first = threadByKey.get(drag.threadKey);
            if (first && !first.isDemo) {
              openThreadHandoffDialog(
                scopeThreadRef(first.environmentId as EnvironmentId, first.id as ThreadId),
              );
              flash(`Hand off "${first.title}" to ${targetFrame.title}`);
            }
            return;
          }
        }
      }

      // Staying inside origin frame: commit aligned, collision-free, frame-relative positions!
      const originFrame = layout.frames.find((f) => f.id === drag.originFrameId);
      if (originFrame) {
        const originX = originFrame.rect.x + FRAME_PAD_X;
        const originY = originFrame.rect.y + FRAME_PAD_TOP;
        const dragKeySet = new Set(drag.dragKeys);
        const occupied: Rect[] = layout.nodes
          .filter((n) => n.frameId === originFrame.id && !dragKeySet.has(n.thread.key))
          .map((n) => ({
            x: Math.max(0, n.rect.x - originX),
            y: Math.max(0, n.rect.y - originY),
            w: n.rect.w,
            h: n.rect.h,
          }));

        const updates: Record<string, PinnedSpot> = {};
        for (const k of drag.dragKeys) {
          const pos = finalPositions[k];
          if (!pos) continue;
          const desiredRel = {
            x: Math.max(0, pos.x - originX),
            y: Math.max(0, pos.y - originY),
          };
          const cleanRel = resolveNonOverlappingRelPosition(desiredRel, occupied);
          occupied.push({ x: cleanRel.x, y: cleanRel.y, w: CARD_W, h: CARD_H });
          updates[k] = {
            x: originX + cleanRel.x,
            y: originY + cleanRel.y,
            frameId: originFrame.id,
            relX: cleanRel.x,
            relY: cleanRel.y,
          };
        }
        if (Object.keys(updates).length > 0) {
          pinThreadsToSpots(updates);
        }
      }
      return;
    }

    liveDragPositionsRef.current = {};
    setLiveDragPositions({});
    setSnapGuides([]);
    setDraggingThreadKeys([]);
    setHoverDropFrameId(null);
    setHoverNewGroupDrop(false);
  };

  const quickViewOpenRef = useRef(false);
  quickViewOpenRef.current = Boolean(quickView);

  // Native non-passive wheel listener so two-finger trackpad swipes pan smoothly in 2D
  // (including diagonals) while pinch-to-zoom (ctrlKey) / Ctrl+scroll zooms toward cursor,
  // without triggering Chromium/Electron browser zoom or history back/forward swipes.
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;

    const isInsideScrollableDescendant = (
      target: EventTarget | null,
      dx: number,
      dy: number,
    ): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      if (target.closest(".xterm, iframe")) return true;
      let cur: HTMLElement | null = target;
      while (cur && cur !== el) {
        const style = window.getComputedStyle(cur);
        const canScrollY =
          (style.overflowY === "auto" || style.overflowY === "scroll") &&
          cur.scrollHeight > cur.clientHeight + 1;
        const canScrollX =
          (style.overflowX === "auto" || style.overflowX === "scroll") &&
          cur.scrollWidth > cur.clientWidth + 1;
        if (canScrollY && Math.abs(dy) >= Math.abs(dx)) {
          if (
            (dy < 0 && cur.scrollTop > 0) ||
            (dy > 0 && cur.scrollTop + cur.clientHeight < cur.scrollHeight - 1) ||
            cur.tagName === "TEXTAREA"
          ) {
            return true;
          }
        }
        if (canScrollX && Math.abs(dx) > Math.abs(dy)) {
          if (
            (dx < 0 && cur.scrollLeft > 0) ||
            (dx > 0 && cur.scrollLeft + cur.clientWidth < cur.scrollWidth - 1) ||
            cur.tagName === "TEXTAREA"
          ) {
            return true;
          }
        }
        cur = cur.parentElement;
      }
      return false;
    };

    const onWheel = (e: WheelEvent) => {
      if (quickViewOpenRef.current) return;
      cancelCameraAnimation();
      const isZoomGesture = e.ctrlKey || e.metaKey;
      if (!isZoomGesture && isInsideScrollableDescendant(e.target, e.deltaX, e.deltaY)) {
        return;
      }
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cursorX = e.clientX - rect.left;
      const cursorY = e.clientY - rect.top;
      const viewportHeight = el.clientHeight;
      setCamera((prev) =>
        applyCanvasWheelCamera(prev, {
          deltaX: e.deltaX,
          deltaY: e.deltaY,
          deltaMode: e.deltaMode,
          ctrlKey: e.ctrlKey,
          metaKey: e.metaKey,
          shiftKey: e.shiftKey,
          cursorX,
          cursorY,
          viewportHeight,
        }),
      );
    };

    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  // Keyboard-first navigation + airtight Escape guard so thread.stop NEVER fires from Canvas!
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      // Let T3's native Command Palette / Add Project modal handle its own keys (including Escape)
      if (isCommandPaletteOpen()) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest("[role='dialog']")) return;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable);

      if (e.key === "Escape") {
        // ALWAYS stop immediate propagation on Canvas so Escape never leaks to T3's global `thread.stop` interrupt keybinding!
        e.preventDefault();
        e.stopImmediatePropagation();

        if (groupModal) {
          setGroupModal(null);
          return;
        }
        if (renameModal) {
          setRenameModal(null);
          return;
        }
        if (connectFromKey) {
          setConnectFromKey(null);
          setConnectLabel("");
          setHintMode(false);
          return;
        }
        if (hintMode) {
          setHintMode(false);
          return;
        }
        if (
          plusMenu ||
          contextMenu ||
          newThreadMenuOpen ||
          machinesOpen ||
          usageOpen ||
          arrangeOpen ||
          kbdHelpOpen ||
          mobileSheet ||
          moveSelectionDropdownOpen ||
          (gitDiffState && !gitDiffState.pinned)
        ) {
          setPlusMenu(null);
          setContextMenu(null);
          setNewThreadMenuOpen(false);
          setMachinesOpen(false);
          setUsageOpen(false);
          setArrangeOpen(false);
          setKbdHelpOpen(false);
          setMobileSheet(null);
          setMoveSelectionDropdownOpen(false);
          setGitDiffState((prev) => (prev && !prev.pinned ? null : prev));
          return;
        }
        if (quickView) {
          setQuickView(null);
          return;
        }
        if (selectedKeys.length > 0) {
          setSelectedKeys([]);
          return;
        }
        if (filtersOpen) {
          setFiltersOpen(false);
          return;
        }
        closeSurface();
        return;
      }

      // Ctrl+G / Cmd+G: Assemble selected cards into a new Group (Keynote/Figma style!)
      if (
        (e.ctrlKey || e.metaKey) &&
        !e.altKey &&
        e.key.toLowerCase() === "g" &&
        !isTyping &&
        !quickView &&
        !groupModal &&
        !renameModal &&
        selectedKeys.length > 0
      ) {
        e.preventDefault();
        e.stopImmediatePropagation();
        openAssembleGroupModal(selectedKeys);
        return;
      }

      if (quickView || renameModal || groupModal || isTyping || e.metaKey || e.ctrlKey || e.altKey)
        return;

      const lower = e.key.toLowerCase();

      if (lower === "s" && !hintMode && !connectFromKey) {
        e.preventDefault();
        setPointerTool((t) => (t === "pan" ? "select" : "pan"));
        return;
      }

      // Jump-hint key resolution (when g hint mode OR connect mode is active)
      if ((hintMode || connectFromKey) && lower.length === 1 && hintToKey.has(lower)) {
        const hit = hintToKey.get(lower)!;
        e.preventDefault();
        if (connectFromKey) {
          completeConnection(hit);
        } else {
          setFocusedKey(hit);
          centerOnNode(hit);
          setHintMode(false);
        }
        return;
      }

      if (lower === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (lower === "g") {
        e.preventDefault();
        setHintMode((v) => !v);
        return;
      }

      if (lower === "f") {
        e.preventDefault();
        if (e.shiftKey) {
          updatePersisted((prev) => ({
            ...prev,
            pinnedSpots: {
              ...prev.pinnedSpots,
              [prev.mode]: {},
            },
            framePositions: {
              ...prev.framePositions,
              [prev.mode]: {},
            },
            frameSizes: {
              ...prev.frameSizes,
              [prev.mode]: {},
            },
            cardSizes: {},
          }));
          hasAutoFittedRef.current = false;
          flash("Tidied canvas & districts");
          window.requestAnimationFrame(() => fitView());
        } else {
          fitView();
        }
        return;
      }

      if (lower === "m" && !hintMode && !connectFromKey) {
        e.preventDefault();
        setMinimapOverride((cur) => {
          const currentlyVisible =
            cur !== null
              ? cur
              : persisted.mapSpread === "islands" ||
                layout.frames.length >= 2 ||
                layout.nodes.length >= 6 ||
                camera.zoom > 1.05 ||
                layout.bounds.w * camera.zoom > stageSize.w ||
                layout.bounds.h * camera.zoom > stageSize.h;
          return !currentlyVisible;
        });
        return;
      }

      if (e.key === "0") {
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: 1 }));
        return;
      }

      if (e.key === "=" || e.key === "+") {
        if (e.key === "+" && focusedKey) {
          const node = layout.nodeByKey.get(focusedKey);
          if (node) {
            e.preventDefault();
            branchFromThread(node.thread, true);
            return;
          }
        }
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: Math.min(2.2, prev.zoom * 1.15) }));
        return;
      }

      if (e.key === "-") {
        e.preventDefault();
        setCamera((prev) => ({ ...prev, zoom: Math.max(0.28, prev.zoom / 1.15) }));
        return;
      }

      if (lower === "?") {
        e.preventDefault();
        setKbdHelpOpen((v) => !v);
        return;
      }

      // Spatial jump: Arrow keys or hjkl
      const dirMap: Record<string, SpatialDirection> = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
        h: "left",
        l: "right",
        k: "up",
        j: "down",
      };
      const dir = dirMap[e.key] ?? dirMap[lower];
      if (dir && layout.nodes.length > 0) {
        e.preventDefault();
        const cur = focusedKey ?? layout.nodes[0]!.thread.key;
        const next = findSpatialNeighbor(cur, dir, layout.nodes);
        if (next) {
          setFocusedKey(next);
          centerOnNode(next);
        }
        return;
      }

      // Tab / Shift+Tab: cycle across linked threads (hub <-> spokes), falling back to all cards
      if (e.key === "Tab" && layout.nodes.length > 0) {
        e.preventDefault();
        const cur = focusedKey ?? layout.nodes[0]!.thread.key;
        const linked = getLinkedNeighbors(cur, layout.edges);
        let nextKey: string | null = null;
        if (linked.length > 0) {
          const ring = [cur, ...linked];
          const idx = ring.indexOf(cur);
          const delta = e.shiftKey ? -1 : 1;
          nextKey = ring[(idx + delta + ring.length) % ring.length] ?? null;
        } else {
          const allKeys = layout.nodes.map((n) => n.thread.key);
          const idx = Math.max(0, allKeys.indexOf(cur));
          const delta = e.shiftKey ? -1 : 1;
          nextKey = allKeys[(idx + delta + allKeys.length) % allKeys.length] ?? null;
        }
        if (nextKey) {
          setFocusedKey(nextKey);
          centerOnNode(nextKey);
        }
        return;
      }

      if (e.key === "Enter" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          openThreadInQuickView(node.thread);
        }
        return;
      }

      if (lower === "o" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          openThreadFull(node.thread);
        }
        return;
      }

      if (lower === "b" && focusedKey) {
        const node = layout.nodeByKey.get(focusedKey);
        if (node) {
          e.preventDefault();
          branchFromThread(node.thread, true);
        }
        return;
      }

      if (lower === "c" && focusedKey) {
        e.preventDefault();
        setConnectFromKey(focusedKey);
        setHintMode(true);
        return;
      }

      if (lower === "n") {
        e.preventDefault();
        setNewThreadMenuOpen((v) => !v);
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    groupModal,
    renameModal,
    connectFromKey,
    hintMode,
    plusMenu,
    contextMenu,
    newThreadMenuOpen,
    machinesOpen,
    usageOpen,
    arrangeOpen,
    gitDiffState,
    kbdHelpOpen,
    mobileSheet,
    moveSelectionDropdownOpen,
    quickView,
    selectedKeys,
    filtersOpen,
    closeSurface,
    openAssembleGroupModal,
    hintToKey,
    completeConnection,
    centerOnNode,
    fitView,
    updatePersisted,
    flash,
    camera.zoom,
    stageSize.w,
    stageSize.h,
    layout.bounds.w,
    layout.bounds.h,
    layout.frames.length,
    persisted.mapSpread,
    focusedKey,
    layout.nodeByKey,
    layout.nodes,
    layout.edges,
    branchFromThread,
    openThreadInQuickView,
    openThreadFull,
  ]);

  const stageContextMenu = (
    e: React.MouseEvent,
    kind: "canvas" | "card" | "frame",
    extra?: { threadKey?: string; frameId?: string },
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const el = stageRef.current;
    const rect = el?.getBoundingClientRect();
    const worldPoint: Point = rect
      ? {
          x: (e.clientX - rect.left - camera.x) / camera.zoom,
          y: (e.clientY - rect.top - camera.y) / camera.zoom,
        }
      : { x: 120, y: 120 };
    setPlusMenu(null);
    setCtxProjectFilter("");
    setCtxTerminalEnvId(null);
    setContextMenu({
      clientX: e.clientX,
      clientY: e.clientY,
      worldPoint,
      kind,
      ...(extra?.threadKey ? { threadKey: extra.threadKey } : {}),
      ...(extra?.frameId ? { frameId: extra.frameId } : {}),
    });
  };

  const toggleFrameCollapsed = (frameId: string) => {
    updatePersisted((prev) => ({
      ...prev,
      collapsedFrames: {
        ...prev.collapsedFrames,
        [frameId]: !prev.collapsedFrames[frameId],
      },
    }));
  };

  const launchFromFrame = (frame: CanvasFrame) => {
    if (frame.environmentId && frame.projectId) {
      const env = environments.find((e) => e.id === frame.environmentId);
      void launchDraftInQuickView({
        environmentId: frame.environmentId,
        projectId: frame.projectId,
        environmentLabel: env?.label ?? frame.environmentId,
        projectName: frame.title,
        spawnPoint: { x: frame.rect.x + 24, y: frame.rect.y + frame.rect.h - 24 },
      });
      return;
    }
    const target =
      (frame.environmentId
        ? projectsByEnv.find((e) => e.environmentId === frame.environmentId)
        : null) ?? projectsByEnv[0];
    const proj = target?.projects[0];
    if (target && proj) {
      void launchDraftInQuickView({
        environmentId: target.environmentId,
        projectId: proj.id,
        environmentLabel: target.label,
        projectName: proj.title,
        groupId: frame.groupId ?? null,
        spawnPoint: { x: frame.rect.x + 24, y: frame.rect.y + frame.rect.h - 24 },
      });
    } else {
      setNewThreadGroupId(frame.groupId ?? "");
      setNewThreadMenuOpen(true);
    }
  };

  const workingCount = visibleThreads.filter((t) => t.status === "working").length;
  const needsInputThreads = visibleThreads.filter((t) => t.hasPendingApproval);
  const onlineCount = environments.filter((e) => e.connected).length;

  const selectedEdge: CanvasEdge | null = selectedEdgeId
    ? layout.edges.find((e) => e.id === selectedEdgeId) ?? null
    : null;

  const filteredProjectsByEnv = useMemo(() => {
    const q = (newThreadMenuOpen ? newThreadFilter : ctxProjectFilter).trim().toLowerCase();
    if (!q) return projectsByEnv;
    return projectsByEnv
      .map((env) => ({
        ...env,
        projects: env.projects.filter(
          (p) => p.title.toLowerCase().includes(q) || env.label.toLowerCase().includes(q),
        ),
      }))
      .filter((env) => env.projects.length > 0);
  }, [projectsByEnv, newThreadMenuOpen, newThreadFilter, ctxProjectFilter]);

  const contextThread = contextMenu?.threadKey
    ? threadByKey.get(contextMenu.threadKey) ?? null
    : null;
  const contextFrame = contextMenu?.frameId
    ? layout.frames.find((f) => f.id === contextMenu.frameId) ?? null
    : null;
  const plusThread = plusMenu ? threadByKey.get(plusMenu.threadKey) ?? null : null;
  const connectSourceThread = connectFromKey ? threadByKey.get(connectFromKey) ?? null : null;

  const timeChipLabel =
    !liveOnly && activeFilters.timeWindow !== "all"
      ? formatTimeFilterChip(
          activeFilters.timeWindow,
          activeFilters.customHours,
          activeFilters.timeDirection,
        )
      : null;

  // Helpers that automatically switch out of synced-sidebar mode when user edits canvas filters
  const editCanvasFilter = <K extends keyof typeof canvasFilters>(
    key: K,
    value: (typeof canvasFilters)[K],
  ) => {
    if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
    setLiveOnly(false);
    setCanvasFilter(key, value);
  };

  const tidyCanvasLayout = () => {
    updatePersisted((prev) => ({
      ...prev,
      pinnedSpots: {
        ...prev.pinnedSpots,
        [prev.mode]: {},
      },
      framePositions: {
        ...prev.framePositions,
        [prev.mode]: {},
      },
      frameSizes: {
        ...prev.frameSizes,
        [prev.mode]: {},
      },
    }));
    hasAutoFittedRef.current = false;
    flash("Tidied canvas & districts");
    window.requestAnimationFrame(() => fitView());
  };

  const openActionSheetAtCenter = (
    kind: "canvas" | "card" | "frame",
    extra?: { threadKey?: string; frameId?: string },
  ) => {
    const el = stageRef.current;
    const worldPoint: Point = el
      ? {
          x: (el.clientWidth / 2 - camera.x) / camera.zoom,
          y: (el.clientHeight / 2 - camera.y) / camera.zoom,
        }
      : { x: 120, y: 120 };
    setPlusMenu(null);
    setMobileSheet(null);
    setCtxProjectFilter("");
    setCtxTerminalEnvId(null);
    setContextMenu({
      clientX: typeof window !== "undefined" ? Math.round(window.innerWidth / 2) : 200,
      clientY: typeof window !== "undefined" ? Math.round(window.innerHeight / 2) : 200,
      worldPoint,
      kind,
      ...(extra?.threadKey ? { threadKey: extra.threadKey } : {}),
      ...(extra?.frameId ? { frameId: extra.frameId } : {}),
    });
  };

  const activeDistrictFrame = useMemo(() => {
    if (layout.frames.length === 0) return null;
    const vw = stageSize.w || (typeof window !== "undefined" ? window.innerWidth : 390);
    const vh = stageSize.h || (typeof window !== "undefined" ? window.innerHeight : 640);
    const cx = (-camera.x + vw / 2) / camera.zoom;
    const cy = (-camera.y + vh / 2) / camera.zoom;
    return (
      layout.frames.find(
        (f) => cx >= f.rect.x && cx <= f.rect.x + f.rect.w && cy >= f.rect.y && cy <= f.rect.y + f.rect.h,
      ) ?? null
    );
  }, [layout.frames, stageSize.w, stageSize.h, camera]);

  // Keep activeMobileFrameId aligned when panning manually into another district
  useEffect(() => {
    if (activeDistrictFrame && activeDistrictFrame.id !== activeMobileFrameId) {
      setActiveMobileFrameId(activeDistrictFrame.id);
    }
  }, [activeDistrictFrame, activeMobileFrameId]);

  const currentMobileFrame = useMemo(() => {
    if (layout.frames.length === 0) return null;
    return (
      activeDistrictFrame ??
      layout.frames.find((f) => f.id === activeMobileFrameId) ??
      layout.frames[0] ??
      null
    );
  }, [layout.frames, activeDistrictFrame, activeMobileFrameId]);

  const currentMobileFrameIndex = currentMobileFrame
    ? Math.max(0, layout.frames.findIndex((f) => f.id === currentMobileFrame.id))
    : 0;

  const mobileClusterZoom = isMobile && camera.zoom >= 0.35 && camera.zoom < 0.65;
  const mobileBirdseyeZoom = isMobile && camera.zoom < 0.35 && layout.frames.length > 0;

  const canvasModeLabel =
    persisted.mode === "groups"
      ? "Groups"
      : persisted.mode === "projects"
        ? "Projects"
        : persisted.mode === "machines"
          ? "Machines"
          : persisted.mode === "status"
            ? "Status"
            : persisted.mode === "labels"
              ? "Labels"
              : "Canvas";

  return (
    <div className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground select-none">
      {/* Top Floating Toolbar (Mobile 2-row compact chrome vs Desktop full bar) */}
      {isMobile ? (
        <header className="relative z-30 flex flex-col border-b border-border/50 bg-sidebar/95 backdrop-blur">
          {/* Mobile Row 1: Aligned clear of T3's global top-left SidebarTrigger */}
          {mobileSearchOpen ? (
            <div className="flex h-[var(--workspace-topbar-height,52px)] items-center gap-2 pl-[calc(var(--workspace-controls-left,0.75rem)+2.5rem)] pr-2.5">
              <div className="relative flex flex-1 items-center">
                <SearchIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={activeFilters.query}
                  onChange={(e) => editCanvasFilter("query", e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && layout.nodes[0]) {
                      e.preventDefault();
                      setFocusedKey(layout.nodes[0].thread.key);
                      if (mobileView === "map") centerOnNode(layout.nodes[0].thread.key);
                      e.currentTarget.blur();
                    } else if (e.key === "Escape") {
                      e.stopPropagation();
                      editCanvasFilter("query", "");
                      setMobileSearchOpen(false);
                    }
                  }}
                  placeholder="Find thread, project, machine…"
                  autoFocus
                  className="h-8 w-full rounded-full border border-border/70 bg-background/90 pl-8 pr-8 text-[12.5px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
                />
                {activeFilters.query ? (
                  <button
                    type="button"
                    onClick={() => editCanvasFilter("query", "")}
                    className="absolute right-2.5 inline-flex size-5 items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                    aria-label="Clear search"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                ) : null}
              </div>
              <span className="shrink-0 font-mono text-[10.5px] text-muted-foreground">
                {layout.nodes.length}
              </span>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                className="shrink-0 rounded-full px-2 py-1 text-[11.5px] font-medium text-muted-foreground active:bg-accent"
              >
                Done
              </button>
            </div>
          ) : (
            <div className="flex h-[var(--workspace-topbar-height,52px)] items-center justify-between gap-1.5 pl-[calc(var(--workspace-controls-left,0.75rem)+2.5rem)] pr-2.5">
              <div className="flex min-w-0 items-center gap-1.5">
                {/* Mobile Map vs List Outline segmented toggle */}
                <div className="inline-flex items-center rounded-full border border-border/60 bg-background/70 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileView("map");
                      window.requestAnimationFrame(() => {
                        if (!hasAutoFittedRef.current) fitView();
                      });
                    }}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors",
                      mobileView === "map"
                        ? "bg-foreground/14 text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <MapIcon className="size-3" />
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileView("list")}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full px-2.5 py-1 font-medium transition-colors",
                      mobileView === "list"
                        ? "bg-foreground/14 text-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    <ListIcon className="size-3" />
                    List
                  </button>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setMobileSearchOpen(true);
                    setMobileSheet(null);
                  }}
                  className={cn(
                    "relative inline-flex size-8 items-center justify-center rounded-full border transition-colors",
                    activeFilters.query
                      ? "border-primary/60 bg-primary/15 text-primary"
                      : "border-border/60 bg-background/70 text-muted-foreground active:bg-accent",
                  )}
                  aria-label="Search canvas"
                >
                  <SearchIcon className="size-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setMobileSheet(null);
                    setArrangeOpen(false);
                    setMachinesOpen(false);
                    setUsageOpen(false);
                    setNewThreadMenuOpen(false);
                    setFiltersOpen((v) => !v);
                  }}
                  className={cn(
                    "relative inline-flex h-8 items-center gap-1 rounded-full border px-2 text-[11px] font-medium transition-colors",
                    filtersOpen || activeFilterCount > 0
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border/60 bg-background/70 text-muted-foreground active:bg-accent",
                  )}
                  aria-label="Open filters"
                >
                  <FilterIcon className="size-3.5" />
                  {activeFilterCount > 0 ? (
                    <span className="rounded-full bg-primary/25 px-1 text-[9.5px] font-semibold text-primary">
                      {activeFilterCount}
                    </span>
                  ) : null}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFiltersOpen(false);
                    setArrangeOpen(false);
                    setMachinesOpen(false);
                    setUsageOpen(false);
                    setNewThreadMenuOpen(false);
                    setMobileSheet((cur) => (cur === "create" ? null : "create"));
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-full bg-primary px-2.5 text-[11.5px] font-semibold text-primary-foreground shadow-xs active:opacity-90"
                  aria-label="Create on canvas"
                >
                  <PlusIcon className="size-3.5" />
                  <span>New</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setFiltersOpen(false);
                    setArrangeOpen(false);
                    setMachinesOpen(false);
                    setUsageOpen(false);
                    setNewThreadMenuOpen(false);
                    setMobileSheet((cur) => (cur === "more" ? null : "more"));
                  }}
                  className={cn(
                    "relative inline-flex size-8 items-center justify-center rounded-full border transition-colors",
                    mobileSheet === "more"
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border/60 bg-background/70 text-muted-foreground active:bg-accent",
                  )}
                  aria-label="Canvas tools and settings"
                >
                  <MoreHorizontalIcon className="size-4" />
                  {quotaBottleneck &&
                  (quotaBottleneck.severity === "locked" ||
                    quotaBottleneck.severity === "low" ||
                    quotaBottleneck.severity === "overPace") ? (
                    <span
                      className={cn(
                        "absolute right-1 top-1 size-2 rounded-full",
                        quotaBottleneck.severity === "locked" ? "bg-rose-400" : "bg-amber-400",
                      )}
                    />
                  ) : null}
                </button>
              </div>
            </div>
          )}

          {/* Mobile Row 2: Single-line horizontally scrollable quick chip rail */}
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto px-2.5 pb-2 pt-0.5 text-[11px] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Live / Time quick presets */}
            <div className="inline-flex shrink-0 items-center rounded-full border border-border/60 bg-background/60 p-0.5">
              <button
                type="button"
                onClick={() => setLiveOnly((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors",
                  liveOnly ? "bg-foreground/14 text-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    workingCount > 0 ? "bg-emerald-400" : "bg-muted-foreground/50",
                  )}
                />
                Live
              </button>
              {(["24h", "7d", "all"] as const).map((tw) => (
                <button
                  key={tw}
                  type="button"
                  onClick={() => {
                    setLiveOnly(false);
                    if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                    setCanvasFilter("timeWindow", tw);
                  }}
                  className={cn(
                    "rounded-full px-2 py-0.5 font-medium transition-colors",
                    !liveOnly && activeFilters.timeWindow === tw
                      ? "bg-foreground/14 text-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  {tw === "all" ? "All" : tw}
                </button>
              ))}
            </div>

            {needsInputThreads.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const first = needsInputThreads[0];
                  if (first) {
                    setFocusedKey(first.key);
                    if (mobileView === "map") centerOnNode(first.key);
                    openThreadInQuickView(first);
                  }
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-1 text-[10.5px] font-semibold text-amber-400"
              >
                {needsInputThreads.length} needs input
              </button>
            ) : null}

            {/* Grouping & Arrange chip */}
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                setFiltersOpen(false);
                setMachinesOpen(false);
                setUsageOpen(false);
                setNewThreadMenuOpen(false);
                setArrangeOpen((v) => !v);
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                arrangeOpen
                  ? "border-primary/60 bg-primary/15 text-foreground"
                  : "border-border/60 bg-background/60 text-muted-foreground",
              )}
            >
              <SlidersHorizontalIcon className="size-3" />
              <span>{canvasModeLabel}</span>
              <ChevronDownIcon className="size-3 opacity-70" />
            </button>

            {/* Compact / Islands quick pill */}
            <button
              type="button"
              onClick={() => {
                const nextSpread = persisted.mapSpread === "islands" ? "compact" : "islands";
                updatePersisted((prev) => ({ ...prev, mapSpread: nextSpread }));
                hasAutoFittedRef.current = false;
                window.requestAnimationFrame(() => fitView());
                flash(nextSpread === "islands" ? "Islands mode" : "Compact mode");
              }}
              className={cn(
                "inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium",
                persisted.mapSpread === "islands"
                  ? "border-primary/55 bg-primary/15 text-primary"
                  : "border-border/60 bg-background/60 text-muted-foreground",
              )}
            >
              {persisted.mapSpread === "islands" ? "Islands" : "Compact"}
            </button>

            {mobileTouchDragMode ? (
              <button
                type="button"
                onClick={() => {
                  setMobileTouchDragMode(false);
                  flash("Pan mode — swipe anywhere to pan");
                }}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/60 bg-sky-500/15 px-2.5 py-1 text-[10.5px] font-semibold text-sky-300"
              >
                <MoveIcon className="size-3" />
                Move ON ×
              </button>
            ) : null}

            {timeChipLabel ? (
              <span className="inline-flex shrink-0 items-center rounded-full border border-border/60 bg-background/60 px-2 py-1 font-mono text-[10px] text-muted-foreground">
                {timeChipLabel}
              </span>
            ) : null}

            <span className="shrink-0 pl-0.5 text-[10.5px] text-muted-foreground/80">
              {layout.nodes.length} cards
            </span>
          </div>
        </header>
      ) : (
        <header className="relative z-30 flex flex-wrap items-center gap-1.5 border-b border-border/50 bg-sidebar/90 px-3 py-2 backdrop-blur">
        <button
          type="button"
          onClick={closeSurface}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 hover:bg-accent"
          title="Back to Chat (Esc)"
        >
          <ArrowLeftIcon className="size-3.5" />
          <span>Canvas</span>
        </button>

        {/* Live vs Time presets */}
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setLiveOnly((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium transition-colors",
              liveOnly
                ? "bg-foreground/12 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Show only active / needs-input / pinned threads"
          >
            <span
              className={cn(
                "size-1.5 rounded-full",
                workingCount > 0 ? "bg-emerald-400" : "bg-muted-foreground/50",
              )}
            />
            Live
          </button>
          {(["24h", "7d", "all"] as const).map((tw) => (
            <button
              key={tw}
              type="button"
              onClick={() => {
                setLiveOnly(false);
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                setCanvasFilter("timeWindow", tw);
              }}
              className={cn(
                "rounded-full px-2 py-0.5 font-medium transition-colors",
                !liveOnly && activeFilters.timeWindow === tw
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {tw === "all" ? "All" : tw}
            </button>
          ))}
        </div>

        {/* Layout mode selector + Dynamic Arrange dropdown */}
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px]">
          {(
            [
              ["groups", "Groups"],
              ["projects", "Projects"],
              ["machines", "Machines"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                updatePersisted((prev) => ({ ...prev, mode: id }));
                hasAutoFittedRef.current = false;
              }}
              className={cn(
                "rounded-full px-2.5 py-0.5 font-medium transition-colors",
                persisted.mode === id
                  ? "bg-foreground/12 text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Dynamic Arrange Dropdown (Group by × Arrangement × Sort) */}
        <div className="relative">
          {(() => {
            const arrLabels: Record<CanvasArrangement, string> = {
              auto: "Auto",
              columns: "Columns",
              grid: "Grid",
              radial: "Radial",
              timeline: "Timeline",
            };
            const modeExtras: Partial<Record<CanvasLayoutMode, string>> = {
              status: "Status",
              labels: "Labels",
              flat: "Flat",
            };
            const customActive =
              persisted.arrangement !== "auto" ||
              persisted.sortOrder !== "recent" ||
              Boolean(modeExtras[persisted.mode]);
            const pillLabel = modeExtras[persisted.mode]
              ? `${modeExtras[persisted.mode]} · ${arrLabels[persisted.arrangement]}`
              : persisted.arrangement !== "auto"
                ? arrLabels[persisted.arrangement]
                : "Arrange";
            return (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setArrangeOpen((v) => !v);
                    setMachinesOpen(false);
                    setUsageOpen(false);
                    setNewThreadMenuOpen(false);
                  }}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                    arrangeOpen || customActive
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  title="Choose dynamic canvas grouping, arrangement, and sort order"
                >
                  <LayoutGridIcon className="size-3" />
                  <span>{pillLabel}</span>
                  <ChevronDownIcon className="size-3 opacity-70" />
                </button>
                {arrangeOpen ? (
                  <div
                    data-canvas-interactive
                    className="absolute left-0 top-9 z-40 max-h-[calc(100vh-80px)] w-72 overflow-y-auto rounded-xl border border-border bg-popover p-2.5 text-[11px] shadow-2xl [scrollbar-width:thin]"
                  >
                    <div className="mb-2 flex items-center justify-between font-semibold">
                      <span>Dynamic Arrangement</span>
                      <button
                        type="button"
                        onClick={() => setArrangeOpen(false)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </div>

                    {/* Group by */}
                    <div className="mb-2.5">
                      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Group frames by
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ["groups", "Groups"],
                            ["projects", "Projects"],
                            ["machines", "Machines"],
                            ["status", "Status"],
                            ["labels", "Labels"],
                            ["flat", "Flat"],
                          ] as ReadonlyArray<readonly [CanvasLayoutMode, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              updatePersisted((prev) => ({
                                ...prev,
                                mode: id,
                                pinnedSpots: { ...prev.pinnedSpots, [id]: {} },
                              }));
                              hasAutoFittedRef.current = false;
                              window.requestAnimationFrame(() => fitView());
                            }}
                            className={cn(
                              "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
                              persisted.mode === id
                                ? "border-primary/60 bg-primary/15 text-foreground"
                                : "border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Arrangement style */}
                    <div className="mb-2.5">
                      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Thread arrangement
                      </div>
                      <div className="space-y-1">
                        {(
                          [
                            ["auto", "Auto (Tree + Grid)", "Hub-and-spoke trees + compact grids"],
                            ["columns", "Kanban Columns", "Side-by-side vertical swimlanes"],
                            ["grid", "Compact Grid", "Even aligned rows & columns"],
                            ["radial", "Hub & Spoke (Radial)", "Linked hubs centered with fanned spokes"],
                            ["timeline", "Timeline", "Chronological left-to-right flow"],
                          ] as ReadonlyArray<readonly [CanvasArrangement, string, string]>
                        ).map(([id, title, desc]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              updatePersisted((prev) => ({
                                ...prev,
                                arrangement: id,
                                pinnedSpots: { ...prev.pinnedSpots, [prev.mode]: {} },
                              }));
                              hasAutoFittedRef.current = false;
                              window.requestAnimationFrame(() => fitView());
                              flash(`Arranged: ${title}`);
                            }}
                            className={cn(
                              "flex w-full flex-col rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                              persisted.arrangement === id
                                ? "border-primary/60 bg-primary/12 text-foreground"
                                : "border-border/50 text-foreground/90 hover:bg-accent",
                            )}
                          >
                            <span className="text-[11px] font-medium">{title}</span>
                            <span className="text-[9.5px] text-muted-foreground">{desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Sort order */}
                    <div className="mb-2.5">
                      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Sort inside frames
                      </div>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ["recent", "Recent"],
                            ["status", "Priority"],
                            ["alpha", "A–Z"],
                          ] as ReadonlyArray<readonly [CanvasSortOrder, string]>
                        ).map(([id, label]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              updatePersisted((prev) => ({
                                ...prev,
                                sortOrder: id,
                                pinnedSpots: { ...prev.pinnedSpots, [prev.mode]: {} },
                              }));
                              flash(`Sorted by ${label}`);
                            }}
                            className={cn(
                              "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
                              persisted.sortOrder === id
                                ? "border-primary/60 bg-primary/15 text-foreground"
                                : "border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Map spread (Compact vs GTA-style Islands) */}
                    <div>
                      <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Map spread
                      </div>
                      <div className="grid grid-cols-2 gap-1">
                        {(
                          [
                            ["compact", "Compact", "Tight single-screen overview"],
                            ["islands", "Islands", "Spacious draggable districts"],
                          ] as ReadonlyArray<readonly [CanvasMapSpread, string, string]>
                        ).map(([id, title, desc]) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => {
                              updatePersisted((prev) => ({
                                ...prev,
                                mapSpread: id,
                              }));
                              hasAutoFittedRef.current = false;
                              window.requestAnimationFrame(() => fitView());
                              flash(
                                id === "islands"
                                  ? "Islands mode — drag headers to place districts"
                                  : "Compact overview mode",
                              );
                            }}
                            className={cn(
                              "flex flex-col rounded-md border px-2 py-1 text-left transition-colors",
                              persisted.mapSpread === id
                                ? "border-primary/60 bg-primary/15 text-foreground"
                                : "border-border/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            <span className="text-[10.5px] font-medium">{title}</span>
                            <span className="text-[9px] text-muted-foreground">{desc}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </>
            );
          })()}
        </div>

        {/* Pan vs Marquee Select tool toggle (Figma / Keynote style) */}
        <div className="inline-flex items-center rounded-full border border-border/60 bg-background/60 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setPointerTool("pan")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors",
              pointerTool === "pan"
                ? "bg-foreground/12 text-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Pan canvas (Shift+drag still marquee-selects)"
          >
            <HandIcon className="size-3" />
          </button>
          <button
            type="button"
            onClick={() => setPointerTool("select")}
            className={cn(
              "inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors",
              pointerTool === "select"
                ? "bg-sky-500/20 text-sky-400"
                : "text-muted-foreground hover:text-foreground",
            )}
            title="Box-select multiple threads with mouse (s)"
          >
            <BoxSelectIcon className="size-3" />
            <span className="hidden lg:inline">Select</span>
          </button>
        </div>

        {/* Filters Drawer Toggle (Full Sidebar Filter Parity!) */}
        <button
          type="button"
          onClick={() => setFiltersOpen((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
            filtersOpen || activeFilterCount > 0
              ? "border-primary/60 bg-primary/15 text-foreground"
              : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          title="Open full filter bar (machines, projects, groups, labels, statuses, custom time, lenses)"
        >
          <FilterIcon className="size-3" />
          <span>Filters</span>
          {activeFilterCount > 0 ? (
            <span className="rounded-full bg-primary/25 px-1.5 py-0 text-[9.5px] font-semibold text-primary">
              {activeFilterCount}
            </span>
          ) : null}
          {timeChipLabel ? (
            <span className="hidden rounded bg-background/70 px-1 py-0 font-mono text-[9.5px] text-muted-foreground xl:inline">
              {timeChipLabel}
            </span>
          ) : null}
        </button>

        {/* 1-click Sync with Sidebar Filters toggle */}
        <button
          type="button"
          onClick={() => setCanvasSyncSidebarFilters(!canvasSyncSidebarFilters)}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10.5px] font-medium transition-colors",
            canvasSyncSidebarFilters
              ? "border-sky-400/60 bg-sky-500/15 text-sky-400"
              : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          title="Mirror your current Sidebar filters onto the Canvas live"
        >
          <Link2Icon className="size-3" />
          <span className="hidden lg:inline">
            {canvasSyncSidebarFilters ? "Sidebar synced" : "Sync sidebar"}
          </span>
        </button>

        {/* + New thread primary button */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNewThreadMenuOpen((v) => !v);
              setMachinesOpen(false);
              setUsageOpen(false);
              setArrangeOpen(false);
            }}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1 text-[11px] font-semibold text-primary-foreground shadow-xs hover:opacity-92"
            title="Create new thread on canvas with full composer (n)"
          >
            <PlusIcon className="size-3.5" />
            <span>New thread</span>
          </button>

          {newThreadMenuOpen ? (
            <div
              data-canvas-interactive
              className="absolute left-0 top-9 z-40 w-80 rounded-xl border border-border bg-popover p-2.5 shadow-2xl"
            >
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[11px] font-semibold text-foreground">
                  New thread in Quick View
                </span>
                <button
                  type="button"
                  onClick={() => setNewThreadMenuOpen(false)}
                  className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <XIcon className="size-3.5" />
                </button>
              </div>
              <div className="mb-2 flex items-center gap-1.5">
                <LayersIcon className="size-3.5 text-muted-foreground" />
                <select
                  value={newThreadGroupId}
                  onChange={(e) => setNewThreadGroupId(e.target.value)}
                  className="h-7 flex-1 rounded-md border border-border bg-background px-2 text-[11px] text-foreground outline-none"
                >
                  <option value="">No group (assign later)</option>
                  {hierarchicalGroupOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      Group: {g.label}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                value={newThreadFilter}
                onChange={(e) => setNewThreadFilter(e.target.value)}
                placeholder="Filter machine or project…"
                autoFocus
                className="mb-2 h-7 w-full rounded-md border border-border bg-background px-2 text-[11px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
              />
              <div className="max-h-64 space-y-2 overflow-y-auto pr-0.5">
                {filteredProjectsByEnv.length === 0 ? (
                  <p className="px-2 py-3 text-center text-[11px] text-muted-foreground">
                    No matching projects found.
                  </p>
                ) : (
                  filteredProjectsByEnv.map((env) => (
                    <div key={env.environmentId}>
                      <div className="mb-1 flex items-center gap-1.5 px-1.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                          )}
                        />
                        <span>{env.label}</span>
                      </div>
                      <div className="space-y-0.5">
                        {env.projects.map((p) => (
                          <button
                            key={`${env.environmentId}:${p.id}`}
                            type="button"
                            onClick={() =>
                              void launchDraftInQuickView({
                                environmentId: env.environmentId,
                                projectId: p.id,
                                environmentLabel: env.label,
                                projectName: p.title,
                                groupId: newThreadGroupId || null,
                              })
                            }
                            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-[11.5px] hover:bg-accent"
                          >
                            <span className="flex min-w-0 items-center gap-1.5">
                              <FolderIcon className="size-3.5 shrink-0 text-muted-foreground" />
                              <span className="truncate font-medium">{p.title}</span>
                            </span>
                            <ArrowUpRightIcon className="size-3 shrink-0 text-muted-foreground" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
              <div className="mt-2 space-y-1 border-t border-border/60 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setNewThreadMenuOpen(false);
                    openSwarmLaunchModal({ groupId: newThreadGroupId || null });
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] font-medium text-sky-400 hover:bg-sky-500/15"
                >
                  <WorkflowIcon className="size-3.5" />
                  <span>New Agent Swarm…</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewThreadMenuOpen(false);
                    openCouncilLaunchModal({ groupId: newThreadGroupId || null });
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] font-medium text-violet-400 hover:bg-violet-500/15"
                >
                  <UsersIcon className="size-3.5" />
                  <span>New Advisory Council…</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNewThreadMenuOpen(false);
                    openCommandPalette({ open: "add-project" });
                  }}
                  className="flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-left text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <FolderPlusIcon className="size-3.5 text-primary" />
                  <span>Add project / repository…</span>
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* + Group, + Project, Sticky Note & Machines */}
        <button
          type="button"
          onClick={() => {
            setNewThreadMenuOpen(false);
            setArrangeOpen(false);
            setMachinesOpen(false);
            setUsageOpen(false);
            openAssembleGroupModal([]);
          }}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Create a new group on canvas"
        >
          <LayersIcon className="size-3" />
          <span className="hidden lg:inline">+ Group</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setNewThreadMenuOpen(false);
            setArrangeOpen(false);
            setMachinesOpen(false);
            setUsageOpen(false);
            openCommandPalette({ open: "add-project" });
          }}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Add a new project / repository…"
        >
          <FolderPlusIcon className="size-3" />
          <span className="hidden xl:inline">+ Project</span>
        </button>

        <button
          type="button"
          onClick={() => addStickyNote()}
          className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Add sticky note to canvas"
        >
          <StickyNoteIcon className="size-3" />
          <span className="hidden xl:inline">Note</span>
        </button>

        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setMachinesOpen((v) => !v);
              setUsageOpen(false);
              setArrangeOpen(false);
              setNewThreadMenuOpen(false);
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium transition-colors",
              machinesOpen
                ? "bg-foreground/12 text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title="Machines & live CPU / RAM headroom"
          >
            <MonitorIcon className="size-3" />
            <span className="text-[10px] opacity-80">
              {onlineCount}/{environments.length}
            </span>
          </button>
          {machinesOpen ? (
            <CanvasMachinesPopover
              environments={environments}
              allThreads={allThreads}
              filteredEnvIds={activeFilters.environmentIds}
              onToggleEnvFilter={(envId) => {
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                toggleCanvasArrayFilter("environmentIds", envId);
              }}
              onClose={() => setMachinesOpen(false)}
            />
          ) : null}
        </div>

        {/* In-Canvas Usage & Quotas Popover (with live bottleneck badge!) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setUsageOpen((v) => !v);
              setMachinesOpen(false);
              setArrangeOpen(false);
              setNewThreadMenuOpen(false);
            }}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-1 text-[11px] font-medium transition-colors",
              usageOpen
                ? "border-primary/60 bg-foreground/12 text-foreground"
                : quotaBottleneck?.severity === "locked"
                  ? "border-rose-400/55 bg-rose-500/12 text-rose-300 hover:bg-rose-500/20"
                  : quotaBottleneck?.severity === "low" || quotaBottleneck?.severity === "overPace"
                    ? "border-amber-400/50 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                    : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
            title={
              quotaBottleneck
                ? `Provider subscription quotas · ${quotaBottleneck.shortLabel} ${Math.round(usageLimitDisplayPercent(quotaBottleneck.tightestRemaining, quotaShowUsed))}% ${quotaShowUsed ? "used" : "left"}`
                : "Provider subscription quotas & token usage"
            }
          >
            <GaugeIcon className="size-3" />
            <span className="hidden xl:inline">Usage</span>
            {quotaBottleneck ? (
              <span
                className={cn(
                  "rounded-full px-1.5 py-0 font-mono text-[9.5px] font-semibold tabular-nums",
                  quotaBottleneck.severity === "locked"
                    ? "bg-rose-500/25 text-rose-200"
                    : quotaBottleneck.severity === "low" || quotaBottleneck.severity === "overPace"
                      ? "bg-amber-500/25 text-amber-200"
                      : "bg-foreground/10 text-foreground/85",
                )}
              >
                {Math.round(
                  usageLimitDisplayPercent(quotaBottleneck.tightestRemaining, quotaShowUsed),
                )}
                %
              </span>
            ) : null}
          </button>
          {usageOpen ? (
            <CanvasUsagePopover
              quotasPinned={persisted.showSubscriptionsIsland}
              onTogglePinQuotas={() => toggleSubscriptionsIsland()}
              onOpenFullUsage={() => {
                setUsageOpen(false);
                closeSurface();
                void router.navigate({ to: "/usage" });
              }}
              onClose={() => setUsageOpen(false)}
            />
          ) : null}
        </div>

        <button
          type="button"
          onClick={() => setHintMode((v) => !v)}
          className={cn(
            "inline-flex items-center gap-1 rounded-full border border-border/60 bg-background/60 px-2 py-1 text-[11px] font-medium transition-colors",
            hintMode
              ? "border-primary/60 bg-primary/15 text-primary"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
          title="Toggle keyboard jump hints (g)"
        >
          <KeyboardIcon className="size-3" />
          <span className="hidden xl:inline">Jump (g)</span>
        </button>

        {/* Search input */}
        <div className="relative ml-auto flex items-center">
          <SearchIcon className="pointer-events-none absolute left-2.5 size-3 text-muted-foreground" />
          <input
            ref={searchInputRef}
            type="text"
            value={activeFilters.query}
            onChange={(e) => editCanvasFilter("query", e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && layout.nodes[0]) {
                e.preventDefault();
                setFocusedKey(layout.nodes[0].thread.key);
                centerOnNode(layout.nodes[0].thread.key);
                e.currentTarget.blur();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                editCanvasFilter("query", "");
                e.currentTarget.blur();
              }
            }}
            placeholder="Find thread… (/)"
            className="h-7 w-36 sm:w-48 rounded-full border border-border/60 bg-background/70 pl-7 pr-6 text-[11px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
          />
          {activeFilters.query ? (
            <button
              type="button"
              onClick={() => editCanvasFilter("query", "")}
              className="absolute right-2 text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          ) : null}
        </div>
      </header>
      )}

      {/* Collapsible Full Sidebar-Parity Filter Drawer (Inline on desktop, Bottom Sheet on mobile) */}
      {filtersOpen ? (
        (() => {
          const filterBody = (
            <div
              data-canvas-interactive
              onPointerDown={() => {
                if (arrangeOpen) setArrangeOpen(false);
                if (machinesOpen) setMachinesOpen(false);
                if (usageOpen) setUsageOpen(false);
                if (newThreadMenuOpen) setNewThreadMenuOpen(false);
              }}
              className={cn(
                "space-y-2.5 text-[11px]",
                !isMobile &&
                  "relative z-20 shrink-0 space-y-2 border-b border-border bg-secondary/35 px-3.5 py-2.5 backdrop-blur",
              )}
            >
          {canvasSyncSidebarFilters ? (
            <div className="flex items-center justify-between rounded-md border border-sky-400/30 bg-sky-500/10 px-2.5 py-1 text-[10.5px] text-sky-300">
              <span>
                Mirroring live <strong>Sidebar</strong> filters (editing any filter below switches
                to independent Canvas filters).
              </span>
              <button
                type="button"
                onClick={() => setCanvasSyncSidebarFilters(false)}
                className="rounded px-1.5 py-0.5 font-medium hover:bg-sky-500/20"
              >
                Detach
              </button>
            </div>
          ) : null}

          {/* Row 1: Multi-select dropdowns */}
          <div className="flex flex-wrap items-center gap-1.5">
            <MultiSelectDropdown
              placeholder="All envs"
              pluralNoun="envs"
              options={environments.map((e) => ({ id: e.id, label: e.label }))}
              selectedIds={activeFilters.environmentIds}
              onToggle={(id) => {
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                toggleCanvasArrayFilter("environmentIds", id);
              }}
              onClear={() => editCanvasFilter("environmentIds", [])}
            />
            <MultiSelectDropdown
              placeholder="All projects"
              pluralNoun="projects"
              options={projectFilterOptions}
              selectedIds={activeFilters.projectIds}
              onToggle={(id) => {
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                toggleCanvasArrayFilter("projectIds", id);
              }}
              onClear={() => editCanvasFilter("projectIds", [])}
            />
            <MultiSelectDropdown
              placeholder="All groups"
              pluralNoun="groups"
              options={[
                ...hierarchicalGroupOptions.map((g) => ({
                  id: g.id,
                  label: g.label,
                  dotColor: g.dotColor,
                })),
                { id: "ungrouped", label: "Ungrouped" },
              ]}
              selectedIds={activeFilters.groupIds}
              onToggle={(id) => {
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                toggleCanvasArrayFilter("groupIds", id);
              }}
              onClear={() => editCanvasFilter("groupIds", [])}
            />
            {labels.length > 0 ? (
              <MultiSelectDropdown
                placeholder="All labels"
                pluralNoun="labels"
                options={labels.map((l) => ({ id: l.id, label: l.name, dotColor: l.color }))}
                selectedIds={activeFilters.labelIds}
                onToggle={(id) => {
                  if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                  toggleCanvasArrayFilter("labelIds", id);
                }}
                onClear={() => editCanvasFilter("labelIds", [])}
              />
            ) : null}

            {/* Saved Canvas Lenses inline */}
            {canvasSavedLenses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1 pl-1">
                {canvasSavedLenses.map((lens) => (
                  <span
                    key={lens.id}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10.5px] font-medium text-foreground"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLiveOnly(false);
                        applyCanvasLens(lens.id);
                      }}
                      className="hover:text-primary"
                    >
                      {lens.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteCanvasLens(lens.id)}
                      className="text-muted-foreground hover:text-destructive"
                      title="Delete lens"
                    >
                      <XIcon className="size-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          {/* Row 2: Statuses + Flexible Custom Time Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(["working", "idle", "settled", "archived"] as CustomThreadStatus[]).map((st) => {
              const active = activeFilters.statuses.includes(st);
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                    toggleCanvasStatusFilter(st);
                  }}
                  className={cn(
                    "rounded-full border px-2 py-0.5 text-[10.5px] capitalize",
                    active
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {st}
                </button>
              );
            })}

            <span className="h-3.5 w-px bg-border" />

            {/* Last vs Older than + presets + Custom Duration box */}
            <button
              type="button"
              onClick={() =>
                editCanvasFilter(
                  "timeDirection",
                  activeFilters.timeDirection === "within" ? "older" : "within",
                )
              }
              className="rounded border border-border bg-card px-1.5 py-0.5 text-[10.5px] font-medium text-foreground hover:bg-accent"
              title="Toggle between Last (within) and Older than"
            >
              {activeFilters.timeDirection === "within" ? "Last" : "Older than"}
            </button>
            {TIME_PRESETS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => editCanvasFilter("timeWindow", p.value)}
                className={cn(
                  "rounded border px-1.5 py-0.5 text-[10.5px]",
                  !liveOnly && activeFilters.timeWindow === p.value
                    ? "border-primary/60 bg-primary/15 text-foreground"
                    : "border-border bg-card text-muted-foreground hover:text-foreground",
                )}
              >
                {p.label}
              </button>
            ))}
            <input
              type="text"
              value={activeFilters.customHours}
              onChange={(e) => {
                if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
                setLiveOnly(false);
                setCanvasCustomHours(e.target.value);
              }}
              placeholder="hrs… (e.g. 3, 30m, 3d)"
              className={cn(
                "h-6 w-32 rounded border bg-background px-2 text-[10.5px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring",
                !liveOnly && activeFilters.timeWindow === "custom"
                  ? "border-primary/70"
                  : "border-border",
              )}
              title="Custom duration: bare hours (3, 72) or with units (30m, 12h, 3d)"
            />

            <span className="ml-auto" />

            {/* Save lens + Reset */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newLensName.trim()) return;
                saveCurrentAsCanvasLens(newLensName);
                setNewLensName("");
                flash("Saved canvas lens");
              }}
              className="flex items-center gap-1"
            >
              <input
                type="text"
                value={newLensName}
                onChange={(e) => setNewLensName(e.target.value)}
                placeholder="Save lens…"
                className="h-6 w-28 rounded-md border border-border bg-background px-2 text-[10.5px] text-foreground outline-none focus:border-ring"
              />
              <button
                type="submit"
                disabled={!newLensName.trim()}
                className="h-6 rounded-md border border-border bg-card px-2 text-[10.5px] font-medium hover:bg-accent disabled:opacity-40"
              >
                Save
              </button>
            </form>
            <button
              type="button"
              onClick={() => {
                setLiveOnly(false);
                setCanvasSyncSidebarFilters(false);
                resetCanvasFilters();
              }}
              className="inline-flex h-6 items-center gap-1 rounded-md border border-border bg-card px-2 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Reset canvas filters"
            >
              <RotateCcwIcon className="size-3" />
              Reset
            </button>
          </div>
        </div>
          );
          if (isMobile) {
            return (
              <CanvasBottomSheet
                title="Filters"
                subtitle={`${layout.nodes.length} matching ${layout.nodes.length === 1 ? "thread" : "threads"}`}
                headerRight={
                  <button
                    type="button"
                    onClick={() => setCanvasSyncSidebarFilters(!canvasSyncSidebarFilters)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10.5px] font-medium",
                      canvasSyncSidebarFilters
                        ? "border-sky-400/60 bg-sky-500/15 text-sky-400"
                        : "border-border/60 bg-background/60 text-muted-foreground",
                    )}
                  >
                    <Link2Icon className="size-3" />
                    {canvasSyncSidebarFilters ? "Synced" : "Sync sidebar"}
                  </button>
                }
                onClose={() => setFiltersOpen(false)}
              >
                {filterBody}
              </CanvasBottomSheet>
            );
          }
          return filterBody;
        })()
      ) : null}

      {/* Connect Mode Banner */}
      {connectFromKey && connectSourceThread ? (
        <div className="relative z-20 flex flex-wrap items-center justify-between gap-2 border-b border-violet-500/40 bg-violet-500/12 px-3 py-1.5 text-[11.5px] text-foreground sm:px-4">
          <div className="flex min-w-0 items-center gap-2">
            <Link2Icon className="size-3.5 shrink-0 text-violet-400" />
            <span className="truncate sm:whitespace-normal">
              Linking from <strong>{connectSourceThread.title}</strong> —{" "}
              {isMobile ? "tap any target card" : "click any target card or press its jump hint key"}
            </span>
          </div>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <input
              type="text"
              value={connectLabel}
              onChange={(e) => setConnectLabel(e.target.value)}
              placeholder="Optional edge label (e.g. blocks, ui)…"
              className="h-7 flex-1 rounded-md border border-border bg-background/90 px-2 text-[11px] outline-none focus:border-violet-400 sm:h-6 sm:w-48 sm:flex-none"
            />
            <button
              type="button"
              onClick={() => {
                setConnectFromKey(null);
                setConnectLabel("");
                setHintMode(false);
              }}
              className="shrink-0 rounded-md border border-border px-2.5 py-1 text-[11px] hover:bg-accent sm:px-2 sm:py-0.5"
            >
              {isMobile ? "Cancel" : "Cancel (Esc)"}
            </button>
          </div>
        </div>
      ) : null}

      {/* Status Toast */}
      {statusNotice ? (
        <div className="pointer-events-none fixed bottom-16 left-1/2 z-50 max-w-[90vw] -translate-x-1/2 truncate rounded-full border border-border bg-popover/95 px-3 py-1.5 text-[11.5px] font-medium text-foreground shadow-lg sm:bottom-auto sm:left-auto sm:right-4 sm:top-14 sm:translate-x-0 sm:py-1 sm:text-[11px]">
          {statusNotice}
        </div>
      ) : null}

      {/* Mobile District Stack Outline Companion View */}
      {isMobile && mobileView === "list" ? (
        <CanvasMobileOutlineView
          layout={layout}
          labels={labels}
          effectiveLabelsOfThread={effectiveLabelsOfThread}
          linkedCountByKey={linkedCountByKey}
          providerEntriesByEnv={providerEntriesByEnv}
          notes={persisted.notes}
          previews={persisted.previews}
          terminals={persisted.terminals}
          pinnedPanels={persisted.pinnedPanels}
          focusedKey={focusedKey}
          connectFromKey={connectFromKey}
          onToggleFrameCollapsed={toggleFrameCollapsed}
          onToggleFoldQuietFrame={toggleFoldQuietFrame}
          onLocateFrameOnMap={(frame) => {
            setMobileView("map");
            window.requestAnimationFrame(() => focusFrame(frame));
          }}
          onLocateThreadOnMap={(threadKey) => {
            setFocusedKey(threadKey);
            setMobileView("map");
            window.requestAnimationFrame(() => {
              setCamera((prev) => ({ ...prev, zoom: Math.max(prev.zoom, 0.92) }));
              window.requestAnimationFrame(() => centerOnNode(threadKey));
            });
          }}
          onOpenThreadQuickView={openThreadInQuickView}
          onOpenThreadActions={(thread) =>
            openActionSheetAtCenter("card", { threadKey: thread.key })
          }
          onOpenFrameActions={(frame) =>
            openActionSheetAtCenter("frame", { frameId: frame.id })
          }
          onLaunchFromFrame={launchFromFrame}
          onCompleteConnection={completeConnection}
          onOpenNewThread={() => setNewThreadMenuOpen(true)}
          onResetFilters={() => {
            setLiveOnly(false);
            setCanvasSyncSidebarFilters(false);
            resetCanvasFilters();
          }}
          hasActiveFilters={activeFilterCount > 0 || liveOnly}
          quotaProviders={quotaProviders}
          quotaShowUsed={quotaShowUsed}
          quotasRefreshing={quotasRefreshing}
          onRefreshQuotas={() => void refreshQuotasNow()}
          onOpenFullUsage={() => {
            closeSurface();
            void router.navigate({ to: "/usage" });
          }}
        />
      ) : (
      /* Infinite Canvas Stage */
      <div
        ref={stageRef}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerUp}
        onPointerCancel={onStagePointerUp}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("application/x-t3-shelf-thread")) {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }
        }}
        onDrop={(e) => {
          const threadKey = e.dataTransfer.getData("application/x-t3-shelf-thread");
          if (!threadKey) return;
          e.preventDefault();
          const pt = clientToWorld(e.clientX, e.clientY);
          pinShelfThreadToCanvas(threadKey, { x: pt.x - CARD_W / 2, y: pt.y - CARD_H / 2 });
        }}
        onContextMenu={(e) => {
          const target = e.target as HTMLElement;
          if (target.closest("[data-canvas-card]") || target.closest("[data-canvas-frame]")) {
            return;
          }
          setCtxTerminalEnvId(null);
          stageContextMenu(e, "canvas");
        }}
        className={cn(
          "relative flex-1 touch-none overflow-hidden overscroll-none",
          spaceHeld
            ? "cursor-grab active:cursor-grabbing"
            : pointerTool === "select"
              ? "cursor-crosshair"
              : "cursor-grab active:cursor-grabbing",
        )}
        style={{
          backgroundImage:
            "radial-gradient(color-mix(in srgb, var(--foreground) 11%, transparent) 1px, transparent 1px)",
          backgroundSize: `${Math.max(12, 22 * camera.zoom)}px ${Math.max(12, 22 * camera.zoom)}px`,
          backgroundPosition: `${camera.x}px ${camera.y}px`,
        }}
      >
        {/* Floating "+ Drop here to create new Group" target while dragging thread cards */}
        {draggingThreadKeys.length > 0 ? (
          <div
            ref={newGroupDropRef}
            className={cn(
              "pointer-events-none absolute left-1/2 top-3 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border-2 border-dashed px-4 py-1.5 text-[11.5px] font-semibold shadow-xl backdrop-blur transition-all",
              hoverNewGroupDrop
                ? "scale-105 border-primary bg-primary/25 text-foreground"
                : "border-primary/55 bg-popover/92 text-foreground/90",
            )}
          >
            <SparklesIcon className="size-3.5 text-primary" />
            <span>
              Drop {draggingThreadKeys.length}{" "}
              {draggingThreadKeys.length === 1 ? "thread" : "threads"} here to assemble a new Group
            </span>
          </div>
        ) : null}

        {/* Transformed World Container */}
        <div
          className="absolute left-0 top-0 origin-top-left"
          style={{
            transform: `translate3d(${camera.x}px, ${camera.y}px, 0) scale(${camera.zoom})`,
          }}
        >
          {/* Frames Layer (Dynamic Draggable & Resizable Districts / Islands) */}
          {layout.frames.map((frame) => {
            const isDropHover = hoverDropFrameId === frame.id;
            const isIsland = persisted.mapSpread === "islands";
            return (
              <div
                key={frame.id}
                data-canvas-frame={frame.id}
                onContextMenu={(e) => stageContextMenu(e, "frame", { frameId: frame.id })}
                className={cn(
                  "absolute rounded-2xl border transition-[border-color,background-color,box-shadow]",
                  isDropHover
                    ? "border-2 border-solid shadow-2xl"
                    : isIsland
                      ? "border-solid shadow-lg"
                      : "border-dashed",
                )}
                style={{
                  left: frame.rect.x,
                  top: frame.rect.y,
                  width: frame.rect.w,
                  height: frame.rect.h,
                  borderColor: isDropHover
                    ? frame.color
                    : isIsland
                      ? `color-mix(in srgb, ${frame.color} 52%, transparent)`
                      : `color-mix(in srgb, ${frame.color} 42%, transparent)`,
                  backgroundColor: isDropHover
                    ? `color-mix(in srgb, ${frame.color} 15%, transparent)`
                    : isIsland
                      ? `color-mix(in srgb, ${frame.color} 7%, transparent)`
                      : `color-mix(in srgb, ${frame.color} 5%, transparent)`,
                }}
              >
                <div
                  data-canvas-interactive
                  onPointerDown={(e) => {
                    if (e.pointerType === "touch" && !mobileTouchDragMode) return;
                    if (spaceHeldRef.current || e.button !== 0) return;
                    if ((e.target as HTMLElement).closest("button")) return;
                    e.stopPropagation();
                    dragRef.current = {
                      kind: "frame",
                      frameId: frame.id,
                      w: frame.rect.w,
                      h: frame.rect.h,
                      startX: e.clientX,
                      startY: e.clientY,
                      origX: frame.rect.x,
                      origY: frame.rect.y,
                    };
                    stageRef.current?.setPointerCapture(e.pointerId);
                  }}
                  onDoubleClick={(e) => {
                    if ((e.target as HTMLElement).closest("button")) return;
                    e.stopPropagation();
                    focusFrame(frame);
                  }}
                  className="flex h-11 cursor-grab items-center justify-between gap-2 px-3 active:cursor-grabbing"
                  title="Drag to move district · Double-click to zoom in"
                >
                  <div className="flex min-w-0 items-center gap-1">
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFrameCollapsed(frame.id);
                      }}
                      className="inline-flex size-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-background/80"
                      style={{ color: frame.color }}
                      title={
                        frame.collapsed
                          ? `Expand ${frame.title}`
                          : `Collapse ${frame.title}`
                      }
                      aria-label={
                        frame.collapsed
                          ? `Expand ${frame.title}`
                          : `Collapse ${frame.title}`
                      }
                    >
                      {frame.collapsed ? (
                        <ChevronRightIcon className="size-4 shrink-0" />
                      ) : (
                        <ChevronDownIcon className="size-4 shrink-0" />
                      )}
                    </button>
                    <div
                      className="inline-flex min-w-0 select-none items-center gap-1.5 text-left font-semibold"
                      style={{
                        color: frame.color,
                        fontSize: mobileClusterZoom
                          ? `${Math.round(Math.min(20, Math.max(13, 9.5 / Math.max(0.35, camera.zoom))))}px`
                          : "12px",
                      }}
                    >
                      {frame.kind === "subscriptions" ? (
                        <GaugeIcon className="size-3.5 shrink-0" />
                      ) : frame.icon ? (
                        <GroupIcon icon={frame.icon} className="size-3.5 shrink-0" />
                      ) : (
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: frame.color }}
                        />
                      )}
                      <span className="truncate">{frame.title}</span>
                      {frame.subtitle && !mobileClusterZoom ? (
                        <span className="truncate text-[10.5px] font-normal text-muted-foreground">
                          · {frame.subtitle}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {frame.kind === "subscriptions" ? (
                      <>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            void refreshQuotasNow();
                          }}
                          disabled={quotasRefreshing}
                          className="rounded-full p-1 text-muted-foreground hover:bg-background/80 hover:text-foreground disabled:opacity-50"
                          title="Refresh subscription quotas"
                        >
                          <RefreshCwIcon
                            className={cn("size-3", quotasRefreshing && "animate-spin")}
                          />
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            closeSurface();
                            void router.navigate({ to: "/usage" });
                          }}
                          className="rounded-full p-1 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                          title="Open full Usage page"
                        >
                          <ArrowUpRightIcon className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleSubscriptionsIsland();
                          }}
                          className="rounded-full p-1 text-muted-foreground hover:bg-background/80 hover:text-foreground"
                          title="Hide Subscriptions island (re-enable in Usage)"
                        >
                          <XIcon className="size-3" />
                        </button>
                      </>
                    ) : (
                      <>
                    {!frame.collapsed &&
                    ((frame.foldedQuietCount ?? 0) > 0 || (frame.quietFoldableCount ?? 0) >= 2) ? (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFoldQuietFrame(frame.id);
                        }}
                        className={cn(
                          "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-semibold transition-colors",
                          (frame.foldedQuietCount ?? 0) > 0
                            ? "border-primary/60 bg-primary/20 text-primary"
                            : "border-border/60 bg-background/80 text-muted-foreground hover:text-foreground",
                        )}
                        style={
                          mobileClusterZoom
                            ? {
                                fontSize: `${Math.round(Math.min(16, Math.max(11, 7.5 / Math.max(0.35, camera.zoom))))}px`,
                              }
                            : { fontSize: "10px" }
                        }
                        title={
                          (frame.foldedQuietCount ?? 0) > 0
                            ? `Show all ${frame.totalThreadCount ?? frame.threadKeys.length} threads`
                            : `Focus active threads & fold ${frame.quietFoldableCount} older idle threads`
                        }
                      >
                        {(frame.foldedQuietCount ?? 0) > 0
                          ? `+${frame.foldedQuietCount} quiet`
                          : `Fold ${frame.quietFoldableCount} quiet`}
                      </button>
                    ) : null}
                    {(frame.attachedCount ?? 0) > 0 ? (
                      <span
                        className="rounded-full bg-background/70 px-1.5 py-0.5 font-mono text-[9px] text-muted-foreground"
                        title={`${frame.attachedCount} attached panels/terminals/previews inside this district`}
                      >
                        +{frame.attachedCount}
                      </span>
                    ) : null}
                    {isDropHover ? (
                      <span
                        className="rounded-full px-2 py-0.5 text-[10px] font-semibold text-white shadow"
                        style={{ backgroundColor: frame.color }}
                      >
                        Drop {draggingThreadKeys.length} → {frame.title}
                      </span>
                    ) : null}
                    {frame.kind === "group" && frame.groupId ? (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={() => openEditGroupModal(frame.groupId!)}
                        className="rounded-full p-1 text-muted-foreground/75 hover:bg-background/80 hover:text-foreground"
                        title={`Customize ${frame.title} (icon, color, name)`}
                      >
                        <PaletteIcon className="size-3" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={() => launchFromFrame(frame)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border/60 bg-background/75 px-2 py-0.5 text-[10px] font-medium text-muted-foreground hover:border-border hover:text-foreground"
                      title={`New thread in ${frame.title}`}
                    >
                      <PlusIcon className="size-3" />
                      New
                    </button>
                    {isTouchUi ? (
                      <button
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          openActionSheetAtCenter("frame", { frameId: frame.id });
                        }}
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full border border-border/60 bg-background/75 text-muted-foreground active:bg-accent active:text-foreground"
                        aria-label={`District actions for ${frame.title}`}
                      >
                        <MoreHorizontalIcon className="size-3.5" />
                      </button>
                    ) : null}
                      </>
                    )}
                  </div>
                </div>
                {!frame.collapsed && frame.kind === "subscriptions" ? (
                  <div
                    data-canvas-scroll
                    className="h-[calc(100%-44px)] overflow-y-auto overscroll-contain px-3 pb-3 pt-0.5 [scrollbar-width:thin]"
                  >
                    <div className="rounded-xl border border-border/60 bg-popover/90 p-2.5 shadow-xs">
                      <CompactSubscriptionQuotas
                        providers={quotaProviders}
                        showUsed={quotaShowUsed}
                        maxHeightClass="max-h-none"
                      />
                    </div>
                  </div>
                ) : !frame.collapsed && frame.threadKeys.length === 0 ? (
                  <div className="flex h-[calc(100%-44px)] items-center justify-center px-4 pb-3">
                    <div
                      className="flex h-full w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed px-3 text-center text-[11px] text-muted-foreground/80"
                      style={{
                        borderColor: `color-mix(in srgb, ${frame.color} 35%, transparent)`,
                      }}
                    >
                      <span>Drop threads here or click + New</span>
                    </div>
                  </div>
                ) : null}
                {!frame.collapsed ? (
                  <div
                    data-canvas-interactive
                    onPointerDown={(e) => {
                      if (spaceHeldRef.current || e.button !== 0) return;
                      e.stopPropagation();
                      dragRef.current = {
                        kind: "frame-resize",
                        frameId: frame.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origW: frame.rect.w,
                        origH: frame.rect.h,
                      };
                      stageRef.current?.setPointerCapture(e.pointerId);
                    }}
                    className="group/resize absolute bottom-0 right-0 flex size-6 cursor-nwse-resize items-end justify-end p-1.5"
                    title="Drag to resize district workspace"
                  >
                    <span
                      className="block size-2.5 rounded-br border-b-2 border-r-2 opacity-40 transition-opacity group-hover/resize:opacity-100"
                      style={{ borderColor: frame.color }}
                    />
                  </div>
                ) : null}

                {/* Mobile Tier 3 Semantic Zoom (< 35%): Translucent Bird's-Eye Island Banner (keeps cards softly visible underneath!) */}
                {mobileBirdseyeZoom ? (() => {
                  let fWorking = 0;
                  let fPending = 0;
                  for (const key of frame.threadKeys) {
                    const nd = layout.nodeByKey.get(key);
                    if (!nd) continue;
                    if (nd.thread.hasPendingApproval) fPending += 1;
                    else if (nd.thread.status === "working") fWorking += 1;
                  }
                  const safeZoom = Math.max(0.2, camera.zoom);
                  const titlePx = Math.round(Math.min(44, Math.max(24, 15 / safeZoom)));
                  const metaPx = Math.round(Math.min(26, Math.max(15, 10.5 / safeZoom)));
                  const iconPx = Math.round(Math.min(40, Math.max(22, 14 / safeZoom)));
                  const isCurrentIsland = currentMobileFrame?.id === frame.id;
                  const totalCount = frame.totalThreadCount ?? frame.threadKeys.length;
                  return (
                    <div
                      onClick={(ev) => {
                        ev.stopPropagation();
                        if (Date.now() - lastTouchPanEndedAtRef.current < 240) return;
                        if (Date.now() - lastLongPressAtRef.current < 450) return;
                        focusFrame(frame, { animated: true });
                      }}
                      className="absolute inset-0 z-30 flex cursor-pointer flex-col items-start justify-start overflow-hidden rounded-2xl border-2 p-4 transition-opacity"
                      style={{
                        borderColor: isCurrentIsland
                          ? frame.color
                          : `color-mix(in srgb, ${frame.color} 78%, transparent)`,
                        backgroundColor: `color-mix(in srgb, var(--popover) 28%, ${frame.color} 10%)`,
                        boxShadow: isCurrentIsland
                          ? `0 0 0 4px color-mix(in srgb, ${frame.color} 35%, transparent)`
                          : undefined,
                      }}
                    >
                      <div
                        className="flex max-w-full flex-col gap-2 rounded-2xl border px-4 py-3 shadow-xl backdrop-blur-md"
                        style={{
                          borderColor: `color-mix(in srgb, ${frame.color} 65%, transparent)`,
                          backgroundColor: `color-mix(in srgb, var(--popover) 90%, ${frame.color} 10%)`,
                        }}
                      >
                        <div
                          className="flex items-center gap-2.5 font-bold leading-tight"
                          style={{ color: frame.color, fontSize: `${titlePx}px` }}
                        >
                          {frame.kind === "subscriptions" ? (
                            <span
                              style={{ width: iconPx, height: iconPx }}
                              className="inline-flex shrink-0 items-center justify-center"
                            >
                              <GaugeIcon className="size-full" />
                            </span>
                          ) : frame.icon ? (
                            <span
                              style={{ width: iconPx, height: iconPx }}
                              className="inline-flex shrink-0 items-center justify-center"
                            >
                              <GroupIcon icon={frame.icon} className="size-full" />
                            </span>
                          ) : (
                            <span
                              className="shrink-0 rounded-full"
                              style={{
                                width: Math.round(iconPx * 0.6),
                                height: Math.round(iconPx * 0.6),
                                backgroundColor: frame.color,
                              }}
                            />
                          )}
                          <span className="line-clamp-2 break-words">{frame.title}</span>
                        </div>

                        <div
                          className="flex flex-wrap items-center gap-2 font-semibold"
                          style={{ fontSize: `${metaPx}px` }}
                        >
                          {frame.kind === "subscriptions" ? (
                            <>
                              {frame.subtitle ? (
                                <span className="rounded-full bg-background/85 px-2.5 py-0.5 text-foreground">
                                  {frame.subtitle}
                                </span>
                              ) : null}
                              <span className="rounded-full bg-background/70 px-2.5 py-0.5 text-muted-foreground">
                                {quotaProviders.length}{" "}
                                {quotaProviders.length === 1 ? "provider" : "providers"}
                              </span>
                            </>
                          ) : (
                            <>
                              <span className="rounded-full bg-background/85 px-2.5 py-0.5 text-foreground">
                                {totalCount} {totalCount === 1 ? "thread" : "threads"}
                              </span>
                              {fWorking > 0 ? (
                                <span className="rounded-full bg-emerald-500/25 px-2.5 py-0.5 text-emerald-300">
                                  {fWorking} working
                                </span>
                              ) : null}
                              {fPending > 0 ? (
                                <span className="rounded-full bg-amber-500/30 px-2.5 py-0.5 text-amber-300">
                                  {fPending} approval
                                </span>
                              ) : null}
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })() : null}
              </div>
            );
          })}

          {/* SVG Edges Layer */}
          <svg
            className="pointer-events-none absolute left-0 top-0 overflow-visible"
            width={1}
            height={1}
          >
            {layout.edges.map((edge) => {
              const from = layout.nodeByKey.get(edge.fromKey);
              const to = layout.nodeByKey.get(edge.toKey);
              if (!from || !to) return null;
              const fromLive = liveDragPositions[edge.fromKey];
              const toLive = liveDragPositions[edge.toKey];
              const fromRect = fromLive ? { ...from.rect, x: fromLive.x, y: fromLive.y } : from.rect;
              const toRect = toLive ? { ...to.rect, x: toLive.x, y: toLive.y } : to.rect;
              const { path, midX, midY } = computeEdgePath(fromRect, toRect);
              const isHighlighted =
                focusedKey === edge.fromKey ||
                focusedKey === edge.toKey ||
                selectedEdgeId === edge.id;
              const stroke =
                edge.kind === "remote"
                  ? "#f59e0b"
                  : edge.kind === "branch"
                    ? "#38bdf8"
                    : edge.kind === "conceptual"
                      ? "#a78bfa"
                      : "currentColor";
              const dashArray =
                edge.kind === "remote"
                  ? "6 4"
                  : edge.kind === "conceptual"
                    ? "3 4"
                    : undefined;
              return (
                <g key={edge.id}>
                  {edge.removableLinkId ? (
                    <path
                      d={path}
                      fill="none"
                      stroke="transparent"
                      strokeWidth={14}
                      className="pointer-events-auto cursor-pointer"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setSelectedEdgeId(selectedEdgeId === edge.id ? null : edge.id);
                      }}
                    />
                  ) : null}
                  <path
                    d={path}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={isHighlighted ? 2.4 : 1.7}
                    strokeDasharray={dashArray}
                    opacity={
                      edge.kind === "native"
                        ? isHighlighted
                          ? 0.65
                          : 0.32
                        : isHighlighted
                          ? 1
                          : 0.72
                    }
                  />
                  {edge.label ? (
                    <g transform={`translate(${midX}, ${midY})`}>
                      <rect
                        x={-Math.max(30, edge.label.length * 3.4 + 8)}
                        y={-9}
                        width={Math.max(60, edge.label.length * 6.8 + 16)}
                        height={18}
                        rx={9}
                        fill="var(--popover)"
                        stroke={stroke}
                        strokeOpacity={0.45}
                        strokeWidth={1}
                      />
                      <text
                        textAnchor="middle"
                        dominantBaseline="central"
                        fontSize={9.5}
                        fill={stroke}
                        className="font-mono"
                      >
                        {edge.label}
                      </text>
                    </g>
                  ) : null}
                </g>
              );
            })}
            {/* Tether edges linking attached Terminals, Notes, Web Previews, and Pinned Panels to their owning Thread Cards */}
            {(() => {
              const tethers: Array<{
                id: string;
                from: Rect;
                to: Rect;
                color: string;
              }> = [];
              const getLiveOwnerRect = (ownerKey: string): Rect | null => {
                const owner = layout.nodeByKey.get(ownerKey);
                if (!owner) return null;
                const live = liveDragPositions[ownerKey];
                return live ? { ...owner.rect, x: live.x, y: live.y } : owner.rect;
              };
              for (const term of persisted.terminals) {
                if (!term.ownerKey) continue;
                const ownerRect = getLiveOwnerRect(term.ownerKey);
                if (!ownerRect) continue;
                tethers.push({
                  id: `tether-term-${term.id}`,
                  from: ownerRect,
                  to: { x: ownerRect.x + term.x, y: ownerRect.y + term.y, w: term.w, h: term.h },
                  color: "#10b981",
                });
              }
              for (const note of persisted.notes) {
                if (!note.ownerKey) continue;
                const ownerRect = getLiveOwnerRect(note.ownerKey);
                if (!ownerRect) continue;
                tethers.push({
                  id: `tether-note-${note.id}`,
                  from: ownerRect,
                  to: { x: ownerRect.x + note.x, y: ownerRect.y + note.y, w: note.w, h: note.h },
                  color: "#f59e0b",
                });
              }
              for (const prev of persisted.previews) {
                if (!prev.ownerKey) continue;
                const ownerRect = getLiveOwnerRect(prev.ownerKey);
                if (!ownerRect) continue;
                tethers.push({
                  id: `tether-prev-${prev.id}`,
                  from: ownerRect,
                  to: { x: ownerRect.x + prev.x, y: ownerRect.y + prev.y, w: prev.w, h: prev.h },
                  color: "#0ea5e9",
                });
              }
              for (const pnl of persisted.pinnedPanels) {
                const ownerRect = getLiveOwnerRect(pnl.ownerKey);
                if (!ownerRect) continue;
                tethers.push({
                  id: `tether-pnl-${pnl.id}`,
                  from: ownerRect,
                  to: { x: ownerRect.x + pnl.x, y: ownerRect.y + pnl.y, w: pnl.w, h: pnl.h },
                  color:
                    pnl.kind === "session"
                      ? "#a78bfa"
                      : pnl.kind === "git"
                        ? "#38bdf8"
                        : "#10b981",
                });
              }
              return tethers.map((t) => {
                const { path } = computeEdgePath(t.from, t.to);
                return (
                  <path
                    key={t.id}
                    d={path}
                    fill="none"
                    stroke={t.color}
                    strokeWidth={1.6}
                    strokeDasharray="4 4"
                    opacity={0.72}
                  />
                );
              });
            })()}
            {/* Figma-style Smart Alignment Guides while dragging cards & panels */}
            {snapGuides.map((g, idx) =>
              g.axis === "x" ? (
                <line
                  key={`sg-x-${idx}`}
                  x1={g.pos}
                  y1={g.from}
                  x2={g.pos}
                  y2={g.to}
                  stroke="#ec4899"
                  strokeWidth={1.3 / Math.max(0.45, camera.zoom)}
                  strokeDasharray="4 3"
                  opacity={0.9}
                />
              ) : (
                <line
                  key={`sg-y-${idx}`}
                  x1={g.from}
                  y1={g.pos}
                  x2={g.to}
                  y2={g.pos}
                  stroke="#ec4899"
                  strokeWidth={1.3 / Math.max(0.45, camera.zoom)}
                  strokeDasharray="4 3"
                  opacity={0.9}
                />
              ),
            )}
          </svg>

          {/* Thread Cards Layer */}
          {layout.nodes.map((node) => {
            const { thread, pinned } = node;
            const livePos = liveDragPositions[thread.key];
            const rect = livePos ? { ...node.rect, x: livePos.x, y: livePos.y } : node.rect;
            const isFocused = focusedKey === thread.key;
            const isMultiSelected = selectedSet.has(thread.key);
            const isBeingDragged = draggingThreadKeys.includes(thread.key);
            const isConnectSource = connectFromKey === thread.key;
            const grpId = groupOfThread.get(thread.key);
            const grp = grpId ? groups.find((g) => g.id === grpId) : null;
            const cardLabelIds = effectiveLabelsOfThread.get(thread.key) ?? [];
            const cardLabels = cardLabelIds
              .map((lid) => labels.find((l) => l.id === lid))
              .filter((l): l is NonNullable<typeof l> => Boolean(l));
            const linkCount = linkedCountByKey.get(thread.key) ?? 0;
            const hint = keyToHint.get(thread.key);
            const providerEntry =
              thread.providerInstanceId
                ? providerEntriesByEnv
                    .get(thread.environmentId as EnvironmentId)
                    ?.get(thread.providerInstanceId as never) ?? null
                : null;

            return (
              <div
                key={thread.key}
                data-canvas-card={thread.key}
                data-canvas-interactive
                onPointerDown={(e) => {
                  if (e.pointerType === "touch" && !mobileTouchDragMode) return;
                  if (spaceHeldRef.current) return;
                  if (e.button !== 0) return;
                  if ((e.target as HTMLElement).closest("button")) return;
                  e.stopPropagation();
                  // Ctrl/Cmd/Shift+Click toggles multi-selection without starting a drag
                  if (e.ctrlKey || e.metaKey || e.shiftKey) {
                    setSelectedKeys((prev) =>
                      prev.includes(thread.key)
                        ? prev.filter((k) => k !== thread.key)
                        : [...prev, thread.key],
                    );
                    setFocusedKey(thread.key);
                    return;
                  }
                  setFocusedKey(thread.key);
                  const dragKeys =
                    isMultiSelected && selectedKeys.length > 1 ? selectedKeys : [thread.key];
                  const origPositions: Record<string, Point> = {};
                  const wasPinned: Record<string, boolean> = {};
                  for (const k of dragKeys) {
                    const nd = layout.nodeByKey.get(k);
                    if (nd) {
                      origPositions[k] = { x: nd.rect.x, y: nd.rect.y };
                      wasPinned[k] = nd.pinned;
                    }
                  }
                  dragRef.current = {
                    kind: "node",
                    threadKey: thread.key,
                    dragKeys,
                    originFrameId: node.frameId,
                    origPositions,
                    wasPinned,
                    startX: e.clientX,
                    startY: e.clientY,
                    moved: false,
                  };
                }}
                onClick={(e) => {
                  if ((e.target as HTMLElement).closest("button")) return;
                  e.stopPropagation();
                  if (e.ctrlKey || e.metaKey || e.shiftKey) return;
                  if (Date.now() - lastNodeDragEndedAtRef.current < 180) return;
                  if (Date.now() - lastTouchPanEndedAtRef.current < 240) return;
                  if (Date.now() - lastLongPressAtRef.current < 450) return;
                  if (dragRef.current?.kind === "node" && dragRef.current.moved) return;
                  if (connectFromKey) {
                    completeConnection(thread.key);
                    return;
                  }
                  setFocusedKey(thread.key);
                  openThreadInQuickView(thread);
                }}
                onContextMenu={(e) => stageContextMenu(e, "card", { threadKey: thread.key })}
                className={cn(
                  "group absolute flex flex-col justify-between rounded-xl border bg-popover/95 px-3 py-2.5 shadow-md transition-[opacity,box-shadow] cursor-pointer",
                  mobileBirdseyeZoom && "pointer-events-none opacity-65",
                  mobileClusterZoom &&
                    (thread.hasPendingApproval
                      ? "border-l-4 border-l-amber-400"
                      : thread.status === "working"
                        ? "border-l-4 border-l-emerald-400"
                        : thread.status === "settled"
                          ? "border-l-4 border-l-muted-foreground/35"
                          : "border-l-4 border-l-sky-400/70"),
                  isMultiSelected
                    ? "border-sky-400 ring-2 ring-sky-400/50 bg-sky-500/8 shadow-lg"
                    : isFocused
                      ? "border-primary ring-2 ring-primary/30 shadow-lg"
                      : thread.hasPendingApproval
                        ? "border-amber-400/65 hover:border-amber-400"
                        : "border-border/80 hover:border-foreground/30",
                  thread.hasPendingApproval && "z-10",
                  isBeingDragged && "z-30 opacity-92 shadow-2xl",
                  isConnectSource && "border-violet-400 ring-2 ring-violet-400/40",
                  connectFromKey &&
                    !isConnectSource &&
                    "hover:border-violet-400 hover:ring-2 hover:ring-violet-400/35",
                )}
                style={{
                  left: rect.x,
                  top: rect.y,
                  width: rect.w,
                  ...(thread.hasPendingApproval && !thread.isDemo
                    ? { minHeight: rect.h }
                    : { height: rect.h }),
                }}
              >
                {/* Selection checkmark badge */}
                {isMultiSelected ? (
                  <span className="pointer-events-none absolute -left-2 -top-2 z-20 flex size-5 items-center justify-center rounded-full bg-sky-400 text-slate-950 shadow">
                    <CheckIcon className="size-3 stroke-[3]" />
                  </span>
                ) : null}
                {/* Top row: Hint badge + Status + Title + Quick actions */}
                <div className="flex items-start gap-1.5">
                  {(hintMode || Boolean(connectFromKey)) && hint ? (
                    <span className="mt-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded border border-primary/70 bg-primary/15 px-1 font-mono text-[9.5px] font-bold text-primary">
                      {hint}
                    </span>
                  ) : null}
                  <span
                    className={cn(
                      "mt-1.5 size-2 shrink-0 rounded-full",
                      thread.hasPendingApproval
                        ? "bg-amber-400"
                        : thread.status === "working"
                          ? "animate-pulse bg-emerald-400"
                          : thread.status === "settled"
                            ? "bg-muted-foreground/35"
                            : "bg-muted-foreground/70",
                    )}
                    title={thread.hasPendingApproval ? "Needs input / approval" : thread.status}
                  />
                  <div className="min-w-0 flex-1">
                    <div
                      className={cn(
                        "line-clamp-2 font-semibold leading-snug text-foreground",
                        mobileClusterZoom ? "leading-tight" : "text-[12px]",
                      )}
                      style={
                        mobileClusterZoom
                          ? {
                              fontSize: `${Math.round(Math.min(20, Math.max(14, 9.2 / Math.max(0.35, camera.zoom))))}px`,
                            }
                          : undefined
                      }
                    >
                      {thread.title}
                    </div>
                  </div>
                  {mobileClusterZoom ? null : isTouchUi ? (
                    <button
                      type="button"
                      onPointerDown={(ev) => ev.stopPropagation()}
                      onClick={(ev) => {
                        ev.stopPropagation();
                        setFocusedKey(thread.key);
                        openActionSheetAtCenter("card", { threadKey: thread.key });
                      }}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded-lg text-muted-foreground active:bg-accent active:text-foreground"
                      aria-label={`Actions for ${thread.title}`}
                    >
                      <MoreHorizontalIcon className="size-4" />
                    </button>
                  ) : (
                  <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                    {pinned ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          unpinThreadSpot(thread.key);
                        }}
                        className="rounded p-0.5 text-primary hover:bg-accent"
                        title="Reset canvas position"
                      >
                        <PinOffIcon className="size-3" />
                      </button>
                    ) : null}
                    {thread.cwd && !thread.isDemo ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          openTerminalOnCanvas({
                            environmentId: thread.environmentId,
                            cwd: thread.cwd!,
                            label: `${thread.environmentLabel} · ${thread.projectName}`,
                            ownerKey: thread.key,
                          });
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-emerald-400"
                        title="Terminal here (real shell in thread folder)"
                      >
                        <TerminalIcon className="size-3" />
                      </button>
                    ) : null}
                    {!thread.isDemo ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          togglePinnedPanel(thread, "session");
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-violet-400"
                        title="Pin live Session output panel"
                      >
                        <FileTextIcon className="size-3" />
                      </button>
                    ) : null}
                    {thread.cwd && !thread.isDemo ? (
                      <button
                        type="button"
                        onClick={(ev) => {
                          ev.stopPropagation();
                          togglePinnedPanel(thread, "git");
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-sky-400"
                        title="Pin Git changes / diff panel"
                      >
                        <FileDiffIcon className="size-3" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleThreadWebPreview(thread);
                      }}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-sky-400"
                      title="Web preview for this thread"
                    >
                      <GlobeIcon className="size-3" />
                    </button>
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        toggleAttachedNote(thread);
                      }}
                      className={cn(
                        "rounded p-0.5 hover:bg-accent",
                        noteByOwnerKey.has(thread.key)
                          ? "text-amber-400"
                          : "text-muted-foreground hover:text-amber-400",
                      )}
                      title={noteByOwnerKey.has(thread.key) ? "Toggle attached note" : "Attach note (checklists & screenshots)"}
                    >
                      <StickyNoteIcon className="size-3" />
                    </button>
                    {(() => {
                      const prevSess = activePreviewSessions[`${thread.environmentId}:${thread.id}`];
                      const hasLiveBrowser = Boolean(
                        prevSess &&
                          Object.values(prevSess.sessions).some(
                            (tab) =>
                              !prevSess.suppressedTabIds.has(tab.tabId) &&
                              !prevSess.closingTabIds.has(tab.tabId),
                          ),
                      );
                      return hasLiveBrowser ? (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.stopPropagation();
                            togglePinnedPanel(thread, "browser");
                          }}
                          className="rounded p-0.5 text-emerald-400 hover:bg-emerald-500/20"
                          title="View live browser tab"
                        >
                          <MonitorIcon className="size-3" />
                        </button>
                      ) : null;
                    })()}
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.stopPropagation();
                        openThreadFull(thread);
                      }}
                      className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Open full thread (o)"
                    >
                      <ArrowUpRightIcon className="size-3.5" />
                    </button>
                  </div>
                  )}
                </div>

                {/* Bottom metadata row (simplified high-contrast pill in Tier 2 mobile cluster zoom) */}
                {mobileClusterZoom ? (
                  <div
                    className="flex items-center justify-between gap-1.5 text-muted-foreground"
                    style={{
                      fontSize: `${Math.round(Math.min(14, Math.max(11, 6.8 / Math.max(0.35, camera.zoom))))}px`,
                    }}
                  >
                    <span className="truncate rounded bg-secondary/85 px-1.5 py-0.5 font-mono text-foreground/90">
                      {thread.environmentLabel}
                    </span>
                    <div className="flex shrink-0 items-center gap-1.5">
                      {thread.hasPendingApproval ? (
                        <span className="rounded bg-amber-500/25 px-1.5 py-0.5 font-semibold text-amber-300">
                          Needs input
                        </span>
                      ) : thread.status === "working" ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-semibold text-emerald-300">
                          Working
                        </span>
                      ) : null}
                      {linkCount > 0 ? (
                        <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/20 px-1 py-0.5 text-violet-300">
                          <Link2Icon className="size-3" />
                          {linkCount}
                        </span>
                      ) : null}
                    </div>
                  </div>
                ) : (
                <div className="flex items-center justify-between gap-1.5 text-[10px] text-muted-foreground">
                  <div className="flex min-w-0 items-center gap-1">
                    {providerEntry ? (
                      <span className="inline-flex size-4 shrink-0 items-center justify-center">
                        <ProviderInstanceIcon
                          driverKind={providerEntry.driverKind}
                          displayName={providerEntry.displayName}
                          accentColor={providerEntry.accentColor}
                          acpRegistryAgentId={providerEntry.acpRegistryAgentId}
                          acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
                          className="size-3.5"
                        />
                      </span>
                    ) : (
                      <BotIcon className="size-3 shrink-0 opacity-70" />
                    )}
                    <span className="truncate rounded bg-secondary/80 px-1.5 py-0.5 font-mono text-[9.5px] text-foreground/85">
                      {thread.environmentLabel}
                    </span>
                    <span className="truncate">{thread.projectName}</span>
                    {cardLabels.slice(0, 1).map((lbl) => (
                      <span
                        key={lbl.id}
                        className="shrink-0 rounded-full border px-1.5 py-0 text-[8.5px] font-medium"
                        style={getLabelBadgeStyle(lbl.color)}
                      >
                        {lbl.name}
                      </span>
                    ))}
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {contextSubscribedKeys.has(thread.key) ? (
                      <CanvasCardContextBadge thread={thread} />
                    ) : null}
                    {noteByOwnerKey.has(thread.key) ? (
                      <span
                        className="size-1.5 rounded-full bg-amber-400"
                        title="Has attached note"
                      />
                    ) : null}
                    {thread.pinned ? (
                      <PinIcon className="size-2.5 text-amber-400" />
                    ) : null}
                    {grp ? (
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: grp.color }}
                        title={`Group: ${grp.name}`}
                      />
                    ) : null}
                    {linkCount > 0 ? (
                      <span
                        className="inline-flex items-center gap-0.5 rounded bg-violet-500/15 px-1 py-0 text-[9.5px] text-violet-300"
                        title={`${linkCount} linked threads (Tab to jump)`}
                      >
                        <Link2Icon className="size-2.5" />
                        {linkCount}
                      </span>
                    ) : null}
                    {thread.branch ? <GitBranchIcon className="size-2.5 opacity-60" /> : null}
                    <span className="font-mono text-[9.5px] opacity-75">
                      {formatRelativeShort(thread.updatedAtMs)}
                    </span>
                  </div>
                </div>
                )}

                {/* Inline 1-click Approve / Decline / Answer strip (mounted ONLY on pending cards!) */}
                {thread.hasPendingApproval && !thread.isDemo ? (
                  <CanvasCardInlineApproval
                    thread={thread}
                    onOpenQuickView={() => openThreadInQuickView(thread)}
                  />
                ) : null}

                {/* + Spoke / Conceptual Link Handle on right edge */}
                <button
                  type="button"
                  onClick={(ev) => {
                    ev.stopPropagation();
                    setFocusedKey(thread.key);
                    setContextMenu(null);
                    setPlusMenu({
                      threadKey: thread.key,
                      clientX: ev.clientX,
                      clientY: ev.clientY,
                    });
                  }}
                  className={cn(
                    "absolute -right-3 top-1/2 z-10 flex -translate-y-1/2 items-center justify-center rounded-full border border-sky-400/80 bg-card text-sky-400 shadow-md transition-all hover:scale-110 hover:bg-sky-400 hover:text-slate-950",
                    isTouchUi ? "size-7" : "size-6",
                    isFocused || plusMenu?.threadKey === thread.key
                      ? "opacity-100"
                      : "opacity-0 group-hover:opacity-100",
                  )}
                  title="Branch, link, or attach tools (+ / b)"
                >
                  <PlusIcon className="size-3.5" />
                </button>

                {/* Bottom-right card resize handle (t3-grid parity) */}
                <div
                  onPointerDown={(ev) => {
                    if (ev.button !== 0) return;
                    ev.stopPropagation();
                    dragRef.current = {
                      kind: "card-resize",
                      threadKey: thread.key,
                      startX: ev.clientX,
                      startY: ev.clientY,
                      origW: rect.w,
                      origH: rect.h,
                    };
                    stageRef.current?.setPointerCapture(ev.pointerId);
                  }}
                  className="absolute bottom-0 right-0 z-10 flex size-3.5 cursor-nwse-resize items-end justify-end p-0.5 text-muted-foreground/45 opacity-0 transition-opacity hover:text-foreground group-hover:opacity-100"
                  title="Drag to resize card"
                >
                  <svg viewBox="0 0 10 10" className="size-2">
                    <path d="M9 2L2 9M9 6L6 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </div>
              </div>
            );
          })}

          {/* Rich Sticky Notes Layer (standalone + per-thread attached w/ checklists & screenshots!) */}
          {persisted.notes.map((note) => {
            const ownerNode = note.ownerKey ? layout.nodeByKey.get(note.ownerKey) : null;
            if (note.ownerKey && !ownerNode) return null;
            const liveOwner = note.ownerKey ? liveDragPositions[note.ownerKey] : undefined;
            const baseX = ownerNode ? (liveOwner?.x ?? ownerNode.rect.x) : 0;
            const baseY = ownerNode ? (liveOwner?.y ?? ownerNode.rect.y) : 0;
            return (
              <CanvasRichNoteCard
                key={note.id}
                note={note}
                worldX={baseX + note.x}
                worldY={baseY + note.y}
                {...(ownerNode ? { ownerTitle: ownerNode.thread.title } : {})}
                onUpdate={(patch) =>
                  updatePersisted((prev) => ({
                    ...prev,
                    notes: prev.notes.map((n) => (n.id === note.id ? { ...n, ...patch } : n)),
                  }))
                }
                onDelete={() =>
                  updatePersisted((prev) => ({
                    ...prev,
                    notes: prev.notes.filter((n) => n.id !== note.id),
                  }))
                }
                onStartDrag={(e) => {
                  if (spaceHeldRef.current || e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "note",
                    id: note.id,
                    ownerBaseX: baseX,
                    ownerBaseY: baseY,
                    w: note.w,
                    h: note.h,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: note.x,
                    origY: note.y,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onStartResize={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "note-resize",
                    id: note.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: note.w,
                    origH: note.h,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
              />
            );
          })}

          {/* Web Previews Layer (standalone + per-thread attached with remembered URLs!) */}
          {persisted.previews.map((preview) => {
            const ownerNode = preview.ownerKey ? layout.nodeByKey.get(preview.ownerKey) : null;
            if (preview.ownerKey && !ownerNode) return null;
            const liveOwner = preview.ownerKey ? liveDragPositions[preview.ownerKey] : undefined;
            const baseX = ownerNode ? (liveOwner?.x ?? ownerNode.rect.x) : 0;
            const baseY = ownerNode ? (liveOwner?.y ?? ownerNode.rect.y) : 0;
            return (
              <CanvasWebPreviewCard
                key={preview.id}
                preview={preview}
                worldX={baseX + preview.x}
                worldY={baseY + preview.y}
                {...(ownerNode ? { ownerTitle: ownerNode.thread.title } : {})}
                isDraggingOrResizing={activePreviewDragId === preview.id}
                onUpdateUrl={(url) =>
                  updatePersisted((prev) => ({
                    ...prev,
                    previews: prev.previews.map((p) => (p.id === preview.id ? { ...p, url } : p)),
                    ...(preview.ownerKey
                      ? {
                          threadPreviewUrls: {
                            ...prev.threadPreviewUrls,
                            [preview.ownerKey]: url,
                          },
                        }
                      : {}),
                  }))
                }
                onDelete={() =>
                  updatePersisted((prev) => ({
                    ...prev,
                    previews: prev.previews.filter((p) => p.id !== preview.id),
                  }))
                }
                onStartDrag={(e) => {
                  if (spaceHeldRef.current || e.button !== 0) return;
                  e.stopPropagation();
                  setActivePreviewDragId(preview.id);
                  dragRef.current = {
                    kind: "preview",
                    id: preview.id,
                    ownerBaseX: baseX,
                    ownerBaseY: baseY,
                    w: preview.w,
                    h: preview.h,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: preview.x,
                    origY: preview.y,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onStartResize={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  setActivePreviewDragId(preview.id);
                  dragRef.current = {
                    kind: "preview-resize",
                    id: preview.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: preview.w,
                    origH: preview.h,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
              />
            );
          })}

          {/* Real Interactive PTY Terminals Layer (standalone + "Terminal here" attached!) */}
          {persisted.terminals.map((tile) => {
            const ownerNode = tile.ownerKey ? layout.nodeByKey.get(tile.ownerKey) : null;
            if (tile.ownerKey && !ownerNode) return null;
            const liveOwner = tile.ownerKey ? liveDragPositions[tile.ownerKey] : undefined;
            const baseX = ownerNode ? (liveOwner?.x ?? ownerNode.rect.x) : 0;
            const baseY = ownerNode ? (liveOwner?.y ?? ownerNode.rect.y) : 0;
            return (
              <CanvasTerminalPanel
                key={tile.id}
                tile={tile}
                worldX={baseX + tile.x}
                worldY={baseY + tile.y}
                shellTheme={persisted.shellTheme}
                onToggleShellTheme={() =>
                  updatePersisted((prev) => ({
                    ...prev,
                    shellTheme: prev.shellTheme === "dark" ? "light" : "dark",
                  }))
                }
                isDraggingOrResizing={activePreviewDragId === tile.id}
                onStartDrag={(e) => {
                  if (spaceHeldRef.current || e.button !== 0) return;
                  e.stopPropagation();
                  setActivePreviewDragId(tile.id);
                  dragRef.current = {
                    kind: "terminal",
                    id: tile.id,
                    ownerBaseX: baseX,
                    ownerBaseY: baseY,
                    w: tile.w,
                    h: tile.h,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: tile.x,
                    origY: tile.y,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onStartResize={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  setActivePreviewDragId(tile.id);
                  dragRef.current = {
                    kind: "terminal-resize",
                    id: tile.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: tile.w,
                    origH: tile.h,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onEndTerminal={() =>
                  updatePersisted((prev) => ({
                    ...prev,
                    terminals: prev.terminals.filter((t) => t.id !== tile.id),
                  }))
                }
              />
            );
          })}

          {/* Pinned Per-Thread Panels Layer (Session Output, Git Changes, Live Browser, Live Device) */}
          {persisted.pinnedPanels.map((panel) => {
            const ownerNode = layout.nodeByKey.get(panel.ownerKey);
            if (!ownerNode) return null;
            const liveOwner = liveDragPositions[panel.ownerKey];
            const baseX = liveOwner?.x ?? ownerNode.rect.x;
            const baseY = liveOwner?.y ?? ownerNode.rect.y;
            return (
              <CanvasPinnedPanelCard
                key={panel.id}
                panel={panel}
                thread={ownerNode.thread}
                worldX={baseX + panel.x}
                worldY={baseY + panel.y}
                onStartDrag={(e) => {
                  if (spaceHeldRef.current || e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "panel",
                    id: panel.id,
                    ownerBaseX: baseX,
                    ownerBaseY: baseY,
                    w: panel.w,
                    h: panel.h,
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: panel.x,
                    origY: panel.y,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onStartResize={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  dragRef.current = {
                    kind: "panel-resize",
                    id: panel.id,
                    startX: e.clientX,
                    startY: e.clientY,
                    origW: panel.w,
                    origH: panel.h,
                  };
                  stageRef.current?.setPointerCapture(e.pointerId);
                }}
                onClose={() =>
                  updatePersisted((prev) => ({
                    ...prev,
                    pinnedPanels: prev.pinnedPanels.filter((p) => p.id !== panel.id),
                  }))
                }
              />
            );
          })}
          {/* Marquee Box Selection Rectangle */}
          {marqueeWorldRect && (marqueeWorldRect.w > 3 || marqueeWorldRect.h > 3) ? (
            <div
              className="pointer-events-none absolute z-40 rounded-md border border-sky-400 bg-sky-400/12"
              style={{
                left: marqueeWorldRect.x,
                top: marqueeWorldRect.y,
                width: marqueeWorldRect.w,
                height: marqueeWorldRect.h,
              }}
            />
          ) : null}
        </div>

        {/* Floating Multi-Select Action Bar (Keynote / Figma style!) */}
        {selectedKeys.length > 0 ? (
          <div
            data-canvas-interactive
            className="absolute bottom-14 left-1/2 z-30 flex -translate-x-1/2 flex-wrap items-center gap-1.5 rounded-full border border-sky-400/50 bg-popover/95 px-3 py-1.5 text-[11px] shadow-2xl backdrop-blur"
          >
            <span className="inline-flex items-center gap-1.5 pr-1 font-semibold text-sky-400">
              <CheckIcon className="size-3.5" />
              {selectedKeys.length} selected
            </span>
            <button
              type="button"
              onClick={() => openAssembleGroupModal(selectedKeys)}
              className="inline-flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-[11px] font-semibold text-primary-foreground hover:opacity-92"
              title="Assemble selected threads into a new Group (Ctrl+G)"
            >
              <SparklesIcon className="size-3" />
              Create Group (Ctrl+G)
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setMoveSelectionDropdownOpen((v) => !v)}
                className="inline-flex items-center gap-1 rounded-full border border-border bg-card px-2.5 py-1 text-[11px] font-medium hover:bg-accent"
              >
                <LayersIcon className="size-3" />
                Move to Group
                <ChevronDownIcon className="size-3" />
              </button>
              {moveSelectionDropdownOpen ? (
                <div className="absolute bottom-9 left-0 z-50 w-56 rounded-xl border border-border bg-popover p-1.5 shadow-2xl">
                  <div className="max-h-56 space-y-0.5 overflow-y-auto">
                    {hierarchicalGroupOptions.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => moveThreadsToGroupAndSnap(selectedKeys, g.id, g.label)}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] hover:bg-accent"
                      >
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: g.dotColor }}
                        />
                        <span className="truncate">{g.label}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => moveThreadsToGroupAndSnap(selectedKeys, null, "Ungrouped")}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-accent"
                    >
                      Ungroup
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
            {selectedKeys.length >= 2 ? (
              <button
                type="button"
                onClick={() => interlinkThreadsHubSpoke(selectedKeys)}
                className="inline-flex items-center gap-1 rounded-full border border-violet-400/50 bg-violet-500/12 px-2.5 py-1 text-[11px] font-medium text-violet-300 hover:bg-violet-500/20"
                title="Draw hub-and-spoke conceptual links across selected threads"
              >
                <Link2Icon className="size-3" />
                Interlink
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setSelectedKeys([])}
              className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Clear selection (Esc)"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        ) : null}

        {/* Empty State */}
        {layout.nodes.length === 0 ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm font-medium text-muted-foreground">
              {liveOnly
                ? "No live threads right now"
                : "No threads match the active canvas filters"}
            </p>
            <div className="pointer-events-auto flex items-center gap-2">
              {liveOnly ? (
                <button
                  type="button"
                  onClick={() => setLiveOnly(false)}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  Show filtered threads
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setCanvasSyncSidebarFilters(false);
                    resetCanvasFilters();
                    setCanvasFilter("timeWindow", "all");
                  }}
                  className="rounded-full border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
                >
                  Show all threads
                </button>
              )}
              {defaultProjectTarget ? (
                <button
                  type="button"
                  onClick={() => void launchDraftInQuickView(defaultProjectTarget)}
                  className="inline-flex items-center gap-1 rounded-full bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-92"
                >
                  <PlusIcon className="size-3.5" />
                  New thread
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Selected Removable Edge Pill */}
        {selectedEdge && selectedEdge.removableLinkId ? (
          <div
            data-canvas-interactive
            className="absolute left-1/2 top-4 z-30 flex -translate-x-1/2 items-center gap-2 rounded-full border border-violet-400/50 bg-popover px-3 py-1.5 text-[11px] shadow-xl"
          >
            <Link2Icon className="size-3.5 text-violet-400" />
            <span>
              {threadByKey.get(selectedEdge.fromKey)?.title ?? "Thread"} →{" "}
              {threadByKey.get(selectedEdge.toKey)?.title ?? "Thread"}
            </span>
            <button
              type="button"
              onClick={() => {
                removeThreadLink(selectedEdge.removableLinkId!);
                setSelectedEdgeId(null);
              }}
              className="inline-flex items-center gap-1 rounded-full bg-destructive/20 px-2 py-0.5 text-[10.5px] font-medium text-destructive hover:bg-destructive/30"
            >
              <Unlink2Icon className="size-3" />
              Remove link
            </button>
            <button
              type="button"
              onClick={() => setSelectedEdgeId(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3" />
            </button>
          </div>
        ) : null}

        {/* Bottom Controls: Unified non-overlapping Mobile Dock vs Desktop Status/Shelf + Minimap/Zoom */}
        {isMobile ? (
          <div
            data-canvas-interactive
            className="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-20 flex items-center justify-between gap-2"
          >
            {/* Left cluster: Swipeable Island Pager (‹ District 2/5 ›) + optional Off-Canvas Shelf */}
            <div className="pointer-events-auto flex min-w-0 items-center gap-1.5">
              <div
                onTouchStart={(ev) => {
                  const t = ev.touches[0];
                  if (t) pagerTouchStartXRef.current = t.clientX;
                }}
                onTouchEnd={(ev) => {
                  const startX = pagerTouchStartXRef.current;
                  pagerTouchStartXRef.current = null;
                  const t = ev.changedTouches[0];
                  if (startX === null || !t || layout.frames.length < 2) return;
                  const dx = t.clientX - startX;
                  if (Math.abs(dx) >= 26) {
                    ev.preventDefault();
                    stepMobileIsland(dx < 0 ? 1 : -1);
                  }
                }}
                className="inline-flex h-9 max-w-[205px] items-center overflow-hidden rounded-full border border-border/75 bg-popover/94 text-[11.5px] font-medium text-foreground shadow-lg backdrop-blur"
              >
                {layout.frames.length >= 2 ? (
                  <button
                    type="button"
                    onClick={() => stepMobileIsland(-1)}
                    className="inline-flex h-full w-7 shrink-0 items-center justify-center text-muted-foreground active:bg-accent active:text-foreground"
                    aria-label="Previous island"
                  >
                    <ChevronLeftIcon className="size-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMobileSheet((cur) => (cur === "districts" ? null : "districts"))}
                  className={cn(
                    "inline-flex h-full min-w-0 flex-1 items-center gap-1.5 active:bg-accent",
                    layout.frames.length >= 2 ? "px-1.5" : "px-3",
                  )}
                  aria-label="Open District Atlas"
                >
                  <span
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: currentMobileFrame?.color ?? "var(--primary)" }}
                  />
                  <span className="truncate">
                    {currentMobileFrame
                      ? currentMobileFrame.title
                      : `${layout.frames.length || 1} ${layout.frames.length === 1 ? "district" : "districts"}`}
                  </span>
                  {layout.frames.length >= 2 ? (
                    <span className="shrink-0 font-mono text-[9.5px] text-muted-foreground">
                      {currentMobileFrameIndex + 1}/{layout.frames.length}
                    </span>
                  ) : (
                    <ChevronDownIcon className="size-3 shrink-0 opacity-70" />
                  )}
                </button>
                {layout.frames.length >= 2 ? (
                  <button
                    type="button"
                    onClick={() => stepMobileIsland(1)}
                    className="inline-flex h-full w-7 shrink-0 items-center justify-center text-muted-foreground active:bg-accent active:text-foreground"
                    aria-label="Next island"
                  >
                    <ChevronRightIcon className="size-3.5" />
                  </button>
                ) : null}
              </div>

              {shelfThreads.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setMobileSheet((cur) => (cur === "shelf" ? null : "shelf"))}
                  className="inline-flex h-9 shrink-0 items-center gap-1 rounded-full border border-border/75 bg-popover/94 px-2.5 text-[11px] font-medium text-muted-foreground shadow-lg backdrop-blur active:bg-accent active:text-foreground"
                >
                  <PinIcon className="size-3" />
                  <span>{shelfThreads.length}</span>
                </button>
              ) : null}
            </div>

            {/* Right cluster: Overview/Focus toggle + Compact Zoom capsule */}
            <div className="pointer-events-auto inline-flex h-9 shrink-0 items-center gap-0.5 rounded-full border border-border/75 bg-popover/94 px-1 text-[11px] shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={() => {
                  if (mobileBirdseyeZoom && currentMobileFrame) {
                    focusFrame(currentMobileFrame, { animated: true });
                  } else {
                    fitViewAnimated();
                  }
                }}
                className={cn(
                  "inline-flex h-7 items-center justify-center rounded-full px-1.5 text-[10.5px] font-medium transition-colors",
                  mobileBirdseyeZoom
                    ? "bg-primary/20 text-primary"
                    : "text-muted-foreground active:bg-accent active:text-foreground",
                )}
                aria-label={mobileBirdseyeZoom ? "Focus current island" : "Overview all islands"}
                title={mobileBirdseyeZoom ? "Zoom into island" : "Overview map"}
              >
                <Maximize2Icon className="size-3.5" />
              </button>
              <span className="h-3.5 w-px bg-border/80" />
              <button
                type="button"
                onClick={() => {
                  cancelCameraAnimation();
                  setCamera((p) => ({
                    ...p,
                    zoom: Math.max(CANVAS_MOBILE_MIN_ZOOM, p.zoom / 1.2),
                  }));
                }}
                className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground active:bg-accent active:text-foreground"
                aria-label="Zoom out"
              >
                <MinusIcon className="size-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (mobileBirdseyeZoom && currentMobileFrame) {
                    focusFrame(currentMobileFrame, { animated: true });
                  } else {
                    fitViewAnimated();
                  }
                }}
                className="min-w-9 rounded-full px-1 py-0.5 text-center font-mono text-[10.5px] font-medium text-foreground active:bg-accent"
                aria-label="Toggle overview and focus zoom"
              >
                {Math.round(camera.zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => {
                  cancelCameraAnimation();
                  setCamera((p) => ({
                    ...p,
                    zoom: Math.min(CANVAS_MAX_ZOOM, p.zoom * 1.2),
                  }));
                }}
                className="inline-flex size-7 items-center justify-center rounded-full text-muted-foreground active:bg-accent active:text-foreground"
                aria-label="Zoom in"
              >
                <PlusIcon className="size-3.5" />
              </button>
            </div>
          </div>
        ) : (
        <>
        {/* Bottom-Left Status + Off-Canvas Shelf */}
        <div
          data-canvas-interactive
          className="absolute bottom-3 left-3 z-20 flex max-w-[68%] flex-col items-start gap-2"
        >
          {shelfThreads.length > 0 ? (
            <div className="flex max-w-full flex-col rounded-xl border border-border/70 bg-popover/92 shadow-lg backdrop-blur">
              <button
                type="button"
                onClick={() => setShelfCollapsed((v) => !v)}
                className="flex items-center gap-1.5 px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground hover:text-foreground"
              >
                {shelfCollapsed ? (
                  <ChevronRightIcon className="size-3" />
                ) : (
                  <ChevronDownIcon className="size-3" />
                )}
                <span>Off-canvas shelf ({shelfThreads.length})</span>
              </button>
              {!shelfCollapsed ? (
                <div className="flex max-w-full items-center gap-1.5 overflow-x-auto px-2.5 pb-2 [scrollbar-width:none]">
                  {shelfThreads.slice(0, 12).map((t) => (
                    <div
                      key={t.key}
                      draggable
                      onDragStart={(ev) => {
                        setHoveredShelfChip(null);
                        ev.dataTransfer.setData("application/x-t3-shelf-thread", t.key);
                        ev.dataTransfer.effectAllowed = "move";
                      }}
                      onMouseEnter={(ev) => {
                        const rect = ev.currentTarget.getBoundingClientRect();
                        scheduleShelfHover(t.key, rect.left + rect.width / 2);
                      }}
                      onMouseLeave={scheduleShelfLeave}
                      className="inline-flex shrink-0 cursor-grab items-center gap-1 rounded-lg border border-border/70 bg-card px-2 py-1 text-[11px] hover:border-foreground/30 active:cursor-grabbing"
                      title="Drag onto canvas or click for Quick View"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredShelfChip(null);
                          openThreadInQuickView(t);
                        }}
                        className="max-w-36 truncate font-medium hover:text-primary"
                        title={`Quick view: ${t.title}`}
                      >
                        {t.title}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setHoveredShelfChip(null);
                          const el = stageRef.current;
                          const pt: Point = el
                            ? {
                                x: (el.clientWidth / 2 - camera.x) / camera.zoom - CARD_W / 2,
                                y: (el.clientHeight / 2 - camera.y) / camera.zoom - CARD_H / 2,
                              }
                            : { x: 100, y: 100 };
                          pinShelfThreadToCanvas(t.key, pt);
                        }}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Pin onto canvas (or drag chip onto canvas)"
                      >
                        <PinIcon className="size-3" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-2 rounded-full border border-border/70 bg-popover/90 px-3 py-1 text-[11px] text-muted-foreground shadow-md backdrop-blur">
            <span className="inline-flex items-center gap-1 font-medium text-foreground">
              <span
                className={cn(
                  "size-1.5 rounded-full",
                  workingCount > 0 ? "bg-emerald-400" : "bg-muted-foreground/50",
                )}
              />
              {workingCount} running
            </span>
            {needsInputThreads.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  const first = needsInputThreads[0];
                  if (first) {
                    setFocusedKey(first.key);
                    centerOnNode(first.key);
                    openThreadInQuickView(first);
                  }
                }}
                className="rounded-full bg-amber-500/20 px-2 py-0 text-[10.5px] font-semibold text-amber-400 hover:bg-amber-500/30"
              >
                {needsInputThreads.length} needs input
              </button>
            ) : null}
            <span>·</span>
            <span>
              {layout.nodes.length} cards · {layout.edges.length} links
            </span>
            <button
              type="button"
              onClick={() => setKbdHelpOpen((v) => !v)}
              className="ml-1 inline-flex items-center gap-1 rounded-full px-1.5 py-0 text-[10.5px] hover:bg-accent hover:text-foreground"
              title="Keyboard shortcuts (?)"
            >
              <KeyboardIcon className="size-3" />?
            </button>
          </div>
        </div>

        {/* Bottom-Right District Atlas Minimap + Zoom & Tidy Controls */}
        {(() => {
          const autoShowMinimap =
            persisted.mapSpread === "islands" ||
            layout.frames.length >= 2 ||
            layout.nodes.length >= 6 ||
            camera.zoom > 1.05 ||
            layout.bounds.w * camera.zoom > stageSize.w ||
            layout.bounds.h * camera.zoom > stageSize.h;
          const showMinimap = minimapOverride !== null ? minimapOverride : autoShowMinimap;
          const pinnedSpotCount =
            Object.keys(activePinnedSpots).length +
            Object.keys(activeFramePositions).length +
            Object.keys(activeFrameSizes).length;
          return (
            <div
              data-canvas-interactive
              className="absolute bottom-3 right-3 z-20 flex flex-col items-end gap-2"
            >
              {showMinimap && (layout.nodes.length > 0 || layout.frames.length > 0) ? (
                <CanvasMinimap
                  layout={layout}
                  notes={persisted.notes}
                  previews={persisted.previews}
                  terminals={persisted.terminals}
                  pinnedPanels={persisted.pinnedPanels}
                  quotasTile={persisted.quotasTile}
                  camera={camera}
                  viewportSize={stageSize}
                  focusedKey={focusedKey}
                  mapSpread={persisted.mapSpread}
                  modeLabel={
                    persisted.mode === "groups"
                      ? "Groups"
                      : persisted.mode === "projects"
                        ? "Projects"
                        : persisted.mode === "machines"
                          ? "Machines"
                          : persisted.mode === "status"
                            ? "Status"
                            : persisted.mode === "labels"
                              ? "Labels"
                              : "Canvas"
                  }
                  isFiltered={activeFilterCount > 0 || liveOnly}
                  onToggleMapSpread={(nextSpread) => {
                    updatePersisted((prev) => ({ ...prev, mapSpread: nextSpread }));
                    hasAutoFittedRef.current = false;
                    window.requestAnimationFrame(() => fitView());
                    flash(
                      nextSpread === "islands"
                        ? "Islands mode — districts spread out"
                        : "Compact overview mode",
                    );
                  }}
                  onFocusFrame={focusFrame}
                  onFitAll={fitView}
                  onPanToWorldPoint={panToWorldPoint}
                />
              ) : null}

              <div className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-popover/92 p-1 text-[11px] shadow-md backdrop-blur">
                <button
                  type="button"
                  onClick={() =>
                    setCamera((p) => ({ ...p, zoom: Math.max(0.28, p.zoom / 1.15) }))
                  }
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Zoom out (-)"
                >
                  <MinusIcon className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setCamera((p) => ({ ...p, zoom: 1 }))}
                  className="min-w-11 rounded-full px-1.5 py-0.5 text-center font-mono text-[10.5px] text-foreground hover:bg-accent"
                  title="Reset zoom (0)"
                >
                  {Math.round(camera.zoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setCamera((p) => ({ ...p, zoom: Math.min(2.2, p.zoom * 1.15) }))
                  }
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Zoom in (=)"
                >
                  <PlusIcon className="size-3.5" />
                </button>
                <span className="mx-0.5 h-3.5 w-px bg-border" />
                <button
                  type="button"
                  onClick={fitView}
                  className="rounded-full p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Fit graph (F)"
                >
                  <Maximize2Icon className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updatePersisted((prev) => ({
                      ...prev,
                      pinnedSpots: {
                        ...prev.pinnedSpots,
                        [prev.mode]: {},
                      },
                      framePositions: {
                        ...prev.framePositions,
                        [prev.mode]: {},
                      },
                      frameSizes: {
                        ...prev.frameSizes,
                        [prev.mode]: {},
                      },
                    }));
                    hasAutoFittedRef.current = false;
                    flash("Tidied canvas & districts");
                    window.requestAnimationFrame(() => fitView());
                  }}
                  className={cn(
                    "rounded-full p-1 transition-colors",
                    pinnedSpotCount > 0
                      ? "text-primary hover:bg-primary/15"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  title={
                    pinnedSpotCount > 0
                      ? `Tidy layout — snap ${pinnedSpotCount} loose cards back (Shift+F)`
                      : "Tidy layout & fit graph (Shift+F)"
                  }
                >
                  <LayoutGridIcon className="size-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setMinimapOverride(!showMinimap)}
                  className={cn(
                    "rounded-full p-1 transition-colors",
                    showMinimap
                      ? "bg-foreground/12 text-foreground"
                      : "text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  title="Toggle minimap (m)"
                >
                  <MapIcon className="size-3.5" />
                </button>
              </div>
            </div>
          );
        })()}
        </>
        )}

        {/* Off-Canvas Shelf Hover Preview Popover */}
        {!isMobile && hoveredShelfChip && !shelfCollapsed ? (() => {
          const hoveredThread = threadByKey.get(hoveredShelfChip.threadKey);
          if (!hoveredThread) return null;
          return (
            <CanvasShelfChipPreview
              thread={hoveredThread}
              anchorX={hoveredShelfChip.anchorX}
              onMouseEnter={cancelShelfLeave}
              onMouseLeave={scheduleShelfLeave}
              onQuickView={() => {
                setHoveredShelfChip(null);
                openThreadInQuickView(hoveredThread);
              }}
              onPinToCanvas={() => {
                setHoveredShelfChip(null);
                const el = stageRef.current;
                const pt: Point = el
                  ? {
                      x: (el.clientWidth / 2 - camera.x) / camera.zoom - CARD_W / 2,
                      y: (el.clientHeight / 2 - camera.y) / camera.zoom - CARD_H / 2,
                    }
                  : { x: 100, y: 100 };
                pinThreadToSpot(hoveredThread.key, pt);
                setFocusedKey(hoveredThread.key);
              }}
            />
          );
        })() : null}

        {/* Floating / Pinnable Git Diff Popover */}
        {gitDiffState ? (() => {
          const diffThread = threadByKey.get(gitDiffState.threadKey);
          if (!diffThread) return null;
          return (
            <CanvasGitDiffPopover
              thread={diffThread}
              anchor={gitDiffState.anchor}
              pinned={gitDiffState.pinned}
              onTogglePin={() =>
                setGitDiffState((prev) => (prev ? { ...prev, pinned: !prev.pinned } : null))
              }
              onOpenQuickView={() => {
                openThreadInQuickView(diffThread);
                if (!gitDiffState.pinned) setGitDiffState(null);
              }}
              onClose={() => setGitDiffState(null)}
            />
          );
        })() : null}

        {/* Keyboard Help Popover */}
        {kbdHelpOpen ? (
          <div
            data-canvas-interactive
            className="absolute bottom-14 left-3 z-30 w-80 rounded-xl border border-border bg-popover p-3 text-[11px] shadow-2xl"
          >
            <div className="mb-2 flex items-center justify-between font-semibold">
              <span>Canvas Keyboard Navigation</span>
              <button
                type="button"
                onClick={() => setKbdHelpOpen(false)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
            <div className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-muted-foreground">
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                ←↑↓→ / hjkl
              </kbd>
              <span>Spatial jump to nearest card</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Tab / Shift+Tab
              </kbd>
              <span>Cycle linked threads (hub ↔ spokes)</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                g → 1–9 / a–z
              </kbd>
              <span>Vimium-style instant card jump</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Enter / o
              </kbd>
              <span>Quick View / Open full thread</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                n / + / b
              </kbd>
              <span>New thread / Branch linked thread</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                c
              </kbd>
              <span>Connect conceptual link to another card</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                s / Shift+drag
              </kbd>
              <span>Marquee box-select cards · Ctrl+click toggles</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Ctrl+G
              </kbd>
              <span>Assemble selected threads into a new Group</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                2-finger / Space+drag
              </kbd>
              <span>Pan canvas in any direction (even in Select mode)</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                Pinch / Ctrl+scroll
              </kbd>
              <span>Zoom in &amp; out toward cursor</span>
              <kbd className="rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                / / f / Shift+F / m
              </kbd>
              <span>Search / Fit all / Tidy layout / Minimap</span>
            </div>
          </div>
        ) : null}
      </div>
      )}

      {/* Floating + Spoke Menu (Bottom Sheet on mobile, anchored popover on desktop) */}
      {plusMenu && plusThread ? (() => {
        const spokeItems = (
          <>
            {!isMobile ? (
              <div className="truncate px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                From “{plusThread.title}”
              </div>
            ) : null}
            <button
              type="button"
              onClick={() => branchFromThread(plusThread, true)}
              className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-accent sm:py-1.5"
            >
              <span className="text-[12px] font-semibold text-foreground sm:text-[11.5px]">
                + New linked thread (w/ context)
              </span>
              <span className="text-[10.5px] text-muted-foreground sm:text-[10px]">
                Full composer · attaches &lt;t3_context&gt; chip
              </span>
            </button>
            <button
              type="button"
              onClick={() => branchFromThread(plusThread, false)}
              className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-accent sm:py-1.5"
            >
              <span className="text-[12px] font-semibold text-foreground sm:text-[11.5px]">
                + New linked thread (fresh)
              </span>
              <span className="text-[10.5px] text-muted-foreground sm:text-[10px]">
                Inherits machine, project &amp; group
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPlusMenu(null);
                setConnectFromKey(plusThread.key);
                if (!isMobile) setHintMode(true);
              }}
              className="flex w-full flex-col rounded-lg px-2.5 py-2 text-left hover:bg-accent sm:py-1.5"
            >
              <span className="text-[12px] font-semibold text-violet-300 sm:text-[11.5px]">
                Link to existing thread…{isMobile ? "" : " (c)"}
              </span>
              <span className="text-[10.5px] text-muted-foreground sm:text-[10px]">
                Draw conceptual edge to any card
              </span>
            </button>

            <div className="my-1.5 h-px bg-border/60 sm:my-1" />
            <div className="px-2 py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
              Attach live panel (tethered)
            </div>
            {plusThread.cwd && !plusThread.isDemo ? (
              <button
                type="button"
                onClick={() =>
                  openTerminalOnCanvas({
                    environmentId: plusThread.environmentId,
                    cwd: plusThread.cwd!,
                    label: `${plusThread.environmentLabel} · ${plusThread.projectName}`,
                    ownerKey: plusThread.key,
                  })
                }
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-accent sm:py-1.5 sm:text-[11px]"
              >
                <TerminalIcon className="size-4 text-emerald-400 sm:size-3.5" />
                <span>Terminal here</span>
              </button>
            ) : null}
            {!plusThread.isDemo ? (
              <button
                type="button"
                onClick={() => togglePinnedPanel(plusThread, "session")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-accent sm:py-1.5 sm:text-[11px]"
              >
                <FileTextIcon className="size-4 text-violet-400 sm:size-3.5" />
                <span>Session output</span>
              </button>
            ) : null}
            {plusThread.cwd && !plusThread.isDemo ? (
              <button
                type="button"
                onClick={() => togglePinnedPanel(plusThread, "git")}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-accent sm:py-1.5 sm:text-[11px]"
              >
                <FileDiffIcon className="size-4 text-sky-400 sm:size-3.5" />
                <span>Git changes</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => toggleThreadWebPreview(plusThread)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-accent sm:py-1.5 sm:text-[11px]"
            >
              <GlobeIcon className="size-4 text-sky-400 sm:size-3.5" />
              <span>Web preview</span>
            </button>
            <button
              type="button"
              onClick={() => toggleAttachedNote(plusThread)}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[12px] hover:bg-accent sm:py-1.5 sm:text-[11px]"
            >
              <StickyNoteIcon className="size-4 text-amber-400 sm:size-3.5" />
              <span>
                {noteByOwnerKey.has(plusThread.key)
                  ? "Toggle attached note"
                  : "Attach note (checklist / image)"}
              </span>
            </button>
          </>
        );
        if (isMobile) {
          return (
            <CanvasBottomSheet
              title={`From “${plusThread.title}”`}
              subtitle={`${plusThread.environmentLabel} · ${plusThread.projectName}`}
              onClose={() => setPlusMenu(null)}
            >
              <div className="space-y-0.5">{spokeItems}</div>
            </CanvasBottomSheet>
          );
        }
        return (
          <div
            data-canvas-interactive
            className="fixed z-50 w-64 rounded-xl border border-sky-400/40 bg-popover p-1.5 shadow-2xl"
            style={{
              left: Math.min(window.innerWidth - 270, plusMenu.clientX + 8),
              top: Math.min(window.innerHeight - 230, plusMenu.clientY - 12),
            }}
          >
            {spokeItems}
          </div>
        );
      })() : null}

      {/* Floating Right-Click Context Menu (Bottom Sheet on mobile, anchored popover on desktop) */}
      {contextMenu ? (() => {
        const menuLeft = Math.min(window.innerWidth - 276, Math.max(8, contextMenu.clientX));
        const menuTop = Math.min(window.innerHeight - 340, Math.max(8, contextMenu.clientY));
        const maxHeight = Math.max(220, window.innerHeight - menuTop - 12);
        const ct = contextThread;
        const realRef =
          ct && !ct.isDemo
            ? scopeThreadRef(ct.environmentId as EnvironmentId, ct.id as ThreadId)
            : null;
        const ctGroupId = ct ? groupOfThread.get(ct.key) ?? null : null;
        const ctLabels = ct ? threadLabels[ct.key] ?? [] : [];

        const isMultiSelectionMenu =
          selectedKeys.length >= 2 &&
          (contextMenu.kind === "canvas" ||
            (contextMenu.kind === "card" &&
              Boolean(contextMenu.threadKey) &&
              selectedSet.has(contextMenu.threadKey!)));

        const mobileSheetTitle = isMultiSelectionMenu
          ? `${selectedKeys.length} threads selected`
          : contextMenu.kind === "card" && ct
            ? ct.title
            : contextMenu.kind === "frame" && contextFrame
              ? contextFrame.title
              : "Canvas Actions";
        const mobileSheetSubtitle =
          contextMenu.kind === "card" && ct
            ? `${ct.environmentLabel} · ${ct.projectName}`
            : contextMenu.kind === "frame" && contextFrame
              ? `${contextFrame.threadKeys.length} threads`
              : undefined;

        const menuContent = (
          <div
            data-canvas-interactive
            className={
              isMobile
                ? "space-y-0.5 text-[13px] text-popover-foreground [&_button]:py-2"
                : "fixed z-50 w-64 overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-1.5 text-[11.5px] text-popover-foreground shadow-2xl [scrollbar-width:thin]"
            }
            style={isMobile ? undefined : { left: menuLeft, top: menuTop, maxHeight }}
          >
            {isMultiSelectionMenu ? (
              <>
                <div className="border-b border-border/60 px-2 py-1 text-[10.5px] font-semibold text-sky-400">
                  {selectedKeys.length} threads selected
                </div>
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => openAssembleGroupModal(selectedKeys)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left font-semibold text-primary hover:bg-accent"
                  >
                    <SparklesIcon className="size-3.5" />
                    Assemble new Group… (Ctrl+G)
                  </button>
                  <button
                    type="button"
                    onClick={() => interlinkThreadsHubSpoke(selectedKeys)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-violet-300 hover:bg-accent"
                  >
                    <Link2Icon className="size-3.5" />
                    Interlink (hub &amp; spoke)
                  </button>
                </div>
                <div className="border-t border-border/60 px-2 py-1.5">
                  <div className="mb-1 text-[9.5px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Move {selectedKeys.length} threads to group
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {hierarchicalGroupOptions.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => moveThreadsToGroupAndSnap(selectedKeys, g.id, g.label)}
                        className="inline-flex items-center gap-1 rounded bg-muted/70 px-1.5 py-0.5 text-[10px] text-foreground/85 hover:bg-accent"
                      >
                        <span
                          className="size-1.5 rounded-full"
                          style={{ backgroundColor: g.dotColor }}
                        />
                        {g.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => moveThreadsToGroupAndSnap(selectedKeys, null, "Ungrouped")}
                      className="rounded bg-muted/70 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent"
                    >
                      Ungroup
                    </button>
                  </div>
                </div>
                <div className="border-t border-border/60 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      let count = 0;
                      for (const k of selectedKeys) {
                        const t = threadByKey.get(k);
                        if (!t || t.isDemo || t.pinned || t.status === "working" || t.hasPendingApproval) continue;
                        void settleThread(scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId));
                        count++;
                      }
                      flash(`Settled ${count} eligible threads`);
                      setSelectedKeys([]);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <CheckCircle2Icon className="size-3.5 text-muted-foreground" />
                    Settle selected
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      let count = 0;
                      for (const k of selectedKeys) {
                        const t = threadByKey.get(k);
                        if (!t || t.isDemo || t.pinned || t.status === "working" || t.hasPendingApproval) continue;
                        void archiveThread(scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId));
                        count++;
                      }
                      flash(`Archived ${count} eligible threads`);
                      setSelectedKeys([]);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ArchiveIcon className="size-3.5 text-muted-foreground" />
                    Archive selected
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unpinThreadSpots(selectedKeys);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <PinOffIcon className="size-3.5 text-muted-foreground" />
                    Reset canvas positions
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKeys([]);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-muted-foreground hover:bg-accent"
                  >
                    <XIcon className="size-3.5" />
                    Clear selection
                  </button>
                </div>
              </>
            ) : contextMenu.kind === "card" && ct ? (
              <>
                <div className="truncate border-b border-border/60 px-2 py-1 text-[10.5px] font-semibold text-muted-foreground">
                  {ct.title}
                </div>

                {/* Top Section: Canvas & Hub-and-Spoke Linking (kept right at top!) */}
                <div className="py-1">
                  <button
                    type="button"
                    onClick={() => openThreadInQuickView(ct)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <Maximize2Icon className="size-3.5 text-muted-foreground" />
                    Open Quick View (Enter)
                  </button>
                  <button
                    type="button"
                    onClick={() => openThreadFull(ct)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ArrowUpRightIcon className="size-3.5 text-muted-foreground" />
                    Open Full Thread (o)
                  </button>
                  <button
                    type="button"
                    onClick={() => branchFromThread(ct, true)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <PlusIcon className="size-3.5 text-sky-400" />
                    New linked thread (w/ context)
                  </button>
                  <button
                    type="button"
                    onClick={() => branchFromThread(ct, false)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <PlusIcon className="size-3.5 text-muted-foreground" />
                    New linked thread (fresh)
                  </button>
                  {ct.cwd && !ct.isDemo ? (
                    <button
                      type="button"
                      onClick={() =>
                        openTerminalOnCanvas({
                          environmentId: ct.environmentId,
                          cwd: ct.cwd!,
                          label: `${ct.environmentLabel} · ${ct.projectName}`,
                          ownerKey: ct.key,
                        })
                      }
                      className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                    >
                      <span className="flex items-center gap-2">
                        <TerminalIcon className="size-3.5 text-emerald-400" />
                        Terminal here
                      </span>
                      <span className="max-w-20 truncate font-mono text-[9.5px] text-muted-foreground">
                        {ct.projectName}
                      </span>
                    </button>
                  ) : null}
                  {!ct.isDemo ? (
                    <button
                      type="button"
                      onClick={() => togglePinnedPanel(ct, "session")}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                    >
                      <FileTextIcon className="size-3.5 text-violet-400" />
                      Session output
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => togglePinnedPanel(ct, "git")}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <FileDiffIcon className="size-3.5 text-sky-400" />
                    Git changes (pin panel)
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleThreadWebPreview(ct)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <GlobeIcon className="size-3.5 text-sky-400" />
                    Web preview
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleAttachedNote(ct)}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <StickyNoteIcon className="size-3.5 text-amber-400" />
                    {noteByOwnerKey.has(ct.key) ? "Toggle attached note" : "Attach note"}
                  </button>
                  {!ct.isDemo ? (
                    <>
                      <button
                        type="button"
                        onClick={() => togglePinnedPanel(ct, "browser")}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                      >
                        <MonitorIcon className="size-3.5 text-emerald-400" />
                        View browser tab
                      </button>
                      <button
                        type="button"
                        onClick={() => togglePinnedPanel(ct, "device")}
                        className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                      >
                        <SmartphoneIcon className="size-3.5 text-emerald-400" />
                        View device
                      </button>
                    </>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      setContextMenu(null);
                      setConnectFromKey(ct.key);
                      setHintMode(true);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <Link2Icon className="size-3.5 text-violet-400" />
                    Link to existing thread… (c)
                  </button>
                  {activePinnedSpots[ct.key] ? (
                    <button
                      type="button"
                      onClick={() => {
                        unpinThreadSpot(ct.key);
                        setContextMenu(null);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                    >
                      <PinOffIcon className="size-3.5 text-muted-foreground" />
                      Reset canvas position
                    </button>
                  ) : null}
                </div>

                {/* Section 2: Window & Triage (full sidebar parity) */}
                <div className="border-t border-border/60 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      openThreadFull(ct, true);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <PanelTopIcon className="size-3.5 text-muted-foreground" />
                    Open in Tab
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) popOutThread(realRef, m);
                      else flash("Pop out window (real threads on desktop)");
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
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
                      flash(ct.pinned ? "Unpinned thread" : "Pinned thread");
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <PinIcon className="size-3.5 text-muted-foreground" />
                    {ct.pinned ? "Unpin thread" : "Pin thread"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) {
                        void (
                          ct.status === "settled"
                            ? unsettleThread(realRef)
                            : settleThread(realRef)
                        );
                      } else {
                        cycleDemoThreadStatus(ct.key);
                      }
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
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

                {/* Section 3: Move to Group & Labels */}
                <div className="border-t border-border/60 py-1">
                  <div className="px-2 pt-1 pb-1">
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

                  {labels.length > 0 ? (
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
                                active
                                  ? "ring-1 ring-foreground/50"
                                  : "opacity-55 hover:opacity-90",
                              )}
                              style={{ backgroundColor: `${lbl.color}25`, color: lbl.color }}
                            >
                              {lbl.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ) : null}
                </div>

                {/* Section 4: Thread Management */}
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
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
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
                        flash("Regenerating title…");
                      }
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <RefreshCwIcon className="size-3.5 text-muted-foreground" />
                    Regenerate title
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) {
                        void markThreadUnread(realRef);
                        flash("Marked unread");
                      }
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <MailOpenIcon className="size-3.5 text-muted-foreground" />
                    Mark unread
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) openThreadWorkspaceDialog(realRef, "project-directory");
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <FolderInputIcon className="size-3.5 text-muted-foreground" />
                    Move to project…
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) openThreadHandoffDialog(realRef);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ArrowRightLeftIcon className="size-3.5 text-muted-foreground" />
                    Continue on another machine…
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      editCanvasFilter("environmentIds", [ct.environmentId]);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <FilterIcon className="size-3.5 text-muted-foreground" />
                    Filter by {ct.environmentLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) {
                        void setThreadAutoSettle(realRef, false);
                        flash("Disabled auto-settle");
                      }
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ClockIcon className="size-3.5 text-muted-foreground" />
                    Disable auto-settle
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(ct.id);
                      flash("Copied thread ID");
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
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
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                    Copy thread link
                  </button>
                </div>

                {/* Section 5: Archive & Delete */}
                <div className="border-t border-border/60 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef) void archiveThread(realRef);
                      else cycleDemoThreadStatus(ct.key);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left hover:bg-accent"
                  >
                    <ArchiveIcon className="size-3.5 text-muted-foreground" />
                    Archive thread
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (realRef && window.confirm(`Delete "${ct.title}"?`)) {
                        void deleteThread(realRef);
                      }
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2 py-1 text-left text-destructive hover:bg-destructive/15"
                  >
                    <Trash2Icon className="size-3.5" />
                    Delete
                  </button>
                </div>
              </>
            ) : contextMenu.kind === "frame" && contextFrame ? (
              <>
                <div className="truncate border-b border-border/60 px-2 py-1 text-[10px] font-semibold text-muted-foreground">
                  {contextFrame.title}
                </div>
                <div className="py-1">
                  {contextFrame.kind === "subscriptions" ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setContextMenu(null);
                          void refreshQuotasNow();
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                      >
                        <RefreshCwIcon className="size-3.5 text-primary" />
                        Refresh subscription quotas
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setContextMenu(null);
                          closeSurface();
                          void router.navigate({ to: "/usage" });
                        }}
                        className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                      >
                        <ArrowUpRightIcon className="size-3.5 text-muted-foreground" />
                        Open full Usage page
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setContextMenu(null);
                        launchFromFrame(contextFrame);
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                    >
                      <PlusIcon className="size-3.5 text-primary" />
                      New thread in {contextFrame.title}
                    </button>
                  )}
                  {contextFrame.kind === "group" && contextFrame.groupId ? (
                    <button
                      type="button"
                      onClick={() => openEditGroupModal(contextFrame.groupId!)}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                    >
                      <PaletteIcon className="size-3.5 text-muted-foreground" />
                      Customize group (icon &amp; color)…
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => {
                      focusFrame(contextFrame);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                  >
                    <Maximize2Icon className="size-3.5 text-muted-foreground" />
                    Zoom to district
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      unpinThreadSpots(contextFrame.threadKeys);
                      updatePersisted((prev) => {
                        const nextPos = { ...(prev.framePositions[prev.mode] ?? {}) };
                        const nextSize = { ...(prev.frameSizes[prev.mode] ?? {}) };
                        delete nextPos[contextFrame.id];
                        delete nextSize[contextFrame.id];
                        return {
                          ...prev,
                          framePositions: { ...prev.framePositions, [prev.mode]: nextPos },
                          frameSizes: { ...prev.frameSizes, [prev.mode]: nextSize },
                        };
                      });
                      setContextMenu(null);
                      flash(`Tidied ${contextFrame.title}`);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                  >
                    <LayoutGridIcon className="size-3.5 text-muted-foreground" />
                    Tidy district &amp; cards
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleFrameCollapsed(contextFrame.id);
                      setContextMenu(null);
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                  >
                    <ChevronDownIcon className="size-3.5 text-muted-foreground" />
                    {contextFrame.collapsed ? "Expand frame" : "Collapse frame"}
                  </button>
                </div>

                {/* Full Canvas Right-Click Parity inside District Frames */}
                <div className="my-1 h-px bg-border/60" />
                <button
                  type="button"
                  onClick={() => addStickyNote(contextMenu.worldPoint)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <StickyNoteIcon className="size-3.5 text-amber-400" />
                  Add sticky note
                </button>
                <button
                  type="button"
                  onClick={() => addWebPreview(contextMenu.worldPoint)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <GlobeIcon className="size-3.5 text-sky-400" />
                  Add web preview
                </button>
                <button
                  type="button"
                  onClick={() => toggleSubscriptionsIsland()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <GaugeIcon className="size-3.5 text-primary" />
                  {persisted.showSubscriptionsIsland
                    ? "Hide Subscriptions island"
                    : "Show Subscriptions island"}
                </button>

                {/* Cascading Terminal -> Machine -> Project / System root */}
                <div className="mt-0.5 rounded-lg border border-border/50 bg-muted/25 p-1">
                  <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                    <span className="inline-flex items-center gap-1">
                      <TerminalIcon className="size-3" />
                      Terminal here
                    </span>
                    {ctxTerminalEnvId ? (
                      <button
                        type="button"
                        onClick={() => setCtxTerminalEnvId(null)}
                        className="text-[9.5px] font-normal normal-case text-muted-foreground hover:text-foreground"
                      >
                        ← Machines
                      </button>
                    ) : null}
                  </div>
                  {!ctxTerminalEnvId ? (
                    <div className="space-y-0.5">
                      {projectsByEnv.map((env) => (
                        <button
                          key={env.environmentId}
                          type="button"
                          disabled={!env.connected}
                          onClick={() => setCtxTerminalEnvId(env.environmentId)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent disabled:opacity-45"
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                              )}
                            />
                            <span className="truncate font-medium">{env.label}</span>
                          </span>
                          <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    (() => {
                      const env = projectsByEnv.find((e) => e.environmentId === ctxTerminalEnvId);
                      if (!env) return null;
                      return (
                        <div className="max-h-36 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
                          {env.projects
                            .filter((p) => Boolean(p.workspaceRoot))
                            .map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  openTerminalOnCanvas({
                                    environmentId: env.environmentId,
                                    cwd: p.workspaceRoot!,
                                    label: `${env.label} · ${p.title}`,
                                    worldPt: contextMenu.worldPoint,
                                  })
                                }
                                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent"
                              >
                                <FolderIcon className="size-3 shrink-0 text-muted-foreground" />
                                <span className="truncate">{p.title}</span>
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() =>
                              openTerminalOnCanvas({
                                environmentId: env.environmentId,
                                cwd: "/",
                                label: `${env.label} · /`,
                                worldPt: contextMenu.worldPoint,
                              })
                            }
                            className="flex w-full items-center gap-1.5 rounded-md border-t border-border/50 px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <MonitorIcon className="size-3 shrink-0" />
                            <span>System root (/)</span>
                          </button>
                        </div>
                      );
                    })()
                  )}
                </div>

                <div className="my-1.5 h-px bg-border/60" />
                <button
                  type="button"
                  onClick={() => openAssembleGroupModal([])}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <LayersIcon className="size-3.5 text-sky-400" />
                  New group…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    openCommandPalette({ open: "add-project" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <FolderPlusIcon className="size-3.5 text-primary" />
                  Add project…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    fitView();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <Maximize2Icon className="size-3.5 text-muted-foreground" />
                    Fit canvas
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">F</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setCamera((prev) => ({ ...prev, zoom: 1 }));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <SearchIcon className="size-3.5 text-muted-foreground" />
                    Actual size (100%)
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">0</span>
                </button>
              </>
            ) : (
              <>
                <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  New thread here
                </div>
                <input
                  type="text"
                  value={ctxProjectFilter}
                  onChange={(e) => setCtxProjectFilter(e.target.value)}
                  placeholder="Filter machine / project…"
                  autoFocus
                  className="mb-1.5 h-7 w-full rounded-md border border-border bg-background px-2 text-[11px] outline-none focus:border-ring"
                />
                <div className="max-h-40 space-y-0.5 overflow-y-auto">
                  {filteredProjectsByEnv.map((env) =>
                    env.projects.map((p) => (
                      <button
                        key={`${env.environmentId}:${p.id}`}
                        type="button"
                        onClick={() =>
                          void launchDraftInQuickView({
                            environmentId: env.environmentId,
                            projectId: p.id,
                            environmentLabel: env.label,
                            projectName: p.title,
                            spawnPoint: contextMenu.worldPoint,
                          })
                        }
                        className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent"
                      >
                        <span className="truncate font-medium">{p.title}</span>
                        <span className="shrink-0 font-mono text-[9.5px] text-muted-foreground">
                          {env.label}
                        </span>
                      </button>
                    )),
                  )}
                </div>
                <div className="my-1.5 h-px bg-border/60" />
                <button
                  type="button"
                  onClick={() => openAssembleGroupModal([])}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <LayersIcon className="size-3.5 text-sky-400" />
                  New group…
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    openCommandPalette({ open: "add-project" });
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <FolderPlusIcon className="size-3.5 text-primary" />
                  Add project…
                </button>
                <button
                  type="button"
                  onClick={() => addStickyNote(contextMenu.worldPoint)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <StickyNoteIcon className="size-3.5 text-amber-400" />
                  Add sticky note
                </button>
                <button
                  type="button"
                  onClick={() => addWebPreview(contextMenu.worldPoint)}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <GlobeIcon className="size-3.5 text-sky-400" />
                  Add web preview
                </button>
                <button
                  type="button"
                  onClick={() => toggleSubscriptionsIsland()}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <GaugeIcon className="size-3.5 text-primary" />
                  {persisted.showSubscriptionsIsland
                    ? "Hide Subscriptions island"
                    : "Show Subscriptions island"}
                </button>

                {/* Cascading Terminal -> Machine -> Project / System root (t3-grid parity!) */}
                <div className="mt-0.5 rounded-lg border border-border/50 bg-muted/25 p-1">
                  <div className="flex items-center justify-between px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-400">
                    <span className="inline-flex items-center gap-1">
                      <TerminalIcon className="size-3" />
                      Terminal here
                    </span>
                    {ctxTerminalEnvId ? (
                      <button
                        type="button"
                        onClick={() => setCtxTerminalEnvId(null)}
                        className="text-[9.5px] font-normal normal-case text-muted-foreground hover:text-foreground"
                      >
                        ← Machines
                      </button>
                    ) : null}
                  </div>
                  {!ctxTerminalEnvId ? (
                    <div className="space-y-0.5">
                      {projectsByEnv.map((env) => (
                        <button
                          key={env.environmentId}
                          type="button"
                          disabled={!env.connected}
                          onClick={() => setCtxTerminalEnvId(env.environmentId)}
                          className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent disabled:opacity-45"
                        >
                          <span className="inline-flex min-w-0 items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 shrink-0 rounded-full",
                                env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                              )}
                            />
                            <span className="truncate font-medium">{env.label}</span>
                          </span>
                          <ChevronRightIcon className="size-3 shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  ) : (
                    (() => {
                      const env = projectsByEnv.find((e) => e.environmentId === ctxTerminalEnvId);
                      if (!env) return null;
                      return (
                        <div className="max-h-36 space-y-0.5 overflow-y-auto [scrollbar-width:thin]">
                          {env.projects
                            .filter((p) => Boolean(p.workspaceRoot))
                            .map((p) => (
                              <button
                                key={p.id}
                                type="button"
                                onClick={() =>
                                  openTerminalOnCanvas({
                                    environmentId: env.environmentId,
                                    cwd: p.workspaceRoot!,
                                    label: `${env.label} · ${p.title}`,
                                    worldPt: contextMenu.worldPoint,
                                  })
                                }
                                className="flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left text-[11px] hover:bg-accent"
                              >
                                <FolderIcon className="size-3 shrink-0 text-muted-foreground" />
                                <span className="truncate">{p.title}</span>
                              </button>
                            ))}
                          <button
                            type="button"
                            onClick={() =>
                              openTerminalOnCanvas({
                                environmentId: env.environmentId,
                                cwd: "/",
                                label: `${env.label} · /`,
                                worldPt: contextMenu.worldPoint,
                              })
                            }
                            className="flex w-full items-center gap-1.5 rounded-md border-t border-border/50 px-2 py-1 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                          >
                            <MonitorIcon className="size-3 shrink-0" />
                            <span>System root (/)</span>
                          </button>
                        </div>
                      );
                    })()
                  )}
                </div>

                <div className="my-1.5 h-px bg-border/60" />
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    fitView();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <Maximize2Icon className="size-3.5 text-muted-foreground" />
                    Fit canvas
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">F</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    setCamera((prev) => ({ ...prev, zoom: 1 }));
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1 text-left text-[11.5px] hover:bg-accent"
                >
                  <span className="flex items-center gap-2">
                    <SearchIcon className="size-3.5 text-muted-foreground" />
                    Actual size (100%)
                  </span>
                  <span className="font-mono text-[10px] text-muted-foreground">0</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMenu(null);
                    updatePersisted((prev) => ({
                      ...prev,
                      pinnedSpots: { ...prev.pinnedSpots, [prev.mode]: {} },
                      framePositions: { ...prev.framePositions, [prev.mode]: {} },
                      frameSizes: { ...prev.frameSizes, [prev.mode]: {} },
                    }));
                    hasAutoFittedRef.current = false;
                    flash("Tidied canvas & districts");
                    window.requestAnimationFrame(() => fitView());
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11.5px] hover:bg-accent"
                >
                  <LayoutGridIcon className="size-3.5 text-muted-foreground" />
                  Tidy all cards &amp; districts (Shift+F)
                </button>
              </>
            )}
          </div>
        );

        if (isMobile) {
          return (
            <CanvasBottomSheet
              title={mobileSheetTitle}
              subtitle={mobileSheetSubtitle}
              onClose={() => setContextMenu(null)}
            >
              {menuContent}
            </CanvasBottomSheet>
          );
        }
        return menuContent;
      })() : null}

      {/* Mobile Bottom Sheets (Arrange, New Thread, Machines, Usage, Create, More, Districts, Shelf) */}
      {isMobile && arrangeOpen ? (
        <CanvasBottomSheet
          title="Arrange Canvas"
          subtitle="Grouping, layout style, sort order & map spread"
          onClose={() => setArrangeOpen(false)}
        >
          <div className="space-y-4 text-[12px]">
            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Group frames by
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["groups", "Groups"],
                    ["projects", "Projects"],
                    ["machines", "Machines"],
                    ["status", "Status"],
                    ["labels", "Labels"],
                    ["flat", "Flat"],
                  ] as ReadonlyArray<readonly [CanvasLayoutMode, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      updatePersisted((prev) => ({
                        ...prev,
                        mode: id,
                        pinnedSpots: { ...prev.pinnedSpots, [id]: {} },
                      }));
                      hasAutoFittedRef.current = false;
                      window.requestAnimationFrame(() => fitView());
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-[12px] font-medium transition-colors",
                      persisted.mode === id
                        ? "border-primary/60 bg-primary/15 text-foreground"
                        : "border-border/60 text-muted-foreground active:bg-accent",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Thread arrangement
              </div>
              <div className="space-y-1.5">
                {(
                  [
                    ["auto", "Auto (Tree + Grid)", "Hub-and-spoke trees + compact grids"],
                    ["columns", "Kanban Columns", "Side-by-side vertical swimlanes"],
                    ["grid", "Compact Grid", "Even aligned rows & columns"],
                    ["radial", "Hub & Spoke (Radial)", "Linked hubs centered with fanned spokes"],
                    ["timeline", "Timeline", "Chronological left-to-right flow"],
                  ] as ReadonlyArray<readonly [CanvasArrangement, string, string]>
                ).map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      updatePersisted((prev) => ({
                        ...prev,
                        arrangement: id,
                        pinnedSpots: { ...prev.pinnedSpots, [prev.mode]: {} },
                      }));
                      hasAutoFittedRef.current = false;
                      window.requestAnimationFrame(() => fitView());
                      flash(`Arranged: ${title}`);
                    }}
                    className={cn(
                      "flex w-full flex-col rounded-xl border px-3 py-2 text-left transition-colors",
                      persisted.arrangement === id
                        ? "border-primary/60 bg-primary/12 text-foreground"
                        : "border-border/60 text-foreground/90 active:bg-accent",
                    )}
                  >
                    <span className="text-[12.5px] font-medium">{title}</span>
                    <span className="text-[10.5px] text-muted-foreground">{desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Sort inside frames
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    ["recent", "Recent"],
                    ["status", "Priority"],
                    ["alpha", "A–Z"],
                  ] as ReadonlyArray<readonly [CanvasSortOrder, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      updatePersisted((prev) => ({
                        ...prev,
                        sortOrder: id,
                        pinnedSpots: { ...prev.pinnedSpots, [prev.mode]: {} },
                      }));
                      flash(`Sorted by ${label}`);
                    }}
                    className={cn(
                      "rounded-lg border px-2.5 py-2 text-[12px] font-medium transition-colors",
                      persisted.sortOrder === id
                        ? "border-primary/60 bg-primary/15 text-foreground"
                        : "border-border/60 text-muted-foreground active:bg-accent",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Map spread
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    ["compact", "Compact", "Tight single-screen overview"],
                    ["islands", "Islands", "Spacious draggable districts"],
                  ] as ReadonlyArray<readonly [CanvasMapSpread, string, string]>
                ).map(([id, title, desc]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      updatePersisted((prev) => ({ ...prev, mapSpread: id }));
                      hasAutoFittedRef.current = false;
                      window.requestAnimationFrame(() => fitView());
                      flash(id === "islands" ? "Islands mode" : "Compact overview mode");
                    }}
                    className={cn(
                      "flex flex-col rounded-xl border px-3 py-2 text-left transition-colors",
                      persisted.mapSpread === id
                        ? "border-primary/60 bg-primary/15 text-foreground"
                        : "border-border/60 text-muted-foreground active:bg-accent",
                    )}
                  >
                    <span className="text-[12.5px] font-medium">{title}</span>
                    <span className="text-[10px] text-muted-foreground">{desc}</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </CanvasBottomSheet>
      ) : null}

      {isMobile && newThreadMenuOpen ? (
        <CanvasBottomSheet
          title="New Thread"
          subtitle="Choose a project to open in Quick View"
          onClose={() => setNewThreadMenuOpen(false)}
        >
          <div className="space-y-2.5">
            <div className="flex items-center gap-2">
              <LayersIcon className="size-4 shrink-0 text-muted-foreground" />
              <select
                value={newThreadGroupId}
                onChange={(e) => setNewThreadGroupId(e.target.value)}
                className="h-9 flex-1 rounded-lg border border-border bg-background px-2.5 text-[12.5px] text-foreground outline-none"
              >
                <option value="">No group (assign later)</option>
                {hierarchicalGroupOptions.map((g) => (
                  <option key={g.id} value={g.id}>
                    Group: {g.label}
                  </option>
                ))}
              </select>
            </div>
            <input
              type="text"
              value={newThreadFilter}
              onChange={(e) => setNewThreadFilter(e.target.value)}
              placeholder="Filter machine or project…"
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-[12.5px] text-foreground placeholder:text-muted-foreground outline-none focus:border-ring"
            />
            <div className="space-y-2.5">
              {filteredProjectsByEnv.length === 0 ? (
                <p className="py-4 text-center text-[12px] text-muted-foreground">
                  No matching projects found.
                </p>
              ) : (
                filteredProjectsByEnv.map((env) => (
                  <div key={env.environmentId}>
                    <div className="mb-1 flex items-center gap-1.5 px-1 text-[10.5px] font-semibold uppercase tracking-wide text-muted-foreground">
                      <span
                        className={cn(
                          "size-1.5 rounded-full",
                          env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                        )}
                      />
                      <span>{env.label}</span>
                    </div>
                    <div className="space-y-1">
                      {env.projects.map((p) => (
                        <button
                          key={`${env.environmentId}:${p.id}`}
                          type="button"
                          onClick={() =>
                            void launchDraftInQuickView({
                              environmentId: env.environmentId,
                              projectId: p.id,
                              environmentLabel: env.label,
                              projectName: p.title,
                              groupId: newThreadGroupId || null,
                            })
                          }
                          className="flex w-full items-center justify-between gap-2 rounded-xl border border-border/50 bg-card/60 px-3 py-2.5 text-left text-[12.5px] active:bg-accent"
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <FolderIcon className="size-4 shrink-0 text-muted-foreground" />
                            <span className="truncate font-medium">{p.title}</span>
                          </span>
                          <ArrowUpRightIcon className="size-4 shrink-0 text-muted-foreground" />
                        </button>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="border-t border-border/60 pt-2">
              <button
                type="button"
                onClick={() => {
                  setNewThreadMenuOpen(false);
                  openCommandPalette({ open: "add-project" });
                }}
                className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-[12.5px] font-medium text-foreground active:bg-accent"
              >
                <FolderPlusIcon className="size-4 text-primary" />
                <span>Add project / repository…</span>
              </button>
            </div>
          </div>
        </CanvasBottomSheet>
      ) : null}

      {isMobile && machinesOpen ? (
        <CanvasBottomSheet
          title="Machines & Live Headroom"
          subtitle={`${onlineCount}/${environments.length} online — tap to filter`}
          onClose={() => setMachinesOpen(false)}
        >
          <CanvasMachinesPopover
            asSheet
            environments={environments}
            allThreads={allThreads}
            filteredEnvIds={activeFilters.environmentIds}
            onToggleEnvFilter={(envId) => {
              if (canvasSyncSidebarFilters) setCanvasSyncSidebarFilters(false);
              toggleCanvasArrayFilter("environmentIds", envId);
            }}
            onClose={() => setMachinesOpen(false)}
          />
        </CanvasBottomSheet>
      ) : null}

      {isMobile && usageOpen ? (
        <CanvasBottomSheet
          title="Usage & Subscription Quotas"
          onClose={() => setUsageOpen(false)}
        >
          <CanvasUsagePopover
            asSheet
            quotasPinned={persisted.showSubscriptionsIsland}
            onTogglePinQuotas={() => toggleSubscriptionsIsland()}
            onOpenFullUsage={() => {
              setUsageOpen(false);
              closeSurface();
              void router.navigate({ to: "/usage" });
            }}
            onClose={() => setUsageOpen(false)}
          />
        </CanvasBottomSheet>
      ) : null}

      {isMobile && mobileSheet === "create" ? (
        <CanvasBottomSheet
          title="Add to Canvas"
          onClose={() => setMobileSheet(null)}
        >
          <div className="space-y-1.5 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                setNewThreadMenuOpen(true);
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-primary/40 bg-primary/10 px-3.5 py-3 text-left font-semibold text-foreground active:bg-primary/20"
            >
              <PlusIcon className="size-4 text-primary" />
              <div>
                <div>New thread</div>
                <div className="text-[11px] font-normal text-muted-foreground">
                  Launch a thread on any machine &amp; project
                </div>
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                openAssembleGroupModal([]);
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left font-medium active:bg-accent"
            >
              <LayersIcon className="size-4 text-sky-400" />
              <span>New group / district…</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                openCommandPalette({ open: "add-project" });
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left font-medium active:bg-accent"
            >
              <FolderPlusIcon className="size-4 text-primary" />
              <span>Add project / repository…</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                addStickyNote();
                if (mobileView === "list") setMobileView("map");
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left font-medium active:bg-accent"
            >
              <StickyNoteIcon className="size-4 text-amber-400" />
              <span>Sticky note (checklist / image)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                addWebPreview();
                if (mobileView === "list") setMobileView("map");
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left font-medium active:bg-accent"
            >
              <GlobeIcon className="size-4 text-sky-400" />
              <span>Web preview (localhost / URL)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                openActionSheetAtCenter("canvas");
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left font-medium active:bg-accent"
            >
              <TerminalIcon className="size-4 text-emerald-400" />
              <span>Terminal here (choose machine)…</span>
            </button>
          </div>
        </CanvasBottomSheet>
      ) : null}

      {isMobile && mobileSheet === "more" ? (
        <CanvasBottomSheet
          title="Canvas Tools"
          subtitle={`${workingCount} running · ${layout.nodes.length} cards · ${layout.edges.length} links`}
          onClose={() => setMobileSheet(null)}
        >
          <div className="space-y-1.5 text-[13px]">
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                setArrangeOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left active:bg-accent"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <SlidersHorizontalIcon className="size-4 text-primary" />
                Arrange &amp; Grouping
              </span>
              <span className="text-[11px] text-muted-foreground">
                {canvasModeLabel} · {persisted.mapSpread === "islands" ? "Islands" : "Compact"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                setMachinesOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left active:bg-accent"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <MonitorIcon className="size-4 text-emerald-400" />
                Machines &amp; Headroom
              </span>
              <span className="font-mono text-[11px] text-muted-foreground">
                {onlineCount}/{environments.length} online
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                setUsageOpen(true);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left active:bg-accent"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <GaugeIcon className="size-4 text-primary" />
                Usage &amp; Subscription Quotas
              </span>
              {quotaBottleneck ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold",
                    quotaBottleneck.severity === "locked"
                      ? "bg-rose-500/20 text-rose-300"
                      : quotaBottleneck.severity === "low" ||
                          quotaBottleneck.severity === "overPace"
                        ? "bg-amber-500/20 text-amber-300"
                        : "bg-secondary text-foreground",
                  )}
                >
                  {Math.round(
                    usageLimitDisplayPercent(quotaBottleneck.tightestRemaining, quotaShowUsed),
                  )}
                  %
                </span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => setCanvasSyncSidebarFilters(!canvasSyncSidebarFilters)}
              className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left active:bg-accent"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <Link2Icon className="size-4 text-sky-400" />
                Sync Sidebar Filters
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                  canvasSyncSidebarFilters
                    ? "bg-sky-500/20 text-sky-300"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {canvasSyncSidebarFilters ? "On" : "Off"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMobileTouchDragMode((v) => {
                  const next = !v;
                  flash(
                    next
                      ? "Move mode ON — drag cards & districts"
                      : "Pan mode — swipe anywhere to pan",
                  );
                  return next;
                });
                setMobileSheet(null);
              }}
              className="flex w-full items-center justify-between rounded-xl border border-border/60 bg-card/70 px-3.5 py-2.5 text-left active:bg-accent"
            >
              <span className="flex items-center gap-2.5 font-medium">
                <MoveIcon className="size-4 text-violet-400" />
                Touch Drag Cards &amp; Districts
              </span>
              <span
                className={cn(
                  "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                  mobileTouchDragMode
                    ? "bg-sky-500/20 text-sky-300"
                    : "bg-secondary text-muted-foreground",
                )}
              >
                {mobileTouchDragMode ? "On" : "Off"}
              </span>
            </button>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setMobileSheet(null);
                  setMobileView("map");
                  window.requestAnimationFrame(() => fitView());
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border/60 bg-card/70 px-3 py-2.5 text-[12px] font-medium active:bg-accent"
              >
                <Maximize2Icon className="size-3.5" />
                Fit canvas
              </button>
              <button
                type="button"
                onClick={() => {
                  setMobileSheet(null);
                  setMobileView("map");
                  tidyCanvasLayout();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-border/60 bg-card/70 px-3 py-2.5 text-[12px] font-medium active:bg-accent"
              >
                <LayoutGridIcon className="size-3.5" />
                Tidy layout
              </button>
            </div>
          </div>
        </CanvasBottomSheet>
      ) : null}

      {isMobile && mobileSheet === "districts" ? (
        <CanvasBottomSheet
          title="District Atlas"
          subtitle="Tap a district or drag the radar to jump"
          headerRight={
            <button
              type="button"
              onClick={() => {
                setMobileSheet(null);
                tidyCanvasLayout();
              }}
              className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-background px-2.5 py-1 text-[10.5px] font-medium text-muted-foreground active:bg-accent"
            >
              <LayoutGridIcon className="size-3" />
              Tidy
            </button>
          }
          onClose={() => setMobileSheet(null)}
        >
          <CanvasMinimap
            asSheet
            mapWidth={Math.min(340, Math.max(240, (stageSize.w || 360) - 48))}
            mapHeight={148}
            layout={layout}
            notes={persisted.notes}
            previews={persisted.previews}
            terminals={persisted.terminals}
            pinnedPanels={persisted.pinnedPanels}
            quotasTile={persisted.quotasTile}
            camera={camera}
            viewportSize={stageSize}
            focusedKey={focusedKey}
            mapSpread={persisted.mapSpread}
            modeLabel={canvasModeLabel}
            isFiltered={activeFilterCount > 0 || liveOnly}
            onToggleMapSpread={(nextSpread) => {
              updatePersisted((prev) => ({ ...prev, mapSpread: nextSpread }));
              hasAutoFittedRef.current = false;
              window.requestAnimationFrame(() => fitView());
              flash(
                nextSpread === "islands"
                  ? "Islands mode — districts spread out"
                  : "Compact overview mode",
              );
            }}
            onFocusFrame={(frame) => {
              setMobileSheet(null);
              focusFrame(frame, { animated: true });
            }}
            onFitAll={() => {
              setMobileSheet(null);
              fitViewAnimated();
            }}
            onPanToWorldPoint={panToWorldPoint}
          />
        </CanvasBottomSheet>
      ) : null}

      {isMobile && mobileSheet === "shelf" ? (
        <CanvasBottomSheet
          title={`Off-Canvas Shelf (${shelfThreads.length})`}
          subtitle="Tap a thread for Quick View or pin it onto the map"
          onClose={() => setMobileSheet(null)}
        >
          <div className="space-y-1.5">
            {shelfThreads.slice(0, 30).map((t) => (
              <div
                key={t.key}
                className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-card/80 px-3 py-2.5"
              >
                <button
                  type="button"
                  onClick={() => {
                    setMobileSheet(null);
                    openThreadInQuickView(t);
                  }}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="truncate text-[12.5px] font-medium text-foreground">
                    {t.title}
                  </div>
                  <div className="truncate text-[10.5px] text-muted-foreground">
                    {t.environmentLabel} · {t.projectName}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const el = stageRef.current;
                    const pt: Point = el
                      ? {
                          x: (el.clientWidth / 2 - camera.x) / camera.zoom - CARD_W / 2,
                          y: (el.clientHeight / 2 - camera.y) / camera.zoom - CARD_H / 2,
                        }
                      : { x: 100, y: 100 };
                    pinShelfThreadToCanvas(t.key, pt);
                    setMobileSheet(null);
                  }}
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background px-2.5 text-[11px] font-medium text-foreground active:bg-accent"
                >
                  <PinIcon className="size-3" />
                  Pin
                </button>
              </div>
            ))}
          </div>
        </CanvasBottomSheet>
      ) : null}

      {/* Assemble / Customize Group Modal (Presentation-style icon + color + name!) */}
      {groupModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setGroupModal(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = groupModal.name.trim();
              if (!trimmed) return;
              if (groupModal.mode === "create") {
                const newId = createGroup(trimmed, groupModal.parentGroupId || null, {
                  color: groupModal.color,
                  icon: groupModal.icon,
                });
                if (newId && groupModal.threadKeys.length > 0) {
                  moveThreadsToGroupAndSnap(groupModal.threadKeys, newId, trimmed);
                } else if (newId) {
                  setSessionEmptyGroupIds((prev) =>
                    prev.includes(newId) ? prev : [...prev, newId],
                  );
                  flash(`Created group "${trimmed}"`);
                  hasAutoFittedRef.current = false;
                  window.requestAnimationFrame(() => fitView());
                }
                if (persisted.mode !== "groups") {
                  updatePersisted((prev) => ({ ...prev, mode: "groups" }));
                  hasAutoFittedRef.current = false;
                }
              } else if (groupModal.editGroupId) {
                updateGroupAppearance(groupModal.editGroupId, {
                  name: trimmed,
                  color: groupModal.color,
                  icon: groupModal.icon || null,
                });
                flash(`Updated group "${trimmed}"`);
              }
              setGroupModal(null);
            }}
            className="w-full max-w-md rounded-2xl border border-border bg-popover p-4 shadow-2xl"
          >
            <div className="mb-3 flex items-center justify-between">
              <div className="text-xs font-semibold text-foreground">
                {groupModal.mode === "create"
                  ? groupModal.threadKeys.length > 0
                    ? `Assemble Group (${groupModal.threadKeys.length} ${groupModal.threadKeys.length === 1 ? "thread" : "threads"})`
                    : "Create New Group"
                  : "Customize Group"}
              </div>
              <button
                type="button"
                onClick={() => setGroupModal(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent"
              >
                <XIcon className="size-4" />
              </button>
            </div>

            {/* Live Group Frame Preview Badge */}
            <div className="mb-3 flex items-center justify-center rounded-xl border border-dashed py-3" style={{
              borderColor: `color-mix(in srgb, ${groupModal.color} 55%, transparent)`,
              backgroundColor: `color-mix(in srgb, ${groupModal.color} 9%, transparent)`,
            }}>
              <span
                className="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold"
                style={{
                  color: groupModal.color,
                  borderColor: `color-mix(in srgb, ${groupModal.color} 45%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${groupModal.color} 14%, transparent)`,
                }}
              >
                <GroupIcon icon={groupModal.icon} className="size-3.5" />
                <span>{groupModal.name.trim() || "New Group"}</span>
                {groupModal.threadKeys.length > 0 ? (
                  <span className="opacity-70">· {groupModal.threadKeys.length}</span>
                ) : null}
              </span>
            </div>

            {/* Name */}
            <label className="mb-1 block text-[10.5px] font-medium text-muted-foreground">
              Group name
            </label>
            <input
              type="text"
              value={groupModal.name}
              onChange={(e) =>
                setGroupModal((prev) => (prev ? { ...prev, name: e.target.value } : prev))
              }
              placeholder="e.g. Launch Sprint, Frontend Polish…"
              autoFocus
              className="mb-3 h-8 w-full rounded-lg border border-border bg-background px-2.5 text-xs text-foreground outline-none focus:border-ring"
            />

            {/* Color Swatches */}
            <label className="mb-1.5 block text-[10.5px] font-medium text-muted-foreground">
              Color
            </label>
            <div className="mb-3 flex flex-wrap gap-2">
              {GROUP_COLOR_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setGroupModal((prev) => (prev ? { ...prev, color: hex } : prev))}
                  className={cn(
                    "size-6 rounded-full transition-transform hover:scale-110",
                    groupModal.color === hex && "ring-2 ring-foreground ring-offset-2 ring-offset-popover",
                  )}
                  style={{ backgroundColor: hex }}
                  title={hex}
                />
              ))}
            </div>

            {/* Presentation Icon Grid */}
            <label className="mb-1.5 block text-[10.5px] font-medium text-muted-foreground">
              Icon
            </label>
            <div className="mb-3 grid grid-cols-8 gap-1.5">
              {GROUP_ICON_OPTIONS.map(({ id, label, Icon }) => {
                const active = groupModal.icon === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGroupModal((prev) => (prev ? { ...prev, icon: id } : prev))}
                    className={cn(
                      "flex h-8 items-center justify-center rounded-lg border transition-colors",
                      active
                        ? "border-primary bg-primary/15 text-foreground"
                        : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                    title={label}
                  >
                    <Icon className="size-4" style={active ? { color: groupModal.color } : undefined} />
                  </button>
                );
              })}
            </div>

            {/* Optional Parent Group (create mode) */}
            {groupModal.mode === "create" ? (
              <div className="mb-3">
                <label className="mb-1 block text-[10.5px] font-medium text-muted-foreground">
                  Parent group (optional subgroup)
                </label>
                <select
                  value={groupModal.parentGroupId}
                  onChange={(e) =>
                    setGroupModal((prev) =>
                      prev ? { ...prev, parentGroupId: e.target.value } : prev,
                    )
                  }
                  className="h-8 w-full rounded-lg border border-border bg-background px-2 text-xs text-foreground outline-none"
                >
                  <option value="">Top-level group</option>
                  {groups
                    .filter((g) => !g.parentGroupId)
                    .map((g) => (
                      <option key={g.id} value={g.id}>
                        Inside {g.name}
                      </option>
                    ))}
                </select>
              </div>
            ) : null}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setGroupModal(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!groupModal.name.trim()}
                className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-semibold text-primary-foreground hover:opacity-92 disabled:opacity-40"
              >
                {groupModal.mode === "create" ? "Create Group" : "Save Changes"}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Inline Rename Thread Modal */}
      {renameModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[1px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setRenameModal(null);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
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
                flash(`Renamed to "${trimmed}"`);
              }
              setRenameModal(null);
            }}
            className="w-full max-w-sm rounded-xl border border-border bg-popover p-4 shadow-2xl"
          >
            <div className="mb-2 text-xs font-semibold text-foreground">Rename thread</div>
            <input
              type="text"
              value={renameModal.value}
              onChange={(e) =>
                setRenameModal((prev) => (prev ? { ...prev, value: e.target.value } : prev))
              }
              autoFocus
              className="mb-3 h-8 w-full rounded-md border border-border bg-background px-2.5 text-xs text-foreground outline-none focus:border-ring"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameModal(null)}
                className="rounded-md border border-border px-3 py-1 text-xs hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-primary px-3 py-1 text-xs font-semibold text-primary-foreground hover:opacity-92"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Little Arc-style Quick View Overlay hosting T3's REAL Chat / Draft Composer */}
      {quickView ? (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-0 backdrop-blur-[2px] sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setQuickView(null);
          }}
        >
          <section
            aria-label="Quick view"
            className="flex h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 bg-background shadow-2xl sm:h-[88vh] sm:w-[min(1120px,92vw)] sm:rounded-2xl sm:border sm:border-border"
          >
            {/* Quick View Top Bar (z-[60] clears SidebarTrigger; safe-area aware on mobile PWA) */}
            <div className="relative z-20 flex shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-sidebar px-2.5 pb-2 pt-[calc(env(safe-area-inset-top)+0.5rem)] sm:flex-wrap sm:px-3.5 sm:py-2">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {isMobile ? (
                  <button
                    type="button"
                    onClick={() => setQuickView(null)}
                    className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-border/70 bg-background/85 px-2.5 text-[11.5px] font-semibold text-foreground active:bg-accent"
                    aria-label="Return to Canvas"
                  >
                    <ArrowLeftIcon className="size-3.5" />
                    <span>Canvas</span>
                  </button>
                ) : (
                  <span className="size-2 shrink-0 rounded-full bg-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <strong className="block truncate text-[12.5px] font-semibold text-foreground">
                    {quickView.title}
                  </strong>
                  {isMobile && quickView.subtitle ? (
                    <span className="block truncate text-[10px] text-muted-foreground">
                      {quickView.subtitle}
                    </span>
                  ) : null}
                </div>
                <span className="hidden truncate text-[11px] text-muted-foreground sm:inline">
                  {quickView.subtitle}
                </span>
                {quickView.sourceThreadTitle ? (
                  <span className="hidden items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-400 sm:inline-flex">
                    <Link2Icon className="size-2.5" />
                    Linked: {quickView.sourceThreadTitle}
                  </span>
                ) : null}
              </div>

              <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
                {/* Group Picker right in Quick View */}
                <select
                  value={quickView.groupId ?? ""}
                  onChange={(e) => {
                    const nextGid = e.target.value || null;
                    setQuickView((prev) => (prev ? { ...prev, groupId: nextGid } : prev));
                    if (quickView.mode === "thread" && quickView.threadKey) {
                      assignThreadToGroup(quickView.threadKey, nextGid);
                    }
                  }}
                  className="h-8 max-w-[100px] rounded-full border border-border/70 bg-background px-2 text-[11px] text-foreground outline-none hover:border-border sm:h-7 sm:max-w-none sm:px-2.5"
                  title="Assign thread to Group"
                >
                  <option value="">{isMobile ? "Group" : "Group: None"}</option>
                  {hierarchicalGroupOptions.map((g) => (
                    <option key={g.id} value={g.id}>
                      {isMobile ? g.label : `Group: ${g.label}`}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => {
                    setQuickView(null);
                    setReturnToCanvasAvailable(true);
                    closeSurface();
                  }}
                  className="inline-flex h-8 items-center gap-1 rounded-full border border-border/70 bg-background px-2 py-1 text-[11px] font-medium text-foreground hover:bg-accent sm:h-7 sm:px-2.5"
                  title="Keep open as full-screen thread"
                >
                  <ArrowUpRightIcon className="size-3.5" />
                  <span className="hidden sm:inline">Open full</span>
                </button>
                <button
                  type="button"
                  onClick={() => setQuickView(null)}
                  className="inline-flex size-8 items-center justify-center rounded-full border border-border/70 bg-background text-foreground hover:bg-accent active:bg-accent sm:size-7 sm:border-transparent sm:bg-transparent sm:text-muted-foreground sm:hover:text-foreground"
                  aria-label="Close thread and return to Canvas"
                  title="Close Quick View and return to Canvas (Esc)"
                >
                  <XIcon className="size-4" />
                </button>
              </div>
            </div>

            {/* Real T3 Code Chat / Draft Composer Surface (translateZ traps ChatView's fixed topbar controls inside this pane) */}
            <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden select-text [transform:translateZ(0)]">
              {children}
            </div>
          </section>
        </div>
      ) : null}
    </div>
  );
}
