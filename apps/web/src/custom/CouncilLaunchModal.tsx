import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ServerProvider } from "@t3tools/contracts";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CrownIcon,
  LayersIcon,
  MonitorIcon,
  PlusIcon,
  SaveIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";

import { cn, newThreadId, randomUUID } from "../lib/utils";
import { useProjects } from "../state/entities";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../state/server";
import {
  COUNCIL_SEAT_COLORS,
  DEFAULT_ADVISOR_CHARTER,
  DEFAULT_CHAIRMAN_CHARTER,
  DEFAULT_PREFERRED_SUBAGENTS,
  resolveReasoningDescriptor,
  resolveSeatModelSelection,
  sanitizeSeatHandle,
  type CouncilContextRef,
  type CouncilCycle,
  type CouncilPreset,
  type CouncilRoom,
  type CouncilSeatBinding,
  type CouncilSeatConfig,
} from "./councilEngine";
import { expandGroupFilterIds } from "./filterUtils";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useCustomWorkspaceStore } from "./workspaceStore";

function SeatConfigRow({
  seat,
  providers,
  canRemove,
  onChange,
  onRemove,
}: {
  seat: CouncilSeatConfig;
  providers: readonly ServerProvider[];
  canRemove: boolean;
  onChange: (next: CouncilSeatConfig) => void;
  onRemove: () => void;
}) {
  const selectableProviders = useMemo(() => {
    const enabled = providers.filter((p) => p.enabled && p.models.length > 0);
    return enabled.length > 0 ? enabled : providers;
  }, [providers]);

  const resolved = useMemo(
    () => resolveSeatModelSelection(seat, providers),
    [seat, providers],
  );

  const selectedProvider =
    selectableProviders.find((p) => String(p.instanceId) === seat.providerInstanceId) ??
    resolved.resolvedProvider ??
    selectableProviders[0] ??
    null;

  const models = selectedProvider?.models ?? [];
  const selectedModel =
    models.find((m) => m.slug === seat.model) ??
    resolved.resolvedModel ??
    models[0] ??
    null;

  const reasoningDesc = resolveReasoningDescriptor(selectedModel);
  const currentEffortValue = useMemo(() => {
    if (!reasoningDesc) return "";
    const explicit = seat.options?.find((o) => o.id === reasoningDesc.id);
    if (explicit) return String(explicit.value);
    if (seat.effortHint) {
      const target = seat.effortHint.toLowerCase();
      const match =
        reasoningDesc.options.find((c) => c.id.toLowerCase() === target) ??
        reasoningDesc.options.find((c) => c.label.toLowerCase() === target);
      if (match) return match.id;
    }
    return reasoningDesc.currentValue ?? reasoningDesc.options[0]?.id ?? "";
  }, [reasoningDesc, seat.options, seat.effortHint]);

  return (
    <div
      className={cn(
        "rounded-lg border p-2.5 space-y-2",
        seat.role === "chairman"
          ? "border-violet-500/35 bg-violet-500/[0.05]"
          : "border-border/70 bg-muted/20",
      )}
    >
      <div className="flex flex-wrap items-center gap-2">
        <span
          className="inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white"
          style={{ backgroundColor: seat.color }}
        >
          {seat.role === "chairman" ? (
            <CrownIcon className="size-3" />
          ) : (
            seat.name.slice(0, 1).toUpperCase()
          )}
        </span>

        <input
          type="text"
          value={seat.name}
          onChange={(e) => onChange({ ...seat, name: e.target.value })}
          placeholder="Seat name"
          className="w-28 rounded border border-border/70 bg-background px-2 py-1 text-[11px] font-medium text-foreground focus:border-primary focus:outline-none"
        />

        <div className="flex items-center rounded border border-border/70 bg-background px-1.5 py-1 text-[11px] text-muted-foreground">
          <span>@</span>
          <input
            type="text"
            value={seat.handle}
            onChange={(e) =>
              onChange({ ...seat, handle: sanitizeSeatHandle(e.target.value, seat.handle) })
            }
            placeholder="handle"
            className="w-18 bg-transparent text-[11px] text-foreground focus:outline-none"
          />
        </div>

        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-medium",
            seat.role === "chairman"
              ? "bg-violet-500/20 text-violet-400"
              : "bg-sky-500/15 text-sky-400",
          )}
        >
          {seat.role === "chairman" ? "Chairman" : "Advisor"}
        </span>

        <div className="flex items-center gap-1 ml-auto">
          {COUNCIL_SEAT_COLORS.slice(0, 6).map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => onChange({ ...seat, color: c })}
              className={cn(
                "size-3.5 rounded-full border transition-transform",
                seat.color === c ? "scale-125 border-foreground" : "border-transparent opacity-70 hover:opacity-100",
              )}
              style={{ backgroundColor: c }}
              title={`Color ${c}`}
            />
          ))}
          {canRemove ? (
            <button
              type="button"
              onClick={onRemove}
              className="ml-1 rounded p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
              title="Remove seat"
            >
              <Trash2Icon className="size-3.5" />
            </button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
        {/* Provider picker */}
        <select
          value={String(selectedProvider?.instanceId ?? seat.providerInstanceId)}
          onChange={(e) => {
            const nextInst = e.target.value;
            const prov = selectableProviders.find((p) => String(p.instanceId) === nextInst);
            const defaultModel = prov?.models.find((m) => m.isDefault) ?? prov?.models[0];
            onChange({
              ...seat,
              providerInstanceId: nextInst,
              model: defaultModel?.slug ?? seat.model,
              options: undefined,
            });
          }}
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] text-foreground focus:border-primary focus:outline-none"
          aria-label="Provider"
        >
          {selectableProviders.length === 0 ? (
            <option value={seat.providerInstanceId}>{seat.providerInstanceId}</option>
          ) : (
            selectableProviders.map((p) => (
              <option key={String(p.instanceId)} value={String(p.instanceId)}>
                {p.displayName ?? String(p.instanceId)} ({String(p.driver)})
              </option>
            ))
          )}
        </select>

        {/* Model picker */}
        <select
          value={selectedModel?.slug ?? seat.model}
          onChange={(e) =>
            onChange({
              ...seat,
              model: e.target.value,
              options: undefined,
            })
          }
          className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] text-foreground focus:border-primary focus:outline-none"
          aria-label="Model"
        >
          {models.length === 0 ? (
            <option value={seat.model}>{seat.model}</option>
          ) : (
            models.map((m) => (
              <option key={m.slug} value={m.slug}>
                {m.name} ({m.slug})
              </option>
            ))
          )}
        </select>

        {/* Reasoning / Effort picker (dynamically read from live optionDescriptors) */}
        {reasoningDesc ? (
          <select
            value={currentEffortValue}
            onChange={(e) => {
              const val = e.target.value;
              const otherOpts = (seat.options ?? []).filter((o) => o.id !== reasoningDesc.id);
              onChange({
                ...seat,
                effortHint: val,
                options: [...otherOpts, { id: reasoningDesc.id, value: val }],
              });
            }}
            className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] text-foreground focus:border-primary focus:outline-none"
            aria-label={reasoningDesc.label}
          >
            {reasoningDesc.options.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {reasoningDesc.label}: {opt.label}
              </option>
            ))}
          </select>
        ) : (
          <select
            value={seat.effortHint ?? "medium"}
            onChange={(e) => onChange({ ...seat, effortHint: e.target.value })}
            className="rounded border border-border/70 bg-background px-2 py-1 text-[11px] text-muted-foreground focus:border-primary focus:outline-none"
            aria-label="Effort hint"
          >
            <option value="low">Effort: Low</option>
            <option value="medium">Effort: Medium</option>
            <option value="high">Effort: High</option>
            <option value="xhigh">Effort: Extra High</option>
          </select>
        )}
      </div>

      <input
        type="text"
        value={seat.persona ?? ""}
        onChange={(e) => onChange({ ...seat, persona: e.target.value || undefined })}
        placeholder="Optional advisor lens / focus (e.g., Systems & first-principles)"
        className="w-full rounded border border-border/50 bg-background/70 px-2 py-1 text-[11px] text-foreground placeholder:text-muted-foreground/70 focus:border-primary focus:outline-none"
      />
    </div>
  );
}

export function CouncilLaunchModal() {
  const isOpen = useCustomWorkspaceStore((s) => s.councilLaunchModalOpen);
  const preselectedGroupId = useCustomWorkspaceStore((s) => s.councilLaunchGroupId);
  const preselectedContextRefs = useCustomWorkspaceStore((s) => s.councilLaunchContextRefs);
  const preselectedGroupNote = useCustomWorkspaceStore((s) => s.councilLaunchGroupNote);
  const closeModal = useCustomWorkspaceStore((s) => s.closeCouncilLaunchModal);
  const councilPresets = useCustomWorkspaceStore((s) => s.councilPresets);
  const saveCouncilPreset = useCustomWorkspaceStore((s) => s.saveCouncilPreset);
  const deleteCouncilPreset = useCustomWorkspaceStore((s) => s.deleteCouncilPreset);
  const createCouncilRoom = useCustomWorkspaceStore((s) => s.createCouncilRoom);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const groupNotes = useCustomWorkspaceStore((s) => s.groupNotes);

  const { environments, allThreads, groupOfThread } = useCustomThreadsData();
  const allProjects = useProjects();

  const realEnvironments = useMemo(
    () => environments.filter((e) => !e.isDemo),
    [environments],
  );

  const [selectedEnvId, setSelectedEnvId] = useState<string>("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [selectedGroupId, setSelectedGroupId] = useState<string>("");
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    councilPresets[0]?.id ?? "preset-core-advisory",
  );
  const [title, setTitle] = useState("");
  const [openingPrompt, setOpeningPrompt] = useState("");
  const [includeGroupNote, setIncludeGroupNote] = useState(true);
  const [checkedContextKeys, setCheckedContextKeys] = useState<Set<string>>(new Set());

  // Editable roster draft (cloned from selected preset)
  const [rosterExpanded, setRosterExpanded] = useState(false);
  const [chartersExpanded, setChartersExpanded] = useState(false);
  const [draftSeats, setDraftSeats] = useState<CouncilSeatConfig[]>(
    () => councilPresets[0]?.seats.map((s) => ({ ...s })) ?? [],
  );
  const [maxCritiqueRounds, setMaxCritiqueRounds] = useState<number>(
    councilPresets[0]?.maxCritiqueRounds ?? 2,
  );
  const [chairmanEnabled, setChairmanEnabled] = useState<boolean>(
    councilPresets[0]?.chairmanEnabled ?? true,
  );
  const [preferredSubagents, setPreferredSubagents] = useState<string>(
    councilPresets[0]?.preferredSubagents ?? DEFAULT_PREFERRED_SUBAGENTS,
  );
  const [advisorCharter, setAdvisorCharter] = useState<string>(
    councilPresets[0]?.advisorCharter ?? DEFAULT_ADVISOR_CHARTER,
  );
  const [chairmanCharter, setChairmanCharter] = useState<string>(
    councilPresets[0]?.chairmanCharter ?? DEFAULT_CHAIRMAN_CHARTER,
  );
  const [presetNameInput, setPresetNameInput] = useState<string>(
    councilPresets[0]?.name ?? "Core Advisory Council",
  );
  const [presetSavedFlash, setPresetSavedFlash] = useState(false);

  // Sync draft when modal opens
  useEffect(() => {
    if (!isOpen) return;
    const defaultEnv =
      realEnvironments.find((e) => e.isPrimary && e.connected) ??
      realEnvironments.find((e) => e.connected) ??
      realEnvironments[0];
    const nextEnvId = defaultEnv?.id ?? "";
    setSelectedEnvId(nextEnvId);
    const envProjects = allProjects.filter((p) => String(p.environmentId) === nextEnvId);
    setSelectedProjectId(envProjects[0] ? String(envProjects[0].id) : "");
    setSelectedGroupId(preselectedGroupId ?? "");
    setTitle("");
    setOpeningPrompt("");
    setIncludeGroupNote(true);
    setRosterExpanded(false);
    setChartersExpanded(false);
    setPresetSavedFlash(false);

    const preset =
      councilPresets.find((p) => p.id === selectedPresetId) ?? councilPresets[0];
    if (preset) {
      setSelectedPresetId(preset.id);
      setDraftSeats(preset.seats.map((s) => ({ ...s })));
      setMaxCritiqueRounds(preset.maxCritiqueRounds);
      setChairmanEnabled(preset.chairmanEnabled);
      setPreferredSubagents(preset.preferredSubagents);
      setAdvisorCharter(preset.advisorCharter);
      setChairmanCharter(preset.chairmanCharter);
      setPresetNameInput(preset.name);
    }

    if (preselectedContextRefs.length > 0) {
      setCheckedContextKeys(
        new Set(preselectedContextRefs.map((r) => `${r.environmentId}:${r.threadId}`)),
      );
    } else if (preselectedGroupId) {
      const allowed = new Set(expandGroupFilterIds([preselectedGroupId], groups));
      const groupActive = allThreads
        .filter(
          (t) =>
            !t.isDemo &&
            t.status !== "archived" &&
            t.status !== "settled" &&
            allowed.has(groupOfThread.get(t.key) ?? ""),
        )
        .slice(0, 6);
      setCheckedContextKeys(new Set(groupActive.map((t) => t.key)));
    } else {
      setCheckedContextKeys(new Set());
    }
  }, [isOpen]);

  const envProjects = useMemo(
    () => allProjects.filter((p) => String(p.environmentId) === selectedEnvId),
    [allProjects, selectedEnvId],
  );

  useEffect(() => {
    if (!isOpen) return;
    if (
      selectedProjectId &&
      envProjects.some((p) => String(p.id) === selectedProjectId)
    ) {
      return;
    }
    setSelectedProjectId(envProjects[0] ? String(envProjects[0].id) : "");
  }, [isOpen, envProjects, selectedProjectId]);

  const liveProviders = useAtomValue(
    selectedEnvId
      ? serverEnvironment.providersValueAtom(selectedEnvId as EnvironmentId)
      : serverEnvironment.providersValueAtom("" as EnvironmentId),
  ) ?? EMPTY_SERVER_PROVIDERS;

  const groupCandidateThreads = useMemo(() => {
    if (!selectedGroupId) return [];
    const allowed = new Set(expandGroupFilterIds([selectedGroupId], groups));
    return allThreads
      .filter((t) => !t.isDemo && t.status !== "archived" && allowed.has(groupOfThread.get(t.key) ?? ""))
      .slice(0, 20);
  }, [selectedGroupId, groups, allThreads, groupOfThread]);

  const applyPreset = (preset: CouncilPreset) => {
    setSelectedPresetId(preset.id);
    setDraftSeats(preset.seats.map((s) => ({ ...s })));
    setMaxCritiqueRounds(preset.maxCritiqueRounds);
    setChairmanEnabled(preset.chairmanEnabled);
    setPreferredSubagents(preset.preferredSubagents);
    setAdvisorCharter(preset.advisorCharter);
    setChairmanCharter(preset.chairmanCharter);
    setPresetNameInput(preset.name);
  };

  const handleAddAdvisor = () => {
    const enabledProvs = liveProviders.filter((p) => p.enabled && p.models.length > 0);
    const prov = enabledProvs[0];
    const model = prov?.models.find((m) => m.isDefault) ?? prov?.models[0];
    const idx = draftSeats.filter((s) => s.role === "advisor").length + 1;
    const newSeat: CouncilSeatConfig = {
      id: `seat-${randomUUID().slice(0, 8)}`,
      name: prov?.displayName ?? `Advisor ${idx}`,
      handle: sanitizeSeatHandle(`advisor${idx}`),
      role: "advisor",
      color: COUNCIL_SEAT_COLORS[draftSeats.length % COUNCIL_SEAT_COLORS.length] ?? "#0284c7",
      providerInstanceId: prov ? String(prov.instanceId) : "antigravity",
      model: model?.slug ?? "gemini-4-neon",
      effortHint: "medium",
    };
    const chairIdx = draftSeats.findIndex((s) => s.role === "chairman");
    if (chairIdx >= 0) {
      setDraftSeats([...draftSeats.slice(0, chairIdx), newSeat, ...draftSeats.slice(chairIdx)]);
    } else {
      setDraftSeats([...draftSeats, newSeat]);
    }
  };

  const handleToggleChairman = (enabled: boolean) => {
    setChairmanEnabled(enabled);
    if (enabled && !draftSeats.some((s) => s.role === "chairman")) {
      const enabledProvs = liveProviders.filter((p) => p.enabled && p.models.length > 0);
      const prov =
        enabledProvs.find((p) => String(p.instanceId) === "claudeAgent") ?? enabledProvs[0];
      const model =
        prov?.models.find((m) => m.slug === "claude-opus-5-5") ??
        prov?.models.find((m) => m.isDefault) ??
        prov?.models[0];
      setDraftSeats([
        ...draftSeats,
        {
          id: "seat-chairman",
          name: "Chairman",
          handle: "chairman",
          role: "chairman",
          color: "#7c3aed",
          providerInstanceId: prov ? String(prov.instanceId) : "claudeAgent",
          model: model?.slug ?? "claude-opus-5-5",
          effortHint: "medium",
          persona: "Evidence auditor & consensus synthesizer",
        },
      ]);
    }
  };

  const handleSavePreset = (asNew: boolean) => {
    const cleanName = presetNameInput.trim() || "Custom Council";
    const id = asNew ? `preset-${Date.now().toString(36)}` : selectedPresetId;
    const preset: CouncilPreset = {
      id,
      name: cleanName,
      seats: draftSeats.map((s) => ({ ...s })),
      maxCritiqueRounds,
      chairmanEnabled,
      preferredSubagents,
      advisorCharter,
      chairmanCharter,
    };
    saveCouncilPreset(preset);
    setSelectedPresetId(id);
    setPresetSavedFlash(true);
    setTimeout(() => setPresetSavedFlash(false), 1600);
  };

  const advisorSeats = draftSeats.filter((s) => s.role === "advisor");
  const activeSeats = chairmanEnabled
    ? draftSeats
    : draftSeats.filter((s) => s.role !== "chairman");

  const canLaunch =
    Boolean(selectedEnvId) &&
    Boolean(selectedProjectId) &&
    advisorSeats.length >= 1 &&
    openingPrompt.trim().length > 0;

  const handleLaunch = () => {
    if (!canLaunch) return;
    const project = envProjects.find((p) => String(p.id) === selectedProjectId);
    const trimmedPrompt = openingPrompt.trim();
    const derivedTitle =
      title.trim() ||
      trimmedPrompt.split(/\r?\n/)[0]?.trim().slice(0, 64) ||
      "Advisory Council";

    const seatBindings: CouncilSeatBinding[] = activeSeats.map((seat) => {
      const resolved = resolveSeatModelSelection(seat, liveProviders);
      const threadId = String(newThreadId());
      return {
        seatId: seat.id,
        name: seat.name.trim() || seat.model,
        handle: sanitizeSeatHandle(seat.handle || seat.name || seat.id),
        role: seat.role,
        color: seat.color,
        providerInstanceId: String(resolved.selection.instanceId),
        model: resolved.selection.model,
        ...(seat.effortHint ? { effortHint: seat.effortHint } : {}),
        ...(resolved.selection.options && resolved.selection.options.length > 0
          ? {
              options: resolved.selection.options.map((o) => ({
                id: o.id,
                value: o.value,
              })),
            }
          : {}),
        ...(seat.persona ? { persona: seat.persona } : {}),
        threadId,
        threadKey: `${selectedEnvId}:${threadId}`,
        created: false,
      };
    });

    const contextRefs: CouncilContextRef[] = [];
    const seen = new Set<string>();
    for (const key of checkedContextKeys) {
      const matchThread = allThreads.find((t) => t.key === key);
      if (matchThread && !seen.has(key)) {
        seen.add(key);
        contextRefs.push({
          environmentId: matchThread.environmentId,
          threadId: matchThread.id,
          title: matchThread.title,
        });
      } else {
        const pre = preselectedContextRefs.find(
          (r) => `${r.environmentId}:${r.threadId}` === key,
        );
        if (pre && !seen.has(key)) {
          seen.add(key);
          contextRefs.push(pre);
        }
      }
    }

    const groupNoteText = includeGroupNote
      ? (preselectedGroupNote ?? (selectedGroupId ? groupNotes[selectedGroupId] : undefined))
      : undefined;

    const now = Date.now();
    const cycleId = `cycle-${randomUUID().slice(0, 8)}`;
    const initialCycle: CouncilCycle = {
      id: cycleId,
      userPrompt: trimmedPrompt,
      startedAtMs: now,
      phase: "opening",
      maxCritiqueRounds,
      chairmanEnabled,
      targetSeatIds: seatBindings
        .filter((s) => s.role === "advisor")
        .map((s) => s.seatId),
      directOnly: false,
      dispatchedByPhase: {},
      dispatchedMessageIdByPhase: {},
      completedResponses: {},
      baselineAssistantCountByPhase: {},
    };

    const room: CouncilRoom = {
      id: `council-${randomUUID().slice(0, 10)}`,
      title: derivedTitle,
      environmentId: selectedEnvId,
      projectId: selectedProjectId,
      projectName: project?.title ?? selectedProjectId,
      projectCwd: project?.workspaceRoot ?? null,
      groupId: selectedGroupId || null,
      presetId: selectedPresetId,
      maxCritiqueRounds,
      chairmanEnabled,
      preferredSubagents,
      advisorCharter,
      chairmanCharter,
      attachedContextRefs: contextRefs,
      ...(groupNoteText?.trim() ? { attachedGroupNote: groupNoteText.trim() } : {}),
      seats: seatBindings,
      cycles: [initialCycle],
      activeCycleId: cycleId,
      createdAtMs: now,
      updatedAtMs: now,
    };

    createCouncilRoom(room);
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[9995] flex items-center justify-center bg-black/60 p-3 backdrop-blur-xs [-webkit-app-region:no-drag]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-border/70 px-4 py-3">
          <div className="flex items-center gap-2">
            <span className="flex size-7 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
              <UsersIcon className="size-4" />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Launch Advisory Council</h2>
              <p className="text-[11px] text-muted-foreground">
                Unified group chat · Autonomous cross-critique (up to {maxCritiqueRounds} rounds) ·{" "}
                {chairmanEnabled ? "Chairman evidence verdict" : "Advisors only"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={closeModal}
            className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-4 overflow-y-auto px-4 py-3.5 text-xs">
          {/* Machine, Project, Group */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1">
              <span className="flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground">
                <MonitorIcon className="size-3" /> Machine
              </span>
              <select
                value={selectedEnvId}
                onChange={(e) => setSelectedEnvId(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {realEnvironments.map((env) => (
                  <option key={env.id} value={env.id}>
                    {env.label} {env.connected ? "" : "(offline)"}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="block text-[10.5px] font-medium text-muted-foreground">Project</span>
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                {envProjects.length === 0 ? (
                  <option value="">No projects on machine</option>
                ) : (
                  envProjects.map((p) => (
                    <option key={String(p.id)} value={String(p.id)}>
                      {p.title}
                    </option>
                  ))
                )}
              </select>
            </label>

            <label className="space-y-1">
              <span className="flex items-center gap-1 text-[10.5px] font-medium text-muted-foreground">
                <LayersIcon className="size-3" /> Group (optional)
              </span>
              <select
                value={selectedGroupId}
                onChange={(e) => {
                  const gid = e.target.value;
                  setSelectedGroupId(gid);
                  if (gid) {
                    const allowed = new Set(expandGroupFilterIds([gid], groups));
                    const active = allThreads
                      .filter(
                        (t) =>
                          !t.isDemo &&
                          t.status !== "archived" &&
                          t.status !== "settled" &&
                          allowed.has(groupOfThread.get(t.key) ?? ""),
                      )
                      .slice(0, 6);
                    setCheckedContextKeys(new Set(active.map((t) => t.key)));
                  } else {
                    setCheckedContextKeys(new Set());
                  }
                }}
                className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
              >
                <option value="">No group</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.parentGroupId ? `↳ ${g.name}` : g.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {/* Preset & Roster summary */}
          <div className="rounded-lg border border-border/70 bg-muted/20 p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-foreground">Council Preset</span>
                <select
                  value={selectedPresetId}
                  onChange={(e) => {
                    const found = councilPresets.find((p) => p.id === e.target.value);
                    if (found) applyPreset(found);
                  }}
                  className="rounded border border-border bg-background px-2 py-1 text-[11px] text-foreground focus:border-primary focus:outline-none"
                >
                  {councilPresets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.seats.length} seats)
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => setRosterExpanded((v) => !v)}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors",
                  rosterExpanded
                    ? "border-primary/50 bg-primary/15 text-primary"
                    : "border-border bg-background text-foreground hover:bg-accent",
                )}
              >
                <SlidersHorizontalIcon className="size-3" />
                {rosterExpanded ? "Hide Roster Editor" : "Customize Seats & Models"}
              </button>
            </div>

            {/* Compact seat pills */}
            <div className="flex flex-wrap items-center gap-1.5">
              {activeSeats.map((s) => {
                const res = resolveSeatModelSelection(s, liveProviders);
                return (
                  <span
                    key={s.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-border/70 bg-background/80 px-2.5 py-0.5 text-[11px]"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: s.color }}
                    />
                    <span className="font-medium text-foreground">{s.name}</span>
                    {s.role === "chairman" ? (
                      <CrownIcon className="size-3 text-violet-400" />
                    ) : null}
                    <span className="text-muted-foreground">
                      {res.resolvedModel?.shortName ?? res.resolvedModel?.name ?? s.model}
                      {res.effortLabel ? ` · ${res.effortLabel}` : ""}
                    </span>
                  </span>
                );
              })}
            </div>

            {/* Expandable Full Roster & Preset Editor */}
            {rosterExpanded ? (
              <div className="space-y-2.5 border-t border-border/60 pt-2.5">
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <label className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Max Critique Rounds:</span>
                    <select
                      value={maxCritiqueRounds}
                      onChange={(e) => setMaxCritiqueRounds(Number(e.target.value))}
                      className="rounded border border-border bg-background px-1.5 py-0.5 text-[11px]"
                    >
                      <option value={0}>0 (Opening only)</option>
                      <option value={1}>1 round</option>
                      <option value={2}>2 rounds (Recommended)</option>
                      <option value={3}>3 rounds</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={chairmanEnabled}
                      onChange={(e) => handleToggleChairman(e.target.checked)}
                      className="accent-violet-500"
                    />
                    <span className="text-foreground">Enable Chairman Verdict</span>
                  </label>
                  <button
                    type="button"
                    onClick={handleAddAdvisor}
                    className="ml-auto inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-0.5 text-[11px] font-medium hover:bg-accent"
                  >
                    <PlusIcon className="size-3" /> Add Advisor
                  </button>
                </div>

                <div className="space-y-2">
                  {activeSeats.map((seat) => (
                    <SeatConfigRow
                      key={seat.id}
                      seat={seat}
                      providers={liveProviders}
                      canRemove={seat.role === "advisor" ? advisorSeats.length > 1 : false}
                      onChange={(next) =>
                        setDraftSeats((prev) =>
                          prev.map((item) => (item.id === seat.id ? next : item)),
                        )
                      }
                      onRemove={() =>
                        setDraftSeats((prev) => prev.filter((item) => item.id !== seat.id))
                      }
                    />
                  ))}
                </div>

                {/* Delegation & Charters disclosure */}
                <div>
                  <button
                    type="button"
                    onClick={() => setChartersExpanded((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground hover:text-foreground"
                  >
                    {chartersExpanded ? (
                      <ChevronDownIcon className="size-3.5" />
                    ) : (
                      <ChevronRightIcon className="size-3.5" />
                    )}
                    Sub-Agent Preferences & Delegation Charters
                  </button>
                  {chartersExpanded ? (
                    <div className="mt-2 space-y-2">
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-muted-foreground">
                          Preferred Sub-Agents & Cloud Sandboxes (shared with Advisors & Chairman)
                        </span>
                        <input
                          type="text"
                          value={preferredSubagents}
                          onChange={(e) => setPreferredSubagents(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2 py-1 text-[11px]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-muted-foreground">
                          Advisor Delegation Charter
                        </span>
                        <textarea
                          rows={3}
                          value={advisorCharter}
                          onChange={(e) => setAdvisorCharter(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2 py-1 text-[11px]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[10.5px] text-muted-foreground">
                          Chairman Delegation & Verdict Charter
                        </span>
                        <textarea
                          rows={3}
                          value={chairmanCharter}
                          onChange={(e) => setChairmanCharter(e.target.value)}
                          className="w-full rounded border border-border bg-background px-2 py-1 text-[11px]"
                        />
                      </label>
                    </div>
                  ) : null}
                </div>

                {/* Preset save controls */}
                <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2">
                  <input
                    type="text"
                    value={presetNameInput}
                    onChange={(e) => setPresetNameInput(e.target.value)}
                    placeholder="Preset name"
                    className="flex-1 min-w-36 rounded border border-border bg-background px-2 py-1 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={() => handleSavePreset(false)}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] font-medium hover:bg-accent"
                  >
                    <SaveIcon className="size-3" />
                    {presetSavedFlash ? "Saved!" : "Update Preset"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSavePreset(true)}
                    className="inline-flex items-center gap-1 rounded border border-border bg-background px-2 py-1 text-[11px] hover:bg-accent"
                  >
                    Save as New
                  </button>
                  {councilPresets.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteCouncilPreset(selectedPresetId);
                        const fallback = councilPresets.find((p) => p.id !== selectedPresetId);
                        if (fallback) applyPreset(fallback);
                      }}
                      className="rounded border border-destructive/30 px-2 py-1 text-[11px] text-destructive hover:bg-destructive/10"
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Group Context Attachment */}
          {selectedGroupId ? (
            <div className="rounded-lg border border-border/70 bg-muted/15 p-2.5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-foreground">
                  Attach Group Context ({checkedContextKeys.size} threads)
                </span>
                {groupNotes[selectedGroupId]?.trim() ? (
                  <label className="inline-flex items-center gap-1 text-[10.5px] text-muted-foreground cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeGroupNote}
                      onChange={(e) => setIncludeGroupNote(e.target.checked)}
                    />
                    Include group note
                  </label>
                ) : null}
              </div>
              {groupCandidateThreads.length === 0 ? (
                <p className="text-[11px] text-muted-foreground">No active threads in this group.</p>
              ) : (
                <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
                  {groupCandidateThreads.map((t) => {
                    const checked = checkedContextKeys.has(t.key);
                    return (
                      <label
                        key={t.key}
                        className="flex items-center gap-2 rounded px-1.5 py-0.5 hover:bg-accent/50 cursor-pointer text-[11px]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setCheckedContextKeys((prev) => {
                              const next = new Set(prev);
                              if (next.has(t.key)) next.delete(t.key);
                              else next.add(t.key);
                              return next;
                            })
                          }
                        />
                        <span className="truncate flex-1 text-foreground">{t.title}</span>
                        <span className="shrink-0 text-[10px] text-muted-foreground">
                          {t.status}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>
          ) : null}

          {/* Title & Opening Question */}
          <div className="space-y-2">
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Council topic / title (optional — auto-generated from your question)"
              className="w-full rounded-md border border-border bg-background px-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
            />
            <textarea
              rows={4}
              value={openingPrompt}
              onChange={(e) => setOpeningPrompt(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && canLaunch) {
                  e.preventDefault();
                  handleLaunch();
                }
              }}
              placeholder="Ask the Council a question or describe what you want brainstormed, audited, and resolved with evidence… (Ctrl/Cmd+Enter to launch)"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              autoFocus
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-border/70 px-4 py-2.5 bg-muted/20">
          <span className="text-[11px] text-muted-foreground">
            Advisors & Chairman run in <code className="font-mono">full-access</code> with delegation-only charter
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={closeModal}
              className="rounded-md border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canLaunch}
              onClick={handleLaunch}
              className="inline-flex items-center gap-1.5 rounded-md bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-violet-500 disabled:opacity-45"
            >
              <SparklesIcon className="size-3.5" />
              Convene Council ({activeSeats.length})
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
