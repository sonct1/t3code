import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CpuIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  SaveIcon,
  ShieldCheckIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { cn, newThreadId, randomUUID } from "../lib/utils";
import { useProjects } from "../state/entities";
import { useEnvironmentProviders } from "../state/environments";
import { EMPTY_SERVER_PROVIDERS } from "../state/server";
import { expandGroupFilterIds } from "./filterUtils";
import {
  clampLaneCap,
  clampSwarmMaxActive,
  DEFAULT_LANE_MAX_CONCURRENT,
  DEFAULT_SWARM_ORCHESTRATOR_CHARTER,
  DEFAULT_SWARM_VERIFIER_CHARTER,
  providerModelKey,
  resolveReasoningDescriptor,
  resolveSwarmEndpointModelSelection,
  SWARM_LANE_COLORS,
  SWARM_MAX_WORKERS_PRESETS,
  type SwarmContextRef,
  type SwarmEndpointConfig,
  type SwarmIsolationPolicy,
  type SwarmPreset,
  type SwarmRoom,
  type SwarmWorkerLaneConfig,
} from "./swarmEngine";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

function EndpointPickerRow({
  label,
  badge,
  endpoint,
  orchestratorEnvId,
  orchestratorProjectName,
  environments,
  providersByEnv,
  projects,
  onChange,
  accentClass,
}: {
  label: string;
  badge?: string;
  endpoint: SwarmEndpointConfig;
  orchestratorEnvId: string;
  orchestratorProjectName: string;
  environments: ReadonlyArray<{ id: string; label: string; connected: boolean }>;
  providersByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>;
  projects: ReturnType<typeof useProjects>;
  onChange: (next: SwarmEndpointConfig) => void;
  accentClass?: string;
}) {
  const effectiveEnvId = endpoint.environmentId || orchestratorEnvId;
  const providers =
    providersByEnv.get(effectiveEnvId as EnvironmentId) ?? EMPTY_SERVER_PROVIDERS;
  const selectableProviders = useMemo(() => {
    const enabled = providers.filter((p) => p.enabled && p.models.length > 0);
    return enabled.length > 0 ? enabled : providers;
  }, [providers]);

  const resolved = useMemo(
    () => resolveSwarmEndpointModelSelection(endpoint, providers),
    [endpoint, providers],
  );
  const selectedProvider =
    selectableProviders.find((p) => String(p.instanceId) === endpoint.providerInstanceId) ??
    resolved.resolvedProvider ??
    selectableProviders[0] ??
    null;
  const models = selectedProvider?.models ?? [];
  const selectedModel =
    models.find((m) => m.slug === endpoint.model) ?? resolved.resolvedModel ?? models[0] ?? null;
  const reasoningDesc = resolveReasoningDescriptor(selectedModel);

  const currentEffortValue = useMemo(() => {
    if (!reasoningDesc) return "";
    const explicit = endpoint.options?.find((o) => o.id === reasoningDesc.id);
    if (explicit) return String(explicit.value);
    if (endpoint.effortHint) {
      const target = endpoint.effortHint.toLowerCase();
      const match =
        reasoningDesc.options.find((c) => c.id.toLowerCase() === target) ??
        reasoningDesc.options.find((c) => c.label.toLowerCase() === target);
      if (match) return match.id;
    }
    return reasoningDesc.currentValue ?? reasoningDesc.options[0]?.id ?? "";
  }, [reasoningDesc, endpoint.options, endpoint.effortHint]);

  const isRemote = effectiveEnvId !== orchestratorEnvId;
  const remoteProjects = useMemo(
    () =>
      isRemote
        ? projects.filter((p) => String(p.environmentId) === effectiveEnvId)
        : [],
    [isRemote, projects, effectiveEnvId],
  );

  return (
    <div className={cn("rounded-lg border border-border/70 bg-muted/20 p-2.5 space-y-2", accentClass)}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-foreground">{label}</span>
        {badge ? (
          <span className="rounded-full bg-background/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/60">
            {badge}
          </span>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-4">
        <select
          value={effectiveEnvId}
          onChange={(e) => {
            const nextEnv = e.target.value;
            const nextProvs = providersByEnv.get(nextEnv as EnvironmentId) ?? [];
            const activeProv =
              nextProvs.find(
                (p) => p.enabled && String(p.instanceId) === endpoint.providerInstanceId,
              ) ??
              nextProvs.find((p) => p.enabled && p.models.length > 0) ??
              nextProvs[0];
            const nextModel =
              activeProv?.models.find((m) => m.slug === endpoint.model)?.slug ??
              activeProv?.models[0]?.slug ??
              endpoint.model;
            // Auto-match remote project by name if switching to a remote machine
            const matchedRemoteProj =
              nextEnv !== orchestratorEnvId
                ? projects.find(
                    (p) =>
                      String(p.environmentId) === nextEnv &&
                      p.title.toLowerCase() === orchestratorProjectName.toLowerCase(),
                  )
                : undefined;
            onChange({
              ...endpoint,
              environmentId: nextEnv === orchestratorEnvId ? undefined : nextEnv,
              projectId:
                nextEnv === orchestratorEnvId
                  ? undefined
                  : matchedRemoteProj
                    ? String(matchedRemoteProj.id)
                    : undefined,
              providerInstanceId: activeProv ? String(activeProv.instanceId) : endpoint.providerInstanceId,
              model: nextModel,
            });
          }}
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Target machine"
        >
          {environments.map((env) => (
            <option key={env.id} value={env.id}>
              {env.label}
              {env.id === orchestratorEnvId ? " (local)" : ""}
              {!env.connected ? " [offline]" : ""}
            </option>
          ))}
        </select>

        <select
          value={selectedProvider ? String(selectedProvider.instanceId) : endpoint.providerInstanceId}
          onChange={(e) => {
            const nextProvId = e.target.value;
            const nextProv = selectableProviders.find((p) => String(p.instanceId) === nextProvId);
            const firstModel = nextProv?.models[0]?.slug ?? "";
            onChange({
              ...endpoint,
              providerInstanceId: nextProvId,
              model: firstModel,
              options: undefined,
            });
          }}
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Provider / ACP adapter"
        >
          {selectableProviders.length === 0 ? (
            <option value={endpoint.providerInstanceId}>{endpoint.providerInstanceId}</option>
          ) : (
            selectableProviders.map((p) => (
              <option key={String(p.instanceId)} value={String(p.instanceId)}>
                {p.displayName ?? String(p.instanceId)}
              </option>
            ))
          )}
        </select>

        <select
          value={selectedModel?.slug ?? endpoint.model}
          onChange={(e) =>
            onChange({
              ...endpoint,
              model: e.target.value,
              options: undefined,
            })
          }
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Model"
        >
          {models.length === 0 ? (
            <option value={endpoint.model}>{endpoint.model || "(default)"}</option>
          ) : (
            models.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name || m.slug}
              </option>
            ))
          )}
        </select>

        {reasoningDesc ? (
          <select
            value={currentEffortValue}
            onChange={(e) => {
              const val = e.target.value;
              onChange({
                ...endpoint,
                effortHint: val,
                options: [{ id: reasoningDesc.id, value: val }],
              });
            }}
            className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
            title={reasoningDesc.label}
          >
            {reasoningDesc.options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {reasoningDesc.label}: {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center rounded border border-border/40 bg-background/40 px-2 py-1 text-[10.5px] text-muted-foreground">
            Default effort
          </div>
        )}
      </div>

      {isRemote ? (
        <div className="flex items-center gap-2 text-[10.5px]">
          <span className="shrink-0 text-muted-foreground">Remote project:</span>
          <select
            value={endpoint.projectId ?? ""}
            onChange={(e) =>
              onChange({
                ...endpoint,
                projectId: e.target.value || undefined,
              })
            }
            className="min-w-0 flex-1 rounded border border-border/70 bg-background px-2 py-0.5 text-[10.5px] focus:border-primary focus:outline-none"
          >
            <option value="">Auto-match by Git repo URL</option>
            {remoteProjects.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {p.title} ({p.workspaceRoot})
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

function WorkerLaneRow({
  lane,
  idx,
  total,
  orchestratorEnvId,
  orchestratorProjectName,
  environments,
  providersByEnv,
  projects,
  sharedCap,
  onChange,
  onMove,
  onRemove,
  onUpdateSharedCap,
}: {
  lane: SwarmWorkerLaneConfig;
  idx: number;
  total: number;
  orchestratorEnvId: string;
  orchestratorProjectName: string;
  environments: ReadonlyArray<{ id: string; label: string; connected: boolean }>;
  providersByEnv: ReadonlyMap<EnvironmentId, ReadonlyArray<ServerProvider>>;
  projects: ReturnType<typeof useProjects>;
  sharedCap: number | undefined;
  onChange: (next: SwarmWorkerLaneConfig) => void;
  onMove: (delta: -1 | 1) => void;
  onRemove: () => void;
  onUpdateSharedCap: (cap: number) => void;
}) {
  const effectiveEnvId = lane.environmentId || orchestratorEnvId;
  const providers =
    providersByEnv.get(effectiveEnvId as EnvironmentId) ?? EMPTY_SERVER_PROVIDERS;
  const selectableProviders = useMemo(() => {
    const enabled = providers.filter((p) => p.enabled && p.models.length > 0);
    return enabled.length > 0 ? enabled : providers;
  }, [providers]);

  const resolved = useMemo(
    () => resolveSwarmEndpointModelSelection(lane, providers),
    [lane, providers],
  );
  const selectedProvider =
    selectableProviders.find((p) => String(p.instanceId) === lane.providerInstanceId) ??
    resolved.resolvedProvider ??
    selectableProviders[0] ??
    null;
  const models = selectedProvider?.models ?? [];
  const selectedModel =
    models.find((m) => m.slug === lane.model) ?? resolved.resolvedModel ?? models[0] ?? null;
  const reasoningDesc = resolveReasoningDescriptor(selectedModel);

  const currentEffortValue = useMemo(() => {
    if (!reasoningDesc) return "";
    const explicit = lane.options?.find((o) => o.id === reasoningDesc.id);
    if (explicit) return String(explicit.value);
    if (lane.effortHint) {
      const target = lane.effortHint.toLowerCase();
      const match =
        reasoningDesc.options.find((c) => c.id.toLowerCase() === target) ??
        reasoningDesc.options.find((c) => c.label.toLowerCase() === target);
      if (match) return match.id;
    }
    return reasoningDesc.currentValue ?? reasoningDesc.options[0]?.id ?? "";
  }, [reasoningDesc, lane.options, lane.effortHint]);

  const isRemote = effectiveEnvId !== orchestratorEnvId;
  const remoteProjects = useMemo(
    () =>
      isRemote
        ? projects.filter((p) => String(p.environmentId) === effectiveEnvId)
        : [],
    [isRemote, projects, effectiveEnvId],
  );

  return (
    <div
      className={cn(
        "rounded-lg border p-2.5 space-y-2 transition-opacity",
        lane.enabled
          ? "border-border/75 bg-muted/20"
          : "border-border/40 bg-muted/10 opacity-60",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="checkbox"
          checked={lane.enabled}
          onChange={(e) => onChange({ ...lane, enabled: e.target.checked })}
          className="accent-sky-500"
          title="Enable lane in round-robin rotation"
        />
        <span
          className="size-2.5 shrink-0 rounded-full"
          style={{ backgroundColor: lane.color }}
        />
        <input
          type="text"
          value={lane.label}
          onChange={(e) => onChange({ ...lane, label: e.target.value })}
          placeholder="Lane label"
          className="w-36 rounded border border-border/70 bg-background px-2 py-0.5 text-[11.5px] font-medium focus:border-primary focus:outline-none"
        />

        {/* Per-lane concurrency cap */}
        <label className="inline-flex items-center gap-1 rounded border border-border/70 bg-background px-1.5 py-0.5 text-[10.5px]">
          <span className="text-muted-foreground">Cap:</span>
          <select
            value={lane.maxConcurrent}
            onChange={(e) => {
              const cap = clampLaneCap(Number(e.target.value));
              onChange({ ...lane, maxConcurrent: cap });
              if (lane.limitScope === "provider_model") {
                onUpdateSharedCap(cap);
              }
            }}
            className="bg-transparent font-semibold text-foreground focus:outline-none"
            title={
              lane.limitScope === "provider_model"
                ? `Max concurrent across all swarms for this provider+model${sharedCap ? ` (shared: ${sharedCap})` : ""}`
                : "Max concurrent on this machine's separate account"
            }
          >
            {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>

        {/* Access toggle: RW vs Read-Only */}
        <button
          type="button"
          onClick={() =>
            onChange({
              ...lane,
              access: lane.access === "read_only" ? "any" : "read_only",
            })
          }
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
            lane.access === "read_only"
              ? "border-amber-500/40 bg-amber-500/15 text-amber-400"
              : "border-emerald-500/35 bg-emerald-500/10 text-emerald-400",
          )}
          title={
            lane.access === "read_only"
              ? "Read-only research lane (used in Planning, excluded from code-editing Executing tasks)"
              : "Full worker lane (used in both Planning and Executing)"
          }
        >
          {lane.access === "read_only" ? "Read-Only" : "RW · Any"}
        </button>

        {/* Account Scope toggle (default shared per provider+model across machines) */}
        <button
          type="button"
          onClick={() =>
            onChange({
              ...lane,
              limitScope:
                lane.limitScope === "machine_provider_model"
                  ? "provider_model"
                  : "machine_provider_model",
            })
          }
          className={cn(
            "rounded-full border px-2 py-0.5 text-[10px] font-medium transition-colors",
            lane.limitScope === "machine_provider_model"
              ? "border-sky-500/40 bg-sky-500/15 text-sky-400"
              : "border-border/60 bg-background/60 text-muted-foreground hover:text-foreground",
          )}
          title={
            lane.limitScope === "machine_provider_model"
              ? "Separate account: cap tracked per (machine + provider + model)"
              : "Shared account (default): cap tracked per (provider + model) across all machines & swarms"
          }
        >
          {lane.limitScope === "machine_provider_model" ? "Separate acct" : "Shared cap"}
        </button>

        <div className="ml-auto flex items-center gap-0.5">
          <button
            type="button"
            disabled={idx === 0}
            onClick={() => onMove(-1)}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
            title="Move lane earlier in round-robin"
          >
            <ArrowUpIcon className="size-3" />
          </button>
          <button
            type="button"
            disabled={idx === total - 1}
            onClick={() => onMove(1)}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30"
            title="Move lane later in round-robin"
          >
            <ArrowDownIcon className="size-3" />
          </button>
          {total > 1 ? (
            <button
              type="button"
              onClick={onRemove}
              className="rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
              title="Remove lane"
            >
              <Trash2Icon className="size-3" />
            </button>
          ) : null}
        </div>
      </div>

      {/* Machine × Provider × Model × Effort */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-4">
        <select
          value={effectiveEnvId}
          onChange={(e) => {
            const nextEnv = e.target.value;
            const nextProvs = providersByEnv.get(nextEnv as EnvironmentId) ?? [];
            const activeProv =
              nextProvs.find(
                (p) => p.enabled && String(p.instanceId) === lane.providerInstanceId,
              ) ??
              nextProvs.find((p) => p.enabled && p.models.length > 0) ??
              nextProvs[0];
            const nextModel =
              activeProv?.models.find((m) => m.slug === lane.model)?.slug ??
              activeProv?.models[0]?.slug ??
              lane.model;
            const matchedRemoteProj =
              nextEnv !== orchestratorEnvId
                ? projects.find(
                    (p) =>
                      String(p.environmentId) === nextEnv &&
                      p.title.toLowerCase() === orchestratorProjectName.toLowerCase(),
                  )
                : undefined;
            const envLabel = environments.find((x) => x.id === nextEnv)?.label ?? "";
            const autoReadOnly = envLabel.toLowerCase().includes("lucky-fox")
              ? ("read_only" as const)
              : lane.access;
            onChange({
              ...lane,
              environmentId: nextEnv === orchestratorEnvId ? undefined : nextEnv,
              projectId:
                nextEnv === orchestratorEnvId
                  ? undefined
                  : matchedRemoteProj
                    ? String(matchedRemoteProj.id)
                    : undefined,
              providerInstanceId: activeProv ? String(activeProv.instanceId) : lane.providerInstanceId,
              model: nextModel,
              access: autoReadOnly,
            });
          }}
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Target machine"
        >
          {environments.map((env) => (
            <option key={env.id} value={env.id}>
              {env.label}
              {env.id === orchestratorEnvId ? " (local)" : ""}
              {!env.connected ? " [offline]" : ""}
            </option>
          ))}
        </select>

        <select
          value={selectedProvider ? String(selectedProvider.instanceId) : lane.providerInstanceId}
          onChange={(e) => {
            const nextProvId = e.target.value;
            const nextProv = selectableProviders.find((p) => String(p.instanceId) === nextProvId);
            const firstModel = nextProv?.models[0]?.slug ?? "";
            onChange({
              ...lane,
              providerInstanceId: nextProvId,
              model: firstModel,
              options: undefined,
            });
          }}
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Provider / ACP adapter"
        >
          {selectableProviders.length === 0 ? (
            <option value={lane.providerInstanceId}>{lane.providerInstanceId}</option>
          ) : (
            selectableProviders.map((p) => (
              <option key={String(p.instanceId)} value={String(p.instanceId)}>
                {p.displayName ?? String(p.instanceId)}
              </option>
            ))
          )}
        </select>

        <select
          value={selectedModel?.slug ?? lane.model}
          onChange={(e) =>
            onChange({
              ...lane,
              model: e.target.value,
              options: undefined,
            })
          }
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
          title="Model"
        >
          {models.length === 0 ? (
            <option value={lane.model}>{lane.model || "(default)"}</option>
          ) : (
            models.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name || m.slug}
              </option>
            ))
          )}
        </select>

        {reasoningDesc ? (
          <select
            value={currentEffortValue}
            onChange={(e) => {
              const val = e.target.value;
              onChange({
                ...lane,
                effortHint: val,
                options: [{ id: reasoningDesc.id, value: val }],
              });
            }}
            className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] focus:border-primary focus:outline-none"
            title={reasoningDesc.label}
          >
            {reasoningDesc.options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {reasoningDesc.label}: {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <div className="flex items-center rounded border border-border/40 bg-background/40 px-2 py-1 text-[10.5px] text-muted-foreground">
            Default effort
          </div>
        )}
      </div>

      {isRemote ? (
        <div className="flex items-center gap-2 text-[10.5px]">
          <span className="shrink-0 text-muted-foreground">Remote project:</span>
          <select
            value={lane.projectId ?? ""}
            onChange={(e) =>
              onChange({
                ...lane,
                projectId: e.target.value || undefined,
              })
            }
            className="min-w-0 flex-1 rounded border border-border/70 bg-background px-2 py-0.5 text-[10.5px] focus:border-primary focus:outline-none"
          >
            <option value="">Auto-match by Git repo URL</option>
            {remoteProjects.map((p) => (
              <option key={String(p.id)} value={String(p.id)}>
                {p.title} ({p.workspaceRoot})
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

export function SwarmLaunchModal() {
  const open = useCustomWorkspaceStore((s) => s.swarmLaunchModalOpen);
  const initialGroupId = useCustomWorkspaceStore((s) => s.swarmLaunchGroupId);
  const initialContextRefs = useCustomWorkspaceStore((s) => s.swarmLaunchContextRefs);
  const initialGroupNote = useCustomWorkspaceStore((s) => s.swarmLaunchGroupNote);
  const closeModal = useCustomWorkspaceStore((s) => s.closeSwarmLaunchModal);
  const presets = useCustomWorkspaceStore((s) => s.swarmPresets);
  const sharedLaneLimits = useCustomWorkspaceStore((s) => s.sharedSwarmLaneLimits);
  const saveSwarmPreset = useCustomWorkspaceStore((s) => s.saveSwarmPreset);
  const deleteSwarmPreset = useCustomWorkspaceStore((s) => s.deleteSwarmPreset);
  const setSharedSwarmLaneLimit = useCustomWorkspaceStore((s) => s.setSharedSwarmLaneLimit);
  const createSwarmRoom = useCustomWorkspaceStore((s) => s.createSwarmRoom);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const groupNotes = useCustomWorkspaceStore((s) => s.groupNotes);

  const { environments, allThreads } = useCustomThreadsData();
  const projects = useProjects();
  const providersByEnv = useEnvironmentProviders();

  const primaryEnv = useMemo(
    () => environments.find((e) => e.isPrimary) ?? environments.find((e) => e.connected) ?? environments[0] ?? null,
    [environments],
  );

  const [selectedEnvId, setSelectedEnvId] = useState<string>("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [includeGroupNote, setIncludeGroupNote] = useState<boolean>(true);
  const [selectedContextKeys, setSelectedContextKeys] = useState<Set<string>>(() => new Set());
  const [selectedPresetId, setSelectedPresetId] = useState<string>(presets[0]?.id ?? "");

  const [title, setTitle] = useState("");
  const [openingPrompt, setOpeningPrompt] = useState("");
  const [maxActiveWorkers, setMaxActiveWorkers] = useState<number>(4);
  const [orchestrator, setOrchestrator] = useState<SwarmEndpointConfig>(
    () => presets[0]?.orchestrator ?? { providerInstanceId: "antigravity", model: "gemini-4-neon", effortHint: "high" },
  );
  const [workerLanes, setWorkerLanes] = useState<SwarmWorkerLaneConfig[]>(
    () => presets[0]?.workerLanes ?? [],
  );
  const [verifierEnabled, setVerifierEnabled] = useState<boolean>(
    () => presets[0]?.verifierEnabled ?? true,
  );
  const [verifier, setVerifier] = useState<SwarmEndpointConfig>(
    () => presets[0]?.verifier ?? { providerInstanceId: "codex", model: "gpt-6.3-astra", effortHint: "medium" },
  );
  const [isolationPolicy, setIsolationPolicy] = useState<SwarmIsolationPolicy>("auto");
  const [quotaAutoScale, setQuotaAutoScale] = useState<boolean>(true);
  const [orchestratorCharter, setOrchestratorCharter] = useState(DEFAULT_SWARM_ORCHESTRATOR_CHARTER);
  const [verifierCharter, setVerifierCharter] = useState(DEFAULT_SWARM_VERIFIER_CHARTER);

  const [showAdvanced, setShowAdvanced] = useState(false);
  const [presetSaveName, setPresetSaveName] = useState("");
  const [showSavePreset, setShowSavePreset] = useState(false);

  const applyPreset = (preset: SwarmPreset) => {
    setSelectedPresetId(preset.id);
    setMaxActiveWorkers(clampSwarmMaxActive(preset.maxActiveWorkers));
    setOrchestrator({ ...preset.orchestrator });
    setWorkerLanes(
      preset.workerLanes.map((l) => {
        const pmKey = providerModelKey(l.providerInstanceId, l.model);
        const sharedCap =
          l.limitScope === "provider_model" ? sharedLaneLimits[pmKey] : undefined;
        return {
          ...l,
          maxConcurrent: clampLaneCap(sharedCap ?? l.maxConcurrent),
        };
      }),
    );
    setVerifierEnabled(preset.verifierEnabled);
    if (preset.verifier) setVerifier({ ...preset.verifier });
    setIsolationPolicy(preset.isolationPolicy);
    setQuotaAutoScale(preset.quotaAutoScale);
    setOrchestratorCharter(preset.orchestratorCharter);
    setVerifierCharter(preset.verifierCharter);
  };

  // Initialize state when modal opens
  useEffect(() => {
    if (!open) return;
    const defaultEnvId = primaryEnv?.id ?? "";
    setSelectedEnvId(defaultEnvId);
    const envProjects = projects.filter((p) => String(p.environmentId) === defaultEnvId);
    setSelectedProjectId(envProjects[0] ? String(envProjects[0].id) : "");
    setSelectedGroupId(initialGroupId ?? "");
    setIncludeGroupNote(true);
    setTitle("");
    setOpeningPrompt("");
    setShowSavePreset(false);
    setPresetSaveName("");

    const activePreset = presets.find((p) => p.id === selectedPresetId) ?? presets[0];
    if (activePreset) applyPreset(activePreset);

    if (initialContextRefs.length > 0) {
      setSelectedContextKeys(
        new Set(initialContextRefs.map((r) => `${r.environmentId}:${r.threadId}`)),
      );
    } else if (initialGroupId) {
      const expanded = expandGroupFilterIds([initialGroupId], groups);
      const keys = new Set<string>();
      for (const g of groups) {
        if (expanded.has(g.id)) {
          for (const k of g.memberThreadKeys) keys.add(k);
        }
      }
      setSelectedContextKeys(keys);
    } else {
      setSelectedContextKeys(new Set());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialGroupId]);

  const envProjects = useMemo(
    () => projects.filter((p) => String(p.environmentId) === selectedEnvId),
    [projects, selectedEnvId],
  );

  useEffect(() => {
    if (!open) return;
    if (envProjects.length > 0 && !envProjects.some((p) => String(p.id) === selectedProjectId)) {
      setSelectedProjectId(String(envProjects[0]!.id));
    }
  }, [open, envProjects, selectedProjectId]);

  const selectedProject = useMemo(
    () => envProjects.find((p) => String(p.id) === selectedProjectId) ?? envProjects[0] ?? null,
    [envProjects, selectedProjectId],
  );

  const groupCandidateThreads = useMemo(() => {
    if (!selectedGroupId) return [];
    const expanded = expandGroupFilterIds([selectedGroupId], groups);
    const memberKeys = new Set<string>();
    for (const g of groups) {
      if (expanded.has(g.id)) {
        for (const k of g.memberThreadKeys) memberKeys.add(k);
      }
    }
    return allThreads
      .filter((t) => !t.isDemo && t.status !== "archived" && memberKeys.has(t.key))
      .slice(0, 20);
  }, [selectedGroupId, groups, allThreads]);

  if (!open) return null;

  const handleAddLane = () => {
    const localProvs =
      providersByEnv.get(selectedEnvId as EnvironmentId) ?? EMPTY_SERVER_PROVIDERS;
    const enabled = localProvs.filter((p) => p.enabled && p.models.length > 0);
    const usedProvIds = new Set(workerLanes.map((l) => l.providerInstanceId));
    const freshProv =
      enabled.find((p) => !usedProvIds.has(String(p.instanceId))) ?? enabled[0] ?? null;
    const provId = freshProv ? String(freshProv.instanceId) : "opencode";
    const modelSlug = freshProv?.models[0]?.slug ?? "default";
    const idx = workerLanes.length;
    const sharedCap = sharedLaneLimits[providerModelKey(provId, modelSlug)];
    setWorkerLanes((prev) => [
      ...prev,
      {
        id: `lane-${randomUUID().slice(0, 6)}`,
        label: freshProv?.displayName ?? `Worker ${idx + 1}`,
        color: SWARM_LANE_COLORS[idx % SWARM_LANE_COLORS.length]!,
        providerInstanceId: provId,
        model: modelSlug,
        maxConcurrent: clampLaneCap(sharedCap ?? DEFAULT_LANE_MAX_CONCURRENT),
        access: "any",
        limitScope: "provider_model",
        enabled: true,
      },
    ]);
  };

  const handleSavePreset = () => {
    const name = presetSaveName.trim();
    if (!name) return;
    const existing = presets.find((p) => p.name.toLowerCase() === name.toLowerCase());
    const preset: SwarmPreset = {
      id: existing ? existing.id : `swarm-preset-${randomUUID().slice(0, 8)}`,
      name,
      description: `${maxActiveWorkers}w · ${workerLanes.filter((l) => l.enabled).length} lanes${verifierEnabled ? " + @verifier" : ""}`,
      orchestrator: { ...orchestrator },
      maxActiveWorkers: clampSwarmMaxActive(maxActiveWorkers),
      workerLanes: workerLanes.map((l) => ({ ...l })),
      verifierEnabled,
      verifier: verifierEnabled ? { ...verifier } : undefined,
      isolationPolicy,
      quotaAutoScale,
      orchestratorCharter,
      verifierCharter,
    };
    saveSwarmPreset(preset);
    setSelectedPresetId(preset.id);
    setShowSavePreset(false);
    setPresetSaveName("");
  };

  const handleLaunch = () => {
    if (!selectedEnvId || !selectedProject) return;
    const enabledLanes = workerLanes.filter((l) => l.enabled);
    if (enabledLanes.length === 0) return;

    const now = Date.now();
    const swarmId = `swarm-${randomUUID().slice(0, 8)}`;
    const orchThreadId = String(newThreadId());
    const orchThreadKey = `${selectedEnvId}:${orchThreadId}`;

    // Build attached context refs from explicit selection or initialContextRefs
    const refMap = new Map<string, SwarmContextRef>();
    for (const r of initialContextRefs) {
      const key = `${r.environmentId}:${r.threadId}`;
      if (selectedContextKeys.has(key)) refMap.set(key, r);
    }
    for (const t of groupCandidateThreads) {
      if (selectedContextKeys.has(t.key) && !refMap.has(t.key)) {
        refMap.set(t.key, {
          environmentId: t.environmentId,
          threadId: t.id,
          title: t.title,
        });
      }
    }

    const derivedTitle =
      title.trim() ||
      (openingPrompt.trim()
        ? openingPrompt.trim().slice(0, 56) + (openingPrompt.trim().length > 56 ? "…" : "")
        : `Swarm · ${selectedProject.title}`);

    const attachedNote =
      includeGroupNote && selectedGroupId
        ? (initialGroupNote ?? groupNotes[selectedGroupId] ?? undefined)
        : undefined;

    // Resolve orchestrator endpoint against live providers
    const orchProviders =
      providersByEnv.get((orchestrator.environmentId || selectedEnvId) as EnvironmentId) ??
      EMPTY_SERVER_PROVIDERS;
    const resolvedOrch = resolveSwarmEndpointModelSelection(orchestrator, orchProviders);

    const resolvedLanes = workerLanes.map((l) => {
      const envId = l.environmentId || selectedEnvId;
      const provs = providersByEnv.get(envId as EnvironmentId) ?? EMPTY_SERVER_PROVIDERS;
      const r = resolveSwarmEndpointModelSelection(l, provs);
      return {
        ...l,
        providerInstanceId: r.selection.instanceId,
        model: r.selection.model,
        options: r.selection.options?.map((o) => ({ id: o.id, value: o.value })),
      };
    });

    let resolvedVerifier = verifier;
    if (verifierEnabled && verifier) {
      const vEnvId = verifier.environmentId || selectedEnvId;
      const vProvs = providersByEnv.get(vEnvId as EnvironmentId) ?? EMPTY_SERVER_PROVIDERS;
      const r = resolveSwarmEndpointModelSelection(verifier, vProvs);
      resolvedVerifier = {
        ...verifier,
        providerInstanceId: r.selection.instanceId,
        model: r.selection.model,
        options: r.selection.options?.map((o) => ({ id: o.id, value: o.value })),
      };
    }

    const room: SwarmRoom = {
      id: swarmId,
      title: derivedTitle,
      environmentId: selectedEnvId,
      projectId: String(selectedProject.id),
      projectName: selectedProject.title,
      projectCwd: selectedProject.workspaceRoot ?? null,
      groupId: selectedGroupId || null,
      presetId: selectedPresetId || "custom",
      phase: "planning",
      orchestrator: {
        ...orchestrator,
        environmentId: undefined,
        providerInstanceId: resolvedOrch.selection.instanceId,
        model: resolvedOrch.selection.model,
        options: resolvedOrch.selection.options?.map((o) => ({ id: o.id, value: o.value })),
      },
      orchestratorThreadId: orchThreadId,
      orchestratorThreadKey: orchThreadKey,
      orchestratorCreated: false,
      maxActiveWorkers: clampSwarmMaxActive(maxActiveWorkers),
      workerLanes: resolvedLanes,
      verifierEnabled,
      verifier: verifierEnabled ? resolvedVerifier : undefined,
      isolationPolicy,
      quotaAutoScale,
      orchestratorCharter,
      verifierCharter,
      attachedContextRefs: Array.from(refMap.values()),
      attachedGroupNote: attachedNote,
      pendingOpeningPrompt: openingPrompt.trim() || undefined,
      rotationCursor: 0,
      createdAtMs: now,
      updatedAtMs: now,
    };

    createSwarmRoom(room);
  };

  const enabledLaneCount = workerLanes.filter((l) => l.enabled).length;
  const totalLaneCapacity = workerLanes
    .filter((l) => l.enabled)
    .reduce((sum, l) => sum + l.maxConcurrent, 0);

  const modal = (
    <div
      className="fixed inset-0 z-[9996] flex items-center justify-center bg-black/55 p-3 sm:p-4 backdrop-blur-xs"
      onClick={closeModal}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <WorkflowIcon className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold">Launch Agent Swarm</h2>
              <p className="text-[11px] text-muted-foreground">
                Starts in Planning mode (brainstorm + read-only research workers) → approve to execute
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
          {/* Preset Bar */}
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border/70 bg-muted/20 p-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">Preset:</span>
            <select
              value={selectedPresetId}
              onChange={(e) => {
                const p = presets.find((x) => x.id === e.target.value);
                if (p) applyPreset(p);
              }}
              className="min-w-44 flex-1 rounded-md border border-border bg-background px-2 py-1 text-xs font-medium focus:border-primary focus:outline-none"
            >
              {presets.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                setShowSavePreset((v) => !v);
                setPresetSaveName(
                  presets.find((p) => p.id === selectedPresetId)?.name ?? "",
                );
              }}
              className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
            >
              <SaveIcon className="size-3" />
              Save Preset
            </button>
            {presets.length > 1 ? (
              <button
                type="button"
                onClick={() => {
                  deleteSwarmPreset(selectedPresetId);
                  const next = presets.find((p) => p.id !== selectedPresetId);
                  if (next) applyPreset(next);
                }}
                className="rounded-md border border-border bg-background p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                title="Delete current preset"
              >
                <Trash2Icon className="size-3.5" />
              </button>
            ) : null}

            {showSavePreset ? (
              <div className="mt-1 flex w-full items-center gap-2">
                <input
                  type="text"
                  value={presetSaveName}
                  onChange={(e) => setPresetSaveName(e.target.value)}
                  placeholder="Preset name (existing name overwrites)"
                  className="flex-1 rounded border border-border bg-background px-2 py-1 text-xs focus:border-primary focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleSavePreset}
                  disabled={!presetSaveName.trim()}
                  className="rounded bg-sky-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                >
                  Save
                </button>
              </div>
            ) : null}
          </div>

          {/* Title, Environment, Project, Group */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">Swarm title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Auth refactor & test suite"
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">Group (optional)</label>
              <select
                value={selectedGroupId}
                onChange={(e) => {
                  const gid = e.target.value;
                  setSelectedGroupId(gid);
                  if (gid) {
                    const expanded = expandGroupFilterIds([gid], groups);
                    const keys = new Set<string>();
                    for (const g of groups) {
                      if (expanded.has(g.id)) {
                        for (const k of g.memberThreadKeys) keys.add(k);
                      }
                    }
                    setSelectedContextKeys(keys);
                  } else {
                    setSelectedContextKeys(new Set());
                  }
                }}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
              >
                <option value="">No group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.parentGroupId ? "↳ " : ""}
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                <MonitorIcon className="size-3" />
                Orchestrator machine
              </label>
              <select
                value={selectedEnvId}
                onChange={(e) => setSelectedEnvId(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
              >
                {environments.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.label}
                    {env.isPrimary ? " (primary)" : ""}
                    {!env.connected ? " [offline]" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] font-medium text-muted-foreground">Workspace project</label>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-xs focus:border-primary focus:outline-none"
              >
                {envProjects.length === 0 ? (
                  <option value="">No projects on selected machine</option>
                ) : (
                  envProjects.map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {p.title} ({p.workspaceRoot})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {/* Opening Brainstorm Prompt */}
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-muted-foreground">
              Opening brainstorm / goal (optional — leave blank to chat directly in Planning mode)
            </label>
            <textarea
              rows={3}
              value={openingPrompt}
              onChange={(e) => setOpeningPrompt(e.target.value)}
              placeholder="Describe the goal, architecture questions, or research tracks you want to plan with the Orchestrator..."
              className="w-full rounded-lg border border-border bg-background px-2.5 py-2 text-xs leading-relaxed focus:border-primary focus:outline-none"
            />
          </div>

          {/* Concurrency Cap & Orchestrator */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <CpuIcon className="size-3.5 text-sky-400" />
                Orchestrator & Concurrency Budget
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-muted-foreground">Max active workers:</span>
                {SWARM_MAX_WORKERS_PRESETS.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMaxActiveWorkers(n)}
                    className={cn(
                      "rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors",
                      maxActiveWorkers === n
                        ? "border-sky-500 bg-sky-500/20 text-sky-400"
                        : "border-border bg-background text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {n}
                  </button>
                ))}
                <select
                  value={maxActiveWorkers}
                  onChange={(e) => setMaxActiveWorkers(clampSwarmMaxActive(Number(e.target.value)))}
                  className="rounded-md border border-border bg-background px-1.5 py-0.5 text-[11px] font-medium"
                  title="Custom max active workers (1–8)"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n}w
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <EndpointPickerRow
              label="Orchestrator (Delegate-Only Coordinator)"
              badge="Always starts in Planning"
              endpoint={{ ...orchestrator, environmentId: undefined }}
              orchestratorEnvId={selectedEnvId}
              orchestratorProjectName={selectedProject?.title ?? ""}
              environments={environments.filter((e) => e.id === selectedEnvId)}
              providersByEnv={providersByEnv}
              projects={projects}
              onChange={(next) => setOrchestrator({ ...next, environmentId: undefined })}
              accentClass="border-sky-500/35 bg-sky-500/[0.04]"
            />
          </div>

          {/* Worker Pool Lanes */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-foreground">
                <SparklesIcon className="size-3.5 text-emerald-400" />
                Worker Pool Lanes (Round-Robin · {enabledLaneCount} active · {totalLaneCapacity} total lane slots)
              </div>
              <button
                type="button"
                onClick={handleAddLane}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
              >
                <PlusIcon className="size-3" />
                Add Lane
              </button>
            </div>

            <div className="space-y-2">
              {workerLanes.map((lane, idx) => (
                <WorkerLaneRow
                  key={lane.id}
                  lane={lane}
                  idx={idx}
                  total={workerLanes.length}
                  orchestratorEnvId={selectedEnvId}
                  orchestratorProjectName={selectedProject?.title ?? ""}
                  environments={environments}
                  providersByEnv={providersByEnv}
                  projects={projects}
                  sharedCap={
                    sharedLaneLimits[providerModelKey(lane.providerInstanceId, lane.model)]
                  }
                  onChange={(next) =>
                    setWorkerLanes((prev) => prev.map((x) => (x.id === lane.id ? next : x)))
                  }
                  onMove={(delta) =>
                    setWorkerLanes((prev) => {
                      const nextIdx = idx + delta;
                      if (nextIdx < 0 || nextIdx >= prev.length) return prev;
                      const copy = [...prev];
                      const tmp = copy[idx]!;
                      copy[idx] = copy[nextIdx]!;
                      copy[nextIdx] = tmp;
                      return copy;
                    })
                  }
                  onRemove={() =>
                    setWorkerLanes((prev) => prev.filter((x) => x.id !== lane.id))
                  }
                  onUpdateSharedCap={(cap) =>
                    setSharedSwarmLaneLimit(lane.providerInstanceId, lane.model, cap)
                  }
                />
              ))}
            </div>
          </div>

          {/* Dedicated @verifier Role */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="inline-flex cursor-pointer items-center gap-2 font-semibold text-foreground">
                <input
                  type="checkbox"
                  checked={verifierEnabled}
                  onChange={(e) => setVerifierEnabled(e.target.checked)}
                  className="accent-violet-500"
                />
                <ShieldCheckIcon className="size-3.5 text-violet-400" />
                Dedicated `@verifier` Role
              </label>
              <span className="text-[10.5px] text-muted-foreground">
                Pinned reviewer for diffs, tests & sign-off
              </span>
            </div>
            {verifierEnabled ? (
              <EndpointPickerRow
                label="Verifier Endpoint (can run on local or remote machine)"
                badge="@verifier"
                endpoint={verifier}
                orchestratorEnvId={selectedEnvId}
                orchestratorProjectName={selectedProject?.title ?? ""}
                environments={environments}
                providersByEnv={providersByEnv}
                projects={projects}
                onChange={setVerifier}
                accentClass="border-violet-500/35 bg-violet-500/[0.04]"
              />
            ) : null}
          </div>

          {/* Attached Group Context */}
          {selectedGroupId && groupCandidateThreads.length > 0 ? (
            <div className="space-y-1.5 rounded-xl border border-border/70 bg-muted/15 p-2.5">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold">
                  <LayersIcon className="size-3 text-primary" />
                  Attached Group Context ({selectedContextKeys.size}/{groupCandidateThreads.length} threads)
                </span>
                <label className="inline-flex items-center gap-1.5 text-[10.5px] text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={includeGroupNote}
                    onChange={(e) => setIncludeGroupNote(e.target.checked)}
                    className="accent-primary"
                  />
                  Include group note
                </label>
              </div>
              <div className="flex max-h-24 flex-wrap gap-1 overflow-y-auto">
                {groupCandidateThreads.map((t) => {
                  const checked = selectedContextKeys.has(t.key);
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() =>
                        setSelectedContextKeys((prev) => {
                          const next = new Set(prev);
                          if (next.has(t.key)) next.delete(t.key);
                          else next.add(t.key);
                          return next;
                        })
                      }
                      className={cn(
                        "rounded-full border px-2 py-0.5 text-[10.5px] transition-colors",
                        checked
                          ? "border-primary/50 bg-primary/15 text-foreground"
                          : "border-border/60 bg-background/60 text-muted-foreground",
                      )}
                    >
                      {checked ? "✓ " : ""}
                      {t.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* Advanced Charters & Policies */}
          <div className="rounded-xl border border-border/60 bg-muted/10">
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              className="flex w-full items-center justify-between px-3 py-2 text-[11px] font-semibold text-muted-foreground hover:text-foreground"
            >
              <span className="inline-flex items-center gap-1.5">
                <SlidersHorizontalIcon className="size-3" />
                Isolation, Quota Auto-Scale & Charters
              </span>
              {showAdvanced ? (
                <ChevronDownIcon className="size-3.5" />
              ) : (
                <ChevronRightIcon className="size-3.5" />
              )}
            </button>
            {showAdvanced ? (
              <div className="space-y-3 border-t border-border/50 px-3 py-2.5">
                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-1.5 text-[11px]">
                    <span className="text-muted-foreground">Isolation:</span>
                    <select
                      value={isolationPolicy}
                      onChange={(e) => setIsolationPolicy(e.target.value as SwarmIsolationPolicy)}
                      className="rounded border border-border bg-background px-2 py-0.5 text-[11px]"
                    >
                      <option value="auto">Auto (worktree for edits, shared for research)</option>
                      <option value="always_worktree">Always worktree</option>
                      <option value="always_shared">Always shared</option>
                    </select>
                  </label>
                  <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px]">
                    <input
                      type="checkbox"
                      checked={quotaAutoScale}
                      onChange={(e) => setQuotaAutoScale(e.target.checked)}
                      className="accent-sky-500"
                    />
                    Quota-aware auto-scale (skip locked &lt;10%, throttle low/over-pace to 1)
                  </label>
                </div>

                <div className="space-y-1">
                  <label className="text-[10.5px] font-medium text-muted-foreground">
                    Orchestrator Delegate-Only Charter
                  </label>
                  <textarea
                    rows={4}
                    value={orchestratorCharter}
                    onChange={(e) => setOrchestratorCharter(e.target.value)}
                    className="w-full rounded border border-border bg-background p-2 font-mono text-[10.5px] focus:border-primary focus:outline-none"
                  />
                </div>
                {verifierEnabled ? (
                  <div className="space-y-1">
                    <label className="text-[10.5px] font-medium text-muted-foreground">
                      Verifier Charter
                    </label>
                    <textarea
                      rows={2}
                      value={verifierCharter}
                      onChange={(e) => setVerifierCharter(e.target.value)}
                      className="w-full rounded border border-border bg-background p-2 font-mono text-[10.5px] focus:border-primary focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 border-t border-border bg-secondary/25 px-4 py-2.5">
          <div className="text-[11px] text-muted-foreground">
            Per-swarm cap <strong className="text-foreground">{maxActiveWorkers}w</strong> ·{" "}
            {enabledLaneCount} active {enabledLaneCount === 1 ? "lane" : "lanes"} · Native{" "}
            <code className="rounded bg-muted px-1 py-0.5 text-[10px]">delegate_task</code>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedProject || enabledLaneCount === 0}
              onClick={handleLaunch}
              className="inline-flex items-center gap-1.5 rounded-md bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <WorkflowIcon className="size-3.5" />
              Launch Swarm (Planning)
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modal, document.body) : modal;
}
