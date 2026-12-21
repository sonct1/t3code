import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { runAtomCommand } from "@t3tools/client-runtime/state/runtime";
import {
  EnvironmentId,
  type ThreadId,
  type DevicePlatform,
} from "@t3tools/contracts";
import { AsyncResult } from "effect/reactivity";
import {
  CheckSquareIcon,
  ExternalLinkIcon,
  FileDiffIcon,
  GitBranchIcon,
  GitPullRequestIcon,
  GlobeIcon,
  ImagePlusIcon,
  Maximize2Icon,
  Minimize2Icon,
  MoonIcon,
  PinIcon,
  PlusIcon,
  RefreshCwIcon,
  RotateCwIcon,
  SmartphoneIcon,
  SquareIcon,
  StickyNoteIcon,
  SunIcon,
  TerminalIcon,
  Trash2Icon,
  XIcon,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { ServerBrowserSurface } from "../browser/ServerBrowserSurface";
import { DeviceStreamView } from "../components/device/DeviceStreamView";
import { cn } from "../lib/utils";
import { useActivePreviewSessions } from "../previewStateStore";
import { appAtomRegistry } from "../rpc/atomRegistry";
import { useDeviceState } from "../state/device";
import { useThreadProjection } from "../state/entities";
import { terminalEnvironment } from "../state/terminal";
import { vcsEnvironment } from "../state/vcs";
import { type GhosttyColor, type GhosttyTheme } from "@t3tools/terminal-ghostty/core";
import { GhosttyTerminalSurface } from "@t3tools/terminal-ghostty/surface";
import { webGhosttyHost } from "../terminal/ghostty/host";
import type {
  CanvasNoteTask,
  CanvasPinnedPanel,
  CanvasStickyNote,
  CanvasTerminalTile,
  CanvasWebPreview,
} from "./canvasLayout";
import type { CustomThreadItem } from "./types";

// ---------------------------------------------------------------------------
// 1. Terminal Themes & Real Interactive PTY Shell Panel (t3-grid shell.js parity)
// ---------------------------------------------------------------------------

function hexToRgb(hex: string): GhosttyColor {
  return {
    r: parseInt(hex.slice(1, 3), 16),
    g: parseInt(hex.slice(3, 5), 16),
    b: parseInt(hex.slice(5, 7), 16),
  };
}

const SHELL_THEMES: Record<"dark" | "light", GhosttyTheme> = {
  dark: {
    background: hexToRgb("#0f1110"),
    foreground: hexToRgb("#dde1db"),
    cursor: hexToRgb("#9fe3c0"),
    selectionBackground: "rgba(159, 227, 192, 0.24)",
    palette: [
      "#1d201e",
      "#ff7b72",
      "#7ee2a8",
      "#f2cc60",
      "#79b8ff",
      "#d2a8ff",
      "#76e3ea",
      "#c9d1d9",
      "#6e7681",
      "#ffa198",
      "#a6f0c6",
      "#f8e3a1",
      "#a5d6ff",
      "#e2c5ff",
      "#b3f0ff",
      "#f0f6fc",
    ].map(hexToRgb),
  },
  light: {
    background: hexToRgb("#fbfbf9"),
    foreground: hexToRgb("#1f2320"),
    cursor: hexToRgb("#2f6f4e"),
    selectionBackground: "rgba(47, 111, 78, 0.18)",
    palette: [
      "#24292f",
      "#cf222e",
      "#116329",
      "#7d4e00",
      "#0550ae",
      "#8250df",
      "#1b7c83",
      "#6e7781",
      "#57606a",
      "#a40e26",
      "#1a7f37",
      "#633c01",
      "#0969da",
      "#a475f9",
      "#3192aa",
      "#8c959f",
    ].map(hexToRgb),
  },
};

export function CanvasTerminalPanel(props: {
  tile: CanvasTerminalTile;
  worldX: number;
  worldY: number;
  shellTheme: "dark" | "light";
  onToggleShellTheme: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
  onEndTerminal: () => void;
  isDraggingOrResizing: boolean;
}) {
  const {
    tile,
    worldX,
    worldY,
    shellTheme,
    onToggleShellTheme,
    onStartDrag,
    onStartResize,
    onEndTerminal,
    isDraggingOrResizing,
  } = props;

  const [expanded, setExpanded] = useState(false);
  const [restartTick, setRestartTick] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [canRestart, setCanRestart] = useState(false);
  const hostRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<GhosttyTerminalSurface | null>(null);
  const writtenOffsetRef = useRef<number | null>(null);
  const writeQueueRef = useRef<string[]>([]);
  const writingRef = useRef(false);
  const sizeRef = useRef<{ cols: number; rows: number }>({ cols: 90, rows: 24 });

  const envId = EnvironmentId.make(tile.environmentId);
  const threadId = tile.threadId as ThreadId;

  const attachAtom = useMemo(
    () =>
      terminalEnvironment.attach({
        environmentId: envId,
        input: {
          threadId,
          terminalId: tile.terminalId,
          cwd: tile.cwd,
          cols: sizeRef.current.cols,
          rows: sizeRef.current.rows,
          restartIfNotRunning: restartTick > 0,
        },
      }),
    [envId, threadId, tile.terminalId, tile.cwd, restartTick],
  );

  const attachResult = useAtomValue(attachAtom);

  const flushWrites = useCallback(async () => {
    if (writingRef.current) return;
    writingRef.current = true;
    try {
      while (writeQueueRef.current.length > 0) {
        const chunk = writeQueueRef.current.shift()!;
        await runAtomCommand(
          appAtomRegistry,
          terminalEnvironment.write,
          {
            environmentId: envId,
            input: { threadId, terminalId: tile.terminalId, data: chunk },
          },
          { reportFailure: false },
        );
      }
    } finally {
      writingRef.current = false;
    }
  }, [envId, threadId, tile.terminalId]);

  const enqueueWrite = useCallback(
    (data: string) => {
      if (!data) return;
      writeQueueRef.current.push(data);
      void flushWrites();
    },
    [flushWrites],
  );

  // Mount Ghostty terminal surface
  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;
    let disposed = false;
    let created: GhosttyTerminalSurface | null = null;

    void GhosttyTerminalSurface.create(el, {
      host: webGhosttyHost,
      theme: SHELL_THEMES[shellTheme],
      font: { size: 12 },
      onData: (data) => enqueueWrite(data),
      onBinary: (data) => enqueueWrite(data),
      onReply: (data) => enqueueWrite(data),
      onResize: (cols, rows) => {
        sizeRef.current = { cols, rows };
        void runAtomCommand(
          appAtomRegistry,
          terminalEnvironment.resize,
          {
            environmentId: envId,
            input: { threadId, terminalId: tile.terminalId, cols, rows },
          },
          { reportFailure: false },
        );
      },
      onSelectionChange: () => {},
      beforeKey: (event) => {
        if (event.key === "Escape") return false;
        return true;
      },
      onLinkActivate: (url) => {
        if (/^https?:\/\//i.test(url)) window.open(url, "_blank", "noopener,noreferrer");
      },
    })
      .then((term) => {
        if (disposed) {
          term.dispose();
          return;
        }
        created = term;
        surfaceRef.current = term;
        writtenOffsetRef.current = null;
      })
      .catch(() => {
        setStatusMsg("Unable to initialize terminal renderer");
      });

    return () => {
      disposed = true;
      created?.dispose();
      surfaceRef.current = null;
      writtenOffsetRef.current = null;
    };
    // Intentionally remount only when expanded container changes or terminal identity changes
  }, [envId, threadId, tile.terminalId, expanded, enqueueWrite]);

  // Live theme switch without destroying PTY
  useEffect(() => {
    surfaceRef.current?.setTheme(SHELL_THEMES[shellTheme]);
  }, [shellTheme]);

  // Paint terminal output chunks incrementally
  useEffect(() => {
    if (AsyncResult.isFailure(attachResult)) {
      setStatusMsg("Terminal unavailable");
      setCanRestart(true);
      return;
    }
    if (!AsyncResult.isSuccess(attachResult)) return;
    const buffer = attachResult.value;
    const term = surfaceRef.current;
    if (term) {
      const out = buffer.output;
      const chunks = out.chunks;
      const first = chunks[0]?.startOffset ?? out.nextOffset;
      const written = writtenOffsetRef.current;
      if (written === null || written < first) {
        term.resetAndWrite(chunks.map((c) => c.data).join(""));
      } else {
        const fresh = chunks
          .filter((c) => c.startOffset + c.data.length > written)
          .map((c) => c.data.slice(Math.max(0, written - c.startOffset)))
          .join("");
        if (fresh) term.write(fresh);
      }
      writtenOffsetRef.current = out.nextOffset;
    }
    if (buffer.status === "exited") {
      setStatusMsg("Shell exited");
      setCanRestart(true);
    } else if (buffer.status === "error") {
      setStatusMsg(buffer.error ?? "Terminal error");
      setCanRestart(true);
    } else {
      setStatusMsg(null);
      setCanRestart(false);
    }
  }, [attachResult]);

  const handleKill = () => {
    void runAtomCommand(
      appAtomRegistry,
      terminalEnvironment.close,
      {
        environmentId: envId,
        input: { threadId, terminalId: tile.terminalId, deleteHistory: true },
      },
      { reportFailure: false },
    );
    onEndTerminal();
  };

  const innerContent = (
    <div
      data-canvas-interactive
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border shadow-2xl",
        shellTheme === "dark"
          ? "border-emerald-500/35 bg-[#0f1110] text-[#dde1db]"
          : "border-emerald-600/35 bg-[#fbfbf9] text-[#1f2320]",
      )}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key !== "Escape") e.stopPropagation();
      }}
    >
      <div
        onPointerDown={expanded ? undefined : onStartDrag}
        className={cn(
          "flex h-8 shrink-0 items-center justify-between gap-2 border-b px-2.5 text-[11px]",
          !expanded && "cursor-grab active:cursor-grabbing",
          shellTheme === "dark"
            ? "border-white/10 bg-white/[0.04]"
            : "border-black/10 bg-black/[0.04]",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          <TerminalIcon className="size-3.5 shrink-0 text-emerald-400" />
          <span className="truncate">{tile.label}</span>
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleShellTheme}
            className="rounded p-1 opacity-75 hover:bg-white/10 hover:opacity-100"
            title={shellTheme === "dark" ? "Switch to light terminal" : "Switch to dark terminal"}
          >
            {shellTheme === "dark" ? (
              <SunIcon className="size-3" />
            ) : (
              <MoonIcon className="size-3" />
            )}
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setExpanded((v) => !v)}
            className="rounded p-1 opacity-75 hover:bg-white/10 hover:opacity-100"
            title={expanded ? "Restore to canvas" : "Expand terminal for crisp typing"}
          >
            {expanded ? (
              <Minimize2Icon className="size-3" />
            ) : (
              <Maximize2Icon className="size-3" />
            )}
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={handleKill}
            className="rounded p-1 text-rose-400 opacity-80 hover:bg-rose-500/20 hover:opacity-100"
            title="End terminal (stops the shell)"
          >
            <Trash2Icon className="size-3" />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1 overflow-hidden">
        <div
          ref={hostRef}
          className={cn("h-full w-full", isDraggingOrResizing && "pointer-events-none")}
        />
        {statusMsg ? (
          <div className="absolute inset-x-0 bottom-0 flex items-center justify-between border-t border-white/10 bg-black/75 px-3 py-1.5 text-[11px] text-amber-200 backdrop-blur">
            <span>{statusMsg}</span>
            {canRestart ? (
              <button
                type="button"
                onClick={() => setRestartTick((n) => n + 1)}
                className="inline-flex items-center gap-1 rounded bg-emerald-500/25 px-2 py-0.5 font-semibold text-emerald-200 hover:bg-emerald-500/35"
              >
                <RotateCwIcon className="size-3" />
                Restart
              </button>
            ) : null}
          </div>
        ) : null}
      </div>

      {!expanded ? (
        <div
          onPointerDown={onStartResize}
          className="absolute bottom-0 right-0 z-20 flex size-4 cursor-nwse-resize items-end justify-end p-0.5 text-emerald-400/70 hover:text-emerald-300"
          title="Drag to resize terminal"
        >
          <svg viewBox="0 0 10 10" className="size-2.5">
            <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
      ) : null}
    </div>
  );

  if (expanded) {
    return (
      <div
        data-canvas-interactive
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 backdrop-blur-[2px] sm:p-6"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setExpanded(false);
        }}
      >
        <div className="h-[92dvh] w-[96vw] max-w-5xl sm:h-[78vh] sm:w-[82vw]">{innerContent}</div>
      </div>
    );
  }

  return (
    <div
      data-canvas-interactive
      className="absolute z-20"
      style={{ left: worldX, top: worldY, width: tile.w, height: tile.h }}
    >
      {innerContent}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 2. Rich Sticky Note (standalone + per-thread, Checklists + Screenshots!)
// ---------------------------------------------------------------------------

async function resizeScreenshotFile(file: File): Promise<string | null> {
  if (!file.type.startsWith("image/")) return null;
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => resolve(null);
      img.onload = () => {
        const maxEdge = 1400;
        const scale = Math.min(1, maxEdge / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL("image/webp", 0.84));
        } catch {
          resolve(canvas.toDataURL("image/jpeg", 0.84));
        }
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function CanvasRichNoteCard(props: {
  note: CanvasStickyNote;
  worldX: number;
  worldY: number;
  ownerTitle?: string;
  onUpdate: (patch: Partial<CanvasStickyNote>) => void;
  onDelete: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
}) {
  const { note, worldX, worldY, ownerTitle, onUpdate, onDelete, onStartDrag, onStartResize } =
    props;
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);
  const tasks = note.tasks ?? [];
  const photos = note.photos ?? [];

  const attachFiles = async (files: FileList | File[]) => {
    const added: string[] = [];
    for (const f of Array.from(files)) {
      const dataUrl = await resizeScreenshotFile(f);
      if (dataUrl) added.push(dataUrl);
    }
    if (added.length > 0) {
      onUpdate({ photos: [...photos, ...added].slice(0, 6) });
    }
  };

  const addTask = () => {
    const next: CanvasNoteTask = {
      id: `task_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      text: "",
      done: false,
    };
    onUpdate({ tasks: [...tasks, next] });
  };

  return (
    <>
      <div
        data-canvas-interactive
        className="absolute z-20 flex flex-col rounded-xl border border-amber-400/50 bg-amber-500/12 shadow-lg backdrop-blur"
        style={{ left: worldX, top: worldY, width: note.w, height: note.h }}
        onPointerDown={(e) => e.stopPropagation()}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes("Files")) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onDrop={(e) => {
          if (e.dataTransfer.files?.length) {
            e.preventDefault();
            e.stopPropagation();
            void attachFiles(e.dataTransfer.files);
          }
        }}
        onPaste={(e) => {
          const imgs = Array.from(e.clipboardData.files).filter((f) =>
            f.type.startsWith("image/"),
          );
          if (imgs.length > 0) {
            e.preventDefault();
            void attachFiles(imgs);
          }
        }}
      >
        <div
          onPointerDown={onStartDrag}
          className="flex h-7 shrink-0 cursor-grab items-center justify-between gap-1.5 border-b border-amber-400/30 px-2.5 text-[10.5px] font-semibold text-amber-500 active:cursor-grabbing dark:text-amber-300"
        >
          <span className="flex min-w-0 items-center gap-1 truncate">
            <StickyNoteIcon className="size-3 shrink-0" />
            <span className="truncate">{ownerTitle ? `Note · ${ownerTitle}` : note.title}</span>
          </span>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onDelete}
            className="rounded p-0.5 hover:bg-amber-500/20"
            title="Delete note"
          >
            <Trash2Icon className="size-3" />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto p-2 [scrollbar-width:thin]">
          <textarea
            value={note.text}
            onChange={(e) => onUpdate({ text: e.target.value })}
            placeholder="Write a note or paste/drop a screenshot…"
            rows={tasks.length > 0 || photos.length > 0 ? 3 : 5}
            className="min-h-[54px] w-full flex-1 resize-none bg-transparent text-[11.5px] leading-relaxed text-foreground placeholder:text-muted-foreground outline-none"
          />

          {tasks.length > 0 ? (
            <div className="space-y-1 border-t border-amber-400/25 pt-1.5">
              {tasks.map((task) => (
                <div key={task.id} className="group flex items-center gap-1.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({
                        tasks: tasks.map((t) =>
                          t.id === task.id ? { ...t, done: !t.done } : t,
                        ),
                      })
                    }
                    className="shrink-0 text-amber-500 dark:text-amber-300"
                  >
                    {task.done ? (
                      <CheckSquareIcon className="size-3.5" />
                    ) : (
                      <SquareIcon className="size-3.5 opacity-70" />
                    )}
                  </button>
                  <input
                    type="text"
                    value={task.text}
                    onChange={(e) =>
                      onUpdate({
                        tasks: tasks.map((t) =>
                          t.id === task.id ? { ...t, text: e.target.value } : t,
                        ),
                      })
                    }
                    placeholder="Checklist item…"
                    className={cn(
                      "min-w-0 flex-1 bg-transparent text-[11px] outline-none",
                      task.done && "line-through opacity-55",
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => onUpdate({ tasks: tasks.filter((t) => t.id !== task.id) })}
                    className="rounded p-0.5 text-muted-foreground opacity-0 hover:bg-amber-500/20 group-hover:opacity-100"
                  >
                    <XIcon className="size-2.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}

          {photos.length > 0 ? (
            <div className="grid grid-cols-2 gap-1.5 border-t border-amber-400/25 pt-1.5">
              {photos.map((src, idx) => (
                <div
                  key={`${idx}-${src.slice(0, 24)}`}
                  className="group relative overflow-hidden rounded-md border border-amber-400/30 bg-black/15"
                >
                  <img
                    src={src}
                    alt="Note attachment"
                    onClick={() => setLightboxSrc(src)}
                    className="h-20 w-full cursor-pointer object-cover"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      onUpdate({ photos: photos.filter((_, i) => i !== idx) })
                    }
                    className="absolute right-1 top-1 rounded-full bg-black/65 p-0.5 text-white opacity-0 transition-opacity group-hover:opacity-100"
                    title="Remove screenshot"
                  >
                    <XIcon className="size-2.5" />
                  </button>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        {/* Footer tools: + Checklist, Attach screenshot */}
        <div className="flex shrink-0 items-center gap-1 border-t border-amber-400/25 px-2 py-1 pr-5 text-[10px]">
          <button
            type="button"
            onClick={addTask}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
          >
            <PlusIcon className="size-2.5" />
            Checklist
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
            title="Attach screenshot (or paste/drop image)"
          >
            <ImagePlusIcon className="size-2.5" />
            Image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/webp,image/jpeg"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void attachFiles(e.target.files);
              e.target.value = "";
            }}
          />
        </div>

        <div
          onPointerDown={onStartResize}
          className="absolute bottom-0 right-0 z-10 flex size-4 cursor-nwse-resize items-end justify-end p-0.5 text-amber-500/65 hover:text-amber-400"
          title="Drag to resize note"
        >
          <svg viewBox="0 0 10 10" className="size-2.5">
            <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
      </div>

      {lightboxSrc ? (
        <div
          data-canvas-interactive
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-6"
          onClick={() => setLightboxSrc(null)}
        >
          <img
            src={lightboxSrc}
            alt="Full screenshot"
            className="max-h-[88vh] max-w-[90vw] rounded-xl border border-white/20 shadow-2xl"
          />
        </div>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------------
// 3. Per-Thread / Standalone Web Preview Panel
// ---------------------------------------------------------------------------

export function CanvasWebPreviewCard(props: {
  preview: CanvasWebPreview;
  worldX: number;
  worldY: number;
  ownerTitle?: string;
  isDraggingOrResizing: boolean;
  onUpdateUrl: (url: string) => void;
  onDelete: () => void;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
}) {
  const {
    preview,
    worldX,
    worldY,
    ownerTitle,
    isDraggingOrResizing,
    onUpdateUrl,
    onDelete,
    onStartDrag,
    onStartResize,
  } = props;
  const [draftUrl, setDraftUrl] = useState(preview.url);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setDraftUrl(preview.url);
  }, [preview.url]);

  const commitUrl = () => {
    const trimmed = draftUrl.trim();
    if (!trimmed) return;
    const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    onUpdateUrl(normalized);
  };

  return (
    <div
      data-canvas-interactive
      className="absolute z-20 flex flex-col overflow-hidden rounded-xl border border-sky-400/45 bg-card shadow-xl"
      style={{ left: worldX, top: worldY, width: preview.w, height: preview.h }}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        onPointerDown={onStartDrag}
        className="flex h-8 shrink-0 cursor-grab items-center gap-1.5 border-b border-border bg-muted/45 px-2 text-[10.5px] active:cursor-grabbing"
      >
        <GlobeIcon className="size-3 shrink-0 text-sky-400" />
        {ownerTitle ? (
          <span className="max-w-28 shrink-0 truncate font-semibold text-foreground/85">
            {ownerTitle}
          </span>
        ) : null}
        <input
          type="text"
          value={draftUrl}
          onChange={(e) => setDraftUrl(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitUrl();
            }
          }}
          onBlur={commitUrl}
          placeholder="localhost:5173"
          className="h-5 min-w-0 flex-1 rounded border border-border bg-background px-1.5 font-mono text-[10px] outline-none focus:border-sky-400"
        />
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => {
            commitUrl();
            setReloadNonce((n) => n + 1);
          }}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Reload preview"
        >
          <RefreshCwIcon className="size-3" />
        </button>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onDelete}
          className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground"
          title="Close preview"
        >
          <XIcon className="size-3" />
        </button>
      </div>
      <div className="relative flex-1 bg-white">
        {preview.url ? (
          <iframe
            key={`${preview.url}#${reloadNonce}`}
            src={preview.url}
            title={ownerTitle ? `Web preview · ${ownerTitle}` : `Web preview ${preview.url}`}
            sandbox="allow-scripts allow-forms allow-same-origin"
            className={cn(
              "h-full w-full border-0",
              isDraggingOrResizing && "pointer-events-none",
            )}
          />
        ) : (
          <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-slate-500">
            Enter a loopback URL (e.g. localhost:5173) and press Enter.
          </div>
        )}
      </div>
      <div
        onPointerDown={onStartResize}
        className="absolute bottom-0 right-0 z-20 flex size-4 cursor-nwse-resize items-end justify-end p-0.5 text-sky-400/70 hover:text-sky-400"
        title="Drag to resize preview"
      >
        <svg viewBox="0 0 10 10" className="size-2.5">
          <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        </svg>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// 4. Per-Thread Pinned Panels (Session Output, Git Changes, Browser, Device)
// ---------------------------------------------------------------------------

export function CanvasThreadSessionOutputBody({ thread }: { thread: CustomThreadItem }) {
  const ref = useMemo(
    () =>
      thread.isDemo
        ? null
        : scopeThreadRef(EnvironmentId.make(thread.environmentId), thread.id as ThreadId),
    [thread.isDemo, thread.environmentId, thread.id],
  );
  const loaded = useThreadProjection(ref);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const outputText = useMemo(() => {
    if (thread.isDemo) return "Demo thread — live session output appears for real threads.";
    const items = loaded?.projection?.visibleTurnItems;
    if (!items || items.length === 0) return "Waiting for session output…";
    const lines: string[] = [];
    for (const entry of items.slice(-80)) {
      const item = entry.item as Record<string, unknown>;
      const kind = item.type;
      if (kind === "command_execution") {
        const cmd = typeof item.input === "string" ? item.input : "";
        const out =
          typeof item.output === "string"
            ? item.output.slice(-3000)
            : item.outputOmitted
              ? "[output omitted]"
              : "";
        lines.push(`$ ${cmd}${out ? `\n${out}` : ""}`);
      } else if (kind === "file_change") {
        const fname = typeof item.fileName === "string" ? item.fileName : "Files changed";
        const add = typeof item.additions === "number" ? ` +${item.additions}` : "";
        const del = typeof item.deletions === "number" ? ` -${item.deletions}` : "";
        lines.push(`∆ ${fname}${add}${del}`);
      } else if (kind === "assistant_message" && typeof item.text === "string" && item.text.trim()) {
        lines.push(item.text.trim());
      }
    }
    return lines.join("\n\n").slice(-20000) || "Waiting for session output…";
  }, [thread.isDemo, loaded]);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [outputText]);

  return (
    <div
      ref={scrollRef}
      className="h-full overflow-y-auto bg-background/80 p-2.5 font-mono text-[10.5px] leading-relaxed text-foreground/90 whitespace-pre-wrap break-words [scrollbar-width:thin]"
    >
      {outputText}
    </div>
  );
}

function CanvasThreadGitBody({ thread }: { thread: CustomThreadItem }) {
  const cwd = thread.cwd ?? null;
  const statusAtom = useMemo(
    () =>
      !thread.isDemo && cwd
        ? vcsEnvironment.status({
            environmentId: EnvironmentId.make(thread.environmentId),
            input: { cwd, omitWorkingTreeFiles: false },
          })
        : null,
    [thread.isDemo, thread.environmentId, cwd],
  );
  const fallbackAtom = useMemo(
    () =>
      vcsEnvironment.status({
        environmentId: EnvironmentId.make(thread.environmentId),
        input: { cwd: cwd ?? ".", omitWorkingTreeFiles: false },
      }),
    [thread.environmentId, cwd],
  );
  const res = useAtomValue(statusAtom ?? fallbackAtom);

  if (!cwd) {
    return (
      <div className="p-3 text-[11px] text-muted-foreground">
        No workspace folder associated with this thread.
      </div>
    );
  }
  if (!AsyncResult.isSuccess(res)) {
    return (
      <div className="p-3 text-[11px] text-muted-foreground">
        {AsyncResult.isFailure(res) ? "Unable to load Git status." : "Loading Git status…"}
      </div>
    );
  }
  const data = res.value;
  if (!data.isRepo) {
    return <div className="p-3 text-[11px] text-muted-foreground">Not a Git repository.</div>;
  }
  const files = data.workingTree.files;
  return (
    <div className="flex h-full flex-col overflow-y-auto p-2.5 text-[11px] [scrollbar-width:thin]">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] font-semibold">
          <GitBranchIcon className="size-3 text-sky-400" />
          {data.refName ?? "Detached HEAD"}
        </span>
        {data.aheadCount > 0 ? (
          <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9.5px] text-emerald-400">
            ↑{data.aheadCount}
          </span>
        ) : null}
        {data.behindCount > 0 ? (
          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9.5px] text-amber-400">
            ↓{data.behindCount}
          </span>
        ) : null}
        {data.pr ? (
          <a
            href={data.pr.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-0.5 rounded bg-violet-500/15 px-1.5 py-0.5 text-[9.5px] font-medium text-violet-300 hover:underline"
          >
            <GitPullRequestIcon className="size-2.5" />#{data.pr.number}
            <ExternalLinkIcon className="size-2.5" />
          </a>
        ) : null}
      </div>
      {files.length === 0 ? (
        <div className="text-muted-foreground">Working tree clean.</div>
      ) : (
        <div className="space-y-1">
          {files.slice(0, 40).map((f) => (
            <div
              key={f.path}
              className="flex items-center justify-between gap-2 rounded bg-muted/35 px-2 py-1 font-mono text-[10px]"
            >
              <span className="truncate text-foreground/90">{f.path}</span>
              <span className="shrink-0">
                <span className="text-emerald-400">+{f.insertions}</span>{" "}
                <span className="text-rose-400">-{f.deletions}</span>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function CanvasThreadBrowserBody({ thread }: { thread: CustomThreadItem }) {
  const allPreviews = useActivePreviewSessions();
  const threadPreview = allPreviews[`${thread.environmentId}:${thread.id}`];
  const tabs = useMemo(() => {
    if (!threadPreview) return [];
    return Object.values(threadPreview.sessions).filter(
      (tab) =>
        !threadPreview.suppressedTabIds.has(tab.tabId) &&
        !threadPreview.closingTabIds.has(tab.tabId),
    );
  }, [threadPreview]);

  const [selectedTabId, setSelectedTabId] = useState<string | null>(null);
  const activeTab =
    tabs.find((t) => t.tabId === selectedTabId) ??
    tabs.find((t) => t.tabId === threadPreview?.activeTabId) ??
    tabs[0] ??
    null;

  if (!activeTab) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-muted-foreground">
        No active T3 browser tab attached to this thread.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {tabs.length > 1 ? (
        <div className="flex items-center gap-1.5 border-b border-border bg-muted/30 px-2 py-1 text-[10px]">
          <select
            value={activeTab.tabId}
            onChange={(e) => setSelectedTabId(e.target.value)}
            className="h-5 flex-1 rounded border border-border bg-background px-1.5 text-[10px] outline-none"
          >
            {tabs.map((t) => {
              const label =
                t.navStatus._tag === "Success" || t.navStatus._tag === "Loading"
                  ? t.navStatus.title || t.navStatus.url || t.tabId
                  : t.tabId;
              return (
                <option key={t.tabId} value={t.tabId}>
                  {label}
                </option>
              );
            })}
          </select>
          <span className="text-muted-foreground">Live</span>
        </div>
      ) : null}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        <ServerBrowserSurface
          environmentId={EnvironmentId.make(thread.environmentId)}
          threadId={thread.id}
          tabId={activeTab.tabId}
          visible={true}
          followSize={false}
          className="h-full w-full"
        />
      </div>
    </div>
  );
}

function CanvasThreadDeviceBody({ thread }: { thread: CustomThreadItem }) {
  const envId = EnvironmentId.make(thread.environmentId);
  const { state } = useDeviceState(thread.isDemo ? null : envId);
  const sessions = useMemo(
    () =>
      state.sessions
        .filter((s) => s.threadId === thread.id)
        .map((s) => {
          const d = state.devices.find(
            (dev) => dev.id === s.deviceId && dev.hostId === s.hostId,
          );
          const host = state.hosts.find((h) => h.id === s.hostId);
          return d
            ? {
                key: `${s.hostId}:${s.deviceId}`,
                hostId: s.hostId,
                deviceId: d.id,
                name: d.name,
                platform: d.platform as DevicePlatform,
                serveSimOnly: host?.kind === "simlock",
              }
            : null;
        })
        .filter((x): x is NonNullable<typeof x> => x !== null),
    [state, thread.id],
  );

  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const current = sessions.find((s) => s.key === selectedKey) ?? sessions[0] ?? null;

  if (!current) {
    return (
      <div className="flex h-full items-center justify-center p-4 text-center text-[11px] text-muted-foreground">
        No active device session attached to this thread.
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col">
      {sessions.length > 1 ? (
        <div className="flex items-center gap-1.5 border-b border-border bg-muted/30 px-2 py-1 text-[10px]">
          <select
            value={current.key}
            onChange={(e) => setSelectedKey(e.target.value)}
            className="h-5 flex-1 rounded border border-border bg-background px-1.5 text-[10px] outline-none"
          >
            {sessions.map((s) => (
              <option key={s.key} value={s.key}>
                {s.name} ({s.platform})
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="relative min-h-0 flex-1 overflow-hidden bg-black">
        <DeviceStreamView
          environmentId={envId}
          platform={current.platform}
          deviceId={current.deviceId}
          deviceName={current.name}
          hostId={current.hostId}
          visible={true}
          allowPhoneView={false}
          serveSimOnly={current.serveSimOnly}
        />
      </div>
    </div>
  );
}

export function CanvasPinnedPanelCard(props: {
  panel: CanvasPinnedPanel;
  thread: CustomThreadItem;
  worldX: number;
  worldY: number;
  onStartDrag: (e: React.PointerEvent) => void;
  onStartResize: (e: React.PointerEvent) => void;
  onClose: () => void;
}) {
  const { panel, thread, worldX, worldY, onStartDrag, onStartResize, onClose } = props;
  const [expanded, setExpanded] = useState(false);

  const meta =
    panel.kind === "session"
      ? {
          title: "Session output",
          icon: <TerminalIcon className="size-3.5 text-violet-400" />,
          border: "border-violet-400/45",
        }
      : panel.kind === "git"
        ? {
            title: "Git changes",
            icon: <FileDiffIcon className="size-3.5 text-sky-400" />,
            border: "border-sky-400/45",
          }
        : panel.kind === "browser"
          ? {
              title: "Browser view",
              icon: <GlobeIcon className="size-3.5 text-emerald-400" />,
              border: "border-emerald-400/45",
            }
          : {
              title: "Device view",
              icon: <SmartphoneIcon className="size-3.5 text-emerald-400" />,
              border: "border-emerald-400/45",
            };

  const cardInner = (
    <div
      data-canvas-interactive
      className={cn(
        "flex h-full w-full flex-col overflow-hidden rounded-xl border bg-popover/98 shadow-2xl backdrop-blur",
        meta.border,
      )}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        onPointerDown={expanded ? undefined : onStartDrag}
        className={cn(
          "flex h-8 shrink-0 items-center justify-between gap-2 border-b border-border bg-muted/35 px-2.5 text-[11px]",
          !expanded && "cursor-grab active:cursor-grabbing",
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5 font-semibold">
          {meta.icon}
          <span className="shrink-0">{meta.title}</span>
          <span className="truncate font-normal text-muted-foreground">· {thread.title}</span>
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          <PinIcon className="size-3 text-primary/80" />
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => setExpanded((v) => !v)}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title={expanded ? "Restore to canvas" : "Expand panel"}
          >
            {expanded ? (
              <Minimize2Icon className="size-3" />
            ) : (
              <Maximize2Icon className="size-3" />
            )}
          </button>
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
            className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            title="Close panel"
          >
            <XIcon className="size-3" />
          </button>
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden">
        {panel.kind === "session" ? (
          <CanvasThreadSessionOutputBody thread={thread} />
        ) : panel.kind === "git" ? (
          <CanvasThreadGitBody thread={thread} />
        ) : panel.kind === "browser" ? (
          <CanvasThreadBrowserBody thread={thread} />
        ) : (
          <CanvasThreadDeviceBody thread={thread} />
        )}
      </div>

      {!expanded ? (
        <div
          onPointerDown={onStartResize}
          className="absolute bottom-0 right-0 z-20 flex size-4 cursor-nwse-resize items-end justify-end p-0.5 text-muted-foreground hover:text-foreground"
          title="Drag to resize panel"
        >
          <svg viewBox="0 0 10 10" className="size-2.5">
            <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
          </svg>
        </div>
      ) : null}
    </div>
  );

  if (expanded) {
    return (
      <div
        data-canvas-interactive
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2 backdrop-blur-[2px] sm:p-6"
        onPointerDown={(e) => {
          if (e.target === e.currentTarget) setExpanded(false);
        }}
      >
        <div className="h-[92dvh] w-[96vw] max-w-5xl sm:h-[78vh] sm:w-[82vw]">{cardInner}</div>
      </div>
    );
  }

  return (
    <div
      data-canvas-interactive
      className="absolute z-20"
      style={{ left: worldX, top: worldY, width: panel.w, height: panel.h }}
    >
      {cardInner}
    </div>
  );
}

// ---------------------------------------------------------------------------
// 5. Lightweight Per-Card Context % Badge (subscribes only when enabled)
// ---------------------------------------------------------------------------

export function CanvasCardContextBadge({ thread }: { thread: CustomThreadItem }) {
  const ref = useMemo(
    () =>
      thread.isDemo
        ? null
        : scopeThreadRef(EnvironmentId.make(thread.environmentId), thread.id as ThreadId),
    [thread.isDemo, thread.environmentId, thread.id],
  );
  const loaded = useThreadProjection(ref);

  const pct = useMemo(() => {
    const proj = loaded?.projection;
    if (!proj) return null;
    const pt =
      proj.providerThreads.find((t) => t.id === proj.thread.activeProviderThreadId) ??
      proj.providerThreads.at(-1);
    const u = pt?.contextUsage;
    if (!u || !Number.isFinite(u.usedTokens) || !(u.maxTokens && u.maxTokens > 0)) return null;
    return Math.min(100, Math.max(0, Math.round((100 * u.usedTokens) / u.maxTokens)));
  }, [loaded]);

  if (pct === null) return null;
  return (
    <span
      className={cn(
        "rounded px-1 py-0 font-mono text-[9px] font-semibold",
        pct >= 85
          ? "bg-rose-500/18 text-rose-400"
          : pct >= 65
            ? "bg-amber-500/18 text-amber-400"
            : "bg-muted text-muted-foreground",
      )}
      title={`Context window ${pct}% used`}
    >
      {pct}%
    </span>
  );
}

// ---------------------------------------------------------------------------
// 6. Opt-In Per-Host GPU Monitor (t3-grid resources.js parity, read-only)
// ---------------------------------------------------------------------------

const GPU_COMMANDS: Record<"linux" | "darwin" | "windows", string> = {
  darwin: `/usr/sbin/ioreg -r -d 1 -c IOAccelerator | /usr/bin/awk -F '"Device Utilization %"=' 'NF>1 {print "FLEET_GPU=" int($2)} END {print "FLEET_END"}'`,
  linux: `/bin/sh -c 'if command -v nvidia-smi >/dev/null; then nvidia-smi --query-gpu=utilization.gpu --format=csv,noheader,nounits; else for f in /sys/class/drm/card*/device/gpu_busy_percent; do if [ -r "$f" ]; then cat "$f"; fi; done; fi' | /usr/bin/awk '/^[0-9]+$/ {print "FLEET_GPU=" $1} END {print "FLEET_END"}'`,
  windows: `powershell.exe -NoProfile -NonInteractive -Command "Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine | Select-Object Name,UtilizationPercentage | ConvertTo-Csv -NoTypeInformation; Write-Output FLEET_END"`,
};

function parseGpuSample(data: string): number | null | undefined {
  const values: number[] = [];
  const engines = new Map<string, number>();
  // eslint-disable-next-line no-control-regex
  const clean = data.replace(/\x1b\[[0-?]*[ -/]*[@-~]/g, "");
  for (const line of clean.split(/[\r\n]+/)) {
    const trimmed = line.trim();
    const match = trimmed.match(/^FLEET_GPU=(\d{1,3})$/);
    if (match && Number(match[1]) <= 100) values.push(Number(match[1]));
    const win = trimmed.match(
      /^"pid_\d+_(luid_[^"]+_phys_\d+_eng_\d+)_engtype_[^"]+","(\d+)"$/i,
    );
    if (win && win[1]) {
      engines.set(win[1], (engines.get(win[1]) ?? 0) + Number(win[2]));
    }
    if (trimmed === "FLEET_END") {
      return values.length || engines.size
        ? Math.min(100, Math.max(...values, ...engines.values()))
        : null;
    }
  }
  return undefined;
}

export function useOptInGpuMonitor(
  environmentId: EnvironmentId,
  enabled: boolean,
  cwd = "/",
): { percent: number | null; status: string | null } {
  const [state, setState] = useState<{ percent: number | null; status: string | null }>({
    percent: null,
    status: null,
  });

  useEffect(() => {
    if (!enabled) {
      setState({ percent: null, status: null });
      return;
    }
    let cancelled = false;
    const nonce = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const threadId = `fleet-gpu-${nonce}` as ThreadId;
    const terminalId = `gpu-${nonce.slice(-8)}`;
    const os: "linux" | "darwin" | "windows" = navigator.platform.toLowerCase().includes("mac")
      ? "darwin"
      : navigator.platform.toLowerCase().includes("win")
        ? "windows"
        : "linux";

    let timer: number | null = null;
    let offset = 0;
    let unsub: (() => void) | null = null;

    const atom = terminalEnvironment.attach({
      environmentId,
      input: { threadId, terminalId, cwd, cols: 100, rows: 12, restartIfNotRunning: true },
    });

    setState({ percent: null, status: "Sampling GPU…" });

    const runProbe = async () => {
      if (cancelled) return;
      const cur = appAtomRegistry.get(atom);
      offset = AsyncResult.isSuccess(cur) ? cur.value.output.nextOffset : 0;
      await runAtomCommand(
        appAtomRegistry,
        terminalEnvironment.write,
        {
          environmentId,
          input: { threadId, terminalId, data: ` ${GPU_COMMANDS[os]}\r` },
        },
        { reportFailure: false },
      );
    };

    unsub = appAtomRegistry.subscribe(atom, () => {
      if (cancelled) return;
      const cur = appAtomRegistry.get(atom);
      if (!AsyncResult.isSuccess(cur)) return;
      const chunks = cur.value.output.chunks;
      const slice = chunks
        .filter((c) => c.startOffset + c.data.length > offset)
        .map((c) => c.data.slice(Math.max(0, offset - c.startOffset)))
        .join("");
      const parsed = parseGpuSample(slice);
      if (parsed === undefined) return;
      offset = cur.value.output.nextOffset;
      setState(
        parsed === null
          ? { percent: null, status: "No GPU counter" }
          : { percent: parsed, status: null },
      );
    });

    const bootTimer = window.setTimeout(() => {
      void runProbe();
      timer = window.setInterval(() => void runProbe(), 10_000);
    }, 900);

    return () => {
      cancelled = true;
      window.clearTimeout(bootTimer);
      if (timer !== null) window.clearInterval(timer);
      unsub?.();
      void runAtomCommand(
        appAtomRegistry,
        terminalEnvironment.close,
        {
          environmentId,
          input: { threadId, terminalId, deleteHistory: true },
        },
        { reportFailure: false },
      );
    };
  }, [environmentId, enabled, cwd]);

  return state;
}
