import { TopStatusIcon, type SidebarProviderEntry } from "../components/sidebar/SidebarThreadRow";
import { ProviderInstanceIcon } from "../components/chat/ProviderInstanceIcon";
import { cn } from "../lib/utils";
import { SummitTooltip } from "./SummitTooltip";
import type { CustomThreadItem } from "./types";

export interface ThreadStateInfo {
  readonly text: string;
  readonly className: string;
  readonly icon?: Parameters<typeof TopStatusIcon>[0]["icon"];
  readonly spin?: boolean;
}

export function threadStateLabel(thread: CustomThreadItem): ThreadStateInfo | null {
  if (thread.hasPendingApproval) {
    return { text: "Needs you", className: "text-warning-foreground", icon: "approval" };
  }
  if (thread.isWaiting) {
    return { text: "Waiting", className: "text-muted-foreground", icon: "waiting" };
  }
  if (thread.status === "working") {
    return {
      text: "Working",
      className: "text-info-foreground",
      icon: "working",
      spin: true,
    };
  }
  if (thread.status === "settled") {
    return { text: "Settled", className: "text-muted-foreground", icon: "done" };
  }
  if (thread.status === "archived") {
    return { text: "Archived", className: "text-muted-foreground" };
  }
  return null;
}

export function ThreadStateBadge({ state }: { state: ThreadStateInfo }) {
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 font-medium", state.className)}>
      {state.icon ? (
        <TopStatusIcon
          icon={state.icon}
          className={cn("size-3 translate-y-0", state.spin && "motion-safe:animate-spin")}
        />
      ) : null}
      {state.text}
    </span>
  );
}

/** Leading mark of a row: who is running the thread, with its state on the corner. */
export function ThreadMark({
  thread,
  provider,
  showBadge = false,
  asNode,
}: {
  thread: CustomThreadItem;
  provider: SidebarProviderEntry | null;
  showBadge?: boolean;
  asNode: boolean;
}) {
  const live = thread.status === "working";
  const waiting = Boolean(thread.isWaiting);
  const stateClass = thread.hasPendingApproval
    ? "bg-amber-500"
    : waiting
      ? "bg-muted-foreground/75"
      : live
        ? "bg-info-foreground"
        : null;
  if (asNode || !provider) {
    return (
      <span className="flex size-4 shrink-0 items-center justify-center">
        <span
          className={cn(
            "size-2 rounded-full",
            stateClass ?? "bg-muted-foreground/45",
            live && !thread.hasPendingApproval && "motion-safe:animate-status-pulse",
          )}
        />
      </span>
    );
  }
  return (
    <SummitTooltip content={provider.displayName} side="right">
      <span className="relative inline-flex shrink-0 items-center">
        <ProviderInstanceIcon
          driverKind={provider.driverKind}
          displayName={provider.displayName}
          accentColor={provider.accentColor}
          acpRegistryAgentId={provider.acpRegistryAgentId}
          acpRegistryIconUrl={provider.acpRegistryIconUrl}
          showBadge={showBadge}
          size="compact"
          iconClassName="opacity-75"
        />
        {stateClass ? (
          <span
            className={cn(
              "absolute -bottom-0.5 -left-0.5 size-2 rounded-full ring-2 ring-sidebar",
              stateClass,
              live && !thread.hasPendingApproval && "motion-safe:animate-status-pulse",
            )}
          />
        ) : null}
      </span>
    </SummitTooltip>
  );
}
