import {
  ActivityIcon,
  AlertCircleIcon,
  BarChart3Icon,
  ClockIcon,
  ExternalLinkIcon,
  FolderGit2Icon,
  GitBranchIcon,
  KeyRoundIcon,
  Loader2Icon,
  PlayIcon,
  PlusIcon,
  RefreshCwIcon,
  SendIcon,
  ServerIcon,
  SparklesIcon,
  SquareIcon,
  TerminalIcon,
  Trash2Icon,
  UsersIcon,
  WebhookIcon,
  WrenchIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import ChatMarkdown from "../components/ChatMarkdown";
import { cn } from "../lib/utils";
import { type GhosttyColor, type GhosttyTheme } from "../terminal/ghostty/core";
import { GhosttyTerminalSurface } from "../terminal/ghostty/surface";
import {
  HopliteAcpSessionClient,
  HopliteApiError,
  createHopliteAutomation,
  createHopliteMcpServer,
  createHopliteOrgSkill,
  createHopliteProject,
  createHopliteSwarm,
  createHopliteWebhook,
  decodeTtydServerFrame,
  deleteHopliteAutomation,
  deleteHopliteMcpServer,
  deleteHopliteOrgSkill,
  deleteHopliteProjectEnvVar,
  deleteHopliteWebhook,
  encodeTtydBinaryInput,
  encodeTtydHandshake,
  encodeTtydInput,
  encodeTtydResize,
  fetchHopliteTerminalLastError,
  formatHopliteRelativeTime,
  formatMicrosUsd,
  getHopliteBillingPlan,
  getHopliteBillingSummary,
  getHopliteLinearStatus,
  getHopliteOrgUsage,
  getHopliteSwarm,
  getHopliteSwarmUsage,
  getHopliteSwarmsCapabilities,
  hopliteThreadWebUrl,
  listHopliteAutomationExecutions,
  listHopliteAutomations,
  listHopliteGithubRepositories,
  listHopliteMcpServers,
  listHopliteOrgSkills,
  listHoplitePrAutofixTriggers,
  listHopliteProjectEnvVars,
  listHopliteSwarmChildren,
  listHopliteSwarms,
  listHopliteWebhooks,
  promoteThreadsToHopliteSwarm,
  resolveHopliteTerminalWsUrl,
  restoreHopliteSwarmThreads,
  runHopliteAutomationNow,
  sendHopliteSwarmMessage,
  setHopliteProjectEnvVar,
  stopHopliteSwarm,
  updateHopliteAutomation,
  type HopliteAutomation,
  type HopliteCliAuthStatus,
  type HopliteModelInfo,
  type HopliteProject,
  type HopliteRequestAuth,
  type HopliteSandboxExecResult,
  type HopliteSwarm,
  type HopliteThread,
} from "./hopliteApi";

function hexToRgb(hex: string): GhosttyColor {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

const HOPLITE_TERMINAL_THEME: GhosttyTheme = {
  background: hexToRgb("#0d1014"),
  foreground: hexToRgb("#e2e8f0"),
  cursor: hexToRgb("#38bdf8"),
  selectionBackground: "rgba(56, 189, 248, 0.25)",
  palette: [
    "#1e293b",
    "#f87171",
    "#4ade80",
    "#facc15",
    "#60a5fa",
    "#c084fc",
    "#22d3ee",
    "#cbd5e1",
    "#64748b",
    "#fca5a5",
    "#86efac",
    "#fde047",
    "#93c5fd",
    "#d8b4fe",
    "#67e8f9",
    "#f8fafc",
  ].map(hexToRgb),
};

// ---------------------------------------------------------------------------
// 1. Interactive Hoplite Sandbox Terminal (Ghostty + ttyd) + One-Off Exec
// ---------------------------------------------------------------------------

export function HopliteSandboxTerminal({
  threadId,
  projectId,
  auth,
  cliAuth,
}: {
  threadId: string;
  projectId: string | null;
  auth: HopliteRequestAuth;
  cliAuth: HopliteCliAuthStatus | null;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<GhosttyTerminalSurface | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const sizeRef = useRef<{ cols: number; rows: number }>({ cols: 90, rows: 24 });

  const [connState, setConnState] = useState<"idle" | "connecting" | "connected" | "error">("idle");
  const [termTitle, setTermTitle] = useState<string>("Sandbox shell");
  const [termError, setTermError] = useState<string | null>(null);
  const [connectSeq, setConnectSeq] = useState(0);

  // One-off _hoplite/sandbox/exec state
  const [execCmd, setExecCmd] = useState("git status --short");
  const [execCwd, setExecCwd] = useState("");
  const [execRunning, setExecRunning] = useState(false);
  const [execResult, setExecResult] = useState<HopliteSandboxExecResult | null>(null);
  const [execError, setExecError] = useState<string | null>(null);

  const canUseCliTerminal = Boolean(cliAuth?.configured && cliAuth?.terminalEligible);

  const disconnectWs = useCallback(() => {
    const ws = wsRef.current;
    wsRef.current = null;
    if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
      ws.close();
    }
  }, []);

  useEffect(() => {
    if (connectSeq === 0) return;
    const el = hostRef.current;
    if (!el) return;

    let disposed = false;
    let created: GhosttyTerminalSurface | null = null;
    const outputDecoder = new TextDecoder("utf-8");

    setConnState("connecting");
    setTermError(null);

    const sendFrame = (bytes: Uint8Array<ArrayBuffer>) => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(bytes);
      }
    };

    void GhosttyTerminalSurface.create(el, {
      theme: HOPLITE_TERMINAL_THEME,
      font: { size: 12 },
      onData: (data) => sendFrame(encodeTtydInput(data)),
      onBinary: (data) => sendFrame(encodeTtydBinaryInput(data)),
      onReply: (data) => sendFrame(encodeTtydInput(data)),
      onResize: (cols, rows) => {
        sizeRef.current = { cols, rows };
        sendFrame(encodeTtydResize(cols, rows));
      },
      onSelectionChange: () => {},
      beforeKey: (event) => {
        if (event.key === "Escape") return false;
        return true;
      },
      onLinkActivate: (url) => {
        if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
      },
    })
      .then((term) => {
        if (disposed) {
          term.dispose();
          return;
        }
        created = term;
        surfaceRef.current = term;
        sizeRef.current = { cols: term.cols || 90, rows: term.rows || 24 };

        const wsUrl = resolveHopliteTerminalWsUrl(threadId);
        const ws = new WebSocket(wsUrl, ["tty"]);
        ws.binaryType = "arraybuffer";
        wsRef.current = ws;

        ws.addEventListener("open", () => {
          if (disposed) return;
          setConnState("connected");
          setTermError(null);
          ws.send(encodeTtydHandshake(sizeRef.current.cols, sizeRef.current.rows));
        });

        ws.addEventListener("message", (evt) => {
          if (disposed) return;
          const handleBytes = (raw: Uint8Array) => {
            const decoded = decodeTtydServerFrame(raw, outputDecoder);
            if (decoded.kind === "output" && decoded.text) {
              term.write(decoded.text);
            } else if (decoded.kind === "title" && decoded.title) {
              setTermTitle(decoded.title);
            }
          };
          if (evt.data instanceof ArrayBuffer) {
            handleBytes(new Uint8Array(evt.data));
          } else if (evt.data instanceof Blob) {
            void evt.data.arrayBuffer().then((ab) => {
              if (!disposed) handleBytes(new Uint8Array(ab));
            });
          } else if (typeof evt.data === "string") {
            handleBytes(new TextEncoder().encode(evt.data));
          }
        });

        ws.addEventListener("close", () => {
          if (disposed) return;
          setConnState((prev) => (prev === "connected" ? "idle" : "error"));
          void fetchHopliteTerminalLastError(threadId).then((errInfo) => {
            if (!disposed && errInfo) {
              setTermError(`${errInfo.reason} (HTTP ${errInfo.status}): ${errInfo.error}`);
              setConnState("error");
            }
          });
        });

        ws.addEventListener("error", () => {
          if (disposed) return;
          setConnState("error");
        });
      })
      .catch((err) => {
        if (!disposed) {
          setConnState("error");
          setTermError(err instanceof Error ? err.message : "Unable to initialize Ghostty renderer");
        }
      });

    return () => {
      disposed = true;
      disconnectWs();
      created?.dispose();
      surfaceRef.current = null;
    };
  }, [connectSeq, threadId, disconnectWs]);

  const handleSandboxExec = async () => {
    if (!execCmd.trim() || !projectId) return;
    setExecRunning(true);
    setExecError(null);
    const client = new HopliteAcpSessionClient({ ...auth, preferCliKey: true }, projectId);
    try {
      const res = await client.sandboxExec(threadId, execCmd.trim(), execCwd.trim() || undefined);
      setExecResult(res);
    } catch (err) {
      setExecError(err instanceof Error ? err.message : String(err));
    } finally {
      setExecRunning(false);
      void client.close();
    }
  };

  return (
    <div className="flex h-full flex-col gap-3 p-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-medium text-foreground">
          <TerminalIcon className="size-3.5 text-sky-400" />
          <span>{termTitle}</span>
          <span
            className={cn(
              "rounded-full border px-1.5 py-0.5 text-[10px]",
              connState === "connected"
                ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-400"
                : connState === "connecting"
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
                  : connState === "error"
                    ? "border-rose-500/40 bg-rose-500/15 text-rose-400"
                    : "border-border bg-muted/40 text-muted-foreground",
            )}
          >
            {connState}
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          {connState === "connected" ? (
            <button
              type="button"
              onClick={() => {
                disconnectWs();
                setConnState("idle");
              }}
              className="rounded border border-border px-2 py-1 text-[11px] hover:bg-accent"
            >
              Disconnect
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setConnectSeq((n) => n + 1)}
              disabled={!canUseCliTerminal}
              className="inline-flex items-center gap-1 rounded bg-sky-600 px-2 py-1 text-[11px] font-medium text-white hover:bg-sky-500 disabled:opacity-40"
            >
              <PlayIcon className="size-3" />
              Connect shell
            </button>
          )}
          <a
            href={hopliteThreadWebUrl(threadId, "terminal")}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 text-[11px] text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            Web <ExternalLinkIcon className="size-3" />
          </a>
        </div>
      </div>

      {!canUseCliTerminal && (
        <div className="rounded-lg border border-amber-500/35 bg-amber-500/10 p-2.5 text-[11px] text-amber-800 dark:text-amber-200">
          Interactive sandbox terminal &amp; <code>sandbox/exec</code> require a member CLI key
          minted via <code>hoplite login</code> on this machine. Run <code>hoplite login</code> in a
          terminal, then reload.
        </div>
      )}

      {termError && (
        <div className="flex items-start gap-2 rounded-lg border border-rose-500/35 bg-rose-500/10 p-2 text-[11px] text-rose-700 dark:text-rose-300">
          <AlertCircleIcon className="mt-0.5 size-3.5 shrink-0" />
          <span className="break-words">{termError}</span>
        </div>
      )}

      <div className="relative min-h-[240px] flex-1 overflow-hidden rounded-lg border border-border/70 bg-[#0d1014]">
        {connectSeq === 0 && (
          <div className="flex h-full items-center justify-center p-4 text-center text-muted-foreground">
            Click <strong className="mx-1 text-foreground">Connect shell</strong> to open an
            interactive Ghostty terminal inside this thread&apos;s cloud sandbox.
          </div>
        )}
        <div ref={hostRef} className={cn("h-full w-full", connectSeq === 0 && "hidden")} />
      </div>

      {/* One-off _hoplite/sandbox/exec */}
      <div className="space-y-2 rounded-lg border border-border/70 bg-muted/20 p-2.5">
        <div className="flex items-center justify-between text-[11px] font-medium text-foreground">
          <span>One-off Sandbox Exec</span>
          <span className="font-mono text-[10px] text-muted-foreground">_hoplite/sandbox/exec</span>
        </div>
        <div className="flex gap-1.5">
          <input
            type="text"
            value={execCmd}
            onChange={(e) => setExecCmd(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !execRunning) void handleSandboxExec();
            }}
            placeholder="Command (e.g. git status --short)"
            className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono text-[11px] outline-none focus:border-sky-500"
          />
          <input
            type="text"
            value={execCwd}
            onChange={(e) => setExecCwd(e.target.value)}
            placeholder="cwd (optional)"
            className="w-28 rounded border border-border bg-background px-2 py-1 font-mono text-[11px] outline-none focus:border-sky-500"
          />
          <button
            type="button"
            disabled={execRunning || !canUseCliTerminal || !projectId}
            onClick={() => void handleSandboxExec()}
            className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
          >
            {execRunning ? <Loader2Icon className="size-3 animate-spin" /> : <PlayIcon className="size-3" />}
            Run
          </button>
        </div>
        {execError && <div className="text-[11px] text-rose-400">{execError}</div>}
        {execResult && (
          <div className="space-y-1 rounded border border-border/60 bg-background/80 p-2 font-mono text-[11px]">
            <div className="flex items-center justify-between text-[10px] text-muted-foreground">
              <span>
                exit{" "}
                <strong className={execResult.exitCode === 0 ? "text-emerald-400" : "text-rose-400"}>
                  {execResult.exitCode}
                </strong>
              </span>
              {execResult.durationMs !== undefined && <span>{execResult.durationMs}ms</span>}
            </div>
            {execResult.stdout && (
              <pre className="max-h-36 overflow-auto whitespace-pre-wrap text-foreground">
                {execResult.stdout}
              </pre>
            )}
            {execResult.stderr && (
              <pre className="max-h-28 overflow-auto whitespace-pre-wrap text-rose-300">
                {execResult.stderr}
              </pre>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Swarms Tab
// ---------------------------------------------------------------------------

export function HopliteSwarmsTab({
  auth,
  projects,
  models,
  threads,
  onOpenThread,
}: {
  auth: HopliteRequestAuth;
  projects: HopliteProject[];
  models: HopliteModelInfo[];
  threads: HopliteThread[];
  onOpenThread: (threadId: string) => void;
}) {
  const [swarms, setSwarms] = useState<HopliteSwarm[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<Record<string, unknown> | null>(null);
  const [children, setChildren] = useState<HopliteThread[]>([]);
  const [usage, setUsage] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("🐝");
  const [purpose, setPurpose] = useState("");
  const [model, setModel] = useState(models[0]?.id ?? "claude-opus-5-5");
  const [homeProjectId, setHomeProjectId] = useState(projects[0]?.id ?? "");
  const [shared, setShared] = useState(true);
  const [msgText, setMsgText] = useState("");
  const [sending, setSending] = useState(false);

  const [promoteIds, setPromoteIds] = useState<string[]>([]);
  const [showPromote, setShowPromote] = useState(false);

  const loadSwarms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await getHopliteSwarmsCapabilities(auth).catch(() => null);
      const list = await listHopliteSwarms(auth);
      setSwarms(list);
      if (!selectedId && list[0]?.id) setSelectedId(list[0].id);
    } catch (err) {
      if (err instanceof HopliteApiError && (err.status === 403 || err.code === "user_identity_required")) {
        setError(
          "Swarms require a Personal key or member CLI key (hoplite login). Service account keys are blocked by Hoplite (403 user_identity_required).",
        );
      } else {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      setLoading(false);
    }
  }, [auth, selectedId]);

  useEffect(() => {
    void loadSwarms();
  }, [loadSwarms]);

  const loadSelected = useCallback(
    async (id: string) => {
      try {
        const [d, ch, u] = await Promise.all([
          getHopliteSwarm(auth, id),
          listHopliteSwarmChildren(auth, id).catch(() => []),
          getHopliteSwarmUsage(auth, id).catch(() => null),
        ]);
        setDetail(d);
        setChildren(ch);
        setUsage(u);
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    },
    [auth],
  );

  useEffect(() => {
    if (selectedId) void loadSelected(selectedId);
  }, [selectedId, loadSelected]);

  const handleCreate = async () => {
    if (!name.trim()) return;
    setSending(true);
    try {
      const created = await createHopliteSwarm(auth, {
        name: name.trim(),
        emoji: emoji.trim() || "🐝",
        model: model || models[0]?.id || "claude-opus-5-5",
        shared,
        purpose: purpose.trim() || undefined,
        homeProjectId: homeProjectId || undefined,
      });
      const newId =
        typeof (created.swarm as Record<string, unknown> | undefined)?.id === "string"
          ? ((created.swarm as Record<string, unknown>).id as string)
          : typeof created.id === "string"
            ? created.id
            : null;
      setShowCreate(false);
      setName("");
      setPurpose("");
      await loadSwarms();
      if (newId) setSelectedId(newId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handlePromote = async () => {
    if (promoteIds.length === 0) return;
    setSending(true);
    try {
      await promoteThreadsToHopliteSwarm(auth, {
        emoji: emoji.trim() || "🐝",
        model: model || models[0]?.id || "claude-opus-5-5",
        threadIds: promoteIds,
      });
      setShowPromote(false);
      setPromoteIds([]);
      await loadSwarms();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const handleSendSwarmMsg = async () => {
    if (!selectedId || !msgText.trim()) return;
    setSending(true);
    try {
      await sendHopliteSwarmMessage(auth, selectedId, { content: msgText.trim() });
      setMsgText("");
      await loadSelected(selectedId);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  };

  const messages = Array.isArray(detail?.messages)
    ? (detail.messages as Array<Record<string, unknown>>)
    : [];
  const swarmMeta =
    detail?.swarm && typeof detail.swarm === "object"
      ? (detail.swarm as Record<string, unknown>)
      : detail;
  const planItems =
    detail?.plan &&
    typeof detail.plan === "object" &&
    Array.isArray((detail.plan as Record<string, unknown>).items)
      ? ((detail.plan as Record<string, unknown>).items as Array<Record<string, unknown>>)
      : [];
  const totalCostMicros =
    typeof (usage?.total as Record<string, unknown> | undefined)?.costMicros === "number"
      ? ((usage?.total as Record<string, unknown>).costMicros as number)
      : typeof usage?.costMicros === "number"
        ? (usage.costMicros as number)
        : undefined;
  const renderSwarmEmoji = (raw: unknown) => {
    const s = typeof raw === "string" ? raw.trim() : "";
    if (!s || s.includes(":")) return "🐝";
    return s;
  };

  return (
    <div className="flex h-full min-h-0 flex-1 overflow-hidden">
      <div className="flex w-72 shrink-0 flex-col border-r border-border/70 bg-muted/10">
        <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold">
            <UsersIcon className="size-3.5 text-amber-400" />
            <span>Hoplite Swarms ({swarms.length})</span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowPromote((v) => !v)}
              title="Promote threads to swarm"
              className="rounded border border-border px-1.5 py-0.5 text-[10px] hover:bg-accent"
            >
              Promote
            </button>
            <button
              type="button"
              onClick={() => setShowCreate((v) => !v)}
              className="inline-flex items-center gap-0.5 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground"
            >
              <PlusIcon className="size-3" /> New
            </button>
          </div>
        </div>

        {showCreate && (
          <div className="space-y-1.5 border-b border-border/70 bg-background/70 p-2.5 text-xs">
            <div className="flex gap-1.5">
              <input
                value={emoji}
                onChange={(e) => setEmoji(e.target.value)}
                className="w-10 rounded border border-border bg-background px-1.5 py-1 text-center"
              />
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Swarm name"
                className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 text-xs"
              />
            </div>
            <textarea
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Purpose / coordinator goal"
              rows={2}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            />
            <select
              value={model}
              onChange={(e) => setModel(e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              {(models.length > 0 ? models : [{ id: "claude-opus-5-5" }]).map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name ?? m.id}
                </option>
              ))}
            </select>
            <select
              value={homeProjectId}
              onChange={(e) => setHomeProjectId(e.target.value)}
              className="w-full rounded border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="">No home project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-1.5 text-[11px]">
              <input type="checkbox" checked={shared} onChange={(e) => setShared(e.target.checked)} />
              Shared with workspace
            </label>
            <button
              type="button"
              disabled={sending || !name.trim()}
              onClick={() => void handleCreate()}
              className="w-full rounded bg-primary py-1 text-xs font-medium text-primary-foreground disabled:opacity-40"
            >
              Create Swarm
            </button>
          </div>
        )}

        {showPromote && (
          <div className="space-y-1.5 border-b border-border/70 bg-background/70 p-2.5 text-xs">
            <div className="font-medium">Select threads to promote</div>
            <div className="max-h-32 space-y-1 overflow-auto">
              {threads.slice(0, 25).map((t) => (
                <label key={t.id} className="flex items-center gap-1.5 text-[11px]">
                  <input
                    type="checkbox"
                    checked={promoteIds.includes(t.id)}
                    onChange={(e) =>
                      setPromoteIds((prev) =>
                        e.target.checked ? [...prev, t.id] : prev.filter((x) => x !== t.id),
                      )
                    }
                  />
                  <span className="truncate">{t.title || t.id}</span>
                </label>
              ))}
            </div>
            <button
              type="button"
              disabled={sending || promoteIds.length === 0}
              onClick={() => void handlePromote()}
              className="w-full rounded bg-amber-600 py-1 text-xs font-medium text-white disabled:opacity-40"
            >
              Promote {promoteIds.length} thread(s)
            </button>
          </div>
        )}

        <div className="flex-1 overflow-auto p-1.5">
          {loading && swarms.length === 0 && (
            <div className="flex items-center justify-center p-6 text-muted-foreground">
              <Loader2Icon className="size-4 animate-spin" />
            </div>
          )}
          {swarms.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSelectedId(s.id)}
              className={cn(
                "mb-1 flex w-full flex-col gap-0.5 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                selectedId === s.id
                  ? "border-primary/50 bg-accent"
                  : "border-transparent hover:bg-accent/50",
              )}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="truncate font-medium">
                  {renderSwarmEmoji(s.emoji)} {s.name || s.id}
                </span>
                <span className="text-[10px] text-muted-foreground">
                  {formatHopliteRelativeTime(s.updatedAt)}
                </span>
              </div>
              {s.purpose && (
                <span className="line-clamp-1 text-[11px] text-muted-foreground">{s.purpose}</span>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-w-0 flex-1 flex-col">
        {error && (
          <div className="m-3 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-800 dark:text-amber-200">
            {error}
          </div>
        )}
        {!selectedId ? (
          <div className="flex flex-1 items-center justify-center text-xs text-muted-foreground">
            Select or create a Hoplite Swarm.
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between border-b border-border/70 px-4 py-2 text-xs">
              <div className="min-w-0">
                <div className="truncate font-semibold">
                  {renderSwarmEmoji(swarmMeta?.emoji)} {String(swarmMeta?.name ?? selectedId)}
                </div>
                {typeof swarmMeta?.purpose === "string" && swarmMeta.purpose && (
                  <div className="truncate text-[10.5px] text-muted-foreground">
                    {swarmMeta.purpose}
                  </div>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {totalCostMicros !== undefined && (
                  <span className="rounded border border-border px-2 py-0.5 font-mono text-[11px] text-muted-foreground">
                    {formatMicrosUsd(totalCostMicros)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={() =>
                    void stopHopliteSwarm(auth, selectedId)
                      .then(() => loadSelected(selectedId))
                      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
                  }
                  className="inline-flex items-center gap-1 rounded border border-rose-500/40 px-2 py-0.5 text-[11px] text-rose-700 dark:text-rose-400 hover:bg-rose-500/10"
                >
                  <SquareIcon className="size-3" /> Stop
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void restoreHopliteSwarmThreads(auth, selectedId)
                      .then(() => loadSwarms())
                      .catch((err) => setError(err instanceof Error ? err.message : String(err)))
                  }
                  className="rounded border border-border px-2 py-0.5 text-[11px] hover:bg-accent"
                >
                  Restore threads
                </button>
              </div>
            </div>

            <div className="flex min-h-0 flex-1 overflow-hidden">
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex-1 space-y-2 overflow-auto p-4 text-xs">
                  {messages.length === 0 ? (
                    <div className="text-muted-foreground">No coordinator messages yet.</div>
                  ) : (
                    messages.map((m, i) => (
                      <div
                        key={String(m.id ?? i)}
                        className="rounded-lg border border-border/70 bg-muted/20 p-2.5"
                      >
                        <div className="mb-1 text-[10px] font-semibold uppercase text-muted-foreground">
                          {String(m.role ?? "message")}
                        </div>
                        <ChatMarkdown
                          text={String(m.content ?? m.text ?? "")}
                          cwd={undefined}
                          isStreaming={false}
                        />
                      </div>
                    ))
                  )}
                </div>
                <div className="flex gap-2 border-t border-border/70 p-2.5">
                  <input
                    value={msgText}
                    onChange={(e) => setMsgText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) void handleSendSwarmMsg();
                    }}
                    placeholder="Message swarm coordinator…"
                    className="min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-1.5 text-xs outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    disabled={sending || !msgText.trim()}
                    onClick={() => void handleSendSwarmMsg()}
                    className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground disabled:opacity-40"
                  >
                    <SendIcon className="size-3.5" /> Send
                  </button>
                </div>
              </div>

              <div className="w-72 shrink-0 space-y-3 overflow-auto border-l border-border/70 bg-muted/10 p-2.5 text-xs">
                {planItems.length > 0 && (
                  <div>
                    <div className="mb-1.5 font-semibold text-foreground">
                      Swarm Plan ({planItems.length})
                    </div>
                    <div className="space-y-1">
                      {planItems.map((it, idx) => (
                        <div
                          key={String(it.id ?? idx)}
                          className="rounded border border-border/60 bg-background/60 p-2"
                        >
                          <div className="font-medium">{String(it.title ?? "Task")}</div>
                          {typeof it.status === "string" && (
                            <div className="text-[10px] text-muted-foreground">{it.status}</div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                <div>
                  <div className="mb-1.5 font-semibold text-foreground">
                    Child Threads ({children.length})
                  </div>
                  <div className="space-y-1">
                    {children.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => onOpenThread(c.id)}
                        className="flex w-full flex-col rounded border border-border/60 bg-background/60 p-2 text-left hover:bg-accent"
                      >
                        <span className="truncate font-medium">{c.title || c.id}</span>
                        <span className="text-[10px] text-muted-foreground">{c.status ?? "idle"}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 3. Automations Tab
// ---------------------------------------------------------------------------

export function HopliteAutomationsTab({
  auth,
  projects,
  onOpenThread,
}: {
  auth: HopliteRequestAuth;
  projects: HopliteProject[];
  onOpenThread: (threadId: string) => void;
}) {
  const [projectId, setProjectId] = useState(projects[0]?.id ?? "");
  const [automations, setAutomations] = useState<HopliteAutomation[]>([]);
  const [selectedAutoId, setSelectedAutoId] = useState<string | null>(null);
  const [executions, setExecutions] = useState<Array<Record<string, unknown>>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [triggerKind, setTriggerKind] = useState<"schedule" | "webhook">("schedule");
  const [schedule, setSchedule] = useState("0 9 * * 1-5");
  const [prompt, setPrompt] = useState("");

  useEffect(() => {
    if (!projectId && projects[0]?.id) setProjectId(projects[0].id);
  }, [projectId, projects]);

  const load = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const list = await listHopliteAutomations(auth, projectId);
      setAutomations(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [auth, projectId]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!projectId || !selectedAutoId) return;
    void listHopliteAutomationExecutions(auth, projectId, selectedAutoId)
      .then(setExecutions)
      .catch(() => setExecutions([]));
  }, [auth, projectId, selectedAutoId]);

  const handleCreate = async () => {
    if (!projectId || !name.trim() || !prompt.trim()) return;
    try {
      await createHopliteAutomation(auth, projectId, {
        name: name.trim(),
        triggerKind,
        prompt: prompt.trim(),
        schedule: triggerKind === "schedule" ? schedule.trim() : undefined,
        enabled: true,
      });
      setShowNew(false);
      setName("");
      setPrompt("");
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden p-4 text-xs">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ClockIcon className="size-4 text-sky-400" />
          <span className="font-semibold">Automations</span>
          <select
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="rounded border border-border bg-background px-2 py-1 text-xs"
          >
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void load()}
            className="rounded border border-border p-1 hover:bg-accent"
          >
            <RefreshCwIcon className={cn("size-3.5", loading && "animate-spin")} />
          </button>
          <button
            type="button"
            onClick={() => setShowNew((v) => !v)}
            className="inline-flex items-center gap-1 rounded bg-primary px-2.5 py-1 font-medium text-primary-foreground"
          >
            <PlusIcon className="size-3.5" /> New Automation
          </button>
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded border border-rose-500/40 bg-rose-500/10 p-2 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {showNew && (
        <div className="mb-3 space-y-2 rounded-lg border border-border bg-muted/20 p-3">
          <div className="grid grid-cols-3 gap-2">
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Automation name"
              className="rounded border border-border bg-background px-2 py-1"
            />
            <select
              value={triggerKind}
              onChange={(e) => setTriggerKind(e.target.value as "schedule" | "webhook")}
              className="rounded border border-border bg-background px-2 py-1"
            >
              <option value="schedule">Schedule (cron)</option>
              <option value="webhook">Webhook</option>
            </select>
            <input
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
              placeholder="Cron (e.g. 0 9 * * 1-5)"
              disabled={triggerKind !== "schedule"}
              className="rounded border border-border bg-background px-2 py-1 font-mono disabled:opacity-40"
            />
          </div>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={3}
            placeholder="Instructions for each scheduled/triggered run…"
            className="w-full rounded border border-border bg-background px-2 py-1.5"
          />
          <button
            type="button"
            onClick={() => void handleCreate()}
            className="rounded bg-primary px-3 py-1 font-medium text-primary-foreground"
          >
            Save Automation
          </button>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 overflow-hidden md:grid-cols-2">
        <div className="space-y-2 overflow-auto pr-1">
          {automations.map((a) => (
            <div
              key={a.id}
              onClick={() => setSelectedAutoId(a.id)}
              className={cn(
                "cursor-pointer rounded-lg border p-3 transition-colors",
                selectedAutoId === a.id
                  ? "border-primary/50 bg-accent/50"
                  : "border-border/70 bg-muted/15 hover:bg-accent/30",
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{a.name}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void runHopliteAutomationNow(auth, projectId, a.id).then(() => load());
                    }}
                    className="inline-flex items-center gap-1 rounded border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-400"
                  >
                    <PlayIcon className="size-3" /> Run
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void updateHopliteAutomation(auth, projectId, a.id, {
                        enabled: !a.enabled,
                      }).then(() => load());
                    }}
                    className="rounded border border-border px-2 py-0.5 text-[11px]"
                  >
                    {a.enabled ? "Pause" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void deleteHopliteAutomation(auth, projectId, a.id).then(() => load());
                    }}
                    className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                </div>
              </div>
              <div className="mt-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                <span>{a.triggerKind ?? "trigger"}</span>
                {a.schedule && (
                  <code className="font-mono">
                    {typeof a.schedule === "string"
                      ? a.schedule
                      : a.schedule.expression ?? a.schedule.mode ?? "scheduled"}
                  </code>
                )}
                <span>{a.enabled ? "Active" : "Paused"}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="overflow-auto rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="mb-2 font-semibold">Recent Executions</div>
          {!selectedAutoId ? (
            <div className="text-muted-foreground">Select an automation to inspect runs.</div>
          ) : executions.length === 0 ? (
            <div className="text-muted-foreground">No executions recorded yet.</div>
          ) : (
            <div className="space-y-1.5">
              {executions.map((ex, idx) => (
                <div
                  key={String(ex.id ?? idx)}
                  className="flex items-center justify-between rounded border border-border/60 bg-background/70 px-2.5 py-1.5"
                >
                  <div>
                    <div className="font-medium">{String(ex.status ?? "unknown")}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {formatHopliteRelativeTime(String(ex.createdAt ?? ""))}
                    </div>
                  </div>
                  {typeof ex.threadId === "string" && (
                    <button
                      type="button"
                      onClick={() => onOpenThread(ex.threadId as string)}
                      className="rounded border border-border px-2 py-0.5 text-[11px] hover:bg-accent"
                    >
                      Open thread
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Projects & Workspace Config Tab
// ---------------------------------------------------------------------------

export function HopliteProjectsConfigTab({
  auth,
  projects,
  onProjectsChanged,
}: {
  auth: HopliteRequestAuth;
  projects: HopliteProject[];
  onProjectsChanged: () => void;
}) {
  const [selectedProjectId, setSelectedProjectId] = useState(projects[0]?.id ?? "");
  const [envVars, setEnvVars] = useState<Array<Record<string, unknown>>>([]);
  const [mcpServers, setMcpServers] = useState<Array<Record<string, unknown>>>([]);
  const [orgSkills, setOrgSkills] = useState<Array<Record<string, unknown>>>([]);
  const [webhooks, setWebhooks] = useState<Array<Record<string, unknown>>>([]);
  const [repos, setRepos] = useState<Array<Record<string, unknown>>>([]);
  const [linearStatus, setLinearStatus] = useState<Record<string, unknown> | null>(null);
  const [autofixTriggers, setAutofixTriggers] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [newProjName, setNewProjName] = useState("");
  const [envKey, setEnvKey] = useState("");
  const [envVal, setEnvVal] = useState("");
  const [mcpName, setMcpName] = useState("");
  const [mcpUrl, setMcpUrl] = useState("");
  const [skillName, setSkillName] = useState("");
  const [skillDesc, setSkillDesc] = useState("");
  const [skillContent, setSkillContent] = useState("");
  const [hookUrl, setHookUrl] = useState("");

  useEffect(() => {
    if (!selectedProjectId && projects[0]?.id) setSelectedProjectId(projects[0].id);
  }, [selectedProjectId, projects]);

  const loadConfig = useCallback(async () => {
    setError(null);
    try {
      const [mcps, skills, hooks, ghRepos, linear, triggers] = await Promise.all([
        listHopliteMcpServers(auth).catch(() => []),
        listHopliteOrgSkills(auth).catch(() => []),
        listHopliteWebhooks(auth).catch(() => []),
        listHopliteGithubRepositories(auth).catch(() => []),
        getHopliteLinearStatus(auth, selectedProjectId || undefined).catch(() => null),
        listHoplitePrAutofixTriggers(auth).catch(() => null),
      ]);
      setMcpServers(mcps);
      setOrgSkills(skills);
      setWebhooks(hooks);
      setRepos(ghRepos);
      setLinearStatus(linear);
      setAutofixTriggers(triggers);
      if (selectedProjectId) {
        const vars = await listHopliteProjectEnvVars(auth, selectedProjectId).catch(() => []);
        setEnvVars(vars);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [auth, selectedProjectId]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  return (
    <div className="grid h-full min-h-0 flex-1 grid-cols-1 gap-4 overflow-auto p-4 text-xs lg:grid-cols-2">
      {error && (
        <div className="col-span-full rounded border border-rose-500/40 bg-rose-500/10 p-2 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Projects & Env Vars */}
      <div className="space-y-3 rounded-lg border border-border/70 bg-muted/10 p-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 font-semibold">
            <FolderGit2Icon className="size-3.5 text-sky-400" />
            <span>Projects ({projects.length}) &amp; Encrypted Env Vars</span>
          </div>
          <div className="flex gap-1">
            <input
              value={newProjName}
              onChange={(e) => setNewProjName(e.target.value)}
              placeholder="New project name"
              className="w-36 rounded border border-border bg-background px-2 py-0.5 text-[11px]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newProjName.trim()) return;
                void createHopliteProject(auth, { name: newProjName.trim() })
                  .then(() => {
                    setNewProjName("");
                    onProjectsChanged();
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : String(err)));
              }}
              className="rounded bg-primary px-2 py-0.5 text-[11px] text-primary-foreground"
            >
              Add
            </button>
          </div>
        </div>

        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="w-full rounded border border-border bg-background px-2 py-1"
        >
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.id})
            </option>
          ))}
        </select>

        <div className="space-y-1.5">
          <div className="flex items-center gap-1 font-medium text-muted-foreground">
            <KeyRoundIcon className="size-3" /> Project Env Vars (write-only)
          </div>
          <div className="flex gap-1.5">
            <input
              value={envKey}
              onChange={(e) => setEnvKey(e.target.value)}
              placeholder="KEY_NAME"
              className="w-36 rounded border border-border bg-background px-2 py-1 font-mono"
            />
            <input
              type="password"
              value={envVal}
              onChange={(e) => setEnvVal(e.target.value)}
              placeholder="Secret value"
              className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono"
            />
            <button
              type="button"
              disabled={!selectedProjectId || !envKey.trim()}
              onClick={() => {
                void setHopliteProjectEnvVar(auth, selectedProjectId, envKey.trim(), envVal).then(
                  () => {
                    setEnvKey("");
                    setEnvVal("");
                    void loadConfig();
                  },
                );
              }}
              className="rounded bg-primary px-2.5 py-1 text-primary-foreground disabled:opacity-40"
            >
              Set
            </button>
          </div>
          <div className="max-h-36 space-y-1 overflow-auto">
            {envVars.map((v, i) => {
              const k = String(v.key ?? v.name ?? i);
              return (
                <div
                  key={k}
                  className="flex items-center justify-between rounded border border-border/60 bg-background/60 px-2 py-1 font-mono text-[11px]"
                >
                  <span>{k}</span>
                  <button
                    type="button"
                    onClick={() =>
                      void deleteHopliteProjectEnvVar(auth, selectedProjectId, k).then(() =>
                        loadConfig(),
                      )
                    }
                    className="text-rose-400 hover:underline"
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="space-y-1">
          <div className="flex items-center gap-1 font-medium text-muted-foreground">
            <GitBranchIcon className="size-3" /> Connected GitHub Repos ({repos.length})
          </div>
          <div className="max-h-28 space-y-1 overflow-auto">
            {repos.slice(0, 30).map((r, i) => (
              <div
                key={String(r.id ?? i)}
                className="truncate rounded border border-border/50 bg-background/50 px-2 py-1 font-mono text-[11px]"
              >
                {String(r.fullName ?? r.repoFullName ?? r.name ?? r.id)}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* MCP Servers & Org Skills */}
      <div className="space-y-3 rounded-lg border border-border/70 bg-muted/10 p-3">
        <div className="flex items-center gap-1.5 font-semibold">
          <ServerIcon className="size-3.5 text-violet-400" />
          <span>MCP Servers ({mcpServers.length})</span>
        </div>
        <div className="flex gap-1.5">
          <input
            value={mcpName}
            onChange={(e) => setMcpName(e.target.value)}
            placeholder="Server name"
            className="w-32 rounded border border-border bg-background px-2 py-1"
          />
          <input
            value={mcpUrl}
            onChange={(e) => setMcpUrl(e.target.value)}
            placeholder="https://mcp.example.com/mcp"
            className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono"
          />
          <button
            type="button"
            disabled={!mcpName.trim() || !mcpUrl.trim()}
            onClick={() =>
              void createHopliteMcpServer(auth, {
                name: mcpName.trim(),
                projectId: selectedProjectId || null,
                config: { transport: "http", url: mcpUrl.trim() },
              })
                .then(() => {
                  setMcpName("");
                  setMcpUrl("");
                  void loadConfig();
                })
                .catch((err) => setError(err instanceof Error ? err.message : String(err)))
            }
            className="rounded bg-primary px-2.5 py-1 text-primary-foreground disabled:opacity-40"
          >
            Add
          </button>
        </div>
        <div className="max-h-32 space-y-1 overflow-auto">
          {mcpServers.map((s, i) => {
            const cfg = (s.config && typeof s.config === "object"
              ? (s.config as Record<string, unknown>)
              : {}) as Record<string, unknown>;
            const endpointLabel = String(cfg.url ?? cfg.command ?? s.url ?? "");
            return (
              <div
                key={String(s.id ?? i)}
                className="flex items-center justify-between rounded border border-border/60 bg-background/60 px-2 py-1"
              >
                <span className="truncate font-mono text-[11px]">
                  {String(s.name ?? s.id)}
                  {endpointLabel ? ` · ${endpointLabel}` : ""}
                </span>
                {typeof s.id === "string" && (
                  <button
                    type="button"
                    onClick={() =>
                      void deleteHopliteMcpServer(auth, s.id as string)
                        .then(() => loadConfig())
                        .catch((err) => setError(err instanceof Error ? err.message : String(err)))
                    }
                    className="text-rose-700 dark:text-rose-400"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 pt-2 font-semibold">
          <SparklesIcon className="size-3.5 text-amber-600 dark:text-amber-400" />
          <span>Org Skills ({orgSkills.length})</span>
        </div>
        <div className="space-y-1.5">
          <div className="flex gap-1.5">
            <input
              value={skillName}
              onChange={(e) => setSkillName(e.target.value)}
              placeholder="skill-slug"
              className="w-32 rounded border border-border bg-background px-2 py-1 font-mono"
            />
            <input
              value={skillDesc}
              onChange={(e) => setSkillDesc(e.target.value)}
              placeholder="Short description"
              className="w-40 rounded border border-border bg-background px-2 py-1"
            />
            <input
              value={skillContent}
              onChange={(e) => setSkillContent(e.target.value)}
              placeholder="Skill markdown body"
              className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1"
            />
            <button
              type="button"
              disabled={!skillName.trim() || !skillContent.trim()}
              onClick={() => {
                const slug = skillName
                  .trim()
                  .toLowerCase()
                  .replace(/[^a-z0-9]+/g, "-")
                  .replace(/^-+|-+$/g, "");
                if (!slug) return;
                void createHopliteOrgSkill(auth, {
                  name: slug,
                  description: skillDesc.trim() || slug,
                  body: skillContent.trim(),
                  clientOperationId: `skill_${Date.now().toString(36)}`,
                })
                  .then(() => {
                    setSkillName("");
                    setSkillDesc("");
                    setSkillContent("");
                    void loadConfig();
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : String(err)));
              }}
              className="rounded bg-primary px-2.5 py-1 text-primary-foreground disabled:opacity-40"
            >
              Add
            </button>
          </div>
          <div className="max-h-28 space-y-1 overflow-auto">
            {orgSkills.map((sk, i) => (
              <div
                key={String(sk.id ?? i)}
                className="flex items-center justify-between rounded border border-border/60 bg-background/60 px-2 py-1"
              >
                <span className="truncate font-mono text-[11px]">{String(sk.name ?? sk.id)}</span>
                {typeof sk.id === "string" && (
                  <button
                    type="button"
                    onClick={() => void deleteHopliteOrgSkill(auth, sk.id as string).then(() => loadConfig())}
                    className="text-rose-400"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Webhooks + Linear & PR Review Settings */}
      <div className="col-span-full grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-2 rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="flex items-center gap-1.5 font-semibold">
            <WebhookIcon className="size-3.5 text-emerald-400" />
            <span>Webhooks ({webhooks.length})</span>
          </div>
          <div className="flex gap-1.5">
            <input
              value={hookUrl}
              onChange={(e) => setHookUrl(e.target.value)}
              placeholder="https://example.com/hoplite-webhook"
              className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono"
            />
            <button
              type="button"
              disabled={!hookUrl.trim()}
              onClick={() =>
                void createHopliteWebhook(auth, {
                  url: hookUrl.trim(),
                  projectId: selectedProjectId || null,
                  types: [],
                })
                  .then(() => {
                    setHookUrl("");
                    void loadConfig();
                  })
                  .catch((err) => setError(err instanceof Error ? err.message : String(err)))
              }
              className="rounded bg-primary px-2.5 py-1 text-primary-foreground disabled:opacity-40"
            >
              Add
            </button>
          </div>
          <div className="max-h-28 space-y-1 overflow-auto">
            {webhooks.map((w, i) => (
              <div
                key={String(w.id ?? i)}
                className="flex items-center justify-between rounded border border-border/60 bg-background/60 px-2 py-1 font-mono text-[11px]"
              >
                <span className="truncate">{String(w.url ?? w.id)}</span>
                {typeof w.id === "string" && (
                  <button
                    type="button"
                    onClick={() => void deleteHopliteWebhook(auth, w.id as string).then(() => loadConfig())}
                    className="text-rose-400"
                  >
                    <Trash2Icon className="size-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-2 rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="flex items-center gap-1.5 font-semibold">
            <WrenchIcon className="size-3.5 text-sky-400" />
            <span>Linear &amp; PR Auto-Fix Org Policy</span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            <div className="rounded border border-border/60 bg-background/60 p-2">
              <div className="mb-1 font-medium text-muted-foreground">Linear Status</div>
              <pre className="max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                {linearStatus ? JSON.stringify(linearStatus, null, 2) : "Not configured"}
              </pre>
            </div>
            <div className="rounded border border-border/60 bg-background/60 p-2">
              <div className="mb-1 font-medium text-muted-foreground">Auto-Fix Triggers</div>
              <pre className="max-h-24 overflow-auto whitespace-pre-wrap font-mono text-[10px]">
                {autofixTriggers ? JSON.stringify(autofixTriggers, null, 2) : "Unavailable"}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Usage & Billing Tab
// ---------------------------------------------------------------------------

export function HopliteUsageBillingTab({ auth }: { auth: HopliteRequestAuth }) {
  const [plan, setPlan] = useState<Record<string, unknown> | null>(null);
  const [summary, setSummary] = useState<Record<string, unknown> | null>(null);
  const [usage, setUsage] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s, u] = await Promise.all([
        getHopliteBillingPlan(auth).catch(() => null),
        getHopliteBillingSummary(auth).catch(() => null),
        getHopliteOrgUsage(auth).catch(() => null),
      ]);
      setPlan(p);
      setSummary(s);
      setUsage(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, [auth]);

  useEffect(() => {
    void load();
  }, [load]);

  const remainingCredits =
    typeof summary?.remainingCredits === "number" ? summary.remainingCredits : undefined;
  const grantedCredits =
    typeof summary?.grantedCredits === "number" ? summary.grantedCredits : undefined;
  const usedCredits =
    typeof summary?.usedCredits === "number" ? summary.usedCredits : undefined;
  const heldCredits =
    typeof summary?.heldCredits === "number" ? summary.heldCredits : undefined;
  const orgTotalMicros =
    typeof usage?.totalCostMicros === "number" ? usage.totalCostMicros : undefined;

  return (
    <div className="flex h-full min-h-0 flex-1 flex-col gap-4 overflow-auto p-4 text-xs">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5 font-semibold">
          <BarChart3Icon className="size-4 text-emerald-600 dark:text-emerald-400" />
          <span>Organization Billing, Credits &amp; Usage</span>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-1 rounded border border-border px-2 py-1 hover:bg-accent"
        >
          <RefreshCwIcon className={cn("size-3.5", loading && "animate-spin")} /> Refresh
        </button>
      </div>

      {error && (
        <div className="rounded border border-rose-500/40 bg-rose-500/10 p-2 text-rose-700 dark:text-rose-300">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-lg border border-border/70 bg-muted/15 p-3">
          <div className="text-[11px] text-muted-foreground">Active Plan</div>
          <div className="mt-1 text-lg font-bold capitalize">
            {String(plan?.plan ?? plan?.tier ?? plan?.name ?? "—")}
            {typeof plan?.billingInterval === "string" ? ` · ${plan.billingInterval}` : ""}
          </div>
          {typeof plan?.sandboxIdleMinutes === "number" && (
            <div className="mt-0.5 text-[10.5px] text-muted-foreground">
              Sandbox idle: {plan.sandboxIdleMinutes}m · Seats: {String(plan?.seatCount ?? 1)}
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/15 p-3">
          <div className="text-[11px] text-muted-foreground">Remaining Credits</div>
          <div className="mt-1 font-mono text-lg font-bold text-emerald-700 dark:text-emerald-400">
            {remainingCredits !== undefined ? `$${remainingCredits.toFixed(2)}` : "—"}
          </div>
          {grantedCredits !== undefined && (
            <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
              of ${grantedCredits.toFixed(2)} granted
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/15 p-3">
          <div className="text-[11px] text-muted-foreground">Used / Held This Cycle</div>
          <div className="mt-1 font-mono text-lg font-bold text-amber-700 dark:text-amber-400">
            {usedCredits !== undefined ? `$${usedCredits.toFixed(2)}` : "—"}
          </div>
          {heldCredits !== undefined && (
            <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
              Held: ${heldCredits.toFixed(2)}
            </div>
          )}
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/15 p-3">
          <div className="text-[11px] text-muted-foreground">Total Org Spend</div>
          <div className="mt-1 font-mono text-lg font-bold text-sky-700 dark:text-sky-400">
            {orgTotalMicros !== undefined ? formatMicrosUsd(orgTotalMicros) : "—"}
          </div>
          {typeof usage?.events === "number" && (
            <div className="mt-0.5 font-mono text-[10.5px] text-muted-foreground">
              {usage.events.toLocaleString()} events
            </div>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
        <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="mb-2 flex items-center gap-1.5 font-semibold">
            <ActivityIcon className="size-3.5 text-sky-400" /> Plan &amp; Runtime Limits
          </div>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
            {plan ? JSON.stringify(plan, null, 2) : "No plan data available."}
          </pre>
        </div>
        <div className="rounded-lg border border-border/70 bg-muted/10 p-3">
          <div className="mb-2 flex items-center gap-1.5 font-semibold">
            <BarChart3Icon className="size-3.5 text-emerald-400" /> Usage Breakdown
          </div>
          <pre className="max-h-72 overflow-auto whitespace-pre-wrap font-mono text-[11px]">
            {usage ? JSON.stringify(usage, null, 2) : "No usage data available."}
          </pre>
        </div>
      </div>
    </div>
  );
}
