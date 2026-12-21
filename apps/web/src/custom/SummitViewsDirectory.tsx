import { type KeyboardEvent, useEffect, useRef, useState } from "react";
import { useLocation, useRouter } from "@tanstack/react-router";
import {
  ArchiveIcon,
  ChartNoAxesColumnIcon,
  CheckIcon,
  CircleDotIcon,
  GitPullRequestIcon,
  LayersIcon,
  type LucideIcon,
  Maximize2Icon,
  MessageSquareIcon,
  SearchIcon,
  SquarePenIcon,
  UsersIcon,
  WorkflowIcon,
  XIcon,
} from "lucide-react";

import { cn } from "../lib/utils";
import {
  CUSTOM_VIEWS,
  type CustomViewSignal,
  toggleCustomView,
  useCustomViewSignals,
  ViewSignalBadge,
} from "./customViews";
import { SummitPopover } from "./SummitPopover";
import { useCustomThreadsData } from "./useCustomThreadsData";
import { useStartNewThread } from "./useStartNewThread";
import { useCustomWorkspaceStore } from "./workspaceStore";

interface DirectoryEntry {
  readonly id: string;
  readonly label: string;
  readonly description?: string;
  /** Extra words that should find this entry. */
  readonly keywords?: string;
  readonly shortcut?: string;
  readonly Icon?: LucideIcon;
  readonly iconClass?: string;
  readonly color?: string;
  readonly signal?: CustomViewSignal | undefined;
  readonly active?: boolean;
  readonly onSelect: () => void;
}

interface DirectorySection {
  readonly label: string;
  readonly entries: readonly DirectoryEntry[];
}

const PAGES = [
  { to: "/pull-requests", label: "Pull requests", Icon: GitPullRequestIcon, keywords: "PR review" },
  { to: "/issues", label: "Issues", Icon: CircleDotIcon, keywords: "bugs tickets linear" },
  { to: "/workflows", label: "Workflows", Icon: WorkflowIcon, keywords: "actions CI checks" },
  {
    to: "/usage",
    label: "Usage",
    Icon: ChartNoAxesColumnIcon,
    keywords: "quota limits tokens cost",
  },
  { to: "/settings/archived", label: "Archived threads", Icon: ArchiveIcon, keywords: "history" },
] as const;

const SETTINGS = [
  { to: "/settings/general", label: "General", keywords: "preferences" },
  { to: "/settings/appearance", label: "Appearance", keywords: "theme font color dark light" },
  { to: "/settings/chat", label: "Chat", keywords: "composer messages" },
  { to: "/settings/keybindings", label: "Keybindings", keywords: "keyboard shortcuts hotkeys" },
  { to: "/settings/providers", label: "Providers", keywords: "models agents accounts" },
  { to: "/settings/projects", label: "Projects", keywords: "repositories folders" },
  { to: "/settings/threads", label: "Threads", keywords: "settle snooze" },
  { to: "/settings/connections", label: "Environments", keywords: "machines servers remote" },
  { to: "/settings/source-control", label: "Source control", keywords: "git github" },
  { to: "/settings/worktrees", label: "Worktrees", keywords: "checkout branch" },
  { to: "/settings/scheduled-tasks", label: "Scheduled tasks", keywords: "cron automation" },
  { to: "/settings/diffs", label: "Diffs", keywords: "changes review" },
  { to: "/settings/browser", label: "Browser", keywords: "preview" },
  { to: "/settings/voice", label: "Voice", keywords: "dictation microphone" },
  { to: "/settings/about", label: "About", keywords: "version updates" },
] as const;

const ENTRY_SELECTOR = "[data-directory-entry]";
const VISIBLE_SPACES = 6;

/** Every place in the app, grouped and searchable: custom views, spaces, pages and settings. */
export function SummitViewsDirectory({
  anchor,
  onClose,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const pathname = useLocation({ select: (location) => location.pathname });
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const store = useCustomWorkspaceStore.getState;
  const startNewThread = useStartNewThread();
  const { allThreads } = useCustomThreadsData();
  const signals = useCustomViewSignals(allThreads);
  const [query, setQuery] = useState("");
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const inChat = activeSurface.kind === "chat";

  // A touch keyboard would cover half the directory, so only pointers start in the search box.
  useEffect(() => {
    if (window.matchMedia("(pointer: fine)").matches) inputRef.current?.focus();
  }, []);

  const goTo = (to: (typeof PAGES)[number]["to"] | (typeof SETTINGS)[number]["to"]) => () => {
    // These are routes, so an open custom view would keep covering them.
    store().closeSurface();
    void router.navigate({ to });
  };

  const sections: DirectorySection[] = [
    {
      label: "Workspace",
      entries: [
        ...CUSTOM_VIEWS.map((view) => ({
          id: view.kind,
          label: view.label,
          description: view.description,
          shortcut: view.shortcut,
          Icon: view.Icon,
          iconClass: view.iconClass,
          signal: signals[view.kind],
          active: activeSurface.kind === view.kind,
          onSelect: () => toggleCustomView(view.kind),
        })),
        {
          id: "zen",
          label: "Zen mode",
          description: "Only the conversation",
          keywords: "focus fullscreen",
          shortcut: "Alt+Z",
          Icon: Maximize2Icon,
          onSelect: () => store().setZenMode(true),
        },
      ],
    },
    {
      label: "Start",
      entries: [
        { id: "new", label: "New thread", Icon: SquarePenIcon, onSelect: () => startNewThread() },
        {
          id: "new-swarm",
          label: "Launch swarm",
          keywords: "new agents workers",
          Icon: WorkflowIcon,
          iconClass: "text-sky-500",
          onSelect: () => store().openSwarmLaunchModal(),
        },
        {
          id: "new-council",
          label: "Convene council",
          keywords: "new models debate",
          Icon: UsersIcon,
          iconClass: "text-violet-500",
          onSelect: () => store().openCouncilLaunchModal(),
        },
        {
          id: "group-context",
          label: "Attach group",
          keywords: "context threads",
          Icon: LayersIcon,
          onSelect: () =>
            store().openGroupContextPicker(
              activeSurface.kind === "space" ? activeSurface.groupId : null,
            ),
        },
      ],
    },
    {
      label: "Group spaces",
      entries: groups.slice(0, terms.length > 0 ? groups.length : VISIBLE_SPACES).map((group) => ({
        id: `space-${group.id}`,
        label: group.name,
        keywords: "group space scratchpad",
        color: group.color,
        active: activeSurface.kind === "space" && activeSurface.groupId === group.id,
        onSelect: () => store().openSpace(group.id),
      })),
    },
    {
      label: "Development",
      entries: PAGES.map((page) => ({
        id: page.to,
        label: page.label,
        keywords: page.keywords,
        Icon: page.Icon,
        active: inChat && pathname === page.to,
        onSelect: goTo(page.to),
      })),
    },
    {
      label: "Settings",
      entries: SETTINGS.map((page) => ({
        id: page.to,
        label: page.label,
        keywords: page.keywords,
        active: inChat && pathname === page.to,
        onSelect: goTo(page.to),
      })),
    },
  ];

  const shown = sections
    .map((section) => ({
      ...section,
      entries: section.entries.filter((entry) => {
        const text =
          `${section.label} ${entry.label} ${entry.description ?? ""} ${entry.keywords ?? ""}`.toLowerCase();
        return terms.every((term) => text.includes(term));
      }),
    }))
    .filter((section) => section.entries.length > 0);

  const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    const inSearch = event.target === inputRef.current;
    const step =
      event.key === "ArrowDown" || (event.key === "ArrowRight" && !inSearch)
        ? 1
        : event.key === "ArrowUp" || (event.key === "ArrowLeft" && !inSearch)
          ? -1
          : 0;
    const entries = [...(bodyRef.current?.querySelectorAll<HTMLElement>(ENTRY_SELECTOR) ?? [])];
    if (inSearch && event.key === "Enter" && !event.nativeEvent.isComposing) {
      event.preventDefault();
      entries[0]?.click();
      return;
    }
    if (step === 0 || entries.length === 0) return;
    event.preventDefault();
    const next = entries.indexOf(document.activeElement as HTMLElement) + step;
    if (next < 0) inputRef.current?.focus();
    else entries[Math.min(next, entries.length - 1)]?.focus();
  };

  return (
    <SummitPopover
      anchor={anchor}
      label="Views"
      role="dialog"
      width={620}
      onClose={onClose}
      className="flex flex-col overflow-hidden rounded-2xl"
    >
      <div onKeyDown={moveFocus} className="flex min-h-0 flex-1 flex-col">
        <div className="flex shrink-0 items-center gap-2 border-b border-border p-2.5">
          <label className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search views and pages"
              aria-label="Search views and pages"
              className="h-9 w-full rounded-lg border border-border bg-(--summit-field) pr-2 pl-9 text-sm outline-none placeholder:text-muted-foreground focus:border-(--summit-accent) focus:ring-3 focus:ring-(--summit-accent)/12 max-md:h-11 max-md:text-base"
            />
          </label>
          {inChat ? null : (
            <button
              type="button"
              aria-label="Back to chat"
              onClick={() => {
                onClose();
                store().closeSurface();
              }}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-(--summit-accent) transition-colors hover:bg-accent max-md:h-11"
            >
              <MessageSquareIcon className="size-4" />
              <span className="max-sm:hidden">Back to chat</span>
              <span className="sm:hidden">Chat</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Close views"
            onClick={onClose}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground max-md:size-11"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div
          ref={bodyRef}
          className="min-h-0 flex-1 divide-y divide-border overflow-y-auto overscroll-contain px-2.5"
        >
          {shown.length === 0 ? (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              Nothing matches “{query.trim()}”.
            </p>
          ) : null}
          {shown.map((section) => (
            <section
              key={section.label}
              aria-label={section.label}
              className="grid gap-x-3 py-2.5 sm:grid-cols-[6.25rem_minmax(0,1fr)]"
            >
              <h2 className="px-2 pt-1.5 pb-1 text-xs font-semibold">{section.label}</h2>
              <div
                className={cn(
                  "grid gap-0.5",
                  section.label === "Workspace"
                    ? "grid-cols-1 min-[360px]:grid-cols-2"
                    : "grid-cols-2 sm:grid-cols-3",
                )}
              >
                {section.entries.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    data-directory-entry=""
                    aria-current={entry.active ? "page" : undefined}
                    title={entry.shortcut ? `${entry.label} (${entry.shortcut})` : entry.label}
                    onClick={() => {
                      onClose();
                      entry.onSelect();
                    }}
                    className={cn(
                      "flex min-h-8 min-w-0 items-center gap-2.5 rounded-lg px-2 py-1 text-left text-[0.8125rem] font-medium transition-colors max-md:min-h-11",
                      entry.active
                        ? "bg-(--summit-soft) text-(--summit-accent)"
                        : "hover:bg-accent",
                    )}
                  >
                    {entry.color ? (
                      <span
                        className="size-2.5 shrink-0 rounded-[3px]"
                        style={{ backgroundColor: entry.color }}
                      />
                    ) : entry.Icon ? (
                      <entry.Icon
                        className={cn(
                          "size-4 shrink-0",
                          entry.active
                            ? "text-(--summit-accent)"
                            : (entry.iconClass ?? "text-muted-foreground"),
                        )}
                      />
                    ) : null}
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate">{entry.label}</span>
                        <ViewSignalBadge signal={entry.signal} />
                      </span>
                      {entry.description ? (
                        <span className="block truncate text-2xs font-normal text-muted-foreground max-sm:hidden">
                          {entry.description}
                        </span>
                      ) : null}
                    </span>
                    {entry.active ? <CheckIcon className="size-3.5 shrink-0" /> : null}
                  </button>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </SummitPopover>
  );
}
