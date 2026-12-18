import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useRouter } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  ChevronUpIcon,
  HomeIcon,
  LayersIcon,
  LayoutGridIcon,
  Maximize2Icon,
  MessageSquareIcon,
  Minimize2Icon,
  MonitorIcon,
  NetworkIcon,
  Rows3Icon,
  ShieldAlertIcon,
  SparklesIcon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";

import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import {
  isRightPanelOpen,
  selectThreadPanelOpen,
  useRightPanelStore,
} from "../rightPanelStore";
import {
  selectThreadTerminalUiState,
  useTerminalUiStateStore,
} from "../terminalUiStateStore";
import "./glasshouse.css";
import { CouncilLaunchModal } from "./CouncilLaunchModal";
import { CouncilAutoRunner } from "./CustomCouncilView";
import { CustomComposerModelPicker } from "./CustomComposerModelPicker";
import { GroupContextPickerModal } from "./GroupContextPickerModal";
import { SwarmLaunchModal } from "./SwarmLaunchModal";
import { ThreadTokenInspector } from "./ThreadTokenInspector";
import { BottomBarSubscriptionQuotas } from "./SubscriptionQuotas";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useWorkspaceSync } from "./useWorkspaceSync";
import { useCustomWorkspaceStore } from "./workspaceStore";

function parseRouteThreadRef(pathname: string): ScopedThreadRef | null {
  const parts = pathname.split("/").filter(Boolean);
  if (
    parts.length === 2 &&
    parts[0] &&
    parts[1] &&
    parts[0] !== "draft" &&
    parts[0] !== "settings" &&
    parts[0] !== "projects"
  ) {
    return scopeThreadRef(parts[0] as EnvironmentId, parts[1] as ThreadId);
  }
  return null;
}

interface PreZenSnapshot {
  sidebarOpen: boolean;
  threadRef: ScopedThreadRef | null;
  rightPanelOpen: boolean;
  threadPanelInlineOpen: boolean;
  terminalOpen: boolean;
}

export function CustomOuterShell() {
  const router = useRouter();
  const location = useLocation();
  const { open: sidebarOpen, setOpen: setSidebarOpen } = useSidebar();

  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);
  const returnToCanvasAvailable = useCustomWorkspaceStore((s) => s.returnToCanvasAvailable);
  const setReturnToCanvasAvailable = useCustomWorkspaceStore((s) => s.setReturnToCanvasAvailable);
  const openHome = useCustomWorkspaceStore((s) => s.openHome);
  const openFeed = useCustomWorkspaceStore((s) => s.openFeed);
  const openCanvas = useCustomWorkspaceStore((s) => s.openCanvas);
  const openAmp = useCustomWorkspaceStore((s) => s.openAmp);
  const openCapy = useCustomWorkspaceStore((s) => s.openCapy);
  const openHoplite = useCustomWorkspaceStore((s) => s.openHoplite);
  const openCouncil = useCustomWorkspaceStore((s) => s.openCouncil);
  const councils = useCustomWorkspaceStore((s) => s.councils);
  const councilLaunchModalOpen = useCustomWorkspaceStore((s) => s.councilLaunchModalOpen);
  const closeCouncilLaunchModal = useCustomWorkspaceStore((s) => s.closeCouncilLaunchModal);
  const openSwarm = useCustomWorkspaceStore((s) => s.openSwarm);
  const swarms = useCustomWorkspaceStore((s) => s.swarms);
  const swarmLaunchModalOpen = useCustomWorkspaceStore((s) => s.swarmLaunchModalOpen);
  const closeSwarmLaunchModal = useCustomWorkspaceStore((s) => s.closeSwarmLaunchModal);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const groupContextPickerOpen = useCustomWorkspaceStore((s) => s.groupContextPickerOpen);
  const openGroupContextPicker = useCustomWorkspaceStore((s) => s.openGroupContextPicker);
  const closeGroupContextPicker = useCustomWorkspaceStore((s) => s.closeGroupContextPicker);
  const sidebarMode = useCustomWorkspaceStore((s) => s.sidebarMode);
  const zenMode = useCustomWorkspaceStore((s) => s.zenMode);
  const setZenMode = useCustomWorkspaceStore((s) => s.setZenMode);
  const filters = useCustomWorkspaceStore((s) => s.filters);
  const toggleArrayFilter = useCustomWorkspaceStore((s) => s.toggleArrayFilter);
  const resetFilters = useCustomWorkspaceStore((s) => s.resetFilters);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);
  const openTabKeys = useCustomWorkspaceStore((s) => s.openTabKeys);
  const activeTabKey = useCustomWorkspaceStore((s) => s.activeTabKey);
  const setActiveTabKey = useCustomWorkspaceStore((s) => s.setActiveTabKey);
  const closeTab = useCustomWorkspaceStore((s) => s.closeTab);

  const { environments, allThreads } = useCustomThreadsData();
  useWorkspaceSync();

  const routeRef = useMemo(() => parseRouteThreadRef(location.pathname), [location.pathname]);

  const workingCount = allThreads.filter((t) => t.status === "working").length;
  const pendingApprovalThreads = allThreads.filter((t) => t.hasPendingApproval);

  const prevZenRef = useRef<boolean>(zenMode);
  const preZenSnapshotRef = useRef<PreZenSnapshot | null>(null);

  const [viewsMenuOpen, setViewsMenuOpen] = useState(false);
  const viewsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const viewsMenuRef = useRef<HTMLDivElement | null>(null);
  const [viewsMenuPos, setViewsMenuPos] = useState<{ bottom: number; right: number }>({
    bottom: 44,
    right: 12,
  });

  const swarmLive = useMemo(() => {
    const activeSwarms = swarms.filter((s) => !s.archived);
    if (activeSwarms.length === 0) return { activeWorkers: 0, hasApproval: false };
    const orchKeys = new Set(activeSwarms.map((s) => s.orchestratorThreadKey));
    const activeWorkers = allThreads.filter(
      (t) =>
        t.status === "working" &&
        t.nativeParentKey !== null &&
        orchKeys.has(t.nativeParentKey),
    ).length;
    const hasApproval = allThreads.some(
      (t) =>
        t.hasPendingApproval &&
        (orchKeys.has(t.key) ||
          (t.nativeParentKey !== null && orchKeys.has(t.nativeParentKey))),
    );
    return { activeWorkers, hasApproval };
  }, [swarms, allThreads]);

  const councilLive = useMemo(
    () =>
      councils.some((c) => {
        if (c.archived || !c.activeCycleId) return false;
        const cy = c.cycles.find((x) => x.id === c.activeCycleId);
        return (
          cy?.phase === "opening" ||
          cy?.phase === "critique_1" ||
          cy?.phase === "critique_2" ||
          cy?.phase === "chairman"
        );
      }),
    [councils],
  );

  // Position & outside-click handling for the Custom Views popup
  useEffect(() => {
    if (!viewsMenuOpen) return;
    const updatePos = () => {
      const rect = viewsTriggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const bottom = Math.max(40, window.innerHeight - rect.top + 8);
      const isNarrow = window.innerWidth < 640;
      const menuW = Math.min(272, window.innerWidth - 16);
      const right = isNarrow
        ? 8
        : Math.max(8, Math.min(window.innerWidth - menuW - 8, window.innerWidth - rect.right));
      setViewsMenuPos({ bottom, right });
    };
    updatePos();
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        viewsTriggerRef.current?.contains(target) ||
        viewsMenuRef.current?.contains(target)
      ) {
        return;
      }
      setViewsMenuOpen(false);
    };
    window.addEventListener("mousedown", onPointerDown);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("mousedown", onPointerDown);
      window.removeEventListener("resize", updatePos);
    };
  }, [viewsMenuOpen]);

  // Toggle global Glasshouse visual polish (auto-disabled in Stock mode)
  useEffect(() => {
    document.documentElement.dataset.customPolish = sidebarMode === "stock" ? "false" : "true";
    return () => {
      document.documentElement.dataset.customPolish = "false";
    };
  }, [sidebarMode]);

  // True Zen Mode: hide left sidebar, right panel, right details card, and bottom terminal
  // Only acts on actual transitions (never forces sidebar open on initial mount).
  useEffect(() => {
    document.documentElement.dataset.customZen = zenMode ? "true" : "false";
    const wasZen = prevZenRef.current;
    prevZenRef.current = zenMode;
    if (zenMode === wasZen) return;

    if (zenMode) {
      const rpState = useRightPanelStore.getState();
      const termState = useTerminalUiStateStore.getState();
      const rightOpen = routeRef ? isRightPanelOpen(routeRef) : false;
      const detailsInlineOpen = routeRef
        ? selectThreadPanelOpen(rpState.threadPanelVisibilityByThreadKey, routeRef, "inline")
        : true;
      const termOpen = routeRef
        ? selectThreadTerminalUiState(termState.terminalUiStateByThreadKey, routeRef).terminalOpen
        : false;

      preZenSnapshotRef.current = {
        sidebarOpen,
        threadRef: routeRef,
        rightPanelOpen: rightOpen,
        threadPanelInlineOpen: detailsInlineOpen,
        terminalOpen: termOpen,
      };

      setSidebarOpen(false);
      if (routeRef) {
        if (rightOpen) rpState.close(routeRef);
        rpState.setThreadPanelOpen(routeRef, "inline", false);
        rpState.setThreadPanelOpen(routeRef, "popover", false);
        if (termOpen) termState.setTerminalOpen(routeRef, false);
      }
    } else {
      const snap = preZenSnapshotRef.current;
      preZenSnapshotRef.current = null;
      if (snap) {
        setSidebarOpen(snap.sidebarOpen);
        const ref = snap.threadRef ?? routeRef;
        if (ref) {
          const rpState = useRightPanelStore.getState();
          const termState = useTerminalUiStateStore.getState();
          if (snap.rightPanelOpen) rpState.show(ref);
          rpState.setThreadPanelOpen(ref, "inline", snap.threadPanelInlineOpen);
          if (snap.terminalOpen) termState.setTerminalOpen(ref, true);
        }
      }
    }
  }, [zenMode, sidebarOpen, setSidebarOpen, routeRef]);

  // Global keyboard shortcuts: Alt+H (Home), Alt+F (Feed), Alt+C (Canvas), Alt+G (Attach Group), Alt+Z (Zen), Alt+1..9 (Groups), Alt+0 (Reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (viewsMenuOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          setViewsMenuOpen(false);
          return;
        }
        if (swarmLaunchModalOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeSwarmLaunchModal();
          return;
        }
        if (councilLaunchModalOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeCouncilLaunchModal();
          return;
        }
        if (groupContextPickerOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeGroupContextPicker();
          return;
        }
        if (
          activeSurface.kind === "canvas" ||
          activeSurface.kind === "amp" ||
          activeSurface.kind === "capy" ||
          activeSurface.kind === "hoplite"
        ) {
          // CustomCanvasView, CustomAmpView, CustomCapyView & CustomHopliteView own Escape layering
          return;
        }
        if (activeSurface.kind !== "chat") {
          e.preventDefault();
          e.stopImmediatePropagation();
          closeSurface();
          return;
        }
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;

      const target = e.target as HTMLElement | null;
      const inTerminal = Boolean(target?.closest(".xterm"));
      if (inTerminal) return;

      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      const lower = e.key.toLowerCase();
      const code = e.code;

      // Surface & modal toggles work even when the chat composer is focused (outside terminal)
      if (lower === "g" || code === "KeyG") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (groupContextPickerOpen) closeGroupContextPicker();
        else openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null);
        return;
      }
      if (lower === "h" || code === "KeyH") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "home") closeSurface();
        else openHome();
        return;
      }
      if (lower === "f" || code === "KeyF") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "feed") closeSurface();
        else openFeed();
        return;
      }
      if (lower === "c" || code === "KeyC") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "canvas") closeSurface();
        else openCanvas();
        return;
      }
      if (lower === "k" || code === "KeyK") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "council") closeSurface();
        else openCouncil();
        return;
      }
      if (lower === "s" || code === "KeyS") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "swarm") closeSurface();
        else openSwarm();
        return;
      }
      if (lower === "a" || code === "KeyA") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "amp") closeSurface();
        else openAmp();
        return;
      }
      if (lower === "y" || code === "KeyY") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "capy") closeSurface();
        else openCapy();
        return;
      }
      if (lower === "o" || code === "KeyO") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (activeSurface.kind === "hoplite") closeSurface();
        else openHoplite();
        return;
      }
      if (
        e.shiftKey &&
        activeSurface.kind === "swarm" &&
        (e.key === "{" || e.key === "}" || e.code === "BracketLeft" || e.code === "BracketRight")
      ) {
        const activeSwarms = swarms.filter((s) => !s.archived);
        if (activeSwarms.length > 1) {
          e.preventDefault();
          e.stopImmediatePropagation();
          const curIdx = activeSwarms.findIndex((s) => s.id === activeSurface.swarmId);
          const delta = e.key === "}" || e.code === "BracketRight" ? 1 : -1;
          const next =
            activeSwarms[
              ((curIdx < 0 ? 0 : curIdx) + delta + activeSwarms.length) % activeSwarms.length
            ];
          if (next) openSwarm(next.id);
          return;
        }
      }
      if (lower === "z" || code === "KeyZ") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setZenMode(!zenMode);
        return;
      }

      if (isTyping) return;

      if (lower === "n") {
        e.preventDefault();
        if (pendingApprovalThreads.length > 0) {
          const curIdx = pendingApprovalThreads.findIndex((t) => t.key === activeTabKey);
          const next = pendingApprovalThreads[(curIdx + 1) % pendingApprovalThreads.length] ?? pendingApprovalThreads[0];
          if (next) {
            if (next.isDemo) {
              setSelectedDemoThreadKey(next.key);
            } else {
              void router.navigate({
                to: "/$environmentId/$threadId",
                params: { environmentId: next.environmentId, threadId: next.id },
              });
            }
          }
        }
      } else if (lower === "w" && activeTabKey) {
        e.preventDefault();
        closeTab(activeTabKey);
      } else if ((e.key === "[" || e.key === "]") && openTabKeys.length > 1) {
        e.preventDefault();
        const curIdx = openTabKeys.indexOf(activeTabKey ?? "");
        const delta = e.key === "]" ? 1 : -1;
        const nextKey = openTabKeys[(curIdx + delta + openTabKeys.length) % openTabKeys.length];
        const nextThread = allThreads.find((t) => t.key === nextKey);
        if (nextThread) {
          setActiveTabKey(nextThread.key);
          if (nextThread.isDemo) {
            setSelectedDemoThreadKey(nextThread.key);
          } else {
            void router.navigate({
              to: "/$environmentId/$threadId",
              params: { environmentId: nextThread.environmentId, threadId: nextThread.id },
            });
          }
        }
      } else if (lower === "0") {
        e.preventDefault();
        resetFilters();
      } else if (/^[1-9]$/.test(lower)) {
        const idx = Number(lower) - 1;
        const grp = groups[idx];
        if (grp) {
          e.preventDefault();
          toggleArrayFilter("groupIds", grp.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [
    viewsMenuOpen,
    swarmLaunchModalOpen,
    closeSwarmLaunchModal,
    councilLaunchModalOpen,
    closeCouncilLaunchModal,
    groupContextPickerOpen,
    activeSurface,
    zenMode,
    groups,
    swarms,
    openHome,
    openFeed,
    openCanvas,
    openAmp,
    openCapy,
    openHoplite,
    openCouncil,
    openSwarm,
    closeSurface,
    openGroupContextPicker,
    closeGroupContextPicker,
    setZenMode,
    toggleArrayFilter,
    resetFilters,
    pendingApprovalThreads,
    activeTabKey,
    openTabKeys,
    setActiveTabKey,
    closeTab,
    allThreads,
    router,
    setSelectedDemoThreadKey,
  ]);

  const jumpToNextApproval = () => {
    const next = pendingApprovalThreads[0];
    if (!next) return;
    if (next.isDemo) {
      setSelectedDemoThreadKey(next.key);
      openCanvas();
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: next.environmentId, threadId: next.id },
      });
    }
  };

  return (
    <>
      <GroupContextPickerModal />
      <CouncilLaunchModal />
      <SwarmLaunchModal />
      <CouncilAutoRunner />
      <CustomComposerModelPicker />

      {/* Floating 1-tap Return to Canvas pill when a full thread was opened from Fleet Canvas */}
      {!zenMode && activeSurface.kind === "chat" && returnToCanvasAvailable ? (
        <div className="fixed right-3 top-[calc(var(--workspace-topbar-height,52px)+env(safe-area-inset-top)+0.45rem)] z-40 inline-flex items-center overflow-hidden rounded-full border border-primary/50 bg-popover/95 text-[11.5px] font-semibold text-foreground shadow-lg backdrop-blur">
          <button
            type="button"
            onClick={() => openCanvas()}
            className="inline-flex items-center gap-1.5 py-1.5 pl-3 pr-2 hover:bg-accent active:bg-accent"
            title="Return to Fleet Canvas"
          >
            <ArrowLeftIcon className="size-3.5 text-primary" />
            <NetworkIcon className="size-3.5 text-primary" />
            <span>Canvas</span>
          </button>
          <button
            type="button"
            onClick={() => setReturnToCanvasAvailable(false)}
            className="inline-flex items-center justify-center border-l border-border/60 px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Dismiss return to canvas"
            title="Dismiss"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* Floating Exit Zen pill when Zen Mode is active */}
      {zenMode ? (
        <button
          type="button"
          onClick={() => setZenMode(false)}
          className="fixed right-3 bottom-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-[11px] font-medium text-foreground shadow-lg backdrop-blur hover:bg-accent"
          title="Exit Zen Mode (Alt+Z)"
        >
          <Minimize2Icon className="size-3" />
          Exit Zen (Alt+Z)
        </button>
      ) : (
        /* Quiet Docked Bottom Status Bar (responsive & scrollable on mobile) */
        <div className="flex h-10 sm:h-7 shrink-0 items-center justify-between gap-2 border-t border-border/40 bg-sidebar/85 px-2 sm:px-3 text-[11px] sm:text-[10.5px] text-muted-foreground select-none">
          {/* Live environments summary (wheel-scrollable) */}
          <div
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="hidden min-w-0 items-center gap-1 overflow-x-auto sm:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {environments.map((env) => {
              const active = filters.environmentIds.includes(env.id);
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => toggleArrayFilter("environmentIds", env.id)}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors",
                    active
                      ? "bg-primary/20 text-primary"
                      : "hover:bg-accent hover:text-foreground",
                  )}
                  title={`${env.device} — click to filter`}
                >
                  <span
                    className={cn(
                      "size-1.5 rounded-full",
                      env.connected ? "bg-emerald-400" : "bg-muted-foreground/40",
                    )}
                  />
                  <MonitorIcon className="size-2.5 opacity-70" />
                  <span className="max-w-20 truncate">{env.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex w-full sm:w-auto sm:ml-auto items-center justify-between sm:justify-end gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {/* Per-thread Token Telemetry + Global Subscription Quotas (desktop only to keep mobile bar clean) */}
            <div className="hidden sm:inline-flex items-center gap-1.5">
              <BottomBarSubscriptionQuotas />
              <ThreadTokenInspector />
              <span className="h-3 w-px bg-border" />
            </div>

            {/* Working count */}
            <button
              type="button"
              onClick={() => (activeSurface.kind === "canvas" ? closeSurface() : openCanvas())}
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-1.5 py-1 sm:py-0.5 font-medium text-emerald-500 hover:bg-emerald-500/15"
              title="Open Fleet Canvas (Alt+C)"
            >
              <span className="size-1.5 rounded-full bg-emerald-400" />
              <span>{workingCount}</span>
              <span className="hidden sm:inline">working</span>
            </button>

            {/* Pending approval alert pill */}
            {pendingApprovalThreads.length > 0 ? (
              <button
                type="button"
                onClick={jumpToNextApproval}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-amber-500/20 px-2 py-1 sm:py-0.5 font-medium text-amber-500 hover:bg-amber-500/30"
                title="Jump to thread waiting for approval"
              >
                <AlertCircleIcon className="size-3" />
                <span>{pendingApprovalThreads.length}</span>
                <span className="hidden sm:inline">approval</span>
              </button>
            ) : null}

            <span className="hidden sm:inline-block h-3 w-px bg-border" />

            {/* Unified Custom Views Popup Trigger (Desktop + Mobile) */}
            {(() => {
              const activeTriggerMeta =
                activeSurface.kind === "home"
                  ? { label: "Home", Icon: HomeIcon, tone: "bg-foreground/12 text-foreground" }
                  : activeSurface.kind === "feed"
                    ? { label: "Feed", Icon: Rows3Icon, tone: "bg-foreground/12 text-foreground" }
                    : activeSurface.kind === "canvas"
                      ? { label: "Canvas", Icon: NetworkIcon, tone: "bg-foreground/12 text-foreground" }
                      : activeSurface.kind === "swarm"
                        ? { label: "Swarm", Icon: WorkflowIcon, tone: "bg-sky-500/20 text-sky-400" }
                        : activeSurface.kind === "council"
                          ? { label: "Council", Icon: UsersIcon, tone: "bg-violet-500/20 text-violet-400" }
                          : activeSurface.kind === "amp"
                            ? {
                                label: "Amp",
                                Icon: ZapIcon,
                                tone: "bg-orange-500/20 text-orange-500 dark:text-orange-400",
                              }
                            : activeSurface.kind === "capy"
                              ? {
                                  label: "Capy",
                                  Icon: SparklesIcon,
                                  tone: "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400",
                                }
                              : activeSurface.kind === "hoplite"
                                ? {
                                    label: "Hoplite",
                                    Icon: ShieldAlertIcon,
                                    tone: "bg-sky-500/20 text-sky-600 dark:text-sky-400",
                                  }
                                : activeSurface.kind === "space"
                                ? { label: "Space", Icon: LayersIcon, tone: "bg-foreground/12 text-foreground" }
                                : null;

              const TriggerIcon = activeTriggerMeta?.Icon ?? LayoutGridIcon;
              return (
                <button
                  ref={viewsTriggerRef}
                  type="button"
                  onClick={() => setViewsMenuOpen((v) => !v)}
                  aria-haspopup="menu"
                  aria-expanded={viewsMenuOpen}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-1 sm:py-0.5 font-medium transition-colors",
                    activeTriggerMeta
                      ? cn("border-transparent", activeTriggerMeta.tone)
                      : viewsMenuOpen
                        ? "border-border bg-accent text-foreground"
                        : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  title="Custom Views menu (Home, Feed, Canvas, Swarm, Council, Amp, Capy, Hoplite, Zen)"
                >
                  <TriggerIcon className="size-3.5 sm:size-3" />
                  {activeTriggerMeta ? (
                    <span>{activeTriggerMeta.label}</span>
                  ) : (
                    <>
                      <span className="sm:hidden">Views</span>
                      <span className="hidden sm:inline">Custom Views</span>
                    </>
                  )}
                  {swarmLive.hasApproval ? (
                    <span
                      className="size-1.5 rounded-full bg-amber-400 animate-pulse"
                      title="Swarm awaiting approval"
                    />
                  ) : swarmLive.activeWorkers > 0 ? (
                    <span
                      className="rounded-full bg-emerald-500/20 px-1 font-mono text-[9.5px] font-semibold text-emerald-500 dark:text-emerald-400"
                      title={`${swarmLive.activeWorkers} active swarm worker(s)`}
                    >
                      {swarmLive.activeWorkers}
                    </span>
                  ) : councilLive ? (
                    <span
                      className="size-1.5 rounded-full bg-emerald-400 animate-pulse"
                      title="Advisory Council deliberating"
                    />
                  ) : null}
                  <ChevronUpIcon
                    className={cn(
                      "size-3 opacity-70 transition-transform",
                      viewsMenuOpen && "rotate-180",
                    )}
                  />
                </button>
              );
            })()}

            {/* Attach Group Context button (kept separate as a composer action) */}
            <button
              type="button"
              onClick={() =>
                openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null)
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-full px-2 sm:px-1.5 py-1 sm:py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              title="Attach Group Context to composer (Alt+G)"
            >
              <LayersIcon className="size-3.5 sm:size-3" />
              <span>Group</span>
            </button>
          </div>
        </div>
      )}

      {/* Portaled Custom Views Popup Menu (Desktop popover + Mobile bottom sheet) */}
      {viewsMenuOpen && !zenMode && typeof document !== "undefined"
        ? createPortal(
            <div
              ref={viewsMenuRef}
              role="menu"
              style={{
                bottom: viewsMenuPos.bottom,
                right: viewsMenuPos.right,
              }}
              className="fixed z-[90] w-[min(272px,calc(100vw-1rem))] rounded-xl border border-border/80 bg-popover/98 p-1.5 text-popover-foreground shadow-2xl backdrop-blur-md"
            >
              <div className="flex items-center justify-between px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                <span>Custom Views</span>
                {activeSurface.kind !== "chat" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setViewsMenuOpen(false);
                      closeSurface();
                    }}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-normal normal-case tracking-normal text-foreground hover:bg-accent"
                  >
                    <MessageSquareIcon className="size-3" />
                    Back to Chat
                  </button>
                ) : null}
              </div>

              <div className="max-h-[65vh] space-y-0.5 overflow-y-auto">
                {(
                  [
                    {
                      kind: "home" as const,
                      label: "Home",
                      desc: "Triage, needs-you & review",
                      shortcut: "Alt+H",
                      Icon: HomeIcon,
                      activeClass: "bg-foreground/10 text-foreground",
                      iconClass: "text-foreground/80",
                      onClick: () => (activeSurface.kind === "home" ? closeSurface() : openHome()),
                      badge: null,
                    },
                    {
                      kind: "feed" as const,
                      label: "Agent Feed",
                      desc: "Swipeable thread card deck",
                      shortcut: "Alt+F",
                      Icon: Rows3Icon,
                      activeClass: "bg-foreground/10 text-foreground",
                      iconClass: "text-foreground/80",
                      onClick: () => (activeSurface.kind === "feed" ? closeSurface() : openFeed()),
                      badge: null,
                    },
                    {
                      kind: "canvas" as const,
                      label: "Fleet Canvas",
                      desc: "Spatial map, districts & terminals",
                      shortcut: "Alt+C",
                      Icon: NetworkIcon,
                      activeClass: "bg-foreground/10 text-foreground",
                      iconClass: "text-foreground/80",
                      onClick: () => (activeSurface.kind === "canvas" ? closeSurface() : openCanvas()),
                      badge: null,
                    },
                    {
                      kind: "swarm" as const,
                      label: "Agent Swarm",
                      desc: "Multi-provider orchestrator",
                      shortcut: "Alt+S",
                      Icon: WorkflowIcon,
                      activeClass: "bg-sky-500/15 text-sky-500 dark:text-sky-400",
                      iconClass: "text-sky-500 dark:text-sky-400",
                      onClick: () => (activeSurface.kind === "swarm" ? closeSurface() : openSwarm()),
                      badge: swarmLive.hasApproval ? (
                        <span className="size-1.5 rounded-full bg-amber-400 animate-pulse" />
                      ) : swarmLive.activeWorkers > 0 ? (
                        <span className="rounded-full bg-emerald-500/20 px-1.5 py-0.2 font-mono text-[9.5px] font-semibold text-emerald-500 dark:text-emerald-400">
                          {swarmLive.activeWorkers}
                        </span>
                      ) : null,
                    },
                    {
                      kind: "council" as const,
                      label: "Advisory Council",
                      desc: "Multi-model deliberation room",
                      shortcut: "Alt+K",
                      Icon: UsersIcon,
                      activeClass: "bg-violet-500/15 text-violet-500 dark:text-violet-400",
                      iconClass: "text-violet-500 dark:text-violet-400",
                      onClick: () => (activeSurface.kind === "council" ? closeSurface() : openCouncil()),
                      badge: councilLive ? (
                        <span className="size-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      ) : null,
                    },
                    {
                      kind: "amp" as const,
                      label: "Amp Threads",
                      desc: "Amp External API v2 viewer",
                      shortcut: "Alt+A",
                      Icon: ZapIcon,
                      activeClass: "bg-orange-500/15 text-orange-500 dark:text-orange-400",
                      iconClass: "text-orange-500 dark:text-orange-400",
                      onClick: () => (activeSurface.kind === "amp" ? closeSurface() : openAmp()),
                      badge: null,
                    },
                    {
                      kind: "capy" as const,
                      label: "Capy",
                      desc: "Cloud, Docks, Captains, Issues & SSE",
                      shortcut: "Alt+Y",
                      Icon: SparklesIcon,
                      activeClass: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
                      iconClass: "text-emerald-600 dark:text-emerald-400",
                      onClick: () => (activeSurface.kind === "capy" ? closeSurface() : openCapy()),
                      badge: null,
                    },
                    {
                      kind: "hoplite" as const,
                      label: "Hoplite",
                      desc: "Cloud threads, PR Auto-Fix, Swarms & Terminal",
                      shortcut: "Alt+O",
                      Icon: ShieldAlertIcon,
                      activeClass: "bg-sky-500/15 text-sky-600 dark:text-sky-400",
                      iconClass: "text-sky-600 dark:text-sky-400",
                      onClick: () => (activeSurface.kind === "hoplite" ? closeSurface() : openHoplite()),
                      badge: null,
                    },
                  ] as const
                ).map((item) => {
                  const isActive = activeSurface.kind === item.kind;
                  const ItemIcon = item.Icon;
                  return (
                    <button
                      key={item.kind}
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setViewsMenuOpen(false);
                        item.onClick();
                      }}
                      className={cn(
                        "flex w-full items-center gap-2.5 rounded-lg px-2 py-2 sm:py-1.5 text-left transition-colors",
                        isActive ? item.activeClass : "hover:bg-accent/80 text-foreground",
                      )}
                    >
                      <ItemIcon className={cn("size-4 sm:size-3.5 shrink-0", item.iconClass)} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium leading-tight">
                          <span>{item.label}</span>
                          {item.badge}
                        </div>
                        <div className="truncate text-[10px] text-muted-foreground">
                          {item.desc}
                        </div>
                      </div>
                      <kbd className="hidden sm:inline-block shrink-0 rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
                        {item.shortcut}
                      </kbd>
                    </button>
                  );
                })}
              </div>

              {/* Zen Mode footer action */}
              <div className="mt-1 hidden sm:block border-t border-border/60 pt-1">
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setViewsMenuOpen(false);
                    setZenMode(true);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-muted-foreground transition-colors hover:bg-accent/80 hover:text-foreground"
                >
                  <Maximize2Icon className="size-3.5 shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-medium text-foreground">Zen Mode</div>
                    <div className="text-[10px] text-muted-foreground">
                      Distraction-free focus layout
                    </div>
                  </div>
                  <kbd className="shrink-0 rounded border border-border/70 bg-muted/50 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground">
                    Alt+Z
                  </kbd>
                </button>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
