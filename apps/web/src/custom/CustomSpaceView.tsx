import { useMemo, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import {
  ArchiveIcon,
  ArrowLeftIcon,
  CheckIcon,
  CopyIcon,
  GitBranchIcon,
  LayersIcon,
  MonitorIcon,
  PanelLeftIcon,
  PinIcon,
  PlusIcon,
  UsersIcon,
  WorkflowIcon,
} from "lucide-react";

import { dispatchCommandPalette } from "../commandPaletteStore";
import { useSidebar } from "../components/ui/sidebar";
import { useThreadActions } from "../hooks/useThreadActions";
import { cn } from "../lib/utils";
import { expandGroupFilterIds } from "./filterUtils";
import { buildGroupReferenceMarkdown } from "./GroupContextPickerModal";
import { NeedsYouCard } from "./NeedsYouCard";
import type { CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

function formatAge(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function CustomSpaceView({ groupId }: { groupId: string }) {
  const router = useRouter();
  const { isMobile, toggleSidebar } = useSidebar();
  const { settleThread, archiveThread } = useThreadActions();

  const groups = useCustomWorkspaceStore((s) => s.groups);
  const groupNotes = useCustomWorkspaceStore((s) => s.groupNotes);
  const setGroupNote = useCustomWorkspaceStore((s) => s.setGroupNote);
  const openHome = useCustomWorkspaceStore((s) => s.openHome);
  const openCouncilLaunchModal = useCustomWorkspaceStore((s) => s.openCouncilLaunchModal);
  const openSwarmLaunchModal = useCustomWorkspaceStore((s) => s.openSwarmLaunchModal);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const setPendingNewGroup = useCustomWorkspaceStore((s) => s.setPendingNewGroup);
  const openGroupContextPicker = useCustomWorkspaceStore((s) => s.openGroupContextPicker);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);

  const { allThreads, groupOfThread, effectiveParentByKey } = useCustomThreadsData();

  const [subgroupFilterId, setSubgroupFilterId] = useState<string>("all");
  const [showSettled, setShowSettled] = useState(false);
  const [copied, setCopied] = useState(false);

  const group = useMemo(() => groups.find((g) => g.id === groupId) ?? null, [groups, groupId]);
  const subgroups = useMemo(
    () => groups.filter((g) => g.parentGroupId === groupId),
    [groups, groupId],
  );

  const spaceThreads = useMemo(() => {
    if (!group) return [];
    const targetIds =
      subgroupFilterId === "all"
        ? new Set(expandGroupFilterIds([group.id], groups))
        : new Set([subgroupFilterId]);
    return allThreads
      .filter((t) => {
        if (t.status === "archived") return false;
        const gid = groupOfThread.get(t.key);
        return gid ? targetIds.has(gid) : false;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [group, subgroupFilterId, groups, allThreads, groupOfThread]);

  const needsYou = useMemo(
    () => spaceThreads.filter((t) => t.hasPendingApproval),
    [spaceThreads],
  );

  const settledCount = useMemo(
    () => spaceThreads.filter((t) => t.status === "settled").length,
    [spaceThreads],
  );

  const visibleThreads = useMemo(
    () => (showSettled ? spaceThreads : spaceThreads.filter((t) => t.status !== "settled")),
    [spaceThreads, showSettled],
  );

  const { roots, childrenByParent } = useMemo(() => {
    const visibleKeySet = new Set(visibleThreads.map((t) => t.key));
    const map = new Map<string, CustomThreadItem[]>();
    const rootList: CustomThreadItem[] = [];
    for (const t of visibleThreads) {
      const parentKey = effectiveParentByKey.get(t.key);
      if (parentKey && visibleKeySet.has(parentKey)) {
        const arr = map.get(parentKey) ?? [];
        arr.push(t);
        map.set(parentKey, arr);
      } else {
        rootList.push(t);
      }
    }
    return { roots: rootList, childrenByParent: map };
  }, [visibleThreads, effectiveParentByKey]);

  if (!group) {
    return (
      <div className="flex h-full flex-1 flex-col items-center justify-center gap-3 bg-background p-6">
        <p className="text-sm text-muted-foreground">This space no longer exists.</p>
        <button
          type="button"
          onClick={openHome}
          className="rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium hover:bg-accent"
        >
          Back to Home
        </button>
      </div>
    );
  }

  const openChat = (thread: CustomThreadItem, asTab = false) => {
    if (asTab) openTab(thread.key);
    closeSurface();
    if (thread.isDemo) {
      setSelectedDemoThreadKey(thread.key);
    } else {
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: thread.environmentId, threadId: thread.id },
      });
    }
  };

  const startNewInGroup = (attachContext: boolean) => {
    setPendingNewGroup(group.id, attachContext);
    closeSurface();
    dispatchCommandPalette({ _tag: "OpenNewThreadIn" });
  };

  const copyRef = async () => {
    const md = buildGroupReferenceMarkdown(
      group,
      visibleThreads.length > 0 ? visibleThreads : spaceThreads,
      groupNotes[group.id],
    );
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const renderThreadRow = (t: CustomThreadItem, isChild = false) => (
    <div
      key={t.key}
      className={cn(
        "group flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2 transition-colors hover:border-ring/50",
        isChild && "ml-5 border-l-2 border-l-border bg-card/70",
      )}
    >
      <button
        type="button"
        onClick={() => openChat(t)}
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
      >
        <span
          className={cn(
            "size-2 shrink-0 rounded-full",
            t.hasPendingApproval
              ? "bg-amber-400"
              : t.status === "working"
                ? "animate-pulse bg-emerald-400"
                : t.status === "settled"
                  ? "bg-muted-foreground/35"
                  : "bg-sky-400/75",
          )}
        />
        <span className="truncate text-[12px] font-medium text-foreground">
          {isChild ? "↳ " : ""}
          {t.title}
        </span>
        {t.branch ? (
          <span className="hidden items-center gap-0.5 rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex">
            <GitBranchIcon className="size-2.5" />
            {t.branch}
          </span>
        ) : null}
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground">
          <MonitorIcon className="size-2.5 opacity-70" />
          {t.environmentLabel} · {formatAge(t.updatedAtMs)}
        </span>
        <button
          type="button"
          onClick={() => openChat(t, true)}
          className="rounded p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground hover:opacity-100"
          title="Open in Tab"
        >
          <PinIcon className="size-3" />
        </button>
        {t.status !== "settled" && !t.isDemo ? (
          <button
            type="button"
            onClick={() =>
              void settleThread(
                scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId),
              )
            }
            className="rounded p-1 text-muted-foreground opacity-70 hover:bg-emerald-500/20 hover:text-emerald-500 hover:opacity-100"
            title="Settle thread"
          >
            <CheckIcon className="size-3" />
          </button>
        ) : null}
        {!t.isDemo ? (
          <button
            type="button"
            onClick={() =>
              void archiveThread(
                scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId),
              )
            }
            className="rounded p-1 text-muted-foreground opacity-70 hover:bg-accent hover:text-foreground hover:opacity-100"
            title="Archive thread"
          >
            <ArchiveIcon className="size-3" />
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {/* Top Bar — quiet hairline chrome */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border/45 bg-background/80 px-3 sm:px-6 py-2.5 backdrop-blur-xs">
        <div className="flex items-center gap-2">
          {isMobile ? (
            <button
              type="button"
              onClick={() => toggleSidebar()}
              className="flex size-7 items-center justify-center rounded-full border border-border/60 bg-card/80 text-foreground hover:bg-accent"
              title="Open sidebar"
            >
              <PanelLeftIcon className="size-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={openHome}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Back to Home (Alt+H)"
          >
            <ArrowLeftIcon className="size-3.5" />
            Home
          </button>
          <span className="h-3.5 w-px bg-border/60" />
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: group.color }}
          />
          <span
            className="text-[17px] leading-none font-normal tracking-[-0.02em] text-foreground"
            style={{ fontFamily: 'Georgia, "Iowan Old Style", "Newsreader", serif' }}
          >
            {group.name}
          </span>
          <span className="rounded-full border border-border/55 bg-secondary/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground tabular-nums">
            {spaceThreads.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => void copyRef()}
            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 hover:border-border hover:bg-accent hover:text-foreground"
            title="Copy Group ID, notes, and member threads"
          >
            {copied ? (
              <>
                <CheckIcon className="size-3 text-emerald-500" />
                Copied
              </>
            ) : (
              <>
                <CopyIcon className="size-3 text-muted-foreground" />
                Copy Ref
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => openGroupContextPicker(group.id)}
            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-card/70 px-2.5 py-1 text-[11px] font-medium text-foreground/85 hover:border-border hover:bg-accent hover:text-foreground"
            title="Attach Group Context (Alt+G)"
          >
            <LayersIcon className="size-3 text-muted-foreground" />
            Attach
          </button>
          <button
            type="button"
            onClick={() =>
              openSwarmLaunchModal({
                groupId: group.id,
                contextRefs: (visibleThreads.length > 0 ? visibleThreads : spaceThreads)
                  .slice(0, 8)
                  .map((t) => ({
                    environmentId: t.environmentId,
                    threadId: t.id,
                    title: t.title,
                  })),
                groupNote: groupNotes[group.id] ?? null,
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-400 hover:bg-sky-500/25"
            title="Launch an Agent Swarm scoped to this group with its context attached"
          >
            <WorkflowIcon className="size-3" />
            Swarm
          </button>
          <button
            type="button"
            onClick={() =>
              openCouncilLaunchModal({
                groupId: group.id,
                contextRefs: (visibleThreads.length > 0 ? visibleThreads : spaceThreads)
                  .slice(0, 8)
                  .map((t) => ({
                    environmentId: t.environmentId,
                    threadId: t.id,
                    title: t.title,
                  })),
                groupNote: groupNotes[group.id] ?? null,
              })
            }
            className="inline-flex items-center gap-1 rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-1 text-[11px] font-medium text-violet-400 hover:bg-violet-500/25"
            title="Launch an Advisory Council scoped to this group with its context attached"
          >
            <UsersIcon className="size-3" />
            Council
          </button>
          <button
            type="button"
            onClick={() => startNewInGroup(true)}
            className="inline-flex items-center gap-1 rounded-full border border-border/60 bg-secondary/50 px-2.5 py-1 text-[11px] font-medium text-foreground hover:bg-accent"
            title="Start a new thread in this group with its active threads pre-attached as context"
          >
            <PlusIcon className="size-3" />
            New w/ Context
          </button>
          <button
            type="button"
            onClick={() => startNewInGroup(false)}
            className="inline-flex items-center gap-1 rounded-full bg-foreground px-3 py-1 text-[11px] font-medium text-background hover:opacity-90"
            title="Start a new thread automatically assigned to this group"
          >
            <PlusIcon className="size-3" />
            New in Group
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 overflow-y-auto px-3.5 py-4 sm:px-6 sm:py-5">
        <div className="mx-auto max-w-4xl space-y-5">
          {/* Subgroup pills */}
          {subgroups.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSubgroupFilterId("all")}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                  subgroupFilterId === "all"
                    ? "border-primary/60 bg-primary/15 text-foreground"
                    : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                )}
              >
                All
              </button>
              {subgroups.map((sub) => (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setSubgroupFilterId(sub.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors",
                    subgroupFilterId === sub.id
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border bg-secondary/50 text-muted-foreground hover:text-foreground",
                  )}
                >
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: sub.color }}
                  />
                  {sub.name}
                </button>
              ))}
            </div>
          ) : null}

          {/* Space Scratchpad */}
          <section
            className="rounded-xl border border-border bg-card p-3.5"
            style={{ borderLeftWidth: 3, borderLeftColor: group.color }}
          >
            <div className="mb-1.5 flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
              <span>Space Scratchpad</span>
              <span className="font-normal normal-case">Auto-saved · optional in Alt+G</span>
            </div>
            <textarea
              rows={3}
              value={groupNotes[group.id] ?? ""}
              onChange={(e) => setGroupNote(group.id, e.target.value)}
              placeholder={`Add context, goals, or next steps for ${group.name}…`}
              className="w-full resize-y bg-transparent text-[12px] leading-relaxed text-foreground outline-none placeholder:text-muted-foreground/60"
            />
          </section>

          {/* Needs You in this Space */}
          {needsYou.length > 0 ? (
            <section className="space-y-2.5">
              <div className="text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
                Needs you ({needsYou.length})
              </div>
              <div className="space-y-2.5">
                {needsYou.map((t) => (
                  <NeedsYouCard
                    key={t.key}
                    thread={t}
                    groupName={group.name}
                    groupColor={group.color}
                    onOpenChat={(item) => openChat(item)}
                  />
                ))}
              </div>
            </section>
          ) : null}

          {/* Threads in this Space */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-[10.5px] font-semibold tracking-wider text-muted-foreground uppercase">
              <span>Threads ({visibleThreads.length})</span>
              {settledCount > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowSettled((v) => !v)}
                  className="font-medium normal-case text-muted-foreground hover:text-foreground"
                >
                  {showSettled ? "Hide settled" : `Show settled (${settledCount})`}
                </button>
              ) : null}
            </div>

            {roots.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border/70 px-4 py-6 text-center text-[12px] text-muted-foreground">
                No active threads in this space. Click <strong>New in Group</strong> to start one.
              </p>
            ) : (
              <div className="space-y-1.5">
                {roots.map((root) => {
                  const kids = childrenByParent.get(root.key) ?? [];
                  return (
                    <div key={root.key} className="space-y-1">
                      {renderThreadRow(root, false)}
                      {kids.map((child) => renderThreadRow(child, true))}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
