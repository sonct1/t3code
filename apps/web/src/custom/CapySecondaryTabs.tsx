import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftIcon,
  BarChart3Icon,
  ChevronDownIcon,
  ChevronRightIcon,
  CpuIcon,
  GitPullRequestIcon,
  KeyRoundIcon,
  LayersIcon,
  LinkIcon,
  Loader2Icon,
  MessageSquareIcon,
  PlayIcon,
  PlusIcon,
  RotateCcwIcon,
  ServerIcon,
  TagIcon,
  TerminalIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";

import ChatMarkdown from "../components/ChatMarkdown";
import { cn } from "../lib/utils";
import {
  addCapyCaptainCrew,
  addCapyIssueRelation,
  cancelCapyAutomationBatch,
  cancelCapyAutomationRun,
  commentOnCapyIssue,
  createCapyAutomation,
  createCapyCaptain,
  createCapyIssue,
  createCapyIssueLabel,
  createCapyReviewIgnorePath,
  createCapyReviewRule,
  deleteCapyAutomation,
  deleteCapyProjectEnvVars,
  deleteCapyReviewIgnorePath,
  deleteCapyReviewRule,
  flushCapyAutomationBatch,
  formatCapyRelativeTime,
  getCapyCaptainDigest,
  getCapyIssue,
  getCapyReviewPull,
  getCapyReviewRound,
  getCapyReviewSettings,
  getCapyUsageReport,
  getCapyUsageSeries,
  listCapyAutomationBatches,
  listCapyAutomationRuns,
  listCapyAutomations,
  listCapyCaptainCrew,
  listCapyIssueComments,
  listCapyIssueLabels,
  listCapyIssueRelations,
  listCapyIssues,
  listCapyIssueStates,
  listCapyIssueTimeline,
  listCapyProjectEnvVars,
  listCapyReviewIgnorePaths,
  listCapyReviewRules,
  parseGitHubPrReference,
  removeCapyCaptainCrew,
  removeCapyIssueRelation,
  restoreCapyAutomation,
  rotateCapyAutomationWebhook,
  setCapyProjectEnvVars,
  startCapyReview,
  toggleCapyAutomation,
  triggerCapyAutomation,
  updateCapyIssue,
  updateCapyReviewSettings,
  type CapyAutomation,
  type CapyAutomationRun,
  type CapyCaptain,
  type CapyDock,
  type CapyDockPool,
  type CapyIssue,
  type CapyIssueLabel,
  type CapyIssueState,
  type CapyMachineSize,
  type CapyModelItem,
  type CapyProject,
  type CapyProjectEnvVar,
  type CapyReviewRule,
  type CapyThread,
  type CapyUsageBalance,
  type CapyUser,
} from "./capyApi";

/** Signature Capy 3x3 animated dot-grid status indicator */
export function CapyStatusDotGrid({ status, className }: { status: string; className?: string }) {
  if (status === "working") {
    return (
      <span
        className={cn("inline-grid shrink-0 grid-cols-3 gap-[1.5px]", className)}
        title="Working"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <span
            key={i}
            style={{ animationDelay: `${(i % 4) * 140}ms` }}
            className="size-[3px] animate-pulse rounded-full bg-emerald-500"
          />
        ))}
      </span>
    );
  }
  if (status === "waiting") {
    return (
      <span
        className={cn("inline-grid shrink-0 grid-cols-3 gap-[1.5px]", className)}
        title="Waiting (CI / subagent / timer)"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <span
            key={i}
            style={{ animationDelay: `${(i % 3) * 320}ms` }}
            className="size-[3px] animate-pulse rounded-full bg-amber-400 opacity-85"
          />
        ))}
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span
        className={cn("inline-grid shrink-0 grid-cols-3 gap-[1.5px]", className)}
        title="Failed"
      >
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <span key={i} className="size-[3px] rounded-full bg-rose-500" />
        ))}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-block size-2 shrink-0 rounded-full",
        status === "archived" ? "bg-muted-foreground/35" : "bg-muted-foreground/55",
        className,
      )}
      title={status || "idle"}
    />
  );
}

export function resolveCapyProjectRepo(p: CapyProject): string | null {
  const firstRepo = p.repos?.[0]?.repoFullName;
  if (firstRepo) return firstRepo;
  if (p.repoName && p.repoName.includes("/")) return p.repoName;
  if (p.repositoryUrl) {
    const m = p.repositoryUrl.match(/github\.com\/([^/\s]+\/[^/\s]+)/i);
    if (m?.[1]) return m[1].replace(/\.git$/i, "");
  }
  return null;
}

// ---------------------------------------------------------------------------
// 1. CAPTAINS & CREWS TAB (with Direct Captain Chat jump + Live Crew Bar)
// ---------------------------------------------------------------------------

export function CapyCaptainsTab(props: {
  apiKey: string;
  captains: CapyCaptain[];
  setCaptains: React.Dispatch<React.SetStateAction<CapyCaptain[]>>;
  threads: CapyThread[];
  projects: CapyProject[];
  selectedCaptainId: string | null;
  setSelectedCaptainId: (id: string | null) => void;
  onOpenThread: (threadId: string) => void;
  onError: (err: unknown) => void;
}) {
  const {
    apiKey,
    captains,
    setCaptains,
    threads,
    projects,
    selectedCaptainId,
    setSelectedCaptainId,
    onOpenThread,
    onError,
  } = props;

  const [crew, setCrew] = useState<CapyThread[]>([]);
  const [digest, setDigest] = useState<Record<string, unknown> | null>(null);
  const [loading, setLoading] = useState(false);
  const [crewAddId, setCrewAddId] = useState("");
  const [confirmAccess, setConfirmAccess] = useState(true);
  const [newOpen, setNewOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newBrief, setNewBrief] = useState("");
  const [newProj, setNewProj] = useState("");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    if (!selectedCaptainId) return;
    const ctrl = new AbortController();
    setLoading(true);
    void Promise.allSettled([
      listCapyCaptainCrew(apiKey, selectedCaptainId, ctrl.signal),
      getCapyCaptainDigest(apiKey, selectedCaptainId, ctrl.signal),
    ]).then(([cRes, dRes]) => {
      if (ctrl.signal.aborted) return;
      if (cRes.status === "fulfilled") setCrew(cRes.value);
      else onError(cRes.reason);
      if (dRes.status === "fulfilled") setDigest(dRes.value);
      else setDigest(null);
      setLoading(false);
    });
    return () => ctrl.abort();
  }, [apiKey, selectedCaptainId, onError]);

  const activeCaptain = captains.find((c) => c.id === selectedCaptainId) ?? null;
  const workingCrew = crew.filter((t) => t.status === "working" || t.status === "waiting");

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div
        className={cn(
          "w-full md:w-72 shrink-0 flex-col border-r border-border/60 bg-sidebar/30 p-3",
          selectedCaptainId ? "hidden md:flex" : "flex",
        )}
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold">Captains ({captains.length})</span>
          <button
            type="button"
            onClick={() => setNewOpen(true)}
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
                  "w-full rounded-lg border px-2.5 py-2 text-left text-xs transition-colors",
                  selectedCaptainId === c.id
                    ? "border-emerald-500/40 bg-emerald-500/10"
                    : "border-transparent hover:bg-accent/60",
                )}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="truncate font-medium">{c.name || c.title || c.id}</span>
                  {c.crewNeedsYou ? (
                    <span className="rounded bg-amber-500/20 px-1 text-[9.5px] font-semibold text-amber-500">
                      Needs you
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground">
                  <span>{c.status || "active"}</span>
                  {typeof c.crewCount === "number" ? <span>· {c.crewCount} crew</span> : null}
                  <span>· {formatCapyRelativeTime(c.lastActivityAt || c.updatedAt)}</span>
                </div>
              </button>
            ))
          )}
        </div>
      </div>

      <div
        className={cn(
          "flex-1 overflow-y-auto p-5",
          selectedCaptainId ? "block" : "hidden md:block",
        )}
      >
        {!activeCaptain ? (
          <div className="py-12 text-center text-xs text-muted-foreground">
            Select a Captain to chat, direct its crew, or read its Markdown digest.
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectedCaptainId(null)}
                  className="rounded p-1 text-muted-foreground hover:bg-accent md:hidden"
                >
                  <ArrowLeftIcon className="size-4" />
                </button>
                <div>
                  <h3 className="text-sm font-semibold">
                    {activeCaptain.name || activeCaptain.title || activeCaptain.id}
                  </h3>
                  <div className="font-mono text-[10.5px] text-muted-foreground">
                    {activeCaptain.id}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenThread(activeCaptain.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                <MessageSquareIcon className="size-3.5" /> Open Captain Chat
              </button>
            </div>

            {workingCrew.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2 text-xs">
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  Live Crew ({workingCrew.length}):
                </span>
                {workingCrew.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onOpenThread(t.id)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-background/80 px-2.5 py-0.5 text-[11px] hover:bg-accent"
                  >
                    <CapyStatusDotGrid status={t.status} />
                    <span className="max-w-[160px] truncate">{t.title || t.id}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {loading ? (
              <div className="flex items-center gap-2 py-6 text-xs text-muted-foreground">
                <Loader2Icon className="size-4 animate-spin" /> Loading crew &amp; digest…
              </div>
            ) : (
              <>
                <div className="rounded-xl border border-border/70 bg-card/60 p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      Crew Threads ({crew.length})
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                      <select
                        value={crewAddId}
                        onChange={(e) => setCrewAddId(e.target.value)}
                        className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                      >
                        <option value="">Assign thread to crew…</option>
                        {threads.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.title || t.id}
                          </option>
                        ))}
                      </select>
                      <label className="flex cursor-pointer items-center gap-1 text-[11px] text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={confirmAccess}
                          onChange={(e) => setConfirmAccess(e.target.checked)}
                          className="accent-emerald-500"
                        />
                        Confirm access
                      </label>
                      <button
                        type="button"
                        disabled={!crewAddId}
                        onClick={() => {
                          if (!crewAddId) return;
                          void addCapyCaptainCrew(apiKey, activeCaptain.id, crewAddId, confirmAccess)
                            .then(() => {
                              setCrewAddId("");
                              return listCapyCaptainCrew(apiKey, activeCaptain.id).then(setCrew);
                            })
                            .catch(onError);
                        }}
                        className="rounded-md bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                  {crew.length === 0 ? (
                    <div className="text-xs text-muted-foreground">No threads assigned yet.</div>
                  ) : (
                    <div className="space-y-1.5">
                      {crew.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded-lg border border-border/60 bg-background/60 px-3 py-2 text-xs"
                        >
                          <button
                            type="button"
                            onClick={() => onOpenThread(t.id)}
                            className="flex min-w-0 flex-1 items-center gap-2 text-left hover:underline"
                          >
                            <CapyStatusDotGrid status={t.status} />
                            <span className="truncate font-medium">{t.title || t.id}</span>
                            {t.needsYou ? (
                              <span className="rounded bg-amber-500/20 px-1.5 text-[10px] text-amber-500">
                                Needs you
                              </span>
                            ) : null}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void removeCapyCaptainCrew(apiKey, activeCaptain.id, t.id)
                                .then(() => listCapyCaptainCrew(apiKey, activeCaptain.id).then(setCrew))
                                .catch(onError)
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
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Captain Digest
                  </h4>
                  {digest && typeof digest.markdown === "string" && digest.markdown.trim() ? (
                    <div className="text-xs leading-relaxed">
                      <ChatMarkdown text={digest.markdown} cwd={undefined} />
                    </div>
                  ) : digest ? (
                    <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-muted/40 p-3 font-mono text-[11px]">
                      {JSON.stringify(digest, null, 2)}
                    </pre>
                  ) : (
                    <div className="text-xs text-muted-foreground">No digest available yet.</div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {newOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <h3 className="mb-3 text-sm font-semibold">Create Capy Captain</h3>
            <div className="space-y-2.5 text-xs">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Captain name (required)"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <select
                value={newProj}
                onChange={(e) => setNewProj(e.target.value)}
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
                value={newBrief}
                onChange={(e) => setNewBrief(e.target.value)}
                placeholder="Mission / rules brief (optional)…"
                className="w-full rounded-lg border border-border bg-background p-2.5"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewOpen(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !newName.trim()}
                onClick={() => {
                  setCreating(true);
                  void createCapyCaptain(apiKey, {
                    name: newName.trim(),
                    brief: newBrief.trim() || undefined,
                    projectId: newProj || undefined,
                  })
                    .then((created) => {
                      setCaptains((prev) => [created, ...prev]);
                      setSelectedCaptainId(created.id);
                      setNewOpen(false);
                      setNewName("");
                      setNewBrief("");
                    })
                    .catch(onError)
                    .finally(() => setCreating(false));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Create Captain
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. DOCKS & PROJECTS TAB
// ---------------------------------------------------------------------------

export function CapyInfraTab(props: {
  apiKey: string;
  docks: CapyDock[];
  pools: CapyDockPool[];
  projects: CapyProject[];
  onLaunchTarget: (targetId: string) => void;
  onLaunchProject: (projectId: string) => void;
  onError: (err: unknown) => void;
}) {
  const { apiKey, docks, pools, projects, onLaunchTarget, onLaunchProject, onError } = props;
  const [expandedProj, setExpandedProj] = useState<string | null>(null);
  const [envVars, setEnvVars] = useState<CapyProjectEnvVar[]>([]);
  const [loadingEnv, setLoadingEnv] = useState(false);
  const [envName, setEnvName] = useState("");
  const [envVal, setEnvVal] = useState("");
  const [envDesc, setEnvDesc] = useState("");
  const [saving, setSaving] = useState(false);

  const toggleProject = async (pid: string) => {
    if (expandedProj === pid) {
      setExpandedProj(null);
      return;
    }
    setExpandedProj(pid);
    setLoadingEnv(true);
    try {
      setEnvVars(await listCapyProjectEnvVars(apiKey, pid));
    } catch (err) {
      onError(err);
      setEnvVars([]);
    } finally {
      setLoadingEnv(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-5xl space-y-6">
        <div>
          <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold">
            <ServerIcon className="size-4 text-emerald-500" />
            Registered Docks &amp; Compute Pools ({docks.length} docks · {pools.length} pools)
          </h3>
          {docks.length === 0 && pools.length === 0 ? (
            <div className="rounded-xl border border-border/60 bg-card/40 p-4 text-xs text-muted-foreground">
              No registered Docks found. Pair a machine with <code className="font-mono">capy dock</code> or launch on Capy Cloud sandboxes (<code className="font-mono">small</code>–<code className="font-mono">bigguy</code>).
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {docks.map((d) => (
                <div key={d.id} className="flex flex-col justify-between rounded-xl border border-border/70 bg-card/60 p-3.5">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">{d.name || d.id}</span>
                      <span
                        className={cn(
                          "rounded-full px-2 py-0.5 text-[10px] font-medium",
                          d.online ? "bg-emerald-500/15 text-emerald-500" : "bg-muted text-muted-foreground",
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
                    onClick={() => onLaunchTarget(d.id)}
                    className="mt-3 inline-flex items-center justify-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/10 py-1.5 text-[11px] font-medium text-emerald-600 hover:bg-emerald-500/20 dark:text-emerald-400"
                  >
                    <PlayIcon className="size-3" /> Launch Thread on Dock
                  </button>
                </div>
              ))}
              {pools.map((p) => (
                <div key={p.id} className="flex flex-col justify-between rounded-xl border border-violet-500/30 bg-violet-500/5 p-3.5">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Pool: {p.name || p.id}</span>
                      <LayersIcon className="size-3.5 text-violet-500" />
                    </div>
                    <div className="mt-1 font-mono text-[10px] text-muted-foreground">{p.id}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLaunchTarget(p.id)}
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
            Projects &amp; Environment Secrets ({projects.length})
          </h3>
          <div className="space-y-2">
            {projects.map((p) => {
              const expanded = expandedProj === p.id;
              const repo = resolveCapyProjectRepo(p);
              return (
                <div key={p.id} className="rounded-xl border border-border/70 bg-card/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleProject(p.id)}
                      className="flex items-center gap-2 text-left"
                    >
                      {expanded ? <ChevronDownIcon className="size-4" /> : <ChevronRightIcon className="size-4" />}
                      <div>
                        <div className="text-xs font-semibold">{p.name || repo || p.id}</div>
                        <div className="font-mono text-[10.5px] text-muted-foreground">
                          {repo || p.repositoryUrl || p.id} {p.defaultBranch ? `· ${p.defaultBranch}` : ""}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => onLaunchProject(p.id)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-emerald-500"
                    >
                      + Thread
                    </button>
                  </div>
                  {expanded ? (
                    <div className="mt-3 border-t border-border/50 pt-3">
                      <div className="mb-2 flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <KeyRoundIcon className="size-3" />
                        Environment Variables (write-only secrets)
                      </div>
                      {loadingEnv ? (
                        <div className="text-xs text-muted-foreground">Loading…</div>
                      ) : (
                        <div className="space-y-1.5">
                          {envVars.map((v, idx) => (
                            <div
                              key={`${v.name}-${idx}`}
                              className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 px-2.5 py-1.5 text-[11px]"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold">{v.name}</span>
                                {v.description ? <span className="text-muted-foreground">{v.description}</span> : null}
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {v.updatedAt ? formatCapyRelativeTime(v.updatedAt) : "set"}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    void deleteCapyProjectEnvVars(apiKey, p.id, [v.name])
                                      .then(() => listCapyProjectEnvVars(apiKey, p.id).then(setEnvVars))
                                      .catch(onError)
                                  }
                                  className="text-rose-500 hover:opacity-75"
                                  title="Delete variable"
                                >
                                  <Trash2Icon className="size-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            <input
                              type="text"
                              value={envName}
                              onChange={(e) => setEnvName(e.target.value)}
                              placeholder="VAR_NAME"
                              className="w-40 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
                            />
                            <input
                              type="password"
                              value={envVal}
                              onChange={(e) => setEnvVal(e.target.value)}
                              placeholder="Secret value"
                              className="min-w-[140px] flex-1 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
                            />
                            <input
                              type="text"
                              value={envDesc}
                              onChange={(e) => setEnvDesc(e.target.value)}
                              placeholder="Description"
                              className="w-40 rounded-md border border-border bg-background px-2 py-1 text-xs"
                            />
                            <button
                              type="button"
                              disabled={saving || !envName.trim()}
                              onClick={() => {
                                setSaving(true);
                                void setCapyProjectEnvVars(apiKey, p.id, [
                                  { name: envName.trim(), value: envVal, description: envDesc.trim() || undefined },
                                ])
                                  .then(() => {
                                    setEnvName("");
                                    setEnvVal("");
                                    setEnvDesc("");
                                    return listCapyProjectEnvVars(apiKey, p.id).then(setEnvVars);
                                  })
                                  .catch(onError)
                                  .finally(() => setSaving(false));
                              }}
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
  );
}

// ---------------------------------------------------------------------------
// 3. ISSUES TAB (Full detail + Labels + Assignees + Relations + Timeline)
// ---------------------------------------------------------------------------

export function CapyIssuesTab(props: {
  apiKey: string;
  projects: CapyProject[];
  users: CapyUser[];
  onError: (err: unknown) => void;
}) {
  const { apiKey, projects, users, onError } = props;
  const [issues, setIssues] = useState<CapyIssue[]>([]);
  const [states, setStates] = useState<CapyIssueState[]>([]);
  const [labels, setLabels] = useState<CapyIssueLabel[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [stateFilter, setStateFilter] = useState("all");
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [detail, setDetail] = useState<CapyIssue | null>(null);
  const [comments, setComments] = useState<
    Array<{ id: string; body?: string | undefined; text?: string | undefined; authorName?: string | undefined; createdAt?: string | undefined }>
  >([]);
  const [relations, setRelations] = useState<Array<Record<string, unknown>>>([]);
  const [timeline, setTimeline] = useState<Array<Record<string, unknown>>>([]);
  const [detailTab, setDetailTab] = useState<"comments" | "relations" | "timeline">("comments");
  const [commentDraft, setCommentDraft] = useState("");
  const [relIssueCode, setRelIssueCode] = useState("");
  const [relType, setRelType] = useState("relates_to");

  const [newOpen, setNewOpen] = useState(false);
  const [newProj, setNewProj] = useState(projects[0]?.id ?? "");
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [creating, setCreating] = useState(false);

  const [newLabelName, setNewLabelName] = useState("");
  const [newLabelColor, setNewLabelColor] = useState("#10b981");

  const userNameById = useMemo(() => {
    const m = new Map<string, string>();
    for (const u of users) m.set(u.id, u.name || u.email || u.id);
    return m;
  }, [users]);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    void Promise.allSettled([
      listCapyIssues(apiKey, ctrl.signal),
      listCapyIssueStates(apiKey, ctrl.signal),
      listCapyIssueLabels(apiKey, ctrl.signal),
    ]).then(([iRes, sRes, lRes]) => {
      if (ctrl.signal.aborted) return;
      if (iRes.status === "fulfilled") setIssues(iRes.value);
      else onError(iRes.reason);
      if (sRes.status === "fulfilled") setStates(sRes.value);
      if (lRes.status === "fulfilled") setLabels(lRes.value);
      setLoading(false);
    });
    return () => ctrl.abort();
  }, [apiKey, onError]);

  useEffect(() => {
    if (!selectedCode) return;
    const ctrl = new AbortController();
    void Promise.allSettled([
      getCapyIssue(apiKey, selectedCode, ctrl.signal),
      listCapyIssueComments(apiKey, selectedCode, ctrl.signal),
      listCapyIssueRelations(apiKey, selectedCode, ctrl.signal),
      listCapyIssueTimeline(apiKey, selectedCode, ctrl.signal),
    ]).then(([dRes, cRes, rRes, tRes]) => {
      if (ctrl.signal.aborted) return;
      if (dRes.status === "fulfilled") setDetail(dRes.value);
      if (cRes.status === "fulfilled") setComments(cRes.value);
      if (rRes.status === "fulfilled") setRelations(rRes.value);
      if (tRes.status === "fulfilled") setTimeline(tRes.value);
    });
    return () => ctrl.abort();
  }, [apiKey, selectedCode]);

  const activeIssue = detail && detail.code === selectedCode
    ? detail
    : issues.find((x) => x.code === selectedCode) ?? null;

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <div className={cn("flex-1 flex-col overflow-hidden p-4", selectedCode ? "hidden md:flex" : "flex")}>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter issues…"
              className="w-52 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
            />
            <select
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs"
            >
              <option value="all">All states</option>
              {states.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div className="hidden lg:flex items-center gap-1 rounded-lg border border-border/60 bg-muted/30 px-2 py-0.5 text-[11px]">
              <TagIcon className="size-3 text-muted-foreground" />
              <input
                type="text"
                value={newLabelName}
                onChange={(e) => setNewLabelName(e.target.value)}
                placeholder="New label"
                className="w-24 bg-transparent text-xs focus:outline-none"
              />
              <input
                type="color"
                value={newLabelColor}
                onChange={(e) => setNewLabelColor(e.target.value)}
                className="size-4 cursor-pointer border-0 bg-transparent"
              />
              <button
                type="button"
                disabled={!newLabelName.trim()}
                onClick={() =>
                  void createCapyIssueLabel(apiKey, { name: newLabelName.trim(), color: newLabelColor })
                    .then((created) => {
                      setLabels((prev) => [...prev, created]);
                      setNewLabelName("");
                    })
                    .catch(onError)
                }
                className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-medium text-white disabled:opacity-40"
              >
                +
              </button>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!newProj && projects[0]) setNewProj(projects[0].id);
              setNewOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <PlusIcon className="size-3.5" /> New Issue
          </button>
        </div>

        {loading ? (
          <div className="py-10 text-center text-xs text-muted-foreground">Loading issues…</div>
        ) : (
          <div className="flex-1 space-y-1.5 overflow-y-auto">
            {issues
              .filter((iss) => {
                const stId = iss.stateId || iss.state?.id || "";
                if (stateFilter !== "all" && stId !== stateFilter) return false;
                if (search.trim()) {
                  const q = search.toLowerCase();
                  return (
                    (iss.code ?? "").toLowerCase().includes(q) ||
                    (iss.title ?? "").toLowerCase().includes(q)
                  );
                }
                return true;
              })
              .map((iss) => (
                <div
                  key={iss.code}
                  onClick={() => setSelectedCode(iss.code)}
                  className={cn(
                    "flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-xs transition-colors",
                    selectedCode === iss.code
                      ? "border-emerald-500/40 bg-emerald-500/10"
                      : "border-border/60 bg-card/50 hover:bg-accent/50",
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-emerald-500">{iss.code}</span>
                      <span className="truncate font-medium">{iss.title}</span>
                      {iss.priority ? (
                        <span className="rounded bg-muted px-1.5 text-[10px] text-muted-foreground">
                          P{String(iss.priority)}
                        </span>
                      ) : null}
                    </div>
                  </div>
                  <select
                    value={iss.stateId || iss.state?.id || ""}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      const stateId = e.target.value;
                      void updateCapyIssue(apiKey, iss.code, { stateId })
                        .then((u) => setIssues((prev) => prev.map((x) => (x.code === iss.code ? { ...x, ...u } : x))))
                        .catch(onError);
                    }}
                    className="rounded-md border border-border bg-background px-2 py-0.5 text-[11px]"
                  >
                    {states.map((s) => (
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

      {activeIssue ? (
        <div className="flex w-full md:w-[420px] shrink-0 flex-col border-l border-border/60 bg-sidebar/30 p-4">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedCode(null)}
                className="rounded p-0.5 text-muted-foreground hover:bg-accent md:hidden"
              >
                <ArrowLeftIcon className="size-3.5" />
              </button>
              <span className="font-mono text-xs font-semibold text-emerald-500">{activeIssue.code}</span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedCode(null)}
              className="rounded p-0.5 text-muted-foreground hover:bg-accent"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
          <h4 className="mb-2 text-sm font-semibold">{activeIssue.title}</h4>
          {activeIssue.description ? (
            <div className="mb-3 max-h-36 overflow-y-auto rounded-lg border border-border/60 bg-background/70 p-2.5 text-xs">
              <ChatMarkdown text={activeIssue.description} cwd={undefined} />
            </div>
          ) : null}

          {labels.length > 0 ? (
            <div className="mb-3 flex flex-wrap gap-1">
              {labels.map((l) => {
                const currentIds = Array.isArray(activeIssue.labels)
                  ? activeIssue.labels.map((x) => (typeof x === "string" ? x : x.id || x.name))
                  : [];
                const active = currentIds.includes(l.id) || currentIds.includes(l.name);
                return (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      const next = active
                        ? currentIds.filter((id) => id !== l.id && id !== l.name)
                        : [...currentIds, l.id];
                      void updateCapyIssue(apiKey, activeIssue.code, { labelIds: next })
                        .then((u) => {
                          setDetail(u);
                          setIssues((prev) => prev.map((x) => (x.code === activeIssue.code ? { ...x, ...u } : x)));
                        })
                        .catch(onError);
                    }}
                    className={cn(
                      "rounded-full border px-2 py-0.5 text-[10px] font-medium",
                      active ? "border-emerald-500/50 bg-emerald-500/15 text-emerald-500" : "border-border/60 text-muted-foreground",
                    )}
                  >
                    {l.name}
                  </button>
                );
              })}
            </div>
          ) : null}

          <div className="mb-2 flex gap-1 border-b border-border/60 pb-1.5 text-[11px]">
            {(["comments", "relations", "timeline"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setDetailTab(t)}
                className={cn(
                  "rounded px-2 py-0.5 font-medium capitalize",
                  detailTab === t ? "bg-emerald-500/15 text-emerald-500" : "text-muted-foreground hover:bg-accent",
                )}
              >
                {t} (
                {t === "comments" ? comments.length : t === "relations" ? relations.length : timeline.length})
              </button>
            ))}
          </div>

          {detailTab === "comments" ? (
            <>
              <div className="flex-1 space-y-2 overflow-y-auto">
                {comments.map((c) => (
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
                      void commentOnCapyIssue(apiKey, activeIssue.code, commentDraft.trim())
                        .then(() => {
                          setCommentDraft("");
                          return listCapyIssueComments(apiKey, activeIssue.code).then(setComments);
                        })
                        .catch(onError);
                    }
                  }}
                  placeholder="Add comment…"
                  className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={!commentDraft.trim()}
                  onClick={() =>
                    void commentOnCapyIssue(apiKey, activeIssue.code, commentDraft.trim())
                      .then(() => {
                        setCommentDraft("");
                        return listCapyIssueComments(apiKey, activeIssue.code).then(setComments);
                      })
                      .catch(onError)
                  }
                  className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
                >
                  Post
                </button>
              </div>
            </>
          ) : detailTab === "relations" ? (
            <div className="flex flex-1 flex-col gap-2 overflow-y-auto text-xs">
              <div className="flex gap-1.5">
                <select
                  value={relType}
                  onChange={(e) => setRelType(e.target.value)}
                  className="rounded border border-border bg-background px-1.5 py-1 text-[11px]"
                >
                  <option value="relates_to">Relates to</option>
                  <option value="blocks">Blocks</option>
                  <option value="blocked_by">Blocked by</option>
                  <option value="duplicates">Duplicates</option>
                </select>
                <input
                  type="text"
                  value={relIssueCode}
                  onChange={(e) => setRelIssueCode(e.target.value)}
                  placeholder="ISS-12"
                  className="min-w-0 flex-1 rounded border border-border bg-background px-2 py-1 font-mono text-[11px]"
                />
                <button
                  type="button"
                  disabled={!relIssueCode.trim()}
                  onClick={() =>
                    void addCapyIssueRelation(apiKey, activeIssue.code, relType, relIssueCode.trim())
                      .then(() => {
                        setRelIssueCode("");
                        return listCapyIssueRelations(apiKey, activeIssue.code).then(setRelations);
                      })
                      .catch(onError)
                  }
                  className="rounded bg-emerald-600 px-2 py-1 text-[11px] font-medium text-white disabled:opacity-50"
                >
                  Link
                </button>
              </div>
              {relations.map((r, i) => {
                const targetCode = String(r.issue || r.targetCode || r.code || "");
                return (
                  <div key={i} className="flex items-center justify-between rounded bg-background/70 px-2.5 py-1.5">
                    <span className="inline-flex items-center gap-1.5">
                      <LinkIcon className="size-3 text-emerald-500" />
                      <span>{String(r.relation || "related")}</span>
                      <span className="font-mono font-semibold">{targetCode}</span>
                    </span>
                    {targetCode ? (
                      <button
                        type="button"
                        onClick={() =>
                          void removeCapyIssueRelation(apiKey, activeIssue.code, targetCode)
                            .then(() => listCapyIssueRelations(apiKey, activeIssue.code).then(setRelations))
                            .catch(onError)
                        }
                        className="text-rose-500 hover:underline"
                      >
                        Unlink
                      </button>
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex-1 space-y-1.5 overflow-y-auto text-[11px]">
              {timeline.map((ev, i) => (
                <div key={i} className="rounded bg-background/70 px-2.5 py-1.5 text-muted-foreground">
                  <span className="font-medium text-foreground">
                    {userNameById.get(String(ev.actorId || "")) || String(ev.type || ev.kind || "Event")}
                  </span>
                  {ev.summary ? ` · ${String(ev.summary)}` : ""}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {newOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <h3 className="mb-3 text-sm font-semibold">Create Capy Issue</h3>
            <div className="space-y-2.5 text-xs">
              <select
                value={newProj}
                onChange={(e) => setNewProj(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              >
                <option value="">Select project (required)…</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name || p.repoName || p.id}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Issue title"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <textarea
                rows={4}
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                placeholder="Description (Markdown)"
                className="w-full rounded-lg border border-border bg-background p-2.5"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setNewOpen(false)} className="rounded-lg border border-border px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !newProj || !newTitle.trim()}
                onClick={() => {
                  setCreating(true);
                  void createCapyIssue(apiKey, {
                    projectId: newProj,
                    title: newTitle.trim(),
                    description: newDesc.trim() || undefined,
                  })
                    .then((created) => {
                      setIssues((prev) => [created, ...prev]);
                      setNewOpen(false);
                      setNewTitle("");
                      setNewDesc("");
                    })
                    .catch(onError)
                    .finally(() => setCreating(false));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Create Issue
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. PR REVIEWS TAB (Start + Pull Inspector + Rules CRUD + Ignore Paths + Settings)
// ---------------------------------------------------------------------------

export function CapyReviewsTab(props: {
  apiKey: string;
  projects: CapyProject[];
  models: CapyModelItem[];
  onError: (err: unknown) => void;
}) {
  const { apiKey, projects, models, onError } = props;
  const availableRepos = useMemo(
    () => [...new Set(projects.map(resolveCapyProjectRepo).filter((x): x is string => Boolean(x)))],
    [projects],
  );

  const [rules, setRules] = useState<CapyReviewRule[]>([]);
  const [ignorePaths, setIgnorePaths] = useState<Array<{ id: string; repo?: string | undefined; patterns?: string[] | undefined }>>([]);
  const [repo, setRepo] = useState(availableRepos[0] ?? "");
  const [settings, setSettings] = useState<Record<string, unknown> | null>(null);
  const [prDraft, setPrDraft] = useState("");
  const [modelId, setModelId] = useState("");
  const [starting, setStarting] = useState(false);
  const [reviewOut, setReviewOut] = useState<Record<string, unknown> | null>(null);
  const [roundIdDraft, setRoundIdDraft] = useState("");
  const [newRuleBody, setNewRuleBody] = useState("");
  const [newIgnorePatterns, setNewIgnorePatterns] = useState("");

  useEffect(() => {
    const ctrl = new AbortController();
    void Promise.allSettled([
      listCapyReviewRules(apiKey, ctrl.signal),
      listCapyReviewIgnorePaths(apiKey, ctrl.signal),
      repo ? getCapyReviewSettings(apiKey, repo, ctrl.signal) : Promise.resolve(null),
    ]).then(([rRes, iRes, sRes]) => {
      if (ctrl.signal.aborted) return;
      if (rRes.status === "fulfilled") setRules(rRes.value);
      if (iRes.status === "fulfilled") setIgnorePaths(iRes.value);
      if (sRes.status === "fulfilled") setSettings(sRes.value);
      else setSettings(null);
    });
    return () => ctrl.abort();
  }, [apiKey, repo]);

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-5">
        <div className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold">
            <GitPullRequestIcon className="size-4 text-emerald-500" />
            Start or Inspect PR Review
          </h3>
          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={prDraft}
              onChange={(e) => setPrDraft(e.target.value)}
              placeholder="https://github.com/owner/repo/pull/123 or owner/repo#123"
              className="min-w-[240px] flex-1 rounded-lg border border-border bg-background px-3 py-1.5 text-xs"
            />
            <select
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="rounded-lg border border-border bg-background px-2 py-1.5 text-xs"
            >
              <option value="">Default model</option>
              {models.map((m) => {
                const id = m.modelId || m.id || "";
                return id ? <option key={id} value={id}>{m.displayName || m.name || id}</option> : null;
              })}
            </select>
            <button
              type="button"
              disabled={starting || !parseGitHubPrReference(prDraft)}
              onClick={() => {
                const parsed = parseGitHubPrReference(prDraft);
                if (!parsed) return;
                setStarting(true);
                void startCapyReview(apiKey, { ...parsed, model: modelId || undefined })
                  .then((res) => setReviewOut(res))
                  .catch(onError)
                  .finally(() => setStarting(false));
              }}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50"
            >
              {starting ? "Starting…" : "Start Review"}
            </button>
            <button
              type="button"
              disabled={!parseGitHubPrReference(prDraft)}
              onClick={() => {
                const parsed = parseGitHubPrReference(prDraft);
                if (!parsed) return;
                void getCapyReviewPull(apiKey, parsed.repo, parsed.prNumber)
                  .then(setReviewOut)
                  .catch(onError);
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-xs hover:bg-accent disabled:opacity-50"
            >
              Inspect PR
            </button>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              value={roundIdDraft}
              onChange={(e) => setRoundIdDraft(e.target.value)}
              placeholder="Inspect review round by requestId…"
              className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1 font-mono text-xs"
            />
            <button
              type="button"
              disabled={!roundIdDraft.trim()}
              onClick={() =>
                void getCapyReviewRound(apiKey, roundIdDraft.trim()).then(setReviewOut).catch(onError)
              }
              className="rounded-lg border border-border px-2.5 py-1 text-xs hover:bg-accent disabled:opacity-50"
            >
              Load Round
            </button>
          </div>

          {reviewOut ? (
            <pre className="max-h-56 overflow-auto rounded-lg bg-muted/40 p-2.5 font-mono text-[11px]">
              {JSON.stringify(reviewOut, null, 2)}
            </pre>
          ) : null}
        </div>

        <div className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5">
          <h3 className="text-sm font-semibold">Review Rules ({rules.length})</h3>
          <div className="flex gap-2">
            <input
              type="text"
              value={newRuleBody}
              onChange={(e) => setNewRuleBody(e.target.value)}
              placeholder="Add custom review instruction (e.g. Check for missing auth guards)…"
              className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
            />
            <button
              type="button"
              disabled={!newRuleBody.trim()}
              onClick={() =>
                void createCapyReviewRule(apiKey, { body: newRuleBody.trim() })
                  .then(() => {
                    setNewRuleBody("");
                    return listCapyReviewRules(apiKey).then(setRules);
                  })
                  .catch(onError)
              }
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white disabled:opacity-50"
            >
              Add Rule
            </button>
          </div>
          {rules.map((r) => (
            <div key={r.id} className="flex items-start justify-between gap-2 rounded-lg border border-border/60 bg-background/60 p-2.5 text-xs">
              <div>
                <div className="font-semibold">{r.name || r.title || r.id}</div>
                <div className="mt-0.5 text-muted-foreground">
                  {String((r as Record<string, unknown>).body || r.description || r.instructions || "")}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void deleteCapyReviewRule(apiKey, r.id)
                    .then(() => listCapyReviewRules(apiKey).then(setRules))
                    .catch(onError)
                }
                className="text-rose-500 hover:opacity-75"
              >
                <Trash2Icon className="size-3.5" />
              </button>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-border/70 bg-card/60 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Repo Review Settings &amp; Ignore Paths</h3>
            <div className="flex gap-1.5">
              {availableRepos.length > 0 ? (
                <select
                  value={repo}
                  onChange={(e) => setRepo(e.target.value)}
                  className="rounded-md border border-border bg-background px-2 py-1 text-xs"
                >
                  <option value="">Select repo…</option>
                  {availableRepos.map((r) => <option key={r} value={r}>{r}</option>)}
                </select>
              ) : null}
              <input
                type="text"
                value={repo}
                onChange={(e) => setRepo(e.target.value)}
                placeholder="owner/repo"
                className="w-40 rounded-md border border-border bg-background px-2 py-1 font-mono text-xs"
              />
            </div>
          </div>

          {settings && repo ? (
            <div className="flex flex-wrap items-center gap-4 rounded-lg bg-muted/40 p-3 text-xs">
              {(["autoReview", "postNotes", "postStatusCheck"] as const).map((flag) => (
                <label key={flag} className="flex cursor-pointer items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={Boolean(settings[flag])}
                    onChange={(e) =>
                      void updateCapyReviewSettings(apiKey, { repo, [flag]: e.target.checked })
                        .then(setSettings)
                        .catch(onError)
                    }
                    className="accent-emerald-500"
                  />
                  <span className="font-mono">{flag}</span>
                </label>
              ))}
            </div>
          ) : null}

          <div className="flex gap-2">
            <input
              type="text"
              value={newIgnorePatterns}
              onChange={(e) => setNewIgnorePatterns(e.target.value)}
              placeholder="Ignore glob patterns (comma-separated, e.g. **/*.lock, dist/**)"
              className="flex-1 rounded-lg border border-border bg-background px-2.5 py-1 text-xs"
            />
            <button
              type="button"
              disabled={!repo.trim() || !newIgnorePatterns.trim()}
              onClick={() => {
                const pats = newIgnorePatterns.split(",").map((s) => s.trim()).filter(Boolean);
                void createCapyReviewIgnorePath(apiKey, repo.trim(), pats)
                  .then(() => {
                    setNewIgnorePatterns("");
                    return listCapyReviewIgnorePaths(apiKey).then(setIgnorePaths);
                  })
                  .catch(onError);
              }}
              className="rounded-lg bg-emerald-600 px-3 py-1 text-xs font-medium text-white disabled:opacity-50"
            >
              Add Ignore
            </button>
          </div>
          {ignorePaths.map((ip) => (
            <div key={ip.id} className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1 text-[11px]">
              <span className="font-mono">
                {ip.repo || "*"}: {(ip.patterns || []).join(", ")}
              </span>
              <button
                type="button"
                onClick={() =>
                  void deleteCapyReviewIgnorePath(apiKey, ip.id)
                    .then(() => listCapyReviewIgnorePaths(apiKey).then(setIgnorePaths))
                    .catch(onError)
                }
                className="text-rose-500"
              >
                <Trash2Icon className="size-3" />
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. AUTOMATIONS TAB (Full Create + Batches + Runs + Webhook Rotate + Restore)
// ---------------------------------------------------------------------------

export function CapyAutomationsTab(props: {
  apiKey: string;
  projects: CapyProject[];
  onOpenThread: (threadId: string) => void;
  onError: (err: unknown) => void;
}) {
  const { apiKey, projects, onOpenThread, onError } = props;
  const [automations, setAutomations] = useState<CapyAutomation[]>([]);
  const [loading, setLoading] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [runs, setRuns] = useState<CapyAutomationRun[]>([]);
  const [batches, setBatches] = useState<Array<Record<string, unknown>>>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  const [newOpen, setNewOpen] = useState(false);
  const [newProj, setNewProj] = useState(projects[0]?.id ?? "");
  const [newName, setNewName] = useState("");
  const [newPrompt, setNewPrompt] = useState("");
  const [newCron, setNewCron] = useState("0 9 * * 1-5");
  const [newSize, setNewSize] = useState<CapyMachineSize>("medium");
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    setLoading(true);
    void listCapyAutomations(apiKey, ctrl.signal)
      .then((list) => {
        if (!ctrl.signal.aborted) setAutomations(list);
      })
      .catch(onError)
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [apiKey, onError]);

  const toggleExpand = async (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    setLoadingDetail(true);
    try {
      const [r, b] = await Promise.allSettled([
        listCapyAutomationRuns(apiKey, id),
        listCapyAutomationBatches(apiKey, id),
      ]);
      setRuns(r.status === "fulfilled" ? r.value : []);
      setBatches(b.status === "fulfilled" ? b.value : []);
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold">Automations ({automations.length})</h3>
          <button
            type="button"
            onClick={() => {
              if (!newProj && projects[0]) setNewProj(projects[0].id);
              setNewOpen(true);
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-500"
          >
            <PlusIcon className="size-3.5" /> New Automation
          </button>
        </div>

        {loading ? (
          <div className="text-xs text-muted-foreground">Loading automations…</div>
        ) : automations.length === 0 ? (
          <div className="rounded-xl border border-border/60 bg-card/40 p-6 text-center text-xs text-muted-foreground">
            No automations configured yet.
          </div>
        ) : (
          <div className="space-y-2">
            {automations.map((a) => {
              const expanded = expandedId === a.id;
              return (
                <div key={a.id} className="rounded-xl border border-border/70 bg-card/60 p-3.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => void toggleExpand(a.id)}
                      className="flex items-center gap-2 font-semibold"
                    >
                      {expanded ? <ChevronDownIcon className="size-3.5" /> : <ChevronRightIcon className="size-3.5" />}
                      <span>{a.name || a.title || a.id}</span>
                      {a.deleted ? (
                        <span className="rounded bg-rose-500/15 px-1.5 text-[10px] text-rose-500">Deleted</span>
                      ) : null}
                    </button>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {!a.deleted ? (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              void toggleCapyAutomation(apiKey, a.id, !a.enabled)
                                .then(() => listCapyAutomations(apiKey).then(setAutomations))
                                .catch(onError)
                            }
                            className={cn(
                              "rounded-md px-2 py-0.5 text-[11px] font-medium",
                              a.enabled ? "bg-emerald-500/15 text-emerald-500" : "bg-muted text-muted-foreground",
                            )}
                          >
                            {a.enabled ? "Enabled" : "Disabled"}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void triggerCapyAutomation(apiKey, a.id)
                                .then(() => {
                                  if (expanded) {
                                    return listCapyAutomationRuns(apiKey, a.id).then(setRuns);
                                  }
                                })
                                .catch(onError)
                            }
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-medium text-white hover:bg-emerald-500"
                          >
                            <PlayIcon className="size-2.5" /> Trigger
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void rotateCapyAutomationWebhook(apiKey, a.id)
                                .then(() => listCapyAutomations(apiKey).then(setAutomations))
                                .catch(onError)
                            }
                            className="rounded-md border border-border/70 px-2 py-0.5 text-[10.5px] text-muted-foreground hover:bg-accent"
                            title="Rotate webhook secret"
                          >
                            Rotate Hook
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteCapyAutomation(apiKey, a.id)
                                .then(() => listCapyAutomations(apiKey).then(setAutomations))
                                .catch(onError)
                            }
                            className="rounded-md p-1 text-rose-500 hover:bg-rose-500/10"
                            title="Delete automation"
                          >
                            <Trash2Icon className="size-3.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            void restoreCapyAutomation(apiKey, a.id)
                              .then(() => listCapyAutomations(apiKey).then(setAutomations))
                              .catch(onError)
                          }
                          className="inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-0.5 text-[11px] text-sky-500"
                        >
                          <RotateCcwIcon className="size-3" /> Restore
                        </button>
                      )}
                    </div>
                  </div>

                  {expanded ? (
                    <div className="mt-3 space-y-3 border-t border-border/50 pt-3 text-[11px]">
                      {loadingDetail ? (
                        <div className="text-muted-foreground">Loading runs &amp; batches…</div>
                      ) : (
                        <>
                          <div>
                            <div className="mb-1 font-semibold text-muted-foreground">Runs ({runs.length})</div>
                            {runs.length === 0 ? (
                              <div className="text-muted-foreground">No runs yet.</div>
                            ) : (
                              <div className="space-y-1">
                                {runs.map((run) => {
                                  const tid = run.jamId || run.threadId || null;
                                  const fail = run.failure || run.error || null;
                                  return (
                                    <div key={run.id} className="flex flex-wrap items-center justify-between gap-2 rounded bg-muted/40 px-2.5 py-1.5">
                                      <div className="flex flex-wrap items-center gap-2">
                                        <span className="font-mono">{run.id.slice(0, 12)}</span>
                                        <span className="capitalize text-muted-foreground">{run.status}</span>
                                        {fail ? <span className="max-w-[260px] truncate text-rose-500">{fail}</span> : null}
                                        {tid ? (
                                          <button
                                            type="button"
                                            onClick={() => onOpenThread(tid)}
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
                                            void cancelCapyAutomationRun(apiKey, a.id, run.id)
                                              .then(() => listCapyAutomationRuns(apiKey, a.id).then(setRuns))
                                              .catch(onError)
                                          }
                                          className="text-rose-500 hover:underline"
                                        >
                                          Cancel
                                        </button>
                                      ) : null}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>

                          {batches.length > 0 ? (
                            <div>
                              <div className="mb-1 font-semibold text-muted-foreground">Batches ({batches.length})</div>
                              <div className="space-y-1">
                                {batches.map((b, i) => {
                                  const bid = String(b.id || i);
                                  return (
                                    <div key={bid} className="flex items-center justify-between rounded bg-muted/40 px-2.5 py-1.5">
                                      <span className="font-mono">{bid.slice(0, 12)} · {String(b.status || "")}</span>
                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void flushCapyAutomationBatch(apiKey, a.id, bid)
                                              .then(() => listCapyAutomationBatches(apiKey, a.id).then(setBatches))
                                              .catch(onError)
                                          }
                                          className="text-emerald-500 hover:underline"
                                        >
                                          Flush
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void cancelCapyAutomationBatch(apiKey, a.id, bid)
                                              .then(() => listCapyAutomationBatches(apiKey, a.id).then(setBatches))
                                              .catch(onError)
                                          }
                                          className="text-rose-500 hover:underline"
                                        >
                                          Cancel
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ) : null}
                        </>
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {newOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-border bg-popover p-5 shadow-2xl">
            <h3 className="mb-3 text-sm font-semibold">Create Capy Automation</h3>
            <div className="space-y-2.5 text-xs">
              <select
                value={newProj}
                onChange={(e) => setNewProj(e.target.value)}
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              >
                <option value="">Select project (required)…</option>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name || p.repoName || p.id}</option>)}
              </select>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Automation name"
                className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCron}
                  onChange={(e) => setNewCron(e.target.value)}
                  placeholder="Cron (e.g. 0 9 * * 1-5)"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono"
                />
                <select
                  value={newSize}
                  onChange={(e) => setNewSize(e.target.value as CapyMachineSize)}
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 capitalize"
                >
                  {(["small", "medium", "large", "ultra", "hyper", "bigguy"] as const).map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
              <textarea
                rows={4}
                value={newPrompt}
                onChange={(e) => setNewPrompt(e.target.value)}
                placeholder="Recurring task prompt…"
                className="w-full rounded-lg border border-border bg-background p-2.5"
              />
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button type="button" onClick={() => setNewOpen(false)} className="rounded-lg border border-border px-3 py-1.5 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={creating || !newProj || !newName.trim() || !newPrompt.trim()}
                onClick={() => {
                  setCreating(true);
                  void createCapyAutomation(apiKey, {
                    projectId: newProj,
                    name: newName.trim(),
                    prompt: newPrompt.trim(),
                    triggers: newCron.trim()
                      ? [{ type: "schedule", cron: newCron.trim() }]
                      : [{ type: "manual" }],
                    machineSize: newSize,
                    enabled: true,
                  })
                    .then((created) => {
                      setAutomations((prev) => [created, ...prev]);
                      setNewOpen(false);
                      setNewName("");
                      setNewPrompt("");
                    })
                    .catch(onError)
                    .finally(() => setCreating(false));
                }}
                className="rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 6. VISUAL USAGE & ANALYTICS TAB (Balance + Spend Breakdown + Time-Series Chart)
// ---------------------------------------------------------------------------

export function CapyUsageTab(props: {
  apiKey: string;
  balance: CapyUsageBalance | null;
  onError: (err: unknown) => void;
}) {
  const { apiKey, balance, onError } = props;
  const [rangeDays, setRangeDays] = useState<7 | 30>(30);
  const [report, setReport] = useState<Record<string, unknown> | null>(null);
  const [series, setSeries] = useState<Array<{ start?: string | undefined; billedDollars?: number | undefined; llmDollars?: number | undefined; vmDollars?: number | undefined }>>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const ctrl = new AbortController();
    const to = new Date().toISOString();
    const from = new Date(Date.now() - rangeDays * 86_400_000).toISOString();
    setLoading(true);
    void Promise.allSettled([
      getCapyUsageReport(apiKey, { from, to, signal: ctrl.signal }),
      getCapyUsageSeries(apiKey, { from, to, granularity: "day", limit: 60, signal: ctrl.signal }),
    ]).then(([rRes, sRes]) => {
      if (ctrl.signal.aborted) return;
      if (rRes.status === "fulfilled") setReport(rRes.value);
      else onError(rRes.reason);
      if (sRes.status === "fulfilled") setSeries(sRes.value.items);
      setLoading(false);
    });
    return () => ctrl.abort();
  }, [apiKey, rangeDays, onError]);

  const totals = (report?.totals as Record<string, number> | undefined) ?? {};
  const tokens = (report?.tokens as Record<string, number> | undefined) ?? {};
  const modelRows = Array.isArray(report?.models)
    ? (report.models as Array<{ label?: string; model?: string; dollars?: number; unbilled?: boolean }>)
    : [];
  const maxDaySpend = Math.max(0.01, ...series.map((s) => Number(s.billedDollars ?? s.llmDollars ?? 0)));

  return (
    <div className="flex-1 overflow-y-auto p-5">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex items-center justify-between">
          <h3 className="flex items-center gap-2 text-sm font-semibold">
            <BarChart3Icon className="size-4 text-emerald-500" />
            Credits, Spend &amp; Usage Analytics
          </h3>
          <div className="flex gap-1 text-xs">
            {([7, 30] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setRangeDays(d)}
                className={cn(
                  "rounded-md px-2.5 py-1 font-medium",
                  rangeDays === d ? "bg-emerald-500/20 text-emerald-500" : "bg-muted/60 text-muted-foreground",
                )}
              >
                Last {d}d
              </button>
            ))}
          </div>
        </div>

        {/* Balance + Totals KPI Cards */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 p-3.5">
            <div className="text-[11px] text-muted-foreground">Remaining Balance</div>
            <div className="mt-1 font-mono text-lg font-bold text-emerald-500">
              {balance?.unlimited
                ? "Unlimited"
                : typeof balance?.remainingDollars === "number"
                  ? `$${balance.remainingDollars.toFixed(2)}`
                  : "—"}
            </div>
            {typeof balance?.usedDollars === "number" && typeof balance?.grantedDollars === "number" ? (
              <div className="mt-1 text-[10.5px] text-muted-foreground">
                Used ${balance.usedDollars.toFixed(2)} of ${balance.grantedDollars.toFixed(2)}
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-border/70 bg-card/60 p-3.5">
            <div className="text-[11px] text-muted-foreground">Billed ({rangeDays}d)</div>
            <div className="mt-1 font-mono text-lg font-bold">
              ${Number(totals.billedDollars ?? totals.totalDollars ?? 0).toFixed(2)}
            </div>
            <div className="mt-1 text-[10.5px] text-muted-foreground">
              LLM ${Number(totals.llmDollars ?? 0).toFixed(2)} · VM ${Number(totals.vmDollars ?? 0).toFixed(2)}
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-card/60 p-3.5">
            <div className="text-[11px] text-muted-foreground">Tokens ({rangeDays}d)</div>
            <div className="mt-1 font-mono text-lg font-bold">
              {((Number(tokens.inputTokens ?? 0) + Number(tokens.outputTokens ?? 0)) / 1_000_000).toFixed(2)}M
            </div>
            <div className="mt-1 text-[10.5px] text-muted-foreground">
              Cache read {(Number(tokens.cacheReadTokens ?? 0) / 1_000_000).toFixed(2)}M
            </div>
          </div>

          <div className="rounded-xl border border-border/70 bg-card/60 p-3.5">
            <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
              <CpuIcon className="size-3" /> Active Models
            </div>
            <div className="mt-1 font-mono text-lg font-bold">{modelRows.length}</div>
            <div className="mt-1 text-[10.5px] text-muted-foreground">
              Images ${Number(totals.imageDollars ?? 0).toFixed(2)}
            </div>
          </div>
        </div>

        {/* Daily Spend Bar Chart */}
        <div className="rounded-xl border border-border/70 bg-card/60 p-4">
          <div className="mb-3 text-xs font-semibold">Daily Billed Spend ({rangeDays}d)</div>
          {loading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">Loading usage series…</div>
          ) : series.length === 0 ? (
            <div className="py-8 text-center text-xs text-muted-foreground">No usage data in this window.</div>
          ) : (
            <div className="flex h-36 items-end gap-1 pt-2">
              {series.map((pt, idx) => {
                const v = Number(pt.billedDollars ?? pt.llmDollars ?? 0);
                const pct = Math.max(4, Math.round((v / maxDaySpend) * 100));
                const dayLabel = pt.start ? pt.start.slice(5, 10) : String(idx);
                return (
                  <div key={idx} className="group flex flex-1 flex-col items-center gap-1" title={`${dayLabel}: $${v.toFixed(2)}`}>
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-full min-w-[6px] rounded-t bg-emerald-500/75 transition-colors group-hover:bg-emerald-400"
                    />
                    <span className="hidden sm:block text-[9px] font-mono text-muted-foreground">
                      {series.length <= 14 || idx % 4 === 0 ? dayLabel : ""}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Per-Model Breakdown */}
        {modelRows.length > 0 ? (
          <div className="rounded-xl border border-border/70 bg-card/60 p-4">
            <div className="mb-2 text-xs font-semibold">Spend by Model</div>
            <div className="space-y-1.5 text-xs">
              {modelRows.map((m, idx) => (
                <div key={idx} className="flex items-center justify-between rounded bg-muted/40 px-3 py-1.5">
                  <span className="font-medium">
                    {m.label || m.model}
                    {m.unbilled ? (
                      <span className="ml-2 rounded bg-sky-500/15 px-1.5 py-0.2 text-[10px] text-sky-500">
                        subscription/BYOK
                      </span>
                    ) : null}
                  </span>
                  <span className="font-mono font-semibold">${Number(m.dollars ?? 0).toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
