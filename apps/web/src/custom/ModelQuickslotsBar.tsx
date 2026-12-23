import { useAtomValue } from "@effect/atom-react";
import { formatComposerModelMention } from "@t3tools/client-runtime/composer-model-mentions";
import type { EnvironmentId, ProviderInstanceId } from "@t3tools/contracts";
import { formatModelSlugName } from "@t3tools/shared/model";
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  SlidersHorizontalIcon,
  ZapIcon,
  SearchIcon,
  SparklesIcon,
  StarIcon,
  XIcon,
} from "lucide-react";
import { memo, useMemo, useRef, useState } from "react";

import { ComposerControl } from "../components/chat/ComposerControl";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { Popover, PopoverPopup, PopoverTrigger } from "../components/ui/popover";
import { type ComposerThreadTarget, useComposerDraftStore } from "../composerDraftStore";
import { useEnvironmentModelPreferences, useEnvironmentSettings } from "../hooks/useSettings";
import { cn } from "../lib/utils";
import { providerModelKey } from "../modelOrdering";
import { getAppModelOptionsForInstance } from "../modelSelection";
import {
  deriveProviderInstanceEntries,
  isProviderInstancePickerVisible,
  shouldShowInstanceBadge,
  type ProviderInstanceEntry,
} from "../providerInstances";
import { EMPTY_SERVER_PROVIDERS, serverEnvironment } from "../state/server";
import { SummitPopover } from "./SummitPopover";
import { useCustomWorkspaceStore } from "./workspaceStore";

interface ModelCandidate {
  readonly key: string;
  readonly providerInstanceId: ProviderInstanceId;
  readonly providerEntry: ProviderInstanceEntry;
  readonly modelId: string;
  readonly modelName: string;
  readonly isFavorite: boolean;
}

export const ModelQuickslotsBar = memo(function ModelQuickslotsBar(props: {
  environmentId: EnvironmentId;
  target: ComposerThreadTarget;
}) {
  const { environmentId, target } = props;

  const modelQuickslots = useCustomWorkspaceStore((s) => s.modelQuickslots);
  const favoritePresets = useCustomWorkspaceStore((s) => s.favoritePresets);
  const addModelQuickslot = useCustomWorkspaceStore((s) => s.addModelQuickslot);
  const updateModelQuickslot = useCustomWorkspaceStore((s) => s.updateModelQuickslot);
  const removeModelQuickslot = useCustomWorkspaceStore((s) => s.removeModelQuickslot);
  const moveModelQuickslot = useCustomWorkspaceStore((s) => s.moveModelQuickslot);
  const importFavoriteQuickslots = useCustomWorkspaceStore((s) => s.importFavoriteQuickslots);

  const insertTextAtCaret = useComposerDraftStore((s) => s.insertTextAtCaret);

  const providerStatuses =
    useAtomValue(serverEnvironment.providersValueAtom(environmentId)) ?? EMPTY_SERVER_PROVIDERS;
  const settings = useEnvironmentSettings(environmentId);
  const { favorites } = useEnvironmentModelPreferences(environmentId);

  const trigger = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [managerAnchor, setManagerAnchor] = useState<HTMLElement | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCandidateKey, setSelectedCandidateKey] = useState<string | null>(null);
  const [customLabel, setCustomLabel] = useState("");

  const providerEntries = useMemo(
    () => deriveProviderInstanceEntries(providerStatuses),
    [providerStatuses],
  );

  const enabledEntries = useMemo(
    () => providerEntries.filter(isProviderInstancePickerVisible),
    [providerEntries],
  );

  const entryById = useMemo(() => {
    const map = new Map<string, ProviderInstanceEntry>();
    for (const entry of providerEntries) {
      map.set(entry.instanceId, entry);
    }
    return map;
  }, [providerEntries]);

  const modelNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of providerEntries) {
      const options = getAppModelOptionsForInstance(settings, entry);
      for (const option of options) {
        map.set(`${entry.instanceId}/${option.slug}`, option.name);
      }
      for (const model of entry.models) {
        const key = `${entry.instanceId}/${model.slug}`;
        if (!map.has(key)) {
          map.set(key, model.name);
        }
      }
    }
    return map;
  }, [providerEntries, settings]);

  const favoriteKeySet = useMemo(
    () => new Set(favorites.map((fav) => `${fav.provider}/${fav.model}`)),
    [favorites],
  );

  const addedKeySet = useMemo(
    () => new Set(modelQuickslots.map((slot) => `${slot.providerInstanceId}/${slot.modelId}`)),
    [modelQuickslots],
  );

  const allCandidates = useMemo<ReadonlyArray<ModelCandidate>>(() => {
    const list: ModelCandidate[] = [];
    const seen = new Set<string>();

    // Prioritize favorites first
    for (const fav of favorites) {
      const entry = entryById.get(fav.provider);
      if (!entry || !entry.enabled) continue;
      const key = `${entry.instanceId}/${fav.model}`;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({
        key,
        providerInstanceId: entry.instanceId,
        providerEntry: entry,
        modelId: fav.model,
        modelName: modelNameByKey.get(key) ?? formatModelSlugName(fav.model),
        isFavorite: true,
      });
    }

    // Then all enabled providers and their visible models
    for (const entry of enabledEntries) {
      const options = getAppModelOptionsForInstance(settings, entry);
      for (const option of options) {
        const key = `${entry.instanceId}/${option.slug}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          key,
          providerInstanceId: entry.instanceId,
          providerEntry: entry,
          modelId: option.slug,
          modelName: option.name,
          isFavorite: favoriteKeySet.has(key),
        });
      }
    }

    return list;
  }, [enabledEntries, entryById, favoriteKeySet, favorites, modelNameByKey, settings]);

  const filteredCandidates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return allCandidates;
    return allCandidates.filter(
      (candidate) =>
        candidate.modelName.toLowerCase().includes(q) ||
        candidate.modelId.toLowerCase().includes(q) ||
        candidate.providerEntry.displayName.toLowerCase().includes(q) ||
        candidate.providerInstanceId.toLowerCase().includes(q),
    );
  }, [allCandidates, searchQuery]);

  const favoriteCandidates = useMemo(
    () => filteredCandidates.filter((c) => c.isFavorite),
    [filteredCandidates],
  );
  const otherCandidates = useMemo(
    () => filteredCandidates.filter((c) => !c.isFavorite),
    [filteredCandidates],
  );

  const selectedCandidate = useMemo(
    () => allCandidates.find((c) => c.key === selectedCandidateKey) ?? null,
    [allCandidates, selectedCandidateKey],
  );

  const handleInsertQuickslot = (providerInstanceId: string, modelId: string) => {
    const mention = `${formatComposerModelMention(providerInstanceId, modelId)} `;
    setOpen(false);
    insertTextAtCaret(target, mention);
  };

  const handleOpenManager = () => {
    setOpen(false);
    setManagerAnchor(trigger.current?.querySelector("button") ?? null);
  };

  const handleAddSelected = () => {
    if (!selectedCandidate) return;
    const trimmed = customLabel.trim();
    addModelQuickslot({
      providerInstanceId: selectedCandidate.providerInstanceId,
      modelId: selectedCandidate.modelId,
      ...(trimmed ? { label: trimmed } : {}),
    });
    setCustomLabel("");
    setSelectedCandidateKey(null);
  };

  const handleImportFavorites = () => {
    const entries = favorites.map((fav) => {
      const presetAlias = favoritePresets[providerModelKey(fav.provider, fav.model)]?.alias?.trim();
      return {
        providerInstanceId: String(fav.provider),
        modelId: fav.model,
        ...(presetAlias ? { label: presetAlias } : {}),
      };
    });
    importFavoriteQuickslots(entries);
  };

  return (
    <div ref={trigger} data-custom-model-quickslots="true" className="me-1 flex shrink-0 items-center">
      <Popover open={open && !managerAnchor} onOpenChange={setOpen}>
        <PopoverTrigger
          openOnHover={!managerAnchor}
          delay={0}
          closeDelay={150}
          aria-label="Model Quickslots"
          onMouseDown={(event) => event.preventDefault()}
          onContextMenu={(event) => {
            event.preventDefault();
            handleOpenManager();
          }}
          onClick={() => {
            if (managerAnchor) setManagerAnchor(null);
          }}
          render={<ComposerControl size="sm" className="size-7 px-0 data-popup-open:bg-accent" />}
        >
          <ZapIcon data-composer-control-icon className="size-4" />
        </PopoverTrigger>
        <PopoverPopup
          side="top"
          align="start"
          padding="none"
          initialFocus={false}
          finalFocus={false}
          aria-label="Model Quickslots"
          className="w-72 max-w-[calc(100vw-1rem)]"
        >
          <div className="p-1 text-xs">
            <div className="flex items-center justify-between px-2 py-1.5 text-muted-foreground">
              <span>Quickslots</span>
              <span className="tabular-nums">{modelQuickslots.length}</span>
            </div>
            <div className="max-h-[min(45vh,20rem)] overflow-y-auto [scrollbar-width:thin]">
              {modelQuickslots.map((slot) => {
                const entry = entryById.get(slot.providerInstanceId);
                const key = `${slot.providerInstanceId}/${slot.modelId}`;
                const name = modelNameByKey.get(key) ?? formatModelSlugName(slot.modelId);
                const label = slot.label?.trim() || name;
                return (
                  <button
                    key={slot.id}
                    type="button"
                    className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                    aria-label={`${label} · ${entry?.displayName ?? slot.providerInstanceId} · ${name}`}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => handleInsertQuickslot(slot.providerInstanceId, slot.modelId)}
                    onContextMenu={(event) => {
                      event.preventDefault();
                      handleOpenManager();
                    }}
                  >
                    {entry ? (
                      <ProviderInstanceIcon
                        driverKind={entry.driverKind}
                        displayName={entry.displayName}
                        accentColor={entry.accentColor}
                        acpRegistryAgentId={entry.acpRegistryAgentId}
                        acpRegistryIconUrl={entry.acpRegistryIconUrl}
                        showBadge={shouldShowInstanceBadge(entry, providerEntries)}
                        size="compact"
                      />
                    ) : (
                      <SparklesIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    )}
                    <span className="min-w-0 truncate font-medium">{label}</span>
                    <span className="ms-auto max-w-[55%] truncate text-2xs text-muted-foreground">
                      {label === name ? entry?.displayName ?? slot.providerInstanceId : name}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={handleOpenManager}
              className="mt-1 flex w-full items-center gap-2 rounded-md border-t border-border px-2 py-2 text-muted-foreground hover:bg-accent hover:text-foreground"
            >
              <SlidersHorizontalIcon className="size-3.5" />
              Quản lý Quickslots
            </button>
          </div>
        </PopoverPopup>
      </Popover>

      {managerAnchor ? (
        <SummitPopover
          anchor={managerAnchor}
          label="Model Quickslots"
          role="dialog"
          width={360}
          onClose={() => setManagerAnchor(null)}
          className="p-2.5"
        >
          <div className="flex items-center justify-between gap-2 pb-2">
            <span className="text-xs font-semibold text-foreground">Model Quickslots</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={favorites.length === 0}
                onClick={handleImportFavorites}
                title="Thêm nhanh các model trong Favorites"
                className="inline-flex h-6 items-center gap-1 rounded-md border border-border/70 bg-muted/40 px-2 text-2xs font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-45"
              >
                <StarIcon className="size-3" />
                <span>Import Favorites</span>
              </button>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setManagerAnchor(null)}
                className="inline-flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <XIcon className="size-3.5" />
              </button>
            </div>
          </div>

          {modelQuickslots.length > 0 ? (
            <div className="mb-2.5 space-y-1 border-b border-border/70 pb-2.5">
              <div className="text-[11px] font-medium text-muted-foreground">
                Đang hiển thị ({modelQuickslots.length})
              </div>
              <div className="max-h-40 space-y-1 overflow-y-auto pr-0.5">
                {modelQuickslots.map((slot, index) => {
                  const entry = entryById.get(slot.providerInstanceId);
                  const key = `${slot.providerInstanceId}/${slot.modelId}`;
                  const defaultName = modelNameByKey.get(key) ?? formatModelSlugName(slot.modelId);

                  return (
                    <div
                      key={slot.id}
                      className="flex items-center gap-1.5 rounded-md border border-border/60 bg-muted/25 px-1.5 py-1"
                    >
                      <span
                        className="inline-flex shrink-0 items-center"
                        title={formatComposerModelMention(slot.providerInstanceId, slot.modelId)}
                      >
                        {entry ? (
                          <ProviderInstanceIcon
                            driverKind={entry.driverKind}
                            displayName={entry.displayName}
                            accentColor={entry.accentColor}
                            acpRegistryAgentId={entry.acpRegistryAgentId}
                            acpRegistryIconUrl={entry.acpRegistryIconUrl}
                            showBadge={shouldShowInstanceBadge(entry, providerEntries)}
                            size="compact"
                          />
                        ) : (
                          <SparklesIcon className="size-3.5 text-muted-foreground" />
                        )}
                      </span>
                      <input
                        type="text"
                        value={slot.label ?? ""}
                        placeholder={defaultName}
                        aria-label={`Nhãn ngắn cho ${defaultName}`}
                        onChange={(event) =>
                          updateModelQuickslot(slot.id, { label: event.target.value })
                        }
                        className="min-w-0 flex-1 rounded bg-transparent px-1 py-0.5 text-xs text-foreground placeholder:text-muted-foreground/70 focus:bg-background focus:outline-none focus:ring-1 focus:ring-ring"
                      />
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          disabled={index === 0}
                          aria-label="Lên trên"
                          onClick={() => moveModelQuickslot(slot.id, -1)}
                          className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
                        >
                          <ChevronUpIcon className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === modelQuickslots.length - 1}
                          aria-label="Xuống dưới"
                          onClick={() => moveModelQuickslot(slot.id, 1)}
                          className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:opacity-35"
                        >
                          <ChevronDownIcon className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label="Xóa quickslot"
                          onClick={() => removeModelQuickslot(slot.id)}
                          className="inline-flex size-5 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-accent hover:text-destructive"
                        >
                          <XIcon className="size-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          <div className="space-y-2">
            <div className="text-[11px] font-medium text-muted-foreground">Thêm model</div>
            <div className="relative">
              <SearchIcon className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Tìm model hoặc provider..."
                className="h-7 w-full rounded-md border border-border/70 bg-background/60 pr-2 pl-7 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
            </div>

            <div className="max-h-48 space-y-1 overflow-y-auto rounded-md border border-border/60 bg-background/40 p-1">
              {filteredCandidates.length === 0 ? (
                <div className="px-2 py-3 text-center text-2xs text-muted-foreground">
                  Không tìm thấy model phù hợp
                </div>
              ) : (
                <>
                  {favoriteCandidates.length > 0 ? (
                    <div className="space-y-0.5">
                      <div className="px-1.5 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                        Favorites
                      </div>
                      {favoriteCandidates.map((candidate) => (
                        <CandidateRow
                          key={candidate.key}
                          candidate={candidate}
                          allEntries={providerEntries}
                          selected={selectedCandidateKey === candidate.key}
                          alreadyAdded={addedKeySet.has(candidate.key)}
                          onSelect={() => setSelectedCandidateKey(candidate.key)}
                          onQuickAdd={() => {
                            const trimmed = customLabel.trim();
                            addModelQuickslot({
                              providerInstanceId: candidate.providerInstanceId,
                              modelId: candidate.modelId,
                              ...(trimmed ? { label: trimmed } : {}),
                            });
                            setCustomLabel("");
                          }}
                        />
                      ))}
                    </div>
                  ) : null}

                  {otherCandidates.length > 0 ? (
                    <div className={cn("space-y-0.5", favoriteCandidates.length > 0 && "pt-1.5")}>
                      {favoriteCandidates.length > 0 ? (
                        <div className="px-1.5 pt-0.5 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                          Models
                        </div>
                      ) : null}
                      {otherCandidates.map((candidate) => (
                        <CandidateRow
                          key={candidate.key}
                          candidate={candidate}
                          allEntries={providerEntries}
                          selected={selectedCandidateKey === candidate.key}
                          alreadyAdded={addedKeySet.has(candidate.key)}
                          onSelect={() => setSelectedCandidateKey(candidate.key)}
                          onQuickAdd={() => {
                            const trimmed = customLabel.trim();
                            addModelQuickslot({
                              providerInstanceId: candidate.providerInstanceId,
                              modelId: candidate.modelId,
                              ...(trimmed ? { label: trimmed } : {}),
                            });
                            setCustomLabel("");
                          }}
                        />
                      ))}
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={customLabel}
                onChange={(event) => setCustomLabel(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && selectedCandidate) {
                    event.preventDefault();
                    handleAddSelected();
                  }
                }}
                placeholder="Nhãn ngắn (tuỳ chọn)"
                className="h-7 min-w-0 flex-1 rounded-md border border-border/70 bg-background/60 px-2 text-xs text-foreground placeholder:text-muted-foreground focus:border-ring focus:outline-none"
              />
              <button
                type="button"
                disabled={!selectedCandidate}
                onClick={handleAddSelected}
                className="inline-flex h-7 shrink-0 items-center rounded-md border border-border bg-secondary px-2.5 text-xs font-medium text-secondary-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-45"
              >
                Thêm
              </button>
            </div>
          </div>
        </SummitPopover>
      ) : null}
    </div>
  );
});

const CandidateRow = memo(function CandidateRow(props: {
  candidate: ModelCandidate;
  allEntries: ReadonlyArray<ProviderInstanceEntry>;
  selected: boolean;
  alreadyAdded: boolean;
  onSelect: () => void;
  onQuickAdd: () => void;
}) {
  const { candidate, allEntries, selected, alreadyAdded, onSelect, onQuickAdd } = props;
  const entry = candidate.providerEntry;

  return (
    <button
      type="button"
      onClick={onSelect}
      onDoubleClick={onQuickAdd}
      title={`${entry.displayName} · ${candidate.modelId} (nhấp đúp để thêm ngay)`}
      className={cn(
        "flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors",
        selected
          ? "bg-accent text-foreground"
          : "text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      <ProviderInstanceIcon
        driverKind={entry.driverKind}
        displayName={entry.displayName}
        accentColor={entry.accentColor}
        acpRegistryAgentId={entry.acpRegistryAgentId}
        acpRegistryIconUrl={entry.acpRegistryIconUrl}
        showBadge={shouldShowInstanceBadge(entry, allEntries)}
        size="compact"
      />
      <span className="min-w-0 flex-1 truncate text-foreground">{candidate.modelName}</span>
      <span className="max-w-20 shrink-0 truncate text-[10px] text-muted-foreground">
        {entry.displayName}
      </span>
      {alreadyAdded ? <CheckIcon className="size-3 shrink-0 text-muted-foreground" /> : null}
    </button>
  );
});
