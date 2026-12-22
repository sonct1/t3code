import { ChevronDownIcon, LayoutGridIcon } from "lucide-react";

import { cn } from "../lib/utils";
import { useAnchor } from "./SidebarViews";
import { SummitAppearanceMenu } from "./SummitAppearanceMenu";
import { SummitTooltip } from "./SummitTooltip";
import { summitLayoutLabel } from "./summitLayouts";
import { SummitViewsDirectory } from "./SummitViewsDirectory";
import { useCustomWorkspaceStore } from "./workspaceStore";

/** "Vista", or "Vista + Drift" when the sidebar and Home come from different designs. */
export function useActiveLayoutLabel(): string {
  const layout = useCustomWorkspaceStore((s) => s.summitLayout);
  const home = useCustomWorkspaceStore((s) => s.summitHome);
  return layout === home
    ? summitLayoutLabel(layout)
    : `${summitLayoutLabel(layout)} + ${summitLayoutLabel(home)}`;
}

/** Views and the layout switcher, for the top-right corner of every screen. */
export function SummitTopControls({
  compact,
  className,
}: {
  compact: boolean;
  className?: string;
}) {
  const views = useAnchor();
  const layoutMenu = useAnchor();
  const layoutLabel = useActiveLayoutLabel();

  return (
    <div
      className={cn(
        "summit-shell flex shrink-0 items-center gap-1 text-xs select-none [-webkit-app-region:no-drag]",
        className,
      )}
    >
      <SummitTooltip content="All views and pages" side="bottom">
        <button
          type="button"
          aria-label="Views"
          aria-haspopup="dialog"
          aria-expanded={views.anchor !== null}
          onClick={(event) => {
            layoutMenu.close();
            views.toggle(event.currentTarget);
          }}
          className={cn(
            "inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2 font-medium transition-colors",
            views.anchor
              ? "bg-(--summit-soft) text-(--summit-accent)"
              : "text-muted-foreground hover:bg-accent hover:text-foreground",
          )}
        >
          <LayoutGridIcon className="size-4" />
          {compact ? null : "Views"}
        </button>
      </SummitTooltip>
      <SummitTooltip content="Switch layout and appearance" side="bottom">
        <button
          type="button"
          aria-label={`Layout: ${layoutLabel}`}
          aria-haspopup="dialog"
          aria-expanded={layoutMenu.anchor !== null}
          onClick={(event) => {
            views.close();
            layoutMenu.toggle(event.currentTarget);
          }}
          className={cn(
            "inline-flex h-7.5 items-center gap-1.5 rounded-lg border px-2 font-medium transition-colors",
            layoutMenu.anchor
              ? "border-(--summit-accent)/50 bg-(--summit-soft) text-(--summit-accent)"
              : "border-border bg-card text-foreground hover:border-(--summit-accent)/50",
          )}
        >
          <span className="size-1.75 shrink-0 rounded-full bg-(--summit-accent)" />
          {compact ? null : <span className="max-w-36 truncate">{layoutLabel}</span>}
          <ChevronDownIcon
            className={cn(
              "size-3.5 shrink-0 text-muted-foreground transition-transform",
              layoutMenu.anchor && "rotate-180",
            )}
          />
        </button>
      </SummitTooltip>

      {views.anchor ? <SummitViewsDirectory anchor={views.anchor} onClose={views.close} /> : null}
      {layoutMenu.anchor ? (
        <SummitAppearanceMenu anchor={layoutMenu.anchor} onClose={layoutMenu.close} />
      ) : null}
    </div>
  );
}
