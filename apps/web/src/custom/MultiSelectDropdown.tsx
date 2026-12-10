import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { cn } from "../lib/utils";

export interface MultiSelectOption {
  id: string;
  label: string;
  dotColor?: string;
}

interface MultiSelectDropdownProps {
  placeholder: string; // e.g. "All environments"
  pluralNoun: string; // e.g. "envs"
  options: readonly MultiSelectOption[];
  selectedIds: readonly string[];
  onToggle: (id: string) => void;
  onClear: () => void;
  className?: string;
}

export function MultiSelectDropdown({
  placeholder,
  pluralNoun,
  options,
  selectedIds,
  onToggle,
  onClear,
  className,
}: MultiSelectDropdownProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [pos, setPos] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 180,
  });

  useEffect(() => {
    if (!open) return;
    const updatePos = () => {
      const rect = triggerRef.current?.getBoundingClientRect();
      if (!rect) return;
      const width = Math.max(rect.width, 176);
      const left = Math.min(rect.left, window.innerWidth - width - 8);
      const top = Math.min(rect.bottom + 4, window.innerHeight - 240);
      setPos({ top, left: Math.max(8, left), width });
    };
    updatePos();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    const onMouseDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("mousedown", onMouseDown);
    window.addEventListener("resize", updatePos);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("mousedown", onMouseDown);
      window.removeEventListener("resize", updatePos);
    };
  }, [open]);

  const summary =
    selectedIds.length === 0
      ? placeholder
      : selectedIds.length === 1
        ? options.find((o) => o.id === selectedIds[0])?.label ?? `1 ${pluralNoun}`
        : `${selectedIds.length} ${pluralNoun}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "inline-flex items-center justify-between gap-1 rounded border px-1.5 py-1 text-left text-[10.5px] transition-colors",
          selectedIds.length > 0
            ? "border-primary/60 bg-primary/12 text-primary font-medium"
            : "border-border/70 bg-background text-foreground hover:bg-accent/60",
          className,
        )}
      >
        <span className="min-w-0 truncate">{summary}</span>
        <ChevronDownIcon className="size-3 shrink-0 opacity-65" />
      </button>

      {open
        ? createPortal(
            <div
              ref={menuRef}
              style={{ top: pos.top, left: pos.left, minWidth: pos.width }}
              className="fixed z-[9999] max-h-60 overflow-y-auto rounded-lg border border-border bg-popover p-1 text-[11px] text-popover-foreground shadow-2xl [-webkit-app-region:no-drag]"
            >
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setOpen(false);
                }}
                className={cn(
                  "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left hover:bg-accent",
                  selectedIds.length === 0 && "font-semibold text-primary",
                )}
              >
                <span className="flex size-3.5 items-center justify-center">
                  {selectedIds.length === 0 ? <CheckIcon className="size-3" /> : null}
                </span>
                <span className="truncate">{placeholder}</span>
              </button>

              {options.length > 0 ? (
                <div className="my-1 border-t border-border/50" />
              ) : null}

              {options.map((opt) => {
                const checked = selectedIds.includes(opt.id);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onToggle(opt.id)}
                    className={cn(
                      "flex w-full items-center gap-1.5 rounded px-2 py-1 text-left hover:bg-accent",
                      checked && "bg-primary/10 font-medium text-primary",
                    )}
                  >
                    <span
                      className={cn(
                        "flex size-3.5 shrink-0 items-center justify-center rounded border",
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-background",
                      )}
                    >
                      {checked ? <CheckIcon className="size-2.5" /> : null}
                    </span>
                    {opt.dotColor ? (
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: opt.dotColor }}
                      />
                    ) : null}
                    <span className="min-w-0 flex-1 truncate">{opt.label}</span>
                  </button>
                );
              })}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
