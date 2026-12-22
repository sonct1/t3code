import { type ReactNode, useState } from "react";
import {
  ChevronRightIcon,
  LayersIcon,
  MessagesSquareIcon,
  PlusIcon,
  SettingsIcon,
  SwatchBookIcon,
} from "lucide-react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { SharedTooltipTrigger } from "../components/ui/shared-tooltip";
import type { SidebarRepository } from "./SidebarPanels";
import { cn } from "../lib/utils";
import { SummitTooltip } from "./SummitTooltip";
import {
  CUSTOM_VIEWS,
  type CustomViewDefinition,
  type CustomViewKind,
  type CustomViewSignal,
  PRIMARY_VIEW_KINDS,
  toggleCustomView,
  ViewSignalBadge,
} from "./customViews";
import { useCustomWorkspaceStore } from "./workspaceStore";

type Signals = Partial<Record<CustomViewKind, CustomViewSignal>>;

interface SidebarViewsProps {
  readonly signals: Signals;
  /** Runs after a view opens, so the phone sheet can close. */
  readonly onNavigate: () => void;
}

function useActiveKind() {
  return useCustomWorkspaceStore((s) => s.activeSurface.kind);
}

/** Ridge: named rows. The less-used views wait behind "More views" unless one is open or live. */
export function SidebarViewList({ signals, onNavigate }: SidebarViewsProps) {
  const activeKind = useActiveKind();
  const expanded = useCustomWorkspaceStore((s) => s.moreViewsOpen);
  const setExpanded = useCustomWorkspaceStore((s) => s.setMoreViewsOpen);
  const isShown = (view: CustomViewDefinition) =>
    expanded ||
    PRIMARY_VIEW_KINDS.has(view.kind) ||
    view.kind === activeKind ||
    signals[view.kind] !== undefined;
  const hiddenCount = CUSTOM_VIEWS.filter((view) => !isShown(view)).length;

  return (
    <nav aria-label="Custom views" className="space-y-px">
      {CUSTOM_VIEWS.filter(isShown).map((view) => {
        const active = view.kind === activeKind;
        return (
          <SummitTooltip key={view.kind} content={`${view.description} (${view.shortcut})`} side="right">
            <button
              type="button"
              aria-current={active ? "page" : undefined}
              onClick={() => {
                toggleCustomView(view.kind);
                onNavigate();
              }}
              className={cn(
                "group/view flex h-7.5 w-full items-center gap-2.5 rounded-lg px-2 text-left text-[0.8125rem] font-medium transition-colors",
                active
                  ? "bg-(--summit-soft) text-(--summit-accent)"
                  : "text-foreground/85 hover:bg-sidebar-row-hover hover:text-foreground",
              )}
            >
              <view.Icon
                className={cn("size-4 shrink-0", active ? "text-(--summit-accent)" : view.iconClass)}
              />
              <span className="min-w-0 flex-1 truncate">{view.label}</span>
              {signals[view.kind] ? (
                <ViewSignalBadge signal={signals[view.kind]} />
              ) : (
                <kbd className="font-sans text-3xs text-muted-foreground opacity-0 transition-opacity group-hover/view:opacity-100">
                  {view.shortcut}
                </kbd>
              )}
            </button>
          </SummitTooltip>
        );
      })}
      {expanded || hiddenCount > 0 ? (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className="flex h-7 w-full items-center gap-2.5 rounded-lg px-2 text-left text-xs text-muted-foreground transition-colors hover:bg-sidebar-row-hover hover:text-foreground"
        >
          <ChevronRightIcon
            className={cn("size-4 shrink-0 p-px transition-transform", expanded && "rotate-90")}
          />
          {expanded ? "Fewer views" : `${hiddenCount} more views`}
        </button>
      ) : null}
    </nav>
  );
}

/** Drift, Horizon, compact rows and phones: all eight views in one row. */
export function SidebarViewStrip({ signals, onNavigate }: SidebarViewsProps) {
  const activeKind = useActiveKind();
  return (
    <nav aria-label="Custom views" className="grid grid-cols-8 gap-0.5">
      {CUSTOM_VIEWS.map((view) => {
        const active = view.kind === activeKind;
        return (
          <SummitTooltip key={view.kind} content={`${view.label} (${view.shortcut})`} side="bottom">
            <button
              type="button"
              aria-label={view.label}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                toggleCustomView(view.kind);
                onNavigate();
              }}
              className={cn(
                "relative flex h-8 items-center justify-center rounded-lg transition-colors max-sm:h-10",
                active ? "bg-(--summit-soft)" : "hover:bg-sidebar-row-hover",
              )}
            >
              <view.Icon
                className={cn(
                  "size-4 max-sm:size-4.5",
                  active ? "text-(--summit-accent)" : view.iconClass,
                )}
              />
              <StripSignal signal={signals[view.kind]} />
            </button>
          </SummitTooltip>
        );
      })}
    </nav>
  );
}

function StripSignal({ signal }: { signal: CustomViewSignal | undefined }) {
  if (!signal) return null;
  return (
    <span
      title={signal.title}
      className={cn(
        "absolute top-1 right-1 size-2 rounded-full border-2 border-sidebar box-content",
        signal.tone === "wait" ? "bg-amber-500" : "bg-(--summit-live)",
      )}
    />
  );
}

type RailTone = "accent" | "quiet";

const RAIL_BUTTON: Record<RailTone, { base: string; active: string; filled: string; dot: string }> =
  {
    accent: {
      base: "text-white/85 outline-white/80! hover:bg-white/14 hover:text-white",
      active: "bg-white/22 text-white",
      filled: "bg-white/16 text-white hover:bg-white/26",
      dot: "ring-(--summit-rail-top)",
    },
    quiet: {
      base: "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
      active: "bg-(--summit-soft) text-(--summit-accent) hover:bg-(--summit-soft)",
      filled:
        "bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground",
      dot: "ring-sidebar",
    },
  };

function RailButton({
  label,
  tone,
  active = false,
  filled = false,
  pressed,
  signal,
  children,
  onClick,
}: {
  label: string;
  tone: RailTone;
  active?: boolean;
  filled?: boolean;
  /** Set for buttons that open something, rather than go somewhere. */
  pressed?: boolean;
  signal?: CustomViewSignal | undefined;
  children: ReactNode;
  onClick: (anchor: HTMLButtonElement) => void;
}) {
  const style = RAIL_BUTTON[tone];
  return (
    <SharedTooltipTrigger
      label={label}
      side="right"
      render={
        <button
          type="button"
          aria-label={label}
          aria-current={active && pressed === undefined ? "page" : undefined}
          aria-expanded={pressed}
          onClick={(event) => onClick(event.currentTarget)}
          className={cn(
            "relative flex size-9 shrink-0 items-center justify-center rounded-[10px] outline-offset-[-2px]! transition-colors max-md:size-11 [&>svg]:size-4.5",
            style.base,
            active && style.active,
            filled && style.filled,
          )}
        />
      }
    >
      {children}
      {signal ? (
        <span
          className={cn(
            "absolute top-1.5 right-1.5 size-2 rounded-full ring-2",
            style.dot,
            signal.tone === "wait"
              ? tone === "accent"
                ? "bg-amber-400"
                : "bg-amber-500"
              : tone === "accent"
                ? "bg-white"
                : "bg-(--summit-live)",
          )}
        />
      ) : null}
    </SharedTooltipTrigger>
  );
}

/** The most repositories the Vista rail lists before the rest are left to the Threads panel. */
const RAIL_REPOSITORIES = 5;

/**
 * Traverse and Vista: the views on an icon rail. Traverse's is coloured and sits beside the thread
 * list. Vista's is the whole sidebar, so it also opens the list and jumps between repositories.
 */
export function SidebarViewRail({
  tone,
  signals,
  onNavigate,
  onNewThread,
  onAttachContext,
  onOpenSettings,
  threadsOpen = false,
  onToggleThreads,
  onOpenLayout,
  repositories = [],
  focusedRepositoryId = null,
  onOpenRepository,
}: SidebarViewsProps & {
  readonly tone: RailTone;
  readonly onNewThread: () => void;
  readonly onAttachContext: () => void;
  readonly onOpenSettings: () => void;
  readonly threadsOpen?: boolean;
  readonly onToggleThreads?: () => void;
  readonly onOpenLayout?: (anchor: HTMLElement) => void;
  readonly repositories?: readonly SidebarRepository[];
  readonly focusedRepositoryId?: string | null;
  readonly onOpenRepository?: (id: string) => void;
}) {
  const activeKind = useActiveKind();
  const divider = (
    <span
      className={cn("my-1 h-px w-5 shrink-0", tone === "accent" ? "bg-white/25" : "bg-border")}
    />
  );
  return (
    <div
      className={cn(
        "flex w-12 shrink-0 flex-col items-center gap-1 overflow-y-auto pt-[calc(var(--workspace-topbar-height)+0.25rem)] pb-2 [scrollbar-width:none] max-md:w-14 max-md:pt-1.5 [&::-webkit-scrollbar]:hidden",
        tone === "accent" ? "summit-rail" : "bg-sidebar",
      )}
    >
      <RailButton tone={tone} label="New thread" filled onClick={onNewThread}>
        <PlusIcon strokeWidth={1.8} />
      </RailButton>
      {onToggleThreads ? (
        <RailButton
          tone={tone}
          label="Threads, groups and filters"
          active={threadsOpen}
          pressed={threadsOpen}
          onClick={onToggleThreads}
        >
          <MessagesSquareIcon strokeWidth={1.8} />
        </RailButton>
      ) : null}
      {divider}
      {CUSTOM_VIEWS.map((view) => (
        <RailButton
          key={view.kind}
          tone={tone}
          label={`${view.label} (${view.shortcut})`}
          active={view.kind === activeKind}
          signal={signals[view.kind]}
          onClick={() => {
            toggleCustomView(view.kind);
            onNavigate();
          }}
        >
          <view.Icon strokeWidth={1.8} />
        </RailButton>
      ))}
      {onOpenRepository && repositories.length > 0 ? (
        <>
          {divider}
          {repositories.slice(0, RAIL_REPOSITORIES).map((repository) => (
            <RailButton
              key={`${repository.project.environmentId}:${repository.id}`}
              tone={tone}
              label={`${repository.project.title}: ${repository.threadCount} threads`}
              active={repository.id === focusedRepositoryId}
              pressed={threadsOpen && repository.id === focusedRepositoryId}
              onClick={() => onOpenRepository(repository.id)}
            >
              <ProjectFavicon project={repository.project} className="size-5" />
            </RailButton>
          ))}
        </>
      ) : null}
      <span className="min-h-2 flex-1" />
      <RailButton tone={tone} label="Attach group context (Alt+G)" onClick={onAttachContext}>
        <LayersIcon strokeWidth={1.8} />
      </RailButton>
      {onOpenLayout ? (
        <RailButton tone={tone} label="Layout and appearance" onClick={onOpenLayout}>
          <SwatchBookIcon strokeWidth={1.8} />
        </RailButton>
      ) : null}
      <RailButton tone={tone} label="Settings" onClick={onOpenSettings}>
        <SettingsIcon strokeWidth={1.8} />
      </RailButton>
    </div>
  );
}

/** An icon button for the sidebar's own toolbars. */
export function SidebarIconButton({
  label,
  active = false,
  className,
  children,
  onClick,
}: {
  label: string;
  active?: boolean;
  className?: string;
  children: ReactNode;
  onClick: (anchor: HTMLButtonElement) => void;
}) {
  return (
    <SummitTooltip content={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        aria-pressed={active || undefined}
        onClick={(event) => onClick(event.currentTarget)}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors max-sm:size-9 [&_svg]:size-3.75",
          active
            ? "bg-(--summit-soft) text-(--summit-accent)"
            : "text-muted-foreground hover:bg-sidebar-row-hover hover:text-foreground",
          className,
        )}
      >
        {children}
      </button>
    </SummitTooltip>
  );
}

/** Tracks which control opened a popover, so the popover can anchor to it and toggle closed. */
export function useAnchor() {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  return {
    anchor,
    toggle: (element: HTMLElement) => setAnchor((current) => (current ? null : element)),
    close: () => setAnchor(null),
  };
}
