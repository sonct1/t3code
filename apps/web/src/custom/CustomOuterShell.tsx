import { useEffect, useMemo, useRef } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  BookMarkedIcon,
  ChevronUpIcon,
  LayersIcon,
  LayoutGridIcon,
  Minimize2Icon,
  NetworkIcon,
  PinIcon,
  SwatchBookIcon,
  XIcon,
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
import "./summit.css";
import { CouncilLaunchModal } from "./CouncilLaunchModal";
import { CouncilAutoRunner } from "./CustomCouncilView";
import { CustomComposerModelPicker } from "./CustomComposerModelPicker";
import {
  CUSTOM_VIEWS,
  useCustomViewSignals,
  ViewSignalBadge,
} from "./customViews";
import { GroupContextPickerModal } from "./GroupContextPickerModal";
import { PromptTemplateAutocomplete } from "./PromptTemplateAutocomplete";
import { PromptTemplatesModal } from "./PromptTemplatesModal";
import { useAnchor } from "./SidebarViews";
import { SummitAppearanceMenu } from "./SummitAppearanceMenu";
import { SummitTooltip } from "./SummitTooltip";
import { SummitLandingRecents } from "./SummitLanding";
import { isSummitPopoverOpen } from "./SummitPopover";
import { clearScenery, publishScenery } from "./summitScenery";
import { useActiveLayoutLabel } from "./SummitTopControls";
import { SummitViewsDirectory } from "./SummitViewsDirectory";
import { SwarmLaunchModal } from "./SwarmLaunchModal";
import { ThreadTokenInspector } from "./ThreadTokenInspector";
import { BottomBarSubscriptionQuotas } from "./SubscriptionQuotas";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useWorkspaceSync } from "./useWorkspaceSync";
import { useCustomWorkspaceStore } from "./workspaceStore";
import { routeSegments } from "./threadRoute";

function parseRouteThreadRef(pathname: string): ScopedThreadRef | null {
  const parts = routeSegments(pathname);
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
  const promptTemplatesModalOpen = useCustomWorkspaceStore((s) => s.promptTemplatesModalOpen);
  const openPromptTemplatesModal = useCustomWorkspaceStore((s) => s.openPromptTemplatesModal);
  const closePromptTemplatesModal = useCustomWorkspaceStore((s) => s.closePromptTemplatesModal);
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

  const summitLayout = useCustomWorkspaceStore((s) => s.summitLayout);
  const summitScenery = useCustomWorkspaceStore((s) => s.summitScenery);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);

  const { environments, allThreads } = useCustomThreadsData();
  const viewSignals = useCustomViewSignals(allThreads);
  useWorkspaceSync();

  const routeRef = useMemo(() => parseRouteThreadRef(location.pathname), [location.pathname]);

  const workingCount = allThreads.filter((t) => t.status === "working").length;
  const pendingApprovalThreads = allThreads.filter((t) => t.hasPendingApproval);

  const prevZenRef = useRef<boolean>(zenMode);
  const preZenSnapshotRef = useRef<PreZenSnapshot | null>(null);

  const viewsMenu = useAnchor();
  const layoutMenu = useAnchor();
  const layoutLabel = useActiveLayoutLabel();

  const customMode = sidebarMode !== "stock";
  const isNewThread =
    customMode &&
    !zenMode &&
    activeSurface.kind === "chat" &&
    location.pathname.startsWith("/draft/");

  // Summit styling hangs off these attributes. Stock mode removes all of it.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.customPolish = customMode ? "true" : "false";
    if (customMode) root.dataset.summitLayout = summitLayout;
    else delete root.dataset.summitLayout;
    return () => {
      root.dataset.customPolish = "false";
      delete root.dataset.summitLayout;
    };
  }, [customMode, summitLayout]);

  useEffect(() => {
    const root = document.documentElement;
    if (isNewThread) root.dataset.summitLanding = "true";
    else delete root.dataset.summitLanding;
    return () => {
      delete root.dataset.summitLanding;
    };
  }, [isNewThread]);

  // The scenery is an image, so it has to be repainted when the theme changes.
  useEffect(() => {
    if (!customMode || !summitScenery) {
      clearScenery();
      return;
    }
    let timer: number | undefined;
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void publishScenery(), 60);
    };
    schedule();
    const observer = new MutationObserver(schedule);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-theme-id", "data-custom-polish"],
    });
    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
    };
  }, [customMode, summitScenery]);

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
        if (isSummitPopoverOpen()) return;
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
        if (promptTemplatesModalOpen) {
          e.preventDefault();
          e.stopImmediatePropagation();
          closePromptTemplatesModal();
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
      if (lower === "p" || code === "KeyP") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (promptTemplatesModalOpen) closePromptTemplatesModal();
        else openPromptTemplatesModal();
        return;
      }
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
    promptTemplatesModalOpen,
    openPromptTemplatesModal,
    closePromptTemplatesModal,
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

  // The tab bar offers its own pin button, but it stays hidden until there is a tab to show.
  const hasOpenTabs = allThreads.some((t) => openTabKeys.includes(t.key));
  const activeView = CUSTOM_VIEWS.find((view) => view.kind === activeSurface.kind);
  const TriggerIcon =
    activeView?.Icon ?? (activeSurface.kind === "space" ? LayersIcon : LayoutGridIcon);
  const routeThreadKey =
    customMode && activeSurface.kind === "chat" && routeRef
      ? `${routeRef.environmentId}:${routeRef.threadId}`
      : null;

  return (
    <>
      <GroupContextPickerModal />
      <PromptTemplatesModal />
      <PromptTemplateAutocomplete />
      <CouncilLaunchModal />
      <SwarmLaunchModal />
      <CouncilAutoRunner />
      <CustomComposerModelPicker />
      {isNewThread ? (
        <SummitLandingRecents threads={allThreads} environments={environments} />
      ) : null}

      {/* Floating 1-tap Return to Canvas pill when a full thread was opened from Fleet Canvas */}
      {!zenMode && activeSurface.kind === "chat" && returnToCanvasAvailable ? (
        <div className="fixed right-3 top-[calc(var(--workspace-topbar-height,52px)+env(safe-area-inset-top)+0.45rem)] z-40 inline-flex items-center overflow-hidden rounded-full border border-primary/50 bg-popover/95 text-xs font-semibold text-foreground shadow-lg backdrop-blur">
          <SummitTooltip content="Return to Fleet Canvas" side="bottom">
            <button
              type="button"
              onClick={() => openCanvas()}
              className="inline-flex items-center gap-1.5 py-1.5 pl-3 pr-2 hover:bg-accent active:bg-accent"
            >
              <ArrowLeftIcon className="size-3.5 text-primary" />
              <NetworkIcon className="size-3.5 text-primary" />
              <span>Canvas</span>
            </button>
          </SummitTooltip>
          <SummitTooltip content="Dismiss" side="bottom">
            <button
              type="button"
              onClick={() => setReturnToCanvasAvailable(false)}
              className="inline-flex items-center justify-center border-l border-border px-2 py-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Dismiss return to canvas"
            >
              <XIcon className="size-3.5" />
            </button>
          </SummitTooltip>
        </div>
      ) : null}

      {/* Floating Exit Zen pill when Zen Mode is active */}
      {zenMode ? (
        <SummitTooltip content="Exit Zen Mode (Alt+Z)" side="top">
          <button
            type="button"
            onClick={() => setZenMode(false)}
            className="fixed right-3 bottom-3 z-40 inline-flex items-center gap-1.5 rounded-full border border-border bg-popover/90 px-3 py-1.5 text-xs font-medium text-foreground shadow-lg backdrop-blur hover:bg-accent"
          >
            <Minimize2Icon className="size-3" />
            Exit Zen (Alt+Z)
          </button>
        </SummitTooltip>
      ) : (
        /* Quiet Docked Bottom Status Bar (responsive & scrollable on mobile) */
        <div className="summit-shell flex h-11 shrink-0 items-center justify-between gap-2 border-t border-border bg-sidebar px-2 text-xs text-muted-foreground select-none sm:h-8 sm:px-3 sm:text-2xs">
          {/* Live environments summary (wheel-scrollable) */}
          <div
            onWheel={(e) => {
              if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
                e.currentTarget.scrollLeft += e.deltaY;
              }
            }}
            className="hidden min-w-0 items-center gap-1 overflow-x-auto sm:flex [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {routeThreadKey && !hasOpenTabs ? (
              <SummitTooltip content="Keep this thread as a tab (or Ctrl+Click any thread in the sidebar)">
                <button
                  type="button"
                  onClick={() => openTab(routeThreadKey)}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-medium transition-colors hover:bg-accent hover:text-foreground"
                >
                  <PinIcon className="size-3" />
                  Pin tab
                </button>
              </SummitTooltip>
            ) : null}
            {environments.map((env) => {
              const active = filters.environmentIds.includes(env.id);
              return (
                <SummitTooltip key={env.id} content={`${env.device} — click to filter`}>
                  <button
                    type="button"
                    onClick={() => toggleArrayFilter("environmentIds", env.id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-0.5 transition-colors",
                      active
                        ? "bg-(--summit-soft) text-(--summit-accent)"
                        : "hover:bg-accent hover:text-foreground",
                    )}
                  >
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        env.connected ? "bg-emerald-500" : "bg-muted-foreground/40",
                      )}
                    />
                    <span className="max-w-36 truncate">{env.label}</span>
                  </button>
                </SummitTooltip>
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
            <SummitTooltip content="Open Fleet Canvas (Alt+C)">
              <button
                type="button"
                onClick={() => (activeSurface.kind === "canvas" ? closeSurface() : openCanvas())}
                className={cn(
                  "summit-num inline-flex shrink-0 items-center gap-1.5 rounded-md px-1.5 py-1 font-medium transition-colors hover:bg-accent sm:py-0.5",
                  workingCount > 0 && "text-info-foreground",
                )}
              >
                <span
                  className={cn(
                    "size-1.5 rounded-full",
                    workingCount > 0 ? "bg-info-foreground" : "bg-muted-foreground/45",
                  )}
                />
                <span>{workingCount}</span>
                <span className="hidden sm:inline">working</span>
              </button>
            </SummitTooltip>

            {/* Pending approval alert pill */}
            {pendingApprovalThreads.length > 0 ? (
              <SummitTooltip content="Jump to thread waiting for approval">
                <button
                  type="button"
                  onClick={jumpToNextApproval}
                  className="inline-flex shrink-0 items-center gap-1 summit-num rounded-md bg-amber-500/18 px-2 py-1 sm:py-0.5 font-semibold text-(--summit-wait) hover:bg-amber-500/28"
                >
                  <AlertCircleIcon className="size-3" />
                  <span>{pendingApprovalThreads.length}</span>
                  <span className="hidden sm:inline">need you</span>
                </button>
              </SummitTooltip>
            ) : null}

            <span className="hidden sm:inline-block h-3 w-px bg-border" />

            {/* Views directory. On phones this bar is also where the layout switcher lives. */}
            <SummitTooltip content="All views and pages">
              <button
                type="button"
                onClick={(event) => {
                  layoutMenu.close();
                  viewsMenu.toggle(event.currentTarget);
                }}
                aria-haspopup="dialog"
                aria-expanded={viewsMenu.anchor !== null}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 font-medium transition-colors max-sm:h-9 max-sm:px-2.5 sm:py-1",
                  activeView || activeSurface.kind === "space" || viewsMenu.anchor
                    ? "bg-(--summit-soft) text-(--summit-accent)"
                    : "hover:bg-accent hover:text-foreground",
                )}
              >
                <TriggerIcon className="size-4 sm:size-3.5" />
                {activeView?.shortLabel ?? (activeSurface.kind === "space" ? "Space" : "Views")}
                <ViewSignalBadge signal={viewSignals.swarm ?? viewSignals.council} />
                <ChevronUpIcon
                  className={cn("size-3 transition-transform", viewsMenu.anchor && "rotate-180")}
                />
              </button>
            </SummitTooltip>

            {customMode ? (
              <button
                type="button"
                onClick={(event) => {
                  viewsMenu.close();
                  layoutMenu.toggle(event.currentTarget);
                }}
                aria-label={`Layout: ${layoutLabel}`}
                aria-haspopup="dialog"
                aria-expanded={layoutMenu.anchor !== null}
                className={cn(
                  "inline-flex h-9 min-w-0 items-center gap-1.5 rounded-md px-2.5 font-medium transition-colors sm:hidden",
                  layoutMenu.anchor
                    ? "bg-(--summit-soft) text-(--summit-accent)"
                    : "hover:bg-accent hover:text-foreground",
                )}
              >
                <SwatchBookIcon className="size-4 shrink-0" />
                <span className="truncate">{layoutLabel}</span>
                <ChevronUpIcon
                  className={cn(
                    "size-3 shrink-0 transition-transform",
                    layoutMenu.anchor && "rotate-180",
                  )}
                />
              </button>
            ) : null}

            {/* Prompt Templates Toolbox button */}
            <SummitTooltip content="Prompt Templates (:: or Alt+P)">
              <button
                type="button"
                onClick={() => openPromptTemplatesModal()}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 font-medium transition-colors max-sm:h-9 max-sm:px-2.5 sm:py-1",
                  promptTemplatesModalOpen
                    ? "bg-(--summit-soft) text-(--summit-accent)"
                    : "hover:bg-accent hover:text-foreground",
                )}
              >
                <BookMarkedIcon className="size-4 sm:size-3.5" />
                <span>Prompts</span>
              </button>
            </SummitTooltip>

            {/* Attach Group Context button (kept separate as a composer action) */}
            <SummitTooltip content="Attach Group Context to composer (Alt+G)">
              <button
                type="button"
                onClick={() =>
                  openGroupContextPicker(activeSurface.kind === "space" ? activeSurface.groupId : null)
                }
                className="inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 font-medium transition-colors hover:bg-accent hover:text-foreground max-sm:h-9 max-sm:px-2.5 sm:py-1"
              >
                <LayersIcon className="size-4 sm:size-3.5" />
                <span>Group</span>
              </button>
            </SummitTooltip>
          </div>
        </div>
      )}

      {viewsMenu.anchor && !zenMode ? (
        <SummitViewsDirectory anchor={viewsMenu.anchor} onClose={viewsMenu.close} />
      ) : null}
      {layoutMenu.anchor && !zenMode ? (
        <SummitAppearanceMenu anchor={layoutMenu.anchor} onClose={layoutMenu.close} />
      ) : null}
    </>
  );
}
