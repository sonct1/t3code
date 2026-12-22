import { useEffect, useRef } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { useTheme } from "../hooks/useTheme";
import { cn } from "../lib/utils";
import { SummitPopover } from "./SummitPopover";
import { LayoutThumbnail, SUMMIT_LAYOUT_OPTIONS } from "./summitLayouts";
import type { SummitDensity, SummitLayout } from "./types";
import { useCustomWorkspaceStore } from "./workspaceStore";

const DENSITIES: ReadonlyArray<{ value: SummitDensity; label: string }> = [
  { value: "comfortable", label: "Comfortable" },
  { value: "compact", label: "Compact" },
];

const THEMES = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
] as const;

function Segmented<Value extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: Value;
  options: ReadonlyArray<{ value: Value; label: string }>;
  onChange: (value: Value) => void;
}) {
  return (
    <div className="mt-2.5 flex items-center gap-3">
      <span className="w-20 shrink-0 text-xs font-medium">{label}</span>
      <div
        role="group"
        aria-label={label}
        className="flex min-w-0 flex-1 rounded-lg bg-muted p-0.5"
      >
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "min-w-0 flex-auto rounded-md px-1.5 py-1 text-xs font-medium transition-colors max-md:py-2",
              value === option.value
                ? "bg-card text-foreground shadow-xs dark:bg-(--summit-soft)"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  );
}

function LayoutSelect({
  label,
  value,
  detail,
  onChange,
}: {
  label: string;
  value: SummitLayout;
  detail: "sidebar" | "home";
  onChange: (layout: SummitLayout) => void;
}) {
  return (
    <label className="relative block min-w-0 flex-1 text-2xs text-muted-foreground">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value as SummitLayout)}
        className="mt-1 block h-8 w-full cursor-pointer appearance-none truncate rounded-lg border border-border bg-(--summit-field) pr-7 pl-2.5 text-xs font-medium text-foreground transition-colors outline-none hover:border-(--summit-accent)/50 focus-visible:ring-2 focus-visible:ring-(--summit-accent)/60 max-md:h-11 max-md:text-base"
      >
        {SUMMIT_LAYOUT_OPTIONS.map((option) => (
          <option
            key={option.value}
            value={option.value}
            className="bg-popover text-popover-foreground"
            title={option[detail]}
          >
            {option.label}
          </option>
        ))}
      </select>
      <ChevronDownIcon className="pointer-events-none absolute right-2 bottom-2.25 size-3.5 max-md:bottom-3.75" />
    </label>
  );
}

export function SummitAppearanceMenu({
  anchor,
  onClose,
}: {
  anchor: HTMLElement | null;
  onClose: () => void;
}) {
  const layout = useCustomWorkspaceStore((s) => s.summitLayout);
  const home = useCustomWorkspaceStore((s) => s.summitHome);
  const setLayout = useCustomWorkspaceStore((s) => s.setSummitLayout);
  const setSidebar = useCustomWorkspaceStore((s) => s.setSummitSidebar);
  const setHome = useCustomWorkspaceStore((s) => s.setSummitHome);
  const density = useCustomWorkspaceStore((s) => s.summitDensity);
  const setDensity = useCustomWorkspaceStore((s) => s.setSummitDensity);
  const scenery = useCustomWorkspaceStore((s) => s.summitScenery);
  const setScenery = useCustomWorkspaceStore((s) => s.setSummitScenery);
  const hoistWorkingThreads = useCustomWorkspaceStore((s) => s.hoistWorkingThreads);
  const setHoistWorkingThreads = useCustomWorkspaceStore((s) => s.setHoistWorkingThreads);
  const { appearanceMode, setAppearanceMode } = useTheme();
  const listRef = useRef<HTMLDivElement | null>(null);
  const mixed = layout !== home;

  // The menu is portalled to the end of the body, so the keyboard has to be brought to it.
  useEffect(() => {
    const list = listRef.current;
    const target =
      list?.querySelector<HTMLElement>('[aria-checked="true"]') ??
      list?.querySelector<HTMLElement>('[role="radio"]');
    target?.focus({ preventScroll: true });
  }, []);

  return (
    <SummitPopover
      anchor={anchor}
      label="Layout and appearance"
      role="dialog"
      width={344}
      onClose={onClose}
      className="p-2.5"
    >
      <h2 className="px-1 pb-1.5 text-[0.8125rem] font-semibold">Summit layouts</h2>
      <div ref={listRef} role="radiogroup" aria-label="Summit layouts" className="space-y-px">
        {SUMMIT_LAYOUT_OPTIONS.map((option) => {
          const active = !mixed && layout === option.value;
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setLayout(option.value)}
              className={cn(
                "flex w-full items-center gap-3 rounded-[10px] p-1.5 text-left transition-colors",
                active ? "bg-(--summit-soft)" : "hover:bg-accent",
              )}
            >
              <span className="w-16 shrink-0">
                <LayoutThumbnail sidebar={option.value} home={option.value} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[0.8125rem] leading-4.5">
                  <span className={cn("font-semibold", active && "text-(--summit-accent)")}>
                    {option.label}
                  </span>
                  <span className="text-muted-foreground"> · {option.sidebar}</span>
                </span>
                <span className="block truncate text-2xs text-muted-foreground">
                  Home: {option.home.toLowerCase()}
                </span>
              </span>
              {active ? (
                <CheckIcon className="mr-1 size-4 shrink-0 text-(--summit-accent)" />
              ) : null}
            </button>
          );
        })}
      </div>

      <div className="mt-2 border-t border-border px-1 pt-2.5">
        <h2 className="text-xs font-semibold">Mix and match</h2>
        <div className="mt-1.5 flex items-end gap-2">
          <LayoutSelect label="Sidebar" value={layout} detail="sidebar" onChange={setSidebar} />
          <LayoutSelect label="Home" value={home} detail="home" onChange={setHome} />
        </div>
      </div>

      <div className="mt-3 border-t border-border px-1 pt-0.5 pb-1">
        <Segmented label="Thread rows" value={density} options={DENSITIES} onChange={setDensity} />
        <Segmented
          label="Theme"
          value={appearanceMode}
          options={THEMES}
          onChange={setAppearanceMode}
        />
        <label className="mt-3 flex cursor-pointer items-center justify-between gap-3 text-xs font-medium max-md:min-h-9">
          <span>
            Mountain scenery
            <span className="block text-2xs font-normal text-muted-foreground">
              On Home and new threads
            </span>
          </span>
          <input
            type="checkbox"
            checked={scenery}
            onChange={(event) => setScenery(event.target.checked)}
            className="size-4 cursor-pointer accent-primary max-md:size-5"
          />
        </label>
        <label className="mt-2.5 flex cursor-pointer items-center justify-between gap-3 text-xs font-medium max-md:min-h-9">
          <span>
            Separate Working section
            <span className="block text-2xs font-normal text-muted-foreground">
              Move working threads to top of sidebar
            </span>
          </span>
          <input
            type="checkbox"
            checked={hoistWorkingThreads}
            onChange={(event) => setHoistWorkingThreads(event.target.checked)}
            className="size-4 cursor-pointer accent-primary max-md:size-5"
          />
        </label>
      </div>
    </SummitPopover>
  );
}
