import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ArrowDownIcon,
  ArrowLeftIcon,
  ArrowUpDownIcon,
  ArrowUpRightIcon,
  BookmarkIcon,
  BotIcon,
  BrainIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronsDownUpIcon,
  ChevronsUpDownIcon,
  ClockIcon,
  Code2Icon,
  CopyIcon,
  EyeIcon,
  EyeOffIcon,
  FolderGit2Icon,
  GitBranchIcon,
  KeyRoundIcon,
  LayersIcon,
  Loader2Icon,
  MessageSquareIcon,
  MonitorIcon,
  PaperclipIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  Settings2Icon,
  ShieldAlertIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagIcon,
  TerminalIcon,
  Trash2Icon,
  UserIcon,
  WrenchIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import ChatMarkdown from "../components/ChatMarkdown";
import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import {
  AMP_DEFAULT_BASE_URL,
  AmpApiError,
  ampThreadWebUrl,
  buildAmpThreadTree,
  buildAmpToT3AcpLinkMap,
  clearAmpLocalToken,
  compareAmpThreads,
  createAmpThread,
  DEFAULT_AMP_FILTERS,
  dedupeAmpThreads,
  exportAmpThreadAsMarkdown,
  extractAmpThreadId,
  extractSubThreadIds,
  fetchAmpActor,
  fetchAmpThreadMetadata,
  fetchAmpThreadUsage,
  formatAmpRelativeTime,
  formatAmpRepoLabel,
  getAmpCapabilities,
  listAmpUserThreads,
  listAmpWorkspaceThreads,
  loadAmpLocalConfig,
  loadAmpSavedLenses,
  normalizeAmpBaseUrl,
  normalizeAmpMessages,
  postAmpThreadMessage,
  resolveAmpThreadActivityMs,
  resolveAmpThreadDisplayTimestamp,
  saveAmpLocalConfig,
  saveAmpSavedLenses,
  streamAmpThreadMessages,
  uploadAmpAttachment,
  type AmpActorIdentity,
  type AmpAgentStateKind,
  type AmpAttachmentRef,
  type AmpLocalConfig,
  type AmpRawMessage,
  type AmpReasoningEffort,
  type AmpSavedLens,
  type AmpSortMode,
  type AmpSpeed,
  type AmpThread,
  type AmpThreadFilters,
  type AmpThreadTreeNode,
  type AmpThreadUsageResponse,
  type AmpThreadVisibility,
  type AmpToT3AcpLink,
  type NormalizedAmpBlock,
  type NormalizedAmpMessage,
} from "./ampApi";
import { matchesTimeWindow } from "./filterUtils";
import { MultiSelectDropdown, type MultiSelectOption } from "./MultiSelectDropdown";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

type ThreadGroupMode = "tree" | "recent" | "repo";

const CLOUD_ORB_HOST_ID = "__cloud_orb__";
const INITIAL_VISIBLE_TURNS = 100;
const LOAD_EARLIER_STEP = 150;

interface AmpThreadCacheEntry {
  meta: AmpThread | null;
  messages: AmpRawMessage[];
  nextCursor: string | undefined;
  lastPageStartCursor: string | undefined;
  complete: boolean;
  fetchedAtMs: number;
}

const AMP_SORT_LABELS: Record<AmpSortMode, string> = {
  recent: "Most recent",
  user_msg: "Last user msg",
  updated: "Updated",
  created: "Created",
  messages: "Most msgs",
  title: "Title A–Z",
};

function countActiveAmpFilters(f: AmpThreadFilters): number {
  let n = 0;
  if (f.statuses.length > 0) n += 1;
  if (f.repos.length > 0) n += 1;
  if (f.hosts.length > 0) n += 1;
  if (f.labels.length > 0) n += 1;
  if (f.t3GroupIds.length > 0) n += 1;
  if (f.acpScope !== "all") n += 1;
  if (f.timeWindow !== "all") n += 1;
  if (f.pinnedOnly) n += 1;
  if (f.unreadOnly) n += 1;
  return n;
}

function stateBadgeStyle(state: AmpAgentStateKind | undefined): {
  label: string;
  dot: string;
  pill: string;
  pulse?: boolean;
} {
  switch (state) {
    case "working":
      return {
        label: "Working",
        dot: "bg-emerald-400",
        pill: "border-emerald-500/35 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
        pulse: true,
      };
    case "awaiting_approval":
      return {
        label: "Awaiting approval",
        dot: "bg-amber-400",
        pill: "border-amber-500/40 bg-amber-500/15 text-amber-700 dark:text-amber-300",
        pulse: true,
      };
    case "error":
      return {
        label: "Error",
        dot: "bg-rose-500",
        pill: "border-rose-500/35 bg-rose-500/12 text-rose-600 dark:text-rose-400",
      };
    case "idle":
    default:
      return {
        label: "Idle",
        dot: "bg-muted-foreground/45",
        pill: "border-border/70 bg-muted/40 text-muted-foreground",
      };
  }
}

function formatJsonSafe(val: unknown): string {
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return String(val);
  }
}

// ---------------------------------------------------------------------------
// Block Renderers
// ---------------------------------------------------------------------------

const ToolCallCard = memo(function ToolCallCard({
  block,
}: {
  block: Extract<NormalizedAmpBlock, { kind: "tool_use" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const result = block.pairedResult;
  const isError = Boolean(result?.isError);
  const statusLabel = result
    ? isError
      ? result.status || "error"
      : result.status || "ok"
    : "called";

  const isShell = /^(bash|shell|exec|terminal|run_command)/i.test(block.name);

  return (
    <div
      className={cn(
        "my-1.5 overflow-hidden rounded-lg border text-xs transition-colors",
        isError
          ? "border-rose-500/35 bg-rose-500/[0.05]"
          : "border-border/70 bg-muted/25",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-accent/40"
      >
        {expanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        {isShell ? (
          <TerminalIcon className="size-3.5 shrink-0 text-amber-500 dark:text-amber-400" />
        ) : (
          <WrenchIcon className="size-3.5 shrink-0 text-sky-500 dark:text-sky-400" />
        )}
        <span className="shrink-0 font-mono text-[11.5px] font-semibold text-foreground">
          {block.name}
        </span>
        {block.summary ? (
          <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
            {block.summary}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <span
          className={cn(
            "shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[9.5px] font-medium",
            isError
              ? "border-rose-500/40 bg-rose-500/15 text-rose-600 dark:text-rose-300"
              : result
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border/60 bg-background/60 text-muted-foreground",
          )}
        >
          {statusLabel}
        </span>
      </button>

      {expanded ? (
        <div className="space-y-2 border-t border-border/60 bg-background/60 p-2.5 font-mono text-[11px]">
          {block.input !== undefined ? (
            <div>
              <div className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Input
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md border border-border/50 bg-muted/40 p-2 text-foreground/90">
                {typeof block.input === "string" ? block.input : formatJsonSafe(block.input)}
              </pre>
            </div>
          ) : null}
          {result ? (
            <div>
              <div
                className={cn(
                  "mb-1 text-[10px] font-semibold uppercase tracking-wider",
                  isError ? "text-rose-500" : "text-muted-foreground",
                )}
              >
                Output {result.status ? `(${result.status})` : ""}
              </div>
              <pre
                className={cn(
                  "max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border p-2",
                  isError
                    ? "border-rose-500/35 bg-rose-500/[0.06] text-rose-700 dark:text-rose-200"
                    : "border-border/50 bg-muted/40 text-foreground/90",
                )}
              >
                {result.output || "(empty output)"}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
});

const ThinkingCard = memo(function ThinkingCard({
  block,
}: {
  block: Extract<NormalizedAmpBlock, { kind: "thinking" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  const preview = block.text.replace(/\s+/g, " ").trim().slice(0, 110);
  const charCount = block.text.length;

  return (
    <div className="my-1.5 overflow-hidden rounded-lg border border-violet-500/25 bg-violet-500/[0.04] text-xs">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-violet-500/[0.08]"
      >
        {expanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0 text-violet-500" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0 text-violet-500" />
        )}
        <BrainIcon className="size-3.5 shrink-0 text-violet-500 dark:text-violet-400" />
        <span className="shrink-0 font-medium text-violet-700 dark:text-violet-300">
          {block.redacted ? "Redacted thinking" : "Thinking"}
        </span>
        {!expanded && preview ? (
          <span className="min-w-0 flex-1 truncate text-[11px] text-muted-foreground">
            {preview}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
          {charCount > 0 ? `${charCount.toLocaleString()} chars` : ""}
        </span>
      </button>
      {expanded ? (
        <div className="max-h-80 overflow-auto whitespace-pre-wrap break-words border-t border-violet-500/20 bg-background/50 p-2.5 text-[11.5px] leading-relaxed text-muted-foreground">
          {block.text || "(empty)"}
        </div>
      ) : null}
    </div>
  );
});

const UnpairedToolResultCard = memo(function UnpairedToolResultCard({
  block,
}: {
  block: Extract<NormalizedAmpBlock, { kind: "tool_result" }>;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div
      className={cn(
        "my-1.5 overflow-hidden rounded-lg border text-xs",
        block.isError
          ? "border-rose-500/35 bg-rose-500/[0.05]"
          : "border-border/70 bg-muted/25",
      )}
    >
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left hover:bg-accent/40"
      >
        {expanded ? (
          <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
        ) : (
          <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground" />
        )}
        <Code2Icon className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="font-mono text-[11px] font-medium text-foreground">
          Tool result{block.toolUseId ? ` (${block.toolUseId.slice(0, 12)})` : ""}
        </span>
        <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted-foreground">
          {block.output.replace(/\s+/g, " ").slice(0, 100)}
        </span>
      </button>
      {expanded ? (
        <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words border-t border-border/60 bg-background/60 p-2.5 font-mono text-[11px]">
          {block.output || "(empty)"}
        </pre>
      ) : null}
    </div>
  );
});

const MessageBubble = memo(function MessageBubble({
  message,
  showThinking,
  showTools,
}: {
  message: NormalizedAmpMessage;
  showThinking: boolean;
  showTools: boolean;
}) {
  const [showRaw, setShowRaw] = useState(false);

  const visibleBlocks = useMemo(() => {
    return message.blocks.filter((b) => {
      if (b.kind === "thinking" && !showThinking) return false;
      if ((b.kind === "tool_use" || b.kind === "tool_result") && !showTools) return false;
      return true;
    });
  }, [message.blocks, showThinking, showTools]);

  if (visibleBlocks.length === 0 && !showRaw) {
    return null;
  }

  const isUser = message.role === "user";
  const isAssistant = message.role === "assistant";

  return (
    <div
      className={cn(
        "group rounded-xl border px-3.5 py-3 transition-colors",
        isUser
          ? message.isHumanUser
            ? "border-amber-500/30 bg-amber-500/[0.06]"
            : "border-border/70 bg-muted/35"
          : isAssistant
            ? "border-border/75 bg-card/85"
            : "border-border/60 bg-muted/20",
      )}
    >
      <div className="mb-1.5 flex items-center gap-2 text-[11px]">
        <span
          className={cn(
            "inline-flex items-center gap-1.5 font-semibold",
            isUser
              ? message.isHumanUser
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
              : isAssistant
                ? "text-foreground"
                : "text-muted-foreground",
          )}
        >
          {isUser ? (
            <UserIcon className="size-3.5" />
          ) : isAssistant ? (
            <BotIcon className="size-3.5 text-orange-500 dark:text-orange-400" />
          ) : (
            <Code2Icon className="size-3.5" />
          )}
          {isUser
            ? message.isHumanUser
              ? "You"
              : "Automated / Relayed"
            : isAssistant
              ? "Amp"
              : message.role}
        </span>

        {message.model ? (
          <span className="rounded-md border border-border/60 bg-muted/50 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            {message.model}
          </span>
        ) : null}

        {message.createdAt ? (
          <span
            className="text-[10.5px] text-muted-foreground"
            title={new Date(message.createdAt).toLocaleString()}
          >
            {formatAmpRelativeTime(message.createdAt)}
          </span>
        ) : null}

        <span className="flex-1" />

        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className={cn(
            "rounded px-1.5 py-0.5 font-mono text-[10px] transition-opacity",
            showRaw
              ? "bg-foreground/12 text-foreground opacity-100"
              : "text-muted-foreground opacity-0 hover:bg-accent hover:text-foreground group-hover:opacity-100",
          )}
          title="Toggle raw message JSON"
        >
          JSON
        </button>
      </div>

      {showRaw ? (
        <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border/60 bg-muted/40 p-2.5 font-mono text-[11px] text-foreground/90">
          {formatJsonSafe(message.raw)}
        </pre>
      ) : (
        <div className="space-y-2 text-[13px] leading-relaxed">
          {visibleBlocks.map((block, idx) => {
            if (block.kind === "text") {
              return (
                <div key={idx} className="min-w-0 break-words">
                  <ChatMarkdown text={block.text} cwd={undefined} />
                </div>
              );
            }
            if (block.kind === "thinking") {
              return <ThinkingCard key={idx} block={block} />;
            }
            if (block.kind === "tool_use") {
              return <ToolCallCard key={idx} block={block} />;
            }
            if (block.kind === "tool_result") {
              return <UnpairedToolResultCard key={idx} block={block} />;
            }
            if (block.kind === "image") {
              const src =
                block.url ??
                (block.data && block.mediaType
                  ? `data:${block.mediaType};base64,${block.data}`
                  : undefined);
              return (
                <div
                  key={idx}
                  className="inline-flex flex-col gap-1 rounded-lg border border-border/70 bg-muted/30 p-2"
                >
                  {src ? (
                    <img
                      src={src}
                      alt={block.filename ?? "Amp attachment"}
                      className="max-h-64 max-w-full rounded object-contain"
                    />
                  ) : null}
                  {block.filename || block.url ? (
                    <a
                      href={block.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
                    >
                      <PaperclipIcon className="size-3" />
                      {block.filename ?? block.url}
                    </a>
                  ) : null}
                </div>
              );
            }
            return (
              <details
                key={idx}
                className="rounded-lg border border-border/60 bg-muted/25 px-2.5 py-1.5 text-[11px]"
              >
                <summary className="cursor-pointer font-mono text-muted-foreground">
                  Block: {block.blockType}
                </summary>
                <pre className="mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-words font-mono text-[10.5px]">
                  {formatJsonSafe(block.raw)}
                </pre>
              </details>
            );
          })}
        </div>
      )}
    </div>
  );
});

// ---------------------------------------------------------------------------
// Thread List Row
// ---------------------------------------------------------------------------

function ThreadListRow({
  thread,
  selected,
  sortBy,
  depth = 0,
  childCount = 0,
  totalSubCount = 0,
  isSubThread = false,
  expanded = false,
  loadingChildren = false,
  acpLink,
  onToggleExpand,
  onSelect,
}: {
  thread: AmpThread;
  selected: boolean;
  sortBy: AmpSortMode;
  depth?: number | undefined;
  childCount?: number | undefined;
  totalSubCount?: number | undefined;
  isSubThread?: boolean | undefined;
  expanded?: boolean | undefined;
  loadingChildren?: boolean | undefined;
  acpLink?: AmpToT3AcpLink | undefined;
  onToggleExpand?: (() => void) | undefined;
  onSelect: (threadId: string) => void;
}) {
  const badge = stateBadgeStyle(thread.agentState?.state);
  const primaryRepo = thread.repositories?.[0] ? formatAmpRepoLabel(thread.repositories[0]) : null;
  const subCount = Math.max(childCount, totalSubCount);
  const canExpand = subCount > 0 && Boolean(onToggleExpand);
  const displayTs = resolveAmpThreadDisplayTimestamp(thread, sortBy);

  return (
    <div
      style={{ paddingLeft: depth > 0 ? `${Math.min(depth, 3) * 16 + 8}px` : undefined }}
      className={cn(
        "px-1.5 py-0.5",
        depth > 0 && "relative before:pointer-events-none before:absolute before:top-0 before:bottom-0 before:left-3.5 before:w-px before:bg-border/70",
      )}
    >
      <div
        role="button"
        tabIndex={0}
        onClick={() => onSelect(thread.id)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onSelect(thread.id);
          }
        }}
        className={cn(
          "group flex w-full cursor-pointer flex-col gap-1 rounded-lg border px-2 py-2 text-left transition-colors",
          selected
            ? "border-orange-500/45 bg-orange-500/[0.11] text-foreground shadow-xs"
            : "border-transparent hover:border-border/70 hover:bg-accent/60 text-foreground/90",
        )}
      >
        <div className="flex items-start gap-1.5">
          {canExpand ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleExpand?.();
              }}
              className="mt-0.5 -ml-0.5 flex size-4 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground"
              title={expanded ? "Collapse child threads" : `Expand ${subCount} child thread${subCount === 1 ? "" : "s"}`}
            >
              {loadingChildren ? (
                <Loader2Icon className="size-3 animate-spin" />
              ) : expanded ? (
                <ChevronDownIcon className="size-3.5" />
              ) : (
                <ChevronRightIcon className="size-3.5" />
              )}
            </button>
          ) : (
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
              <span
                className={cn(
                  "size-2 rounded-full",
                  badge.dot,
                  badge.pulse && "animate-pulse",
                )}
                title={`Agent: ${badge.label}`}
              />
            </span>
          )}

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              {canExpand ? (
                <span
                  className={cn(
                    "size-1.5 shrink-0 rounded-full",
                    badge.dot,
                    badge.pulse && "animate-pulse",
                  )}
                  title={`Agent: ${badge.label}`}
                />
              ) : null}
              <span className="min-w-0 flex-1 truncate text-[12.5px] font-medium leading-snug">
                {thread.title?.trim() || thread.id}
              </span>
              {thread.pinned ? (
                <PinIcon className="size-3 shrink-0 text-amber-500" />
              ) : null}
              {thread.unread ? (
                <span
                  className="size-1.5 shrink-0 rounded-full bg-orange-500"
                  title="Unread"
                />
              ) : null}
              <span
                className="shrink-0 font-mono text-[10px] text-muted-foreground"
                title={displayTs ? new Date(displayTs).toLocaleString() : undefined}
              >
                {formatAmpRelativeTime(displayTs)}
              </span>
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-1 text-[10.5px] text-muted-foreground">
              {isSubThread && depth === 0 ? (
                <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/12 px-1 py-0.5 font-mono text-[9.5px] text-violet-600 dark:text-violet-300">
                  Sub
                </span>
              ) : null}
              {acpLink ? (
                <span
                  className="inline-flex max-w-[140px] items-center gap-1 truncate rounded-full border border-sky-500/35 bg-sky-500/10 px-1.5 py-0.2 font-medium text-[9.5px] text-sky-700 dark:text-sky-300"
                  title={`Linked to T3 ACP thread in ${acpLink.groupName ? `${acpLink.groupName} · ` : ""}${acpLink.projectName}`}
                >
                  <LayersIcon className="size-2.5 shrink-0" />
                  <span className="truncate">
                    T3 · {acpLink.groupName ?? acpLink.projectName}
                  </span>
                </span>
              ) : null}
              {primaryRepo ? (
                <span className="inline-flex max-w-[155px] items-center gap-1 truncate rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[10px]">
                  <FolderGit2Icon className="size-2.5 shrink-0" />
                  <span className="truncate">{primaryRepo}</span>
                </span>
              ) : null}
              {thread.hostname ? (
                <span className="inline-flex items-center gap-0.5 truncate font-mono text-[10px] opacity-80">
                  <MonitorIcon className="size-2.5 shrink-0" />
                  {thread.hostname}
                </span>
              ) : null}
              {typeof thread.stats?.messageCount === "number" ? (
                <span className="inline-flex items-center gap-0.5 font-mono text-[10px]">
                  <MessageSquareIcon className="size-2.5" />
                  {thread.stats.messageCount}
                </span>
              ) : null}
              {subCount > 0 ? (
                <button
                  type="button"
                  onClick={(e) => {
                    if (!canExpand) return;
                    e.stopPropagation();
                    onToggleExpand?.();
                  }}
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 font-mono text-[9.5px] transition-colors",
                    expanded
                      ? "bg-violet-500/25 text-violet-700 dark:text-violet-200"
                      : "bg-violet-500/15 text-violet-600 hover:bg-violet-500/25 dark:text-violet-300",
                  )}
                  title={expanded ? "Collapse child threads" : `Show ${subCount} child thread${subCount === 1 ? "" : "s"}`}
                >
                  <GitBranchIcon className="size-2.5" />
                  {subCount}
                </button>
              ) : null}
            </div>

            {thread.labels && thread.labels.length > 0 ? (
              <div className="mt-1 flex flex-wrap gap-1">
                {thread.labels.slice(0, 4).map((lbl) => (
                  <span
                    key={lbl}
                    className="rounded-full border border-border/60 bg-background/70 px-1.5 py-0.2 text-[9.5px] text-muted-foreground"
                  >
                    #{lbl}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Connection / Settings Modal
// ---------------------------------------------------------------------------

function AmpSettingsPanel({
  config,
  actor,
  isModal,
  onSave,
  onClear,
  onClose,
}: {
  config: AmpLocalConfig;
  actor: AmpActorIdentity | null;
  isModal: boolean;
  onSave: (next: AmpLocalConfig, verifiedActor: AmpActorIdentity) => void;
  onClear: () => void;
  onClose?: (() => void) | undefined;
}) {
  const [token, setToken] = useState(config.token);
  const [baseUrl, setBaseUrl] = useState(config.baseUrl);
  const [autoPoll, setAutoPoll] = useState(config.autoPoll);
  const [pollWorkingSec, setPollWorkingSec] = useState(config.pollWorkingSec);
  const [pollIdleSec, setPollIdleSec] = useState(config.pollIdleSec);
  const [showToken, setShowToken] = useState(false);
  const [testing, setTesting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [verified, setVerified] = useState<AmpActorIdentity | null>(actor);

  const handleTestAndSave = async () => {
    const trimmed = token.trim();
    if (!trimmed) {
      setError("Paste a Personal Access Token (or M2M access token) from Amp.");
      return;
    }
    setTesting(true);
    setError(null);
    const candidate: AmpLocalConfig = {
      token: trimmed,
      baseUrl: normalizeAmpBaseUrl(baseUrl),
      autoPoll,
      pollWorkingSec,
      pollIdleSec,
    };
    try {
      const identity = await fetchAmpActor(candidate);
      setVerified(identity);
      const saved = saveAmpLocalConfig(candidate);
      onSave(saved, identity);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  const caps = getAmpCapabilities(verified);

  return (
    <div
      className={cn(
        "w-full max-w-lg rounded-2xl border border-border/80 bg-card p-5 shadow-xl",
        !isModal && "mx-auto my-auto",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="flex size-9 items-center justify-center rounded-xl border border-orange-500/35 bg-orange-500/15 text-orange-500">
            <ZapIcon className="size-4.5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-foreground">
              Connect Amp External API (v2)
            </h2>
            <p className="text-xs text-muted-foreground">
              View, follow, create, and steer Amp threads directly inside T3 Code.
            </p>
          </div>
        </div>
        {isModal && onClose ? (
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close settings"
          >
            <XIcon className="size-4" />
          </button>
        ) : null}
      </div>

      <div className="mt-4 space-y-3 text-xs">
        <div className="rounded-lg border border-border/70 bg-muted/35 p-3 text-[11.5px] leading-relaxed text-muted-foreground">
          Create a Personal Access Token in{" "}
          <a
            href={`${normalizeAmpBaseUrl(baseUrl)}/settings/access-tokens`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-0.5 font-medium text-orange-600 hover:underline dark:text-orange-400"
          >
            Amp Settings → Access Tokens
            <ArrowUpRightIcon className="size-3" />
          </a>{" "}
          with scopes:
          <div className="mt-1.5 flex flex-wrap gap-1">
            {[
              "amp.api:threads.meta:read",
              "amp.api:threads.contents:read",
              "amp.api:threads:write",
            ].map((sc) => (
              <code
                key={sc}
                className="rounded border border-border/70 bg-background/80 px-1.5 py-0.5 font-mono text-[10px] text-foreground"
              >
                {sc}
              </code>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-1 block font-medium text-foreground">
            Personal Access Token
          </label>
          <div className="relative flex items-center">
            <KeyRoundIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
            <input
              type={showToken ? "text" : "password"}
              value={token}
              onChange={(e) => setToken(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void handleTestAndSave();
                }
              }}
              placeholder="amp_pat_... or Bearer token"
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-lg border border-border/80 bg-background py-2 pr-9 pl-8 font-mono text-xs text-foreground placeholder:text-muted-foreground/60 focus:border-orange-500/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setShowToken((v) => !v)}
              className="absolute right-2 rounded p-1 text-muted-foreground hover:text-foreground"
              title={showToken ? "Hide token" : "Show token"}
            >
              {showToken ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
            </button>
          </div>
          <p className="mt-1 text-[10.5px] text-muted-foreground">
            Stored only in this device&apos;s browser storage — never written to `:3774` workspace sync.
          </p>
        </div>

        <div>
          <label className="mb-1 block font-medium text-foreground">
            Amp Base URL <span className="font-normal text-muted-foreground">(custom domain optional)</span>
          </label>
          <input
            type="text"
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            placeholder={AMP_DEFAULT_BASE_URL}
            className="w-full rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-mono text-xs text-foreground focus:border-orange-500/60 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-lg border border-border/60 bg-muted/20 p-2.5">
          <label className="flex items-center gap-2 text-[11.5px] font-medium text-foreground">
            <input
              type="checkbox"
              checked={autoPoll}
              onChange={(e) => setAutoPoll(e.target.checked)}
              className="size-3.5 rounded accent-orange-500"
            />
            Auto-poll
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-muted-foreground">
            Working (sec)
            <input
              type="number"
              min={2}
              max={60}
              value={pollWorkingSec}
              onChange={(e) => setPollWorkingSec(Number(e.target.value) || 4)}
              className="rounded border border-border/70 bg-background px-2 py-1 font-mono text-xs text-foreground"
            />
          </label>
          <label className="flex flex-col gap-0.5 text-[10.5px] text-muted-foreground">
            Idle list (sec)
            <input
              type="number"
              min={5}
              max={300}
              value={pollIdleSec}
              onChange={(e) => setPollIdleSec(Number(e.target.value) || 30)}
              className="rounded border border-border/70 bg-background px-2 py-1 font-mono text-xs text-foreground"
            />
          </label>
        </div>

        {verified ? (
          <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/[0.07] p-2.5 text-[11px]">
            <div className="flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
              <CheckCircle2Icon className="size-3.5" />
              Verified {verified.type.toUpperCase()} actor · <code className="font-mono">{verified.id}</code>
            </div>
            <div className="mt-1.5 flex flex-wrap gap-1.5 text-[10.5px]">
              <span className={caps.canReadMeta ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                {caps.canReadMeta ? "✓" : "✕"} List/Metadata
              </span>
              <span className={caps.canReadContents ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                {caps.canReadContents ? "✓" : "✕"} Read Messages
              </span>
              <span className={caps.canWriteThreads ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}>
                {caps.canWriteThreads ? "✓" : "○"} Create &amp; Reply
              </span>
            </div>
          </div>
        ) : null}

        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-[11.5px] text-rose-600 dark:text-rose-300">
            <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
            <span className="break-words">{error}</span>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-1">
          {config.token ? (
            <button
              type="button"
              onClick={() => {
                clearAmpLocalToken();
                setToken("");
                setVerified(null);
                onClear();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/35 px-3 py-1.5 text-xs font-medium text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
            >
              <Trash2Icon className="size-3.5" />
              Disconnect
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            {isModal && onClose ? (
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-border/80 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Cancel
              </button>
            ) : null}
            <button
              type="button"
              disabled={testing}
              onClick={() => void handleTestAndSave()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-orange-600 disabled:opacity-60"
            >
              {testing ? <Loader2Icon className="size-3.5 animate-spin" /> : <ZapIcon className="size-3.5" />}
              {testing ? "Verifying…" : "Test & Connect"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// New Orb Thread Modal
// ---------------------------------------------------------------------------

function NewAmpThreadModal({
  config,
  onCreated,
  onClose,
}: {
  config: AmpLocalConfig;
  onCreated: (threadId: string) => void;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");
  const [title, setTitle] = useState("");
  const [project, setProject] = useState("");
  const [model, setModel] = useState("");
  const [agentMode, setAgentMode] = useState("");
  const [reasoningEffort, setReasoningEffort] = useState<AmpReasoningEffort | "">("");
  const [speed, setSpeed] = useState<AmpSpeed | "">("");
  const [visibility, setVisibility] = useState<AmpThreadVisibility | "">("");
  const [labelsRaw, setLabelsRaw] = useState("");
  const [spaceID, setSpaceID] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [attachments, setAttachments] = useState<AmpAttachmentRef[]>([]);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    setError(null);
    try {
      const uploaded: AmpAttachmentRef[] = [];
      for (const file of Array.from(files)) {
        const ref = await uploadAmpAttachment(config, file);
        uploaded.push(ref);
      }
      setAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    const trimmed = message.trim();
    if (!trimmed) {
      setError("Enter a prompt message to start the Amp orb thread.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const labels = labelsRaw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await createAmpThread(config, {
        message: trimmed,
        title: title.trim() || undefined,
        project: project.trim() || undefined,
        model: model.trim() || undefined,
        agentMode: agentMode.trim() || undefined,
        reasoningEffort: reasoningEffort || undefined,
        speed: speed || undefined,
        visibility: visibility || undefined,
        labels: labels.length > 0 ? labels : undefined,
        spaceID: spaceID.trim() || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
      });
      onCreated(res.thread.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-2xl border border-border/80 bg-card p-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SparklesIcon className="size-4 text-orange-500" />
            <h3 className="text-sm font-semibold text-foreground">New Amp Orb Thread</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Project (optional — omit for projectless orb)
              </label>
              <input
                type="text"
                value={project}
                onChange={(e) => setProject(e.target.value)}
                placeholder="@workspace/project or UUID"
                className="w-full rounded-lg border border-border/80 bg-background px-2.5 py-1.5 font-mono text-xs focus:border-orange-500/60 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
                Title (optional)
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Fix CI failure on main"
                className="w-full rounded-lg border border-border/80 bg-background px-2.5 py-1.5 text-xs focus:border-orange-500/60 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-muted-foreground">
              First message
            </label>
            <textarea
              rows={5}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                  e.preventDefault();
                  void handleSubmit();
                }
              }}
              placeholder="Describe what you want Amp to investigate or build…"
              autoFocus
              className="w-full resize-y rounded-lg border border-border/80 bg-background p-2.5 text-xs leading-relaxed text-foreground focus:border-orange-500/60 focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border/70 bg-muted/40 px-2 py-1 text-[11px] text-foreground hover:bg-accent">
                {uploading ? (
                  <Loader2Icon className="size-3 animate-spin" />
                ) : (
                  <PaperclipIcon className="size-3" />
                )}
                Attach file
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
              </label>

              <button
                type="button"
                onClick={() => setShowAdvanced((v) => !v)}
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                {showAdvanced ? (
                  <ChevronDownIcon className="size-3" />
                ) : (
                  <ChevronRightIcon className="size-3" />
                )}
                Model / Mode / Options
              </button>
            </div>
            <span className="text-[10.5px] text-muted-foreground">Ctrl/⌘+Enter to launch</span>
          </div>

          {attachments.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {attachments.map((att, i) => (
                <span
                  key={`${att.url}-${i}`}
                  className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-[10.5px]"
                >
                  <PaperclipIcon className="size-2.5" />
                  {att.filename ?? "attachment"}
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((_, idx) => idx !== i))}
                    className="ml-0.5 text-muted-foreground hover:text-foreground"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          ) : null}

          {showAdvanced ? (
            <div className="grid grid-cols-2 gap-2 rounded-xl border border-border/60 bg-muted/20 p-3 sm:grid-cols-3">
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Model</label>
                <input
                  type="text"
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="provider/model"
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Agent Mode</label>
                <input
                  type="text"
                  value={agentMode}
                  onChange={(e) => setAgentMode(e.target.value)}
                  placeholder="smart / rush / deep"
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 font-mono text-[11px]"
                />
              </div>
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Effort</label>
                <select
                  value={reasoningEffort}
                  onChange={(e) => setReasoningEffort(e.target.value as AmpReasoningEffort | "")}
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <option value="">Default</option>
                  <option value="none">none</option>
                  <option value="minimal">minimal</option>
                  <option value="low">low</option>
                  <option value="medium">medium</option>
                  <option value="high">high</option>
                  <option value="xhigh">xhigh</option>
                  <option value="max">max</option>
                </select>
              </div>
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Speed</label>
                <select
                  value={speed}
                  onChange={(e) => setSpeed(e.target.value as AmpSpeed | "")}
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <option value="">Default</option>
                  <option value="standard">standard</option>
                  <option value="fast">fast</option>
                  <option value="plaid">plaid</option>
                </select>
              </div>
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Visibility</label>
                <select
                  value={visibility}
                  onChange={(e) => setVisibility(e.target.value as AmpThreadVisibility | "")}
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <option value="">Default</option>
                  <option value="private">private</option>
                  <option value="group_shared">group_shared</option>
                  <option value="workspace_shared">workspace_shared</option>
                  <option value="public_unlisted">public_unlisted</option>
                </select>
              </div>
              <div>
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">Space ID</label>
                <input
                  type="text"
                  value={spaceID}
                  onChange={(e) => setSpaceID(e.target.value)}
                  placeholder="optional"
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 font-mono text-[11px]"
                />
              </div>
              <div className="col-span-2 sm:col-span-3">
                <label className="mb-0.5 block text-[10.5px] text-muted-foreground">
                  Labels (comma-separated)
                </label>
                <input
                  type="text"
                  value={labelsRaw}
                  onChange={(e) => setLabelsRaw(e.target.value)}
                  placeholder="ci-failure, triage"
                  className="w-full rounded border border-border/70 bg-background px-2 py-1 text-[11px]"
                />
              </div>
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2 text-[11.5px] text-rose-600 dark:text-rose-300">
              <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
              <span className="break-words">{error}</span>
            </div>
          ) : null}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-border/80 px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={submitting || uploading || !message.trim()}
              onClick={() => void handleSubmit()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-orange-600 disabled:opacity-50"
            >
              {submitting ? (
                <Loader2Icon className="size-3.5 animate-spin" />
              ) : (
                <SendIcon className="size-3.5" />
              )}
              Start Thread
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Surface
// ---------------------------------------------------------------------------

export function CustomAmpView({
  initialThreadId = null,
}: {
  initialThreadId?: string | null | undefined;
}) {
  const router = useRouter();
  const { open: mainSidebarOpen } = useSidebar();
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const t3Groups = useCustomWorkspaceStore((s) => s.groups);
  const { allThreads: t3Threads, groupOfThread: t3GroupOfThread } = useCustomThreadsData();

  const [config, setConfig] = useState<AmpLocalConfig>(() => loadAmpLocalConfig());
  const [actor, setActor] = useState<AmpActorIdentity | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);

  const [threads, setThreads] = useState<AmpThread[]>([]);
  const [threadsNextCursor, setThreadsNextCursor] = useState<string | undefined>(undefined);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMoreThreads, setLoadingMoreThreads] = useState(false);
  const [threadsError, setThreadsError] = useState<string | null>(null);

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId);
  const [selectedThreadMeta, setSelectedThreadMeta] = useState<AmpThread | null>(null);
  const [rawMessages, setRawMessages] = useState<AmpRawMessage[]>([]);
  const [streamingMessages, setStreamingMessages] = useState(false);
  const [messagesNextCursor, setMessagesNextCursor] = useState<string | undefined>(undefined);
  const [visibleTurnLimit, setVisibleTurnLimit] = useState<number>(INITIAL_VISIBLE_TURNS);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [threadUsage, setThreadUsage] = useState<AmpThreadUsageResponse | null>(null);

  // Per-thread in-memory cache so re-opening threads is instant and polls fetch only the tail
  const threadCacheRef = useRef<Map<string, AmpThreadCacheEntry>>(new Map());
  const activeStreamAbortRef = useRef<AbortController | null>(null);

  // Filters, sorting, saved lenses & tree expansion (collapsed by default!)
  const [filters, setFilters] = useState<AmpThreadFilters>(() => ({ ...DEFAULT_AMP_FILTERS }));
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [savedLenses, setSavedLenses] = useState<AmpSavedLens[]>(() => loadAmpSavedLenses());
  const [savingLensName, setSavingLensName] = useState<string | null>(null);
  const [groupMode, setGroupMode] = useState<ThreadGroupMode>("tree");
  const [expandedParents, setExpandedParents] = useState<Record<string, boolean>>({});
  const [loadingChildrenByParent, setLoadingChildrenByParent] = useState<Record<string, boolean>>({});
  const [showThinking, setShowThinking] = useState(true);
  const [showTools, setShowTools] = useState(true);
  const [showRawThreadJson, setShowRawThreadJson] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [mobilePane, setMobilePane] = useState<"list" | "detail">(
    initialThreadId ? "detail" : "list",
  );

  useEffect(() => {
    if (initialThreadId) {
      setSelectedThreadId(initialThreadId);
      setMobilePane("detail");
    }
  }, [initialThreadId]);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Reply composer
  const [replyText, setReplyText] = useState("");
  const [replySteer, setReplySteer] = useState(false);
  const [replyAttachments, setReplyAttachments] = useState<AmpAttachmentRef[]>([]);
  const [uploadingReplyFile, setUploadingReplyFile] = useState(false);
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [justPostedUntilMs, setJustPostedUntilMs] = useState(0);

  // Scroll tracking
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const [isAtBottom, setIsAtBottom] = useState(true);

  const caps = useMemo(() => getAmpCapabilities(actor), [actor]);
  const normalizedMessages = useMemo(() => normalizeAmpMessages(rawMessages), [rawMessages]);

  // Pre-filter turns that have at least one visible block under current Thinking/Tools toggles
  const displayableMessages = useMemo(() => {
    if (showThinking && showTools) return normalizedMessages;
    return normalizedMessages.filter((msg) =>
      msg.blocks.some((b) => {
        if (b.kind === "thinking" && !showThinking) return false;
        if ((b.kind === "tool_use" || b.kind === "tool_result") && !showTools) return false;
        return true;
      }),
    );
  }, [normalizedMessages, showThinking, showTools]);

  // Tail-windowed slice keeps 4,000+ msg threads 60fps smooth while showing latest turns first
  const hiddenEarlierCount = Math.max(0, displayableMessages.length - visibleTurnLimit);
  const windowedMessages = useMemo(
    () =>
      hiddenEarlierCount > 0
        ? displayableMessages.slice(displayableMessages.length - visibleTurnLimit)
        : displayableMessages,
    [displayableMessages, hiddenEarlierCount, visibleTurnLimit],
  );

  const activeThread = useMemo(() => {
    if (!selectedThreadId) return null;
    const fromList = threads.find((t) => t.id === selectedThreadId);
    if (selectedThreadMeta && selectedThreadMeta.id === selectedThreadId) {
      return fromList ? { ...fromList, ...selectedThreadMeta } : selectedThreadMeta;
    }
    return fromList ?? null;
  }, [selectedThreadId, selectedThreadMeta, threads]);

  const copyWithFeedback = useCallback((key: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    });
  }, []);

  // Load actor + initial thread list when token/baseUrl changes
  const fetchThreadList = useCallback(
    async (
      activeConfig: AmpLocalConfig,
      activeActor: AmpActorIdentity | null,
      opts?: { cursor?: string; append?: boolean; silent?: boolean },
    ) => {
      if (!activeConfig.token) return;
      if (opts?.append) {
        setLoadingMoreThreads(true);
      } else if (!opts?.silent) {
        setLoadingThreads(true);
      }
      setThreadsError(null);
      try {
        const res =
          activeActor?.type === "m2m"
            ? await listAmpWorkspaceThreads(activeConfig, {
                limit: 50,
                cursor: opts?.cursor,
                orderBy: "updatedAt",
                sort: "desc",
              })
            : await listAmpUserThreads(activeConfig, {
                limit: 50,
                cursor: opts?.cursor,
              });
        setThreads((prev) =>
          opts?.append
            ? dedupeAmpThreads([...prev, ...(res.threads ?? [])])
            : dedupeAmpThreads(res.threads ?? []),
        );
        setThreadsNextCursor(res.nextCursor);
      } catch (err) {
        setThreadsError(err instanceof Error ? err.message : String(err));
      } finally {
        setLoadingThreads(false);
        setLoadingMoreThreads(false);
      }
    },
    [],
  );

  useEffect(() => {
    if (!config.token) {
      setActor(null);
      setThreads([]);
      setSelectedThreadMeta(null);
      setRawMessages([]);
      return;
    }
    const ctrl = new AbortController();
    let cancelled = false;
    setAuthError(null);
    void (async () => {
      try {
        const identity = await fetchAmpActor(config, ctrl.signal);
        if (cancelled) return;
        setActor(identity);
        await fetchThreadList(config, identity);
      } catch (err) {
        if (cancelled || ctrl.signal.aborted) return;
        setAuthError(err instanceof Error ? err.message : String(err));
      }
    })();
    return () => {
      cancelled = true;
      ctrl.abort();
    };
  }, [config.token, config.baseUrl, fetchThreadList]);

  // Select first root thread automatically on desktop once loaded
  useEffect(() => {
    if (!selectedThreadId && threads.length > 0 && window.innerWidth >= 768) {
      const firstRoot = threads.find((t) => !t.parentThreadID && !t.mainThreadID) ?? threads[0]!;
      setSelectedThreadId(firstRoot.id);
    }
  }, [selectedThreadId, threads]);

  // Load selected thread metadata & progressively stream messages (with instant cache + tail-only refresh)
  const loadThreadDetail = useCallback(
    async (
      threadId: string,
      opts?: {
        silent?: boolean;
        forceFull?: boolean;
        resumeCursor?: string | undefined;
        signal?: AbortSignal;
      },
    ) => {
      if (!config.token) return;
      const cache = threadCacheRef.current;
      const cached = opts?.forceFull ? undefined : cache.get(threadId);

      // Paint cached messages immediately (0ms!) on thread switch before refreshing tail
      if (cached && !opts?.silent && !opts?.resumeCursor) {
        if (cached.meta) setSelectedThreadMeta(cached.meta);
        setRawMessages(cached.messages);
        setMessagesNextCursor(cached.nextCursor);
        setDetailError(null);
      }

      if (!opts?.silent) {
        if (!cached || cached.messages.length === 0) {
          setLoadingDetail(true);
        }
        setStreamingMessages(true);
        setDetailError(null);
      }

      const startCursor =
        opts?.resumeCursor ??
        (cached
          ? cached.complete
            ? cached.lastPageStartCursor
            : cached.nextCursor
          : undefined);
      const initialMessages = cached ? cached.messages : undefined;

      try {
        const metaPromise = opts?.resumeCursor
          ? Promise.resolve(cached?.meta ?? null)
          : fetchAmpThreadMetadata(config, threadId, opts?.signal).then((meta) => {
              if (opts?.signal?.aborted) return meta;
              setSelectedThreadMeta(meta);
              setThreads((prev) => dedupeAmpThreads([meta, ...prev]));
              const prevEntry = cache.get(threadId);
              cache.set(threadId, {
                meta,
                messages: prevEntry?.messages ?? [],
                nextCursor: prevEntry?.nextCursor,
                lastPageStartCursor: prevEntry?.lastPageStartCursor,
                complete: prevEntry?.complete ?? false,
                fetchedAtMs: Date.now(),
              });
              return meta;
            });

        const msgsPromise = streamAmpThreadMessages(config, threadId, {
          initialMessages,
          startCursor,
          pageSize: 100,
          maxPages: 250,
          signal: opts?.signal,
          onProgress: (prog) => {
            if (opts?.signal?.aborted) return;
            const prevEntry = cache.get(threadId);
            cache.set(threadId, {
              meta: prevEntry?.meta ?? null,
              messages: prog.messages,
              nextCursor: prog.nextCursor,
              lastPageStartCursor: prog.lastPageStartCursor,
              complete: prog.done,
              fetchedAtMs: Date.now(),
            });
            setRawMessages(prog.messages);
            setMessagesNextCursor(prog.nextCursor);
            setLoadingDetail(false);
            setDetailError(null);
          },
        });

        const [metaResult, msgsResult] = await Promise.allSettled([metaPromise, msgsPromise]);
        if (opts?.signal?.aborted) return;

        if (metaResult.status === "rejected" && !opts?.silent) {
          const reason = metaResult.reason;
          setDetailError(reason instanceof Error ? reason.message : String(reason));
        }

        if (msgsResult.status === "fulfilled") {
          const prog = msgsResult.value;
          const prevEntry = cache.get(threadId);
          cache.set(threadId, {
            meta: prevEntry?.meta ?? (metaResult.status === "fulfilled" ? metaResult.value : null),
            messages: prog.messages,
            nextCursor: prog.nextCursor,
            lastPageStartCursor: prog.lastPageStartCursor,
            complete: prog.done,
            fetchedAtMs: Date.now(),
          });
          setRawMessages(prog.messages);
          setMessagesNextCursor(prog.nextCursor);
          setDetailError(null);
        } else if (!opts?.silent) {
          const reason = msgsResult.reason;
          const errMsg = reason instanceof Error ? reason.message : String(reason);
          setDetailError((prev) => prev ?? errMsg);
        }

        // Best-effort usage fetch for M2M actors
        if (actor?.type === "m2m" && !opts?.silent && !opts?.resumeCursor) {
          fetchAmpThreadUsage(config, threadId, opts?.signal)
            .then((u) => {
              if (!opts?.signal?.aborted) setThreadUsage(u);
            })
            .catch(() => {
              if (!opts?.signal?.aborted) setThreadUsage(null);
            });
        }
      } finally {
        if (!opts?.signal?.aborted) {
          setLoadingDetail(false);
          setStreamingMessages(false);
        }
      }
    },
    [config.token, config.baseUrl, actor],
  );

  useEffect(() => {
    activeStreamAbortRef.current?.abort();
    if (!selectedThreadId || !config.token) {
      setSelectedThreadMeta(null);
      setRawMessages([]);
      setMessagesNextCursor(undefined);
      setStreamingMessages(false);
      setThreadUsage(null);
      setDetailError(null);
      return;
    }
    const ctrl = new AbortController();
    activeStreamAbortRef.current = ctrl;
    setReplyError(null);
    setShowRawThreadJson(false);
    setVisibleTurnLimit(INITIAL_VISIBLE_TURNS);
    void loadThreadDetail(selectedThreadId, { signal: ctrl.signal });
    return () => {
      ctrl.abort();
      if (activeStreamAbortRef.current === ctrl) {
        activeStreamAbortRef.current = null;
      }
    };
  }, [selectedThreadId, config.token, config.baseUrl, loadThreadDetail]);

  // Smart auto-polling: fast when selected thread is working/awaiting_approval/just-posted, slower for list refresh
  const isSelectedLive =
    activeThread?.agentState?.state === "working" ||
    activeThread?.agentState?.state === "awaiting_approval" ||
    Date.now() < justPostedUntilMs;

  useEffect(() => {
    if (!config.token || !config.autoPoll || !selectedThreadId || streamingMessages) return;
    const intervalMs = (isSelectedLive ? config.pollWorkingSec : config.pollIdleSec) * 1000;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void loadThreadDetail(selectedThreadId, { silent: true });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [
    config.token,
    config.autoPoll,
    config.pollWorkingSec,
    config.pollIdleSec,
    selectedThreadId,
    isSelectedLive,
    streamingMessages,
    loadThreadDetail,
  ]);

  useEffect(() => {
    if (!config.token || !config.autoPoll) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void fetchThreadList(config, actor, { silent: true });
    }, config.pollIdleSec * 1000);
    return () => window.clearInterval(timer);
  }, [config, actor, fetchThreadList]);

  // Clear per-thread cache if token or baseUrl changes
  useEffect(() => {
    threadCacheRef.current.clear();
  }, [config.token, config.baseUrl]);

  // Auto-scroll when following a thread at bottom
  useEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || !isAtBottom) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "auto" });
  }, [windowedMessages.length, isAtBottom]);

  // Escape key layering owned by CustomAmpView
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (newThreadOpen) {
        setNewThreadOpen(false);
      } else if (settingsOpen) {
        setSettingsOpen(false);
      } else if (savingLensName !== null) {
        setSavingLensName(null);
      } else if (showRawThreadJson) {
        setShowRawThreadJson(false);
      } else if (filters.query) {
        setFilters((prev) => ({ ...prev, query: "" }));
      } else {
        closeSurface();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [newThreadOpen, settingsOpen, savingLensName, showRawThreadJson, filters.query, closeSurface]);

  // Cross-link Amp threads with live T3 Code ACP Amp sessions (groups & projects)
  const t3GroupById = useMemo(() => new Map(t3Groups.map((g) => [g.id, g])), [t3Groups]);

  const acpLinkMap = useMemo(() => {
    const candidates = t3Threads.map((t) => {
      const gid = t3GroupOfThread.get(t.key) ?? null;
      const grp = gid ? t3GroupById.get(gid) : undefined;
      return {
        key: t.key,
        id: t.id,
        environmentId: t.environmentId,
        title: t.title,
        projectName: t.projectName,
        providerInstanceId: t.providerInstanceId,
        activeProviderThreadId: t.activeProviderThreadId,
        groupId: gid,
        groupName: grp?.name ?? null,
        groupColor: grp?.color ?? null,
        updatedAtMs: t.updatedAtMs,
      };
    });
    return buildAmpToT3AcpLinkMap(threads, candidates);
  }, [threads, t3Threads, t3GroupOfThread, t3GroupById]);

  const threadsById = useMemo(() => new Map(threads.map((t) => [t.id, t])), [threads]);

  // Dynamic multi-select filter options built from loaded Amp metadata
  const repoOptions: MultiSelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of threads) {
      for (const r of t.repositories ?? []) {
        const lbl = formatAmpRepoLabel(r);
        counts.set(lbl, (counts.get(lbl) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, count]) => ({ id, label: `${id} (${count})` }));
  }, [threads]);

  const hostOptions: MultiSelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of threads) {
      const key = t.hostname?.trim() || CLOUD_ORB_HOST_ID;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, count]) => ({
        id,
        label: id === CLOUD_ORB_HOST_ID ? `Cloud Orb (${count})` : `${id} (${count})`,
      }));
  }, [threads]);

  const labelOptions: MultiSelectOption[] = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of threads) {
      for (const lbl of t.labels ?? []) {
        counts.set(lbl, (counts.get(lbl) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([id, count]) => ({ id, label: `#${id} (${count})` }));
  }, [threads]);

  const t3GroupOptions: MultiSelectOption[] = useMemo(() => {
    return t3Groups.map((g) => ({
      id: g.id,
      label: g.name,
      dotColor: g.color,
    }));
  }, [t3Groups]);

  // Derived stats
  const stats = useMemo(() => {
    let working = 0;
    let approval = 0;
    let error = 0;
    let linkedAcp = 0;
    for (const t of threads) {
      if (t.agentState?.state === "working") working += 1;
      else if (t.agentState?.state === "awaiting_approval") approval += 1;
      else if (t.agentState?.state === "error") error += 1;
      if (acpLinkMap.has(t.id)) linkedAcp += 1;
    }
    return { total: threads.length, working, approval, error, linkedAcp };
  }, [threads, acpLinkMap]);

  const directOpenId = useMemo(() => extractAmpThreadId(filters.query), [filters.query]);
  const activeFilterCount = useMemo(() => countActiveAmpFilters(filters), [filters]);

  const toggleFilterItem = useCallback(
    <K extends "statuses" | "repos" | "hosts" | "labels" | "t3GroupIds">(
      key: K,
      value: AmpThreadFilters[K][number],
    ) => {
      setFilters((prev) => {
        const cur = prev[key] as readonly string[];
        const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
        return { ...prev, [key]: next };
      });
    },
    [],
  );

  const resetAllFilters = useCallback(() => {
    setFilters((prev) => ({
      ...DEFAULT_AMP_FILTERS,
      sortBy: prev.sortBy,
      pinnedFirst: prev.pinnedFirst,
      hideOrphanSubThreads: prev.hideOrphanSubThreads,
    }));
  }, []);

  const filteredThreads = useMemo(() => {
    const q = filters.query.trim().toLowerCase();
    const nowMs = Date.now();
    const matches = threads.filter((t) => {
      const state: AmpAgentStateKind = t.agentState?.state ?? "idle";
      if (filters.statuses.length > 0 && !filters.statuses.includes(state)) return false;
      if (filters.pinnedOnly && !t.pinned) return false;
      if (filters.unreadOnly && !t.unread) return false;

      if (filters.repos.length > 0) {
        const repoLabels = (t.repositories ?? []).map(formatAmpRepoLabel);
        if (!filters.repos.some((r) => repoLabels.includes(r))) return false;
      }

      if (filters.hosts.length > 0) {
        const hostKey = t.hostname?.trim() || CLOUD_ORB_HOST_ID;
        if (!filters.hosts.includes(hostKey)) return false;
      }

      if (filters.labels.length > 0) {
        const tLabels = t.labels ?? [];
        if (!filters.labels.some((lbl) => tLabels.includes(lbl))) return false;
      }

      const acp = acpLinkMap.get(t.id);
      if (filters.acpScope === "acp_only" && !acp) return false;
      if (filters.acpScope === "external_only" && acp) return false;

      if (filters.t3GroupIds.length > 0) {
        if (!acp?.groupId || !filters.t3GroupIds.includes(acp.groupId)) return false;
      }

      if (filters.timeWindow !== "all") {
        const actMs = resolveAmpThreadActivityMs(t);
        const ok = matchesTimeWindow(
          actMs,
          filters.timeWindow,
          filters.customHours,
          filters.timeDirection,
          nowMs,
          state === "working",
        );
        if (!ok) return false;
      }

      if (!q) return true;
      const haystack = [
        t.title ?? "",
        t.id,
        t.hostname ?? "",
        acp?.groupName ?? "",
        acp?.projectName ?? "",
        ...(t.labels ?? []),
        ...(t.repositories ?? []).map((r) => `${r.url} ${r.dir ?? ""}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    return [...matches].sort((a, b) =>
      compareAmpThreads(a, b, filters.sortBy, filters.pinnedFirst),
    );
  }, [threads, filters, acpLinkMap]);

  const { roots: treeNodes, orphanSubThreadCount } = useMemo(
    () =>
      buildAmpThreadTree(filteredThreads, {
        sortBy: filters.sortBy,
        pinnedFirst: filters.pinnedFirst,
        hideOrphanSubThreads: filters.hideOrphanSubThreads,
      }),
    [filteredThreads, filters.sortBy, filters.pinnedFirst, filters.hideOrphanSubThreads],
  );

  // Collect all expandable parent IDs in the current tree for Expand/Collapse All
  const expandableParentIds = useMemo(() => {
    const ids: string[] = [];
    const walk = (nodes: readonly AmpThreadTreeNode[]) => {
      for (const n of nodes) {
        if (n.children.length > 0 || extractSubThreadIds(n.thread).length > 0) {
          ids.push(n.thread.id);
        }
        walk(n.children);
      }
    };
    walk(treeNodes);
    return ids;
  }, [treeNodes]);

  const groupedByRepo = useMemo(() => {
    const map = new Map<string, AmpThread[]>();
    const pool =
      filters.hideOrphanSubThreads
        ? filteredThreads.filter((t) => !t.parentThreadID && !t.mainThreadID)
        : filteredThreads;
    for (const t of pool) {
      const key = t.repositories?.[0] ? formatAmpRepoLabel(t.repositories[0]) : "No repository / Orbs";
      const list = map.get(key) ?? [];
      list.push(t);
      map.set(key, list);
    }
    const entries = [...map.entries()].map(([repo, items]) => [
      repo,
      [...items].sort((a, b) => compareAmpThreads(a, b, filters.sortBy, filters.pinnedFirst)),
    ] as [string, AmpThread[]]);
    entries.sort((a, b) => {
      const aTop = a[1][0];
      const bTop = b[1][0];
      if (!aTop || !bTop) return a[0].localeCompare(b[0]);
      return compareAmpThreads(aTop, bTop, filters.sortBy, false);
    });
    return entries;
  }, [filteredThreads, filters.sortBy, filters.pinnedFirst, filters.hideOrphanSubThreads]);

  const handleToggleParentExpand = useCallback(
    async (parentThread: AmpThread) => {
      const parentId = parentThread.id;
      const willExpand = !expandedParents[parentId];
      setExpandedParents((prev) => ({ ...prev, [parentId]: willExpand }));
      if (!willExpand || !config.token) return;

      // Lazily fetch metadata for any sub-thread IDs not yet loaded in `threads`
      const missingSubIds = extractSubThreadIds(parentThread).filter((id) => !threadsById.has(id));
      if (missingSubIds.length === 0) return;

      setLoadingChildrenByParent((prev) => ({ ...prev, [parentId]: true }));
      try {
        const results = await Promise.allSettled(
          missingSubIds.slice(0, 12).map((subId) => fetchAmpThreadMetadata(config, subId)),
        );
        const fetched: AmpThread[] = [];
        for (const r of results) {
          if (r.status === "fulfilled") {
            const child = r.value;
            fetched.push(
              child.parentThreadID ? child : { ...child, parentThreadID: parentId },
            );
          }
        }
        if (fetched.length > 0) {
          setThreads((prev) => dedupeAmpThreads([...prev, ...fetched]));
        }
      } finally {
        setLoadingChildrenByParent((prev) => ({ ...prev, [parentId]: false }));
      }
    },
    [expandedParents, config, threadsById],
  );

  const handleSelectThread = useCallback((threadId: string) => {
    setSelectedThreadId(threadId);
    setMobilePane("detail");
    setIsAtBottom(true);
  }, []);

  const handleOpenDirectThread = useCallback((id: string) => {
    setSelectedThreadId(id);
    setMobilePane("detail");
    setFilters((prev) => ({ ...prev, query: "" }));
    setIsAtBottom(true);
  }, []);

  const handleOpenLinkedT3Thread = useCallback(
    (link: AmpToT3AcpLink) => {
      closeSurface();
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: {
          environmentId: link.environmentId,
          threadId: link.t3ThreadId,
        },
      });
    },
    [closeSurface, router],
  );

  const handleSaveLens = useCallback(() => {
    const name = (savingLensName ?? "").trim();
    if (!name) return;
    const lens: AmpSavedLens = {
      id: `amp-lens-${Date.now()}`,
      name,
      filters: { ...filters },
    };
    const next = [...savedLenses.filter((l) => l.name !== name), lens];
    setSavedLenses(next);
    saveAmpSavedLenses(next);
    setSavingLensName(null);
  }, [savingLensName, filters, savedLenses]);

  const handleDeleteLens = useCallback(
    (lensId: string) => {
      const next = savedLenses.filter((l) => l.id !== lensId);
      setSavedLenses(next);
      saveAmpSavedLenses(next);
    },
    [savedLenses],
  );

  const handleReplyFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadingReplyFile(true);
    setReplyError(null);
    try {
      const uploaded: AmpAttachmentRef[] = [];
      for (const file of Array.from(files)) {
        uploaded.push(await uploadAmpAttachment(config, file));
      }
      setReplyAttachments((prev) => [...prev, ...uploaded]);
    } catch (err) {
      setReplyError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingReplyFile(false);
    }
  };

  const handleSendReply = async () => {
    if (!selectedThreadId || !replyText.trim()) return;
    setSendingReply(true);
    setReplyError(null);
    try {
      await postAmpThreadMessage(config, selectedThreadId, {
        message: replyText.trim(),
        steer: replySteer || undefined,
        attachments: replyAttachments.length > 0 ? replyAttachments : undefined,
      });
      setReplyText("");
      setReplyAttachments([]);
      setReplySteer(false);
      setJustPostedUntilMs(Date.now() + 90_000);
      setIsAtBottom(true);
      await loadThreadDetail(selectedThreadId, { silent: true });
    } catch (err) {
      if (err instanceof AmpApiError && (err.status === 400 || err.status === 403 || err.status === 404)) {
        setReplyError(
          `${err.message} (Note: External API replies work on your own Amp orb threads & Spaces; local CLI/IDE threads can be opened in Amp.)`,
        );
      } else {
        setReplyError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setSendingReply(false);
    }
  };

  const renderTreeNodes = (nodes: AmpThreadTreeNode[], depth = 0) =>
    nodes.map((node) => {
      const subIds = extractSubThreadIds(node.thread);
      const hasChildren = node.children.length > 0 || subIds.length > 0;
      const isExpanded = Boolean(expandedParents[node.thread.id]);
      return (
        <div key={node.thread.id}>
          <ThreadListRow
            thread={node.thread}
            selected={selectedThreadId === node.thread.id}
            sortBy={filters.sortBy}
            depth={depth}
            childCount={node.children.length}
            totalSubCount={subIds.length}
            isSubThread={node.isSubThread}
            expanded={isExpanded}
            loadingChildren={Boolean(loadingChildrenByParent[node.thread.id])}
            acpLink={acpLinkMap.get(node.thread.id)}
            onToggleExpand={
              hasChildren ? () => void handleToggleParentExpand(node.thread) : undefined
            }
            onSelect={handleSelectThread}
          />
          {node.children.length > 0 && isExpanded
            ? renderTreeNodes(node.children, depth + 1)
            : null}
        </div>
      );
    });

  // Unconfigured onboarding view
  if (!config.token) {
    return (
      <div className="flex h-full min-h-0 flex-1 flex-col bg-background">
        <div className="flex items-center justify-between border-b border-border/70 px-4 py-2.5">
          <div className="flex items-center gap-2">
            <ZapIcon className="size-4 text-orange-500" />
            <span className="text-sm font-semibold">Amp Threads</span>
            <span className="rounded-full border border-border/70 bg-muted/40 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
              External API v2
            </span>
          </div>
          <button
            type="button"
            onClick={closeSurface}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close Amp view (Esc)"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
          <AmpSettingsPanel
            config={config}
            actor={actor}
            isModal={false}
            onSave={(saved, identity) => {
              setConfig(saved);
              setActor(identity);
            }}
            onClear={() => {
              setConfig(loadAmpLocalConfig());
              setActor(null);
            }}
          />
        </div>
      </div>
    );
  }

  const activeBadge = stateBadgeStyle(activeThread?.agentState?.state);

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
      {/* Top Bar */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border/75 bg-background/95 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="flex size-6 items-center justify-center rounded-lg border border-orange-500/35 bg-orange-500/15 text-orange-500">
            <ZapIcon className="size-3.5" />
          </span>
          <span className="text-[13px] font-semibold tracking-tight">Amp Threads</span>
          {actor ? (
            <span
              className="hidden rounded-full border border-border/70 bg-muted/45 px-2 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline-flex"
              title={`Actor ${actor.id} · Scopes: ${actor.scopes.join(", ")}`}
            >
              {actor.type === "m2m" ? "M2M" : "PAT"} · {actor.scopes.length} scopes
            </span>
          ) : null}
        </div>

        {/* Live counts */}
        <div className="hidden items-center gap-1.5 text-[10.5px] md:flex">
          {stats.working > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/35 bg-emerald-500/12 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
              <span className="size-1.5 animate-pulse rounded-full bg-emerald-400" />
              {stats.working} working
            </span>
          ) : null}
          {stats.approval > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 font-medium text-amber-700 dark:text-amber-300">
              <ShieldAlertIcon className="size-3" />
              {stats.approval} approval
            </span>
          ) : null}
          {stats.error > 0 ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/35 bg-rose-500/12 px-2 py-0.5 font-medium text-rose-600 dark:text-rose-400">
              {stats.error} error
            </span>
          ) : null}
        </div>

        <span className="flex-1" />

        <div className="flex items-center gap-1.5">
          {caps.canWriteThreads ? (
            <button
              type="button"
              onClick={() => setNewThreadOpen(true)}
              className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-2.5 py-1 text-[11.5px] font-semibold text-white shadow-xs hover:bg-orange-600"
              title="Start a new Amp orb thread"
            >
              <PlusIcon className="size-3.5" />
              New Orb
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => {
              const next = saveAmpLocalConfig({ ...config, autoPoll: !config.autoPoll });
              setConfig(next);
            }}
            className={cn(
              "inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors",
              config.autoPoll
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-border/70 bg-background text-muted-foreground hover:bg-accent",
            )}
            title={
              config.autoPoll
                ? `Auto-polling active (${config.pollWorkingSec}s working / ${config.pollIdleSec}s idle)`
                : "Auto-polling paused"
            }
          >
            <ClockIcon className="size-3" />
            <span className="hidden sm:inline">{config.autoPoll ? "Live" : "Paused"}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              void fetchThreadList(config, actor);
              if (selectedThreadId) void loadThreadDetail(selectedThreadId);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Refresh threads and active transcript"
          >
            <RefreshCwIcon className={cn("size-3.5", (loadingThreads || loadingDetail) && "animate-spin")} />
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg border border-border/70 bg-background px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Amp API connection & polling settings"
          >
            <Settings2Icon className="size-3.5" />
          </button>

          <button
            type="button"
            onClick={closeSurface}
            className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close Amp view (Esc)"
          >
            <XIcon className="size-4" />
          </button>
        </div>
      </div>

      {authError ? (
        <div className="flex items-center justify-between gap-2 border-b border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-700 dark:text-rose-300">
          <span className="flex items-center gap-1.5">
            <AlertCircleIcon className="size-4 shrink-0" />
            {authError}
          </span>
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="shrink-0 rounded-md border border-rose-500/40 px-2 py-0.5 text-[11px] font-medium hover:bg-rose-500/15"
          >
            Fix token
          </button>
        </div>
      ) : null}

      {/* Main Split Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Left Thread List */}
        <aside
          className={cn(
            "flex min-h-0 w-full flex-col border-r border-border/75 bg-muted/[0.14] md:w-80 lg:w-96 md:shrink-0",
            mobilePane === "detail" ? "hidden md:flex" : "flex",
          )}
        >
          {/* Search, Sort, Filters & Saved Lenses */}
          <div className="space-y-2 border-b border-border/60 p-2.5">
            <div className={cn("flex items-center gap-1.5", !mainSidebarOpen && "pl-16")}>
              <div className="relative flex flex-1 items-center">
                <SearchIcon className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" />
                <input
                  type="text"
                  value={filters.query}
                  onChange={(e) => setFilters((prev) => ({ ...prev, query: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && directOpenId) {
                      e.preventDefault();
                      handleOpenDirectThread(directOpenId);
                    }
                  }}
                  placeholder="Search or paste T-… / Amp URL"
                  className="w-full rounded-lg border border-border/75 bg-background py-1.5 pr-7 pl-8 text-xs text-foreground placeholder:text-muted-foreground/65 focus:border-orange-500/60 focus:outline-none"
                />
                {filters.query ? (
                  <button
                    type="button"
                    onClick={() => setFilters((prev) => ({ ...prev, query: "" }))}
                    className="absolute right-2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3" />
                  </button>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setFiltersOpen((v) => !v)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-medium transition-colors",
                  filtersOpen || activeFilterCount > 0
                    ? "border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                    : "border-border/75 bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
                title="Toggle metadata filters (status, repo, host, labels, time, ACP)"
              >
                <SlidersHorizontalIcon className="size-3.5" />
                {activeFilterCount > 0 ? <span>{activeFilterCount}</span> : null}
              </button>
            </div>

            {directOpenId ? (
              <button
                type="button"
                onClick={() => handleOpenDirectThread(directOpenId)}
                className="flex w-full items-center justify-between rounded-lg border border-orange-500/40 bg-orange-500/10 px-2.5 py-1.5 text-[11px] font-medium text-orange-700 hover:bg-orange-500/18 dark:text-orange-300"
              >
                <span className="truncate font-mono">Open {directOpenId}</span>
                <ArrowUpRightIcon className="size-3.5 shrink-0" />
              </button>
            ) : null}

            {/* Quick multi-select status & state pills */}
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  ["working", "Working"],
                  ["awaiting_approval", "Approval"],
                  ["error", "Error"],
                  ["idle", "Idle"],
                ] as const
              ).map(([st, label]) => {
                const active = filters.statuses.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleFilterItem("statuses", st)}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                      active
                        ? "border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                        : "border-border/60 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
                    )}
                  >
                    {label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, pinnedOnly: !prev.pinnedOnly }))}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                  filters.pinnedOnly
                    ? "border-amber-500/50 bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "border-border/60 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                Pinned
              </button>

              <button
                type="button"
                onClick={() => setFilters((prev) => ({ ...prev, unreadOnly: !prev.unreadOnly }))}
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                  filters.unreadOnly
                    ? "border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                    : "border-border/60 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                Unread
              </button>

              {stats.linkedAcp > 0 ? (
                <button
                  type="button"
                  onClick={() =>
                    setFilters((prev) => ({
                      ...prev,
                      acpScope: prev.acpScope === "acp_only" ? "all" : "acp_only",
                    }))
                  }
                  className={cn(
                    "inline-flex items-center gap-0.5 rounded-full border px-2 py-0.5 text-[10.5px] font-medium transition-colors",
                    filters.acpScope === "acp_only"
                      ? "border-sky-500/50 bg-sky-500/15 text-sky-700 dark:text-sky-300"
                      : "border-border/60 bg-background/70 text-muted-foreground hover:bg-accent hover:text-foreground",
                  )}
                  title="Show only Amp threads linked to T3 Code ACP sessions"
                >
                  <LayersIcon className="size-2.5" />
                  T3 ACP ({stats.linkedAcp})
                </button>
              ) : null}

              {activeFilterCount > 0 ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-0.5 rounded-full border border-border/60 px-1.5 py-0.5 text-[10px] text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Reset all filters"
                >
                  <RotateCcwIcon className="size-2.5" />
                  Reset
                </button>
              ) : null}
            </div>

            {/* Saved Lenses strip */}
            {savedLenses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1">
                {savedLenses.map((lens) => (
                  <span
                    key={lens.id}
                    className="inline-flex items-center rounded-full border border-border/70 bg-background/80 text-[10px]"
                  >
                    <button
                      type="button"
                      onClick={() => setFilters({ ...DEFAULT_AMP_FILTERS, ...lens.filters })}
                      className="inline-flex items-center gap-1 px-2 py-0.5 font-medium text-foreground hover:text-orange-500"
                    >
                      <BookmarkIcon className="size-2.5 text-orange-500/80" />
                      {lens.name}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteLens(lens.id)}
                      className="pr-1.5 text-muted-foreground hover:text-rose-500"
                      title="Delete saved lens"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            ) : null}

            {/* Collapsible Canvas/Sidebar-style Filters Drawer */}
            {filtersOpen ? (
              <div className="space-y-2 rounded-xl border border-border/70 bg-background/85 p-2 text-[11px]">
                <div className="grid grid-cols-2 gap-1.5">
                  <MultiSelectDropdown
                    placeholder="All repos"
                    pluralNoun="repos"
                    options={repoOptions}
                    selectedIds={filters.repos}
                    onToggle={(id) => toggleFilterItem("repos", id)}
                    onClear={() => setFilters((prev) => ({ ...prev, repos: [] }))}
                  />
                  <MultiSelectDropdown
                    placeholder="All hosts"
                    pluralNoun="hosts"
                    options={hostOptions}
                    selectedIds={filters.hosts}
                    onToggle={(id) => toggleFilterItem("hosts", id)}
                    onClear={() => setFilters((prev) => ({ ...prev, hosts: [] }))}
                  />
                  <MultiSelectDropdown
                    placeholder="All labels"
                    pluralNoun="labels"
                    options={labelOptions}
                    selectedIds={filters.labels}
                    onToggle={(id) => toggleFilterItem("labels", id)}
                    onClear={() => setFilters((prev) => ({ ...prev, labels: [] }))}
                  />
                  {t3GroupOptions.length > 0 ? (
                    <MultiSelectDropdown
                      placeholder="All T3 groups"
                      pluralNoun="groups"
                      options={t3GroupOptions}
                      selectedIds={filters.t3GroupIds}
                      onToggle={(id) => toggleFilterItem("t3GroupIds", id)}
                      onClear={() => setFilters((prev) => ({ ...prev, t3GroupIds: [] }))}
                    />
                  ) : null}
                </div>

                {/* Time Window (Last vs Older than + custom hrs…) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[10px] text-muted-foreground">
                    <span className="font-medium">Activity window</span>
                    <div className="inline-flex rounded border border-border/70 bg-muted/30 p-0.5">
                      {(
                        [
                          ["within", "Last"],
                          ["older", "Older than"],
                        ] as const
                      ).map(([dir, lbl]) => (
                        <button
                          key={dir}
                          type="button"
                          onClick={() => setFilters((prev) => ({ ...prev, timeDirection: dir }))}
                          className={cn(
                            "rounded px-1.5 py-0.2 text-[9.5px] font-medium",
                            filters.timeDirection === dir
                              ? "bg-background text-foreground shadow-xs"
                              : "text-muted-foreground",
                          )}
                        >
                          {lbl}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {(["all", "1h", "6h", "24h", "7d"] as const).map((tw) => (
                      <button
                        key={tw}
                        type="button"
                        onClick={() => setFilters((prev) => ({ ...prev, timeWindow: tw }))}
                        className={cn(
                          "rounded border px-1.5 py-0.5 text-[10px] font-medium",
                          filters.timeWindow === tw
                            ? "border-orange-500/50 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                            : "border-border/60 bg-background text-muted-foreground hover:text-foreground",
                        )}
                      >
                        {tw === "all" ? "Any" : tw}
                      </button>
                    ))}
                    <input
                      type="text"
                      value={filters.customHours}
                      onChange={(e) =>
                        setFilters((prev) => ({
                          ...prev,
                          customHours: e.target.value,
                          timeWindow: e.target.value.trim() ? "custom" : "all",
                        }))
                      }
                      placeholder="hrs…"
                      title="Custom duration: e.g. 3, 30m, 12h, 3d"
                      className={cn(
                        "w-14 rounded border px-1.5 py-0.5 font-mono text-[10px] focus:outline-none",
                        filters.timeWindow === "custom"
                          ? "border-orange-500/60 bg-orange-500/10 text-foreground"
                          : "border-border/70 bg-background text-foreground",
                      )}
                    />
                  </div>
                </div>

                {/* ACP scope + hierarchy/sort toggles */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-1.5 text-[10px]">
                  <div className="inline-flex rounded border border-border/70 bg-muted/30 p-0.5">
                    {(
                      [
                        ["all", "All"],
                        ["acp_only", "T3 ACP"],
                        ["external_only", "External"],
                      ] as const
                    ).map(([sc, lbl]) => (
                      <button
                        key={sc}
                        type="button"
                        onClick={() => setFilters((prev) => ({ ...prev, acpScope: sc }))}
                        className={cn(
                          "rounded px-1.5 py-0.2 text-[9.5px] font-medium",
                          filters.acpScope === sc
                            ? "bg-background text-foreground shadow-xs"
                            : "text-muted-foreground",
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>

                  <label className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground">
                    <input
                      type="checkbox"
                      checked={filters.pinnedFirst}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, pinnedFirst: e.target.checked }))
                      }
                      className="size-3 rounded accent-orange-500"
                    />
                    Pinned ↑
                  </label>

                  <label
                    className="inline-flex cursor-pointer items-center gap-1 text-muted-foreground"
                    title="Hide sub-threads whose parent thread is not loaded in the current list"
                  >
                    <input
                      type="checkbox"
                      checked={filters.hideOrphanSubThreads}
                      onChange={(e) =>
                        setFilters((prev) => ({ ...prev, hideOrphanSubThreads: e.target.checked }))
                      }
                      className="size-3 rounded accent-orange-500"
                    />
                    Roots only
                  </label>
                </div>

                {/* Save lens row */}
                <div className="flex items-center justify-between gap-1.5 border-t border-border/50 pt-1.5">
                  {savingLensName !== null ? (
                    <div className="flex flex-1 items-center gap-1">
                      <input
                        type="text"
                        value={savingLensName}
                        onChange={(e) => setSavingLensName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleSaveLens();
                          }
                        }}
                        placeholder="Lens name…"
                        autoFocus
                        className="min-w-0 flex-1 rounded border border-border/80 bg-background px-1.5 py-0.5 text-[10.5px] focus:border-orange-500/60 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleSaveLens}
                        className="rounded bg-orange-500 px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-orange-600"
                      >
                        Save
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSavingLensName("")}
                      className="inline-flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground hover:text-foreground"
                    >
                      <BookmarkIcon className="size-3" />
                      Save as lens
                    </button>
                  )}

                  {activeFilterCount > 0 ? (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="text-[10.5px] text-rose-500 hover:underline"
                    >
                      Clear all
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Sort + Grouping + Expand/Collapse toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10.5px] text-muted-foreground">
              <div className="flex items-center gap-1">
                <span className="font-mono text-[10px]">
                  {groupMode === "tree" ? `${treeNodes.length} roots` : `${filteredThreads.length} shown`}
                </span>
                {groupMode === "tree" && orphanSubThreadCount > 0 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setFilters((prev) => ({
                        ...prev,
                        hideOrphanSubThreads: !prev.hideOrphanSubThreads,
                      }))
                    }
                    className={cn(
                      "rounded-full border px-1.5 py-0.2 font-mono text-[9.5px] transition-colors",
                      !filters.hideOrphanSubThreads
                        ? "border-violet-500/45 bg-violet-500/15 text-violet-700 dark:text-violet-300"
                        : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground",
                    )}
                    title={
                      filters.hideOrphanSubThreads
                        ? `${orphanSubThreadCount} orphan sub-threads hidden — click to show`
                        : "Click to hide sub-threads whose parent is not loaded"
                    }
                  >
                    {filters.hideOrphanSubThreads ? `+${orphanSubThreadCount} subs` : "Hide subs"}
                  </button>
                ) : null}
              </div>

              <div className="flex items-center gap-1">
                {/* Sort dropdown */}
                <label className="inline-flex items-center gap-0.5 rounded-md border border-border/70 bg-background px-1.5 py-0.5 text-[10px] text-foreground">
                  <ArrowUpDownIcon className="size-2.5 text-muted-foreground" />
                  <select
                    value={filters.sortBy}
                    onChange={(e) =>
                      setFilters((prev) => ({ ...prev, sortBy: e.target.value as AmpSortMode }))
                    }
                    aria-label="Sort Amp threads"
                    className="bg-transparent text-[10px] font-medium focus:outline-none"
                  >
                    {(Object.entries(AMP_SORT_LABELS) as Array<[AmpSortMode, string]>).map(
                      ([k, lbl]) => (
                        <option key={k} value={k}>
                          {lbl}
                        </option>
                      ),
                    )}
                  </select>
                </label>

                {/* Tree expand/collapse all */}
                {groupMode === "tree" && expandableParentIds.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      const anyExpanded = expandableParentIds.some((id) => expandedParents[id]);
                      if (anyExpanded) {
                        setExpandedParents({});
                      } else {
                        const all: Record<string, boolean> = {};
                        for (const id of expandableParentIds) all[id] = true;
                        setExpandedParents(all);
                      }
                    }}
                    className="rounded-md border border-border/70 bg-background p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    title={
                      expandableParentIds.some((id) => expandedParents[id])
                        ? "Collapse all child threads"
                        : "Expand all loaded child threads"
                    }
                  >
                    {expandableParentIds.some((id) => expandedParents[id]) ? (
                      <ChevronsDownUpIcon className="size-3" />
                    ) : (
                      <ChevronsUpDownIcon className="size-3" />
                    )}
                  </button>
                ) : null}

                {/* View mode */}
                <div className="inline-flex rounded-md border border-border/70 bg-background p-0.5">
                  {(
                    [
                      ["tree", "Tree"],
                      ["recent", "Flat"],
                      ["repo", "Repo"],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setGroupMode(mode)}
                      className={cn(
                        "rounded px-1.5 py-0.5 text-[10px] font-medium transition-colors",
                        groupMode === mode
                          ? "bg-foreground/12 text-foreground"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Scrollable Thread List */}
          <div className="min-h-0 flex-1 overflow-y-auto py-1">
            {threadsError ? (
              <div className="m-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2.5 text-xs text-rose-600 dark:text-rose-300">
                {threadsError}
              </div>
            ) : null}

            {loadingThreads && threads.length === 0 ? (
              <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" />
                Loading Amp threads…
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="px-4 py-12 text-center text-xs text-muted-foreground">
                No matching Amp threads.
              </div>
            ) : groupMode === "tree" ? (
              renderTreeNodes(treeNodes)
            ) : groupMode === "repo" ? (
              groupedByRepo.map(([repoLabel, items]) => (
                <div key={repoLabel} className="mb-2">
                  <div className="sticky top-0 z-10 flex items-center gap-1.5 border-y border-border/50 bg-background/90 px-3 py-1 font-mono text-[10.5px] font-semibold text-muted-foreground backdrop-blur-xs">
                    <FolderGit2Icon className="size-3" />
                    <span className="truncate">{repoLabel}</span>
                    <span className="ml-auto opacity-70">{items.length}</span>
                  </div>
                  {items.map((t) => (
                    <ThreadListRow
                      key={t.id}
                      thread={t}
                      selected={selectedThreadId === t.id}
                      sortBy={filters.sortBy}
                      isSubThread={Boolean(t.parentThreadID || t.mainThreadID)}
                      totalSubCount={extractSubThreadIds(t).length}
                      acpLink={acpLinkMap.get(t.id)}
                      onSelect={handleSelectThread}
                    />
                  ))}
                </div>
              ))
            ) : (
              filteredThreads.map((t) => (
                <ThreadListRow
                  key={t.id}
                  thread={t}
                  selected={selectedThreadId === t.id}
                  sortBy={filters.sortBy}
                  isSubThread={Boolean(t.parentThreadID || t.mainThreadID)}
                  totalSubCount={extractSubThreadIds(t).length}
                  acpLink={acpLinkMap.get(t.id)}
                  onSelect={handleSelectThread}
                />
              ))
            )}

            {threadsNextCursor ? (
              <div className="p-2">
                <button
                  type="button"
                  disabled={loadingMoreThreads}
                  onClick={() =>
                    void fetchThreadList(config, actor, {
                      cursor: threadsNextCursor,
                      append: true,
                    })
                  }
                  className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-border/75 bg-background py-1.5 text-xs font-medium text-foreground hover:bg-accent disabled:opacity-50"
                >
                  {loadingMoreThreads ? (
                    <Loader2Icon className="size-3.5 animate-spin" />
                  ) : null}
                  Load more threads
                </button>
              </div>
            ) : null}
          </div>
        </aside>

        {/* Right Thread Transcript + Interactive Composer */}
        <section
          className={cn(
            "relative flex min-h-0 min-w-0 flex-1 flex-col bg-background",
            mobilePane === "list" ? "hidden md:flex" : "flex",
          )}
        >
          {!selectedThreadId ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center text-muted-foreground">
              <ZapIcon className="size-8 text-orange-500/60" />
              <p className="text-sm font-medium text-foreground">Select an Amp thread</p>
              <p className="max-w-sm text-xs">
                Pick a thread from the sidebar, paste any Amp thread ID/URL into the filter box, or launch a new cloud orb thread.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Detail Header */}
              <div className="shrink-0 border-b border-border/75 bg-card/50 px-4 py-2.5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setMobilePane("list")}
                    className="mt-0.5 rounded-md border border-border/70 p-1 text-muted-foreground hover:bg-accent hover:text-foreground md:hidden"
                    title="Back to thread list"
                  >
                    <ArrowLeftIcon className="size-3.5" />
                  </button>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="min-w-0 truncate text-sm font-semibold text-foreground">
                        {activeThread?.title?.trim() || selectedThreadId}
                      </h2>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-medium",
                          activeBadge.pill,
                        )}
                      >
                        <span
                          className={cn(
                            "size-1.5 rounded-full",
                            activeBadge.dot,
                            activeBadge.pulse && "animate-pulse",
                          )}
                        />
                        {activeBadge.label}
                      </span>
                      {typeof threadUsage?.usage === "number" ? (
                        <span className="rounded-full border border-border/70 bg-muted/45 px-2 py-0.5 font-mono text-[10px] text-muted-foreground">
                          ${threadUsage.usage.toFixed(3)}
                        </span>
                      ) : null}
                    </div>

                    <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-muted-foreground">
                      <code className="font-mono text-[10.5px]">{selectedThreadId}</code>
                      {activeThread?.repositories?.map((repo, idx) => (
                        <span
                          key={idx}
                          className="inline-flex items-center gap-1 rounded bg-muted/60 px-1.5 py-0.5 font-mono text-[10.5px]"
                        >
                          <FolderGit2Icon className="size-3" />
                          {formatAmpRepoLabel(repo)}
                        </span>
                      ))}
                      {activeThread?.hostname ? (
                        <span className="font-mono text-[10.5px]">{activeThread.hostname}</span>
                      ) : null}
                      {activeThread?.stats?.messageCount !== undefined ? (
                        <span>{activeThread.stats.messageCount} msgs</span>
                      ) : null}
                      {activeThread?.updatedAt ? (
                        <span title={new Date(activeThread.updatedAt).toLocaleString()}>
                          updated {formatAmpRelativeTime(activeThread.updatedAt)}
                        </span>
                      ) : null}
                    </div>

                    {/* Labels, ACP T3 link & Parent/Sub-thread navigation */}
                    {(() => {
                      const activeSubIds = activeThread ? extractSubThreadIds(activeThread) : [];
                      const activeAcp = selectedThreadId ? acpLinkMap.get(selectedThreadId) : undefined;
                      const hasMetaPills = Boolean(
                        activeAcp ||
                          activeThread?.labels?.length ||
                          (activeThread?.parentThreadID && activeThread.parentThreadID !== selectedThreadId) ||
                          activeSubIds.length > 0,
                      );
                      if (!hasMetaPills) return null;
                      return (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10.5px]">
                          {activeAcp ? (
                            <button
                              type="button"
                              onClick={() => handleOpenLinkedT3Thread(activeAcp)}
                              className="inline-flex items-center gap-1 rounded-full border border-sky-500/40 bg-sky-500/12 px-2 py-0.5 font-medium text-sky-700 hover:bg-sky-500/22 dark:text-sky-300"
                              title="Open the linked T3 Code ACP thread"
                            >
                              <LayersIcon className="size-2.5" />
                              Open in T3 ({activeAcp.groupName ? `${activeAcp.groupName} · ` : ""}
                              {activeAcp.projectName})
                              <ArrowUpRightIcon className="size-2.5" />
                            </button>
                          ) : null}
                          {activeThread?.parentThreadID &&
                          activeThread.parentThreadID !== selectedThreadId ? (
                            <button
                              type="button"
                              onClick={() => handleSelectThread(activeThread.parentThreadID!)}
                              className="inline-flex items-center gap-1 rounded-full border border-violet-500/35 bg-violet-500/10 px-2 py-0.5 text-violet-700 hover:bg-violet-500/20 dark:text-violet-300"
                            >
                              <GitBranchIcon className="size-2.5" />
                              Parent:{" "}
                              {threadsById.get(activeThread.parentThreadID)?.title?.slice(0, 28) ??
                                `${activeThread.parentThreadID.slice(0, 12)}…`}
                            </button>
                          ) : null}
                          {activeSubIds.map((subId) => {
                            const subObj = threadsById.get(subId);
                            return (
                              <button
                                key={subId}
                                type="button"
                                onClick={() => handleSelectThread(subId)}
                                className="inline-flex items-center gap-1 rounded-full border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-[10px] text-sky-700 hover:bg-sky-500/20 dark:text-sky-300"
                              >
                                <GitBranchIcon className="size-2.5" />
                                Sub: {subObj?.title?.slice(0, 26) ?? `${subId.slice(0, 12)}…`}
                              </button>
                            );
                          })}
                          {activeThread?.labels?.map((lbl) => (
                            <span
                              key={lbl}
                              className="inline-flex items-center gap-0.5 rounded-full border border-border/70 bg-muted/40 px-1.5 py-0.5 text-[10px] text-muted-foreground"
                            >
                              <TagIcon className="size-2.5" />
                              {lbl}
                            </span>
                          ))}
                        </div>
                      );
                    })()}
                  </div>

                  {/* Header toolbar */}
                  <div className="flex shrink-0 flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const chatOnly = !showThinking && !showTools;
                        setShowThinking(chatOnly);
                        setShowTools(chatOnly);
                      }}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
                        !showThinking && !showTools
                          ? "border-orange-500/45 bg-orange-500/15 text-orange-700 dark:text-orange-300"
                          : "border-border/70 text-muted-foreground hover:bg-accent",
                      )}
                      title="Show only user & assistant conversation messages (hide tool calls & thinking)"
                    >
                      Chat only
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowThinking((v) => !v)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
                        showThinking
                          ? "border-violet-500/35 bg-violet-500/12 text-violet-700 dark:text-violet-300"
                          : "border-border/70 text-muted-foreground hover:bg-accent",
                      )}
                      title="Toggle thinking blocks"
                    >
                      Thinking
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTools((v) => !v)}
                      className={cn(
                        "rounded-md border px-2 py-1 text-[10.5px] font-medium transition-colors",
                        showTools
                          ? "border-sky-500/35 bg-sky-500/12 text-sky-700 dark:text-sky-300"
                          : "border-border/70 text-muted-foreground hover:bg-accent",
                      )}
                      title="Toggle tool call cards"
                    >
                      Tools
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRawThreadJson((v) => !v)}
                      className={cn(
                        "rounded-md border px-2 py-1 font-mono text-[10.5px] transition-colors",
                        showRawThreadJson
                          ? "border-foreground/30 bg-foreground/12 text-foreground"
                          : "border-border/70 text-muted-foreground hover:bg-accent",
                      )}
                      title="Inspect raw Amp API JSON"
                    >
                      JSON
                    </button>
                    <button
                      type="button"
                      onClick={() => copyWithFeedback("id", selectedThreadId)}
                      className="rounded-md border border-border/70 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Copy Thread ID"
                    >
                      {copiedKey === "id" ? (
                        <CheckIcon className="size-3.5 text-emerald-500" />
                      ) : (
                        <CopyIcon className="size-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (!activeThread) return;
                        copyWithFeedback(
                          "md",
                          exportAmpThreadAsMarkdown(activeThread, normalizedMessages, config.baseUrl),
                        );
                      }}
                      className="rounded-md border border-border/70 px-2 py-1 text-[10.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                      title="Copy full transcript as Markdown"
                    >
                      {copiedKey === "md" ? "Copied!" : "Copy MD"}
                    </button>
                    <a
                      href={ampThreadWebUrl(config.baseUrl, selectedThreadId)}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-md border border-orange-500/40 bg-orange-500/10 px-2 py-1 text-[10.5px] font-medium text-orange-700 hover:bg-orange-500/20 dark:text-orange-300"
                      title="Open thread in Amp web app"
                    >
                      Amp
                      <ArrowUpRightIcon className="size-3" />
                    </a>
                  </div>
                </div>
              </div>

              {/* Transcript Body */}
              <div
                ref={scrollContainerRef}
                onScroll={(e) => {
                  const el = e.currentTarget;
                  const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
                  setIsAtBottom(dist < 90);
                }}
                className="min-h-0 flex-1 overflow-y-auto px-4 py-4"
              >
                {detailError ? (
                  <div className="mb-3 flex items-start gap-2 rounded-xl border border-rose-500/35 bg-rose-500/10 p-3 text-xs text-rose-700 dark:text-rose-300">
                    <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="font-medium">Could not load thread contents</div>
                      <div className="mt-0.5 break-words opacity-90">{detailError}</div>
                      {!caps.canReadContents ? (
                        <div className="mt-1 text-[11px]">
                          Your token is missing <code>amp.api:threads.contents:read</code>.
                        </div>
                      ) : null}
                    </div>
                  </div>
                ) : null}

                {showRawThreadJson ? (
                  <pre className="mx-auto max-w-4xl overflow-auto whitespace-pre-wrap break-words rounded-xl border border-border/75 bg-muted/35 p-3 font-mono text-[11px]">
                    {formatJsonSafe({ metadata: activeThread, messages: rawMessages })}
                  </pre>
                ) : loadingDetail && normalizedMessages.length === 0 ? (
                  <div className="flex items-center justify-center gap-2 py-16 text-xs text-muted-foreground">
                    <Loader2Icon className="size-4 animate-spin" />
                    Loading transcript…
                  </div>
                ) : windowedMessages.length === 0 && !streamingMessages ? (
                  <div className="py-16 text-center text-xs text-muted-foreground">
                    {normalizedMessages.length > 0
                      ? "All loaded turns are hidden by your Thinking/Tools toggles."
                      : "No messages returned for this thread yet."}
                  </div>
                ) : (
                  <div className="mx-auto flex max-w-4xl flex-col gap-3">
                    {hiddenEarlierCount > 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border/75 bg-muted/35 px-3 py-2 text-[11px] text-muted-foreground">
                        <span>
                          Showing latest{" "}
                          <strong className="font-semibold text-foreground">
                            {windowedMessages.length.toLocaleString()}
                          </strong>{" "}
                          of{" "}
                          <strong className="font-semibold text-foreground">
                            {displayableMessages.length.toLocaleString()}
                          </strong>{" "}
                          turns ({rawMessages.length.toLocaleString()} raw msgs loaded)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setVisibleTurnLimit((n) => n + LOAD_EARLIER_STEP)
                            }
                            className="rounded-md border border-border/80 bg-background px-2 py-0.5 text-[10.5px] font-medium text-foreground hover:bg-accent"
                          >
                            +{Math.min(LOAD_EARLIER_STEP, hiddenEarlierCount)} earlier
                          </button>
                          <button
                            type="button"
                            onClick={() => setVisibleTurnLimit(displayableMessages.length)}
                            className="rounded-md border border-border/80 bg-background px-2 py-0.5 text-[10.5px] font-medium text-foreground hover:bg-accent"
                          >
                            Show all
                          </button>
                        </div>
                      </div>
                    ) : null}

                    {windowedMessages.map((msg) => (
                      <MessageBubble
                        key={`${msg.id}:${msg.version ?? 0}`}
                        message={msg}
                        showThinking={showThinking}
                        showTools={showTools}
                      />
                    ))}

                    {streamingMessages ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/30 bg-sky-500/[0.06] px-3 py-2 text-[11px] text-sky-700 dark:text-sky-300">
                        <span className="flex items-center gap-2">
                          <Loader2Icon className="size-3.5 animate-spin shrink-0" />
                          Loading full transcript… {rawMessages.length.toLocaleString()}
                          {typeof activeThread?.stats?.messageCount === "number" &&
                          activeThread.stats.messageCount > rawMessages.length
                            ? ` / ${activeThread.stats.messageCount.toLocaleString()}`
                            : ""}{" "}
                          msgs
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            activeStreamAbortRef.current?.abort();
                            setStreamingMessages(false);
                          }}
                          className="rounded-md border border-sky-500/40 bg-background/70 px-2 py-0.5 text-[10.5px] font-medium hover:bg-sky-500/15"
                        >
                          Pause
                        </button>
                      </div>
                    ) : messagesNextCursor ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200">
                        <span>
                          Loaded {rawMessages.length.toLocaleString()} messages so far — more pages available.
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            if (!selectedThreadId) return;
                            const ctrl = new AbortController();
                            activeStreamAbortRef.current = ctrl;
                            void loadThreadDetail(selectedThreadId, {
                              resumeCursor: messagesNextCursor,
                              signal: ctrl.signal,
                            });
                          }}
                          className="rounded-md border border-amber-500/50 bg-amber-500/20 px-2.5 py-0.5 text-[10.5px] font-semibold hover:bg-amber-500/30"
                        >
                          Continue loading
                        </button>
                      </div>
                    ) : null}

                    {activeThread?.agentState?.state === "working" ? (
                      <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/[0.06] px-3.5 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                        <Loader2Icon className="size-3.5 animate-spin" />
                        <span>
                          Amp is working…{" "}
                          {config.autoPoll
                            ? `polling every ${config.pollWorkingSec}s`
                            : "click Refresh to update"}
                        </span>
                      </div>
                    ) : activeThread?.agentState?.state === "awaiting_approval" ? (
                      <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-800 dark:text-amber-200">
                        <span className="flex items-center gap-2">
                          <ShieldAlertIcon className="size-4 shrink-0" />
                          Amp is waiting for tool approval.
                        </span>
                        <a
                          href={ampThreadWebUrl(config.baseUrl, selectedThreadId)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-500/45 bg-amber-500/20 px-2.5 py-1 text-[11px] font-semibold hover:bg-amber-500/30"
                        >
                          Approve in Amp
                          <ArrowUpRightIcon className="size-3" />
                        </a>
                      </div>
                    ) : null}
                  </div>
                )}
              </div>

              {!isAtBottom && normalizedMessages.length > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setIsAtBottom(true);
                    scrollContainerRef.current?.scrollTo({
                      top: scrollContainerRef.current.scrollHeight,
                      behavior: "smooth",
                    });
                  }}
                  className="absolute right-6 bottom-28 z-20 inline-flex items-center gap-1 rounded-full border border-border/80 bg-card/95 px-2.5 py-1 text-[11px] font-medium text-foreground shadow-md hover:bg-accent"
                >
                  <ArrowDownIcon className="size-3" />
                  Latest
                </button>
              ) : null}

              {/* Interactive Reply / Steer Composer */}
              <div className="shrink-0 border-t border-border/75 bg-card/70 px-4 py-2.5">
                <div className="mx-auto max-w-4xl space-y-2">
                  {replyError ? (
                    <div className="flex items-start justify-between gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 px-2.5 py-1.5 text-[11px] text-rose-700 dark:text-rose-300">
                      <span className="break-words">{replyError}</span>
                      <a
                        href={ampThreadWebUrl(config.baseUrl, selectedThreadId)}
                        target="_blank"
                        rel="noreferrer"
                        className="shrink-0 font-medium underline"
                      >
                        Open in Amp ↗
                      </a>
                    </div>
                  ) : null}

                  {replyAttachments.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5">
                      {replyAttachments.map((att, idx) => (
                        <span
                          key={`${att.url}-${idx}`}
                          className="inline-flex items-center gap-1 rounded-full border border-border/70 bg-muted/50 px-2 py-0.5 text-[10.5px]"
                        >
                          <PaperclipIcon className="size-2.5" />
                          {att.filename ?? "attachment"}
                          <button
                            type="button"
                            onClick={() =>
                              setReplyAttachments((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="ml-0.5 text-muted-foreground hover:text-foreground"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {caps.canWriteThreads ? (
                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            void handleSendReply();
                          }
                        }}
                        placeholder={
                          activeThread?.agentState?.state === "working"
                            ? "Send a queued follow-up (or toggle Steer to interrupt mid-turn)… (Ctrl/⌘+Enter)"
                            : "Send a follow-up message to this Amp orb thread or Space… (Ctrl/⌘+Enter)"
                        }
                        className="min-h-[46px] flex-1 resize-y rounded-xl border border-border/80 bg-background px-3 py-2 text-xs leading-relaxed text-foreground placeholder:text-muted-foreground/65 focus:border-orange-500/60 focus:outline-none"
                      />

                      <div className="flex flex-col items-end gap-1.5">
                        <div className="flex items-center gap-1">
                          <label
                            className="inline-flex cursor-pointer items-center rounded-lg border border-border/75 bg-background p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                            title="Upload attachment"
                          >
                            {uploadingReplyFile ? (
                              <Loader2Icon className="size-3.5 animate-spin" />
                            ) : (
                              <PaperclipIcon className="size-3.5" />
                            )}
                            <input
                              type="file"
                              multiple
                              className="hidden"
                              onChange={(e) => {
                                void handleReplyFiles(e.target.files);
                                e.target.value = "";
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => setReplySteer((v) => !v)}
                            className={cn(
                              "rounded-lg border px-2 py-1 text-[10.5px] font-medium transition-colors",
                              replySteer
                                ? "border-amber-500/50 bg-amber-500/18 text-amber-700 dark:text-amber-300"
                                : "border-border/75 bg-background text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                            title="When enabled, sends steer: true so Amp receives the message mid-turn instead of queuing"
                          >
                            Steer
                          </button>

                          <button
                            type="button"
                            disabled={sendingReply || uploadingReplyFile || !replyText.trim()}
                            onClick={() => void handleSendReply()}
                            className="inline-flex items-center gap-1 rounded-lg bg-orange-500 px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-orange-600 disabled:opacity-50"
                          >
                            {sendingReply ? (
                              <Loader2Icon className="size-3.5 animate-spin" />
                            ) : (
                              <SendIcon className="size-3.5" />
                            )}
                            Send
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between gap-2 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
                      <span>
                        Read-only token ({actor?.type === "m2m" ? "M2M clients cannot post messages" : "add amp.api:threads:write scope to reply or start threads"}).
                      </span>
                      <button
                        type="button"
                        onClick={() => setSettingsOpen(true)}
                        className="shrink-0 font-medium text-orange-600 hover:underline dark:text-orange-400"
                      >
                        Update token
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Settings Modal */}
      {settingsOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSettingsOpen(false)}
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-lg">
            <AmpSettingsPanel
              config={config}
              actor={actor}
              isModal={true}
              onSave={(saved, identity) => {
                setConfig(saved);
                setActor(identity);
                setSettingsOpen(false);
              }}
              onClear={() => {
                setConfig(loadAmpLocalConfig());
                setActor(null);
                setSettingsOpen(false);
              }}
              onClose={() => setSettingsOpen(false)}
            />
          </div>
        </div>
      ) : null}

      {/* New Orb Thread Modal */}
      {newThreadOpen ? (
        <NewAmpThreadModal
          config={config}
          onCreated={(threadId) => {
            setNewThreadOpen(false);
            setJustPostedUntilMs(Date.now() + 90_000);
            handleSelectThread(threadId);
            void fetchThreadList(config, actor, { silent: true });
          }}
          onClose={() => setNewThreadOpen(false)}
        />
      ) : null}
    </div>
  );
}
