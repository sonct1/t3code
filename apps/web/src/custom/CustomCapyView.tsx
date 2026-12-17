import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  ArchiveIcon,
  BotIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  ClipboardCopyIcon,
  Code2Icon,
  CpuIcon,
  ExternalLinkIcon,
  EyeIcon,
  EyeOffIcon,
  FolderIcon,
  GitPullRequestIcon,
  KeyRoundIcon,
  LayersIcon,
  ListTodoIcon,
  Loader2Icon,
  PaperclipIcon,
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
  TerminalIcon,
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
  addCapyCaptainCrew,
  archiveCapyThread,
  buildCapyToT3AcpLinkMap,
  cancelCapyAutomationRun,
  cancelQueuedCapyMessage,
  capyThreadWebUrl,
  checkLocalCapyAcpKeyStatus,
  clearCapyLocalKey,
  commentOnCapyIssue,
  createCapyCaptain,
  createCapyIssue,
  createCapyThread,
  dedupeAndSortCapyThreads,
  exportCapyThreadAsMarkdown,
  extractCapyThreadId,
  fileCapyThreadsInFolder,
  formatCapyRelativeTime,
  getCapyCaptainDigest,
  getCapyReviewSettings,
  getCapyThread,
  getCapyUsageBalance,
  getCapyUsageReport,
  interruptCapyThread,
  listCapyAutomationRuns,
  listCapyAutomations,
  listCapyCaptainCrew,
  listCapyCaptains,
  listCapyDocks,
  listCapyFolders,
  listCapyIssueComments,
  listCapyIssues,
  listCapyIssueStates,
  listCapyModels,
  listCapyProjectEnvVars,
  listCapyProjects,
  listCapyReviewRules,
  listCapySubagentMessages,
  listCapySubagents,
  listCapyThreadMessages,
  listCapyThreads,
  loadCapyLocalConfig,
  markCapyThreadRead,
  mergeCapyMessages,
  pinCapyThreads,
  regenerateCapyThreadTitle,
  removeCapyCaptainCrew,
  renameCapyThread,
  saveCapyLocalConfig,
  sendCapyMessage,
  sendQueuedCapyMessageNow,
  setCapyProjectEnvVars,
  startCapyReview,
  streamCapySse,
  syncCapyKeyToLocalAcp,
  takeOverCapyThread,
  toggleCapyAutomation,
  triggerCapyAutomation,
  unarchiveCapyThread,
  unpinCapyThreads,
  updateCapyIssue,
  uploadCapyFiles,
  type CapyAutomation,
  type CapyAutomationRun,
  type CapyCaptain,
  type CapyDeliveryMode,
  type CapyDock,
  type CapyDockPool,
  type CapyFolder,
  type CapyIssue,
  type CapyIssueState,
  type CapyLocalConfig,
  type CapyMachineSize,
  type CapyMessage,
  type CapyModelItem,
  type CapyProject,
  type CapyReasoningMode,
  type CapyReviewRule,
  type CapySubagent,
  type CapyT3AcpCandidate,
  type CapyThread,
  type CapyUsageBalance,
} from "./capyApi";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

type CapyMainTab = "threads" | "captains" | "infra" | "issues" | "reviews" | "automations";

const MACHINE_SIZES: CapyMachineSize[] = ["small", "medium", "large", "ultra", "hyper", "bigguy"];
const REASONING_MODES: CapyReasoningMode[] = [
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

interface LiveStreamFrame {
  kind: "assistant" | "tool";
  callId: string;
  name?: string | undefined;
  text: string;
}

function statusDotClass(status: string): string {
  switch (status) {
    case "working":
      return "bg-emerald-400 animate-pulse";
    case "waiting":
      return "bg-amber-400 animate-pulse";
    case "failed":
      return "bg-rose-500";
    case "archived":
      return "bg-muted-foreground/40";
    default:
      return "bg-muted-foreground/60";
  }
}

function formatBalanceLabel(b: CapyUsageBalance | null): string | null {
  if (!b) return null;
  const val =
    typeof b.remainingUsd === "number"
      ? b.remainingUsd
      : typeof b.balance === "number"
        ? b.balance
        : typeof b.credits === "number"
          ? b.credits
          : null;
  if (val === null) return null;
  const cur = (b.currency || "USD").toUpperCase();
  if (cur === "USD") return `$${val.toFixed(2)}`;
  return `${val.toFixed(2)} ${cur}`;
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

  // Settings modal drafts
  const [draftKey, setDraftKey] = useState(config.apiKey);
  const [draftLiveStream, setDraftLiveStream] = useState(config.liveStream);
  const [draftSyncAcp, setDraftSyncAcp] = useState(true);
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
  const [captains, setCaptains] = useState<CapyCaptain[]>([]);
  const [balance, setBalance] = useState<CapyUsageBalance | null>(null);

  // Threads state
  const [threads, setThreads] = useState<CapyThread[]>([]);
  const [nextCursor, setNextCursor] = useState<string | undefined>(undefined);
  const [loadingThreads, setLoadingThreads] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(initialThreadId);
  const [selectedThreadMeta, setSelectedThreadMeta] = useState<CapyThread | null>(null);

  // Thread list filters
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [originFilter, setOriginFilter] = useState<"all" | "acp" | "external">("all");
  const [showArchived, setShowArchived] = useState(false);
  const [pinnedFirst, setPinnedFirst] = useState(true);

  // Transcript & SSE state
  const [messages, setMessages] = useState<CapyMessage[]>([]);
  const [messagesCache, setMessagesCache] = useState<Record<string, CapyMessage[]>>({});
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_VISIBLE_MESSAGES);
  const [subagents, setSubagents] = useState<CapySubagent[]>([]);
  const [activeSubagentId, setActiveSubagentId] = useState<string | null>(null);
  const [subagentMessages, setSubagentMessages] = useState<CapyMessage[]>([]);
  const [loadingSubagentMsgs, setLoadingSubagentMsgs] = useState(false);

  const [sseConnected, setSseConnected] = useState(false);
  const [liveFrames, setLiveFrames] = useState<LiveStreamFrame[]>([]);
  const lastEventIdRef = useRef<string | undefined>(undefined);

  // Transcript UI toggles
  const [showRawJson, setShowRawJson] = useState(false);
  const [copiedMd, setCopiedMd] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState("");
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);

  // Composer state
  const [composerText, setComposerText] = useState("");
  const [composerDelivery, setComposerDelivery] = useState<CapyDeliveryMode>("steer");
  const [composerModelId, setComposerModelId] = useState<string>("");
  const [composerFiles, setComposerFiles] = useState<Array<{ id: string; name: string }>>([]);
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
  const [ntTarget, setNtTarget] = useState<string>("cloud"); // "cloud" or dock/pool ID
  const [ntMachineSize, setNtMachineSize] = useState<CapyMachineSize>("medium");
  const [ntCaptainId, setNtCaptainId] = useState("");
  const [ntEnvRaw, setNtEnvRaw] = useState("");
  const [ntFiles, setNtFiles] = useState<Array<{ id: string; name: string }>>([]);
  const [creatingThread, setCreatingThread] = useState(false);

  // Captains tab state
  const [selectedCaptainId, setSelectedCaptainId] = useState<string | null>(null);
  const [captainCrew, setCaptainCrew] = useState<CapyThread[]>([]);
  const [captainDigest, setCaptainDigest] = useState<Record<string, unknown> | null>(null);
  const [loadingCaptainDetail, setLoadingCaptainDetail] = useState(false);
  const [newCapOpen, setNewCapOpen] = useState(false);
  const [newCapTitle, setNewCapTitle] = useState("");
  const [newCapMsg, setNewCapMsg] = useState("");
  const [newCapProj, setNewCapProj] = useState("");
  const [creatingCap, setCreatingCap] = useState(false);
  const [crewAddThreadId, setCrewAddThreadId] = useState("");

  // Infra (Docks & Projects) env vars state
  const [expandedProjectId, setExpandedProjectId] = useState<string | null>(null);
  const [projectEnvVars, setProjectEnvVars] = useState<
    Array<{ key: string; value?: string | undefined; isSecret?: boolean | undefined }>
  >([]);
  const [loadingEnvVars, setLoadingEnvVars] = useState(false);
  const [newEnvKey, setNewEnvKey] = useState("");
  const [newEnvVal, setNewEnvVal] = useState("");
  const [savingEnvVar, setSavingEnvVar] = useState(false);

  // Issues tab state
  const [issues, setIssues] = useState<CapyIssue[]>([]);
  const [issueStates, setIssueStates] = useState<CapyIssueState[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [issueSearch, setIssueSearch] = useState("");
  const [issueStateFilter, setIssueStateFilter] = useState("all");
  const [selectedIssueCode, setSelectedIssueCode] = useState<string | null>(null);
  const [issueComments, setIssueComments] = useState<
    Array<{ id: string; body?: string | undefined; text?: string | undefined; authorName?: string | undefined; createdAt?: string | undefined }>
  >([]);
  const [commentDraft, setCommentDraft] = useState("");
  const [newIssueOpen, setNewIssueOpen] = useState(false);
  const [newIssueTitle, setNewIssueTitle] = useState("");
  const [newIssueDesc, setNewIssueDesc] = useState("");
  const [newIssueProj, setNewIssueProj] = useState("");
  const [creatingIssue, setCreatingIssue] = useState(false);

  // Reviews tab state
  const [reviewRules, setReviewRules] = useState<CapyReviewRule[]>([]);
  const [reviewSettings, setReviewSettings] = useState<Record<string, unknown> | null>(null);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [prUrlDraft, setPrUrlDraft] = useState("");
  const [startingReview, setStartingReview] = useState(false);
  const [lastReviewResult, setLastReviewResult] = useState<Record<string, unknown> | null>(null);

  // Automations & Usage tab state
  const [automations, setAutomations] = useState<CapyAutomation[]>([]);
  const [usageReport, setUsageReport] = useState<Record<string, unknown> | null>(null);
  const [loadingAuto, setLoadingAuto] = useState(false);
  const [expandedAutoId, setExpandedAutoId] = useState<string | null>(null);
  const [autoRuns, setAutoRuns] = useState<CapyAutomationRun[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);

  const isConnected = Boolean(config.apiKey.trim());

  // Check local ACP key sync status on mount
  useEffect(() => {
    void checkLocalCapyAcpKeyStatus().then(setAcpKeySynced);
  }, []);

  // Sync T3 ACP threads map for two-way linking
  const t3AcpCandidates = useMemo<CapyT3AcpCandidate[]>(() => {
    const groupById = new Map(t3Groups.map((g) => [g.id, g]));
    return t3Threads.map((t) => {
      const grp = groupOfThread(t.key);
      const grpObj = grp ? groupById.get(grp.id) : undefined;
      return {
        key: t.key,
        id: t.id,
        environmentId: t.environmentId,
        title: t.title,
        projectName: t.projectName,
        providerInstanceId: t.providerInstanceId ?? null,
        activeProviderThreadId: t.activeProviderThreadId ?? null,
        groupId: grpObj?.id ?? grp?.id ?? null,
        groupName: grpObj?.name ?? grp?.name ?? null,
        updatedAtMs: t.updatedAtMs,
      };
    });
  }, [t3Threads, t3Groups, groupOfThread]);

  const acpLinkMap = useMemo(
    () => buildCapyToT3AcpLinkMap(threads, t3AcpCandidates),
    [threads, t3AcpCandidates],
  );

  const projectNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of projects) {
      m.set(p.id, p.name || p.repoName || p.slug || p.id);
    }
    return m;
  }, [projects]);

  const dockNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const d of docks) m.set(d.id, d.name || d.id);
    for (const p of pools) m.set(p.id, p.name ? `Pool: ${p.name}` : p.id);
    return m;
  }, [docks, pools]);

  // Load catalog + threads when connected
  const loadCatalogAndThreads = useCallback(
    async (archivedFlag = showArchived) => {
      if (!config.apiKey.trim()) return;
      setLoadingThreads(true);
      setBannerError(null);
      try {
        const [threadsRes, modelsRes, projectsRes, docksRes, foldersRes, captainsRes, balRes] =
          await Promise.allSettled([
            listCapyThreads(config.apiKey, { archived: archivedFlag, limit: 50 }),
            listCapyModels(config.apiKey),
            listCapyProjects(config.apiKey),
            listCapyDocks(config.apiKey),
            listCapyFolders(config.apiKey),
            listCapyCaptains(config.apiKey),
            getCapyUsageBalance(config.apiKey),
          ]);

        if (threadsRes.status === "fulfilled") {
          const sorted = dedupeAndSortCapyThreads(threadsRes.value.items);
          setThreads(sorted);
          setNextCursor(threadsRes.value.nextCursor);
          setSelectedThreadId((prev) => prev ?? sorted[0]?.id ?? null);
        } else {
          setBannerError(
            threadsRes.reason instanceof Error
              ? threadsRes.reason.message
              : String(threadsRes.reason),
          );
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
        if (foldersRes.status === "fulfilled") setFolders(foldersRes.value);
        if (captainsRes.status === "fulfilled") {
          setCaptains(captainsRes.value);
          setSelectedCaptainId((prev) => prev ?? captainsRes.value[0]?.id ?? null);
        }
        if (balRes.status === "fulfilled") setBalance(balRes.value);
      } finally {
        setLoadingThreads(false);
      }
    },
    [config.apiKey, showArchived],
  );

  useEffect(() => {
    if (isConnected) {
      void loadCatalogAndThreads(showArchived);
    }
  }, [isConnected, showArchived, loadCatalogAndThreads]);

  // Load selected thread details, messages, and subagents
  const refreshSelectedThread = useCallback(
    async (threadId: string, silent = false) => {
      if (!config.apiKey.trim()) return;
      if (!silent) setLoadingMessages(true);
      try {
        const [metaRes, msgsRes, subRes] = await Promise.allSettled([
          getCapyThread(config.apiKey, threadId),
          listCapyThreadMessages(config.apiKey, threadId, { limit: 200 }),
          listCapySubagents(config.apiKey, threadId),
        ]);
        if (metaRes.status === "fulfilled") {
          setSelectedThreadMeta(metaRes.value);
          setThreads((prev) => dedupeAndSortCapyThreads([metaRes.value, ...prev]));
        }
        if (msgsRes.status === "fulfilled") {
          setMessages((prev) => {
            const next = silent ? mergeCapyMessages(prev, msgsRes.value.items) : msgsRes.value.items;
            setMessagesCache((c) => ({ ...c, [threadId]: next }));
            return next;
          });
        }
        if (subRes.status === "fulfilled") {
          setSubagents(subRes.value);
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [config.apiKey],
  );

  useEffect(() => {
    if (!selectedThreadId || !isConnected) {
      setMessages([]);
      setSelectedThreadMeta(null);
      setSubagents([]);
      setActiveSubagentId(null);
      setLiveFrames([]);
      return;
    }
    setVisibleLimit(INITIAL_VISIBLE_MESSAGES);
    setActiveSubagentId(null);
    setSubagentMessages([]);
    setLiveFrames([]);
    lastEventIdRef.current = undefined;

    const cached = messagesCache[selectedThreadId];
    if (cached && cached.length > 0) {
      setMessages(cached);
    }
    const listMatch = threads.find((t) => t.id === selectedThreadId) ?? null;
    if (listMatch) setSelectedThreadMeta(listMatch);

    void refreshSelectedThread(selectedThreadId, Boolean(cached && cached.length > 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedThreadId, isConnected]);

  // Live SSE streaming for the selected thread
  useEffect(() => {
    if (!isConnected || !selectedThreadId || !config.liveStream || activeTab !== "threads") {
      setSseConnected(false);
      return;
    }
    const ctrl = new AbortController();
    let active = true;

    const run = async () => {
      while (active && !ctrl.signal.aborted) {
        try {
          setSseConnected(true);
          await streamCapySse(
            config.apiKey,
            `/threads/${encodeURIComponent(selectedThreadId)}/stream?frames=subagent`,
            {
              after: lastEventIdRef.current,
              signal: ctrl.signal,
              onEvent: (evt) => {
                if (evt.id) lastEventIdRef.current = evt.id;
                const d = (evt.data && typeof evt.data === "object"
                  ? (evt.data as Record<string, unknown>)
                  : {}) as Record<string, unknown>;

                if (evt.event === "status" && typeof d.status === "string") {
                  const st = d.status;
                  setSelectedThreadMeta((prev) => (prev ? { ...prev, status: st } : prev));
                  setThreads((prev) =>
                    prev.map((t) => (t.id === selectedThreadId ? { ...t, status: st } : t)),
                  );
                } else if (evt.event === "assistant") {
                  const text = typeof d.text === "string" ? d.text : "";
                  const callId = typeof d.callId === "string" ? d.callId : "assistant-live";
                  if (text) {
                    setLiveFrames((prev) => {
                      const idx = prev.findIndex((f) => f.kind === "assistant" && f.callId === callId);
                      if (idx >= 0) {
                        const copy = [...prev];
                        copy[idx] = { kind: "assistant", callId, text };
                        return copy;
                      }
                      return [...prev, { kind: "assistant", callId, text }];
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
                      copy[idx] = { kind: "tool", callId, name, text };
                      return copy;
                    }
                    return [...prev, { kind: "tool", callId, name, text }];
                  });
                } else if (
                  evt.event === "transcript" ||
                  evt.event === "done" ||
                  (evt.event === "turn" && d.phase === "end") ||
                  (evt.event === "run" && d.phase === "end")
                ) {
                  if (evt.event === "done" || d.phase === "end") {
                    setLiveFrames([]);
                  }
                  void refreshSelectedThread(selectedThreadId, true);
                }
              },
            },
          );
        } catch {
          if (!active || ctrl.signal.aborted) break;
          setSseConnected(false);
          await new Promise((r) => setTimeout(r, 2500));
        }
      }
      setSseConnected(false);
    };

    void run();
    return () => {
      active = false;
      ctrl.abort();
      setSseConnected(false);
    };
  }, [isConnected, selectedThreadId, config.apiKey, config.liveStream, activeTab, refreshSelectedThread]);

  // Tab-specific lazy loading
  useEffect(() => {
    if (!isConnected) return;
    if (activeTab === "captains" && selectedCaptainId) {
      setLoadingCaptainDetail(true);
      void Promise.allSettled([
        listCapyCaptainCrew(config.apiKey, selectedCaptainId),
        getCapyCaptainDigest(config.apiKey, selectedCaptainId),
      ]).then(([crewRes, digRes]) => {
        if (crewRes.status === "fulfilled") setCaptainCrew(crewRes.value);
        if (digRes.status === "fulfilled") setCaptainDigest(digRes.value);
        setLoadingCaptainDetail(false);
      });
    } else if (activeTab === "issues") {
      setLoadingIssues(true);
      void Promise.allSettled([
        listCapyIssues(config.apiKey),
        listCapyIssueStates(config.apiKey),
      ]).then(([issRes, stRes]) => {
        if (issRes.status === "fulfilled") setIssues(issRes.value);
        if (stRes.status === "fulfilled") setIssueStates(stRes.value);
        setLoadingIssues(false);
      });
    } else if (activeTab === "reviews") {
      setLoadingReviews(true);
      void Promise.allSettled([
        listCapyReviewRules(config.apiKey),
        getCapyReviewSettings(config.apiKey),
      ]).then(([rulesRes, setRes]) => {
        if (rulesRes.status === "fulfilled") setReviewRules(rulesRes.value);
        if (setRes.status === "fulfilled") setReviewSettings(setRes.value);
        setLoadingReviews(false);
      });
    } else if (activeTab === "automations") {
      setLoadingAuto(true);
      void Promise.allSettled([
        listCapyAutomations(config.apiKey),
        getCapyUsageReport(config.apiKey),
      ]).then(([autoRes, repRes]) => {
        if (autoRes.status === "fulfilled") setAutomations(autoRes.value);
        if (repRes.status === "fulfilled") setUsageReport(repRes.value);
        setLoadingAuto(false);
      });
    }
  }, [activeTab, isConnected, config.apiKey, selectedCaptainId]);

  // Escape key layering
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (settingsOpen) {
        setSettingsOpen(false);
      } else if (newThreadOpen) {
        setNewThreadOpen(false);
      } else if (newIssueOpen) {
        setNewIssueOpen(false);
      } else if (newCapOpen) {
        setNewCapOpen(false);
      } else if (activeSubagentId) {
        setActiveSubagentId(null);
      } else if (searchQuery) {
        setSearchQuery("");
      } else {
        closeSurface();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [settingsOpen, newThreadOpen, newIssueOpen, newCapOpen, activeSubagentId, searchQuery, closeSurface]);

  // Filtered threads
  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (!showArchived && t.archived) return false;
      if (statusFilter !== "all" && t.status !== statusFilter) return false;
      if (projectFilter !== "all" && (t.projectId || "") !== projectFilter) return false;
      if (originFilter === "acp" && !acpLinkMap.has(t.id)) return false;
      if (originFilter === "external" && acpLinkMap.has(t.id)) return false;
      if (q) {
        const hay = [
          t.id,
          t.title || "",
          t.projectId ? projectNameById.get(t.projectId) || t.projectId : "",
          t.dockId ? dockNameById.get(t.dockId) || t.dockId : "",
          t.branch || "",
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    if (pinnedFirst) {
      return [...list].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
    }
    return list;
  }, [
    threads,
    showArchived,
    statusFilter,
    projectFilter,
    originFilter,
    searchQuery,
    acpLinkMap,
    projectNameById,
    dockNameById,
    pinnedFirst,
  ]);

  const activeThread = useMemo(
    () => selectedThreadMeta ?? threads.find((t) => t.id === selectedThreadId) ?? null,
    [selectedThreadMeta, threads, selectedThreadId],
  );

  const visibleMessages = useMemo(() => {
    if (messages.length <= visibleLimit) return messages;
    return messages.slice(messages.length - visibleLimit);
  }, [messages, visibleLimit]);
  const hiddenMsgCount = Math.max(0, messages.length - visibleMessages.length);

  // Handlers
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
      const saved = saveCapyLocalConfig({ apiKey: key, liveStream: draftLiveStream });
      setConfig(saved);
      if (draftSyncAcp) {
        const synced = await syncCapyKeyToLocalAcp(key);
        setAcpKeySynced(synced);
      }
      setSettingsOpen(false);
    } catch (err) {
      setConnError(err instanceof Error ? err.message : String(err));
    } finally {
      setTestingConn(false);
    }
  };

  const handleDisconnect = async () => {
    const cleared = clearCapyLocalKey();
    setConfig(cleared);
    setDraftKey("");
    setThreads([]);
    setMessages([]);
    setSelectedThreadId(null);
    setBalance(null);
    await syncCapyKeyToLocalAcp(null);
    setAcpKeySynced(false);
    setSettingsOpen(false);
  };

  const handleSearchEnter = async () => {
    const extracted = extractCapyThreadId(searchQuery);
    if (!extracted || !config.apiKey.trim()) return;
    setSelectedThreadId(extracted);
    setActiveTab("threads");
    setSearchQuery("");
  };

  const handleLoadMoreThreads = async () => {
    if (!nextCursor || loadingMore || !config.apiKey.trim()) return;
    setLoadingMore(true);
    try {
      const res = await listCapyThreads(config.apiKey, {
        archived: showArchived,
        limit: 50,
        cursor: nextCursor,
      });
      setThreads((prev) => dedupeAndSortCapyThreads([...prev, ...res.items]));
      setNextCursor(res.nextCursor);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingMore(false);
    }
  };

  const handleSendMessage = async () => {
    if (!activeThread || !config.apiKey.trim()) return;
    const text = composerText.trim();
    if (!text && composerFiles.length === 0) return;
    setSendingMsg(true);
    setBannerError(null);
    try {
      await sendCapyMessage(config.apiKey, activeThread.id, {
        text: text || "(attached files)",
        delivery: composerDelivery,
        model: composerModelId ? { modelId: composerModelId } : undefined,
        files: composerFiles.length > 0 ? composerFiles : undefined,
      });
      setComposerText("");
      setComposerFiles([]);
      await refreshSelectedThread(activeThread.id, true);
      setTimeout(() => transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" }), 80);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setSendingMsg(false);
    }
  };

  const handleUploadFiles = async (fileList: FileList | null, target: "composer" | "newThread") => {
    if (!fileList || fileList.length === 0 || !config.apiKey.trim()) return;
    setUploadingFiles(true);
    try {
      const uploaded = await uploadCapyFiles(config.apiKey, Array.from(fileList));
      if (target === "composer") {
        setComposerFiles((prev) => [...prev, ...uploaded]);
      } else {
        setNtFiles((prev) => [...prev, ...uploaded]);
      }
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setUploadingFiles(false);
    }
  };

  const handleCreateThread = async () => {
    if (!config.apiKey.trim() || !ntMessage.trim()) return;
    setCreatingThread(true);
    setBannerError(null);
    try {
      const envVars: Array<{ key: string; value: string }> = [];
      for (const line of ntEnvRaw.split("\n")) {
        const trimmed = line.trim();
        if (!trimmed || trimmed.startsWith("#")) continue;
        const eq = trimmed.indexOf("=");
        if (eq > 0) {
          envVars.push({ key: trimmed.slice(0, eq).trim(), value: trimmed.slice(eq + 1).trim() });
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
        files: ntFiles.length > 0 ? ntFiles : undefined,
        environmentVariables: envVars.length > 0 ? envVars : undefined,
      });
      setThreads((prev) => dedupeAndSortCapyThreads([created, ...prev]));
      setSelectedThreadId(created.id);
      setActiveTab("threads");
      setNewThreadOpen(false);
      setNtTitle("");
      setNtMessage("");
      setNtEnvRaw("");
      setNtFiles([]);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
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
      const msgs = await listCapySubagentMessages(config.apiKey, subId);
      setSubagentMessages(msgs);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingSubagentMsgs(false);
    }
  };

  const handleOpenProjectEnvVars = async (projectId: string) => {
    if (expandedProjectId === projectId) {
      setExpandedProjectId(null);
      return;
    }
    setExpandedProjectId(projectId);
    setLoadingEnvVars(true);
    try {
      const vars = await listCapyProjectEnvVars(config.apiKey, projectId);
      setProjectEnvVars(vars);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
      setProjectEnvVars([]);
    } finally {
      setLoadingEnvVars(false);
    }
  };

  const handleSaveProjectEnvVar = async (projectId: string) => {
    if (!newEnvKey.trim()) return;
    setSavingEnvVar(true);
    try {
      await setCapyProjectEnvVars(config.apiKey, projectId, [
        { key: newEnvKey.trim(), value: newEnvVal },
      ]);
      setNewEnvKey("");
      setNewEnvVal("");
      const vars = await listCapyProjectEnvVars(config.apiKey, projectId);
      setProjectEnvVars(vars);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : String(err));
    } finally {
      setSavingEnvVar(false);
    }
  };

  const handleOpenIssue = async (code: string) => {
    setSelectedIssueCode(code);
    try {
      const comments = await listCapyIssueComments(config.apiKey, code);
      setIssueComments(comments);
    } catch {
      setIssueComments([]);
    }
  };

  const handleOpenAutoRuns = async (autoId: string) => {
    if (expandedAutoId === autoId) {
      setExpandedAutoId(null);
      return;
    }
    setExpandedAutoId(autoId);
    setLoadingRuns(true);
    try {
      const runs = await listCapyAutomationRuns(config.apiKey, autoId);
      setAutoRuns(runs);
    } catch {
      setAutoRuns([]);
    } finally {
      setLoadingRuns(false);
    }
  };

  const openLinkedT3Thread = (envId: string, t3Id: string) => {
    closeSurface();
    void router.navigate({
      to: "/$environmentId/$threadId",
      params: { environmentId: envId, threadId: t3Id },
    });
  };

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
            <span className="text-sm font-semibold">Capy Control Plane</span>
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
                  Full Capy threads, Cloud &amp; Dock machines, Captains, Issues, Reviews &amp; Automations — plus 1-click key sync for native T3 Code ACP.
                </p>
              </div>
            </div>

            <div className="mb-4 rounded-xl border border-border/70 bg-muted/40 p-3 text-xs text-muted-foreground">
              Generate an API key in{" "}
              <a
                href="https://capy.ai/settings"
                target="_blank"
                rel="noreferrer"
                className="font-medium text-emerald-500 hover:underline"
              >
                Capy Settings → API Keys ↗
              </a>{" "}
              (or <code className="rounded bg-background px-1 py-0.5 font-mono text-[11px]">capy auth login</code>).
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
            <p className="mb-3 text-[11px] text-muted-foreground">
              Stored only in this device&apos;s local storage — never written to `:3774` workspace sync.
            </p>

            <div className="mb-4 space-y-2 rounded-xl border border-border/60 bg-background/50 p-3 text-xs">
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftSyncAcp}
                  onChange={(e) => setDraftSyncAcp(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>
                  Also sync key to local <code className="font-mono text-[11px]">~/.config/capy/api-key</code>{" "}
                  (unlocks native <strong>Capy ACP</strong> in Fleet Canvas &amp; Composer)
                </span>
              </label>
              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftLiveStream}
                  onChange={(e) => setDraftLiveStream(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Live SSE streaming for open threads</span>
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
                {testingConn ? "Connecting..." : "Test & Connect"}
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
            <span
              className="hidden sm:inline-flex shrink-0 items-center rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] font-medium text-emerald-500"
              title="Capy credit balance"
            >
              {balanceLabel}
            </span>
          ) : null}

          {acpKeySynced ? (
            <span
              className="hidden md:inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[10px] font-medium text-sky-500"
              title="Local ~/.config/capy/api-key synced for native capy-acp provider"
            >
              <ShieldCheckIcon className="size-2.5" />
              ACP ready
            </span>
          ) : null}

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
                { id: "issues" as const, label: "Issues", Icon: ListTodoIcon, count: issues.length },
                { id: "reviews" as const, label: "Reviews", Icon: GitPullRequestIcon, count: reviewRules.length },
                { id: "automations" as const, label: "Automations", Icon: ZapIcon, count: automations.length },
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
            onClick={() => void loadCatalogAndThreads(showArchived)}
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

      {/* TAB 1: THREADS */}
      {activeTab === "threads" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {/* Left Sidebar */}
          <div className="flex w-72 sm:w-80 shrink-0 flex-col border-r border-border/60 bg-sidebar/30">
            <div className="space-y-2 border-b border-border/60 p-2.5">
              <div className="relative">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") void handleSearchEnter();
                  }}
                  placeholder="Search or paste jam_... / Capy URL"
                  className="w-full rounded-lg border border-border/70 bg-background py-1.5 pl-8 pr-2.5 text-xs focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-1">
                {(["all", "working", "waiting", "idle", "failed"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={cn(
                      "rounded-md px-1.5 py-0.5 text-[10.5px] font-medium capitalize transition-colors",
                      statusFilter === st
                        ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                        : "bg-muted/50 text-muted-foreground hover:bg-accent",
                    )}
                  >
                    {st}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  className="min-w-0 flex-1 rounded-md border border-border/70 bg-background px-2 py-1 text-[11px]"
                >
                  <option value="all">All projects</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name || p.repoName || p.id}
                    </option>
                  ))}
                </select>
                <select
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value as "all" | "acp" | "external")}
                  className="rounded-md border border-border/70 bg-background px-1.5 py-1 text-[11px]"
                >
                  <option value="all">All</option>
                  <option value="acp">T3 ACP</option>
                  <option value="external">External</option>
                </select>
              </div>

              <div className="flex items-center justify-between text-[10.5px] text-muted-foreground">
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={pinnedFirst}
                    onChange={(e) => setPinnedFirst(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Pinned ↑
                </label>
                <label className="flex cursor-pointer items-center gap-1">
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    className="accent-emerald-500"
                  />
                  Archived
                </label>
                <span>{filteredThreads.length} shown</span>
              </div>
            </div>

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
                    const dockLabel = t.dockId ? dockNameById.get(t.dockId) : null;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedThreadId(t.id)}
                        className={cn(
                          "w-full rounded-lg border px-2.5 py-2 text-left transition-colors",
                          selected
                            ? "border-emerald-500/40 bg-emerald-500/10"
                            : "border-transparent hover:bg-accent/60",
                        )}
                      >
                        <div className="flex items-center gap-1.5">
                          <span className={cn("size-2 shrink-0 rounded-full", statusDotClass(t.status))} />
                          <span className="min-w-0 flex-1 truncate text-xs font-medium">
                            {t.title || t.id}
                          </span>
                          {t.pinned ? <PinIcon className="size-3 shrink-0 text-amber-500" /> : null}
                          {t.unread ? <span className="size-1.5 shrink-0 rounded-full bg-sky-400" /> : null}
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground">
                            {formatCapyRelativeTime(t.lastActivityAt || t.updatedAt || t.createdAt)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1 text-[10px] text-muted-foreground">
                          {projLabel ? (
                            <span className="truncate rounded bg-muted/70 px-1.5 py-0.2 max-w-[130px]">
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
                      onClick={() => void handleLoadMoreThreads()}
                      className="mt-1 w-full rounded-lg border border-border/70 py-1.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground"
                    >
                      {loadingMore ? "Loading…" : "Load more threads"}
                    </button>
                  ) : null}
                </div>
              )}
            </div>
          </div>

          {/* Right Pane: Selected Thread Transcript */}
          <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
            {!activeThread ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 text-xs text-muted-foreground">
                <SparklesIcon className="size-8 opacity-30" />
                <p>Select a Capy thread or launch a new one on Cloud or a registered Dock.</p>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="shrink-0 border-b border-border/60 bg-card/40 px-4 py-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <span className={cn("size-2.5 shrink-0 rounded-full", statusDotClass(activeThread.status))} />
                      {renaming ? (
                        <div className="flex items-center gap-1">
                          <input
                            type="text"
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && renameDraft.trim()) {
                                void renameCapyThread(config.apiKey, activeThread.id, renameDraft.trim()).then(
                                  (u) => {
                                    setSelectedThreadMeta(u);
                                    setThreads((prev) => dedupeAndSortCapyThreads([u, ...prev]));
                                    setRenaming(false);
                                  },
                                );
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
                              void renameCapyThread(config.apiKey, activeThread.id, renameDraft.trim()).then(
                                (u) => {
                                  setSelectedThreadMeta(u);
                                  setThreads((prev) => dedupeAndSortCapyThreads([u, ...prev]));
                                  setRenaming(false);
                                },
                              );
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
                      <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium capitalize text-muted-foreground">
                        {activeThread.status}
                      </span>
                      {sseConnected ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                          <RadioIcon className="size-2.5 animate-pulse" />
                          Live SSE
                        </span>
                      ) : null}
                    </div>

                    {/* Action buttons */}
                    <div className="flex flex-wrap items-center gap-1">
                      {(() => {
                        const acpLink = acpLinkMap.get(activeThread.id);
                        return acpLink ? (
                          <button
                            type="button"
                            onClick={() => openLinkedT3Thread(acpLink.environmentId, acpLink.t3ThreadId)}
                            className="inline-flex items-center gap-1 rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-500 hover:bg-sky-500/25"
                          >
                            Open in T3 ↗
                          </button>
                        ) : null;
                      })()}

                      {activeThread.status === "working" ? (
                        <button
                          type="button"
                          onClick={() => void interruptCapyThread(config.apiKey, activeThread.id)}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/15 px-2 py-1 text-[11px] font-medium text-rose-500 hover:bg-rose-500/25"
                        >
                          <SquareIcon className="size-3" /> Stop
                        </button>
                      ) : null}

                      <button
                        type="button"
                        onClick={() =>
                          void (activeThread.pinned
                            ? unpinCapyThreads(config.apiKey, [activeThread.id])
                            : pinCapyThreads(config.apiKey, [activeThread.id])
                          ).then(() => refreshSelectedThread(activeThread.id, true))
                        }
                        className={cn(
                          "rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground",
                          activeThread.pinned && "border-amber-500/40 bg-amber-500/10 text-amber-500",
                        )}
                        title={activeThread.pinned ? "Unpin" : "Pin"}
                      >
                        <PinIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void regenerateCapyThreadTitle(config.apiKey, activeThread.id).then(() =>
                            refreshSelectedThread(activeThread.id, true),
                          )
                        }
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Regenerate title"
                      >
                        <Wand2Icon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void takeOverCapyThread(config.apiKey, activeThread.id).then(() =>
                            refreshSelectedThread(activeThread.id, true),
                          )
                        }
                        className="rounded-md border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Take over thread ownership"
                      >
                        Take Over
                      </button>

                      {activeThread.unread ? (
                        <button
                          type="button"
                          onClick={() =>
                            void markCapyThreadRead(config.apiKey, activeThread.id).then(() =>
                              refreshSelectedThread(activeThread.id, true),
                            )
                          }
                          className="rounded-md border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent"
                        >
                          Mark Read
                        </button>
                      ) : null}

                      {folders.length > 0 ? (
                        <div className="relative">
                          <button
                            type="button"
                            onClick={() => setFolderMenuOpen((v) => !v)}
                            className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                            title="File in folder"
                          >
                            <FolderIcon className="size-3.5" />
                          </button>
                          {folderMenuOpen ? (
                            <div className="absolute right-0 top-full z-30 mt-1 w-44 rounded-lg border border-border bg-popover p-1 shadow-xl">
                              {folders.map((f) => (
                                <button
                                  key={f.id}
                                  type="button"
                                  onClick={() => {
                                    setFolderMenuOpen(false);
                                    void fileCapyThreadsInFolder(config.apiKey, f.id, [activeThread.id]);
                                  }}
                                  className="flex w-full items-center gap-1.5 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                                >
                                  <FolderIcon className="size-3" />
                                  <span className="truncate">{f.name}</span>
                                </button>
                              ))}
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
                          ).then(() => loadCatalogAndThreads(showArchived))
                        }
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title={activeThread.archived ? "Unarchive" : "Archive"}
                      >
                        <ArchiveIcon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => setShowRawJson((v) => !v)}
                        className={cn(
                          "rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground",
                          showRawJson && "bg-accent text-foreground",
                        )}
                        title="Toggle Raw JSON"
                      >
                        <Code2Icon className="size-3.5" />
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          const md = exportCapyThreadAsMarkdown(activeThread, messages);
                          void navigator.clipboard.writeText(md);
                          setCopiedMd(true);
                          setTimeout(() => setCopiedMd(false), 1800);
                        }}
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Copy Markdown transcript"
                      >
                        {copiedMd ? <CheckIcon className="size-3.5 text-emerald-500" /> : <ClipboardCopyIcon className="size-3.5" />}
                      </button>

                      <a
                        href={capyThreadWebUrl(activeThread.id)}
                        target="_blank"
                        rel="noreferrer"
                        className="rounded-md border border-border/60 p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                        title="Open in Capy Web"
                      >
                        <ExternalLinkIcon className="size-3.5" />
                      </a>
                    </div>
                  </div>

                  {/* Metadata subtitle */}
                  <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[10.5px] text-muted-foreground">
                    <span>{activeThread.id}</span>
                    {activeThread.projectId ? (
                      <span>· {projectNameById.get(activeThread.projectId) || activeThread.projectId}</span>
                    ) : null}
                    {activeThread.dockId ? (
                      <span className="text-violet-500">
                        · Dock: {dockNameById.get(activeThread.dockId) || activeThread.dockId}
                      </span>
                    ) : activeThread.machineSize ? (
                      <span>· Cloud: {activeThread.machineSize}</span>
                    ) : null}
                    {activeThread.lastModelId ? <span>· {activeThread.lastModelId}</span> : null}
                    {activeThread.branch ? <span>· ⎇ {activeThread.branch}</span> : null}
                    <span>· {messages.length} msgs</span>
                  </div>

                  {/* Subagents strip */}
                  {subagents.length > 0 ? (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-border/40 pt-2">
                      <span className="text-[10.5px] font-medium text-muted-foreground">
                        Subagents ({subagents.length}):
                      </span>
                      {subagents.map((sa) => (
                        <button
                          key={sa.id}
                          type="button"
                          onClick={() => void handleOpenSubagent(sa.id)}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] transition-colors",
                            activeSubagentId === sa.id
                              ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500"
                              : "border-border/60 bg-background/60 text-muted-foreground hover:bg-accent hover:text-foreground",
                          )}
                        >
                          <span className={cn("size-1.5 rounded-full", statusDotClass(sa.status))} />
                          <span className="max-w-[160px] truncate">
                            {sa.title || sa.subagentPath || sa.id}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                {/* Collapsible Subagent Transcript Drawer */}
                {activeSubagentId ? (
                  <div className="max-h-64 shrink-0 overflow-y-auto border-b border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        Subagent Transcript · {activeSubagentId}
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
                          <div
                            key={m.id}
                            className="rounded-lg border border-border/60 bg-background/80 p-2 text-xs"
                          >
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
                      {JSON.stringify({ thread: activeThread, subagents, messages }, null, 2)}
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
                                {m.text ? (
                                  <span className="truncate opacity-70">{m.text.slice(0, 120)}</span>
                                ) : null}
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
                              "rounded-xl border px-3.5 py-2.5",
                              isUser
                                ? "ml-6 border-emerald-500/30 bg-emerald-500/8"
                                : "border-border/60 bg-card/60",
                            )}
                          >
                            <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                              <div className="flex items-center gap-1.5 font-medium">
                                <span className={isUser ? "text-emerald-600 dark:text-emerald-400" : "text-foreground"}>
                                  {isUser ? m.authorName || "You" : m.model ? `Capy · ${m.model}` : "Capy"}
                                </span>
                                {m.queued ? (
                                  <span className="rounded bg-amber-500/20 px-1.5 py-0.2 text-[9.5px] text-amber-500">
                                    Queued
                                  </span>
                                ) : null}
                              </div>
                              <div className="flex items-center gap-1.5">
                                {m.queued ? (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void sendQueuedCapyMessageNow(config.apiKey, activeThread.id, m.id).then(
                                          () => refreshSelectedThread(activeThread.id, true),
                                        )
                                      }
                                      className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-500 hover:bg-emerald-500/25"
                                    >
                                      Send now
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void cancelQueuedCapyMessage(config.apiKey, activeThread.id, m.id).then(
                                          () => refreshSelectedThread(activeThread.id, true),
                                        )
                                      }
                                      className="rounded bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-500 hover:bg-rose-500/25"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                ) : null}
                                {m.createdAt ? (
                                  <span className="font-mono text-[10px]">
                                    {formatCapyRelativeTime(m.createdAt)}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                            {m.text ? (
                              <div className="text-xs leading-relaxed">
                                <ChatMarkdown text={m.text} cwd={undefined} />
                              </div>
                            ) : null}
                            {m.files && m.files.length > 0 ? (
                              <div className="mt-2 flex flex-wrap gap-1">
                                {m.files.map((f, idx) => (
                                  <span
                                    key={f.id || idx}
                                    className="inline-flex items-center gap-1 rounded bg-muted px-2 py-0.5 text-[10.5px]"
                                  >
                                    <PaperclipIcon className="size-2.5" />
                                    {f.name || f.id}
                                  </span>
                                ))}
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
                          <div className="mb-1 flex items-center gap-1.5 text-[10.5px] font-medium text-emerald-500">
                            <Loader2Icon className="size-3 animate-spin" />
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

                {/* Composer */}
                <div className="shrink-0 border-t border-border/60 bg-sidebar/40 p-3">
                  <div className="mx-auto max-w-4xl space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <div className="flex items-center gap-1">
                        <span className="text-muted-foreground">Delivery:</span>
                        {(["steer", "interrupt", "queue"] as const).map((mode) => (
                          <button
                            key={mode}
                            type="button"
                            onClick={() => setComposerDelivery(mode)}
                            className={cn(
                              "rounded-md px-2 py-0.5 font-medium capitalize",
                              composerDelivery === mode
                                ? "bg-emerald-500/20 text-emerald-600 dark:text-emerald-400"
                                : "bg-muted/60 text-muted-foreground hover:bg-accent",
                            )}
                          >
                            {mode}
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-2">
                        <select
                          value={composerModelId}
                          onChange={(e) => setComposerModelId(e.target.value)}
                          className="max-w-[200px] rounded-md border border-border/70 bg-background px-2 py-0.5 text-[11px]"
                        >
                          <option value="">Thread default model</option>
                          {models.map((m) => {
                            const id = m.modelId || m.id || "";
                            return id ? (
                              <option key={id} value={id}>
                                {m.displayName || m.name || id}
                              </option>
                            ) : null;
                          })}
                        </select>
                        <input
                          ref={fileInputRef}
                          type="file"
                          multiple
                          className="hidden"
                          onChange={(e) => void handleUploadFiles(e.target.files, "composer")}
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
                            key={f.id}
                            className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-500"
                          >
                            {f.name}
                            <button
                              type="button"
                              onClick={() => setComposerFiles((prev) => prev.filter((x) => x.id !== f.id))}
                            >
                              <XIcon className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                    ) : null}

                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        value={composerText}
                        onChange={(e) => setComposerText(e.target.value)}
                        onKeyDown={(e) => {
                          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
                            e.preventDefault();
                            void handleSendMessage();
                          }
                        }}
                        placeholder={`Send a ${composerDelivery} message to this Capy thread… (Ctrl/⌘+Enter)`}
                        className="min-h-[44px] flex-1 resize-none rounded-xl border border-border/80 bg-background px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={sendingMsg || (!composerText.trim() && composerFiles.length === 0)}
                        onClick={() => void handleSendMessage()}
                        className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                      >
                        {sendingMsg ? <Loader2Icon className="size-3.5 animate-spin" /> : <SendIcon className="size-3.5" />}
                        Send
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 2: CAPTAINS & CREWS */}
      {activeTab === "captains" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex w-72 shrink-0 flex-col border-r border-border/60 bg-sidebar/30 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="text-xs font-semibold">Captains ({captains.length})</span>
              <button
                type="button"
                onClick={() => setNewCapOpen(true)}
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
              >
                <PlusIcon className="size-3" /> New
              </button>
            </div>
            <div className="flex-1 space-y-1 overflow-y-auto">
              {captains.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">No Captains yet.</div>
              ) : (
                captains.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedCaptainId(c.id)}
                    className={cn(
                      "w-full rounded-lg border px-2.5 py-2 text-left text-xs",
                      selectedCaptainId === c.id
                        ? "border-emerald-500/40 bg-emerald-500/10"
                        : "border-transparent hover:bg-accent/60",
                    )}
                  >
                    <div className="truncate font-medium">{c.title || c.name || c.id}</div>
                    <div className="mt-0.5 text-[10px] text-muted-foreground">
                      {c.status || "active"} · {formatCapyRelativeTime(c.lastActivityAt || c.updatedAt)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-5">
            {!selectedCaptainId ? (
              <div className="py-12 text-center text-xs text-muted-foreground">
                Select a Captain to inspect its crew and digest.
              </div>
            ) : loadingCaptainDetail ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" /> Loading captain crew &amp; digest…
              </div>
            ) : (
              <div className="mx-auto max-w-4xl space-y-5">
                <div className="rounded-xl border border-border/70 bg-card/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold">Crew Threads ({captainCrew.length})</h3>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={crewAddThreadId}
                        onChange={(e) => setCrewAddThreadId(e.target.value)}
                        className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                      >
                        <option value="">Assign thread to crew…</option>
                        {threads.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title || t.id}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!crewAddThreadId}
                        onClick={() => {
                          if (!crewAddThreadId) return;
                          void addCapyCaptainCrew(config.apiKey, selectedCaptainId, crewAddThreadId).then(
                            () => {
                              setCrewAddThreadId("");
                              return listCapyCaptainCrew(config.apiKey, selectedCaptainId).then(
                                setCaptainCrew,
                              );
                            },
                          );
                        }}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                  {captainCrew.length === 0 ? (
                    <div className="text-xs text-muted-foreground">No threads assigned to this Captain.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {captainCrew.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedThreadId(t.id);
                              setActiveTab("threads");
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
                          >
                            <span className={cn("size-2 rounded-full", statusDotClass(t.status))} />
                            <span className="truncate font-medium">{t.title || t.id}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void removeCapyCaptainCrew(config.apiKey, selectedCaptainId, t.id).then(
                                () =>
                                  listCapyCaptainCrew(config.apiKey, selectedCaptainId).then(
                                    setCaptainCrew,
                                  ),
                              )
                            }
                            className="ml-2 text-[11px] text-rose-500 hover:underline"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-border/70 bg-card/60 p-4">
                  <h3 className="mb-2 text-sm font-semibold">Captain Digest</h3>
                  {captainDigest ? (
                    <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 font-mono text-[11px]">
                      {JSON.stringify(captainDigest, null, 2)}
                    </pre>
                  ) : (
                    <div className="text-xs text-muted-foreground">No digest available yet.</div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* TAB 3: DOCKS & PROJECTS */}
      {activeTab === "infra" ? (
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-5xl space-y-6">
            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <ServerIcon className="size-4 text-emerald-500" />
                Registered Docks &amp; Compute Pools ({docks.length} docks · {pools.length} pools)
              </h3>
              {docks.length === 0 && pools.length === 0 ? (
                <div className="rounded-xl border border-border/60 bg-card/40 p-4 text-xs text-muted-foreground">
                  No registered Docks found. Threads launch on Capy Cloud sandboxes (`small`–`bigguy`) by default.
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {docks.map((d) => (
                    <div
                      key={d.id}
                      className="flex flex-col justify-between rounded-xl border border-border/70 bg-card/60 p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold">{d.name || d.id}</span>
                          <span
                            className={cn(
                              "rounded-full px-2 py-0.5 text-[10px] font-medium",
                              d.online
                                ? "bg-emerald-500/15 text-emerald-500"
                                : "bg-muted text-muted-foreground",
                            )}
                          >
                            {d.paused ? "Paused" : d.online ? "Online" : "Offline"}
                          </span>
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-muted-foreground">{d.id}</div>
                        <div className="mt-2 flex flex-wrap gap-1 text-[10px] text-muted-foreground">
                          {d.verified ? <span className="rounded bg-sky-500/15 px-1.5 text-sky-500">verified</span> : null}
                          {d.docker ? <span className="rounded bg-muted px-1.5">docker {d.docker}</span> : null}
                          {typeof d.maxSandboxes === "number" ? (
                            <span className="rounded bg-muted px-1.5">max {d.maxSandboxes} sandboxes</span>
                          ) : null}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNtTarget(d.id);
                          setNewThreadOpen(true);
                        }}
                        className="mt-3 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 py-1.5 text-[11px] font-medium text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400"
                      >
                        <PlayIcon className="size-3" /> Launch Thread on Dock
                      </button>
                    </div>
                  ))}
                  {pools.map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-col justify-between rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold">Pool: {p.name || p.id}</span>
                          <LayersIcon className="size-3.5 text-violet-500" />
                        </div>
                        <div className="mt-1 font-mono text-[10px] text-muted-foreground">{p.id}</div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setNtTarget(p.id);
                          setNewThreadOpen(true);
                        }}
                        className="mt-3 inline-flex items-center justify-center gap-1 rounded-lg border border-violet-500/40 bg-violet-500/10 py-1.5 text-[11px] font-medium text-violet-500 hover:bg-violet-500/20"
                      >
                        <PlayIcon className="size-3" /> Launch on Pool
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <TerminalIcon className="size-4 text-emerald-500" />
                Projects &amp; Environment Variables ({projects.length})
              </h3>
              <div className="space-y-2">
                {projects.map((p) => {
                  const expanded = expandedProjectId === p.id;
                  return (
                    <div key={p.id} className="rounded-xl border border-border/70 bg-card/60 p-3.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => void handleOpenProjectEnvVars(p.id)}
                          className="flex items-center gap-2 text-left"
                        >
                          {expanded ? <ChevronDownIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
                          <div>
                            <div className="text-xs font-semibold">{p.name || p.repoName || p.id}</div>
                            <div className="font-mono text-[10.5px] text-muted-foreground">
                              {p.repositoryUrl || p.id} {p.defaultBranch ? `· ${p.defaultBranch}` : ""}
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setNtProjectId(p.id);
                            setNewThreadOpen(true);
                          }}
                          className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                        >
                          + Thread
                        </button>
                      </div>

                      {expanded ? (
                        <div className="mt-3 border-t border-border/50 pt-3">
                          <div className="mb-2 text-[11px] font-medium text-muted-foreground">
                            Environment Variables
                          </div>
                          {loadingEnvVars ? (
                            <div className="text-xs text-muted-foreground">Loading…</div>
                          ) : (
                            <div className="space-y-1.5">
                              {projectEnvVars.map((v, idx) => (
                                <div
                                  key={`${v.key}-${idx}`}
                                  className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1 font-mono text-[11px]"
                                >
                                  <span className="font-semibold">{v.key}</span>
                                  <span className="text-muted-foreground">
                                    {v.isSecret ? "••••••••" : v.value || "(set)"}
                                  </span>
                                </div>
                              ))}
                              <div className="mt-2 flex gap-1.5">
                                <input
                                  type="text"
                                  value={newEnvKey}
                                  onChange={(e) => setNewEnvKey(e.target.value)}
                                  placeholder="KEY_NAME"
                                  className="w-44 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
                                />
                                <input
                                  type="password"
                                  value={newEnvVal}
                                  onChange={(e) => setNewEnvVal(e.target.value)}
                                  placeholder="Value"
                                  className="flex-1 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
                                />
                                <button
                                  type="button"
                                  disabled={savingEnvVar || !newEnvKey.trim()}
                                  onClick={() => void handleSaveProjectEnvVar(p.id)}
                                  className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
                                >
                                  Set
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 4: ISSUES */}
      {activeTab === "issues" ? (
        <div className="flex min-h-0 flex-1 overflow-hidden">
          <div className="flex flex-1 flex-col overflow-hidden p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={issueSearch}
                  onChange={(e) => setIssueSearch(e.target.value)}
                  placeholder="Filter issues…"
                  className="w-56 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
                />
                <select
                  value={issueStateFilter}
                  onChange={(e) => setIssueStateFilter(e.target.value)}
                  className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="all">All states</option>
                  {issueStates.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setNewIssueOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
              >
                <PlusIcon className="size-3.5" /> New Issue
              </button>
            </div>

            {loadingIssues ? (
              <div className="py-10 text-center text-xs text-muted-foreground">Loading issues…</div>
            ) : (
              <div className="flex-1 space-y-1.5 overflow-y-auto">
                {issues
                  .filter((iss) => {
                    const stId = iss.stateId || iss.state?.id || "";
                    if (issueStateFilter !== "all" && stId !== issueStateFilter) return false;
                    if (issueSearch.trim()) {
                      const q = issueSearch.toLowerCase();
                      return (
                        iss.code.toLowerCase().includes(q) ||
                        iss.title.toLowerCase().includes(q)
                      );
                    }
                    return true;
                  })
                  .map((iss) => (
                    <div
                      key={iss.code}
                      onClick={() => void handleOpenIssue(iss.code)}
                      className={cn(
                        "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-colors",
                        selectedIssueCode === iss.code
                          ? "border-emerald-500/40 bg-emerald-500/10"
                          : "border-border/60 bg-card/50 hover:bg-accent/50",
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-[11px] text-emerald-500">{iss.code}</span>
                          <span className="truncate font-medium">{iss.title}</span>
                        </div>
                      </div>
                      <select
                        value={iss.stateId || iss.state?.id || ""}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                          const stateId = e.target.value;
                          void updateCapyIssue(config.apiKey, iss.code, { stateId }).then((u) => {
                            setIssues((prev) => prev.map((x) => (x.code === iss.code ? { ...x, ...u } : x)));
                          });
                        }}
                        className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px]"
                      >
                        {issueStates.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {selectedIssueCode ? (
            <div className="flex w-96 shrink-0 flex-col border-l border-border/60 bg-sidebar/30 p-4">
              {(() => {
                const iss = issues.find((x) => x.code === selectedIssueCode);
                if (!iss) return null;
                return (
                  <>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-emerald-500">{iss.code}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedIssueCode(null)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-accent"
                      >
                        <XIcon className="size-3.5" />
                      </button>
                    </div>
                    <h4 className="mb-2 text-sm font-semibold">{iss.title}</h4>
                    {iss.description ? (
                      <div className="mb-3 rounded-lg border border-border/60 bg-background/70 p-2.5 text-xs">
                        <ChatMarkdown text={iss.description} cwd={undefined} />
                      </div>
                    ) : null}
                    <div className="mb-2 text-[11px] font-semibold uppercase text-muted-foreground">
                      Comments ({issueComments.length})
                    </div>
                    <div className="flex-1 space-y-2 overflow-y-auto">
                      {issueComments.map((c) => (
                        <div key={c.id} className="rounded-lg border border-border/60 bg-background/70 p-2.5 text-xs">
                          <div className="mb-1 text-[10px] text-muted-foreground">
                            {c.authorName || "Comment"} · {formatCapyRelativeTime(c.createdAt)}
                          </div>
                          <div>{c.body || c.text}</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex gap-1.5">
                      <input
                        type="text"
                        value={commentDraft}
                        onChange={(e) => setCommentDraft(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && commentDraft.trim()) {
                            void commentOnCapyIssue(config.apiKey, iss.code, commentDraft.trim()).then(() => {
                              setCommentDraft("");
                              return listCapyIssueComments(config.apiKey, iss.code).then(setIssueComments);
                            });
                          }
                        }}
                        placeholder="Add comment…"
                        className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      />
                      <button
                        type="button"
                        disabled={!commentDraft.trim()}
                        onClick={() => {
                          if (!commentDraft.trim()) return;
                          void commentOnCapyIssue(config.apiKey, iss.code, commentDraft.trim()).then(() => {
                            setCommentDraft("");
                            return listCapyIssueComments(config.apiKey, iss.code).then(setIssueComments);
                          });
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                      >
                        Post
                      </button>
                    </div>
                  </>
                );
              })()}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* TAB 5: PR REVIEWS */}
      {activeTab === "reviews" ? (
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="rounded-xl border border-border/70 bg-card/60 p-4">
              <h3 className="mb-2 text-sm font-semibold">Start a Capy PR Review</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={prUrlDraft}
                  onChange={(e) => setPrUrlDraft(e.target.value)}
                  placeholder="https://github.com/owner/repo/pull/123"
                  className="flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={startingReview || !prUrlDraft.trim()}
                  onClick={() => {
                    setStartingReview(true);
                    void startCapyReview(config.apiKey, { pullRequestUrl: prUrlDraft.trim() })
                      .then((res) => {
                        setLastReviewResult(res);
                        setPrUrlDraft("");
                      })
                      .catch((err) => setBannerError(err instanceof Error ? err.message : String(err)))
                      .finally(() => setStartingReview(false));
                  }}
                  className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
                >
                  {startingReview ? "Starting…" : "Start Review"}
                </button>
              </div>
              {lastReviewResult ? (
                <pre className="mt-3 max-h-48 overflow-auto rounded-lg bg-muted/40 p-2.5 font-mono text-[11px]">
                  {JSON.stringify(lastReviewResult, null, 2)}
                </pre>
              ) : null}
            </div>

            <div className="rounded-xl border border-border/70 bg-card/60 p-4">
              <h3 className="mb-2 text-sm font-semibold">Review Rules ({reviewRules.length})</h3>
              {loadingReviews ? (
                <div className="text-xs text-muted-foreground">Loading…</div>
              ) : reviewRules.length === 0 ? (
                <div className="text-xs text-muted-foreground">No custom review rules configured.</div>
              ) : (
                <div className="space-y-2">
                  {reviewRules.map((r) => (
                    <div key={r.id} className="rounded-lg border border-border/60 bg-background/60 p-3 text-xs">
                      <div className="font-semibold">{r.name || r.title || r.id}</div>
                      {r.description || r.instructions ? (
                        <div className="mt-1 text-muted-foreground">{r.description || r.instructions}</div>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {reviewSettings ? (
              <div className="rounded-xl border border-border/70 bg-card/60 p-4">
                <h3 className="mb-2 text-sm font-semibold">Review Settings</h3>
                <pre className="max-h-64 overflow-auto rounded-lg bg-muted/40 p-2.5 font-mono text-[11px]">
                  {JSON.stringify(reviewSettings, null, 2)}
                </pre>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* TAB 6: AUTOMATIONS & USAGE */}
      {activeTab === "automations" ? (
        <div className="flex-1 overflow-y-auto p-5">
          <div className="mx-auto max-w-4xl space-y-5">
            <div className="rounded-xl border border-border/70 bg-card/60 p-4">
              <h3 className="mb-3 text-sm font-semibold">Automations ({automations.length})</h3>
              {loadingAuto ? (
                <div className="text-xs text-muted-foreground">Loading…</div>
              ) : automations.length === 0 ? (
                <div className="text-xs text-muted-foreground">No automations configured.</div>
              ) : (
                <div className="space-y-2">
                  {automations.map((a) => {
                    const expanded = expandedAutoId === a.id;
                    return (
                      <div key={a.id} className="rounded-lg border border-border/60 bg-background/60 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <button
                            type="button"
                            onClick={() => void handleOpenAutoRuns(a.id)}
                            className="flex items-center gap-2 font-semibold"
                          >
                            {expanded ? <ChevronDownIcon className="size-3.5" /> : <ChevronRightIcon className="size-3.5" />}
                            <span>{a.name || a.title || a.id}</span>
                            {a.schedule ? (
                              <span className="rounded bg-muted px-1.5 font-mono text-[10px] font-normal text-muted-foreground">
                                {a.schedule}
                              </span>
                            ) : null}
                          </button>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                void toggleCapyAutomation(config.apiKey, a.id, !a.enabled).then(() =>
                                  listCapyAutomations(config.apiKey).then(setAutomations),
                                )
                              }
                              className={cn(
                                "rounded-md px-2 py-0.5 text-[11px] font-medium",
                                a.enabled
                                  ? "bg-emerald-500/15 text-emerald-500"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              {a.enabled ? "Enabled" : "Disabled"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void triggerCapyAutomation(config.apiKey, a.id).then(() => {
                                  if (expandedAutoId === a.id) {
                                    return listCapyAutomationRuns(config.apiKey, a.id).then(setAutoRuns);
                                  }
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                            >
                              <PlayIcon className="size-2.5" /> Trigger
                            </button>
                          </div>
                        </div>
                        {expanded ? (
                          <div className="mt-2.5 space-y-1 border-t border-border/50 pt-2">
                            {loadingRuns ? (
                              <div className="text-xs text-muted-foreground">Loading runs…</div>
                            ) : autoRuns.length === 0 ? (
                              <div className="text-xs text-muted-foreground">No runs recorded.</div>
                            ) : (
                              autoRuns.map((run) => (
                                <div
                                  key={run.id}
                                  className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5 text-[11px]"
                                >
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono">{run.id.slice(0, 12)}</span>
                                    <span className="capitalize text-muted-foreground">{run.status}</span>
                                    {run.threadId ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setSelectedThreadId(run.threadId ?? null);
                                          setActiveTab("threads");
                                        }}
                                        className="text-emerald-500 hover:underline"
                                      >
                                        Open Thread ↗
                                      </button>
                                    ) : null}
                                  </div>
                                  {run.status === "running" || run.status === "pending" ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        void cancelCapyAutomationRun(config.apiKey, a.id, run.id).then(
                                          () =>
                                            listCapyAutomationRuns(config.apiKey, a.id).then(setAutoRuns),
                                        )
                                      }
                                      className="text-rose-500 hover:underline"
                                    >
                                      Cancel
                                    </button>
                                  ) : null}
                                </div>
                              ))
                            )}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-xl border border-border/70 bg-card/60 p-4">
              <h3 className="mb-2 text-sm font-semibold">Usage &amp; Balance</h3>
              <pre className="max-h-72 overflow-auto rounded-lg bg-muted/40 p-3 font-mono text-[11px]">
                {JSON.stringify({ balance, report: usageReport }, null, 2)}
              </pre>
            </div>
          </div>
        </div>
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
                          {c.title || c.name || c.id}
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
                          {m.displayName || m.name || id}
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
                    {REASONING_MODES.map((r) => (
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
                  One-off Environment Variables (optional, KEY=VALUE per line)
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

      {/* MODAL: NEW CAPTAIN */}
      {newCapOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <h3 className="mb-3 text-sm font-semibold">Create Capy Captain</h3>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={newCapTitle}
                onChange={(e) => setNewCapTitle(e.target.value)}
                placeholder="Captain title (optional)"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <select
                value={newCapProj}
                onChange={(e) => setNewCapProj(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.repoName || p.id}
                  </option>
                ))}
              </select>
              <textarea
                rows={3}
                value={newCapMsg}
                onChange={(e) => setNewCapMsg(e.target.value)}
                placeholder="Mission / instructions for this Captain…"
                className="w-full rounded-lg border border-border bg-background p-2.5"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewCapOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingCap || !newCapMsg.trim()}
                onClick={() => {
                  setCreatingCap(true);
                  void createCapyCaptain(config.apiKey, {
                    message: newCapMsg.trim(),
                    title: newCapTitle.trim() || undefined,
                    projectId: newCapProj || undefined,
                  })
                    .then((created) => {
                      setCaptains((prev) => [created, ...prev]);
                      setSelectedCaptainId(created.id);
                      setNewCapOpen(false);
                      setNewCapTitle("");
                      setNewCapMsg("");
                    })
                    .catch((err) => setBannerError(err instanceof Error ? err.message : String(err)))
                    .finally(() => setCreatingCap(false));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODAL: NEW ISSUE */}
      {newIssueOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <h3 className="mb-3 text-sm font-semibold">Create Capy Issue</h3>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={newIssueTitle}
                onChange={(e) => setNewIssueTitle(e.target.value)}
                placeholder="Issue title"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <select
                value={newIssueProj}
                onChange={(e) => setNewIssueProj(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              >
                <option value="">No project</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.repoName || p.id}
                  </option>
                ))}
              </select>
              <textarea
                rows={4}
                value={newIssueDesc}
                onChange={(e) => setNewIssueDesc(e.target.value)}
                placeholder="Description (Markdown supported)"
                className="w-full rounded-lg border border-border bg-background p-2.5"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewIssueOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creatingIssue || !newIssueTitle.trim()}
                onClick={() => {
                  setCreatingIssue(true);
                  void createCapyIssue(config.apiKey, {
                    title: newIssueTitle.trim(),
                    description: newIssueDesc.trim() || undefined,
                    projectId: newIssueProj || undefined,
                  })
                    .then((created) => {
                      setIssues((prev) => [created, ...prev]);
                      setNewIssueOpen(false);
                      setNewIssueTitle("");
                      setNewIssueDesc("");
                    })
                    .catch((err) => setBannerError(err instanceof Error ? err.message : String(err)))
                    .finally(() => setCreatingIssue(false));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Create Issue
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
                  <strong>capy-acp</strong> ({acpKeySynced ? "currently synced" : "not synced"})
                </span>
              </label>

              <label className="flex cursor-pointer items-center gap-2">
                <input
                  type="checkbox"
                  checked={draftLiveStream}
                  onChange={(e) => setDraftLiveStream(e.target.checked)}
                  className="accent-emerald-500"
                />
                <span>Enable live SSE streaming on open threads</span>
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
