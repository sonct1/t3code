import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  AlertCircleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  BarChart3Icon,
  BellIcon,
  BellOffIcon,
  BotIcon,
  CheckIcon,
  ClipboardCopyIcon,
  Code2Icon,
  CpuIcon,
  DownloadIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FolderIcon,
  GitPullRequestIcon,
  HistoryIcon,
  KeyRoundIcon,
  ListTodoIcon,
  Loader2Icon,
  MailOpenIcon,
  PaperclipIcon,
  PencilIcon,
  PinIcon,
  PlayIcon,
  PlusIcon,
  RadioIcon,
  RefreshCwIcon,
  SearchIcon,
  SendIcon,
  ServerIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SquareIcon,
  UserPlusIcon,
  UsersIcon,
  Wand2Icon,
  WrenchIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";

import ChatMarkdown from "../components/ChatMarkdown";
import { useSidebar } from "../components/ui/sidebar";
import { cn } from "../lib/utils";
import {
  CapyApiError,
  archiveCapyThread,
  attachCapyThreadProject,
  buildCapyToT3AcpLinkMap,
  cancelQueuedCapyMessage,
  capyThreadWebUrl,
  checkLocalCapyAcpKeyStatus,
  clearCapyLocalKey,
  createCapyThread,
  dedupeAndSortCapyThreads,
  detachCapyThreadProject,
  exportCapyThreadAsMarkdown,
  extractCapyThreadId,
  fetchAllCapyThreadMessages,
  fetchLocalCapyAcpSessions,
  fileCapyThreadsInFolder,
  formatCapyRelativeTime,
  getCapyThread,
  getCapyThreadAttachmentDownloadUrl,
  getCapyUsageBalance,
  interruptCapyThread,
  joinCapyThread,
  leaveCapyThread,
  listCapyCaptains,
  listCapyDocks,
  listCapyFolders,
  listCapyFolderThreads,
  listCapyMessageVersions,
  listCapyModels,
  listCapyProjects,
  listCapySubagentMessages,
  listCapySubagents,
  listCapyThreadAttachments,
  listCapyThreads,
  listCapyUsers,
  loadCapyLocalConfig,
  markCapyThreadRead,
  markCapyThreadUnread,
  mergeCapyMessages,
  pinCapyThreads,
  regenerateCapyThreadTitle,
  removeCapyThreadsFromFolder,
  renameCapyThread,
  saveCapyLocalConfig,
  sendCapyMessage,
  sendQueuedCapyMessageNow,
  streamCapySse,
  subscribeCapyThread,
  syncCapyKeyToLocalAcp,
  takeOverCapyThread,
  unarchiveCapyThread,
  unpinCapyThreads,
  unsubscribeCapyThread,
  uploadCapyFiles,
  type CapyCaptain,
  type CapyDeliveryMode,
  type CapyDock,
  type CapyDockPool,
  type CapyFolder,
  type CapyLocalConfig,
  type CapyMachineSize,
  type CapyMessage,
  type CapyModelItem,
  type CapyProject,
  type CapyReasoningMode,
  type CapySubagent,
  type CapyT3AcpCandidate,
  type CapyThread,
  type CapyThreadAttachment,
  type CapyUsageBalance,
  type CapyUser,
} from "./capyApi";
import {
  CapyAutomationsTab,
  CapyCaptainsTab,
  CapyInfraTab,
  CapyIssuesTab,
  CapyReviewsTab,
  CapyStatusDotGrid,
  CapyUsageTab,
} from "./CapySecondaryTabs";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

type CapyMainTab =
  | "threads"
  | "captains"
  | "infra"
  | "issues"
  | "reviews"
  | "automations"
  | "usage";

const MACHINE_SIZES: CapyMachineSize[] = ["small", "medium", "large", "ultra", "hyper", "bigguy"];
const ALL_REASONING_MODES: CapyReasoningMode[] = [
  "none",
  "instant",
  "minimal",
  "low",
  "medium",
  "high",
  "xhigh",
  "max",
  "persistent",
];
const INITIAL_VISIBLE_MESSAGES = 120;
const MAX_CACHED_THREADS = 30;

interface LiveStreamFrame {
  kind: "assistant" | "tool";
  callId: string;
  name?: string | undefined;
  text: string;
}

interface CachedThreadEntry {
  messages: CapyMessage[];
  cursor?: string | undefined;
  touchedAt: number;
}

function formatBalanceLabel(b: CapyUsageBalance | null): string | null {
  if (!b) return null;
  if (b.unlimited) return "Unlimited";
  const val =
    typeof b.remainingDollars === "number"
      ? b.remainingDollars
      : typeof b.remainingUsd === "number"
        ? b.remainingUsd
        : typeof b.balance === "number"
          ? b.balance
          : typeof b.credits === "number"
            ? b.credits
            : null;
  if (val === null) return null;
  const cur = (b.currency || "USD").toUpperCase();
  return cur === "USD" ? `$${val.toFixed(2)}` : `${val.toFixed(2)} ${cur}`;
}

function formatModelLabel(m: CapyModelItem): string {
  const id = m.modelId || m.id || "";
  const base = m.displayName || m.name || m.label || id;
  if (m.billing && m.billing !== "Capy API") return `${base} · ${m.billing}`;
  return base;
}

function isThreadUnread(t: CapyThread): boolean {
  return Boolean(t.hasUnreads ?? t.unread);
}

function resolveThreadDock(t: CapyThread): string | null {
  return t.dock || t.dockId || null;
}

export function CustomCapyView({ initialThreadId = null }: { initialThreadId?: string | null }) {
  const router = useRouter();
  const { open: mainSidebarOpen } = useSidebar();
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const t3Groups = useCustomWorkspaceStore((s) => s.groups);
  const { allThreads: t3Threads, groupOfThread } = useCustomThreadsData();

  const [config, setConfig] = useState<CapyLocalConfig>(() => loadCapyLocalConfig());
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [acpKeySynced, setAcpKeySynced] = useState<boolean>(false);
  const [acpSessionMap, setAcpSessionMap] = useState<Record<string, string>>({});

  // Settings drafts
  const [draftKey, setDraftKey] = useState(config.apiKey);
  const [draftLiveStream, setDraftLiveStream] = useState(config.liveStream);
  const [draftSyncAcp, setDraftSyncAcp] = useState(true);
  const [alsoClearAcpOnDisconnect, setAlsoClearAcpOnDisconnect] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [testingConn, setTestingConn] = useState(false);
  const [connError, setConnError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<CapyMainTab>("threads");
  const [bannerError, setBannerError] = useState<string | null>(null);

  // Catalog & meta
  const [models, setModels] = useState<CapyModelItem[]>([]);
  const [defaultModelId, setDefaultModelId] = useState<string>("");
  const [projects, setProjects] = useState<CapyProject[]>([]);
  const [docks, setDocks] = useState<CapyDock[]>([]);
  const [pools, setPools] = useState<CapyDockPool[]>([]);
  const [folders, setFolders] = useState<CapyFolder[]>([]);
  const [folderThreadIds, setFolderThreadIds] = useState<Record<string, Set<string>>>({});
  const [captains, setCaptains] = useState<CapyCaptain[]>([]);
  const [users, setUsers] = useState<CapyUser[]>([]);
  const [balance, setBalance] = useState<CapyUsageBalance | null>(null);
  const [selectedCaptainId, setSelectedCaptainId] = useState<string | null>(null);

  // Threads state
  const [threads, setThreads] = useState<CapyThread[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId);
  const [selectedThreadMeta, setSelectedThreadMeta] = useState<CapyThread | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState(Boolean(initialThreadId));

  // Capy-native sidebar filters
  const [searchQuery, setSearchQuery] = useState("");
  const [smartView, setSmartView] = useState<"all" | "needsYou" | "unread" | "acp">("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  // Transcript, Attachments, Versions & SSE state (race-guarded + LRU cached)
  const [messages, setMessages] = useState<CapyMessage[]>([]);
  const messagesCacheRef = useRef<Map<string, CachedThreadEntry>>(new Map());
  const selectedThreadIdRef = useRef<string | null>(selectedThreadId);
  const threadLoadAbortRef = useRef<AbortController | null>(null);
  const lastEventIdRef = useRef<string | undefined>(undefined);

  const [loadingMessages, setLoadingMessages] = useState(false);
  const [transcriptReadyForSse, setTranscriptReadyForSse] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_MESSAGES);
  const [subagents, setSubagents] = useState<CapySubagent[]>([]);
  const [activeSubagentId, setActiveSubagentId] = useState<string | null>(null);
  const [subagentMessages, setSubagentMessages] = useState<CapyMessage[]>([]);
  const [loadingSubagentMsgs, setLoadingSubagentMsgs] = useState(false);
  const [attachments, setAttachments] = useState<CapyThreadAttachment[]>([]);
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [versionsForMsgId, setVersionsForMsgId] = useState<string | null>(null);
  const [msgVersions, setMsgVersions] = useState<CapyMessage[]>([]);

  const [sseConnected, setSseConnected] = useState(false);
  const [liveFrames, setLiveFrames] = useState<LiveStreamFrame[]>([]);

  // Transcript UI toggles
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);

  // Capy-native Composer state
  const [composerText, setComposerText] = useState("");
  const [composerDelivery, setComposerDelivery] = useState<CapyDeliveryMode>("steer");
  const [composerModelId, setComposerModelId] = useState<string>("");
  const [composerReasoning, setComposerReasoning] = useState<CapyReasoningMode | "">("");
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [composerFiles, setComposerFiles] = useState<Array<{ fileId: string; name: string }>>([]);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [sendingMsg, setSendingMsg] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  // New Thread modal
  const [newThreadOpen, setNewThreadOpen] = useState(false);
  const [ntTitle, setNtTitle] = useState("");
  const [ntMessage, setNtMessage] = useState("");
  const [ntProjectId, setNtProjectId] = useState("");
  const [ntModelId, setNtModelId] = useState("");
  const [ntReasoning, setNtReasoning] = useState<CapyReasoningMode | "">("");
  const [ntSpeed, setNtSpeed] = useState<"standard" | "fast" | "ultrafast" | "pro" | "daybreak">("standard");
  const [ntTarget, setNtTarget] = useState<string>("cloud");
  const [ntMachineSize, setNtMachineSize] = useState<CapyMachineSize>("medium");
  const [ntCaptainId, setNtCaptainId] = useState("");
  const [ntEnvRaw, setNtEnvRaw] = useState("");
  const [creatingThread, setCreatingThread] = useState(false);

  const isConnected = Boolean(config.apiKey.trim());

  const showError = useCallback((err: unknown) => {
    setBannerError(err instanceof Error ? err.message : String(err));
  }, []);

  const writeCache = useCallback(
    (threadId: string, nextMessages: CapyMessage[], cursor?: string) => {
      const cache = messagesCacheRef.current;
      cache.set(threadId, {
        messages: nextMessages,
        cursor: cursor ?? cache.get(threadId)?.cursor,
        touchedAt: Date.now(),
      });
      if (cache.size > MAX_CACHED_THREADS) {
        let oldestKey: string | null = null;
        let oldestTs = Infinity;
        for (const [k, v] of cache.entries()) {
          if (v.touchedAt < oldestTs) {
            oldestTs = v.touchedAt;
            oldestKey = k;
          }
        }
        if (oldestKey) cache.delete(oldestKey);
      }
    },
    [],
  );

  const resetAllAccountState = useCallback(() => {
    threadLoadAbortRef.current?.abort();
    messagesCacheRef.current.clear();
    lastEventIdRef.current = undefined;
    setThreads([]);
    setNextCursor(undefined);
    setSelectedThreadId(null);
    setSelectedThreadMeta(null);
    setMessages([]);
    setSubagents([]);
    setActiveSubagentId(null);
    setSubagentMessages([]);
    setAttachments([]);
    setLiveFrames([]);
    setModels([]);
    setProjects([]);
    setDocks([]);
    setPools([]);
    setFolders([]);
    setFolderThreadIds({});
    setCaptains([]);
    setUsers([]);
    setBalance(null);
    setBannerError(null);
  }, []);

  useEffect(() => {
    selectedThreadIdRef.current = selectedThreadId;
  }, [selectedThreadId]);

  useEffect(() => {
    void checkLocalCapyAcpKeyStatus().then((configured) => {
      setAcpKeySynced(configured);
      // Auto-provision ~/.config/capy/api-key if user already connected in localStorage
      if (!configured && config.apiKey.trim()) {
        void syncCapyKeyToLocalAcp(config.apiKey).then(setAcpKeySynced);
      }
    });
    void fetchLocalCapyAcpSessions().then(setAcpSessionMap);
  }, [config.apiKey]);

  const t3AcpCandidates = useMemo<CapyT3AcpCandidate[]>(() => {
    const groupById = new Map(t3Groups.map((g) => [g.id, g]));
    return t3Threads.map((t) => {
      const grpId = groupOfThread.get(t.key) ?? null;
      const grpObj = grpId ? groupById.get(grpId) : undefined;
      return {
        key: t.key,
        id: t.id,
        environmentId: t.environmentId,
        title: t.title,
        projectName: t.projectName,
        providerInstanceId: t.providerInstanceId ?? null,
        activeProviderThreadId: t.activeProviderThreadId ?? null,
        groupId: grpObj?.id ?? grpId,
        groupName: grpObj?.name ?? null,
        updatedAtMs: t.updatedAtMs,
      };
    });
  }, [t3Threads, t3Groups, groupOfThread]);

  const acpLinkMap = useMemo(
    () => buildCapyToT3AcpLinkMap(threads, t3AcpCandidates, acpSessionMap),
    [threads, t3AcpCandidates, acpSessionMap],
  );

  const projectNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) m.set(p.id, p.name || p.repoName || p.slug || p.id);
    return m;
  }, [projects]);

  const dockNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of docks) m.set(d.id, d.name || d.id);
    for (const p of pools) m.set(p.id, p.name ? `Pool: ${p.name}` : p.id);
    return m;
  }, [docks, pools]);

  // Real pinned thread IDs derived from Capy's `kind === "pinned"` folder (name is null for system Pinned folder)
  const pinnedFolder = useMemo(
    () =>
      folders.find((f) => f.kind === "pinned" || (f.name ?? "").toLowerCase() === "pinned") ?? null,
    [folders],
  );

  const isThreadPinned = useCallback(
    (t: CapyThread): boolean => {
      if (t.pinned) return true;
      if (pinnedFolder && folderThreadIds[pinnedFolder.id]?.has(t.id)) return true;
      return false;
    },
    [pinnedFolder, folderThreadIds],
  );

  // Load catalog + threads
  const loadCatalogAndThreads = useCallback(async () => {
    if (!config.apiKey.trim()) return;
    setLoadingThreads(true);
    setBannerError(null);
    try {
      const [
        threadsRes,
        modelsRes,
        projectsRes,
        docksRes,
        foldersRes,
        captainsRes,
        usersRes,
        balRes,
        sessionsMap,
      ] = await Promise.allSettled([
        listCapyThreads(config.apiKey, { limit: 60 }),
        listCapyModels(config.apiKey),
        listCapyProjects(config.apiKey),
        listCapyDocks(config.apiKey),
        listCapyFolders(config.apiKey),
        listCapyCaptains(config.apiKey),
        listCapyUsers(config.apiKey),
        getCapyUsageBalance(config.apiKey),
        fetchLocalCapyAcpSessions(),
      ]);

      if (sessionsMap.status === "fulfilled") setAcpSessionMap(sessionsMap.value);
      if (threadsRes.status === "fulfilled") {
        const sorted = dedupeAndSortCapyThreads(threadsRes.value.items);
        setThreads(sorted);
        setNextCursor(threadsRes.value.nextCursor);
        setSelectedThreadId((prev) => prev ?? sorted[0]?.id ?? null);
      } else {
        showError(threadsRes.reason);
      }
      if (modelsRes.status === "fulfilled") {
        setModels(modelsRes.value.items ?? []);
        const defId = modelsRes.value.default?.modelId || "";
        setDefaultModelId(defId);
        setNtModelId((prev) => prev || defId);
      }
      if (projectsRes.status === "fulfilled") setProjects(projectsRes.value);
      if (docksRes.status === "fulfilled") {
        setDocks(docksRes.value.docks ?? []);
        setPools(docksRes.value.pools ?? []);
      }
      if (foldersRes.status === "fulfilled") {
        setFolders(foldersRes.value);
        // Preload Pinned folder membership
        const pf = foldersRes.value.find(
          (f) => f.kind === "pinned" || (f.name ?? "").toLowerCase() === "pinned",
        );
        if (pf) {
          void listCapyFolderThreads(config.apiKey, pf.id)
            .then((ft) =>
              setFolderThreadIds((prev) => ({ ...prev, [pf.id]: new Set(ft.map((x) => x.id)) })),
            )
            .catch(() => {});
        }
      }
      if (captainsRes.status === "fulfilled") {
        setCaptains(captainsRes.value);
        setSelectedCaptainId((prev) => prev ?? captainsRes.value[0]?.id ?? null);
      }
      if (usersRes.status === "fulfilled") setUsers(usersRes.value);
      if (balRes.status === "fulfilled") setBalance(balRes.value);
    } finally {
      setLoadingThreads(false);
    }
  }, [config.apiKey, showError]);

  useEffect(() => {
    if (isConnected) void loadCatalogAndThreads();
  }, [isConnected, loadCatalogAndThreads]);

  // Load folder thread IDs when user clicks a folder in sidebar
  useEffect(() => {
    if (!activeFolderId || !isConnected) return;
    const ctrl = new AbortController();
    void listCapyFolderThreads(config.apiKey, activeFolderId, ctrl.signal)
      .then((ft) => {
        if (ctrl.signal.aborted) return;
        setFolderThreadIds((prev) => ({ ...prev, [activeFolderId]: new Set(ft.map((x) => x.id)) }));
        if (ft.length > 0) {
          setThreads((prev) => dedupeAndSortCapyThreads([...prev, ...ft]));
        }
      })
      .catch(showError);
    return () => ctrl.abort();
  }, [activeFolderId, isConnected, config.apiKey, showError]);

  // Race-safe thread load with forward pagination (`after=cursor`)
  const loadSelectedThread = useCallback(
    async (threadId: string, silent = false) => {
      if (!config.apiKey.trim()) return;
      threadLoadAbortRef.current?.abort();
      const ctrl = new AbortController();
      threadLoadAbortRef.current = ctrl;

      if (!silent) {
        setLoadingMessages(true);
        setTranscriptReadyForSse(false);
      }

      try {
        const cached = messagesCacheRef.current.get(threadId);
        const [metaRes, msgsRes, subRes, attRes] = await Promise.allSettled([
          getCapyThread(config.apiKey, threadId, ctrl.signal),
          fetchAllCapyThreadMessages(config.apiKey, threadId, {
            after: silent ? cached?.cursor : undefined,
            signal: ctrl.signal,
            onPage: (accumulated, cur) => {
              if (ctrl.signal.aborted || selectedThreadIdRef.current !== threadId) return;
              const merged = silent && cached ? mergeCapyMessages(cached.messages, accumulated) : accumulated;
              setMessages(merged);
              writeCache(threadId, merged, cur);
            },
          }),
          listCapySubagents(config.apiKey, threadId, ctrl.signal),
          listCapyThreadAttachments(config.apiKey, threadId, ctrl.signal),
        ]);

        if (ctrl.signal.aborted || selectedThreadIdRef.current !== threadId) return;

        if (metaRes.status === "fulfilled") {
          setSelectedThreadMeta(metaRes.value);
          setThreads((prev) => dedupeAndSortCapyThreads([metaRes.value, ...prev]));
        } else if (!silent) {
          showError(metaRes.reason);
        }

        if (msgsRes.status === "fulfilled") {
          const finalMsgs =
            silent && cached
              ? mergeCapyMessages(cached.messages, msgsRes.value.items)
              : msgsRes.value.items;
          const tailCursor =
            msgsRes.value.cursor ?? finalMsgs[finalMsgs.length - 1]?.id ?? cached?.cursor;
          lastEventIdRef.current = tailCursor;
          setMessages(finalMsgs);
          writeCache(threadId, finalMsgs, tailCursor);
        }

        if (subRes.status === "fulfilled") setSubagents(subRes.value);
        if (attRes.status === "fulfilled") setAttachments(attRes.value);
      } finally {
        if (!ctrl.signal.aborted && selectedThreadIdRef.current === threadId) {
          setLoadingMessages(false);
          setTranscriptReadyForSse(true);
        }
      }
    },
    [config.apiKey, showError, writeCache],
  );

  useEffect(() => {
    if (!selectedThreadId || !isConnected) {
      threadLoadAbortRef.current?.abort();
      setMessages([]);
      setSelectedThreadMeta(null);
      setSubagents([]);
      setAttachments([]);
      setActiveSubagentId(null);
      setLiveFrames([]);
      setTranscriptReadyForSse(false);
      return;
    }

    setVisibleLimit(INITIAL_VISIBLE_MESSAGES);
    setActiveSubagentId(null);
    setSubagentMessages([]);
    setAttachmentsOpen(false);
    setVersionsForMsgId(null);
    setEditingMsgId(null);
    setLiveFrames([]);
    setRenaming(false);
    setFolderMenuOpen(false);

    const cached = messagesCacheRef.current.get(selectedThreadId);
    if (cached && cached.messages.length > 0) {
      setMessages(cached.messages);
      lastEventIdRef.current = cached.cursor ?? cached.messages[cached.messages.length - 1]?.id;
    } else {
      setMessages([]);
      lastEventIdRef.current = undefined;
    }

    const listMatch = threads.find((t) => t.id === selectedThreadId) ?? null;
    setSelectedThreadMeta(listMatch);

    void loadSelectedThread(selectedThreadId, Boolean(cached && cached.messages.length > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId, isConnected]);

  // Direct-reconciling Live SSE stream for selected thread
  useEffect(() => {
    if (
      !isConnected ||
      !selectedThreadId ||
      !config.liveStream ||
      activeTab !== "threads" ||
      !transcriptReadyForSse
    ) {
      setSseConnected(false);
      return;
    }

    const threadId = selectedThreadId;
    const ctrl = new AbortController();
    let active = true;
    let retryMs = 2000;
    let subagentRefreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleSubagentRefresh = () => {
      if (subagentRefreshTimer) return;
      subagentRefreshTimer = setTimeout(() => {
        subagentRefreshTimer = null;
        if (!active || selectedThreadIdRef.current !== threadId) return;
        void listCapySubagents(config.apiKey, threadId, ctrl.signal)
          .then((list) => {
            if (active && selectedThreadIdRef.current === threadId) setSubagents(list);
          })
          .catch(() => {});
      }, 600);
    };

    const run = async () => {
      let attempt = 0;
      while (active && !ctrl.signal.aborted && selectedThreadIdRef.current === threadId) {
        try {
          const { sawDone } = await streamCapySse(
            config.apiKey,
            `/threads/${encodeURIComponent(threadId)}/stream?frames=subagent`,
            {
              after: lastEventIdRef.current,
              signal: ctrl.signal,
              onOpen: () => {
                if (active && selectedThreadIdRef.current === threadId) {
                  setSseConnected(true);
                  attempt = 0;
                }
              },
              onRetry: (ms) => {
                retryMs = Math.max(1000, Math.min(ms, 30_000));
              },
              onEvent: (evt) => {
                if (!active || selectedThreadIdRef.current !== threadId) return;
                if (evt.id) lastEventIdRef.current = evt.id;

                const d = (evt.data && typeof evt.data === "object"
                  ? (evt.data as Record<string, unknown>)
                  : {}) as Record<string, unknown>;

                if (evt.event === "status" && typeof d.status === "string") {
                  const st = d.status;
                  setSelectedThreadMeta((prev) =>
                    prev && prev.id === threadId ? { ...prev, status: st } : prev,
                  );
                  setThreads((prev) =>
                    prev.map((t) => (t.id === threadId ? { ...t, status: st } : t)),
                  );
                } else if (evt.event === "assistant") {
                  const delta = typeof d.text === "string" ? d.text : "";
                  const callId = typeof d.callId === "string" ? d.callId : "assistant-live";
                  if (delta) {
                    setLiveFrames((prev) => {
                      const idx = prev.findIndex((f) => f.kind === "assistant" && f.callId === callId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = { kind: "assistant", callId, text: (copy[idx]?.text ?? "") + delta };
                        return copy;
                      }
                      return [...prev, { kind: "assistant", callId, text: delta }];
                    });
                  }
                } else if (evt.event === "tool_call") {
                  const callId = typeof d.callId === "string" ? d.callId : `tool-${Date.now()}`;
                  const name = typeof d.name === "string" ? d.name : "tool";
                  const text = typeof d.text === "string" ? d.text : "";
                  setLiveFrames((prev) => {
                    const idx = prev.findIndex((f) => f.kind === "tool" && f.callId === callId);
                    if (idx >= 0) {
                      const copy = [...prev];
                      copy[idx] = { kind: "tool", callId, name, text: text || copy[idx]?.text || "" };
                      return copy;
                    }
                    return [...prev, { kind: "tool", callId, name, text }];
                  });
                } else if (evt.event === "transcript") {
                  const msgId = typeof d.id === "string" ? d.id : evt.id;
                  if (msgId && typeof d.source === "string") {
                    const committed: CapyMessage = {
                      ...(d as Record<string, unknown>),
                      id: msgId,
                      source: d.source,
                    };
                    setMessages((prev) => {
                      const merged = mergeCapyMessages(prev, [committed]);
                      writeCache(threadId, merged, evt.id ?? msgId);
                      return merged;
                    });
                    if (typeof d.callId === "string") {
                      const cid = d.callId;
                      setLiveFrames((prev) => prev.filter((f) => f.callId !== cid));
                    }
                  }
                } else if (evt.event === "subagent" || evt.event === "task") {
                  scheduleSubagentRefresh();
                } else if (evt.event === "error") {
                  const errText =
                    typeof d.message === "string"
                      ? d.message
                      : typeof d._tag === "string"
                        ? d._tag
                        : "Capy stream error";
                  setBannerError(errText);
                } else if (
                  evt.event === "done" ||
                  (evt.event === "run" && d.phase === "end") ||
                  (evt.event === "turn" && d.phase === "end")
                ) {
                  setLiveFrames([]);
                }
              },
            },
          );

          setSseConnected(false);
          if (!active || ctrl.signal.aborted || sawDone) break;
          attempt += 1;
          await new Promise((r) => setTimeout(r, Math.min(retryMs * attempt, 15_000)));
        } catch (err) {
          setSseConnected(false);
          if (!active || ctrl.signal.aborted) break;
          if (err instanceof CapyApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
            setBannerError(err.message);
            break;
          }
          attempt += 1;
          const waitMs =
            err instanceof CapyApiError && err.retryAfterSec
              ? err.retryAfterSec * 1000
              : Math.min(retryMs * Math.pow(1.5, Math.min(attempt, 5)), 30_000);
          await new Promise((r) => setTimeout(r, waitMs));
        }
      }
      setSseConnected(false);
    };

    void run();
    return () => {
      active = false;
      ctrl.abort();
      if (subagentRefreshTimer) clearTimeout(subagentRefreshTimer);
      setSseConnected(false);
    };
  }, [isConnected, selectedThreadId, config.apiKey, config.liveStream, activeTab, transcriptReadyForSse, writeCache]);

  // Live SSE streaming for open Subagent drawer
  useEffect(() => {
    if (!activeSubagentId || !isConnected || !config.liveStream) return;
    const subId = activeSubagentId;
    const ctrl = new AbortController();
    let active = true;
    void streamCapySse(config.apiKey, `/subagents/${encodeURIComponent(subId)}/stream`, {
      signal: ctrl.signal,
      onEvent: (evt) => {
        if (!active || evt.event !== "transcript") return;
        const d = (evt.data && typeof evt.data === "object"
          ? (evt.data as Record<string, unknown>)
          : {}) as Record<string, unknown>;
        const msgId = typeof d.id === "string" ? d.id : evt.id;
        const src = typeof d.source === "string" ? d.source : null;
        if (msgId && src) {
          setSubagentMessages((prev) =>
            mergeCapyMessages(prev, [{ ...(d as Record<string, unknown>), id: msgId, source: src }]),
          );
        }
      },
    }).catch(() => {});
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [activeSubagentId, isConnected, config.apiKey, config.liveStream]);

  // Escape key layering
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (settingsOpen) setSettingsOpen(false);
      else if (newThreadOpen) setNewThreadOpen(false);
      else if (editingMsgId) setEditingMsgId(null);
      else if (versionsForMsgId) setVersionsForMsgId(null);
      else if (attachmentsOpen) setAttachmentsOpen(false);
      else if (activeSubagentId) setActiveSubagentId(null);
      else if (searchQuery) setSearchQuery("");
      else closeSurface();
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [settingsOpen, newThreadOpen, editingMsgId, versionsForMsgId, attachmentsOpen, activeSubagentId, searchQuery, closeSurface]);

  // Derived counts & filtered threads
  const needsYouCount = useMemo(
    () => threads.filter((t) => !t.archived && (t.needsYou || t.ask || (t.mentionCount ?? 0) > 0)).length,
    [threads],
  );
  const unreadCount = useMemo(
    () => threads.filter((t) => !t.archived && isThreadUnread(t)).length,
    [threads],
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const activeFolderSet = activeFolderId ? folderThreadIds[activeFolderId] : null;
    const list = threads.filter((t) => {
      if (!showArchived && t.archived) return false;
      if (activeFolderId && activeFolderSet && !activeFolderSet.has(t.id)) return false;
      if (smartView === "needsYou" && !t.needsYou && !t.ask && !(t.mentionCount ?? 0)) return false;
      if (smartView === "unread" && !isThreadUnread(t)) return false;
      if (smartView === "acp" && !acpLinkMap.has(t.id)) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (projectFilter !== "all") {
        if (projectFilter === "__none__" && t.projectId) return false;
        if (projectFilter !== "__none__" && (t.projectId || "") !== projectFilter) return false;
      }
      if (q) {
        const dock = resolveThreadDock(t);
        const hay = [
          t.id,
          t.title || "",
          t.projectId ? projectNameById.get(t.projectId) || t.projectId : "",
          dock ? dockNameById.get(dock) || dock : "",
          t.branch || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...list].sort((a, b) => Number(isThreadPinned(b)) - Number(isThreadPinned(a)));
  }, [
    threads,
    showArchived,
    activeFolderId,
    folderThreadIds,
    smartView,
    statusFilter,
    projectFilter,
    searchQuery,
    acpLinkMap,
    projectNameById,
    dockNameById,
    isThreadPinned,
  ]);

  const activeThread = useMemo(() => {
    if (!selectedThreadId) return null;
    if (selectedThreadMeta && selectedThreadMeta.id === selectedThreadId) return selectedThreadMeta;
    return threads.find((t) => t.id === selectedThreadId) ?? null;
  }, [selectedThreadMeta, threads, selectedThreadId]);

  // Separate queued messages (displayed cleanly above the composer just like Capy!)
  const queuedMessages = useMemo(() => messages.filter((m) => Boolean(m.queued)), [messages]);
  const committedMessages = useMemo(() => messages.filter((m) => !m.queued), [messages]);
  const visibleMessages = useMemo(() => {
    if (committedMessages.length <= visibleLimit) return committedMessages;
    return committedMessages.slice(committedMessages.length - visibleLimit);
  }, [committedMessages, visibleLimit]);
  const hiddenMsgCount = Math.max(0, committedMessages.length - visibleMessages.length);

  // Per-model supported reasoning modes
  const selectedComposerModel = useMemo(
    () => models.find((m) => (m.modelId || m.id) === composerModelId) ?? null,
    [models, composerModelId],
  );
  const composerReasoningOptions = useMemo(() => {
    if (selectedComposerModel?.reasoningModes && selectedComposerModel.reasoningModes.length > 0) {
      return selectedComposerModel.reasoningModes;
    }
    return ALL_REASONING_MODES;
  }, [selectedComposerModel]);

  // Handlers
  const handleSyncAcpNow = async (keyToSync = config.apiKey) => {
    const ok = await syncCapyKeyToLocalAcp(keyToSync);
    setAcpKeySynced(ok);
    if (!ok) {
      setBannerError(
        "Could not reach :3774/api/capy-acp-key to sync ~/.config/capy/api-key. Make sure you are on localhost or Tailscale :3774.",
      );
    }
    return ok;
  };

  const handleTestAndSaveKey = async () => {
    const key = draftKey.trim();
    if (!key) {
      setConnError("Please enter your Capy API key.");
      return;
    }
    setTestingConn(true);
    setConnError(null);
    try {
      await listCapyModels(key);
      if (key !== config.apiKey.trim()) resetAllAccountState();
      const saved = saveCapyLocalConfig({ apiKey: key, liveStream: draftLiveStream });
      setConfig(saved);
      if (draftSyncAcp) {
        const synced = await syncCapyKeyToLocalAcp(key);
        setAcpKeySynced(synced);
        if (!synced) {
          setBannerError(
            "Connected to Capy API, but syncing ~/.config/capy/api-key for local capy-acp failed. Click 'Sync ACP Key' in the header.",
          );
        }
      }
      setSettingsOpen(false);
    } catch (err) {
      setConnError(err instanceof Error ? err.message : String(err));
    } finally {
      setTestingConn(false);
    }
  };

  const handleDisconnect = async () => {
    setConfig(clearCapyLocalKey());
    setDraftKey("");
    resetAllAccountState();
    if (alsoClearAcpOnDisconnect) {
      await syncCapyKeyToLocalAcp(null);
      setAcpKeySynced(false);
    }
    setSettingsOpen(false);
  };

  const handleSendMessage = async (overrideDelivery?: CapyDeliveryMode) => {
    const targetId = selectedThreadIdRef.current;
    if (!targetId || !activeThread || activeThread.id !== targetId || !config.apiKey.trim()) return;
    const text = composerText.trim();
    if (!text && composerFiles.length === 0) return;
    const delivery = overrideDelivery ?? composerDelivery;
    setSendingMsg(true);
    setBannerError(null);
    try {
      const modelSel = composerModelId
        ? {
            modelId: composerModelId,
            reasoningMode: composerReasoning ? (composerReasoning as CapyReasoningMode) : undefined,
          }
        : undefined;
      await sendCapyMessage(config.apiKey, targetId, {
        text: text || "(attached files)",
        delivery,
        model: modelSel,
        files: composerFiles.length > 0 ? composerFiles : undefined,
        editOf: editingMsgId ?? undefined,
      });
      setComposerText("");
      setComposerFiles([]);
      setEditingMsgId(null);
      setTranscriptReadyForSse(false);
      await loadSelectedThread(targetId, true);
      setTimeout(() => transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch (err) {
      showError(err);
    } finally {
      setSendingMsg(false);
    }
  };

  const handleCreateThread = async () => {
    if (!config.apiKey.trim() || !ntMessage.trim()) return;
    setCreatingThread(true);
    setBannerError(null);
    try {
      const envVars: Array<{ name: string; value: string }> = [];
      for (const line of ntEnvRaw.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq > 0) {
          envVars.push({ name: trimmed.slice(0, eq).trim(), value: trimmed.slice(eq + 1).trim() });
        }
      }
      const modes = ntSpeed !== "standard" ? { [ntSpeed]: true } : undefined;
      const modelId = ntModelId || defaultModelId;
      const created = await createCapyThread(config.apiKey, {
        message: ntMessage.trim(),
        title: ntTitle.trim() || undefined,
        projectId: ntProjectId || undefined,
        model: modelId
          ? {
              modelId,
              reasoningMode: ntReasoning ? (ntReasoning as CapyReasoningMode) : undefined,
              modes,
            }
          : undefined,
        dock: ntTarget !== "cloud" ? ntTarget : undefined,
        machineSize: ntTarget === "cloud" ? ntMachineSize : undefined,
        captainId: ntCaptainId || undefined,
        environmentVariables: envVars.length > 0 ? envVars : undefined,
      });
      setThreads((prev) => dedupeAndSortCapyThreads([created, ...prev]));
      setSelectedThreadId(created.id);
      setMobileDetailOpen(true);
      setActiveTab("threads");
      setNewThreadOpen(false);
      setNtTitle("");
      setNtMessage("");
      setNtEnvRaw("");
    } catch (err) {
      showError(err);
    } finally {
      setCreatingThread(false);
    }
  };

  const handleOpenSubagent = async (subId: string) => {
    if (activeSubagentId === subId) {
      setActiveSubagentId(null);
      return;
    }
    setActiveSubagentId(subId);
    setLoadingSubagentMsgs(true);
    try {
      setSubagentMessages(await listCapySubagentMessages(config.apiKey, subId));
    } catch (err) {
      showError(err);
    } finally {
      setLoadingSubagentMsgs(false);
    }
  };

  const openThreadFromAnywhere = useCallback((tid: string) => {
    setSelectedThreadId(tid);
    setMobileDetailOpen(true);
    setActiveTab("threads");
  }, []);

  const balanceLabel = formatBalanceLabel(balance);

  // Onboarding screen when not connected
  if (!isConnected) {
    return (
      <div className="flex h-full w-full flex-col bg-background text-foreground">
        <div
          className={cn(
            "flex h-12 shrink-0 items-center justify-between border-b border-border/60 px-4",
            !mainSidebarOpen && "pl-20",
          )}
        >
          <div className="flex items-center gap-2">
            <span className="inline-flex size-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
              <SparklesIcon className="size-3.5" />
            </span>
            <span className="text-sm font-semibold">Capy</span>
            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
              API v1 + Native ACP
            </span>
          </div>
          <button
            type="button"
            onClick={closeSurface}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close (Esc)"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="flex flex-1 items-center justify-center overflow-y-auto p-6">
          <div className="w-full max-w-lg rounded-2xl border border-border/80 bg-card/80 p-6 shadow-xl backdrop-blur">
            <div className="mb-4 flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-500">
                <SparklesIcon className="size-5" />
              </div>
              <div>
                <h2 className="text-base font-semibold">Connect Capy API v1</h2>
                <p className="text-xs text-muted-foreground">
                  Native Capy threads, Captains, Docks, Issues, PR Reviews, Automations &amp; Usage — plus 1-click key sync for T3 Code&apos;s Capy ACP provider.
                </p>
              </div>
            </div>

            <div className="mb-4 rounded-xl border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
              Create a personal API key (acting as <strong>You</strong>) in{" "}
              <a
                href="https://capy.ai/settings"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-emerald-500 hover:underline"
              >
                Capy Settings → API → API keys ↗
              </a>
              .
            </div>

            <label className="mb-1.5 block text-xs font-medium">Capy API Key</label>
            <div className="relative mb-3">
              <KeyRoundIcon className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type={showKey ? "text" : "password"}
                value={draftKey}
                onChange={(e) => setDraftKey(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void handleTestAndSaveKey();
                }}
                placeholder="capy_..."
                className="w-full rounded-lg border border-border bg-background py-2 pl-9 pr-9 font-mono text-xs focus:border-emerald-500 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
              </button>
            </div>

            <div className="mb-4 space-y-2 rounded-xl border border-border/60 bg-background/50 p-3 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSyncAcp}
                  onChange={(e) => setDraftSyncAcp(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>
                  Also sync key to <code className="font-mono text-[11px]">~/.config/capy/api-key</code>{" "}
                  (populates live Capy models in T3 Composer &amp; Fleet Canvas)
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftLiveStream}
                  onChange={(e) => setDraftLiveStream(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Live SSE streaming for open threads &amp; subagents</span>
              </label>
            </div>

            {connError ? (
              <div className="mb-4 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-500">
                {connError}
              </div>
            ) : null}

            <div className="flex justify-end">
              <button
                type="button"
                disabled={testingConn || !draftKey.trim()}
                onClick={() => void handleTestAndSaveKey()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {testingConn ? <Loader2Icon className="size-3.5 animate-spin" /> : <SparklesIcon className="size-3.5" />}
                {testingConn ? "Connecting…" : "Test & Connect"}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-background text-foreground">
      {/* Top Bar */}
      <div
        className={cn(
          "flex h-11 shrink-0 items-center justify-between gap-2 border-b border-border/60 bg-sidebar/50 px-3",
          !mainSidebarOpen && "pl-20",
        )}
      >
        <div className="flex min-w-0 items-center gap-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="flex shrink-0 items-center gap-1.5">
            <span className="inline-flex size-6 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-500">
              <SparklesIcon className="size-3.5" />
            </span>
            <span className="text-xs font-semibold">Capy</span>
          </div>

          {balanceLabel ? (
            <button
              type="button"
              onClick={() => setActiveTab("usage")}
              className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-500 hover:bg-emerald-500/20"
              title="View Usage & Credits"
            >
              {balanceLabel}
            </button>
          ) : null}

          {acpKeySynced ? (
            <span
              className="hidden md:inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-500"
              title="~/.config/capy/api-key synced for native capy-acp"
            >
              <ShieldCheckIcon className="size-2.5" />
              ACP synced
            </span>
          ) : (
            <button
              type="button"
              onClick={() => void handleSyncAcpNow()}
              className="hidden md:inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-500 hover:bg-amber-500/25"
              title="Sync this API key to ~/.config/capy/api-key so T3 Composer populates all Capy models"
            >
              <KeyRoundIcon className="size-2.5" />
              Sync ACP Key
            </button>
          )}

          <span className="h-4 w-px shrink-0 bg-border/60" />

          {/* Section Tabs */}
          <div className="flex items-center gap-0.5">
            {(
              [
                { id: "threads" as const, label: "Threads", Icon: BotIcon, count: threads.length },
                { id: "captains" as const, label: "Captains", Icon: UsersIcon, count: captains.length },
                {
                  id: "infra" as const,
                  label: "Docks & Projects",
                  Icon: ServerIcon,
                  count: docks.length + projects.length,
                },
                { id: "issues" as const, label: "Issues", Icon: ListTodoIcon, count: 0 },
                { id: "reviews" as const, label: "Reviews", Icon: GitPullRequestIcon, count: 0 },
                { id: "automations" as const, label: "Automations", Icon: ZapIcon, count: 0 },
                { id: "usage" as const, label: "Usage", Icon: BarChart3Icon, count: 0 },
              ] as const
            ).map(({ id, label, Icon, count }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={cn(
                  "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11.5px] font-medium transition-colors",
                  activeTab === id
                    ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
                {count > 0 ? (
                  <span className="rounded-full bg-background/70 px-1.5 font-mono text-[9.5px] opacity-80">
                    {count}
                  </span>
                ) : null}
              </button>
            ))}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onClick={() => setNewThreadOpen(true)}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11.5px] font-semibold text-white hover:bg-emerald-500"
          >
            <PlusIcon className="size-3.5" />
            <span className="hidden sm:inline">New Thread</span>
          </button>
          <button
            type="button"
            onClick={() => void loadCatalogAndThreads()}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Refresh"
          >
            <RefreshCwIcon className={cn("size-3.5", loadingThreads && "animate-spin")} />
          </button>
          <button
            type="button"
            onClick={() => {
              setDraftKey(config.apiKey);
              setDraftLiveStream(config.liveStream);
              setAlsoClearAcpOnDisconnect(false);
              setConnError(null);
              setSettingsOpen(true);
            }}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Capy API & ACP Settings"
          >
            <SettingsIcon className="size-3.5" />
          </button>
          <button
            type="button"
            onClick={closeSurface}
            className="rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close (Esc)"
          >
            <XIcon className="size-3.5" />
          </button>
        </div>
      </div>

      {bannerError ? (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-rose-500/30 bg-rose-500/10 px-4 py-1.5 text-xs text-rose-500">
          <span className="truncate">{bannerError}</span>
          <button type="button" onClick={() => setBannerError(null)} className="hover:opacity-75">
            <XIcon className="size-3.5" />
          </button>
        </div>
      ) : null}

      {/* TAB 1: CAPY-NATIVE THREADS WORKSPACE */}
      {activeTab === "threads" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Capy-Native Left Sidebar */}
          <div
            className={cn(
              "w-full md:w-80 shrink-0 flex-col border-r border-border/60 bg-sidebar/30",
              mobileDetailOpen ? "hidden md:flex" : "flex",
            )}
          >
            <div className="space-y-2 border-b border-border/60 p-2.5">
              {/* Search / Direct jam_ jump */}
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const extracted = extractCapyThreadId(searchQuery);
                      if (extracted) {
                        openThreadFromAnywhere(extracted);
                        setSearchQuery("");
                      }
                    }
                  }}
                  placeholder="Search or paste jam_... / URL"
                  className="w-full rounded-lg border border-border/70 bg-background py-1.5 pl-8 pr-2.5 text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>

              {/* Capy Smart Views: All | Needs you | Unread | T3 ACP */}
              <div className="grid grid-cols-4 gap-1 text-[10.5px]">
                {(
                  [
                    { id: "all" as const, label: "All", badge: 0 },
                    { id: "needsYou" as const, label: "Needs you", badge: needsYouCount },
                    { id: "unread" as const, label: "Unread", badge: unreadCount },
                    { id: "acp" as const, label: "T3 ACP", badge: acpLinkMap.size },
                  ] as const
                ).map((sv) => (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => {
                      setSmartView(sv.id);
                      setActiveFolderId(null);
                    }}
                    className={cn(
                      "inline-flex items-center justify-center gap-1 rounded-md px-1.5 py-1 font-medium transition-colors",
                      smartView === sv.id && !activeFolderId
                        ? sv.id === "needsYou"
                          ? "bg-amber-500/20 text-amber-500"
                          : "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted/50 text-muted-foreground hover:bg-accent",
                    )}
                  >
                    <span className="truncate">{sv.label}</span>
                    {sv.badge > 0 ? (
                      <span className="rounded-full bg-background/70 px-1 font-mono text-[9px]">
                        {sv.badge}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>

              {/* Status & Project row */}
              <div className="flex items-center gap-1.5">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  className="rounded-md border border-border/70 bg-background px-1.5 py-1 text-[11px]"
                >
                  <option value="all">Any status</option>
                  <option value="working">Working</option>
                  <option value="waiting">Waiting</option>
                  <option value="idle">Idle</option>
                  <option value="failed">Failed</option>
                </select>
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <option value="all">All projects</option>
                  <option value="__none__">No project</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || p.repoName || p.id}
                    </option>
                  ))}
                </select>
              </div>

              {/* Capy Folders strip */}
              {folders.length > 0 ? (
                <div className="flex flex-wrap items-center gap-1">
                  {folders.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setActiveFolderId((prev) => (prev === f.id ? null : f.id))}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                        activeFolderId === f.id
                          ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                          : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent",
                      )}
                    >
                      <FolderIcon className="size-2.5" />
                      <span className="max-w-[90px] truncate">
                        {f.name || (f.kind === "pinned" ? "Pinned" : f.id)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : null}

              {/* Quick Captains jump strip */}
              {captains.length > 0 ? (
                <div className="flex items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  <span className="shrink-0 text-[10px] font-semibold uppercase text-muted-foreground">
                    Captains:
                  </span>
                  {captains.slice(0, 6).map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => openThreadFromAnywhere(c.id)}
                      className={cn(
                        "inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] transition-colors",
                        selectedThreadId === c.id
                          ? "border-violet-500/50 bg-violet-500/15 text-violet-500"
                          : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent",
                      )}
                      title="Open Captain chat"
                    >
                      <UsersIcon className="size-2.5" />
                      <span className="max-w-[96px] truncate">{c.name || c.title || c.id}</span>
                      {c.crewNeedsYou ? <span className="size-1.5 rounded-full bg-amber-400" /> : null}
                    </button>
                  ))}
                </div>
              ) : null}

              <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Show archived
                </label>
                <span>{filteredThreads.length} threads</span>
              </div>
            </div>

            {/* Thread List */}
            <div className="flex-1 overflow-y-auto p-1.5">
              {loadingThreads && threads.length === 0 ? (
                <div className="flex items-center justify-center py-10 text-xs text-muted-foreground">
                  <Loader2Icon className="mr-2 size-4 animate-spin" /> Loading Capy threads…
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="py-10 text-center text-xs text-muted-foreground">
                  No Capy threads match these filters.
                </div>
              ) : (
                <div className="space-y-1">
                  {filteredThreads.map((t) => {
                    const selected = t.id === selectedThreadId;
                    const acpLink = acpLinkMap.get(t.id);
                    const projLabel = t.projectId ? projectNameById.get(t.projectId) : null;
                    const dock = resolveThreadDock(t);
                    const dockLabel = dock ? dockNameById.get(dock) || dock : null;
                    const unread = isThreadUnread(t);
                    const pinned = isThreadPinned(t);
                    const credits = t.usage?.totalCredits;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => openThreadFromAnywhere(t.id)}
                        className={cn(
                          "w-full rounded-lg border px-2.5 py-2 text-left transition-colors",
                          selected
                            ? "border-emerald-500/40 bg-emerald-500/10"
                            : "border-transparent hover:bg-accent/60",
                        )}
                      >
                        <div className="flex items-center gap-2">
                          <CapyStatusDotGrid status={t.status} />
                          <span className={cn("min-w-0 flex-1 truncate text-xs", unread ? "font-semibold" : "font-medium")}>
                            {t.title || t.id}
                          </span>
                          {t.needsYou || t.ask ? (
                            <span className="rounded bg-amber-500/20 px-1 text-[9px] font-semibold text-amber-500">
                              Needs you
                            </span>
                          ) : null}
                          {pinned ? <PinIcon className="size-3 shrink-0 text-amber-500" /> : null}
                          {unread ? <span className="size-1.5 shrink-0 rounded-full bg-sky-400" /> : null}
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {formatCapyRelativeTime(t.lastActivityAt || t.updatedAt || t.createdAt)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                          {projLabel ? (
                            <span className="max-w-[125px] truncate rounded bg-muted/70 px-1.5 py-0.2">
                              {projLabel}
                            </span>
                          ) : null}
                          {dockLabel ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/15 px-1.5 py-0.2 text-violet-500">
                              <ServerIcon className="size-2.5" />
                              {dockLabel}
                            </span>
                          ) : t.machineSize ? (
                            <span className="inline-flex items-center gap-0.5 rounded bg-muted/70 px-1.5 py-0.2">
                              <CpuIcon className="size-2.5" />
                              {t.machineSize}
                            </span>
                          ) : null}
                          {typeof t.mentionCount === "number" && t.mentionCount > 0 ? (
                            <span className="rounded bg-rose-500/15 px-1.5 py-0.2 font-mono text-rose-500">
                              @{t.mentionCount}
                            </span>
                          ) : null}
                          {typeof credits === "number" && credits > 0 ? (
                            <span className="rounded bg-muted/60 px-1 font-mono text-[9.5px]">
                              ${credits.toFixed(2)}
                            </span>
                          ) : null}
                          {acpLink ? (
                            <span className="rounded bg-sky-500/15 px-1.5 py-0.2 font-medium text-sky-500">
                              T3 ACP{acpLink.groupName ? ` · ${acpLink.groupName}` : ""}
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                  {nextCursor ? (
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() => {
                        setLoadingMore(true);
                        void listCapyThreads(config.apiKey, { limit: 50, cursor: nextCursor })
                          .then((res) => {
                            setThreads((prev) => dedupeAndSortCapyThreads([...prev, ...res.items]));
                            setNextCursor(res.nextCursor);
                          })
                          .catch(showError)
                          .finally(() => setLoadingMore(false));
                      }}
                      className="mt-1 w-full rounded-lg border border-border/70 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {loadingMore ? "Loading…" : "Load more threads"}
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Capy-Native Conversation Workspace */}
          <div
            className={cn(
              "min-w-0 flex-1 flex-col overflow-hidden",
              mobileDetailOpen ? "flex" : "hidden md:flex",
            )}
          >
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <SparklesIcon className="size-8 opacity-30" />
                <p>Select a Capy thread or Captain, or launch a new thread on Cloud or a registered Dock.</p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="shrink-0 border-b border-border/60 bg-card/40 px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setMobileDetailOpen(false)}
                        className="rounded-md p-1 text-muted-foreground hover:bg-accent md:hidden"
                      >
                        <ArrowLeftIcon className="size-4" />
                      </button>
                      <CapyStatusDotGrid status={activeThread.status} />
                      {renaming ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && renameDraft.trim()) {
                                void renameCapyThread(config.apiKey, activeThread.id, renameDraft.trim())
                                  .then((u) => {
                                    setSelectedThreadMeta(u);
                                    setThreads((prev) => dedupeAndSortCapyThreads([u, ...prev]));
                                    setRenaming(false);
                                  })
                                  .catch(showError);
                              } else if (e.key === "Escape") {
                                setRenaming(false);
                              }
                            }}
                            autoFocus
                            className="rounded border border-emerald-500 bg-background px-2 py-0.5 text-sm font-semibold"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              if (!renameDraft.trim()) return;
                              void renameCapyThread(config.apiKey, activeThread.id, renameDraft.trim())
                                .then((u) => {
                                  setSelectedThreadMeta(u);
                                  setThreads((prev) => dedupeAndSortCapyThreads([u, ...prev]));
                                  setRenaming(false);
                                })
                                .catch(showError);
                            }}
                            className="rounded bg-emerald-600 px-2 py-0.5 text-xs text-white"
                          >
                            Save
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRenameDraft(activeThread.title || "");
                            setRenaming(true);
                          }}
                          className="truncate text-left text-sm font-semibold hover:underline"
                          title="Click to rename"
                        >
                          {activeThread.title || activeThread.id}
                        </button>
                      )}
                      {sseConnected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                          <RadioIcon className="size-2.5 animate-pulse" />
                          Live
                        </span>
                      ) : null}
                    </div>

                    {/* Full Capy Thread Controls */}
                    <div className="flex flex-wrap items-center gap-1">
                      {(() => {
                        const acpLink = acpLinkMap.get(activeThread.id);
                        return acpLink ? (
                          <button
                            type="button"
                            onClick={() => {
                              closeSurface();
                              void router.navigate({
                                to: "/$environmentId/$threadId",
                                params: { environmentId: acpLink.environmentId, threadId: acpLink.t3ThreadId },
                              });
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-500 hover:bg-sky-500/25"
                          >
                            Open in T3 ↗
                          </button>
                        ) : null;
                      })()}

                      {activeThread.status === "working" ? (
                        <button
                          type="button"
                          onClick={() =>
                            void interruptCapyThread(config.apiKey, activeThread.id).catch(showError)
                          }
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500/25"
                        >
                          <SquareIcon className="size-3" /> Stop run
                        </button>
                      ) : null}

                      {/* Attach/Detach Project */}
                      <select
                        value={activeThread.projectId || ""}
                        onChange={(e) => {
                          const nextPid = e.target.value;
                          const op = nextPid
                            ? attachCapyThreadProject(config.apiKey, activeThread.id, nextPid)
                            : detachCapyThreadProject(config.apiKey, activeThread.id);
                          void op
                            .then((u) => {
                              setSelectedThreadMeta(u);
                              setThreads((prev) => dedupeAndSortCapyThreads([u, ...prev]));
                            })
                            .catch(showError);
                        }}
                        className="max-w-[130px] rounded-md border border-border/60 bg-background px-1.5 py-1 text-[10.5px]"
                        title="Attach or detach project"
                      >
                        <option value="">No project</option>
                        {projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name || p.repoName || p.id}
                          </option>
                        ))}
                      </select>

                      {attachments.length > 0 ? (
                        <button
                          type="button"
                          onClick={() => setAttachmentsOpen((v) => !v)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-md border border-border/60 px-2 py-1 text-[11px]",
                            attachmentsOpen ? "bg-emerald-500/15 text-emerald-500" : "text-muted-foreground hover:bg-accent",
                          )}
                          title="Thread attachments"
                        >
                          <PaperclipIcon className="size-3" />
                          {attachments.length}
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => {
                          const pinned = isThreadPinned(activeThread);
                          void (pinned
                            ? unpinCapyThreads(config.apiKey, [activeThread.id])
                            : pinCapyThreads(config.apiKey, [activeThread.id])
                          )
                            .then(() => {
                              if (pinnedFolder) {
                                setFolderThreadIds((prev) => {
                                  const nextSet = new Set(prev[pinnedFolder.id] ?? []);
                                  if (pinned) nextSet.delete(activeThread.id);
                                  else nextSet.add(activeThread.id);
                                  return { ...prev, [pinnedFolder.id]: nextSet };
                                });
                              }
                              return loadSelectedThread(activeThread.id, true);
                            })
                            .catch(showError);
                        }}
                        className={cn(
                          "rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent",
                          isThreadPinned(activeThread) && "border-amber-500/40 bg-amber-500/10 text-amber-500",
                        )}
                        title={isThreadPinned(activeThread) ? "Unpin" : "Pin"}
                      >
                        <PinIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void (activeThread.subscribed
                            ? unsubscribeCapyThread(config.apiKey, activeThread.id)
                            : subscribeCapyThread(config.apiKey, activeThread.id)
                          )
                            .then((u) => setSelectedThreadMeta(u))
                            .catch(showError)
                        }
                        className={cn(
                          "rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent",
                          activeThread.subscribed && "text-emerald-500",
                        )}
                        title={activeThread.subscribed ? "Unsubscribe" : "Subscribe"}
                      >
                        {activeThread.subscribed ? <BellIcon className="size-3.5" /> : <BellOffIcon className="size-3.5" />}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void (activeThread.member
                            ? leaveCapyThread(config.apiKey, activeThread.id)
                            : joinCapyThread(config.apiKey, activeThread.id)
                          )
                            .then(() => loadSelectedThread(activeThread.id, true))
                            .catch(showError)
                        }
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title={activeThread.member ? "Leave thread" : "Join thread"}
                      >
                        <UserPlusIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isThreadUnread(activeThread)) {
                            const lastId = lastEventIdRef.current ?? messages[messages.length - 1]?.id;
                            if (!lastId) return;
                            void markCapyThreadRead(config.apiKey, activeThread.id, lastId)
                              .then(() => loadSelectedThread(activeThread.id, true))
                              .catch(showError);
                          } else {
                            void markCapyThreadUnread(config.apiKey, activeThread.id)
                              .then(() => loadSelectedThread(activeThread.id, true))
                              .catch(showError);
                          }
                        }}
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title={isThreadUnread(activeThread) ? "Mark read" : "Mark unread"}
                      >
                        <MailOpenIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void regenerateCapyThreadTitle(config.apiKey, activeThread.id)
                            .then(() => loadSelectedThread(activeThread.id, true))
                            .catch(showError)
                        }
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title="Regenerate title"
                      >
                        <Wand2Icon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void takeOverCapyThread(config.apiKey, activeThread.id)
                            .then(() => loadSelectedThread(activeThread.id, true))
                            .catch(showError)
                        }
                        className="rounded-md border border-border/60 px-2 py-1 text-[10.5px] text-muted-foreground hover:bg-accent"
                        title="Take over thread ownership"
                      >
                        Take Over
                      </button>

                      {folders.length > 0 ? (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setFolderMenuOpen((v) => !v)}
                            className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                            title="Add / remove from folder"
                          >
                            <FolderIcon className="size-3.5" />
                          </button>
                          {folderMenuOpen ? (
                            <div className="absolute right-0 top-full z-30 mt-1 w-48 rounded-lg border border-border bg-popover p-1 shadow-xl">
                              {folders.map((f) => {
                                const inFolder = Boolean(folderThreadIds[f.id]?.has(activeThread.id));
                                return (
                                  <button
                                    key={f.id}
                                    type="button"
                                    onClick={() => {
                                      setFolderMenuOpen(false);
                                      const op = inFolder
                                        ? removeCapyThreadsFromFolder(config.apiKey, f.id, [activeThread.id])
                                        : fileCapyThreadsInFolder(config.apiKey, f.id, [activeThread.id]);
                                      void op
                                        .then(() =>
                                          setFolderThreadIds((prev) => {
                                            const s = new Set(prev[f.id] ?? []);
                                            if (inFolder) s.delete(activeThread.id);
                                            else s.add(activeThread.id);
                                            return { ...prev, [f.id]: s };
                                          }),
                                        )
                                        .catch(showError);
                                    }}
                                    className="flex w-full items-center justify-between gap-1.5 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                                  >
                                    <span className="flex items-center gap-1.5 truncate">
                                      <FolderIcon className="size-3" />
                                      <span className="truncate">
                                        {f.name || (f.kind === "pinned" ? "Pinned" : f.id)}
                                      </span>
                                    </span>
                                    {inFolder ? <CheckIcon className="size-3 text-emerald-500" /> : null}
                                  </button>
                                );
                              })}
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      <button
                        type="button"
                        onClick={() =>
                          void (activeThread.archived
                            ? unarchiveCapyThread(config.apiKey, activeThread.id)
                            : archiveCapyThread(config.apiKey, activeThread.id)
                          )
                            .then(() => loadCatalogAndThreads())
                            .catch(showError)
                        }
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title={activeThread.archived ? "Unarchive" : "Archive"}
                      >
                        <ArchiveIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowRawJson((v) => !v)}
                        className={cn(
                          "rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent",
                          showRawJson && "bg-accent text-foreground",
                        )}
                        title="Toggle Raw JSON"
                      >
                        <Code2Icon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(exportCapyThreadAsMarkdown(activeThread, messages));
                          setCopiedMd(true);
                          setTimeout(() => setCopiedMd(false), 1800);
                        }}
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title="Copy Markdown"
                      >
                        {copiedMd ? <CheckIcon className="size-3.5 text-emerald-500" /> : <ClipboardCopyIcon className="size-3.5" />}
                      </button>

                      <a
                        href={capyThreadWebUrl(activeThread.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent"
                        title="Open in Capy Web"
                      >
                        <ExternalLinkIcon className="size-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Metadata subtitle */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-muted-foreground">
                    <span>{activeThread.id}</span>
                    {(() => {
                      const dock = resolveThreadDock(activeThread);
                      if (dock) return <span className="text-violet-500">· Dock: {dockNameById.get(dock) || dock}</span>;
                      if (activeThread.machineSize) return <span>· Cloud: {activeThread.machineSize}</span>;
                      return null;
                    })()}
                    {activeThread.lastModelId ? <span>· {activeThread.lastModelId}</span> : null}
                    {activeThread.captain?.jamId ? (
                      <button
                        type="button"
                        onClick={() => openThreadFromAnywhere(activeThread.captain!.jamId!)}
                        className="text-violet-500 hover:underline"
                      >
                        · Captain: {activeThread.captain.name || activeThread.captain.jamId}
                      </button>
                    ) : null}
                    {typeof activeThread.usage?.totalCredits === "number" ? (
                      <span>· ${activeThread.usage.totalCredits.toFixed(2)}</span>
                    ) : null}
                    <span>· {messages.length} msgs</span>
                  </div>

                  {/* 3-level Subagents tree strip */}
                  {subagents.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2">
                      <span className="text-[10.5px] font-medium text-muted-foreground">
                        Subagents ({subagents.length}):
                      </span>
                      {subagents.map((sa) => {
                        const depth = (sa.subagentPath || "").split("/").filter(Boolean).length;
                        return (
                          <button
                            key={sa.id}
                            type="button"
                            onClick={() => void handleOpenSubagent(sa.id)}
                            className={cn(
                              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10.5px] transition-colors",
                              activeSubagentId === sa.id
                                ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                                : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                            )}
                          >
                            <CapyStatusDotGrid status={sa.status} />
                            {depth > 1 ? <span className="font-mono text-[9px] opacity-60">L{depth}</span> : null}
                            <span className="max-w-[160px] truncate">{sa.title || sa.subagentPath || sa.id}</span>
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </div>

                {/* Attachments Drawer */}
                {attachmentsOpen && attachments.length > 0 ? (
                  <div className="shrink-0 border-b border-border/60 bg-muted/30 px-4 py-2.5">
                    <div className="mb-1.5 flex items-center justify-between text-xs font-semibold">
                      <span>Thread Attachments ({attachments.length})</span>
                      <button type="button" onClick={() => setAttachmentsOpen(false)}>
                        <XIcon className="size-3.5 text-muted-foreground" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {attachments.map((att) => (
                        <button
                          key={att.id}
                          type="button"
                          onClick={() =>
                            void getCapyThreadAttachmentDownloadUrl(config.apiKey, activeThread.id, att.id)
                              .then(({ url }) => window.open(url, "_blank", "noopener,noreferrer"))
                              .catch(showError)
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-background px-2.5 py-1 text-[11px] hover:bg-accent"
                        >
                          <DownloadIcon className="size-3 text-emerald-500" />
                          <span>{att.name || att.title || att.id}</span>
                          {typeof att.sizeBytes === "number" ? (
                            <span className="font-mono text-[9.5px] text-muted-foreground">
                              {(att.sizeBytes / 1024).toFixed(1)}KB
                            </span>
                          ) : null}
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Live Subagent Drawer */}
                {activeSubagentId ? (
                  <div className="max-h-64 shrink-0 overflow-y-auto border-b border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <RadioIcon className="size-3 animate-pulse" />
                        Subagent Live Transcript · {activeSubagentId}
                      </span>
                      <button
                        type="button"
                        onClick={() => setActiveSubagentId(null)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </div>
                    {loadingSubagentMsgs ? (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Loader2Icon className="size-3.5 animate-spin" /> Loading subagent messages…
                      </div>
                    ) : subagentMessages.length === 0 ? (
                      <div className="text-xs text-muted-foreground">No messages yet.</div>
                    ) : (
                      <div className="space-y-2">
                        {subagentMessages.map((m) => (
                          <div key={m.id} className="rounded-lg border border-border/60 bg-background/80 p-2 text-xs">
                            <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                              {m.source === "tool" ? `Tool: ${m.tool || "tool"}` : m.source}
                            </div>
                            <ChatMarkdown text={m.text || ""} cwd={undefined} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : null}

                {/* Messages Area */}
                <div className="flex-1 overflow-y-auto px-4 py-4">
                  {showRawJson ? (
                    <pre className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-3 font-mono text-[11px]">
                      {JSON.stringify({ thread: activeThread, subagents, attachments, messages }, null, 2)}
                    </pre>
                  ) : loadingMessages && messages.length === 0 ? (
                    <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
                      <Loader2Icon className="mr-2 size-4 animate-spin" /> Loading transcript…
                    </div>
                  ) : (
                    <div className="mx-auto max-w-4xl space-y-3">
                      {hiddenMsgCount > 0 ? (
                        <button
                          type="button"
                          onClick={() => setVisibleLimit((v) => v + 120)}
                          className="w-full rounded-lg border border-border/70 bg-muted/40 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          Show earlier messages ({hiddenMsgCount} hidden)
                        </button>
                      ) : null}

                      {visibleMessages.map((m) => {
                        if (m.source === "tool") {
                          return (
                            <details
                              key={m.id}
                              className="rounded-lg border border-border/60 bg-muted/30 px-3 py-2 text-xs"
                            >
                              <summary className="flex cursor-pointer items-center gap-2 font-mono text-[11px] text-muted-foreground">
                                <WrenchIcon className="size-3 text-emerald-500" />
                                <span className="font-semibold text-foreground">{m.tool || "tool"}</span>
                                {m.text ? <span className="truncate opacity-70">{m.text.slice(0, 120)}</span> : null}
                              </summary>
                              {m.text ? (
                                <pre className="mt-2 max-h-72 overflow-auto whitespace-pre-wrap rounded bg-background/80 p-2 font-mono text-[11px]">
                                  {m.text}
                                </pre>
                              ) : null}
                            </details>
                          );
                        }

                        const isUser = m.source === "user";
                        return (
                          <div
                            key={m.id}
                            className={cn(
                              "group rounded-xl border px-3.5 py-2.5",
                              isUser
                                ? "ml-4 sm:ml-6 border-emerald-500/30 bg-emerald-500/8"
                                : "border-border/60 bg-card/60",
                            )}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                              <span className={cn("font-medium", isUser ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                                {isUser ? m.authorName || "You" : m.model ? `Capy · ${m.model}` : "Capy"}
                              </span>
                              <div className="flex items-center gap-1.5">
                                {isUser ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingMsgId(m.id);
                                        setComposerText(m.text || "");
                                      }}
                                      className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
                                      title="Edit message (creates new version)"
                                    >
                                      <PencilIcon className="size-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (versionsForMsgId === m.id) {
                                          setVersionsForMsgId(null);
                                          return;
                                        }
                                        setVersionsForMsgId(m.id);
                                        void listCapyMessageVersions(config.apiKey, activeThread.id, m.id)
                                          .then(setMsgVersions)
                                          .catch(showError);
                                      }}
                                      className="opacity-0 transition-opacity group-hover:opacity-100 hover:text-foreground"
                                      title="Message version history"
                                    >
                                      <HistoryIcon className="size-3" />
                                    </button>
                                  </>
                                ) : null}
                                {m.createdAt ? (
                                  <span className="font-mono text-[10px]">{formatCapyRelativeTime(m.createdAt)}</span>
                                ) : null}
                              </div>
                            </div>
                            {m.text ? (
                              <div className="text-xs leading-relaxed">
                                <ChatMarkdown text={m.text} cwd={undefined} />
                              </div>
                            ) : null}
                            {versionsForMsgId === m.id ? (
                              <div className="mt-2 space-y-1 rounded-lg border border-border/60 bg-background/80 p-2 text-[11px]">
                                <div className="flex items-center justify-between font-semibold text-muted-foreground">
                                  <span>Versions ({msgVersions.length})</span>
                                  <button type="button" onClick={() => setVersionsForMsgId(null)}>
                                    <XIcon className="size-3" />
                                  </button>
                                </div>
                                {msgVersions.length === 0 ? (
                                  <div className="text-muted-foreground">No earlier versions.</div>
                                ) : (
                                  msgVersions.map((v, idx) => (
                                    <div key={v.id || idx} className="rounded bg-muted/40 p-1.5">
                                      <div className="font-mono text-[9.5px] text-muted-foreground">
                                        v{idx + 1} · {formatCapyRelativeTime(v.createdAt)}
                                      </div>
                                      <div className="whitespace-pre-wrap">{v.text}</div>
                                    </div>
                                  ))
                                )}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}

                      {/* Live SSE streaming frames */}
                      {liveFrames.map((f) => (
                        <div
                          key={`${f.kind}-${f.callId}`}
                          className="rounded-xl border border-emerald-500/40 bg-emerald-500/5 px-3.5 py-2.5"
                        >
                          <div className="mb-1 flex items-center gap-2 text-[10.5px] font-medium text-emerald-500">
                            <CapyStatusDotGrid status="working" />
                            <span>{f.kind === "tool" ? `Running ${f.name || "tool"}…` : "Capy streaming…"}</span>
                          </div>
                          {f.kind === "tool" ? (
                            <pre className="max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-muted-foreground">
                              {f.text}
                            </pre>
                          ) : (
                            <div className="text-xs leading-relaxed">
                              <ChatMarkdown text={f.text} cwd={undefined} />
                            </div>
                          )}
                        </div>
                      ))}

                      <div ref={transcriptEndRef} />
                    </div>
                  )}
                </div>

                {/* Capy-Native Above-Composer Cards (Needs You + Queued/Steered Messages + Editing Banner) */}
                <div className="shrink-0 border-t border-border/60 bg-sidebar/40 px-3 py-2.5">
                  <div className="mx-auto max-w-4xl space-y-2">
                    {/* Needs You Card (just like Capy's native app!) */}
                    {activeThread.needsYou || activeThread.ask ? (
                      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
                        <AlertCircleIcon className="mt-0.5 size-4 shrink-0 text-amber-500" />
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-amber-600 dark:text-amber-400">
                            Needs you{activeThread.ask?.kind ? ` · ${activeThread.ask.kind}` : ""}
                            {activeThread.ask?.requestKind ? ` (${activeThread.ask.requestKind})` : ""}
                          </div>
                          {activeThread.ask?.text ? (
                            <div className="mt-0.5 text-foreground/90">{activeThread.ask.text}</div>
                          ) : (
                            <div className="mt-0.5 text-muted-foreground">
                              Reply below to answer Capy&apos;s request.
                            </div>
                          )}
                        </div>
                      </div>
                    ) : null}

                    {/* Steered / Queued Messages Strip (above composer, with Send Now / Edit / Cancel) */}
                    {queuedMessages.length > 0 ? (
                      <div className="space-y-1 rounded-xl border border-border/70 bg-background/80 p-2 text-xs">
                        <div className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Waiting above composer ({queuedMessages.length})
                        </div>
                        {queuedMessages.map((qm) => (
                          <div key={qm.id} className="flex items-center justify-between gap-2 rounded bg-muted/40 px-2.5 py-1.5">
                            <span className="min-w-0 flex-1 truncate">{qm.text}</span>
                            <div className="flex shrink-0 items-center gap-1.5 text-[10.5px]">
                              <button
                                type="button"
                                onClick={() =>
                                  void sendQueuedCapyMessageNow(config.apiKey, activeThread.id, qm.id)
                                    .then(() => loadSelectedThread(activeThread.id, true))
                                    .catch(showError)
                                }
                                className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-medium text-emerald-500 hover:bg-emerald-500/25"
                              >
                                Send now
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setComposerText(qm.text || "");
                                  void cancelQueuedCapyMessage(config.apiKey, activeThread.id, qm.id)
                                    .then(() => loadSelectedThread(activeThread.id, true))
                                    .catch(showError);
                                }}
                                className="rounded bg-muted px-1.5 py-0.5 text-muted-foreground hover:text-foreground"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void cancelQueuedCapyMessage(config.apiKey, activeThread.id, qm.id)
                                    .then(() => loadSelectedThread(activeThread.id, true))
                                    .catch(showError)
                                }
                                className="rounded bg-rose-500/15 px-1.5 py-0.5 font-medium text-rose-500 hover:bg-rose-500/25"
                              >
                                Discard
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : null}

                    {/* Editing existing message indicator */}
                    {editingMsgId ? (
                      <div className="flex items-center justify-between rounded-lg border border-sky-500/40 bg-sky-500/10 px-2.5 py-1 text-[11px] text-sky-500">
                        <span>Editing message {editingMsgId} (Esc to cancel)</span>
                        <button type="button" onClick={() => setEditingMsgId(null)}>
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                    ) : null}

                    {/* Composer controls row */}
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1">
                        {(
                          [
                            { id: "steer" as const, label: "Steer", keyHint: "↵" },
                            { id: "interrupt" as const, label: "Interrupt", keyHint: "⌘↵" },
                            { id: "queue" as const, label: "Queue", keyHint: "⌥↵" },
                          ] as const
                        ).map((mode) => (
                          <button
                            key={mode.id}
                            type="button"
                            onClick={() => setComposerDelivery(mode.id)}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium",
                              composerDelivery === mode.id
                                ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                : "bg-muted/60 text-muted-foreground hover:bg-accent",
                            )}
                          >
                            <span>{mode.label}</span>
                            <kbd className="hidden sm:inline font-mono text-[9.5px] opacity-70">{mode.keyHint}</kbd>
                          </button>
                        ))}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <select
                          value={composerModelId}
                          onChange={(e) => {
                            setComposerModelId(e.target.value);
                            setComposerReasoning("");
                          }}
                          className="max-w-[190px] rounded-md border border-border/70 bg-background px-2 py-0.5 text-[11px]"
                        >
                          <option value="">Thread default model</option>
                          {models.map((m) => {
                            const id = m.modelId || m.id || "";
                            return id ? (
                              <option key={id} value={id}>
                                {formatModelLabel(m)}
                              </option>
                            ) : null;
                          })}
                        </select>
                        {composerModelId ? (
                          <select
                            value={composerReasoning}
                            onChange={(e) => setComposerReasoning(e.target.value as CapyReasoningMode | "")}
                            className="rounded-md border border-border/70 bg-background px-1.5 py-0.5 text-[11px]"
                          >
                            <option value="">Default effort</option>
                            {composerReasoningOptions.map((r) => (
                              <option key={r} value={r}>
                                {r}
                              </option>
                            ))}
                          </select>
                        ) : null}
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const fl = e.target.files;
                            if (!fl || fl.length === 0) return;
                            setUploadingFiles(true);
                            void uploadCapyFiles(config.apiKey, Array.from(fl))
                              .then((u) => setComposerFiles((prev) => [...prev, ...u]))
                              .catch(showError)
                              .finally(() => setUploadingFiles(false));
                          }}
                        />
                        <button
                          type="button"
                          disabled={uploadingFiles}
                          onClick={() => fileInputRef.current?.click()}
                          className="inline-flex items-center gap-1 rounded-md border border-border/70 px-2 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <PaperclipIcon className="size-3" />
                          {uploadingFiles ? "Uploading…" : "Attach"}
                        </button>
                      </div>
                    </div>

                    {composerFiles.length > 0 ? (
                      <div className="flex flex-wrap gap-1.5">
                        {composerFiles.map((f) => (
                          <span
                            key={f.fileId}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-500"
                          >
                            {f.name}
                            <button
                              type="button"
                              onClick={() => setComposerFiles((prev) => prev.filter((x) => x.fileId !== f.fileId))}
                            >
                              <XIcon className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    {/* Capy-native keyboard composer: Enter=Steer, Ctrl/Cmd+Enter=Interrupt, Alt+Enter=Queue, Shift+Enter=newline */}
                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key !== "Enter" || e.shiftKey) return;
                          e.preventDefault();
                          if (e.metaKey || e.ctrlKey) void handleSendMessage("interrupt");
                          else if (e.altKey) void handleSendMessage("queue");
                          else void handleSendMessage();
                        }}
                        placeholder="Message Capy… (Enter: Steer · Ctrl/⌘+Enter: Interrupt · Alt+Enter: Queue · Shift+Enter: Newline)"
                        className="min-h-[44px] flex-1 resize-none rounded-xl border border-border/80 bg-background px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={sendingMsg || (!composerText.trim() && composerFiles.length === 0)}
                        onClick={() => void handleSendMessage()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {sendingMsg ? <Loader2Icon className="size-3.5 animate-spin" /> : <SendIcon className="size-3.5" />}
                        {editingMsgId ? "Save" : "Send"}
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {activeTab === "captains" ? (
        <CapyCaptainsTab
          apiKey={config.apiKey}
          captains={captains}
          setCaptains={setCaptains}
          threads={threads}
          projects={projects}
          selectedCaptainId={selectedCaptainId}
          setSelectedCaptainId={setSelectedCaptainId}
          onOpenThread={openThreadFromAnywhere}
          onError={showError}
        />
      ) : null}

      {activeTab === "infra" ? (
        <CapyInfraTab
          apiKey={config.apiKey}
          docks={docks}
          pools={pools}
          projects={projects}
          onLaunchTarget={(tid) => {
            setNtTarget(tid);
            setNewThreadOpen(true);
          }}
          onLaunchProject={(pid) => {
            setNtProjectId(pid);
            setNewThreadOpen(true);
          }}
          onError={showError}
        />
      ) : null}

      {activeTab === "issues" ? (
        <CapyIssuesTab
          apiKey={config.apiKey}
          projects={projects}
          users={users}
          onError={showError}
        />
      ) : null}

      {activeTab === "reviews" ? (
        <CapyReviewsTab
          apiKey={config.apiKey}
          projects={projects}
          models={models}
          onError={showError}
        />
      ) : null}

      {activeTab === "automations" ? (
        <CapyAutomationsTab
          apiKey={config.apiKey}
          projects={projects}
          onOpenThread={openThreadFromAnywhere}
          onError={showError}
        />
      ) : null}

      {activeTab === "usage" ? (
        <CapyUsageTab apiKey={config.apiKey} balance={balance} onError={showError} />
      ) : null}

      {/* MODAL: NEW CAPY THREAD */}
      {newThreadOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Launch New Capy Thread</h3>
              <button type="button" onClick={() => setNewThreadOpen(false)}>
                <XIcon className="size-4 text-muted-foreground" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Project</label>
                  <select
                    value={ntProjectId}
                    onChange={(e) => setNtProjectId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  >
                    <option value="">No project (scratchpad)</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name || p.repoName || p.id}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Title (optional)</label>
                  <input
                    type="text"
                    value={ntTitle}
                    onChange={(e) => setNtTitle(e.target.value)}
                    placeholder="Auto-generated if blank"
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block font-medium">Execution Target (Cloud or Dock)</label>
                  <select
                    value={ntTarget}
                    onChange={(e) => setNtTarget(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                  >
                    <option value="cloud">Capy Cloud Sandbox</option>
                    {docks.map((d) => (
                      <option key={d.id} value={d.id}>
                        Dock: {d.name || d.id} {d.online ? "(online)" : "(offline)"}
                      </option>
                    ))}
                    {pools.map((p) => (
                      <option key={p.id} value={p.id}>
                        Pool: {p.name || p.id}
                      </option>
                    ))}
                  </select>
                </div>
                {ntTarget === "cloud" ? (
                  <div>
                    <label className="mb-1 block font-medium">Cloud Machine Size</label>
                    <select
                      value={ntMachineSize}
                      onChange={(e) => setNtMachineSize(e.target.value as CapyMachineSize)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 capitalize"
                    >
                      {MACHINE_SIZES.map((sz) => (
                        <option key={sz} value={sz}>
                          {sz}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="mb-1 block font-medium">Captain (optional)</label>
                    <select
                      value={ntCaptainId}
                      onChange={(e) => setNtCaptainId(e.target.value)}
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
                    >
                      <option value="">None</option>
                      {captains.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name || c.title || c.id}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block font-medium">Model</label>
                  <select
                    value={ntModelId}
                    onChange={(e) => setNtModelId(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background px-2 py-1.5"
                  >
                    <option value="">Default</option>
                    {models.map((m) => {
                      const id = m.modelId || m.id || "";
                      return id ? (
                        <option key={id} value={id}>
                          {formatModelLabel(m)}
                        </option>
                      ) : null;
                    })}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Reasoning</label>
                  <select
                    value={ntReasoning}
                    onChange={(e) => setNtReasoning(e.target.value as CapyReasoningMode | "")}
                    className="w-full rounded-lg border border-border bg-background px-2 py-1.5"
                  >
                    <option value="">Default</option>
                    {ALL_REASONING_MODES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block font-medium">Speed Mode</label>
                  <select
                    value={ntSpeed}
                    onChange={(e) =>
                      setNtSpeed(e.target.value as "standard" | "fast" | "ultrafast" | "pro" | "daybreak")
                    }
                    className="w-full rounded-lg border border-border bg-background px-2 py-1.5"
                  >
                    <option value="standard">Standard</option>
                    <option value="fast">Fast</option>
                    <option value="ultrafast">Ultrafast</option>
                    <option value="pro">Pro</option>
                    <option value="daybreak">Daybreak</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block font-medium">Prompt</label>
                <textarea
                  rows={4}
                  value={ntMessage}
                  onChange={(e) => setNtMessage(e.target.value)}
                  placeholder="Describe the task for Capy…"
                  className="w-full rounded-lg border border-border bg-background p-2.5 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block font-medium">
                  One-off Environment Variables (optional, NAME=VALUE per line)
                </label>
                <textarea
                  rows={2}
                  value={ntEnvRaw}
                  onChange={(e) => setNtEnvRaw(e.target.value)}
                  placeholder="FOO=bar"
                  className="w-full rounded-lg border border-border bg-background p-2 font-mono text-[11px]"
                />
              </div>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewThreadOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingThread || !ntMessage.trim()}
                onClick={() => void handleCreateThread()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
              >
                {creatingThread ? <Loader2Icon className="size-3.5 animate-spin" /> : <PlayIcon className="size-3.5" />}
                Launch Thread
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODAL: SETTINGS */}
      {settingsOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Capy API &amp; ACP Settings</h3>
              <button type="button" onClick={() => setSettingsOpen(false)}>
                <XIcon className="size-4 text-muted-foreground" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="mb-1 block font-medium">Capy API Key</label>
                <div className="relative">
                  <input
                    type={showKey ? "text" : "password"}
                    value={draftKey}
                    onChange={(e) => setDraftKey(e.target.value)}
                    className="w-full rounded-lg border border-border bg-background py-1.5 pl-2.5 pr-8 font-mono text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground"
                  >
                    {showKey ? <EyeOffIcon className="size-3.5" /> : <EyeIcon className="size-3.5" />}
                  </button>
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSyncAcp}
                  onChange={(e) => setDraftSyncAcp(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>
                  Sync key to <code className="font-mono">~/.config/capy/api-key</code> for native{" "}
                  <strong>capy-acp</strong> ({acpKeySynced ? "synced" : "not synced"})
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftLiveStream}
                  onChange={(e) => setDraftLiveStream(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Enable live SSE streaming on open threads &amp; subagents</span>
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-muted-foreground">
                <input
                  type="checkbox"
                  checked={alsoClearAcpOnDisconnect}
                  onChange={(e) => setAlsoClearAcpOnDisconnect(e.target.checked)}
                  className="accent-rose-500"
                />
                <span>Also delete local ~/.config/capy/api-key on Disconnect</span>
              </label>
              {connError ? (
                <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2 text-rose-500">
                  {connError}
                </div>
              ) : null}
            </div>
            <div className="mt-4 flex items-center justify-between">
              <button
                type="button"
                onClick={() => void handleDisconnect()}
                className="rounded-lg border border-rose-500/40 px-3 py-1.5 text-xs text-rose-500 hover:bg-rose-500/10"
              >
                Disconnect
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setSettingsOpen(false)}
                  className="rounded-lg border border-border px-3 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={testingConn}
                  onClick={() => void handleTestAndSaveKey()}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {testingConn ? "Saving…" : "Save"}
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
