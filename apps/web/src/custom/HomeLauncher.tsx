import { useId, useMemo, useRef, useState } from "react";
import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import {
  ArrowUpIcon,
  BookOpenIcon,
  BugIcon,
  ChevronDownIcon,
  FileDiffIcon,
  FlaskConicalIcon,
  FolderIcon,
  HammerIcon,
  LayersIcon,
  type LucideIcon,
} from "lucide-react";

import { ProjectFavicon } from "../components/ProjectFavicon";
import { openCommandPalette } from "../commandPaletteBus";
import { useHandleNewThread } from "../hooks/useHandleNewThread";
import { cn } from "../lib/utils";
import { useProjects } from "../state/entities";
import { buildHierarchicalGroupOptions } from "./filterUtils";
import type { CustomEnvironmentItem } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

function projectKey(project: { environmentId: string; id: string }): string {
  return `${project.environmentId}:${project.id}`;
}

function PickerChip({
  Icon,
  label,
  value,
  onChange,
  options,
  text,
}: {
  Icon: typeof FolderIcon;
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: ReadonlyArray<{ value: string; label: string }>;
  text: string;
}) {
  // The native select keeps the platform picker on phones. It lies invisibly over the chip.
  return (
    <span className="relative inline-flex h-8 min-w-0 items-center gap-2 rounded-lg px-2 text-[0.8125rem] font-medium transition-colors focus-within:ring-2 focus-within:ring-(--summit-accent)/60 hover:bg-accent max-sm:h-10">
      <Icon className="size-4 shrink-0 text-muted-foreground" />
      <span className="truncate">{text}</span>
      <ChevronDownIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="absolute inset-0 cursor-pointer bg-popover text-popover-foreground opacity-0"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}

const TASK_SHORTCUTS: ReadonlyArray<{ label: string; prompt: string; Icon: LucideIcon }> = [
  { label: "Fix a bug", prompt: "Fix this bug: ", Icon: BugIcon },
  { label: "Build a feature", prompt: "Build this feature: ", Icon: HammerIcon },
  { label: "Write tests", prompt: "Write tests for ", Icon: FlaskConicalIcon },
  { label: "Review changes", prompt: "Review the uncommitted changes and ", Icon: FileDiffIcon },
  { label: "Explain the code", prompt: "Explain how this works: ", Icon: BookOpenIcon },
];

const PROJECT_CARDS = 4;

/**
 * Starts a thread from Home. The text goes to the stock new-thread composer rather than straight
 * to an agent, so the model, checkout, permissions and attachments are still the user's to set.
 */
export function HomeLauncher({
  environments,
  projectCards,
  taskShortcuts,
}: {
  environments: readonly CustomEnvironmentItem[];
  /** Shows the projects as cards above the composer. */
  projectCards: boolean;
  /** Offers common first lines under the composer. */
  taskShortcuts: boolean;
}) {
  const inputId = useId();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const projects = useProjects();
  const { defaultProjectRef, handleNewThread } = useHandleNewThread();
  const groups = useCustomWorkspaceStore((s) => s.groups);
  const [text, setText] = useState("");
  const [pickedProject, setPickedProject] = useState<string | null>(null);
  const [groupId, setGroupId] = useState("");
  const [withContext, setWithContext] = useState(true);

  const projectOptions = useMemo(() => {
    const machines = new Map(environments.map((env) => [env.id, env.label]));
    return projects
      .filter((project) => project.archivedAt == null)
      .map((project) => {
        const machine = machines.get(String(project.environmentId));
        return {
          project,
          value: projectKey(project),
          title: project.title,
          label:
            environments.length > 1 && machine ? `${project.title} (${machine})` : project.title,
        };
      });
  }, [projects, environments]);

  const selected =
    projectOptions.find((option) => option.value === pickedProject) ??
    projectOptions.find(
      (option) =>
        defaultProjectRef &&
        option.project.environmentId === defaultProjectRef.environmentId &&
        option.project.id === defaultProjectRef.projectId,
    ) ??
    projectOptions[0] ??
    null;
  const group = groups.find((candidate) => candidate.id === groupId) ?? null;

  const launch = async () => {
    if (!selected) {
      openCommandPalette({ open: "add-project" });
      return;
    }
    const prompt = text.trim();
    const store = useCustomWorkspaceStore.getState();
    store.setPendingNewGroup(group?.id ?? null, group !== null && withContext);
    store.closeSurface();
    // A project's unsent draft that already has text is left alone: this opens a fresh one.
    await handleNewThread(
      scopeProjectRef(selected.project.environmentId, selected.project.id),
      prompt ? { prompt } : undefined,
    );
  };

  // The selected project is always among the cards, wherever it sits in the full list.
  const cards = projectOptions.slice(0, PROJECT_CARDS);
  if (selected && cards.length > 0 && !cards.includes(selected)) cards[cards.length - 1] = selected;

  return (
    <>
      {projectCards && cards.length > 1 ? (
        <div
          role="group"
          aria-label="Project"
          className="mb-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        >
          {cards.map((option) => {
            const active = option.value === selected?.value;
            return (
              <button
                key={option.value}
                type="button"
                aria-pressed={active}
                title={option.label}
                onClick={() => {
                  setPickedProject(option.value);
                  inputRef.current?.focus();
                }}
                className={cn(
                  "flex min-w-0 items-center gap-2.5 rounded-[14px] border bg-card p-2.5 text-left shadow-[0_4px_16px_rgb(15_47_119/6%)] transition-colors",
                  active
                    ? "border-(--summit-accent) ring-3 ring-(--summit-accent)/12"
                    : "border-border hover:border-(--summit-accent)/50",
                )}
              >
                <ProjectFavicon project={option.project} className="size-7" />
                <span className="min-w-0 truncate text-[0.8125rem] font-semibold">
                  {option.title}
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void launch();
        }}
        className="rounded-[18px] border border-border bg-card p-2.5 shadow-[0_10px_43px_rgb(15_47_119/9%)] transition-[border-color,box-shadow] focus-within:border-(--summit-accent)/55 focus-within:ring-3 focus-within:ring-(--summit-accent)/10 dark:shadow-[0_18px_44px_-14px_rgb(0_0_0/70%)]"
      >
        <label htmlFor={inputId} className="sr-only">
          Describe a task
        </label>
        <textarea
          ref={inputRef}
          id={inputId}
          value={text}
          rows={2}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            void launch();
          }}
          placeholder="Describe a task or ask a question…"
          className="block max-h-60 min-h-17 w-full resize-none field-sizing-content bg-transparent px-2 pt-1.5 pb-2 text-base leading-6 outline-none placeholder:text-muted-foreground"
        />
        <div className="flex flex-wrap items-center gap-1">
          <PickerChip
            Icon={FolderIcon}
            label="Project"
            text={selected?.title ?? "Add a project"}
            value={selected?.value ?? ""}
            onChange={setPickedProject}
            options={projectOptions}
          />
          <PickerChip
            Icon={LayersIcon}
            label="Group"
            text={group?.name ?? "No group"}
            value={groupId}
            onChange={setGroupId}
            options={[
              { value: "", label: "No group" },
              ...buildHierarchicalGroupOptions(groups).map((option) => ({
                value: option.id,
                label: option.label,
              })),
            ]}
          />
          {group ? (
            <label className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-2 text-xs text-muted-foreground hover:text-foreground">
              <input
                type="checkbox"
                checked={withContext}
                onChange={(event) => setWithContext(event.target.checked)}
                className="size-3.5 accent-primary"
              />
              Attach its threads
            </label>
          ) : null}
          <button
            type="submit"
            aria-label="Continue in the composer"
            title="Continue in the composer (Enter)"
            className={cn(
              "ml-auto flex size-8.5 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground transition-opacity hover:opacity-90 max-sm:size-10",
            )}
          >
            <ArrowUpIcon className="size-4.5" />
          </button>
        </div>
      </form>
      {taskShortcuts ? (
        <div
          role="group"
          aria-label="Start from a task"
          className="mt-3 flex flex-wrap justify-center gap-2"
        >
          {TASK_SHORTCUTS.map(({ label, prompt, Icon }) => (
            <button
              key={label}
              type="button"
              onClick={() => {
                setText((current) => (current.trim() ? current : prompt));
                inputRef.current?.focus();
              }}
              className="inline-flex h-8 items-center gap-2 rounded-full border border-border bg-card px-3 text-xs font-medium text-muted-foreground transition-colors hover:border-(--summit-accent)/50 hover:text-(--summit-accent) max-sm:h-10"
            >
              <Icon className="size-3.5" />
              {label}
            </button>
          ))}
        </div>
      ) : null}
    </>
  );
}
