import { type ReactNode, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "@tanstack/react-router";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/shell";
import { usageLimitDisplayPercent } from "@t3tools/shared/usageLimits";
import { ChevronsUpDownIcon, FolderGit2Icon, FolderIcon, GaugeIcon } from "lucide-react";

import { Popover, PopoverTrigger } from "../components/ui/popover";
import { ProjectFavicon } from "../components/ProjectFavicon";
import { cn } from "../lib/utils";
import { useAnchor } from "./SidebarViews";
import { summaryWindows } from "./quotaSummary";
import { quotaColors, SubscriptionQuotaPopup, useSubscriptionQuotas } from "./SubscriptionQuotas";
import { SUMMIT_FLYOUT_ATTRIBUTE, SummitMenu } from "./SummitPopover";
import { useCustomWorkspaceStore } from "./workspaceStore";

export interface SidebarRepository {
  readonly id: string;
  readonly project: EnvironmentProject;
  readonly branch: string | null;
  readonly threadCount: number;
  /** Null when only one machine is linked, where the name repeats on every row. */
  readonly machine: string | null;
}

/**
 * The thread list's column. It normally fills the sidebar. Vista's sidebar is only a rail, so there
 * the same column opens over the page instead.
 */
export function ListColumn({
  flyout,
  open,
  onClose,
  children,
}: {
  flyout: boolean;
  open: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const showing = flyout && open;
  useEffect(() => {
    if (!showing) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
    };
    // On document, so an open menu or filter field inside the panel gets the key first.
    document.addEventListener("keydown", onKeyDown, true);
    return () => document.removeEventListener("keydown", onKeyDown, true);
  }, [showing, onClose]);

  if (!flyout) return <div className="flex min-h-0 min-w-0 flex-1 flex-col">{children}</div>;
  if (!open) return null;
  return createPortal(
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 left-12 z-40" />
      <aside
        aria-label="Threads"
        {...{ [SUMMIT_FLYOUT_ATTRIBUTE]: "" }}
        className="summit-shell summit-reveal fixed inset-y-2 left-14 z-50 flex w-80 flex-col overflow-hidden rounded-2xl border border-border bg-sidebar text-sidebar-foreground shadow-[0_18px_48px_rgb(12_24_58/20%)] select-none"
      >
        {children}
      </aside>
    </>,
    document.body,
  );
}

/** Horizon: the repository the sidebar is scoped to, and the way to switch it. */
export function RepositoryHeader({
  repositories,
  focusedId,
  onFocus,
}: {
  repositories: readonly SidebarRepository[];
  focusedId: string | null;
  onFocus: (id: string | null) => void;
}) {
  const menu = useAnchor();
  const focused = repositories.find((repository) => repository.id === focusedId) ?? null;
  const detail = focused
    ? [focused.branch, focused.machine, `${focused.threadCount} threads`]
        .filter(Boolean)
        .join(" · ")
    : `${repositories.length} ${repositories.length === 1 ? "repository" : "repositories"}`;

  return (
    <>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={menu.anchor !== null}
        title="Choose which repository the sidebar shows"
        onClick={(event) => menu.toggle(event.currentTarget)}
        className="flex w-full items-center gap-2.5 rounded-xl border border-border bg-(--summit-field) p-2 text-left shadow-xs transition-colors hover:border-(--summit-accent)/50"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-(--summit-soft) text-(--summit-accent)">
          {focused ? (
            <ProjectFavicon project={focused.project} className="size-5" />
          ) : (
            <FolderGit2Icon className="size-4.5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[0.8125rem] leading-4.5 font-semibold">
            {focused?.project.title ?? "All repositories"}
          </span>
          <span className="summit-num block truncate text-2xs leading-4 text-muted-foreground">
            {detail}
          </span>
        </span>
        <ChevronsUpDownIcon className="size-4 shrink-0 text-muted-foreground" />
      </button>
      {menu.anchor ? (
        <SummitMenu
          anchor={menu.anchor}
          label="Repository"
          onClose={menu.close}
          items={[
            { label: "All repositories", Icon: FolderGit2Icon, onSelect: () => onFocus(null) },
            ...repositories.map((repository, index) => ({
              key: `${repository.project.environmentId}:${repository.id}`,
              label: repository.project.title,
              Icon: FolderIcon,
              iconClass: repository.id === focusedId ? "text-(--summit-accent)" : undefined,
              hint: repository.machine ?? String(repository.threadCount),
              separated: index === 0,
              onSelect: () => onFocus(repository.id),
            })),
          ]}
        />
      ) : null}
    </>
  );
}

/** Follow the current composer. Never attribute another account's limits to it. */
export function SidebarQuotaMeter({ onNavigate }: { onNavigate: () => void }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const quotas = useSubscriptionQuotas({ autoRefreshWhenStale: open });
  const { providers, showUsed, hasSelection } = quotas;
  const provider = hasSelection ? providers.find((p) => p.active) : providers[0];
  const account = provider?.accounts[0];
  const windows = summaryWindows(account?.windows ?? []);

  return (
    <Popover
      open={open}
      onOpenChange={(next, details) => {
        // A click still navigates to Usage, including on touchscreens.
        if (details.reason === "trigger-press") details.cancel();
        else setOpen(next);
      }}
    >
      <PopoverTrigger
        openOnHover
        delay={0}
        closeDelay={120}
        aria-description="Open Usage"
        onClick={() => {
          setOpen(false);
          useCustomWorkspaceStore.getState().closeSurface();
          onNavigate();
          void router.navigate({ to: "/usage" });
        }}
        className="group/quota mx-2.5 mt-2 block rounded-lg px-1.5 py-1 text-left transition-colors hover:bg-sidebar-row-hover max-sm:py-2"
      >
        <span className="flex items-center gap-2 text-2xs">
          <GaugeIcon className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="min-w-0 flex-1 truncate font-medium">
            {provider?.label ?? "Subscription quota"}
            {account && account.label !== provider?.label && (
              <span className="text-muted-foreground"> · {account.label}</span>
            )}
          </span>
          <span className="text-muted-foreground">
            {windows.length ? (showUsed ? "Used" : "Left") : "None reported"}
          </span>
        </span>
        <span className="mt-1 flex gap-1">
          {windows.map((w) => {
            const colors = quotaColors(w.remaining, w.severity);
            const percent = usageLimitDisplayPercent(w.remaining, showUsed);
            return (
              <span key={w.id} className="relative isolate flex min-w-0 flex-1 items-center justify-between gap-1 overflow-hidden rounded-md bg-foreground/5 px-2 py-1 text-2xs">
                <span aria-hidden className={cn("absolute inset-y-0 start-0 -z-10", colors.fill)} style={{ width: `${percent}%` }} />
                <span className="truncate text-foreground/80">{w.label}</span>
                <span className={cn("summit-num font-medium", colors.value)}>{percent}%</span>
              </span>
            );
          })}
        </span>
      </PopoverTrigger>
      <SubscriptionQuotaPopup quotas={quotas} />
    </Popover>
  );
}
