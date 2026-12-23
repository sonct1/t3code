import { create } from "zustand";
import { persist } from "zustand/middleware";

import {
  DEFAULT_COUNCIL_PRESETS,
  normalizeCouncilPresets,
  normalizeCouncilRooms,
  type CouncilContextRef,
  type CouncilPreset,
  type CouncilRoom,
} from "./councilEngine";
import { sanitizeTemplateName, type PromptTemplate } from "./promptTemplates";
import {
  clampLaneCap,
  DEFAULT_SWARM_PRESETS,
  normalizeSharedLaneLimits,
  normalizeSwarmPresets,
  normalizeSwarmRooms,
  providerModelKey,
  type SwarmContextRef,
  type SwarmPreset,
  type SwarmRoom,
} from "./swarmEngine";
import {
  INITIAL_CUSTOM_GROUPS,
  INITIAL_CUSTOM_LABELS,
  INITIAL_THREAD_LABELS,
  createInitialDemoThreads,
} from "./demoData";
import { cloneCustomFilters, DEFAULT_CUSTOM_FILTERS, normalizeFilters } from "./filterUtils";
import type {
  CustomGroup,
  CustomLabel,
  CustomSidebarFilters,
  CustomSidebarMode,
  CustomSurface,
  CustomThreadItem,
  CustomThreadLink,
  CustomThreadLinkKind,
  CustomThreadStatus,
  FeedPresetTab,
  HomeWindow,
  SavedFilterLens,
  SummitDensity,
  SummitLayout,
} from "./types";

const GROUP_COLORS = ["#0284c7", "#7c3aed", "#059669", "#d97706", "#e11d48", "#0d9488"];

export const DEFAULT_SIDEBAR_MODE: CustomSidebarMode = "projects";
export const DEFAULT_FILTERS: CustomSidebarFilters = { ...DEFAULT_CUSTOM_FILTERS };

const INITIAL_LENSES: SavedFilterLens[] = [
  {
    id: "lens-active",
    name: "Active",
    filters: { ...DEFAULT_FILTERS, statuses: ["working", "idle"] },
  },
  {
    id: "lens-triage",
    name: "Working",
    filters: { ...DEFAULT_FILTERS, statuses: ["working"] },
  },
  {
    id: "lens-6h",
    name: "Last 6h",
    filters: { ...DEFAULT_FILTERS, timeWindow: "6h" },
  },
  {
    id: "lens-settled",
    name: "Settled",
    filters: { ...DEFAULT_FILTERS, statuses: ["settled"] },
  },
];

const INITIAL_GROUP_NOTES: Record<string, string> = {
  "grp-custom-frontend":
    "Lucky Fox = read-only research; deploy hook from Omarchy. Target nightly tag: v0.1.16-nightly.20261209.5980.",
};

export interface FavoriteModelPreset {
  alias?: string;
  options?: Array<{ id: string; value: string | boolean }>;
  effortHint?: string;
}

export interface ModelQuickslot {
  id: string;
  providerInstanceId: string;
  modelId: string;
  label?: string;
}

function normalizeModelQuickslots(raw: unknown): ModelQuickslot[] {
  if (!Array.isArray(raw)) return [];
  const out: ModelQuickslot[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const record = item as Partial<ModelQuickslot>;
    const providerInstanceId =
      typeof record.providerInstanceId === "string" ? record.providerInstanceId.trim() : "";
    const modelId = typeof record.modelId === "string" ? record.modelId.trim() : "";
    if (!providerInstanceId || !modelId) continue;
    const dedupeKey = `${providerInstanceId}/${modelId}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    const id =
      typeof record.id === "string" && record.id.trim()
        ? record.id.trim()
        : `qs-${providerInstanceId}-${modelId}`;
    const label = typeof record.label === "string" ? record.label.trim() : "";
    out.push({
      id,
      providerInstanceId,
      modelId,
      ...(label ? { label } : {}),
    });
  }
  return out;
}

const SUMMIT_LAYOUTS: readonly SummitLayout[] = ["ridge", "vista", "traverse", "drift", "horizon"];

function readSummitLayout(value: unknown, fallback: SummitLayout): SummitLayout {
  return SUMMIT_LAYOUTS.find((layout) => layout === value) ?? fallback;
}

interface CustomWorkspaceState {
  sidebarMode: CustomSidebarMode;
  // Appearance belongs to this device, so useWorkspaceSync leaves these fields out.
  summitLayout: SummitLayout;
  /** The Home page's design. It follows summitLayout until the two are mixed. */
  summitHome: SummitLayout;
  summitDensity: SummitDensity;
  summitScenery: boolean;
  moreViewsOpen: boolean;
  demoMode: boolean;
  filtersExpanded: boolean;
  zenMode: boolean;
  customModelPickerEnabled: boolean;
  favoritePresets: Record<string, FavoriteModelPreset>;
  activeSurface: CustomSurface;
  returnToCanvasAvailable: boolean;
  homeWindow: HomeWindow;
  feedTab: FeedPresetTab;
  feedFilters: CustomSidebarFilters;
  feedSavedLenses: SavedFilterLens[];
  canvasFilters: CustomSidebarFilters;
  canvasSavedLenses: SavedFilterLens[];
  canvasSyncSidebarFilters: boolean;
  groupContextPickerOpen: boolean;
  groupContextPickerGroupId: string | null;
  promptTemplatesModalOpen: boolean;
  promptTemplates: PromptTemplate[];
  hidePresetPromptTemplates: boolean;
  hoistWorkingThreads: boolean;
  projectsViewMode: "tree" | "flat";
  modelQuickslots: ModelQuickslot[];
  councilLaunchModalOpen: boolean;
  councilLaunchGroupId: string | null;
  councilLaunchContextRefs: CouncilContextRef[];
  councilLaunchGroupNote: string | null;
  councilPresets: CouncilPreset[];
  councils: CouncilRoom[];
  swarmLaunchModalOpen: boolean;
  swarmLaunchGroupId: string | null;
  swarmLaunchContextRefs: SwarmContextRef[];
  swarmLaunchGroupNote: string | null;
  swarmPresets: SwarmPreset[];
  swarms: SwarmRoom[];
  sharedSwarmLaneLimits: Record<string, number>;
  pendingNewGroupId: string | null;
  pendingAttachGroupId: string | null;
  openTabKeys: string[];
  activeTabKey: string | null;
  spaceScopedTabs: boolean;
  savedLenses: SavedFilterLens[];
  groupNotes: Record<string, string>;
  openGroupNotes: Record<string, boolean>;
  pendingNewChildParentKey: string | null;
  selectedDemoThreadKey: string | null;
  filters: CustomSidebarFilters;
  groups: CustomGroup[];
  labels: CustomLabel[];
  threadLabels: Record<string, string[]>;
  parentByThreadKey: Record<string, string>;
  threadLinks: CustomThreadLink[];
  collapsedParents: Record<string, boolean>;
  collapsedSections: Record<string, boolean>;
  pinnedOverrides: Record<string, boolean>;
  demoThreads: CustomThreadItem[];

  setSidebarMode: (mode: CustomSidebarMode) => void;
  /** Picks one design for both the sidebar and Home. */
  setSummitLayout: (layout: SummitLayout) => void;
  setSummitSidebar: (layout: SummitLayout) => void;
  setSummitHome: (layout: SummitLayout) => void;
  setSummitDensity: (density: SummitDensity) => void;
  setSummitScenery: (enabled: boolean) => void;
  setMoreViewsOpen: (open: boolean) => void;
  setDemoMode: (enabled: boolean) => void;
  setFiltersExpanded: (expanded: boolean) => void;
  setZenMode: (enabled: boolean) => void;
  setCustomModelPickerEnabled: (enabled: boolean) => void;
  setFavoritePreset: (modelKey: string, patch: FavoriteModelPreset | null) => void;
  setActiveSurface: (surface: CustomSurface) => void;
  openHome: () => void;
  openPromptTemplatesModal: () => void;
  closePromptTemplatesModal: () => void;
  setHidePresetPromptTemplates: (hide: boolean) => void;
  setHoistWorkingThreads: (hoist: boolean) => void;
  setProjectsViewMode: (mode: "tree" | "flat") => void;
  addModelQuickslot: (input: {
    providerInstanceId: string;
    modelId: string;
    label?: string;
  }) => void;
  updateModelQuickslot: (id: string, patch: { label?: string }) => void;
  removeModelQuickslot: (id: string) => void;
  moveModelQuickslot: (id: string, delta: -1 | 1) => void;
  importFavoriteQuickslots: (
    entries: ReadonlyArray<{ providerInstanceId: string; modelId: string; label?: string }>,
  ) => number;
  savePromptTemplate: (template: Omit<PromptTemplate, "id" | "updatedAt"> & { id?: string }) => PromptTemplate;
  deletePromptTemplate: (id: string) => void;
  importPromptTemplates: (templates: readonly PromptTemplate[]) => void;
  openFeed: () => void;
  openCanvas: () => void;
  openAmp: (threadId?: string | null) => void;
  openCapy: (threadId?: string | null) => void;
  openHoplite: (threadId?: string | null) => void;
  openSpace: (groupId: string) => void;
  openCouncil: (councilId?: string | null) => void;
  openCouncilLaunchModal: (opts?: {
    groupId?: string | null;
    contextRefs?: CouncilContextRef[];
    groupNote?: string | null;
  }) => void;
  closeCouncilLaunchModal: () => void;
  saveCouncilPreset: (preset: CouncilPreset) => void;
  deleteCouncilPreset: (presetId: string) => void;
  createCouncilRoom: (room: CouncilRoom) => void;
  updateCouncilRoom: (councilId: string, updater: (room: CouncilRoom) => CouncilRoom) => void;
  archiveCouncilRoom: (councilId: string, archived?: boolean) => void;
  deleteCouncilRoom: (councilId: string) => void;
  openSwarm: (swarmId?: string | null) => void;
  openSwarmOverview: () => void;
  openSwarmLaunchModal: (opts?: {
    groupId?: string | null;
    contextRefs?: SwarmContextRef[];
    groupNote?: string | null;
  }) => void;
  closeSwarmLaunchModal: () => void;
  saveSwarmPreset: (preset: SwarmPreset) => void;
  deleteSwarmPreset: (presetId: string) => void;
  setSharedSwarmLaneLimit: (providerInstanceId: string, model: string, cap: number) => void;
  createSwarmRoom: (room: SwarmRoom) => void;
  updateSwarmRoom: (swarmId: string, updater: (room: SwarmRoom) => SwarmRoom) => void;
  archiveSwarmRoom: (swarmId: string, archived?: boolean) => void;
  deleteSwarmRoom: (swarmId: string) => void;
  closeSurface: () => void;
  setReturnToCanvasAvailable: (available: boolean) => void;
  setHomeWindow: (window: HomeWindow) => void;
  setFeedTab: (tab: FeedPresetTab) => void;
  setFeedFilter: <K extends keyof CustomSidebarFilters>(
    key: K,
    value: CustomSidebarFilters[K],
  ) => void;
  toggleFeedArrayFilter: (
    key: "environmentIds" | "projectIds" | "groupIds" | "labelIds",
    id: string,
  ) => void;
  toggleFeedStatusFilter: (status: CustomThreadStatus) => void;
  setFeedCustomHours: (raw: string) => void;
  resetFeedFilters: () => void;
  saveCurrentAsFeedLens: (name: string) => void;
  applyFeedLens: (lensId: string) => void;
  deleteFeedLens: (lensId: string) => void;
  setCanvasFilter: <K extends keyof CustomSidebarFilters>(
    key: K,
    value: CustomSidebarFilters[K],
  ) => void;
  toggleCanvasArrayFilter: (
    key: "environmentIds" | "projectIds" | "groupIds" | "labelIds",
    id: string,
  ) => void;
  toggleCanvasStatusFilter: (status: CustomThreadStatus) => void;
  setCanvasCustomHours: (raw: string) => void;
  resetCanvasFilters: () => void;
  saveCurrentAsCanvasLens: (name: string) => void;
  applyCanvasLens: (lensId: string) => void;
  deleteCanvasLens: (lensId: string) => void;
  setCanvasSyncSidebarFilters: (sync: boolean) => void;
  openGroupContextPicker: (groupId?: string | null) => void;
  closeGroupContextPicker: () => void;
  setPendingNewGroup: (groupId: string | null, attachContext?: boolean) => void;
  openTab: (threadKey: string) => void;
  closeTab: (threadKey: string) => void;
  setActiveTabKey: (threadKey: string | null) => void;
  setSpaceScopedTabs: (scoped: boolean) => void;
  saveCurrentAsLens: (name: string) => void;
  applyLens: (lensId: string) => void;
  deleteLens: (lensId: string) => void;
  setGroupNote: (groupId: string, note: string) => void;
  toggleGroupNoteOpen: (groupId: string) => void;
  setPendingNewChildParentKey: (parentKey: string | null) => void;
  setSelectedDemoThreadKey: (key: string | null) => void;
  setFilter: <K extends keyof CustomSidebarFilters>(
    key: K,
    value: CustomSidebarFilters[K],
  ) => void;
  toggleArrayFilter: (
    key: "environmentIds" | "projectIds" | "groupIds" | "labelIds",
    id: string,
  ) => void;
  toggleStatusFilter: (status: CustomThreadStatus) => void;
  setCustomHours: (raw: string) => void;
  resetFilters: () => void;

  createGroup: (
    name: string,
    parentGroupId?: string | null,
    options?: { color?: string; icon?: string },
  ) => string;
  updateGroupAppearance: (
    groupId: string,
    patch: { name?: string; color?: string; icon?: string | null },
  ) => void;
  deleteGroup: (groupId: string) => void;
  toggleGroupCollapsed: (groupId: string) => void;
  reorderGroup: (fromId: string, toId: string) => void;
  moveGroup: (groupId: string, delta: -1 | 1) => void;
  setGroupParent: (groupId: string, parentGroupId: string | null) => void;
  setGroupAutoPatterns: (groupId: string, patterns: string[]) => void;
  assignThreadToGroup: (threadKey: string, groupId: string | null) => void;
  assignThreadsToGroup: (threadKeys: readonly string[], groupId: string | null) => void;

  createLabel: (name: string, color?: string) => string;
  toggleThreadLabel: (threadKey: string, labelId: string) => void;

  setThreadParent: (childKey: string, parentKey: string | null) => void;
  addThreadLink: (
    fromKey: string,
    toKey: string,
    kind: CustomThreadLinkKind,
    label?: string,
  ) => void;
  removeThreadLink: (linkId: string) => void;
  removeThreadLinksBetween: (keyA: string, keyB: string) => void;
  toggleParentCollapsed: (parentKey: string) => void;
  toggleSectionCollapsed: (sectionKey: string) => void;
  setAllSectionsCollapsed: (keys: string[], collapsed: boolean) => void;
  togglePinOverride: (threadKey: string, currentPinned: boolean) => void;

  createDemoThread: (opts: {
    title: string;
    parentKey?: string | null;
    groupId?: string | null;
    environmentId?: string;
  }) => string;
  cycleDemoThreadStatus: (threadKey: string) => void;

  exportConfigJson: () => string;
  importConfigJson: (raw: string) => boolean;
}

export const useCustomWorkspaceStore = create<CustomWorkspaceState>()(
  persist(
    (set, get) => ({
      sidebarMode: DEFAULT_SIDEBAR_MODE,
      summitLayout: "ridge",
      summitHome: "ridge",
      summitDensity: "comfortable",
      summitScenery: true,
      moreViewsOpen: false,
      demoMode: false,
      filtersExpanded: false,
      zenMode: false,
      customModelPickerEnabled: true,
      favoritePresets: {},
      activeSurface: { kind: "chat" },
      returnToCanvasAvailable: false,
      homeWindow: "24h",
      feedTab: "forYou",
      feedFilters: { ...DEFAULT_FILTERS, timeWindow: "24h" },
      feedSavedLenses: [],
      canvasFilters: { ...DEFAULT_FILTERS, timeWindow: "24h" },
      canvasSavedLenses: [],
      canvasSyncSidebarFilters: false,
      groupContextPickerOpen: false,
      groupContextPickerGroupId: null,
      councilLaunchModalOpen: false,
      councilLaunchGroupId: null,
      councilLaunchContextRefs: [],
      councilLaunchGroupNote: null,
      councilPresets: DEFAULT_COUNCIL_PRESETS,
      councils: [],
      swarmLaunchModalOpen: false,
      swarmLaunchGroupId: null,
      swarmLaunchContextRefs: [],
      swarmLaunchGroupNote: null,
      swarmPresets: DEFAULT_SWARM_PRESETS,
      swarms: [],
      sharedSwarmLaneLimits: {},
      pendingNewGroupId: null,
      pendingAttachGroupId: null,
      openTabKeys: [],
      activeTabKey: null,
      spaceScopedTabs: false,
      savedLenses: INITIAL_LENSES,
      groupNotes: INITIAL_GROUP_NOTES,
      openGroupNotes: {},
      pendingNewChildParentKey: null,
      selectedDemoThreadKey: null,
      filters: { ...DEFAULT_FILTERS },
      groups: INITIAL_CUSTOM_GROUPS,
      labels: INITIAL_CUSTOM_LABELS,
      threadLabels: INITIAL_THREAD_LABELS,
      parentByThreadKey: {},
      threadLinks: [],
      collapsedParents: {},
      collapsedSections: {},
      pinnedOverrides: {},
      demoThreads: createInitialDemoThreads(),
      promptTemplatesModalOpen: false,
      promptTemplates: [],
      hidePresetPromptTemplates: false,
      hoistWorkingThreads: false,
      projectsViewMode: "tree",
      modelQuickslots: [],

      openPromptTemplatesModal: () => set({ promptTemplatesModalOpen: true }),
      closePromptTemplatesModal: () => set({ promptTemplatesModalOpen: false }),
      setHidePresetPromptTemplates: (hidePresetPromptTemplates) =>
        set({ hidePresetPromptTemplates }),
      setHoistWorkingThreads: (hoistWorkingThreads) => set({ hoistWorkingThreads }),
      setProjectsViewMode: (projectsViewMode) => set({ projectsViewMode }),
      addModelQuickslot: (input) => {
        const providerInstanceId = input.providerInstanceId.trim();
        const modelId = input.modelId.trim();
        if (!providerInstanceId || !modelId) return;
        const label = input.label?.trim() ?? "";
        set((state) => {
          const existingIdx = state.modelQuickslots.findIndex(
            (slot) =>
              slot.providerInstanceId === providerInstanceId && slot.modelId === modelId,
          );
          if (existingIdx >= 0) {
            if (!label) return state;
            return {
              modelQuickslots: state.modelQuickslots.map((slot, idx) =>
                idx === existingIdx ? { ...slot, label } : slot,
              ),
            };
          }
          const id = `qs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
          const next: ModelQuickslot = {
            id,
            providerInstanceId,
            modelId,
            ...(label ? { label } : {}),
          };
          return { modelQuickslots: [...state.modelQuickslots, next] };
        });
      },
      updateModelQuickslot: (id, patch) => {
        set((state) => ({
          modelQuickslots: state.modelQuickslots.map((slot) => {
            if (slot.id !== id) return slot;
            const trimmed = patch.label?.trim() ?? "";
            const next: ModelQuickslot = {
              id: slot.id,
              providerInstanceId: slot.providerInstanceId,
              modelId: slot.modelId,
              ...(trimmed ? { label: trimmed } : {}),
            };
            return next;
          }),
        }));
      },
      removeModelQuickslot: (id) => {
        set((state) => ({
          modelQuickslots: state.modelQuickslots.filter((slot) => slot.id !== id),
        }));
      },
      moveModelQuickslot: (id, delta) => {
        set((state) => {
          const idx = state.modelQuickslots.findIndex((slot) => slot.id === id);
          if (idx < 0) return state;
          const targetIdx = idx + delta;
          if (targetIdx < 0 || targetIdx >= state.modelQuickslots.length) return state;
          const next = [...state.modelQuickslots];
          const current = next[idx];
          const target = next[targetIdx];
          if (!current || !target) return state;
          next[idx] = target;
          next[targetIdx] = current;
          return { modelQuickslots: next };
        });
      },
      importFavoriteQuickslots: (entries) => {
        let addedCount = 0;
        set((state) => {
          const seen = new Set(
            state.modelQuickslots.map((slot) => `${slot.providerInstanceId}/${slot.modelId}`),
          );
          const additions: ModelQuickslot[] = [];
          for (const entry of entries) {
            const providerInstanceId = entry.providerInstanceId.trim();
            const modelId = entry.modelId.trim();
            if (!providerInstanceId || !modelId) continue;
            const key = `${providerInstanceId}/${modelId}`;
            if (seen.has(key)) continue;
            seen.add(key);
            const label = entry.label?.trim() ?? "";
            additions.push({
              id: `qs-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
              providerInstanceId,
              modelId,
              ...(label ? { label } : {}),
            });
          }
          addedCount = additions.length;
          if (additions.length === 0) return state;
          return { modelQuickslots: [...state.modelQuickslots, ...additions] };
        });
        return addedCount;
      },
      savePromptTemplate: (input) => {
        const cleanName = sanitizeTemplateName(input.name) || "template";
        const next: PromptTemplate = {
          id:
            input.id && !input.id.startsWith("preset:")
              ? input.id
              : `tpl:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
          name: cleanName,
          description: input.description.trim() || cleanName,
          ...(input.argumentHint?.trim() ? { argumentHint: input.argumentHint.trim() } : {}),
          tags: input.tags.map((t) => t.trim()).filter(Boolean),
          ...(input.color ? { color: input.color } : {}),
          body: input.body,
          isPreset: false,
          updatedAt: Date.now(),
        };
        set((state) => {
          const exists = state.promptTemplates.some((t) => t.id === next.id);
          return {
            promptTemplates: exists
              ? state.promptTemplates.map((t) => (t.id === next.id ? next : t))
              : [next, ...state.promptTemplates],
          };
        });
        return next;
      },
      deletePromptTemplate: (id) =>
        set((state) => ({
          promptTemplates: state.promptTemplates.filter((t) => t.id !== id),
        })),
      importPromptTemplates: (incoming) =>
        set((state) => {
          const byName = new Map(state.promptTemplates.map((t) => [t.name, t]));
          for (const tpl of incoming) {
            const cleanName = sanitizeTemplateName(tpl.name) || "template";
            const existing = byName.get(cleanName);
            byName.set(cleanName, {
              ...tpl,
              id: existing?.id ?? tpl.id,
              name: cleanName,
              isPreset: false,
              updatedAt: Date.now(),
            });
          }
          return { promptTemplates: Array.from(byName.values()) };
        }),

      setSidebarMode: (sidebarMode) => set({ sidebarMode }),
      setSummitLayout: (layout) => set({ summitLayout: layout, summitHome: layout }),
      setSummitSidebar: (summitLayout) => set({ summitLayout }),
      setSummitHome: (summitHome) => set({ summitHome }),
      setSummitDensity: (summitDensity) => set({ summitDensity }),
      setSummitScenery: (summitScenery) => set({ summitScenery }),
      setMoreViewsOpen: (moreViewsOpen) => set({ moreViewsOpen }),
      setDemoMode: (demoMode) => set({ demoMode }),
      setFiltersExpanded: (filtersExpanded) => set({ filtersExpanded }),
      setZenMode: (zenMode) => set({ zenMode }),
      setCustomModelPickerEnabled: (customModelPickerEnabled) =>
        set({ customModelPickerEnabled }),
      setFavoritePreset: (modelKey, patch) =>
        set((state) => {
          const next = { ...state.favoritePresets };
          if (patch === null) {
            delete next[modelKey];
          } else {
            const existing = next[modelKey] ?? {};
            const merged: FavoriteModelPreset = {
              ...existing,
              ...patch,
            };
            if (!merged.alias?.trim()) delete merged.alias;
            else merged.alias = merged.alias.trim().replace(/^@+/, "");
            if (!merged.options || merged.options.length === 0) delete merged.options;
            if (!merged.effortHint) delete merged.effortHint;
            if (Object.keys(merged).length === 0) delete next[modelKey];
            else next[modelKey] = merged;
          }
          return { favoritePresets: next };
        }),

      openTab: (threadKey) =>
        set((state) => ({
          openTabKeys: state.openTabKeys.includes(threadKey)
            ? state.openTabKeys
            : [...state.openTabKeys, threadKey],
          activeTabKey: threadKey,
        })),

      closeTab: (threadKey) =>
        set((state) => {
          const idx = state.openTabKeys.indexOf(threadKey);
          const nextTabs = state.openTabKeys.filter((k) => k !== threadKey);
          let nextActive = state.activeTabKey;
          if (state.activeTabKey === threadKey) {
            nextActive = nextTabs[Math.min(idx, nextTabs.length - 1)] ?? null;
          }
          return { openTabKeys: nextTabs, activeTabKey: nextActive };
        }),

      setActiveTabKey: (activeTabKey) => set({ activeTabKey }),
      setSpaceScopedTabs: (spaceScopedTabs) => set({ spaceScopedTabs }),

      saveCurrentAsLens: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = `lens-${Date.now().toString(36)}`;
        set((state) => ({
          savedLenses: [
            ...state.savedLenses,
            {
              id,
              name: trimmed,
              filters: {
                ...state.filters,
                environmentIds: [...state.filters.environmentIds],
                projectIds: [...state.filters.projectIds],
                groupIds: [...state.filters.groupIds],
                labelIds: [...state.filters.labelIds],
                statuses: [...state.filters.statuses],
              },
            },
          ],
        }));
      },

      applyLens: (lensId) => {
        const lens = get().savedLenses.find((l) => l.id === lensId);
        if (!lens) return;
        set({ filters: normalizeFilters(lens.filters) });
      },

      deleteLens: (lensId) =>
        set((state) => ({
          savedLenses: state.savedLenses.filter((l) => l.id !== lensId),
        })),

      setGroupNote: (groupId, note) =>
        set((state) => ({
          groupNotes: { ...state.groupNotes, [groupId]: note },
        })),

      toggleGroupNoteOpen: (groupId) =>
        set((state) => ({
          openGroupNotes: {
            ...state.openGroupNotes,
            [groupId]: !state.openGroupNotes[groupId],
          },
        })),

      setPendingNewChildParentKey: (pendingNewChildParentKey) =>
        set({ pendingNewChildParentKey }),
      setActiveSurface: (activeSurface) => set({ activeSurface }),
      openHome: () =>
        set({
          activeSurface: { kind: "home" },
          returnToCanvasAvailable: false,
        }),
      openFeed: () =>
        set({
          activeSurface: { kind: "feed" },
          returnToCanvasAvailable: false,
        }),
      openCanvas: () =>
        set({
          activeSurface: { kind: "canvas" },
          returnToCanvasAvailable: false,
        }),
      openAmp: (threadId = null) =>
        set({
          activeSurface: { kind: "amp", threadId },
          returnToCanvasAvailable: false,
        }),
      openCapy: (threadId = null) =>
        set({
          activeSurface: { kind: "capy", threadId },
          returnToCanvasAvailable: false,
        }),
      openHoplite: (threadId = null) =>
        set({
          activeSurface: { kind: "hoplite", threadId },
          returnToCanvasAvailable: false,
        }),
      openSpace: (groupId) =>
        set({
          activeSurface: { kind: "space", groupId },
          returnToCanvasAvailable: false,
        }),
      openCouncil: (councilId = null) =>
        set((state) => {
          const resolvedId =
            councilId ??
            state.councils.find((c) => !c.archived)?.id ??
            state.councils[0]?.id ??
            null;
          return {
            activeSurface: { kind: "council", councilId: resolvedId },
            returnToCanvasAvailable: false,
          };
        }),
      openCouncilLaunchModal: (opts) =>
        set({
          councilLaunchModalOpen: true,
          councilLaunchGroupId: opts?.groupId ?? null,
          councilLaunchContextRefs: opts?.contextRefs ?? [],
          councilLaunchGroupNote: opts?.groupNote ?? null,
        }),
      closeCouncilLaunchModal: () =>
        set({
          councilLaunchModalOpen: false,
          councilLaunchGroupId: null,
          councilLaunchContextRefs: [],
          councilLaunchGroupNote: null,
        }),
      saveCouncilPreset: (preset) =>
        set((state) => {
          const exists = state.councilPresets.some((p) => p.id === preset.id);
          return {
            councilPresets: exists
              ? state.councilPresets.map((p) => (p.id === preset.id ? preset : p))
              : [...state.councilPresets, preset],
          };
        }),
      deleteCouncilPreset: (presetId) =>
        set((state) => {
          const remaining = state.councilPresets.filter((p) => p.id !== presetId);
          return {
            councilPresets: remaining.length > 0 ? remaining : DEFAULT_COUNCIL_PRESETS,
          };
        }),
      createCouncilRoom: (room) =>
        set((state) => {
          const nextGroups = room.groupId
            ? state.groups.map((g) => {
                if (g.id !== room.groupId) return g;
                const keys = new Set(g.memberThreadKeys);
                for (const seat of room.seats) keys.add(seat.threadKey);
                return { ...g, memberThreadKeys: [...keys] };
              })
            : state.groups;
          return {
            councils: [room, ...state.councils.filter((c) => c.id !== room.id)],
            groups: nextGroups,
            activeSurface: { kind: "council", councilId: room.id },
            councilLaunchModalOpen: false,
            councilLaunchGroupId: null,
            councilLaunchContextRefs: [],
            councilLaunchGroupNote: null,
          };
        }),
      updateCouncilRoom: (councilId, updater) =>
        set((state) => ({
          councils: state.councils.map((c) => (c.id === councilId ? updater(c) : c)),
        })),
      archiveCouncilRoom: (councilId, archived = true) =>
        set((state) => ({
          councils: state.councils.map((c) =>
            c.id === councilId ? { ...c, archived, updatedAtMs: Date.now() } : c,
          ),
        })),
      openSwarm: (swarmId) =>
        set((state) => {
          const resolvedId =
            swarmId === null
              ? null
              : swarmId !== undefined
                ? swarmId
                : (state.swarms.find((s) => !s.archived)?.id ?? null);
          return {
            activeSurface: { kind: "swarm", swarmId: resolvedId },
            returnToCanvasAvailable: false,
          };
        }),
      openSwarmOverview: () =>
        set({
          activeSurface: { kind: "swarm", swarmId: null },
          returnToCanvasAvailable: false,
        }),
      openSwarmLaunchModal: (opts) =>
        set({
          swarmLaunchModalOpen: true,
          swarmLaunchGroupId: opts?.groupId ?? null,
          swarmLaunchContextRefs: opts?.contextRefs ?? [],
          swarmLaunchGroupNote: opts?.groupNote ?? null,
        }),
      closeSwarmLaunchModal: () =>
        set({
          swarmLaunchModalOpen: false,
          swarmLaunchGroupId: null,
          swarmLaunchContextRefs: [],
          swarmLaunchGroupNote: null,
        }),
      saveSwarmPreset: (preset) =>
        set((state) => {
          const exists = state.swarmPresets.some((p) => p.id === preset.id);
          return {
            swarmPresets: exists
              ? state.swarmPresets.map((p) => (p.id === preset.id ? preset : p))
              : [...state.swarmPresets, preset],
          };
        }),
      deleteSwarmPreset: (presetId) =>
        set((state) => {
          const remaining = state.swarmPresets.filter((p) => p.id !== presetId);
          return {
            swarmPresets: remaining.length > 0 ? remaining : DEFAULT_SWARM_PRESETS,
          };
        }),
      setSharedSwarmLaneLimit: (providerInstanceId, model, cap) =>
        set((state) => ({
          sharedSwarmLaneLimits: {
            ...state.sharedSwarmLaneLimits,
            [providerModelKey(providerInstanceId, model)]: clampLaneCap(cap),
          },
        })),
      createSwarmRoom: (room) =>
        set((state) => {
          const nextGroups = room.groupId
            ? state.groups.map((g) => {
                if (g.id !== room.groupId) return g;
                const keys = new Set(g.memberThreadKeys);
                keys.add(room.orchestratorThreadKey);
                return { ...g, memberThreadKeys: [...keys] };
              })
            : state.groups;
          return {
            swarms: [room, ...state.swarms.filter((s) => s.id !== room.id)],
            groups: nextGroups,
            activeSurface: { kind: "swarm", swarmId: room.id },
            swarmLaunchModalOpen: false,
            swarmLaunchGroupId: null,
            swarmLaunchContextRefs: [],
            swarmLaunchGroupNote: null,
          };
        }),
      updateSwarmRoom: (swarmId, updater) =>
        set((state) => ({
          swarms: state.swarms.map((s) => (s.id === swarmId ? updater(s) : s)),
        })),
      archiveSwarmRoom: (swarmId, archived = true) =>
        set((state) => ({
          swarms: state.swarms.map((s) =>
            s.id === swarmId ? { ...s, archived, updatedAtMs: Date.now() } : s,
          ),
        })),
      deleteSwarmRoom: (swarmId) =>
        set((state) => {
          const nextSwarms = state.swarms.filter((s) => s.id !== swarmId);
          const nextSurface =
            state.activeSurface.kind === "swarm" && state.activeSurface.swarmId === swarmId
              ? { kind: "swarm" as const, swarmId: nextSwarms.find((s) => !s.archived)?.id ?? null }
              : state.activeSurface;
          return {
            swarms: nextSwarms,
            activeSurface: nextSurface,
          };
        }),
      deleteCouncilRoom: (councilId) =>
        set((state) => {
          const next = state.councils.filter((c) => c.id !== councilId);
          const nextSurface =
            state.activeSurface.kind === "council" && state.activeSurface.councilId === councilId
              ? ({ kind: "council", councilId: next.find((c) => !c.archived)?.id ?? null } satisfies CustomSurface)
              : state.activeSurface;
          return {
            councils: next,
            activeSurface: nextSurface,
          };
        }),
      closeSurface: () => set({ activeSurface: { kind: "chat" } }),
      setReturnToCanvasAvailable: (returnToCanvasAvailable) => set({ returnToCanvasAvailable }),
      setHomeWindow: (homeWindow) => set({ homeWindow }),
      setFeedTab: (feedTab) => set({ feedTab }),
      setFeedFilter: (key, value) =>
        set((state) => ({
          feedFilters: { ...state.feedFilters, [key]: value },
        })),
      toggleFeedArrayFilter: (key, id) =>
        set((state) => {
          const cur = state.feedFilters[key];
          const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
          return {
            feedFilters: { ...state.feedFilters, [key]: next },
          };
        }),
      toggleFeedStatusFilter: (status) =>
        set((state) => {
          const cur = state.feedFilters.statuses;
          const next = cur.includes(status) ? cur.filter((s) => s !== status) : [...cur, status];
          return {
            feedFilters: { ...state.feedFilters, statuses: next },
          };
        }),
      setFeedCustomHours: (raw) =>
        set((state) => ({
          feedFilters: {
            ...state.feedFilters,
            customHours: raw,
            timeWindow: raw.trim() ? "custom" : state.feedFilters.timeWindow === "custom" ? "24h" : state.feedFilters.timeWindow,
          },
        })),
      resetFeedFilters: () =>
        set({ feedFilters: { ...DEFAULT_FILTERS, timeWindow: "24h" } }),
      saveCurrentAsFeedLens: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = `feed-lens-${Date.now().toString(36)}`;
        set((state) => ({
          feedSavedLenses: [
            ...state.feedSavedLenses,
            { id, name: trimmed, filters: { ...state.feedFilters } },
          ],
        }));
      },
      applyFeedLens: (lensId) => {
        const lens = get().feedSavedLenses.find((l) => l.id === lensId);
        if (!lens) return;
        set({ feedFilters: normalizeFilters(lens.filters), feedTab: "all" });
      },
      deleteFeedLens: (lensId) =>
        set((state) => ({
          feedSavedLenses: state.feedSavedLenses.filter((l) => l.id !== lensId),
        })),
      setCanvasFilter: (key, value) =>
        set((state) => {
          const base = state.canvasSyncSidebarFilters
            ? cloneCustomFilters(state.filters)
            : state.canvasFilters;
          return {
            canvasSyncSidebarFilters: false,
            canvasFilters: { ...base, [key]: value },
          };
        }),
      toggleCanvasArrayFilter: (key, id) =>
        set((state) => {
          const base = state.canvasSyncSidebarFilters
            ? cloneCustomFilters(state.filters)
            : state.canvasFilters;
          const cur = base[key];
          const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
          return {
            canvasSyncSidebarFilters: false,
            canvasFilters: { ...base, [key]: next },
          };
        }),
      toggleCanvasStatusFilter: (status) =>
        set((state) => {
          const base = state.canvasSyncSidebarFilters
            ? cloneCustomFilters(state.filters)
            : state.canvasFilters;
          const cur = base.statuses;
          const next = cur.includes(status) ? cur.filter((s) => s !== status) : [...cur, status];
          return {
            canvasSyncSidebarFilters: false,
            canvasFilters: { ...base, statuses: next },
          };
        }),
      setCanvasCustomHours: (raw) =>
        set((state) => {
          const base = state.canvasSyncSidebarFilters
            ? cloneCustomFilters(state.filters)
            : state.canvasFilters;
          return {
            canvasSyncSidebarFilters: false,
            canvasFilters: {
              ...base,
              customHours: raw,
              timeWindow: raw.trim()
                ? "custom"
                : base.timeWindow === "custom"
                  ? "24h"
                  : base.timeWindow,
            },
          };
        }),
      resetCanvasFilters: () =>
        set({
          canvasSyncSidebarFilters: false,
          canvasFilters: { ...DEFAULT_FILTERS, timeWindow: "24h" },
        }),
      saveCurrentAsCanvasLens: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const id = `canvas-lens-${Date.now().toString(36)}`;
        set((state) => {
          const active = state.canvasSyncSidebarFilters ? state.filters : state.canvasFilters;
          return {
            canvasSavedLenses: [
              ...state.canvasSavedLenses,
              {
                id,
                name: trimmed,
                filters: cloneCustomFilters(active),
              },
            ],
          };
        });
      },
      applyCanvasLens: (lensId) => {
        const lens = get().canvasSavedLenses.find((l) => l.id === lensId);
        if (!lens) return;
        set({ canvasFilters: normalizeFilters(lens.filters), canvasSyncSidebarFilters: false });
      },
      deleteCanvasLens: (lensId) =>
        set((state) => ({
          canvasSavedLenses: state.canvasSavedLenses.filter((l) => l.id !== lensId),
        })),
      setCanvasSyncSidebarFilters: (canvasSyncSidebarFilters) =>
        set((state) => ({
          canvasSyncSidebarFilters,
          ...(!canvasSyncSidebarFilters && state.canvasSyncSidebarFilters
            ? { canvasFilters: cloneCustomFilters(state.filters) }
            : {}),
        })),
      openGroupContextPicker: (groupId = null) =>
        set({ groupContextPickerOpen: true, groupContextPickerGroupId: groupId }),
      closeGroupContextPicker: () =>
        set({ groupContextPickerOpen: false, groupContextPickerGroupId: null }),
      setPendingNewGroup: (groupId, attachContext = false) =>
        set({
          pendingNewGroupId: groupId,
          pendingAttachGroupId: attachContext ? groupId : null,
        }),
      setSelectedDemoThreadKey: (selectedDemoThreadKey) => set({ selectedDemoThreadKey }),

      setFilter: (key, value) =>
        set((state) => ({
          filters: { ...state.filters, [key]: value },
        })),

      toggleArrayFilter: (key, id) =>
        set((state) => {
          const cur = state.filters[key];
          const next = cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id];
          return {
            filters: { ...state.filters, [key]: next },
          };
        }),

      toggleStatusFilter: (status) =>
        set((state) => {
          const cur = state.filters.statuses;
          const exists = cur.includes(status);
          const next = exists ? cur.filter((s) => s !== status) : [...cur, status];
          return {
            filters: { ...state.filters, statuses: next },
          };
        }),

      setCustomHours: (raw) =>
        set((state) => ({
          filters: {
            ...state.filters,
            customHours: raw,
            timeWindow: raw.trim().length > 0 ? "custom" : state.filters.timeWindow === "custom" ? "all" : state.filters.timeWindow,
          },
        })),

      resetFilters: () => set({ filters: { ...DEFAULT_FILTERS } }),

      createGroup: (name, parentGroupId = null, options) => {
        const trimmed = name.trim();
        if (!trimmed) return "";
        const id = `grp-${Date.now().toString(36)}`;
        const color =
          options?.color ?? GROUP_COLORS[get().groups.length % GROUP_COLORS.length] ?? "#0284c7";
        const newGroup: CustomGroup = {
          id,
          name: trimmed,
          color,
          ...(options?.icon ? { icon: options.icon } : {}),
          collapsed: false,
          parentGroupId: parentGroupId ?? null,
          memberThreadKeys: [],
        };
        set((state) => ({
          groups: parentGroupId ? [...state.groups, newGroup] : [newGroup, ...state.groups],
        }));
        return id;
      },

      updateGroupAppearance: (groupId, patch) =>
        set((state) => ({
          groups: state.groups.map((g) => {
            if (g.id !== groupId) return g;
            const next: CustomGroup = {
              ...g,
              name: patch.name?.trim() ? patch.name.trim() : g.name,
              color: patch.color ?? g.color,
            };
            if (patch.icon === null) {
              delete next.icon;
            } else if (typeof patch.icon === "string" && patch.icon.length > 0) {
              next.icon = patch.icon;
            }
            return next;
          }),
        })),

      deleteGroup: (groupId) =>
        set((state) => ({
          // Promote any subgroups of a deleted parent to top-level rather than orphaning them
          groups: state.groups
            .filter((g) => g.id !== groupId)
            .map((g) => (g.parentGroupId === groupId ? { ...g, parentGroupId: null } : g)),
          filters: {
            ...state.filters,
            groupIds: state.filters.groupIds.filter((id) => id !== groupId),
          },
        })),

      toggleGroupCollapsed: (groupId) =>
        set((state) => ({
          groups: state.groups.map((g) =>
            g.id === groupId ? { ...g, collapsed: !g.collapsed } : g,
          ),
        })),

      reorderGroup: (fromId, toId) =>
        set((state) => {
          if (fromId === toId) return state;
          const fromIdx = state.groups.findIndex((g) => g.id === fromId);
          const toIdx = state.groups.findIndex((g) => g.id === toId);
          if (fromIdx < 0 || toIdx < 0) return state;
          const next = [...state.groups];
          const [moved] = next.splice(fromIdx, 1);
          if (!moved) return state;
          next.splice(toIdx, 0, moved);
          return { groups: next };
        }),

      moveGroup: (groupId, delta) =>
        set((state) => {
          const target = state.groups.find((g) => g.id === groupId);
          if (!target) return state;
          const parentKey = target.parentGroupId ?? null;
          // Move among siblings with the same parentGroupId
          const siblingIndices = state.groups
            .map((g, i) => ((g.parentGroupId ?? null) === parentKey ? i : -1))
            .filter((i) => i >= 0);
          const pos = siblingIndices.indexOf(state.groups.indexOf(target));
          const swapPos = pos + delta;
          if (pos < 0 || swapPos < 0 || swapPos >= siblingIndices.length) return state;
          const idxA = siblingIndices[pos]!;
          const idxB = siblingIndices[swapPos]!;
          const next = [...state.groups];
          const tmp = next[idxA]!;
          next[idxA] = next[idxB]!;
          next[idxB] = tmp;
          return { groups: next };
        }),

      setGroupParent: (groupId, parentGroupId) =>
        set((state) => {
          if (parentGroupId === groupId) return state;
          // Enforce clean 1-level nesting: a group that already has subgroups cannot become a subgroup,
          // and a subgroup cannot be chosen as a parent.
          const hasChildren = state.groups.some((g) => g.parentGroupId === groupId);
          if (parentGroupId && hasChildren) return state;
          const targetParent = parentGroupId
            ? state.groups.find((g) => g.id === parentGroupId)
            : null;
          if (targetParent?.parentGroupId) return state;
          return {
            groups: state.groups.map((g) =>
              g.id === groupId ? { ...g, parentGroupId: parentGroupId ?? null } : g,
            ),
          };
        }),

      setGroupAutoPatterns: (groupId, patterns) =>
        set((state) => ({
          groups: state.groups.map((g) =>
            g.id === groupId ? { ...g, autoMatchPatterns: patterns } : g,
          ),
        })),

      assignThreadToGroup: (threadKey, groupId) =>
        set((state) => ({
          groups: state.groups.map((g) => {
            const without = g.memberThreadKeys.filter((k) => k !== threadKey);
            if (groupId && g.id === groupId) {
              return { ...g, memberThreadKeys: [...without, threadKey] };
            }
            return { ...g, memberThreadKeys: without };
          }),
        })),

      assignThreadsToGroup: (threadKeys, groupId) =>
        set((state) => {
          const unique = [...new Set(threadKeys)];
          if (unique.length === 0) return state;
          const moving = new Set(unique);
          return {
            groups: state.groups.map((g) => {
              const without = g.memberThreadKeys.filter((k) => !moving.has(k));
              if (groupId && g.id === groupId) {
                return { ...g, memberThreadKeys: [...without, ...unique] };
              }
              return { ...g, memberThreadKeys: without };
            }),
          };
        }),

      createLabel: (name, color) => {
        const trimmed = name.trim().toLowerCase();
        if (!trimmed) return "";
        const existing = get().labels.find((l) => l.name.toLowerCase() === trimmed);
        if (existing) return existing.id;
        const id = `lbl-${Date.now().toString(36)}`;
        const picked =
          color ?? GROUP_COLORS[get().labels.length % GROUP_COLORS.length] ?? "#d97706";
        set((state) => ({
          labels: [...state.labels, { id, name: trimmed, color: picked }],
        }));
        return id;
      },

      toggleThreadLabel: (threadKey, labelId) =>
        set((state) => {
          const current = state.threadLabels[threadKey] ?? [];
          const exists = current.includes(labelId);
          return {
            threadLabels: {
              ...state.threadLabels,
              [threadKey]: exists
                ? current.filter((id) => id !== labelId)
                : [...current, labelId],
            },
          };
        }),

      setThreadParent: (childKey, parentKey) =>
        set((state) => {
          if (parentKey === childKey) return state;
          const next = { ...state.parentByThreadKey };
          if (!parentKey) {
            delete next[childKey];
          } else {
            next[childKey] = parentKey;
          }
          return { parentByThreadKey: next };
        }),

      addThreadLink: (fromKey, toKey, kind, label) =>
        set((state) => {
          if (!fromKey || !toKey || fromKey === toKey) return state;
          const exists = state.threadLinks.some((l) =>
            kind === "related"
              ? (l.fromKey === fromKey && l.toKey === toKey) ||
                (l.fromKey === toKey && l.toKey === fromKey)
              : l.fromKey === fromKey && l.toKey === toKey && l.kind === kind,
          );
          if (exists) return state;
          const trimmed = label?.trim();
          const link: CustomThreadLink = {
            id: `lnk-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
            fromKey,
            toKey,
            kind,
            ...(trimmed ? { label: trimmed } : {}),
            createdAtMs: Date.now(),
          };
          return { threadLinks: [...state.threadLinks, link] };
        }),

      removeThreadLink: (linkId) =>
        set((state) => ({
          threadLinks: state.threadLinks.filter((l) => l.id !== linkId),
        })),

      removeThreadLinksBetween: (keyA, keyB) =>
        set((state) => ({
          threadLinks: state.threadLinks.filter(
            (l) =>
              !(
                (l.fromKey === keyA && l.toKey === keyB) ||
                (l.fromKey === keyB && l.toKey === keyA)
              ),
          ),
        })),

      toggleParentCollapsed: (parentKey) =>
        set((state) => ({
          collapsedParents: {
            ...state.collapsedParents,
            [parentKey]: !(state.collapsedParents[parentKey] ?? true),
          },
        })),

      toggleSectionCollapsed: (sectionKey) =>
        set((state) => ({
          collapsedSections: {
            ...state.collapsedSections,
            [sectionKey]: !state.collapsedSections[sectionKey],
          },
        })),

      setAllSectionsCollapsed: (keys, collapsed) =>
        set((state) => {
          const nextSections = { ...state.collapsedSections };
          for (const k of keys) nextSections[k] = collapsed;
          return {
            collapsedSections: nextSections,
            groups: state.groups.map((g) => ({ ...g, collapsed })),
          };
        }),

      togglePinOverride: (threadKey, currentPinned) =>
        set((state) => ({
          pinnedOverrides: {
            ...state.pinnedOverrides,
            [threadKey]: !currentPinned,
          },
        })),

      createDemoThread: ({ title, parentKey, groupId, environmentId }) => {
        const envId = environmentId ?? "demo-omarchy";
        const envMeta =
          envId === "demo-lucky-fox"
            ? { label: "Lucky Fox", device: "lucky-fox (server)" }
            : envId === "demo-bold-comet"
              ? { label: "bold-comet-6423", device: "instabox-vm" }
              : { label: "Omarchy Laptop", device: "omarchy-laptop" };
        const id = `t-${Date.now().toString(36)}`;
        const key = `${envId}:${id}`;
        const newThread: CustomThreadItem = {
          key,
          id,
          environmentId: envId,
          environmentLabel: envMeta.label,
          deviceLabel: envMeta.device,
          projectId: "proj-t3code",
          projectName: "t3code",
          title: title.trim() || "Untitled thread",
          branch: "custom-frontend",
          status: "working",
          hasPendingApproval: false,
          pinned: false,
          updatedAtMs: Date.now(),
          nativeParentKey: parentKey ?? null,
          isDemo: true,
        };
        set((state) => {
          const targetGroupId =
            groupId ??
            (parentKey
              ? state.groups.find((g) => g.memberThreadKeys.includes(parentKey))?.id ?? null
              : null);
          const groups = targetGroupId
            ? state.groups.map((g) =>
                g.id === targetGroupId
                  ? { ...g, memberThreadKeys: [...g.memberThreadKeys, key] }
                  : g,
              )
            : state.groups;
          const parentByThreadKey = parentKey
            ? { ...state.parentByThreadKey, [key]: parentKey }
            : state.parentByThreadKey;
          return {
            demoThreads: [newThread, ...state.demoThreads],
            groups,
            parentByThreadKey,
            selectedDemoThreadKey: key,
          };
        });
        return key;
      },

      cycleDemoThreadStatus: (threadKey) =>
        set((state) => {
          const order: Array<CustomThreadItem["status"]> = [
            "working",
            "idle",
            "settled",
            "archived",
          ];
          return {
            demoThreads: state.demoThreads.map((t) => {
              if (t.key !== threadKey) return t;
              const next = order[(order.indexOf(t.status) + 1) % order.length] ?? "idle";
              return { ...t, status: next, updatedAtMs: Date.now() };
            }),
          };
        }),

      exportConfigJson: () => {
        const s = get();
        return JSON.stringify(
          {
            version: 1,
            groups: s.groups,
            labels: s.labels,
            threadLabels: s.threadLabels,
            parentByThreadKey: s.parentByThreadKey,
            threadLinks: s.threadLinks,
            canvasSavedLenses: s.canvasSavedLenses,
            pinnedOverrides: s.pinnedOverrides,
            councilPresets: s.councilPresets,
            councils: s.councils,
            swarmPresets: s.swarmPresets,
            swarms: s.swarms,
            sharedSwarmLaneLimits: s.sharedSwarmLaneLimits,
            favoritePresets: s.favoritePresets,
            modelQuickslots: s.modelQuickslots,
          },
          null,
          2,
        );
      },

      importConfigJson: (raw) => {
        try {
          const parsed = JSON.parse(raw) as Partial<CustomWorkspaceState>;
          set((state) => ({
            groups: Array.isArray(parsed.groups) ? parsed.groups : state.groups,
            labels: Array.isArray(parsed.labels) ? parsed.labels : state.labels,
            threadLabels: parsed.threadLabels ?? state.threadLabels,
            parentByThreadKey: parsed.parentByThreadKey ?? state.parentByThreadKey,
            threadLinks: Array.isArray(parsed.threadLinks) ? parsed.threadLinks : state.threadLinks,
            canvasSavedLenses: Array.isArray(parsed.canvasSavedLenses)
              ? parsed.canvasSavedLenses
              : state.canvasSavedLenses,
            pinnedOverrides: parsed.pinnedOverrides ?? state.pinnedOverrides,
            councilPresets: Array.isArray(parsed.councilPresets)
              ? normalizeCouncilPresets(parsed.councilPresets)
              : state.councilPresets,
            councils: Array.isArray(parsed.councils)
              ? normalizeCouncilRooms(parsed.councils)
              : state.councils,
            swarmPresets: Array.isArray(parsed.swarmPresets)
              ? normalizeSwarmPresets(parsed.swarmPresets)
              : state.swarmPresets,
            swarms: Array.isArray(parsed.swarms)
              ? normalizeSwarmRooms(parsed.swarms)
              : state.swarms,
            sharedSwarmLaneLimits:
              parsed.sharedSwarmLaneLimits && typeof parsed.sharedSwarmLaneLimits === "object"
                ? normalizeSharedLaneLimits(parsed.sharedSwarmLaneLimits)
                : state.sharedSwarmLaneLimits,
            favoritePresets:
              parsed.favoritePresets && typeof parsed.favoritePresets === "object"
                ? parsed.favoritePresets
                : state.favoritePresets,
            modelQuickslots: Array.isArray(parsed.modelQuickslots)
              ? normalizeModelQuickslots(parsed.modelQuickslots)
              : state.modelQuickslots,
          }));
          return true;
        } catch {
          return false;
        }
      },
    }),
    {
      name: "t3code:custom-workspace:v1",
      merge: (persistedState, currentState) => {
        const persisted = (persistedState ?? {}) as Omit<
          Partial<CustomWorkspaceState>,
          "filters" | "savedLenses"
        > & {
          filters?: Partial<CustomSidebarFilters> & {
            status?: string;
            environmentId?: string;
            projectId?: string;
            groupId?: string;
            labelId?: string;
          };
          savedLenses?: Array<{
            id: string;
            name: string;
            filters: Partial<CustomSidebarFilters> & {
              status?: string;
              environmentId?: string;
              projectId?: string;
              groupId?: string;
              labelId?: string;
            };
          }>;
        };
        const mergedLenses: SavedFilterLens[] = Array.isArray(persisted.savedLenses)
          ? persisted.savedLenses
              // Drop broken demo-coupled Omarchy preset from v1
              .filter(
                (l) =>
                  !(
                    l.id === "lens-omarchy" &&
                    (l.filters?.environmentId === "demo-omarchy" ||
                      l.filters?.environmentIds?.includes("demo-omarchy"))
                  ),
              )
              .map((l) => ({
                id: l.id,
                name: l.name,
                filters: normalizeFilters(l.filters),
              }))
          : currentState.savedLenses;
        const summitLayout = readSummitLayout(persisted.summitLayout, currentState.summitLayout);
        return {
          ...currentState,
          ...persisted,
          summitLayout,
          summitHome: readSummitLayout(persisted.summitHome, summitLayout),
          summitDensity: persisted.summitDensity === "compact" ? "compact" : "comfortable",
          filters: normalizeFilters(persisted.filters ?? currentState.filters),
          savedLenses: mergedLenses,
          canvasFilters: normalizeFilters(persisted.canvasFilters ?? currentState.canvasFilters),
          canvasSavedLenses: Array.isArray(persisted.canvasSavedLenses)
            ? persisted.canvasSavedLenses.map((l) => ({
                ...l,
                filters: normalizeFilters(l.filters),
              }))
            : currentState.canvasSavedLenses,
          threadLinks: Array.isArray(persisted.threadLinks) ? persisted.threadLinks : [],
          councilPresets: normalizeCouncilPresets(persisted.councilPresets),
          councils: normalizeCouncilRooms(persisted.councils),
          swarmPresets: normalizeSwarmPresets(persisted.swarmPresets),
          swarms: normalizeSwarmRooms(persisted.swarms),
          sharedSwarmLaneLimits: normalizeSharedLaneLimits(persisted.sharedSwarmLaneLimits),
          promptTemplates: Array.isArray(persisted.promptTemplates)
            ? persisted.promptTemplates
            : currentState.promptTemplates,
          hidePresetPromptTemplates: Boolean(persisted.hidePresetPromptTemplates),
          hoistWorkingThreads: Boolean(persisted.hoistWorkingThreads),
          projectsViewMode: persisted.projectsViewMode === "flat" ? "flat" : "tree",
          modelQuickslots: normalizeModelQuickslots(persisted.modelQuickslots),
        };
      },
      partialize: (state) => ({
        sidebarMode: state.sidebarMode,
        summitLayout: state.summitLayout,
        summitHome: state.summitHome,
        summitDensity: state.summitDensity,
        summitScenery: state.summitScenery,
        moreViewsOpen: state.moreViewsOpen,
        demoMode: state.demoMode,
        customModelPickerEnabled: state.customModelPickerEnabled,
        favoritePresets: state.favoritePresets,
        promptTemplates: state.promptTemplates,
        hidePresetPromptTemplates: state.hidePresetPromptTemplates,
        hoistWorkingThreads: state.hoistWorkingThreads,
        projectsViewMode: state.projectsViewMode,
        modelQuickslots: state.modelQuickslots,
        groups: state.groups,
        labels: state.labels,
        threadLabels: state.threadLabels,
        parentByThreadKey: state.parentByThreadKey,
        threadLinks: state.threadLinks,
        collapsedParents: state.collapsedParents,
        collapsedSections: state.collapsedSections,
        openTabKeys: state.openTabKeys,
        activeTabKey: state.activeTabKey,
        spaceScopedTabs: state.spaceScopedTabs,
        savedLenses: state.savedLenses,
        groupNotes: state.groupNotes,
        pinnedOverrides: state.pinnedOverrides,
        homeWindow: state.homeWindow,
        feedTab: state.feedTab,
        feedFilters: state.feedFilters,
        feedSavedLenses: state.feedSavedLenses,
        canvasFilters: state.canvasFilters,
        canvasSavedLenses: state.canvasSavedLenses,
        canvasSyncSidebarFilters: state.canvasSyncSidebarFilters,
        councilPresets: state.councilPresets,
        councils: state.councils,
        swarmPresets: state.swarmPresets,
        swarms: state.swarms,
        sharedSwarmLaneLimits: state.sharedSwarmLaneLimits,
      }),
    },
  ),
);
