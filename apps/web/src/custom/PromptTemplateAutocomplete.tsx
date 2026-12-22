import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";

import {
  composerTargetKey,
  type DraftId,
  useComposerDraftStore,
} from "../composerDraftStore";
import { cn } from "../lib/utils";
import {
  expandPromptTemplate,
  PRESET_PROMPT_TEMPLATES,
  type PromptTemplate,
} from "./promptTemplates";
import { routeSegments } from "./threadRoute";
import { useCustomWorkspaceStore } from "./workspaceStore";

function parseComposerTarget(pathname: string): ScopedThreadRef | DraftId | null {
  const parts = routeSegments(pathname);
  if (parts.length === 2 && parts[0] === "draft" && parts[1]) {
    return parts[1] as DraftId;
  }
  if (
    parts.length === 2 &&
    parts[0] &&
    parts[1] &&
    parts[0] !== "draft" &&
    parts[0] !== "settings" &&
    parts[0] !== "projects"
  ) {
    return scopeThreadRef(parts[0] as EnvironmentId, parts[1] as ThreadId);
  }
  return null;
}

interface TriggerMatch {
  readonly query: string;
  readonly rawArgs: string;
  readonly fullToken: string;
}

/**
 * Matches `::` trigger at start of prompt or after whitespace (never collides with `/` provider commands or `std::vec`):
 * - `::` -> show all templates
 * - `::rev` -> filter templates matching "rev"
 * - `::review "API compatibility"` -> match exact template `review` with live argument preview
 * Works both at the start of the composer and mid-sentence.
 */
function parseTriggerMatch(prompt: string): TriggerMatch | null {
  const m = /(?:^|[\s])(::([a-zA-Z0-9._-]*)(?:[ \t]+([^\n]*))?)$/.exec(prompt);
  if (!m || !m[1]) return null;
  const fullToken = m[1];
  const query = (m[2] ?? "").toLowerCase();
  const rawArgs = m[3] ?? "";
  return { query, rawArgs, fullToken };
}

/**
 * Floating inline autocomplete above the T3 Code composer for Prompt Templates
 * triggered via `::` (`::` to browse, `::name [args]` + Tab to expand).
 * Leaves `/` completely untouched for native T3 Code & provider slash commands.
 */
export function PromptTemplateAutocomplete() {
  const location = useLocation();
  const activeSurface = useCustomWorkspaceStore((s) => s.activeSurface);
  const modalOpen = useCustomWorkspaceStore((s) => s.promptTemplatesModalOpen);
  const customTemplates = useCustomWorkspaceStore((s) => s.promptTemplates);
  const hidePresets = useCustomWorkspaceStore((s) => s.hidePresetPromptTemplates);
  const openModal = useCustomWorkspaceStore((s) => s.openPromptTemplatesModal);

  const target = useMemo(() => parseComposerTarget(location.pathname), [location.pathname]);
  const prompt = useComposerDraftStore((s) =>
    target ? (s.draftsByThreadKey[composerTargetKey(target)]?.prompt ?? "") : "",
  );

  const [dismissedToken, setDismissedToken] = useState<string | null>(null);
  const [selectedIdx, setSelectedIdx] = useState(0);

  const allTemplates = useMemo<readonly PromptTemplate[]>(() => {
    const customNames = new Set(customTemplates.map((t) => t.name));
    const presets = hidePresets
      ? []
      : PRESET_PROMPT_TEMPLATES.filter((p) => !customNames.has(p.name));
    return [...customTemplates, ...presets];
  }, [customTemplates, hidePresets]);

  const match = useMemo(() => {
    if (!target || modalOpen) return null;
    if (activeSurface.kind !== "chat" && activeSurface.kind !== "canvas") return null;
    return parseTriggerMatch(prompt);
  }, [target, modalOpen, activeSurface.kind, prompt]);

  const candidates = useMemo<readonly PromptTemplate[]>(() => {
    if (!match) return [];
    const q = match.query;
    if (!q) {
      return allTemplates.slice(0, 8);
    }

    // When args are present, only match exact template name
    if (match.rawArgs.length > 0) {
      return allTemplates.filter((t) => t.name === q);
    }

    // Prefix matches first, then substring matches
    const exactOrPrefix = allTemplates.filter((t) => t.name.startsWith(q));
    const others = allTemplates.filter(
      (t) =>
        !t.name.startsWith(q) &&
        (t.name.includes(q) ||
          t.description.toLowerCase().includes(q) ||
          t.tags.some((tag) => tag.toLowerCase().includes(q))),
    );
    return [...exactOrPrefix, ...others].slice(0, 8);
  }, [match, allTemplates]);

  useEffect(() => {
    setSelectedIdx(0);
    if (!match || match.fullToken !== dismissedToken) {
      setDismissedToken(null);
    }
  }, [match?.fullToken]);

  const visible = Boolean(
    target && match && candidates.length > 0 && dismissedToken !== match.fullToken,
  );

  const applyTemplate = useCallback(
    (tpl: PromptTemplate) => {
      if (!target || !match) return;
      const store = useComposerDraftStore.getState();
      const cur = store.draftsByThreadKey[composerTargetKey(target)]?.prompt ?? "";
      const expanded = expandPromptTemplate(tpl.body, match.rawArgs);
      const nextPrompt = cur.endsWith(match.fullToken)
        ? `${cur.slice(0, cur.length - match.fullToken.length)}${expanded}`
        : `${cur}${expanded}`;
      store.setPrompt(target, nextPrompt);
      setDismissedToken(null);
    },
    [target, match],
  );

  useEffect(() => {
    if (!visible) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Tab" && !e.shiftKey && !e.altKey && !e.ctrlKey && !e.metaKey) {
        const chosen = candidates[selectedIdx] ?? candidates[0];
        if (!chosen) return;
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        applyTemplate(chosen);
      } else if (e.key === "ArrowDown" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (candidates.length > 1) {
          e.preventDefault();
          e.stopPropagation();
          setSelectedIdx((i) => (i + 1) % candidates.length);
        }
      } else if (e.key === "ArrowUp" && !e.altKey && !e.ctrlKey && !e.metaKey) {
        if (candidates.length > 1) {
          e.preventDefault();
          e.stopPropagation();
          setSelectedIdx((i) => (i - 1 + candidates.length) % candidates.length);
        }
      } else if (e.key === "Escape") {
        setDismissedToken(match?.fullToken ?? null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [visible, candidates, selectedIdx, applyTemplate, match?.fullToken]);

  if (!visible || !match) return null;

  const trigger = document.querySelector<HTMLElement>(".group\\/model-trigger");
  const rect = trigger?.getBoundingClientRect() ?? null;
  const style: CSSProperties = rect
    ? {
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 460)),
        bottom: Math.max(8, window.innerHeight - rect.top + 10),
      }
    : {
        left: Math.max(8, Math.round((window.innerWidth - 440) / 2)),
        bottom: 76,
      };

  const activeCandidate = candidates[selectedIdx] ?? candidates[0];
  const previewText =
    activeCandidate && match.rawArgs.length > 0
      ? expandPromptTemplate(activeCandidate.body, match.rawArgs)
      : null;

  return createPortal(
    <div
      style={style}
      className="fixed z-[192] w-[min(28rem,calc(100vw-16px))] overflow-hidden rounded-xl border border-border bg-popover/98 text-xs text-popover-foreground shadow-2xl backdrop-blur-md"
    >
      <div className="flex items-center justify-between border-b border-border/70 px-2.5 py-1.5 text-2xs text-muted-foreground">
        <span>
          Prompt Templates{" "}
          <kbd className="rounded border border-border px-1 font-mono text-3xs">Tab</kbd> expand
        </span>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            openModal();
          }}
          className="font-medium text-primary hover:underline"
        >
          Manage (Alt+P)
        </button>
      </div>

      <div className="max-h-56 overflow-y-auto p-1">
        {candidates.map((tpl, idx) => (
          <button
            key={tpl.id}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              applyTemplate(tpl);
            }}
            className={cn(
              "flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left transition-colors",
              idx === selectedIdx
                ? "bg-primary/15 text-foreground"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
            )}
          >
            <span
              className="mt-1 size-2 shrink-0 rounded-full"
              style={{ backgroundColor: tpl.color ?? "#38bdf8" }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <code className="font-mono text-xs font-semibold text-foreground">::{tpl.name}</code>
                {tpl.argumentHint ? (
                  <span className="truncate font-mono text-2xs text-muted-foreground">
                    {tpl.argumentHint}
                  </span>
                ) : null}
              </div>
              <p className="truncate text-2xs text-muted-foreground">{tpl.description}</p>
            </div>
          </button>
        ))}
      </div>

      {previewText ? (
        <div className="border-t border-border/70 bg-muted/40 px-2.5 py-2">
          <div className="mb-0.5 text-3xs font-medium text-muted-foreground">Expanded preview</div>
          <p className="line-clamp-3 whitespace-pre-wrap font-mono text-2xs text-foreground">
            {previewText}
          </p>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
