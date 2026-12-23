import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation } from "@tanstack/react-router";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ScopedThreadRef, ThreadId } from "@t3tools/contracts";
import {
  BookMarkedIcon,
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  EyeIcon,
  EyeOffIcon,
  PencilIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  Trash2Icon,
  UploadIcon,
  XIcon,
} from "lucide-react";

import {
  composerTargetKey,
  type DraftId,
  useComposerDraftStore,
} from "../composerDraftStore";
import { cn } from "../lib/utils";
import {
  deriveTemplateDescription,
  expandPromptTemplate,
  parseMarkdownTemplate,
  PRESET_PROMPT_TEMPLATES,
  PROMPT_TEMPLATE_COLORS,
  sanitizeTemplateName,
  serializeMarkdownTemplate,
  templateHasPlaceholders,
  type PromptTemplate,
} from "./promptTemplates";
import { useTemplateSyncStatus } from "./usePromptTemplateSync";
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

const VARIABLE_SNIPPETS = ["$1", "$2", "$@", "${1:-default}", "${@:-default}", "${@:2}"] as const;

export function PromptTemplatesModal() {
  const location = useLocation();
  const isOpen = useCustomWorkspaceStore((s) => s.promptTemplatesModalOpen);
  const closeModal = useCustomWorkspaceStore((s) => s.closePromptTemplatesModal);
  const syncLabel = useTemplateSyncStatus((s) => s.label);
  const editingSource = useRef<PromptTemplate | null>(null);
  const customTemplates = useCustomWorkspaceStore((s) => s.promptTemplates);
  const hidePresets = useCustomWorkspaceStore((s) => s.hidePresetPromptTemplates);
  const setHidePresets = useCustomWorkspaceStore((s) => s.setHidePresetPromptTemplates);
  const saveTemplate = useCustomWorkspaceStore((s) => s.savePromptTemplate);
  const deleteTemplate = useCustomWorkspaceStore((s) => s.deletePromptTemplate);
  const importTemplates = useCustomWorkspaceStore((s) => s.importPromptTemplates);

  const activeTarget = useMemo(() => parseComposerTarget(location.pathname), [location.pathname]);

  const [query, setQuery] = useState("");
  const [activeTag, setActiveTag] = useState<string>("all");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Argument prompt drawer when clicking a template with $1/$@ placeholders
  const [argTemplate, setArgTemplate] = useState<PromptTemplate | null>(null);
  const [argInput, setArgInput] = useState("");

  // Create / Edit view
  const [editing, setEditing] = useState<boolean>(false);
  const [editId, setEditId] = useState<string | undefined>(undefined);
  const [editName, setEditName] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editArgHint, setEditArgHint] = useState("");
  const [editTags, setEditTags] = useState("");
  const [editColor, setEditColor] = useState<string>(PROMPT_TEMPLATE_COLORS[0]);
  const [editBody, setEditBody] = useState("");

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setArgTemplate(null);
    setArgInput("");
  }, [isOpen]);

  // Combine custom templates (taking precedence by name) + presets
  const allTemplates = useMemo(() => {
    const customNames = new Set(customTemplates.map((t) => t.name));
    const presets = hidePresets
      ? []
      : PRESET_PROMPT_TEMPLATES.filter((p) => !customNames.has(p.name));
    return [...customTemplates, ...presets];
  }, [customTemplates, hidePresets]);

  const availableTags = useMemo(() => {
    const set = new Set<string>();
    for (const tpl of allTemplates) {
      for (const tag of tpl.tags) set.add(tag);
    }
    return Array.from(set).sort();
  }, [allTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = query.trim().toLowerCase().replace(/^[:/]+/, "");
    return allTemplates.filter((tpl) => {
      if (activeTag === "custom" && tpl.isPreset) return false;
      if (activeTag !== "all" && activeTag !== "custom" && !tpl.tags.includes(activeTag)) {
        return false;
      }
      if (!q) return true;
      return (
        tpl.name.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.body.toLowerCase().includes(q) ||
        tpl.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allTemplates, activeTag, query]);

  if (!isOpen) return null;

  const insertExpanded = (text: string) => {
    if (activeTarget) {
      const store = useComposerDraftStore.getState();
      const existing = store.draftsByThreadKey[composerTargetKey(activeTarget)]?.prompt ?? "";
      const trimmed = existing.trimEnd();
      const nextPrompt = trimmed ? `${trimmed}\n\n${text}` : text;
      store.setPrompt(activeTarget, nextPrompt);
      closeModal();
      return;
    }
    void navigator.clipboard?.writeText(text);
    setNotice("Copied expanded prompt (open a thread or draft to insert directly).");
  };

  const handleUseTemplate = (tpl: PromptTemplate, skipArgs = false) => {
    if (!skipArgs && templateHasPlaceholders(tpl.body)) {
      setArgTemplate(tpl);
      setArgInput("");
      return;
    }
    insertExpanded(expandPromptTemplate(tpl.body, ""));
  };

  const handleCopyTemplate = (tpl: PromptTemplate) => {
    void navigator.clipboard?.writeText(expandPromptTemplate(tpl.body, ""));
    setCopiedId(tpl.id);
    setTimeout(() => setCopiedId((cur) => (cur === tpl.id ? null : cur)), 1500);
  };

  const startCreate = () => {
    setEditing(true);
    setEditId(undefined);
    setEditName("");
    setEditDescription("");
    setEditArgHint("");
    setEditTags("");
    setEditColor(PROMPT_TEMPLATE_COLORS[0]);
    setEditBody("");
  };

  const startEdit = (tpl: PromptTemplate, duplicate = false) => {
    setEditing(true);
    editingSource.current = tpl;
    setEditId(duplicate || tpl.isPreset ? undefined : tpl.id);
    setEditName(duplicate ? `${tpl.name}-copy` : tpl.name);
    setEditDescription(tpl.description);
    setEditArgHint(tpl.argumentHint ?? "");
    setEditTags(tpl.tags.join(", "));
    setEditColor(tpl.color ?? PROMPT_TEMPLATE_COLORS[0]);
    setEditBody(tpl.body);
  };

  const handleSaveForm = () => {
    const cleanName = sanitizeTemplateName(editName);
    if (!cleanName || !editBody.trim()) {
      setNotice("Please provide both a command name and template body.");
      return;
    }
    if (customTemplates.some((t) => t.name === cleanName && t.id !== editId)) {
      setNotice("This command already exists. Choose a different name.");
      return;
    }
    if (editId && customTemplates.find((t) => t.id === editId) !== editingSource.current) {
      setEditId(undefined);
      setEditName(cleanName + "-copy");
      setNotice("This template changed on disk. Save your edits under a new name.");
      return;
    }
    saveTemplate({
      ...(editId ? { id: editId } : {}),
      name: cleanName,
      description: editDescription.trim() || deriveTemplateDescription(editBody),
      ...(editArgHint.trim() ? { argumentHint: editArgHint.trim() } : {}),
      tags: editTags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
      color: editColor,
      body: editBody,
    });
    setEditing(false);
    setNotice(`Saved ::${cleanName}`);
  };

  const handleImportFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const imported: PromptTemplate[] = [];
    for (const file of Array.from(files)) {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith(".json")) {
        try {
          const parsed = JSON.parse(text) as unknown;
          const list = Array.isArray(parsed) ? parsed : [parsed];
          for (const item of list) {
            if (
              item &&
              typeof item === "object" &&
              typeof (item as PromptTemplate).name === "string" &&
              typeof (item as PromptTemplate).body === "string"
            ) {
              const t = item as PromptTemplate;
              imported.push({
                id: `tpl:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
                name: sanitizeTemplateName(t.name) || "template",
                description: t.description || deriveTemplateDescription(t.body),
                ...(t.argumentHint ? { argumentHint: t.argumentHint } : {}),
                tags: Array.isArray(t.tags) ? t.tags.map(String) : [],
                ...(t.color ? { color: t.color } : {}),
                body: t.body,
                updatedAt: Date.now(),
              });
            }
          }
        } catch {
          setNotice(`Could not parse JSON in ${file.name}`);
        }
      } else {
        imported.push(parseMarkdownTemplate(file.name, text));
      }
    }
    if (imported.length > 0) {
      importTemplates(imported);
      setNotice(`Imported ${imported.length} template${imported.length === 1 ? "" : "s"}`);
    }
  };

  const handleExportMarkdown = (tpl: PromptTemplate) => {
    const md = serializeMarkdownTemplate(tpl);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${tpl.name}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportAllJson = () => {
    const blob = new Blob([JSON.stringify(customTemplates, null, 2)], {
      type: "application/json;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "t3-prompt-templates.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const insertVariableIntoBody = (token: string) => {
    const el = bodyRef.current;
    if (!el) {
      setEditBody((b) => `${b}${token}`);
      return;
    }
    const start = el.selectionStart ?? editBody.length;
    const end = el.selectionEnd ?? editBody.length;
    const next = `${editBody.slice(0, start)}${token}${editBody.slice(end)}`;
    setEditBody(next);
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-3 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeModal();
      }}
    >
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-popover text-popover-foreground shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div className="flex min-w-0 items-center gap-2">
            <BookMarkedIcon className="size-4 shrink-0 text-(--summit-accent)" />
            <div className="min-w-0">
              <h2 className="truncate text-sm font-semibold">Prompt Templates</h2>
              {syncLabel && <div className="text-2xs text-muted-foreground" role="status">{syncLabel}</div>}
              <p className="truncate text-2xs text-muted-foreground">
                Type <code className="font-mono text-foreground">::</code> or{" "}
                <code className="font-mono text-foreground">::name [args]</code> in composer, then
                press{" "}
                <kbd className="rounded border border-border px-1 font-mono text-3xs">Tab</kbd>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {!editing ? (
              <>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".md,.markdown,.json"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handleImportFiles(e.target.files);
                    e.target.value = "";
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border border-border px-2.5 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Import Pi .md prompt templates or JSON"
                >
                  <UploadIcon className="size-3.5" />
                  <span className="hidden sm:inline">Import .md</span>
                </button>
                {customTemplates.length > 0 ? (
                  <button
                    type="button"
                    onClick={handleExportAllJson}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-2 py-1 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
                    title="Export custom templates as JSON"
                  >
                    <DownloadIcon className="size-3.5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={startCreate}
                  className="inline-flex items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground hover:bg-primary/90"
                >
                  <PlusIcon className="size-3.5" />
                  New
                </button>
              </>
            ) : null}
            <button
              type="button"
              onClick={closeModal}
              className="rounded-lg p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
              aria-label="Close"
            >
              <XIcon className="size-4" />
            </button>
          </div>
        </div>

        {notice ? (
          <div className="flex items-center justify-between border-b border-border bg-primary/10 px-4 py-1.5 text-xs text-foreground">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-muted-foreground hover:text-foreground"
            >
              <XIcon className="size-3.5" />
            </button>
          </div>
        ) : null}

        {editing ? (
          /* Create / Edit Form */
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Trigger name (::name)</span>
                <div className="flex items-center rounded-lg border border-border bg-background px-2.5">
                  <span className="font-mono text-muted-foreground">::</span>
                  <input
                    type="text"
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="review"
                    className="w-full bg-transparent py-1.5 font-mono text-xs outline-none"
                    autoFocus
                  />
                </div>
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Argument hint (optional)</span>
                <input
                  type="text"
                  value={editArgHint}
                  onChange={(e) => setEditArgHint(e.target.value)}
                  placeholder="[focus] or <file> [goal]"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-xs outline-none focus:border-primary"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Description</span>
                <input
                  type="text"
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  placeholder="Review staged git changes"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs">
                <span className="font-medium text-muted-foreground">Tags (comma-separated)</span>
                <input
                  type="text"
                  value={editTags}
                  onChange={(e) => setEditTags(e.target.value)}
                  placeholder="git, review"
                  className="rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs outline-none focus:border-primary"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-xs font-medium text-muted-foreground">Color:</span>
                {PROMPT_TEMPLATE_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setEditColor(c)}
                    className={cn(
                      "size-5 rounded-full border-2 transition-transform",
                      editColor === c ? "scale-110 border-foreground" : "border-transparent",
                    )}
                    style={{ backgroundColor: c }}
                    aria-label={`Color ${c}`}
                  />
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-2xs text-muted-foreground">Insert var:</span>
                {VARIABLE_SNIPPETS.map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertVariableIntoBody(tok)}
                    className="rounded border border-border bg-muted/60 px-1.5 py-0.5 font-mono text-2xs text-foreground hover:bg-accent"
                  >
                    {tok}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-muted-foreground">
                Prompt body (Pi syntax: $1, $@, $ARGUMENTS, ${"{1:-default}"}, ${"{@:2:3}"})
              </span>
              <textarea
                ref={bodyRef}
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={8}
                placeholder="Review the staged changes. Focus on ${1:-correctness, security, and error handling}."
                className="rounded-xl border border-border bg-background p-3 font-mono text-xs leading-relaxed outline-none focus:border-primary"
              />
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSaveForm}
                className="rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                Save template
              </button>
            </div>
          </div>
        ) : argTemplate ? (
          /* Argument Fill & Live Preview */
          <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ backgroundColor: argTemplate.color ?? "#38bdf8" }}
                />
                <code className="font-mono text-sm font-semibold">::{argTemplate.name}</code>
                {argTemplate.argumentHint ? (
                  <span className="font-mono text-xs text-muted-foreground">
                    {argTemplate.argumentHint}
                  </span>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setArgTemplate(null)}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                ← Back to list
              </button>
            </div>

            <p className="text-xs text-muted-foreground">{argTemplate.description}</p>

            <label className="flex flex-col gap-1 text-xs">
              <span className="font-medium text-muted-foreground">
                Arguments (shell-like quoting supported, leave blank for defaults)
              </span>
              <input
                type="text"
                value={argInput}
                onChange={(e) => setArgInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    insertExpanded(expandPromptTemplate(argTemplate.body, argInput));
                  }
                }}
                placeholder={argTemplate.argumentHint ?? 'e.g. "API compatibility" security'}
                className="rounded-lg border border-border bg-background px-3 py-2 font-mono text-xs outline-none focus:border-primary"
                autoFocus
              />
            </label>

            <div className="flex flex-col gap-1">
              <span className="text-xs font-medium text-muted-foreground">Expanded preview</span>
              <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl border border-border bg-muted/40 p-3 font-mono text-xs leading-relaxed text-foreground">
                {expandPromptTemplate(argTemplate.body, argInput)}
              </pre>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setArgTemplate(null)}
                className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => insertExpanded(expandPromptTemplate(argTemplate.body, argInput))}
                className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
              >
                <SparklesIcon className="size-3.5" />
                {activeTarget ? "Insert into composer" : "Copy expanded prompt"}
              </button>
            </div>
          </div>
        ) : (
          /* Browse & Filter Toolbox */
          <>
            <div className="flex flex-col gap-2 border-b border-border px-4 py-2.5">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-1.5">
                <SearchIcon className="size-3.5 shrink-0 text-muted-foreground" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search ::name, description, tag, or content..."
                  className="w-full bg-transparent text-xs outline-none"
                  autoFocus
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    className="text-muted-foreground hover:text-foreground"
                  >
                    <XIcon className="size-3.5" />
                  </button>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setActiveTag("all")}
                    className={cn(
                      "rounded-full px-2 py-0.5 text-2xs font-medium transition-colors",
                      activeTag === "all"
                        ? "bg-primary/20 text-primary"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    All ({allTemplates.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTag("custom")}
                    className={cn(
                      "rounded-full px-2 py-0.5 text-2xs font-medium transition-colors",
                      activeTag === "custom"
                        ? "bg-primary/20 text-primary"
                        : "bg-muted/60 text-muted-foreground hover:text-foreground",
                    )}
                  >
                    Custom ({customTemplates.length})
                  </button>
                  {availableTags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setActiveTag(tag)}
                      className={cn(
                        "rounded-full px-2 py-0.5 text-2xs font-medium transition-colors",
                        activeTag === tag
                          ? "bg-primary/20 text-primary"
                          : "bg-muted/60 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      #{tag}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setHidePresets(!hidePresets)}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-2xs text-muted-foreground hover:bg-accent hover:text-foreground"
                  title="Toggle built-in preset templates"
                >
                  {hidePresets ? <EyeIcon className="size-3" /> : <EyeOffIcon className="size-3" />}
                  {hidePresets ? "Show presets" : "Hide presets"}
                </button>
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto p-3">
              {filteredTemplates.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center text-xs text-muted-foreground">
                  <p>No matching prompt templates.</p>
                  <button
                    type="button"
                    onClick={startCreate}
                    className="inline-flex items-center gap-1 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    <PlusIcon className="size-3.5" />
                    Create custom template
                  </button>
                </div>
              ) : (
                filteredTemplates.map((tpl) => (
                  <div
                    key={tpl.id}
                    className="group flex flex-col gap-1.5 rounded-xl border border-border/80 bg-background/70 p-3 transition-colors hover:border-border hover:bg-accent/30"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleUseTemplate(tpl)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="size-2 shrink-0 rounded-full"
                            style={{ backgroundColor: tpl.color ?? "#38bdf8" }}
                          />
                          <code className="font-mono text-xs font-semibold text-foreground">
                            ::{tpl.name}
                          </code>
                          {tpl.argumentHint ? (
                            <span className="font-mono text-2xs text-muted-foreground">
                              {tpl.argumentHint}
                            </span>
                          ) : null}
                          {tpl.isPreset ? (
                            <span className="rounded bg-muted px-1.5 py-0.25 text-3xs text-muted-foreground">
                              preset
                            </span>
                          ) : null}
                          {tpl.tags.map((tag) => (
                            <span
                              key={tag}
                              className="rounded-full bg-muted/70 px-1.5 py-0.25 text-3xs text-muted-foreground"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">{tpl.description}</p>
                      </button>

                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleUseTemplate(tpl)}
                          className="rounded-md bg-primary/15 px-2.5 py-1 text-2xs font-medium text-primary hover:bg-primary/25"
                        >
                          {templateHasPlaceholders(tpl.body) ? "Use…" : "Insert"}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopyTemplate(tpl)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title="Copy expanded prompt"
                        >
                          {copiedId === tpl.id ? (
                            <CheckIcon className="size-3.5 text-emerald-500" />
                          ) : (
                            <CopyIcon className="size-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportMarkdown(tpl)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title="Download as Pi .md file"
                        >
                          <DownloadIcon className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(tpl)}
                          className="rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
                          title={tpl.isPreset ? "Customize preset" : "Edit template"}
                        >
                          <PencilIcon className="size-3.5" />
                        </button>
                        {!tpl.isPreset ? (
                          <button
                            type="button"
                            onClick={() => deleteTemplate(tpl.id)}
                            className="rounded-md p-1 text-muted-foreground hover:bg-destructive/15 hover:text-destructive"
                            title="Delete template"
                          >
                            <Trash2Icon className="size-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </div>

                    <p className="line-clamp-2 font-mono text-2xs text-muted-foreground/85">
                      {tpl.body}
                    </p>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
