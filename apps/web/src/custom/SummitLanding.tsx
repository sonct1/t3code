import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowRightIcon } from "lucide-react";

import { ThreadTable, UnderlineTabs, useOpenThread } from "./ThreadTable";
import type { CustomEnvironmentItem, CustomThreadItem } from "./types";
import { useStockElement } from "./useStockElement";
import { useCustomWorkspaceStore } from "./workspaceStore";

const COMPOSER_OVERLAY = '[data-chat-composer-overlay="true"]';
const VISIBLE_ROWS = 4;

type RecentsTab = "recent" | "waiting" | "pinned";

/** Recent work under the new-thread composer. Mounted only on a draft route. */
export function SummitLandingRecents({
  threads,
  environments,
}: {
  threads: readonly CustomThreadItem[];
  environments: readonly CustomEnvironmentItem[];
}) {
  const overlay = useStockElement(COMPOSER_OVERLAY);
  const openThread = useOpenThread();
  const openHome = useCustomWorkspaceStore((s) => s.openHome);
  const [tab, setTab] = useState<RecentsTab>("recent");

  const byTab = useMemo(() => {
    const recent = threads
      .filter((t) => t.status !== "archived" && t.status !== "settled")
      .sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return {
      recent,
      waiting: recent.filter((t) => t.hasPendingApproval),
      pinned: recent.filter((t) => t.pinned),
    };
  }, [threads]);

  if (!overlay || byTab.recent.length === 0) return null;

  // Tabs with nothing behind them would only be dead ends.
  const options = [
    { value: "recent" as const, label: "Recent" },
    ...(byTab.waiting.length > 0
      ? [{ value: "waiting" as const, label: "Needs you", count: byTab.waiting.length }]
      : []),
    ...(byTab.pinned.length > 0
      ? [{ value: "pinned" as const, label: "Pinned", count: byTab.pinned.length }]
      : []),
  ];
  const activeTab = options.some((option) => option.value === tab) ? tab : "recent";

  return createPortal(
    <div className="summit-recents summit-surface chat-composer-lane pointer-events-none hidden w-full pt-7 md:block [@media(max-height:700px)]:hidden">
      <div className="summit-reveal pointer-events-auto mx-auto max-w-(--chat-content-max-width) rounded-xl bg-background/75 px-1 backdrop-blur-md">
        <UnderlineTabs
          label="Threads to resume"
          value={activeTab}
          options={options}
          onChange={setTab}
        >
          <button
            type="button"
            onClick={openHome}
            className="flex shrink-0 items-center gap-1 px-2 text-xs font-medium text-muted-foreground transition-colors hover:text-(--summit-accent)"
          >
            All threads
            <ArrowRightIcon className="size-3.5" />
          </button>
        </UnderlineTabs>
        <ThreadTable
          threads={byTab[activeTab].slice(0, VISIBLE_ROWS)}
          showMachine={environments.length > 1}
          onOpen={openThread}
        />
      </div>
    </div>,
    overlay,
  );
}
