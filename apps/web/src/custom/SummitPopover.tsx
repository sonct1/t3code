import {
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import type { LucideIcon } from "lucide-react";

import { cn } from "../lib/utils";

const EDGE = 8;
const GAP = 6;

/** Mark an open layer, so the shell's and each view's Escape handler leaves the key to it. */
export const SUMMIT_POPOVER_ATTRIBUTE = "data-summit-popover";
export const SUMMIT_FLYOUT_ATTRIBUTE = "data-summit-flyout";

export function isSummitPopoverOpen(): boolean {
  return (
    document.querySelector(`[${SUMMIT_POPOVER_ATTRIBUTE}], [${SUMMIT_FLYOUT_ATTRIBUTE}]`) !== null
  );
}

function placePopover(anchor: HTMLElement | null, width: number) {
  const rect = anchor?.getBoundingClientRect() ?? new DOMRect(EDGE, EDGE, 0, 0);
  const left = Math.max(EDGE, Math.min(rect.left, window.innerWidth - width - EDGE));
  const opensUp = rect.top > window.innerHeight / 2;
  return opensUp
    ? {
        left,
        bottom: Math.max(EDGE, window.innerHeight - rect.top + GAP),
        maxHeight: rect.top - GAP - EDGE,
      }
    : {
        left,
        top: rect.bottom + GAP,
        maxHeight: window.innerHeight - rect.bottom - GAP - EDGE,
      };
}

/**
 * A popover anchored to a control. It is portalled to the body because the sidebar clips its
 * overflow, and it opens towards whichever side of the anchor has more room.
 */
export function SummitPopover({
  anchor,
  label,
  role,
  width,
  onClose,
  className,
  children,
}: {
  anchor: HTMLElement | null;
  label: string;
  role: "dialog" | "menu";
  width: number;
  onClose: () => void;
  className?: string;
  children: ReactNode;
}) {
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState(() => placePopover(anchor, width));

  useEffect(() => {
    const onResize = () => setPosition(placePopover(anchor, width));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [anchor, width]);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (popoverRef.current?.contains(target) || anchor?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      onClose();
      anchor?.focus();
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={popoverRef}
      {...{ [SUMMIT_POPOVER_ATTRIBUTE]: "" }}
      role={role}
      aria-label={label}
      style={{ ...position, width: `min(${width}px, calc(100vw - 1rem))` }}
      className={cn(
        "summit-surface summit-reveal fixed z-[95] overflow-y-auto rounded-xl border border-border bg-popover text-popover-foreground shadow-[0_12px_38px_rgb(12_24_58/16%)]",
        className,
      )}
    >
      {children}
    </div>,
    document.body,
  );
}

export interface SummitMenuItem {
  /** Only needed when two items can share a label. */
  readonly key?: string;
  readonly label: string;
  readonly Icon: LucideIcon;
  readonly iconClass?: string | undefined;
  readonly hint?: string;
  readonly separated?: boolean;
  readonly onSelect: () => void;
}

export function SummitMenu({
  anchor,
  label,
  items,
  onClose,
}: {
  anchor: HTMLElement | null;
  label: string;
  items: readonly SummitMenuItem[];
  onClose: () => void;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  // Focus the first item on open, so arrow keys work straight away.
  useEffect(() => {
    listRef.current
      ?.querySelector<HTMLElement>('[role="menuitem"]')
      ?.focus({ preventScroll: true });
  }, []);

  const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const entries = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    const current = entries.indexOf(document.activeElement as HTMLElement);
    entries[(current + step + entries.length) % entries.length]?.focus();
  };

  return (
    <SummitPopover
      anchor={anchor}
      label={label}
      role="menu"
      width={232}
      onClose={onClose}
      className="p-1"
    >
      <div ref={listRef} onKeyDown={moveFocus}>
        {items.map((item) => (
          <div key={item.key ?? item.label}>
            {item.separated ? <div className="mx-1 my-1 h-px bg-border" /> : null}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                item.onSelect();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[0.8125rem] font-medium outline-none transition-colors hover:bg-accent focus:bg-accent"
            >
              <item.Icon
                className={cn("size-4 shrink-0", item.iconClass ?? "text-muted-foreground")}
              />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.hint ? (
                <kbd className="shrink-0 font-sans text-2xs text-muted-foreground">{item.hint}</kbd>
              ) : null}
            </button>
          </div>
        ))}
      </div>
    </SummitPopover>
  );
}
