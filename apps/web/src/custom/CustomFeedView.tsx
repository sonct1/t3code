import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import {
  AuthOrchestrationOperateScope,
  type EnvironmentId,
  type ProviderApprovalDecision,
  type RuntimeRequestId,
  type ThreadId,
} from "@t3tools/contracts";
import { useRouter } from "@tanstack/react-router";
import * as Option from "effect/Option";
import {
  ArchiveIcon,
  ArrowRightLeftIcon,
  ArrowUpIcon,
  ArrowUpRightIcon,
  BotIcon,
  CheckCircle2Icon,
  CheckIcon,
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  ExternalLinkIcon,
  FileIcon,
  FilterIcon,
  FolderInputIcon,
  GitBranchIcon,
  MailOpenIcon,
  Maximize2Icon,
  MoreVerticalIcon,
  PanelLeftIcon,
  PanelTopIcon,
  PinIcon,
  PlusIcon,
  RotateCcwIcon,
  SendIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";

import { dispatchCommandPalette } from "../commandPaletteStore";
import type {
  ComposerFileAttachment,
  ComposerImageAttachment,
} from "../composerDraftStore";
import { ApprovalText } from "../components/chat/ApprovalText";
import { prepareTurnAttachments } from "../components/chat/chatViewSend";
import { ComposerPendingApprovalActions } from "../components/chat/ComposerPendingApprovalActions";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { useSidebar } from "../components/ui/sidebar";
import { useThreadActions } from "../hooks/useThreadActions";
import { startAttachmentUpload } from "../lib/attachmentUploadQueue";
import { cn, newMessageId, randomUUID } from "../lib/utils";
import { useEnvironmentScope } from "../state/session";
import { openThreadHandoffDialog } from "../state/threadHandoff";
import { popOutThread } from "../threadPopoutActions";
import { useMessages } from "gt-react";
import {
  environmentThreadDetails,
  threadEnvironment,
  useEnvironmentThread,
} from "../state/threads";
import { useAtomCommand } from "../state/use-atom-command";
import {
  expandGroupFilterIds,
  matchesTimeWindow,
} from "./filterUtils";
import { MultiSelectDropdown } from "./MultiSelectDropdown";
import type {
  CustomThreadItem,
  CustomThreadStatus,
  FeedPresetTab,
  TimeWindowFilter,
} from "./types";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

const FEED_TABS: Array<{ id: FeedPresetTab; label: string }> = [
  { id: "forYou", label: "For You" },
  { id: "needsYou", label: "Needs you" },
  { id: "working", label: "Working" },
  { id: "idle", label: "Idle" },
  { id: "all", label: "All" },
];

const TIME_PRESETS: Array<{ value: TimeWindowFilter; label: string }> = [
  { value: "all", label: "Any" },
  { value: "1h", label: "1h" },
  { value: "6h", label: "6h" },
  { value: "24h", label: "24h" },
  { value: "7d", label: "7d" },
];

function formatAge(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

function summarizeLatestText(raw: string): { text: string; truncated: boolean } {
  const cleaned = raw.replace(/\r\n/g, "\n").trim();
  const limit = 420;
  if (cleaned.length <= limit) return { text: cleaned, truncated: false };
  return { text: `${cleaned.slice(0, limit).trimEnd()}…`, truncated: true };
}

interface ActiveFeedCardProps {
  thread: CustomThreadItem;
  groupName: string | null;
  groupColor: string | null;
  onOpenChat: (thread: CustomThreadItem) => void;
  onOpenSpace: (groupId: string) => void;
  groupId: string | null;
  onSettleAndNext: (thread: CustomThreadItem) => void;
  onArchiveAndNext: (thread: CustomThreadItem) => void;
  replyInputRef: React.RefObject<HTMLInputElement | null>;
}

function ActiveFeedCard({
  thread,
  groupName,
  groupColor,
  groupId,
  onOpenChat,
  onOpenSpace,
  onSettleAndNext,
  onArchiveAndNext,
  replyInputRef,
}: ActiveFeedCardProps) {
  const envId = thread.environmentId as EnvironmentId;
  const threadId = thread.id as ThreadId;
  const ref = useMemo(() => scopeThreadRef(envId, threadId), [envId, threadId]);

  const canOperate = useEnvironmentScope(envId, AuthOrchestrationOperateScope);
  const providerEntriesByEnv = useAtomValue(sidebarProviderEntriesAtom);
  const pending = useAtomValue(environmentThreadDetails.pendingRequestsAtom(ref));
  const threadDetail = useEnvironmentThread(thread.isDemo ? null : envId, thread.isDemo ? null : threadId);

  const respondApproval = useAtomCommand(threadEnvironment.respondToApproval, {
    reportFailure: false,
  });
  const m = useMessages();
  const respondUserInput = useAtomCommand(threadEnvironment.respondToUserInput, {
    reportFailure: false,
  });
  const startTurn = useAtomCommand(threadEnvironment.startTurn, { reportFailure: false });

  const [expandedText, setExpandedText] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [stagedAttachments, setStagedAttachments] = useState<
    Array<ComposerImageAttachment | ComposerFileAttachment>
  >([]);
  const [sending, setSending] = useState(false);
  const [receipt, setReceipt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [customAnswer, setCustomAnswer] = useState("");
  const [showCustomAnswer, setShowCustomAnswer] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [groupSubmenuOpen, setGroupSubmenuOpen] = useState(false);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const groups = useCustomWorkspaceStore((s) => s.groups);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const assignThreadToGroup = useCustomWorkspaceStore((s) => s.assignThreadToGroup);
  const togglePinOverride = useCustomWorkspaceStore((s) => s.togglePinOverride);
  const {
    pinThread,
    unpinThread,
    unsettleThread,
    markThreadUnread,
    deleteThread,
  } = useThreadActions();

  // Reset per-card ephemeral state when switching cards
  useEffect(() => {
    setExpandedText(false);
    setReplyText("");
    setStagedAttachments((prev) => {
      for (const att of prev) {
        if (att.type === "image") URL.revokeObjectURL(att.previewUrl);
      }
      return [];
    });
    setReceipt(null);
    setError(null);
    setCustomAnswer("");
    setShowCustomAnswer(false);
    setMoreMenuOpen(false);
    setGroupSubmenuOpen(false);
  }, [thread.key]);

  const addFilesToReply = (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    const next: Array<ComposerImageAttachment | ComposerFileAttachment> = [];
    for (const file of list) {
      const id = `feed-att-${randomUUID()}`;
      const mimeType = file.type || "application/octet-stream";
      if (mimeType.startsWith("image/")) {
        const att: ComposerImageAttachment = {
          type: "image",
          id,
          name: file.name || "image.png",
          mimeType,
          sizeBytes: file.size,
          previewUrl: URL.createObjectURL(file),
          file,
        };
        next.push(att);
        if (!thread.isDemo) {
          startAttachmentUpload({ environmentId: envId, image: att, draftTarget: ref });
        }
      } else {
        const att: ComposerFileAttachment = {
          type: "file",
          id,
          name: file.name || "file",
          mimeType,
          sizeBytes: file.size,
          file,
        };
        next.push(att);
        if (!thread.isDemo) {
          startAttachmentUpload({ environmentId: envId, image: att, draftTarget: ref });
        }
      }
    }
    setStagedAttachments((prev) => [...prev, ...next]);
  };

  const removeStagedAttachment = (id: string) => {
    setStagedAttachments((prev) => {
      const target = prev.find((a) => a.id === id);
      if (target && target.type === "image") URL.revokeObjectURL(target.previewUrl);
      return prev.filter((a) => a.id !== id);
    });
  };

  useEffect(() => {
    if (!moreMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
        setGroupSubmenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onPointerDown);
    return () => window.removeEventListener("mousedown", onPointerDown);
  }, [moreMenuOpen]);

  const providerEntry = useMemo(() => {
    const envMap = providerEntriesByEnv.get(envId);
    if (!envMap || !thread.providerInstanceId) return null;
    return envMap.get(thread.providerInstanceId as never) ?? null;
  }, [providerEntriesByEnv, envId, thread.providerInstanceId]);

  const projection = Option.isSome(threadDetail.data) ? threadDetail.data.value : null;

  const visibleMessages = useMemo(() => {
    if (!projection) return [];
    return projection.messages.filter((m) => m.text.trim().length > 0);
  }, [projection]);

  const latestUpdate = useMemo(() => {
    for (let i = visibleMessages.length - 1; i >= 0; i--) {
      const msg = visibleMessages[i];
      if (msg && msg.role === "assistant") {
        return msg.text.trim();
      }
    }
    return null;
  }, [visibleMessages]);

  const latestUserPrompt = useMemo(() => {
    for (let i = visibleMessages.length - 1; i >= 0; i--) {
      const msg = visibleMessages[i];
      if (msg && msg.role === "user") {
        return msg.text.trim();
      }
    }
    return null;
  }, [visibleMessages]);

  const approval = pending?.approvals[0] ?? null;
  const userInput = !approval ? (pending?.userInputs[0] ?? null) : null;
  const firstQuestion = userInput?.questions[0] ?? null;
  const isSingleQuestion = userInput ? userInput.questions.length === 1 : false;

  const statusMeta = approval
    ? { label: "Needs approval", cls: "bg-amber-500/15 text-amber-400 border-amber-500/30" }
    : userInput
      ? { label: "Question", cls: "bg-sky-500/15 text-sky-400 border-sky-500/30" }
      : thread.status === "working"
        ? { label: "Working", cls: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30" }
        : thread.status === "settled"
          ? { label: "Settled", cls: "bg-muted text-muted-foreground border-border" }
          : { label: "Review", cls: "bg-indigo-500/15 text-indigo-400 border-indigo-500/30" };

  const providerLabel = providerEntry?.displayName ?? thread.providerInstanceId ?? "Agent";

  const handleApproval = async (
    requestId: RuntimeRequestId,
    decision: ProviderApprovalDecision,
  ) => {
    if (!canOperate || sending) return;
    setSending(true);
    setError(null);
    const result = await respondApproval({
      environmentId: envId,
      input: { threadId, requestId, decision },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const f = squashAtomCommandFailure(result);
      setError(f instanceof Error ? f.message : "Failed to submit approval.");
    } else if (result._tag === "Success") {
      setReceipt(
        decision === "decline"
          ? "Declined — sent to agent"
          : decision === "acceptForSession"
            ? "Always allowed — sent to agent"
            : "Approved — sent to agent",
      );
    }
    setSending(false);
    return result;
  };

  const handleAnswer = async (questionId: string, answer: string) => {
    if (!userInput || !canOperate || sending || !answer.trim()) return;
    setSending(true);
    setError(null);
    const result = await respondUserInput({
      environmentId: envId,
      input: {
        threadId,
        requestId: userInput.requestId,
        answers: { [questionId]: answer.trim() },
      },
    });
    if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
      const f = squashAtomCommandFailure(result);
      setError(f instanceof Error ? f.message : "Failed to submit answer.");
    } else if (result._tag === "Success") {
      setReceipt(`Answered: ${answer.trim()}`);
    }
    setSending(false);
  };

  const handleSendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if ((!trimmed && stagedAttachments.length === 0) || !canOperate || sending || thread.isDemo) {
      return;
    }
    setSending(true);
    setError(null);
    try {
      const preparedAttachments =
        stagedAttachments.length > 0
          ? await prepareTurnAttachments({
              environmentId: envId,
              attachments: stagedAttachments,
              usesAttachmentUploads: true,
              draftTarget: ref,
            })
          : [];
      const result = await startTurn({
        environmentId: envId,
        input: {
          threadId,
          message: {
            messageId: newMessageId(),
            role: "user",
            text: trimmed,
            attachments: preparedAttachments,
          },
          runtimeMode: projection?.thread.runtimeMode ?? "auto",
          interactionMode: projection?.thread.interactionMode ?? "default",
          createdAt: new Date().toISOString(),
        },
      });
      if (result._tag === "Failure" && !isAtomCommandInterrupted(result)) {
        const f = squashAtomCommandFailure(result);
        setError(f instanceof Error ? f.message : "Failed to send reply.");
      } else if (result._tag === "Success") {
        setReplyText("");
        setStagedAttachments((prev) => {
          for (const att of prev) {
            if (att.type === "image") URL.revokeObjectURL(att.previewUrl);
          }
          return [];
        });
        setReceipt(
          preparedAttachments.length > 0
            ? `Sent reply + ${preparedAttachments.length} attachment${preparedAttachments.length === 1 ? "" : "s"} to ${providerLabel}`
            : `Sent reply to ${providerLabel}`,
        );
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to prepare attachment.");
    }
    setSending(false);
  };

  const summaryBlock = latestUpdate ? summarizeLatestText(latestUpdate) : null;
  const canExpandThread =
    Boolean(summaryBlock?.truncated) || visibleMessages.length > 1;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Main Card + Right-side Reels Rail */}
      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_48px] sm:grid-cols-[minmax(0,1fr)_56px] gap-2 sm:gap-2.5 overflow-y-auto px-3 sm:px-4 py-3 sm:py-3.5">
        {/* Left: Update surface + Identity */}
        <div className="flex min-w-0 flex-col justify-between gap-3 sm:gap-4">
          {/* Update / Approval / Question Box — Glasshouse hairline + tinted header band */}
          <div className="min-w-0 overflow-hidden rounded-xl border border-border/55 bg-card/90 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-border/45 bg-secondary/25 px-3.5 py-2 text-[10px] font-medium tracking-[0.06em] text-muted-foreground uppercase">
              <span>
                {approval
                  ? "Live approval · command"
                  : userInput
                    ? "Live question · waiting on you"
                    : thread.status === "working"
                      ? "Running now · latest update"
                      : "Latest update"}
              </span>
              <span className="truncate font-mono text-[10px] font-normal normal-case tracking-normal text-muted-foreground/90">
                {providerLabel}
                {thread.modelSlug ? ` · ${thread.modelSlug}` : ""}
              </span>
            </div>
            <div className="space-y-2.5 p-3.5">

            {approval ? (
              <div className="space-y-2.5">
                <div className="max-h-32 overflow-auto rounded-lg border border-border/70 bg-muted/50 px-3 py-2 font-mono text-[11.5px] text-foreground">
                  <ApprovalText text={approval.detail || approval.requestKind} />
                </div>
                {approval.reason ? (
                  <p className="text-[11.5px] text-muted-foreground">{approval.reason}</p>
                ) : null}
                {!receipt ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <ComposerPendingApprovalActions
                      environmentId={envId}
                      requestId={approval.requestId}
                      isResponding={sending}
                      canRespond={approval.responseCapability === "live"}
                      disabled={!canOperate}
                      options={approval.options}
                      onRespondToApproval={handleApproval}
                    />
                  </div>
                ) : null}
              </div>
            ) : userInput && firstQuestion ? (
              <div className="space-y-2.5">
                <p className="text-[12.5px] leading-relaxed text-foreground">
                  {firstQuestion.question}
                </p>
                {!isSingleQuestion ? (
                  <p className="text-[11px] text-muted-foreground">
                    +{userInput.questions.length - 1} more question
                    {userInput.questions.length - 1 === 1 ? "" : "s"} — tap Open to answer all
                  </p>
                ) : !receipt ? (
                  <div className="space-y-2">
                    <div className="flex flex-wrap gap-1.5">
                      {firstQuestion.options.map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          disabled={!canOperate || sending || userInput.responseCapability === "not_resumable"}
                          onClick={() => void handleAnswer(firstQuestion.id, opt.label)}
                          className="rounded-lg border border-border bg-secondary/70 px-2.5 py-1.5 text-[11.5px] font-medium text-foreground transition-colors hover:bg-accent disabled:opacity-50"
                          title={opt.description}
                        >
                          {opt.label}
                        </button>
                      ))}
                      {firstQuestion.allowCustomAnswer !== false ? (
                        <button
                          type="button"
                          onClick={() => setShowCustomAnswer((v) => !v)}
                          className="rounded-lg border border-border/70 px-2.5 py-1.5 text-[11.5px] text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          Other…
                        </button>
                      ) : null}
                    </div>
                    {showCustomAnswer ? (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={customAnswer}
                          onChange={(e) => setCustomAnswer(e.target.value)}
                          placeholder="Type your answer…"
                          className="h-8 flex-1 rounded-lg border border-border bg-background px-2.5 text-[12px] text-foreground outline-none focus:border-ring"
                        />
                        <button
                          type="button"
                          disabled={!customAnswer.trim() || sending}
                          onClick={() => void handleAnswer(firstQuestion.id, customAnswer)}
                          className="h-8 rounded-lg bg-primary px-3 text-[11.5px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-50"
                        >
                          Send
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : expandedText && visibleMessages.length > 0 ? (
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10.5px] font-medium text-muted-foreground">
                    Full thread ({visibleMessages.length}{" "}
                    {visibleMessages.length === 1 ? "message" : "messages"})
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpandedText(false)}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Show less
                  </button>
                </div>
                <div className="space-y-2">
                  {visibleMessages.map((m, idx) => (
                    <div
                      key={m.id ?? idx}
                      className={cn(
                        "rounded-lg border px-2.5 py-2 text-[12px] leading-relaxed",
                        m.role === "user"
                          ? "border-primary/25 bg-primary/10 text-foreground"
                          : "border-border/70 bg-secondary/40 text-foreground/95",
                      )}
                    >
                      <div className="mb-0.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                        {m.role === "user" ? "You" : providerLabel}
                      </div>
                      <p className="break-words whitespace-pre-wrap">{m.text.trim()}</p>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => setExpandedText(false)}
                  className="text-[11px] font-medium text-primary hover:underline"
                >
                  Show less
                </button>
              </div>
            ) : summaryBlock ? (
              <div className="space-y-1.5">
                <p className="break-words whitespace-pre-wrap text-[12px] sm:text-[12.5px] leading-relaxed text-foreground/95">
                  {summaryBlock.text}
                </p>
                {canExpandThread ? (
                  <button
                    type="button"
                    onClick={() => setExpandedText(true)}
                    className="text-[11px] font-medium text-primary hover:underline"
                  >
                    Show more{visibleMessages.length > 1 ? ` · full thread (${visibleMessages.length})` : ""}
                  </button>
                ) : null}
              </div>
            ) : (
              <div className="space-y-1">
                <p className="text-[12px] text-muted-foreground">
                  {Option.isNone(threadDetail.data)
                    ? "Loading latest update…"
                    : latestUserPrompt
                      ? `Last prompt: "${latestUserPrompt.slice(0, 180)}${latestUserPrompt.length > 180 ? "…" : ""}"`
                      : "No assistant summary yet — tap Open to inspect the thread."}
                </p>
              </div>
            )}

            {receipt ? (
              <p className="inline-flex items-center gap-1.5 text-[11.5px] font-medium text-emerald-500">
                <CheckCircle2Icon className="size-3.5" />
                {receipt}
              </p>
            ) : null}
            {error ? (
              <p role="alert" className="text-[11.5px] text-destructive">
                {error}
              </p>
            ) : null}
            </div>
          </div>

          {/* Bottom-left Identity Block */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
              <span className="font-semibold tracking-[-0.01em] text-foreground">
                @{thread.environmentLabel}
              </span>
              <span
                className={cn(
                  "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                  statusMeta.cls,
                )}
              >
                {statusMeta.label}
              </span>
              <span className="font-mono text-[10.5px] text-muted-foreground tabular-nums">
                {formatAge(thread.updatedAtMs)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11.5px] text-muted-foreground">
              <span>{thread.projectName}</span>
              {groupName && groupId ? (
                <>
                  <span>·</span>
                  <button
                    type="button"
                    onClick={() => onOpenSpace(groupId)}
                    className="inline-flex items-center gap-1 text-foreground/75 transition-colors hover:text-foreground"
                  >
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: groupColor ?? "#0284c7" }}
                    />
                    {groupName}
                  </button>
                </>
              ) : null}
            </div>

            <h2
              className="break-words text-[18px] sm:text-[20px] leading-[1.25] font-normal tracking-[-0.02em] text-foreground"
              style={{ fontFamily: 'Georgia, "Iowan Old Style", "Newsreader", serif' }}
            >
              {thread.title}
            </h2>

            {thread.branch ? (
              <span className="inline-flex max-w-full items-center gap-1 rounded-full border border-border bg-secondary/70 px-2.5 py-0.5 font-mono text-[10px] sm:text-[10.5px] text-foreground/85">
                <GitBranchIcon className="size-3 shrink-0 text-muted-foreground" />
                <span className="truncate">{thread.branch}</span>
              </span>
            ) : null}
          </div>
        </div>

        {/* Right: Reels-style Thumb Action Rail */}
        <div className="flex flex-col items-center justify-between gap-2 pb-1">
          {/* Top-right 3-dot context menu */}
          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => {
                setMoreMenuOpen((v) => !v);
                setGroupSubmenuOpen(false);
              }}
              className={cn(
                "flex size-8 sm:size-9 items-center justify-center rounded-full border bg-card text-foreground shadow-xs transition-colors hover:border-ring hover:bg-accent",
                moreMenuOpen ? "border-primary/60 bg-primary/15 text-primary" : "border-border",
              )}
              title="More thread actions (Copy ID, Pin, Move, Handoff, Delete)"
              aria-label="More thread actions"
            >
              <MoreVerticalIcon className="size-4" />
            </button>

            {moreMenuOpen ? (
              <div className="absolute top-10 right-0 z-50 max-h-[65vh] w-52 overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-[11.5px] text-popover-foreground shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    openTab(thread.key);
                    setMoreMenuOpen(false);
                    onOpenChat(thread);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <PanelTopIcon className="size-3.5 text-muted-foreground" />
                  Open in Tab
                </button>
                {!thread.isDemo ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      popOutThread(ref, m);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                  >
                    <ExternalLinkIcon className="size-3.5 text-muted-foreground" />
                    Open in Popout
                  </button>
                ) : null}

                <div className="my-1 h-px bg-border/70" />

                <button
                  type="button"
                  onClick={() => {
                    togglePinOverride(thread.key, thread.pinned);
                    if (!thread.isDemo) {
                      if (thread.pinned) void unpinThread(ref);
                      else void pinThread(ref);
                    }
                    setReceipt(thread.pinned ? "Unpinned" : "Pinned");
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <PinIcon className="size-3.5 text-muted-foreground" />
                  {thread.pinned ? "Unpin thread" : "Pin thread"}
                </button>

                {!thread.isDemo ? (
                  <button
                    type="button"
                    onClick={() => {
                      void markThreadUnread(ref);
                      setReceipt("Marked unread");
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                  >
                    <MailOpenIcon className="size-3.5 text-muted-foreground" />
                    Mark unread
                  </button>
                ) : null}

                {thread.status === "settled" && !thread.isDemo ? (
                  <button
                    type="button"
                    onClick={() => {
                      void unsettleThread(ref);
                      setReceipt("Moved back to active");
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                  >
                    <CheckCircle2Icon className="size-3.5 text-muted-foreground" />
                    Unsettle thread
                  </button>
                ) : null}

                <button
                  type="button"
                  onClick={() => setGroupSubmenuOpen((v) => !v)}
                  className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderInputIcon className="size-3.5 text-muted-foreground" />
                    Move to Group
                  </span>
                  <ChevronDownIcon
                    className={cn(
                      "size-3 text-muted-foreground transition-transform",
                      groupSubmenuOpen && "rotate-180",
                    )}
                  />
                </button>
                {groupSubmenuOpen ? (
                  <div className="my-1 ml-2 space-y-0.5 border-l border-border pl-2">
                    {groups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => {
                          assignThreadToGroup(thread.key, g.id);
                          setReceipt(`Moved to ${g.name}`);
                          setMoreMenuOpen(false);
                          setGroupSubmenuOpen(false);
                        }}
                        className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] hover:bg-accent"
                      >
                        <span
                          className="size-2 shrink-0 rounded-full"
                          style={{ backgroundColor: g.color }}
                        />
                        <span className="truncate">{g.name}</span>
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        assignThreadToGroup(thread.key, null);
                        setReceipt("Moved to Ungrouped");
                        setMoreMenuOpen(false);
                        setGroupSubmenuOpen(false);
                      }}
                      className="flex w-full items-center gap-1.5 rounded px-1.5 py-1 text-left text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      Ungrouped
                    </button>
                  </div>
                ) : null}

                {!thread.isDemo ? (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreMenuOpen(false);
                      openThreadHandoffDialog(ref);
                    }}
                    className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                  >
                    <ArrowRightLeftIcon className="size-3.5 text-muted-foreground" />
                    Handoff thread…
                  </button>
                ) : null}

                <div className="my-1 h-px bg-border/70" />

                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(thread.id);
                    setReceipt("Copied thread ID");
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <CopyIcon className="size-3.5 text-muted-foreground" />
                  Copy thread ID
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(
                      `threadId: ${thread.id} | environmentId: ${thread.environmentId}`,
                    );
                    setReceipt("Copied thread + env ref");
                    setMoreMenuOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  <CopyIcon className="size-3.5 text-muted-foreground" />
                  Copy thread + env ref
                </button>

                {!thread.isDemo ? (
                  <>
                    <div className="my-1 h-px bg-border/70" />
                    <button
                      type="button"
                      onClick={() => {
                        setMoreMenuOpen(false);
                        void deleteThread(ref);
                      }}
                      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-destructive hover:bg-destructive/15"
                    >
                      <Trash2Icon className="size-3.5" />
                      Delete thread
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="flex flex-col items-center gap-2.5 sm:gap-3">
          <div className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenChat(thread)}
              className="flex size-9 sm:size-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-xs transition-transform hover:-translate-y-0.5 hover:border-ring hover:bg-accent"
              title="Expand full T3 thread (o)"
            >
              <Maximize2Icon className="size-3.5 sm:size-4" />
            </button>
            <span className="text-[9.5px] font-medium text-muted-foreground">Expand</span>
          </div>

          <div className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => onOpenChat(thread)}
              className="relative flex size-9 sm:size-10 items-center justify-center rounded-full border-2 border-ring/60 bg-card text-foreground shadow-xs transition-transform hover:-translate-y-0.5 hover:border-ring hover:bg-accent"
              title={`Open in ${providerLabel}${thread.modelSlug ? ` (${thread.modelSlug})` : ""}`}
            >
              {providerEntry ? (
                <ProviderInstanceIcon
                  driverKind={providerEntry.driverKind}
                  displayName={providerEntry.displayName}
                  accentColor={providerEntry.accentColor}
                  acpRegistryAgentId={providerEntry.acpRegistryAgentId}
                  acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
                  className="size-4 sm:size-5"
                />
              ) : (
                <BotIcon className="size-4 text-primary" />
              )}
              <span className="absolute -right-0.5 -bottom-0.5 flex size-4 items-center justify-center rounded-full border border-background bg-primary text-primary-foreground">
                <ArrowUpRightIcon className="size-2.5" />
              </span>
            </button>
            <span className="text-[9.5px] font-medium text-muted-foreground">Open</span>
          </div>

          {thread.status !== "settled" ? (
            <div className="flex flex-col items-center gap-0.5">
              <button
                type="button"
                onClick={() => onSettleAndNext(thread)}
                className="flex size-9 sm:size-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-xs transition-transform hover:-translate-y-0.5 hover:border-emerald-500/60 hover:bg-emerald-500/15 hover:text-emerald-400"
                title="Settle & next card (e)"
              >
                <CheckIcon className="size-3.5 sm:size-4" />
              </button>
              <span className="text-[9.5px] font-medium text-muted-foreground">Settle</span>
            </div>
          ) : null}

          <div className="flex flex-col items-center gap-0.5">
            <button
              type="button"
              onClick={() => onArchiveAndNext(thread)}
              className="flex size-9 sm:size-10 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-xs transition-transform hover:-translate-y-0.5 hover:border-amber-500/60 hover:bg-amber-500/15 hover:text-amber-400"
              title="Archive & next card (a)"
            >
              <ArchiveIcon className="size-3.5 sm:size-4" />
            </button>
            <span className="text-[9.5px] font-medium text-muted-foreground">Archive</span>
          </div>
          </div>
        </div>
      </div>

      {/* Bottom Sticky Inline Reply Composer + Attachment Picker */}
      <form
        onSubmit={(e) => void handleSendReply(e)}
        className="flex shrink-0 flex-col gap-1.5 border-t border-border bg-card px-2.5 sm:px-3.5 py-2"
      >
        {stagedAttachments.length > 0 ? (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {stagedAttachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-border bg-secondary/70 px-1.5 py-1 text-[10.5px] text-foreground"
              >
                {att.type === "image" ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="size-6 rounded object-cover"
                  />
                ) : (
                  <FileIcon className="size-3.5 shrink-0 text-muted-foreground" />
                )}
                <span className="max-w-28 truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => removeStagedAttachment(att.id)}
                  className="rounded-full p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                  aria-label={`Remove ${att.name}`}
                >
                  <XIcon className="size-3" />
                </button>
              </div>
            ))}
          </div>
        ) : null}

        <div className="flex items-center gap-1.5">
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => {
              if (e.target.files) addFilesToReply(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            disabled={!canOperate || sending || thread.isDemo}
            onClick={() => fileInputRef.current?.click()}
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/70 text-foreground transition-colors hover:bg-accent disabled:opacity-40"
            title="Attach image or file"
            aria-label="Attach image or file"
          >
            <PlusIcon className="size-4" />
          </button>
          <input
            ref={replyInputRef}
            type="text"
            value={replyText}
            onChange={(e) => setReplyText(e.target.value)}
            onPaste={(e) => {
              const pastedFiles = e.clipboardData?.files;
              if (pastedFiles && pastedFiles.length > 0) {
                e.preventDefault();
                addFilesToReply(pastedFiles);
              }
            }}
            disabled={!canOperate || sending || thread.isDemo}
            placeholder={
              canOperate
                ? `Reply to ${providerLabel} on ${thread.projectName}…`
                : `Read-only on @${thread.environmentLabel} — tap Open to inspect`
            }
            className="h-9 min-w-0 flex-1 rounded-full border border-border bg-secondary/70 px-3 text-[12px] text-foreground outline-none placeholder:text-muted-foreground focus:border-ring disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={
              (!replyText.trim() && stagedAttachments.length === 0) ||
              !canOperate ||
              sending ||
              thread.isDemo
            }
            className="flex size-9 shrink-0 items-center justify-center rounded-full bg-foreground text-background transition-opacity hover:opacity-90 disabled:opacity-35"
            title="Send reply"
          >
            {sending ? <SendIcon className="size-3.5 animate-pulse" /> : <ArrowUpIcon className="size-4" />}
          </button>
        </div>
      </form>
    </div>
  );
}

export function CustomFeedView() {
  const router = useRouter();
  const { toggleSidebar, isMobile } = useSidebar();
  const { settleThread, archiveThread } = useThreadActions();

  const feedTab = useCustomWorkspaceStore((s) => s.feedTab);
  const setFeedTab = useCustomWorkspaceStore((s) => s.setFeedTab);
  const feedFilters = useCustomWorkspaceStore((s) => s.feedFilters);
  const setFeedFilter = useCustomWorkspaceStore((s) => s.setFeedFilter);
  const toggleFeedArrayFilter = useCustomWorkspaceStore((s) => s.toggleFeedArrayFilter);
  const toggleFeedStatusFilter = useCustomWorkspaceStore((s) => s.toggleFeedStatusFilter);
  const setFeedCustomHours = useCustomWorkspaceStore((s) => s.setFeedCustomHours);
  const resetFeedFilters = useCustomWorkspaceStore((s) => s.resetFeedFilters);
  const feedSavedLenses = useCustomWorkspaceStore((s) => s.feedSavedLenses);
  const saveCurrentAsFeedLens = useCustomWorkspaceStore((s) => s.saveCurrentAsFeedLens);
  const applyFeedLens = useCustomWorkspaceStore((s) => s.applyFeedLens);
  const deleteFeedLens = useCustomWorkspaceStore((s) => s.deleteFeedLens);

  const groups = useCustomWorkspaceStore((s) => s.groups);
  const labels = useCustomWorkspaceStore((s) => s.labels);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openSpace = useCustomWorkspaceStore((s) => s.openSpace);
  const setPendingNewGroup = useCustomWorkspaceStore((s) => s.setPendingNewGroup);
  const setSelectedDemoThreadKey = useCustomWorkspaceStore((s) => s.setSelectedDemoThreadKey);

  const { environments, allThreads, groupOfThread, effectiveLabelsOfThread } =
    useCustomThreadsData();

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [newLensName, setNewLensName] = useState("");
  const [cardIndex, setCardIndex] = useState(0);
  const [dismissedKeys, setDismissedKeys] = useState<Set<string>>(new Set());
  const replyInputRef = useRef<HTMLInputElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);

  const projectOptions = useMemo(() => {
    const seen = new Map<string, string>();
    for (const t of allThreads) {
      if (!seen.has(t.projectId)) seen.set(t.projectId, t.projectName);
    }
    return Array.from(seen.entries())
      .map(([id, label]) => ({ id, label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [allThreads]);

  const deck = useMemo(() => {
    const expandedGroups =
      feedFilters.groupIds.length > 0
        ? new Set(expandGroupFilterIds(feedFilters.groupIds, groups))
        : null;
    const q = feedFilters.query.trim().toLowerCase();

    const matchesBase = (t: CustomThreadItem) => {
      if (dismissedKeys.has(t.key)) return false;
      if (t.status === "archived" && !feedFilters.statuses.includes("archived")) return false;
      if (
        feedFilters.environmentIds.length > 0 &&
        !feedFilters.environmentIds.includes(t.environmentId)
      ) {
        return false;
      }
      if (feedFilters.projectIds.length > 0 && !feedFilters.projectIds.includes(t.projectId)) {
        return false;
      }
      if (expandedGroups) {
        const gid = groupOfThread.get(t.key) ?? "ungrouped";
        if (!expandedGroups.has(gid)) return false;
      }
      if (feedFilters.labelIds.length > 0) {
        const tLabels = effectiveLabelsOfThread.get(t.key) ?? [];
        if (!feedFilters.labelIds.some((id) => tLabels.includes(id))) return false;
      }
      if (feedFilters.statuses.length > 0 && !feedFilters.statuses.includes(t.status)) {
        return false;
      }
      if (q && !`${t.title} ${t.projectName} ${t.environmentLabel}`.toLowerCase().includes(q)) {
        return false;
      }
      // Needs you & working always bypass the time cutoff so urgent items never disappear
      if (!t.hasPendingApproval && t.status !== "working") {
        if (
          !matchesTimeWindow(
            t.updatedAtMs,
            feedFilters.timeWindow,
            feedFilters.customHours,
            feedFilters.timeDirection,
          )
        ) {
          return false;
        }
      }
      return true;
    };

    const filtered = allThreads.filter(matchesBase);

    if (feedTab === "needsYou") {
      return filtered
        .filter((t) => t.hasPendingApproval)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }
    if (feedTab === "working") {
      return filtered
        .filter((t) => t.status === "working")
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }
    if (feedTab === "idle") {
      return filtered
        .filter((t) => t.status === "idle" && !t.hasPendingApproval)
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }
    if (feedTab === "all") {
      return filtered.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }

    // "forYou": Needs you -> Idle (ready for review) -> Working; excludes settled
    return filtered
      .filter((t) => t.status !== "settled" || t.hasPendingApproval)
      .sort((a, b) => {
        const rank = (t: CustomThreadItem) =>
          t.hasPendingApproval ? 0 : t.status === "idle" ? 1 : t.status === "working" ? 2 : 3;
        const dr = rank(a) - rank(b);
        if (dr !== 0) return dr;
        return b.updatedAtMs - a.updatedAtMs;
      });
  }, [allThreads, feedTab, feedFilters, groups, groupOfThread, effectiveLabelsOfThread, dismissedKeys]);

  const safeIndex = deck.length === 0 ? 0 : Math.min(cardIndex, deck.length - 1);
  const currentCard = deck[safeIndex] ?? null;

  const stepCard = (delta: number) => {
    if (deck.length <= 1) return;
    setCardIndex((prev) => (prev + delta + deck.length) % deck.length);
  };

  const openChat = (thread: CustomThreadItem) => {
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

  const settleAndNext = (thread: CustomThreadItem) => {
    setDismissedKeys((prev) => new Set(prev).add(thread.key));
    if (!thread.isDemo) {
      void settleThread(scopeThreadRef(thread.environmentId as EnvironmentId, thread.id as ThreadId));
    }
  };

  const archiveAndNext = (thread: CustomThreadItem) => {
    setDismissedKeys((prev) => new Set(prev).add(thread.key));
    if (!thread.isDemo) {
      void archiveThread(
        scopeThreadRef(thread.environmentId as EnvironmentId, thread.id as ThreadId),
      );
    }
  };

  // Keyboard navigation inside Feed: ArrowLeft/ArrowRight or k/j, e (settle), a (archive), o (open), r (reply)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isTyping) return;

      const lower = e.key.toLowerCase();
      if (lower === "j" || e.key === "ArrowRight") {
        e.preventDefault();
        stepCard(1);
      } else if (lower === "k" || e.key === "ArrowLeft") {
        e.preventDefault();
        stepCard(-1);
      } else if (lower === "e" && currentCard) {
        e.preventDefault();
        settleAndNext(currentCard);
      } else if (lower === "a" && currentCard) {
        e.preventDefault();
        archiveAndNext(currentCard);
      } else if (lower === "o" && currentCard) {
        e.preventDefault();
        openChat(currentCard);
      } else if (lower === "r" && currentCard) {
        e.preventDefault();
        replyInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deck.length, currentCard]);

  const activeFilterCount =
    feedFilters.environmentIds.length +
    feedFilters.projectIds.length +
    feedFilters.groupIds.length +
    feedFilters.labelIds.length +
    feedFilters.statuses.length +
    (feedFilters.query.trim() ? 1 : 0);

  const currentGroupId = currentCard ? (groupOfThread.get(currentCard.key) ?? null) : null;
  const currentGroup = currentGroupId ? (groupMap.get(currentGroupId) ?? null) : null;

  return (
    <div
      className="flex h-full min-h-0 flex-1 flex-col items-center overflow-hidden bg-background p-0 sm:px-6 sm:py-4"
      onTouchStart={(e) => {
        const t = e.touches[0];
        touchStartRef.current = t ? { x: t.clientX, y: t.clientY } : null;
      }}
      onTouchEnd={(e) => {
        const start = touchStartRef.current;
        const t = e.changedTouches[0];
        touchStartRef.current = null;
        if (!start || !t) return;
        const dx = start.x - t.clientX;
        const dy = start.y - t.clientY;
        // Horizontal swipe only (left = next, right = prev); never hijack vertical scrolling!
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx > 0) stepCard(1);
          else stepCard(-1);
        }
      }}
    >
      <div className="flex h-full min-h-0 w-full max-w-2xl flex-col overflow-hidden bg-background sm:rounded-2xl sm:border sm:border-border sm:shadow-lg">
        {/* Stories-style Progress Strip */}
        {deck.length > 0 ? (
          <div className="flex shrink-0 gap-1 px-3 pt-2 pb-1">
            {deck.slice(0, 16).map((c, i) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCardIndex(i)}
                className={cn(
                  "h-1 flex-1 rounded-full transition-colors",
                  i === safeIndex
                    ? "bg-primary"
                    : i < safeIndex
                      ? "bg-muted-foreground/50"
                      : "bg-border",
                )}
                aria-label={`Card ${i + 1}`}
              />
            ))}
          </div>
        ) : null}

        {/* Top Floating Pill Header (2 clean non-clashing rows on mobile, 1 row on desktop) */}
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-border/70 px-3 py-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-1.5">
            {isMobile ? (
              <button
                type="button"
                onClick={() => toggleSidebar()}
                className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/70 text-foreground hover:bg-accent"
                title="Open sidebar"
              >
                <PanelLeftIcon className="size-3.5" />
              </button>
            ) : null}
            <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <div className="inline-flex shrink-0 items-center rounded-full border border-border bg-secondary/70 p-0.5">
                {FEED_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setFeedTab(tab.id);
                      setCardIndex(0);
                      setDismissedKeys(new Set());
                    }}
                    className={cn(
                      "rounded-full px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors",
                      feedTab === tab.id
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {feedSavedLenses.map((lens) => (
                <span
                  key={lens.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border bg-card px-2 py-0.5 text-[10.5px] font-medium whitespace-nowrap text-foreground"
                >
                  <button
                    type="button"
                    onClick={() => {
                      applyFeedLens(lens.id);
                      setCardIndex(0);
                      setDismissedKeys(new Set());
                    }}
                    className="hover:text-primary"
                  >
                    {lens.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteFeedLens(lens.id)}
                    className="text-muted-foreground hover:text-destructive"
                    title="Delete lens"
                  >
                    <XIcon className="size-2.5" />
                  </button>
                </span>
              ))}
            </div>
            <button
              type="button"
              onClick={closeSurface}
              className="flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground hover:bg-accent hover:text-foreground sm:hidden"
              title="Exit Feed (Esc)"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>

          <div className="flex shrink-0 items-center justify-between gap-1.5 sm:justify-end">
            <div className="inline-flex items-center gap-0.5 rounded-full border border-border bg-secondary/70 px-2 py-0.5 text-[11px] text-muted-foreground">
              <button
                type="button"
                disabled={deck.length <= 1}
                onClick={() => stepCard(-1)}
                className="rounded-full p-0.5 text-foreground hover:bg-accent disabled:opacity-30"
                title="Previous card (← or k)"
              >
                <ChevronLeftIcon className="size-3.5" />
              </button>
              <span className="px-0.5 font-mono text-[10.5px]">
                {deck.length > 0 ? `${safeIndex + 1}/${deck.length}` : "0/0"}
              </span>
              <button
                type="button"
                disabled={deck.length <= 1}
                onClick={() => stepCard(1)}
                className="rounded-full p-0.5 text-foreground hover:bg-accent disabled:opacity-30"
                title="Next card (→ or j)"
              >
                <ChevronRightIcon className="size-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => {
                if (
                  feedFilters.groupIds.length === 1 &&
                  feedFilters.groupIds[0] &&
                  feedFilters.groupIds[0] !== "ungrouped"
                ) {
                  setPendingNewGroup(feedFilters.groupIds[0], false);
                }
                closeSurface();
                dispatchCommandPalette({ _tag: "OpenNewThreadIn" });
              }}
              className="inline-flex items-center gap-1 rounded-full bg-foreground px-2.5 py-1 text-[11px] font-medium text-background transition-opacity hover:opacity-90"
              title="Start a new thread"
            >
              <PlusIcon className="size-3" />
              New
            </button>

            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors",
                filtersOpen || activeFilterCount > 0
                  ? "border-primary/50 bg-primary/15 text-primary"
                  : "border-border bg-secondary/70 text-muted-foreground hover:text-foreground",
              )}
              title="Toggle Feed filters"
            >
              <SlidersHorizontalIcon className="size-3" />
              {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
            </button>

            <button
              type="button"
              onClick={closeSurface}
              className="hidden size-7 items-center justify-center rounded-full border border-border bg-secondary/70 text-muted-foreground hover:bg-accent hover:text-foreground sm:flex"
              title="Exit Feed (Esc)"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        </div>

        {/* Collapsible Custom Filter Drawer */}
        {filtersOpen ? (
          <div className="shrink-0 space-y-2 border-b border-border bg-secondary/30 px-3.5 py-2.5 text-[11px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <MultiSelectDropdown
                placeholder="All envs"
                pluralNoun="envs"
                options={environments.map((e) => ({ id: e.id, label: e.label }))}
                selectedIds={feedFilters.environmentIds}
                onToggle={(id) => toggleFeedArrayFilter("environmentIds", id)}
                onClear={() => setFeedFilter("environmentIds", [])}
              />
              <MultiSelectDropdown
                placeholder="All projects"
                pluralNoun="projects"
                options={projectOptions}
                selectedIds={feedFilters.projectIds}
                onToggle={(id) => toggleFeedArrayFilter("projectIds", id)}
                onClear={() => setFeedFilter("projectIds", [])}
              />
              <MultiSelectDropdown
                placeholder="All groups"
                pluralNoun="groups"
                options={[
                  ...groups.map((g) => ({ id: g.id, label: g.name, dotColor: g.color })),
                  { id: "ungrouped", label: "Ungrouped" },
                ]}
                selectedIds={feedFilters.groupIds}
                onToggle={(id) => toggleFeedArrayFilter("groupIds", id)}
                onClear={() => setFeedFilter("groupIds", [])}
              />
              {labels.length > 0 ? (
                <MultiSelectDropdown
                  placeholder="All labels"
                  pluralNoun="labels"
                  options={labels.map((l) => ({ id: l.id, label: l.name, dotColor: l.color }))}
                  selectedIds={feedFilters.labelIds}
                  onToggle={(id) => toggleFeedArrayFilter("labelIds", id)}
                  onClear={() => setFeedFilter("labelIds", [])}
                />
              ) : null}
              <input
                type="text"
                value={feedFilters.query}
                onChange={(e) => setFeedFilter("query", e.target.value)}
                placeholder="Search title…"
                className="h-6 min-w-28 flex-1 rounded-md border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-ring"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(["working", "idle", "settled", "archived"] as CustomThreadStatus[]).map((st) => {
                const active = feedFilters.statuses.includes(st);
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => toggleFeedStatusFilter(st)}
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

              <span className="h-3 w-px bg-border" />

              <button
                type="button"
                onClick={() =>
                  setFeedFilter(
                    "timeDirection",
                    feedFilters.timeDirection === "within" ? "older" : "within",
                  )
                }
                className="rounded border border-border bg-card px-1.5 py-0.5 text-[10.5px] font-medium text-foreground hover:bg-accent"
              >
                {feedFilters.timeDirection === "within" ? "Last" : "Older than"}
              </button>
              {TIME_PRESETS.map((p) => (
                <button
                  key={p.value}
                  type="button"
                  onClick={() => setFeedFilter("timeWindow", p.value)}
                  className={cn(
                    "rounded border px-1.5 py-0.5 text-[10.5px]",
                    feedFilters.timeWindow === p.value
                      ? "border-primary/60 bg-primary/15 text-foreground"
                      : "border-border bg-card text-muted-foreground hover:text-foreground",
                  )}
                >
                  {p.label}
                </button>
              ))}
              <input
                type="text"
                value={feedFilters.customHours}
                onChange={(e) => setFeedCustomHours(e.target.value)}
                placeholder="hrs…"
                className="h-5 w-12 rounded border border-border bg-background px-1.5 text-[10.5px] text-foreground outline-none focus:border-ring"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!newLensName.trim()) return;
                  saveCurrentAsFeedLens(newLensName);
                  setNewLensName("");
                }}
                className="flex items-center gap-1.5"
              >
                <FilterIcon className="size-3 text-muted-foreground" />
                <input
                  type="text"
                  value={newLensName}
                  onChange={(e) => setNewLensName(e.target.value)}
                  placeholder="Save current filters as lens…"
                  className="h-6 w-44 rounded-md border border-border bg-background px-2 text-[11px] text-foreground outline-none focus:border-ring"
                />
                <button
                  type="submit"
                  disabled={!newLensName.trim()}
                  className="h-6 rounded-md bg-primary px-2 text-[10.5px] font-medium text-primary-foreground disabled:opacity-40"
                >
                  Save
                </button>
              </form>

              <button
                type="button"
                onClick={() => {
                  resetFeedFilters();
                  setDismissedKeys(new Set());
                }}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 text-[10.5px] text-muted-foreground hover:text-foreground"
              >
                <RotateCcwIcon className="size-3" />
                Reset
              </button>
            </div>
          </div>
        ) : null}

        {/* Active Card or Inbox Zero */}
        {currentCard ? (
          <ActiveFeedCard
            thread={currentCard}
            groupId={currentGroupId}
            groupName={currentGroup?.name ?? null}
            groupColor={currentGroup?.color ?? null}
            onOpenChat={openChat}
            onOpenSpace={openSpace}
            onSettleAndNext={settleAndNext}
            onArchiveAndNext={archiveAndNext}
            replyInputRef={replyInputRef}
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
            <SparklesIcon className="size-7 text-emerald-500/80" />
            <p className="text-[14px] font-semibold text-foreground">Feed clear — Inbox Zero</p>
            <p className="max-w-xs text-[12px] text-muted-foreground">
              No threads match this feed view right now. Switch tabs, widen the time window, or
              check back when an agent finishes.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setFeedTab("all");
                  setFeedFilter("timeWindow", "all");
                  setDismissedKeys(new Set());
                }}
                className="rounded-md border border-border bg-card px-3 py-1.5 text-[11.5px] font-medium hover:bg-accent"
              >
                Show all threads
              </button>
              <button
                type="button"
                onClick={closeSurface}
                className="rounded-md bg-primary px-3 py-1.5 text-[11.5px] font-medium text-primary-foreground hover:opacity-90"
              >
                Back to chat
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
