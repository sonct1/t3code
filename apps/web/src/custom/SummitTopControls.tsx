import { AlertCircleIcon, BookMarkedIcon, LayersIcon, LayoutGridIcon, PinIcon } from "lucide-react";
import { cn } from "../lib/utils";
import { useAnchor } from "./SidebarViews";
import { SummitTooltip } from "./SummitTooltip";
import { SummitViewsDirectory } from "./SummitViewsDirectory";
import { useCustomWorkspaceStore } from "./workspaceStore";

export function SummitTopControls({
  compact,
  className,
  pinKey,
  workingCount,
  approvalCount,
  onApproval,
}: {
  compact: boolean;
  className?: string;
  pinKey: string | null;
  workingCount: number;
  approvalCount: number;
  onApproval: () => void;
}) {
  const views = useAnchor();
  const surface = useCustomWorkspaceStore((s) => s.activeSurface);
  const openTab = useCustomWorkspaceStore((s) => s.openTab);
  const openCanvas = useCustomWorkspaceStore((s) => s.openCanvas);
  const closeSurface = useCustomWorkspaceStore((s) => s.closeSurface);
  const openPrompts = useCustomWorkspaceStore((s) => s.openPromptTemplatesModal);
  const openGroup = useCustomWorkspaceStore((s) => s.openGroupContextPicker);
  const button = cn(
    "inline-flex h-7 items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground",
    compact ? "px-1.5" : "px-2",
  );

  return (
    <div className={cn("summit-shell flex shrink-0 items-center gap-0.5 text-xs select-none [-webkit-app-region:no-drag]", className)}>
      {pinKey && (
        <SummitTooltip content="Pin this thread as a tab" side="bottom">
          <button type="button" aria-label="Pin tab" className={button} onClick={() => openTab(pinKey)}>
            <PinIcon className="size-3.5" />
            {!compact && "Pin tab"}
          </button>
        </SummitTooltip>
      )}
      <SummitTooltip content="Open Fleet Canvas (Alt+C)" side="bottom">
        <button
          type="button"
          aria-label={`${workingCount} working · Fleet Canvas`}
          className={cn(button, "summit-num", workingCount > 0 && "text-info-foreground")}
          onClick={() => surface.kind === "canvas" ? closeSurface() : openCanvas()}
        >
          <span className={cn("size-1.5 rounded-full", workingCount ? "bg-info-foreground" : "bg-muted-foreground/45")} />
          {workingCount}{!compact && " working"}
        </button>
      </SummitTooltip>
      {approvalCount > 0 && (
        <SummitTooltip content="Jump to next approval (Alt+N)" side="bottom">
          <button type="button" className={cn(button, "text-warning-foreground")} onClick={onApproval}
            aria-label={`${approvalCount} waiting for approval`}>
            <AlertCircleIcon className="size-3.5" />
            {approvalCount}{!compact && " need you"}
          </button>
        </SummitTooltip>
      )}
      <SummitTooltip content="Prompt templates (Alt+P)" side="bottom">
        <button type="button" aria-label="Prompts" className={button} onClick={() => openPrompts()}>
          <BookMarkedIcon className="size-4" />
          {!compact && "Prompts"}
        </button>
      </SummitTooltip>
      <SummitTooltip content="Attach group context (Alt+G)" side="bottom">
        <button type="button" aria-label="Group" className={button}
          onClick={() => openGroup(surface.kind === "space" ? surface.groupId : null)}>
          <LayersIcon className="size-4" />
          {!compact && "Group"}
        </button>
      </SummitTooltip>
      <SummitTooltip content="All views and pages" side="bottom">
        <button type="button" aria-label="Views" aria-haspopup="dialog"
          aria-expanded={views.anchor !== null}
          onClick={(event) => views.toggle(event.currentTarget)}
          className={cn(button, views.anchor && "bg-accent text-foreground")}>
          <LayoutGridIcon className="size-4" />
          {!compact && "Views"}
        </button>
      </SummitTooltip>
      {views.anchor && <SummitViewsDirectory anchor={views.anchor} onClose={views.close} />}
    </div>
  );
}
