import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import { threadContextRecord } from "@t3tools/shared/composerContextReferences";
import {
  CheckIcon,
  CopyIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";

import { dispatchCommandPalette } from "../commandPaletteStore";
import { type DraftId, useComposerDraftStore } from "../composerDraftStore";
import { cn } from "../lib/utils";
import { expandGroupFilterIds } from "./filterUtils";
import type { CustomGroup, CustomThreadItem } from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

function parseComposerTarget(pathname: string): ScopedThreadRef | DraftId | null {
  const parts = pathname.split("/").filter(Boolean);
  if (parts.length === 2 && parts[0] === "draft" && parts[1]) {
    return parts[1] as DraftId;
  }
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

export function buildGroupReferenceMarkdown(
  group: CustomGroup,
  threads: readonly CustomThreadItem[],
  note?: string,
): string {
  const lines: string[] = [`### Group: ${group.name} (id: ${group.id})`];
  if (note?.trim()) {
    lines.push("", `**Notes:** ${note.trim()}`);
  }
  lines.push("", "**Threads:**");
  for (const t of threads) {
    lines.push(
      `- ${t.title} (\`threadId: ${t.id}\`, \`environmentId: ${t.environmentId}\`, ${t.status})`,
    );
  }
  return lines.join("\n");
}

const DEFAULT_PRECHECK_LIMIT = 8;

export function GroupContextPickerModal() {
  const location = useLocation();
  const isOpen = useCustomWorkspaceStore((s) => s.groupContextPickerOpen);
  const preselectedGroupId = useCustomWorkspaceStore((s) => s.groupContextPickerGroupId);
  const closePicker = useCustomWorkspaceStore((s) => s.closeGroupContextPicker);
  const openCouncilLaunchModal = useCustomWorkspaceStore((s) => s.openCouncilLaunchModal);
  const openSwarmLaunchModal = useCustomWorkspaceStore((s) => s.openSwarmLaunchModal);
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const setPendingNewGroup = useCustomWorkspaceStore((s) => s.setPendingNewGroup);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const groupNotes = useCustomWorkspaceStore((s) => s.groupNotes);

  const { allThreads, groupOfThread } = useCustomThreadsData();

  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [includeSubgroups, setIncludeSubgroups] = useState(true);
  const [includeSettled, setIncludeSettled] = useState(false);
  const [includeNote, setIncludeNote] = useState(true);
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());
  const [copied, setCopied] = useState(false);

  const activeTarget = useMemo(() => parseComposerTarget(location.pathname), [location.pathname]);
  const hasLiveComposer =
    (activeSurface.kind === "chat" || activeSurface.kind === "canvas") && activeTarget !== null;

  useEffect(() => {
    if (!isOpen) return;
    const fallback =
      preselectedGroupId ??
      (activeSurface.kind === "space" ? activeSurface.groupId : null) ??
      groups[0]?.id ??
      "";
    setSelectedGroupId(fallback);
    setCopied(false);
  }, [isOpen, preselectedGroupId, activeSurface, groups]);

  const selectedGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? null,
    [groups, selectedGroupId],
  );

  const groupThreads = useMemo(() => {
    if (!selectedGroup) return [];
    const allowedGroupIds = includeSubgroups
      ? new Set(expandGroupFilterIds([selectedGroup.id], groups))
      : new Set([selectedGroup.id]);
    return allThreads
      .filter((t) => {
        if (t.isDemo || t.status === "archived") return false;
        const gid = groupOfThread.get(t.key);
        return gid ? allowedGroupIds.has(gid) : false;
      })
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  }, [selectedGroup, includeSubgroups, groups, allThreads, groupOfThread]);

  // Pre-check active/idle threads (up to DEFAULT_PRECHECK_LIMIT); include settled only if toggled.
  useEffect(() => {
    if (!isOpen) return;
    const next = new Set<string>();
    for (const t of groupThreads) {
      if (!includeSettled && t.status === "settled") continue;
      if (next.size >= DEFAULT_PRECHECK_LIMIT && !includeSettled) break;
      next.add(t.key);
    }
    setCheckedKeys(next);
  }, [isOpen, selectedGroupId, includeSubgroups, includeSettled, groupThreads]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closePicker();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, closePicker]);

  if (!isOpen) return null;

  const selectedThreads = groupThreads.filter((t) => checkedKeys.has(t.key));
  const note = selectedGroup ? (groupNotes[selectedGroup.id] ?? "").trim() : "";

  const toggleKey = (key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const attachToComposer = () => {
    if (!activeTarget || selectedThreads.length === 0) return;
    const store = useComposerDraftStore.getState();
    const records = selectedThreads.map((t) =>
      threadContextRecord(
        scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId),
        t.title,
      ),
    );
    store.addThreadContexts(activeTarget, records, { insertAtCaret: false });
    if (includeNote && note && selectedGroup) {
      const existing = store.getComposerDraft(activeTarget)?.prompt ?? "";
      const prefix = `[Group: ${selectedGroup.name} — ${note}]\n`;
      if (!existing.includes(prefix.trim())) {
        store.setPrompt(activeTarget, existing ? `${prefix}\n${existing}` : prefix);
      }
    }
    closeSurface();
    closePicker();
  };

  const startNewThreadWithGroupContext = () => {
    if (!selectedGroup) return;
    setPendingNewGroup(selectedGroup.id, true);
    closeSurface();
    closePicker();
    dispatchCommandPalette({ _tag: "OpenNewThreadIn" });
  };

  const copyGroupRef = async () => {
    if (!selectedGroup) return;
    const md = buildGroupReferenceMarkdown(
      selectedGroup,
      selectedThreads.length > 0 ? selectedThreads : groupThreads,
      includeNote ? note : undefined,
    );
    try {
      await navigator.clipboard.writeText(md);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const modal = (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) closePicker();
      }}
    >
      <div className="flex max-h-[82vh] w-full max-w-xl flex-col overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <LayersIcon className="size-4 text-primary" />
            <h2 className="text-[13.5px] font-semibold">Attach Group Context</h2>
            <kbd className="rounded border border-border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
              Alt+G
            </kbd>
          </div>
          <button
            type="button"
            onClick={closePicker}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        {/* Group pills */}
        <div className="flex flex-wrap gap-1.5 border-b border-border/70 px-4 py-2.5">
          {groups.length === 0 ? (
            <span className="text-xs text-muted-foreground">No groups created yet.</span>
          ) : (
            groups.map((g) => {
              const active = g.id === selectedGroupId;
              return (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setSelectedGroupId(g.id)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                    active
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border bg-secondary/50 text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                >
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: g.color }}
                  />
                  {g.name}
                </button>
              );
            })
          )}
        </div>

        {/* Options */}
        <div className="flex flex-wrap items-center gap-4 border-b border-border/60 bg-secondary/30 px-4 py-2 text-[11px] text-muted-foreground">
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeSubgroups}
              onChange={(e) => setIncludeSubgroups(e.target.checked)}
              className="accent-primary"
            />
            Include subgroups
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeSettled}
              onChange={(e) => setIncludeSettled(e.target.checked)}
              className="accent-primary"
            />
            Include settled
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1.5">
            <input
              type="checkbox"
              checked={includeNote}
              onChange={(e) => setIncludeNote(e.target.checked)}
              className="accent-primary"
            />
            Include scratchpad note
          </label>
        </div>

        {/* Thread checklist */}
        <div className="flex-1 space-y-1 overflow-y-auto px-4 py-2.5">
          {groupThreads.length === 0 ? (
            <p className="py-6 text-center text-xs text-muted-foreground">
              No non-archived threads in this group yet.
            </p>
          ) : (
            groupThreads.map((t) => {
              const checked = checkedKeys.has(t.key);
              return (
                <label
                  key={t.key}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors",
                    checked
                      ? "border-border bg-secondary/60 text-foreground"
                      : "border-transparent bg-transparent text-muted-foreground hover:bg-secondary/30",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleKey(t.key)}
                      className="accent-primary"
                    />
                    <span className="truncate font-medium">{t.title}</span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1.5 text-[10.5px] text-muted-foreground">
                    <span className="inline-flex items-center gap-0.5">
                      <MonitorIcon className="size-2.5 opacity-70" />
                      {t.environmentLabel}
                    </span>
                    <span className="rounded bg-muted px-1 py-0.5 text-[9.5px]">{t.status}</span>
                  </span>
                </label>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border bg-secondary/30 px-4 py-2.5">
          <button
            type="button"
            disabled={!selectedGroup}
            onClick={() => void copyGroupRef()}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1.5 text-[11.5px] font-medium text-foreground hover:bg-accent disabled:opacity-50"
            title="Copy group ID, notes, and thread references as Markdown"
          >
            {copied ? (
              <>
                <CheckIcon className="size-3.5 text-emerald-500" />
                Copied ref
              </>
            ) : (
              <>
                <CopyIcon className="size-3.5" />
                Copy Group Ref
              </>
            )}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!selectedGroup}
              onClick={() => {
                if (!selectedGroup) return;
                closePicker();
                openSwarmLaunchModal({
                  groupId: selectedGroup.id,
                  contextRefs: selectedThreads.map((t) => ({
                    environmentId: t.environmentId,
                    threadId: t.id,
                    title: t.title,
                  })),
                  groupNote: includeNote ? (groupNotes[selectedGroup.id] ?? null) : null,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-[11.5px] font-medium text-sky-400 hover:bg-sky-500/25 disabled:opacity-50"
              title="Launch an Agent Swarm with this group and selected threads pre-attached"
            >
              <WorkflowIcon className="size-3.5" />
              Swarm ({selectedThreads.length} ctx)
            </button>
            <button
              type="button"
              disabled={!selectedGroup}
              onClick={() => {
                if (!selectedGroup) return;
                closePicker();
                openCouncilLaunchModal({
                  groupId: selectedGroup.id,
                  contextRefs: selectedThreads.map((t) => ({
                    environmentId: t.environmentId,
                    threadId: t.id,
                    title: t.title,
                  })),
                  groupNote: includeNote ? (groupNotes[selectedGroup.id] ?? null) : null,
                });
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-violet-500/40 bg-violet-500/15 px-2.5 py-1.5 text-[11.5px] font-medium text-violet-400 hover:bg-violet-500/25 disabled:opacity-50"
              title="Convene an Advisory Council with this group and selected threads pre-attached"
            >
              <UsersIcon className="size-3.5" />
              Council ({selectedThreads.length} ctx)
            </button>
            {hasLiveComposer ? (
              <button
                type="button"
                disabled={selectedThreads.length === 0}
                onClick={attachToComposer}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                Attach {selectedThreads.length}{" "}
                {selectedThreads.length === 1 ? "thread" : "threads"} to composer
              </button>
            ) : (
              <button
                type="button"
                disabled={!selectedGroup}
                onClick={startNewThreadWithGroupContext}
                className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
              >
                <PlusIcon className="size-3.5" />
                New thread in {selectedGroup?.name ?? "Group"} ({selectedThreads.length} ctx)
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
