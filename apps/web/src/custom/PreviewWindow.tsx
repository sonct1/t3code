import { createPortal } from "react-dom";
import { useStableCallback } from "~/hooks/useStableCallback";
import "./previewWindow.css";
import { observeResize } from "~/lib/observeResize";
import { Button } from "~/components/ui/button";
import { SharedTooltipTrigger } from "~/components/ui/shared-tooltip";
import { Dialog, DialogPopup, DialogTitle } from "~/components/ui/dialog";
import { useMediaQuery } from "~/hooks/useMediaQuery";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useGT } from "gt-react";
import { MinusIcon, PlusIcon, ScanIcon, XIcon, Maximize2Icon } from "lucide-react";
import { FileSurfaceAction } from "~/components/files/fileSurfaceChrome";
import {
  getNativeTitlebarHeight,
  onWindowControlsOverlayGeometryChange,
} from "~/lib/windowControlsOverlay";

const edges = {
  n: "inset-x-2 -top-1 h-2 cursor-ns-resize",
  s: "inset-x-2 -bottom-1 h-2 cursor-ns-resize",
  w: "inset-y-2 -left-1 w-2 cursor-ew-resize",
  e: "inset-y-2 -right-1 w-2 cursor-ew-resize",
  nw: "-top-1 -left-1 cursor-nwse-resize",
  ne: "-top-1 -right-1 cursor-nesw-resize",
  sw: "-bottom-1 -left-1 cursor-nesw-resize",
  se: "-bottom-1 -right-1 cursor-nwse-resize",
};
type Rect = { x: number; y: number; width: number; height: number };
// Annotation and video slides temporarily remove the handles but keep the same popup.
const imageLayouts = new WeakMap<HTMLElement, { rect: Rect; restore: Rect | null }>();
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

// Keep the dialog primitive in charge of focus, dismissal and nested overlays.
// Only the popup's geometry changes during a gesture, never the chat tree.
export function PreviewHandles({ kind }: { kind: "image" | "file" }) {
  const ref = useRef<HTMLDivElement>(null);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- Bind pointer capture and size the owning dialog before its first paint.
  useLayoutEffect(() => {
    const popup = ref.current?.closest<HTMLElement>(
      '[data-slot="dialog-popup"], [data-slot="media-dialog-popup"]',
    );
    const view = popup?.ownerDocument.defaultView;
    if (!popup || !view) return;
    popup.style.transitionDuration = view.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "0ms"
      : "150ms";
    // The nightly chat file dialog has a separate title row above the file breadcrumbs.
    const title =
      kind === "file"
        ? popup.querySelector<HTMLElement>(
            ':scope > [data-slot="dialog-title"] + div:has(> button)',
          )
        : null;
    popup.dataset.previewWindow = kind;
    let stopMeasure: (() => void) | undefined;
    if (title && popup.querySelector("[data-file-window-toolbar]")) {
      popup.dataset.fileWindow = "";
      title.dataset.previewTitle = "";
      const measure = () =>
        popup.style.setProperty("--preview-actions-width", title.offsetWidth + "px");
      measure();
      stopMeasure = observeResize(title, measure);
    }
    const key = "ascend.preview.size." + kind;
    const bounds = () => {
      const top = getNativeTitlebarHeight(view) + 8;
      return {
        x: 8,
        y: top,
        width: Math.max(1, view.innerWidth - 16),
        height: Math.max(1, view.innerHeight - top - 8),
      };
    };
    const initial = bounds();
    let width = Math.min(initial.width * 0.9, kind === "image" ? 1440 : 960);
    let height = initial.height * 0.86;
    try {
      const saved = JSON.parse(view.localStorage.getItem(key) ?? "null");
      if (Number.isFinite(saved?.width) && Number.isFinite(saved?.height)) {
        width = saved.width;
        height = saved.height;
      }
    } catch {
      /* Storage may be unavailable. */
    }
    let rect: Rect = {
      x: initial.x + (initial.width - width) / 2,
      y: initial.y + (initial.height - height) / 2,
      width,
      height,
    };
    const previous = kind === "image" ? imageLayouts.get(popup) : undefined;
    if (previous) rect = previous.rect;
    let restore: Rect | null = previous?.restore ?? null;
    popup.toggleAttribute("data-preview-maximized", !!restore);
    let gesture: {
      id: number;
      edge: string;
      x: number;
      y: number;
      start: Rect;
      limit: Rect;
    } | null = null;
    let frame = 0;
    const paint = () => {
      frame = 0;
      Object.assign(popup.style, {
        position: "fixed",
        left: "0",
        top: "0",
        margin: "0",
        maxWidth: "none",
        maxHeight: "none",
        width: rect.width + "px",
        height: rect.height + "px",
        transform: `translate3d(${rect.x}px,${rect.y}px,0)`,
      });
    };
    const constrain = () => {
      const b = bounds();
      rect.width = clamp(rect.width, 540, b.width);
      rect.height = clamp(rect.height, 280, b.height);
      rect.x = clamp(rect.x, b.x, b.x + b.width - rect.width);
      rect.y = clamp(rect.y, b.y, b.y + b.height - rect.height);
    };
    const header = (event: MouseEvent) => {
      const el = event.target as Element;
      return (
        el.closest("[data-preview-title], [data-surface-subheader]") &&
        !el.closest('button,a,input,select,textarea,[role="button"],[contenteditable]')
      );
    };
    const toggle = (event: MouseEvent) => {
      if (!header(event)) return;
      if (restore) {
        rect = restore;
        restore = null;
        constrain();
      } else {
        restore = rect;
        rect = bounds();
      }
      popup.toggleAttribute("data-preview-maximized", !!restore);
      paint();
    };
    const start = (event: PointerEvent) => {
      if (event.button !== 0 || !event.isPrimary || gesture || restore) return;
      const edge = (event.target as HTMLElement).dataset.previewEdge ?? "";
      if (!edge && !header(event)) return;
      event.preventDefault();
      (event.target as Element).setPointerCapture(event.pointerId);
      gesture = {
        id: event.pointerId,
        edge,
        x: event.clientX,
        y: event.clientY,
        start: rect,
        limit: bounds(),
      };
    };
    const move = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      const { edge, start: r, limit: b } = gesture;
      const dx = event.clientX - gesture.x,
        dy = event.clientY - gesture.y;
      const right = r.x + r.width,
        bottom = r.y + r.height;
      const x = edge.includes("w") ? clamp(r.x + dx, b.x, right - Math.min(540, b.width)) : r.x;
      const y = edge.includes("n") ? clamp(r.y + dy, b.y, bottom - Math.min(280, b.height)) : r.y;
      rect = edge
        ? {
            x,
            y,
            width: edge.includes("e") ? clamp(r.width + dx, 540, b.x + b.width - x) : right - x,
            height: edge.includes("s") ? clamp(r.height + dy, 280, b.y + b.height - y) : bottom - y,
          }
        : {
            ...r,
            x: clamp(r.x + dx, b.x, b.x + b.width - r.width),
            y: clamp(r.y + dy, b.y, b.y + b.height - r.height),
          };
      if (!frame) frame = view.requestAnimationFrame(paint);
    };
    const stop = (event: PointerEvent) => {
      if (!gesture || gesture.id !== event.pointerId) return;
      if (gesture.edge && event.type === "pointerup") {
        try {
          view.localStorage.setItem(
            key,
            JSON.stringify({ width: rect.width, height: rect.height }),
          );
        } catch {
          /* Session only. */
        }
      }
      gesture = null;
    };
    const resize = () => {
      gesture = null;
      if (restore) rect = bounds();
      else constrain();
      paint();
    };
    resize();
    const unsubscribe = onWindowControlsOverlayGeometryChange(resize, view);
    view.addEventListener("resize", resize);
    popup.addEventListener("pointerdown", start);
    popup.addEventListener("pointermove", move);
    popup.addEventListener("pointerup", stop);
    popup.addEventListener("pointercancel", stop);
    popup.addEventListener("lostpointercapture", stop);
    popup.addEventListener("dblclick", toggle);
    return () => {
      if (kind === "image") imageLayouts.set(popup, { rect, restore });
      stopMeasure?.();
      if (title) delete title.dataset.previewTitle;
      delete popup.dataset.fileWindow;
      delete popup.dataset.previewWindow;
      delete popup.dataset.previewMaximized;
      popup.style.removeProperty("--preview-actions-width");
      unsubscribe();
      view.cancelAnimationFrame(frame);
      view.removeEventListener("resize", resize);
      popup.removeEventListener("pointerdown", start);
      popup.removeEventListener("pointermove", move);
      popup.removeEventListener("pointerup", stop);
      popup.removeEventListener("pointercancel", stop);
      popup.removeEventListener("lostpointercapture", stop);
      popup.removeEventListener("dblclick", toggle);
      for (const prop of [
        "position",
        "left",
        "top",
        "margin",
        "max-width",
        "max-height",
        "width",
        "height",
        "transform",
        "transition-duration",
      ])
        popup.style.removeProperty(prop);
    };
  }, [kind]);
  return (
    <div ref={ref} aria-hidden="true" className="contents">
      {Object.entries(edges).map(([edge, style]) => (
        <div
          key={edge}
          data-preview-edge={edge}
          className={`absolute z-40 touch-none ${style} ${edge.length === 2 ? "size-4" : ""}`}
        >
          {edge === "se" && (
            <span className="pointer-events-none absolute bottom-1.5 right-1.5 size-2 rounded-br-sm border-r-2 border-b-2 border-current opacity-30 in-hover:opacity-90" />
          )}
        </div>
      ))}
    </div>
  );
}

export function PreviewZoom({
  scale,
  change,
  fit,
  min,
  max,
}: {
  scale: number;
  change: (n: number) => void;
  fit?: () => void;
  min: number;
  max: number;
}) {
  const gt = useGT();
  return (
    <div className="flex shrink-0 items-center gap-0.5 text-foreground">
      <FileSurfaceAction
        label={gt`Zoom out`}
        disabled={scale <= min}
        onPress={() => change(Math.max(min, scale / 1.25))}
      >
        <MinusIcon className="size-4" />
      </FileSurfaceAction>
      <SharedTooltipTrigger
        label={gt`Reset zoom to 100%`}
        render={
          <Button
            type="button"
            size="xs"
            variant="ghost"
            aria-label={gt`Reset zoom to 100%`}
            onClick={() => change(1)}
          />
        }
      >
        <span className="min-w-8 text-xs tabular-nums">{Math.round(scale * 100)}%</span>
      </SharedTooltipTrigger>
      <FileSurfaceAction
        label={gt`Zoom in`}
        disabled={scale >= max}
        onPress={() => change(Math.min(max, scale * 1.25))}
      >
        <PlusIcon className="size-4" />
      </FileSurfaceAction>
      {fit && (
        <FileSurfaceAction label={gt`Fit image`} onPress={fit}>
          <ScanIcon className="size-4" />
        </FileSurfaceAction>
      )}
    </div>
  );
}

// Keep the portal container stable across both placements. React retains
// editor state and Chromium can move live frames without reloading them.
function FilePlacement({
  name,
  open,
  close,
  children,
}: {
  name: string;
  open: boolean;
  close: () => void;
  children: ReactNode;
}) {
  const [host, setHost] = useState<HTMLDivElement | null>(null);
  const moveToDialog = useStableCallback((slot: HTMLDivElement) => {
    const home = host?.parentElement;
    if (!host || !home) return;
    const move = (to: HTMLElement) => {
      if (to.moveBefore && to.isConnected && host.isConnected) to.moveBefore(host, null);
      else to.append(host);
    };
    const opener = host.ownerDocument.activeElement;
    move(slot);
    return () => {
      move(home);
      if (opener && host.contains(opener))
        queueMicrotask(() => {
          if (opener.isConnected && home.contains(opener))
            (opener as HTMLElement).focus({ preventScroll: true });
        });
    };
  });
  return (
    <>
      <div className="contents">
        <div
          ref={setHost}
          className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[inherit]"
        />
      </div>
      {host && createPortal(children, host)}
      {open && host && (
        <Dialog
          open
          onOpenChange={(value) => {
            if (!value) close();
          }}
        >
          <DialogPopup showCloseButton={false} className="overflow-visible">
            <DialogTitle className="sr-only">{name}</DialogTitle>
            <PreviewHandles kind="file" />
            <div
              ref={moveToDialog}
              className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-[inherit]"
            />
          </DialogPopup>
        </Dialog>
      )}
    </>
  );
}

export function useFileWindow(inDialog = false) {
  const gt = useGT();
  const desktop = useMediaQuery("sm");
  const [open, setOpen] = useState(false);
  const [scale, setScale] = useState(1);
  // Crossing the mobile breakpoint dismisses the floating view permanently.
  if (open && !desktop) setOpen(false);
  return {
    open,
    action: desktop && !inDialog && (
      <FileSurfaceAction
        label={open ? gt`Close expanded preview` : gt`Expand file preview`}
        onPress={() => setOpen(!open)}
      >
        {open ? <XIcon className="size-4" /> : <Maximize2Icon className="size-4" />}
      </FileSurfaceAction>
    ),
    zoom: <PreviewZoom scale={scale} change={setScale} min={0.5} max={3} />,
    textStyle: { "--preview-scale": scale } as React.CSSProperties,
    wrap: (name: string, children: ReactNode) =>
      inDialog ? (
        <>
          {desktop && <PreviewHandles kind="file" />}
          {children}
        </>
      ) : (
        <FilePlacement name={name} open={open && desktop} close={() => setOpen(false)}>
          {children}
        </FilePlacement>
      ),
  };
}
