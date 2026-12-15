import {
  ArrowUpRightIcon,
  BotIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CrosshairIcon,
  FileTextIcon,
  GaugeIcon,
  GitBranchIcon,
  GlobeIcon,
  Link2Icon,
  MapPinIcon,
  MoreHorizontalIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  StickyNoteIcon,
  TerminalIcon,
  XIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { cn } from "../lib/utils";
import type {
  CanvasFrame,
  CanvasLayoutResult,
  CanvasPinnedPanel,
  CanvasStickyNote,
  CanvasTerminalTile,
  CanvasWebPreview,
} from "./canvasLayout";
import { CanvasCardInlineApproval } from "./CanvasOverlays";
import { CompactSubscriptionQuotas, type QuotaProviderSummary } from "./SubscriptionQuotas";
import { GroupIcon } from "./GroupIconBadge";
import { getLabelBadgeStyle } from "./filterUtils";
import type { CustomThreadItem } from "./types";

function formatRelativeShort(ms: number): string {
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (sec < 60) return `${sec}s`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  return `${Math.floor(hr / 24)}d`;
}

export interface MobileProviderEntry {
  driverKind: Parameters<typeof ProviderInstanceIcon>[0]["driverKind"];
  displayName: string;
  accentColor?: string | undefined;
  acpRegistryAgentId?: string | undefined;
  acpRegistryIconUrl?: string | undefined;
}

/**
 * Mobile-friendly bottom sheet with backdrop dim, safe-area padding, and touch-safe scrolling.
 */
export function CanvasBottomSheet({
  title,
  subtitle,
  headerRight,
  onClose,
  maxHeightClass = "max-h-[82dvh]",
  children,
}: {
  title: string;
  subtitle?: string | undefined;
  headerRight?: ReactNode;
  onClose: () => void;
  maxHeightClass?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-canvas-interactive
      className="fixed inset-0 z-50 flex flex-col justify-end bg-black/55 backdrop-blur-[1.5px]"
      onPointerDown={(e) => {
        e.stopPropagation();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        role="dialog"
        aria-label={title}
        className={cn(
          "flex w-full flex-col overflow-hidden rounded-t-2xl border-t border-border bg-popover text-popover-foreground shadow-2xl",
          maxHeightClass,
        )}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drag affordance pill */}
        <div className="flex shrink-0 justify-center pt-2 pb-1">
          <span className="h-1 w-9 rounded-full bg-muted-foreground/30" />
        </div>

        {/* Sticky sheet header */}
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/60 px-3.5 pb-2.5 pt-0.5">
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold text-foreground">{title}</div>
            {subtitle ? (
              <div className="truncate text-[10.5px] text-muted-foreground">{subtitle}</div>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label={`Close ${title}`}
            >
              <XIcon className="size-4" />
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3.5 py-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
          {children}
        </div>
      </div>
    </div>
  );
}

/**
 * Mobile companion Outline / District Stack view for Fleet Canvas.
 * Mirrors the exact live filtered districts, threads, approvals, and attached canvas tools,
 * with 1-tap "Locate on map" buttons to jump straight into the Spatial Canvas.
 */
export function CanvasMobileOutlineView({
  layout,
  labels,
  effectiveLabelsOfThread,
  linkedCountByKey,
  providerEntriesByEnv,
  notes,
  previews,
  terminals,
  pinnedPanels,
  focusedKey,
  connectFromKey,
  onToggleFrameCollapsed,
  onToggleFoldQuietFrame,
  onLocateFrameOnMap,
  onLocateThreadOnMap,
  onOpenThreadQuickView,
  onOpenThreadActions,
  onOpenFrameActions,
  onLaunchFromFrame,
  onCompleteConnection,
  onOpenNewThread,
  onResetFilters,
  hasActiveFilters,
  quotaProviders = [],
  quotaShowUsed = false,
  quotasRefreshing = false,
  onRefreshQuotas,
  onOpenFullUsage,
}: {
  layout: CanvasLayoutResult;
  labels: ReadonlyArray<{ id: string; name: string; color: string }>;
  effectiveLabelsOfThread: ReadonlyMap<string, readonly string[]>;
  linkedCountByKey: ReadonlyMap<string, number>;
  providerEntriesByEnv: ReadonlyMap<string, ReadonlyMap<string, MobileProviderEntry>>;
  notes: readonly CanvasStickyNote[];
  previews: readonly CanvasWebPreview[];
  terminals: readonly CanvasTerminalTile[];
  pinnedPanels: readonly CanvasPinnedPanel[];
  focusedKey: string | null;
  connectFromKey: string | null;
  onToggleFrameCollapsed: (frameId: string) => void;
  onToggleFoldQuietFrame?: (frameId: string) => void;
  onLocateFrameOnMap: (frame: CanvasFrame) => void;
  onLocateThreadOnMap: (threadKey: string) => void;
  onOpenThreadQuickView: (thread: CustomThreadItem) => void;
  onOpenThreadActions: (thread: CustomThreadItem) => void;
  onOpenFrameActions: (frame: CanvasFrame) => void;
  onLaunchFromFrame: (frame: CanvasFrame) => void;
  onCompleteConnection: (threadKey: string) => void;
  onOpenNewThread: () => void;
  onResetFilters: () => void;
  hasActiveFilters: boolean;
  quotaProviders?: readonly QuotaProviderSummary[];
  quotaShowUsed?: boolean;
  quotasRefreshing?: boolean;
  onRefreshQuotas?: () => void;
  onOpenFullUsage?: () => void;
}) {
  const attachedCountsByOwner = new Map<
    string,
    { terminals: number; notes: number; previews: number; panels: number }
  >();
  const bump = (ownerKey: string | undefined, kind: "terminals" | "notes" | "previews" | "panels") => {
    if (!ownerKey) return;
    const cur = attachedCountsByOwner.get(ownerKey) ?? {
      terminals: 0,
      notes: 0,
      previews: 0,
      panels: 0,
    };
    cur[kind] += 1;
    attachedCountsByOwner.set(ownerKey, cur);
  };
  for (const t of terminals) bump(t.ownerKey, "terminals");
  for (const n of notes) bump(n.ownerKey, "notes");
  for (const p of previews) bump(p.ownerKey, "previews");
  for (const p of pinnedPanels) bump(p.ownerKey, "panels");

  const standaloneCount =
    notes.filter((n) => !n.ownerKey).length +
    previews.filter((p) => !p.ownerKey).length +
    terminals.filter((t) => !t.ownerKey).length;

  const nodesByFrame = new Map<string, typeof layout.nodes>();
  const unframedNodes: typeof layout.nodes = [];
  for (const n of layout.nodes) {
    if (n.frameId) {
      const list = nodesByFrame.get(n.frameId) ?? [];
      list.push(n);
      nodesByFrame.set(n.frameId, list);
    } else {
      unframedNodes.push(n);
    }
  }

  const renderThreadRow = (node: CanvasLayoutResult["nodes"][number]) => {
    const { thread } = node;
    const isFocused = focusedKey === thread.key;
    const isConnectSource = connectFromKey === thread.key;
    const linkCount = linkedCountByKey.get(thread.key) ?? 0;
    const attached = attachedCountsByOwner.get(thread.key);
    const cardLabelIds = effectiveLabelsOfThread.get(thread.key) ?? [];
    const cardLabels = cardLabelIds
      .map((lid) => labels.find((l) => l.id === lid))
      .filter((l): l is NonNullable<typeof l> => Boolean(l));
    const providerEntry = thread.providerInstanceId
      ? providerEntriesByEnv.get(thread.environmentId)?.get(thread.providerInstanceId) ?? null
      : null;

    return (
      <div
        key={thread.key}
        onClick={() => {
          if (connectFromKey) {
            onCompleteConnection(thread.key);
            return;
          }
          onOpenThreadQuickView(thread);
        }}
        className={cn(
          "flex flex-col gap-2 rounded-xl border bg-card/95 p-3 shadow-xs transition-colors active:bg-accent/50",
          isConnectSource
            ? "border-violet-400 ring-1 ring-violet-400/50"
            : thread.hasPendingApproval
              ? "border-amber-400/70 bg-amber-500/[0.04]"
              : isFocused
                ? "border-primary/60"
                : "border-border/70",
        )}
      >
        <div className="flex items-start gap-2">
          <span
            className={cn(
              "mt-1.5 size-2 shrink-0 rounded-full",
              thread.hasPendingApproval
                ? "bg-amber-400"
                : thread.status === "working"
                  ? "animate-pulse bg-emerald-400"
                  : thread.status === "settled"
                    ? "bg-muted-foreground/35"
                    : "bg-muted-foreground/70",
            )}
          />
          <div className="min-w-0 flex-1">
            <div className="line-clamp-2 text-[13px] font-semibold leading-snug text-foreground">
              {thread.title}
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onLocateThreadOnMap(thread.key);
              }}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground active:bg-accent active:text-foreground"
              aria-label={`Locate ${thread.title} on map`}
              title="Locate on map"
            >
              <CrosshairIcon className="size-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onOpenThreadActions(thread);
              }}
              className="inline-flex size-8 items-center justify-center rounded-lg border border-border/60 bg-background/70 text-muted-foreground active:bg-accent active:text-foreground"
              aria-label={`Actions for ${thread.title}`}
              title="Thread actions"
            >
              <MoreHorizontalIcon className="size-4" />
            </button>
          </div>
        </div>

        {/* Metadata row */}
        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-muted-foreground">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            {providerEntry ? (
              <span className="inline-flex size-4 shrink-0 items-center justify-center">
                <ProviderInstanceIcon
                  driverKind={providerEntry.driverKind}
                  displayName={providerEntry.displayName}
                  accentColor={providerEntry.accentColor}
                  acpRegistryAgentId={providerEntry.acpRegistryAgentId}
                  acpRegistryIconUrl={providerEntry.acpRegistryIconUrl}
                  className="size-3.5"
                />
              </span>
            ) : (
              <BotIcon className="size-3.5 shrink-0 opacity-70" />
            )}
            <span className="max-w-28 truncate rounded bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground/85">
              {thread.environmentLabel}
            </span>
            <span className="max-w-32 truncate">{thread.projectName}</span>
            {cardLabels.slice(0, 2).map((lbl) => (
              <span
                key={lbl.id}
                className="shrink-0 rounded-full border px-1.5 py-0 text-[9.5px] font-medium"
                style={getLabelBadgeStyle(lbl.color)}
              >
                {lbl.name}
              </span>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {attached && attached.terminals > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-emerald-400">
                <TerminalIcon className="size-3" />
                {attached.terminals}
              </span>
            ) : null}
            {attached && attached.previews > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-sky-400">
                <GlobeIcon className="size-3" />
                {attached.previews}
              </span>
            ) : null}
            {attached && attached.notes > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-amber-400">
                <StickyNoteIcon className="size-3" />
                {attached.notes}
              </span>
            ) : null}
            {attached && attached.panels > 0 ? (
              <span className="inline-flex items-center gap-0.5 text-violet-400">
                <FileTextIcon className="size-3" />
                {attached.panels}
              </span>
            ) : null}
            {thread.pinned ? <PinIcon className="size-3 text-amber-400" /> : null}
            {linkCount > 0 ? (
              <span className="inline-flex items-center gap-0.5 rounded bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-300">
                <Link2Icon className="size-2.5" />
                {linkCount}
              </span>
            ) : null}
            {thread.branch ? <GitBranchIcon className="size-3 opacity-60" /> : null}
            <span className="font-mono text-[10px] opacity-80">
              {formatRelativeShort(thread.updatedAtMs)}
            </span>
          </div>
        </div>

        {/* Inline 1-click Approve / Decline / Answer strip */}
        {thread.hasPendingApproval && !thread.isDemo ? (
          <div onClick={(e) => e.stopPropagation()}>
            <CanvasCardInlineApproval
              thread={thread}
              onOpenQuickView={() => onOpenThreadQuickView(thread)}
            />
          </div>
        ) : null}
      </div>
    );
  };

  if (layout.nodes.length === 0 && layout.frames.length === 0) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-[13px] font-semibold text-foreground">No threads match these filters</p>
        <p className="text-[11.5px] text-muted-foreground">
          Switch to All, adjust your filters, or start a new thread on the canvas.
        </p>
        <div className="flex items-center gap-2 pt-1">
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="rounded-full border border-border bg-card px-3.5 py-2 text-[12px] font-medium text-foreground"
            >
              Reset filters
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenNewThread}
            className="inline-flex items-center gap-1 rounded-full bg-primary px-3.5 py-2 text-[12px] font-semibold text-primary-foreground"
          >
            <PlusIcon className="size-3.5" />
            New thread
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain touch-pan-y px-3 pb-20 pt-3">
      <div className="space-y-3">
        {layout.frames.map((frame) => {
          if (frame.kind === "subscriptions") {
            return (
              <section
                key={frame.id}
                className="overflow-hidden rounded-2xl border"
                style={{
                  borderColor: `color-mix(in srgb, ${frame.color} 48%, transparent)`,
                  backgroundColor: `color-mix(in srgb, ${frame.color} 6%, transparent)`,
                }}
              >
                <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => onToggleFrameCollapsed(frame.id)}
                    className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                  >
                    <span style={{ color: frame.color }}>
                      {frame.collapsed ? (
                        <ChevronRightIcon className="size-4 shrink-0" />
                      ) : (
                        <ChevronDownIcon className="size-4 shrink-0" />
                      )}
                    </span>
                    <GaugeIcon className="size-4 shrink-0" style={{ color: frame.color }} />
                    <span
                      className="truncate text-[13px] font-semibold"
                      style={{ color: frame.color }}
                    >
                      {frame.title}
                    </span>
                    {frame.subtitle ? (
                      <span className="shrink-0 rounded-full bg-background/75 px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground/85">
                        {frame.subtitle}
                      </span>
                    ) : null}
                  </button>
                  <div className="flex shrink-0 items-center gap-1">
                    {onRefreshQuotas ? (
                      <button
                        type="button"
                        onClick={onRefreshQuotas}
                        disabled={quotasRefreshing}
                        className="inline-flex size-7 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground active:bg-accent disabled:opacity-50"
                        aria-label="Refresh subscription quotas"
                      >
                        <RefreshCwIcon
                          className={cn("size-3.5", quotasRefreshing && "animate-spin")}
                        />
                      </button>
                    ) : null}
                    {onOpenFullUsage ? (
                      <button
                        type="button"
                        onClick={onOpenFullUsage}
                        className="inline-flex size-7 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground active:bg-accent"
                        aria-label="Open full Usage"
                      >
                        <ArrowUpRightIcon className="size-3.5" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onLocateFrameOnMap(frame)}
                      className="inline-flex h-7 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2 text-[10.5px] font-medium text-muted-foreground active:bg-accent active:text-foreground"
                    >
                      <MapPinIcon className="size-3" />
                      Map
                    </button>
                  </div>
                </div>
                {!frame.collapsed ? (
                  <div className="px-2.5 pb-2.5">
                    <div className="rounded-xl border border-border/60 bg-popover/90 p-2.5">
                      <CompactSubscriptionQuotas
                        providers={quotaProviders}
                        showUsed={quotaShowUsed}
                        maxHeightClass="max-h-none"
                      />
                    </div>
                  </div>
                ) : null}
              </section>
            );
          }

          const frameNodes = nodesByFrame.get(frame.id) ?? [];
          const workingInFrame = frameNodes.filter((n) => n.thread.status === "working").length;
          const pendingInFrame = frameNodes.filter((n) => n.thread.hasPendingApproval).length;

          return (
            <section
              key={frame.id}
              className="overflow-hidden rounded-2xl border"
              style={{
                borderColor: `color-mix(in srgb, ${frame.color} 42%, transparent)`,
                backgroundColor: `color-mix(in srgb, ${frame.color} 5%, transparent)`,
              }}
            >
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <button
                  type="button"
                  onClick={() => onToggleFrameCollapsed(frame.id)}
                  className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                >
                  <span style={{ color: frame.color }}>
                    {frame.collapsed ? (
                      <ChevronRightIcon className="size-4 shrink-0" />
                    ) : (
                      <ChevronDownIcon className="size-4 shrink-0" />
                    )}
                  </span>
                  {frame.icon ? (
                    <span style={{ color: frame.color }}>
                      <GroupIcon icon={frame.icon} className="size-3.5 shrink-0" />
                    </span>
                  ) : (
                    <span
                      className="size-2 shrink-0 rounded-full"
                      style={{ backgroundColor: frame.color }}
                    />
                  )}
                  <span
                    className="truncate text-[13px] font-semibold"
                    style={{ color: frame.color }}
                  >
                    {frame.title}
                  </span>
                  <span className="shrink-0 rounded-full bg-background/70 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                    {frameNodes.length}
                  </span>
                  {workingInFrame > 0 ? (
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
                      <span className="size-1.5 rounded-full bg-emerald-400" />
                      {workingInFrame}
                    </span>
                  ) : null}
                  {pendingInFrame > 0 ? (
                    <span className="shrink-0 rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-400">
                      {pendingInFrame} !
                    </span>
                  ) : null}
                </button>

                <div className="flex shrink-0 items-center gap-1">
                  {!frame.collapsed &&
                  onToggleFoldQuietFrame &&
                  ((frame.foldedQuietCount ?? 0) > 0 || (frame.quietFoldableCount ?? 0) >= 2) ? (
                    <button
                      type="button"
                      onClick={() => onToggleFoldQuietFrame(frame.id)}
                      className={cn(
                        "inline-flex h-7 items-center rounded-full border px-2 text-[10px] font-semibold",
                        (frame.foldedQuietCount ?? 0) > 0
                          ? "border-primary/60 bg-primary/20 text-primary"
                          : "border-border/60 bg-background/80 text-muted-foreground active:bg-accent",
                      )}
                    >
                      {(frame.foldedQuietCount ?? 0) > 0
                        ? `+${frame.foldedQuietCount} quiet`
                        : `Fold ${frame.quietFoldableCount}`}
                    </button>
                  ) : null}
                  <button
                    type="button"
                    onClick={() => onLocateFrameOnMap(frame)}
                    className="inline-flex h-7 items-center gap-1 rounded-full border border-border/60 bg-background/80 px-2 text-[10.5px] font-medium text-muted-foreground active:bg-accent active:text-foreground"
                    title={`Zoom to ${frame.title} on Map`}
                  >
                    <MapPinIcon className="size-3" />
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => onLaunchFromFrame(frame)}
                    className="inline-flex size-7 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground active:bg-accent active:text-foreground"
                    aria-label={`New thread in ${frame.title}`}
                    title={`New thread in ${frame.title}`}
                  >
                    <PlusIcon className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenFrameActions(frame)}
                    className="inline-flex size-7 items-center justify-center rounded-full border border-border/60 bg-background/80 text-muted-foreground active:bg-accent active:text-foreground"
                    aria-label={`Actions for ${frame.title}`}
                    title="District actions"
                  >
                    <MoreHorizontalIcon className="size-3.5" />
                  </button>
                </div>
              </div>

              {!frame.collapsed ? (
                <div className="space-y-2 px-2.5 pb-2.5">
                  {frameNodes.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-border/60 px-3 py-4 text-center text-[11.5px] text-muted-foreground">
                      Empty group — tap + to start a thread here.
                    </div>
                  ) : (
                    frameNodes.map(renderThreadRow)
                  )}
                </div>
              ) : null}
            </section>
          );
        })}

        {unframedNodes.length > 0 ? (
          <div className="space-y-2">{unframedNodes.map(renderThreadRow)}</div>
        ) : null}

        {standaloneCount > 0 ? (
          <div className="rounded-xl border border-border/60 bg-popover/70 px-3 py-2 text-[11px] text-muted-foreground">
            {standaloneCount} standalone canvas{" "}
            {standaloneCount === 1 ? "item" : "items"} (notes / terminals / previews) — switch to{" "}
            <strong className="text-foreground">Map</strong> to interact with them directly.
          </div>
        ) : null}
      </div>
    </div>
  );
}
