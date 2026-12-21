import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowUpRightIcon,
  BarChart3Icon,
  CheckCircle2Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FileDiffIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  GlobeIcon,
  HistoryIcon,
  KeyRoundIcon,
  Loader2Icon,
  MessageSquareIcon,
  PanelRightIcon,
  PaperclipIcon,
  PencilIcon,
  PlayIcon,
  PlusIcon,
  RadioIcon,
  RefreshCwIcon,
  RotateCcwIcon,
  SearchIcon,
  SendIcon,
  Settings2Icon,
  ShieldAlertIcon,
  SparklesIcon,
  SquareIcon,
  TerminalIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  Trash2Icon,
  UsersIcon,
  WrenchIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import ChatMarkdown from "../components/ChatMarkdown";
import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import {
  HopliteAcpSessionClient,
  answerHopliteThreadQuestion,
  buildHopliteToT3AcpLinkMap,
  captureHopliteEventHead,
  checkHopliteCliAuthStatus,
  clearHopliteLocalKey,
  compactHopliteThread,
  createHoplitePr,
  createHopliteThread,
  createIdempotencyKey,
  exportHopliteThread,
  extractMessageText,
  formatHopliteRelativeTime,
  formatMicrosUsd,
  getHoplitePrReviewLoop,
  getHoplitePrStatus,
  getHopliteRunActivity,
  getHopliteRunFailure,
  getHopliteThread,
  getHopliteThreadDiff,
  getHopliteThreadPreview,
  getHopliteThreadUsage,
  getHopliteWorkspaceRecovery,
  hopliteThreadWebUrl,
  listHopliteModelProviders,
  listHoplitePrComments,
  listHopliteProjects,
  listHopliteThreadCheckpoints,
  listHopliteThreadMessages,
  listHopliteThreadQuestions,
  listHopliteThreadRuns,
  listHopliteThreads,
  loadHopliteLocalConfig,
  markHoplitePrReady,
  mergeHoplitePr,
  postHopliteThreadMessage,
  restoreHopliteCheckpoint,
  retryHopliteThread,
  saveHopliteDefaultProject,
  saveHopliteLocalConfig,
  saveHopliteSelectedWorkspace,
  startHopliteThreadPreview,
  stopHopliteThreadRun,
  streamHopliteEvents,
  triggerHopliteWorkspaceRecovery,
  updateHoplitePrReviewLoop,
  updateHopliteThread,
  uploadHopliteAttachment,
  type HopliteAuthMode,
  type HopliteCheckpoint,
  type HopliteCliAuthStatus,
  type HopliteDeliveryMode,
  type HopliteLocalConfig,
  type HopliteMessage,
  type HopliteModelInfo,
  type HoplitePendingQuestion,
  type HoplitePermissionRequest,
  type HoplitePrComment,
  type HoplitePrReviewLoop,
  type HoplitePreviewState,
  type HopliteProject,
  type HoplitePullRequestStatus,
  type HopliteQueuedMessage,
  type HopliteRequestAuth,
  type HopliteRun,
  type HopliteRunFailure,
  type HopliteSpeed,
  type HopliteThread,
  type HopliteThreadDiff,
  type HopliteThreadUsage,
  type HopliteToolActivity,
} from "./hopliteApi";
import {
  HopliteAutomationsTab,
  HopliteProjectsConfigTab,
  HopliteSandboxTerminal,
  HopliteSwarmsTab,
  HopliteUsageBillingTab,
} from "./HopliteSecondaryTabs";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { isSummitPopoverOpen } from "./SummitPopover";
import { useCustomWorkspaceStore } from "./workspaceStore";

type HopliteMainTab = "threads" | "swarms" | "automations" | "config" | "usage";
type InspectorTab = "diff" | "pr" | "preview" | "checkpoints" | "terminal" | "usage";
type ThreadFilterTab = "all" | "active" | "acp" | "archived";

interface DraftEntry {
  messageId: string;
  revision: number;
  text: string;
  role: string;
}

function threadStatusPill(status: string | undefined): {
  label: string;
  dot: string;
  badge: string;
  pulse?: boolean;
} {
  const s = (status ?? "idle").toLowerCase();
  if (s === "running" || s === "working" || s === "queued" || s === "starting") {
    return {
      label: s,
      dot: "bg-emerald-400",
      badge: "border-emerald-500/35 bg-emerald-500/12 text-emerald-400",
      pulse: true,
    };
  }
  if (s === "waiting" || s === "awaiting_approval" || s === "needs_input") {
    return {
      label: "waiting",
      dot: "bg-amber-400",
      badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
      pulse: true,
    };
  }
  if (s === "failed" || s === "error") {
    return {
      label: "failed",
      dot: "bg-rose-500",
      badge: "border-rose-500/35 bg-rose-500/12 text-rose-400",
    };
  }
  return {
    label: s || "idle",
    dot: "bg-muted-foreground/50",
    badge: "border-border bg-muted/40 text-muted-foreground",
  };
}

function ToolActivityRow({
  tool,
  onLoadFullOutput,
  fullOutput,
  loadingFull,
}: {
  tool: HopliteToolActivity;
  onLoadFullOutput?: (() => void) | undefined;
  fullOutput?: string | undefined;
  loadingFull?: boolean | undefined;
}) {
  const [expanded, setExpanded] = useState(false);
  const status = (tool.status ?? "completed").toLowerCase();
  const isError = status === "failed" || status === "error";
  const outputText =
    fullOutput ??
    (typeof tool.output === "string"
      ? tool.output
      : tool.output != null
        ? JSON.stringify(tool.output, null, 2)
        : "");

  return (
    <div
      className={cn(
        "overflow-hidden rounded-lg border text-xs",
        isError ? "border-rose-500/35 bg-rose-500/[0.06]" : "border-border bg-muted/20",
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
        <WrenchIcon className="size-3.5 shrink-0 text-sky-400" />
        <span className="truncate font-mono text-xs font-medium text-foreground">
          {tool.title || tool.name || tool.toolCallId || "Tool call"}
        </span>
        {tool.description && (
          <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
            · {tool.description}
          </span>
        )}
        <span
          className={cn(
            "ml-auto shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-3xs",
            isError
              ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
              : status === "in_progress" || status === "pending"
                ? "border-amber-500/40 bg-amber-500/15 text-amber-300"
                : "border-border bg-muted/40 text-muted-foreground",
          )}
        >
          {status}
        </span>
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-border bg-background/50 p-2.5 font-mono text-xs">
          {(tool.rawInput !== undefined || tool.input !== undefined) && (
            <div>
              <div className="mb-1 text-2xs uppercase text-muted-foreground">Input</div>
              <pre className="max-h-40 overflow-auto whitespace-pre-wrap rounded bg-muted/40 p-2">
                {JSON.stringify(tool.rawInput ?? tool.input, null, 2)}
              </pre>
            </div>
          )}
          {outputText && (
            <div>
              <div className="mb-1 flex items-center justify-between text-2xs uppercase text-muted-foreground">
                <span>Output</span>
                {tool.outputTruncated && onLoadFullOutput && !fullOutput && (
                  <button
                    type="button"
                    disabled={loadingFull}
                    onClick={onLoadFullOutput}
                    className="rounded border border-sky-500/40 px-1.5 py-0.5 text-2xs normal-case text-sky-400 hover:bg-sky-500/10"
                  >
                    {loadingFull ? "Loading…" : "Load full output"}
                  </button>
                )}
              </div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-muted/40 p-2">
                {outputText}
              </pre>
            </div>
          )}
          {tool.diff && (
            <div>
              <div className="mb-1 text-2xs uppercase text-muted-foreground">Diff</div>
              <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded bg-muted/40 p-2">
                {tool.diff}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Main Custom Hoplite View
// ---------------------------------------------------------------------------

export function CustomHopliteView({
  initialThreadId,
}: {
  initialThreadId?: string | null | undefined;
}) {
  const router = useRouter();
  const { open: mainSidebarOpen } = useSidebar();
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const { allThreads: t3Threads, groupOfThread } = useCustomThreadsData();

  const [config, setConfig] = useState<HopliteLocalConfig>(() => loadHopliteLocalConfig());
  const [cliAuth, setCliAuth] = useState<HopliteCliAuthStatus | null>(null);
  const [cliChecking, setCliChecking] = useState(false);
  const [cliCheckError, setCliCheckError] = useState<string | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showKeyPlain, setShowKeyPlain] = useState(false);
  const [keyDraft, setKeyDraft] = useState(config.apiKey);

  const [mainTab, setMainTab] = useState<HopliteMainTab>("threads");
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("diff");

  const [projects, setProjects] = useState<HopliteProject[]>([]);
  const [models, setModels] = useState<HopliteModelInfo[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [threadFilter, setThreadFilter] = useState<ThreadFilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const [threads, setThreads] = useState<HopliteThread[]>([]);
  const [threadsLoading, setThreadsLoading] = useState(false);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const [sseStatus, setSseStatus] = useState<"connecting" | "live" | "reconnecting" | "error">("connecting");

  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId ?? null);
  // Phones show the list or the thread, never both. The first thread is selected on load, so
  // this cannot be read from the selection.
  const [phoneShowsThread, setPhoneShowsThread] = useState(Boolean(initialThreadId));
  const [activeThread, setActiveThread] = useState<HopliteThread | null>(null);
  const [messages, setMessages] = useState<HopliteMessage[]>([]);
  const [drafts, setDrafts] = useState<Map<string, DraftEntry>>(() => new Map());
  const [runs, setRuns] = useState<HopliteRun[]>([]);
  const [activity, setActivity] = useState<HopliteToolActivity[]>([]);
  const [runFailure, setRunFailure] = useState<HopliteRunFailure | null>(null);
  const [questions, setQuestions] = useState<HoplitePendingQuestion[]>([]);
  const [permissions, setPermissions] = useState<HoplitePermissionRequest[]>([]);
  const [queue, setQueue] = useState<HopliteQueuedMessage[]>([]);
  const [skills, setSkills] = useState<Array<{ name: string; description?: string; source?: string }>>([]);

  // Inspector states
  const [diffData, setDiffData] = useState<HopliteThreadDiff | null>(null);
  const [prStatus, setPrStatus] = useState<HoplitePullRequestStatus | null>(null);
  const [prComments, setPrComments] = useState<HoplitePrComment[]>([]);
  const [reviewLoop, setReviewLoop] = useState<HoplitePrReviewLoop | null>(null);
  const [previewState, setPreviewState] = useState<HoplitePreviewState | null>(null);
  const [checkpoints, setCheckpoints] = useState<HopliteCheckpoint[]>([]);
  const [recoveryState, setRecoveryState] = useState<Record<string, unknown> | null>(null);
  const [threadUsage, setThreadUsage] = useState<HopliteThreadUsage | null>(null);
  const [spendLimitDraft, setSpendLimitDraft] = useState("");
  const [fullToolOutputs, setFullToolOutputs] = useState<Record<string, string>>({});
  const [loadingToolId, setLoadingToolId] = useState<string | null>(null);

  // Composer & New Thread Modal
  const [composerText, setComposerText] = useState("");
  const [selectedModel, setSelectedModel] = useState("");
  const [selectedReasoning, setSelectedReasoning] = useState("medium");
  const [selectedSpeed, setSelectedSpeed] = useState<HopliteSpeed>("standard");
  const [compactsWarning, setCompactsWarning] = useState<string | null>(null);
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);

  const [showNewThreadModal, setShowNewThreadModal] = useState(false);
  const [newThreadProjectId, setNewThreadProjectId] = useState("");
  const [newThreadTitle, setNewThreadTitle] = useState("");
  const [newThreadPrompt, setNewThreadPrompt] = useState("");
  const [newThreadSpendUsd, setNewThreadSpendUsd] = useState("");
  const [newThreadFiles, setNewThreadFiles] = useState<File[]>([]);

  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [questionFreeText, setQuestionFreeText] = useState<Record<string, string>>({});

  const acpClientRef = useRef<HopliteAcpSessionClient | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const newThreadFileInputRef = useRef<HTMLInputElement | null>(null);

  const auth: HopliteRequestAuth = useMemo(
    () => ({ authMode: config.authMode, apiKey: config.apiKey }),
    [config.authMode, config.apiKey],
  );

  const isAuthReady = useMemo(() => {
    if (config.authMode === "key") return Boolean(config.apiKey.trim());
    if (config.authMode === "hybrid") return Boolean(config.apiKey.trim() || cliAuth?.configured);
    return Boolean(cliAuth?.configured);
  }, [config.authMode, config.apiKey, cliAuth?.configured]);

  // T3 Code ACP cross-linking map (authoritative nativeThreadId match)
  const groupNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const g of groups) m.set(g.id, g.name);
    return m;
  }, [groups]);

  const t3LinkMap = useMemo(() => {
    return buildHopliteToT3AcpLinkMap(
      t3Threads.map((t) => {
        const gid = groupOfThread.get(t.key);
        return {
          key: t.key,
          id: t.id,
          environmentId: t.environmentId,
          title: t.title,
          projectName: t.projectName,
          groupName: gid ? groupNameById.get(gid) ?? null : null,
          providerInstanceId: t.providerInstanceId,
          activeProviderThreadId: t.activeProviderThreadId,
        };
      }),
    );
  }, [t3Threads, groupOfThread, groupNameById]);

  // Refresh local CLI auth status from :3774
  const refreshCliAuth = useCallback(async () => {
    setCliChecking(true);
    setCliCheckError(null);
    try {
      const res = await checkHopliteCliAuthStatus();
      setCliAuth(res.status);
      if (res.error) {
        setCliCheckError(res.error);
      } else if (res.status && !res.status.configured) {
        setCliCheckError(
          res.status.credentialFormatError ||
            `Hoplite CLI responded from ${res.endpoint}, but no signed-in workspace was found in ~/.config/hoplite/credentials.json.`,
        );
      } else if (res.status?.configured) {
        setConfig((prev) => {
          if (prev.authMode === "key" && !prev.apiKey.trim()) {
            return saveHopliteLocalConfig({ ...prev, authMode: "cli" });
          }
          return prev;
        });
      }
    } finally {
      setCliChecking(false);
    }
  }, []);

  useEffect(() => {
    void refreshCliAuth();
  }, [refreshCliAuth]);

  // Load Projects & Models
  const loadWorkspaceMeta = useCallback(async () => {
    if (!isAuthReady) return;
    try {
      const [projs, mp] = await Promise.all([
        listHopliteProjects(auth).catch(() => []),
        listHopliteModelProviders(auth).catch(() => ({ models: [], raw: {} })),
      ]);
      setProjects(projs);
      setModels(mp.models);
      if (!newThreadProjectId && projs[0]?.id) setNewThreadProjectId(projs[0].id);
      if (!selectedModel && mp.models[0]?.id) setSelectedModel(mp.models[0].id);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : String(err));
    }
  }, [auth, isAuthReady, newThreadProjectId, selectedModel]);

  useEffect(() => {
    void loadWorkspaceMeta();
  }, [loadWorkspaceMeta]);

  // Load Threads List
  const loadThreads = useCallback(async () => {
    if (!isAuthReady) return;
    setThreadsLoading(true);
    setGlobalError(null);
    try {
      const res = await listHopliteThreads(auth, {
        projectId: selectedProjectId || undefined,
        archived: threadFilter === "archived" ? true : undefined,
        q: searchQuery.trim() || undefined,
        limit: 80,
      });
      setThreads(res.threads);
      if (!selectedThreadId && res.threads[0]?.id) {
        setSelectedThreadId(res.threads[0].id);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : String(err));
    } finally {
      setThreadsLoading(false);
    }
  }, [auth, isAuthReady, selectedProjectId, threadFilter, searchQuery, selectedThreadId]);

  useEffect(() => {
    void loadThreads();
  }, [loadThreads]);

  // Load Selected Thread Details + Inspector Data
  const loadThreadDetail = useCallback(
    async (tid: string) => {
      if (!isAuthReady) return;
      try {
        const [thr, msgsRes, runsList, qs, usage] = await Promise.all([
          getHopliteThread(auth, tid),
          listHopliteThreadMessages(auth, tid, { limit: 100 }),
          listHopliteThreadRuns(auth, tid).catch(() => []),
          listHopliteThreadQuestions(auth, tid).catch(() => []),
          getHopliteThreadUsage(auth, tid).catch(() => null),
        ]);
        setActiveThread(thr);
        setMessages(msgsRes.messages);
        setRuns(runsList);
        setQuestions(qs);
        setThreadUsage(usage);
        if (thr.model) setSelectedModel(thr.model);
        if (thr.reasoning) setSelectedReasoning(thr.reasoning);
        if (thr.speed === "standard" || thr.speed === "fast") setSelectedSpeed(thr.speed);
        if (thr.spendLimitMicros != null) {
          setSpendLimitDraft(String(thr.spendLimitMicros / 1_000_000));
        } else {
          setSpendLimitDraft("");
        }

        // Remove superseded drafts once persisted
        setDrafts((prev) => {
          if (prev.size === 0) return prev;
          const persistedIds = new Set(msgsRes.messages.map((m) => m.id));
          let changed = false;
          const next = new Map(prev);
          for (const k of next.keys()) {
            if (persistedIds.has(k)) {
              next.delete(k);
              changed = true;
            }
          }
          return changed ? next : prev;
        });

        const latestRun = runsList[0];
        if (latestRun?.id) {
          const [act, fail] = await Promise.all([
            getHopliteRunActivity(auth, tid, latestRun.id).catch(() => []),
            latestRun.status === "failed"
              ? getHopliteRunFailure(auth, tid, latestRun.id).catch(() => null)
              : Promise.resolve(null),
          ]);
          setActivity(act);
          setRunFailure(fail);
        } else {
          setActivity([]);
          setRunFailure(null);
        }
      } catch (err) {
        setGlobalError(err instanceof Error ? err.message : String(err));
      }
    },
    [auth, isAuthReady],
  );

  const loadInspectorData = useCallback(
    async (tid: string, tab: InspectorTab) => {
      if (!isAuthReady) return;
      try {
        if (tab === "diff") {
          setDiffData(await getHopliteThreadDiff(auth, tid).catch(() => null));
        } else if (tab === "pr") {
          const [st, cmts, loop] = await Promise.all([
            getHoplitePrStatus(auth, tid).catch(() => null),
            listHoplitePrComments(auth, tid).catch(() => []),
            getHoplitePrReviewLoop(auth, tid).catch(() => null),
          ]);
          setPrStatus(st);
          setPrComments(cmts);
          setReviewLoop(loop);
        } else if (tab === "preview") {
          setPreviewState(await getHopliteThreadPreview(auth, tid).catch(() => null));
        } else if (tab === "checkpoints") {
          const [cps, rec] = await Promise.all([
            listHopliteThreadCheckpoints(auth, tid).catch(() => []),
            getHopliteWorkspaceRecovery(auth, tid).catch(() => null),
          ]);
          setCheckpoints(cps);
          setRecoveryState(rec);
        } else if (tab === "usage") {
          setThreadUsage(await getHopliteThreadUsage(auth, tid).catch(() => null));
        }
      } catch {
        // non-fatal inspector refresh error
      }
    },
    [auth, isAuthReady],
  );

  useEffect(() => {
    if (!selectedThreadId) return;
    setDrafts(new Map());
    setPermissions([]);
    setQueue([]);
    setCompactsWarning(null);
    setFullToolOutputs({});
    void loadThreadDetail(selectedThreadId);
    void loadInspectorData(selectedThreadId, inspectorTab);
  }, [selectedThreadId, loadThreadDetail, loadInspectorData, inspectorTab]);

  // Scoped Streamable HTTP ACP connection for the active thread's project
  const activeProjectId = activeThread?.projectId ?? selectedProjectId ?? projects[0]?.id ?? null;

  useEffect(() => {
    if (!isAuthReady || !selectedThreadId || !activeProjectId) return;
    let cancelled = false;
    const client = new HopliteAcpSessionClient(auth, activeProjectId);
    acpClientRef.current = client;

    client.setCallbacks({
      onQueueUpdate: (msgs) => {
        if (!cancelled) setQueue(msgs);
      },
      onPermissionRequest: (req) => {
        if (!cancelled) {
          setPermissions((prev) => [...prev.filter((p) => p.requestId !== req.requestId), req]);
        }
      },
      onPermissionCancelled: (reqId) => {
        if (!cancelled) {
          setPermissions((prev) => prev.filter((p) => p.requestId !== reqId));
        }
      },
      onRunFailed: (fail) => {
        if (!cancelled) setRunFailure(fail);
      },
    });

    void client
      .loadSession(selectedThreadId, 1)
      .then(async () => {
        if (cancelled) return;
        const [q, sk] = await Promise.all([
          client.listQueue(selectedThreadId).catch(() => []),
          client.listSkills(selectedThreadId).catch(() => []),
        ]);
        if (!cancelled) {
          setQueue(q);
          setSkills(sk);
        }
      })
      .catch(() => {
        // ACP session stream is an enhancement over REST+SSE; fail softly if unavailable
      });

    return () => {
      cancelled = true;
      if (acpClientRef.current === client) acpClientRef.current = null;
      void client.close();
    };
  }, [auth, isAuthReady, selectedThreadId, activeProjectId]);

  // Stream 1: Project/Workspace-level durable SSE event stream
  useEffect(() => {
    if (!isAuthReady || !config.liveStream) return;
    const ctrl = new AbortController();
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleThreadsRefresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        void loadThreads();
      }, 400);
    };

    void (async () => {
      const headCursor = await captureHopliteEventHead(auth, {
        projectId: selectedProjectId || undefined,
      }).catch(() => null);
      if (ctrl.signal.aborted) return;
      await streamHopliteEvents({
        auth,
        projectId: selectedProjectId || undefined,
        initialCursor: headCursor,
        signal: ctrl.signal,
        onStatus: (st) => setSseStatus(st),
        onCursorExpired: () => {
          void loadThreads();
        },
        onEvent: (ev) => {
          if (ev.isHeartbeat) return;
          if (
            ev.type.startsWith("thread.") ||
            ev.type.startsWith("run.") ||
            ev.type === "pull_request.updated" ||
            ev.type === "preview.updated"
          ) {
            scheduleThreadsRefresh();
          }
        },
      });
    })();

    return () => {
      ctrl.abort();
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  }, [auth, isAuthReady, config.liveStream, selectedProjectId, loadThreads]);

  // Stream 2: Thread-filtered SSE stream for live drafts + immediate turn updates
  useEffect(() => {
    if (!isAuthReady || !config.liveStream || !selectedThreadId) return;
    const ctrl = new AbortController();
    let detailTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleDetailRefresh = () => {
      if (detailTimer) return;
      detailTimer = setTimeout(() => {
        detailTimer = null;
        void loadThreadDetail(selectedThreadId);
        void loadInspectorData(selectedThreadId, inspectorTab);
      }, 300);
    };

    void (async () => {
      const headCursor = await captureHopliteEventHead(auth, {
        threadId: selectedThreadId,
      }).catch(() => null);
      if (ctrl.signal.aborted) return;
      await streamHopliteEvents({
        auth,
        threadId: selectedThreadId,
        initialCursor: headCursor,
        signal: ctrl.signal,
        onCursorExpired: () => {
          void loadThreadDetail(selectedThreadId);
        },
        onEvent: (ev) => {
          if (ev.isHeartbeat) return;
          if (ev.draft) {
            const d = ev.draft;
            setDrafts((prev) => {
              const next = new Map(prev);
              if (d.removed) {
                next.delete(d.messageId);
              } else {
                const existing = next.get(d.messageId);
                if (!existing || d.revision >= existing.revision) {
                  next.set(d.messageId, {
                    messageId: d.messageId,
                    revision: d.revision,
                    text: d.text ?? existing?.text ?? "",
                    role: d.role ?? "assistant",
                  });
                }
              }
              return next;
            });
            return;
          }
          scheduleDetailRefresh();
        },
      });
    })();

    return () => {
      ctrl.abort();
      if (detailTimer) clearTimeout(detailTimer);
    };
  }, [auth, isAuthReady, config.liveStream, selectedThreadId, inspectorTab, loadThreadDetail, loadInspectorData]);

  // Escape layering owned by CustomHopliteView
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || isSummitPopoverOpen()) return;
      if (showAuthModal) {
        e.preventDefault();
        setShowAuthModal(false);
        return;
      }
      if (showNewThreadModal) {
        e.preventDefault();
        setShowNewThreadModal(false);
        return;
      }
      if (renaming) {
        e.preventDefault();
        setRenaming(false);
        return;
      }
      e.preventDefault();
      closeSurface();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [showAuthModal, showNewThreadModal, renaming, closeSurface]);

  // Filtered Threads
  const visibleThreads = useMemo(() => {
    return threads.filter((t) => {
      if (threadFilter === "active") {
        const s = (t.status ?? "").toLowerCase();
        return s === "running" || s === "working" || s === "waiting" || s === "queued";
      }
      if (threadFilter === "acp") {
        return t3LinkMap.has(t.id);
      }
      if (threadFilter === "archived") {
        return Boolean(t.archived);
      }
      return !t.archived;
    });
  }, [threads, threadFilter, t3LinkMap]);

  const activeRunId =
    activeThread?.activeRunId ??
    runs.find((r) => ["running", "queued", "waiting", "working"].includes((r.status ?? "").toLowerCase()))?.id ??
    null;

  // Actions
  const handleSendMessage = async (delivery?: HopliteDeliveryMode) => {
    if (!selectedThreadId || (!composerText.trim() && pendingFiles.length === 0)) return;
    setSending(true);
    setGlobalError(null);
    try {
      if (delivery && acpClientRef.current && pendingFiles.length === 0) {
        await acpClientRef.current.sendDeliveryPrompt(selectedThreadId, composerText.trim(), delivery);
      } else {
        const uploaded: Array<{ artifactId: string; contentType: string; name?: string | undefined }> = [];
        for (const f of pendingFiles) {
          const res = await uploadHopliteAttachment(auth, {
            threadId: selectedThreadId,
            file: f,
          });
          if (res.artifactId) {
            uploaded.push({
              artifactId: res.artifactId,
              contentType: res.contentType,
              name: res.name,
            });
          }
        }
        await postHopliteThreadMessage(auth, selectedThreadId, {
          content: composerText.trim() || "Attached files",
          model: selectedModel || undefined,
          attachments: uploaded.length > 0 ? uploaded : undefined,
        });
      }
      setComposerText("");
      setPendingFiles([]);
      setCompactsWarning(null);
      await loadThreadDetail(selectedThreadId);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleCreateThread = async () => {
    const pid = newThreadProjectId || selectedProjectId || projects[0]?.id;
    if (!pid || !newThreadPrompt.trim()) return;
    setSending(true);
    setGlobalError(null);
    try {
      const clientOperationId = createIdempotencyKey("newthr");
      const tickets: string[] = [];
      for (const f of newThreadFiles) {
        const up = await uploadHopliteAttachment(auth, {
          threadId: "initial",
          projectId: pid,
          file: f,
          initialClientOperationId: clientOperationId,
        });
        tickets.push(up.ticket);
      }
      const spendNum = Number.parseFloat(newThreadSpendUsd);
      const created = await createHopliteThread(auth, {
        projectId: pid,
        prompt: newThreadPrompt.trim(),
        title: newThreadTitle.trim() || undefined,
        model: selectedModel || undefined,
        reasoning: selectedReasoning || undefined,
        speed: selectedSpeed,
        spendLimitMicros:
          Number.isFinite(spendNum) && spendNum > 0 ? Math.round(spendNum * 1_000_000) : undefined,
        initialAttachmentTickets: tickets.length > 0 ? tickets : undefined,
        clientOperationId,
      });
      setShowNewThreadModal(false);
      setNewThreadTitle("");
      setNewThreadPrompt("");
      setNewThreadSpendUsd("");
      setNewThreadFiles([]);
      await loadThreads();
      if (created.id) {
        setSelectedThreadId(created.id);
        setPhoneShowsThread(true);
      }
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleModelOrSettingChange = async (
    configId: "model" | "reasoning" | "speed",
    value: string,
  ) => {
    if (configId === "model") setSelectedModel(value);
    if (configId === "reasoning") setSelectedReasoning(value);
    if (configId === "speed") setSelectedSpeed(value as HopliteSpeed);

    if (selectedThreadId && acpClientRef.current) {
      try {
        const res = await acpClientRef.current.setConfigOption(selectedThreadId, configId, value);
        const hopMeta = res._meta?.hoplite;
        if (hopMeta?.compactsContext) {
          setCompactsWarning(
            `Switching model (${hopMeta.modelChange?.from ?? "current"} → ${hopMeta.modelChange?.to ?? value}) will compact thread context on the next prompt.`,
          );
        } else {
          setCompactsWarning(null);
        }
      } catch {
        // non-fatal if ACP session isn't active
      }
    }
  };

  const handleSaveAuth = async () => {
    const next = saveHopliteLocalConfig({ ...config, apiKey: keyDraft.trim() });
    setConfig(next);
    if (next.defaultProjectId !== (cliAuth?.defaultProjectId ?? "")) {
      try {
        await saveHopliteDefaultProject(next.defaultProjectId);
      } catch {
        // ignore if proxy unavailable
      }
    }
    await refreshCliAuth();
    setShowAuthModal(false);
    void loadWorkspaceMeta();
    void loadThreads();
  };

  const mergedMessages = useMemo(() => {
    const out = [...messages];
    const existingIds = new Set(out.map((m) => m.id));
    for (const d of drafts.values()) {
      if (!existingIds.has(d.messageId)) {
        out.push({
          id: d.messageId,
          role: d.role,
          text: d.text,
          isDraft: true,
          draftRevision: d.revision,
        });
      }
    }
    return out;
  }, [messages, drafts]);

  const activeT3Link = selectedThreadId ? t3LinkMap.get(selectedThreadId) : undefined;

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-background text-foreground">
      {/* Top Bar */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/15 px-3 py-2 max-md:pl-13",
          !mainSidebarOpen && "pl-20",
        )}
      >
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 font-semibold text-sm">
            <ShieldAlertIcon className="size-4 text-sky-600 dark:text-sky-400" />
            <span>Hoplite</span>
          </div>
          <span
            className={cn(
              "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-2xs whitespace-nowrap",
              sseStatus === "live" && isAuthReady
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : !isAuthReady
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-border bg-muted/40 text-muted-foreground",
            )}
          >
            <RadioIcon className={cn("size-2.5", sseStatus === "live" && isAuthReady && "animate-pulse")} />
            {!isAuthReady ? "Not signed in" : config.liveStream ? sseStatus : "Stream off"}
          </span>

          <div className="flex items-center gap-1 rounded-lg border border-border bg-background/60 p-0.5 text-xs md:ml-2">
            {(
              [
                ["threads", "Threads", MessageSquareIcon],
                ["swarms", "Swarms", UsersIcon],
                ["automations", "Automations", ClockIcon],
                ["config", "Projects & Config", Settings2Icon],
                ["usage", "Usage & Billing", BarChart3Icon],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setMainTab(id)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                  mainTab === id
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowAuthModal(true)}
            className={cn(
              "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium",
              isAuthReady
                ? "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/15"
                : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20",
            )}
          >
            <KeyRoundIcon className="size-3.5" />
            <span>
              {config.authMode === "cli"
                ? cliAuth?.configured
                  ? "CLI Auth"
                  : "Sign in"
                : config.authMode === "hybrid"
                  ? "Hybrid Auth"
                  : "Personal Key"}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              void refreshCliAuth();
              void loadWorkspaceMeta();
              void loadThreads();
              if (selectedThreadId) {
                void loadThreadDetail(selectedThreadId);
                void loadInspectorData(selectedThreadId, inspectorTab);
              }
            }}
            title="Refresh"
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <RefreshCwIcon className={cn("size-3.5", threadsLoading && "animate-spin")} />
          </button>

          <button
            type="button"
            onClick={closeSurface}
            title="Close Hoplite (Esc)"
            className="rounded-md border border-border p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </div>

      {/* Unsigned-in Onboarding Banner */}
      {!isAuthReady && (
        <div
          className={cn(
            "m-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-4 text-xs",
            !mainSidebarOpen && "ml-20",
          )}
        >
          <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
            <KeyRoundIcon className="size-4" />
            <span>Connect Hoplite to get started</span>
          </div>
          <p className="mb-2 text-muted-foreground">
            Recommended: run <code className="rounded bg-background/80 px-1.5 py-0.5 text-foreground">hoplite login</code> in
            your terminal to mint a member CLI key (unlocks native T3 ACP, Swarms, Interactive
            Sandbox Terminal, and <code>sandbox/exec</code>), then click <strong>Refresh</strong>.
            Or paste a Personal API key (<code>hop_...</code>) in Auth Settings.
          </p>
          {cliCheckError && (
            <div className="mb-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 font-mono text-xs text-rose-700 dark:text-rose-300">
              {cliCheckError}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={cliChecking}
              onClick={() => void refreshCliAuth()}
              className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 font-medium text-primary-foreground disabled:opacity-60"
            >
              {cliChecking ? <Loader2Icon className="size-3.5 animate-spin" /> : null}
              {cliChecking ? "Checking…" : "Check CLI Sign-In"}
            </button>
            <button
              type="button"
              onClick={() => setShowAuthModal(true)}
              className="rounded-md border border-border bg-background px-3 py-1.5 font-medium hover:bg-accent"
            >
              Configure Auth / Paste Personal Key
            </button>
          </div>
        </div>
      )}

      {globalError && (
        <div
          className={cn(
            "mx-3 mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs text-rose-700 dark:text-rose-300",
            !mainSidebarOpen && "ml-20",
          )}
        >
          <div className="flex items-center gap-1.5">
            <AlertCircleIcon className="size-3.5 shrink-0" />
            <span>{globalError}</span>
          </div>
          <button type="button" onClick={() => setGlobalError(null)}>
            <XIcon className="size-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area */}
      {mainTab === "swarms" ? (
        <HopliteSwarmsTab
          auth={auth}
          projects={projects}
          models={models}
          threads={threads}
          onOpenThread={(tid) => {
            setSelectedThreadId(tid);
            setPhoneShowsThread(true);
            setMainTab("threads");
          }}
        />
      ) : mainTab === "automations" ? (
        <HopliteAutomationsTab
          auth={auth}
          projects={projects}
          onOpenThread={(tid) => {
            setSelectedThreadId(tid);
            setPhoneShowsThread(true);
            setMainTab("threads");
          }}
        />
      ) : mainTab === "config" ? (
        <HopliteProjectsConfigTab
          auth={auth}
          projects={projects}
          onProjectsChanged={() => void loadWorkspaceMeta()}
        />
      ) : mainTab === "usage" ? (
        <HopliteUsageBillingTab auth={auth} />
      ) : (
        /* Threads Main Workspace */
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Thread List Rail */}
          <div
            className={cn(
              "flex w-72 shrink-0 flex-col border-r border-border bg-muted/10 max-md:w-full max-md:border-r-0",
              phoneShowsThread && "max-md:hidden",
            )}
          >
            <div className="space-y-2 border-b border-border p-2.5 text-xs">
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="">All projects ({projects.length})</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!isAuthReady}
                  onClick={() => setShowNewThreadModal(true)}
                  className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-xs font-medium text-primary-foreground disabled:opacity-40"
                >
                  <PlusIcon className="size-3" /> New
                </button>
              </div>

              <div className="relative">
                <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search Hoplite threads…"
                  className="w-full rounded border border-border bg-background py-1 pr-2 pl-7 text-xs outline-none focus:border-primary"
                />
              </div>

              <div className="flex gap-1">
                {(
                  [
                    ["all", "All"],
                    ["active", "Active"],
                    ["acp", "T3 ACP"],
                    ["archived", "Archived"],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setThreadFilter(key)}
                    className={cn(
                      "flex-1 rounded px-1.5 py-0.5 text-2xs font-medium",
                      threadFilter === key
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/50",
                    )}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-auto p-1.5">
              {visibleThreads.length === 0 ? (
                <div className="p-6 text-center text-xs text-muted-foreground">
                  {threadsLoading ? "Loading threads…" : "No threads match this filter."}
                </div>
              ) : (
                visibleThreads.map((t) => {
                  const st = threadStatusPill(t.status);
                  const t3Link = t3LinkMap.get(t.id);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedThreadId(t.id);
                        setPhoneShowsThread(true);
                      }}
                      className={cn(
                        "mb-1 flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                        selectedThreadId === t.id
                          ? "border-primary/50 bg-accent"
                          : "border-transparent hover:bg-accent/50",
                      )}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={cn(
                            "size-2 shrink-0 rounded-full",
                            st.dot,
                            st.pulse && "animate-pulse",
                          )}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                          {t.title || "Untitled thread"}
                        </span>
                        <span className="shrink-0 text-2xs text-muted-foreground">
                          {formatHopliteRelativeTime(t.lastActivityAt ?? t.updatedAt ?? t.createdAt)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1 text-2xs text-muted-foreground">
                        {t.repoFullName && <span className="truncate font-mono">{t.repoFullName}</span>}
                        {t.pullRequest?.number && (
                          <span className="rounded border border-violet-500/35 bg-violet-500/10 px-1 text-violet-300">
                            PR #{t.pullRequest.number}
                          </span>
                        )}
                        {t3Link && (
                          <span className="rounded border border-sky-500/35 bg-sky-500/10 px-1 text-sky-300">
                            {t3Link.label}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Center Thread Conversation & Composer */}
          <div
            className={cn("flex min-w-0 flex-1 flex-col", !phoneShowsThread && "max-md:hidden")}
          >
            {!selectedThreadId ? (
              <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
                Select a Hoplite thread or create a new cloud thread.
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-3 py-2 text-xs">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPhoneShowsThread(false)}
                      className="rounded-md px-2 py-1.5 font-medium text-muted-foreground hover:text-foreground md:hidden"
                    >
                      All threads
                    </button>
                    {renaming ? (
                      <div className="flex items-center gap-1">
                        <input
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" && renameDraft.trim()) {
                              void (acpClientRef.current
                                ? acpClientRef.current.renameSession(
                                    selectedThreadId,
                                    renameDraft.trim(),
                                    activeThread?.titleVersion,
                                  )
                                : updateHopliteThread(auth, selectedThreadId, {
                                    title: renameDraft.trim(),
                                  })
                              ).then(() => {
                                setRenaming(false);
                                void loadThreadDetail(selectedThreadId);
                                void loadThreads();
                              });
                            }
                          }}
                          autoFocus
                          className="rounded border border-primary bg-background px-2 py-0.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => setRenaming(false)}
                          className="text-muted-foreground"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRenameDraft(activeThread?.title ?? "");
                          setRenaming(true);
                        }}
                        className="group flex min-w-0 items-center gap-1 font-semibold hover:text-primary"
                      >
                        <span className="truncate">{activeThread?.title || selectedThreadId}</span>
                        <PencilIcon className="size-3 shrink-0 opacity-0 group-hover:opacity-70" />
                      </button>
                    )}

                    {activeThread?.status && (
                      <span
                        className={cn(
                          "rounded-full border px-1.5 py-0.5 text-2xs",
                          threadStatusPill(activeThread.status).badge,
                        )}
                      >
                        {threadStatusPill(activeThread.status).label}
                      </span>
                    )}

                    {activeT3Link && (
                      <button
                        type="button"
                        onClick={() => {
                          closeSurface();
                          void router.navigate({
                            to: "/$environmentId/$threadId",
                            params: {
                              environmentId: activeT3Link.t3EnvironmentId,
                              threadId: activeT3Link.t3ThreadId,
                            },
                          });
                        }}
                        className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/12 px-2 py-0.5 text-2xs font-medium text-sky-300 hover:bg-sky-500/20"
                      >
                        Open in T3 <ArrowUpRightIcon className="size-3" />
                      </button>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1">
                    {activeRunId && (
                      <button
                        type="button"
                        onClick={() =>
                          void stopHopliteThreadRun(auth, selectedThreadId, activeRunId).then(() =>
                            loadThreadDetail(selectedThreadId),
                          )
                        }
                        className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/10 px-2 py-0.5 text-xs text-rose-300 hover:bg-rose-500/20"
                      >
                        <SquareIcon className="size-3" /> Stop
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        void retryHopliteThread(auth, selectedThreadId).then(() =>
                          loadThreadDetail(selectedThreadId),
                        )
                      }
                      title="Retry run"
                      className="inline-flex items-center gap-1 rounded border border-border px-2 py-0.5 text-xs hover:bg-accent"
                    >
                      <RotateCcwIcon className="size-3" /> Retry
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void compactHopliteThread(auth, selectedThreadId).then(() =>
                          loadThreadDetail(selectedThreadId),
                        )
                      }
                      title="Compact thread context"
                      className="rounded border border-border px-2 py-0.5 text-xs hover:bg-accent"
                    >
                      Compact
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void exportHopliteThread(auth, selectedThreadId, "markdown").then((md) => {
                          const blob = new Blob([md], { type: "text/markdown" });
                          const a = document.createElement("a");
                          a.href = URL.createObjectURL(blob);
                          a.download = `hoplite-${selectedThreadId}.md`;
                          a.click();
                          URL.revokeObjectURL(a.href);
                        });
                      }}
                      title="Export Markdown"
                      className="rounded border border-border p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <DownloadIcon className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateHopliteThread(auth, selectedThreadId, {
                          archived: !activeThread?.archived,
                        }).then(() => {
                          void loadThreadDetail(selectedThreadId);
                          void loadThreads();
                        })
                      }
                      title={activeThread?.archived ? "Unarchive" : "Archive"}
                      className="rounded border border-border p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <ArchiveIcon className="size-3.5" />
                    </button>
                    <a
                      href={hopliteThreadWebUrl(selectedThreadId)}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Open in Hoplite web app"
                      className="rounded border border-border p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      <ExternalLinkIcon className="size-3.5" />
                    </a>
                    <button
                      type="button"
                      onClick={() => setInspectorOpen((v) => !v)}
                      title="Toggle Inspector Drawer"
                      className={cn(
                        "rounded border p-1",
                        inspectorOpen
                          ? "border-primary/50 bg-accent text-foreground"
                          : "border-border text-muted-foreground hover:bg-accent",
                      )}
                    >
                      <PanelRightIcon className="size-3.5" />
                    </button>
                  </div>
                </div>

                {/* Conversation Timeline */}
                <div className="flex-1 space-y-3 overflow-auto p-4 text-xs">
                  {mergedMessages.map((msg) => {
                    const isUser = msg.role === "user";
                    const isTool = msg.role === "tool" || msg.kind === "tool";
                    const isSystem = msg.role === "system";
                    const text = extractMessageText(msg);
                    const meta = (msg.metadata ?? {}) as Record<string, unknown>;

                    if (isTool) {
                      const desc =
                        (typeof meta.description === "string" && meta.description.trim()) ||
                        text ||
                        (typeof meta.eventType === "string" ? meta.eventType : msg.id);
                      const hasDetails = meta.input !== undefined || meta.output !== undefined;
                      return (
                        <details
                          key={msg.id}
                          className="mr-4 rounded-lg border border-border bg-muted/15 px-3 py-1.5 text-xs"
                        >
                          <summary className="flex cursor-pointer items-center justify-between gap-2 text-muted-foreground">
                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                              <WrenchIcon className="size-3 shrink-0 text-sky-600 dark:text-sky-400" />
                              <span className="truncate text-foreground">{desc}</span>
                            </span>
                            <span className="shrink-0 text-2xs">
                              {formatHopliteRelativeTime(msg.createdAt)}
                            </span>
                          </summary>
                          {hasDetails && (
                            <div className="mt-2 space-y-1.5 border-t border-border pt-2 font-mono text-2xs">
                              {meta.input !== undefined && (
                                <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded bg-background/70 p-2">
                                  {typeof meta.input === "string"
                                    ? meta.input
                                    : JSON.stringify(meta.input, null, 2)}
                                </pre>
                              )}
                              {meta.output !== undefined && (
                                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded bg-background/70 p-2">
                                  {typeof meta.output === "string"
                                    ? meta.output
                                    : JSON.stringify(meta.output, null, 2)}
                                </pre>
                              )}
                            </div>
                          )}
                        </details>
                      );
                    }

                    if (isSystem) {
                      const isErr =
                        meta.kind === "error" ||
                        meta.eventType === "run.failed" ||
                        typeof meta.code === "string";
                      return (
                        <div
                          key={msg.id}
                          className={cn(
                            "mr-4 flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs",
                            isErr
                              ? "border-rose-500/35 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                              : "border-border bg-muted/20 text-muted-foreground",
                          )}
                        >
                          <div className="flex min-w-0 items-center gap-1.5">
                            <AlertCircleIcon className="size-3.5 shrink-0" />
                            <span className="truncate">{text || String(meta.code ?? "System event")}</span>
                          </div>
                          <span className="shrink-0 text-2xs opacity-75">
                            {formatHopliteRelativeTime(msg.createdAt)}
                          </span>
                        </div>
                      );
                    }

                    if (!isUser && !text && !msg.isDraft && (!msg.attachments || msg.attachments.length === 0)) {
                      return null;
                    }

                    return (
                      <div
                        key={msg.id}
                        className={cn(
                          "rounded-xl border p-3",
                          isUser
                            ? "ml-6 border-sky-500/30 bg-sky-500/[0.06]"
                            : "mr-4 border-border bg-muted/15",
                        )}
                      >
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-2xs text-muted-foreground">
                          <div className="flex items-center gap-1.5">
                            <span className="font-semibold text-foreground">
                              {isUser ? msg.author?.name || "You" : "Hoplite"}
                            </span>
                            {msg.model && <span className="font-mono text-2xs">{msg.model}</span>}
                            {msg.isDraft && (
                              <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-1.5 py-0.5 text-3xs text-emerald-700 dark:text-emerald-400">
                                <Loader2Icon className="size-2.5 animate-spin" /> streaming
                              </span>
                            )}
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span>{formatHopliteRelativeTime(msg.createdAt)}</span>
                            {!isUser && !msg.isDraft && acpClientRef.current && (
                              <>
                                <button
                                  type="button"
                                  title="Thumbs up"
                                  onClick={() =>
                                    void acpClientRef.current?.rateFeedback(
                                      selectedThreadId,
                                      "positive",
                                      msg.id,
                                    )
                                  }
                                  className="hover:text-emerald-600 dark:hover:text-emerald-400"
                                >
                                  <ThumbsUpIcon className="size-3" />
                                </button>
                                <button
                                  type="button"
                                  title="Thumbs down"
                                  onClick={() =>
                                    void acpClientRef.current?.rateFeedback(
                                      selectedThreadId,
                                      "negative",
                                      msg.id,
                                    )
                                  }
                                  className="hover:text-rose-600 dark:hover:text-rose-400"
                                >
                                  <ThumbsDownIcon className="size-3" />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                        {text && (
                          <ChatMarkdown text={text} cwd={undefined} isStreaming={Boolean(msg.isDraft)} />
                        )}
                        {msg.attachments && msg.attachments.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {msg.attachments.map((att, i) => (
                              <span
                                key={att.id ?? att.artifactId ?? i}
                                className="inline-flex items-center gap-1 rounded border border-border bg-background/70 px-2 py-0.5 font-mono text-2xs"
                              >
                                <PaperclipIcon className="size-2.5" />
                                {att.name ?? att.filename ?? "attachment"}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {/* Tool Activity for Latest Run */}
                  {activity.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-2xs font-medium text-muted-foreground">
                        Latest Run Tool Activity ({activity.length})
                      </div>
                      {activity.map((tool, idx) => {
                        const tid = tool.toolCallId ?? tool.id ?? String(idx);
                        return (
                          <ToolActivityRow
                            key={tid}
                            tool={tool}
                            fullOutput={fullToolOutputs[tid]}
                            loadingFull={loadingToolId === tid}
                            onLoadFullOutput={
                              tool.toolCallId && acpClientRef.current
                                ? () => {
                                    setLoadingToolId(tid);
                                    void acpClientRef.current
                                      ?.getToolDetail(selectedThreadId, tool.toolCallId!)
                                      .then((detail) => {
                                        setFullToolOutputs((prev) => ({
                                          ...prev,
                                          [tid]:
                                            typeof detail.output === "string"
                                              ? detail.output
                                              : JSON.stringify(detail, null, 2),
                                        }));
                                      })
                                      .finally(() => setLoadingToolId(null));
                                  }
                                : undefined
                            }
                          />
                        );
                      })}
                    </div>
                  )}

                  {/* Failed Run Card */}
                  {runFailure && (
                    <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
                      <div className="flex items-center justify-between gap-2 font-semibold text-rose-700 dark:text-rose-300">
                        <span>
                          {runFailure.title || "Run failed"}
                          {runFailure.code ? ` (${runFailure.code})` : ""}
                        </span>
                        {runFailure.retriable !== false && (
                          <button
                            type="button"
                            onClick={() =>
                              void retryHopliteThread(auth, selectedThreadId)
                                .then(() => loadThreadDetail(selectedThreadId))
                                .catch((err) =>
                                  setGlobalError(err instanceof Error ? err.message : String(err)),
                                )
                            }
                            className="rounded bg-rose-600 px-2 py-0.5 text-xs text-white"
                          >
                            Retry run
                          </button>
                        )}
                      </div>
                      {(runFailure.message || runFailure.error) && (
                        <p className="mt-1 text-rose-800 dark:text-rose-200/90">
                          {runFailure.message || runFailure.error}
                        </p>
                      )}
                      {runFailure.ledger && (
                        <div className="mt-1.5 font-mono text-2xs text-rose-700 dark:text-rose-200/75">
                          Available: {formatMicrosUsd(runFailure.ledger.availableMicros)} · Shortfall:{" "}
                          {formatMicrosUsd(runFailure.ledger.shortfallMicros)}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Above-Composer Banners: Approvals, Structured Questions, Shared Queue */}
                {(permissions.length > 0 || questions.length > 0 || queue.length > 0) && (
                  <div className="space-y-2 border-t border-border bg-muted/20 px-3 py-2 text-xs">
                    {permissions.map((perm) => (
                      <div
                        key={String(perm.requestId)}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2"
                      >
                        <div className="font-medium text-amber-200">Approval needed: {perm.title}</div>
                        <div className="flex gap-1.5">
                          {perm.options.map((opt) => (
                            <button
                              key={opt.optionId}
                              type="button"
                              onClick={() => {
                                void acpClientRef.current?.respondPermission(
                                  perm.requestId,
                                  opt.optionId,
                                );
                                setPermissions((prev) =>
                                  prev.filter((p) => p.requestId !== perm.requestId),
                                );
                              }}
                              className={cn(
                                "rounded px-2 py-0.5 text-xs font-medium",
                                opt.kind?.includes("reject")
                                  ? "border border-rose-500/40 text-rose-300 hover:bg-rose-500/15"
                                  : "bg-emerald-600 text-white hover:bg-emerald-500",
                              )}
                            >
                              {opt.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    ))}

                    {questions.map((q) => {
                      const firstItem = q.questions?.[0];
                      const freeVal = questionFreeText[q.id] ?? "";
                      return (
                        <div
                          key={q.id}
                          className="space-y-2 rounded-lg border border-sky-500/40 bg-sky-500/10 p-2.5"
                        >
                          <div className="font-medium text-sky-200">
                            {firstItem?.prompt || firstItem?.question || q.prompt || q.text || "Agent question"}
                          </div>
                          {firstItem?.options && firstItem.options.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {firstItem.options.map((opt) => (
                                <button
                                  key={opt.label}
                                  type="button"
                                  onClick={() =>
                                    void answerHopliteThreadQuestion(auth, selectedThreadId, q.id, {
                                      answer: opt.label,
                                    }).then(() => loadThreadDetail(selectedThreadId))
                                  }
                                  className="rounded border border-sky-400/40 bg-background/70 px-2 py-1 text-xs hover:bg-sky-500/20"
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                          )}
                          <div className="flex gap-1.5">
                            <input
                              value={freeVal}
                              onChange={(e) =>
                                setQuestionFreeText((prev) => ({ ...prev, [q.id]: e.target.value }))
                              }
                              placeholder="Or type a custom answer…"
                              className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              disabled={!freeVal.trim()}
                              onClick={() =>
                                void answerHopliteThreadQuestion(auth, selectedThreadId, q.id, {
                                  answer: freeVal.trim(),
                                }).then(() => {
                                  setQuestionFreeText((prev) => ({ ...prev, [q.id]: "" }));
                                  void loadThreadDetail(selectedThreadId);
                                })
                              }
                              className="rounded bg-sky-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                            >
                              Answer
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void answerHopliteThreadQuestion(auth, selectedThreadId, q.id, {
                                  answers: null,
                                }).then(() => loadThreadDetail(selectedThreadId))
                              }
                              className="rounded border border-border px-2 py-1 text-xs text-muted-foreground hover:bg-accent"
                            >
                              Decline
                            </button>
                          </div>
                        </div>
                      );
                    })}

                    {queue.length > 0 && (
                      <div className="space-y-1 rounded-lg border border-border bg-background/60 p-2">
                        <div className="flex items-center justify-between text-xs font-medium">
                          <span>Queued messages ({queue.length})</span>
                          <button
                            type="button"
                            onClick={() => void acpClientRef.current?.runQueueNow(selectedThreadId)}
                            className="inline-flex items-center gap-1 rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 text-2xs text-amber-300"
                          >
                            <ZapIcon className="size-3" /> Interrupt &amp; run now
                          </button>
                        </div>
                        {queue.map((qm) => (
                          <div
                            key={qm.messageId}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <span className="truncate text-muted-foreground">{qm.text}</span>
                            <button
                              type="button"
                              onClick={() =>
                                void acpClientRef.current?.deleteQueuedMessage(
                                  selectedThreadId,
                                  qm.messageId,
                                )
                              }
                              className="text-rose-400 hover:underline"
                            >
                              Remove
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Composer */}
                <div className="space-y-2 border-t border-border bg-muted/10 p-3 text-xs">
                  {compactsWarning && (
                    <div className="rounded border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs text-amber-200">
                      {compactsWarning}
                    </div>
                  )}

                  {pendingFiles.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {pendingFiles.map((f, idx) => (
                        <span
                          key={`${f.name}-${idx}`}
                          className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 text-xs"
                        >
                          <PaperclipIcon className="size-3" />
                          {f.name}
                          <button
                            type="button"
                            onClick={() =>
                              setPendingFiles((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <XIcon className="size-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}

                  <textarea
                    value={composerText}
                    onChange={(e) => setComposerText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.metaKey && !e.ctrlKey) {
                        e.preventDefault();
                        void handleSendMessage(activeRunId ? "queue" : undefined);
                      }
                    }}
                    rows={3}
                    placeholder={
                      activeRunId
                        ? "Agent is running — press Enter to Queue, or click Steer…"
                        : "Message Hoplite cloud agent (type /skill to invoke a project/org skill)…"
                    }
                    className="w-full resize-none rounded-lg border border-border bg-background p-2.5 text-xs outline-none focus:border-primary"
                  />

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <select
                        value={selectedModel}
                        onChange={(e) => void handleModelOrSettingChange("model", e.target.value)}
                        className="max-w-[180px] rounded border border-border bg-background px-2 py-1 text-xs"
                      >
                        {(models.length > 0
                          ? models
                          : [{ id: selectedModel || "claude-opus-5-5" }]
                        ).map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name ?? m.id}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedReasoning}
                        onChange={(e) =>
                          void handleModelOrSettingChange("reasoning", e.target.value)
                        }
                        className="rounded border border-border bg-background px-2 py-1 text-xs"
                      >
                        {["low", "medium", "high", "max"].map((lvl) => (
                          <option key={lvl} value={lvl}>
                            Reasoning: {lvl}
                          </option>
                        ))}
                      </select>

                      <select
                        value={selectedSpeed}
                        onChange={(e) => void handleModelOrSettingChange("speed", e.target.value)}
                        className="rounded border border-border bg-background px-2 py-1 text-xs"
                      >
                        <option value="standard">Speed: standard</option>
                        <option value="fast">Speed: fast</option>
                      </select>

                      {skills.length > 0 && (
                        <select
                          value=""
                          onChange={(e) => {
                            if (e.target.value) {
                              setComposerText((prev) => `/${e.target.value} ${prev}`);
                            }
                          }}
                          className="rounded border border-border bg-background px-2 py-1 text-xs"
                        >
                          <option value="">/skills ({skills.length})</option>
                          {skills.map((sk) => (
                            <option key={sk.name} value={sk.name}>
                              /{sk.name}
                            </option>
                          ))}
                        </select>
                      )}

                      <input
                        ref={fileInputRef}
                        type="file"
                        multiple
                        className="hidden"
                        onChange={(e) => {
                          const files = Array.from(e.target.files ?? []);
                          if (files.length > 0) setPendingFiles((prev) => [...prev, ...files]);
                          e.target.value = "";
                        }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        title="Attach files"
                        className="rounded border border-border p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                      >
                        <PaperclipIcon className="size-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {activeRunId && (
                        <>
                          <button
                            type="button"
                            disabled={sending || !composerText.trim()}
                            onClick={() => void handleSendMessage("steer")}
                            className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/25 disabled:opacity-40"
                          >
                            <ZapIcon className="size-3" /> Steer
                          </button>
                          <button
                            type="button"
                            disabled={sending || !composerText.trim()}
                            onClick={() => void handleSendMessage("queue")}
                            className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2.5 py-1 text-xs font-medium hover:bg-accent disabled:opacity-40"
                          >
                            Queue
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={sending || (!composerText.trim() && pendingFiles.length === 0)}
                        onClick={() => void handleSendMessage()}
                        className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1 text-xs font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
                      >
                        {sending ? (
                          <Loader2Icon className="size-3.5 animate-spin" />
                        ) : (
                          <SendIcon className="size-3.5" />
                        )}
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Right Collapsible Inspector Drawer (6 Sub-Tabs) */}
          {inspectorOpen && selectedThreadId && (
            <div className="flex w-96 shrink-0 flex-col border-l border-border bg-muted/10">
              <div className="flex items-center gap-0.5 overflow-x-auto border-b border-border p-1.5 text-xs">
                {(
                  [
                    ["diff", "Diff", FileDiffIcon],
                    ["pr", "PR", GitPullRequestIcon],
                    ["preview", "Preview", GlobeIcon],
                    ["checkpoints", "Checkpoints", HistoryIcon],
                    ["terminal", "Terminal", TerminalIcon],
                    ["usage", "Usage", BarChart3Icon],
                  ] as const
                ).map(([id, label, Icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setInspectorTab(id)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1 rounded px-2 py-1 font-medium",
                      inspectorTab === id
                        ? "bg-accent text-foreground"
                        : "text-muted-foreground hover:bg-accent/50",
                    )}
                  >
                    <Icon className="size-3" />
                    {label}
                  </button>
                ))}
              </div>

              <div className="min-h-0 flex-1 overflow-auto">
                {inspectorTab === "diff" && (
                  <div className="space-y-2 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Workspace Git Diff</span>
                      <button
                        type="button"
                        onClick={() => void loadInspectorData(selectedThreadId, "diff")}
                        className="rounded border border-border px-2 py-0.5 text-xs hover:bg-accent"
                      >
                        Refresh
                      </button>
                    </div>
                    {!diffData ? (
                      <div className="text-muted-foreground">No diff available yet.</div>
                    ) : diffData.unavailableReason ? (
                      <div className="rounded-lg border border-border bg-background/60 p-3 text-muted-foreground">
                        {diffData.unavailableReason}
                      </div>
                    ) : diffData.files.length === 0 && !diffData.rawPatch ? (
                      <div className="rounded-lg border border-border bg-background/60 p-3 text-muted-foreground">
                        Working tree is clean ({diffData.effectiveMode ?? diffData.mode ?? "uncommitted"} · 0 files changed).
                      </div>
                    ) : diffData.rawPatch ? (
                      <pre className="max-h-[70vh] overflow-auto whitespace-pre-wrap rounded-lg border border-border bg-background/80 p-2.5 font-mono text-xs">
                        {diffData.rawPatch}
                      </pre>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between rounded border border-border bg-background/60 px-2.5 py-1 text-xs text-muted-foreground">
                          <span className="capitalize">
                            {diffData.effectiveMode ?? diffData.mode ?? "uncommitted"} ·{" "}
                            {diffData.stats?.files ?? diffData.files.length} file(s)
                          </span>
                          <span className="font-mono">
                            <span className="text-emerald-700 dark:text-emerald-400">
                              +{diffData.stats?.additions ?? 0}
                            </span>{" "}
                            <span className="text-rose-700 dark:text-rose-400">
                              -{diffData.stats?.deletions ?? 0}
                            </span>
                          </span>
                        </div>
                        {diffData.files.map((file) => (
                          <details
                            key={file.path}
                            open={diffData.files.length <= 5}
                            className="rounded-lg border border-border bg-background/70"
                          >
                            <summary className="flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 font-mono text-xs hover:bg-accent/40">
                              <span className="truncate font-medium">{file.path}</span>
                              <span className="shrink-0 text-2xs">
                                {file.state && (
                                  <span className="mr-1.5 rounded border border-border px-1 text-3xs uppercase text-muted-foreground">
                                    {file.state}
                                  </span>
                                )}
                                <span className="text-emerald-700 dark:text-emerald-400">
                                  +{file.additions ?? 0}
                                </span>{" "}
                                <span className="text-rose-700 dark:text-rose-400">
                                  -{file.deletions ?? 0}
                                </span>
                              </span>
                            </summary>
                            {file.patch ? (
                              <pre className="max-h-80 overflow-auto border-t border-border p-2 font-mono text-2xs leading-relaxed">
                                {file.patch.split("\n").map((line, i) => (
                                  <div
                                    key={i}
                                    className={cn(
                                      line.startsWith("+") && !line.startsWith("+++")
                                        ? "bg-emerald-500/12 text-emerald-800 dark:text-emerald-300"
                                        : line.startsWith("-") && !line.startsWith("---")
                                          ? "bg-rose-500/12 text-rose-800 dark:text-rose-300"
                                          : line.startsWith("@@")
                                            ? "text-sky-700 dark:text-sky-400"
                                            : "text-foreground/85",
                                    )}
                                  >
                                    {line}
                                  </div>
                                ))}
                              </pre>
                            ) : file.truncated ? (
                              <div className="border-t border-border p-2 text-xs text-muted-foreground">
                                Patch truncated ({file.truncatedReason ?? "file too large"}).
                              </div>
                            ) : null}
                          </details>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === "pr" && (
                  <div className="space-y-3 p-3 text-xs">
                    {!prStatus ? (
                      <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                        <div className="font-semibold">No Pull Request yet</div>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void createHoplitePr(auth, selectedThreadId, { draft: true }).then(() =>
                                loadInspectorData(selectedThreadId, "pr"),
                              )
                            }
                            className="rounded bg-primary px-2.5 py-1 font-medium text-primary-foreground"
                          >
                            Create Draft PR
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void createHoplitePr(auth, selectedThreadId, { draft: false }).then(() =>
                                loadInspectorData(selectedThreadId, "pr"),
                              )
                            }
                            className="rounded border border-border px-2.5 py-1 hover:bg-accent"
                          >
                            Create Ready PR
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="font-semibold">
                                #{prStatus.number} {prStatus.title}
                              </div>
                              <div className="font-mono text-2xs text-muted-foreground">
                                {prStatus.repoFullName} · {prStatus.headRef} → {prStatus.baseRef}
                              </div>
                            </div>
                            {prStatus.url && (
                              <a
                                href={prStatus.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="rounded border border-border p-1 hover:bg-accent"
                              >
                                <ExternalLinkIcon className="size-3.5" />
                              </a>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 text-2xs">
                            <span className="rounded border border-border px-1.5 py-0.5">
                              {prStatus.draft ? "Draft" : prStatus.state ?? "Open"}
                            </span>
                            {prStatus.verdict?.label && (
                              <span className="rounded border border-emerald-500/35 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-400">
                                {prStatus.verdict.label}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {prStatus.draft && (
                              <button
                                type="button"
                                onClick={() =>
                                  void markHoplitePrReady(auth, selectedThreadId).then(() =>
                                    loadInspectorData(selectedThreadId, "pr"),
                                  )
                                }
                                className="rounded border border-border px-2 py-1 text-xs hover:bg-accent"
                              >
                                Mark Ready
                              </button>
                            )}
                            {prStatus.headSha && (
                              <button
                                type="button"
                                disabled={prStatus.canMerge === false}
                                onClick={() =>
                                  void mergeHoplitePr(auth, selectedThreadId, {
                                    expectedHeadSha: prStatus.headSha!,
                                    mergeMethod: prStatus.defaultMergeMethod,
                                    pullRequestId: prStatus.id,
                                  }).then(() => loadInspectorData(selectedThreadId, "pr"))
                                }
                                className="inline-flex items-center gap-1 rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-500 disabled:opacity-40"
                              >
                                <GitMergeIcon className="size-3" /> Merge PR
                              </button>
                            )}
                          </div>
                        </div>

                        {/* PR Auto-Fix & Auto-Merge Loop */}
                        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                          <div className="flex items-center justify-between font-semibold">
                            <span>PR Auto-Fix Review Loop</span>
                            <span className="font-mono text-2xs text-muted-foreground">
                              {reviewLoop?.status ?? "disabled"}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                void updateHoplitePrReviewLoop(auth, selectedThreadId, {
                                  enabled: !reviewLoop?.enabled,
                                }).then(setReviewLoop)
                              }
                              className={cn(
                                "rounded border px-2 py-1 text-xs",
                                reviewLoop?.enabled
                                  ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                                  : "border-border hover:bg-accent",
                              )}
                            >
                              Auto-Fix: {reviewLoop?.enabled ? "ON" : "OFF"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void updateHoplitePrReviewLoop(auth, selectedThreadId, {
                                  autoMerge: !reviewLoop?.autoMerge,
                                }).then(setReviewLoop)
                              }
                              className={cn(
                                "rounded border px-2 py-1 text-xs",
                                reviewLoop?.autoMerge
                                  ? "border-sky-500/40 bg-sky-500/15 text-sky-300"
                                  : "border-border hover:bg-accent",
                              )}
                            >
                              Auto-Merge: {reviewLoop?.autoMerge ? "ON" : "OFF"}
                            </button>
                          </div>
                          {reviewLoop?.blockedReason && (
                            <div className="text-xs text-amber-300">
                              Blocked: {reviewLoop.blockedReason}
                            </div>
                          )}
                        </div>

                        {/* CI Check Runs */}
                        {prStatus.checkRuns && prStatus.checkRuns.length > 0 && (
                          <div className="space-y-1">
                            <div className="font-semibold text-muted-foreground">Checks</div>
                            {prStatus.checkRuns.map((cr, i) => (
                              <div
                                key={`${cr.name}-${i}`}
                                className="flex items-center justify-between rounded border border-border bg-background/50 px-2 py-1"
                              >
                                <span className="truncate">{cr.name}</span>
                                <span className="font-mono text-2xs text-muted-foreground">
                                  {cr.conclusion ?? cr.status}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* PR Comments */}
                        {prComments.length > 0 && (
                          <div className="space-y-1.5">
                            <div className="font-semibold text-muted-foreground">
                              Review Comments ({prComments.length})
                            </div>
                            {prComments.map((c) => (
                              <div
                                key={c.id}
                                className="space-y-1 rounded border border-border bg-background/60 p-2"
                              >
                                <div className="flex items-center justify-between text-2xs text-muted-foreground">
                                  <span>
                                    {typeof c.author === "string"
                                      ? c.author
                                      : c.author?.login ?? c.author?.name ?? "reviewer"}
                                    {c.path ? ` · ${c.path}` : ""}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setComposerText(
                                        (prev) =>
                                          `${prev ? `${prev}\n\n` : ""}Address PR comment (${c.path ?? "review"}): ${c.body ?? ""}`,
                                      )
                                    }
                                    className="text-sky-400 hover:underline"
                                  >
                                    Send to composer
                                  </button>
                                </div>
                                <div className="whitespace-pre-wrap text-xs">{c.body}</div>
                              </div>
                            ))}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                )}

                {inspectorTab === "preview" && (
                  <div className="space-y-3 p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">Managed Preview</span>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            void startHopliteThreadPreview(auth, selectedThreadId).then(
                              setPreviewState,
                            )
                          }
                          className="inline-flex items-center gap-1 rounded bg-primary px-2 py-1 text-xs font-medium text-primary-foreground"
                        >
                          <PlayIcon className="size-3" /> Start Preview
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadInspectorData(selectedThreadId, "preview")}
                          className="rounded border border-border p-1 hover:bg-accent"
                        >
                          <RefreshCwIcon className="size-3" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground">Status</span>
                        <span className="font-mono font-medium">
                          {previewState?.status ?? "unknown"}
                        </span>
                      </div>
                      {previewState?.reason && (
                        <div className="text-xs text-amber-300">{previewState.reason}</div>
                      )}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <a
                          href={previewState?.webUrl || hopliteThreadWebUrl(selectedThreadId, "preview")}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs hover:bg-accent"
                        >
                          Open in Hoplite Web <ExternalLinkIcon className="size-3" />
                        </a>
                        {previewState?.url && (
                          <a
                            href={previewState.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-xs text-sky-300 hover:bg-sky-500/20"
                          >
                            Open Signed URL (1h) <ExternalLinkIcon className="size-3" />
                          </a>
                        )}
                      </div>
                    </div>

                    {previewState?.ports && previewState.ports.length > 0 && (
                      <div className="space-y-1.5">
                        <div className="font-semibold text-muted-foreground">Ports</div>
                        {previewState.ports.map((port) => (
                          <div
                            key={port.port}
                            className="flex items-center justify-between rounded border border-border bg-background/60 px-2.5 py-1.5"
                          >
                            <div>
                              <span className="font-mono font-semibold">:{port.port}</span>{" "}
                              <span className="text-muted-foreground">{port.name}</span>
                            </div>
                            <a
                              href={port.url || port.webUrl || hopliteThreadWebUrl(selectedThreadId, "preview")}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-sky-400 hover:underline"
                            >
                              {port.status ?? "open"} <ExternalLinkIcon className="size-3" />
                            </a>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {inspectorTab === "checkpoints" && (
                  <div className="space-y-3 p-3 text-xs">
                    <div className="font-semibold">Checkpoints ({checkpoints.length})</div>
                    {checkpoints.length === 0 ? (
                      <div className="text-muted-foreground">No durable checkpoints yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {checkpoints.map((cp, i) => {
                          const cid = cp.checkpointId ?? cp.id ?? String(i);
                          return (
                            <div
                              key={cid}
                              className="flex items-center justify-between gap-2 rounded border border-border bg-background/60 p-2"
                            >
                              <div className="min-w-0">
                                <div className="truncate font-medium">
                                  {cp.preview || cp.summary || cid}
                                </div>
                                <div className="text-2xs text-muted-foreground">
                                  {formatHopliteRelativeTime(cp.createdAt)}
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (!window.confirm("Restore this checkpoint? Later replies will be discarded.")) return;
                                  void restoreHopliteCheckpoint(auth, selectedThreadId, cid).then(
                                    () => loadThreadDetail(selectedThreadId),
                                  );
                                }}
                                className="shrink-0 rounded border border-amber-500/40 px-2 py-0.5 text-xs text-amber-300 hover:bg-amber-500/15"
                              >
                                Restore
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="space-y-2 border-t border-border pt-3">
                      <div className="font-semibold">Workspace Recovery</div>
                      <pre className="max-h-36 overflow-auto whitespace-pre-wrap rounded border border-border bg-background/60 p-2 font-mono text-2xs">
                        {recoveryState ? JSON.stringify(recoveryState, null, 2) : "Workspace healthy"}
                      </pre>
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm("Trigger workspace recovery on this thread?")) return;
                          void triggerHopliteWorkspaceRecovery(auth, selectedThreadId, {
                            action: "recover",
                          }).then(() => loadInspectorData(selectedThreadId, "checkpoints"));
                        }}
                        className="rounded border border-border px-2.5 py-1 text-xs hover:bg-accent"
                      >
                        Trigger Recovery
                      </button>
                    </div>
                  </div>
                )}

                {inspectorTab === "terminal" && (
                  <HopliteSandboxTerminal
                    threadId={selectedThreadId}
                    projectId={activeProjectId}
                    auth={auth}
                    cliAuth={cliAuth}
                  />
                )}

                {inspectorTab === "usage" && (
                  <div className="space-y-3 p-3 text-xs">
                    <div className="font-semibold">Thread Context &amp; Spend</div>
                    <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
                      {threadUsage?.used !== undefined && threadUsage?.size ? (
                        <div>
                          <div className="mb-1 flex justify-between text-xs">
                            <span>Context window</span>
                            <span className="font-mono">
                              {Math.round((100 * threadUsage.used) / threadUsage.size)}%
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-muted">
                            <div
                              className="h-full bg-sky-500"
                              style={{
                                width: `${Math.min(100, Math.round((100 * threadUsage.used) / threadUsage.size))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ) : null}

                      <div className="grid grid-cols-2 gap-2 pt-1 font-mono text-xs">
                        <div>
                          <div className="text-2xs text-muted-foreground">Total</div>
                          <div>
                            {threadUsage?.costBreakdown?.totalUsd !== undefined
                              ? `$${threadUsage.costBreakdown.totalUsd.toFixed(4)}`
                              : formatMicrosUsd(threadUsage?.totalCostMicros ?? threadUsage?.costMicros)}
                          </div>
                        </div>
                        <div>
                          <div className="text-2xs text-muted-foreground">LLM / VM</div>
                          <div>
                            {threadUsage?.costBreakdown?.llmUsd !== undefined
                              ? `$${threadUsage.costBreakdown.llmUsd.toFixed(3)} / $${(threadUsage.costBreakdown.vmUsd ?? 0).toFixed(3)}`
                              : threadUsage?.llmCostMicros !== undefined || threadUsage?.vmCostMicros !== undefined
                                ? `${formatMicrosUsd(threadUsage?.llmCostMicros ?? 0)} / ${formatMicrosUsd(threadUsage?.vmCostMicros ?? 0)}`
                                : "—"}
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5 rounded-lg border border-border bg-background/60 p-3">
                      <div className="font-medium">Thread Spend Limit (USD)</div>
                      <div className="flex gap-1.5">
                        <input
                          value={spendLimitDraft}
                          onChange={(e) => setSpendLimitDraft(e.target.value)}
                          placeholder="e.g. 5.00 (blank = unlimited)"
                          className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const n = Number.parseFloat(spendLimitDraft);
                            void updateHopliteThread(auth, selectedThreadId, {
                              spendLimitMicros:
                                Number.isFinite(n) && n > 0 ? Math.round(n * 1_000_000) : null,
                            }).then(() => loadThreadDetail(selectedThreadId));
                          }}
                          className="rounded bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"
                        >
                          Save
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* New Thread Modal */}
      {showNewThreadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-lg space-y-3 rounded-xl border border-border bg-background p-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <SparklesIcon className="size-4 text-sky-400" />
                <span>New Hoplite Cloud Thread</span>
              </div>
              <button type="button" onClick={() => setShowNewThreadModal(false)}>
                <XIcon className="size-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={newThreadProjectId}
                onChange={(e) => setNewThreadProjectId(e.target.value)}
                className="rounded border border-border bg-background px-2 py-1.5"
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                value={newThreadTitle}
                onChange={(e) => setNewThreadTitle(e.target.value)}
                placeholder="Optional title"
                className="rounded border border-border bg-background px-2 py-1.5"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <select
                value={selectedModel}
                onChange={(e) => setSelectedModel(e.target.value)}
                className="rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="">Workspace default model</option>
                {models.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name ?? m.id}
                  </option>
                ))}
              </select>
              <select
                value={selectedReasoning}
                onChange={(e) => setSelectedReasoning(e.target.value)}
                className="rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="">Default reasoning</option>
                {(models.find((m) => m.id === selectedModel)?.reasoningLevels ?? [
                  "none",
                  "low",
                  "medium",
                  "high",
                  "xhigh",
                  "max",
                ]).map((r) => (
                  <option key={r} value={r}>
                    Reasoning: {r}
                  </option>
                ))}
              </select>
              <input
                value={newThreadSpendUsd}
                onChange={(e) => setNewThreadSpendUsd(e.target.value)}
                placeholder="Max USD (opt)"
                className="rounded border border-border bg-background px-2 py-1.5 font-mono"
              />
            </div>

            <textarea
              value={newThreadPrompt}
              onChange={(e) => setNewThreadPrompt(e.target.value)}
              rows={4}
              placeholder="Describe the task for the Hoplite cloud agent…"
              className="w-full rounded border border-border bg-background p-2.5 outline-none focus:border-primary"
            />

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <input
                  ref={newThreadFileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    const files = Array.from(e.target.files ?? []);
                    if (files.length > 0) setNewThreadFiles((prev) => [...prev, ...files]);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => newThreadFileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 hover:bg-accent"
                >
                  <PaperclipIcon className="size-3.5" />
                  Attach ({newThreadFiles.length})
                </button>
              </div>
              <button
                type="button"
                disabled={sending || !newThreadPrompt.trim()}
                onClick={() => void handleCreateThread()}
                className="inline-flex items-center gap-1 rounded bg-primary px-3 py-1.5 font-medium text-primary-foreground disabled:opacity-40"
              >
                {sending ? <Loader2Icon className="size-3.5 animate-spin" /> : <PlayIcon className="size-3.5" />}
                Launch Thread
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Auth & Connection Settings Modal */}
      {showAuthModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-background p-4 text-xs shadow-2xl">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-sm font-semibold">
                <KeyRoundIcon className="size-4 text-sky-400" />
                <span>Hoplite Authentication &amp; ACP Settings</span>
              </div>
              <button type="button" onClick={() => setShowAuthModal(false)}>
                <XIcon className="size-4" />
              </button>
            </div>

            <div className="space-y-1 rounded-lg border border-border bg-muted/20 p-2.5">
              <div className="flex items-center justify-between font-medium">
                <span>Local Hoplite CLI (`hoplite login`)</span>
                <span
                  className={cn(
                    "inline-flex items-center gap-1 text-xs",
                    cliAuth?.configured
                      ? "text-emerald-700 dark:text-emerald-400"
                      : "text-amber-700 dark:text-amber-300",
                  )}
                >
                  {cliAuth?.configured ? (
                    <>
                      <CheckCircle2Icon className="size-3.5" /> Signed in
                    </>
                  ) : (
                    "Not signed in"
                  )}
                </span>
              </div>
              <div className="text-xs text-muted-foreground">
                CLI installed: {cliAuth?.cliInstalled ? "yes" : "no"} · Terminal/Exec eligible:{" "}
                {cliAuth?.terminalEligible ? "yes" : "no"}
              </div>
              {cliAuth?.credentialFormatError && (
                <div className="text-xs text-rose-400">{cliAuth.credentialFormatError}</div>
              )}
              {cliAuth && cliAuth.workspaces.length > 1 && (
                <div className="pt-1">
                  <label className="block text-2xs text-muted-foreground">Workspace</label>
                  <select
                    value={cliAuth.selectedOrgId ?? ""}
                    onChange={(e) =>
                      void saveHopliteSelectedWorkspace(e.target.value).then(() => refreshCliAuth())
                    }
                    className="mt-0.5 w-full rounded border border-border bg-background px-2 py-1"
                  >
                    {cliAuth.workspaces.map((w) => (
                      <option key={w.orgId} value={w.orgId}>
                        {w.orgName || w.orgSlug || w.orgId} ({w.keyPrefix}…)
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="block font-medium">Authentication Mode</label>
              <select
                value={config.authMode}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, authMode: e.target.value as HopliteAuthMode }))
                }
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="cli">CLI key only (recommended — server-side via :3774)</option>
                <option value="hybrid">Hybrid (Personal key for REST + CLI key for Terminal/Exec)</option>
                <option value="key">Personal API key only (device-local browser storage)</option>
              </select>
            </div>

            {(config.authMode === "key" || config.authMode === "hybrid") && (
              <div className="space-y-1.5">
                <label className="block font-medium">
                  Personal API Key (<code>hop_...</code>, never synced)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type={showKeyPlain ? "text" : "password"}
                    value={keyDraft}
                    onChange={(e) => setKeyDraft(e.target.value)}
                    placeholder="hop_..."
                    className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1.5 font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKeyPlain((v) => !v)}
                    className="rounded border border-border px-2"
                  >
                    {showKeyPlain ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                  </button>
                  {config.apiKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setKeyDraft("");
                        setConfig(clearHopliteLocalKey());
                      }}
                      className="rounded border border-rose-500/40 px-2 text-rose-400"
                    >
                      <Trash2Icon className="size-3.5" />
                    </button>
                  )}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block font-medium">
                Default ACP Fallback Project (for non-repo T3 probe)
              </label>
              <select
                value={config.defaultProjectId}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, defaultProjectId: e.target.value }))
                }
                className="w-full rounded border border-border bg-background px-2 py-1.5"
              >
                <option value="">None (use repo-linked project only)</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.id})
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={config.liveStream}
                onChange={(e) => setConfig((prev) => ({ ...prev, liveStream: e.target.checked }))}
              />
              <span>Enable live SSE event &amp; draft streaming</span>
            </label>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="rounded border border-border px-3 py-1.5 hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveAuth()}
                className="rounded bg-primary px-3 py-1.5 font-medium text-primary-foreground"
              >
                Save &amp; Connect
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
