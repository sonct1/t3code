import { useMemo } from "react";
import {
  HomeIcon,
  type LucideIcon,
  NetworkIcon,
  Rows3Icon,
  ShieldAlertIcon,
  SparklesIcon,
  UsersIcon,
  WorkflowIcon,
  ZapIcon,
} from "lucide-react";

import { cn } from "../lib/utils";
import type { CustomSurface, CustomThreadItem } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

export type CustomViewKind = Exclude<CustomSurface["kind"], "chat" | "space">;

export interface CustomViewDefinition {
  readonly kind: CustomViewKind;
  readonly label: string;
  /** Used where the full name does not fit: the bottom bar and the icon rail. */
  readonly shortLabel: string;
  readonly description: string;
  readonly shortcut: string;
  readonly Icon: LucideIcon;
  /** Identity hue for the icon. Selected states always use the Summit accent. */
  readonly iconClass: string;
}

/** Every custom surface, once, in the order each menu, rail and nav list shows them. */
export const CUSTOM_VIEWS: readonly CustomViewDefinition[] = [
  {
    kind: "home",
    label: "Home",
    shortLabel: "Home",
    description: "Start work, clear approvals, review",
    shortcut: "Alt+H",
    Icon: HomeIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "feed",
    label: "Agent Feed",
    shortLabel: "Feed",
    description: "One thread at a time, as cards",
    shortcut: "Alt+F",
    Icon: Rows3Icon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "canvas",
    label: "Fleet Canvas",
    shortLabel: "Canvas",
    description: "Every machine and group on a map",
    shortcut: "Alt+C",
    Icon: NetworkIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "swarm",
    label: "Agent Swarm",
    shortLabel: "Swarm",
    description: "One orchestrator, many workers",
    shortcut: "Alt+S",
    Icon: WorkflowIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "council",
    label: "Advisory Council",
    shortLabel: "Council",
    description: "Several models debate one question",
    shortcut: "Alt+K",
    Icon: UsersIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "amp",
    label: "Amp Threads",
    shortLabel: "Amp",
    description: "Threads and orbs from Amp",
    shortcut: "Alt+A",
    Icon: ZapIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "capy",
    label: "Capy",
    shortLabel: "Capy",
    description: "Captains, docks, issues and reviews",
    shortcut: "Alt+Y",
    Icon: SparklesIcon,
    iconClass: "text-muted-foreground",
  },
  {
    kind: "hoplite",
    label: "Hoplite",
    shortLabel: "Hoplite",
    description: "Cloud threads, PR fixes and terminal",
    shortcut: "Alt+O",
    Icon: ShieldAlertIcon,
    iconClass: "text-muted-foreground",
  },
];

/** Views that stay visible in the sidebar before "More views" is opened. */
export const PRIMARY_VIEW_KINDS: ReadonlySet<CustomViewKind> = new Set(["home", "feed", "canvas"]);

export interface CustomViewSignal {
  readonly tone: "wait" | "live";
  /** Null draws a dot, for states that have no meaningful count. */
  readonly count: number | null;
  readonly title: string;
}

/** Opens a view, or returns to the chat when it is already open. */
export function toggleCustomView(kind: CustomViewKind): void {
  const store = useCustomWorkspaceStore.getState();
  if (store.activeSurface.kind === kind) {
    store.closeSurface();
    return;
  }
  const open: Record<CustomViewKind, () => void> = {
    home: store.openHome,
    feed: store.openFeed,
    canvas: store.openCanvas,
    swarm: () => store.openSwarm(),
    council: () => store.openCouncil(),
    amp: () => store.openAmp(),
    capy: () => store.openCapy(),
    hoplite: () => store.openHoplite(),
  };
  open[kind]();
}

/** What each view wants the user to know while it is closed. */
export function useCustomViewSignals(
  threads: readonly CustomThreadItem[],
): Partial<Record<CustomViewKind, CustomViewSignal>> {
  const swarms = useCustomWorkspaceStore((s) => s.swarms);
  const councils = useCustomWorkspaceStore((s) => s.councils);
  return useMemo(() => {
    const signals: Partial<Record<CustomViewKind, CustomViewSignal>> = {};

    const waiting = threads.filter((t) => t.status !== "archived" && t.hasPendingApproval).length;
    if (waiting > 0) {
      signals.home = { tone: "wait", count: waiting, title: `${waiting} waiting on you` };
    }

    const orchestrators = new Set(
      swarms.filter((s) => !s.archived).map((s) => s.orchestratorThreadKey),
    );
    const isWorker = (t: CustomThreadItem) =>
      t.nativeParentKey !== null && orchestrators.has(t.nativeParentKey);
    const workers = threads.filter((t) => t.status === "working" && isWorker(t)).length;
    if (threads.some((t) => t.hasPendingApproval && (orchestrators.has(t.key) || isWorker(t)))) {
      signals.swarm = { tone: "wait", count: null, title: "Swarm waiting for approval" };
    } else if (workers > 0) {
      signals.swarm = { tone: "live", count: workers, title: `${workers} swarm workers running` };
    }

    const deliberating = councils.some((council) => {
      if (council.archived || !council.activeCycleId) return false;
      const phase = council.cycles.find((cycle) => cycle.id === council.activeCycleId)?.phase;
      return (
        phase === "opening" ||
        phase === "critique_1" ||
        phase === "critique_2" ||
        phase === "chairman"
      );
    });
    if (deliberating) {
      signals.council = { tone: "live", count: null, title: "Council deliberating" };
    }
    return signals;
  }, [threads, swarms, councils]);
}

export function ViewSignalBadge({
  signal,
  className,
}: {
  signal: CustomViewSignal | undefined;
  className?: string;
}) {
  if (!signal) return null;
  if (signal.count === null) {
    return (
      <span
        title={signal.title}
        className={cn(
          "size-1.5 shrink-0 rounded-full",
          signal.tone === "wait" ? "bg-amber-500" : "bg-(--summit-live)",
          className,
        )}
      />
    );
  }
  return (
    <span
      title={signal.title}
      className={cn(
        "summit-num min-w-4.5 shrink-0 rounded-md px-1 text-center text-3xs font-semibold leading-4",
        signal.tone === "wait"
          ? "bg-amber-500/18 text-(--summit-wait)"
          : "bg-(--summit-soft) text-(--summit-accent)",
        className,
      )}
    >
      {signal.count}
    </span>
  );
}
