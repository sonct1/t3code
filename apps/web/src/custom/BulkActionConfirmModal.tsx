import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { ArchiveIcon, CheckCircle2Icon, MonitorIcon, XIcon } from "lucide-react";

import { useThreadActions } from "../hooks/useThreadActions";
import type { BulkEligibilityResult } from "./filterUtils";
import type { CustomThreadItem } from "./types";

interface BulkActionConfirmModalProps {
  action: "settle" | "archive" | null;
  result: BulkEligibilityResult | null;
  onClose: () => void;
  onComplete: (summary: string) => void;
}

const BATCH_SIZE = 5;

function formatAge(ms: number): string {
  const diff = Math.max(0, Date.now() - ms);
  const hrs = Math.floor(diff / 3_600_000);
  if (hrs < 1) return `${Math.max(1, Math.floor(diff / 60_000))}m`;
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

export function BulkActionConfirmModal({
  action,
  result,
  onClose,
  onComplete,
}: BulkActionConfirmModalProps) {
  const { settleThread, archiveThread } = useThreadActions();
  const [checkedKeys, setCheckedKeys] = useState<Set<string>>(new Set());
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  useEffect(() => {
    if (!action || !result) return;
    setCheckedKeys(new Set(result.eligible.map((t) => t.key)));
    setRunning(false);
    setProgress(null);
  }, [action, result]);

  useEffect(() => {
    if (!action) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [action, running, onClose]);

  if (!action || !result) return null;

  const eligible = result.eligible;
  const selectedThreads = eligible.filter((t) => checkedKeys.has(t.key));
  const verb = action === "settle" ? "Settle" : "Archive";
  const verbPast = action === "settle" ? "Settled" : "Archived";

  const skippedParts: string[] = [];
  if (result.skippedPinned > 0) skippedParts.push(`${result.skippedPinned} pinned`);
  if (result.skippedWorking > 0) skippedParts.push(`${result.skippedWorking} working`);
  if (result.skippedAlready > 0) {
    skippedParts.push(
      `${result.skippedAlready} already ${action === "settle" ? "settled/archived" : "archived"}`,
    );
  }

  const toggleKey = (key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runBulk = async () => {
    if (running || selectedThreads.length === 0) return;
    setRunning(true);
    const total = selectedThreads.length;
    let done = 0;
    let failed = 0;
    setProgress({ done: 0, total });

    for (let i = 0; i < selectedThreads.length; i += BATCH_SIZE) {
      const batch = selectedThreads.slice(i, i + BATCH_SIZE);
      await Promise.all(
        batch.map(async (t: CustomThreadItem) => {
          if (t.isDemo) {
            done++;
            return;
          }
          try {
            const ref = scopeThreadRef(t.environmentId as EnvironmentId, t.id as ThreadId);
            if (action === "settle") {
              await settleThread(ref);
            } else {
              await archiveThread(ref);
            }
          } catch {
            failed++;
          } finally {
            done++;
          }
        }),
      );
      setProgress({ done, total });
    }

    setRunning(false);
    const okCount = total - failed;
    const summary =
      failed > 0
        ? `${verbPast} ${okCount} threads (${failed} failed)`
        : `${verbPast} ${okCount} ${okCount === 1 ? "thread" : "threads"}`;
    onComplete(summary);
    onClose();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!running) onClose();
      }}
    >
      <div
        className="flex max-h-[82vh] w-full max-w-lg flex-col rounded-xl border border-border bg-popover text-popover-foreground shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-border/60 px-4 py-3">
          <div className="flex items-center gap-2">
            {action === "settle" ? (
              <CheckCircle2Icon className="size-4 text-primary" />
            ) : (
              <ArchiveIcon className="size-4 text-amber-500" />
            )}
            <h3 className="text-xs font-semibold">
              {verb} {selectedThreads.length} {selectedThreads.length === 1 ? "thread" : "threads"}
            </h3>
          </div>
          <button
            type="button"
            disabled={running}
            onClick={onClose}
            className="rounded p-0.5 text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-40"
          >
            <XIcon className="size-4" />
          </button>
        </div>

        <div className="border-b border-border/50 bg-muted/25 px-4 py-2 text-[11px] text-muted-foreground">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span>
              {eligible.length} eligible
              {skippedParts.length > 0 ? ` · skipping ${skippedParts.join(", ")}` : ""}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={running}
                onClick={() => setCheckedKeys(new Set(eligible.map((t) => t.key)))}
                className="text-primary hover:underline disabled:opacity-40"
              >
                All
              </button>
              <button
                type="button"
                disabled={running}
                onClick={() => setCheckedKeys(new Set())}
                className="text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                None
              </button>
            </div>
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {eligible.length === 0 ? (
            <div className="py-6 text-center text-xs text-muted-foreground">
              No eligible threads to {action}.
            </div>
          ) : (
            eligible.map((t) => {
              const checked = checkedKeys.has(t.key);
              return (
                <label
                  key={t.key}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-[11.5px] hover:bg-accent/60"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={running}
                    onChange={() => toggleKey(t.key)}
                    className="size-3.5 rounded accent-primary"
                  />
                  <span className="min-w-0 flex-1 truncate font-medium">{t.title}</span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">
                    <MonitorIcon className="size-2.5 opacity-70" />
                    {t.environmentLabel}
                  </span>
                  <span className="w-8 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">
                    {formatAge(t.updatedAtMs)}
                  </span>
                </label>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-border/60 px-4 py-3">
          <span className="text-[11px] text-muted-foreground">
            {progress
              ? `${verb === "Settle" ? "Settling" : "Archiving"} ${progress.done} / ${progress.total}…`
              : "Pinned & working threads are always protected."}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={running}
              onClick={onClose}
              className="rounded-md border border-border px-3 py-1 text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={running || selectedThreads.length === 0}
              onClick={() => void runBulk()}
              className="rounded-md bg-primary px-3 py-1 text-[11px] font-medium text-primary-foreground hover:opacity-90 disabled:opacity-40"
            >
              {running ? "Working…" : `${verb} ${selectedThreads.length}`}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
