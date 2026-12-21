import { type ReactNode, useCallback } from "react";
import { useAtomValue } from "@effect/atom-react";
import { useRouter } from "@tanstack/react-router";

import { sidebarProviderEntriesAtom } from "../components/Sidebar";
import { cn } from "../lib/utils";
import { ThreadMark, threadStateLabel } from "./ThreadMark";
import type { CustomThreadItem } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function formatAge(ms: number): string {
  const minutes = Math.floor(Math.max(0, Date.now() - ms) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return hours < 24 ? `${hours}h` : `${Math.floor(hours / 24)}d`;
}

/** Leaves any custom view and shows the thread in the chat. */
export function useOpenThread() {
  const router = useRouter();
  return useCallback(
    (thread: CustomThreadItem) => {
      const store = useCustomWorkspaceStore.getState();
      store.closeSurface();
      if (thread.isDemo) {
        store.setSelectedDemoThreadKey(thread.key);
        return;
      }
      void router.navigate({
        to: "/$environmentId/$threadId",
        params: { environmentId: thread.environmentId, threadId: thread.id },
      });
    },
    [router],
  );
}

/** A hairline list of threads: who, what, where, state, age. Columns drop as space runs out. */
export function ThreadTable({
  threads,
  showMachine,
  onOpen,
  renderActions,
}: {
  threads: readonly CustomThreadItem[];
  /** Off when only one machine is linked, where the name repeats on every row. */
  showMachine: boolean;
  onOpen: (thread: CustomThreadItem) => void;
  renderActions?: (thread: CustomThreadItem) => ReactNode;
}) {
  const providersByEnvironment = useAtomValue(sidebarProviderEntriesAtom);
  return (
    <ul className="@container/table">
      {threads.map((thread) => {
        const state = threadStateLabel(thread);
        const provider =
          (thread.providerInstanceId
            ? providersByEnvironment
                .get(thread.environmentId)
                ?.get(thread.providerInstanceId as never)
            : null) ?? null;
        return (
          <li
            key={thread.key}
            className="group/table relative flex items-center gap-2 border-b border-border/80 transition-colors last:border-b-0 hover:bg-(--summit-soft-hover)"
          >
            <button
              type="button"
              onClick={() => onOpen(thread)}
              className="flex min-w-0 flex-1 items-center gap-3 px-2 py-2.75 text-left max-sm:py-3.25"
            >
              <ThreadMark thread={thread} provider={provider} asNode={false} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{thread.title}</span>
                <span className="block truncate text-2xs text-muted-foreground @xl/table:hidden">
                  {[thread.projectName, showMachine ? thread.environmentLabel : null]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
              </span>
              <span className="hidden w-[30%] shrink-0 truncate text-xs text-muted-foreground @xl/table:block">
                {thread.projectName}
                {showMachine ? ` · ${thread.environmentLabel}` : ""}
              </span>
              <span
                className={cn(
                  "shrink-0 text-xs font-medium @xl/table:w-18",
                  state?.className ?? "text-muted-foreground max-[640px]:hidden",
                )}
              >
                {state?.text ?? "Ready"}
              </span>
              <time
                className={cn(
                  "w-8 shrink-0 text-right text-xs text-muted-foreground",
                  renderActions && "transition-opacity",
                )}
              >
                {formatAge(thread.updatedAtMs)}
              </time>
            </button>
            {renderActions ? (
              <span className="flex shrink-0 items-center gap-0.5 pr-1">
                {renderActions(thread)}
              </span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

export function UnderlineTabs<Value extends string>({
  label,
  value,
  options,
  onChange,
  children,
}: {
  label: string;
  value: Value;
  options: ReadonlyArray<{ value: Value; label: string; count?: number }>;
  onChange: (value: Value) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex items-stretch gap-3 border-b border-border">
      <div
        role="group"
        aria-label={label}
        className="flex min-w-0 flex-1 gap-1 overflow-x-auto [scrollbar-width:none] sm:gap-3 [&::-webkit-scrollbar]:hidden"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={option.value === value}
            onClick={() => onChange(option.value)}
            className={cn(
              "flex shrink-0 items-center gap-1.5 border-b-2 px-2 py-2.5 text-[0.8125rem] whitespace-nowrap transition-colors focus-visible:outline-offset-[-2px]!",
              option.value === value
                ? "border-(--summit-accent) font-semibold text-(--summit-accent)"
                : "border-transparent font-medium text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
            {option.count !== undefined ? (
              <span className="summit-num text-2xs font-normal">{option.count}</span>
            ) : null}
          </button>
        ))}
      </div>
      {children}
    </div>
  );
}
