import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  FolderKanbanIcon,
  PlusIcon,
  XIcon,
} from "lucide-react";

import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { observeResize } from "../lib/observeResize";
import { cn } from "../lib/utils";
import { selectThreadRightPanelState, useRightPanelStore } from "../rightPanelStore";
import { expandGroupFilterIds } from "./filterUtils";
import { SummitTopControls } from "./SummitTopControls";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useStockElement } from "./useStockElement";
import { useCustomWorkspaceStore } from "./workspaceStore";
import { routeSegments } from "./threadRoute";
import { COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS } from "../workspaceTitlebar";

/** Below this the bar or chat header drops the control labels and keeps the icons. */
const COMPACT_CONTROLS_BELOW = 620;

function useIsNarrow(element: HTMLElement | null): boolean {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    if (!element) return;
    const measure = () => setNarrow(element.clientWidth < COMPACT_CONTROLS_BELOW);
    measure();
    return observeResize(element, measure);
  }, [element]);
  return narrow;
}

/** Routes whose stock chat header can hold the Views and layout controls. */
function isChatRoute(pathname: string): boolean {
  const [first, second, ...rest] = routeSegments(pathname);
  if (!first) return true;
  if (first === "new" && !second) return true;
  return Boolean(second) && rest.length === 0 && first !== "settings" && first !== "projects";
}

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
  const activeSurfaceKind = useCustomWorkspaceStore((s) => s.activeSurface.kind);
  const setThreadParent = useCustomWorkspaceStore((s) => s.setThreadParent);
  const assignThreadToGroup = useCustomWorkspaceStore((s) => s.assignThreadToGroup);

  const { allThreads, groupOfThread, environments } = useCustomThreadsData();
  const environmentCount = environments.length;

  const threadByKey = useMemo(
    () => new Map(allThreads.map((t) => [t.key, t])),
    [allThreads],
  );

  const currentRouteKey = useMemo(() => {
    const parts = routeSegments(location.pathname);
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
    const parts = routeSegments(location.pathname);
    if (parts.length === 2 && parts[0] === "draft" && parts[1]) {
      return parts[1] as DraftId;
    }
    return null;
  }, [location.pathname]);

  const currentRouteRef = useMemo<ScopedThreadRef | null>(() => {
    const parts = routeSegments(location.pathname);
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

  const [barElement, setBarElement] = useState<HTMLDivElement | null>(null);
  const customMode = sidebarMode !== "stock" && !zenMode;
  // The chat has its own header, so an empty tab bar above it would only be a second, blank one.
  // The controls then join that header. Every other page keeps the bar, which also clears the
  // sidebar toggle and the window controls for them.
  const inChatHeader =
    customMode &&
    activeSurfaceKind === "chat" &&
    visibleTabs.length === 0 &&
    !activeGroup &&
    isChatRoute(location.pathname);
  const chatHeader = useStockElement(inChatHeader ? "[data-chat-header]" : null);
  const controlsAreCompact = useIsNarrow(inChatHeader ? chatHeader : barElement);
  const rightPanelOpen = useRightPanelStore(
    (s) => selectThreadRightPanelState(s.byThreadKey, currentRouteRef).isOpen,
  );

  if (!customMode) return null;
  if (inChatHeader) {
    return chatHeader
      ? createPortal(
          <SummitTopControls
            compact={controlsAreCompact}
            className="summit-header-controls max-sm:hidden"
          />,
          chatHeader,
        )
      : null;
  }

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
      ref={setBarElement}
      className={cn(
        "summit-shell summit-tab-bar relative z-30 hidden h-[var(--workspace-topbar-height,2.25rem)] shrink-0 items-stretch gap-1.5 border-b border-border bg-sidebar pl-[max(var(--workspace-gutter-start,0px),0.75rem)] text-xs select-none sm:flex",
        COLLAPSED_SIDEBAR_TITLEBAR_INSET_CLASS,
        // In the chat, the stock panel toggles float over this end: three, or four with a panel open.
        activeSurfaceKind !== "chat" || !isChatRoute(location.pathname)
          ? "pr-[max(var(--workspace-gutter-end,0px),var(--workspace-native-controls-inset,0px))]"
          : rightPanelOpen
            ? "pr-[calc(var(--workspace-controls-right,0.75rem)+8.5rem)]"
            : "pr-[calc(var(--workspace-controls-right,0.75rem)+6.5rem)]",
      )}
    >
      {/* Space scope pill */}
      {activeGroup ? (
        <button
          type="button"
          onClick={() => setSpaceScopedTabs(!spaceScopedTabs)}
          className={cn(
            "inline-flex h-7 shrink-0 items-center gap-1.5 self-center rounded-lg px-2 font-medium transition-colors",
            spaceScopedTabs
              ? "bg-(--summit-soft) text-(--summit-accent)"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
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
        className="flex min-w-0 flex-1 items-stretch overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
                "group/tab relative flex max-w-60 shrink-0 cursor-pointer items-center gap-2 border-r border-border pr-1.5 pl-3 transition-colors first:border-l",
                isActive && activeSurfaceKind === "chat"
                  ? "bg-background font-semibold text-foreground after:absolute after:inset-x-0 after:-bottom-px after:h-px after:bg-background before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-(--summit-accent)"
                  : "font-medium text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
              )}
            >
              {t.hasPendingApproval ? (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-amber-500"
                  title="Needs you"
                />
              ) : t.status === "working" ? (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-(--summit-live)"
                  title="Working"
                />
              ) : (
                <span className="size-1.5 shrink-0 rounded-full bg-muted-foreground/40" />
              )}

              <span className="truncate">{t.title}</span>

              {environmentCount > 1 ? (
                <span className="hidden max-w-20 shrink-0 truncate text-2xs font-normal text-muted-foreground md:block">
                  {t.environmentLabel}
                </span>
              ) : null}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  closeTab(t.key);
                }}
                className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-md transition-opacity hover:bg-foreground/8",
                  isActive
                    ? "opacity-70 hover:opacity-100"
                    : "opacity-0 group-hover/tab:opacity-70 hover:opacity-100! focus-visible:opacity-100",
                )}
                title="Close tab (Alt+W)"
              >
                <XIcon className="size-3" />
              </button>
            </div>
          );
        })}

        {/* Deliberate "+ Tab" button for the currently viewed thread */}
        {currentThread && !currentIsTabbed ? (
          <button
            type="button"
            onClick={() => openTab(currentThread.key)}
            className="ml-1.5 inline-flex h-7 shrink-0 items-center gap-1 self-center rounded-lg px-2 font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={`Pin "${currentThread.title}" as a tab (or Ctrl+Click / Middle-click any thread in sidebar)`}
          >
            <PlusIcon className="size-3" />
            <span>Pin tab</span>
          </button>
        ) : visibleTabs.length === 0 ? (
          <span className="self-center px-1.5 text-muted-foreground">
            Ctrl+Click a thread to keep it here as a tab
          </span>
        ) : null}
      </div>

      {/* Right side: Needs You queue (Alt+N), safely left of native top-right panel icons */}
      {needsYouThreads.length > 0 ? (
        <div className="flex shrink-0 items-center gap-1 pl-1">
          <button
            type="button"
            onClick={jumpToNextNeedsYou}
            className="summit-num inline-flex h-7 items-center gap-1.5 rounded-lg bg-amber-500/18 px-2.5 font-semibold text-(--summit-wait) transition-colors hover:bg-amber-500/28"
            title="Jump to next agent that needs you (Alt+N)"
          >
            <AlertCircleIcon className="size-3.5" />
            {needsYouThreads.length} {controlsAreCompact ? null : "need you"}
          </button>
        </div>
      ) : null}
      <SummitTopControls compact={controlsAreCompact} className="pl-1" />
    </div>
  );
}
