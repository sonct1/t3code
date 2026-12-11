import { useEffect, useMemo } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  FolderKanbanIcon,
  LayoutGridIcon,
  MonitorIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";

import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { cn } from "../lib/utils";
import { expandGroupFilterIds } from "./filterUtils";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function CustomTabBar() {
  const router = useRouter();
  const location = useLocation();

  const openTabKeys = useCustomWorkspaceStore((s) => s.openTabKeys);
  const activeTabKey = useCustomWorkspaceStore((s) => s.activeTabKey);
  const spaceScopedTabs = useCustomWorkspaceStore((s) => s.spaceScopedTabs);
  const setSpaceScopedTabs = useCustomWorkspaceStore((s) => s.setSpaceScopedTabs);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const closeTab = useCustomWorkspaceStore((s) => s.closeTab);
  const setActiveTabKey = useCustomWorkspaceStore((s) => s.setActiveTabKey);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);
  const setMissionControlOpen = useCustomWorkspaceStore((s) => s.setMissionControlOpen);
  const filters = useCustomWorkspaceStore((s) => s.filters);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const sidebarMode = useCustomWorkspaceStore((s) => s.sidebarMode);
  const zenMode = useCustomWorkspaceStore((s) => s.zenMode);
  const pendingNewChildParentKey = useCustomWorkspaceStore((s) => s.pendingNewChildParentKey);
  const setPendingNewChildParentKey = useCustomWorkspaceStore((s) => s.setPendingNewChildParentKey);
  const pendingNewGroupId = useCustomWorkspaceStore((s) => s.pendingNewGroupId);
  const pendingAttachGroupId = useCustomWorkspaceStore((s) => s.pendingAttachGroupId);
  const setPendingNewGroup = useCustomWorkspaceStore((s) => s.setPendingNewGroup);
  const groupNotes = useCustomWorkspaceStore((s) => s.groupNotes);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const setThreadParent = useCustomWorkspaceStore((s) => s.setThreadParent);
  const assignThreadToGroup = useCustomWorkspaceStore((s) => s.assignThreadToGroup);

  const { allThreads, groupOfThread } = useCustomThreadsData();

  const threadByKey = useMemo(
    () => new Map(allThreads.map((t) => [t.key, t])),
    [allThreads],
  );

  const currentRouteKey = useMemo(() => {
    const parts = location.pathname.split("/").filter(Boolean);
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
  }, [location.pathname]);

  const currentThread = currentRouteKey ? threadByKey.get(currentRouteKey) ?? null : null;
  const currentIsTabbed = currentRouteKey ? openTabKeys.includes(currentRouteKey) : false;

  const activeGroup = useMemo(() => {
    const firstNonUngrouped = filters.groupIds.find((id) => id !== "ungrouped");
    return firstNonUngrouped ? groups.find((g) => g.id === firstNonUngrouped) ?? null : null;
  }, [filters.groupIds, groups]);

  const visibleTabs = useMemo(() => {
    const resolved = openTabKeys
      .map((k) => threadByKey.get(k))
      .filter((t): t is CustomThreadItem => Boolean(t));
    if (spaceScopedTabs && activeGroup) {
      const allowed = expandGroupFilterIds([activeGroup.id], groups);
      return resolved.filter((t) => {
        const gid = groupOfThread.get(t.key);
        return gid ? allowed.has(gid) : false;
      });
    }
    return resolved;
  }, [openTabKeys, threadByKey, spaceScopedTabs, activeGroup, groupOfThread]);

  const needsYouThreads = useMemo(
    () => allThreads.filter((t) => t.hasPendingApproval),
    [allThreads],
  );

  const currentDraftId = useMemo(() => {
    const parts = location.pathname.split("/").filter(Boolean);
    if (parts.length === 2 && parts[0] === "draft" && parts[1]) {
      return parts[1] as DraftId;
    }
    return null;
  }, [location.pathname]);

  const currentRouteRef = useMemo<ScopedThreadRef | null>(() => {
    const parts = location.pathname.split("/").filter(Boolean);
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
  }, [location.pathname]);

  // Auto-attach group context into newly opened draft or thread when requested via "New w/ Context"
  useEffect(() => {
    const target: ScopedThreadRef | DraftId | null = currentDraftId ?? currentRouteRef;
    if (!pendingAttachGroupId || !target) return;
    const grp = groups.find((g) => g.id === pendingAttachGroupId);
    if (!grp) {
      setPendingNewGroup(pendingNewGroupId, false);
      return;
    }
    const allowed = new Set(expandGroupFilterIds([grp.id], groups));
    const members = allThreads
      .filter((t) => {
        if (t.isDemo || t.status === "archived" || t.status === "settled") return false;
        const gid = groupOfThread.get(t.key);
        return gid ? allowed.has(gid) : false;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
      .slice(0, 8);
    const store = useComposerDraftStore.getState();
    if (members.length > 0) {
      const records = members.map((t) =>
        threadContextRecord(
          scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId),
          t.title,
        ),
      );
      store.addThreadContexts(target, records, { insertAtCaret: false });
    }
    const note = (groupNotes[grp.id] ?? "").trim();
    if (note) {
      const existing = store.getComposerDraft(target)?.prompt ?? "";
      const prefix = `[Group: ${grp.name} — ${note}]\n`;
      if (!existing.includes(prefix.trim())) {
        store.setPrompt(target, existing ? `${prefix}\n${existing}` : prefix);
      }
    }
    // Keep pendingNewGroupId intact so the promoted thread still gets auto-assigned to grp.id!
    setPendingNewGroup(pendingNewGroupId, false);
  }, [
    pendingAttachGroupId,
    pendingNewGroupId,
    currentDraftId,
    currentRouteRef,
    groups,
    allThreads,
    groupOfThread,
    groupNotes,
    setPendingNewGroup,
  ]);

  // Never auto-add visited threads as tabs (deliberate tabs only).
  // Only focus an already-pinned tab and wire up pending nested child threads / pending group assignment.
  useEffect(() => {
    if (!currentRouteKey) return;
    if (openTabKeys.includes(currentRouteKey)) {
      setActiveTabKey(currentRouteKey);
    }
    if (pendingNewChildParentKey && pendingNewChildParentKey !== currentRouteKey) {
      setThreadParent(currentRouteKey, pendingNewChildParentKey);
      const parentGrp = groupOfThread.get(pendingNewChildParentKey) ?? null;
      if (parentGrp) assignThreadToGroup(currentRouteKey, parentGrp);
      setPendingNewChildParentKey(null);
    }
    if (pendingNewGroupId) {
      assignThreadToGroup(currentRouteKey, pendingNewGroupId);
      setPendingNewGroup(null, false);
    }
  }, [
    currentRouteKey,
    openTabKeys,
    setActiveTabKey,
    pendingNewChildParentKey,
    pendingNewGroupId,
    setThreadParent,
    assignThreadToGroup,
    groupOfThread,
    setPendingNewChildParentKey,
    setPendingNewGroup,
  ]);

  if (sidebarMode === "stock" || zenMode) return null;

  const activateThread = (t: CustomThreadItem, asTab = false) => {
    closeSurface();
    if (asTab) openTab(t.key);
    else if (openTabKeys.includes(t.key)) setActiveTabKey(t.key);
    if (t.isDemo) {
      setSelectedDemoThreadKey(t.key);
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: t.environmentId, threadId: t.id },
      });
    }
  };

  const jumpToNextNeedsYou = () => {
    if (needsYouThreads.length === 0) return;
    const curIdx = needsYouThreads.findIndex((t) => t.key === (currentRouteKey ?? activeTabKey));
    const next = needsYouThreads[(curIdx + 1) % needsYouThreads.length] ?? needsYouThreads[0];
    if (next) activateThread(next, false);
  };

  return (
    <div
      className="relative z-30 hidden sm:flex h-[var(--workspace-topbar-height,2.25rem)] shrink-0 items-center gap-1.5 border-b border-border/45 bg-sidebar/90 pl-[max(var(--workspace-gutter-start,0px),1rem)] pr-[max(var(--workspace-gutter-end,0px),10.5rem)] text-[11px] backdrop-blur select-none"
    >
      {/* Space scope pill */}
      {activeGroup ? (
        <button
          type="button"
          onClick={() => setSpaceScopedTabs(!spaceScopedTabs)}
          className={cn(
            "inline-flex shrink-0 items-center gap-1 rounded-md border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
            spaceScopedTabs
              ? "border-primary/50 bg-primary/15 text-primary"
              : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground",
          )}
          title={
            spaceScopedTabs
              ? `Showing tabs in Space "${activeGroup.name}" — click to show all tabs`
              : `Showing all tabs — click to scope tabs to Space "${activeGroup.name}"`
          }
        >
          <span
            className="size-1.5 rounded-full"
            style={{ backgroundColor: activeGroup.color }}
          />
          <FolderKanbanIcon className="size-3 opacity-80" />
          <span className="max-w-24 truncate">{activeGroup.name}</span>
        </button>
      ) : null}

      {/* Deliberately Pinned Thread Tabs */}
      <div
        onWheel={(e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.currentTarget.scrollLeft += e.deltaY;
          }
        }}
        className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {visibleTabs.map((t) => {
          const isActive = t.isDemo
            ? activeTabKey === t.key
            : currentRouteKey === t.key;
          return (
            <div
              key={t.key}
              onMouseDown={(e) => {
                if (e.button === 1) {
                  e.preventDefault();
                  closeTab(t.key);
                }
              }}
              onClick={() => activateThread(t, false)}
              className={cn(
                "group flex max-w-52 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 transition-colors",
                isActive
                  ? "border-border bg-background text-foreground shadow-xs"
                  : "border-transparent bg-muted/40 text-muted-foreground hover:bg-muted/80 hover:text-foreground",
              )}
            >
              {t.hasPendingApproval ? (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-amber-400"
                  title="Needs you"
                />
              ) : t.status === "working" ? (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-emerald-400"
                  title="Working"
                />
              ) : (
                <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/40" />
              )}

              <span className="truncate font-medium">{t.title}</span>

              <span className="hidden shrink-0 items-center gap-0.5 whitespace-nowrap rounded bg-muted/80 px-1 py-0.25 text-[9.5px] text-muted-foreground md:inline-flex">
                <MonitorIcon className="size-2.5 opacity-60" />
                {t.environmentLabel.split(" ")[0]?.slice(0, 10)}
              </span>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.key);
                }}
                className="ml-0.5 rounded p-0.5 opacity-50 hover:bg-accent hover:opacity-100"
                title="Close tab (Alt+W)"
              >
                <XIcon className="size-2.5" />
              </button>
            </div>
          );
        })}

        {/* Deliberate "+ Tab" button for the currently viewed thread */}
        {currentThread && !currentIsTabbed ? (
          <button
            type="button"
            onClick={() => openTab(currentThread.key)}
            className="inline-flex shrink-0 items-center gap-1 rounded-md border border-dashed border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground transition-colors hover:border-primary/50 hover:bg-accent hover:text-foreground"
            title={`Pin "${currentThread.title}" as a tab (or Ctrl+Click / Middle-click any thread in sidebar)`}
          >
            <PlusIcon className="size-3" />
            <span>Pin tab</span>
          </button>
        ) : visibleTabs.length === 0 ? (
          <span className="px-1.5 text-[10.5px] text-muted-foreground/60">
            Ctrl+Click or Middle-click any thread to open as a tab
          </span>
        ) : null}
      </div>

      {/* Right side: Needs You queue (Alt+N) + Board (Alt+B), safely left of native top-right panel icons */}
      <div className="flex shrink-0 items-center gap-1 pl-1">
        {needsYouThreads.length > 0 ? (
          <button
            type="button"
            onClick={jumpToNextNeedsYou}
            className="inline-flex items-center gap-1 rounded-md bg-amber-500/20 px-2 py-0.5 text-[10.5px] font-semibold text-amber-500 hover:bg-amber-500/30"
            title="Jump to next agent that needs you (Alt+N)"
          >
            <AlertCircleIcon className="size-3" />
            Needs you ({needsYouThreads.length})
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => setMissionControlOpen(true)}
          className="inline-flex items-center gap-1 rounded-md border border-border/60 bg-background/60 px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Mission Control Board (Alt+B)"
        >
          <LayoutGridIcon className="size-3" />
          <span className="hidden sm:inline">Board</span>
        </button>
      </div>
    </div>
  );
}
