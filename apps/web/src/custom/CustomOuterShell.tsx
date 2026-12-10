import { useEffect } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  LayoutGridIcon,
  Maximize2Icon,
  Minimize2Icon,
  MonitorIcon,
} from "lucide-react";

import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import { MissionControlBoard } from "./MissionControlBoard";
import { ThreadTokenInspector } from "./ThreadTokenInspector";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function CustomOuterShell() {
  const router = useRouter();
  const { setOpen: setSidebarOpen } = useSidebar();

  const missionControlOpen = useCustomWorkspaceStore((s) => s.missionControlOpen);
  const setMissionControlOpen = useCustomWorkspaceStore((s) => s.setMissionControlOpen);
  const zenMode = useCustomWorkspaceStore((s) => s.zenMode);
  const setZenMode = useCustomWorkspaceStore((s) => s.setZenMode);
  const filters = useCustomWorkspaceStore((s) => s.filters);
  const setFilter = useCustomWorkspaceStore((s) => s.setFilter);
  const resetFilters = useCustomWorkspaceStore((s) => s.resetFilters);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);
  const openTabKeys = useCustomWorkspaceStore((s) => s.openTabKeys);
  const activeTabKey = useCustomWorkspaceStore((s) => s.activeTabKey);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const closeTab = useCustomWorkspaceStore((s) => s.closeTab);

  const { environments, allThreads } = useCustomThreadsData();

  const workingCount = allThreads.filter((t) => t.status === "working").length;
  const pendingApprovalThreads = allThreads.filter((t) => t.hasPendingApproval);

  // Sync Zen Mode with sidebar visibility and a clean DOM attribute
  useEffect(() => {
    document.documentElement.dataset.customZen = zenMode ? "true" : "false";
    if (zenMode) {
      setSidebarOpen(false);
    } else {
      setSidebarOpen(true);
    }
  }, [zenMode, setSidebarOpen]);

  // Global keyboard shortcuts: Alt+B (Board), Alt+Z (Zen), Alt+1..9 (Groups), Alt+0 (Reset)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && missionControlOpen) {
        e.preventDefault();
        setMissionControlOpen(false);
        return;
      }
      if (!e.altKey || e.ctrlKey || e.metaKey) return;

      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTyping) return;

      const lower = e.key.toLowerCase();
      if (lower === "b") {
        e.preventDefault();
        setMissionControlOpen(!missionControlOpen);
      } else if (lower === "z") {
        e.preventDefault();
        setZenMode(!zenMode);
      } else if (lower === "n") {
        e.preventDefault();
        if (pendingApprovalThreads.length > 0) {
          const curIdx = pendingApprovalThreads.findIndex((t) => t.key === activeTabKey);
          const next = pendingApprovalThreads[(curIdx + 1) % pendingApprovalThreads.length] ?? pendingApprovalThreads[0];
          if (next) {
            openTab(next.key);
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
          openTab(nextThread.key);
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
          setFilter("groupId", filters.groupId === grp.id ? "all" : grp.id);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    missionControlOpen,
    zenMode,
    groups,
    filters.groupId,
    setMissionControlOpen,
    setZenMode,
    setFilter,
    resetFilters,
    pendingApprovalThreads,
    activeTabKey,
    openTabKeys,
    openTab,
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
      setMissionControlOpen(true);
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: next.environmentId, threadId: next.id },
      });
    }
  };

  return (
    <>
      <MissionControlBoard />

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
        /* Quiet Docked Bottom Status Bar (zero overlap with composer) */
        <div className="flex h-7 shrink-0 items-center justify-between gap-2 border-t border-border/50 bg-sidebar/90 px-3 text-[10.5px] text-muted-foreground select-none">
          {/* Live environments summary */}
          <div className="hidden items-center gap-1 sm:flex">
            {environments.map((env) => {
              const active = filters.environmentId === env.id;
              return (
                <button
                  key={env.id}
                  type="button"
                  onClick={() => setFilter("environmentId", active ? "all" : env.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 transition-colors",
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

          <div className="ml-auto flex items-center gap-1.5">
          {/* Per-thread Token Telemetry */}
          <ThreadTokenInspector />

          <span className="h-3 w-px bg-border" />

          {/* Working count */}
          <button
            type="button"
            onClick={() => setMissionControlOpen(true)}
            className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium text-emerald-400 hover:bg-emerald-500/15"
            title="Open Mission Control Board (Alt+B)"
          >
            <span className="size-1.5 rounded-full bg-emerald-400" />
            {workingCount} working
          </button>

          {/* Pending approval alert pill */}
          {pendingApprovalThreads.length > 0 ? (
            <button
              type="button"
              onClick={jumpToNextApproval}
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2 py-0.5 font-medium text-amber-400 hover:bg-amber-500/30"
              title="Jump to thread waiting for approval"
            >
              <AlertCircleIcon className="size-3" />
              {pendingApprovalThreads.length} approval
            </button>
          ) : null}

          <span className="h-3 w-px bg-border" />

          {/* Board button */}
          <button
            type="button"
            onClick={() => setMissionControlOpen(true)}
            className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 font-medium text-foreground/85 hover:bg-accent"
            title="Mission Control Board (Alt+B)"
          >
            <LayoutGridIcon className="size-3" />
            Board
          </button>

          {/* Zen button */}
          <button
            type="button"
            onClick={() => setZenMode(true)}
            className="inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Zen / Focus Mode (Alt+Z)"
          >
            <Maximize2Icon className="size-3" />
            Zen
          </button>
          </div>
        </div>
      )}
    </>
  );
}
