import {
  getDescriptorStringValue,
  isReasoningControl,
  replaceDescriptorCurrentValue,
  selectableProviderOptionChoices,
} from "@t3tools/client-runtime/model-traits";
import type {
  EnvironmentId,
  ModelSelection,
  ProviderDriverKind,
  ProviderInstanceId,
  ProviderOptionDescriptor,
  ProviderOptionSelection,
  RuntimeMode,
  ServerProvider,
  ServerProviderModel,
} from "@t3tools/contracts";
import {
  buildProviderOptionSelectionsFromDescriptors,
  getProviderOptionDescriptors,
  withImplicitFastModeDefault,
} from "@t3tools/shared/model";
import {
  BotIcon,
  BrainIcon,
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  CodeIcon,
  CopyIcon,
  CpuIcon,
  FingerprintIcon,
  FolderIcon,
  ListChecksIcon,
  type LucideIcon,
  MessageCircleQuestionIcon,
  PlusIcon,
  ScrollTextIcon,
  SearchIcon,
  SendIcon,
  ServerIcon,
  ShieldOffIcon,
  SlidersHorizontalIcon,
  StarIcon,
  TagIcon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
  ZapIcon,
} from "lucide-react";
import {
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { EffortGlyph, FastBolt, resolveEffortGlyph } from "../components/chat/EffortGlyph";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { getDisplayModelName } from "../components/chat/providerIconUtils";
import { runtimeModeConfig } from "../components/chat/runtimeModeConfig";
import {
  type CustomStepChoice,
  CustomStepSlider,
  effortHeatColor,
} from "./CustomStepSlider";
import { type FavoriteModelPreset, useCustomWorkspaceStore } from "./workspaceStore";
import { cn } from "../lib/utils";
import { providerModelKey } from "../modelOrdering";
import {
  deriveProviderInstanceEntries,
  hasInstanceBadge,
  isProviderInstancePickerReady,
  shouldShowInstanceBadge,
  type ProviderInstanceEntry,
} from "../providerInstances";
import { getProviderModelCapabilities } from "../providerModels";

type SelectDescriptor = Extract<ProviderOptionDescriptor, { type: "select" }>;
type BooleanDescriptor = Extract<ProviderOptionDescriptor, { type: "boolean" }>;

export type CustomPickerControl =
  | { readonly kind: "select"; readonly descriptor: SelectDescriptor }
  | { readonly kind: "boolean"; readonly descriptor: BooleanDescriptor };

export interface CustomModelEffortLevels {
  readonly label: string;
  readonly descriptor: ProviderOptionDescriptor;
  readonly choices: ReadonlyArray<{
    readonly id: string;
    readonly label: string;
    readonly description?: string | undefined;
    readonly isDefault?: boolean | undefined;
  }>;
  readonly value: string;
}

export interface CustomRuntimeModeOption {
  readonly mode: RuntimeMode;
  readonly label: string;
  readonly description: string;
  readonly icon: LucideIcon;
  readonly disabledReason?: string | undefined;
}

export const RUNTIME_MODE_TONES: Record<RuntimeMode, string> = {
  "approval-required": "[--tone:var(--color-emerald-600)] dark:[--tone:var(--color-emerald-400)]",
  "auto-accept-edits": "[--tone:var(--color-blue-600)] dark:[--tone:var(--color-blue-400)]",
  auto: "[--tone:var(--color-violet-600)] dark:[--tone:var(--color-violet-400)]",
  "full-access": "[--tone:var(--color-amber-600)] dark:[--tone:var(--color-amber-400)]",
};

const EXTRA_REASONING_IDS = new Set([
  "reasoning-effort", // Amp ACP (hyphenated)
  "thinking",
  "variant",
  "thought_level",
  "thinking_level",
  "reasoning_effort",
  "reasoningEffort",
  "effort",
  "reasoning",
]);

/**
 * Identifies the reasoning/effort option across every built-in and ACP provider
 * (Codex, Claude, Antigravity, OpenCode, Pi, fx, Mistral Vibe, Perch, Amp, etc.).
 */
export function isCustomReasoningControl(descriptor: ProviderOptionDescriptor): boolean {
  return isReasoningControl(descriptor) || EXTRA_REASONING_IDS.has(descriptor.id);
}

const NEUTRAL_SPEED_IDS = new Set(["default", "standard"]);

const TONE = {
  fast: "[--tone:var(--color-amber-600)] dark:[--tone:var(--color-amber-400)]",
  ultracode: "[--tone:var(--color-violet-600)] dark:[--tone:var(--color-violet-400)]",
  option: "[--tone:var(--color-sky-600)] dark:[--tone:var(--color-sky-400)]",
  cyber: "[--tone:var(--color-emerald-600)] dark:[--tone:var(--color-emerald-400)]",
} as const;

const OPTION_ICONS: Partial<Record<string, LucideIcon>> = {
  thinking: BrainIcon,
  contextWindow: ScrollTextIcon,
  cyberAccessProgram: FingerprintIcon,
  machineSize: CpuIcon,
  target: ServerIcon,
  project: FolderIcon,
  captain: UsersIcon,
  delivery: SendIcon,
  speed: ZapIcon,
};

const SESSION_MODE_ICONS: Partial<Record<string, LucideIcon>> = {
  "accept-edits": CodeIcon,
  smart: BotIcon,
  "smart-approve": BotIcon,
  ask: MessageCircleQuestionIcon,
  plan: ListChecksIcon,
  bypass: ShieldOffIcon,
  "auto-approve": ShieldOffIcon,
};

const FOOTER_GROUP = "flex shrink-0 rounded-lg bg-foreground/[0.06] p-0.5";
const FOOTER_SEGMENT =
  "flex h-6 cursor-pointer items-center justify-center gap-1 rounded-md px-2 text-muted-foreground text-[11px] font-medium outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-checked:bg-(--tone)/15 data-checked:text-foreground [&_svg]:transition-transform [&_svg]:duration-200 hover:[&_svg]:-rotate-6 hover:[&_svg]:scale-110 data-checked:[&_svg]:text-(--tone)";

export function splitCustomControls(descriptors: ReadonlyArray<ProviderOptionDescriptor>) {
  const selects = descriptors.filter((d): d is SelectDescriptor => d.type === "select");
  const booleans = descriptors.filter((d): d is BooleanDescriptor => d.type === "boolean");
  const candidateSpeedSelect =
    selects.find((d) => d.id === "serviceTier" || d.id === "speed") ?? null;
  const speedSelect =
    candidateSpeedSelect &&
    selectableProviderOptionChoices(candidateSpeedSelect).filter(
      (c) => !NEUTRAL_SPEED_IDS.has(c.id),
    ).length <= 2
      ? candidateSpeedSelect
      : null;
  const fastToggle = booleans.find((d) => d.id === "fastMode") ?? null;
  const ultracodeToggle = booleans.find((d) => d.id === "ultracode") ?? null;

  const remaining: CustomPickerControl[] = [
    ...selects
      .filter((d) => d !== speedSelect)
      .map((descriptor) => ({ kind: "select" as const, descriptor })),
    ...booleans
      .filter((d) => d !== fastToggle && d !== ultracodeToggle)
      .map((descriptor) => ({ kind: "boolean" as const, descriptor })),
  ];
  const effort = remaining.find((c) => isCustomReasoningControl(c.descriptor)) ?? null;
  const others = remaining.filter((c) => c !== effort);
  return { speedSelect, fastToggle, ultracodeToggle, effort, others };
}

export interface CustomModelFavoriteRef {
  readonly provider: ProviderInstanceId;
  readonly model: string;
}

export interface SubagentFavoriteEntry {
  readonly index: number;
  readonly providerInstanceId: string;
  readonly model: string;
  readonly displayName?: string | undefined;
  readonly alias?: string | undefined;
  readonly options?: ReadonlyArray<ProviderOptionSelection> | undefined;
}

/** Formats a single favorite inline for composer @alias expansion. */
export function formatSingleFavoriteInline(entry: SubagentFavoriteEntry): string {
  const aliasTag = entry.alias ? `@${entry.alias}` : `#${entry.index}`;
  const optionsObj =
    entry.options && entry.options.length > 0
      ? Object.fromEntries(entry.options.map((o) => [o.id, o.value]))
      : null;
  const optsPart = optionsObj ? `, options=${JSON.stringify(optionsObj)}` : "";
  return `${aliasTag} [providerInstanceId="${entry.providerInstanceId}", model="${entry.model}"${optsPart}]`;
}

/** Formats one or more favorite model configurations into an exact delegate_task prompt snippet. */
export function formatFavoritesForSubagents(
  entries: ReadonlyArray<SubagentFavoriteEntry>,
): string {
  if (entries.length === 0) return "";
  const lines = [
    entries.length === 1
      ? "Use this favorite model configuration for `delegate_task`:"
      : "Use these favorite model configurations for `delegate_task`:",
  ];
  for (const entry of entries) {
    const aliasTag = entry.alias ? ` (@${entry.alias})` : "";
    const optionsObj =
      entry.options && entry.options.length > 0
        ? Object.fromEntries(entry.options.map((o) => [o.id, o.value]))
        : null;
    const optsPart = optionsObj ? `, \`options=${JSON.stringify(optionsObj)}\`` : "";
    lines.push(
      `- \`#${entry.index}\`${aliasTag}: \`providerInstanceId="${entry.providerInstanceId}"\`, \`model="${entry.model}"\`${optsPart}`,
    );
  }
  return lines.join("\n");
}

export function resolveModelOptionDescriptors(input: {
  driverKind: ProviderDriverKind;
  models: ReadonlyArray<ServerProviderModel>;
  model: string;
  options: ReadonlyArray<ProviderOptionSelection> | null | undefined;
}): ReadonlyArray<ProviderOptionDescriptor> {
  const capabilities = getProviderModelCapabilities(input.models, input.model, input.driverKind);
  const normalized = withImplicitFastModeDefault(capabilities, input.options ?? undefined);
  return getProviderOptionDescriptors({ caps: capabilities, selections: normalized });
}

export function extractEffortLevelsFromDescriptors(
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
): CustomModelEffortLevels | null {
  const { effort } = splitCustomControls(descriptors);
  if (!effort) return null;
  if (effort.kind === "boolean") {
    return {
      label: effort.descriptor.label,
      descriptor: effort.descriptor,
      choices: [
        { id: "off", label: "Off" },
        { id: "on", label: "On" },
      ],
      value: effort.descriptor.currentValue === true ? "on" : "off",
    };
  }
  const choices = selectableProviderOptionChoices(effort.descriptor);
  if (choices.length < 2) return null;
  const value = getDescriptorStringValue(effort.descriptor) ?? choices[0]?.id ?? "";
  return {
    label: effort.descriptor.label,
    descriptor: effort.descriptor,
    choices,
    value,
  };
}

export function applyOptionChangeToDescriptors(
  descriptors: ReadonlyArray<ProviderOptionDescriptor>,
  descriptorId: string,
  nextValue: string | boolean,
): ReadonlyArray<ProviderOptionSelection> {
  const updated = replaceDescriptorCurrentValue(descriptors, descriptorId, nextValue);
  return buildProviderOptionSelectionsFromDescriptors(updated) ?? [];
}

/** Inline rising effort bars revealed on model row hover/highlight. */
function ModelRowEffortBars(props: {
  levels: CustomModelEffortLevels;
  onPick: (levelId: string) => void;
}) {
  const { choices } = props.levels;
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const index = Math.max(
    0,
    choices.findIndex((choice) => choice.id === props.levels.value),
  );
  const shownIndex = previewIndex ?? index;
  const shownChoice = choices[shownIndex];

  return (
    <span
      className="hidden items-center gap-1.5 group-hover/row:inline-flex group-data-[highlighted=true]/row:inline-flex"
      onPointerLeave={() => setPreviewIndex(null)}
    >
      <span
        className={cn(
          "whitespace-nowrap text-[10px] leading-4 transition-colors",
          previewIndex === null ? "text-muted-foreground" : "font-medium text-foreground",
        )}
      >
        {shownChoice?.label}
      </span>
      <span aria-hidden="true" className="flex h-4.5 items-end">
        {choices.map((choice, at) => (
          <button
            key={choice.id}
            type="button"
            tabIndex={-1}
            title={`${props.levels.label}: ${choice.label}`}
            onPointerEnter={() => setPreviewIndex(at)}
            onClick={(event) => {
              event.stopPropagation();
              props.onPick(choice.id);
            }}
            className="flex h-4.5 w-1.75 cursor-pointer items-end justify-center pb-0.5"
          >
            <span
              className={cn(
                "w-[3px] rounded-[1px] transition-colors",
                at > shownIndex
                  ? "bg-foreground/18"
                  : previewIndex === null
                    ? "bg-foreground/72"
                    : "bg-foreground",
              )}
              style={{ height: 4 + (9 * at) / Math.max(choices.length - 1, 1) }}
            />
          </button>
        ))}
      </span>
    </span>
  );
}

/** Compact floating menu used inside the picker footer for extra select options & permissions. */
function FooterAnchoredPopover(props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger: (ref: React.RefObject<HTMLButtonElement | null>, toggle: () => void) => ReactNode;
  children: ReactNode;
  widthClass?: string;
  align?: "start" | "end";
}) {
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number } | null>(null);

  useLayoutEffect(() => {
    if (!props.open) {
      setPos(null);
      return;
    }
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const estWidth = 256;
    const left =
      props.align === "end"
        ? Math.max(8, Math.min(rect.right - estWidth, window.innerWidth - estWidth - 8))
        : Math.max(8, Math.min(rect.left, window.innerWidth - estWidth - 8));
    const bottom = Math.max(8, window.innerHeight - rect.top + 6);
    setPos({ left, bottom });
  }, [props.open, props.align]);

  useEffect(() => {
    if (!props.open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (
        target &&
        !triggerRef.current?.contains(target) &&
        !popupRef.current?.contains(target)
      ) {
        props.onOpenChange(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        props.onOpenChange(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [props.open, props.onOpenChange]);

  return (
    <>
      {props.trigger(triggerRef, () => props.onOpenChange(!props.open))}
      {props.open && pos
        ? createPortal(
            <div
              ref={popupRef}
              data-custom-model-picker-subpopover="true"
              style={{ left: pos.left, bottom: pos.bottom }}
              className={cn(
                "fixed z-[10020] rounded-xl border border-border/80 bg-popover p-2 text-popover-foreground shadow-xl backdrop-blur-md",
                props.widthClass ?? "w-64",
              )}
            >
              {props.children}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function FooterOptionMenu(props: {
  descriptor: SelectDescriptor;
  onChange: (nextValue: string) => void;
}) {
  const { descriptor, onChange } = props;
  const [open, setOpen] = useState(false);
  const choices = selectableProviderOptionChoices(descriptor);
  const value = getDescriptorStringValue(descriptor) ?? choices[0]?.id ?? "";
  const current = choices.find((c) => c.id === value);
  const isCyber = descriptor.id === "cyberAccessProgram";
  const Icon =
    (descriptor.id === "mode" ? SESSION_MODE_ICONS[value] : OPTION_ICONS[descriptor.id]) ??
    SlidersHorizontalIcon;
  const showsLabel = descriptor.id !== "mode" && descriptor.id !== "contextWindow";
  const cyberActive = isCyber && current !== undefined && current.id !== "standard";
  const showsValue = !isCyber || cyberActive;

  return (
    <FooterAnchoredPopover
      open={open}
      onOpenChange={setOpen}
      align="start"
      widthClass="w-64 max-h-72 overflow-y-auto"
      trigger={(ref, toggle) => (
        <div className={cn(FOOTER_GROUP, "min-w-0 shrink-0")}>
          <button
            ref={ref}
            type="button"
            onClick={toggle}
            aria-label={`${descriptor.label}: ${current?.label ?? ""}`}
            data-checked={cyberActive || undefined}
            className={cn(
              FOOTER_SEGMENT,
              isCyber ? TONE.cyber : TONE.option,
              "max-w-40 min-w-0",
            )}
          >
            <Icon aria-hidden="true" className="size-3 shrink-0" />
            {showsLabel ? (
              <span className="shrink-0">{isCyber ? "Cyber" : descriptor.label}</span>
            ) : null}
            {showsValue ? (
              <span className="truncate text-foreground">{current?.label}</span>
            ) : null}
            <ChevronUpIcon aria-hidden="true" className="size-3 shrink-0 opacity-70" />
          </button>
        </div>
      )}
    >
      <div className="mb-1 px-1.5 text-[10.5px] font-medium text-muted-foreground">
        {descriptor.label}
      </div>
      <div className="flex flex-col gap-0.5">
        {choices.map((choice) => {
          const active = choice.id === value;
          return (
            <button
              key={choice.id}
              type="button"
              onClick={() => {
                if (!active) onChange(choice.id);
                setOpen(false);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                active
                  ? "bg-accent text-foreground font-medium"
                  : "text-foreground/85 hover:bg-accent/70",
              )}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate">{choice.label}</span>
                {choice.description ? (
                  <span className="line-clamp-2 block text-[10.5px] text-muted-foreground">
                    {choice.description}
                  </span>
                ) : null}
              </span>
              {choice.isDefault ? (
                <span className="text-[10px] text-muted-foreground/70">Default</span>
              ) : null}
              {active ? <CheckIcon className="size-3.5 shrink-0 text-primary" /> : null}
            </button>
          );
        })}
      </div>
    </FooterAnchoredPopover>
  );
}

/** Standalone Permissions slider section (used inside both the picker footer menu and standalone permissions popover). */
export function CustomPermissionsSliderSection(props: {
  runtimeMode: RuntimeMode;
  options: ReadonlyArray<CustomRuntimeModeOption>;
  onChange: (mode: RuntimeMode) => void;
}) {
  const choices: CustomStepChoice[] = props.options.map((opt) => ({
    id: opt.mode,
    label: opt.label,
    description: opt.disabledReason ?? opt.description,
    icon: opt.icon,
    toneClassName: RUNTIME_MODE_TONES[opt.mode],
    disabled: opt.disabledReason !== undefined,
  }));

  return (
    <div className="grid gap-1.5 px-1 py-0.5" data-custom-permissions-slider="true">
      <div className="text-[11px] font-medium text-muted-foreground">Permissions</div>
      <CustomStepSlider
        label="Permissions"
        choices={choices}
        value={props.runtimeMode}
        showLabels={false}
        onChange={(next) => props.onChange(next as RuntimeMode)}
      >
        {(choice, previewing) => {
          const opt = props.options.find((entry) => entry.mode === choice.id);
          return (
            <div className="mt-1.5 grid gap-0.5" aria-hidden="true">
              <span
                className={cn(
                  "text-xs font-medium",
                  previewing ? "text-muted-foreground" : "text-foreground",
                )}
              >
                {choice.label}
              </span>
              <span className="min-h-8 text-[11px] leading-4 text-muted-foreground">
                {opt?.disabledReason ?? opt?.description}
              </span>
            </div>
          );
        }}
      </CustomStepSlider>
    </div>
  );
}

export interface CustomModelPickerPanelProps {
  instanceEntries: ReadonlyArray<ProviderInstanceEntry>;
  /** Optional model list override per instance (e.g., honors hidden/custom settings in composer). */
  modelsByInstance?: ReadonlyMap<ProviderInstanceId, ReadonlyArray<ServerProviderModel>>;
  activeInstanceId: ProviderInstanceId;
  activeModel: string;
  activeOptions: ReadonlyArray<ProviderOptionSelection> | null | undefined;
  /** Remembered options by provider -> model for hover effort bar previews on non-active rows. */
  rememberedOptionsByProvider?: Partial<
    Record<ProviderInstanceId, Partial<Record<string, ReadonlyArray<ProviderOptionSelection>>>>
  >;
  favorites?: ReadonlyArray<CustomModelFavoriteRef> | undefined;
  onToggleFavorite?: ((instanceId: ProviderInstanceId, slug: string) => void) | undefined;
  /** Optional persisted favorite aliases & saved effort/option presets. */
  favoritePresets?: Readonly<Record<string, FavoriteModelPreset>> | undefined;
  onUpdateFavoritePreset?: ((modelKey: string, patch: FavoriteModelPreset | null) => void) | undefined;
  /** Inserts a formatted delegate_task snippet for the selected/listed favorites into the composer. */
  onInsertFavoritesPrompt?: ((text: string) => void) | undefined;
  lockedProvider?: ProviderDriverKind | null | undefined;
  lockedContinuationGroupKey?: string | null | undefined;
  /** Optional multi-model selection support (used on new draft threads). */
  multiSelect?: boolean | undefined;
  selectedModels?: ReadonlyArray<ModelSelection> | null | undefined;
  onToggleMultiModel?: ((instanceId: ProviderInstanceId, model: string) => void) | undefined;
  /** Optional Ultrathink body-text lock notice (Claude prompt-injected effort). */
  ultrathinkLocked?: boolean | undefined;
  /** Optional Permissions slider in the footer (composer mode). */
  runtimeMode?: RuntimeMode | undefined;
  runtimeModeOptions?: ReadonlyArray<CustomRuntimeModeOption> | undefined;
  onRuntimeModeChange?: ((mode: RuntimeMode) => void) | undefined;
  /** Called when selecting a model (optionally with an explicit effort/option set from hover bars). */
  onSelectModel: (
    instanceId: ProviderInstanceId,
    model: string,
    explicitOptions?: ReadonlyArray<ProviderOptionSelection>,
  ) => void;
  /** Called when changing an option (effort slider, Fast, Ultracode, ACP select/bool) on the active model. */
  onChangeActiveOptions: (options: ReadonlyArray<ProviderOptionSelection>) => void;
  /** Optional callback to open provider settings (+ button). */
  onAddProvider?: (() => void) | undefined;
  /** Optional 1-click fallback to T3's stock picker. */
  onSwitchToStock?: (() => void) | undefined;
  onClose: () => void;
  /** Compact mode slightly tightens height for modal sub-pickers (Council / Swarm). */
  compact?: boolean | undefined;
}

interface FlatPickerModel {
  readonly key: string;
  readonly instanceId: ProviderInstanceId;
  readonly driverKind: ProviderDriverKind;
  readonly instanceDisplayName: string;
  readonly instanceAccentColor?: string | undefined;
  readonly acpRegistryAgentId?: string | undefined;
  readonly acpRegistryIconUrl?: string | undefined;
  readonly model: ServerProviderModel;
  readonly displayName: string;
}

/**
 * Redesigned unified Model + Effort + Options + Permissions Picker panel:
 * - Horizontal scrollable provider rail across the top (Favorites + all enabled providers)
 * - Instant search across all providers + keyboard navigation
 * - Inline hover effort bars on every model row (1-click model + effort pick)
 * - Stacked bottom Effort slider with cool-to-warm heat fill
 * - Compact scrollable footer for Fast/Ultracode/Cyber/ACP options + Permissions StepSlider
 */
export function CustomModelPickerPanel(props: CustomModelPickerPanelProps) {
  const visibleEntries = useMemo(() => {
    const enabled = props.instanceEntries.filter((e) => e.enabled);
    return enabled.length > 0 ? enabled : props.instanceEntries;
  }, [props.instanceEntries]);

  const favoritesSet = useMemo(
    () => new Set((props.favorites ?? []).map((f) => providerModelKey(f.provider, f.model))),
    [props.favorites],
  );
  const favoriteIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    (props.favorites ?? []).forEach((f, idx) => {
      map.set(providerModelKey(f.provider, f.model), idx + 1);
    });
    return map;
  }, [props.favorites]);
  const showFavoritesTab = props.favorites !== undefined;

  const [selectedTab, setSelectedTab] = useState<ProviderInstanceId | "favorites">(() => {
    if (visibleEntries.some((e) => e.instanceId === props.activeInstanceId)) {
      return props.activeInstanceId;
    }
    return visibleEntries[0]?.instanceId ?? props.activeInstanceId;
  });
  const [searchQuery, setSearchQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [permissionsOpen, setPermissionsOpen] = useState(false);
  const [checkedFavKeys, setCheckedFavKeys] = useState<Set<string>>(() => new Set());
  const [editingAliasKey, setEditingAliasKey] = useState<string | null>(null);
  const [aliasDraft, setAliasDraft] = useState("");
  const [favCopiedFlash, setFavCopiedFlash] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    searchInputRef.current?.focus({ preventScroll: true });
  }, []);

  const entryById = useMemo(
    () => new Map(visibleEntries.map((e) => [e.instanceId, e] as const)),
    [visibleEntries],
  );

  const isEntryLocked = (entry: ProviderInstanceEntry): boolean => {
    if (!props.lockedProvider) return false;
    if (entry.driverKind !== props.lockedProvider) return true;
    if (
      props.lockedContinuationGroupKey &&
      entry.continuationGroupKey !== props.lockedContinuationGroupKey
    ) {
      return true;
    }
    return false;
  };

  const modelsForEntry = (entry: ProviderInstanceEntry): ReadonlyArray<ServerProviderModel> =>
    props.modelsByInstance?.get(entry.instanceId) ?? entry.models;

  const allFlatModels = useMemo<FlatPickerModel[]>(() => {
    const items: FlatPickerModel[] = [];
    for (const entry of visibleEntries) {
      if (isEntryLocked(entry)) continue;
      const models = modelsForEntry(entry);
      for (const model of models) {
        items.push({
          key: providerModelKey(entry.instanceId, model.slug),
          instanceId: entry.instanceId,
          driverKind: entry.driverKind,
          instanceDisplayName: entry.displayName,
          instanceAccentColor: entry.accentColor,
          acpRegistryAgentId: entry.acpRegistryAgentId,
          acpRegistryIconUrl: entry.acpRegistryIconUrl,
          model,
          displayName: getDisplayModelName(model),
        });
      }
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleEntries, props.modelsByInstance, props.lockedProvider, props.lockedContinuationGroupKey]);

  const query = searchQuery.trim().toLowerCase();

  const displayedModels = useMemo<FlatPickerModel[]>(() => {
    if (query.length > 0) {
      return allFlatModels.filter((item) => {
        const alias = props.favoritePresets?.[item.key]?.alias ?? "";
        const favIdx = favoriteIndexByKey.get(item.key);
        const hay = `${item.displayName} ${item.model.name} ${item.model.slug} ${item.model.subProvider ?? ""} ${item.instanceDisplayName} ${alias ? `@${alias}` : ""} ${favIdx ? `#${favIdx}` : ""}`.toLowerCase();
        return hay.includes(query);
      });
    }
    if (selectedTab === "favorites") {
      return allFlatModels
        .filter((item) => favoritesSet.has(item.key))
        .sort(
          (a, b) =>
            (favoriteIndexByKey.get(a.key) ?? 999) - (favoriteIndexByKey.get(b.key) ?? 999),
        );
    }
    return allFlatModels.filter((item) => item.instanceId === selectedTab);
  }, [allFlatModels, query, selectedTab, favoritesSet, favoriteIndexByKey, props.favoritePresets]);

  useEffect(() => {
    const activeIdx = displayedModels.findIndex(
      (item) => item.instanceId === props.activeInstanceId && item.model.slug === props.activeModel,
    );
    setHighlightedIndex(activeIdx >= 0 ? activeIdx : 0);
  }, [selectedTab, query, displayedModels.length, props.activeInstanceId, props.activeModel]);

  const groupedSections = useMemo<
    Array<{ readonly label: string | null; readonly items: FlatPickerModel[] }>
  >(() => {
    if (query.length > 0 || selectedTab === "favorites") {
      return [{ label: null, items: displayedModels }];
    }
    const ungrouped: FlatPickerModel[] = [];
    const bySub = new Map<string, FlatPickerModel[]>();
    for (const item of displayedModels) {
      const sub = item.model.subProvider?.trim();
      if (!sub) {
        ungrouped.push(item);
      } else {
        const list = bySub.get(sub);
        if (list) list.push(item);
        else bySub.set(sub, [item]);
      }
    }
    if (bySub.size === 0) {
      return [{ label: null, items: displayedModels }];
    }
    const sections: Array<{ readonly label: string | null; readonly items: FlatPickerModel[] }> = [];
    if (ungrouped.length > 0) {
      sections.push({ label: null, items: ungrouped });
    }
    for (const [label, items] of bySub) {
      sections.push({ label, items });
    }
    return sections;
  }, [displayedModels, query, selectedTab]);

  // Flat index lookup for keyboard highlight
  const flatIndexByKey = useMemo(() => {
    const map = new Map<string, number>();
    displayedModels.forEach((item, idx) => map.set(item.key, idx));
    return map;
  }, [displayedModels]);

  // Active model descriptors & controls
  const activeEntry = entryById.get(props.activeInstanceId) ?? visibleEntries[0] ?? null;
  const activeEntryModels = activeEntry ? modelsForEntry(activeEntry) : [];
  const activeModelObj = activeEntryModels.find((m) => m.slug === props.activeModel) ?? null;
  const activeDescriptors = useMemo(() => {
    if (!activeEntry) return [];
    return resolveModelOptionDescriptors({
      driverKind: activeEntry.driverKind,
      models: activeEntryModels,
      model: props.activeModel,
      options: props.activeOptions,
    });
  }, [activeEntry, activeEntryModels, props.activeModel, props.activeOptions]);

  const activeControls = useMemo(
    () => splitCustomControls(activeDescriptors),
    [activeDescriptors],
  );
  const activeEffortLevels = useMemo(
    () => extractEffortLevelsFromDescriptors(activeDescriptors),
    [activeDescriptors],
  );

  const selectedMultiKeys = useMemo(() => {
    if (!props.selectedModels) return null;
    return new Set(props.selectedModels.map((s) => providerModelKey(s.instanceId, s.model)));
  }, [props.selectedModels]);

  const showBadges = useMemo(() => hasInstanceBadge(visibleEntries), [visibleEntries]);

  const getRowEffortLevels = (item: FlatPickerModel): CustomModelEffortLevels | null => {
    const isActive =
      item.instanceId === props.activeInstanceId && item.model.slug === props.activeModel;
    if (isActive) {
      return props.ultrathinkLocked ? null : activeEffortLevels;
    }
    const entry = entryById.get(item.instanceId);
    if (!entry) return null;
    const remembered =
      props.favoritePresets?.[item.key]?.options ??
      props.rememberedOptionsByProvider?.[item.instanceId]?.[item.model.slug];
    const descriptors = resolveModelOptionDescriptors({
      driverKind: entry.driverKind,
      models: modelsForEntry(entry),
      model: item.model.slug,
      options: remembered,
    });
    return extractEffortLevelsFromDescriptors(descriptors);
  };

  const handleRowPickEffort = (item: FlatPickerModel, levelId: string) => {
    const isActive =
      item.instanceId === props.activeInstanceId && item.model.slug === props.activeModel;
    if (isActive) {
      if (!activeEffortLevels) return;
      const nextVal =
        activeEffortLevels.descriptor.type === "boolean" ? levelId === "on" : levelId;
      const nextOptions = applyOptionChangeToDescriptors(
        activeDescriptors,
        activeEffortLevels.descriptor.id,
        nextVal,
      );
      if (favoritesSet.has(item.key) && props.onUpdateFavoritePreset) {
        props.onUpdateFavoritePreset(item.key, {
          options: [...nextOptions],
          effortHint: levelId,
        });
      }
      props.onChangeActiveOptions(nextOptions);
      return;
    }
    const entry = entryById.get(item.instanceId);
    if (!entry) return;
    const remembered =
      props.favoritePresets?.[item.key]?.options ??
      props.rememberedOptionsByProvider?.[item.instanceId]?.[item.model.slug];
    const descriptors = resolveModelOptionDescriptors({
      driverKind: entry.driverKind,
      models: modelsForEntry(entry),
      model: item.model.slug,
      options: remembered,
    });
    const effort = extractEffortLevelsFromDescriptors(descriptors);
    if (!effort) {
      props.onSelectModel(item.instanceId, item.model.slug);
      return;
    }
    const nextVal = effort.descriptor.type === "boolean" ? levelId === "on" : levelId;
    const nextOptions = applyOptionChangeToDescriptors(descriptors, effort.descriptor.id, nextVal);
    if (favoritesSet.has(item.key) && props.onUpdateFavoritePreset) {
      props.onUpdateFavoritePreset(item.key, {
        options: [...nextOptions],
        effortHint: levelId,
      });
    }
    props.onSelectModel(item.instanceId, item.model.slug, nextOptions);
  };

  const buildSubagentFavoriteSnippet = () => {
    const source =
      checkedFavKeys.size > 0
        ? displayedModels.filter((item) => checkedFavKeys.has(item.key))
        : displayedModels;
    const entries: SubagentFavoriteEntry[] = source.map((item, idx) => {
      const preset = props.favoritePresets?.[item.key];
      const remembered =
        preset?.options ??
        props.rememberedOptionsByProvider?.[item.instanceId]?.[item.model.slug];
      return {
        index: favoriteIndexByKey.get(item.key) ?? idx + 1,
        providerInstanceId: String(item.instanceId),
        model: item.model.slug,
        displayName: item.displayName,
        alias: preset?.alias,
        options: remembered,
      };
    });
    return formatFavoritesForSubagents(entries);
  };

  const tabIds = useMemo<Array<ProviderInstanceId | "favorites">>(() => {
    const ids: Array<ProviderInstanceId | "favorites"> = [];
    if (showFavoritesTab) ids.push("favorites");
    for (const entry of visibleEntries) {
      if (!isEntryLocked(entry)) ids.push(entry.instanceId);
    }
    return ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showFavoritesTab, visibleEntries, props.lockedProvider, props.lockedContinuationGroupKey]);

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((i) => Math.min(displayedModels.length - 1, i + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((i) => Math.max(0, i - 1));
      return;
    }
    if (e.key === "Enter") {
      e.preventDefault();
      const target = displayedModels[highlightedIndex];
      if (target) {
        if (props.multiSelect && props.onToggleMultiModel) {
          props.onToggleMultiModel(target.instanceId, target.model.slug);
        } else {
          props.onSelectModel(target.instanceId, target.model.slug);
          props.onClose();
        }
      }
      return;
    }
    if (
      (e.key === "ArrowLeft" || e.key === "ArrowRight") &&
      searchQuery.length === 0 &&
      tabIds.length > 1
    ) {
      e.preventDefault();
      const idx = tabIds.indexOf(selectedTab);
      const delta = e.key === "ArrowRight" ? 1 : -1;
      const next = tabIds[((idx < 0 ? 0 : idx) + delta + tabIds.length) % tabIds.length];
      if (next) setSelectedTab(next);
    }
  };

  const activePermissionOpt = props.runtimeMode
    ? props.runtimeModeOptions?.find((o) => o.mode === props.runtimeMode)
    : undefined;
  const ActivePermIcon =
    activePermissionOpt?.icon ?? (props.runtimeMode ? runtimeModeConfig[props.runtimeMode].icon : null);

  const hasFooterOptions =
    Boolean(activeControls.fastToggle) ||
    Boolean(activeControls.speedSelect) ||
    Boolean(activeControls.ultracodeToggle) ||
    activeControls.others.length > 0;
  const hasFooter =
    hasFooterOptions ||
    Boolean(props.runtimeMode && props.runtimeModeOptions && props.onRuntimeModeChange) ||
    Boolean(props.onSwitchToStock);

  return (
    <div
      data-custom-model-picker-panel="true"
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border border-border/80 bg-popover text-popover-foreground shadow-2xl backdrop-blur-md",
        props.compact ? "h-[24rem] w-[24rem] max-w-[calc(100vw-16px)]" : "h-[28.5rem] w-[27rem] max-w-[calc(100vw-16px)]",
      )}
    >
      {/* Top Horizontal Provider Strip */}
      <div className="flex shrink-0 items-center gap-0.5 border-b border-border/60 bg-muted/35 px-2 py-1.5">
        <div
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {showFavoritesTab ? (
            <button
              type="button"
              onClick={() => {
                setSelectedTab("favorites");
                searchInputRef.current?.focus({ preventScroll: true });
              }}
              aria-pressed={selectedTab === "favorites"}
              title="Favorites"
              className={cn(
                "relative flex h-8 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors",
                selectedTab === "favorites"
                  ? "bg-primary/25 text-foreground"
                  : "text-muted-foreground hover:bg-foreground/10 hover:text-foreground",
              )}
            >
              <StarIcon className="size-4 fill-current" />
            </button>
          ) : null}

          {visibleEntries.map((entry) => {
            const locked = isEntryLocked(entry);
            const active = selectedTab === entry.instanceId;
            const ready = isProviderInstancePickerReady(entry);
            const showBadge = showBadges && shouldShowInstanceBadge(entry, visibleEntries);
            return (
              <button
                key={entry.instanceId}
                type="button"
                disabled={locked}
                onClick={() => {
                  setSelectedTab(entry.instanceId);
                  searchInputRef.current?.focus({ preventScroll: true });
                }}
                aria-pressed={active}
                title={
                  locked
                    ? `${entry.displayName} is unavailable in this started thread. Start a new thread to switch providers.`
                    : `${entry.displayName}${!ready ? " (not ready)" : ""}`
                }
                className={cn(
                  "relative flex h-8 w-8.5 shrink-0 cursor-pointer items-center justify-center rounded-lg transition-colors disabled:cursor-not-allowed disabled:opacity-35",
                  active
                    ? "bg-primary/25 text-foreground ring-1 ring-primary/35"
                    : "hover:bg-foreground/10",
                  !ready && !locked && "opacity-60",
                )}
              >
                <ProviderInstanceIcon
                  driverKind={entry.driverKind}
                  displayName={entry.displayName}
                  accentColor={entry.accentColor}
                  acpRegistryAgentId={entry.acpRegistryAgentId}
                  acpRegistryIconUrl={entry.acpRegistryIconUrl}
                  showBadge={showBadge}
                  className="size-5"
                  iconClassName="size-4.5"
                />
              </button>
            );
          })}
        </div>

        {props.onAddProvider ? (
          <button
            type="button"
            onClick={() => {
              props.onClose();
              props.onAddProvider?.();
            }}
            title="Provider settings / Add provider"
            className="flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
          >
            <PlusIcon className="size-3.5" />
          </button>
        ) : null}
      </div>

      {/* Search Row */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border/50 bg-muted/20 px-3 py-1.5">
        <SearchIcon className="size-3.5 shrink-0 text-muted-foreground/75" />
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Search models across all providers..."
          className="min-w-0 flex-1 bg-transparent text-xs text-foreground placeholder:text-muted-foreground/70 focus:outline-none"
        />
        {searchQuery ? (
          <button
            type="button"
            onClick={() => {
              setSearchQuery("");
              searchInputRef.current?.focus({ preventScroll: true });
            }}
            className="rounded p-0.5 text-muted-foreground hover:text-foreground"
            aria-label="Clear search"
          >
            <XIcon className="size-3" />
          </button>
        ) : null}
      </div>

      {/* Favorites Subagent Action Strip */}
      {selectedTab === "favorites" && query.length === 0 && displayedModels.length > 0 ? (
        <div className="flex shrink-0 items-center justify-between gap-1.5 border-b border-border/50 bg-amber-500/[0.06] px-2.5 py-1 text-[10.5px]">
          <div className="flex items-center gap-1.5 text-muted-foreground">
            {checkedFavKeys.size > 0 ? (
              <>
                <span className="font-medium text-primary">
                  {checkedFavKeys.size} picked
                </span>
                <button
                  type="button"
                  onClick={() => setCheckedFavKeys(new Set())}
                  className="rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                >
                  Clear
                </button>
              </>
            ) : (
              <>
                <span>Check rows to pick</span>
                <button
                  type="button"
                  onClick={() => setCheckedFavKeys(new Set(displayedModels.map((m) => m.key)))}
                  className="rounded px-1 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
                >
                  All
                </button>
              </>
            )}
          </div>
          <div className="flex items-center gap-1">
            {props.onInsertFavoritesPrompt ? (
              <button
                type="button"
                onClick={() => {
                  const snippet = buildSubagentFavoriteSnippet();
                  if (snippet) {
                    props.onInsertFavoritesPrompt?.(snippet);
                    setCheckedFavKeys(new Set());
                    props.onClose();
                  }
                }}
                className={cn(
                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium transition-colors",
                  checkedFavKeys.size > 0
                    ? "bg-primary text-primary-foreground hover:bg-primary/90"
                    : "bg-primary/15 text-primary hover:bg-primary/25",
                )}
                title={
                  checkedFavKeys.size > 0
                    ? `Insert ${checkedFavKeys.size} selected favorite(s) for delegate_task`
                    : `Insert all ${displayedModels.length} favorites for delegate_task`
                }
              >
                <SendIcon className="size-2.5" />
                <span>
                  {checkedFavKeys.size > 0
                    ? `Insert (${checkedFavKeys.size})`
                    : `Insert all (${displayedModels.length})`}
                </span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                const snippet = buildSubagentFavoriteSnippet();
                if (snippet) {
                  void navigator.clipboard?.writeText(snippet);
                  setFavCopiedFlash(true);
                  window.setTimeout(() => setFavCopiedFlash(false), 1400);
                }
              }}
              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-muted-foreground transition-colors hover:bg-foreground/10 hover:text-foreground"
              title="Copy delegate_task favorite config(s) to clipboard"
            >
              <CopyIcon className="size-2.5" />
              <span>
                {favCopiedFlash
                  ? "Copied"
                  : checkedFavKeys.size > 0
                    ? `Copy (${checkedFavKeys.size})`
                    : "Copy all"}
              </span>
            </button>
          </div>
        </div>
      ) : null}

      {/* Scrollable Model List */}
      <div
        ref={listContainerRef}
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-1.5 py-1.5"
      >
        {displayedModels.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center gap-1 px-4 py-8 text-center text-xs text-muted-foreground">
            <span>
              {selectedTab === "favorites" && query.length === 0
                ? "No favorite models yet — click the star on any model."
                : "No matching models."}
            </span>
          </div>
        ) : (
          groupedSections.map((section, sectionIdx) => (
            <div key={section.label ?? `sec-${sectionIdx}`} className={cn(sectionIdx > 0 && "mt-2")}>
              {section.label ? (
                <div className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/75">
                  {section.label}
                </div>
              ) : null}
              <div className="flex flex-col gap-0.5">
                {section.items.map((item) => {
                  const flatIdx = flatIndexByKey.get(item.key) ?? -1;
                  const isActive =
                    item.instanceId === props.activeInstanceId &&
                    item.model.slug === props.activeModel;
                  const isMultiChecked = selectedMultiKeys?.has(item.key) ?? false;
                  const isSelected = props.multiSelect ? isMultiChecked || isActive : isActive;
                  const isHighlighted = flatIdx === highlightedIndex;
                  const isFav = favoritesSet.has(item.key);
                  const favIndex = favoriteIndexByKey.get(item.key);
                  const favAlias = props.favoritePresets?.[item.key]?.alias;
                  const isFavChecked = checkedFavKeys.has(item.key);
                  const showFavCheckbox = selectedTab === "favorites" && query.length === 0 && !props.multiSelect;
                  const rowEffort = getRowEffortLevels(item);
                  const showProviderIcon = query.length > 0 || selectedTab === "favorites";

                  return (
                    <div
                      key={item.key}
                      role="option"
                      aria-selected={isSelected}
                      data-highlighted={isHighlighted ? "true" : undefined}
                      onPointerEnter={() => {
                        if (flatIdx >= 0) setHighlightedIndex(flatIdx);
                      }}
                      onClick={() => {
                        if (editingAliasKey === item.key) return;
                        if (props.multiSelect && props.onToggleMultiModel) {
                          props.onToggleMultiModel(item.instanceId, item.model.slug);
                        } else {
                          const presetOpts = props.favoritePresets?.[item.key]?.options;
                          props.onSelectModel(
                            item.instanceId,
                            item.model.slug,
                            presetOpts && presetOpts.length > 0 ? presetOpts : undefined,
                          );
                        }
                      }}
                      onDoubleClick={() => {
                        if (!props.multiSelect && editingAliasKey !== item.key) {
                          const presetOpts = props.favoritePresets?.[item.key]?.options;
                          props.onSelectModel(
                            item.instanceId,
                            item.model.slug,
                            presetOpts && presetOpts.length > 0 ? presetOpts : undefined,
                          );
                          props.onClose();
                        }
                      }}
                      className={cn(
                        "group/row flex h-8 cursor-pointer items-center justify-between gap-2 rounded-lg px-2 text-xs transition-colors select-none",
                        isActive
                          ? "bg-accent/90 font-medium text-foreground"
                          : isHighlighted
                            ? "bg-accent/55 text-foreground"
                            : "text-foreground/90 hover:bg-accent/55",
                      )}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-1.5">
                        {showFavCheckbox ? (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              setCheckedFavKeys((prev) => {
                                const next = new Set(prev);
                                if (next.has(item.key)) next.delete(item.key);
                                else next.add(item.key);
                                return next;
                              });
                            }}
                            title={
                              isFavChecked
                                ? "Uncheck from subagent selection"
                                : "Check to include in subagent insert/copy"
                            }
                            className={cn(
                              "flex size-3.5 shrink-0 items-center justify-center rounded border transition-colors",
                              isFavChecked
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border/80 bg-background/60 hover:border-primary/70",
                            )}
                          >
                            {isFavChecked ? <CheckIcon className="size-2.5" /> : null}
                          </button>
                        ) : props.multiSelect ? (
                          <span
                            className={cn(
                              "flex size-3.5 shrink-0 items-center justify-center rounded border",
                              isSelected
                                ? "border-primary bg-primary text-primary-foreground"
                                : "border-border/80 bg-background/60",
                            )}
                          >
                            {isSelected ? <CheckIcon className="size-2.5" /> : null}
                          </span>
                        ) : isActive ? (
                          <CheckIcon className="size-3.5 shrink-0 text-primary" />
                        ) : (
                          <span className="size-3.5 shrink-0" />
                        )}

                        {selectedTab === "favorites" && favIndex ? (
                          <span className="shrink-0 font-mono text-[10px] text-muted-foreground/80">
                            #{favIndex}
                          </span>
                        ) : null}

                        {showProviderIcon ? (
                          <ProviderInstanceIcon
                            driverKind={item.driverKind}
                            displayName={item.instanceDisplayName}
                            accentColor={item.instanceAccentColor}
                            acpRegistryAgentId={item.acpRegistryAgentId}
                            acpRegistryIconUrl={item.acpRegistryIconUrl}
                            className="size-4 shrink-0"
                            iconClassName="size-3.5"
                          />
                        ) : null}

                        {editingAliasKey === item.key ? (
                          <input
                            type="text"
                            autoFocus
                            value={aliasDraft}
                            onClick={(e) => e.stopPropagation()}
                            onChange={(e) => setAliasDraft(e.target.value)}
                            onKeyDown={(e) => {
                              e.stopPropagation();
                              if (e.key === "Enter") {
                                props.onUpdateFavoritePreset?.(item.key, {
                                  alias: aliasDraft.trim(),
                                });
                                setEditingAliasKey(null);
                              } else if (e.key === "Escape") {
                                setEditingAliasKey(null);
                              }
                            }}
                            onBlur={() => {
                              props.onUpdateFavoritePreset?.(item.key, {
                                alias: aliasDraft.trim(),
                              });
                              setEditingAliasKey(null);
                            }}
                            placeholder="alias (e.g. coral-fast)"
                            className="h-5 min-w-0 flex-1 rounded border border-primary/60 bg-background px-1.5 text-[11px] text-foreground focus:outline-none"
                          />
                        ) : (
                          <>
                            <span className="min-w-0 truncate">{item.displayName}</span>
                            {favAlias ? (
                              <span className="shrink-0 rounded bg-amber-500/15 px-1 py-0.25 font-mono text-[9.5px] text-amber-500">
                                @{favAlias}
                              </span>
                            ) : null}
                          </>
                        )}

                        {item.model.badge === "new" ? (
                          <span className="shrink-0 rounded bg-primary/15 px-1 py-0.25 text-[9.5px] font-semibold uppercase tracking-wide text-primary">
                            New
                          </span>
                        ) : null}
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        {rowEffort && editingAliasKey !== item.key ? (
                          <ModelRowEffortBars
                            levels={rowEffort}
                            onPick={(lvl) => handleRowPickEffort(item, lvl)}
                          />
                        ) : null}

                        {selectedTab === "favorites" &&
                        props.onUpdateFavoritePreset &&
                        editingAliasKey !== item.key ? (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingAliasKey(item.key);
                              setAliasDraft(favAlias ?? "");
                            }}
                            title={favAlias ? `Edit alias (@${favAlias})` : "Set short @alias"}
                            className="flex size-5 items-center justify-center rounded text-muted-foreground/60 opacity-0 transition-opacity hover:text-foreground group-hover/row:opacity-100 group-data-[highlighted=true]/row:opacity-100"
                          >
                            <TagIcon className="size-3" />
                          </button>
                        ) : null}

                        {props.onToggleFavorite ? (
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={(e) => {
                              e.stopPropagation();
                              props.onToggleFavorite?.(item.instanceId, item.model.slug);
                            }}
                            title={isFav ? "Remove from favorites" : "Add to favorites"}
                            className={cn(
                              "flex size-5 items-center justify-center rounded transition-opacity",
                              isFav
                                ? "text-amber-400 opacity-100"
                                : "text-muted-foreground/60 opacity-0 hover:text-foreground group-hover/row:opacity-100 group-data-[highlighted=true]/row:opacity-100",
                            )}
                          >
                            <StarIcon className={cn("size-3", isFav && "fill-current")} />
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Stacked Bottom Effort Slider Section */}
      <div className="shrink-0 border-t border-border/70 bg-muted/35 px-3 pt-2.5 pb-3">
        <div className="mb-2 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <div className="flex min-w-0 items-center gap-1.5">
            {activeEntry ? (
              <ProviderInstanceIcon
                driverKind={activeEntry.driverKind}
                displayName={activeEntry.displayName}
                accentColor={activeEntry.accentColor}
                acpRegistryAgentId={activeEntry.acpRegistryAgentId}
                acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
                className="size-3.5 shrink-0"
                iconClassName="size-3.5"
              />
            ) : null}
            <span className="min-w-0 truncate font-medium text-foreground/90">
              {activeModelObj ? getDisplayModelName(activeModelObj) : props.activeModel || "Model"}
            </span>
          </div>
          {activeEffortLevels ? (
            <span className="shrink-0 text-[10.5px] text-muted-foreground">
              {activeEffortLevels.label}
            </span>
          ) : null}
        </div>

        {props.ultrathinkLocked ? (
          <div className="mb-1.5 text-[11px] text-muted-foreground/85">
            Effort is locked by <code className="font-mono">Ultrathink</code> in your prompt.
          </div>
        ) : null}

        {activeEffortLevels ? (
          <CustomStepSlider
            label={activeEffortLevels.label}
            choices={activeEffortLevels.choices}
            value={activeEffortLevels.value}
            disabled={props.ultrathinkLocked}
            toneAt={effortHeatColor}
            onChange={(nextId) => {
              const nextVal =
                activeEffortLevels.descriptor.type === "boolean" ? nextId === "on" : nextId;
              props.onChangeActiveOptions(
                applyOptionChangeToDescriptors(
                  activeDescriptors,
                  activeEffortLevels.descriptor.id,
                  nextVal,
                ),
              );
            }}
          />
        ) : (
          <div className="px-0.5 text-[11px] text-muted-foreground">No effort levels</div>
        )}
      </div>

      {/* Compact Wrapping Footer: Speed / Ultracode / All Extra Provider Options (Cloud Machine, Dock, Project, Captain, etc.) / Permissions */}
      {hasFooter ? (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-t border-border/70 bg-muted/45 px-2.5 py-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
            {/* Fast boolean toggle */}
            {activeControls.fastToggle ? (
              <div className={FOOTER_GROUP}>
                <button
                  type="button"
                  aria-pressed={activeControls.fastToggle.currentValue === true}
                  data-checked={activeControls.fastToggle.currentValue === true || undefined}
                  onClick={() =>
                    props.onChangeActiveOptions(
                      applyOptionChangeToDescriptors(
                        activeDescriptors,
                        activeControls.fastToggle!.id,
                        activeControls.fastToggle!.currentValue !== true,
                      ),
                    )
                  }
                  className={cn(FOOTER_SEGMENT, TONE.fast)}
                >
                  <FastBolt ultra={false} />
                  <span>Fast</span>
                </button>
              </div>
            ) : null}

            {/* Speed / Service Tier select */}
            {!activeControls.fastToggle && activeControls.speedSelect ? (() => {
              const speedSelect = activeControls.speedSelect;
              const choices = selectableProviderOptionChoices(speedSelect);
              const standard = choices.find((c) => NEUTRAL_SPEED_IDS.has(c.id));
              const currentVal = getDescriptorStringValue(speedSelect) ?? "";
              const toggleChoices = choices.filter((c) => c !== standard);
              if (toggleChoices.length === 0) return null;
              return (
                <div className={FOOTER_GROUP}>
                  {toggleChoices.map((choice) => {
                    const pressed = choice.id === currentVal;
                    return (
                      <button
                        key={choice.id}
                        type="button"
                        aria-pressed={pressed}
                        data-checked={pressed || undefined}
                        title={choice.description}
                        onClick={() =>
                          props.onChangeActiveOptions(
                            applyOptionChangeToDescriptors(
                              activeDescriptors,
                              speedSelect.id,
                              pressed && standard ? standard.id : choice.id,
                            ),
                          )
                        }
                        className={cn(FOOTER_SEGMENT, TONE.fast)}
                      >
                        <FastBolt ultra={choice.label === "Ultrafast"} />
                        <span>{choice.label}</span>
                      </button>
                    );
                  })}
                </div>
              );
            })() : null}

            {/* Ultracode toggle */}
            {activeControls.ultracodeToggle ? (
              <div className={FOOTER_GROUP}>
                <button
                  type="button"
                  aria-pressed={activeControls.ultracodeToggle.currentValue === true}
                  data-checked={activeControls.ultracodeToggle.currentValue === true || undefined}
                  title={activeControls.ultracodeToggle.description}
                  onClick={() =>
                    props.onChangeActiveOptions(
                      applyOptionChangeToDescriptors(
                        activeDescriptors,
                        activeControls.ultracodeToggle!.id,
                        activeControls.ultracodeToggle!.currentValue !== true,
                      ),
                    )
                  }
                  className={cn(FOOTER_SEGMENT, TONE.ultracode)}
                >
                  <WorkflowIcon className="size-3" />
                  <span>{activeControls.ultracodeToggle.label}</span>
                </button>
              </div>
            ) : null}

            {/* All other provider selects & booleans (Cyber, Mistral mode, Perch mode/persona/subagent/chat, Amp exec-env/perm) */}
            {activeControls.others.map((ctrl) =>
              ctrl.kind === "select" ? (
                <FooterOptionMenu
                  key={ctrl.descriptor.id}
                  descriptor={ctrl.descriptor}
                  onChange={(nextVal) =>
                    props.onChangeActiveOptions(
                      applyOptionChangeToDescriptors(activeDescriptors, ctrl.descriptor.id, nextVal),
                    )
                  }
                />
              ) : (
                <div key={ctrl.descriptor.id} className={FOOTER_GROUP}>
                  <button
                    type="button"
                    aria-pressed={ctrl.descriptor.currentValue === true}
                    data-checked={ctrl.descriptor.currentValue === true || undefined}
                    title={ctrl.descriptor.description}
                    onClick={() =>
                      props.onChangeActiveOptions(
                        applyOptionChangeToDescriptors(
                          activeDescriptors,
                          ctrl.descriptor.id,
                          ctrl.descriptor.currentValue !== true,
                        ),
                      )
                    }
                    className={cn(FOOTER_SEGMENT, TONE.option)}
                  >
                    <span>{ctrl.descriptor.label}</span>
                  </button>
                </div>
              ),
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {/* Permissions StepSlider menu (composer mode) */}
            {props.runtimeMode && props.runtimeModeOptions && props.onRuntimeModeChange ? (
              <FooterAnchoredPopover
                open={permissionsOpen}
                onOpenChange={setPermissionsOpen}
                align="end"
                widthClass="w-72"
                trigger={(ref, toggle) => (
                  <div className={FOOTER_GROUP}>
                    <button
                      ref={ref}
                      type="button"
                      onClick={toggle}
                      data-checked="true"
                      className={cn(FOOTER_SEGMENT, RUNTIME_MODE_TONES[props.runtimeMode!])}
                      title="Thread permissions"
                    >
                      {ActivePermIcon ? <ActivePermIcon className="size-3 shrink-0" /> : null}
                      <span className="max-w-24 truncate">
                        {activePermissionOpt?.label ?? props.runtimeMode}
                      </span>
                      <ChevronUpIcon className="size-3 shrink-0 opacity-70" />
                    </button>
                  </div>
                )}
              >
                <CustomPermissionsSliderSection
                  runtimeMode={props.runtimeMode}
                  options={props.runtimeModeOptions}
                  onChange={props.onRuntimeModeChange}
                />
              </FooterAnchoredPopover>
            ) : null}

            {/* 1-click Stock picker fallback (composer mode) */}
            {props.onSwitchToStock ? (
              <button
                type="button"
                onClick={props.onSwitchToStock}
                title="Switch back to stock T3 model picker (re-enable anytime via Alt+M)"
                className="rounded-md px-1.5 py-1 text-[10px] text-muted-foreground/75 transition-colors hover:bg-foreground/10 hover:text-foreground"
              >
                Stock
              </button>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Reusable trigger button + floating CustomModelPickerPanel for Advisory Council seats
 * and Agent Swarm orchestrator / verifier / worker lanes.
 */
export function CustomModelPickerButton(props: {
  providers: ReadonlyArray<ServerProvider>;
  providerInstanceId: string;
  model: string;
  options?: ReadonlyArray<ProviderOptionSelection> | undefined;
  effortHint?: string | undefined;
  environmentId?: EnvironmentId | null | undefined;
  favorites?: ReadonlyArray<CustomModelFavoriteRef> | undefined;
  onToggleFavorite?: ((instanceId: ProviderInstanceId, slug: string) => void) | undefined;
  onChange: (next: {
    providerInstanceId: string;
    model: string;
    options: ReadonlyArray<ProviderOptionSelection> | undefined;
    effortHint: string | undefined;
  }) => void;
  className?: string;
  placeholder?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [popupStyle, setPopupStyle] = useState<CSSProperties | null>(null);
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);
  const setFavoritePreset = useCustomWorkspaceStore((s) => s.setFavoritePreset);

  const instanceEntries = useMemo(
    () => deriveProviderInstanceEntries(props.providers),
    [props.providers],
  );

  const activeEntry =
    instanceEntries.find((e) => String(e.instanceId) === props.providerInstanceId) ??
    instanceEntries.find((e) => e.enabled && e.models.length > 0) ??
    instanceEntries[0] ??
    null;

  const activeModels = activeEntry?.models ?? [];
  const activeModelObj =
    activeModels.find((m) => m.slug === props.model) ?? activeModels[0] ?? null;
  const resolvedInstanceId = (activeEntry?.instanceId ??
    props.providerInstanceId) as ProviderInstanceId;
  const resolvedModelSlug = activeModelObj?.slug ?? props.model;

  // Synthesize effective options (preserving effortHint fallback if options array is empty)
  const effectiveOptions = useMemo<ReadonlyArray<ProviderOptionSelection> | undefined>(() => {
    if (props.options && props.options.length > 0) return props.options;
    if (!activeEntry || !props.effortHint) return props.options;
    const rawDescs = resolveModelOptionDescriptors({
      driverKind: activeEntry.driverKind,
      models: activeModels,
      model: resolvedModelSlug,
      options: undefined,
    });
    const effort = extractEffortLevelsFromDescriptors(rawDescs);
    if (!effort || effort.descriptor.type !== "select") return props.options;
    const hint = props.effortHint.toLowerCase();
    const match =
      effort.choices.find((c) => c.id.toLowerCase() === hint) ??
      effort.choices.find((c) => c.label.toLowerCase() === hint);
    if (!match) return props.options;
    return [{ id: effort.descriptor.id, value: match.id }];
  }, [props.options, props.effortHint, activeEntry, activeModels, resolvedModelSlug]);

  const activeDescriptors = useMemo(() => {
    if (!activeEntry) return [];
    return resolveModelOptionDescriptors({
      driverKind: activeEntry.driverKind,
      models: activeModels,
      model: resolvedModelSlug,
      options: effectiveOptions,
    });
  }, [activeEntry, activeModels, resolvedModelSlug, effectiveOptions]);

  const activeEffort = useMemo(
    () => extractEffortLevelsFromDescriptors(activeDescriptors),
    [activeDescriptors],
  );

  const glyph = useMemo(() => {
    if (!activeEffort || activeEffort.descriptor.type !== "select") return null;
    return resolveEffortGlyph(activeEffort.descriptor, activeEffort.value);
  }, [activeEffort]);

  useLayoutEffect(() => {
    if (!open) {
      setPopupStyle(null);
      return;
    }
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const panelW = Math.min(384, window.innerWidth - 16);
    const panelH = 384;
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelW - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    const spaceAbove = rect.top - 12;
    if (spaceBelow >= panelH || spaceBelow >= spaceAbove) {
      setPopupStyle({
        left,
        top: Math.min(rect.bottom + 6, window.innerHeight - panelH - 8),
      });
    } else {
      setPopupStyle({
        left,
        bottom: Math.max(8, window.innerHeight - rect.top + 6),
      });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || popupRef.current?.contains(target)) return;
      if (target.closest("[data-custom-model-picker-subpopover]")) return;
      setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  const emitChange = (
    nextInstanceId: ProviderInstanceId,
    nextModel: string,
    nextOptions?: ReadonlyArray<ProviderOptionSelection>,
  ) => {
    const entry = instanceEntries.find((e) => e.instanceId === nextInstanceId);
    let nextEffortHint: string | undefined = undefined;
    if (entry && nextOptions && nextOptions.length > 0) {
      const descs = resolveModelOptionDescriptors({
        driverKind: entry.driverKind,
        models: entry.models,
        model: nextModel,
        options: nextOptions,
      });
      const effort = extractEffortLevelsFromDescriptors(descs);
      if (effort) nextEffortHint = effort.value;
    }
    props.onChange({
      providerInstanceId: String(nextInstanceId),
      model: nextModel,
      options: nextOptions && nextOptions.length > 0 ? nextOptions : undefined,
      effortHint: nextEffortHint,
    });
  };

  const activeEffortLabel = activeEffort?.choices.find((c) => c.id === activeEffort.value)?.label;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border/70 bg-background px-2 py-1 text-left text-[11px] text-foreground transition-colors hover:border-border hover:bg-accent/50 focus:border-primary focus:outline-none",
          open && "border-primary/60 bg-accent/60",
          props.className,
        )}
        title={`${activeEntry?.displayName ?? props.providerInstanceId} · ${activeModelObj?.name ?? props.model}${activeEffortLabel ? ` (${activeEffortLabel})` : ""}`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          {activeEntry ? (
            <ProviderInstanceIcon
              driverKind={activeEntry.driverKind}
              displayName={activeEntry.displayName}
              accentColor={activeEntry.accentColor}
              acpRegistryAgentId={activeEntry.acpRegistryAgentId}
              acpRegistryIconUrl={activeEntry.acpRegistryIconUrl}
              className="size-4 shrink-0"
              iconClassName="size-3.5"
            />
          ) : null}
          <span className="min-w-0 truncate font-medium">
            {activeModelObj
              ? getDisplayModelName(activeModelObj)
              : props.model || props.placeholder || "Select model"}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
          {glyph && !glyph.special ? (
            <EffortGlyph count={glyph.count} filled={glyph.filled} size="xs" />
          ) : null}
          {activeEffortLabel ? (
            <span className="max-w-16 truncate">{activeEffortLabel}</span>
          ) : null}
          <ChevronDownIcon className="size-3 opacity-70" />
        </span>
      </button>

      {open && popupStyle
        ? createPortal(
            <div
              ref={popupRef}
              style={popupStyle}
              className="fixed z-[10010]"
            >
              <CustomModelPickerPanel
                compact
                instanceEntries={instanceEntries}
                activeInstanceId={resolvedInstanceId}
                activeModel={resolvedModelSlug}
                activeOptions={effectiveOptions}
                favorites={props.favorites}
                onToggleFavorite={props.onToggleFavorite}
                favoritePresets={favoritePresets}
                onUpdateFavoritePreset={setFavoritePreset}
                onSelectModel={(instId, modelSlug, explicitOptions) => {
                  emitChange(instId, modelSlug, explicitOptions);
                }}
                onChangeActiveOptions={(nextOptions) => {
                  emitChange(resolvedInstanceId, resolvedModelSlug, nextOptions);
                }}
                onClose={() => setOpen(false)}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/**
 * Compact "★ From Favorites" dropdown button used by Advisory Council & Agent Swarm
 * to add any of the user's starred models (with saved @alias and effort/options) in 1 click.
 */
export function AddFromFavoritesMenu(props: {
  providers: ReadonlyArray<ServerProvider>;
  favorites: ReadonlyArray<CustomModelFavoriteRef>;
  buttonLabel?: string;
  onPickFavorite: (pick: {
    index: number;
    providerInstanceId: string;
    model: string;
    displayName: string;
    alias?: string | undefined;
    options?: ReadonlyArray<ProviderOptionSelection> | undefined;
    effortHint?: string | undefined;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popupRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<CSSProperties | null>(null);
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);

  const instanceEntries = useMemo(
    () => deriveProviderInstanceEntries(props.providers),
    [props.providers],
  );
  const entryById = useMemo(
    () => new Map(instanceEntries.map((e) => [String(e.instanceId), e] as const)),
    [instanceEntries],
  );

  const resolvedFavorites = useMemo(() => {
    return props.favorites.map((fav, idx) => {
      const entry = entryById.get(String(fav.provider));
      const modelObj = entry?.models.find((m) => m.slug === fav.model);
      const key = providerModelKey(fav.provider, fav.model);
      const preset = favoritePresets[key];
      return {
        index: idx + 1,
        key,
        providerInstanceId: String(fav.provider),
        model: fav.model,
        displayName: modelObj ? getDisplayModelName(modelObj) : fav.model,
        entry,
        alias: preset?.alias,
        options: preset?.options,
        effortHint: preset?.effortHint,
      };
    });
  }, [props.favorites, entryById, favoritePresets]);

  useLayoutEffect(() => {
    if (!open) {
      setPos(null);
      return;
    }
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const width = 320;
    const left = Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8));
    const spaceBelow = window.innerHeight - rect.bottom - 12;
    if (spaceBelow >= 280 || spaceBelow >= rect.top - 12) {
      setPos({ left, top: rect.bottom + 6 });
    } else {
      setPos({ left, bottom: Math.max(8, window.innerHeight - rect.top + 6) });
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node | null;
      if (target && !triggerRef.current?.contains(target) && !popupRef.current?.contains(target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open]);

  if (resolvedFavorites.length === 0) return null;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/[0.08] px-2 py-0.5 text-[11px] font-medium text-amber-500 transition-colors hover:bg-amber-500/15"
        title="Add from your starred T3 Code favorites"
      >
        <StarIcon className="size-3 fill-current" />
        <span>{props.buttonLabel ?? "From Favorites"}</span>
        <span className="font-mono text-[10px] opacity-80">({resolvedFavorites.length})</span>
      </button>
      {open && pos
        ? createPortal(
            <div
              ref={popupRef}
              style={pos}
              className="fixed z-[220] w-80 max-h-80 overflow-y-auto rounded-xl border border-border/80 bg-popover p-1.5 text-popover-foreground shadow-2xl backdrop-blur-md"
            >
              <div className="mb-1 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Add from Favorites ({resolvedFavorites.length})
              </div>
              <div className="flex flex-col gap-0.5">
                {resolvedFavorites.map((fav) => (
                  <button
                    key={fav.key}
                    type="button"
                    onClick={() => {
                      props.onPickFavorite({
                        index: fav.index,
                        providerInstanceId: fav.providerInstanceId,
                        model: fav.model,
                        displayName: fav.displayName,
                        alias: fav.alias,
                        options: fav.options,
                        effortHint: fav.effortHint,
                      });
                      setOpen(false);
                    }}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent"
                  >
                    <span className="w-5 shrink-0 font-mono text-[10px] text-muted-foreground">
                      #{fav.index}
                    </span>
                    {fav.entry ? (
                      <ProviderInstanceIcon
                        driverKind={fav.entry.driverKind}
                        displayName={fav.entry.displayName}
                        accentColor={fav.entry.accentColor}
                        acpRegistryAgentId={fav.entry.acpRegistryAgentId}
                        acpRegistryIconUrl={fav.entry.acpRegistryIconUrl}
                        className="size-4 shrink-0"
                        iconClassName="size-3.5"
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate font-medium text-foreground">
                      {fav.displayName}
                    </span>
                    {fav.alias ? (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1 font-mono text-[9.5px] text-amber-500">
                        @{fav.alias}
                      </span>
                    ) : null}
                    {fav.effortHint ? (
                      <span className="shrink-0 rounded bg-muted px-1 text-[9.5px] text-muted-foreground">
                        {fav.effortHint}
                      </span>
                    ) : null}
                  </button>
                ))}
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
