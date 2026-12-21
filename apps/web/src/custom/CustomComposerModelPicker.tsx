import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef, scopedThreadKey } from "@t3tools/client-runtime/environment";
import {
  DEFAULT_RUNTIME_MODE,
  type EnvironmentId,
  type ModelSelection,
  type ProviderDriverKind,
  type ProviderInstanceId,
  type ProviderOptionSelection,
  type RuntimeMode,
  type ScopedThreadRef,
  type ServerProviderModel,
  type ThreadId,
} from "@t3tools/contracts";
import { createModelSelection, normalizeSelectionOptions } from "@t3tools/shared/model";
import { useLocation, useNavigate } from "@tanstack/react-router";
import { useMessages } from "gt-react";
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { draftFanoutSelectionsAtom } from "../components/chat/chatViewSend";
import {
  draftSupportedRuntimeModes,
  resolveCompatibleRuntimeMode,
  resolveRuntimeModeOptions,
} from "../components/chat/runtimeModeConfig";
import { readPromptUltrathink } from "../components/chat/TraitsPicker";
import { useApplyThreadModelPick } from "../components/chat/useApplyThreadModelPick";
import { useComposerProviderModel } from "../components/chat/useComposerProviderModel";
import { getComposerPromptInjectionState } from "../components/chat/composerProviderState";
import {
  type ComposerThreadTarget,
  type DraftId,
  composerTargetKey,
  useComposerDraftStore,
} from "../composerDraftStore";
import {
  useEnvironmentModelPreferences,
  useEnvironmentSettings,
  useToggleEnvironmentModelFavorite,
} from "../hooks/useSettings";
import { getAppModelOptionsForInstance } from "../modelSelection";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { useThreadShell } from "../state/entities";
import { usePrimaryEnvironment } from "../state/environments";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../state/server";
import {
  CustomModelPickerPanel,
  CustomPermissionsSliderSection,
  formatSingleFavoriteInline,
  type SubagentFavoriteEntry,
} from "./CustomModelPicker";
import { providerModelKey } from "../modelOrdering";
import { useCustomWorkspaceStore } from "./workspaceStore";
import { routeSegments } from "./threadRoute";

function parseComposerRouteTarget(pathname: string): ComposerThreadTarget | null {
  const parts = routeSegments(pathname);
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

type OpenOverlayState =
  | { readonly kind: "closed" }
  | { readonly kind: "model"; readonly anchorRect: DOMRect | null }
  | { readonly kind: "permissions"; readonly anchorRect: DOMRect | null };

/** The multi-model chip floats above the panel's top edge. */
const MULTI_MODEL_CHIP_ROOM = 44;

function computeAnchoredStyle(
  anchorRect: DOMRect | null,
  width: number,
  height: number,
): CSSProperties {
  if (!anchorRect) {
    return {
      left: Math.max(8, Math.round((window.innerWidth - width) / 2)),
      bottom: 64,
    };
  }
  const left = Math.max(8, Math.min(anchorRect.left, window.innerWidth - width - 8));
  const spaceAbove = anchorRect.top - 12;
  if (spaceAbove >= height || spaceAbove >= window.innerHeight - anchorRect.bottom - 12) {
    return {
      left,
      // On a phone neither side fits it, so it slides over the composer rather than off the top.
      bottom: Math.max(
        8,
        Math.min(
          window.innerHeight - anchorRect.top + 8,
          window.innerHeight - height - MULTI_MODEL_CHIP_ROOM,
        ),
      ),
    };
  }
  return {
    left,
    top: Math.max(8, Math.min(anchorRect.bottom + 8, window.innerHeight - height - 8)),
  };
}

function ActiveComposerModelPickerHost(props: {
  target: ComposerThreadTarget;
  environmentId: EnvironmentId;
  overlay: Exclude<OpenOverlayState, { kind: "closed" }>;
  onClose: () => void;
}) {
  const { target, environmentId, overlay, onClose } = props;
  const messages = useMessages();
  const navigate = useNavigate();
  const applyThreadModelPick = useApplyThreadModelPick();
  const setCustomModelPickerEnabled = useCustomWorkspaceStore(
    (s) => s.setCustomModelPickerEnabled,
  );
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);
  const setFavoritePreset = useCustomWorkspaceStore((s) => s.setFavoritePreset);

  const isDraftIdTarget = typeof target === "string";
  const scopedRef: ScopedThreadRef | null = isDraftIdTarget ? null : target;
  const serverThread = useThreadShell(scopedRef);
  const draftSession = useComposerDraftStore((state) =>
    isDraftIdTarget
      ? state.getDraftSession(target)
      : state.getDraftSessionByRef(target),
  );
  const draftEntry = useComposerDraftStore(
    (state) => state.draftsByThreadKey[composerTargetKey(target)] ?? null,
  );
  const stickyOptionsByProvider = useComposerDraftStore(
    (state) => state.stickyOptionsByModelByProvider,
  );
  const setModelSelection = useComposerDraftStore((state) => state.setModelSelection);
  const setStickyModelSelection = useComposerDraftStore((state) => state.setStickyModelSelection);
  const setProviderModelOptions = useComposerDraftStore((state) => state.setProviderModelOptions);
  const setRuntimeMode = useComposerDraftStore((state) => state.setRuntimeMode);
  const setDraftThreadContext = useComposerDraftStore((state) => state.setDraftThreadContext);

  const isLocalDraft = serverThread === null;
  const routeThreadKey = isDraftIdTarget
    ? draftSession
      ? scopedThreadKey(
          scopeThreadRef(draftSession.environmentId, draftSession.threadId),
        )
      : String(target)
    : scopedThreadKey(target);

  const fanoutAtom = draftFanoutSelectionsAtom(routeThreadKey);
  const multipleModelSelections = useAtomValue(fanoutAtom);
  const [multiSelectActive, setMultiSelectActive] = useState(
    () => multipleModelSelections !== null && multipleModelSelections.length > 0,
  );

  const providerStatuses =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const settings = useEnvironmentSettings(environmentId);
  const { favorites } = useEnvironmentModelPreferences(environmentId);
  const toggleFavorite = useToggleEnvironmentModelFavorite(environmentId);

  const activeProjectId =
    draftSession?.projectId ?? serverThread?.projectId ?? null;

  const promptText = draftEntry?.prompt ?? "";
  const promptUltrathink = readPromptUltrathink(promptText);
  const promptInjectionState = useMemo(
    () => getComposerPromptInjectionState(promptUltrathink),
    [promptUltrathink],
  );

  const threadStarted =
    serverThread !== null &&
    (serverThread.latestRun !== null || serverThread.runtime !== null);

  const composerModel = useComposerProviderModel({
    providerStatuses,
    settings,
    activeProjectId,
    threadRef: target,
    threadModelSelection: serverThread?.modelSelection ?? null,
    projectModelSelection: null,
    promptInjectionState,
    candidateInstanceIds: [
      serverThread?.modelSelection.instanceId ?? null,
      useComposerDraftStore.getState().stickyActiveProvider ?? null,
    ],
    lockedProvider: null,
    lockedInstanceId: null,
    threadStarted,
  });

  // Respect hidden/custom model settings from T3 while keeping full ServerProviderModel capabilities
  const modelsByInstance = useMemo(() => {
    const map = new Map<ProviderInstanceId, ReadonlyArray<ServerProviderModel>>();
    for (const entry of composerModel.providerInstanceEntries) {
      const appOptions = getAppModelOptionsForInstance(
        settings,
        entry,
        entry.instanceId === composerModel.selectedInstanceId
          ? composerModel.selectedModel
          : undefined,
        { keepHiddenSelection: threadStarted },
      );
      const rawBySlug = new Map(entry.models.map((m) => [m.slug, m] as const));
      const list: ServerProviderModel[] = [];
      for (const opt of appOptions) {
        const raw = rawBySlug.get(opt.slug);
        if (raw) {
          list.push(raw);
        } else {
          list.push({
            slug: opt.slug,
            name: opt.name,
            isCustom: true,
            capabilities: null,
          });
        }
      }
      map.set(entry.instanceId, list);
    }
    return map;
  }, [
    composerModel.providerInstanceEntries,
    composerModel.selectedInstanceId,
    composerModel.selectedModel,
    settings,
    threadStarted,
  ]);

  const activeProviderEntry = composerModel.providerInstanceEntries.find(
    (e) => e.instanceId === composerModel.selectedInstanceId,
  );
  const activeRuntimeMode: RuntimeMode =
    draftEntry?.runtimeMode ??
    draftSession?.runtimeMode ??
    serverThread?.runtimeMode ??
    DEFAULT_RUNTIME_MODE;

  const supportedModes = draftSupportedRuntimeModes(
    activeProviderEntry?.snapshot.supportedRuntimeModes,
    multipleModelSelections,
    providerStatuses,
  );
  const { modes: compatibleModes, mode: compatibleRuntimeMode } = resolveCompatibleRuntimeMode(
    activeRuntimeMode,
    supportedModes,
  );
  const runtimeModeOptions = useMemo(
    () => resolveRuntimeModeOptions(compatibleModes, undefined, messages),
    [compatibleModes, messages],
  );

  const popupRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onPointerDown = (e: PointerEvent) => {
      const node = e.target as HTMLElement | null;
      if (!node) return;
      if (popupRef.current?.contains(node)) return;
      if (node.closest("[data-custom-model-picker-subpopover]")) return;
      onClose();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [onClose]);

  const handleSelectModel = (
    instanceId: ProviderInstanceId,
    modelSlug: string,
    explicitOptions?: ReadonlyArray<ProviderOptionSelection>,
  ) => {
    const entry = providerStatuses.find((p) => p.instanceId === instanceId);
    if (explicitOptions && explicitOptions.length > 0) {
      useComposerDraftStore.setState((state) => ({
        stickyOptionsByModelByProvider: {
          ...state.stickyOptionsByModelByProvider,
          [instanceId]: {
            ...state.stickyOptionsByModelByProvider[instanceId],
            [modelSlug]: explicitOptions,
          },
        },
      }));
    }
    const remembered =
      explicitOptions ??
      useComposerDraftStore.getState().stickyOptionsByModelByProvider[instanceId]?.[modelSlug];
    const nextSelection = normalizeSelectionOptions(
      createModelSelection(instanceId, modelSlug, remembered),
      entry?.driver,
      entry?.models.find((m) => m.slug === modelSlug)?.capabilities,
    );
    setModelSelection(target, nextSelection, { explicit: true, replaceOptions: true });
    setStickyModelSelection(nextSelection);
    if (!isLocalDraft) {
      void applyThreadModelPick(target);
    }
  };

  const handleChangeActiveOptions = (nextOptions: ReadonlyArray<ProviderOptionSelection>) => {
    setProviderModelOptions(
      target,
      composerModel.selectedProvider as ProviderDriverKind,
      nextOptions,
      {
        instanceId: composerModel.selectedInstanceId,
        model: composerModel.selectedModel,
        persistSticky: true,
      },
    );
    const activeKey = `${composerModel.selectedInstanceId}:${composerModel.selectedModel}`;
    const isFav = favorites.some(
      (f) => f.provider === composerModel.selectedInstanceId && f.model === composerModel.selectedModel,
    );
    if (isFav) {
      setFavoritePreset(activeKey, { options: [...nextOptions] });
    }
    if (!isLocalDraft) {
      void applyThreadModelPick(target);
    }
  };

  const handleInsertFavoritesPrompt = (snippet: string) => {
    const store = useComposerDraftStore.getState();
    const existing = store.draftsByThreadKey[composerTargetKey(target)]?.prompt ?? "";
    const trimmed = existing.trimEnd();
    const nextPrompt = trimmed ? `${trimmed}\n\n${snippet}\n` : `${snippet}\n`;
    store.setPrompt(target, nextPrompt);
  };

  const handleRuntimeModeChange = (mode: RuntimeMode) => {
    setRuntimeMode(target, mode);
    if (isLocalDraft) {
      setDraftThreadContext(target, { runtimeMode: mode });
    }
  };

  const handleToggleMultiModel = (instanceId: ProviderInstanceId, modelSlug: string) => {
    if (!isLocalDraft) return;
    appAtomRegistry.update(fanoutAtom, (current) => {
      const base: ReadonlyArray<ModelSelection> =
        current && current.length > 0
          ? current
          : [
              createModelSelection(
                composerModel.selectedInstanceId,
                composerModel.selectedModel,
                composerModel.composerModelOptions?.[composerModel.selectedInstanceId],
              ),
            ];
      const exists = base.some((s) => s.instanceId === instanceId && s.model === modelSlug);
      if (exists) {
        const next = base.filter((s) => !(s.instanceId === instanceId && s.model === modelSlug));
        return next.length <= 1 ? null : next;
      }
      const remembered =
        useComposerDraftStore.getState().stickyOptionsByModelByProvider[instanceId]?.[modelSlug];
      return [...base, createModelSelection(instanceId, modelSlug, remembered)];
    });
  };

  const style = computeAnchoredStyle(
    overlay.anchorRect,
    overlay.kind === "permissions" ? 288 : 432,
    overlay.kind === "permissions" ? 150 : 456,
  );

  return createPortal(
    <div ref={popupRef} style={style} className="fixed z-[180]">
      {overlay.kind === "permissions" ? (
        <div className="w-72 rounded-xl border border-border bg-popover p-2.5 text-popover-foreground shadow-2xl backdrop-blur-md">
          <CustomPermissionsSliderSection
            runtimeMode={compatibleRuntimeMode}
            options={runtimeModeOptions}
            onChange={handleRuntimeModeChange}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          {isLocalDraft ? (
            <div className="flex items-center justify-end gap-1.5 px-1">
              <button
                type="button"
                onClick={() => {
                  if (multiSelectActive) {
                    appAtomRegistry.set(fanoutAtom, null);
                    setMultiSelectActive(false);
                  } else {
                    setMultiSelectActive(true);
                  }
                }}
                className={
                  multiSelectActive
                    ? "rounded-full border border-primary/50 bg-primary/20 px-2 py-0.5 text-2xs font-medium text-primary shadow-sm backdrop-blur"
                    : "rounded-full border border-border bg-popover/90 px-2 py-0.5 text-2xs text-muted-foreground shadow-sm backdrop-blur hover:text-foreground"
                }
                title="Compare multiple models in parallel on this new thread"
              >
                {multiSelectActive
                  ? `Multi-model (${multipleModelSelections?.length ?? 1})`
                  : "+ Multi-model"}
              </button>
            </div>
          ) : null}
          <CustomModelPickerPanel
            instanceEntries={composerModel.providerInstanceEntries}
            modelsByInstance={modelsByInstance}
            activeInstanceId={composerModel.selectedInstanceId}
            activeModel={composerModel.selectedModel}
            activeOptions={composerModel.composerModelOptions?.[composerModel.selectedInstanceId]}
            rememberedOptionsByProvider={stickyOptionsByProvider}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            favoritePresets={favoritePresets}
            onUpdateFavoritePreset={setFavoritePreset}
            onInsertFavoritesPrompt={handleInsertFavoritesPrompt}
            multiSelect={isLocalDraft && multiSelectActive}
            selectedModels={multipleModelSelections}
            onToggleMultiModel={handleToggleMultiModel}
            ultrathinkLocked={promptUltrathink === "body"}
            runtimeMode={compatibleRuntimeMode}
            runtimeModeOptions={runtimeModeOptions}
            onRuntimeModeChange={handleRuntimeModeChange}
            onSelectModel={handleSelectModel}
            onChangeActiveOptions={handleChangeActiveOptions}
            onAddProvider={() => {
              void navigate({
                to: "/settings/providers",
                search: { environmentId },
              });
            }}
            onSwitchToStock={() => {
              setCustomModelPickerEnabled(false);
              onClose();
            }}
            onClose={onClose}
          />
        </div>
      )}
    </div>,
    document.body,
  );
}

function FavoriteAliasAutocomplete(props: {
  target: ComposerThreadTarget;
  environmentId: EnvironmentId;
}) {
  const { target, environmentId } = props;
  const prompt = useComposerDraftStore(
    (s) => s.draftsByThreadKey[composerTargetKey(target)]?.prompt ?? "",
  );
  const stickyOptions = useComposerDraftStore((s) => s.stickyOptionsByModelByProvider);
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);
  const { favorites } = useEnvironmentModelPreferences(environmentId);
  const [dismissedToken, setDismissedToken] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const match = useMemo(() => {
    const m = /(?:^|\s)@([a-zA-Z0-9._#-]+)$/.exec(prompt);
    if (!m || !m[1]) return null;
    return { fullToken: `@${m[1]}`, query: m[1].toLowerCase() };
  }, [prompt]);

  const candidates = useMemo<SubagentFavoriteEntry[]>(() => {
    if (!match || favorites.length === 0) return [];
    const q = match.query;
    const out: SubagentFavoriteEntry[] = [];
    favorites.forEach((fav, idx) => {
      const key = providerModelKey(fav.provider, fav.model);
      const preset = favoritePresets[key];
      const alias = preset?.alias;
      const numTag = `#${idx + 1}`;
      const matchesAlias = alias ? alias.toLowerCase().includes(q) : false;
      const matchesNum = q.startsWith("#") && numTag.startsWith(q);
      if (!matchesAlias && !matchesNum) return;
      const options = preset?.options ?? stickyOptions[fav.provider]?.[fav.model];
      out.push({
        index: idx + 1,
        providerInstanceId: String(fav.provider),
        model: fav.model,
        alias,
        options,
      });
    });
    return out.slice(0, 6);
  }, [match, favorites, favoritePresets, stickyOptions]);

  useEffect(() => {
    setSelectedIdx(0);
    if (!match || match.fullToken !== dismissedToken) {
      setDismissedToken(null);
    }
  }, [match?.fullToken]);

  const visible = Boolean(match && candidates.length > 0 && dismissedToken !== match?.fullToken);

  const applyCandidate = useCallback(
    (entry: SubagentFavoriteEntry) => {
      if (!match) return;
      const store = useComposerDraftStore.getState();
      const cur = store.draftsByThreadKey[composerTargetKey(target)]?.prompt ?? "";
      const replacement = `${formatSingleFavoriteInline(entry)} `;
      const nextPrompt = cur.endsWith(match.fullToken)
        ? `${cur.slice(0, cur.length - match.fullToken.length)}${replacement}`
        : `${cur} ${replacement}`;
      store.setPrompt(target, nextPrompt);
      setDismissedToken(null);
    },
    [match, target],
  );

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const chosen = candidates[selectedIdx] ?? candidates[0];
        if (!chosen) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        applyCandidate(chosen);
      } else if (e.key === "ArrowRight" && e.altKey) {
        e.preventDefault();
        setSelectedIdx((i) => (i + 1) % candidates.length);
      } else if (e.key === "Escape") {
        setDismissedToken(match?.fullToken ?? null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visible, candidates, selectedIdx, applyCandidate, match?.fullToken]);

  if (!visible) return null;

  const trigger = document.querySelector<HTMLElement>(".group\\/model-trigger");
  const rect = trigger?.getBoundingClientRect() ?? null;
  const style: CSSProperties = rect
    ? {
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 420)),
        bottom: Math.max(8, window.innerHeight - rect.top + 8),
      }
    : {
        left: Math.max(8, Math.round((window.innerWidth - 400) / 2)),
        bottom: 72,
      };

  return createPortal(
    <div
      style={style}
      className="fixed z-[190] flex max-w-[min(28rem,calc(100vw-16px))] flex-wrap items-center gap-1 rounded-xl border border-amber-500/40 bg-popover/95 px-2 py-1.5 text-xs text-popover-foreground shadow-xl backdrop-blur-md"
    >
      <span className="mr-0.5 text-2xs font-medium text-amber-500">Fav (Tab):</span>
      {candidates.map((entry, idx) => (
        <button
          key={`${entry.providerInstanceId}:${entry.model}`}
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            applyCandidate(entry);
          }}
          className={
            idx === selectedIdx
              ? "inline-flex items-center gap-1 rounded-md bg-primary/20 px-1.5 py-0.5 font-medium text-foreground ring-1 ring-primary/50"
              : "inline-flex items-center gap-1 rounded-md bg-muted/60 px-1.5 py-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          }
          title={formatSingleFavoriteInline(entry)}
        >
          <span className="font-mono text-2xs text-amber-500">
            {entry.alias ? `@${entry.alias}` : `#${entry.index}`}
          </span>
          <span className="max-w-32 truncate text-2xs">{entry.model}</span>
        </button>
      ))}
    </div>,
    document.body,
  );
}

/**
 * Zero-upstream-file Composer Model Picker bridge mounted inside CustomOuterShell.
 * Intercepts clicks on `.group/model-trigger` and `Permissions:` composer controls across
 * all new threads (/draft/*), existing threads (/:envId/:threadId), and Fleet Canvas Quick View,
 * plus responds to Alt+M to open (or re-enable) the redesigned picker anytime.
 */
export function CustomComposerModelPicker() {
  const location = useLocation();
  const primaryEnvironment = usePrimaryEnvironment();
  const sidebarMode = useCustomWorkspaceStore((s) => s.sidebarMode);
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);
  const customModelPickerEnabled = useCustomWorkspaceStore((s) => s.customModelPickerEnabled);
  const setCustomModelPickerEnabled = useCustomWorkspaceStore(
    (s) => s.setCustomModelPickerEnabled,
  );
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);
  const setFavoritePreset = useCustomWorkspaceStore((s) => s.setFavoritePreset);

  const [overlay, setOverlay] = useState<OpenOverlayState>({ kind: "closed" });

  const target = useMemo(
    () => parseComposerRouteTarget(location.pathname),
    [location.pathname],
  );

  const isDraftIdTarget = typeof target === "string";
  const draftEnvId = useComposerDraftStore((state) => {
    if (!target) return null;
    const session = isDraftIdTarget
      ? state.getDraftSession(target)
      : state.getDraftSessionByRef(target);
    return session?.environmentId ?? null;
  });

  const resolvedEnvironmentId: EnvironmentId | null =
    draftEnvId ??
    (target && typeof target !== "string" ? target.environmentId : null) ??
    primaryEnvironment?.environmentId ??
    null;

  const hasLiveComposer =
    (activeSurface.kind === "chat" || activeSurface.kind === "canvas") &&
    target !== null &&
    resolvedEnvironmentId !== null;

  const active = customModelPickerEnabled && sidebarMode !== "stock" && hasLiveComposer;

  const closeOverlay = useCallback(() => setOverlay({ kind: "closed" }), []);

  // Close when navigating to another route or disabling custom picker
  useEffect(() => {
    setOverlay({ kind: "closed" });
  }, [location.pathname, customModelPickerEnabled, sidebarMode]);

  // Capture-phase click interception on composer's model trigger & permissions chip
  useEffect(() => {
    if (!active) return;

    const onClickCapture = (e: MouseEvent) => {
      const el = e.target as HTMLElement | null;
      if (!el) return;
      // Ignore clicks inside our own picker or inside Council/Swarm modals
      if (
        el.closest("[data-custom-model-picker-panel]") ||
        el.closest("[data-custom-model-picker-subpopover]")
      ) {
        return;
      }

      const modelTrigger = el.closest<HTMLButtonElement>(".group\\/model-trigger");
      if (modelTrigger && !modelTrigger.disabled) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const rect = modelTrigger.getBoundingClientRect();
        setOverlay((prev) =>
          prev.kind === "model" ? { kind: "closed" } : { kind: "model", anchorRect: rect },
        );
        return;
      }

      const permTrigger = el.closest<HTMLButtonElement>(
        'button[aria-label^="Permissions:"]',
      );
      if (permTrigger && !permTrigger.disabled) {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        const rect = permTrigger.getBoundingClientRect();
        setOverlay((prev) =>
          prev.kind === "permissions"
            ? { kind: "closed" }
            : { kind: "permissions", anchorRect: rect },
        );
      }
    };

    document.addEventListener("click", onClickCapture, true);
    return () => document.removeEventListener("click", onClickCapture, true);
  }, [active]);

  // Global Alt+M hotkey: toggles redesigned picker (and re-enables if user clicked Stock)
  useEffect(() => {
    if (sidebarMode === "stock" || !hasLiveComposer) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest(".xterm")) return;
      if (e.key.toLowerCase() === "m" || e.code === "KeyM") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (!customModelPickerEnabled) {
          setCustomModelPickerEnabled(true);
        }
        const trigger = document.querySelector<HTMLButtonElement>(".group\\/model-trigger");
        const rect = trigger ? trigger.getBoundingClientRect() : null;
        setOverlay((prev) =>
          prev.kind === "model" ? { kind: "closed" } : { kind: "model", anchorRect: rect },
        );
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [sidebarMode, hasLiveComposer, customModelPickerEnabled, setCustomModelPickerEnabled]);

  if (!target || !resolvedEnvironmentId) {
    return null;
  }

  return (
    <>
      {hasLiveComposer && sidebarMode !== "stock" ? (
        <FavoriteAliasAutocomplete target={target} environmentId={resolvedEnvironmentId} />
      ) : null}
      {overlay.kind !== "closed" ? (
        <ActiveComposerModelPickerHost
          target={target}
          environmentId={resolvedEnvironmentId}
          overlay={overlay}
          onClose={closeOverlay}
        />
      ) : null}
    </>
  );
}
